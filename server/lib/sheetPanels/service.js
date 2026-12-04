// Home panels bound to a Google sheet (spec sheet-panels): 「새 패널 만들기」 with a Google Sheets link makes a panel that
// reads that sheet and appends to it with the person's own Google connection. Nothing of the sheet is copied: no Lite
// folder, no xlsx, no rows in the database — only the binding (which sheet and tab, the header, each column's role) in the
// panel's spec. Opening the panel opens the sheet on Google.
//
// Many people and several app servers:
//   - the state that matters is in the database (the panel and its binding) and in Google (the rows); any server answers
//   - a read is kept for a short while (30 s) per person and panel, on the server that read it, bounded in count and bytes —
//     with several servers each keeps its own (at most one Google read per server per 30 s for a person's panel); an
//     append forgets this server's copy at once, and another server's within its 30 s
//   - caps per person (Google reads and appends per minute) and per server (Google calls at a time, a bounded queue);
//     over a cap the panel says to try again in a moment (429) — counted per server, so N servers allow N times as many;
//     moving the counts to Redis keeps them shared when that matters
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { config } from '../../config.js'
import { L } from '../lang.js'
import * as G from './gsheet.js'
import { normalizeBinding, buildRow, publicSheet, madeText } from './binding.js'
import { designInput, designSheetPanel } from './prompt.js'
import { sheetPanelCode } from './code.js'

export { parseSheetUrl } from './gsheet.js'
export { madeText }
export const sheetRefIn = (text) => G.parseSheetUrl(text)

const num = (k, d) => { const n = Number(process.env[k]); return Number.isFinite(n) && n > 0 ? n : d }
export const SHEET_CAPS = {
  get cacheMs() { return num('PRO_SHEET_PANEL_CACHE_MS', 30_000) },
  cacheMax: 500, readsPerMinute: 30, appendsPerMinute: 20, inFlight: 6, queueMax: 100,
  cacheBytes: 32 * 1024 * 1024, // all kept reads together (their JSON), on this server
}

// ---------- caps (this server) ----------
const windows = new Map() // `${kind}:${tenant}:${user}` -> recent timestamps
function take(key, perMinute) {
  const now = Date.now()
  const recent = (windows.get(key) || []).filter((t) => now - t < 60_000)
  if (recent.length >= perMinute) { windows.set(key, recent); return false }
  recent.push(now)
  windows.set(key, recent)
  if (windows.size > 5000) for (const [k, v] of windows) if (!v.some((t) => now - t < 60_000)) windows.delete(k)
  return true
}
let active = 0
const waiting = []
async function slot(fn) {
  if (active >= SHEET_CAPS.inFlight) {
    if (waiting.length >= SHEET_CAPS.queueMax) throw G.sheetFail('sheet_busy')
    // (a finished call hands its place over: the count does not drop and rise again in between)
    await new Promise((ok) => waiting.push(ok))
  } else active++
  try { return await fn() } finally { const next = waiting.shift(); if (next) next(); else active-- }
}

// ---------- the read cache (this server) ----------
const cache = new Map() // key -> { at, value, bytes }
const loading = new Map() // key -> promise
let cacheBytes = 0
// one entry per person and panel (two panels on the same tab may show different columns): an append forgets every panel of
// that person on that tab
const keyOf = (userId, panelId, b) => `${config.tenantId}|${userId}|${b.spreadsheetId}|${b.gid}|${panelId}`
const drop = (k) => { const hit = cache.get(k); if (hit) { cacheBytes -= hit.bytes; cache.delete(k) } }
function keep(k, value) {
  drop(k)
  const bytes = Buffer.byteLength(JSON.stringify(value))
  if (bytes > SHEET_CAPS.cacheBytes / 4) return // (one answer may not take most of the room)
  cache.set(k, { at: Date.now(), value, bytes })
  cacheBytes += bytes
  while (cache.size > SHEET_CAPS.cacheMax || cacheBytes > SHEET_CAPS.cacheBytes) drop(cache.keys().next().value)
}
const tabOf = (userId, b) => `${config.tenantId}|${userId}|${b.spreadsheetId}|${b.gid}|`
// an append also outdates the reads still on their way: they finish for whoever waits on them, but are not kept, and a new read
// does not join them (a generation per person and tab)
const gens = new Map() // tabOf -> n
const genOf = (tab) => gens.get(tab) || 0
const forget = (userId, b) => {
  const tab = tabOf(userId, b)
  gens.set(tab, genOf(tab) + 1)
  if (gens.size > 5000) gens.clear()
  for (const k of [...cache.keys()]) if (k.startsWith(tab)) drop(k)
  for (const k of [...loading.keys()]) if (k.startsWith(tab)) loading.delete(k)
}
export const _cache = { clear: () => { cache.clear(); loading.clear(); windows.clear(); gens.clear(); cacheBytes = 0 }, size: () => cache.size, bytes: () => cacheBytes }

// ---------- making a panel ----------
// Reads the sheet (tabs, header, a sample) with the person's connection, has the model place the columns, and keeps the
// panel. A sheet that cannot be read is a SheetError (what is missing and how to fix it): no panel is made then.
// loginEmail (here and below): the signed-in address of the request — a refusal says when the connected Google account is another one
const ctxOf = (grant) => ({ email: grant.email, loginEmail: grant.loginEmail, other: grant.other })
export async function readForDesign(userId, ref, { tabTitle, loginEmail = '' } = {}) {
  const { token, grant } = await G.tokenFor(userId, 'read', { loginEmail })
  const ctx = ctxOf(grant)
  const meta = await slot(() => G.readMeta(token, ref.spreadsheetId, ctx))
  const tab = (tabTitle && meta.tabs.find((t) => t.title === tabTitle)) || G.pickTab(meta.tabs, ref.gid)
  if (!tab) throw G.sheetFail('sheet_not_found')
  const columns = await slot(() => G.readFacts(token, ref.spreadsheetId, tab, ctx))
  const width = columns.reduce((w, f, i) => (f.header ? i + 1 : w), 0)
  if (!width) throw G.sheetFail('sheet_no_header')
  const values = await slot(() => G.readValues(token, ref.spreadsheetId, tab.title, width, ctx))
  return { grant, sheetTitle: meta.title, tabs: meta.tabs, tab, columns, values }
}

export async function createSheetPanel({ userId, description, ref, loginEmail = '' }) {
  let read = await readForDesign(userId, ref, { loginEmail })
  let out = await designSheetPanel(designInput({ description, ...read }))
  // the request named another tab (one of this sheet's): read that one and place its columns instead — once
  if (out?.tab && out.tab !== read.tab.title && read.tabs.some((t) => t.title === out.tab)) {
    read = await readForDesign(userId, ref, { tabTitle: out.tab, loginEmail })
    out = await designSheetPanel(designInput({ description, ...read }))
  }
  const binding = normalizeBinding({ spreadsheetId: ref.spreadsheetId, sheetTitle: read.sheetTitle, tab: read.tab, columns: read.columns }, out || {})
  const { title, icon, ...source } = binding
  const code = sheetPanelCode(source)
  const [p] = await q('insert into pro_panels(user_id,title,icon,spec,data) values ($1,$2,$3,$4,$5) returning *',
    [userId, title, icon, { ...code, description: String(description || '').slice(0, 4000), source }, {}])
  emit(userId, 'panel', p)
  return { panel: p, binding: source, grant: { email: read.grant.email, write: read.grant.write, other: read.grant.other } }
}

// ---------- at run time ----------
// the person's own panel with its binding (someone else's id, a panel without a sheet: not found)
async function boundPanel(userId, id) {
  const missing = () => new G.SheetError(404, 'panel_not_found', L('패널을 찾지 못했어요.', "I couldn't find that panel."))
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) throw missing()
  const [p] = await q('select id, user_id, title, spec from pro_panels where id=$1 and user_id=$2', [id, userId])
  const b = p?.spec?.source
  if (!p || b?.kind !== 'gsheet' || !b.spreadsheetId) throw missing()
  return { panel: p, b }
}

const sameHeader = (a, b) => a.length === b.length && a.every((h, i) => h === b[i])
const rowFilled = (r, boxes) => r.some((v, i) => v && (!boxes.has(i) || /^true$/i.test(v)))

async function readRows(userId, b, loginEmail = '') {
  if (!take(`read:${config.tenantId}:${userId}`, SHEET_CAPS.readsPerMinute)) throw G.sheetFail('sheet_busy')
  const { token, grant } = await G.tokenFor(userId, 'read', { loginEmail })
  const ctx = ctxOf(grant)
  const values = await slot(() => G.readValues(token, b.spreadsheetId, b.tab, b.width, ctx))
  const header = (values[0] || []).map(G.headerOf)
  const changed = !sameHeader(header, b.header)
  const boxes = new Set(b.columns.filter((c) => c.type === 'checkbox').map((c) => G.colIndex(c.col)))
  const shown = b.columns.filter((c) => c.role !== 'skip')
  const body = values.slice(1).map((r, i) => ({ row: i + 2, r })).filter((x) => rowFilled(x.r, boxes))
  const counts = new Map()
  const si = b.status ? G.colIndex(b.status) : -1
  if (si >= 0) for (const x of body) { const v = String(x.r[si] || '').trim(); counts.set(v, (counts.get(v) || 0) + 1) }
  const recent = body.slice(-G.SHEET_LIMITS.recent).reverse()
  // links of the rows handed on, in the columns the panel shows as links (one more read, only of those rows)
  let links = new Map()
  if (b.links.length && recent.length) {
    links = await slot(() => G.readLinks(token, b.spreadsheetId, b.tab, recent.at(-1).row, recent[0].row, b.links, ctx)).catch(() => new Map())
  }
  return {
    title: b.sheetTitle, tab: b.tab, total: body.length,
    truncated: values.length > G.SHEET_LIMITS.maxRows, changed,
    counts: [...counts].sort((a, x) => x[1] - a[1]).slice(0, 12).map(([value, n]) => ({ value, n })),
    rows: recent.map(({ row, r }) => ({
      row, cells: Object.fromEntries(shown.map((c) => [c.col, r[G.colIndex(c.col)] || ''])),
      links: Object.fromEntries(b.links.map((c) => [c, links.get(row)?.[c]]).filter(([, u]) => u)),
    })),
    at: new Date().toISOString(),
  }
}

// GET: the panel's rows (newest first), counts by its status column — kept 30 s per person and tab on this server
export async function rows(userId, id, { loginEmail = '' } = {}) {
  const { panel, b } = await boundPanel(userId, id)
  const k = keyOf(userId, panel.id, b)
  const hit = cache.get(k)
  if (hit && Date.now() - hit.at < SHEET_CAPS.cacheMs) return { ...hit.value, cached: true }
  if (!loading.has(k)) {
    const tab = tabOf(userId, b), gen = genOf(tab)
    const p = readRows(userId, b, loginEmail).then((value) => { if (genOf(tab) === gen) keep(k, value); return value }).finally(() => { if (loading.get(k) === p) loading.delete(k) })
    loading.set(k, p)
  }
  return loading.get(k)
}

// POST: one new row in the bound sheet and tab — only its input columns, checked against the header as it is now
export async function append(userId, id, values, { loginEmail = '' } = {}) {
  const { b } = await boundPanel(userId, id)
  const row = buildRow(b, values)
  if (!take(`append:${config.tenantId}:${userId}`, SHEET_CAPS.appendsPerMinute)) throw G.sheetFail('sheet_busy')
  const { token, grant } = await G.tokenFor(userId, 'write', { loginEmail })
  const ctx = ctxOf(grant)
  // (the columns may have moved since the panel was made: then nothing is written)
  const head = await slot(() => G.readHeader(token, b.spreadsheetId, b.tab, b.width, ctx))
  if (!sameHeader(head, b.header)) throw G.sheetFail('sheet_header_changed')
  const done = await slot(() => G.appendRow(token, b.spreadsheetId, b.tab, b.width, row, ctx))
  forget(userId, b)
  return { ok: true, row: done.row }
}

// What the panel's frame is given of its binding (src/components/panelRuntime.js): the same for the route and tests
export { publicSheet }

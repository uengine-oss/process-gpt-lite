// 그 사람의 브라우저 습관(사이트별) — 2026-12-14 change browser-learn-from-pc-view. 사용자(PO): 「내가 하는 방법을 보여주면, 이걸 기억하고
// 이후에 학습을 하는지 모르겠어요. 그런 루프가 없다면 그걸 만들어줘야 자동으로 학습을 하겠지.」
// What a person showed by their own hand (「직접 제어」, or in the window of 「이 PC에서 보기」) or approved on a card, in a browser task that ran
// outside a project of their own (the chat tab, a project someone shared with them), as one line the front model wrote (lib/browserHabits.js
// learnHabits — the same judgment as a project's habits). It is the person's own: their next tasks on that very host read it (lib/browser.js
// habitsHere — the intent question's by_habit, and the task's own model as a hint of how: habitNote), in any room.
//
// Where it is kept: the person's per-site browser memory that is there already — pro_profile.browser_allows (sql/081, the remembered delete
// approvals: lib/browserAllows.js) — as entries of their own class, never read by that module (it reads cls 'irreversible' only):
//   { id, tenant, host, cls: 'habit', line, how: 'approved' | 'shown', at, by, task?, thread? }   — at most HOST_MAX a host, ALL_MAX in all
//   { id, tenant, host, cls: 'habit_off', line, at }                                              — lines taken back (OFF_MAX): not learned again
// No SQL. A column that is not there (sql/081 not run) keeps nothing: { stored: false, why: 'no_column' } — the work goes on as before.
// Writes are one compare-and-set statement each (the row as read must still be the row: else read again — two servers at once lose nothing).
//   addHabit — one line more, its chip in the room (「배웠어요: … · 되돌리기 · 보기」) · habitsFor — the lines and the lines taken back, for the
//   judgment · habitList — {site, text} for a task · list — Settings › 습관 · takeBack — 되돌리기 (the chip) and 지우기 (the list)
import crypto from 'node:crypto'
import { q } from './supa.js'
import { config } from '../config.js'
import { L } from './lang.js'
import { fieldsOf } from './habitWhy.js'

export const HOST_MAX = 6
export const ALL_MAX = 60
export const OFF_MAX = 100
export const LINE_MAX = 120
export const CLS = 'habit'
export const OFF = 'habit_off'
const HOW = ['approved', 'shown']
const T = () => String(config.tenantId || '')
const bare = (h) => String(h || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
// the same line: its words, spacing and case aside (as a project's habits — lib/projectNote.js same)
const same = (a, b) => clean(a, 999).toLowerCase() === clean(b, 999).toLowerCase()
const noColumn = (e) => e?.code === '42703' || (/browser_allows/.test(String(e?.message || '')) && /does not exist|column/.test(String(e?.message || '')))
const mine = (x, cls, host = null) => !!x && x.tenant === T() && x.cls === cls && (!host || x.host === host)
const byAt = (a, b) => String(a.at || '').localeCompare(String(b.at || ''))

async function entriesOf(userId, query) {
  try {
    const rows = await query('select browser_allows from pro_profile where user_id=$1', [userId])
    if (!rows.length) return { kept: true, none: true, all: [] }
    return { kept: true, all: Array.isArray(rows[0]?.browser_allows) ? rows[0].browser_allows : [], raw: rows[0]?.browser_allows ?? null }
  } catch (e) {
    if (noColumn(e)) return { kept: false, all: [] }
    throw e
  }
}
// change(all) → { next, out } (next null: nothing to write) — written only if the row is still what was read; read again otherwise (TRIES
// times, a moment apart — a few of the person's tasks ending at once all keep theirs)
const TRIES = 6
async function change(userId, fn, query) {
  for (let i = 0; i < TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, 10 + Math.floor(Math.random() * 40)))
    const cur = await entriesOf(userId, query)
    if (!cur.kept) return { why: 'no_column' }
    if (cur.none) return { why: 'no profile' }
    const { next, out } = fn(cur.all)
    if (!next) return out
    const rows = await query(`update pro_profile set browser_allows = $2::jsonb where user_id=$1 and browser_allows is not distinct from $3::jsonb returning user_id`,
      [userId, JSON.stringify(next), cur.raw == null ? null : JSON.stringify(cur.raw)])
      .catch((e) => { if (noColumn(e)) return null; throw e })
    if (rows === null) return { why: 'no_column' }
    if (rows.length) return out
  }
  return { why: 'busy' }
}
// the same column, for another class of the person's memory (lib/personWays.js — the ways they turned off for every project: 'way_off'):
// read as it is, and changed with the same compare-and-set (each module reads and writes its own class only)
export const readEntries = (userId, { query = q } = {}) => entriesOf(userId, query)
export const changeEntries = (userId, fn, { query = q } = {}) => change(userId, fn, query)

// Entries also carry why · how_to_apply · modified (person's quoted words or a fixed event — lib/habitWhy.js).
// One line more. → { saved, item, chip? } · { already, item } (that host has it) · { undone, item } (the person took it back) · { why }
// threadId: the room the task ran in — the chip goes there (none: no chip). The host is the exact host the step happened on (lib/browser.js
// habitHost — the caller's), the line the front model's.
export async function addHabit({ userId, threadId = null, text, site = '', how = 'approved', taskId = null, why = '', howToApply = '' } = {}, { query = q, post = null } = {}) {
  const host = bare(site)
  const line = clean(text, LINE_MAX)
  if (!userId || !host || !line) return { why: 'no line' }
  const item = { id: crypto.randomUUID(), tenant: T(), host, cls: CLS, line, how: HOW.includes(how) ? how : 'approved', at: new Date().toISOString(), by: String(userId),
    // (why: the person's own quoted words or a fixed event; how_to_apply: their words or none; modified — lib/habitWhy.js)
    ...fieldsOf({ why, how_to_apply: howToApply, modified: new Date().toISOString() }),
    ...(taskId ? { task: String(taskId).slice(0, 64) } : {}), ...(threadId ? { thread: String(threadId).slice(0, 64) } : {}) }
  const r = await change(userId, (all) => {
    if (all.some((x) => mine(x, CLS, host) && same(x.line, line))) return { next: null, out: { already: true, item } }
    if (all.some((x) => mine(x, OFF, host) && same(x.line, line))) return { next: null, out: { undone: true, item } }
    const mineHere = all.filter((x) => mine(x, CLS, host)).sort(byAt)
    const drop = new Set(mineHere.slice(0, Math.max(0, mineHere.length + 1 - HOST_MAX)).map((x) => x.id))
    let next = [...all.filter((x) => !drop.has(x.id)), item]
    // (every company's and host's habits together: the newest ALL_MAX)
    const habits = next.filter((x) => x?.cls === CLS).sort(byAt)
    const over = new Set(habits.slice(0, Math.max(0, habits.length - ALL_MAX)).map((x) => x.id))
    next = next.filter((x) => !over.has(x.id))
    return { next, out: { saved: true, item, ...(drop.size ? { dropped: drop.size } : {}) } }
  }, query)
  if (r.saved && threadId) {
    // (who: whose habit it is — in a project someone shared with them the room's others see the chip as they see the task's card, but only
    // the person has 되돌리기 · 보기 there; the server takes back no one else's line either)
    const say = L(`배웠어요: ${host} — ${line}`, `Learned: ${host} — ${line}`)
    const send = post || (async (u, t, c) => (await import('./store.js')).addMessage(u, t, 'agent', 'chip', c))
    r.chip = await send(userId, threadId, { icon: 'check', text: say, habitLearned: { id: item.id, host, line, how: item.how, who: String(userId) } }).catch((e) => { console.warn('[browser-habits] chip', e.message); return null })
  }
  return r
}

// For the judgment at a task's end (lib/browserHabits.js learnHabits): the person's lines, 「<host> — <line>」 — and the lines they took back.
// null when there is nowhere to keep one (no column — sql/081 not run — or no profile row): then no model is asked at all
export async function habitsFor(userId, { query = q } = {}) {
  const { kept, none, all } = await entriesOf(userId, query)
  if (!kept || none) return null
  const lines = (cls) => all.filter((x) => mine(x, cls)).sort(byAt).map((x) => `${x.host} — ${x.line}`)
  return { habits: lines(CLS), off: lines(OFF).slice(-OFF_MAX) }
}
// For a task (lib/browser.js ownHabits — habitsHere matches each one's host): [{site, text}], the newest last
export async function habitList(userId, { query = q } = {}) {
  const { all } = await entriesOf(userId, query).catch(() => ({ all: [] }))
  return all.filter((x) => mine(x, CLS)).sort(byAt).map((x) => ({ site: x.host, text: x.line }))
}
// Settings › 습관: → { kept, hosts: [{ host, habits: [{ id, line, how, at }] }] } — this company's, the newest site first
export async function list(userId, { query = q } = {}) {
  const { kept, all } = await entriesOf(userId, query)
  const by = new Map()
  for (const x of all.filter((y) => mine(y, CLS)).sort(byAt).reverse()) (by.get(x.host) || by.set(x.host, []).get(x.host)).push({ id: x.id, line: x.line, how: x.how || 'approved', at: x.at, ...fieldsOf(x) })
  return { kept, hosts: [...by].map(([host, habits]) => ({ host, habits })) }
}
// 되돌리기 (the chip) · 지우기 (Settings): that line goes and is kept as taken back — the same line on that host is not learned again (the
// judgment reads the lines taken back too, and addHabit does not keep one of them). → { removed, host, line } · { removed: 0 } (not theirs,
// gone already)
export async function takeBack(userId, id, { query = q } = {}) {
  const key = String(id || '')
  if (!userId || !/^[0-9a-f-]{36}$/i.test(key)) return { removed: 0 }
  return change(userId, (all) => {
    const hit = all.find((x) => mine(x, CLS) && x.id === key)
    if (!hit) return { next: null, out: { removed: 0 } }
    const off = { id: crypto.randomUUID(), tenant: T(), host: hit.host, cls: OFF, line: hit.line, at: new Date().toISOString() }
    let next = [...all.filter((x) => x !== hit && !(mine(x, OFF, hit.host) && same(x.line, hit.line))), off]
    const offs = next.filter((x) => x?.cls === OFF).sort(byAt)
    const over = new Set(offs.slice(0, Math.max(0, offs.length - OFF_MAX)).map((x) => x.id))
    next = next.filter((x) => !over.has(x.id))
    return { next, out: { removed: 1, host: hit.host, line: hit.line } }
  }, query).then((r) => (r.why ? { removed: 0, why: r.why } : r))
}

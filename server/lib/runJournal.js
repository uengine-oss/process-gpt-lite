// What a browser task and an agent turn did, kept for a post-mortem (2026-12-01, the person's phone: a NotebookLM task that ran for minutes
// with 「페이지 읽는 중」 — 「너무 오래걸려.. 브라우저 파드 용량 문제인가 브라우저 반응이 없는데... 어떤 상황인지 체크해봐. 시스템 내에도 뭔가
// 로그를 남겨서 포스트모템이 가능하도록 해봐」). Until then what happened lived only in this server's memory and its standard output, which a
// restart empties and production does not show: the task that looped on the notebook list and the agent whose waits failed three times could
// be told apart only by guessing. Spec: openspec/specs/run-journal. Table: sql/072_run_journal.sql.
//
//   · note(row): one event — {userId, threadId?, taskId?, conv?, source: browser | agent | mcp | pc, kind, data}. Never waits and never
//     throws: rows go to the database in batches (FLUSH_MS, or at once past BATCH rows); the company is the one of the moment it happened.
//   · What goes in: what happened, when and how long it took (an action's name, the element's name, the page's address with sign-in tokens
//     and signatures masked — lib/urlTokens.js maskUrl, the person's choice, an error's first words). Never what was typed, a password, a
//     page's words or a token: data passes through scrub() (a string is cut at TEXT characters; anything that reads as a token is masked).
//   · read({userId, taskId | threadId, since}): the person's own rows, oldest first (GET /api/journal).
//   · sweep(): rows older than PRO_RUN_JOURNAL_DAYS (14; 0 — kept until removed by hand) go, in slices, once a day (index.js).
//   · The table missing (SQL 072 not applied yet): one warning, then nothing is written for a while — the work itself never notices.
import { q, qQuick } from './supa.js'
import { config } from '../config.js'

export const LIMITS = () => ({
  days: Number.isFinite(Number(process.env.PRO_RUN_JOURNAL_DAYS)) && process.env.PRO_RUN_JOURNAL_DAYS !== '' ? Math.max(0, Number(process.env.PRO_RUN_JOURNAL_DAYS)) : 14,
  on: process.env.PRO_RUN_JOURNAL !== '0',
})
const FLUSH_MS = 2000
const BATCH = 100
const MAX_BUFFER = 5000 // the database away for a while: the oldest rows go first, never the server's memory
const TEXT = 300
const KEYS = 24
const SOURCES = new Set(['browser', 'agent', 'mcp', 'pc', 'route'])
const READ_MAX = 2000

let buffer = []
let timer = null
let flushing = null
let missingUntil = 0 // the table is not there (SQL 072): rows are dropped until then
let backoffUntil = 0 // the database failed: rows wait (up to MAX_BUFFER) until then
let warned = false
const BACKOFF_MS = 15_000

// a value that reads as a sign-in token or a key: a JWT (three base64url parts), a bearer header, a long run of key-like characters
const TOKENISH = [/eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g, /\b(bearer|basic)\s+[\w.~+/=-]{12,}/gi, /\b(sk|pk|rk|ghp|gho|xox[abp])[-_][\w-]{12,}/g]
// (lib/modelErrors.js masks an error's first line with the same)
export const maskToken = (s) => TOKENISH.reduce((t, re) => t.replace(re, '[masked]'), s)
// a key that names a secret is never kept, whatever its value
// (the whole key: token_left_s is a number of seconds, access_token is the token)
const SECRET_KEY = /^(.*pass(word)?|.*secret|(.*_)?token|jwt|cookies?|authorization|otp|code|cvv|cvc|card_?number|(.*_)?api_?key)$/i

export function scrub(value, depth = 0) {
  if (value == null) return value
  // (\u0000: the database refuses it in text — the row would be refused whole)
  if (typeof value === 'string') { const s = maskToken(value).replace(/\u0000/g, ''); return s.length > TEXT ? `${s.slice(0, TEXT)}…` : s }
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (depth > 3) return '…'
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => scrub(v, depth + 1))
  if (typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value).slice(0, KEYS)) {
      if (v === undefined) continue
      out[k] = SECRET_KEY.test(k) ? '[masked]' : scrub(v, depth + 1)
    }
    return out
  }
  return String(value).slice(0, TEXT)
}

// (a time that is not one would make the insert throw before the database sees it — and be kept and tried again forever)
const whenOf = (at) => { const d = at instanceof Date ? at : new Date(at); return Number.isNaN(d.getTime()) ? new Date() : d }
const str = (v, n = 80) => (v == null || v === '' ? null : String(v).slice(0, n))

// One event. → the row as it will be written (tests), or null when it is not kept
export function note({ userId, threadId = null, taskId = null, conv = null, source, kind, data = {}, at = new Date() } = {}) {
  if (!LIMITS().on || !userId || !SOURCES.has(source) || !kind) return null
  const row = { tenant_id: String(config.tenantId || ''), user_id: String(userId), thread_id: str(threadId), task_id: str(taskId), conv: str(conv, 120), source,
    kind: String(kind).slice(0, 60), data: scrub(data && typeof data === 'object' ? data : { value: data }) || {}, at: whenOf(at) }
  buffer.push(row)
  if (buffer.length > MAX_BUFFER) buffer.splice(0, buffer.length - MAX_BUFFER)
  if (buffer.length >= BATCH) flush()
  else if (!timer) { timer = setTimeout(() => { timer = null; flush() }, FLUSH_MS); timer.unref?.() }
  return row
}

// An answer to a question, as kept: an option it offered — picked on the card, which reaches the task as its own sentence (line: lib/browser.js
// choseLine) — as it is; anything else only by its length (a typed answer can be anything the person wrote: review #176 — and a pick on the
// card was kept as 「(typed, 49 chars)」 until the demo recording of 12-01 showed it)
export function answerKept(answer, offered = [], line = null) {
  const s = String(answer ?? '')
  const o = (Array.isArray(offered) ? offered : []).map(String).find((x) => s === x || (typeof line === 'function' && s === line(x)))
  return o != null ? o.slice(0, 160) : `(typed, ${s.length} chars)`
}

// The rows waiting go to the database (one insert of up to BATCH rows at a time, on the small quick pool — a slow database never ties up
// the pool the work itself uses), one flush at a time. A failing database keeps the rows and waits BACKOFF_MS before trying again; the
// table missing drops them for ten minutes (review #176). → how many were written
export async function flush() {
  while (flushing) await flushing
  if (timer) { clearTimeout(timer); timer = null }
  if (!buffer.length) return 0
  const now = Date.now()
  if (now < missingUntil) { buffer = []; return 0 }
  if (now < backoffUntil) { timer = setTimeout(() => { timer = null; flush() }, backoffUntil - now); timer.unref?.(); return 0 }
  flushing = (async () => {
    let n = 0
    // (the database is failing, not the rows: they are kept for the next try, oldest first, within MAX_BUFFER)
    const later = (rows, e) => {
      buffer = [...rows, ...buffer].slice(-MAX_BUFFER)
      backoffUntil = Date.now() + BACKOFF_MS
      console.warn(`[journal] ${String(e?.message || e).slice(0, 160)} — trying again in ${BACKOFF_MS / 1000}s`)
      if (!timer) { timer = setTimeout(() => { timer = null; flush() }, BACKOFF_MS); timer.unref?.() }
    }
    const refused = (e) => /^2[23]/.test(String(e?.code || ''))
    while (buffer.length) {
      const rows = buffer.splice(0, BATCH)
      try {
        await insertRows(rows)
        n += rows.length
      } catch (e) {
        const msg = String(e?.message || e)
        if (e?.code === '42P01') {
          missingUntil = Date.now() + 10 * 60_000
          buffer = []
          if (!warned) console.warn('[journal] pro_run_journal is missing (server/sql/072_run_journal.sql) — not kept for now')
          warned = true
        } else if (/pool after calling end/i.test(msg)) {
          buffer = [] // (the pool was closed — a server or a test going away: these rows go, quietly)
        } else if (refused(e)) {
          // (a row itself is refused — a data or constraint error, e.g. a source a database that has not run 073 does not know: the batch
          // is written row by row and only the refused rows go — retrying the batch would hold every later row behind it: review #177.
          // Any other failure on the way is the database's: the rows not yet written are kept and tried again later, none dropped)
          let dropped = 0, failed = null
          for (let i = 0; i < rows.length; i++) {
            try { await insertRows([rows[i]]); n++ } catch (e2) {
              if (refused(e2)) { dropped++; continue }
              failed = e2; later(rows.slice(i), e2); break
            }
          }
          if (dropped) console.warn(`[journal] ${dropped} row(s) refused (${e.code}): ${msg.slice(0, 120)}`)
          if (!failed) continue
        } else {
          later(rows, e)
        }
        break
      }
    }
    return n
  })()
  try { return await flushing } finally { flushing = null }
}

// one insert of the rows given
async function insertRows(rows) {
  const params = []
  const values = rows.map((r, i) => {
    params.push(r.tenant_id, r.user_id, r.thread_id, r.task_id, r.conv, r.source, r.kind, JSON.stringify(r.data), r.at.toISOString())
    const b = i * 9
    return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8}::jsonb,$${b + 9}::timestamptz)`
  })
  await qQuick(`insert into pro_run_journal (tenant_id, user_id, thread_id, task_id, conv, source, kind, data, at) values ${values.join(',')}`, params)
}

// What a tool's output was, without its words (review #176 — a mail's body, a page's words or a one-time code must never be kept): its
// size, the few fields a post-mortem reads (state · task_id), and when it failed, the first line of the failure with addresses cut to
// their site. parse: the caller's own reader of a tool's output (an MCP result's content list → its JSON).
const URL_RE = /\bhttps?:\/\/[^\s"'<>)]+/gi
const siteOf = (u) => { try { return new URL(u).origin } catch { return '[address]' } }
export function outputShape(raw, parse = null) {
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw ?? '')
  let o = null
  try { o = parse ? parse(raw) : JSON.parse(text) } catch { o = null }
  const obj = o && typeof o === 'object' && !Array.isArray(o) ? o : null
  const failed = obj ? (typeof obj.error === 'string' && obj.error ? obj.error : obj.isError ? 'error' : '') : (/^\s*error\b/i.test(text) ? text : '')
  return { bytes: text.length, ...(obj?.state ? { state: String(obj.state).slice(0, 30) } : {}), ...(obj?.task_id ? { task_id: String(obj.task_id).slice(0, 60) } : {}),
    ...(failed ? { error: firstLine(failed, 120) } : {}) }
}

// one line of an outcome as the journal keeps it: its first line, addresses cut to their site (a failed goto names the address and reset
// links carry codes; Playwright appends a call log that may quote a typed value — review #176)
export function firstLine(s, n = 160) { return maskToken(String(s ?? '').split('\n')[0]).replace(URL_RE, siteOf).slice(0, n) }

// The person's own rows of one task or one thread (a thread: its turns, its tasks, the tools its agent called), oldest first.
// since: rows from that time on (ISO), the same moment included — a row written in the same millisecond is not missed (the card drops the
// rows it already has). → [{at, source, kind, task_id, conv, data}]
// source: only rows of that source (route — a route's unexpected errors, which name no task or thread; routes/journal.js lets an
// administrator read their own)
// everyone: the route rows of everyone in the company (an administrator's post-mortem — the route checks who asks: routes/journal.js);
// only with source route and no task or thread, and each row then names its person (user_id)
export async function read({ userId, taskId = null, threadId = null, source = null, since = null, limit = READ_MAX, everyone = false } = {}) {
  if (!userId || (!taskId && !threadId && !SOURCES.has(source))) return []
  const all = everyone === true && source === 'route' && !taskId && !threadId
  await flush().catch(() => {})
  const where = ['tenant_id=$1', all ? '$2::text is not null' : 'user_id=$2']
  const params = [String(config.tenantId || ''), String(userId)]
  if (SOURCES.has(source)) { params.push(String(source)); where.push(`source=$${params.length}`) }
  if (taskId) { params.push(String(taskId)); where.push(`task_id=$${params.length}`) }
  // (a thread: its own rows and its tasks' — a task row names its thread too — and the gateway's rows of the conversations its turns went
  // to: a Lite tool call knows its conversation, not the chat it belongs to)
  if (threadId) {
    params.push(String(threadId))
    const t = `$${params.length}`
    where.push(`(thread_id=${t} or (thread_id is null and conv in (select distinct conv from pro_run_journal where tenant_id=$1 and user_id=$2 and thread_id=${t} and conv is not null)))`)
  }
  if (since && !Number.isNaN(Date.parse(since))) { params.push(new Date(since).toISOString()); where.push(`at >= $${params.length}::timestamptz`) }
  params.push(Math.max(1, Math.min(READ_MAX, Number(limit) || READ_MAX)))
  const rows = await q(`select at, source, kind, task_id, conv, user_id, data from (select * from pro_run_journal where ${where.join(' and ')} order by at desc, id desc limit $${params.length}) x order by at, id`, params)
    .catch((e) => { if (e?.code === '42P01') return []; throw e })
  return rows.map((r) => ({ at: r.at instanceof Date ? r.at.toISOString() : r.at, source: r.source, kind: r.kind, ...(r.task_id ? { task_id: r.task_id } : {}), ...(r.conv ? { conv: r.conv } : {}), ...(all ? { user_id: r.user_id } : {}), data: r.data || {} }))
}

// Rows past the days kept go, in slices (a long delete holds no lock for long). → how many went
export async function sweep({ days = LIMITS().days, slice = 5000, max = 2_000_000 } = {}) {
  if (!(Number(days) > 0)) return 0
  let gone = 0
  for (;;) {
    let n = 0
    try {
      [{ n }] = await q(`with d as (delete from pro_run_journal where id in (select id from pro_run_journal where at < now() - make_interval(days => $1) limit $2) returning 1)
                         select count(*)::int as n from d`, [Math.floor(Number(days)), slice])
    } catch (e) {
      if (e?.code !== '42P01') console.warn('[journal] sweep', String(e?.message || e).slice(0, 120))
      return gone
    }
    gone += n
    if (n < slice || gone >= max) return gone
  }
}

// how long a sign-in token still has, read from its own payload (not checked — only the number for the journal): seconds, or null
export function tokenLeft(jwt, now = Date.now()) {
  try {
    const p = JSON.parse(Buffer.from(String(jwt).split('.')[1], 'base64url').toString('utf8'))
    return Number.isFinite(p.exp) ? Math.round(p.exp - now / 1000) : null
  } catch { return null }
}

// (tests)
export const _test = { reset: () => { buffer = []; missingUntil = 0; backoffUntil = 0; warned = false; if (timer) clearTimeout(timer); timer = null }, pending: () => buffer.slice() }

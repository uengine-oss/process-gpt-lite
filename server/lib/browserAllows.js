// 지우기 승인 기억 — 그 사람 × 이 회사 × 사이트(호스트) × 지우기 (sql/081 pro_profile.browser_allows; spec agent-browser 「되돌릴 수 없는 일은
// 처음 한 번만 묻는다 — 판단 차례와 승인 기억」, 2026-12-10 D-1210-01). 사용자: 「사용자의 의도가 분명한 경우 그리고 한 번 정도 삭제를 내가
// 해준 경우에 대해서는 그 가드레일은 더 이상 먹힐 필요가 없어」.
// A removal the person approved on an agent task's card with 「다음부터 묻지 않기」 on (lib/browser.js effectGate) is kept here for their chat and
// project tasks; the intent question reads the lines of the action's own host (by_approval — the server matches the host, never the model). A
// schedule's memory is the schedule's consent's own (lib/scheduleLogins.js allow), never this one.
//   remember — one line more (a single statement: lines are added, never read and written back — two servers at once lose none)
//   linesFor — the lines of this person, this company, this host (the newest KEEP, the same question once)
//   list · revoke — Settings › 계정 › 「지우기 승인 기억」 (GET · DELETE /api/browser/allows; the person's own only)
//   revokeOne — one memory by its id: the 「거두기」 on a task card's line for a removal approved in words in the chat (DELETE
//   /api/browser/allows/:id — change chat-approval-memory). Each line has an id and says how it was approved (via: 'chat' | 'card')
// No column (sql/081 not run): nothing is kept (stored: false) and the list is empty with kept: false — the task's own lines still count
// (lib/browser.js task.allows).
import crypto from 'node:crypto'
import { q } from './supa.js'
import { config } from '../config.js'

export const KEEP = 6
const ROW_MAX = 60
export const CLS = 'irreversible'
const T = () => String(config.tenantId || '')
const bare = (h) => String(h || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
const noColumn = (e) => e?.code === '42703' || /browser_allows/.test(String(e?.message || '')) && /does not exist|column/.test(String(e?.message || ''))
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)

// → { stored } — the person's row must be there (made at sign-in); none, nothing is kept
export async function remember(userId, { host, line = '', task = null, cls = CLS, via = 'card' } = {}, { query = q } = {}) {
  const h = bare(host)
  if (!userId || !h) return { stored: false, why: 'no host' }
  const id = crypto.randomUUID()
  const entry = { id, tenant: T(), host: h, cls, line: clean(line, 300), at: new Date().toISOString(), by: String(userId), via: via === 'chat' ? 'chat' : 'card', ...(task ? { task: String(task) } : {}) }
  try {
    // (the newest ROW_MAX lines of every company and host stay — each read takes the newest KEEP of one host. The same column keeps the
    // person's own browser habits — lib/browserHabitsOwn.js, entries of another class: those stay as they are, never counted here)
    const rows = await query(`update pro_profile set browser_allows = (select coalesce(jsonb_agg(e order by e->>'at'), '[]'::jsonb) from (
        (select e from jsonb_array_elements(coalesce(browser_allows, '[]'::jsonb) || $2::jsonb) e where coalesce(e->>'cls', '') = $3 order by e->>'at' desc limit ${ROW_MAX})
        union all (select e from jsonb_array_elements(coalesce(browser_allows, '[]'::jsonb)) e where coalesce(e->>'cls', '') <> $3)) s)
      where user_id=$1 returning user_id`, [userId, JSON.stringify([entry]), cls])
    return { stored: rows.length > 0, ...(rows.length ? { id } : { why: 'no profile' }) }
  } catch (e) {
    if (noColumn(e)) return { stored: false, why: 'no_column' }
    throw e
  }
}

async function entriesOf(userId, query) {
  try {
    const [r] = await query('select browser_allows from pro_profile where user_id=$1', [userId])
    return { kept: true, all: Array.isArray(r?.browser_allows) ? r.browser_allows : [] }
  } catch (e) {
    if (noColumn(e)) return { kept: false, all: [] }
    throw e
  }
}
const mine = (x, h = null) => x && x.tenant === T() && x.cls === CLS && (!h || x.host === h)
// the newest KEEP of each host, the same question once (newest first)
function newest(list) {
  const seen = new Set()
  return [...list].sort((a, b) => String(b.at).localeCompare(String(a.at))).filter((x) => { const k = x.line; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, KEEP)
}

// → [{site, line, at}] — the lines of this host (none on an error: the card, as before)
export async function linesFor(userId, host, { query = q } = {}) {
  const h = bare(host)
  if (!userId || !h) return []
  const { all } = await entriesOf(userId, query).catch(() => ({ all: [] }))
  return newest(all.filter((x) => mine(x, h))).map((x) => ({ site: x.host, line: x.line, at: x.at }))
}

// Settings: → { kept, hosts: [{host, lines: [{line, at}], at}] } — this company's only
export async function list(userId, { query = q } = {}) {
  const { kept, all } = await entriesOf(userId, query)
  const by = new Map()
  for (const x of all.filter((y) => mine(y))) (by.get(x.host) || by.set(x.host, []).get(x.host)).push(x)
  const hosts = [...by].map(([host, xs]) => { const n = newest(xs); return { host, lines: n.map((x) => ({ line: x.line, at: x.at, ...(x.via === 'chat' ? { via: 'chat' } : {}) })), at: n[0]?.at || null } })
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
  return { kept, hosts }
}

// 거두기: this company's lines of that host go (one statement). → { removed }
export async function revoke(userId, host, { query = q } = {}) {
  const h = bare(host)
  if (!h) return { removed: 0 }
  try {
    const rows = await query(`update pro_profile set browser_allows = coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(browser_allows, '[]'::jsonb)) e
      where not (e->>'tenant' = $2 and e->>'host' = $3 and e->>'cls' = $4)), '[]'::jsonb) where user_id=$1 returning user_id`, [userId, T(), h, CLS])
    return { removed: rows.length }
  } catch (e) {
    if (noColumn(e)) return { removed: 0, why: 'no_column' }
    throw e
  }
}

// 거두기 of one memory (a task card's line for a removal approved in words in the chat): this company's line with that id goes, nothing else —
// one statement. → { removed, host, line, task } (removed 0: none of this person's, or gone already)
export async function revokeOne(userId, id, { query = q } = {}) {
  const key = String(id || '')
  if (!userId || !/^[0-9a-f-]{36}$/i.test(key)) return { removed: 0 }
  try {
    const [r] = await query(`with cur as (select browser_allows b from pro_profile where user_id=$1 for update),
        hit as (select e from cur, jsonb_array_elements(coalesce(cur.b, '[]'::jsonb)) e where e->>'id' = $2 and e->>'tenant' = $3 and e->>'cls' = $4 limit 1)
      update pro_profile set browser_allows = coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(browser_allows, '[]'::jsonb)) e
        where not (e->>'id' = $2 and e->>'tenant' = $3)), '[]'::jsonb)
      where user_id=$1 and exists (select 1 from hit) returning (select e from hit) as e,
        (select count(*) from jsonb_array_elements(browser_allows) x where x->>'host' = (select e->>'host' from hit) and x->>'tenant' = $3 and x->>'cls' = $4)::int as left`, [userId, key, T(), CLS])
    const e = r?.e || null
    // (left: the lines of that host still remembered — another card's approval, an older line: the next removal there may still not ask)
    return e ? { removed: 1, host: e.host, line: e.line, task: e.task || null, left: Number(r.left) || 0 } : { removed: 0 }
  } catch (e) {
    if (noColumn(e)) return { removed: 0, why: 'no_column' }
    throw e
  }
}

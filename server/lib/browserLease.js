// Which server holds a browser task under way, and what becomes of its card when that server is gone (2026-12-03, M-1202-08 — the next
// fix PR #195 left: production's run journal showed tasks waiting on the person's card cut off by a deploy's restart).
//
// A browser task lives in the memory of the server that runs it (lib/browser.js sessions: the browser, the wait on the card, the model's
// conversation) — a deploy (one pod, Recreate: 1~4 minutes of 502) ends it. Before this, the new server set every open task card to 「실패」
// at start, blind: the card kept the wait's own words (「승인 필요 · … 카드에서 승인하면 이어서 해요」), its question card stayed answerable
// (pressing 「승인」 showed ✓ and reached no task), the work done so far was never on the card (written only at the end) so 「다시 시도」
// found nothing to go on with, and a second server would have failed the first one's live tasks.
//
// Now the card says where it is held (content.held {by, at}: this server's id and the time it last said so — the database's clock), the
// server says so every BEAT ms for the cards it holds (lib/browser.js beat, with the work done so far), and a card whose holder has been
// silent past LEASE ms is cut off — honestly: 「끊김 · … — 다시 하기」 (need 'restart'), its question cards closed, its notice settled, a line
// in the run journal. 「다시 하기」 on the card resumes it from the card (POST /api/browser/again → lib/agent.js resumeTask): from where it
// stopped, the question asked again if it still matters. A server that is told to stop (SIGTERM — a deploy) cuts off its own at once
// (lib/browser.js interruptHeld); one that dies is found by the next server's sweep at start and, for a holder still within its lease then,
// by looking again at those cards only (startSweep). ADR openspec/adr/2026-12-03-browser-task-lease.md.
import os from 'node:os'
import crypto from 'node:crypto'
import { q } from './supa.js'
import { emit } from './bus.js'
import { L, withLang } from './lang.js'
import * as ASK from './askPerson.js'
import * as J from './runJournal.js'

// this server process — another process on the same pod (a restart) is another holder
export const SERVER_ID = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
const num = (v, d) => (Number(v) > 0 ? Number(v) : d)
// BEAT: how often a server says it still holds its cards; LEASE: how long a silent holder is waited for (three beats)
export const LIMITS = () => ({ beatMs: num(process.env.PRO_BROWSER_BEAT_MS, 30_000), leaseMs: num(process.env.PRO_BROWSER_LEASE_MS, 90_000) })
// the states of a card whose task is under way somewhere (running, waiting for the person, in line)
export const OPEN = ['running', 'needs_input', 'queued']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const uuids = (ids) => [...new Set((ids || []).map(String))].filter((x) => UUID.test(x))

// what a new or resumed card says of its holder (the next beat writes the database's own time)
export const heldNow = (me = SERVER_ID) => ({ by: me, at: new Date().toISOString() })

// An open card, read by the sweep: 'over' — not under way; 'mine' — this server holds it; 'held' — another server said so within the
// lease; 'gone' — nobody holds it any more: its holder has been silent past the lease, or nothing on it says who holds it (a card from
// before leases, or one whose server never said so). now: the database's clock (held.at is written with it).
export function verdict(content, { me = SERVER_ID, now = Date.now(), leaseMs = LIMITS().leaseMs } = {}) {
  const c = content || {}
  if (!OPEN.includes(c.state)) return 'over'
  const h = c.held && typeof c.held === 'object' ? c.held : null
  if (h?.by && h.by === me) return 'mine'
  const at = Date.parse(String(h?.at || ''))
  if (!h?.by || !Number.isFinite(at)) return 'gone'
  return now - at > leaseMs ? 'gone' : 'held'
}

// What a cut-off card becomes: ended (「실패」 — a task that goes on from a card needs one that is over), why in the person's language and
// what gets it going again, and what it was doing (was: its state, need: what it waited for, question: what its card asked). Everything
// of the live task that no longer stands goes (the stall line, the line's offers, the words heard, the holder). extra: what the server
// that cut it off still knew (its work so far — interruptHeld). Called inside the person's language (withLang).
export function interruptPatch(content, { at = new Date().toISOString(), question = '', by = 'restart', extra = null } = {}) {
  const c = content || {}
  const reason = L('서버가 다시 시작되면서 이 작업이 끊겼어요. 「다시 하기」를 누르면 멈춘 자리부터 이어서 해요.',
    'The server restarted and this task was cut off. Press "Try again" to go on from where it stopped.')
  const q0 = String(question || '').trim().slice(0, 300)
  return { ...(extra || {}), state: 'failed', need: 'restart', reason, summary: reason, stall: null, blocked: null, offer: null, order: null, pcLine: null, noFront: null,
    signingIn: null, answered: null, steered: null, held: null, resumedAt: null,
    interrupted: { at, by, was: c.state || null, ...(c.need ? { need: c.need } : {}), ...(q0 ? { question: q0 } : {}) } }
}

// Cut these open task cards off (rows: {id, content, user_id, lang, thread_id}) — the ones still open when written (a task that ended
// meanwhile keeps its end). Their pending question cards (a pick-one, an approval, a vault request) close (state 'expired', cutOff), their
// rooms stop saying 「입력 필요」, their notices go, and the run journal keeps a line. extra: id → more for its card. → the ids cut off
export async function interruptRows(rows, { query = q, by = 'restart', extra = {}, note = J.note, settle = () => ASK.resetTaskAsks() } = {}) {
  const list = (rows || []).filter((r) => r && UUID.test(String(r.id)))
  if (!list.length) return []
  const ids = list.map((r) => String(r.id))
  // what each one's card asked, while it is still pending
  const asked = await query(`select id::text as id, content->>'taskId' as task, coalesce(content->>'question', content->>'reason', '') as question
                               from pro_messages where kind in ('choice','vault') and content->>'state'='pending' and content->>'taskId' = any($1)`, [ids]).catch(() => [])
  const questionOf = new Map(asked.map((a) => [a.task, a.question]))
  const done = []
  for (const r of list) {
    const patch = withLang(r.lang || 'ko', () => interruptPatch(r.content, { question: questionOf.get(String(r.id)) || '', by, extra: extra[r.id] || null }))
    const [m] = await query(`update pro_messages set content = content || $2::jsonb where id=$1::uuid and kind='task' and content->>'state' = any($3) returning *`,
      [r.id, JSON.stringify(patch), OPEN]).catch((e) => { console.warn('[browser-lease] cut off', String(e.message || e).slice(0, 80)); return [] })
    if (!m) continue
    done.push(String(r.id))
    if (r.user_id) emit(String(r.user_id), 'message', m)
    note({ userId: r.user_id, threadId: r.thread_id || m.thread_id, taskId: r.id, source: 'browser', kind: 'interrupted', data: { by, was: r.content?.state || null, ...(r.content?.need ? { need: r.content.need } : {}) } })
  }
  if (!done.length) return done
  const closed = await query(`update pro_messages m set content = m.content || '{"state":"expired","cutOff":true}'::jsonb from pro_threads t
                               where t.id = m.thread_id and m.kind in ('choice','vault') and m.content->>'state'='pending' and m.content->>'taskId' = any($1)
                               returning m.*, t.user_id::text as owner`, [done]).catch(() => [])
  for (const c of closed) { const { owner, ...msg } = c; emit(owner, 'message', msg) }
  await query(`update pro_threads set status=null where status is not null and id in (select thread_id from pro_messages where id = any($1::uuid[]))`, [done]).catch(() => {})
  await Promise.resolve(settle()).catch((e) => console.warn('[browser-lease] notices', String(e.message || e).slice(0, 80)))
  console.log(`[browser-lease] ${done.length} task card(s) cut off (${by})`)
  return done
}

// The open task cards (or these ones: ids) and what to do with them: the ones nobody holds any more are cut off now; the ones another
// server still holds are left, to be looked at again. tenant: only the cards of that company's people (a development or test server that
// shares the database with others — never another company's cards). → {interrupted: ids, watching: ids}
export async function sweep({ ids = null, me = SERVER_ID, query = q, leaseMs = LIMITS().leaseMs, interrupt = interruptRows, tenant = null } = {}) {
  const only = ids ? uuids(ids) : null
  if (only && !only.length) return { interrupted: [], watching: [] }
  const params = [OPEN, ...(only ? [only] : []), ...(tenant ? [String(tenant)] : [])]
  const rows = await query(`select m.id::text as id, m.thread_id::text as thread_id, m.content, t.user_id::text as user_id, to_jsonb(p)->>'lang' as lang,
                                   (extract(epoch from now()) * 1000)::float8 as db_now
                              from pro_messages m join pro_threads t on t.id = m.thread_id left join pro_profile p on p.user_id = t.user_id
                             where m.kind='task' and m.content->>'state' = any($1) ${only ? 'and m.id = any($2::uuid[])' : ''}
                               ${tenant ? `and exists (select 1 from users u where u.id = t.user_id and u.tenant_id = $${params.length})` : ''}`, params)
  const gone = [], watching = []
  for (const r of rows) {
    const v = verdict(r.content, { me, now: Number(r.db_now) || Date.now(), leaseMs })
    if (v === 'gone') gone.push(r)
    else if (v === 'held') watching.push(r.id)
  }
  const interrupted = gone.length ? await interrupt(gone, { query }) : []
  return { interrupted, watching }
}

// At a server's start: the sweep, then the cards another server still held then — looked at again every beat until they are over or cut
// off (a holder that went away without saying so is found within a lease). → stop()
export function startSweep({ run = sweep, everyMs = LIMITS().beatMs, tenant = null } = {}) {
  let stopped = false, timer = null
  const again = (ids) => {
    if (stopped || !ids.length) return
    timer = setTimeout(async () => {
      const r = await run({ ids, ...(tenant ? { tenant } : {}) }).catch((e) => { console.warn('[browser-lease] sweep', String(e.message || e).slice(0, 80)); return { watching: ids } })
      again(r.watching || [])
    }, everyMs)
    timer.unref?.()
  }
  const first = run(tenant ? { tenant } : undefined).then((r) => { if (r.watching.length) console.log(`[browser-lease] ${r.watching.length} task card(s) held by another server — looked at again`); again(r.watching); return r })
    .catch((e) => { console.warn('[browser-lease] sweep', String(e.message || e).slice(0, 80)); return { interrupted: [], watching: [] } })
  return { first, stop: () => { stopped = true; clearTimeout(timer) } }
}

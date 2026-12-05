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
// server says so every BEAT ms for the cards it holds (lib/browser.js beat, with what changed of the work done so far), and a card whose
// holder has been silent past LEASE ms is cut off — honestly: 「끊김 · … — 다시 하기」 (need 'restart'), its question cards closed, its
// notice settled, a line in the run journal. 「다시 하기」 on the card claims it (again: queued, held by the server that took the press) and
// resumes it from the card (lib/agent.js resumeTask): from where it stopped, the question asked again if it still matters. A server that
// is told to stop (SIGTERM — a deploy) stops its tasks and cuts off their cards at once (lib/browser.js interruptHeld); one that dies is
// found by the next server's sweep at start and, for a holder still within its lease then, by looking again at those cards only
// (startSweep).
// A cut is made only on what the sweep saw: the same holder, still silent past the lease on the database's clock (independent review
// 12-03 — a holder that said so meanwhile keeps its card). A holder that finds its card no longer its own (a beat, a write) stops its task
// there and writes nothing more to it (lib/browser.js lose). ADR openspec/changes/archive/2026-12-03-browser-task-lease/design.md.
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

// what a new card is posted with — this server's clock for the moment until hold() writes the database's (lib/browser.js, right after
// the card is up): a card is never up without a holder
export const heldNow = (me = SERVER_ID) => ({ by: me, at: new Date().toISOString() })
// This server holds this card now — the database's time — while it is still its own (a card cut off meanwhile, or taken by another
// server's 「다시 하기」, is never taken back). → whether it still holds it
export async function hold(id, { me = SERVER_ID, query = q } = {}) {
  const r = await query(`update pro_messages set content = jsonb_set(content, '{held}', coalesce(content->'held', '{}'::jsonb) || jsonb_build_object('by', $2::text, 'at', now()))
                          where id=$1::uuid and kind='task' and content->'held'->>'by' = $2 returning id`, [id, me])
  return r.length > 0
}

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
// of the live task that no longer stands goes (the stall line, the line's offers, the words heard, the holder, the claim of a 「다시 하기」).
// extra: what the server that cut it off still knew (its work so far — interruptHeld). by: 'restart' (a sweep), 'stop' (the server was
// told to stop), 'again' (a 「다시 하기」 that did not get going on this server). Called inside the person's language (withLang).
export function interruptPatch(content, { at = new Date().toISOString(), question = '', by = 'restart', extra = null } = {}) {
  const c = content || {}
  const reason = by === 'again'
    ? L('이어서 하려던 작업을 시작하지 못했어요. 「다시 하기」를 누르면 멈춘 자리부터 이어서 해요.',
      'The task could not get going again. Press "Do it again" to go on from where it stopped.')
    : L('서버가 다시 시작되면서 이 작업이 끊겼어요. 「다시 하기」를 누르면 멈춘 자리부터 이어서 해요.',
      'The server restarted and this task was cut off. Press "Do it again" to go on from where it stopped.')
  const q0 = String(question || '').trim().slice(0, 300)
  // (a claim cut off again keeps what the first cut said it waited for: its question card was closed then)
  const was = by === 'again' || (c.resumedAt && c.interrupted && c.state === 'queued') ? c.interrupted || {} : {}
  return { ...(extra || {}), state: 'failed', need: 'restart', reason, summary: reason, stall: null, blocked: null, offer: null, order: null, pcLine: null, noFront: null,
    signingIn: null, answered: null, steered: null, held: null, resumedAt: null,
    interrupted: { at, by, was: was.was || c.state || null, ...((was.need || c.need) ? { need: was.need || c.need } : {}), ...((q0 || was.question) ? { question: q0 || was.question } : {}) } }
}

// Cut these open task cards off (rows: {id, content, user_id, lang, thread_id}) — only while each is still as the caller saw it: open, held
// by the same holder (mine: this server — interruptHeld · a 「다시 하기」 that did not get going; else the one on the row), and — for another
// server's card — still silent past the lease on the database's clock (a holder that said so meanwhile keeps it: independent review 12-03).
// Their pending question cards (a pick-one, an approval, a vault request) close (state 'expired', cutOff), their rooms stop saying
// 「입력 필요」 (when no other task of the room is under way), their notices go, and the run journal keeps a line. extra: id → more for its
// card; questions: id → what it asked (a task stopped here before its card was read). flush: written with the notices, not after them (the
// stop's three seconds). run: only while the card is still held by that run (held.run — a 「다시 하기」 claim's own: again). → the ids cut off
export async function interruptRows(rows, { query = q, by = 'restart', extra = {}, questions = {}, mine = null, run = null, leaseMs = LIMITS().leaseMs, note = J.note,
  settle = () => ASK.resetTaskAsks(), flush = () => 0 } = {}) {
  const list = (rows || []).filter((r) => r && UUID.test(String(r.id)))
  if (!list.length) return []
  const ids = list.map((r) => String(r.id))
  // what each one's card asked, while it is still pending
  const asked = await query(`select id::text as id, content->>'taskId' as task, coalesce(content->>'question', content->>'reason', '') as question
                               from pro_messages where kind in ('choice','vault') and content->>'state'='pending' and content->>'taskId' = any($1)`, [ids]).catch(() => [])
  const questionOf = new Map(asked.map((a) => [a.task, a.question]))
  const done = []
  for (const r of list) {
    const patch = withLang(r.lang || 'ko', () => interruptPatch(r.content, { question: questionOf.get(String(r.id)) || questions[r.id] || '', by, extra: extra[r.id] || null }))
    const holder = mine || String(r.content?.held?.by || '')
    // (another server's card: still silent past the lease, by the database's clock — mine, or a card nobody holds: no lease to wait)
    const lease = !mine && holder ? leaseMs : null
    const [m] = await query(`update pro_messages set content = content || $2::jsonb
                              where id=$1::uuid and kind='task' and content->>'state' = any($3) and coalesce(content->'held'->>'by', '') = $4
                                and ($5::float8 is null or coalesce(content->'held'->>'at', '') !~ '^\\d{4}-\\d\\d-\\d\\d'
                                     or (content->'held'->>'at')::timestamptz < now() - make_interval(secs => $5::float8 / 1000))
                                and ($6::text is null or content->'held'->>'run' = $6)
                              returning *`,
    [r.id, JSON.stringify(patch), OPEN, holder, lease, run]).catch((e) => { console.warn('[browser-lease] cut off', String(e.message || e).slice(0, 80)); return [] })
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
  // (the room says what its other tasks still under way say — 「입력 필요」 while one of them waits, 「작업 중」 while one runs — else nothing;
  // the screens hear it)
  const rooms = await query(`with r as (
                               select t.id, case when bool_or(o.content->>'state' = 'needs_input') then 'needs_input' when bool_or(o.content->>'state' = 'running') then 'working' end as next
                                 from pro_threads t left join pro_messages o on o.thread_id = t.id and o.kind='task' and o.content->>'state' = any($2)
                                where t.status is not null and t.id in (select thread_id from pro_messages where id = any($1::uuid[]))
                                group by t.id)
                             update pro_threads t set status = r.next from r where t.id = r.id and t.status is distinct from r.next returning t.*`, [done, OPEN]).catch(() => [])
  for (const t of rooms) emit(String(t.user_id), 'thread', t)
  await Promise.all([
    Promise.resolve().then(settle).catch((e) => console.warn('[browser-lease] notices', String(e?.message || e).slice(0, 80))),
    Promise.resolve().then(flush).catch(() => 0),
  ])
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
  // (cut off only as seen: the same holder, still silent past the lease — interruptRows)
  const interrupted = gone.length ? await interrupt(gone, { query, leaseMs }) : []
  return { interrupted, watching }
}

// What must go through once at a server's start (the sweep, the reset of vault requests): tried now, and — when the database does not
// answer (in recovery at start) — again later and later (retryMs) until it has gone through once; the start goes on meanwhile.
// → { first: the first try's answer (fallback when it failed), stop() }
export const RETRY_MS = [5_000, 15_000, 60_000, 300_000]
export function retrying(fn, { retryMs = RETRY_MS, label = 'start', fallback = null } = {}) {
  let stopped = false, timer = null
  const attempt = (n) => Promise.resolve().then(fn).catch((e) => {
    const wait = retryMs[Math.min(n, retryMs.length - 1)]
    console.warn(`[browser-lease] ${label} (again in ${Math.round(wait / 1000)}s)`, String(e?.message || e).slice(0, 80))
    if (!stopped) { timer = setTimeout(() => { attempt(n + 1) }, wait); timer.unref?.() }
    return fallback
  })
  return { first: attempt(0), stop: () => { stopped = true; clearTimeout(timer) } }
}

// At a server's start: the sweep, then the cards another server still held then — looked at again every beat until they are over or cut
// off (a holder that went away without saying so is found within a lease). A sweep that fails (the database in recovery at start) is
// tried again, later and later (retryMs), until one has gone through. → { first: the first try's answer, stop() }
export function startSweep({ run = sweep, everyMs = LIMITS().beatMs, tenant = null, retryMs = RETRY_MS } = {}) {
  let stopped = false, timer = null
  const later = (ms, fn) => { if (stopped) return; timer = setTimeout(fn, ms); timer.unref?.() }
  const again = (ids) => {
    if (!ids.length) return
    later(everyMs, async () => {
      const r = await run({ ids, ...(tenant ? { tenant } : {}) }).catch((e) => { console.warn('[browser-lease] sweep', String(e.message || e).slice(0, 80)); return { watching: ids } })
      again(r.watching || [])
    })
  }
  const tries = retrying(() => run(tenant ? { tenant } : undefined)
    .then((r) => { if (r.watching.length) console.log(`[browser-lease] ${r.watching.length} task card(s) held by another server — looked at again`); again(r.watching); return r }),
  { retryMs, label: 'sweep', fallback: { interrupted: [], watching: [], failed: true } })
  return { first: tries.first, stop: () => { stopped = true; tries.stop(); clearTimeout(timer) } }
}

// 「다시 하기」 on a card cut off by a restart (POST /api/browser/again): claimed in the same statement that checks it — once (resumedAt),
// queued, held by this server (the database's clock) — so a press that dies before the task is under way (this server stopped, the
// resume failed) leaves a card the sweep finds again, never a card whose button only answers 409 (independent review 12-03). Then the
// task goes on from the card (resume — lib/agent.js resumeTask); once it is over, a card still claimed by this server with no task of it
// here (live), whose run was not let go here and which is still held by this claim (held.run: its own token, taken over by the resume it
// started — another run of the card, a resume from the chat on this server, never takes a claimed card: lib/browser.js earlierTask), is
// put back as 「끊김 · … — 다시 하기」 — never a card another run holds now (confirmation review 12-03). → { status: 200 | 400 | 409, claim, run,
// settled }
export async function again({ userId, taskId, resume, me = SERVER_ID, query = q, live = () => false, interrupt = interruptRows } = {}) {
  const [id] = uuids([taskId])
  if (!id) return { status: 400 }
  const claim = crypto.randomUUID()
  const [m] = await query(`update pro_messages m set content = m.content || jsonb_build_object('state', 'queued', 'need', null, 'reason', '', 'summary', '', 'stall', null,
                                   'resumedAt', now(), 'held', jsonb_build_object('by', $3::text, 'at', now(), 'run', $4::text))
                              from pro_threads t
                             where m.id=$1::uuid and t.id=m.thread_id and t.user_id::text=$2 and m.kind='task' and m.content->>'state'='failed' and m.content->>'need'='restart'
                               and coalesce(m.content->>'resumedAt', '') = '' returning m.*`, [id, String(userId), me, claim])
  if (!m) return { status: 409 }
  emit(String(userId), 'message', m)
  let run
  try { run = Promise.resolve(resume({ threadId: String(m.thread_id), id, claim })) } catch (e) { run = Promise.reject(e) }
  // (a run let go here — its card cut off by this server's stop, or no longer this server's: lib/browser.js lose — is not put back: the
  // stop cuts it off itself, with what it asked)
  const settled = run.then((r) => r, (e) => { console.warn('[browser-lease] again', String(e?.message || e).slice(0, 80)); return null })
    .then((r) => (r?.lost || live(id) ? [] : release(id, { me, claim, query, interrupt })))
    .catch((e) => { console.warn('[browser-lease] again release', String(e?.message || e).slice(0, 80)); return [] })
  return { status: 200, id, threadId: String(m.thread_id), claim, run, settled }
}
// A card this claim (or the run that took it with it) still holds, open, with no task of it here any more: 「끊김 · … — 다시 하기」 again —
// the run check is in the cut's own UPDATE (interruptRows run), so a run that took the card meanwhile keeps it
async function release(id, { me = SERVER_ID, claim, query = q, interrupt = interruptRows } = {}) {
  const rows = await query(`select m.id::text as id, m.thread_id::text as thread_id, m.content, t.user_id::text as user_id, to_jsonb(p)->>'lang' as lang
                              from pro_messages m join pro_threads t on t.id = m.thread_id left join pro_profile p on p.user_id = t.user_id
                             where m.id = $1::uuid and m.kind='task' and m.content->>'state' = any($2) and m.content->'held'->>'by' = $3 and m.content->'held'->>'run' = $4`,
  [id, OPEN, me, claim])
  return rows.length ? interrupt(rows, { query, by: 'again', mine: me, run: claim }) : []
}

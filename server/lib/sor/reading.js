// 회사 자료 — 원본 읽기의 차례(change data-ask-anywhere, design D3). 읽어야 하는 물음 하나가 일감 하나고, 일감은 물은 것의 행(pro_sor_questions)이다.
//   start 줄에 넣는다 · wait 기다리며 어디까지 읽었는지 알린다 · stop 멈춘다 · redo 같은 계획으로 다시 읽는다
//   tick 자리가 있으면 하나를 맡아 읽는다(한 사람 · 회사 · 전체의 수 안에서) · sweep 임대가 끊긴 것은 「끝까지 읽지 못했다」
// 행이 없어지거나 상태가 바뀌면 읽던 서버가 스스로 멈춘다. 서버마다의 기억에는 아무것도 두지 않는다(같은 서버의 멈추기를 빨리 하려는 손잡이만).
// pdfPageJobs.js 와 함께 쓰지 않는 까닭: 저쪽은 파일의 복사본과 다시 하기 · 남긴 답이 있고, 이쪽은 물음을 지우면 함께 없어지고 사람마다의 자리와 「앞에 몇」이 있다.
// 함께 뽑으면 다른 점만 매개변수로 남는다. 맡는 법(claim 잠금 · 임대 · 늘리기)만 같은 꼴로 둔다.
import crypto from 'node:crypto'
import os from 'node:os'
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { lang, withLang, asUser } from '../lang.js'
import { jobOf } from '../usage.js'
import { slots } from '../slots.js'
import { L } from './say.js'
import * as AC from './access.js'
import * as S from './stats.js'
import * as SC from './scope.js'
import * as OR from './originals.js'
import { UUID, err } from './types.js'

const num = (v, normal) => { const n = Number(v); return v !== undefined && v !== '' && Number.isInteger(n) && n > 0 && n <= 1000 ? n : normal }
export const caps = () => ({ person: num(process.env.PRO_SOR_READ_PERSON, 1), company: num(process.env.PRO_SOR_READ_COMPANY, 3), all: num(process.env.PRO_SOR_READ_ALL, 30), server: num(process.env.PRO_SOR_READ_SERVER, 6) })
// leaseS · beatMs: a server that died is known within a minute · keepS: how long one nobody waits at a screen for may stand in line · again: how long the same question gets the same answer
export const TIMES = { leaseS: 30, beatMs: 10_000, pollMs: 500, tickMs: 1500, keepS: 900, againS: 600, dayH: 24 }
export const workerOn = () => String(process.env.PRO_SOR_READ_WORKER || 'on').toLowerCase() !== 'off'
export const WORKER_ID = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
const T = () => config.tenantId, nap = (ms) => new Promise((r) => setTimeout(r, ms))
const MINE = 'tenant_id = $1 and user_id::text = $2 and id::text = $3', OPEN = `read_state in ('wait', 'run')`
const stopped = () => err(499, L('그만뒀어요.', 'Stopped.'), 'gone')
export const keyOf = (user, { scope, room, said, more = null }) => crypto.createHash('sha1').update(JSON.stringify([String(user.id), scope, [...(room || [])].map(String).sort(), said.trim(), more])).digest('hex')

// ---------- asked ----------
// the question's row becomes the job. keep: nobody has to stay for it (a chat, an agent's tool)
export async function start(user, id, { key, what, plan, room = null, keep = false }) {
  await q(`update pro_sor_questions set read_state = 'wait', read_key = $4, read_how = $5, read_total = null, read_done = 0, read_values = null, read_result = null, read_why = null, read_by = null, read_asked = now(), read_ended = null, read_until = now() + make_interval(secs => $6) where ${MINE}`,
    [T(), String(user.id), String(id), key, JSON.stringify({ what, plan, room, keep, lang: lang() }), keep ? TIMES.keepS : TIMES.leaseS])
  poke()
}
// the same question of the same person, being read or just read → its id
export async function same(user, key) {
  const [r] = await q(`select id::text as id from pro_sor_questions where tenant_id = $1 and user_id::text = $2 and read_key = $3 and (${OPEN} or (read_state = 'done' and read_result is not null and read_ended > now() - make_interval(secs => $4))) order by created_at desc limit 1`, [T(), String(user.id), key, TIMES.againS])
  return r?.id || null
}
export async function stop(user, id) {
  const r = UUID.test(String(id)) ? await q(`update pro_sor_questions set read_state = 'stopped', read_values = null, read_result = null, read_ended = now(), read_until = null where ${MINE} and ${OPEN} returning id`, [T(), String(user.id), String(id)]) : []
  mine.get(String(id))?.abort()
  return { ok: true, stopped: r.length > 0 }
}
// 「다시 찾기」: by the plan it was read with, without asking the model for one again
export async function redo(user, id, on = {}) {
  const [r] = UUID.test(String(id)) ? await q(`select said, scope, read_state, read_key, read_how from pro_sor_questions where ${MINE} and read_how is not null`, [T(), String(user.id), String(id)]) : []
  if (!r) throw AC.denied()
  // (room: who reads the answer now — people may have come into the room or left it since. What was read for others is not this question's any more)
  const ids = (x) => [...(x || [])].map(String).sort().join(), other = on.room !== undefined && ids(on.room) !== ids(r.read_how.room), going = ['wait', 'run'].includes(r.read_state)
  if (other && going) await stop(user, id)
  if (other || !going) await start(user, id, { ...r.read_how, key: other ? null : r.read_key, room: other ? on.room : r.read_how.room, keep: !!on.keep })
  return { said: r.said, ...(other ? { more: (await SC.resolve(user, r.scope, { room: on.room })).more } : {}), ...await wait(user, id, on) }
}
// → {kind: answer, result} · {kind: stopped} · {kind: failed, message} · {kind: reading} once maxMs is over
export async function wait(user, id, { live = null, signal = null, keep = false, maxMs = Infinity } = {}) {
  const until = Date.now() + maxMs, args = [T(), String(user.id), String(id)]
  let last = ''
  for (;;) {
    if (signal?.aborted) { if (!keep) await stop(user, id); throw stopped() }
    // (whoever waits at a screen keeps its place in the line)
    const [r] = await q(`with me as (update pro_sor_questions set read_until = case when read_state = 'wait' and not coalesce((read_how->>'keep')::boolean, false) then now() + make_interval(secs => ${TIMES.leaseS}) else read_until end where ${MINE} returning *)
      select me.read_state as st, me.read_total as total, me.read_done as done, me.read_result as result, me.read_why as why, me.read_until < now() as late, case when me.read_state = 'wait' then (select count(*)::int from pro_sor_questions o where o.tenant_id = me.tenant_id and o.id <> me.id and o.${OPEN} and o.read_asked < me.read_asked) end as ahead from me`, args)
    if (!r) throw stopped() // (the question was deleted)
    if (r.st === 'done') { if (!r.result) return { kind: 'failed', id, message: L('읽은 것이 지워졌어요. 다시 찾아 주세요.', 'What was read has been cleared. Look again.') }; return { kind: 'answer', id, result: r.result, plan: r.result.plan, connection: null } }
    if (r.st === 'stopped') return { kind: 'stopped', id, message: L('멈췄어요.', 'Stopped.') }
    if (r.st === 'failed' || r.late) { if (r.late) await sweep(); return { kind: 'failed', id, message: whyNot(r.st === 'failed' ? r.why : 'lost') } }
    const now = r.st === 'wait' ? { phase: 'line', ahead: r.ahead, id } : { phase: 'read', done: r.done || 0, total: r.total, id }, said = JSON.stringify(now)
    if (said !== last) { last = said; await live?.(now) }
    if (Date.now() > until) return { kind: 'reading', id, ...now }
    await nap(TIMES.pollMs)
  }
}
const whyNot = (why) => (why === 'lost' || !why ? L('끝까지 읽지 못했어요. 다시 찾아 주세요.', "Couldn't read to the end. Look again.") : why)

// the question was deleted: what was being read of it stops at once here, and with its next beat on another server
export const dropped = (ids) => { for (const id of ids) mine.get(String(id))?.abort() }

// ---------- read ----------
const mine = new Map(), places = slots()
let timer = null, with_ = {}, ending = false, ticking = false, there = false
const poke = () => { if (timer) setImmediate(() => tick()) }
export async function claim() {
  const cap = caps(), c = await pool.connect()
  try {
    await c.query('begin')
    await c.query(`select pg_advisory_xact_lock(hashtext('sor-read-claim'))`)
    const { rows } = await c.query(`with run as (select tenant_id, user_id from pro_sor_questions where read_state = 'run' and read_until > now()),
      next as (select w.id from pro_sor_questions w where w.read_state = 'wait' and w.read_until > now() and ($5::text[] is null or w.tenant_id = any($5)) and (select count(*) from run) < $3
        and (select count(*) from run r where r.tenant_id = w.tenant_id) < $2 and (select count(*) from run r where r.tenant_id = w.tenant_id and r.user_id = w.user_id) < $1 order by w.read_asked limit 1 for update of w skip locked)
      update pro_sor_questions u set read_state = 'run', read_by = $4, read_until = now() + make_interval(secs => ${TIMES.leaseS}) from next where u.id = next.id returning u.id::text as id, u.tenant_id, u.user_id::text as user_id, u.scope, u.said, u.read_how as how`,
      [cap.person, cap.company, cap.all, WORKER_ID, await served()])
    await c.query('commit')
    return rows[0] || null
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
async function served() { if (config.tenantFromHeader) return null; const { tenants } = await import('../tenant.js'); return tenants() }
const HELD = `id::text = $1 and read_state = 'run' and read_by = $2`
export async function perform(job, deps = {}) {
  const quit = new AbortController(), hold = (set = '', params = []) => q(`update pro_sor_questions set read_until = now() + make_interval(secs => ${TIMES.leaseS})${set} where ${HELD} returning id`, [job.id, WORKER_ID, ...params]).then((r) => { if (!r.length) quit.abort() })
  mine.set(job.id, quit)
  const beat = setInterval(() => hold().catch((e) => console.warn('[company data] read', e.code || e.message)), deps.beatMs || TIMES.beatMs)
  beat.unref?.()
  try {
    const [u] = await q('select max(email) as email, max(username) as name from users where id::text = $1', [job.user_id]), user = { id: job.user_id, email: u?.email || null, name: u?.name || '' }
    const s = await SC.resolve(user, job.scope, { room: job.how.room }), { what, plan } = job.how, given = { w: s.rw, scope: SC.forRun(s), signal: quit.signal }
    for (let n = 0; ; n++) {
      const got = await read({ user, w: s.rw, scope: given.scope, people: [user.id, ...(job.how.room || [])] }, plan, what, { ...deps, signal: quit.signal, on: (done, total) => hold(', read_done = $3, read_total = $4', [done, total]) })
      const result = await S.run(user, null, plan, { ...given, fresh: true, read: got })
      if (!result.list) {
        const { limit, order, measures, group, chart, ...rest } = plan
        result.matches = (await S.run(user, null, { table: rest.table, where: rest.where, list: [{ column: 'name' }, { column: OR.READ }] }, { ...given, read: got })).list
      }
      if (quit.signal.aborted) throw stopped()
      const kept = await q(`update pro_sor_questions set read_state = 'done', read_values = $3, read_result = $4, read_tokens = $5, read_ended = now(), read_until = null, source = 'read', whole = $6, store_ms = $7, wait_ms = $8, plan = $9 where ${HELD} and not coalesce((read_how->>'stale')::boolean, false) returning id`,
        [job.id, WORKER_ID, JSON.stringify(Object.fromEntries(got.values)), JSON.stringify(result), got.tokens, result.whole, Math.round(result.store_ms), Math.round(result.waited_ms), JSON.stringify(result.plan)])
      if (kept.length) return { done: true }
      // (a value was erased while this read: read again without it. Not for ever)
      if (n >= 2 || !(await q(`update pro_sor_questions set read_how = read_how - 'stale' where ${HELD} returning id`, [job.id, WORKER_ID])).length) throw stopped()
    }
  } catch (e) {
    if (quit.signal.aborted) return { stopped: true }
    console.warn('[company data] read', e.code || '', e.status ? '' : e.message)
    await q(`update pro_sor_questions set read_state = 'failed', read_why = $3, read_values = null, read_ended = now(), read_until = null where ${HELD}`, [job.id, WORKER_ID, e.status && e.code !== 'query' ? String(e.message).slice(0, 400) : null]).catch(() => {})
    return { failed: true }
  } finally { clearInterval(beat); mine.delete(job.id) }
}
// the reading itself, within 90 seconds: what wasn't read by then is told as not read
export async function read(x, plan, what, { signal, on = null, chatFn = null, maxMs = OR.LIMITS.ms } = {}) {
  const until = Date.now() + maxMs, time = new AbortController(), t = setTimeout(() => time.abort(), maxMs), both = AbortSignal.any([time.signal, ...(signal ? [signal] : [])])
  try {
    const { rows, total } = await OR.gather(x, plan, what, { signal, until }), n = rows.length
    let done = rows.filter((r) => !r.parts.length).length
    await on?.(done, n)
    const { values, tokens, failed } = await OR.judge(rows, what, { chatFn, signal: both, onDone: (k) => on?.(done += k, n) })
    if (signal?.aborted) throw stopped()
    if (failed && !values.size) throw time.signal.aborted ? err(503, L('90초 안에 다 읽지 못했어요. 기간이나 조건을 좁혀 다시 물어봐 주세요.', "Couldn't read in 90 seconds. Narrow the period or the conditions."), 'slow') : err(503, L('지금은 답하지 못해요. 잠시 뒤에 다시 물어봐 주세요.', "This can't be answered right now. Try again shortly."), 'model')
    const over = OR.settle(rows, values, time.signal.aborted ? 'late' : 'model')
    return { column: OR.columnOf(what), proc: what.proc, name: what.name, rule: what.rule, ids: rows.map((r) => r.id), over, lacks: over.lacks, total, values, tokens }
  } finally { clearTimeout(t) }
}

export async function sweep() {
  await q(`update pro_sor_questions set read_state = 'failed', read_why = null, read_values = null, read_ended = now(), read_until = null where ${OPEN} and read_until < now()`)
}
// (saved.js: a day after it was read)
export const clear = () => q(`update pro_sor_questions set read_values = null, read_result = null where (read_values is not null or read_result is not null) and read_ended < now() - make_interval(hours => ${TIMES.dayH})`)
export async function tick(deps = with_) {
  if (ticking || ending) return
  ticking = true
  try {
    if (!there) { const [r] = await q(`select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_sor_questions' and column_name = 'read_state') as ok`); if (!(there = r.ok)) return }
    await sweep()
    for (;;) {
      const place = places.take('read', { perUser: caps().server, atOnce: caps().server })
      if (place.refused) break
      let job = null
      try { job = await claim() } catch (e) { place.release(); throw e }
      if (!job) { place.release(); break }
      const { withTenant } = await import('../tenant.js')
      withTenant(job.tenant_id, () => asUser(job.user_id, () => withLang(job.how.lang || 'ko', () => perform(job, deps)), jobOf('data_read'))).catch((e) => console.warn('[company data] read', e.message)).finally(() => { place.release(); poke() })
    }
  } catch (e) { console.warn('[company data] read worker', e.code || e.message) } finally { ticking = false }
}
export function startReadWorker({ keepAlive = false, tickMs = TIMES.tickMs, ...deps } = {}) {
  if (timer) return
  ending = false; with_ = deps; timer = setInterval(() => tick(), tickMs)
  if (!keepAlive) timer.unref?.()
  tick()
}
// (one left behind is told as not read to the end once its lease runs out)
export async function stopReadWorker({ graceMs = 25_000 } = {}) {
  ending = true; clearInterval(timer); timer = null
  const until = Date.now() + graceMs
  while (places.stats().all > 0 && Date.now() < until) await nap(200)
  return places.stats()
}

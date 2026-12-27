// 「목표 정하기」의 일거리 — 요청은 일거리를 넣고 곧바로 끝나고, 서버가 뒤에서 읽고 쓴다 (change goals-draft-from-history).
// 왜: 전에는 요청 하나가 모델의 답을 기다렸다. 45초를 넘기면 502 로 답했는데, 앞단 게이트웨이는 502 의 몸을 제 오류 페이지로 바꾸어 까닭도 다시 하기의 뜻도
// 사람에게 닿지 않았다(「서버가 응답하지 못했어요」). 답이 오는 중에 창을 닫으면 처음부터였다.
// 방식은 그림 PDF 의 쪽 읽기(lib/pdfPageJobs.js, 086)와 같다: 행 하나가 일 하나(098), for update skip locked 로 집고, 임대를 늘리며 일하고, 임대가 끝나면
// 다른 서버가 한 번 더 집는다. 넣은 서버가 곧바로 집으므로 기다림은 없다. 여러 서버여도 프로젝트마다 살아 있는 일은 하나(부분 유일 색인).
// 결과는 목표가 아니라 이 주인에게만 보이는 초안이다. 정하면 지우고, 그러지 않아도 keepHours 뒤 지운다. 옮긴 구절의 메시지가 그사이 지워졌으면 읽을 때 빼고 행에서도 지운다.
import os from 'node:os'
import crypto from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { config } from '../config.js'
import { q, pool } from './supa.js'
import { emit } from './bus.js'
import { L, lang, withLang, asUser } from './lang.js'
import { chatJson } from './llm.js'
import { forProject, jobOf } from './usage.js'
import { slots } from './slots.js'
import { countCall } from './projectCalls.js'
import * as PG from './projectGoals.js'
import * as S from './projectGoalStart.js'

// (running at once: on this server · for one person · for one company, on every server — the rest wait their turn in the table)
export const JOBS = { parallel: 6, perPerson: 2, perCompany: 12, tickMs: 2000, leaseMs: 60_000, beatMs: 15_000, keepHours: 24, retryMs: 30_000, lookMs: 300_000 }
const WORKER = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
const LIVE = `status in ('queued','running')`
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const fail = (status, message, code) => Object.assign(new Error(message), { status, code })
const noTable = (e) => { if (e.code === '42P01') throw fail(503, L('아직 준비하는 중이에요. 잠시 뒤 다시 해 주세요.', 'This is still being set up. Try again in a moment.'), 'not_ready'); throw e }

// ---------- why it did not come, in words ----------
const WHY = {
  timeout: () => L('읽을 내용이 많거나 AI에 요청이 몰려 제때 답하지 못했어요.', 'There was a lot to read, or the AI was busy, and it did not answer in time.'),
  cut: () => L('AI의 답이 너무 길어 끝까지 받지 못했어요.', "The AI's answer was too long to come through whole."),
  model: () => L('AI가 지금 답하지 못했어요.', "The AI couldn't answer just now."),
  unread: () => L('AI의 답을 알아볼 수 없었어요.', "The AI's answer couldn't be read."),
  lease: () => L('자료를 읽던 서버가 멈췄어요.', 'The server that was reading stopped.'),
  server: () => L('읽는 중에 문제가 생겼어요.', 'Something went wrong while reading.'),
}
// (told by what the error is — its name, and what lib/llm.js wrote on it — never by its words; fetch itself failing is a TypeError with its cause)
export const codeOf = (e) => (['TimeoutError', 'AbortError'].includes(e?.name) ? 'timeout' : { cut: 'cut', unread: 'unread', refused: 'model' }[e?.llm] || (e?.name === 'TypeError' && e.cause ? 'model' : 'server'))
const unread = () => Object.assign(new Error('the model gave no usable answer'), { llm: 'unread' })

// ---------- the owner's side ----------
const COLS = 'id::text as id, kind, status, input, progress, result, error, created_at, started_at'
const latest = async (threadId, tenant = config.tenantId) => (await q(`select ${COLS}, user_id::text as user_id from pro_project_goal_jobs where project_id=$1 and tenant_id=$2
  and (${LIVE} or finished_at > now() - make_interval(hours => $3)) order by created_at desc limit 1`, [threadId, tenant, JOBS.keepHours]))[0] || null
function* sources(x) {
  if (Array.isArray(x)) { for (const y of x) yield* sources(y); return }
  if (!isObj(x)) return
  for (const [k, v] of Object.entries(x)) { if ((k === 'evidence' || k === 'from' || k === 'nowFrom') && isObj(v) && v.messageId) yield { at: x, k, id: v.messageId }; yield* sources(v) }
}
// words quoted from a message that is gone since go with it
async function stillThere(job, threadId) {
  const at = [...sources(job.result), ...sources(job.input)]
  if (!at.length) return job
  const have = new Set((await q('select id::text as id from pro_messages where thread_id=$1 and id = any($2::uuid[])', [threadId, [...new Set(at.map((s) => s.id))]])).map((r) => r.id))
  const gone = at.filter((s) => !have.has(s.id))
  if (gone.length) {
    for (const s of gone) { delete s.at[s.k]; if (s.at.state === 'proposed') s.at.state = 'open' }
    // (only while it is as it was read: a work that ended meanwhile keeps its result, and is looked at the next time)
    await q('update pro_project_goal_jobs set result=$2, input=$3 where id=$1 and status=$4', [job.id, job.result, job.input, job.status])
  }
  return job
}
const view = async (j) => { if (!j) return null; const { rules: R } = await PG.goalsSkill(); return { id: j.id, kind: j.kind, status: j.status, progress: j.progress, seconds: Math.max(0, Math.round((Date.now() - new Date(j.created_at)) / 1000)),
  ...(j.kind === 'draft' ? { input: { ...j.input, first: S.shown(j.input.first, R) } } : {}), ...(j.status === 'done' ? { result: S.shown(j.result, R) } : {}), ...(j.status === 'failed' ? { error: { code: j.error, text: (WHY[j.error] || WHY.server)() } } : {}) } }
export async function read(userId, threadId) {
  await PG.roomFor(userId, threadId, { change: true })
  const j = await latest(threadId).catch(noTable)
  return { job: await view(j && await stillThere(j, threadId)) }
}
// what the panel says of it: { kind, status } — null when there is none (or the table is not there yet)
export const brief = (threadId) => latest(threadId).then((j) => j && { kind: j.kind, status: j.status }, () => null)
export const forget = (threadId) => q('delete from pro_project_goal_jobs where project_id=$1 and tenant_id=$2', [threadId, config.tenantId]).catch(() => {})

// the work under way is another one than this set to be put in order — the project being read again, or another set, on another device: not taken for it, and said
function otherWork(now, set) {
  if (!['queued', 'running'].includes(now?.status)) return
  if (now.kind === 'start') throw fail(409, L('다른 화면에서 자료를 다시 읽고 있어요. 적은 것은 그대로 있으니, 잠시 뒤 다시 해 주세요.', 'It is being read again on another screen. What you wrote is still here — try again in a moment.'), 'busy')
  const { first: _, ...input } = now.input
  if (!isDeepStrictEqual(set, input)) throw fail(409, L('다른 화면에서 목표를 정리하고 있어요. 적은 것은 그대로 있으니, 잠시 뒤 다시 해 주세요.', 'Another screen is putting the goals in order. What you wrote is still here — try again in a moment.'), 'busy')
}

// body: {kind: 'start', fresh?} — the one there is (under way or done) unless fresh · {kind: 'draft', purpose, goals, answers} — what the owner confirmed
export async function enqueue(userId, threadId, body = {}) {
  await PG.roomFor(userId, threadId, { change: true })
  const kind = body.kind === 'draft' ? 'draft' : 'start'
  const now = await latest(threadId).catch(noTable)
  const { rules: R } = await PG.goalsSkill()
  const theirs = kind === 'draft' ? JSON.parse(JSON.stringify(S.confirmedOf(body, R))) : null
  if (theirs) otherWork(now, theirs)
  if (now && (['queued', 'running'].includes(now.status) || (kind === 'start' && now.status === 'done' && body.fresh !== true))) return { job: await view(await stillThere(now, threadId)) }
  await countCall({ userId, group: 'questions', kind: kind === 'start' ? 'interview' : 'draft', limits: R.limits })
  // (first: the screen the person confirmed — 「이전」 goes back to it, also after the window was closed)
  const input = kind === 'draft' ? { ...theirs, first: now?.kind === 'start' ? now.result : now?.input?.first || null } : {}
  if (now) await q(`delete from pro_project_goal_jobs where project_id=$1 and tenant_id=$2 and not ${LIVE}`, [threadId, config.tenantId])
  const put = await q(`insert into pro_project_goal_jobs (tenant_id, project_id, user_id, kind, lang, input) values ($1,$2,$3,$4,$5,$6) on conflict (project_id) where ${LIVE} do nothing returning id`,
    [config.tenantId, threadId, userId, kind, lang(), input])
  if (!put.length && theirs) otherWork(await latest(threadId), theirs)   // (another device was a moment sooner)
  await take().catch(() => {})
  return { job: await view(await latest(threadId)) }
}

// ---------- the worker ----------
// the companies this server takes work of (as pdfPageJobs.js): null — all of them, behind the gateway
const served = async () => (config.tenantFromHeader ? null : (await import('./tenant.js')).tenants())
// one job, under the claim lock (as pdfPageJobs.js: so that the caps hold across servers): the oldest whose person and company have a place
async function claim(tenants) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query(`select pg_advisory_xact_lock(hashtext('pgl-project-goals-claim'))`)
    const { rows } = await c.query(`with run as (select tenant_id, user_id from pro_project_goal_jobs where status='running' and lease_until > now()),
        c as (select j.id from pro_project_goal_jobs j where (j.status='queued' or (j.status='running' and j.lease_until <= now() and j.attempts < 2)) and ($1::text[] is null or j.tenant_id = any($1::text[]))
          and (select count(*) from run where run.tenant_id=j.tenant_id and run.user_id=j.user_id) < $4 and (select count(*) from run where run.tenant_id=j.tenant_id) < $5
          order by j.created_at limit 1 for update of j skip locked)
      update pro_project_goal_jobs j set status='running', worker=$2, lease_until=now() + make_interval(secs => $3), attempts=attempts + 1, started_at=coalesce(started_at, now())
      from c where j.id = c.id returning j.id::text as id, j.tenant_id, j.project_id::text as project_id, j.user_id::text as user_id, j.kind, j.lang, j.input`, [tenants, WORKER, JOBS.leaseMs / 1000, JOBS.perPerson, JOBS.perCompany])
    await c.query('commit')
    return rows[0] || null
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
const mine = (id, set, params = []) => q(`update pro_project_goal_jobs set ${set} where id=$1 and worker=$2 and status='running' returning id`, [id, WORKER, ...params])

async function work(job, { call: ask, deps }) {
  let t0 = Date.now()
  const call = (...a) => { t0 = Date.now(); return ask(...a) }   // (how quickly it failed: from when the model was asked)
  const sk = await PG.goalsSkill()
  const user = { id: job.user_id }, step = (p) => mine(job.id, 'progress=$3', [p]).catch(() => {})
  const go = () => S[job.kind]({ user, threadId: job.project_id, sk, call, step, input: job.input, deps })
  let r
  // (a model that refused or garbled its answer quickly is asked once more; one that ran out of time is not — the person decides)
  try { r = await go(); if (!r) throw unread() } catch (e) {
    if (['timeout', 'server'].includes(codeOf(e)) || Date.now() - t0 > JOBS.retryMs) throw e
    console.warn('[goals] once more:', codeOf(e))
    r = await go()
    if (!r) throw unread()
  }
  return r
}
async function run(job, o) {
  const beat = setInterval(() => mine(job.id, 'lease_until=now() + make_interval(secs => $3)', [JOBS.leaseMs / 1000]).catch(() => {}), JOBS.beatMs)
  const t0 = Date.now()
  const { withTenant } = await import('./tenant.js')
  const call = o.call || forProject(job.project_id, chatJson)
  // (in the job's company, as the owner, in the language it was asked in; counted under the project, as the other goal calls are)
  await withTenant(job.tenant_id, () => asUser(job.user_id, () => withLang(job.lang, async () => {
    let error = null
    try { await mine(job.id, `status='done', finished_at=now(), lease_until=null, result=$3`, [await work(job, { call, deps: o.deps })]) } catch (e) {
      error = codeOf(e)
      console.warn(`[goals] job ${job.id.slice(0, 8)} ${job.kind} failed ${error}: ${String(e.message).slice(0, 120)}`)
      await mine(job.id, `status='failed', finished_at=now(), lease_until=null, error=$3`, [error]).catch(() => {})
    }
    console.log(`[goals] job ${job.id.slice(0, 8)} ${job.kind} ${error || 'done'} ${Date.now() - t0} ms`)
    emit(job.user_id, 'projectGoals', { threadId: job.project_id })
  }), jobOf('goals_draft'))).finally(() => clearInterval(beat))
}
let swept = 0, looked = 0
async function sweep(tenants) {
  if (Date.now() - swept < 60_000) return
  swept = Date.now()
  const ours = '($1::text[] is null or tenant_id = any($1::text[]))'
  await q(`update pro_project_goal_jobs set status='failed', error='lease', finished_at=now(), lease_until=null where ${ours} and status='running' and lease_until <= now() and attempts >= 2`, [tenants])
  await q(`delete from pro_project_goal_jobs where ${ours} and status in ('done','failed') and finished_at < now() - make_interval(hours => $2)`, [tenants, JOBS.keepHours])
  // (words of a message deleted since go here too, when no one opens the draft again)
  if (Date.now() - looked < JOBS.lookMs) return
  looked = Date.now()
  for (let after = '00000000-0000-0000-0000-000000000000', list; after; after = list.at(-1)?.id) {
    list = await q(`select id::text as id, project_id::text as project_id, status, input, result from pro_project_goal_jobs where ${ours} and status in ('done','failed') and id > $2 order by id limit 200`, [tenants, after])
    for (const j of list) await stillThere(j, j.project_id)
  }
}
const places = slots(), running = new Set()
let opts = {}
async function take(all) {
  const tenants = all === undefined ? await served() : all
  for (;;) {
    const place = places.take('goals', { perUser: Infinity, atOnce: JOBS.parallel })
    if (place.refused) break
    const job = await claim(tenants).catch((e) => { place.release(); throw e })
    if (!job) { place.release(); break }
    const p = run(job, opts).catch((e) => console.warn('[goals] job', e.message)).finally(() => { place.release(); running.delete(p) })
    running.add(p)
  }
}
// (the looking over is the timer's: a request never waits for it)
export async function tick() { const tenants = await served(); await take(tenants); await sweep(tenants) }
let timer = null
export function startGoalJobs() {
  timer ||= setInterval(() => tick().catch((e) => { if (e.code !== '42P01') console.warn('[goals] jobs', String(e.message).slice(0, 120)) }), JOBS.tickMs)
  timer.unref?.()
}
export const _test = { tick: () => tick(), set: (o) => { opts = o }, idle: async () => { while (running.size) await Promise.all(running) }, sweep: () => { swept = looked = 0; return served().then(sweep) } }

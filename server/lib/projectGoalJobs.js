// 「목표 정하기」의 일거리 — 요청은 일거리를 넣고 곧바로 끝나고, 서버가 뒤에서 읽고 쓴다 (change goals-draft-from-history).
// 왜: 전에는 요청 하나가 모델의 답을 기다렸다. 45초를 넘기면 502 로 답했는데, 앞단 게이트웨이는 502 의 몸을 제 오류 페이지로 바꾸어 까닭도 다시 하기의 뜻도
// 사람에게 닿지 않았다(「서버가 응답하지 못했어요」). 답이 오는 중에 창을 닫으면 처음부터였다.
// 방식은 그림 PDF 의 쪽 읽기(lib/pdfPageJobs.js, 086)와 같다: 행 하나가 일 하나(098), for update skip locked 로 집고, 임대를 늘리며 일하고, 임대가 끝나면
// 다른 서버가 한 번 더 집는다. 넣은 서버가 곧바로 집으므로 기다림은 없다. 여러 서버여도 프로젝트마다 살아 있는 일은 하나(부분 유일 색인).
// 읽고 판단하는 일은 딥에이전트가 스킬을 따라 한다(lib/projectGoalAgent.js — change goals-board). 그동안 받은 것은 그때마다 result.parts 에 있어, 서버가 멈추면 다른 서버가 남은 것부터
// 잇는다. 줄 몇 개를 끝내 받지 못해도 일은 끝난 것이고(result.missing), 주인이 그 줄만 다시 부탁하면 같은 행이 다시 돈다(result.redo — 이것은 모델을 직접 부른다) — 그동안에도 초안은
// 그대로 보인다. 멈추기({kind: 'stop'})는 input.stop 에 적는다: 어느 서버가 돌리든 곧 보고, 받은 것이 있으면 그만큼으로 끝내고 없으면 stopped 로 끝낸다. 읽은 조각은 남는다.
// 실패한 호출마다 까닭(어느 호출 · 한도 · 쓴 토큰 · 생각 토큰 · 끝난 까닭)을 progress.fails 와 서버 기록에 남긴다. 화면에는 보내지 않는다. 글은 남기지 않는다.
// 다시 읽기(kind reread — change goals-board)는 목표를 정한 뒤에 자료를 다시 읽어 보드에 없는 것만 제안한다. 행의 kind 는 start 이고 input.reread 가 그것을 가른다.
// 읽은 조각은 테이블에 남아(lib/projectRead.js), 서버가 멈춰도 다음 서버가 그 뒤부터 읽는다.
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
import * as AG from './projectGoalAgent.js'
import { asker } from './projectGoalParts.js'
import { sweepChunks } from './projectRead.js'

// (running at once: on this server · for one person · for one company, on every server — the rest wait their turn in the table)
export const JOBS = { parallel: 6, perPerson: 2, perCompany: 12, tickMs: 2000, leaseMs: 60_000, beatMs: 15_000, keepHours: 24, lookMs: 300_000, watchMs: 1500 }
const WORKER = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
const LIVE = `status in ('queued','running')`
const isLive = (j) => ['queued', 'running'].includes(j?.status)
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
  agent: () => L('에이전트에 연결하지 못했어요. 읽은 자료는 남아 있으니, 다시 하면 이어서 할 수 있어요.', "The agent couldn't be reached. What was read is kept: trying again goes on from there."),
  tools: () => L('회사 에이전트에 이 일을 할 도구가 연결되어 있지 않아요. 관리자에게 알려 주세요.', "The company's agent doesn't have the tools for this work. Tell an administrator."),
  stopped: () => L('멈췄어요. 읽은 자료는 남아 있으니, 다시 하면 이어서 할 수 있어요.', 'Stopped. What was read is kept: trying again goes on from there.'),
  server: () => L('읽는 중에 문제가 생겼어요.', 'Something went wrong while reading.'),
}
// (told by what the error is — its name, and what lib/llm.js wrote on it — never by its words; fetch itself failing is a TypeError with its cause)
export const codeOf = (e) => (WHY[e?.goals] ? e.goals : ['TimeoutError', 'AbortError'].includes(e?.name) ? 'timeout' : { cut: 'cut', unread: 'unread', refused: 'model' }[e?.llm] || (e?.name === 'TypeError' && e.cause ? 'model' : 'server'))
const unread = () => Object.assign(new Error('the model gave no usable answer'), { llm: 'unread' })

// ---------- the owner's side ----------
const COLS = 'id::text as id, kind, status, input, progress, result, error, created_at, started_at'
const latest = async (threadId, tenant = config.tenantId) => (await q(`select ${COLS}, user_id::text as user_id from pro_project_goal_jobs where project_id=$1 and tenant_id=$2
  and (${LIVE} or finished_at > now() - make_interval(hours => $3)) order by created_at desc limit 1`, [threadId, tenant, JOBS.keepHours]))[0] || null
function* sources(x) {
  if (Array.isArray(x)) { for (const y of x) yield* sources(y); return }
  if (!isObj(x)) return
  for (const [k, v] of Object.entries(x)) { if (['evidence', 'from', 'nowFrom', 'found'].includes(k) && isObj(v) && v.messageId) yield { at: x, k, id: v.messageId }; yield* sources(v) }
}
// words quoted from a message that is gone since go with it
async function stillThere(job, threadId) {
  const at = [...sources(job.result), ...sources(job.input)]
  if (!at.length) return job
  const have = new Set((await q('select id::text as id from pro_messages where thread_id=$1 and id = any($2::uuid[])', [threadId, [...new Set(at.map((s) => s.id))]])).map((r) => r.id))
  const gone = at.filter((s) => !have.has(s.id))
  if (gone.length) {
    for (const s of gone) { delete s.at[s.k]; if (s.at.state === 'proposed') s.at.state = 'open' }
    // (only while it is as it was read: a work that ended meanwhile keeps its result, and is looked at the next time; one under way is writing its own)
    if (!isLive(job)) await q('update pro_project_goal_jobs set result=$2, input=$3 where id=$1 and status=$4', [job.id, job.result, job.input, job.status])
  }
  return job
}
const kindOf = (j) => (j.input?.reread ? 'reread' : j.kind)
// how long it may take in all, in seconds — told once it is known how many pieces there are to read (rules agent.about: what a reading took when it was measured) · null: not known
const aboutOf = (j, R) => { const p = j.result?.parts, a = R.agent?.about; return a && isLive(j) && j.kind === 'start' && Array.isArray(p?.pieces) ? Math.round(a.base + a.piece * Math.max(0, p.pieces.length - (p.before?.length || 0))) : null }
const since = (j) => Math.max(0, Math.round((Date.now() - new Date(j.created_at)) / 1000))
const view = async (j) => {
  if (!j) return null
  const { stop, ...input } = j.input || {}
  const { rules: R } = await PG.goalsSkill(), { fails: _, ...progress } = j.progress || {}
  const about = aboutOf(j, R)
  return { id: j.id, kind: kindOf(j), status: j.status, progress, ...(stop && isLive(j) ? { stopping: true } : {}), seconds: since(j), ...(about ? { about } : {}),
    ...(j.kind === 'draft' ? { input: { ...input, first: S.shown(input.first, R) } } : {}), ...(j.status === 'done' || j.result?.draft ? { result: S.shown(j.result, R) } : {}), ...(j.status === 'failed' ? { error: { code: j.error, text: (WHY[j.error] || WHY.server)() } } : {}) }
}
export async function read(userId, threadId) {
  await PG.roomFor(userId, threadId, { change: true })
  const j = await latest(threadId).catch(noTable)
  return { job: await view(j && await stillThere(j, threadId)) }
}
// what the panel says of it: { id, kind, status, error: the code of why it did not come, about · seconds: while it goes on } — null when there is none (or the table is not there yet)
export const brief = (threadId) => latest(threadId).then(async (j) => {
  if (!j) return null
  const about = isLive(j) ? aboutOf(j, (await PG.goalsSkill()).rules) : null
  return { id: j.id, kind: kindOf(j), status: j.status, ...(j.status === 'failed' ? { error: j.error } : {}), ...(about ? { about, seconds: since(j) } : {}) }
}, () => null).catch(() => null)
export const forget = (threadId) => q('delete from pro_project_goal_jobs where project_id=$1 and tenant_id=$2', [threadId, config.tenantId]).catch(() => {})

// the work under way is another one than this set to be put in order — the project being read again, or another set, on another device: not taken for it, and said
function otherWork(now, set) {
  if (!isLive(now)) return
  if (now.kind === 'start') throw fail(409, L('다른 화면에서 자료를 다시 읽고 있어요. 적은 것은 그대로 있으니, 잠시 뒤 다시 해 주세요.', 'It is being read again on another screen. What you wrote is still here — try again in a moment.'), 'busy')
  const { first: _, stop: __, ...input } = now.input
  if (!isDeepStrictEqual(set, input)) throw fail(409, L('다른 화면에서 목표를 정리하고 있어요. 적은 것은 그대로 있으니, 잠시 뒤 다시 해 주세요.', 'Another screen is putting the goals in order. What you wrote is still here — try again in a moment.'), 'busy')
}

// body: {kind: 'start', fresh?} — the one there is (under way or done) unless fresh · {kind: 'draft', purpose, goals, answers} — what the owner confirmed ·
// {kind: 'reread'} — after the goals were set: what is new in the material (the one under way, or a new one) ·
// {kind: 'redo', wires: [id]} — the lines of the draft there is that did not come · {kind: 'stop'} — no more of the one under way
export async function enqueue(userId, threadId, body = {}) {
  await PG.roomFor(userId, threadId, { change: true })
  const reread = body.kind === 'reread', kind = body.kind === 'draft' ? 'draft' : 'start'
  const now = await latest(threadId).catch(noTable)
  const { rules: R } = await PG.goalsSkill()
  if (body.kind === 'redo') return again(threadId, now, body, R)
  if (body.kind === 'stop') return stop(threadId, now)
  if (reread) {
    const { readRows } = await import('./projectBoardStore.js'), { st } = await readRows(threadId, config.tenantId)
    if (!st || st.isDraft || PG.isEmpty(st.doc)) throw fail(409, L('목표를 먼저 정해 주세요.', 'Set the goals first.'), 'not_set')
  }
  // (lines being asked for again hold up nothing: a new set, or the project read anew, takes their place)
  const redoing = isLive(now) && !!now.result?.redo, busy = isLive(now) && !redoing
  const theirs = kind === 'draft' ? JSON.parse(JSON.stringify(S.confirmedOf(body, R))) : null
  if (theirs && busy) otherWork(now, theirs)
  if (now && (busy || (kind === 'start' && !reread && !now.input?.reread && now.status !== 'failed' && body.fresh !== true))) return { job: await view(await stillThere(now, threadId)) }
  await countCall({ userId, group: 'questions', kind: kind === 'start' ? 'interview' : 'draft', limits: R.limits })
  // (first: the screen the person confirmed — 「이전」 goes back to it, also after the window was closed)
  const input = kind === 'draft' ? { ...theirs, first: now?.kind === 'start' ? (now.input?.reread ? null : now.result) : now?.input?.first || null } : reread ? { reread: true } : {}
  if (now) await q(`delete from pro_project_goal_jobs where project_id=$1 and tenant_id=$2 and (not ${LIVE} or id=$3)`, [threadId, config.tenantId, redoing ? now.id : null])
  const put = await q(`insert into pro_project_goal_jobs (tenant_id, project_id, user_id, kind, lang, input) values ($1,$2,$3,$4,$5,$6) on conflict (project_id) where ${LIVE} do nothing returning id`,
    [config.tenantId, threadId, userId, kind, lang(), input])
  if (!put.length && theirs) otherWork(await latest(threadId), theirs)   // (another device was a moment sooner)
  await take().catch(() => {})
  return { job: await view(await latest(threadId)) }
}

// Asked again for lines that did not come: the same row goes round once more. Not counted among the person's own (they pressed 「목표 정하기」 once), but each
// line only so many times (rules parts.redos). Pressed while one is under way, or with nothing left to ask: how it stands
async function again(threadId, now, body, R) {
  if (!now?.result?.draft) throw fail(409, L('초안이 이미 없어요. 창을 닫고 다시 열어 주세요.', 'That draft is not there any more. Close this and open it again.'), 'gone')
  const { redos = {}, missing = [] } = now.result
  const redo = missing.filter((id) => (Array.isArray(body.wires) ? body.wires : []).includes(id) && (redos[id] || 0) < R.parts.redos)
  if (!isLive(now) && redo.length) {
    await q(`update pro_project_goal_jobs set status='queued', attempts=0, worker=null, finished_at=null, progress='{}', result=$3 where id=$1 and tenant_id=$2 and status='done'`,
      [now.id, config.tenantId, { ...now.result, redo, redos: { ...redos, ...Object.fromEntries(redo.map((id) => [id, (redos[id] || 0) + 1])) } }])
    await take().catch(() => {})
  }
  return { job: await view(await latest(threadId)) }
}

// Pressed 멈추기: the server that has it sees it in a moment (watch, below); one nobody has begun, or whose server is gone, ends here
async function stop(threadId, now) {
  if (isLive(now)) {
    await q(`update pro_project_goal_jobs set input=coalesce(input,'{}'::jsonb) || '{"stop":true}' where id=$1 and tenant_id=$2 and ${LIVE}`, [now.id, config.tenantId])
    await q(`update pro_project_goal_jobs set status=case when result ? 'draft' then 'done' else 'failed' end, error=case when result ? 'draft' then null else 'stopped' end, result=case when result ? 'draft' then result - 'redo' end,
      input=input - 'stop', finished_at=now(), lease_until=null where id=$1 and tenant_id=$2 and (status='queued' or (status='running' and lease_until <= now()))`, [now.id, config.tenantId])
    await WATCH.get(now.id)?.()
  }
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
      from c where j.id = c.id returning j.id::text as id, j.tenant_id, j.project_id::text as project_id, j.user_id::text as user_id, j.kind, j.lang, j.input, j.result`, [tenants, WORKER, JOBS.leaseMs / 1000, JOBS.perPerson, JOBS.perCompany])
    await c.query('commit')
    return rows[0] || null
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
const mine = (id, set, params = []) => q(`update pro_project_goal_jobs set ${set} where id=$1 and worker=$2 and status='running' returning id`, [id, WORKER, ...params])

// Is the work still wanted: looked at in its row again and again while it runs (a stop pressed at another server; the row gone — the goals were set, the project deleted — or
// another server's) → { alive(), stopped(), ended: rejects when nothing more is to come of it, end() }
const WATCH = new Map()
function watch(job) {
  let alive = true, stopped = false, no
  const ended = new Promise((_, f) => { no = f })
  ended.catch(() => {})
  const look = async () => {
    const [r] = await q(`select coalesce(input,'{}'::jsonb) ? 'stop' as stop from pro_project_goal_jobs where id=$1 and worker=$2 and status='running'`, [job.id, WORKER])
    if (!r) { alive = false; no(Object.assign(new Error('the work is not this server’s any more'), { gone: true })) }
    if (r?.stop && !stopped) { stopped = true; if (!job.handed) no(Object.assign(new Error('stopped'), { goals: 'stopped' })) }
  }
  const t = setInterval(() => look().catch(() => {}), JOBS.watchMs)
  WATCH.set(job.id, () => look().catch(() => {}))
  return { alive: () => alive, stopped: () => stopped, ended, end: () => { alive = false; clearInterval(t); WATCH.delete(job.id) } }
}
async function work(job, { call, deps, agent, gate }) {
  const sk = await PG.goalsSkill(), { calls } = sk.rules.parts
  const was = job.result?.redo ? job.result : null, parts = (!was && job.result?.parts) || null
  const put = (set, params) => mine(job.id, set, params).then((r) => r.length > 0, () => true)
  const say = asker({ sk, call, max: was ? calls.redo * was.redo.length : calls[job.kind], alive: gate.alive })
  const step = (p) => put('progress=$3', [{ ...p, ...(say.fails.length ? { fails: say.fails } : {}) }])
  // (while the agent has it a stop is the agent's to answer: what came until then stands)
  const hand = async ({ kind, parts: begun, known }) => {
    job.handed = true
    try { return await AG.work({ job, kind, sk, parts: begun, known: { ...known, deps }, begin: (x) => put('result=$3', [JSON.stringify({ parts: x })]), gate, ...(agent ? { service: agent } : {}) }).then((p) => { job.calls = p.calls; return p }) } finally { job.handed = false }
  }
  const o = { user: { id: job.user_id }, threadId: job.project_id, sk, say, agent: hand, step, input: job.input, deps, alive: gate.alive }
  try {
    const r = await (was ? S.redo({ ...o, was }) : S[kindOf(job)]({ ...o, parts }))
    if (!r) throw unread()
    return r
  } finally { job.calls = (job.calls || 0) + say.used(); job.fails = say.fails.slice(0, 40) }
}
async function run(job, o) {
  const gate = watch(job), beat = setInterval(() => mine(job.id, 'lease_until=now() + make_interval(secs => $3)', [JOBS.leaseMs / 1000]).catch(() => {}), JOBS.beatMs)
  const t0 = Date.now()
  const { withTenant } = await import('./tenant.js')
  const call = o.call || forProject(job.project_id, chatJson)
  const kept = () => ({ ...(job.fails?.length ? { fails: job.fails } : {}) })
  // (how far it had come stays with a work that failed: what was read is not read again)
  const far = async () => { const [r] = await q(`select progress - 'fails' as p from pro_project_goal_jobs where id=$1`, [job.id]); return { ...(r?.p || {}), ...kept() } }
  // (in the job's company, as the owner, in the language it was asked in; counted under the project, as the other goal calls are)
  await withTenant(job.tenant_id, () => asUser(job.user_id, () => withLang(job.lang, async () => {
    let error = null, r = null
    const done = (x) => { const { redo: _, ...result } = r = x; return mine(job.id, `status='done', finished_at=now(), lease_until=null, result=$3, progress=$4, input=input - 'stop'`, [result, kept()]) }
    try { await done(await Promise.race([work(job, { call, deps: o.deps, agent: o.agent, gate }), gate.ended])) } catch (e) {
      if (e.gone || e.goals === 'gone') return console.log(`[goals] job ${job.id.slice(0, 8)} let go`)
      error = codeOf(e)
      console.warn(`[goals] job ${job.id.slice(0, 8)} ${job.kind} failed ${error}: ${String(e.message).slice(0, 120)}`)
      // (asked again for some lines: the draft there was stands)
      await (job.result?.redo ? done(job.result) : mine(job.id, `status='failed', finished_at=now(), lease_until=null, result=null, input=input - 'stop', error=$3, progress=$4`, [error, await far()])).catch(() => {})
    }
    console.log(`[goals] job ${job.id.slice(0, 8)} ${job.result?.redo ? 'redo' : job.kind} ${error || 'done'}${r?.missing?.length ? ` missing=${r.missing.length}` : ''} calls=${job.calls || 0} ${Date.now() - t0} ms`)
    emit(job.user_id, 'projectGoals', { threadId: job.project_id })
  }), { ...jobOf('goals_draft'), project: job.project_id })).finally(() => { clearInterval(beat); gate.end() })
}
let swept = 0, looked = 0
async function sweep(tenants) {
  if (Date.now() - swept < 60_000) return
  swept = Date.now()
  const ours = '($1::text[] is null or tenant_id = any($1::text[]))'
  await q(`update pro_project_goal_jobs set status=case when result ? 'draft' then 'done' else 'failed' end, error=case when result ? 'draft' then null else 'lease' end,
    result=case when result ? 'draft' then result - 'redo' end, finished_at=now(), lease_until=null where ${ours} and status='running' and lease_until <= now() and attempts >= 2`, [tenants])
  await q(`delete from pro_project_goal_jobs where ${ours} and status in ('done','failed') and finished_at < now() - make_interval(hours => $2)`, [tenants, JOBS.keepHours])
  // (words of a message deleted since go here too, when no one opens the draft again)
  if (Date.now() - looked < JOBS.lookMs) return
  looked = Date.now()
  await sweepChunks(tenants, (await PG.goalsSkill()).rules.read.keepDays).catch((e) => { if (e.code !== '42P01') throw e })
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

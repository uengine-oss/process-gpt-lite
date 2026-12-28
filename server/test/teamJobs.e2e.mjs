// 정기 작업 나누기 HTTP E2E (change team-shared-jobs, spec shared-team-jobs) — 진짜 BFF 두 대(같은 회사를 함께 맡음, 두 번째 회사는 다른 주소)와
// 진짜 DB, 대역 모델 · 에이전트(fixtures/teamJobsWorld.mjs). 제공자(윤가람) · 구독자(한나래, 같은 팀) · 다른 팀(서다온, 같은 부서) ·
// 다른 부서(문하늘) · 다른 회사(윤가람 이름의 다른 사람)로 본다. 만든 것은 끝에 지운다.
//   시험용 DB 의 PRO_* · POSTGRES_* 를 환경에 두고: node test/teamJobs.e2e.mjs
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { startFakes, envFor, seedOrg, wipe, PEOPLE, mail } from './fixtures/teamJobsWorld.mjs'

const T = 'team-jobs-a', T2 = 'team-jobs-b', HOST2 = 'jobs-b.localhost'
const ports = { llmPort: 9596, agentPort: 9597 }, API = [9611, 9612]
const folders = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-e2e-'))
const env = { ...envFor(ports), PRO_TENANT_ID: T, PRO_TENANT_HOSTS: `${HOST2}=${T2}`, PRO_FOLDERS_ROOT: folders }
Object.assign(process.env, env)
const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { mainThread } = await import('../lib/store.js')
const SO = await import('../lib/ownConversations.js')
const org = await import('../lib/context/org.js')
const D = await import('../lib/teamJobs/deliver.js')
const O = await import('../lib/teamJobs/offers.js')
const SV = await import('../lib/teamJobs/service.js')
const { measure } = await import('../lib/teamJobs/cost.js')
const { changeCron } = await import('../lib/scheduler.js')
const { config } = await import('../config.js')
await import('../lib/systems.js') // (index.js 와 같은 순서로: 연결 도구 목록과 서로 불러온다)

const fakes = await startFakes(ports)
const logs = []
const bffs = API.map((p) => { const c = spawn(process.execPath, ['index.js'], { cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, PRO_PORT: String(p), PRO_PUBLIC_URL: `http://127.0.0.1:${p}` }, stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [c.stdout, c.stderr]) s.on('data', (d) => logs.push(`[${p}] ${d}`)); return c })
const until = async (fn, what, ms = 30000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error(`시간 초과: ${what}`); await new Promise((r) => setTimeout(r, 150)) } }
const settled = () => new Promise((r) => setTimeout(r, 1200))
const http = async (who, method, p, body, port = API[0]) => {
  const r = await fetch(`http://127.0.0.1:${port}/api${p}`, { method, headers: { 'Content-Type': 'application/json', ...(who?.host ? { 'X-Forwarded-Host': who.host } : {}), ...(who?.tok ? { Authorization: `Bearer ${who.tok}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  let j = null; try { j = JSON.parse(text) } catch { /* no body */ }
  return { status: r.status, j, text }
}
const ok = async (...a) => { const r = await http(...a); assert.equal(r.status, 200, `${a[1]} ${a[2]} → ${r.status} ${r.text.slice(0, 200)}`); return r.j }
const no = async (status, ...a) => { const r = await http(...a); assert.equal(r.status, status, `${a[1]} ${a[2]} → ${r.status} ${r.text.slice(0, 200)}`); return r }
let step = 0
const log = (m) => console.log(`TJ-E-${String(++step).padStart(2, '0')} ${m}`)
async function login(key, name, host) {
  const r = await http({ host }, 'POST', '/auth/email/verify', { email: mail(key), code: '000000' })
  assert.equal(r.status, 200, r.text)
  const who = { id: r.j.user.id, tok: r.j.session.access_token, host, name }
  await ok(who, 'POST', '/profile', { name, birth: '1990-01-01', onboarded: true })
  return who
}
const schedule = async (who, name, prompt, more = {}) => (await q(`insert into pro_schedules (user_id, name, cron, prompt, thread_id, notify, state, params, process_id, paused, tenant_id) values ($1,$2,$3,$4,$5,'on_change',$6,$7,$8,$9,$10) returning *`,
  [who.id, name, more.cron || '0 8 * * *', prompt, more.thread || (await mainThread(who.id)).id, more.state || {}, more.params || {}, more.process || null, !!more.paused, more.tenant || T]))[0]
const runs = (s) => q(`select * from pro_mission_runs where schedule_id = $1 order by started_at desc`, [s.id])
async function fire(s, port = API[0]) {
  const n = (await runs(s)).length
  await fetch(`http://127.0.0.1:${port}/api/cron/fire`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, secret: config.cronSecret }) })
  return until(async () => { const r = await runs(s); return r.length > n && r[0].status !== 'running' ? r[0] : null }, `${s.name} 실행`)
}
const got = (who, share) => q(`select m.* from pro_messages m join pro_threads t on t.id = m.thread_id where t.user_id = $1 and m.content->'subscription'->>'share' = $2 order by m.created_at`, [who.id, share])
const notes = (who, type) => q(`select * from notifications where user_id = $1 and type = $2 and not coalesce(is_checked, false) order by time_stamp`, [who.id, type])
const paused = async (s) => (await q('select paused from pro_schedules where id = $1', [s.id]))[0]?.paused
const asked = (what) => fakes.model.calls.filter((c) => c.what === what)
let U = {}, other, failed = null, spend = false

try {
  await Promise.all(API.map((p) => until(async () => (await fetch(`http://127.0.0.1:${p}/api/config`).catch(() => null))?.ok, `BFF ${p}`, 60000)))
  for (const p of PEOPLE) U[p.key] = await login(p.key, p.name)
  other = await login('other', '윤가람', HOST2)
  const ids = Object.fromEntries(PEOPLE.map((p) => [p.key, U[p.key].id]))
  await wipe(q, [T, T2], [...Object.values(ids), other.id])
  await seedOrg(q, T, ids)
  await seedOrg(q, T2, { garam: other.id })
  const { garam, narae, daon, haneul } = U
  const PROMPT = '음원 순위 사이트를 보고 어제 많이 들은 곡 다섯 개를 적어 줘. 내부 메모: 할일원문표지'
  const chart = await schedule(garam, '아침 음원 순위', PROMPT)
  fakes.agent.on('음원 순위', { text: '1위 「새벽 산책」, 2위 「파란 우산」.\n\n자료: /workspace/room-1/chart.csv\n원본: http://127.0.0.1:26380/storage/v1/object/sign/lite-private/a?token=abcdef0123456789abcdef', tools: ['web_search'] })

  // ── 제공 전: 비공개 ──
  assert.equal((await runs(chart)).length, 0)
  await fire(chart)
  for (const w of [narae, daon, haneul]) { const b = await ok(w, 'GET', '/team-jobs?scope=company'); assert.deepEqual([b.jobs, b.givers, b.offers], [[], [], []]) }
  await no(404, narae, 'GET', `/team-jobs/schedules/${chart.id}`)
  await no(404, narae, 'POST', '/team-jobs/shares', { scheduleId: chart.id })
  await no(401, null, 'GET', '/team-jobs')
  log('나누기 전에는 아무에게도 보이지 않고, 남의 예약을 내가 나눌 수 없다')

  // ── 나눌 수 없는 작업 ──
  const refuse = async (s, code) => { const r = await no(409, garam, 'POST', '/team-jobs/shares', { scheduleId: s.id }); assert.equal(r.j.code, code) }
  await refuse(await schedule(garam, '받은 메일 정리', '받은 메일을 읽고 답할 것을 골라 줘'), 'personal')
  await refuse(await schedule(garam, '노트', '노트를 정리해 줘', { state: { login: { id: 'x', status: 'declined' } } }), 'account')
  await refuse(await schedule(garam, '한 번', '한 번만', { state: { once: true } }), 'once')
  await refuse(await schedule(garam, '프로세스', 'x', { process: 'p1' }), 'process')
  await refuse(await schedule(garam, '멈춘 것', 'x', { paused: true }), 'paused')
  const [room] = await q(`insert into pro_threads (user_id, kind, title) values ($1, 'project', '비공개 방') returning id`, [garam.id])
  await refuse(await schedule(garam, '방', 'x', { thread: room.id }), 'project')
  fakes.model.down = true
  await refuse(chart, 'unchecked')
  fakes.model.down = false
  log('메일 · 로그인 · 한 번 · 프로세스 · 멈춘 것 · 프로젝트는 거절하고 까닭을 준다. 모델이 답하지 못해도 나누지 않는다')

  // ── 제공(팀) ──
  const S1 = await ok(garam, 'POST', '/team-jobs/shares', { scheduleId: chart.id, title: '아침 음원 순위', about: '어제 많이 들은 곡' })
  assert.equal((await ok(garam, 'POST', '/team-jobs/shares', { scheduleId: chart.id })).id, S1.id, '두 번 눌러도 하나')
  assert.equal(S1.last, null, '나누기 전의 결과는 보이지 않는다')
  assert.ok(asked('personal').at(-1).tags.includes('job:job_share_check'), '판정 호출에 꼬리표')
  const seen = await ok(narae, 'GET', '/team-jobs?scope=team')
  assert.deepEqual(seen.jobs.map((j) => [j.title, j.provider.name, j.mine]), [['아침 음원 순위', '윤가람', false]])
  assert.ok(!JSON.stringify(seen).includes('할일원문표지') && !JSON.stringify(seen).includes(chart.id), '할 일 원문과 예약 id 는 나가지 않는다')
  for (const w of [daon, haneul, other]) {
    assert.deepEqual((await ok(w, 'GET', '/team-jobs?scope=company')).jobs, [])
    const missing = await no(404, w, 'GET', `/team-jobs/shares/${crypto.randomUUID()}`)
    for (const [m, p, b] of [['GET', ''], ['PATCH', '', { title: 'x' }], ['DELETE', ''], ['POST', '/resume', {}], ['POST', '/subscription', {}], ['DELETE', '/subscription', {}], ['POST', '/resume-mine', {}], ['POST', '/asks', { cron: '0 9 * * *' }]]) {
      assert.equal((await no(404, w, m, `/team-jobs/shares/${S1.id}${p}`, b)).text, missing.text, '없는 것과 같은 답')
    }
  }
  for (const [m, p, b] of [['PATCH', '', { title: 'x' }], ['DELETE', ''], ['POST', '/resume', {}]]) await no(404, narae, m, `/team-jobs/shares/${S1.id}${p}`, b)
  log('팀 범위: 같은 팀만 본다. 다른 팀 · 다른 부서 · 다른 회사는 모든 길에서 없는 것과 같은 404, 구독자는 고칠 수 없다')

  // ── 구독 + 내 작업 멈춤 ──
  const mine = await schedule(narae, '음원 순위 보기', '음원 순위를 알려 줘')
  const garamsOther = await schedule(garam, '남의 것', 'x')
  await no(404, narae, 'POST', `/team-jobs/shares/${S1.id}/subscription`, { pauseSchedule: garamsOther.id })
  assert.equal(await paused(garamsOther), false, '남의 작업은 멈추지 못한다')
  assert.equal((await ok(narae, 'GET', `/team-jobs/shares/${S1.id}`)).subscribed, null, '거절된 구독은 남지 않는다')
  await no(409, garam, 'POST', `/team-jobs/shares/${S1.id}/subscription`, {})
  await ok(narae, 'POST', `/team-jobs/shares/${S1.id}/subscription`, {})
  assert.equal(await paused(mine), false, '구독만으로는 내 작업이 멈추지 않는다')
  await Promise.all([1, 2, 3].map(() => ok(narae, 'POST', `/team-jobs/shares/${S1.id}/subscription`, { pauseSchedule: mine.id })))
  assert.equal(await paused(mine), true)
  assert.equal((await q('select count(*)::int as n from pro_job_subs where share_id = $1 and ended_at is null', [S1.id]))[0].n, 1)
  assert.equal((await got(narae, S1.id)).length, 0, '지난 결과는 오지 않는다')
  log('구독은 하나만 생기고, 내 작업은 본인이 고를 때만 멈춘다')

  // ── 전달 ──
  const calls = fakes.agent.calls.length
  const r1 = await fire(chart)
  assert.equal(r1.status, 'done', r1.summary)
  assert.ok(['job:schedule_run', `user:${garam.id}`, `tenant:${T}`].every((t) => fakes.agent.calls.at(-1).tags.includes(t)), '실행의 모델 호출에 일 · 사람 · 회사 꼬리표')
  assert.deepEqual(r1.result.tools, ['web_search'], '쓴 도구를 실행 기록에 남긴다')
  const [m1] = await until(async () => { const g = await got(narae, S1.id); return g.length ? g : null }, '전달')
  assert.equal(fakes.agent.calls.length, calls + 1, '에이전트는 한 번만 실행된다')
  assert.ok(m1.content.text.includes('새벽 산책') && m1.content.text.includes('chart.csv'))
  assert.ok(!/\/workspace|token=|할일원문표지/.test(JSON.stringify(m1.content)), m1.content.text)
  assert.equal(m1.content.context.conversationId, SO.subscriptionConversationId(S1.id, narae.id))
  const [n1] = await until(async () => { const x = await notes(narae, 'job_result'); return x.length ? x : null }, '홈 알림')
  assert.equal(n1.url, `/chat/c/${m1.content.context.conversationId}`)
  const [row] = await q('select kind, title from context_threads where tenant_id = $1 and user_id = $2 and conversation_id = $3', [T, narae.id, m1.content.context.conversationId])
  assert.deepEqual(row, { kind: 'subscription', title: '아침 음원 순위' })
  const act = await ok(garam, 'GET', '/team-activity?scope=team')
  assert.ok(!JSON.stringify(act).includes(m1.content.context.conversationId), '받은 결과의 대화는 팀 활동으로 다시 나가지 않는다')
  for (const w of [daon, haneul]) assert.equal((await got(w, S1.id)).length, 0)
  await fire(chart, API[1])
  await until(async () => (await got(narae, S1.id)).length === 2, '두 번째 전달')
  assert.equal((await until(async () => { const x = await notes(narae, 'job_result'); return x.length === 1 && x }, '알림 하나')).length, 1, '홈에는 최신 하나만')
  log('한 번 실행한 결과가 구독자의 자기 대화와 홈에 온다. 경로 · 비공개 주소 · 할 일 원문은 없다')

  // ── 여러 대: 한 실행은 한 번만 ──
  const [r3] = await q(`insert into pro_mission_runs (schedule_id, trigger, status, finished_at, result) select $1, 'cron', 'done', now(), jsonb_build_object('tools', '[]'::jsonb, 'said', (select id from pro_messages where id = (select (result->>'said')::uuid from pro_mission_runs where id = $2))) returning id`, [chart.id, r1.id])
  const sent = await withTenant(T, () => Promise.all(Array.from({ length: 6 }, () => D.deliver(chart.id, r3.id))))
  assert.equal(sent.reduce((a, b) => a + b, 0), 1)
  await withTenant(T, () => Promise.all([D.sweep(), D.sweep()]))
  assert.equal((await got(narae, S1.id)).length, 3)
  // 보내다 멈춘 실행(전달 줄이 없음)은 정리가 한 번 보낸다
  await q(`delete from pro_messages where id in (select message_id from pro_job_deliveries where run_id = $1)`, [r3.id]); await q('delete from pro_job_deliveries where run_id = $1', [r3.id])
  const was = (await q('select started_at, finished_at from pro_mission_runs where id = $1', [r3.id]))[0], since = (await q('select open_from from pro_job_shares where id = $1', [S1.id]))[0].open_from
  await q(`update pro_job_shares set open_from = now() - interval '10 minutes' where id = $1`, [S1.id]); await q(`update pro_job_subs set created_at = now() - interval '10 minutes' where share_id = $1`, [S1.id])
  await q(`update pro_mission_runs set started_at = now() - interval '3 minutes', finished_at = now() - interval '2 minutes' where id = $1`, [r3.id])
  assert.equal((await got(narae, S1.id)).length, 2)
  await withTenant(T, async () => { await D.sweep(); await D.sweep() })
  assert.equal((await got(narae, S1.id)).length, 3, '빠진 전달을 정리가 한 번 보낸다')
  await q('update pro_mission_runs set started_at = $2, finished_at = $3 where id = $1', [r3.id, was.started_at, was.finished_at]); await q('update pro_job_shares set open_from = $2 where id = $1', [S1.id, since])
  log('여섯 곳이 함께 보내도 한 번만 가고, 보내다 멈춘 것은 정리가 한 번 보낸다')

  // ── 보내지 않는 것 ──
  fakes.agent.on('음원 순위', { text: '변동 없음' })
  await fire(chart); await settled()
  assert.equal((await got(narae, S1.id)).length, 3, '변동 없음은 보내지 않는다')
  fakes.agent.on('음원 순위', { text: '1위 「저녁 바람」이에요.' })
  await ok(garam, 'POST', `/missions/${chart.id}/run`, {})
  await until(async () => { const [r] = await runs(chart); return r.trigger === 'manual' && r.status === 'done' }, '손으로 실행'); await settled()
  assert.equal((await got(narae, S1.id)).length, 3, '손으로 돌린 실행은 보내지 않는다')
  log('변동 없음과 손으로 돌린 실행은 보내지 않는다')

  // ── 셈법 ──
  const b1 = await ok(garam, 'GET', '/team-jobs')
  const j1 = b1.jobs.find((j) => j.id === S1.id)
  assert.deepEqual([j1.give.subscribers, j1.give.delivered], [1, 3])
  assert.equal(j1.give.saved_runs, 0, '하루에 한 번 도는 내 작업이 아직 돌 때가 아니면 아낀 것으로 세지 않는다')
  await q(`update pro_job_subs set created_at = now() - interval '2 days' where share_id = $1`, [S1.id])
  await fire(chart); await until(async () => (await got(narae, S1.id)).length === 4, '전달')
  const j2 = (await ok(garam, 'GET', '/team-jobs')).jobs[0]
  assert.deepEqual([j2.give.saved_runs, j2.give.unmeasured, j2.give.saved_credits], [1, 1, 0], '비용을 재지 못했으면 0 이 아니라 재지 못한 것으로')
  // 비용: 사용 기록에서 이 실행의 일 · 회사 · 사람 꼬리표를 모두 단 호출만 더한다. 같은 사람의 다른 실행과 겹치면 재지 않는다
  const [{ there }] = await q(`select to_regclass('litellm."LiteLLM_SpendLogs"') is not null as there`)
  assert.equal(there, false, '시험용 DB 에는 사용 기록 표가 없다(있으면 건드리지 않는다)')
  await q('create schema if not exists litellm'); await q('create table litellm."LiteLLM_SpendLogs" (spend double precision, "startTime" timestamp, request_tags jsonb)'); spend = true
  const run4 = (await runs(chart))[0], mineTags = ['feature:mission', 'job:schedule_run', `tenant:${T}`, `user:${garam.id}`]
  const spent = (usd, tags) => q(`insert into litellm."LiteLLM_SpendLogs" values ($1, $2::timestamptz at time zone 'utc', $3)`, [usd, run4.finished_at, JSON.stringify(tags)])
  await spent(0.03, mineTags); await spent(0.02, mineTags); await spent(5, mineTags.with(1, 'job:job_match')); await spent(7, mineTags.with(3, `user:${narae.id}`)); await spent(9, mineTags.with(2, `tenant:${T2}`))
  const costOf = async () => (await q('select cost_usd from pro_job_deliveries where run_id = $1', [run4.id]))[0].cost_usd
  await q(`update pro_job_deliveries set run_to = run_to - interval '3 minutes', run_from = run_from - interval '3 minutes' where run_id <> $1`, [run4.id])
  await q(`update pro_mission_runs set started_at = started_at - interval '1 day', finished_at = finished_at - interval '1 day' where id <> $1 and schedule_id = $2`, [run4.id, chart.id])
  const early = (sql, p) => q(sql.replace(`interval '2 minutes'`, `interval '0'`), p) // (끝나고 2분을 기다리지 않는다)
  const [clash] = await q(`insert into pro_mission_runs (schedule_id, trigger, status, started_at, finished_at) values ($1, 'cron', 'done', $2, $3) returning id`, [garamsOther.id, run4.started_at, run4.finished_at])
  await measure({ query: early })
  assert.equal(await costOf(), null, '다른 실행과 겹치면 나눌 수 없어 재지 않는다')
  await q('delete from pro_mission_runs where id = $1', [clash.id])
  await measure({ query: early })
  assert.ok(Math.abs(await costOf() - 0.05) < 1e-9, `잰 비용 ${await costOf()}`)
  assert.equal((await ok(garam, 'GET', '/team-jobs')).jobs[0].give.unmeasured, 0)
  await q('drop table litellm."LiteLLM_SpendLogs"'); spend = false
  log('아낀 횟수는 멈춘 내 작업이 돌았을 때만, 비용을 재지 못한 횟수는 따로. 비용은 그 실행의 호출만 더한다')

  // ── 주기 변경 ──
  await no(400, narae, 'POST', `/team-jobs/shares/${S1.id}/asks`, { cron: '99 * * * *' })
  const a1 = (await ok(narae, 'POST', `/team-jobs/shares/${S1.id}/asks`, { cron: '0 8,20 * * *' })).asks[0]
  assert.equal((await notes(garam, 'job_ask')).length, 1)
  assert.equal((await q('select cron from pro_schedules where id = $1', [chart.id]))[0].cron, '0 8 * * *', '요청만으로는 바뀌지 않는다')
  for (const w of [narae, daon, other]) await no(404, w, 'POST', `/team-jobs/asks/${a1.id}`, { accept: true })
  // 등록이 중간에 실패하면 주기 · 시계 · 요청이 모두 전과 같고, 다시 수락할 수 있다(이 부분만 pg_cron 을 실제로 쓴다)
  const jobs = () => q(`select jobname, schedule from cron.job where jobname like $1 order by jobname`, [`pro_${chart.id.slice(0, 8)}_%`])
  config.cronMode = 'pg_cron'
  try {
    await q('select cron.schedule($1, $2, $3)', [`pro_${chart.id.slice(0, 8)}_0`, '0 23 * * *', 'select 1']); await q('update pro_schedules set job_name = $2 where id = $1', [chart.id, `pro_${chart.id.slice(0, 8)}_0,pro_${chart.id.slice(0, 8)}_9`])
    const was = await jobs()
    const half = async (...a) => { assert.ok(await changeCron(...a)); throw new Error('등록 실패') }
    await assert.rejects(withTenant(T, () => SV.decide(garam, a1.id, { accept: true }, { change: half })), /등록 실패/)
    assert.deepEqual(await jobs(), was, '실제 시계도 전과 같다')
    assert.equal((await q('select cron from pro_schedules where id = $1', [chart.id]))[0].cron, '0 8 * * *')
    assert.equal((await q('select state from pro_job_asks where id = $1', [a1.id]))[0].state, 'asked', '요청이 남는다')
    // 되돌린 뒤 다시: 없어진 등록 이름(_9)이 섞여 있어도 끝까지 간다
    const s0 = (await q('select * from pro_schedules where id = $1', [chart.id]))[0]
    assert.ok(await changeCron(garam.id, chart.id, '0 20 * * *', '0 8 * * *'))
    assert.deepEqual((await jobs()).map((j) => j.schedule), ['0 11 * * *'])
    await q('update pro_schedules set cron = $2, job_name = null where id = $1', [chart.id, s0.cron])
  } finally { config.cronMode = 'server'; await q('select cron.unschedule(jobname) from cron.job where jobname like $1', [`pro_${chart.id.slice(0, 8)}_%`]) }
  const both = await Promise.all([http(garam, 'POST', `/team-jobs/asks/${a1.id}`, { accept: true }), http(garam, 'POST', `/team-jobs/asks/${a1.id}`, { accept: true }, API[1])])
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409])
  assert.equal((await q('select cron from pro_schedules where id = $1', [chart.id]))[0].cron, '0 8,20 * * *')
  assert.equal((await ok(narae, 'GET', `/team-jobs/shares/${S1.id}`)).state, 'on', '주기가 바뀌어도 같은 작업이다')
  // 요청한 사이 주기가 바뀌면 옛 주기를 보고 한 요청은 적용하지 않고 닫는다
  const cronNow = async () => (await q('select cron from pro_schedules where id = $1', [chart.id]))[0].cron
  const a2 = (await ok(narae, 'POST', `/team-jobs/shares/${S1.id}/asks`, { cron: '0 7 * * *' })).asks[0]
  await q(`update pro_schedules set cron = '0 6 * * *' where id = $1`, [chart.id])
  assert.equal((await no(409, garam, 'POST', `/team-jobs/asks/${a2.id}`, { accept: true })).j.code, 'moved')
  assert.equal(await cronNow(), '0 6 * * *'); assert.deepEqual((await ok(garam, 'GET', `/team-jobs/shares/${S1.id}`)).asks, [])
  log('주기 변경은 요청 → 제공자가 받아들일 때만, 두 번 답해도 한 번')

  // ── 개인 도구를 쓴 실행 · 바뀐 할 일 ──
  const n4 = (await got(narae, S1.id)).length
  fakes.agent.on('음원 순위', { text: '메일에서 본 비밀글표지', tools: ['google__gmail_search'] })
  await fire(chart)
  await until(async () => (await ok(garam, 'GET', `/team-jobs/shares/${S1.id}`)).state === 'held', '멈춤')
  assert.equal((await got(narae, S1.id)).length, n4)
  assert.ok(!JSON.stringify(await ok(narae, 'GET', `/team-jobs/shares/${S1.id}`)).includes('비밀글표지'))
  assert.equal((await no(409, garam, 'POST', `/team-jobs/shares/${S1.id}/resume`, {})).j.code, 'used')
  await q(`delete from pro_mission_runs where schedule_id = $1`, [chart.id])
  fakes.agent.on('음원 순위', { text: '1위 「파란 우산」이에요.' })
  await ok(garam, 'POST', `/team-jobs/shares/${S1.id}/resume`, {})
  await q(`update pro_job_shares set open_from = now() - interval '2 days' where id = $1`, [S1.id]) // (오래전부터 나눠 온 작업)
  await q(`update pro_schedules set prompt = prompt || ' 그리고 해외 순위도' where id = $1`, [chart.id])
  await fire(chart); await until(async () => (await ok(garam, 'GET', `/team-jobs/shares/${S1.id}`)).reason === 'changed', '바뀐 할 일')
  assert.equal((await got(narae, S1.id)).length, n4, '확인하기 전에는 보내지 않는다')
  await ok(garam, 'POST', `/team-jobs/shares/${S1.id}/resume`, {})
  // 다시 나눈 뒤 스위퍼가 돌아도 멈춘 동안의 결과는 나가지 않고, 보드 · 상세에도 없고, 나누기도 다시 멈추지 않는다
  await q(`update pro_mission_runs set started_at = started_at - interval '3 minutes', finished_at = finished_at - interval '3 minutes' where schedule_id = $1`, [chart.id])
  await withTenant(T, () => D.sweep())
  assert.equal((await got(narae, S1.id)).length, n4, '멈춘 동안의 결과는 다시 나눈 뒤에도 가지 않는다')
  const again = await ok(narae, 'GET', `/team-jobs/shares/${S1.id}`)
  assert.deepEqual([again.state, again.last, again.results], ['on', null, []])
  log('개인 계정의 도구를 쓴 결과와 할 일이 바뀐 뒤의 결과는 보내지 않고 제공자에게 다시 확인한다')

  // 화면에 남는 도구 목록은 30개에서 잘린다: 31번째 개인 도구와, 알릴 것이 없던 실행의 개인 도구도 본다
  for (const [what, reply] of [['31번째', { text: '1위 「끝자리비밀」이에요.', tools: [...Array.from({ length: 30 }, (_, i) => `web_search_${i}`), 'google__gmail_search'] }], ['변동 없음', { text: '변동 없음', tools: ['google__gmail_search'] }]]) {
    fakes.agent.on('음원 순위', reply)
    const r = await fire(chart)
    assert.ok(r.result.tools.includes('google__gmail_search'), what)
    await until(async () => (await ok(garam, 'GET', `/team-jobs/shares/${S1.id}`)).reason === 'personal', `${what} 멈춤`)
    assert.equal((await got(narae, S1.id)).length, n4, what)
    await q('delete from pro_mission_runs where schedule_id = $1', [chart.id])
    await ok(garam, 'POST', `/team-jobs/shares/${S1.id}/resume`, {})
  }
  // 쓴 도구를 모르는 실행은 보내지도 보이지도 않는다
  const [blind] = await q(`insert into pro_mission_runs (schedule_id, trigger, status, started_at, finished_at, result) values ($1, 'cron', 'done', clock_timestamp(), clock_timestamp(), $2) returning id`, [chart.id, { said: r1.result.said }])
  assert.equal(await withTenant(T, () => D.deliver(chart.id, blind.id)), 0)
  assert.equal((await ok(narae, 'GET', `/team-jobs/shares/${S1.id}`)).last, null)
  await q('delete from pro_mission_runs where id = $1', [blind.id])
  fakes.agent.on('음원 순위', { text: '1위 「파란 우산」이에요.' })
  log('쓴 도구는 빠짐없이 본다: 31번째 도구도, 알릴 것이 없던 실행도. 도구 기록이 없는 실행은 보내지 않는다')

  // ── 일시정지 → 내 작업 다시 켜기(구독 유지) ──
  await ok(garam, 'POST', `/missions/${chart.id}/pause`, { paused: true })
  assert.deepEqual((await ok(narae, 'GET', '/team-jobs')).waiting.map((w) => w.schedule_id), [mine.id])
  assert.equal((await ok(narae, 'POST', `/team-jobs/shares/${S1.id}/resume-mine`, {})).resumed, true)
  assert.equal(await paused(mine), false)
  assert.ok((await ok(narae, 'GET', `/team-jobs/shares/${S1.id}`)).subscribed)
  await ok(garam, 'POST', `/missions/${chart.id}/pause`, { paused: false })
  await ok(narae, 'POST', `/team-jobs/shares/${S1.id}/subscription`, { pauseSchedule: mine.id })
  log('제공자가 멈추면 알리고, 구독은 둔 채 내 작업을 다시 켤 수 있다')

  // ── 범위가 바뀌면 다음 전달부터 ──
  await ok(garam, 'PATCH', `/team-jobs/shares/${S1.id}`, { reach: 'department' })
  await ok(daon, 'POST', `/team-jobs/shares/${S1.id}/subscription`, {})
  await no(404, haneul, 'GET', `/team-jobs/shares/${S1.id}`)
  // 구독자 둘의 요청: 하나를 수락하면 다른 하나는 지난 주기를 보고 한 것이라 닫힌다
  const askOf = async (who, cron) => (await ok(who, 'POST', `/team-jobs/shares/${S1.id}/asks`, { cron })).asks.find((x) => x.mine)
  const [aN, aD] = [await askOf(narae, '0 9 * * *'), await askOf(daon, '0 21 * * *')]
  await ok(garam, 'POST', `/team-jobs/asks/${aN.id}`, { accept: true })
  await no(409, garam, 'POST', `/team-jobs/asks/${aD.id}`, { accept: true })
  assert.equal(await cronNow(), '0 9 * * *')
  await askOf(daon, '0 21 * * *') // (범위 밖으로 나가면 이 요청도 닫힌다)
  const aLate = (await ok(garam, 'GET', `/team-jobs/shares/${S1.id}`)).asks[0]
  const daons = await schedule(daon, '다온의 순위', 'x', { paused: true })
  await q('update pro_job_subs set paused_schedule = $3 where share_id = $1 and user_id = $2', [S1.id, daon.id, daons.id])
  await seedOrg(q, T, ids, { daon: 'lab' })
  org.forget()
  await assert.rejects(withTenant(T, () => SV.decide(garam, aLate.id, { accept: true })), (e) => e.status === 409, '범위에서 빠진 사람의 요청은 수락되지 않는다')
  assert.deepEqual((await withTenant(T, () => SV.waitingMine(daon))).map((w) => [w.schedule_id, w.title]), [[daons.id, null]], '이제 볼 수 없는 공유의 이름은 주지 않는다')
  await withTenant(T, () => SV.settle(S1.id))
  assert.equal((await q('select reason from pro_job_subs where share_id = $1 and user_id = $2', [S1.id, daon.id]))[0].reason, 'reach')
  assert.deepEqual((await ok(garam, 'GET', `/team-jobs/shares/${S1.id}`)).asks, [], '범위에서 빠진 사람의 요청은 남지 않는다')
  await new Promise((r) => setTimeout(r, 31000)) // 두 서버의 조직도 기억은 30초
  await fire(chart); await until(async () => (await got(narae, S1.id)).length === n4 + 1, '전달')
  assert.equal((await got(daon, S1.id)).length, 0)
  await no(404, daon, 'GET', `/team-jobs/shares/${S1.id}`)
  log('부서로 넓히면 다른 팀도 구독한다. 그 사람이 부서를 옮기면 구독이 끝나고 다음 결과는 가지 않는다')

  // ── 끝: 예약을 지우면 ──
  await ok(garam, 'DELETE', `/schedules/${chart.id}`)
  await no(404, narae, 'GET', `/team-jobs/shares/${S1.id}`)
  assert.equal((await got(narae, S1.id)).length, n4 + 1, '받은 결과는 남는다')
  assert.ok((await notes(narae, 'job_news')).at(-1).description.includes('끝났어요'))
  assert.deepEqual((await ok(narae, 'GET', '/team-jobs')).waiting.map((w) => w.schedule_id), [mine.id])
  await ok(narae, 'POST', `/team-jobs/shares/${S1.id}/resume-mine`, {})
  assert.equal(await paused(mine), false)
  log('예약이 지워지면 구독자에게 알리고, 받은 결과는 남고, 멈춘 내 작업을 다시 켤 수 있다')

  // ── 제안 ──
  await seedOrg(q, T, ids); org.forget()
  fakes.agent.on('환율', { text: '오늘 환율이에요.' })
  const fxA = await schedule(garam, '아침 환율', '환율을 정리해 줘'), fxB = await schedule(narae, '환율 확인', '환율을 알려 줘')
  const offersOf = (who) => q('select * from pro_job_offers where user_id = $1 order by created_at', [who.id])
  const same0 = asked('same').length
  await fire(fxA); await fire(fxB); await settled()
  assert.deepEqual([(await offersOf(garam)).length, (await offersOf(narae)).length, asked('same').length], [0, 0, same0], '서로 비공개면 묻지도, 모델을 부르지도 않는다')
  await q(`insert into pro_context_shares (tenant_id, user_id, conversation_id, visibility, reach) values ($1, $2, $3, 'listed', 'team')`, [T, garam.id, SO.scheduleConversationId(fxA.id)])
  await fire(fxB)
  const [of1] = await until(async () => { const x = await offersOf(narae); return x.length && x }, '공유 제안')
  assert.equal(of1.kind, 'share')
  assert.equal(asked('same').length, same0 + 1)
  assert.ok(!asked('same').at(-1).user.includes('정리해 줘'), '제목만 보이는 상대의 할 일은 모델에도 가지 않는다')
  assert.ok(asked('same').at(-1).tags.includes('job:job_match'))
  assert.equal((await offersOf(garam)).length, 0, '비공개인 나래의 작업은 가람에게 알리지 않는다')
  const card = await ok(narae, 'GET', `/team-jobs/offers/${of1.id}`)
  assert.deepEqual([card.state, card.other.name], ['shown', '윤가람'])
  await no(404, garam, 'GET', `/team-jobs/offers/${of1.id}`)
  await q(`update pro_context_shares set visibility = 'private' where conversation_id = $1`, [SO.scheduleConversationId(fxA.id)])
  const hidden = await ok(narae, 'GET', `/team-jobs/offers/${of1.id}`)
  assert.equal(hidden.state, 'gone'); assert.equal(hidden.other, undefined, '다시 비공개가 되면 카드에도 이름이 없다')
  await ok(narae, 'DELETE', `/team-jobs/offers/${of1.id}`)
  await q(`update pro_context_shares set visibility = 'listed' where conversation_id = $1`, [SO.scheduleConversationId(fxA.id)])
  await fire(fxB); await settled()
  assert.equal((await offersOf(narae)).length, 1); assert.equal(asked('same').length, same0 + 1, '다시 묻지 않고, 같은 쌍은 모델도 다시 부르지 않는다')
  const S2 = await ok(garam, 'POST', '/team-jobs/shares', { scheduleId: fxA.id })
  await fire(fxB); await settled()
  assert.equal((await offersOf(narae)).length, 1, '거절한 상대 작업은 공유가 시작돼도 다시 묻지 않는다')
  // 같은 일을 하는 다른 예약에는 구독을 권한다
  const fxC = await schedule(narae, '환율 확인', '환율을 알려 줘')
  await fire(fxC)
  const of2 = await until(async () => (await offersOf(narae)).find((o) => o.kind === 'subscribe'), '구독 제안')
  assert.equal((await ok(narae, 'GET', `/team-jobs/offers/${of2.id}`)).share, S2.id)
  await ok(narae, 'POST', `/team-jobs/shares/${S2.id}/subscription`, {})
  assert.equal((await ok(narae, 'GET', `/team-jobs/offers/${of2.id}`)).state, 'done')
  log('제안은 볼 수 있는 것과만, 새 쌍일 때 한 번만 묻고, 다시 비공개가 되면 카드에서도 사라진다')

  // ── 결과 파일 ──
  const { publishBuffer } = await import('../lib/office.js')
  const rep = await schedule(garam, '주간 표', '표를 만들어 줘')
  const S3 = await ok(garam, 'POST', '/team-jobs/shares', { scheduleId: rep.id })
  await ok(narae, 'POST', `/team-jobs/shares/${S3.id}/subscription`, {})
  const room3 = (await mainThread(garam.id)).id, conv3 = SO.scheduleConversationId(rep.id), src = await publishBuffer(garam.id, '주간 표.csv', Buffer.from('곡,횟수\n새벽 산책,3\n'))
  const say = async (kind, content) => (await q(`insert into pro_messages (thread_id, role, kind, content) values ($1, 'agent', $2, $3) returning id`, [room3, kind, { ...content, context: { conversationId: conv3 } }]))[0].id
  await say('file', { name: '주간 표.csv', url: src.url, ext: 'csv' })
  await say('file', { name: '비공개 첨부.pdf', private: { key: `${garam.id}/x.pdf` }, ext: 'pdf' })
  const said3 = await say('text', { text: '표를 만들었어요.' })
  const [r9] = await q(`insert into pro_mission_runs (schedule_id, trigger, status, started_at, finished_at, result) values ($1, 'cron', 'done', now() - interval '5 seconds', now(), $2) returning id`, [rep.id, { said: said3, tools: [] }])
  await q('update pro_job_shares set open_from = now() - interval \'1 minute\' where id = $1', [S3.id]); await q('update pro_job_subs set created_at = now() - interval \'1 minute\' where share_id = $1', [S3.id])
  assert.equal(await withTenant(T, () => D.deliver(rep.id, r9.id)), 1)
  const files = await q(`select m.content from pro_messages m join pro_threads t on t.id = m.thread_id where t.user_id = $1 and m.kind = 'file' and m.content->'context'->>'conversationId' = $2`, [narae.id, SO.subscriptionConversationId(S3.id, narae.id)])
  assert.deepEqual(files.map((f) => f.content.name), ['주간 표.csv'], '비공개 첨부는 가지 않는다')
  assert.ok(files[0].content.url !== src.url && files[0].content.url.includes(narae.id) && !JSON.stringify(files).includes(garam.id), '받는 사람의 사본')
  assert.ok((await (await fetch(files[0].content.url)).text()).includes('새벽 산책'))
  assert.ok(!(await got(narae, S3.id))[0].content.text.includes('보내지 못했어요'), '비공개 첨부가 있다는 것도 알리지 않는다')
  // 한도(열 개)를 넘은 것은 빼고 받는 사람에게 알린다
  const [{ t: t10 }] = await q('select clock_timestamp() as t') // (이 컴퓨터가 아니라 DB 의 시계)
  for (let i = 0; i < 12; i++) await say('file', { name: `표 ${i}.csv`, url: src.url, ext: 'csv' })
  const said10 = await say('text', { text: '표가 많아요.' })
  const [r10] = await q(`insert into pro_mission_runs (schedule_id, trigger, status, started_at, finished_at, result) values ($1, 'cron', 'done', $3, now(), $2) returning id`, [rep.id, { said: said10, tools: [] }, t10])
  assert.equal(await withTenant(T, () => D.deliver(rep.id, r10.id)), 1)
  assert.ok((await got(narae, S3.id)).at(-1).content.text.includes('결과 파일 2개는'))
  assert.equal((await q(`select count(*)::int as n from pro_messages m join pro_threads t on t.id = m.thread_id where t.user_id = $1 and m.kind = 'file' and m.content->'context'->>'conversationId' = $2`, [narae.id, SO.subscriptionConversationId(S3.id, narae.id)]))[0].n, 11)
  log('결과 파일은 받는 사람의 사본으로 가고, 비공개 첨부는 가지 않는다. 한도를 넘은 파일은 빼고 알린다')

  // 끝내기와 구독이 겹쳐도 끝난 공유에 살아 있는 구독이 남지 않는다
  for (let i = 0; i < 6; i++) {
    const x = await ok(garam, 'POST', '/team-jobs/shares', { scheduleId: garamsOther.id })
    await Promise.all([http(narae, 'POST', `/team-jobs/shares/${x.id}/subscription`, {}, API[i % 2]), http(daon, 'POST', `/team-jobs/shares/${x.id}/subscription`, {}), http(garam, 'DELETE', `/team-jobs/shares/${x.id}`, undefined, API[(i + 1) % 2])])
  }
  assert.equal((await q(`select count(*)::int as n from pro_job_subs s join pro_job_shares h on h.id = s.share_id where h.state = 'ended' and s.ended_at is null and h.tenant_id = $1`, [T]))[0].n, 0)

  // ── 끝: 공유한 사람이 회사 조직도에서 빠지면 ──
  const { garam: _left, ...stay } = ids
  await seedOrg(q, T, stay); org.forget()
  await withTenant(T, () => SV.settle(S3.id))
  assert.deepEqual(await q('select state, reason from pro_job_shares where id = $1', [S3.id]), [{ state: 'ended', reason: 'left' }])
  assert.equal((await q('select count(*)::int as n from pro_job_subs where share_id = $1 and ended_at is null', [S3.id]))[0].n, 0)
  assert.ok((await got(narae, S3.id)).length > 0, '받은 결과는 남는다')
  await seedOrg(q, T, ids); org.forget()
  log('공유한 사람이 조직도에서 빠지면 공유와 구독이 끝나고, 끝내기와 구독이 겹쳐도 구독이 남지 않는다')

  // ── 하루 상한 ──
  await q('delete from pro_job_matches where tenant_id = $1', [T])
  await q(`update pro_job_judge_days set n = 10 where tenant_id = $1 and user_id = $2`, [T, narae.id])
  const before = asked('same').length
  await schedule(narae, '채용 소식', '채용 소식을 모아 줘').then(fire); await settled()
  assert.equal(asked('same').length, before, '사람의 하루 상한을 넘으면 부르지 않는다')
  log('하루 상한')

  // ── 팀 활동: 몇 달 전에 멈춘 프로세스 단계와 내부 식별자 ──
  const def = 'tj_def', stale = `${def}.${crypto.randomUUID()}`, live = `${def}.${crypto.randomUUID()}`
  await q(`insert into proc_def (id, name, definition, tenant_id) values ($1, '주간 보고', '{}', $2) on conflict do nothing`, [def, T])
  for (const [inst, age] of [[stale, '90 days'], [live, '5 minutes']]) {
    await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants) values ($1, $1, $2, 'RUNNING', $3, $4)`, [inst, def, T, [garam.id]])
    await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, proc_def_id, activity_id, activity_name, status, agent_mode, agent_orch, draft_status, start_date) values (gen_random_uuid(), $1, $2, $3, $4, 'a', '초안 쓰기', 'IN_PROGRESS', 'COMPLETE', 'crewai-action', 'STARTED', now())`, [T, garam.id, inst, def])
    await q(`alter table todolist disable trigger user`); await q(`update todolist set updated_at = now() - $2::interval, actual_start_date = now() - $2::interval where proc_inst_id = $1`, [inst, age]); await q(`alter table todolist enable trigger user`)
  }
  const running = (await ok(garam, 'GET', '/team-activity?scope=team')).cards.find((c) => c.user === garam.id).running.items.filter((r) => r.kind === 'process')
  assert.equal(running.length, 1, JSON.stringify(running))
  assert.ok(running[0].detail.startsWith('주간 보고') && !JSON.stringify(running).includes(live))
  log('팀 활동: 90일 전에 멈춘 단계는 「실행 중」이 아니고, 건 이름에 내부 식별자가 없다')

  assert.equal((await q(`select count(*)::int as n from pro_job_deliveries d join pro_job_subs s on s.id = d.sub_id where d.tenant_id <> s.tenant_id`))[0].n, 0)
} catch (e) { failed = e } finally {
  if (spend) await q('drop table litellm."LiteLLM_SpendLogs"').catch(() => {})
  await q(`delete from todolist where tenant_id = any($1::text[])`, [[T, T2]]).catch(() => {})
  await q(`delete from bpm_proc_inst where tenant_id = any($1::text[])`, [[T, T2]]).catch(() => {})
  await q(`delete from proc_def where tenant_id = any($1::text[])`, [[T, T2]]).catch(() => {})
  await wipe(q, [T, T2], [...Object.values(U).map((u) => u.id), other?.id].filter(Boolean)).catch((e) => console.warn('정리', e.message))
  for (const b of bffs) b.kill()
  await fakes.stop(); await pool.end(); fs.rmSync(folders, { recursive: true, force: true })
}
if (failed) { console.error(failed); console.error(logs.join('').split('\n').filter((l) => /team-jobs|Error|error/.test(l)).slice(-25).join('\n')); process.exit(1) }
console.log('모두 통과')
process.exit(0)

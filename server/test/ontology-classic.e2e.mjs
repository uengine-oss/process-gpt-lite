// Classic 정의 옮기기 통합 시험 — 실제 DB(로컬 Supabase: proc_def · pro_def_links · pro_onto_jobs · pro_corrections · 결정 원장) · 실제
// Express 라우트(routes/ontologyFormal.js · routes/ontology.js, 로그인만 헤더 대역), 회사 그래프는 메모리 대역(fixtures/fakeGraph.mjs —
// 로컬에는 Ontological 이 없다). 모델은 부르지 않는다. 회사 · 사람은 지어낸 것(한빛정밀 · 김도현 · 정하윤, 다른 회사 가람상사 · 이수아).
//   CI-01 두 번 적용해도 프로세스 하나 · 새 프로세스 기록 하나 · 연결 하나 · 원 정의(proc_def)는 그대로 · 미리 보기는 아무것도 쓰지 않음
//   CI-02 다른 회사의 그래프 · 연결 · 정의는 그대로, 같은 id 의 정의도 그 회사에서는 다른 프로세스
//   CI-03 적용은 관리자만(403), 미리 보기는 누구나(canApply false)
//   CI-04 옮긴 뒤 정의가 바뀌면 「정의가 바뀜」 표시만 — 지도는 그대로
//   CI-05 지도에서 지운 프로세스는 다시 옮길 수 있다(같은 키로 되살아남)
//   CI-06 회사당 작업 하나(돌고 있으면 그 줄에 더함 · 색인이 둘째 행을 막음 · 멈춘 작업은 다음 적용이 넘겨받아 이어서) · 한 번에 50개씩 줄에서
//   CI-07 줄은 모두 합쳐 QUEUE_MAX 개까지(같은 UPDATE 안에서) — 넘으면 400, 아무것도 버리지 않음
//   CI-08 다른 관리자의 작업에 선 정의는 부탁한 사람으로 옮기고 기록 · 맥박이 멎은 작업은 화면이 보는 GET 에서 하나만 넘겨받아 손에 든 것부터
//   CI-09 옮긴 뒤 정의가 바뀐 것을 다시 고르면(again) 같은 프로세스를 지금 정의대로 — 기록 · 연결 하나, 사람이 정한 레인은 그대로, 원장에 한 줄
//   CI-10 새 프로세스의 시각은 DB 의 시각 — 이 서버의 시계가 한 시간 앞서 가도
//   CI-11 목록: 이름 · id 로 찾기는 서버에서, 쪽마다
//   CI-12 재료는 서버가 다시 읽는다 — 마이닝 추천은 관리자만, 메일 스레드는 내 것만, 문서는 그 절차로, Classic 은 재료가 아니다, 5개까지
//   CI-13 자동으로 올릴 때 서버도 같은 점검 — 확인 없이 409, 본 것보다 경고가 많으면 409, 확인 칸이 없는 요청도 409 refresh, 원장에는 서버의 수
//   CI-14 다시 옮기기에서 빠진 일: 말로 만든 · 건 없는 · 다른 프로세스에 없는 일만 지도에서 내림
//   (검토 2회차) CI-15 맥박이 행을 찾지 못하면 임대를 잃은 것 — 맥박을 멈추고 다음 정의 전에 멈춤 · CI-16 정의를 손에 들기 전에 임자인지 · 넘겨받은
//   뒤의 옛 실행은 다음 정의를 옮기지 않음 · CI-17 맥박은 뛰는데 한 정의를 HOLD_SEC 넘게 든 작업(옮기기가 멈춤)은 넘겨받아 그 정의를 실패(stuck)로 ·
//   CI-18 적용마다 요청 id — 앞선 요청의 같은 정의 결과는 이 요청의 것이 아님 · CI-19 단계 패널에서 담당자 컴퓨터의 CLI 를 고르면 그 프로세스의
//   누가도 맞춤(고친 기록 한 행) · 단계가 스스로 고른 「사람」은 자동 프로세스에서도 사람
// Run (shared lock — e2e/README): ~/.claude/tools/lite/reclock.sh run pf-b -- node --test --experimental-test-module-mocks --test-concurrency=1 --test-timeout=180000 test/ontology-classic.e2e.mjs
process.env.DOTENV_CONFIG_QUIET = 'true'
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `classic-b-${crypto.randomBytes(3).toString('hex')}`
const OTHER = `${TENANT}-o`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `other.classic.test=${OTHER}`, PRO_ONTOLOGY_BOLT_URL: 'bolt://fake.invalid:7687', PRO_ONTOLOGY_WORKER: '0',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_SCENARIOS: 'off',
})
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
// (every statement the server sends, with its meta — CI-10 reads the time a write was stamped with)
const metas = []
const G = await fakeGraph({ module: (url, o) => mock.module(url, { ...o, namedExports: { ...o.namedExports,
  cypher: async (qy, p, meta, t) => { metas.push({ q: String(qy).replace(/\s+/g, ' ').trim(), meta: meta || {} }); return o.namedExports.cypher(qy, p, meta, t) } } }) })
const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { classicKey, RUN_MAX, QUEUE_MAX, HOLD_SEC, requesterOf, resultsFor, beater, holdItem, runClassic } = await import('../lib/ontology/classic.js')
const { graphNow } = await import('../lib/ontology/clock.js')
const { QUOTE_DEF } = await import('./fixtures/classicQuote.mjs')

const DEF = 'hanbit_quote'
const users = [], closers = []
const tenants = [TENANT, OTHER]
after(async () => {
  for (const c of closers) c()
  for (const t of tenants) {
    for (const table of ['pro_def_links', 'pro_onto_jobs', 'pro_corrections', 'pro_policy_decisions', 'pro_lane_agents', 'pro_mining_suggestions', 'pro_profile', 'pro_actions']) {
      if (table === 'pro_profile' || table === 'pro_actions') await q(`delete from ${table} where user_id = any($1::uuid[])`, [users.filter((u) => u.tenant === t).map((u) => u.id)]).catch(() => {})
      else await q(`delete from ${table} where tenant_id=$1`, [t]).catch((e) => { if (e.code !== '42P01') console.warn('cleanup', table, e.message) })
    }
    await q('delete from tenants where id=$1', [t]).catch((e) => console.warn('cleanup tenants', e.message)) // proc_def · users go with it (on delete cascade)
  }
  await pool.end()
})
async function person(name, tenant, { admin = false } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [tenant])
  const id = crypto.randomUUID()
  const u = { id, email: `cl-${id.slice(0, 8)}@lite.example`, name, tenant }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [id, u.email, name, tenant, admin])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  return u
}
const putDef = (tenant, id, def, name = def.processDefinitionName) => q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now() - interval '3 days')`, [id, name, def, tenant])
const defRowOf = async (tenant, id) => (await q(`select id, name, definition, bpmn, type, isdeleted, saved_at, uuid from proc_def where tenant_id=$1 and id=$2`, [tenant, id]))[0]
const n = async (sql, args) => Number((await q(sql, args))[0].n)

let base = null
async function call(u, method, path, body) {
  if (!base) {
    const express = (await import('express')).default
    const { ontologyFormalRoutes } = await import('../routes/ontologyFormal.js')
    const { ontologyRoutes } = await import('../routes/ontology.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }
      withTenant(me.tenant, next)
    }
    app.use('/api', ontologyFormalRoutes(auth))
    app.use('/api', ontologyRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await fetch(`${base}${path}`, { method, headers: { 'x-test-user': u.id, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
async function waitJob(u, id, started = null) {
  const until = Date.now() + 60_000
  for (;;) {
    const j = await call(u, 'GET', `/ontology/jobs/${id}`)
    if (j.body?.status && j.body.status !== 'running') return { ...j.body, started }
    if (Date.now() > until) throw new Error(`job ${id} did not end`)
    await new Promise((ok) => setTimeout(ok, 150))
  }
}
async function applyAndWait(u, ids, extra = {}) {
  const r = await call(u, 'POST', '/ontology/classic/apply', { ids, ...extra })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return waitJob(u, r.body.job, r.body)
}
// an apply's answer without its request id (검토 N4 — a fresh uuid each time), which must be there
const noReq = (body) => { const { req, ...rest } = body || {}; assert.match(String(req), /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, JSON.stringify(body)); return rest }
const small = (a, b, role = '영업') => ({ activities: [{ id: 'a', name: a, role }, { id: 'b', name: b, role }], sequences: [{ source: 'a', target: 'b' }], events: [], gateways: [], roles: [] })
const graphProc = (t, key) => G.graph(t).nodes.Process?.get(key) || null

let boss, member, otherBoss
test('CI-01 두 번 적용해도 프로세스 하나 · 기록 하나 · 연결 하나, 원 정의는 그대로, 미리 보기는 쓰지 않음', async () => {
  boss = await person('김도현', TENANT, { admin: true })
  member = await person('정하윤', TENANT)
  otherBoss = await person('이수아', OTHER, { admin: true })
  await putDef(TENANT, DEF, QUOTE_DEF())
  await putDef(OTHER, DEF, QUOTE_DEF())
  G.seed(TENANT, { tasks: [{ key: '대표 승인', role: '대표', n: 12, definition_md: '---\nname: 대표 승인\nkind: task\ndescription: 회사의 승인 규칙\n---\n\n원래 정의\n' }] })
  G.seed(OTHER, { tasks: [{ key: '발주', role: '구매', n: 4 }], processes: [{ key: 'process:garam', name: '발주 처리', tasks: ['발주'], status: 'adopted' }] })
  const defBefore = await defRowOf(TENANT, DEF)
  const counts = async () => ({ defs: await n('select count(*) n from proc_def where tenant_id=$1', [TENANT]), forms: await n('select count(*) n from form_def where tenant_id=$1', [TENANT]),
    corrections: await n('select count(*) n from pro_corrections where tenant_id=$1', [TENANT]), links: await n('select count(*) n from pro_def_links where tenant_id=$1', [TENANT]),
    ledger: await n(`select count(*) n from pro_policy_decisions where tenant_id=$1`, [TENANT]) })
  const c0 = await counts(), w0 = G.writes(TENANT)

  const list = await call(boss, 'GET', '/ontology/classic')
  assert.equal(list.status, 200)
  assert.deepEqual(list.body.defs.map((d) => [d.id, d.steps, d.linked, d.stale]), [[DEF, 6, false, false]])
  const plan = await call(boss, 'POST', '/ontology/classic/plan', { ids: [DEF] })
  assert.equal(plan.status, 200, JSON.stringify(plan.body))
  const p = plan.body.plans[0]
  assert.equal(p.key, classicKey(TENANT, DEF))
  assert.equal(p.ops.length, 1)
  assert.equal(p.steps, 6)
  assert.ok(p.lossy.some((x) => x.kind === 'form') && p.lossy.some((x) => x.kind === 'layout'))
  assert.ok(p.merges.some((m) => m.kind === 'company' && m.task === '대표 승인'), '회사 지도에 이미 있는 일')
  assert.deepEqual(p.drafts.find((d) => d.task === '대표 승인'), undefined, '적을 것이 없는 단계는 초안 없음')
  assert.equal(p.drafts.find((d) => d.task === '견적서 작성').kept, false)
  assert.ok(p.after.tasks.length === 6 && p.after.tasks.every((t) => t.diff === 'add'))
  assert.equal(plan.body.canApply, true)
  assert.deepEqual(await counts(), c0, '미리 보기는 DB 에 아무것도 쓰지 않음')
  assert.equal(G.writes(TENANT), w0, '미리 보기는 그래프에 아무것도 쓰지 않음')

  const j1 = await applyAndWait(boss, [DEF])
  assert.equal(j1.status, 'done', JSON.stringify(j1))
  assert.equal(j1.kind, 'classic')
  assert.deepEqual(j1.detail.results.map((r) => [r.id, r.state, r.steps]), [[DEF, 'made', 6]])
  assert.ok(j1.detail.feed.some((f) => /지도로 옮겼어요\(일 6개\)/.test(f.text)))
  const key = classicKey(TENANT, DEF)
  const proc = graphProc(TENANT, key)
  assert.ok(proc, '지도에 프로세스')
  assert.deepEqual([proc.status, proc.band, proc.tasks.length], ['suggested', 'said', 6])
  const tasks = G.graph(TENANT).nodes.Task
  assert.match(tasks.get('견적서 작성').definition_md, /runner: draft/, '일 정의 초안')
  assert.match(tasks.get('대표 승인').definition_md, /원래 정의/, '있는 일 정의는 덮지 않음')
  const rows = await q(`select op, source, why from pro_corrections where tenant_id=$1 and proc_key=$2`, [TENANT, key])
  assert.deepEqual(rows.map((r) => [r.op, r.source]), [['new_process', 'classic']])
  const [link] = await q(`select proc_key, state, activity_map, lossy, def_hash from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [TENANT, DEF])
  assert.deepEqual([link.proc_key, link.state, Object.keys(link.activity_map).length], [key, 'linked', 6])
  assert.ok(link.lossy.length > 0)
  const c1 = await counts(), snap1 = G.snapshot(TENANT), w1 = G.writes(TENANT)
  // the agent role's lane draft goes through track A's lanes.js setLane when it is there (one more ledger line); without it, only in the preview
  const lanes = j1.detail.results[0].lanes
  assert.deepEqual(p.lanes, [{ role: 'AI 리서처', mode: 'complete', agents: ['onto', 'deepagents'] }])
  assert.ok(lanes.set === 1 || lanes.pending === 1, JSON.stringify(lanes))
  if (lanes.set) {
    const [row] = await q(`select mode, agents from pro_lane_agents where tenant_id=$1 and proc_key=$2 and role='AI 리서처' order by at desc limit 1`, [TENANT, key])
    assert.deepEqual([row.mode, row.agents], ['complete', ['onto', 'deepagents']])
  }
  assert.deepEqual([c1.corrections - c0.corrections, c1.links - c0.links, c1.ledger - c0.ledger], [1, 1, 1 + (lanes.set || 0)])

  const j2 = await applyAndWait(boss, [DEF])
  assert.notEqual(j2.id, j1.id)
  assert.deepEqual(j2.detail.results.map((r) => [r.id, r.state, r.proc]), [[DEF, 'linked', key]])
  assert.deepEqual(await counts(), c1, '두 번째는 기록 · 연결 · 원장을 늘리지 않음')
  assert.equal(G.snapshot(TENANT), snap1, '그래프도 그대로')
  assert.equal(G.writes(TENANT), w1)
  assert.equal([...G.graph(TENANT).nodes.Process.values()].length, 1, '프로세스는 하나')

  const defAfter = await defRowOf(TENANT, DEF)
  assert.deepEqual(defAfter, defBefore, '원 정의(proc_def 행)는 그대로')
  assert.deepEqual([c1.defs, c1.forms], [c0.defs, c0.forms])
  const list2 = await call(boss, 'GET', '/ontology/classic')
  assert.deepEqual(list2.body.defs.map((d) => [d.id, d.linked, d.stale, d.proc]), [[DEF, true, false, key]])
})

test('CI-02 다른 회사의 그래프 · 연결 · 정의는 그대로 — 같은 id 의 정의도 그 회사에서는 다른 프로세스', async () => {
  const before = G.snapshot(OTHER)
  assert.equal(G.writes(OTHER), 0, '한빛정밀이 옮기는 동안 가람상사 그래프에 쓰지 않음')
  assert.equal(await n('select count(*) n from pro_def_links where tenant_id=$1', [OTHER]), 0)
  const theirs = await call(otherBoss, 'GET', '/ontology/classic')
  assert.deepEqual(theirs.body.defs.map((d) => [d.id, d.linked]), [[DEF, false]], '다른 회사에는 옮긴 표시가 없음')
  const tenantSnap = G.snapshot(TENANT)
  const j = await applyAndWait(otherBoss, [DEF])
  assert.equal(j.detail.results[0].state, 'made')
  const key = classicKey(OTHER, DEF)
  assert.notEqual(key, classicKey(TENANT, DEF))
  assert.ok(graphProc(OTHER, key))
  assert.ok(graphProc(OTHER, 'process:garam'), '그 회사의 원래 프로세스도 그대로')
  assert.notEqual(G.snapshot(OTHER), before)
  assert.equal(G.snapshot(TENANT), tenantSnap, '가람상사가 옮겨도 한빛정밀 그래프는 그대로')
  assert.equal(graphProc(TENANT, key), null)
  assert.equal(await n('select count(*) n from pro_def_links where tenant_id=$1', [TENANT]), 1)
})

test('CI-03 적용은 관리자만, 미리 보기는 누구나', async () => {
  const r = await call(member, 'POST', '/ontology/classic/apply', { ids: [DEF] })
  assert.equal(r.status, 403)
  const p = await call(member, 'POST', '/ontology/classic/plan', { ids: [DEF] })
  assert.equal(p.status, 200)
  assert.equal(p.body.canApply, false)
  assert.equal(p.body.plans[0].linked, true)
  assert.equal((await call(boss, 'POST', '/ontology/classic/apply', { ids: [] })).status, 400)
  assert.equal((await call(boss, 'POST', '/ontology/classic/plan', { ids: Array.from({ length: RUN_MAX + 1 }, (_, i) => `d${i}`) })).status, 400)
})

test('CI-04 옮긴 뒤 정의가 바뀌면 「정의가 바뀜」 표시만', async () => {
  const def = QUOTE_DEF()
  def.activities.find((a) => a.id === 'ceo').name = '대표이사 승인'
  await q(`update proc_def set definition=$3 where tenant_id=$1 and id=$2`, [TENANT, DEF, def]) // (the test's own definition)
  const list = await call(boss, 'GET', '/ontology/classic')
  assert.deepEqual(list.body.defs.map((d) => [d.id, d.linked, d.stale]), [[DEF, true, true]])
  const snap = G.snapshot(TENANT), cs = await n('select count(*) n from pro_corrections where tenant_id=$1', [TENANT])
  const j = await applyAndWait(boss, [DEF])
  assert.deepEqual(j.detail.results.map((r) => r.state), ['stale'])
  assert.ok(j.detail.feed.some((f) => /정의가 바뀌었어요/.test(f.text)))
  assert.equal(G.snapshot(TENANT), snap, '지도는 그대로')
  assert.equal(await n('select count(*) n from pro_corrections where tenant_id=$1', [TENANT]), cs)
  assert.equal((await q(`select state from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [TENANT, DEF]))[0].state, 'stale')
})

test('CI-05 지도에서 지운 프로세스는 다시 옮길 수 있다 — 같은 키로 되살아남', async () => {
  const key = classicKey(TENANT, DEF)
  const order = [...graphProc(TENANT, key).tasks]
  const del = await call(boss, 'DELETE', `/ontology/said/${encodeURIComponent(key)}`)
  assert.equal(del.status, 200, JSON.stringify(del.body))
  // the steps it took off, in the process's order — not the graph's row order (the engine's storage order moves as tasks are written)
  assert.ok(del.body.tasks.length > 0)
  assert.deepEqual(del.body.tasks, order.filter((k) => del.body.tasks.includes(k)))
  assert.equal(graphProc(TENANT, key).status, 'gone')
  assert.equal((await q(`select state from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [TENANT, DEF]))[0].state, 'removed')
  assert.equal((await call(boss, 'GET', '/ontology/classic')).body.defs[0].linked, false)
  const j = await applyAndWait(boss, [DEF])
  assert.deepEqual(j.detail.results.map((r) => r.state), ['made'])
  const p = graphProc(TENANT, key)
  assert.equal(p.status, 'suggested')
  assert.ok(p.tasks.includes('대표이사 승인'), '바뀐 정의대로')
  const hasTask = G.graph(TENANT).rels.filter((r) => r.type === 'HAS_TASK' && r.from === key).map((r) => r.to)
  assert.ok(hasTask.includes('대표이사 승인'))
  assert.equal([...G.graph(TENANT).nodes.Process.values()].filter((x) => x.key === key).length, 1)
  assert.deepEqual((await q(`select op from pro_corrections where tenant_id=$1 and proc_key=$2`, [TENANT, key])).map((r) => r.op), ['new_process'])
  assert.equal((await q(`select state from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [TENANT, DEF]))[0].state, 'linked')
})

test('CI-06 회사당 작업 하나 · 멈춘 작업은 다음 적용이 넘겨받아 이어서 · 한 번에 50개씩', async () => {
  // a job another server is running: a new request goes into its queue (each item with who asked), a second running row is refused by the index
  const [held] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, detail) values ($1,$2,'classic',$3::jsonb || jsonb_build_object('beat', now())) returning id`,
    [TENANT, boss.id, JSON.stringify({ queue: [], batch: [], owner: 'another-server', by: boss.email })])
  const r = await call(boss, 'POST', '/ontology/classic/apply', { ids: ['def-a', 'def-b'] })
  assert.deepEqual(noReq(r.body), { job: held.id, queued: true })
  const queued = (await q(`select detail->'queue' as q from pro_onto_jobs where id=$1`, [held.id]))[0].q
  assert.deepEqual(queued.map((x) => [x.id, x.by.id, x.by.email]), [['def-a', boss.id, boss.email], ['def-b', boss.id, boss.email]], '줄의 항목마다 부탁한 사람')
  await assert.rejects(q(`insert into pro_onto_jobs (tenant_id, kind) values ($1,'classic')`, [TENANT]), /duplicate key|pro_onto_jobs_classic_one/)
  // its server went away (no heartbeat for 20 minutes): the next apply joins the same job and takes it over — nothing lost, no second job
  await q(`update pro_onto_jobs set detail = jsonb_set(detail, '{beat}', to_jsonb(now() - interval '20 minutes')) where id=$1`, [held.id])
  await putDef(TENANT, 'hanbit_small', small('자료 정리', '자료 보고'), '작은 정의')
  const ids = ['hanbit_small', ...Array.from({ length: RUN_MAX }, (_, i) => `missing-${i}`)]
  const j = await applyAndWait(boss, ids)
  assert.equal(j.id, held.id, '넘겨받은 같은 작업')
  assert.deepEqual([j.started.queued, j.started.resumed], [true, true])
  assert.equal(j.status, 'done')
  assert.notEqual(j.detail.owner, 'another-server', '임자는 넘겨받은 실행')
  assert.equal(j.done, 2 + RUN_MAX + 1, '먼저 선 둘 · 50개 · 줄에 남은 하나까지')
  assert.equal(j.found, 1)
  assert.deepEqual([j.detail.queue, j.detail.batch], [[], []])
  assert.equal(j.detail.results.length, RUN_MAX + 3)
  assert.equal(j.detail.results.filter((x) => x.state === 'missing').length, RUN_MAX + 2)
  assert.ok(j.detail.results.every((x) => x.by === boss.email), '결과마다 부탁한 사람')
  assert.ok(graphProc(TENANT, classicKey(TENANT, 'hanbit_small')))
  assert.equal(await n(`select count(*) n from pro_onto_jobs where tenant_id=$1 and kind='classic' and status='running'`, [TENANT]), 0)
})

test('CI-07 줄은 모두 합쳐 QUEUE_MAX 개까지 — 넘으면 400, 아무것도 버리지 않음', async () => {
  const by = requesterOf(boss)
  const filler = Array.from({ length: QUEUE_MAX - 2 }, (_, i) => ({ id: `wait-${i}`, by }))
  const [held] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, total, detail) values ($1,$2,'classic',$3,$4::jsonb || jsonb_build_object('beat', now())) returning id`,
    [TENANT, boss.id, QUEUE_MAX - 1, JSON.stringify({ queue: filler, batch: [{ id: 'in-hand', by }], owner: 'busy-server', by: boss.email })])
  const len = async () => (await q(`select jsonb_array_length(detail->'queue') + jsonb_array_length(detail->'batch') as n, total from pro_onto_jobs where id=$1`, [held.id]))[0]
  try {
    const over = await call(boss, 'POST', '/ontology/classic/apply', { ids: ['x1', 'x2'] })
    assert.equal(over.status, 400, JSON.stringify(over.body))
    assert.match(over.body.error, /가득 찼어요 — 지금 999개가 기다리고 있고 줄은 1000개까지/)
    assert.deepEqual(await len(), { n: QUEUE_MAX - 1, total: QUEUE_MAX - 1 }, '넘으면 하나도 넣지 않음(버리는 것도 없음)')
    const fit = await call(boss, 'POST', '/ontology/classic/apply', { ids: ['x1'] })
    assert.deepEqual(noReq(fit.body), { job: held.id, queued: true })
    assert.deepEqual(await len(), { n: QUEUE_MAX, total: QUEUE_MAX })
    assert.equal((await call(boss, 'POST', '/ontology/classic/apply', { ids: ['x3'] })).status, 400, '가득')
    const big = await call(boss, 'POST', '/ontology/classic/apply', { ids: Array.from({ length: QUEUE_MAX + 1 }, (_, i) => `big-${i}`) })
    assert.equal(big.status, 400)
    assert.match(big.body.error, /한 번에 1000개까지/)
  } finally { await q(`update pro_onto_jobs set status='done', finished_at=now() where id=$1`, [held.id]) } // (the test's own row)
})

test('CI-08 다른 관리자의 작업에 선 정의는 부탁한 사람으로 · 맥박이 멎은 작업은 GET 에서 하나만 넘겨받아 손에 든 것부터', async () => {
  const boss2 = await person('오세린', TENANT, { admin: true })
  await putDef(TENANT, 'hanbit_pay', small('지급 요청', '지급 승인', '재무'), '대금 지급')
  await putDef(TENANT, 'hanbit_ship', small('출하 준비', '출하 확인', '물류'), '출하')
  // 김도현's job, run by a server that holds 「대금 지급」 in hand (its heartbeat fresh)
  const [held] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, total, detail) values ($1,$2,'classic',1,$3::jsonb || jsonb_build_object('beat', now())) returning id`,
    [TENANT, boss.id, JSON.stringify({ queue: [], batch: [{ id: 'hanbit_pay', by: requesterOf(boss) }], results: [], owner: 'gone-server', stuck: 0, by: boss.email })])
  // 오세린 asks while it runs: her definition waits in his job
  const r = await call(boss2, 'POST', '/ontology/classic/apply', { ids: ['hanbit_ship'] })
  assert.deepEqual(noReq(r.body), { job: held.id, queued: true })
  // nothing is taken over while the heartbeat is fresh
  assert.equal((await call(member, 'GET', `/ontology/jobs/${held.id}`)).body.resumed, undefined)
  // that server went away: 3 minutes without a heartbeat. Three screens poll at once — one takes it over (the lease)
  await q(`update pro_onto_jobs set detail = jsonb_set(detail, '{beat}', to_jsonb(now() - interval '3 minutes')) where id=$1`, [held.id])
  const polls = await Promise.all([member, boss, boss2].map((u) => call(u, 'GET', `/ontology/jobs/${held.id}`)))
  assert.deepEqual(polls.map((p) => p.status), [200, 200, 200])
  assert.equal(polls.filter((p) => p.body.resumed).length, 1, '하나만 넘겨받음')
  const j = await waitJob(member, held.id)
  assert.equal(j.status, 'done', JSON.stringify(j).slice(0, 400))
  assert.deepEqual(j.detail.results.map((x) => [x.id, x.state, x.by]), [['hanbit_pay', 'made', boss.email], ['hanbit_ship', 'made', boss2.email]], '손에 든 것부터, 부탁한 사람으로')
  const ship = classicKey(TENANT, 'hanbit_ship')
  assert.ok(graphProc(TENANT, ship))
  assert.equal((await q(`select by_user from pro_def_links where tenant_id=$1 and proc_def_id='hanbit_ship'`, [TENANT]))[0].by_user, boss2.email)
  assert.deepEqual((await q(`select by_user from pro_corrections where tenant_id=$1 and proc_key=$2`, [TENANT, ship])).map((x) => x.by_user), [boss2.email])
  const [led] = await q(`select user_id::text as user_id from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.edit' and facts->>'proc'=$2`, [TENANT, ship])
  assert.equal(led.user_id, boss2.id, '결정 원장에는 부탁한 사람')
  assert.equal(j.found, 2)
})

test('CI-09 정의가 바뀐 뒤 다시 고르면(again) 같은 프로세스를 지금 정의대로 — 기록 · 연결 하나, 정해 둔 레인은 그대로, 원장에 한 줄', async () => {
  const key = classicKey(TENANT, DEF)
  const def = QUOTE_DEF()
  def.activities.find((a) => a.id === 'ceo').name = '대표이사 승인'
  def.activities.find((a) => a.id === 'reply').name = '고객 회신 메일'
  await q(`update proc_def set definition=$3 where tenant_id=$1 and id=$2`, [TENANT, DEF, def])
  assert.deepEqual((await call(boss, 'GET', `/ontology/classic?q=${encodeURIComponent(DEF)}`)).body.defs.map((d) => [d.id, d.linked, d.stale]), [[DEF, true, true]])
  const ledger0 = await n(`select count(*) n from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.edit'`, [TENANT])
  const [link0] = await q(`select def_hash from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [TENANT, DEF])
  // (a case pinned to the map of its start, before the re-import — mapengine.js map_pin: it reads the map as of then)
  const pin = await graphNow()
  await new Promise((ok) => setTimeout(ok, 20))
  const j = await applyAndWait(boss, [DEF], { again: [DEF] })
  assert.deepEqual(j.detail.results.map((x) => [x.id, x.state, x.proc, x.again]), [[DEF, 'reimported', key, true]])
  assert.ok(j.detail.feed.some((f) => /지금 정의대로 다시 옮겼어요/.test(f.text)))
  const p = graphProc(TENANT, key)
  assert.ok(p.tasks.includes('고객 회신 메일') && !p.tasks.includes('고객 회신'), JSON.stringify(p.tasks))
  assert.equal([...G.graph(TENANT).nodes.Process.values()].filter((x) => x.key === key).length, 1, '프로세스는 하나')
  // (검토 N9) the earlier 「새 프로세스」 row stays as it was; the re-import is one more, stamped with the graph's time — the latest is current
  const cs = await q(`select id::text as id, op, args, at from pro_corrections where tenant_id=$1 and proc_key=$2 order by at, id`, [TENANT, key])
  assert.deepEqual(cs.map((c) => c.op), ['new_process', 'new_process'], '「새 프로세스」 기록: 앞선 것 그대로 + 다시 옮긴 것')
  assert.ok(cs[0].args.steps.some((x) => x.name === '고객 회신') && !cs[0].args.steps.some((x) => x.name === '고객 회신 메일'), '앞선 기록은 그때의 정의 그대로')
  assert.ok(cs[1].args.steps.some((x) => x.name === '고객 회신 메일'))
  assert.ok(cs[1].args.ways.some((w) => w.to === '고객 회신 메일'))
  assert.ok(new Date(cs[1].at) > new Date(pin), '다시 옮긴 기록의 시각은 그 뒤')
  // a case pinned before the re-import still runs the earlier steps; new cases and the map now take the new definition
  const M = await import('../lib/ontology/mapengine.js')
  const R = await import('../lib/ontology/run.js')
  const then = await withTenant(TENANT, () => R.procGraph(key, { validAt: M.mapTimeOf({ engine: 'map', map_pin: pin }) }))
  assert.ok(then.tasks.has('고객 회신') && !then.tasks.has('고객 회신 메일'), `고정한 건: ${JSON.stringify([...then.tasks.keys()])}`)
  const nowView = await withTenant(TENANT, () => R.procGraph(key))
  assert.ok(nowView.tasks.has('고객 회신 메일') && !nowView.tasks.has('고객 회신'), `지금: ${JSON.stringify([...nowView.tasks.keys()])}`)
  const pastBpmn = await call(member, 'GET', `/ontology/processes/${encodeURIComponent(key)}/bpmn?at=${encodeURIComponent(pin)}`)
  assert.equal(pastBpmn.status, 200, JSON.stringify(pastBpmn.body))
  assert.ok(pastBpmn.body.tasks.some((t) => t.key === '고객 회신') && !pastBpmn.body.tasks.some((t) => t.key === '고객 회신 메일'), '그때의 BPMN')
  // 「다듬기」's list keeps both, the earlier one said to be for the time before
  const rv = await withTenant(TENANT, async () => (await import('../lib/ontology/refine.js')).refineView(boss, key))
  assert.deepEqual(rv.corrections.filter((c) => c.op === 'new_process').map((c) => !!c.earlier), [true, false])
  const links = await q(`select state, def_hash from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [TENANT, DEF])
  assert.equal(links.length, 1)
  assert.deepEqual([links[0].state, links[0].def_hash !== link0.def_hash], ['linked', true])
  assert.equal(await n(`select count(*) n from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.edit' and subject like '%다시 옮긴%'`, [TENANT]), 1)
  assert.equal(await n(`select count(*) n from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.edit'`, [TENANT]), ledger0 + 1)
  // the step the definition no longer has (고객 회신: made by words, no cases, no other process) goes off the map — its HAS_TASK stays
  assert.deepEqual(j.detail.results[0].retired, ['고객 회신'])
  assert.equal(G.graph(TENANT).nodes.Task.get('고객 회신').status, 'gone')
  assert.ok(G.graph(TENANT).rels.some((r) => r.type === 'HAS_TASK' && r.from === key && r.to === '고객 회신'), 'HAS_TASK 는 지우지 않음')
  assert.equal(G.graph(TENANT).nodes.Task.get('대표 승인').status, 'active', '회사 지도의 일(건이 있음)은 그대로')
  const [led] = await q(`select facts, subject from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.edit' and subject like '%다시 옮긴%'`, [TENANT])
  assert.deepEqual(led.facts.retired, ['고객 회신'])
  assert.match(led.subject, /지도에서 내린 일: 고객 회신/)
  assert.match((await q(`select why from pro_corrections where tenant_id=$1 and proc_key=$2 and op='new_process' order by at desc limit 1`, [TENANT, key]))[0].why, /지도에서 내린 일: 고객 회신/)
  const lanes = j.detail.results[0].lanes
  assert.ok(lanes.kept === 1 || lanes.pending === 1, `사람이 정했을 수 있는 레인은 그대로: ${JSON.stringify(lanes)}`)
  assert.deepEqual((await call(boss, 'GET', `/ontology/classic?q=${encodeURIComponent(DEF)}`)).body.defs.map((d) => [d.linked, d.stale]), [[true, false]])
  // once more with again: nothing has changed — 이미 옮겼어요, nothing written
  const snap = G.snapshot(TENANT)
  const j2 = await applyAndWait(boss, [DEF], { again: [DEF] })
  assert.deepEqual(j2.detail.results.map((x) => x.state), ['linked'])
  assert.equal(G.snapshot(TENANT), snap)
})

test('CI-10 새 프로세스의 시각은 DB 의 시각 — 이 서버의 시계가 한 시간 앞서 가도', async () => {
  await putDef(TENANT, 'hanbit_clock', small('시계 확인', '시계 보고'), '시계 확인')
  const RealDate = Date, SKEW = 3600_000
  class Ahead extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + SKEW) }
    static now() { return RealDate.now() + SKEW }
  }
  metas.length = 0
  globalThis.Date = Ahead
  let j
  try { j = await applyAndWait(boss, ['hanbit_clock']) } finally { globalThis.Date = RealDate }
  assert.equal(j.detail.results[0].state, 'made')
  const [db] = await q(`select (extract(epoch from now()) * 1000)::float8 as ms`)
  const stamped = metas.filter((m) => /^(CREATE \((t:Task|b:Process)|MATCH \(b:Process \{key:\$key\}\), \(t:Task \{key:\$task\}\) CREATE)/.test(m.q) && m.meta.validFrom)
  assert.ok(stamped.length >= 5, `새 일 · 프로세스 · 소속: ${stamped.length}`)
  for (const m of stamped) assert.ok(Math.abs(Date.parse(m.meta.validFrom) - Number(db.ms)) < 120_000, `${m.meta.validFrom} — DB 의 시각이어야(이 서버의 시계는 한 시간 앞)`)
})

test('CI-11 목록: 이름 · id 로 찾기는 서버에서, 쪽마다', async () => {
  for (let i = 0; i < 4; i++) await putDef(TENANT, `hanbit_list_${i}`, small(`목록 일 ${i}`, `목록 보고 ${i}`), `목록 정의 ${i}`)
  const a = await call(boss, 'GET', '/ontology/classic?limit=2')
  assert.deepEqual([a.body.defs.length, a.body.more, a.body.next], [2, true, 2])
  const b = await call(boss, 'GET', `/ontology/classic?limit=2&offset=${a.body.next}`)
  assert.equal(b.body.defs.length, 2)
  assert.ok(!b.body.defs.some((d) => a.body.defs.some((x) => x.id === d.id)), '다음 쪽은 겹치지 않음')
  assert.deepEqual((await call(boss, 'GET', `/ontology/classic?q=${encodeURIComponent('목록 정의 3')}`)).body.defs.map((d) => d.id), ['hanbit_list_3'], '이름으로')
  assert.deepEqual((await call(boss, 'GET', '/ontology/classic?q=hanbit_list_1')).body.defs.map((d) => d.id), ['hanbit_list_1'], 'id 로')
  assert.deepEqual((await call(boss, 'GET', '/ontology/classic?q=%25')).body.defs, [], '% 는 글자 그대로')
  const all = await call(boss, 'GET', '/ontology/classic')
  assert.equal(all.body.more, false)
})

test('CI-12 재료는 서버가 다시 읽는다 — 마이닝 추천은 관리자만, 메일은 내 것만, 문서는 그 절차로, Classic 은 재료가 아니다, 5개까지', async () => {
  const { materialOps } = await import('../lib/ontology/editmap.js')
  const cl = await call(boss, 'POST', '/ontology/edit/material', { kind: 'classic', id: DEF })
  assert.equal(cl.status, 400)
  assert.match(cl.body.error, /가져오기로 옮기면/)
  const [sg] = await q(`insert into pro_mining_suggestions (tenant_id, pattern_key, process_id, name, summary, pattern) values ($1,'k','p','설계 견적','마이닝 추천', $2) returning id::text as id`,
    [TENANT, { main_variant: ['요청 메일 접수', '견적서 검토', '고객 회신 안내'] }])
  const no = await call(member, 'POST', '/ontology/edit/material', { materials: [{ kind: 'suggestion', id: sg.id }] })
  assert.equal(no.status, 403, '마이닝 추천은 관리자만(마이닝 화면과 같게)')
  const yes = await call(boss, 'POST', '/ontology/edit/material', { materials: [{ kind: 'suggestion', id: sg.id }] })
  assert.equal(yes.status, 200, JSON.stringify(yes.body))
  assert.deepEqual(yes.body.ops[0].args.steps.map((x) => x.name), ['요청 메일 접수', '견적서 검토', '고객 회신 안내'])
  assert.deepEqual(yes.body.materials, [{ kind: 'suggestion', id: sg.id, name: '설계 견적' }])
  // a mail thread: the person's own card from it — read again here (its subject and what the card says), never another person's
  await q(`insert into pro_actions (user_id, verb, text, source) values ($1, 'Reply', '출장비 정산서를 확인하고 지급해 주세요', $2)`, [member.id, { mail_id: 'mail-pf-1', subject: 'RE: 출장비 정산', from: '팀장 <lead@hanbit.example>' }])
  const mine = await withTenant(TENANT, () => materialOps({ id: member.id, email: member.email }, { kind: 'mail', id: 'mail-pf-1' }))
  assert.equal(mine.kind, 'mail')
  assert.match(mine.text, /제목: RE: 출장비 정산/)
  assert.match(mine.text, /할 일: 출장비 정산서를 확인하고 지급해 주세요/)
  await assert.rejects(withTenant(TENANT, () => materialOps({ id: boss.id, email: boss.email }, { kind: 'mail', id: 'mail-pf-1' })), (e) => e.status === 404, '다른 사람의 메일은 못 읽음')
  // a document the company uploaded: its one procedure, without a model
  const g = G.graph(TENANT)
  const put = (label, x) => (g.nodes[label] ||= new Map()).set(x.key, x)
  put('Document', { key: 'doc:pf', name: '구매 규정.txt', kind: 'txt', at: new Date().toISOString() })
  put('Procedure', { key: 'procedure:pf', name: '구매 요청', doc: '구매 규정.txt', description: '부품 구매' })
  for (const [i, name, role] of [[1, '구매 요청서 작성', '현장'], [2, '구매 승인', '팀장'], [3, '발주 넣기', '구매']]) {
    put('Step', { key: `step:pf${i}`, name, role, order: i })
    g.rels.push({ type: 'HAS_STEP', fromLabel: 'Procedure', from: 'procedure:pf', toLabel: 'Step', to: `step:pf${i}`, props: { order: i } })
  }
  g.rels.push({ type: 'DESCRIBES', fromLabel: 'Document', from: 'doc:pf', toLabel: 'Procedure', to: 'procedure:pf', props: {} })
  for (const ref of [{ kind: 'document', id: '구매 규정.txt' }, { kind: 'procedure', id: 'procedure:pf' }]) {
    const d = await call(member, 'POST', '/ontology/edit/material', { materials: [ref] })
    assert.equal(d.status, 200, JSON.stringify(d.body))
    assert.deepEqual(d.body.ops[0].args.steps.map((x) => x.name), ['구매 요청서 작성', '구매 승인', '발주 넣기'], ref.kind)
    assert.equal(d.body.canApply, false, '미리 보기는 누구나, 적용은 관리자')
  }
  assert.equal((await call(member, 'POST', '/ontology/edit/material', { materials: [{ kind: 'document', id: '없는 문서.pdf' }] })).status, 404)
  const six = await call(boss, 'POST', '/ontology/edit/material', { materials: Array.from({ length: 6 }, (_, i) => ({ kind: 'procedure', id: `p${i}` })) })
  assert.equal(six.status, 400)
  assert.match(six.body.error, /5개까지/)
})

test('CI-13 자동으로 올릴 때 서버도 같은 점검 — 확인 없이 409, 본 것보다 경고가 많으면 409, 확인 칸이 없는 요청도 409 refresh, 원장에는 서버의 수', async () => {
  const key = classicKey(TENANT, DEF)
  const body = { key, status: 'adopted', name: '견적 요청 처리' }
  const noAck = await call(boss, 'POST', '/ontology/processes/status', { ...body, ack: false, warnings: 0 })
  assert.equal(noAck.status, 409, JSON.stringify(noAck.body))
  assert.equal(noAck.body.check, 'ack')
  const seen = noAck.body.warnings
  assert.ok(seen > 0, '체크포인트(완료 기준) 없는 단계 같은 경고가 있다')
  const fewer = await call(boss, 'POST', '/ontology/processes/status', { ...body, ack: true, warnings: seen - 1, reason: '경고를 보고 채택' })
  assert.deepEqual([fewer.status, fewer.body.check], [409, 'stale'], '본 것보다 경고가 많다(점검 뒤에 지도가 바뀜)')
  assert.equal(graphProc(TENANT, key).status, 'suggested', '거절되면 단계는 그대로')
  const ok = await call(boss, 'POST', '/ontology/processes/status', { ...body, ack: true, warnings: seen, reason: '경고를 보고 채택' })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal(graphProc(TENANT, key).status, 'adopted')
  const [led] = await q(`select subject, facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.promote' order by created_at desc limit 1`, [TENANT])
  assert.equal(Number(led.facts.warnings), seen, '원장에는 서버가 센 경고 수')
  assert.match(led.subject, new RegExp(`경고 ${seen}개를 보고`))
  // a request without ack (a script, an older screen) is checked too (change case-control-authz): warnings → 409 refresh, the stage stays
  assert.equal((await call(boss, 'POST', '/ontology/processes/status', { key, status: 'suggested' })).status, 200)
  const old = await call(boss, 'POST', '/ontology/processes/status', { key, status: 'adopted' })
  assert.deepEqual([old.status, old.body.check, old.body.warnings], [409, 'refresh', seen])
  assert.equal(graphProc(TENANT, key).status, 'suggested')
})

test('CI-14 다시 옮기기에서 빠진 일: 말로 만든 · 건 없는 · 다른 프로세스에 없는 일만 지도에서 내림 — 건이 있거나 다른 프로세스의 일은 그대로', async () => {
  const id = 'hanbit_drop'
  const key = classicKey(TENANT, id)
  const flow = (names) => ({ processDefinitionName: '서류 처리', roles: [{ name: '총무' }], events: [], gateways: [],
    activities: names.map((name, i) => ({ id: `s${i}`, name, role: '총무', type: 'userTask', agentMode: 'none' })),
    sequences: names.slice(1).map((_, i) => ({ id: `q${i}`, source: `s${i}`, target: `s${i + 1}` })) })
  await putDef(TENANT, id, flow(['접수 확인', '서류 검토', '결과 안내', '사본 보관']), '서류 처리')
  assert.equal((await applyAndWait(boss, [id])).detail.results[0].state, 'made')
  const g = G.graph(TENANT)
  // 서류 검토 has cases now (as the map's build counts them); 결과 안내 is another process's step too
  g.nodes.Task.get('서류 검토').n = 3
  G.seed(TENANT, { processes: [{ key: 'process:notice', name: '안내 발송', tasks: ['결과 안내'], status: 'adopted' }] })
  await q(`update proc_def set definition=$3 where tenant_id=$1 and id=$2`, [TENANT, id, flow(['접수 확인', '최종 안내'])])
  const j = await applyAndWait(boss, [id], { again: [id] })
  const r = j.detail.results[0]
  assert.deepEqual([r.state, r.proc, r.retired], ['reimported', key, ['사본 보관']])
  assert.deepEqual(graphProc(TENANT, key).tasks, ['접수 확인', '최종 안내'])
  assert.equal(g.nodes.Task.get('사본 보관').status, 'gone', '말로 만든 · 건 없는 · 다른 프로세스에 없는 일')
  assert.equal(g.nodes.Task.get('서류 검토').status, 'active', '건이 있는 일은 그대로')
  assert.equal(g.nodes.Task.get('결과 안내').status, 'active', '다른 프로세스의 일은 그대로')
  for (const t of ['서류 검토', '결과 안내', '사본 보관']) assert.ok(g.rels.some((x) => x.type === 'HAS_TASK' && x.from === key && x.to === t), `HAS_TASK ${t} 는 남음`)
  const map = await call(boss, 'GET', '/ontology/map')
  assert.equal(map.status, 200)
  assert.ok(!map.body.tasks.some((t) => t.key === '사본 보관') && map.body.tasks.some((t) => t.key === '서류 검토'), '지도는 내린 일을 빼고 보임')
  // a re-import that drops nothing retires nothing
  await q(`update proc_def set definition=$3 where tenant_id=$1 and id=$2`, [TENANT, id, flow(['접수 확인', '최종 안내', '결과 회신'])])
  const j2 = await applyAndWait(boss, [id], { again: [id] })
  assert.deepEqual([j2.detail.results[0].state, j2.detail.results[0].retired], ['reimported', []])
})

// ---------- (검토 2회차) 임대 · 요청 id · 단계 패널의 누가 ----------
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
async function jobRow(detail, { beat = 'now()' } = {}) {
  const [j] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, total, detail) values ($1,$2,'classic',$3,$4::jsonb || jsonb_build_object('beat', ${beat})) returning id`,
    [TENANT, boss.id, (detail.queue?.length || 0) + (detail.batch?.length || 0), JSON.stringify({ queue: [], batch: [], results: [], stuck: 0, by: boss.email, ...detail })])
  return j.id
}
const detailOf = async (id) => (await q(`select status, detail from pro_onto_jobs where id=$1`, [id]))[0]
const endJob = (id) => q(`update pro_onto_jobs set status='done', finished_at=now() where id=$1 and status='running'`, [id])

test('CI-15 맥박이 작업 행을 찾지 못하면 임대를 잃은 것 — 맥박을 멈춘다', async () => {
  const id = await jobRow({ owner: 'run-1' }, { beat: `now() - interval '1 minute'` })
  try {
    const b = beater(id, 'run-1', 30)
    await sleep(150)
    const d1 = (await detailOf(id)).detail
    assert.ok(Date.now() - Date.parse(d1.beat) < 5_000, '임자인 동안 맥박이 뛴다')
    assert.equal(b.lost, false)
    // another server took it over
    await q(`update pro_onto_jobs set detail = detail || '{"owner":"run-2"}'::jsonb where id=$1`, [id])
    await sleep(150)
    assert.equal(b.lost, true, '행을 찾지 못한 맥박 = 임대를 잃음')
    // the beat stopped: even with the old owner back it writes nothing more
    await q(`update pro_onto_jobs set detail = detail || jsonb_build_object('owner', 'run-1', 'beat', now() - interval '1 minute') where id=$1`, [id])
    const before = (await detailOf(id)).detail.beat
    await sleep(150)
    assert.equal((await detailOf(id)).detail.beat, before, '멈춘 맥박은 다시 쓰지 않는다')
    b.stop()
  } finally { await endJob(id) }
})

test('CI-16 정의를 손에 들기 전에 임자인지 본다 — 넘겨받은 뒤의 옛 실행은 다음 정의를 옮기지 않는다', async () => {
  const by = requesterOf(boss)
  const id = await jobRow({ owner: 'run-1', batch: [{ id: 'h-one', by }, { id: 'h-two', by }] })
  try {
    assert.equal(await holdItem(id, 'run-2', 'h-one'), false, '임자가 아니면 들지 못함')
    assert.equal(await holdItem(id, 'run-1', 'h-two'), false, '첫 정의가 아니면 들지 못함')
    assert.equal(await holdItem(id, 'run-1', 'h-one'), true)
    assert.ok((await detailOf(id)).detail.heldAt, '든 시각(heldAt)이 남는다')
  } finally { await endJob(id) }
  // the run itself: its first move waits; meanwhile another server takes the job over — the old run moves nothing after it
  const id2 = await jobRow({ owner: 'run-1', batch: [{ id: 'r-one', by }, { id: 'r-two', by }] })
  try {
    const moved = []
    let release, started
    const gate = new Promise((ok) => { release = ok })
    const begun = new Promise((ok) => { started = ok })
    const move = async (me, defId) => { moved.push(defId); if (defId === 'r-one') { started(); await gate } return { id: defId, state: 'missing' } }
    const run = withTenant(TENANT, () => runClassic(id2, 'run-1', { beatMs: 30, move }))
    await begun
    await q(`update pro_onto_jobs set detail = detail || '{"owner":"run-2"}'::jsonb where id=$1`, [id2])
    await sleep(150)
    release()
    await run
    assert.deepEqual(moved, ['r-one'], '다음 정의(r-two)는 옮기지 않음')
    const d = (await detailOf(id2)).detail
    assert.deepEqual([d.results.length, d.batch.map((x) => x.id)], [0, ['r-one', 'r-two']], '옛 실행의 결과는 쓰이지 않고, 손에 든 것은 새 임자에게')
  } finally { await endJob(id2) }
})

test('CI-17 맥박은 뛰는데 한 정의를 너무 오래 든 작업은 넘겨받아, 그 정의를 실패(stuck)로 두고 나머지를 이어 간다', async () => {
  await putDef(TENANT, 'hanbit_after', small('후속 접수', '후속 보고'), '후속 처리')
  const by = requesterOf(boss)
  const id = await jobRow({ owner: 'hung-server', batch: [{ id: 'hanbit_hung', by }], queue: [{ id: 'hanbit_after', by }] })
  try {
    // held a minute, beating: not taken over
    await q(`update pro_onto_jobs set detail = detail || jsonb_build_object('heldAt', now() - interval '1 minute', 'beat', now()) where id=$1`, [id])
    assert.equal((await call(member, 'GET', `/ontology/jobs/${id}`)).body.resumed, undefined, '조금 든 것은 그대로')
    // held longer than HOLD_SEC while it still beats (its move hangs): the screen's GET takes it over
    await q(`update pro_onto_jobs set detail = detail || jsonb_build_object('heldAt', now() - make_interval(secs => $2), 'beat', now()) where id=$1`, [id, HOLD_SEC + 60])
    const g = await call(member, 'GET', `/ontology/jobs/${id}`)
    assert.equal(g.body.resumed, true)
    const j = await waitJob(member, id)
    assert.equal(j.status, 'done')
    assert.deepEqual(j.detail.results.map((x) => [x.id, x.state, !!x.stuck]), [['hanbit_hung', 'failed', true], ['hanbit_after', 'made', false]])
    assert.match(j.detail.results[0].why, /분 넘게 걸려/)
    assert.equal(j.detail.takeover, 'held')
    assert.equal(j.detail.heldAt, undefined, '끝난 작업에는 든 시각이 없다')
  } finally { await endJob(id) }
})

test('CI-18 적용마다 요청 id — 앞선 요청의 같은 정의 결과(실패)는 이 요청의 것이 아니다', async () => {
  await putDef(TENANT, 'hanbit_req', small('요청 확인', '요청 회신'), '요청 처리')
  // a job of another server, holding nothing, with an earlier request's failed result for the same definition
  const id = await jobRow({ owner: 'busy-server', results: [{ id: 'hanbit_req', state: 'failed', why: '앞선 요청', req: '0a1b2c3d-0000-4000-8000-000000000000' }] })
  try {
    const r = await call(boss, 'POST', '/ontology/classic/apply', { ids: ['hanbit_req'] })
    assert.equal(r.status, 200, JSON.stringify(r.body))
    assert.match(r.body.req, /^[0-9a-f-]{36}$/)
    assert.deepEqual([r.body.job, r.body.queued], [id, true])
    const queued = (await detailOf(id)).detail.queue
    assert.deepEqual(queued.map((x) => [x.id, x.req]), [['hanbit_req', r.body.req]], '줄의 항목에 요청 id')
    assert.deepEqual(resultsFor((await detailOf(id)).detail.results, ['hanbit_req'], r.body.req), [], '앞선 요청의 실패는 이 요청의 결과가 아님')
    // the busy server went away: taken over, moved — the result carries this request's id
    await q(`update pro_onto_jobs set detail = jsonb_set(detail, '{beat}', to_jsonb(now() - interval '5 minutes')) where id=$1`, [id])
    const j = await waitJob(boss, id)
    const mine = resultsFor(j.detail.results, ['hanbit_req'], r.body.req)
    assert.deepEqual(mine.map((x) => [x.state, x.req]), [['made', r.body.req]])
    // a new job: its first request's id comes back too
    const k = await call(boss, 'POST', '/ontology/classic/apply', { ids: ['hanbit_req'] })
    assert.match(k.body.req, /^[0-9a-f-]{36}$/)
    assert.notEqual(k.body.req, r.body.req)
    const j2 = await waitJob(boss, k.body.job)
    assert.deepEqual(resultsFor(j2.detail.results, ['hanbit_req'], k.body.req).map((x) => x.state), ['linked'])
  } finally { await endJob(id) }
})

test('CI-19 단계 패널에서 담당자 컴퓨터의 CLI 를 고르면 그 프로세스의 누가도 맞춘다 · 스스로 고른 「사람」은 자동 프로세스에서도 사람', async () => {
  const key = classicKey(TENANT, DEF)
  const R = await import('../lib/ontology/run.js')
  const LN = await import('../lib/ontology/lanes.js')
  const runnerIn = async (task) => (await withTenant(TENANT, () => R.procGraph(key))).tasks.get(task)?.runner
  // 견적서 작성 came from Classic as 「AI 초안 먼저」 — that process's say for the step (its 새 프로세스 row)
  assert.equal(await runnerIn('견적서 작성'), 'draft')
  const said0 = await n(`select count(*) n from pro_corrections where tenant_id=$1 and proc_key=$2 and op='set_runner'`, [TENANT, key])
  const body = { agent: 'local:claude-code', whenOffline: 'server', serverAgent: 'onto', runner: 'agent' }
  const a = await call(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/agent`, { ...body, proc: key })
  assert.equal(a.status, 200, JSON.stringify(a.body))
  assert.deepEqual([a.body.aligned?.proc, a.body.aligned?.runner, a.body.aligned?.was], [key, 'agent', 'draft'])
  assert.equal(await runnerIn('견적서 작성'), 'agent', '그 프로세스에서도 AI 끝까지')
  const said = await q(`select args, why from pro_corrections where tenant_id=$1 and proc_key=$2 and op='set_runner' order by at desc limit 1`, [TENANT, key])
  assert.deepEqual(said[0].args, { task: '견적서 작성', runner: 'agent' })
  assert.match(said[0].why, /단계 패널에서 에이전트를 고르며/)
  // the same again: nothing to align, no second row
  const b = await call(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/agent`, { ...body, proc: key })
  assert.equal(b.body.aligned, undefined)
  assert.equal(await n(`select count(*) n from pro_corrections where tenant_id=$1 and proc_key=$2 and op='set_runner'`, [TENANT, key]), said0 + 1)
  // an explicit 「사람」 for a step of an adopted process runs as a person's step (not the adoption's draft)
  const keyOf = (t) => withTenant(TENANT, () => LN.effectiveFor(key, t))
  G.graph(TENANT).nodes.Process.get(key).status = 'adopted'
  try {
    assert.equal((await keyOf('고객 회신 메일')).effectiveMode, 'draft', '정하지 않은 사람 단계: 초안 먼저')
    const p = await call(boss, 'POST', '/ontology/edit/apply', { proc: key, words: '고객 회신 메일은 사람이', ops: [{ op: 'set_runner', args: { task: '고객 회신 메일', runner: 'person' } }] })
    assert.equal(p.status, 200, JSON.stringify(p.body))
    assert.equal((await keyOf('고객 회신 메일')).effectiveMode, 'person', '스스로 고른 사람')
    const sim = await call(boss, 'POST', `/ontology/processes/${encodeURIComponent(key)}/simulate`, { mode: 'adopted', typical: false })
    assert.equal(sim.body.steps.find((x) => x.task === '고객 회신 메일')?.kind, 'person', '시뮬레이션도 같게')
  } finally { G.graph(TENANT).nodes.Process.get(key).status = 'suggested' }
})

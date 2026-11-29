// Classic 정의 옮기기 통합 시험 — 실제 DB(로컬 Supabase: proc_def · pro_def_links · pro_onto_jobs · pro_corrections · 결정 원장) · 실제
// Express 라우트(routes/ontologyFormal.js · routes/ontology.js, 로그인만 헤더 대역), 회사 그래프는 메모리 대역(fixtures/fakeGraph.mjs —
// 로컬에는 Ontological 이 없다). 모델은 부르지 않는다. 회사 · 사람은 지어낸 것(한빛정밀 · 김도현 · 정하윤, 다른 회사 가람상사 · 이수아).
//   CI-01 두 번 적용해도 프로세스 하나 · 새 프로세스 기록 하나 · 연결 하나 · 원 정의(proc_def)는 그대로 · 미리 보기는 아무것도 쓰지 않음
//   CI-02 다른 회사의 그래프 · 연결 · 정의는 그대로, 같은 id 의 정의도 그 회사에서는 다른 프로세스
//   CI-03 적용은 관리자만(403), 미리 보기는 누구나(canApply false)
//   CI-04 옮긴 뒤 정의가 바뀌면 「정의가 바뀜」 표시만 — 지도는 그대로
//   CI-05 지도에서 지운 프로세스는 다시 옮길 수 있다(같은 키로 되살아남)
//   CI-06 회사당 작업 하나(돌고 있으면 그 줄에 더함 · 색인이 둘째 행을 막음 · 멈춘 작업은 실패로) · 한 번에 50개씩 줄에서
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
const G = await fakeGraph(mock)
const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { classicKey, RUN_MAX } = await import('../lib/ontology/classic.js')
const { QUOTE_DEF } = await import('./fixtures/classicQuote.mjs')

const DEF = 'hanbit_quote'
const users = [], closers = []
const tenants = [TENANT, OTHER]
after(async () => {
  for (const c of closers) c()
  for (const t of tenants) {
    for (const table of ['pro_def_links', 'pro_onto_jobs', 'pro_corrections', 'pro_policy_decisions', 'pro_lane_agents', 'pro_profile']) {
      if (table === 'pro_profile') await q('delete from pro_profile where user_id = any($1::uuid[])', [users.filter((u) => u.tenant === t).map((u) => u.id)]).catch(() => {})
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
async function applyAndWait(u, ids) {
  const r = await call(u, 'POST', '/ontology/classic/apply', { ids })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const until = Date.now() + 60_000
  for (;;) {
    const j = await call(u, 'GET', `/ontology/jobs/${r.body.job}`)
    if (j.body?.status && j.body.status !== 'running') return { ...j.body, started: r.body }
    if (Date.now() > until) throw new Error(`job ${r.body.job} did not end`)
    await new Promise((ok) => setTimeout(ok, 150))
  }
}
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

test('CI-06 회사당 작업 하나 · 멈춘 작업 · 한 번에 50개씩', async () => {
  // a job another server is running: a new request goes into its queue, a second running row is refused by the index
  const [held] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, detail) values ($1,$2,'classic',$3) returning id`, [TENANT, boss.id, { queue: [], beat: new Date().toISOString() }])
  const r = await call(boss, 'POST', '/ontology/classic/apply', { ids: ['def-a', 'def-b'] })
  assert.deepEqual(r.body, { job: held.id, queued: true })
  assert.deepEqual((await q(`select detail->'queue' as q from pro_onto_jobs where id=$1`, [held.id]))[0].q, ['def-a', 'def-b'])
  await assert.rejects(q(`insert into pro_onto_jobs (tenant_id, kind) values ($1,'classic')`, [TENANT]), /duplicate key|pro_onto_jobs_classic_one/)
  // it stopped saying anything 20 minutes ago: it is marked failed and a new job starts
  await q(`update pro_onto_jobs set detail = jsonb_set(detail, '{beat}', to_jsonb(now() - interval '20 minutes')) where id=$1`, [held.id])
  await putDef(TENANT, 'hanbit_small', { activities: [{ id: 'a', name: '자료 정리', role: '영업' }, { id: 'b', name: '자료 보고', role: '영업' }], sequences: [{ source: 'a', target: 'b' }], events: [], gateways: [], roles: [] }, '작은 정의')
  const ids = ['hanbit_small', ...Array.from({ length: RUN_MAX }, (_, i) => `missing-${i}`)]
  const j = await applyAndWait(boss, ids)
  assert.notEqual(j.id, held.id)
  const [old] = await q(`select status, error from pro_onto_jobs where id=$1`, [held.id])
  assert.deepEqual([old.status, /멈춘 작업/.test(old.error)], ['failed', true])
  assert.equal(j.status, 'done')
  assert.equal(j.done, RUN_MAX + 1, '50개 뒤 줄에 남은 하나까지')
  assert.equal(j.found, 1)
  assert.deepEqual(j.detail.queue, [])
  assert.equal(j.detail.results.length, RUN_MAX + 1)
  assert.equal(j.detail.results.filter((x) => x.state === 'missing').length, RUN_MAX)
  assert.ok(graphProc(TENANT, classicKey(TENANT, 'hanbit_small')))
  assert.equal(await n(`select count(*) n from pro_onto_jobs where tenant_id=$1 and kind='classic' and status='running'`, [TENANT]), 0)
})

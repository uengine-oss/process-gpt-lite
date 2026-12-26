// 고르는 칸 — 다른 테이블의 행을 가리키는 칸은 찾아서 고른다 (change process-board-case-flow D16). 실제 DB(이 시험만의 회사) · 실제 경로, 엔진은 e2e/lib/fakeCompletion.js,
// 회사 자료는 계약 I6(change process-system-of-record pack.md) 그대로의 대역 — 진짜 회사 자료와 함께는 그 change 의 시험이 본다.
//   CF-R-01 시작 양식 · 보드 · 할 일이 그 칸을 고르는 칸으로 준다(볼 수 없는 사람에게는 고를 수 없다고) · 회사 자료가 없으면 글 칸 그대로
//   CF-R-02 시작: 고른 행의 이름은 보낸 것이 아니라 테이블의 것 · 글로 적은 이름 · 없는 행 · 볼 수 없는 행은 422 이고 건이 생기지 않는다
//   CF-R-03 단계의 화면: 고르는 칸은 만든 화면 밖에(refs) · 화면으로 내도 화면 없이 내도 같은 확인 · 다음 단계가 읽는 글에 이름이
//   CF-R-04 적을 것이 모두 고르는 칸인 단계 · 회사 자료를 읽지 못할 때 고른 것을 확인 없이 받지 않는다
//   CF-R-06 사람 없이 시작하는 건(예약 · 메일): 적힌 이름은 글로 남고 건은 시작한다 · 고른 행은 확인한다 · 볼 수 없으면 이름만
//   CF-R-05 지도의 프로세스로 시작한 건은 지도의 이름으로 묻는다
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/board-case-flow-refs.integration.test.js  (needs a database of its own)
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `cfr-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_STEP_UI: 'off',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_MINER_URL: 'http://miner.example.test', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
})
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const RF = await import('../lib/stepUi/refs.js')
const UI = await import('../lib/stepUi/index.js')
const W = await import('../lib/boards/work.js')
const { startFakeCompletion } = await import('../../e2e/lib/fakeCompletion.js')
const up = await q('select 1').then(() => true, () => false)
const LIMIT = { timeout: 120_000, skip: up ? false : 'no database' }

// ---- the company's data, as the contract has it: 고객 · 장비 (invented) ----
const TABLES = { 't-customer': { label: '고객', rows: { c1: '가나정밀', c2: '다라전자' } }, 't-machine': { label: '장비', rows: { m1: '설비 3호기' } } }
const asked = []
const sor = {
  down: false,
  async refsFor(user, { kind, key, step }) {
    asked.push([kind, key, step])
    if (sor.down) throw new Error('down')
    const can = user.id !== DOYUN?.id
    const at = (table, title, main = null) => ({ table, label: TABLES[table].label, title, can, main })
    if (step === 'report') return { customer: at('t-customer', 'c-name', { kind: 'def', key: 'customer_reg', name: '고객사 등록(가상)' }) }
    if (step === 'review') return { customer: at('t-customer', 'c-name') }
    if (step === 'fix') return { machine: at('t-machine', 'm-name') }
    return {}
  },
  async assertPicked(user, table, id) {
    const name = TABLES[table].rows[id]
    if (!name || user.id === DOYUN.id) throw Object.assign(new Error('고른 것을 찾지 못했어요'), { status: 422, code: 'reference' })
    return { id, name }
  },
}
const PID = 'cfr_incident', F = (k) => `${PID}_${k}_form`
const FORMS = { report: [{ key: 'customer', text: '고객', type: 'text' }, { key: 'title', text: '무슨 일', type: 'text' }], review: [], fix: [], close: [{ key: 'note', text: '남길 말', type: 'textarea' }] }
const act = (id, name, more = {}) => ({ id, name, role: '운영', tool: `formHandler:${F(id)}`, type: 'userTask', agent: null, skills: [], process: PID, duration: 1, agentMode: 'none', inputData: [], outputData: [], properties: '{}', attachments: [], checkpoints: [], description: '', instruction: '', orchestration: null, attachedEvents: [], customProperties: [], ...more })
const ACTS = [act('report', '접수'), act('review', '원인 확인', { outputs: [{ name: '고객', key: 'customer', type: 'text' }, { name: '원인', key: 'cause', type: 'text' }] }), act('fix', '해결', { outputs: [{ name: '고친 장비', key: 'machine', type: 'text' }] }), act('close', '마감')]
const DEF = { processDefinitionId: PID, processDefinitionName: '인시던트 처리(가상)', description: '', data: [], roles: [{ name: '운영' }], skills: [], gateways: [], activities: ACTS,
  events: [{ id: 'start', name: '시작', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }],
  sequences: ['start', ...ACTS.map((a) => a.id)].map((s, i, l) => ({ id: `q${i}`, source: s, target: l[i + 1] || 'end', name: '', condition: '', properties: '{}' })) }

const people = []
async function person(name, key, role) {
  const id = crypto.randomUUID(), email = `pro-cfr-${key}-${id.slice(0, 6)}@example.test`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,false)', [id, email, name, TENANT])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  if (role) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, id])
  people.push({ id, email, name })
  return people.at(-1)
}
let GARAM, DOYUN, fc, base, server
before(async () => {
  if (!up) return
  RF.useSor(sor)
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  GARAM = await person('윤가람', 'garam', '운영'); DOYUN = await person('도윤서', 'doyun')
  await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type) values ($1,$2,$3,'',$4,false,'bpmn')`, [PID, DEF.processDefinitionName, DEF, TENANT])
  for (const [k, fields] of Object.entries(FORMS)) if (fields.length) await q('insert into form_def (uuid, id, html, proc_def_id, activity_id, tenant_id, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)', [F(k), '<section></section>', PID, k, TENANT, JSON.stringify(fields)])
  fc = await startFakeCompletion({ q }); config.completionUrl = fc.url
  const express = (await import('express')).default
  const { processRoutes } = await import('../routes/process.js'), { boardRoutes } = await import('../routes/boards.js')
  const auth = (req, res, next) => { req.user = { ...people.find((x) => x.id === req.headers['x-test-user']) }; next() }
  const app = express(); app.use(express.json())
  for (const r of [processRoutes, boardRoutes]) app.use('/api', r(auth))
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message, code: err.code }))
  server = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  base = `http://127.0.0.1:${server.address().port}/api`
})
after(async () => {
  RF.useSor(null); server?.close(); await fc?.close()
  if (up) {
    const insts = (await q('select proc_inst_id as id from bpm_proc_inst where tenant_id=$1', [TENANT])).map((r) => r.id), ids = people.map((p) => p.id)
    for (const t of ['events', 'pro_step_ui']) await q(`delete from ${t} where proc_inst_id = any($1)`, [insts]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]) or ref = any($2))', [ids, insts]).catch(() => {})
    await q('delete from pro_threads where user_id = any($1::uuid[]) or ref = any($2)', [ids, insts]).catch(() => {})
    for (const t of ['todolist', 'bpm_proc_inst', 'form_def', 'proc_def', 'pro_po_cases', 'pro_role_assignments', 'pro_team_members', 'notifications', 'pro_instance_projects']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
    await q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
})
async function call(who, method, p, body) {
  const r = await fetch(`${base}${p}`, { method, headers: { 'x-test-user': who.id, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const begin = (values, who = GARAM) => call(who, 'POST', `/processes/${PID}/start`, { values })
const count = async () => (await q('select count(*)::int as n from bpm_proc_inst where tenant_id=$1', [TENANT]))[0].n
const todo = async (inst, step) => (await q('select *, status::text as status from todolist where proc_inst_id=$1 and activity_id=$2', [inst, step]))[0]
const of = (t) => Object.values(t.output)[0]
const workOf = async (inst) => (await W.workOf(GARAM, inst)).work
const press = (work) => {
  const cs = work.screen.uiPlain.createSurface, w = work.screen.ways.find((x) => x.kind !== 'reject'), b = cs.components.find((c) => c.component === 'Button' && c.action.event.name === w.event)
  return { version: '1.0', action: { surfaceId: cs.surfaceId, name: w.event, sourceComponentId: b.id, timestamp: new Date().toISOString(), context: {} } }
}
const field = (form) => form.fields.find((f) => f.key === 'customer')

test('CF-R-01 시작 양식과 할 일이 그 칸을 고르는 칸으로 준다', LIMIT, async () => {
  for (const [p, of] of [[`/processes/${PID}`, (b) => b.startForm], [`/boards/${PID}`, (b) => b.startForm]]) {
    const f = field(of((await call(GARAM, 'GET', p)).body))
    assert.deepEqual([f.type, f.text, f.ref.table, f.ref.label, f.ref.can, f.ref.main.key], ['ref', '고객', 't-customer', '고객', true, 'customer_reg'], p)
    assert.equal(field(of((await call(DOYUN, 'GET', p)).body)).ref.can, false, p)
  }
  RF.useSor(null) // (an installation without the company's data: this branch has none)
  try { assert.equal(field((await call(GARAM, 'GET', `/processes/${PID}`)).body.startForm).type, 'text') } finally { RF.useSor(sor) }
})

test('CF-R-02 시작할 때 고른 행을 서버가 다시 읽는다', LIMIT, async () => {
  const n = await count()
  for (const [v, who, why] of [['가나정밀', GARAM, '글로 적은 이름'], [{ id: 'zz', name: '가나정밀' }, GARAM, '없는 행'], [{ name: '가나정밀' }, GARAM, 'id 없음'], [{ id: 'c1', name: '가나정밀' }, DOYUN, '볼 수 없는 사람']]) {
    const r = await begin({ customer: v, title: '멈춤' }, who)
    assert.deepEqual([r.status, r.body.code], [422, 'reference'], why)
  }
  assert.equal(await count(), n)
  const r = await begin({ customer: { id: 'c1', name: '보낸 사람이 지은 이름' }, title: '설비 멈춤' })
  assert.equal(r.status, 200, r.body?.error)
  assert.deepEqual(of(await todo(r.body.instId, 'report')).customer, { id: 'c1', name: '가나정밀' })
  // (nothing picked: nothing kept — whether it is needed is the form's to say)
  const e = await begin({ customer: null, title: '고객 모름' })
  assert.deepEqual([e.status, 'customer' in of(await todo(e.body.instId, 'report'))], [200, false])
})

test('CF-R-03 · 04 단계의 화면과 제출', LIMIT, async () => {
  const inst = (await begin({ customer: { id: 'c1', name: '가나정밀' }, title: '설비 멈춤' })).body.instId
  let w = await workOf(inst)
  assert.deepEqual([w.screen.refs.map((f) => [f.key, f.text, f.type, f.ref.table]), w.screen.fields.map((f) => f.key)], [[['customer', '고객', 'ref', 't-customer']], ['cause']])
  assert.ok(!JSON.stringify(w.screen.uiPlain).includes('customer'), '만든 화면에는 고르는 칸이 없다')
  const t = await todo(inst, 'review'), send = (body) => call(GARAM, 'POST', `/todos/${t.id}/submit`, body)
  assert.ok(JSON.stringify(w).includes('가나정밀'), '앞 단계에서 고른 것은 이름으로 보인다')
  for (const customer of ['다라전자', { id: 'zz', name: '다라전자' }]) for (const a2ui of [press(w), null]) {
    const r = await send({ values: { customer, cause: '베어링 마모' }, ...(a2ui ? { a2ui } : {}) })
    assert.deepEqual([r.status, r.body.code], [422, 'reference'], JSON.stringify(customer))
  }
  sor.down = true
  try { for (const a2ui of [press(w), null]) assert.equal((await send({ values: { customer: { id: 'c2', name: '다라전자' }, cause: '마모' }, ...(a2ui ? { a2ui } : {}) })).status, 503) } finally { sor.down = false }
  assert.equal((await todo(inst, 'review')).status, 'IN_PROGRESS')
  const ok = await send({ values: { customer: { id: 'c2', name: 'x' }, cause: '베어링 마모' }, a2ui: press(w) })
  assert.equal(ok.status, 200, ok.body?.error)
  const out = of(await todo(inst, 'review'))
  assert.deepEqual([out.customer, out.cause], [{ id: 'c2', name: '다라전자' }, '베어링 마모'])
  assert.match(out.result, /고객: 다라전자/)
  // a step whose every item is picked: the screen asks for nothing else, and no model is asked for its fields
  w = await workOf(inst)
  assert.deepEqual([w.screen.refs.map((f) => f.key), w.screen.fields], [['machine'], []])
  const f = await todo(inst, 'fix'), ctx = await UI.contextOf(f, { me: GARAM })
  assert.deepEqual([ctx.refOnly, ctx.free], [true, false])
  assert.equal((await call(GARAM, 'POST', `/todos/${f.id}/submit`, { values: { machine: { id: 'm1', name: '' } }, a2ui: press(w) })).status, 200)
  assert.deepEqual(of(await todo(inst, 'fix')).machine, { id: 'm1', name: '설비 3호기' })
})

test('CF-R-05 지도의 프로세스로 시작한 건은 지도의 이름으로 묻는다', LIMIT, async () => {
  const inst = (await begin({ customer: { id: 'c1', name: '' }, title: '지도에서 온 건' })).body.instId, t = await todo(inst, 'review')
  asked.length = 0
  await RF.refsOf(GARAM, t)
  await q('insert into pro_po_cases (tenant_id, bundle, entry_task, instances) values ($1,$2,$3,$4)', [TENANT, 'p:cfr', '접수', [inst]])
  await RF.refsOf(GARAM, t)
  assert.deepEqual(asked, [['def', PID, 'review'], ['map', 'p:cfr', 'review']])
})

test('CF-R-06 사람 없이 시작하는 건은 적힌 이름을 글로 남기고 시작한다', LIMIT, async () => {
  const M = await import('../lib/missions.js'), { routeMail } = await import('../lib/mining/service.js')
  const kept = async (inst) => of(await todo(inst, 'report')).customer
  // a schedule: a name as written · a row picked · a row that isn't there any more · the company's data down
  const run = async (customer, who = GARAM) => {
    const [s] = await q(`insert into pro_schedules (user_id, name, cron, prompt, process_id, params, notify, tenant_id) values ($1,'매주 점검','0 9 * * 1','시작',$2,$3,'always',$4) returning id`, [who.id, PID, { customer, title: '정기 점검' }, TENANT])
    try { const done = await M.runMission(s.id, 'manual'); assert.equal(done?.status, 'done', done?.summary); return await kept(done.result.instId) } finally {
      await q('delete from pro_mission_runs where schedule_id=$1', [s.id]); await q('delete from pro_schedules where id=$1', [s.id]) }
  }
  assert.equal(await run('가나정밀'), '가나정밀')
  assert.deepEqual(await run({ id: 'c1', name: '옛 이름' }), { id: 'c1', name: '가나정밀' })
  assert.equal(await run({ id: 'zz', name: '없어진 고객' }), '없어진 고객')
  assert.equal(await run({ id: 'c1', name: '적힌 이름' }, DOYUN), '적힌 이름', '볼 수 없는 사람의 예약은 행을 가리키지 않는다')
  sor.down = true
  try { assert.equal(await run({ id: 'c1', name: '가나정밀' }), '가나정밀') } finally { sor.down = false }
  // a mail a registered process takes
  const real = globalThis.fetch
  globalThis.fetch = (u, o) => (String(u).startsWith('http://miner.example.test') ? Promise.resolve(new Response(JSON.stringify({ categories: { mail: '설비 문의' } }), { status: 200 })) : real(u, o))
  try {
    await q(`insert into pro_mining_suggestions (tenant_id, pattern_key, process_id, name, summary, pattern, status, proc_def_id, decided_at) values ($1,'k','p','인시던트 처리(가상)','', $2, 'registered', $3, now())`, [TENANT, { category: '설비 문의' }, PID])
    const got = await routeMail(GARAM.id, { id: 'm1', from: '문가온 <gaon@example.test>', subject: '설비가 멈췄어요', text: '확인 부탁드려요.' }, { customer: '가나정밀', items: [] })
    assert.ok(got?.instId, '메일이 건을 시작한다')
    assert.equal(await kept(got.instId), '가나정밀')
  } finally {
    globalThis.fetch = real
    for (const t of ['pro_mining_runs', 'pro_mining_suggestions']) await q(`delete from ${t} where tenant_id=$1`, [TENANT])
  }
})

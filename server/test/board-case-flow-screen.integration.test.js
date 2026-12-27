// 단계의 화면 · 권한 · 문서 · 활동 — 실제 DB(로컬 Supabase, 이 시험만의 회사) · 실제 경로 · 두 엔진 (change process-board-case-flow, design.md D8–D15).
// 예제는 「부품 문의 답변(가상)」(scripts/replyReviewDemo.mjs), 엔진은 e2e/lib/fakeCompletion.js(조건 식을 셈한다), 회사 지도는 메모리 대역, 모델은 시험 안의 대역.
//   CF-A-01 할 일의 내용 · 활동 기록은 그 건을 볼 수 있는 사람만: 403 · 없는 할 일 404
//   CF-A-02 제출은 맡은 사람만: 할 일 경로 · 한꺼번에 처리 · Home 카드의 고르기 — 같은 거절
//   CF-A-03 엔진 쪽 부름(단계 건너뛰기)은 누구를 대신하는지 적고 낸다 · 모르는 이름은 받지 않는다
//   CF-A-04 다시 시도 · 다시 진행의 자격은 표에 하나
//   CF-S-01 (bpm) 정의의 항목이 그 key 로 화면에 · 문서는 항목이 아니다 · 고를 길과 가는 곳 · 역할로 좁힌 길은 꺼지고 까닭이 있다
//   CF-S-02 (bpm) 낸 값은 정의의 key 와 종류로, 무엇을 눌렀는지는 a2ui 로 · 식대로 다음 단계가 열린다
//   CF-S-03 (bpm) 역할로 좁힌 길: 그 역할이 아니면 403, 그 역할의 사람은 간다 · 길을 말하지 않으면 400
//   CF-S-04 (bpm) 거부: 까닭이 있어야 하고 건이 끝난다
//   CF-S-05 (map) 같은 화면 · 같은 거절 · 같은 기록
//   CF-S-06 만들어 둔 화면에는 권한이 없다: 같은 화면을 두 사람이 보면 꺼진 단추만 다르다
//   CF-D-01 문서: 초안 쓰기 → 준비됨 → 고친 사본 → 서버에 둔 파일이 제출에 간다(화면이 보낸 주소가 아니라)
//   CF-D-02 쓰는 이가 없는 꼴: 그렇게 말하고 올린 파일을 받는다 · 다른 자리의 파일은 받지 않는다 · 쓰는 이를 더하면 쓴다
//   CF-D-03 내는 파일: 서버에 둔 것 · 내가 올린 것만, 다른 주소는 400
//   CF-D-04 초안은 한 번에 하나: 쓰는 중은 모든 화면에, 둘째는 409, 끝나거나 못 쓰면 풀린다
//   CF-S-07 (bpm) 함께 내면 하나만 엔진에 간다 · 엔진이 받지 못했으면 다시 낸다 · CF-S-08 값만 내도 지금 있는 보기만
//   CF-P-01 진행 중 활동: 사실 · 모델 요약 · 30초에 한 번 · 새 활동이 없으면 묻지 않음 · 볼 수 없는 사람 403
//   CF-W-01 「누가 할 수 있어?」: 화면과 같은 이름 · 까닭 · 다음 할 일
// 사람 · 회사는 지어낸 것(가나정밀 — 윤가람: 영업 담당, 정하윤: 영업 팀장, 도윤서: 다른 팀, 한서윤: 관리자).
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/board-case-flow-screen.integration.test.js  (needs the local Supabase)
import test, { after, before, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `cfs-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_ONTO_ENGINE: 'map', PRO_STEP_UI: 'off',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_MINER_URL: '', PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
})
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const X = await import('../scripts/replyReviewDemo.mjs')
const W = await import('../lib/boards/work.js')
const E = await import('../lib/engine.js')
const A = await import('../lib/boards/activity.js')
const D = await import('../lib/boards/deliverable.js')
const PM = await import('../lib/boards/permits.js')
const { whoText } = await import('../lib/boards/whoCan.js')
const { startFakeCompletion } = await import('../../e2e/lib/fakeCompletion.js')
G.seed(TENANT, X.MAP)
const up = await q('select 1').then(() => true, () => false)
const LIMIT = { timeout: 120_000, skip: up ? false : 'no database' }

const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => (String(url).startsWith(config.llm.baseUrl) ? Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] }) : real(url, init))

const made = []
async function person(name, key, { isAdmin = false, role = null } = {}) {
  const id = crypto.randomUUID(), email = `pro-cfs-${key}-${id.slice(0, 6)}@example.test`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, name, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  if (role) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, id])
  made.push(id)
  return { id, email, name }
}
let GARAM, HAYUN, DOYUN, SEO, PEOPLE, fc, base, server
before(async () => {
  if (!up) return
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  GARAM = await person('윤가람', 'garam', { role: X.ROLES.sales })
  HAYUN = await person('정하윤', 'hayun', { role: X.ROLES.lead })
  DOYUN = await person('도윤서', 'doyun')
  SEO = await person('한서윤', 'seo', { isAdmin: true })
  PEOPLE = { sales: GARAM.id, lead: HAYUN.id }
  await X.seedReplyDefinition(q, TENANT)
  fc = await startFakeCompletion({ q })
  config.completionUrl = fc.url
  const express = (await import('express')).default
  const { processRoutes } = await import('../routes/process.js')
  const { boardRoutes } = await import('../routes/boards.js')
  const { ontologyRoutes } = await import('../routes/ontology.js')
  const auth = (req, res, next) => {
    const me = [GARAM, HAYUN, DOYUN, SEO].find((x) => x.id === req.headers['x-test-user'])
    if (!me) return res.status(401).json({ error: 'unauthorized' })
    req.user = { ...me }; next()
  }
  const app = express()
  app.use(express.json())
  for (const r of [processRoutes, boardRoutes, ontologyRoutes]) app.use('/api', r(auth))
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message, code: err.code }))
  server = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  base = `http://127.0.0.1:${server.address().port}/api`
})
after(async () => {
  globalThis.fetch = real
  server?.close()
  await fc?.close()
  if (up) {
    const insts = (await q('select proc_inst_id as id from bpm_proc_inst where tenant_id=$1', [TENANT])).map((r) => r.id)
    const cases = (await q('select id::text as id from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])).map((r) => r.id)
    for (const c of cases) for (const t of ['pro_case_steps', 'pro_case_runs']) await q(`delete from ${t} where case_id::text=$1`, [c]).catch(() => {})
    await q('delete from events where proc_inst_id = any($1)', [insts]).catch(() => {})
    await q('delete from pro_step_ui where proc_inst_id = any($1)', [insts]).catch(() => {})
    await q('delete from todolist where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from bpm_proc_inst where tenant_id=$1', [TENANT]).catch(() => {})
    await X.removeReply(q, TENANT).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [made]).catch(() => {})
    await q('delete from pro_threads where user_id = any($1::uuid[])', [made]).catch(() => {})
    for (const t of ['pro_po_cases', 'pro_role_assignments', 'pro_team_members', 'pro_case_lanes', 'pro_run_settings', 'notifications', 'handover_events', 'pro_policy_decisions', 'pro_onto_answers']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await q('delete from pro_profile where user_id = any($1::uuid[])', [made]).catch(() => {})
    await q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
})

async function call(who, method, p, body) {
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': who.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const seed = (o = {}) => X.seedReplyCase(q, TENANT, { people: PEOPLE, ...o })
const row = async (id) => (await q('select *, status::text as status from todolist where id=$1', [id]))[0]
const workOf = async (who, inst) => (await W.workOf(who, inst)).work
const code = async (p, c) => { try { await p } catch (e) { assert.equal(e.code, c, e.message); return e } assert.fail(`expected ${c}`) }
const way = (work, label) => work.screen.ways.find((w) => w.label === label) || assert.fail(`${label} 없음: ${work.screen.ways.map((w) => w.label)}`)
// press a button of the server's own screen, as the page does
const press = (work, label, { reason = '' } = {}) => {
  const cs = work.screen.uiPlain.createSurface, w = way(work, label), b = cs.components.find((c) => c.component === 'Button' && c.action.event.name === w.event)
  return { a2ui: { version: '1.0', action: { surfaceId: cs.surfaceId, name: w.event, sourceComponentId: b.id, timestamp: new Date().toISOString(), context: {} } }, ...(reason ? { decision: { reason } } : {}) }
}
// the step with a choice and nothing to say why — what a Home card's buttons and a batch hand in (a decision that asks why has neither)
async function choiceOnly(fn) {
  const [f] = await q('select fields_json from form_def where id=$1 and tenant_id=$2', [X.FORM.review, TENANT])
  const set = (fields) => q('update form_def set fields_json=$1 where id=$2 and tenant_id=$3', [JSON.stringify(fields), X.FORM.review, TENANT])
  await set(f.fields_json.slice(0, 1))
  try { return await fn() } finally { await set(f.fields_json) }
}
const VALUES = { reply_date: '2027-01-08', amount: '1200', delivery: ['택배'] }

test('CF-A-01 할 일의 내용과 활동 기록은 그 건을 볼 수 있는 사람만 읽는다', LIMIT, async () => {
  const c = await seed()
  for (const p of [`/todos/${c.todoId}`, `/todos/${c.todoId}/events`, `/work/todos/${c.todoId}/activity`]) {
    assert.equal((await call(GARAM, 'GET', p)).status, 200, p)
    assert.equal((await call(SEO, 'GET', p)).status, 200, `${p} 관리자`)
    const no = await call(DOYUN, 'GET', p)
    assert.deepEqual([no.status, Object.keys(no.body).includes('todo')], [403, false], p)
    assert.equal((await call(GARAM, 'GET', p.replace(c.todoId, crypto.randomUUID()))).status, 404, p)
    assert.equal((await call(GARAM, 'GET', p.replace(c.todoId, 'nope'))).status, 404, p)
  }
  assert.equal((await call(DOYUN, 'POST', `/todos/${c.todoId}/open`)).status, 403)
})

test('CF-A-02 제출은 맡은 사람만 — 어느 길로 내든 같다', LIMIT, () => choiceOnly(async () => {
  const c = await seed()
  // the step's own person is 윤가람: a teammate in the case, an administrator and an outsider
  await q('update bpm_proc_inst set participants = participants || $2::text[] where proc_inst_id=$1', [c.inst, [HAYUN.id]])
  const values = { decision: 'go' }
  for (const who of [HAYUN, SEO, DOYUN]) {
    const r = await call(who, 'POST', `/todos/${c.todoId}/submit`, { values })
    assert.equal(r.status, 403, who.name)
    await code(E.submitTodo({ me: who, todoId: c.todoId, values }), 'not_yours')
    const b = await call(who, 'POST', `/boards/${X.PID}/batch`, { activity: 'a_review', choice: 'go', todos: [c.todoId] })
    assert.deepEqual([b.status, b.body.results[0].ok, b.body.results[0].code], [200, false, 'not_yours'], who.name)
  }
  // a Home card kept after the step went to someone else
  const N = await import('../lib/notify.js')
  const [n] = await q(`insert into notifications (id, user_id, tenant_id, title, type, url, is_checked) values (gen_random_uuid(),$1,$2,'답변서 검토','workitem_bpm',$3,false) returning id::text as id`, [HAYUN.email, TENANT, `/todolist/${c.todoId}`])
  const card = await N.act(HAYUN, n.id, { choice: 'go' })
  assert.deepEqual([card.done, card.code], [false, 'not_yours'])
  assert.equal((await row(c.todoId)).status, 'IN_PROGRESS')
  assert.equal(fc.calls.filter((x) => x.task_id === c.todoId).length, 0)
  // and its own person, by the same card
  const [mine] = await q(`insert into notifications (id, user_id, tenant_id, title, type, url, is_checked) values (gen_random_uuid(),$1,$2,'답변서 검토','workitem_bpm',$3,false) returning id::text as id`, [GARAM.email, TENANT, `/todolist/${c.todoId}`])
  assert.equal((await N.act(GARAM, mine.id, { choice: 'go' })).submitted, true)
  assert.equal((await row(c.todoId)).status, 'DONE')
  // a step already over
  await code(E.submitTodo({ me: GARAM, todoId: c.todoId, values }), 'closed')
}))

test('CF-A-03 규칙이 단계를 건너뛸 때는 누구를 대신하는지 적고 낸다', LIMIT, async () => {
  const c = await seed()
  const S = await import('../lib/ontology/steprule.js')
  await S.skipStep({ c: { id: crypto.randomUUID() }, todoId: c.todoId, stepId: null, reason: '이미 답한 문의예요', by: 'rule', me: SEO })
  assert.equal((await row(c.todoId)).status, 'DONE')
  const d = await seed()
  await assert.rejects(E.submitTodo({ me: SEO, todoId: d.todoId, values: {}, behalf: { by: 'anyone', person: SEO.id } }), /behalf/)
  await assert.rejects(E.submitTodo({ me: SEO, todoId: d.todoId, values: {}, behalf: { by: 'step-rule' } }), /behalf/)
  // (what a page sends is never read as acting for someone)
  assert.equal((await call(SEO, 'POST', `/todos/${d.todoId}/submit`, { values: { decision: 'go' }, behalf: { by: 'step-rule', person: SEO.id } })).status, 403)
})

test('CF-A-04 다시 시도는 이 건을 볼 수 있는 사람, 다시 진행은 참여한 사람과 관리자 — 규칙은 표 하나', () => {
  assert.deepEqual([PM.allowed('retry', {}), PM.allowed('resend', {}), PM.allowed('resend', { party: true }), PM.allowed('resend', { admin: true })], [true, false, true, true])
})

test('CF-S-01 (bpm) 정의의 항목 · 길 · 역할이 그대로 화면이 된다', LIMIT, async () => {
  const c = await seed({ holders: [PEOPLE.sales, PEOPLE.lead] })
  const w = await workOf(GARAM, c.inst)
  assert.equal(w.state, 'mine')
  assert.deepEqual(w.screen.fields.map((f) => [f.key, f.type]), [['reply_date', 'date'], ['amount', 'number'], ['delivery', 'select']])
  assert.deepEqual([w.doc.key, w.doc.format, w.doc.state, w.doc.writes], ['reply_doc', 'docx', 'none', true])
  assert.deepEqual(w.screen.ways.map((x) => [x.label, x.kind, x.toName, !!x.needsReason]), [['답변 보내기', 'go', X.SEND, false], ['특별 조건으로 넘기기', 'go', X.SPECIAL, false], ['거부', 'reject', null, true]])
  const special = way(w, '특별 조건으로 넘기기')
  assert.deepEqual(w.screen.locked.map((l) => [l.action, l.componentId.length > 0]), [[`way:${special.event}`, true]])
  assert.match(w.screen.locked[0].why, /영업 팀장/)
  assert.deepEqual([w.may.decide.ok, w.may[`way:${special.event}`].ok, w.may[`way:${special.event}`].who.map((x) => x.name)], [true, false, ['정하윤']])
  assert.match(w.may[`way:${special.event}`].next, /정하윤/)
  // the one who holds that role: nothing is locked
  assert.deepEqual((await workOf(HAYUN, c.inst)).screen.locked, [])
  // an administrator looks: every button is off, and says whose step it is
  const s = await workOf(SEO, c.inst)
  assert.deepEqual([s.state, s.screen.locked.length, s.may.decide.who.map((x) => x.name).sort()], ['view', 3, ['윤가람', '정하윤']])
})

test('CF-S-09 (bpm) 앞 단계가 같은 이름의 값을 남긴 건 — 양식을 적지 않은 식의 길은 엔진이 정한다고 말한다', LIMIT, async () => {
  const [d] = await q('select definition from proc_def where id=$1 and tenant_id=$2', [X.PID, TENANT])
  const def = JSON.parse(JSON.stringify(d.definition))
  for (const s of def.sequences) { const p = JSON.parse(s.properties || '{}'); if (p.conditionFunction) { p.conditionFunction = p.conditionFunction.replace(/^[^:]+:\s*/, ''); s.properties = JSON.stringify(p) } }
  await q('update proc_def set definition=$3 where id=$1 and tenant_id=$2', [X.PID, TENANT, def])
  try {
    const c = await seed()
    const before = (await workOf(GARAM, c.inst)).screen
    assert.deepEqual([before.waysSure, before.ways[0].toName], [true, X.SEND])
    await q(`update todolist set output = jsonb_set(output::jsonb, array[$2, 'decision'], '"special"') where proc_inst_id=$1 and activity_id='a_intake'`, [c.inst, X.FORM.intake])
    const w = await workOf(GARAM, c.inst)
    assert.deepEqual([w.screen.waysSure, w.screen.ways.some((x) => 'to' in x || 'toName' in x), w.screen.ways.length], [false, false, 3])
    assert.deepEqual(w.screen.waysAfter.map((x) => x.to), [X.SEND, X.SPECIAL, null])
    // a rejection still asks why
    await code(E.submitTodo({ me: GARAM, todoId: c.todoId, values: { ...VALUES, decision: 'reject' } }), 'reason')
  } finally { await q('update proc_def set definition=$3 where id=$1 and tenant_id=$2', [X.PID, TENANT, d.definition]) }
})

test('CF-S-02 (bpm) 정의의 key 와 종류로 남고, 누른 단추가 함께 남고, 식대로 간다', LIMIT, async () => {
  const c = await seed()
  const w = await workOf(GARAM, c.inst)
  // (a value outside the definition's items is not taken; a text where a number belongs is refused)
  assert.equal((await call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: { ...VALUES, amount: '많이' }, ...press(w, '답변 보내기') })).status, 400)
  const r = await call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: { ...VALUES, injected: 'x' }, ...press(w, '답변 보내기') })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const v = (await row(c.todoId)).output[X.FORM.review]
  assert.deepEqual([v.reply_date, v.amount, v.delivery, v.decision, 'injected' in v, 'extra' in v], ['2027-01-08', 1200, '택배', 'go', false, false])
  assert.match(v.result, /제안 금액\(만 원\): 1200/)
  assert.deepEqual([v.a2ui.button, v.a2ui.way], ['답변 보내기', { kind: 'go', toId: 'a_send', toName: X.SEND }])
  assert.ok(Date.parse(v.a2ui.at))
  const [next] = await q(`select activity_id, user_id from todolist where proc_inst_id=$1 and status='IN_PROGRESS'`, [c.inst])
  assert.deepEqual([next.activity_id, next.user_id], ['a_send', GARAM.id])
})

test('CF-S-03 (bpm) 역할로 좁힌 길은 그 역할의 사람만 고른다', LIMIT, async () => {
  const c = await seed({ holders: [PEOPLE.sales, PEOPLE.lead] })
  const w = await workOf(GARAM, c.inst)
  const no = await call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: VALUES, ...press(w, '특별 조건으로 넘기기') })
  assert.deepEqual([no.status, no.body.code || 'not_allowed'], [403, 'not_allowed'])
  // the same choice as a plain value, and through the batch
  await code(E.submitTodo({ me: GARAM, todoId: c.todoId, values: { decision: 'special' } }), 'not_allowed')
  const b = await choiceOnly(() => call(GARAM, 'POST', `/boards/${X.PID}/batch`, { activity: 'a_review', choice: 'special', todos: [c.todoId] }))
  assert.deepEqual([b.body.results[0].ok, /영업 팀장/.test(b.body.results[0].error)], [false, true])
  await code(E.submitTodo({ me: GARAM, todoId: c.todoId, values: {} }), 'decision')
  assert.equal((await row(c.todoId)).status, 'IN_PROGRESS')
  const ok = await call(HAYUN, 'POST', `/todos/${c.todoId}/submit`, { values: VALUES, ...press(await workOf(HAYUN, c.inst), '특별 조건으로 넘기기') })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.deepEqual((await q(`select activity_id from todolist where proc_inst_id=$1 and status='IN_PROGRESS'`, [c.inst])).map((x) => x.activity_id), ['a_special'])
})

test('CF-S-04 (bpm) 거부는 까닭을 적어야 하고 건이 끝난다', LIMIT, async () => {
  const c = await seed()
  const w = await workOf(GARAM, c.inst)
  const no = await call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: {}, ...press(w, '거부') })
  assert.equal(no.status, 400)
  const ok = await call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: {}, ...press(w, '거부', { reason: '우리가 만들지 않는 규격이에요' }) })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  const v = (await row(c.todoId)).output[X.FORM.review]
  assert.deepEqual([v.decision, v.decision_reason, v.a2ui.way], ['reject', '우리가 만들지 않는 규격이에요', { kind: 'reject', toId: 'end', toName: null, reason: '우리가 만들지 않는 규격이에요' }])
  assert.equal((await q('select status::text as s from bpm_proc_inst where proc_inst_id=$1', [c.inst]))[0].s, 'COMPLETED')
})

// a case the map runs itself, at 답변서 검토
async function mapCase() {
  const r = await call(GARAM, 'POST', '/ontology/cases', { proc: X.MAP_KEY, entry: X.INTAKE, body: '6204 베어링 300개의 단가', typed: true })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const [c] = await q('select instances from pro_po_cases where id=$1', [r.body.caseId])
  // (what was typed at the start is 문의 접수's own output: the case is at 답변서 검토 — change start-fills-first-step)
  const inst = c.instances[0]
  return { inst, todoId: (await workOf(GARAM, inst)).todoId }
}
test('CF-S-05 (map) 지도에서 바로 도는 건도 같은 화면 · 같은 거절 · 같은 기록', LIMIT, async () => {
  const c = await mapCase()
  await q(`update todolist set user_id = $2 where id=$1`, [c.todoId, `${GARAM.id},${HAYUN.id}`])
  await q('update bpm_proc_inst set participants = array[$2, $3] where proc_inst_id=$1', [c.inst, GARAM.id, HAYUN.id])
  const w = await workOf(GARAM, c.inst)
  assert.deepEqual([w.state, w.step.name], ['mine', X.STEP])
  assert.deepEqual(w.screen.fields.map((f) => [f.key, f.type]), [['reply_date', 'date'], ['amount', 'number'], ['delivery', 'select']])
  assert.deepEqual([w.doc.key, w.doc.format], ['reply_doc', 'docx'])
  const special = w.screen.ways.find((x) => x.toName === X.SPECIAL)
  assert.deepEqual([special.roles, w.screen.locked.map((l) => l.action)], [[X.ROLES.lead], [`way:${special.event}`]])
  const no = await call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: VALUES, ...press(w, special.label) })
  assert.equal(no.status, 403, JSON.stringify(no.body))
  await code(E.submitTodo({ me: GARAM, todoId: c.todoId, values: {}, decision: { to: X.SPECIAL } }), 'not_allowed')
  const ok = await call(HAYUN, 'POST', `/todos/${c.todoId}/submit`, { values: VALUES, ...press(await workOf(HAYUN, c.inst), special.label) })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  const t = await row(c.todoId), v = Object.values(t.output)[0]
  const { actId } = await import('../lib/ontology/run.js')
  assert.deepEqual([v.reply_date, v.amount, v.delivery, v.a2ui.way], ['2027-01-08', 1200, '택배', { kind: 'go', toId: actId(X.SPECIAL), toName: X.SPECIAL }])
  assert.deepEqual((await q(`select activity_name from todolist where proc_inst_id=$1 and status::text not in ('DONE','SUBMITTED','CANCELLED')`, [c.inst])).map((x) => x.activity_name), [X.SPECIAL])
})

test('CF-S-06 만들어 둔 화면에는 권한이 없다 — 볼 때 셈한다', LIMIT, async () => {
  const c = await seed({ holders: [PEOPLE.sales, PEOPLE.lead] })
  const U = await import('../lib/stepUi/index.js')
  process.env.PRO_STEP_UI = 'on'
  try {
    const plainBody = (await import('../lib/stepUi/plain.js')).plainSurface
    const made = await U.ensure(c.todoId, { odds: async () => ({ A: 1, B: 0 }), chatFn: async ({ messages }) => {
      const input = JSON.parse(messages.at(-1).content)
      assert.deepEqual(input.fields.map((f) => f.key), ['reply_date', 'amount', 'delivery'])
      assert.equal(input.file.format, 'docx')
      assert.equal(JSON.stringify(input).includes('영업 팀장'), false, '권한은 모델에 보내지 않는다')
      return { content: JSON.stringify(plainBody({ surfaceId: 'x', fields: input.fields, ways: input.ways })), model: 'fake' }
    } })
    const [ui] = await q('select status, surface::text as s, errors from pro_step_ui where todo_id=$1', [c.todoId])
    assert.equal(made, 'ready', JSON.stringify(ui?.errors))
    assert.doesNotMatch(ui.s, /영업 팀장|locked|roles/)
    const [a, b] = [await workOf(GARAM, c.inst), await workOf(HAYUN, c.inst)]
    assert.deepEqual(a.screen.ui, b.screen.ui)
    // (its one narrowed button on both screens — the plain one and the made one)
    assert.deepEqual([a.screen.locked.length, new Set(a.screen.locked.map((l) => l.surfaceId)).size, b.screen.locked.length], [2, 2, 0])
  } finally { process.env.PRO_STEP_UI = 'off' }
})

const FILE = (user, name) => `${config.supabaseUrl}/storage/v1/object/public/files/${TENANT}/pgpt-pro/${user.id}/${name}`
test('CF-D-01 문서: 초안을 쓰고, 고친 사본을 두고, 서버에 둔 파일이 제출에 간다', LIMIT, async () => {
  const c = await seed()
  const asked = []
  const publishBuffer = async (owner, name, buf) => { assert.equal(owner, GARAM.id); assert.ok(buf.length > 1000); return { url: FILE(GARAM, `draft-${asked.length}.docx`), name } }
  const llm = { chatJson: async (sys, body) => { asked.push(['write', JSON.parse(body)]); return { title: '베어링 단가 답변', summary: '단가와 납기를 답했어요.', text: '# 답변\n\n단가는 개당 4,000원이에요.' } } }
  const r = await W.writeDocument(GARAM, c.todoId, {}, { llm, office: { publishBuffer } })
  assert.match(r.file.name, /\.docx$/)
  assert.ok(JSON.stringify(asked).includes('6204 베어링'), '앞 단계의 내용을 보고 쓴다')
  let w = await workOf(GARAM, c.inst)
  assert.deepEqual([w.doc.state, w.doc.show, w.doc.file.url], ['ready', 'editor', r.file.url])
  const kept = r.file.url.replace('draft-', 'edited-')
  // (while Lite writes it: the person's copy waits — neither writes over the other)
  await q(`update todolist set lease_until = now() + interval '1 minute' where id::text=$1`, [c.todoId])
  await code(W.keepDocument(GARAM, c.todoId, { url: kept }), 'drafting')
  await q('update todolist set lease_until = null where id::text=$1', [c.todoId])
  // (the engine's agent is to write it again)
  await q(`update todolist set agent_orch='deepagents', agent_mode='DRAFT', draft_status='FB_REQUESTED' where id::text=$1`, [c.todoId])
  await code(W.keepDocument(GARAM, c.todoId, { url: kept }), 'drafting')
  await q(`update todolist set agent_orch=null, agent_mode=null, draft_status=null where id::text=$1`, [c.todoId])
  await W.keepDocument(GARAM, c.todoId, { url: kept })
  await code(W.keepDocument(GARAM, c.todoId, { url: 'https://files.example.test/elsewhere.docx' }), 'not_a_copy')
  await code(W.keepDocument(HAYUN, c.todoId, { url: kept }).catch((e) => { throw Object.assign(e, { code: e.status === 403 ? 'no' : e.code }) }), 'no')
  w = await workOf(GARAM, c.inst)
  assert.equal(w.doc.file.url, kept)
  const ok = await call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: { ...VALUES, reply_doc: { url: 'https://files.example.test/other.docx', name: 'x.docx' } }, ...press(w, '답변 보내기') })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal((await row(c.todoId)).output[X.FORM.review].reply_doc.url, kept)
})

test('CF-D-02 쓰는 이가 없는 꼴은 올린 파일을 받는다 · 쓰는 이를 더하면 쓴다', LIMIT, async () => {
  const def = structuredClone(X.DEFINITION)
  def.activities.find((a) => a.id === 'a_review').outputs = [{ name: '소개 영상', format: 'webm', key: 'clip' }]
  await q('update proc_def set definition=$1 where id=$2 and tenant_id=$3', [def, X.PID, TENANT])
  try {
    const c = await seed()
    const w = await workOf(GARAM, c.inst)
    assert.deepEqual([w.doc.format, w.doc.state, w.doc.writes, w.screen.fields.map((f) => f.key)], ['webm', 'none', false, []])
    const no = await code(W.writeDocument(GARAM, c.todoId), 'format')
    assert.equal(no.message, '이 형식은 에이전트가 초안을 쓰지 않아요 — 파일을 올려 주세요.')
    await code(W.keepDocument(GARAM, c.todoId, { uploaded: true, url: FILE(HAYUN, 'a.webm'), name: 'a.webm' }), 'not_uploaded')
    await W.keepDocument(GARAM, c.todoId, { uploaded: true, url: FILE(GARAM, 'a.webm'), name: '소개.webm' })
    assert.deepEqual((await workOf(GARAM, c.inst)).doc, { ...w.doc, state: 'ready', show: 'video', file: { url: FILE(GARAM, 'a.webm'), name: '소개.webm' } })
    const e = await seed()
    let got = null
    D.registerWriter('webm', async (x) => { got = x; return { url: FILE(GARAM, 'made.webm'), name: 'made.webm' } })
    await W.writeDocument(GARAM, e.todoId)
    assert.deepEqual([got.todo.id, got.ask, got.step.name], [e.todoId, '', X.STEP])
    assert.equal((await workOf(GARAM, e.inst)).doc.file.name, 'made.webm')
  } finally { await q('update proc_def set definition=$1 where id=$2 and tenant_id=$3', [X.DEFINITION, X.PID, TENANT]) }
})

test('CF-D-03 내는 파일은 서버에 둔 것이거나 내가 올린 것이다 — 다른 주소는 받지 않는다', LIMIT, async () => {
  const c = await seed()
  const send = (reply_doc) => call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: { decision: 'go', reply_doc } })
  for (const f of [{ url: 'https://files.example.test/other.docx', name: 'x.docx' }, { url: FILE(HAYUN, 'a.docx'), name: 'a.docx' }, { url: FILE(GARAM, `../${HAYUN.id}/a.docx`), name: 'a.docx' }, 'https://files.example.test/other.docx', { url: 'javascript:alert(1)' }]) {
    const r = await send(f)
    assert.deepEqual([r.status, r.body.code ?? 'not_uploaded'], [400, 'not_uploaded'], JSON.stringify(f))
  }
  assert.equal((await row(c.todoId)).status, 'IN_PROGRESS')
  const ok = await send({ url: FILE(GARAM, 'mine.docx'), name: '답변.docx', path: 'https://files.example.test/other.docx' })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.deepEqual((await row(c.todoId)).output[X.FORM.review].reply_doc, { url: FILE(GARAM, 'mine.docx'), name: '답변.docx' })
})

test('CF-D-04 초안은 한 번에 하나만 쓴다 — 쓰는 동안은 어느 화면에서나 쓰는 중이고, 못 쓰면 풀린다', LIMIT, async () => {
  const c = await seed()
  let go, times = 0
  const wait = new Promise((ok) => { go = ok })
  const llm = { chatJson: async () => { times++; await wait; return { title: '답변', summary: '답했어요.', text: '# 답변\n\n단가는 개당 4,000원이에요.' } } }
  const deps = { llm, office: { publishBuffer: async (o, name) => ({ url: FILE(GARAM, 'one.docx'), name }) } }
  const first = W.writeDocument(GARAM, c.todoId, {}, deps)
  while (!times) await new Promise((ok) => setTimeout(ok, 20))
  const w = await workOf(GARAM, c.inst)
  assert.deepEqual([w.doc.state, w.drafting], ['drafting', true])
  assert.equal((await workOf(SEO, c.inst)).doc.state, 'drafting')
  assert.equal((await call(GARAM, 'GET', `/todos/${c.todoId}`)).body.doc.state, 'drafting', '채팅의 할 일 카드도')
  await code(W.writeDocument(GARAM, c.todoId, {}, deps), 'drafting')
  await code(E.submitTodo({ me: GARAM, todoId: c.todoId, values: { decision: 'go' } }), 'drafting')
  go()
  await first
  assert.equal(times, 1)
  assert.deepEqual([(await workOf(GARAM, c.inst)).doc.state, (await row(c.todoId)).lease_until], ['ready', null])
  await code(W.writeDocument(GARAM, c.todoId, { ask: '짧게' }, { ...deps, llm: { chatJson: async () => { throw new Error('away') } } }), 'model')
  assert.equal((await workOf(GARAM, c.inst)).doc.state, 'ready')
  assert.equal((await row(c.todoId)).lease_until, null)
  // the step's own agent writing it, or asked to write it again: the same
  const asked = times
  for (const st of ['STARTED', 'FB_REQUESTED', null]) {
    const a = await seed({ agent: { orch: 'reply-agent', mode: 'DRAFT' }, draftStatus: st })
    if (!st) await q('update todolist set draft=null, draft_status=null where id=$1', [a.todoId]) // not picked up yet
    await code(W.writeDocument(GARAM, a.todoId, {}, deps), 'drafting')
    await code(E.submitTodo({ me: GARAM, todoId: a.todoId, values: { decision: 'go' } }), 'drafting')
    assert.equal((await row(a.todoId)).status, 'IN_PROGRESS')
  }
  assert.equal(times, asked, '모델을 부르지 않는다')
})

test('CF-S-07 (bpm) 두 화면에서 함께 내면 하나만 엔진에 간다 — 엔진이 받지 못했으면 다시 낼 수 있다', LIMIT, async () => {
  const c = await seed()
  const w = await workOf(GARAM, c.inst)
  const url = config.completionUrl
  config.completionUrl = 'http://127.0.0.1:9'
  await assert.rejects(E.submitTodo({ me: GARAM, todoId: c.todoId, values: { decision: 'go' } }))
  config.completionUrl = url
  assert.equal((await row(c.todoId)).status, 'IN_PROGRESS')
  const both = await Promise.all([['답변 보내기', ''], ['거부', '만들지 않는 규격이에요']].map(([b, reason]) => call(GARAM, 'POST', `/todos/${c.todoId}/submit`, { values: VALUES, ...press(w, b, { reason }) })))
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both))
  assert.equal(fc.calls.filter((x) => x.task_id === c.todoId).length, 1)
  assert.equal((await row(c.todoId)).output[X.FORM.review].decision, both[0].status === 200 ? 'go' : 'reject')
  assert.equal((await q('select count(*)::int as n from todolist where proc_inst_id=$1', [c.inst]))[0].n, both[0].status === 200 ? 3 : 2)
})

test('CF-S-08 (bpm) 값만 내도 지금 있는 보기만 받는다', LIMIT, async () => {
  const c = await seed()
  const no = () => code(E.submitTodo({ me: GARAM, todoId: c.todoId, values: { decision: 'approve_all' } }), 'no_way')
  assert.equal((await no()).status, 409)
  await choiceOnly(no)
  assert.equal((await row(c.todoId)).status, 'IN_PROGRESS')
})

test('CF-P-01 진행 중 활동: 사실이 먼저, 모델 요약은 보고 있을 때 30초에 한 번', LIMIT, async () => {
  A.forget()
  const c = await seed({ agent: { orch: 'reply-agent', mode: 'DRAFT' }, draftStatus: 'STARTED', startedMinutesAgo: 3 })
  const note = async (type, data) => q(`insert into events (id, job_id, todo_id, proc_inst_id, crew_type, event_type, data, timestamp) values (gen_random_uuid(),$1,$2,$3,'action',$4,$5,clock_timestamp())`, [crypto.randomUUID(), c.todoId, c.inst, type, data])
  await note('task_started', { goal: '답변서 초안' })
  await note('tool_usage_started', { tool_name: 'exec', args: { command: 'python make.py', note: '지난 단가표를 읽고 있어요' } })
  let asked = 0
  const ok = { chatJson: async (sys, body) => { asked++; assert.match(body, /답변서 검토/); return { now: '지난 단가표와 문의를 맞춰 보고 있어요.', done: ['문의를 읽었어요.'] } } }
  let clock = 1_000_000
  const deps = (llm) => ({ llm, wait: true, now: () => clock })
  const bad = { chatJson: async () => { asked++; throw new Error('away') } }
  // the model does not answer: the facts
  let v = await A.activityOf(GARAM, c.todoId, deps(bad))
  assert.deepEqual([v.state, v.summary.by, v.summary.now, v.counts.tools, v.counts.commands, asked], ['running', 'facts', '지난 단가표를 읽고 있어요', 1, 1, 1])
  assert.ok(Date.now() - v.since < 60_000)
  clock += 1000
  await A.activityOf(GARAM, c.todoId, deps(ok))
  assert.equal(asked, 1, '30초 안에는 다시 묻지 않는다')
  clock += A.EVERY_MS
  v = await A.activityOf(GARAM, c.todoId, deps(ok))
  assert.deepEqual([asked, v.summary], [2, { now: '지난 단가표와 문의를 맞춰 보고 있어요.', done: ['문의를 읽었어요.'], by: 'model' }])
  clock += A.EVERY_MS
  await A.activityOf(SEO, c.todoId, deps(ok))
  assert.equal(asked, 2, '새 활동이 없으면 묻지 않는다')
  await code(A.activityOf(DOYUN, c.todoId, deps(ok)), 'forbidden')
  await q(`update todolist set draft_status='FAILED' where id=$1`, [c.todoId])
  v = await A.activityOf(GARAM, c.todoId, deps(bad))
  assert.deepEqual([v.state, v.summary.now], ['failed', '에이전트가 멈췄어요.'])
  // nothing yet from an agent that has not begun
  const d = await seed({ agent: { orch: 'reply-agent', mode: 'DRAFT' }, startedMinutesAgo: 3 })
  v = await A.activityOf(GARAM, d.todoId, deps(ok))
  assert.deepEqual([v.state, v.summary.now, v.counts], ['queued', '에이전트를 기다리는 중이에요.', { tools: 0, commands: 0, notes: 0 }])
  assert.ok(Date.now() - v.since > 2 * 60_000, '언제부터인지 안다')
})

test('CF-W-01 「누가 할 수 있어?」 — 화면의 도움말과 같은 답', LIMIT, async () => {
  const c = await seed({ holders: [PEOPLE.sales, PEOPLE.lead] })
  const w = await workOf(GARAM, c.inst)
  const all = whoText(w, 'decide')
  assert.match(all, /윤가람 \(나\)/)
  assert.match(all, /특별 조건으로 넘기기.*정하윤/)
  assert.match(all, /정하윤 님에게 부탁하세요/)
  assert.match(whoText(await workOf(SEO, c.inst), 'decide'), /이 단계를 맡은 사람만/)
  const { whoCanTurn } = await import('../lib/boards/whoCan.js')
  assert.equal(await whoCanTurn(GARAM, c.inst, 'decide'), all)
  await assert.rejects(whoCanTurn(DOYUN, c.inst, 'decide'), (e) => e.status === 403)
})

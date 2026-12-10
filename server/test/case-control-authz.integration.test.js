// 건을 다루는 동작의 권한 확인 맞추기 · 서버가 계산할 값은 서버가(change case-control-authz) — 실제 DB(로컬 Supabase, 이 시험만의 회사) ·
// 실제 Express 경로(routes/ontology.js, 로그인만 헤더 대역) · 지도에서 바로 도는 건(PRO_ONTO_ENGINE=map — 실제 엔진 코드), 회사 그래프는 메모리
// 대역(test/fixtures/fakeGraph.mjs — 로컬에는 Ontological 이 없다). 모델은 부르지 않는다.
//   CCA-I-01 옮기기: 건을 맡지 않은 구성원은 403(건 · 할 일 · 원장 그대로), 맡은 사람 · 관리자는 200 이고 원장에 누가 · 근거(owner · admin).
//            건을 읽으면 controls.mine 이 보는 사람마다 다르다
//   CCA-I-02 습관 답: 건을 맡지 않은 구성원은 403(답 행 없음 · 옮기지 않음), 맡은 사람의 답에는 서버가 지도에서 읽은 확률 · 「어느 일 뒤」가 남는다
//            (화면이 보낸 p · from 은 버림). 「네」는 지도의 나가는 길로만 — 아니면 409(옮기려면 「다른 일로 옮기기」)
//   CCA-I-03 카드에서 시작: 요청 내용 · 종류 · 확률은 카드(서버가 쓴 것)에서 — 화면이 보낸 제목 · 고객 · 확률은 버림, 카드의 고른 결과도 서버 값 ·
//            카드가 묻지 않은 프로세스는 400(건 없음, 카드는 다시 묻는다) · 남의 카드 · 없는 카드는 404(건 없음) · 카드 없이 시작하면 「직접 시작」 · 확률 없음
//   CCA-I-04 채택: 확인 칸(ack)이 없는 요청도 서버가 점검한다 — 경고가 있으면 409 refresh(단계 · 원장 그대로), 확인하면 원장에 서버의 경고 수와
//            그래프의 이름(화면이 보낸 이름 · 경고 수가 아님)
// 사람 · 회사는 지어낸 것이다(가나정밀 — 윤가람: 건을 시작한 사람, 정하윤: 구성원, 한서윤: 관리자).
// Run: NODE_PATH=… node --test --test-concurrency=1 --experimental-test-module-mocks test/case-control-authz.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `cca-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.DOTENV_CONFIG_QUIET = 'true'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_ONTOLOGY_WORKER = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_ONTO_ENGINE = 'map'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_MINER_URL = ''
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'

const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')

// no model: every call answers nothing useful (the steps here are people's — nothing should ask)
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  if (String(url).startsWith(config.llm.baseUrl)) return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] })
  return real(url, init)
}
const LIMIT = { timeout: 240_000 }

// ---- the company map: 견적 요청 처리 (요청 검토 → 현장 실측 → 견적서 작성 70% · 정밀 견적 30% → 고객 회신) ----
const PROC = 'p:cca-quote'
const NAME = '견적 요청 처리'
const TASKS = ['요청 검토', '현장 실측', '견적서 작성', '정밀 견적', '고객 회신']
G.seed(TENANT, {
  tasks: TASKS.map((key) => ({ key, role: '영업', n: 20 })),
  processes: [{ key: PROC, name: NAME, tasks: TASKS, entries: ['요청 검토'], status: 'suggested', cases: 20 }],
  next: [{ from: '요청 검토', to: '현장 실측', p: 1, n: 20 }, { from: '현장 실측', to: '견적서 작성', p: 0.7, n: 14 }, { from: '현장 실측', to: '정밀 견적', p: 0.3, n: 6 },
    { from: '견적서 작성', to: '고객 회신', p: 1, n: 14 }, { from: '정밀 견적', to: '고객 회신', p: 1, n: 6 }, { from: '고객 회신', to: '__end__', p: 1, n: 20 }],
})
const MAIL = { from: '서다온 <daon@garam.example.test>', subject: '[견적 요청] 교육장 인테리어', text: '3층 교육장(30석) 인테리어 견적을 부탁드립니다.' }
const CHOICE = { proc: PROC, procName: NAME, task: '요청 검토', p: 0.62, measured: true, suggest: true, ask: true, options: [{ task: '요청 검토', p: 0.62 }, { task: '현장 실측', p: 0.21 }] }

// ---- people ----
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [] }
async function person(name, key, { isAdmin = false, role = null } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const email = `pro-cca-${key}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, `cca-${key}-${stamp}`, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  if (role) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, id])
  const [t] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'chat','채팅') returning id`, [id])
  made.users.push(id)
  return { id, email, name, thread: t.id }
}
let GARAM, HAYUN, SEO
async function people() {
  if (GARAM) return
  GARAM = await person('윤가람', 'garam', { role: '영업' })
  HAYUN = await person('정하윤', 'hayun')
  SEO = await person('한서윤', 'seo', { isAdmin: true })
}

after(async () => {
  globalThis.fetch = real
  for (const c of closers) c()
  const cases = (await q('select id::text as id, instances from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])) || []
  for (const c of cases) {
    await q('delete from pro_case_steps where case_id=$1', [c.id]).catch(() => {})
    await q('delete from pro_case_runs where case_id=$1', [c.id]).catch(() => {})
    for (const i of c.instances || []) {
      await q(`delete from notifications where url in (select '/todolist/' || id::text from todolist where proc_inst_id=$1)`, [i]).catch(() => {})
      await q('delete from todolist where proc_inst_id=$1', [i]).catch(() => {})
      await q('delete from pro_messages where thread_id in (select id from pro_threads where kind=$1 and ref=$2)', ['process', i]).catch(() => {})
      await q('delete from pro_threads where kind=$1 and ref=$2', ['process', i]).catch(() => {})
      await q('delete from bpm_proc_inst where proc_inst_id=$1', [i]).catch(() => {})
    }
  }
  for (const tbl of ['pro_po_cases', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_team_members', 'pro_run_settings', 'pro_case_lanes']) {
    await q(`delete from ${tbl} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  for (const id of made.users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await q('delete from notifications where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
})

// ---- the routes, as the server mounts them ----
let base = null
const closers = []
async function call(who, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { ontologyRoutes } = await import('../routes/ontology.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const me = [GARAM, HAYUN, SEO].find((x) => x?.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; next()
    }
    app.use('/api', ontologyRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': who.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const caseRow = async (id) => (await q('select *, bundle as proc from pro_po_cases where id=$1', [id]))[0]
const openTasks = async (c) => (await q(`select activity_name from todolist where proc_inst_id = any($1) and status::text not in ('DONE','CANCELLED') order by activity_name`, [c.instances])).map((r) => r.activity_name)
const ledgerOf = async (userId, kind = null) => q(`select action_kind, subject, facts from pro_policy_decisions where tenant_id=$1 and user_id=$2 ${kind ? 'and action_kind=$3' : ''} order by created_at`, kind ? [TENANT, userId, kind] : [TENANT, userId])
const card = async (u, extra = {}) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','onto-entry',$2) returning id::text as id`,
  [u.thread, { state: 'ask', mail: MAIL, customer: '가람상사', choice: CHOICE, suggest: true, ...extra }]))[0].id
const contentOf = async (id) => (await q('select content from pro_messages where id=$1', [id]))[0]?.content
// a case 윤가람 starts by hand at 요청 검토 (no card)
async function started(subject) {
  const r = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 검토', subject, body: '교육장 인테리어 견적', kind: 'manual' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body.caseId
}

test('CCA-I-01 옮기기 — 건을 맡지 않은 구성원은 403 이고 아무것도 남지 않는다, 맡은 사람 · 관리자는 옮기고 원장에 누가 · 근거', LIMIT, async () => {
  await people()
  const id = await started('[견적 요청] 교육장 인테리어 · 옮기기')
  const before = await caseRow(id)
  assert.deepEqual(await openTasks(before), ['요청 검토'])

  const no = await call(HAYUN, 'POST', `/ontology/cases/${id}/move`, { task: '견적서 작성', reason: '바로 견적서로' })
  assert.equal(no.status, 403, JSON.stringify(no.body))
  const still = await caseRow(id)
  assert.deepEqual(still.history, before.history, '건의 기록은 그대로')
  assert.deepEqual(await openTasks(still), ['요청 검토'], '열린 할 일도 그대로')
  assert.equal((await ledgerOf(HAYUN.id)).length, 0, '정하윤의 원장 줄 없음')
  // the same refusal before the 꼭 하는 단계 question (it may write to the ledger too) — confirm and a reason change nothing
  assert.equal((await call(HAYUN, 'POST', `/ontology/cases/${id}/move`, { task: '고객 회신', confirm: true, reason: '그냥' })).status, 403)
  assert.equal((await ledgerOf(HAYUN.id)).length, 0)

  // who may: the screen reads it off the case
  assert.equal((await call(HAYUN, 'GET', `/ontology/cases/${id}`)).body?.controls?.mine, false, '정하윤 — 다룰 수 없음')
  assert.equal((await call(GARAM, 'GET', `/ontology/cases/${id}`)).body?.controls?.mine, true, '윤가람 — 시작한 사람')
  assert.equal((await call(SEO, 'GET', `/ontology/cases/${id}`)).body?.controls?.mine, true, '한서윤 — 관리자')

  const own = await call(GARAM, 'POST', `/ontology/cases/${id}/move`, { task: '현장 실측', reason: '요청은 이미 검토함' })
  assert.equal(own.status, 200, JSON.stringify(own.body))
  assert.deepEqual(await openTasks(await caseRow(id)), ['현장 실측'])
  const [g] = await ledgerOf(GARAM.id, 'ontology.case.move')
  assert.ok(g, '윤가람의 옮기기가 원장에')
  assert.deepEqual([g.facts.case, g.facts.task, g.facts.as, g.facts.via], [id, '현장 실측', 'owner', 'move'])

  const adm = await call(SEO, 'POST', `/ontology/cases/${id}/move`, { task: '견적서 작성' })
  assert.equal(adm.status, 200, JSON.stringify(adm.body))
  assert.deepEqual(await openTasks(await caseRow(id)), ['견적서 작성'])
  const [s] = await ledgerOf(SEO.id, 'ontology.case.move')
  assert.deepEqual([s?.facts?.task, s?.facts?.as], ['견적서 작성', 'admin'])
})

test('CCA-I-02 습관 답 — 맡지 않은 구성원은 403(답 없음 · 옮기지 않음), 맡은 사람의 답에는 서버가 지도에서 읽은 확률 · 어느 일 뒤', LIMIT, async () => {
  await people()
  const id = await started('[견적 요청] 교육장 인테리어 · 습관')
  assert.equal((await call(GARAM, 'POST', `/ontology/cases/${id}/move`, { task: '현장 실측' })).status, 200)
  // 현장 실측 is done (as a person handing it in leaves it) — the habit question is 「지난번처럼 견적서 작성으로?」 (70%)
  const c = await caseRow(id)
  await q(`update todolist set status='DONE', end_date=now() where proc_inst_id = any($1) and activity_name='현장 실측' and status::text not in ('DONE','CANCELLED')`, [c.instances])
  const h = (await call(GARAM, 'GET', `/ontology/cases/${id}/habit`)).body
  assert.deepEqual([h?.from, h?.to, h?.p], ['현장 실측', '견적서 작성', 0.7], JSON.stringify(h))
  const answers = async () => q('select from_task, to_task, p, accepted, user_id::text as user_id from pro_onto_answers where tenant_id=$1 and case_id=$2', [TENANT, id])

  const no = await call(HAYUN, 'POST', `/ontology/cases/${id}/habit`, { to: '견적서 작성', accepted: true, p: 0.99, from: '요청 검토' })
  assert.equal(no.status, 403, JSON.stringify(no.body))
  assert.equal((await answers()).length, 0, '답이 남지 않는다')
  assert.deepEqual(await openTasks(await caseRow(id)), [], '옮기지 않았다(현장 실측이 끝난 채)')

  const yes = await call(GARAM, 'POST', `/ontology/cases/${id}/habit`, { to: '견적서 작성', accepted: true, p: 0.99, from: '요청 검토' })
  assert.equal(yes.status, 200, JSON.stringify(yes.body))
  assert.equal(yes.body.moved, true)
  const [a] = await answers()
  assert.deepEqual([a.from_task, a.to_task, Number(a.p), a.accepted, a.user_id], ['현장 실측', '견적서 작성', 0.7, true, GARAM.id], '서버가 지도에서 읽은 값')
  assert.deepEqual(await openTasks(await caseRow(id)), ['견적서 작성'])
  const led = (await ledgerOf(GARAM.id, 'ontology.case.move')).filter((l) => l.facts.case === id)
  assert.deepEqual(led.map((l) => [l.facts.task, l.facts.as, l.facts.via]), [['현장 실측', 'owner', 'move'], ['견적서 작성', 'owner', 'habit']])

  // a way the map does not have: 0 (not the screen's number)
  const id2 = await started('[견적 요청] 교육장 인테리어 · 습관 없는 길')
  const c2 = await caseRow(id2)
  await q(`update todolist set status='DONE', end_date=now() where proc_inst_id = any($1) and activity_name='요청 검토'`, [c2.instances])
  // a 「네」 to a step the map does not go to from there is a move (「다른 일로 옮기기」 asks about the 꼭 하는 단계 it passes): 409, nothing kept
  const jump = await call(GARAM, 'POST', `/ontology/cases/${id2}/habit`, { to: '고객 회신', accepted: true })
  assert.equal(jump.status, 409, JSON.stringify(jump.body))
  assert.equal((await q('select count(*)::int as n from pro_onto_answers where tenant_id=$1 and case_id=$2', [TENANT, id2]))[0].n, 0)
  assert.deepEqual(await openTasks(c2), [], '옮기지 않았다')
  const r2 = await call(GARAM, 'POST', `/ontology/cases/${id2}/habit`, { to: '고객 회신', accepted: false, p: 0.95, from: '견적서 작성' })
  assert.equal(r2.status, 200, JSON.stringify(r2.body))
  const [a2] = await q('select from_task, p from pro_onto_answers where tenant_id=$1 and case_id=$2', [TENANT, id2])
  assert.deepEqual([a2.from_task, Number(a2.p)], ['요청 검토', 0])
})

test('CCA-I-03 카드에서 시작 — 요청 내용 · 종류 · 확률은 카드에서, 카드가 묻지 않은 프로세스는 400, 카드 없이는 직접 시작 · 확률 없음', LIMIT, async () => {
  await people()
  const m = await card(GARAM)
  const r = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '현장 실측', messageId: m,
    subject: '다른 제목', body: '다른 본문', from: '다른 사람 <other@x.example.test>', customer: '다른 회사', kind: 'manual', odds: { ...CHOICE, task: '현장 실측', p: 0.99 } })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const c = await caseRow(r.body.caseId)
  assert.deepEqual([c.trigger.kind, c.trigger.subject, c.trigger.from, c.trigger.customer], ['mail', MAIL.subject, MAIL.from, '가람상사'], '건의 사건은 카드의 메일')
  assert.deepEqual([c.request.subject, c.request.body, c.request.sender, c.request.customer], [MAIL.subject, MAIL.text, MAIL.from, '가람상사'], '요청 내용도 카드의 것')
  assert.deepEqual([c.entry_task, c.entry_odds?.task, c.entry_odds?.p, c.entry_odds?.picked], ['현장 실측', '현장 실측', 0.21, true], '확률은 카드의 판정에서')
  const after1 = await contentOf(m)
  assert.deepEqual([after1.state, after1.caseId, after1.choice?.task, after1.choice?.p], ['started', r.body.caseId, '현장 실측', 0.21], '카드에 남는 고른 결과도 서버 값')
  // the case view shows the server's number
  assert.equal((await call(GARAM, 'GET', `/ontology/cases/${r.body.caseId}`)).body?.entry_odds?.p, 0.21)

  // a process the card did not ask about: 400, no case, the card asks again
  const n0 = (await q('select count(*)::int as n from pro_po_cases where tenant_id=$1', [TENANT]))[0].n
  const m2 = await card(GARAM)
  const bad = await call(GARAM, 'POST', '/ontology/cases', { proc: 'p:cca-other', entry: '요청 검토', messageId: m2 })
  assert.equal(bad.status, 400, JSON.stringify(bad.body))
  assert.equal((await q('select count(*)::int as n from pro_po_cases where tenant_id=$1', [TENANT]))[0].n, n0, '건이 생기지 않았다')
  const c2 = await contentOf(m2)
  assert.deepEqual([c2.state, c2.starting], ['ask', undefined], '카드는 다시 묻는다')

  // a chat request's card keeps its kind; a pick outside the reading has no number
  const m3 = await card(GARAM, { source: 'chat', mail: { from: '', subject: '교육장 견적 진행해 줘', text: '교육장 인테리어 견적 진행해 줘' }, customer: '' })
  const r3 = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '견적서 작성', messageId: m3, kind: 'mail', odds: { p: 0.9 } })
  assert.equal(r3.status, 200, JSON.stringify(r3.body))
  const c3 = await caseRow(r3.body.caseId)
  assert.deepEqual([c3.trigger.kind, c3.trigger.subject, c3.entry_odds?.task, c3.entry_odds?.p ?? null], ['chat', '교육장 견적 진행해 줘', '견적서 작성', null])

  // no card: a person started it — their own words, no number, kind manual
  const r4 = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 검토', subject: '직접 시작한 견적', body: '전화로 받은 요청', kind: 'mail', odds: { ...CHOICE, p: 0.97 } })
  assert.equal(r4.status, 200, JSON.stringify(r4.body))
  const c4 = await caseRow(r4.body.caseId)
  assert.deepEqual([c4.trigger.kind, c4.trigger.subject, c4.request.body, c4.entry_odds], ['manual', '직접 시작한 견적', '전화로 받은 요청', null])
  // someone else's card (or one that is gone) starts nothing: 404, no case, the card as it was
  const m5 = await card(GARAM)
  const n5 = (await q('select count(*)::int as n from pro_po_cases where tenant_id=$1', [TENANT]))[0].n
  const r5 = await call(HAYUN, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 검토', messageId: m5, subject: '정하윤이 적은 제목' })
  assert.equal(r5.status, 404, JSON.stringify(r5.body))
  assert.equal((await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 검토', messageId: crypto.randomUUID() })).status, 404, '없는 카드')
  assert.equal((await q('select count(*)::int as n from pro_po_cases where tenant_id=$1', [TENANT]))[0].n, n5, '건이 생기지 않았다')
  const k5 = await contentOf(m5)
  assert.deepEqual([k5.state, k5.starting], ['ask', undefined], '윤가람의 카드는 그대로')
})

test('CCA-I-04 채택 — 확인 칸이 없어도 서버가 점검(경고가 있으면 409 refresh), 원장에는 서버의 경고 수와 그래프의 이름', LIMIT, async () => {
  await people()
  const graphStatus = () => G.graph(TENANT).nodes.Process.get(PROC).status
  const promotes = async () => q(`select subject, facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.promote' order by created_at`, [TENANT])
  const body = { key: PROC, status: 'adopted', name: '화면이 보낸 이름', warnings: 0 }
  const old = await call(SEO, 'POST', '/ontology/processes/status', body)
  assert.equal(old.status, 409, JSON.stringify(old.body))
  assert.equal(old.body.check, 'refresh')
  const seen = old.body.warnings
  assert.ok(seen > 0, '완료 기준 없는 단계 같은 경고가 있다')
  assert.equal(graphStatus(), 'suggested', '단계는 그대로')
  assert.equal((await promotes()).length, 0, '원장 그대로')
  // the screen: ack false → 409 ack; a count lower than the server's → 409 stale (as before)
  assert.equal((await call(SEO, 'POST', '/ontology/processes/status', { ...body, ack: false })).body?.check, 'ack')
  assert.equal((await call(SEO, 'POST', '/ontology/processes/status', { ...body, ack: true, warnings: seen - 1 })).body?.check, 'stale')
  const ok = await call(SEO, 'POST', '/ontology/processes/status', { ...body, ack: true, warnings: seen, reason: '경고를 보고 채택' })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal(graphStatus(), 'adopted')
  const [led] = await promotes()
  assert.equal(Number(led.facts.warnings), seen, '서버가 센 경고 수')
  assert.equal(led.facts.reason, '경고를 보고 채택', '사람이 적은 까닭은 그대로')
  assert.match(led.subject, new RegExp(`^자동으로 승격: ${NAME} — 채택 전 점검 경고 ${seen}개를 보고$`), '그래프의 이름')
  // down again (no check): the name in the ledger is the graph's too
  assert.equal((await call(SEO, 'POST', '/ontology/processes/status', { key: PROC, status: 'suggested', name: '화면이 보낸 이름' })).status, 200)
  const [dem] = await q(`select subject from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.demote' order by created_at desc limit 1`, [TENANT])
  assert.equal(dem.subject, `제안으로: ${NAME}`)
  // a member may not (as before)
  assert.equal((await call(HAYUN, 'POST', '/ontology/processes/status', { key: PROC, status: 'adopted', ack: true, warnings: seen })).status, 403)
})

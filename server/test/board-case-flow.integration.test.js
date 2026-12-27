// 보드에서 건 하나를 시작에서 결정까지 — 실제 DB(로컬 Supabase, 이 시험만의 회사) · 실제 지도 엔진 코드(PRO_ONTO_ENGINE=map) · 실제 경로(routes/ontology.js),
// 회사 그래프는 메모리 대역, 이름 짓기는 이 시험 안의 가짜 completion(POST /generate-name — 받은 글을 적어 둔다). change process-board-case-flow.
//   CF-I-01 「＋ 신규」: 지도 보드가 첫 단계의 내용 칸을 주고, 시작한 건은 첫 단계가 끝나 있고 다음 단계가 바로 열린다(change start-fills-first-step · 「진행」을 묻지 않음 · 초안 에이전트 없음) · 프로젝트에 묶임
//   CF-I-02 관찰 단계의 프로세스 · 시작 단계가 없는 정의: 시작하지 않는 까닭
//   CF-I-03 접수 단계의 출력이 요청 내용으로 열리고, 고쳐 낸 내용이 남는다
//   CF-I-04 결정: 정의의 길이 단추로(조건 글과 함께) · 고른 길로 간다(가장 흔한 길이 아니어도) · 다음 단계가 낸 사람 것이면 바로 열림
//   CF-I-05 거부: 까닭이 있어야 하고 건이 끝난다 · 까닭이 산출물 탭 · 닫힌 화면에 남는다 · 없는 길 · 두 번 내기는 거절
//   CF-I-06 거부할 길이 정의에 없는 갈림길: 「거부」가 더해진다 · 나란히 하는 단계와 한 길 단계는 단추가 없다
//   CF-I-07 다른 사람의 단계 · 멈춘 건은 여전히 기다린다
//   CF-I-08 이름: 접수 내용으로 다시 짓는다 · 사람이 지은 이름은 그대로 · 모델이 없으면 있던 이름 그대로
//   CF-I-09 서버가 결정 뒤 멈췄다 깨어나도(다시 정하기) 고른 길로 간다
//   CF-I-10 사안에 따라 꼭: 이 건의 금액 규칙이 맞으면 그 단계를 돌아가는 길이 단추에서 빠지고 서버도 거절한다 · 맞지 않는 건은 그대로
//   CF-I-11 「프로세스 정의로」 시작한 건(엔진 대역): 「＋ 신규」의 첫 단계는 끝나 있고 다음 단계가 바로 열린다 · 시작 카드로 시작한 건은 기다린다
//   CF-I-14 「프로세스 정의로」 도는 건의 갈림길: 스냅샷의 양식에 결정이 있고, 길마다 그 값을 셈하는 식이 있다 · 고른 길이 엔진에 값으로 간다
//   CF-I-15 「프로세스 정의로」 도는 건도 꼭 하는 단계 앞에서 거부할 수 있다 · 돌아가는 길은 없다
//   CF-I-16 「프로세스 정의로」 도는 건의 거부: 건의 기록 · 결정 원장 · 시작한 사람의 알림
//   CF-I-13 두 화면에서 함께 결정: 하나만 남고 늦은 쪽은 409
//   CF-I-12 갈래를 읽지 못하면 읽지 못했다고 하고 낼 것을 주지 않는다
// 사람 · 회사는 지어낸 것(가나정밀 — 윤가람: 영업, 도윤서: 설계, 정하윤: 구성원, 한서윤: 관리자).
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/board-case-flow.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `cf-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_ONTO_ENGINE: 'map',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_MINER_URL: '', PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
})

const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const { actId } = await import('../lib/ontology/run.js')
const B = await import('../lib/boards/service.js')
const MB = await import('../lib/boards/mapBoard.js')
const W = await import('../lib/boards/work.js')
const E = await import('../lib/engine.js')
const up = await q('select 1').then(() => true, () => false)
const skip = up ? false : 'no database'

const real = globalThis.fetch
const handed = [] // what the engine was given of 검토 (CF-I-14)
const naming = { asked: [], off: false }
config.completionUrl = 'http://completion.fake.example'
globalThis.fetch = async (url, init = {}) => {
  if (String(url) === `${config.completionUrl}/generate-name`) {
    const b = JSON.parse(init.body)
    naming.asked.push(b)
    if (naming.slow && b.source.body === naming.slow) await new Promise((ok) => setTimeout(ok, 150))
    else if (naming.slow) await new Promise((ok) => setTimeout(ok, 400))
    if (naming.off) return Response.json({ name: b.process_name, generated: false })
    return Response.json({ name: `AI · ${String(b.source.body || b.source.subject).slice(0, 24)}`, generated: true })
  }
  if (String(url) === `${config.completionUrl}/complete`) return Response.json(await engineStarts(JSON.parse(init.body).input))
  if (String(url).startsWith(config.llm.baseUrl)) return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] })
  return real(url, init)
}
// the engine's start, as it leaves a snapshot case: the instance, 요청 접수 handed in, the entry step in the hands of whoever its role went to
async function engineStarts(b) {
  const inst = b.process_instance_id, step = '요청 접수'
  if (b.activity_id === actId('검토')) { handed.push(b); return {} }
  const who = (b.role_mappings || []).find((r) => r.name === '영업')?.endpoint?.[0] || GARAM.id
  // (started with its first step done — change start-fills-first-step: that step is handed in, 검토 is next)
  const began = b.activity_id === actId(step), at = began ? '검토' : step
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, participants, current_activity_ids, updated_at)
           values ($1,'비품',$2,$3,'RUNNING',now() at time zone 'Asia/Seoul',$4,$5,now())`, [inst, b.process_definition_id, TENANT, [String(who)], [actId(at)]])
  await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date, end_date, output)
           values (gen_random_uuid(),$1,$2,'윤가람',$3,$3,$4,$6,'요청 접수','DONE',now() at time zone 'Asia/Seoul',now() at time zone 'Asia/Seoul',$5)`, [TENANT, String(who), inst, b.process_definition_id, b.form_values, began ? actId(step) : 'intake'])
  await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date)
           values (gen_random_uuid(),$1,$2,'윤가람',$3,$3,$4,$5,$6,'IN_PROGRESS',now() at time zone 'Asia/Seoul')`, [TENANT, String(who), inst, b.process_definition_id, actId(at), at])
  return {}
}
const LIMIT = { timeout: 240_000, skip }

// ---- the company map: 비품 요청(가상) — 요청 접수(영업) → 검토(영업) → 구매 처리(영업) · 간이 처리(설계) · 끝(거부) ----
const PROC = 'p:cf-supply', NAME = '비품 요청(가상)'
const OPEN = 'p:cf-open' // 거부할 길이 없는 갈림길, 그다음은 나란히
const WATCH = 'p:cf-watch', AUTO = 'p:cf-auto'
const role = { '요청 접수': '영업', '검토': '영업', '구매 처리': '영업', '간이 처리': '설계', '문의 접수': '영업', '답변 정하기': '영업', '전화 답변': '영업', '메일 답변': '영업', '기록': '영업', '보고': '영업' }
const T1 = ['요청 접수', '검토', '구매 처리', '간이 처리'], T2 = ['문의 접수', '답변 정하기', '전화 답변', '메일 답변', '기록', '보고']
G.seed(TENANT, {
  tasks: Object.entries(role).map(([key, r]) => ({ key, role: r, n: 20, definition_md: `---\nrole: ${r}\n---\n${key} — 받은 내용을 확인하고 결과를 적는다(가상)` })),
  processes: [{ key: PROC, name: NAME, tasks: T1, entries: ['요청 접수'], status: 'suggested', cases: 20 }, { key: OPEN, name: '문의 답변(가상)', tasks: T2, entries: ['문의 접수'], status: 'suggested', cases: 9 },
    { key: WATCH, name: '관찰 중(가상)', tasks: T1, entries: ['요청 접수'], status: 'paused', cases: 3 }, { key: AUTO, name: '자동 비품(가상)', tasks: T1, entries: ['요청 접수'], status: 'adopted', cases: 3 }],
  next: [{ from: '요청 접수', to: '검토', p: 1, n: 20 }, { from: '검토', to: '구매 처리', p: 0.6, n: 12 }, { from: '검토', to: '간이 처리', p: 0.25, n: 5 }, { from: '검토', to: '__end__', p: 0.15, n: 3 },
    { from: '구매 처리', to: '__end__', p: 1, n: 12 }, { from: '간이 처리', to: '__end__', p: 1, n: 5 },
    { from: '문의 접수', to: '답변 정하기', p: 1, n: 9 }, { from: '답변 정하기', to: '전화 답변', p: 0.5, n: 5 }, { from: '답변 정하기', to: '메일 답변', p: 0.5, n: 4 },
    { from: '전화 답변', to: '__end__', p: 1, n: 5 }, { from: '메일 답변', to: '__end__', p: 1, n: 4 }],
})
const COND = { '구매 처리': '예산 안이고 필요한 물품이면', '간이 처리': '소액이라 바로 살 수 있으면', '__end__': '필요하지 않은 물품이면' }

// ---- people ----
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], defs: [] }
async function person(name, key, { isAdmin = false, role = null } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const email = `pro-cf-${key}-${stamp}@example.test`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, name, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  if (role) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, id])
  const [t] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'chat','채팅') returning id`, [id])
  made.users.push(id)
  return { id, email, name, thread: t.id }
}
let GARAM, DOYUN, HAYUN, SEO
async function people() {
  if (GARAM) return
  GARAM = await person('윤가람', 'garam', { role: '영업' })
  DOYUN = await person('도윤서', 'doyun', { role: '설계' })
  HAYUN = await person('정하윤', 'hayun')
  SEO = await person('한서윤', 'seo', { isAdmin: true })
  for (const [to, cond] of Object.entries(COND)) await q(`insert into pro_branch_conditions (tenant_id, from_task, to_task, cond, confidence) values ($1,'검토',$2,$3,'high')`, [TENANT, to, cond])
}

after(async () => {
  globalThis.fetch = real
  for (const c of closers) c()
  if (!up) return
  const cases = (await q('select id::text as id, instances from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])) || []
  const insts = cases.flatMap((c) => c.instances || [])
  for (const c of cases) {
    await q('delete from pro_case_steps where case_id=$1', [c.id]).catch(() => {})
    await q('delete from pro_case_runs where case_id=$1', [c.id]).catch(() => {})
  }
  if (insts.length) {
    await q(`delete from notifications where url in (select '/todolist/' || id::text from todolist where proc_inst_id = any($1))`, [insts]).catch(() => {})
    await q('delete from todolist where proc_inst_id = any($1)', [insts]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where kind=$1 and ref = any($2))', ['process', insts]).catch(() => {})
    await q('delete from pro_threads where kind=$1 and ref = any($2)', ['process', insts]).catch(() => {})
    await q('delete from pro_step_ui where proc_inst_id = any($1)', [insts]).catch(() => {})
    await q('delete from bpm_proc_inst where proc_inst_id = any($1)', [insts]).catch(() => {})
  }
  await q('delete from proc_def where tenant_id=$1', [TENANT]).catch(() => {})
  for (const tbl of ['pro_edge_conditions', 'pro_branch_conditions', 'pro_instance_projects', 'pro_po_cases', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_team_members', 'pro_run_settings', 'pro_case_lanes', 'pro_def_links', 'notifications']) {
    await q(`delete from ${tbl} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  for (const d of made.defs) await q('delete from proc_def where id=$1 and tenant_id=$2', [d, TENANT]).catch(() => {})
  for (const id of made.users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await q('delete from notifications where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
})

// ---- the map's routes, as the server mounts them (start · move a case, 진행 a step) ----
let base = null
const closers = []
async function call(who, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { ontologyRoutes } = await import('../routes/ontology.js')
    const app = express()
    app.use(express.json())
    app.use('/api', ontologyRoutes((req, res, next) => {
      const me = [GARAM, DOYUN, HAYUN, SEO].find((x) => x?.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; next()
    }))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': who.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const code = async (p, c) => { try { await p; assert.fail(`expected ${c}`) } catch (e) { assert.equal(e.code, c, e.message); return e } }
const M = await import('../lib/ontology/mapengine.js')
const caseRow = async (id) => (await q('select *, bundle as proc from pro_po_cases where id=$1', [id]))[0]
const nameOf = async (c) => (await q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [c.instances[0]]))[0].proc_inst_name
const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; ;) { const v = await f(); if (v) return v; if (Date.now() > end) assert.fail('not in time'); await new Promise((r) => setTimeout(r, 40)) } }
async function start(body, { who = GARAM, proc = PROC, entry = '요청 접수', ...rest } = {}) {
  const r = await call(who, 'POST', '/ontology/cases', { proc, entry, body, typed: true, ...rest })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return caseRow(r.body.caseId)
}
// started from words that are not the first step's (a chat card's request — nothing says they fill it): it opens for the owner, who lets it go on
async function opened(body, rest = {}) {
  const r = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 접수', body, ...rest })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const c = await caseRow(r.body.caseId)
  const [g] = await q('select id::text as id from pro_case_steps where case_id=$1', [c.id])
  assert.equal((await call(GARAM, 'POST', `/ontology/steps/${g.id}`, { action: 'go' })).status, 200)
  return c
}
const workOf = async (who, c, step = '') => (await W.workOf(who, c.instances[0], { asked: step })).work
const hand = async (who, c, result, decision = null) => { const w = await workOf(who, c); assert.equal(w.state, 'mine', w.reason.code); await E.submitTodo({ me: who, todoId: w.todoId, values: { ...w.values, ...(result ? { result } : {}) }, decision }); return w }

test('CF-I-01 「＋ 신규」 — 첫 단계의 내용으로 시작, 첫 단계는 끝나 있고 다음 단계가 바로 열린다', LIMIT, async () => {
  await people()
  const d = await MB.getMapBoard(GARAM, PROC)
  assert.equal(d.canStart, true)
  assert.deepEqual([d.map.entry, d.startForm.fields[0].text], ['요청 접수', '「요청 접수」 내용'])
  const [pj] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'project','비품 정리(가상)') returning id::text as id`, [GARAM.id])
  const c = await start('회의실 의자 12개가 필요해요', { projectId: pj.id })
  const w = await workOf(GARAM, c)
  assert.deepEqual([w.state, w.step.name, w.agentMode], ['mine', '검토', null])
  assert.deepEqual(w.history.map((h) => [h.name, h.fields[0].text]), [['요청 접수', '회의실 의자 12개가 필요해요']])
  assert.equal(w.project?.id, pj.id)
  // the same start from a chat card (not typed on a board), its words not known to fill the step: it waits for its owner's 「진행」 — 제안 단계는 그대로
  const r = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 접수', subject: '의자', body: '의자' })
  assert.equal((await workOf(GARAM, await caseRow(r.body.caseId))).reason.code, 'held')
  // nothing typed: nothing started
  assert.equal((await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 접수', body: '  ', typed: true })).status, 400)
  // an adopted process (an agent drafts a person's step first): what was typed here is not drafted over
  const a = await start('프린터 용지 5상자', { proc: AUTO })
  assert.deepEqual((await q('select status::text as status, agent_mode::text as mode, output from todolist where proc_inst_id=$1 and activity_name=$2', [a.instances[0], '요청 접수'])).map((t) => [t.status, t.mode, Object.values(t.output)[0].result]), [['DONE', null, '프린터 용지 5상자']])
})

test('CF-I-02 시작하지 않는 프로세스는 까닭을 말한다', LIMIT, async () => {
  await people()
  const d = await MB.getMapBoard(SEO, WATCH)
  assert.deepEqual([d.canStart, d.startForm], [false, null])
  assert.match(d.startWhy, /관찰 단계/)
  assert.equal((await call(GARAM, 'POST', '/ontology/cases', { proc: WATCH, entry: '요청 접수', body: 'x', typed: true })).status, 409)
})

test('CF-I-03 접수 단계의 출력은 요청 내용으로 열리고 고쳐 낼 수 있다', LIMIT, async () => {
  await people()
  const c = await opened('모니터 받침대 3개\n디자인팀 자리')
  const w = await hand(GARAM, c, '모니터 받침대 4개 — 디자인팀 자리(수량 고침)')
  assert.equal(w.values.result, '모니터 받침대 3개\n디자인팀 자리')
  const n = await workOf(GARAM, c)
  assert.equal(n.step.name, '검토')
  assert.equal(n.values.result, undefined, '다음 단계는 요청으로 채우지 않는다')
  assert.equal(n.history.find((h) => h.name === '요청 접수').fields[0].text, '모니터 받침대 4개 — 디자인팀 자리(수량 고침)')
})

test('CF-I-04 결정 — 정의의 길이 단추로, 고른 길로 간다', LIMIT, async () => {
  await people()
  const c = await start('화이트보드 펜 2상자')
  const w = await workOf(GARAM, c)
  // 윤가람 handed in 요청 접수 and 검토 is hers too: it opened by itself (제안 — it asked for 「진행」 before)
  assert.deepEqual([w.state, w.step.name], ['mine', '검토'])
  assert.deepEqual(w.ways.map((o) => [o.kind, o.to, o.label, o.cond, o.needsReason]), [
    ['go', '구매 처리', '진행 · 구매 처리', COND['구매 처리'], false], ['go', '간이 처리', '진행 · 간이 처리', COND['간이 처리'], false], ['reject', '__end__', '거부', COND.__end__, true]])
  await E.submitTodo({ me: GARAM, todoId: w.todoId, values: { result: '소액이에요' }, decision: { to: '간이 처리' } })
  const rows = await q(`select t.activity_name as task, s.via from pro_case_steps s join todolist t on t.id=s.todo_id where s.case_id=$1 order by s.created_at`, [c.id])
  assert.deepEqual(rows.map((r) => r.task), ['요청 접수', '검토', '간이 처리'])
  assert.deepEqual([rows[2].via.how, rows[2].via.from], ['decided', '검토'])
  const last = await W.workOf(GARAM, c.instances[0])
  assert.deepEqual(last.work.history.find((h) => h.name === '검토').fields.map((f) => [f.label, f.text]), [['검토 결과', '소액이에요'], ['결정', '진행 · 간이 처리']])
})

test('CF-I-05 거부 — 까닭을 적고 건이 끝난다', LIMIT, async () => {
  await people()
  const c = await start('안마의자 1대')
  const w = await workOf(GARAM, c)
  const go = (decision) => E.submitTodo({ me: GARAM, todoId: w.todoId, values: { result: '업무용이 아님' }, decision })
  await code(go({ to: '__end__' }), 'reason')
  await code(go({ to: '없는 단계' }), 'no_way')
  assert.equal((await workOf(GARAM, c)).state, 'mine', '거절된 결정은 아무것도 내지 않는다')
  await go({ to: '__end__', reason: '업무에 필요한 물품이 아니에요' })
  const done = await workOf(GARAM, c)
  assert.deepEqual([done.state, done.reason.rejected], ['closed', { step: '검토', why: '업무에 필요한 물품이 아니에요' }])
  assert.deepEqual(done.history.find((h) => h.name === '검토').fields.map((f) => f.text), ['업무용이 아님', '거부', '업무에 필요한 물품이 아니에요'])
  assert.equal((await q('select status from bpm_proc_inst where proc_inst_id=$1', [c.instances[0]]))[0].status, 'COMPLETED')
  // who ended it before the steps after 검토, and why, in the decision ledger too
  const led = await q(`select user_id::text as user_id, facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.reject'`, [TENANT])
  assert.deepEqual(led.map((r) => [r.user_id, r.facts.instance, r.facts.task, r.facts.reason]), [[GARAM.id, c.instances[0], '검토', '업무에 필요한 물품이 아니에요']])
  await assert.rejects(go({ to: '구매 처리' }), /닫힌 단계|차례|고를 수/)
  const board = await MB.getMapBoard(GARAM, PROC)
  assert.deepEqual(board.cards.find((x) => x.id === c.instances[0]).stages, ['__done'])
})

test('CF-I-13 두 화면에서 함께 결정하면 먼저 낸 결정만 남는다', LIMIT, async () => {
  await people()
  const c = await start('형광펜 3개')
  const w = await workOf(GARAM, c)
  const both = await Promise.allSettled([{ to: '구매 처리' }, { to: '__end__', reason: '재고가 있어요' }].map((decision) => E.submitTodo({ me: GARAM, todoId: w.todoId, values: {}, decision })))
  const [ok, late] = [both.filter((x) => x.status === 'fulfilled'), both.filter((x) => x.status === 'rejected')]
  assert.deepEqual([ok.length, late.length, late[0].reason.status], [1, 1, 409])
  const kept = both[0].status === 'fulfilled' ? '구매 처리' : '__end__'
  const [s] = await q(`select act->'decided'->>'to' as to from pro_case_steps where todo_id=$1`, [w.todoId])
  assert.equal(s.to, kept)
  assert.equal((await caseRow(c.id)).status, kept === '__end__' ? 'done' : 'running')
})

test('CF-I-06 거부할 길이 정의에 없으면 「거부」를 더한다', LIMIT, async () => {
  await people()
  const c = await start('배송이 언제 오나요', { proc: OPEN, entry: '문의 접수' })
  const w = await workOf(GARAM, c)
  assert.deepEqual(w.ways.map((o) => [o.kind, o.to]).slice(-1), [['reject', '__end__']])
  assert.equal(w.ways.at(-1).added, true)
  await E.submitTodo({ me: GARAM, todoId: w.todoId, values: {}, decision: { to: '__end__', reason: '이미 답한 문의예요' } })
  assert.equal((await caseRow(c.id)).status, 'done')
})

test('CF-I-07 다음 단계가 다른 사람 것이면 그대로 「진행」을 기다린다', LIMIT, async () => {
  await people()
  const c = await start('테이프 1개')
  await hand(GARAM, c, '소액', { to: '간이 처리' }) // 설계 — 도윤서
  const w = await workOf(GARAM, c)
  assert.deepEqual([w.reason.code, w.actions.includes('release')], ['held', true])
  assert.notEqual((await workOf(DOYUN, c)).state, 'mine')
})

test('CF-I-08 이름 — 접수 내용으로 다시 짓고, 사람이 지은 이름은 그대로', LIMIT, async () => {
  await people()
  const c = await opened('요청이 있어요')
  await until(async () => (await nameOf(c)) === 'AI · 요청이 있어요')
  await until(async () => (await caseRow(c.id)).trigger.names.length === 2)
  naming.asked.length = 0
  await hand(GARAM, c, '4층 복합기 토너 교체\n검정 2개')
  await until(async () => (await nameOf(c)).startsWith('AI · 4층 복합기 토너'))
  assert.deepEqual(naming.asked.map((x) => x.source.body), ['4층 복합기 토너 교체\n검정 2개'])
  // a later step's hand-in names nothing again
  await hand(GARAM, c, '좋아요', { to: '구매 처리' })
  assert.equal(naming.asked.length, 1)
  // a person renamed it before the intake was handed in
  const p = await opened('책상')
  await until(async () => (await nameOf(p)) === 'AI · 책상')
  await until(async () => (await caseRow(p.id)).trigger.names.length === 2)
  await q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [p.instances[0], '봄맞이 책상 교체'])
  await hand(GARAM, p, '높이 조절 책상 6대')
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(await nameOf(p), '봄맞이 책상 교체')
  // the first step handed in while the start is still being named: the intake's name wins
  naming.slow = '빨리'
  const r = await opened('빨리')
  await hand(GARAM, r, '3층 정수기 필터 교체')
  await until(async () => (await nameOf(r)) === 'AI · 3층 정수기 필터 교체')
  // no model: the name stays as it was given at the start (Lite makes no name by rule), and the next answer would still take its place
  naming.off = true
  const n = await opened('도움 요청')
  assert.match(await nameOf(n), /^비품 요청\(가상\) · \d+월 \d+일/)
  await hand(GARAM, n, '창고 선반 수리\n2번 선반')
  assert.match(await nameOf(n), /^비품 요청\(가상\) · \d+월 \d+일/)
  naming.off = false
})

test('CF-I-09 결정한 뒤 서버가 멈췄다 깨어나도 고른 길로 간다', LIMIT, async () => {
  await people()
  const c = await start('건전지 10개')
  const w = await workOf(GARAM, c)
  // the hand-in is written, the next step was not made (the server stopped there): the sweep decides it again
  await q(`update pro_case_steps set act = act || $2::jsonb where todo_id=$1`, [w.todoId, JSON.stringify({ by: GARAM.id, decided: { to: '간이 처리', kind: 'go', label: '진행 · 간이 처리', cond: '' } })])
  await q(`update todolist set status='DONE', output='{}' where id=$1`, [w.todoId])
  await q(`update pro_po_cases set updated_at = now() - interval '1 minute' where id=$1`, [c.id])
  await M.sweepMap()
  assert.equal((await workOf(GARAM, c)).step.name, '간이 처리')
})

test('CF-I-10 이 건의 규칙이 꼭으로 만드는 단계는 단추로도 돌아가지 못한다', LIMIT, async () => {
  await people()
  const EC = await import('../lib/ontology/edgecond.js')
  const { procGraph } = await import('../lib/ontology/run.js')
  const e = EC.entryEdgesOf(await procGraph(PROC)).find((x) => x.task === '구매 처리')
  await q(`insert into pro_edge_conditions (tenant_id, proc_key, event, task, requirement, rules, cleared, by_user) values ($1,$2,$3,$4,null,$5,false,'시험')`,
    [TENANT, PROC, e.event, e.task, JSON.stringify([{ when: { field: 'amount', op: '>=', value: 5000000 }, then: 'required' }])])
  try {
    const big = await start('회의실 책상 교체 — 합계 1,240만 원')
    const w = await workOf(GARAM, big)
    assert.deepEqual(w.ways.map((o) => [o.kind, o.to]), [['go', '구매 처리'], ['reject', '__end__']])
    await code(E.submitTodo({ me: GARAM, todoId: w.todoId, values: {}, decision: { to: '간이 처리' } }), 'no_way')
    assert.equal((await workOf(GARAM, big)).state, 'mine')
    const small = await start('볼펜 — 합계 3만 원')
    assert.deepEqual((await workOf(GARAM, small)).ways.map((o) => o.to), ['구매 처리', '간이 처리', '__end__'])
  } finally { await q('delete from pro_edge_conditions where tenant_id=$1', [TENANT]) }
})

test('CF-I-11 「프로세스 정의로」 도는 건도 「＋ 신규」의 첫 단계는 끝나 있고 다음 단계가 바로 열린다', LIMIT, async () => {
  await people()
  const R = await import('../lib/ontology/run.js')
  const RM = await import('../lib/ontology/runmode.js')
  const go = async (typed) => {
    const r = await R.startCase(GARAM, { procKey: PROC, entry: '요청 접수', body: '회의실 의자 12개', engine: 'bpm', typed })
    const [row] = await q(`select * from todolist where proc_inst_id=$1 and status::text='IN_PROGRESS'`, [r.instId])
    return { c: await caseRow(r.caseId), row, gate: await RM.gateStep(row) }
  }
  const a = await go(true)
  assert.deepEqual([a.c.engine, a.gate.act], ['bpm', 'person'])
  const w = await workOf(GARAM, a.c)
  assert.deepEqual([w.state, w.step.name, Object.values(w.values)], ['mine', '검토', []])
  assert.deepEqual((await q(`select activity_id, output from todolist where proc_inst_id=$1 and status::text='DONE'`, [a.c.instances[0]])).map((t) => [t.activity_id, Object.values(t.output)[0].result]), [[actId('요청 접수'), '회의실 의자 12개']])
  // from a chat card: its owner's 「진행」 first, as before
  assert.equal((await go(false)).gate.act, 'wait')
})

// a case of the snapshot definition, moved on to 검토 by the engine
async function bpmAtReview() {
  const R = await import('../lib/ontology/run.js')
  const r = await R.startCase(GARAM, { procKey: PROC, entry: '요청 접수', body: '회의실 의자 12개', engine: 'bpm' })
  const c = await caseRow(r.caseId), inst = r.instId
  // the engine moved it on to 검토
  const [first] = await q(`update todolist set status='DONE', end_date=now() at time zone 'Asia/Seoul', output='{}' where proc_inst_id=$1 and status::text='IN_PROGRESS' returning proc_def_id`, [inst])
  await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date)
           values (gen_random_uuid(),$1,$2,'윤가람',$3,$3,$4,$5,'검토','IN_PROGRESS',now() at time zone 'Asia/Seoul')`, [TENANT, GARAM.id, inst, first.proc_def_id, actId('검토')])
  await q('update bpm_proc_inst set current_activity_ids=$2 where proc_inst_id=$1', [inst, [actId('검토')]])
  return { c, inst, first }
}
test('CF-I-14 「프로세스 정의로」 도는 건의 갈림길도 정의의 길이 단추로 — 고른 길이 값으로 엔진에 간다', LIMIT, async () => {
  await people()
  const R = await import('../lib/ontology/run.js')
  const { evalCond, scopeOf } = await import('../lib/stepUi/cond.js')
  const { c, inst, first } = await bpmAtReview()
  const w = await workOf(GARAM, c)
  assert.equal(w.state, 'mine', w.reason.code)
  assert.deepEqual(w.screen.ways.map((x) => [x.label, x.kind, x.toName, !!x.needsReason]), [['진행 · 구매 처리', 'go', '구매 처리', false], ['진행 · 간이 처리', 'go', '간이 처리', false], ['거부', 'reject', null, true]])
  assert.equal(w.screen.waysSure, true)
  // each way out of the split computes the choice, and exactly one is true for each
  const [d] = await q('select definition from proc_def where id=$1 and tenant_id=$2', [first.proc_def_id, TENANT])
  const fns = d.definition.sequences.map((x) => (typeof x.properties === 'string' ? JSON.parse(x.properties) : x.properties || {})).filter((x) => x.conditionFunction).map((x) => x.conditionFunction)
  assert.equal(fns.length, 3)
  const forms = (await q('select id from form_def where proc_def_id=$1 and tenant_id=$2', [first.proc_def_id, TENANT])).map((x) => x.id)
  for (const x of w.screen.ways) assert.equal(fns.filter((f) => evalCond(scopeOf(f, forms).expr, { decision: x.value })).length, 1, x.label)
  // no choice, or a rejection with no reason: nothing is handed in
  await code(E.submitTodo({ me: GARAM, todoId: w.todoId, values: { result: '확인했어요' } }), 'decision')
  await code(E.submitTodo({ me: GARAM, todoId: w.todoId, values: {}, decision: { to: '__end__' } }), 'reason')
  assert.equal(handed.length, 0)
  await E.submitTodo({ me: GARAM, todoId: w.todoId, values: { result: '소액이에요' }, decision: { to: '간이 처리' } })
  const [v] = Object.values(handed[0].form_values)
  assert.deepEqual([v.result, v.decision], ['소액이에요', '진행 · 간이 처리'])
  // (rejecting needs a reason: neither a Home card's button nor the board's batch offers it)
  assert.equal((await import('../lib/notify.js')).choicesOf(w.form), null)
})

test('CF-I-15 「프로세스 정의로」 도는 건도 꼭 하는 단계 앞에서 거부할 수 있고, 돌아가는 길은 없다', LIMIT, async () => {
  await people()
  const EC = await import('../lib/ontology/edgecond.js')
  const R = await import('../lib/ontology/run.js')
  const e = EC.entryEdgesOf(await R.procGraph(PROC)).find((x) => x.task === '구매 처리')
  await q(`insert into pro_edge_conditions (tenant_id, proc_key, event, task, requirement, rules, cleared, by_user) values ($1,$2,$3,$4,'required','[]',false,'시험')`, [TENANT, PROC, e.event, e.task])
  try {
    const r = await R.startCase(GARAM, { procKey: PROC, entry: '요청 접수', body: '회의실 의자 12개', engine: 'bpm', typed: true })
    const [t] = await q('select proc_def_id from todolist where proc_inst_id=$1 limit 1', [r.instId])
    const [d] = await q('select definition from proc_def where id=$1 and tenant_id=$2', [t.proc_def_id, TENANT])
    const ways = d.definition.sequences.map((x) => ({ to: x.target, ...(typeof x.properties === 'string' ? JSON.parse(x.properties) : x.properties || {}) })).filter((x) => x.conditionFunction)
    assert.deepEqual(ways.map((x) => [x.to, x.way, !!x.default]), [[actId('구매 처리'), 'go', true], ['end', 'reject', false]])
  } finally { await q('delete from pro_edge_conditions where tenant_id=$1', [TENANT]) }
})

test('CF-I-17 길의 역할을 지도에서 바꾸면 새로 시작한 「프로세스 정의로」 건은 바뀐 역할로 돈다', LIMIT, async () => {
  await people()
  const before = await bpmAtReview()
  assert.equal((await workOf(GARAM, before.c)).screen.locked?.length || 0, 0)
  const ways = G.graph(TENANT).rels.filter((r) => r.from === '검토' && r.to === '구매 처리')
  assert.ok(ways.length)
  for (const r of ways) r.props.roles = ['설계']
  try {
    const now = await bpmAtReview()
    assert.notEqual(now.first.proc_def_id, before.first.proc_def_id)
    const w = await workOf(GARAM, now.c), buy = w.screen.ways.find((x) => x.toName === '구매 처리')
    assert.deepEqual([buy.roles, w.screen.locked.map((l) => l.action)], [['설계'], [`way:${buy.event}`]])
    assert.equal((await code(E.submitTodo({ me: GARAM, todoId: w.todoId, values: {}, decision: { to: '구매 처리' } }), 'not_allowed')).status, 403)
    // the case started before keeps the definition it started with
    assert.equal((await workOf(GARAM, before.c)).screen.locked?.length || 0, 0)
  } finally { for (const r of ways) delete r.props.roles }
})

test('CF-I-18 「프로세스 정의로」 도는 건의 결정 단추는 보는 사람의 언어로 보인다 — 먼저 시작한 사람의 언어와 상관없이', LIMIT, async () => {
  await people()
  const { withLang } = await import('../lib/lang.js')
  const edges = G.graph(TENANT).rels.filter((r) => r.from === '검토' && r.to === '구매 처리')
  const KO = ['진행 · 구매 처리', '진행 · 간이 처리', '거부'], EN = ['Go on · 구매 처리', 'Go on · 간이 처리', 'Reject']
  // (each on a snapshot of its own: the way's role is part of its key)
  for (const [first, role] of [['en', '영업'], ['ko', '설계']]) {
    for (const r of edges) r.props.roles = [role, '영업']
    try {
      const { c, inst } = await withLang(first, () => bpmAtReview())
      const seen = async (l) => (await withLang(l, () => workOf(GARAM, c))).screen
      const ko = await seen('ko'), en = await seen('en')
      assert.deepEqual([ko.ways.map((x) => x.label), en.ways.map((x) => x.label)], [KO, EN], first)
      assert.deepEqual(ko.ways.map((x) => x.event), en.ways.map((x) => x.event))
      assert.match(JSON.stringify(ko.uiPlain), /진행 · 구매 처리/)
      // handed in by a person of the other language: the engine gets the value its definition reads
      const other = first === 'en' ? 'ko' : 'en', before = handed.length
      const t = (await workOf(GARAM, c)).todoId
      await withLang(other, () => E.submitTodo({ me: GARAM, todoId: t, values: {}, decision: { to: '간이 처리' } }))
      assert.equal(handed.length, before + 1)
      assert.equal(Object.values(handed.at(-1).form_values)[0].decision, (first === 'en' ? EN : KO)[1])
      assert.equal(handed.at(-1).process_instance_id, inst)
    } finally { for (const r of edges) delete r.props.roles }
  }
})

test('CF-I-16 「프로세스 정의로 도는 건의 거부도 건의 기록 · 결정 원장 · 시작한 사람의 알림에 남는다', LIMIT, async () => {
  await people()
  const R = await import('../lib/ontology/run.js')
  const { c, inst } = await bpmAtReview()
  const w = await workOf(GARAM, c), why = '재고가 있어요'
  await code(E.submitTodo({ me: GARAM, todoId: w.todoId, values: {}, decision: { to: '없는 단계' } }), 'no_way')
  await E.submitTodo({ me: GARAM, todoId: w.todoId, values: {}, decision: { to: '__end__', reason: why } })
  const last = (await caseRow(c.id)).history.at(-1)
  assert.deepEqual([last.task, last.state, last.reason, last.by], ['검토', 'rejected', why, GARAM.id])
  const [n] = await q(`select count(*)::int as n from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.reject' and facts->>'instance'=$2 and facts->>'reason'=$3`, [TENANT, inst, why])
  assert.equal(n.n, 1)
  // the engine ends the case
  await q(`update todolist set status='DONE', end_date=now() at time zone 'Asia/Seoul' where proc_inst_id=$1 and status::text='IN_PROGRESS'`, [inst])
  await q(`update bpm_proc_inst set status='COMPLETED', current_activity_ids='{}', end_date=now() at time zone 'Asia/Seoul' where proc_inst_id=$1`, [inst])
  await R.checkCases()
  assert.equal((await caseRow(c.id)).status, 'done')
  assert.deepEqual((await workOf(GARAM, c)).reason.rejected, { step: '검토', why })
  const [chip] = await q(`select content from pro_messages where kind='chip' and content->>'caseId'=$1 order by created_at desc limit 1`, [c.id])
  assert.match(chip.content.text, /^거부로 끝남/)
})

test('CF-I-12 갈래를 읽지 못하면 그렇다고 한다', LIMIT, async () => {
  await people()
  const c = await start('스테이플러 2개')
  const mapengine = { ...M, decisionOf: async () => { throw new Error('graph away') } }
  const w = (await W.workOf(GARAM, c.instances[0], {}, { mapengine })).work
  assert.deepEqual([w.state, w.ways, w.waysFailed], ['mine', null, true])
  // a split handed in with no way said, and one whose ways can't be read: nothing is handed in
  const t = (await workOf(GARAM, c)).todoId
  assert.equal((await code(E.submitTodo({ me: GARAM, todoId: t, values: { result: '확인' } }), 'decision')).status, 400)
  const g = G.graph(TENANT), kept = g.nodes
  g.nodes = null // the company graph does not answer
  const down = await E.submitTodo({ me: GARAM, todoId: t, values: {}, decision: { to: '구매 처리' } }).catch((e) => e)
  g.nodes = kept
  assert.equal(down.status, 503)
  assert.equal((await workOf(GARAM, c)).state, 'mine')
  assert.equal((await workOf(GARAM, c)).waysFailed, false)
  // its process is no longer on the map: no way to choose, so a plain step — its person can still finish their work
  await q(`update pro_po_cases set bundle='p:none' where id=$1`, [c.id])
  const gone = await workOf(GARAM, c)
  assert.deepEqual([gone.state, gone.waysFailed, gone.ways?.length || 0], ['mine', false, 0])
  await E.submitTodo({ me: GARAM, todoId: t, values: { result: '확인' } })
  assert.equal((await q('select status::text as s from todolist where id=$1', [t]))[0].s, 'DONE')
})

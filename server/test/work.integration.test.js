// 지금 단계 업무 화면 · 보드 목록 순서 · 프로젝트 묶음 — 실제 DB 위의 서버 동작(change process-board-first-workitem-view, server/lib/boards/work.js ·
// projects.js · service.js, design.md). 예제는 「클라우드 비용 점검(가상)」(server/scripts/costReviewDemo.mjs — 녹화 속 「비용 분석」 367일 건을 본뜬 가상
// 건들)과 「영업 관리(가상)」(salesBoardDemo.mjs). 엔진의 제출 · 다시 제출(lib/engine.js)과 모델(lib/llm.js)은 대역으로 받는다(엔진 · 모델이 없는 개발
// DB — 시험의 대역이지 앱의 판단이 아니다).
//   WI-I-01 보드 목록: 최근에 움직인 순(끝난 건도 움직임) · 같으면 진행 중 많은 순 · 볼 수 없는 건 · 버린 건은 세지 않음 · Classic 변환기의 「process.description」은 설명으로 보이지 않음
//   WI-I-02 내 차례 단계: 지시 · 에이전트 초안(체크포인트 판단 포함) · 체크포인트 · 앞 단계 산출물 탭 · 출력 양식 · 결정(양식의 고르기) · 다음 단계
//   WI-I-03 멈춘 건(끝났는데 넘어가지 않음): 까닭 not_advanced · 언제 끝났는지 · 다음(갈림길) · 관리자 · 참여자는 「다시 진행」, 관리자 아닌 사람은 「알리기」
//   WI-I-04 「다시 진행」 = 엔진의 다시 제출(그 단계, 낸 값 그대로) · 멈춘 건이 아니면 409 · 「알리기」 = 관리자마다 Home 카드 한 번
//   WI-I-05 다른 까닭: 에이전트 멈춤(다시 시도) · 하는 중 · 기다림 · 다른 사람 차례(이름) · 끝난 건 · 병렬 건은 고른 열의 단계
//   WI-I-06 대화로 초안 고치기: 모델의 값은 양식의 칸 · 보기만 · 두 줄이 건의 대화에 · 내 단계가 아니면 403 · 모델에 닿지 못하면 502 와 그 말
//   WI-I-07 프로젝트 묶음: 묶기 · 풀기(그 프로젝트 사람만) · 보드 · 목록 거르기 · 이름은 그 프로젝트 사람에게만 · 프로젝트 안에서 시작하면 묶임
//   WI-I-08 회사 경계 · 볼 수 없는 사람
//   WI-I-09 피드백 보내기(PO 12-25 피드백): 에이전트가 쓰는 단계는 Classic 피드백(todolist.feedback · FB_REQUESTED) · 없는 단계는 대화의 모델 · 내 단계만
//   WI-I-10 질문하기: 답만 · 아무것도 바뀌지 않음 · 두 줄이 건의 대화에
//   WI-I-11 버림: Classic 인스턴스 삭제(is_deleted) · 열린 단계 취소 · 보드에서 빠짐 · 관리자나 지금 단계를 맡은 사람만
//   WI-I-12 지도가 만든 스냅샷 정의(onto_…)로 도는 건은 지도 건 — 업무 화면은 열리되(process-board-map-bpmn D4) 버림 409 map · 다시 진행 없음(검증 B4-1)
// 데이터베이스가 없으면 건너뜀. 시험 회사 wi-it-<무작위>, 사람 · 회사는 지어낸 것. 끝나면 지움.
//   cd server && node --test --test-concurrency=1 test/work.integration.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `wi-it-${crypto.randomBytes(3).toString('hex')}`
const OTHER = `${TENANT}-x`
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `wi-other.localhost=${OTHER}`, PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_ONTOLOGY_BOLT_URL: '' })

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { withLang } = await import('../lib/lang.js')
const B = await import('../lib/boards/service.js')
const W = await import('../lib/boards/work.js')
const PJ = await import('../lib/boards/projects.js')
const C = await import('../scripts/costReviewDemo.mjs')
const S = await import('../scripts/salesBoardDemo.mjs')
const up = await q('select 1').then(() => true, () => false)
const table = up && await q(`select to_regclass('public.pro_instance_projects') as t`).then((r) => !!r[0]?.t, () => false)
const skip = up ? false : 'no database'

const person = (name) => ({ id: crypto.randomUUID(), email: `wi-${crypto.randomBytes(3).toString('hex')}@example.test`, name })
const ADMIN = person('권태오'), REQ = person('윤가람'), FIN = person('정하윤'), OTHERP = person('도윤서'), MATE = person('한지우'), OUT = person('바깥사람')
const SALES = person('문서진'), PRE = person('배하람'), SEC = person('최다온'), LEAD = person('오세린')
const T = (fn) => withTenant(TENANT, () => withLang('ko', fn))
const code = async (p, c) => { try { await p; assert.fail(`expected ${c}`) } catch (e) { assert.equal(e.code, c, e.message); return e } }
let CASES, SALES_CASES, PROJECT, PROJECT2
const inst = (k) => CASES.find((c) => c.key === k).inst
const calls = { resubmit: [], llm: [] }
const engine = { resubmitTodo: async (a) => { calls.resubmit.push(a); return { ok: true } }, instanceThread: (await import('../lib/engine.js')).instanceThread }

before(async () => {
  if (!up) return
  for (const t of [TENANT, OTHER]) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [t])
  for (const [u, admin] of [[ADMIN, true], [REQ, false], [FIN, false], [OTHERP, false], [MATE, false], [SALES, false], [PRE, false], [SEC, false], [LEAD, false]]) {
    await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [u.id, u.email, u.name, TENANT, admin])
    await q(`insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing`, [TENANT, u.id])
  }
  await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,true)`, [OUT.id, OUT.email, OUT.name, OTHER])
  await withTenant(TENANT, async () => {
    await S.seedSalesDefinition(q, TENANT)
    SALES_CASES = await S.seedSalesInstances(q, TENANT, { sales: SALES.id, presales: PRE.id, security: SEC.id, lead: LEAD.id })
    await C.seedCostDefinitions(q, TENANT)
    CASES = await C.seedCostInstances(q, TENANT, { requester: REQ.id, finance: FIN.id, other: OTHERP.id }, { orch: 'cost-demo-agent' })
  })
  ;[PROJECT] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project','12월 비용 절감(가상)') returning id::text as id`, [FIN.id])
  ;[PROJECT2] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project','다른 프로젝트(가상)') returning id::text as id`, [REQ.id])
})
after(async () => {
  if (up) {
    await C.removeCost(q, TENANT).catch(() => {})
    await S.removeSales(q, TENANT).catch(() => {})
    const people = [ADMIN, REQ, FIN, OTHERP, MATE, SALES, PRE, SEC, LEAD].map((p) => p.id)
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [people]).catch(() => {})
    await q('delete from pro_threads where user_id = any($1::uuid[])', [people]).catch(() => {})
    for (const t of [TENANT, OTHER]) {
      for (const sql of ['delete from pro_instance_projects where tenant_id=$1', 'delete from notifications where tenant_id=$1', 'delete from pro_team_members where tenant_id=$1', 'delete from users where tenant_id=$1', 'delete from tenants where id=$1']) await q(sql, [t]).catch(() => {})
    }
    await pool.end().catch(() => {})
  }
})

test('WI-I-01 · DG-01 보드 목록 — 최근에 움직인 순 · 끝난 건도 움직임 · process.description 은 설명이 아님', { skip }, () => T(async () => {
  const { boards } = await B.listBoards(ADMIN)
  const ids = boards.map((b) => b.id)
  // 비용 점검(6건, 3시간 전) > 영업(9건이지만 더 오래전) > (건 없음) 작은 정의 둘 — 작은 둘은 정의 순서(나중에 저장한 것이 앞)대로 뒤에
  assert.deepEqual(ids.slice(0, 2), [C.PID, S.PID])
  assert.equal(boards[0].open, 6)
  assert.equal(boards[1].open, 9)
  assert.ok(boards[0].last > 0 && boards[1].last > 0)
  for (const id of C.SMALL) assert.ok(ids.indexOf(id) > 1, id)
  const small = Object.fromEntries(boards.filter((b) => C.SMALL.includes(b.id)).map((b) => [b.id, b.description]))
  assert.equal(small[C.SMALL[0]], '', '변환기의 자리표시는 설명이 아님')
  assert.equal(small[C.SMALL[1]], '출장비를 영수증과 함께 정산한다(가상)', 'shortDescription 의 글')
  assert.ok(!boards.some((b) => b.description === 'process.description'))
  // 끝난 건만 최근에 움직인 보드가 위로 온다 — 그 건을 볼 수 없는 사람과 버린 건에는 움직임이 아니다
  const one = `${C.SMALL[0]}.${crypto.randomUUID()}`
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, start_date, end_date, updated_at)
           values ($1,'키보드 신청(가상)',$2,'COMPLETED',$3,$4,'{}', now() at time zone 'Asia/Seoul' - interval '1 day', now() at time zone 'Asia/Seoul', now())`, [one, C.SMALL[0], TENANT, [REQ.id]])
  try {
    const seen = (await B.listBoards(ADMIN)).boards
    assert.deepEqual(seen.slice(0, 3).map((b) => b.id), [C.SMALL[0], C.PID, S.PID])
    assert.deepEqual([seen[0].open, seen[0].cases], [0, 1]); assert.ok(seen[0].last > seen[1].last)
    assert.equal((await B.listBoards(REQ)).boards[0].id, C.SMALL[0])
    const fin = (await B.listBoards(FIN)).boards
    assert.equal(fin[0].id, C.PID); assert.equal(fin.find((b) => b.id === C.SMALL[0]).last, null)
    await q('update bpm_proc_inst set is_deleted=true where proc_inst_id=$1', [one])
    assert.equal((await B.listBoards(ADMIN)).boards[0].id, C.PID)
  } finally { await q('delete from bpm_proc_inst where proc_inst_id=$1', [one]) }
}))

test('WI-I-02 내 차례 — 지시 · 초안 · 체크포인트 · 입력 · 출력 · 결정 · 다음', { skip }, () => T(async () => {
  const { instance, work } = await W.workOf(FIN, inst('review_mine'), {}, { engine })
  assert.equal(work.state, 'mine')
  assert.equal(work.step.id, 'a_review')
  assert.equal(work.step.name, '담당자 확인')
  assert.match(work.step.instruction, /초과 원인/)
  assert.equal(work.reason.code, 'mine')
  assert.deepEqual(work.checkpoints, C.CHECKPOINTS)
  assert.match(work.draft.values.review, /기준 초과 102만 원/)
  assert.deepEqual(work.draft.check.checkpointCheck.unmet, [C.CHECKPOINTS[2]])
  assert.match(work.values.review, /기준 초과/, '출력 양식은 초안으로 열림')
  assert.deepEqual(work.choice, { field: 'action', options: [{ key: '승인', label: '승인' }, { key: '다시 분석', label: '다시 분석' }] })
  assert.deepEqual(work.form.fields.map((f) => f.key), ['review', 'action'])
  // 앞 단계 산출물 탭 — 낸 단계마다 하나, 최근 것부터, 양식의 칸 이름 · 순서대로(짧은 값도), 이 단계의 것은 아님
  assert.deepEqual(work.history.map((h) => h.name), ['비용 분석', '비용 수집', '점검 요청'])
  assert.deepEqual(work.history[0].fields.map((f) => [f.label, f.kind]), [['비용 분석 보고서', 'text'], ['기준 초과', 'text']])
  assert.match(work.history[0].fields[0].text, /102만 원 넘었어요/)
  assert.equal(work.history[0].fields[1].text, '예')
  assert.deepEqual(work.history[2].fields.map((f) => [f.label, f.text]), [['점검 대상 계정', '운영 계정(가상)'], ['기준 금액(만 원)', '500']])
  assert.equal(work.history[0].agent, true)
  assert.equal(work.history[2].agent, false)
  assert.ok(!work.history.some((h) => h.todoId === work.todoId))
  // 피드백은 이 단계를 쓰는 엔진의 에이전트에게(초안 단계) · 버림은 지금 단계를 맡은 사람
  assert.equal(work.agentWrites, true)
  assert.deepEqual(work.feedback, [])
  assert.equal(work.drafting, false)
  assert.equal(work.canDiscard, true)
  assert.equal(work.next[0].kind, 'gateway')
  assert.deepEqual(work.next[0].then.map((n) => n.name), ['팀 공유', '비용 분석'])
  assert.ok(work.since > 0)
  assert.equal(work.board, C.PID)
  assert.ok(instance.threadId && instance.inst.proc_inst_id === inst('review_mine'))
  assert.deepEqual(work.parallel, [{ key: 'a_review', name: '담당자 확인', mine: true }])
}))

test('WI-I-03 멈춘 건 — 끝났는데 다음으로 넘어가지 않음', { skip }, () => T(async () => {
  const id = inst('stuck')
  const a = await W.workOf(ADMIN, id, {}, { engine })
  assert.equal(a.work.state, 'view')
  assert.equal(a.work.step.name, '비용 분석')
  assert.equal(a.work.reason.code, 'not_advanced')
  const days = (Date.now() - a.work.reason.at) / 86400e3
  assert.ok(days > 8.5 && days < 9.5, `9일 전에 끝남 (${days})`)
  assert.equal(a.work.next[0].name, '비용 초과 여부 확인')
  assert.equal(a.work.next[0].kind, 'gateway')
  assert.deepEqual(a.work.actions, ['resend'], '관리자: 다시 진행')
  assert.match(a.work.output.analysis, /102만 원/, '그 단계가 낸 값')
  const r = await W.workOf(REQ, id, {}, { engine })
  assert.deepEqual(r.work.actions, ['resend', 'notify'], '참여자: 다시 진행 · 알리기')
}))

test('WI-I-04 다시 진행 = 엔진의 다시 제출 · 알리기 = 관리자 Home 카드', { skip }, () => T(async () => {
  const id = inst('stuck')
  const { work } = await W.workOf(REQ, id, {}, { engine })
  calls.resubmit.length = 0
  assert.deepEqual(await W.resend(REQ, work.todoId, { engine }), { ok: true })
  assert.equal(calls.resubmit.length, 1)
  assert.equal(calls.resubmit[0].todoId, work.todoId)
  assert.equal(calls.resubmit[0].me.id, REQ.id)
  // 멈춘 건이 아닌 단계(내 차례)를 다시 진행하려 하면 409
  const mine = await W.workOf(FIN, inst('review_mine'), {}, { engine })
  await code(W.resend(FIN, mine.work.todoId, { engine }), 'not_stuck')
  // 알리기 — 관리자마다 한 번(두 번 눌러도 한 장)
  const n1 = await W.notifyStuck(REQ, id, {}, { engine })
  assert.equal(n1.sent, 1)
  const n2 = await W.notifyStuck(REQ, id, {}, { engine })
  assert.equal(n2.sent, 0)
  const [card] = await q(`select title, url, type from notifications where tenant_id=$1 and user_id=$2 and type='process_stuck'`, [TENANT, ADMIN.id])
  assert.match(card.title, /12월 2주 · 개발 계정/)
  assert.equal(card.url, `/routines/${encodeURIComponent(id)}/work?step=a_analyze`)
  // 관리자는 알릴 사람이 아님
  await code(W.notifyStuck(ADMIN, id, {}, { engine }), 'not_stuck')
  // 엔진의 실제 다시 제출: completion 에 그 일(task_id)과 낸 값 그대로
  const sent = []
  const E = await import('../lib/engine.js')
  const { config } = await import('../config.js')
  const was = config.completionUrl
  const http = await import('node:http')
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d }); req.on('end', () => { sent.push(JSON.parse(b)); res.end('{"ok":true}') }) })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  config.completionUrl = `http://127.0.0.1:${srv.address().port}`
  try { await E.resubmitTodo({ me: REQ, todoId: work.todoId }) } finally { config.completionUrl = was; srv.close() }
  assert.equal(sent[0].input.task_id, work.todoId)
  assert.equal(sent[0].input.activity_id, 'a_analyze')
  assert.equal(sent[0].input.form_values[`${C.PID}_analyze_form`].over, '예')
}))

test('WI-I-05 다른 까닭 — 에이전트 멈춤 · 하는 중 · 기다림 · 다른 사람 차례 · 끝남 · 병렬', { skip }, () => T(async () => {
  const f = await W.workOf(REQ, inst('failed'), {}, { engine })
  assert.equal(f.work.reason.code, 'agent_failed')
  assert.deepEqual(f.work.actions, ['retry', 'notify'])
  assert.equal((await W.workOf(REQ, inst('running'), {}, { engine })).work.reason.code, 'agent_running')
  const qd = await W.workOf(REQ, inst('queued'), {}, { engine })
  assert.equal(qd.work.reason.code, 'agent_queued')
  assert.deepEqual(qd.work.holders, ['비용 분석 에이전트'])
  const o = await W.workOf(FIN, inst('review_other'), {}, { engine })
  assert.equal(o.work.reason.code, 'others')
  assert.deepEqual(o.work.holders, ['도윤서'])
  assert.deepEqual(o.work.actions, [])
  const d = await W.workOf(FIN, inst('done'), {}, { engine })
  assert.equal(d.work.state, 'closed')
  // 병렬 건 — 카드가 놓인 열(보안 검토)의 단계로, 그 단계의 사람에게는 내 차례
  const daon = SALES_CASES.find((x) => x.name.includes('다온물류')).inst
  const sec = await W.workOf(SEC, daon, { asked: 'a_security' }, { engine })
  assert.equal(sec.work.step.id, 'a_security')
  assert.equal(sec.work.state, 'mine')
  assert.deepEqual(sec.work.parallel.map((x) => x.key), ['a_demo', 'a_security'])
  // 묻지 않으면 내 할 일이 있는 단계
  assert.equal((await W.workOf(SEC, daon, {}, { engine })).work.step.id, 'a_security')
  assert.equal((await W.workOf(PRE, daon, {}, { engine })).work.step.id, 'a_demo')
  // 한 사람이 병렬 두 단계를 다 맡으면: 둘째 단계의 피드백 · 출력 고치기도 그 할 일의 단계로(화면의 첫 단계가 아니라)
  const tds = await q(`select id::text as id, activity_id, user_id from todolist where proc_inst_id=$1 and activity_id in ('a_demo','a_security')`, [daon])
  const demoT = tds.find((x) => x.activity_id === 'a_demo'), secT = tds.find((x) => x.activity_id === 'a_security')
  await q(`update todolist set user_id=$2 where id::text=$1`, [demoT.id, SEC.id])
  try {
    assert.equal((await W.workOf(SEC, daon, {}, { engine })).work.step.id, 'a_demo', '묻지 않으면 첫 내 단계')
    const llm = { chatJson: async () => ({ values: {}, note: '보안 항목을 봤어요.', met: [] }) }
    const fb = await W.feedback(SEC, secT.id, { text: '보안 항목을 더 자세히' }, { engine, llm })
    assert.equal(fb.via, 'model')
    assert.equal(fb.note, '보안 항목을 봤어요.')
  } finally {
    await q(`update todolist set user_id=$2 where id::text=$1`, [demoT.id, demoT.user_id])
  }
}))

test('WI-I-06 대화로 초안 고치기 — 양식의 칸 · 보기만, 두 줄이 건의 대화에', { skip }, () => T(async () => {
  const id = inst('review_mine')
  const { instance, work } = await W.workOf(FIN, id, {}, { engine })
  const llm = { chatJson: async (system, user) => {
    calls.llm.push(JSON.parse(user))
    return { values: { review: `${work.values.review}\n3) 절감 방안 — 시험 서버 야간 · 주말 중지(월 약 40만 원).`, action: '보류', hacked: 'x' }, note: '절감 방안을 더했어요.', met: [...C.CHECKPOINTS, '없는 기준'] }
  } }
  const r = await W.redraft(FIN, work.todoId, { ask: '절감 방안도 넣어 줘', values: { review: work.values.review } }, { engine, llm })
  assert.deepEqual(r.changed, ['review'], '고르기 칸의 보기가 아닌 값 · 양식에 없는 칸은 버림')
  assert.match(r.values.review, /절감 방안/)
  assert.equal(r.values.action, '승인')
  assert.equal(r.values.hacked, undefined)
  assert.deepEqual(r.met, C.CHECKPOINTS)
  const sent = calls.llm.at(-1)
  assert.equal(sent.said, '절감 방안도 넣어 줘')
  assert.deepEqual(sent.step.checkpoints, C.CHECKPOINTS)
  assert.match(sent.earlier, /비용 분석 보고서/)
  const msgs = await q(`select role, content->>'text' as text from pro_messages where thread_id=$1 order by created_at`, [instance.threadId])
  assert.deepEqual(msgs.slice(-2).map((m) => m.role), ['user', 'agent'])
  assert.equal(msgs.at(-2).text, '절감 방안도 넣어 줘')
  assert.match(msgs.at(-1).text, /절감 방안을 더했어요[\s\S]*고친 칸: 확인 의견/)
  // 내 단계가 아니면
  await code(W.redraft(REQ, work.todoId, { ask: '고쳐 줘' }, { engine, llm }), 'not_yours')
  await code(W.redraft(OTHERP, work.todoId, { ask: '고쳐 줘' }, { engine, llm }), 'forbidden')
  await code(W.redraft(FIN, work.todoId, { ask: '  ' }, { engine, llm }), 'empty')
  // 모델에 닿지 못하면 — 502 와 그 말이 대화에
  const down = { chatJson: async () => { throw new Error('fetch failed') } }
  await code(W.redraft(FIN, work.todoId, { ask: '다시' }, { engine, llm: down }), 'model')
  const [last] = await q(`select content->>'text' as text from pro_messages where thread_id=$1 order by created_at desc limit 1`, [instance.threadId])
  assert.match(last.text, /초안을 고치지 못했어요/)
}))

test('WI-I-07 프로젝트 묶음 — 묶기 · 거르기 · 이름은 그 프로젝트 사람에게만 · 안에서 시작하면 묶임', { skip: skip || (!table && 'no table 094') }, () => T(async () => {
  const id = inst('review_mine')
  const r = await W.setProject(FIN, id, PROJECT.id)
  assert.deepEqual(r.project, { id: PROJECT.id, title: '12월 비용 절감(가상)' })
  assert.deepEqual((await W.workOf(FIN, id, {}, { engine })).work.project, r.project)
  // 들어가 있지 않은 프로젝트에는 못 묶음 · 이름도 안 보임
  await code(W.setProject(FIN, id, PROJECT2.id), 'no_project')
  const asReq = await W.workOf(REQ, id, {}, { engine })
  assert.equal(asReq.work.project, null)
  assert.equal(asReq.work.linkedElsewhere, true)
  // 다른 프로젝트로 옮기기도 지금 묶인 프로젝트의 사람(또는 관리자)만 — 신청자는 자기 프로젝트로 덮어쓰지 못함
  await code(W.setProject(REQ, id, PROJECT2.id), 'not_member')
  assert.equal((await PJ.linksOf([id])).get(id), PROJECT.id)
  // 확인한 뒤 그사이 바뀌었으면 덮어쓰지 않음(두 사람이 같이 옮기기) — 확인한 묶음이 그대로일 때만 씀
  await code(PJ.setLink(FIN, id, PROJECT.id, 'manual', { was: null }), 'moved')
  await code(PJ.setLink(FIN, id, null, 'manual', { was: PROJECT2.id }), 'moved')
  assert.equal((await PJ.linksOf([id])).get(id), PROJECT.id)
  assert.equal((await PJ.setLink(FIN, id, PROJECT.id, 'manual', { was: PROJECT.id })).id, PROJECT.id)
  // 보드 · 목록 거르기
  const b = await B.getBoard(FIN, C.PID, { project: PROJECT.id })
  assert.deepEqual(b.cards.map((c) => c.id), [id])
  assert.deepEqual(b.project, { id: PROJECT.id, title: '12월 비용 절감(가상)' })
  const all = await B.getBoard(FIN, C.PID, {})
  assert.equal(all.cards.find((c) => c.id === id).project.title, '12월 비용 절감(가상)')
  assert.deepEqual(all.projects, [{ id: PROJECT.id, title: '12월 비용 절감(가상)' }])
  assert.equal((await B.getBoard(REQ, C.PID, {})).cards.find((c) => c.id === id).project, undefined)
  const hub = await B.listBoards(FIN, { project: PROJECT.id })
  assert.deepEqual(hub.boards.map((x) => [x.id, x.open, x.cases]), [[C.PID, 1, 1]])
  await code(B.listBoards(REQ, { project: PROJECT.id }), 'no_project')
  await code(B.getBoard(REQ, C.PID, { project: PROJECT.id }), 'no_project')
  // 풀기 — 그 프로젝트 사람(또는 관리자)만
  await code(W.setProject(REQ, id, null), 'not_member')
  assert.deepEqual(await W.setProject(FIN, id, null), { project: null })
  assert.equal((await PJ.linksOf([id])).size, 0)
  // 프로젝트 안에서 시작: 그 대화의 메시지(프로세스 카드)가 프로젝트 방이면 · projectId 를 주면
  const [m] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','process','{}') returning id::text as id`, [PROJECT.id])
  const s1 = await PJ.linkStarted(FIN, { instId: inst('queued'), messageId: m.id })
  assert.equal(s1.id, PROJECT.id)
  const [row] = await q(`select how, linked_by::text as by from pro_instance_projects where proc_inst_id=$1`, [inst('queued')])
  assert.deepEqual(row, { how: 'started', by: FIN.id })
  assert.equal((await PJ.linkStarted(REQ, { instId: inst('running'), projectId: PROJECT.id })), null, '들어가 있지 않으면 묶지 않고 시작은 그대로')
  assert.equal((await PJ.linkStarted(FIN, { instId: inst('running') })), null)
}))

test('WI-I-08 회사 경계 · 볼 수 없는 사람', { skip }, async () => {
  await withTenant(OTHER, () => withLang('ko', () => code(W.workOf(OUT, inst('review_mine'), {}, { engine }), 'not_found')))
  await T(() => code(W.workOf(MATE, inst('review_mine'), {}, { engine }), 'forbidden'))
  await T(() => code(W.workOf(MATE, 'nope.123', {}, { engine }), 'not_found'))
})

test('WI-I-09 피드백 보내기 — 에이전트 단계는 Classic 피드백(FB_REQUESTED) · 에이전트 없는 단계는 대화의 모델 · 내 단계만', { skip }, () => T(async () => {
  const id = inst('review_mine')
  const { instance, work } = await W.workOf(FIN, id, {}, { engine })
  const r = await W.feedback(FIN, work.todoId, { text: '절감 방안을 금액과 함께 넣어 주세요' }, { engine })
  assert.equal(r.via, 'agent')
  const [row] = await q(`select feedback, draft_status::text as ds, status::text as st from todolist where id::text=$1`, [work.todoId])
  assert.equal(row.ds, 'FB_REQUESTED', '에이전트 작업자가 다시 집는 상태(process-gpt-agent-sdk fetch_pending_task)')
  assert.equal(row.st, 'IN_PROGRESS')
  assert.equal(row.feedback.length, 1)
  assert.deepEqual(Object.keys(row.feedback[0]).sort(), ['content', 'time', 'user_id'], 'Classic AgentMonitor 와 같은 꼴')
  assert.equal(row.feedback[0].content, '절감 방안을 금액과 함께 넣어 주세요')
  assert.equal(row.feedback[0].user_id, FIN.id)
  const again = await W.workOf(FIN, id, {}, { engine })
  assert.equal(again.work.drafting, true, '다시 쓴 초안이 올 때까지 「쓰는 중」')
  assert.deepEqual(again.work.feedback.map((f) => f.text), ['절감 방안을 금액과 함께 넣어 주세요'])
  // 쓰는 중에는 또 보내지 않음(다른 작업자가 같이 집지 않게)
  await code(W.feedback(FIN, work.todoId, { text: '하나 더' }, { engine }), 'drafting')
  const msgs = await q(`select role, content->>'text' as text from pro_messages where thread_id=$1 order by created_at`, [instance.threadId])
  assert.equal(msgs.at(-2).text, '피드백 · 절감 방안을 금액과 함께 넣어 주세요')
  assert.match(msgs.at(-1).text, /에이전트에게 보냈어요/)
  // 에이전트가 다시 쓰고 끝냄(작업자 대역) → 쓰는 중이 아님
  await q(`update todolist set draft_status='COMPLETED' where id::text=$1`, [work.todoId])
  assert.equal((await W.workOf(FIN, id, {}, { engine })).work.drafting, false)
  // 에이전트가 없는 단계 — 대화의 모델이 화면의 출력을 고침(초안 고치기와 같은 길)
  await q(`update todolist set agent_mode=null where id::text=$1`, [work.todoId])
  const llm = { chatJson: async () => ({ values: { review: '고친 의견' }, note: '고쳤어요.', met: [] }) }
  const m = await W.feedback(FIN, work.todoId, { text: '짧게 줄여 주세요', values: { review: '긴 의견' } }, { engine, llm })
  assert.equal(m.via, 'model')
  assert.deepEqual(m.changed, ['review'])
  assert.equal(m.values.review, '고친 의견')
  await q(`update todolist set agent_mode='DRAFT', feedback=null where id::text=$1`, [work.todoId])
  // 승인(사람이 내는 제출)은 그 단계를 맡은 사람만 — 서버가 확인(화면에서 단추를 감추는 것만으로 끝내지 않음)
  const E = await import('../lib/engine.js')
  await E.assertCanSubmit(FIN, work.todoId)
  await assert.rejects(E.assertCanSubmit(REQ, work.todoId), (e) => e.status === 403)
  // 내 단계가 아니면 · 빈 글
  await code(W.feedback(REQ, work.todoId, { text: '고쳐 주세요' }, { engine }), 'not_yours')
  await code(W.feedback(FIN, work.todoId, { text: ' ' }, { engine }), 'empty')
}))

test('WI-I-10 질문하기 — 답만 · 아무것도 바뀌지 않음 · 두 줄이 건의 대화에 · 볼 수 있는 사람이면 누구나', { skip }, () => T(async () => {
  const id = inst('review_mine')
  const sent = []
  const llm = { chatJson: async (system, user) => { sent.push(JSON.parse(user)); return { answer: '데이터 전송이 +95%로 가장 크게 늘었어요.' } } }
  const [before] = await q(`select draft, output, status::text as st from todolist where proc_inst_id=$1 and activity_id='a_review'`, [id])
  const r = await W.ask(REQ, id, { text: '무엇이 가장 많이 늘었나요?' }, { engine, llm })
  assert.equal(r.answer, '데이터 전송이 +95%로 가장 크게 늘었어요.')
  assert.equal(sent[0].question, '무엇이 가장 많이 늘었나요?')
  assert.equal(sent[0].step.name, '담당자 확인')
  assert.match(sent[0].earlier, /비용 분석 보고서/)
  const [after] = await q(`select draft, output, status::text as st from todolist where proc_inst_id=$1 and activity_id='a_review'`, [id])
  assert.deepEqual(after, before, '질문은 재작업이 아님')
  const { instance } = await W.workOf(REQ, id, {}, { engine })
  const msgs = await q(`select role, content->>'text' as text from pro_messages where thread_id=$1 order by created_at`, [instance.threadId])
  assert.deepEqual(msgs.slice(-2).map((x) => [x.role, x.text]), [['user', '질문 · 무엇이 가장 많이 늘었나요?'], ['agent', '데이터 전송이 +95%로 가장 크게 늘었어요.']])
  await code(W.ask(MATE, id, { text: '왜요?' }, { engine, llm }), 'forbidden')
  await code(W.ask(REQ, id, { text: '' }, { engine, llm }), 'empty')
  await code(W.ask(REQ, id, { text: '다시' }, { engine, llm: { chatJson: async () => { throw new Error('fetch failed') } } }), 'model')
}))

test('WI-I-11 버림 — Classic 인스턴스 삭제(is_deleted) · 열린 단계 취소 · 보드에서 빠짐 · 관리자나 지금 단계를 맡은 사람만', { skip }, () => T(async () => {
  const id = inst('review_other')
  // 지켜보기만 하는 참여자 · 끝난 건은 못 버림
  await code(W.discard(REQ, id, {}, { engine }), 'not_allowed')
  await code(W.discard(ADMIN, inst('done'), {}, { engine }), 'not_allowed')
  const r = await W.discard(OTHERP, id, { reason: '같은 주를 두 번 올렸어요' }, { engine })
  assert.deepEqual(r, { ok: true, board: C.PID })
  const [i] = await q(`select is_deleted, deleted_at from bpm_proc_inst where proc_inst_id=$1`, [id])
  assert.equal(i.is_deleted, true)
  assert.ok(i.deleted_at)
  const { statusSql } = await import('../lib/enums.js')
  const open = await q(`select ${statusSql()} as st from todolist where proc_inst_id=$1 and ${statusSql()} not in ('DONE','CANCELLED')`, [id])
  assert.equal(open.length, 0, '열린 단계는 취소')
  const board = await B.getBoard(ADMIN, C.PID, {})
  assert.ok(!board.cards.some((c) => c.id === id), '보드에서 빠짐')
  // 버린 건을 주소로 다시 열면: 읽기만 — 다시 진행 · 피드백 · 알리기 · 다시 버림 · 프로젝트 묶기 모두 409 discarded
  const gone = await W.workOf(ADMIN, id, {}, { engine })
  assert.equal(gone.work.state, 'discarded')
  assert.equal(gone.work.reason.code, 'discarded')
  assert.deepEqual(gone.work.actions, [])
  assert.equal(gone.work.canDiscard, false)
  assert.ok(gone.work.history.length > 0, '앞 단계 산출물은 그대로 보임')
  const [rt] = await q(`select id::text as id from todolist where proc_inst_id=$1 and activity_id='a_review'`, [id])
  await code(W.resend(ADMIN, rt.id, { engine }), 'discarded')
  await code(W.feedback(OTHERP, rt.id, { text: '다시' }, { engine }), 'discarded')
  await code(W.notifyStuck(REQ, id, {}, { engine }), 'discarded')
  await code(W.discard(ADMIN, id, {}, { engine }), 'discarded')
  await code(W.setProject(ADMIN, id, null), 'discarded')
  // 승인(사람이 내는 제출 POST /todos/:id/submit)도 버린 건이면 409
  const E = await import('../lib/engine.js')
  await assert.rejects(E.assertCanSubmit(OTHERP, rt.id), (e) => e.status === 409 && e.code === 'discarded')
  // 관리자는 단계를 맡지 않아도
  assert.deepEqual(await W.discard(ADMIN, inst('failed'), {}, { engine }), { ok: true, board: C.PID })
  const { instance } = await W.workOf(OTHERP, id, {}, { engine }).catch(() => ({ instance: null }))
  if (instance) {
    const [m] = await q(`select content->>'text' as text from pro_messages where thread_id=$1 order by created_at desc limit 1`, [instance.threadId])
    assert.equal(m.text, '이 건을 버렸어요 — 까닭: 같은 주를 두 번 올렸어요')
  }
}))

test('WI-I-12 지도의 스냅샷 정의(onto_…)로 도는 건 — 업무 화면은 열림(D4 · process-board-map-bpmn) · 다시 진행 · 버림 없음 · 버림 409 map', { skip }, () => T(async () => {
  // (the cost definition copied as a snapshot the map made, and one case of it with its work items — removed at the end). The map moves
  // such a case itself (its own page · its sweep), so the screen opens — the step, what it handed in — without 「다시 진행」 or 「버림」.
  const SNAP = `onto_wi_${crypto.randomBytes(3).toString('hex')}`
  const id = `${SNAP}.${crypto.randomUUID()}`
  await q(`insert into proc_def (id, name, definition, bpmn, tenant_id) select $1, name, definition, bpmn, tenant_id from proc_def where id=$2 and tenant_id=$3`, [SNAP, C.PID, TENANT])
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, current_activity_ids, participants, tenant_id, start_date)
           select $1, proc_inst_name, $2, status, current_activity_ids, participants, tenant_id, start_date from bpm_proc_inst where proc_inst_id=$3`, [id, SNAP, inst('stuck')])
  await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date, agent_orch, agent_mode, updated_at)
           select gen_random_uuid(), tenant_id, user_id, username, $1, $1, $2, activity_id, activity_name, status, output, start_date, end_date, agent_orch, agent_mode, updated_at
           from todolist where proc_inst_id=$3`, [id, SNAP, inst('stuck')])
  try {
    const { work } = await W.workOf(ADMIN, id, { asked: 'a_analyze' }, { engine })
    assert.equal(work.state, 'view', '지도 건도 업무 화면이 열림')
    assert.equal(work.step.name, '비용 분석')
    assert.equal(work.reason.code, 'not_advanced')
    assert.deepEqual(work.actions, [], '다시 진행 없음 — 지도가 옮김')
    assert.equal(work.canDiscard, false)
    assert.equal(work.board, null, '스냅샷 정의는 보드가 아님')
    assert.equal(work.map.engine, 'bpm')
    await code(W.resend(ADMIN, work.todoId, { engine }), 'not_stuck')
    await code(W.discard(ADMIN, id, {}, { engine }), 'map')
    const [still] = await q('select coalesce(is_deleted,false) as gone from bpm_proc_inst where proc_inst_id=$1', [id])
    assert.equal(still.gone, false)
  } finally {
    await q('delete from todolist where proc_inst_id=$1', [id]).catch(() => {})
    await q('delete from bpm_proc_inst where proc_inst_id=$1', [id]).catch(() => {})
    await q('delete from proc_def where id=$1 and tenant_id=$2', [SNAP, TENANT]).catch(() => {})
  }
}))

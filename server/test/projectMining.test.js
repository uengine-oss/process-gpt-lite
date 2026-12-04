// 프로젝트 안의 일이 프로세스 마이닝의 재료가 된다(2026-12-04 녹화 지적 8 — 「이렇게 프로젝트 안에서 동작을 할 때, 이거는 일종의 프로세스로 나중에
// 정립할… 프로세스 마이닝에 좋은 하나의 한 턴이 되는 거지」 · 「여기에 새로 발견된 프로세스라고 해서 뭔가 뉴 해가지고 나오고」 · 「여기 프로젝트에서 직접
// 이 내용을 프로세스 마이닝으로 전달, 이렇게 말로 우리가 전달할 수도 있겠지」). 서버 lib/projectMining.js · lib/ontology/fresh.js, 화면
// src/components/ontology/fresh.js. 모델 · DB 없음 — 질의 함수 · 계획 · 제안 넣기는 시험의 것이다.
//   MN-U-01 일한 턴 → 사건: 끝낸 단계 순서대로(그 사람의 에이전트가 한 일), 시각은 턴 안에 차례로, 만든 파일은 형식만 마지막 단계에 — 요청 문장은 사건이
//           아니다(requestOf — 프로젝트 안에만)
//   MN-U-02 일한 턴만: 계획 없음 · 되물음 · 멈춤 · 가벼운 턴(파일 없이) · 끝낸 단계 없음 · 도구도 파일도 없음 → 사건 없음, 앞단이 못 읽은 계획은 사람의 첫 줄을 요청으로
//   MN-U-03 행: 출처는 표가 받으면 project, 아니면 agent_delegation + 참조의 표시(origin project, id 만) — 둘 다 프로젝트 행. 글은 단계 이름(세 라벨)뿐 —
//           instruction 없음, 까닭은 프로젝트 제목 없는 중립 문구, 파일은 형식만(이름 · 공개 주소 없음)
//   MN-U-04 표가 받는 출처: CHECK 정의에 'project' 가 있을 때만(출처 CHECK 가 없으면 아무거나), 읽지 못하면 받지 않는 것으로
//   MN-U-05 답마다 한 번: 같은 답의 행이 이미 있으면 쓰지 않고, 처음엔 단계 순서대로 쓴다(건의 잠금 안에서, 앞 행에서 잰 대기 시간, trigger 는 답 · 단계 번호)
//   MN-U-06 표가 그 사이 project 를 거절하면(23514) 그 행부터 허용된 출처 + 표시로 다시 쓴다
//   MN-U-07 새로 발견(서버): 지금 제안이고 14일 전엔 제안이 아니던 것만 fresh(루틴 · 채택 · 14일 전에도 제안 → 아님), 그 시각으로 한 번 읽는다
//   MN-U-08 새로 발견(화면): 이 사람이 열어 본 적 없는 fresh 제안만 「새로」, 사람마다 이 기기에 · 오래된 것부터 SEEN_MAX 넘으면 버림 · 깨진 값은 빈 것
//   MN-U-09 말로 보내기: 프로젝트 · 직접 적은 말 → 카드(보내는 중) → 계획(재료 kind project: 요청과 끝낸 단계 순서대로, 파일 카드는 그 턴에) → 제안 넣기(프로젝트마다
//           같은 키 · 띠 project) → 카드 applied
//   MN-U-10 말로 보내기를 하지 않는 때: 프로젝트가 아님 · 직접 적은 말이 아님 · 지도 연결 없음 · 보낼 일이 없음 → 안내 한 줄(카드 없음), 계획에 새 프로세스가
//           없거나 제안 넣기가 거절하면 카드 failed(까닭과 함께)
//   MN-U-11 라우터 도구 send_to_process_map: 이름 · ack 하나(뜻은 모델이 고른다 — 낱말 규칙 없음), 재료는 가장 최근 60줄
//   MN-U-12 보낸 프로세스는 채택 전엔 움직이지 않는다: 짝짓기 · 시작 카드 후보(events.js candidatesOf)에서 프로젝트에서 보낸 제안은 빠지고, 채택되면 들어간다
//   MN-U-13 제안 넣기의 문(editmap.js proposeGate): 관리자가 내린(gone) 것 → 409(관리자에게), 채택 · 관찰 → 409, 프로젝트에서 하루 5번 넘으면(다시 보내기도)
//           → 429 · 말로 만든 제안(from said)은 한도 없음
//   MN-U-14 근거(evidence.js handoverItem): 프로젝트 행은 출처 「프로젝트」, 그 프로젝트 주인이 아니면 단계 · 누가 · 요청을 감춘다(hidden), 주인에게는 그 단계가
//           답한 요청 문장(프로젝트의 메시지에서 읽은 것), 채팅 인계 행은 그대로
//   MN-U-15 순서(retime): 턴은 그 방의 앞 답 뒤에서 시작하고 단계는 그 시작부터 답까지 다시 펼친다(건의 차례는 답의 차례 — 쓴 차례와 상관없이)
//   MN-U-16 기록하는 턴(shouldRecord): 프로젝트에서 사람이 직접 한 요청만 — 프로젝트 아님 · 루틴(auto) · 서버가 지은 말(composed — 팀원 메시지 · 모은 갈래 ·
//           동료 질문의 답) · 넘겨받은 결과(handback) · 습관의 일 · 멈춤 · 배경 · 조용한 턴 · 구분선 · 스킬 턴은 아니다
//   MN-U-17 다시 돌린 답(「그래도 새로 하기」 — 같은 메시지, 새 답)도 따로 남는다: trigger 가 답으로 정해져 겹치지 않는다
//   MN-U-18 라우터 도구는 프로젝트 대화에서만 준다(agent.js routerToolOffered) — 메인 대화의 「지도에 넣어」는 process 의 create · edit_map 으로
//   MN-U-19 말로 보내기: 같은 프로젝트에서 빨리 두 번 → 둘째는 안내 한 줄(카드 하나 · 계획 한 번), 카드의 「어디서 보나」는 fresh 일 때만 「새로 발견」(fresh 값을 카드에),
//           장부 · 그래프 까닭에 프로젝트 제목을 넣지 않는다(중립 까닭 · 사람의 말만)
//   MN-U-20 지도의 출처 셈(build.js sourceCounts): 「프로젝트 N건」은 프로젝트(건) 수 — 덩어리로 셈한 건도 그 프로젝트로, 다른 출처는 사건 수
//   MN-U-21 이 건만의 낱말(privateWords — 데이터로 가림): 프로젝트 제목 · 회사 사람 · 고객 이름의 두 글자 이상 낱말, 회사가 일 이름에 이미 쓰는 낱말은 뺀다 —
//           단계 이름에서 그 낱말이 든 말을 빼고(남는 게 없으면 그 단계는 쓰지 않음), 프로젝트의 앞단 계획은 단계를 회사의 일 이름으로 짓게 한다
//   MN-U-22 말로 보내기: 계획의 새 프로세스 이름 · 설명 · 단계 · 역할에 이 건만의 낱말이 있으면 지도에 넣지 않고 카드 failed(그 낱말을 보여 줌)
//   MN-U-23 근거의 요청 문장(evidence.js projectRequests): 주인의 프로젝트 행만, 표시의 id 로 그 사람의 프로젝트 메시지에서(그 행의 건일 때만)
//   MN-U-24 보낸 제안은 보기 · 목록에 있고 시작하지 않는다(events.js listableOf · notStartable — 채팅의 시작은 안내 한 줄 + 지도 보기, 관찰 단계도)
// 사람 · 회사는 지어낸 것이다(한서윤, 문태오, 가람컨설팅, 온새미로 베이커리).
//   node --test test/projectMining.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

const PM = await import('../lib/projectMining.js')
const F = await import('../lib/ontology/fresh.js')
const S = await import('../../src/components/ontology/fresh.js')
const EV = await import('../lib/ontology/events.js')
const EM = await import('../lib/ontology/editmap.js')
const EVD = await import('../lib/ontology/evidence.js')
const B = await import('../lib/ontology/build.js')

const T0 = '2026-12-04T01:00:00.000Z'
const T1 = '2026-12-04T01:04:00.000Z'
const said = { id: 'u-1', created_at: T0, content: { text: '가람컨설팅 계약서 초안을 만들고 조항을 검토해서 보내 줘\n금액은 지난번과 같게' } }
const workPlan = (over = {}) => ({
  understood: '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일', tier: 'standard', source: 'front', state: 'done',
  steps: [{ id: 1, text: '계약서 초안 작성', state: 'done' }, { id: 2, text: '계약 조건 검토', state: 'done' }, { id: 3, text: '계약서 발송', state: 'done' }], ...over,
})
const answer = (plan = workPlan(), extra = {}) => ({ id: 'a-1', created_at: T1, content: { text: '보냈어요', plan, work: [{ tool: 'docs_create' }], ...extra } })

test('MN-U-01 일한 턴 → 끝낸 단계 순서대로(에이전트가 한 일), 시각은 턴 안에서 차례로, 파일은 형식만 마지막 단계에 — 요청 문장은 사건이 아니다', () => {
  const ev = PM.turnEvents({ said, answer: answer(), files: [{ name: '가람컨설팅_계약서.docx', url: '/f/1' }] })
  assert.ok(ev.every((e) => e.turn === 'a-1' && e.t0 === T0 && e.said === 'u-1'), '사건마다 그 답 · 사람의 메시지 · 턴의 시작')
  assert.deepEqual(ev.map((e) => [e.kind, e.label]), [['step', '계약서 초안 작성'], ['step', '계약 조건 검토'], ['step', '계약서 발송']], '요청 문장은 사건으로 남기지 않는다')
  assert.equal(ev.at(-1).at, T1, '마지막 단계는 답이 나온 때')
  assert.ok(ev[0].at > T0, '첫 단계는 사람이 말한 뒤')
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].at > ev[i - 1].at, '시각이 차례로')
  assert.deepEqual(ev.map((e) => [e.msg, e.step]), [['a-1', 1], ['a-1', 2], ['a-1', 3]])
  assert.deepEqual(ev.at(-1).files, [{ kind: 'docx' }], '파일은 형식만 — 이름(고객이 든)도 공개 주소도 남기지 않는다')
  assert.equal(ev[0].files, undefined)
  // what was asked: the front plan's sentence — kept in the project (the material of a send, the owner's evidence), not in an event
  assert.equal(PM.requestOf({ said, answer: answer() }), '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일')
  // a step left undone is not a step of the case
  const part = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '계약서 초안 작성', state: 'done' }, { text: '계약 조건 검토', state: 'todo' }] })) })
  assert.deepEqual(part.map((e) => e.label), ['계약서 초안 작성'])
})

test('MN-U-02 일한 턴만 — 계획 없음 · 되물음 · 멈춤 · 가벼운 턴 · 끝낸 단계 없음 · 도구도 파일도 없음은 사건이 없다', () => {
  assert.deepEqual(PM.turnEvents({ said, answer: { id: 'a', created_at: T1, content: { text: '네' } } }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ state: 'asked' })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ state: 'stopped' })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan(), { stopped: true }) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ tier: 'light' })) }), [], '가벼운 턴(아는 것으로 짧게 답함)')
  assert.equal(PM.turnEvents({ said, answer: answer(workPlan({ tier: 'light' })), files: [{ name: '표.xlsx' }] }).length, 3, '가벼운 턴이라도 파일을 만들었으면 일')
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '읽기', state: 'todo' }] })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan(), { work: [] }) }), [], '도구도 파일도 없음')
  assert.equal(PM.didWork({ plan: workPlan(), work: [{ tool: 'x' }] }), true)
  // 앞단 계획이 없던 턴(fallback): 요청은 사람이 적은 첫 줄
  assert.equal(PM.requestOf({ said, answer: answer(workPlan({ source: 'fallback' })) }), '가람컨설팅 계약서 초안을 만들고 조항을 검토해서 보내 줘')
})

const agent = { id: 'deepagents', name: '한서윤님의 에이전트', role: '에이전트' }
test('MN-U-03 행 — 단계 이름만(요청 문장 · 제목 · 파일 이름 없음), 출처는 project 또는 허용된 출처 + 표시, 누가 했는지는 그 사람의 에이전트', () => {
  const [step, step2] = PM.turnEvents({ said, answer: answer() })
  const r1 = PM.rowOf(step, { caseId: 'project:t1', threadId: 't1', agent, ok: false })
  const r2 = PM.rowOf(step2, { caseId: 'project:t1', threadId: 't1', agent, prev: { occurred_at: step.at }, ok: false })
  assert.equal(r1.source, 'agent_delegation', 'chat_handover 가 아니다 — 사람이 적은 다음 단계가 아니다')
  assert.equal(r1.is_explicit, false)
  // a step: its name is the activity — and the only words the row has (the request stays in the project)
  assert.deepEqual([r1.activity_label, r1.next_activity_label, r1.norm_activity_label, r1.instruction], ['계약서 초안 작성', '계약서 초안 작성', '계약서 초안 작성', null])
  assert.ok(!/가람|계약서 초안을 만들고/.test(JSON.stringify(r1)), '요청 문장 · 프로젝트 제목이 행에 없다')
  assert.equal(r1.reason, '프로젝트에서 한 일', '까닭은 중립 문구')
  assert.deepEqual([r1.from_user_id, r1.from_is_agent, r1.to_user_id, r1.to_is_agent, r1.to_role], ['deepagents', true, 'deepagents', true, '에이전트'])
  assert.equal(r1.from_user_name, '한서윤님의 에이전트')
  assert.equal(r1.case_id, 'project:t1')
  assert.deepEqual(r1.artifact_refs[0], { type: 'origin', origin: 'project', thread: 't1', msg: 'a-1', said: 'u-1', kind: 'step', step: 1 }, '표시는 id 만')
  assert.equal(r2.artifact_refs[0].step, 2)
  assert.ok(r2.latency > 0, '앞 행에서 잰 시간')
  assert.equal(r1.latency, null)
  assert.ok(PM.isProjectRow(r1) && PM.isProjectRow(r2), '표시로 프로젝트 행')
  assert.deepEqual(PM.originOf(r1), r1.artifact_refs[0])
  assert.equal(PM.rowOf(step, { caseId: 'project:t1', threadId: 't1', agent, ok: true }).source, 'project')
  // a file: its kind only — never its name (「가람컨설팅_계약서.docx」 names the customer) nor its link
  const last = PM.turnEvents({ said, answer: answer(), files: [{ name: '가람컨설팅_계약서.docx', url: 'https://files.example/public/1' }] }).at(-1)
  const r5 = PM.rowOf(last, { caseId: 'project:t1', threadId: 't1', agent, ok: false })
  assert.deepEqual(r5.artifact_refs.slice(1), [{ type: 'file', origin: 'project', kind: 'docx' }])
  assert.ok(!/http|가람|계약서\.docx/.test(JSON.stringify(r5.artifact_refs)), '이름 · 주소 없음')
  assert.equal(PM.fileRef({ name: 'README' }), null); assert.equal(PM.fileRef({ url: '/x' }), null); assert.deepEqual(PM.fileRef({ name: '표.XLSX' }), { kind: 'xlsx' })
  assert.ok(PM.isProjectRow({ source: 'project', artifact_refs: [] }))
  assert.ok(!PM.isProjectRow({ source: 'chat_handover', artifact_refs: [{ type: 'file', name: 'a' }] }))
  assert.equal(PM.caseOfProject('t1'), 'project:t1')
})

test('MN-U-04 표가 받는 출처 — CHECK 에 project 가 있을 때만', async () => {
  const old = "CHECK ((source = ANY (ARRAY['chat_handover'::text, 'agent_delegation'::text, 'todolist'::text])))"
  const next = "CHECK ((source = ANY (ARRAY['chat_handover'::text, 'agent_delegation'::text, 'todolist'::text, 'project'::text])))"
  assert.equal(PM.allowsSource([old]), false)
  assert.equal(PM.allowsSource([next]), true)
  assert.equal(PM.allowsSource(['CHECK ((latency >= 0))']), true, '출처 CHECK 가 없으면 아무거나')
  PM._resetSource()
  assert.equal(await PM.sourceAllowed(async () => [{ def: old }]), false)
  PM._resetSource()
  assert.equal(await PM.sourceAllowed(async () => [{ def: next }]), true)
  PM._resetSource()
  assert.equal(await PM.sourceAllowed(async () => { throw new Error('no table') }), false, '읽지 못하면 받지 않는 것으로')
  PM._resetSource()
})

// a fake query function: rows already there for the turn (had) · what the last row of the case was · INSERTs recorded
const fakeRun = ({ had = false, prev = null, refuse = false } = {}) => {
  const ins = []
  const run = async (sql, args) => {
    if (/^select 1 from handover_events/.test(sql)) return had ? [{ '?column?': 1 }] : []
    if (/^select occurred_at from handover_events/.test(sql)) return prev ? [prev] : []
    if (/^insert into handover_events/.test(sql)) {
      if (refuse && args[2] === 'project') throw Object.assign(new Error('new row violates check constraint "handover_events_source_check"'), { code: '23514' })
      ins.push(args); return []
    }
    throw new Error(`unexpected ${sql}`)
  }
  return { run, ins }
}
test('MN-U-05 턴마다 한 번 — 같은 턴의 행이 있으면 쓰지 않고, 처음엔 단계 순서대로, 건의 잠금 안에서', async () => {
  const ev = PM.turnEvents({ said, answer: answer() })
  const a = fakeRun()
  const locks = []
  const lock = async (key, fn) => { locks.push(key); return fn() }
  assert.equal(await PM.writeEvents('t1', ev, { agent }, { run: a.run, ok: false, lock }), 3)
  assert.deepEqual(locks.length, 1); assert.match(locks[0], /project:t1$/, '건마다 잠금 하나(읽고 쓰는 동안)')
  // argsOf: 2 source · 3 is_explicit · 4 from · 12 activity · 13 next · 14 norm · 15 instruction · 17 refs · 18 trigger · 19 occurred_at
  assert.deepEqual(a.ins.map((x) => [x[2], x[3], x[4], x[12], x[14], x[15]]), [
    ['agent_delegation', false, 'deepagents', '계약서 초안 작성', '계약서 초안 작성', null],
    ['agent_delegation', false, 'deepagents', '계약 조건 검토', '계약 조건 검토', null], ['agent_delegation', false, 'deepagents', '계약서 발송', '계약서 발송', null],
  ])
  assert.deepEqual(a.ins.map((x) => x[1]), Array(3).fill('project:t1'))
  assert.deepEqual(a.ins.map((x) => x[18]), ['a-1:1', 'a-1:2', 'a-1:3'], '답과 단계 번호가 행의 trigger — (방, 받는 이, trigger) 하나에 행 하나')
  assert.deepEqual(a.ins.map((x) => x[19]), ev.map((e) => e.at), '받은 시각 그대로')
  const b = fakeRun({ had: true })
  assert.equal(await PM.writeEvents('t1', ev, { agent }, { run: b.run, ok: false, lock }), 0)
  assert.equal(b.ins.length, 0, '같은 턴을 두 번 쓰지 않는다')
  assert.equal(await PM.writeEvents('t1', [], { agent }, { run: b.run, ok: false, lock }), 0)
  // the same turn written meanwhile (unique row per room · agent · trigger, 23505): stops there, no error
  let n = 0
  const race = async (sql, args) => { if (/^insert/.test(sql) && ++n === 2) throw Object.assign(new Error('duplicate key value violates unique constraint "uq_handover_events_agent_delegation"'), { code: '23505' }); return [] }
  assert.equal(await PM.writeEvents('t1', ev, { agent }, { run: race, ok: false, lock }), 1)
})

test('MN-U-06 표가 project 를 거절하면(23514) 허용된 출처 + 표시로 다시 쓴다', async () => {
  const ev = PM.turnEvents({ said, answer: answer() })
  const lock = async (key, fn) => fn()
  const a = fakeRun({ refuse: true })
  assert.equal(await PM.writeEvents('t1', ev, { agent }, { run: a.run, ok: true, lock }), 3)
  assert.deepEqual(a.ins.map((x) => x[2]), Array(3).fill('agent_delegation'))
  assert.ok(a.ins.every((x) => JSON.parse(x[17])[0].origin === 'project'), '참조에 프로젝트 표시')
  const c = fakeRun()
  assert.equal(await PM.writeEvents('t2', ev, { agent }, { run: c.run, ok: true, lock }), 3)
  assert.deepEqual([...new Set(c.ins.map((x) => x[2]))], ['project'], '받는 표에는 project 그대로')
  PM._resetSource()
})

test('MN-U-07 새로 발견(서버) — 지금 제안이고 14일 전엔 제안이 아니던 것만', async () => {
  const now = Date.parse('2026-12-04T00:00:00Z')
  const procs = [
    { key: 'said:project-a', status: 'suggested' }, // 14일 전엔 없었다
    { key: 'proc:b', status: 'suggested' }, // 14일 전엔 관찰 → 제안으로
    { key: 'proc:c', status: 'suggested' }, // 14일 전에도 제안
    { key: 'proc:d', status: 'adopted' },
    { key: 'r:e', status: 'suggested', kind: 'routine' },
  ]
  const asked = []
  const read = async (query, params, meta) => { asked.push(meta); return [{ key: 'proc:b', status: 'paused' }, { key: 'proc:c', status: 'suggested' }, { key: 'proc:d', status: 'suggested' }] }
  const out = await F.markFresh(procs, { now, read })
  assert.deepEqual(out.filter((p) => p.fresh).map((p) => p.key), ['said:project-a', 'proc:b'])
  assert.equal(asked.length, 1, '한 번 읽는다')
  assert.equal(asked[0].validAt, '2026-11-20T00:00:00.000Z', '14일 전')
  assert.equal(F.FRESH_DAYS, 14)
  assert.deepEqual([...F.freshKeys(procs, new Map())], ['said:project-a', 'proc:b', 'proc:c'])
})

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m } }
test('MN-U-08 새로 발견(화면) — 열어 본 적 없는 fresh 제안만, 사람마다 이 기기에', () => {
  const procs = [
    { key: 'said:project-a', status: 'suggested', fresh: true },
    { key: 'proc:b', status: 'suggested', fresh: true },
    { key: 'proc:c', status: 'suggested' },
    { key: 'proc:d', status: 'adopted', fresh: true },
    { key: 'r:e', status: 'suggested', fresh: true, kind: 'routine' },
  ]
  const st = memStore()
  assert.deepEqual(S.newOnes(procs, S.readSeen(st, 'u1')).map((p) => p.key), ['said:project-a', 'proc:b'])
  S.markSeen(st, 'u1', ['proc:b'])
  assert.deepEqual(S.newOnes(procs, S.readSeen(st, 'u1')).map((p) => p.key), ['said:project-a'])
  assert.deepEqual(S.newOnes(procs, S.readSeen(st, 'u2')).map((p) => p.key), ['said:project-a', 'proc:b'], '다른 사람은 따로')
  assert.equal(st.m.has('onto.seen.u1'), true)
  // the oldest go past SEEN_MAX; a key opened again moves to the newest
  const many = Array.from({ length: S.SEEN_MAX + 5 }, (_, i) => `k${i}`)
  S.markSeen(st, 'u3', many)
  const kept = S.readSeen(st, 'u3')
  assert.equal(kept.size, S.SEEN_MAX)
  assert.ok(!kept.has('k0') && kept.has(`k${S.SEEN_MAX + 4}`))
  st.setItem('onto.seen.u4', '{broken')
  assert.equal(S.readSeen(st, 'u4').size, 0, '깨진 값은 빈 것')
  assert.equal(S.readSeen(null, 'u4').size, 0)
  assert.equal(S.isNew({ key: 'x', status: 'suggested', fresh: true }, new Set(['x'])), false)
})

// ---------- 말로 보내기 ----------
const THREAD = 't-proj'
const rows = () => [
  { id: 'm1', role: 'user', kind: 'text', created_at: '2026-12-01T01:00:00Z', content: { text: '가람컨설팅 계약 요청 메일을 확인해 줘' } },
  { id: 'm2', role: 'agent', kind: 'text', created_at: '2026-12-01T01:02:00Z', content: { text: '확인했어요', plan: workPlan({ understood: '계약 요청 메일 확인', steps: [{ text: '계약 요청 확인', state: 'done' }] }), work: [{ tool: 'mail_read' }] } },
  { id: 'm3', role: 'user', kind: 'text', created_at: '2026-12-01T02:00:00Z', content: { text: '그럼 계약서 초안 만들어서 검토하고 보내 줘' } },
  { id: 'm4', role: 'agent', kind: 'text', created_at: '2026-12-01T02:06:00Z', content: { text: '보냈어요', plan: workPlan(), work: [{ tool: 'docs_create' }] } },
  { id: 'm5', role: 'agent', kind: 'file', created_at: '2026-12-01T02:06:01Z', content: { name: '계약서.docx', url: '/f/2' } },
  { id: 'm6', role: 'user', kind: 'text', created_at: '2026-12-01T03:00:00Z', content: { text: '고마워' } },
  { id: 'm7', role: 'agent', kind: 'text', created_at: '2026-12-01T03:00:05Z', content: { text: '네', plan: workPlan({ tier: 'light', steps: [{ text: '인사', state: 'done' }] }), work: [] } },
]
// the private words of 「가람컨설팅 계약」 in a company whose work names have 「계약」 (privateWordsOf — here given)
const WORDS = ['가람컨설팅', '한서윤']
const harness = ({ kind = 'project', plan = null, propose = null, enabled = true, list = rows, freshAnswer = true, words = WORDS } = {}) => {
  const posted = [], updated = [], calls = { plan: [], propose: [], words: [] }
  const deps = {
    thread: async () => ({ id: THREAD, kind, title: '가람컨설팅 계약' }),
    words: async (title) => { calls.words.push(title); return words },
    rows: async () => list(),
    post: async (u, t, role, k, content) => { const m = { id: `p${posted.length + 1}`, kind: k, content }; posted.push(m); return m },
    update: async (u, id, content) => { updated.push({ id, content }); return { id, content } },
    plan: async (u, args) => { calls.plan.push(args); return plan ? plan(args) : { scope: 'new', name: '계약 처리', ops: [{ op: 'new_process', args: { name: '계약 처리', steps: [{ name: '계약 요청 확인' }, { name: '계약서 초안 작성' }] } }], after: { tasks: [], edges: [] } } },
    propose: async (u, args) => { calls.propose.push(args); if (propose) return propose(args); return { proc: { key: args.key, name: '계약 처리' }, applied: [{ id: 'c1', op: 'new_process', label: '새 프로세스 「계약 처리」' }], suggested: true } },
    fresh: async (key) => { calls.fresh = (calls.fresh || []).concat(key); return freshAnswer },
    enabled, wait: true,
  }
  return { deps, posted, updated, calls }
}
const me = { id: 'u-han', email: 'pro-projmining-han@uengine.org' }

test('MN-U-09 말로 보내기 — 프로젝트의 요청 · 끝낸 단계(이 건만의 낱말 없이)로 계획 → 제안 넣기(프로젝트마다 같은 키, 띠 project) → 카드 applied', async () => {
  const h = harness()
  const card = await PM.sendByWords(me, { threadId: THREAD, said: '가람컨설팅 건 이 프로젝트 내용을 프로세스 지도로 보내 줘', own: true, tag: { conv: 'c9' } }, h.deps)
  assert.equal(card.kind, 'onto-edit')
  assert.deepEqual({ ...card.content, words: undefined }, { state: 'pending', words: undefined, proc: null, from: 'project', project: { id: THREAD, title: '가람컨설팅 계약' }, conv: 'c9' }, '카드는 주인의 대화에 — 제목을 보여 준다')
  assert.deepEqual(h.calls.words, ['가람컨설팅 계약'], '이 건만의 낱말은 프로젝트 제목에서 · 회사 사람 · 고객에서')
  const [args] = h.calls.plan
  assert.equal(args.materials.length, 1)
  const mat = args.materials[0]
  assert.equal(mat.kind, 'project'); assert.equal(mat.name, '이 프로젝트', '재료의 이름은 프로젝트 제목이 아니다')
  assert.deepEqual(mat.text.split('\n'), ['요청 1: 계약 요청 메일 확인', '  - 끝낸 단계: 계약 요청 확인', '요청 2: 계약서 초안을 만들고 조항을 검토한 뒤 보내는 일',
    '  - 끝낸 단계: 계약서 초안 작성', '  - 끝낸 단계: 계약 조건 검토', '  - 끝낸 단계: 계약서 발송'], '일한 턴만, 순서대로(인사 턴 없음)')
  assert.ok(args.words.startsWith('건 이 프로젝트 내용을 프로세스 지도로 보내 줘'), '사람의 말도 이 건만의 낱말 없이')
  assert.ok(!JSON.stringify(args).includes('가람컨설팅'), '모델에 프로젝트 제목 · 고객 이름이 가지 않는다')
  const [p] = h.calls.propose
  assert.equal(p.key, PM.processKeyOf(THREAD)); assert.match(p.key, /^said:project-[0-9a-f]{10}$/)
  assert.equal(p.band, 'project'); assert.equal(p.from, 'project')
  assert.equal(p.words, '건 이 프로젝트 내용을 프로세스 지도로 보내 줘', '장부 · 고친 기록에는 사람의 말만, 이 건만의 낱말 없이')
  assert.equal(p.reason, '프로젝트에서 보냄', '그래프 이력의 까닭은 중립 문구')
  assert.equal(p.ops[0].op, 'new_process')
  assert.equal(h.updated.length, 1)
  assert.equal(h.updated[0].id, card.id)
  assert.equal(h.updated[0].content.state, 'applied')
  assert.equal(h.updated[0].content.fresh, true, '「새로 발견」에 나오는지 카드에')
  assert.deepEqual(h.calls.fresh, [p.key])
  assert.equal(h.updated[0].content.applied.proc.key, p.key)
  assert.equal(h.updated[0].content.plan.name, '계약 처리', '이름은 모델이 지은 것')
  assert.equal(PM.processKeyOf(THREAD), p.key, '같은 프로젝트는 같은 키')
  assert.notEqual(PM.processKeyOf('t-other'), p.key)
  // a file card of a turn goes with that turn's answer (the light turn's would not make it a work turn here: it had none)
  const turns = PM.projectTurns([{ ...rows()[2] }, { ...rows()[3], made: [{ name: '계약서.docx' }] }])
  assert.equal(turns.length, 1); assert.equal(turns[0].steps.length, 3)
  // the request of a turn the front plan did not read: the person's first line, without the private words
  const fb = PM.projectTurns([rows()[0], { ...rows()[1], content: { ...rows()[1].content, plan: { ...rows()[1].content.plan, source: 'fallback' } } }], WORDS)
  assert.equal(fb[0].request, '계약 요청 메일을 확인해 줘')
})

test('MN-U-10 말로 보내기를 하지 않는 때 — 안내 한 줄 또는 카드 failed', async () => {
  const say = async (opts, words = '프로세스 마이닝으로 전달해', own = true) => { const h = harness(opts); await PM.sendByWords(me, { threadId: THREAD, said: words, own }, h.deps); return h }
  let h = await say({ kind: 'chat' })
  assert.equal(h.posted.length, 1); assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /프로젝트 안에서/)
  assert.equal(h.calls.plan.length, 0)
  h = await say({}, '프로세스 마이닝으로 전달해', false)
  assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /직접 적은 말/); assert.equal(h.calls.plan.length, 0)
  h = await say({ enabled: false })
  assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /연결되어 있지 않아/)
  h = await say({ list: () => rows().slice(5) })
  assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /아직 지도로 보낼 만한 일이 없어요/); assert.equal(h.calls.plan.length, 0)
  h = await say({ plan: () => ({ scope: 'new', ops: [], question: '어떤 일을 프로세스로 볼까요?' }) })
  assert.equal(h.posted[0].kind, 'onto-edit')
  assert.deepEqual(h.updated.map((u) => [u.content.state, u.content.error]), [['failed', '어떤 일을 프로세스로 볼까요?']])
  assert.equal(h.calls.propose.length, 0)
  h = await say({ propose: () => { throw Object.assign(new Error('이 프로젝트는 이미 「계약 처리」 프로세스로 지도에 보냈고, 지금은 채택 단계예요'), { status: 409 }) } })
  assert.deepEqual(h.updated.map((u) => u.content.state), ['failed'])
  assert.match(h.updated[0].content.error, /이미 「계약 처리」/)
})

test('MN-U-11 라우터 도구 send_to_process_map — ack 하나, 뜻은 모델이 고른다 · 재료는 가장 최근 60줄', () => {
  assert.equal(PM.ROUTER_TOOL.function.name, 'send_to_process_map')
  assert.deepEqual(PM.ROUTER_TOOL.function.parameters.required, ['ack'])
  const m = PM.materialOf([{ request: 'a', steps: Array(100).fill('b') }, { request: 'z', steps: ['마지막 단계'] }])
  const lines = m.text.split('\n')
  assert.equal(lines.length, 60, '재료는 60줄까지')
  assert.equal(lines.at(-1), '  - 끝낸 단계: 마지막 단계', '앞이 아니라 가장 최근 것을 남긴다')
  assert.equal(lines.at(-2), '요청 2: z')
})

// ---------- 검토 뒤 고친 것(2026-12-04) ----------
test('MN-U-12 보낸 프로세스는 채택 전엔 움직이지 않는다 — 짝짓기 · 시작 카드 후보에서 빠진다', () => {
  const procs = [
    { key: 'said:project-a', name: '계약 처리', status: 'suggested', band: 'project', kind: 'flow', cases: 0 },
    { key: 'proc:b', name: '견적', status: 'suggested', band: 'open', kind: 'flow', cases: 4 },
    { key: 'said:c', name: '휴가 신청', status: 'suggested', band: 'said', kind: 'flow', cases: 0 },
    { key: 'said:project-d', name: '교육 운영', status: 'adopted', band: 'project', kind: 'flow', cases: 0 },
    { key: 'proc:e', name: '정산', status: 'paused', band: 'paved', kind: 'flow', cases: 9 },
  ]
  assert.deepEqual(EV.candidatesOf(procs).map((p) => p.key), ['said:project-d', 'proc:b', 'said:c'], '프로젝트에서 보낸 제안만 빠지고, 채택된 것은 후보')
  assert.equal(EV.inertProcess(procs[0]), true)
  assert.equal(EV.inertProcess(procs[3]), false, '채택되면 움직인다')
  assert.equal(EV.inertProcess(procs[2]), false, '말로 만든 제안(관리자의 것)은 그대로')
  assert.equal(EV.inertProcess(null), false)
})

test('MN-U-13 제안 넣기의 문 — gone 409(관리자에게) · 채택/관찰 409 · 프로젝트에서 하루 5번 넘으면(다시 보내기도) 429', () => {
  const refuse = (args) => { try { EM.proposeGate(args); return null } catch (e) { return e } }
  let e = refuse({ was: { status: 'gone', name: '계약 처리' }, from: 'project' })
  assert.equal(e?.status, 409); assert.match(e.message, /관리자가 지도에서 내렸어요 — 다시 올리려면 관리자에게/)
  e = refuse({ was: { status: 'adopted', name: '계약 처리' }, from: 'project' })
  assert.equal(e?.status, 409); assert.match(e.message, /지금은 채택 단계/)
  e = refuse({ was: { status: 'paused', name: '계약 처리' }, from: 'project' })
  assert.equal(e?.status, 409); assert.match(e.message, /관찰 단계/)
  assert.equal(EM.PROJECT_SENDS_PER_DAY, 5)
  e = refuse({ was: null, from: 'project', sent: 5 })
  assert.equal(e?.status, 429); assert.match(e.message, /하루에 5번까지/)
  assert.equal(refuse({ was: null, from: 'project', sent: 4 }), null, '다섯째까지는 된다')
  assert.equal(refuse({ was: { status: 'suggested', name: '계약 처리' }, from: 'project', sent: 5 })?.status, 429, '다시 보내기(이미 제안)도 센다')
  assert.equal(refuse({ was: { status: 'suggested', name: '계약 처리' }, from: 'project', sent: 4 }), null)
  assert.equal(refuse({ was: null, from: 'said', sent: 99 }), null, '말로 만든 제안은 한도 없음')
})

test('MN-U-14 근거 — 프로젝트 행은 「프로젝트」, 주인이 아니면 단계 · 누가 · 요청을 감춘다, 요청 문장은 주인에게만 그 프로젝트의 메시지에서', () => {
  const ref = [{ type: 'origin', origin: 'project', thread: 't1', msg: 'a-1', said: 'u-1', kind: 'step', step: 1 }]
  const row = { id: 'h1', case_id: 'project:t1', occurred_at: T0, from_user_name: '한서윤님의 에이전트', to_user_name: '한서윤님의 에이전트', from_role: null, to_role: '에이전트',
    raw: '계약서 초안 작성', instruction: null, source: 'agent_delegation', artifact_refs: ref }
  const other = EVD.handoverItem({ ...row, mine: false, request: '가람컨설팅 계약서를 만들어 검토하는 일' })
  assert.equal(other.source, 'project')
  assert.equal(other.hidden, true)
  assert.deepEqual([other.raw, other.subject, other.from, other.to, other.text], [null, null, null, null, null], '다른 사람에게는 날짜 · 출처만')
  assert.ok(!JSON.stringify(other).includes('가람컨설팅') && !JSON.stringify(other).includes('한서윤'))
  const own = EVD.handoverItem({ ...row, mine: true, request: '가람컨설팅 계약서를 만들어 검토하는 일' })
  assert.equal(own.source, 'project'); assert.equal(own.hidden, undefined)
  assert.equal(own.raw, '계약서 초안 작성'); assert.equal(own.from.name, '한서윤님의 에이전트')
  assert.equal(own.subject, '가람컨설팅 계약서를 만들어 검토하는 일', '주인에게는 그 단계가 답한 요청')
  const hand = EVD.handoverItem({ ...row, case_id: 'room-9', source: 'chat_handover', artifact_refs: [], instruction: '평면도 그려 주세요', raw: '평면도 그려 주세요', mine: false })
  assert.equal(hand.source, 'handover'); assert.equal(hand.raw, '평면도 그려 주세요', '채팅 인계 행은 그대로'); assert.equal(hand.subject, '평면도 그려 주세요')
})

test('MN-U-15 순서 — 턴은 그 방의 앞 답 뒤에서 시작하고 단계는 그 시작부터 답까지 다시 펼친다(답의 차례), 쓴 차례와 상관없이', async () => {
  const ev = PM.turnEvents({ said, answer: answer() }) // 01:00 → 01:04
  assert.deepEqual(PM.retime(ev, null).map((e) => e.at), ev.map((e) => e.at), '앞 답이 없으면 그대로')
  assert.deepEqual(PM.retime(ev, '2026-12-04T00:30:00.000Z').map((e) => e.at), ev.map((e) => e.at), '앞 답이 이 턴의 말보다 이르면 그대로')
  // a re-run of this message whose answer (01:04) came after another answer (01:02): this turn starts after it, its steps spread to its answer
  const t = PM.retime(ev, '2026-12-04T01:02:00.000Z')
  assert.ok(t[0].at > '2026-12-04T01:02:00.000Z')
  assert.equal(t.at(-1).at, T1, '마지막 단계는 여전히 답이 나온 때')
  for (let i = 1; i < t.length; i++) assert.ok(t[i].at > t[i - 1].at, '차례로')
  const late = PM.retime(ev, '2026-12-04T02:00:00.000Z')
  assert.ok(late.every((e) => e.at > '2026-12-04T02:00:00.000Z'))
  for (let i = 1; i < late.length; i++) assert.ok(late[i].at > late[i - 1].at)
  // writeEvents writes the times it is given; the wait is measured from the case's row before the turn's first step
  const a = fakeRun({ prev: { occurred_at: '2026-12-04T01:02:00.000Z' } })
  assert.equal(await PM.writeEvents('t1', t, { agent }, { run: a.run, ok: false, lock: async (k, fn) => fn() }), 3)
  assert.deepEqual(a.ins.map((x) => x[19]), t.map((e) => e.at))
  assert.ok(a.ins[0][20] >= 0 && a.ins[0][20] < 120, '앞 행에서 잰 대기 시간')
})

test('MN-U-16 기록하는 턴 — 프로젝트에서 사람이 직접 한 요청만', () => {
  const base = { kind: 'project', msg: { id: 'a-1' }, tc: { said: '계약서 만들어 줘' }, ended: false, background: false, silent: false, divider: false, mode: '' }
  assert.equal(PM.shouldRecord(base), true)
  const not = {
    '프로젝트가 아닌 대화': { kind: 'chat' }, '답 없음': { msg: null }, '사람의 말 없음': { tc: {} },
    '루틴(auto)': { tc: { said: 'x', auto: true } }, '서버가 지은 말(팀원 메시지 · 모은 갈래 · 동료 질문의 답)': { tc: { said: 'x', composed: true } },
    '넘겨받은 결과(handback)': { tc: { said: 'x', composed: true, handback: { taskId: 'b1' } } }, '넘겨받은 결과만': { tc: { said: 'x', handback: { taskId: 'b1' } } },
    '습관의 일': { tc: { said: 'x', habitId: 'h1' } }, '받아들인 습관': { tc: { said: 'x', accepted: true } },
    '멈춤': { ended: true }, '배경': { background: true }, '조용한 턴': { silent: true }, '구분선': { divider: true }, '스킬 턴': { mode: 'skill' },
  }
  for (const [why, over] of Object.entries(not)) assert.equal(PM.shouldRecord({ ...base, ...over }), false, why)
  assert.equal(PM.shouldRecord(), false)
})

test('MN-U-17 다시 돌린 답(같은 메시지, 새 답)도 따로 남는다', async () => {
  const first = PM.turnEvents({ said, answer: answer() })
  const again = PM.turnEvents({ said, answer: { ...answer(), id: 'a-2', created_at: '2026-12-04T01:10:00.000Z' } })
  assert.equal(first[0].said, again[0].said, '같은 사람의 메시지')
  const t1 = first.map(PM.triggerOf), t2 = again.map(PM.triggerOf)
  assert.ok(t2.every((t) => !t1.includes(t)), 'trigger 는 답으로 — 겹치지 않는다')
  // the store: the first answer's rows are there; the re-run's are not → written
  const had = new Set(t1)
  const ins = []
  const run = async (sql, args) => {
    if (/^select 1 from handover_events/.test(sql)) return args[2].some((t) => had.has(t)) ? [{ '?column?': 1 }] : []
    if (/^select occurred_at/.test(sql)) return [{ occurred_at: first.at(-1).at }]
    if (/^insert/.test(sql)) { ins.push(args); return [] }
    throw new Error(sql)
  }
  const lock = async (k, fn) => fn()
  assert.equal(await PM.writeEvents('t1', first, { agent }, { run, ok: false, lock }), 0, '같은 답은 다시 쓰지 않는다')
  assert.equal(await PM.writeEvents('t1', again, { agent }, { run, ok: false, lock }), 3, '다시 돌린 답은 쓴다')
  assert.deepEqual(ins.map((x) => x[18]), ['a-2:1', 'a-2:2', 'a-2:3'])
})

test('MN-U-18 라우터 도구는 프로젝트 대화에서만', async () => {
  const A = await import('../lib/agent.js')
  const tool = (name) => ({ function: { name } })
  const offered = (o) => [PM.ROUTER_TOOL, tool('process'), tool('panel_record'), tool('send_mail')].filter(A.routerToolOffered(o)).map((t) => t.function.name)
  assert.deepEqual(offered({ inProject: false }), ['process'], '메인 대화: 「지도에 넣어」는 process(create · edit_map)')
  assert.deepEqual(offered({ inProject: true }), ['send_to_process_map', 'process'])
  assert.deepEqual(offered({ inProject: true, appHint: 'x', scenarios: true }), ['send_to_process_map', 'process', 'panel_record', 'send_mail'], '다른 도구의 조건은 그대로')
})

test('MN-U-19 말로 보내기 — 빨리 두 번이면 하나만, 카드는 fresh 일 때만 「새로 발견」', async () => {
  // two quick sends in the same project: the second is told the first is going (one card, one plan)
  let release
  const gate = new Promise((r) => { release = r })
  const h = harness({ plan: async () => { await gate; return { scope: 'new', name: '계약 처리', ops: [{ op: 'new_process', args: { name: '계약 처리', steps: [] } }] } } })
  h.deps.wait = false
  const one = await PM.sendByWords(me, { threadId: THREAD, said: '지도로 보내 줘', own: true }, h.deps)
  const two = await PM.sendByWords(me, { threadId: THREAD, said: '지도로 보내 줘', own: true }, h.deps)
  assert.equal(one.kind, 'onto-edit')
  assert.equal(two.kind, 'text'); assert.match(two.content.text, /보내는 중이에요/)
  release()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(h.calls.plan.length, 1)
  assert.equal(h.updated.at(-1).content.state, 'applied')
  assert.equal(PM._sending.size, 0, '끝나면 다시 보낼 수 있다')
  // another project is not held up meanwhile; and a failed send frees it too
  const f = harness({ propose: () => { throw Object.assign(new Error('x'), { status: 429 }) } })
  await PM.sendByWords(me, { threadId: THREAD, said: '지도로 보내 줘', own: true }, f.deps)
  assert.equal(PM._sending.size, 0)
  // not listed in 「새로 발견」 (a re-send of one suggested weeks ago): the card says so
  const n = harness({ freshAnswer: false })
  await PM.sendByWords(me, { threadId: THREAD, said: '지도로 다시 보내 줘', own: true }, n.deps)
  assert.equal(n.updated.at(-1).content.fresh, false)
})

test('MN-U-20 지도의 출처 셈 — 「프로젝트 N건」은 프로젝트 수(덩어리로 셈해도 그 프로젝트로)', () => {
  const evs = [
    ...Array(6).fill({ source: 'project', case: 'project:t1' }), ...Array(3).fill({ source: 'project', case: 'project:t2' }),
    // (a project's case counted as a chunk — streams.js caseLinks: still its own project)
    { source: 'project', case: 'stream:x', thread: 'project:t3' }, { source: 'project', case: 'stream:x', thread: 'project:t4' },
    { source: 'mail_history', case: 'm1' }, { source: 'mail_history', case: 'm1' }, { source: 'chat_handover', case: 'r1' },
  ]
  assert.deepEqual(B.sourceCounts(evs), { mail_history: 2, chat_handover: 1, project: 4 })
  assert.deepEqual(B.sourceCounts([]), {})
})


// ---------- 두 번째 검토 뒤 고친 것(2026-12-04) ----------
test('MN-U-21 이 건만의 낱말(데이터로 가림) — 프로젝트 제목 · 회사 사람 · 고객 이름의 낱말, 회사가 일 이름에 이미 쓰는 낱말은 빼고', async () => {
  const words = PM.privateWords({ title: '가람컨설팅 계약 갱신', people: ['한서윤', '문태오'], customers: ['온새미로 베이커리'], vocabulary: ['계약서 작성', '견적 보내기', '갱신 안내'] })
  assert.deepEqual(words, ['가람컨설팅', '한서윤', '문태오', '온새미로', '베이커리'], '「계약」 · 「갱신」은 회사의 일 이름에 있는 낱말 — 이 건의 것이 아니다')
  assert.deepEqual(PM.privateWords({ title: 'A 계약', vocabulary: [] }), ['계약'], '두 글자 미만은 낱말이 아니다 · 일 이름이 아직 없으면 제목의 낱말은 모두')
  // a word of a text that holds one (a particle after it, brackets around it)
  assert.deepEqual(PM.privateIn('「가람컨설팅」에 계약서 보내기 — 문태오 팀장 확인', words), ['가람컨설팅', '문태오'])
  assert.deepEqual(PM.privateIn('계약서 초안 작성', words), [])
  assert.equal(PM.withoutPrivate('가람컨설팅에 계약서 보내기', words), '계약서 보내기')
  assert.equal(PM.withoutPrivate('온새미로 베이커리', words), '', '남는 낱말이 없으면 빈 것 — 그 단계는 쓰지 않는다')
  assert.equal(PM.withoutPrivate('계약서 초안 작성', words), '계약서 초안 작성')
  const ev = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '가람컨설팅에 계약서 초안 보내기', state: 'done' }, { text: '온새미로 베이커리', state: 'done' }, { text: '문태오 팀장 검토 받기', state: 'done' }] })) })
  const kept = PM.scrubSteps(ev, words)
  assert.deepEqual(kept.map((e) => [e.label, e.step]), [['계약서 초안 보내기', 1], ['팀장 검토 받기', 3]], '빈 단계는 빠지고, 나머지는 번호(행의 trigger)를 지킨다')
  const withFile = PM.scrubSteps(PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '계약서 초안 작성', state: 'done' }, { text: '온새미로 베이커리', state: 'done' }] })), files: [{ name: 'a.docx' }] }), words)
  assert.deepEqual(withFile.map((e) => [e.label, e.files]), [['계약서 초안 작성', [{ kind: 'docx' }]]], '만든 파일은 쓰는 마지막 단계에')
  // read from the company's data: the people (profile name, else a username that is not an address), the customers, the task names
  const asked = []
  const read = async (sql, args) => {
    asked.push(sql.replace(/\s+/g, ' ').slice(0, 40))
    if (/from users/.test(sql)) return [{ name: '한서윤' }, { name: '문태오' }, { name: null }]
    if (/pro_mining_cases/.test(sql)) return [{ customer: '온새미로 베이커리' }]
    if (/pro_onto_labels/.test(sql)) return [{ task: '계약서 작성' }]
    throw new Error(sql)
  }
  assert.deepEqual(await PM.privateWordsOf('가람컨설팅 계약', read), ['가람컨설팅', '한서윤', '문태오', '온새미로', '베이커리'])
  assert.equal(asked.length, 3)
  // the mail mining's table missing (a company that never ran it): no customers, the rest still read
  const noCases = async (sql, args) => { if (/pro_mining_cases/.test(sql)) throw new Error('relation does not exist'); return read(sql, args) }
  assert.deepEqual(await PM.privateWordsOf('가람컨설팅 계약', noCases), ['가람컨설팅', '한서윤', '문태오'])
  // the front plan of a project asks for steps named as the company's work (lib/turnPlan.js) — a chat's plan is as it was
  const TP = await import('../lib/turnPlan.js')
  const sys = (project) => TP.frontMessages({ text: '가람컨설팅 계약서 만들어 줘', project })[0].content
  assert.match(sys(true), /In a project, name each step as the kind of work the company does again and again/)
  assert.doesNotMatch(sys(false), /In a project, name each step/)
})

test('MN-U-22 말로 보내기 — 계획의 이름 · 설명 · 단계 · 역할에 이 건만의 낱말이 있으면 보내지 않는다(그 낱말을 카드에)', async () => {
  const bad = (args) => ({ scope: 'new', name: args.name, ops: [{ op: 'new_process', args }] })
  const base = { name: '계약 처리', summary: '계약서를 만들어 보낸다', start: '계약서 초안 작성', steps: [{ name: '계약서 초안 작성', role: '영업' }, { name: '계약서 발송', role: '영업' }] }
  const cases = [
    [{ ...base, name: '가람컨설팅 계약 처리' }, '이름'],
    [{ ...base, summary: '가람컨설팅과의 계약서를 만들어 보낸다' }, '설명'],
    [{ ...base, steps: [{ name: '가람컨설팅 계약서 초안 작성', role: '영업' }, base.steps[1]] }, '단계'],
    [{ ...base, steps: [base.steps[0], { name: '계약서 발송', role: '한서윤' }] }, '역할'],
  ]
  for (const [args, where] of cases) {
    const h = harness({ plan: () => bad(args) })
    await PM.sendByWords(me, { threadId: THREAD, said: '지도로 보내 줘', own: true }, h.deps)
    assert.equal(h.calls.propose.length, 0, `${where}: 지도에 넣지 않는다`)
    assert.equal(h.updated.at(-1).content.state, 'failed', where)
    assert.match(h.updated.at(-1).content.error, /이 프로젝트만의 낱말\(「(가람컨설팅|한서윤)」\)/, where)
    assert.equal(PM._sending.size, 0)
  }
  assert.deepEqual(PM.planLeaks(base, WORDS), [])
  assert.deepEqual(PM.planLeaks({ ...base, name: '가람컨설팅 계약 처리' }, WORDS), ['가람컨설팅'])
  // the words of the person and the plan's words in the model's input carry none of them either (MN-U-09); and the model's words text says so
  assert.match(PM.wordsOf('보내 줘'), /고객 · 회사 · 사람 이름, 프로젝트 제목, 이번 건의 날짜 · 금액은 넣지 않는다/)
})

test('MN-U-23 근거의 요청 문장 — 주인의 프로젝트 행만, 표시의 id 로 그 프로젝트의 메시지에서 읽는다(다른 건 · 다른 사람의 것은 아님)', async () => {
  const U = (n) => `00000000-0000-4000-8000-00000000000${n}`
  const mark = (msg, saidId) => [{ type: 'origin', origin: 'project', thread: 't1', msg, said: saidId, kind: 'step', step: 1 }]
  const rows = [
    { id: 'h1', case_id: `project:${U(9)}`, source: 'agent_delegation', artifact_refs: mark(U(2), U(1)), mine: true },
    { id: 'h2', case_id: `project:${U(9)}`, source: 'agent_delegation', artifact_refs: mark(U(4), U(3)), mine: false },
    { id: 'h3', case_id: `project:${U(8)}`, source: 'agent_delegation', artifact_refs: mark(U(2), U(1)), mine: true },
    { id: 'h4', case_id: 'room-1', source: 'chat_handover', artifact_refs: [], mine: false },
  ]
  const asked = []
  const read = async (sql, args) => {
    asked.push(args)
    assert.match(sql, /t\.user_id::text = \$2 and t\.kind = 'project'/, '그 사람의 프로젝트 메시지만')
    return [
      { id: U(1), thread: U(9), content: { text: '가람컨설팅 계약서 만들어 줘' } },
      { id: U(2), thread: U(9), content: { plan: { source: 'front', understood: '가람컨설팅 계약서를 만드는 일' } } },
    ]
  }
  const out = await EVD.projectRequests({ id: 'u-han' }, rows, read)
  assert.deepEqual(asked, [[[U(2), U(1)], 'u-han']], '주인의 행의 id 만 묻는다')
  assert.equal(out[0].request, '가람컨설팅 계약서를 만드는 일')
  assert.equal(out[1].request, undefined, '주인이 아닌 행은 읽지 않는다')
  assert.equal(out[2].request, null, '메시지가 그 행의 건(프로젝트)의 것이 아니면 없음')
  assert.equal(out[3].request, undefined)
  assert.equal((await EVD.projectRequests({ id: 'u-han' }, [rows[1], rows[3]], async () => { throw new Error('not asked') })).length, 2, '주인의 행이 없으면 묻지 않는다')
})

test('MN-U-24 보낸 제안은 보이고 목록에 있지만 시작하지 않는다 — 채팅의 보기 · 목록 · 시작, 시작 경로(run.js startCase)의 문', async () => {
  const procs = [
    { key: 'said:project-a', name: '계약 처리', status: 'suggested', band: 'project', kind: 'flow', cases: 0, tasks: ['계약서 초안 작성'] },
    { key: 'proc:b', name: '견적', status: 'adopted', band: 'paved', kind: 'flow', cases: 4, tasks: ['견적서 작성'] },
    { key: 'proc:e', name: '정산', status: 'paused', band: 'paved', kind: 'flow', cases: 9 },
    { key: 'r:x', name: '주간 보고', status: 'suggested', kind: 'routine' },
  ]
  assert.deepEqual(EV.listableOf(procs).map((p) => p.key), ['proc:b', 'said:project-a'], '보기 · 목록에는 보낸 제안도')
  assert.deepEqual(EV.candidatesOf(procs).map((p) => p.key), ['proc:b'], '짝짓기 · 시작 카드에는 아님')
  assert.match(EV.notStartable(procs[0]), /관리자가 채택하기 전에는 시작하지 않아요/)
  assert.match(EV.notStartable(procs[2]), /관찰 단계라 새 건을 시작하지 않아요/)
  assert.equal(EV.notStartable(procs[1]), null); assert.equal(EV.notStartable(undefined), null)
  // the chat: 「계약 처리 시작해 줘」 on a sent one → said so, with the way to see it (no start card)
  const A = await import('../lib/agent.js')
  const out = []
  const add = async (u, t, role, kind, content) => { out.push({ kind, content }); return { id: `m${out.length}` } }
  await A._test.mapProcessTurn('u-han', 't-1', { intent: 'start', query: '계약 처리' }, '계약 처리 시작해 줘', EV.listableOf(procs), { pick: async () => procs[0], entry: async () => { throw new Error('not asked') }, add })
  assert.deepEqual(out.map((m) => m.kind), ['text', 'chip'])
  assert.match(out[0].content.text, /관리자가 채택하기 전에는 시작하지 않아요/)
  assert.equal(out[1].content.procMap, 'said:project-a')
  out.length = 0
  await A._test.mapProcessTurn('u-han', 't-1', { intent: 'view', query: '계약 처리' }, '계약 처리 보여 줘', EV.listableOf(procs), { pick: async () => procs[0], add })
  assert.deepEqual(out.map((m) => [m.kind, m.content.procMap]), [['chip', 'said:project-a']], '보기는 된다')
})

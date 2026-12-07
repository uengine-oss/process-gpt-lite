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
//   MN-U-21 이 건만의 낱말: 회사 사람 · 고객 이름(데이터), 제목 · 파일 이름의 낱말 가운데 모델이 이름으로 읽은 것 — 그 낱말이 든 단계는 통째로 쓰지 않고
//           (조각을 남기지 않음), 나머지는 번호를 지키며 파일은 쓰는 마지막 단계에, 프로젝트의 앞단 계획은 단계를 회사의 일 이름으로 짓게 한다
//   MN-U-22 말로 보내기: 계획의 새 프로세스 이름 · 설명 · 단계 · 역할 · 조건의 글에 이 건만의 낱말이 있으면 지도에 넣지 않고 카드 failed(그 낱말을 보여 줌)
//   MN-U-23 근거의 요청 문장(evidence.js projectRequests): 주인의 프로젝트 행만, 표시의 id 로 그 사람의 프로젝트 메시지에서(그 행의 건일 때만)
//   MN-U-24 보낸 제안은 보기 · 목록에 있고 시작하지 않는다(events.js listableOf · notStartable — 채팅의 시작은 안내 한 줄 + 지도 보기, 관찰 단계도)
//   MN-U-25 낱말 견주기(privateTerms · privateIn — 모양만): 띄어 쓴 이름(「가람 컨설팅」), 조사 붙은 제목 낱말의 마지막 음절 뺀 꼴(「가람컨설팅의」 →
//           「가람컨설팅」), 로마자 이름은 낱말 전체가 같을 때만(「Kim」 ≠ 「Kimchi」, 「ai」 ≠ 「email」), 고객 이름은 붙여 쓴 꼴도
//   MN-U-26 제목 · 파일 이름의 어느 낱말이 이름인지는 모델의 읽기(namesAmong — 문턱 0.5, 프로젝트마다 한 번 읽고 기억, 새 낱말만 더 읽음): 일 이름이 하나도
//           없는 회사에서 「견적 대응」 → 「견적서 작성」이 남는다, 읽기가 없으면 제목 · 파일 이름의 낱말은 모두 가린다(안전한 쪽), 회사의 다른 기록에 있다고
//           풀지 않는다(일 이름 테이블은 읽지 않음)
//   MN-U-27 파일의 형식은 마지막 점 뒤 영문 · 숫자 1~8자일 때만(「회의록 12.04 가람컨설팅」 → 없음)
//   MN-U-28 말로 보내기의 재료 · 말: 이름이 든 요청(앞단이 알아들은 말)은 빼고 「요청 n」만, 이름이 든 사람의 말은 우리 문구로 — 보낼 수 있는지(하루 한도 ·
//           관리자가 내린 것)는 모델보다 먼저 묻는다(거절이면 모델을 부르지 않음)
//   MN-U-29 잠금 안의 쓰기는 잠금의 연결로(writeEvents 가 잠금이 준 run 을 쓴다) · 행마다 savepoint · 실패한 기록은 한 번 더(나중에, 한 번만) ·
//           장부는 잠금의 트랜잭션 안에서 쓰고 실패를 숨기지 않는다 · 행의 표시에 그 사람(by)
//   MN-U-30 메일 마이닝이 고객 이름 대신 둔 「고객」 · 「Customer」(mining/recorder.js CUSTOMER_STAND_IN)는 이름이 아니다
//   MN-U-31 모델이 낱말 안의 이름을 짚는다(「가람컨설팅에서」 → 「가람컨설팅」, 「Acme사」 → 「Acme」 — 낱말 안에 있을 때만), 없으면 마지막 음절을 뺀 꼴
//   MN-U-32 맥의 파일 이름(NFD)도 같은 낱말 — 읽기 · 기억 · 견주기는 NFC
//   MN-U-33 이름 읽기의 프롬프트는 프로세스 찾기 스킬의 prompts/private-names.md
//   MN-U-34 데이터 · 제목에 없는 이름도 모델이 읽는다(단계 · 요청 · 사람의 말 · 계획의 글), 읽기가 없으면 보내지 않는다
//   MN-U-35 제목 · 파일 이름을 읽지 못하면(privateWordsOf read false) 보내지 않는다 — 단계마다 제목 낱말이 있어도 「보낼 일이 없다」가 아니라 「확인하지 못해」
//   MN-U-36 장부 줄은 id 를 돌려준다(returning id) — 다시 보내기가 내린 단계는 그 id 로 고친다(MN-I-14)
//   MN-U-37 말로 보내기는 재료에 들어갈 최근 줄만 읽는다(latestTurns — 60줄): 오래된 일이 많아도 최근 단계가 읽혀 재료에 든다
//   MN-U-38 이름 읽기의 기억은 작다 — 글이 아니라 해시, 0 · 1 · 이름만, 프로젝트마다 300조각 · 500 프로젝트, 가장 오래 안 쓴 것부터
//   MN-U-39 포크의 일생 → 사건(forkEvents, 2026-12-07 change project-process-preview): 다른 사람이 해 달라고 한 말에서 포크하면 「작업 맡기기」(그 말을 한
//           사람 · 그 말의 시각) 뒤 「작업 가져가기」(포크한 사람), 자기 말 · 메시지 없이는 가져가기만, 병합 요청 · 병합은 그 때마다 한 단계(트리거에 시각) —
//           단계 이름은 정해 둔 넷뿐
//   MN-U-40 사람 단계의 행(rowOf · personOf): 양쪽 다 그 사람(에이전트 아님), 역할 · agent_orch 는 비움(지도가 회사 역할을 읽는다), 표시에 포크 id —
//           writeEvents 는 사건마다 제 사람(ev.who)으로 쓴다
//   MN-U-41 맡긴 말 찾기(askedOf, 독립 검토 12-07): 사람의 말(글 · 문서)은 그 말, AI 답은 그 턴이 남긴 표시의 `said` → 없으면 그 답의 대화(conv)
//           안에서 앞선 사람의 말(다른 대화에서 끼어든 말은 아님), 칩 · 파일 카드에서 포크하면 맡김 없음. 읽기가 실패하면 기록하지 않고 던진다
//           (다시 시도 — 맡김이 사라지지 않게), 정해 둔 단계 이름은 지도의 이름 맞추기 표에 그대로 넣는다(fixLabels — 실패해도 기록은 한다)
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
  const r1 = PM.rowOf(step, { caseId: 'project:t1', threadId: 't1', agent, by: 'u-han', ok: false })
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
  assert.deepEqual(r1.artifact_refs[0], { type: 'origin', origin: 'project', thread: 't1', msg: 'a-1', said: 'u-1', kind: 'step', step: 1, by: 'u-han' }, '표시는 id 만(그 사람 by 도 id)')
  assert.equal(r2.artifact_refs[0].step, 2)
  assert.ok(r2.latency > 0, '앞 행에서 잰 시간')
  assert.equal(r1.latency, null)
  assert.ok(PM.isProjectRow(r1) && PM.isProjectRow(r2), '표시로 프로젝트 행')
  assert.deepEqual(PM.originOf(r1), r1.artifact_refs[0])
  assert.equal(r2.artifact_refs[0].by, undefined, '사람을 모르면 by 없음(건의 프로젝트로 가른다)')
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
    if (/^(savepoint|release savepoint|rollback to savepoint)/.test(sql)) return []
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
// the model's reading of names (projectMining.js askNames — the stand-in): table(text) → p, or {p, name}; else 0.05 (no name)
const reader = (table = () => null, log = null) => async ({ title, files, items }) => {
  if (log) log.push({ title, files, items })
  return Object.fromEntries(items.map((x) => { const v = table(x); return [x, typeof v === 'number' ? { p: v } : v || { p: 0.05 }] }))
}
const harness = ({ kind = 'project', plan = null, propose = null, enabled = true, list = rows, freshAnswer = true, words = WORDS, wordsRead = true, ask = reader() } = {}) => {
  const posted = [], updated = [], calls = { plan: [], propose: [], words: [] }
  const deps = {
    ask,
    thread: async () => ({ id: THREAD, kind, title: '가람컨설팅 계약' }),
    words: async (title) => { calls.words.push(title); return { terms: words, read: wordsRead } },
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
  assert.deepEqual(h.calls.words, [{ thread: THREAD, title: '가람컨설팅 계약' }], '이 건만의 낱말은 그 프로젝트의 제목 · 파일 이름에서, 회사 사람 · 고객에서')
  const [args] = h.calls.plan
  assert.equal(args.materials.length, 1)
  const mat = args.materials[0]
  assert.equal(mat.kind, 'project'); assert.equal(mat.name, '이 프로젝트', '재료의 이름은 프로젝트 제목이 아니다')
  assert.deepEqual(mat.text.split('\n'), ['요청 1: 계약 요청 메일 확인', '  - 끝낸 단계: 계약 요청 확인', '요청 2: 계약서 초안을 만들고 조항을 검토한 뒤 보내는 일',
    '  - 끝낸 단계: 계약서 초안 작성', '  - 끝낸 단계: 계약 조건 검토', '  - 끝낸 단계: 계약서 발송'], '일한 턴만, 순서대로(인사 턴 없음)')
  assert.ok(args.words.startsWith('이 프로젝트 내용을 프로세스 지도로 보내기\n'), '이름이 든 사람의 말은 모델에 가지 않는다 — 우리 문구로')
  assert.ok(!JSON.stringify(args).includes('가람컨설팅'), '모델에 프로젝트 제목 · 고객 이름이 가지 않는다')
  const [p] = h.calls.propose
  assert.equal(p.key, PM.processKeyOf(THREAD)); assert.match(p.key, /^said:project-[0-9a-f]{10}$/)
  assert.equal(p.band, 'project'); assert.equal(p.from, 'project')
  assert.equal(p.words, '', '이름이 든 사람의 말은 장부 · 고친 기록에도 없다(까닭은 중립 문구)')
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
  // the request of a turn the front plan did not read: the person's first line — it holds a name: left out, never cut into a fragment
  const fb = PM.projectTurns([rows()[0], { ...rows()[1], content: { ...rows()[1].content, plan: { ...rows()[1].content.plan, source: 'fallback' } } }], WORDS)
  assert.equal(fb[0].request, '')
  assert.deepEqual(fb[0].steps, ['계약 요청 확인'])
  assert.deepEqual(PM.materialOf(fb).text.split('\n'), ['요청 1', '  - 끝낸 단계: 계약 요청 확인'])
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
    if (/^(savepoint|release savepoint|rollback to savepoint)/.test(sql)) return []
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
test('MN-U-21 이 건만의 낱말 — 회사 사람 · 고객 이름, 제목 · 파일 이름에서 모델이 이름으로 읽은 낱말 — 그 낱말이 든 단계는 통째로 쓰지 않는다', async () => {
  const words = PM.privateTerms({ names: ['한서윤', '문태오', '온새미로 베이커리'], judged: ['가람컨설팅'] })
  assert.deepEqual(words, ['한서윤', '문태오', '온새미로베이커리', '온새미로', '베이커리', '가람컨설팅', '가람컨설'], '제목 · 파일의 낱말은 마지막 음절을 뺀 꼴도')
  assert.deepEqual(PM.privateIn('「가람컨설팅」에 계약서 보내기 — 문태오 팀장 확인', words), ['문태오', '가람컨설팅', '가람컨설'])
  assert.deepEqual(PM.privateIn('계약서 초안 작성', words), [])
  const ev = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '가람컨설팅에 계약서 초안 보내기', state: 'done' }, { text: '계약서 초안 작성', state: 'done' }, { text: '문태오 팀장 검토 받기', state: 'done' }, { text: '계약 조건 검토', state: 'done' }] })) })
  const kept = PM.scrubSteps(ev, words)
  assert.deepEqual(kept.map((e) => [e.label, e.step]), [['계약서 초안 작성', 2], ['계약 조건 검토', 4]], '낱말이 든 단계는 통째로 빠지고(조각 없음), 나머지는 번호(행의 trigger)를 지킨다')
  assert.ok(!kept.some((e) => /^계약서 초안 보내기$|^팀장 검토 받기$/.test(e.label)), '「가람컨설팅에 …」의 나머지 조각이 남지 않는다')
  const withFile = PM.scrubSteps(PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '계약서 초안 작성', state: 'done' }, { text: '온새미로 베이커리 납품', state: 'done' }] })), files: [{ name: 'a.docx' }] }), words)
  assert.deepEqual(withFile.map((e) => [e.label, e.files]), [['계약서 초안 작성', [{ kind: 'docx' }]]], '만든 파일은 쓰는 마지막 단계에')
  // read from the company's data: the people (profile name, else a username that is not an address), the customers, the project's files;
  // the title's and the files' words go to the model's reading (here: a stand-in) — the company's task names are not read at all
  const asked = []
  const read = async (sql, args) => {
    asked.push(sql.replace(/\s+/g, ' ').slice(0, 40))
    if (/from users/.test(sql)) return [{ name: '한서윤' }, { name: '문태오' }, { name: null }]
    if (/pro_mining_cases/.test(sql)) return [{ customer: '온새미로 베이커리' }]
    if (/from pro_messages/.test(sql)) return [{ name: '가람컨설팅_견적서_v2.xlsx' }]
    throw new Error(sql)
  }
  const reading = []
  const ask = reader((x) => (/가람/.test(x) ? 0.95 : null), reading)
  PM._readings.clear()
  const got = (await PM.privateWordsOf({ thread: 't-21', title: '가람컨설팅 계약' }, { read, ask })).terms
  assert.deepEqual(got, ['한서윤', '문태오', '온새미로베이커리', '온새미로', '베이커리', '가람컨설팅', '가람컨설'])
  assert.equal(asked.length, 3)
  assert.ok(!asked.some((x) => /pro_onto_labels/.test(x)), '회사의 일 이름(다른 사람의 기록)으로 낱말을 풀지 않는다')
  assert.deepEqual(reading, [{ title: '가람컨설팅 계약', files: ['가람컨설팅_견적서_v2'], items: ['가람컨설팅', '계약', '견적서', 'v2'] }], '제목 · 파일 이름의 낱말을 한 번에')
  // the mail mining's table missing (a company that never ran it): no customers, the rest still read
  const noCases = async (sql, args) => { if (/pro_mining_cases/.test(sql)) throw new Error('relation does not exist'); return read(sql, args) }
  assert.deepEqual((await PM.privateWordsOf({ thread: 't-21', title: '가람컨설팅 계약' }, { read: noCases, ask })).terms, ['한서윤', '문태오', '가람컨설팅', '가람컨설'])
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
    [{ ...base, ways: [{ from: '계약서 초안 작성', to: '계약서 발송', when: { text: '가람컨설팅이 승인하면' } }] }, '조건'],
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
  assert.deepEqual(PM.planLeaks({ ...base, name: '가람 컨설팅 계약 처리' }, WORDS), ['가람컨설팅'], '띄어 써도')
  assert.deepEqual(PM.planLeaks({ ...base, ways: [{ from: 'a', to: 'b', when: { text: '가람컨설팅이 승인하면' } }, { from: 'b', to: '끝', when: { amount: { op: 'gte', value: 100 } } }] }, WORDS), ['가람컨설팅'], '조건의 글도')
  assert.deepEqual(PM.planLeaks({ ...base, name: '가람', summary: '컨설팅 계약' }, WORDS), [], '글마다 따로 견준다(이름 끝과 설명 앞이 이어져 보이지 않는다)')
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

// ---------- 확인 검토 뒤 고친 것(2026-12-04) ----------
test('MN-U-25 낱말 견주기 — 띄어 쓴 이름, 조사 붙은 제목 낱말, 로마자 이름은 낱말 전체로, 고객 이름은 붙여 쓴 꼴도', () => {
  // the title 「가람컨설팅의 계약」: the model read 「가람컨설팅의」 as a name — its form without the last syllable counts too
  const t = PM.privateTerms({ judged: ['가람컨설팅의'] })
  assert.deepEqual(t, ['가람컨설팅의', '가람컨설팅'])
  assert.deepEqual(PM.privateIn('가람컨설팅 계약서 검토', t), ['가람컨설팅'], '조사 없이 쓴 단계')
  assert.deepEqual(PM.privateIn('가람 컨설팅에 견적서 발송', t), ['가람컨설팅'], '띄어 쓴 이름')
  assert.deepEqual(PM.privateIn('가람-컨설팅 회의', t), ['가람컨설팅'], '표시를 끼운 이름')
  assert.deepEqual(PM.privateIn('계약서 검토', t), [])
  // two syllables or fewer keep their form (「견적」 → no 「견」); words of one character are not words
  assert.deepEqual(PM.privateTerms({ judged: ['견적', 'A', '서윤'] }), ['견적', '서윤'])
  // names in the company's data: whole (without spaces) and word by word
  const c = PM.privateTerms({ names: ['온새미로 베이커리'] })
  assert.deepEqual(PM.privateIn('온새미로베이커리 납품 일정 확인', c), ['온새미로베이커리', '온새미로', '베이커리'])
  // a name of letters and digits: a whole run of them in the text, never part of a longer one
  const e = PM.privateTerms({ names: ['Kim', 'ai', 'QA'] })
  assert.deepEqual(e, ['kim', 'ai', 'qa'])
  assert.deepEqual(PM.privateIn('Kimchi 주문 처리', e), [], '「Kimchi」는 「Kim」이 아니다')
  assert.deepEqual(PM.privateIn('email 보내기 · 메일 대응', e), [], '「email」에 든 「ai」는 이름이 아니다')
  assert.deepEqual(PM.privateIn('Kim님께 견적서 발송', e), ['kim'], '한글 조사가 붙어도 로마자 낱말 전체')
  assert.deepEqual(PM.privateIn('QA 검토 · AI 요약', e), ['ai', 'qa'], '같은 낱말이면 가린다(그 사람 이름)')
  const g = PM.privateTerms({ names: ['Garam Consulting'] })
  assert.deepEqual(PM.privateIn('garamconsulting contract', g), ['garamconsulting'])
  assert.deepEqual(PM.privateIn('consultingfirm review', g), [], '로마자는 부분이 아니라 낱말 전체')
})

test('MN-U-26 제목의 어느 낱말이 이름인지는 모델이 읽는다 — 문턱 0.5, 프로젝트마다 한 번(기억), 읽기가 없으면 모두 가림', async () => {
  PM._readings.clear()
  const none = async () => []
  const read = async (sql) => (/from users/.test(sql) ? [{ name: '한서윤' }] : [])
  const calls = []
  const ask = (table) => async (arg) => { calls.push(arg.items); return Object.fromEntries(arg.items.map((w) => [w, { p: table[w] ?? 0.05 }])) }
  // a company with no task names at all (Lite only, no mail mining): 「견적 대응」 is ordinary work — the steps stay
  const t1 = (await PM.privateWordsOf({ thread: 't-견적', title: '견적 대응' }, { read, ask: ask({}) })).terms
  const ev = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '견적서 작성', state: 'done' }, { text: '견적 금액 검토', state: 'done' }] })) })
  assert.deepEqual(PM.scrubSteps(ev, t1).map((e) => e.label), ['견적서 작성', '견적 금액 검토'], '일 이름이 없는 회사에서도 「견적서 작성」이 남는다')
  assert.deepEqual(PM.planLeaks({ name: '견적 처리', steps: [{ name: '견적서 작성' }] }, t1), [], '모델이 지은 「견적 처리」도 거절하지 않는다')
  // one reading per project: asked again, nothing new → no call; a new file's word → only that word
  const before = calls.length
  await PM.privateWordsOf({ thread: 't-견적', title: '견적 대응' }, { read, ask: ask({}) })
  assert.equal(calls.length, before, '기억한 읽기')
  const withFile = async (sql) => (/from pro_messages/.test(sql) ? [{ name: '견적서_온새미로.xlsx' }] : read(sql))
  const t2 = (await PM.privateWordsOf({ thread: 't-견적', title: '견적 대응' }, { read: withFile, ask: ask({ 온새미로: 0.9 }) })).terms
  assert.deepEqual(calls.at(-1), ['견적서', '온새미로'], '새 낱말만 읽는다')
  assert.ok(PM.privateIn('온새미로 납품', t2).length && !PM.privateIn('견적서 작성', t2).length, '파일 이름에서 이름으로 읽은 낱말은 가린다')
  // a title with a company's name and a particle: the steps holding it, however spaced, are dropped whole
  const t3 = (await PM.privateWordsOf({ thread: 't-가람', title: '가람컨설팅의 계약' }, { read, ask: ask({ 가람컨설팅의: 0.95 }) })).terms
  const ev3 = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '가람컨설팅 계약서 검토', state: 'done' }, { text: '가람 컨설팅에 계약서 발송', state: 'done' }, { text: '계약서 초안 작성', state: 'done' }] })) })
  assert.deepEqual(PM.scrubSteps(ev3, t3).map((e) => e.label), ['계약서 초안 작성'])
  // at the bar a word is a name; under it, not
  PM._readings.clear()
  const bar = (await PM.privateWordsOf({ thread: 't-bar', title: '하늘정원 운영' }, { read: none, ask: ask({ 하늘정원: 0.5, 운영: 0.49 }) })).terms
  assert.deepEqual(bar, ['하늘정원', '하늘정'])
  // no reading (the model down, an answer that is not one): every word of the title and the file names — the safe side, not kept
  const down = async () => { throw new Error('LLM 503') }
  const downRead = await PM.privateWordsOf({ thread: 't-down', title: '견적 대응' }, { read: none, ask: down })
  assert.equal(downRead.read, false, '읽지 못한 것을 알린다 — 기록 · 보내기는 지금 하지 않는다(MN-U-35)')
  const safe = downRead.terms
  assert.deepEqual(safe, ['견적', '대응'])
  assert.deepEqual(PM.scrubSteps(ev, safe).map((e) => e.label), [], '읽기가 없으면 제목 낱말이 든 단계는 쓰지 않는다')
  assert.deepEqual((await PM.privateWordsOf({ thread: 't-down', title: '견적 대응' }, { read: none, ask: ask({}) })).terms, [], '실패는 기억하지 않는다 — 다음에 다시 읽는다')
  // a word the model left out of its answer: a name
  PM._readings.clear()
  assert.deepEqual((await PM.privateWordsOf({ thread: 't-miss', title: '견적 대응' }, { read: none, ask: async () => ({ 견적: { p: 0.02 } }) })).terms, ['대응'])
  // the reading's answer: for each item by its number, a probability 0..1 — anything else is no answer for that item
  const json = async () => ({ names: [{ i: 0, p: 0.1 }, { i: 1, p: '0.2' }, { i: 5, p: 0.9 }, { i: 2, p: 7 }] })
  assert.deepEqual(await PM.askNames({ title: '견적 대응', items: ['견적', '대응', '대충'] }, { json }), { 견적: { p: 0.1 } })
  await assert.rejects(PM.askNames({ title: 'x', items: ['ab'] }, { json: async () => ({ names: { ab: 0.1 } }) }), /did not weigh/)
  PM._readings.clear()
})

test('MN-U-27 파일의 형식은 마지막 점 뒤 영문 · 숫자 1~8자일 때만', () => {
  assert.deepEqual(PM.fileRef({ name: '계약서.docx' }), { kind: 'docx' })
  assert.deepEqual(PM.fileRef({ name: '도면.DXF' }), { kind: 'dxf' })
  assert.equal(PM.fileRef({ name: '회의록 12.04 가람컨설팅' }), null, '점 뒤가 이름이면 형식이 아니다')
  assert.equal(PM.fileRef({ name: '견적서.가람' }), null)
  assert.equal(PM.fileRef({ name: 'archive.verylongext' }), null, '9자 이상')
  assert.equal(PM.fileRef({ name: '.env' }), null, '이름 없는 점 파일')
  assert.equal(PM.fileRef({ name: '자료.' }), null)
})

test('MN-U-28 말로 보내기 — 이름이 든 요청은 「요청 n」만, 이름이 든 말은 우리 문구로, 보낼 수 있는지는 모델보다 먼저', async () => {
  // the front plan put the customer in what it understood (lib/turnPlan.js — names belong there): not in the material
  const list = () => [
    { id: 'x1', role: 'user', kind: 'text', created_at: '2026-12-01T01:00:00Z', content: { text: '견적서 만들어 줘' } },
    { id: 'x2', role: 'agent', kind: 'text', created_at: '2026-12-01T01:02:00Z', content: { text: '했어요', plan: workPlan({ understood: '가람컨설팅에 보낼 견적서를 만드는 일', steps: [{ text: '견적서 작성', state: 'done' }] }), work: [{ tool: 'docs_create' }] } },
  ]
  const h = harness({ list })
  await PM.sendByWords(me, { threadId: THREAD, said: '이 프로젝트를 지도로 보내 줘', own: true }, h.deps)
  assert.deepEqual(h.calls.plan[0].materials[0].text.split('\n'), ['요청 1', '  - 끝낸 단계: 견적서 작성'], '이름이 든 요청은 빼고(조각 없이)')
  assert.ok(h.calls.plan[0].words.startsWith('이 프로젝트를 지도로 보내 줘\n'), '이름이 없는 사람의 말은 그대로')
  assert.equal(h.calls.propose[0].words, '이 프로젝트를 지도로 보내 줘')
  // whether it may go in is asked before the model: refused → no plan (no model call), the card says why
  const r = harness()
  const asked = []
  r.deps.check = async (u, args) => { asked.push(args); throw Object.assign(new Error('프로젝트에서 프로세스 지도로 보내기는 하루에 5번까지 할 수 있어요 — 내일 다시 보내 주세요.'), { status: 429 }) }
  await PM.sendByWords(me, { threadId: THREAD, said: '지도로 보내 줘', own: true }, r.deps)
  assert.deepEqual(asked, [{ key: PM.processKeyOf(THREAD), from: 'project' }])
  assert.equal(r.calls.plan.length, 0, '모델을 부르지 않는다')
  assert.equal(r.calls.propose.length, 0)
  assert.equal(r.updated.at(-1).content.state, 'failed')
  assert.match(r.updated.at(-1).content.error, /하루에 5번까지/)
  assert.equal(PM._sending.size, 0)
  // the check itself (editmap.js proposeCheck): the same gate as proposeNew's, from the graph and the ledger
  await assert.rejects(EM.proposeCheck(me, { from: 'project' }, { count: async () => 5 }), (e) => e.status === 429)
  await EM.proposeCheck(me, { from: 'project' }, { count: async () => 4 })
  await EM.proposeCheck(me, { from: 'said' }, { count: async () => { throw new Error('not counted') } })
})

test('MN-U-29 잠금의 연결로 쓴다 · 행마다 savepoint · 실패한 기록은 한 번 더 · 장부는 그 트랜잭션에서', async () => {
  // writeEvents: the queries go to the run the lock gives (the connection that holds the lock), each insert inside a savepoint
  const ev = PM.turnEvents({ said, answer: answer() })
  const a = fakeRun()
  const sqls = []
  const traced = async (sql, args) => { sqls.push(sql.split(/\s+/).slice(0, 2).join(' ')); return a.run(sql, args) }
  let gotKey = null
  const lock = async (key, fn) => { gotKey = key; return fn(traced) }
  assert.equal(await PM.writeEvents('t1', ev, { agent, by: 'u-han' }, { ok: false, lock }), 3)
  assert.match(gotKey, /^project-mining:.+:project:t1$/)
  assert.equal(sqls.filter((x) => x === 'insert into').length, 3)
  assert.equal(sqls.filter((x) => x === 'savepoint pm_row').length, 3)
  assert.equal(sqls.filter((x) => x === 'release savepoint').length, 3)
  assert.ok(a.ins.every((x) => JSON.parse(x[17])[0].by === 'u-han'), '행의 표시에 그 사람')
  // 23514 inside the transaction: back to the savepoint, the row again with the allowed source
  const b = fakeRun({ refuse: true })
  const back = []
  const run2 = async (sql, args) => { if (/^rollback to savepoint/.test(sql)) back.push(sql); return b.run(sql, args) }
  assert.equal(await PM.writeEvents('t2', ev, { agent }, { ok: true, lock: async (k, fn) => fn(run2) }), 3)
  assert.equal(back.length, 1, '거절된 행만 savepoint 로 되돌린다')
  PM._resetSource()
  // a record that failed is tried once more later — once
  let n = 0
  const warn = console.warn
  console.warn = () => {}
  try {
    await PM.recordTurnSoon({ x: 1 }, { record: async () => { n++; throw Object.assign(new Error('busy'), { status: 503 }) }, retryMs: 5 })
    await new Promise((r) => setTimeout(r, 40))
    assert.equal(n, 2, '처음 한 번 + 나중에 한 번')
    let m = 0
    await PM.recordTurnSoon({ x: 1 }, { record: async () => { m++; return 3 }, retryMs: 5 })
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(m, 1, '되면 다시 하지 않는다')
  } finally { console.warn = warn }
  // the ledger: in the caller's transaction, its failure is the caller's (the day's limit counts the line)
  const R = await import('../lib/ontology/review.js')
  const lines = []
  await R.ledger({ id: 'u-han' }, 'ontology.edit', 's', { from: 'project' }, async (sql, args) => { lines.push(args[2]); return [] })
  assert.deepEqual(lines, ['ontology.edit'])
  await assert.rejects(R.ledger({ id: 'u-han' }, 'ontology.edit', 's', {}, async () => { throw new Error('db gone') }), /db gone/)
  // (proposeNew under the lock — the count, the correction row and the ledger line in the lock's transaction: MN-I-08 · MN-I-11)
})

// ---------- 다시 확인한 검토 뒤 고친 것(2026-12-04) ----------
test('MN-U-30 메일 마이닝이 고객 이름 대신 둔 「고객」 · 「Customer」는 이름이 아니다 — 「고객 요구사항 정리」 · 「고객 문의 처리」가 남는다', async () => {
  PM._readings.clear()
  const read = async (sql) => {
    if (/from users/.test(sql)) return [{ name: '한서윤' }]
    if (/pro_mining_cases/.test(sql)) return [{ customer: '고객' }, { customer: 'Customer' }, { customer: ' 고객 ' }, { customer: '온새미로 베이커리' }]
    return []
  }
  const t = (await PM.privateWordsOf({ thread: 't-30', title: '문의 대응' }, { read, ask: reader() })).terms
  assert.ok(!t.includes('고객') && !t.includes('customer'), '우리가 둔 자리표시는 이름이 아니다(지난 기록에 남은 것도)')
  assert.ok(t.includes('온새미로') && t.includes('한서윤'), '메일이 댄 고객 · 회사 사람은 그대로 가린다')
  const ev = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '고객 요구사항 정리', state: 'done' }, { text: '고객에게 회신', state: 'done' }, { text: 'Customer reply', state: 'done' }] })) })
  assert.deepEqual(PM.scrubSteps(ev, t).map((e) => e.label), ['고객 요구사항 정리', '고객에게 회신', 'Customer reply'])
  assert.deepEqual(PM.planLeaks({ name: '고객 문의 처리', steps: [{ name: '고객 문의 확인' }] }, t), [])
  assert.equal(PM.isStandIn('Customer'), true); assert.equal(PM.isStandIn('고객사'), false, '「고객사」는 우리 자리표시가 아니다')
  // sending 「고객 문의 처리」 goes through
  const h = harness({ words: t, plan: () => ({ scope: 'new', name: '고객 문의 처리', ops: [{ op: 'new_process', args: { name: '고객 문의 처리', steps: [{ name: '고객 문의 확인', role: '영업' }] } }] }) })
  await PM.sendByWords(me, { threadId: 't-30-send', said: '지도로 보내 줘', own: true }, h.deps)
  assert.equal(h.updated.at(-1).content.state, 'applied', h.updated.at(-1).content.error)
  PM._readings.clear()
})

test('MN-U-31 모델이 낱말 안의 이름을 짚는다 — 「가람컨설팅에서」 → 「가람컨설팅」, 「Acme사」 → 「Acme」(낱말 안에 있을 때만), 없으면 마지막 음절을 뺀 꼴', async () => {
  // the reading's name is taken only when the item holds it (spaces and marks aside)
  const json = async () => ({ names: [{ i: 0, p: 0.9, name: '가람컨설팅' }, { i: 1, p: 0.9, name: 'Acme' }, { i: 2, p: 0.9, name: '온새미로' }, { i: 3, p: 0.1, name: '' }] })
  assert.deepEqual(await PM.askNames({ items: ['가람컨설팅에서', 'acme사', '가람컨설팅으로', '견적'] }, { json }),
    { 가람컨설팅에서: { p: 0.9, name: '가람컨설팅' }, acme사: { p: 0.9, name: 'Acme' }, 가람컨설팅으로: { p: 0.9 }, 견적: { p: 0.1 } }, '낱말에 없는 이름(「온새미로」)은 받지 않는다')
  PM._readings.clear()
  const names = { 가람컨설팅에서: '가람컨설팅', 가람컨설팅에게: '가람컨설팅', 가람컨설팅으로: '가람컨설팅', 가람컨설팅까지: '가람컨설팅', 가람컨설팅부터: '가람컨설팅', 가람컨설팅과의: '가람컨설팅', acme사: 'Acme' }
  const ask = reader((x) => (names[x] ? { p: 0.9, name: names[x] } : null))
  const read = async () => []
  for (const title of ['가람컨설팅에서 받은 RFP 대응', '가람컨설팅에게 보낼 제안', '가람컨설팅으로 가는 견적', '가람컨설팅까지 납품', '가람컨설팅부터 받은 요청', '가람컨설팅과의 계약']) {
    const t = (await PM.privateWordsOf({ thread: `t-31-${title}`, title }, { read, ask })).terms
    assert.ok(t.includes('가람컨설팅'), title)
    assert.deepEqual(PM.privateIn('가람컨설팅 요구사항 정리', t), ['가람컨설팅'], `${title}: 조사가 두 음절이어도`)
    assert.deepEqual(PM.privateIn('요구사항 정리', t), [])
  }
  const a = (await PM.privateWordsOf({ thread: 't-31-acme', title: 'Acme사 견적 대응' }, { read, ask })).terms
  assert.ok(a.includes('acme'))
  assert.deepEqual(PM.privateIn('Acme 견적서 작성', a), ['acme'])
  assert.deepEqual(PM.privateIn('Acmesoft 견적서 작성', a), [], '로마자 이름은 낱말 전체로')
  // no name in the answer: the word and its form without the last syllable stand (the fallback)
  const t2 = (await PM.privateWordsOf({ thread: 't-31-fb', title: '가람컨설팅의 계약' }, { read, ask: reader((x) => (x === '가람컨설팅의' ? 0.9 : null)) })).terms
  assert.deepEqual(t2, ['가람컨설팅의', '가람컨설팅'])
  PM._readings.clear()
})

test('MN-U-32 맥의 파일 이름(NFD)도 같은 낱말 — 읽기 · 기억 · 견주기는 NFC 로', async () => {
  PM._readings.clear()
  const log = []
  const nfd = (s) => s.normalize('NFD')
  assert.notEqual(nfd('가람컨설팅'), '가람컨설팅')
  const read = async (sql) => (/from pro_messages/.test(sql) ? [{ name: nfd('가람컨설팅_견적서.xlsx') }] : [])
  const t = (await PM.privateWordsOf({ thread: 't-32', title: nfd('가람컨설팅 견적') }, { read, ask: reader((x) => (x === '가람컨설팅' ? 0.95 : null), log) })).terms
  assert.deepEqual(log[0].items, ['가람컨설팅', '견적', '견적서'], 'NFC 로 읽는다(같은 낱말은 한 번)')
  assert.ok([log[0].title, ...log[0].files, ...log[0].items].every((x) => x === x.normalize('NFC')))
  assert.ok(t.includes('가람컨설팅'))
  assert.deepEqual(PM.privateIn(nfd('가람컨설팅 견적서 발송'), t), ['가람컨설팅', '가람컨설'], 'NFD 로 쓴 글도')
  // the same project, its title in the other form: what was read is kept, no call
  await PM.privateWordsOf({ thread: 't-32', title: '가람컨설팅 견적' }, { read, ask: reader(() => null, log) })
  assert.equal(log.length, 1)
  // texts too (namedTexts): the same text in either form is one item
  const r = await PM.namedTexts({ thread: 't-32', title: '가람컨설팅 견적' }, [nfd('가람컨설팅 검토')], { ask: reader((x) => (/가람/.test(x) ? 0.9 : null), log) })
  assert.equal(r.holds('가람컨설팅 검토'), true)
  assert.equal(log.at(-1).items[0], '가람컨설팅 검토'.normalize('NFC'))
  PM._readings.clear()
})

test('MN-U-33 이름 읽기의 프롬프트는 프로세스 찾기 스킬에 있다(prompts/private-names.md)', async () => {
  const D = await import('../lib/ontology/discovery.js')
  const text = await D.prompt('private-names')
  assert.match(text, /\{"names": \[\{"i"/, '답의 형식(키 이름)')
  let system = null
  await PM.askNames({ title: 't', items: ['ab'] }, { json: async (sys, user) => { system = sys; assert.deepEqual(JSON.parse(user).items, [{ i: 0, text: 'ab' }]); return { names: [] } } })
  assert.equal(system, text, '코드에는 프롬프트 글이 없다 — 스킬의 것을 쓴다')
})

test('MN-U-34 데이터 · 제목에 없는 이름도 모델이 읽는다 — 단계 · 요청 · 사람의 말 · 계획의 글, 읽기가 없으면 보내지 않는다', async () => {
  // namedTexts: the texts read for names (here 「온새미로」 is in no company data and no title)
  const ask = reader((x) => (/온새미로/.test(x) ? { p: 0.9, name: '온새미로' } : null))
  PM._readings.clear()
  const r = await PM.namedTexts({ thread: 't-34', title: '견적 대응' }, ['온새미로 요구사항 정리', '견적서 작성', ''], { ask })
  assert.equal(r.read, true)
  assert.equal(r.holds('온새미로 요구사항 정리'), true); assert.equal(r.holds(' 견적서  작성 '), false)
  assert.deepEqual(r.names, ['온새미로'])
  const down = await PM.namedTexts({ thread: 't-34b', title: 'x' }, ['견적서 작성'], { ask: async () => { throw new Error('LLM 503') } })
  assert.equal(down.read, false); assert.equal(down.holds('견적서 작성'), true, '읽기가 없으면 모두 이름이 든 것으로')
  // a turn's steps: the one the model reads as holding a name is dropped whole (recordTurn — MN-I-13)
  const ev = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '온새미로 요구사항 정리', state: 'done' }, { text: '견적서 작성', state: 'done' }] })) })
  assert.deepEqual(PM.scrubSteps(ev, [], r.holds).map((e) => [e.label, e.step]), [['견적서 작성', 2]])
  // a send: the step, the request (what the front plan understood) and the person's words that hold one stay out of the model's input
  const list = () => [
    { id: 'y1', role: 'user', kind: 'text', created_at: '2026-12-01T01:00:00Z', content: { text: '견적서 만들어 줘' } },
    { id: 'y2', role: 'agent', kind: 'text', created_at: '2026-12-01T01:02:00Z', content: { text: '했어요', plan: workPlan({ understood: '온새미로에 보낼 견적서를 만드는 일', steps: [{ text: '온새미로 요구사항 정리', state: 'done' }, { text: '견적서 작성', state: 'done' }, { text: '견적 금액 검토', state: 'done' }] }), work: [{ tool: 'docs_create' }] } },
  ]
  const h = harness({ list, words: [], ask })
  await PM.sendByWords(me, { threadId: 't-34-send', said: '온새미로 건 지도로 보내 줘', own: true }, h.deps)
  assert.ok(!/온새미로/.test(JSON.stringify(h.calls.plan[0])), '모델에 그 이름이 가지 않는다')
  assert.deepEqual(h.calls.plan[0].materials[0].text.split('\n'), ['요청 1', '  - 끝낸 단계: 견적서 작성', '  - 끝낸 단계: 견적 금액 검토'])
  assert.ok(h.calls.plan[0].words.startsWith('이 프로젝트 내용을 프로세스 지도로 보내기\n'))
  assert.equal(h.calls.propose[0].words, '', '장부 · 고친 기록에도')
  // the plan's texts: a name the model put in them that the data does not know → not sent, the card names it
  const p = harness({ list, words: [], ask, plan: () => ({ scope: 'new', name: '견적 처리', ops: [{ op: 'new_process', args: { name: '견적 처리', summary: '온새미로 견적을 만든다', steps: [{ name: '견적서 작성', role: '영업' }] } }] }) })
  await PM.sendByWords(me, { threadId: 't-34-plan', said: '지도로 보내 줘', own: true }, p.deps)
  assert.equal(p.calls.propose.length, 0)
  assert.match(p.updated.at(-1).content.error, /「온새미로」/)
  // no reading: nothing goes — no plan, the card asks for a later try
  const d = harness({ list, words: [], ask: async () => { throw new Error('LLM 503') } })
  await PM.sendByWords(me, { threadId: 't-34-down', said: '지도로 보내 줘', own: true }, d.deps)
  assert.equal(d.calls.plan.length, 0, '모델에 아무것도 가지 않는다')
  assert.match(d.updated.at(-1).content.error, /확인하지 못해/)
  // every step holds one: nothing to send
  const all = harness({ list, words: [], ask: reader((x) => (/견적|온새미로/.test(x) ? 0.9 : null)) })
  await PM.sendByWords(me, { threadId: 't-34-all', said: '지도로 보내 줘', own: true }, all.deps)
  assert.equal(all.calls.plan.length, 0)
  assert.match(all.updated.at(-1).content.error, /남지 않았어요/)
  assert.equal(PM._sending.size, 0)
  PM._readings.clear()
})

// ---------- 마지막 확인 뒤 고친 것(2026-12-04) ----------
test('MN-U-35 제목 · 파일 이름을 읽지 못하면 보내지 않는다 — 단계마다 제목 낱말이 있어도 「보낼 일이 없다」가 아니라 「확인하지 못해」', async () => {
  PM._readings.clear()
  const list = () => [
    { id: 'z1', role: 'user', kind: 'text', created_at: '2026-12-01T01:00:00Z', content: { text: '견적서 다시 봐 줘' } },
    { id: 'z2', role: 'agent', kind: 'text', created_at: '2026-12-01T01:02:00Z', content: { text: '했어요', plan: workPlan({ understood: '견적서를 다시 검토하는 일', steps: [{ text: '견적서 재검토', state: 'done' }, { text: '견적 금액 확인', state: 'done' }] }), work: [{ tool: 'docs_create' }] } },
  ]
  // the model down: every word of the title 「견적 재검토」 is taken for a name (the safe side) and the reading says so
  const h = harness({ list, words: ['견적', '재검토'], wordsRead: false })
  const card = await PM.sendByWords(me, { threadId: 't-35', said: '지도로 보내 줘', own: true }, h.deps)
  assert.equal(card.kind, 'onto-edit', '안내 한 줄이 아니라 카드')
  assert.ok(!h.posted.some((m) => /보낼 만한 일이 없어요/.test(m.content?.text || '')))
  assert.equal(h.calls.plan.length, 0, '모델에 아무것도 가지 않는다')
  assert.equal(h.updated.at(-1).content.state, 'failed')
  assert.match(h.updated.at(-1).content.error, /확인하지 못해/)
  // the reading back: both steps go
  const ok = harness({ list, words: [], wordsRead: true })
  await PM.sendByWords(me, { threadId: 't-35b', said: '지도로 보내 줘', own: true }, ok.deps)
  assert.deepEqual(ok.calls.plan[0].materials[0].text.split('\n'), ['요청 1: 견적서를 다시 검토하는 일', '  - 끝낸 단계: 견적서 재검토', '  - 끝낸 단계: 견적 금액 확인'])
  // the recording side (recordTurn — 503 before any step is dropped, then a later try): MN-I-15
  assert.equal(PM._sending.size, 0)
  PM._readings.clear()
})

test('MN-U-36 장부 줄은 id 를 돌려준다 — 다시 보내기가 내린 단계는 그 id 로 고친다', async () => {
  const R = await import('../lib/ontology/review.js')
  let sql = ''
  assert.equal(await R.ledger({ id: 'u-han' }, 'ontology.edit', 's', { from: 'project' }, async (text) => { sql = text; return [{ id: 'line-1' }] }), 'line-1')
  assert.match(sql, /returning id/)
  assert.equal(await R.ledger({ id: 'u-han' }, 'ontology.edit', 's', {}, async () => []), null)
  // (proposeNew: `update … where id = $1` inside the lock's transaction, not by the batch in facts — MN-I-14)
})

test('MN-U-37 말로 보내기는 재료에 들어갈 최근 줄만 읽는다 — 오래된 일이 많아도 최근 단계가 읽혀 재료에 든다', async () => {
  // latestTurns: the latest turns whose lines fit in MATERIAL_LINES (the oldest of them may keep only its latest steps)
  const turns = Array.from({ length: 50 }, (_, i) => ({ request: `요청 ${i}`, steps: [`단계 ${i}-a`, `단계 ${i}-b`], at: i }))
  const last = PM.latestTurns(turns)
  assert.equal(PM.MATERIAL_LINES, 60)
  assert.ok(last.reduce((n, t) => n + 1 + t.steps.length, 0) <= 60)
  assert.equal(last.at(-1).request, '요청 49')
  assert.deepEqual(PM.latestTurns([{ request: 'r', steps: ['a', 'b', 'c', 'd'] }], 3), [{ request: 'r', steps: ['c', 'd'] }], '한 턴이 넘치면 그 턴의 최근 단계')
  assert.deepEqual(PM.latestTurns([], 60), [])
  // a project with many old turns (more texts than one reading takes): what is read is what the material holds — the newest steps
  PM._readings.clear()
  const list = () => turns.flatMap((t, i) => [
    { id: `o${i}u`, role: 'user', kind: 'text', created_at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(), content: { text: `일 ${i} 해 줘` } },
    { id: `o${i}a`, role: 'agent', kind: 'text', created_at: new Date(Date.UTC(2026, 11, 1, 0, i, 30)).toISOString(),
      content: { text: '했어요', plan: workPlan({ understood: `일 ${i}`, steps: t.steps.map((x) => ({ text: x, state: 'done' })) }), work: [{ tool: 'docs_create' }] } },
  ])
  const log = []
  // (a plan with no new process: only the material's reading is in the log — not the plan's texts read after it)
  const h = harness({ list, words: [], ask: reader(() => null, log), plan: () => ({ ops: [] }) })
  await PM.sendByWords(me, { threadId: 't-37', said: '지도로 보내 줘', own: true }, h.deps)
  const asked = log.flatMap((x) => x.items)
  assert.ok(asked.length <= 61, `읽은 글은 재료의 줄과 사람의 말뿐 (${asked.length})`)
  assert.ok(asked.includes('단계 49-b') && !asked.includes('단계 0-a'), '최근 단계를 읽고 오래된 것은 읽지 않는다')
  const text = h.calls.plan[0].materials[0].text
  assert.match(text, /단계 49-b/, '최근 단계가 재료에 든다(읽지 않아 이름으로 빠지지 않는다)')
  assert.ok(!/단계 0-a/.test(text))
  assert.equal(text.split('\n').length, asked.length - 1, '재료의 줄 = 읽은 글(사람의 말 빼고)')
  PM._readings.clear()
})

test('MN-U-38 이름 읽기의 기억은 작다 — 글이 아니라 해시, 0 · 1 · 이름만, 프로젝트마다 300조각 · 500 프로젝트', async () => {
  PM._readings.clear()
  const ask = reader((x) => (x.startsWith('가람') ? { p: 0.9, name: '가람컨설팅' } : x.startsWith('온새미로') ? 0.9 : null))
  await PM.namesAmong({ thread: 't-38', title: 'x', words: ['가람컨설팅에서', '온새미로', '견적서 작성'] }, { ask })
  const [kept] = [...PM._readings.values()]
  assert.deepEqual([...kept.values()].sort(), [0, 1, '가람컨설팅'].sort(), '이름을 적은 것 · 이름 · 이름 아님만')
  assert.ok([...kept.keys()].every((k) => k.length === 16 && !/[가-힣]/.test(k)), '글이 아니라 해시를 키로')
  const again = await PM.namesAmong({ thread: 't-38', title: 'x', words: ['가람컨설팅에서', '견적서 작성'] }, { ask: async () => { throw new Error('not asked') } })
  assert.deepEqual(again, { names: [{ word: '가람컨설팅에서', name: '가람컨설팅' }], read: true }, '기억한 것으로 답한다')
  // a project's items: at most 300, the least recently used going first (the ones asked now stay)
  for (let i = 0; i < 4; i++) await PM.namesAmong({ thread: 't-38', title: 'x', words: Array.from({ length: 100 }, (_, j) => `글 ${i}-${j}`) }, { ask })
  assert.ok(PM._readings.get([...PM._readings.keys()].find((k) => k.endsWith('|t-38'))).size <= 300)
  const late = await PM.namesAmong({ thread: 't-38', title: 'x', words: ['글 3-99'] }, { ask: async () => { throw new Error('not asked') } })
  assert.equal(late.read, true, '방금 읽은 것은 남아 있다')
  // projects: at most 500
  for (let i = 0; i < 510; i++) await PM.namesAmong({ thread: `t-38-${i}`, title: 'x', words: ['견적'] }, { ask })
  assert.ok(PM._readings.size <= 500)
  // the stand-in customer is one value, shared with the mail mining that writes it
  const { CUSTOMER_STAND_IN } = await import('../lib/mining/recorder.js')
  assert.ok(Object.values(CUSTOMER_STAND_IN).every((c) => PM.isStandIn(c)))
  PM._readings.clear()
})

test('MN-U-39 포크의 일생 → 사건: 맡김(남이 한 말에서만) · 가져감 · 병합 요청 · 병합, 트리거는 포크 · 단계(요청 · 병합은 시각까지)', () => {
  const fork = { id: 'f-1', created_at: '2026-12-07T01:00:00.000Z' }
  const owner = { agent: { id: 'u-owner', name: '한서윤', role: null, person: true }, by: 'u-owner' }
  const taker = { agent: { id: 'u-taeo', name: '문태오', role: null, person: true }, by: 'u-taeo' }
  const asked = { id: 'm-ask', at: '2026-12-07T00:58:00.000Z' }
  const take = PM.forkEvents('take', { fork, from: { id: 'm-ask' }, asked, handBy: owner, takeBy: taker })
  assert.deepEqual(take.map((e) => [e.label, e.step, PM.triggerOf(e), e.at, e.who.by, e.msg, e.said ?? null]), [
    ['작업 맡기기', 1, 'fork:f-1:1', asked.at, 'u-owner', 'm-ask', 'm-ask'], ['작업 가져가기', 2, 'fork:f-1:2', fork.created_at, 'u-taeo', 'm-ask', null]])
  assert.ok(take.every((e) => e.fork === 'f-1'))
  // 자기 말에서 · 메시지 없이: 가져가기만
  assert.deepEqual(PM.forkEvents('take', { fork, from: { id: 'm-ask' }, asked, handBy: taker, takeBy: taker }).map((e) => e.label), ['작업 가져가기'])
  assert.deepEqual(PM.forkEvents('take', { fork, takeBy: taker }).map((e) => [e.label, e.msg]), [['작업 가져가기', null]])
  // 시계가 어긋나도 가져가기는 맡김 뒤
  const early = PM.forkEvents('take', { fork: { id: 'f-1', created_at: '2026-12-07T00:50:00.000Z' }, from: { id: 'm-ask' }, asked, handBy: owner, takeBy: taker })
  assert.ok(new Date(early[1].at) > new Date(early[0].at))
  const at1 = '2026-12-07T02:00:00.000Z', at2 = '2026-12-07T03:00:00.000Z'
  const r1 = PM.forkEvents('request', { fork, by: taker, at: at1 })[0], r2 = PM.forkEvents('request', { fork, by: taker, at: at2 })[0]
  assert.deepEqual([r1.label, r1.step, r1.at], ['병합 요청', 3, at1])
  assert.notEqual(PM.triggerOf(r1), PM.triggerOf(r2), '거두고 다시 요청하면 한 단계 더')
  assert.equal(PM.triggerOf(r1), PM.triggerOf(PM.forkEvents('request', { fork, by: taker, at: at1 })[0]), '같은 요청은 같은 트리거')
  const m = PM.forkEvents('merge', { fork, by: owner, at: at2 })[0]
  assert.deepEqual([m.label, m.step, m.who.by], ['병합', 4, 'u-owner'])
  assert.deepEqual(PM.forkEvents('discard', { fork }), [], '버림 · 그 밖의 것은 단계가 아니다')
})

test('MN-U-40 사람 단계의 행 — 양쪽 다 그 사람, 역할 · 에이전트 칸은 비움, 표시에 포크 id, 사건마다 제 사람으로', async () => {
  const fork = { id: 'f-1', created_at: '2026-12-07T01:00:00.000Z' }
  const owner = { agent: { id: 'u-owner', name: '한서윤', role: null, person: true }, by: 'u-owner' }
  const taker = { agent: { id: 'u-taeo', name: '문태오', role: null, person: true }, by: 'u-taeo' }
  const [hand, take] = PM.forkEvents('take', { fork, from: { id: 'm-ask' }, asked: { id: 'm-ask', at: '2026-12-07T00:58:00.000Z' }, handBy: owner, takeBy: taker })
  const r = PM.rowOf(hand, { caseId: 'project:t1', threadId: 't1', agent: hand.who.agent, by: hand.who.by, ok: false })
  assert.deepEqual([r.from_user_id, r.from_user_name, r.from_is_agent, r.to_user_id, r.to_is_agent, r.to_role, r.agent_orch], ['u-owner', '한서윤', false, 'u-owner', false, null, null])
  assert.deepEqual([r.activity_label, r.instruction, r.reason], ['작업 맡기기', null, '프로젝트에서 한 일'])
  assert.deepEqual(PM.originOf(r), { type: 'origin', origin: 'project', thread: 't1', msg: 'm-ask', said: 'm-ask', kind: 'fork', step: 1, by: 'u-owner', fork: 'f-1' })
  assert.ok(PM.isProjectRow(r))
  // 에이전트 단계는 그대로(에이전트 · 역할 「에이전트」)
  const a = PM.rowOf(PM.turnEvents({ said, answer: answer() })[0], { caseId: 'project:t1', threadId: 't1', agent, by: 'u-han', ok: false })
  assert.deepEqual([a.from_is_agent, a.to_role, a.agent_orch], [true, '에이전트', 'deepagents'])
  // writeEvents: each event its own person
  const w = fakeRun()
  assert.equal(await PM.writeEvents('t1', [hand, take], {}, { run: w.run, ok: false, lock: async (k, fn) => fn() }), 2)
  assert.deepEqual(w.ins.map((x) => [x[4], x[6], x[12], x[18]]), [['u-owner', false, '작업 맡기기', 'fork:f-1:1'], ['u-taeo', false, '작업 가져가기', 'fork:f-1:2']])
})

test('MN-U-41 맡긴 말 찾기 — 사람의 말 · AI 답(그 턴의 표시 → 같은 대화) · 칩은 맡김 없음, 읽기 실패는 던진다, 정해 둔 이름은 이름 표에', async () => {
  const at = (m) => `2026-12-07T01:${String(m).padStart(2, '0')}:00.000Z`
  const msgs = {
    ask: { id: 'm-ask', role: 'user', kind: 'text', content: { by: { id: 'u-owner' }, conv: 'c1' }, created_at: at(1) },
    cut: { id: 'm-cut', role: 'user', kind: 'text', content: { by: { id: 'u-haram' }, conv: 'c2' }, created_at: at(2) },
    ans: { id: 'm-ans', role: 'agent', kind: 'text', content: { conv: 'c1' }, created_at: at(3) },
    chip: { id: 'm-chip', role: 'agent', kind: 'chip', content: {}, created_at: at(4) },
  }
  const thread = { id: 't1', user_id: 'u-owner' }
  // a stand-in for the database: the message by id; the recorded turn's mark; the latest person's line of the answer's conversation
  const reader = ({ recorded = null, fail = false } = {}) => async (sql, args) => {
    if (fail) throw new Error('database away')
    if (/from handover_events/.test(sql)) return recorded ? [{ artifact_refs: [{ type: 'origin', origin: 'project', msg: 'm-ans', said: recorded }] }] : []
    if (/where id=\$1 and thread_id=\$2/.test(sql)) return msgs[Object.keys(msgs).find((k) => msgs[k].id === args[0])] ? [msgs[Object.keys(msgs).find((k) => msgs[k].id === args[0])]] : []
    if (/order by created_at desc/.test(sql)) return Object.values(msgs).filter((m) => m.role === 'user' && (m.content.conv || '') === args[2] && m.created_at <= args[1]).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 1)
    return []
  }
  assert.deepEqual(await PM.askedOf(thread, 'm-ask', reader()), { id: 'm-ask', at: at(1), by: 'u-owner', from: { id: 'm-ask' } }, '사람의 말: 그 말')
  // AI 답: 그 턴이 남긴 표시의 said
  assert.equal((await PM.askedOf(thread, 'm-ans', reader({ recorded: 'm-ask' }))).by, 'u-owner')
  // 남긴 표시가 없으면 그 답의 대화(c1) 안에서 앞선 사람의 말 — 그사이 다른 대화(c2)에 끼어든 윤하람의 말이 아니다
  const fall = await PM.askedOf(thread, 'm-ans', reader())
  assert.deepEqual([fall.id, fall.by, fall.from.id], ['m-ask', 'u-owner', 'm-ans'])
  assert.equal(await PM.askedOf(thread, 'm-chip', reader()), null, '칩 · 파일 카드에서 포크: 맡김 없음')
  await assert.rejects(PM.askedOf(thread, 'm-ask', reader({ fail: true })), /database away/, '읽기 실패는 던진다')
  // recordFork: 읽기가 실패하면 아무것도 쓰지 않고 던진다(recordForkSoon 이 다시 시도), 정해 둔 이름은 이름 표에
  const wrote = []
  const named = []
  const fork = { id: 'f-1', user_id: 'u-taeo', from_message_id: 'm-ask', created_at: at(5) }
  await assert.rejects(PM.recordFork('take', { thread, fork, user: { id: 'u-taeo' } }, { write: async (t, ev) => wrote.push(ev), read: reader({ fail: true }), labels: async (ev) => named.push(ev) }))
  assert.deepEqual([wrote.length, named.length], [0, 0])
  const read = async (sql, args) => (/coalesce\(nullif\(pr\.name/.test(sql) ? [{ name: args[0] === 'u-owner' ? '한서윤' : '문태오' }] : reader()(sql, args))
  assert.equal(await PM.recordFork('take', { thread, fork, user: { id: 'u-taeo' } }, { write: async (t, ev) => { wrote.push(...ev); return ev.length }, read, labels: async () => { throw new Error('labels away') } }), 2, '이름 표에 못 넣어도 기록은 한다')
  assert.deepEqual(wrote.map((e) => [e.label, e.who.by]), [['작업 맡기기', 'u-owner'], ['작업 가져가기', 'u-taeo']])
  // fixLabels: 이름마다 한 줄, 이미 있는 이름은 그대로(do nothing), 일은 그 이름 자체
  const sqls = []
  await PM.fixLabels(wrote, async (sql, args) => { sqls.push([sql, args]); return [] })
  assert.deepEqual(sqls.map(([, a]) => [a[2]]), [['작업 맡기기'], ['작업 가져가기']])
  assert.ok(sqls.every(([sql]) => /on conflict \(tenant_id, raw_hash\) do nothing/.test(sql) && /\$3,\$3,'deliver','same'/.test(sql)))
})

// 맡긴 폴더의 작업본(fork.handover_id)은 맡기기 원천(ontology/handoverSource.js, project_handover)이 셈한다 — 포크 원천에서 또 세면 같은 일이 두 건이 된다
test('MN-U-42 맡긴 폴더의 작업본은 포크 원천에 쓰지 않는다(맡기기 원천이 셈함)', async () => {
  const thread = { id: 't-h', user_id: 'u-owner' }
  const fork = { id: 'f-h', user_id: 'u-taker', handover_id: 'h-1', from_message_id: 'm-1' }
  let wrote = 0, read = 0
  const deps = { write: async () => { wrote++; return 1 }, read: async () => { read++; return { rows: [] } }, labels: async () => {} }
  for (const what of ['take', 'request', 'merge']) {
    assert.equal(await PM.recordFork(what, { thread, fork, user: { id: 'u-taker' } }, deps), 0)
  }
  assert.equal(wrote, 0)
  assert.equal(read, 0)
})

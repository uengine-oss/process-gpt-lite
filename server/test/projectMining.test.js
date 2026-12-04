// 프로젝트 안의 일이 프로세스 마이닝의 재료가 된다(2026-12-04 녹화 지적 8 — 「이렇게 프로젝트 안에서 동작을 할 때, 이거는 일종의 프로세스로 나중에
// 정립할… 프로세스 마이닝에 좋은 하나의 한 턴이 되는 거지」 · 「여기에 새로 발견된 프로세스라고 해서 뭔가 뉴 해가지고 나오고」 · 「여기 프로젝트에서 직접
// 이 내용을 프로세스 마이닝으로 전달, 이렇게 말로 우리가 전달할 수도 있겠지」). 서버 lib/projectMining.js · lib/ontology/fresh.js, 화면
// src/components/ontology/fresh.js. 모델 · DB 없음 — 질의 함수 · 계획 · 제안 넣기는 시험의 것이다.
//   MN-U-01 일한 턴 → 사건: 사람의 요청(앞단 계획이 알아들은 말) 다음 끝낸 단계 순서대로, 요청은 사람 · 단계는 에이전트, 시각은 턴 안에 차례로, 만든 파일은 마지막 단계에
//   MN-U-02 일한 턴만: 계획 없음 · 되물음 · 멈춤 · 가벼운 턴(파일 없이) · 끝낸 단계 없음 · 도구도 파일도 없음 → 사건 없음, 앞단이 못 읽은 계획은 사람의 첫 줄을 요청으로
//   MN-U-03 행: 출처는 표가 받으면 project, 아니면 agent_delegation + 참조의 표시(origin project) — 둘 다 프로젝트 행. 요청 줄은 명시한 인계가
//           아니고(is_explicit false) 다음 · 정규화 라벨이 없다(문장은 instruction, agent_delegation 일 때만 activity_label 에도), 단계는 세 라벨 모두 단계
//           이름. 까닭은 프로젝트 제목 없는 중립 문구, 파일은 이름 · 형식만(공개 주소 없음)
//   MN-U-04 표가 받는 출처: CHECK 정의에 'project' 가 있을 때만(출처 CHECK 가 없으면 아무거나), 읽지 못하면 받지 않는 것으로
//   MN-U-05 답마다 한 번: 같은 답의 행이 이미 있으면 쓰지 않고, 처음엔 사건 순서대로 쓴다(앞 행에서 잰 대기 시간, trigger 는 답 · 단계 번호)
//   MN-U-06 표가 그 사이 project 를 거절하면(23514) 그 행부터 허용된 출처 + 표시로 다시 쓴다
//   MN-U-07 새로 발견(서버): 지금 제안이고 14일 전엔 제안이 아니던 것만 fresh(루틴 · 채택 · 14일 전에도 제안 → 아님), 그 시각으로 한 번 읽는다
//   MN-U-08 새로 발견(화면): 이 사람이 열어 본 적 없는 fresh 제안만 「새로」, 사람마다 이 기기에 · 오래된 것부터 SEEN_MAX 넘으면 버림 · 깨진 값은 빈 것
//   MN-U-09 말로 보내기: 프로젝트 · 직접 적은 말 → 카드(보내는 중) → 계획(재료 kind project: 요청과 끝낸 단계 순서대로, 파일 카드는 그 턴에) → 제안 넣기(프로젝트마다
//           같은 키 · 띠 project) → 카드 applied
//   MN-U-10 말로 보내기를 하지 않는 때: 프로젝트가 아님 · 직접 적은 말이 아님 · 지도 연결 없음 · 보낼 일이 없음 → 안내 한 줄(카드 없음), 계획에 새 프로세스가
//           없거나 제안 넣기가 거절하면 카드 failed(까닭과 함께)
//   MN-U-11 라우터 도구 send_to_process_map: 이름 · ack 하나(뜻은 모델이 고른다 — 낱말 규칙 없음)
//   MN-U-12 보낸 프로세스는 채택 전엔 움직이지 않는다: 짝짓기 · 시작 카드 후보(events.js candidatesOf)에서 프로젝트에서 보낸 제안은 빠지고, 채택되면 들어간다
//   MN-U-13 제안 넣기의 문(editmap.js proposeGate): 관리자가 내린(gone) 것 → 409(관리자에게), 채택 · 관찰 → 409, 프로젝트에서 새로 하루 5개 넘으면 → 429,
//           다시 보내기(이미 제안)는 셈하지 않음 · 말로 만든 제안(from said)은 한도 없음
//   MN-U-14 근거(evidence.js handoverItem): 프로젝트 행은 출처 「프로젝트」, 그 프로젝트 주인이 아니면 요청 문장 · 단계 · 누가 · 제목을 감춘다(hidden), 채팅 인계 행은 그대로
//   MN-U-15 순서(retime): 나중 턴이 먼저 쓰여 있으면(겹친 턴) 이 턴은 그 뒤에서 시작하고 단계는 그 시작부터 답까지 다시 펼친다, 겹치지 않으면 그대로
//   MN-U-16 기록하는 턴(shouldRecord): 프로젝트에서 사람이 직접 한 요청만 — 프로젝트 아님 · 루틴(auto) · 서버가 지은 말(composed — 팀원 메시지 · 모은 갈래 ·
//           동료 질문의 답) · 넘겨받은 결과(handback) · 습관의 일 · 멈춤 · 배경 · 조용한 턴 · 구분선 · 스킬 턴은 아니다
//   MN-U-17 다시 돌린 답(「그래도 새로 하기」 — 같은 메시지, 새 답)도 따로 남는다: trigger 가 답으로 정해져 겹치지 않는다
//   MN-U-18 라우터 도구는 프로젝트 대화에서만 준다(agent.js routerToolOffered) — 메인 대화의 「지도에 넣어」는 process 의 create · edit_map 으로
//   MN-U-19 말로 보내기: 같은 프로젝트에서 빨리 두 번 → 둘째는 안내 한 줄(카드 하나 · 계획 한 번), 카드의 「어디서 보나」는 fresh 일 때만 「새로 발견」(fresh 값을 카드에),
//           장부 · 그래프 까닭에 프로젝트 제목을 넣지 않는다(중립 까닭 · 사람의 말만)
//   MN-U-20 지도의 출처 셈(build.js sourceCounts): 「프로젝트 N건」은 프로젝트(건) 수, 다른 출처는 사건 수
// 사람 · 회사는 지어낸 것이다(한서윤, 가람컨설팅).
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

test('MN-U-01 일한 턴 → 요청 다음 끝낸 단계 순서대로, 요청은 사람 · 단계는 에이전트, 시각은 턴 안에서 차례로, 파일은 마지막 단계에', () => {
  const ev = PM.turnEvents({ said, answer: answer(), files: [{ name: '계약서.docx', url: '/f/1' }] })
  assert.ok(ev.every((e) => e.turn === 'a-1' && e.t0 === T0), '사건마다 그 답 · 턴의 시작')
  assert.deepEqual(ev.map((e) => [e.kind, e.label, e.actor]), [
    ['request', '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일', 'person'],
    ['step', '계약서 초안 작성', 'agent'], ['step', '계약 조건 검토', 'agent'], ['step', '계약서 발송', 'agent'],
  ])
  assert.equal(ev[0].at, T0, '요청은 사람이 말한 때')
  assert.equal(ev[0].msg, 'u-1')
  assert.equal(ev.at(-1).at, T1, '마지막 단계는 답이 나온 때')
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].at > ev[i - 1].at, '시각이 차례로')
  assert.deepEqual(ev.slice(1).map((e) => [e.msg, e.step]), [['a-1', 1], ['a-1', 2], ['a-1', 3]])
  assert.deepEqual(ev.at(-1).files, [{ name: '계약서.docx', kind: 'docx' }], '파일은 이름 · 형식만 — 공개 주소는 남기지 않는다')
  assert.equal(ev[1].files, undefined)
  // a step left undone is not a step of the case
  const part = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '계약서 초안 작성', state: 'done' }, { text: '계약 조건 검토', state: 'todo' }] })) })
  assert.deepEqual(part.filter((e) => e.kind === 'step').map((e) => e.label), ['계약서 초안 작성'])
})

test('MN-U-02 일한 턴만 — 계획 없음 · 되물음 · 멈춤 · 가벼운 턴 · 끝낸 단계 없음 · 도구도 파일도 없음은 사건이 없다', () => {
  assert.deepEqual(PM.turnEvents({ said, answer: { id: 'a', created_at: T1, content: { text: '네' } } }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ state: 'asked' })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ state: 'stopped' })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan(), { stopped: true }) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ tier: 'light' })) }), [], '가벼운 턴(아는 것으로 짧게 답함)')
  assert.equal(PM.turnEvents({ said, answer: answer(workPlan({ tier: 'light' })), files: [{ name: '표.xlsx' }] }).length, 4, '가벼운 턴이라도 파일을 만들었으면 일')
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '읽기', state: 'todo' }] })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan(), { work: [] }) }), [], '도구도 파일도 없음')
  assert.equal(PM.didWork({ plan: workPlan(), work: [{ tool: 'x' }] }), true)
  // 앞단 계획이 없던 턴(fallback): 요청은 사람이 적은 첫 줄
  const fb = PM.turnEvents({ said, answer: answer(workPlan({ source: 'fallback' })) })
  assert.equal(fb[0].label, '가람컨설팅 계약서 초안을 만들고 조항을 검토해서 보내 줘')
})

const person = { id: 'u-han', name: '한서윤' }
const agent = { id: 'deepagents', name: '한서윤님의 에이전트', role: '에이전트' }
test('MN-U-03 행 — 출처는 project 또는 허용된 출처 + 표시, 누가 했는지는 행의 from', () => {
  const [req, step] = PM.turnEvents({ said, answer: answer() })
  const r1 = PM.rowOf(req, { caseId: 'project:t1', threadId: 't1', person, agent, ok: false })
  const r2 = PM.rowOf(step, { caseId: 'project:t1', threadId: 't1', person, agent, prev: { occurred_at: req.at }, ok: false })
  assert.equal(r1.source, 'agent_delegation', '요청 줄은 chat_handover 가 아니다 — 사람이 적은 다음 단계 이름이 아니다')
  assert.equal(r2.source, 'agent_delegation')
  assert.equal(r1.from_user_id, 'u-han'); assert.equal(r1.from_is_agent, false); assert.equal(r1.is_explicit, false)
  assert.equal(r2.is_explicit, false)
  // the request: a sentence — no next · norm label (a miner takes those as the step's name); the instruction carries it, and under
  // agent_delegation the activity_label too (Process GPT's pick_label never reads it there)
  assert.equal(r1.norm_activity_label, null); assert.equal(r1.next_activity_label, null)
  assert.equal(r1.instruction, req.label); assert.equal(r1.activity_label, req.label)
  // a step: its name is the activity
  assert.deepEqual([r2.activity_label, r2.next_activity_label, r2.norm_activity_label, r2.instruction], ['계약서 초안 작성', '계약서 초안 작성', '계약서 초안 작성', null])
  assert.ok(!/가람|계약/.test(r1.reason), '까닭은 중립 문구(프로젝트 제목 없음)')
  assert.equal(r2.from_user_id, 'deepagents'); assert.equal(r2.from_is_agent, true); assert.equal(r2.to_role, '에이전트')
  assert.equal(r1.to_user_id, 'deepagents'); assert.equal(r1.to_is_agent, true)
  assert.equal(r1.case_id, 'project:t1')
  assert.deepEqual(r1.artifact_refs[0], { type: 'origin', origin: 'project', thread: 't1', msg: 'u-1', kind: 'request' })
  assert.equal(r2.artifact_refs[0].step, 1)
  assert.ok(r2.latency > 0, '앞 행에서 잰 시간')
  assert.equal(r1.latency, null)
  assert.ok(PM.isProjectRow(r1) && PM.isProjectRow(r2), '표시로 프로젝트 행')
  const r3 = PM.rowOf(step, { caseId: 'project:t1', threadId: 't1', person, agent, ok: true })
  assert.equal(r3.source, 'project')
  // under 'project' a miner would read activity_label as the activity: the request's sentence is only the instruction there
  const r4 = PM.rowOf(req, { caseId: 'project:t1', threadId: 't1', person, agent, ok: true })
  assert.deepEqual([r4.source, r4.activity_label, r4.next_activity_label, r4.norm_activity_label, r4.instruction], ['project', null, null, null, req.label])
  // a file: name and kind, never its link
  const last = PM.turnEvents({ said, answer: answer(), files: [{ name: '계약서.docx', url: 'https://files.example/public/1' }] }).at(-1)
  const r5 = PM.rowOf({ ...last, files: [{ name: '계약서.docx', url: 'https://files.example/public/1' }] }, { caseId: 'project:t1', threadId: 't1', person, agent, ok: false })
  assert.deepEqual(r5.artifact_refs.slice(1), [{ type: 'file', origin: 'project', name: '계약서.docx', kind: 'docx' }])
  assert.ok(!JSON.stringify(r5.artifact_refs).includes('http'), '공개 주소 없음')
  assert.deepEqual(PM.fileRef({ name: 'README' }), { name: 'README' }); assert.equal(PM.fileRef({ url: '/x' }), null)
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
    if (/^select to_user_id/.test(sql)) return prev ? [prev] : []
    if (/^insert into handover_events/.test(sql)) {
      if (refuse && args[2] === 'project') throw Object.assign(new Error('new row violates check constraint "handover_events_source_check"'), { code: '23514' })
      ins.push(args); return []
    }
    throw new Error(`unexpected ${sql}`)
  }
  return { run, ins }
}
test('MN-U-05 턴마다 한 번 — 같은 턴의 행이 있으면 쓰지 않고, 처음엔 사건 순서대로', async () => {
  const ev = PM.turnEvents({ said, answer: answer() })
  const a = fakeRun()
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: a.run, ok: false }), 4)
  // argsOf: 2 source · 3 is_explicit · 4 from · 12 activity · 13 next · 14 norm · 15 instruction · 17 refs · 18 trigger · 19 occurred_at
  assert.deepEqual(a.ins.map((x) => [x[2], x[3], x[4], x[12], x[14], x[15]]), [
    ['agent_delegation', false, 'u-han', '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일', null, '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일'],
    ['agent_delegation', false, 'deepagents', '계약서 초안 작성', '계약서 초안 작성', null],
    ['agent_delegation', false, 'deepagents', '계약 조건 검토', '계약 조건 검토', null], ['agent_delegation', false, 'deepagents', '계약서 발송', '계약서 발송', null],
  ])
  assert.deepEqual(a.ins.map((x) => x[1]), Array(4).fill('project:t1'))
  assert.deepEqual(a.ins.map((x) => x[18]), ['a-1:0', 'a-1:1', 'a-1:2', 'a-1:3'], '답과 단계 번호(요청 0)가 행의 trigger — (방, 받는 이, trigger) 하나에 행 하나')
  assert.deepEqual(a.ins.map((x) => x[19]), ev.map((e) => e.at), '앞선 행이 없으면 시각 그대로')
  const b = fakeRun({ had: true })
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: b.run, ok: false }), 0)
  assert.equal(b.ins.length, 0, '같은 턴을 두 번 쓰지 않는다')
  assert.equal(await PM.writeEvents('t1', [], { person, agent }, { run: b.run, ok: false }), 0)
  // the same turn written meanwhile (unique row per room · agent · trigger, 23505): stops there, no error
  let n = 0
  const race = async (sql, args) => { if (/^insert/.test(sql) && ++n === 2) throw Object.assign(new Error('duplicate key value violates unique constraint "uq_handover_events_agent_delegation"'), { code: '23505' }); return [] }
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: race, ok: false }), 1)
})

test('MN-U-06 표가 project 를 거절하면(23514) 허용된 출처 + 표시로 다시 쓴다', async () => {
  const ev = PM.turnEvents({ said, answer: answer() })
  const a = fakeRun({ refuse: true })
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: a.run, ok: true }), 4)
  assert.deepEqual(a.ins.map((x) => x[2]), Array(4).fill('agent_delegation'))
  assert.ok(a.ins.every((x) => JSON.parse(x[17])[0].origin === 'project'), '참조에 프로젝트 표시')
  const c = fakeRun()
  assert.equal(await PM.writeEvents('t2', ev, { person, agent }, { run: c.run, ok: true }), 4)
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
const harness = ({ kind = 'project', plan = null, propose = null, enabled = true, list = rows, freshAnswer = true } = {}) => {
  const posted = [], updated = [], calls = { plan: [], propose: [] }
  const deps = {
    thread: async () => ({ id: THREAD, kind, title: '가람컨설팅 계약' }),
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

test('MN-U-09 말로 보내기 — 프로젝트의 요청 · 끝낸 단계로 계획 → 제안 넣기(프로젝트마다 같은 키, 띠 project) → 카드 applied', async () => {
  const h = harness()
  const card = await PM.sendByWords(me, { threadId: THREAD, said: '이 프로젝트 내용을 프로세스 지도로 보내 줘', own: true, tag: { conv: 'c9' } }, h.deps)
  assert.equal(card.kind, 'onto-edit')
  assert.deepEqual({ ...card.content, words: undefined }, { state: 'pending', words: undefined, proc: null, from: 'project', project: { id: THREAD, title: '가람컨설팅 계약' }, conv: 'c9' })
  const [args] = h.calls.plan
  assert.equal(args.materials.length, 1)
  const mat = args.materials[0]
  assert.equal(mat.kind, 'project'); assert.equal(mat.name, '가람컨설팅 계약')
  const lines = mat.text.split('\n')
  assert.deepEqual(lines, ['요청 1: 계약 요청 메일 확인', '  - 끝낸 단계: 계약 요청 확인', '요청 2: 계약서 초안을 만들고 조항을 검토한 뒤 보내는 일',
    '  - 끝낸 단계: 계약서 초안 작성', '  - 끝낸 단계: 계약 조건 검토', '  - 끝낸 단계: 계약서 발송'], '일한 턴만, 순서대로(인사 턴 없음)')
  assert.ok(args.words.startsWith('이 프로젝트 내용을 프로세스 지도로 보내 줘'))
  const [p] = h.calls.propose
  assert.equal(p.key, PM.processKeyOf(THREAD)); assert.match(p.key, /^said:project-[0-9a-f]{10}$/)
  assert.equal(p.band, 'project'); assert.equal(p.from, 'project')
  assert.equal(p.words, '이 프로젝트 내용을 프로세스 지도로 보내 줘', '장부 · 고친 기록에는 사람의 말만')
  assert.equal(p.reason, '프로젝트에서 보냄', '그래프 이력의 까닭은 중립 문구')
  assert.ok(!JSON.stringify({ w: p.words, r: p.reason }).includes('가람컨설팅'), '프로젝트 제목은 지도에 가지 않는다')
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

test('MN-U-11 라우터 도구 send_to_process_map — ack 하나, 뜻은 모델이 고른다', () => {
  assert.equal(PM.ROUTER_TOOL.function.name, 'send_to_process_map')
  assert.deepEqual(PM.ROUTER_TOOL.function.parameters.required, ['ack'])
  const m = PM.materialOf('가람컨설팅 계약', [{ request: 'a', steps: Array(100).fill('b') }])
  assert.equal(m.text.split('\n').length, 60, '재료는 60줄까지')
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

test('MN-U-13 제안 넣기의 문 — gone 409(관리자에게) · 채택/관찰 409 · 프로젝트에서 새로 하루 5개 넘으면 429', () => {
  const refuse = (args) => { try { EM.proposeGate(args); return null } catch (e) { return e } }
  let e = refuse({ was: { status: 'gone', name: '계약 처리' }, from: 'project' })
  assert.equal(e?.status, 409); assert.match(e.message, /관리자가 지도에서 내렸어요 — 다시 올리려면 관리자에게/)
  e = refuse({ was: { status: 'adopted', name: '계약 처리' }, from: 'project' })
  assert.equal(e?.status, 409); assert.match(e.message, /지금은 채택 단계/)
  e = refuse({ was: { status: 'paused', name: '계약 처리' }, from: 'project' })
  assert.equal(e?.status, 409); assert.match(e.message, /관찰 단계/)
  assert.equal(EM.PROJECT_SENDS_PER_DAY, 5)
  e = refuse({ was: null, from: 'project', sent: 5 })
  assert.equal(e?.status, 429); assert.match(e.message, /하루에 5개까지/)
  assert.equal(refuse({ was: null, from: 'project', sent: 4 }), null, '다섯째까지는 된다')
  assert.equal(refuse({ was: { status: 'suggested', name: '계약 처리' }, from: 'project', sent: 9 }), null, '다시 보내기(이미 제안)는 새 프로세스가 아니다')
  assert.equal(refuse({ was: null, from: 'said', sent: 99 }), null, '말로 만든 제안은 한도 없음')
})

test('MN-U-14 근거 — 프로젝트 행은 「프로젝트」, 주인이 아니면 요청 문장 · 단계 · 누가를 감춘다', () => {
  const ref = [{ type: 'origin', origin: 'project', thread: 't1', kind: 'request' }]
  const row = { id: 'h1', case_id: 'project:t1', occurred_at: T0, from_user_name: '한서윤', to_user_name: '한서윤님의 에이전트', from_role: null, to_role: null,
    raw: '가람컨설팅 계약서를 만들어 검토하는 일', instruction: '가람컨설팅 계약서를 만들어 검토하는 일', source: 'agent_delegation', artifact_refs: ref }
  const other = EVD.handoverItem({ ...row, mine: false })
  assert.equal(other.source, 'project')
  assert.equal(other.hidden, true)
  assert.deepEqual([other.raw, other.subject, other.from, other.to, other.text], [null, null, null, null, null], '다른 사람에게는 날짜 · 출처만')
  assert.ok(!JSON.stringify(other).includes('가람컨설팅') && !JSON.stringify(other).includes('한서윤'))
  const own = EVD.handoverItem({ ...row, mine: true })
  assert.equal(own.source, 'project'); assert.equal(own.hidden, undefined)
  assert.equal(own.raw, row.raw); assert.equal(own.from.name, '한서윤')
  const hand = EVD.handoverItem({ ...row, case_id: 'room-9', source: 'chat_handover', artifact_refs: [], mine: false })
  assert.equal(hand.source, 'handover'); assert.equal(hand.raw, row.raw, '채팅 인계 행은 그대로')
})

test('MN-U-15 순서 — 겹친 턴은 앞선 행 뒤에서 시작하고 단계는 그 시작부터 답까지 다시 펼친다', async () => {
  const ev = PM.turnEvents({ said, answer: answer() }) // 01:00 → 01:04
  assert.deepEqual(PM.retime(ev, null).map((e) => e.at), ev.map((e) => e.at), '앞선 행이 없으면 그대로')
  assert.deepEqual(PM.retime(ev, '2026-12-04T00:30:00.000Z').map((e) => e.at), ev.map((e) => e.at), '앞선 행이 이 턴보다 이르면 그대로')
  // a later turn (answered 01:02) was written first: this turn starts after it, its steps spread from there to its answer (01:04)
  const t = PM.retime(ev, '2026-12-04T01:02:00.000Z')
  assert.equal(t[0].at, '2026-12-04T01:02:00.001Z')
  assert.equal(t.at(-1).at, T1, '마지막 단계는 여전히 답이 나온 때')
  for (let i = 1; i < t.length; i++) assert.ok(t[i].at > t[i - 1].at, '차례로')
  // the previous row is after this whole turn: every event after it, in order
  const late = PM.retime(ev, '2026-12-04T02:00:00.000Z')
  assert.ok(late.every((e) => e.at > '2026-12-04T02:00:00.000Z'))
  for (let i = 1; i < late.length; i++) assert.ok(late[i].at > late[i - 1].at)
  // writeEvents reads the case's last row and writes the clamped times, the wait measured from it
  const a = fakeRun({ prev: { to_user_id: 'deepagents', occurred_at: '2026-12-04T01:02:00.000Z' } })
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: a.run, ok: false }), 4)
  assert.deepEqual(a.ins.map((x) => x[19]), t.map((e) => e.at))
  assert.equal(a.ins[0][20], 0, '앞선 행에서 잰 대기 시간(1 ms → 0초)')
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
  assert.equal(first[0].msg, again[0].msg, '같은 사람의 메시지')
  const t1 = first.map(PM.triggerOf), t2 = again.map(PM.triggerOf)
  assert.ok(t2.every((t) => !t1.includes(t)), 'trigger 는 답으로 — 겹치지 않는다')
  // the store: the first answer's rows are there; the re-run's are not → written
  const had = new Set(t1)
  const ins = []
  const run = async (sql, args) => {
    if (/^select 1 from handover_events/.test(sql)) return args[2].some((t) => had.has(t)) ? [{ '?column?': 1 }] : []
    if (/^select to_user_id/.test(sql)) return [{ to_user_id: 'deepagents', occurred_at: first.at(-1).at }]
    if (/^insert/.test(sql)) { ins.push(args); return [] }
    throw new Error(sql)
  }
  assert.equal(await PM.writeEvents('t1', first, { person, agent }, { run, ok: false }), 0, '같은 답은 다시 쓰지 않는다')
  assert.equal(await PM.writeEvents('t1', again, { person, agent }, { run, ok: false }), 4, '다시 돌린 답은 쓴다')
  assert.deepEqual(ins.map((x) => x[18]), ['a-2:0', 'a-2:1', 'a-2:2', 'a-2:3'])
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

test('MN-U-20 지도의 출처 셈 — 「프로젝트 N건」은 프로젝트 수', () => {
  const evs = [
    ...Array(6).fill({ source: 'project', case: 'project:t1' }), ...Array(3).fill({ source: 'project', case: 'project:t2' }),
    { source: 'mail_history', case: 'm1' }, { source: 'mail_history', case: 'm1' }, { source: 'chat_handover', case: 'r1' },
  ]
  assert.deepEqual(B.sourceCounts(evs), { mail_history: 2, chat_handover: 1, project: 2 })
  assert.deepEqual(B.sourceCounts([]), {})
})

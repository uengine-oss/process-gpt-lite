// Classic 정의 옮기기(lib/ontology/classic.js)의 순수한 부분 — 정의 → 새 프로세스 동작 · 옮기지 못하는 것 · 합쳐지는 일 · 레인 초안 · 일 정의 초안 ·
// 지문 · 고정 키, 그리고 재료(문서 절차 · 마이닝 추천 → 새 프로세스, editmap.js). DB · 그래프 · 모델 없음.
// 회사 · 사람은 지어낸 것(한빛정밀 · 정하윤 · 오세린 · 문태경).
//   CL-01 견적 요청 처리: 단계 5개 · 역할 그대로 · 금액 갈림(1천만 원 이상 / 미만) · 반려는 끝으로(글 조건) · 시작은 요청 접수
//   CL-02 하는 이: AI 초안 먼저(draft) · AI 끝까지(에이전트 역할은 역할을 지닌 채) · 에이전트 역할 → 레인 초안(deepagents 는 2순위)
//   CL-03 옮기지 못하는 것: 양식 칸 배치 · 글 조건 · 조건식 · 역할 규칙 · 기한 · 데이터 · 서브프로세스 · 중간 이벤트 · 좌표
//   CL-04 합쳐지는 일: 정의 안의 같은 이름 · 회사 지도에 이미 있는 일
//   CL-05 일 정의 초안: 설명 · 지시 · 체크포인트 · 스킬 · 하는 이가 머리말로(일 정의로 다시 읽힘), 적을 것이 없는 사람 단계는 초안 없음
//   CL-06 지문 · 키: 좌표 · 저장 시각이 바뀌어도 같은 지문, 단계가 바뀌면 다른 지문 · 키는 회사 · 정의로 정해짐
//   CL-07 16단계 상한은 옮기기에서만 풂(말로 고치기는 그대로 16)
//   CL-08 옮길 수 있는 정의: dmn · 스냅샷(onto_…) · 활동 없는 정의 · 지운 정의는 빠짐
//   CL-09 재료: 문서 절차(순서 · 조건) · 마이닝 추천(정의가 있으면 정의, 없으면 흔한 순서) → new_process 하나
process.env.PRO_ONTOLOGY_BOLT_URL = ''
import test from 'node:test'
import assert from 'node:assert/strict'
import { classicOps, lossyOf, defHash, classicKey, isClassic, companyMerges, agentsOfOrch, idsOf, STEP_MAX } from '../lib/ontology/classic.js'
import { checkOps, opsFromProcedure, opsFromSuggestion } from '../lib/ontology/editmap.js'
import { parseDefinition, taskDefinition } from '../lib/ontology/taskdef.js'
import { END } from '../lib/ontology/stats.js'

// 한빛정밀 「견적 요청 처리」 as Process GPT saved it (proc_def.definition: activities · sequences · gateways · events · roles)
export const QUOTE_DEF = () => ({
  processDefinitionId: 'hanbit_quote', processDefinitionName: '견적 요청 처리', description: '고객 견적 요청부터 회신까지',
  data: [{ name: 'amount', type: 'number' }],
  roles: [{ name: '영업', endpoint: '', resolutionRule: '' }, { name: '재무', endpoint: '', resolutionRule: '재무팀 담당자' }, { name: '대표', endpoint: ['b0b0b0b0-0000-4000-8000-000000000001'], resolutionRule: '' },
    { name: 'AI 리서처', endpoint: 'agent-1', resolutionRule: '' }],
  events: [{ id: 'start', name: '견적 요청 도착', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }, { id: 'end_rejected', name: '반려 종료', type: 'endEvent' }],
  gateways: [{ id: 'gw_amount', name: '금액', type: 'exclusiveGateway' }, { id: 'gw_ceo', name: '대표 결정', type: 'exclusiveGateway' }, { id: 'start', name: '견적 요청 도착', type: 'startEvent' }],
  activities: [
    { id: 'receive', name: '요청 접수', role: '영업', type: 'userTask', tool: 'formHandler:hanbit_quote_receive_form', agentMode: 'none', description: '요청 메일의 품목 · 수량을 확인해요.', checkpoints: [] },
    { id: 'research', name: '자료 조사', role: 'AI 리서처', type: 'userTask', agentMode: 'complete', orchestration: 'deepagents', description: '단가 이력을 찾아요.', skills: ['price-history'] },
    { id: 'draft', name: '견적서 작성', role: '영업', type: 'userTask', tool: 'formHandler:hanbit_quote_draft_form', agentMode: 'draft', orchestration: 'pgpt-pro-onto',
      description: '견적서 양식에 단가 · 수량 · 납기를 채워요.', instruction: '지난 견적 단가를 먼저 확인한다.', checkpoints: ['단가는 지난 견적과 비교', '납기 기재'], duration: 2 },
    { id: 'finance', name: '재무 검토', role: '재무', type: 'userTask', agentMode: 'none', description: '1천만 원 이상 견적의 마진을 봐요.' },
    { id: 'ceo', name: '대표 승인', role: '대표', type: 'userTask', agentMode: 'none' },
    { id: 'reply', name: '고객 회신', role: '영업', type: 'userTask', agentMode: 'none', inputData: ['견적서'] },
  ],
  sequences: [
    { id: 's1', source: 'start', target: 'receive', condition: '' },
    { id: 's2', source: 'receive', target: 'research', condition: '' },
    { id: 's3', source: 'research', target: 'draft', condition: '' },
    { id: 's4', source: 'draft', target: 'gw_amount', condition: '' },
    { id: 's5', source: 'gw_amount', target: 'finance', condition: '1천만 원 이상', properties: '{"conditionFunction": "amount >= 10000000"}' },
    { id: 's6', source: 'gw_amount', target: 'ceo', condition: '1천만 원 미만' },
    { id: 's7', source: 'finance', target: 'ceo', condition: '' },
    { id: 's8', source: 'ceo', target: 'gw_ceo', condition: '' },
    { id: 's9', source: 'gw_ceo', target: 'reply', condition: '승인' },
    { id: 's10', source: 'gw_ceo', target: 'end_rejected', condition: '반려' },
    { id: 's11', source: 'reply', target: 'end', condition: '' },
  ],
})
const row = (over = {}) => ({ id: 'hanbit_quote', name: '견적 요청 처리', description: '', type: 'bpmn', definition: QUOTE_DEF(), ...over })
const np = (c) => c.ops.find((x) => x.op === 'new_process')

test('CL-01 견적 요청 처리 → 새 프로세스 하나: 단계 · 역할 · 금액 갈림 · 반려는 끝으로 · 시작', () => {
  const c = classicOps(row())
  assert.equal(c.ops.length, 1)
  const a = np(c).args
  assert.equal(a.name, '견적 요청 처리')
  assert.deepEqual(a.steps.map((s) => s.name), ['요청 접수', '자료 조사', '견적서 작성', '재무 검토', '대표 승인', '고객 회신'])
  assert.deepEqual(Object.fromEntries(a.steps.map((s) => [s.name, s.role])), { '요청 접수': '영업', '자료 조사': 'AI 리서처', '견적서 작성': '영업', '재무 검토': '재무', '대표 승인': '대표', '고객 회신': '영업' })
  assert.equal(a.start, '요청 접수')
  const way = (f, t) => a.ways.find((w) => w.from === f && w.to === t)
  assert.deepEqual(way('견적서 작성', '재무 검토').when, { amount: { op: '>=', value: 10_000_000 } })
  assert.deepEqual(way('견적서 작성', '대표 승인').when, { amount: { op: '<', value: 10_000_000 } })
  assert.deepEqual(way('대표 승인', END).when, { text: '반려' }, '반려 종료 이벤트는 끝, 조건은 글로')
  assert.deepEqual(way('대표 승인', '고객 회신').when, { text: '승인' })
  assert.ok(way('고객 회신', END))
  assert.deepEqual(c.activityMap, { receive: '요청 접수', research: '자료 조사', draft: '견적서 작성', finance: '재무 검토', ceo: '대표 승인', reply: '고객 회신' })
})

test('CL-02 하는 이: AI 초안 먼저 · AI 끝까지(역할 그대로) · 에이전트 역할의 레인 초안', () => {
  const c = classicOps(row())
  const s = Object.fromEntries(np(c).args.steps.map((x) => [x.name, x.runner || 'person']))
  assert.equal(s['견적서 작성'], 'draft')
  assert.equal(s['자료 조사'], 'agent')
  assert.equal(s['대표 승인'], 'person')
  assert.deepEqual(c.lanes, [{ role: 'AI 리서처', mode: 'complete', agents: ['onto', 'deepagents'] }], '영업은 사람 단계가 섞여 레인 초안이 아님')
  assert.deepEqual(agentsOfOrch('cliagents'), ['onto', 'cliagents'])
  assert.deepEqual(agentsOfOrch('crewai-action'), ['onto'])
  assert.notEqual(agentsOfOrch('deepagents')[0], 'deepagents', 'deepagents 는 1순위로 두지 않는다')
})

test('CL-03 옮기지 못하는 것이 미리 보기에', () => {
  const L = lossyOf(QUOTE_DEF())
  const kinds = (k) => L.filter((x) => x.kind === k).map((x) => x.at)
  assert.deepEqual(kinds('form'), ['요청 접수', '견적서 작성'])
  assert.deepEqual(kinds('text_cond').sort(), ['대표 결정 → 반려 종료', '대표 결정 → 고객 회신'].sort())
  assert.deepEqual(kinds('expression'), ['금액 → 재무 검토'])
  assert.deepEqual(kinds('role_rule').sort(), ['AI 리서처', '대표', '재무'].sort())
  assert.deepEqual(kinds('due'), ['견적서 작성'])
  assert.ok(kinds('data').includes('*') && kinds('data').includes('고객 회신'))
  assert.deepEqual(kinds('layout'), ['*'])
  assert.equal(kinds('event').length, 0, '시작 · 끝 이벤트는 잃지 않음')
  const more = lossyOf({ ...QUOTE_DEF(), subProcesses: [{ id: 'sp' }], events: [...QUOTE_DEF().events, { id: 'timer', name: '3일 뒤', type: 'intermediateCatchEvent', eventType: 'Timer' }],
    gateways: [...QUOTE_DEF().gateways, { id: 'gw_or', name: '선택', type: 'inclusiveGateway' }],
    activities: [...QUOTE_DEF().activities, { id: 'calc', name: '단가 계산', type: 'scriptTask' }, { id: 'sub', name: '발주 처리', type: 'callActivity' }] })
  for (const k of ['subprocess', 'event', 'gateway_kind', 'script']) assert.ok(more.some((x) => x.kind === k), k)
  assert.ok(L.every((x) => x.text && typeof x.text === 'string'))
})

test('CL-04 합쳐지는 일: 정의 안의 같은 이름 · 회사 지도에 이미 있는 일', async () => {
  const def = QUOTE_DEF()
  def.activities.push({ id: 'reply2', name: '고객 회신', role: '영업', type: 'userTask', agentMode: 'none' })
  def.sequences.push({ source: 'gw_ceo', target: 'reply2', condition: '보완 요청' })
  const c = classicOps(row({ definition: def }))
  assert.deepEqual(c.merges.map((m) => [m.kind, m.name, m.from]), [['same_name', '고객 회신', ['reply', 'reply2']]])
  assert.equal(np(c).args.steps.filter((s) => s.name === '고객 회신').length, 1)
  const company = new Set(['대표 승인', '견적서작성'])
  const checked = await checkOps({ kind: 'new', raw: c.ops, company, R: { maxSteps: STEP_MAX, maxOps: 12 } })
  const steps = checked.ok[0].args.steps
  assert.ok(steps.some((s) => s.name === '견적서작성'), '띄어쓰기만 다른 회사의 일로 맞춤')
  const merges = companyMerges(steps, checked.matched, company)
  assert.deepEqual(merges.map((m) => [m.name, m.task]).sort(), [['견적서 작성', '견적서작성'], ['대표 승인', '대표 승인']].sort())
})

test('CL-05 일 정의 초안: Classic 이 적은 것이 머리말로 — 일 정의로 다시 읽힌다', async () => {
  const c = classicOps(row())
  const d = Object.fromEntries(c.drafts.map((x) => [x.task, x.md]))
  assert.ok(!d['대표 승인'], '적을 것이 없는 사람 단계는 초안 없음')
  const { front, body } = parseDefinition(d['견적서 작성'])
  assert.equal(front.kind, 'task')
  assert.equal(front.role, '영업')
  assert.equal(front.runner, 'draft')
  assert.deepEqual(front.checkpoints, ['단가는 지난 견적과 비교', '납기 기재'])
  assert.equal(front.classic, 'hanbit_quote')
  assert.equal(front.classic_activity, 'draft')
  assert.match(body, /지난 견적 단가를 먼저 확인한다/)
  const td = await taskDefinition('견적서 작성', { definition_md: d['견적서 작성'] })
  assert.equal(td.runner, 'draft')
  assert.deepEqual(td.checkpoints, ['단가는 지난 견적과 비교', '납기 기재'])
  assert.equal(td.description, '견적서 양식에 단가 · 수량 · 납기를 채워요.')
  assert.deepEqual((await taskDefinition('자료 조사', { definition_md: d['자료 조사'] })).skills, ['price-history'])
})

test('CL-06 지문 · 키: 그림 자리 · 저장 시각은 지문을 바꾸지 않고, 단계는 바꾼다 · 키는 회사 · 정의로', () => {
  const h = defHash(QUOTE_DEF())
  assert.equal(defHash({ ...QUOTE_DEF(), isHorizontal: true, version_tag: 'v9', participants: [{ x: 1 }] }), h)
  const moved = QUOTE_DEF(); moved.activities[4].name = '대표이사 승인'
  assert.notEqual(defHash(moved), h)
  const cond = QUOTE_DEF(); cond.sequences[4].condition = '2천만 원 이상'
  assert.notEqual(defHash(cond), h)
  assert.equal(classicKey('hanbit', 'hanbit_quote'), classicKey('hanbit', 'hanbit_quote'))
  assert.notEqual(classicKey('hanbit', 'hanbit_quote'), classicKey('other-co', 'hanbit_quote'), '다른 회사의 같은 정의는 다른 프로세스')
  assert.match(classicKey('hanbit', 'hanbit_quote'), /^said:[0-9a-f]{12}$/)
  assert.deepEqual(idsOf(['a', 'a', ' b ', '', null, 'x y', 'c'.repeat(300)]), ['a', 'b'])
})

test('CL-07 16단계 상한은 옮기기에서만 푼다', async () => {
  const acts = Array.from({ length: 20 }, (_, i) => ({ id: `a${i}`, name: `단계 ${i + 1} 처리`, role: '영업', type: 'userTask', agentMode: 'none' }))
  const seqs = acts.slice(1).map((a, i) => ({ source: acts[i].id, target: a.id, condition: '' }))
  const c = classicOps(row({ definition: { activities: acts, sequences: [{ source: 'start', target: 'a0' }, ...seqs], events: [{ id: 'start', type: 'startEvent' }], gateways: [], roles: [] } }))
  const said = await checkOps({ kind: 'new', raw: c.ops, company: new Set(), R: { maxSteps: 16, maxOps: 12 } })
  assert.equal(said.ok.length, 0)
  assert.match(said.refused[0].why, /16개까지/)
  const moved = await checkOps({ kind: 'new', raw: c.ops, company: new Set(), R: { maxSteps: STEP_MAX, maxOps: 12 } })
  assert.equal(moved.ok[0].args.steps.length, 20)
})

test('CL-08 옮길 수 있는 정의만', () => {
  assert.ok(isClassic(row()))
  assert.ok(!isClassic(row({ type: 'dmn' })))
  assert.ok(!isClassic(row({ id: 'onto_1a2b3c4d5e6f' })), '지도가 만든 스냅샷')
  assert.ok(!isClassic(row({ definition: { activities: [] } })))
  assert.ok(!isClassic(row({ isdeleted: true })))
  assert.ok(!isClassic(null))
})

test('CL-09 재료 → 새 프로세스(모델 없음): 문서 절차 · 마이닝 추천', () => {
  const [p] = opsFromProcedure({ name: '출장비 정산', description: '출장비 정산 규정', steps: [{ name: '영수증 제출', role: '출장자', order: 1 }, { name: '팀장 확인', role: '팀장', order: 2 }, { name: '재무 지급', role: '재무', order: 3 }, { name: '대표 승인', role: '대표', order: 2.5 }],
    then: [{ from: '영수증 제출', to: '팀장 확인', cond: '' }, { from: '팀장 확인', to: '대표 승인', cond: '100만 원 이상' }, { from: '팀장 확인', to: '재무 지급', cond: '100만 원 미만' }, { from: '대표 승인', to: '재무 지급', cond: '' }] })
  assert.equal(p.op, 'new_process')
  assert.deepEqual(p.args.steps.map((s) => s.name), ['영수증 제출', '팀장 확인', '대표 승인', '재무 지급'])
  assert.equal(p.args.start, '영수증 제출')
  assert.deepEqual(p.args.ways.find((w) => w.to === '대표 승인').when, { amount: { op: '>=', value: 1_000_000 } })
  const [q] = opsFromProcedure({ name: '절차', steps: [{ name: 'A 작성', order: 1 }, { name: 'B 검토', order: 2 }] })
  assert.deepEqual(q.args.ways, [{ from: 'A 작성', to: 'B 검토' }], '흐름이 없으면 차례로')
  const [s1] = opsFromSuggestion({ name: '설계 제안 · 견적', summary: '마이닝', definition: QUOTE_DEF(), pattern: {} })
  assert.equal(s1.args.steps.length, 6)
  assert.equal(s1.args.name, '설계 제안 · 견적')
  const [s2] = opsFromSuggestion({ name: '견적 대응', pattern: { main_variant: ['요청 메일 접수', '견적서 작성', '고객 회신'], steps: [{ activity: '견적서 작성', role: '영업 담당' }] } })
  assert.deepEqual(s2.args.steps.map((s) => [s.name, s.role]), [['요청 메일 접수', ''], ['견적서 작성', '영업 담당'], ['고객 회신', '']])
  assert.equal(s2.args.ways.length, 2)
})

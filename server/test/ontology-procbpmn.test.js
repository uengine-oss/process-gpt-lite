// 프로세스 하나의 BPMN 보기(lib/ontology/procbpmn.js)의 순수한 부분 — 레인 머리 배지(맡을 사람 · 에이전트 순서 · 폴더 수 · 경고)와 레인 이름을
// 단 XML. DB · 그래프 · 모델 없음(계약은 run.js contractOf 가 내는 모양 그대로 시험이 적는다). 회사 · 사람은 지어낸 것(한빛정밀 · 정하윤).
//   BP-01 사람 레인: 한 명이면 「역할 · 이름」, 여러 명이면 후보와 경고 several, 없으면 no_person. AI 레인의 빈 에이전트 목록은 업무 에이전트
//         (서버의 기본) — 「돌릴 에이전트 없음」 배지는 없다(검토 C4: 실행 · 시뮬레이션과 같은 규칙). effectiveMode: 레인의 일들이 실제로 도는 꼴
//   BP-02 업무 에이전트 레인: 그 일들의 역할 레인에 적은 에이전트 순서(없으면 업무 에이전트) · 폴더 수, 사람 없음
//   BP-03 요청 접수만 있는 시작 레인: 시작한 사람이 맡음(경고 없음)
//   BP-04 XML: 레인 이름에 사람 · 일의 요소 id 는 run.js actId · 가로 배치 · 레인마다 그 일의 flowNodeRef
//   BP-05 그림 모델: 스냅샷의 요청 접수(intake)는 빼고 시작 → 첫 일, 시작 · 끝 이벤트는 그 일의 레인, 빈 레인은 없앰, 길의 properties 글은 객체로
process.env.PRO_ONTOLOGY_BOLT_URL = ''
import test from 'node:test'
import assert from 'node:assert/strict'
import { laneSummaries, bpmnOf, viewModelOf } from '../lib/ontology/procbpmn.js'
import { actId } from '../lib/ontology/run.js'
import { AGENT_ROLE } from '../lib/ontology/bindings.js'
import { DEFAULT_LANE } from '../lib/ontology/simulate.js'

const HA = 'a0a0a0a0-0000-4000-8000-0000000000a1'
// the shape contractOf returns for 견적 요청 처리 (요청 접수 intake → 견적서 작성[영업] → 재무 검토[agent] → 대표 승인[대표] → 고객 회신[영업])
function contract() {
  const A = (name, role) => ({ elementType: 'Activity', id: actId(name), name, role, type: 'UserActivity' })
  const S = (s, t) => ({ elementType: 'Sequence', id: `s_${s}_${t}`, source: s, target: t, condition: '' })
  return {
    processDefinitionId: 'onto_view', processDefinitionName: '견적 요청 처리 · 견적서 작성부터', isHorizontal: true, data: [],
    roles: [{ name: '담당자' }, { name: '영업' }, { name: AGENT_ROLE, endpoint: 'agent-1' }, { name: '대표' }],
    elements: [
      { elementType: 'Event', id: 'start', name: '요청 도착', role: '담당자', type: 'StartEvent' },
      { elementType: 'Activity', id: 'intake', name: '요청 접수', role: '담당자', type: 'UserActivity' },
      A('견적서 작성', '영업'), A('재무 검토', AGENT_ROLE), A('대표 승인', '대표'), A('고객 회신', '영업'),
      { elementType: 'Event', id: 'end', name: '끝', role: '담당자', type: 'EndEvent' },
      S('start', 'intake'), S('intake', actId('견적서 작성')), S(actId('견적서 작성'), actId('재무 검토')), S(actId('재무 검토'), actId('대표 승인')),
      S(actId('대표 승인'), actId('고객 회신')), { ...S(actId('고객 회신'), 'end'), properties: JSON.stringify({ priority: 0, default: true }) },
    ],
  }
}
const byRole = new Map([['영업', ['견적서 작성', '고객 회신']], [AGENT_ROLE, ['재무 검토']], ['대표', ['대표 승인']]])
const taskRole = new Map([['견적서 작성', '영업'], ['재무 검토', '재무'], ['대표 승인', '대표'], ['고객 회신', '영업']])
const lanes = () => new Map([
  ['영업', { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: 30, folders: [{ folderId: 'f1', label: '견적 템플릿' }], from: 'process' }],
  ['재무', { mode: 'complete', agents: ['onto', 'deepagents'], waitMinutes: null, folders: [{ folderId: 'f2', label: '회사 규정' }, { folderId: 'f3', label: '단가표' }], from: 'company' }],
  ['대표', { ...DEFAULT_LANE }],
])
const lane = (list, role) => list.find((l) => l.role === role)

test('BP-01 사람 레인: 한 명 · 여러 명 · 없음 · AI 레인의 빈 목록은 업무 에이전트', () => {
  const bindings = new Map([['영업', { role: '영업', userId: HA, name: '정하윤', from: 'settings' }], ['대표', { role: '대표', userId: null, name: '', from: 'none' }]])
  const l = laneSummaries({ roles: contract().roles, byRole, bindings, lanes: lanes(), taskRole })
  const sales = lane(l, '영업')
  assert.equal(sales.label, '영업 · 정하윤')
  assert.deepEqual(sales.people, [{ id: HA, name: '정하윤', from: 'settings' }])
  assert.deepEqual(sales.agents, ['local:claude-code', 'local:codex', 'onto'])
  assert.deepEqual([sales.mode, sales.folders, sales.waitMinutes, sales.from, sales.warn], ['draft', 1, 30, 'process', undefined])
  assert.equal(lane(l, '대표').warn, 'no_person')
  assert.equal(lane(l, '대표').label, '대표')
  const several = laneSummaries({ roles: contract().roles, byRole, lanes: lanes(), taskRole,
    bindings: new Map([['대표', { role: '대표', userId: null, from: 'several', candidates: [{ id: 'u1', name: '문태경' }, { id: 'u2', name: '김도현' }] }]]) })
  assert.equal(lane(several, '대표').warn, 'several')
  assert.deepEqual(lane(several, '대표').people.map((p) => p.name), ['문태경', '김도현'])
  const L = lanes(); L.set('영업', { mode: 'complete', agents: [], waitMinutes: null, folders: [], from: 'process' })
  const noAgent = laneSummaries({ roles: contract().roles, byRole, lanes: L, taskRole, bindings: new Map([['영업', { role: '영업', userId: HA, name: '정하윤', from: 'settings' }]]) })
  assert.equal(lane(noAgent, '영업').warn, undefined, '빈 목록 = 업무 에이전트: 배지 없음')
  const draftEmpty = lanes(); draftEmpty.set('영업', { mode: 'draft', agents: [], waitMinutes: null, folders: [], from: 'company' })
  assert.equal(lane(laneSummaries({ roles: contract().roles, byRole, lanes: draftEmpty, taskRole, bindings: new Map([['영업', { role: '영업', userId: HA, name: '정하윤', from: 'settings' }]]) }), '영업').warn, undefined)
  // effectiveMode: what the lane's steps run as (the contract's activities), mode stays what was saved
  const modes = new Map([['영업', new Set(['draft'])], ['대표', new Set(['person'])]])
  const em = laneSummaries({ roles: contract().roles, byRole, lanes: new Map([['영업', { mode: null, agents: [], waitMinutes: null, folders: [{ folderId: 'f1' }], from: 'process' }]]), taskRole, modes, bindings })
  assert.deepEqual([lane(em, '영업').mode, lane(em, '영업').effectiveMode], ['person', 'draft'], '폴더만 정한 레인의 자동 프로세스: 초안 먼저')
  assert.equal(lane(em, '대표').effectiveMode, 'person')
  assert.equal(lane(em, AGENT_ROLE).effectiveMode, 'complete')
  const mixed = laneSummaries({ roles: contract().roles, byRole, lanes: lanes(), taskRole, modes: new Map([['영업', new Set(['draft', 'person'])]]), bindings })
  assert.equal(lane(mixed, '영업').effectiveMode, 'mixed')
  // a lane the server agent finishes on its own (트랙 A: an AI-run step stays in its own role's lane) needs nobody
  const L2 = lanes(); L2.set('대표', { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [], from: 'process' })
  const agentLane = laneSummaries({ roles: contract().roles, byRole, lanes: L2, taskRole, needPerson: new Map([['대표', false]]),
    bindings: new Map([['대표', { role: '대표', userId: null, name: '', from: 'none' }]]) })
  assert.equal(lane(agentLane, '대표').warn, undefined)
  assert.deepEqual(lane(agentLane, '대표').agents, ['onto'])
  // a lane without a setting of its own (from null) is the business agent as before — not 「돌릴 에이전트 없음」
  const unset = laneSummaries({ roles: contract().roles, byRole, taskRole, bindings: new Map([['영업', { role: '영업', userId: HA, name: '정하윤', from: 'settings' }]]),
    lanes: new Map([['영업', { mode: 'complete', agents: [], waitMinutes: null, folders: [], from: null }]]) })
  assert.equal(lane(unset, '영업').warn, undefined)
})

test('BP-02 업무 에이전트 레인: 그 일들의 역할 레인 순서 · 폴더 수', () => {
  const l = laneSummaries({ roles: contract().roles, byRole, bindings: new Map(), lanes: lanes(), taskRole })
  const ag = lane(l, AGENT_ROLE)
  assert.deepEqual([ag.kind, ag.agents, ag.folders, ag.people], ['agent', ['onto', 'deepagents'], 2, []])
  assert.equal(ag.warn, undefined)
  const bare = laneSummaries({ roles: contract().roles, byRole, bindings: new Map(), lanes: new Map(), taskRole })
  assert.deepEqual(lane(bare, AGENT_ROLE).agents, ['onto'])
})

test('BP-03 요청 접수만 있는 시작 레인은 시작한 사람이 맡는다', () => {
  const l = laneSummaries({ roles: contract().roles, byRole, bindings: new Map(), lanes: lanes(), taskRole })
  assert.deepEqual(lane(l, '담당자'), { role: '담당자', label: '담당자', kind: 'starter', people: [], agents: [], mode: 'person', effectiveMode: 'person', folders: 0, steps: [], from: 'starter' })
})

test('BP-04 XML: 레인 이름에 사람, 일의 요소 id, 가로 배치, 레인마다 그 일', () => {
  const bindings = new Map([['영업', { role: '영업', userId: HA, name: '정하윤', from: 'settings' }]])
  const l = laneSummaries({ roles: contract().roles, byRole, bindings, lanes: lanes(), taskRole })
  const xml = bpmnOf(contract(), l)
  assert.match(xml, /<bpmn:lane id="Lane_\d+" name="영업 · 정하윤"/)
  assert.match(xml, new RegExp(`<bpmn:userTask id="${actId('견적서 작성')}" name="견적서 작성"`))
  const sales = /<bpmn:lane id="Lane_\d+" name="영업 · 정하윤"[^>]*>([\s\S]*?)<\/bpmn:lane>/.exec(xml)[1]
  assert.ok(sales.includes(actId('견적서 작성')) && sales.includes(actId('고객 회신')) && !sales.includes(actId('대표 승인')))
  assert.match(xml, /isHorizontal="true"/)
  assert.ok(!/저장|proc_def/.test(xml))
})

test('BP-05 그림 모델: 요청 접수(intake) 없이 시작 → 첫 일, 이벤트는 일의 레인, 빈 레인 없음, properties 는 객체', () => {
  const m = viewModelOf(contract())
  assert.ok(!m.elements.some((e) => e.id === 'intake' || e.source === 'intake' || e.target === 'intake'))
  assert.ok(m.elements.some((e) => e.elementType === 'Sequence' && e.source === 'start' && e.target === actId('견적서 작성')))
  assert.equal(m.elements.find((e) => e.id === 'start').role, '영업')
  assert.equal(m.elements.find((e) => e.id === 'end').role, '영업')
  assert.deepEqual(m.roles.map((r) => r.name), ['영업', AGENT_ROLE, '대표'], '담당자 레인은 비어 없어짐')
  assert.deepEqual(m.elements.find((e) => e.source === actId('고객 회신') && e.target === 'end').properties, { priority: 0, default: true })
  const xml = bpmnOf(contract(), [])
  assert.ok(!/"0":"\{"/.test(xml), '글을 펼친 json 이 아님')
  assert.match(xml, /<uengine:json>\{"priority":0,"default":true\}<\/uengine:json>/)
  assert.ok(!/name="담당자"/.test(xml))
  assert.deepEqual(viewModelOf(m).elements.length, m.elements.length, '두 번 해도 같음')
})

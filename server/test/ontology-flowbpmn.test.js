// 병목 보기를 BPMN 위에(src/components/ontology/flowBpmn.js — 2026-11-30 「지금 라이트 버전에 만들어 놓은 기존 BPMN 위에다가 뿌리던 병목 그 표시
// 방법하고 에이전트의 그 뭐 구간 분석하고 … 다 연동이 되면 좋겠어요」): GET /ontology/flow 의 셈 → 지도의 칠 · 꼬리표 · 흔한 길(flowHeat), 그것을
// BPMN 요소 id 로(flowOnBpmn — 일 → 요소, 흔한 길 → 시퀀스 흐름의 양 끝, 사이의 게이트웨이는 지나서). Vue · DB 없이.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flowHeat, flowOnBpmn, pathFlows, routeFlows, stepChip, timeChip, stepTitle, fmtH, TAG_AT, heatSig } from '../../src/components/ontology/flowBpmn.js'

// 「견적 요청 처리」 as the flow view counts it: 견적서 작성 is the bottleneck (6 open), 자료 조사 an agent's step (its runs), 대표 승인 has 2,
// 고객 확인 waits outside (the customer)
const FLOW = {
  bottleneck: { key: '견적서 작성' },
  tasks: [
    { key: '견적서 작성', role: '영업', wip: 6, heat: 3, inPerDay: 2, perDay: 0.5, growing: true, time: { grade: 'run', medH: 2.5, estimated: false, nRun: 8, nMined: 0 }, cand: { fit: 'mid' }, cls: 'human' },
    { key: '대표 승인', role: '대표', wip: 2, heat: 1, inPerDay: 0.5, perDay: 0.5, time: { grade: 'mined', medH: 4, estimated: true, nRun: 0, nMined: 3 } },
    { key: '자료 조사', role: 'AI 리서처', agent: true, wip: 0, heat: 0, time: { grade: 'run', medH: 0.1, estimated: false, nRun: 8 }, agentRun: { n: 8, medH: 0.1 } },
    { key: '고객 확인', role: '고객', outside: true, wip: 3, heat: 0, time: { grade: 'none' } },
    { key: '요청 접수', role: '영업', wip: 0, heat: 0, time: { grade: 'none' } },
    { key: '고객 회신', role: '영업', wip: 0, heat: 0, time: { grade: 'run', medH: 1, estimated: false, nRun: 8 } },
  ],
  path: { steps: ['요청 접수', '자료 조사', '견적서 작성', '대표 승인', '고객 회신'].map((key) => ({ key })), parallel: [] },
}
// the BPMN tab's answer (tasks ↔ element ids, server run.js actId) and what BpmnView drew (ready — flows with their ends)
const TASKS = [['요청 접수', 't_rcv'], ['자료 조사', 't_res'], ['견적서 작성', 't_drf'], ['재무 검토', 't_fin'], ['대표 승인', 't_ceo'], ['고객 회신', 't_rep']].map(([key, elementId]) => ({ key, elementId }))
const node = (id, type) => ({ id, type: `bpmn:${type}`, name: id })
const flow = (source, target) => ({ id: `SequenceFlow_${source}_${target}`, type: 'bpmn:SequenceFlow', name: '', source, target })
const ELEMENTS = [
  node('Lane_0', 'Lane'), node('start', 'StartEvent'), node('end', 'EndEvent'),
  ...TASKS.map((t) => node(t.elementId, 'UserTask')), node('g_t_drf', 'ExclusiveGateway'),
  flow('start', 't_rcv'), flow('t_rcv', 't_res'), flow('t_res', 't_drf'), flow('t_drf', 'g_t_drf'), flow('g_t_drf', 't_fin'), flow('g_t_drf', 't_ceo'),
  flow('t_fin', 't_ceo'), flow('t_ceo', 't_rep'), flow('t_rep', 'end'),
]
const F = (s, t) => `SequenceFlow_${s}_${t}`

test('지도의 칠 · 꼬리표 · 흔한 길(flowHeat): 병목 · 바깥 대기 · 에이전트 · 할 일의 많고 적음, 흔한 길의 관계', () => {
  const h = flowHeat(FLOW)
  assert.deepEqual(Object.fromEntries(h.marks), { '견적서 작성': 'bott', '대표 승인': 'heat1', '자료 조사': 'agent', '고객 확인': 'out', '요청 접수': 'calm', '고객 회신': 'calm' })
  assert.deepEqual(Object.fromEntries(h.badges), {
    '견적서 작성': { text: '병목 · 할 일 6', kind: 'bott' }, '대표 승인': { text: '할 일 2', kind: 'hot' }, '자료 조사': { text: '에이전트', kind: 'agent' }, '고객 확인': { text: '바깥 대기 3', kind: 'out' },
  })
  assert.deepEqual([...h.ways], ['요청 접수\u0000자료 조사', '자료 조사\u0000견적서 작성', '견적서 작성\u0000대표 승인', '대표 승인\u0000고객 회신'])
  assert.deepEqual(h.path.keys, ['요청 접수', '자료 조사', '견적서 작성', '대표 승인', '고객 회신'])
  // BPMN 이 더 쓰는 것: 보통 시간(기록이면 추정) · 풍선 도움말(AI 후보 · 단계 가르기)
  assert.equal(h.steps.get('견적서 작성').time, '보통 2.5시간')
  assert.equal(h.steps.get('대표 승인').time, '보통 4시간 · 추정')
  assert.equal(h.steps.get('요청 접수').time, '')
  // (줄마다 하나 — 영어 화면의 사전이 줄마다 옮기고, 단계 · 역할 이름 줄만 그대로 둔다)
  assert.equal(h.steps.get('견적서 작성').title, ['견적서 작성', '병목', '영업', '지금 할 일 6', '근무일마다 들어옴 2 · 넘김 0.5 ↑', '보통 2.5시간(실행 8건)', 'AI 후보: AI가 초안 · 사람이 확인', '단계 가르기: 사람이 꼭'].join('\n'))
  assert.match(h.steps.get('자료 조사').title, /\n에이전트 구간\n[\s\S]*\n에이전트가 8번$/)
  assert.equal(h.proc, '', '이 셈이 어느 프로세스의 것인지(BPMN 탭은 제 프로세스의 것만 칠한다)')
  assert.equal(flowHeat({ ...FLOW, proc: { key: 'process:q' } }).proc, 'process:q')
  // nothing to count yet: nothing painted
  const e = flowHeat(null)
  assert.equal(e.marks.size + e.badges.size + e.ways.size + e.steps.size, 0)
})

test('고쳐 보기(OntoFlowPlan)의 결과: 바뀌는 일만 「8 → 1」, 에이전트가 맡으면 「→ 에이전트」', () => {
  const h = flowHeat(FLOW, { after: { steps: [{ key: '견적서 작성', ahead: 1 }, { key: '대표 승인', ahead: 2.2 }] } })
  assert.equal(h.badges.get('견적서 작성').text, '병목 · 할 일 6 → 1')
  assert.equal(h.badges.get('대표 승인').text, '할 일 2', '0.5 보다 덜 바뀌면 그대로')
  const a = flowHeat(FLOW, { after: { steps: [{ key: '견적서 작성', ahead: 0, agent: true }] } })
  assert.equal(a.badges.get('견적서 작성').text, '병목 · 할 일 6 → 에이전트')
  assert.equal(a.steps.get('견적서 작성').badge.text, '병목 · 할 일 6 → 에이전트', 'BPMN 의 꼬리표도 같은 것')
})

test('두 일이 나란히: 앞 일에서 두 일로 가는 길이 모두 흔한 길(지도)', () => {
  const h = flowHeat({ tasks: [], path: { steps: [{ key: 'p' }, { key: 'a' }, { key: 'b' }, { key: 'n' }], parallel: [['a', 'b']] } })
  assert.ok(h.ways.has('p\u0000b') && h.ways.has('b\u0000n'))
})

test('흐름의 양 끝으로: 일에서 다음 일까지 게이트웨이만 지나는 흐름 — 다른 일에 닿으면 멈춘다', () => {
  assert.deepEqual([...routeFlows(ELEMENTS, 't_drf', 't_ceo')].sort(), [F('t_drf', 'g_t_drf'), F('g_t_drf', 't_ceo')].sort())
  assert.deepEqual([...routeFlows(ELEMENTS, 't_drf', 't_fin')].sort(), [F('t_drf', 'g_t_drf'), F('g_t_drf', 't_fin')].sort())
  assert.equal(routeFlows(ELEMENTS, 't_rcv', 't_drf').size, 0, '자료 조사(일)를 건너뛰어 가지 않는다')
  assert.equal(routeFlows(ELEMENTS, 't_drf', null).size, 0)
})

test('흔한 길을 BPMN 에(pathFlows): 시작 → 첫 일, 일마다 다음 일(갈림길은 고른 갈래만), 마지막 일 → 끝', () => {
  const h = flowHeat(FLOW)
  const got = pathFlows(h.path, { tasks: TASKS, elements: ELEMENTS })
  assert.deepEqual([...got].sort(), [F('start', 't_rcv'), F('t_rcv', 't_res'), F('t_res', 't_drf'), F('t_drf', 'g_t_drf'), F('g_t_drf', 't_ceo'), F('t_ceo', 't_rep'), F('t_rep', 'end')].sort())
  assert.equal(got.has(F('g_t_drf', 't_fin')), false, '흔한 길이 아닌 갈래(재무 검토)는 굵게 하지 않는다')
  assert.equal(got.has(F('t_fin', 't_ceo')), false)
  // BPMN 의 시작 일이 흔한 길의 시작과 다르면(시작 일을 바꿈) 시작 흐름은 칠하지 않는다
  const fromRes = pathFlows({ keys: ['자료 조사', '견적서 작성'], parallel: [] }, { tasks: TASKS, elements: ELEMENTS })
  assert.deepEqual([...fromRes], [F('t_res', 't_drf')])
  assert.equal(pathFlows({ keys: [] }, { tasks: TASKS, elements: ELEMENTS }).size, 0)
})

test('나란히 하는 두 일(AND 갈림 · 합류): 두 갈래와 합류 뒤가 모두 흔한 길, 두 일 사이(그림에 없는 흐름)는 찾지 않는다', () => {
  const tasks = ['p', 'a', 'b', 'n'].map((k) => ({ key: k, elementId: `t_${k}` }))
  const els = [node('t_p', 'UserTask'), node('t_a', 'UserTask'), node('t_b', 'UserTask'), node('t_n', 'UserTask'), node('g_and_t_p', 'ParallelGateway'), node('j_and_t_p', 'ParallelGateway'),
    flow('t_p', 'g_and_t_p'), flow('g_and_t_p', 't_a'), flow('g_and_t_p', 't_b'), flow('t_a', 'j_and_t_p'), flow('t_b', 'j_and_t_p'), flow('j_and_t_p', 't_n')]
  const got = pathFlows({ keys: ['p', 'a', 'b', 'n'], parallel: [['a', 'b']] }, { tasks, elements: els })
  assert.deepEqual([...got].sort(), els.filter((e) => e.source).map((e) => e.id).sort())
})

test('BPMN 에 칠할 것(flowOnBpmn): 일은 요소 id 로 fl-*, 흔한 길의 흐름은 fl-path · 나머지 흐름은 fl-cool, 꼬리표는 지도의 것 + 보통 시간', () => {
  const p = flowOnBpmn(flowHeat(FLOW), { tasks: TASKS, elements: ELEMENTS })
  assert.equal(p.markers.t_drf, 'fl-bott')
  assert.equal(p.markers.t_ceo, 'fl-heat1')
  assert.equal(p.markers.t_res, 'fl-agent')
  assert.equal(p.markers.t_rcv, 'fl-calm')
  assert.equal(p.markers.t_fin, undefined, '셈에 없는 일(재무 검토)은 칠하지 않는다')
  assert.equal(Object.values(p.markers).includes('fl-out'), false, 'BPMN 에 없는 일(고객 확인)은 건너뛴다')
  assert.equal(p.markers[F('t_drf', 'g_t_drf')], 'fl-path')
  assert.equal(p.markers[F('g_t_drf', 't_fin')], 'fl-cool')
  assert.equal(p.markers[F('t_fin', 't_ceo')], 'fl-cool')
  assert.deepEqual(p.badges.t_drf.chips, [{ text: '병목 · 할 일 6', kind: 'fl-bott' }, { text: '보통 2.5시간', kind: 'fl-time' }])
  assert.deepEqual(p.badges.t_drf.compact, [{ text: '병목 · 할 일 6', kind: 'fl-bott' }], '멀리서는 꼬리표만')
  assert.equal(p.badges.t_drf.testid, 'bpmn-flow-badge')
  assert.equal(p.badges.t_drf.kind, 'bott')
  assert.deepEqual(p.badges.t_drf.position, TAG_AT, '단계 아래(HeatBpmn 의 길 배지처럼) — 레인 머리의 칩과 겹치지 않게')
  assert.deepEqual(p.badges.t_rep.chips, [{ text: '보통 1시간', kind: 'fl-time' }])
  assert.deepEqual(p.badges.t_rep.compact, [], '시간만 있는 꼬리표는 멀리서는 없다')
  assert.equal(p.badges.t_rcv, undefined, '할 일도 시간도 없으면 꼬리표가 없다')
  assert.match(p.titles.t_drf, /^견적서 작성\n병목\n/)
  // no path counted: no flow is cooled
  const noPath = flowOnBpmn(flowHeat({ ...FLOW, path: null }), { tasks: TASKS, elements: ELEMENTS })
  assert.equal(Object.keys(noPath.markers).some((k) => k.startsWith('SequenceFlow_')), false)
  assert.deepEqual(flowOnBpmn(null, { tasks: TASKS, elements: ELEMENTS }).markers, {})
})

test('휴대폰의 단계 단추(stepChip): 지도의 꼬리표, 없으면 보통 시간 — 바탕의 열(glow)도 함께', () => {
  const h = flowHeat(FLOW)
  assert.deepEqual({ ...stepChip(h, '견적서 작성'), title: '' }, { mark: 'bott', glow: { v: 1, tone: 'heat' }, text: '병목 · 할 일 6', kind: 'bott', title: '' })
  assert.deepEqual({ ...stepChip(h, '고객 회신'), title: '' }, { mark: 'calm', glow: { v: 0, tone: 'heat' }, text: '보통 1시간', kind: 'time', title: '' })
  assert.equal(stepChip(h, '없는 일'), null)
  assert.equal(stepChip(null, '견적서 작성'), null)
})

test('읽는 말: 근무 시간 · 시간 칩 · 도움말', () => {
  assert.equal(fmtH(0.1), '6분')
  assert.equal(fmtH(2.5), '2.5시간')
  assert.equal(fmtH(18), '2일')
  assert.equal(fmtH(null), '—')
  assert.equal(timeChip({ time: { grade: 'mined', medH: 9, estimated: true } }), '보통 1일 · 추정')
  assert.equal(timeChip({ time: { grade: 'run', medH: null } }), '')
  assert.equal(stepTitle({ key: '고객 확인', role: '고객', outside: true, wip: 3 }), '고객 확인\n고객 · 바깥 대기\n지금 할 일 3')
})

test('나란히 하는 두 일이 흔한 길의 끝: 두 일 모두에서 합류를 지나 끝으로 — 합류로 가는 두 흐름이 모두 굵다', () => {
  const tasks = ['p', 'a', 'b'].map((k) => ({ key: k, elementId: `t_${k}` }))
  const els = [node('start', 'StartEvent'), node('end', 'EndEvent'), node('t_p', 'UserTask'), node('t_a', 'UserTask'), node('t_b', 'UserTask'),
    node('g_and_t_p', 'ParallelGateway'), node('j_and_t_p', 'ParallelGateway'),
    flow('start', 't_p'), flow('t_p', 'g_and_t_p'), flow('g_and_t_p', 't_a'), flow('g_and_t_p', 't_b'), flow('t_a', 'j_and_t_p'), flow('t_b', 'j_and_t_p'), flow('j_and_t_p', 'end')]
  const got = pathFlows({ keys: ['p', 'a', 'b'], parallel: [['a', 'b']] }, { tasks, elements: els })
  assert.deepEqual([...got].sort(), els.filter((e) => e.source).map((e) => e.id).sort())
  assert.ok(got.has(F('t_a', 'j_and_t_p')), 'a → 합류')
})

test('BPMN 에 없는 흔한 길의 일(θ · 다른 시작): 그 앞뒤 일을 건너 이어 — 빈 자리에서 끊기지 않는다', () => {
  const h = flowHeat({ ...FLOW, path: { steps: ['요청 접수', '자료 조사', '사라진 일', '견적서 작성', '대표 승인'].map((key) => ({ key })), parallel: [] } })
  const got = pathFlows(h.path, { tasks: TASKS, elements: ELEMENTS })
  assert.ok(got.has(F('t_res', 't_drf')), '자료 조사 → (사라진 일) → 견적서 작성')
  assert.ok(got.has(F('t_drf', 'g_t_drf')) && got.has(F('g_t_drf', 't_ceo')))
  // a missing first step: the start is paired with the first one drawn
  const g2 = pathFlows({ keys: ['없는 시작', '요청 접수', '자료 조사'], parallel: [] }, { tasks: TASKS, elements: ELEMENTS })
  assert.ok(g2.has(F('start', 't_rcv')) && g2.has(F('t_rcv', 't_res')))
  assert.equal(pathFlows({ keys: ['없는 일'], parallel: [] }, { tasks: TASKS, elements: ELEMENTS }).size, 0)
})

test('긴 흐름(단계 300개): 흐름 그래프는 한 번만 만든다 — 흔한 길 전체를 칠하는 셈이 가볍다', () => {
  const n = 300
  const tasks = Array.from({ length: n }, (_, i) => ({ key: `s${i}`, elementId: `t_${i}` }))
  const els = [node('start', 'StartEvent'), node('end', 'EndEvent'), ...tasks.map((t) => node(t.elementId, 'UserTask'))]
  els.push(flow('start', 't_0'))
  for (let i = 0; i + 1 < n; i++) { els.push(node(`g_${i}`, 'ExclusiveGateway')); els.push(flow(`t_${i}`, `g_${i}`), flow(`g_${i}`, `t_${i + 1}`), flow(`g_${i}`, 'end')) }
  els.push(flow(`t_${n - 1}`, 'end'))
  const t0 = performance.now()
  const got = pathFlows({ keys: tasks.map((t) => t.key), parallel: [] }, { tasks, elements: els })
  const ms = performance.now() - t0
  assert.equal(got.size, 1 + 2 * (n - 1) + 1, '시작 → 첫 일 · 일마다 갈림을 지나는 두 흐름 · 마지막 일 → 끝(갈림의 끝 갈래는 흔한 길이 아니다)')
  assert.ok(got.has(F('start', 't_0')) && got.has(F(`t_${n - 1}`, 'end')) && !got.has(F('g_0', 'end')))
  assert.ok(ms < 200, `${ms.toFixed(1)}ms`)
})

test('같은 그림이면 같은 지문(heatSig): 10초마다 다시 센 같은 결과로는 다시 그리지 않고, 꼬리표 · 프로세스가 바뀌면 다시 그린다', () => {
  const a = heatSig(flowHeat(FLOW)), b = heatSig(flowHeat(JSON.parse(JSON.stringify(FLOW))))
  assert.equal(a, b)
  assert.notEqual(a, heatSig(flowHeat(FLOW, { after: { steps: [{ key: '견적서 작성', ahead: 1 }] } })))
  assert.notEqual(a, heatSig(flowHeat({ ...FLOW, proc: { key: 'process:other' } })))
  assert.notEqual(a, heatSig(flowHeat({ ...FLOW, tasks: FLOW.tasks.map((t) => (t.key === '대표 승인' ? { ...t, wip: 3 } : t)) })))
  assert.equal(heatSig(null), '')
})

// 2026-12-04 「기존의 히트맵은 등고선 같은 색상 스타일이었는데.. 그게 좀더 멋있었어..」 — 칠의 뜻(marks · 꼬리표)은 그대로, 열은 개선 화면의
// 열지도처럼 등고선 같은 색 띠(lib/heatGlow.js)로: 일마다 v(0~1) · tone 을 지도 · BPMN · 휴대폰이 함께 쓴다
test('열(glow): 병목만 빨간 가운데(v 1), 나머지는 우리 쪽 일의 가장 많은 할 일에 견준 몫(빨강 아래로), 바깥 대기는 회색(tone out)', () => {
  const h = flowHeat(FLOW)
  assert.deepEqual(Object.fromEntries(h.glow), {
    '견적서 작성': { v: 1, tone: 'heat' },
    '대표 승인': { v: 0.33, tone: 'heat' }, // 2 / 6
    '자료 조사': { v: 0, tone: 'heat' },
    '고객 확인': { v: 0.5, tone: 'out' }, // 3 / 6 — 견줄 몫은 우리 쪽 일(바깥은 빼고)
    '요청 접수': { v: 0, tone: 'heat' },
    '고객 회신': { v: 0, tone: 'heat' },
  })
  // 병목이 아닌 일은 할 일이 병목만큼 많아도 빨간 가운데(0.8 이상)에 닿지 않는다 — 가장 뜨거운 띠는 병목의 것
  const tie = flowHeat({ ...FLOW, tasks: FLOW.tasks.map((t) => (t.key === '대표 승인' ? { ...t, wip: 6 } : t)) })
  assert.equal(tie.glow.get('대표 승인').v, 0.79)
  assert.equal(tie.steps.get('대표 승인').glow.v, 0.79, '단계마다의 것(steps)에도 같은 열')
  // 할 일이 하나도 없으면 모두 초록(v 0) — 병목만 그대로
  const none = flowHeat({ ...FLOW, tasks: FLOW.tasks.map((t) => (t.key === '견적서 작성' ? t : { ...t, wip: 0 })) })
  assert.equal(none.glow.get('대표 승인').v, 0)
  assert.equal(flowHeat(null).glow.size, 0)
})

test('열을 BPMN 요소 id 로(flowOnBpmn heat): 그림에 있는 일만, 지문(heatSig)은 열이 바뀌면 바뀐다', () => {
  const p = flowOnBpmn(flowHeat(FLOW), { tasks: TASKS, elements: ELEMENTS })
  assert.deepEqual(p.heat, {
    t_drf: { v: 1, tone: 'heat' }, t_ceo: { v: 0.33, tone: 'heat' }, t_res: { v: 0, tone: 'heat' }, t_rcv: { v: 0, tone: 'heat' }, t_rep: { v: 0, tone: 'heat' },
  })
  assert.equal(p.heat.t_fin, undefined, '셈에 없는 일(재무 검토)은 띠가 없다')
  assert.deepEqual(flowOnBpmn(null, { tasks: TASKS, elements: ELEMENTS }).heat, {})
  // 꼬리표 · 칠은 같고 열만 다른 그림 — 다시 그린다
  const base = flowHeat(FLOW)
  const shifted = { ...base, steps: new Map([...base.steps].map(([k, st]) => [k, k === '대표 승인' ? { ...st, glow: { v: 0.5, tone: 'heat' } } : st])) }
  assert.notEqual(heatSig(shifted), heatSig(base))
})

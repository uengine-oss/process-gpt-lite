// 보드에서 건 하나를 시작에서 결정까지 — 셈만 하는 부분(데이터베이스 없음). change process-board-case-flow.
//   CF-U-01 갈림길의 단추: 길 수로만 안다 · 진행/돌려보내기/마치기/거부 · 거부할 길이 없으면 더한다 · 나란히는 고르지 않는다
//   CF-U-02 고른 길 확인: 없는 길 · 까닭 없는 거부는 거절 · 단계가 내는 값
//   CF-U-03 지도의 다음 단계: 사람이 고른 길이 금액 조건 · 가장 흔한 길보다 먼저, 그새 없어진 길이면 평소대로
//   CF-U-04 시작 관문: 앞 단계를 낸 사람이 건의 주인이고 이 단계도 그 사람 것이면 다시 묻지 않는다(선택 단계 · 멈춘 건 · 에이전트가 끝내는 단계는 그대로)
//   CF-U-05 되돌아갈 곳: 허브(찾던 그대로) · 지도 · 프로젝트만, 다른 주소는 허브
//   CF-U-06 로컬 실행 카드: 업무 화면에서는 지금 단계의 것만 펼친다
//   CF-U-07 요청 → 첫 단계의 출력 칸, 거부로 끝난 건
//   node --test test/board-case-flow.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { optionsOf, checkDecision, decisionValues } from '../lib/ontology/decision.js'
import { nextOf } from '../lib/ontology/mapengine.js'
import { decideStep } from '../lib/ontology/runmode.js'
import { intakeValue, rejectedOf } from '../lib/boards/workRules.js'
import { backOf, withBack, boardFromOf, keepPlaces } from '../../src/components/board/boardFrom.js'
import { stepRunPast } from '../../src/components/board/stepRuns.js'

const END = '__end__'
const ways = (...o) => o.map(([to, p, cond = '']) => ({ to, p, cond }))

test('CF-U-01 갈림길의 단추', () => {
  assert.equal(optionsOf(ways(['가', 1])), null)
  assert.equal(optionsOf(ways(['가', 0.5], ['나', 0.5]), { par: { targets: ['가', '나'] } }), null)
  const k = (o, x) => optionsOf(o, x).map((w) => [w.kind, w.label, w.cond])
  assert.deepEqual(k(ways(['견적', 0.8], [END, 0.2]), { texts: new Map([[END, '예산이 없으면']]) }), [['go', '진행', ''], ['reject', '거부', '예산이 없으면']])
  // the end is where most cases go: not a rejection
  assert.deepEqual(k(ways(['추가 조사', 0.2], [END, 0.8])), [['go', '진행', ''], ['finish', '마치기', '']])
  // a step this case already did: sent back — a way that is no rejection to add
  assert.deepEqual(k(ways(['견적', 0.7], ['접수', 0.3]), { done: new Set(['접수']) }), [['go', '진행', ''], ['back', '돌려보내기 · 접수', '']])
  const added = optionsOf(ways(['가', 0.6], ['나', 0.4]))
  assert.deepEqual(added.map((w) => [w.kind, w.label, w.needsReason, !!w.added]), [['go', '진행 · 가', false, false], ['go', '진행 · 나', false, false], ['reject', '거부', true, true]])
  // a way into a 꼭 step: the ways on around it are not offered, sending back and rejecting are
  const must = [{ to: '재무 검토', p: 0.3 }, { to: '금액 확인', p: 0.4, around: true }, { to: '접수', p: 0.2 }, { to: END, p: 0.1, around: true }]
  assert.deepEqual(optionsOf(must, { done: new Set(['접수']) }).map((w) => w.label), ['진행', '돌려보내기 · 접수', '거부'])
  // a tie, or no past case at all: 「거부」 — 「마치기」 only when the end is where most went
  for (const [a, e, end] of [[0.5, 0.5, 'reject'], [0, 0, 'reject'], [0.4, 0.6, 'finish']]) assert.equal(optionsOf(ways(['가', a], [END, e])).find((x) => x.to === END).kind, end)
  // the step's name says nothing: the same ways, the same buttons
  assert.deepEqual(k(ways(['승인', 0.8], [END, 0.2])).map((x) => x[1]), ['진행', '거부'])
})

test('CF-U-02 고른 길 확인', () => {
  const o = optionsOf(ways(['가', 0.8, '맞으면'], [END, 0.2]))
  assert.throws(() => checkDecision(o, { to: '다' }), { code: 'no_way', status: 409 })
  assert.throws(() => checkDecision(null, { to: '가' }), { code: 'no_way' })
  assert.throws(() => checkDecision(o, { to: END, reason: '  ' }), { code: 'reason', status: 400 })
  assert.deepEqual(decisionValues(checkDecision(o, { to: '가' })), { decision: '진행' })
  assert.deepEqual(decisionValues(checkDecision(o, { to: END, reason: ' 예산 없음 ' })), { decision: '거부', decision_reason: '예산 없음' })
})

test('CF-U-03 지도의 다음 단계 — 사람이 고른 길', async () => {
  const edges = [{ from: '검토', to: '가', p: 0.7, n: 7, cond: '100만원 이상', cond_cases: { attr: 'amount', threshold: 1000000 } }, { from: '검토', to: '나', p: 0.3, n: 3 }]
  const view = { proc: { theta: 0.05 }, tasks: new Map(['검토', '가', '나'].map((k) => [k, { key: k }])), edges }
  const row = { todoId: 't', task: '검토', state: 'done' }
  const go = (decided) => nextOf(view, row, { rows: [row], amount: 5000000, decided })
  assert.equal((await go(null)).creates[0].task, '가')
  const said = await go({ to: '나', label: '진행 · 나' })
  assert.deepEqual([said.creates[0].task, said.creates[0].via.how], ['나', 'decided'])
  assert.deepEqual([(await go({ to: END, label: '거부' })).end, (await go({ to: END, label: '거부' })).how], [true, 'decided'])
  assert.equal((await go({ to: '없어진 단계', label: '진행' })).creates[0].task, '가')
  // a 꼭 step alone goes through it whatever the amount; a person's 「거부」 there still ends the case
  const must = { ...view, edges: [{ ...edges[0], required: true }, edges[1]] }
  assert.equal((await nextOf(must, row, { rows: [row], amount: 1 })).creates[0].task, '가')
  assert.equal((await nextOf(must, row, { rows: [row], decided: { to: END, label: '거부' } })).end, true)
})

test('CF-U-04 시작 관문', () => {
  const d = (x) => decideStep({ mode: 'hitl', kind: 'person', ...x }).act
  assert.equal(d({}), 'wait')
  assert.equal(d({ own: true }), 'person')
  assert.equal(d({ own: true, kind: 'draft' }), 'run')
  assert.equal(d({ own: true, requirement: 'optional', need: 0.9 }), 'wait')
  assert.equal(d({ own: true, paused: true }), 'wait')
  assert.equal(d({ own: true, kind: 'agent' }), 'wait')
})

test('CF-U-05 되돌아갈 곳', () => {
  assert.deepEqual(backOf({}), { to: '/boards', place: 'hub' })
  assert.deepEqual(backOf({ back: '/boards?q=비품&kind=map' }).place, 'hub')
  assert.equal(new URL(`http://x${backOf({ back: '/boards?q=비품&kind=map' }).to}`).searchParams.get('q'), '비품')
  assert.deepEqual(backOf({ back: '/process-map?proc=p%3Aa' }), { to: '/process-map?proc=p%3Aa', place: 'map' })
  assert.equal(backOf({ back: '/projects/12' }).place, 'project')
  for (const bad of ['//evil.example', 'https://evil.example/boards', '/\\evil.example', '/boards/../admin', '/settings', 'javascript:alert(1)']) assert.deepEqual(backOf({ back: bad }), { to: '/boards', place: 'hub' }, bad)
  assert.equal(withBack('/boards/map/a', '/boards'), '/boards/map/a')
  const to = withBack('/boards/map/a?project=1', '/boards?q=비품')
  assert.equal(backOf(Object.fromEntries(new URL(`http://x${to}`).searchParams)).place, 'hub')
  // the board's own way back rides along to a case opened from it, and back
  assert.equal(boardFromOf({ from: to }).to.includes('back='), true)
})

test('CF-U-06 로컬 실행 카드', () => {
  const m = (todoId, x = {}) => ({ kind: 'local_run', content: { todoId, state: 'failed', ...x } })
  assert.equal(stepRunPast(m('1'), { todoId: '2' }), true)
  assert.equal(stepRunPast(m('2'), { todoId: '2' }), false)
  assert.equal(stepRunPast(m('1'), { todoId: null }), true)
  assert.equal(stepRunPast(m('1'), null), false)
  assert.equal(stepRunPast(m('1', { state: 'running' }), { todoId: '2' }), false)
  assert.equal(stepRunPast(m(null), { todoId: '2' }), false)
  assert.equal(stepRunPast({ kind: 'text', content: {} }, { todoId: '2' }), false)
})

test('CF-U-07 요청 → 첫 단계의 출력 칸 · 거부로 끝난 건', () => {
  const form = { fields: [{ key: 'result', type: 'textarea' }] }
  assert.deepEqual(intakeValue(form, { subject: '의자', body: '12개' }), { result: '의자\n\n12개' })
  assert.equal(intakeValue(form, { body: '12개' }, { result: '적음' }), null)
  assert.equal(intakeValue({ fields: [{ key: 'a', type: 'textarea' }, { key: 'b', type: 'textarea' }] }, { body: 'x' }), null)
  assert.deepEqual(rejectedOf([{ state: 'moved' }, { state: 'rejected', task: '검토', reason: '예산' }]), { rejected: { step: '검토', why: '예산' } })
  assert.deepEqual(rejectedOf([{ state: 'rejected', task: '검토' }, { state: 'rewound' }]), {})
})

test('DG-01 보고 있는 보드 목록 — 다시 읽어도 카드의 자리는 그대로, 새로 생긴 것은 맨 뒤', () => {
  const was = [{ id: 'a', open: 1 }, { id: 'p', kind: 'map', open: 2 }, { id: 'b', open: 3 }]
  const now = [{ id: 'new', open: 1 }, { id: 'b', open: 4 }, { id: 'a', open: 0 }, { id: 'p', kind: 'map', open: 2 }]
  assert.deepEqual(keepPlaces(was, now).map((b) => [b.id, b.open]), [['a', 0], ['p', 2], ['b', 4], ['new', 1]])
  assert.deepEqual(keepPlaces([], now), now)
  assert.deepEqual(keepPlaces(was, []), [])
})

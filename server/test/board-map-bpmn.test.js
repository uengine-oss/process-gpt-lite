// 지도 프로세스의 보드 · 칸반 ↔ BPMN (change process-board-map-bpmn) — DB · 그래프 · 모델 없이 순수한 조각.
//   MB-U-01 지도 프로세스의 열: 정의를 펼친 단계(run.js unfold — 주 시작부터, 다른 시작만 닿는 단계는 그 뒤) · 열 key = run.js actId = BPMN 의 요소
//           id · 역할 · 에이전트 단계 · 지도에 없는 단계(건이 가 있는 곳)는 그 뒤에 · 스냅샷의 요청 접수(intake)는 열이 아님 · 끝은 「완료」
//   MB-U-02 건이 가 있는 단계(stepsAt) · 엔진이 끝낸 건은 인스턴스가 무엇이라 하든 완료(mapCaseInst)
//   MB-U-03 BPMN 위의 건 수(boardBpmn.js): 열의 건 수와 같다(병렬 건은 두 단계에) · 병목은 붉은 핵(v 1 · fl-bott) · 나머지는 많을수록 뜨겁게
//           (최대 0.79) · 0건은 꼬리표 없음 · 고른 단계 · 그림에 없는 단계 · 누른 요소 → 열
//   MB-U-04 지도 건의 업무 화면 규칙(workRules): 단계 · 결과 양식 · 요청 탭 · 단추(다시 진행 없음 · 「진행」은 잡아 둔 단계를 맡은 사람에게) · 버림 없음
//   MB-U-05 같은 요소 id: 지도 건의 BPMN(casebpmn.js — 지도 프로세스의 BPMN 보기와 같은 생성기)에 보드의 단계 열이 모두 그 id 로 있다
//   MB-U-06 보드에서 연 건(boardFrom.js — D7): 건의 주소에 보드 주소(?from)와 열(?step · 끝난 건 ?col) · 왼쪽 목록이 읽는 보드(같은 거르기) ·
//           되돌아갈 주소(보기 · 고른 단계 그대로) · 이 앱의 보드 주소만 받음
// 회사 · 사람은 지어낸 것. Run: node --test test/board-map-bpmn.test.js
process.env.PRO_ONTOLOGY_BOLT_URL = ''
import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../lib/boards/rules.js'
import * as W from '../lib/boards/workRules.js'
import { actId, unfold } from '../lib/ontology/run.js'
import { caseBpmn } from '../lib/ontology/casebpmn.js'
import { quoteView } from './fixtures/map-case-view.mjs'
import { countsOf, boardOnBpmn, offDiagram, columnOfPick } from '../../src/components/board/boardBpmn.js'
import { boardFromOf, cardPage } from '../../src/components/board/boardFrom.js'

const walksOf = (view) => view.proc.entries.map((e) => unfold(view, e, view.proc.theta).nodes)

test('MB-U-01 지도 프로세스의 열 — 정의를 그때 펼친 단계, key 는 actId, 지도에 없는 단계는 뒤에, 끝은 완료', () => {
  const view = quoteView()
  const cols = R.mapColumnsOf(walksOf(view), view.tasks, { idOf: actId })
  assert.deepEqual(cols.map((c) => c.name), ['요청 검토', '단가 조회', '현장 실측', '견적서 작성', '정밀 견적', '고객 회신', '완료'])
  assert.deepEqual(cols.slice(0, -1).map((c) => c.key), cols.slice(0, -1).map((c) => actId(c.name)))
  assert.deepEqual([cols[0].role, cols[2].role, cols[4].role], ['영업', '설계', '재무'])
  assert.equal(cols.at(-1).key, R.DONE_COLUMN)
  // another start: only the steps it alone reaches come after the main start's
  view.tasks.set('긴급 견적', { key: '긴급 견적', role: '영업', status: 'active' })
  view.edges.push({ from: '긴급 견적', to: '견적서 작성', p: 1, n: 3, status: 'active' })
  view.proc.entries = ['요청 검토', '긴급 견적']
  assert.deepEqual(R.mapColumnsOf(walksOf(view), view.tasks, { idOf: actId }).map((c) => c.name), ['요청 검토', '단가 조회', '현장 실측', '견적서 작성', '정밀 견적', '고객 회신', '긴급 견적', '완료'])
  // a step a case is at that the map no longer walks to: after them, marked; the snapshot's own 요청 접수 is not a column; one only once
  const extra = [{ id: actId('옛 검토'), name: '옛 검토' }, { id: 'intake', name: '요청 접수' }, { id: actId('견적서 작성'), name: '견적서 작성' }]
  const more = R.mapColumnsOf([['요청 검토', '견적서 작성']], view.tasks, { idOf: actId, extra })
  assert.deepEqual(more.map((c) => [c.name, !!c.offMap]), [['요청 검토', false], ['견적서 작성', false], ['옛 검토', true], ['완료', false]])
  // an agent's step (runner agent) is an agent column
  const t = new Map([['조회', { role: '', runner: 'agent' }]])
  assert.equal(R.mapColumnsOf([['조회']], t, { idOf: actId })[0].kind, 'agent')
  // nothing walks (a process with no steps yet): 「완료」 alone
  assert.deepEqual(R.mapColumnsOf([], new Map(), { idOf: actId }).map((c) => c.key), [R.DONE_COLUMN])
})

test('MB-U-02 건이 가 있는 단계 · 끝난 건', () => {
  const rows = [
    { i: { status: 'RUNNING', current_activity_ids: [actId('옛 검토')] }, todos: [{ activity_id: actId('옛 검토'), activity_name: '옛 검토', status: 'TODO' }] },
    { i: { status: 'RUNNING', current_activity_ids: [] }, todos: [{ activity_id: 'a2', activity_name: '견적', status: 'IN_PROGRESS' }, { activity_id: 'a1', activity_name: '접수', status: 'DONE' }] },
    { i: { status: 'COMPLETED', current_activity_ids: ['gone'] }, todos: [] },
  ]
  assert.deepEqual(R.stepsAt(rows), [{ id: actId('옛 검토'), name: '옛 검토' }, { id: 'a2', name: '견적' }])
  assert.equal(R.mapCaseInst({ case_status: 'done', status: 'RUNNING' }).status, 'COMPLETED')
  assert.equal(R.mapCaseInst({ case_status: 'ended_early', status: 'RUNNING' }).status, 'COMPLETED')
  assert.equal(R.mapCaseInst({ case_status: 'running', status: 'RUNNING' }).status, 'RUNNING')
  // the card the board makes of it: in its step's column, finished in 완료
  const view = quoteView()
  const cols = R.mapColumnsOf(walksOf(view), view.tasks, { idOf: actId })
  assert.deepEqual(R.instanceStages(cols, R.mapCaseInst({ case_status: 'running', status: 'RUNNING', current_activity_ids: [actId('현장 실측')] }), []).stages, [actId('현장 실측')])
  assert.equal(R.instanceStages(cols, R.mapCaseInst({ case_status: 'done', status: 'RUNNING', current_activity_ids: [actId('현장 실측')] }), []).closed, true)
})

// a board as the server answers it: columns and cards (stages · closed)
const COLS = [{ key: 'a', name: '접수', kind: 'human' }, { key: 'b', name: '검토', kind: 'human' }, { key: 'c', name: '승인', kind: 'human' }, { key: 'd', name: '회신', kind: 'human' }, { key: R.DONE_COLUMN, name: '완료', kind: 'done' }]
const card = (id, stages, closed = false) => ({ id, stages, closed })
const CARDS = [card(1, ['b']), card(2, ['b']), card(3, ['b']), card(4, ['b']), card(5, ['c']), card(6, ['b', 'c']), card(7, ['a']), card(8, [R.DONE_COLUMN], true), card(9, [R.DONE_COLUMN], true)]

test('MB-U-03 BPMN 위의 건 수 · 열 — 칸반의 열과 같은 수, 병목은 붉은 핵', () => {
  const counts = countsOf(COLS, CARDS)
  assert.deepEqual(counts, { a: 1, b: 5, c: 2, d: 0, [R.DONE_COLUMN]: 2 })
  // the same as the server's per-column count (rules.js bottleneck — what the 칸반's column heads show)
  const stats = R.bottleneck(COLS, CARDS.map((x) => ({ ...x, since: {} }))).stats
  for (const c of COLS) assert.equal(counts[c.key], stats[c.key].count, c.name)
  const p = boardOnBpmn(COLS, CARDS, { bottleneck: 'b', picked: 'c' })
  assert.deepEqual(p.heat.b, { v: 1, tone: 'heat' })
  assert.deepEqual(p.badges.b.chips, [{ text: '병목 · 5건', kind: 'fl-bott' }])
  assert.equal(p.badges.b.testid, 'board-bpmn-count')
  assert.equal(p.markers.b, 'fl-bott')
  // the others hotter the more they hold, under the red core; the picked one marked; none on 0 — and no 「완료」 on the diagram
  assert.equal(p.heat.c.v, 0.4)
  assert.equal(p.heat.a.v, 0.2)
  assert.deepEqual(p.markers.c, ['fl-heat2', 'picked'])
  assert.equal(p.markers.a, 'fl-heat1')
  assert.deepEqual(p.badges.c.chips, [{ text: '2건', kind: 'fl-hot' }])
  assert.equal(p.markers.d, 'fl-calm')
  assert.equal(p.badges.d, undefined)
  assert.equal(p.heat.d, undefined)
  assert.equal(p.attrs.d['data-count'], '0')
  assert.equal(p.markers[R.DONE_COLUMN], undefined)
  // a bottleneck the filters left empty is not painted as one; nothing named — the hottest is not red
  assert.equal(boardOnBpmn(COLS, CARDS.filter((x) => !x.stages.includes('b')), { bottleneck: 'b' }).markers.b, 'fl-calm')
  assert.ok(boardOnBpmn(COLS, CARDS).heat.b.v < 1)
  // the steps the diagram does not draw: listed beside it (not 「완료」); before it drew: none
  assert.deepEqual(offDiagram(COLS, new Set(['a', 'b', 'c'])).map((c) => c.key), ['d'])
  assert.deepEqual(offDiagram(COLS, null), [])
  // a press: a step of the board → its column; a lane, a way, an unknown element → nothing
  assert.equal(columnOfPick(COLS, { id: 'c', kind: 'task' }), 'c')
  assert.equal(columnOfPick(COLS, { id: 'Lane_1', kind: 'lane' }), '')
  assert.equal(columnOfPick(COLS, { id: 'x', kind: 'task' }), '')
  assert.equal(columnOfPick(COLS, null), '')
})

test('MB-U-04 지도 건의 업무 화면 — 단계 · 결과 양식 · 요청 탭 · 단추', () => {
  const steps = [{ activityId: 'a1', name: '요청 검토', kind: 'human', role: '영업' }, { activityId: 'a2', name: '단가 조회', kind: 'agent', role: '업무 에이전트' }, { activityId: 'a1', name: '요청 검토', kind: 'human', role: '영업' }]
  assert.deepEqual(W.mapStepsOf(steps), [{ id: 'a1', name: '요청 검토', kind: 'human', role: '영업' }, { id: 'a2', name: '단가 조회', kind: 'agent', role: '업무 에이전트' }])
  assert.deepEqual(R.columnsOf({ steps: W.mapStepsOf(steps) }).map((c) => c.key), ['a1', 'a2', R.DONE_COLUMN])
  // an earlier step's tab names its one value 「<step> 결과」
  const todos = [{ id: 't1', activity_id: 'a1', activity_name: '요청 검토', status: 'DONE', output: { onto_map_a1_form: { result: '현장 실측이 필요해요' } } }]
  const h = W.historyOf(todos, W.mapFormsOf(todos))
  assert.deepEqual(h[0].fields.map((f) => [f.label, f.text]), [['요청 검토 결과', '현장 실측이 필요해요']])
  // the request (on the case — no 요청 접수 step): its plain values, named
  const r = W.requestTab({ subject: '가람상사 교육장 견적', customer: '가람상사', body: '30석', sender: '', files: [{ name: 'a.pdf' }] }, 5)
  assert.deepEqual([r.name, r.at, r.fields.map((f) => [f.label, f.text])], ['요청', 5, [['제목', '가람상사 교육장 견적'], ['고객', '가람상사'], ['내용', '30석']]])
  assert.equal(W.requestTab({}), null)
  assert.equal(W.requestTab(null), null)
  // no 「다시 진행」 for a case of the map — its engine does not take a finished step again; 알리기 stays
  assert.deepEqual(W.actionsFor('not_advanced', { involved: true, map: true }), ['notify'])
  assert.deepEqual(W.actionsFor('not_advanced', { involved: true }), ['resend', 'notify'])
  // 「진행」: a step the map holds, for whoever may release it (the server says so — release); nobody else
  assert.deepEqual(W.actionsFor('held', { map: true, release: true }), ['release'])
  assert.deepEqual(W.actionsFor('held', { map: true }), [])
  assert.deepEqual(W.actionsFor('agent_failed', { map: true, admin: true }), ['retry'])
  // no 버림 for a case of the map, even for an administrator
  assert.equal(W.canDiscard({ admin: true, mineOpen: true, map: true }), false)
})

test('MB-U-05 같은 요소 id — 지도 건의 BPMN 에 보드의 단계 열이 모두 그 id 로', () => {
  const view = quoteView()
  const cols = R.mapColumnsOf(walksOf(view), view.tasks, { idOf: actId }).filter((c) => c.kind !== 'done')
  const { xml } = caseBpmn(view, { entry: '요청 검토', rows: [], theta: 0.05 })
  for (const c of cols) assert.ok(xml.includes(`id="${c.key}"`), `${c.name} → ${c.key}`)
})

test('MB-U-06 보드에서 연 건 — 보드 주소 · 열이 건의 주소에, 왼쪽 목록은 같은 거르기로 · 되돌아가면 그대로', () => {
  const board = '/boards/map/p%3Aquote?view=bpmn&task=t_abc&q=%EB%9D%BC%EC%98%A8&owner=u1'
  const open = cardPage({ id: 'onto-map.1', closed: false }, 't_abc', board)
  const u = new URL(open, 'http://x')
  assert.equal(u.pathname, '/routines/onto-map.1/work')
  assert.equal(u.searchParams.get('step'), 't_abc')
  assert.equal(u.searchParams.get('from'), board)
  // a finished case: its whole page, the column as ?col
  const done = new URL(cardPage({ id: 'i.2', closed: true }, '__done', board), 'http://x')
  assert.deepEqual([done.pathname, done.searchParams.get('col'), done.searchParams.get('step')], ['/routines/i.2', '__done', null])
  // the page reads it back: the board to read (its filters only — not the view), the way back (as it was), 칸반 or BPMN, the step picked
  const f = boardFromOf(Object.fromEntries(u.searchParams))
  assert.equal(f.to, board)
  assert.equal(f.api, `/boards/map/p%3Aquote?owner=u1&q=${encodeURIComponent('라온')}`)
  assert.deepEqual([f.view, f.task, f.filters], ['bpmn', 't_abc', { q: '라온', owner: 'u1' }])
  assert.deepEqual(boardFromOf({ from: '/boards/sales_demo' }), { to: '/boards/sales_demo', api: '/boards/sales_demo', filters: {}, view: 'kanban', task: '' })
  // only a board's address of this app
  for (const bad of ['', 'https://elsewhere.example/boards/x', '//elsewhere.example/boards/x', '/boards/', '/settings', '/boards//x', '/boards\\x']) assert.equal(boardFromOf({ from: bad }), null, bad)
  // (after the dots are resolved: still one board — not another screen of the app; verify B4-2)
  for (const bad of ['/boards/../settings', '/boards/%2e%2e/settings', '/boards/x/../../admin', '/boards/map/../../settings', '/boards/x/y', '/boards/map']) assert.equal(boardFromOf({ from: bad }), null, bad)
  // (a search word may hold any character — only the path is checked)
  assert.equal(boardFromOf({ from: '/boards/sales_demo?q=a%2F%2Fb' }).filters.q, 'a//b')
  assert.equal(boardFromOf({ from: '/boards/sales_demo?q=a//b' }).filters.q, 'a//b')
  // without one: no board along (the page as before)
  assert.equal(new URL(cardPage({ id: 'i.3' }, 'a1', null), 'http://x').searchParams.get('from'), null)
})

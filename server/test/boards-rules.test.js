// 프로세스 보드의 규칙 — 데이터베이스 없이(change process-kanban-sales-example, server/lib/boards/rules.js, design.md).
// 보드는 등록된 프로세스 정의를 보는 화면이다: 열 = 정의의 단계, 카드 = 인스턴스(엔진이 남긴 current_activity_ids — 병렬이면 여럿).
//   PB-U-01 열: 정의의 사람 · 에이전트 단계를 정의 순서대로, 끝에 「완료」
//   PB-U-02 인스턴스의 지금 단계: current_activity_ids(병렬 둘) · 배열이 늦으면 진행 중인 할 일로 · 끝난 건은 완료 · 맞는 열이 없으면 첫 열
//   PB-U-03 머문 시간: 그 단계 할 일의 시작(가장 최근) · 없으면 인스턴스의 마지막 변경
//   PB-U-04 병목: 열마다 건수 · 평균 · 가장 오래, 가장 많이 쌓인 열(두 건 이상, 같으면 평균이 긴 쪽)
//   PB-U-05 거르기: 단계(병렬 카드는 어느 단계로든) · 상태 · 담당 · 찾는 말(제목 · 신청 값)
//   PB-U-06 내 차례: 내 할 일 · 끝나지 않음 · 그 단계에 와 있음(쉼표로 여럿인 담당 포함)
//   PB-U-07 단계의 고르기(승인 · 반려): 양식의 첫 radio · select 의 보기 — 두 모양({key,label} · {값: 이름})
//   cd server && node --test test/boards-rules.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../lib/boards/rules.js'

const def = { steps: [
  { id: 'start', kind: 'start' }, { id: 'a_lead', name: '리드 접수', kind: 'human', role: '영업 담당', formId: 'f_lead' }, { id: 'a_disc', name: '상담', kind: 'human', role: '영업 담당' },
  { id: 'gw', kind: 'gateway' }, { id: 'a_demo', name: '제안 · 데모', kind: 'human', role: '프리세일즈' }, { id: 'a_sec', name: '보안 검토', kind: 'agent', role: '보안 담당' },
  { id: 'a_appr', name: '계약 승인', kind: 'human', role: '영업 팀장', formId: 'f_appr' }, { id: 'end', kind: 'end' }] }
const cols = R.columnsOf(def)
const H = 3600e3

test('PB-U-01 열은 정의의 단계 순서 · 끝에 완료', () => {
  assert.deepEqual(cols.map((c) => c.key), ['a_lead', 'a_disc', 'a_demo', 'a_sec', 'a_appr', R.DONE_COLUMN])
  assert.equal(cols[0].formId, 'f_lead')
  assert.equal(cols.at(-1).kind, 'done')
})

test('PB-U-02 인스턴스의 지금 단계 — 병렬 · 늦은 배열 · 완료 · 맞는 열 없음', () => {
  assert.deepEqual(R.instanceStages(cols, { status: 'RUNNING', current_activity_ids: ['a_sec', 'a_demo'] }), { stages: ['a_demo', 'a_sec'], primary: 'a_demo', closed: false })
  // the array lags behind a work item already underway (the instance page reads it the same way)
  assert.deepEqual(R.instanceStages(cols, { status: 'RUNNING', current_activity_ids: ['a_disc'] }, [{ activity_id: 'a_demo', status: 'IN_PROGRESS' }, { activity_id: 'a_lead', status: 'DONE' }]).stages, ['a_disc', 'a_demo'])
  // a pre-made next work item (TODO) is not underway
  assert.deepEqual(R.instanceStages(cols, { status: 'RUNNING', current_activity_ids: ['a_disc'] }, [{ activity_id: 'a_appr', status: 'TODO' }]).stages, ['a_disc'])
  assert.deepEqual(R.instanceStages(cols, { status: 'COMPLETED', current_activity_ids: [] }), { stages: [R.DONE_COLUMN], primary: R.DONE_COLUMN, closed: true })
  assert.deepEqual(R.instanceStages(cols, { status: 'RUNNING', current_activity_ids: ['gone'] }).stages, ['a_lead'])
})

test('PB-U-03 머문 시간', () => {
  const t0 = Date.UTC(2026, 11, 20, 0, 0)
  const todos = [{ activity_id: 'a_appr', start_date: new Date(t0 - 5 * H) }, { activity_id: 'a_appr', start_date: new Date(t0 - H) }, { activity_id: 'a_disc', start_date: new Date(t0 - 9 * H) }]
  assert.equal(R.enteredAt(todos, 'a_appr', {}), t0 - H)
  assert.equal(R.enteredAt([], 'a_appr', { updated_at: new Date(t0 - 2 * H) }), t0 - 2 * H)
  assert.equal(R.enteredAt([], 'a_appr', {}), null)
})

test('PB-U-04 병목 — 가장 많이 쌓인 열', () => {
  const now = Date.UTC(2026, 11, 20)
  const card = (stages, hours, closed = false) => ({ stages, closed, since: Object.fromEntries(stages.map((k, i) => [k, now - hours[i] * H])) })
  const cards = [card(['a_appr'], [74]), card(['a_appr'], [5]), card(['a_appr'], [26]), card(['a_demo', 'a_sec'], [30, 30]), card(['a_sec'], [52]), card([R.DONE_COLUMN], [0], true)]
  const b = R.bottleneck(cols, cards, now)
  assert.equal(b.top, 'a_appr')
  assert.deepEqual(b.stats.a_appr, { count: 3, avgMs: Math.round(((74 + 5 + 26) / 3) * H), maxMs: 74 * H })
  assert.equal(b.stats.a_sec.count, 2)
  assert.equal(b.stats.a_demo.count, 1)
  assert.equal(b.stats[R.DONE_COLUMN].count, 1)
  // a tie goes to the longer wait; one card alone is no bottleneck
  assert.equal(R.bottleneck(cols, [card(['a_sec'], [52]), card(['a_sec'], [30]), card(['a_appr'], [1]), card(['a_appr'], [2])], now).top, 'a_sec')
  assert.equal(R.bottleneck(cols, [card(['a_appr'], [1])], now).top, null)
})

test('PB-U-05 거르기', () => {
  const cards = [
    { title: '가나정밀(가상) · Process GPT Lite', stages: ['a_disc'], closed: false, owners: ['u1'], fields: { company: '가나정밀(가상)', size: 1200 } },
    { title: '다온물류(가상) · Process GPT', stages: ['a_demo', 'a_sec'], closed: false, owners: ['u2', 'u3'], fields: { need: '배차 승인 자동화' } },
    { title: '별빛제조(가상)', stages: [R.DONE_COLUMN], closed: true, owners: [], fields: {} },
  ]
  const t = (f) => R.filterCards(cards, f).map((c) => c.title.slice(0, 4))
  assert.deepEqual(t({ stage: 'a_sec' }), ['다온물류'])
  assert.deepEqual(t({ status: 'closed' }), ['별빛제조'])
  assert.deepEqual(t({ status: 'open' }), ['가나정밀', '다온물류'])
  assert.deepEqual(t({ owner: 'u3' }), ['다온물류'])
  assert.deepEqual(t({ q: '배차' }), ['다온물류'])
  assert.deepEqual(t({ q: '1200' }), ['가나정밀'])
  assert.deepEqual(t({}), ['가나정밀', '다온물류', '별빛제조'])
})

test('PB-U-06 내 차례', () => {
  const me = { id: 'u1', email: 'a@x.example' }
  const inst = { current_activity_ids: ['a_appr'] }
  assert.equal(R.isMine({ status: 'IN_PROGRESS', activity_id: 'a_appr', user_id: 'u1' }, me, inst), true)
  assert.equal(R.isMine({ status: 'IN_PROGRESS', activity_id: 'a_appr', user_id: 'agent-9,a@x.example' }, me, inst), true)
  assert.equal(R.isMine({ status: 'TODO', activity_id: 'a_appr', user_id: 'u1' }, me, inst), true)
  assert.equal(R.isMine({ status: 'TODO', activity_id: 'a_disc', user_id: 'u1' }, me, inst), false) // not reached
  assert.equal(R.isMine({ status: 'DONE', activity_id: 'a_appr', user_id: 'u1' }, me, inst), false)
  assert.equal(R.isMine({ status: 'IN_PROGRESS', activity_id: 'a_appr', user_id: 'u2' }, me, inst), false)
  // (an id that only contains mine is not mine)
  assert.equal(R.isMine({ status: 'IN_PROGRESS', activity_id: 'a_appr', user_id: 'xu1' }, me, inst), false)
})

test('PB-U-07 단계의 고르기', () => {
  assert.deepEqual(R.choiceOf({ fields: [{ key: 'comment', type: 'textarea' }, { key: 'decision', text: '계약 승인', type: 'radio', items: [{ 승인: '승인' }, { 반려: '반려' }] }] }),
    { field: 'decision', label: '계약 승인', options: [{ key: '승인', label: '승인' }, { key: '반려', label: '반려' }] })
  assert.deepEqual(R.choiceOf({ fields: [{ key: 'ok', type: 'select', items: [{ key: 'y', label: '네' }] }] }).options, [{ key: 'y', label: '네' }])
  assert.equal(R.choiceOf({ fields: [{ key: 'notes', type: 'textarea' }] }), null)
  assert.equal(R.choiceOf(null), null)
})

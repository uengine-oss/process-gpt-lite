import test from 'node:test'
import assert from 'node:assert/strict'
import { placeLocalRuns, placeFollowups, placedUnder, followupStatus } from '../../src/localFollowup.js'

const user = id => ({ id, role: 'user', kind: 'text' })
const card = (id, followupMessageId) => ({ id, role: 'assistant', kind: 'local_run', content: { chat: true, followupMessageId } })
const reply = { id: 'a', role: 'assistant', kind: 'text' }
test('동일 카드 한 장만 말풍선 뒤에 표시하고 원본 순서와 답변을 보존한다', () => {
  const run = card('r', '2')
  const rows = Object.freeze([user(1), run, reply, user(2), user(3)])
  const out = placeLocalRuns(rows)
  assert.deepEqual(out.map(m => m.id), [1, 'a', 2, 'r', 3])
  assert.equal(out[3], rows[1])
  assert.deepEqual(placeLocalRuns(out), out)
})
test('대상 메시지가 없거나 이전 형식, 새로 시작한 실행, 단계 카드이면 그대로 둔다', () => {
  const step = card('s', 'u')
  step.content.chat = false
  const rows = [card('x', 'missing'), card('q', 'a'), card('z'), step, reply, user('u'), card('new', 'u')]
  assert.equal(placeLocalRuns(rows), rows)
})
test('두 실행이 엇갈리고 카드와 추가 요청이 서로 다른 시점에 와도 각자 연결한다', () => {
  const rows = [card('x', 'b'), card('y', 'a'), user('a'), user('b')]
  assert.deepEqual(placeLocalRuns(rows).map(m => m.id), ['a','y','b','x'])
})
test('같은 실행의 다른 입력과 분리하고 PC 수신을 성공으로 표시하지 않는다', () => {
  const run = { ...card('r','m').content, followupSteerId:'s', steers:[{ id:'s', state:'received' }, { id:'other', state:'failed' }] }
  assert.equal(followupStatus(run).label, 'PC에서 추가 요청을 받았어요.')
  for (const state of ['pending','sent','applied','failed']) {
    run.steers[0] = { id:'s', state, reason:'종료' }
    assert.equal(followupStatus(run).state, state)
    assert.equal(followupStatus(run).reason, state === 'failed' ? '종료' : null)
  }
  assert.equal(followupStatus({ ...run, followupSteerId:null }), null)
  assert.equal(followupStatus({ ...run, chat:false }), null)
})

// 2026-12-17 사용자 「이 방식을 브라우저 유즈 창을 재사용하는 경우에도 적용하면 좋겠다」: a browser task card follows the person's latest words
// for it (content.toTask — steering, an answer in the chat, going on on its own card)
const task = (id, state = 'running') => ({ id, role: 'agent', kind: 'task', content: { state, title: '노트북에 넣기' } })
const said = (id, toTask, key = 'toTask') => ({ id, role: 'user', kind: 'text', content: { text: id, ...(toTask ? { [key]: toTask } : {}) } })
test('브라우저 작업 카드는 그 작업에 간 가장 최근 말 바로 아래로 — 앞선 말 · 다른 말 · 답 순서는 그대로', () => {
  const t = task('t1')
  const ack = { id: 'ack', role: 'agent', kind: 'text', content: { text: '그대로 전했어요', steered: 't1' } }
  const rows = Object.freeze([said('ask'), t, said('w1', 't1'), ack, said('other'), said('w2', 't1'), reply])
  const out = placeFollowups(rows)
  assert.deepEqual(out.map(m => m.id), ['ask', 'w1', 'ack', 'other', 'w2', 't1', 'a'])
  assert.equal(out[5], t)
  assert.deepEqual(placeFollowups(out).map(m => m.id), out.map(m => m.id))
  assert.equal(placedUnder(out[5], out[4]), true)
  assert.equal(placedUnder(out[1], out[0]), false)
})
test('작업보다 앞선 말 · 없는 작업 · 다른 작업의 말이면 그대로, 실행 카드와 브라우저 카드가 함께 있어도 각자', () => {
  const rows = [said('early', 't9'), task('t9'), said('x', 'nope'), reply]
  assert.equal(placeFollowups(rows), rows)
  const run = card('r', 'w')
  const mixed = [said('go'), run, task('t2'), said('w'), said('s', 't2'), reply]
  assert.deepEqual(placeFollowups(mixed).map(m => m.id), ['go', 'w', 'r', 's', 't2', 'a'])
  assert.equal(placeLocalRuns, placeFollowups)
})
test('멈춘 작업을 이어서 한 말(toCard)도 그 카드를 아래로 — 지시(toTask)와 같은 규칙', () => {
  const t = task('t3', 'cancelled')
  const rows = [said('ask'), t, said('other'), said('again', 't3', 'toCard'), reply]
  const out = placeFollowups(rows)
  assert.deepEqual(out.map(m => m.id), ['ask', 'other', 'again', 't3', 'a'])
  assert.equal(placedUnder(out[3], out[2]), true)
})

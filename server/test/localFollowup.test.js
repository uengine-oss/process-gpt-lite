import test from 'node:test'
import assert from 'node:assert/strict'
import { placeLocalRuns, followupStatus } from '../../src/localFollowup.js'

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

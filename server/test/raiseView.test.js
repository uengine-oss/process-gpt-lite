// 「더 높은 모델로」의 화면 계산 (change raise-model-and-learn, src/raise.js · src/turnState.js): 서버 없이
import test from 'node:test'
import assert from 'node:assert/strict'
import { standing, dearer, raisable, raisedOver, cardPlace, troubled, toolName } from '../../src/raise.js'
import { applyTurnEvent } from '../../src/turnState.js'

const ladder = { enabled: true, rungs: [{ key: 'a', name: '빠른', cost: 1 }, { key: 'b', name: '중간', cost: 5.2 }, { key: 'c', name: '높은', cost: null }] }
test('지금 등급에서 본 사다리와 비용: 단가를 모르면 배수를 말하지 않는다', () => {
  assert.equal(standing({ enabled: false }, 'a'), null)
  assert.equal(standing({ enabled: true, rungs: [{ key: 'a' }] }, 'a'), null)
  assert.deepEqual([standing(ladder, 'b').next.key, standing(ladder, 'c').top, standing(ladder, '없어진 등급').at], ['c', true, 0])
  assert.deepEqual([dearer({ cost: 1 }, { cost: 5.2 }), dearer({ cost: 2 }, { cost: 3 }), dearer({ cost: 1 }, { cost: 1 }), dearer({ cost: 1 }, { cost: null })], [{ n: 5 }, { n: 1.5 }, { same: true }, { more: true }])
})
const user = (id, conv) => ({ id, role: 'user', kind: 'text', content: { conv } })
const ans = (id, conv, raise) => ({ id, role: 'agent', kind: 'text', content: { conv, raise } })
const R = (said, more = {}) => ({ rung: 'a', by: 'me', said, out: [], ...more })
test('단추는 대화마다 마지막 답, 내가 시킨 일, 아무것도 돌지 않을 때만 (RM-15)', () => {
  const ms = [user('u1', 'A'), ans('a1', 'A', R('u1')), user('u2', 'B'), ans('b1', 'B', R('u2')), ans('a2', 'A', R('u1', { of: 'a1' }))]
  assert.deepEqual([...raisable(ms, 'me')], ['a2', 'b1'])
  assert.deepEqual([...raisable(ms, 'someone')], [])
  assert.deepEqual([...raisable(ms, 'me', [{ conversationId: 'A' }])], ['b1'])
  assert.deepEqual([...raisable(ms, 'me', [{ msgId: 'u2' }])], ['a2'])
  assert.deepEqual([...raisable([...ms, user('u3', 'A')], 'me')], ['b1'])
  // 어느 대화로 갈지 아직 찾는 중인 새 메시지: 모두 감춘다. 에이전트 없이 처리돼 끝내 대화가 없는 메시지는 감추지 않는다 (RM-30)
  assert.deepEqual([...raisable([...ms, user('u4')], 'me', [{ msgId: 'u4' }])], [])
  assert.deepEqual([...raisable([...ms, user('u4')], 'me', [{ msgId: 'u4', conversationId: 'A' }])], ['b1'])
  assert.deepEqual([...raisable([...ms, user('u4')], 'me')], ['a2', 'b1'])
  // 올리기를 켜기 전의 답
  assert.deepEqual([...raisable([user('u1', 'A'), ans('a1', 'A')], 'me')], [])
  assert.deepEqual([...raisedOver(ms)], [['a1', 'a2']])
  assert.equal(cardPlace(ms, 'u1'), 'a2')
  assert.equal(cardPlace([user('u9', 'A')], 'u9'), 'u9')
})
test('권하는 답: 못 한 단계 · 확인 못 함 · 오류 (RM-17)', () => {
  assert.equal(troubled({ plan: { steps: [{ state: 'done' }] } }), '')
  assert.equal(troubled({ plan: { steps: [{ state: 'missed' }] } }), 'missed')
  assert.equal(troubled({ plan: { unchecked: true, steps: [{ state: 'active' }] } }), 'unchecked')
  assert.equal(troubled({ raise: { trouble: true } }), 'failed')
  assert.equal(troubled({ raiseLost: true }), 'failed')
})
test('turn.raise 사건이 카드의 상태가 된다', () => {
  let all = applyTurnEvent({}, 'turn.raise', { turnId: 't', threadId: 'h', at: 1, state: 'ready', rung: 'a' }, new Map(), 5)
  assert.deepEqual(all.t.raise, { state: 'ready', rung: 'a' })
  all = applyTurnEvent(all, 'turn.raise', { turnId: 't', threadId: 'h', at: 2, state: 'choosing', rung: 'a', id: 'r', to: 'b', tools: [{ tool: 'x', state: 'done' }] }, new Map(), 6)
  assert.equal(all.t.raise.tools.length, 1)
})

// (12-27: the page did not listen for turn.raise, so the button on work under way came only after a reload — F-RM-02)
test('화면은 turnState 가 읽는 turn.* 사건을 모두 듣는다', async () => {
  const { readFile } = await import('node:fs/promises')
  const [state, api] = await Promise.all(['turnState', 'api'].map((f) => readFile(new URL(`../../src/${f}.js`, import.meta.url), 'utf8')))
  const reads = [...new Set([...state.matchAll(/type === '(turn\.\w+)'/g)].map((m) => m[1]))]
  assert.ok(reads.includes('turn.raise'))
  assert.deepEqual(reads.filter((x) => !api.includes(`'${x}',`)), [])
})

test('바깥에 한 일의 도구는 무엇에 한 일인지로 보이고, 모르는 도구는 이름 그대로', () => {
  assert.deepEqual(toolName('calendar_create_event'), { name: '일정', detail: 'calendar create event' })
  assert.deepEqual(toolName('send_mail_as_me', true), { name: 'Mail', detail: 'send mail as me' })
  assert.deepEqual(toolName('crm_add_row'), { name: 'crm add row', detail: '' })
})

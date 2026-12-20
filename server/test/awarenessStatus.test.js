// 상시 상황인식, where the person sees it (src/awarenessStatus.js — change awareness-discoverable): the app's state read through the bridge
// (awarenessSupport), the short words for it (from the app's state · reason codes, never from its sentence), and Home's one-time offer.
// A fake bridge stands in for the app.
//   cd server && node --test test/awarenessStatus.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as AS from '../../src/awarenessStatus.js'

const bridge = (support) => ({ pendingClues: () => '[]', awarenessSupport: () => (typeof support === 'string' ? support : JSON.stringify(support)) })
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) } }

test('readAwareness: 앱의 답을 읽고, 앱 밖 · 엉뚱한 답이면 꺼짐', () => {
  assert.deepEqual(AS.readAwareness(null), { app: false, supported: false, on: false, state: 'off', reason: '', detail: '', pending: 0 })
  assert.equal(AS.readAwareness({ raiseAlarm() {} }).app, false, 'an app without 상시 상황인식')
  const on = AS.readAwareness(bridge({ awareness: true, supported: true, on: true, state: 'deferred', reason: 'models', detail: '모델 내려받는 중 · whisper-small-q5_1 6%', pending: 2 }))
  assert.deepEqual(on, { app: true, supported: true, on: true, state: 'deferred', reason: 'models', detail: '모델 내려받는 중 · whisper-small-q5_1 6%', pending: 2 })
  const off = AS.readAwareness(bridge({ awareness: true, supported: true, on: false, state: 'off' }))
  assert.equal(off.on, false)
  assert.equal(off.state, 'off')
  const bad = AS.readAwareness(bridge('not json'))
  assert.equal(bad.app, true)
  assert.equal(bad.on, false)
  assert.equal(AS.readAwareness(bridge({ on: true, state: 'listening', detail: 'x'.repeat(400) })).detail.length, 160)
})

test('stateOf: 앱의 상태 · 까닭 코드로만 짧은 말', () => {
  assert.deepEqual(AS.stateOf({ on: false }), { tone: 'off', label: '꺼짐' })
  assert.deepEqual(AS.stateOf({ on: true, state: 'listening' }), { tone: 'live', label: '듣는 중' })
  assert.deepEqual(AS.stateOf({ on: true, state: 'deferred', reason: 'models' }), { tone: 'wait', label: '모델 받는 중' })
  assert.equal(AS.stateOf({ on: true, state: 'deferred', reason: 'charge' }).label, '받아쓰기를 미루는 중')
  assert.equal(AS.stateOf({ on: true, state: 'paused', reason: 'call' }).label, '통화 중이라 쉬는 중')
  assert.equal(AS.stateOf({ on: true, state: 'paused', reason: 'something new' }).label, '쉬는 중')
  assert.equal(AS.stateOf({ on: true, state: 'error', reason: 'vad' }).tone, 'error')
  assert.equal(AS.stateOf({ on: true, state: 'starting' }).label, '시작하는 중')
  // the app's sentence does not change the words (it is shown as it is, beside them)
  assert.equal(AS.stateOf({ on: true, state: 'paused', reason: 'call', detail: '듣는 중' }).label, '통화 중이라 쉬는 중')
})

test('offerHere · answerOffer: 앱 · 되는 휴대폰 · 꺼짐 · 이 사람이 답하지 않았을 때만, 답하면 다시 묻지 않음', () => {
  const store = memStore()
  const a = { app: true, supported: true, on: false }
  assert.equal(AS.offerHere(a, 'u-1', store), true)
  assert.equal(AS.offerHere({ ...a, app: false }, 'u-1', store), false, 'outside the app')
  assert.equal(AS.offerHere({ ...a, supported: false }, 'u-1', store), false, 'a phone the models do not run on')
  assert.equal(AS.offerHere({ ...a, on: true }, 'u-1', store), false, 'already on')
  assert.equal(AS.offerHere(a, null, store), false, 'nobody signed in')
  AS.answerOffer('u-1', 'no', store, 5)
  assert.equal(AS.offerHere(a, 'u-1', store), false)
  assert.equal(AS.offerHere(a, 'u-2', store), true, 'another person on the same phone is asked once too')
  AS.answerOffer('u-2', 'open', store, 6)
  assert.equal(AS.offerHere(a, 'u-2', store), false)
})

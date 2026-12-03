// 화면의 실시간 연결(src/api.js events): 배포 재시작으로 연결이 끊긴 뒤 다시 연 연결을, 앞 연결의 「인사가 없으면 긴 폴링으로」
// 5초 타이머가 닫지 않는다(2026-12-03 M-1203-08 — 다시 시작 뒤 화면이 긴 폴링에 머물던 것). 연결 · 타이머 · fetch 는 손으로 돌린다.
//   cd server && node --test --experimental-test-module-mocks test/eventStream.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

mock.module('../../src/sendQueue.js', { namedExports: { forgetAllUnsent: () => {} } })
mock.module('../../src/base.js', { namedExports: { BASE: '' } })
mock.module('../../src/shareTarget.js', { namedExports: { forgetPlaces: () => {} } })
mock.module('../../src/sessionStore.js', { namedExports: { sessionStore: { get: () => null, set: () => {}, clear: () => {} }, spendMoved: () => {} } })

// hand-driven clock: setTimeout callbacks run only when the test advances time
let now = 0
const timers = []
globalThis.setTimeout = (fn, ms) => { const t = { at: now + ms, fn, live: true }; timers.push(t); return t }
globalThis.clearTimeout = (t) => { if (t) t.live = false }
async function advance(ms) {
  const end = now + ms
  for (;;) {
    const due = timers.filter((t) => t.live && t.at <= end).sort((a, b) => a.at - b.at)[0]
    if (!due) break
    now = due.at; due.live = false
    await due.fn()
    await new Promise((r) => setImmediate(r))
  }
  now = end
}

// fake EventSource: the test says when it greets (hello) or errors
const opened = []
class FakeES {
  constructor(url) { this.url = url; this.closed = false; this.listeners = {}; opened.push(this) }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn) }
  hello() { for (const fn of this.listeners.hello || []) fn({}) }
  error() { this.onerror?.() }
  close() { this.closed = true }
}
globalThis.EventSource = FakeES
globalThis.window = { dispatchEvent: () => {}, localStorage: null, sessionStorage: null }
globalThis.document = { documentElement: { lang: 'ko' }, cookie: '' }
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o?.detail } }
let polls = 0
globalThis.fetch = async (url) => {
  if (String(url).includes('/api/events/poll')) { polls++; await new Promise(() => {}) } // a long poll that never answers
  return { ok: false, status: 500, json: async () => ({}) }
}

const { events } = await import('../../src/api.js')

test('U-ES-01 다시 시작으로 끊긴 연결 뒤에 연 새 연결은 앞 연결의 5초 타이머가 닫지 않고, 긴 폴링으로 가지 않는다', async () => {
  const seen = []
  const stop = events((t) => seen.push(t))
  assert.equal(opened.length, 1)
  const first = opened[0]
  first.hello()
  // the server restarts: the stream errors before anything else
  await advance(1000)
  first.error()
  assert.equal(first.closed, true)
  // 3 s later a new connection opens — the new server greets it
  await advance(3000)
  assert.equal(opened.length, 2, '다시 연다')
  const second = opened[1]
  second.hello()
  // long past the first connection's 5 s mark: the new one stays open, no long polling
  await advance(10000)
  assert.equal(second.closed, false, '새 연결은 그대로')
  assert.equal(polls, 0, '긴 폴링으로 가지 않는다')
  assert.ok(seen.includes('reconnect'), '다시 연결됨을 알린다(놓친 것을 다시 읽게)')
  stop()
})

test('U-ES-02 인사가 끝내 오지 않는 연결(앞에서 붙잡는 프록시)은 5초 뒤 긴 폴링으로 — 그대로', async () => {
  opened.length = 0; polls = 0
  const stop = events(() => {})
  const es = opened[0]
  await advance(5000)
  assert.equal(es.closed, true)
  assert.equal(polls, 1, '긴 폴링 시작')
  stop()
})

test('U-ES-03 인사 전에 끊긴 연결도 자기 타이머를 지우고, 다시 연 연결이 인사하지 않으면 그 연결의 타이머만 긴 폴링으로 보낸다', async () => {
  opened.length = 0; polls = 0
  const stop = events(() => {})
  const a = opened[0]
  await advance(2000)
  a.error()          // errors before hello (server going down)
  await advance(3000) // reopens at +3 s
  const b = opened[1]
  assert.ok(b && !b.closed)
  await advance(1500) // a's old 5 s mark passes: b must stay
  assert.equal(b.closed, false, '앞 연결의 타이머는 새 연결을 닫지 않는다')
  assert.equal(polls, 0)
  await advance(4000) // b's own 5 s with no hello: now long polling
  assert.equal(b.closed, true)
  assert.equal(polls, 1)
  stop()
})

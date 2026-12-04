// 화면의 실시간 연결(src/api.js events): 배포 재시작으로 연결이 끊긴 뒤 다시 연 연결을, 앞 연결의 「인사가 없으면 긴 폴링으로」
// 5초 타이머가 닫지 않는다(2026-12-03 M-1203-08 — 다시 시작 뒤 화면이 긴 폴링에 머물던 것). 연결 · 타이머 · fetch 는 손으로 돌린다.
//   cd server && node --test --experimental-test-module-mocks test/eventStream.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

mock.module('../../src/sendQueue.js', { namedExports: { forgetAllUnsent: () => {} } })
mock.module('../../src/base.js', { namedExports: { BASE: '' } })
mock.module('../../src/shareTarget.js', { namedExports: { forgetPlaces: () => {} } })
// a signed-in session with a refresh token, so reconnects go through refreshToken() for real
let session = JSON.stringify({ session: { access_token: 'a.b.c', refresh_token: 'r1' } })
mock.module('../../src/sessionStore.js', { namedExports: { sessionStore: { read: () => session, write: (v) => { session = v }, clear: () => { session = null } }, spendMoved: () => {} } })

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
let polls = 0, refreshes = 0, refreshAnswer = () => ({ ok: false, status: 500, json: async () => ({}) })
let pollAnswer = null // null: a long poll that never answers; else a function giving the response
globalThis.fetch = async (url) => {
  if (String(url).includes('/api/events/poll')) { polls++; if (!pollAnswer) await new Promise(() => {}); return pollAnswer() }
  if (String(url).includes('/api/auth/refresh')) { refreshes++; return refreshAnswer() }
  return { ok: false, status: 500, json: async () => ({}) }
}
const live = () => opened.filter((e) => !e.closed).length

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

// 독립 검토 12-03 반영: 실제 배포 순서 · 다시 여는 동안 멈춤 · 여러 번 끊김 · 늘 끊는 프록시 · 실패한 토큰 갱신
test('U-ES-04 실제 배포 순서 — 인사 뒤 끊김, 아직 내려간 서버에 다시 연 연결도 인사 전에 끊기고, 그다음 연결이 인사하면 그 연결만 살아 있고 「다시 연결됨」은 한 번', async () => {
  opened.length = 0; polls = 0
  const seen = []
  const stop = events((t) => seen.push(t))
  opened[0].hello()
  await advance(1000); opened[0].error()
  await advance(3000)
  await advance(500); opened[1].error()
  await advance(3000)
  await advance(500); opened[2].hello()
  await advance(20000)
  assert.equal(opened[2].closed, false)
  assert.equal(polls, 0)
  assert.equal(seen.filter((t) => t === 'reconnect').length, 1)
  assert.equal(live(), 1)
  stop()
})

test('U-ES-05 다시 열기를 기다리는 동안 멈추면(stop) 다시 열지 않는다', async () => {
  opened.length = 0; polls = 0
  const stop = events(() => {})
  opened[0].hello(); await advance(100); opened[0].error()
  stop()
  await advance(10000)
  assert.equal(opened.length, 1); assert.equal(live(), 0); assert.equal(polls, 0)
})

test('U-ES-06 한 번 잘 되던 연결이 여러 번 끊겨도(배포 재시작) 실시간 연결을 다시 열고, 인사하면 그 하나만 살아 있다', async () => {
  opened.length = 0; polls = 0
  const stop = events(() => {})
  opened[0].hello()
  // (backs off 3 s → 15 s after a hello: wait long enough for each reopen)
  try {
    for (let i = 0; i < 6; i++) { await advance(200); opened.at(-1).error(); await advance(16000) }
    assert.ok(opened.length >= 7, `다시 열기를 이어 간다(${opened.length})`)
    assert.equal(polls, 0)
    opened.at(-1).hello()
    await advance(30000)
    assert.equal(live(), 1); assert.equal(polls, 0)
  } finally { stop() }
})

test('U-ES-07 한 번도 인사한 적 없이 인사 전에 세 번 끊기면(연결을 끊는 프록시 · 백신) 긴 폴링으로 — 실시간 연결을 끝없이 다시 열지 않는다', async () => {
  opened.length = 0; polls = 0
  const stop = events(() => {})
  for (let i = 0; i < 3; i++) { await advance(200); opened.at(-1).error(); await advance(3000) }
  assert.equal(polls, 1, '긴 폴링 시작')
  assert.equal(opened.length, 3, '더 열지 않는다')
  assert.equal(live(), 0)
  stop()
})

test('U-ES-08 다시 열기 전 토큰 갱신이 JSON 이 아닌 답(429 페이지)으로 실패해도 연결을 다시 연다', async () => {
  opened.length = 0; polls = 0; refreshes = 0
  refreshAnswer = () => ({ ok: false, status: 429, json: async () => { throw new SyntaxError('Unexpected token <') } })
  const stop = events(() => {})
  opened[0].hello(); await advance(500); opened[0].error()
  await advance(3000)
  assert.ok(refreshes >= 1, '토큰 갱신을 시도했다')
  assert.equal(opened.length, 2, '그래도 다시 열었다')
  refreshAnswer = () => ({ ok: false, status: 500, json: async () => ({}) })
  stop()
})

test('U-ES-09 한 번 되던 연결은 서버가 3분 넘게 내려가 있어도(Recreate · 이미지 받기 · 준비 확인) 긴 폴링으로 가지 않고, 서버가 돌아오면 실시간 연결로 다시 붙는다', async () => {
  opened.length = 0; polls = 0
  const seen = []
  const stop = events((t) => seen.push(t))
  opened[0].hello()
  await advance(1000); opened[0].error()
  // 3 minutes of a server that is down: every reopen errors at once
  for (let t = 0; t < 180000;) { await advance(1000); t += 1000; const last = opened.at(-1); if (!last.closed) last.error() }
  assert.equal(polls, 0, '긴 폴링으로 가지 않는다')
  // the server is back: the next reopen finds it
  let back = null
  for (let i = 0; i < 40 && !back; i++) { await advance(500); const last = opened.at(-1); if (!last.closed) back = last }
  try {
    assert.ok(back, '다시 연 연결이 있다')
    back.hello()
    await advance(30000)
    assert.equal(live(), 1); assert.equal(polls, 0)
    assert.equal(seen.filter((x) => x === 'reconnect').length, 1)
  } finally { stop() }
})

test('U-ES-10 한 번 되던 연결이 다시 열 때 인사 없이 걸려 있으면(새 서버가 아직 준비 전) 5초 뒤 긴 폴링이 아니라 다시 연다', async () => {
  opened.length = 0; polls = 0
  const stop = events(() => {})
  opened[0].hello()
  await advance(500); opened[0].error()
  await advance(3000)          // reopen — it hangs: no error, no hello
  const hung = opened.at(-1)
  await advance(5000)          // its 5 s no-hello timer
  assert.equal(hung.closed, true)
  assert.equal(polls, 0, '긴 폴링으로 가지 않는다')
  try {
    let next = null
    for (let i = 0; i < 40 && !next; i++) { await advance(500); const last = opened.at(-1); if (last !== hung && !last.closed) next = last }
    assert.ok(next, '다시 열었다')
    next.hello()
    await advance(10000)
    assert.equal(live(), 1); assert.equal(polls, 0)
  } finally { stop() }
})

test('U-ES-11 긴 폴링이 401 을 받고 토큰 갱신도 실패하면 잠시 기다렸다 다시 묻는다(쉬지 않고 묻지 않음)', async () => {
  opened.length = 0; polls = 0
  pollAnswer = () => ({ ok: false, status: 401, json: async () => ({}) })
  const stop = events(() => {})
  for (let i = 0; i < 3; i++) { await advance(200); opened.at(-1).error(); await advance(3000) } // never worked → long polling
  try {
    const at = polls
    for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)) // no time passes: must not keep asking
    assert.ok(polls - at <= 1, `시간이 흐르지 않으면 다시 묻지 않는다(${polls - at})`)
    await advance(10000)
    assert.ok(polls - at <= 5, `10초에 몇 번만(${polls - at})`)
  } finally { stop(); pollAnswer = null }
})

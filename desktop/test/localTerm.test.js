'use strict'
// The run card's terminal and conversation on the person's own computer (change local-agent-run-view — the 2026-12-14 recording,
// spec openspec/specs/local-agents):
//   · Claude Code 2.1.341's paste marks (`<pasted_content id="df70">…</pasted_content id="df70">`, a paste after typed words) are taken
//     off where the conversation's items are made (transcript.js unpaste) — the 「대화」 bubble read 「다시해봐 </pasted_content id="df70">」;
//     2.1.332's shape as before; a tag a person typed stays
//   · the app's window gets a run's PTY straight from the runner (localTerm.js): the screen so far, every chunk as the PTY writes it, the
//     owner's keys into the PTY — only for the chosen server's page, only the runs this runner holds, only while the CLI is on; a page
//     that goes lets go of its views; the runner stopping tells them
//   · a real CLI in a PTY (fake-tui.js): a key typed through the window's path echoes back without the server, and the relay to the server
//     sends a keystroke's echo at once (no 40 ms hold) — the time each takes is measured and printed
// Run: cd desktop && node --test test/localTerm.test.js
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { EventEmitter } = require('node:events')
const TX = require('../src/runner/transcript')
const { sameStart } = require('../src/runner/session')
const { createLocalTerm, requestGrant, REPLAY_MAX } = require('../src/localTerm')
const { Runner } = require('../src/runner/runner')
const P = require('../src/runner/pty')
const { fakeBin, systemPath } = require('./helpers/fakeBin')

// ---------- the paste marks ----------
test('LAV-PASTE: Claude Code 2.1.341 이 닫는 꼬리표에도 id 를 붙여 기록해도 「대화」 항목에는 사람의 말만 남는다', () => {
  const rec = (content) => TX.fromClaude({ type: 'user', uuid: 'u1', timestamp: '2026-12-14T11:00:00Z', message: { role: 'user', content } })
  // the whole message pasted (the runner pastes the hand-over): 2.1.341 — the 2026-12-14 recording
  const handOver = '[이 대화의 앞부분 — 최근 2개]\n…\n\n[장진영 님의 메시지]\n다시해봐'
  assert.equal(rec(`<pasted_content id="df70">\n${handOver}\n</pasted_content id="df70">`)[0].text, handOver)
  // 2.1.332 (closing tag without the id) — as before
  assert.equal(rec(`<pasted_content id="16b5">\n${handOver}\n</pasted_content>`)[0].text, handOver)
  // a paste after typed words in the same message (2.1.341 keeps the typed words first): the CLI's pair goes, the words stay in order
  assert.equal(rec('이 표를 정리해 줘\n<pasted_content id="0a1b">\n이름 | 금액\n김 | 3,000\n</pasted_content id="0a1b">')[0].text, '이 표를 정리해 줘\n이름 | 금액\n김 | 3,000')
  // content blocks, and a queued message, the same
  assert.equal(rec([{ type: 'text', text: '<pasted_content id="beef">다시해봐</pasted_content id="beef">' }])[0].text, '다시해봐')
  const q = TX.fromClaude({ type: 'attachment', uuid: 'q1', timestamp: '2026-12-14T11:00:01Z', attachment: { type: 'queued_command', prompt: '<pasted_content id="c0de">\n더 짧게\n</pasted_content id="c0de">' } })
  assert.equal(q[0].text, '더 짧게')
  // what a person typed stays as they typed it — a tag of another shape in the middle of their words
  const typed = '설명: <pasted_content id="x"> 라는 표시가 보여요 </pasted_content> 이건 뭐죠?'
  assert.equal(rec(typed)[0].text, typed)
  assert.equal(TX.unpaste('a <pasted_content id="ab12">b'), 'a <pasted_content id="ab12">b', 'a lone tag of the CLI\'s shape, unpaired, stays')
  // the run's first message is still found by its words (session.js sameStart — the same rule)
  assert.ok(sameStart(`<pasted_content id="df70">\n${handOver}\n</pasted_content id="df70">`, handOver))
})

// ---------- the window's own path to the PTY (fakes) ----------
function fakeIpc() {
  const handlers = {}, listeners = {}
  return { handlers, listeners, handle: (ch, fn) => { handlers[ch] = fn }, on: (ch, fn) => { listeners[ch] = fn } }
}
function fakePage() {
  const wc = new EventEmitter()
  wc.got = []
  wc.send = (ch, m) => wc.got.push([ch, m])
  wc.isDestroyed = () => false
  return wc
}
function fakeSession({ buf = '', exited = false } = {}) {
  const S = new EventEmitter()
  Object.assign(S, { buf, cols: 120, rows: 40, exited, agent: 'claude-code' })
  return S
}
function fakeRunner(views) {
  const typed = []
  return { typed, localView: (jobId) => (views[jobId] && !views[jobId].exited ? { S: views[jobId], x: { ref: jobId } } : null), typeInto: (x, d) => { typed.push([x.ref, d]); return true } }
}

test('LAV-LOCAL-1: 이 앱의 창은 자기 PC 에서 도는 실행의 PTY 를 서버를 거치지 않고 받는다 — 지금까지의 화면, 이어지는 바이트, 주인의 키', async () => {
  const ipc = fakeIpc()
  const S = fakeSession({ buf: 'x'.repeat(REPLAY_MAX + 10) + '다시 해 보지 못했어요' })
  const r = fakeRunner({ 'job-1': S })
  const page = fakePage()
  const other = fakePage()
  const ticks = []
  const LT = createLocalTerm({ ipc, authorize: () => require("node:crypto").randomUUID(), runner: () => r, allowed: (e) => e.sender === page || e.sender === other, schedule: (fn) => ticks.push(fn) })
  // a run this runner does not hold (another computer's), or a page that is not the server's: nothing
  assert.equal(await ipc.handlers['pgl:term:attach']({ sender: page }, 'job-x'), null)
  assert.equal(await ipc.handlers['pgl:term:attach']({ sender: fakePage() }, 'job-1'), null)
  const a = await ipc.handlers['pgl:term:attach']({ sender: page }, 'job-1')
  assert.ok(a.token)
  assert.equal(a.replay.length, REPLAY_MAX)
  assert.ok(a.replay.endsWith('다시 해 보지 못했어요'))
  assert.deepEqual([a.cols, a.rows, a.exited], [120, 40, false])
  // what the PTY writes in one go reaches the page as one message, on the next turn of the loop
  S.emit('data', 'ab'); S.emit('data', 'c')
  assert.equal(page.got.length, 0)
  ticks.splice(0).forEach((f) => f())
  assert.deepEqual(page.got, [['pgl:term:event', { token: a.token, type: 'data', data: 'abc' }]])
  // the owner's keys go into the PTY — from the page that attached only
  ipc.listeners['pgl:term:input']({ sender: page }, a.token, '네')
  ipc.listeners['pgl:term:input']({ sender: other }, a.token, '남의 키')
  ipc.listeners['pgl:term:input']({ sender: page }, 'no-such', 'x')
  assert.deepEqual(r.typed, [['job-1', '네']])
  // the CLI ends: what is left goes, then the end; the view is let go
  S.emit('data', '끝')
  S.emit('exit', { code: 0 })
  assert.deepEqual(page.got.slice(1), [['pgl:term:event', { token: a.token, type: 'data', data: '끝' }], ['pgl:term:event', { token: a.token, type: 'exit', code: 0 }]])
  assert.equal(LT.size(), 0)
  assert.equal(S.listenerCount('data'), 0)
  ipc.listeners['pgl:term:input']({ sender: page }, a.token, 'x')
  assert.equal(r.typed.length, 1)
})

test('LAV-LOCAL-2: 창이 다시 읽히거나 닫히면 그 창의 보기는 놓이고, 런너가 멈추면 「gone」 을 받는다 · 다른 창은 남의 보기를 놓지 못한다', async () => {
  const ipc = fakeIpc()
  const S1 = fakeSession(), S2 = fakeSession()
  const r = fakeRunner({ a: S1, b: S2 })
  const page = fakePage(), other = fakePage()
  const LT = createLocalTerm({ ipc, authorize: () => require("node:crypto").randomUUID(), runner: () => r, allowed: () => true, schedule: (fn) => fn() })
  const v1 = await ipc.handlers['pgl:term:attach']({ sender: page }, 'a')
  const v2 = await ipc.handlers['pgl:term:attach']({ sender: other }, 'b')
  assert.equal(LT.size(), 2)
  ipc.listeners['pgl:term:detach']({ sender: other }, v1.token)
  assert.equal(LT.size(), 2, 'not its view')
  page.emit('did-navigate')
  assert.equal(LT.size(), 1)
  assert.equal(S1.listenerCount('data'), 0)
  // an ended CLI is not attached
  assert.equal(await ipc.handlers['pgl:term:attach']({ sender: page }, 'c'), null)
  LT.stopAll()
  assert.equal(LT.size(), 0)
  assert.deepEqual(other.got.at(-1), ['pgl:term:event', { token: v2.token, type: 'gone' }])
})

// ---------- a real CLI in a PTY ----------
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-lav-'))
test.after(() => { try { fs.rmSync(ROOT, { recursive: true, force: true }) } catch { /* left */ } })
const waitFor = async (fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 5)) } }
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }

test('LAV-LOCAL-3: 실제 PTY 의 CLI — 창의 길로 친 키는 서버 없이 되돌아오고, 서버로 가는 바이트도 키의 메아리는 곧바로 보낸다', { skip: !P.load() && P.why() }, async () => {
  const BIN = fakeBin(path.join(ROOT, 'bin'))
  const env = { CLAUDE_CONFIG_DIR: path.join(ROOT, 'claude'), CODEX_HOME: path.join(ROOT, 'codex') }
  fs.mkdirSync(env.CLAUDE_CONFIG_DIR, { recursive: true })
  process.env.FAKE_CLI_LOG = path.join(ROOT, 'fake.log')
  const sent = []
  const r = new Runner({ dataDir: path.join(ROOT, 'data'), server: 'http://127.0.0.1:9', searchPath: [BIN, ...systemPath()].join(path.delimiter), sessionEnv: env,
    caps: { 'claude-code': { installed: true, runnable: true, version: '9.9.9' } } })
  r.setLink({ send: (m) => { sent.push({ at: performance.now(), m }); return true } })
  r.welcome({ user: { id: 'u-1', name: '장진영' } })
  // (inside the runner's own folder: it marks it trusted in the CLI's config — never a folder outside it)
  const cwd = path.join(ROOT, 'data', 'work')
  fs.mkdirSync(cwd, { recursive: true })
  const S = r.openSession({ kind: 'chat', ref: 'job-lav', agent: 'claude-code', cwd, prompt: 'SAY :: 다시 해 보지 못했어요. 이 대화에는 브라우저를 조작할 도구가 연결되어 있지 않아요.', stateDir: path.join(ROOT, 'data', 'sessions', 'lav') })
  try { await waitFor(() => S.buf.includes('다시 해 보지 못했어요')) } catch (e) { S.kill(); throw new Error(`${e.message}: ${S.buf.slice(-400)}`) }
  // the window attaches: the screen so far, then the PTY's own bytes
  const ipc = fakeIpc()
  const page = fakePage()
  const LT = createLocalTerm({ ipc, authorize: () => require("node:crypto").randomUUID(), runner: () => r, allowed: () => true })
  const v = await ipc.handlers['pgl:term:attach']({ sender: page }, 'job-lav')
  assert.ok(v?.token)
  assert.ok(v.replay.includes('다시 해 보지 못했어요'))
  // keys: each one through the window's path, and when its echo came back there · when the runner sent it to the server
  const local = [], relay = []
  for (let i = 0; i < 15; i++) {
    // (a character nothing else on this screen has: ① ② … — the echo is that key's, never an earlier chunk's letter)
    const key = String.fromCodePoint(0x2460 + i)
    const seenAt = page.got.length, sentAt = sent.length
    const t0 = performance.now()
    ipc.listeners['pgl:term:input']({ sender: page }, v.token, key)
    await waitFor(() => page.got.slice(seenAt).some(([, m]) => m.type === 'data' && m.data.includes(key)), 5000)
    local.push(performance.now() - t0)
    const out = await waitFor(() => sent.slice(sentAt).find((x) => x.m.type === 'pty' && x.m.data.includes(key)), 5000)
    relay.push(out.at - t0)
    await new Promise((res) => setTimeout(res, 60))
  }
  console.log(`[LAV-LOCAL-3] key → echo: the window's path median ${median(local).toFixed(1)} ms (max ${Math.max(...local).toFixed(1)}) · to the server's link median ${median(relay).toFixed(1)} ms (max ${Math.max(...relay).toFixed(1)})`)
  // the echo was typed by the person, so the run waiting after its turn hears them (typeInto)
  const log = fs.readFileSync(process.env.FAKE_CLI_LOG, 'utf8')
  assert.match(log, /"typed":"①"/)
  // a keystroke's echo is not held 40 ms on its way to the server any more (a quiet moment before it: sent at once)
  assert.ok(median(relay) < 30, `relay ${median(relay)}`)
  assert.ok(median(local) < 30, `local ${median(local)}`)
  S.kill()
  await waitFor(() => page.got.some(([, m]) => m.type === 'exit'))
  assert.equal(LT.size(), 0)
})

test('LAV-AUTH-1: server grant binds the current login, device, job and PTY', async () => {
  const jobId = require('node:crypto').randomUUID()
  const req = { server: 'https://example.test/lite/', jobId, userId: 'a', session: 'test-session', pair: { deviceId: 'pc', userId: 'a' }, sid: 's' }
  const reply = { jobId, userId: 'a', deviceId: 'pc', sid: 's', token: 'view' }
  const fetch = async (url, opts) => {
    assert.equal(url, 'https://example.test/lite/api/local-agents/jobs/' + jobId + '/term/local')
    assert.equal(opts.headers.Authorization, 'Bearer test-session')
    assert.equal(opts.redirect, 'error')
    assert.deepEqual(JSON.parse(opts.body), { deviceId: 'pc', sid: 's' })
    return { ok: true, json: async () => reply }
  }
  assert.equal(await requestGrant({ ...req, fetch }), 'view')
  for (const field of ['jobId', 'userId', 'deviceId', 'sid']) {
    const value = reply[field]
    reply[field] = 'other'
    assert.equal(await requestGrant({ ...req, fetch }), null)
    reply[field] = value
  }
  assert.equal(await requestGrant({ ...req, session: null }), null)
  assert.equal(await requestGrant({ ...req, userId: 'other' }), null)
  assert.equal(await requestGrant({ ...req, fetch: async () => ({ ok: false }) }), null)
})

test('LAV-AUTH-2: login change invalidates open and pending views even if the runner stays', async () => {
  const ipc = fakeIpc(), page = fakePage(), S = fakeSession({ buf: 'private' })
  const r = fakeRunner({ a: S })
  let grant = 'first'
  const LT = createLocalTerm({ ipc, runner: () => r, allowed: () => true, authorize: () => grant })
  const attach = () => ipc.handlers['pgl:term:attach']({ sender: page }, 'a')
  const view = await attach()
  assert.equal(view.replay, 'private')
  let release
  grant = new Promise((resolve) => { release = resolve })
  const pending = attach()
  LT.stopAll()
  release('second')
  assert.equal(await pending, null)
  assert.equal(LT.size(), 0)
  ipc.listeners['pgl:term:input']({ sender: page }, view.token, 'x')
  assert.deepEqual(r.typed, [])
  assert.equal(S.listenerCount('data'), 0)
  grant = null
  assert.equal(await attach(), null)
})

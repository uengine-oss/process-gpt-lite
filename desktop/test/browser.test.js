'use strict'
// The browser on this PC as the server drives it (src/browser/protocol.js — desktop 0.2.3): only named operations, only for the person
// this desktop is signed in as, long messages in pieces both ways, and nothing of an operation's arguments in a log (a vault value for one
// fill is among them). The browser itself (src/browser/host.js) needs Electron: server/test/browserDriver.test.js runs it.
const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const { BrowserService, Parts, sendBig, PART, WHOLE, MAX_PARTS, OPEN, OPS } = require('../src/browser/protocol')
const { webAddress, privateHost, createBrowserHost, requestVerdict, APP_REFUSED, AGENT_HEADER, NOTICE_MS, MAX_WORDS, POPUPS, PRINT_NOTE } = require('../src/browser/host')
const { answersGate } = require('../src/policy')
const settings = require('../src/settings')
const P = require('../src/browser/pageScripts')

function service({ user = { id: 'u-1' } } = {}) {
  const out = []
  const logs = []
  const calls = []
  let opened = false
  const driver = {
    opened: () => opened,
    at: () => ({ url: 'https://shop.example/', title: '가게', vp: { width: 1280, height: 800 }, tab: 1 }),
    open: async (a) => { calls.push(['open', a]); opened = true; return { shown: false } },
    look: async () => ({ title: '가게', url: 'https://shop.example/', text: 'x'.repeat(PART * 2), els: [] }),
    fillSecret: async (a) => { calls.push(['fillSecret', a]); return true },
    click: async () => { throw new Error('this element is no longer on the page') },
  }
  const svc = new BrowserService({ driver, send: (m) => { out.push(m); return true }, user: () => user, log: (...a) => logs.push(a.join(' ')) })
  return { svc, out, logs, calls, driver }
}
const replyOf = (out, id) => {
  const parts = new Parts()
  let whole = null
  for (const m of out) whole = m.type === 'browser-part' ? parts.take(m) || whole : m.id === id ? m : whole
  return whole
}

test('열기는 이 데스크톱에 로그인한 사람의 것만 — 다른 사람 · 열기 전의 동작 · 모르는 동작은 거절', async () => {
  const { svc, out, calls } = service()
  await svc.handle({ type: 'browser', id: 'a', op: 'look', args: {} })
  assert.match(replyOf(out, 'a').error, /not open/)
  await svc.handle({ type: 'browser', id: 'b', op: 'open', args: { user: 'someone-else' } })
  assert.equal(replyOf(out, 'b').ok, false)
  assert.equal(replyOf(out, 'b').code, 'person')
  await svc.handle({ type: 'browser', id: 'c', op: 'open', args: { user: 'u-1' } })
  assert.equal(replyOf(out, 'c').ok, true)
  assert.deepEqual(calls.map((c) => c[0]), ['open'])
  await svc.handle({ type: 'browser', id: 'd', op: 'runScript', args: { code: 'process.exit()' } })
  assert.match(replyOf(out, 'd').error, /unknown operation/)
  await svc.handle({ type: 'browser', id: 'e', op: 'constructor', args: {} })
  assert.match(replyOf(out, 'e').error, /unknown operation/)
  assert.ok(!OPS.has('evaluate') && !OPS.has('exec'), '코드를 돌리는 동작은 없다')
})

test('서버가 로그인 전(환영 전)에 열라고 해도 열지 않는다', async () => {
  const { svc, out } = service({ user: null })
  await svc.handle({ type: 'browser', id: 'x', op: 'open', args: { user: 'u-1' } })
  assert.equal(replyOf(out, 'x').ok, false)
})

test('답에는 지금 페이지가 어디인지가 따르고, 실패는 이유로 · 긴 답은 조각으로', async () => {
  const { svc, out } = service()
  await svc.handle({ type: 'browser', id: 'o', op: 'open', args: { user: 'u-1' } })
  await svc.handle({ type: 'browser', id: 'k', op: 'click', args: { i: 3 } })
  const k = replyOf(out, 'k')
  assert.deepEqual([k.ok, k.error, k.at.url], [false, 'this element is no longer on the page', 'https://shop.example/'])
  out.length = 0
  await svc.handle({ type: 'browser', id: 'l', op: 'look', args: {} })
  assert.ok(out.length > 2 && out.every((m) => m.type === 'browser-part' && JSON.stringify(m).length < 1024 * 1024))
  assert.equal(replyOf(out, 'l').value.text.length, PART * 2)
})

test('조각으로 온 일(첨부할 파일)도 하나로 받아 돌린다', async () => {
  const { svc, out, calls } = service()
  await svc.handle({ type: 'browser', id: 'o', op: 'open', args: { user: 'u-1' } })
  const big = crypto.randomBytes(900_000).toString('base64')
  const pieces = []
  sendBig((m) => { pieces.push(m); return true }, { type: 'browser', id: 'f', op: 'fillSecret', args: { i: 1, value: big } })
  assert.ok(pieces.length > 1)
  for (const m of pieces) await svc.handle(m)
  assert.equal(replyOf(out, 'f').ok, true)
  assert.equal(calls.at(-1)[1].value, big)
})

test('보관함 값은 어떤 로그에도 남지 않는다(추적을 켜도)', async () => {
  const keep = process.env.PGL_BROWSER_TRACE
  process.env.PGL_BROWSER_TRACE = '1'
  const printed = []
  const orig = console.log
  console.log = (...a) => printed.push(a.join(' '))
  try {
    const { svc, logs } = service()
    await svc.handle({ type: 'browser', id: 'o', op: 'open', args: { user: 'u-1' } })
    await svc.handle({ type: 'browser', id: 's', op: 'fillSecret', args: { i: 2, value: 'Secret-Value-99!', keys: true } })
    assert.ok(![...printed, ...logs].some((l) => l.includes('Secret-Value-99!')))
    assert.ok(printed.some((l) => /fillSecret/.test(l)), '추적은 동작 이름과 시간만')
  } finally { console.log = orig; if (keep === undefined) delete process.env.PGL_BROWSER_TRACE; else process.env.PGL_BROWSER_TRACE = keep }
})

test('웹 주소만: 이 PC 의 파일 · 앱의 페이지 · 스크립트 주소는 열지 않는다', () => {
  for (const u of ['https://a.example/x', 'http://127.0.0.1:8080/', 'about:blank']) assert.equal(webAddress(u), true, u)
  for (const u of ['file:///etc/hosts', 'javascript:alert(1)', 'chrome://settings', 'devtools://x', 'data:text/html,x', '']) assert.equal(webAddress(u), false, u)
})

test('페이지 스크립트: 비밀 칸의 값은 읽기에도 낱말에도 없다(서버와 같은 스크립트)', () => {
  // the server's own copies are compared in server/test/browserDriver.test.js; here: what they are for
  assert.match(String(P.SNAPSHOT_JS), /secret \? \{ secret: true, filled: !!el\.value \}/)
  assert.match(String(P.PAGE_WORDS_JS), /:not\(\[data-pro-secret\]\)/)
  assert.match(String(P.GUARD_JS), /-webkit-text-security:disc/)
  assert.doesNotMatch(String(P.GUARD_JS), /__proVaultCapture/, 'PC 에서 친 로그인은 보고하지 않는다')
})

// ---- 2026-12-14 change browser-learn-from-pc-view: 사람이 손으로 누른 것(이 PC 에 보인 창) ----
test('손으로 누른 것을 읽는 스크립트는 값 · 친 글자를 읽지 않고, 로그인 화면은 구조로 — 키는 듣지 않는다', () => {
  assert.ok(OPS.has('pressedAt'), '「직접 제어」 누름을 먼저 읽는 동작')
  // (what a press lands on: DESCRIBE_JS without an editor's text — noEditable; the page's own structure says sign-in)
  assert.match(String(P.PRESSED_AT_JS), /noEditable: true/)
  assert.match(String(P.PRESSED_AT_JS), /signIn: SI\(el\)/)
  assert.doesNotMatch(String(P.PRESSED_AT_JS), /\.value\b/, '칸의 값은 읽지 않는다')
  const host = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'browser', 'host.js'), 'utf8')
  // (only the left button going down is looked at — never a key event of the window)
  assert.match(host, /ev\?\.type === 'mouseDown'/)
  assert.doesNotMatch(host, /type === 'keyDown'|type === 'char'|before-input-event/, '창의 키 입력은 듣지 않는다')
})

// ---- 2026-11-25 review ----
const bytes = (m) => Buffer.byteLength(JSON.stringify(m))

test('긴 한국어는 바이트로 잰다: 한글 40만 자(1.2MB)도 조각마다 1MB 아래로 가고 그대로 돌아온다 — 32만 자 ASCII 는 한 번에', async () => {
  const korean = '가'.repeat(400_000)
  const out = []
  sendBig((m) => { out.push(m); return true }, { type: 'browser-reply', id: 'w', ok: true, value: korean })
  assert.ok(out.length >= 2 && out.every((m) => m.type === 'browser-part' && bytes(m) < 1024 * 1024), out.map(bytes).join(','))
  const parts = new Parts()
  let whole = null
  for (const m of out) whole = parts.take(m) || whole
  assert.equal(whole.value, korean)
  const ascii = []
  sendBig((m) => { ascii.push(m); return true }, { type: 'browser-reply', id: 'a', ok: true, value: 'a'.repeat(320_000) })
  assert.equal(ascii.length, 1)
  const k320 = []
  sendBig((m) => { k320.push(m); return true }, { type: 'browser-reply', id: 'k', ok: true, value: '가'.repeat(320_000) })
  assert.ok(k320.length > 1 && WHOLE < 320_000 * 3, '32만 자 한글(960KB)은 조각으로')
  // the service's own replies too: a page's words in Korean
  const { svc, out: sent } = service()
  await svc.handle({ type: 'browser', id: 'o', op: 'open', args: { user: 'u-1' } })
  svc.driver.words = async () => korean
  sent.length = 0
  await svc.handle({ type: 'browser', id: 'wd', op: 'words', args: {} })
  assert.ok(sent.length > 1 && sent.every((m) => bytes(m) < 1024 * 1024))
  assert.equal(replyOf(sent, 'wd').value, korean)
})

test('조각 받기에 끝이 있다: 한 번에 메시지 둘 · 조각 수 · 바이트 — 넘는 것은 버린다', () => {
  const parts = new Parts()
  const piece = (mid, n, of, b = 'AAAA') => ({ type: 'browser-part', mid, n, of, b })
  assert.equal(parts.take(piece('x', 0, MAX_PARTS + 1)), null)
  assert.equal(parts.open.size, 0, '조각 수가 끝을 넘으면 시작도 하지 않는다')
  for (const mid of ['a', 'b', 'c']) parts.take(piece(mid, 0, 2))
  assert.equal(parts.open.size, OPEN)
  assert.equal(parts.take(piece('a', 0, 2)), null, '같은 조각 두 번은 받지 않는다')
  assert.equal(parts.take({ ...piece('a', 1, 2), b: 'A'.repeat(PART * 2) }), null, '조각 하나가 너무 크다')
  parts.clear()
  assert.deepEqual([parts.open.size, parts.size], [0, 0])
})

test('작업이 쥐고 놓는 동작(begin · idle)이 있고, 창이 스스로 닫힌 뒤의 동작은 새 탭에서 — 닫기 · 보이기 · idle 은 탭을 만들지 않는다', async () => {
  assert.ok(OPS.has('begin') && OPS.has('idle'))
  const { svc, out, driver } = service()
  const made = []
  driver.ensureTab = async () => { made.push('tab') }
  driver.begin = async (a) => a
  driver.idle = async () => true
  driver.show = async () => true
  await svc.handle({ type: 'browser', id: 'o', op: 'open', args: { user: 'u-1' } })
  await svc.handle({ type: 'browser', id: 'b', op: 'begin', args: { noPrivate: true } })
  assert.deepEqual(replyOf(out, 'b').value, { noPrivate: true })
  assert.equal(made.length, 1)
  await svc.handle({ type: 'browser', id: 'l', op: 'look', args: {} })
  assert.equal(made.length, 2)
  for (const op of ['idle', 'show']) await svc.handle({ type: 'browser', id: op, op, args: {} })
  assert.equal(made.length, 2)
})

test('사람이 없는 작업이 PC 에서 열지 않는 주소: localhost · 127/8 · 10/8 · 172.16/12 · 192.168/16 · 링크 로컬 · ::1 · fc00::/7', () => {
  for (const u of ['http://localhost/', 'http://a.localhost:3000/', 'http://127.1.2.3/', 'http://10.0.0.1/', 'http://172.16.5.5/', 'http://172.31.0.1/', 'http://192.168.1.1/',
    'http://169.254.169.254/', 'http://[::1]/', 'http://[fc00::1]/', 'http://[fdab::2]/', 'http://[fe80::1]/', 'http://0.0.0.0/']) assert.equal(privateHost(u), true, u)
  for (const u of ['https://www.naver.com/', 'http://172.15.0.1/', 'http://172.32.0.1/', 'http://11.0.0.1/', 'https://[2001:db8::1]/']) assert.equal(privateHost(u), false, u)
})

test('사이트의 기본 인증(app.on(\'login\'))은 이 앱의 창이 서버에 갈 때만 — 서버가 모는 브라우저 · 프록시 · 다른 주소에는 답하지 않는다', () => {
  const server = 'https://acme.example/lite'
  assert.equal(answersGate({ mainSession: true, url: 'https://acme.example/lite/api/x', server }), true)
  assert.equal(answersGate({ mainSession: false, url: 'https://acme.example/lite/api/x', server }), false, '브라우저 작업의 세션')
  assert.equal(answersGate({ mainSession: true, isProxy: true, url: 'https://acme.example/', server }), false)
  assert.equal(answersGate({ mainSession: true, url: 'https://evil.example/', server }), false)
  assert.equal(answersGate({ mainSession: true, url: 'https://acme.example/', server: '' }), false)
})

test('이 PC 의 설정 「브라우저 작업」은 실행 설정과 함께 간다 — 모르는 값 · 없는 값은 「내가 시킨 작업만」', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-set-'))
  try {
    settings.init(dir)
    assert.equal(settings.runnerPrefs().browser, 'own')
    settings.set({ runnerPrefs: { ...settings.runnerPrefs(), browser: 'all' } })
    assert.deepEqual(settings.runnerPrefs(), { enabled: true, ask: false, finishMinutes: 5, browser: 'all', permission: 'auto' })
    settings.init(dir)
    assert.equal(settings.runnerPrefs().browser, 'all', '앱을 다시 켜도')
    for (const v of ['everything', '', null, undefined, 3]) assert.equal(settings.browserPrefOf(v), 'own')
    assert.deepEqual(settings.BROWSER_PREFS, ['own', 'all', 'off'])
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('닫으면 그 사람의 세션도 놓는다 — 다음 동작은 다시 「열기」(사람 확인)부터', async () => {
  const host = createBrowserHost({ electron: { BrowserWindow: class {}, session: { fromPartition: () => ({}) } }, tmp: os.tmpdir() })
  Object.assign(host.state, { partition: 'persist:pgl-browser-u-1', user: 'u-1', busy: true, noPrivate: true })
  assert.equal(host.opened(), true)
  await host.close()
  assert.deepEqual([host.state.partition, host.state.user, host.state.busy, host.state.noPrivate, host.opened()], [null, null, false, false, false])
  const out = []
  const svc = new BrowserService({ driver: host, send: (m) => { out.push(m); return true }, user: () => ({ id: 'u-1' }) })
  await svc.handle({ type: 'browser', id: 'l', op: 'look', args: {} })
  assert.deepEqual([out[0].ok, out[0].code], [false, 'closed'])
  assert.ok(MAX_WORDS === 200_000 && POPUPS === 10)
})

// ---- 2026-11-25 re-review ----
test('내부망(재검토): IPv4 를 품은 IPv6 · 끝의 점 · 한 단어 이름 · .local · .lan · .internal · .home.arpa 도 이 PC 의 망이다', () => {
  for (const u of ['http://[::ffff:127.0.0.1]/', 'http://[::ffff:7f00:1]/', 'http://[::ffff:c0a8:101]/', 'http://localhost./', 'http://intranet/', 'http://router.local/',
    'http://printer.lan/', 'http://db.internal/', 'http://nas.home.arpa/', 'http://2130706433/']) assert.equal(privateHost(u), true, u)
  for (const u of ['https://example.com./', 'http://[::ffff:808:808]/', 'https://www.naver.com/', 'https://local.example.com/']) assert.equal(privateHost(u), false, u)
})

test('링크가 끊기면 이 PC 의 브라우저는 작업이 쥔 상태를 놓는다(보내지도 막지도 않음) — 페이지는 그대로', async () => {
  const { createLocalRunner } = require('../src/runner')
  const calls = []
  const fakeHost = { opened: () => true, at: () => null, linkDown: () => { calls.push('linkDown'); return true }, close: () => true }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-run-'))
  try {
    const r = createLocalRunner({ server: 'http://127.0.0.1:9', token: 't', dataDir: dir, prefs: () => ({ enabled: true }), ask: async () => false, browser: fakeHost })
    r.browser.parts.take({ type: 'browser-part', mid: 'm', n: 0, of: 2, b: 'AAAA' })
    assert.equal(r.browser.parts.open.size, 1)
    r.link.emit('down')
    assert.deepEqual(calls, ['linkDown'])
    assert.equal(r.browser.parts.open.size, 0, '반쯤 온 조각도 버린다')
    r.stop()
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  // the host itself: no task holds it any more
  const host = createBrowserHost({ electron: { BrowserWindow: class {}, session: { fromPartition: () => ({ webRequest: { onBeforeRequest() {} } }) } }, tmp: os.tmpdir() })
  Object.assign(host.state, { partition: 'persist:pgl-browser-u-1', user: 'u-1', busy: true, noPrivate: true })
  host.linkDown()
  assert.deepEqual([host.state.busy, host.state.noPrivate, host.state.partition], [false, false, 'persist:pgl-browser-u-1'])
})

test('새 탭은 동작 안에서(시간 끝 안에) — 탭이 없을 때 동시에 온 동작들에 탭 하나', async () => {
  const { svc, out, driver } = service()
  await svc.handle({ type: 'browser', id: 'o', op: 'open', args: { user: 'u-1' } })
  let making = 0, made = 0
  driver.ensureTab = async () => { making++; await new Promise((r) => setTimeout(r, 30)); made++ }
  driver.stop = async () => true
  driver.frameShot = async () => 'x'
  driver.look = async () => ({ els: [] })
  await Promise.all([svc.handle({ type: 'browser', id: 's', op: 'stop', args: {} }), svc.handle({ type: 'browser', id: 'f', op: 'frameShot', args: {} }), svc.handle({ type: 'browser', id: 'l', op: 'look', args: {} })])
  assert.ok(['s', 'f', 'l'].every((id) => replyOf(out, id)?.ok), '모두 답했다')
  // (each asked for a tab inside its own operation; the host — host.js ensureTab — makes one for all: server/test/browserDriver.test.js)
  assert.equal(making, 3)
  assert.equal(made, 3)
  // a failing new tab fails the operation that needed it, with its reason
  driver.ensureTab = async () => { throw new Error('no window') }
  await svc.handle({ type: 'browser', id: 'l2', op: 'look', args: {} })
  assert.deepEqual([replyOf(out, 'l2').ok, replyOf(out, 'l2').error], [false, 'no window'])
})

// ---- desktop 0.2.6: never the Lite app this browser is part of, nor its sign-in ----
test('이 세션의 요청: Lite 앱과 그 로그인 출처는 언제나 막고, 이 PC 의 망은 사람이 없는 작업에서만 — 웹 주소가 아닌 것은 페이지 규칙에', () => {
  const app = { server: 'https://acme.process-gpt.io/lite', authOrigins: ['https://auth.process-gpt.io'] }
  assert.equal(requestVerdict('https://acme.process-gpt.io/lite/api/me', { app }), 'app')
  assert.equal(requestVerdict('wss://acme.process-gpt.io/lite/api/events', { app }), 'app')
  assert.equal(requestVerdict('https://auth.process-gpt.io/auth/v1/token?grant_type=password', { app, noPrivate: true }), 'app')
  assert.equal(requestVerdict('https://shop.example/', { app }), null)
  assert.equal(requestVerdict('http://127.0.0.1:8080/', { app }), null, '사람이 시킨 작업은 이 PC 의 망도 그대로')
  assert.equal(requestVerdict('http://127.0.0.1:8080/', { app, noPrivate: true }), 'private')
  assert.equal(requestVerdict('https://shop.example/', { app, noPrivate: true }), 'name')
  assert.equal(requestVerdict('data:text/plain,x', { app }), null)
  // a server on this PC: by its other names too
  const local = { server: 'http://localhost:5391', authOrigins: [] }
  for (const u of ['http://127.0.0.1:5391/api/auth/email/start', 'http://[::1]:5391/login']) assert.equal(requestVerdict(u, { app: local }), 'app', u)
  assert.equal(requestVerdict('http://127.0.0.1:5392/', { app: local }), null)
})

test('「열기」 동작: Lite 앱 · 로그인 주소는 열지 않고 까닭을 답한다 — 다음 읽기에 붙고, 이 PC 에 보인 창이면 사람에게 한 번 알린다', async () => {
  const told = []
  const host = createBrowserHost({ electron: { BrowserWindow: class {}, session: { fromPartition: () => ({}) } }, tmp: os.tmpdir(),
    appServer: () => ({ server: 'http://127.0.0.1:5391', authOrigins: ['https://auth.example'] }), notice: (n) => told.push(n.origin) })
  const sent = []
  const win = { isDestroyed: () => false, isVisible: () => true }
  const tab = { id: 1, win, wc: { getURL: () => 'about:blank', getTitle: () => '' }, cdp: { send: async (m, p) => { sent.push([m, p?.url]); return { loaderId: 'l1' } }, waitStage: async () => {} } }
  Object.assign(host.state, { partition: 'persist:pgl-browser-u-1', user: 'u-1', active: tab, tabs: [tab], step: { ...host.state.step, navMs: 2000, settleMs: 10 } })
  for (const url of ['http://localhost:5391/chat', 'http://127.0.0.1:5391/login']) {
    const r = await host.navigate({ url })
    assert.deepEqual([r.ok, r.error], [false, APP_REFUSED], url)
  }
  assert.deepEqual(sent, [], '페이지에 보내지도 않았다')
  assert.deepEqual(told, [], '숨은 창: 사람에게 알리지 않는다(에이전트가 답을 받는다)')
  host.state.shown = true
  await host.navigate({ url: 'https://auth.example/auth/v1/authorize?provider=google' })
  await host.navigate({ url: 'https://auth.example/auth/v1/authorize?provider=google' })
  assert.deepEqual(told, ['https://auth.example'], '보인 창: 한 번(같은 주소는 잠시 다시 알리지 않음)')
  const ok = await host.navigate({ url: 'https://shop.example/' })
  assert.equal(ok.ok, true)
  assert.deepEqual(sent, [['Page.navigate', 'https://shop.example/']])
  assert.equal(host.state.refused.length, 4)
  assert.ok(host.state.refused.every((r) => r.endsWith(APP_REFUSED)))
  assert.match(APP_REFUSED, /Process GPT Lite/)
})

// ---- desktop 0.2.6 review: the app's server by any name of this PC, the mark on every request, one box at a time, a clean session ----
// A host with a session that keeps its handlers (as Electron's would), a resolver that answers from names, and one live tab
function fakeHost({ server = 'http://localhost:5391', authOrigins = [], names = {}, dir } = {}) {
  const on = {}, cleared = [], told = [], resolved = []
  let app = { server, authOrigins }
  const shown = { isDestroyed: () => false, isVisible: () => true }
  const ses = {
    webRequest: { onBeforeRequest: (fn) => { on.request = fn }, onBeforeSendHeaders: (fn) => { on.headers = fn } },
    setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, setDisplayMediaRequestHandler() {}, on() {},
    resolveHost: async (h) => { resolved.push(h); if (!(h in names)) throw new Error('ERR_NAME_NOT_RESOLVED'); return { endpoints: names[h].map((address) => ({ address })) } },
    clearStorageData: async ({ origin }) => { cleared.push(origin) },
  }
  const electron = { BrowserWindow: { fromWebContents: () => shown }, session: { fromPartition: () => ses }, app: { getPath: () => dir } }
  const host = createBrowserHost({ electron, tmp: os.tmpdir(), appServer: () => app, notice: (n) => told.push(n.origin) })
  const tab = { id: 1, win: shown, wc: { getURL: () => 'about:blank', getTitle: () => '' }, cdp: { on() {}, off() {}, send: async () => ({ loaderId: 'l1' }), waitStage: async () => {} } }
  Object.assign(host.state, { tabs: [tab], active: tab })
  const ask = (url, resourceType = 'xhr') => new Promise((r) => on.request({ url, resourceType, webContents: {} }, r))
  return { host, on, cleared, told, resolved, ask, ses, setApp: (a) => { app = a } }
}

test('이 PC 에 있는 Lite 서버는 이 PC 를 가리키는 다른 이름으로도 막는다 — 서버 포트로 가는 이름을 이 세션의 resolver 로 풀어 보고, 서버의 이름도 푼다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-host-'))
  try {
    const f = fakeHost({ dir, names: { 'localtest.me': ['127.0.0.1'], '127.0.0.1.nip.io': ['127.0.0.1'], 'mapped.test': ['::ffff:7f00:1'], 'public.test': ['93.184.216.34'], 'both.test': ['93.184.216.34', '127.0.0.1'] } })
    await f.host.open({ user: 'u-1' })
    for (const u of ['http://localtest.me:5391/login', 'http://127.0.0.1.nip.io:5391/api/auth/email/start', 'ws://mapped.test:5391/api/events', 'http://both.test:5391/',
      'http://nowhere.lan:5391/', 'http://intranet:5391/', 'http://[::ffff:7f00:1]:5391/', 'http://[::7f00:1]:5391/']) assert.deepEqual(await f.ask(u), { cancel: true }, u)
    // (a public-looking name that does not resolve goes on — it reaches nothing; a name that may be local does not)
    for (const u of ['http://public.test:5391/', 'http://nowhere.test:5391/', 'http://localtest.me:3000/', 'https://shop.example/']) assert.deepEqual(await f.ask(u), {}, u)
    // the agent's 「열기」 too
    const r = await f.host.navigate({ url: 'http://localtest.me:5391/chat' })
    assert.deepEqual([r.ok, r.error], [false, APP_REFUSED])
    // a server the app reaches by a name of its own that resolves to this PC: this PC's other names on its port are it
    const g = fakeHost({ dir, server: 'http://lite.test:18080', names: { 'lite.test': ['127.0.0.1'], 'other.test': ['127.0.0.1'] } })
    await g.host.open({ user: 'u-1' })
    for (const u of ['http://localhost:18080/chat', 'http://127.0.0.1:18080/', 'http://other.test:18080/']) assert.deepEqual(await g.ask(u), { cancel: true }, u)
    assert.deepEqual(await g.ask('http://localhost:3000/'), {})
    // a company server: its own name only (it resolves elsewhere)
    const c = fakeHost({ dir, server: 'https://acme.process-gpt.io/lite', names: { 'acme.process-gpt.io': ['34.1.2.3'], 'localtest.me': ['127.0.0.1'] } })
    await c.host.open({ user: 'u-1' })
    assert.deepEqual(await c.ask('https://localhost/'), {})
    assert.deepEqual(await c.ask('https://acme.process-gpt.io/lite/api/me'), { cancel: true })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('표시는 앱 서버의 다른 주소일 수 있는 곳에만 — 이 PC · 내부망(주소 · 이름 · 푼 주소), 앱 이름 아래, 앱 서버의 주소 · 앱이 알린 제 주소. 보통의 공개 사이트에는 없다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-host-'))
  try {
    const names = { 'acme.process-gpt.io': ['34.1.2.3'], 'cdn-twin.example': ['34.1.2.3'], 'public.example': ['93.184.216.34'], 'home.example': ['192.168.1.20'], 'loop.example': ['127.0.0.1'],
      'lite-tunnel.example': ['104.1.1.1'], 'auth.process-gpt.io': ['35.9.9.9'] }
    const f = fakeHost({ dir, server: 'https://acme.process-gpt.io/lite', authOrigins: ['https://auth.process-gpt.io'], names })
    await f.host.open({ user: 'u-1' })
    // (onBeforeRequest decides, onBeforeSendHeaders adds it — the same request id)
    let id = 0
    const sent = async (url) => {
      const n = ++id
      const v = await new Promise((r) => f.on.request({ id: n, url, resourceType: 'xhr', webContents: {} }, r))
      if (v.cancel) return 'refused'
      const out = await new Promise((r) => f.on.headers({ id: n, url, requestHeaders: { Accept: '*/*', Cookie: 'a=1' } }, r))
      return out.requestHeaders?.[AGENT_HEADER] === '1' ? 'marked' : 'plain'
    }
    for (const u of ['http://127.0.0.1:8991/api/me', 'http://192.168.1.20:18080/', 'http://[::ffff:c0a8:114]/', 'http://router.local/', 'http://intranet/', 'https://home.example/',
      'https://loop.example/', 'https://www.process-gpt.io/', 'wss://other.process-gpt.io/api/events', 'https://cdn-twin.example/', 'http://localhost:3000/']) assert.equal(await sent(u), 'marked', u)
    for (const u of ['https://public.example/', 'https://accounts.google.com/signin', 'https://notebooklm.google.com/', 'https://nowhere.example/']) assert.equal(await sent(u), 'plain', u)
    // the mark goes once, with the other headers as they were
    const out = await new Promise((r) => { f.on.request({ id: 99, url: 'http://127.0.0.1:9/', resourceType: 'xhr', webContents: {} }, () => f.on.headers({ id: 99, url: 'http://127.0.0.1:9/', requestHeaders: { Accept: 'text/html', Cookie: 'a=1' } }, r)) })
    assert.deepEqual(out.requestHeaders, { Accept: 'text/html', Cookie: 'a=1', [AGENT_HEADER]: '1' })
    assert.deepEqual(await new Promise((r) => f.on.headers({ id: 99, url: 'http://127.0.0.1:9/', requestHeaders: {} }, r)), {}, '한 번만')
    assert.equal(AGENT_HEADER, 'X-PGL-Agent-Browser')
    // the addresses the server gives for itself (a tunnel): refused as the app, and names under them marked
    const t = fakeHost({ dir, server: 'http://localhost:18080', names })
    t.setApp({ server: 'http://localhost:18080', authOrigins: [], appOrigins: ['https://lite-tunnel.example'] })
    await t.host.open({ user: 'u-1' })
    assert.deepEqual(await t.ask('https://lite-tunnel.example/api/me'), { cancel: true })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('이 PC 에 있는 서버가 80 · 443 에 있어도 이름을 풀지 못한 보통의 사이트는 막지 않는다 — 이 PC · 내부망일 수 있는 이름만', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-host-'))
  try {
    const f = fakeHost({ dir, server: 'http://localhost', names: { 'x.localtest.me': ['127.0.0.1'], 'shop.example': ['93.184.216.34'] } })
    await f.host.open({ user: 'u-1' })
    for (const u of ['https://slow-or-gone.example/', 'https://shop.example/', 'http://shop.example/']) assert.deepEqual(await f.ask(u), {}, u)
    for (const u of ['https://x.localtest.me/', 'http://printer.lan/', 'http://intranet/', 'http://nas.home.arpa/']) assert.deepEqual(await f.ask(u), { cancel: true }, u)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('보인 창의 안내 상자는 10초에 한 번까지(주소가 달라도) — 에이전트의 답과 다음 읽기에는 매번', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-host-'))
  try {
    const f = fakeHost({ dir, authOrigins: ['https://auth.example'] })
    await f.host.open({ user: 'u-1' })
    f.host.state.shown = true
    for (let i = 0; i < 30; i++) await f.ask(i % 2 ? `http://localhost:5391/x${i}` : 'https://auth.example/auth/v1/authorize', 'mainFrame')
    assert.deepEqual(f.told, ['https://auth.example'])
    assert.equal(f.host.state.refused.length, 5, '다음 읽기에 붙는 것은 마지막 다섯')
    assert.equal(NOTICE_MS, 10_000)
    f.host.state.toldAt = Date.now() - NOTICE_MS - 1
    await f.ask('http://localhost:5391/', 'mainFrame')
    assert.deepEqual(f.told, ['https://auth.example', 'http://localhost:5391'])
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('앞선 판에서 이 세션에 남은 Lite 의 저장소 · 쿠키는 한 번 지운다 — 서버 · 로그인 출처(이 PC 의 서버면 그 이름들), 한 번 한 것은 다시 하지 않는다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-host-'))
  try {
    const f = fakeHost({ dir, authOrigins: ['http://localhost:54321'] })
    await f.host.open({ user: 'u-1' })
    assert.deepEqual(f.cleared.sort(), ['http://127.0.0.1:5391', 'http://[::1]:5391', 'http://localhost:5391', 'http://localhost:54321'])
    const kept = JSON.parse(fs.readFileSync(path.join(dir, 'browser-cleared.json'), 'utf8'))
    assert.equal(kept['persist:pgl-browser-u-1'].length, 4)
    // the app again (a new host): nothing again; another person's session, or another server: theirs once
    const again = fakeHost({ dir, authOrigins: ['http://localhost:54321'] })
    await again.host.open({ user: 'u-1' })
    assert.deepEqual(again.cleared, [])
    const other = fakeHost({ dir, server: 'https://acme.process-gpt.io/lite' })
    await other.host.open({ user: 'u-1' })
    assert.deepEqual(other.cleared, ['https://acme.process-gpt.io'])
    const person = fakeHost({ dir })
    await person.host.open({ user: 'u-2' })
    assert.equal(person.cleared.length, 3)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('앱 서버의 포트(80 · 443 이 아님)로 가는 요청에는 이름이 어디로 풀리든 표시', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-host-'))
  try {
    // (a name that resolves to a public address: on the app's port it is marked all the same)
    const f = fakeHost({ dir, server: 'http://localhost:5391', names: { 'any-name.example': ['93.184.216.34'], 'public.example': ['93.184.216.34'] } })
    await f.host.open({ user: 'u-1' })
    let id = 1000
    const sent = async (url) => {
      const n = ++id
      const v = await new Promise((r) => f.on.request({ id: n, url, resourceType: 'xhr', webContents: {} }, r))
      if (v.cancel) return 'refused'
      const out = await new Promise((r) => f.on.headers({ id: n, url, requestHeaders: {} }, r))
      return out.requestHeaders?.[AGENT_HEADER] === '1' ? 'marked' : 'plain'
    }
    for (const u of ['http://any-name.example:5391/api/me', 'ws://any-name.example:5391/api/events', 'https://any-name.example:5391/']) assert.equal(await sent(u), 'marked', u)
    for (const u of ['http://any-name.example:5392/', 'https://public.example/', 'http://public.example/']) assert.equal(await sent(u), 'plain', u)
    // a server on 80 · 443: every site is on that port — not marked for it
    const g = fakeHost({ dir, server: 'https://acme.process-gpt.io/lite', names: { 'public.example': ['93.184.216.34'], 'acme.process-gpt.io': ['34.1.2.3'] } })
    await g.host.open({ user: 'u-1' })
    const out = await new Promise((r) => g.on.request({ id: 1, url: 'https://public.example/', resourceType: 'xhr', webContents: {} }, () => g.on.headers({ id: 1, url: 'https://public.example/', requestHeaders: {} }, r)))
    assert.deepEqual(out, {})
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

// ---- the pictures are of the page the task is on (2026-12-02 사용자: 「화면에 기존 노트북 엘엠 화면이고 작업은 유튜브에서 작업중이라고
// 나온다」 — the tab's window, shown on the PC and then minimized, drew nothing: the screencast's first frame after begin and frameShot's
// fallback were the NotebookLM page an earlier task left, while the task worked in YouTube Studio). Electron itself:
// server/test/browserDriver.test.js 「local: 앞 작업이 남긴 페이지 …」 · 「local: 내려 둔 창의 모델 그림 …」.
// A tab of the person's browser with a screencast the test drives: frames are put in by hand (frame), the page goes to another document
// (go — what cdp.js 'navigated' does), the page's tick answers as the test says (tick: a time — it drew · 'still' — it drew nothing ·
// null — no answer; ticks() — how often it was asked), its capture is what the test says (captured), and the PC's log lines (logs).
// stillMs: how long the live view waits for the screencast before it captures a tab shown here (the app's 1 s — long here unless a test
// is about it); every frame out is kept with when it went (out[].at).
function screenHost({ tick = () => Date.now(), captured = () => null, stillMs = 60_000 } = {}) {
  const { EventEmitter } = require('node:events')
  const out = [], logs = []
  let ticks = 0
  const cdp = new EventEmitter()
  Object.assign(cdp, { main: 'F', contexts: new Map(), call: async (_fid, _fn, args) => { if (!args?.length) return undefined; ticks++; return tick() }, send: async () => ({}) })
  const win = { minimized: false, isDestroyed: () => false, isVisible: () => true, isMinimized() { return this.minimized }, getContentSize: () => [1280, 800] }
  let url = 'https://notebooklm.example/'
  const tab = { id: 1, doc: 0, win, cdp, cast: null, opener: null, wc: { getURL: () => url, getTitle: () => '', capturePage: async () => { const c = await captured(); if (!c) throw new Error('no capture'); return c } } }
  const host = createBrowserHost({ electron: { BrowserWindow: class {}, session: { fromPartition: () => ({}) } }, tmp: os.tmpdir(), log: (...a) => logs.push(a.join(' ')) })
  host.emit = (m) => { if (m.type === 'browser-frame') out.push({ ...m, at: Date.now() }); return true }
  Object.assign(host.state, { partition: 'persist:pgl-browser-u-1', user: 'u-1', tabs: [tab], active: tab, live: { minMs: 0, width: 1024, height: 640, stillMs }, step: { ...host.state.step, shotMs: 300 } })
  let n = 0
  const frame = (data) => cdp.emit('event', 'Page.screencastFrame', { data, sessionId: ++n, metadata: { timestamp: Date.now() / 1000 } })
  const go = (to) => { url = to; tab.doc++ }
  // the person showed it on this PC (「이 PC에서 보기」) and minimized it
  const minimize = () => { tab.shownOnce = true; win.minimized = true }
  return { host, tab, out, logs, frame, go, minimize, ticks: () => ticks, sent: () => out.map((m) => m.data) }
}
// a capture as Electron gives it (2560 wide on a Retina screen): made 1280 wide, JPEG
const capture = (label) => ({ isEmpty: () => false, getSize: () => ({ width: 2560, height: 1600 }), resize: ({ width }) => ({ toJPEG: () => Buffer.from(`${label}@${width}`) }), toJPEG: () => Buffer.from(`${label}@2560`) })
const b64 = (s) => Buffer.from(s).toString('base64')
const text = (x) => Buffer.from(x, 'base64').toString()

test('실시간 화면은 그 탭의 지금 문서의 프레임만 — 다음 작업이 다른 페이지로 간 뒤에는 앞 작업이 남긴 페이지의 그림이 가지 않는다', async () => {
  const f = screenHost()
  await f.host.begin({})
  f.frame('NOTEBOOK')
  assert.deepEqual(f.sent(), ['NOTEBOOK'], '작업이 시작할 때 탭에 있는 페이지는 그 페이지의 그림')
  await f.host.idle({ keep: true })
  // the next task: the screencast starts again — its first frame is the picture the tab drew last (NotebookLM) — then the page goes to
  // YouTube Studio and the tab draws nothing more
  await f.host.begin({})
  f.go('https://studio.youtube.example/')
  f.frame('NOTEBOOK')
  assert.deepEqual(f.sent(), ['NOTEBOOK'], '앞 페이지의 그림은 다시 가지 않는다(지금 페이지는 스튜디오)')
  f.frame('STUDIO')
  assert.deepEqual(f.sent(), ['NOTEBOOK', 'STUDIO'], '그린 프레임은 지금 문서의 것으로 간다')
  assert.equal(f.out.at(-1).url, 'https://studio.youtube.example/')
  assert.equal(f.out.at(-1).tab, 1, '어느 탭의 그림인지')
})

test('다시 시작한 스크린캐스트의 첫 프레임은 앞 프레임의 문서 — 그사이 다른 페이지로 간 탭의 그것은 보내지 않고, 그대로인 탭의 것은 보낸다', async () => {
  const f = screenHost()
  await f.host.begin({})
  f.frame('A')
  await f.host.idle({ keep: true })
  f.go('https://b.example/') // (between tasks the tab went on to another page and drew nothing)
  await f.host.begin({})
  f.frame('A-again')
  assert.deepEqual(f.sent(), ['A'], '첫 프레임은 앞 문서(A)의 그림 — 가지 않는다')
  f.frame('B')
  assert.deepEqual(f.sent(), ['A', 'B'])
  await f.host.idle({ keep: true })
  await f.host.begin({})
  f.frame('B-again')
  assert.deepEqual(f.sent(), ['A', 'B', 'B-again'], '같은 페이지에 머문 탭의 첫 프레임은 그 페이지의 것')
})

test('이 PC 에 보였다가 내린 창(페이지의 애니메이션 프레임은 돌아도 Electron 은 그 창의 프레임을 내지 않는다)의 한 장 · 모델의 그림은 곧바로 캡처 — 지금 페이지, 1280 폭, 프레임을 기다리지 않는다', async () => {
  let asked = 0
  const f = screenHost({ captured: () => { asked++; return capture('STUDIO') } })
  await f.host.begin({})
  f.frame(b64('NOTEBOOK'))
  f.go('https://studio.youtube.example/')
  f.minimize()
  assert.equal(text(await f.host.frameShot()), 'STUDIO@1280', '실시간 한 장')
  assert.equal(text(await f.host.shot()), 'STUDIO@1280', '모델의 그림(비밀 칸을 칠한 뒤 찍음 — 진짜 Electron 시험이 칠해진 것을 본다)')
  assert.equal(asked, 2)
  assert.equal(f.ticks(), 0, '페이지에 그리기를 시키고 프레임을 기다리지 않았다')
  assert.deepEqual(f.sent(), [b64('NOTEBOOK')], '캡처는 실시간 프레임으로 따로 보내지 않는다(서버가 그 한 장을 카드에)')
  assert.deepEqual(f.logs.filter((l) => /its picture is a capture/.test(l)), ['[browser] tab 1 shows nothing on this PC: its picture is a capture (1)'], '이 PC 의 로그에는 그 페이지의 첫 캡처 한 줄')
})

test('보였던 창의 페이지가 애니메이션 프레임을 하나도 돌리지 않으면(still) 카드의 한 장만 캡처 — 모델의 그림은 캡처하지 않고, 한 번도 보이지 않은 숨은 창은 캡처하지 않는다', async () => {
  let asked = 0
  const f = screenHost({ tick: () => 'still', captured: () => { asked++; return capture('STUDIO') } })
  await f.host.begin({})
  f.frame(b64('NOTEBOOK'))
  f.go('https://studio.youtube.example/')
  f.tab.shownOnce = true // (shown on this PC; on the screen, but its page draws nothing)
  assert.equal(text(await f.host.frameShot()), 'STUDIO@1280', '카드의 한 장은 캡처')
  await assert.rejects(f.host.shot(), /no picture drawn after the page changed/, '모델의 그림은 캡처하지 않는다(칠한 것이 그려졌는지 모름)')
  assert.equal(asked, 1)
  // a hidden window never shown here: a page may stop its own animation frames (or hold them with a long task) — never captured (a
  // capture of a hidden window that draws stopped it drawing: 2026-11-24)
  let never = 0
  const g = screenHost({ tick: () => 'still', captured: () => { never++; return capture('X') } })
  await g.host.begin({})
  g.frame(b64('NOTEBOOK'))
  g.go('https://studio.youtube.example/')
  await assert.rejects(g.host.frameShot(), /no picture of this page yet/, '앞 페이지의 프레임으로 대신하지 않는다')
  await assert.rejects(g.host.shot(), /no picture drawn after the page changed/)
  assert.equal(never, 0, '한 번도 보이지 않은 숨은 창은 캡처하지 않는다')
  g.frame(b64('STUDIO'))
  assert.equal(text(await g.host.frameShot()), 'STUDIO', '그 페이지의 프레임이 오면 그것')
  // a page that answers nothing (a document on its way): no capture either
  const h = screenHost({ tick: () => null, captured: () => { never++; return capture('X') } })
  await h.host.begin({})
  h.tab.shownOnce = true
  h.frame(b64('PAGE'))
  assert.equal(text(await h.host.frameShot()), 'PAGE')
  assert.equal(never, 0, '답하지 않는 페이지는 캡처하지 않는다')
})

test('캡처가 안 되면 그림은 없다(앞 페이지의 프레임으로 대신하지 않음) — 프레임도 기다리지 않고, 실패는 그 페이지의 처음 한 줄만 로그에', async () => {
  const f = screenHost({ captured: () => null })
  await f.host.begin({})
  f.frame(b64('NOTEBOOK'))
  f.go('https://studio.youtube.example/')
  f.minimize()
  await assert.rejects(f.host.frameShot(), /no picture of this page yet/)
  await assert.rejects(f.host.shot(), /no picture drawn after the page changed/)
  await assert.rejects(f.host.frameShot(), /no picture of this page yet/)
  assert.equal(f.ticks(), 0, '내려 둔 창에는 프레임이 오지 않는다 — 기다리지 않는다')
  assert.equal(f.logs.filter((l) => /capture failed/.test(l)).length, 1, `실패 로그는 한 줄: ${f.logs.join(' | ')}`)
  // the tab's frame of this same page, from before it was minimized: that one (not strict)
  f.frame(b64('STUDIO'))
  assert.equal(text(await f.host.frameShot()), 'STUDIO')
  await assert.rejects(f.host.shot(), /no picture drawn after the page changed/, '모델의 그림은 지금 그린 것만')
  f.go('https://studio.youtube.example/upload')
  await assert.rejects(f.host.frameShot())
  assert.equal(f.logs.filter((l) => /capture failed/.test(l)).length, 2, '다른 페이지의 첫 실패는 또 한 줄')
})

test('캡처하는 사이에 페이지가 다른 문서로 가면 그 캡처는 쓰지 않는다 · 그림을 기다리는 동안 온 앞 문서의 프레임은 그림이 아니다', async () => {
  let f
  f = screenHost({ captured: () => { f.go('https://studio.youtube.example/next'); return capture('BEFORE') } })
  await f.host.begin({})
  f.go('https://studio.youtube.example/')
  f.minimize()
  await assert.rejects(f.host.frameShot(), /no picture of this page yet/, '캡처 뒤의 페이지는 그 캡처의 페이지가 아니다')
  // waiting for a picture: a frame of the document before (a screencast's first frame after it started again) is not it
  const g = screenHost()
  await g.host.begin({})
  g.frame(b64('A'))
  await g.host.idle({ keep: true })
  g.go('https://b.example/')
  await g.host.begin({})
  setTimeout(() => g.frame(b64('A-again')), 20)
  setTimeout(() => g.frame(b64('B')), 80)
  assert.equal(text(await g.host.shot()), 'B')
})

// ---- the live view of a window shown on this PC that draws nothing (2026-12-02 사용자: 「Pc 에 연결된 브라우저 사용시 진행상태가 보이지
// 않음. 화면전환된 송출을 최적화하여 연결할 방법이 있나?」 — the card stayed on 「브라우저 여는 중」 with no picture for minutes). Measured
// with Electron the same day (a page that changes every 250 ms, frames in 5 s): a window shown here and minimized, or the app hidden,
// sends 0 once its page goes to another document (15 hidden, shown, or covered by another window). Electron itself:
// server/test/browserDriver.test.js 「local: 작업 중에 이 PC 에 보인 창을 내려 두고 …」 · 「local: … 다음 작업이 시작하면 새 숨은 탭에서 …」.
const until = async (fn, ms = 2000) => { const end = Date.now() + ms; for (;;) { const v = fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 10)) } }

test('이 PC 에 보였던 창의 실시간 화면이 멈추면(스크린캐스트가 1초 넘게 보내지 않음) 작업 동안 그 창을 한 장씩 찍어 보낸다 — 지금 페이지 · 그 탭 · 1초에 한 번쯤', async () => {
  let n = 0
  const f = screenHost({ stillMs: 60, captured: () => capture(`P${++n}`) })
  await f.host.begin({})
  f.frame(b64('NOTEBOOK'))
  f.go('https://studio.youtube.example/upload')
  f.minimize()
  const t0 = Date.now()
  assert.ok(await until(() => f.out.length >= 4), `찍은 그림이 온다: ${f.sent().map(text).join(' ')}`)
  const caps = f.out.slice(1)
  assert.deepEqual(caps.map((m) => text(m.data)), caps.map((_m, i) => `P${i + 1}@1280`), '찍은 그대로, 차례대로(1280 폭 — 서버에 가는 1024 로 줄이는 것은 smaller)')
  assert.ok(caps.every((m) => m.url === 'https://studio.youtube.example/upload' && m.tab === 1), '지금 페이지의 주소 · 그 탭')
  assert.ok(caps[0].at - t0 >= 50, `스크린캐스트를 stillMs 기다린 뒤에: ${caps[0].at - t0} ms`)
  for (let i = 1; i < caps.length; i++) assert.ok(caps[i].at - caps[i - 1].at >= 55, `한 장씩 stillMs 마다: ${caps.map((m) => m.at - t0).join(',')}`)
  await f.host.idle({ keep: true })
  const k = f.out.length
  await new Promise((r) => setTimeout(r, 250))
  assert.equal(f.out.length, k, '작업이 끝나면(idle) 찍지도 보내지도 않는다')
})

test('같은 그림은 다시 보내지 않고 덜 자주 찍는다 — 그림이 바뀌면 다시 한 장씩', async () => {
  let asked = 0, label = 'SAME'
  const f = screenHost({ stillMs: 40, captured: () => { asked++; return capture(label) } })
  await f.host.begin({})
  f.minimize()
  await new Promise((r) => setTimeout(r, 700))
  assert.deepEqual(f.sent().map(text), ['SAME@1280'], '한 번만 보낸다')
  // (40 ms each would be about 16; doubling up to 160 ms after the same picture: about 6)
  assert.ok(asked >= 3 && asked <= 9, `같은 그림이면 덜 자주 찍는다: ${asked}번`)
  label = 'CHANGED'
  assert.ok(await until(() => f.sent().length === 2, 1000), '바뀐 그림은 보낸다')
  assert.equal(text(f.sent()[1]), 'CHANGED@1280')
})

test('이 PC 에 한 번도 보이지 않은 숨은 탭은 찍지 않는다(찍으면 그리기를 멈춘 창 — 2026-11-24) — 스크린캐스트가 멈춰도', async () => {
  let asked = 0
  const f = screenHost({ stillMs: 30, captured: () => { asked++; return capture('X') } })
  await f.host.begin({})
  f.frame(b64('A'))
  f.go('https://b.example/')
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(asked, 0)
  assert.deepEqual(f.sent(), [b64('A')])
})

test('스크린캐스트가 다시 보내면 찍기를 멈추고, 찍는 동안 스크린캐스트가 보낸 더 새 그림 뒤에 찍은 그림을 보내지 않는다', async () => {
  let f, asked = 0, once = true
  f = screenHost({ stillMs: 50, captured: async () => {
    asked++
    // (while the first capture is under way the screencast sends a frame of this page: newer than the capture)
    if (once) { once = false; f.frame(b64('DRAWN')) }
    return capture(`C${asked}`)
  } })
  await f.host.begin({})
  f.minimize()
  assert.ok(await until(() => asked >= 1, 1000))
  await new Promise((r) => setTimeout(r, 10))
  assert.deepEqual(f.sent().map(text), ['DRAWN'], '스크린캐스트의 그림 뒤에 그보다 앞서 찍은 그림은 가지 않는다')
  // frames flow: no capture while they do
  const a0 = asked
  const drawing = setInterval(() => f.frame(b64(`F${Date.now()}`)), 15)
  await new Promise((r) => setTimeout(r, 300))
  clearInterval(drawing)
  assert.equal(asked, a0, '스크린캐스트가 보내는 동안에는 찍지 않는다')
  assert.ok(f.sent().slice(1).every((d) => text(d).startsWith('F')))
  // they stop again: captures again, after stillMs
  assert.ok(await until(() => f.sent().some((d) => /^C\d+@1280$/.test(text(d))), 1000), '멈추면 다시 찍는다')
})

test('찍는 사이에 페이지가 다른 문서로 가면 그 그림은 실시간 화면으로 가지 않는다 — 다음 장은 새 페이지의 것', async () => {
  let f, n = 0
  f = screenHost({ stillMs: 40, captured: () => { n++; if (n === 1) f.go('https://studio.youtube.example/next'); return capture(`S${n}`) } })
  await f.host.begin({})
  f.go('https://studio.youtube.example/')
  f.minimize()
  assert.ok(await until(() => f.out.length >= 1, 1500))
  assert.deepEqual(f.sent().map(text).slice(0, 1), ['S2@1280'], '앞 문서에서 찍은 첫 장은 버린다')
  assert.equal(f.out[0].url, 'https://studio.youtube.example/next')
})

// A host whose windows are stand-ins (no Electron): each window made is a tab whose debugger answers what a tab's start asks; minimize ·
// show · hide do what the person (or the app) does to it, and isVisible says whether it is on the screen
function windowHost() {
  const { EventEmitter } = require('node:events')
  const made = [], out = [], logs = []
  class Win extends EventEmitter {
    constructor() {
      super()
      made.push(this)
      Object.assign(this, { visible: false, minimized: false, destroyed: false, url: '' })
      const win = this
      const dbg = Object.assign(new EventEmitter(), {
        attached: false, isAttached() { return this.attached }, attach() { this.attached = true },
        sendCommand: async (method, params = {}) => {
          if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: `F${made.indexOf(win)}` } } }
          if (method === 'Runtime.evaluate') return { result: { value: 'complete' } }
          if (method === 'Page.navigate') win.url = params.url
          return {}
        },
      })
      this.webContents = Object.assign(new EventEmitter(), { debugger: dbg, muted: null, setAudioMuted(m) { this.muted = m }, setWindowOpenHandler() {},
        getURL: () => win.url, loadURL: async (u) => { win.url = u }, getTitle: () => '' })
    }
    isDestroyed() { return this.destroyed }
    destroy() { if (!this.destroyed) { this.destroyed = true; this.emit('closed') } }
    show() { this.visible = true; this.minimized = false }
    hide() { this.visible = false }
    focus() {}
    minimize() { this.minimized = true }
    isMinimized() { return this.minimized }
    isVisible() { return this.visible && !this.minimized }
    setTitle() {}
    getContentSize() { return [1280, 800] }
  }
  const ses = { setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, setDisplayMediaRequestHandler() {}, on() {} }
  const host = createBrowserHost({ electron: { BrowserWindow: Win, session: { fromPartition: () => ses } }, tmp: os.tmpdir(), log: (...a) => logs.push(a.join(' ')) })
  host.emit = (m) => { out.push(m); return true }
  return { host, made, out, logs }
}

test('이 PC 에 보였다가 내려 둔 창(또는 앱을 가린 창)에서 다음 작업이 시작하면 그 창은 보이지 않은 것으로 — 같은 주소의 새 숨은 탭에서, 소리 없이. 화면에 보이는 창은 그대로', async () => {
  for (const how of ['minimize', 'hide-app']) {
    const { host, made, out, logs } = windowHost()
    await host.open({ user: 'u-1' })
    const first = host.state.active
    first.win.url = 'https://studio.youtube.example/upload'
    await host.begin({})
    await host.idle({ keep: true })
    // the person shows it here (「이 PC에서 보기」) and then minimizes it — or hides the app (⌘H: the window is not on the screen)
    await host.show({ on: true })
    assert.equal(first.win.isVisible(), true)
    if (how === 'minimize') first.win.minimize()
    else first.win.visible = false
    await host.begin({})
    const now = host.state.active
    assert.notEqual(now, first, `${how}: 새 탭`)
    assert.equal(host.state.shown, false, `${how}: 보이지 않은 것으로`)
    assert.ok(first.win.isDestroyed(), `${how}: 내려 둔 창은 닫는다`)
    assert.deepEqual([now.shownOnce, now.win.visible], [undefined, false], `${how}: 이 PC 에 보인 적 없는 숨은 창`)
    assert.equal(now.wc.getURL(), 'https://studio.youtube.example/upload', `${how}: 같은 주소`)
    assert.equal(now.wc.muted, true, `${how}: 소리 없이`)
    assert.deepEqual(host.state.tabs, [now])
    assert.ok(now.cast, `${how}: 새 탭의 실시간 화면`)
    assert.ok(out.some((m) => m.type === 'browser-event' && m.kind === 'hidden'), `${how}: 서버에 「숨김」`)
    assert.ok(logs.some((l) => /tab 1 was shown on this PC and nobody sees it now .*fresh hidden tab/.test(l)), logs.join(' | '))
    assert.equal(made.length, 2)
    await host.idle({})
  }
  // a window the person has on the screen: the task works in it, as it is (they watch it there)
  const { host, made } = windowHost()
  await host.open({ user: 'u-1' })
  const first = host.state.active
  await host.show({ on: true })
  await host.begin({})
  assert.equal(host.state.active, first)
  assert.deepEqual([host.state.shown, first.win.isVisible(), made.length], [true, true, 1])
  // and one hidden by the person (show off) is already a fresh hidden tab: begin makes no other
  await host.show({ on: false })
  const fresh = host.state.active
  await host.begin({})
  assert.deepEqual([host.state.active, made.length], [fresh, 2])
})

// ---- desktop 0.2.14: the page as a PDF (the operation itself in a real Electron: browserPdf.test.js) ----
test('PDF 는 이름 붙은 동작이고 다른 동작과 한 줄에 선다 — 큰 것은 조각으로, 실패는 code 로, 시간 끝도 pdf-timeout', async () => {
  assert.ok(OPS.has('pdf'))
  const { svc, out, driver, logs } = service()
  driver.pdf = async () => null
  await svc.handle({ type: 'browser', id: 'p0', op: 'pdf', args: {} })
  assert.equal(replyOf(out, 'p0').code, 'closed', '열기 전에는 지금처럼')
  await svc.handle({ type: 'browser', id: 'o', op: 'open', args: { user: 'u-1' } })
  const big = crypto.randomBytes(1_600_000)
  const order = []
  driver.pdf = async () => { order.push('pdf'); await new Promise((r) => setTimeout(r, 40)); order.push('pdf done'); return { data: big.toString('base64'), size: big.length } }
  driver.look = async () => { order.push('look'); return { els: [] } }
  out.length = 0
  await Promise.all([svc.handle({ type: 'browser', id: 'p1', op: 'pdf', args: {} }), svc.handle({ type: 'browser', id: 'l', op: 'look', args: {} })])
  assert.deepEqual(order, ['pdf', 'pdf done', 'look'])
  const pieces = out.filter((m) => m.type === 'browser-part')
  assert.ok(pieces.length > 2 && pieces.every((m) => bytes(m) < 1024 * 1024), `${pieces.length}조각`)
  assert.deepEqual(replyOf(out, 'p1').value, { data: big.toString('base64'), size: big.length })
  driver.pdf = async () => { throw Object.assign(new Error('the PDF is over 50 MB'), { code: 'pdf-too-large' }) }
  await svc.handle({ type: 'browser', id: 'p2', op: 'pdf', args: {} })
  assert.deepEqual([replyOf(out, 'p2').ok, replyOf(out, 'p2').code], [false, 'pdf-too-large'])
  // the operation's own end: 60 s, by the same code
  const real = globalThis.setTimeout
  const limits = [] // (another timer of this process may be set meanwhile)
  driver.pdf = () => new Promise(() => {})
  globalThis.setTimeout = (fn, ms, ...a) => { limits.push(ms); return real(fn, 5, ...a) }
  try { await svc.handle({ type: 'browser', id: 'p3', op: 'pdf', args: {} }) } finally { globalThis.setTimeout = real }
  assert.deepEqual([limits.includes(60_000), replyOf(out, 'p3').code], [true, 'pdf-timeout'], limits.join(' '))
  assert.ok(logs.some((l) => /^\[browser\] pdf timeout after \d+ms$/.test(l)), logs.join(' | '))
})

test('이 PC 의 브라우저가 PDF 를 만든다는 것은 hello 의 caps.browserPdf 로 알린다 — 브라우저가 없으면 false', () => {
  const { createLocalRunner } = require('../src/runner')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-run-'))
  try {
    for (const browser of [{ opened: () => true, at: () => null, close: () => true }, null]) {
      const r = createLocalRunner({ server: 'http://127.0.0.1:9', token: 't', dataDir: dir, prefs: () => ({ enabled: true }), ask: async () => false, browser })
      assert.equal(r.link.helloFn().caps.browserPdf, !!browser)
      r.stop()
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('페이지의 인쇄: 보인 창에서 사람이 방금 누른 것(또는 작업이 없을 때)만 인쇄 창으로 — 에이전트 · 직접 제어의 누름 · 숨은 창은 열지 않고 다음 읽기에 한 줄', async () => {
  const { host } = windowHost()
  await host.open({ user: 'u-1' })
  await host.begin({})
  const t = host.state.active
  const printed = []
  const send = t.cdp.send.bind(t.cdp)
  t.cdp.send = async (m, p, sid) => {
    if (m === 'Page.createIsolatedWorld') return { executionContextId: 77 }
    if (m === 'Runtime.evaluate' && p.contextId === 77) { printed.push(p.expression); return {} }
    return send(m, p, sid)
  }
  t.cdp.contexts.set('FR', { id: 5, session: 'S1' })
  const asks = async () => { t.cdp.emit('event', 'Runtime.consoleAPICalled', { type: 'debug', args: [{ value: '__pgl_print__' }], executionContextId: 5 }, 'S1'); await new Promise((r) => setTimeout(r, 10)) }
  const press = (x) => t.wc.emit('input-event', {}, { type: 'mouseDown', button: 'left', x, y: 20 })
  await asks()
  await asks()
  assert.deepEqual([printed.length, host.state.dialogs], [0, [PRINT_NOTE]], '숨은 창: 같은 말은 한 번')
  assert.match(PRINT_NOTE, /save_pdf/)
  await host.show({ on: true })
  host.state.dialogs = []
  await asks()
  assert.deepEqual([printed.length, host.state.dialogs.length], [0, 1], '보인 창이라도 사람이 누르지 않았으면')
  // a 「직접 제어」 press from the live view reaches the window as input too: not the person's hand here
  await host.input({ type: 'click', x: 0.5, y: 0.5 })
  t.wc.emit('input-event', {}, { type: 'mouseDown', button: 'left', x: 640, y: 400 })
  await asks()
  assert.equal(printed.length, 0)
  press(30)
  await asks()
  assert.deepEqual([printed, host.state.dialogs.length], [['window.print()'], 1], '사람이 누른 인쇄')
  await asks()
  assert.equal(printed.length, 1, '누름 하나에 인쇄 창 하나')
  await host.idle({ keep: true })
  await asks()
  assert.equal(printed.length, 2, '작업이 없는 보인 창은 사람의 것')
})

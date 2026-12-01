'use strict'
// This PC's log for afterwards (src/logFile.js — 2026-12-01 사용자: 「시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」): a
// file that rotates by size, lines with no secret in them, nothing at all with PGL_DESKTOP_LOG=0, one line a browser command with its
// time (src/browser/protocol.js) and the link's ups and downs (src/runner/link.js).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createLogFile, scrub, split, localIso, MAX_LINE } = require('../src/logFile')
const { BrowserService } = require('../src/browser/protocol')
const { Link } = require('../src/runner/link')

const made = []
const tmpDir = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-log-')); made.push(d); return d }
test.after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }) })
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')
const LINE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}[+-]\d\d:\d\d \S+\s+\S/

test('LOG-01 한 줄: 시각(ISO, 이 PC 의 시차) · 짧은 꼬리표 · 내용 — runner 의 「[꼬리표] …」 는 꼬리표로', async () => {
  const dir = tmpDir()
  const lf = createLogFile({ dir, enabled: true, delayMs: 1 })
  lf.line('[browser] look ok 1450ms')
  lf.line('[session 1a2b3c4d] the message is still in the input box')
  lf.line('no tag here')
  lf.write('link', 'up')
  await lf.flush()
  const lines = read(path.join(dir, 'desktop.log')).trimEnd().split('\n')
  assert.equal(lines.length, 4)
  for (const l of lines) assert.match(l, LINE)
  assert.match(lines[0], / browser look ok 1450ms$/)
  assert.match(lines[1], / session 1a2b3c4d the message is still in the input box$/)
  assert.match(lines[2], / app {5}no tag here$/)
  assert.match(lines[3], / link {4}up$/)
  assert.deepEqual(split('[runner] x: y'), ['runner', 'x: y'])
  assert.match(localIso(new Date(Date.UTC(2026, 11, 1, 5, 3, 22, 118))), /^2026-12-01T\d\d:\d\d:22\.118[+-]\d\d:\d\d$/)
  // (one line a thing: a line break, terminal colours, an endless message)
  assert.equal(scrub('a\nb\x1b[31mred\x1b[0m'), 'a ⏎ bred')
  assert.ok(scrub('x'.repeat(5000)).length <= MAX_LINE)
})

test('LOG-02 크기로 돌림: desktop.log → desktop.1.log → desktop.2.log, 그보다 오래된 것은 지운다', async () => {
  const dir = tmpDir()
  const lf = createLogFile({ dir, enabled: true, maxBytes: 400, keep: 2, delayMs: 1 })
  for (let i = 0; i < 40; i++) { lf.write('runner', `line ${String(i).padStart(2, '0')} ${'.'.repeat(40)}`); await lf.flush() }
  const files = fs.readdirSync(dir).sort()
  assert.deepEqual(files, ['desktop.1.log', 'desktop.2.log', 'desktop.log'])
  for (const f of files) assert.ok(fs.statSync(path.join(dir, f)).size <= 400, `${f} ≤ 400 bytes`)
  // the newest in desktop.log, the one before it in desktop.1.log, older still in desktop.2.log — in order, nothing in between lost
  const all = ['desktop.2.log', 'desktop.1.log', 'desktop.log'].map((f) => read(path.join(dir, f))).join('')
  const nums = [...all.matchAll(/line (\d\d)/g)].map((m) => Number(m[1]))
  assert.equal(nums.at(-1), 39)
  assert.deepEqual(nums, nums.map((_, i) => nums[0] + i), 'consecutive')
  assert.match(read(path.join(dir, 'desktop.log')), /line 39/)
  // on quit, what is still waiting goes at once (flushSync), rotating too
  lf.write('app', `quit ${'.'.repeat(380)}`)
  lf.flushSync()
  assert.match(read(path.join(dir, 'desktop.log')), /quit/)
  assert.match(read(path.join(dir, 'desktop.1.log')), /line 39/)
})

test('LOG-03 비밀은 남지 않는다: JWT · Bearer · 기기 토큰 · 키 · 주소의 토큰과 암호 · password= · 쿠키 · 긴 키 모양', async () => {
  const jwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'
  const secrets = {
    jwt,
    bearer: 'Bearer abc123DEF456ghi789',
    device: 'pld1_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde',
    openai: 'sk-proj-1234567890abcdefABCDEF',
    github: 'ghs_16C7e42F292c6912E7710c838347Ae178B4a',
    long: 'Zx9Qw8Er7Ty6Ui5Op4As3Df2Gh1Jk0LmNbVcXz12',
    pass: 'hunter2-Secret',
    cookie: 'sb-access=xyz; other=1',
  }
  const raw = [
    `[link] fetch https://acme.example/auth/callback#access_token=${jwt}&refresh_token=r1x&state=s failed`,
    `[runner] git push https://x-access-token:${secrets.github}@github.com/o/r.git: denied`,
    `[tools] POST /api/x: Authorization: ${secrets.bearer}`,
    `[runner] hello token=${secrets.device}`,
    `[runner] env OPENAI_API_KEY ${secrets.openai}`,
    `[app] {"password":"${secrets.pass}","user":"kim"}`,
    `[browser] Cookie: ${secrets.cookie}`,
    `[runner] signature ${secrets.long} kept`,
    `[browser] look https://shop.example/item?id=42&sig=AbCdEf0123456789&page=2`,
  ]
  const dir = tmpDir()
  const lf = createLogFile({ dir, enabled: true, delayMs: 1 })
  for (const l of raw) lf.line(l)
  await lf.flush()
  const text = read(path.join(dir, 'desktop.log'))
  for (const [k, v] of Object.entries(secrets)) assert.ok(!text.includes(v), `${k} is not in the file`)
  assert.ok(!text.includes('dozjgNryP4J3jVmNHl0w5N'), 'no part of the JWT')
  assert.ok(!text.includes('hunter2'), 'no part of the password')
  assert.ok(!text.includes('AbCdEf0123456789'), 'no signature from the address')
  // what is not a secret stays, so the line still says what happened
  assert.match(text, /https:\/\/acme\.example\/auth\/callback#access_token=…&refresh_token=…&state=s failed/)
  assert.match(text, /https:\/\/…:…@github\.com\/o\/r\.git: denied/)
  assert.match(text, /Authorization: Bearer \*\*\*$/m)
  assert.match(text, /https:\/\/shop\.example\/item\?id=42&sig=…&page=2/)
  assert.match(text, /"user":"kim"/)
  // a UUID (a job, a session) and a path are not keys
  const id = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b'
  assert.equal(scrub(`[session x] claude --session-id ${id} --settings /Users/kim/Library/Application Support/Process GPT Lite/local-agents/s/settings.json`),
    `[session x] claude --session-id ${id} --settings /Users/kim/Library/Application Support/Process GPT Lite/local-agents/s/settings.json`)
})

test('LOG-04 PGL_DESKTOP_LOG=0: 파일을 만들지 않는다', async () => {
  const keep = process.env.PGL_DESKTOP_LOG
  process.env.PGL_DESKTOP_LOG = '0'
  try {
    const dir = path.join(tmpDir(), 'logs')
    const lf = createLogFile({ dir, delayMs: 1 })
    assert.equal(lf.enabled, false)
    lf.line('[app] start')
    await lf.flush()
    lf.write('app', 'quit')
    lf.flushSync()
    assert.equal(fs.existsSync(dir), false, 'not even the folder')
  } finally { if (keep === undefined) delete process.env.PGL_DESKTOP_LOG; else process.env.PGL_DESKTOP_LOG = keep }
  // (on by default)
  const dir = tmpDir()
  const lf = createLogFile({ dir, delayMs: 1 })
  assert.equal(lf.enabled, process.env.PGL_DESKTOP_LOG !== '0')
})

test('LOG-05 서버가 보낸 브라우저 명령마다 한 줄: 이름 · 걸린 시간 · 실패와 까닭 · 시간 넘김 — 인자는 없이', async (t) => {
  const dir = tmpDir()
  const lf = createLogFile({ dir, enabled: true, delayMs: 1 })
  let opened = false
  const driver = {
    opened: () => opened,
    at: () => ({ url: 'https://shop.example/', title: '가게', tab: 1 }),
    open: async () => { opened = true; return { shown: false } },
    look: async () => { await new Promise((r) => setTimeout(r, 30)); return { title: '가게', text: '페이지의 낱말 비밀', els: [] } },
    click: async () => { throw Object.assign(new Error('this element is no longer on the page (the page changed since the last look)'), { code: 'gone' }) },
    fillSecret: async () => true,
    fill: async () => true,
    // (an end inside the operation — cdp.js withTimeout)
    frameShot: async () => { throw Object.assign(new Error('picture took longer than 6 s'), { timeout: true }) },
    shot: () => new Promise(() => {}), // never answers
  }
  const out = []
  const svc = new BrowserService({ driver, send: (m) => { out.push(m); return true }, user: () => ({ id: 'u-1' }), log: (...a) => lf.line(a.join(' ')) })
  await svc.handle({ type: 'browser', id: '1', op: 'open', args: { user: 'u-1' } })
  await svc.handle({ type: 'browser', id: '2', op: 'look', args: {} })
  await svc.handle({ type: 'browser', id: '3', op: 'click', args: { i: 4 } })
  await svc.handle({ type: 'browser', id: '4', op: 'fillSecret', args: { i: 2, value: 'Vault-Value-77!' } })
  await svc.handle({ type: 'browser', id: '5', op: 'fill', args: { i: 3, text: '김철수 010-1234-5678' } })
  await svc.handle({ type: 'browser', id: '6', op: 'frameShot', args: {} })
  await svc.handle({ type: 'browser', id: '7', op: 'evaluate', args: { code: 'x' } })
  // the operation's own end (45 s on this PC): the clock moved on, not waited for
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() })
  const shot = svc.handle({ type: 'browser', id: '8', op: 'shot', args: {} })
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r))
  t.mock.timers.tick(45_000)
  await shot
  t.mock.timers.reset()
  assert.equal(out.find((m) => m.id === '8').ok, false)
  await lf.flush()
  const lines = read(path.join(dir, 'desktop.log')).trimEnd().split('\n').map((l) => l.replace(/^\S+ /, ''))
  assert.equal(lines.length, 8, 'one line a command')
  assert.match(lines[0], /^browser open ok \d+ms$/)
  assert.match(lines[1], /^browser look ok \d+ms$/)
  assert.ok(Number(/look ok (\d+)ms/.exec(lines[1])[1]) >= 25, 'how long it took')
  assert.match(lines[2], /^browser click failed \d+ms: this element is no longer on the page \(the page changed since the last look\) \(gone\)$/)
  assert.match(lines[3], /^browser fillSecret ok \d+ms$/)
  assert.match(lines[4], /^browser fill ok \d+ms$/)
  assert.match(lines[5], /^browser frameShot timeout after \d+ms: picture took longer than 6 s$/)
  assert.match(lines[6], /^browser unknown\(evaluate\) failed \d+ms: unknown operation: evaluate$/)
  assert.match(lines[7], /^browser shot timeout after 45000ms$/)
  const text = lines.join('\n')
  for (const never of ['Vault-Value-77!', '김철수', '010-1234-5678', '페이지의 낱말', 'shop.example']) assert.ok(!text.includes(never), `${never} is not in the log`)
})

test('LOG-06 링크: 붙음 · 끊김(코드) · 못 붙으면 한 번만 · 다시 붙으면 얼마 만에 · 거절', async () => {
  const logs = []
  const sockets = []
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 0; sockets.push(this); setImmediate(() => this.onopen?.()) }
    send(s) { this.sent = (this.sent || []).concat(s) }
    close() {}
    // (the test's side: the server answers, or the socket closes)
    welcome() { this.readyState = 1; this.onmessage({ data: JSON.stringify({ type: 'welcome', user: { id: 'u-1' } }) }) }
    drop(code) { this.readyState = 3; this.onclose({ code }) }
  }
  const link = new Link({ server: 'https://acme.example/lite', token: 'pld1_secret', hello: () => ({}), WS: FakeWS, log: (...a) => logs.push(a.join(' ')) })
  link.wait = 1
  link.start()
  const next = async (n) => { while (sockets.length < n) await new Promise((r) => setTimeout(r, 2)); return sockets[n - 1] }
  ;(await next(1)).drop(1006)
  ;(await next(2)).drop(1006)
  ;(await next(3)).drop(1006)
  ;(await next(4)).welcome()
  link.wait = 1 // (a welcome sets the next wait back to 1 s)
  ;(await next(4)).drop(1006)
  ;(await next(5)).welcome()
  ;(await next(5)).drop(4401)
  link.stop()
  assert.deepEqual(logs.map((l) => l.replace(/\d+ s/, 'N s')), [
    '[link] could not connect (code 1006) — trying again',
    '[link] up again after N s (3 failed tries)',
    '[link] down (code 1006)',
    '[link] up again after N s',
    '[link] down (code 4401)',
    '[link] refused (code 4401) — not again until this PC is paired anew',
  ])
  assert.ok(!logs.join('\n').includes('pld1_secret'))
})

'use strict'
// 채팅 실행의 CLI(Claude Code · Codex)가 앱의 브라우저를 쓴다 — 앱 쪽(change local-agent-browser-mcp): src/mcp/server.js · src/mcp/tools.js ·
// src/runner/tools.js · session.js · runner.js · index.js. CLI 도 서버도 없이: stdio MCP 서버를 MCP 클라이언트처럼 부르고, 서버의 API 는 보낸 것을
// 적어 두는 대역이다.
//   DB-01 서버가 이 실행에 브라우저를 허락하면(job.tools.browser) MCP 서버가 browser_* 열한 개를 더 알리고(설명은 승인 카드 · 금고 · 읽기만),
//         부르면 이 실행의 열쇠로 앱에 → 앱은 이 실행의 토큰으로 서버의 POST /api/local-agents/tools/browser 에 {tool, args} 를 그대로 보낸다.
//         페이지 사진은 MCP image 내용(image/jpeg)으로 글 뒤에 붙는다
//   DB-02 허락이 없거나 토큰이 없는 실행에는 브라우저 도구가 없다(목록에도 · 불러도) — Codex 에는 사진을 넘기지 않는다(도구 답을 글로 읽는다) ·
//         옛 서버(404)는 그렇다고 말한다
//   DB-03 Claude Code 가 묻지 않고 쓰는 도구: 브라우저 도구 전부(위험한 동작은 서버의 승인 카드가 묻는다) — 「매번 묻기」면 browser_look 만
//   DB-04 실행이 세션에 브라우저 허락을 넘기고(runner.js), 앱은 그것을 줄 수 있다고 알린다(caps liteBrowser — 도구가 있을 때만)
//   node --test test/browserTools.test.js
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const TL = require('../src/runner/tools')
const MT = require('../src/mcp/tools')
const MS = require('../src/mcp/server')
const { CliSession, allowedTools } = require('../src/runner/session')

const TMP = process.platform === 'darwin' ? '/tmp' : os.tmpdir()
const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(TMP, 'pgl-browser-tools-')))
const DATA = path.join(ROOT, 'data')
const WORK = path.join(ROOT, 'work')
const HOME = path.join(ROOT, 'home')
for (const d of [DATA, WORK, HOME]) fs.mkdirSync(d, { recursive: true })
const kids = []
const desks = []
test.after(() => {
  for (const k of kids) try { k.kill() } catch { /* gone */ }
  for (const d of desks) d.stop()
  try { fs.rmSync(ROOT, { recursive: true, force: true }) } catch { /* gone */ }
})

// a stand-in for the server's API: what it was sent; its answer (status, body)
function server(answer = () => ({ status: 200, body: { text: 'Result: ok\n\n{"els":[]}', image: 'SU1BR0U=', state: 'page', task_id: 't1' } })) {
  const calls = []
  const fetchImpl = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null
    calls.push({ url, method: opts.method || 'GET', auth: opts.headers?.Authorization, lang: opts.headers?.['X-PGL-Lang'], body })
    const r = answer(new URL(url).pathname, body)
    return { ok: r.status < 400, status: r.status, json: async () => r.body }
  }
  return { calls, fetchImpl }
}
// the stdio MCP server as an MCP client calls it
function mcp(file) {
  const p = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'mcp', 'server.js'), '--config', file], { stdio: ['pipe', 'pipe', 'pipe'] })
  kids.push(p)
  let buf = ''
  const waiting = new Map()
  p.stdout.on('data', (d) => {
    buf += d
    let n
    while ((n = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, n); buf = buf.slice(n + 1)
      const m = JSON.parse(line)
      waiting.get(m.id)?.(m); waiting.delete(m.id)
    }
  })
  let id = 0
  return {
    call: (method, params = {}) => new Promise((res) => { const i = ++id; waiting.set(i, res); p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: i, method, params })}\n`) }),
    close: () => new Promise((res) => { p.once('exit', res); p.stdin.end() }),
  }
}
const deskOf = (srv) => { const d = new TL.ToolDesk({ dataDir: DATA, server: 'http://srv.test/lite', home: HOME, fetchImpl: srv.fetchImpl }); desks.push(d); return d }
const open = (desk, o = {}) => desk.open({ stateDir: path.join(DATA, 'sessions', crypto.randomUUID()), jobId: crypto.randomUUID(), cwd: WORK, lang: 'ko', env: process.env, token: 'plt1.run-token.sig', ...o })

test('DB-01 허락된 실행: browser_* 열한 개 · 부르면 이 실행의 토큰으로 서버에 그대로 · 사진은 image 내용', async () => {
  const srv = server()
  const desk = deskOf(srv)
  const o = await open(desk, { browser: true, agent: 'claude-code' })
  assert.equal(o.browser, true)
  const conf = JSON.parse(fs.readFileSync(o.file, 'utf8'))
  assert.deepEqual(Object.keys(conf).sort(), ['browser', 'ipc', 'key', 'lang'], 'no server token in the file — only that the browser is on')
  const c = mcp(o.file)
  const init = await c.call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
  assert.match(init.result.instructions, /browser_\* tools drive the person's own Process GPT Lite browser/)
  const list = (await c.call('tools/list')).result.tools.map((t) => t.name)
  assert.deepEqual(list, [...MT.NAMES, 'browser_open', 'browser_look', 'browser_click', 'browser_type', 'browser_scroll', 'browser_fill_saved', 'browser_wait',
    'browser_ask_person', 'browser_ask_code', 'browser_save_pdf', 'browser_done'])
  // what the CLI is told of the boundaries
  const desc = Object.fromEntries(MT.BROWSER_TOOLS.map((t) => [t.name, t.description]))
  assert.match(desc.browser_open, /wait for their approval on that card/)
  assert.match(desc.browser_open, /When their words name no site, it only reads public pages/)
  assert.match(desc.browser_fill_saved, /You never see the value/)
  assert.deepEqual(MT.BROWSER_TOOLS.find((t) => t.name === 'browser_fill_saved').inputSchema.properties.field.enum, ['username', 'password'], 'no payment fields')
  // a call: through the app to the server, with the run's token — the arguments as they are (the server takes only what each action takes)
  const r = await c.call('tools/call', { name: 'browser_open', arguments: { url: 'https://shop.example/orders', purpose: '주문 확인' } })
  assert.deepEqual(r.result.content, [{ type: 'text', text: 'Result: ok\n\n{"els":[]}' }, { type: 'image', data: 'SU1BR0U=', mimeType: 'image/jpeg' }])
  assert.equal(srv.calls.length, 1)
  assert.deepEqual(srv.calls[0], { url: 'http://srv.test/lite/api/local-agents/tools/browser', method: 'POST', auth: 'Bearer plt1.run-token.sig', lang: 'ko',
    body: { tool: 'browser_open', args: { url: 'https://shop.example/orders', purpose: '주문 확인' } } })
  // the server's refusal is the CLI's answer, as an error
  const srv2 = server(() => ({ status: 200, body: { text: 'browser_open takes a web address (http or https).', isError: true, state: 'refused' } }))
  desk.fetch = srv2.fetchImpl
  const bad = await c.call('tools/call', { name: 'browser_open', arguments: { url: 'file:///etc/passwd' } })
  assert.equal(bad.result.isError, true)
  assert.equal(bad.result.content.length, 1)
  // the run ends: its key answers nothing
  desk.close(o.key)
  const after = await c.call('tools/call', { name: 'browser_look', arguments: {} })
  assert.equal(after.result.isError, true)
  await c.close()
})

test('DB-02 허락 없음 · 토큰 없음 → 브라우저 도구 없음 · Codex 는 사진 없이 · 옛 서버(404)', async () => {
  const srv = server()
  const desk = deskOf(srv)
  // not allowed by the server
  const plain = await open(desk, { browser: false })
  assert.equal(plain.browser, false)
  assert.equal(JSON.parse(fs.readFileSync(plain.file, 'utf8')).browser, undefined)
  assert.deepEqual(MS.toolsOf({}).map((t) => t.name), MT.NAMES)
  const c = mcp(plain.file)
  assert.deepEqual((await c.call('tools/list')).result.tools.map((t) => t.name), MT.NAMES)
  const no = await c.call('tools/call', { name: 'browser_open', arguments: { url: 'https://x.example' } })
  assert.equal(no.result.isError, true)
  await c.close()
  // the app's channel itself refuses it too (a CLI that calls it by name)
  const direct = await desk.call(plain.key, 'browser_open', { url: 'https://x.example' })
  assert.equal(direct.isError, true)
  assert.match(direct.text, /Unknown tool/)
  // no token: no browser either
  assert.equal((await open(desk, { browser: true, token: null })).browser, false)
  assert.equal(srv.calls.length, 0, 'nothing went to the server')
  // Codex: the page's words, no picture (it gives a tool's answer to its model as text)
  const cx = await open(desk, { browser: true, agent: 'codex' })
  const r = await desk.call(cx.key, 'browser_look', {})
  assert.equal(r.text, 'Result: ok\n\n{"els":[]}')
  assert.equal(r.image, undefined)
  const cc = await open(desk, { browser: true, agent: 'claude-code' })
  assert.equal((await desk.call(cc.key, 'browser_look', {})).image, 'SU1BR0U=')
  // a server before this change: 404 → said so
  desk.fetch = server(() => ({ status: 404, body: { error: 'not found' } })).fetchImpl
  const old = await desk.call(cc.key, 'browser_look', {})
  assert.equal(old.isError, true)
  assert.match(old.text, /아직 앱 브라우저 도구를 모르는 판/)
})

test('DB-03 묻지 않고 쓰는 도구: 브라우저 전부 — 「매번 묻기」면 browser_look 만', () => {
  const web = MT.BROWSER_NAMES
  assert.deepEqual(allowedTools({ program: {}, browser: true }, 'edits'), [...MT.NAMES, ...web])
  assert.deepEqual(allowedTools({ program: {}, browser: true }, 'auto'), [...MT.NAMES, ...web])
  assert.deepEqual(allowedTools({ program: {}, browser: true }, 'ask'), [...MT.NAMES, 'browser_look'])
  assert.deepEqual(allowedTools({ program: {} }, 'edits'), MT.NAMES)
  assert.deepEqual(allowedTools(null, 'edits'), [])
  // Claude Code's settings for the session: its permission rules
  const program = { command: process.execPath, args: ['/x/server.js', '--config', '/d/lite-tools.json'], env: { ELECTRON_RUN_AS_NODE: '1' } }
  const stateDir = path.join(DATA, 'sessions', 'args-browser')
  fs.mkdirSync(stateDir, { recursive: true })
  const S = new CliSession({ agent: 'claude-code', cwd: WORK, stateDir, tools: { program, browser: true }, pty: {}, env: {} })
  S.env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(HOME, '.claude') }
  const a = S.claudeArgs()
  assert.ok(a.args.includes('--mcp-config'), 'the app\'s MCP server through the command line — no .mcp.json in the work folder')
  assert.equal(fs.existsSync(path.join(WORK, '.mcp.json')), false)
  const allow = JSON.parse(fs.readFileSync(S.settingsFile, 'utf8')).permissions.allow
  assert.ok(allow.includes('mcp__process_gpt_lite__browser_open'))
  assert.ok(allow.includes('mcp__process_gpt_lite__browser_done'))
})

test('DB-04 실행은 브라우저 허락을 세션에 넘기고, 앱은 그것을 줄 수 있다고 알린다(liteBrowser)', async () => {
  const { Runner } = require('../src/runner/runner')
  const r = new Runner({ dataDir: path.join(ROOT, 'runner'), searchPath: '/nowhere', log: () => {} })
  let got = null
  r.openSession = (o) => { got = o; throw new Error('stop here') }
  const job = { id: crypto.randomUUID(), kind: 'chat', agent: 'claude-code', lang: 'ko', prompt: 'x', message: 'x', label: 'Claude Code' }
  const program = { command: process.execPath, args: [], env: {} }
  await r.runInteractive({ job, dir: WORK, early: [], live: [], tools: { program, browser: true } }).catch(() => null)
  assert.deepEqual(got?.tools, { program, browser: true })
  await r.runInteractive({ job: { ...job, id: crypto.randomUUID() }, dir: WORK, early: [], live: [], tools: { program, browser: false } }).catch(() => null)
  assert.deepEqual(got?.tools, { program, browser: false })
  // the hello: liteBrowser with the tools, not without
  const { createLocalRunner } = require('../src/runner')
  const hello = async (opts) => {
    const sent = []
    class WS { constructor() { this.readyState = 1; setTimeout(() => this.onopen?.(), 0) } send(t) { sent.push(JSON.parse(t)) } close() {} }
    const lr = createLocalRunner({ server: 'http://srv.test', token: 'pld1_x', dataDir: path.join(ROOT, `lr-${crypto.randomUUID()}`), prefs: () => ({ enabled: true }), WS, searchPath: '/nowhere', ...opts })
    await lr.start()
    await new Promise((res) => setTimeout(res, 20))
    lr.stop()
    return sent.find((h) => h.type === 'hello').caps
  }
  assert.equal((await hello({})).liteBrowser, true)
  assert.equal((await hello({ tools: false })).liteBrowser, false)
})

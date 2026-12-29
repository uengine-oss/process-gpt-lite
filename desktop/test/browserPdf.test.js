'use strict'
// The page the browser on this PC is on, saved as a PDF (the operation 「pdf」 — src/browser/host.js, 0.2.14, change
// browser-finish-across-pc), in a real Electron (helpers/browser-ops.js) against a made-up site on this machine. Before it only the
// server's own browser printed: a page that opens only on the person's PC could be read there and never saved. What it is: an A4 PDF from
// a hidden, shown, minimized or hidden-again window, with no print window of this PC's; the secret fields out of it; an end to a page that
// does not answer, an end to its size, and the page as it was after.
const { VISIBLE, WHY } = require('./helpers/windows')
const test = require('node:test')
const assert = require('node:assert/strict')
const { spawn, spawnSync } = require('node:child_process')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const { Parts } = require('../src/browser/protocol')

let ELECTRON = ''
try { ELECTRON = require('electron') } catch { /* not installed */ }
const skip = !ELECTRON || !fs.existsSync(ELECTRON) ? 'Electron 이 없다(npm ci)' : process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY ? '화면이 없다' : false
const PDFTOTEXT = spawnSync('pdftotext', ['-v']).error ? null : 'pdftotext'

// ---- the made-up site ----
const page = (body) => `<!doctype html><html lang="ko"><meta charset="utf-8"><title>시험</title><body>${body}`
// (what a field shows while the page is being printed, and after, written into the page: 「text」 reads it)
const WATCH = `<p id="seen">-</p><p id="after">-</p><script>
  const vis = () => [...document.querySelectorAll('.secret')].map((e) => getComputedStyle(e).visibility).join(',')
  addEventListener('beforeprint', () => { document.getElementById('seen').textContent = 'printing:' + vis() })
  addEventListener('afterprint', () => setTimeout(() => { document.getElementById('after').textContent = 'after:' + vis() + ':' + document.querySelector('.secret').getAttribute('style') }, 700))
</script>`
let other = ''
const PAGES = {
  '/': () => page('<h1>한글 문서</h1><p>브라우저에서 읽은 글입니다.</p><button onclick="this.textContent=\'눌림\'">누르기</button>'),
  '/long': () => page(`<h1>긴 문서</h1>${Array.from({ length: 200 }, (_, i) => `<p>문단 ${i + 1} 가나다라</p>`).join('')}`),
  '/secrets': () => page(`<style>input{transition:all .5s}</style><h1>결제</h1><label>아이디 <input name="id" value="person-id"></label>
    <input name="pw2" aria-label="암호 넣을 칸">
    <input class="secret" style="width: 200px; visibility: visible !important" autocomplete="cc-number" value="4111222233334444">
    <select class="secret" data-pro-secret><option>EXPIRY1229</option></select>
    <div class="secret" data-pro-secret contenteditable>EDITED-SECRET <b style="visibility:visible">INNER-SECRET</b></div>
    <iframe src="${other}/card" width="400" height="80"></iframe>
    <div style="height:3000px"></div><input class="secret" data-pro-secret value="FAR-DOWN-SECRET"><p>끝 문단</p>${WATCH}`),
  '/card': () => page('<p>다른 사이트의 칸</p><input autocomplete="cc-csc" value="FRAME-SECRET">'),
  // (a site that allows no style of a page script's: the guard's dots do not show there)
  '/strict': () => page('<p>엄격한 사이트</p><input data-pro-secret value="STRICT-SECRET">'),
  '/stuck': () => page('<p>멈출 문서</p><script>setTimeout(() => { for (;;) {} }, 1200)</script>'),
  '/slow': () => page(`<p>느린 문서</p><input class="secret" data-pro-secret value="X"><script>addEventListener('beforeprint', () => { const end = Date.now() + 3000; while (Date.now() < end) {} })</script><p id="n">0</p><button onclick="document.getElementById('n').textContent = 'visibility ' + getComputedStyle(document.querySelector('.secret')).visibility">보기</button>`),
  '/print': () => page(`<p id="did">-</p><button id="a" onclick="window.print(); document.getElementById('did').textContent = 'went on 1'">인쇄</button>
    <button id="b" onclick="document.execCommand('print'); document.getElementById('did').textContent = 'went on 2'">명령</button>
    <button id="c" onclick="const f = document.createElement('iframe'); document.body.append(f); f.contentWindow.print(); document.getElementById('did').textContent = 'went on 3'">프레임 인쇄</button>
    <button id="d" onclick="alert('안내'); document.execCommand('selectAll'); document.getElementById('did').textContent = 'went on 4 ' + String(getSelection()).length">그 밖</button>`),
}
const site = http.createServer((req, res) => {
  const p = PAGES[req.url]
  res.writeHead(p ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', ...(req.url === '/strict' ? { 'Content-Security-Policy': "default-src 'self'" } : {}) })
  res.end(p ? p() : '')
})

// ---- the browser: one operation, its reply (pieces put together) ----
const dirs = []
async function startBrowser(env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-pdf-'))
  dirs.push(dir)
  const e = { ...process.env, PGL_DESKTOP_USER_DATA: dir, ...env }
  delete e.ELECTRON_RUN_AS_NODE
  const proc = spawn(ELECTRON, [path.join(__dirname, 'helpers', 'browser-ops.js')], { env: e, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] })
  let err = ''
  proc.stderr.on('data', (d) => { err += d })
  const parts = new Parts(), wait = new Map(), logs = []
  let onWindow = null, pieces = 0, ready
  const isReady = new Promise((resolve, reject) => { ready = resolve; proc.once('exit', (c) => reject(new Error(`Electron quit (${c}): ${err.slice(-1000)}`))) })
  isReady.catch(() => {})
  proc.on('message', (raw) => {
    if (raw.type === 'browser-part') pieces++
    const m = raw.type === 'browser-part' ? parts.take(raw) : raw
    if (m?.type === 'ready') ready()
    if (m?.type === 'log') logs.push(m.line)
    if (m?.type === 'window') onWindow?.(m)
    if (m?.type === 'browser-reply') { wait.get(m.id)?.(m); wait.delete(m.id) }
  })
  let n = 0
  const ask = (op, args = {}) => new Promise((r) => { const id = `r${++n}`; wait.set(id, r); proc.send({ type: 'browser', id, op, args }) })
  const b = {
    logs, ask,
    pieces: () => pieces,
    op: async (op, args) => { const r = await ask(op, args); assert.ok(r.ok, `${op}: ${r.error}`); return r.value },
    go: async (p) => { const r = await b.op('navigate', { url: site.url + p }); assert.ok(r.ok, r.error) },
    // the element of the look whose words are these
    find: async (words) => { const l = await b.op('look'); const el = l.els.find((x) => x.text === words); assert.ok(el, `${words}: ${JSON.stringify(l.els)}`); return el.i },
    window: (what) => new Promise((r) => { onWindow = r; proc.send({ type: 'window', what }) }),
    stop: () => new Promise((r) => { if (proc.exitCode !== null || proc.signalCode !== null) return r(); proc.once('exit', r); proc.disconnect(); setTimeout(() => proc.kill('SIGKILL'), 3000).unref() }),
  }
  await isReady
  await b.op('open', { user: 'u-1' })
  await b.op('begin', {})
  return b
}
const pdfOf = (v) => {
  const buf = Buffer.from(v.data, 'base64')
  assert.equal(buf.subarray(0, 5).toString(), '%PDF-')
  assert.equal(buf.length, v.size)
  const raw = buf.toString('latin1')
  // (its words, where the machine has pdftotext — else null)
  let words = null
  // (from a file: the pdftotext of Windows machines — Xpdf's — reads no stdin)
  if (PDFTOTEXT) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-pdf-words-')), file = path.join(dir, 'page.pdf')
    dirs.push(dir)
    fs.writeFileSync(file, buf)
    const r = spawnSync(PDFTOTEXT, ['-enc', 'UTF-8', file, '-'], { maxBuffer: 64 * 1024 * 1024 })
    assert.equal(r.status, 0, String(r.stderr))
    words = r.stdout.toString('utf8')
  }
  return { pages: (raw.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, box: /\/MediaBox\s*\[([^\]]+)\]/.exec(raw)?.[1].trim().split(/\s+/).map(Number), words }
}

let b
test.before(async () => {
  if (skip) return
  await new Promise((r) => site.listen(0, '127.0.0.1', r))
  site.url = `http://127.0.0.1:${site.address().port}`
  other = `http://localhost:${site.address().port}`
  b = await startBrowser()
})
test.after(async () => {
  const showed = !VISIBLE && !!b?.logs.includes('window on screen')
  await b?.stop()
  site.close(); site.closeAllConnections?.()
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  assert.equal(showed, false, '숨은 창으로 도는 시험에서 창이 화면에 보였다')
})

test('숨은 창의 페이지가 A4 PDF 로 나온다 — 한글 그대로, 긴 페이지는 여러 쪽, 그 뒤의 읽기 · 누르기 · 그림도 그대로', { skip }, async () => {
  await b.go('/')
  const one = pdfOf(await b.op('pdf', { anything: 'ignored' }))
  assert.equal(one.pages, 1)
  assert.ok(Math.abs(one.box[2] - 595) < 2 && Math.abs(one.box[3] - 842) < 2, `A4: ${one.box}`)
  if (one.words !== null) assert.match(one.words, /한글 문서[\s\S]*브라우저에서 읽은 글입니다/)
  await b.op('click', { i: await b.find('누르기') })
  assert.match(await b.op('text'), /눌림/)
  assert.ok((await b.op('shot')).length > 1000, '모델의 그림도 그대로')
  await b.go('/long')
  const long = pdfOf(await b.op('pdf'))
  assert.ok(long.pages > 3, `${long.pages}쪽`)
  if (long.words !== null) assert.ok(long.words.includes('문단 1 가나다라') && long.words.includes('문단 200 가나다라'), '처음부터 끝까지')
  assert.ok(b.logs.some((l) => /^\[browser\] pdf ok \d+ms$/.test(l)), b.logs.join(' | '))
  assert.ok(!b.logs.some((l) => /한글 문서|긴 문서|\/long/.test(l)), '로그에는 동작 이름과 시간만')
})

test('비밀 칸의 값은 PDF 에 없다 — 화면 밖 · 다른 사이트의 프레임 · 고르는 칸 · 편집 칸 · 보관함이 채운 칸, 인쇄 뒤에는 원래대로', { skip }, async () => {
  await b.go('/strict')
  const strict = pdfOf(await b.op('pdf')).words
  if (strict !== null) assert.ok(strict.includes('엄격한 사이트') && !/STRICT-SECRET|•/.test(strict), strict)
  await b.go('/secrets')
  const look = await b.op('look')
  await b.op('fillSecret', { i: look.els.find((e) => /암호 넣을 칸/.test(JSON.stringify(e))).i, value: 'VAULT-SECRET' })
  const { words, pages } = pdfOf(await b.op('pdf'))
  assert.ok(pages > 1)
  if (words !== null) {
    assert.match(words, /결제/)
    assert.match(words, /다른 사이트의 칸/, '프레임도 인쇄된다')
    assert.match(words, /끝 문단/)
    assert.match(words, /person-id/, '비밀 아닌 칸은 그대로')
    for (const s of ['4111222233334444', 'EXPIRY1229', 'EDITED-SECRET', 'INNER-SECRET', 'FAR-DOWN-SECRET', 'FRAME-SECRET', 'VAULT-SECRET', '•']) assert.ok(!words.includes(s), `${s} 가 PDF 에 있다`)
  }
  await new Promise((r) => setTimeout(r, 1000))
  const said = await b.op('text')
  assert.match(said, /printing:hidden,hidden,hidden,hidden/, '인쇄하는 동안 가려져 있었다')
  assert.match(said, /after:visible,visible,visible,visible:width: 200px; visibility: visible !important;/, '인쇄 뒤에는 페이지가 준 모양 그대로')
})

test('이 PC 에 보인 창 · 내려 둔 창 · 보였다가 숨은 창에서도 PDF 가 나온다', { skip: skip || (VISIBLE ? false : WHY) }, async () => {
  await b.op('show', { on: true })
  await b.go('/')
  assert.equal(pdfOf(await b.op('pdf')).pages, 1, '보인 창')
  assert.equal((await b.window('minimize')).minimized, true)
  assert.equal(pdfOf(await b.op('pdf')).pages, 1, '내려 둔 창')
  await b.go('/long')
  assert.ok(pdfOf(await b.op('pdf')).pages > 3, '내려 둔 창의 새 페이지')
  await b.window('restore')
  await b.op('show', { on: false })
  assert.ok(pdfOf(await b.op('pdf')).pages > 3, '보였다가 숨은 창')
})

test('페이지의 인쇄(window.print · execCommand · 프레임의 print)는 인쇄 창을 열지도 페이지를 붙잡지도 않고, 다음 읽기에 save_pdf 를 쓰라는 한 줄', { skip }, async () => {
  await b.go('/print')
  const windows = (await b.window('wins')).windows
  for (const [name, n] of [['인쇄', 1], ['명령', 2], ['프레임 인쇄', 3]]) {
    await b.op('click', { i: await b.find(name) })
    const l = await b.op('look')
    assert.match(l.text, new RegExp(`went on ${n}`), `${name}: 페이지는 이어진다`)
    assert.equal(l.text.match(/\[dialog\] print: .*save_pdf/g)?.length, 1, `${name}: ${l.text}`)
  }
  assert.doesNotMatch((await b.op('look')).text, /\[dialog\]/, '한 번 말하면 끝')
  assert.equal((await b.window('wins')).windows, windows)
  await b.op('click', { i: await b.find('그 밖') })
  const l = await b.op('look')
  assert.match(l.text, /went on 4 [1-9]/, '다른 execCommand 는 그대로')
  assert.match(l.text, /\[dialog\] alert: 안내/)
  assert.equal(pdfOf(await b.op('pdf')).pages, 1)
})

test('인쇄가 끝나지 않으면 pdf-timeout — 느린 페이지는 그 뒤 원래대로 이어지고, 멈춘 페이지는 새 탭에서 다시 된다', { skip }, async () => {
  await b.op('open', { user: 'u-1', step: { pdfMs: 1000 } })
  await b.go('/slow')
  const t0 = Date.now()
  const slow = await b.ask('pdf')
  assert.deepEqual([slow.ok, slow.code], [false, 'pdf-timeout'], slow.error)
  assert.ok(Date.now() - t0 < 4000, `${Date.now() - t0}ms`)
  await new Promise((r) => setTimeout(r, 3000))
  await b.op('click', { i: await b.find('보기') })
  assert.match(await b.op('text'), /visibility visible/, '가린 칸은 다시 보인다')
  await b.op('open', { user: 'u-1', step: { pdfMs: 45000 } })
  await b.go('/stuck')
  await new Promise((r) => setTimeout(r, 1500))
  const t1 = Date.now()
  const stuck = await b.ask('pdf')
  assert.deepEqual([stuck.ok, stuck.code], [false, 'pdf-timeout'], stuck.error)
  assert.ok(Date.now() - t1 < 10_000, `${Date.now() - t1}ms`)
  await b.op('healthy')
  await b.go('/')
  assert.equal(pdfOf(await b.op('pdf')).pages, 1)
})

test('한도를 넘는 PDF 는 pdf-too-large', { skip }, async () => {
  const small = await startBrowser({ PGL_BROWSER_MAX_DOWNLOAD: '2000' })
  try {
    await small.go('/long')
    const r = await small.ask('pdf')
    assert.deepEqual([r.ok, r.code], [false, 'pdf-too-large'], r.error)
  } finally { await small.stop() }
})

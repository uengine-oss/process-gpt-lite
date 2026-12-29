'use strict'
// The desktop app's browser on its own, for tests (server/test/browserDriver.test.js · browser-local.test.js): an Electron main process
// with the app's local runner — its link to a test server, with this PC's browser (src/browser/host.js) — and no window of the app.
//   env -u ELECTRON_RUN_AS_NODE desktop/node_modules/.bin/electron desktop/test/helpers/browser-host.js
//   PGL_TEST_SERVER   the server's address (http://127.0.0.1:<port>) · PGL_TEST_TOKEN  a device token it issued
//   PGL_DESKTOP_USER_DATA  a folder of its own (the browser's profile lives there) · PGL_TEST_DEVICE  the device's name
//   PGL_TEST_BROWSER_PREF  this PC's browser setting ('own' · 'all' · 'off') · PGL_BROWSER_MAX_DOWNLOAD  a smaller download cap (bytes)
//   PGL_TEST_DOWNLOADS  the folder standing in for this PC's Downloads · PGL_TEST_AUTH_ORIGINS  the server's sign-in origin(s), comma-separated
// It prints 「ready <user id>」 once the server welcomed it, and quits when its parent goes (stdin closes).
const { app } = require('electron')
const path = require('node:path')
const { createLocalRunner } = require('../../src/runner')
const { createBrowserHost } = require('../../src/browser/host')
const { watchWindows } = require('./windows')

if (process.env.PGL_DESKTOP_USER_DATA) app.setPath('userData', path.resolve(process.env.PGL_DESKTOP_USER_DATA))
// (a download the person starts in the shown window between tasks goes to this folder — never the real Downloads in a test)
if (process.env.PGL_TEST_DOWNLOADS) app.setPath('downloads', path.resolve(process.env.PGL_TEST_DOWNLOADS))
// (as the app: no "Electron" in the user agent — src/main.js)
app.userAgentFallback = app.userAgentFallback.replace(/ Electron\/\S+/, '').replace(/ process-gpt-lite-desktop\/\S+/i, '')
app.on('window-all-closed', () => {})
watchWindows(app, (line) => console.log(line))
const log = process.env.PGL_TEST_LOG === '1' ? (...a) => console.log(...a) : () => {}

// (names of made-up sites that stand on this machine: a test's own, never the app's)
if (process.env.PGL_TEST_HOSTS) app.commandLine.appendSwitch('host-resolver-rules', process.env.PGL_TEST_HOSTS)
app.whenReady().then(async () => {
  try { app.dock?.hide() } catch { /* not a Mac */ }
  // (as the app's: never the server it is linked to, nor PGL_TEST_AUTH_ORIGINS — its sign-in; a refused window shown here is noted)
  const authOrigins = String(process.env.PGL_TEST_AUTH_ORIGINS || '').split(',').filter(Boolean)
  const host = createBrowserHost({ electron: require('electron'), log, appServer: () => ({ server: process.env.PGL_TEST_SERVER, authOrigins }),
    notice: (n) => { (global.__pglBrowserNotices ||= []).push({ origin: n.origin }) } })
  const r = createLocalRunner({
    server: process.env.PGL_TEST_SERVER, token: process.env.PGL_TEST_TOKEN, dataDir: path.join(app.getPath('userData'), 'local-agents'),
    device: { name: process.env.PGL_TEST_DEVICE || 'Test PC', platform: process.platform, appVersion: '0.2.3' },
    // (runs no CLI job — none is ever sent in these tests; PGL_TEST_BROWSER_PREF: this PC's 「브라우저 작업은 내 PC에서」, 'own' by default)
    prefs: () => ({ enabled: true, ask: false, browser: process.env.PGL_TEST_BROWSER_PREF || 'own' }), ask: async () => false, log, mode: 'headless', browser: host,
  })
  let said = false
  r.link.on('welcome', (m) => { if (!said) { said = true; console.log(`ready ${m.user?.id || ''}`) } })
  r.link.on('refused', (x) => console.log(`refused ${x.code}`))
  await r.start()
  // (the shown window — 「이 PC에서 보기」 — tells the test it is there)
  global.__pglHost = host
})
process.stdin.on('end', () => app.exit(0))
// (a line on stdin does to the window of the tab the work is in what the person does on this PC — 「minimize」 · 「restore」 — and says so:
// 「window minimized」 · 「window restored」 — server/test/browserDriver.test.js, 2026-12-02: a window shown here and minimized draws nothing.
// And (2026-12-02, measuring the live view): 「cover」 · 「uncover」 — another app's opaque window over it, the whole of it, and gone again;
// 「hide-app」 · 「show-app」 — the app hidden (⌘H) and back; 「state」 — nothing done. These say 「window <what>: ok (visible=… minimized=…)」.)
let lines = '', cover = null
const said = (w) => `(visible=${w.isVisible()} minimized=${w.isMinimized()})`
process.stdin.on('data', (d) => {
  lines += d
  for (let i; (i = lines.indexOf('\n')) >= 0;) {
    const line = lines.slice(0, i).trim()
    lines = lines.slice(i + 1)
    // (2026-12-14, change browser-learn-from-pc-view: 「hand <x> <y>」 — the person presses the left button at that point of the shown window
    // by hand, as the system sends it (not the debugger's input: host.js hand); 「keys <text>」 — they type that text there, key by key)
    const hand = /^hand (\d+) (\d+)$/.exec(line), keys = /^keys (.+)$/.exec(line)
    if (!hand && !keys && !['minimize', 'restore', 'cover', 'uncover', 'hide-app', 'show-app', 'state'].includes(line)) continue
    const w = global.__pglHost?.state.active?.win
    if (!w || w.isDestroyed()) { console.log(`window ${line}: none`); continue }
    if (hand) {
      const [x, y] = [Number(hand[1]), Number(hand[2])]
      w.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
      w.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
      setTimeout(() => console.log(`window ${line}: ok ${said(w)}`), 400)
      continue
    }
    if (keys) {
      for (const ch of keys[1]) w.webContents.sendInputEvent({ type: 'char', keyCode: ch })
      setTimeout(() => console.log(`window ${line}: ok ${said(w)}`), 200)
      continue
    }
    if (line === 'minimize' || line === 'restore') {
      if (line === 'minimize') w.minimize()
      else w.restore()
      console.log(`window ${line}d`)
      continue
    }
    if (line === 'cover') {
      const { BrowserWindow } = require('electron')
      try { cover?.destroy() } catch { /* gone */ }
      cover = new BrowserWindow({ ...w.getBounds(), frame: false, alwaysOnTop: true, focusable: false, backgroundColor: '#202020', show: true })
      cover.setAlwaysOnTop(true, 'floating')
    }
    if (line === 'uncover') { try { cover?.destroy() } catch { /* gone */ } cover = null }
    if (line === 'hide-app') app.hide()
    if (line === 'show-app') app.show()
    // (the system tells the window what changed a moment later)
    setTimeout(() => console.log(`window ${line}: ok ${w.isDestroyed() ? '(gone)' : said(w)}`), line === 'state' ? 0 : 400)
  }
})
process.stdin.resume()

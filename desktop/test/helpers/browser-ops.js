'use strict'
// The desktop app's browser on its own in a real Electron, for browserPdf.test.js: the named operations (src/browser/protocol.js) over the
// process's IPC channel instead of a server's link — {type:'browser', …} in, replies · events out; {type:'window', what} does to the
// window of the tab the work is in what the person does on this PC ('minimize' · 'restore' · 'wins': nothing, how many windows there are).
//   PGL_DESKTOP_USER_DATA  a folder of its own · PGL_BROWSER_MAX_DOWNLOAD  a smaller cap (bytes)
const { app, BrowserWindow } = require('electron')
const { BrowserService } = require('../../src/browser/protocol')
const { createBrowserHost } = require('../../src/browser/host')
const { watchWindows } = require('./windows')

app.setPath('userData', process.env.PGL_DESKTOP_USER_DATA)
app.on('window-all-closed', () => {})
const send = (m) => { if (process.connected) process.send(m); return true }
watchWindows(app, (line) => send({ type: 'log', line }))
app.whenReady().then(() => {
  try { app.dock?.hide() } catch { /* not a Mac */ }
  const log = (...a) => send({ type: 'log', line: a.join(' ') })
  const host = createBrowserHost({ electron: require('electron'), log })
  const svc = new BrowserService({ driver: host, send, user: () => ({ id: 'u-1' }), log })
  process.on('message', (m) => {
    if (m.type !== 'window') { svc.handle(m); return }
    const w = host.state.active?.win
    if (m.what === 'minimize') w.minimize()
    if (m.what === 'restore') w.restore()
    setTimeout(() => send({ type: 'window', visible: w.isVisible(), minimized: w.isMinimized(), windows: BrowserWindow.getAllWindows().length }), m.what === 'wins' ? 0 : 700)
  })
  send({ type: 'ready' })
})
process.on('disconnect', () => app.exit(0))

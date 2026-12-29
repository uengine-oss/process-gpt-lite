'use strict'
// The browser's windows in a test's own Electron (browser-host.js · browser-ops.js). A plain run shows none: a test that needs a window on
// the screen (「이 PC에서 보기」 · minimize · a press by hand) runs only with PGL_TEST_VISIBLE_WINDOWS=1, and says so when it is skipped.
// Here a window that comes on the screen is told to log (「window on screen」 — a plain run's test fails on it), and with the variable the
// windows come without taking the keyboard from the person at this machine. The app's own code (src/browser/host.js) is as it is.
const VISIBLE = process.env.PGL_TEST_VISIBLE_WINDOWS === '1'
function watchWindows(app, log) {
  app.on('browser-window-created', (_e, w) => {
    w.on('show', () => log('window on screen'))
    if (!VISIBLE) return
    w.show = () => w.showInactive()
    w.focus = () => {}
  })
}
module.exports = { VISIBLE, WHY: '보이는 창이 필요해 건너뜀 — PGL_TEST_VISIBLE_WINDOWS=1 로 돌린다', watchWindows }

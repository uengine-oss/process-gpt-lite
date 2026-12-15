'use strict'
// Process GPT Lite desktop: one window around a Lite server the person chooses once (a company address such as
// https://acme.process-gpt.io/lite, or a local install such as http://localhost:18080). Nothing of Lite is bundled:
// the window shows the server's own web app, signed in the web app's own way (email code, Google).
//
// The window has no title bar of its own, like our other desktop apps (Ontological Studio, Robo Architect), and no
// band either: the web app's sky runs up to the window's top edge (2026-11-24 decision — seamless first; a solid band
// in the sky's colour or a white/black one only as fallbacks). macOS keeps its traffic lights inside the app's top
// bar; Windows and Linux draw the caption buttons over its right end, on a transparent overlay ('seamless') or, with
// settings titleBar: 'sky', on the colour the page shows there. The preload marks the page (html.pgl-desktop + the
// room those buttons take) and the web app's src/styles/desktop.css makes its top bar the drag strip and steps around
// the buttons.

// A Claude Code hook of a local run (runner/session.js · runner/hook.js) runs this same binary as its node: `<app> --pgl-hook <Event> <file>`
// appends the event and quits here — before anything of the app (no window, no single-instance lock, so the running app never hears of it)
const HOOK_AT = process.argv.indexOf('--pgl-hook')
if (HOOK_AT > 0) require('./runner/hook').run(process.argv.slice(HOOK_AT + 1))

const { app, BrowserWindow, Menu, ipcMain, shell, session, net, screen, clipboard, desktopCapturer, safeStorage, dialog } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const settings = require('./settings')
const server = require('./server')
const policy = require('./policy')
const downloads = require('./downloads')
const menu = require('./menu')
const { createLocalRunner } = require('./runner')
const { uploadQuestion } = require('./runner/sync')
const CLIS = require('./runner/clis')
const { createBrowserHost } = require('./browser/host')
const { createTrayBadge } = require('./tray')
const { createLogFile } = require('./logFile')
const { createLocalTerm, requestGrant } = require('./localTerm')

const MAC = process.platform === 'darwin'
const DEV = !app.isPackaged || process.env.PGL_DESKTOP_DEV === '1'
const PAGES = path.join(__dirname, 'pages')
const PAGES_URL = pathToFileURL(PAGES).href + '/'
// macOS: the traffic lights centred on the web app's 68px top bar; three 14px buttons 23px apart (macOS 26)
const LIGHTS = { x: 20, y: 27 }
const LIGHTS_END = LIGHTS.x + 60
// Windows · Linux: the caption buttons (three 46px) drawn over the page's top right
const CAPTION = { width: 138, height: 40 }
// before the page paints (no white flash): the top of the web app's sky, by the theme it last had (src/sky/palette.js)
const SKY_TOP = { dark: '#0a0f24', light: '#4670ad' }
const skyTop = () => SKY_TOP[settings.get().theme === 'light' ? 'light' : 'dark']
const SYMBOL = { dark: '#f5f5f7', light: '#1d1d1f' }

// a separate profile for tests and side-by-side runs (also keeps the single-instance lock apart — and its log: <profile>/logs)
if (process.env.PGL_DESKTOP_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.PGL_DESKTOP_USER_DATA))
  try { app.setAppLogsPath(path.join(app.getPath('userData'), 'logs')) } catch { /* the default logs folder then */ }
}
// A plain Chrome user agent: Google refuses its sign-in page to agents that name an embedded framework
app.userAgentFallback = app.userAgentFallback
  .replace(/ Electron\/\S+/, '')
  .replace(new RegExp(` ${app.getName().replace(/[^\w.-]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\/\\S+`), '')
  .replace(/ process-gpt-lite-desktop\/\S+/i, '')

let win = null
let lastFailure = null // what the offline page shows
let trayBadge = null // the tray icon and the count of Home cards waiting (tray.js) — made in start()

// ---------- single instance ----------
// (a hook run — above — has left already; never ask for the lock from it: the running app would bring its window up)
if (HOOK_AT > 0) {
  app.exit(0)
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return createWindow()
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })
  app.whenReady().then(start)
  app.on('window-all-closed', () => { if (!MAC) app.quit() })
  app.on('activate', () => { if (!win && app.isReady()) createWindow() })
}

function start() {
  settings.init(app.getPath('userData'), safeStorage)
  runnerLog(`[app] start ${app.getVersion()} ${process.platform} ${process.arch} · electron ${process.versions.electron}${app.isPackaged ? '' : ' · not packaged'}${settings.get().server ? ` · server ${settings.get().server}` : ''}`)
  // (tests only — an app that is not packaged: as on a computer whose keychain cannot be used — the page keeps its sign-in itself)
  if (!app.isPackaged && process.env.PGL_DESKTOP_NO_SEAL === '1') settings.setNoSeal(true)
  if (!settings.get().lang) settings.set({ lang: /^ko\b/i.test(app.getLocale()) ? 'ko' : 'en' })
  app.setAboutPanelOptions({ applicationName: 'Process GPT Lite', applicationVersion: app.getVersion(), copyright: '© uEngine' })
  if (MAC && !app.isPackaged) { try { app.dock.setIcon(path.join(__dirname, '..', 'build', 'icon.png')) } catch { /* no icon yet */ } }
  setupSession(session.defaultSession)
  buildMenu()
  createWindow()
  startTray()
  startRunner()
  // the server's Supabase sign-in address may change (or was never read): ask again quietly — added to the ones seen before, never
  // put in their place (a server that has just started may not say it yet)
  const s = settings.get().server
  if (s) server.check(s, { fetch: net.fetch, ...(settings.gate() || {}) }).then((r) => { if (r.ok && r.server === s) settings.noteAuthOrigins(s, r.authOrigins, r.appOrigins) }).catch(() => {})
}

// ---------- the window ----------
function insets() {
  // [left, right]: the room the window's own buttons take at the top of the page
  return MAC ? [LIGHTS_END, 0] : [0, CAPTION.width]
}

function mainPrefs() {
  return {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    devTools: DEV,
    spellcheck: true,
    additionalArguments: [`--pgl-insets=${insets().join(',')}`, `--pgl-version=${app.getVersion()}`],
  }
}
// windows the page opens on the server's other addresses (a file it shows, 원본 받기 — policy.windowFor 'child'): an ordinary framed
// window, no preload
const childPrefs = () => ({ contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, devTools: DEV })

function restoreBounds(saved) {
  const def = { width: 1280, height: 820 }
  if (!saved || !(saved.width > 0) || !(saved.height > 0)) return def
  const b = { x: saved.x, y: saved.y, width: Math.max(400, saved.width), height: Math.max(560, saved.height) }
  if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return { width: b.width, height: b.height }
  // only where a screen still is (a monitor unplugged since): at least 100×60 of it on some display
  const seen = screen.getAllDisplays().some(({ workArea: a }) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) >= 100 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) >= 60)
  return seen ? b : { width: b.width, height: b.height }
}

function createWindow() {
  const saved = settings.get().window
  win = new BrowserWindow({
    ...restoreBounds(saved),
    minWidth: 400,
    minHeight: 560,
    show: false,
    title: 'Process GPT Lite',
    backgroundColor: skyTop(),
    titleBarStyle: 'hidden',
    ...(MAC
      ? { trafficLightPosition: LIGHTS }
      : { titleBarOverlay: overlay(settings.get().theme) }),
    webPreferences: mainPrefs(),
  })
  if (saved?.maximized) win.maximize()
  win.once('ready-to-show', () => win.show())
  // Windows: the taskbar button's count goes on once the button is there (a window made again on macOS: the same count)
  win.on('show', () => trayBadge?.refresh())
  // (a page that never gets ready — a server that does not answer at all — still shows the window)
  setTimeout(() => { if (win && !win.isDestroyed() && !win.isVisible()) win.show() }, 4000)

  const wc = win.webContents
  guard(wc)
  // (this PC's log — logFile.js: the app's own page ending or hanging, for afterwards)
  wc.on('render-process-gone', (_e, d) => runnerLog(`[app] window page process gone: ${String(d?.reason || 'unknown').slice(0, 30)}${Number.isFinite(d?.exitCode) ? ` (exit ${d.exitCode})` : ''}`))
  wc.on('unresponsive', () => runnerLog('[app] window page not responding'))
  wc.on('responsive', () => runnerLog('[app] window page responding again'))
  // (a new document: its router listens again once the web app has started — showInWindow)
  wc.on('did-start-navigation', (e, url, inPlace, isMain) => {
    if ((e?.isMainFrame ?? isMain) && !(e?.isSameDocument ?? inPlace)) navListening = false
  })
  for (const [ev, on] of [['enter-full-screen', true], ['leave-full-screen', false]]) win.on(ev, () => wc.send('pgl:fullscreen', on))
  wc.on('did-finish-load', () => {
    if (win.isFullScreen()) wc.send('pgl:fullscreen', true)
    if (isServerPage(wc.getURL())) readLang(wc)
  })
  wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    // -3: a navigation replaced by another (not a failure)
    if (!isMainFrame || code === -3 || url.startsWith(PAGES_URL)) return
    showOffline({ url, code, desc })
  })
  wc.on('did-navigate', (_e, url, status, statusText) => {
    // a gateway in front of the server answering for it (502 · 503 · 504), or a tunnel's gate refusing
    if (isServerPage(url) && (status >= 500 || status === 401)) showOffline({ url, code: status, desc: statusText, http: true })
  })

  let timer = null
  const remember = () => { clearTimeout(timer); timer = setTimeout(saveWindow, 400) }
  win.on('resize', remember)
  win.on('move', remember)
  win.on('close', saveWindow)
  win.on('closed', () => {
    win = null
    // (the browser on this PC keeps hidden windows of its own: they do not hold the app open — browser/host.js)
    if (!MAC && BrowserWindow.getAllWindows().every((w) => w.pglBrowser)) app.quit()
  })

  if (settings.get().server) loadServer()
  else showSetup()
  return win
}

function saveWindow() {
  if (!win || win.isDestroyed()) return
  const b = win.isFullScreen() ? (settings.get().window || {}) : win.getNormalBounds()
  settings.set({ window: { x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() } })
}

const serverUrl = () => settings.get().server || ''
// (appOrigins: the server's own addresses by its own account — only the agent browser's rules read them, browser/host.js)
const ctx = () => ({ server: serverUrl(), authOrigins: settings.get().authOrigins || [], appOrigins: settings.get().appOrigins || [] })
const isServerPage = (url) => !!serverUrl() && policy.kind(url, ctx()) === 'app' && !String(url).startsWith('about:')

function loadServer(sub = '/chat') {
  if (!win) return
  const s = serverUrl()
  if (!s) return showSetup()
  lastFailure = null
  win.loadURL(s + sub).catch(() => { /* did-fail-load shows the offline page */ })
}
// the local pages draw the same sky as the web app, in the theme it last had
const pageQuery = () => ({ query: { theme: settings.get().theme === 'light' ? 'light' : 'dark', lang: settings.get().lang === 'en' ? 'en' : 'ko' } })
function showSetup() { if (win) win.loadFile(path.join(PAGES, 'setup.html'), pageQuery()) }
function showOffline(f) {
  lastFailure = { url: f.url || serverUrl(), code: f.code, desc: f.desc || '', http: !!f.http }
  if (win) win.loadFile(path.join(PAGES, 'offline.html'), pageQuery())
}

// the web app's language (html lang) for the menu
function readLang(wc) {
  wc.executeJavaScript('document.documentElement.lang', true).then((l) => {
    const lang = l === 'en' ? 'en' : 'ko'
    if (lang !== settings.get().lang) { settings.set({ lang }); buildMenu() }
  }).catch(() => {})
}

// ---------- where pages may go ----------
function openExternal(url) {
  if (!policy.openable(url)) return
  // tests: record instead of opening a browser
  if (process.env.PGL_DESKTOP_EXTERNAL === 'log') { (global.__pglExternal ||= []).push(url); return }
  shell.openExternal(url).catch(() => {})
}

function guard(wc) {
  const onNav = (e, url, _inPlace, isMainFrame) => {
    // (frames inside the page — the office editor, an embedded video — go where they go)
    if (e?.isMainFrame === false || isMainFrame === false) return
    const target = e?.url || url
    const k = policy.kind(target, ctx())
    // the app's own local pages (setup, offline) are loaded by this process, never by a page
    if (k === 'app' || k === 'auth') return
    e.preventDefault()
    if (k === 'external') openExternal(target)
  }
  wc.on('will-navigate', onNav)
  wc.on('will-redirect', onNav)
  wc.on('will-attach-webview', (e) => e.preventDefault())
  wc.setWindowOpenHandler(({ url }) => {
    const w = policy.windowFor(url, ctx())
    if (w === 'child') {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 1100, height: 800, backgroundColor: '#ffffff', autoHideMenuBar: true, webPreferences: childPrefs() } }
    }
    // a screen of the web app (a link in the chat to a project, a folder): this window goes there by the web app's own router (nothing
    // reloads — a meeting, an open document, a reply on its way stay); a new window would have no bridge to the sign-in the app keeps
    if (w === 'main') showInWindow(url)
    if (w === 'outside') openExternal(url)
    return { action: 'deny' }
  })
  wc.on('did-create-window', (child) => guard(child.webContents))
  wc.on('context-menu', (_e, p) => contextMenu(wc, p))
}

// the web app's screen at url, in the app's window: its router goes there (pgl:navigate — preload onNavigate); a window that does not show
// the web app now (the setup or offline page) loads it
// - the window shows one of the web app's screens and its router listens (pgl:navigate:listening — preload onNavigate): it goes there
// - it shows one and the router does not listen yet (the page is still starting): it goes there once it does — or, when it has not
//   within NAV_WAIT_MS (a web app too old to listen), the window loads the address
// - it shows anything else (the setup or offline page, ProcessGPT's own pages at the origin's root, a file): the window loads the address
// Never the web app's sign-in return page (/auth/…).
let navListening = false
let navPending = null // { to, url, timer }
const NAV_WAIT_MS = 3000
function showInWindow(url) {
  if (!win || win.isDestroyed()) createWindow()
  let to = ''
  try {
    const u = new URL(url), root = new URL(serverUrl()).pathname.replace(/\/+$/, '')
    to = `${u.pathname.slice(root.length) || '/'}${u.search}${u.hash}`
  } catch { return }
  if (/^\/auth(\/|$|\?|#)/.test(to) || policy.windowFor(url, ctx()) !== 'main') return
  const wc = win.webContents
  clearTimeout(navPending?.timer)
  navPending = null
  if (policy.windowFor(wc.getURL(), ctx()) !== 'main') win.loadURL(url).catch(() => { /* did-fail-load shows the offline page */ })
  else if (navListening) wc.send('pgl:navigate', to)
  else {
    navPending = { to, url, timer: setTimeout(() => { if (navPending?.url === url) { navPending = null; win?.loadURL(url).catch(() => {}) } }, NAV_WAIT_MS) }
  }
  if (win.isMinimized()) win.restore()
  win.focus()
}
ipcMain.on('pgl:navigate:listening', (e) => {
  if (!fromServerPage(e) || e.senderFrame !== e.sender.mainFrame) return
  navListening = true
  if (!navPending) return
  clearTimeout(navPending.timer)
  e.sender.send('pgl:navigate', navPending.to)
  navPending = null
})
// (tests — an app that is not packaged, PGL_DESKTOP_EXTERNAL=log: what a link to a screen does, from the main process)
if (!app.isPackaged && process.env.PGL_DESKTOP_EXTERNAL === 'log') global.__pglShowInWindow = (u) => showInWindow(u)

// what a right click offers where the page does not handle it: editing, copying, a link
function contextMenu(wc, p) {
  const t = menu.strings(settings.get().lang)
  const items = []
  if (p.isEditable) {
    items.push({ label: t.undo, role: 'undo', enabled: p.editFlags.canUndo }, { label: t.redo, role: 'redo', enabled: p.editFlags.canRedo }, { type: 'separator' },
      { label: t.cut, role: 'cut', enabled: p.editFlags.canCut }, { label: t.copy, role: 'copy', enabled: p.editFlags.canCopy },
      { label: t.paste, role: 'paste', enabled: p.editFlags.canPaste }, { label: t.selectAll, role: 'selectAll' })
  } else if (p.selectionText) {
    items.push({ label: t.copy, role: 'copy' })
  }
  if (p.linkURL && /^https?:/i.test(p.linkURL)) {
    if (items.length) items.push({ type: 'separator' })
    const ko = settings.get().lang !== 'en'
    items.push({ label: ko ? '링크를 브라우저에서 열기' : 'Open Link in Browser', click: () => openExternal(p.linkURL) },
      { label: ko ? '링크 주소 복사' : 'Copy Link Address', click: () => clipboard.writeText(p.linkURL) })
  }
  if (items.length) Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(wc) || undefined })
}

// ---------- session: permissions, downloads, screen sharing ----------
const ALLOWED = new Set(['notifications', 'media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'speaker-selection'])
function setupSession(ses) {
  const fromServer = (url) => !!url && policy.kind(url, ctx()) === 'app'
  ses.setPermissionRequestHandler((_wc, permission, cb, details) => {
    // a mail or phone link the navigation guard did not see: handed to the system here, never by Chromium itself
    if (permission === 'openExternal') { if (fromServer(details.requestingUrl)) openExternal(details.externalURL); return cb(false) }
    cb(ALLOWED.has(permission) && fromServer(details.requestingUrl))
  })
  ses.setPermissionCheckHandler((_wc, permission, origin) => ALLOWED.has(permission) && fromServer(origin))
  // a window opened only to download a file (원본 받기) stays empty: close it once the download starts
  ses.on('will-download', (_e, item, wc) => {
    // the page's 「내려받기」 (spec file-download): straight into Downloads under the page's name, as a browser does — Electron would ask
    // with a save dialog; on a Mac the Downloads stack in the Dock bounces when it is there. Only the chosen server's own (a blob: it made,
    // its routes): anything else keeps the dialog
    if (!item.getSavePath() && downloads.quietSave(item.getURL(), ctx())) {
      try { item.setSavePath(downloads.savePathFor(app.getPath('downloads'), item.getFilename(), require('node:fs').existsSync)) } catch { /* the system's dialog then */ }
      item.once('done', (_ev, state) => { if (state === 'completed' && process.platform === 'darwin') try { app.dock?.downloadFinished?.(item.getSavePath()) } catch { /* no Dock */ } })
    }
    const w = wc && BrowserWindow.fromWebContents(wc)
    if (w && w !== win && (!wc.getURL() || wc.getURL() === 'about:blank')) setTimeout(() => { if (!w.isDestroyed()) w.close() }, 200)
  })
  // meetings' 화면 공유 (getDisplayMedia): the system's own picker where there is one (macOS 15+), else the first screen
  ses.setDisplayMediaRequestHandler((request, cb) => {
    if (!fromServer(request.securityOrigin || request.frame?.url)) return cb({})
    desktopCapturer.getSources({ types: ['screen'] }).then((s) => cb(s[0] ? { video: s[0] } : {})).catch(() => cb({}))
  }, { useSystemPicker: true })
}

// a server behind a basic-auth gate (a tunnel): answered from the setup page's pair, once per request
app.on('login', (e, wc, details, info, cb) => {
  // (only the app's own window: the browser the server's agent drives here has a session of its own and never gets the pair)
  const mainSession = !!wc && !wc.isDestroyed?.() && wc.session === session.defaultSession
  if (!policy.answersGate({ mainSession, isProxy: info.isProxy, url: details.url, server: serverUrl() })) return
  const g = settings.gate()
  e.preventDefault()
  if (g && !(details.firstAuthAttempt === false)) cb(g.user, g.pass)
  else cb()
})

// ---------- menu ----------
function buildMenu() {
  const nav = (fn) => () => { const wc = win?.webContents; if (wc) fn(wc) }
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu.template({
    lang: settings.get().lang,
    mac: MAC,
    dev: DEV,
    server: serverUrl(),
    h: {
      changeServer: () => { if (!win) createWindow(); showSetup() },
      // on the offline page a reload is a retry
      reload: nav((wc) => (wc.getURL().startsWith(PAGES_URL) ? (lastFailure ? loadServer() : wc.reload()) : wc.reload())),
      forceReload: nav((wc) => (wc.getURL().startsWith(PAGES_URL) ? (lastFailure ? loadServer() : wc.reload()) : wc.reloadIgnoringCache())),
      back: nav((wc) => { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack() }),
      forward: nav((wc) => { if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward() }),
      open: (sub) => { if (!win) createWindow(); else loadServer(sub) },
      openInBrowser: nav((wc) => openExternal(isServerPage(wc.getURL()) ? wc.getURL() : serverUrl())),
      // 「로그 폴더 열기」: the folder with desktop.log (logFile.js) in Finder · Explorer — made first, so there is a folder to show
      openLogs: () => { const dir = desktopLog().dir; try { require('node:fs').mkdirSync(dir, { recursive: true }) } catch { /* shown or not */ } shell.openPath(dir).catch(() => {}) },
    },
  })))
  // (the tray's words follow the same language)
  trayBadge?.refresh()
}

// ---------- the local pages (setup, offline) ----------
const fromLocalPage = (e) => String(e.senderFrame?.url || '').startsWith(PAGES_URL)

ipcMain.handle('pgl:state', (e) => {
  if (!fromLocalPage(e)) return null
  const s = settings.get()
  const g = settings.gate()
  return {
    lang: s.lang || 'ko',
    platform: process.platform,
    version: app.getVersion(),
    server: s.server || '',
    recent: s.recent || [],
    gateUser: g?.user || '',
    hasGatePass: !!g?.pass,
    failure: lastFailure,
    localDefault: 'http://localhost:18080',
  }
})

ipcMain.handle('pgl:connect', async (e, v) => {
  if (!fromLocalPage(e)) return { ok: false, reason: 'denied' }
  const input = String(v?.url || '').slice(0, 2000)
  const user = String(v?.user || '').slice(0, 200)
  // an empty password with the same user keeps the one saved before
  const old = settings.gate()
  const pass = v?.pass ? String(v.pass).slice(0, 500) : (old && old.user === user ? old.pass : '')
  const r = await server.check(input, { fetch: net.fetch, user, pass })
  if (!r.ok) return r
  settings.useServer(r.server, r.authOrigins, r.appOrigins)
  settings.setGate(user, pass)
  // the count was the last server's (its page sends its own once it loads)
  trayBadge?.set(0)
  buildMenu()
  loadServer()
  // the local runner follows the server (a pairing is per server)
  startRunner()
  return r
})

ipcMain.on('pgl:cancel', (e) => { if (fromLocalPage(e) && serverUrl()) loadServer() })
ipcMain.on('pgl:retry', async (e, quiet) => {
  if (!fromLocalPage(e)) return
  if (quiet && !(await server.check(serverUrl(), { fetch: net.fetch, timeout: 5000, ...(settings.gate() || {}) })).ok) return
  // back where it failed (a page of the app), else the chat
  const u = lastFailure?.url
  if (u && isServerPage(u) && win) { lastFailure = null; win.loadURL(u).catch(() => {}) } else loadServer()
})
ipcMain.on('pgl:change-server', (e) => { if (fromLocalPage(e)) showSetup() })

// the web app's theme (light by day, dark by night — src/stores/sky.js): remembered for the next start's background,
// and on Windows · Linux the caption buttons' symbols follow it
function overlay(theme, color) {
  const t = theme === 'light' ? 'light' : 'dark'
  return { color: color || '#00000000', symbolColor: SYMBOL[t], height: CAPTION.height }
}
ipcMain.on('pgl:theme', (e, theme) => {
  if (!win || e.sender !== win.webContents || !['light', 'dark'].includes(theme)) return
  if (theme !== settings.get().theme) settings.set({ theme })
  win.setBackgroundColor(skyTop())
  if (!MAC) paintOverlay()
})
// 'seamless' (default): a transparent overlay, the sky shows through. 'sky' (desktop-settings.json titleBar: "sky", where an
// overlay cannot be transparent): a solid band in the colour the page shows beside the buttons, read every minute
let sampler = null
function paintOverlay() {
  if (!win || win.isDestroyed()) return
  const theme = settings.get().theme
  if (settings.get().titleBar !== 'sky') { try { win.setTitleBarOverlay(overlay(theme)) } catch { /* not this platform */ } return }
  const [w] = win.getContentSize()
  win.webContents.capturePage({ x: Math.max(0, w - CAPTION.width - 6), y: 4, width: 2, height: 2 }).then((img) => {
    const b = img.toBitmap() // BGRA
    const hex = b.length >= 4 ? '#' + [b[2], b[1], b[0]].map((v) => v.toString(16).padStart(2, '0')).join('') : skyTop()
    try { win.setTitleBarOverlay(overlay(theme, hex)) } catch { /* not this platform */ }
  }).catch(() => {})
  if (!sampler) sampler = setInterval(paintOverlay, 60000)
}


// ---------- the local CLI agents (runner/, design docs/local-agents/design.md) ----------
// This computer's Claude Code · Codex run the signed-in person's process steps when an activity names them. main keeps one outgoing link
// to the server (runner/link.js); the page only pairs it (a device token it got from the server, through the bridge below — main never
// reads the page's cookies or storage), sees its state and sets the person's two switches (local runs on/off, ask before each run).
let runner = null
let cliCache = null
// The browser on this PC that the server's browser agent drives when the person's browser tasks run here (browser/host.js — 0.2.3): made
// once, kept across the runner's restarts (its windows are hidden until 「이 PC에서 보기」). PGL_DESKTOP_BROWSER=0: none (an older app's way).
let browserHost = null
const localBrowser = () => {
  if (process.env.PGL_DESKTOP_BROWSER === '0') return null
  // (never the Lite app this window shows, nor its sign-in: the server chosen now and its Supabase sign-in — policy.js agentMay)
  browserHost ||= createBrowserHost({ electron: require('electron'), log: (...a) => runnerLog(a.join(' ')), appServer: ctx, notice: browserNotice })
  return browserHost
}
// a window of that browser shown on this PC did not open the Lite app or its sign-in: the person is told why, in a box on that window
// (tests — an app that is not packaged, PGL_DESKTOP_EXTERNAL=log: global.__pglBrowserNotices instead of the box)
function browserNotice({ origin, win: w }) {
  const ko = settings.get().lang !== 'en'
  const message = ko ? '이 주소는 에이전트 브라우저에서 열지 않아요' : 'This address does not open in the agent\'s browser'
  const detail = ko ? `${origin}\nProcess GPT Lite 는 앱 창에서 쓰세요.` : `${origin}\nUse Process GPT Lite in the app's own window.`
  if (!app.isPackaged && process.env.PGL_DESKTOP_EXTERNAL === 'log') { (global.__pglBrowserNotices ||= []).push({ origin, message }); return }
  dialog.showMessageBox(w && !w.isDestroyed() ? w : undefined, { type: 'info', message, detail, buttons: [ko ? '확인' : 'OK'], noLink: true }).catch(() => {})
}
// What the app, its runner, its link and this PC's browser do: a line in <logs>/desktop.log always (logFile.js — 2026-12-01 사용자:
// 「시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」; PGL_DESKTOP_LOG=0: no file), and the console in development as before
// (PGL_RUNNER_LOG=1: a packaged app's console too). Made at the first line.
let journal = null
function desktopLog() {
  if (journal) return journal
  let dir
  try { dir = app.getPath('logs') } catch { dir = path.join(app.getPath('userData'), 'logs') }
  return (journal = createLogFile({ dir }))
}
const runnerLog = (...a) => {
  const s = a.join(' ')
  try { desktopLog().line(s) } catch { /* never in the app's way */ }
  if (DEV || process.env.PGL_RUNNER_LOG === '1') console.log(s)
}
// (PGL_RUNNER_DEVICE_NAME: a name of one's own — the tests' screenshots carry no machine name)
const deviceName = () => (process.env.PGL_RUNNER_DEVICE_NAME || require('node:os').hostname().replace(/\.local$/i, '')).slice(0, 60) || 'Desktop'
function stopRunner() { if (runner) { localTerm?.stopAll(); try { runner.stop() } catch { /* gone */ } runner = null; sendFolderState(); sendSeatState() } }
function startRunner() {
  stopRunner()
  const s = serverUrl()
  const p = s && settings.pairing(s)
  if (!p) return sendRunnerState()
  runner = createLocalRunner({
    server: s, token: p.token, dataDir: path.join(app.getPath('userData'), 'local-agents'),
    device: { name: deviceName(), platform: process.platform, appVersion: app.getVersion() },
    prefs: () => settings.runnerPrefs(), ask: askRun, log: runnerLog, browser: localBrowser(),
    // (the folders of this computer kept as Lite folders: this person's on this server — another person signed in here has their own)
    folders: settings.folderStore(s, p.userId), userId: p.userId,
    // (the variations' working copies this computer holds — 작업본, runner/seats.js: this person's on this server)
    seats: settings.seatStore(s, p.userId),
    // tests: the fake CLIs' folder first (PGL_RUNNER_PATH)
    ...(process.env.PGL_RUNNER_PATH ? { searchPath: `${process.env.PGL_RUNNER_PATH}${path.delimiter}${CLIS.augmentedPath()}` } : {}),
  })
  runner.ev.on('state', sendRunnerState)
  runner.ev.on('folders', sendFolderState)
  runner.ev.on('seats', sendSeatState)
  runner.ev.on('seat-notice', seatNotice)
  // someone suggested a prompt for a run of this computer: a system notification (tests: global.__pglNotices)
  runner.ev.on('notice', (n) => {
    const ko = settings.get().lang !== 'en'
    const who = n.by || (ko ? '다른 사람' : 'Someone')
    const c = who.trim().slice(-1).charCodeAt(0)
    const ga = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이' : '가'
    // (attention: the CLI in the step's terminal waits for its person — a permission prompt, idle — its own Notification hook)
    // (pc-upload: the card 「폴더를 올릴까요?」 in the chat was pressed — maybe on a phone — and this PC uploads that folder now: runner/tools.js)
    const title = n.kind === 'pc-upload' ? (ko ? `채팅에서 고른 폴더 「${n.folderName}」를 올리고 있어요` : `Uploading the folder "${n.folderName}" chosen in the chat`)
      : n.kind === 'steer' ? (ko ? `${who}${ga} 「${n.activity}」의 방향을 바꿨어요` : `${who} steered "${n.activity}"`)
      : n.kind === 'attention' ? (ko ? `「${n.activity}」 — 터미널에서 답을 기다려요` : `"${n.activity}" waits for you in its terminal`)
        : (ko ? `${who}의 제안 · 「${n.activity}」 — 입력란에서 골라 입력하세요` : `${who} suggested a prompt for "${n.activity}" — pick it at the input`)
    ;(global.__pglNotices ||= []).push({ ...n, title })
    try { const { Notification } = require('electron'); if (Notification.isSupported()) new Notification({ title, body: n.text || '' }).show() } catch { /* no notifications here */ }
  })
  runner.start().catch((e) => runnerLog(`[runner] ${e.message}`))
}
function runnerStatus() {
  const s = serverUrl()
  const p = s ? settings.pairing(s) : null
  const base = { paired: !!p, deviceId: p?.deviceId || null, userId: p?.userId || null, deviceName: deviceName(), platform: process.platform, prefs: settings.runnerPrefs() }
  if (runner) return { ...base, ...runner.status() }
  return { ...base, connected: false, clis: cliCache || {}, running: [] }
}
function sendRunnerState() {
  const wc = win?.webContents
  if (wc && !wc.isDestroyed() && isServerPage(wc.getURL())) wc.send('pgl:runner:state', runnerStatus())
  // the Dock shows that an agent works on this computer (● — a count of Home cards waiting comes first: tray.js)
  if (trayBadge) trayBadge.dock()
  else if (MAC && app.dock) { try { app.dock.setBadge(localRunning() ? '●' : '') } catch { /* no dock */ } }
}
const localRunning = () => (runner?.runner?.jobs?.size || 0) > 0
// the person's yes before a run (their setting 「실행 전에 묻기」)
async function askRun(job) {
  const ko = settings.get().lang !== 'en'
  if (process.env.PGL_RUNNER_ASK === 'yes') return true
  if (process.env.PGL_RUNNER_ASK === 'no') return false
  if (win) { if (win.isMinimized()) win.restore(); win.show() }
  const r = await dialog.showMessageBox(win || undefined, {
    type: 'question', buttons: ko ? ['이 컴퓨터에서 실행', '이번에는 하지 않기'] : ['Run on this computer', 'Not this time'], defaultId: 0, cancelId: 1,
    message: ko ? `${job.label || job.agent}(으)로 「${job.activity}」 단계를 이 컴퓨터에서 실행할까요?` : `Run the step "${job.activity}" with ${job.label || job.agent} on this computer?`,
    detail: `${job.instName || ''}\n${ko ? '작업 폴더' : 'Work folder'}: ${job.git?.folder?.name || ''}`,
  })
  return r.response === 0
}
// only the chosen server's own pages, in the main window
const fromServerPage = (e) => !!win && e.sender === win.webContents && isServerPage(String(e.senderFrame?.url || ''))
const TOKEN = /^pld1_[A-Za-z0-9_-]{43}$/
const ID = /^[0-9a-f-]{36}$/i
ipcMain.handle('pgl:runner:status', async (e) => {
  if (!fromServerPage(e)) return null
  if (!runner && !cliCache) cliCache = await CLIS.detect().catch(() => ({}))
  return runnerStatus()
})
// a run's terminal straight between this window and the PTY of this computer (localTerm.js — change local-agent-run-view): the owner's
// screen and keys never go through the server and back; the server still gets the same bytes from the runner for everyone else
let canAttach = true
let localTerm = null
localTerm = createLocalTerm({
  ipc: ipcMain, runner: () => runner?.runner || null,
  allowed: (e) => canAttach && fromServerPage(e) && e.senderFrame === e.sender.mainFrame && sessionOrigin(e) === policy.originOf(serverUrl()),
  authorize: (e, jobId, sid, userId) => {
    const server = serverUrl()
    const session = JSON.parse(settings.webSession(sessionOrigin(e)) || 'null')?.session?.access_token
    return requestGrant({ server, session, pair: settings.pairing(server), jobId, sid, userId, fetch: net.fetch })
  },
})
ipcMain.handle('pgl:runner:may-pair', (e, userId) => (fromServerPage(e) ? !settings.optedOut(serverUrl(), String(userId || '')) : false))
ipcMain.handle('pgl:runner:pair', (e, v) => {
  if (!fromServerPage(e)) return { ok: false, reason: 'denied' }
  const token = String(v?.token || '')
  if (!TOKEN.test(token) || !ID.test(String(v?.deviceId || '')) || !ID.test(String(v?.userId || ''))) return { ok: false, reason: 'invalid' }
  settings.setPairing(serverUrl(), { token, deviceId: String(v.deviceId), userId: String(v.userId), userName: String(v?.userName || '').slice(0, 80) })
  startRunner()
  return { ok: true }
})
ipcMain.handle('pgl:runner:forget', (e, v) => {
  if (!fromServerPage(e)) return { ok: false }
  stopRunner()
  settings.forgetPairing(serverUrl(), { optOut: !!v?.optOut })
  sendRunnerState()
  return { ok: true }
})
ipcMain.handle('pgl:runner:prefs', (e, v) => {
  if (!fromServerPage(e)) return null
  // (a setting the page does not send — an older page — keeps what was chosen)
  settings.set({ runnerPrefs: { enabled: v?.enabled !== false, ask: v?.ask === true, finishMinutes: settings.finishMinutesOf(v?.finishMinutes), browser: settings.browserPrefOf(v?.browser ?? settings.runnerPrefs().browser),
    permission: settings.permissionPrefOf(v?.permission, settings.runnerPrefs().permission) } })
  runner?.prefsChanged()
  sendRunnerState()
  return settings.runnerPrefs()
})
ipcMain.handle('pgl:runner:detect', async (e) => {
  if (!fromServerPage(e)) return null
  if (runner) await runner.detect()
  else cliCache = await CLIS.detect().catch(() => ({}))
  sendRunnerState()
  return runnerStatus()
})

// ---------- the web app's sign-in, sealed with the system's keychain (0.2.6) ----------
// The page's session (src/sessionStore.js — its access and refresh tokens) is kept by main in desktop-settings.json, sealed with
// safeStorage (settings.webSession) per origin, not in the page's localStorage. Only the chosen server's own pages, in the main window's
// top frame; synchronous (the page reads it as it starts and keeps it in its preload). {sealed: false}: it cannot be sealed here
// (settings.canSealWeb) — the page keeps it itself, as a browser does. kept: the app has kept this origin's sign-in before — a copy in the
// page's storage is then not taken (src/sessionStore.js)
const sessionOrigin = (e) => policy.originOf(String(e.senderFrame?.url || ''))
const sessionCall = (e, fn) => {
  try { e.returnValue = fromServerPage(e) && e.senderFrame === e.sender.mainFrame && sessionOrigin(e) ? fn(sessionOrigin(e)) : null } catch { e.returnValue = null }
}
ipcMain.on('pgl:session:get', (e) => sessionCall(e, (o) => (settings.canSealWeb() ? { sealed: true, value: settings.webSession(o), kept: settings.webSessionKept(o) } : { sealed: false })))
ipcMain.on('pgl:session:set', (e, v) => sessionCall(e, (o) => {
  canAttach = false
  localTerm.stopAll()
  canAttach = typeof v === 'string' && settings.setWebSession(o, v)
  return canAttach
}))
ipcMain.on('pgl:session:clear', (e) => sessionCall(e, (o) => { canAttach = false; localTerm.stopAll(); return settings.forgetWebSession(o) }))

// ---------- 챔피언 폴더: a folder of this computer kept as a Lite folder (runner/sync.js — desktop 0.2.5) ----------
// The page asks (pglDesktop.folders); main picks the folder in the system's own dialog, and asks the person once more in a system dialog
// before the first upload — the page's click alone uploads nothing. The page never sends or receives a path: it gets a pick id, a label
// (the folder's name) and what would go up. The folders are the paired person's on this server (the runner's — runner/index.js): when
// another person signs in here, or on sign-out, theirs stop with the runner.
const folderSync = () => runner?.folders || null
// tests only — an app that is not packaged (`electron .` under Playwright): main's own global stands in for the two system dialogs
// ({pick: <folder> | null, confirm: 'yes' | 'no'}); a packaged app never reads it
const testDialogs = () => (!app.isPackaged && global.__pglTestFolders) || null
const relList = (a) => (Array.isArray(a) ? a.slice(0, 500).map((x) => String(x || '').slice(0, 1000)) : [])
const folderWords = () => settings.get().lang !== 'en'
function sendFolderState() {
  const wc = win?.webContents
  if (wc && !wc.isDestroyed() && isServerPage(wc.getURL())) wc.send('pgl:folders:state', folderSync()?.list() || [])
}
async function pickFolder() {
  const t = testDialogs()
  if (t && 'pick' in t) return t.pick ? String(t.pick) : null
  const ko = folderWords()
  if (win) { if (win.isMinimized()) win.restore(); win.show() }
  const r = await dialog.showOpenDialog(win || undefined, {
    title: ko ? '올릴 폴더 고르기' : 'Choose a folder to upload', buttonLabel: ko ? '이 폴더 고르기' : 'Choose', properties: ['openDirectory', 'dontAddToRecent'],
  })
  return r.canceled ? null : r.filePaths[0] || null
}
// the person's yes before the first upload: what goes up, where (and how many flagged files stay here, how many go with it) — in a
// system dialog
async function confirmUpload({ files, bytes, folderName, report, flaggedIn, flaggedOut }) {
  let host = ''
  try { host = new URL(serverUrl()).host } catch { /* none */ }
  const ko = folderWords()
  const { message, detail } = uploadQuestion({ files, bytes, folderName, host, report, flaggedIn, flaggedOut, lang: ko ? 'ko' : 'en' })
  const t = testDialogs()
  if (t) { (global.__pglFolderDialogs ||= []).push({ message, detail }); return t.confirm === 'yes' }
  if (win) { if (win.isMinimized()) win.restore(); win.show() }
  const r = await dialog.showMessageBox(win || undefined, {
    type: flaggedIn ? 'warning' : 'question', buttons: ko ? ['올리기', '취소'] : ['Upload', 'Cancel'], defaultId: 0, cancelId: 1, noLink: true, message, detail,
  })
  return r.response === 0
}
ipcMain.handle('pgl:folders:pick', async (e) => {
  if (!fromServerPage(e)) return null
  const f = folderSync()
  if (!f) return { error: 'not_linked' }
  const dir = await pickFolder()
  if (!dir) return null
  return f.pick(dir)
})
ipcMain.handle('pgl:folders:preview', async (e, pickId, v) => {
  if (!fromServerPage(e)) return null
  const f = folderSync()
  if (!f) return { error: 'not_linked' }
  return f.preview(String(pickId || ''), { include: relList(v?.include), exclude: relList(v?.exclude) })
})
ipcMain.handle('pgl:folders:bind', async (e, v) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const f = folderSync()
  if (!f) return { ok: false, why: 'not_linked' }
  return f.bind({ pickId: String(v?.pickId || ''), folderId: String(v?.folderId || ''), folderName: String(v?.folderName || '').slice(0, 120),
    include: relList(v?.include), exclude: relList(v?.exclude) }, { confirm: confirmUpload })
})
ipcMain.handle('pgl:folders:list', (e) => (fromServerPage(e) ? folderSync()?.list() || [] : []))
ipcMain.handle('pgl:folders:sync-now', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const f = folderSync()
  return f ? f.syncNow(String(id || '')) : { ok: false, why: 'not_linked' }
})
ipcMain.handle('pgl:folders:unbind', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const f = folderSync()
  return f ? f.unbind(String(id || '')) : { ok: false, why: 'not_linked' }
})
// the picked folder in Finder · Explorer (main opens it; the page never learns where it is)
ipcMain.handle('pgl:folders:reveal', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const dir = folderSync()?.pathOf(String(id || ''))
  if (!dir) return { ok: false, why: 'not_bound' }
  if (process.env.PGL_DESKTOP_EXTERNAL === 'log') { (global.__pglRevealed ||= []).push(dir); return { ok: true } }
  const err = await shell.openPath(dir).catch((x) => x.message)
  return err ? { ok: false, why: 'folder_missing' } : { ok: true }
})

// ---------- 작업본: a variation's working copy on this computer (runner/seats.js — desktop 0.2.7) ----------
// The page asks the server for the seat (POST …/seat {to:'device'}); what to fetch and where comes from the server over the link
// (seat:prepare) — the page's word alone clones nothing. The page sends and gets ids only: main finds the working copy's folder in the
// app's record and opens it in Finder · Explorer or in the system's terminal (a fixed list of programs; the folder is their only argument).
const seatEngine = () => runner?.seats || null
const VID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const vidOf = (v) => (VID.test(String(v || '')) ? String(v) : '')
// tests only — an app that is not packaged: main's own global answers the system dialog of 「남은 변경 버리기」 ({confirm: 'yes' | 'no'})
const testSeats = () => (!app.isPackaged && global.__pglTestSeats) || null
function sendSeatState() {
  const wc = win?.webContents
  if (wc && !wc.isDestroyed() && isServerPage(wc.getURL())) wc.send('pgl:seats:state', seatEngine()?.list() || [])
}
// what the person should hear from the working copies: someone asks for one back · what was left on this PC came up as a variation of its
// own · it went back and files only this PC had were kept aside (tests: global.__pglNotices)
function seatNotice(n) {
  const ko = settings.get().lang !== 'en'
  const t = n.title || ''
  let title = ''
  let body = ''
  const names = Array.isArray(n.unsureFiles) ? n.unsureFiles.slice(0, 5).join(', ') : ''
  if (n.kind === 'recall' && n.unsure) {
    // (「여기로 가져오기」 from elsewhere while a pair this PC shows as one file is changed: only its person can say which name was meant)
    title = ko ? `「${t}」 작업본을 다른 곳에서 가져가려고 해요` : `"${t}" is being taken elsewhere`
    body = ko ? `확인이 필요한 파일(${names})이 있어 돌려놓지 않았어요. 파일을 확인한 뒤 작업실에서 「돌려놓기」를 눌러 주세요.` : `Files to check (${names}) are here, so it was not given back. Check them, then press "Give back" in the workroom.`
  } else if (n.kind === 'recall' && n.inProgress) {
    // (「여기로 가져오기」 from elsewhere while a merge the person started there is unfinished: nothing went up, nothing moved)
    title = ko ? `「${t}」 작업본을 다른 곳에서 가져가려고 해요` : `"${t}" is being taken elsewhere`
    body = ko ? '작업본에서 병합(cherry-pick · revert · rebase)이 끝나지 않아 돌려놓지 않았어요. 터미널에서 마치거나 취소한 뒤 다시 가져와 주세요.' : 'A merge (cherry-pick, revert or rebase) is unfinished in the working copy, so it was not given back. Finish or abort it in the terminal, then take it again.'
  } else if (n.kind === 'recall' && n.inUse) {
    // (「여기로 가져오기」 from elsewhere, while a terminal or a program is in the working copy: nothing moved — the person closes it first)
    title = ko ? `「${t}」 작업본을 다른 곳에서 가져가려고 해요` : `"${t}" is being taken elsewhere`
    body = ko ? '작업본 폴더에 열린 터미널 · 프로그램을 닫은 뒤 다시 가져와 주세요.' : 'Close the terminal or program open in the working copy\'s folder, then take it again.'
  } else if (n.kind === 'recall') {
    title = ko ? `${n.by || '다른 사람'} 님이 「${t}」 작업본을 돌려 달라고 해요` : `${n.by || 'Someone'} asks for "${t}" back`
    body = n.why || (ko ? '앱의 작업실에서 「돌려놓기」를 누르면 돌아가요.' : 'Press "Give back" in the app\'s workroom.')
  } else if (n.kind === 'kept') {
    // (a commit only this PC had, of a working copy that went: kept in the app's repository — said once, listed with the folder)
    title = ko ? `「${t}」 — 서버에 올라가지 않은 커밋을 이 PC에 보관했어요` : `"${t}" — a commit that never reached the server is kept on this PC`
    body = ko ? '30일 동안 보관해요. 이 지식의 작업본을 다시 열고 터미널에서 git log --glob=refs/kept/ 명령어로 확인할 수 있어요.' : 'It is kept for 30 days. Open the knowledge\'s working copy again and see it in its terminal with git log --glob=refs/kept/.'
  } else if (n.kind === 'trash-full') {
    // (nothing in the trash goes before its 30 days — what is there is what only this PC had)
    const gb = (Number(n.bytes) || 0) / 1024 ** 3
    const size = gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.max(1, Math.round((Number(n.bytes) || 0) / 1024 ** 2))} MB`
    title = ko ? `앱 휴지통이 ${size}까지 찼어요` : `The app's trash holds ${size}`
    body = ko ? '이 PC 에만 있던 파일이라 30일이 지나야 저절로 비워져요. 작업실의 「휴지통」에서 필요 없는 것을 지워 주세요.' : 'These are files only this PC had, so they go by themselves only after 30 days. Delete what you do not need from "Trash" in the workroom.'
  } else if (n.kind === 'left') {
    title = ko ? `「${t}」 — 이 PC 에 남아 있던 변경이 새 변형으로 올라왔어요` : `"${t}" — the changes left on this PC came up as a new variation`
    body = n.newVariation?.title || ''
  } else if (n.kind === 'trashed' && n.kept) {
    // (moved without anything else to say — what only this PC had of a copy whose seat went, a folder left behind: never silently)
    title = ko ? `「${t || '작업본'}」 — 이 PC 에만 있던 파일 ${n.kept}개를 앱 휴지통으로 옮겼어요` : `"${t || 'Working copy'}" — ${n.kept} files only this PC had were moved to the app's trash`
    body = ko ? '30일 동안 남아 있어요. 작업실의 「휴지통 열기」로 볼 수 있어요.' : 'They stay for 30 days. Open them with "Open trash" in the workroom.'
    if (names) body = `${body} ${ko ? `확인이 필요한 파일(${names})은 앱 휴지통에 30일 동안 남아 있어요.` : `The files to check (${names}) stay in the app's trash for 30 days.`}`
  } else if (n.kind === 'released' && n.kept) {
    title = ko ? `「${t}」을 돌려놓았어요 — 이 PC 에만 있던 파일 ${n.kept}개는 앱의 휴지통에 30일 동안 둬요` : `"${t}" was given back — ${n.kept} files only this PC had are kept in the app's trash for 30 days`
    if (names) body = ko ? `확인이 필요한 파일(${names})은 앱 휴지통에 30일 동안 남아 있어요.` : `The files to check (${names}) stay in the app's trash for 30 days.`
  } else return
  ;(global.__pglNotices ||= []).push({ kind: `seat-${n.kind}`, title, body })
  try { const { Notification } = require('electron'); if (Notification.isSupported()) new Notification({ title, body }).show() } catch { /* no notifications here */ }
}
// the system's terminal at a folder: a fixed program per platform, the folder its only argument (or its working folder) — nothing the
// server sent is run
function terminalAt(dir) {
  const { spawn } = require('node:child_process')
  const fs = require('node:fs')
  const go = (cmd, args, opts = {}) => new Promise((resolve) => {
    let child
    try { child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false, ...opts }) } catch { return resolve(false) }
    child.on('error', () => resolve(false))
    child.on('spawn', () => { child.unref(); resolve(true) })
  })
  if (process.platform === 'darwin') return go('open', ['-a', 'Terminal', dir])
  if (process.platform === 'win32') {
    const wt = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'wt.exe')
    // (either terminal is told not to run a program of that folder for a command typed there: a git.bat or a claude.cmd in the working copy
    // never stands in for the real one)
    const env = { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' }
    if (process.env.LOCALAPPDATA && fs.existsSync(wt)) return go(wt, ['-d', dir], { env })
    // (a detached child gets a console window of its own on Windows: cmd in the folder)
    return go(process.env.ComSpec || 'cmd.exe', ['/K'], { cwd: dir, env })
  }
  return (async () => {
    for (const [cmd, args] of [['x-terminal-emulator', ['--working-directory', dir]], ['gnome-terminal', ['--working-directory', dir]], ['konsole', ['--workdir', dir]]]) {
      if (CLIS.which(cmd, CLIS.augmentedPath()) && await go(cmd, args, { cwd: dir })) return true
    }
    return false
  })()
}
ipcMain.handle('pgl:seats:list', (e) => (fromServerPage(e) ? seatEngine()?.list() || [] : []))
ipcMain.handle('pgl:seats:kept', (e, folderId) => (fromServerPage(e) ? seatEngine()?.keptOf(VID.test(String(folderId || '')) ? String(folderId) : null) || [] : []))
ipcMain.handle('pgl:seats:leftovers', (e) => (fromServerPage(e) ? seatEngine()?.leftovers() || [] : []))
// wait until this computer holds the variation (after the page asked the server for it)
ipcMain.handle('pgl:seats:open', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const s = seatEngine()
  if (!s) return { ok: false, why: 'not_linked' }
  const vid = vidOf(id)
  return vid ? s.open(vid) : { ok: false, why: 'invalid' }
})
ipcMain.handle('pgl:seats:reveal', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const dir = seatEngine()?.pathOf(vidOf(id))
  if (!dir) return { ok: false, why: 'not_here' }
  if (process.env.PGL_DESKTOP_EXTERNAL === 'log') { (global.__pglRevealed ||= []).push(dir); return { ok: true } }
  const err = await shell.openPath(dir).catch((x) => x.message)
  return err ? { ok: false, why: 'folder_missing' } : { ok: true }
})
ipcMain.handle('pgl:seats:terminal', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const dir = seatEngine()?.pathOf(vidOf(id))
  if (!dir) return { ok: false, why: 'not_here' }
  if (process.env.PGL_DESKTOP_EXTERNAL === 'log') { (global.__pglTerminals ||= []).push(dir); return { ok: true } }
  return (await terminalAt(dir)) ? { ok: true } : { ok: false, why: 'no_terminal' }
})
ipcMain.handle('pgl:seats:save-now', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const s = seatEngine()
  return s ? s.saveNow(vidOf(id)) : { ok: false, why: 'not_linked' }
})
ipcMain.handle('pgl:seats:release', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const s = seatEngine()
  return s ? s.release(vidOf(id)) : { ok: false, why: 'not_linked' }
})
ipcMain.handle('pgl:seats:auto', (e, id, on) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const s = seatEngine()
  return s ? s.setAuto(vidOf(id), on === true) : { ok: false, why: 'not_linked' }
})
// 「휴지통 열기」: the app's trash for working copies (what git did not carry, copies given back or let go — 30 days) in Finder · Explorer
ipcMain.handle('pgl:seats:open-trash', async (e) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const s = seatEngine()
  if (!s) return { ok: false, why: 'not_linked' }
  const dir = s.trashDir()
  try { require('node:fs').mkdirSync(dir, { recursive: true }) } catch { /* opened as it is */ }
  if (process.env.PGL_DESKTOP_EXTERNAL === 'log') { (global.__pglRevealed ||= []).push(dir); return { ok: true } }
  const err = await shell.openPath(dir).catch((x) => x.message)
  return err ? { ok: false, why: 'folder_missing' } : { ok: true }
})
// 「남은 변경 버리기」: only after the person's yes in a system dialog (the files still go to the app's trash for 30 days)
ipcMain.handle('pgl:seats:drop-left', async (e, id) => {
  if (!fromServerPage(e)) return { ok: false, why: 'denied' }
  const s = seatEngine()
  if (!s) return { ok: false, why: 'not_linked' }
  const vid = vidOf(id)
  const left = s.leftovers().find((x) => x.variationId === vid)
  if (!left) return { ok: false, why: 'not_left' }
  const ko = settings.get().lang !== 'en'
  const message = ko ? `「${left.title}」 — 이 PC 에 남은 변경을 버릴까요?` : `Discard the changes of "${left.title}" left on this PC?`
  const detail = ko ? '서버에 올리지 못한 변경이에요. 버려도 30일 동안 앱의 휴지통에 남아요.' : 'They could not be uploaded. They stay in the app\'s trash for 30 days.'
  let yes = false
  const t = testSeats()
  if (t) { (global.__pglSeatDialogs ||= []).push({ message, detail }); yes = t.confirm === 'yes' } else {
    if (win) { if (win.isMinimized()) win.restore(); win.show() }
    const r = await dialog.showMessageBox(win || undefined, { type: 'warning', buttons: ko ? ['버리기', '취소'] : ['Discard', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true, message, detail })
    yes = r.response === 0
  }
  if (!yes) return { ok: false, why: 'cancelled' }
  return s.dropLeft(vid)
})

// ---------- the tray icon and the count of Home cards waiting (tray.js · badge.js) ----------
// The web app counts the cards (src/browserNotify.js setBadge) and sends the number over the preload's bridge (pglDesktop.setBadge):
// the Dock (macOS) or the launcher (Linux, where it has one), the taskbar button's overlay (Windows), and the tray icon everywhere —
// the number beside the menu bar icon on macOS, a red badge on the icon on Windows · Linux. Its click brings the window up; its menu:
// 열기 · 알림 N개 — 열기 (Home) · 종료.
// Closing the window is as before (not changed with the tray): Windows · Linux quit (the tray icon goes with the app), macOS keeps
// running in the Dock and the menu bar — the tray's click or 열기 makes the window again.
function startTray() {
  try {
    trayBadge = createTrayBadge({
      electron: require('electron'), iconDir: path.join(__dirname, '..', 'resources', 'tray'),
      lang: () => settings.get().lang, mainWindow: () => win, dockMark: () => (localRunning() ? '●' : ''),
      show: showWindow, openHome, quit: () => app.quit(), log: runnerLog,
    })
  } catch (e) { console.warn(`[tray] ${e.message}`) }
  // tests (e2e D-12): the tray's state and menu, from the main process
  global.__pglTray = trayBadge
}
function showWindow() {
  if (!win) createWindow()
  else {
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
  // (a click on the menu bar does not make the app the active one)
  if (MAC) app.focus({ steal: true })
}
// 「알림 N개 — 열기」: Home — the chat with its dock open (the web app's src/main.js answers pglDesktop.onOpenHome)
function openHome() {
  const had = !!win
  showWindow()
  // (a window made just now opens the chat, Home with it)
  if (!had || !win) return
  const wc = win.webContents
  if (isServerPage(wc.getURL())) wc.send('pgl:open-home')
  else if (serverUrl()) loadServer('/chat')
}
// only the chosen server's own pages, in the main window, say the count
ipcMain.on('pgl:badge', (e, n) => { if (fromServerPage(e)) trayBadge?.set(n) })
// a panel app's link (src/components/PanelFrame.vue — a sandboxed app in the page): the system browser, never this window
ipcMain.on('pgl:open-outside', (e, url) => { if (fromServerPage(e) && /^https?:/i.test(String(url || ''))) openExternal(String(url).slice(0, 4000)) })

app.on('before-quit', () => { runnerLog('[app] quit'); browserHost?.quit(); stopRunner(); trayBadge?.destroy() })
// (the log's last lines at once — logFile.js gathers them for a moment)
app.on('will-quit', () => { journal?.flushSync() })
// a process of the app's own ending (the GPU, a utility, a helper) — for afterwards; a page's own is told where it is (above · host.js)
app.on('child-process-gone', (_e, d) => runnerLog(`[app] ${String(d?.type || 'child')} process gone: ${String(d?.reason || 'unknown').slice(0, 30)}${Number.isFinite(d?.exitCode) ? ` (exit ${d.exitCode})` : ''}${d?.name ? ` · ${String(d.name).slice(0, 40)}` : ''}`))

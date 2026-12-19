// 「앱 설치」 안내, the browser side (2026-11-24): the browser's install offer kept for our own button, what
// this device answered before, and the one place the cards (InstallNudge.vue) ask "show or not".
// The rules themselves are pure, in installEnv.js. watchInstall() runs from main.js before the app mounts:
// Chrome may offer the install (beforeinstallprompt) as soon as the page loads.
import { reactive } from 'vue'
import { detect, guideKind, shouldNudge, answered, openInBrowser, windowStart, askInstalled, staleInstalledMark } from './installEnv.js'
import { BASE } from './base.js'
import { appInsteadOfInstall } from './appSignIn.js'

const KEY = 'pgl-install' // this device's answers: { snoozeUntil, never, installedAt }
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
// how Lite first started in this window — 'outside' (a page of this site outside Lite opened it: the portal forwarding
// a lite-mode phone) or 'inside' (src/installEnv.js windowStart): read from document.referrer on the first start only and
// kept for the window's life — Lite's own reloads, a sign-in's way back through another site, Lite's own app coming back
// from the portal's desktop view do not change it
const START = 'pgl-window-start'
let startHere = null // this start's reading (also when this browser refuses sessionStorage)

export const install = reactive({
  prompt: null, // the deferred beforeinstallprompt event: our 「앱 설치」 calls its prompt()
  related: false, // the browser reports an installed copy (getInstalledRelatedApps)
  asking: false, // getInstalledRelatedApps asked and not answered yet
  memo: load(),
})

function remember(patch) {
  install.memo = { ...install.memo, ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(install.memo)) } catch { /* private mode: asked again next visit */ }
}

// opened as an installed app: display-mode standalone (and its relatives), iOS's home-screen flag, an
// Android Trusted Web Activity — Lite's own, or the portal's (openedFromOutside tells)
export function standaloneNow(win = window) {
  try {
    if (['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some((m) => win.matchMedia?.(`(display-mode: ${m})`).matches)) return true
  } catch { /* old browser */ }
  return win.navigator?.standalone === true || String(win.document?.referrer || '').startsWith('android-app://')
}

/** Whether Lite first started in this window from a page of this site outside Lite (read by watchInstall). */
export const openedFromOutside = () => startHere === 'outside'

/** This browser, read now (the desktop app marks <html> from its preload, the page may look before or after). */
export function currentEnv(win = window) {
  const cls = win.document?.documentElement?.classList
  return detect({
    ua: win.navigator?.userAgent || '',
    touchPoints: win.navigator?.maxTouchPoints || 0,
    standalone: standaloneNow(win),
    desktopApp: !!(cls && (cls.contains('pgl-desktop') || cls.contains('desktop'))),
    androidBridge: !!win.AndroidBridge,
    fromOutside: openedFromOutside(),
  })
}

// (Lite's own app installed: while the browser is still asked, null — the portal's window offers nothing until it answers)
export const kindNow = (env = currentEnv()) => guideKind(env, { canPrompt: !!install.prompt, ownInstalled: install.asking ? null : install.related })
/** Whether the card shows by itself on `place` ('login' | 'home'). */
export function nudgeHere(place, env = currentEnv()) {
  // the Lite Android app is on this phone (it signed in through this browser — src/appSignIn.js): 「앱에서 열기」 instead of an install card
  if (appInsteadOfInstall(env)) return false
  return shouldNudge(kindNow(env), env, place, install.memo, Date.now(), install.related)
}
export const linkOut = (env = currentEnv(), href = location.href) => openInBrowser(env, href)

/** 「나중에」 ('later': 7 days) or 「다시 보지 않기」 ('never'), on this device. */
export function dismiss(how) {
  install.memo = answered(install.memo, how)
  try { localStorage.setItem(KEY, JSON.stringify(install.memo)) } catch { /* private mode */ }
}

/** 「앱 설치」: the browser's own dialog. 'accepted' | 'dismissed' | 'unavailable'. */
export async function promptInstall() {
  const e = install.prompt
  if (!e) return 'unavailable'
  install.prompt = null // one offer, one dialog: the browser offers again on a later visit
  try {
    await e.prompt()
    const choice = await e.userChoice
    if (choice?.outcome === 'accepted') { remember({ installedAt: Date.now() }); return 'accepted' }
  } catch { /* the dialog could not open */ }
  // closed without installing: like 「나중에」
  dismiss('later')
  return 'dismissed'
}

// Whether Lite's own app is installed, from the browser (Chrome on Android): at start — the portal's window offers
// nothing until it answers, or until RELATED_WAIT_MS — and again when the page comes back (installed in Chrome meanwhile)
let inflight = null
function askRelated(win, first = false) {
  if (inflight) return inflight
  if (typeof win.navigator?.getInstalledRelatedApps !== 'function') return null
  if (first) install.asking = true
  inflight = askInstalled(win.navigator).then((answer) => {
    if (answer.answered) install.related = answer.related
    // Android Chrome says it is not installed: an "installed" mark from the portal's window (or an app removed since) goes
    if (staleInstalledMark(answer, currentEnv(win)) && install.memo.installedAt) remember({ installedAt: null })
  }).finally(() => {
    if (first) install.asking = false
    inflight = null
  })
  return inflight
}

let watching = false
export function watchInstall(win = window) {
  if (watching || typeof win?.addEventListener !== 'function') return
  watching = true
  win.addEventListener('beforeinstallprompt', (e) => {
    // ours to show (the card, settings › 앱 설치) instead of the browser's own bar; offered only while not installed
    e.preventDefault()
    install.prompt = e
    if (install.memo.installedAt) remember({ installedAt: null })
  })
  win.addEventListener('appinstalled', () => { install.prompt = null; install.related = true; remember({ installedAt: Date.now() }) })
  // the first start in this window decides whether a page outside Lite (the portal) opened it
  let stored = null
  try { stored = win.sessionStorage?.getItem(START) } catch { /* storage refused: this start alone knows */ }
  startHere = windowStart(stored, { referrer: win.document?.referrer, here: win.location?.href, base: BASE })
  if (stored !== startHere) {
    try { win.sessionStorage?.setItem(START, startHere) } catch { /* storage refused */ }
  }
  // opened as the app: the browser tab on this device knows from now on — not when the app window is the portal's
  if (standaloneNow(win) && !openedFromOutside() && !install.memo.installedAt) remember({ installedAt: Date.now() })
  askRelated(win, true)
  win.addEventListener('pageshow', (e) => { if (e.persisted) askRelated(win) })
  win.document?.addEventListener?.('visibilitychange', () => { if (win.document.visibilityState === 'visible') askRelated(win) })
}

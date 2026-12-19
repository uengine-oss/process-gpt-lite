// 「앱 설치」 안내 — what this browser can do about installing Lite (2026-11-24). Pure: no Vue and no
// window at import time, so server/test/installNudge.test.js runs it in node.
// Why: a colleague tapped the /lite link in KakaoTalk and got "just the web version". An in-app browser
// cannot install a web app at all, and nothing told him so. Now:
//   - the installed app (display-mode standalone, iOS home screen), the Android wrapper (android/, its UA
//     carries pgpt-pro-android/) and the desktop app (desktop/, <html class="pgl-desktop">) see none of it
//   - Chrome · Samsung Internet · Edge: the browser's own install dialog (beforeinstallprompt) — 'prompt'
//   - iPhone · iPad: Safari has no such API — the steps, Share › 홈 화면에 추가 — 'ios'
//   - an in-app browser (KakaoTalk, NAVER, LINE, Instagram, Facebook …): open this same address in the real
//     browser first — 'inapp'
//   - otherwise the browser's menu has it ('menu', only when asked: settings › 앱 설치), or nothing does
//     ('unsupported': Firefox on a computer)
//   - (2026-12-03) inside another app's window: a phone that installed the ProcessGPT portal (scope "/", the robot
//     icon) and chose 「라이트 모드」 is forwarded from the portal's page to /lite/ — the window is the portal's app,
//     so it looks installed, yet Lite's own app (its icon, its splash) is not there. Offer installing Lite's own
//     app — 'otherApp': Android opens this address in Chrome first, iPhone copies it for Safari

// [id, user agent test, name shown] — first match wins
const INAPP = [
  ['kakaotalk', /KAKAOTALK/i, '카카오톡'],
  ['naver', /NAVER\(inapp/i, '네이버 앱'],
  ['line', /\bLine\/\d/, '라인'],
  ['instagram', /\bInstagram\b/i, '인스타그램'],
  ['facebook', /\bFB(AN|AV|_IAB|4A|IOS)\b/, '페이스북'],
  ['threads', /\bBarcelona\b/, '스레드'],
  ['band', /\bBAND\//, '밴드'],
  ['daum', /\bDaumApps\b/i, '다음 앱'],
  ['everytime', /everytimeApp/i, '에브리타임'],
  ['telegram', /Telegram/i, '텔레그램'],
  ['google', /\bGSA\//, 'Google 앱'],
]

/**
 * What this browser is. `ua` is navigator.userAgent; `touchPoints` tells an iPad (it reports a Mac);
 * `standalone` / `desktopApp` / `androidBridge` are what the page sees of an installed or wrapped app;
 * `fromOutside`: this window was opened by a page of this same site outside Lite's path (cameFromOutside —
 * the portal forwarding a lite-mode phone), as recorded when Lite started in it.
 */
export function detect({ ua = '', touchPoints = 0, standalone = false, desktopApp = false, androidBridge = false, fromOutside = false } = {}) {
  // (the Android app's user agent ends with both marks — pgpt-pro-android/<v> pgpt-lite-android/<v>, spec android-app)
  const wrapper = /pgpt-(?:pro|lite)-android\//.test(ua) || !!androidBridge
  const electron = /\bElectron\//.test(ua) || !!desktopApp
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
  const android = !ios && /Android/i.test(ua)
  const os = ios ? 'ios' : android ? 'android' : 'desktop'
  let inapp = null
  if (!wrapper) {
    const hit = INAPP.find(([, re]) => re.test(ua))
    if (hit) inapp = { id: hit[0], name: hit[2] }
    // an app's own web view without a name we know: Android marks it "; wv)", iOS leaves out "Safari/"
    else if ((android && /; wv\)/.test(ua)) || (ios && !/Safari\//.test(ua))) inapp = { id: 'webview', name: '' }
  }
  const browser = ios
    ? (/CriOS\//.test(ua) ? 'chrome' : /FxiOS\//.test(ua) ? 'firefox' : /EdgiOS\//.test(ua) ? 'edge' : 'safari')
    : /SamsungBrowser\//.test(ua) ? 'samsung'
      : /\bEdg(A|e)?\//.test(ua) ? 'edge'
        : /Firefox\//.test(ua) ? 'firefox'
          : /\bOPR\//.test(ua) ? 'opera'
            : /Chrome\//.test(ua) ? 'chrome'
              : /Safari\//.test(ua) ? 'safari' : 'other'
  // an installed app's window that a page outside Lite opened: that app's (the portal's), not Lite's. A phone only —
  // the portal's 「라이트 모드」 is a phone setting. (An iPhone's home-screen app leaves "Safari/" out of its user
  // agent, so `inapp` may say web view too: the app window decides here.)
  const otherApp = !!standalone && !!fromOutside && !wrapper && !electron && os !== 'desktop'
  return { os, browser, inapp, appMode: !!standalone || wrapper || electron, wrapper, electron, otherApp }
}

/**
 * Whether `referrer` (document.referrer when Lite started) is a page of this same site outside Lite's path:
 * the same origin as `here` (location.href) and a path not under `base` ('/lite'). Addresses only — no page
 * names. At a domain root (base '') every page of the site is Lite's, so never.
 */
export function cameFromOutside(referrer, here, base = '') {
  const root = String(base || '').replace(/\/+$/, '')
  if (!root || !referrer) return false
  let r, h
  try { r = new URL(referrer); h = new URL(here) } catch { return false }
  if (r.origin !== h.origin) return false
  return !(r.pathname === root || r.pathname.startsWith(`${root}/`))
}

/**
 * What to offer here: 'none' | 'otherApp' | 'inapp' | 'prompt' | 'ios' | 'menu' | 'unsupported'.
 * ownInstalled: whether the browser reports Lite's own app installed (getInstalledRelatedApps) — true, false
 * (not installed, or the browser cannot tell: an iPhone), or null while the browser has not answered yet.
 */
export function guideKind(env, { canPrompt = false, ownInstalled = false } = {}) {
  if (!env) return 'none'
  // inside the portal's app window: Lite's own app can still be installed — unless the browser says it is, or is still asked
  if (env.otherApp && ownInstalled === false) return 'otherApp'
  if (env.appMode) return 'none'
  if (env.inapp) return 'inapp'
  if (canPrompt) return 'prompt'
  if (env.os === 'ios') return 'ios'
  if (env.os === 'android') return 'menu'
  if (env.browser === 'firefox' || env.browser === 'other') return 'unsupported'
  return 'menu'
}

/**
 * How Lite first started in this window: 'outside' (a page of this site outside Lite opened it — the portal) or
 * 'inside'. `stored` is what the window kept from that first start (sessionStorage) and wins: a later start in the
 * same window (Lite's own app back from the portal's desktop view) does not change it.
 */
export function windowStart(stored, { referrer, here, base } = {}) {
  if (stored === 'outside' || stored === 'inside') return stored
  return cameFromOutside(referrer, here, base) ? 'outside' : 'inside'
}

/** How long Lite waits for the browser to say whether Lite's own app is installed. */
export const RELATED_WAIT_MS = 2500
const LATE = Symbol('late')

/**
 * Ask the browser whether Lite's own app is installed (getInstalledRelatedApps — the manifest's related_applications):
 * { answered, related }. Not answered when there is no such API, when it fails, or when it takes longer than `waitMs`.
 */
export async function askInstalled(nav, waitMs = RELATED_WAIT_MS) {
  if (typeof nav?.getInstalledRelatedApps !== 'function') return { answered: false, related: false }
  let timer
  try {
    const list = await Promise.race([
      Promise.resolve().then(() => nav.getInstalledRelatedApps()),
      new Promise((resolve) => { timer = setTimeout(() => resolve(LATE), waitMs) }),
    ])
    if (!Array.isArray(list)) return { answered: false, related: false }
    return { answered: true, related: list.length > 0 }
  } catch {
    return { answered: false, related: false }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Whether the browser's answer says this device's "installed" mark is stale: Chrome on Android answered that Lite's
 * own app is not installed, and this window is not Lite's own app. (Earlier, the portal's app window — sharing
 * Chrome's storage — marked "installed" on every start, and the Chrome tab then said 「이미 설치했어요」 and pointed at
 * the portal's icon.)
 */
export function staleInstalledMark(answer, env) {
  if (!answer?.answered || answer.related || !env) return false
  if (env.os !== 'android' || env.browser !== 'chrome') return false
  return !env.appMode || !!env.otherApp
}

export const SNOOZE_DAYS = 7
const DAY = 86_400_000

/**
 * Whether the card shows by itself (Home, the sign-in screen) — the settings row is always there.
 * memo: this device's answers ({ snoozeUntil, never, installedAt }); installed: the browser says an
 * installed copy exists (getInstalledRelatedApps).
 */
export function shouldNudge(kind, env, place, memo = {}, now = Date.now(), installed = false) {
  if (!['prompt', 'ios', 'inapp', 'otherApp'].includes(kind)) return false
  if (memo.never) return false
  if (memo.snoozeUntil && memo.snoozeUntil > now) return false
  // inside the portal's app window: "installed here" was that app's window, so only the browser's own answer counts
  if (kind === 'otherApp') return !installed
  // installed here before — unless the browser offers to install again, which it does only when it is not
  if ((memo.installedAt || installed) && kind !== 'prompt') return false
  // a computer: only the small card on Home, never in the way of signing in
  if (env.os === 'desktop' && place === 'login') return false
  return true
}

/** The memo after 「나중에」 (snooze) or 「다시 보지 않기」 (never). */
export function answered(memo, how, now = Date.now()) {
  if (how === 'never') return { ...memo, never: true }
  return { ...memo, snoozeUntil: now + SNOOZE_DAYS * DAY }
}

/**
 * The link that opens this same address (path and query kept, the fragment dropped) in the real
 * browser, from an in-app one or from another app's window (env.otherApp): { via, href } — via 'chrome'
 * (Android, any app: an intent for Chrome, the default browser when there is no Chrome) or 'safari' (iOS
 * KakaoTalk's own scheme, LINE's parameter). null where no link can do it (other iOS apps: their ⋯ menu;
 * an iPhone's home-screen app: the address to copy).
 */
export function openInBrowser(env, href) {
  if (!env?.inapp && !env?.otherApp) return null
  let u
  try { u = new URL(href) } catch { return null }
  u.hash = ''
  if (env.os === 'android') {
    const scheme = u.protocol.replace(/:$/, '')
    return { via: 'chrome', href: `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end` }
  }
  if (env.otherApp || !env.inapp) return null
  if (env.os === 'ios' && env.inapp.id === 'kakaotalk') return { via: 'safari', href: `kakaotalk://web/openExternal?url=${encodeURIComponent(u.href)}` }
  if (env.os === 'ios' && env.inapp.id === 'line') {
    u.searchParams.set('openExternalBrowser', '1')
    return { via: 'safari', href: u.href }
  }
  return null
}

// Google 로그인 in the Android app (change android-google-login-in-app, 2026-12-19). Google refuses its sign-in inside an app's WebView
// (disallowed_useragent), and the app used to open Google's page in Chrome: the sign-in then ended there, and Lite went on in Chrome —
// without the app's bridge (window.AndroidBridge: the strong alarm, 상시 상황인식 and the rest). Now the sign-in passes through the
// phone's browser and comes back to the app:
//   1. in the app, LoginView keeps a sign-in under way in its own tab (src/signInNonce.js startSignIn, 'own') and asks the app
//      (AndroidBridge.signInOutside(n)); the app makes a key pair for this one sign-in and opens <server>/auth/app#k=<its public key>
//      in a Custom Tab (the phone's browser — Google signs in there)
//   2. there (AppSignIn.vue) the page keeps the key with the sign-in that tab starts and goes on to Google exactly as LoginView does
//      (googleStart: Lite's own Google sign-in, or ProcessGPT's Supabase one behind the gateway — its redirect_to unchanged)
//   3. back on /auth/done in that tab (AuthDone.vue), a sign-in the tab started that came back with a session is not taken there: it is
//      sealed with the app's key (RSA-OAEP-256 wrapping an AES-GCM-256 key) and handed to this app's package only (an intent:// address);
//      the browser keeps no session of it, and remembers that the app is on this phone (the 「앱에서 열기」 line, OpenInApp.vue)
//   4. the app opens it with its private key (once, within 15 minutes) and loads <server>/auth/done?n=<1's value>#<the session> in its
//      WebView — Lite's own way back, so AuthDone takes it there with the checks it always makes
// Nothing here is a rule about words: the browser, the keys and the addresses only. The functions take their storage, bridge and crypto as
// arguments so the tests give fakes (server/test/appSignIn.test.js).
import { SIGN_IN_MS } from './signInNonce.js'

export const ANDROID_PACKAGE = 'org.uengine.pgptpro'
export const APP_SCHEME = 'pgptlite'
const KEY = 'pgl-app-sign-in' // (sessionStorage of the browser tab the app opened) { k, at }
const HERE = 'pgl-android-app' // (localStorage of the phone's browser) { at, until? } — the app signed in through this browser
const bridgeOf = (w = typeof window !== 'undefined' ? window : null) => w?.AndroidBridge || null
const storeOf = (k) => { try { return window[k] } catch { return null } }
// an RSA-2048 public key (SPKI, DER) in base64url: 294 bytes → 392 characters; a little room either way, nothing else
const SPKI = /^[A-Za-z0-9_-]{360,800}$/

/** the app can take the Google sign-in outside its WebView (an app version with it) */
export const canSignInOutside = (bridge = bridgeOf()) => !!bridge && typeof bridge.signInOutside === 'function'

/** Where 「Google로 계속하기」 goes for this server's settings (GET /api/config): Lite's own sign-in (an installed Lite) or ProcessGPT's
 * Supabase one behind the gateway (its redirect_to the plain /auth/done that project allows) — the sign-in kept by start (src/signInNonce.js
 * startSignIn) in the tab that goes. → the address, or null (no Google sign-in here). */
export function googleStart(cfg, { origin, base = '', start }) {
  const own = cfg?.googleLogin ?? cfg?.google
  if (!own && cfg?.sso?.google) {
    start({ via: 'sso' })
    return `${cfg.sso.google}&redirect_to=${encodeURIComponent(origin + base + '/auth/done')}`
  }
  if (!own) return null
  return `${base}/api/auth/google/start?n=${start({ via: 'own' })}`
}
/** whether this server has a Google sign-in at all (the same reading as googleStart, nothing kept) */
export const hasGoogle = (cfg) => !!((cfg?.googleLogin ?? cfg?.google) || cfg?.sso?.google)

/** 1. → the app's answer ('open' — the browser opens; 'bad' — not taken), or '' when the app could not be asked */
export function askApp(n, bridge = bridgeOf()) {
  if (!canSignInOutside(bridge) || !n) return ''
  try { return String(bridge.signInOutside(String(n)) || '') } catch { return '' }
}

/** 2. the app's key from the address the app opened (#k=…) → kept in this tab with the time; → whether one was kept */
export function keepAppKey(hash, store = storeOf('sessionStorage'), now = Date.now()) {
  const k = new URLSearchParams(String(hash || '').replace(/^#/, '')).get('k') || ''
  if (!SPKI.test(k)) return false
  try { store.setItem(KEY, JSON.stringify({ k, at: now })); return true } catch { return false }
}
/** 3. the key this tab keeps for the app (once — what is kept goes at the first look — and within the sign-in's time), or null */
export function takeAppKey(store = storeOf('sessionStorage'), now = Date.now()) {
  let kept = null
  try { kept = JSON.parse(store.getItem(KEY) || 'null') } catch { kept = null }
  try { store.removeItem(KEY) } catch { /* nothing kept */ }
  const at = Number(kept?.at)
  if (!SPKI.test(String(kept?.k || '')) || !Number.isFinite(at) || now < at || now - at > SIGN_IN_MS) return null
  return kept.k
}

const b64u = (bytes) => {
  let s = ''
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(s).length % 4)) % 4)), (c) => c.charCodeAt(0))

/** 3. what goes to the app, sealed with its public key (k — SPKI base64url): a fresh AES-GCM-256 key encrypts the JSON, RSA-OAEP (SHA-256)
 * wraps that key. → { k, iv, c } in base64url (the app: SignInHandoff.open). Only the app that made the key pair can read it. */
export async function seal(k, value, subtle = globalThis.crypto?.subtle) {
  if (!subtle) throw new Error('no WebCrypto (an address that is not https)')
  const pub = await subtle.importKey('spki', unb64u(k), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt'])
  const aes = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const c = await subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify(value)))
  const wrapped = await subtle.encrypt({ name: 'RSA-OAEP' }, pub, await subtle.exportKey('raw', aes))
  return { k: b64u(wrapped), iv: b64u(iv), c: b64u(c) }
}

// an intent:// address for this app's package only (Chrome hands it to no other app; without the app it goes to fallback instead)
const intentOf = (path, params, fallback) =>
  `intent://${path}?${new URLSearchParams(params)}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};` +
  (fallback ? `S.browser_fallback_url=${encodeURIComponent(fallback)};` : '') + 'end'

/** 3. the way back to the app: the sealed sign-in, or { error: true } (a sign-in that did not come back with a session — the app says so
 * in its own words; nothing from the address is carried) */
export const returnUrl = (sealed, fallback = '') =>
  intentOf('signin', sealed?.error ? { v: '1', error: '1' } : { v: '1', k: sealed.k, iv: sealed.iv, c: sealed.c }, fallback)

/** 「앱에서 열기」: this page's place (a path inside Lite) in the app; server — this Lite's address (the app opens the place only on the server
 * it has chosen) */
export const openInAppUrl = (path, server, fallback = '') => intentOf('open', { path: String(path || '/chat'), server: String(server || '') }, fallback)

/** the app signed in through this browser (3.): remembered on this phone's browser */
export function markAppHere(store = storeOf('localStorage'), now = Date.now()) {
  try { store.setItem(HERE, JSON.stringify({ at: now })) } catch { /* not remembered: no 「앱에서 열기」 line */ }
}
const keptHere = (store) => { try { const k = JSON.parse(store.getItem(HERE) || 'null'); return k && Number.isFinite(Number(k.at)) ? k : null } catch { return null } }
// an Android phone's own browser — not the app's WebView, not an installed web app (Lite's or the portal's app window), not another app's
// in-app browser (env: src/installEnv.js detect())
const ownAndroidBrowser = (env) => !!env && env.os === 'android' && !env.wrapper && !env.appMode && !env.otherApp && !env.inapp
/** the Lite app has signed in through this browser (3.) and it is an Android phone's own browser: 「앱에서 열기」 stands in for the browser's
 * own 「앱 설치」 card (src/install.js nudgeHere) — whatever 「닫기」 said. The portal's app window keeps its card. */
export const appInsteadOfInstall = (env, store = storeOf('localStorage')) => ownAndroidBrowser(env) && !!keptHere(store)
/** whether to offer 「앱에서 열기」 here: such a browser, and the line not put away for now (「닫기」 — a day) */
export function offerOpenInApp(env, { store = storeOf('localStorage'), now = Date.now() } = {}) {
  if (!ownAndroidBrowser(env)) return false
  const kept = keptHere(store)
  return !!kept && !(Number(kept.until) > now)
}
export function putAwayOpenInApp(store = storeOf('localStorage'), now = Date.now()) {
  try {
    const kept = JSON.parse(store.getItem(HERE) || 'null')
    if (kept) store.setItem(HERE, JSON.stringify({ ...kept, until: now + 24 * 3600 * 1000 }))
  } catch { /* shown again */ }
}

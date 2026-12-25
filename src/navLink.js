// 길 안내 (spec openspec/specs/context-app-links, server lib/agenda/place.js · route.js): a plan's 「길 안내」 opens the person's map app on the words of its
// place — in the Android app through its bridge (window.AndroidBridge navApps · openNav · openNavStore — the app builds the link from its own
// list of apps, the page only names the app and the words), anywhere else (a browser, the installed web app, the desktop app, an older Android
// app without these) as Kakao's map on the web in a new window (「지도에서 보기」 — the official 「지도 URL」 /link/search/<words>).
// The functions take the bridge (and the window) as arguments so the tests give fakes (server/test/navLink.test.js).
import { bridgeOf } from './androidAlarm.js'

// the apps the Android app opens (android/…/NavApps.kt — the same ids), in the order the sheet shows them
// (missing: what the card says when the chosen app is not on this phone — each its own sentence, so the particle fits the name)
// 바로 길 안내 (change android-nav-direct-route — server lib/agenda/route.js, app NavApps.kt route links): 티맵 · 카카오내비 open only on a
// route to a place found (route: true), and only where the company has their key (prefs.route.apps)
export const NAV_APPS = [
  { id: 'naver', label: '네이버 지도', missing: '네이버 지도가 이 휴대폰에 없어요' },
  { id: 'kakaomap', label: '카카오맵', missing: '카카오맵이 이 휴대폰에 없어요' },
  { id: 'system', label: '휴대폰에 맡기기', missing: '이 휴대폰에는 지도를 열 앱이 없어요' },
  { id: 'tmap', label: '티맵', missing: '티맵이 이 휴대폰에 없어요', route: true, searchless: '티맵은 정확한 곳을 찾았을 때만 열 수 있어요. 검색으로 열 앱을 골라 주세요.' },
  { id: 'kakaonavi', label: '카카오내비', missing: '카카오내비가 이 휴대폰에 없어요', route: true, searchless: '카카오내비는 정확한 곳을 찾았을 때만 열 수 있어요. 검색으로 열 앱을 골라 주세요.' },
]
export const SEARCH_APPS = NAV_APPS.filter((a) => !a.route).map((a) => a.id)
export const ROUTE_ONLY = NAV_APPS.filter((a) => a.route).map((a) => a.id)
export const appLabel = (id) => NAV_APPS.find((a) => a.id === id)?.label || id
export const searchlessWords = (id) => NAV_APPS.find((a) => a.id === id)?.searchless || '검색으로 열 앱을 골라 주세요.'
export const missingWords = (id) => NAV_APPS.find((a) => a.id === id)?.missing || '이 휴대폰에는 지도를 열 앱이 없어요'

/** the page runs in an Android app that can open a map app (0.3.0 and later) */
export function canOpenApps(bridge = bridgeOf()) {
  return !!bridge && typeof bridge.openNav === 'function'
}

/** the page runs in an Android app that opens a route to a place (0.3.2 and later) */
export function canRoute(bridge = bridgeOf()) {
  return canOpenApps(bridge) && typeof bridge.openRoute === 'function'
}

/** which of the apps this phone has → [{id, label, installed}] (all not installed when the app cannot say); only: the ids to list */
export function navApps(bridge = bridgeOf(), only = SEARCH_APPS) {
  let got = []
  try { got = JSON.parse(bridge?.navApps?.() || '[]') } catch { got = [] }
  const has = new Map((Array.isArray(got) ? got : []).filter((a) => a && typeof a.id === 'string').map((a) => [a.id, a.installed === true]))
  return NAV_APPS.filter((a) => only.includes(a.id)).map((a) => ({ ...a, installed: has.get(a.id) === true }))
}

/** open the app on these words → 'opened' | 'missing' | 'bad' (the app said no, or could not be asked: 'missing') */
export function openApp(app, query, bridge = bridgeOf()) {
  if (!canOpenApps(bridge)) return 'missing'
  try {
    const r = String(bridge.openNav(JSON.stringify({ app, query })) || '')
    return ['opened', 'missing', 'bad'].includes(r) ? r : 'missing'
  } catch { return 'missing' }
}

/** open the app on a route to this place → 'opened' | 'missing' | 'bad'. dest: {name, lat, lon, id} as the server found it; key: the app key
 * 티맵 · 카카오내비 need (handed over for this press only — nothing keeps it). The app builds the link (NavApps.kt); the page names the app,
 * the place and its coordinates. */
export function openRoute(app, dest, key = null, bridge = bridgeOf()) {
  if (!canRoute(bridge) || !dest) return 'missing'
  try {
    const r = String(bridge.openRoute(JSON.stringify({ app, name: String(dest.name || ''), lat: Number(dest.lat), lon: Number(dest.lon),
      ...(dest.id ? { id: String(dest.id) } : {}), ...(key ? { key } : {}) })) || '')
    return ['opened', 'missing', 'bad'].includes(r) ? r : 'missing'
  } catch { return 'missing' }
}

/** the app's page in the Play store */
export function openStore(app, bridge = bridgeOf()) {
  try { return String(bridge?.openNavStore?.(app) || 'missing') } catch { return 'missing' }
}

/** Kakao's map on the web, searched for these words (PC and phone browsers alike) */
export const webMapUrl = (query) => `https://map.kakao.com/link/search/${encodeURIComponent(String(query || ''))}`
export function openWebMap(query, win = typeof window !== 'undefined' ? window : null) {
  try { win?.open(webMapUrl(query), '_blank', 'noopener,noreferrer') } catch { /* nothing to open */ }
}

/** the plan a Home notice is about → the plan (with its `nav`) or null: a 출장 준비 notice names it in its link; a reminder's link is where
 * the plan was agreed (server lib/agenda/store.js sourceUrl), and only one plan of the list may have it — two plans of one message: none */
export function planOfNotice(n, items = [], trips = []) {
  if (!n?.url) return null
  if (n.type === 'agenda_trip') {
    const m = /^\/pro\/agenda\/([0-9a-f-]{36})\/trip$/.exec(String(n.url))
    if (!m) return null
    return (trips || []).find((t) => t.id === m[1]) || (items || []).find((x) => x.id === m[1]) || null
  }
  if (n.type !== 'agenda') return null
  const same = (items || []).filter((x) => x?.source?.url && x.source.url === n.url)
  return same.length === 1 ? same[0] : null
}

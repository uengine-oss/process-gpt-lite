// 파일 하나를 보는 바깥 링크 — 화면 쪽의 규칙(2026-12-11 「카톡이나 이런 걸로 공유할 수도 있잖아 … 로그인을 해야만 이 컨텐츠를 볼 수 있지」 —
// change openspec/changes/file-share-external-link, 스펙 file-share-link; 서버 server/lib/shareLinks.js).
//   · the link page's value kept in this window while the person signs in (sessionStorage, 30 minutes) — the sign-in comes back to it
//     (LoginView.vue · AuthDone.vue), never to the app's first page; taken once
//   · what the sender's app gets (navigator.share), the address shown short, a viewer's line
// No page, no network: server/test/shareLinkPage.test.js runs it in node.
const KEY = 'pgl-share-link'
export const LINK_KEEP_MS = 30 * 60 * 1000
const TOKEN = /^[A-Za-z0-9_-]{54}$/
const storeOf = () => { try { return window.sessionStorage } catch { return null } }

/** keep the link page's value while the person signs in (false: this window cannot keep it) */
export function stashLink(token, { from = '', store = storeOf(), now = Date.now() } = {}) {
  if (!TOKEN.test(String(token || ''))) return false
  try { store.setItem(KEY, JSON.stringify({ token, from: String(from || '').slice(0, 80), at: now })) } catch { return false }
  return true
}
/** the kept one, still in time ({token, from}) or null — read only (the sign-in page shows whose file it is) */
export function pendingLink({ store = storeOf(), now = Date.now() } = {}) {
  let kept = null
  try { kept = JSON.parse(store.getItem(KEY) || 'null') } catch { kept = null }
  const at = Number(kept?.at)
  if (!kept || !TOKEN.test(String(kept.token || '')) || !Number.isFinite(at) || now < at || now - at > LINK_KEEP_MS) return null
  return { token: kept.token, from: String(kept.from || '') }
}
/** the kept one, taken (gone from this window either way) — where a finished sign-in goes: '/s/<value>', or '' */
export function takeLink({ store = storeOf(), now = Date.now() } = {}) {
  const p = pendingLink({ store, now })
  try { store.removeItem(KEY) } catch { /* nothing kept */ }
  return p ? `/s/${p.token}` : ''
}

/** what the phone's share sheet gets: the server's words (the sender's name and the file's), and the link */
export const sharePayload = (link) => ({ title: String(link?.name || ''), text: String(link?.text || ''), url: String(link?.url || '') })
/** what 「링크 복사」 puts on the clipboard: the words, then the link on its own line */
export const copyText = (link) => [link?.text, link?.url].filter(Boolean).join('\n')
/** the link as one short line: the address's start and end, the middle left out */
export function shortUrl(url, max = 44) {
  const s = String(url || '').replace(/^https?:\/\//, '')
  if (s.length <= max) return s
  const head = Math.ceil((max - 1) * 0.6)
  return `${s.slice(0, head)}…${s.slice(s.length - (max - 1 - head))}`
}
/** an absolute address for a path the server gave (a server that could not tell the page's address gives the path alone) */
export function absoluteUrl(link, origin, base = '') {
  const u = String(link?.url || '')
  if (/^https?:\/\//.test(u)) return u
  return `${String(origin || '').replace(/\/+$/, '')}${base}${String(link?.path || u)}`
}

/** 「방금」 · 「3분 전」 · 「2시간 전」 · 「4일 전」 · 「12. 3.」 */
export function agoText(at, now = Date.now()) {
  if (!at) return ''
  const s = (now - new Date(at).getTime()) / 1000
  if (s < 60) return '방금'
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`
  const d = new Date(at)
  return `${d.getMonth() + 1}. ${d.getDate()}.`
}
/** 「12월 10일까지 열려요」 — the day the link ends */
export function untilText(at) {
  if (!at) return ''
  const d = new Date(at)
  return `${d.getMonth() + 1}월 ${d.getDate()}일까지 열려요`
}
/** one person who opened it: 「열어 봄 · 방금 · 2번」 */
export const viewerLine = (v, now = Date.now()) => `열어 봄 · ${agoText(v?.firstOpenedAt, now)} · ${Number(v?.opens) || 1}번`

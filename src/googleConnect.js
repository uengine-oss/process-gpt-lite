// Connecting Google (server lib/googleConnect.js). Signing in to Lite (the ProcessGPT sign-in, an e-mail code) only says who the
// person is: Gmail · Drive · Sheets need this connection, a grant of its own. The default from a page is one tap:
//   - 「Google 연결(로그인한 계정으로)」 (connectAsLogin): this browser goes to Google's consent screen with the signed-in address
//     offered first, so Google picks that same account (no password when this browser is signed in to Google with it), and comes
//     back to the page it left (?google=connected — components/GoogleBack.vue says so there, and when the account is another one).
// Two more ways:
//   - in the server browser (the default): the 「Google 연결」 card goes up in the main chat and its full view
//     opens with 직접 제어 already on, so the person signs in to Google there. That one sign-in connects
//     the mail and leaves the server browser signed in to Google (NotebookLM and the other Google sites).
//   - 휴대폰에서 연결: this browser goes to Google's consent screen and comes back to 설정 › 계정 — the mail
//     only (Google may refuse a sign-in in the server browser; then the card offers this).
import { api } from './api.js'
import { BASE } from './base.js'
import { narrow } from './viewport.js'

// → the card's id; the caller's screen (settings, a sheet) is left for the chat
export async function connectInBrowser(app, router) {
  const r = await api('/auth/google/connect', { method: 'POST', body: { mode: 'browser', origin: location.origin } })
  if (router) await router.push('/chat')
  // a phone: the chat (where the card is) under the full view, not Home
  if (narrow.value) app.dockOpen = false
  if (!(app.messages[r.threadId] || []).some((m) => m.id === r.taskId)) await app.load(r.threadId)
  app.takeover = r.taskId
  app.handoff = r.taskId
  return r.taskId
}

// scopes: more than the usual (['sheets'] — 「시트 쓰기 허용」 on a panel bound to a Google sheet)
export async function connectOnPhone(opts) {
  const scopes = Array.isArray(opts?.scopes) ? opts.scopes : []
  const r = await api('/auth/google/connect', { method: 'POST', body: { mode: 'phone', origin: location.origin, ...(scopes.length ? { scopes } : {}) } })
  location.href = r.url
}

// 「Google 연결(로그인한 계정으로)」. scopes: ['sheets'] only where sheet writing is needed (「시트 쓰기 허용」)
export async function connectAsLogin(opts) {
  const scopes = Array.isArray(opts?.scopes) ? opts.scopes : []
  // (the app's own path, without the address prefix it is served under: the server puts it after its own base)
  const back = (BASE && location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname) || '/'
  const r = await api('/auth/google/connect', { method: 'POST', body: { mode: 'here', origin: location.origin, back, ...(scopes.length ? { scopes } : {}) } })
  location.href = r.url
}

// { enabled, connected, email (the Google account), loginEmail (the signed-in one), other, read, write, notice } — the person's own
export const googleStatus = () => api('/auth/google/status')

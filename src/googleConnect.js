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

// scopes: more than the usual (['sheets'] — 「시트 쓰기 허용」 on a panel bound to a Google sheet; ['drive_upload'] — 「Drive 에 올리기 허용」)
export async function connectOnPhone(opts) {
  const scopes = Array.isArray(opts?.scopes) ? opts.scopes : []
  const r = await api('/auth/google/connect', { method: 'POST', body: { mode: 'phone', origin: location.origin, ...(scopes.length ? { scopes } : {}) } })
  location.href = r.url
}

// 「Google 연결(로그인한 계정으로)」 — this browser, back to this page. scopes: ['sheets'] only where sheet writing is needed
// (「시트 쓰기 허용」: then Google offers the account already connected — adding a scope never moves the connection). Screens call
// connectWithCare, which asks first whenever the connection could move.
export async function connectAsLogin(opts) {
  const scopes = Array.isArray(opts?.scopes) ? opts.scopes : []
  // (the app's own path, without the address prefix it is served under: the server puts it after its own base)
  const back = (BASE && location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname) || '/'
  const r = await api('/auth/google/connect', { method: 'POST', body: { mode: 'here', origin: location.origin, back, ...(scopes.length ? { scopes } : {}) } })
  location.href = r.url
}

// { enabled, connected, email (the Google account), loginEmail (the signed-in one), other, read, write, upload (Drive uploads), notice } — the person's own
export const googleStatus = () => api('/auth/google/status')

// The one way the screens start 「Google 연결(로그인한 계정으로)」 · 「로그인 계정으로 다시 연결」 · 「시트 쓰기 허용」. It asks first
// (window.confirm) when the connection could move or the request came from a panel's own code:
//   - sheets (「시트 쓰기 허용」): names the connected account Google offers — the same account, sheet writing added
//   - drive_upload (「Drive 에 올리기 허용」 — a chat chip, Settings › Accounts): the same, uploading to that account's Drive added
//   - another account is connected (「로그인 계정으로 다시 연결」): names both accounts and says the mail reading moves to the signed-in
//     account's mailbox (a full connection replaces the other account's, mailbox included)
//   - always (a panel's code asked — its code may be an agent's): says where it goes
// A first connection from the app's own button goes straight on (one tap). → false when the person said no.
export async function connectWithCare({ scopes = [], always = false } = {}) {
  const s = await googleStatus().catch(() => null)
  const sheets = scopes.includes('sheets')
  const back = ' 끝나면 이 화면으로 돌아와요.'
  let ask = ''
  const drive = scopes.includes('drive_upload')
  const offered = s?.email ? ` Google 화면에 지금 연결된 계정(${s.email})이 먼저 선택돼요.` : ''
  if (drive && !sheets) ask = `Google 동의 화면으로 가서 Drive 에 파일 올리기를 허용할까요? Lite 가 만든 파일과 폴더만 다룰 수 있어요.${offered}${back}`
  else if (sheets) ask = `Google 동의 화면으로 가서 시트 쓰기 권한을 허용할까요?${s?.email ? ` Google 화면에 지금 연결된 계정(${s.email})이 먼저 선택돼요.` : ''}${back}`
  else if (s?.other) ask = `연결된 Google 계정(${s.email}) 대신 로그인 계정(${s.loginEmail})으로 다시 연결할까요? 메일 읽기도 로그인 계정의 메일함으로 옮겨 가요.${back}`
  else if (always) ask = `Google 동의 화면으로 가서 Google 을 연결할까요?${s?.loginEmail ? ` Google 화면에 로그인한 계정(${s.loginEmail})이 먼저 선택돼요.` : ''}${back}`
  if (ask && !window.confirm(ask)) return false
  await connectAsLogin({ scopes })
  return true
}

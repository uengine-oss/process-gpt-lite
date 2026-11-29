// The Google connection and the signed-in (SSO) account (spec google-connect 「Google 연결은 로그인한 계정으로 한 번에」).
// Signing in to Lite — the ProcessGPT gateway's shared Supabase Google sign-in, or an e-mail code — gives Lite the person's
// identity only, never a Drive · Sheets · Gmail token: those come with 「Google 연결」, a grant of its own on the company's
// OAuth client (lib/googleConnect.js). These helpers tie that grant to the signed-in account:
//   - hintFor: the account Google's consent screen offers first (login_hint). 「Google 연결(로그인한 계정으로)」 (mode 'here')
//     offers the signed-in address, so Google picks that very account — no password when this browser is already signed in to it
//   - otherAccount / otherAccountText: a connected Google account that is not the signed-in one, said plainly (a sheet or a file
//     of the signed-in account is not visible to another account: Google answers 404 or 403, never "wrong account")
//   - backPath / backUrl: where 「Google 연결(로그인한 계정으로)」 comes back to — the page it was started from, on this app
// Pure: no database, no network. Nothing here logs an address, and nothing is stored: the comparison is made when it is needed,
// from the connection the vault already keeps (its Google address) and the signed-in address of the request.
import { L } from './lang.js'

const norm = (s) => String(s || '').trim().toLowerCase()
// whether both addresses are known and differ (case and surrounding spaces aside): an unknown one is never "another account"
export const otherAccount = (connected, login) => !!(norm(connected) && norm(login) && norm(connected) !== norm(login))

// what: 'sheet' (the sheet panels, settings) · 'file' (Drive)
export function otherAccountText(connected, login, what = 'sheet') {
  const ko = what === 'file' ? '파일이' : '시트가'
  const en = what === 'file' ? 'the file belongs' : 'the sheet belongs'
  return L(`연결된 Google 계정(${connected})이 로그인 계정(${login})과 달라요 — ${ko} 로그인 계정 것이면 로그인 계정으로 다시 연결하세요.`,
    `The connected Google account (${connected}) is not the account you signed in with (${login}). If ${en} to the signed-in account, connect again with that account.`)
}

// The account the consent screen offers first. mode 'here' (「Google 연결(로그인한 계정으로)」): the signed-in address, always —
// also when it only adds sheet writing. Otherwise as before: a consent that only adds a scope (extra) offers the account already
// connected (the sheet was read with it), anything else the signed-in address.
export function hintFor({ mode, loginEmail = '', connected = '', extra = [] } = {}) {
  if (mode === 'here') return String(loginEmail || '')
  return String(((Array.isArray(extra) && extra.length) ? connected : '') || loginEmail || '')
}

// The app's own path to come back to (no scheme, no host, no query): anything else is Settings › Accounts
export const backPath = (v) => (typeof v === 'string' && /^\/(?![/\\])[A-Za-z0-9\-._~/%]{0,300}$/.test(v) && !v.includes('..') ? v : '/settings/accounts')

// Where a connection started in this browser lands: 'here' on the page it came from, 'phone' on Settings › Accounts — with
// google=connected, or google_error=<words> (words without any address: the URL can reach an access log)
export function backUrl(st, { error } = {}) {
  const to = st.mode === 'here' ? backPath(st.back) : '/settings/accounts'
  return `${st.base}${to}?${error ? `google_error=${encodeURIComponent(error)}` : 'google=connected'}`
}

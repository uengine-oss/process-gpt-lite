// The Google connection and the signed-in (SSO) account (spec google-connect 「Google 연결은 로그인한 계정으로 한 번에」).
// Signing in to Lite — the ProcessGPT gateway's shared Supabase Google sign-in, or an e-mail code — gives Lite the person's
// identity only, never a Drive · Sheets · Gmail token: those come with 「Google 연결」, a grant of its own on the company's
// OAuth client (lib/googleConnect.js). These helpers tie that grant to the signed-in account:
//   - hintFor: the account Google's consent screen offers first (login_hint). 「Google 연결(로그인한 계정으로)」 (mode 'here')
//     offers the signed-in address, so Google picks that very account — no password when this browser is already signed in to it.
//     Adding a scope (「시트 쓰기 허용」) offers the account already connected: it never moves the connection to another account —
//     that is 「로그인 계정으로 다시 연결」 only, a full connection the person confirms (src/googleConnect.js connectWithCare)
//   - otherAccount / otherAccountText: a connected Google account that is not the signed-in one, said plainly (a sheet or a file
//     of the signed-in account is not visible to another account: Google answers 404 or 403, never "wrong account")
//   - backPath / backUrl: where 「Google 연결(로그인한 계정으로)」 comes back to — the page it was started from, on this app — with
//     ?google=connected or ?google_error=<one of CONNECT_ERRORS> (a code, never words: src/googleBackWords.js has the sentences)
// Pure: no database, no network. Nothing here logs an address, and nothing is stored: the comparison is made when it is needed,
// from the connection the vault already keeps (its Google address) and the signed-in address of the request.
import { L } from './lang.js'

const norm = (s) => String(s || '').trim().toLowerCase()
// whether both addresses are known and differ (case and surrounding spaces aside): an unknown one is never "another account"
export const otherAccount = (connected, login) => !!(norm(connected) && norm(login) && norm(connected) !== norm(login))
// whether two addresses are known and the same account (case and surrounding spaces aside): an unknown one is never the same
export const sameAccount = (a, b) => !!norm(a) && norm(a) === norm(b)

// what: 'sheet' (the sheet panels, settings) · 'file' (Drive)
export function otherAccountText(connected, login, what = 'sheet') {
  const ko = what === 'file' ? '파일이' : '시트가'
  const en = what === 'file' ? 'the file belongs' : 'the sheet belongs'
  return L(`연결된 Google 계정(${connected})이 로그인 계정(${login})과 달라요 — ${ko} 로그인 계정 것이면 로그인 계정으로 다시 연결하세요.`,
    `The connected Google account (${connected}) is not the account you signed in with (${login}). If ${en} to the signed-in account, connect again with that account.`)
}

// The account the consent screen offers first: a consent that only adds a scope (extra — 「시트 쓰기 허용」) offers the account
// already connected (the sheet was read with it; the signed-in address when nothing is connected), in every mode; anything else —
// 「Google 연결(로그인한 계정으로)」 · 「로그인 계정으로 다시 연결」 · the server browser · the phone — the signed-in address.
export function hintFor({ loginEmail = '', connected = '', extra = [] } = {}) {
  return String(((Array.isArray(extra) && extra.length) ? connected : '') || loginEmail || '')
}

// The app's own path to come back to (no scheme, no host, no query, no way up — also not spelled with %-escapes): anything else is
// Settings › Accounts
const PATH = /^\/(?![/\\])[A-Za-z0-9\-._~/%]{0,300}$/
export function backPath(v) {
  if (typeof v !== 'string' || !PATH.test(v)) return '/settings/accounts'
  let plain
  try { plain = decodeURIComponent(v) } catch { return '/settings/accounts' }
  return plain.includes('..') || plain.includes('\\') || plain.startsWith('//') || /[\u0000-\u001f]/.test(plain) ? '/settings/accounts' : v
}

// What a connection that comes back to a page may say went wrong: these codes only (the screen has a fixed sentence for each —
// src/googleBackWords.js — and shows nothing for any other value)
export const CONNECT_ERRORS = ['expired', 'other_browser', 'other_workspace', 'denied', 'google_failed', 'no_code', 'client_removed', 'exchange_failed',
  'unverified_email', 'consent_no_sheets', 'consent_no_drive_upload', 'consent_no_gmail', 'consent_other_account', 'consent_dropped_mail', 'failed']
export const errorCodeOf = (e) => (CONNECT_ERRORS.includes(e?.code) ? e.code : 'failed')

// Where a connection started in this browser lands: 'here' on the page it came from, 'phone' on Settings › Accounts — with
// google=connected, or google_error=<code> (CONNECT_ERRORS; anything else is 'failed')
export function backUrl(st, { error } = {}) {
  const to = st.mode === 'here' ? backPath(st.back) : '/settings/accounts'
  return `${st.base}${to}?${error ? `google_error=${CONNECT_ERRORS.includes(error) ? error : 'failed'}` : 'google=connected'}`
}

// a log line's words with any e-mail address taken out
export const noAddress = (t) => String(t ?? '').replace(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+/g, '[address]')

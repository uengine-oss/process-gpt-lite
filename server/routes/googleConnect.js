// Connecting a signed-in person's Google account (spec google-connect) — the routes, out of server/index.js so a test can mount
// them on a small app with the real state, exchange, save and redirects (the server's own side effects come in as deps):
//   POST /api/auth/google/connect   {mode: 'browser' | 'phone' | 'here', scopes?: ['sheets'] | ['drive_upload'], back?: '/path', origin?}
//     scopes ['drive_upload'] (「Drive 에 올리기 허용」) is a consent of its own (lib/mail.js OWN_GRANT — Google refuses drive.file with the main
//     connection's youtube.readonly): alone, 'here' or 'phone' only (else 400), and only once Google is connected (else 409 google_not_connected)
//     'browser' (default): the 「Google 연결」 card in the server browser → {taskId, threadId}
//     'phone' · 'here': this browser → {url} of Google's consent screen, the state cookie set on this response. 'here' is
//     「Google 연결(로그인한 계정으로)」: the signed-in address offered first, back to `back` afterwards (lib/googleAccount.js)
//   GET  /api/auth/google/callback  where Google comes back: the installed sign-in (mode login) or a connection
// A connection that comes back to a page says how it went with ?google=connected or ?google_error=<code> — a code of
// lib/googleAccount.js CONNECT_ERRORS only, never words (a link must not put its own text on the app's pages, and words
// can name Google accounts). Nothing here logs an address.
import express from 'express'
import { config } from '../config.js'
import { q } from '../lib/supa.js'
import * as gconnect from '../lib/googleConnect.js'
import * as googleClient from '../lib/googleClient.js'
import { googleAuthUrl, googleExchange, extraScopes, OWN_GRANT } from '../lib/mail.js'
import { consentHint, saveGoogleConsent, heldFor, grantOf } from '../lib/sheetPanels/gsheet.js'
import { hintFor, backPath, backUrl, otherAccount, errorCodeOf, noAddress } from '../lib/googleAccount.js'
import { L, isEn, withLang } from '../lib/lang.js'

export const stateCookie = (res, base, state, mode) => {
  const c = gconnect.cookieFor(base, state, mode)
  res.cookie(c.name, c.value, { httpOnly: true, sameSite: 'lax', secure: c.secure, maxAge: c.maxAgeMs, path: c.path })
}
// (cleared with what it was set with — a clear without the domain is another, host-only cookie)
export const clearStateCookie = (res, base) => {
  const c = base ? gconnect.cookieFor(base, '', 'phone') : null
  res.clearCookie(gconnect.STATE_COOKIE, { path: gconnect.cookiePath(), ...(c ? { httpOnly: true, sameSite: 'lax', secure: c.secure } : {}) })
}
// the app's address for the page that asked (gateway: its company address, by the Origin header the
// browser sets, else the one the page says — checked by the same rule)
export const baseOf = (req) => [req.headers.origin, req.body?.origin, req.query?.origin].map((o) => o && gconnect.pageBase(o)).find(Boolean) || (config.tenantFromHeader ? null : gconnect.pageBase())
// a page of its own for where no app screen can take the person (the server browser, a request gone stale)
export function googlePage(res, { ok, text, status = 200 }) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
  res.status(status).set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Type': 'text/html; charset=utf-8' })
  res.send(`<!doctype html><html lang="${isEn() ? 'en' : 'ko'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ok ? L('Google 연결됨', 'Google connected') : L('Google 연결', 'Connect Google'))}</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;background:#f5f5f7;color:#1d1d1f">
<main style="max-width:420px;padding:32px;text-align:center"><p style="font-size:44px;margin:0">${ok ? '✓' : '!'}</p><h1 style="font-size:22px;font-weight:600;margin:12px 0">${esc(ok ? L('Google 에 연결했어요', 'Google is connected') : L('Google 연결을 마치지 못했어요', "Google couldn't be connected"))}</h1>
<p style="font-size:16px;line-height:1.55;color:#515154">${esc(text)}</p></main></body></html>`)
}

const coded = (code, message) => Object.assign(new Error(message), { code })

// deps: browser — { browserBusy, connectGoogle, googleConnected } (lib/browser.js); mainThread (lib/store.js); finishLogin and
// rememberGooglePicture (the installed sign-in); ensureHubBinding (mcp/connectors.js); onboardConnected (the chat's note);
// pollMail(userId) (the first mail read); fromAgentBrowser(req) (lib/agentBrowserGuard.js)
export function googleConnectRoutes({ auth, browser, mainThread, finishLogin, rememberGooglePicture, ensureHubBinding, onboardConnected, pollMail, fromAgentBrowser }) {
  const r = express.Router()

  r.post('/auth/google/connect', auth, async (req, res) => {
    try {
      const mode = ['phone', 'here'].includes(req.body?.mode) ? req.body.mode : 'browser'
      const base = baseOf(req)
      if (!base) return res.status(400).json({ error: L('이 주소에서는 Google 연결을 시작할 수 없어요.', "A Google connection can't be started from this address.") })
      const client = await googleClient.clientFor()
      if (!client) return res.status(409).json({ error: L('이 회사에는 아직 Google 연결이 설정되지 않았어요. 관리자가 설정 › 시스템 설정 › 회사 Google 연결에 OAuth 클라이언트를 넣어야 해요.', "Google connections aren't set up for this company yet. An administrator has to add the OAuth client in Settings › System › Company Google connection.") })
      const extra = extraScopes(req.body?.scopes)
      const alone = extra.some((n) => OWN_GRANT[n])
      if (alone && (extra.length > 1 || mode === 'browser')) {
        return res.status(400).json({ error: L('「Drive 에 올리기 허용」은 다른 권한과 함께 묻지 않고, 이 브라우저나 휴대폰에서만 물어요.', '"Allow Drive uploads" is asked on its own, in this browser or on the phone.') })
      }
      if (alone && !(await grantOf(req.user.id)).connected) return res.status(409).json({ error: L('Google 을 먼저 연결해 주세요.', 'Please connect Google first.'), code: 'google_not_connected' })
      if (mode === 'browser') {
        const busy = browser.browserBusy(req.user.id)
        if (busy) return res.status(409).json({ error: L(`서버 브라우저가 지금 다른 작업('${busy}')을 하고 있어요. 그 작업이 끝나거나 멈춘 뒤 다시 연결하거나, 「휴대폰에서 연결」로 연결해 주세요.`, `The server browser is busy with another task ('${busy}'). Connect again when it is done or stopped, or use "Connect on phone".`), busy: true })
      }
      // (scopes: ['sheets'] — 「시트 쓰기 허용」 on a panel bound to a Google sheet asks for sheet writing as well, offering the Google
      // account already connected — the one the sheet was read with: adding a scope never moves the connection to another account)
      // (loginEmail: the signed-in address, kept with the state in this server's memory only, to tell after the consent whether the
      // connected Google account is another one — never logged, never stored)
      const { state, verifier } = gconnect.newState({ mode, userId: req.user.id, tenant: config.tenantId, base, lang: req.lang, extra, loginEmail: req.user.email,
        ...(mode === 'here' ? { back: backPath(req.body?.back) } : {}) })
      const hint = hintFor({ mode, loginEmail: req.user.email, connected: extra.length ? await consentHint(req.user.id) : '', extra })
      // (held: the sheet writing the connection already has, asked again when Google offers that same account — never include_granted_scopes)
      const held = alone ? [] : await heldFor(req.user.id, hint)
      const url = googleAuthUrl(state, { client, redirectUri: gconnect.redirectUriOf(base), connectMail: true, verifier, hint, extra, held })
      if (mode === 'phone' || mode === 'here') {
        stateCookie(res, base, state, mode)
        return res.json({ url })
      }
      const t = await mainThread(req.user.id)
      const own = (u) => { try { return String(u).startsWith(`${base}/api/auth/google/`) } catch { return false } }
      try {
        const { taskId } = await browser.connectGoogle({ userId: req.user.id, threadId: t.id, url, cookie: gconnect.cookieFor(base, state, mode), ours: own })
        gconnect.setTask(state, taskId)
        res.json({ taskId, threadId: t.id })
      } catch (e) {
        gconnect.dropState(state)
        throw e
      }
    } catch (e) { res.status(e.status || 500).json({ error: e.message }) }
  })

  r.get('/auth/google/callback', async (req, res) => {
    let st = null, refused = null
    try {
      st = gconnect.takeState(req.query.state, req.headers.cookie, config.tenantId)
    } catch (e) {
      // (no state of ours, or not this browser's: there is nobody to tell but this page)
      if (!e.st) return googlePage(res, { ok: false, status: 400, text: e.message })
      st = e.st
      refused = e
    }
    clearStateCookie(res, st.base)
    res.set('Cache-Control', 'no-store')
    res.set('Referrer-Policy', 'no-referrer')
    // (an agent's browser — this server's own, marked — comes back here only from a connection it was given: never a sign-in, nor a
    // connection started on the person's phone; lib/agentBrowserGuard.js)
    if (fromAgentBrowser(req) && st.mode !== 'browser') return withLang(st.lang || 'ko', () => googlePage(res, { ok: false, status: 403, text: L('에이전트 브라우저에서는 로그인하지 않아요.', 'The agent\'s browser does not sign in.') }))
    await withLang(st.lang || 'ko', async () => {
      // (login: the sign-in page as before; browser: the card says why, in words; phone · here: a code only)
      const fail = (e) => {
        if (st.mode === 'login') return res.redirect(`${st.base}/login?error=${encodeURIComponent(e.message)}`)
        // (a failed try on the phone leaves a server-browser connection that is still waiting alone)
        if (st.mode === 'browser') {
          browser.googleConnected(st.userId, { ok: false, error: e.message }, st.taskId)
          return res.redirect(gconnect.doneUrlOf(st.base, { error: e.message, lang: st.lang }))
        }
        return res.redirect(backUrl(st, { error: errorCodeOf(e) }))
      }
      try {
        if (refused) throw refused
        if (req.query.error) throw req.query.error === 'access_denied' ? coded('denied', L('Google에서 허용하지 않았어요.', 'Access was not allowed on Google.')) : coded('google_failed', L('Google 로그인에 실패했어요.', 'Google sign-in failed.'))
        if (typeof req.query.code !== 'string') throw coded('no_code', L('Google 인증 코드가 없어요.', 'There is no Google authorization code.'))
        const client = await googleClient.clientFor(st.tenant)
        if (!client) throw coded('client_removed', L('이 회사의 Google 연결 설정이 지워졌어요. 관리자에게 알려 주세요.', "This company's Google connection settings were removed. Please tell an administrator."))
        const { tok, me } = await googleExchange(req.query.code, st.verifier, { client, redirectUri: st.redirectUri })
        if (st.mode === 'login') {
          const login = await finishLogin(me.email, me.name)
          // the Google account's picture: the default picture of who signs in with Google (routes/profilePicture.js)
          await rememberGooglePicture(login.user.id, me.picture).catch((e) => console.warn('[picture] google', e.code || e.name))
          return res.redirect(gconnect.loginDoneUrlOf(st.base, login, st.signIn))
        }
        // the person who started it, in the tenant they started it in — whichever Google account they picked. A consent that only added
        // sheet writing needs that (not Gmail), and never replaces the connection with another account's or one without the mail it had
        // (lib/sheetPanels/gsheet.js saveGoogleConsent: the old connection stays, the reason goes back to the page)
        const userId = st.userId
        const consent = await saveGoogleConsent({ userId, tok, me, client, tenant: st.tenant, extra: st.extra })
        // kept either way; Settings · the page it comes back to say so (GET /api/auth/google/status), the server browser's card too
        const other = otherAccount(me.email, st.loginEmail)
        ensureHubBinding(userId, st.tenant).catch(() => {})
        // (the mailbox only when Gmail reading is granted: allowing sheet writing without it leaves the mail as it was. Allowing sheet
        // writing is the same account, so the mailbox stays where it is; another account comes only from a full (re)connection)
        if (consent.mail) {
          await q(`insert into pro_mail_accounts(user_id,provider,address) values ($1,'gmail',$2)
                   on conflict (user_id) do update set provider='gmail', address=$2`, [userId, me.email])
          onboardConnected(userId, L(`${me.email} 연결됨`, `${me.email} connected`)).catch(() => {})
          setTimeout(() => pollMail(userId).catch((e) => console.warn('[mail]', e.code || e.name)), 6000).unref?.()
        }
        // done on the phone, too, ends a server-browser connection still waiting: the mail is connected
        browser.googleConnected(userId, { ok: true, email: me.email, via: st.mode, other }, st.mode === 'browser' ? st.taskId : null)
        if (st.mode === 'browser') return res.redirect(gconnect.doneUrlOf(st.base, { lang: st.lang }))
        res.redirect(backUrl(st))
      } catch (e) {
        // (the code — and an uncoded failure's words with any address taken out: a consent's refusal names Google accounts)
        console.warn('[google connect]', st.mode, e.code || noAddress(e.message))
        fail(e)
      }
    })
  })
  return r
}

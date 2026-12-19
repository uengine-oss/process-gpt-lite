// A fake Google OAuth on 127.0.0.1 for the Google 연결 tests (PRO_GOOGLE_AUTH_URL / _TOKEN_URL / _USERINFO_URL /
// _GMAIL_URL point here). Nothing here talks to Google.
//   GET  /o/oauth2/v2/auth   the consent screen: an e-mail field and 「허용」 (or, with refuse on, a screen
//                            refusing this browser; with error on, Google's own 400 page — what the real one
//                            answered the production server's browser on 11-22). 허용 sets this "Google"'s own sign-in cookie (SID) and
//                            sends the browser to redirect_uri with a code and the state.
//                            Google's rule (change drive-sync-consent-scope, seen on the real consent screen 2026-12-11): drive.file and a
//                            YouTube scope are never asked in one request — 「액세스 차단됨: 승인 오류 … cannot be requested together」 400,
//                            on the screen and at 허용. With include_granted_scopes=true the scopes that account (login_hint · the e-mail
//                            given) already granted this client are folded into the request first, as Google does. grants: what each
//                            account granted each client (a test may seed it — an older connection); a token remembers its scope, and
//                            a token without drive.file may not write to Drive (403, as Google)
//   POST /token              authorization_code (client, secret, redirect_uri, PKCE checked) and refresh_token
//   GET  /userinfo           the account the code was given for
//   GET  /gmail/v1/users/me/messages   the mailbox (empty unless a test fills mailbox.messages): the list leaves out
//                                       what Gmail's search would (-in:sent: a message labelled SENT), newest first;
//        …/messages/<id>?format=full    one message (headers, a text/plain body, labels, internalDate)
//        …/threads/<id>                 a thread's messages oldest first (format=metadata: headers only)
//        …/settings/sendAs              the addresses the account may send as (its own, then mailbox.sendAs)
//   The mailbox answers only a token this "Google" gave out (401 otherwise); mailbox.log keeps the paths it was asked.
//   /drive/v3 · /upload/drive/v3   a Drive (change artifacts-drive-sync): folders, uploads (one request · a session), content replaced,
//                            metadata with md5Checksum, a folder's children (pages), the trash, bytes and Google formats exported. Each account
//                            sees its own files; what the app made (byApp) is all a drive.file grant may change — a person's own file is
//                            refused (403). drive.noRead: accounts whose grant has no drive.readonly (they see only what the app made);
//                            drive.noUpload: no drive.file; drive.full · drive.quota · drive.apiOff: Google's refusals. drive.put · edit ·
//                            trash act as a person in Drive's own screen. hd: { email → company domain } for /userinfo.
// The page is drawn for the server browser's 1280×800 view: the field and the button sit at fixed spots.
import http from 'node:http'
import crypto from 'node:crypto'

export const SPOTS = { email: { x: 640, y: 300 }, password: { x: 640, y: 365 }, allow: { x: 640, y: 430 } }
export const TITLES = { consent: 'Fake Google 로그인', refused: 'Fake Google 로그인할 수 없음', error: 'Fake Google Error 400 (Bad Request)', blocked: 'Fake Google 액세스 차단됨' }
const API = 'https://www.googleapis.com/auth/'
const FILE = `${API}drive.file`
// the pairs Google answers 「cannot be requested together」 for: drive.file with any YouTube scope (seen 2026-12-11 with youtube.readonly;
// youtube · youtube.upload · youtube.force-ssl reported the same elsewhere) → the pair as Google names them, or null
export function refusedTogether(scopes) {
  const all = [...scopes]
  const yt = all.find((x) => String(x).startsWith(`${API}youtube`))
  return all.includes(FILE) && yt ? [FILE, yt] : null
}

// port: a fixed one (an Android emulator reaches it through `adb reverse`), 0 = any. refuseWebView: like Google, the consent screen refuses an
// Android app's WebView (its user agent's 「; wv)」 — Google's disallowed_useragent) — the app's sign-in has to come through the phone's
// browser (change android-google-login-in-app)
export async function startFakeGoogle({ clients = {}, port = 0, refuseWebView = false } = {}) {
  const codes = new Map() // code -> { email, client_id, redirect_uri, challenge, scope }
  const tokens = new Map() // access token -> email
  const log = { auth: [], token: [], userinfo: 0, approve: [] }
  const tokenScopes = new Map() // access or refresh token -> Set of scopes (tokens given without one: no scope check)
  const grants = new Map() // `${client}|${email}` -> Set of scopes that account granted that client
  const grantKey = (client, email) => `${client}|${String(email || '').trim().toLowerCase()}`
  const granted = (client, email) => grants.get(grantKey(client, email)) || new Set()
  // what Google weighs a request with: the scopes asked, and with include_granted_scopes=true the account's earlier grants too
  const weighed = (q, email) => new Set([...String(q.get('scope') || '').split(/\s+/).filter(Boolean),
    ...(q.get('include_granted_scopes') === 'true' ? granted(q.get('client_id'), email) : [])])
  const state = { refuse: false, error: false, scope: null, deny: false }
  const revoked = new Set() // refresh tokens refused with invalid_grant
  // messages: [{ id, threadId, from, to, cc, replyTo, xOriginalSender, subject, text, labels, at (ms) }] · sendAs: [{ sendAsEmail, treatAsAlias?,
  // verificationStatus? }] (after the account's own, isPrimary) · sendAsStatus: an
  // HTTP status to refuse settings/sendAs with (an older grant)
  const mailbox = { messages: [], sendAs: [], sendAsStatus: 0, log: [] }
  const hd = {}
  const drive = makeDrive()
  const page = (title, body) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="margin:0;font-family:sans-serif;background:#fff;height:800px;overflow:hidden">${body}</body>`
  const consent = (q) => page(TITLES.consent, `
<h1 style="position:absolute;left:440px;top:120px;font-size:28px;margin:0">Google 계정으로 로그인</h1>
<p style="position:absolute;left:440px;top:180px;margin:0;color:#555">앱: ${(q.get('client_id') || '').replace(/[<>&"]/g, '')}</p>
<form method="post" action="/approve">
${['client_id', 'redirect_uri', 'state', 'code_challenge', 'scope', 'include_granted_scopes'].map((k) => `<input type="hidden" name="${k}" value="${(q.get(k) || '').replace(/"/g, '&quot;')}">`).join('')}
<input name="email" type="email" autocomplete="username" placeholder="이메일" style="position:absolute;left:${SPOTS.email.x - 200}px;top:${SPOTS.email.y - 30}px;width:400px;height:60px;font-size:20px;border:2px solid #888;background:#e8f0fe">
<input name="password" type="password" autocomplete="current-password" placeholder="비밀번호" style="position:absolute;left:${SPOTS.password.x - 200}px;top:${SPOTS.password.y - 25}px;width:400px;height:50px;font-size:20px;border:2px solid #888">
<button style="position:absolute;left:${SPOTS.allow.x - 100}px;top:${SPOTS.allow.y - 30}px;width:200px;height:60px;border:0;background:#1a73e8;color:#fff;font-size:20px">허용</button>
</form>`)
  const refused = () => page(TITLES.refused, `<h1 style="position:absolute;left:300px;top:200px;font-size:28px">로그인할 수 없음</h1>
<p style="position:absolute;left:300px;top:260px;width:680px;font-size:18px">이 브라우저 또는 앱은 안전하지 않을 수 있습니다. 다른 브라우저를 사용해 보세요.</p>`)
  const blocked = (pair) => page(TITLES.blocked, `<div style="position:absolute;left:120px;top:160px;width:1040px"><h1 style="font-size:32px;font-weight:400;margin:0 0 24px">액세스 차단됨: 승인 오류</h1>
<p style="font-size:16px;line-height:1.5">This request contains scopes that cannot be requested together : [${pair.join(', ')}]</p><p style="font-size:16px">400 오류: invalid_request</p></div>`)
  const failed = () => page(TITLES.error, `<p style="position:absolute;left:340px;top:200px;width:380px;font-size:15px"><b>400.</b> 오류가 발생했습니다.<br><br>요청 형식이 잘못되어 서버에서 요청을 처리할 수 없습니다. 다시 시도하지 마세요. 다른 원인은 확인할 수 없습니다.</p>`)
  const body = (req) => new Promise((r) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => r(new URLSearchParams(raw))) })
  const json = (res, code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)) }
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x')
    if (u.pathname === '/o/oauth2/v2/auth') {
      const pair = refusedTogether(weighed(u.searchParams, u.searchParams.get('login_hint')))
      log.auth.push({ ...Object.fromEntries(u.searchParams), ...(pair ? { blocked: pair } : {}) })
      res.writeHead(state.error || pair ? 400 : 200, { 'Content-Type': 'text/html; charset=utf-8' })
      const webView = refuseWebView && /; wv\)/.test(String(req.headers['user-agent'] || ''))
      if (webView) log.auth[log.auth.length - 1].webView = true
      return res.end(state.error ? failed() : pair ? blocked(pair) : state.refuse || webView ? refused() : consent(u.searchParams))
    }
    if (u.pathname === '/approve' && req.method === 'POST') {
      const f = await body(req)
      log.approve.push({ email: f.get('email') || '', password: f.get('password') ? 'given' : '' })
      // (Google never lets such a request be allowed: the same 400, no way back to the app)
      const pair = refusedTogether(weighed(f, f.get('email')))
      if (pair) { res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(blocked(pair)) }
      const back = new URL(f.get('redirect_uri'))
      if (state.deny) back.searchParams.set('error', 'access_denied')
      else {
        const code = crypto.randomBytes(12).toString('hex')
        const email = f.get('email') || 'someone@example.com'
        const gave = String(state.scope ?? f.get('scope') ?? '').split(/\s+/).filter(Boolean)
        const earlier = granted(f.get('client_id'), email)
        // the token covers what was allowed now — and, with include_granted_scopes=true, what that account allowed before
        const scope = [...new Set([...gave, ...(f.get('include_granted_scopes') === 'true' ? earlier : [])])].join(' ')
        grants.set(grantKey(f.get('client_id'), email), new Set([...earlier, ...gave]))
        codes.set(code, { email, client_id: f.get('client_id'), redirect_uri: f.get('redirect_uri'), challenge: f.get('code_challenge'), scope })
        back.searchParams.set('code', code)
      }
      back.searchParams.set('state', f.get('state'))
      // this "Google" signs the browser in, as the real one does
      res.writeHead(302, { Location: back.href, 'Set-Cookie': `SID=fake-google-session-${crypto.randomBytes(4).toString('hex')}; Path=/; HttpOnly; Max-Age=3600` })
      return res.end()
    }
    if (u.pathname === '/token' && req.method === 'POST') {
      const f = await body(req)
      const entry = Object.fromEntries(f)
      log.token.push({ ...entry, client_secret: entry.client_secret ? '(given)' : '', secretOk: clients[entry.client_id] === entry.client_secret })
      if (clients[f.get('client_id')] !== f.get('client_secret')) return json(res, 401, { error: 'invalid_client' })
      if (f.get('grant_type') === 'refresh_token') {
        // (a refresh token this "Google" withdrew: what Google answers for a revoked or expired grant)
        if (revoked.has(f.get('refresh_token'))) return json(res, 400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' })
        const at = `at-${crypto.randomBytes(8).toString('hex')}`
        tokens.set(at, tokens.get(f.get('refresh_token')) || 'someone@example.com')
        if (tokenScopes.has(f.get('refresh_token'))) tokenScopes.set(at, tokenScopes.get(f.get('refresh_token')))
        return json(res, 200, { access_token: at, expires_in: 3600, token_type: 'Bearer' })
      }
      const c = codes.get(f.get('code'))
      codes.delete(f.get('code'))
      if (!c || c.client_id !== f.get('client_id') || c.redirect_uri !== f.get('redirect_uri')) return json(res, 400, { error: 'invalid_grant' })
      if (crypto.createHash('sha256').update(f.get('code_verifier') || '').digest('base64url') !== c.challenge) return json(res, 400, { error: 'invalid_grant', error_description: 'pkce' })
      const at = `at-${crypto.randomBytes(8).toString('hex')}`, rt = `rt-${crypto.randomBytes(8).toString('hex')}`
      tokens.set(at, c.email); tokens.set(rt, c.email)
      const sc = new Set(String(c.scope || '').split(/\s+/).filter(Boolean))
      tokenScopes.set(at, sc); tokenScopes.set(rt, sc)
      return json(res, 200, { access_token: at, refresh_token: rt, expires_in: 3600, scope: c.scope, token_type: 'Bearer' })
    }
    if (u.pathname === '/userinfo') {
      log.userinfo++
      const email = tokens.get(String(req.headers.authorization || '').replace(/^Bearer /, ''))
      if (!email) return json(res, 401, { error: 'invalid_token' })
      return json(res, 200, { sub: crypto.createHash('sha1').update(email).digest('hex'), email, email_verified: true, name: email.split('@')[0], ...(hd[email] ? { hd: hd[email] } : {}) })
    }
    if (u.pathname.startsWith('/drive/v3/') || u.pathname.startsWith('/upload/drive/v3/')) {
      const bearer = String(req.headers.authorization || '').replace(/^Bearer /, '')
      const who = tokens.get(bearer)
      const raw = await new Promise((r) => { const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => r(Buffer.concat(parts))) })
      return drive.handle(req, res, u, who, raw, url, tokenScopes.get(bearer) || null)
    }
    if (u.pathname.startsWith('/gmail/v1/users/me/')) {
      const who = tokens.get(String(req.headers.authorization || '').replace(/^Bearer /, ''))
      mailbox.log.push(`${u.pathname.slice('/gmail/v1/users/me'.length)}${u.search}`)
      if (!who) return json(res, 401, { error: { code: 401, message: 'Request had invalid authentication credentials.' } })
      const rest = u.pathname.slice('/gmail/v1/users/me/'.length).split('/').map(decodeURIComponent)
      const headers = (m, only) => [['From', m.from], ['To', m.to], ['Cc', m.cc], ['Reply-To', m.replyTo], ['X-Original-Sender', m.xOriginalSender], ['Subject', m.subject], ['Date', new Date(m.at || Date.now()).toUTCString()]]
        .filter(([n, v]) => v && (!only || only.includes(n))).map(([name, value]) => ({ name, value }))
      const shape = (m, metadata, only) => ({ id: m.id, threadId: m.threadId || `t-${m.id}`, labelIds: m.labels || ['INBOX'], internalDate: String(m.at || 0), snippet: String(m.text || '').slice(0, 100),
        payload: metadata ? { headers: headers(m, only) } : { mimeType: 'text/plain', headers: headers(m), body: { data: Buffer.from(String(m.text || '')).toString('base64url') } } })
      if (rest[0] === 'messages' && rest.length === 1) {
        const qs = String(u.searchParams.get('q') || '')
        const list = mailbox.messages.filter((m) => !(/(^|\s)-in:sent(\s|$)/.test(qs) && (m.labels || []).includes('SENT')))
          .sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, Number(u.searchParams.get('maxResults')) || 100)
        return json(res, 200, { messages: list.map((m) => ({ id: m.id, threadId: m.threadId || `t-${m.id}` })), resultSizeEstimate: list.length })
      }
      if (rest[0] === 'messages' && rest.length === 2) {
        const m = mailbox.messages.find((x) => x.id === rest[1])
        return m ? json(res, 200, shape(m, u.searchParams.get('format') === 'metadata', u.searchParams.getAll('metadataHeaders'))) : json(res, 404, { error: { code: 404, message: 'Requested entity was not found.' } })
      }
      if (rest[0] === 'threads' && rest.length === 2) {
        const ms = mailbox.messages.filter((x) => (x.threadId || `t-${x.id}`) === rest[1]).sort((a, b) => (a.at || 0) - (b.at || 0))
        const meta = u.searchParams.get('format') === 'metadata'
        return ms.length ? json(res, 200, { id: rest[1], messages: ms.map((m) => shape(m, meta, meta ? u.searchParams.getAll('metadataHeaders') : null)) }) : json(res, 404, { error: { code: 404, message: 'Requested entity was not found.' } })
      }
      if (rest.join('/') === 'settings/sendAs') {
        if (mailbox.sendAsStatus) return json(res, mailbox.sendAsStatus, { error: { code: mailbox.sendAsStatus, message: 'Request had insufficient authentication scopes.' } })
        return json(res, 200, { sendAs: [{ sendAsEmail: who, isPrimary: true, isDefault: true }, ...mailbox.sendAs] })
      }
      return json(res, 404, { error: { code: 404, message: 'Not found' } })
    }
    res.writeHead(404); res.end()
  })
  await new Promise((r) => server.listen(port, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}`
  return {
    url, state, log, codes, mailbox, drive, hd, grants,
    // an account's earlier grant to a client (an older connection: what include_granted_scopes would fold in)
    grant(email, clientId, scopes) { grants.set(grantKey(clientId, email), new Set([...granted(clientId, email), ...[].concat(scopes)])) },
    // a refresh token Google no longer honours (the person took the access back, or it expired)
    revoke(refreshToken) { revoked.add(refreshToken) },
    // the scope a token was given with (null: a token handed out without one)
    scopeOf(token) { return tokenScopes.has(token) ? [...tokenScopes.get(token)] : null },
    env: { PRO_GOOGLE_AUTH_URL: `${url}/o/oauth2/v2/auth`, PRO_GOOGLE_TOKEN_URL: `${url}/token`, PRO_GOOGLE_USERINFO_URL: `${url}/userinfo`, PRO_GOOGLE_GMAIL_URL: `${url}/gmail/v1`,
      PRO_GOOGLE_DRIVE_URL: `${url}/drive/v3`, PRO_GOOGLE_DRIVE_UPLOAD_URL: `${url}/upload/drive/v3` },
    // an access token for an account, as a connection would hold (the tests that give the server its token themselves)
    // scope: the token's scope as a list (none: a token that passes every scope check, as before)
    tokenFor(email, scope = null) { const at = `at-${crypto.randomBytes(8).toString('hex')}`; tokens.set(at, email); if (scope) tokenScopes.set(at, new Set(scope)); return at },
    // a refresh token for an account, as a connection made earlier would hold
    refreshFor(email, scope = null) { const rt = `rt-${crypto.randomBytes(8).toString('hex')}`; tokens.set(rt, email); if (scope) tokenScopes.set(rt, new Set(scope)); return rt },
    forget(at) { tokens.delete(at) },
    // approve as a person would, without a browser: → the redirect_uri the browser would be sent to
    async approve(authUrl, email) {
      const q = new URL(authUrl).searchParams
      const form = new URLSearchParams({ client_id: q.get('client_id'), redirect_uri: q.get('redirect_uri'), state: q.get('state'), code_challenge: q.get('code_challenge'), scope: q.get('scope'), email,
        ...(q.get('include_granted_scopes') ? { include_granted_scopes: q.get('include_granted_scopes') } : {}) })
      const r = await fetch(`${url}/approve`, { method: 'POST', body: form, redirect: 'manual' })
      return r.headers.get('location')
    },
    close: () => new Promise((r) => server.close(r)),
  }
}

// ---------- the fake Drive ----------
const FOLDER = 'application/vnd.google-apps.folder'
const EXPORTS = { 'application/vnd.google-apps.document': 'docx', 'application/vnd.google-apps.spreadsheet': 'xlsx', 'application/vnd.google-apps.presentation': 'pptx' }
const md5 = (b) => crypto.createHash('md5').update(b).digest('hex')
export function makeDrive() {
  const files = new Map() // id -> { id, owner, name, mimeType, parents, bytes, md5, size, modifiedTime, trashed, byApp }
  const sessions = new Map()
  // slowMs: every upload answered this much later (a pass long enough to be seen under way — change drive-sync-done-feedback)
  const d = { files, log: [], noRead: new Set(), noUpload: new Set(), full: false, quota: false, apiOff: false, seq: 0, slowMs: 0 }
  const newId = () => `f${String(++d.seq).padStart(4, '0')}${crypto.randomBytes(8).toString('hex')}`
  const stamp = () => new Date(Date.now() + d.seq).toISOString()
  const view = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents, trashed: !!f.trashed, modifiedTime: f.modifiedTime,
    webViewLink: `https://drive.google.com/open?id=${f.id}`, ...(f.mimeType !== FOLDER && !f.mimeType.startsWith('application/vnd.google-apps.') ? { md5Checksum: f.md5, size: String(f.size) } : {}) })
  const put = (f) => { files.set(f.id, f); return f }
  // a person, in Drive's own screen
  d.put = ({ owner, name, parent = 'root', bytes = Buffer.alloc(0), mimeType = 'application/octet-stream', byApp = false, exported = null }) => {
    const b = Buffer.from(bytes)
    return put({ id: newId(), owner, name, mimeType, parents: [parent], bytes: b, exported: exported ? Buffer.from(exported) : null, md5: md5(b), size: b.length, modifiedTime: stamp(), trashed: false, byApp })
  }
  d.edit = (id, bytes) => { const f = files.get(id); const b = Buffer.from(bytes); Object.assign(f, { bytes: b, md5: md5(b), size: b.length, modifiedTime: stamp() }); return f }
  d.trash = (id) => { files.get(id).trashed = true }
  d.children = (id) => [...files.values()].filter((f) => f.parents.includes(id))
  d.find = (owner, name) => [...files.values()].find((f) => f.owner === owner && f.name === name)
  // the files under a folder as paths → file (not trashed)
  d.tree = (id, at = '') => {
    const out = {}
    for (const f of d.children(id)) {
      if (f.trashed) continue
      const rel = at ? `${at}/${f.name}` : f.name
      if (f.mimeType === FOLDER) Object.assign(out, d.tree(f.id, rel)); else out[rel] = f
    }
    return out
  }
  const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...headers }); res.end(JSON.stringify(body)) }
  const refuse = (res, status, message, reason) => send(res, status, { error: { code: status, message, errors: [{ reason }], details: [{ reason }] } })
  const parseMultipart = (req, raw) => {
    const b = /boundary=([^;]+)/.exec(String(req.headers['content-type'] || ''))?.[1]
    const sep = Buffer.from(`--${b}`)
    const parts = []
    let i = raw.indexOf(sep)
    while (i >= 0) {
      const next = raw.indexOf(sep, i + sep.length)
      if (next < 0) break
      const part = raw.subarray(i + sep.length + 2, next - 2)
      const h = part.indexOf('\r\n\r\n')
      parts.push(part.subarray(h + 4))
      i = next
    }
    return { meta: JSON.parse(String(parts[0] || '{}')), bytes: parts[1] || Buffer.alloc(0) }
  }
  // scopes: the token's (null: a token given without one — only the account sets below decide)
  d.handle = async (req, res, u, who, raw, base, scopes = null) => {
    d.log.push(`${req.method} ${u.pathname}${u.search}`)
    if (d.slowMs && u.pathname.startsWith('/upload/')) await new Promise((ok) => setTimeout(ok, d.slowMs))
    if (!who) return refuse(res, 401, 'Request had invalid authentication credentials.', 'authError')
    if (d.apiOff) return refuse(res, 403, 'Google Drive API has not been used in project', 'SERVICE_DISABLED')
    if (d.quota) return refuse(res, 403, 'User rate limit exceeded.', 'userRateLimitExceeded')
    const up = u.pathname.startsWith('/upload/')
    const rest = u.pathname.replace(/^\/(upload\/)?drive\/v3\//, '').split('/').map(decodeURIComponent)
    const reads = !scopes || scopes.has(`${API}drive.readonly`) || scopes.has(`${API}drive`)
    const writes = !scopes || scopes.has(FILE) || scopes.has(`${API}drive`)
    if (scopes && !reads && !writes) return refuse(res, 403, 'Request had insufficient authentication scopes.', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT')
    const sees = (f) => f && f.owner === who && (f.byApp || (!d.noRead.has(who) && reads))
    const write = (f) => {
      if (d.noUpload.has(who) || !writes) return refuse(res, 403, 'Request had insufficient authentication scopes.', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT') || false
      if (f && !f.byApp) return refuse(res, 403, 'The user has not granted the app write access to the file.', 'appNotAuthorizedToFile') || false
      return true
    }
    const parentOk = (p) => p === 'root' || (files.has(p) && sees(files.get(p)) && files.get(p).mimeType === FOLDER)
    // the upload session's PUT
    if (up && rest[0] === 'session' && req.method === 'PUT') {
      const s = sessions.get(rest[1]); if (!s) return refuse(res, 404, 'No session', 'notFound')
      sessions.delete(rest[1])
      return s(raw)
    }
    if (up && rest[0] === 'files') {
      const kind = u.searchParams.get('uploadType')
      const fileId = rest[1] || null
      const old = fileId ? files.get(fileId) : null
      if (fileId && !sees(old)) return refuse(res, 404, 'File not found.', 'notFound')
      if (!write(old)) return
      if (d.full) return refuse(res, 403, 'The user\'s Drive storage quota has been exceeded.', 'storageQuotaExceeded')
      const finish = (meta, bytes) => {
        const b = Buffer.from(bytes)
        if (old) { Object.assign(old, { bytes: b, md5: md5(b), size: b.length, modifiedTime: stamp(), ...(meta.name ? { name: meta.name } : {}) }); return send(res, 200, view(old)) }
        const parent = (meta.parents || ['root'])[0]
        if (!parentOk(parent)) return refuse(res, 404, 'File not found: ' + parent, 'notFound')
        return send(res, 200, view(put({ id: newId(), owner: who, name: meta.name, mimeType: meta.mimeType || req.headers['x-upload-content-type'] || 'application/octet-stream', parents: [parent], bytes: b, md5: md5(b), size: b.length, modifiedTime: stamp(), trashed: false, byApp: true })))
      }
      if (kind === 'multipart') { const { meta, bytes } = parseMultipart(req, raw); return finish(meta, bytes) }
      if (kind === 'resumable') {
        const meta = JSON.parse(String(raw || '{}') || '{}')
        const sid = crypto.randomBytes(6).toString('hex')
        sessions.set(sid, (bytes) => finish(meta, bytes))
        res.writeHead(200, { Location: `${base}/upload/drive/v3/session/${sid}` }); return res.end()
      }
      return refuse(res, 400, 'Bad uploadType', 'badRequest')
    }
    if (rest[0] !== 'files') return refuse(res, 404, 'Not found', 'notFound')
    // a folder's children (q: '<id>' in parents [and trashed = false])
    if (rest.length === 1 && req.method === 'GET') {
      const q = String(u.searchParams.get('q') || '')
      const parent = /^'([^']+)' in parents/.exec(q)?.[1] || 'root'
      const all = d.children(parent).filter((f) => sees(f) && (!/trashed = false/.test(q) || !f.trashed))
      const size = Number(u.searchParams.get('pageSize')) || 100
      const from = Number(u.searchParams.get('pageToken') || 0)
      const page = all.slice(from, from + size)
      return send(res, 200, { files: page.map(view), ...(from + size < all.length ? { nextPageToken: String(from + size) } : {}) })
    }
    if (rest.length === 1 && req.method === 'POST') {
      if (!write(null)) return
      const meta = JSON.parse(String(raw || '{}'))
      const parent = (meta.parents || ['root'])[0]
      if (!parentOk(parent)) return refuse(res, 404, 'File not found: ' + parent, 'notFound')
      return send(res, 200, view(put({ id: newId(), owner: who, name: meta.name, mimeType: meta.mimeType || FOLDER, parents: [parent], bytes: Buffer.alloc(0), md5: md5(Buffer.alloc(0)), size: 0, modifiedTime: stamp(), trashed: false, byApp: true })))
    }
    const f = files.get(rest[1])
    if (!sees(f)) return refuse(res, 404, `File not found: ${rest[1]}.`, 'notFound')
    if (rest.length === 3 && rest[2] === 'export') {
      if (!EXPORTS[f.mimeType]) return refuse(res, 403, 'Export only supports Docs Editors files.', 'fileNotExportable')
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end(f.exported || f.bytes)
    }
    if (req.method === 'PATCH') {
      if (!write(f)) return
      const body = JSON.parse(String(raw || '{}'))
      if (body.trashed != null) f.trashed = !!body.trashed
      if (body.name) f.name = body.name
      f.modifiedTime = stamp()
      return send(res, 200, view(f))
    }
    if (u.searchParams.get('alt') === 'media') { res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(f.bytes.length) }); return res.end(f.bytes) }
    return send(res, 200, view(f))
  }
  return d
}

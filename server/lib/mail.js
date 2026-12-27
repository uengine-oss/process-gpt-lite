// Mail intake: periodically pulls new mail and lets the model decide what to do.
// Providers: gmail (OAuth tokens in the vault), imap (app password in the vault), demo.
import crypto from 'node:crypto'
import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../config.js'
import { q } from './supa.js'
import { chatJson } from './llm.js'
import { getSecret, putItem, deleteItem } from './vault.js'
import { emit } from './bus.js'
import { mainThread, addMessage } from './store.js'
import { L, isEn, asUser, langInstruction } from './lang.js'
import { jobOf } from './usage.js'
import { CUSTOMER_STAND_IN } from './mining/recorder.js'
import { clientFor, clientById } from './googleClient.js'
import { sameAccount } from './googleAccount.js'
import { withTenant } from './tenant.js'
import { briefConversation, mailConversationId, aside, pinOf, listOwn } from './ownConversations.js'
import { named } from './modelTrace.js'

const here = path.dirname(fileURLToPath(import.meta.url))

// ---------- Google OAuth (login + Gmail) ----------
// The client is the company's own when its administrator saved one, else this install's (lib/googleClient.js); the redirect URI is the
// address the person started from (lib/googleConnect.js).
// The main connection's scopes. drive.file — making files and folders in the person's own Drive (the agent's drive_upload ·
// drive_create_folder, project Drive sync) — is NOT among them: Google refuses drive.file and youtube.readonly in one request
// (「액세스 차단됨: 승인 오류 — This request contains scopes that cannot be requested together」 400, seen on the real consent screen
// 2026-12-11 — change drive-sync-consent-scope research/google-scope-probe.md). It is a consent of its own: 「Drive 에 올리기 허용」
// (OWN_GRANT below), kept in the vault apart from this connection (DRIVE_UPLOAD_SITE).
export const GOOGLE_SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/youtube.readonly',
]
// Asked for only when the person allows it. sheets: appending rows from a panel bound to a Google sheet (lib/sheetPanels) — reading works
// with drive.readonly above; asked together with the main scopes. drive_upload: drive.file — 「Drive 에 올리기 허용」, offered where an upload
// or a Drive sync needs it; asked on its own (OWN_GRANT).
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
export const EXTRA_SCOPES = { sheets: 'https://www.googleapis.com/auth/spreadsheets', drive_upload: DRIVE_FILE_SCOPE }
// the extras that are a consent of their own — exactly these scopes, nothing of the main connection's with them
export const OWN_GRANT = { drive_upload: ['openid', 'email', DRIVE_FILE_SCOPE] }
export const extraScopes = (names) => [...new Set((Array.isArray(names) ? names : []).filter((n) => Object.hasOwn(EXTRA_SCOPES, n)))]
// where the 「Drive 에 올리기 허용」 connection is kept in the person's vault (kind oauth): next to the main one's site
export const driveUploadSite = () => `${config.google.vaultSite}-drive-file`
export const scopesOf = (sec) => new Set(String(sec?.scope || '').split(/\s+/).filter(Boolean))
// The extras (names) a connection's scope already holds that ride with the main consent: asked again when the same account is asked
// again, so a new consent does not lose them — include_granted_scopes is never used (Google folds an earlier youtube.readonly into a
// drive.file request with it, and refuses).
export const heldExtras = (scope) => Object.keys(EXTRA_SCOPES).filter((n) => !OWN_GRANT[n] && scopesOf({ scope }).has(EXTRA_SCOPES[n]))
// The scopes one consent asks for. connectMail: the main connection (else sign-in only); extra: names of EXTRA_SCOPES (an OWN_GRANT name
// alone — the caller never mixes it with others); held: extras the connection holds already (heldExtras), asked again with the main scopes
export function consentScopes({ connectMail = false, extra = [], held = [] } = {}) {
  if (!connectMail) return GOOGLE_SCOPES.slice(0, 3)
  const own = extraScopes(extra).find((n) => OWN_GRANT[n])
  if (own) return [...OWN_GRANT[own]]
  return [...new Set([...GOOGLE_SCOPES, ...extraScopes([...extra, ...held]).filter((n) => !OWN_GRANT[n]).map((n) => EXTRA_SCOPES[n])])]
}
// whether this request's (or job's) tenant can connect Google
export const googleEnabled = async (tenant = config.tenantId) => !!(await clientFor(tenant))

// connectMail: Gmail and the rest (consent, offline) — or, with extra ['drive_upload'], 「Drive 에 올리기 허용」 alone (consent, offline:
// its refresh token keeps uploads and the sync going); otherwise sign-in only. hint: the account to offer first. held: see consentScopes.
// Never include_granted_scopes (above).
export function googleAuthUrl(state, { client, redirectUri, connectMail = false, verifier, hint, extra = [], held = [] } = {}) {
  const p = new URLSearchParams({
    client_id: client.clientId, redirect_uri: redirectUri, response_type: 'code',
    scope: consentScopes({ connectMail, extra, held }).join(' '),
    prompt: connectMail ? 'consent' : 'select_account', state,
    ...(connectMail ? { access_type: 'offline' } : {}),
    ...(hint ? { login_hint: hint } : {}),
    ...(verifier ? { code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' } : {}),
  })
  return `${config.google.authUrl}?${p}`
}

// the same client and redirect URI the consent was asked with
export async function googleExchange(code, verifier, { client, redirectUri }) {
  const res = await fetch(config.google.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: client.clientId, client_secret: client.clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', ...(verifier ? { code_verifier: verifier } : {}) }),
  })
  const tok = await res.json().catch(() => ({}))
  if (!res.ok || !tok.access_token) throw Object.assign(new Error(L('Google 인증 코드를 확인하지 못했어요. 다시 시도해 주세요.', "Google's authorization code couldn't be checked. Please try again.")), { code: 'exchange_failed' })
  const info = await fetch(config.google.userinfoUrl, { headers: { Authorization: `Bearer ${tok.access_token}` } })
  const me = await info.json().catch(() => ({}))
  if (!info.ok || !me.sub || !me.email || me.email_verified !== true) throw Object.assign(new Error(L('Google에서 확인된 이메일 계정이 필요해요.', 'A Google account with a verified e-mail address is needed.')), { code: 'unverified_email' })
  return { tok, me }
}

// A connection's access token (the vault's site: the main connection, or the 「Drive 에 올리기 허용」 one), refreshed with the client that
// issued it, in the tenant it was connected in. lost: what a refresh Google refuses as invalid_grant (the grant taken back or expired) is
// told by — the 「Drive 에 올리기 허용」 connection is then taken out of the vault, so its button shows again (never mixed with the main
// connection's google_expired, whose fix is connecting Google again)
async function tokenOf(userId, site, { lost = null } = {}) {
  const sec = await getSecret(userId, 'oauth', site)
  // (code: what lib/driveSync.js tells by — never the words)
  if (!sec) throw Object.assign(new Error('google not connected'), { code: lost || 'google_not_connected' })
  if (sec.expires_at > Date.now() + 60000) return sec.access_token
  const client = await clientById(sec.tenant || config.tenantId, sec.client_id)
  if (!client) throw Object.assign(new Error(L('Google 연결에 쓰던 클라이언트가 바뀌었어요. 메일을 다시 연결해 주세요.', 'The Google client this connection used has changed. Please connect your mail again.')), { code: 'google_expired' })
  const res = await fetch(config.google.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: client.clientId, client_secret: client.clientSecret, refresh_token: sec.refresh_token, grant_type: 'refresh_token' }),
  })
  const tok = await res.json().catch(() => ({}))
  if (!res.ok || !tok.access_token) {
    if (lost && tok.error === 'invalid_grant') {
      await deleteItem(userId, sec.id, { actor: 'google', detail: { site, why: 'invalid_grant' } }).catch(() => {})
      throw Object.assign(new Error(L('Drive 에 올리기 허용이 거두어졌어요. 「Drive 에 올리기 허용」을 다시 눌러 주세요.', 'Uploading to Drive is no longer allowed. Press "Allow Drive uploads" again.')), { code: lost })
    }
    throw Object.assign(new Error(L('Google 연결이 만료됐어요. 메일을 다시 연결해 주세요.', 'The Google connection has expired. Please connect your mail again.')), { code: 'google_expired' })
  }
  const { id, site: _s, ...saved } = sec
  await putItem(userId, 'oauth', site, { ...saved, access_token: tok.access_token, expires_at: Date.now() + tok.expires_in * 1000 }, { actor: 'mail' })
  return tok.access_token
}
export const googleAccessToken = (userId) => tokenOf(userId, config.google.vaultSite)

// Which connection writes to the person's Drive (drive.file) — the one rule for both the status (lib/sheetPanels/gsheet.js grantOf
// upload) and the token below, so they never answer differently: the main connection's when it holds drive.file (one made before the
// scopes were split), else the 「Drive 에 올리기 허용」 connection — only while it is the main connection's account (another account's
// Drive is never written to). main: the main connection as the caller read it (undefined: read here). → 'main' | 'upload' | null
export async function uploadVia(userId, main) {
  if (main === undefined) main = await getSecret(userId, 'oauth', config.google.vaultSite).catch(() => null)
  if (!main || !(main.refresh_token || main.access_token)) return null
  if (scopesOf(main).has(DRIVE_FILE_SCOPE)) return 'main'
  const up = await getSecret(userId, 'oauth', driveUploadSite()).catch(() => null)
  return up && sameAccount(up.username, main.username) && scopesOf(up).has(DRIVE_FILE_SCOPE) ? 'upload' : null
}
// The token Lite writes to the person's Drive with (uploadVia). code google_not_connected (no main connection) · drive_upload_scope (no
// upload connection, or it was taken back)
export async function driveFileToken(userId) {
  const main = await getSecret(userId, 'oauth', config.google.vaultSite)
  if (!main || !(main.refresh_token || main.access_token)) throw Object.assign(new Error('google not connected'), { code: 'google_not_connected' })
  const via = await uploadVia(userId, main)
  if (via === 'main') return googleAccessToken(userId)
  if (!via) throw Object.assign(new Error(L('연결한 Google 계정에 Drive 에 올리기 권한이 아직 없어요. 「Drive 에 올리기 허용」을 눌러 주세요.', 'The connected Google account cannot upload to Drive yet. Press "Allow Drive uploads".')), { code: 'drive_upload_scope' })
  return tokenOf(userId, driveUploadSite(), { lost: 'drive_upload_scope' })
}
// The token Lite reads the person's Drive with: the main connection's when it reads Drive (drive.readonly, the full drive scope, or an older
// connection's drive.file), else the 「Drive 에 올리기 허용」 one (it sees what Lite made)
export async function driveReadToken(userId) {
  const main = await getSecret(userId, 'oauth', config.google.vaultSite)
  const s = scopesOf(main)
  // (a connection that did not record its scopes is read with as it always was)
  if (main && (!main.scope || ['drive.readonly', 'drive', 'drive.file'].some((n) => s.has(`https://www.googleapis.com/auth/${n}`)))) return googleAccessToken(userId)
  return driveFileToken(userId)
}

// The headers that tell an address many people write from (lib/agenda/mail.js sharedSender — re-review #2): from Gmail's header map
// (lower-case names) or IMAP's raw header lines (headerMap). Only those present are returned.
export function headerFields(h = {}) {
  const pick = { listId: 'list-id', listUnsubscribe: 'list-unsubscribe', precedence: 'precedence', autoSubmitted: 'auto-submitted', xOriginalSender: 'x-original-sender' }
  return Object.fromEntries(Object.entries(pick).map(([k, name]) => [k, h[name]]).filter(([, v]) => v != null && String(v).trim() !== '').map(([k, v]) => [k, String(v).trim()]))
}
// mailparser's headerLines [{key, line: 'List-Id: <…>'}] → {name: value}
export function headerMap(lines = []) {
  const out = {}
  for (const x of Array.isArray(lines) ? lines : []) if (x?.key && !(x.key in out)) out[x.key] = String(x.line || '').replace(/^[^:]*:\s*/, '').replace(/\r?\n\s+/g, ' ')
  return out
}

// ---------- fetchers: each returns [{id, from, subject, date, text}] ----------
// the whole body (the part its sender wrote now — quoted earlier mails cut off) and the attachments' names, not Gmail's
// short preview: what the mail asks, in what form and whether it repeats is in there (lib/ontology/mailbody.js)
async function fetchGmail(userId) {
  const at = await googleAccessToken(userId)
  const { gmailApi } = await import('./ontology/history.js')
  const { partsOf, bodyOf, newPart, gmailError } = await import('./ontology/mailbody.js')
  // a refusal (the Gmail API off in the Google project, an expired grant) is an error, not an empty inbox
  const api = async (p) => { const r = await fetch(`${gmailApi()}/${p}`, { headers: { Authorization: `Bearer ${at}` } }); const j = await r.json().catch(() => ({})); if (!r.ok) throw gmailError(r.status, j); return j }
  const list = await api('messages?maxResults=20&q=' + encodeURIComponent('newer_than:2d -category:promotions -category:social -in:sent'))
  const out = []
  for (const m of list.messages || []) {
    const full = await api(`messages/${m.id}?format=full`)
    const h = Object.fromEntries((full.payload?.headers || []).map((x) => [x.name.toLowerCase(), x.value]))
    const parts = partsOf(full.payload)
    const body = bodyOf(parts)
    // (Reply-To and X-Original-Sender: who a group post rewritten "via" the group came from — lib/mailSelf.js)
    out.push({ id: m.id, thread: full.threadId, from: h.from, to: h.to, cc: h.cc, replyTo: h['reply-to'], xOriginalSender: h['x-original-sender'], ...headerFields(h), subject: h.subject, date: h.date, body, labels: full.labelIds || [], text: (newPart(body) || full.snippet || '').slice(0, 6000),
      attachments: parts.attachments.map((f) => ({ name: f.name, size: f.size, attachmentId: f.attachmentId })) })
  }
  return out
}

async function fetchImap(userId, acc) {
  const sec = await getSecret(userId, 'login', 'imap')
  if (!sec) throw new Error('imap credential missing')
  const client = new ImapFlow({ host: sec.host, port: 993, secure: true, auth: { user: sec.username, pass: sec.password }, logger: false })
  await client.connect()
  const out = []
  const lock = await client.getMailboxLock('INBOX')
  try {
    const since = new Date(Date.now() - 2 * 86400000)
    for await (const msg of client.fetch({ since }, { source: true, uid: true })) {
      const p = await simpleParser(msg.source)
      out.push({ id: String(msg.uid), from: p.from?.text, to: p.to?.text, cc: p.cc?.text, replyTo: p.replyTo?.text, xOriginalSender: p.headers?.get('x-original-sender'), ...headerFields(headerMap(p.headerLines)), subject: p.subject, date: p.date?.toISOString(), text: (p.text || '').slice(0, 1500) })
    }
  } finally { lock.release(); await client.logout() }
  return out.slice(-20)
}

// English mode: the same mails (same ids, senders' addresses, amounts and dates) written in English
const fixture = (name) => path.join(here, '..', 'fixtures', isEn() ? name.replace(/\.json$/, '-en.json') : name)

async function fetchDemo(userId) {
  const file = fixture('demo-mail.json')
  const arrived = await q('select mail_id, sender, subject, body, created_at from pro_demo_mail where user_id=$1 order by created_at', [userId])
  // the fixture's sample mails only make cards; drafts are for mail that arrives
  return [...JSON.parse(fs.readFileSync(file, 'utf8')).map((m) => ({ ...m, fixture: true })),
    ...arrived.map((m) => ({ id: m.mail_id, from: m.sender, subject: m.subject, date: m.created_at.toISOString(), text: m.body }))]
}

// one mail of the demo mailbox by its id (a fixture sample, or one that arrived) — the card's original
export async function demoMailById(userId, id) {
  return (await fetchDemo(userId)).find((m) => m.id === id) || null
}

// 연습 메일 (Settings): fictional mails a demo mailbox can receive, so a tutorial reader gets one
// without the developer console. Senders use reserved example domains (RFC 2606), never a company's.
export function demoTemplates() {
  const file = fixture('demo-practice-mail.json')
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return [] }
}

// A demo mailbox gets a (fictional) message, then is polled as a real inbox would be
// ({template} picks one of demoTemplates(); otherwise from/subject/text as given)
export async function demoArrive(userId, body) {
  const [acc] = await q('select provider from pro_mail_accounts where user_id=$1', [userId])
  if (acc?.provider !== 'demo') throw new Error(L('데모 메일함에서만 쓸 수 있어요', 'This only works with the demo mailbox'))
  let { from, subject, text } = body || {}
  if (body?.template) {
    const t = demoTemplates().find((x) => x.id === body.template)
    if (!t) throw new Error(L('없는 연습 메일이에요', "There's no such practice mail"))
    ;({ from, subject, text } = t)
  }
  if (!String(from || '').trim() || !String(subject || '').trim()) throw new Error(L('보낸 사람과 제목을 적어 주세요', 'Please fill in the sender and the subject'))
  const id = `demo-${crypto.randomBytes(6).toString('hex')}`
  await q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)', [userId, id, String(from).slice(0, 200), String(subject).slice(0, 300), String(text).slice(0, 4000)])
  return pollUser(userId)
}

// A local test site's mail to a demo mailbox (the test shop's e-mailed sign-in code): it lands in the demo
// mailbox whose address it was sent to, as a fictional mail would. Development and test servers only (index.js).
export async function demoInbound({ to, from, subject, text }) {
  if (!String(to || '').includes('@') || !String(from || '').trim()) throw new Error('to and from are needed')
  const rows = await q(`select user_id from pro_mail_accounts where provider='demo' and lower(address)=lower($1)`, [String(to).trim()])
  for (const r of rows) {
    await q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)',
      [r.user_id, `demo-${crypto.randomBytes(6).toString('hex')}`, String(from).slice(0, 200), String(subject || '').slice(0, 300), String(text || '').slice(0, 4000)])
  }
  return { delivered: rows.length }
}

// ---------- the newest mail, read only (lib/mailCode.js: the one-time code a site e-mailed) ----------
// No triage and no model: the mail since a moment, newest first, as {id, from, subject, date, text}.
// Gmail: the plain-text body (else the snippet); IMAP: since that day, then by the minute; demo: what arrived.
const b64 = (s) => Buffer.from(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
function gmailText(part) {
  if (!part) return ''
  if (part.mimeType === 'text/plain' && part.body?.data) return b64(part.body.data)
  for (const p of part.parts || []) { const t = gmailText(p); if (t) return t }
  return ''
}
export async function recentMail(userId, sinceMs) {
  const [acc] = await q('select provider from pro_mail_accounts where user_id=$1', [userId])
  if (!acc) return []
  const since = new Date(sinceMs)
  if (acc.provider === 'gmail') {
    const at = await googleAccessToken(userId)
    const api = (p) => fetch(`${config.google.gmailUrl}/users/me/${p}`, { headers: { Authorization: `Bearer ${at}` } }).then((r) => r.json())
    const list = await api(`messages?maxResults=10&q=${encodeURIComponent(`after:${Math.floor(sinceMs / 1000)}`)}`)
    const out = []
    for (const m of list.messages || []) {
      const full = await api(`messages/${m.id}?format=full`)
      const h = Object.fromEntries((full.payload?.headers || []).map((x) => [x.name.toLowerCase(), x.value]))
      out.push({ id: m.id, from: h.from, subject: h.subject, date: new Date(Number(full.internalDate) || h.date).toISOString(), text: (gmailText(full.payload) || full.snippet || '').slice(0, 4000) })
    }
    return out
  }
  if (acc.provider === 'imap') {
    const sec = await getSecret(userId, 'login', 'imap')
    if (!sec) return []
    const client = new ImapFlow({ host: sec.host, port: 993, secure: true, auth: { user: sec.username, pass: sec.password }, logger: false })
    await client.connect()
    const out = []
    const lock = await client.getMailboxLock('INBOX')
    try {
      // when the server received it (INTERNALDATE), not the sender's clock in its Date header
      for await (const msg of client.fetch({ since }, { source: true, uid: true, internalDate: true })) {
        const p = await simpleParser(msg.source)
        const got = msg.internalDate ? new Date(msg.internalDate) : p.date
        if (got && got < since) continue
        out.push({ id: `imap-${msg.uid}`, from: p.from?.text, subject: p.subject, date: got?.toISOString(), text: (p.text || '').slice(0, 4000) })
      }
    } finally { lock.release(); await client.logout() }
    return out.reverse().slice(0, 10)
  }
  const rows = await q(`select mail_id, sender, subject, body, created_at from pro_demo_mail where user_id=$1 and created_at >= $2
    order by created_at desc limit 10`, [userId, since])
  return rows.map((m) => ({ id: m.mail_id, from: m.sender, subject: m.subject, date: m.created_at.toISOString(), text: m.body }))
}

// ---------- triage ----------
const CARD_KINDS = ['calendar', 'reply', 'task']
const TRIAGE = `You read a user's newest emails and decide what their assistant should do.
Return JSON {"actions":[{"mail_id","verb","kind","text","icon_domain","due","prompt"}],"brief":"..."}.
- verb: one English word that reads as a button: Reply, Pay, Release, Remind, Add, Review, Call, Book, Sign.
- kind: what pressing the card does — "calendar" (puts an event with its date on the user's own calendar), "reply" (writes the
  sender a reply mail), "task" (anything else).
- text: Korean, one line, specific (who/what/amount/date). Continue naturally after the verb.
- icon_domain: sender's company domain for a logo (e.g. lgcns.com), or "".
- prompt: the full instruction the assistant will execute when the user taps the button.
- Skip newsletters, ads and anything not needing action. 0-4 actions.
- A mail with "answered": true was already answered by the user in its thread: no reply action for it, and the brief does not
  say it needs a reply.
- brief: 1-3 Korean 해요체 sentences on what matters most, or "" when nothing does. Say what the mails ask, not that you will do
  it: nothing is added, sent or paid until the user presses its card.
Also return "drafts":[{"mail_id","customer","items":[{"kind","format","name"}],"summary"}] for mails that ask the user to
send documents back (견적서·제안서·계획서·보고서·설계도 …): kind is the Korean document word, format one of xlsx|hwpx|docx|pptx|dxf
(견적서·예산·단가표 → xlsx; 제안서·계획서·공문 → hwpx unless the mail names another format; 설계도·평면도·도면·배치도 → dxf,
also when a design proposal needs a drawing the mail does not name), name a file name like
"<customer> 견적서.xlsx", customer the sender's company in Korean, summary one Korean line of what they need. [] when none.`

// English mode: the same contract, every text a person reads in English, and a proposal as a Word file
// (Hangul hwpx is the Korean standard format; an English reader gets docx unless the mail names hwpx)
const TRIAGE_EN = `You read a user's newest emails and decide what their assistant should do.
Return JSON {"actions":[{"mail_id","verb","kind","text","icon_domain","due","prompt"}],"brief":"..."}.
- verb: one English word that reads as a button: Reply, Pay, Release, Remind, Add, Review, Call, Book, Sign.
- kind: what pressing the card does — "calendar" (puts an event with its date on the user's own calendar), "reply" (writes the
  sender a reply mail), "task" (anything else).
- text: English, one line, specific (who/what/amount/date). Continue naturally after the verb.
- icon_domain: sender's company domain for a logo (e.g. lgcns.com), or "".
- prompt: the full instruction the assistant will execute when the user taps the button, in English.
- Skip newsletters, ads and anything not needing action. 0-4 actions.
- A mail with "answered": true was already answered by the user in its thread: no reply action for it, and the brief does not
  say it needs a reply.
- brief: 1-3 friendly English sentences on what matters most, or "" when nothing does. Say what the mails ask, not that you
  will do it: nothing is added, sent or paid until the user presses its card.
Also return "drafts":[{"mail_id","customer","items":[{"kind","format","name"}],"summary"}] for mails that ask the user to
send documents back (quote, proposal, plan, report, drawing …): kind is the English document word in lower case
(quote, proposal, floor plan …), format one of xlsx|docx|pptx|hwpx|dxf (quote, budget, price list → xlsx; proposal,
plan, letter → docx unless the mail names another format; drawing, floor plan, layout, blueprint → dxf, also when a
design proposal needs a drawing the mail does not name), name an English file name like "<customer> quote.xlsx",
customer the sender's company in English, summary one English line of what they need. [] when none.
Write every text in English even when a mail is written in Korean.`

// The mails new to this poll. A mail is new to the poll that marks it seen: two polls at once (two
// mails arriving together, a timer and a button) both read it as unseen, and each made its drafts and
// recorded its case steps ('요청 메일 접수' twice in one case — the mined definition lost the step order).
export async function claimFresh(userId, mails) {
  const seen = new Set((await q('select mail_id from pro_mail_seen where user_id=$1', [userId])).map((r) => r.mail_id))
  const fresh = []
  for (const m of mails.filter((x) => !seen.has(x.id))) {
    if ((await q('insert into pro_mail_seen values ($1,$2) on conflict do nothing returning mail_id', [userId, m.id])).length) fresh.push(m)
  }
  return fresh
}

// deps (tests): the map's reading, a case start and the judge, stood in for (lib/mailFlow.js routeMailCards)
export async function pollUser(userId, { announce, deps = {} } = {}) {
  const [acc] = await q('select * from pro_mail_accounts where user_id=$1', [userId])
  if (!acc) return { skipped: 'no account' }
  let mails
  try {
    mails = acc.provider === 'gmail' ? await fetchGmail(userId)
      : acc.provider === 'imap' ? await fetchImap(userId, acc) : await fetchDemo(userId)
  } catch (e) {
    // said once a day in the owner's chat (the poll is not marked done, so it is tried again)
    const t = await mainThread(userId)
    const [said] = await q(`select 1 from pro_messages where thread_id=$1 and kind='text' and content->>'mailError'=$2 and created_at > now() - interval '1 day' limit 1`, [t.id, e.message])
    if (!said) await addMessage(userId, t.id, 'agent', 'text', { text: L(`메일함을 읽지 못했어요 — ${e.message}`, `I couldn't read your mailbox — ${e.message}`), mailError: e.message, ...aside(briefConversation(userId)) })
    throw e
  }
  const fresh = await claimFresh(userId, mails)
  // what was read is kept in the owner's mail archive (lib/mailArchive.js)
  if (fresh.length) await import('./mailArchive.js').then((a) => a.archiveMails(userId, acc.provider, fresh, 'intake')).catch((e) => console.warn('[mail] archive', e.message))
  await q('update pro_mail_accounts set last_poll=now() where user_id=$1', [userId])
  if (!fresh.length) return { fresh: 0 }

  // The person's own mail asks them nothing (lib/mailSelf.js — 2026-11-26 「이 메일은 내가 보낸건데 왜 내가 받은걸로 뜨는건가.」): it is
  // kept in the archive and marked read above, but makes no card, draft or schedule question and is not read by the triage. A mail the
  // person has answered in its thread since (their own later mail to its sender) asks for no reply: its reply cards are not made, and the
  // documents it asks for are drafted on a review card, not a reply card — the company map and process mining still take it.
  const S = await import('./mailSelf.js')
  const token = acc.provider === 'gmail' ? await googleAccessToken(userId).catch(() => null) : null
  const me = await S.myAddresses(userId, acc, { token })
  const own = fresh.filter((m) => S.isOwn(m, me))
  const asked = fresh.filter((m) => !own.includes(m))
  const answered = token ? await S.answeredOf(asked.filter((m) => m.thread && !m.fixture), me, token).catch((e) => { console.warn('[mail] answered', e.message); return new Set() }) : new Set()
  const bc = briefConversation(userId)
  const quiet = async () => {
    const t = await mainThread(userId)
    await addMessage(userId, t.id, 'agent', 'text', { text: L('메일함을 살펴봤는데 지금 급한 건 없어요. 새 메일이 오면 다시 볼게요.', "I looked through your inbox and nothing is urgent right now. I'll check again when new mail comes in."), ...aside(bc) })
  }
  if (!asked.length) {
    if (announce) await quiet()
    return { fresh: fresh.length, actions: 0, own: own.length }
  }

  // work that repeats (「앞으로 매주 월요일 오전에 …」): asked as a schedule — a timer event on the company map (lib/ontology/timers.js)
  for (const m of asked) if (!m.fixture) import('./ontology/timers.js').then((o) => o.recurFromMail(userId, m)).catch((e) => console.warn('[mail] recur', e.message))
  // 「앞으로 … 메일도 이 방에 올리기」 (lib/mailRooms.js): the rules post the mails they take to their rooms — after the triage made its cards,
  // or without them when the triage could not be read (the mails are marked read already: they would never be posted otherwise)
  const toRooms = (cards) => import('./mailRooms.js').then((R) => R.autoShare(userId, asked.filter((m) => !m.fixture), cards, deps)).catch((e) => console.warn('[mail] rooms', e.message))
  // plans the mails make, move or cancel (「다음 주 화요일 3시 회의실 A」): remembered for the mailbox's owner and reminded when they come
  // (lib/agenda/mail.js — the reminder opens the mail's Home card). One task reads this poll's mails one after another (two at once made
  // the same plan twice — review #2), also when the triage below fails (the mails are already marked seen — review #10). Not the demo
  // mailbox's sample mails.
  let planned = false
  const readPlans = (cards = []) => {
    if (planned) return
    planned = true
    const list = asked.filter((m) => !m.fixture).map((m) => ({ mail: m, actionId: cards.find((c) => c.source?.mail_id === m.id)?.id || null }))
    if (list.length) import('./agenda/mail.js').then((A) => A.fromMails(userId, list)).catch((e) => console.warn('[mail] agenda', e.message))
  }
  let r
  try {
    r = await chatJson(isEn() ? TRIAGE_EN : TRIAGE, JSON.stringify(asked.map(({ id, from, subject, date, text, attachments }) => ({ id, from, subject, date, text: (text || '').slice(0, 2000), files: (attachments || []).map((f) => f.name), ...(answered.has(id) ? { answered: true } : {}) }))), { prompt: named('mail/triage', isEn() ? TRIAGE_EN : TRIAGE) })
  } catch (e) { readPlans(); await toRooms([]); throw e }
  const actions = (r.actions || []).filter((a) => !(answered.has(a.mail_id) && S.repliesTo(a)))
  const cards = []
  // (a card the database refuses — the plans of these mails are still read: re-review #4)
  try {
    for (const a of actions) {
      const src = asked.find((m) => m.id === a.mail_id)
      // (a Gmail mail keeps its thread: the next mail of the thread finds the work this one became — lib/mailFlow.js)
      const [row] = await q(
        `insert into pro_actions(user_id,verb,text,icon,due,prompt,source) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
        [userId, a.verb, a.text, iconDomain(acc.provider, src, a.icon_domain), a.due || null, a.prompt, src ? { mail_id: src.id, from: src.from, subject: src.subject, ...(src.thread ? { thread_id: src.thread } : {}),
          // what the card is for, as the triage read it (lib/mailCard.js — the sheet's main action follows it)
          ...(CARD_KINDS.includes(a.kind) ? { kind: a.kind, kind_read: { by: 'triage', at: new Date().toISOString() } } : {}) } : null])
      emit(userId, 'action', row)
      if (row.source?.mail_id) cards.push(row)
    }
  } finally {
    // (the plans of these mails, with the Home cards they made)
    readPlans(cards)
  }
  // a mail of a thread that is already a running instance's goes to that instance, without a model (lib/mailFlow.js)
  const MF = await import('./mailFlow.js')
  const threaded = await MF.linkByThread(userId, cards).catch((e) => { console.warn('[mail] thread', e.message); return new Map() })
  // (the rules' posts: the summary for the room, the body when the rule says so; a mail with no card gets one already done)
  await toRooms(cards)
  // the brief and the mailbox's own lines go into the person's 브리프 conversation (lib/ownConversations.js), never into the conversation
  // the person happens to be in
  if (r.brief) {
    const t = await mainThread(userId)
    const h = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hour12: false }))
    const label = h < 12 ? L('모닝 브리프', 'Morning brief') : h < 18 ? L('오후 브리프', 'Afternoon brief') : L('이브닝 브리프', 'Evening brief')
    await addMessage(userId, t.id, 'system', 'divider', { text: label, ...aside(bc, { named: true }) })
    // the brief is about these mails: each one's chip opens its Home card's mail — or, once the mail is an instance's, that instance
    // (2026-11-24: 「지금은 요약 메시지만 보임 … 좌측 홈 패널에서 작업하던 화면으로의 링크가 필요함」)
    const now = cards.length ? await q('select * from pro_actions where id = any($1::uuid[])', [cards.map((c) => c.id)]) : []
    const mails = cards.map((c) => now.find((x) => x.id === c.id) || c).map(MF.refOf)
    await addMessage(userId, t.id, 'agent', 'text', { text: r.brief, ...(mails.length ? { mails } : {}), ...aside(bc) })
    await listOwn(userId, bc, label, r.brief).catch((e) => console.warn('[mail] brief list', e.message))
  } else if (announce) await quiet()
  // Every mail that made a Home card is read by the company map's router now, as it arrives (2026-11-24: the map's reading is not left to
  // the first time the sheet is opened — a process set to 자동 starts, and does its first work, on the mail itself; its cost is accepted
  // for a company that uses the map). lib/mailFlow.js routeMailCards: 자동 starts and lives with its instance (its work folder holds the
  // mail — lib/mailWork.js), 제안 is asked on the card, 관찰 is never read; the reading stays on the card for the sheet. A mail of a thread
  // already linked to a running instance joined it above and is not read again — it never starts a second one. (The demo mailbox's
  // sample mails only make cards: the sheet reads them when opened.)
  const docs = new Map((r.drafts || []).filter((d) => d.items?.length).map((d) => [d.mail_id, d]))
  const routed = new Map()
  for (const src of asked) {
    const mine = cards.filter((c) => c.source.mail_id === src.id)
    if (src.fixture || !mine.length || threaded.has(src.id)) continue
    routed.set(src.id, MF.routeMailCards(userId, src, mine, deps).catch((e) => { console.warn('[mail] route', e.message); return false }))
  }
  // documents the mail asks for: drafts are made right away, before anyone asks (the person reviews them)
  for (const d of docs.values()) {
    const src = asked.find((m) => m.id === d.mail_id)
    if (!(src && !src.fixture)) continue
    // the company map takes the mail first (read above for a mail with cards — 자동 starts, 제안 is asked on the card; a mail without
    // cards: lib/ontology/run.js), else a flow process mining registered (lib/mining), else the ad-hoc drafts. A mail of a thread already
    // linked to a running instance is not started again
    const mine = cards.filter((c) => c.source.mail_id === src.id)
    // (deps — tests: mapMail · miningMail · draft stand in for the company map's, process mining's and the ad-hoc drafts' start)
    const mapMail = deps.mapMail || ((...a) => import('./ontology/run.js').then((o) => o.routeMail(...a)))
    const miningMail = deps.miningMail || ((...a) => import('./mining/service.js').then((m) => m.routeMail(...a)))
    const route = threaded.has(src.id) ? Promise.resolve(false)
      : routed.get(src.id) || (mine.length ? Promise.resolve(false) : mapMail(userId, src, d))
    route
      .then((done) => done || (threaded.has(src.id) ? false : miningMail(userId, src, d).then(async (x) => {
        // (a registered flow put the mail in its instance's conversation itself: the cards only point there)
        if (x?.instId && mine.length) await MF.linkCards(userId, mine[0], { instId: x.instId, via: 'auto' }, { quiet: true }).catch((e) => console.warn('[mail] link', e.message))
        return x
      })))
      .catch((e) => { console.warn('[mail] route', e.message); return false })
      .then((routed) => routed || (deps.draft || draftFromMail)(userId, src, d, { answered: answered.has(src.id) })).catch((e) => console.warn('[mail] drafts', e.message))
  }
  return { fresh: fresh.length, actions: actions.length, ...(own.length ? { own: own.length } : {}), ...(answered.size ? { answered: answered.size } : {}) }
}

// The logo domain on a Home card. The model guesses a company domain from the sender ("aurora-mfg.com"),
// which for a demo mailbox's fictional senders can be a real company: a demo mailbox only ever gets
// the sender's own (reserved example) domain, which the card shows as a letter tile. A real mailbox
// keeps the model's domain only when it is the sender's, so a card never shows someone else's logo.
export function iconDomain(provider, src, guess) {
  const sender = /@([^>\s]+)>?\s*$/.exec(String(src?.from || ''))?.[1]?.toLowerCase() || ''
  if (provider === 'demo') return sender || null
  const g = String(guess || '').toLowerCase().replace(/^www\./, '')
  if (!g) return null
  return !sender || sender === g || sender.endsWith(`.${g}`) || g.endsWith(`.${sender}`) ? g : sender
}

// The tenant a mailbox was connected in, kept with its credentials (Gmail since the company's own
// clients; IMAP from now on) — or null (the demo mailbox, an older IMAP connection).
export async function mailTenantOf(userId, provider) {
  const sec = provider === 'gmail' ? await getSecret(userId, 'oauth', 'google') : provider === 'imap' ? await getSecret(userId, 'login', 'imap') : null
  return sec?.tenant || null
}

// One mailbox's poll, in the tenant it was connected in when that is known: the drafts its mails ask
// for are made by that tenant's agents. A person in several tenants otherwise polled in the default
// one, and the agent refused the drafts (deepagents 403 "테넌트 'localhost' 에 대한 접근 권한이 없습니다",
// 2026-11-23 — the card 「…초안 검토하고 회신하기」 came with no drafts). Then in the owner's language.
export async function pollInTenant(userId, provider) {
  const t = await mailTenantOf(userId, provider).catch(() => null)
  // (its model calls count as mail checking — lib/usage.js)
  const run = () => asUser(userId, () => pollUser(userId), jobOf('mail_poll'))
  return t ? withTenant(t, run) : run()
}

export function startPoller() {
  setInterval(async () => {
    for (const { user_id, provider } of await q('select user_id, provider from pro_mail_accounts')) {
      await pollInTenant(user_id, provider).catch((e) => console.warn('[mail]', user_id, e.message))
    }
  }, config.mailPollSeconds * 1000)
}

// ---------- drafts a mail asks for ----------
// Made right away, before anyone asks: 한글 documents by filling a template with office-mcp
// (generate_hwpx, called from here), the others by the agent with its document skills.
const SKILL_RULES_EN = {
  xlsx: (name) => `With the Excel (xlsx) skill, create /workspace/${name}: at the top the title, to, from, quote date and validity; an item table (item, specification, quantity, unit price, amount — amount as the formula =quantity*unit price); below it subtotal, VAT (10%) and total rows (all formulas); thousands separators; a colored header row. Use the quantities and terms in the mail as they are, and fill the unit prices with reasonable assumed values in KRW (₩). Write every text in the sheet in English.`,
  docx: (name) => `With the Word (docx) skill, create /workspace/${name}, written in English.`,
  pptx: (name) => `With the PowerPoint (pptx) skill, create /workspace/${name}, written in English.`,
}
const skillRule = (format) => (isEn() ? SKILL_RULES_EN : SKILL_RULES)[format]
const SKILL_RULES = {
  xlsx: (name) => `엑셀(xlsx) 스킬로 /workspace/${name} 를 만드세요: 위에 제목·수신·발신·견적일·유효기간, 품목 표(품목·규격·수량·단가·금액 열, 금액은 =수량*단가 수식), 그 아래 공급가액 소계·부가세(10%)·합계 행(모두 수식), 숫자는 천 단위 쉼표 서식, 머리글은 색으로 구분. 메일의 수량·조건을 그대로 쓰고, 단가는 합리적인 가정값으로 채우세요.`,
  docx: (name) => `워드(docx) 스킬로 /workspace/${name} 를 만드세요.`,
  pptx: (name) => `파워포인트(pptx) 스킬로 /workspace/${name} 를 만드세요.`,
}
// tag: where its card is filed in the main chat (the mail's own conversation — lib/ownConversations.js)
export async function hwpxDraft(userId, threadId, mail, item, customer, { templateUrl, extra, tag = {} } = {}) {
  const args = {
    template_url: templateUrl || config.proposalTemplateUrl || config.hwpxTemplateUrl,
    report_topic: item.name.replace(/\.hwpx$/i, ''),
    report_description: isEn()
      ? `A ${item.kind} for ${customer || 'the customer'}, written entirely in English (every heading, table cell and sentence you fill in). Cover everything the mail asks for: ${String(mail.text || '').slice(0, 1500)}. Keep the number of table rows as in the template and fill the cells for this customer. Leave the picture as it is.${extra ? ` ${extra}` : ''}`
      : `${customer || '고객'}에게 보내는 ${item.kind}. 메일 요구사항을 모두 반영: ${String(mail.text || '').slice(0, 1500)}. 표의 행 수는 템플릿 그대로 두고 칸을 이 고객에 맞게 채우세요. 그림은 그대로 둡니다.${extra ? ` ${extra}` : ''}`,
    reference_text: L(`보낸 사람: ${mail.from}\n제목: ${mail.subject}\n${String(mail.text || '').slice(0, 2500)}`, `From: ${mail.from}\nSubject: ${mail.subject}\n${String(mail.text || '').slice(0, 2500)}`),
    image_generation_enabled: false, image_reference_enabled: false, tenant_id: config.tenantId,
  }
  const [job] = await q('insert into pro_draft_jobs(user_id, thread_id, args) values ($1,$2,$3) returning id', [userId, threadId, { tool: args, name: item.name, mail_id: mail.id, ...(isEn() ? { lang: 'en' } : {}), ...(tag.context ? { tag } : {}) }])
  return runHwpxJob(job.id, userId, threadId, args, item.name, mail.id, tag)
}
// mailId: the mail whose draft this is, kept on the card (lib/mining/recorder.js finds the case by it)
async function runHwpxJob(id, userId, threadId, args, name, mailId, tag = {}) {
  const { callOfficeMcp } = await import('./officeMcp.js')
  try {
    const r = await callOfficeMcp('generate_hwpx', args)
    const url = r.file_url || r.url || r.download_url
    if (!url) throw new Error(`generate_hwpx gave no file: ${JSON.stringify(r).slice(0, 200)}`)
    await addMessage(userId, threadId, 'agent', 'file', { ext: 'hwpx', url, name, draft: true, ...(mailId ? { mail_id: mailId } : {}), ...tag })
    await q(`update pro_draft_jobs set status='done' where id=$1`, [id])
  } catch (e) {
    await q(`update pro_draft_jobs set status='failed' where id=$1`, [id])
    throw e
  }
}
// a restart of this server mid-way: the 한글 drafts still running start over
export async function resumeDrafts() {
  for (const j of await q(`update pro_draft_jobs set status='running' where status='running' and created_at > now() - interval '1 hour' returning *`)) {
    console.log(`[mail] resuming draft ${j.args.name}`)
    asUser(j.user_id, () => runHwpxJob(j.id, j.user_id, j.thread_id, j.args.tool, j.args.name, j.args.mail_id, j.args.tag || {}).catch(async (e) => {
      console.warn('[mail] resumed draft', e.message)
      await addMessage(j.user_id, j.thread_id, 'agent', 'text', { text: L(`${j.args.name} 초안을 만들지 못했어요: ${e.message}`, `I couldn't make the draft of ${j.args.name}: ${e.message}`), ...(j.args.tag || {}) })
    }), jobOf('mail_draft'))
  }
}
// A design request (a floor plan with the proposal): CADCraft draws it first (the agent, through
// its MCP); the drawing, rendered to PNG, goes into the proposal template's picture before office-mcp
// fills it, with the room schedule from the drawing; the quote is worked out from the same areas.
async function designDrafts(userId, t, mail, d, items, conv = null) {
  const tag = aside(conv)
  const { sessionFor } = await import('./supa.js')
  const { delegate } = await import('./agent.js')
  const [p] = await q('select email, name from pro_profile where user_id=$1', [userId])
  const { user, session } = await sessionFor(p.email, p.name)
  const customer = d.customer || L(CUSTOMER_STAND_IN.ko, CUSTOMER_STAND_IN.en)
  const plan = items.find((i) => i.format === 'dxf')
  const body = String(mail.text || '').slice(0, 2500)
  // 1) the floor plan, drawn in CADCraft through its MCP (lib/floorPlan.js)
  const status = (text) => emit(userId, 'status', { threadId: t.id, text })
  status(L('도면 배치 정하는 중', 'Laying out the floor plan'))
  const { layoutFromMail, drawFloorPlan } = await import('./floorPlan.js')
  const { publish } = await import('./office.js')
  const layout = await layoutFromMail(mail)
  let drawn = null
  try {
    drawn = await drawFloorPlan(userId, layout, plan.name, (step) => status(L(`캐드크래프트로 도면 그리는 중 · ${step}`, `Drawing in CADCraft · ${step}`)))
  } finally { status(null) }
  const doc = await publish(userId, drawn.path)
  const card = { content: { ...doc, path: drawn.path } }
  await addMessage(userId, t.id, 'agent', 'file', { ...doc, path: drawn.path, draft: true, mail_id: mail.id, ...tag })
  const rooms = drawn.rooms.map((r) => `${r.name} | ${r.area}㎡ | ${r.use}`).join(' / ')
  await addMessage(userId, t.id, 'agent', 'text', { text: L(`캐드크래프트로 평면도(${drawn.width}m × ${drawn.depth}m)를 그렸어요. 실별 면적은 ${drawn.rooms.map((r) => `${r.name} ${r.area}㎡`).join(', ')}이에요. 이 도면으로 제안서와 견적서를 만들게요.`,
    `I drew the floor plan (${drawn.width} m × ${drawn.depth} m) in CADCraft. Room areas: ${drawn.rooms.map((r) => `${r.name} ${r.area} ㎡`).join(', ')}. I'll make the proposal and the quote from this drawing.`), ...tag })
  let templateUrl = config.proposalTemplateUrl || config.hwpxTemplateUrl
  // (English mode makes a Word proposal instead, unless the mail named a Hangul one)
  if (card?.content?.url && (!isEn() || items.some((x) => x.format === 'hwpx'))) {
    try { templateUrl = await designTemplate(userId, card.content.url) } catch (e) { console.warn('[mail] design template', e.message) }
  }
  const jobs = []
  for (const i of items.filter((x) => x.format === 'hwpx')) {
    jobs.push(hwpxDraft(userId, t.id, mail, i, customer, { templateUrl,
      extra: L(`평면도(${plan.name})를 2번 '설계 평면도' 그림으로 그대로 두고, '공간 구성' 표는 평면도의 실별 면적으로 채우세요: ${rooms}`,
        `Keep the floor plan (${plan.name}) as picture 2 (the design floor plan) and fill the space plan table with the room areas from the floor plan: ${rooms}`), tag })
      .catch(async (e) => { console.warn('[mail] hwpx draft', e.message); await addMessage(userId, t.id, 'agent', 'text', { text: L(`${i.name} 초안을 만들지 못했어요: ${e.message}`, `I couldn't make the draft of ${i.name}: ${e.message}`), ...tag }) }))
  }
  const others = items.filter((x) => skillRule(x.format))
  if (others.length && isEn()) {
    // English: the proposal is a Word document the agent writes with the floor plan picture in it
    const picture = card?.content?.url && others.some((i) => i.format === 'docx') ? await planPicture(card.content.url).catch((e) => { console.warn('[mail] plan picture', e.message); return null }) : null
    jobs.push(delegate({ user, session, threadId: t.id, silent: true, fileTag: { mail_id: mail.id }, ...(conv ? { pin: pinOf(conv), background: true } : {}),
      text: `Make draft documents in advance to answer the same customer mail (${mail.subject}). Room areas from the floor plan just drawn: ${rooms}\nMail body: ${body}\n\n` +
        others.map((i, k) => `${k + 1}) ${i.kind} — file name "${i.name}". ${i.format === 'xlsx'
          ? `With the Excel (xlsx) skill, create /workspace/${i.name}: at the top the title, to, from, quote date and validity; an item table (category, item, quantity, unit, unit price, amount — amount as the formula =quantity*unit price) with the design fee (floor plan and finishing design, 1 lot), interior work per room (area in ㎡ × price per ㎡, one row per room), furniture and fixtures (by the number of seats), and electrical and equipment (1 lot); below it subtotal, VAT (10%) and total rows (all formulas), thousands separators, colored header row. Use reasonable assumed unit prices in KRW (₩).`
          : i.format === 'docx'
          ? `With the Word (docx) skill, create the store design proposal at /workspace/${i.name}: a cover (customer, title, date), the design concept (mood and materials the mail asks for), a space plan table (room, area, use: ${rooms}), ${picture ? `the floor plan picture (${picture}, fitted to the page width: 6 inches wide, its height from its own aspect ratio, with a caption), ` : ''}the schedule and next steps, in that order.`
          : skillRule(i.format)(i.name)}`).join('\n') +
        `\n\n(The floor plan is already made — do not draw it again.) When they are done, give the file names and the unit prices you assumed in two or three lines. Write the progress notes, the answer and every text inside the files in English.` })
      .catch((e) => console.warn('[mail] drafts', e.message)))
  } else if (others.length) {
    jobs.push(delegate({ user, session, threadId: t.id, silent: true, fileTag: { mail_id: mail.id }, ...(conv ? { pin: pinOf(conv), background: true } : {}),
      text: `같은 고객 메일(${mail.subject})에 회신할 문서 초안을 미리 만드세요. 방금 그린 평면도의 실별 면적: ${rooms}\n메일 본문: ${body}\n\n` +
        others.map((i, k) => `${k + 1}) ${i.kind} — 파일 이름 "${i.name}". ${i.format === 'xlsx'
          ? `엑셀(xlsx) 스킬로 /workspace/${i.name} 를 만드세요: 위에 제목·수신·발신·견적일·유효기간, 품목 표(구분·품목·수량·단위·단가·금액, 금액은 =수량*단가 수식) — 설계비(평면·마감 설계, 1식), 실별 인테리어 공사(면적 ㎡ × ㎡당 단가, 실마다 한 줄), 가구·집기(좌석 수 기준), 전기·설비(1식), 그 아래 공급가액 소계·부가세(10%)·합계 행(모두 수식), 천 단위 쉼표, 머리글 색 구분. 단가는 합리적인 가정값.`
          : SKILL_RULES[i.format](i.name)}`).join('\n') +
        `\n\n(평면도와 한글 제안서는 이미 따로 만들고 있으니 만들지 마세요.) 다 만들면 파일 이름과 가정한 단가를 두세 줄로 적으세요. 진행 설명과 답은 모두 한국어(해요체)로 쓰세요.` })
      .catch((e) => console.warn('[mail] drafts', e.message)))
  }
  await Promise.all(jobs)
}

// the drawing as a picture for a document: CADCraft renders the DXF on its dark canvas, PhotoCraft
// turns it into ink on paper. Resolves with the PNG's path (in `dir`).
async function renderPlan(dxfUrl, dir) {
  const { execFile } = await import('node:child_process')
  const dxf = path.join(dir, 'plan.dxf'), png = path.join(dir, 'plan.png')
  await fs.promises.writeFile(dxf, Buffer.from(await (await fetch(dxfUrl)).arrayBuffer()))
  await new Promise((res, rej) => execFile(config.craftCli.cadcraft, ['convert', dxf, png], { timeout: 120_000 }, (e) => (e ? rej(e) : res())))
  // CADCraft renders on its dark canvas in layer colours; a document wants ink on paper: every stroke
  // charcoal on white, by distance from the background (not brightness — red lines are as dark as the ground)
  const light = path.join(dir, 'plan-light.png')
  const steps = [['select.magicWand', { x: 3, y: 3, tolerance: 14, contiguous: false, antiAlias: false }], ['edit.fill', { contents: 'color', color: '#ffffff' }],
    ['select.inverse'], ['select.modify.expand', { radius: 1 }], ['edit.fill', { contents: 'color', color: '#2b2f36' }], ['select.deselect']]
  const args = ['run', png, ...steps.flatMap(([id, params]) => ['--cmd', id, ...(params ? ['--params', JSON.stringify(params)] : [])]), '--out', light]
  const lit = await new Promise((res) => execFile(config.craftCli.photocraft, args, { timeout: 120_000 }, (e) => res(!e)))
  return lit ? light : png
}

// the floor plan as a picture an agent can put in a Word document (English mode's proposal): saved
// where the agent's sandbox sees it; resolves with its sandbox path
export async function planPicture(dxfUrl) {
  const os = await import('node:os')
  const { workspaceHostPath } = await import('./missions.js')
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pgpt-plan-'))
  try {
    const png = await renderPlan(dxfUrl, dir)
    const rel = `/workspace/pgpt-drafts/${crypto.randomUUID()}/floor-plan.png`
    const host = path.join(await workspaceHostPath('/workspace'), rel.slice('/workspace/'.length))
    await fs.promises.mkdir(path.dirname(host), { recursive: true })
    await fs.promises.copyFile(png, host)
    return rel
  } finally { fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}) }
}

// the proposal template with the drawing in its picture (a 3:2 slot), as a URL office-mcp can fill
export async function designTemplate(userId, dxfUrl) {
  const os = await import('node:os')
  const { default: JSZip } = await import('jszip')
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pgpt-plan-'))
  try {
    const picture = await renderPlan(dxfUrl, dir)
    const zip = await JSZip.loadAsync(await fs.promises.readFile(config.designTemplatePath))
    zip.file('BinData/image1.png', await fs.promises.readFile(picture))
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', mimeType: 'application/hwp+zip' })
    const { admin } = await import('./supa.js')
    const key = `pgpt-pro/${userId}/${crypto.randomUUID()}.hwpx`
    const { error } = await admin.storage.from('files').upload(key, buf, { contentType: 'application/octet-stream', upsert: false })
    if (error) throw error
    return `${config.supabaseUrl}/storage/v1/object/public/files/${key}`
  } finally { fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}) }
}

// answered: the person has replied to the mail already (lib/mailSelf.js answeredOf) — the drafts are made all the same, on a review card
// (kind task, the names kept as `drafted`), not on a reply card (`drafts` makes a card a reply — lib/mailReply.js isReplyCard)
async function draftFromMail(userId, mail, d, { answered = false } = {}) {
  const [p] = await q('select email, name from pro_profile where user_id=$1', [userId])
  if (!p?.email) return
  const t = await mainThread(userId)
  const items = d.items.filter((i) => i.format === 'hwpx' || i.format === 'dxf' || skillRule(i.format)).slice(0, 4)
  if (!items.length) return
  // a design proposal needs its drawing, whether or not the mail lists one
  if (!items.some((i) => i.format === 'dxf') && (/평면도|설계도|도면|배치도|인테리어|설계\s*제안/.test(`${mail.subject} ${mail.text}`) || /floor\s*plan|blueprint|layout drawing|interior|design proposal|store design/i.test(`${mail.subject} ${mail.text}`))) {
    items.unshift(L({ kind: '평면도', format: 'dxf', name: `${(d.customer || '고객').trim()} 평면도.dxf` }, { kind: 'floor plan', format: 'dxf', name: `${(d.customer || 'Customer').trim()} floor plan.dxf` }))
  }
  // an install without CADCraft (Docker lite): the other drafts still come, the drawing is left to a person
  const { craftAvailable } = await import('../mcp/craft.js')
  let noPlan = false
  if (items.some((i) => i.format === 'dxf') && !craftAvailable('cadcraft')) {
    noPlan = true
    items.splice(0, items.length, ...items.filter((i) => i.format !== 'dxf'))
    if (!items.length) return
  }
  const rank = { dxf: 0, hwpx: 1, docx: 1, xlsx: 2 }
  items.sort((a, b) => (rank[a.format] ?? 3) - (rank[b.format] ?? 3))
  const what = items.map((i) => i.kind).join(L('·', ', '))
  const customer = d.customer || L(CUSTOMER_STAND_IN.ko, CUSTOMER_STAND_IN.en)
  // the Review card first: the chat line about the mail carries its chip (lib/mailFlow.js), and it keeps the mail's thread and instance
  const [sib] = await q(`select source from pro_actions where user_id=$1 and source->>'mail_id'=$2 order by created_at limit 1`, [userId, String(mail.id)])
  // the drafts are the mail's own work: a conversation of their own in the main chat (lib/ownConversations.js), kept on the card so its
  // reply and its follow-ups know it
  const conv = { conversationId: mailConversationId(userId, mail.id), title: L(`메일 · ${customer} ${what} 요청`, `Mail · ${customer} ${what} request`), kind: 'mail' }
  const names = items.map((i) => i.name)
  const [row] = await q(
    `insert into pro_actions(user_id,verb,text,icon,due,prompt,source) values ($1,'Review',$2,null,null,$3,$4) returning *`,
    [userId, answered ? L(`${customer} ${what} 초안 검토`, `the ${what} drafts for ${customer}`) : L(`${customer} ${what} 초안 검토하고 회신하기`, `the ${what} drafts for ${customer} and reply`),
      answered ? L(`${customer}에게 보낼 ${what} 초안을 검토해 줘.`, `Please review the ${what} drafts for ${customer}.`) : L(`${customer}에게 보낼 ${what} 초안을 검토했어요. 회신 메일 초안을 써 줘.`, `I've reviewed the ${what} drafts for ${customer}. Please write a draft reply mail.`),
      { mail_id: mail.id, from: mail.from, subject: mail.subject, ...(answered ? { drafted: names, kind: 'task', answered: true } : { drafts: names }), ...(mail.thread ? { thread_id: mail.thread } : {}), ...(sib?.source?.inst ? { inst: sib.source.inst } : {}),
        conv: { id: conv.conversationId, title: conv.title } }])
  emit(userId, 'action', row)
  const { instRef } = await import('./mailFlow.js')
  const inst = instRef(row.source?.inst)
  await addMessage(userId, t.id, 'system', 'divider', { text: conv.title, ...aside(conv, { named: true }) })
  const intro = answered
    ? L(`${customer} 메일에서 ${what} 요청을 찾았어요. 이미 답장한 메일이라 초안만 만들어 둘게요.`, `I found a request for ${what} in the mail from ${customer}. You've replied to it already, so I'll just make the drafts.`)
    : L(`${customer} 메일에서 ${what} 요청을 찾았어요. 회신할 초안을 먼저 만들어 둘게요.`, `I found a request for ${what} in the mail from ${customer}. I'll make drafts for the reply first.`)
  await addMessage(userId, t.id, 'agent', 'text', { text: intro, mail: { from: mail.from, subject: mail.subject, actionId: row.id, mailId: mail.id, ...(inst ? { inst } : {}) }, ...aside(conv) })
  await listOwn(userId, conv, mail.subject || conv.title, intro).catch((e) => console.warn('[mail] drafts list', e.message))
  if (noPlan) await addMessage(userId, t.id, 'agent', 'text', { text: L('이 설치에는 캐드크래프트가 없어서 평면도는 그리지 않았어요. 제안서·견적서 초안만 만들게요.', "This install has no CADCraft, so I didn't draw the floor plan. I'll make only the proposal and quote drafts."), ...aside(conv) })
  // the mail is one case of ad-hoc work: its steps leave handover records process mining reads (lib/mining)
  const mining = await import('./mining/recorder.js')
  // (the case keeps only a customer the mail named — not our stand-in 「고객」: the screens show that when there is none, and a stand-in kept
  // there would read as a customer's name — lib/projectMining.js privateWordsOf)
  const caseId = await mining.openCase({ userId, mail, customer: d.customer || null, files: items.map((i) => i.name) }).catch((e) => console.warn('[mining] case', e.message))
  if (caseId) await mining.recordStep(caseId, '요청 메일 접수', { to: { id: userId, name: p.name } }).catch((e) => console.warn('[mining] step', e.message)) // (the case's own language: lib/mining/recorder.js)
  if (items.some((i) => i.format === 'dxf')) return designDrafts(userId, t, mail, d, items, conv).finally(() => mining.recordDrafts(t.id, mail.id).catch((e) => console.warn('[mining] drafts', e.message)))
  const tag = aside(conv)
  const jobs = items.filter((i) => i.format === 'hwpx').map((i) => hwpxDraft(userId, t.id, mail, i, customer, { tag })
    .catch(async (e) => { console.warn('[mail] hwpx draft', e.message); await addMessage(userId, t.id, 'agent', 'text', { text: L(`${i.name} 초안을 만들지 못했어요: ${e.message}`, `I couldn't make the draft of ${i.name}: ${e.message}`), ...tag }) }))
  const others = items.filter((i) => skillRule(i.format))
  if (others.length) {
    const { sessionFor } = await import('./supa.js')
    const { delegate } = await import('./agent.js')
    const { user, session } = await sessionFor(p.email, p.name)
    const text = isEn()
      ? `Make drafts of the documents the customer mail below asks for, before anyone asks. They are drafts the person in charge will open, review and correct.\n\n` +
        `Mail — from: ${mail.from}\nSubject: ${mail.subject}\nBody: ${String(mail.text || '').slice(0, 2500)}\n\n` +
        others.map((i, k) => `${k + 1}) ${i.kind} — file name "${i.name}". ${skillRule(i.format)(i.name)}`).join('\n') +
        `\n\n(Hangul documents are being made separately — do not make them.) When they are done, just give the file names briefly and two or three lines on what to check (assumed unit prices etc.). Write the progress notes, the answer and every text inside the files in English.`
      : `아래 고객 메일이 요청한 문서의 초안을, 사람이 따로 요청하기 전에 미리 만들어 두세요. 담당자가 열어서 검토하고 고칠 초안입니다.\n\n` +
      `메일 — 보낸 사람: ${mail.from}\n제목: ${mail.subject}\n본문: ${String(mail.text || '').slice(0, 2500)}\n\n` +
      others.map((i, k) => `${k + 1}) ${i.kind} — 파일 이름 "${i.name}". ${SKILL_RULES[i.format](i.name)}`).join('\n') +
      `\n\n(한글 문서는 따로 만들고 있으니 만들지 마세요.) 다 만들면 파일 이름만 짧게 알리고, 검토할 점(가정한 단가 등)을 두세 줄로 적으세요. 진행 설명과 답은 모두 한국어(해요체)로 쓰세요.`
    jobs.push(delegate({ user, session, threadId: t.id, text, silent: true, fileTag: { mail_id: mail.id }, pin: pinOf(conv), background: true }).catch((e) => console.warn('[mail] drafts', e.message)))
  }
  await Promise.all(jobs)
  await mining.recordDrafts(t.id, mail.id).catch((e) => console.warn('[mining] drafts', e.message))
}

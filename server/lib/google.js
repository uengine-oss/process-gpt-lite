// Google Calendar / Gmail / Drive calls made with the user's own OAuth token from the vault.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { googleAccessToken, driveFileToken } from './mail.js'
import { otherAccount, otherAccountText } from './googleAccount.js'
import { L } from './lang.js'
import { isOle, OLE_MAX } from './legacyOffice.js'

// token: an access token the caller already has (Drive resolves it once per call; the unit tests give one) instead of
// the person's from the vault on every request
// (every Drive · Calendar · Gmail call ends within GAPI_MS unless the caller gives its own signal — 2nd review #133)
const GAPI_MS = Number(process.env.PRO_GOOGLE_API_MS) || 30000
async function gapi(userId, url, { method = 'GET', body, raw, token, signal = AbortSignal.timeout(GAPI_MS) } = {}) {
  const at = token || await googleAccessToken(userId)
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${at}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    ...(signal ? { signal } : {}),
  })
  if (raw) return res
  const text = await res.text()
  if (!res.ok) throw googleError(`Google ${res.status}`, res.status, text)
  return text ? JSON.parse(text) : {}
}

// A refusal from Google with its status and Google's own reasons (ErrorInfo.reason, errors[].reason) as data — googleStatus, not
// status: a route must never answer Google's 401 as the app's own (that signs the person out)
function googleError(head, status, text) {
  let j = null
  try { j = JSON.parse(text) } catch { /* not JSON */ }
  const e = j?.error || {}
  const msg = j ? e.message : String(text || '').slice(0, 200)
  const reasons = [...(e.details || []).map((d) => d?.reason), ...(e.errors || []).map((x) => x?.reason)].filter(Boolean)
  return Object.assign(new Error(`${head}${msg ? `: ${msg}` : ''}`), { googleStatus: status, googleReasons: reasons })
}

// A Drive refusal said plainly (spec google-connect 「Google 연결은 로그인한 계정으로 한 번에」), for the agent to pass on:
//   - the Drive API turned off in the company client's Google Cloud project (SERVICE_DISABLED · accessNotConfigured): the company
//     administrator's setting — not the account or the file, nothing else guessed
//   - a file the connected account can't see (404, or 403 that is not a missing scope) while that account is not the signed-in
//     one (connected · login: their addresses): which two accounts, and to connect again with the signed-in one
//   - the account's storage is full (storageQuotaExceeded): the person's own Drive has no room — said as that
//   - a write (write: an upload or a new folder) Google refuses for the token's scope: code drive_upload_scope — the caller offers
//     「Drive 에 올리기 허용」 (lib/driveWrite.js); into a folder (parentId) Google does not let this connection write to (404, or 403
//     that is not a missing scope, same account): which folder, and where a file can go instead
// Anything else as it was.
export function driveRefusal(e, { connected = '', login = '', write = false, parentId = '' } = {}) {
  const status = e?.googleStatus
  const reasons = new Set(e?.googleReasons || [])
  if (status === 403 && reasons.has('storageQuotaExceeded')) {
    return Object.assign(new Error(L('연결한 Google 계정의 Drive 저장 공간이 가득 차서 올리지 못했어요. 그 계정의 Drive 에서 자리를 비우거나 저장 공간을 늘린 뒤 다시 올려 주세요.',
      "The connected Google account's Drive storage is full, so nothing was uploaded. Free up space in that account's Drive (or add storage) and try again.")), { code: 'drive_full', googleStatus: status })
  }
  if (status === 403 && (reasons.has('SERVICE_DISABLED') || reasons.has('accessNotConfigured'))) {
    return Object.assign(new Error(L('회사 Google 클라이언트의 Google Cloud 프로젝트에서 Google Drive API 가 꺼져 있어요. 연결한 계정이나 파일의 문제가 아니라 회사 관리자의 Google Cloud 설정이라, 다시 연결해도 바뀌지 않아요. 회사 관리자에게 그 프로젝트에서 Google Drive API 를 켜 달라고 알려 주세요.',
      "The Google Drive API is turned off in the Google Cloud project of the company's Google client. That is the company administrator's Google Cloud setting, not the account or the file, so connecting again changes nothing. Ask the company administrator to turn the Google Drive API on in that project.")), { code: 'drive_api_off' })
  }
  const scope = reasons.has('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || reasons.has('insufficientPermissions')
  if ((status === 404 || (status === 403 && !scope)) && otherAccount(connected, login)) {
    return Object.assign(new Error(`${e.message} — ${otherAccountText(connected, login, 'file')}`), { code: 'drive_other_account', googleStatus: status })
  }
  if (write && status === 403 && scope) return Object.assign(e, { code: 'drive_upload_scope', tokenScope: reasons.has('ACCESS_TOKEN_SCOPE_INSUFFICIENT') })
  if (write && parentId && (status === 404 || status === 403)) {
    return Object.assign(new Error(L(`그 폴더(${parentId})에는 넣지 못했어요: 폴더가 없거나, 이 연결로는 그 폴더에 쓸 수 없어요. Lite 는 새 파일과 폴더를 만들 수만 있고 이미 있는 것은 바꾸지 않아요. 폴더를 지정하지 않고 내 드라이브 맨 위에 올리거나, drive_create_folder 로 새 폴더를 만들어 거기에 올려 주세요.`,
      `Nothing could be put in that folder (${parentId}): it is not there, or this connection may not write into it. Lite can only make new files and folders and never changes what is already there. Upload without a folder (the top of My Drive), or make a new folder with drive_create_folder and upload there.`)), { code: 'drive_folder_unusable', googleStatus: status })
  }
  return e
}

const CAL = () => `${config.google.calendarUrl}/calendars`
const slimEvent = (e) => ({
  id: e.id, summary: e.summary, start: e.start?.dateTime || e.start?.date, end: e.end?.dateTime || e.end?.date,
  location: e.location, description: e.description?.slice(0, 500), htmlLink: e.htmlLink,
})

export async function calendarList(userId, { timeMin, timeMax, q, calendarId = 'primary', max = 50 }) {
  const p = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: String(max) })
  if (timeMin) p.set('timeMin', new Date(timeMin).toISOString())
  if (timeMax) p.set('timeMax', new Date(timeMax).toISOString())
  if (q) p.set('q', q)
  const r = await gapi(userId, `${CAL()}/${encodeURIComponent(calendarId)}/events?${p}`)
  return (r.items || []).map(slimEvent)
}

// all-day when only a date is given; otherwise a timed event in the given time zone (Asia/Seoul unless said)
function when(v, durationMin, timeZone = 'Asia/Seoul') {
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { start: { date: v }, end: { date: v } }
  const s = new Date(v)
  const e = new Date(s.getTime() + (durationMin || 60) * 60000)
  return { start: { dateTime: s.toISOString(), timeZone }, end: { dateTime: e.toISOString(), timeZone } }
}

export async function calendarCreate(userId, { summary, start, durationMin, description, location, timeZone, calendarId = 'primary' }) {
  const t = when(start, durationMin, timeZone || undefined)
  if (t.end.date) {
    // (the next day by the calendar date itself: a server west of UTC read the local date one day early)
    const d = new Date(`${t.end.date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)
    t.end.date = d.toISOString().slice(0, 10)
  }
  return slimEvent(await gapi(userId, `${CAL()}/${encodeURIComponent(calendarId)}/events`, { method: 'POST', body: { summary, description, location, ...t } }))
}

export async function calendarUpdate(userId, { eventId, summary, start, durationMin, description, location, calendarId = 'primary' }) {
  const patch = { ...(summary && { summary }), ...(description && { description }), ...(location && { location }), ...(start && when(start, durationMin)) }
  return slimEvent(await gapi(userId, `${CAL()}/${encodeURIComponent(calendarId)}/events/${eventId}`, { method: 'PATCH', body: patch }))
}

// (config.google.gmailUrl: Google's own unless a test points it at a fake Gmail)
const GM = () => `${config.google.gmailUrl}/users/me`
const partHeader = (p, n) => p?.headers?.find((h) => String(h.name).toLowerCase() === n)?.value
const header = (m, n) => partHeader(m.payload, n)

function bodyText(part) {
  if (!part) return ''
  if (part.mimeType === 'text/plain' && part.body?.data) return Buffer.from(part.body.data, 'base64url').toString('utf8')
  for (const p of part.parts || []) { const t = bodyText(p); if (t) return t }
  if (part.body?.data) return Buffer.from(part.body.data, 'base64url').toString('utf8').replace(/<[^>]+>/g, ' ')
  return ''
}

export async function gmailSearch(userId, { query, max = 10 }, { token } = {}) {
  const list = await gapi(userId, `${GM()}/messages?maxResults=${max}&q=${encodeURIComponent(query || '')}`, { token })
  const out = []
  for (const { id } of list.messages || []) {
    const m = await gapi(userId, `${GM()}/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`, { token })
    out.push({ id, from: header(m, 'from'), subject: header(m, 'subject'), date: header(m, 'date'), snippet: m.snippet })
  }
  return out
}

// ---------- a mail's attachments (2026-12-03) ----------
// Production 12-03: the contract to update was the .doc attached to an old mail, and gmail_read gave the body only — the agent tried
// Drive, another server's download tool and a browser task (no Google login there) and stopped without a draft. gmail_read now lists the
// files a mail carries (no bytes), gmail_attachment_read gives one's text the way drive_read does, gmail_attachment_save hands the file
// itself to this conversation (lib/gmailFiles.js). Reading an attachment needs no other permission than reading the mail (gmail.readonly).
// Every part with a file name, in the mail's order, also inside a forwarded mail — not a picture placed in the body (inline, with a
// Content-ID: a signature's logo). A part whose bytes came inside the message itself (no attachmentId) is named part:<its part id>.
export function gmailAttachments(payload) {
  const out = []
  const walk = (p, depth = 0) => {
    if (!p || depth > 20) return
    const name = String(p.filename || '').trim()
    if (name) {
      const inline = /^inline\b/i.test(String(partHeader(p, 'content-disposition') || '')) && !!partHeader(p, 'content-id') && /^image\//i.test(p.mimeType || '')
      if (!inline && (p.body?.attachmentId || p.body?.data)) {
        out.push({ attachmentId: p.body.attachmentId || `part:${p.partId}`, name, mimeType: p.mimeType || '', size: Number(p.body?.size) || 0, part: p })
      }
    }
    for (const c of p.parts || []) walk(c, depth + 1)
  }
  walk(payload)
  return out
}
const slimAtt = ({ attachmentId, name, mimeType, size }) => ({ attachmentId, name, mimeType, size })
// what the agent is told with a mail that has attachments, and with Drive results: how to read them — not a browser task, which has no
// Google login (2026-12-03: it opened docs.google.com read-only, met Google's sign-in page and gave up after four minutes)
export const NO_BROWSER = () => L('브라우저 작업(browser_task)은 이 사람의 Google 에 로그인되어 있지 않아 Gmail 첨부 · Drive 파일을 열지 못해요 — Google 파일은 이 도구들로만 읽으세요.',
  "A browser task (browser_task) is not signed in to this person's Google, so it cannot open Gmail attachments or Drive files: read Google files with these tools only.")
export const ATTACHMENTS_NOTE = () => L(`첨부 파일의 글은 gmail_attachment_read(messageId, attachmentId)로 읽어요(Word · Excel · PowerPoint — 옛 .doc · .xls · .ppt 도 — PDF · 한글 .hwpx). 파일 자체가 필요하면(고쳐 쓰거나 다른 곳에 넣을 때) gmail_attachment_save 로 이 대화에 받으세요. ${NO_BROWSER()}`,
  `Read an attachment's text with gmail_attachment_read (messageId, attachmentId) — Word, Excel and PowerPoint (also the old .doc, .xls, .ppt), PDF, Hangul .hwpx. When the file itself is needed (to edit it or put it somewhere), take it into this conversation with gmail_attachment_save. ${NO_BROWSER()}`)

export async function gmailRead(userId, { id }, { token } = {}) {
  const m = await gapi(userId, `${GM()}/messages/${encodeURIComponent(id)}?format=full`, { token })
  const atts = gmailAttachments(m.payload).map(slimAtt)
  return { id, from: header(m, 'from'), to: header(m, 'to'), subject: header(m, 'subject'), date: header(m, 'date'), text: bodyText(m.payload).slice(0, 12000),
    attachments: atts, ...(atts.length ? { note: ATTACHMENTS_NOTE() } : {}) }
}

const MSG_ID = /^[A-Za-z0-9_-]{1,200}$/
const ATT_ID = /^(?:[A-Za-z0-9_-]{1,4000}|part:[0-9.]{1,40})$/
const badAtt = () => Object.assign(new Error(L('messageId 와 attachmentId 는 gmail_read 가 돌려준 값을 그대로 주세요.', 'Give messageId and attachmentId exactly as gmail_read returned them.')), { code: 'gmail_bad_id' })
// One attachment's bytes, as the person (their own token): → { message: {messageId, subject, from, date}, meta: {attachmentId, name, mimeType,
// size} | null, buf } — buf null when it is larger than maxBytes (not fetched when its size says so). Gmail gives an attachment a new id every
// time the message is read; an id from an earlier gmail_read still fetches it. Its name and type: the part with that id, else the only
// attachment of the size Gmail answers with, else unknown (the bytes then say what the file is).
export async function gmailAttachmentBytes(userId, { messageId, attachmentId } = {}, { token, maxBytes = DRIVE_READ.maxBytes } = {}) {
  const mid = String(messageId || ''), aid = String(attachmentId || '')
  if (!MSG_ID.test(mid) || !ATT_ID.test(aid)) throw badAtt()
  const tok = token || await googleAccessToken(userId)
  const m = await gapi(userId, `${GM()}/messages/${encodeURIComponent(mid)}?format=full`, { token: tok })
  const message = { messageId: mid, subject: header(m, 'subject') || '', from: header(m, 'from') || '', date: header(m, 'date') || '' }
  if (aid.startsWith('part:')) {
    const found = gmailAttachments(m.payload).find((a) => a.attachmentId === aid)
    if (!found) throw Object.assign(new Error(L('이 메일에서 그 첨부를 찾지 못했어요.', "That attachment is not in this mail.")), { code: 'gmail_no_attachment' })
    const buf = Buffer.from(found.part.body.data || '', 'base64url')
    return { message, meta: slimAtt({ ...found, size: found.size || buf.length }), buf: buf.length > maxBytes ? null : buf }
  }
  // every part of the mail Gmail keeps apart (a listed attachment, a picture in the body, a part with no name): the id asked for is one of
  // them — by its id when Gmail has not given it a new one since, else (independent review 12-03) by the size the download says
  const parts = fetchedParts(m.payload)
  const byId = parts.find((p) => p.attachmentId === aid) || null
  // too large whichever part it is (its own size, or every part's): refused before a byte is fetched
  const sizes = byId ? [byId.size] : parts.map((p) => p.size)
  if (sizes.length && sizes.every((n) => n > maxBytes)) {
    return { message, meta: byId ? slimAtt({ ...byId, attachmentId: aid }) : { attachmentId: aid, name: '', mimeType: '', size: Math.min(...sizes) }, buf: null }
  }
  // fetched up to what an attachment of maxBytes takes as base64 JSON — never the whole answer of a larger one
  const res = await gapi(userId, `${GM()}/messages/${encodeURIComponent(mid)}/attachments/${encodeURIComponent(aid)}`, { raw: true, token: tok, signal: AbortSignal.timeout(DRIVE_READ.timeoutMs) })
  if (!res.ok) throw googleError(`Google ${res.status}`, res.status, await res.text().catch(() => ''))
  const raw = await readCapped(res, Math.ceil(maxBytes / 3) * 4 + 4096)
  if (!raw) return { message, meta: byId ? slimAtt({ ...byId, attachmentId: aid }) : { attachmentId: aid, name: '', mimeType: '', size: 0 }, buf: null }
  const buf = attachmentData(raw)
  const size = buf.length
  // its name and type: the part with that id, else the one part of that size (its own headers — a picture in the body is not taken for a
  // listed file of the same size), else unknown (the bytes then say what the file is)
  const same = byId ? [byId] : parts.filter((p) => p.size === size)
  const meta = same.length === 1 ? slimAtt({ ...same[0], attachmentId: aid, size }) : { attachmentId: aid, name: '', mimeType: '', size }
  return { message, meta, buf: size > maxBytes ? null : buf }
}
// every part with an attachmentId, listed or not (a picture in the body, a part with no file name): {attachmentId, name, mimeType, size}
function fetchedParts(payload) {
  const out = []
  const walk = (p, depth = 0) => {
    if (!p || depth > 20) return
    if (p.body?.attachmentId) out.push({ attachmentId: p.body.attachmentId, name: String(p.filename || '').trim(), mimeType: p.mimeType || '', size: Number(p.body.size) || 0 })
    for (const c of p.parts || []) walk(c, depth + 1)
  }
  walk(payload)
  return out
}
// the bytes of messages.attachments.get's answer ({"size": n, "data": "<base64url>"}), taken from the bytes as they came — the base64 text
// is not parsed into a second copy of the whole answer
export function attachmentData(raw) {
  const key = raw.indexOf('"data"')
  if (key < 0) return Buffer.alloc(0)
  const open = raw.indexOf('"', raw.indexOf(':', key + 6) + 1)
  const close = open < 0 ? -1 : raw.indexOf('"', open + 1)
  if (open < 0 || close < 0) return Buffer.alloc(0)
  return Buffer.from(raw.toString('latin1', open + 1, close), 'base64url')
}
// gmail_attachment_read: the attachment's text, with the same extraction and limits as drive_read (too_big, no_text, truncated)
export async function gmailAttachmentRead(userId, args = {}, opts = {}) {
  const { message, meta, buf } = await gmailAttachmentBytes(userId, args, opts)
  const base = { ...message, ...meta }
  if (!buf) return { ...base, text: '', too_big: true, note: L(`첨부가 너무 커서 읽지 않았어요(${meta.size ? mb(meta.size) : `${mb(DRIVE_READ.maxBytes)} 넘음`}, 최대 ${mb(DRIVE_READ.maxBytes)}).`,
    `The attachment is too large to read (${meta.size ? mb(meta.size) : `over ${mb(DRIVE_READ.maxBytes)}`}; the limit is ${mb(DRIVE_READ.maxBytes)}).`) }
  const ext = fileKind(meta.name, meta.mimeType, buf)
  if (!ext) return { ...base, text: '', no_text: true, note: unreadable(meta.mimeType || meta.name) }
  const { extract } = await import('./folders/indexer.js')
  return textAnswer(base, await extract(`file.${ext}`, buf), ext)
}

// Draft only — sending stays a human action in Gmail.
export async function gmailDraft(userId, { to, subject, body }) {
  const mime = [`To: ${to}`, `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '', body].join('\r\n')
  const r = await gapi(userId, `${GM()}/drafts`, { method: 'POST', body: { message: { raw: Buffer.from(mime).toString('base64url') } } })
  return { draftId: r.id, link: 'https://mail.google.com/mail/#drafts' }
}

// ---------- Drive ----------
// Search looks in My Drive, the files shared with the person and the shared drives they are a member of
// (corpora=allDrives), by name and by contents. Before 2026-11-28 it sent the whole request as one
// `fullText contains '…'` phrase to My Drive only (recording 11-28 20:49): a course's proposal deck whose name held
// three of the four words asked for never matched, shared-drive files never came back, and a found .pptx read as
// '(binary file)'.
// (config.google.driveUrl · driveUploadUrl: Google's own unless a test points them at a fake Drive)
const DR = () => config.google.driveUrl
const UP = () => config.google.driveUploadUrl
const FOLDER = 'application/vnd.google-apps.folder'
const SHORTCUT = 'application/vnd.google-apps.shortcut'
export const DRIVE_SEARCH = { maxWords: 8, maxResults: 30, fetch: 100 }
const FILE_FIELDS = 'id,name,mimeType,modifiedTime,webViewLink,size,owners(displayName),driveId,parents,shortcutDetails(targetId,targetMimeType)'

// a value inside a Drive query's single quotes: backslash and quote escaped
export const driveQuoted = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
// the agent's words as given, split on white space — nothing is read into them. Format only: double quotes go (inside
// a Drive value they would make a phrase), and a token with no letter or digit (a lone dash, "·") is not a word.
export const driveWords = (query) => [...new Set(String(query ?? '').replace(/["\u201C\u201D]/g, ' ').trim().split(/\s+/)
  .filter((w) => /[\p{L}\p{N}]/u.test(w)))].slice(0, DRIVE_SEARCH.maxWords)
// 'all': every word is in the name or the contents; 'any': at least one of them is
export function driveQuery(words, mode = 'all') {
  const terms = words.map((w) => `(name contains ${driveQuoted(w)} or fullText contains ${driveQuoted(w)})`)
  const body = mode === 'all' || terms.length === 1 ? terms.join(' and ') : `(${terms.join(' or ')})`
  return `${body} and trashed = false`
}
// files.list over every drive the person can see (shared drives need all three parameters)
export function driveListUrl(q, pageSize) {
  const p = new URLSearchParams({ q, pageSize: String(pageSize), corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', fields: `incompleteSearch,files(${FILE_FIELDS})` })
  return `${DR()}/files?${p}`
}
// How many of the words the name holds, counted the way Drive matches a name: `name contains` matches from the start
// of a word of the name (words split at anything that is not a letter or digit), so 「교육」 is in 「교육과정」 but
// 「과정」 is not, and 「자료를」 is not in 「자료」. (fullText matches whole words of the contents; that is not counted here.)
const nameTokens = (name) => String(name || '').toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
export const nameHits = (name, words) => {
  const toks = nameTokens(name)
  return words.filter((w) => { const x = w.toLocaleLowerCase(); return toks.some((t) => t.startsWith(x)) }).length
}

// at most `limit` calls at a time
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]) } }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

// the shared drive's name and the parent folder's name, one call per distinct id, five at a time; a failed lookup
// leaves it out. A file at the top of a shared drive has the drive itself as its parent: no folder lookup for it.
export const DRIVE_NAME_LOOKUPS = 5
async function placeNames(userId, files, token) {
  const one = (url) => gapi(userId, url, { token }).then((r) => r?.name || null, () => null)
  const drives = [...new Set(files.map((f) => f.driveId).filter(Boolean))]
  const parents = [...new Set(files.filter((f) => f.parents?.[0] && f.parents[0] !== f.driveId).map((f) => f.parents[0]))]
  const jobs = [...drives.map((id) => ['d', id, `${DR()}/drives/${encodeURIComponent(id)}?fields=name`]),
    ...parents.map((id) => ['f', id, `${DR()}/files/${encodeURIComponent(id)}?fields=name&supportsAllDrives=true`])]
  const names = await mapLimit(jobs, DRIVE_NAME_LOOKUPS, ([, , url]) => one(url))
  const drive = new Map(), folder = new Map()
  jobs.forEach(([kind, id], i) => (kind === 'd' ? drive : folder).set(id, names[i]))
  return { drive, folder }
}

// deps.token: see gapi
// Every word (all_words) and any of the words (any_word) are asked at the same time: a file whose contents hold all of
// them must not hide one that has most of them in its name (11-28: the deck had three of the four words in its name).
// The two lists are merged by id and ordered by words in the name, then files with every word, then Drive's order.
export async function driveSearch(userId, { query, max = 10 } = {}, { token } = {}) {
  const words = driveWords(query)
  if (!words.length) throw new Error(L('찾을 낱말을 주세요.', 'Give the words to search for.'))
  const n = Math.max(1, Math.min(DRIVE_SEARCH.maxResults, Math.trunc(Number(max)) || 10))
  const tok = token || await googleAccessToken(userId)
  // (both lists the same length, so a file deep in the every-word list keeps all_words; a failed any-word list does not sink a search
  // the every-word list answered — 2nd review #133)
  const [all, any] = await Promise.all([
    gapi(userId, driveListUrl(driveQuery(words, 'all'), DRIVE_SEARCH.fetch), { token: tok }),
    words.length > 1 ? gapi(userId, driveListUrl(driveQuery(words, 'any'), DRIVE_SEARCH.fetch), { token: tok }).catch(() => null) : null,
  ])
  const seen = new Map()
  for (const f of all.files || []) seen.set(f.id, { f, every: true })
  for (const f of any?.files || []) if (!seen.has(f.id)) seen.set(f.id, { f, every: false })
  // (a file from the second list whose name alone holds every word has them all: the first list's page just ended before it)
  const ranked = [...seen.values()].map((x, i) => { const hits = nameHits(x.f.name, words); return { ...x, every: x.every || hits === words.length, i, hits } })
    .sort((a, b) => b.hits - a.hits || Number(b.every) - Number(a.every) || a.i - b.i)
  // a few every-word files always make the cut: files with one common word in the name must not push them all out (2nd review #133)
  const keepEvery = Math.min(ranked.filter((x) => x.every).length, Math.max(3, Math.ceil(n / 3)))
  const found = ranked.slice(0, n)
  for (const x of ranked.slice(n).filter((y) => y.every)) {
    if (found.filter((y) => y.every).length >= keepEvery) break
    const out = found.map((y, k) => [y, k]).reverse().find(([y]) => !y.every)
    if (!out) break
    found.splice(out[1], 1)
    found.push(x)
  }
  found.sort((a, b) => b.hits - a.hits || Number(b.every) - Number(a.every) || a.i - b.i)
  const everyCount = found.filter((x) => x.every).length
  // (「no file has every word」 only when the every-word list itself came back empty)
  const match = !found.length ? 'none' : everyCount === found.length ? 'all_words' : (all.files || []).length || everyCount ? 'mixed' : 'any_word'
  const { drive, folder } = await placeNames(userId, found.map((x) => x.f), tok)
  const note = {
    all_words: L('낱말이 모두 이름이나 내용에 있는 파일이에요(내 드라이브 · 공유받은 파일 · 공유 드라이브). 이름에 낱말이 많은 파일이 먼저예요.',
      'Files with every word in the name or the contents (My Drive, shared with me, shared drives). Files with more of the words in the name come first.'),
    mixed: L('낱말이 모두 든 파일(all_words: true)과 일부만 든 파일(all_words: false)이 섞여 있어요. 이름에 낱말이 많은 파일이 먼저예요.',
      'Files with every word (all_words: true) and files with only some of them (all_words: false). Files with more of the words in the name come first.'),
    any_word: L('낱말이 모두 들어 있는 파일은 없어서, 낱말이 하나라도 있는 파일을 보여 줘요. 이름에 낱말이 많은 파일이 먼저예요.',
      'No file has every word, so these have at least one of them. Files with more of the words in the name come first.'),
    none: L('내 드라이브 · 공유받은 파일 · 공유 드라이브의 이름과 내용에서 찾지 못했어요. 조사를 뺀 짧은 낱말, 붙은 말은 나눈 낱말(교육과정 → 교육 과정)로 다시 찾아보세요.',
      'Nothing in the names or contents of My Drive, files shared with me or shared drives. Try again with short base words, and with compound words split apart.'),
  }[match]
  // (how to read them: drive_read — not a browser task, which has no Google login)
  const read = match === 'none' ? '' : ` ${L('찾은 파일의 글은 drive_read(fileId)로 읽어요(Google 문서 · Word · Excel · PowerPoint — 옛 .doc · .xls · .ppt 도 — PDF · 한글 .hwpx).', "Read a found file's text with drive_read (fileId): Google Docs, Word, Excel and PowerPoint (also the old .doc, .xls, .ppt), PDF, Hangul .hwpx.")} ${NO_BROWSER()}`
  return {
    match, words, note: `${note}${read}`,
    ...(all.incompleteSearch || any?.incompleteSearch ? { incomplete: true } : {}),
    files: found.map(({ f, hits, every }) => ({
      id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, webViewLink: f.webViewLink,
      ...(f.size ? { size: Number(f.size) } : {}),
      ...(f.driveId ? { drive: drive.get(f.driveId) || f.driveId } : { owner: f.owners?.[0]?.displayName }),
      ...(folder.get(f.parents?.[0]) ? { folder: folder.get(f.parents[0]) } : {}),
      ...(f.shortcutDetails?.targetId ? { target: f.shortcutDetails.targetId } : {}),
      words_in_name: hits, all_words: every,
    })),
  }
}

// Google's own files are exported as text; Office · PDF · Hangul files are downloaded (up to maxBytes) and their
// text is taken out the way the shared folders' index does (lib/folders/indexer.js extract)
export const DRIVE_READ = { maxBytes: 50 * 1024 * 1024, maxChars: 20000, timeoutMs: 60_000 }
const EXPORT = { 'application/vnd.google-apps.document': 'text/plain', 'application/vnd.google-apps.spreadsheet': 'text/csv', 'application/vnd.google-apps.presentation': 'text/plain' }
const MIME_EXT = {
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/msword': 'doc', 'application/vnd.ms-word': 'doc', 'application/vnd.ms-excel': 'xls', 'application/vnd.ms-powerpoint': 'ppt',
  'application/pdf': 'pdf', 'application/haansofthwpx': 'hwpx', 'application/vnd.hancom.hwpx': 'hwpx', 'application/hwp+zip': 'hwpx',
  'text/markdown': 'md', 'text/csv': 'csv', 'text/plain': 'txt',
}
const READABLE = new Set(['pptx', 'docx', 'xlsx', 'doc', 'xls', 'ppt', 'pdf', 'hwpx', 'md', 'markdown', 'txt', 'csv'])
const mb = (b) => `${Math.round(b / 1024 / 1024)}MB`
const extOfName = (name) => { const m = /\.([a-z0-9]{1,8})$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : '' }
// The kind to read a file as: its name, else its type, else (bytes in hand) what the bytes are — an old Office file (OLE), a PDF.
// (lib/folders/indexer.js extract looks at the bytes again: an old Office file is read as what its streams are, whatever it is called)
export function fileKind(name, mimeType, buf = null) {
  const byName = extOfName(name)
  if (READABLE.has(byName)) return byName
  const t = String(mimeType || '').split(';')[0].trim().toLowerCase()
  if (MIME_EXT[t]) return MIME_EXT[t]
  if (/^text\/|json$/.test(t)) return 'txt'
  if (buf && isOle(buf)) return 'doc'
  if (buf && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf'
  return null
}
const unreadable = (what) => L(`이 형식(${what})의 파일에서는 글을 읽을 수 없어요. 읽을 수 있는 것: Google 문서 · 시트 · 슬라이드, PowerPoint · Word · Excel(.pptx · .docx · .xlsx, 옛 .ppt · .doc · .xls), PDF, 한글(.hwpx), 글 파일.`,
  `Text can't be read from this kind of file (${what}). Readable: Google Docs, Sheets and Slides, PowerPoint, Word and Excel (.pptx, .docx, .xlsx, and the old .ppt, .doc, .xls), PDF, Hangul (.hwpx) and text files.`)
// A file's text as the agent gets it (drive_read, gmail_attachment_read): at most DRIVE_READ.maxChars, saying when it was cut, when there is
// none and why (a scanned PDF, image-only slides, a file locked with a password)
// failed: why an old Office file gave no text (lib/legacyOffice.js extractLegacy) — said as it is, never as "no text in it"
const UNREADABLE = {
  too_big: () => L(`옛 형식(97–2003) 파일은 ${Math.round(OLE_MAX.bytes / 1024 / 1024)}MB 까지만 글을 꺼내요. 이 파일은 그보다 커서 읽지 않았어요.`,
    `Text is taken out of old-format (97-2003) files up to ${Math.round(OLE_MAX.bytes / 1024 / 1024)} MB. This file is larger, so it was not read.`),
  corrupt: () => L('파일의 구조가 망가져 있어 글을 꺼내지 못했어요. 보낸 사람에게 다시 저장한 파일(가능하면 .docx · .xlsx · .pptx)을 받아 주세요.',
    'The file\'s structure is damaged, so its text could not be taken out. Ask the sender for a newly saved copy (.docx, .xlsx or .pptx if possible).'),
  parse: () => L('이 파일에서 글을 꺼내다가 실패했어요. 파일이 망가졌거나 이 형식의 드문 변형일 수 있어요.', 'Taking the text out of this file failed. It may be damaged, or a rare variant of the format.'),
  timeout: () => L('정해진 시간 안에 글을 꺼내지 못했어요.', 'The text could not be taken out in the time allowed.'),
  unsupported: () => L('Word · Excel · PowerPoint 형식이 아닌 파일이라 글을 꺼내지 못했어요(한글 .hwp 등).', 'This is not a Word, Excel or PowerPoint file (it may be a Hangul .hwp or similar), so no text was taken out.'),
  busy: () => L('지금 다른 옛 형식 파일을 읽는 중이라 이 파일은 읽지 못했어요. 잠시 뒤 다시 읽어 보세요.', 'Other old-format files are being read right now, so this one was not. Try reading it again in a moment.'),
}
export function textAnswer(base, { text, pages, encrypted, failed } = {}, ext = '') {
  const t = String(text || '')
  const withPages = ['pptx', 'ppt', 'pdf'].includes(ext) && pages ? { pages } : {}
  if (!t.trim()) return { ...base, ...withPages, text: '', no_text: true, ...(encrypted ? { encrypted: true } : {}), ...(failed ? { unreadable: failed } : {}), note: encrypted
    ? L('암호가 걸린 파일이라 글을 읽지 못했어요. 암호를 아는 사람이 암호를 푼 파일을 보내 주어야 해요.', 'The file is locked with a password, so its text could not be read. Someone who knows the password has to send an unlocked copy.')
    : failed ? (UNREADABLE[failed] || UNREADABLE.parse)()
    : ext === 'pdf'
      ? L('이 PDF 에서는 글을 찾지 못했어요. 스캔한 PDF 이거나, 이 설치에 PDF 글 꺼내기 도구(poppler 의 pdftotext)가 없을 수 있어요.',
        'No text was found in this PDF. It may be a scanned PDF, or this install may not have the PDF text tool (poppler\'s pdftotext).')
      : L('이 파일에서는 글을 찾지 못했어요(그림으로만 된 슬라이드일 수 있어요).', 'No text was found in this file (it may be image-only slides).') }
  const cut = t.length > DRIVE_READ.maxChars
  return { ...base, ...withPages, text: t.slice(0, DRIVE_READ.maxChars),
    ...(cut ? { truncated: true, chars: t.length, note: L(`앞의 ${DRIVE_READ.maxChars}자만 실었어요(전체 ${t.length}자).`, `Only the first ${DRIVE_READ.maxChars} characters are here (of ${t.length}).`) } : {}) }
}

async function driveFail(res) {
  return googleError(`Drive ${res.status}`, res.status, await res.text().catch(() => ''))
}
// the body up to cap bytes; null when it is bigger (the rest is not read)
async function readCapped(res, cap) {
  if (Number(res.headers.get('content-length') || 0) > cap) { await res.body?.cancel().catch(() => {}); return null }
  const parts = []
  let n = 0
  for await (const c of res.body || []) {
    n += c.byteLength
    if (n > cap) return null
    parts.push(Buffer.from(c.buffer, c.byteOffset, c.byteLength))
  }
  return Buffer.concat(parts, n)
}

export async function driveRead(userId, { fileId } = {}, { token } = {}) {
  const tok = token || await googleAccessToken(userId)
  const metaOf = (id) => gapi(userId, `${DR()}/files/${encodeURIComponent(id)}?fields=${encodeURIComponent(FILE_FIELDS)}&supportsAllDrives=true`, { token: tok })
  let meta = await metaOf(fileId)
  if (meta.mimeType === SHORTCUT && meta.shortcutDetails?.targetId) meta = await metaOf(meta.shortcutDetails.targetId)
  const base = { id: meta.id, name: meta.name, mimeType: meta.mimeType, modifiedTime: meta.modifiedTime, webViewLink: meta.webViewLink }
  const size = Number(meta.size || 0)
  const tooBig = () => ({ ...base, ...(size ? { size } : {}), text: '', too_big: true,
    note: L(`파일이 너무 커서 읽지 않았어요(${size ? mb(size) : `${mb(DRIVE_READ.maxBytes)} 넘음`}, 최대 ${mb(DRIVE_READ.maxBytes)}). Drive 에서 직접 열어 보세요: ${meta.webViewLink || ''}`,
      `The file is too large to read (${size ? mb(size) : `over ${mb(DRIVE_READ.maxBytes)}`}; the limit is ${mb(DRIVE_READ.maxBytes)}). Open it in Drive: ${meta.webViewLink || ''}`) })

  if (meta.mimeType === FOLDER) return { ...base, text: '', note: L('폴더예요 — 안의 파일은 drive_search 로 찾아 읽으세요.', 'This is a folder: find the files in it with drive_search.') }
  // a download that has not finished in timeoutMs is cut off (the stream errors with a TimeoutError)
  const signal = AbortSignal.timeout(DRIVE_READ.timeoutMs)
  const slow = (e) => {
    if (e?.name !== 'TimeoutError' && e?.name !== 'AbortError') throw e
    throw new Error(L(`Drive 에서 파일을 ${Math.round(DRIVE_READ.timeoutMs / 1000)}초 안에 받지 못했어요. 잠시 뒤 다시 읽어 보세요: ${meta.webViewLink || ''}`,
      `Drive did not send the file within ${Math.round(DRIVE_READ.timeoutMs / 1000)} seconds. Try reading it again later: ${meta.webViewLink || ''}`))
  }
  const exportAs = EXPORT[meta.mimeType]
  if (exportAs) {
    const text = await (async () => {
      const res = await gapi(userId, `${DR()}/files/${encodeURIComponent(meta.id)}/export?mimeType=${encodeURIComponent(exportAs)}`, { raw: true, token: tok, signal })
      if (!res.ok) throw await driveFail(res)
      return res.text()
    })().catch(slow)
    return textAnswer(base, { text })
  }
  const { extract } = await import('./folders/indexer.js')
  const ext = fileKind(meta.name, meta.mimeType)
  if (!ext) return { ...base, text: '', no_text: true, note: unreadable(meta.mimeType) }
  if (size > DRIVE_READ.maxBytes) return tooBig()
  const buf = await (async () => {
    const res = await gapi(userId, `${DR()}/files/${encodeURIComponent(meta.id)}?alt=media&supportsAllDrives=true`, { raw: true, token: tok, signal })
    if (!res.ok) throw await driveFail(res)
    return readCapped(res, DRIVE_READ.maxBytes)
  })().catch(slow)
  if (!buf) return tooBig()
  return textAnswer(base, await extract(`file.${ext}`, buf), ext)
}

// ---------- Drive: listing a folder, uploading, new folders (2026-11-30) ----------
// The person's own Drive with their own connection (「사용자 자신의 구글 계정 연동된 구글 드라이브도 동작해야함」): a company's Drive tool that
// writes with a service account has no storage of its own, so a file the agent made had nowhere to go. Listing reads with drive.readonly;
// uploads and new folders use drive.file (lib/mail.js GOOGLE_SCOPES) — Lite makes files and folders and never changes the ones it did not make.
const idOk = (id) => /^[A-Za-z0-9_-]{1,200}$/.test(String(id || ''))
const badId = () => Object.assign(new Error(L('폴더 id 가 올바르지 않아요. drive_search · drive_list 가 돌려준 id 를 그대로 주세요.', 'That is not a folder id. Give the id drive_search or drive_list returned, as it is.')), { code: 'drive_bad_id' })
const slimFile = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, ...(f.modifiedTime ? { modifiedTime: f.modifiedTime } : {}), ...(f.webViewLink ? { webViewLink: f.webViewLink } : {}),
  ...(f.size ? { size: Number(f.size) } : {}), ...(f.mimeType === FOLDER ? { folder: true } : {}) })

// What is in one folder (folderId; none: the top of My Drive), folders first then by name. → { folder, files, more? }
export const DRIVE_LIST = { maxResults: 100 }
export async function driveList(userId, { folderId, max = 50 } = {}, { token } = {}) {
  const parent = folderId ? String(folderId) : 'root'
  if (!idOk(parent)) throw badId()
  const n = Math.max(1, Math.min(DRIVE_LIST.maxResults, Math.trunc(Number(max)) || 50))
  const p = new URLSearchParams({ q: `${driveQuoted(parent)} in parents and trashed = false`, pageSize: String(n), orderBy: 'folder,name', corpora: 'allDrives',
    includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', fields: `nextPageToken,files(${FILE_FIELDS})` })
  const r = await gapi(userId, `${DR()}/files?${p}`, { token })
  return { folder: parent === 'root' ? L('내 드라이브', 'My Drive') : parent, files: (r.files || []).map(slimFile),
    ...(r.nextPageToken ? { more: true, note: L(`앞의 ${n}개만 보여요. 찾는 파일이 없으면 drive_search 로 이름을 찾으세요.`, `Only the first ${n} are here. If the file is not among them, find it by name with drive_search.`) } : {}) }
}

// a name as Drive keeps it: one line, no control characters, at most 200 characters
const driveName = (name) => String(name ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200)
const noName = () => Object.assign(new Error(L('이름을 주세요.', 'Give a name.')), { code: 'drive_no_name' })
const created = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, webViewLink: f.webViewLink || (f.id ? `https://drive.google.com/open?id=${f.id}` : ''), ...(f.size ? { size: Number(f.size) } : {}),
  ...(f.md5Checksum ? { md5: f.md5Checksum } : {}), ...(f.modifiedTime ? { modifiedTime: f.modifiedTime } : {}) })
const CREATED_FIELDS = 'id,name,mimeType,webViewLink,size,parents'

// A new folder in the person's Drive (parentId; none: the top of My Drive). → { id, name, mimeType, webViewLink }
export async function driveCreateFolder(userId, { name, parentId } = {}, { token } = {}) {
  const n = driveName(name)
  if (!n) throw noName()
  if (parentId && !idOk(parentId)) throw badId()
  // (a write: the 「Drive 에 올리기 허용」 token unless the caller has one — lib/mail.js driveFileToken)
  const f = await gapi(userId, `${DR()}/files?supportsAllDrives=true&fields=${encodeURIComponent(CREATED_FIELDS)}`,
    { method: 'POST', token: token || await driveFileToken(userId), body: { name: n, mimeType: FOLDER, ...(parentId ? { parents: [String(parentId)] } : {}) } })
  return created(f)
}

// One file into the person's Drive. bytes: a Buffer; parentId: a folder's id (none: the top of My Drive).
// Up to multipartBytes it goes in one request (metadata + bytes); a bigger file opens an upload session and sends the bytes to the
// address Google answers with — only when that address is Drive's upload address (the token goes nowhere else).
// → { id, name, mimeType, webViewLink, size }
export const DRIVE_UPLOAD = { maxBytes: 50 * 1024 * 1024, multipartBytes: 5 * 1024 * 1024, timeoutMs: 180_000 }
export const tooBigForDrive = (size) => Object.assign(new Error(L(`파일이 너무 커서 올리지 않았어요(${mb(size)}, 최대 ${mb(DRIVE_UPLOAD.maxBytes)}).`,
  `The file is too large to upload (${mb(size)}; the limit is ${mb(DRIVE_UPLOAD.maxBytes)}).`)), { code: 'drive_too_big' })
// fileId: the content of a file Lite made before is replaced instead (PATCH — the same Drive file, its link and Drive's own versions go on;
// name optional then). fields: what Google answers with (lib/driveSync.js asks for md5Checksum · modifiedTime too).
export async function driveUpload(userId, { name, bytes, mimeType, parentId, fileId = null } = {}, { token, fields = CREATED_FIELDS } = {}) {
  const n = driveName(name)
  if (!n && !fileId) throw noName()
  if (fileId && !idOk(fileId)) throw badId()
  if (parentId && !idOk(parentId)) throw badId()
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes ?? '')
  if (buf.length > DRIVE_UPLOAD.maxBytes) throw tooBigForDrive(buf.length)
  // (a media type as a header value: anything else is sent as plain bytes)
  const type = /^[\w.+-]+\/[\w.+-]+(?:;[ \t]*charset=[\w-]+)?$/.test(String(mimeType || '')) ? String(mimeType) : 'application/octet-stream'
  const meta = fileId ? (n ? { name: n } : {}) : { name: n, ...(parentId ? { parents: [String(parentId)] } : {}) }
  const where = fileId ? `/files/${encodeURIComponent(fileId)}` : '/files'
  const verb = fileId ? 'PATCH' : 'POST'
  const tok = token || await driveFileToken(userId)
  const signal = AbortSignal.timeout(DRIVE_UPLOAD.timeoutMs)
  const tail = `supportsAllDrives=true&fields=${encodeURIComponent(fields)}`
  const slow = (e) => {
    if (e?.name !== 'TimeoutError' && e?.name !== 'AbortError') throw e
    throw Object.assign(new Error(L(`Drive 에 ${Math.round(DRIVE_UPLOAD.timeoutMs / 1000)}초 안에 올리지 못했어요. 잠시 뒤 다시 올려 보세요.`,
      `The upload to Drive did not finish within ${Math.round(DRIVE_UPLOAD.timeoutMs / 1000)} seconds. Try again later.`)), { code: 'drive_slow' })
  }
  const done = async (res) => {
    if (!res.ok) throw await driveFail(res)
    return created(await res.json())
  }
  if (buf.length <= DRIVE_UPLOAD.multipartBytes) {
    const boundary = `pgl-${crypto.randomUUID()}`
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n`),
      buf, Buffer.from(`\r\n--${boundary}--\r\n`)])
    return fetch(`${UP()}${where}?uploadType=multipart&${tail}`, { method: verb, body, signal,
      headers: { Authorization: `Bearer ${tok}`, 'Content-Type': `multipart/related; boundary=${boundary}` } }).then(done).catch(slow)
  }
  return (async () => {
    const open = await fetch(`${UP()}${where}?uploadType=resumable&${tail}`, { method: verb, body: JSON.stringify(meta), signal,
      headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(buf.length) } })
    if (!open.ok) throw await driveFail(open)
    const session = open.headers.get('location') || ''
    await open.body?.cancel().catch(() => {})
    if (!sameUploadPlace(session)) throw Object.assign(new Error(L('Drive 가 올릴 곳을 알려 주지 않았어요. 잠시 뒤 다시 올려 보세요.', 'Drive did not say where to send the file. Try again later.')), { code: 'drive_no_session' })
    return done(await fetch(session, { method: 'PUT', body: buf, signal, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': type } }))
  })().catch(slow)
}
// the upload session's address is under Drive's upload address (config.google.driveUploadUrl): same origin, under its path
export function sameUploadPlace(session, base = UP()) {
  try {
    const s = new URL(session), b = new URL(base)
    return s.origin === b.origin && !s.username && !s.password && s.pathname.startsWith(b.pathname.replace(/\/$/, ''))
  } catch { return false }
}

// ---------- Drive: a project's artifacts kept in step (lib/driveSync.js — change artifacts-drive-sync, 2026-12-10) ----------
// Writes (folders, uploads, content replaced, the trash) only ever touch what Lite made (drive.file); reads (a folder's whole listing, a file's
// bytes) also use drive.readonly, already among the person's scopes. Every call ends within GAPI_MS (the uploads within DRIVE_UPLOAD.timeoutMs).
export const SYNC_FIELDS = 'id,name,mimeType,md5Checksum,size,modifiedTime,trashed,parents'
export const FOLDER_TYPE = FOLDER
const slimSync = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, md5: f.md5Checksum || null, size: f.size != null ? Number(f.size) : null,
  modifiedTime: f.modifiedTime || null, trashed: !!f.trashed, parents: f.parents || [], folder: f.mimeType === FOLDER })
// one file's metadata — null when Drive has no such file for this connection (404)
export async function driveMeta(userId, { fileId } = {}, { token } = {}) {
  if (!idOk(fileId)) throw badId()
  try {
    return slimSync(await gapi(userId, `${DR()}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=${encodeURIComponent(SYNC_FIELDS)}`, { token }))
  } catch (e) { if (e.googleStatus === 404) return null; throw e }
}
// everything directly in one folder, trashed ones too (so a file a person put in the trash is told from one that is gone), page by page
export async function driveChildren(userId, { folderId, max = 5000 } = {}, { token } = {}) {
  if (!idOk(folderId)) throw badId()
  const out = []
  let page = ''
  do {
    const p = new URLSearchParams({ q: `${driveQuoted(folderId)} in parents`, pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
      fields: `nextPageToken,files(${SYNC_FIELDS})`, ...(page ? { pageToken: page } : {}) })
    const r = await gapi(userId, `${DR()}/files?${p}`, { token })
    out.push(...(r.files || []).map(slimSync))
    page = r.nextPageToken || ''
  } while (page && out.length < max)
  return out
}
// a file Lite made, into Drive's trash (never deleted for good: Drive keeps it 30 days)
export async function driveTrash(userId, { fileId } = {}, { token } = {}) {
  if (!idOk(fileId)) throw badId()
  return slimSync(await gapi(userId, `${DR()}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=${encodeURIComponent(SYNC_FIELDS)}`,
    { method: 'PATCH', token: token || await driveFileToken(userId), body: { trashed: true } }))
}
// A Google document, sheet or presentation is exported to the Office format a viewer opens (the same table as lib/driveOutputs.js)
export const DRIVE_EXPORT = {
  'application/vnd.google-apps.document': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
  'application/vnd.google-apps.spreadsheet': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx'],
  'application/vnd.google-apps.presentation': ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx'],
}
// One file's bytes (meta: what driveMeta / driveChildren gave): its content, or a Google format exported. → Buffer, or null when it is
// bigger than max; a Google format with no export (a form, a site) throws code 'drive_no_export'.
export async function driveBytes(userId, meta, { token, max = DRIVE_UPLOAD.maxBytes, signal = AbortSignal.timeout(DRIVE_UPLOAD.timeoutMs) } = {}) {
  if (!idOk(meta?.id)) throw badId()
  const google = String(meta.mimeType || '').startsWith('application/vnd.google-apps.')
  const exp = DRIVE_EXPORT[meta.mimeType]
  if (google && !exp) throw Object.assign(new Error(L('이 구글 형식은 파일로 바꿀 수 없어요.', 'This Google format cannot be saved as a file.')), { code: 'drive_no_export' })
  if (!google && meta.size != null && meta.size > max) return null
  const url = exp ? `${DR()}/files/${encodeURIComponent(meta.id)}/export?mimeType=${encodeURIComponent(exp[0])}`
    : `${DR()}/files/${encodeURIComponent(meta.id)}?alt=media&supportsAllDrives=true`
  const res = await gapi(userId, url, { raw: true, token, signal })
  if (!res.ok) throw await driveFail(res)
  return readCapped(res, max)
}
// the connected account's address and, for a Google Workspace account, its company domain (hd — none for a personal Gmail)
export async function googleUserInfo(userId, { token } = {}) {
  const at = token || await googleAccessToken(userId)
  const r = await fetch(config.google.userinfoUrl, { headers: { Authorization: `Bearer ${at}` }, signal: AbortSignal.timeout(GAPI_MS) })
  if (!r.ok) throw googleError(`Google ${r.status}`, r.status, await r.text().catch(() => ''))
  const me = await r.json().catch(() => ({}))
  return { email: String(me.email || ''), hd: me.hd ? String(me.hd) : null }
}

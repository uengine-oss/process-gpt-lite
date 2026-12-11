// Google Sheets for a Home panel bound to a sheet (spec sheet-panels), with the person's own Google connection.
//   - which sheet: a docs.google.com/spreadsheets link in the request (its gid picks the tab)
//   - reading needs a Drive or Sheets read scope (drive.readonly is granted at connect today); appending a row needs
//     https://www.googleapis.com/auth/spreadsheets — asked for only when the person allows sheet writing (re-consent)
//   - every refusal is a SheetError with a code and words that say what is missing and how to fix it; nothing here
//     throws a 401 (the app's own 401 signs the person out)
//   - bounded: rows, columns and cell length are capped (SHEET_LIMITS); values are written RAW (a "=…" text stays text)
import { config } from '../../config.js'
import { getSecret, putItem } from '../vault.js'
import { googleAccessToken, driveUploadSite, heldExtras, uploadVia, scopesOf, DRIVE_FILE_SCOPE } from '../mail.js'
import { clientFor } from '../googleClient.js'
import { otherAccount, otherAccountText, sameAccount } from '../googleAccount.js'
import { L } from '../lang.js'

const num = (k, d) => { const n = Number(process.env[k]); return Number.isFinite(n) && n > 0 ? n : d }
export const SHEET_LIMITS = {
  get maxRows() { return num('PRO_SHEET_PANEL_MAX_ROWS', 2000) }, // body rows read per request
  get maxBytes() { return num('PRO_SHEET_PANEL_MAX_BYTES', 8 * 1024 * 1024) }, // one answer from Google, read at most
  maxCols: 40, cellChars: 1000, headerChars: 120, noteChars: 300,
  recent: 50, // rows handed to a panel at most (newest first)
  gridRows: 40, // rows read with their formulas · checkboxes · notes when a panel is designed
}

export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets'
const READ_SCOPES = [SHEETS_SCOPE, 'https://www.googleapis.com/auth/spreadsheets.readonly', 'https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/drive.readonly']
const WRITE_SCOPES = [SHEETS_SCOPE, 'https://www.googleapis.com/auth/drive']
// the agent's Drive tools (mcp/connectors/google.js): reading the person's whole Drive, and making files and folders in it (drive.file:
// only what Lite makes — lib/mail.js GOOGLE_SCOPES; the full drive scope a company may have granted does it too)
export const DRIVE_FULL_SCOPE = 'https://www.googleapis.com/auth/drive'
const DRIVE_READ_SCOPES = [DRIVE_FULL_SCOPE, 'https://www.googleapis.com/auth/drive.readonly']
// (uploads go only with drive.file — the scope Lite asks for: Google itself then keeps Lite to the files and folders it made. A connection
// that holds the full drive scope without it is asked to allow drive.file like any other. It is a connection of its own — 「Drive 에 올리기
// 허용」, kept apart in the vault (lib/mail.js driveUploadSite): Google refuses drive.file with the main connection's youtube.readonly)
const DRIVE_UPLOAD_SCOPES = [DRIVE_FILE_SCOPE]

// ---------- links ----------
const ID = /^[A-Za-z0-9_-]{20,128}$/
// The first Google Sheets link in a text → { spreadsheetId, gid, url } (gid null when the link names no tab), else null.
export function parseSheetUrl(text) {
  const m = /https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,128})(?![A-Za-z0-9_-])[^\s<>"'`)\]]*/.exec(String(text || ''))
  if (!m) return null
  const g = /[?#&]gid=(\d{1,12})(?!\d)/.exec(m[0])
  return { spreadsheetId: m[1], gid: g ? Number(g[1]) : null, url: m[0] }
}
// The sheet's own address on Google, built from the binding only (never from a page's or a model's text)
export function sheetUrl({ spreadsheetId, gid } = {}) {
  if (!ID.test(String(spreadsheetId || ''))) return null
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit${Number.isInteger(gid) && gid >= 0 ? `#gid=${gid}` : ''}`
}

export const colLetter = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s }
export const colIndex = (a) => (/^[A-Z]{1,3}$/.test(String(a || '')) ? [...String(a)].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : -1)
const quoteTab = (t) => `'${String(t).replace(/'/g, "''")}'`
const clip = (s, n) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
// a header cell as a binding keeps it (the same from every read, so a header can be compared)
export const headerOf = (v) => clip(String(v ?? '').trim(), SHEET_LIMITS.headerChars)

// ---------- refusals ----------
export class SheetError extends Error {
  constructor(status, code, message, extra = {}) { super(message); Object.assign(this, { status, code, ...extra }) }
}
const WORDS = {
  google_off: [409, () => L('이 회사에는 아직 Google 연결이 설정되지 않았어요. 관리자가 설정 › 시스템 설정 › 회사 Google 연결에 OAuth 클라이언트를 넣어야 해요.',
    "Google connections aren't set up for this company yet. An administrator has to add the OAuth client in Settings › System › Company Google connection.")],
  // (signing in to Lite with Google gives Lite no access to your files: the panel reads with the Google connection — one tap,
  // 「Google 연결(로그인한 계정으로)」, which offers the signed-in account on Google's screen: lib/googleAccount.js)
  google_not_connected: [409, () => L('구글 연결이 필요해요. 패널은 내 Google 계정으로 이 시트를 읽는데, Lite 에 Google 로 로그인한 것만으로는 시트를 읽을 수 없어요(로그인은 누구인지만 알려 줘요). 「Google 연결(로그인한 계정으로)」을 한 번 누르면 Google 화면에 로그인한 계정이 먼저 선택돼요. 연결한 뒤 다시 요청해 주세요.',
    "Google needs to be connected. The panel reads this sheet with your own Google account, and signing in to Lite with Google alone doesn't let it read sheets (signing in only says who you are). Press \"Connect Google (signed-in account)\" once: Google's screen offers the account you signed in with. Then ask again.")],
  google_expired: [409, () => L('Google 연결이 만료됐어요. 설정 › 계정에서 Google 을 다시 연결해 주세요.', 'The Google connection has expired. Connect Google again in Settings › Accounts.')],
  sheet_read_scope: [403, (x) => L(`지금 Google 연결${x.email ? `(${x.email})` : ''}에는 시트를 읽을 권한이 없어요. 시트가 막힌 게 아니라 연결할 때 허용한 범위가 좁은 거예요. 설정 › 계정에서 Google 을 다시 연결하면서 Google Drive 보기를 허용해 주세요.`,
    `The current Google connection${x.email ? ` (${x.email})` : ''} has no permission to read sheets. The sheet isn't blocked: the connection was allowed too little. Connect Google again in Settings › Accounts and allow viewing Google Drive.`)],
  sheet_write_scope: [403, () => L('구글 연결에서 시트 쓰기 권한을 허용해 주세요. 지금 연결은 시트를 읽기만 할 수 있어요. 패널의 「시트 쓰기 허용」을 누르면 Google 동의 화면이 열려요.',
    'Allow writing to sheets in your Google connection. The current connection can only read sheets. "Allow sheet writing" on the panel opens the Google consent screen.')],
  // (a write refused on a sheet the account can read: a viewer or commenter there, or the columns lie in a protected range)
  sheet_no_edit: [403, (x) => L(`이 시트를 볼 수는 있지만 고칠 수는 없어요. 연결된 Google 계정${x.email ? `(${x.email})` : ''}에 보기 권한만 있거나, 적으려는 칸이 보호되어 있어요. 시트 주인에게 편집 권한을 받아 주세요.`,
    `You can view this sheet but not edit it. The connected Google account${x.email ? ` (${x.email})` : ''} can only view it, or the columns written to are protected. Ask the sheet's owner for edit access.`)
    + (x.other ? ` ${otherAccountText(x.email, x.loginEmail)}` : '')],
  // (an Excel file kept in Drive and opened in Google Sheets: the Sheets API does not work on it)
  sheet_not_native: [422, () => L('이 파일은 Google 시트가 아니라 Google 시트에서 연 Excel(.xlsx) 파일이에요. Google 시트에서 파일 › Google Sheets로 저장을 한 뒤, 새로 생긴 시트의 주소로 다시 요청해 주세요.',
    'This file is an Excel (.xlsx) file opened in Google Sheets, not a Google Sheets file. In Google Sheets choose File › Save as Google Sheets, then ask again with the new sheet\'s link.')],
  sheet_too_big: [413, () => L('시트가 너무 커요. 패널이 한 번에 읽을 수 있는 양을 넘었어요. 행이나 열이 적은 탭을 쓰거나, 오래된 행을 다른 탭으로 옮긴 뒤 다시 해 주세요.',
    'The sheet is too big: it is more than a panel can read at once. Use a tab with fewer rows or columns, or move old rows to another tab, and try again.')],
  sheet_no_access: [403, (x) => L(`이 시트를 볼 권한이 없어요. 연결된 Google 계정${x.email ? `(${x.email})` : ''}으로 시트를 공유받거나, 시트를 볼 수 있는 계정으로 다시 연결해 주세요.`,
    `You don't have access to this sheet. Ask for it to be shared with the connected Google account${x.email ? ` (${x.email})` : ''}, or connect an account that can see it.`)],
  sheet_not_found: [404, (x) => L(`시트를 찾지 못했어요. 주소가 맞는지, 지워지지 않았는지 확인해 주세요.${x.email ? ` 연결된 Google 계정(${x.email})이 시트 주인의 계정과 다르면 그 계정에서는 시트가 보이지 않을 수 있어요.` : ''}`,
    `The sheet wasn't found. Check the link and that the sheet still exists.${x.email ? ` If the connected Google account (${x.email}) is not the one that owns the sheet, it may not see it.` : ''}`)],
  // (Google's own reason SERVICE_DISABLED · accessNotConfigured: a setting of the company's Google Cloud project — not of the account
  // or the sheet, so connecting again changes nothing; nothing is guessed about which project or why)
  sheets_api_off: [409, () => L('회사 Google 클라이언트의 Google Cloud 프로젝트에서 Google Sheets API 가 꺼져 있어요. 연결한 계정이나 시트의 문제가 아니라 회사 관리자의 Google Cloud 설정이라, 다시 연결해도 바뀌지 않아요. 회사 관리자에게 그 프로젝트에서 Google Sheets API 를 켜 달라고 알려 주세요.',
    "The Google Sheets API is turned off in the Google Cloud project of the company's Google client. That is the company administrator's Google Cloud setting, not your account or the sheet, so connecting again changes nothing. Ask the company administrator to turn the Google Sheets API on in that project.")],
  // (404 · 403 from Google while the connected account is not the signed-in one: a sheet of the signed-in account is not visible
  // to another account — Google never says "wrong account", so this says which two accounts and what to do)
  sheet_other_account: [404, (x) => `${x.found ? L('이 시트를 볼 권한이 없어요.', "You don't have access to this sheet.") : L('시트를 찾지 못했어요.', "The sheet wasn't found.")} ${otherAccountText(x.email, x.loginEmail)}`],
  sheet_no_header: [422, () => L('시트의 첫 행에 머리글이 없어요. 첫 행에 열 이름을 적은 뒤 다시 요청해 주세요.', 'The first row of the sheet has no headers. Name the columns in the first row and ask again.')],
  sheet_header_changed: [409, () => L('시트의 머리글이 패널을 만든 뒤 바뀌었어요. 새 머리글에 맞게 패널을 다시 만들어 주세요.', 'The sheet\'s headers changed after the panel was made. Make the panel again for the new headers.')],
  sheet_busy: [429, () => L('Google 시트 요청이 많아요. 조금 뒤 다시 해 주세요.', 'Too many Google Sheets requests. Please try again in a moment.')],
  sheet_failed: [502, (x) => L(`Google 시트에 닿지 못했어요${x.detail ? ` (${x.detail})` : ''}. 조금 뒤 다시 해 주세요.`, `Couldn't reach Google Sheets${x.detail ? ` (${x.detail})` : ''}. Please try again in a moment.`)],
}
// extra.status: another HTTP status for the same code (sheet_other_account from a 403)
export function sheetFail(code, extra = {}) {
  const [status, words] = WORDS[code] || WORDS.sheet_failed
  return new SheetError(extra.status || status, code, words(extra))
}

// ---------- the person's grant ----------
// { connected, email, loginEmail, other, read, write, drive, upload, driveAll } from the connection kept in the vault (no token leaves
// here). loginEmail: the signed-in (SSO) address of the request; other: the connected Google account is another one (lib/googleAccount.js
// otherAccount). read · write: sheets; drive: reading the whole Drive; upload: making files and folders in it (drive.file or drive);
// driveAll: the full drive scope (files and folders Lite did not make can be written to as well)
export async function grantOf(userId, { loginEmail = '' } = {}) {
  const sec = await getSecret(userId, 'oauth', config.google.vaultSite).catch(() => null)
  const login = String(loginEmail || '')
  if (!sec || !(sec.refresh_token || sec.access_token)) return { connected: false, loginEmail: login, other: false, read: false, write: false, drive: false, upload: false, driveAll: false }
  const scopes = scopesOf(sec)
  const email = String(sec.username || '')
  // upload: the same rule the writing token goes by (lib/mail.js uploadVia — the main connection's drive.file, or the 「Drive 에 올리기
  // 허용」 connection of this same account)
  const upload = !!(await uploadVia(userId, sec))
  return { connected: true, email, loginEmail: login, other: otherAccount(email, login), read: READ_SCOPES.some((s) => scopes.has(s)), write: WRITE_SCOPES.some((s) => scopes.has(s)),
    drive: DRIVE_READ_SCOPES.some((s) => scopes.has(s)), upload, driveAll: scopes.has(DRIVE_FULL_SCOPE) }
}

// What Settings · a panel · the landing notice show of the connection (GET /api/auth/google/status): whether the company can connect
// Google, the connected account and the signed-in one, whether they differ — with the sentence to show — and what it allows. Made
// from what the vault keeps; nothing is stored for it.
export async function googleStatus(userId, loginEmail = '') {
  const [g, client] = await Promise.all([grantOf(userId, { loginEmail }), clientFor().catch(() => null)])
  return { enabled: !!client, connected: g.connected, email: g.email || '', loginEmail: g.loginEmail, other: g.other, read: g.read, write: g.write, upload: g.upload,
    notice: g.other ? otherAccountText(g.email, g.loginEmail) : '' }
}

// an access token for reading ('read') or appending ('write'), or the refusal that says what is missing.
// loginEmail: the signed-in address (a refusal then says when the connected account is another one)
export async function tokenFor(userId, need = 'read', { loginEmail = '' } = {}) {
  const grant = await grantOf(userId, { loginEmail })
  if (!grant.connected) throw sheetFail((await clientFor()) ? 'google_not_connected' : 'google_off')
  if (!grant.read) throw sheetFail('sheet_read_scope', { email: grant.email })
  if (need === 'write' && !grant.write) throw sheetFail('sheet_write_scope')
  let token
  try { token = await googleAccessToken(userId) } catch { throw sheetFail('google_expired') }
  return { token, grant }
}

// ---------- the API ----------
const MS = () => num('PRO_GOOGLE_API_MS', 30000)
// the answer's text, read only up to SHEET_LIMITS.maxBytes (a bigger one is cut off and refused)
async function capped(res) {
  const cap = SHEET_LIMITS.maxBytes
  if (Number(res.headers.get('content-length') || 0) > cap) { await res.body?.cancel().catch(() => {}); throw sheetFail('sheet_too_big') }
  const parts = []
  let n = 0
  try {
    for await (const c of res.body || []) {
      n += c.byteLength
      if (n > cap) throw sheetFail('sheet_too_big')
      parts.push(Buffer.from(c.buffer, c.byteOffset, c.byteLength))
    }
  } catch (e) {
    if (e instanceof SheetError) { await res.body?.cancel().catch(() => {}); throw e }
    throw sheetFail('sheet_failed', { detail: e?.name === 'TimeoutError' ? L('시간 초과', 'timed out') : L('연결 끊김', 'connection lost') })
  }
  return Buffer.concat(parts, n).toString('utf8')
}
// ctx: { email, loginEmail, other } of the grant (grantOf) — what a refusal says about the accounts
async function call(token, p, { method = 'GET', body, write = false, email = '', loginEmail = '', other = false } = {}) {
  let res
  try {
    res = await fetch(`${config.google.sheetsUrl}${p}`, {
      method, signal: AbortSignal.timeout(MS()),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (e) { throw sheetFail('sheet_failed', { detail: e?.name === 'TimeoutError' ? L('시간 초과', 'timed out') : L('연결 실패', 'no connection') }) }
  const text = await capped(res)
  let j = null
  try { j = text ? JSON.parse(text) : {} } catch { j = null }
  if (res.ok && j) return j
  if (res.ok) throw sheetFail('sheet_failed', { detail: 'not JSON' })
  // Google's own reasons (ErrorInfo.reason, the older errors[].reason) tell a missing scope or a turned-off API from no access
  const e = j?.error || {}
  const reasons = new Set([...(e.details || []).map((d) => d?.reason), ...(e.errors || []).map((x) => x?.reason)].filter(Boolean))
  if (res.status === 401) throw sheetFail('google_expired')
  if (res.status === 403 && (reasons.has('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || reasons.has('insufficientPermissions'))) throw sheetFail(write ? 'sheet_write_scope' : 'sheet_read_scope', { email })
  if (res.status === 403 && (reasons.has('SERVICE_DISABLED') || reasons.has('accessNotConfigured'))) throw sheetFail('sheets_api_off')
  const who = { email, loginEmail, other }
  if (res.status === 403 && write) throw sheetFail('sheet_no_edit', who)
  if (res.status === 403) throw other ? sheetFail('sheet_other_account', { ...who, found: true, status: 403 }) : sheetFail('sheet_no_access', who)
  if (res.status === 404) throw sheetFail(other ? 'sheet_other_account' : 'sheet_not_found', who)
  if (res.status === 400 && e.status === 'FAILED_PRECONDITION') throw sheetFail('sheet_not_native')
  if (res.status === 429) throw sheetFail('sheet_busy')
  throw sheetFail('sheet_failed', { detail: String(res.status) })
}
const sid = (id) => encodeURIComponent(id)

// the spreadsheet's title and tabs
export async function readMeta(token, id, ctx = {}) {
  const fields = 'spreadsheetId,properties(title),sheets(properties(sheetId,title,index,hidden,gridProperties(rowCount,columnCount)))'
  const j = await call(token, `/spreadsheets/${sid(id)}?fields=${encodeURIComponent(fields)}`, ctx)
  const tabs = (j.sheets || []).map((s) => s.properties || {}).map((p) => ({
    sheetId: p.sheetId ?? 0, title: String(p.title || ''), index: p.index ?? 0, hidden: !!p.hidden,
    rows: p.gridProperties?.rowCount || 0, cols: p.gridProperties?.columnCount || 0,
  }))
  return { title: clip(j.properties?.title || '', 200), tabs }
}
// the tab a link's gid names; else the first tab shown
export const pickTab = (tabs, gid) => (gid != null && tabs.find((t) => t.sheetId === gid)) || [...tabs].filter((t) => !t.hidden).sort((a, b) => a.index - b.index)[0] || tabs[0] || null

// What a column is, from the sheet itself (for designing a panel): the header row with its notes, and over the first
// rows whether the column holds formulas, is a checkbox or a list of set values, is hidden, or lies in a protected range.
// (sheetId 0 and row/column index 0 are left out of Google's answers: ?? 0)
export async function readFacts(token, id, tab, ctx = {}) {
  const cols = Math.max(1, Math.min(tab.cols || SHEET_LIMITS.maxCols, SHEET_LIMITS.maxCols))
  const rows = Math.max(2, Math.min(tab.rows || SHEET_LIMITS.gridRows, SHEET_LIMITS.gridRows))
  const range = `${quoteTab(tab.title)}!A1:${colLetter(cols - 1)}${rows}`
  const fields = 'sheets(properties(sheetId),protectedRanges(range,warningOnly),data(columnMetadata(hiddenByUser),rowData(values(formattedValue,userEnteredValue,note,dataValidation(condition(type,values(userEnteredValue)))))))'
  const j = await call(token, `/spreadsheets/${sid(id)}?ranges=${encodeURIComponent(range)}&includeGridData=true&fields=${encodeURIComponent(fields)}`, ctx)
  const sheet = (j.sheets || []).find((s) => (s.properties?.sheetId ?? 0) === tab.sheetId) || j.sheets?.[0] || {}
  const data = sheet.data?.[0] || {}
  const grid = (data.rowData || []).map((r) => r.values || [])
  const head = grid[0] || []
  const prot = (sheet.protectedRanges || []).map((p) => p.range || {}).filter((r) => (r.sheetId ?? 0) === tab.sheetId)
    // (a range over the data rows: the header's own protection says nothing about a column)
    .filter((r) => (r.startRowIndex ?? 0) <= 1 && (r.endRowIndex ?? Infinity) > 1)
  const out = []
  for (let c = 0; c < cols; c++) {
    const header = headerOf(head[c]?.formattedValue)
    const cells = grid.slice(1).map((r) => r[c] || {})
    const kinds = new Set(cells.map((x) => x.dataValidation?.condition?.type).filter(Boolean))
    const list = cells.map((x) => x.dataValidation?.condition).find((k) => k?.type === 'ONE_OF_LIST')
    out.push({
      col: colLetter(c), index: c, header,
      ...(head[c]?.note ? { note: clip(String(head[c].note).trim(), SHEET_LIMITS.noteChars) } : {}),
      formula: cells.some((x) => typeof x.userEnteredValue?.formulaValue === 'string'),
      checkbox: kinds.has('BOOLEAN'),
      ...(list ? { choices: (list.values || []).map((v) => clip(String(v.userEnteredValue ?? ''), 60)).filter(Boolean).slice(0, 20) } : {}),
      hidden: !!data.columnMetadata?.[c]?.hiddenByUser,
      protected: prot.some((r) => (r.startColumnIndex ?? 0) <= c && (r.endColumnIndex ?? Infinity) > c),
    })
  }
  return out
}

// every row's shown values (row 1 = the header), up to the row cap
export async function readValues(token, id, tab, width, ctx = {}) {
  const range = `${quoteTab(tab)}!A1:${colLetter(width - 1)}${SHEET_LIMITS.maxRows + 1}`
  const j = await call(token, `/spreadsheets/${sid(id)}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`, ctx)
  return (j.values || []).map((r) => Array.from({ length: width }, (_, i) => clip(String(r?.[i] ?? ''), SHEET_LIMITS.cellChars)))
}

// the header row as it is now (before a row is appended)
export async function readHeader(token, id, tab, width, ctx = {}) {
  const range = `${quoteTab(tab)}!A1:${colLetter(width - 1)}1`
  const j = await call(token, `/spreadsheets/${sid(id)}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`, ctx)
  return Array.from({ length: width }, (_, i) => headerOf(j.values?.[0]?.[i]))
}

// the web links in rows r0..r1 (1-based, inclusive) of the given columns: Map(row → { col: url }). A cell's link is its
// hyperlink or the first link in its text; only http(s).
export async function readLinks(token, id, tab, r0, r1, cols, ctx = {}) {
  const out = new Map()
  const idx = [...new Set(cols.map(colIndex).filter((i) => i >= 0))].sort((a, b) => a - b)
  if (!idx.length || r1 < r0) return out
  const range = `${quoteTab(tab)}!A${r0}:${colLetter(idx.at(-1))}${r1}`
  const fields = 'sheets(data(rowData(values(hyperlink,textFormatRuns(format(link(uri)))))))'
  const j = await call(token, `/spreadsheets/${sid(id)}?ranges=${encodeURIComponent(range)}&includeGridData=true&fields=${encodeURIComponent(fields)}`, ctx)
  const rows = j.sheets?.[0]?.data?.[0]?.rowData || []
  rows.forEach((r, k) => {
    const links = {}
    for (const i of idx) {
      const v = r.values?.[i] || {}
      const url = [v.hyperlink, ...(v.textFormatRuns || []).map((t) => t.format?.link?.uri)].find((u) => /^https?:\/\//i.test(String(u || '')))
      if (url) links[colLetter(i)] = clip(url, 2000)
    }
    if (Object.keys(links).length) out.set(r0 + k, links)
  })
  return out
}

// One row after the tab's table (RAW: typed text is never read as a formula; null leaves a cell as it is) → its row number
export async function appendRow(token, id, tab, width, row, ctx = {}) {
  const range = `${quoteTab(tab)}!A:${colLetter(width - 1)}`
  const j = await call(token, `/spreadsheets/${sid(id)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=OVERWRITE&includeValuesInResponse=false`,
    { ...ctx, method: 'POST', body: { majorDimension: 'ROWS', values: [row] }, write: true })
  const at = /!([A-Z]+)(\d+)/.exec(String(j.updates?.updatedRange || ''))
  return { row: at ? Number(at[2]) : null, range: j.updates?.updatedRange || null }
}

// ---------- 「시트 쓰기 허용」 (the consent that adds sheet writing) ----------
// the account Google offers first: the one already connected (the sheet was read with it), else the Lite address
export async function consentHint(userId, fallback = '') {
  const sec = await getSecret(userId, 'oauth', config.google.vaultSite).catch(() => null)
  return String(sec?.username || fallback || '')
}
// The extras (lib/mail.js heldExtras — sheet writing) the main connection already holds, to ask again in a consent that offers that same
// account first (hint): a new consent then does not lose them. Another account offered (「로그인 계정으로 다시 연결」): none of the old one's.
export async function heldFor(userId, hint) {
  const sec = await getSecret(userId, 'oauth', config.google.vaultSite).catch(() => null)
  return sec && sameAccount(sec.username, hint) ? heldExtras(sec.scope) : []
}
// What a consent that came back must have granted. extra: the EXTRA_SCOPES names it asked for (lib/mail.js). A consent asked only
// to add sheet writing needs sheet writing, one asked only to add Drive uploads (「Drive 에 올리기 허용」) needs drive.file (or the full
// drive scope) — not Gmail: those flows are not connecting mail; otherwise Gmail reading, as before.
// → { ok, missing: 'sheets' | 'drive_upload' | 'gmail' | null, mail: whether the mail account may be (re)set from it }
export function consentResult(granted, extra = []) {
  const has = (s) => granted.has(s)
  const gmail = has('https://www.googleapis.com/auth/gmail.readonly')
  const asked = Array.isArray(extra) ? extra : []
  if (asked.includes('sheets') && !has(SHEETS_SCOPE)) return { ok: false, missing: 'sheets', mail: false }
  if (asked.includes('drive_upload') && !DRIVE_UPLOAD_SCOPES.some(has)) return { ok: false, missing: 'drive_upload', mail: false }
  if (asked.includes('sheets') || asked.includes('drive_upload')) return { ok: true, missing: null, mail: gmail }
  return gmail ? { ok: true, missing: null, mail: true } : { ok: false, missing: 'gmail', mail: false }
}
// the button a scope-adding consent was started from, named in what its refusal says
const allowButton = (extra) => (Array.isArray(extra) && extra.includes('drive_upload') && !extra.includes('sheets')
  ? L('「Drive 에 올리기 허용」', '"Allow Drive uploads"') : L('「시트 쓰기 허용」', '"Allow sheet writing"'))

// Keeping what a consent screen gave (the callback of POST /api/auth/google/connect). A consent asked only to add sheet writing or
// Drive uploads (extra) must not cost the person the connection they have: when it comes back for another Google account than the connected
// one, or without the Gmail reading the connection had, nothing is replaced — the person is told why and the old connection
// stays (mail reading goes on) — also when the other account is the signed-in one: moving the connection (and the mailbox) to it
// is 「로그인 계정으로 다시 연결」, a full connection the person confirms. → consentResult's { ok, missing, mail }; a refusal is a
// SheetError with code consent_* (the page it comes back to gets the code only: lib/googleAccount.js CONNECT_ERRORS)
const GMAIL_READ = 'https://www.googleapis.com/auth/gmail.readonly'
export async function saveGoogleConsent({ userId, tok, me, client, tenant, extra = [] }) {
  const granted = new Set(String(tok?.scope || '').split(/\s+/).filter(Boolean))
  const consent = consentResult(granted, extra)
  if (consent.missing === 'sheets') throw new SheetError(400, 'consent_no_sheets', L('시트 쓰기 권한을 허용하지 않았어요. 패널의 「시트 쓰기 허용」을 다시 눌러, Google 화면에서 시트 편집을 허용해 주세요.', 'Sheet writing was not allowed. Press "Allow sheet writing" on the panel again and allow editing sheets on the Google screen.'))
  if (consent.missing === 'drive_upload') throw new SheetError(400, 'consent_no_drive_upload', L('Drive 에 파일 올리기 권한을 허용하지 않았어요. 채팅의 「Drive 에 올리기 허용」을 다시 눌러, Google 화면에서 Drive 파일 만들기를 허용해 주세요.', 'Uploading to Drive was not allowed. Press "Allow Drive uploads" in the chat again and allow making Drive files on the Google screen.'))
  if (consent.missing === 'gmail') throw new SheetError(400, 'consent_no_gmail', L('메일을 연결하려면 Gmail 읽기 권한이 필요해요. 다시 연결하면서 Gmail을 허용해 주세요.', 'Connecting mail needs permission to read Gmail. Connect again and allow Gmail.'))
  const previous = await getSecret(userId, 'oauth', config.google.vaultSite)
  // 「Drive 에 올리기 허용」: a connection of its own next to the main one (which is not touched — mail, calendar, YouTube and sheet writing
  // stay as they are), so not weighed by the main connection's mail rule below; only for the connected account
  if (Array.isArray(extra) && extra.includes('drive_upload')) {
    if (!previous) throw new SheetError(409, 'google_not_connected', L('Google 을 먼저 연결해 주세요.', 'Please connect Google first.'))
    const was = String(previous.username || '').trim(), now = String(me?.email || '').trim()
    if (otherAccount(was, now)) {
      throw new SheetError(409, 'consent_other_account', L(`다른 Google 계정(${now})으로 허용했어요. 지금 연결된 계정(${was})으로 다시 ${allowButton(extra)}을 해 주세요. 연결은 그대로 두었어요.`,
        `You allowed it with another Google account (${now}). Press ${allowButton(extra)} again with the connected account (${was}). The connection was left as it was.`))
    }
    const site = driveUploadSite()
    const had = await getSecret(userId, 'oauth', site).catch(() => null)
    await putItem(userId, 'oauth', site, {
      username: me.email, access_token: tok.access_token, refresh_token: tok.refresh_token || (had && sameAccount(had.username, me.email) ? had.refresh_token : undefined),
      expires_at: Date.now() + tok.expires_in * 1000, scope: tok.scope, client_id: client.clientId, tenant,
    })
    return { ...consent, mail: false }
  }
  if (Array.isArray(extra) && extra.length && previous) {
    const was = String(previous.username || '').trim(), now = String(me?.email || '').trim()
    if (otherAccount(was, now)) {
      throw new SheetError(409, 'consent_other_account', L(`다른 Google 계정(${now})으로 허용했어요. 지금 연결된 계정(${was})으로 다시 ${allowButton(extra)}을 해 주세요. 연결은 그대로 두었어요.`,
        `You allowed it with another Google account (${now}). Press ${allowButton(extra)} again with the connected account (${was}). The connection was left as it was.`))
    }
    if (String(previous.scope || '').split(/\s+/).includes(GMAIL_READ) && !granted.has(GMAIL_READ)) {
      throw new SheetError(409, 'consent_dropped_mail', L(`메일 권한을 빼면 메일 읽기가 멈춰요. ${allowButton(extra)}을 다시 누르고 Gmail 도 허용해 주세요. 연결은 그대로 두었어요.`,
        `Without the mail permission, reading your mail would stop. Press ${allowButton(extra)} again and allow Gmail too. The connection was left as it was.`))
    }
  }
  await putItem(userId, 'oauth', config.google.vaultSite, {
    // (an earlier refresh token only for the same account: another account's would refresh into that other account)
    username: me.email, access_token: tok.access_token, refresh_token: tok.refresh_token || (previous && !otherAccount(previous.username, me.email) ? previous.refresh_token : undefined),
    expires_at: Date.now() + tok.expires_in * 1000, scope: tok.scope, client_id: client.clientId, tenant,
  })
  return consent
}

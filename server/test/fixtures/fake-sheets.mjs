// A fake Google Sheets API v4 for the sheet-panel tests (PRO_GOOGLE_SHEETS_URL points here). Nothing here talks to Google.
//   GET  /spreadsheets/<id>?fields=…                                   title and tabs
//   GET  /spreadsheets/<id>?ranges=…&includeGridData=true&fields=…     grid data: values with formulas · notes · checkboxes,
//                                                                      hidden columns, protected ranges — or the links of cells
//   GET  /spreadsheets/<id>/values/<range>                             shown values (trailing blanks left out, as Google does)
//   POST /spreadsheets/<id>/values/<range>:append                      one row after the last row with a value (null = untouched)
// Tokens are given out by the test: tokens[token] = { email, scopes:[…] }. A sheet answers only the accounts it is shared
// with (readers · writers): others get Google's 403 PERMISSION_DENIED; a token without a Sheets/Drive scope gets
// ACCESS_TOKEN_SCOPE_INSUFFICIENT; with apiOff on, every call gets the 403 SERVICE_DISABLED of a Google Cloud project where the
// Sheets API is turned off. log keeps every call (path, method, token) and every append.
// The sample is a work-request sheet like the one of the 2026-11-29 report; people's names are made up.
import http from 'node:http'

export const READ = ['https://www.googleapis.com/auth/drive.readonly', 'https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/spreadsheets.readonly']
export const WRITE = ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive']
export const SHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-sheet'
// an Excel file kept in Drive (opened in Google Sheets): the Sheets API answers 400 FAILED_PRECONDITION
export const XLSX_ID = '1XlsxXlsxXlsxXlsxXlsxXlsxXlsx0123456789_xlsx'

export const HEADER = ['요청', '요청자', '첨부', '영상 만들기', '설명 영상 만들기', '입력 완료', '적은 시각', '읽음', '임무 ID', '상태', '지금 하는 일', '결정 · 기다리는 것',
  'PR', '커밋', '스펙', '영상', '운영 반영', '피드백', '피드백 보내기', '피드백 상태', '갱신 시각', '요청 지문', '읽음 지문', '피드백 지문', '행 번호']
const NOTES = { 0: '사람이 적는 칸: 맡길 일을 한 행에 하나씩', 1: '사람이 적는 칸: 요청한 사람', 6: '자동: 요청을 읽은 시각', 9: '자동: 진행 상태', 17: '사람이 적는 칸: 끝난 일에 대한 피드백' }
export const CHECKBOXES = [3, 4, 5, 7, 18] // D E F H S
export const HIDDEN = [21, 22, 23, 24] // V–Y

const row = (o) => HEADER.map((_, i) => o[i] ?? '')
export function sampleRows() {
  return [
    row({ 0: '로그인 화면 다듬기', 1: '한지우', 3: 'TRUE', 4: 'FALSE', 5: 'TRUE', 6: '2026-11-28 10:00', 7: 'TRUE', 8: 'm-101', 9: '완료', 12: '#120', 13: 'abc1234', 14: 'sheet-panels', 15: '영상', 16: '반영됨', 18: 'FALSE', 20: '2026-11-28 12:00', 21: 'fp1' }),
    row({ 0: '메일 카드 고치기', 1: '서민재', 3: 'FALSE', 4: 'FALSE', 5: 'TRUE', 6: '2026-11-28 11:00', 7: 'TRUE', 8: 'm-102', 9: '진행 중', 10: '시험 돌리는 중', 12: '#121', 18: 'FALSE', 20: '2026-11-29 09:00', 21: 'fp2' }),
    row({ 0: '패널 요약 보기', 1: '오태윤', 3: 'FALSE', 4: 'FALSE', 5: 'TRUE', 6: '2026-11-29 08:00', 7: 'FALSE', 9: '기다림', 11: '결정 대기: 화면 모양', 18: 'FALSE', 20: '2026-11-29 09:10', 21: 'fp3' }),
    // (a row of unticked checkboxes only: not a request)
    row({ 3: 'FALSE', 4: 'FALSE', 5: 'FALSE' }),
  ]
}
const LINKS = { '2:12': 'https://github.com/example-org/example-repo/pull/120', '2:15': 'https://youtu.be/example-video', '3:12': 'https://github.com/example-org/example-repo/pull/121' }

const letter = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s }
const index = (a) => [...a].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
// 'tab'!A1:Y40 · 'tab'!A:Y → { tab, c0, c1, r0, r1 } (0-based columns, 1-based rows; open ends Infinity)
export function parseRange(a1) {
  const m = /^'((?:[^']|'')*)'!([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(a1)
  if (!m) return null
  return { tab: m[1].replace(/''/g, "'"), c0: index(m[2]), r0: m[3] ? Number(m[3]) : 1, c1: m[4] ? index(m[4]) : index(m[2]), r1: m[5] ? Number(m[5]) : m[4] ? Infinity : Number(m[3] || Infinity) }
}

export function fakeSheets() {
  const state = {
    tokens: {}, // token -> { email, scopes }
    sheets: {
      [SHEET_ID]: {
        title: 'Lite 작업 요청', readers: new Set(), writers: new Set(),
        tabs: [{ sheetId: 0, title: '요청', header: [...HEADER], rows: sampleRows() }, { sheetId: 812, title: '보드', header: ['일', '상태'], rows: [['a', 'b']] }],
      },
    },
    log: [], appends: [], apiOff: false,
  }
  state.sheets[XLSX_ID] = { title: '견적.xlsx', xlsx: true, readers: new Set(), writers: new Set(), tabs: [] }
  const tabOf = (s, title) => s.tabs.find((t) => t.title === title)
  const grid = (t) => [t.header, ...t.rows]
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const denied = () => json(403, { error: { code: 403, message: 'The caller does not have permission', status: 'PERMISSION_DENIED' } })
  const apiOff = () => json(403, { error: { code: 403, message: 'Google Sheets API has not been used in project 000000000000 before or it is disabled.', status: 'PERMISSION_DENIED',
    details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED', domain: 'googleapis.com', metadata: { service: 'sheets.googleapis.com', consumer: 'projects/000000000000' } }] } })
  const noScope = () => json(403, { error: { code: 403, message: 'Request had insufficient authentication scopes.', status: 'PERMISSION_DENIED', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT', domain: 'googleapis.com' }] } })

  async function handle(url, init = {}) {
    const u = new URL(url)
    const method = (init.method || 'GET').toUpperCase()
    const auth = String(init.headers?.Authorization || init.headers?.authorization || '')
    const token = auth.replace(/^Bearer /, '')
    const p = u.pathname.replace(/^.*?\/spreadsheets\//, '')
    state.log.push({ method, path: decodeURIComponent(u.pathname), query: Object.fromEntries(u.searchParams), token })
    const who = state.tokens[token]
    if (!who) return json(401, { error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } })
    if (state.apiOff) return apiOff()
    const [rawId, ...rest] = p.split('/')
    const s = state.sheets[decodeURIComponent(rawId)]
    if (!s) return json(404, { error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND' } })
    const write = method === 'POST'
    if (!(write ? WRITE : READ).some((x) => who.scopes.includes(x))) return noScope()
    if (s.xlsx) return json(400, { error: { code: 400, message: 'This operation is not supported for this document', status: 'FAILED_PRECONDITION' } })
    if (!s.readers.has(who.email) && !s.writers.has(who.email)) return denied()
    if (write && !s.writers.has(who.email)) return denied()
    // values (slowOnce: the next read of values is taken now but answered that many ms later — a read still on its way)
    if (rest[0] === 'values') {
      const slow = method === 'GET' ? state.slowOnce : 0
      if (slow) state.slowOnce = 0
      const tail = decodeURIComponent(rest.slice(1).join('/'))
      const append = tail.endsWith(':append')
      const r = parseRange(append ? tail.slice(0, -':append'.length) : tail)
      const t = r && tabOf(s, r.tab)
      if (!t) return json(400, { error: { code: 400, message: `Unable to parse range: ${tail}`, status: 'INVALID_ARGUMENT' } })
      if (append) {
        const body = JSON.parse(init.body || '{}')
        const vals = body.values?.[0] || []
        state.appends.push({ range: tail.slice(0, -':append'.length), values: vals, query: Object.fromEntries(u.searchParams) })
        const g = grid(t)
        let last = 0
        g.forEach((rw, i) => { if (rw.some((v, k) => v !== '' && !(CHECKBOXES.includes(k) && v === 'FALSE'))) last = i })
        const at = last + 1 // 0-based grid index of the new row
        while (t.rows.length < at) t.rows.push(row({})) // (the grid is the header and the rows: grow the rows themselves)
        const target = at === 0 ? t.header : t.rows[at - 1]
        vals.forEach((v, k) => { if (v !== null && v !== undefined) target[k] = v === true ? 'TRUE' : v === false ? 'FALSE' : String(v) })
        return json(200, { spreadsheetId: rawId, updates: { updatedRange: `'${t.title}'!A${at + 1}:${letter(vals.length - 1)}${at + 1}`, updatedRows: 1 } })
      }
      const g = grid(t)
      const out = []
      for (let rn = r.r0; rn <= Math.min(r.r1, g.length); rn++) out.push(g[rn - 1].slice(r.c0, r.c1 + 1))
      // (Google leaves out trailing empty cells and rows)
      const trimmed = out.map((rw) => { const x = [...rw]; while (x.length && x.at(-1) === '') x.pop(); return x })
      while (trimmed.length && !trimmed.at(-1).length) trimmed.pop()
      const answer = json(200, { range: tail, majorDimension: 'ROWS', ...(trimmed.length ? { values: trimmed } : {}) })
      if (slow) await new Promise((r) => setTimeout(r, slow))
      return answer
    }
    const fields = u.searchParams.get('fields') || ''
    const ranges = u.searchParams.get('ranges')
    if (!ranges) {
      // (sheetId 0 and index 0 are left out, as Google's JSON does for default values)
      return json(200, { spreadsheetId: rawId, properties: { title: s.title }, sheets: s.tabs.map((t, i) => ({ properties: {
        ...(t.sheetId ? { sheetId: t.sheetId } : {}), title: t.title, ...(i ? { index: i } : {}), gridProperties: { rowCount: 1000, columnCount: t.header.length } } })) })
    }
    const r = parseRange(ranges)
    const t = r && tabOf(s, r.tab)
    if (!t) return json(400, { error: { code: 400, message: `Unable to parse range: ${ranges}`, status: 'INVALID_ARGUMENT' } })
    const g = grid(t)
    const rows = []
    for (let rn = r.r0; rn <= Math.min(r.r1, g.length); rn++) {
      const values = []
      for (let c = r.c0; c <= Math.min(r.c1, g[rn - 1].length - 1); c++) {
        const v = g[rn - 1][c]
        if (fields.includes('hyperlink')) {
          const link = LINKS[`${rn}:${c}`]
          values.push(link ? (c === 15 ? { hyperlink: link } : { textFormatRuns: [{ format: { link: { uri: link } } }] }) : {})
          continue
        }
        const cell = {}
        if (v !== '') { cell.formattedValue = v; cell.userEnteredValue = CHECKBOXES.includes(c) && rn > 1 ? { boolValue: v === 'TRUE' } : { stringValue: v } }
        if (rn === 1 && NOTES[c]) cell.note = NOTES[c]
        if (rn > 1 && CHECKBOXES.includes(c)) cell.dataValidation = { condition: { type: 'BOOLEAN' }, showCustomUi: true }
        values.push(cell)
      }
      rows.push({ values })
    }
    const data = { rowData: rows, ...(fields.includes('columnMetadata') ? { columnMetadata: t.header.map((_, c) => (HIDDEN.includes(c) && t.sheetId === 0 ? { hiddenByUser: true } : {})) } : {}) }
    const prot = t.sheetId === 0 ? [
      { range: { endRowIndex: 1 }, warningOnly: true }, // the header
      { range: { startRowIndex: 1, startColumnIndex: 6, endColumnIndex: 17 }, warningOnly: true }, // G–Q
      { range: { startRowIndex: 1, startColumnIndex: 19, endColumnIndex: 25 }, warningOnly: true }, // T–Y
    ] : []
    return json(200, { sheets: [{ properties: { ...(t.sheetId ? { sheetId: t.sheetId } : {}) }, ...(fields.includes('protectedRanges') ? { protectedRanges: prot } : {}), data: [data] }] })
  }
  return { state, handle, tabOf: (title) => tabOf(state.sheets[SHEET_ID], title) }
}

// the same fake on 127.0.0.1 (the Playwright spec's server calls it over HTTP)
export async function startFakeSheets(port = 0) {
  const fake = fakeSheets()
  const server = http.createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const r = await fake.handle(`http://127.0.0.1${req.url}`, { method: req.method, headers: { Authorization: req.headers.authorization || '' }, body: raw || undefined })
    res.writeHead(r.status, { 'Content-Type': 'application/json' })
    res.end(await r.text())
  })
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok))
  return { ...fake, server, url: `http://127.0.0.1:${server.address().port}/v4`, close: () => new Promise((ok) => server.close(ok)) }
}

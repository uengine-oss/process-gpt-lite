// A panel's binding to a Google sheet (spec sheet-panels) — what is kept in the panel's spec as `source`, never a token:
//   { kind:'gsheet', spreadsheetId, gid, tab, sheetTitle, width, header:[…], columns:[{col, header, label, role, type, required, choices}],
//     status, titleCol, show:[col], links:[col], recent, boundAt }
// Roles: input (a person fills it in a new row — the panel's form), later (a person fills it on a row that is already there),
// status (the state of the work), info (filled by a program or another person), skip (not shown). The model proposes the
// roles from the header and the samples; the sheet's own facts have the last word: a column with formulas, a hidden
// column or one in a protected range is never an input, and a checkbox column is a checkbox.
import { colIndex, SheetError } from './gsheet.js'
import { L } from '../lang.js'

export const ROLES = new Set(['input', 'later', 'status', 'info', 'skip'])
export const TYPES = new Set(['text', 'longtext', 'checkbox', 'number', 'date', 'url', 'choice'])
export const TEXT_MAX = { text: 2000, longtext: 10000, url: 2000, choice: 200, date: 10 }
const clip = (s, n) => { const t = String(s ?? '').trim(); return t.length > n ? t.slice(0, n) : t }
const firstEmoji = (s) => { const t = String(s || '').trim(); const seg = typeof Intl?.Segmenter === 'function' ? [...new Intl.Segmenter().segment(t)][0]?.segment : t.slice(0, 2); return seg && !/[A-Za-z0-9가-힣]/.test(seg) ? seg : '📋' }

// facts: { spreadsheetId, sheetTitle, tab:{sheetId,title}, columns:[readFacts' columns] }; out: the model's answer
export function normalizeBinding(facts, out = {}) {
  const all = facts.columns || []
  const width = all.reduce((w, f, i) => (f.header ? i + 1 : w), 0)
  if (!width) throw new SheetError(422, 'sheet_no_header', L('시트의 첫 행에 머리글이 없어요. 첫 행에 열 이름을 적은 뒤 다시 요청해 주세요.', 'The first row of the sheet has no headers. Name the columns in the first row and ask again.'))
  const named = all.slice(0, width).filter((f) => f.header)
  const given = new Map()
  for (const c of Array.isArray(out.columns) ? out.columns : []) {
    const k = String(c?.col || '').trim().toUpperCase()
    if (named.some((f) => f.col === k) && !given.has(k)) given.set(k, c)
  }
  const columns = named.map((f) => {
    const g = given.get(f.col) || {}
    let role = ROLES.has(g.role) ? g.role : 'info'
    if (f.hidden) role = 'skip'
    if (role === 'input' && (f.formula || f.protected)) role = 'info'
    const type = f.checkbox ? 'checkbox' : f.choices?.length ? 'choice' : TYPES.has(g.type) && g.type !== 'checkbox' && g.type !== 'choice' ? g.type : 'text'
    return {
      col: f.col, header: f.header, label: clip(g.label || f.header, 40) || f.header, role, type,
      ...(role === 'input' && g.required === true && type !== 'checkbox' ? { required: true } : {}),
      ...(type === 'choice' ? { choices: f.choices } : {}),
    }
  })
  const shown = (k) => columns.find((c) => c.col === String(k || '').trim().toUpperCase() && c.role !== 'skip')?.col || null
  const status = shown(out.status)
  const titleCol = shown(out.titleCol) || columns.find((c) => c.role === 'input' && c.type !== 'checkbox')?.col || columns.find((c) => c.role !== 'skip')?.col || columns[0].col
  const list = (xs, n) => [...new Set((Array.isArray(xs) ? xs : []).map(shown).filter((c) => c && c !== titleCol))].slice(0, n)
  const recent = Math.min(10, Math.max(3, Math.trunc(Number(out.recent)) || 5))
  return {
    kind: 'gsheet', spreadsheetId: facts.spreadsheetId, gid: facts.tab.sheetId, tab: facts.tab.title, sheetTitle: clip(facts.sheetTitle, 200),
    width, header: all.slice(0, width).map((f) => f.header), columns, status, titleCol,
    show: list(out.show, 4), links: list(out.links, 4), recent, boundAt: new Date().toISOString(),
    title: clip(out.title, 40) || clip(facts.sheetTitle, 40) || L('시트 패널', 'Sheet panel'), icon: firstEmoji(out.icon),
  }
}

// What the panel's script sees of its binding (panel.sheet.info): no ids it would need to reach Google itself
export const publicSheet = (b) => (b?.kind === 'gsheet' ? {
  title: b.sheetTitle, tab: b.tab, columns: b.columns, status: b.status, titleCol: b.titleCol, show: b.show, links: b.links, recent: b.recent,
} : null)

// What 「패널 수정하기」 shows the model of a sheet panel: column letters, roles and types — none of the sheet's own words
// (headers, labels, choices, title, tab), which whoever edits the sheet writes. The code reads those at run time.
export const revisionSheet = (b) => (b?.kind === 'gsheet' ? {
  columns: (b.columns || []).map((c) => ({ col: c.col, role: c.role, type: c.type, ...(c.required ? { required: true } : {}) })),
  status: b.status || null, titleCol: b.titleCol, show: b.show || [], links: b.links || [], recent: b.recent,
} : null)

// The chat's word on a new sheet panel — counts only: it is kept as an answer the chat reads again later, so none of the
// sheet's own words go in it (the panel itself shows them)
export function madeText(b, { write } = {}) {
  const inputs = b.columns.filter((c) => c.role === 'input').length
  return L(
    `패널을 Home 에 올렸어요. Google 시트의 탭 하나를 내 Google 계정으로 바로 읽어요. Lite 에 따로 옮겨 두지 않아요.\n요약: ${b.status ? '상태 열의 값 별 건수와 ' : ''}최근 ${b.recent}건 · 열 ${b.columns.length}개 중 새 행 입력 칸 ${inputs}개${write ? '' : '\n행을 추가하려면 Google 연결에서 시트 쓰기 권한을 허용해야 해요. 패널의 「시트 쓰기 허용」을 누르면 Google 동의 화면이 열려요.'}\n패널 제목이나 「Google 시트에서 열기」를 누르면 Google 시트가 열려요.`,
    `I put the panel on Home. It reads a tab of the Google sheet with your own Google account. Nothing is copied into Lite.\nSummary: ${b.status ? 'counts by the status column and ' : ''}the latest ${b.recent} rows · ${inputs} of ${b.columns.length} columns in the new-row form${write ? '' : '\nTo add rows, allow sheet writing in your Google connection. "Allow sheet writing" on the panel opens the Google consent screen.'}\nThe panel's title or "Open in Google Sheets" opens the Google sheet.`)
}

const bad = (problems) => Object.assign(new SheetError(422, 'sheet_row_invalid', L(`이 행은 시트에 넣을 수 없어요: ${problems.join(' · ')}`, `This row can't go into the sheet: ${problems.join(' · ')}`)), { problems })

// A new row from the panel's values ({col or header: value}) → the row to append (A… up to the last input column; null =
// the cell is left as it is). Only input columns are written; anything else is refused, as are wrong types, a missing
// required value and a row with nothing typed in it.
export function buildRow(b, values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw bad([L('값이 없어요', 'no values')])
  const problems = []
  const inputs = b.columns.filter((c) => c.role === 'input')
  const got = new Map()
  for (const [k, v] of Object.entries(values)) {
    const c = b.columns.find((x) => x.col === String(k).trim().toUpperCase()) || b.columns.find((x) => x.header === String(k).trim())
    if (!c) { problems.push(L(`없는 열 「${clip(k, 40)}」`, `no column "${clip(k, 40)}"`)); continue }
    if (c.role !== 'input') { problems.push(L(`「${c.header}」은(는) 사람이 새 행에 적는 칸이 아니에요`, `"${c.header}" is not a column people fill in a new row`)); continue }
    got.set(c.col, v)
  }
  const row = []
  let typed = false
  for (const c of inputs) {
    const v = got.get(c.col)
    let out = null
    if (c.type === 'checkbox') {
      if (v === undefined || v === null || v === '') out = null
      else if (v === true || v === false) out = v
      else if (/^(true|false)$/i.test(String(v))) out = /^true$/i.test(String(v))
      else problems.push(L(`「${c.header}」은(는) 체크박스예요`, `"${c.header}" is a checkbox`))
    } else if (c.type === 'number') {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''))
        if (Number.isFinite(n)) { out = n; typed = true } else problems.push(L(`「${c.header}」은(는) 숫자예요`, `"${c.header}" is a number`))
      }
    } else if (v !== undefined && v !== null) {
      if (typeof v === 'object') { problems.push(L(`「${c.header}」 값이 글이 아니에요`, `"${c.header}" is not text`)); continue }
      const t = String(v).trim()
      if (t) {
        if (t.length > (TEXT_MAX[c.type] || TEXT_MAX.text)) problems.push(L(`「${c.header}」이(가) 너무 길어요`, `"${c.header}" is too long`))
        else if (c.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(t)) problems.push(L(`「${c.header}」은(는) 날짜(YYYY-MM-DD)예요`, `"${c.header}" is a date (YYYY-MM-DD)`))
        else if (c.type === 'url' && !/^https?:\/\/\S+$/i.test(t)) problems.push(L(`「${c.header}」은(는) 웹 주소예요`, `"${c.header}" is a web address`))
        else if (c.type === 'choice' && c.choices?.length && !c.choices.includes(t)) problems.push(L(`「${c.header}」은(는) ${c.choices.join(' · ')} 중 하나예요`, `"${c.header}" is one of ${c.choices.join(', ')}`))
        else { out = t; typed = true }
      }
    }
    if (c.required && (out === null || out === '')) problems.push(L(`「${c.header}」을(를) 적어 주세요`, `"${c.header}" is required`))
    row[colIndex(c.col)] = out
  }
  if (!problems.length && !typed) problems.push(L('적은 내용이 없어요', 'nothing was filled in'))
  if (problems.length) throw bad(problems)
  return Array.from({ length: row.length }, (_, i) => (row[i] === undefined ? null : row[i]))
}

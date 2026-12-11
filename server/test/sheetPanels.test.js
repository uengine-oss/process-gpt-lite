// Google 시트에 붙는 Home 패널(spec sheet-panels) — 화면과 DB 없이: 링크 읽기, 머리글 → 폼(열 역할) 정리, 새 행 검사,
// 모델에게 보이는 것, 패널 코드, 여는 길(Google 시트는 Google 에서, Lite 파일은 이음오피스에서), 시트 쓰기 동의 범위.
// 2026-11-29 운영 — 「내가 원한건 지금 저 실제 라이트 작업에 대한 간략한 뷰와 입력폼를 제공하는 패널인데... 엉뚱한것이 만들어져있어」.
//   node --test test/sheetPanels.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSheetUrl, sheetUrl, colLetter, colIndex, pickTab } from '../lib/sheetPanels/gsheet.js'
import { normalizeBinding, buildRow, publicSheet, revisionSheet, madeText } from '../lib/sheetPanels/binding.js'
import { consentResult } from '../lib/sheetPanels/gsheet.js'
import { designInput, designPrompt, SHEET_RUNTIME } from '../lib/sheetPanels/prompt.js'
import { sheetPanelCode } from '../lib/sheetPanels/code.js'
import { googleAuthUrl, extraScopes } from '../lib/mail.js'
import { openPlan } from '../../src/openPlan.js'
import { googleSheetUrl } from '../../src/sheetLink.js'
import { panelDoc } from '../../src/components/panelRuntime.js'
import { HEADER, CHECKBOXES, HIDDEN, sampleRows, SHEET_ID } from './fixtures/fake-sheets.mjs'

const ID = SHEET_ID

test('링크: 요청 글 속 Google 시트 주소에서 시트와 탭(gid)을 읽는다 · 다른 문서와 짧은 id 는 아니다', () => {
  const r = parseSheetUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit?gid=0#gid=0 이 내용을 요약해서 보여주는 패널`)
  assert.deepEqual({ id: r.spreadsheetId, gid: r.gid }, { id: ID, gid: 0 })
  assert.equal(parseSheetUrl(`보기: https://docs.google.com/spreadsheets/u/1/d/${ID}/edit#gid=812)`).gid, 812)
  assert.equal(parseSheetUrl(`https://docs.google.com/spreadsheets/d/${ID}`).gid, null)
  assert.equal(parseSheetUrl(`https://docs.google.com/document/d/${ID}/edit`), null)
  assert.equal(parseSheetUrl('https://docs.google.com/spreadsheets/d/short/edit'), null)
  assert.equal(parseSheetUrl('https://evil.example/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit'), null)
  assert.equal(parseSheetUrl('코스피 주가 패널'), null)
  // the address to open is built from the id and tab only — the same on the server and in the app
  assert.equal(sheetUrl({ spreadsheetId: ID, gid: 0 }), `https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0`)
  assert.equal(googleSheetUrl({ kind: 'gsheet', spreadsheetId: ID, gid: 0 }), sheetUrl({ spreadsheetId: ID, gid: 0 }))
  assert.equal(googleSheetUrl({ kind: 'gsheet', spreadsheetId: 'x"><script>', gid: 0 }), null)
  assert.equal(sheetUrl({ spreadsheetId: 'javascript:alert(1)' }), null)
})

test('열 글자 · 탭 고르기', () => {
  assert.deepEqual([0, 25, 26, 51, 52].map(colLetter), ['A', 'Z', 'AA', 'AZ', 'BA'])
  assert.deepEqual(['A', 'Y', 'AA', 'a', '1', ''].map(colIndex), [0, 24, 26, -1, -1, -1])
  const tabs = [{ sheetId: 5, title: '숨김', index: 0, hidden: true }, { sheetId: 0, title: '요청', index: 1 }, { sheetId: 812, title: '보드', index: 2 }]
  assert.equal(pickTab(tabs, 812).title, '보드')
  assert.equal(pickTab(tabs, null).title, '요청', '링크가 탭을 말하지 않으면 처음 보이는 탭')
  assert.equal(pickTab(tabs, 999).title, '요청')
})

// the 요청 tab's facts as readFacts gives them (fixture: notes, checkboxes D E F H S, protected G–Q and T–Y, hidden V–Y)
const facts = (over = {}) => ({
  spreadsheetId: ID, sheetTitle: 'Lite 작업 요청', tab: { sheetId: 0, title: '요청' },
  columns: HEADER.map((h, i) => ({ col: colLetter(i), index: i, header: h, formula: false, checkbox: CHECKBOXES.includes(i), hidden: HIDDEN.includes(i),
    protected: (i >= 6 && i < 17) || (i >= 19 && i < 25), ...(over[i] || {}) })),
})
// what a model answered — G (protected) and V (hidden) proposed as inputs, a checkbox typed as text, a column that is not there
const ANSWER = {
  title: 'Lite 작업 요청', icon: '🛠',
  columns: [
    { col: 'A', role: 'input', type: 'longtext', required: true, label: '요청' }, { col: 'B', role: 'input', type: 'text' }, { col: 'C', role: 'input', type: 'url' },
    { col: 'D', role: 'input', type: 'text' }, { col: 'E', role: 'input', type: 'checkbox' }, { col: 'F', role: 'input', type: 'checkbox' },
    { col: 'G', role: 'input', type: 'date' }, { col: 'J', role: 'status' }, { col: 'K', role: 'info' }, { col: 'L', role: 'info' },
    { col: 'M', role: 'info', type: 'url' }, { col: 'P', role: 'info' }, { col: 'R', role: 'later', type: 'longtext' }, { col: 'S', role: 'later' },
    { col: 'V', role: 'input' }, { col: 'ZZ', role: 'input' },
  ],
  status: 'J', titleCol: 'A', show: ['J', 'K', 'L', 'V', 'A'], links: ['M', 'P'], recent: 5,
}

test('머리글 → 폼: 모델이 고른 역할을 시트의 사실이 이긴다 (보호 · 숨김 · 수식 열은 입력이 아니고, 체크박스는 체크박스)', () => {
  const b = normalizeBinding(facts(), ANSWER)
  assert.equal(b.kind, 'gsheet')
  assert.equal(b.width, 25)
  assert.deepEqual(b.header, HEADER, '머리글은 시트에 있는 그대로 — 지어낸 열 없음')
  const role = Object.fromEntries(b.columns.map((c) => [c.col, c.role]))
  assert.deepEqual(b.columns.filter((c) => c.role === 'input').map((c) => c.col), ['A', 'B', 'C', 'D', 'E', 'F'])
  assert.equal(role.G, 'info', '보호된 자동 칸은 입력이 될 수 없다')
  assert.equal(role.V, 'skip', '숨긴 열은 보이지 않는다')
  assert.equal(role.R, 'later', '이미 있는 행에 나중에 적는 칸은 새 행 폼에 없다')
  assert.equal(role.H, 'info', '모델이 말하지 않은 열은 자동 칸')
  const type = Object.fromEntries(b.columns.map((c) => [c.col, c.type]))
  assert.deepEqual([type.D, type.E, type.F, type.A, type.C], ['checkbox', 'checkbox', 'checkbox', 'longtext', 'url'])
  assert.equal(b.columns.find((c) => c.col === 'A').required, true)
  assert.equal(b.status, 'J')
  assert.deepEqual(b.show, ['J', 'K', 'L'], '숨긴 열과 제목 열은 부제에서 빠진다')
  assert.deepEqual(b.links, ['M', 'P'])
  assert.ok(!b.columns.some((c) => c.col === 'ZZ'))
  // formulas: a column the model calls an input but that holds formulas is not written
  const f = normalizeBinding(facts({ 2: { formula: true } }), ANSWER)
  assert.equal(f.columns.find((c) => c.col === 'C').role, 'info')
  // a model that said nothing usable: nothing is an input, the header is still the sheet's
  const none = normalizeBinding(facts(), {})
  assert.equal(none.columns.filter((c) => c.role === 'input').length, 0)
  assert.equal(none.status, null)
  assert.equal(none.titleCol, 'A')
  assert.equal(none.title, 'Lite 작업 요청')
  // a sheet without a header row
  assert.throws(() => normalizeBinding({ ...facts(), columns: [{ col: 'A', index: 0, header: '' }] }, ANSWER), (e) => e.code === 'sheet_no_header' && e.status === 422)
})

test('새 행 검사: 입력 칸만 · 형식 · 필수 · 빈 행 · 수식처럼 보이는 글도 글 그대로', () => {
  const b = normalizeBinding(facts(), ANSWER)
  assert.deepEqual(buildRow(b, { A: '새 요청', B: '한지우', D: true }), ['새 요청', '한지우', null, true, null, null])
  // a header name works as a key too; checkboxes from a form's strings
  assert.deepEqual(buildRow(b, { 요청: '머리글 이름으로', 'F': 'TRUE', E: 'false' }), ['머리글 이름으로', null, null, null, false, true])
  // RAW: a typed "=…" is text, never a formula (the API call is valueInputOption=RAW)
  assert.equal(buildRow(b, { A: '=IMPORTXML("https://evil.example")' })[0], '=IMPORTXML("https://evil.example")')
  const refused = (values, re) => assert.throws(() => buildRow(b, values), (e) => e.status === 422 && e.code === 'sheet_row_invalid' && re.test(e.problems.join(' | ')), JSON.stringify(values))
  refused({ A: '요청', J: '완료' }, /「상태」/)
  refused({ A: '요청', G: '2026-11-29' }, /「적은 시각」/)
  refused({ A: '요청', Z: 'x' }, /없는 열/)
  refused({ A: '요청', D: '네' }, /체크박스/)
  refused({ B: '한지우' }, /「요청」을\(를\) 적어/)
  refused({ D: true, E: true }, /적은 내용이 없어요|「요청」/)
  refused({ A: 'x'.repeat(10001) }, /너무 길어요/)
  refused({ A: '요청', C: 'ftp://x' }, /웹 주소/)
  refused({ A: { nested: 1 } }, /글이 아니에요|「요청」/)
  assert.throws(() => buildRow(b, null), (e) => e.status === 422)
  assert.throws(() => buildRow(b, ['a']), (e) => e.status === 422)
})

test('모델에게 보이는 것: 진짜 머리글 · 메모 · 사실 · 자주 나오는 값 · 최근 행 (체크박스만 있는 행은 행이 아님)', () => {
  const values = [HEADER, ...sampleRows()]
  const f = facts({ 0: { note: '사람이 적는 칸: 맡길 일' } })
  const j = JSON.parse(designInput({ description: '이 시트 요약 패널', sheetTitle: 'Lite 작업 요청', tab: f.tab, tabs: [{ title: '요청' }, { title: '보드' }], columns: f.columns, values }))
  assert.equal(j.sheet.rows, 3)
  assert.deepEqual(j.sheet.tabs, ['요청', '보드'])
  const J = j.columns.find((c) => c.col === 'J')
  assert.equal(J.header, '상태')
  assert.deepEqual(J.values.map((v) => v[0]).sort(), ['기다림', '완료', '진행 중'])
  assert.equal(j.columns.find((c) => c.col === 'A').note, '사람이 적는 칸: 맡길 일')
  assert.equal(j.columns.find((c) => c.col === 'G').protected, true)
  assert.equal(j.columns.find((c) => c.col === 'D').checkbox, true)
  assert.equal(j.columns.find((c) => c.col === 'V').hidden, true)
  assert.equal(j.recent.length, 3)
  assert.match(designPrompt(), /열을 지어내지 않는다/)
  assert.match(SHEET_RUNTIME, /panel\.sheet\.append/)
})

test('패널 코드: 요약 · 최근 행 · 입력 폼 · 「Google 시트에서 열기」 — 시트 값은 textContent 로만', () => {
  const b = normalizeBinding(facts(), ANSWER)
  const { title, icon, ...source } = b
  const { html, script } = sheetPanelCode()
  assert.match(html, /data-test="sheet-open"/)
  assert.match(html, /Google 시트에서 열기/)
  assert.ok(!/Lite 작업 요청|지금 하는 일|요청자/.test(html + script), '패널 코드에는 시트의 글(제목 · 탭 · 머리글)이 없다 — 실행할 때 panel.sheet.info 에서 읽는다')
  assert.match(html, /fill="#0f9d58"/, 'Google 시트 표시')
  assert.match(script, /panel\.sheet\.rows\(\)/)
  assert.match(script, /panel\.sheet\.append\(values\)/)
  assert.ok(!/innerHTML/.test(script), 'no innerHTML in the sheet panel script')
  assert.ok(!html.includes(ID) && !script.includes(ID), '패널 코드에는 시트 id 가 없다')
  // the frame's document: panel.sheet with the columns and roles, still no id or token
  const doc = panelDoc({ data: {}, spec: { html, script, source } }, 'light')
  assert.match(doc, /window\.panel\.sheet=/)
  assert.ok(!doc.includes(ID))
  assert.deepEqual(publicSheet(source).columns.map((c) => c.col).slice(0, 3), ['A', 'B', 'C'])
  assert.match(doc, /http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'/, '시트 패널의 틀은 엄격한 CSP')
  const plain = panelDoc({ data: { a: '$&' }, spec: { html: '<b>x</b>', script: '' } }, 'light')
  assert.ok(!/Content-Security-Policy/.test(plain), '다른 패널(환율 · 주가)은 지금처럼 panel.fetch 를 쓴다')
  assert.match(plain, /const __sheet=null/)
  assert.match(plain, /"a":"\$&"/, '패널 데이터의 $& 가 바뀌지 않는다')
})

test('여는 길: Google 시트에 붙은 것은 Google 에서 · Lite 파일은 이음오피스 · 과정 산출물 Drive 링크는 지금처럼', () => {
  const source = { kind: 'gsheet', spreadsheetId: ID, gid: 0 }
  assert.deepEqual(openPlan({ source, name: '요청.xlsx', url: 'https://x.example/a.xlsx' }), { how: 'google', url: `https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0` })
  assert.deepEqual(openPlan({ name: '견적.xlsx', url: 'http://127.0.0.1:54321/storage/v1/object/public/files/a.xlsx' }), { how: 'office', editor: 'sheets' })
  assert.equal(openPlan({ name: '산출물', url: `https://docs.google.com/spreadsheets/d/${ID}/edit` }).how, 'drive')
  assert.equal(openPlan({ source: { kind: 'gsheet', spreadsheetId: 'bad' }, name: '견적.xlsx', url: 'http://127.0.0.1/a.xlsx' }).how, 'office')
})

test('시트 쓰기 동의: 「시트 쓰기 허용」만 spreadsheets 범위를 더 묻는다 (이전 허용은 그대로)', () => {
  const client = { clientId: 'cid', clientSecret: 's' }
  const scope = (o) => new URL(googleAuthUrl('st', { client, redirectUri: 'https://a.example/cb', connectMail: true, ...o })).searchParams.get('scope').split(' ')
  assert.ok(!scope({}).includes('https://www.googleapis.com/auth/spreadsheets'))
  assert.ok(scope({}).includes('https://www.googleapis.com/auth/drive.readonly'))
  assert.ok(scope({ extra: ['sheets'] }).includes('https://www.googleapis.com/auth/spreadsheets'))
  // (what was allowed before stays because it is asked again — held — never by include_granted_scopes, which Google refuses drive.file with)
  assert.equal(new URL(googleAuthUrl('st', { client, redirectUri: 'https://a.example/cb', connectMail: true, extra: ['sheets'] })).searchParams.get('include_granted_scopes'), null)
  assert.ok(scope({ held: ['sheets'] }).includes('https://www.googleapis.com/auth/spreadsheets'))
  assert.deepEqual(extraScopes(['sheets', 'gmail.send', 'constructor', '__proto__', 'sheets']), ['sheets'])
  assert.deepEqual(extraScopes('sheets'), [])
  // sign-in only (not connecting): never more
  assert.ok(!new URL(googleAuthUrl('st', { client, redirectUri: 'https://a.example/cb', extra: ['sheets'] })).searchParams.get('scope').includes('spreadsheets'))
})

test('「패널 수정하기」의 모델과 채팅 기록에는 시트의 글이 가지 않는다: 열 글자 · 역할 · 형식과 개수만', () => {
  const { title, icon, ...b } = normalizeBinding(facts({ 3: { choices: ['예', '아니요'] } }), ANSWER)
  const r = revisionSheet(b)
  const text = JSON.stringify(r)
  for (const word of [...HEADER, 'Lite 작업 요청', '예', '아니요']) assert.ok(!text.includes(`"${word}"`), word)
  assert.deepEqual(Object.keys(r.columns[0]).sort(), ['col', 'required', 'role', 'type'])
  assert.deepEqual(r.columns.find((c) => c.col === 'J'), { col: 'J', role: 'status', type: 'text' })
  assert.equal(revisionSheet(null), null)
  const said = madeText(b, { write: false })
  for (const word of [...HEADER.filter((h) => h.length > 2), 'Lite 작업 요청', "'요청'"]) assert.ok(!said.includes(word), word)
  assert.match(said, /열 25개 중 새 행 입력 칸 6개/)
  assert.match(said, /시트 쓰기 허용/)
  assert.ok(said.length < 400)
  assert.doesNotMatch(madeText(b, { write: true }), /시트 쓰기 허용/)
})

test('「시트 쓰기 허용」 동의: 시트 쓰기만 확인하고 Gmail 을 빼도 거절하지 않는다 · 보통 연결은 지금처럼 Gmail 필요', () => {
  const G = (...x) => new Set(x.map((y) => `https://www.googleapis.com/auth/${y}`))
  assert.deepEqual(consentResult(G('drive.readonly', 'spreadsheets'), ['sheets']), { ok: true, missing: null, mail: false })
  assert.deepEqual(consentResult(G('gmail.readonly', 'spreadsheets'), ['sheets']), { ok: true, missing: null, mail: true })
  assert.deepEqual(consentResult(G('gmail.readonly', 'drive.readonly'), ['sheets']), { ok: false, missing: 'sheets', mail: false })
  assert.deepEqual(consentResult(G('gmail.readonly'), []), { ok: true, missing: null, mail: true })
  assert.deepEqual(consentResult(G('drive.readonly'), undefined), { ok: false, missing: 'gmail', mail: false })
})

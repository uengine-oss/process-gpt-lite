// Google 연결은 로그인한 계정으로 한 번에 (2026-11-29, spec google-connect · sheet-panels) — 화면 · DB · 네트워크 없이.
// 사용자 「왜 구글 드라이브 연결이 SSO 연결로 바로 안되는 것인가?」(시트 패널이 「Sheets API off」 · 「Drive 404」로 실패한 화면):
// Lite 로그인(공유 Supabase 의 Google 로그인)은 누구인지만 주고 Drive · Sheets 토큰은 주지 않는다. 그래서 「Google 연결」은 따로
// 허락받되, 한 번 누르면 로그인한 계정이 Google 화면에 먼저 선택되게(login_hint) 하고, 연결된 계정이 로그인 계정과 다르면 그렇다고 말한다.
//   - login_hint: 「Google 연결(로그인한 계정으로)」(mode here)는 로그인 주소 · 시트 쓰기만 더할 때는 지금 연결된 계정(계정을 옮기지 않는다)
//   - 계정 비교: 대소문자 · 앞뒤 빈칸 무시, 모르는 주소는 「다른 계정」이 아님
//   - 돌아올 곳: 이 앱의 경로만(%-로 쓴 「..」도 아님), 주소에는 이메일 · 문장 없이 정해진 코드만, 화면은 코드마다 정해진 문장
//   - 거절: 404 · 403 + 다른 계정 → sheet_other_account(두 주소 · 다시 연결), Sheets · Drive API 꺼짐 → 회사 관리자의 GCP 설정
//   - 패널 코드: 연결이 답인 거절에는 「Google 연결(로그인한 계정으로)」 · 「로그인 계정으로 다시 연결」 단추
//   node --test test/googleAccount.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { otherAccount, otherAccountText, hintFor, backPath, backUrl, CONNECT_ERRORS, errorCodeOf, noAddress } from '../lib/googleAccount.js'
import { googleErrorText } from '../../src/googleBackWords.js'
import { sheetFail } from '../lib/sheetPanels/gsheet.js'
import { googleAuthUrl, extraScopes } from '../lib/mail.js'
import { driveRefusal } from '../lib/google.js'
import { sheetPanelCode } from '../lib/sheetPanels/code.js'
import { STATE_MS } from '../lib/googleConnect.js'

const LOGIN = 'Jiwoo.Han@Example.test'
const OTHER = 'jiwoo.home@example.test'
const client = { clientId: 'cid', clientSecret: 's' }
const consent = (mode, scopes = [], connected = '') => {
  const extra = extraScopes(scopes)
  const hint = hintFor({ mode, loginEmail: LOGIN, connected, extra })
  return new URL(googleAuthUrl('st', { client, redirectUri: 'https://a.example/cb', connectMail: true, hint, extra })).searchParams
}

test('GS-01 「Google 연결(로그인한 계정으로)」은 로그인 주소를 login_hint 로 · 범위는 지금 그대로(drive.readonly), 시트 쓰기는 쓸 때만 · 시트 쓰기는 지금 연결된 계정을', () => {
  const p = consent('here')
  assert.equal(p.get('login_hint'), LOGIN)
  const scope = p.get('scope').split(' ')
  assert.ok(scope.includes('https://www.googleapis.com/auth/drive.readonly'))
  assert.ok(scope.includes('https://www.googleapis.com/auth/gmail.readonly'))
  assert.ok(!scope.includes('https://www.googleapis.com/auth/spreadsheets'), '읽기에는 시트 쓰기를 묻지 않는다')
  // 「시트 쓰기 허용」: the account already connected (the sheet was read with it) — adding a scope never moves the connection
  const w = consent('here', ['sheets'], OTHER)
  assert.equal(w.get('login_hint'), OTHER)
  assert.equal(consent('here', ['sheets'], '').get('login_hint'), LOGIN, '연결이 없으면 로그인 주소')
  assert.ok(w.get('scope').split(' ').includes('https://www.googleapis.com/auth/spreadsheets'))
  // (never include_granted_scopes: Google folds an earlier youtube.readonly into the request and refuses drive.file with it — change
  // drive-sync-consent-scope)
  assert.equal(w.get('include_granted_scopes'), null)
  // the other ways as before: the server browser / phone offer the signed-in address; adding a scope there offers the connected one
  assert.equal(consent('browser').get('login_hint'), LOGIN)
  assert.equal(consent('phone').get('login_hint'), LOGIN)
  assert.equal(consent('phone', ['sheets'], OTHER).get('login_hint'), OTHER)
  assert.equal(consent('phone', ['sheets'], '').get('login_hint'), LOGIN)
  assert.equal(STATE_MS.here, STATE_MS.phone)
})

test('GS-02 다른 계정: 대소문자 · 빈칸은 같은 계정 · 모르는 주소는 다른 계정이 아니다 · 문장에 두 주소와 할 일', () => {
  assert.equal(otherAccount(' jiwoo.han@example.test ', LOGIN), false)
  assert.equal(otherAccount(OTHER, LOGIN), true)
  assert.equal(otherAccount('', LOGIN), false)
  assert.equal(otherAccount(OTHER, ''), false)
  assert.equal(otherAccount(undefined, null), false)
  const t = otherAccountText(OTHER, LOGIN)
  assert.ok(t.includes(OTHER) && t.includes(LOGIN))
  assert.match(t, /이 로그인 계정\(.+\)과 달라요 — 시트가 로그인 계정 것이면 로그인 계정으로 다시 연결하세요/)
  assert.match(otherAccountText(OTHER, LOGIN, 'file'), /파일이 로그인 계정 것이면/)
})

test('GS-03 돌아올 곳: 시작한 화면의 경로(이 앱 안)만 · 아니면 설정 › 계정 · 주소에는 이메일이 없다', () => {
  assert.equal(backPath('/chat'), '/chat')
  assert.equal(backPath('/projects/p/inst-12_a.b'), '/projects/p/inst-12_a.b')
  for (const bad of ['//evil.example', 'https://evil.example/x', '/a?b=1', '/a#b', '/\\evil', '/../x', 'chat', '', null, 42, '/한글',
    '/%2e%2e/x', '/a/%2E%2E', '/.%2e/x', '/%2F%2Fevil.example', '/%5cevil', '/%zz', '/a%00b']) assert.equal(backPath(bad), '/settings/accounts', String(bad))
  assert.equal(backPath('/projects/p/%ED%95%9C'), '/projects/p/%ED%95%9C', '글자를 %-로 쓴 경로는 그대로')
  const base = 'https://uengine.process-gpt.io/lite'
  assert.equal(backUrl({ mode: 'here', base, back: '/chat' }), `${base}/chat?google=connected`)
  assert.equal(backUrl({ mode: 'here', base, back: '//evil.example' }), `${base}/settings/accounts?google=connected`)
  assert.equal(backUrl({ mode: 'phone', base, back: '/chat' }), `${base}/settings/accounts?google=connected`, '휴대폰에서 연결은 지금처럼 설정 › 계정')
  assert.equal(backUrl({ mode: 'here', base, back: '/chat' }, { error: 'denied' }), `${base}/chat?google_error=denied`)
  assert.equal(backUrl({ mode: 'here', base, back: '/chat' }, { error: 'Google에서 허용하지 않았어요.' }), `${base}/chat?google_error=failed`, '문장은 싣지 않는다 — 코드만')
  assert.equal(backUrl({ mode: 'phone', base }, { error: 'consent_other_account' }), `${base}/settings/accounts?google_error=consent_other_account`)
})

test('GS-07 돌아온 화면의 말: 정해진 코드마다 정해진 문장 · 모르는 값은 아무 말도 없다 · 기록의 말에서 주소를 뺀다', () => {
  for (const code of CONNECT_ERRORS) assert.ok(googleErrorText(code), code)
  for (const v of ['<b>속임</b> 여기에 비밀번호를 적으세요', 'constructor', '__proto__', 'toString', '', undefined, ['denied']]) assert.equal(googleErrorText(v), '', String(v))
  assert.equal(errorCodeOf(Object.assign(new Error('x'), { code: 'consent_other_account' })), 'consent_other_account')
  assert.equal(errorCodeOf(Object.assign(new Error('x'), { code: 'EACCES' })), 'failed')
  assert.equal(errorCodeOf(null), 'failed')
  assert.equal(noAddress(`다른 Google 계정(${OTHER})으로 — ${LOGIN} 끝`), '다른 Google 계정([address])으로 — [address] 끝')
})

test('GS-04 시트 거절: 404 · 403 + 다른 계정은 sheet_other_account(두 주소 · 다시 연결) · Sheets API 꺼짐은 회사 관리자의 Google Cloud 설정', () => {
  const gone = sheetFail('sheet_other_account', { email: OTHER, loginEmail: LOGIN })
  assert.equal(gone.status, 404)
  assert.equal(gone.code, 'sheet_other_account')
  assert.match(gone.message, /^시트를 찾지 못했어요\. 연결된 Google 계정\(jiwoo\.home@example\.test\)이 로그인 계정\(Jiwoo\.Han@Example\.test\)과 달라요 — 시트가 로그인 계정 것이면 로그인 계정으로 다시 연결하세요\.$/)
  const hidden = sheetFail('sheet_other_account', { email: OTHER, loginEmail: LOGIN, found: true, status: 403 })
  assert.equal(hidden.status, 403)
  assert.match(hidden.message, /^이 시트를 볼 권한이 없어요\. 연결된 Google 계정/)
  // the same account: as before, no word about another account
  assert.doesNotMatch(sheetFail('sheet_not_found', { email: LOGIN }).message, /로그인 계정/)
  assert.doesNotMatch(sheetFail('sheet_no_access', { email: LOGIN }).message, /로그인 계정/)
  assert.doesNotMatch(sheetFail('sheet_no_edit', { email: LOGIN, loginEmail: LOGIN, other: false }).message, /로그인 계정/)
  assert.match(sheetFail('sheet_no_edit', { email: OTHER, loginEmail: LOGIN, other: true }).message, /볼 수는 있지만 고칠 수는 없어요.*로그인 계정으로 다시 연결하세요/)
  const off = sheetFail('sheets_api_off')
  assert.equal(off.status, 409)
  assert.match(off.message, /Google Sheets API 가 꺼져 있어요/)
  assert.match(off.message, /회사 관리자의 Google Cloud 설정/)
  assert.match(off.message, /다시 연결해도 바뀌지 않아요/)
  assert.doesNotMatch(off.message, /projects\/|\d{6,}/, '프로젝트 번호 같은 것을 짐작해 넣지 않는다')
  // not connected: the one tap, and why signing in is not enough
  const nc = sheetFail('google_not_connected')
  assert.match(nc.message, /구글 연결이 필요해요/)
  assert.match(nc.message, /「Google 연결\(로그인한 계정으로\)」/)
})

test('GS-05 Drive 거절: 404 · 403(범위 부족이 아닌) + 다른 계정은 두 주소 · Drive API 꺼짐은 회사 관리자의 설정 · 같은 계정이면 그대로', () => {
  const e404 = Object.assign(new Error('Google 404: File not found: 1AbC.'), { googleStatus: 404, googleReasons: ['notFound'] })
  const r = driveRefusal(e404, { connected: OTHER, login: LOGIN })
  assert.equal(r.code, 'drive_other_account')
  assert.match(r.message, /^Google 404: File not found: 1AbC\. — 연결된 Google 계정\(jiwoo\.home@example\.test\)이 로그인 계정\(Jiwoo\.Han@Example\.test\)과 달라요 — 파일이 로그인 계정 것이면/)
  assert.equal(driveRefusal(e404, { connected: LOGIN.toLowerCase(), login: LOGIN }), e404, '같은 계정이면 그대로')
  assert.equal(driveRefusal(e404, { connected: OTHER, login: '' }), e404, '로그인 주소를 모르면 그대로')
  const e403 = Object.assign(new Error('Google 403: The user does not have sufficient permissions for this file.'), { googleStatus: 403, googleReasons: ['insufficientFilePermissions'] })
  assert.equal(driveRefusal(e403, { connected: OTHER, login: LOGIN }).code, 'drive_other_account')
  const scope = Object.assign(new Error('Google 403: Request had insufficient authentication scopes.'), { googleStatus: 403, googleReasons: ['ACCESS_TOKEN_SCOPE_INSUFFICIENT'] })
  assert.equal(driveRefusal(scope, { connected: OTHER, login: LOGIN }), scope, '범위 부족은 계정 탓이 아니다')
  const off = Object.assign(new Error('Google 403: Google Drive API has not been used in project 123456 before or it is disabled.'), { googleStatus: 403, googleReasons: ['SERVICE_DISABLED'] })
  const o = driveRefusal(off, { connected: OTHER, login: LOGIN })
  assert.equal(o.code, 'drive_api_off')
  assert.match(o.message, /회사 관리자의 Google Cloud 설정/)
  assert.doesNotMatch(o.message, /123456/, '프로젝트 번호를 옮기지 않는다')
})

// a DOM just big enough for the sheet panel's script (lib/sheetPanels/code.js BODY)
function fakeDom() {
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.className = ''; this.hidden = false; this._text = '' }
    set textContent(v) { this._text = String(v); this.children = [] }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join('') }
    appendChild(c) { this.children.push(c); return c }
    querySelector() { return null }
    reset() {}
    all() { return [this, ...this.children.flatMap((c) => c.all())] }
  }
  const ids = Object.fromEntries(['#sp-sum', '#sp-list', '#sp-note', '#sp-form', '#sp-add', '#sp-open-label', '#sp-open'].map((k) => [k, new El('div')]))
  return { ids, document: { createElement: (t) => new El(t) }, $: (s) => ids[s] }
}
async function runPanel(code) {
  const { html, script } = sheetPanelCode()
  assert.ok(html)
  const dom = fakeDom()
  let connects = 0, allows = 0
  const panel = { open() {}, sheet: {
    info: { title: '시트', tab: '탭', columns: [], status: null, titleCol: 'A', show: [], links: [], recent: 5 },
    rows: () => Promise.reject(Object.assign(new Error(`거절 ${code}`), { code })),
    connect: () => { connects++; return Promise.resolve(true) }, allowWrite: () => { allows++; return Promise.resolve(true) }, open() {},
  } }
  new Function('panel', '$', 'document', script)(panel, dom.$, dom.document)
  await new Promise((r) => setTimeout(r, 0))
  const note = dom.ids['#sp-note']
  const btn = note.all().find((e) => e.tag === 'button')
  return { text: note.textContent, btn, click: () => btn?.onclick(), counts: () => ({ connects, allows }) }
}

test('GS-06 패널: 연결이 답인 거절에는 「Google 연결(로그인한 계정으로)」 · 다른 계정에는 「로그인 계정으로 다시 연결」 · API 꺼짐에는 단추 없음', async () => {
  for (const code of ['google_not_connected', 'google_expired', 'sheet_read_scope']) {
    const r = await runPanel(code)
    assert.equal(r.btn?.dataset.test, 'sheet-connect', code)
    assert.match(r.text, /Google 연결\(로그인한 계정으로\)/)
    r.click()
    assert.deepEqual(r.counts(), { connects: 1, allows: 0 })
  }
  const other = await runPanel('sheet_other_account')
  assert.equal(other.btn?.dataset.test, 'sheet-connect')
  assert.match(other.text, /로그인 계정으로 다시 연결/)
  const write = await runPanel('sheet_write_scope')
  assert.equal(write.btn?.dataset.test, 'sheet-allow-write')
  write.click()
  assert.deepEqual(write.counts(), { connects: 0, allows: 1 })
  const off = await runPanel('sheets_api_off')
  assert.equal(off.btn, undefined, '회사 관리자의 설정: 다시 연결 단추를 내밀지 않는다')
  assert.match(off.text, /거절 sheets_api_off/)
})

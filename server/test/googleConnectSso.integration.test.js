// Google 연결은 로그인한 계정으로 한 번에 (2026-11-29, spec google-connect · sheet-panels) — 실제 DB · 보관함 · 실제 Express 라우트
// (연결 · 콜백 routes/googleConnect.js 를 server/index.js 와 똑같이 붙이고, 로그인만 헤더 대역 · 서버 브라우저 · 메일 읽기 같은 곁일은
// 기록만 하는 대역), Google OAuth 는 가짜(fixtures/fake-google.mjs, 127.0.0.1), Sheets API · Drive · 모델은 가짜 fetch
// (fixtures/fake-sheets.mjs). 사람 이름 · 주소 · 시트는 지어낸 것이다. server/index.js 는 불러오지 않는다.
//   GS-I-01 로그인한 계정으로 연결: 동의 화면에 login_hint = 로그인 주소 → 같은 계정이면 경고 없음 · 시작한 화면으로 302 · 메일함
//   GS-I-02 다른 계정을 고르면: 연결은 남기고 상태가 두 주소로 말한다 · 시트 404/403 → sheet_other_account · 읽던 패널도 ·
//           로그인 계정으로 다시 연결하면 경고가 사라지고 메일함도 로그인 계정으로
//   GS-I-03 Sheets API 꺼짐 → sheets_api_off(회사 관리자의 Google Cloud 설정) · 패널을 만들지 않는다
//   GS-I-04 「시트 쓰기 허용」: 지금 연결된 계정을 먼저 · 다른 계정(로그인 계정이어도)으로 돌아오면 연결 · 메일함 그대로, 코드만
//   GS-I-05 돌아가는 곳과 말: 거절 → google_error=<코드> · 다른 브라우저 · 두 번 · 이상한 경로 · 휴대폰에서 연결, 주소에 이메일 없음
//   GS-I-06 앞의 갱신 토큰은 같은 계정일 때만 이어 쓴다
//   GS-I-07 Drive 도구: 다른 계정의 404 는 두 주소와 함께 · 연결이 없으면 「Google 연결(로그인한 계정으로)」
//   GS-I-09 Drive 에 올리기: 올리기 범위가 없는 연결은 채팅에 「Drive 에 올리기 허용」 단추(한 번만) · 허용하면 연결된 계정 그대로 범위만 더해지고
//           그 사람의 Drive 에 올라간다 · 연결이 없으면 「Google 연결(로그인한 계정으로)」 단추 (2026-11-30)
//   GS-I-10 YouTube 읽기를 허용한 연결에서 「Drive 에 올리기 허용」(2026-12-11, change drive-sync-consent-scope): Google 이 받는 동의(openid email
//           drive.file, include_granted_scopes 없음) · 따로 된 연결 · 기본 연결 그대로 · 같은 계정 다시 연결은 시트 쓰기를 직접 · 다른 계정 ·
//           계정 옮김과 돌아옴 · 거두어짐(invalid_grant) · 보관함에서 지움 · 기본 연결 없음 409 · 다른 권한과 함께 · 서버 브라우저 400
//   GS-I-08 로그에 주소가 없다
// Run: node --test --test-concurrency=1 --test-timeout=180000 test/googleConnectSso.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fakeSheets, SHEET_ID } from './fixtures/fake-sheets.mjs'
import { startFakeGoogle } from './fixtures/fake-google.mjs'

const PUBLIC = 'http://localhost:5199'
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-gsso-test-'))
const kek = crypto.randomBytes(32)
const kid = crypto.createHash('sha256').update(kek).digest('hex').slice(0, 12)
fs.writeFileSync(path.join(tmp, 'keyring.json'), JSON.stringify({ current: kid, keys: [{ id: kid, key: kek.toString('base64') }] }), { mode: 0o600 })
const clients = {}
const google = await startFakeGoogle({ clients })
Object.assign(process.env, google.env, {
  PRO_VAULT_KEYRING: path.join(tmp, 'keyring.json'), PRO_FOLDERS_ROOT: path.join(tmp, 'folders'), PRO_BACKGROUND: '0', PRO_TENANT_ID: 'localhost',
  PRO_PUBLIC_URL: PUBLIC, PRO_TENANT_HOSTS: '', PRO_TENANT_FROM_HEADER: '0',
  PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_MODEL: 'fake-model', PRO_LLM_FAST_MODEL: 'fake-model',
  PRO_GOOGLE_SHEETS_URL: 'https://sheets.fake-google.example/v4', GOOGLE_CLIENT_ID: 'cid-gsso-test', GOOGLE_CLIENT_SECRET: 'secret-gsso-test',
  // (Drive is this file's own stand-in below — the fake Google's Drive (its env since artifacts-drive-sync) is not the one these tests read)
  PRO_GOOGLE_DRIVE_URL: 'https://www.googleapis.com/drive/v3', PRO_GOOGLE_DRIVE_UPLOAD_URL: 'https://www.googleapis.com/upload/drive/v3',
})
delete process.env.PRO_VAULT_KEK

// everything printed while this runs: no address may be in it (GS-I-08)
const printed = []
for (const k of ['log', 'warn', 'error', 'info']) {
  const orig = console[k].bind(console)
  console[k] = (...a) => { printed.push(a.map(String).join(' ')); orig(...a) }
}

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1').then(() => true, () => false)
const vault = await import('../lib/vault.js')
const { CONNECT_ERRORS } = await import('../lib/googleAccount.js')
const { saveGoogleConsent } = await import('../lib/sheetPanels/gsheet.js')
const { clientFor } = await import('../lib/googleClient.js')

// ---------- the fakes ----------
const sheets = fakeSheets()
const S = sheets.state.sheets[SHEET_ID]
const URL0 = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=0#gid=0`
const GONE = 'https://docs.google.com/spreadsheets/d/1GoneGoneGoneGoneGoneGoneGone0123456789/edit'
const ANSWER = {
  title: 'Lite 작업 요청', icon: '🛠',
  columns: [{ col: 'A', role: 'input', type: 'longtext', required: true }, { col: 'B', role: 'input' }, { col: 'J', role: 'status' }, { col: 'K', role: 'info' }],
  status: 'J', titleCol: 'A', show: ['J', 'K'], links: [], recent: 5,
}
const llm = { design: 0 }
const drive = { calls: [], uploads: [] }
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (u.startsWith(config.google.sheetsUrl)) return sheets.handle(u, init)
  // (uploads: the person's own Drive takes the file — GS-I-09)
  if (u.startsWith('https://www.googleapis.com/upload/drive/v3/')) {
    drive.uploads.push({ url: u, auth: init.headers?.Authorization })
    return Response.json({ id: 'up-1', name: '회의 요약.txt', mimeType: 'text/plain', webViewLink: 'https://drive.google.com/file/d/up-1/view', size: '12' })
  }
  if (u.startsWith('https://www.googleapis.com/drive/v3/')) {
    drive.calls.push(u)
    return Response.json({ error: { code: 404, message: 'File not found: 1DriveFileOfTheSignedInAccount.', errors: [{ reason: 'notFound', domain: 'global' }] } }, { status: 404 })
  }
  if (u.startsWith(config.llm.baseUrl)) {
    const b = JSON.parse(init.body || '{}')
    if (/Google 시트에 붙는 Home 패널/.test(b.messages?.[0]?.content || '')) llm.design++
    return Response.json({ choices: [{ message: { role: 'assistant', content: JSON.stringify(ANSWER) }, finish_reason: 'stop' }] })
  }
  if (/\/servers$|\/bindings$/.test(u)) return Response.json([])
  return real(url, init)
}

// ---------- people ----------
const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  for (const u of users) {
    await q('delete from pro_panels where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    for (const t of ['pro_mail_accounts', 'pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
  }
  await pool.end()
  globalThis.fetch = real
  await google.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})
async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `gsso-${id.slice(0, 8)}@example.test`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,'localhost')`, [id, u.email, name])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  return u
}
const secOf = (u) => vault.getSecret(u.id, 'oauth', config.google.vaultSite)
const mailboxOf = async (u) => (await q('select provider, address from pro_mail_accounts where user_id=$1', [u.id]))[0] || null

// ---------- the app: the routes as server/index.js mounts them, its side effects recorded ----------
const side = { connected: [], onboard: [], polls: [] }
let origin = null
async function app() {
  if (origin) return origin
  const express = (await import('express')).default
  const { googleConnectRoutes } = await import('../routes/googleConnect.js')
  const { googleAccountRoutes } = await import('../routes/googleAccount.js')
  const { sheetPanelRoutes } = await import('../routes/sheetPanels.js')
  const { panelAppRoutes } = await import('../routes/panelApps.js')
  const a = express()
  a.use(express.json({ limit: '2mb' }))
  const auth = (req, res, next) => {
    const me = users.find((x) => x.id === req.headers['x-test-user'])
    if (!me) return res.status(401).json({ error: 'unauthorized' })
    req.user = { id: me.id, email: me.email, name: me.name }; req.session = { access_token: 'test-token' }; req.lang = 'ko'; next()
  }
  const browser = {
    browserBusy: () => null,
    connectGoogle: async () => { throw Object.assign(new Error('no server browser in this test'), { status: 503 }) },
    googleConnected: (userId, result) => { side.connected.push({ userId, ...result }); return false },
  }
  a.use('/api', googleConnectRoutes({
    auth, browser, mainThread: async () => ({ id: 'thread' }), finishLogin: async () => { throw new Error('no sign-in here') }, rememberGooglePicture: async () => {},
    ensureHubBinding: async () => ({}), onboardConnected: async (userId) => { side.onboard.push(userId) }, fromAgentBrowser: () => false,
    pollMail: async (userId) => { side.polls.push(userId) },
  }))
  a.use('/api', googleAccountRoutes(auth))
  a.use('/api', panelAppRoutes(auth))
  a.use('/api', sheetPanelRoutes(auth))
  const s = await new Promise((ok) => { const x = a.listen(0, '127.0.0.1', () => ok(x)) })
  closers.push(() => s.close())
  origin = `http://127.0.0.1:${s.address().port}`
  // the company client the routes use: the fake Google knows its secret
  const client = await clientFor()
  clients[client.clientId] = client.clientSecret
  return origin
}
async function call(u, method, p, body, headers = {}) {
  const r = await real(`${await app()}/api${p}`, { method, redirect: 'manual', headers: { ...(u ? { 'x-test-user': u.id } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json, text, headers: r.headers }
}

// The person presses the button (POST /api/auth/google/connect), the consent screen opens, they approve as `as` on the fake Google, and
// the browser comes back to the callback with its state cookie (the callback is on this test's server: Google sends it to the public
// address, the same path) → where the page is sent, as the browser would be
async function connectVia(u, { mode = 'here', scopes = [], as = u.email, back = '/chat', deny = false, cookie = true } = {}) {
  const r = await call(u, 'POST', '/auth/google/connect', { mode, origin: PUBLIC, back, ...(scopes.length ? { scopes } : {}) }, { origin: PUBLIC })
  assert.equal(r.status, 200, r.text)
  const state = /pgpt-oauth-state=([^;]+)/.exec(r.headers.get('set-cookie') || '')?.[1]
  assert.ok(state, 'the state cookie is set on this browser')
  // the consent screen opens (the fake keeps what it was asked) — or Google's 400 for scopes it does not take together
  const shown = await real(r.body.url)
  const asked = google.log.auth.at(-1)
  if (shown.status !== 200) return { asked, consent: shown.status, page: await shown.text() }
  google.state.deny = deny
  const to = new URL(await google.approve(r.body.url, as))
  google.state.deny = false
  assert.equal(`${to.origin}${to.pathname}`, `${PUBLIC}/api/auth/google/callback`)
  const callback = `/auth/google/callback${to.search}`
  const cb = await call(null, 'GET', callback, null, cookie ? { cookie: `pgpt-oauth-state=${state}` } : {})
  // this connection's token is what the fake Sheets API answers
  const sec = await secOf(u)
  if (sec?.access_token) sheets.state.tokens[sec.access_token] = { email: sec.username, scopes: String(sec.scope || '').split(' ') }
  return { asked, consent: shown.status, url: r.body.url, status: cb.status, location: cb.headers.get('location'), text: cb.text, cleared: /pgpt-oauth-state=;/.test(cb.headers.get('set-cookie') || ''), callback, state }
}
const panelsOf = async (u) => (await q('select count(*)::int n from pro_panels where user_id=$1', [u.id])).at(0).n
const errorOf = (location) => new URL(location).searchParams.get('google_error')

test('GS-I-01 「Google 연결(로그인한 계정으로)」: 동의 화면에 login_hint = 로그인 주소 · 같은 계정이면 경고 없음 · 시작한 화면으로 돌아간다', { skip: !db }, async () => {
  const u = await person('한지우')
  const before = await call(u, 'GET', '/auth/google/status')
  assert.equal(before.status, 200, before.text)
  assert.deepEqual([before.body.connected, before.body.other, before.body.loginEmail, before.body.notice, before.body.enabled], [false, false, u.email, '', true])
  const r = await connectVia(u)
  assert.equal(r.asked.login_hint, u.email, 'Google 화면이 로그인한 계정을 먼저 고른다')
  assert.ok(r.asked.scope.split(' ').includes('https://www.googleapis.com/auth/drive.readonly'))
  assert.ok(!r.asked.scope.split(' ').includes('https://www.googleapis.com/auth/spreadsheets'), '읽기만이면 시트 쓰기를 묻지 않는다')
  assert.equal(r.status, 302, r.text)
  assert.equal(r.location, `${PUBLIC}/chat?google=connected`, '시작한 화면으로')
  assert.ok(r.cleared, '상태 쿠키는 지운다')
  assert.deepEqual(await mailboxOf(u), { provider: 'gmail', address: u.email })
  const said = side.connected.filter((x) => x.userId === u.id).at(-1)
  assert.deepEqual([said.ok, said.via, said.other], [true, 'here', false])
  const s = await call(u, 'GET', '/auth/google/status')
  assert.deepEqual([s.body.connected, s.body.email, s.body.other, s.body.notice, s.body.read, s.body.write], [true, u.email, false, '', true, false])
  assert.ok(!/access_token|refresh_token/.test(s.text), '토큰은 내보내지 않는다')
  // reading a sheet of this very account: no word about another account
  S.readers.add(u.email)
  const made = await call(u, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(made.status, 200, made.text)
  const gone = await call(u, 'POST', '/panel-apps', { description: `${GONE} 요약` })
  assert.equal(gone.body.code, 'sheet_not_found')
  assert.doesNotMatch(gone.body.error, /로그인 계정/)
})

let v = null
test('GS-I-02 다른 Google 계정을 고르면: 연결은 남기고 두 주소로 말한다 · 시트 404/403 → sheet_other_account · 다시 연결하면 경고가 사라진다', { skip: !db }, async () => {
  v = await person('서민재')
  await connectVia(v)
  S.readers.add(v.email)
  const made = await call(v, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(made.status, 200, made.text)
  const panel = made.body.panel
  // connected again, this time picking a home account on Google's screen
  const home = 'minjae.home@example.test'
  const r = await connectVia(v, { as: home, back: '/settings/accounts' })
  assert.equal(r.asked.login_hint, v.email)
  assert.equal(r.location, `${PUBLIC}/settings/accounts?google=connected`, '연결은 남긴다')
  assert.ok(!r.location.includes('@'), '돌아가는 주소에 이메일이 없다')
  assert.equal(side.connected.filter((x) => x.userId === v.id).at(-1).other, true, '서버 브라우저 카드에도 다르다고 전한다')
  assert.equal((await secOf(v)).username, home)
  const s = await call(v, 'GET', '/auth/google/status')
  assert.deepEqual([s.body.connected, s.body.email, s.body.loginEmail, s.body.other], [true, home, v.email, true])
  assert.equal(s.body.notice, `연결된 Google 계정(${home})이 로그인 계정(${v.email})과 달라요 — 시트가 로그인 계정 것이면 로그인 계정으로 다시 연결하세요.`)
  // the sheet is the signed-in account's: Google answers the home account 403, and a link it can't see 404
  const d0 = llm.design
  const hidden = await call(v, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(hidden.status, 403, hidden.text)
  assert.equal(hidden.body.code, 'sheet_other_account')
  assert.match(hidden.body.error, /^이 시트를 볼 권한이 없어요\. 연결된 Google 계정\(minjae\.home@example\.test\)이 로그인 계정\(gsso-[0-9a-f]{8}@example\.test\)과 달라요 — 시트가 로그인 계정 것이면 로그인 계정으로 다시 연결하세요\.$/)
  const gone = await call(v, 'POST', '/panel-apps', { description: `${GONE} 요약` })
  assert.equal(gone.status, 404, gone.text)
  assert.equal(gone.body.code, 'sheet_other_account')
  assert.match(gone.body.error, /^시트를 찾지 못했어요\. 연결된 Google 계정\(minjae\.home@example\.test\)이 로그인 계정/)
  assert.equal(llm.design, d0, '읽지 못한 시트로는 설계를 묻지 않는다')
  assert.equal(await panelsOf(v), 1, '새 패널을 만들지 않는다')
  const rows = await call(v, 'GET', `/panels/${panel.id}/sheet`)
  assert.equal(rows.status, 403, rows.text)
  assert.equal(rows.body.code, 'sheet_other_account', '읽던 패널도 같은 말')
  // 「로그인 계정으로 다시 연결」 (a full connection, confirmed on the screen): the warning is gone, the mailbox moves with it
  const again = await connectVia(v)
  assert.equal(again.location, `${PUBLIC}/chat?google=connected`)
  const s2 = await call(v, 'GET', '/auth/google/status')
  assert.deepEqual([s2.body.email, s2.body.other, s2.body.notice], [v.email, false, ''])
  assert.deepEqual(await mailboxOf(v), { provider: 'gmail', address: v.email })
  const ok = await call(v, 'GET', `/panels/${panel.id}/sheet`)
  assert.equal(ok.status, 200, ok.text)
})

test('GS-I-03 Sheets API 가 꺼져 있으면: 회사 관리자의 Google Cloud 설정이라고 말하고(짐작 없이) 패널을 만들지 않는다', { skip: !db }, async () => {
  const u = await person('오태윤')
  await connectVia(u)
  S.readers.add(u.email)
  sheets.state.apiOff = true
  try {
    const r = await call(u, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
    assert.equal(r.status, 409, r.text)
    assert.equal(r.body.code, 'sheets_api_off')
    assert.match(r.body.error, /회사 관리자의 Google Cloud 설정/)
    assert.match(r.body.error, /다시 연결해도 바뀌지 않아요/)
    assert.doesNotMatch(r.body.error, /000000000000|projects\//, 'Google 이 준 프로젝트 번호를 옮기지 않는다')
    assert.equal(await panelsOf(u), 0)
  } finally { sheets.state.apiOff = false }
})

test('GS-I-04 「시트 쓰기 허용」: 지금 연결된 계정을 먼저 · 다른 계정(로그인 계정이어도)으로 돌아오면 연결도 메일함도 그대로, 주소엔 코드만', { skip: !db }, async () => {
  const u = await person('최보미')
  const home = 'bomi.home@example.test'
  await connectVia(u, { as: home })
  const kept = await secOf(u)
  assert.deepEqual(await mailboxOf(u), { provider: 'gmail', address: home })
  // the signed-in account on Google's screen instead: nothing moves
  const login = await connectVia(u, { scopes: ['sheets'] })
  assert.equal(login.asked.login_hint, home, '시트 쓰기 허용은 지금 연결된 계정을 먼저')
  assert.ok(login.asked.scope.split(' ').includes('https://www.googleapis.com/auth/spreadsheets'))
  assert.equal(login.location, `${PUBLIC}/chat?google_error=consent_other_account`)
  assert.equal((await secOf(u)).access_token, kept.access_token, '연결은 그대로')
  assert.equal((await secOf(u)).username, home)
  assert.deepEqual(await mailboxOf(u), { provider: 'gmail', address: home }, '메일함은 그대로')
  // a third account: the same
  const third = await connectVia(u, { scopes: ['sheets'], as: 'bomi.other@example.test' })
  assert.equal(errorOf(third.location), 'consent_other_account')
  assert.equal((await secOf(u)).access_token, kept.access_token)
  // the connected account: sheet writing is added, the mailbox stays
  const same = await connectVia(u, { scopes: ['sheets'], as: home })
  assert.equal(same.location, `${PUBLIC}/chat?google=connected`)
  const now = await secOf(u)
  assert.equal(now.username, home)
  assert.match(now.scope, /auth\/spreadsheets/)
  assert.deepEqual(await mailboxOf(u), { provider: 'gmail', address: home })
  const s = await call(u, 'GET', '/auth/google/status')
  assert.deepEqual([s.body.other, s.body.write], [true, true])
})

test('GS-I-05 돌아가는 곳과 말: 거절은 google_error=<코드>만 · 다른 브라우저 · 두 번째는 받지 않는다 · 이상한 경로는 설정 › 계정 · 휴대폰에서 연결은 그대로', { skip: !db }, async () => {
  const u = await person('임채원')
  const denied = await connectVia(u, { deny: true, back: '/projects/p/inst-1' })
  assert.equal(denied.location, `${PUBLIC}/projects/p/inst-1?google_error=denied`)
  assert.equal(await secOf(u), null)
  // another browser (no state cookie): this page says so, nothing connected
  const other = await connectVia(u, { cookie: false })
  assert.equal(other.status, 400)
  assert.match(other.text, /이 브라우저에서 시작한 연결 요청이 아니에요/)
  assert.equal(await secOf(u), null)
  // a back path that leaves the app (or climbs up in %-escapes): Settings › Accounts
  for (const back of ['//evil.example/x', '/%2e%2e/%2e%2e/x', 'https://evil.example']) {
    const r = await connectVia(u, { back })
    assert.equal(r.location, `${PUBLIC}/settings/accounts?google=connected`, back)
  }
  // the same callback twice: the second is refused
  const once = await connectVia(u)
  const twice = await call(null, 'GET', once.callback, null, { cookie: `pgpt-oauth-state=${once.state}` })
  assert.equal(twice.status, 400)
  // 휴대폰에서 연결: Settings › Accounts as before, also for a refusal
  const phone = await connectVia(u, { mode: 'phone' })
  assert.equal(phone.location, `${PUBLIC}/settings/accounts?google=connected`)
  const phoneNo = await connectVia(u, { mode: 'phone', scopes: ['sheets'], as: 'chaewon.other@example.test' })
  assert.equal(phoneNo.location, `${PUBLIC}/settings/accounts?google_error=consent_other_account`)
  for (const loc of [denied.location, phoneNo.location]) {
    assert.ok(CONNECT_ERRORS.includes(errorOf(loc)), loc)
    assert.ok(!decodeURIComponent(loc).includes('@'), '주소(URL)에는 이메일이 없다')
  }
})

test('GS-I-06 앞의 갱신 토큰은 같은 계정일 때만 이어 쓴다', { skip: !db }, async () => {
  const u = await person('정하린')
  await connectVia(u)
  const first = await secOf(u)
  assert.ok(first.refresh_token)
  const client = await clientFor()
  const tok = { access_token: `at-${crypto.randomBytes(4).toString('hex')}`, expires_in: 3600, scope: first.scope }
  await saveGoogleConsent({ userId: u.id, tok, me: { email: u.email.toUpperCase() }, client, tenant: 'localhost' })
  assert.equal((await secOf(u)).refresh_token, first.refresh_token, '같은 계정이면 이어 쓴다')
  await saveGoogleConsent({ userId: u.id, tok: { ...tok, access_token: `at-${crypto.randomBytes(4).toString('hex')}` }, me: { email: 'harin.other@example.test' }, client, tenant: 'localhost' })
  assert.equal((await secOf(u)).refresh_token, undefined, '다른 계정에는 앞 계정의 갱신 토큰을 붙이지 않는다')
})

test('GS-I-07 Drive 도구: 다른 계정의 404 는 두 주소와 함께 · 같은 계정이면 그대로 · 연결이 없으면 「Google 연결(로그인한 계정으로)」', { skip: !db }, async () => {
  const { google: connector } = await import('../mcp/connectors/google.js')
  const read = connector.tools.find((t) => t.name === 'drive_read')
  await assert.rejects(read.run(v.id, { fileId: '1DriveFileOfTheSignedInAccount' }, { user: { id: v.id, email: v.email } }), (e) => e.code === undefined && /^Google 404: File not found/.test(e.message) && !/로그인 계정/.test(e.message))
  await connectVia(v, { as: 'minjae.home@example.test' })
  await assert.rejects(read.run(v.id, { fileId: '1DriveFileOfTheSignedInAccount' }, { user: { id: v.id, email: v.email } }),
    (e) => e.code === 'drive_other_account' && e.message.includes('minjae.home@example.test') && e.message.includes(v.email) && /파일이 로그인 계정 것이면 로그인 계정으로 다시 연결하세요/.test(e.message))
  assert.ok(drive.calls.length >= 2)
  assert.match(connector.notConnected(), /「Google 연결\(로그인한 계정으로\)」/)
})

test('GS-I-09 Drive 에 올리기: 범위가 없으면 채팅에 「Drive 에 올리기 허용」 단추 하나 · 허용하면 같은 계정에 범위만 더해져 그 사람의 Drive 에 올라간다 · 연결이 없으면 연결 단추', { skip: !db }, async () => {
  const { google: connector } = await import('../mcp/connectors/google.js')
  const { GOOGLE_SCOPES } = await import('../lib/mail.js')
  const FILE = 'https://www.googleapis.com/auth/drive.file'
  const tool = (n) => connector.tools.find((t) => t.name === n)
  const chips = (u) => q(`select m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='chip' order by m.created_at`, [u.id])
  const u = await person('서지안')
  const ctx = { user: { id: u.id, email: u.email }, conv: null }
  // a connection made before uploads were asked for: everything but drive.file
  google.state.scope = GOOGLE_SCOPES.filter((x) => x !== FILE).join(' ')
  try { await connectVia(u) } finally { google.state.scope = null }
  assert.equal((await call(u, 'GET', '/auth/google/status')).body.upload, false)
  assert.equal(await connector.allowed(u.id, 'drive_search'), true)
  const refused = await tool('drive_upload').run(u.id, { content: '오늘 회의 요약', name: '회의 요약.txt' }, ctx).then(() => null, (e) => e)
  assert.equal(refused?.detail?.error, 'drive_upload_not_allowed')
  assert.equal(refused.detail.button_in_chat, true)
  assert.match(refused.detail.message, /회사 관리자에게 요청할 일이 아니에요/)
  await tool('drive_create_folder').run(u.id, { name: '자료' }, ctx).catch(() => {})
  const offered = await chips(u)
  assert.equal(offered.length, 1, '단추는 하나')
  assert.deepEqual([offered[0].content.go, offered[0].content.scopes, offered[0].content.text], ['google-connect', ['drive_upload'], 'Drive 에 올리기 허용'])
  assert.equal(drive.uploads.length, 0, 'Google 에는 아무것도 보내지 않았다')
  // the button: the connected account first, drive.file added, back in the chat
  const allow = await connectVia(u, { scopes: ['drive_upload'], back: '/chat' })
  assert.equal(allow.consent, 200, 'Google 이 동의 화면을 보여 준다(승인 오류가 아니다)')
  assert.equal(allow.asked.login_hint, u.email)
  // (a consent of its own — Google refuses drive.file with the main connection's youtube.readonly: change drive-sync-consent-scope)
  assert.deepEqual(allow.asked.scope.split(' '), ['openid', 'email', FILE])
  assert.equal(allow.asked.include_granted_scopes, undefined)
  assert.ok(!allow.asked.scope.split(' ').includes('https://www.googleapis.com/auth/drive'), 'Drive 전체 범위는 묻지 않는다')
  assert.equal(allow.location, `${PUBLIC}/chat?google=connected`)
  assert.equal((await call(u, 'GET', '/auth/google/status')).body.upload, true)
  assert.deepEqual(await mailboxOf(u), { provider: 'gmail', address: u.email }, '메일함은 그대로')
  const out = await tool('drive_upload').run(u.id, { content: '오늘 회의 요약', name: '회의 요약.txt' }, ctx)
  assert.deepEqual([out.id, out.webViewLink, out.account], ['up-1', 'https://drive.google.com/file/d/up-1/view', u.email])
  assert.equal(drive.uploads.length, 1)
  const { driveUploadSite } = await import('../lib/mail.js')
  assert.equal(drive.uploads[0].auth, `Bearer ${(await vault.getSecret(u.id, 'oauth', driveUploadSite())).access_token}`, '그 사람의 「Drive 에 올리기 허용」 연결로')
  assert.equal((await chips(u)).length, 1)
  // the consent that comes back without the permission: said by its code, the connection as it was
  const w = await person('문가온')
  google.state.scope = GOOGLE_SCOPES.filter((x) => x !== FILE).join(' ')
  try {
    await connectVia(w)
    const no = await connectVia(w, { scopes: ['drive_upload'] })
    assert.equal(errorOf(no.location), 'consent_no_drive_upload')
  } finally { google.state.scope = null }
  assert.equal((await call(w, 'GET', '/auth/google/status')).body.upload, false)
  // no connection at all: the button that connects, in their chat
  const n = await person('표다온')
  const said = JSON.parse(await connector.notConnected('drive_upload', { user: { id: n.id, email: n.email }, conv: null }))
  assert.equal(said.error, 'google_not_connected')
  assert.equal(said.button_in_chat, true)
  const nc = await chips(n)
  assert.deepEqual([nc.length, nc[0].content.go, nc[0].content.scopes, nc[0].content.text], [1, 'google-connect', undefined, 'Google 연결(로그인한 계정으로)'])
})

test('GS-I-10 YouTube 읽기를 허용한 연결에서 「Drive 에 올리기 허용」: Google 이 받는 따로 된 동의 · 기본 연결 그대로 · 계정 · 거두어짐 · 잘못된 요청', { skip: !db }, async () => {
  const { driveUploadSite, driveFileToken, driveReadToken, GOOGLE_SCOPES, DRIVE_FILE_SCOPE: FILE } = await import('../lib/mail.js')
  const SHEETS = 'https://www.googleapis.com/auth/spreadsheets'
  const upOf = (u) => vault.getSecret(u.id, 'oauth', driveUploadSite())
  const upRows = async (u) => (await q('select count(*)::int n from pro_vault_items where user_id=$1 and site=$2', [u.id, driveUploadSite()]))[0].n
  const status = async (u) => (await call(u, 'GET', '/auth/google/status')).body
  const u = await person('한서윤')
  // her connection: the main scopes — YouTube reading among them — then sheet writing; Google remembers what she granted this client
  const first = await connectVia(u)
  assert.equal(first.consent, 200)
  assert.ok(!first.asked.scope.split(' ').includes(FILE), 'GS-SC-01 기본 연결에는 drive.file 이 없다')
  assert.equal(first.asked.include_granted_scopes, undefined)
  await connectVia(u, { scopes: ['sheets'] })
  const main0 = await secOf(u)
  assert.ok(main0.scope.split(' ').includes('https://www.googleapis.com/auth/youtube.readonly'))
  assert.ok(main0.scope.split(' ').includes(SHEETS))
  assert.equal((await status(u)).upload, false)
  // what the button asked until 12-11 — the main scopes, drive.file again, include_granted_scopes=true — is Google's 400 (the fake has its rule)
  const old = new URL(first.url)
  old.searchParams.set('scope', [...GOOGLE_SCOPES, FILE, FILE].join(' '))
  old.searchParams.set('include_granted_scopes', 'true')
  const refused = await real(old.href)
  assert.equal(refused.status, 400)
  assert.match(await refused.text(), /cannot be requested together/)
  // GS-SC-02 the button now: a consent Google takes — drive.file alone, offline — kept apart; the main connection as it was
  const allow = await connectVia(u, { scopes: ['drive_upload'], back: '/projects/p1' })
  assert.equal(allow.consent, 200, 'Google 이 동의 화면을 보여 준다')
  assert.deepEqual(allow.asked.scope.split(' '), ['openid', 'email', FILE])
  assert.deepEqual([allow.asked.include_granted_scopes, allow.asked.access_type, allow.asked.prompt, allow.asked.login_hint], [undefined, 'offline', 'consent', u.email])
  assert.equal(allow.location, `${PUBLIC}/projects/p1?google=connected`)
  assert.equal((await status(u)).upload, true)
  const main1 = await secOf(u)
  assert.deepEqual([main1.access_token, main1.scope], [main0.access_token, main0.scope], '기본 연결은 그대로(메일 · 일정 · YouTube · 시트 쓰기)')
  assert.deepEqual(await mailboxOf(u), { provider: 'gmail', address: u.email })
  const up = await upOf(u)
  assert.equal(up.username, u.email)
  assert.deepEqual(up.scope.split(' ').sort(), ['email', FILE, 'openid'].sort())
  assert.ok(up.refresh_token, '오프라인 갱신 토큰')
  assert.equal(await driveFileToken(u.id), up.access_token, '쓰기는 Drive 올리기 연결로')
  assert.equal(await driveReadToken(u.id), main1.access_token, '읽기는 기본 연결로')
  // GS-SC-03 the same account asked again: sheet writing asked directly, drive.file not, no include_granted_scopes — and the upload stays
  const again = await connectVia(u)
  assert.equal(again.consent, 200)
  assert.ok(again.asked.scope.split(' ').includes(SHEETS))
  assert.ok(!again.asked.scope.split(' ').includes(FILE))
  assert.equal(again.asked.include_granted_scopes, undefined)
  assert.ok((await secOf(u)).scope.split(' ').includes(SHEETS), '시트 쓰기를 잃지 않았다')
  assert.equal((await status(u)).upload, true)
  // GS-SC-07 allowed again: still one connection, a new token
  const t0 = (await upOf(u)).access_token
  await connectVia(u, { scopes: ['drive_upload'] })
  assert.equal(await upRows(u), 1)
  assert.notEqual((await upOf(u)).access_token, t0)
  // GS-SC-04 another account on Google's screen: nothing changes
  const other = await connectVia(u, { scopes: ['drive_upload'], as: 'seoyun.home@example.test' })
  assert.equal(errorOf(other.location), 'consent_other_account')
  assert.equal((await upOf(u)).username, u.email)
  // GS-SC-05 the main connection moved to another account: the upload connection is not used (never another account's Drive); back → used again
  await connectVia(u, { as: 'seoyun.home@example.test' })
  assert.equal((await status(u)).upload, false)
  await assert.rejects(driveFileToken(u.id), (e) => e.code === 'drive_upload_scope')
  await connectVia(u)
  assert.equal((await status(u)).upload, true)
  // GS-SC-08 Google takes the upload connection back (its refresh: invalid_grant) → out of the vault, said as drive_upload_scope (not google_expired)
  const up2 = await upOf(u)
  google.revoke(up2.refresh_token)
  const { id: _i, site: _s, ...kept } = up2
  await vault.putItem(u.id, 'oauth', driveUploadSite(), { ...kept, expires_at: 0 }, { actor: 'test' })
  await assert.rejects(driveFileToken(u.id), (e) => e.code === 'drive_upload_scope')
  assert.equal(await upOf(u), null)
  assert.equal((await status(u)).upload, false)
  assert.ok(await secOf(u), '기본 연결은 그대로')
  // GS-SC-07 deleted in Settings › Vault: upload off, the button again
  await connectVia(u, { scopes: ['drive_upload'] })
  assert.equal((await status(u)).upload, true)
  await vault.deleteItem(u.id, (await upOf(u)).id, { actor: 'test' })
  assert.equal((await status(u)).upload, false)
  // GS-SC-09 no main connection · with another permission · the server browser: refused before Google
  const n = await person('윤하람')
  const none = await call(n, 'POST', '/auth/google/connect', { mode: 'here', origin: PUBLIC, scopes: ['drive_upload'] }, { origin: PUBLIC })
  assert.deepEqual([none.status, none.body.code, none.body.url], [409, 'google_not_connected', undefined])
  const both = await call(u, 'POST', '/auth/google/connect', { mode: 'here', origin: PUBLIC, scopes: ['drive_upload', 'sheets'] }, { origin: PUBLIC })
  assert.deepEqual([both.status, both.body.url], [400, undefined])
  const card = await call(u, 'POST', '/auth/google/connect', { mode: 'browser', origin: PUBLIC, scopes: ['drive_upload'] }, { origin: PUBLIC })
  assert.deepEqual([card.status, card.body.taskId], [400, undefined])
  // the phone way takes it
  const phone = await call(u, 'POST', '/auth/google/connect', { mode: 'phone', origin: PUBLIC, scopes: ['drive_upload'] }, { origin: PUBLIC })
  assert.equal(phone.status, 200)
  assert.deepEqual(new URL(phone.body.url).searchParams.get('scope').split(' '), ['openid', 'email', FILE])
})

test('GS-I-08 서버 기록에 주소가 없다', { skip: !db }, async () => {
  const addresses = [...users.map((u) => u.email), 'minjae.home@example.test', 'bomi.home@example.test', 'bomi.other@example.test', 'chaewon.other@example.test', 'harin.other@example.test']
  const hits = printed.filter((line) => addresses.some((a) => line.toLowerCase().includes(a.toLowerCase())))
  assert.deepEqual(hits, [])
})

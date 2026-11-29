// Google 연결은 로그인한 계정으로 한 번에 (2026-11-29, spec google-connect · sheet-panels) — 실제 DB · 보관함 · 실제 Express 라우트
// (로그인만 헤더 대역), Google OAuth 는 가짜(fixtures/fake-google.mjs, 127.0.0.1), Sheets API · Drive · 모델은 가짜 fetch
// (fixtures/fake-sheets.mjs). 사람 이름 · 주소 · 시트는 지어낸 것이다. server/index.js 는 불러오지 않는다: 연결 라우트가 쓰는 것
// (상태 · login_hint · 교환 · 저장 · 비교 · 돌아갈 곳)을 그 순서대로 부른다.
//   GS-I-01 로그인한 계정으로 연결: 동의 화면에 login_hint = 로그인 주소 → 같은 계정이면 경고 없음 · 시작한 화면으로 돌아감
//   GS-I-02 다른 계정을 고르면: 연결은 남기고 상태가 두 주소로 말한다 · 시트 404/403 → sheet_other_account · 읽던 패널도 ·
//           로그인 계정으로 다시 연결하면 경고가 사라진다
//   GS-I-03 Sheets API 꺼짐 → sheets_api_off(회사 관리자의 Google Cloud 설정) · 패널을 만들지 않는다
//   GS-I-04 「시트 쓰기 허용」(here + sheets): 로그인 주소를 먼저 · 로그인 계정으로 돌아오면 연결이 그 계정으로 · 셋째 계정이면 그대로
//   GS-I-05 Drive 도구: 다른 계정의 404 는 두 주소와 함께 · 연결이 없으면 「Google 연결(로그인한 계정으로)」
//   GS-I-06 로그에 주소가 없다
// Run: node --test --test-concurrency=1 test/googleConnectSso.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fakeSheets, SHEET_ID } from './fixtures/fake-sheets.mjs'
import { startFakeGoogle } from './fixtures/fake-google.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-gsso-test-'))
const kek = crypto.randomBytes(32)
const kid = crypto.createHash('sha256').update(kek).digest('hex').slice(0, 12)
fs.writeFileSync(path.join(tmp, 'keyring.json'), JSON.stringify({ current: kid, keys: [{ id: kid, key: kek.toString('base64') }] }), { mode: 0o600 })
const clients = {}
const google = await startFakeGoogle({ clients })
Object.assign(process.env, google.env, {
  PRO_VAULT_KEYRING: path.join(tmp, 'keyring.json'), PRO_FOLDERS_ROOT: path.join(tmp, 'folders'), PRO_BACKGROUND: '0', PRO_TENANT_ID: 'localhost',
  PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_MODEL: 'fake-model', PRO_LLM_FAST_MODEL: 'fake-model',
  PRO_GOOGLE_SHEETS_URL: 'https://sheets.fake-google.example/v4', GOOGLE_CLIENT_ID: 'cid-gsso-test', GOOGLE_CLIENT_SECRET: 'secret-gsso-test',
})
delete process.env.PRO_VAULT_KEK
delete process.env.PRO_TENANT_FROM_HEADER

// everything printed while this runs: no address may be in it (GS-I-06)
const printed = []
for (const k of ['log', 'warn', 'error', 'info']) {
  const orig = console[k].bind(console)
  console[k] = (...a) => { printed.push(a.map(String).join(' ')); orig(...a) }
}

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1').then(() => true, () => false)
const vault = await import('../lib/vault.js')
const gconnect = await import('../lib/googleConnect.js')
const { hintFor, backUrl, otherAccount } = await import('../lib/googleAccount.js')
const { googleAuthUrl, googleExchange, extraScopes } = await import('../lib/mail.js')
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
const drive = { calls: [] }
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (u.startsWith(config.google.sheetsUrl)) return sheets.handle(u, init)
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

// ---------- people, the company client, the routes ----------
const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  for (const u of users) {
    await q('delete from pro_panels where user_id=$1', [u.id]).catch(() => {})
    for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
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
let client = null
const BASE = 'http://localhost:5199'
// as POST /api/auth/google/connect and its callback do (server/index.js), without the server: the consent screen's address, then the
// person approving as `as` on the fake Google, then the exchange, the save, the comparison and where the page goes back to
async function connectVia(u, { mode = 'here', scopes = [], as = u.email, back = '/chat' } = {}) {
  client ||= await clientFor()
  clients[client.clientId] = client.clientSecret
  const extra = extraScopes(scopes)
  const { state, verifier } = gconnect.newState({ mode, userId: u.id, tenant: 'localhost', base: BASE, lang: 'ko', extra, loginEmail: u.email, ...(mode === 'here' ? { back } : {}) })
  const sec = await vault.getSecret(u.id, 'oauth', config.google.vaultSite)
  const hint = hintFor({ mode, loginEmail: u.email, connected: extra.length && mode !== 'here' ? String(sec?.username || '') : '', extra })
  const url = googleAuthUrl(state, { client, redirectUri: gconnect.redirectUriOf(BASE), connectMail: true, verifier, hint, extra })
  await real(url) // the consent screen opens (the fake keeps what it was asked)
  const asked = google.log.auth.at(-1)
  const cb = new URL(await google.approve(url, as))
  const st = gconnect.takeState(cb.searchParams.get('state'), `${gconnect.STATE_COOKIE}=${state}`, 'localhost')
  const { tok, me } = await googleExchange(cb.searchParams.get('code'), st.verifier, { client, redirectUri: st.redirectUri })
  let refused = null
  try { await saveGoogleConsent({ userId: u.id, tok, me, client, tenant: st.tenant, extra: st.extra, loginEmail: st.loginEmail }) } catch (e) { refused = e }
  // this connection's token is what the fake Sheets API answers
  sheets.state.tokens[tok.access_token] = { email: me.email, scopes: String(tok.scope || '').split(' ') }
  return { asked, me, other: otherAccount(me.email, st.loginEmail), back: refused ? backUrl(st, { error: refused.plain || refused.message }) : backUrl(st), refused, st }
}

let base = null
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { sheetPanelRoutes } = await import('../routes/sheetPanels.js')
    const { panelAppRoutes } = await import('../routes/panelApps.js')
    const { googleAccountRoutes } = await import('../routes/googleAccount.js')
    const app = express()
    app.use(express.json({ limit: '2mb' }))
    const auth = (req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; req.session = { access_token: 'test-token' }; next()
    }
    app.use('/api', panelAppRoutes(auth))
    app.use('/api', sheetPanelRoutes(auth))
    app.use('/api', googleAccountRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json, text }
}
const panelsOf = async (u) => (await q('select count(*)::int n from pro_panels where user_id=$1', [u.id])).at(0).n

test('GS-I-01 「Google 연결(로그인한 계정으로)」: 동의 화면에 login_hint = 로그인 주소 · 같은 계정이면 경고 없음 · 시작한 화면으로 돌아간다', { skip: !db }, async () => {
  const u = await person('한지우')
  const before = await call(u, 'GET', '/auth/google/status')
  assert.equal(before.status, 200, before.text)
  assert.deepEqual([before.body.connected, before.body.other, before.body.loginEmail, before.body.notice], [false, false, u.email, ''])
  assert.equal(before.body.enabled, true)
  const r = await connectVia(u)
  assert.equal(r.asked.login_hint, u.email, 'Google 화면이 로그인한 계정을 먼저 고른다')
  assert.ok(r.asked.scope.split(' ').includes('https://www.googleapis.com/auth/drive.readonly'))
  assert.ok(!r.asked.scope.split(' ').includes('https://www.googleapis.com/auth/spreadsheets'), '읽기만이면 시트 쓰기를 묻지 않는다')
  assert.equal(r.refused, null)
  assert.equal(r.other, false)
  assert.equal(r.back, `${BASE}/chat?google=connected`)
  const s = await call(u, 'GET', '/auth/google/status')
  assert.deepEqual([s.body.connected, s.body.email, s.body.other, s.body.notice, s.body.read, s.body.write], [true, u.email, false, '', true, false])
  assert.equal(s.text.includes('access_token') || s.text.includes('refresh_token'), false, '토큰은 내보내지 않는다')
  // reading a sheet of this very account: no word about another account
  S.readers.add(u.email)
  const made = await call(u, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(made.status, 200, made.text)
  const gone = await call(u, 'POST', '/panel-apps', { description: `${GONE} 요약` })
  assert.equal(gone.body.code, 'sheet_not_found')
  assert.doesNotMatch(gone.body.error, /로그인 계정/)
})

let v = null, vPanel = null
test('GS-I-02 다른 Google 계정을 고르면: 연결은 남기고 두 주소로 말한다 · 시트 404/403 → sheet_other_account · 다시 연결하면 경고가 사라진다', { skip: !db }, async () => {
  v = await person('서민재')
  // a panel made while connected with the signed-in account
  await connectVia(v)
  S.readers.add(v.email)
  const made = await call(v, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(made.status, 200, made.text)
  vPanel = made.body.panel
  // connected again, this time picking a home account on Google's screen
  const home = 'minjae.home@example.test'
  const r = await connectVia(v, { as: home, back: '/settings/accounts' })
  assert.equal(r.asked.login_hint, v.email)
  assert.equal(r.refused, null, '연결은 남긴다')
  assert.equal(r.other, true)
  assert.equal(r.back, `${BASE}/settings/accounts?google=connected`)
  assert.ok(!r.back.includes('@'), '돌아가는 주소에 이메일이 없다')
  assert.equal((await vault.getSecret(v.id, 'oauth', config.google.vaultSite)).username, home)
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
  // the panel made before reads with the home account now: the same words there
  const rows = await call(v, 'GET', `/panels/${vPanel.id}/sheet`)
  assert.equal(rows.status, 403, rows.text)
  assert.equal(rows.body.code, 'sheet_other_account')
  // 「로그인 계정으로 다시 연결」: the warning is gone and the panel reads again
  const again = await connectVia(v)
  assert.equal(again.other, false)
  const s2 = await call(v, 'GET', '/auth/google/status')
  assert.deepEqual([s2.body.email, s2.body.other, s2.body.notice], [v.email, false, ''])
  const ok = await call(v, 'GET', `/panels/${vPanel.id}/sheet`)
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

test('GS-I-04 「시트 쓰기 허용」(로그인한 계정으로): 로그인 주소를 먼저 · 로그인 계정으로 허용하면 연결이 그 계정으로 · 셋째 계정이면 그대로 두고 주소 없는 까닭', { skip: !db }, async () => {
  const u = await person('최보미')
  await connectVia(u, { as: 'bomi.home@example.test' })
  const kept = await vault.getSecret(u.id, 'oauth', config.google.vaultSite)
  // a third account: the connection stays, the words that go into the page's address name nobody
  const third = await connectVia(u, { scopes: ['sheets'], as: 'bomi.other@example.test' })
  assert.equal(third.asked.login_hint, u.email, '시트 쓰기 허용도 로그인 주소를 먼저')
  assert.ok(third.asked.scope.split(' ').includes('https://www.googleapis.com/auth/spreadsheets'))
  assert.equal(third.refused?.code, 'consent_other_account')
  assert.ok(third.refused.message.includes('bomi.other@example.test'), '화면에는 어느 계정인지 말한다')
  assert.ok(!decodeURIComponent(third.back).includes('@'), '주소(URL)에는 이메일이 없다')
  assert.match(new URL(third.back).searchParams.get('google_error'), /다른 Google 계정으로 허용했어요/)
  assert.equal((await vault.getSecret(u.id, 'oauth', config.google.vaultSite)).access_token, kept.access_token, '연결은 그대로')
  // the signed-in account: the connection becomes that account's, with sheet writing
  const login = await connectVia(u, { scopes: ['sheets'] })
  assert.equal(login.refused, null)
  const now = await vault.getSecret(u.id, 'oauth', config.google.vaultSite)
  assert.equal(now.username, u.email)
  assert.match(now.scope, /auth\/spreadsheets/)
  const s = await call(u, 'GET', '/auth/google/status')
  assert.deepEqual([s.body.other, s.body.write], [false, true])
})

test('GS-I-05 Drive 도구: 다른 계정의 404 는 두 주소와 함께 · 같은 계정이면 그대로 · 연결이 없으면 「Google 연결(로그인한 계정으로)」', { skip: !db }, async () => {
  const { google: connector } = await import('../mcp/connectors/google.js')
  const read = connector.tools.find((t) => t.name === 'drive_read')
  await assert.rejects(read.run(v.id, { fileId: '1DriveFileOfTheSignedInAccount' }, { user: { id: v.id, email: v.email } }), (e) => e.code === undefined && /^Google 404: File not found/.test(e.message) && !/로그인 계정/.test(e.message))
  await connectVia(v, { as: 'minjae.home@example.test' })
  await assert.rejects(read.run(v.id, { fileId: '1DriveFileOfTheSignedInAccount' }, { user: { id: v.id, email: v.email } }),
    (e) => e.code === 'drive_other_account' && e.message.includes('minjae.home@example.test') && e.message.includes(v.email) && /파일이 로그인 계정 것이면 로그인 계정으로 다시 연결하세요/.test(e.message))
  assert.ok(drive.calls.length >= 2)
  assert.match(connector.notConnected(), /「Google 연결\(로그인한 계정으로\)」/)
})

test('GS-I-06 서버 기록에 주소가 없다', { skip: !db }, async () => {
  const addresses = [...users.map((u) => u.email), 'minjae.home@example.test', 'bomi.home@example.test', 'bomi.other@example.test']
  const hits = printed.filter((line) => addresses.some((a) => line.includes(a)))
  assert.deepEqual(hits, [])
})

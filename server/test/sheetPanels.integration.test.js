// Google 시트에 붙는 Home 패널(spec sheet-panels) — 실제 DB · 실제 Express 라우트(로그인만 헤더 대역), Google Sheets API 와 모델은
// 가짜 fetch(test/fixtures/fake-sheets.mjs). 사람 이름 · 시트는 지어낸 것이다.
//   - 시트 링크로 만들면: 진짜 머리글과 열 역할이 패널의 바인딩에 남고, Lite 폴더 · 데이터 앱 · 행 사본 · 토큰은 없다
//   - 읽기: 상태 열 별 건수 · 최근 행 · 링크, 30 초 동안은 Google 에 다시 묻지 않음
//   - 쓰기: 시트 쓰기 권한이 없으면 403 sheet_write_scope(가짜 시트는 아무것도 받지 않음) → 허용하면 입력 칸만 RAW 로 한 행
//   - 머리글이 바뀌면 쓰지 않는다 · 입력 칸이 아닌 열은 거절
//   - Google 연결이 없거나 시트를 볼 권한이 없으면: 무엇이 없는지 말하고 패널을 만들지 않는다(모델도 부르지 않음)
//   - 다른 사람은 남의 패널로 그 시트를 읽거나 쓰지 못한다(404)
// Run: node --test --test-concurrency=1 test/sheetPanels.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fakeSheets, SHEET_ID, XLSX_ID, HEADER } from './fixtures/fake-sheets.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-sheetpanel-test-'))
const kek = crypto.randomBytes(32)
const kid = crypto.createHash('sha256').update(kek).digest('hex').slice(0, 12)
fs.writeFileSync(path.join(tmp, 'keyring.json'), JSON.stringify({ current: kid, keys: [{ id: kid, key: kek.toString('base64') }] }), { mode: 0o600 })
process.env.PRO_VAULT_KEYRING = path.join(tmp, 'keyring.json')
delete process.env.PRO_VAULT_KEK
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_FOLDERS_ROOT = path.join(tmp, 'folders')
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = 'localhost'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_MODEL = 'fake-model'
process.env.PRO_LLM_FAST_MODEL = 'fake-model'
process.env.PRO_GOOGLE_SHEETS_URL = 'https://sheets.fake-google.example/v4'
process.env.GOOGLE_CLIENT_ID = 'cid-sheet-test'
process.env.GOOGLE_CLIENT_SECRET = 'secret-sheet-test'

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1').then(() => true, () => false)
const vault = await import('../lib/vault.js')
const SP = await import('../lib/sheetPanels/service.js')

// ---------- the fakes ----------
const sheets = fakeSheets()
const S = sheets.state.sheets[SHEET_ID]
const URL0 = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=0#gid=0`
// the design answer — G (protected) proposed as an input on purpose: the sheet's facts must win
const ANSWER = {
  title: 'Lite 작업 요청', icon: '🛠',
  columns: [{ col: 'A', role: 'input', type: 'longtext', required: true }, { col: 'B', role: 'input' }, { col: 'C', role: 'input' }, { col: 'D', role: 'input' },
    { col: 'E', role: 'input' }, { col: 'F', role: 'input' }, { col: 'G', role: 'input' }, { col: 'J', role: 'status' }, { col: 'K', role: 'info' },
    { col: 'M', role: 'info' }, { col: 'P', role: 'info' }, { col: 'R', role: 'later' }, { col: 'S', role: 'later' }],
  status: 'J', titleCol: 'A', show: ['J', 'K'], links: ['M', 'P'], recent: 5,
}
const llm = { calls: [] }
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (u.startsWith(config.google.sheetsUrl)) return sheets.handle(u, init)
  if (u.startsWith(config.llm.baseUrl)) {
    const b = JSON.parse(init.body || '{}')
    const sys = b.messages?.[0]?.content || ''
    llm.calls.push({ sys, user: b.messages?.[1]?.content || '' })
    const content = /Google 시트에 붙는 Home 패널/.test(sys) ? JSON.stringify(ANSWER)
      : /bound to a Google sheet/.test(sys) ? JSON.stringify({ title: '모델이 바꾼 제목', icon: '🙂', html: '<div id="x"></div>', script: "$('#x').textContent = panel.sheet.info.title" })
        : '{"kind":"data","title":"시트 요약","fields":[{"key":"owner","label":"담당자","type":"text"}]}'
    return Response.json({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })
  }
  if (/\/servers$|\/bindings$/.test(u)) return Response.json([])
  return real(url, init)
}

// ---------- people and the routes ----------
const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  for (const u of users) {
    await q('delete from pro_panels where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_panel_apps where created_by=$1', [u.id]).catch(() => {})
    for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
  }
  await pool.end()
  globalThis.fetch = real
  fs.rmSync(tmp, { recursive: true, force: true })
})
const READ_SCOPE = 'openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly'
const WRITE_SCOPE = `${READ_SCOPE} https://www.googleapis.com/auth/spreadsheets`
async function person(name, { google = null } = {}) {
  const id = crypto.randomUUID()
  const u = { id, email: `sheetpanel-${id.slice(0, 8)}@example.test`, name, token: `at-${crypto.randomBytes(6).toString('hex')}` }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,'localhost')`, [id, u.email, name])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  if (google) await connect(u, google)
  return u
}
// google: the Google account connected (the Lite address unless said)
async function connect(u, scope, google = u.email) {
  await vault.putItem(u.id, 'oauth', config.google.vaultSite, { username: google, access_token: u.token, refresh_token: 'rt', expires_at: Date.now() + 3600_000, scope, client_id: 'cid-sheet-test' }, { actor: 'mail' })
  sheets.state.tokens[u.token] = { email: google, scopes: scope.split(' ') }
}

let base = null
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { sheetPanelRoutes } = await import('../routes/sheetPanels.js')
    const { panelAppRoutes } = await import('../routes/panelApps.js')
    const { generatePanel } = await import('../lib/panels.js')
    const app = express()
    app.use(express.json({ limit: '2mb' }))
    const auth = (req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { ...me }; req.session = { access_token: 'test-token' }; next()
    }
    app.use('/api', panelAppRoutes(auth))
    app.use('/api', sheetPanelRoutes(auth))
    // (as server/index.js POST /api/panels)
    app.post('/api/panels', auth, async (req, res) => {
      try { res.json(await generatePanel({ userId: req.user.id, description: req.body.description })) } catch (e) { res.status(e.status && e.status !== 401 ? e.status : 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) }) }
    })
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
const sheetCalls = (u) => sheets.state.log.filter((l) => l.token === u.token).length
const designCalls = () => llm.calls.filter((c) => /Google 시트에 붙는 Home 패널/.test(c.sys)).length

let owner = null, panel = null
test('시트 링크로 「새 패널 만들기」: 진짜 머리글과 열 역할이 바인딩에 남고, Lite 폴더 · 데이터 앱 · 행 사본 · 토큰은 없다', { skip: !db }, async () => {
  owner = await person('한지우', { google: READ_SCOPE })
  S.readers.add(owner.email); S.writers.add(owner.email)
  const folders = (await q('select count(*)::int n from pro_folders')).at(0).n
  const r = await call(owner, 'POST', '/panel-apps', { description: `${URL0} 이 내용을 요약해서 보여주는 패널` })
  assert.equal(r.status, 200, r.text)
  assert.equal(r.body.kind, 'gsheet')
  assert.equal(r.body.canWrite, false)
  panel = r.body.panel
  const [row] = await q('select * from pro_panels where id=$1', [panel.id])
  const src = row.spec.source
  assert.equal(src.kind, 'gsheet')
  assert.equal(src.spreadsheetId, SHEET_ID)
  assert.equal(src.tab, '요청')
  assert.equal(src.gid, 0)
  assert.deepEqual(src.header, HEADER)
  assert.deepEqual(src.columns.filter((c) => c.role === 'input').map((c) => c.col), ['A', 'B', 'C', 'D', 'E', 'F'], '보호된 G 는 입력이 아니다')
  assert.deepEqual(src.columns.filter((c) => c.type === 'checkbox').map((c) => c.col), ['D', 'E', 'F', 'H', 'S'])
  assert.deepEqual(src.columns.filter((c) => c.role === 'skip').map((c) => c.col), ['V', 'W', 'X', 'Y'])
  assert.equal(src.status, 'J')
  assert.equal(row.title, 'Lite 작업 요청')
  // nothing invented, nothing copied, no token kept
  const text = JSON.stringify(row)
  assert.ok(!/담당자|메모/.test(text), '지어낸 필드가 없다')
  assert.ok(!text.includes(owner.token) && !/access_token|refresh_token|Bearer/.test(text), '토큰은 남기지 않는다')
  assert.deepEqual(row.data, {})
  assert.equal((await q('select count(*)::int n from pro_folders')).at(0).n, folders, 'Lite 폴더를 만들지 않는다')
  assert.equal((await q('select count(*)::int n from pro_panel_apps where created_by=$1', [owner.id])).at(0).n, 0, '데이터 앱을 만들지 않는다')
  // the model saw the real sheet
  const asked = llm.calls.at(-1).user
  assert.match(asked, /지금 하는 일/)
  assert.match(asked, /"tab":"요청"/)
  assert.match(asked, /진행 중/)
  assert.equal(llm.calls.filter((c) => /데이터 앱/.test(c.sys)).length, 0, '데이터 앱 설계는 묻지 않는다')
})

test('읽기: 상태 열 별 건수 · 최근 행(새것 먼저) · 링크 — 30 초 동안은 Google 에 다시 묻지 않는다', { skip: !db }, async () => {
  const before = sheetCalls(owner)
  const r = await call(owner, 'GET', `/panels/${panel.id}/sheet`)
  assert.equal(r.status, 200, r.text)
  assert.equal(r.body.total, 3, '체크박스만 있는 행은 세지 않는다')
  assert.deepEqual(r.body.counts.map((c) => [c.value, c.n]).sort(), [['기다림', 1], ['완료', 1], ['진행 중', 1]])
  assert.deepEqual(r.body.rows.map((x) => x.row), [4, 3, 2])
  assert.equal(r.body.rows[2].cells.A, '로그인 화면 다듬기')
  assert.equal(r.body.rows[2].links.M, 'https://github.com/example-org/example-repo/pull/120')
  assert.equal(r.body.rows[2].links.P, 'https://youtu.be/example-video')
  assert.ok(!('V' in r.body.rows[0].cells), '숨긴 열은 주지 않는다')
  assert.ok(!('url' in r.body), '읽기 응답에는 시트 주소(id)가 없다 — 여는 주소는 화면이 바인딩으로 만든다')
  assert.equal(r.body.changed, false)
  const used = sheetCalls(owner) - before
  const again = await call(owner, 'GET', `/panels/${panel.id}/sheet`)
  assert.equal(again.body.cached, true)
  assert.equal(sheetCalls(owner) - before, used, '두 번째는 Google 에 묻지 않는다')
})

test('쓰기: 시트 쓰기 권한이 없으면 403 sheet_write_scope · 허용하면 입력 칸만 RAW 로 한 행 · 입력 칸이 아닌 열은 거절', { skip: !db }, async () => {
  const no = await call(owner, 'POST', `/panels/${panel.id}/sheet/rows`, { values: { A: '새 요청', B: '한지우', D: true } })
  assert.equal(no.status, 403, no.text)
  assert.equal(no.body.code, 'sheet_write_scope')
  assert.match(no.body.error, /시트 쓰기 권한을 허용해 주세요/)
  assert.equal(sheets.state.appends.length, 0)
  // the person allowed sheet writing (re-consent with the spreadsheets scope)
  await connect(owner, WRITE_SCOPE)
  const bad = await call(owner, 'POST', `/panels/${panel.id}/sheet/rows`, { values: { A: '새 요청', J: '완료' } })
  assert.equal(bad.status, 422, bad.text)
  assert.match(bad.body.problems.join(' '), /「상태」/)
  const ok = await call(owner, 'POST', `/panels/${panel.id}/sheet/rows`, { values: { A: '=HYPERLINK("x") 새 요청', B: '한지우', D: true } })
  assert.equal(ok.status, 200, ok.text)
  assert.equal(ok.body.row, 5)
  assert.equal(sheets.state.appends.length, 1)
  const a = sheets.state.appends[0]
  assert.deepEqual(a.values, ['=HYPERLINK("x") 새 요청', '한지우', null, true, null, null], '입력 칸 A–F 만, 나머지는 손대지 않음')
  assert.equal(a.query.valueInputOption, 'RAW')
  assert.equal(a.range, "'요청'!A:Y")
  // the read after the write is fresh
  const r = await call(owner, 'GET', `/panels/${panel.id}/sheet`)
  assert.equal(r.body.cached, undefined)
  assert.equal(r.body.total, 4)
  assert.equal(r.body.rows[0].cells.A, '=HYPERLINK("x") 새 요청')
})

test('머리글이 바뀌면 쓰지 않는다(409) · 읽기는 바뀌었다고 알린다', { skip: !db }, async () => {
  const tab = sheets.tabOf('요청')
  tab.header[10] = '하는 일'
  try {
    const n = sheets.state.appends.length
    const r = await call(owner, 'POST', `/panels/${panel.id}/sheet/rows`, { values: { A: '머리글 바뀐 뒤' } })
    assert.equal(r.status, 409, r.text)
    assert.equal(r.body.code, 'sheet_header_changed')
    assert.equal(sheets.state.appends.length, n)
    SP._cache.clear()
    assert.equal((await call(owner, 'GET', `/panels/${panel.id}/sheet`)).body.changed, true)
  } finally { tab.header[10] = HEADER[10]; SP._cache.clear() }
})

test('다른 사람은 남의 패널로 그 시트를 읽거나 쓰지 못한다 (404, Google 에 아무것도 묻지 않음)', { skip: !db }, async () => {
  const other = await person('서민재', { google: WRITE_SCOPE })
  S.readers.add(other.email); S.writers.add(other.email) // even with the sheet shared with them
  const n = sheets.state.appends.length
  const r = await call(other, 'GET', `/panels/${panel.id}/sheet`)
  assert.equal(r.status, 404, r.text)
  const w = await call(other, 'POST', `/panels/${panel.id}/sheet/rows`, { values: { A: '남의 패널로' } })
  assert.equal(w.status, 404, w.text)
  assert.equal(sheets.state.appends.length, n)
  assert.equal(sheetCalls(other), 0)
  assert.equal((await call(other, 'GET', '/panels/not-a-uuid/sheet')).status, 404)
})

test('Google 연결이 없거나 시트를 볼 권한이 없으면: 무엇이 없는지 말하고 패널을 만들지 않는다 (모델도 부르지 않음)', { skip: !db }, async () => {
  const nobody = await person('오태윤')
  const d0 = designCalls()
  const r = await call(nobody, 'POST', '/panel-apps', { description: `${URL0} 이 내용을 요약해서 보여주는 패널` })
  assert.equal(r.status, 409, r.text)
  assert.equal(r.body.code, 'google_not_connected')
  assert.match(r.body.error, /구글 연결이 필요해요/)
  const viaPanels = await call(nobody, 'POST', '/panels', { description: `${URL0} 요약 패널` })
  assert.equal(viaPanels.body.code, 'google_not_connected')
  // connected, but the sheet is not shared with this account
  const stranger = await person('윤서진', { google: READ_SCOPE })
  const s = await call(stranger, 'POST', '/panel-apps', { description: `${URL0} 이 내용을 요약해서 보여주는 패널` })
  assert.equal(s.status, 403, s.text)
  assert.equal(s.body.code, 'sheet_no_access')
  assert.match(s.body.error, /이 시트를 볼 권한이 없어요/)
  assert.ok(s.body.error.includes(stranger.email), '연결된 계정을 알려 준다')
  // connected without any Drive or Sheets scope
  const mailOnly = await person('정하린', { google: 'openid email https://www.googleapis.com/auth/gmail.readonly' })
  const m = await call(mailOnly, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(m.body.code, 'sheet_read_scope')
  // a sheet that is not there
  const gone = await call(owner, 'POST', '/panel-apps', { description: 'https://docs.google.com/spreadsheets/d/1ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ/edit 요약' })
  assert.equal(gone.status, 404, gone.text)
  assert.equal(gone.body.code, 'sheet_not_found')
  for (const u of [nobody, stranger, mailOnly]) assert.equal((await q('select count(*)::int n from pro_panels where user_id=$1', [u.id])).at(0).n, 0, '패널을 지어내지 않는다')
  assert.equal(designCalls(), d0, '읽지 못한 시트로는 모델에게 설계를 묻지 않는다')
})

test('모델이 다른 탭을 말하면 그 탭을 읽어 다시 설계한다 · 탭 이름은 시트에 있는 것만', { skip: !db }, async () => {
  ANSWER.tab = '보드'
  const keep = ANSWER.columns
  try {
    const r = await call(owner, 'POST', '/panels', { description: `${URL0} 보드 탭으로 패널` })
    assert.equal(r.status, 200, r.text)
    const [row] = await q('select spec from pro_panels where id=$1', [r.body.id])
    assert.equal(row.spec.source.tab, '보드')
    assert.equal(row.spec.source.gid, 812)
    assert.deepEqual(row.spec.source.header, ['일', '상태'])
    ANSWER.tab = '없는 탭'
    const r2 = await call(owner, 'POST', '/panels', { description: `${URL0} 패널` })
    const [row2] = await q('select spec from pro_panels where id=$1', [r2.body.id])
    assert.equal(row2.spec.source.tab, '요청')
  } finally { delete ANSWER.tab; ANSWER.columns = keep }
})

test('상한: 사람마다 적기 · 읽기 횟수를 넘으면 429 sheet_busy 이고 시트에는 적지 않는다', { skip: !db }, async () => {
  const keep = { ...SP.SHEET_CAPS }
  const n = sheets.state.appends.length
  try {
    SP.SHEET_CAPS.appendsPerMinute = 0
    const w = await call(owner, 'POST', `/panels/${panel.id}/sheet/rows`, { values: { A: '상한 넘은 요청' } })
    assert.equal(w.status, 429, w.text)
    assert.equal(w.body.code, 'sheet_busy')
    assert.equal(sheets.state.appends.length, n)
    SP.SHEET_CAPS.readsPerMinute = 0
    SP._cache.clear()
    const r = await call(owner, 'GET', `/panels/${panel.id}/sheet`)
    assert.equal(r.status, 429, r.text)
    assert.match(r.body.error, /조금 뒤 다시 해 주세요/)
  } finally { Object.assign(SP.SHEET_CAPS, { appendsPerMinute: keep.appendsPerMinute, readsPerMinute: keep.readsPerMinute }); SP._cache.clear() }
})

// 2026-11-29 피드백 — 「비공개가 아니라 로그인된 동일 유저 … 가 소유권을 가진 시트인데..」: 자기 시트를 「비공개」라고 하지 않는다.
// 읽기는 그 사람의 Google 연결(그 토큰)로만 하고, 못 읽으면 실제 까닭을 말한다 — 연결 없음 · 연결의 범위가 좁음(다시 연결) · 정말 볼 수 없음.
test('시트 주인이 자기 시트를: 예전 연결(Drive 범위 없음)이면 「비공개」가 아니라 다시 연결하라고 · 다시 연결하면 그 토큰으로 읽는다', { skip: !db }, async () => {
  const me = await person('김하늘', { google: 'openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.events' })
  // the sheet is this very account's own (its owner can read and write it)
  S.readers.add(me.email); S.writers.add(me.email)
  const d0 = designCalls()
  const r = await call(me, 'POST', '/panel-apps', { description: `${URL0} 이 내용을 요약해서 보여주는 패널` })
  assert.equal(r.status, 403, r.text)
  assert.equal(r.body.code, 'sheet_read_scope')
  assert.match(r.body.error, /시트가 막힌 게 아니라 연결할 때 허용한 범위가 좁은 거예요/)
  assert.match(r.body.error, /다시 연결/)
  assert.ok(r.body.error.includes(me.email), '어느 연결인지 말한다')
  assert.doesNotMatch(r.body.error, /비공개/)
  assert.equal(designCalls(), d0)
  // Google itself says the scope is missing (a grant recorded wider than the token is): the same answer, not "no access"
  await connect(me, READ_SCOPE)
  sheets.state.tokens[me.token].scopes = ['openid', 'email']
  const g = await call(me, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(g.body.code, 'sheet_read_scope', g.text)
  assert.doesNotMatch(g.body.error, /비공개/)
  // reconnected with Drive viewing: read with this person's own token, the panel is made
  sheets.state.tokens[me.token].scopes = READ_SCOPE.split(' ')
  const ok = await call(me, 'POST', '/panel-apps', { description: `${URL0} 이 내용을 요약해서 보여주는 패널` })
  assert.equal(ok.status, 200, ok.text)
  assert.equal(ok.body.kind, 'gsheet')
  assert.ok(sheets.state.log.some((l) => l.token === me.token), '그 사람의 토큰으로 읽었다')
  // no refusal anywhere says "private"
  for (const code of ['google_not_connected', 'google_expired', 'sheet_read_scope', 'sheet_write_scope', 'sheet_no_access', 'sheet_not_found', 'sheets_api_off']) {
    const { sheetFail } = await import('../lib/sheetPanels/gsheet.js')
    assert.doesNotMatch(sheetFail(code, { email: me.email }).message, /비공개/, code)
  }
})

test('보기 권한만 있는 시트에 적기: 「볼 수는 있지만 고칠 수는 없어요」(403 sheet_no_edit) · Excel 파일은 「Google Sheets로 저장」', { skip: !db }, async () => {
  const viewer = await person('최보미', { google: WRITE_SCOPE })
  S.readers.add(viewer.email) // a viewer of the sheet, not an editor
  const made = await call(viewer, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(made.status, 200, made.text)
  const n = sheets.state.appends.length
  const w = await call(viewer, 'POST', `/panels/${made.body.panel.id}/sheet/rows`, { values: { A: '보기만 하는 사람의 요청' } })
  assert.equal(w.status, 403, w.text)
  assert.equal(w.body.code, 'sheet_no_edit')
  assert.match(w.body.error, /볼 수는 있지만 고칠 수는 없어요/)
  assert.doesNotMatch(w.body.error, /볼 권한이 없어요|비공개/)
  assert.equal(sheets.state.appends.length, n)
  // an Excel file opened in Google Sheets
  sheets.state.sheets[XLSX_ID].readers.add(owner.email)
  const x = await call(owner, 'POST', '/panel-apps', { description: `https://docs.google.com/spreadsheets/d/${XLSX_ID}/edit?gid=0 요약 패널` })
  assert.equal(x.status, 422, x.text)
  assert.equal(x.body.code, 'sheet_not_native')
  assert.match(x.body.error, /파일 › Google Sheets로 저장/)
  assert.doesNotMatch(x.body.error, /조금 뒤/)
})

test('보관은 패널마다 · 모두 합친 바이트에 끝이 있다 · 너무 큰 응답은 「시트가 너무 커요」', { skip: !db }, async () => {
  SP._cache.clear()
  const u = await person('한서윤', { google: READ_SCOPE })
  S.readers.add(u.email)
  const ids = []
  for (let i = 0; i < 5; i++) {
    const r = await call(u, 'POST', '/panels', { description: `${URL0} 요약 패널 ${i}` })
    assert.equal(r.status, 200, r.text)
    ids.push(r.body.id)
  }
  // two panels on one tab: each its own entry (the second is read, not handed the first one's)
  const a = await call(u, 'GET', `/panels/${ids[0]}/sheet`)
  const b = await call(u, 'GET', `/panels/${ids[1]}/sheet`)
  assert.equal(a.status, 200, a.text)
  assert.equal(b.body.cached, undefined, '다른 패널의 보관분을 쓰지 않는다')
  assert.equal((await call(u, 'GET', `/panels/${ids[1]}/sheet`)).body.cached, true)
  const one = SP._cache.bytes() / SP._cache.size()
  // room for four: a fifth read pushes the oldest out
  const keep = SP.SHEET_CAPS.cacheBytes
  try {
    SP.SHEET_CAPS.cacheBytes = Math.floor(one * 4.5)
    for (const id of ids.slice(2)) assert.equal((await call(u, 'GET', `/panels/${id}/sheet`)).status, 200)
    assert.ok(SP._cache.bytes() <= SP.SHEET_CAPS.cacheBytes, `${SP._cache.bytes()} <= ${SP.SHEET_CAPS.cacheBytes}`)
    assert.equal(SP._cache.size(), 4)
    assert.equal((await call(u, 'GET', `/panels/${ids[0]}/sheet`)).body.cached, undefined, '가장 오래된 것이 빠졌다')
    // one answer that would take most of the room is not kept
    SP._cache.clear()
    SP.SHEET_CAPS.cacheBytes = Math.floor(one * 2)
    await call(u, 'GET', `/panels/${ids[0]}/sheet`)
    assert.equal(SP._cache.size(), 0)
  } finally { SP.SHEET_CAPS.cacheBytes = keep; SP._cache.clear() }
  // an answer from Google over the byte cap
  process.env.PRO_SHEET_PANEL_MAX_BYTES = '300'
  try {
    const big = await call(u, 'GET', `/panels/${ids[3]}/sheet`)
    assert.equal(big.status, 413, big.text)
    assert.equal(big.body.code, 'sheet_too_big')
    assert.match(big.body.error, /시트가 너무 커요/)
  } finally { delete process.env.PRO_SHEET_PANEL_MAX_BYTES; SP._cache.clear() }
})

test('「시트 쓰기 허용」은 연결된 Google 계정을 먼저 제안한다 · 「패널 수정하기」의 모델은 시트의 글을 보지 않고, 제목은 그대로', { skip: !db }, async () => {
  const { consentHint } = await import('../lib/sheetPanels/gsheet.js')
  const u = await person('박도윤')
  await connect(u, READ_SCOPE, 'doyoon.work@example.test')
  S.readers.add('doyoon.work@example.test')
  assert.equal(await consentHint(u.id, u.email), 'doyoon.work@example.test')
  const nobody = await person('이지안')
  assert.equal(await consentHint(nobody.id, nobody.email), nobody.email)
  // revise a sheet panel
  const made = await call(u, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(made.status, 200, made.text)
  const { revisePanel } = await import('../lib/panels.js')
  const before = llm.calls.length
  const n = await revisePanel({ userId: u.id, id: made.body.panel.id, instruction: '상태 건수를 위로' })
  const asked = llm.calls.slice(before).find((c) => /bound to a Google sheet/.test(c.sys))
  assert.ok(asked, 'the revise call')
  for (const word of ['지금 하는 일', '요청자', '결정 · 기다리는 것', 'Lite 작업 요청', '"요청"']) assert.ok(!asked.user.includes(word), word)
  assert.match(asked.user, /"col":"J","role":"status","type":"text"/)
  assert.equal(n.title, made.body.panel.title, '시트 패널의 제목은 모델이 바꾸지 않는다')
  assert.equal(n.spec.source.spreadsheetId, SHEET_ID, '바인딩은 그대로')
  assert.equal(n.spec.script, "$('#x').textContent = panel.sheet.info.title")
})

// 재검토(PR #153): 「시트 쓰기 허용」 동의가 다른 Google 계정으로, 또는 연결에 있던 Gmail 없이 돌아오면 연결을 바꾸지 않는다 — 메일 읽기가 멈추지 않게
test('「시트 쓰기 허용」 동의: 다른 계정 · Gmail 을 뺀 동의는 연결을 바꾸지 않고 까닭을 말한다 · 같은 계정 + Gmail 이면 쓰기 범위가 더해진다', { skip: !db }, async () => {
  const { saveGoogleConsent } = await import('../lib/sheetPanels/gsheet.js')
  const u = await person('송유나')
  const WITH_MAIL = `${READ_SCOPE} https://www.googleapis.com/auth/calendar.events`
  await connect(u, WITH_MAIL, 'yuna.work@example.test')
  const before = await vault.getSecret(u.id, 'oauth', config.google.vaultSite)
  const client = { clientId: 'cid-sheet-test' }
  const tok = (scope) => ({ access_token: `at-new-${crypto.randomBytes(4).toString('hex')}`, refresh_token: 'rt-new', expires_in: 3600, scope })
  const kept = async () => { const now = await vault.getSecret(u.id, 'oauth', config.google.vaultSite); assert.equal(now.access_token, before.access_token); assert.equal(now.username, 'yuna.work@example.test'); assert.equal(now.scope, before.scope) }
  // another Google account
  await assert.rejects(saveGoogleConsent({ userId: u.id, tok: tok(WRITE_SCOPE), me: { email: 'yuna.home@example.test' }, client, tenant: 'localhost', extra: ['sheets'] }),
    (e) => e.code === 'consent_other_account' && /지금 연결된 계정\(yuna\.work@example\.test\)/.test(e.message) && /연결은 그대로 두었어요/.test(e.message))
  await kept()
  // the same account, Gmail unticked
  await assert.rejects(saveGoogleConsent({ userId: u.id, tok: tok('openid email https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets'), me: { email: 'Yuna.Work@example.test' }, client, tenant: 'localhost', extra: ['sheets'] }),
    (e) => e.code === 'consent_dropped_mail' && /메일 권한을 빼면 메일 읽기가 멈춰요/.test(e.message))
  await kept()
  // sheet writing not allowed
  await assert.rejects(saveGoogleConsent({ userId: u.id, tok: tok(READ_SCOPE), me: { email: 'yuna.work@example.test' }, client, tenant: 'localhost', extra: ['sheets'] }), (e) => e.code === 'consent_no_sheets')
  await kept()
  // the same account with Gmail: replaced, now with sheet writing
  const ok = await saveGoogleConsent({ userId: u.id, tok: tok(WRITE_SCOPE), me: { email: 'yuna.work@example.test' }, client, tenant: 'localhost', extra: ['sheets'] })
  assert.deepEqual(ok, { ok: true, missing: null, mail: true })
  const after = await vault.getSecret(u.id, 'oauth', config.google.vaultSite)
  assert.notEqual(after.access_token, before.access_token)
  assert.match(after.scope, /auth\/spreadsheets/)
  // a connection that never had Gmail may add sheet writing without it
  const v = await person('오하은')
  await connect(v, 'openid email https://www.googleapis.com/auth/drive.readonly', 'haeun@example.test')
  const r = await saveGoogleConsent({ userId: v.id, tok: tok('openid email https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets'), me: { email: 'haeun@example.test' }, client, tenant: 'localhost', extra: ['sheets'] })
  assert.equal(r.mail, false)
  // an ordinary (re)connection is as before: another account replaces it
  const w = await saveGoogleConsent({ userId: u.id, tok: tok(WRITE_SCOPE), me: { email: 'yuna.home@example.test' }, client, tenant: 'localhost', extra: [] })
  assert.equal(w.mail, true)
  assert.equal((await vault.getSecret(u.id, 'oauth', config.google.vaultSite)).username, 'yuna.home@example.test')
})

test('읽는 도중에 행을 적으면, 그 읽기(적기 전의 행)는 보관하지 않는다 · 다음 읽기는 새로 읽는다', { skip: !db }, async () => {
  SP._cache.clear()
  const u = await person('임채원', { google: WRITE_SCOPE })
  S.readers.add(u.email); S.writers.add(u.email)
  const made = await call(u, 'POST', '/panel-apps', { description: `${URL0} 요약 패널` })
  assert.equal(made.status, 200, made.text)
  const id = made.body.panel.id
  const total = sheets.tabOf('요청').rows.filter((r) => r[0]).length
  sheets.state.slowOnce = 600 // this read's values come late
  const reading = call(u, 'GET', `/panels/${id}/sheet`)
  await new Promise((r) => setTimeout(r, 100))
  const w = await call(u, 'POST', `/panels/${id}/sheet/rows`, { values: { A: '읽는 도중에 적은 요청' } })
  assert.equal(w.status, 200, w.text)
  const early = await reading
  assert.equal(early.status, 200, early.text)
  assert.equal(early.body.total, total, '도중의 읽기는 적기 전의 행')
  const next = await call(u, 'GET', `/panels/${id}/sheet`)
  assert.equal(next.body.cached, undefined, '적기 전의 읽기를 보관하지 않았다')
  assert.equal(next.body.total, total + 1)
  assert.equal(next.body.rows[0].cells.A, '읽는 도중에 적은 요청')
  SP._cache.clear()
})

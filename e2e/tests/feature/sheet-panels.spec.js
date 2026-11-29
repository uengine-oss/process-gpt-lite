// Google 시트에 붙는 Home 패널 (spec openspec/specs/sheet-panels) — 이 시험이 띄우는 서버 · 화면 · 가짜 Google Sheets API · 가짜 모델.
// 2026-11-29 운영 — 「새 패널 만들기」에 Google 시트 주소를 주었더니 시트를 읽지 않고 담당자 · 메모 같은 열을 지어낸 데이터 앱
// 「시트 요약」이 Lite 폴더에 만들어졌다. 사용자 「내가 원한건 지금 저 실제 라이트 작업에 대한 간략한 뷰와 입력폼를 제공하는 패널인데」 ·
// 「그걸 클릭했을 때는 구글 쪽을 그냥 시트를 직접 열어야 돼요 … 이음오피스를 열면 안 되고」.
//   F-SP-01 「새 패널 만들기」에 시트 주소 → 그 시트의 진짜 열로 요약(상태 별 건수 · 최근 행)과 입력 폼, 머리에 「Google 시트」 표시
//   F-SP-02 폼에서 「시트에 추가」 → 가짜 Google 시트가 입력 칸만 받은 한 행 → 패널의 목록 맨 위
//   F-SP-03 여는 길은 모두 Google: 패널 제목 · 「Google 시트」 표시 · 패널 안 「Google 시트에서 열기」 · 채팅 칩 — 이음오피스 · Drive 사본은 열지 않는다
// Run: RT_REPORT=feature npx playwright test --project=feature tests/feature/sheet-panels.spec.js   (needs the local Supabase)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, freePort, REPO, SERVER } from '../../lib/localStack.js'
import { startFakeSheets, SHEET_ID } from '../../../server/test/fixtures/fake-sheets.mjs'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/sheet-panels/e2e/results')
const TENANT = 'sheetpanel-ui'
const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=0#gid=0`
const GOOGLE = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit#gid=0`
const WRITE_SCOPE = 'openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets'
const DESK = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, locale: 'ko-KR' }

// ---------- the fake model: the sheet panel's design answer; anything else gets nothing to go on ----------
const ANSWER = {
  title: 'Lite 작업 요청', icon: '🛠',
  columns: [{ col: 'A', role: 'input', type: 'longtext', required: true }, { col: 'B', role: 'input' }, { col: 'C', role: 'input' }, { col: 'D', role: 'input' },
    { col: 'E', role: 'input' }, { col: 'F', role: 'input' }, { col: 'J', role: 'status' }, { col: 'K', role: 'info' }, { col: 'L', role: 'info' },
    { col: 'M', role: 'info' }, { col: 'P', role: 'info' }, { col: 'R', role: 'later' }, { col: 'S', role: 'later' }],
  status: 'J', titleCol: 'A', show: ['J', 'K', 'L'], links: ['M', 'P'], recent: 5,
}
const llm = { design: 0 }
function startModel(port) {
  const srv = http.createServer((rq, res) => {
    let raw = ''
    rq.on('data', (c) => { raw += c })
    rq.on('end', () => {
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      const sys = String(body.messages?.[0]?.content || '')
      const design = /Google 시트에 붙는 Home 패널/.test(sys)
      if (design) llm.design++
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: design ? JSON.stringify(ANSWER) : body.tools ? 'DELEGATE' : '{}' }, finish_reason: 'stop' }] }))
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

let S = null, sheets = null, model = null, OW = null, tmpRoot = null
test.beforeAll(async () => {
  test.setTimeout(180_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-sheetpanel-'))
  // the vault's keyring of this test (this process and the server seal and open the same Google connection)
  const keyring = path.join(tmpRoot, 'keyring.json')
  fs.writeFileSync(keyring, JSON.stringify({ current: 'k1', keys: [{ id: 'k1', key: crypto.randomBytes(32).toString('base64') }] }), { mode: 0o600 })
  process.env.PRO_VAULT_KEYRING = keyring
  const F = Number(process.env.RT_FAKE_FROM) || 0
  sheets = await startFakeSheets(F ? freePort(F, 6) : 0)
  const lp = F ? freePort(F + 7, 6) : freePort(8946, 4) || freePort(59981, 5)
  model = await startModel(lp)
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8950, webFrom: Number(process.env.RT_WEB_FROM) || 5350,
    env: { PRO_VAULT_KEYRING: keyring, PRO_GOOGLE_SHEETS_URL: sheets.url, GOOGLE_CLIENT_ID: 'cid-e2e-sheet', GOOGLE_CLIENT_SECRET: 'secret-e2e-sheet',
      PRO_LLM_BASE_URL: `http://127.0.0.1:${lp}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_CONTEXT_ROUTER_URL: '',
      PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_MCP_HUB_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_ONTOLOGY_BOLT_URL: '' } })
  OW = await S.person('pro-rt-sheetpanel-owner@uengine.org', '한지우')
  await S.join?.(OW)
  // 한지우's Google connection (this server's Google Sheets is the fake above), with sheet writing allowed
  const vault = await import(path.join(SERVER, 'lib/vault.js'))
  const { config } = await import(path.join(SERVER, 'config.js'))
  for (const t of ['pro_vault_items', 'pro_vault_keys']) await S.q(`delete from ${t} where user_id=$1`, [OW.id])
  await S.q('delete from pro_panels where user_id=$1', [OW.id])
  await vault.putItem(OW.id, 'oauth', config.google.vaultSite, { username: OW.email, access_token: 'at-e2e-sheet', refresh_token: 'rt-e2e', expires_at: Date.now() + 6 * 3600_000,
    scope: WRITE_SCOPE, client_id: 'cid-e2e-sheet' }, { actor: 'mail' })
  sheets.state.tokens['at-e2e-sheet'] = { email: OW.email, scopes: WRITE_SCOPE.split(' ') }
  const s = sheets.state.sheets[SHEET_ID]
  s.readers.add(OW.email); s.writers.add(OW.email)
})
test.afterAll(async () => {
  if (S) {
    if (OW) {
      for (const t of ['pro_panels', 'pro_vault_items', 'pro_vault_keys', 'pro_vault_audit']) await S.q(`delete from ${t} where user_id=$1`, [OW.id]).catch(() => {})
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [OW.id]).catch(() => {})
    }
    await S.stop()
  }
  await sheets?.close()
  if (model) await new Promise((ok) => model.close(ok))
  if (tmpRoot) fs.rmSync(tmpRoot, { recursive: true, force: true })
})

async function page(browser) {
  const ctx = await browser.newContext({ ...DESK, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', 'light')
  }, [JSON.stringify(OW.session)])
  // (Google itself is not reached from a test: a stand-in page answers its address)
  await ctx.route('https://docs.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google Sheets stand-in</title>Google Sheets' }))
  const p = await ctx.newPage()
  p.errors = []
  p.urls = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  ctx.on('request', (r) => p.urls.push(r.url()))
  return p
}
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
const panelOf = (p) => p.locator('.dock .panel').filter({ has: p.locator('[data-test="panel-gsheet-link"]') }).first()
const frameOf = (p) => panelOf(p).frameLocator('iframe[title="panel"]')
// the panel's frame grows with what it shows (an animated height): wait until it stops before clicking inside it
async function settled(p) {
  let last = -1
  for (let i = 0; i < 40; i++) {
    const h = await panelOf(p).locator('iframe[title="panel"]').evaluate((el) => el.getBoundingClientRect().height)
    if (h === last) return
    last = h
    await p.waitForTimeout(150)
  }
}
// The panel's frame runs in a process of its own (a sandboxed frame): a click on something inside it is not scrolled into the
// Home column's view by the test browser when the frame is taller than what shows. Scroll the column so the target is in the
// middle, as a person would, then click.
async function reveal(p, inner) {
  const y = await inner.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 })
  await panelOf(p).locator('iframe[title="panel"]').evaluate((fr, at) => {
    const dock = fr.closest('.dock')
    dock.scrollTop += fr.getBoundingClientRect().top + at - dock.clientHeight / 2
  }, y)
  await p.waitForTimeout(150)
  return inner
}
// a click that opens a new window: its address
async function opens(p, click) {
  const [w] = await Promise.all([p.context().waitForEvent('page', { timeout: 15_000 }), click()])
  await w.waitForLoadState('domcontentloaded').catch(() => {})
  const url = w.url()
  await w.close()
  return url
}

let P = null
test('F-SP-01 「새 패널 만들기」에 시트 주소: 진짜 열로 요약 · 최근 행 · 입력 폼, 머리에 「Google 시트」 표시', async ({ browser }) => {
  test.setTimeout(180_000)
  P = await page(browser)
  await P.goto('/chat')
  await P.locator('.dock .new').click()
  const box = P.locator('[data-test="chat-composer"] textarea:visible').first()
  await box.fill(`${SHEET_URL} 이 내용을 요약해서 보여주는 패널`)
  await box.press('Enter')
  // the panel comes up on Home, bound to the sheet
  await expect(panelOf(P)).toBeVisible({ timeout: 60_000 })
  await expect(panelOf(P).locator('[data-test="panel-gsheet-link"]')).toHaveAttribute('href', GOOGLE)
  await expect(panelOf(P).locator('[data-test="panel-gsheet-title"]')).toHaveText('Lite 작업 요청')
  const f = frameOf(P)
  await expect(f.locator('[data-test="sheet-row"]')).toHaveCount(3, { timeout: 30_000 })
  await expect(f.locator('[data-test="sheet-row"]').first()).toContainText('패널 요약 보기')
  await expect(f.locator('[data-test="sheet-row"]').first()).toContainText('결정 대기: 화면 모양')
  await expect(f.locator('[data-test="sheet-counts"]')).toContainText('진행 중')
  await expect(f.locator('[data-test="sheet-open"]')).toContainText('Google 시트에서 열기 · Lite 작업 요청 › 요청')
  // the chat says where the data lives, with the chip that opens Google
  await expect(P.locator('[data-test="gsheet-chip"]').last()).toBeVisible({ timeout: 30_000 })
  await expect(P.getByText(/Lite 에 따로 옮겨 두지 않아요/).last()).toBeVisible()
  // nothing invented: no data app, no Lite folder for it
  expect(await S.q('select count(*)::int n from pro_panel_apps where created_by=$1', [OW.id]).then((r) => r[0].n)).toBe(0)
  expect(llm.design).toBe(1)
  await panelOf(P).scrollIntoViewIfNeeded()
  await shot(P, 'f-sp-01-summary')
  // the form: the input columns only (checkboxes for checkbox columns)
  await (await reveal(P, f.locator('[data-test="sheet-add"]'))).click()
  await expect(f.locator('form [data-col]')).toHaveCount(6)
  await expect(f.locator('[data-test="sheet-row"]').first()).toBeHidden()
  await settled(P)
  await expect(f.locator('form input[type="checkbox"][data-col]')).toHaveCount(3)
  await expect(f.locator('form [data-col="G"], form [data-col="J"], form [data-col="R"]')).toHaveCount(0)
  await shot(P, 'f-sp-01-form')
  expect(P.errors).toEqual([])
})

test('F-SP-02 폼에서 「시트에 추가」: 가짜 Google 시트가 입력 칸만 받은 한 행 → 목록 맨 위', async () => {
  test.setTimeout(120_000)
  const f = frameOf(P)
  await f.locator('form [data-col="A"]').fill('주간 보고 자동으로 모으기')
  await f.locator('form [data-col="B"]').fill('한지우')
  await (await reveal(P, f.locator('form [data-col="D"]'))).check()
  await (await reveal(P, f.locator('[data-test="sheet-submit"]'))).click()
  await expect(f.locator('#sp-note')).toContainText('시트에 추가했어요 (5행)', { timeout: 30_000 })
  expect(sheets.state.appends).toHaveLength(1)
  expect(sheets.state.appends[0].values).toEqual(['주간 보고 자동으로 모으기', '한지우', null, true, null, null])
  expect(sheets.state.appends[0].query.valueInputOption).toBe('RAW')
  await expect(f.locator('[data-test="sheet-row"]').first()).toContainText('주간 보고 자동으로 모으기')
  await expect(f.locator('[data-test="sheet-row"]')).toHaveCount(4)
  await settled(P)
  await shot(P, 'f-sp-02-added')
})

test('F-SP-03 여는 길은 모두 Google: 제목 · 「Google 시트」 표시 · 「Google 시트에서 열기」 · 메뉴 · 채팅 칩 — 이음오피스 · Drive 사본은 열지 않는다', async () => {
  test.setTimeout(120_000)
  const before = P.urls.length
  expect(await opens(P, () => panelOf(P).locator('[data-test="panel-gsheet-title"]').click())).toBe(GOOGLE)
  expect(await opens(P, () => panelOf(P).locator('[data-test="panel-gsheet-link"]').click())).toBe(GOOGLE)
  const inFrame = await reveal(P, frameOf(P).locator('[data-test="sheet-open"]'))
  expect(await opens(P, () => inFrame.click())).toBe(GOOGLE)
  await panelOf(P).hover()
  await panelOf(P).locator('.more').click()
  expect(await opens(P, () => panelOf(P).locator('[data-test="panel-gsheet-open"]').click())).toBe(GOOGLE)
  expect(await opens(P, () => P.locator('[data-test="gsheet-chip"]').last().click())).toBe(GOOGLE)
  const after = P.urls.slice(before)
  expect(after.filter((u) => /\/office\/|\/outputs\/drive|\/panel-apps\/[^/]+\/sheet\b/.test(u)), '이음오피스 · Drive 사본 · 데이터 앱 시트로 가지 않는다').toEqual([])
  await expect(P.locator('.oef iframe.frm')).toHaveCount(0)
  expect(P.errors).toEqual([])
})

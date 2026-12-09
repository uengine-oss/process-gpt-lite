// ZIP 을 폴더처럼 열기 (2026-12-09 사용자: 「…우리 폴더나 업로드한 파일이든 이메일에 첨부된 zip 파일에 대한 적절한 대응을 할 수 있게, 이거 하나의
// 폴더처럼 이렇게 눌러서 보면 안쪽의 내용을 … 파일 열어보기라든지 이런 것들이 가능해야」 — 휴대폰 Home 「검토」 카드의 메일 ZIP 첨부 아래
// 「앱 안에서 열지 않는 형식이에요 · 내려받기」뿐이던 것). change openspec/changes/zip-as-folder, 서버 lib/zipRead.js · lib/zipFolder.js ·
// routes/zip.js, 화면 ZipSheet.vue · ZipBrowser.vue · src/zipView.js.
//   F-ZIP-00 (RT_ZIP_BEFORE=1 일 때만 — 고치기 전 코드에서) ZIP 칩을 누르면 「앱 안에서 열지 않는 형식이에요 · 내려받기」뿐
//   F-ZIP-01 PC 1280: Home 검토 카드 → 메일 시트의 「가나정밀 리드 자료.zip」 → 폴더처럼 목록(파일 4개 · 견적 · 도면 폴더) → CSV 가 표로 →
//            ‹ 목록 → 견적 폴더 → 견적서.pdf 가 이음오피스 PDF(읽기 전용, 비공개 서명 주소 zip/…) → 경로로 맨 위 → CP949 이름 「도면/가나정밀 도면.txt」
//            → 못 여는 「설비 로그.bin」은 그 파일만 「내려받기」(이름 그대로) · 공개 주소 없음 · 닫으면 메일 시트
//   F-ZIP-02 휴대폰 390(밝은): 같은 흐름 — 화면 전체 시트, 들어가고 나오기, CSV, 옆으로 넘치지 않음
//   F-ZIP-03 휴대폰 390(밤): 목록 · CSV 화면
//   F-ZIP-04 채팅에 올린 ZIP 카드(PC 1280 · 휴대폰 390): 카드를 누르면 같은 보기 — 안의 그림은 그 자리에서, 메모는 글로
//   F-ZIP-05 공유 폴더 안의 ZIP(PC 1280 · 휴대폰 390): 파일 미리보기 안에서 폴더처럼 → CSV
//   F-ZIP-06 안전: 암호 걸린 항목(알림) · 경로 탈출 항목(따로 「열지 않는 항목」) · 압축 비율 폭탄 항목(까닭) · 깨진 ZIP(까닭) — PC 1280
//   F-ZIP-07 권한(HTTP): 메일 주인이 아닌 사람 · 카드의 방 주인이 아닌 사람 · 폴더 구성원이 아닌 사람은 목록 · 항목 모두 못 봄, 폴더에서 빠지면
//            받아 둔 주소도 막힘, 서명을 바꾼 주소 403
// 자기 스택(lib/localStack.js — 테넌트 zipfolder-ui, BFF 8960~ · Vite 5360~), 실제 이음오피스 편집기(lib/officeHost.js, 5415~), 이 파일이 띄우는
// 가짜 Google(Gmail 원문 · 첨부, 8967~). 모델 · deepagents · completion 은 부르지 않는다. 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤 · 가나정밀).
// 메일은 대역이다(가짜 Gmail 이 돌려주는 메일 — 실제 광고 플랫폼 메일이 아님).
//   RT_OFFICE_HOST_DIR=/path/to/process-gpt-office-host  cd e2e && npx playwright test --project=feature tests/feature/zip-folder.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startStack, freePort, REPO, SERVER } from '../../lib/localStack.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'
import { PNG } from '../../lib/seed.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/zip-folder/e2e/results')
const TENANT = 'zipfolder-ui'
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const BEFORE = process.env.RT_ZIP_BEFORE === '1'
const req = createRequire(path.join(SERVER, 'package.json'))
const { makeZip, cp949Bytes } = await import(path.join(SERVER, 'test/fixtures/zipMake.mjs'))

// ---------- what the archives hold (made up: 가나정밀 · 윤가람 · 정하윤) ----------
const ZIPNAME = '가나정밀 리드 자료.zip'
const CSV = '이름,회사,연락처,문의 내용\n윤가람,가나정밀,010-0000-1201,설비 견적 문의\n정하윤,가나정밀,010-0000-1202,도입 일정 상담\n한도윤,나래기공,010-0000-1203,샘플 요청\n'
const MEMO = '# 도면 메모\n\n- 2층 설비 배치는 견적서 2쪽 기준\n- 현장 확인: 12월 셋째 주\n'
const SUBJECT = '새로운 잠재 고객이 있습니다'
const SENDER = '광고 알림(대역) <noreply@ads.example>'
const CARD_TEXT = '가나정밀 광고로 들어온 신규 잠재 고객 데이터 확인'
const MAIL_ID = 'g-zip-leads-1'
const SAFE_ID = 'g-zip-safety-1'
const SAFE_SUBJECT = '보안 점검용 묶음'
let S, host, OW, MATE, OUT, keyring, pgptRoot, tmpRoot, google, PDF, LEADS, SAFE, BROKEN, CHATZIP

// ---------- the fake Google: the mails as Gmail keeps them ----------
const gmail = { mails: {} }
function startGoogle(port) {
  const srv = http.createServer((rq, res) => {
    const u = new URL(rq.url, 'http://x')
    const m = /^\/gmail\/v1\/users\/me\/messages\/([^/?]+)$/.exec(u.pathname)
    const raw = m && gmail.mails[m[1]]
    if (raw && u.searchParams.get('format') === 'minimal') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ id: m[1], sizeEstimate: raw.length })) }
    if (raw && u.searchParams.get('format') === 'raw') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ id: m[1], threadId: `thr-${m[1]}`, raw: raw.toString('base64url') })) }
    res.writeHead(404, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: 'not found' } }))
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

// ---------- the page ----------
async function page(browser, who, opts = DESK, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  p.urls = []
  p.bodies = []
  p.on('request', (r) => p.urls.push(r.url()))
  p.on('response', async (r) => { if (/\/api\//.test(r.url()) && /json/.test(r.headers()['content-type'] || '')) p.bodies.push(await r.text().catch(() => '')) })
  return p
}
const noPublic = (p) => {
  const bad = [...p.urls, ...p.bodies].filter((x) => /\/storage\/v1\/object\/public\//.test(x) && /zip/i.test(x) && !/\/att\//.test(x))
  expect(bad, '압축 파일 안의 파일에 공개 주소가 없다').toEqual([])
}
const shot = async (p, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const sheetOf = (p) => p.locator('[data-test="mail-sheet"]')
const chipOf = (p, name) => sheetOf(p).locator(`[data-test="mail-attachment"][data-file="${name}"]`)
const zipOf = (p) => p.locator('[data-test="zip-sheet"]')
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const rowsOf = (scope) => scope.locator('[data-test="zip-folder"], [data-test="zip-file"]')

async function freshCard(who, { mailId = MAIL_ID, subject = SUBJECT, text = CARD_TEXT } = {}) {
  await S.q('delete from pro_actions where user_id=$1', [who.id])
  const [a] = await S.q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,'Review',$2,$3,$4) returning *`,
    [who.id, text, '첨부된 압축 파일의 잠재 고객 목록을 정리해 주세요.', { mail_id: mailId, thread_id: `thr-${mailId}`, from: SENDER, subject, kind: 'task' }])
  return a
}
async function openSheet(p, a, { phone = false } = {}) {
  await p.goto('/chat')
  if (phone) await p.locator('.seg button').filter({ hasText: '홈' }).click()
  await p.locator(`[data-test="action-card"][data-action-id="${a.id}"]`).click()
  await expect(sheetOf(p).locator('[data-test="mail-original"]')).toContainText('noreply@ads.example', { timeout: 30_000 })
}
// the PDF the archive holds: a 가나정밀 quote, printed by the browser (Korean in it)
async function quotePdf(browser) {
  const ctx = await browser.newContext()
  const pg = await ctx.newPage()
  await pg.setContent(`<html><body style="font-family: sans-serif; padding: 48px">
    <h1 style="font-size: 30px">견적서</h1><p style="color:#555">가나정밀 귀하 · 견적 번호 Q-1209 · 2026-12-09</p>
    <table style="border-collapse: collapse; width: 100%; margin-top: 24px; font-size: 16px" border="1" cellpadding="10">
      <tr style="background:#f3f5fa"><th>품목</th><th>수량</th><th>단가</th><th>금액</th></tr>
      <tr><td>정밀 가공 설비 A형</td><td>2</td><td>12,000,000</td><td>24,000,000</td></tr>
      <tr><td>설치 · 시운전</td><td>1</td><td>3,000,000</td><td>3,000,000</td></tr>
      <tr><td colspan="3"><b>합계</b></td><td><b>27,000,000</b></td></tr></table>
    <p style="margin-top: 32px; color:#777">이 견적서는 시연용으로 지어낸 것입니다.</p></body></html>`)
  const buf = await pg.pdf({ format: 'A4' })
  await ctx.close()
  return buf
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  test.skip(!officeHostDir(), '빌드된 office-host 가 없음 (RT_OFFICE_HOST_DIR — 그 저장소 README §9)')
  fs.mkdirSync(SHOTS, { recursive: true })
  const root = tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-zipfolder-'))
  keyring = path.join(root, 'keyring.json')
  fs.writeFileSync(keyring, JSON.stringify({ current: 'k1', keys: [{ id: 'k1', key: crypto.randomBytes(32).toString('base64') }] }), { mode: 0o600 })
  process.env.PRO_VAULT_KEYRING = keyring
  const { PGPT_ROOT } = await import('../../lib/env.js')
  pgptRoot = path.join(root, 'pgpt')
  fs.mkdirSync(path.join(pgptRoot, 'services', 'deepagents', 'workspace'), { recursive: true })
  fs.symlinkSync(path.join(PGPT_ROOT || path.join(os.homedir(), 'process-gpt'), '.env'), path.join(pgptRoot, '.env'))
  PDF = await quotePdf(browser)
  LEADS = makeZip([
    { name: '가나정밀 리드 목록.csv', data: CSV },
    { name: '견적/견적서.pdf', data: PDF },
    { name: 'x', nameBytes: cp949Bytes('도면/가나정밀 도면.txt'), data: Buffer.from(MEMO, 'utf8') },
    { name: '설비 로그.bin', data: crypto.randomBytes(2048), method: 0 },
    { name: '__MACOSX/._가나정밀 리드 목록.csv', data: 'mac' },
  ])
  SAFE = makeZip([
    { name: '정상 메모.txt', data: '열리는 파일이에요.' },
    { name: '계약서.pdf', data: 'secret', encrypted: true },
    { name: '../../밖으로.sh', data: 'echo no' },
    { name: '압축 폭탄.bin', data: Buffer.alloc(4 * 1024 * 1024) },
  ])
  BROKEN = Buffer.concat([Buffer.from('PK\u0003\u0004'), crypto.randomBytes(600)])
  CHATZIP = makeZip([{ name: '현장/설비 사진.png', data: PNG(480, 270, [31, 111, 209]), method: 0 }, { name: '현장 메모.txt', data: '가나정밀 2층 설비 배치 확인' }])
  const MailComposer = req('nodemailer/lib/mail-composer')
  gmail.mails[MAIL_ID] = await new MailComposer({ from: SENDER, to: '윤가람 <garam@lite.example>', subject: SUBJECT,
    text: '광고로 들어온 새로운 잠재 고객 목록을 압축 파일로 보내 드립니다.\n(시연용 대역 메일입니다.)',
    attachments: [{ filename: ZIPNAME, content: LEADS, contentType: 'application/zip' }] }).compile().build()
  gmail.mails[SAFE_ID] = await new MailComposer({ from: SENDER, to: '윤가람 <garam@lite.example>', subject: SAFE_SUBJECT, text: '점검용 묶음 둘입니다.',
    attachments: [{ filename: '보안 점검 묶음.zip', content: SAFE, contentType: 'application/zip' }, { filename: '깨진 묶음.zip', content: BROKEN, contentType: 'application/zip' }] }).compile().build()
  host = await startOfficeHost({ from: Number(process.env.RT_OFFICE_FROM) || 5415 })
  google = await startGoogle(freePort(Number(process.env.RT_FAKE_FROM) || 8967, 6))
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8960, webFrom: Number(process.env.RT_WEB_FROM) || 5360, officeTarget: host.url,
    env: { PGPT_ROOT: pgptRoot, PRO_VAULT_KEYRING: keyring, PRO_OFFICE_HOST_URL: host.url, PRO_GOOGLE_GMAIL_URL: `http://127.0.0.1:${google.address().port}/gmail/v1`,
      PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_MEMENTO_URL: 'http://127.0.0.1:9',
      PRO_MCP_HUB_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_ZIP_CACHE_DIR: path.join(root, 'zip-cache') } })
  OW = await S.person('pro-rt-zipfolder-owner@uengine.org', '윤가람')
  MATE = await S.person('pro-rt-zipfolder-mate@uengine.org', '정하윤')
  OUT = await S.person('pro-rt-zipfolder-out@uengine.org', '한도윤')
  for (const u of [OW, MATE, OUT]) await S.join(u)
  const vault = await import(path.join(SERVER, 'lib/vault.js'))
  const { config } = await import(path.join(SERVER, 'config.js'))
  for (const u of [OW, OUT]) {
    await S.q('delete from pro_vault_items where user_id=$1', [u.id]); await S.q('delete from pro_vault_keys where user_id=$1', [u.id])
    await vault.putItem(u.id, 'oauth', config.google.vaultSite, { username: u.email, access_token: 'at-e2e', refresh_token: 'rt-e2e', expires_at: Date.now() + 6 * 3600_000,
      scope: 'openid email https://www.googleapis.com/auth/gmail.readonly', client_id: 'cid-e2e' }, { actor: 'mail' })
    await S.q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'gmail',$2) on conflict (user_id) do update set provider='gmail', address=$2`, [u.id, u.email])
  }
})
test.afterAll(async () => {
  if (S) {
    const { admin } = await import(path.join(SERVER, 'lib/supa.js'))
    for (const u of [OW, MATE, OUT].filter(Boolean)) {
      for (const t of ['pro_actions', 'pro_mail_accounts', 'pro_vault_items', 'pro_vault_keys', 'pro_vault_audit']) await S.q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      for (const [bucket, prefix] of [['lite-private', `mail/${TENANT}/${u.id}/`], ['lite-private', `zip/${TENANT}/${u.id}/`], ['files', `pgpt-pro/${u.id}/att/`]]) {
        const keys = (await S.q(`select name from storage.objects where bucket_id=$1 and starts_with(name, $2)`, [bucket, prefix]).catch(() => [])).map((x) => x.name)
        if (keys.length) await admin.storage.from(bucket).remove(keys).catch(() => {})
      }
    }
    await S.stop()
  }
  if (google) await new Promise((ok) => google.close(ok))
  await host?.stop()
  if (tmpRoot) fs.rmSync(tmpRoot, { recursive: true, force: true })
})

// ---------- before the change ----------
test('F-ZIP-00 (고치기 전 코드) 메일 ZIP 칩을 누르면 「앱 안에서 열지 않는 형식이에요 · 내려받기」뿐', async ({ browser }) => {
  test.skip(!BEFORE, 'RT_ZIP_BEFORE=1 일 때만(고치기 전 코드의 작업 트리에서)')
  const a = await freshCard(OW)
  for (const [opts, tag, phone] of [[DESK, '1280', false], [PHONE, '390', true]]) {
    const p = await page(browser, OW, opts)
    await openSheet(p, a, { phone })
    await chipOf(p, ZIPNAME).locator('[data-test="mail-attachment-open"]').click()
    await expect(chipOf(p, ZIPNAME).locator('[data-test="mail-attachment-download"]')).toContainText('앱 안에서 열지 않는 형식이에요', { timeout: 30_000 })
    await expect(p.locator('[data-test="zip-sheet"]')).toHaveCount(0)
    await shot(p, `zip00-before-${tag}`)
    await p.context().close()
  }
})

// ---------- a mail's attachment ----------
test('F-ZIP-01 PC: 메일 시트의 ZIP → 폴더처럼 목록 → CSV 표 · 하위 폴더의 PDF(이음오피스, 읽기 전용) · CP949 이름 · 못 여는 형식은 그 파일만 내려받기', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(240_000)
  const a = await freshCard(OW)
  const p = await page(browser, OW)
  await openSheet(p, a)
  await expect(chipOf(p, ZIPNAME).locator('.fx')).toHaveText('ZIP')
  await chipOf(p, ZIPNAME).locator('[data-test="mail-attachment-open"]').click()
  const z = zipOf(p)
  await expect(z.locator('[data-test="zip-browser"]')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
  await expect(z.locator('[data-test="zip-name"]')).toHaveText(ZIPNAME)
  // the folders first, then the files; a Mac's own entry left out
  await expect(rowsOf(z)).toHaveText([/견적\s*파일 1개/, /도면\s*파일 1개/, /가나정밀 리드 목록\.csv/, /설비 로그\.bin/])
  await expect(z.locator('[data-test="zip-summary"]')).toContainText('파일 4개')
  await expect(z.locator('[data-test="zip-summary"]')).toContainText('숨은 파일 1개')
  await expect(sheetOf(p)).toBeVisible()
  await shot(p, 'zip01-1-list-1280')
  // the CSV: a table, in place
  await z.locator('[data-test="zip-file"][data-path="가나정밀 리드 목록.csv"]').click()
  const e = z.locator('[data-test="zip-entry"]')
  await expect(e).toHaveAttribute('data-kind', 'text')
  await expect(e.locator('table')).toContainText('윤가람', { timeout: 15_000 })
  await expect(e.locator('table')).toContainText('도입 일정 상담')
  await shot(p, 'zip01-2-csv-1280')
  // ‹ back to the list, into 견적, the PDF in IeumOffice (read only, a private signed address of that entry only)
  await z.locator('[data-test="zip-back"]').click()
  await z.locator('[data-test="zip-folder"][data-path="견적"]').click()
  await expect(z.locator('[data-test="zip-crumb-now"]')).toHaveText('견적')
  await z.locator('[data-test="zip-file"][data-path="견적/견적서.pdf"]').click()
  await expect(e).toHaveAttribute('data-kind', 'office')
  const frame = e.locator('.oef iframe.frm')
  await expect(frame).toHaveAttribute('src', /\/office\/pdf\/\?src=/, { timeout: 30_000 })
  const src = new URL(await frame.getAttribute('src'), S.web)
  expect(src.searchParams.get('src')).toMatch(new RegExp(`/storage/v1/object/sign/lite-private/zip/${TENANT}/${OW.id}/[0-9a-f]{24}/[0-9a-f]{24}\\.pdf\\?token=`))
  expect(src.searchParams.get('readonly')).toBe('1')
  await p.waitForTimeout(6000)
  await shot(p, 'zip01-3-pdf-1280')
  // back, the way back to the top, the folder whose name came in CP949
  await z.locator('[data-test="zip-back"]').click()
  await expect(z.locator('[data-test="zip-crumb-now"]')).toHaveText('견적')
  await z.locator('[data-test="zip-crumb-top"]').click()
  await z.locator('[data-test="zip-folder"][data-path="도면"]').click()
  await z.locator('[data-test="zip-file"][data-path="도면/가나정밀 도면.txt"]').click()
  await expect(e.locator('.codev')).toContainText('2층 설비 배치는 견적서 2쪽 기준')
  await z.locator('[data-test="zip-back"]').click()
  await z.locator('[data-test="zip-crumb-top"]').click()
  // a format the app does not open: that file only, under its own name
  await z.locator('[data-test="zip-file"][data-path="설비 로그.bin"]').click()
  await expect(e.locator('[data-test="zip-no-viewer"]')).toContainText('앱 안에서 열지 않는 형식이에요')
  const [dl] = await Promise.all([p.waitForEvent('download'), e.locator('[data-test="zip-no-viewer"] button').click()])
  expect(dl.suggestedFilename()).toBe('설비 로그.bin')
  expect(fs.readFileSync(await dl.path()).length).toBe(2048)
  await shot(p, 'zip01-4-download-1280')
  // Esc: the file first, then the sheet — back to the mail sheet
  await p.keyboard.press('Escape')
  await expect(e).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(z).toHaveCount(0)
  await expect(sheetOf(p)).toBeVisible()
  noPublic(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

for (const theme of ['light', 'dark']) {
  test(`F-ZIP-0${theme === 'light' ? 2 : 3} 휴대폰 390(${theme === 'light' ? '밝은' : '밤'}): 화면 전체의 ZIP 보기 — 들어가고 나오기 · CSV · 옆으로 넘치지 않음`, async ({ browser }) => {
    test.skip(BEFORE)
    test.setTimeout(180_000)
    const a = await freshCard(OW)
    const p = await page(browser, OW, PHONE, { theme })
    await openSheet(p, a, { phone: true })
    await chipOf(p, ZIPNAME).locator('[data-test="mail-attachment-open"]').click()
    const z = zipOf(p)
    await expect(z.locator('[data-test="zip-browser"]')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
    const box = await z.locator('.zsheet').boundingBox()
    expect(Math.round(box.width)).toBe(390)
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `zip0${theme === 'light' ? 2 : 3}-1-list-390-${theme}`)
    await z.locator('[data-test="zip-folder"][data-path="도면"]').click()
    await expect(z.locator('[data-test="zip-crumb-now"]')).toHaveText('도면')
    await expect(rowsOf(z)).toHaveText([/가나정밀 도면\.txt/])
    await z.locator('[data-test="zip-crumb-top"]').click()
    await z.locator('[data-test="zip-file"][data-path="가나정밀 리드 목록.csv"]').click()
    await expect(z.locator('[data-test="zip-entry"] table')).toContainText('정하윤', { timeout: 15_000 })
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `zip0${theme === 'light' ? 2 : 3}-2-csv-390-${theme}`)
    await z.locator('[data-test="zip-back"]').click()
    await z.locator('[data-test="zip-close"]').click()
    await expect(z).toHaveCount(0)
    await expect(sheetOf(p)).toBeVisible()
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

// ---------- a file card in a chat ----------
async function chatZipCard(who) {
  const main = (await S.api(who.token, '/threads'))[0]
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/zip', 'X-File-Name': encodeURIComponent('현장 사진 묶음.zip') }, body: CHATZIP })
  expect(r.status).toBe(200)
  const up = await r.json()
  const [m] = await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','file',$2) returning *`, [main.id, { name: up.name, url: up.url, key: up.key, size: up.size, type: up.type, ext: 'zip' }])
  return m
}
test('F-ZIP-04 채팅에 올린 ZIP 카드 → 같은 보기 — 안의 그림은 그 자리에서, 메모는 글로 (PC 1280 · 휴대폰 390)', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(180_000)
  const m = await chatZipCard(OW)
  for (const [opts, tag] of [[DESK, '1280'], [PHONE, '390']]) {
    const p = await page(browser, OW, opts)
    await p.goto('/chat')
    if (tag === '390') await p.locator('.seg button').filter({ hasText: '채팅' }).click().catch(() => {})
    const card = p.locator('[data-test="file-card"]', { hasText: '현장 사진 묶음.zip' }).last()
    await expect(card).toBeVisible({ timeout: 30_000 })
    await card.locator('button.file').click()
    const z = zipOf(p)
    await expect(z.locator('[data-test="zip-browser"]')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
    await expect(rowsOf(z)).toHaveText([/현장\s*파일 1개/, /현장 메모\.txt/])
    await shot(p, `zip04-1-chat-list-${tag}`)
    await z.locator('[data-test="zip-folder"][data-path="현장"]').click()
    await z.locator('[data-test="zip-file"][data-path="현장/설비 사진.png"]').click()
    const img = z.locator('[data-test="zip-entry"] img')
    await expect.poll(() => img.evaluate((el) => el.naturalWidth), { timeout: 15_000 }).toBe(480)
    expect(await img.getAttribute('src')).toMatch(/\/api\/zip\/raw\?f=[\w-]+&e=[\w-]+&u=[0-9a-f-]{36}&exp=\d+&sig=[\w-]{43}$/)
    expect(await img.getAttribute('src')).not.toMatch(/token=|eyJ/)
    await shot(p, `zip04-2-chat-image-${tag}`)
    if (tag === '390') expect(await noOverflow(p)).toBe(true)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  expect(m.id).toBeTruthy()
})

// ---------- a shared folder's file ----------
let FOLDER = null
async function zipFolder() {
  if (FOLDER) return FOLDER
  const f = await S.api(OW.token, '/folders', { method: 'POST', body: { name: `가나정밀 영업 ${crypto.randomBytes(2).toString('hex')}` } })
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${encodeURIComponent(f.slug)}/files?path=${encodeURIComponent(`자료/${ZIPNAME}`)}`, { method: 'POST', headers: { Authorization: `Bearer ${OW.token}`, 'Content-Type': 'application/octet-stream' }, body: LEADS })
  expect(r.status).toBe(200)
  FOLDER = f
  return f
}
test('F-ZIP-05 공유 폴더 안의 ZIP → 파일 미리보기 안에서 폴더처럼 → CSV (PC 1280 · 휴대폰 390)', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(180_000)
  const f = await zipFolder()
  for (const [opts, tag] of [[DESK, '1280'], [PHONE, '390']]) {
    const p = await page(browser, OW, opts)
    await p.goto(`/folders/${encodeURIComponent(f.slug)}?file=${encodeURIComponent(`자료/${ZIPNAME}`)}`)
    const zb = p.locator('[data-test="zip-browser"]')
    await expect(zb).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
    await expect(rowsOf(zb)).toHaveText([/견적/, /도면/, /가나정밀 리드 목록\.csv/, /설비 로그\.bin/])
    await shot(p, `zip05-1-folder-list-${tag}`)
    await zb.locator('[data-test="zip-file"][data-path="가나정밀 리드 목록.csv"]').click()
    await expect(zb.locator('[data-test="zip-entry"] table')).toContainText('한도윤', { timeout: 15_000 })
    await shot(p, `zip05-2-folder-csv-${tag}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

// ---------- safety ----------
test('F-ZIP-06 안전: 암호 걸린 항목 알림 · 경로 탈출 항목은 따로 · 압축 폭탄 항목은 까닭 · 깨진 ZIP 은 까닭', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(180_000)
  const a = await freshCard(OW, { mailId: SAFE_ID, subject: SAFE_SUBJECT, text: '보안 점검용 묶음 확인' })
  const p = await page(browser, OW)
  await openSheet(p, a)
  await chipOf(p, '보안 점검 묶음.zip').locator('[data-test="mail-attachment-open"]').click()
  const z = zipOf(p)
  await expect(z.locator('[data-test="zip-browser"]')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 })
  await expect(z.locator('[data-test="zip-encrypted"]')).toContainText('암호가 걸린 압축 파일이에요')
  await expect(z.locator('[data-test="zip-file"][data-path="계약서.pdf"]')).toHaveAttribute('data-why', 'encrypted')
  await expect(z.locator('[data-test="zip-file"][data-path="압축 폭탄.bin"] [data-test="zip-why"]')).toHaveText('풀면 지나치게 커지는 파일이라 열지 않아요')
  // the name that climbs out is not a file of this folder: apart, under its raw name
  await expect(rowsOf(z)).toHaveText([/계약서\.pdf/, /압축 폭탄\.bin/, /정상 메모\.txt/])
  await z.locator('[data-test="zip-blocked"] .bhead').click()
  await expect(z.locator('[data-test="zip-blocked-item"]')).toHaveText([/\.\.\/\.\.\/밖으로\.sh\s*압축 파일 밖을 가리키는 경로라 열지 않아요/])
  await shot(p, 'zip06-1-safety-1280')
  await z.locator('[data-test="zip-file"][data-path="계약서.pdf"]').click()
  await expect(z.locator('[data-test="zip-entry-error"]')).toContainText('암호가 걸려 있어 열 수 없어요')
  await z.locator('[data-test="zip-back"]').click()
  await z.locator('[data-test="zip-file"][data-path="정상 메모.txt"]').click()
  await expect(z.locator('[data-test="zip-entry"] .codev')).toContainText('열리는 파일이에요.')
  await z.locator('[data-test="zip-close"]').click()
  // a damaged ZIP: said so, nothing else
  await chipOf(p, '깨진 묶음.zip').locator('[data-test="mail-attachment-open"]').click()
  await expect(z.locator('[data-test="zip-error"]')).toContainText('압축 파일이 깨져 있어 열 수 없어요', { timeout: 30_000 })
  await shot(p, 'zip06-2-broken-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// ---------- who may ----------
test('F-ZIP-07 권한: 원본을 볼 수 없는 사람은 목록 · 항목 모두 못 봄 — 메일 · 채팅 카드 · 공유 폴더, 폴더에서 빠지면 받아 둔 주소도', async () => {
  test.skip(BEFORE)
  const status = async (who, p, body) => {
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return { status: r.status, body: await r.json().catch(() => null) }
  }
  const get = (u) => fetch(`http://127.0.0.1:${S.apiPort}/api${u}`)
  // a mail's attachment: its owner only
  const a = await freshCard(OW)
  const plan = await S.api(OW.token, `/mail/attachments/${a.id}/0/open`, { method: 'POST', body: { name: ZIPNAME } })
  expect(plan.how).toBe('zip')
  const mail = plan.from
  expect((await status(OW, '/zip/list', { from: mail })).status).toBe(200)
  expect((await status(OUT, '/zip/list', { from: mail })).status).toBe(404)
  expect((await status(OUT, '/zip/link', { from: mail, path: '가나정밀 리드 목록.csv' })).status).toBe(404)
  expect((await status(OUT, '/zip/editor', { from: mail, path: '견적/견적서.pdf' })).status).toBe(404)
  // a chat's card: its room's owner only
  const m = await chatZipCard(OW)
  const card = { kind: 'card', msg: m.id }
  expect((await status(OW, '/zip/list', { from: card })).status).toBe(200)
  expect((await status(OUT, '/zip/list', { from: card })).status).toBe(404)
  // a shared folder's file: its members only — and one who leaves it loses an address they already had
  const f = await zipFolder()
  const folder = { kind: 'folder', slug: f.slug, path: `자료/${ZIPNAME}` }
  expect((await status(MATE, '/zip/list', { from: folder })).status).toBe(403)
  await S.api(OW.token, `/folders/${encodeURIComponent(f.slug)}/members`, { method: 'POST', body: { type: 'user', id: MATE.id, role: 'viewer' } })
  expect((await status(MATE, '/zip/list', { from: folder })).status).toBe(200)
  const k = await status(MATE, '/zip/link', { from: folder, path: '가나정밀 리드 목록.csv' })
  expect(k.status).toBe(200)
  const got = await get(k.body.url)
  expect(got.status).toBe(200)
  expect(await got.text()).toBe(CSV)
  // an address altered (another person, another file): refused
  expect((await get(k.body.url.replace(/u=[^&]+/, `u=${OUT.id}`))).status).toBe(403)
  expect((await get(k.body.url.replace(/e=[^&]+/, `e=${Buffer.from('설비 로그.bin').toString('base64url')}`))).status).toBe(403)
  await S.api(OW.token, `/folders/${encodeURIComponent(f.slug)}/members/user/${MATE.id}`, { method: 'DELETE' })
  expect((await status(MATE, '/zip/list', { from: folder })).status).toBe(403)
  expect((await get(k.body.url)).status).toBe(403)
  fs.writeFileSync(path.join(SHOTS, 'zip07-permissions.txt'), [
    'F-ZIP-07 권한 (HTTP, 자체 스택)',
    'mail  : 주인 200 · 다른 사람 list/link/editor 404',
    'card  : 방 주인 200 · 다른 사람 404',
    'folder: 구성원 아님 403 → viewer 로 넣으면 200 · raw 200 → 빼면 list 403 · 받아 둔 raw 403',
    'raw   : 사람(u)을 바꾼 주소 403 · 항목(e)을 바꾼 주소 403',
  ].join('\n') + '\n')
})

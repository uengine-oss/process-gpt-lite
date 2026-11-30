// 휴대폰 엑셀: 열면 여러 열이 보이는 크기로, 두 손가락으로 줄이고 늘린다 (녹화 2026-11-30 20:18 — 「엑셀을 열었더니 왜 이렇게 크게
// 나오냐? 이거 Pinch로 줄이고 늘리고 할 수 있게 좀 해주면 좋겠어요」 · 「이게 너무 지금 크게 나오거든? 내용을 볼 수가 없어」).
// 원인: 이음오피스 표 편집기는 데스크톱 창 폭을 지킨다(body min-width 720px, 상태 줄 글이 줄바꿈 없음) — 390px 틀 안에서 ~700px 로
// 그려져 오른쪽 절반이 잘렸고, 파일의 확대 비율(넓은 화면에서 만든 파일의 130 %)과 넓은 열 그대로 열려 한 열 반이 보였다. 두 번째
// 손가락은 손가락 스크롤(#77)이 받아 버렸다. 지금은 src/officeSheetZoom.js + OfficeEditorFrame 의 COMPACT_CSS.
//   F-OM-06 휴대폰에서 열면 편집기가 틀에 맞고(잘림 없음), 넓은 시트는 쓰는 열이 들어오게 줄여(아래 한도 50 %) 4열(A–D)이 보인다.
//           저장할 것이 생기지 않는다(편집기의 저장 꺼짐, 「저장 안 됨」 없음, 닫을 때 묻지 않음). 이미 들어오는 시트는 그대로(100 %)
//   F-OM-07 두 손가락 벌리기 → 커지고 보이는 열이 줄며, 손가락 사이의 칸은 그 자리에 · 오므리기 → 작아지고 열이 늘어남 · 한도
//           30–300 % · 페이지 자체는 확대되지 않음 · 그 뒤에도 한 손가락 스크롤 · 탭 · 두 번 탭(#77) 그대로 · 문서는 고친 것 없음
//   F-OM-08 칸을 고쳐 저장(편집기가 통합 문서를 다시 읽어 파일의 130 % 로 돌아감) → 보던 확대가 돌아온다 · 저장한 파일의 확대
//           비율은 그대로 130 %(보기 확대는 문서에 들어가지 않음), 고친 값은 들어감
//   F-OM-09 넓은 화면은 그대로: 파일의 130 %, 편집기 폭 규칙 그대로, 맞춤 없음
// 실제 이음오피스 편집기(office-host 를 이 시험이 따로 띄움 — lib/officeHost.js, RT_OFFICE_HOST_DIR 또는 ../ieumoffice-web 의 빌드),
// 자기 스택(lib/localStack.js: 테넌트 office-pinch, 8962~ · 5362~). 모델 없음. 사람 · 회사는 지어낸 것(정하윤 · 한빛상사).
//   cd e2e && npx playwright test --project=feature tests/feature/office-pinch.spec.js
//   RT_OP_PORTS=<BFF>,<Vite>,<office host> (기본 8962,5362,5397) · RT_SHOTS=<사진 폴더>
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { startStack } from '../../lib/localStack.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })
const [API_FROM, WEB_FROM, HOST_FROM] = (process.env.RT_OP_PORTS || '8962,5362,5397').split(',').map(Number)
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const FILE = '주간 영업 회의.xlsx'
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
let S, host, HY

// a meeting sheet made on a wide screen (python3 + openpyxl): 「영업팀」 — five columns, the third 70 characters wide with three lines a
// row, saved at 130 %; 「요약」 — three narrow columns at 100 %
function workbook() {
  const out = path.join(os.tmpdir(), `rt-office-pinch-${process.pid}-${Date.now()}.xlsx`)
  const py = [
    'import sys',
    'from openpyxl import Workbook',
    'from openpyxl.styles import Alignment',
    'wb = Workbook(); ws = wb.active; ws.title = "영업팀"',
    'for col, w in zip("ABCDE", (6, 12, 70, 14, 12)): ws.column_dimensions[col].width = w',
    'ws.append(["번호", "구분", "주요 내용", "담당", "기한"])',
    'for i in range(1, 61):',
    '    ws.append([i, "영업", f"[한빛상사 문서관리 {i}]\\n- 100user 견적 전달\\n- 3월 계약 진행 예정", "정하윤", f"3월 {i % 28 + 1}일"])',
    '    ws.cell(row=i + 1, column=3).alignment = Alignment(wrap_text=True, vertical="top")',
    'ws.sheet_view.zoomScale = 130',
    's = wb.create_sheet("요약")',
    'for col in "ABC": s.column_dimensions[col].width = 10',
    's.append(["팀", "건수", "금액"]); s.append(["영업", 60, 1470]); s.append(["기획", 12, 300])',
    'wb.save(sys.argv[1])',
  ].join('\n')
  execFileSync('python3', ['-c', py, out], { stdio: 'pipe' })
  const b = fs.readFileSync(out)
  fs.rmSync(out, { force: true })
  return b
}
const unzip = (bytes, member) => {
  const f = path.join(os.tmpdir(), `rt-op-${process.pid}-${Date.now()}.xlsx`)
  fs.writeFileSync(f, bytes)
  try { return execFileSync('unzip', ['-p', f, member]).toString() } finally { fs.rmSync(f, { force: true }) }
}

let XLSX = null
test.beforeAll(async () => {
  test.setTimeout(240_000)
  test.skip(!officeHostDir(), '빌드된 office-host 가 없음 (RT_OFFICE_HOST_DIR — 그 저장소 README §9)')
  try { XLSX = workbook() } catch { test.skip(true, 'python3 openpyxl 이 없어 엑셀 파일을 만들 수 없음') }
  host = await startOfficeHost({ from: HOST_FROM })
  S = await startStack({ tenant: 'office-pinch', apiFrom: API_FROM, webFrom: WEB_FROM, officeTarget: host.url, env: { PRO_OFFICE_HOST_URL: host.url } })
  HY = await S.person('pro-rt-office-pinch-hy@uengine.org', '정하윤')
  await S.join(HY)
})
test.afterAll(async () => {
  if (S) {
    if (HY) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [HY.id]).catch(() => {})
      // the workbooks uploaded and the editor's saved copies (edited-…) beside them
      await S.q(`delete from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${HY.id}/`]).catch(() => {})
    }
    await S.stop()
  }
  await host?.stop()
})

// the person's main chat holds the workbook's card (afresh for each test) → the card's message id
async function seed() {
  const main = (await S.api(HY.token, '/threads'))[0]
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${HY.token}`, 'Content-Type': XLSX_MIME, 'X-File-Name': encodeURIComponent(FILE) }, body: XLSX })
  expect(r.status).toBe(200)
  const up = await r.json()
  const [card] = await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'file', $2) returning id`, [main.id, { name: FILE, url: up.url }])
  return card.id
}
async function open(browser, opts, { readApi = false } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  // (the wide editor: Lite puts no zoom handling on it and does not expose the editor's API — this test turns the editor's own flag on only to
  // read the zoom it opened at)
  if (readApi) await ctx.addInitScript(() => { if (window.top !== window) window.__genofficeDebugHooks = true })
  // (only the session: the editor's API flag is the frame's to set — this test does not help it)
  await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(HY.session))
  // a phone is the recording's Android (the editor reads navigator.platform)
  if (opts.hasTouch) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Linux armv8l' }))
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat')
  if (opts.viewport.width <= 760) await p.locator('header.top .seg button', { hasText: '채팅' }).click()
  await p.locator('button.file', { hasText: FILE }).first().click()
  await expect(p.locator('.oef iframe.frm')).toHaveAttribute('src', /\/office\/sheets\/\?src=/)
  const ed = p.frameLocator('.oef iframe.frm')
  await expect(ed.locator('#univer-container canvas[id^="univer-sheet-main-canvas"]')).toBeVisible({ timeout: 60_000 })
  p.ctx = ctx
  p.ed = ed
  p.frame = () => p.frames().find((f) => /\/office\/sheets\//.test(f.url()))
  return p
}
// what the editor shows: its zoom, the columns and rows in view, its own 저장 (off = nothing to save), how wide it laid itself out
const view = (p) => p.frame().evaluate(() => {
  const api = window.__genofficeDebug?.univerAPI
  const ws = api?.getActiveWorkbook()?.getActiveSheet()
  let vis = null
  try { vis = ws?.getVisibleRange() } catch { /* not drawn */ }
  const save = [...document.querySelectorAll('.qa-btn')].find((b) => /^(저장|save)(?!\s*as)/i.test(b.getAttribute('aria-label') || b.title || ''))
  const c = document.querySelector('#univer-container canvas[id^="univer-sheet-main-canvas"]')?.getBoundingClientRect()
  return {
    api: !!api, sheet: ws?.getSheetName?.() || '', zoom: ws ? Math.round(ws.getZoom() * 100) / 100 : 0,
    cols: vis ? vis.endColumn - vis.startColumn + 1 : 0, vis, saveOff: save ? save.disabled === true : null,
    width: innerWidth, laidOut: document.documentElement.scrollWidth, gridRight: c ? Math.round(c.right) : 0,
    compact: document.documentElement.classList.contains('pgpt-compact'), bodyMin: getComputedStyle(document.body).minWidth,
  }
})
const nameBox = (p) => p.ed.locator('input').evaluateAll((els) => els.map((e) => e.value).find((v) => /^[A-Z]+\d+(:[A-Z]+\d+)?$/.test(v)) || '')
const shot = async (p, testInfo, name) => {
  const dir = process.env.RT_SHOTS || testInfo.outputPath()
  fs.mkdirSync(dir, { recursive: true })
  await p.waitForTimeout(300)
  await p.screenshot({ path: path.join(dir, `${name}.png`) })
}
// fingers on the screen, as the phone sends them (Chromium's touch input: pointer events and touch events both)
async function fingers(p) {
  const cdp = await p.ctx.newCDPSession(p)
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  const grid = await p.ed.locator('#univer-container canvas[id^="univer-sheet-main-canvas"]').boundingBox()
  const frame = await p.locator('.oef iframe.frm').boundingBox()
  const right = Math.min(grid.x + grid.width, frame.x + frame.width)
  const bottom = Math.min(grid.y + grid.height, frame.y + frame.height)
  const g = { x: grid.x, y: grid.y, right, bottom, cx: (grid.x + right) / 2 + 20, cy: (grid.y + bottom) / 2 }
  return {
    g,
    async tap(x, y) { await send('touchStart', [[x, y]]); await p.waitForTimeout(60); await send('touchEnd', []) },
    // two fingers on a horizontal line through (cx, cy): from `from` px apart to `to` px apart
    async pinch(from, to, { cx = g.cx, cy = g.cy, steps = 12 } = {}) {
      const at = (d) => [[cx - d / 2, cy], [cx + d / 2, cy]]
      await send('touchStart', at(from))
      for (let i = 1; i <= steps; i++) { await send('touchMove', at(from + ((to - from) * i) / steps)); await p.waitForTimeout(30) }
      await p.waitForTimeout(150)
      await send('touchEnd', [])
      await p.waitForTimeout(250)
    },
    async drag(x0, y0, x1, y1, steps = 14) {
      await send('touchStart', [[x0, y0]])
      for (let i = 1; i <= steps; i++) { await send('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]); await p.waitForTimeout(30) }
      await p.waitForTimeout(250)
      await send('touchEnd', [])
    },
    async hold(x, y, n) {
      await send('touchStart', [[x, y]])
      await p.waitForTimeout(700)
      for (let i = 1; i <= n; i++) { await send('touchMove', [[x - i * 12, y + i * 25]]); await p.waitForTimeout(30) }
      await send('touchEnd', [])
    },
  }
}

test('F-OM-06 휴대폰에서 열면 틀에 맞고, 넓은 시트는 쓰는 열이 들어오게 줄여 4열이 보인다 — 저장할 것은 생기지 않음', async ({ browser }, testInfo) => {
  await seed()
  const p = await open(browser, PHONE)
  // the editor's API reached the frame (its flag set on the page in time), and the sheet got its opening zoom
  await expect.poll(async () => (await view(p)).zoom, { timeout: 30_000 }).toBeLessThan(1)
  await p.waitForTimeout(800)
  const v = await view(p)
  expect(v.api).toBe(true)
  expect(v.sheet).toBe('영업팀')
  // the editor fits the frame: laid out at the frame's width, its grid ends on screen (before: ~700px wide, its right half cut off)
  expect(v.compact).toBe(true)
  expect(v.laidOut).toBeLessThanOrEqual(v.width + 1)
  expect(v.gridRight).toBeLessThanOrEqual(v.width + 1)
  // the used columns (958px at 100 %) do not fit 390px even at the floor: 50 % — A, B, C whole and D begun (before: 130 %, A–C partly)
  expect(v.zoom).toBe(0.5)
  expect(v.cols).toBeGreaterThanOrEqual(4)
  expect(v.vis.startColumn).toBe(0)
  // a zoom for the view, not an edit: the editor's 저장 stays off, the bar says nothing to save
  expect(v.saveOff).toBe(true)
  await expect(p.locator('.oef [data-testid="oef-save"][data-state="edited"]')).toHaveCount(0)
  await shot(p, testInfo, 'op-1-phone-open-fit')

  // a sheet that already fits keeps the file's zoom (요약: three narrow columns at 100 %)
  await p.ed.getByText('요약', { exact: true }).first().tap()
  await expect.poll(async () => (await view(p)).sheet).toBe('요약')
  await p.waitForTimeout(1200)
  expect((await view(p)).zoom).toBe(1)
  await shot(p, testInfo, 'op-2-phone-narrow-sheet')
  // and back: 영업팀 is as it was left
  await p.ed.getByText('영업팀', { exact: true }).first().tap()
  await expect.poll(async () => (await view(p)).sheet).toBe('영업팀')
  await expect.poll(async () => (await view(p)).zoom).toBe(0.5)
  expect((await view(p)).saveOff).toBe(true)
  // 리본 펴기 at the frame's width: the tabs wrap, the editor still fits the frame
  await p.getByTestId('oef-ribbon').tap()
  await expect(p.ed.locator('.ribbon-tabs')).toBeVisible()
  await p.waitForTimeout(400)
  expect((await view(p)).laidOut).toBeLessThanOrEqual((await view(p)).width + 1)
  await shot(p, testInfo, 'op-2b-phone-ribbon-open')
  await p.getByTestId('oef-ribbon').tap()
  await expect(p.ed.locator('.ribbon-tabs')).toBeHidden()

  // closing asks nothing (nothing to save)
  await p.locator('.oef .tb.ic[title="닫기"]').click()
  await expect(p.getByTestId('oef-ask')).toHaveCount(0)
  await expect(p.locator('.oef')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.ctx.close()
})

test('F-OM-07 두 손가락: 벌리면 커지고 오므리면 작아진다 — 손가락 사이 칸은 그 자리, 30–300 %, 한 손가락은 그대로', async ({ browser }, testInfo) => {
  await seed()
  const p = await open(browser, PHONE)
  await expect.poll(async () => (await view(p)).zoom, { timeout: 30_000 }).toBe(0.5)
  await p.waitForTimeout(800)
  const f = await fingers(p)
  const before = await view(p)

  // the cell between the fingers: the one a tap there picks
  await f.tap(f.g.cx, f.g.cy)
  await expect.poll(() => nameBox(p)).toMatch(/^[A-Z]+\d+$/)
  const under = await nameBox(p)

  // apart: bigger, fewer columns
  await f.pinch(80, 240)
  const out = await view(p)
  expect(out.zoom).toBeGreaterThan(1.2)
  expect(out.zoom).toBeLessThanOrEqual(1.6)
  expect(out.cols).toBeLessThan(before.cols)
  expect(out.saveOff).toBe(true)
  // the page itself did not zoom (the editor took the fingers)
  expect(await p.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1)
  await shot(p, testInfo, 'op-3-pinch-out')
  // the cell that was between the fingers is still there
  await f.tap(f.g.cx, f.g.cy)
  await expect.poll(() => nameBox(p)).toBe(under)

  // together: smaller, more columns
  await f.pinch(240, 110)
  const back = await view(p)
  expect(back.zoom).toBeLessThan(out.zoom * 0.6)
  expect(back.cols).toBeGreaterThan(out.cols)
  await shot(p, testInfo, 'op-4-pinch-in')

  // the bounds: 30 % … 300 %
  await f.pinch(260, 20)
  expect((await view(p)).zoom).toBe(0.3)
  await shot(p, testInfo, 'op-5-pinch-min')
  await f.pinch(20, 300)
  await f.pinch(40, 300)
  expect((await view(p)).zoom).toBe(3)
  await f.pinch(300, 50) // 300 % → 50 %
  const mid = await view(p)
  expect(mid.zoom).toBe(0.5)
  expect(mid.saveOff).toBe(true)
  await expect(p.locator('.oef [data-testid="oef-save"][data-state="edited"]')).toHaveCount(0)

  // one finger is the touch pan's still (#77): a drag up scrolls the rows, a tap picks, a double tap edits
  await f.tap(f.g.cx, f.g.y + 80)
  await expect.poll(() => nameBox(p)).toMatch(/^[A-Z]+\d+$/)
  const row0 = Number(/(\d+)$/.exec(await nameBox(p))[1])
  await f.drag(f.g.cx, f.g.bottom - 40, f.g.cx, f.g.y + 60)
  await p.waitForTimeout(400)
  await f.tap(f.g.cx, f.g.y + 80)
  await expect.poll(async () => Number(/(\d+)$/.exec(await nameBox(p))?.[1] || 0)).toBeGreaterThan(row0 + 3)
  // press and hold, then drag: a range
  await f.hold(f.g.cx, f.g.y + 120, 8)
  await expect.poll(() => nameBox(p)).toMatch(/^[A-Z]+\d+:[A-Z]+\d+$/)
  const cellEditor = p.ed.locator('[id="__editor___INTERNAL_EDITOR__DOCS_NORMAL"]')
  expect((await cellEditor.boundingBox())?.x ?? -1).toBeLessThan(0)
  await f.tap(f.g.cx, f.g.y + 140)
  await p.waitForTimeout(120)
  await f.tap(f.g.cx + 5, f.g.y + 143)
  await expect.poll(async () => (await cellEditor.boundingBox())?.x ?? -1).toBeGreaterThan(0)
  await shot(p, testInfo, 'op-6-one-finger-still')
  // (two fingers while a cell is being typed in leave its size alone)
  const z = (await view(p)).zoom
  await f.pinch(80, 240, { cy: f.g.y + 300 })
  expect((await view(p)).zoom).toBe(z)
  expect(p.errors).toEqual([])
  await p.ctx.close()
})

test('F-OM-08 고쳐서 저장해도 보던 확대는 그대로 — 저장한 파일의 확대 비율은 130 % 그대로, 고친 값은 들어감', async ({ browser }, testInfo) => {
  const card = await seed()
  const p = await open(browser, PHONE)
  await expect.poll(async () => (await view(p)).zoom, { timeout: 30_000 }).toBe(0.5)
  await p.waitForTimeout(800)
  const f = await fingers(p)
  await f.pinch(100, 150) // 50 % → 75 %
  const chosen = (await view(p)).zoom
  expect(chosen).toBeGreaterThan(0.6)
  expect(chosen).toBeLessThan(0.9)
  // a cell typed in (double tap, keys, Enter) — the editor has something to save now
  await f.tap(f.g.x + 60, f.g.y + 60)
  await p.waitForTimeout(120)
  await f.tap(f.g.x + 63, f.g.y + 62)
  const cellEditor = p.ed.locator('[id="__editor___INTERNAL_EDITOR__DOCS_NORMAL"]')
  await expect.poll(async () => (await cellEditor.boundingBox())?.x ?? -1).toBeGreaterThan(0)
  const cell = await nameBox(p)
  await p.keyboard.type('4242')
  await p.keyboard.press('Enter')
  await expect.poll(async () => (await view(p)).saveOff).toBe(false)
  // the editor's own 저장 (its quick-access button — folded away on a phone; a person reaches it through 리본 펴기)
  await p.frame().evaluate(() => [...document.querySelectorAll('.qa-btn')].find((b) => /^(저장|save)(?!\s*as)/i.test(b.getAttribute('aria-label') || b.title || '')).click())
  await expect(p.locator('.oef [data-testid="oef-save"]')).toHaveAttribute('data-state', 'saved', { timeout: 60_000 })
  // the editor read its workbook again (it comes back at the file's 130 %): the zoom the person chose is back
  await p.waitForTimeout(1500)
  await expect.poll(async () => (await view(p)).zoom, { timeout: 10_000 }).toBe(chosen)
  expect((await view(p)).saveOff).toBe(true)
  await shot(p, testInfo, 'op-7-after-save')
  // the saved file: the edit is in it, the zoom is still the file's own
  await expect.poll(async () => (await S.q('select content from pro_messages where id=$1', [card]))[0].content.url, { timeout: 30_000 }).toMatch(/edited/)
  const url = (await S.q('select content from pro_messages where id=$1', [card]))[0].content.url
  const bytes = Buffer.from(await (await fetch(url)).arrayBuffer())
  const sheet1 = unzip(bytes, 'xl/worksheets/sheet1.xml')
  expect(sheet1).toMatch(/zoomScale="130"/)
  const shared = (() => { try { return unzip(bytes, 'xl/sharedStrings.xml') } catch { return '' } })()
  expect(`${sheet1}${shared}`).toContain('4242')
  expect(cell).toMatch(/^[A-Z]+\d+$/)
  expect(p.errors).toEqual([])
  await p.ctx.close()
})

test('F-OM-09 넓은 화면은 그대로: 파일의 130 %, 편집기 폭 규칙 그대로', async ({ browser }, testInfo) => {
  await seed()
  const p = await open(browser, DESK, { readApi: true })
  await expect.poll(async () => (await view(p)).api, { timeout: 30_000 }).toBe(true)
  await p.waitForTimeout(2000)
  const v = await view(p)
  expect(v.zoom).toBe(1.3)
  expect(v.compact).toBe(false)
  expect(v.bodyMin).toBe('720px')
  // (a wide editor keeps the browser's own touch handling: the zoom handling is not put on it at all)
  expect(await p.frame().evaluate(() => window.__pgptSheetZoom === undefined)).toBe(true)
  await shot(p, testInfo, 'op-8-desktop')
  expect(p.errors).toEqual([])
  await p.ctx.close()
})

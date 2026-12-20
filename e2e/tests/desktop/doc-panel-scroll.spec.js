// 데스크톱 앱에서 문서 패널을 스크롤해도 깜빡이지 않는다 (change doc-panel-scroll-flicker, 스펙 openspec/specs/office-live-edit 「채팅 옆 문서
// 패널은 스크롤하는 동안 계속 보인다」). 2026-12-18 23:31 녹화는 데스크톱 앱이었다 — 같은 화면을 이 저장소의 데스크톱 앱(desktop/, Electron)으로
// 띄워 잰다(사용자의 설치된 앱 · 설정은 건드리지 않음: 자기 사용자 데이터 폴더). 웹 시험(tests/feature/doc-panel-scroll.spec.js)과 같은 기록에
// 더해, 창이 그려 내는 프레임 그대로(webContents.beginFrameSubscription)를 받아 패널 자리가 문서(밝음)가 아닌 프레임을 센다.
// 그 프레임은 Chromium 이 창에 넘긴 그림이다 — macOS 가 화면에 합성하는 단계(녹화에 잡힌 깜빡임이 생기는 곳)는 화면 기록 권한 없이는 볼 수
// 없어, 그 조건(스크롤하는 문서를 감싼 흐림 층 · 그 아래 매 프레임 바뀌는 하늘)이 없다는 것을 함께 잰다.
//   F-DS-10 사용자 상황 그대로(데스크톱 앱 · 1728×998 · 밤 · 밤 사진 배경 · 프로젝트 방 · 17쪽 표 많은 워드 · 대화와 연결됨 · 글꼴 대체): 끝 쪽까지
//           내려갔다 올라오는 동안 패널 · 편집기는 같은 것, 매 프레임 보임, 쪽은 하나씩 순서대로, 문서를 감싼 유리 0, 하늘이 그린 프레임 0,
//           창이 그려 낸 프레임에서 패널 자리가 문서가 아닌 프레임 0
//   cd e2e && npx playwright test --project=desktop tests/desktop/doc-panel-scroll.spec.js
import { test, expect, _electron } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { REPO, DESKTOP, desktopRequire } from '../../lib/localStack.js'
import { startDocScroll, hasOfficeHost, openDoc, startRecord, stopRecord, scrollThrough, summary, countSkyDraws } from '../../lib/docScroll.js'

const SHOTS = path.join(REPO, 'openspec/specs/office-live-edit/e2e/results')
const OUT = process.env.RT_DS_OUT || SHOTS
let ELECTRON = ''
try { ELECTRON = desktopRequire('electron') } catch { /* not installed */ }

test.describe.configure({ mode: 'serial', timeout: 480_000 })
test.skip(!ELECTRON || !fs.existsSync(ELECTRON), 'desktop/ 에 Electron 이 없음 (cd desktop && npm install)')
test.skip(!hasOfficeHost(), '이음오피스 편집기 호스트 빌드가 없음 (RT_OFFICE_HOST_DIR — lib/officeHost.js)')

let W, app, page, root
test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(OUT, { recursive: true })
  W = await startDocScroll({ apiFrom: Number(process.env.RT_DS_API_PORT) || 8961, webFrom: Number(process.env.RT_DS_WEB_PORT) || 5501, officeFrom: 5511, siteFrom: 59991 })
  await W.usePhoto()
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-ds-desk-')))
  const env = { ...process.env, PGL_DESKTOP_USER_DATA: path.join(root, 'app'), PGL_DESKTOP_EXTERNAL: 'log', PGL_RUNNER_PATH: path.join(root, 'no-bin'), PGL_DESKTOP_BROWSER: '0' }
  delete env.ELECTRON_RUN_AS_NODE
  app = await _electron.launch({ executablePath: ELECTRON, args: [DESKTOP], env, timeout: 60_000 })
  page = await app.firstWindow()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e?.message || e)))
  await page.locator('[data-test=server-url]').fill(`127.0.0.1:${W.S.webPort}`)
  await page.click('[data-test=setup-connect]')
  await page.waitForURL(/\/login/)
  await page.fill('input[type=email]', W.ME.email)
  await page.getByRole('button', { name: '계속', exact: true }).click()
  await page.locator('.code input').first().fill('000000')
  await page.waitForURL(/\/chat/)
  // the window of the recording (a 16-inch MacBook, the app's window as the person had it)
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => !x.pglBrowser); w.setBounds({ x: 0, y: 40, width: 1728, height: 998 }) })
  await page.addInitScript(countSkyDraws)
  await page.evaluate(() => localStorage.setItem('pgpt-pro-theme', 'dark'))
})
test.afterAll(async () => {
  await app?.close().catch(() => {})
  await W?.stop()
  if (root) fs.rmSync(root, { recursive: true, force: true })
})

test('F-DS-10 데스크톱 앱 · 밤 사진 배경 · 프로젝트 방 옆 문서를 끝까지 스크롤: 패널은 매 프레임 그대로 · 쪽은 하나씩 · 문서를 감싼 유리 0 · 숨은 하늘은 그리지 않음', async () => {
  await openDoc(page, W.room, W.S.web)
  await expect(page.locator('html')).toHaveClass(/pgl-desktop/)
  await expect(page.locator('[data-test="photo-backdrop"]')).toHaveAttribute('data-photo', 'commons:930001')
  await expect(page.locator('[data-testid="oef-live"]')).toContainText('대화와 연결됨')
  await expect.poll(() => page.locator('.oef iframe').evaluate((f) => f.contentDocument?.querySelector('.status-bar')?.textContent || ''), { timeout: 30_000 }).toContain('글꼴')
  await page.waitForTimeout(2000)
  await page.screenshot({ path: path.join(OUT, 'ds-10a-desktop-photo-open.png') })
  const box = await page.locator('.oef iframe').boundingBox()
  const vw = await page.evaluate(() => innerWidth)
  // the window's own frames as it draws them: the panel's middle, mean brightness (0–255) of each
  await app.evaluate(({ BrowserWindow }, { box, vw }) => {
    const w = BrowserWindow.getAllWindows().find((x) => !x.pglBrowser)
    const got = (global.__dsFrames = [])
    w.webContents.beginFrameSubscription(false, (img) => {
      const { width } = img.getSize()
      const s = width / vw
      const r = { x: Math.round((box.x + box.width * 0.15) * s), y: Math.round((box.y + box.height * 0.25) * s), width: Math.round(box.width * 0.7 * s), height: Math.round(box.height * 0.6 * s) }
      const b = img.crop(r).toBitmap()
      let sum = 0, n = 0
      for (let i = 0; i < b.length; i += 4 * 37) { sum += (b[i] + b[i + 1] + b[i + 2]) / 3; n++ }
      got.push(Math.round(sum / n))
    })
  }, { box, vw })
  await startRecord(page)
  await scrollThrough(page, { down: 420, up: 140 })
  const rec = await stopRecord(page)
  const shown = await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((x) => !x.pglBrowser).webContents.endFrameSubscription(); return global.__dsFrames })
  const sum = summary(rec)
  const result = { ...sum, windowFrames: shown.length, windowFramesDark: shown.filter((v) => v < 150).length, windowFrameMin: Math.min(...shown), glassSeen: rec.glass.find((g) => g.length) || [],
    electron: await app.evaluate(() => process.versions.electron), gpu: await app.evaluate(({ app }) => app.getGPUFeatureStatus()) }
  fs.writeFileSync(path.join(OUT, 'ds-desktop-measure.json'), `${JSON.stringify(result, null, 1)}\n`)
  console.log('[F-DS-10]', JSON.stringify(result))
  await page.screenshot({ path: path.join(OUT, 'ds-10b-desktop-photo-scrolled.png') })
  expect(sum.frames).toBeGreaterThan(200)
  expect(sum.sheets, '문서 패널은 처음부터 끝까지 같은 요소').toBe(1)
  expect(sum.editors, '편집기 프레임도 같은 것').toBe(1)
  expect(sum.editorPages, '편집기 페이지를 다시 불러오지 않음').toBe(1)
  expect(sum.hiddenFrames, '패널이 보이지 않은 프레임').toBe(0)
  expect(sum.pageJumps, '쪽 번호가 한 번에 둘 이상 뛴 프레임').toBe(0)
  expect(sum.pageBackwards, '거꾸로 간 쪽').toBe(0)
  expect(sum.lastPage, '끝 쪽까지').toBe(sum.pages)
  expect(sum.glassAround, `스크롤하는 문서를 감싼 유리(backdrop-filter): ${JSON.stringify(result.glassSeen)}`).toBe(0)
  expect(sum.skyDraws, '사진 아래 하늘이 스크롤하는 동안 그린 프레임').toBe(0)
  expect(shown.length, '창이 그려 낸 프레임').toBeGreaterThan(30)
  expect(result.windowFramesDark, '창이 그려 낸 프레임에서 패널 자리에 뒤 배경이 보인 것').toBe(0)
  await expect(page.locator('[data-test="sky"]')).toHaveAttribute('data-mode', 'covered')
  expect(page.errors).toEqual([])
})

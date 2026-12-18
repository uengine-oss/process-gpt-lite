// 문서 패널을 스크롤해도 깜빡이지 않는다 (change doc-panel-scroll-flicker, 스펙 openspec/specs/office-live-edit 「채팅 옆 문서 패널은 스크롤하는
// 동안 계속 보인다」 · openspec/specs/daily-background 「보이지 않는 하늘은 그리지 않는다」).
// 2026-12-18 23:31 데스크톱 앱 녹화: 프로젝트 방 옆에 연 워드 문서(대화와 연결됨 · 글꼴 대체)를 스크롤하자 문서 패널과 위 막대의 유리 단추가
// 한 프레임씩 사라져 뒤의 사진이 보였다(60 fps 로 뜯어 보면 프레임의 15~78 %) — 「엄청 껌뻑거리는 현상」 · 「와우 거의 쓸 수가 없어요」.
// 원인: 패널 자체가 유리(backdrop-filter: blur(50px))라 스크롤하는 문서를 감싼 창만 한 흐림 층이었고, 사진 아래에서 보이지도 않는 하늘이
// 매 프레임 다시 그려져 모든 유리 층의 흐림을 매 프레임 다시 하게 했다. macOS 120 Hz 의 Chromium 은 스크롤 중 이런 흐림 층을 한 프레임씩
// 빠뜨린다(같은 증상: pingdotgg/t3code #25552 · #29325, Chromium issue 524030512). 고친 뒤: 패널은 불투명(흐림 없음), 하늘은 사진 · 색에
// 덮이면 그리지 않고 숨으며 문서가 열려 있는 동안에는 가진 그림 그대로.
// OS 가 화면에 내놓는 프레임은 이 시험이 볼 수 없다(화면 기록 권한) — 그 조건(스크롤하는 문서를 감싼 흐림 층 · 그 아래에서 매 프레임 바뀌는
// 하늘)이 없다는 것과, 앱 쪽에서 패널이 한 번도 빠지지 않는다는 것(같은 요소 · 같은 편집기 · 매 프레임 보임 · 쪽은 하나씩)을 잰다.
//   F-DS-01 사용자 상황 그대로(웹 Chrome · 1728×998 · Retina 2배 · 밤 · 밤 사진 배경 · 프로젝트 방 · 17쪽 표 많은 워드 · 대화와 연결됨 ·
//           글꼴 대체): 끝 쪽까지 내려갔다 올라오는 동안 패널 · 편집기는 같은 것, 매 프레임 보임, 쪽은 하나씩 순서대로, 문서를 감싼 유리 0,
//           하늘이 그린 프레임 0(사진에 덮여 숨음), 화면 캡처 프레임에서 패널 자리가 문서(밝음)가 아닌 프레임 0
//   F-DS-02 하늘 배경(사진 없음): 문서가 열려 있는 동안 하늘은 멈춰 있고(그린 프레임 0) 보인다 — 닫으면 바로 다시 움직인다
//   F-DS-03 낮 테마 · 단색 배경: 패널은 흐림 없음 · 하늘은 숨음 — 사진 화면(1번)과 같은 판정
//   F-DS-04 휴대폰 390 · 밤 · 사진 배경: 화면을 채운 문서 창도 유리 없이, 스크롤하는 동안 그대로, 화면이 옆으로 넘치지 않음
//   F-DS-05 폴더 화면의 파일 미리 보기(같은 구조 — 창 안의 편집기, 하늘 배경): 유리 없이 열리고, 스크롤하는 동안 그대로, 하늘은 멈춤
//   F-DS-06 문서를 연 채 사진 배경에서 「하늘」로(창 크기를 바꾼 뒤): 하늘은 그 자리에서 한 번 그려져 보이고(검지 않음) 멈춰 있다가, 문서를 닫으면 움직인다
// 자기 스택(lib/docScroll.js — BFF 8951 · Vite 5481 · 이음오피스 5491 · 가짜 사진 사이트 59981 부터 빈 포트). 사람 · 회사는 지어낸 것.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/doc-panel-scroll.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'
import { startDocScroll, hasOfficeHost, openDoc, startRecord, stopRecord, scrollThrough, summary, countSkyDraws, DOC_NAME } from '../../lib/docScroll.js'

test.describe.configure({ mode: 'serial', timeout: 420_000 })
test.use({ channel: 'chrome' })
test.skip(!hasOfficeHost(), '이음오피스 편집기 호스트 빌드가 없음 (RT_OFFICE_HOST_DIR — lib/officeHost.js)')

const SHOTS = path.join(REPO, 'openspec/specs/office-live-edit/e2e/results')
const OUT = process.env.RT_DS_OUT || SHOTS
const VIEW = { width: 1728, height: 998 }
let W
const results = {}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(OUT, { recursive: true })
  W = await startDocScroll({ apiFrom: Number(process.env.RT_API_FROM) || 8951, webFrom: Number(process.env.RT_WEB_FROM) || 5481 })
})
test.afterAll(async () => {
  fs.writeFileSync(path.join(OUT, 'ds-web-measure.json'), `${JSON.stringify(results, null, 1)}\n`)
  await W?.stop()
})

async function open(browser, { theme = 'dark', phone = false } = {}) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : VIEW, deviceScaleFactor: phone ? 3 : 2, locale: 'ko-KR', baseURL: W.S.web, ...(phone ? { hasTouch: true, isMobile: true } : {}) })
  await ctx.addInitScript(([s, t]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', t)
  }, [JSON.stringify(W.ME.session), theme])
  await ctx.addInitScript(countSkyDraws)
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await openDoc(p, W.room)
  // the photo or colour has come in and the panel has settled
  await p.waitForTimeout(2000)
  return p
}

// The screen as Chrome composes it, frame by frame while the document scrolls (CDP screencast): the panel's middle is the document's pages
// (bright) in every frame — a frame where the page behind shows (the night photo, dark) is one where the panel was not drawn
async function screencast(p, run) {
  const { jpegjs } = await import('playwright-core/lib/utilsBundle')
  const box = await p.locator('.oef iframe').boundingBox()
  const cdp = await p.context().newCDPSession(p)
  const frames = []
  let width = 0
  cdp.on('Page.screencastFrame', (f) => {
    frames.push(f.data)
    width ||= f.metadata?.deviceWidth || VIEW.width
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 864, everyNthFrame: 1 })
  await run()
  await cdp.send('Page.stopScreencast')
  const dark = []
  for (const [i, b64] of frames.entries()) {
    const img = jpegjs.decode(Buffer.from(b64, 'base64'), { useTArray: true })
    const s = img.width / VIEW.width
    const x0 = Math.round((box.x + box.width * 0.15) * s), x1 = Math.round((box.x + box.width * 0.85) * s)
    const y0 = Math.round((box.y + box.height * 0.25) * s), y1 = Math.round((box.y + box.height * 0.85) * s)
    let sum = 0, n = 0
    for (let y = y0; y < y1; y += 4) for (let x = x0; x < x1; x += 4) { const o = (y * img.width + x) * 4; sum += (img.data[o] + img.data[o + 1] + img.data[o + 2]) / 3; n++ }
    if (sum / n < 150) dark.push(i)
  }
  return { frames: frames.length, dark: dark.length }
}

function expectSteady(sum, label, { toEnd = true } = {}) {
  expect(sum.frames, `${label}: 기록한 프레임`).toBeGreaterThan(200)
  expect(sum.sheets, `${label}: 문서 패널은 처음부터 끝까지 같은 요소`).toBe(1)
  expect(sum.editors, `${label}: 편집기 프레임도 같은 것(다시 붙지 않음)`).toBe(1)
  expect(sum.editorPages, `${label}: 편집기 페이지를 다시 불러오지 않음`).toBe(1)
  expect(sum.hiddenFrames, `${label}: 패널이 보이지 않은 프레임`).toBe(0)
  expect(sum.pageJumps, `${label}: 쪽 번호가 한 번에 둘 이상 뛴 프레임`).toBe(0)
  expect(sum.pageBackwards, `${label}: 내려가는 동안 앞 쪽으로 · 올라오는 동안 뒤 쪽으로 간 프레임`).toBe(0)
  if (toEnd) expect(sum.lastPage, `${label}: 끝 쪽까지 내려감`).toBe(sum.pages)
  else expect(sum.lastPage, `${label}: 여러 쪽을 내려감`).toBeGreaterThan(2)
}

test('F-DS-01 밤 사진 배경 · 프로젝트 방 옆 문서를 끝까지 스크롤: 패널은 매 프레임 그대로 · 쪽은 하나씩 · 문서를 감싼 유리 0 · 숨은 하늘은 그리지 않음', async ({ browser }) => {
  await W.usePhoto()
  const p = await open(browser)
  await expect(p.locator('[data-test="photo-backdrop"]')).toHaveAttribute('data-photo', 'commons:930001')
  await expect(p.locator('[data-test="office-sheet-panel"]')).toBeVisible()
  await expect(p.locator('[data-testid="oef-live"]')).toContainText('대화와 연결됨')
  // the editor substitutes the document's fonts (as in the recording: 「문서 글꼴이 설치되어 있지 않습니다」)
  await expect.poll(() => p.locator('.oef iframe').evaluate((f) => f.contentDocument?.querySelector('.status-bar')?.textContent || ''), { timeout: 30_000 }).toContain('글꼴')
  await p.screenshot({ path: path.join(OUT, 'ds-01a-web-photo-open.png') })
  await startRecord(p)
  const cast = await screencast(p, () => scrollThrough(p, { down: 420, up: 140 }))
  const rec = await stopRecord(p)
  const sum = summary(rec)
  results['F-DS-01'] = { ...sum, screencast: cast, glassSeen: rec.glass.find((g) => g.length) || [] }
  console.log('[F-DS-01]', JSON.stringify(results['F-DS-01']))
  await p.screenshot({ path: path.join(OUT, 'ds-01b-web-photo-scrolled.png') })
  expectSteady(sum, '웹 · 사진')
  expect(sum.glassAround, `스크롤하는 문서를 감싼 유리(backdrop-filter): ${JSON.stringify(results['F-DS-01'].glassSeen)}`).toBe(0)
  expect(sum.skyDraws, '사진 아래 하늘이 스크롤하는 동안 그린 프레임').toBe(0)
  expect(cast.frames, '화면 캡처 프레임').toBeGreaterThan(30)
  expect(cast.dark, '화면 캡처에서 패널 자리에 문서 대신 뒤 배경이 보인 프레임').toBe(0)
  // the sky under the photo: hidden, not drawing
  await expect(p.locator('[data-test="sky"]')).toHaveAttribute('data-mode', 'covered')
  expect(await p.locator('[data-test="sky"]').evaluate((c) => getComputedStyle(c).visibility)).toBe('hidden')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DS-02 하늘 배경: 문서가 열려 있는 동안 하늘은 멈춰 있고 보이며, 닫으면 바로 다시 움직인다', async ({ browser }) => {
  await W.useSky()
  const p = await open(browser)
  await expect(p.locator('[data-test="photo-backdrop"]')).toHaveAttribute('data-photo', '')
  const sky = p.locator('[data-test="sky"]')
  await startRecord(p)
  await scrollThrough(p, { down: 420, up: 140 })
  const sum = summary(await stopRecord(p))
  results['F-DS-02'] = sum
  console.log('[F-DS-02]', JSON.stringify(sum))
  await p.screenshot({ path: path.join(OUT, 'ds-02a-web-sky-still.png') })
  expectSteady(sum, '웹 · 하늘')
  expect(sum.glassAround, '스크롤하는 문서를 감싼 유리').toBe(0)
  expect(sum.skyDraws, '문서가 열려 있는 동안 하늘이 그린 프레임').toBe(0)
  await expect(sky).toHaveAttribute('data-mode', 'still')
  expect(await sky.evaluate((c) => getComputedStyle(c).visibility)).toBe('visible')
  // the sky keeps its picture (a canvas that stopped drawing is not blank): an empty part of the page beside the chat is the night sky's blue,
  // not black
  const { PNG } = await import('playwright-core/lib/utilsBundle')
  const png = PNG.sync.read(await p.screenshot({ clip: { x: 40, y: 520, width: 200, height: 120 } }))
  let blue = 0
  for (let i = 0; i < png.data.length; i += 4) blue += png.data[i + 2]
  results['F-DS-02'].skyBlue = Math.round(blue / (png.data.length / 4))
  expect(results['F-DS-02'].skyBlue, '멈춘 하늘의 파랑(검은 빈 캔버스가 아님)').toBeGreaterThan(20)
  // closing the document: the sky moves again at once
  const before = await p.evaluate(() => window.__skyDraws)
  await p.locator('.oef .bar [data-fit-close]').click()
  await expect(p.locator('.oef')).toHaveCount(0)
  await expect(sky).toHaveAttribute('data-mode', 'drawing')
  await p.waitForTimeout(1000)
  const drawn = (await p.evaluate(() => window.__skyDraws)) - before
  results['F-DS-02'].drawsAfterClose1s = drawn
  expect(drawn, '닫은 뒤 1초 동안 하늘이 그린 프레임').toBeGreaterThan(20)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DS-03 낮 테마 · 단색 배경: 패널은 흐림 없는 불투명 · 하늘은 숨음 · 스크롤 동안 패널 그대로', async ({ browser }) => {
  await W.useColor('#d9e4ef')
  const p = await open(browser, { theme: 'light' })
  await expect(p.locator('[data-test="photo-backdrop"]')).toHaveAttribute('data-color', '#d9e4ef')
  const panel = await p.locator('.office-sheet .sheet').evaluate((el) => { const cs = getComputedStyle(el); return { bf: cs.backdropFilter || cs.webkitBackdropFilter, bg: cs.backgroundColor } })
  await startRecord(p)
  await scrollThrough(p, { down: 420, up: 140 })
  const sum = summary(await stopRecord(p))
  results['F-DS-03'] = { ...sum, panel }
  console.log('[F-DS-03]', JSON.stringify(results['F-DS-03']))
  await p.screenshot({ path: path.join(OUT, 'ds-03a-web-light-color.png') })
  expectSteady(sum, '웹 · 낮 · 단색')
  expect(panel.bf, '문서 패널의 backdrop-filter').toBe('none')
  expect(sum.glassAround).toBe(0)
  expect(sum.skyDraws).toBe(0)
  await expect(p.locator('[data-test="sky"]')).toHaveAttribute('data-mode', 'covered')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DS-04 휴대폰 390 · 밤 · 사진 배경: 화면을 채운 문서 창도 유리 없이, 스크롤하는 동안 그대로 · 하늘은 숨음', async ({ browser }) => {
  await W.usePhoto()
  const p = await open(browser, { phone: true })
  await startRecord(p)
  await scrollThrough(p, { down: 260, up: 90 })
  const sum = summary(await stopRecord(p))
  const panel = await p.locator('.office-sheet .sheet').evaluate((el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { bf: cs.backdropFilter || cs.webkitBackdropFilter, w: Math.round(r.width) } })
  results['F-DS-04'] = { ...sum, panel }
  console.log('[F-DS-04]', JSON.stringify(results['F-DS-04']))
  await p.screenshot({ path: path.join(OUT, 'ds-04a-phone-390-dark-photo.png') })
  expectSteady(sum, '휴대폰 · 사진', { toEnd: false })
  expect(panel.w, '휴대폰에서 문서 창은 화면 폭').toBe(390)
  expect(panel.bf).toBe('none')
  expect(sum.glassAround).toBe(0)
  expect(sum.skyDraws).toBe(0)
  await expect(p.locator('[data-test="sky"]')).toHaveAttribute('data-mode', 'covered')
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '옆으로 넘치지 않음').toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DS-05 폴더 화면의 파일 미리 보기(하늘 배경): 유리 없이 열리고, 문서를 스크롤하는 동안 그대로 · 하늘은 멈춤', async ({ browser }) => {
  await W.useSky()
  const f = await W.S.api(W.ME.token, '/folders', { method: 'POST', body: { name: '가나정밀 설계 자료' } })
  const r = await fetch(`http://127.0.0.1:${W.S.apiPort}/api/folders/${f.slug}/files?path=${encodeURIComponent(DOC_NAME)}`, { method: 'POST', body: fs.readFileSync(path.join(REPO, 'e2e/fixtures/long-tables-doc.docx')),
    headers: { Authorization: `Bearer ${W.ME.token}`, 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } })
  expect(r.status, await r.clone().text()).toBe(200)
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, locale: 'ko-KR', baseURL: W.S.web })
  await ctx.addInitScript(([s]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', 'dark') }, [JSON.stringify(W.ME.session)])
  await ctx.addInitScript(countSkyDraws)
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(`/folders/${f.slug}`)
  await p.getByText(DOC_NAME, { exact: true }).first().click()
  // (the preview's sheet — the window around its editor)
  const sheet = p.locator('.sheet').filter({ has: p.locator('.oef iframe') })
  await expect(sheet).toBeVisible({ timeout: 30_000 })
  await p.waitForFunction(() => /\b1\s*\/\s*\d+/.test(document.querySelector('.oef iframe')?.contentDocument?.querySelector('.status-bar')?.textContent || ''), null, { timeout: 120_000 })
  await p.waitForTimeout(2000)
  const bf = await sheet.evaluate((el) => { const cs = getComputedStyle(el); return cs.backdropFilter || cs.webkitBackdropFilter })
  await startRecord(p)
  await scrollThrough(p, { down: 200, up: 60 })
  const sum = summary(await stopRecord(p))
  results['F-DS-05'] = { ...sum, bf }
  console.log('[F-DS-05]', JSON.stringify(results['F-DS-05']))
  await p.screenshot({ path: path.join(OUT, 'ds-05a-folder-preview.png') })
  expect(bf, '미리 보기 창의 backdrop-filter').toBe('none')
  expect(sum.frames).toBeGreaterThan(100)
  expect(sum.editors, '편집기 프레임은 같은 것').toBe(1)
  expect(sum.editorPages, '편집기 페이지를 다시 불러오지 않음').toBe(1)
  expect(sum.pageJumps).toBe(0)
  expect(sum.pageBackwards).toBe(0)
  expect(sum.glassAround, `스크롤하는 문서를 감싼 유리: ${JSON.stringify(sum.glassEls)}`).toBe(0)
  expect(sum.skyDraws, '미리 보기가 열려 있는 동안 하늘이 그린 프레임').toBe(0)
  await expect(p.locator('[data-test="file-preview-sheet"]')).toBeVisible()
  await expect(p.locator('[data-test="sky"]')).toHaveAttribute('data-mode', 'still')
  expect(p.errors).toEqual([])
  await ctx.close()
})

test('F-DS-06 문서를 연 채 사진 배경에서 「하늘」로 돌아감(그사이 창 크기가 바뀜): 하늘은 한 번 그려져 보이고 멈춰 있다가, 닫으면 움직인다', async ({ browser }) => {
  await W.usePhoto()
  const p = await open(browser)
  // the window changes size while the sky is hidden under the photo (a new size clears its canvas)
  await p.setViewportSize({ width: 1600, height: 960 })
  await p.waitForTimeout(800)
  const before = await p.evaluate(() => window.__skyDraws)
  // 「하늘」 — what Home's sky tile does (stores/background.js toSky), with the document open beside the chat
  await p.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('background').toSky())
  await expect(p.locator('[data-test="photo-backdrop"]')).toHaveAttribute('data-photo', '', { timeout: 10_000 })
  await p.waitForTimeout(2000)
  const drawn = (await p.evaluate(() => window.__skyDraws)) - before
  const { PNG } = await import('playwright-core/lib/utilsBundle')
  const png = PNG.sync.read(await p.screenshot({ clip: { x: 40, y: 520, width: 200, height: 120 } }))
  let blue = 0
  for (let i = 0; i < png.data.length; i += 4) blue += png.data[i + 2]
  const skyBlue = Math.round(blue / (png.data.length / 4))
  await p.screenshot({ path: path.join(OUT, 'ds-06a-web-back-to-sky-still.png') })
  results['F-DS-06'] = { drawnAfterSky2s: drawn, skyBlue }
  console.log('[F-DS-06]', JSON.stringify(results['F-DS-06']))
  expect(drawn, '하늘로 돌아간 뒤 2초 동안 그린 프레임(한 번 그림 · 문서가 열려 있어 멈춤)').toBeGreaterThanOrEqual(1)
  expect(drawn).toBeLessThanOrEqual(3)
  expect(skyBlue, '하늘이 보임(검은 빈 캔버스가 아님)').toBeGreaterThan(20)
  const sky = p.locator('[data-test="sky"]')
  await expect(sky).toHaveAttribute('data-mode', 'still')
  expect(await sky.evaluate((c) => getComputedStyle(c).visibility)).toBe('visible')
  // closing the document: the sky moves
  const b2 = await p.evaluate(() => window.__skyDraws)
  await p.locator('.oef .bar [data-fit-close]').click()
  await expect(p.locator('.oef')).toHaveCount(0)
  await p.waitForTimeout(1000)
  const moved = (await p.evaluate(() => window.__skyDraws)) - b2
  results['F-DS-06'].drawsAfterClose1s = moved
  expect(moved, '닫은 뒤 1초 동안 하늘이 그린 프레임').toBeGreaterThan(20)
  expect(p.errors).toEqual([])
  await p.context().close()
})

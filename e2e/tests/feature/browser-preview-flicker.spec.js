// 브라우저 작업 미리보기 · 크게 보기가 깜빡이지 않는다 (change browser-late-menu-flicker, 스펙 openspec/specs/browser-handoff 「작업 화면은 깜빡이지 않는다」).
// 2026-12-20 15:22 데스크톱 앱 녹화: 「Gemini Deep Research 실행 및 Docs 내보내기」 브라우저 작업의 작업 미리보기와 크게 보기가 계속 깜빡였다
// (「지금 너무 깜빡거리네」 · 「왜 이렇게 깜빡거리니」).
// 원인: 라이브 화면은 1초에 3장쯤 바뀌는 그림이다. 그 위에 창을 다 덮는 흐림 층(backdrop-filter — 작은 원을 눌러 연 카드 .peek 24px,
// 크게 보기 .handoff 30px)이 있어, 그림이 바뀔 때마다 창 크기의 흐림을 다시 했고, 그 아래 하늘도 매 프레임 다시 그려졌다. macOS 120 Hz 의
// Chromium 은 그런 흐림 층을 한 프레임씩 빠뜨린다(앞의 doc-panel-scroll-flicker 와 같은 조건 — Chromium issue 524030512).
// OS 가 화면에 내놓는 프레임은 이 시험이 볼 수 없다(화면 기록 권한) — 그 조건이 없다는 것과, 앱 쪽에서 그림이 한 번도 빠지지 않는다는 것을 잰다.
//   F-BF-01 작은 미리보기(채팅 속 카드): 15초 동안 그림 3 fps — 그림이 없거나 덜 풀린 프레임 0 · 보이지 않은 프레임 0 · 그림 자리가 빈 화면 캡처 프레임 0 ·
//           그림 위의 흐림 층 0 · 그 사이 하늘이 그린 프레임 0
//   F-BF-02 작은 원(독) → 눌러 연 카드(.peek): 같은 판정
//   F-BF-03 크게 보기(.handoff, 「확장」): 같은 판정
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/browser-preview-flicker.spec.js
import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { REPO } from '../../lib/localStack.js'
import { startPreview, countSkyDraws, startFrames, startProbe, glassOver, screencast, blankFrames } from '../../lib/previewFlicker.js'

test.describe.configure({ timeout: 300_000 })
test.use({ channel: 'chrome' })

const OUT = process.env.RT_BF_OUT || path.join(REPO, 'openspec/changes/browser-late-menu-flicker/e2e')
const SECONDS = Number(process.env.RT_BF_SECONDS) || 15
let W
const results = {}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(OUT, { recursive: true })
  W = await startPreview({ apiFrom: Number(process.env.RT_API_FROM) || 8981, webFrom: Number(process.env.RT_WEB_FROM) || 5581 })
})
test.afterAll(async () => {
  // (a failing test restarts the worker: what the earlier ones measured is kept in the file)
  const file = path.join(OUT, `bf-measure${process.env.RT_BF_TAG || ''}.json`)
  const was = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  fs.writeFileSync(file, `${JSON.stringify({ ...was, ...results }, null, 1)}\n`)
  await W?.stop()
})

async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'ko-KR', baseURL: W.S.web })
  await ctx.addInitScript((s) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', 'dark') } }, JSON.stringify(W.ME.session))
  await ctx.addInitScript(countSkyDraws)
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat')
  await expect(p.locator('.task .screen')).toBeVisible({ timeout: 30_000 })
  await p.waitForTimeout(1500)
  return { ctx, p }
}

// frames pushed for SECONDS while the screen is recorded → the numbers of one view
async function measure(browser, p, { key, root, box }) {
  const info = await p.evaluate(startFrames, { taskId: W.taskId, fps: 3 })
  await p.waitForTimeout(600)
  const glass = await p.evaluate(glassOver, box)
  await p.evaluate(startProbe, { root })
  await p.evaluate(() => { window.__skyDraws = 0 })
  const frames = await screencast(p, () => p.waitForTimeout(SECONDS * 1000))
  const probe = await p.evaluate(() => window.__probe.stop())
  const sky = await p.evaluate(() => window.__skyDraws)
  const pushed = await p.evaluate(() => window.__framesPushed())
  const blank = await blankFrames(browser, frames, glass.rect)
  const r = { seconds: SECONDS, framePx: info.size, pushed, probe, glass, sky, screen: blank }
  results[key] = r
  console.log(`[${key}]`, JSON.stringify({ pushed, probe, glassLayers: glass.layers.map((l) => `${l.el} ${l.filter} ${l.w}x${l.h}`), sky, screen: blank }))
  return r
}
const judge = (r) => {
  expect(r.pushed).toBeGreaterThan(SECONDS * 2)
  expect(r.probe.noImg, '그림이 없는 프레임').toBe(0)
  expect(r.probe.undecoded, '덜 풀린 프레임').toBe(0)
  expect(r.probe.hidden, '보이지 않은 프레임').toBe(0)
  expect(r.screen.blank, '그림 자리가 빈 화면 캡처 프레임').toBe(0)
  expect(r.glass.layers, '그림 위의 흐림 층').toEqual([])
  expect(r.sky, '그 사이 하늘이 그린 프레임').toBe(0)
}

test('F-BF-01 작은 미리보기(채팅 속 카드): 깜빡임 0', async ({ browser }) => {
  const { ctx, p } = await open(browser)
  const r = await measure(browser, p, { key: 'preview', root: '.task', box: '.task .screen' })
  await p.screenshot({ path: path.join(OUT, `bf-preview${process.env.RT_BF_TAG || ''}.png`) })
  expect(p.errors).toEqual([])
  await ctx.close()
  judge(r)
})

test('F-BF-02 작은 원(독) 눌러 연 카드: 깜빡임 0', async ({ browser }) => {
  const { ctx, p } = await open(browser)
  await p.locator('.foot .dock').click()
  await expect(p.locator('.peek .pcard .screen')).toBeVisible()
  await p.waitForTimeout(900)
  const r = await measure(browser, p, { key: 'peek', root: '.peek', box: '.peek .pcard .screen' })
  await p.screenshot({ path: path.join(OUT, `bf-peek${process.env.RT_BF_TAG || ''}.png`) })
  expect(p.errors).toEqual([])
  await ctx.close()
  judge(r)
})

test('F-BF-03 크게 보기(확장): 깜빡임 0', async ({ browser }) => {
  const { ctx, p } = await open(browser)
  await p.locator('.task').getByRole('button', { name: '확장' }).click()
  await expect(p.locator('.handoff .screen')).toBeVisible()
  await p.waitForTimeout(900)
  const r = await measure(browser, p, { key: 'handoff', root: '.handoff', box: '.handoff .screen' })
  await p.screenshot({ path: path.join(OUT, `bf-handoff${process.env.RT_BF_TAG || ''}.png`) })
  expect(p.errors).toEqual([])
  await ctx.close()
  judge(r)
})

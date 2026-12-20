// 일러스트 배경 (change theme-ai-illustration-backgrounds, 스펙 openspec/specs/daily-background 「Lite 에 들어 있는 일러스트를 배경으로 고를 수
// 있다」 · 「일러스트는 테마의 그림으로 보이고 그 위의 글은 WCAG AA 로 읽힌다」). 2026-12-19 사용자(office-touch-text-select 의 구현 설명 영상
// https://youtu.be/9bAs1V7xc2I 에 남긴 말): 「지금 이 설명 영상의 배경 그림이 너무 좋다. (아마 그려넣은듯한 일러스트) 이 ai로 그려넣은 이미지도
// 테마에서 선택할 수 있게해줘.」 — 그 그림은 시험이 SVG 코드로 그린 밤 능선(e2e/lib/docScroll.js)이었다. 이제 Lite 가 그 그림과 세 쌍을 더
// 낮 · 밤 그림으로 가지고 있고, Home 의 「오늘의 배경」과 설정 › 시스템 설정 › 테마 아래에서 고른다.
//   F-ART-01 PC 1280 · 밤: 「일러스트」 줄 네 칸(밤 그림) → 「능선」 → 바로 배경(밤 그림 · 가림막) · 서버에 저장 · 새로 고쳐도 · 창의 색 ·
//            구석 출처 없음 · 배경의 모든 화소가 밤 글자와 4.5:1 넘게
//   F-ART-02 PC 1280 · 낮 → 설정: 「바다」(낮 그림, 화소 4.5:1) → 설정 › 시스템 설정 › 테마 아래 같은 칸 → 밤으로 바꾸면 같은 그림의 밤 그림 →
//            거기서 「숲」 → 「하늘로」
//   F-ART-03 휴대폰 390 · 밤 · 손가락: 칸 줄은 패널 안에서만 옆으로, 화면은 밀리지 않음 → 「도시」 → 세로 그림(1080×1920) · 화소 4.5:1 →
//            가로로 돌리면 같은 층에서 넓은 그림(1920×1280)
//   F-ART-04 「자동」 테마: 오후 1시는 낮 그림 · 낮 테마, 새벽 2시는 밤 그림 · 밤 테마(같은 고른 그림)
//   F-ART-05 회사 관리자가 인터넷 배경 사진을 꺼도 일러스트 줄과 고른 그림은 남는다
//   F-ART-06 영어 화면: 줄 이름 · 그림 이름 · 안내 · 설정의 글이 영어로(src/i18n/ko-en.json)
//   F-ART-07 다른 판의 앱이 저장한 이름(이 앱에 없는 그림): 하늘 · 「하늘」 칸이 고른 상태
//   F-ART-08 움직임 줄이기: 그림이 서서히 나타나지 않고 바로(전환 시간 0)
// 자기 스택(lib/localStack.js — 이 작업 트리의 BFF · Vite, 빈 포트). 사진 사이트는 부르지 않는다(PRO_BG_COMMONS_API 는 닿지 않는 주소 — 추천
// 사진은 없고, 일러스트는 인터넷에서 아무것도 받지 않는다). 사람은 지어낸 것(윤가람).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/illustration-background.spec.js
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { artTop } from '../../../src/sky/illustrations.js'
import { SCRIM_TOP } from '../../../src/appWindow.js'
import { rgbOf, hexOf, over } from '../../../src/sky/solid.js'

test.describe.configure({ mode: 'serial', timeout: 300_000 })
test.use({ channel: 'chromium' })

const SHOTS = path.join(REPO, 'openspec/specs/daily-background/e2e/results')
const NOWHERE = 'http://127.0.0.1:9'
const SEOUL = JSON.stringify({ lat: 37.5665, lon: 126.978, place: 'Seoul, KR', approx: true })
const INK = { light: [29, 29, 31], dark: [245, 245, 247] }
let S, ME

test.beforeAll(async () => {
  test.setTimeout(180_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const run = crypto.randomBytes(3).toString('hex')
  S = await startStack({ tenant: `art-bg-${run}`, apiFrom: Number(process.env.RT_API_FROM) || 8961, webFrom: Number(process.env.RT_WEB_FROM) || 5511,
    env: { PRO_BG_COMMONS_API: `${NOWHERE}/w/api.php`, PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE,
      PRO_MCP_HUB_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_EMBED_URL: '', PRO_TERMINAL_KEY: '' } })
  ME = await S.person(process.env.RT_ART_EMAIL || `pro-rt-art-${run}@uengine.org`, '윤가람')
  await S.join(ME)
})
test.afterAll(async () => {
  if (!S) return
  await S.q('delete from pro_profile where user_id=$1', [ME?.id]).catch(() => {})
  await S.q('delete from pro_background_settings where tenant_id=$1', [S.tenant]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [S.tenant]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [S.tenant]).catch(() => {})
  if (ME) await S.q('delete from auth.users where email=$1', [ME.email]).catch(() => {})
  await S.stop()
})
const saved = async () => (await S.q('select background from pro_profile where user_id=$1', [ME.id]))[0]?.background ?? null
const choose = (body) => S.api(ME.token, '/background', { method: body ? 'PUT' : 'DELETE', body })

async function open(browser, { theme = 'dark', phone = false, at = null, path: where = '/chat', reduced = false } = {}) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: phone ? 3 : 1,
    locale: 'ko-KR', baseURL: S.web, ...(phone ? { hasTouch: true, isMobile: true } : {}), ...(reduced ? { reducedMotion: 'reduce' } : {}) })
  await ctx.addInitScript(([s, t, place]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', t)
    localStorage.setItem('pgpt-pro-place', place)
  }, [JSON.stringify(ME.session), theme, SEOUL])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  if (at) await p.clock.install({ time: at })
  await p.goto(where)
  return p
}
const home = async (p) => {
  await expect(p.locator('[data-test="bg-picker"]')).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('[data-test="bg-art-tile"]')).toHaveCount(4)
}
const art = (p) => p.locator('[data-test="photo-backdrop"]')
// the backdrop shows this picture: its layer loaded and faded in (and the sky under it hidden)
const showing = async (p, v) => {
  await expect(art(p)).toHaveAttribute('data-art', v, { timeout: 15_000 })
  await p.waitForTimeout(1500)
}
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, name) })

// the backdrop alone (the page hidden for a moment): every pixel's contrast with the theme's ink → the lowest, and where
async function lowestContrast(p, ink) {
  await p.addStyleTag({ content: '.page, .credit, [data-test="bg-corner-credit"] { visibility: hidden !important; }' })
  await p.waitForTimeout(300)
  const png = await p.screenshot()
  await p.evaluate(() => document.querySelectorAll('style').forEach((s) => { if (s.textContent.includes('visibility: hidden !important')) s.remove() }))
  const probe = await p.context().newPage()
  try {
    return await probe.evaluate(async ([b64, k]) => {
      const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
      const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
      const li = L(...k)
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const x = c.getContext('2d'); x.drawImage(img, 0, 0)
      const d = x.getImageData(0, 0, c.width, c.height).data
      let low = Infinity, at = null
      for (let i = 0; i < d.length; i += 4) {
        const l = L(d[i], d[i + 1], d[i + 2])
        const ratio = (Math.max(l, li) + 0.05) / (Math.min(l, li) + 0.05)
        if (ratio < low) { low = ratio; at = [(i / 4) % c.width, Math.floor(i / 4 / c.width), d[i], d[i + 1], d[i + 2]] }
      }
      return { low, at, w: c.width, h: c.height }
    }, [png.toString('base64'), ink])
  } finally { await probe.close() }
}

test('F-ART-01 PC 1280 · 밤: 「일러스트」 줄에서 「능선」을 누르면 바로 그 밤 그림이 배경(가림막) · 저장 · 새로 고쳐도 · 창의 색 · 모든 화소가 글자와 4.5:1 넘게', async ({ browser }) => {
  await choose(null)
  const p = await open(browser, { theme: 'dark' })
  await home(p)
  const tiles = p.locator('[data-test="bg-art-tile"]')
  await expect(tiles.locator('.lbl')).toHaveText(['능선', '바다', '숲', '도시'])
  for (const t of await tiles.all()) await expect(t).toHaveAttribute('data-theme', 'dark')
  await expect(p.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'true')
  await shot(p, 'f-art-01a-pc-dark-row.png')
  await tiles.filter({ hasText: '능선' }).click()
  await showing(p, 'ridge:dark')
  await expect(tiles.filter({ hasText: '능선' })).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'false')
  await expect(p.locator('[data-test="bg-art-note"]')).toBeVisible()
  await expect(p.locator('[data-test="photo-backdrop"] .scrim')).toHaveCSS('opacity', '1')
  await expect(p.locator('[data-test="bg-corner-credit"]')).toHaveCount(0)
  await expect(p.locator('[data-test="sky"]')).toHaveCSS('visibility', 'hidden', { timeout: 5000 })
  await expect.poll(saved).toMatchObject({ illustration: 'ridge' })
  // the window's colour (an installed app's title band): the picture's top under the scrim
  await expect(p.locator('meta[name="theme-color"]')).toHaveAttribute('content', hexOf(over(rgbOf(artTop('ridge', 'dark')), SCRIM_TOP.dark.rgb, SCRIM_TOP.dark.a)))
  await shot(p, 'f-art-01b-pc-dark-ridge.png')
  const c = await lowestContrast(p, INK.dark)
  console.log(`  F-ART-01 밤 능선: 가장 낮은 대비 ${c.low.toFixed(2)} at ${JSON.stringify(c.at)} (${c.w}×${c.h})`)
  expect(c.low).toBeGreaterThan(4.4)
  // a new page: the same
  await p.reload()
  await home(p)
  await showing(p, 'ridge:dark')
  await expect(p.locator('[data-test="bg-art-tile"][data-id="ridge"]')).toHaveAttribute('aria-pressed', 'true')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ART-02 PC 1280 · 낮: 「바다」 낮 그림(화소 4.5:1) → 설정 › 시스템 설정 › 테마 아래 같은 칸 → 밤으로 바꾸면 같은 그림의 밤 그림 → 「숲」 → 「하늘로」', async ({ browser }) => {
  await choose(null)
  const p = await open(browser, { theme: 'light' })
  await home(p)
  for (const t of await p.locator('[data-test="bg-art-tile"]').all()) await expect(t).toHaveAttribute('data-theme', 'light')
  await p.locator('[data-test="bg-art-tile"][data-id="coast"]').click()
  await showing(p, 'coast:light')
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  await shot(p, 'f-art-02a-pc-light-coast.png')
  const c = await lowestContrast(p, INK.light)
  console.log(`  F-ART-02 낮 바다: 가장 낮은 대비 ${c.low.toFixed(2)} at ${JSON.stringify(c.at)}`)
  expect(c.low).toBeGreaterThan(4.4)
  // Settings › 시스템 설정: the theme, and under it the same tiles (the chosen one marked)
  await p.goto('/settings/system')
  const row = p.locator('[data-test="theme-arts"]')
  await expect(row).toBeVisible({ timeout: 20_000 })
  await expect(row.locator('[data-test="bg-art-tile"][data-id="coast"]')).toHaveAttribute('aria-pressed', 'true')
  await showing(p, 'coast:light')
  // the night theme: the same illustration, its night picture
  await p.locator('.seg button', { hasText: '밤' }).click()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  await showing(p, 'coast:dark')
  for (const t of await row.locator('[data-test="bg-art-tile"]').all()) await expect(t).toHaveAttribute('data-theme', 'dark')
  await row.locator('[data-test="bg-art-tile"][data-id="forest"]').click()
  await showing(p, 'forest:dark')
  await expect.poll(saved).toMatchObject({ illustration: 'forest' })
  await shot(p, 'f-art-02b-settings-dark-forest.png')
  const d = await lowestContrast(p, INK.dark)
  console.log(`  F-ART-02 밤 숲(설정): 가장 낮은 대비 ${d.low.toFixed(2)} at ${JSON.stringify(d.at)}`)
  expect(d.low).toBeGreaterThan(4.4)
  // 「하늘로」: the sky again, nothing saved
  await row.locator('[data-test="bg-art-sky"]').click()
  await expect(art(p)).toHaveAttribute('data-art', '', { timeout: 10_000 })
  await expect(p.locator('[data-test="sky"]')).toHaveCSS('visibility', 'visible')
  await expect.poll(saved).toBe(null)
  await expect(row.locator('[data-test="bg-art-sky"]')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ART-03 휴대폰 390 · 밤 · 손가락: 칸 줄은 패널 안에서만 옆으로 · 화면은 밀리지 않음 → 「도시」 → 세로 그림 · 화소 4.5:1', async ({ browser }) => {
  await choose(null)
  const p = await open(browser, { theme: 'dark', phone: true })
  await home(p)
  const row = p.locator('[data-test="weather-panel"] [data-test="bg-arts"]')
  const m = await row.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, x: getComputedStyle(el).overflowX }))
  expect(m.sw).toBeGreaterThan(m.cw)
  expect(m.x).toBe('auto')
  const city = row.locator('[data-test="bg-art-tile"][data-id="city"]')
  await city.scrollIntoViewIfNeeded()
  const page = await p.evaluate(() => ({ doc: document.scrollingElement.scrollWidth, w: innerWidth, panel: document.querySelector('[data-test="weather-panel"]').getBoundingClientRect().right }))
  expect(page.doc).toBeLessThanOrEqual(page.w)
  expect(page.panel).toBeLessThanOrEqual(390)
  await city.tap()
  await showing(p, 'city:dark')
  // the phone's own picture: drawn tall, not a slice of the wide one
  const size = await p.locator('[data-test="bg-art"]').last().evaluate((img) => [img.naturalWidth, img.naturalHeight])
  expect(size).toEqual([1080, 1920])
  await expect.poll(saved).toMatchObject({ illustration: 'city' })
  await shot(p, 'f-art-03-phone-dark-city.png')
  const c = await lowestContrast(p, INK.dark)
  console.log(`  F-ART-03 휴대폰 밤 도시: 가장 낮은 대비 ${c.low.toFixed(2)} at ${JSON.stringify(c.at)} (${c.w}×${c.h})`)
  expect(c.low).toBeGreaterThan(4.4)
  // turned sideways: the same layer, now the wide picture (no new layer fading in)
  const layers = () => p.locator('[data-test="bg-art"]').count()
  const before = await layers()
  await p.setViewportSize({ width: 844, height: 390 })
  await expect.poll(() => p.locator('[data-test="bg-art"]').last().evaluate((img) => [img.naturalWidth, img.naturalHeight])).toEqual([1920, 1280])
  expect(await layers()).toBe(before)
  await expect(art(p)).toHaveAttribute('data-art', 'city:dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ART-04 「자동」 테마: 오후 1시는 낮 그림 · 낮 테마, 새벽 2시는 밤 그림 · 밤 테마(고른 그림은 같다)', async ({ browser }) => {
  await choose({ illustration: 'forest' })
  const kstDay = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
  const at = (h) => new Date(`${kstDay}T${String(h).padStart(2, '0')}:00:00+09:00`)
  for (const [hour, t] of [[13, 'light'], [2, 'dark']]) {
    const p = await open(browser, { theme: 'auto', at: at(hour) })
    await home(p)
    await showing(p, `forest:${t}`)
    await expect(p.locator('html'), `${hour}시`).toHaveAttribute('data-theme', t)
    for (const x of await p.locator('[data-test="bg-art-tile"]').all()) await expect(x).toHaveAttribute('data-theme', t)
    await shot(p, `f-art-04${t === 'light' ? 'a' : 'b'}-auto-${hour}h-forest-${t}.png`)
    const c = await lowestContrast(p, INK[t])
    console.log(`  F-ART-04 자동 ${hour}시 숲(${t}): 가장 낮은 대비 ${c.low.toFixed(2)}`)
    expect(c.low).toBeGreaterThan(4.4)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-ART-05 회사 관리자가 인터넷 배경 사진을 꺼도 「일러스트」 줄과 고른 그림은 남는다', async ({ browser }) => {
  await choose({ illustration: 'ridge' })
  // this person runs the company (the admin API — Settings › 시스템 설정 › 인터넷 배경 사진)
  await S.q('update users set is_admin=true where id::text=$1 and tenant_id=$2', [ME.id, S.tenant])
  await S.api(ME.token, '/admin/background', { method: 'PUT', body: { enabled: false } })
  try {
    const p = await open(browser, { theme: 'dark' })
    await home(p)
    await showing(p, 'ridge:dark')
    await expect(p.locator('[data-test="bg-tile"]:not([data-id="sky"])')).toHaveCount(0)
    await expect(p.locator('[data-test="bg-mood-calm"]')).toHaveCount(0)
    await p.locator('[data-test="bg-art-tile"][data-id="coast"]').click()
    await showing(p, 'coast:dark')
    await expect.poll(saved).toMatchObject({ illustration: 'coast' })
    await shot(p, 'f-art-05-photos-off.png')
    expect(p.errors).toEqual([])
    await p.context().close()
  } finally {
    await S.api(ME.token, '/admin/background', { method: 'PUT', body: { enabled: true } })
  }
})

test('F-ART-06 영어 화면: 「Illustrations」 줄 · 그림 이름 · 안내 · 설정의 「Background illustration」', async ({ browser }) => {
  await choose({ illustration: 'ridge' })
  const p = await open(browser, { theme: 'dark', path: '/chat?lang=en' })
  await home(p)
  await expect(p.locator('[data-test="bg-picker"] .arth')).toHaveText('Illustrations')
  await expect(p.locator('[data-test="bg-picker"] [data-test="bg-art-tile"] .lbl')).toHaveText(['Ridge', 'Sea', 'Forest', 'City'])
  await expect(p.locator('[data-test="bg-picker"] [data-test="bg-art-note"]')).toHaveText('A picture that comes with Lite. It switches between its day and night picture with the theme.')
  await p.goto('/settings/system')
  const row = p.locator('[data-test="theme-arts"]')
  await expect(row.locator('b')).toHaveText('Background illustration', { timeout: 20_000 })
  await expect(row.locator('[data-test="bg-art-sky"]')).toHaveText('Back to the sky')
  // (the sheet's own entrance settles first)
  await p.waitForTimeout(1500)
  await shot(p, 'f-art-06-english-settings.png')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ART-07 다른 판의 앱이 저장한 이름(이 앱에 없는 그림)이면 하늘 · 「하늘」 칸이 고른 상태 · 일러스트 칸은 고르지 않은 상태', async ({ browser }) => {
  // (the server takes only this app's names: written straight to the row, as another version of the app might have saved it)
  await S.q('insert into pro_profile(user_id, email) values ($1,$2) on conflict (user_id) do nothing', [ME.id, ME.email])
  await S.q('update pro_profile set background=$2 where user_id=$1', [ME.id, { illustration: 'aurora', at: new Date().toISOString() }])
  const p = await open(browser, { theme: 'dark' })
  await home(p)
  await p.waitForTimeout(1500)
  await expect(art(p)).toHaveAttribute('data-art', '')
  await expect(p.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('[data-test="bg-art-tile"][aria-pressed="true"]')).toHaveCount(0)
  await expect(p.locator('[data-test="sky"]')).toHaveCSS('visibility', 'visible')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ART-08 움직임 줄이기: 「바다」를 누르면 그림이 서서히 나타나지 않고 바로 보인다(전환 시간 0)', async ({ browser }) => {
  await choose(null)
  const p = await open(browser, { theme: 'dark', reduced: true })
  await home(p)
  await p.locator('[data-test="bg-art-tile"][data-id="coast"]').click()
  const img = p.locator('[data-test="bg-art"]').last()
  await expect(img).toHaveClass(/shown/, { timeout: 2000 })
  const t = await img.evaluate((el) => ({ d: getComputedStyle(el).transitionDuration, o: getComputedStyle(el).opacity }))
  expect(t.d.split(',').every((x) => parseFloat(x) === 0)).toBe(true)
  expect(t.o).toBe('1')
  await expect(art(p)).toHaveAttribute('data-art', 'coast:dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})

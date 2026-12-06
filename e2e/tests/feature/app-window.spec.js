// 설치 앱 창도 앱 배경이 제목 줄까지 (2026-12-05 사용자 「일렉트론 버전에서 저 타이틀바가 붙는것은 언제부터인가? 전체 배경으로 깔렸던 원래대로
// 원복하라.」 — 붙인 화면은 Chrome 의 설치 앱 창: 짙은 남색 제목 줄 · 신호등 · 열쇠 · 돋보기 · 퍼즐 · ⋮).
// Chrome's installed-app window with its title bar hidden (Window Controls Overlay — public/manifest.webmanifest display_override): the
// page has the whole window, Chrome's buttons sit over its top, and the top bar steps around them as in the desktop app (src/appWindow.js,
// src/styles/desktop.css); the window's colour (theme-color) follows the page's top. A test browser is never an installed app, so:
//   - navigator.windowControlsOverlay is stood in (an init script: visible, the free title area between the buttons, geometrychange) with
//     the geometry Chrome's DevTools draws for macOS — traffic lights 0..86, ⋮ · ˄ 117 on the right (wider with extension icons), 40 tall
//   - Chrome's buttons are drawn over the page by DevTools (CDP Overlay.setShowWindowControlsOverlay, in the page's theme-color) for the
//     screens kept as evidence — the patches under the buttons are what the theme-color paints
// Change: openspec/changes/app-window-full-background (spec installed-app-window). Pure rules: server/test/appWindow.test.js (U-AW-…).
// RT_SHOT_DIR=<dir> keeps the screens there (default: the change's e2e/results).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test, expect } from '../../lib/fixtures.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SHOTS = process.env.RT_SHOT_DIR || path.resolve(here, '../../../openspec/changes/app-window-full-background/e2e/results')
const MAC = { left: 86, right: 117, h: 40 }
const AREA = 'appwin'

// the stand-in overlay: window.__wco.set({visible, left, right, h}) changes it and sends geometrychange
function standIn(cfg) {
  const ls = new Set()
  const st = { ...cfg }
  const rect = () => (st.visible ? new DOMRect(st.left, 0, Math.max(0, innerWidth - st.left - st.right), st.h) : new DOMRect(0, 0, 0, 0))
  const wco = {
    get visible() { return st.visible },
    getTitlebarAreaRect: rect,
    addEventListener(t, f) { if (t === 'geometrychange') ls.add(f) },
    removeEventListener(t, f) { ls.delete(f) },
  }
  Object.defineProperty(Navigator.prototype, 'windowControlsOverlay', { configurable: true, get: () => wco })
  window.__wco = { set(v) { Object.assign(st, v); for (const f of ls) f({ titlebarAreaRect: rect(), visible: st.visible }) } }
}

async function open(pageAs, { viewport = { width: 1280, height: 720 }, overlay = MAC, theme = 'dark', path: to = '/folders', signedOut = false, desktop = null } = {}) {
  const p = await pageAs(AREA, { viewport })
  await p.addInitScript((t) => { try { localStorage.setItem('pgpt-pro-theme', t); localStorage.setItem('pgl-lang', 'ko') } catch { /* */ } }, theme)
  if (signedOut) await p.addInitScript(() => { try { localStorage.removeItem('pgpt-pro-session') } catch { /* */ } })
  if (overlay) await p.addInitScript(standIn, { visible: true, ...overlay })
  // the desktop app's preload, as desktop/src/preload.js marks the page (before the page's own scripts)
  if (desktop) {
    await p.addInitScript((d) => {
      const mark = () => { const el = document.documentElement; if (!el) return false; el.classList.add('pgl-desktop', 'pgl-os-darwin'); el.style.setProperty('--pgl-tb-left', `${d.left}px`); el.style.setProperty('--pgl-tb-right', '0px'); return true }
      if (!mark()) { const mo = new MutationObserver(() => { if (mark()) mo.disconnect() }); mo.observe(document, { childList: true }) }
    }, desktop)
  }
  await p.goto(to)
  return p
}

const themeColor = (p) => p.evaluate(() => document.querySelector('meta[name="theme-color"]')?.content)
// Chrome's buttons over the page, in the theme-color the page has now (CDP — what DevTools' 「Window Controls Overlay」 emulation draws)
async function drawButtons(p, platform = 'Mac') {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('DOM.enable')
  await cdp.send('Overlay.enable')
  await cdp.send('Overlay.setShowWindowControlsOverlay', { windowControlsOverlayConfig: { showCSS: false, selectedPlatform: platform, themeColor: await themeColor(p) } })
  await p.waitForTimeout(300)
  return cdp
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true })
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

// the top bar, the strip that moves the window, and whether its buttons take clicks
const measure = (p) => p.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) } }
  const region = (el, pseudo) => (el ? getComputedStyle(el, pseudo).getPropertyValue('app-region') || getComputedStyle(el, pseudo).getPropertyValue('-webkit-app-region') || 'none' : null)
  const top = document.querySelector('header.top')
  const btns = top ? [...top.querySelectorAll('button')].filter((b) => b.offsetParent) : []
  const el = document.documentElement
  return {
    cls: [...el.classList].filter((c) => c.startsWith('pgl-')).sort(),
    vars: ['--pgl-tb-left', '--pgl-tb-right', '--pgl-tb-h'].map((k) => el.style.getPropertyValue(k)),
    home: r(top?.querySelector('button.home')), seg: r(top?.querySelector('.seg')), right: r(top?.querySelector('.right')), avatar: r(top?.querySelector('button.avatar')),
    pad: top ? [getComputedStyle(top).paddingLeft, getComputedStyle(top).paddingRight] : null,
    strip: { region: region(document.body, '::before'), height: getComputedStyle(document.body, '::before').height },
    buttonsNoDrag: btns.length > 0 && btns.every((b) => region(b) === 'no-drag'),
    navNoDrag: region(top?.querySelector('.seg')) === 'no-drag',
  }
})
// nothing of the top bar under Chrome's buttons: left 0..left, right W-right..W, 0..h
function clearOf(m, { left, right, h }, width) {
  for (const k of ['home', 'seg', 'right']) {
    const b = m[k]
    expect(b, k).toBeTruthy()
    const underLeft = b.l < left && b.t < h
    const underRight = b.r > width - right && b.t < h
    expect(underLeft || underRight, `${k} ${JSON.stringify(b)} under the window's buttons`).toBe(false)
  }
}
// the largest step (one channel, 0..255) between the patch under Chrome's buttons and the page right beside it, left and right, on a
// screenshot with the buttons drawn — 0 is no seam at all
// the sky is a gradient with clouds, and its two top corners differ (a light sky by ~40): one colour for both is close, not equal
// (measured 2026-12-06: dark 10, light 33)
const SKY_SEAM = 40
async function seam(p, { left, right }, width) {
  const png = (await p.screenshot()).toString('base64')
  return p.evaluate(async ({ png, pts }) => {
    const img = new Image()
    img.src = `data:image/png;base64,${png}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width; c.height = img.height
    const g = c.getContext('2d')
    g.drawImage(img, 0, 0)
    const at = ([x, y]) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3)
    let worst = 0
    for (const [a, b] of pts) { const x = at(a), y = at(b); worst = Math.max(worst, ...x.map((v, i) => Math.abs(v - y[i]))) }
    return worst
  }, { png, pts: [[[left - 6, 4], [left + 5, 4]], [[width - right + 5, 34], [width - right - 5, 34]]] })
}
async function waitSkyColour(p) {
  // the sky canvas samples its top once a second, and a freshly opened sky eases into its palette over a few seconds: wait until the
  // theme-color has stayed the same for two samples (Chrome would repaint its patches as it changes; DevTools draws them once)
  let last = null, same = 0
  await expect.poll(async () => {
    const c = await themeColor(p)
    same = c && c === last ? same + 1 : 0
    last = c
    return same >= 2
  }, { timeout: 20_000, intervals: [1000] }).toBe(true)
}

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ as }) => {
  // the sky (no colour, no photo) unless a test chooses one
  const c = await as(AREA)
  await c.del('/background')
})

test('F-AW-01 제목 줄을 숨긴 설치 앱 창(맥): 배경이 창 맨 위까지, 위 메뉴 줄은 신호등과 ⋮ 를 비켜 같은 줄에, 빈 곳은 창을 끈다 — 밝음 · 어두움', async ({ pageAs }) => {
  for (const theme of ['dark', 'light']) {
    const p = await open(pageAs, { theme })
    await expect(p.locator('header.top')).toBeVisible()
    await expect.poll(async () => (await measure(p)).cls.join(' ')).toBe('pgl-wco pgl-wco-l pgl-wco-r')
    const m = await measure(p)
    expect(m.vars).toEqual(['86px', '117px', '40px'])
    // the top bar is still the window's top row (not pushed below the buttons), stepped around them
    expect(m.home.t).toBe(10)
    expect(m.pad).toEqual(['98px', '129px'])
    clearOf(m, MAC, 1280)
    expect(m.home.l).toBe(98)
    expect(m.avatar.r).toBeLessThanOrEqual(1280 - 117 - 12)
    expect(m.strip).toEqual({ region: 'drag', height: '68px' })
    expect(m.buttonsNoDrag).toBe(true)
    expect(m.navNoDrag).toBe(true)
    // the page's own background at the very top (no band of another colour): the sky canvas covers the window from y 0
    const sky = await p.locator('canvas[data-test="sky"]').boundingBox()
    expect(sky.y).toBeLessThanOrEqual(0)
    // a click on a button in that row still works
    await p.locator('header.top .seg button[data-tab="chat"]').click()
    await p.waitForURL(/\/chat/)
    await p.goto('/folders')
    await expect(p.locator('header.top')).toBeVisible()
    await waitSkyColour(p)
    await drawButtons(p)
    await shot(p, `aw01-folders-1280-${theme}`)
    expect(p.errors).toEqual([])
  }
})

test('F-AW-02 창의 색은 화면 맨 위의 색: 단색 배경(세이지)이면 그 색, 하늘이면 그려진 하늘 맨 위 — 단추 밑 바탕과 그 옆 화면 사이에 이음매가 없다', async ({ pageAs, as, cleanup }) => {
  const c = await as(AREA)
  cleanup(() => c.del('/background'))
  expect((await c.put('/background', { color: '#b7c6b2' })).status).toBe(200)
  // (the patches DevTools draws have macOS's geometry: the stand-in has the same)
  const p = await open(pageAs, { theme: 'auto' })
  await expect(p.locator('[data-test="bg-solid"]')).toHaveCount(1)
  await expect.poll(() => themeColor(p)).toBe('#b7c6b2')
  clearOf(await measure(p), MAC, 1280)
  await p.waitForTimeout(1300) // (the colour layer fades in)
  await drawButtons(p)
  await shot(p, 'aw02-folders-1280-sage')
  expect(await seam(p, MAC, 1280)).toBeLessThanOrEqual(3)
  // the sky (dark · light): the sky's top as drawn, sampled where the buttons are — close to the screen beside them
  for (const theme of ['dark', 'light']) {
    await c.del('/background')
    const q = await open(pageAs, { theme })
    await expect(q.locator('header.top')).toBeVisible()
    await waitSkyColour(q)
    await drawButtons(q)
    const d = await seam(q, MAC, 1280)
    console.log(`[F-AW-02] sky ${theme}: theme-color ${await themeColor(q)}, largest step at the buttons' edges ${d}`)
    expect(d).toBeLessThanOrEqual(SKY_SEAM)
    expect(q.errors).toEqual([])
  }
  expect(p.errors).toEqual([])
})

test('F-AW-03 제목 줄을 다시 보이면(˄): 표시가 모두 빠지고 위 메뉴 줄은 원래 여백 — 그 제목 줄의 색도 화면 맨 위의 색', async ({ pageAs, as, cleanup }) => {
  const c = await as(AREA)
  cleanup(() => c.del('/background'))
  await c.put('/background', { color: '#b7c6b2' })
  const p = await open(pageAs, { theme: 'auto' })
  await expect.poll(async () => (await measure(p)).cls.includes('pgl-wco')).toBe(true)
  // the chosen colour arrives with the profile, after the first paint (until then the window takes the sky's colour)
  await expect(p.locator('[data-test="bg-solid"]')).toHaveCount(1)
  await p.evaluate(() => window.__wco.set({ visible: false }))
  await expect.poll(async () => (await measure(p)).cls).toEqual([])
  const m = await measure(p)
  expect(m.vars).toEqual(['', '', ''])
  expect(m.pad).toEqual(['16px', '16px'])
  expect(m.strip.region).toBe('none')
  // Chrome paints its title bar in the theme-color: the page's top colour, so the bar reads as part of the background
  await expect.poll(() => themeColor(p)).toBe('#b7c6b2')
  // and hidden again
  await p.evaluate(() => window.__wco.set({ visible: true }))
  await expect.poll(async () => (await measure(p)).cls.join(' ')).toBe('pgl-wco pgl-wco-l pgl-wco-r')
})

test('F-AW-04 좁은 창(390)에서 제목 줄을 숨기면: 위 메뉴 줄을 단추 아래로 내리고(하늘은 단추 밑까지), 단추 띠가 창을 끈다', async ({ pageAs }) => {
  const p = await open(pageAs, { viewport: { width: 390, height: 844 } })
  await expect(p.locator('header.top.narrow')).toBeVisible()
  await expect.poll(async () => (await measure(p)).cls.join(' ')).toBe('pgl-wco pgl-wco-stack')
  const m = await measure(p)
  expect(m.vars).toEqual(['0px', '0px', '40px'])
  expect(m.home.t).toBe(40 + 10)
  expect(m.pad).toEqual(['16px', '16px'])
  expect(m.strip).toEqual({ region: 'drag', height: '40px' })
  // the sky still starts at the window's top (under the buttons)
  expect((await p.locator('canvas[data-test="sky"]').boundingBox()).y).toBeLessThanOrEqual(0)
  await waitSkyColour(p)
  await drawButtons(p)
  await shot(p, 'aw04-folders-390-dark')
  expect(p.errors).toEqual([])
})

test('F-AW-05 넓은 창이어도 가운데 알약이 오른쪽 묶음과 겹치면(900, 오른쪽 아이콘 많음) 내리고, 넓히면 다시 같은 줄로', async ({ pageAs }) => {
  const wide = { left: 86, right: 200, h: 40 }
  const p = await open(pageAs, { viewport: { width: 900, height: 720 }, overlay: wide })
  await expect(p.locator('header.top')).toBeVisible()
  await expect.poll(async () => (await measure(p)).cls.join(' ')).toBe('pgl-wco pgl-wco-stack')
  let m = await measure(p)
  expect(m.home.t).toBe(50)
  // nothing overlaps in the row below the buttons
  expect(m.seg.r).toBeLessThanOrEqual(m.right.l)
  await drawButtons(p)
  await shot(p, 'aw05-folders-900-stack')
  await p.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(async () => (await measure(p)).cls.join(' ')).toBe('pgl-wco pgl-wco-l pgl-wco-r')
  m = await measure(p)
  expect(m.home.t).toBe(10)
  clearOf(m, wide, 1280)
  expect(m.seg.r).toBeLessThanOrEqual(m.right.l)
})

test('F-AW-06 보통 브라우저 탭과 휴대폰은 그대로: 표시 없음 · 여백 16px · 끄는 띠 없음 (1280 · 390)', async ({ pageAs }) => {
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    // a Chrome tab has the API, never visible
    const p = await open(pageAs, { viewport, overlay: { visible: false, left: 0, right: 0, h: 0 } })
    await expect(p.locator('header.top')).toBeVisible()
    await p.waitForTimeout(1000)
    const m = await measure(p)
    expect(m.cls).toEqual([])
    expect(m.vars).toEqual(['', '', ''])
    expect(m.pad).toEqual(['16px', '16px'])
    expect(m.strip.region).toBe('none')
    expect(m.home.t).toBe(10)
    if (viewport.width === 390) await shot(p, 'aw06-folders-390-tab')
    expect(p.errors).toEqual([])
  }
})

test('F-AW-07 데스크톱 앱(일렉트론)은 손대지 않는다: 오버레이가 보인다고 해도 preload 의 표시와 자리 그대로', async ({ pageAs }) => {
  // Electron's own overlay on Windows reports visible too — the page leaves it to the preload
  const p = await open(pageAs, { desktop: { left: 80 }, overlay: { left: 0, right: 138, h: 40 } })
  await expect(p.locator('header.top')).toBeVisible()
  await p.waitForTimeout(1200)
  const m = await measure(p)
  expect(m.cls).toEqual(['pgl-desktop', 'pgl-os-darwin'])
  expect(m.vars).toEqual(['80px', '0px', ''])
  expect(m.pad).toEqual(['92px', '16px'])
  expect(m.strip).toEqual({ region: 'drag', height: '68px' })
  expect(m.home.l).toBe(92)
})

test('F-AW-08 다음에 열 때는 지난 색부터: 앱이 그려지기 전에 theme-color 가 기억한 색으로(남색 띠가 번쩍이지 않게)', async ({ pageAs, as, cleanup }) => {
  const c = await as(AREA)
  cleanup(() => c.del('/background'))
  await c.put('/background', { color: '#b7c6b2' })
  const p = await open(pageAs, { theme: 'auto' })
  await expect.poll(() => themeColor(p)).toBe('#b7c6b2')
  expect(await p.evaluate(() => localStorage.getItem('pgl-window-color'))).toBe('#b7c6b2')
  // what theme-color was, in order, from the document's start; and whether the app had drawn anything by the first change
  await p.addInitScript(() => {
    window.__tc = []
    const watch = () => {
      const m = document.querySelector('meta[name="theme-color"]')
      if (!m) return false
      window.__tc.push({ c: m.content, app: !!document.querySelector('#app > *') })
      new MutationObserver(() => window.__tc.push({ c: m.content, app: !!document.querySelector('#app > *') })).observe(m, { attributes: true, attributeFilter: ['content'] })
      return true
    }
    if (!watch()) { const mo = new MutationObserver(() => { if (watch()) mo.disconnect() }); mo.observe(document, { childList: true, subtree: true }) }
  })
  await p.reload()
  await expect(p.locator('header.top')).toBeVisible()
  const seen = await p.evaluate(() => window.__tc)
  expect(seen[0]).toEqual({ c: '#0a0f24', app: false }) // index.html's own, before any script
  expect(seen[1]).toEqual({ c: '#b7c6b2', app: false }) // the remembered colour, before the first render
})

test('F-AW-09 매니페스트: 제목 줄을 숨길 수 있게(display_override window-controls-overlay), 못 하는 브라우저는 standalone', async ({ request, baseURL }) => {
  const r = await request.get(`${baseURL.replace(/\/$/, '')}/manifest.webmanifest`)
  expect(r.ok()).toBe(true)
  const m = JSON.parse(await r.text())
  expect(m.display_override).toEqual(['window-controls-overlay'])
  expect(m.display).toBe('standalone')
})

test('F-AW-10 로그인 화면 · 설정: 그림은 신호등 아래에서 시작하고, 언어 바꾸기와 설정의 ✕ 는 ⋮ 왼쪽에', async ({ pageAs }) => {
  const p = await open(pageAs, { path: '/login', signedOut: true, theme: 'light' })
  await expect(p.locator('.login')).toBeVisible()
  await expect.poll(async () => (await measure(p)).cls.join(' ')).toBe('pgl-wco pgl-wco-l pgl-wco-r')
  const login = await p.evaluate(() => {
    const l = document.querySelector('.login')
    const lang = document.querySelector('.login .lang')?.getBoundingClientRect()
    return { pad: getComputedStyle(l).paddingTop, langRight: lang ? Math.round(lang.right) : null }
  })
  expect(login.pad).toBe('52px')
  expect(login.langRight).toBeLessThanOrEqual(1280 - 117)
  await waitSkyColour(p)
  await drawButtons(p)
  await shot(p, 'aw10-login-1280-light')
  const s = await open(pageAs, { path: '/settings', theme: 'dark' })
  await expect(s.locator('.settings > .x')).toBeVisible()
  await expect.poll(async () => (await measure(s)).cls.join(' ')).toBe('pgl-wco pgl-wco-l pgl-wco-r')
  await s.waitForTimeout(500)
  const x = await s.locator('.settings > .x').boundingBox()
  expect(x.x + x.width).toBeLessThanOrEqual(1280 - 117)
  await s.locator('.settings > .x').click()
  await s.waitForURL(/\/chat/)
})

// 오늘의 배경 사진(2026-11-24 사용자 요청: 「그 계절과 그 날짜에 해당하는 풍경 사진 … 그날에 추천이 좀 되면서 홈 패널 쪽에 있던 날짜 달력
// 그쪽에서 … 자기의 무드에 따라서 선택」) — Home 의 날짜 · 날씨 패널에 그날의 사진 후보(하늘이 첫 칸), 고르면 배경이 바뀌고 출처가 붙음,
// 새로 고쳐도 · 다른 기기에서도 그대로, 「오늘만」은 다음 날 하늘(가짜 시계), 하늘로 돌아가기, 회사 관리자 스위치, 휴대폰 390px,
// 낮 · 밤 테마의 읽기 쉬움, 사진을 못 불러오면 하늘, 무드, 데스크톱 앱의 끌기 띠, 고른 테마에 맞춘 하늘(F-BG-11),
// 단색(2026-12-03 — 기본 색 · 「다른 색」 · 새로 고침 · 사진과 하늘로 바꾸기 F-BG-12, 색 위의 글 F-BG-13, 휴대폰 F-BG-14).
// 사진 사이트는 이 시험이 띄우는 가짜 Wikimedia Commons(127.0.0.1:59971, RT_BG_SITE_PORT)이고, 서버는 그 주소로 묻게
// PRO_BG_COMMONS_API=http://127.0.0.1:59971/w/api.php 로 띄운다(시험에서만 — 게이트웨이 뒤에서는 무시된다). 공용 인터넷에는 나가지 않는다.
// 서버의 주제 · 라이선스 · 캐시 · 스위치 · 저장은 server/test/background.test.js · background.integration.test.js.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test, expect } from '../../lib/fixtures.js'
import { API_URL } from '../../lib/env.js'
// the day's solar term the panel should name (the server's own calendar code)
import { solarTerm } from '../../../server/lib/background/calendar.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SHOTS = path.resolve(here, '../../../openspec/specs/daily-background/e2e/results')
const PORT = Number(process.env.RT_BG_SITE_PORT || 59971)
const SITE = `http://127.0.0.1:${PORT}`
const PHONE = { width: 390, height: 844 }
// Playwright's own Chromium (never a person's Chrome)
test.use({ channel: 'chromium' })
// one worker: the fake site's port is this file's, and F-BG-05 turns the company switch off for a moment
test.describe.configure({ mode: 'serial' })

// ---------- the fake Commons: ten made-up photos (SVG landscapes), any search answers them in a shifted order ----------
const PHOTOS = [
  { name: 'Frosted_meadow_at_dawn', title: 'Frosted meadow at dawn', sky: ['#cfe0f2', '#f4f7fb'], hills: ['#e9eef4', '#c9d4e0'], sun: '#ffffff', license: 'CC BY-SA 4.0', author: 'Haneul Park' },
  { name: 'Snowy_ridge_in_November', title: 'Snowy ridge in November', sky: ['#7e9cc0', '#dbe6f2'], hills: ['#f5f8fb', '#9fb0c4'], sun: '#fff7e0', license: 'CC BY 4.0', author: 'Minseo Yoon' },
  { name: 'Night_sky_over_the_pass', title: 'Night sky over the pass', sky: ['#060a1c', '#1d2a55'], hills: ['#0b1024', '#151c38'], sun: '#dfe6ff', stars: true, license: 'CC0', author: 'Jiho Kang' },
  { name: 'Sunset_on_a_frozen_lake', title: 'Sunset on a frozen lake', sky: ['#3a2a6a', '#f39a5b'], hills: ['#2a2140', '#4a3560'], sun: '#ffd27a', license: 'CC BY-SA 4.0', author: 'Seoyeon Lim' },
  { name: 'Misty_pine_forest', title: 'Misty pine forest', sky: ['#9aa7a6', '#d9dfdc'], hills: ['#5f7268', '#3d4f45'], sun: '#eef2ef', license: 'Public domain', author: 'Dohyun Cha' },
  { name: 'Autumn_valley_road', title: 'Autumn valley road', sky: ['#87a9d6', '#e8d9c0'], hills: ['#c56a2d', '#8a3f1c'], sun: '#fff3cf', license: 'CC BY-SA 3.0', author: 'Yuna Seo' },
  { name: 'Blue_coast_cliffs', title: 'Blue coast cliffs', sky: ['#2d7fc1', '#a9d8f2'], hills: ['#1c5e7d', '#0f3d55'], sun: '#ffffff', license: 'CC BY 4.0', author: 'Taeyang Moon' },
  { name: 'Garden_in_bloom', title: 'Garden in bloom', sky: ['#9cc7ea', '#f1e4f0'], hills: ['#d77fa1', '#5d8f4e'], sun: '#fffbe6', license: 'FAL', author: 'Bora Han' },
  { name: 'Harbour_lights', title: 'Harbour lights', sky: ['#0d1430', '#3b2f5e'], hills: ['#141a33', '#2b2244'], sun: '#ffcf6b', stars: true, license: 'CC BY-SA 4.0', author: 'Eunji Song' },
  { name: 'Wheat_field_after_rain', title: 'Wheat field after rain', sky: ['#6f8fb0', '#cfd8de'], hills: ['#c9a85a', '#8f7a3e'], sun: '#f7f1dc', license: 'KOGL Type 1', author: 'Siwoo Baek' },
]
const PANORAMA = { name: 'Old_town_panorama', title: 'Old town panorama', sky: ['#5d86c2', '#f2d9b8'], hills: ['#b07a55', '#6b4a33'], sun: '#fff2d8', license: 'CC BY-SA 4.0', author: 'Nari Jung', w: 9600, h: 3000 }
const ALL = [...PHOTOS, PANORAMA]
const LICENSE_URL = { 'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0', 'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0', CC0: 'https://creativecommons.org/publicdomain/zero/1.0/' }
const svg = (p, w, h) => {
  const stars = p.stars ? Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 97) % w}" cy="${(i * 53) % (h * 0.55)}" r="${1 + (i % 3) * 0.6}" fill="#fff" fill-opacity="${0.4 + (i % 5) / 10}"/>`).join('') : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset="1" stop-color="${p.sky[1]}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#s)"/>${stars}<circle cx="${w * 0.72}" cy="${h * 0.3}" r="${h * 0.07}" fill="${p.sun}" fill-opacity=".85"/>
<path d="M0 ${h * 0.62} L${w * 0.18} ${h * 0.46} L${w * 0.34} ${h * 0.58} L${w * 0.52} ${h * 0.4} L${w * 0.7} ${h * 0.56} L${w * 0.86} ${h * 0.44} L${w} ${h * 0.55} L${w} ${h} L0 ${h}Z" fill="${p.hills[1]}"/>
<path d="M0 ${h * 0.78} Q${w * 0.25} ${h * 0.66} ${w * 0.5} ${h * 0.76} T${w} ${h * 0.72} L${w} ${h} L0 ${h}Z" fill="${p.hills[0]}"/></svg>`
}
const page = (p, i) => {
  const w = p.w || 6000, h = p.h || 4000
  return {
    pageid: 910000 + ALL.indexOf(p), ns: 6, title: `File:${p.name}.jpg`, index: i + 1,
    imageinfo: [{
      width: w, height: h, size: 3_000_000, mime: 'image/jpeg', user: p.author.replace(/ /g, ''),
      url: `${SITE}/orig/${p.name}.jpg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${p.name}.jpg`,
      thumburl: `${SITE}/thumb/a/ab/${p.name}.jpg/1920px-${p.name}.jpg?utm_source=commons.wikimedia.org`,
      extmetadata: {
        ObjectName: { value: p.title }, LicenseShortName: { value: p.license }, ...(LICENSE_URL[p.license] ? { LicenseUrl: { value: LICENSE_URL[p.license] } } : {}),
        Artist: { value: `<a href="//commons.wikimedia.org/wiki/User:${p.author.replace(/ /g, '_')}" title="User:${p.author.replace(/ /g, '_')}">${p.author}</a>` },
      },
    }],
  }
}
const seed = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
const api = []
const images = []
const broken = new Set()
let site
test.beforeAll(async () => {
  site = http.createServer((req, res) => {
    const u = new URL(req.url, SITE)
    if (u.pathname === '/w/api.php') {
      api.push(u.search)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      if (u.searchParams.get('generator') === 'images') return res.end(JSON.stringify({ query: { pages: [page(PANORAMA, 0)] } }))
      const k = seed(`${u.searchParams.get('gsrsearch')}${u.searchParams.get('gsroffset') || ''}`) % PHOTOS.length
      return res.end(JSON.stringify({ query: { pages: PHOTOS.map((p, i) => page(p, (i + k) % PHOTOS.length)) } }))
    }
    const m = /^\/(?:thumb\/a\/ab\/[^/]+\/(\d+)px-|orig\/)([\w]+)\.jpg$/.exec(u.pathname)
    const p = m && ALL.find((x) => x.name === m[2])
    if (p && !broken.has(p.name)) {
      images.push(u.pathname)
      const w = Number(m[1] || p.w || 6000)
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' })
      return res.end(svg(p, w, Math.round(w * ((p.h || 4000) / (p.w || 6000)))))
    }
    res.writeHead(404); res.end()
  })
  await new Promise((ok, no) => site.once('error', no).listen(PORT, '127.0.0.1', ok))
  fs.mkdirSync(SHOTS, { recursive: true })
})
test.afterAll(async () => { site?.closeAllConnections?.(); await new Promise((ok) => site?.close(ok) ?? ok()) })

// ---------- helpers ----------
const calm = (pg) => pg.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 3000)),
]))
const shot = async (pg, name) => {
  await calm(pg)
  await pg.waitForTimeout(400)
  await pg.screenshot({ path: path.join(SHOTS, name) })
}
const theme = (pg, t) => pg.context().addInitScript((v) => { try { localStorage.setItem('pgpt-pro-theme', v) } catch { /* opaque */ } }, t)
const tiles = (pg) => pg.locator('[data-test="bg-tile"]')
const photoTiles = (pg) => pg.locator('[data-test="bg-tile"]:not([data-id="sky"])')
const shown = (pg) => pg.locator('[data-test="photo-backdrop"]')
// the backdrop shows this photo (its layer has loaded and faded in)
const showing = (pg, id) => expect(shown(pg)).toHaveAttribute('data-photo', id, { timeout: 15_000 })
const clean = (db, id) => db.q('update pro_profile set background=null where user_id=$1', [id]).catch(() => {})
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
async function home(pg) {
  await pg.goto('/chat')
  await expect(pg.locator('[data-test="bg-picker"]')).toBeVisible({ timeout: 20_000 })
  await expect(photoTiles(pg).first()).toBeVisible({ timeout: 20_000 })
}

test.describe('오늘의 배경 사진 — Home 의 날짜 · 날씨 패널에서 그날의 사진을 골라 배경으로', () => {
  test('F-BG-01 날짜 · 절기와 그날의 후보: 하늘이 첫 칸, 사진 6~10장에 주제 이름(절기 · 시간대 · 오늘의 사진 …), 출처는 그 사이트의 CDN', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-home')
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await theme(pg, 'dark')
    await home(pg)
    // the date row: today's date and its solar term
    const term = solarTerm(localDate(new Date()))
    await expect(pg.locator('[data-test="wx-term"]')).toHaveText(term.ko)
    await expect(pg.locator('[data-test="wx-date"]')).toContainText(`${new Date().getMonth() + 1}월 ${new Date().getDate()}일`)
    // the strip: the sky first (chosen — the default), then 6 to 10 photos, each with its theme
    await expect(tiles(pg).first()).toHaveAttribute('data-id', 'sky')
    await expect(tiles(pg).first()).toHaveAttribute('aria-pressed', 'true')
    const n = await photoTiles(pg).count()
    expect(n).toBeGreaterThanOrEqual(6)
    expect(n).toBeLessThanOrEqual(10)
    const labels = await photoTiles(pg).locator('.lbl').allTextContents()
    expect(labels.every((l) => l.trim().length > 0)).toBe(true)
    expect(labels.filter((l) => l.startsWith(`${term.ko} · `)).length).toBeGreaterThanOrEqual(1)
    expect(labels).toContain('오늘의 사진')
    expect(labels).toContain('멋진 풍경 한 장')
    // the thumbnails come from the photo site (here: the fake one) at its 330px width, with no referrer
    const srcs = await photoTiles(pg).locator('img').evaluateAll((els) => els.map((e) => [e.getAttribute('src'), e.referrerPolicy]))
    expect(srcs.every(([s, r]) => s.startsWith(`${SITE}/thumb/`) && s.includes('/330px-') && r === 'no-referrer')).toBe(true)
    // nothing chosen yet: the sky, no credit
    await expect(shown(pg)).toHaveAttribute('data-photo', '')
    await expect(pg.locator('[data-test="bg-credit"]')).toHaveCount(0)
    await shot(pg, 'f-bg-01-strip-dark.png')
    expect(pg.errors).toEqual([])
  })

  test('F-BG-02 고르면 바로 배경이 바뀌고 출처(제목 · 작가 · 라이선스 · 출처)가 붙는다 · 새로 고쳐도 · 다른 기기(휴대폰)에서도 그대로', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-pick')
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await theme(pg, 'dark')
    await home(pg)
    const tile = photoTiles(pg).nth(1)
    const id = await tile.getAttribute('data-id')
    const label = (await tile.locator('.lbl').textContent()).trim()
    await tile.click()
    await expect(tile).toHaveAttribute('aria-pressed', 'true')
    await showing(pg, id)
    // the credit under the strip and in the corner
    const credit = pg.locator('[data-test="bg-credit"]')
    await expect(credit).toBeVisible()
    const p = ALL.find((x) => id === `commons:${910000 + ALL.indexOf(x)}`)
    await expect(credit).toContainText(p.title)
    await expect(credit).toContainText(p.author)
    await expect(credit).toContainText(p.license)
    await expect(credit).toContainText('Wikimedia Commons')
    await expect(pg.locator('[data-test="bg-credit-title"]')).toHaveAttribute('href', `https://commons.wikimedia.org/wiki/File:${p.name}.jpg`)
    await expect(pg.locator('[data-test="bg-corner-credit"]')).toContainText(`${p.title} · ${p.author} · ${p.license} · Wikimedia Commons`)
    // the picture is the photo site's own, a background width (srcset), never through this app
    const img = pg.locator(`[data-test="photo-backdrop"] img[data-id="${id}"]`)
    expect(await img.getAttribute('srcset')).toMatch(new RegExp(`^${SITE.replace(/[.:/]/g, '\\$&')}/thumb/a/ab/${p.name}\\.jpg/960px-${p.name}\\.jpg 960w, .+ 1280w, .+ 1920w$`))
    expect(await img.getAttribute('referrerpolicy')).toBe('no-referrer')
    // saved on the server for this person: today only by default
    const [row] = await db.q('select background from pro_profile where user_id=$1', [pg.user.id])
    expect(row.background).toMatchObject({ keep: 'today', day: localDate(new Date()), photo: { id, label, provider: 'commons', license: p.license, author: p.author } })
    await shot(pg, 'f-bg-02a-picked-dark.png')
    // reload: the same photo
    await pg.reload()
    await showing(pg, id)
    await expect(pg.locator(`[data-test="bg-tile"][data-id="${id}"]`)).toHaveAttribute('aria-pressed', 'true')
    // another device of the same person (a phone): the same photo
    const phone = await pageAs('bg-pick', { viewport: PHONE, touch: true })
    await phone.goto('/chat')
    await showing(phone, id)
    expect(pg.errors).toEqual([])
  })

  test('F-BG-03 「오늘만」은 다음 날 하늘로(가짜 시계) · 「계속 두기」는 다음 날에도 남는다', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-today')
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await home(pg)
    const tile = photoTiles(pg).nth(2)
    const id = await tile.getAttribute('data-id')
    await tile.click()
    await showing(pg, id)
    await expect(pg.locator('[data-test="bg-keep-today"]')).toHaveAttribute('aria-pressed', 'true')
    // tomorrow, 9 in the morning: today's choice has gone — the sky, and the sky tile chosen
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(9, 0, 0, 0)
    const next = await pageAs('bg-today')
    await next.clock.install({ time: tomorrow })
    await next.goto('/chat')
    await expect(next.locator('[data-test="bg-picker"]')).toBeVisible({ timeout: 20_000 })
    await expect(photoTiles(next).first()).toBeVisible({ timeout: 20_000 })
    await expect(shown(next)).toHaveAttribute('data-photo', '')
    await expect(next.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(next.locator('[data-test="wx-term"]')).toHaveText(solarTerm(localDate(tomorrow)).ko)
    // 「계속 두기」 today: still there tomorrow
    await pg.locator('[data-test="bg-keep-always"]').click()
    await expect(pg.locator('[data-test="bg-keep-always"]')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await db.q('select background from pro_profile where user_id=$1', [pg.user.id]))[0].background.keep).toBe('always')
    await shot(pg, 'f-bg-03a-keep.png')
    const later = await pageAs('bg-today')
    await later.clock.install({ time: tomorrow })
    await later.goto('/chat')
    await showing(later, id)
    await shot(later, 'f-bg-03b-tomorrow-keep.png')
    expect(pg.errors).toEqual([])
  })

  test('F-BG-04 하늘로 돌아가기: 하늘 칸을 누르면 사진이 사라지고(출처도), 저장된 선택도 없다 · 무드 칩은 그 무드의 사진을 앞에', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-sky')
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await theme(pg, 'light')
    await home(pg)
    const id = await photoTiles(pg).first().getAttribute('data-id')
    await photoTiles(pg).first().click()
    await showing(pg, id)
    await pg.locator('[data-test="bg-tile"][data-id="sky"]').click()
    await expect(shown(pg)).toHaveAttribute('data-photo', '', { timeout: 10_000 })
    await expect(pg.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(pg.locator('[data-test="bg-credit"]')).toHaveCount(0)
    await expect(pg.locator('[data-test="bg-corner-credit"]')).toHaveCount(0)
    await expect.poll(async () => (await db.q('select background from pro_profile where user_id=$1', [pg.user.id]))[0].background).toBeNull()
    await pg.reload()
    await expect(photoTiles(pg).first()).toBeVisible({ timeout: 20_000 })
    await expect(shown(pg)).toHaveAttribute('data-photo', '')
    // a mood: its own themes come first
    await pg.locator('[data-test="bg-mood-warm"]').click()
    await expect(pg.locator('[data-test="bg-mood-warm"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(photoTiles(pg).nth(0).locator('.lbl')).toHaveText('노을빛')
    await expect(photoTiles(pg).nth(1).locator('.lbl')).toHaveText('햇살 드는 숲')
    await shot(pg, 'f-bg-04-mood-light.png')
    await pg.locator('[data-test="bg-mood-warm"]').click()
    await expect(pg.locator('[data-test="bg-mood-warm"]')).toHaveAttribute('aria-pressed', 'false')
    expect(pg.errors).toEqual([])
  })

  test('F-BG-05 회사 관리자 스위치(설정 › 시스템 설정): 끄면 사진 · 무드가 사라지고 사진을 고른 사람은 하늘(하늘 · 단색은 남음), 관리자가 아니면 403, 다시 켜면 돌아온다', async ({ pageAs, as, db, cleanup }) => {
    const u = await as('bg-member')
    expect((await u.put('/admin/background', { enabled: false })).status).toBe(403)
    expect((await u.get('/admin/background')).status).toBe(403)
    const pg = await pageAs('bg-admin')
    const admin = pg.user
    await db.q('update users set is_admin=true where id=$1 and tenant_id=$2', [admin.id, db.tenant])
    await clean(db, admin.id)
    cleanup(async () => {
      await admin.put('/admin/background', { enabled: true }).catch(() => {})
      await db.q('delete from pro_background_settings where tenant_id=$1', [db.tenant])
      await db.q('update users set is_admin=false where id=$1 and tenant_id=$2', [admin.id, db.tenant])
      await clean(db, admin.id)
    })
    // a saved photo, then the company turns the photos off
    await home(pg)
    const id = await photoTiles(pg).nth(1).getAttribute('data-id')
    await photoTiles(pg).nth(1).click()
    await showing(pg, id)
    await pg.goto('/settings/system')
    const sw = pg.locator('[data-test="bg-photo-switch"]')
    await expect(sw).toHaveAttribute('aria-checked', 'true')
    // the keys are write-only: only whether one is saved
    const info = await admin.get('/admin/background')
    expect(info.body).toEqual({ enabled: true, keys: { unsplash: { saved: false }, pexels: { saved: false } } })
    await sw.click()
    await expect(sw).toHaveAttribute('aria-checked', 'false')
    await pg.locator('[data-test="bg-admin"]').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await shot(pg, 'f-bg-05a-switch-off.png')
    expect((await u.get('/me')).body.features.background).toBe(false)
    const off = await u.get(`/background/today?date=${localDate(new Date())}&hour=9`)
    expect(off.body.enabled).toBe(false)
    expect(off.body.candidates).toEqual([])
    // Home: no photos and no moods, the sky (the saved choice is kept for when it comes back) — the sky tile and the solid colours
    // stay (2026-12-03: a colour fetches nothing from the internet)
    await pg.goto('/chat')
    await expect(pg.locator('[data-test="weather-panel"]')).toBeVisible({ timeout: 20_000 })
    await expect(pg.locator('[data-test="wx-term"]')).toBeVisible()
    await expect(pg.locator('[data-test="bg-colors"]')).toBeVisible({ timeout: 20_000 })
    await expect(photoTiles(pg)).toHaveCount(0)
    await expect(pg.locator('[data-test^="bg-mood-"]')).toHaveCount(0)
    await expect(pg.locator('[data-test="bg-empty"]')).toHaveCount(0)
    await expect(pg.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(shown(pg)).toHaveAttribute('data-photo', '')
    await shot(pg, 'f-bg-05b-home-off.png')
    // another person's screen too — and a colour can still be chosen there
    const other = await pageAs('bg-member')
    cleanup(() => clean(db, other.user.id))
    await other.goto('/chat')
    await expect(other.locator('[data-test="weather-panel"]')).toBeVisible({ timeout: 20_000 })
    await expect(other.locator('[data-test="bg-colors"]')).toBeVisible({ timeout: 20_000 })
    await expect(photoTiles(other)).toHaveCount(0)
    await other.locator('[data-test="bg-color"][data-color="#2f3e36"]').click()
    await expect(shown(other)).toHaveAttribute('data-color', '#2f3e36', { timeout: 10_000 })
    await expect.poll(async () => (await db.q('select background from pro_profile where user_id=$1', [other.user.id]))[0]?.background?.color).toBe('#2f3e36')
    // back on
    await pg.goto('/settings/system')
    await pg.locator('[data-test="bg-photo-switch"]').click()
    await expect(pg.locator('[data-test="bg-photo-switch"]')).toHaveAttribute('aria-checked', 'true')
    await pg.goto('/chat')
    await expect(pg.locator('[data-test="bg-picker"]')).toBeVisible({ timeout: 20_000 })
    await showing(pg, id)
    expect(pg.errors).toEqual([])
  })

  test('F-BG-06 휴대폰 390px: 띠는 패널 안에서 옆으로 넘기고 화면은 밀리지 않는다, 출처는 패널에(구석 출처 없음), 데이터 절약이면 가장 작은 그림만', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-phone', { viewport: PHONE, touch: true })
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await theme(pg, 'dark')
    // a phone saving data (Save-Data)
    await pg.context().addInitScript(() => { try { Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' }, configurable: true }) } catch { /* fine */ } })
    await home(pg)
    const strip = pg.locator('[data-test="bg-strip"]')
    const m = await strip.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, overflowX: getComputedStyle(el).overflowX }))
    expect(m.sw).toBeGreaterThan(m.cw)
    expect(m.overflowX).toBe('auto')
    await strip.evaluate((el) => el.scrollBy({ left: 400 }))
    await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100)
    // the page itself does not move sideways, and the panel stays within the screen
    const page = await pg.evaluate(() => ({ doc: document.scrollingElement.scrollWidth, w: innerWidth, dock: (() => { const d = document.querySelector('aside.dock'); return d ? d.scrollWidth - d.clientWidth : 0 })(), panel: document.querySelector('[data-test="weather-panel"]').getBoundingClientRect().right }))
    expect(page.doc).toBeLessThanOrEqual(page.w)
    expect(page.dock).toBeLessThanOrEqual(0)
    expect(page.panel).toBeLessThanOrEqual(390)
    const tile = photoTiles(pg).nth(3)
    await tile.scrollIntoViewIfNeeded()
    const id = await tile.getAttribute('data-id')
    await tile.tap()
    await showing(pg, id)
    await expect(pg.locator('[data-test="bg-credit"]')).toBeVisible()
    await expect(pg.locator('[data-test="bg-corner-credit"]')).toHaveCount(0)
    // data saving: one (the smallest) width in the srcset
    expect(await pg.locator(`[data-test="photo-backdrop"] img[data-id="${id}"]`).getAttribute('srcset')).toMatch(/^\S+ 960w$/)
    await shot(pg, 'f-bg-06-phone.png')
    expect(pg.errors).toEqual([])
  })

  test('F-BG-07 읽기 쉬움: 밝은 사진 · 어두운 사진, 낮 · 밤 테마 모두 가림막(scrim)이 깔리고 패널과 글이 읽힌다', async ({ pageAs, db, cleanup }) => {
    const ensure = async (pg, name) => {
      const id = `commons:${910000 + ALL.findIndex((x) => x.name === name)}`
      // the photo the test wants, saved directly as this person's choice (the strip's order is the server's)
      const p = ALL.find((x) => x.name === name)
      const photo = { id, provider: 'commons', title: p.title, author: p.author, license: p.license, sourceName: 'Wikimedia Commons', sourceUrl: `https://commons.wikimedia.org/wiki/File:${p.name}.jpg`,
        thumb: `${SITE}/thumb/a/ab/${p.name}.jpg/330px-${p.name}.jpg`, src: { 960: `${SITE}/thumb/a/ab/${p.name}.jpg/960px-${p.name}.jpg`, 1280: `${SITE}/thumb/a/ab/${p.name}.jpg/1280px-${p.name}.jpg`, 1920: `${SITE}/thumb/a/ab/${p.name}.jpg/1920px-${p.name}.jpg` }, width: 6000, height: 4000 }
      const r = await pg.user.put('/background', { photo, keep: 'today', date: localDate(new Date()) })
      expect(r.status, r.text).toBe(200)
      return id
    }
    const scrim = (pg) => pg.locator('[data-test="photo-backdrop"] .scrim').evaluate((el) => ({ o: getComputedStyle(el).opacity, bg: getComputedStyle(el).backgroundImage }))
    for (const [t, name, file] of [['light', 'Frosted_meadow_at_dawn', 'f-bg-07a-light-bright.png'], ['dark', 'Frosted_meadow_at_dawn', 'f-bg-07b-dark-bright.png'], ['dark', 'Night_sky_over_the_pass', 'f-bg-07c-dark-night.png'], ['light', 'Autumn_valley_road', 'f-bg-07d-light-autumn.png']]) {
      const pg = await pageAs('bg-look')
      cleanup(() => clean(db, pg.user.id))
      await theme(pg, t)
      const id = await ensure(pg, name)
      await home(pg)
      await showing(pg, id)
      // (the scrim fades in with the photo)
      await expect.poll(async () => (await scrim(pg)).o, { timeout: 5000 }).toBe('1')
      const s = await scrim(pg)
      expect(s.bg).toContain(t === 'light' ? 'rgba(248, 249, 252' : 'rgba(6, 8, 18')
      await shot(pg, file)
      expect(pg.errors).toEqual([])
    }
  })

  test('F-BG-08 사진을 불러오지 못하면 하늘이 그대로(패널에 한 줄), 다시 되면 사진 · 움직임 줄이기에서는 바로 바뀐다', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-broken')
    await clean(db, pg.user.id)
    cleanup(() => { broken.clear(); return clean(db, pg.user.id) })
    await home(pg)
    const tile = photoTiles(pg).nth(4)
    const id = await tile.getAttribute('data-id')
    await tile.click()
    await showing(pg, id)
    const p = ALL.find((x) => id === `commons:${910000 + ALL.indexOf(x)}`)
    // the site stops serving it: a fresh page (no cache) shows the sky and says why
    broken.add(p.name)
    const next = await pageAs('bg-broken')
    await next.emulateMedia({ reducedMotion: 'reduce' })
    await next.goto('/chat')
    await expect(next.locator('[data-test="bg-failed"]')).toBeVisible({ timeout: 20_000 })
    await expect(shown(next)).toHaveAttribute('data-photo', '')
    await expect(next.locator('canvas.sky')).toBeVisible()
    await shot(next, 'f-bg-08-failed-sky.png')
    // it comes back, and tapping it again shows it — at once (reduced motion: no fade)
    broken.clear()
    await next.locator(`[data-test="bg-tile"][data-id="${id}"]`).click()
    await showing(next, id)
    expect(await next.locator(`[data-test="photo-backdrop"] img[data-id="${id}"]`).evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s/)
    await expect(next.locator('[data-test="bg-failed"]')).toHaveCount(0)
    expect(next.errors).toEqual([])
  })

  test('F-BG-09 데스크톱 앱: 사진은 창의 끌기 띠를 가리지 않는다(누름이 지나가고 app-region 이 없음), 구석 출처 링크는 눌린다', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-desktop')
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    // the desktop app's preload marks the page (desktop/src/preload.js); src/styles/desktop.css makes the top strip the drag region
    // (<html> may not exist yet when the script runs: marked the moment it is inserted, as install-nudge.spec.js does)
    await pg.addInitScript(() => {
      const mark = () => { const el = document.documentElement; if (!el) return false; el.classList.add('pgl-desktop', 'pgl-os-darwin'); return true }
      if (!mark()) new MutationObserver((_, o) => { if (mark()) o.disconnect() }).observe(document, { childList: true })
    })
    await home(pg)
    const id = await photoTiles(pg).first().getAttribute('data-id')
    await photoTiles(pg).first().click()
    await showing(pg, id)
    const r = await pg.evaluate(() => {
      const b = document.querySelector('[data-test="photo-backdrop"]')
      const cs = getComputedStyle(b)
      const strip = getComputedStyle(document.body, '::before')
      // what is under the pointer in the empty part of the top strip (between the tabs and the buttons)
      const hit = document.elementFromPoint(innerWidth * 0.72, 20)
      const credit = document.querySelector('[data-test="bg-corner-credit"] a')
      const region = (st) => st.getPropertyValue('app-region') || st.getPropertyValue('-webkit-app-region') || 'none'
      return { pe: cs.pointerEvents, region: region(cs), stripRegion: region(strip), stripH: strip.height,
        hitIsPhoto: !!hit?.closest('[data-test="photo-backdrop"]'), creditRegion: credit ? region(getComputedStyle(credit)) : null }
    })
    expect(r.pe).toBe('none')
    expect(r.region).not.toBe('drag')
    expect(r.stripRegion).toBe('drag')
    expect(r.hitIsPhoto).toBe(false)
    expect(r.creditRegion).toBe('no-drag')
    expect(pg.errors).toEqual([])
  })
  // 11-27, found recording the feature videos at 2 a.m.: with a light theme chosen at night the page's titles (「계정」, a folder's name)
  // were dark ink on the night sky. A theme the person chose now brings its own sky; 「자동」 stays the real one.
  test('F-BG-11 고른 테마와 시각이 어긋나면 하늘도 그 테마에 맞춘다: 밤의 낮 테마는 낮 하늘, 낮의 밤 테마는 밤하늘 · 자동은 실제 하늘', async ({ pageAs, db, cleanup }) => {
    // the hour in Seoul's time, at a place pinned to Seoul — the sun is the same on any machine's clock, without asking ipapi.co
    const kstDay = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
    const at = (h) => new Date(`${kstDay}T${String(h).padStart(2, '0')}:00:00+09:00`)
    const SEOUL = JSON.stringify({ lat: 37.5665, lon: 126.978, place: 'Seoul, KR', approx: true })
    // the brightness (0..1) of a piece of the screen: decoded in a blank page of the same browser (no app CSP there)
    const brightness = async (pg, clip) => {
      const png = await pg.screenshot({ clip })
      const probe = await pg.context().newPage()
      try {
        return await probe.evaluate(async (b64) => {
          const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          const x = c.getContext('2d'); x.drawImage(img, 0, 0)
          const d = x.getImageData(0, 0, c.width, c.height).data
          let sum = 0
          for (let k = 0; k < d.length; k += 4) sum += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]
          return sum / (d.length / 4) / 255
        }, png.toString('base64'))
      } finally { await probe.close() }
    }
    for (const [t, hour, sky, html, file] of [
      ['light', 2, 'day', 'light', 'f-bg-11a-light-at-2am.png'],
      ['dark', 13, 'night', 'dark', 'f-bg-11b-dark-at-1pm.png'],
      ['auto', 2, 'night', 'dark', null],
      ['auto', 13, 'day', 'light', null],
    ]) {
      const pg = await pageAs('bg-theme-sky')
      await clean(db, pg.user.id)
      cleanup(() => clean(db, pg.user.id))
      await theme(pg, t)
      await pg.context().addInitScript((v) => { try { localStorage.setItem('pgpt-pro-place', v) } catch { /* opaque */ } }, SEOUL)
      await pg.clock.install({ time: at(hour) })
      await pg.goto('/settings/accounts')
      const title = pg.getByRole('heading', { level: 1, name: '계정' })
      await expect(title).toBeVisible({ timeout: 20_000 })
      await expect(pg.locator('[data-test="sky"]'), `${t} at ${hour}:00`).toHaveAttribute('data-sky', sky, { timeout: 20_000 })
      await expect(pg.locator('html')).toHaveAttribute('data-theme', html)
      // what the eye gets: the title's ink against the sky drawn just above it (the sky eases in, so give it a moment)
      await calm(pg)
      await pg.waitForTimeout(1500)
      const ink = await title.evaluate((el) => { const [r, g, b] = getComputedStyle(el).color.match(/\d+(\.\d+)?/g).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 })
      const box = await title.boundingBox()
      const back = await brightness(pg, { x: Math.round(box.x), y: Math.max(0, Math.round(box.y) - 30), width: Math.max(20, Math.round(box.width)), height: 22 })
      expect(Math.abs(back - ink), `${t} at ${hour}:00 — sky ${back.toFixed(2)} vs title ink ${ink.toFixed(2)}`).toBeGreaterThan(0.35)
      if (file) await shot(pg, file)
      expect(pg.errors).toEqual([])
    }
  })

  // ---------- 단색 (2026-12-03 사용자 요청: 「배경화면 설정하는 기능에서 … 그냥 단색으로 여러 컬러픽커를 통해서 단색으로 설정할 수 있는 방법도 추가해줘」) ----------
  // the colour in the database, the colour the backdrop draws (its solid layer, as the theme draws it), and the page's theme
  const savedBg = async (db, id) => (await db.q('select background from pro_profile where user_id=$1', [id]))[0]?.background ?? null
  const solidRgb = (pg) => pg.locator('[data-test="bg-solid"]').last().evaluate((el) => getComputedStyle(el).backgroundColor)
  const rgbText = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
  const showingColor = (pg, hex) => expect(shown(pg)).toHaveAttribute('data-color', hex, { timeout: 10_000 })

  test('F-BG-12 단색: 기본 색을 누르면 바로 그 색 · 「다른 색」(색 고르는 창)으로 아무 색 · 새로 고쳐도 · 다른 기기에서도 그대로 · 사진을 고르면 색은 사라지고 · 하늘 칸으로 돌아간다', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-color')
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await home(pg)
    // the row under the strip: 「단색」, seven calm presets and 「다른 색」
    await expect(pg.locator('[data-test="bg-colors"]')).toBeVisible()
    await expect(pg.locator('[data-test="bg-colors"] .sk')).toHaveText('단색')
    await expect(pg.locator('[data-test="bg-color"]')).toHaveCount(7)
    await expect(pg.locator('[data-test="bg-color-other"]')).toContainText('다른 색')
    await expect(pg.locator('[data-test="bg-color-custom"]')).toHaveAttribute('type', 'color')
    // a preset (밤바다): at once — the backdrop is that colour, the sky tile is no longer chosen, no credit and no 「오늘만」
    const navy = pg.locator('[data-test="bg-color"][data-color="#1c2438"]')
    await expect(navy).toHaveAttribute('aria-label', '밤바다')
    await navy.click()
    await expect(navy).toHaveAttribute('aria-pressed', 'true')
    await showingColor(pg, '#1c2438')
    await expect.poll(() => solidRgb(pg)).toBe(rgbText('#1c2438'))
    await expect(pg.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'false')
    await expect(pg.locator('[data-test="bg-credit"]')).toHaveCount(0)
    await expect(pg.locator('[data-test="bg-keep-today"]')).toHaveCount(0)
    await expect(pg.locator('[data-test="bg-corner-credit"]')).toHaveCount(0)
    // 「자동」 theme: a deep colour takes the dark theme (light ink)
    await expect(pg.locator('html')).toHaveAttribute('data-theme', 'dark')
    // saved for this person: the colour only (no 「오늘만」 — a colour stays until changed)
    await expect.poll(async () => (await savedBg(db, pg.user.id))?.color).toBe('#1c2438')
    expect(Object.keys(await savedBg(db, pg.user.id)).sort()).toEqual(['at', 'color'])
    await shot(pg, 'f-bg-12a-preset-navy.png')
    // 「다른 색」: the system's colour picker (a native <input type="color">) — a pale sand
    await pg.locator('[data-test="bg-color-custom"]').fill('#e9d8c4')
    await showingColor(pg, '#e9d8c4')
    await expect.poll(() => solidRgb(pg)).toBe(rgbText('#e9d8c4'))
    await expect(pg.locator('[data-test="bg-color-other"]')).toHaveAttribute('data-chosen', '#e9d8c4')
    await expect(navy).toHaveAttribute('aria-pressed', 'false')
    // a pale colour takes the light theme (dark ink)
    await expect(pg.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect.poll(async () => (await savedBg(db, pg.user.id))?.color).toBe('#e9d8c4')
    await shot(pg, 'f-bg-12b-custom-sand.png')
    // reload: the same colour, 「다른 색」 still marked
    await pg.reload()
    await expect(pg.locator('[data-test="bg-picker"]')).toBeVisible({ timeout: 20_000 })
    await showingColor(pg, '#e9d8c4')
    await expect(pg.locator('[data-test="bg-color-other"]')).toHaveAttribute('data-chosen', '#e9d8c4')
    await expect(pg.locator('html')).toHaveAttribute('data-theme', 'light')
    // another device of the same person (a phone): the same colour
    const phone = await pageAs('bg-color', { viewport: PHONE, touch: true })
    await phone.goto('/chat')
    await showingColor(phone, '#e9d8c4')
    // a photo replaces the colour
    await expect(photoTiles(pg).first()).toBeVisible({ timeout: 20_000 })
    const tile = photoTiles(pg).nth(1)
    const id = await tile.getAttribute('data-id')
    await tile.click()
    await showing(pg, id)
    await expect(shown(pg)).toHaveAttribute('data-color', '')
    await expect(pg.locator('[data-test="bg-color-other"]')).toHaveAttribute('data-chosen', '')
    await expect.poll(async () => (await savedBg(db, pg.user.id))?.photo?.id).toBe(id)
    expect((await savedBg(db, pg.user.id)).color).toBeUndefined()
    // a colour again, then the sky tile: back to the sky, nothing saved
    await pg.locator('[data-test="bg-color"][data-color="#b7c6b2"]').click()
    await showingColor(pg, '#b7c6b2')
    await expect(shown(pg)).toHaveAttribute('data-photo', '')
    await expect(pg.locator(`[data-test="bg-tile"][data-id="${id}"]`)).toHaveAttribute('aria-pressed', 'false')
    await pg.locator('[data-test="bg-tile"][data-id="sky"]').click()
    await showingColor(pg, '')
    await expect(pg.locator('[data-test="bg-solid"]')).toHaveCount(0, { timeout: 5000 })
    await expect(pg.locator('[data-test="bg-tile"][data-id="sky"]')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => savedBg(db, pg.user.id)).toBeNull()
    await pg.reload()
    await expect(photoTiles(pg).first()).toBeVisible({ timeout: 20_000 })
    await expect(shown(pg)).toHaveAttribute('data-color', '')
    expect(pg.errors).toEqual([])
    expect(phone.errors).toEqual([])
  })

  test('F-BG-13 단색 위의 글: 아주 밝은 · 아주 어두운 · 중간 색, 「자동」 · 낮 · 밤 테마 — 제목은 배경 위에서 4.5:1 넘게, 패널 글은 유리 위에서 7:1 넘게', async ({ pageAs, db, cleanup }) => {
    // WCAG 2 contrast of two sRGB colours (0..255)
    const lum = (c) => { const l = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
    const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
    const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number)
    // the average colour of a piece of the screen: decoded in a blank page of the same browser (no app CSP there)
    const avg = async (pg, clip) => {
      const png = await pg.screenshot({ clip })
      const probe = await pg.context().newPage()
      try {
        return await probe.evaluate(async (b64) => {
          const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          const x = c.getContext('2d'); x.drawImage(img, 0, 0)
          const d = x.getImageData(0, 0, c.width, c.height).data
          const s = [0, 0, 0]
          for (let k = 0; k < d.length; k += 4) { s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2] }
          return s.map((v) => v / (d.length / 4))
        }, png.toString('base64'))
      } finally { await probe.close() }
    }
    for (const [t, hex, html, veiled, file] of [
      ['auto', '#f6f3ea', 'light', false, 'f-bg-13a-auto-very-light.png'],
      ['auto', '#0b0d12', 'dark', false, 'f-bg-13b-auto-very-dark.png'],
      ['auto', '#808080', 'light', true, 'f-bg-13c-auto-mid-grey.png'],
      ['auto', '#d0021b', 'dark', false, null],
      ['light', '#0b0d12', 'light', true, 'f-bg-13d-light-theme-very-dark.png'],
      ['dark', '#f6f3ea', 'dark', true, 'f-bg-13e-dark-theme-very-light.png'],
      ['dark', '#808080', 'dark', true, null],
    ]) {
      const pg = await pageAs('bg-color-ink')
      cleanup(() => clean(db, pg.user.id))
      await theme(pg, t)
      const r = await pg.user.put('/background', { color: hex })
      expect(r.status, r.text).toBe(200)
      const what = `${hex} in ${t}`
      // Home: the theme the colour (「자동」) or the person chose, the colour as that theme draws it
      await home(pg)
      await showingColor(pg, hex)
      await expect(pg.locator('html'), what).toHaveAttribute('data-theme', html)
      const veil = Number(await pg.locator('[data-test="bg-solid"]').last().getAttribute('data-veil'))
      if (veiled) expect(veil, what).toBeGreaterThan(0)
      else expect(veil, what).toBe(0)
      // a theme the person chose that has to veil the colour says so (and how to see it as it is); 「자동」 never does
      await expect(pg.locator('[data-test="bg-color-veiled"]'), what).toHaveCount(t !== 'auto' && veil >= 0.1 ? 1 : 0)
      if (t !== 'auto' && veil >= 0.1) await expect(pg.locator('[data-test="bg-color-veiled"]')).toContainText(t === 'dark' ? '어둡게' : '밝게')
      if (!veiled) await expect.poll(() => solidRgb(pg)).toBe(rgbText(hex))
      await calm(pg)
      await pg.waitForTimeout(1300)
      // a glass panel: its text (the temperature) over the glass (the panel's padding, the colour seen through the glass)
      const panel = pg.locator('[data-test="weather-panel"]')
      const pb = await panel.boundingBox()
      const glass = await avg(pg, { x: Math.round(pb.x) + 3, y: Math.round(pb.y + pb.height / 2), width: 8, height: 24 })
      const ink = rgb(await panel.locator('.v').first().evaluate((el) => getComputedStyle(el).color))
      expect(contrast(ink, glass), `${what}: panel text ${ink} on glass ${glass.map(Math.round)}`).toBeGreaterThan(7)
      if (file) await shot(pg, file)
      // a page title right on the background (설정 › 계정): its ink against the colour drawn just above it
      await pg.goto('/settings/accounts')
      const title = pg.getByRole('heading', { level: 1, name: '계정' })
      await expect(title).toBeVisible({ timeout: 20_000 })
      await showingColor(pg, hex)
      await calm(pg)
      await pg.waitForTimeout(1300)
      const tink = rgb(await title.evaluate((el) => getComputedStyle(el).color))
      const box = await title.boundingBox()
      const back = await avg(pg, { x: Math.round(box.x), y: Math.max(0, Math.round(box.y) - 30), width: Math.max(20, Math.round(box.width)), height: 22 })
      expect(contrast(tink, back), `${what}: title ${tink} on ${back.map(Math.round)}`).toBeGreaterThan(4.4)
      expect(pg.errors).toEqual([])
    }
  })

  test('F-BG-14 단색 · 휴대폰 390px: 색 줄이 패널 안에 들어가고 화면은 옆으로 밀리지 않는다, 손가락으로 기본 색 · 「다른 색」, 밤 테마에 밝은 색은 막을 씌워 읽힌다', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-color-phone', { viewport: PHONE, touch: true })
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await theme(pg, 'dark')
    await home(pg)
    const row = pg.locator('[data-test="bg-colors"]')
    await row.scrollIntoViewIfNeeded()
    await expect(row).toBeVisible()
    const fit = await pg.evaluate(() => {
      const panel = document.querySelector('[data-test="weather-panel"]').getBoundingClientRect()
      const parts = [...document.querySelectorAll('[data-test="bg-color"], [data-test="bg-color-other"]')].map((el) => el.getBoundingClientRect())
      return { doc: document.scrollingElement.scrollWidth, w: innerWidth, panelRight: panel.right, panelLeft: panel.left,
        inside: parts.every((r) => r.left >= panel.left && r.right <= panel.right && r.width > 0), n: parts.length }
    })
    expect(fit.doc).toBeLessThanOrEqual(fit.w)
    expect(fit.panelRight).toBeLessThanOrEqual(390)
    expect(fit.n).toBe(8)
    expect(fit.inside).toBe(true)
    // a pale preset (안개) by a finger: the dark theme stays (chosen), the colour is drawn through its veil so the light ink reads
    const mist = pg.locator('[data-test="bg-color"][data-color="#dde4ec"]')
    await mist.tap()
    await showingColor(pg, '#dde4ec')
    await expect(mist).toHaveAttribute('aria-pressed', 'true')
    await expect(pg.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(Number(await pg.locator('[data-test="bg-solid"]').last().getAttribute('data-veil'))).toBeGreaterThan(0.3)
    await expect(pg.locator('[data-test="bg-color-veiled"]')).toContainText('「자동」')
    await calm(pg)
    await shot(pg, 'f-bg-14a-phone-dark-mist.png')
    // 「다른 색」 on the phone: the same native picker
    await pg.locator('[data-test="bg-color-custom"]').fill('#2a4d3e')
    await showingColor(pg, '#2a4d3e')
    await expect.poll(async () => (await db.q('select background from pro_profile where user_id=$1', [pg.user.id]))[0].background?.color).toBe('#2a4d3e')
    expect(await pg.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(390)
    await shot(pg, 'f-bg-14b-phone-custom.png')
    expect(pg.errors).toEqual([])
  })

  // independent review 12-03: closing the system picker without choosing (moved once, then closed — or Escape, which puts the opening
  // value back with an `input` event) must leave the photo as it was, also after the colour layer's clean-up (1.3 s); and in 「자동」 a
  // deep colour gives the page the dark ink while the weather icon still follows the real sun
  test('F-BG-15 색 고르기 창을 고르지 않고 닫으면 사진이 그대로(움직였다가 닫기 · Esc 로 처음 값), 1.3초 뒤에도 · 자동 테마의 깊은 색: 글자는 밤, 날씨 아이콘은 실제 해', async ({ pageAs, db, cleanup }) => {
    const pg = await pageAs('bg-color-cancel')
    await clean(db, pg.user.id)
    cleanup(() => clean(db, pg.user.id))
    await home(pg)
    const tile = photoTiles(pg).nth(2)
    const id = await tile.getAttribute('data-id')
    await tile.click()
    await showing(pg, id)
    await expect.poll(async () => (await savedBg(db, pg.user.id))?.photo?.id).toBe(id)
    const input = pg.locator('[data-test="bg-color-custom"]')
    const move = (hex) => input.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })) }, hex)
    // (a) moved once, then closed without choosing (blur)
    await input.focus()
    await move('#123456')
    await showingColor(pg, '#123456')
    await pg.waitForTimeout(150)
    await input.evaluate((el) => el.blur())
    await showing(pg, id)
    await pg.waitForTimeout(2000)
    await expect(shown(pg)).toHaveAttribute('data-photo', id)
    await expect(pg.locator(`[data-test="photo-backdrop"] img[data-id="${id}"]`)).toHaveCount(1)
    // (b) Escape: the picker puts the value it opened with back and says so with an `input` — the preview ends at once (no blur yet)
    await input.focus()
    const opening = await input.inputValue()
    await move('#654321')
    await showingColor(pg, '#654321')
    await pg.waitForTimeout(150)
    await move(opening)
    await showing(pg, id)
    await expect(shown(pg)).toHaveAttribute('data-color', '')
    await expect(pg.locator('[data-test="bg-color-other"]')).toHaveAttribute('data-chosen', '')
    await pg.waitForTimeout(2000)
    await expect(shown(pg)).toHaveAttribute('data-photo', id)
    await input.evaluate((el) => el.blur())
    // nothing was saved by either
    expect((await savedBg(db, pg.user.id)).photo?.id).toBe(id)
    expect((await savedBg(db, pg.user.id)).color).toBeUndefined()
    expect(pg.errors).toEqual([])
    // (c) 「자동」 at 1 p.m. in Seoul with a deep colour: the page's ink is the dark theme's, the weather icon is the sun
    const kstDay = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
    const noon = await pageAs('bg-color-cancel')
    await noon.context().addInitScript((v) => { try { localStorage.setItem('pgpt-pro-place', v) } catch { /* opaque */ } }, JSON.stringify({ lat: 37.5665, lon: 126.978, place: 'Seoul, KR', approx: true }))
    await noon.clock.install({ time: new Date(`${kstDay}T13:00:00+09:00`) })
    expect((await noon.user.put('/background', { color: '#1c2438' })).status).toBe(200)
    await noon.goto('/chat')
    await expect(noon.locator('[data-test="weather-panel"]')).toBeVisible({ timeout: 20_000 })
    await showingColor(noon, '#1c2438')
    await expect(noon.locator('html')).toHaveAttribute('data-theme', 'dark')
    const icon = noon.locator('[data-test="weather-panel"] .head svg path').first()
    await expect.poll(() => icon.getAttribute('d')).toMatch(/^M12 7\.5a4\.5/)
    expect(noon.errors).toEqual([])
  })

})

test('F-BG-10 서버: 로그인해야 묻고(401), 이상한 날짜는 한국 날짜로, 다른 호스트의 사진 · 모르는 「얼마나」는 400', async ({ as }) => {
  const anon = await fetch(`${API_URL}/api/background/today`)
  expect(anon.status).toBe(401)
  const u = await as('bg-api')
  const r = await u.get('/background/today?date=1999-01-01&hour=30&wx=999&mood=angry')
  expect(r.status).toBe(200)
  expect(r.body.day.date).not.toBe('1999-01-01')
  expect(r.body.mood).toBe(null)
  const c = r.body.candidates[0]
  expect((await u.put('/background', { photo: { ...c, src: { 1920: 'https://evil.example.com/x.jpg' } }, keep: 'today' })).status).toBe(400)
  expect((await u.put('/background', { photo: c, keep: 'forever' })).status).toBe(400)
  expect((await u.put('/background', { photo: { ...c, license: 'CC BY-NC 4.0' } })).status).toBe(400)
  expect((await u.del('/background')).status).toBe(200)
})

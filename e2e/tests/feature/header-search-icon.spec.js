// 머리줄 검색 단추는 어느 폭에서나 같은 돋보기 단추다 (스펙 openspec/specs/top-tabs 「머리줄의 검색 단추는 어느 폭에서나 같은 돋보기 단추다」,
// change landscape-search-icon, 화면 components/SearchButton.vue · TopBar.vue). 2026-12-11 검토자(대시보드), 펼친 휴대폰을 가로로 든 화면
// 사진(물리 1848px · CSS 약 924px): 「검색은 세로모드로 볼때의 ㅡ 모바일에서 ㅡ 나오던 돋보기 버튼으로...」 — 휴대폰보다 넓으면 오른쪽에
// 「검색」 글자 알약이 있었고, 휴대폰 세로에서는 왼쪽 둥근 돋보기였다.
//   F-LSI-01 사용자 상황 — 펼친 휴대폰 가로 924×610 · 터치: 「메시지」와 프로필 사이에 글자 없는 둥근 돋보기(48), 「메시지」 그대로, 겹침 없음,
//            누르면 검색 창 · 입력 칸에 커서 · Esc 로 닫힘
//   F-LSI-02 폭마다(사례 server/test/landscape-search-icon-cases.json) × 한 · 영: 같은 단추(48 · 원 · 그림 하나 · 글자 없음 · 이름), 자리(≤ 760
//            왼쪽, 761 부터 「메시지」와 프로필 사이), 글자 「검색」 알약 없음, 탭 알약과 겹치지 않음
//   F-LSI-03 PC 1280 · 마우스: 풀이 「검색」(영어 「Search」), 누르면 검색 창, Esc 로 닫힘 · 키보드 초점 + Enter 로도 열림
//   F-LSI-04 밤 · 밝은 테마(924): 돋보기 선과 단추 바탕의 명암 대비 ≥ 3:1(화면 사진 화소), 바탕은 Home 단추와 같음
//   F-LSI-05 휴대폰 390 에서 프로젝트를 연 동안: 왼쪽은 지금처럼 ≡(프로젝트 목록) · 검색 단추 없음, 목록으로 돌아가면 돋보기가 다시
// 자기 스택(lib/localStack.js: 회사 search-icon-ui 의 BFF + Vite, 9241 · 5641 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM)을 띄우고 지운다. 모델 ·
// 에이전트는 부르지 않는다. 사람 · 회사는 지어낸 것(윤가람 · 가나정밀). 화면 사진: openspec/changes/landscape-search-icon/e2e/results/
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/header-search-icon.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { dataTab } from '../../lib/dataTab.js'

const TENANT = 'search-icon-ui'
const NOWHERE = 'http://127.0.0.1:9'
const SHOTS = path.join(REPO, 'openspec/changes/landscape-search-icon/e2e/results')
const { cases: CASES } = JSON.parse(fs.readFileSync(path.join(REPO, 'server/test/landscape-search-icon-cases.json'), 'utf8'))
const FOLD = CASES.find((c) => c.id === 'fold-924')
const LABELS = { ko: ['채팅', '프로젝트', '팀', '지식', '프로세스', '데이터'], en: ['Chat', 'Projects', 'Team', 'Knowledge', 'Processes', 'Data'] }
const NAME = { ko: '페이지와 메일 검색', en: 'Search pages and mail' }
const NOTE = { ko: '검색', en: 'Search' }
const deviceOf = (c) => (c.touch ? { viewport: { width: c.w, height: c.h }, hasTouch: true, isMobile: true } : { viewport: { width: c.w, height: c.h } })
test.use({ channel: 'chromium' })

let S = null
let GR = null
let pid = null
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 9241), webFrom: Number(process.env.RT_WEB_FROM || 5641), env: {
    PRO_LLM_BASE_URL: NOWHERE + '/v1', PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[header-search-icon] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // a short talk in the chat (what the person had on the screen: a chat under the bar), as the server would have left it — no model
  const [main] = await S.api(GR.token, '/threads')
  let t = Date.now() - 4 * 60_000
  for (const [role, text] of [
    ['user', '가나정밀 12월 납품 일정을 주차별로 정리해 줘'],
    ['agent', '가나정밀 12월 납품 일정을 주차별로 정리했어요.\n\n| 주차 | 품목 | 수량 |\n|---|---|---|\n| 1주 | 브래킷 A | 120 |\n| 2주 | 브래킷 B | 80 |\n| 3주 | 커버 플레이트 | 200 |'],
  ]) await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$2,'text',$3, to_timestamp($4/1000.0))`, [main.id, role, { text }, t += 60_000])
  // a project (F-LSI-05)
  const [r] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1,'project','가나정밀 3분기 납품 일정') returning id`, [GR.id])
  pid = r.id
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2)`, [pid, { text: '3분기 납품 일정을 정리해 줘' }])
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GR) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [GR.id]).catch(() => {})
    await S.q('delete from pro_actions where user_id=$1', [GR.id]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, opts, { theme = 'light', lang = 'ko' } = {}) {
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang } })
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: lang === 'en' ? 'en-US' : 'ko-KR' })
  await dataTab(ctx)
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-chat-thread-list', '0')
  }, [JSON.stringify(GR.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const nav = (p) => p.locator('header.top nav.seg')
const searchBtn = (p) => p.locator('header.top [data-test="topbar-search"]')
const overlay = (p) => p.locator('.search input[type="search"]')
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
async function settled(p, lang) {
  await expect(nav(p)).toBeVisible({ timeout: 30_000 })
  await p.evaluate(() => document.fonts?.ready)
  await expect.poll(() => nav(p).locator('button[data-tab]').evaluateAll((bs) => bs.map((b) => b.textContent.trim())), { timeout: 15_000 }).toEqual(expect.arrayContaining(LABELS[lang]))
  // the screen's language reached the button's name too (src/i18n/translate.js — aria-label · title)
  await expect(searchBtn(p)).toHaveAttribute('aria-label', NAME[lang], { timeout: 15_000 })
  // wider than a phone the chat is on the screen (a phone opens on its 「홈」 tab): its talk in, for the pictures
  if (p.viewportSize().width > 760) await expect(p.getByText('가나정밀 12월 납품 일정을 주차별로 정리해 줘')).toBeVisible({ timeout: 15_000 })
  await calm(p)
}
async function shot(p, name, clip) {
  await p.waitForFunction(() => !document.querySelector('[class*="-enter-active"], [class*="-leave-active"]'), null, { timeout: 5000 }).catch(() => {})
  await calm(p)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`), ...(clip ? { clip } : {}) })
}

// The bar as laid out: the search button (its box, its shape, what is in it, its name and note, where it is — the bar's left button or in
// the right group, and between which), 「메시지」, the profile, the pill and its tabs (and what takes a finger at each tab's middle)
function bar(p) {
  return p.evaluate(() => {
    const h = document.querySelector('header.top')
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height } }
    const s = h.querySelectorAll('[data-test="topbar-search"]')
    const b = s[0]
    const cs = b ? getComputedStyle(b) : null
    const msg = h.querySelector('.right .msg-btn')
    const av = h.querySelector('.right .avatar')
    const n = h.querySelector('nav.seg')
    const nb = box(n)
    const tabs = [...n.querySelectorAll('button[data-tab]')].map((t) => {
      const x = box(t)
      const vl = Math.max(x.l, nb.l), vr = Math.min(x.r, nb.r)
      const hit = vr - vl > 8 ? document.elementFromPoint((vl + vr) / 2, (x.t + x.b) / 2) : null
      return { id: t.dataset.tab, vl, vr, t: x.t, b: x.b, hit: hit ? (hit.closest('button[data-tab]')?.dataset.tab || hit.closest('button')?.className || hit.tagName) : null }
    })
    // words in the bar's buttons outside the pill (the 「검색」 word pill was one)
    const words = [...h.querySelectorAll(':scope > button, .right > button')].map((x) => x.innerText.trim()).filter(Boolean)
    return {
      w: innerWidth, narrow: h.classList.contains('narrow'), count: s.length,
      search: b ? { ...box(b), radius: parseFloat(cs.borderTopLeftRadius), svgs: b.querySelectorAll('svg').length, text: b.innerText.trim(), name: b.getAttribute('aria-label'),
        note: b.getAttribute('title'), left: b.parentElement === h, inRight: !!b.closest('.right'), home: b.classList.contains('home'), bg: cs.backgroundColor, ink: cs.color } : null,
      homeBg: h.querySelector(':scope > .home:not([data-test])') ? getComputedStyle(h.querySelector(':scope > .home:not([data-test])')).backgroundColor : null,
      msg: msg ? { ...box(msg), text: msg.innerText.trim(), svgs: msg.querySelectorAll('svg').length } : null,
      avatar: box(av), pill: nb, tabs, words, pillBtns: h.querySelectorAll('.pill-btn').length,
    }
  })
}
const cross = (a, b) => (a && b && a.t < b.b - 0.5 && b.t < a.b - 0.5 ? Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) : 0)
// one width's checks: the same button, in its place, no word pill, nothing over the pill's tabs
function expectButton(m, c, lang, what) {
  expect(m.count, `${what}: 검색 단추 하나`).toBe(1)
  const s = m.search
  expect(Math.round(s.w), `${what}: 폭 48`).toBe(48)
  expect(Math.round(s.h), `${what}: 높이 48`).toBe(48)
  expect(s.radius, `${what}: 둥근 단추`).toBeGreaterThanOrEqual(24)
  expect(s.svgs, `${what}: 돋보기 그림 하나`).toBe(1)
  expect(s.text, `${what}: 글자 없음`).toBe('')
  expect(s.name, `${what}: 이름`).toBe(NAME[lang])
  expect(s.note, `${what}: 풀이`).toBe(NOTE[lang])
  expect(m.pillBtns, `${what}: 「검색」 글자 알약 없음`).toBe(0)
  expect(m.words, `${what}: 단추 글자에 「검색」 · Search 없음`).not.toContain(NOTE[lang])
  if (c.place === 'left') {
    expect(m.narrow, `${what}: 휴대폰 배치`).toBe(true)
    expect(s.left && s.home, `${what}: 머리줄 왼쪽 단추`).toBe(true)
    expect(Math.round(s.l), `${what}: 왼쪽 끝 16px`).toBe(16)
  } else {
    expect(m.narrow, `${what}: 넓은 배치`).toBe(false)
    expect(s.inRight && !s.home, `${what}: 오른쪽 묶음 안`).toBe(true)
    expect(m.msg, `${what}: 「메시지」 단추`).toBeTruthy()
    expect(s.l, `${what}: 「메시지」 오른쪽`).toBeGreaterThan(m.msg.r)
    expect(s.r, `${what}: 프로필 왼쪽`).toBeLessThan(m.avatar.l)
    // 「메시지」 keeps its icon and its word
    expect(m.msg.svgs).toBe(1)
    expect(m.msg.text).toContain(lang === 'en' ? 'Messages' : '메시지')
  }
  // the pill keeps clear of the button, and each tab's middle is that tab's (spec 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」)
  if (!m.narrow) expect(cross(m.pill, s), `${what}: 탭 알약과 검색 단추`).toBe(0)
  for (const t of m.tabs) if (t.hit) expect(t.hit, `${what}: ${t.id} 가운데`).toBe(t.id)
}

test('F-LSI-01 사용자 상황 — 펼친 휴대폰 가로 924×610 · 터치: 「메시지」와 프로필 사이에 둥근 돋보기, 누르면 검색 창 · Esc 로 닫힘', async ({ browser }) => {
  const p = await open(browser, deviceOf(FOLD))
  await p.goto('/chat')
  await settled(p, 'ko')
  const m = await bar(p)
  expectButton(m, FOLD, 'ko', '924')
  // the right group: 「메시지」 · 검색 · 프로필, 10px apart
  expect(Math.round(m.search.l - m.msg.r)).toBe(10)
  expect(Math.round(m.avatar.l - m.search.r)).toBe(10)
  await shot(p, 'lsi-01-924-chat')
  await shot(p, 'lsi-01-924-bar', { x: 0, y: 0, width: FOLD.w, height: 72 })
  // a finger on it: the search box, the cursor in it
  const b = await searchBtn(p).boundingBox()
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await expect(overlay(p)).toBeVisible({ timeout: 10_000 })
  await expect(overlay(p)).toBeFocused()
  await shot(p, 'lsi-01-924-search-open')
  await p.keyboard.press('Escape')
  await expect(overlay(p)).toHaveCount(0, { timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LSI-02 폭마다 같은 단추 — 사례 × 한 · 영: 48 원 · 돋보기 하나 · 글자 없음, ≤ 760 왼쪽 · 761 부터 「메시지」와 프로필 사이, 겹침 없음', async ({ browser }) => {
  test.setTimeout(420_000)
  const rows = []
  for (const lang of ['ko', 'en']) {
    for (const c of CASES) {
      const p = await open(browser, deviceOf(c), { lang })
      await p.goto('/chat')
      await settled(p, lang)
      const m = await bar(p)
      rows.push({ id: c.id, w: c.w, lang, place: c.place, narrow: m.narrow, search: m.search && { l: m.search.l, r: m.search.r, w: m.search.w, h: m.search.h, svgs: m.search.svgs, text: m.search.text, name: m.search.name, note: m.search.note },
        msg: m.msg && { l: m.msg.l, r: m.msg.r }, avatar: m.avatar && { l: m.avatar.l }, pill: m.pill, group: m.msg && m.avatar ? m.avatar.r - m.msg.l : null })
      expectButton(m, c, lang, `${c.id} ${lang}`)
      await shot(p, `lsi-02-${c.w}-${lang}-bar`, { x: 0, y: 0, width: c.w, height: 72 })
      if (lang === 'ko' && ['phone-390', 'tablet-768', 'pc-1280'].includes(c.id)) await shot(p, `lsi-02-${c.w}-ko-chat`)
      expect(p.errors, `${c.id} ${lang}`).toEqual([])
      await p.context().close()
    }
  }
  // the table (record.md): where the button is, and the right group's width (메시지 · 검색 · 프로필) the tab pill keeps clear of
  const px = (v) => (v == null ? '—' : Math.round(v * 10) / 10)
  const lines = ['# 머리줄 검색 단추 — 폭 × 언어 (회사 search-icon-ui, /chat)', '',
    '| 사례 | 폭 | 언어 | 자리 | 단추 [왼, 오른] 폭×높이 | 그림 · 글자 | 이름 · 풀이 | 오른쪽 묶음 폭(메시지 왼쪽 → 프로필 오른쪽) | 탭 알약 [왼, 오른] |', '|---|---|---|---|---|---|---|---|---|']
  for (const r of rows) {
    lines.push(`| ${r.id} | ${r.w} | ${r.lang} | ${r.narrow ? '왼쪽(휴대폰)' : '「메시지」와 프로필 사이'} | [${px(r.search.l)}, ${px(r.search.r)}] ${px(r.search.w)}×${px(r.search.h)} | svg ${r.search.svgs} · 「${r.search.text}」 | ${r.search.name} · ${r.search.note} | ${px(r.group)} | [${px(r.pill.l)}, ${px(r.pill.r)}] |`)
  }
  fs.writeFileSync(path.join(SHOTS, 'lsi-02-widths.txt'), lines.join('\n') + '\n')
  fs.writeFileSync(path.join(SHOTS, 'lsi-02-widths.json'), JSON.stringify(rows, null, 1))
})

test('F-LSI-03 PC 1280 · 마우스: 풀이 「검색」(영어 「Search」), 누르면 검색 창 · Esc 로 닫힘 · 키보드 Enter 로도', async ({ browser }) => {
  const pc = CASES.find((c) => c.id === 'pc-1280')
  for (const lang of ['ko', 'en']) {
    const p = await open(browser, deviceOf(pc), { lang })
    await p.goto('/chat')
    await settled(p, lang)
    expectButton(await bar(p), pc, lang, `1280 ${lang}`)
    await searchBtn(p).hover()
    await expect(searchBtn(p)).toHaveAttribute('title', NOTE[lang])
    await expect(p.getByRole('button', { name: NAME[lang] })).toHaveCount(1)
    if (lang === 'ko') await shot(p, 'lsi-03-1280-hover', { x: 640, y: 0, width: 640, height: 120 })
    await searchBtn(p).click()
    await expect(overlay(p)).toBeVisible({ timeout: 10_000 })
    await expect(overlay(p)).toBeFocused()
    if (lang === 'ko') await shot(p, 'lsi-03-1280-search-open')
    await p.keyboard.press('Escape')
    await expect(overlay(p)).toHaveCount(0, { timeout: 10_000 })
    // a keyboard: the focus on the button, Enter opens it too
    await searchBtn(p).focus()
    await p.keyboard.press('Enter')
    await expect(overlay(p)).toBeVisible({ timeout: 10_000 })
    await expect(overlay(p)).toBeFocused()
    await p.keyboard.press('Escape')
    await expect(overlay(p)).toHaveCount(0, { timeout: 10_000 })
    expect(p.errors, lang).toEqual([])
    await p.context().close()
  }
})

// WCAG relative luminance of an sRGB pixel, and the contrast of two
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
test('F-LSI-04 밤 · 밝은 테마(924): 돋보기 선과 단추 바탕의 명암 대비 ≥ 3:1, 바탕은 Home 단추와 같음', async ({ browser }) => {
  const out = []
  for (const theme of ['dark', 'light']) {
    const p = await open(browser, { ...deviceOf(FOLD), deviceScaleFactor: 2 }, { theme })
    await p.goto('/chat')
    await settled(p, 'ko')
    expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe(theme)
    const m = await bar(p)
    expectButton(m, FOLD, 'ko', `924 ${theme}`)
    // the same glass as Home's round button
    expect(m.search.bg, `${theme}: Home 과 같은 바탕`).toBe(m.homeBg)
    // the button's pixels (2× for the 2px line): the background is what most of the circle is, the line the pixels farthest from it
    const b = await searchBtn(p).boundingBox()
    const png = await p.screenshot({ clip: { x: b.x, y: b.y, width: b.width, height: b.height } })
    fs.writeFileSync(path.join(SHOTS, `lsi-04-924-${theme}-button.png`), png)
    const px = await p.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width; c.height = img.height
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, c.width, c.height).data
      const R = c.width / 2, out = []
      // inside the circle, short of its rim
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if ((x - R + 0.5) ** 2 + (y - R + 0.5) ** 2 < (R - 3) ** 2) { const i = (y * c.width + x) * 4; out.push([d[i], d[i + 1], d[i + 2]]) }
      return out
    }, png.toString('base64'))
    const L = px.map(lum)
    const sorted = [...L].sort((a, b) => a - b)
    const bgL = sorted[Math.floor(sorted.length / 2)]
    const bg = px[L.indexOf(bgL)]
    // the line: the 1% of pixels farthest from the background (anti-aliased edges are nearer it)
    const far = px.map((v, i) => [Math.abs(L[i] - bgL), v]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(3, Math.floor(px.length / 100)))
    const ink = far[Math.floor(far.length / 2)][1]
    const ratio = contrast(ink, bg)
    out.push(`${theme}: 선 rgb(${ink.join(' ')}) · 바탕 rgb(${bg.join(' ')}) · 대비 ${ratio.toFixed(2)}:1 · 단추 바탕(CSS) ${m.search.bg} · 선 색(CSS) ${m.search.ink}`)
    expect(ratio, `${theme}: 대비`).toBeGreaterThanOrEqual(3)
    await shot(p, `lsi-04-924-${theme}-chat`)
    expect(p.errors, theme).toEqual([])
    await p.context().close()
  }
  fs.writeFileSync(path.join(SHOTS, 'lsi-04-contrast.txt'), `# 돋보기 단추 명암 대비 — 924×610 · 2배 화면 사진의 단추 안 화소\n\n${out.map((l) => `- ${l}`).join('\n')}\n`)
  console.log(out.join('\n'))
})

test('F-LSI-05 휴대폰 390 에서 프로젝트를 연 동안: 왼쪽은 지금처럼 ≡(프로젝트 목록) · 검색 단추 없음, 목록으로 돌아가면 돋보기가 다시', async ({ browser }) => {
  const phone = CASES.find((c) => c.id === 'phone-390')
  const p = await open(browser, deviceOf(phone))
  await p.goto(`/projects/${pid}`)
  await expect(nav(p)).toBeVisible({ timeout: 30_000 })
  const back = p.locator('header.top > button.home[aria-label="프로젝트 목록"]')
  await expect(back).toBeVisible({ timeout: 15_000 })
  await expect(searchBtn(p), '프로젝트 안: 검색 단추 없음').toHaveCount(0)
  await calm(p)
  await shot(p, 'lsi-05-390-project-bar', { x: 0, y: 0, width: phone.w, height: 72 })
  await back.tap()
  await expect.poll(() => new URL(p.url()).pathname, { timeout: 15_000 }).toBe('/projects')
  await expect(searchBtn(p)).toHaveCount(1, { timeout: 15_000 })
  const m = await bar(p)
  expectButton(m, phone, 'ko', '390 프로젝트 목록')
  await shot(p, 'lsi-05-390-projects-bar', { x: 0, y: 0, width: phone.w, height: 72 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

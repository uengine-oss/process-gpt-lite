// 위쪽 메뉴 — 「루틴」을 「프로세스」로, 맨 뒤로 (스펙 openspec/specs/top-tabs 「위쪽 메뉴는 채팅 · 프로젝트 · 팀 · 지식 · 프로세스 · 데이터 순서다」,
// 화면 TopBar.vue). 2026-11-28 사용자: 「그리고 루틴은 "프로세스" 로 바꾸고 맨 뒤 메뉴로 옮겨... 메뉴 순서는 채팅-프로젝트-팀-폴더-프로세스」.
// 「루틴」 탭은 이미 회사 프로세스 지도(지도가 없는 회사는 진행 중인 일 목록)를 열고 있었다 — 이름이 하는 일을 따라간다.
//   F-NAV-01 PC 1280(밝은): 채팅 · 프로젝트 · 팀 · 폴더 · 프로세스, 「루틴」 없음 · 「프로세스」를 누르면 지도(또는 목록)가 열리고 그 탭이 켜짐 ·
//            진행 중인 일 목록(/routines)에서도 「프로세스」가 켜짐
//   F-NAV-02 휴대폰 390(어두운): 홈 · 채팅 · 프로젝트 · 팀 · 폴더 · 프로세스 — 넘치면 옆으로 밀리는 알약, 「프로세스」를 누르면 그 탭이 알약 안으로
//            들어오고 켜짐
//   F-NAV-03 영어 화면: Chat · Projects · Team · Folders · Processes(「팀」도 영어로)
//   F-NAV-04 「프로세스」가 여는 화면의 제목도 「프로세스」(2026-11-30 사용자: 「프로세스 메뉴 클릭시에 루틴이라고 나오는 페이지 타이틀도 프로세스로
//            변경해야.」) — 목록의 제목 · 빈 목록 안내에 「루틴」이 없다(왼쪽 칸 이름은 DL-U-05 · F-DL-03), PC 1280 · 휴대폰 390
//   F-NAV-05 「데이터」(2026-12-27 PO 「데이터라는 메뉴 … 일단 맨 끝에 둔다」)는 맨 끝이고, 그 화면을 열 수 없는 사람에게는 없다(그때 /data 에서는 「프로세스」가 켜짐)
//   F-NAV-06 보드 목록과 진행 중인 건 목록 위쪽에 나란히 놓인 링크(2026-12-28 PO 「연결된 것처럼 보이기 때문에 … 45도 각도 사선으로 이렇게 나가는
//            화살표로」): 이름에 「→」 가 없고 45도로 나가는 화살표 아이콘이 붙는다 — 390 · 768 · 1280, 밝게 · 어둡게, 영어
// 자기 스택(lib/localStack.js: 회사 top-tabs-ui 의 BFF + Vite, 8861 · 5261 부터 빈 포트)을 띄우고 지운다. 모델 · 지도 저장소는 부르지 않는다
// (PRO_ONTOLOGY_BOLT_URL= — 지도 없는 회사: 「프로세스」는 목록으로). 사람은 지어낸 것이다(정하윤).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/top-tabs.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { dataTab } from '../../lib/dataTab.js'

const TENANT = 'top-tabs-ui'
const NOWHERE = 'http://127.0.0.1:9'
const SHOTS = path.join(REPO, 'openspec/specs/top-tabs/e2e/results')
const PC = { viewport: { width: 1280, height: 800 } }
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }
test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })

let S = null
let HY = null
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 8861, webFrom: 5261, env: {
    PRO_LLM_BASE_URL: NOWHERE + '/v1', PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[top-tabs] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  HY = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(HY)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (HY) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [HY.id]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, opts, { theme = 'light', lang = 'ko', data = true } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await dataTab(ctx, data)
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(HY.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const nav = (p) => p.locator('header.top nav.seg')
const labels = (p) => nav(p).locator('button[data-tab]').evaluateAll((bs) => bs.map((b) => b.textContent.trim()))
const ids = (p) => nav(p).locator('button[data-tab]').evaluateAll((bs) => bs.map((b) => b.dataset.tab))
const proc = (p) => nav(p).locator('button[data-tab="routine"]')
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
async function shot(p, name) { await calm(p); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }

test('F-NAV-01 PC 1280(밝은): 채팅 · 프로젝트 · 팀 · 지식 · 프로세스 · 데이터 — 「프로세스」는 회사 프로세스(지도 · 진행 중인 일)를 열고 켜진다', async ({ browser }) => {
  const p = await open(browser, PC)
  await p.goto('/chat')
  await expect(nav(p)).toBeVisible({ timeout: 30000 })
  await expect.poll(() => labels(p)).toEqual(['채팅', '프로젝트', '팀', '지식', '프로세스', '데이터'])
  expect(await ids(p)).toEqual(['chat', 'project', 'team', 'folders', 'routine', 'data'])
  await expect(nav(p).getByText('루틴', { exact: true })).toHaveCount(0)
  await shot(p, 'f-nav-01-pc-chat')
  await proc(p).click()
  // 「프로세스」 opens the process boards (change process-board-first-workitem-view — PO 12-25); the routine list and the map are links on it
  await expect.poll(() => new URL(p.url()).pathname, { timeout: 15000 }).toBe('/boards')
  await expect(proc(p)).toHaveClass(/\bon\b/)
  await shot(p, 'f-nav-01-pc-process')
  await p.getByTestId('board-hub-list').click()
  await expect.poll(() => new URL(p.url()).pathname, { timeout: 15000 }).toBe('/routines')
  await expect(proc(p)).toHaveClass(/\bon\b/)
  // the other tabs still go where they went, in their new places
  await nav(p).locator('button[data-tab="team"]').click()
  await expect.poll(() => new URL(p.url()).pathname).toBe('/team-activity')
  await nav(p).locator('button[data-tab="folders"]').click()
  await expect.poll(() => new URL(p.url()).pathname).toBe('/folders')
  // a process instance's list, reached any way, lights 「프로세스」
  await p.goto('/routines')
  await expect(proc(p)).toHaveClass(/\bon\b/, { timeout: 15000 })
  // and 개선 분석 (the classic one, in a company without the map)
  await p.goto('/improve')
  await expect(proc(p)).toHaveClass(/\bon\b/, { timeout: 15000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-NAV-02 휴대폰 390(어두운): 홈 · 채팅 · 프로젝트 · 팀 · 지식 · 프로세스 · 데이터 — 「프로세스」를 누르면 알약 안으로 들어와 켜진다', async ({ browser }) => {
  const p = await open(browser, PHONE, { theme: 'dark' })
  await p.goto('/chat')
  await expect(nav(p)).toBeVisible({ timeout: 30000 })
  await expect.poll(() => labels(p)).toEqual(['홈', '채팅', '프로젝트', '팀', '지식', '프로세스', '데이터'])
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  // seven tabs do not fit 390: the pill slides (2026-11-18 rule) rather than squeezing the labels
  expect(await nav(p).evaluate((el) => el.scrollWidth > el.clientWidth + 8)).toBe(true)
  await shot(p, 'f-nav-02-phone-chat')
  // a full pill scrolls sideways (2026-11-18 design rule) — the last tab is reached by scrolling, not squeezed
  await proc(p).scrollIntoViewIfNeeded()
  await proc(p).tap()
  await expect.poll(() => new URL(p.url()).pathname, { timeout: 15000 }).toBe('/boards')
  await expect(proc(p)).toHaveClass(/\bon\b/)
  await shot(p, 'f-nav-02-phone-process')
  // opened straight on its page (a link, a reload — no finger on the pill): the pill brings the lit tab into view by itself
  await p.goto('/routines')
  await expect(proc(p)).toHaveClass(/\bon\b/, { timeout: 15000 })
  await expect.poll(async () => {
    const n = await nav(p).boundingBox(), b = await proc(p).boundingBox()
    return !!n && !!b && b.x >= n.x - 1 && b.x + b.width <= n.x + n.width + 1
  }, { timeout: 5000 }).toBe(true)
  expect(await nav(p).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-NAV-03 영어 화면: Chat · Projects · Team · Knowledge · Processes · Data(「팀」도 영어로 · 「지식」은 예전 「폴더」)', async ({ browser }) => {
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  try {
    const p = await open(browser, PC, { lang: 'en' })
    await p.goto('/chat')
    await expect(nav(p)).toBeVisible({ timeout: 30000 })
    await expect.poll(() => labels(p), { timeout: 15000 }).toEqual(['Chat', 'Projects', 'Team', 'Knowledge', 'Processes', 'Data'])
    expect(await ids(p)).toEqual(['chat', 'project', 'team', 'folders', 'routine', 'data'])
    await shot(p, 'f-nav-03-pc-english')
    expect(p.errors).toEqual([])
    await p.context().close()
  } finally {
    await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  }
})

test('F-NAV-04 「프로세스」가 여는 화면의 제목도 「프로세스」 — 목록의 제목 · 안내에 「루틴」이 없다 (PC 1280 · 휴대폰 390)', async ({ browser }) => {
  for (const [opts, name] of [[PC, 'pc'], [PHONE, 'phone']]) {
    const p = await open(browser, opts, { theme: name === 'pc' ? 'light' : 'dark' })
    await p.goto('/chat')
    await expect(nav(p)).toBeVisible({ timeout: 30000 })
    await proc(p).scrollIntoViewIfNeeded()
    await proc(p).click()
    await expect.poll(() => new URL(p.url()).pathname, { timeout: 15000 }).toBe('/boards')
    await p.getByTestId('board-hub-list').click()
    await expect.poll(() => new URL(p.url()).pathname, { timeout: 15000 }).toBe('/routines')
    const list = p.locator('[data-testid="routine-list"]')
    await expect(list.locator('.head .title')).toHaveText('프로세스', { timeout: 15000 })
    await expect(list.getByText('루틴')).toHaveCount(0)
    await expect(list.getByText('아직 진행한 프로세스가 없어요', { exact: false })).toBeVisible()
    await shot(p, `f-nav-04-${name}-process-title`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-NAV-05 「데이터」는 맨 끝 — 그 화면을 열 수 없는 사람의 메뉴에는 없고, 주소로 열면 「프로세스」가 켜진다', async ({ browser }) => {
  for (const opts of [PC, PHONE]) {
    const p = await open(browser, opts, { data: false })
    await p.goto('/chat')
    await expect.poll(() => ids(p), { timeout: 30000 }).toEqual([...(opts === PHONE ? ['home'] : []), 'chat', 'project', 'team', 'folders', 'routine'])
    await p.goto('/data')
    await expect(proc(p)).toHaveClass(/\bon\b/, { timeout: 15000 })
    await expect(nav(p).locator('button[data-tab="data"]')).toHaveCount(0)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

// the links of a row: [test id, the name, where it goes]
const OUT_ROWS = {
  '/boards': [['board-packages', '패키지 가져오기', '/packages'], ['board-hub-list', '진행 중인 건 목록', '/routines'], ['board-hub-data', '회사 자료', '/data'], ['board-hub-map', '프로세스 지도', '/process-map']],
  '/routines': [['routine-map-link', '프로세스 지도', '/process-map'], ['routine-boards-link', '프로세스 보드', '/boards'], ['routine-data-link', '회사 자료', '/data']],
}
// how one link is drawn: the arrow's two ends on the screen, the name's lines, the underline, the colours
const drawn = (link) => link.evaluate((a) => {
  const t = a.querySelector('.t'); const svg = a.querySelector('svg'); const path = svg.querySelector('path')
  const m = path.getScreenCTM(); const at = (n) => { const q = path.getPointAtLength(n).matrixTransform(m); return [q.x, q.y] }
  const [x0, y0] = at(0); const [x1, y1] = at(1)
  const tb = t.getBoundingClientRect(); const sb = svg.getBoundingClientRect(); const ab = a.getBoundingClientRect()
  return { angle: Math.round(Math.atan2(y0 - y1, x1 - x0) * 180 / Math.PI), hidden: svg.getAttribute('aria-hidden'), lines: t.getClientRects().length,
    after: sb.left >= tb.right - 1, sameLine: sb.top < tb.bottom && sb.bottom > tb.top, inside: ab.left >= 0 && ab.right <= window.innerWidth + 1,
    under: [getComputedStyle(a).textDecorationLine, getComputedStyle(t).textDecorationLine], sameColour: getComputedStyle(svg).stroke === getComputedStyle(t).color }
})
test('F-NAV-06 나란히 놓인 링크는 순서로 읽히지 않는다 — 「→」 대신 45도로 나가는 화살표 (390 · 768 · 1280 · 밝게 · 어둡게 · 영어)', async ({ browser }) => {
  // an administrator of a company with a process map sees every link of the rows (this stack has neither: only what /api/me says of them is changed)
  const everyLink = (p) => p.route('**/api/me', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, json: { ...(await res.json()), admin: true, ontology: true } }) })
  for (const [w, h, theme] of [[1280, 800, 'light'], [1280, 800, 'dark'], [768, 1024, 'light'], [768, 1024, 'dark'], [390, 844, 'light'], [390, 844, 'dark']]) {
    const p = await open(browser, w > 768 ? PC : { ...PHONE, viewport: { width: w, height: h } }, { theme })
    await everyLink(p)
    for (const [url, links] of Object.entries(OUT_ROWS)) {
      await p.goto(url)
      for (const [id, name, to] of links) {
        const a = p.getByTestId(id)
        await expect(a).toBeVisible({ timeout: 30000 })
        await expect(a).toHaveText(name)
        await expect(a).toHaveAttribute('href', to)
        expect(await drawn(a), `${w} ${theme} ${id}`).toEqual({ angle: 45, hidden: 'true', lines: 1, after: true, sameLine: true, inside: true, under: ['none', 'underline'], sameColour: true })
      }
      await shot(p, `f-nav-06-${url.slice(1)}-${w}-${theme}`)
    }
    // 「클래식 개선 분석」 had no arrow and has none
    await expect(p.getByTestId('routine-classic-improve')).toHaveText('클래식 개선 분석')
    await expect(p.getByTestId('routine-classic-improve').locator('svg')).toHaveCount(0)
    // it opens in this window, as before
    await p.goto('/boards')
    await p.getByTestId('board-hub-list').click()
    await expect.poll(() => new URL(p.url()).pathname, { timeout: 15000 }).toBe('/routines')
    expect(p.context().pages()).toHaveLength(1)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  const e = await open(browser, PC, { lang: 'en' })
  await everyLink(e)
  await e.goto('/boards')
  for (const [id, name] of [['board-packages', 'Get packages'], ['board-hub-list', 'Cases in progress'], ['board-hub-data', 'Company data'], ['board-hub-map', 'Process map']]) await expect(e.getByTestId(id)).toHaveText(name, { timeout: 30000 })
  await shot(e, 'f-nav-06-boards-1280-en')
  await e.goto('/routines')
  for (const [id, name] of [['routine-map-link', 'Process map'], ['routine-boards-link', 'Process boards'], ['routine-data-link', 'Company data']]) await expect(e.getByTestId(id)).toHaveText(name, { timeout: 30000 })
  await e.context().close()
  // a company with no process map: the row's last link is 「개선 분석」, with the same arrow
  const n = await open(browser, PC)
  await n.goto('/routines')
  await expect(n.getByTestId('routine-classic-improve')).toHaveText('개선 분석', { timeout: 30000 })
  expect((await drawn(n.getByTestId('routine-classic-improve'))).angle).toBe(45)
  await expect(n.getByTestId('routine-map-link')).toHaveCount(0)
  await n.context().close()
  const ne = await open(browser, PC, { lang: 'en' })
  await ne.goto('/routines')
  await expect(ne.getByTestId('routine-classic-improve')).toHaveText('Improvement analysis', { timeout: 30000 })
  await ne.context().close()
})

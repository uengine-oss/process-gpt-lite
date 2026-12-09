// BPMN 그림을 손가락으로 끌어 옮기기(2026-12-09 태블릿 녹화: 「여기에 이렇게 드래그를 해도 아래 위로는 스크롤이 되는데 여기 안쪽 내용이 왼쪽으로
// 안가는 문제가 있고, 확대를 해서 봐도 마찬가지 이쪽으로 지금 이동이 안됩니다.」) — change openspec/changes/bpmn-touch-pan, 스펙 process-map-formal
// 「BPMN 그림은 손가락으로 끌어 옮기고, 전체 화면에서는 두 손가락으로 확대 · 축소한다」.
//   F-BTP-01 태블릿 1000: 잘린 넓은 그림을 옆으로 끌면 그림이 따라 움직여 뒷부분(고객 통보)이 보이고, 안내는 「손가락으로 끌어 나머지를 봐요」
//   F-BTP-02 태블릿 1000: 그림 위에서 위아래로 끌면 그림이 아니라 화면이 스크롤된다(보통 보기)
//   F-BTP-03 휴대폰 390: 작은 그림도 옆으로 끌면 움직이고, 위아래로 밀면 탭(레인 목록)이 스크롤된다
//   F-BTP-04 전체 화면(태블릿 1000): 위아래 · 옆 모두 그림이 움직이고, 두 손가락 벌리기 · 오므리기로 손가락 가운데를 중심으로 확대 · 축소, 「맞춤」은 전체
//   F-BTP-05 누르기는 그대로: 단계를 누르면 단계 패널, 레인을 누르면 레인 시트(보통 보기 · 전체 화면) — 단계에서 시작해 끈 것은 누른 것이 아니다
//   F-BTP-06 휴대폰 390 전체 화면: 두 손가락으로 확대한 뒤 위아래 · 옆으로 끌어 본다
//   F-BTP-07 마우스(1280)는 그대로: 안내는 「끌거나 스크롤해서 나머지를 봐요」, 마우스로 끌면 지금처럼 움직인다
//   F-BTP-08 밤 테마(태블릿 1000)에서 끈 뒤의 화면
//   F-BTP-09 (확인만) 「지도」 탭 그림도 손가락으로 옆으로 밀면 움직이는지
// 손가락은 Chromium 의 터치 흉내(CDP Input.dispatchTouchEvent — 브라우저의 touch-action · 스크롤 판단을 그대로 거친다). 실제 태블릿 · 휴대폰의 손맛은
// 사람이 본다.
// 자기 스택(lib/localStack.js — 실제 BFF(회사 btp-e2e, PRO_BACKGROUND=0) + 로컬 Supabase + Vite). 회사 그래프는 BFF 안의 대역(graphBoot.mjs), 모델은
// 대역(Classic 옮기기의 이름 짓기만 — 빈 답). 회사 · 사람은 지어낸 것(가나정밀: 윤가람 관리자 · 정하윤 품질).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run btp -- npx playwright test --project=feature tests/feature/bpmn-touch.spec.js
// 찍은 화면: openspec/specs/process-map-formal/e2e/results/btp-*.png
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, waitFor, REPO } from '../../lib/localStack.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })

const TENANT = 'btp-e2e'
const SHOTS = path.join(REPO, 'openspec/specs/process-map-formal/e2e/results')
const TABLET = { viewport: { width: 1000, height: 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ko-KR' }
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const MODEL_PORT = Number(process.env.BTP_MODEL) || 9167
const DEF = 'gana_change'
// 가나정밀(지어낸 회사)의 넓은 프로세스: 설계 · 품질 두 레인에 단계 9개 — 폭 1000 에서 읽히는 크기로는 앞부분만 보인다
const CHANGE_DEF = () => ({
  processDefinitionId: DEF, processDefinitionName: '설계 변경 요청 처리', description: '고객의 설계 변경 요청을 받아 도면 배포 · 고객 통보까지',
  roles: [{ name: '설계', endpoint: '', resolutionRule: '' }, { name: '품질', endpoint: '', resolutionRule: '' }],
  events: [{ id: 'start', name: '변경 요청 도착', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }],
  gateways: [{ id: 'gw', name: '표준 품목인가', type: 'exclusiveGateway' }],
  activities: [
    { id: 'receive', name: '변경 요청 접수', role: '설계', type: 'userTask', agentMode: 'none' },
    { id: 'impact', name: '영향 검토', role: '설계', type: 'userTask', agentMode: 'none' },
    { id: 'decide', name: '반영 여부 결정', role: '설계', type: 'userTask', agentMode: 'none' },
    { id: 'standard', name: '표준화 방향 협의', role: '품질', type: 'userTask', agentMode: 'none' },
    { id: 'redesign', name: '설계 수정', role: '설계', type: 'userTask', agentMode: 'none' },
    { id: 'review', name: '설계 리뷰', role: '품질', type: 'userTask', agentMode: 'none' },
    { id: 'proto', name: '시제품 확인', role: '품질', type: 'userTask', agentMode: 'none' },
    { id: 'release', name: '도면 배포', role: '설계', type: 'userTask', agentMode: 'none' },
    { id: 'notify', name: '고객 통보', role: '설계', type: 'userTask', agentMode: 'none' },
  ],
  sequences: [
    { id: 's1', source: 'start', target: 'receive' }, { id: 's2', source: 'receive', target: 'impact' }, { id: 's3', source: 'impact', target: 'decide' },
    { id: 's4', source: 'decide', target: 'gw' },
    { id: 's5', source: 'gw', target: 'redesign', condition: '표준 품목' },
    { id: 's6', source: 'gw', target: 'standard', condition: '맞춤 품목' }, { id: 's7', source: 'standard', target: 'redesign' },
    { id: 's8', source: 'redesign', target: 'review' }, { id: 's9', source: 'review', target: 'proto' }, { id: 's10', source: 'proto', target: 'release' },
    { id: 's11', source: 'release', target: 'notify' }, { id: 's12', source: 'notify', target: 'end' },
  ],
})

// ---------- the model stand-in: Classic 옮기기 asks it only for names — it answers nothing new ----------
let model = null
function startModel() {
  return new Promise((ok) => {
    model = http.createServer((req, res) => {
      let s = ''
      req.on('data', (d) => { s += d })
      req.on('end', () => {
        let b = {}
        try { b = JSON.parse(s || '{}') } catch { /* not JSON */ }
        const content = /known_tasks/.test(JSON.stringify(b.messages || [])) ? JSON.stringify({ items: [] }) : '{}'
        if (b.stream) {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' })
          res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }] })}\n\n`)
          res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`)
          return res.end()
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ id: 'x', object: 'chat.completion', created: 0, model: b.model || 'stand-in',
          choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }))
      })
    }).listen(MODEL_PORT, '127.0.0.1', ok)
  })
}

let S, YOON, JEONG, KEY
async function cleanTenant(q) {
  const tables = (await q(`select c.table_name as t from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema
                           where c.column_name='tenant_id' and c.table_schema='public' and t.table_type='BASE TABLE'`)).map((r) => r.t).filter((t) => t !== 'tenants')
  for (let pass = 0; pass < 3; pass++) for (const t of tables) await q(`delete from "${t}" where tenant_id=$1`, [TENANT]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
}
const calm = (page) => page.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2500)),
]))
async function shot(page, name) {
  await calm(page)
  fs.mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
async function open(browser, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(YOON.session), theme])
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e?.message || e)))
  // (Vite's dev server builds the page on the first visit of each context: a busy Mac took over 30 s)
  await page.goto(`/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await expect(page.getByTestId('onto-bpmn-tab')).toBeVisible({ timeout: 90_000 })
  await expect(page.locator('.bt .bpmn[data-ready="1"]')).toBeVisible({ timeout: 60_000 })
  await calm(page)
  return page
}

// ---------- reading the diagram ----------
// where the canvas looks: the top-left corner of what shows, in diagram units, and the scale (the viewport layer's matrix — what canvas.viewbox() reads)
const view = (page) => page.locator('.bt .bpmn svg g.viewport').first().evaluate((g) => {
  const m = g.transform.baseVal.consolidate()?.matrix || { a: 1, e: 0, f: 0 }
  return { x: Math.round(-m.e / m.a), y: Math.round(-m.f / m.a), scale: Math.round(m.a * 1000) / 1000 }
})
// the diagram's box on the screen
const box = (page) => page.locator('.bt .bpmn').first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } })
// a step's drawing on the screen, and whether all of it shows inside the diagram's box
const stepIn = (page, name) => page.evaluate((n) => {
  const b = document.querySelector('.bt .bpmn').getBoundingClientRect()
  const g = document.querySelector(`.bt .bpmn [data-testid=bpmn-task][data-task="${n}"]`)
  if (!g) return null
  const r = g.getBoundingClientRect()
  return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), whole: r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1 }
}, name)
// how far every scrolling box above the diagram (and the page) has scrolled
const scrolled = (page) => page.evaluate(() => {
  let top = window.scrollY, left = window.scrollX
  for (let n = document.querySelector('.bt .bpmn')?.parentElement; n; n = n.parentElement) { top += n.scrollTop; left += n.scrollLeft }
  return { top: Math.round(top), left: Math.round(left) }
})

// ---------- a finger (CDP — Playwright's mouse never makes pointerType 'touch'; these go through the browser's touch-action and scrolling) ----------
async function cdpOf(page) { page.cdp ||= await page.context().newCDPSession(page); return page.cdp }
const pt = (x, y, id = 1) => ({ x: Math.round(x), y: Math.round(y), id, radiusX: 4, radiusY: 4, force: 1 })
async function drag(page, from, to, steps = 14) {
  const cdp = await cdpOf(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(from.x, from.y)] })
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)] })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(250)
}
// two fingers from a · b to a2 · b2 (a pinch: apart is bigger, together smaller)
async function pinch(page, [a, b], [a2, b2], steps = 14) {
  const cdp = await cdpOf(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(a.x, a.y, 1)] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(a.x, a.y, 1), pt(b.x, b.y, 2)] })
  for (let i = 1; i <= steps; i++) {
    const k = i / steps
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(a.x + (a2.x - a.x) * k, a.y + (a2.y - a.y) * k, 1), pt(b.x + (b2.x - b.x) * k, b.y + (b2.y - b.y) * k, 2)] })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(250)
}
async function tap(page, at) {
  const cdp = await cdpOf(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(at.x, at.y)] })
  await page.waitForTimeout(40)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(300)
}
// the middle of a step's drawing on the screen
const stepAt = async (page, name) => { const r = await stepIn(page, name); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 } }
// a point in the diagram's box clear of the steps' row (the lanes' empty part: below the first lane's steps)
const emptyAt = async (page, fx = 0.5) => { const b = await box(page); return { x: b.x + b.w * fx, y: b.y + b.h * 0.5 } }
// a horizontal drag across the middle of the box, right to left (to see what is right of it)
async function dragLeft(page, px = 320) {
  const b = await box(page)
  const y = b.y + Math.min(b.h * 0.5, 200)
  await drag(page, { x: b.x + b.w * 0.75, y }, { x: b.x + b.w * 0.75 - px, y })
}

test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  await startModel()
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.BTP_API) || 9161, webFrom: Number(process.env.BTP_WEB) || 5561, graph: true, graphPort: 9166, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${MODEL_PORT}/v1`, PRO_LLM_API_KEY: 'stand-in', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'stand-in', PRO_LLM_FAST_MODEL: 'stand-in',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE,
  } })
  console.log(`[bpmn-touch] BFF ${S.apiPort} · web ${S.webPort}`)
  await cleanTenant(S.q)
  await S.q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  YOON = await S.person('pro-rt-btp-yoon@uengine.org', '윤가람')
  JEONG = await S.person('pro-rt-btp-jeong@uengine.org', '정하윤')
  for (const p of [YOON, JEONG]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=true where id=$1', [YOON.id])
  for (const [role, who] of [['설계', YOON], ['품질', JEONG]]) {
    await S.q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'*',$2,$3)`, [TENANT, role, who.id])
  }
  await S.q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now() - interval '30 days')`, [DEF, '설계 변경 요청 처리', CHANGE_DEF(), TENANT])
  const r = await S.api(YOON.token, '/ontology/classic/apply', { method: 'POST', body: { ids: [DEF] } })
  const j = await waitFor(async () => { const x = await S.api(YOON.token, `/ontology/jobs/${r.job}`); return x.status !== 'running' ? x : null }, 60_000, 'classic apply')
  expect(j.status, JSON.stringify(j)).toBe('done')
  KEY = j.detail.results[0].proc
})

test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await cleanTenant(S.q).catch(() => {})
    await S.stop()
  }
  model?.close()
})

test('F-BTP-01 태블릿 1000 — 잘린 넓은 그림을 손가락으로 옆으로 끌면 그림이 따라 움직여 뒷부분이 보이고, 안내는 「손가락으로 끌어 나머지를 봐요」', async ({ browser }) => {
  const page = await open(browser, TABLET)
  await expect(page.locator('[data-testid=bpmn-task]')).toHaveCount(9)
  // 읽히는 크기에서 앞부분만: 마지막 단계는 그림 칸 밖
  await expect(page.getByTestId('bpmn-clipped')).toBeVisible()
  expect((await stepIn(page, '고객 통보')).whole, '처음에는 「고객 통보」가 칸 밖').toBe(false)
  await shot(page, 'btp-01-1000-start')
  const v0 = await view(page), s0 = await scrolled(page)
  await dragLeft(page, 320)
  const v1 = await view(page)
  // 손가락이 왼쪽으로 320px → 그림도 왼쪽으로 320px(화면 px = 그림 단위 × 배율), 위아래 · 배율은 그대로
  expect(Math.round((v1.x - v0.x) * v1.scale), `옆으로 끈 만큼 그림이 움직임 ${JSON.stringify({ v0, v1 })}`).toBeGreaterThan(280)
  expect(v1.y, '보통 보기에서는 위아래로 움직이지 않음').toBe(v0.y)
  expect(v1.scale).toBe(v0.scale)
  expect(await scrolled(page), '페이지는 그대로').toEqual(s0)
  // 터치 화면의 안내는 실제 동작대로
  await expect(page.getByTestId('bpmn-clipped')).toHaveText('손가락으로 끌어 나머지를 봐요')
  // 끝까지 끌면 마지막 단계가 보인다
  for (let i = 0; i < 6 && !(await stepIn(page, '고객 통보')).whole; i++) await dragLeft(page, 300)
  expect((await stepIn(page, '고객 통보')).whole, '끌어서 「고객 통보」까지 보임').toBe(true)
  await shot(page, 'btp-01-1000-dragged')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-02 태블릿 1000 — 그림 위에서 위아래로 끌면 그림은 그대로이고 화면이 스크롤된다(보통 보기)', async ({ browser }) => {
  // (높이 580: 머리 · 도구 줄 · 지도 칸(최소 360)이 한 화면에 다 들어가지 않아 화면이 스크롤된다 — 560 이하는 휴대폰 배치)
  const page = await open(browser, { ...TABLET, viewport: { width: 1000, height: 580 } })
  const room = await page.locator('.pmap > .content').evaluate((el) => el.scrollHeight - el.clientHeight)
  expect(room, '이 창에서는 화면이 스크롤될 수 있음').toBeGreaterThan(30)
  const v0 = await view(page), s0 = await scrolled(page)
  const at = await emptyAt(page, 0.6)
  await drag(page, at, { x: at.x, y: at.y - 160 })
  const v1 = await view(page), s1 = await scrolled(page)
  expect(v1, '위아래로 끌어도 그림은 그대로').toEqual(v0)
  expect(s1.top - s0.top, `화면이 아래로 내려감 ${JSON.stringify({ s0, s1, room })}`).toBeGreaterThan(Math.min(40, room - 5))
  await shot(page, 'btp-02-1000-scrolled')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-03 휴대폰 390 — 작은 그림도 옆으로 끌면 움직이고, 위아래로 밀면 레인 목록이 있는 탭이 스크롤된다', async ({ browser }) => {
  const page = await open(browser, PHONE)
  await expect(page.getByTestId('onto-bpmn-lanes')).toBeVisible()
  const v0 = await view(page), s0 = await scrolled(page)
  const b = await box(page)
  const y = b.y + b.h * 0.55
  await drag(page, { x: b.x + b.w * 0.8, y }, { x: b.x + b.w * 0.8 - 160, y })
  const v1 = await view(page)
  expect(Math.round((v1.x - v0.x) * v1.scale), `옆으로 끈 만큼 그림이 움직임 ${JSON.stringify({ v0, v1 })}`).toBeGreaterThan(130)
  expect(v1.y).toBe(v0.y)
  expect(await scrolled(page), '옆으로 끌 때 화면은 그대로').toEqual(s0)
  await shot(page, 'btp-03-390-dragged')
  // 위아래로 밀면 그림이 아니라 탭(레인 목록)이 스크롤
  await drag(page, { x: b.x + b.w * 0.5, y: b.y + b.h * 0.6 }, { x: b.x + b.w * 0.5, y: b.y + b.h * 0.6 - 150 })
  const v2 = await view(page), s2 = await scrolled(page)
  expect(v2, '위아래로 밀어도 그림은 그대로').toEqual(v1)
  expect(s2.top - s0.top, `탭이 아래로 스크롤됨 ${JSON.stringify({ s0, s2 })}`).toBeGreaterThan(40)
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-04 전체 화면(태블릿 1000) — 위아래 · 옆 모두 그림이 움직이고, 두 손가락으로 손가락 가운데를 중심으로 확대 · 축소, 「맞춤」은 전체', async ({ browser }) => {
  const page = await open(browser, TABLET)
  await page.getByTestId('onto-bpmn-fullscreen').click()
  await expect(page.getByTestId('onto-bpmn-fullscreen')).toContainText('나가기')
  await page.waitForTimeout(800)
  await calm(page)
  const s0 = await scrolled(page)
  // 한 손가락: 왼쪽 위로 끌면 그림도 왼쪽 위로
  const v0 = await view(page)
  const at = await emptyAt(page, 0.6)
  await drag(page, at, { x: at.x - 240, y: at.y - 120 })
  const v1 = await view(page)
  expect(Math.round((v1.x - v0.x) * v1.scale), `옆 ${JSON.stringify({ v0, v1 })}`).toBeGreaterThan(200)
  expect(Math.round((v1.y - v0.y) * v1.scale), `위아래 ${JSON.stringify({ v0, v1 })}`).toBeGreaterThan(90)
  expect(await scrolled(page), '화면은 그대로').toEqual(s0)
  // 두 손가락 벌리기: 배율이 커지고, 손가락 가운데의 그림 자리는 그대로
  const b = await box(page)
  const c = { x: b.x + b.w * 0.5, y: b.y + b.h * 0.5 }
  const under = (v) => ({ x: v.x + (c.x - b.x) / v.scale, y: v.y + (c.y - b.y) / v.scale })
  const before = await view(page)
  await pinch(page, [{ x: c.x - 60, y: c.y }, { x: c.x + 60, y: c.y }], [{ x: c.x - 150, y: c.y }, { x: c.x + 150, y: c.y }])
  const zin = await view(page)
  expect(zin.scale / before.scale, `벌리면 확대 ${JSON.stringify({ before, zin })}`).toBeGreaterThan(1.8)
  const u0 = under(before), u1 = under(zin)
  expect(Math.abs(u1.x - u0.x) + Math.abs(u1.y - u0.y), `손가락 가운데의 그림 자리 ${JSON.stringify({ u0, u1 })}`).toBeLessThan(12)
  await shot(page, 'btp-04-1000-full-pinched')
  // 오므리기: 배율이 작아짐
  await pinch(page, [{ x: c.x - 160, y: c.y }, { x: c.x + 160, y: c.y }], [{ x: c.x - 50, y: c.y }, { x: c.x + 50, y: c.y }])
  const zout = await view(page)
  expect(zout.scale, `오므리면 축소 ${JSON.stringify({ zin, zout })}`).toBeLessThan(zin.scale * 0.5)
  expect(await scrolled(page), '핀치에도 화면(페이지)은 그대로').toEqual(s0)
  // 「맞춤」: 9단계가 모두 칸 안
  await page.getByTestId('bpmn-fit').click()
  await page.waitForTimeout(300)
  for (const n of ['변경 요청 접수', '설계 리뷰', '고객 통보']) expect((await stepIn(page, n)).whole, `맞춤 뒤 「${n}」 보임`).toBe(true)
  await shot(page, 'btp-04-1000-full-fit')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-05 누르기는 그대로 — 단계를 누르면 단계 패널, 레인을 누르면 레인 시트(보통 보기 · 전체 화면), 단계에서 시작해 끈 것은 누른 것이 아님', async ({ browser }) => {
  const page = await open(browser, TABLET)
  const panel = page.getByTestId('onto-task-panel')
  // 단계에서 시작해 옆으로 끌기: 그림만 움직이고 패널은 열리지 않음
  const v0 = await view(page)
  const st = await stepAt(page, '영향 검토')
  await drag(page, st, { x: st.x - 200, y: st.y })
  expect((await view(page)).x, '단계에서 시작해 끈 것도 그림을 옮김').toBeGreaterThan(v0.x)
  await page.waitForTimeout(400)
  await expect(panel, '끈 것은 누른 것이 아님').toHaveCount(0)
  // 누르기 → 그 단계의 패널(오른쪽 패널의 제목)
  const title = page.locator('aside.side header .tt')
  await tap(page, await stepAt(page, '영향 검토'))
  await expect(panel).toBeVisible()
  await expect(title).toContainText('영향 검토')
  await shot(page, 'btp-05-1000-step-tap')
  await page.locator('aside.side header .x').click()
  await expect(panel).toHaveCount(0)
  // 레인 머리를 누르기 → 레인 시트
  const lane = page.locator('[data-testid=bpmn-lane][data-role="품질"]')
  const lb = await lane.evaluate((g) => { const r = g.getBoundingClientRect(); return { x: r.left + 14, y: r.top + r.height / 2 } })
  await tap(page, lb)
  await expect(page.locator('[data-testid=onto-lane-sheet][data-role="품질"]')).toBeVisible()
  await page.locator('aside.side header .x').click()
  await expect(page.getByTestId('onto-lane-sheet')).toHaveCount(0)
  // 전체 화면에서도 누르면 단계 패널
  await page.getByTestId('onto-bpmn-fullscreen').click()
  await page.waitForTimeout(800)
  await calm(page)
  await tap(page, await stepAt(page, '반영 여부 결정'))
  await expect(panel).toBeVisible()
  await expect(title).toContainText('반영 여부 결정')
  await shot(page, 'btp-05-1000-full-step-tap')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-06 휴대폰 390 전체 화면 — 두 손가락으로 확대한 뒤 위아래 · 옆으로 끌어 본다', async ({ browser }) => {
  const page = await open(browser, PHONE)
  await page.getByTestId('onto-bpmn-fullscreen').click()
  await expect(page.getByTestId('onto-bpmn-fullscreen')).toContainText('나가기')
  await page.waitForTimeout(800)
  await calm(page)
  const b = await box(page)
  const c = { x: b.x + b.w * 0.5, y: b.y + b.h * 0.5 }
  const v0 = await view(page)
  await pinch(page, [{ x: c.x - 40, y: c.y }, { x: c.x + 40, y: c.y }], [{ x: c.x - 130, y: c.y }, { x: c.x + 130, y: c.y }])
  const v1 = await view(page)
  expect(v1.scale / v0.scale, `확대 ${JSON.stringify({ v0, v1 })}`).toBeGreaterThan(2.2)
  const s0 = await scrolled(page)
  await drag(page, { x: c.x + 80, y: c.y + 60 }, { x: c.x - 80, y: c.y - 60 })
  const v2 = await view(page)
  expect(Math.round((v2.x - v1.x) * v2.scale), `옆 ${JSON.stringify({ v1, v2 })}`).toBeGreaterThan(130)
  expect(Math.round((v2.y - v1.y) * v2.scale), `위아래 ${JSON.stringify({ v1, v2 })}`).toBeGreaterThan(90)
  expect(await scrolled(page), '그림 위에서 끈 것은 화면을 움직이지 않음').toEqual(s0)
  await shot(page, 'btp-06-390-full-pinched')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-07 마우스(1280)는 그대로 — 안내는 「끌거나 스크롤해서 나머지를 봐요」, 마우스로 끌면 지금처럼 움직인다', async ({ browser }) => {
  const page = await open(browser, WIDE)
  await expect(page.getByTestId('bpmn-clipped')).toHaveText('끌거나 스크롤해서 나머지를 봐요')
  const v0 = await view(page)
  const b = await box(page)
  const y = b.y + b.h * 0.5
  await page.mouse.move(b.x + b.w * 0.7, y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + b.w * 0.7 - i * 30, y + i * 6)
  await page.mouse.up()
  const v1 = await view(page)
  expect(Math.round((v1.x - v0.x) * v1.scale), `마우스로 끈 만큼(옆) ${JSON.stringify({ v0, v1 })}`).toBeGreaterThan(250)
  // (마우스가 아래로 60px → 그림도 아래로: 보이는 곳의 y 는 줄어든다)
  expect(Math.round((v0.y - v1.y) * v1.scale), `마우스는 위아래로도 움직임(그대로) ${JSON.stringify({ v0, v1 })}`).toBeGreaterThan(40)
  await shot(page, 'btp-07-1280-mouse')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-08 밤 테마(태블릿 1000) — 끈 뒤의 화면', async ({ browser }) => {
  const page = await open(browser, TABLET, { theme: 'dark' })
  const v0 = await view(page)
  await dragLeft(page, 360)
  expect((await view(page)).x).toBeGreaterThan(v0.x)
  await shot(page, 'btp-08-1000-dark-dragged')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-BTP-09 (확인만) 「지도」 탭 그림을 손가락으로 옆으로 밀면 움직이는지', async ({ browser }) => {
  const page = await open(browser, TABLET)
  await page.getByTestId('onto-view-map').click()
  const vp = page.locator('.vp').first()
  await expect(vp).toBeVisible()
  await page.waitForTimeout(1200)
  const m0 = await vp.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop, sw: el.scrollWidth, cw: el.clientWidth }))
  const r = await vp.boundingBox()
  await drag(page, { x: r.x + r.width * 0.75, y: r.y + r.height * 0.5 }, { x: r.x + r.width * 0.75 - 260, y: r.y + r.height * 0.5 })
  const m1 = await vp.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop, sw: el.scrollWidth, cw: el.clientWidth }))
  const out = { before: m0, after: m1, wider: m0.sw > m0.cw + 4, moved: m1.left - m0.left }
  console.log(`[bpmn-touch] 지도 탭 옆으로 밀기: ${JSON.stringify(out)}`)
  fs.writeFileSync(path.join(SHOTS, 'btp-09-map-tab-check.txt'), `${JSON.stringify(out, null, 2)}\n`)
  // 지도가 칸보다 넓으면 밀어서 움직여야 한다(넓지 않으면 움직일 것이 없다 — 기록만)
  if (out.wider) expect(out.moved, '지도가 칸보다 넓으면 손가락으로 옆으로 밀림').toBeGreaterThan(100)
  await shot(page, 'btp-09-1000-map-tab')
  expect(page.errors).toEqual([])
  await page.context().close()
})

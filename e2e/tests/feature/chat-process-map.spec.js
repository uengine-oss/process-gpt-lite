// A process started from a chat or a project comes from the company process map, not from Classic definitions (server lib/agent.js
// mapProcessTurn · Message.vue's map catalog — 2026-12-01 사용자 「… 지금 우리가 프로세스 지도가 프로세스를 실행한 원천이기 때문에 이 부분이 어떻게
// 바뀌어야 될 것 같아. 클래식 프로세스 정의를 시작하는 기능은 Lite에서는 의미가 없어...」). The card is the one the server posts (seeded here — no model):
//   F-CPM-01 the map's processes, each one tap from a start request, 「지도」 to its place on the map; 390px without going sideways
//   F-CPM-02 a Classic list keeps its names, never an untranslated key (process.description)
// It starts its own stack (lib/localStack.js: tenant chatproc-ui, free ports from 8975 · 5375). Fictional person: 윤서아.
//   cd e2e && npx playwright test --project=feature tests/feature/chat-process-map.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/chat-process-map/e2e/results')
const DESK = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
let S, P, tid

const MAP = { map: true, total: 3, items: [
  { key: 'said:3125e8b69c', name: '문서중앙화 신규 요구 반영', description: '고객사 신규 요구를 제품에 반영할지 정한다', status: 'suggested', steps: 8 },
  { key: 'said:a7a5c4304f', name: '보안패치 대응', description: '', status: 'suggested', steps: 5 },
  { key: 'map:quote', name: '견적 요청 처리', description: '', status: 'adopted', steps: 2 },
] }

async function page(browser, opts) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(P.session))
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
async function shot(p, name) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)

test.beforeAll(async () => {
  test.setTimeout(240_000)
  S = await startStack({ tenant: 'chatproc-ui', apiFrom: 8975, webFrom: 5375, env: {
    PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE,
    PRO_LLM_BASE_URL: NOWHERE, PRO_JUDGE_LLM: '0' } })
  P = await S.person('pro-rt-chatproc-ui-a@uengine.org', '윤서아')
  await S.join(P)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  await S.q(`delete from pro_threads where user_id=$1`, [P.id])
  const [t] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id`, [P.id, '보안사업부 시연'])
  tid = t.id
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2)`, [tid, { text: '어떤 프로세스가 있어?' }])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','catalog',$2)`, [tid, MAP])
})
test.afterAll(async () => { await S?.stop() })

test('F-CPM-01 지도의 프로세스 목록: 누르면 그 프로세스 한 건 시작을 요청하고, 「지도」는 지도의 그 프로세스로 — 휴대폰(390px)도 옆으로 넘치지 않는다', async ({ browser }) => {
  const p = await page(browser, DESK)
  await p.goto(`/projects/${tid}`)
  const card = p.locator('[data-test=map-catalog]').last()
  await expect(card).toBeVisible({ timeout: 20000 })
  await expect(card.locator('.lh')).toHaveText('회사 프로세스 지도의 프로세스 3개')
  await expect(card.locator('[data-test=map-catalog-start]')).toHaveCount(3)
  await expect(card.locator('[data-test=map-catalog-start]').first()).toContainText('문서중앙화 신규 요구 반영')
  await expect(card.locator('[data-test=map-catalog-start]').first()).toContainText('제안 · 일 8개 · 고객사 신규 요구를 제품에 반영할지 정한다')
  await expect(card.locator('[data-test=map-catalog-start]').nth(2)).toContainText('자동 · 일 2개')
  await card.scrollIntoViewIfNeeded()
  await shot(p, 'cpm01-desk-catalog')
  // 「지도」: the map with that process
  await card.locator('[data-test=map-catalog-map]').first().click()
  await expect(p).toHaveURL(/\/process-map\?proc=said%3A3125e8b69c$/)
  // a tap: the start request goes into the chat as the person's own words (the start card follows from the server)
  await p.goto(`/projects/${tid}`)
  await p.locator('[data-test=map-catalog] [data-test=map-catalog-start]').first().click()
  const said = "'문서중앙화 신규 요구 반영' 프로세스 한 건 시작해 줘"
  await expect.poll(async () => (await S.q(`select 1 from pro_messages where thread_id=$1 and role='user' and content->>'text'=$2`, [tid, said])).length, { timeout: 15000 }).toBe(1)
  expect(p.errors).toEqual([])
  const ph = await page(browser, PHONE)
  await ph.goto(`/projects/${tid}`)
  const pc = ph.locator('[data-test=map-catalog]').last()
  await expect(pc).toBeVisible({ timeout: 20000 })
  await pc.scrollIntoViewIfNeeded()
  expect(await noOverflow(ph)).toBe(true)
  const [row, go] = await Promise.all([pc.locator('.li-row').first().boundingBox(), pc.locator('[data-test=map-catalog-map]').first().boundingBox()])
  expect(go.x + go.width).toBeLessThanOrEqual(row.x + row.width + 1)
  await shot(ph, 'cpm01-phone-catalog')
})

test('F-CPM-02 Classic 정의 목록(지도가 없는 설치)은 설명이 번역 키(process.description)뿐이면 보이지 않는다', async ({ browser }) => {
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','catalog',$2)`, [tid, { items: [
    { id: 'd1', name: '배당금 지급 프로세스', description: 'process.description' }, { id: 'd2', name: '보험 가입 프로세스', description: '가입 신청부터 승인까지' }] }])
  const p = await page(browser, DESK)
  await p.goto(`/projects/${tid}`)
  const card = p.locator('.list.glass', { hasText: '시작할 수 있는 프로세스 2개' }).last()
  await expect(card).toBeVisible({ timeout: 20000 })
  await expect(card).not.toContainText('process.description')
  await expect(card).toContainText('가입 신청부터 승인까지')
})

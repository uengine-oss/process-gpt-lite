// 프로젝트 안의 일이 프로세스 지도의 「새로 발견」으로(2026-12-04 녹화 지적 8 — 「우리 프로세스 지도에 이것들이 기본적으로 추천으로 들어올 수 있는
// 상황이 된 거지. 여기에 새로 발견된 프로세스라고 해서 뭔가 뉴 해가지고 나오고, 계약처리 프로세스가 보입니다」 · 「여기 프로젝트에서 직접 이 내용을
// 프로세스 마이닝으로 전달, 이렇게 말로 우리가 전달할 수도 있겠지」).
//   F-MN-01 지도: 최근 2주 안에 제안이 된 프로세스 중 열어 보지 않은 것은 칩에 「새로 발견」, 머리에 「새로 발견 N」(누르면 하나씩 연다), 출처 한 줄에
//           「프로젝트 N건」, 프로젝트에서 보낸 것은 띠 「프로젝트에서」 — 연 것은 다음 방문에 표시가 없다, 휴대폰(390px)도 옆으로 넘치지 않는다
//   F-MN-02 프로젝트 방의 카드: 「프로젝트에서 새 프로세스」 · 이름(모델이 지은 것) · 보낸 흐름 그림 · 「프로세스 지도의 「새로 발견」에서 볼 수 있어요」 ·
//           「새로 발견에서 보기」 → 그 프로세스의 지도
// 지도는 개발 서버의 가짜 응답(?mock=fresh — src/components/ontology/mock.js)으로, 카드는 서버가 올리는 그대로 심어 둔다(모델 없음 — 서버 쪽은
// server/test/projectMining*.test.js). 자기 스택(lib/localStack.js: 테넌트 projmining-ui, 포트 8793 · 5193 부터). 가상 인물: 한서윤, 가상 회사 가람컨설팅.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-mining.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/mining-suggestion/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
let S, P, tid

async function page(browser, opts, ctxOf = null) {
  const ctx = ctxOf || await browser.newContext({ ...opts, baseURL: S.web })
  if (!ctxOf) await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(P.session))
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
async function shot(p, name) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const chip = (p, name) => p.locator('[data-testid=onto-proc-chip]', { hasText: name })

// the card the server leaves once the project's process is on the map (server lib/projectMining.js sendByWords)
const KEY = 'said:project-3f2a9c1d7e'
const step = (key, role) => ({ key, role, n: 0, origin: null, said: true, decided: true, unseen: true })
const way = (from, to) => ({ from, to, n: 0, p: 0, decided: true, unseen: true })
const CARD = {
  state: 'applied', from: 'project', words: '이 프로젝트 내용을 프로세스 지도로 보내 줘', proc: null, project: { id: '', title: '가람컨설팅 계약' },
  plan: { scope: 'new', name: '계약 처리', ops: [{ op: 'new_process', label: '새 프로세스 「계약 처리」' }], canApply: true,
    after: { tasks: [step('계약 요청 확인', '영업'), step('계약서 초안 작성', '에이전트'), step('계약 조건 검토', '법무'), step('계약서 발송', '영업')],
      edges: [way('계약 요청 확인', '계약서 초안 작성'), way('계약서 초안 작성', '계약 조건 검토'), way('계약 조건 검토', '계약서 발송'), way('계약서 발송', '__end__')], entries: ['계약 요청 확인'] } },
  applied: { proc: { key: KEY, name: '계약 처리' }, applied: [{ id: 'c1', op: 'new_process', label: '새 프로세스 「계약 처리」' }], said: true, suggested: true },
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  S = await startStack({ tenant: 'projmining-ui', apiFrom: 8793, webFrom: 5193, env: {
    PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE,
    PRO_LLM_BASE_URL: NOWHERE, PRO_JUDGE_LLM: '0' } })
  P = await S.person('pro-projmining-han@uengine.org', '한서윤')
  await S.join(P)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  await S.q(`delete from pro_threads where user_id=$1`, [P.id])
  const [t] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id`, [P.id, '가람컨설팅 계약'])
  tid = t.id
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2)`, [tid, { text: '이 프로젝트 내용을 프로세스 지도로 보내 줘' }])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','text',$2)`, [tid, { text: '이 프로젝트에서 한 일을 프로세스 지도로 보내 볼게요.' }])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','onto-edit',$2)`, [tid, { ...CARD, project: { id: tid, title: '가람컨설팅 계약' } }])
})
test.afterAll(async () => {
  if (S && P) {
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1`, [P.id]).catch(() => {})
  }
  await S?.stop()
})

test('F-MN-01 지도의 「새로 발견」: 칩 표시 · 머리의 「새로 발견 N」 · 출처의 「프로젝트 N건」, 연 것은 다음 방문에 없다 — 휴대폰도 넘치지 않는다', async ({ browser }) => {
  const ctx = await browser.newContext({ ...DESK, baseURL: S.web })
  await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(P.session))
  const p = await page(browser, DESK, ctx)
  await p.goto('/process-map?mock=fresh')
  const head = p.locator('[data-testid=onto-new-found]')
  await expect(head).toBeVisible({ timeout: 20000 })
  await expect(head).toHaveText('새로 발견 2 ›')
  await expect(head).toHaveAttribute('data-count', '2')
  await expect(p.locator('.src')).toContainText('프로젝트 6건')
  // the project's process: first of the flows, its band 「프로젝트에서」, the badge; the long-known ones have none
  const first = p.locator('[data-testid=onto-proc-chip]').first()
  await expect(first).toContainText('계약 처리')
  await expect(first.locator('[data-testid=onto-proc-new]')).toHaveText('새로 발견')
  await expect(first.locator('.band')).toHaveText('프로젝트에서')
  await expect(chip(p, '세금계산서 · 정산').locator('[data-testid=onto-proc-new]')).toBeVisible()
  await expect(chip(p, '설계 제안 · 견적').locator('[data-testid=onto-proc-new]')).toHaveCount(0)
  await expect(p.locator('[data-testid=onto-proc-new]')).toHaveCount(2)
  await expect(p).toHaveURL(/proc=said(:|%3A)project-mock0001/)
  await shot(p, 'mn01-desk-new')
  // 「새로 발견 N」: one by one — the one pressed is opened (its badge goes), the count goes down, then the next
  await head.click()
  await expect(chip(p, '계약 처리').locator('[data-testid=onto-proc-new]')).toHaveCount(0)
  await expect(head).toHaveText('새로 발견 1 ›')
  await head.click()
  await expect(p).toHaveURL(/proc=proc(:|%3A)/)
  await expect(chip(p, '세금계산서 · 정산')).toHaveClass(/\bon\b/)
  await expect(head).toHaveCount(0)
  await expect(p.locator('[data-testid=onto-proc-new]')).toHaveCount(0)
  await shot(p, 'mn01-desk-opened')
  // the next visit (this device, this person): nothing new
  await p.goto('/process-map?mock=fresh')
  await expect(p.locator('[data-testid=onto-proc-chip]').first()).toBeVisible({ timeout: 20000 })
  await expect(p.locator('[data-testid=onto-new-found]')).toHaveCount(0)
  await expect(p.locator('[data-testid=onto-proc-new]')).toHaveCount(0)
  const seen = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('onto.seen.')).map((k) => JSON.parse(localStorage.getItem(k))))
  expect(seen).toHaveLength(1)
  expect(seen[0]).toEqual(expect.arrayContaining(['said:project-mock0001']))
  expect(p.errors).toEqual([])
  await ctx.close()
  // the phone: the same, nothing going sideways
  const ph = await page(browser, PHONE)
  await ph.goto('/process-map?mock=fresh')
  await expect(ph.locator('[data-testid=onto-new-found]')).toBeVisible({ timeout: 20000 })
  await expect(ph.locator('[data-testid=onto-proc-new]').first()).toBeVisible()
  expect(await noOverflow(ph)).toBe(true)
  await shot(ph, 'mn01-phone-new')
})

test('F-MN-02 프로젝트 방의 카드: 프로젝트에서 새 프로세스 · 보낸 흐름 · 「새로 발견」에서 보기 → 그 프로세스의 지도', async ({ browser }) => {
  const p = await page(browser, DESK)
  await p.goto(`/projects/${tid}`)
  const card = p.locator('[data-testid=onto-edit-card]').last()
  await expect(card).toBeVisible({ timeout: 20000 })
  await expect(card).toHaveAttribute('data-state', 'applied')
  await expect(card.locator('.hd .badge')).toHaveText('프로젝트에서 새 프로세스')
  await expect(card.locator('.hd .nm')).toHaveText('계약 처리')
  await expect(card.locator('[data-testid=onto-edit-applied]')).toHaveText('프로세스 지도에 제안으로 넣었어요')
  await expect(card.locator('[data-testid=onto-edit-where]')).toHaveText('프로세스 지도의 「새로 발견」에서 볼 수 있어요')
  await expect(card.locator('[data-testid=onto-edit-map]')).toBeVisible()
  await expect(card.locator('[data-testid=onto-edit-map]')).toContainText('계약 조건 검토')
  await card.scrollIntoViewIfNeeded()
  await shot(p, 'mn02-desk-card')
  await card.locator('[data-testid=onto-edit-open]').click()
  await expect(p).toHaveURL(/\/process-map\?proc=said(:|%3A)project-3f2a9c1d7e$/)
  expect(p.errors).toEqual([])
  const ph = await page(browser, PHONE)
  await ph.goto(`/projects/${tid}`)
  const pc = ph.locator('[data-testid=onto-edit-card]').last()
  await expect(pc).toBeVisible({ timeout: 20000 })
  await pc.scrollIntoViewIfNeeded()
  expect(await noOverflow(ph)).toBe(true)
  await shot(ph, 'mn02-phone-card')
})

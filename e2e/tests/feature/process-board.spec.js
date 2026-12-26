// 프로세스 보드 — 등록된 프로세스 정의의 건을 단계별로: 병목 · 진행 상태 · 단계별 일괄 처리(change process-kanban-sales-example, 설계
// openspec/changes/process-kanban-sales-example/design.md, 서버 server/lib/boards/* · routes/boards.js, 화면 src/views/BoardView.vue).
// PO 12-20: 실행은 기존 엔진 그대로 — 신청은 기존 프로세스 시작, 단계 진행은 기존 할 일 제출, 카드는 기존 인스턴스 화면.
// 지어낸 회사 「가나소프트(가상)」: 정하윤(관리자 · 영업 팀장) · 윤가람(영업 담당) · 도윤서(프리세일즈) · 문태오(보안 담당) · 한지우(마케팅).
// 「영업 관리(가상)」 정의와 그 가상 인스턴스 10건은 server/scripts/salesBoardDemo.mjs 가 엔진이 남겼을 모양 그대로 넣는다.
//   F-PB-01 (PC 1280 · 밝게) 회사 프로세스 지도의 「영업 관리(가상)」 → 「보드」 → 지도 프로세스의 보드(change process-board-map-bpmn D3) → 「옮겨 온
//           Process GPT 정의의 보드」 → 그 정의의 보드: 열 = 단계, 병목(계약 승인 4건) 강조, 병렬 건은 두 열
//   F-PB-02 (PC) 거르기 — 단계 · 담당 · 찾는 말 · 상태
//   F-PB-03 (PC) 정하윤이 계약 승인 열에서 일괄 처리 — 3건을 골라 승인 → 건마다 「처리됨」 → 엔진이 계약 체결로 옮김(병목이 풀림)
//   F-PB-04 (PC) 카드를 누르면 그 열의 단계로 지금 단계 업무 화면(change process-board-first-workitem-view — 「건 전체 보기」가 기존 인스턴스 화면)
//   F-PB-05 (PC) 윤가람의 「＋ 신규」 — 정의의 첫 단계 양식(채팅의 시작 양식 FormCard 그대로) → 기존 프로세스 시작 → 상담 · 요구 파악에 새 카드
//   F-PB-06 (휴대폰 390 · 어둡게 · PC 어둡게 · 영어) 열을 옆으로 넘기는 보드 · 넘침 없음
// 자기 스택(lib/localStack.js — 회사 process-board-ui, 회사 그래프는 메모리 대역)과 엔진 대역(lib/fakeCompletion.js — 개발 맥에는 이 회사의 엔진이
// 없다: 시작 · 제출을 받아 다음 단계로, 병렬 · 갈림길 포함)을 띄우고 지운다. 실제 모델 · 공용 서비스는 부르지 않는다.
//   cd e2e && NODE_PATH=<word-extractor 가 든 server/node_modules> ~/.claude/tools/lite/reclock.sh run process-board -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/process-board.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'e2e/test-results/shots/process-kanban-sales-example')
const WIDE = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'process-board-ui'
const MAPKEY = 'said:sales-demo'
const SD = await import(path.join(REPO, 'server/scripts/salesBoardDemo.mjs'))

let S, FC, HAYUN, GARAM, YUNSEO, TAEO, JIWOO
const CAST = () => [HAYUN, GARAM, YUNSEO, TAEO, JIWOO].filter(Boolean)
test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  // the engine stand-in reads and writes the same database as the stack
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg')
  const { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 })
  FC = await startFakeCompletion({ q: async (t, p) => (await db.query(t, p)).rows })
  FC.db = db
  S = await startStack({ tenant: TENANT, apiFrom: 9431, webFrom: 5831, graph: true, graphPort: 9196, env: {
    PRO_COMPLETION_URL: FC.url, PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_TEAM_ASSIST: '0',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE,
    PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  console.log(`[process-board] BFF ${S.apiPort} · web ${S.webPort} · engine stand-in ${FC.port}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  HAYUN = await again(() => S.person('pro-rt-process-kanban-sales-example-a@uengine.org', '정하윤'))
  GARAM = await again(() => S.person('pro-rt-process-kanban-sales-example-b@uengine.org', '윤가람'))
  YUNSEO = await again(() => S.person('pro-rt-process-kanban-sales-example-c@uengine.org', '도윤서'))
  TAEO = await again(() => S.person('pro-rt-process-kanban-sales-example-d@uengine.org', '문태오'))
  JIWOO = await again(() => S.person('pro-rt-process-kanban-sales-example-e@uengine.org', '한지우'))
  for (const p of CAST()) { await again(() => S.join(p)); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=(id=$1) where tenant_id=$2 and id = any($3::uuid[])', [HAYUN.id, TENANT, CAST().map((p) => p.id)])
  // the company's role holders (설정 › 팀 · 역할) — the engine gives each new step to its role's person
  for (const [role, p] of [['영업 담당', GARAM], ['프리세일즈', YUNSEO], ['보안 담당', TAEO], ['영업 팀장', HAYUN]]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  await SD.removeSales(S.q, TENANT)
  await SD.seedSalesDefinition(S.q, TENANT)
  await SD.seedSalesInstances(S.q, TENANT, { sales: GARAM.id, presales: YUNSEO.id, security: TAEO.id, lead: HAYUN.id })
  // the map's 「영업 관리(가상)」 is that definition moved over (process-map-formal — the link a board follows)
  const steps = SD.DEFINITION.activities.map((a) => [a.name, a.role])
  await S.graph.seed({
    tasks: steps.map(([key, role], i) => ({ key, role, n: 12, entry_share: i ? 0 : 1 })),
    processes: [{ key: MAPKEY, name: '영업 관리(가상)', tasks: steps.map(([k]) => k), entries: [steps[0][0]], status: 'adopted', cases: 12, band: 'said' }],
    next: [...steps.slice(1).map(([k], i) => ({ from: steps[i][0], to: k, p: 1, n: 12 })), { from: steps.at(-1)[0], to: '__end__', p: 1, n: 12 }],
  })
  await S.q(`insert into pro_def_links (tenant_id, proc_def_id, proc_key, def_hash) values ($1,$2,$3,'e2e') on conflict (tenant_id, proc_def_id) do update set proc_key=excluded.proc_key, state='linked'`, [TENANT, SD.PID, MAPKEY])
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await SD.removeSales(S.q, TENANT).catch(() => {})
    for (const sql of ['delete from pro_def_links where tenant_id=$1', 'delete from notifications where tenant_id=$1', 'delete from pro_role_assignments where tenant_id=$1', 'delete from pro_team_members where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
    for (const p of CAST()) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    }
    await S.stop()
  }
  if (FC) { await FC.close(); await FC.db.end().catch(() => {}) }
})

async function open(browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  if (url) await p.goto(url)
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 2000))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const col = (p, k) => p.locator(`section.col[data-col="${k}"]`)
const cards = (p, k) => col(p, k).locator('[data-testid="board-card-item"]:not([data-shadow])')

test('F-PB-01 프로세스 지도 → 보드 — 병목 · 병렬', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/process-map?proc=${encodeURIComponent(MAPKEY)}`)
  await expect(p.getByTestId('onto-board-button')).toBeVisible({ timeout: 30_000 })
  await shot(p, 'pb01-map-1280')
  await p.getByTestId('onto-board-button').click()
  // the map's own board (change process-board-map-bpmn D3 — read from the map's definition when looked at; no case of its own yet: its
  // first step and 「완료」 — a process made by words has only the ways a person said, none in this stand-in), and from there the board of
  // the Process GPT definition it was moved from
  await expect(p.getByTestId('board')).toHaveAttribute('data-kind', 'map', { timeout: 20_000 })
  expect(p.url()).toContain(`/boards/map/${encodeURIComponent(MAPKEY)}`)
  await expect(p.locator('section.col .sn').first()).toHaveText('리드 접수')
  await expect(p.locator('section.col .sn').last()).toHaveText('완료')
  await expect(p.locator('[data-testid="board-card-item"]')).toHaveCount(0)
  await expect(p.getByTestId('board-linked-def')).toContainText('영업 관리(가상)')
  await p.getByTestId('board-linked-def').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-kind', 'def', { timeout: 20_000 })
  expect(p.url()).toContain(`/boards/${SD.PID}`)
  await expect(p.locator('section.col')).toHaveCount(8)
  // the bottleneck: four waiting for the contract approval
  await expect(col(p, 'a_approve')).toHaveClass(/neck/)
  await expect(col(p, 'a_approve').getByTestId('board-neck')).toHaveText('병목')
  await expect(cards(p, 'a_approve')).toHaveCount(4)
  await expect(p.getByTestId('board-summary')).toContainText('병목은 계약 승인 — 4건')
  await expect(p.getByTestId('board-summary')).toContainText('가장 오래 3일 2시간')
  // in the parallel part: the card in 제안 · 데모, its shadow in 보안 검토
  const daon = col(p, 'a_demo').getByTestId('board-card-item').filter({ hasText: '다온물류' })
  await expect(daon.getByTestId('board-parallel')).toHaveText('함께 진행 중: 보안 검토')
  await expect(col(p, 'a_security').locator('[data-shadow="1"]').filter({ hasText: '다온물류' })).toBeVisible()
  await expect(cards(p, 'a_security')).toHaveCount(1)
  await expect(col(p, '__done').getByTestId('board-card-item')).toHaveCount(1)
  await shot(p, 'pb01-board-1280')
  expect(p.errors).toEqual([])
})

test('F-PB-02 거르기 — 단계 · 담당 · 찾는 말 · 상태', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/boards/${SD.PID}`)
  await expect(p.getByTestId('board')).toBeVisible()
  await p.getByTestId('board-filter-stage').selectOption('a_security')
  await expect(p.locator('[data-testid="board-card-item"]:not([data-shadow])')).toHaveCount(2)
  await expect(p.getByTestId('board-summary')).toContainText('거른 결과 2/10건')
  await p.getByTestId('board-filter-stage').selectOption('')
  await p.getByTestId('board-filter-owner').selectOption({ label: '도윤서' })
  await expect(p.locator('[data-testid="board-card-item"]:not([data-shadow])')).toHaveCount(1)
  await p.getByTestId('board-filter-owner').selectOption('')
  await p.getByTestId('board-filter-q').fill('라온')
  await expect(p.locator('[data-testid="board-card-item"]')).toHaveCount(1)
  await shot(p, 'pb02-filter-1280')
  await p.getByTestId('board-filter-q').fill('')
  await p.getByTestId('board-filter-status').selectOption('closed')
  await expect(p.locator('[data-testid="board-card-item"]')).toHaveCount(1)
  await expect(p.locator('[data-testid="board-card-item"]')).toContainText('별빛제조')
  expect(p.errors).toEqual([])
})

test('F-PB-03 계약 승인 일괄 처리 — 엔진의 제출로 건마다', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/boards/${SD.PID}`)
  const c = col(p, 'a_approve')
  await expect(c.getByTestId('board-batch-open')).toHaveText('일괄 처리 · 내 차례 4건')
  await c.getByTestId('board-batch-open').click()
  await expect(c.getByTestId('board-batch-pick')).toHaveCount(4)
  // leave out one (the newest — 아라테크)
  await c.getByTestId('board-card-item').filter({ hasText: '아라테크' }).getByTestId('board-batch-pick').uncheck()
  await expect(c.locator('.bh')).toHaveText('고른 3건을 계약 승인')
  await shot(p, 'pb03-batch-picked-1280')
  const before = FC.calls.length
  await c.locator('[data-testid="board-batch-go"][data-choice="승인"]').click()
  await expect(c.getByTestId('board-batch-done')).toHaveText('3건 가운데 3건 처리했어요', { timeout: 20_000 })
  // the engine (its stand-in) took each one: the three went on to 계약 체결, one waits
  expect(FC.calls.length - before).toBe(3)
  expect(FC.calls.slice(-3).every((x) => Object.values(x.form_values)[0].decision === '승인')).toBe(true)
  await expect(cards(p, 'a_approve')).toHaveCount(1)
  await expect(cards(p, 'a_contract')).toHaveCount(4)
  await expect(col(p, 'a_approve')).not.toHaveClass(/neck/)
  await shot(p, 'pb03-batch-done-1280')
  const done = await S.q(`select count(*)::int as n from todolist where proc_def_id=$1 and activity_id='a_approve' and status='DONE' and output->'${SD.PID}_approve_form'->>'decision'='승인' and tenant_id=$2`, [SD.PID, TENANT])
  expect(done[0].n).toBeGreaterThanOrEqual(3 + 1)
  expect(p.errors).toEqual([])
})

test('F-PB-04 카드 → 지금 단계 업무 화면 → 건 전체 보기', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/boards/${SD.PID}`)
  await col(p, 'a_demo').getByTestId('board-card-item').filter({ hasText: '다온물류' }).locator('button.cb').click()
  await expect(p).toHaveURL(/\/routines\/sales_mgmt_demo\.[^/]+\/work\?step=a_demo/)
  await expect(p.getByTestId('work-step')).toHaveText('제안 · 데모', { timeout: 20_000 })
  await expect(p.getByText('다온물류(가상) · Process GPT').first()).toBeVisible()
  await p.getByTestId('work-full').click()
  await expect(p).toHaveURL(/\/routines\/sales_mgmt_demo\.[^/]+$/)
  await expect(p.locator('[data-test="instance-definition"]')).toBeVisible({ timeout: 20_000 })
  await shot(p, 'pb04-instance-1280')
  expect(p.errors).toEqual([])
})

test('F-PB-05 신청 — 정의의 첫 단계 양식으로 기존 프로세스 시작', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/boards/${SD.PID}`)
  await p.getByTestId('board-request-open').click()
  const sheet = p.getByTestId('board-request')
  await sheet.locator('[data-field="company"] input').fill('자람소프트(가상)')
  await sheet.locator('[data-field="contact"] input').fill('홍가은(가상)')
  // the chat's own start form (FormCard): a select is its choice buttons
  await sheet.locator('[data-field="product"] .choice').filter({ hasText: 'Process GPT Lite' }).click()
  await sheet.locator('[data-field="size"] input').fill('900')
  await sheet.locator('[data-field="need"] textarea').fill('사내 결재 흐름을 한곳에서(가상)')
  await shot(p, 'pb05-request-1280')
  await sheet.getByRole('button', { name: '시작하기' }).click()
  await expect(sheet).toHaveCount(0, { timeout: 20_000 })
  // (the case opens — change process-board-case-flow; the board has its card)
  await expect(p).toHaveURL(/\/routines\/.+\/work/, { timeout: 20_000 })
  await p.goto(`/boards/${SD.PID}`)
  await expect(cards(p, 'a_discovery').filter({ hasText: '자람소프트' })).toBeVisible({ timeout: 20_000 })
  await expect(cards(p, 'a_discovery').filter({ hasText: '자람소프트' })).toContainText('내 차례')
  expect(FC.calls.at(-1).process_definition_id).toBe(SD.PID)
  await shot(p, 'pb05-started-1280')
  expect(p.errors).toEqual([])
})

test('F-PB-06 휴대폰 390 · 어둡게 · PC 어둡게 · 영어', async ({ browser }) => {
  const m = await open(browser, HAYUN, PHONE, `/boards/${SD.PID}`, { theme: 'dark' })
  await expect(m.getByTestId('board')).toBeVisible()
  expect(await noOverflow(m)).toBe(true)
  await shot(m, 'pb06-board-390-dark')
  await col(m, 'a_demo').scrollIntoViewIfNeeded()
  await shot(m, 'pb06-board-parallel-390-dark')
  const w = await open(browser, HAYUN, WIDE, `/boards/${SD.PID}`, { theme: 'dark' })
  await expect(w.getByTestId('board')).toBeVisible()
  await shot(w, 'pb06-board-1280-dark')
  const e = await open(browser, HAYUN, WIDE, `/boards/${SD.PID}`, { lang: 'en' })
  await expect(e.getByTestId('board')).toBeVisible()
  await expect(e.getByTestId('board-request-open')).toHaveText('＋ New')
  await shot(e, 'pb06-board-1280-en')
  expect([...m.errors, ...w.errors, ...e.errors]).toEqual([])
})

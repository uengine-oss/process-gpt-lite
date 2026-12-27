// 프로세스 탭 = 보드 · 카드 = 지금 단계 업무 화면(change process-board-first-workitem-view, 설계 openspec/changes/process-board-first-workitem-view/
// design.md, 서버 server/lib/boards/work.js · workRules.js · projects.js, 화면 src/components/board/WorkPanel.vue · BoardView.vue).
// PO 12-25 휴대폰 녹화: 「프로세스 탭을 누르면 기본이 보드」 · 「지금 이 단계에서 해야 되는 작업이 … 보이지가 않네」 · 「비용 분석」 367일 건 ·
// 같은 날 피드백 「소프트웨어 공장 UI 처럼 … 기존 단계의 산출물들이 탭으로 … 승인, 피드백보내기, 버림 … 질문 던지기」.
// 지어낸 회사 「가나클라우드(가상)」: 정하윤(관리자) · 윤가람(점검 요청자) · 도윤서(재무 담당) · 문태오(재무 담당 둘째).
// 「클라우드 비용 점검(가상)」(server/scripts/costReviewDemo.mjs — 엔진이 남겼을 모양 그대로)과 「영업 관리(가상)」(salesBoardDemo.mjs).
//   F-WI-01 (PC 1280) 「프로세스」 탭 → 보드 목록(최근에 움직인 순 · 보는 동안 자리 그대로 · 「process.description」 안 보임) → 비용 점검 보드 → 담당자 확인
//           카드 → 지금 단계 업무 화면: 탭(지금 · 비용 분석 · 비용 수집 · 점검 요청) · 지시 · 에이전트 초안 · 완료 기준 · 출력 · 단추 줄
//   F-WI-02 (PC) 앞 단계 탭 — 비용 분석 보고서 · 화살표 키 · 질문하기(답만, 아무것도 안 바뀜)
//   F-WI-03 (휴대폰 390 · 어둡게 · PC 어둡게 · 영어) 업무 화면 · 넘침 없음
//   F-WI-04 (PC) 피드백 보내기 → 이 단계의 에이전트(Classic 피드백 FB_REQUESTED) → 쓰는 중 → 다시 쓴 초안(작업자 대역)이 출력에
//   F-WI-05 (PC) 승인 — 완료 기준 하나 빠지면 막힘 → 다 체크 → 「승인」 → 엔진의 제출 → 팀 공유로
//   F-WI-06 (PC) 녹화의 멈춘 건 — 「비용 분석」 끝 · 다음 안 열림 → 까닭 · 「다시 진행」 → 엔진의 다시 제출 → 담당자 확인으로
//   F-WI-07 (PC) 버림 — 확인 창 · 까닭 → 보드에서 빠짐(Classic 인스턴스 삭제)
//   F-WI-08 (PC) 프로젝트에 묶기 → 보드 · 목록 거르기 · 프로젝트 화면의 「프로세스 N건」
//   F-WI-09 (PC) 인스턴스 화면 — 처음부터 「여는 중」(빈 화면 아님) · 끝난 카드는 건 전체 화면
// 자기 스택(lib/localStack.js — 회사 pb-workitem-ui)과 엔진 대역(lib/fakeCompletion.js), 모델 대역(아래 — 정해 둔 답을 돌려줄 뿐, 앱의 판단이 아님)을
// 띄우고 지운다. 실제 모델 · 공용 서비스는 부르지 않는다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run pb-workitem -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/process-board-workitem.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'e2e/test-results/shots/process-board-first-workitem-view')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'pb-workitem-ui'
const C = await import(path.join(REPO, 'server/scripts/costReviewDemo.mjs'))
const SD = await import(path.join(REPO, 'server/scripts/salesBoardDemo.mjs'))

// the model's stand-in: the next answer is set by the test (LLM.next), whatever was asked; what was asked is kept
const LLM = { next: null, asked: [] }
function startFakeLlm() {
  const srv = http.createServer((req, res) => {
    let s = ''
    req.on('data', (d) => { s += d })
    req.on('end', () => {
      try { LLM.asked.push(JSON.parse(s || '{}')) } catch { /* not JSON */ }
      const content = JSON.stringify(LLM.next || { answer: '' })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
    })
  })
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/v1`, close: () => new Promise((d) => srv.close(d)) })))
}

let S, FC, FL, HAYUN, GARAM, YUNSEO, TAEO, CASES, PROJECT
const CAST = () => [HAYUN, GARAM, YUNSEO, TAEO].filter(Boolean)
const inst = (k) => CASES.find((c) => c.key === k).inst
test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg')
  const { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 })
  FC = await startFakeCompletion({ q: async (t, p) => (await db.query(t, p)).rows })
  FC.db = db
  FL = await startFakeLlm()
  S = await startStack({ tenant: TENANT, apiFrom: 9441, webFrom: 5841, env: {
    PRO_COMPLETION_URL: FC.url, PRO_LLM_BASE_URL: FL.url, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_TEAM_ASSIST: '0',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE,
    PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  console.log(`[pb-workitem] BFF ${S.apiPort} · web ${S.webPort} · engine stand-in ${FC.port}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  HAYUN = await again(() => S.person('pro-rt-process-board-first-workitem-view-a@uengine.org', '정하윤'))
  GARAM = await again(() => S.person('pro-rt-process-board-first-workitem-view-b@uengine.org', '윤가람'))
  YUNSEO = await again(() => S.person('pro-rt-process-board-first-workitem-view-c@uengine.org', '도윤서'))
  TAEO = await again(() => S.person('pro-rt-process-board-first-workitem-view-d@uengine.org', '문태오'))
  for (const p of CAST()) { await again(() => S.join(p)); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=(id=$1) where tenant_id=$2 and id = any($3::uuid[])', [HAYUN.id, TENANT, CAST().map((p) => p.id)])
  await C.removeCost(S.q, TENANT)
  await SD.removeSales(S.q, TENANT)
  await SD.seedSalesDefinition(S.q, TENANT)
  await SD.seedSalesInstances(S.q, TENANT, { sales: GARAM.id, presales: TAEO.id, security: TAEO.id, lead: HAYUN.id })
  await C.seedCostDefinitions(S.q, TENANT)
  CASES = await C.seedCostInstances(S.q, TENANT, { requester: GARAM.id, finance: YUNSEO.id, other: TAEO.id }, { orch: 'cost-demo-agent' })
  ;[PROJECT] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1,'project','12월 비용 절감(가상)') returning id::text as id`, [YUNSEO.id])
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await C.removeCost(S.q, TENANT).catch(() => {})
    await SD.removeSales(S.q, TENANT).catch(() => {})
    for (const sql of ['delete from pro_instance_projects where tenant_id=$1', 'delete from notifications where tenant_id=$1', 'delete from pro_role_assignments where tenant_id=$1', 'delete from pro_team_members where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
    for (const p of CAST()) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    }
    await S.stop()
  }
  if (FC) { await FC.close(); await FC.db.end().catch(() => {}) }
  if (FL) await FL.close()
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
const shot = async (p, name, full = false) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const col = (p, k) => p.locator(`section.col[data-col="${k}"]`)
const panel = (p) => p.getByTestId('work-panel')
const workUrl = (k, step) => `/routines/${encodeURIComponent(inst(k))}/work${step ? `?step=${step}` : ''}`
const todoOf = async (k, activity) => (await S.q(`select id::text as id, status::text as st, draft_status::text as ds, feedback, draft from todolist where proc_inst_id=$1 and activity_id=$2 order by start_date desc limit 1`, [inst(k), activity]))[0]

// the step's own choices are the buttons of its screen (A2UI — change process-board-case-flow)
const approve = (p) => p.getByTestId('work-output').getByRole('button', { name: '승인', exact: true })
test('F-WI-01 프로세스 탭 → 보드 목록 → 카드 → 지금 단계 업무 화면', async ({ browser }) => {
  const p = await open(browser, YUNSEO, WIDE, '/chat')
  await p.locator('header.top .seg').getByText('프로세스', { exact: true }).click()
  await expect(p).toHaveURL(/\/boards$/)
  const items = p.getByTestId('board-hub-item')
  await expect(items.first()).toBeVisible({ timeout: 20_000 })
  // the last to move first (the cases this person sees): 비용 점검 — 영업 관리 · the two small ones have none of theirs
  await expect(items.nth(0)).toHaveAttribute('data-def', C.PID)
  await expect(items.nth(0)).toContainText('진행 중 6건 · 내 차례 1건')
  await expect(items.nth(0).getByTestId('board-hub-moved')).toContainText('최근 움직임')
  await expect(p.getByTestId('board-hub')).not.toContainText('process.description')
  await expect(p.locator(`[data-def="${C.SMALL[1]}"]`)).toContainText('출장비를 영수증과 함께 정산한다(가상)')
  await expect(p.getByTestId('board-hub-list')).toBeVisible()
  await shot(p, 'wi01-hub-1280')
  // the administrator sees every case: 비용 점검 moved after 영업, which has more open ones (9)
  const a = await open(browser, HAYUN, WIDE, '/boards')
  const all = a.getByTestId('board-hub-item'), order = () => all.evaluateAll((l) => l.map((x) => x.dataset.def))
  await expect(all.first()).toHaveAttribute('data-def', C.PID, { timeout: 20_000 })
  await expect(all.nth(1)).toHaveAttribute('data-def', SD.PID)
  // a case of a small one finishes while the page is looked at: its card says so where it is; opened again, it is the first
  const before = await order(), small = `${C.SMALL[0]}.${crypto.randomUUID()}`
  await S.q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, start_date, end_date, updated_at)
             values ($1,'키보드 신청(가상)',$2,'COMPLETED',$3,$4,'{}', now() at time zone 'Asia/Seoul', now() at time zone 'Asia/Seoul', now())`, [small, C.SMALL[0], TENANT, [HAYUN.id]])
  await expect(a.locator(`[data-def="${C.SMALL[0]}"]`).getByTestId('board-hub-moved')).toBeVisible({ timeout: 45_000 })
  expect(await order()).toEqual(before)
  await a.reload()
  await expect(all.first()).toHaveAttribute('data-def', C.SMALL[0], { timeout: 20_000 })
  await S.q('delete from bpm_proc_inst where proc_inst_id=$1', [small])
  await items.nth(0).click()
  await expect(p.getByTestId('board')).toBeVisible()
  await col(p, 'a_review').getByTestId('board-card-item').filter({ hasText: '12월 3주 · 운영 계정' }).locator('button.cb').click()
  await expect(p).toHaveURL(/\/routines\/cloud_cost_review_demo\.[^/]+\/work\?step=a_review/)
  await expect(panel(p)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  await expect(p.getByTestId('work-step')).toHaveText('담당자 확인')
  await expect(p.getByTestId('work-tab')).toHaveText(['담당자 확인', '비용 분석', '비용 수집', '점검 요청'])
  await expect(p.getByTestId('work-tab').first()).toHaveAttribute('aria-selected', 'true')
  await expect(p.getByTestId('work-instruction')).toContainText('초과 원인')
  await expect(p.getByTestId('work-draft')).toContainText('기준 초과 102만 원')
  // the agent's own check: two of the three met (ticked), one not
  await expect(p.locator('[data-testid="work-now"] input[type="checkbox"]:checked')).toHaveCount(2)
  await expect(p.getByTestId('work-output').locator('[data-field="review"] textarea')).toHaveValue(/기준 초과 102만 원/)
  // the action row: the step's own choices (승인 · 다시 분석) · 피드백 보내기 · 질문하기 · 버림
  await expect(p.getByTestId('work-output').locator('a2ui-basic-button')).toHaveCount(2)
  await expect(approve(p)).toBeVisible()
  for (const k of ['work-feedback', 'work-ask', 'work-discard']) await expect(p.getByTestId(k)).toBeVisible()
  await shot(p, 'wi01-work-1280')
  await shot(p, 'wi01-work-1280-full', true)
  expect([...p.errors, ...a.errors]).toEqual([])
})

test('F-WI-02 앞 단계 탭 · 질문하기', async ({ browser }) => {
  const p = await open(browser, YUNSEO, WIDE, workUrl('review_mine', 'a_review'))
  await expect(panel(p)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  await p.locator('[data-testid="work-tab"][data-tab="a_analyze"]').click()
  const an = p.locator('[data-testid="work-earlier"][data-activity="a_analyze"]')
  await expect(an).toBeVisible()
  await expect(an.locator('[data-field="analysis"]')).toContainText('102만 원 넘었어요')
  await expect(an.locator('[data-field="over"]')).toContainText('예')
  await expect(an).toContainText('에이전트')
  await expect(p.getByTestId('work-now')).toBeHidden()
  await shot(p, 'wi02-tab-analysis-1280')
  // the case is read again every 5 s while it runs (MainView): the tab stays where the person put it — the 12-25 demo recording saw it
  // go back to 「지금」 on every re-read (WorkPanel's watch of one getter returning a new array)
  await p.waitForTimeout(6500)
  await expect(p.locator('[data-testid="work-tab"][data-tab="a_analyze"]')).toHaveAttribute('aria-selected', 'true')
  await expect(an).toBeVisible()
  // arrow keys move along the tabs
  await p.locator('[data-testid="work-tab"][data-tab="a_analyze"]').press('ArrowRight')
  await expect(p.locator('[data-testid="work-tab"][data-tab="a_collect"]')).toHaveAttribute('aria-selected', 'true')
  await expect(p.locator('[data-testid="work-earlier"][data-activity="a_collect"]')).toContainText('데이터 전송')
  // 질문하기 — an answer here; nothing about the step changes
  const before = await todoOf('review_mine', 'a_review')
  LLM.next = { answer: '데이터 전송이 +95%로 가장 크게 늘었어요 — 백업 작업이 매일 밤 다른 지역으로 전체 복사를 해서예요.' }
  await p.getByTestId('work-ask').click()
  await p.getByTestId('work-ask-box').locator('textarea').fill('무엇이 가장 많이 늘었나요?')
  await shot(p, 'wi02-ask-1280')
  await p.getByTestId('work-ask-send').click()
  await expect(p.getByTestId('work-answers')).toContainText('데이터 전송이 +95%로', { timeout: 20_000 })
  expect(JSON.parse(LLM.asked.at(-1).messages.at(-1).content).question).toBe('무엇이 가장 많이 늘었나요?')
  const after = await todoOf('review_mine', 'a_review')
  expect([after.st, after.ds, JSON.stringify(after.draft)]).toEqual([before.st, before.ds, JSON.stringify(before.draft)])
  await shot(p, 'wi02-answer-1280')
  expect(p.errors).toEqual([])
})

test('F-WI-03 휴대폰 390 · 어둡게 · PC 어둡게 · 영어', async ({ browser }) => {
  const m = await open(browser, YUNSEO, PHONE, workUrl('review_mine', 'a_review'), { theme: 'dark' })
  await expect(panel(m)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  expect(await noOverflow(m)).toBe(true)
  await shot(m, 'wi03-work-390-dark')
  await m.getByTestId('work-actions').scrollIntoViewIfNeeded()
  await shot(m, 'wi03-actions-390-dark')
  await m.locator('[data-testid="work-tab"][data-tab="a_analyze"]').click()
  expect(await noOverflow(m)).toBe(true)
  await shot(m, 'wi03-tab-390-dark')
  const hub = await open(browser, YUNSEO, PHONE, '/boards', { theme: 'dark' })
  await expect(hub.getByTestId('board-hub-item').first()).toBeVisible({ timeout: 20_000 })
  expect(await noOverflow(hub)).toBe(true)
  await shot(hub, 'wi03-hub-390-dark')
  const w = await open(browser, YUNSEO, WIDE, workUrl('review_mine', 'a_review'), { theme: 'dark' })
  await expect(panel(w)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  await shot(w, 'wi03-work-1280-dark')
  const e = await open(browser, YUNSEO, WIDE, workUrl('review_mine', 'a_review'), { lang: 'en' })
  await expect(panel(e)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  await expect(e.getByTestId('work-feedback')).toContainText('Send feedback')
  await expect(e.getByTestId('work-ask')).toContainText('Ask a question')
  await expect(e.getByTestId('work-discard')).toContainText('Discard')
  await expect(e.getByTestId('work-instruction').locator('h5')).toHaveText('Instruction')
  await shot(e, 'wi03-work-1280-en')
  const st = await open(browser, HAYUN, WIDE, workUrl('stuck', 'a_analyze'), { lang: 'en' })
  await expect(st.getByTestId('work-why')).toContainText("It didn't move on to the next step", { timeout: 20_000 })
  await expect(st.getByTestId('work-why-text')).toContainText('never started')
  await shot(st, 'wi03-stuck-1280-en')
  expect([...m.errors, ...hub.errors, ...w.errors, ...e.errors, ...st.errors]).toEqual([])
})

test('F-WI-04 피드백 보내기 → 이 단계의 에이전트 → 다시 쓴 초안이 출력에', async ({ browser }) => {
  const p = await open(browser, YUNSEO, WIDE, workUrl('review_mine', 'a_review'))
  await expect(panel(p)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  await p.getByTestId('work-feedback').click()
  const box = p.getByTestId('work-feedback-box')
  await expect(box).toContainText('이 단계의 에이전트에게 보내요')
  await box.locator('textarea').fill('절감 방안을 금액과 함께 넣어 주세요')
  await shot(p, 'wi04-feedback-1280')
  await p.getByTestId('work-feedback-send').click()
  await expect(p.getByTestId('work-note')).toContainText('에이전트에게 보냈어요', { timeout: 20_000 })
  // Classic's agent feedback: the line on the work item, back in the agent queue
  const t = await todoOf('review_mine', 'a_review')
  expect(t.ds).toBe('FB_REQUESTED')
  expect(t.feedback.at(-1)).toMatchObject({ content: '절감 방안을 금액과 함께 넣어 주세요', user_id: YUNSEO.id })
  await expect(p.getByTestId('work-drafting')).toBeVisible({ timeout: 20_000 })
  await expect(p.getByTestId('work-feedback-list')).toContainText('절감 방안을 금액과 함께')
  // nothing is handed in while the agent is on it, and the screen says so
  await expect(p.getByTestId('step-screen-off')).toBeVisible()
  await shot(p, 'wi04-drafting-1280')
  // the agent worker (its stand-in — no agent runs on a development machine) writes the draft again
  const form = Object.keys(t.draft)[0]
  const again = { ...t.draft[form], review: `${t.draft[form].review}\n3) 절감 방안 — 시험 서버 야간 · 주말 중지(월 약 160만 원), 백업은 바뀐 부분만 복사(월 약 120만 원).`,
    checkpointCheck: { met: C.CHECKPOINTS, unmet: [] } }
  await S.q(`update todolist set draft=$2, draft_status='COMPLETED', updated_at=now() where id::text=$1`, [t.id, { [form]: again }])
  await expect(p.getByTestId('work-note')).toContainText('다시 쓴 초안을 출력에 채웠어요', { timeout: 20_000 })
  await expect(p.getByTestId('work-output').locator('[data-field="review"] textarea')).toHaveValue(/절감 방안 — 시험 서버 야간/)
  await expect(p.locator('[data-testid="work-now"] input[type="checkbox"]:checked')).toHaveCount(3)
  await shot(p, 'wi04-redrafted-1280')
  expect(p.errors).toEqual([])
})

test('F-WI-05 승인 — 완료 기준이 다 체크돼야 · 엔진의 제출 → 팀 공유로', async ({ browser }) => {
  const p = await open(browser, YUNSEO, WIDE, workUrl('review_mine', 'a_review'))
  await expect(panel(p)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  // one criterion unticked: handing in is stopped there
  await p.locator('[data-testid="work-now"] input[type="checkbox"]:checked').last().uncheck()
  await approve(p).click()
  await expect(p.getByTestId('work-blocked')).toBeVisible()
  await shot(p, 'wi05-blocked-1280')
  await p.locator('[data-testid="work-now"] input[type="checkbox"]:not(:checked)').check()
  const before = FC.calls.length
  await approve(p).click()
  await expect(p.getByTestId('work-sent')).toContainText('「승인」으로 냈어요', { timeout: 20_000 })
  const call = FC.calls.at(-1)
  expect(FC.calls.length).toBe(before + 1)
  expect(call.activity_id).toBe('a_review')
  expect(call.task_id).toBeTruthy()
  const vals = Object.values(call.form_values)[0]
  expect(vals.action).toBe('승인')
  expect(vals.review).toMatch(/절감 방안 — 시험 서버 야간/)
  expect(vals.checkpointsChecked).toEqual(C.CHECKPOINTS)
  // the case is read again and is no longer this person's step: what was handed in stays said (the 12-25 demo recording never saw the line —
  // the re-read came first and took the output area away)
  await expect(panel(p)).not.toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  await expect(p.getByTestId('work-sent')).toContainText('「승인」으로 냈어요')
  await p.getByTestId('work-sent').evaluate((el) => el.scrollIntoView({ block: 'center' })) // (out from under the sticky head)
  await shot(p, 'wi05-sent-1280')
  const [i] = await S.q('select current_activity_ids from bpm_proc_inst where proc_inst_id=$1', [inst('review_mine')])
  expect(i.current_activity_ids).toEqual(['a_share'])
  const b = await open(browser, YUNSEO, WIDE, `/boards/${C.PID}`)
  await expect(col(b, 'a_share').getByTestId('board-card-item').filter({ hasText: '12월 3주 · 운영 계정' })).toBeVisible({ timeout: 20_000 })
  expect([...p.errors, ...b.errors]).toEqual([])
})

test('F-WI-06 녹화의 멈춘 건 — 까닭 · 다시 진행 → 엔진의 다시 제출', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/boards/${C.PID}`)
  await col(p, 'a_analyze').getByTestId('board-card-item').filter({ hasText: '개발 계정' }).locator('button.cb').click()
  await expect(panel(p)).toHaveAttribute('data-reason', 'not_advanced', { timeout: 20_000 })
  await expect(p.getByTestId('work-why')).toContainText('다음 단계로 넘어가지 못했어요')
  await expect(p.getByTestId('work-why-text')).toContainText('「비용 분석」 단계는 9일 전에 끝났는데, 다음 「비용 초과 여부 확인」이 시작되지 않았어요.')
  await expect(p.getByTestId('work-why')).toContainText('갈림길의 조건')
  // the step itself (what it handed in) and the steps before it
  await expect(p.getByTestId('work-tab')).toHaveText(['비용 분석', '비용 수집', '점검 요청'])
  await expect(p.getByTestId('work-handed')).toContainText('102만 원 넘었어요')
  await expect(p.getByTestId('work-discard')).toBeVisible()
  await shot(p, 'wi06-stuck-1280')
  const before = FC.calls.length
  await p.getByTestId('work-resend').click()
  await expect.poll(() => FC.calls.length, { timeout: 20_000 }).toBe(before + 1)
  const call = FC.calls.at(-1)
  expect([call.activity_id, Object.values(call.form_values)[0].over]).toEqual(['a_analyze', '예'])
  await expect.poll(async () => (await S.q('select current_activity_ids from bpm_proc_inst where proc_inst_id=$1', [inst('stuck')]))[0].current_activity_ids, { timeout: 20_000 }).toEqual(['a_review'])
  await expect(p.getByTestId('work-step')).toHaveText('담당자 확인', { timeout: 20_000 })
  await shot(p, 'wi06-moved-1280')
  // someone who is not the administrator (and not on the case): 「관리자에게 알리기」 instead
  const t = await open(browser, GARAM, WIDE, workUrl('failed', 'a_collect'))
  await expect(t.getByTestId('work-why')).toContainText('에이전트가 오류로 멈췄어요', { timeout: 20_000 })
  await expect(t.getByTestId('work-retry')).toBeVisible()
  await expect(t.getByTestId('work-notify')).toBeVisible()
  await t.getByTestId('work-notify').click()
  await expect(t.getByTestId('work-notify')).toContainText('관리자 1명에게 알렸어요')
  const [n] = await S.q(`select title, url from notifications where user_id=$1 and type='process_stuck' order by time_stamp desc limit 1`, [HAYUN.id])
  expect(n.title).toContain('멈춘 건')
  expect(n.url).toContain('/work?step=a_collect')
  await shot(t, 'wi06-notify-1280')
  expect([...p.errors, ...t.errors]).toEqual([])
})

test('F-WI-07 버림 — 확인 · 까닭 → 보드에서 빠짐', async ({ browser }) => {
  const p = await open(browser, TAEO, WIDE, workUrl('review_other', 'a_review'))
  await expect(panel(p)).toHaveAttribute('data-state', 'mine', { timeout: 20_000 })
  await p.getByTestId('work-discard').click()
  const box = p.getByTestId('work-discard-box')
  await expect(box).toContainText('이 건을 버릴까요?')
  await box.locator('textarea').fill('같은 주를 두 번 올렸어요')
  await shot(p, 'wi07-discard-confirm-1280')
  await p.getByTestId('work-discard-ok').click()
  await expect(p).toHaveURL(new RegExp(`/boards/${C.PID}$`), { timeout: 20_000 })
  await expect(p.getByTestId('board')).toBeVisible()
  await expect(p.locator(`[data-inst="${inst('review_other')}"]`)).toHaveCount(0)
  const [i] = await S.q('select is_deleted from bpm_proc_inst where proc_inst_id=$1', [inst('review_other')])
  expect(i.is_deleted).toBe(true)
  await shot(p, 'wi07-discarded-board-1280')
  // a participant who only watches: 버림 is off, and pressing it says who may
  const g = await open(browser, GARAM, WIDE, workUrl('queued', 'a_analyze'))
  await expect(panel(g)).toHaveAttribute('data-reason', 'agent_queued', { timeout: 20_000 })
  await expect(g.getByTestId('work-discard')).toHaveAttribute('aria-disabled', 'true')
  await g.getByTestId('work-discard').click({ force: true })
  await expect(g.getByTestId('permit-panel').locator('[data-action="discard"]')).toHaveAttribute('data-ok', 'false')
  await expect(g.getByTestId('work-discard-box')).toHaveCount(0)
  await expect(g.getByTestId('work-ask')).toBeVisible()
  expect([...p.errors, ...g.errors]).toEqual([])
})

test('F-WI-08 프로젝트에 묶기 → 보드 · 목록 거르기 · 프로젝트 화면의 「프로세스 N건」', async ({ browser }) => {
  const p = await open(browser, YUNSEO, WIDE, workUrl('queued', 'a_analyze'))
  await expect(panel(p)).toHaveAttribute('data-reason', 'agent_queued', { timeout: 20_000 })
  await p.getByTestId('work-project-pick').click()
  await p.getByTestId('work-project-menu').locator(`[data-project="${PROJECT.id}"]`).click()
  await expect(p.getByTestId('work-project')).toContainText('12월 비용 절감(가상)', { timeout: 20_000 })
  await shot(p, 'wi08-linked-1280')
  const b = await open(browser, YUNSEO, WIDE, `/boards/${C.PID}`)
  await b.getByTestId('board-filter-project').selectOption(PROJECT.id)
  await expect(b.locator('[data-testid="board-card-item"]:not([data-shadow])')).toHaveCount(1)
  await expect(b).toHaveURL(new RegExp(`project=${PROJECT.id}`))
  await shot(b, 'wi08-board-project-1280')
  const h = await open(browser, YUNSEO, WIDE, `/boards?project=${PROJECT.id}`)
  await expect(h.getByTestId('board-project')).toContainText('12월 비용 절감(가상)')
  await expect(h.getByTestId('board-hub-item')).toHaveCount(1)
  const pr = await open(browser, YUNSEO, WIDE, `/projects/${PROJECT.id}`)
  await expect(pr.getByTestId('project-processes')).toContainText('프로세스 1건', { timeout: 20_000 })
  await shot(pr, 'wi08-project-chip-1280')
  await pr.getByTestId('project-processes').click()
  await expect(pr).toHaveURL(new RegExp(`/boards/${C.PID}\\?project=${PROJECT.id}`))
  // 윤가람 is not in that project: the case shows no project name to them
  const g = await open(browser, GARAM, WIDE, workUrl('queued', 'a_analyze'))
  await expect(panel(g)).toHaveAttribute('data-reason', 'agent_queued', { timeout: 20_000 })
  await expect(g.getByTestId('work-project')).toHaveCount(0)
  expect([...p.errors, ...b.errors, ...h.errors, ...pr.errors, ...g.errors]).toEqual([])
})

test('F-WI-09 인스턴스 화면 — 처음부터 여는 중 · 끝난 카드는 건 전체 화면', async ({ browser }) => {
  const ctx = await browser.newContext({ ...WIDE, baseURL: S.web })
  await ctx.addInitScript(([s]) => { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgl-lang', 'ko') }, [JSON.stringify(HAYUN.session)])
  const p = await ctx.newPage()
  // the first thing on the page is the case (or 「여는 중」), not a blank column
  await p.goto(`/routines/${encodeURIComponent(inst('running'))}`)
  await expect(p.locator('[data-test="instance-loading"], [data-test="instance-definition"]').first()).toBeVisible({ timeout: 3000 })
  await expect(p.locator('[data-test="instance-definition"]')).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test="instance-work-link"]')).toBeVisible()
  await p.locator('[data-test="instance-work-link"]').click()
  await expect(p).toHaveURL(/\/work$/)
  await expect(panel(p)).toHaveAttribute('data-reason', 'agent_running', { timeout: 20_000 })
  await shot(p, 'wi09-running-work-1280')
  // a finished case's card opens its whole page
  const b = await open(browser, HAYUN, WIDE, `/boards/${C.PID}`)
  await col(b, '__done').getByTestId('board-card-item').filter({ hasText: '11월 4주' }).locator('button.cb').click()
  // (with its board along — change process-board-map-bpmn D7: the left is the board's 「완료」 column)
  await expect(b).toHaveURL(new RegExp(`/routines/${inst('done').replace(/\./g, '\\.')}\\?`))
  await expect(b.locator('[data-test="instance-definition"]')).toBeVisible({ timeout: 20_000 })
  await expect(b.getByTestId('work-board-list')).toHaveAttribute('data-col', '__done')
  expect(b.errors).toEqual([])
})

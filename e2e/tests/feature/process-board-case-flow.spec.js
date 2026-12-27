// 보드에서 건 하나를 시작에서 결정까지(change openspec/changes/process-board-case-flow — 서버 server/lib/ontology/decision.js · mapengine.js ·
// lib/boards, 화면 src/views/BoardView.vue · MainView.vue · components/board/). PO 12-25 22:02 녹화의 길을 그대로 걷는다.
//   F-PCF-01 (PC 1280) 보드 목록 — 지도의 프로세스를 이름으로 찾고 종류로 거름 → 보드 → 「‹」는 찾던 목록 그대로, 지도에서 연 보드의 「‹」는 지도
//   F-PCF-02 (PC) 「＋ 신규」 → 첫 단계의 내용 → 첫 단계는 끝나고 「검토」에서 건이 열림(change start-fills-first-step) → 결정 → 「구매 처리」로 따라감: 왼쪽 열 · 연 건 표시, 빈 화면 없음,
//            「단계 시작」을 다시 묻지 않음, 이름은 접수 내용으로
//   F-PCF-03 (PC) 결정 — 길마다 단추 · 조건, 「진행 · 간이 처리」 → 다른 사람의 단계는 「단계 시작」을 기다림(결정 단추와 다른 자리)
//   F-PCF-04 (PC) 거부 — 까닭을 적어야 눌림 → 건이 끝나고 왼쪽은 완료 열 · 까닭이 화면과 산출물 탭에 → 「‹ 보드」 → 찾던 목록
//   F-PCF-05 (PC) 앞 단계의 멈춘 로컬 실행은 한 줄로 접힘 — 지금 단계의 것만 펼침
//   F-PCF-06 (PC) 등록된 정의의 보드도 「＋ 신규」 → 그 정의의 양식 → 건이 열림
//   F-PCF-07 (휴대폰 390 어둡게) 같은 길 — 시작 · 접수 · 거부 상자, 가로로 넘치지 않음
//   F-PCF-08 (PC 어둡게 · 영어) 목록 · 결정 단추, 관찰 단계의 프로세스는 「＋ 신규」가 눌리지 않고 까닭이 보임
// 자기 스택(회사 pbcf-ui, 회사 그래프는 메모리 대역, PRO_ONTO_ENGINE=map, 엔진 대역 lib/fakeCompletion.js — 이름 짓기도). 사람 · 회사는 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run pbcf -- npx playwright test --project=feature tests/feature/process-board-case-flow.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { startStack, REPO } from '../../lib/localStack.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = process.env.PBCF_SHOTS || path.join(REPO, 'openspec/changes/process-board-case-flow/e2e')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'pbcf-ui'
const PROC = 'p:pbcf-supply', NAME = '비품 요청 처리(가상)'
const WATCH = 'p:pbcf-watch'
const TASKS = [['요청 접수', '영업'], ['검토', '영업'], ['구매 처리', '영업'], ['간이 처리', '설계']]
const COND = { '구매 처리': '예산 안이고 필요한 물품이면', '간이 처리': '소액이라 바로 살 수 있으면', __end__: '필요하지 않은 물품이면' }
const SD = await import(path.join(REPO, 'server/scripts/salesBoardDemo.mjs'))
// the BPMN element id of a map step (server/lib/ontology/run.js actId — the board's column key)
const actId = (task) => `t_${crypto.createHash('sha1').update(String(task)).digest('hex').slice(0, 10)}`
const BOARD = `/boards/map/${encodeURIComponent(PROC)}`

let S, FC, GARAM, DOYUN, SEO
const CAST = () => [GARAM, DOYUN, SEO].filter(Boolean)
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg')
  const { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 })
  FC = await startFakeCompletion({ q: async (t, p) => (await db.query(t, p)).rows })
  FC.db = db
  S = await startStack({ tenant: TENANT, apiFrom: 9511, webFrom: 5911, graph: true, graphPort: 9246, env: {
    PRO_ONTO_ENGINE: 'map', PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
    PRO_COMPLETION_URL: FC.url, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0',
    PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  console.log(`[process-board-case-flow] BFF ${S.apiPort} · web ${S.webPort}`)
  const more = ['견적 요청(가상)', '세금계산서 발행(가상)', '교육 신청(가상)', '비품 반납(가상)']
  await S.graph.seed({
    tasks: TASKS.map(([key, role], i) => ({ key, role, n: 20, entry_share: i ? 0 : 1, definition_md: `---\nrole: ${role}\n---\n${key} — 받은 내용을 확인하고 결과를 적는다(가상)` })),
    processes: [{ key: PROC, name: NAME, tasks: TASKS.map(([k]) => k), entries: ['요청 접수'], status: 'suggested', cases: 20 }, { key: WATCH, name: '관찰하는 일(가상)', tasks: TASKS.map(([k]) => k), entries: ['요청 접수'], status: 'paused', cases: 2 },
      ...more.map((name, i) => ({ key: `p:pbcf-m${i}`, name, tasks: TASKS.map(([k]) => k), entries: ['요청 접수'], status: 'adopted', cases: 30 }))],
    next: [{ from: '요청 접수', to: '검토', p: 1, n: 20 }, { from: '검토', to: '구매 처리', p: 0.6, n: 12 }, { from: '검토', to: '간이 처리', p: 0.25, n: 5 }, { from: '검토', to: '__end__', p: 0.15, n: 3 },
      { from: '구매 처리', to: '__end__', p: 1, n: 12 }, { from: '간이 처리', to: '__end__', p: 1, n: 5 }],
  })
  for (const [to, cond] of Object.entries(COND)) await S.q(`insert into pro_branch_conditions (tenant_id, from_task, to_task, cond, confidence) values ($1,'검토',$2,$3,'high') on conflict do nothing`, [TENANT, to, cond])
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person('pro-rt-pbcf-garam@uengine.org', '윤가람'))
  DOYUN = await again(() => S.person('pro-rt-pbcf-doyun@uengine.org', '도윤서'))
  SEO = await again(() => S.person('pro-rt-pbcf-seo@uengine.org', '한서윤'))
  for (const p of CAST()) { await again(() => S.join(p)); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, CAST().map((p) => p.id)])
  for (const [p, role] of [[GARAM, '영업'], [DOYUN, '설계'], [GARAM, '영업 담당'], [DOYUN, '프리세일즈'], [SEO, '보안 담당'], [SEO, '영업 팀장']]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  // a registered Process GPT definition with its BPMN (server/scripts/salesBoardDemo.mjs — saved as its designer would, with the XML)
  await SD.removeSales(S.q, TENANT)
  await SD.seedSalesDefinition(S.q, TENANT)
  await SD.seedSalesInstances(S.q, TENANT, { sales: GARAM.id, presales: DOYUN.id, security: SEO.id, lead: SEO.id })
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await SD.removeSales(S.q, TENANT).catch(() => {})
  const cases = await S.q('select id::text as id, instances from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])
  const insts = cases.flatMap((c) => c.instances || [])
  for (const c of cases) for (const t of ['pro_case_steps', 'pro_case_runs']) await S.q(`delete from ${t} where case_id=$1`, [c.id]).catch(() => {})
  await S.q('delete from todolist where proc_inst_id = any($1)', [insts]).catch(() => {})
  await S.q('delete from bpm_proc_inst where proc_inst_id = any($1)', [insts]).catch(() => {})
  for (const t of ['pro_branch_conditions', 'pro_po_cases', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_step_ui', 'pro_case_lanes', 'pro_instance_projects', 'notifications']) {
    await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  const ids = CAST().map((p) => p.id)
  for (const id of ids) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, id]).catch(() => {})
    await S.q('delete from notifications where user_id=$1', [id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
  }
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where id::text = any($1)', [ids]).catch(() => {})
  await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await S.stop()
  if (FC) { await FC.close(); await FC.db.end().catch(() => {}) }
})

async function open(browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme === 'dark' ? 'dark' : 'light' })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  if (url) await p.goto(url)
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, n) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${n}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const col = (p, k) => p.locator(`section.col[data-col="${k}"]`)
const cards = (p, k) => col(p, k).locator('[data-testid="board-card-item"]:not([data-shadow])')
const left = (p) => p.getByTestId('work-board-list')
const output = (p) => p.getByTestId('work-output').locator('textarea').first()
// the step's screen (A2UI): its buttons by what they say, and the line that says where each one goes
const btn = (p, label) => p.getByTestId('work-output').getByRole('button', { name: label, exact: true })
const GO = '승인'
const LABEL = { '구매 처리': '진행 · 구매 처리', '간이 처리': '진행 · 간이 처리', __end__: '거부' }
const way = (p, to) => btn(p, LABEL[to])
const goes = (p, to) => p.locator(`[data-testid="step-ways"] [data-to="${to}"]`)
// 「＋ 신규」 on the board → the case's work screen
async function startFrom(p, words) {
  await p.getByTestId('board-request-open').click()
  const sheet = p.getByTestId('board-request')
  await sheet.locator('textarea').fill(words)
  await sheet.getByRole('button', { name: '시작하기' }).click()
  await expect(p.getByTestId('work-panel')).toHaveAttribute('data-state', 'mine', { timeout: 60_000 })
  return decodeURIComponent(new URL(p.url()).pathname.split('/')[2])
}
const nameOf = async (inst) => (await S.q('select proc_inst_name as n from bpm_proc_inst where proc_inst_id=$1', [inst]))[0].n
let LAST = null

test('F-PCF-01 보드 목록에서 지도의 프로세스를 찾고, 연 곳으로 되돌아간다', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, '/boards')
  await expect(p.getByTestId('board-hub-item').first()).toBeVisible({ timeout: 60_000 })
  await shot(p, 'pcf01-hub-1280')
  await p.getByTestId('board-hub-q').fill('비품 요청')
  await expect(p.getByTestId('board-hub-item')).toHaveCount(1)
  await p.getByTestId('board-hub-kind').locator('[data-kind="def"]').click()
  await expect(p.getByTestId('board-hub-none')).toBeVisible()
  await p.getByTestId('board-hub-kind').locator('[data-kind="map"]').click()
  await expect(p.getByTestId('board-hub-item')).toHaveCount(1)
  await shot(p, 'pcf01-hub-search-1280')
  await p.locator(`[data-testid="board-hub-item"][data-map="${PROC}"]`).click()
  await expect(p.getByTestId('board')).toBeVisible({ timeout: 30_000 })
  await expect(p.getByTestId('board-filter-q')).toHaveValue('')
  await p.getByTestId('board-back').click()
  await expect(p.getByTestId('board-hub-q')).toHaveValue('비품 요청')
  await expect(p.getByTestId('board-hub-item')).toHaveCount(1)
  // from the process map: back to the map at that process
  await p.goto(`/process-map?proc=${encodeURIComponent(PROC)}`)
  await p.getByTestId('onto-board-button').click({ timeout: 60_000 })
  await expect(p.getByTestId('board-back')).toHaveAttribute('data-place', 'map', { timeout: 30_000 })
  await p.getByTestId('board-back').click()
  await expect(p).toHaveURL(/\/process-map\?proc=/)
  await expect(p.getByTestId('onto-board-button')).toBeVisible({ timeout: 60_000 })
  expect(p.errors).toEqual([])
})

test('F-PCF-02 「＋ 신규」 → 접수 → 승인하면 건을 따라간다', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `${BOARD}?q=&back=${encodeURIComponent('/boards?q=비품&kind=map')}`)
  await expect(p.getByTestId('board')).toBeVisible({ timeout: 60_000 })
  await p.getByTestId('board-request-open').click()
  await expect(p.getByTestId('board-request').getByRole('button', { name: '시작하기' })).toBeDisabled()
  await p.getByTestId('board-request').locator('textarea').fill('회의실 의자가 부족해요')
  await shot(p, 'pcf02-new-1280')
  await p.getByRole('button', { name: '닫기' }).first().click()
  const inst = await startFrom(p, '회의실 의자가 부족해요')
  await expect(p.getByTestId('work-step')).toContainText('검토')
  await expect(p.getByTestId('step-ways').locator('li')).toHaveCount(3)
  await expect(left(p)).toHaveAttribute('data-col', actId('검토'))
  await expect(left(p).locator('[data-current="1"]')).toHaveCount(1)
  // what was typed is the first step's result, handed in
  expect((await S.q("select status::text as s, output::text as o from todolist where proc_inst_id=$1 and activity_name='요청 접수'", [inst])).map((x) => [x.s, x.o.includes('회의실 의자가 부족해요')])).toEqual([['DONE', true]])
  await shot(p, 'pcf02-intake-1280')
  await output(p).fill('예산 안이고 꼭 필요해요')
  // from the press to the next step on screen: the work panel, the left column and the open card in it never go away — also when the engine's
  // word of the move reaches the column before the work screen has read its new step (that read is slow here)
  await p.route('**/api/work/**', async (r) => { if (r.request().method() === 'GET') await new Promise((ok) => setTimeout(ok, 2500)); await r.continue().catch(() => {}) })
  await p.evaluate(() => { window.__gone = []; const see = () => { for (const k of ['work-panel', 'work-board-list', 'work-step']) if (!document.querySelector(`[data-testid="${k}"]`)) window.__gone.push(k); if (document.querySelector('[data-testid="work-loading"]')) window.__gone.push('loading'); if (!document.querySelector('[data-testid="work-board-list"] [data-current="1"]')) window.__gone.push('card'); window.__raf = requestAnimationFrame(see) }; see() })
  await way(p, '구매 처리').click()
  await expect(p.getByTestId('work-step')).toContainText('구매 처리')
  await expect(left(p)).toHaveAttribute('data-col', actId('구매 처리'))
  await expect(left(p).locator('[data-current="1"]')).toHaveCount(1)
  await expect(p.getByTestId('work-sent')).toContainText('이제 「구매 처리」 단계예요')
  expect(new URL(p.url()).searchParams.get('step')).toBe(actId('구매 처리'))
  // hers again: opened, not held for a 「단계 시작」
  await expect(p.getByTestId('work-panel')).toHaveAttribute('data-state', 'mine')
  await expect(p.getByTestId('work-release')).toHaveCount(0)
  await p.waitForTimeout(1500)
  expect(await p.evaluate(() => { cancelAnimationFrame(window.__raf); return [...new Set(window.__gone)] })).toEqual([])
  await p.unroute('**/api/work/**')
  // named from what the intake says, on the screen too
  await expect.poll(() => nameOf(inst)).toContain('회의실 의자')
  await expect(p.locator('[data-testid="work-panel"] .case')).toContainText('회의실 의자', { timeout: 15_000 })
  await shot(p, 'pcf02-followed-1280')
  LAST = inst
  expect(p.errors).toEqual([])
})

test('F-PCF-03 결정 — 고른 길로 간다, 「단계 시작」은 다른 것', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, BOARD)
  await startFrom(p, '화이트보드 1개')
  await expect(p.getByTestId('step-ways').locator('li')).toHaveCount(3, { timeout: 60_000 })
  await expect(way(p, '구매 처리')).toBeVisible()
  await expect(goes(p, '구매 처리')).toContainText(`→ 「구매 처리」 단계로 · ${COND['구매 처리']}`)
  await expect(goes(p, '__end__')).toContainText(`→ 건을 끝내요 · ${COND.__end__}`)
  await expect(btn(p, GO)).toHaveCount(0)
  await output(p).fill('소액이라 바로 사도 돼요')
  await shot(p, 'pcf03-decide-1280')
  await way(p, '간이 처리').click()
  await expect(p.getByTestId('work-step')).toContainText('간이 처리')
  await expect(left(p)).toHaveAttribute('data-col', actId('간이 처리'))
  await expect(p.getByTestId('work-panel')).toHaveAttribute('data-reason', 'held')
  await expect(p.getByTestId('work-release')).toHaveText('단계 시작')
  await expect(p.getByTestId('step-screen')).toHaveCount(0)
  await shot(p, 'pcf03-held-1280')
  await p.getByTestId('work-release').click()
  await expect(p.getByTestId('work-panel')).toHaveAttribute('data-reason', 'others', { timeout: 30_000 })
  await p.getByRole('tab', { name: '검토' }).click()
  await expect(p.locator('[data-testid="work-earlier"]:visible')).toContainText('진행 · 간이 처리')
  expect(p.errors).toEqual([])
})

test('F-PCF-04 거부 — 까닭을 적고 끝난다, 되돌아가는 길은 처음 온 곳', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, '/boards')
  await p.getByTestId('board-hub-q').fill('비품 요청', { timeout: 60_000 })
  await p.locator(`[data-testid="board-hub-item"][data-map="${PROC}"]`).click()
  const inst = await startFrom(p, '안마의자 1대')
  await way(p, '__end__').click()
  await expect(p.getByTestId('work-reject-ok')).toBeDisabled()
  await p.getByTestId('work-reject-box').locator('textarea').fill('업무에 필요한 물품이 아니에요')
  await shot(p, 'pcf04-reject-1280')
  await p.getByTestId('work-reject-ok').click()
  await expect(p.getByTestId('work-rejected')).toContainText('「검토」에서 거부했어요 — 까닭: 업무에 필요한 물품이 아니에요', { timeout: 30_000 })
  await expect(left(p)).toHaveAttribute('data-col', '__done')
  await expect(left(p).locator('[data-current="1"]')).toHaveCount(1)
  expect((await S.q('select status::text as s from bpm_proc_inst where proc_inst_id=$1', [inst]))[0].s).toBe('COMPLETED')
  await expect(p.getByTestId('work-step')).toHaveText('완료')
  await p.waitForTimeout(3000)
  await expect(p.getByTestId('work-sent')).toContainText('「거부」로 냈어요 — 이 건은 끝났어요')
  await shot(p, 'pcf04-rejected-1280')
  await left(p).getByTestId('work-board-back').click()
  await expect(cards(p, '__done')).toHaveCount(1, { timeout: 30_000 })
  await p.getByTestId('board-back').click()
  await expect(p.getByTestId('board-hub-q')).toHaveValue('비품 요청')
  expect(p.errors).toEqual([])
})

test('F-PCF-05 앞 단계의 로컬 실행은 접힌다', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, BOARD)
  const inst = await startFrom(p, '복합기 토너 2개')
  const todo = async (task) => (await S.q('select id::text as id from todolist where proc_inst_id=$1 and activity_name=$2', [inst, task]))[0].id
  const [{ id: th }] = await S.q(`select id::text as id from pro_threads where kind='process' and ref=$1 and user_id=$2`, [inst, GARAM.id])
  const put = (todoId, activity, state, text) => S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','local_run',$2)`, [th, { jobId: crypto.randomUUID(), todoId, instId: inst, activity, state, text, agent: 'codex', label: 'Codex',
    person: '윤가람', device: '윤가람의 맥', lines: [], steers: [], suggestions: [], files: [], knowhow: [] }])
  await put(await todo('검토'), '검토', 'failed', '로컬 실행이 멈췄어요: 60분이 지났어요')
  await p.reload()
  await expect(p.locator('.k-local_run')).toBeVisible({ timeout: 60_000 }) // its own step: open
  await expect(p.getByTestId('chat-past-run')).toHaveCount(0)
  await way(p, '구매 처리').click()
  await expect(p.getByTestId('work-step')).toContainText('구매 처리')
  await expect(p.getByTestId('chat-past-run')).toContainText('지난 단계 「검토」의 로컬 실행')
  await expect(p.locator('.k-local_run')).toBeHidden()
  await put(await todo('구매 처리'), '구매 처리', 'done', 'Codex가 끝냈어요')
  await p.reload()
  await expect(p.locator('.k-local_run:visible')).toHaveCount(1, { timeout: 60_000 })
  await p.getByTestId('chat-past-run').scrollIntoViewIfNeeded()
  await shot(p, 'pcf05-runs-1280')
  await p.getByTestId('chat-past-run').locator('summary').click()
  await expect(p.locator('.k-local_run:visible')).toHaveCount(2)
  expect(p.errors).toEqual([])
})

test('F-PCF-06 등록된 정의의 보드도 「＋ 신규」 → 건이 열린다', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/boards/${SD.PID}`)
  await p.getByTestId('board-request-open').click({ timeout: 60_000 })
  const sheet = p.getByTestId('board-request')
  await sheet.locator('[data-field="company"] input').fill('새봄전자(가상)')
  await sheet.locator('[data-field="contact"] input').fill('홍가은(가상)')
  await sheet.locator('[data-field="product"] .choice').first().click()
  await sheet.locator('[data-field="size"] input').fill('300')
  await sheet.locator('[data-field="need"] textarea').fill('결재 흐름을 한곳에서(가상)')
  await sheet.getByRole('button', { name: '시작하기' }).click()
  await expect(p.getByTestId('work-panel')).toHaveAttribute('data-state', 'mine', { timeout: 60_000 })
  await expect(left(p)).toHaveAttribute('data-col', 'a_discovery')
  await expect(left(p).locator('[data-current="1"]')).toHaveCount(1)
  await shot(p, 'pcf06-def-started-1280')
  expect(p.errors).toEqual([])
})

test('F-PCF-07 휴대폰 390 어둡게 — 같은 길', async ({ browser }) => {
  const m = await open(browser, GARAM, PHONE, '/boards', { theme: 'dark' })
  await m.getByTestId('board-hub-q').fill('비품 요청', { timeout: 60_000 })
  await expect(m.getByTestId('board-hub-item')).toHaveCount(1)
  await noSideScroll(m)
  await shot(m, 'pcf07-hub-390-dark')
  await m.getByTestId('board-hub-item').click()
  await expect(m.getByTestId('board-request-open')).toBeVisible({ timeout: 30_000 })
  await noSideScroll(m)
  await shot(m, 'pcf07-board-390-dark')
  await startFrom(m, '택배 상자 20개')
  await noSideScroll(m)
  await shot(m, 'pcf07-intake-390-dark')
  await expect(m.getByTestId('work-step')).toContainText('검토')
  await way(m, '__end__').click()
  await expect(m.getByTestId('work-reject-box')).toBeVisible()
  // the whole box comes above the floating composer by itself: the button can be hit where it is drawn
  await expect.poll(() => m.getByTestId('work-reject-ok').evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })).toBe(true)
  await noSideScroll(m)
  await shot(m, 'pcf07-decide-390-dark')
  await m.getByTestId('work-back').click()
  await expect(left(m)).toHaveAttribute('data-col', actId('검토'))
  await expect(left(m).locator('[data-current="1"]')).toHaveCount(1)
  await left(m).getByTestId('work-board-back').click()
  await m.getByTestId('board-back').click()
  await expect(m.getByTestId('board-hub-q')).toHaveValue('비품 요청')
  expect(m.errors).toEqual([])
})

test('F-PCF-08 PC 어둡게 · 영어 · 관찰 단계', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, `/boards/map/${encodeURIComponent(WATCH)}`)
  await expect(p.getByTestId('board-request-open')).toBeDisabled({ timeout: 60_000 })
  await expect(p.getByTestId('board-start-why')).toContainText('관찰 단계')
  const k = await open(browser, GARAM, WIDE, BOARD, { theme: 'dark' })
  await cards(k, actId('검토')).first().click({ timeout: 60_000 })
  await expect(k.getByTestId('step-ways').locator('li')).toHaveCount(3, { timeout: 60_000 })
  await shot(k, 'pcf08-decide-1280-dark')
  const e = await open(browser, GARAM, WIDE, '/boards', { lang: 'en' })
  await expect(e.getByTestId('board-hub-q')).toHaveAttribute('placeholder', 'Find by process name', { timeout: 60_000 })
  await shot(e, 'pcf08-hub-1280-en')
  await e.goto(BOARD)
  await expect(e.getByTestId('board-request-open')).toHaveText('＋ New')
  await cards(e, actId('검토')).first().click()
  await expect(btn(e, 'Go on · 구매 처리')).toBeVisible({ timeout: 60_000 })
  await shot(e, 'pcf08-decide-1280-en')
  expect([...p.errors, ...k.errors, ...e.errors]).toEqual([])
})

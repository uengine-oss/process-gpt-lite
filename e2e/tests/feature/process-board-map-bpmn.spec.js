// 프로세스 지도의 프로세스도 보드 · 보드를 BPMN 으로 보기(change openspec/changes/process-board-map-bpmn — 설계 design.md, 서버
// server/lib/boards/mapBoard.js · routes/boards.js GET /boards/map/:key, 화면 src/views/BoardView.vue · components/board/boardBpmn.js).
// PO 12-25: 「보드는 만들어지는게 아니라, 그 정의를 읽어서 곧바로 UI 가 만들어지는거지」 · 「보드 뷰에서도 BPMN 으로 보기하고 교차시킬 수 있음 (프로세스
// 뷰에서는 각 타스크 아이콘에 몇건이 걸려있는지 히트맵 뷰가 보이고, 태스크를 클릭하면 해당 건에 걸린 액티비티들이 보이도록」.
//   F-PBM-01 (PC 1280 · 밝게) 보드 목록에 지도의 프로세스 「견적 요청 처리(가상)」 → 그 보드: 열 = 지도 정의의 단계(그때 읽음) · 카드 = 건이 지금 있는
//            단계 · 병목 견적서 작성 3건. 보드 · 목록을 읽어도 정의 · 양식 · 연결 행 · 회사 그래프에 아무것도 쓰지 않음
//   F-PBM-02 (PC) 「BPMN」 — 단계마다 걸린 건 수(배지 = 칸반의 카드 수) · 병목은 붉게, 단계를 누르면 그 단계의 건 목록. 주소에 보기 · 단계가 남아
//            다시 읽어도 그대로, 거르기(찾는 말)는 두 보기를 오가도 그대로이고 배지 수도 거른 대로
//   F-PBM-03 (PC) 단계의 건을 누르면 그 단계의 업무 화면 — 윤가람의 「견적서 작성」을 승인하면 지도 엔진이 「고객 회신」으로 옮기고 보드에 그대로 보임
//   F-PBM-04 (PC · 휴대폰 390 어둡게 · 영어) 등록된 정의(영업 관리(가상))의 보드도 BPMN 으로 — 계약 승인 병목 · 4건, 칸반은 예전 그대로(열 8개)
//   F-PBM-05 (PC) 보드에서 연 건(design D7 · PO 12-25 13:37 녹화) — 왼쪽은 그 보드의 그 열만(같은 거르기 · 연 건 표시) · 다른 건을 누르면 오른쪽만
//            바뀜 · 「‹ 보드」는 거른 보드 그대로, BPMN 의 단계 목록에서 열면 그 단계의 건, 등록된 정의의 보드도 같음
//   F-PBM-06 (휴대폰 390 · 어둡게) 보드에서 연 건은 목록 ↔ 업무 화면 — 업무 화면의 「‹」 → 그 열 목록 → 「‹ 보드」
// 자기 스택(lib/localStack.js — 회사 pbmb-ui, 회사 그래프는 메모리 대역 graph: true, 실행 엔진은 지도에서 바로 PRO_ONTO_ENGINE=map). 모델 ·
// deepagents · Process GPT 엔진은 없는 주소(이 시험의 단계는 사람의 것). 지도 건은 윤가람이 화면과 같은 경로(POST /api/ontology/cases ·
// …/move)로 시작하고 옮긴다. 사람 · 회사는 지어낸 것(가나정밀 — 윤가람: 영업, 도윤서: 설계, 한서윤: 관리자).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run pbmb -- npx playwright test --project=feature tests/feature/process-board-map-bpmn.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'e2e/test-results/shots/process-board-map-bpmn')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'pbmb-ui'
const PROC = 'p:pbmb-quote'
const NAME = '견적 요청 처리(가상)'
const TASKS = [['요청 검토', '영업'], ['현장 실측', '설계'], ['견적서 작성', '영업'], ['고객 회신', '영업']]
const SD = await import(path.join(REPO, 'server/scripts/salesBoardDemo.mjs'))
// the BPMN element id of a map step (server/lib/ontology/run.js actId — the board's column key)
const actId = (task) => `t_${crypto.createHash('sha1').update(String(task)).digest('hex').slice(0, 10)}`
const BOARD = `/boards/map/${encodeURIComponent(PROC)}`

let S, GARAM, DOYUN, SEO
const CAST = () => [GARAM, DOYUN, SEO].filter(Boolean)
const CASES = {}
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
const openTasks = async (caseId) => (await S.q(`select t.activity_name from pro_po_cases c join todolist t on t.proc_inst_id = c.instances[cardinality(c.instances)]
                                                where c.id::text=$1 and t.status::text not in ('DONE','CANCELLED','SUBMITTED') order by 1`, [caseId])).map((r) => r.activity_name)

test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 9471, webFrom: 5871, graph: true, graphPort: 9226, env: {
    PRO_ONTO_ENGINE: 'map', PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
    PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0',
    PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  console.log(`[process-board-map-bpmn] BFF ${S.apiPort} · web ${S.webPort}`)
  await S.graph.seed({
    tasks: TASKS.map(([key, role], i) => ({ key, role, n: 20, entry_share: i ? 0 : 1, definition_md: `---\nrole: ${role}\n---\n${key} — 받은 내용을 확인하고 결과를 적는다(가상)` })),
    processes: [{ key: PROC, name: NAME, tasks: TASKS.map(([k]) => k), entries: ['요청 검토'], status: 'adopted', cases: 20 }],
    next: [...TASKS.slice(1).map(([to], i) => ({ from: TASKS[i][0], to, p: 1, n: 20 })), { from: TASKS.at(-1)[0], to: '__end__', p: 1, n: 20 }],
  })
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person('pro-rt-pbmb-garam@uengine.org', '윤가람'))
  DOYUN = await again(() => S.person('pro-rt-pbmb-doyun@uengine.org', '도윤서'))
  SEO = await again(() => S.person('pro-rt-pbmb-seo@uengine.org', '한서윤'))
  for (const p of CAST()) { await again(() => S.join(p)); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, CAST().map((p) => p.id)])
  for (const [p, role] of [[GARAM, '영업'], [DOYUN, '설계'], [GARAM, '영업 담당'], [DOYUN, '프리세일즈'], [SEO, '보안 담당'], [SEO, '영업 팀장']]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  // the map's cases — started by 윤가람 (the start card's own route) and moved to where they are
  for (const [k, subject, at] of [['a', '가온상사 견적', null], ['b', '나래물산 견적', '현장 실측'], ['c', '다솜가구 견적', '견적서 작성'], ['d', '라온전자 견적', '견적서 작성'],
    ['e', '마루식품 견적', '견적서 작성'], ['f', '바다상사 견적', '고객 회신']]) {
    const r = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 검토', subject, body: `${subject} — 교육장 인테리어(가상)`, customer: subject.split(' ')[0], kind: 'manual' })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    CASES[k] = { id: r.body.caseId, subject }
    if (at) expect((await call(GARAM, 'POST', `/ontology/cases/${r.body.caseId}/move`, { task: at, reason: '시험 배치' })).status).toBe(200)
    await expect.poll(() => openTasks(r.body.caseId), { timeout: 30_000 }).toEqual([at || '요청 검토'])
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
  for (const t of ['pro_po_cases', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_step_ui', 'pro_case_lanes', 'pro_instance_projects', 'notifications']) {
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
// (a step's count: its chips — zoomed far out, a smaller one stands for them)
const badge = (p, id) => p.locator(`[data-testid="board-bpmn-count"][data-element="${id}"]:not(.compact)`)
const shape = (p, id) => p.locator(`[data-testid="board-bpmn"] .djs-element[data-element-id="${id}"]`)
const drawn = async (p) => expect(p.locator('[data-testid="board-bpmn"] .bpmn[data-ready="1"]')).toBeVisible({ timeout: 60_000 })
// what the board stores: nothing — the definitions · forms · links of the company, and the graph's writes
const stored = async () => ({
  defs: (await S.q('select count(*)::int as n from proc_def where tenant_id=$1', [TENANT]))[0].n,
  forms: (await S.q('select count(*)::int as n from form_def where tenant_id=$1', [TENANT]))[0].n,
  links: (await S.q('select count(*)::int as n from pro_def_links where tenant_id=$1', [TENANT]))[0].n,
  graph: await S.graph.writes(),
})

test('F-PBM-01 지도의 프로세스도 보드 — 정의를 그때 읽은 열 · 건이 지금 있는 곳 · 저장하는 것 없음', async ({ browser }) => {
  const before = await stored()
  const p = await open(browser, SEO, WIDE, '/boards')
  const item = p.locator(`[data-testid="board-hub-item"][data-map="${PROC}"]`)
  await expect(item).toBeVisible({ timeout: 60_000 })
  await expect(item.getByTestId('board-hub-map-tag')).toHaveText('프로세스 지도 · 자동')
  await expect(item).toContainText('진행 중 6건')
  await shot(p, 'pbm01-hub-1280')
  await item.click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-kind', 'map', { timeout: 30_000 })
  expect(p.url()).toContain(BOARD)
  // the columns: the map's four steps as its definition has them now, and 「완료」
  await expect(p.locator('section.col .sn')).toHaveText([...TASKS.map(([k]) => k), '완료'])
  for (const [k, n] of [['요청 검토', 1], ['현장 실측', 1], ['견적서 작성', 3], ['고객 회신', 1]]) await expect(cards(p, actId(k))).toHaveCount(n)
  await expect(col(p, actId('견적서 작성'))).toHaveClass(/neck/)
  await expect(p.getByTestId('board-summary')).toContainText('병목은 견적서 작성 — 3건')
  await expect(p.getByTestId('board-map-link')).toBeVisible()
  await expect(p.getByTestId('board-request-open')).toHaveText('＋ 신규') // (change process-board-case-flow)
  await shot(p, 'pbm01-map-board-1280')
  expect(await stored()).toEqual(before)
  expect(p.errors).toEqual([])
})

test('F-PBM-02 BPMN — 단계마다 걸린 건 수 · 병목 · 단계를 누르면 그 건들, 보기 · 단계 · 거르기는 그대로', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, BOARD)
  await expect(p.getByTestId('board')).toBeVisible({ timeout: 60_000 })
  await p.getByTestId('board-view-bpmn').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-view', 'bpmn')
  expect(new URL(p.url()).searchParams.get('view')).toBe('bpmn')
  await drawn(p)
  // a badge on every step with cases = the kanban's cards there; the bottleneck red
  for (const [k, n] of [['요청 검토', 1], ['현장 실측', 1], ['고객 회신', 1]]) {
    await expect(badge(p, actId(k))).toHaveText(`${n}건`)
    await expect(shape(p, actId(k))).toHaveAttribute('data-count', String(n))
  }
  await expect(badge(p, actId('견적서 작성'))).toHaveText('병목 · 3건')
  await expect(shape(p, actId('견적서 작성'))).toHaveClass(/fl-bott/)
  await shot(p, 'pbm02-bpmn-1280')
  // a step pressed: its cases
  await shape(p, actId('견적서 작성')).click()
  const list = p.getByTestId('board-task-cases')
  await expect(list).toHaveAttribute('data-col', actId('견적서 작성'))
  await expect(list.getByTestId('board-task-count')).toHaveText('3건')
  await expect(list.getByTestId('board-task-case')).toHaveCount(3)
  await expect(list.getByTestId('board-task-case')).toContainText(['견적', '견적', '견적'])
  expect(new URL(p.url()).searchParams.get('task')).toBe(actId('견적서 작성'))
  await shot(p, 'pbm02-bpmn-task-1280')
  // the same step again closes the list, once more opens it; ✕ closes it too
  await shape(p, actId('견적서 작성')).click()
  await expect(list).not.toHaveAttribute('data-col', /./)
  await expect(list.locator('.pickme')).toBeVisible()
  expect(new URL(p.url()).searchParams.get('task')).toBeNull()
  await shape(p, actId('견적서 작성')).click()
  await expect(list).toHaveAttribute('data-col', actId('견적서 작성'))
  await list.getByRole('button', { name: '단계 고르기 풀기' }).click()
  await expect(list.locator('.pickme')).toBeVisible()
  await shape(p, actId('견적서 작성')).click()
  await expect(list).toHaveAttribute('data-col', actId('견적서 작성'))
  // the address keeps the view and the step
  await p.reload()
  await drawn(p)
  await expect(p.getByTestId('board-task-cases')).toHaveAttribute('data-col', actId('견적서 작성'))
  // a filter narrows both views alike
  await p.getByTestId('board-filter-q').fill('라온')
  await expect(badge(p, actId('견적서 작성'))).toHaveText('병목 · 1건')
  await expect(badge(p, actId('요청 검토'))).toHaveCount(0)
  await expect(p.getByTestId('board-task-cases').getByTestId('board-task-case')).toHaveCount(1)
  await p.getByTestId('board-view-kanban').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-view', 'kanban')
  await expect(p.getByTestId('board-filter-q')).toHaveValue('라온')
  await expect(p.locator('[data-testid="board-card-item"]:not([data-shadow])')).toHaveCount(1)
  await p.getByTestId('board-view-bpmn').click()
  await drawn(p)
  await expect(p.getByTestId('board-task-cases')).toHaveAttribute('data-col', actId('견적서 작성'))
  expect(p.errors).toEqual([])
})

test('F-PBM-03 단계의 건 → 업무 화면 — 승인이 지도 엔진에 닿아 다음 단계로', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `${BOARD}?view=bpmn&task=${actId('견적서 작성')}`)
  await drawn(p)
  const it = p.getByTestId('board-task-case').filter({ hasText: CASES.c.subject })
  await expect(it).toBeVisible()
  await it.click()
  await expect(p.getByTestId('work-panel')).toBeVisible({ timeout: 60_000 })
  expect(p.url()).toMatch(/\/routines\/onto-map\.[^/]+\/work/)
  await expect(p.getByTestId('work-step')).toContainText('견적서 작성')
  const out = p.getByTestId('work-output')
  await expect(out).toBeVisible()
  await out.locator('textarea, input[type="text"]').first().fill('교육장 30석 — 2,400만 원(가상), 공사 3주')
  await shot(p, 'pbm03-work-1280')
  await p.getByTestId('work-output').getByRole('button', { name: '승인', exact: true }).click()
  await expect.poll(() => openTasks(CASES.c.id), { timeout: 30_000 }).toEqual(['고객 회신'])
  // the screen follows the case: 고객 회신 is 윤가람's too — what she handed in stays said, and the next step's output is there to fill
  // (the 12-25 demo recording: the line hid the next step's form)
  await expect(p.getByTestId('work-step')).toContainText('고객 회신', { timeout: 30_000 })
  await expect(p.getByTestId('work-sent')).toBeVisible()
  await expect(p.getByTestId('work-output').locator('textarea, input[type="text"]').first()).toBeVisible()
  await expect(p.getByTestId('work-output').getByRole('button', { name: '승인', exact: true })).toBeVisible()
  await p.goto(`${BOARD}?view=bpmn`)
  await drawn(p)
  await expect(shape(p, actId('견적서 작성'))).toHaveAttribute('data-count', '2')
  await expect(shape(p, actId('고객 회신'))).toHaveAttribute('data-count', '2')
  await shot(p, 'pbm03-after-1280')
  expect(p.errors).toEqual([])
})

test('F-PBM-04 등록된 정의의 보드도 BPMN — 칸반은 그대로(PC · 휴대폰 어둡게 · 영어)', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, `/boards/${SD.PID}`)
  await expect(p.getByTestId('board')).toHaveAttribute('data-kind', 'def', { timeout: 60_000 })
  await expect(p.locator('section.col')).toHaveCount(8)
  await expect(cards(p, 'a_approve')).toHaveCount(4)
  await p.getByTestId('board-view-bpmn').click()
  await drawn(p)
  await expect(badge(p, 'a_approve')).toHaveText('병목 · 4건')
  await expect(shape(p, 'a_approve')).toHaveClass(/fl-bott/)
  await shape(p, 'a_approve').click()
  await expect(p.getByTestId('board-task-cases').getByTestId('board-task-case')).toHaveCount(4)
  await shot(p, 'pbm04-def-bpmn-1280')
  await p.getByTestId('board-view-kanban').click()
  await expect(p.locator('section.col')).toHaveCount(8)
  expect(p.errors).toEqual([])
  const m = await open(browser, SEO, PHONE, `${BOARD}?view=bpmn&task=${actId('견적서 작성')}`, { theme: 'dark' })
  await drawn(m)
  await expect(m.getByTestId('board-task-cases').getByTestId('board-task-case').first()).toBeVisible()
  await noSideScroll(m)
  await shot(m, 'pbm04-map-bpmn-390-dark')
  const e = await open(browser, SEO, WIDE, `${BOARD}?view=bpmn`, { lang: 'en' })
  await drawn(e)
  await expect(e.getByTestId('board-view-kanban')).toHaveText('Kanban')
  await expect(badge(e, actId('견적서 작성'))).toContainText('Bottleneck')
  await shot(e, 'pbm04-map-bpmn-1280-en')
  expect([...m.errors, ...e.errors]).toEqual([])
})

// ---- 보드에서 연 건: 왼쪽은 그 열만 · 오른쪽은 업무 화면 · 「‹ 보드」는 보드 그대로(PO 12-25 녹화 — design.md D7) ----
const left = (p) => p.getByTestId('work-board-list')
test('F-PBM-05 보드에서 연 건 — 왼쪽은 그 열만 · 다른 건으로 바꾸기 · 되돌아가면 거른 보드 그대로(지도 · 등록된 정의 · BPMN 에서)', async ({ browser }) => {
  // (지도 프로세스 · 칸반) 찾는 말로 거른 보드에서 「견적서 작성」의 건 하나
  const p = await open(browser, SEO, WIDE, `${BOARD}?q=${encodeURIComponent('견적')}`)
  await expect(cards(p, actId('견적서 작성'))).toHaveCount(2, { timeout: 60_000 })
  await cards(p, actId('견적서 작성')).filter({ hasText: CASES.e.subject }).click()
  await expect(p.getByTestId('work-panel')).toBeVisible({ timeout: 60_000 })
  await expect(left(p)).toHaveAttribute('data-col', actId('견적서 작성'))
  await expect(p.getByTestId('routine-list')).toHaveCount(0)
  await expect(left(p).getByTestId('work-board-col')).toContainText('견적서 작성')
  await expect(left(p).getByTestId('work-board-card')).toHaveCount(2)
  await expect(left(p).locator('[data-testid="work-board-card"][data-current="1"]')).toContainText(CASES.e.subject)
  await expect(left(p).getByTestId('work-board-filtered')).toBeVisible()
  await shot(p, 'pbm05-master-detail-1280')
  // another card of the column: the right side changes, the left stays
  const first = new URL(p.url()).pathname
  await left(p).getByTestId('work-board-card').filter({ hasText: CASES.d.subject }).click()
  await expect.poll(() => new URL(p.url()).pathname).not.toBe(first)
  await expect(left(p).locator('[data-testid="work-board-card"][data-current="1"]')).toContainText(CASES.d.subject)
  await expect(p.getByTestId('work-step')).toContainText('견적서 작성')
  await expect(left(p).getByTestId('work-board-card')).toHaveCount(2)
  // 「‹ 보드」: the whole board, as it was (the filter kept)
  await left(p).getByTestId('work-board-back').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-view', 'kanban', { timeout: 30_000 })
  await expect(p.getByTestId('board-filter-q')).toHaveValue('견적')
  await expect(p.locator('section.col')).toHaveCount(5)

  // (BPMN 에서) 단계의 건 목록에서 연 건: 왼쪽은 그 단계의 건, 업무 화면의 「‹」는 BPMN 보드 그대로
  await p.goto(`${BOARD}?view=bpmn&task=${actId('견적서 작성')}`)
  await drawn(p)
  await p.getByTestId('board-task-case').filter({ hasText: CASES.d.subject }).click()
  await expect(left(p)).toHaveAttribute('data-view', 'bpmn', { timeout: 60_000 })
  await expect(left(p)).toHaveAttribute('data-col', actId('견적서 작성'))
  await expect(left(p)).toContainText('BPMN 에서 고른 단계')
  await shot(p, 'pbm05-master-detail-from-bpmn-1280')
  await p.getByTestId('work-back').click()
  await drawn(p)
  await expect(p.getByTestId('board')).toHaveAttribute('data-view', 'bpmn')
  await expect(p.getByTestId('board-task-cases')).toHaveAttribute('data-col', actId('견적서 작성'))

  // (등록된 정의) 계약 승인의 건: 왼쪽은 그 열 넷
  await p.goto(`/boards/${SD.PID}?owner=${SEO.id}`)
  await expect(cards(p, 'a_approve')).toHaveCount(4, { timeout: 60_000 })
  await cards(p, 'a_approve').first().click()
  await expect(left(p)).toHaveAttribute('data-col', 'a_approve', { timeout: 60_000 })
  await expect(left(p).getByTestId('work-board-card')).toHaveCount(4)
  await expect(left(p).locator('[data-testid="work-board-card"][data-current="1"]')).toHaveCount(1)
  await shot(p, 'pbm05-master-detail-def-1280')
  await left(p).getByTestId('work-board-back').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-kind', 'def', { timeout: 30_000 })
  expect(new URL(p.url()).searchParams.get('owner')).toBe(SEO.id)
  // a parallel case (다온물류 — 제안 · 데모 ∥ 보안 검토) on a filtered board: switching its step on the work screen keeps the board — the left
  // is the other column, 「건 전체 보기」 keeps it too, and 「‹ 보드」 is still the filtered board (verify B4-1 · B4-3)
  await p.goto(`/boards/${SD.PID}?q=${encodeURIComponent('다온')}`)
  await col(p, 'a_demo').locator('[data-testid="board-card-item"]').filter({ hasText: '다온물류' }).first().click()
  await expect(left(p)).toHaveAttribute('data-col', 'a_demo', { timeout: 60_000 })
  await p.getByTestId('work-parallel').getByRole('tab', { name: '보안 검토' }).click()
  await expect(p.getByTestId('work-step')).toContainText('보안 검토')
  expect(new URL(p.url()).searchParams.get('from')).toBe(`/boards/${SD.PID}?q=${encodeURIComponent('다온')}`)
  await expect(left(p)).toHaveAttribute('data-col', 'a_security')
  await expect(left(p).locator('[data-testid="work-board-card"][data-current="1"]')).toContainText('다온물류')
  await p.getByTestId('work-full').click()
  await expect(p).toHaveURL(/\/routines\/[^/?]+\?/)
  await expect(left(p)).toHaveAttribute('data-col', 'a_security')
  await left(p).getByTestId('work-board-back').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-kind', 'def', { timeout: 30_000 })
  expect(new URL(p.url()).searchParams.get('q')).toBe('다온')
  expect(p.errors).toEqual([])
})

test('F-PBM-06 휴대폰 — 보드에서 연 건은 목록 ↔ 업무 화면(390 · 어둡게)', async ({ browser }) => {
  const m = await open(browser, SEO, PHONE, BOARD, { theme: 'dark' })
  await expect(cards(m, actId('견적서 작성')).first()).toBeAttached({ timeout: 60_000 })
  await cards(m, actId('견적서 작성')).filter({ hasText: CASES.d.subject }).click()
  await expect(m.getByTestId('work-panel')).toBeVisible({ timeout: 60_000 })
  await expect(left(m)).toHaveCount(0)
  await noSideScroll(m)
  await shot(m, 'pbm06-detail-390-dark')
  // 「‹」: the column's list (the case's page gives way to it)
  await m.getByTestId('work-back').click()
  await expect(left(m)).toBeVisible()
  await expect(m.getByTestId('work-panel')).toHaveCount(0)
  await expect(left(m).getByTestId('work-board-card')).toHaveCount(2)
  await noSideScroll(m)
  await shot(m, 'pbm06-list-390-dark')
  await left(m).getByTestId('work-board-card').filter({ hasText: CASES.e.subject }).click()
  await expect(m.getByTestId('work-panel')).toBeVisible({ timeout: 60_000 })
  await expect(left(m)).toHaveCount(0)
  await m.getByTestId('work-back').click()
  await left(m).getByTestId('work-board-back').click()
  await expect(m.getByTestId('board')).toHaveAttribute('data-kind', 'map', { timeout: 30_000 })
  expect(m.errors).toEqual([])
})

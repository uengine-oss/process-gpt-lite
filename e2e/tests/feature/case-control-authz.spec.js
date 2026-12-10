// 건을 다루는 동작의 권한 확인 맞추기(change openspec/changes/case-control-authz · 스펙 openspec/specs/map-case-view): 「다른 일로 옮기기」는 건을 맡은
// 사람(시작한 사람) · 관리자만 — 서버가 확인하고(403), 화면은 건 응답의 controls.mine 으로 단추를 감춘다.
//   F-CCA-01 건을 맡지 않은 참여자(정하윤 — 그 건의 「현장 실측」을 맡음, 관리자 아님): 인스턴스 화면 「이 건 다루기」에 역할마다 맡는 사람은 보이고
//            「바꾸기」 · 「다른 일로 옮기기」 · 「멈추기」는 없다(PC 1280 · 휴대폰 390 밤). 서버에 옮기기를 보내도 403, 건은 그대로
//   F-CCA-02 건을 맡은 사람(윤가람 — 시작한 사람): 같은 화면에 「다른 일로 옮기기」가 있고, 「견적서 작성」을 골라 옮기면 「…옮겼어요」 · 건이 그 일에서
//            이어지고 원장에 윤가람 · 근거 owner(PC 1280 · 휴대폰 390)
//   F-CCA-03 회사 지도의 건 패널: 정하윤에게는 「다른 일로 옮기기」 칸 · 「바꾸기」가 없고, 윤가람에게는 있다(PC 1280)
// 자기 스택(lib/localStack.js: 회사 cca-ui 의 BFF + Vite — 9301~ · 5701~ 의 빈 곳, 회사 그래프는 메모리 대역 graph: true, 실행 엔진은 지도에서 바로
// PRO_ONTO_ENGINE=map). 모델 · deepagents 는 없는 주소(부르면 실패 — 이 시험의 단계는 사람의 것). 건은 윤가람이 화면과 같은 경로(POST
// /api/ontology/cases)로 「현장 실측」부터 시작한다 — 「현장 실측」은 설계 역할(정하윤)의 단계다. 사람 · 회사는 지어낸 것이다(가나정밀 · 윤가람 · 정하윤).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run cca -- npx playwright test --project=feature tests/feature/case-control-authz.spec.js --workers=1
// 고치기 전 코드에서 돌리면(CCA_BEFORE=1 — 사진 이름만 바뀜) 정하윤에게 「다른 일로 옮기기」가 보이고 서버가 옮기기를 받아 F-CCA-01 이 실패한다.
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/map-case-view/e2e/results')
const BEFORE = !!process.env.CCA_BEFORE
const name = (n) => (BEFORE ? `${n}-before` : n)
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'cca-ui'
const PROC = 'p:cca-ui-quote'
const PROC_NAME = '견적 요청 처리'
const TASKS = [['요청 검토', '영업'], ['현장 실측', '설계'], ['견적서 작성', '영업'], ['정밀 견적', '영업'], ['고객 회신', '영업']]
const SUBJECT = '[견적 요청] 가나정밀 교육장 인테리어'

let S, GARAM, HAYUN, CASE, INST
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
const openTasks = async () => (await S.q(`select activity_name from todolist where proc_inst_id=$1 and status::text not in ('DONE','CANCELLED') order by activity_name`, [INST])).map((r) => r.activity_name)

test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 9301, webFrom: 5701, graph: true, graphPort: 9186, env: {
    PRO_ONTO_ENGINE: 'map', PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
    PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE,
  } })
  console.log(`[case-control-authz] stack on BFF ${S.apiPort} · web ${S.webPort}${BEFORE ? ' (before)' : ''}`)
  await S.graph.seed({
    tasks: TASKS.map(([key, role]) => ({ key, role, n: 20 })),
    processes: [{ key: PROC, name: PROC_NAME, tasks: TASKS.map(([k]) => k), entries: ['요청 검토', '현장 실측'], status: 'adopted', cases: 20 }],
    next: [{ from: '요청 검토', to: '현장 실측', p: 1, n: 20 }, { from: '현장 실측', to: '견적서 작성', p: 0.7, n: 14 }, { from: '현장 실측', to: '정밀 견적', p: 0.3, n: 6 },
      { from: '견적서 작성', to: '고객 회신', p: 1, n: 14 }, { from: '정밀 견적', to: '고객 회신', p: 1, n: 6 }, { from: '고객 회신', to: '__end__', p: 1, n: 20 }],
  })
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person('pro-rt-cca-garam@uengine.org', '윤가람'))
  HAYUN = await again(() => S.person('pro-rt-cca-hayun@uengine.org', '정하윤'))
  for (const p of [GARAM, HAYUN]) await again(() => S.join(p))
  await S.q('update users set is_admin=false where id = any($1::uuid[])', [[GARAM.id, HAYUN.id]])
  for (const [p, role] of [[GARAM, '영업'], [HAYUN, '설계']]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  // 윤가람 starts the case at 현장 실측 (정하윤's step) — the same route the card's 「진행」 takes
  const r = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '현장 실측', subject: SUBJECT, body: '3층 교육장(30석) 인테리어 견적을 부탁드립니다.' })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  CASE = r.body.caseId
  INST = r.body.instId
  await expect.poll(openTasks, { timeout: 30_000 }).toEqual(['현장 실측'])
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  const cases = await S.q('select id::text as id from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])
  for (const c of cases) for (const t of ['pro_case_steps', 'pro_case_runs']) await S.q(`delete from ${t} where case_id=$1`, [c.id]).catch(() => {})
  await S.q(`delete from notifications where url in (select '/todolist/' || id::text from todolist where tenant_id=$1)`, [TENANT]).catch(() => {})
  for (const t of ['pro_po_cases', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_step_ui', 'pro_case_lanes', 'notifications']) {
    await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  const ids = [GARAM, HAYUN].filter(Boolean).map((p) => p.id)
  for (const id of ids) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, id]).catch(() => {})
    await S.q('delete from notifications where user_id=$1', [id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
  }
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  // (the company's own rows — the server's 업무 에이전트 account it made on first use)
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where id::text = any($1)', [ids]).catch(() => {})
  await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme === 'dark' ? 'dark' : 'light' })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, n, loc = null) => { await calm(p); await p.waitForTimeout(300); await (loc || p).screenshot({ path: path.join(SHOTS, `${name(n)}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
// the case's instance page, its 「이 건 다루기」 in view
async function instancePage(p) {
  await p.goto(`/routines/${encodeURIComponent(INST)}`)
  await expect(p.locator('[data-test="instance-map-case"]')).toBeVisible({ timeout: 60_000 })
  const manage = p.getByTestId('map-case-manage')
  await expect(manage.getByTestId('onto-case-bindings')).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('[data-test="map-case-controls"]')).toBeVisible()
  await manage.scrollIntoViewIfNeeded()
  return manage
}

test('F-CCA-01 건을 맡지 않은 참여자 — 「이 건 다루기」에 옮기기 · 멈추기가 없고, 서버도 403', async ({ browser }) => {
  for (const [opts, theme, n] of [[DESK, 'light', 'f-cca-01-member-1280'], [PHONE, 'dark', 'f-cca-01-member-390-dark']]) {
    const p = await open(browser, HAYUN, opts, { theme })
    const manage = await instancePage(p)
    await expect(manage).toContainText('설계')
    await expect(manage).toContainText('정하윤')
    // (the picture first — before the fix it shows what this person was offered)
    await shot(p, n)
    await expect(p.getByTestId('onto-case-move-open')).toHaveCount(0)
    await expect(manage.getByTestId('onto-binding-change')).toHaveCount(0)
    await expect(p.getByTestId('onto-case-pause')).toHaveCount(0)
    await noSideScroll(p)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  // the server is what counts: the same move straight to the route is refused and the case stays where it is
  const r = await call(HAYUN, 'POST', `/ontology/cases/${CASE}/move`, { task: '견적서 작성', reason: '바로 견적서로' })
  expect(r.status, JSON.stringify(r.body)).toBe(403)
  expect(await openTasks()).toEqual(['현장 실측'])
  expect((await S.q(`select count(*)::int as n from pro_policy_decisions where tenant_id=$1 and user_id=$2`, [TENANT, HAYUN.id]))[0].n).toBe(0)
})

test('F-CCA-02 건을 맡은 사람 — 「다른 일로 옮기기」로 옮기면 건이 그 일에서 이어지고, 원장에 누가 · 근거', async ({ browser }) => {
  const phone = await open(browser, GARAM, PHONE)
  await instancePage(phone)
  await expect(phone.getByTestId('onto-case-move-open')).toBeVisible()
  await expect(phone.getByTestId('map-case-manage').getByTestId('onto-binding-change')).toHaveCount(2)
  await expect(phone.getByTestId('onto-case-pause')).toBeVisible()
  await noSideScroll(phone)
  await shot(phone, 'f-cca-02-owner-390')
  await phone.context().close()

  const p = await open(browser, GARAM, DESK)
  const manage = await instancePage(p)
  await manage.getByTestId('onto-case-move-open').click()
  await manage.getByTestId('onto-case-move-task').selectOption('견적서 작성')
  await manage.locator('input[placeholder="옮기는 이유(선택)"]').fill('현장 실측은 지난주에 끝냈어요')
  await shot(p, 'f-cca-02-owner-move-1280')
  await manage.getByTestId('onto-case-move-apply').click()
  await expect(manage).toContainText('「견적서 작성」으로 옮겼어요', { timeout: 30_000 })
  await expect.poll(openTasks, { timeout: 30_000 }).toEqual(['견적서 작성'])
  const [led] = await S.q(`select user_id::text as user_id, facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.case.move' order by created_at desc limit 1`, [TENANT])
  expect([led?.user_id, led?.facts?.as, led?.facts?.via, led?.facts?.task]).toEqual([GARAM.id, 'owner', 'move', '견적서 작성'])
  await shot(p, 'f-cca-02-owner-moved-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CCA-03 회사 지도의 건 패널 — 맡지 않은 사람에게는 옮기기 칸이 없고, 맡은 사람에게는 있다', async ({ browser }) => {
  for (const [who, has, n] of [[HAYUN, false, 'f-cca-03-panel-member-1280'], [GARAM, true, 'f-cca-03-panel-owner-1280']]) {
    const p = await open(browser, who, DESK)
    await p.goto(`/process-map?proc=${encodeURIComponent(PROC)}&case=${encodeURIComponent(CASE)}`)
    const panel = p.getByTestId('onto-case-panel')
    await expect(panel).toBeVisible({ timeout: 90_000 })
    await expect(panel.getByTestId('onto-case-entry')).toBeVisible({ timeout: 30_000 })
    if (has) await expect(panel.getByTestId('onto-case-move-open')).toBeVisible()
    else await expect(panel.getByTestId('onto-case-move-open')).toHaveCount(0)
    await expect(panel.getByTestId('onto-binding-change')).toHaveCount(has ? 2 : 0)
    await panel.getByTestId('onto-case-entry').scrollIntoViewIfNeeded()
    await shot(p, n)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

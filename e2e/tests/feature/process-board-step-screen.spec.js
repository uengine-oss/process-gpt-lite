// 단계의 화면 · 문서 · 활동 · 「누가 할 수 있나요?」(change openspec/changes/process-board-case-flow, design.md D8–D14 — 화면 src/components/board/
// StepScreen · StepDocument · StepActivity · PermitHelp, 서버 server/lib/stepUi · lib/boards). 예제 「부품 문의 답변(가상)」(server/scripts/replyReviewDemo.mjs).
//   F-PSS-01 (PC, 등록된 정의) 문서 초안 쓰기 → 편집기로 열림 → 고친 글 → 맞춘 화면으로 바꿔도 적은 값 그대로 → 내면 고른 길로, 서버에 둔 문서가 함께
//   F-PSS-02 (PC · 키보드만) 「누가 할 수 있나요?」 Enter · Space · Esc, 꺼진 단추도 초점을 받고 누르면 그 자리의 설명 · 닫으면 제자리로
//   F-PSS-03 (휴대폰 390 어둡게) 아래에서 올라오는 설명 · 꺼진 단추 · 가로로 넘치지 않음
//   F-PSS-04 (지도 엔진) 같은 화면 · 같은 까닭 — 영업 팀장만 가는 길은 영업 팀장이 누른다
//   F-PSS-05 문서의 다른 상태 — 쓰는 중 · 멈춤 · 쓰는 이가 없는 꼴(영상: 올리면 재생기)
//   F-PSS-06 에이전트가 하는 일 — 기다림 · 요약 · 자세히, 모델이 답하지 않으면 남긴 메모만
//   F-PSS-07 채팅의 할 일 카드 — 같은 화면으로 내고, 맡지 않은 사람은 볼 수만 있고, 볼 수 없는 사람에게는 그렇게 말한다
// 자기 스택(회사 pbss-ui, 회사 그래프 · 엔진 · 모델은 대역, 편집기는 빌드된 office-host 가 있으면 실제 — 없으면 그 부분만 건너뜀). 회사 · 사람은 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run pbss -- npx playwright test --project=feature tests/feature/process-board-step-screen.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { startStack, REPO } from '../../lib/localStack.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/changes/process-board-case-flow/e2e')
const WIDE = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'pbss-ui'
const X = await import(path.join(REPO, 'server/scripts/replyReviewDemo.mjs'))
const { componentOf } = await import(path.join(REPO, 'server/lib/stepUi/fields.js'))
const actId = (task) => `t_${crypto.createHash('sha1').update(String(task)).digest('hex').slice(0, 10)}`
const SPECIAL = '특별 조건으로 넘기기', GO = '답변 보내기'

// ---------- the model's stand-in ----------
// a screen for the step from what it was given (its fields by their keys, a button for each way), the document's words, the activity's summary
const LLM = { screen: true, summary: true, wait: 0, asked: [] }
const screenOf = (inp) => {
  const f = Object.fromEntries((inp.fields || []).map((x) => [x.key, x])), form = Object.fromEntries((inp.fields || []).map((x) => [x.key, x.type === 'select' ? [] : '']))
  const parts = (inp.fields || []).map((x) => ({ ...componentOf(f[x.key]), ...(x.type === 'select' ? { displayStyle: 'chips' } : {}) }))
  const buttons = inp.ways.flatMap((w, i) => [{ id: `w${i}`, component: 'Button', variant: i ? 'default' : 'primary', child: `w${i}_t`, action: { event: { name: w.event } } }, { id: `w${i}_t`, component: 'Text', text: w.label }])
  return { version: '1.0', createSurface: { surfaceId: inp.surfaceId, components: [
    { id: 'root', component: 'Column', children: ['lead', ...parts.map((p) => p.id).reverse(), 'row'] },
    { id: 'lead', component: 'Text', variant: 'caption', text: '고객이 단가와 납기를 물었어요. 금액과 납품 방법이 답변서와 같은지 맞춰 보세요.' },
    ...parts, { id: 'row', component: 'Row', children: inp.ways.map((_, i) => `w${i}`) }, ...buttons], dataModel: { form } } }
}
const DOC = '# 베어링 단가 답변\n\n나래기계 담당자님께\n\n## 단가와 납기\n\n| 품목 | 수량 | 단가 | 납기 |\n|---|---|---|---|\n| 6204 베어링 | 300개 | 4,000원 | (확인 필요) |\n\n- 금액은 부가세를 뺀 값이에요.\n- 납품은 택배로 보내 드려요.\n\n가나정밀 영업 담당 윤가람 드림'
function startFakeLlm() {
  const srv = http.createServer((req, res) => {
    let s = ''
    req.on('data', (d) => { s += d })
    req.on('end', async () => {
      const b = JSON.parse(s || '{}'), sys = String(b.messages?.[0]?.content || ''), last = String(b.messages?.at(-1)?.content || '')
      res.writeHead(200, { 'content-type': 'application/json' })
      if (b.logprobs) return res.end(JSON.stringify({ choices: [{ message: { content: 'A' }, logprobs: { content: [{ token: 'A', logprob: -0.02, top_logprobs: [{ token: 'A', logprob: -0.02 }, { token: 'B', logprob: -4 }] }] } }] }))
      LLM.asked.push(sys.slice(0, 80))
      let out = {}
      if (sys.includes('입력 화면을 만듭니다')) { while (LLM.wait) await new Promise((r) => setTimeout(r, 200)); if (LLM.screen) out = screenOf(JSON.parse(last)) }
      else if (sys.includes('문서의 초안을 쓰는')) { await new Promise((r) => setTimeout(r, 1200)); out = { title: '베어링 단가 답변서', text: DOC, summary: '단가와 납기를 표로 답했어요.' } }
      else if (sys.includes('에이전트가 업무 단계 하나를 하는')) { if (LLM.summary) out = { now: '지난 단가표와 문의 내용을 맞춰 보며 답변서의 표를 채우고 있어요.', done: ['문의 메일에서 품목 · 수량을 찾았어요.', '지난해 거래 단가를 확인했어요.'] } }
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(out) }, finish_reason: 'stop' }] }))
    })
  })
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/v1`, close: () => new Promise((d) => { srv.closeAllConnections?.(); srv.close(d) }) })))
}

let S, FC, FL, OH, GARAM, HAYUN, DOYUN, SEO
const CAST = () => [GARAM, HAYUN, DOYUN, SEO].filter(Boolean)
test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg')
  const { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 })
  FC = await startFakeCompletion({ q: async (t, p) => (await db.query(t, p)).rows })
  FC.db = db
  FL = await startFakeLlm()
  if (officeHostDir()) OH = await startOfficeHost({ from: 5455 })
  S = await startStack({ tenant: TENANT, apiFrom: 9531, webFrom: 5931, graph: true, graphPort: 9266, officeTarget: OH?.url || null, env: {
    PRO_ONTO_ENGINE: 'map', PRO_STEP_UI: 'on', PRO_LLM_BASE_URL: FL.url, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
    PRO_COMPLETION_URL: FC.url, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0',
    PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE, ...(OH ? { PRO_OFFICE_HOST_URL: OH.url } : {}),
  } })
  console.log(`[process-board-step-screen] BFF ${S.apiPort} · web ${S.webPort} · office ${OH ? OH.port : 'none'}`)
  await S.graph.seed(X.MAP)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person('pro-rt-pbss-garam@uengine.org', '윤가람'))
  HAYUN = await again(() => S.person('pro-rt-pbss-hayun@uengine.org', '정하윤'))
  DOYUN = await again(() => S.person('pro-rt-pbss-doyun@uengine.org', '도윤서'))
  SEO = await again(() => S.person('pro-rt-pbss-seo@uengine.org', '한서윤'))
  for (const p of CAST()) { await again(() => S.join(p)); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, CAST().map((p) => p.id)])
  for (const [p, role] of [[GARAM, X.ROLES.sales], [HAYUN, X.ROLES.lead]]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  await X.seedReplyDefinition(S.q, TENANT)
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await X.removeReply(S.q, TENANT).catch(() => {})
    const cases = await S.q('select id::text as id, instances from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])
    const insts = cases.flatMap((c) => c.instances || [])
    for (const c of cases) for (const t of ['pro_case_steps', 'pro_case_runs']) await S.q(`delete from ${t} where case_id=$1`, [c.id]).catch(() => {})
    await S.q('delete from todolist where proc_inst_id = any($1)', [insts]).catch(() => {})
    await S.q('delete from bpm_proc_inst where proc_inst_id = any($1)', [insts]).catch(() => {})
    for (const t of ['pro_branch_conditions', 'pro_po_cases', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_step_ui', 'pro_case_lanes', 'pro_instance_projects', 'notifications', 'pro_team_members']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    const ids = CAST().map((p) => p.id)
    for (const id of ids) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, id]).catch(() => {})
      await S.q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    }
    await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
    await S.q('delete from users where id::text = any($1)', [ids]).catch(() => {})
    await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
    await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  await OH?.stop()
  await FL?.close()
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
const work = (inst, step = 'a_review') => `/routines/${encodeURIComponent(inst)}/work?step=${step}`
const screen = (p) => p.getByTestId('step-screen')
const btn = (p, label) => screen(p).getByRole('button', { name: label, exact: true })
// a button that is off is still pressed (it says why): Playwright waits for aria-disabled to go away unless told not to
const press = async (loc, how = 'click') => { await expect(loc).toHaveAttribute('aria-disabled', 'true', { timeout: 60_000 }); await loc.scrollIntoViewIfNeeded(); await loc[how]({ force: true }) }
const rowOf = async (todoId) => (await S.q('select status::text as st, output, draft, user_id from todolist where id::text=$1', [todoId]))[0]
const seed = (more = {}) => X.seedReplyCase(S.q, TENANT, { people: { sales: GARAM.id, lead: HAYUN.id }, ...more })
const event = (c, type, data) => S.q(`insert into events (id, job_id, todo_id, proc_inst_id, crew_type, event_type, data, timestamp) values (gen_random_uuid(),$1,$2,$3,'action',$4,$5,clock_timestamp())`, [crypto.randomUUID(), c.todoId, c.inst, type, data])

test('F-PSS-01 문서와 화면 — 초안을 열어 고치고, 맞춘 화면으로 바꾸고, 고른 길로 낸다', async ({ browser }) => {
  LLM.wait = 1
  const c = await seed()
  const p = await open(browser, GARAM, WIDE, work(c.inst))
  const doc = p.getByTestId('work-document')
  await expect(doc).toHaveAttribute('data-state', 'none', { timeout: 60_000 })
  // the plain screen is usable at once, and says one for this step is being made
  await expect(screen(p)).toHaveAttribute('data-screen', 'plain')
  await expect(p.getByTestId('step-screen-making')).toBeVisible()
  await shot(p, 'pss01-first-1280')
  await p.getByTestId('work-document-write').click()
  await expect(doc).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
  await expect(doc).toHaveAttribute('data-show', 'editor')
  if (OH) await expect(doc.locator('iframe').first()).toBeVisible({ timeout: 60_000 })
  await p.waitForTimeout(OH ? 9000 : 500)
  await shot(p, 'pss01-document-1280')
  if (OH) {
    // 「최대화」 — the same editor over the whole window, and back into the step
    const frame = doc.locator('.frame'), width = async () => (await frame.boundingBox()).width
    // (in the narrow column the button is in the editor's 「더 보기」)
    const size = async (name) => { const b = doc.getByTestId('oef-maximize'); if (await b.isVisible()) return b.click(); await doc.getByTestId('oef-more').click(); await p.getByText(name, { exact: true }).last().click() }
    await size('최대화')
    await expect.poll(width).toBeGreaterThan(1200)
    await p.waitForTimeout(1500)
    await shot(p, 'pss01-document-full-1280')
    await size('원래 크기')
    await expect.poll(width).toBeLessThan(700)
  }
  // typed on the plain screen
  await screen(p).locator('input[type="number"]').fill('120')
  await screen(p).locator('input[type="date"]').fill('2027-01-08')
  LLM.wait = 0
  await expect(p.getByTestId('step-screen-offer')).toContainText('이 단계에 맞춘 화면이 준비됐어요', { timeout: 60_000 })
  await expect(screen(p)).toHaveAttribute('data-screen', 'plain')
  await p.getByTestId('step-screen-offer').scrollIntoViewIfNeeded()
  await shot(p, 'pss01-offer-1280')
  await p.getByTestId('step-screen-swap').click()
  await expect(screen(p)).toHaveAttribute('data-screen', 'made')
  await expect(screen(p)).toContainText('고객이 단가와 납기를 물었어요')
  await expect(screen(p).locator('input[type="number"]')).toHaveValue('120')
  await expect(screen(p).locator('input[type="date"]')).toHaveValue('2027-01-08')
  await screen(p).getByText('택배', { exact: true }).click()
  await screen(p).scrollIntoViewIfNeeded()
  await shot(p, 'pss01-made-1280')
  // back and forth: nothing typed is lost
  await p.getByTestId('step-screen-plain').click()
  await expect(screen(p).locator('input[type="number"]')).toHaveValue('120')
  await p.getByTestId('step-screen-swap').click()
  // where each button goes, and the one only 영업 팀장 may press
  await expect(p.locator('[data-testid="step-ways"] [data-to="답변 보내기"]')).toContainText('→ 「답변 보내기」 단계로')
  await expect(btn(p, SPECIAL)).toHaveAttribute('aria-disabled', 'true')
  const boxes = p.getByTestId('work-now').locator('input[type="checkbox"]:not(:checked)')
  while (await boxes.count()) await boxes.first().check()
  await btn(p, GO).click()
  await expect(p.getByTestId('work-step')).toContainText(X.SEND, { timeout: 60_000 })
  await shot(p, 'pss01-next-1280')
  const v = (await rowOf(c.todoId)).output[X.FORM.review]
  expect([v.reply_date, v.amount, v.delivery, v.decision]).toEqual(['2027-01-08', 120, '택배', 'go'])
  expect(v.a2ui).toMatchObject({ button: GO, way: { kind: 'go', toId: 'a_send', toName: X.SEND } })
  expect(v.reply_doc.name).toMatch(/\.docx$/)
  // looked at again from the next step: the document and what was decided
  await p.getByRole('tab', { name: X.STEP }).click()
  await expect(p.locator('[data-testid="work-earlier"]:visible')).toContainText(GO)
  await shot(p, 'pss01-earlier-1280')
  expect(p.errors).toEqual([])
})

test('F-PSS-02 키보드만으로 — 누가 할 수 있나요?', async ({ browser }) => {
  const c = await seed()
  const p = await open(browser, GARAM, WIDE, work(c.inst))
  const help = p.getByTestId('permit-help'), panel = p.getByTestId('permit-panel')
  await expect(btn(p, SPECIAL)).toHaveAttribute('aria-disabled', 'true', { timeout: 60_000 })
  // reached with Tab alone, from the first button of the screen
  const tabTo = async (loc) => { for (let i = 0; i < 40; i++) { if (await loc.evaluate((el) => el === document.activeElement || el.contains(document.activeElement))) return true; await p.keyboard.press('Tab') } return false }
  await btn(p, GO).focus()
  expect(await tabTo(btn(p, SPECIAL))).toBe(true)
  await p.keyboard.press('Enter')
  await expect(panel).toBeVisible()
  const row = panel.locator('[data-action^="way:"][data-ok="false"]')
  await expect(row).toContainText(X.ROLES.lead)
  await expect(row).toBeFocused()
  await shot(p, 'pss02-locked-1280')
  await p.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(btn(p, SPECIAL)).toBeFocused()
  expect((await rowOf(c.todoId)).st).toBe('IN_PROGRESS')
  expect(await tabTo(help)).toBe(true)
  await p.keyboard.press('Space')
  await expect(panel).toBeVisible()
  await expect(panel.locator('li')).not.toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(help).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(panel).toBeVisible()
  await p.keyboard.press('Escape')
  const k = await open(browser, GARAM, WIDE, work(c.inst), { theme: 'dark' })
  await press(btn(k, SPECIAL))
  // the row it opened at is clear of the bars floating over the page
  await expect.poll(() => k.getByTestId('permit-panel').locator('li.at').evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 8)) })).toBe(true)
  await shot(k, 'pss02-locked-1280-dark')
  const e = await open(browser, GARAM, WIDE, work(c.inst), { lang: 'en' })
  await e.getByTestId('permit-help').click({ timeout: 60_000 })
  await expect(e.getByTestId('permit-panel')).toContainText('What can be done at this step')
  await shot(e, 'pss02-help-1280-en')
  expect([...p.errors, ...k.errors, ...e.errors]).toEqual([])
})

test('F-PSS-03 휴대폰 390 어둡게 — 아래에서 올라오는 설명', async ({ browser }) => {
  const c = await seed()
  const m = await open(browser, GARAM, PHONE, work(c.inst), { theme: 'dark' })
  await expect(btn(m, SPECIAL)).toHaveAttribute('aria-disabled', 'true', { timeout: 60_000 })
  await noSideScroll(m)
  await shot(m, 'pss03-work-390-dark')
  await btn(m, SPECIAL).scrollIntoViewIfNeeded()
  await shot(m, 'pss03-buttons-390-dark')
  await press(btn(m, SPECIAL), 'tap')
  const sheet = m.getByTestId('permit-panel')
  await expect(sheet).toHaveClass(/sheet/)
  const box = await sheet.boundingBox()
  expect(Math.round(box.y + box.height)).toBe(844)
  expect(box.width).toBe(390)
  await shot(m, 'pss03-sheet-390-dark')
  await sheet.getByRole('button', { name: '닫기' }).tap()
  await expect(sheet).toBeHidden()
  const l = await open(browser, GARAM, PHONE, work(c.inst))
  await l.getByTestId('permit-help').tap({ timeout: 60_000 })
  await expect(l.getByTestId('permit-panel')).toBeVisible()
  await noSideScroll(l)
  await shot(l, 'pss03-sheet-390')
  expect([...m.errors, ...l.errors]).toEqual([])
})

test('F-PSS-04 지도에서 바로 도는 건 — 같은 화면, 영업 팀장만 가는 길', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/boards/map/${encodeURIComponent(X.MAP_KEY)}`)
  await p.getByTestId('board-request-open').click({ timeout: 60_000 })
  await p.getByTestId('board-request').locator('textarea').fill('나래기계 — 6204 베어링 300개, 납품일을 나눠 달라고 해요')
  await p.getByTestId('board-request').getByRole('button', { name: '시작하기' }).click()
  await expect(p.getByTestId('work-panel')).toHaveAttribute('data-state', 'mine', { timeout: 60_000 })
  const inst = decodeURIComponent(new URL(p.url()).pathname.split('/')[2])
  // (what was typed is the first step's result: the case opens at the step after it — change start-fills-first-step)
  await expect(p.getByTestId('work-step')).toContainText(X.STEP, { timeout: 60_000 })
  const special = `진행 · ${X.SPECIAL}`
  await expect(btn(p, special)).toHaveAttribute('aria-disabled', 'true')
  await expect(p.getByTestId('work-document')).toHaveAttribute('data-state', /none|drafting/)
  await press(btn(p, special))
  await expect(p.getByTestId('permit-panel').locator('[data-action^="way:"][data-ok="false"]')).toContainText(X.ROLES.lead)
  await shot(p, 'pss04-map-locked-1280')
  await p.keyboard.press('Escape')
  // the 영업 팀장 holds the step too: the same screen, that button is his to press
  const [t] = await S.q(`select id::text as id, user_id from todolist where proc_inst_id=$1 and activity_name=$2`, [inst, X.STEP])
  await S.q('update todolist set user_id=$2 where id::text=$1', [t.id, `${GARAM.id},${HAYUN.id}`])
  await S.q('update bpm_proc_inst set participants=$2 where proc_inst_id=$1', [inst, [GARAM.id, HAYUN.id]])
  const h = await open(browser, HAYUN, WIDE, work(inst, actId(X.STEP)))
  await expect(btn(h, special)).toBeVisible({ timeout: 60_000 })
  await expect(btn(h, special)).not.toHaveAttribute('aria-disabled', 'true')
  await btn(h, special).click()
  await expect(h.getByTestId('work-step')).toContainText(X.SPECIAL, { timeout: 60_000 })
  await shot(h, 'pss04-map-lead-1280')
  const v = Object.values((await rowOf(t.id)).output)[0]
  expect(v.a2ui.way).toMatchObject({ kind: 'go', toId: actId(X.SPECIAL), toName: X.SPECIAL })
  expect([...p.errors, ...h.errors]).toEqual([])
})

test('F-PSS-05 문서의 다른 상태 — 쓰는 중 · 멈춤 · 영상은 올려서 재생', async ({ browser }) => {
  const agent = { orch: 'reply-agent', mode: 'DRAFT' }
  const w = await seed({ agent, draftStatus: 'STARTED', startedMinutesAgo: 3, name: '다온상사 — 볼트 납기 문의' })
  await event(w, 'task_started', { goal: '답변서 초안' })
  const p = await open(browser, GARAM, WIDE, work(w.inst))
  await expect(p.getByTestId('work-document-drafting')).toBeVisible({ timeout: 60_000 })
  await expect(p.getByTestId('step-screen-off')).toContainText('에이전트가 초안을 다 쓰면')
  await shot(p, 'pss05-drafting-1280')
  await S.q(`update todolist set draft_status='FAILED' where id::text=$1`, [w.todoId])
  await p.reload()
  await expect(p.getByTestId('work-document-failed')).toBeVisible({ timeout: 60_000 })
  await expect(p.getByTestId('work-document-write')).toHaveText('다시 쓰기')
  await shot(p, 'pss05-failed-1280')
  // the same step leaving a file of a format no one writes here (MP4 and Word have a writer) — it is uploaded and played
  const def = structuredClone(X.DEFINITION)
  def.activities.find((a) => a.id === 'a_review').outputs[0] = { name: '사용법 영상', format: 'mov', key: 'reply_doc' }
  await S.q('update proc_def set definition=$2 where id=$1 and tenant_id=$3', [X.PID, def, TENANT])
  try {
    const v = await seed({ name: '새빛정밀 — 조립 방법 문의' })
    const k = await open(browser, GARAM, WIDE, work(v.inst), { theme: 'dark' })
    await expect(k.getByTestId('work-document-nowriter')).toBeVisible({ timeout: 60_000 })
    await expect(k.getByTestId('work-document-write')).toHaveCount(0)
    await shot(k, 'pss05-nowriter-1280-dark')
    const mp4 = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pbss-')), '조립 방법.mp4')
    execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=2:size=640x360:rate=10', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4])
    await k.getByTestId('work-document-file').setInputFiles(mp4)
    await expect(k.getByTestId('work-document')).toHaveAttribute('data-show', 'video', { timeout: 60_000 })
    await expect.poll(() => k.getByTestId('work-document').locator('video').evaluate((x) => x.duration)).toBeGreaterThan(1)
    await shot(k, 'pss05-video-1280-dark')
    expect(k.errors).toEqual([])
  } finally { await S.q('update proc_def set definition=$2 where id=$1 and tenant_id=$3', [X.PID, X.DEFINITION, TENANT]) }
  expect(p.errors).toEqual([])
})

test('F-PSS-06 에이전트가 하는 일 — 기다림 · 요약 · 자세히 · 메모', async ({ browser }) => {
  const agent = { orch: 'reply-agent', mode: 'DRAFT' }
  const c = await seed({ agent, startedMinutesAgo: 3 })
  const p = await open(browser, GARAM, WIDE, work(c.inst))
  const a = p.getByTestId('work-activity')
  await expect(a).toHaveAttribute('data-state', 'queued', { timeout: 60_000 })
  await expect(a).toContainText('에이전트를 기다리는 중이에요. — 3분째')
  await shot(p, 'pss06-queued-1280')
  LLM.summary = false
  await S.q(`update todolist set draft_status='STARTED' where id::text=$1`, [c.todoId])
  await event(c, 'task_started', { goal: '답변서 초안' })
  await event(c, 'tool_usage_started', { tool_name: 'read_file', args: { path: '/work/price.xlsx', note: '지난 단가표를 읽고 있어요' } })
  await event(c, 'tool_usage_finished', { tool_name: 'read_file', result: '{"rows": 42}' })
  await expect(a).toHaveAttribute('data-state', 'running', { timeout: 30_000 })
  await expect(a).toContainText('지난 단가표를 읽고 있어요')
  await expect(a).toHaveAttribute('data-by', 'facts')
  // (at most once in half a minute: the model's own words come with the next activity after that)
  LLM.summary = true
  await event(c, 'tool_usage_started', { tool_name: 'exec', args: { command: 'python make_reply.py --rows 42' } })
  await expect(a).toHaveAttribute('data-by', 'model', { timeout: 60_000 })
  await expect(a).toContainText('답변서의 표를 채우고 있어요')
  await expect(a).not.toContainText('python')
  await shot(p, 'pss06-summary-1280')
  await p.getByTestId('work-activity-more').click()
  await expect(p.getByTestId('agent-activity-list')).toContainText('make_reply.py')
  await shot(p, 'pss06-details-1280')
  const m = await open(browser, GARAM, PHONE, work(c.inst), { theme: 'dark' })
  await expect(m.getByTestId('work-activity')).toContainText('답변서의 표를 채우고 있어요', { timeout: 60_000 })
  await noSideScroll(m)
  await shot(m, 'pss06-summary-390-dark')
  expect([...p.errors, ...m.errors]).toEqual([])
})

test('F-PSS-07 채팅의 할 일 카드 — 같은 화면, 맡지 않은 사람 · 볼 수 없는 사람', async ({ browser }) => {
  const c = await seed({ name: '한들전기 — 커넥터 단가 문의', customer: '한들전기', body: '커넥터 50개 단가를 알려 주세요.' })
  const put = async (who) => {
    const [t] = await S.q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [who.id])
    const id = t?.id || (await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning id`, [who.id]))[0].id
    await S.q('delete from pro_messages where thread_id=$1', [id])
    await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','todo',$2)`, [id, { todoId: c.todoId, name: X.STEP }])
  }
  for (const who of [GARAM, HAYUN, DOYUN]) await put(who)
  await S.q('update bpm_proc_inst set participants=$2 where proc_inst_id=$1', [c.inst, [GARAM.id, HAYUN.id]])
  const n = await open(browser, DOYUN, WIDE, '/chat')
  await expect(n.locator('[data-test="todo-missing"]')).toHaveText('이 할 일을 볼 권한이 없어요.', { timeout: 60_000 })
  const h = await open(browser, HAYUN, WIDE, '/chat')
  await expect(screen(h)).toBeVisible({ timeout: 60_000 })
  await expect(h.locator('[data-test="todo-not-mine"]')).toContainText('이 단계를 맡은 사람만')
  await h.getByTestId('permit-help').click()
  await expect(h.getByTestId('permit-panel')).toContainText('윤가람')
  await shot(h, 'pss07-card-viewer-1280')
  const m = await open(browser, GARAM, PHONE, '/chat', { theme: 'dark' })
  await m.locator('.seg button').filter({ hasText: '채팅' }).click({ timeout: 60_000 }).catch(() => {})
  await expect(screen(m)).toBeVisible()
  await noSideScroll(m)
  await shot(m, 'pss07-card-390-dark')
  const p = await open(browser, GARAM, WIDE, '/chat')
  // (the screen was made while the phone was open: shown at once)
  await expect(screen(p)).toHaveAttribute('data-screen', 'made', { timeout: 60_000 })
  // the ways can't be read: no 「제출」, only 「다시 읽기」
  const one = `**/api/todos/${c.todoId}`
  await p.route(one, async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, json: { ...(await res.json()), uiPlain: null, ui: null, ways: [], waysFailed: true } }) })
  await p.reload()
  await expect(p.locator('[data-test="todo-ways-failed"]')).toContainText('갈래를 읽지 못했어요', { timeout: 60_000 })
  await expect(p.locator('.todo').getByRole('button', { name: /제출|완료/ })).toHaveCount(0)
  await shot(p, 'pss07-card-ways-failed-1280')
  await p.unroute(one)
  await p.getByRole('button', { name: '다시 읽기' }).click()
  await expect(screen(p)).toHaveAttribute('data-screen', 'made', { timeout: 60_000 })
  await screen(p).locator('input[type="number"]').fill('35')
  const boxes = p.locator('.todo input[type="checkbox"]:not(:checked)')
  while (await boxes.count()) await boxes.first().check()
  await shot(p, 'pss07-card-1280')
  await btn(p, GO).click()
  await expect.poll(async () => (await rowOf(c.todoId)).st).toBe('DONE')
  await expect(p.locator('.sent-note')).toContainText(`제출됨· ${GO}`)
  await p.reload()
  await expect(p.locator('.sent-note, .sent').first()).toContainText(GO, { timeout: 60_000 })
  await shot(p, 'pss07-card-sent-1280')
  const v = (await rowOf(c.todoId)).output[X.FORM.review]
  expect([v.amount, v.decision, v.a2ui.button]).toEqual([35, 'go', GO])
  expect([...n.errors, ...h.errors, ...m.errors, ...p.errors]).toEqual([])
})

// (change start-fills-first-step, D4) a screen made for the step has fields of its own: what the agent's draft was ticked with is told from what the screen held
test('F-PSS-08 맞춘 화면 — 초안의 체크는 그대로 내면 두고, 칸을 고치면 다시 확인한다', async ({ browser }) => {
  LLM.wait = 0
  const met = ['물은 것에 모두 답했다', '금액과 납품 방법이 답변서와 같다']
  const made = async (name) => {
    const c = await seed({ name, draft: { result: '단가 1,200원, 다음 주 납품으로 답했어요.', checkpointCheck: { met, unmet: [] } } })
    const p = await open(browser, GARAM, WIDE, work(c.inst))
    await expect(screen(p)).toBeVisible({ timeout: 60_000 })
    await expect(p.locator('[data-testid="step-screen"][data-screen="made"], [data-testid="step-screen-offer"]').first()).toBeVisible({ timeout: 60_000 })
    if (await p.getByTestId('step-screen-offer').count()) await p.getByTestId('step-screen-swap').click()
    await expect(p.getByTestId('work-now').locator('input[type="checkbox"]:checked')).toHaveCount(2)
    const asked = []
    p.on('request', (r) => { if (r.url().includes(`/todos/${c.todoId}/check`)) asked.push(r.url()) })
    return { c, p, asked }
  }
  const a = await made('가나기계 — 축 단가 문의')
  await btn(a.p, GO).click()
  await expect(a.p.getByTestId('work-step')).toContainText(X.SEND, { timeout: 60_000 })
  expect(a.asked).toHaveLength(0)
  const b = await made('다라기계 — 축 단가 문의')
  await screen(b.p).locator('input[type="number"]').fill('99')
  await btn(b.p, GO).click()
  await expect.poll(() => b.asked.length, { timeout: 60_000 }).toBe(1)
  // (the stand-in model does not answer that: the ticks are the person's to make)
  await expect(b.p.getByTestId('work-now').locator('input[type="checkbox"]:checked')).toHaveCount(0)
  expect((await rowOf(b.c.todoId)).st).toBe('IN_PROGRESS')
  await shot(b.p, 'pss08-edited-1280')
  for (const x of [a, b]) expect(x.p.errors).toEqual([])
})

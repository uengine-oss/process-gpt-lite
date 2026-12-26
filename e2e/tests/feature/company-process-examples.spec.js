// 회사 예제 프로세스 넷 — 켜기 · 역할로 좁힌 단추 · 발표자료와 영상 초안 · 회사 자료와 통계 (change openspec/changes/company-process-examples).
//   F-CPE-01 (PC) 관리자가 예제를 고르고 역할마다 사람을 정해 켠다 → 보드 → 회사 자료의 통계 (고객사 등록이 함께 켜진다)
//   F-CPE-02 (PC) 영업: 단계가 열리면 제안서(PowerPoint) 초안이 편집기로 열려 있다 · 견적 승인은 영업 팀장만, 다른 사람에게는 누가 할 수 있는지 말한다
//   F-CPE-03 (PC) 소프트웨어 공장: 검수 단계의 데모 영상이 화면에서 재생된다 · 피드백을 고르면 구현으로 돌아간다 · 영상을 다시 쓰는 동안 「기다림」
//   F-CPE-04 (휴대폰 390) 켜기 · 단계 화면 · 통계, 밝게와 어둡게 · 가로로 넘치지 않음
//   F-CPE-05 영어로 켜기 화면
//   F-CPE-06 (PC · 휴대폰) 새 영업기회의 고객 칸: 등록된 고객을 찾아서 고르고, 없으면 그 자리에서 등록하고 돌아온다 → 영업 팀장이 확인하고 「거래 안 함」이면 고르는 칸에서 빠진다
// 자기 스택(회사 cpe-ui, 엔진 · 회사 그래프 · 모델은 대역, 편집기는 빌드된 office-host 가 있으면 실제). 회사 · 사람 · 금액은 모두 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run cpe -- npx playwright test --project=feature tests/feature/company-process-examples.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/changes/company-process-examples/e2e')
const WIDE = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9', TENANT = 'cpe-ui'
const X = await import(path.join(REPO, 'server/lib/examples/company/index.js'))
const [FACTORY, SALES, , CUSTOMER] = X.EXAMPLES

// the model's stand-in: an outline and a document made of what it was given — so what is on the screen came from the case
const factOf = (inp, key) => (inp.facts || []).flatMap((s) => Object.entries(s.items)).find(([k]) => k === key)?.[1] || '[확인 필요]'
const deckOf = (inp) => ({ title: `${factOf(inp, '기회 이름')} 제안`, subtitle: `${factOf(inp, '고객사')} · ${factOf(inp, '관심 제품 · 서비스')}`, summary: '리드와 상담에서 적은 내용으로 썼어요.', scenes: [
  { title: '지금 불편한 점', lines: [factOf(inp, '고객의 요구')] }, { title: '이렇게 바꿉니다', lines: [`${factOf(inp, '관심 제품 · 서비스')}(으)로 찾는 시간을 줄여요`, '자세한 구성은 [확인 필요]'] }, { title: '금액과 일정', lines: [`예상 금액 ${factOf(inp, '예상 금액(원)')}원`, `계약 예상일 ${factOf(inp, '예상 계약일')}`] } ] })
const videoOf = (inp) => ({ title: factOf(inp, '제목'), subtitle: factOf(inp, '바라는 것'), summary: '요청과 검증에서 적은 내용으로 만들었어요.', scenes: [{ title: '무엇이 바뀌었나요', lines: [factOf(inp, '바꾼 것')] }, { title: '이렇게 확인했어요', lines: [factOf(inp, '시험 결과'), `남은 문제: ${factOf(inp, '남은 문제')}`] }] })
function startFakeLlm() {
  const srv = http.createServer((req, res) => {
    let s = ''
    req.on('data', (d) => { s += d })
    req.on('end', () => {
      const b = JSON.parse(s || '{}'), sys = String(b.messages?.[0]?.content || ''), last = String(b.messages?.at(-1)?.content || '')
      let out = {}
      if (sys.includes('줄거리를 쓴다')) { const inp = JSON.parse(last); out = sys.includes('영상') ? videoOf(inp) : deckOf(inp) }
      else if (sys.includes('문서의 초안을 쓰는')) { const inp = JSON.parse(last); out = { title: inp.file || '문서', text: `# ${inp.file || '문서'}\n\n${inp.earlier || ''}`, summary: '앞 단계에서 적은 내용으로 썼어요.' } }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(out) }, finish_reason: 'stop' }] }))
    })
  })
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/v1`, close: () => new Promise((d) => { srv.closeAllConnections?.(); srv.close(d) }) })))
}

let S, FC, FL, OH, P = {}
test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg')
  const { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 })
  FC = Object.assign(await startFakeCompletion({ q: async (t, p) => (await db.query(t, p)).rows }), { db })
  FL = await startFakeLlm()
  if (officeHostDir()) OH = await startOfficeHost({ from: 5475 })
  S = await startStack({ tenant: TENANT, apiFrom: 9571, webFrom: 5971, graph: true, graphPort: 9286, officeTarget: OH?.url || null, env: {
    PRO_ONTO_ENGINE: 'map', PRO_STEP_UI: 'off', PRO_LLM_BASE_URL: FL.url, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: FC.url, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0',
    PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE, PRO_DRAFT_TICK_MS: '1500', PRO_SOR_TICK_MS: '1000', ...(OH ? { PRO_OFFICE_HOST_URL: OH.url } : {}),
  } })
  console.log(`[company-process-examples] BFF ${S.apiPort} · web ${S.webPort} · office ${OH ? OH.port : 'none'}`)
  await S.graph.seed({ tasks: [], processes: [], next: [], roles: [] })
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  for (const [k, name] of [['garam', '윤가람'], ['hayun', '정하윤'], ['doyun', '도윤서'], ['seo', '한서윤']]) {
    P[k] = await again(() => S.person(`pro-rt-cpe-${k}@example.test`, name))
    await again(() => S.join(P[k]))
    await S.api(P[k].token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {})
  }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [P.seo.id, Object.values(P).map((p) => p.id)])
  await S.q('update tenants set owner=$1 where id=$2', [P.seo.id, TENANT]) // the owner counts as an administrator too
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    const ids = Object.values(P).map((p) => p.id)
    for (const id of ids) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
      await S.q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    }
    const { dropHome } = await import(path.join(REPO, 'server/test/fixtures/sor.mjs'))
    for (const c of await S.q(`select schema_name from pro_sor_connections where tenant_id=$1 and kind='inside'`, [TENANT]).catch(() => [])) await dropHome(FC.db, c.schema_name)
    for (const t of ['pro_sor_issues', 'pro_sor_outbox', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs', 'pro_sor_owners', 'pro_sor_processes', 'pro_sor_connections', 'todolist', 'bpm_proc_inst', 'form_def', 'proc_def', 'pro_role_assignments', 'pro_step_ui', 'notifications', 'handover_events', 'pro_team_members', 'users']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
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
    localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url)
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, n) => { await calm(p); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${n}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const at = async (spec, step) => (await S.q(`select id::text as id, proc_inst_id as inst, draft from todolist where tenant_id=$1 and proc_def_id=$2 and activity_id=$3 and status::text='IN_PROGRESS' order by start_date limit 1`, [TENANT, spec.pid, step]))[0]
const work = (c, step) => `/routines/${encodeURIComponent(c.inst)}/work?step=${step}`
const btn = (p, label) => p.getByTestId('step-screen').getByRole('button', { name: label, exact: true })
const off = async (loc) => { await expect(loc).toHaveAttribute('aria-disabled', 'true', { timeout: 60_000 }); await loc.scrollIntoViewIfNeeded(); await loc.click({ force: true }) }
// 「모두 체크해야 낼 수 있어요」
const checkAll = async (p) => { const b = p.getByTestId('work-now').locator('input[type="checkbox"]:not(:checked)'); while (await b.count()) await b.first().check() }
const midway = (loc) => loc.evaluate((el) => el.scrollIntoView({ block: 'center' }))
async function choose(p, spec, holders) {
  for (const r of spec.roles) await p.locator(`[data-testid="example-role"][data-role="${r.name}"]`).selectOption(holders[r.name])
}
const SALES_ROLES = () => ({ [SALES.roles[0].name]: P.garam.id, [SALES.roles[1].name]: P.hayun.id, [SALES.roles[2].name]: P.doyun.id })

test('F-CPE-01 예제를 켜면 보드가 열리고, 기록과 통계로 이어진다', async ({ browser }) => {
  const p = await open(browser, P.seo, WIDE, '/boards')
  await p.getByTestId('board-examples-open').click()
  await expect(p.getByTestId('example-item')).toHaveCount(4)
  await shot(p, 'cpe01-list-1280')
  await p.locator('[data-testid="example-item"][data-id="sales-pipeline"]').click()
  await expect(p.getByTestId('example-install')).toBeDisabled()
  await expect(p.getByTestId('example-missing')).toContainText('영업 팀장')
  await choose(p, SALES, SALES_ROLES())
  await p.getByTestId('example-samples').check()
  await expect(p.getByTestId('example-data')).toBeChecked()
  await expect(p.getByTestId('example-with')).toContainText('고객사 등록')
  await p.getByText('무엇이 쌓이나요').click()
  // the customers' table comes with it: its columns and who sees it are said here too
  await expect(p.getByTestId('example-with')).toContainText('팀 모두가 보고')
  await expect(p.getByTestId('example-table').filter({ hasText: '팀 모두가 봐요' })).toContainText('거래 상태')
  await expect(p.getByTestId('example-table')).toHaveCount(3)
  await shot(p, 'cpe01-roles-1280')
  await midway(p.getByTestId('example-table').last())
  await shot(p, 'cpe01-kept-1280')
  await p.getByTestId('example-install').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-def', SALES.pid, { timeout: 60_000 })
  await shot(p, 'cpe01-board-1280')
  await p.getByTestId('board-view-bpmn').click()
  await p.waitForTimeout(2500)
  await shot(p, 'cpe01-bpmn-1280')
  await p.waitForTimeout(4000)
  // the sales team lead: every case is theirs to see
  const h = await open(browser, P.hayun, WIDE, `/boards/${SALES.pid}`)
  await h.getByTestId('board-data').click()
  await expect(h).toHaveURL(/\/data\?tab=stats/)
  const stat = (name) => h.locator(`[data-testid="data-saved"][data-name="${name}"]`)
  await expect(stat('고객별 금액')).toContainText('가나정밀')
  await expect(stat('영업 단계별 수와 금액')).toContainText('74,000,000')
  await expect(stat('받은 금액 합계')).toContainText('22,200,000')
  await shot(h, 'cpe01-stats-1280')
  await stat('고객별 금액').scrollIntoViewIfNeeded()
  await shot(h, 'cpe01-stats-customer-1280')
  // turned on again: nothing is written over
  await p.goto('/boards')
  await p.getByTestId('board-examples-open').click()
  await p.locator('[data-testid="example-item"][data-id="sales-pipeline"]').click()
  await expect(p.getByTestId('example-on')).toContainText('보기용 건 5개 치우기')
  await expect(p.getByTestId('example-engine-def')).toBeDisabled()
  expect([...p.errors, ...h.errors]).toEqual([])
  // someone who is not an administrator is not offered it
  const g = await open(browser, P.garam, WIDE, '/boards')
  await expect(g.getByTestId('board-hub-item').first()).toBeVisible()
  await expect(g.getByTestId('board-examples-open')).toHaveCount(0)
})

test('F-CPE-02 제안서 초안이 열려 있고, 견적 승인은 영업 팀장만 한다', async ({ browser }) => {
  const c = await at(SALES, 'a_propose')
  await expect.poll(async () => (await at(SALES, 'a_propose')).draft?.[X.formIdOf(SALES, X.stepBy(SALES, 'a_propose'))]?.proposal_deck?.name || '', { timeout: 90_000 }).toMatch(/\.pptx$/)
  const p = await open(browser, P.garam, WIDE, work(c, 'a_propose'))
  const doc = p.getByTestId('work-document')
  await expect(doc).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
  await expect(doc).toHaveAttribute('data-show', 'editor')
  if (OH) { await expect(doc.locator('iframe').first()).toBeVisible({ timeout: 60_000 }); await p.waitForTimeout(12_000) }
  await expect(p.getByTestId('work-now')).not.toContainText('[object Object]')
  await shot(p, 'cpe02-step-1280')
  await midway(doc)
  await shot(p, 'cpe02-deck-1280')
  if (OH) { await p.mouse.click(1078, 399); await p.waitForTimeout(800); await p.mouse.click(1078, 399); await p.waitForTimeout(1500); await shot(p, 'cpe02-deck-in-1280') }
  // the choice and its reason are not drawn once more as fields, nor is the file
  await expect(p.getByTestId('step-screen')).not.toContainText('끝내는 까닭')
  await btn(p, '협상으로').scrollIntoViewIfNeeded()
  await shot(p, 'cpe02-ways-1280')
  // a quote over the limit: the team lead's to approve
  const { rows } = { rows: await S.q(`select id::text as id, proc_inst_id as inst from todolist where tenant_id=$1 and proc_def_id=$2 and activity_id='a_quote' and status::text='IN_PROGRESS'`, [TENANT, SALES.pid]) }
  const g = await open(browser, P.garam, WIDE, work(rows[0], 'a_quote'))
  await expect(btn(g, '팀장 승인 요청')).toBeVisible({ timeout: 60_000 })
  // (the quote's own draft may still be being written: nothing is handed in until it is there)
  await expect(g.getByTestId('work-document')).toHaveAttribute('data-state', 'ready', { timeout: 90_000 })
  await checkAll(g)
  await btn(g, '팀장 승인 요청').click()
  await expect(g.getByTestId('work-step')).toContainText('견적 승인', { timeout: 60_000 })
  await off(btn(g, '승인'))
  await expect(g.getByTestId('permit-panel')).toContainText('정하윤')
  await shot(g, 'cpe02-who-1280')
  const h = await open(browser, P.hayun, WIDE, work(rows[0], 'a_approve'), { theme: 'dark' })
  await expect(btn(h, '승인')).not.toHaveAttribute('aria-disabled', 'true', { timeout: 60_000 })
  await shot(h, 'cpe02-lead-dark-1280')
  await checkAll(h)
  await btn(h, '승인').click()
  await expect(h.getByTestId('work-step')).toContainText('계약 맺기', { timeout: 60_000 })
  expect([...p.errors, ...g.errors, ...h.errors]).toEqual([])
})

test('F-CPE-03 검수 단계에서 데모 영상을 보고, 피드백은 구현으로 돌려보낸다', async ({ browser }) => {
  const [asker, po, build, dev, ops] = FACTORY.roles.map((r) => r.name)
  await S.api(P.seo.token, `/examples/${FACTORY.id}/install`, { method: 'POST', body: { roles: { [asker]: P.doyun.id, [po]: P.hayun.id, [build]: P.garam.id, [dev]: P.garam.id, [ops]: P.doyun.id }, samples: true, data: true } })
  const c = await at(FACTORY, 'a_review')
  // looked at while it is being made, then again when it is there — on the same page
  const p = await open(browser, P.hayun, WIDE, work(c, 'a_review'))
  const doc = p.getByTestId('work-document')
  await expect(doc).toHaveAttribute('data-state', /none|drafting|ready/, { timeout: 60_000 })
  await expect(doc).toHaveAttribute('data-state', 'ready', { timeout: 150_000 })
  const v = doc.locator('video')
  await expect.poll(() => v.evaluate((el) => (Number.isFinite(el.duration) ? el.duration : 0)), { timeout: 60_000 }).toBeGreaterThan(5)
  await v.evaluate(async (el) => { el.muted = true; await el.play(); await new Promise((ok) => setTimeout(ok, 5500)); el.pause() })
  expect(await v.evaluate((el) => el.currentTime)).toBeGreaterThan(3)
  await midway(doc)
  await shot(p, 'cpe03-video-1280')
  // written again: the page says so meanwhile
  await S.q('update todolist set draft=null where id=$1', [c.id])
  await p.reload()
  await expect(doc).toHaveAttribute('data-state', 'none', { timeout: 60_000 })
  await p.getByTestId('work-document-write').click()
  await expect(doc).toHaveAttribute('data-state', 'drafting', { timeout: 30_000 })
  await shot(p, 'cpe03-drafting-1280')
  await expect(doc).toHaveAttribute('data-state', 'ready', { timeout: 150_000 })
  // the one who asked for it looks: nothing is theirs to press
  const d = await open(browser, P.doyun, WIDE, work(c, 'a_review'))
  await off(btn(d, '버림'))
  await expect(d.getByTestId('permit-panel')).toContainText('PO')
  await p.getByTestId('step-screen').locator('textarea').first().fill('알림에 부품 이름도 넣어 주세요.')
  await checkAll(p)
  await btn(p, '피드백').click()
  await expect(p.getByTestId('work-step')).toContainText('구현', { timeout: 60_000 })
  await shot(p, 'cpe03-back-1280')
  expect([...p.errors, ...d.errors]).toEqual([])
})

test('F-CPE-04 휴대폰에서도 켜고, 보고, 고른다', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const s = await open(browser, P.seo, PHONE, '/boards', { theme })
    await s.getByTestId('board-examples-open').click()
    await s.locator('[data-testid="example-item"][data-id="customer-support"]').click()
    await expect(s.getByTestId('example-role').first()).toBeVisible()
    await noSideScroll(s)
    await shot(s, `cpe04-roles-390-${theme}`)
    const c = await at(SALES, 'a_propose')
    const p = await open(browser, P.garam, PHONE, work(c, 'a_propose'), { theme })
    await expect(btn(p, '협상으로')).toBeVisible({ timeout: 60_000 })
    await noSideScroll(p)
    await shot(p, `cpe04-step-390-${theme}`)
    const b = await open(browser, P.hayun, PHONE, `/boards/${SALES.pid}`, { theme })
    await expect(b.getByTestId('board-data')).toBeVisible({ timeout: 60_000 })
    await noSideScroll(b)
    await shot(b, `cpe04-board-390-${theme}`)
    const f = await open(browser, P.hayun, PHONE, `/boards/${FACTORY.pid}`, { theme })
    await f.getByTestId('board-data').click()
    const week = f.locator('[data-testid="data-saved"][data-name="주마다 검수 결과"]')
    await expect(week).toContainText('피드백', { timeout: 60_000 }); await week.scrollIntoViewIfNeeded()
    await noSideScroll(f)
    await shot(f, `cpe04-stats-390-${theme}`)
    expect([...s.errors, ...p.errors, ...b.errors, ...f.errors]).toEqual([])
    for (const x of [s, p, b, f]) await x.context().close()
  }
})

test('F-CPE-05 영어로도 읽힌다', async ({ browser }) => {
  const p = await open(browser, P.seo, WIDE, '/boards', { lang: 'en' })
  await p.getByTestId('board-examples-open').click()
  await p.locator('[data-testid="example-item"][data-id="customer-support"]').click()
  await expect(p.getByTestId('example-sheet')).toContainText('Who holds each role')
  await p.locator('summary').first().click()
  await shot(p, 'cpe05-en-1280')
  const left = await p.getByTestId('example-sheet').evaluate((el) => [...el.querySelectorAll('b,small,span,p,i,legend,button,summary')].filter((x) => !x.children.length && !x.closest('[data-no-i18n]') && /[가-힣]/.test(x.textContent)).map((x) => x.textContent.trim()))
  expect(left.filter((x) => !x.includes('(예시)'))).toEqual([])
})

test('F-CPE-06 고객 칸에서 등록된 고객을 고르고, 없으면 그 자리에서 등록하고 돌아온다', async ({ browser }) => {
  const rowsOf = async (t) => (await S.api(P.seo.token, `/data/tables/${t}/rows`)).rows
  await expect.poll(async () => (await rowsOf('t-customer')).length).toBe(5)
  const p = await open(browser, P.garam, WIDE, `/boards/${SALES.pid}`)
  await p.getByTestId('board-request-open').click()
  const form = p.getByTestId('board-request-form').first(), cust = form.locator('[data-field="customer"]'), pickIt = () => cust.getByRole('button', { name: /고르기$/ }).click()
  await form.locator('[data-field="deal_name"] input').fill('바닥 검사 자동화')
  await pickIt(); await expect(p.getByTestId('ref-pick-option')).toHaveCount(5); await shot(p, 'cpe06-pick-1280')
  await p.getByTestId('ref-pick-input').fill('바사'); await expect(p.getByTestId('ref-pick-option')).toHaveCount(0)
  await p.getByTestId('ref-register').click()
  const reg = p.getByTestId('board-request-form').nth(1)
  await reg.locator('[data-field="name"] input').fill('바사물산'); await shot(p, 'cpe06-register-1280')
  await reg.getByRole('button', { name: '시작하기' }).click()
  await expect(cust.getByTestId('ref-made')).toContainText('바사물산')
  expect(await form.locator('[data-field="deal_name"] input').inputValue()).toBe('바닥 검사 자동화')
  await shot(p, 'cpe06-back-1280')
  await form.getByRole('button', { name: '시작하기' }).click(); await expect(p).toHaveURL(/\/routines\//)
  const made = (await rowsOf('t-customer')).find((r) => r.vals['customer-name'] === '바사물산')
  await expect.poll(async () => (await rowsOf('t-deal')).find((r) => r.vals['deal-deal_name'] === '바닥 검사 자동화')?.vals['deal-customer']).toBe(made.id)
  // the lead checks it on the register's own board; one no longer dealt with is not offered any more
  const [c] = await S.q(`select id::text as id, proc_inst_id as inst from todolist where tenant_id=$1 and proc_def_id=$2 and activity_id='a_check' and status::text='IN_PROGRESS' order by start_date desc limit 1`, [TENANT, CUSTOMER.pid])
  const h = await open(browser, P.hayun, WIDE, work(c, 'a_check'))
  await expect(btn(h, '확인 완료')).toBeVisible({ timeout: 60_000 })
  await h.getByTestId('step-screen').getByRole('button', { name: '거래 안 함', exact: true }).or(h.getByTestId('step-screen').getByLabel('거래 상태')).first().click()
  await checkAll(h); await shot(h, 'cpe06-check-1280')
  await btn(h, '확인 완료').click()
  await expect.poll(async () => (await rowsOf('t-customer')).find((r) => r.id === made.id).vals['customer-state']).toBe('거래 안 함')
  const f = await open(browser, P.garam, PHONE, `/boards/${SALES.pid}`)
  await f.getByTestId('board-request-open').click()
  await f.getByTestId('board-request-form').first().locator('[data-field="customer"]').getByRole('button', { name: /고르기$/ }).click()
  await expect(f.getByTestId('ref-pick-option')).toHaveCount(5); await expect(f.getByTestId('ref-pick-option').filter({ hasText: '바사물산' })).toHaveCount(0)
  await noSideScroll(f); await shot(f, 'cpe06-pick-390')
  await f.getByTestId('ref-pick-option').filter({ hasText: '나래기계' }).click(); await shot(f, 'cpe06-picked-390')
  expect([...p.errors, ...h.errors, ...f.errors]).toEqual([])
})

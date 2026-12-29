// 프로세스 패키지 — GitHub 저장소에서 받아 설치하고, 보드에서 건을 시작해 단계를 돌린다 (change openspec/changes/company-process-examples).
//   F-PKG-01 (PC) 목록 → 내용(흐름 · 단계 · 스킬 · 테이블) → 설치 → 보드 · 흐름 그림. 관리자가 아니면 없다
//   F-CPE-02 (PC) 영업: 단계가 열리면 제안서(PowerPoint) 초안이 편집기로 열려 있다 · 견적 승인은 영업 팀장만, 다른 사람에게는 누가 할 수 있는지 말한다
//   F-CPE-03 (PC) 소프트웨어 공장: 검수 단계의 데모 영상이 화면에서 재생된다 · 피드백을 고르면 구현으로 돌아간다 · 영상을 다시 쓰는 동안 「기다림」
//   F-CPE-04 (휴대폰 390) 단계 화면 · 보드 · 통계, 밝게와 어둡게 · 가로로 넘치지 않음
//   F-CPE-06 (PC · 휴대폰) 새 영업기회의 고객 칸: 등록된 고객을 찾아서 고르고, 없으면 그 자리에서 등록하고 돌아온다 → 영업 팀장이 확인하고 「거래 안 함」이면 고르는 칸에서 빠진다
//   F-PKG-02 (PC) 네 패키지: 보드의 「＋ 신규」로 시작한 건이 화면에서 단계마다 넘어가 끝난다
//   F-PKG-03 (PC) 같은 이름의 프로세스 · 다른 프로세스가 맡은 테이블 · 새 버전 · 회사에서 고친 것 · 그사이 바뀐 저장소 · 닿지 않는 저장소
//   F-PKG-06 (PKG_GITHUB=1 일 때만) 대역 없이 실제 GitHub 저장소에서: 토큰 없이, 네 패키지가 모두 공개된 그 커밋으로 설치된다
//   F-PKG-04 (휴대폰 390) 목록 · 내용 · 설치, 밝게와 어둡게        F-PKG-05 영어
// 자기 스택(회사 cpe-ui, 엔진 · 회사 그래프 · 모델은 대역, 편집기는 빌드된 office-host 가 있으면 실제). GitHub 저장소와 스킬을 받는 에이전트 서버는 대역이다
// (server/test/fixtures/packages.mjs — git 프로토콜로 답하지만 GitHub 은 아니다). 회사 · 사람 · 금액은 모두 지어낸 것.
//   PKG_GITHUB=1 이면 GitHub 대역을 쓰지 않고 기본 저장소(uengine-oss/process-gpt-packages)에서 받는다 — 저장소를 바꿔 보는 F-PKG-03 · 05 는 건너뛴다. 사진은 e2e/github/
//   cd e2e && ~/.claude/tools/lite/reclock.sh run cpe -- npx playwright test --project=feature tests/feature/company-process-examples.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const REAL = process.env.PKG_GITHUB === '1', SHOTS = path.join(REPO, 'openspec/changes/company-process-examples/e2e', REAL ? 'github' : '')
const WIDE = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9', TENANT = 'cpe-ui'
const X = await import(path.join(REPO, 'server/test/fixtures/packages.mjs')), { lay } = await import(path.join(REPO, 'server/test/fixtures/packageCases.mjs'))
const [FACTORY, SALES, CS, CUSTOMER] = X.EXAMPLES
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cpe-ui-'))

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

let S, FC, FL, OH, GH, SK, P = {}
test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg')
  const { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 })
  FC = Object.assign(await startFakeCompletion({ q: async (t, p) => (await db.query(t, p)).rows }), { db })
  FL = await startFakeLlm()
  // (what the public repository's main holds now, asked without anybody's credentials)
  const { GH_TOKEN, GITHUB_TOKEN, ...bare } = process.env
  GH = REAL ? { url: '', first: execFileSync('git', ['-c', 'credential.helper=', 'ls-remote', `https://github.com/${X.REPO}`, 'refs/heads/main'], { env: { ...bare, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).toString().slice(0, 40), close: async () => {} } : await X.startPackageRepo()
  SK = await X.startSkillServer({ q: async (t, p) => (await db.query(t, p)).rows, tenant: () => TENANT })
  if (officeHostDir()) OH = await startOfficeHost({ from: 5475 })
  S = await startStack({ tenant: TENANT, apiFrom: 9571, webFrom: 5971, graph: true, graphPort: 9286, officeTarget: OH?.url || null, env: {
    PRO_ONTO_ENGINE: 'map', PRO_STEP_UI: 'off', PRO_LLM_BASE_URL: FL.url, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: SK.url, PRO_FOLDERS_GITHUB_STANDIN: GH.url, PRO_PACKAGES_REPO: '', PRO_PACKAGES_REF: '', PRO_FOLDERS_ROOT: path.join(DIR, 'folders'), PRO_WORKSPACE_DIR: path.join(DIR, 'workspace'), PGPT_ROOT: X.enginesHome(path.join(DIR, 'pgpt')), PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: FC.url, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0',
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
    for (const t of ['pro_sor_issues', 'pro_sor_outbox', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs', 'pro_sor_owners', 'pro_sor_processes', 'pro_sor_connections', 'todolist', 'bpm_proc_inst', 'form_def', 'proc_def', 'pro_role_assignments', 'pro_step_ui', 'notifications', 'handover_events', 'pro_team_members', 'pro_packages', 'tenant_skills', 'pro_skill_visibility', 'pro_folders', 'users']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
    await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  await OH?.stop(); await GH?.close().catch(() => {}); await SK?.close(); fs.rmSync(DIR, { recursive: true, force: true })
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
const rowsOf = async (t) => (await S.api(P.seo.token, `/data/tables/${t}/rows`)).rows
// who holds what in these tests
const HOLD = () => ({ '영업 담당': P.garam.id, '영업 팀장': P.hayun.id, '경영지원': P.doyun.id, 요청자: P.doyun.id, PO: P.hayun.id, '구현 담당': P.garam.id, '개발 담당': P.garam.id, '운영 담당': P.doyun.id, 'CS 담당': P.garam.id, '분석 담당': P.garam.id, '현장 담당': P.doyun.id, 'CS 리드': P.hayun.id })
const holdersOf = (spec) => Object.fromEntries(spec.roles.map((r) => { if (!HOLD()[r.name]) throw new Error(`누가 맡나: ${r.name}`); return [r.name, HOLD()[r.name]] }))
async function choose(p) { for (const el of await p.getByTestId('package-role').all()) { const r = await el.getAttribute('data-role'); await el.selectOption(HOLD()[r] || P.hayun.id) } }
const detail = async (p, id) => { await p.goto(`/packages/${id}`); await expect(p.getByTestId('package-panel')).toBeVisible({ timeout: 60_000 }) }
const noKorean = (loc) => loc.evaluate((el) => [...el.querySelectorAll('*')].filter((x) => !x.children.length && !x.closest('[data-no-i18n]') && !x.closest('.djs-container') && /[가-힣]/.test(x.textContent)).map((x) => x.textContent.trim()))

test('F-PKG-01 저장소의 패키지를 보고 설치하면 보드와 그림으로 이어진다', async ({ browser }) => {
  const p = await open(browser, P.seo, WIDE, '/boards')
  await p.getByTestId('board-packages').click()
  await expect(p.getByTestId('package-item')).toHaveCount(4)
  await expect(p.getByTestId('packages-repo')).toContainText(X.REPO); await expect(p.getByTestId('packages-repo')).toContainText(GH.first.slice(0, 7))
  // (「프로세스」 is lit here, not 「데이터」 at the end of the menu)
  await expect(p.locator('button[data-tab="routine"]')).toHaveClass(/\bon\b/); await expect(p.locator('button[data-tab="data"]')).not.toHaveClass(/\bon\b/)
  await shot(p, 'pkg01-list-1280')
  await p.locator('[data-testid="package-item"][data-id="sales-pipeline"]').click()
  await expect(p.getByTestId('package-steps').locator('li')).toHaveCount(SALES.steps.length)
  await expect(p.locator('.djs-container svg').first()).toBeVisible()
  // one press is enough: the roles start with the person installing
  await expect(p.getByTestId('package-install')).toBeEnabled()
  for (const el of await p.getByTestId('package-role').all()) await expect(el).toHaveValue(P.seo.id)
  await expect(p.getByTestId('package-with')).toContainText('고객사 등록')
  await shot(p, 'pkg01-detail-1280')
  await p.getByText('설치하면 생기는 것').click()
  await expect(p.locator('[data-testid="package-plan-table"][data-state="new"]')).toHaveCount(3)
  await expect(p.locator('[data-testid="package-plan-skill"][data-state="new"]')).toHaveCount(6)
  await p.getByTestId('package-skill').filter({ hasText: 'proposal-writing' }).locator('summary').click()
  await midway(p.getByTestId('package-skill').filter({ hasText: 'proposal-writing' })); await shot(p, 'pkg01-skill-1280')
  await p.getByTestId('package-table').first().locator('summary').click()
  await midway(p.getByTestId('package-table').first()); await shot(p, 'pkg01-table-1280')
  // (the customers' table comes with another package: what it keeps and who sees it is said here too)
  const cust = p.getByTestId('package-table').filter({ has: p.getByTestId('package-table-from') }); await expect(cust).toHaveCount(1); await cust.locator('summary').click()
  await expect(cust).toContainText('고객사 등록'); await expect(cust).toContainText('팀 모두가 봐요'); await expect(cust).toContainText('민감 항목'); await midway(cust); await shot(p, 'pkg01-table-with-1280')
  await choose(p)
  await p.getByTestId('package-install').click()
  await expect(p.getByTestId('package-done')).toContainText('영업기회 관리', { timeout: 60_000 })
  await shot(p, 'pkg01-installed-1280')
  expect(SK.got).toHaveLength(6)
  await p.getByTestId('package-map').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-view', 'bpmn', { timeout: 60_000 }); await p.waitForTimeout(2500)
  await shot(p, 'pkg01-bpmn-1280')
  await detail(p, SALES.id)
  await expect(p.getByTestId('package-installed')).toBeVisible(); await expect(p.getByTestId('package-install')).toHaveCount(0)
  await p.getByTestId('package-board').click()
  await expect(p.getByTestId('board')).toHaveAttribute('data-def', SALES.pid, { timeout: 60_000 })
  await shot(p, 'pkg01-board-1280')
  await p.goto('/packages')
  await expect(p.locator('[data-testid="package-item"][data-state="on"]')).toHaveCount(2)
  expect(p.errors).toEqual([])
  // someone who is not an administrator is not offered it, and is told so at the address
  const g = await open(browser, P.garam, WIDE, '/boards')
  await expect(g.getByTestId('board-hub-item').first()).toBeVisible()
  await expect(g.getByTestId('board-packages')).toHaveCount(0)
  await g.goto('/packages'); await expect(g.getByTestId('packages-error')).toContainText('관리자만')
  // the test's own cases (a package brings none): the customers, then the deals that point to them
  await lay(S.q, { tenant: TENANT, spec: CUSTOMER, holder: holdersOf(CUSTOMER) })
  await expect.poll(async () => (await rowsOf('t-customer')).length, { timeout: 60_000 }).toBe(5)
  PICKS = new Map((await rowsOf('t-customer')).map((r) => [r.vals['customer-name'], { id: r.id, name: r.vals['customer-name'] }]))
  await lay(S.q, { tenant: TENANT, spec: SALES, holder: holdersOf(SALES), picks: PICKS })
  await expect.poll(async () => (await rowsOf('t-deal')).length, { timeout: 60_000 }).toBe(5)
  const h = await open(browser, P.hayun, WIDE, `/boards/${SALES.pid}`)
  await h.getByTestId('board-data').click()
  await expect(h).toHaveURL(/\/data\?tab=stats&process=/)
  await expect(h.locator('button[data-tab="data"]')).toHaveClass(/\bon\b/); await expect(h.locator('button[data-tab]').last()).toHaveText('데이터')
  await expect(h.locator('[data-testid="data-saved"][data-name="영업 단계별 수와 금액"]')).toContainText('74,000,000')
  await shot(h, 'cpe01-stats-1280')
})
let PICKS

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
  const s = await open(browser, P.seo, WIDE, '/packages')
  await detail(s, FACTORY.id); await choose(s); await s.getByTestId('package-install').click(); await expect(s.getByTestId('package-done')).toBeVisible({ timeout: 60_000 })
  await lay(S.q, { tenant: TENANT, spec: FACTORY, holder: holdersOf(FACTORY) })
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

test('F-CPE-04 휴대폰에서도 보고 고른다', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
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
    expect([...p.errors, ...b.errors, ...f.errors]).toEqual([])
    for (const x of [p, b, f]) await x.context().close()
  }
})

test('F-CPE-06 고객 칸에서 등록된 고객을 고르고, 없으면 그 자리에서 등록하고 돌아온다', async ({ browser }) => {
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

// what a person fills in: every empty field of the step's screen (or the start form), by its kind
async function fill(p, box) {
  for (const el of await box.locator('input:visible, textarea:visible, select:visible').all()) {
    const [tag, type, val, ro] = await el.evaluate((x) => [x.tagName, x.type, x.value, x.readOnly || x.disabled])
    if (ro || type === 'file' || type === 'radio' || (val && type !== 'checkbox')) continue
    if (tag === 'SELECT') await el.selectOption({ index: 1 }).catch(() => {})
    else if (type === 'checkbox') await el.check()
    else await el.fill(type === 'date' ? '2027-03-02' : type === 'number' ? '1200000' : type === 'url' ? 'https://example.test/' : '시험으로 적은 내용이에요')
  }
}
const PATH = { a_plan: 'approve', a_review: 'accept', a_announce: 'send', a_meet: 'propose', a_propose: 'negotiate', a_quote: 'contract', a_contract: 'collect', a_collect: 'care', a_renew: 'end', a_answer: 'send', a_field: 'solved', a_learn: 'keep', a_check: 'ok' }
test('F-PKG-02 네 패키지 모두: 보드에서 시작한 건이 단계마다 넘어가 끝난다', async ({ browser }) => {
  const s = await open(browser, P.seo, WIDE, '/packages')
  await detail(s, CS.id); await choose(s); await s.getByTestId('package-install').click(); await expect(s.getByTestId('package-done')).toBeVisible({ timeout: 60_000 })
  const pages = {}
  for (const spec of [CUSTOMER, CS, FACTORY, SALES]) {
    const holder = holdersOf(spec), who = (role) => Object.values(P).find((x) => x.id === holder[role]), as = async (id) => (pages[id] ||= await open(browser, who(spec.roles.find((r) => holder[r.name] === id).name), WIDE, '/boards'))
    const before_ = new Set((await S.q('select proc_inst_id as id from bpm_proc_inst where tenant_id=$1', [TENANT])).map((r) => r.id))
    let p = await as(holder[spec.steps[0].role])
    await p.goto(`/boards/${spec.pid}`)
    await p.getByTestId('board-request-open').click()
    const form = p.getByTestId('board-request-form').first()
    await expect(form).toBeVisible()
    const cust = form.getByRole('button', { name: /고르기$/ })
    if (await cust.count()) { await cust.first().click(); await p.getByTestId('ref-pick-option').first().click() }
    await fill(p, form)
    await form.getByRole('button', { name: '시작하기' }).click()
    let inst = null
    await expect.poll(async () => (inst = (await S.q('select proc_inst_id as id from bpm_proc_inst where tenant_id=$1 and proc_def_id=$2', [TENANT, spec.pid])).map((r) => r.id).find((x) => !before_.has(x))), { timeout: 60_000 }).toBeTruthy()
    const went = []
    for (let i = 0; i < 12; i++) {
      let t = null
      await expect.poll(async () => { const [c] = await S.q('select status::text as s from bpm_proc_inst where proc_inst_id=$1', [inst]); [t] = await S.q(`select id::text as id, activity_id as step, user_id as "user" from todolist where proc_inst_id=$1 and status::text='IN_PROGRESS'`, [inst]); return c.s === 'COMPLETED' ? 'done' : t && t.id !== went.at(-1)?.id ? 'step' : '' }, { timeout: 90_000 }).toMatch(/done|step/)
      if (!t) break
      went.push(t)
      const step = X.stepBy(spec, t.step), way = step.ways?.find((w) => w.value === PATH[t.step]) || null
      p = await as(t.user); await p.goto(work({ inst }, t.step))
      await expect(p.getByTestId('step-screen')).toBeVisible({ timeout: 60_000 })
      const doc = p.getByTestId('work-document')
      if (step.doc?.auto) await expect(doc).toHaveAttribute('data-state', 'ready', { timeout: 180_000 })
      await fill(p, p.getByTestId('step-screen'))
      await checkAll(p)
      await (step.ways?.length > 1 ? btn(p, way.label) : p.getByTestId('step-screen').locator('.a2-btn, button').filter({ hasNotText: /고르기|기본 화면/ }).last()).click()
    }
    const [end] = await S.q('select status::text as s from bpm_proc_inst where proc_inst_id=$1', [inst])
    expect([spec.id, end.s]).toEqual([spec.id, 'COMPLETED'])
    await p.goto(`/boards/${spec.pid}`); await expect(p.getByTestId('board')).toBeVisible(); await shot(p, `pkg02-${spec.id}-1280`)
  }
  expect(Object.values(pages).flatMap((x) => x.errors)).toEqual([])
})

test('F-PKG-06 실제 GitHub 에서: 토큰 없이, 네 패키지가 모두 공개된 그 커밋으로 설치된다', async ({ browser }) => {
  test.skip(!REAL, 'PKG_GITHUB=1 일 때만')
  expect(await S.q('select package_id as id, repo, commit_sha as sha, state from pro_packages where tenant_id=$1 order by 1', [TENANT])).toEqual(X.EXAMPLES.map((x) => ({ id: x.id, repo: X.REPO, sha: GH.first, state: 'on' })).sort((a, b) => (a.id < b.id ? -1 : 1)))
  expect(await S.q(`select 1 from pro_connections where tenant_id=$1 and provider='github'`, [TENANT]).catch(() => [])).toEqual([])
  const p = await open(browser, P.seo, WIDE, '/packages')
  await p.getByTestId('packages-fresh').click()
  await expect(p.locator('[data-testid="package-item"][data-state="on"]')).toHaveCount(4, { timeout: 60_000 })
  await expect(p.getByTestId('packages-broken')).toHaveCount(0)
  await expect(p.getByTestId('packages-repo').locator('.cm')).toHaveText(GH.first.slice(0, 7)); await expect(p.getByTestId('packages-repo').locator('.cm')).toHaveAttribute('href', `https://github.com/${X.REPO}/commit/${GH.first}`)
  await shot(p, 'pkg06-list-1280')
})
test('F-PKG-03 이미 있는 것을 덮지 않고, 새 버전은 고른 뒤에만 바꾼다', async ({ browser }) => {
  test.skip(REAL, '저장소를 바꾸거나 끊는 시험은 대역으로만')
  const at_ = 'customer-support', file = (n) => `packages/${at_}/${n}`, p = await open(browser, P.seo, WIDE, '/packages')
  const newer = async (v) => GH.put({ [file('manifest.json')]: JSON.stringify({ ...GH.read(`${at_}/manifest.json`), version: v }, null, 2) + '\n' }, v)
  // looked at, and meanwhile the repository changed: shown again, nothing put in
  await newer('1.1.0'); await p.getByTestId('packages-fresh').click()
  await expect(p.locator(`[data-testid="package-item"][data-id="${at_}"]`)).toHaveAttribute('data-state', 'newer')
  await shot(p, 'pkg03-newer-1280')
  // the company changed it after it was installed
  await S.q(`update proc_def set definition = jsonb_set(definition::jsonb, '{processDefinitionName}', '"회사 이름"') where tenant_id=$1 and id=$2`, [TENANT, CS.pid])
  await detail(p, at_)
  await expect(p.getByTestId('package-newer')).toContainText('1.0.0 → 1.1.0')
  await expect(p.getByTestId('package-install')).toBeDisabled()
  await newer('1.2.0')
  await p.getByTestId('package-replace').click(); await shot(p, 'pkg03-replace-1280')
  await p.getByTestId('package-install').click()
  await expect(p.getByTestId('package-error')).toContainText('저장소가 바뀌었어요'); await expect(p.getByTestId('package-newer')).toContainText('1.2.0')
  await p.getByTestId('package-install').click()
  await expect(p.getByTestId('package-done')).toContainText('새 버전으로 바꿨어요', { timeout: 60_000 })
  expect((await S.q('select count(*)::int as n from proc_def_version where tenant_id=$1 and proc_def_id=$2', [TENANT, CS.pid]))[0].n).toBe(2)
  // thrown away here, and another process has its name and keeps its table: a name of its own, and only without the tables
  await S.q('delete from pro_packages where tenant_id=$1 and package_id=$2', [TENANT, at_])
  await detail(p, at_)
  await expect(p.getByTestId('package-name')).toHaveValue('CS 관리 2'); await expect(p.getByTestId('package-named')).toBeVisible()
  await expect(p.getByTestId('package-notables')).toContainText('이미 맡고 있어요'); await expect(p.getByTestId('package-install')).toHaveText('테이블 없이 설치')
  await shot(p, 'pkg03-taken-1280')
  await p.getByTestId('package-name').fill('영업기회 관리'); await p.getByTestId('package-install').click()
  await expect(p.getByTestId('package-error')).toContainText('이미 있어요')
  await p.getByTestId('package-name').fill('두 번째 CS'); await p.getByTestId('package-install').click()
  await expect(p.getByTestId('package-done')).toContainText('두 번째 CS', { timeout: 60_000 })
  await p.getByTestId('package-board').click(); await expect(p.getByTestId('board')).toHaveAttribute('data-def', `${CS.pid}_2`, { timeout: 60_000 })
  // a package that doesn't hold to the format is not offered, and says why
  await GH.put({ 'packages/odd/manifest.json': '{"schemaVersion": 1}' }, 'odd')
  await p.goto('/packages'); await p.getByTestId('packages-fresh').click()
  await p.getByTestId('packages-broken').locator('summary').click(); await expect(p.getByTestId('package-item')).toHaveCount(4); await shot(p, 'pkg03-broken-1280')
  expect(p.errors).toEqual([])
})

test('F-PKG-04 휴대폰에서도 보고 설치한다', async ({ browser }) => {
  // (a company with nothing installed: what was put in above is put away)
  await S.q('delete from pro_packages where tenant_id=$1', [TENANT]); await S.q('update proc_def set isdeleted=true where tenant_id=$1', [TENANT])
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, P.seo, PHONE, '/packages', { theme })
    await expect(p.getByTestId('package-item')).toHaveCount(4)
    await noSideScroll(p); await shot(p, `pkg04-list-390-${theme}`)
    await p.locator(`[data-testid="package-item"][data-id="${theme === 'light' ? 'software-factory' : 'customer-support'}"]`).click()
    await expect(p.getByTestId('package-install')).toBeEnabled()
    await noSideScroll(p); await shot(p, `pkg04-detail-390-${theme}`)
    await midway(p.getByTestId('package-steps')); await shot(p, `pkg04-steps-390-${theme}`)
    await p.getByTestId('package-skill').first().locator('summary').click(); await midway(p.getByTestId('package-skill').first()); await noSideScroll(p); await shot(p, `pkg04-skill-390-${theme}`)
    if (theme === 'light') { await p.getByTestId('package-install').click(); await expect(p.getByTestId('package-done')).toBeVisible({ timeout: 60_000 }); await noSideScroll(p); await p.getByTestId('package-done').scrollIntoViewIfNeeded(); await shot(p, 'pkg04-installed-390-light') }
    expect(p.errors).toEqual([]); await p.context().close()
  }
})

test('F-PKG-05 영어로도 읽힌다 · 저장소에 닿지 않으면 그렇게 말한다', async ({ browser }) => {
  test.skip(REAL, '저장소를 바꾸거나 끊는 시험은 대역으로만')
  const p = await open(browser, P.seo, WIDE, '/packages', { lang: 'en' })
  await expect(p.getByRole('heading', { name: 'Get packages' })).toBeVisible(); await expect(p.getByTestId('package-item')).toHaveCount(4)
  expect(await noKorean(p.locator('.in'))).toEqual([]); await shot(p, 'pkg05-list-en-1280')
  await detail(p, 'customer-support'); for (const x of await p.locator('.two summary').all()) await x.click()
  expect(await noKorean(p.getByTestId('package-detail'))).toEqual([]); await p.evaluate(() => document.querySelector('.page').scrollTo(0, 0)); await shot(p, 'pkg05-detail-en-1280')
  await GH.close()
  await p.goto('/packages'); await p.getByTestId('packages-fresh').click()
  await expect(p.getByTestId('packages-error')).toBeVisible({ timeout: 90_000 }); await shot(p, 'pkg05-unreachable-en-1280')
})

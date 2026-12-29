// 회사 자료 화면(change process-system-of-record — 서버 server/lib/sor · routes/sor.js, 화면 src/views/DataView.vue · src/components/data).
// 서버 규칙은 server/test/company-data*.test.js 가 본다 — 여기는 사람이 화면에서 하는 일.
//   F-PSR-01 (PC) 첫 한 바퀴: 세 프로세스를 켜면 테이블과 관계가 생기고, 고객을 가리키는 인시던트 · 리드가 쌓이며, 고객 하나에 둘이 함께 보인다
//   F-PSR-02 (PC) 저장한 통계: 고객별 인시던트 수, 통화가 다른 금액은 따로 더한다
//   F-PSR-03 (PC) 말로 고치기: 바뀔 모습 → 바꾸기 → 되돌리기, 말로 묻고 저장하기 (모델은 대역)
//   F-PSR-04 (PC) 손으로 테이블 만들기 · DB 에서 바꾸면 그림이 따라온다
//   F-PSR-05 (PC) 행 더하기 · 고치기 · 이력 · 확인할 것
//   F-PSR-06 (PC) 글로 적은 이름을 테이블로 잇기, 다른 데이터베이스 연결
//   F-PSR-07 (PC) 관리자가 아닌 사람: 바꾸는 단추 없음 · 민감한 칸은 가림 · 말로는 제안만
//   F-PSR-08 (휴대폰 · 어둡게 · 영어) 카드 목록 · 말로 하기 · 한국어 조작 글이 남지 않음
//   F-PSR-11 (PC · 휴대폰) 위쪽 메뉴 맨 끝의 「데이터」: 눌러서 · 주소로 · 새로 고쳐서, 보드의 「회사 자료」 링크도 그대로, 회사에서 빠진 사람에게는 없다
// 자기 스택(lib/localStack.js)과 지어낸 회사. 반드시 이 시험만의 DB 에서 돌린다 — 시험이 스키마와 계정을 만들고 지운다.
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

const TENANT = 'sor-test-ui'
process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
const FX = await import(path.join(REPO, 'server/test/fixtures/sor.mjs'))
test.describe.configure({ mode: 'serial', timeout: 240_000 })
const expect = baseExpect.configure({ timeout: 25_000 })
test.use({ actionTimeout: 25_000, navigationTimeout: 90_000 })
const SHOTS = process.env.SOR_SHOTS || path.join(REPO, 'openspec/changes/process-system-of-record/e2e')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'

// the model's stand-in: a plan for each sentence this test says, nothing for anything else (the proposal falls back to the plain one)
const PLANS = {
  '고객에 메모 열을 더해 줘': { kind: 'change', say: '고객에 「메모」 열을 더할게요.', ops: [{ op: 'add_column', table: 'customers', column: { name: 'memo', label: '메모', kind: 'longtext' } }] },
  '고객에 지역도 적게 해 줘': { kind: 'change', say: '고객에 「지역」 열을 더할게요.', ops: [{ op: 'add_column', table: 'customers', column: { name: 'region', label: '지역', kind: 'text' } }] },
  '연락처는 지워 줘': { kind: 'change', say: '「연락처」 칸을 지울게요.', ops: [{ op: 'drop_column', table: 'customers', column: 'contact' }] },
  '고객 등급별 인시던트 수': { kind: 'query', say: '고객 등급별로 셌어요.', plan: { table: 'incidents', measures: [{ op: 'count' }], group: [{ path: ['customer_id'], column: 'grade' }] } },
}
let S, W, SEO, GARAM, model
const CUST = {}, SCHEMA = async () => (await S.q("select schema_name from pro_sor_connections where tenant_id=$1 and kind='inside'", [TENANT]))[0].schema_name
test.beforeAll(async () => {
  test.setTimeout(400_000); fs.mkdirSync(SHOTS, { recursive: true })
  model = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    let out = null; try { for (const m of JSON.parse(b).messages) if (m.role === 'user') { const x = JSON.parse(m.content); if (x.text) out = PLANS[x.text] || { kind: 'say', say: '무엇을 바꾸거나 셀지 조금 더 적어 주세요.' } } } catch { /* not ours */ }
    if (!out) { res.writeHead(400); return res.end('{}') }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })) }) })
  await new Promise((r) => model.listen(0, '127.0.0.1', r))
  S = await startStack({ tenant: TENANT, apiFrom: 9501, webFrom: 5901, env: { PRO_SOR_TICK_MS: '500', PRO_SOR_PRIVATE_HOSTS: '1', PRO_LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE } })
  W = await FX.world({ admin: '백도현' })
  SEO = await S.person('sor-ui-seo@example.test', '한서윤'); GARAM = await S.person('sor-ui-garam@example.test', '윤가람')
  for (const p of [SEO, GARAM]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, [SEO.id, GARAM.id]])
  const { installPack } = await import(path.join(REPO, 'server/lib/sor/index.js'))
  for (const f of ['customer', 'incident', 'sales']) { W[f] = await W.define(f, { owner: SEO.id }); await installPack(W[f], FX.PACKS[f]) }
  await W.define('supply', { name: '비품 신청(가상)', owner: SEO.id, steps: [['ask', '신청', '직원'], ['ok', '승인', '팀장']], forms: { ask: [{ key: 'item', text: '품목', type: 'text' }, { key: 'who', text: '거래처', type: 'text' }, { key: 'price', text: '금액', type: 'number' }], ok: [{ key: 'opinion', text: '의견', type: 'textarea' }] } })
  for (const [name, grade] of [['가나정밀', 'key'], ['다라전자', 'normal'], ['마바물산', 'normal']]) await W.run(W.customer, 'register', { name, grade, contact: '02-000-1000' }, { by: GARAM })
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  const ids = [SEO, GARAM].filter(Boolean).map((p) => p.id)
  await W?.clean(); await S.q('drop schema if exists sor_ui_far cascade').catch(() => {})
  await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
  await S.stop(); model.close();
})
async function open(browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme })
  await ctx.addInitScript(([s, th, lg]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url); return p
}
const shot = async (p, n) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const done = async (p) => { expect(p.errors).toEqual([]); expect(await p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)).toBe(true); await p.context().close() }
const node = (p, name) => p.locator(`[data-testid="data-node"][data-table="${name}"]`)
const rowsOf = async (t, who = SEO) => (await S.api(who.token, `/data/tables/${t}/rows`)).rows
const say = async (p, t) => { await p.getByTestId('data-talk-input').fill(t); await p.getByTestId('data-talk-send').click() }

test('F-PSR-01 첫 한 바퀴', async ({ browser }) => {
  const g = await open(browser, GARAM, PHONE, '/data'); await expect(g.getByText('볼 수 있는 테이블이 아직 없어요')).toBeVisible(); await expect(g.getByText('관리자나 프로세스 담당자가 자료를 쌓기 시작하면')).toBeVisible(); await expect(g.getByTestId('data-first')).toHaveCount(0); await shot(g, 'a9-empty-member-phone'); await done(g)
  const p = await open(browser, SEO, WIDE, '/data')
  await expect(p.getByText('아직 테이블이 없어요')).toBeVisible(); await shot(p, 'a0-empty-pc')
  await p.getByTestId('data-first').click()
  await p.getByTestId('data-candidate').filter({ hasText: '고객사 등록' }).click()
  await expect(p.getByText('이 프로세스와 함께 온 설계예요')).toBeVisible(); await shot(p, 'a1-propose-pc')
  await p.getByTestId('data-setup-go').click()
  await expect(node(p, 'customers')).toBeVisible()
  await expect.poll(async () => (await rowsOf('t-customer')).length).toBe(3)
  for (const x of await rowsOf('t-customer')) CUST[x.vals['c-name']] = { id: x.id, name: x.vals['c-name'] }
  for (const f of ['인시던트 처리', '영업 기회 처리']) { await p.getByTestId('data-add').click(); await p.getByTestId('data-add-process').click(); await p.getByTestId('data-candidate').filter({ hasText: f }).click(); await p.getByTestId('data-setup-go').click(); await expect(p.getByTestId('data-setup')).toHaveCount(0) }
  // the customer is picked, not typed
  for (const [c, title, level] of [['가나정밀', '설비 3호기 멈춤', 'high'], ['가나정밀', '센서 값 튐', 'low'], ['다라전자', '접속이 느림', 'low']]) await W.run(W.incident, 'report', { customer: CUST[c], title, level }, { by: GARAM })
  for (const [c, subject, amount, currency] of [['가나정밀', '예비 부품 공급', 32000000, 'KRW'], ['다라전자', '검사 장비 교체', 18500000, 'KRW'], ['마바물산', '해외 라인 증설', 24000, 'USD']]) { const i = await W.start(W.sales, { people: [GARAM] }); await W.step(i, W.sales, 'lead', { customer: CUST[c], subject }, { by: GARAM }); await W.step(i, W.sales, 'quote', { amount, currency }, { by: GARAM, startedAgo: 3, endedAgo: 2 }) }
  await expect.poll(async () => [(await rowsOf('t-incident')).length, (await rowsOf('t-lead')).filter((x) => x.vals['l-amount']).length]).toEqual([3, 3])
  await expect(node(p, 'incidents')).toContainText('→ 고객'); await expect(node(p, 'leads')).toContainText('→ 고객')
  await node(p, 'customers').click(); await expect(p.getByTestId('data-picked')).toContainText('인시던트 처리'); await shot(p, 'a2-map-pc-light')
  await p.getByTestId('data-picked-rows').click(); await expect(p.getByTestId('data-row')).toHaveCount(3); await shot(p, 'a3-rows-pc')
  await p.getByTestId('data-row').filter({ hasText: '가나정밀' }).click()
  await expect(p.getByTestId('data-child')).toHaveCount(2); await expect(p.getByText('설비 3호기 멈춤')).toBeVisible(); await expect(p.getByText('예비 부품 공급')).toBeVisible(); await shot(p, 'a4-customer-pc')
  await done(p)
})
test('F-PSR-02 통계', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, '/data?tab=stats')
  const by = p.locator('[data-testid="data-saved"][data-name="고객별 인시던트 수"]')
  await expect(by.getByTestId('data-stat-row').first()).toContainText('가나정밀'); await expect(by.getByTestId('data-stat-row').first()).toContainText('2')
  const sum = p.locator('[data-testid="data-saved"][data-name="영업 리드 예상 금액 합계"]')
  await expect(sum).toContainText('50,500,000'); await expect(sum).toContainText('24,000'); await shot(p, 'b0-stats-pc'); await done(p)
})
test('F-PSR-03 말로 고치고 묻기', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, '/data')
  await say(p, '고객에 메모 열을 더해 줘'); await expect(p.getByTestId('data-preview')).toBeVisible(); await expect(node(p, 'customers').locator('.new')).toContainText('메모'); await shot(p, 'c0-talk-preview-pc')
  await p.getByTestId('data-plan-go').click(); await expect(p.getByText('바꿨어요. 「바뀐 기록」에서')).toBeVisible(); await expect(node(p, 'customers')).toContainText('메모')
  await say(p, '연락처는 지워 줘'); await expect(p.getByTestId('data-plan-loss')).toContainText('3'); await expect(p.getByTestId('data-plan-go')).toBeDisabled(); await shot(p, 'c1-talk-loss-pc')
  await p.getByTestId('data-plan-sure').check(); await p.getByTestId('data-plan-go').click(); await expect(node(p, 'customers')).not.toContainText('연락처')
  await p.getByTestId('data-tab-changes').click(); await p.getByTestId('data-undo').first().click(); await expect(p.getByTestId('data-undo-look')).toBeVisible(); await shot(p, 'c2-undo-pc'); await p.getByTestId('data-undo-go').click()
  await expect(p.getByText('되돌렸어요.', { exact: true })).toBeVisible()
  expect((await rowsOf('t-customer')).every((x) => x.vals['c-contact'] === '02-000-1000')).toBe(true)
  await p.getByTestId('data-tab-map').click(); await say(p, '고객 등급별 인시던트 수'); await expect(p.getByTestId('data-talk').getByTestId('data-stat-row').first()).toContainText('핵심'); await shot(p, 'c3-ask-pc')
  await p.getByTestId('data-stat-keep').click(); await expect(p.getByText('통계에 저장했어요')).toBeVisible(); await done(p)
})
test('F-PSR-04 손으로 만들기 · DB 에서 바꾼 것', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, '/data')
  await p.getByTestId('data-add').click(); await p.getByTestId('data-add-table').click()
  await p.getByTestId('data-table-label').fill('방문 기록'); await p.getByTestId('data-col-label').first().fill('제목')
  await p.getByTestId('data-col-add').click(); await p.getByTestId('data-col-label').nth(1).fill('고객'); await p.getByTestId('data-col-kind').nth(1).selectOption('ref'); await p.getByTestId('data-col-ref').selectOption({ label: '고객' })
  await p.getByTestId('data-col-add').click(); await p.getByTestId('data-col-label').nth(2).fill('방문한 날'); await p.getByTestId('data-col-kind').nth(2).selectOption('date'); await shot(p, 'd0-make-pc')
  await p.getByTestId('data-table-see-plan').click(); await p.getByTestId('data-plan-go').click()
  const made = p.getByTestId('data-node').filter({ hasText: '방문 기록' }); await expect(made).toContainText('→ 고객')
  // somebody adds a column in the database itself: the drawing follows by itself, with nothing told to it
  const s = await SCHEMA(); await S.q(`alter table "${s}".incidents add column severity_score numeric`); await expect(node(p, 'incidents')).toContainText('severity_score', { timeout: 40_000 }); await shot(p, 'd1-follows-db-pc')
  await S.q(`alter table "${s}".incidents drop column severity_score`); await done(p)
})
test('F-PSR-05 행 · 이력 · 확인할 것', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, '/data/t-customer')
  await p.getByTestId('data-row-add').click(); await p.getByTestId('data-form').locator('input').first().fill('사아기공'); await shot(p, 'e0-add-pc'); await p.getByTestId('data-form-save').click(); await expect(p.getByTestId('data-row').filter({ hasText: '사아기공' })).toBeVisible()
  await p.getByTestId('data-row').filter({ hasText: '다라전자' }).click(); await p.getByTestId('data-row-edit').click(); await p.getByTestId('data-form').locator('input').first().fill('다라전자(주)'); await p.getByTestId('data-form-save').click(); await expect(p.getByTestId('data-one')).toContainText('다라전자(주)')
  await p.getByTestId('data-history').click(); await expect(p.getByTestId('data-history-list')).toContainText('한서윤'); await shot(p, 'e1-history-pc')
  await W.run(W.incident, 'report', { customer: '라마바사', title: '이름만 적은 접수', level: 'high' }, { by: GARAM })
  await W.run(W.customer, 'register', { grade: 'normal' }, { by: GARAM })
  await p.goto('/data?tab=issues'); await expect.poll(async () => { await p.reload(); await p.getByTestId('data-issues').waitFor(); await p.waitForTimeout(400); return p.getByTestId('data-issue').count() }, { timeout: 40_000 }).toBeGreaterThan(1); await shot(p, 'e2-issues-pc'); await done(p)
})
test('F-PSR-06 겹친 이름 잇기 · 다른 데이터베이스', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, '/data')
  await p.getByTestId('data-add').click(); await p.getByTestId('data-add-process').click(); await p.getByTestId('data-candidate').filter({ hasText: '비품 신청' }).click(); await expect(p.getByText('단계의 칸을 그대로 옮긴 기본 설계예요')).toBeVisible(); await shot(p, 'f0-propose-plain-pc'); await p.getByTestId('data-setup-go').click(); await expect(p.getByTestId('data-setup')).toHaveCount(0)
  for (const [item, who] of [['장갑', '가나정밀'], ['테이프', '가나 정밀'], ['상자', '새로운상사']]) await W.run(W.made.defs.at(-1), 'ask', { item, who, price: 10000 }, { by: GARAM })
  const t = (await S.api(SEO.token, '/data')).places.find((x) => x.kind === 'inside').tables.find((x) => x.label.includes('비품')); await expect.poll(async () => (await rowsOf(t.id)).length).toBe(3)
  await p.getByTestId('data-add').click(); await p.getByTestId('data-add-merge').click(); await p.getByTestId('data-merge-from').selectOption({ label: `${t.label} · 거래처` }); await p.getByTestId('data-merge-into').selectOption({ label: '고객' }); await p.getByTestId('data-merge-look').click()
  await expect(p.locator('[data-name]')).toHaveCount(3)
  await p.locator('[data-name="가나 정밀"]').getByRole('button', { name: '가나정밀' }).first().click(); await shot(p, 'f1-merge-pc'); await p.getByTestId('data-merge-see').click(); await p.getByTestId('data-plan-go').click()
  await expect(node(p, t.name)).toContainText('→ 고객'); expect((await rowsOf('t-customer')).some((x) => x.vals['c-name'] === '새로운상사')).toBe(true)
  await p.getByTestId('data-add').click(); await p.getByTestId('data-add-connect').click(); await p.getByTestId('data-connect-address').fill('postgresql://nobody@127.0.0.1:9/none'); await p.getByTestId('data-connect-go').click(); await expect(p.getByTestId('data-connect').getByRole('alert')).toBeVisible(); await shot(p, 'f2-connect-pc'); await done(p)
})
test('F-PSR-07 관리자가 아닌 사람', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, '/data', { theme: 'dark' })
  await expect(node(p, 'customers')).toBeVisible(); await expect(p.getByTestId('data-add')).toHaveCount(0); await shot(p, 'g0-member-pc-dark')
  await say(p, '고객에 지역도 적게 해 줘'); await expect(p.getByTestId('data-plan-go')).toHaveText('관리하는 사람에게 제안하기'); await p.getByTestId('data-plan-go').click(); await expect(p.getByText('제안을 보냈어요').first()).toBeVisible(); await done(p)
  const a = await open(browser, SEO, WIDE, '/data?tab=changes'); await expect(a.getByTestId('data-change').first()).toContainText('제안'); await a.getByTestId('data-change-see').first().click(); await shot(a, 'g1-asked-pc'); await a.getByTestId('data-change-no').click(); await expect(a.getByTestId('data-change').first()).toContainText('받지 않음'); await done(a)
})
test('F-PSR-08 휴대폰 · 어둡게 · 영어', async ({ browser }) => {
  const p = await open(browser, SEO, PHONE, '/data'); await expect(node(p, 'customers')).toBeVisible(); await shot(p, 'h0-map-phone')
  await p.getByTestId('data-ask').click(); await say(p, '고객 등급별 인시던트 수'); await expect(p.getByTestId('data-stat-row').first()).toBeVisible(); await shot(p, 'h1-talk-phone'); await p.getByRole('button', { name: '닫기' }).click()
  await node(p, 'customers').click(); await expect(p.getByTestId('data-row').first()).toBeVisible(); await shot(p, 'h2-rows-phone'); await p.getByTestId('data-row').filter({ hasText: '가나정밀' }).first().click(); await expect(p.getByTestId('data-child')).toHaveCount(4); await shot(p, 'h3-row-phone')
  await p.goto('/data?tab=stats'); await expect(p.getByTestId('data-stat-row').first()).toBeVisible(); await shot(p, 'h4-stats-phone'); await p.goto('/data?tab=issues'); await expect(p.getByTestId('data-issue').first()).toBeVisible(); await shot(p, 'h5-issues-phone')
  await p.goto('/data'); await p.getByTestId('data-add').click(); await shot(p, 'h6-menu-phone'); await p.getByTestId('data-add-table').click(); await p.getByTestId('data-table-label').waitFor(); await shot(p, 'h7-make-phone'); await done(p)
  const d = await open(browser, SEO, PHONE, '/data', { theme: 'dark' }); await expect(node(d, 'customers')).toBeVisible(); await shot(d, 'h8-map-phone-dark'); await done(d)
  const e = await open(browser, SEO, WIDE, '/data', { lang: 'en' }); await expect(node(e, 'customers')).toBeVisible(); await e.waitForTimeout(1500)
  // the app's own words are all in English: what is left in Korean is the company's data (data-no-i18n)
  const left = () => e.evaluate(() => { const out = [], w = document.createTreeWalker(document.querySelector('.dataview'), NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (/[가-힣]/.test(n.data) && !n.parentElement.closest('[data-no-i18n], script, style') && n.parentElement.getClientRects().length) out.push(n.data.trim()); return [...new Set(out)] })
  for (const u of ['/data', '/data?tab=stats', '/data?tab=issues', '/data?tab=changes', '/data/t-customer', `/data/t-customer/${CUST['가나정밀'].id}`]) { await e.goto(u); await e.waitForTimeout(1800); if (u === '/data') await shot(e, 'h9-map-pc-en'); expect.soft(await left(), u).toEqual([]) }
  await done(e)
})
test('F-PSR-11 위쪽 메뉴의 「데이터」', async ({ browser }) => {
  const nav = (p) => p.locator('header.top nav.seg'), tabs = (p) => nav(p).locator('button[data-tab]').evaluateAll((b) => b.map((x) => x.textContent.trim())), it = (p) => nav(p).locator('button[data-tab="data"]')
  // wholly inside the pill, and what a finger on its middle hits
  const inPill = (p) => it(p).evaluate((b) => { const n = b.closest('nav').getBoundingClientRect(), r = b.getBoundingClientRect(); return r.left >= n.left - 1 && r.right <= n.right + 1 && b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)) })
  // who I am, on this page as the first one: the initial, never 「?」
  const known = async (p, x) => { await expect(p.locator('[data-test="topbar-avatar"]')).toContainText(x); await expect(p.locator('[data-test="topbar-avatar"]')).not.toContainText('?') }
  const p = await open(browser, SEO, WIDE, '/chat')
  await expect.poll(() => tabs(p)).toEqual(['채팅', '프로젝트', '팀', '지식', '프로세스', '데이터'])
  await it(p).click(); await expect(p).toHaveURL(/\/data$/); await expect(it(p)).toHaveClass(/\bon\b/); await expect(p.getByRole('heading', { level: 1 })).toHaveText('데이터'); await expect(node(p, 'customers')).toBeVisible(); await shot(p, 'j0-tab-pc')
  await p.goto('/boards'); await expect(nav(p).locator('button[data-tab="routine"]')).toHaveClass(/\bon\b/); await p.getByTestId('board-hub-data').click(); await expect(p).toHaveURL(/\/data$/); await expect(it(p)).toHaveClass(/\bon\b/)
  await p.goto('/data/t-customer'); await expect(p.getByTestId('data-row').first()).toBeVisible(); await expect(it(p)).toHaveClass(/\bon\b/); await known(p, '한'); await p.reload(); await known(p, '한'); await shot(p, 'j1-direct-pc'); await done(p)
  // not an administrator: the same tab, what the server lets them see
  const g = await open(browser, GARAM, PHONE, '/chat', { theme: 'dark' })
  await expect.poll(() => tabs(g)).toEqual(['홈', '채팅', '프로젝트', '팀', '지식', '프로세스', '데이터']); await it(g).scrollIntoViewIfNeeded(); await it(g).tap()
  await expect(g).toHaveURL(/\/data$/); await expect(it(g)).toHaveClass(/\bon\b/); await expect.poll(() => inPill(g)).toBe(true); await expect(g.getByTestId('data-add')).toHaveCount(0); await shot(g, 'j2-tab-phone-dark')
  await g.reload(); await expect.poll(() => inPill(g)).toBe(true); await known(g, '윤'); await done(g)
  const e = await open(browser, SEO, PHONE, '/data', { lang: 'en' }); await expect.poll(async () => (await tabs(e)).at(-1)).toBe('Data'); await expect.poll(() => inPill(e)).toBe(true); await expect(e.getByRole('heading', { level: 1 })).toHaveText('Data'); await shot(e, 'j3-tab-phone-en'); await done(e)
  // taken out of the company: no tab that leads to a closed page, and the server still says no
  await S.q('delete from pro_team_members where tenant_id=$1 and user_id::text=$2', [TENANT, GARAM.id]); await S.q('insert into pro_team_removed (tenant_id, user_id) values ($1,$2) on conflict do nothing', [TENANT, GARAM.id])
  try {
    const o = await open(browser, GARAM, WIDE, '/chat'); await expect.poll(() => tabs(o)).toEqual(['채팅', '프로젝트', '팀', '지식', '프로세스']); await o.context().close()
    await expect(S.api(GARAM.token, '/data')).rejects.toThrow(/404/)
  } finally { await S.q('delete from pro_team_removed where tenant_id=$1 and user_id::text=$2', [TENANT, GARAM.id]); await S.join(GARAM) }
})

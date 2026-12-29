// 데이터 화면에서 실제 서버에 묻기 (change openspec/changes/data-grows-from-questions, 묶음 1 — DG-01 · 02 · 03 · 06 · 08 · 18 · 21). 모델만 대역이고 나머지는 모두 실제 서버와 DB 다.
//   F-DGA-01 (PC) 자료를 쌓지 않는 회사: 단계별 건 수와 적힌 금액을 바로 답한다. 테이블은 생기지 않는다. 답을 통계에 저장한다
//   F-DGA-02 (PC) 자료를 쌓기 시작한 뒤: 덜 찬 테이블도 다 세고, 고친 값을 쓰고, 지운 행은 「사람이 뺀 것」으로 적는다. 구간으로 나눈 답에 계산한 법이 보인다
//   F-DGA-03 (휴대폰) 함께한 건만 보는 구성원: 자기 건만 세고 그렇게 말한다. 글을 읽어야 하는 물음은 자기 건의 글만 읽어 센다
//   F-DGA-04 (PC) 저장한 통계를 치우고 되살린다. 새로 연결한 프로세스에 뻔한 통계가 저절로 쌓이지 않는다
//   cd e2e && ~/.claude/tools/lite/reclock.sh run <이름> -- npx playwright test --project=feature tests/feature/data-ask.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { keepData } from '../../lib/companyTables.js'

const TENANT = 'sor-test-dga', NOWHERE = 'http://127.0.0.1:9'
process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
const FX = await import(path.join(REPO, 'server/test/fixtures/sor.mjs'))
test.describe.configure({ mode: 'serial', timeout: 240_000 })
const expect = baseExpect.configure({ timeout: 25_000 })
test.use({ actionTimeout: 25_000, navigationTimeout: 90_000 })
const SHOTS = process.env.DGA_SHOTS || path.join(REPO, 'e2e/reports/data-ask')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }, PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' }

// ---------- 모델의 대역: 받은 정의에서 이름으로 찾아 계획을 낸다(건의 값은 받지 않으므로 볼 수 없다) ----------
const ASKS = {
  '영업 기회가 지금 단계별로 몇 건이야?': (at) => ({ plan: { table: 'steps', measures: [{ op: 'count' }], where: [{ column: 'process', op: 'is', value: at.p }, { column: 'state', op: 'is', value: 'now' }], group: [{ column: 'step' }] } }),
  '예상 금액을 모두 더하면 얼마야?': (at) => ({ plan: { table: 'cases', measures: [{ op: 'sum', column: at.f('예상 금액') }], where: [{ column: 'process', op: 'is', value: at.p }] } }),
  '예상 금액이 천만 원 아래인 것과 그 위인 것이 몇 건씩이야?': (at) => ({ plan: { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'process', op: 'is', value: at.p }, { column: at.f('예상 금액'), op: 'filled' }], group: [{ calc: { op: 'band', of: { column: at.f('예상 금액') }, edges: [10000000] } }] } }),
  '예상 금액이 천만 원을 넘는 것을 보여 줘': (at) => ({ plan: { table: 'cases', list: [{ column: 'name' }, { column: at.f('예상 금액') }], where: [{ column: at.f('예상 금액'), op: 'gt', value: 10000000 }] } }),
  '급한 부탁이 적힌 건이 몇 건이야?': (at) => ({ read: { name: '급한 부탁', kind: 'checkbox', rule: '급하다는 말이 있으면 예', from: [at.f('건명')] }, plan: { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'read', op: 'is', value: true }] } }),
}
const reply = (x) => {
  if (x.cases) return { cases: x.cases.map((c) => ({ n: c.n, value: false, at: c.texts[0]?.at })) }
  if (x.process) return { asks: [{ ko: '예상 금액을 모두 더하면 얼마야?', en: 'What is the total expected amount?' }, { ko: '영업 기회가 지금 단계별로 몇 건이야?', en: 'How many sales opportunities are in each step now?' }] }
  if (!x.processes) return { kind: 'say', say: '무엇을 할지 조금 더 적어 주세요.' }
  const p = x.processes.find((y) => y.name.startsWith('영업 기회')), all = p.steps.flatMap((s) => s.fields)
  return ASKS[x.text]?.({ p: p.id, f: (n) => all.find((y) => y.name === n).id }) || { none: true }
}
let S, W, SEO, GARAM, model, LEAD = []
test.beforeAll(async () => {
  test.setTimeout(400_000); fs.mkdirSync(SHOTS, { recursive: true })
  model = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    let out = null; try { for (const m of JSON.parse(b).messages) if (m.role === 'user') out = reply(JSON.parse(m.content)) } catch { /* not ours */ }
    setTimeout(() => { res.writeHead(out ? 200 : 400, { 'Content-Type': 'application/json' }); res.end(out ? JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] }) : '{}') }, 400) }) })
  await new Promise((r) => model.listen(0, '127.0.0.1', r))
  S = await startStack({ tenant: TENANT, apiFrom: 9581, webFrom: 5981, env: { PRO_SOR_TICK_MS: '500', PRO_LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE } })
  W = await FX.world({ admin: '백도현' })
  SEO = await S.person('dga-seo@example.test', '한서윤'); GARAM = await S.person('dga-garam@example.test', '윤가람')
  for (const p of [SEO, GARAM]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, [SEO.id, GARAM.id]])
  W.sales = await W.define('sales', { owner: SEO.id })
  const add = async (subject, amount, by = SEO) => { const i = await W.start(W.sales, { people: [by], name: subject }); await q0(i, amount === undefined ? ['lead'] : ['quote']); if (amount !== undefined) { await W.step(i, W.sales, 'lead', { subject }, { by, startedAgo: 40, endedAgo: 30 }); if (amount !== null) { await W.step(i, W.sales, 'quote', { amount, currency: 'KRW' }, { by }); await W.close(i) } } return i }
  const q0 = (i, acts) => S.q('update bpm_proc_inst set current_activity_ids=$2 where proc_inst_id=$1', [i, acts])
  LEAD = [await add('검사 장비 교체(가상)', '18,500,000'), await add('예비 부품 공급(가상)', 3200000), await add('창고 선반 증설(가상)', 7300000, GARAM), await add('도장 라인 점검(가상)', null), await add('포장 설비 문의(가상)', null), await add('새 공장 배선(가상)')]
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await W?.clean(); await S.q('delete from auth.users where id::text = any($1)', [[SEO, GARAM].filter(Boolean).map((p) => p.id)]).catch(() => {})
  await S.stop(); model.close()
})
async function open(browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme })
  await ctx.addInitScript(([s, th, lg]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e))); await p.goto(url); return p
}
const shot = async (p, n) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const done = async (p) => { expect(p.errors).toEqual([]); expect(await p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)).toBe(true); await p.context().close() }
const top = (p) => p.getByTestId('data-questions'), ask = async (p, t) => { await p.getByTestId('data-question').fill(t); await p.getByTestId('data-question-go').click(); await expect(p.getByTestId('data-said')).toHaveText(t); await expect(top(p).getByTestId('data-answer-phase')).toHaveCount(0) }

test('F-DGA-01 자료를 쌓지 않아도 묻는다', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, '/data')
  await expect(p.getByTestId('data-hint').first()).toHaveText('예상 금액을 모두 더하면 얼마야?')
  await ask(p, '영업 기회가 지금 단계별로 몇 건이야?')
  await expect(top(p).getByTestId('data-stat-row')).toHaveCount(2); await expect(top(p)).toContainText('지금 확인한 건의 정보로 셌어요'); await expect(top(p).getByTestId('data-stat-row').first()).toContainText('견적'); await shot(p, 'ask-steps-pc')
  await p.getByTestId('data-hint').first().click(); await expect(top(p).getByTestId('data-stat-number')).toHaveText('29,000,000'); await expect(top(p).getByTestId('data-stat-from')).toHaveText('단계에 적힌 값으로 셌어요.'); await expect(top(p)).toContainText('3건은 아직 값을 적는 단계에 이르지 않아 값이 없어요')
  await top(p).getByTestId('data-stat-name').fill('예상 금액 합계(가상)'); await top(p).getByTestId('data-stat-keep').click(); await expect(top(p).getByTestId('data-stat-kept')).toBeVisible()
  await ask(p, '예상 금액이 천만 원을 넘는 것을 보여 줘'); await expect(top(p).getByTestId('data-stat-item')).toHaveCount(1); await expect(top(p).getByTestId('data-stat-item')).toContainText('검사 장비 교체'); await shot(p, 'ask-list-pc')
  expect((await S.q('select count(*)::int as n from pro_sor_connections where tenant_id=$1', [TENANT]))[0].n).toBe(0)
  await top(p).getByTestId('data-stat-item').getByRole('link').click(); await expect(p).toHaveURL(new RegExp(`/routines/${encodeURIComponent(LEAD[0]).replace(/\./g, '\\.')}`))
  // (the case opened from a list, with no reload: what its done step says is in its card, not over the head of the page)
  const said = p.locator('.dv:visible').first(); await expect(said).toBeVisible(); expect(await said.evaluate((e) => getComputedStyle(e).position)).toBe('static'); await shot(p, 'ask-case-pc'); await done(p)
})
test('F-DGA-02 덜 찬 테이블 · 고친 값 · 뺀 행', async ({ browser }) => {
  const { installPack } = await import(path.join(REPO, 'server/lib/sor/index.js')); await installPack(W.sales, { ...FX.PACKS.sales, ops: FX.PACKS.sales.ops.map((o) => ({ ...o, columns: o.columns.filter((c) => c.id !== 'l-customer') })), links: FX.PACKS.sales.links.filter((l) => l.column !== 'l-customer'), queries: [] })
  const p = await open(browser, SEO, WIDE, '/data')
  await keepData(S, SEO.token, '영업 기회 처리'); await p.reload()
  const rows = async () => (await S.api(SEO.token, '/data/tables/t-lead/rows')).rows; await expect.poll(async () => (await rows()).filter((r) => r.vals['l-amount']).length).toBe(3)
  const by = async (n) => (await rows()).find((r) => r.vals['l-subject'].startsWith(n))
  await S.api(SEO.token, `/data/tables/t-lead/rows/${(await by('예비 부품')).id}`, { method: 'PUT', body: { vals: { 'l-amount': 3000000 }, was: {} } })
  await S.api(SEO.token, `/data/tables/t-lead/rows/${(await by('창고 선반')).id}`, { method: 'DELETE' })
  await ask(p, '예상 금액을 모두 더하면 얼마야?')
  await expect(top(p).getByTestId('data-stat-number')).toContainText('21,500,000'); await expect(top(p).getByTestId('data-stat-first')).toHaveCount(0); await expect(top(p).getByTestId('data-stat-out')).toHaveText('사람이 뺀 것 1건'); await top(p).getByTestId('data-stat-out').click(); await expect(top(p).getByTestId('data-stat-out-case')).toHaveText('창고 선반 증설(가상)'); await shot(p, 'ask-out-pc')
  await ask(p, '예상 금액이 천만 원 아래인 것과 그 위인 것이 몇 건씩이야?'); await expect(top(p).getByTestId('data-stat-row')).toHaveCount(2); await expect(top(p).getByTestId('data-stat-how')).toContainText('1,000만 미만 · 1,000만 이상으로 나눈 구간'); await shot(p, 'ask-band-pc'); await done(p)
})
test('F-DGA-03 볼 수 있는 건만', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE, '/data', { theme: 'dark' })
  await ask(p, '영업 기회가 지금 단계별로 몇 건이야?'); await expect(top(p)).toContainText('아직 셀 자료가 없어요'); await expect(top(p)).toContainText('내가 볼 수 있는 건만 셌어요'); await expect(top(p)).not.toContainText('도장 라인')
  await ask(p, '급한 부탁이 적힌 건이 몇 건이야?'); await expect(top(p).getByTestId('data-stat-number')).toHaveText('0 건'); await expect(top(p)).toContainText('AI가 읽고 정한 값'); await expect(top(p).getByTestId('data-stat-keep')).toHaveCount(0); await shot(p, 'ask-member-phone-dark')
  await ask(p, '다른 회사의 매출은 얼마야?'); await expect(top(p).getByTestId('data-answer-say')).toContainText('회사에서 처리하는 건과 회사 자료에 있는 내용만 물어봐 주세요'); await done(p)
})
test('F-DGA-04 저장한 통계 치우기', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, '/data?tab=stats')
  const cards = p.getByTestId('data-saved'); await expect(cards).toHaveCount(1); await expect(cards.first()).toContainText('예상 금액 합계(가상)'); await expect(cards.first()).toContainText('21,500,000'); await shot(p, 'stats-pc')
  await cards.first().getByTestId('data-saved-put').click(); await expect(cards).toHaveCount(0); await expect(p.getByTestId('data-saved-gone')).toContainText('30일 뒤에 완전히 지워져요'); await p.reload(); await p.getByTestId('data-away').click(); await p.getByTestId('data-away-back').click(); await expect(cards).toHaveCount(1); await done(p)
})

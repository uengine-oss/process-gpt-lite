// 고르는 칸을 진짜 회사 자료와 함께 (change process-system-of-record 계약 I6 · process-board-case-flow D16) — 두 change 의 코드가 모두 있어야 돈다(없으면 건너뜀).
//   F-PSR-09 (PC) 접수 양식에서 고객을 찾아서 고른다 · 없으면 그 자리에서 고객사 등록을 시작하고, 등록이 끝나면 저절로 골라진다 · 고객별 인시던트 수에 바로 세어진다
//   F-PSR-10 (휴대폰) 업무 화면의 고르는 칸 · 다른 사람이 지운 고객은 낼 때 거절된다
// 엔진은 e2e/lib/fakeCompletion.js. 회사와 사람은 지어낸 것. 이 시험만의 DB 에서 돌린다.
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

const HERE = fs.existsSync(path.join(REPO, 'src/components/board/RefField.vue')) && fs.existsSync(path.join(REPO, 'server/lib/sor/index.js')) && fs.existsSync(path.join(REPO, 'e2e/lib/fakeCompletion.js'))
const TENANT = 'sor-test-ui' // (one server config per worker: the same company as company-data.spec.js)
process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
test.describe.configure({ mode: 'serial', timeout: 180_000 })
test.skip(!HERE, '고르는 칸(process-board-case-flow D16)이 아직 없는 코드')
const expect = baseExpect.configure({ timeout: 25_000 })
test.use({ actionTimeout: 25_000, navigationTimeout: 90_000 })
const SHOTS = process.env.SOR_SHOTS || path.join(REPO, 'openspec/changes/process-system-of-record/e2e')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
let S, W, FC, SEO, GARAM, INST
test.beforeAll(async () => {
  test.setTimeout(400_000); fs.mkdirSync(SHOTS, { recursive: true })
  const FX = await import(path.join(REPO, 'server/test/fixtures/sor.mjs'))
  const { startFakeCompletion } = await import('../../lib/fakeCompletion.js')
  const { q } = await import(path.join(REPO, 'server/lib/supa.js'))
  FC = await startFakeCompletion({ q })
  S = await startStack({ tenant: TENANT, apiFrom: 9521, webFrom: 5921, env: { PRO_SOR_TICK_MS: '500', PRO_COMPLETION_URL: FC.url, PRO_STEP_UI: 'off', PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: NOWHERE, PRO_DEEPAGENTS_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '' } })
  W = await FX.world({ admin: '백도현' })
  SEO = await S.person('sor-refs-seo@example.test', '한서윤'); GARAM = await S.person('sor-refs-garam@example.test', '윤가람')
  for (const p of [SEO, GARAM]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, [SEO.id, GARAM.id]])
  const { installPack } = await import(path.join(REPO, 'server/lib/sor/index.js'))
  for (const f of ['customer', 'incident']) { W[f] = await W.define(f, { owner: SEO.id, forms: { ...FX.FORMS, fix: [{ key: 'customer', text: '고객', type: 'text' }, ...FX.FORMS.fix] } }); 
    const pack = JSON.parse(JSON.stringify(FX.PACKS[f])); if (f === 'incident') pack.links.push({ step: 'fix', source: 'customer', table: 't-incident', column: 'i-customer' }); await installPack(W[f], pack) }
  // 해결하는 단계의 양식에도 고객이 있다 · 대역 엔진이 읽는 시작과 끝
  const [d] = await S.q('select definition from proc_def where id=$1 and tenant_id=$2', [W.incident, TENANT])
  d.definition.events = [{ id: 'start', name: '시작', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }]
  d.definition.sequences.push({ id: 'e', source: 'fix', target: 'end' })
  await S.q('update proc_def set definition=$1 where id=$2 and tenant_id=$3', [d.definition, W.incident, TENANT])
  const [c] = await S.q('select definition from proc_def where id=$1 and tenant_id=$2', [W.customer, TENANT])
  c.definition.events = d.definition.events; c.definition.sequences = [{ id: 'e', source: 'register', target: 'end' }]
  await S.q('update proc_def set definition=$1 where id=$2 and tenant_id=$3', [c.definition, W.customer, TENANT])
  for (const name of ['가나정밀', '다라전자']) await W.run(W.customer, 'register', { name, grade: 'normal', contact: '02-000-1000' }, { by: GARAM })
  for (const f of ['customer', 'incident']) {
    const { ops, links, tables, owns, ignored, queries } = await S.api(SEO.token, '/data/processes/propose', { method: 'POST', body: { kind: 'def', key: W[f] } })
    await S.api(SEO.token, '/data/processes', { method: 'POST', body: { kind: 'def', key: W[f], ops, links, tables, owns, ignored, queries, backfill: true } })
  }
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  const ids = [SEO, GARAM].filter(Boolean).map((p) => p.id)
  await W?.clean(); await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
  await S.stop(); await FC?.close();
})
async function open(browser, who, opts, url) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: 'light' })
  await ctx.addInitScript((s) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', 'light'); localStorage.setItem('pgl-lang', 'ko'); localStorage.setItem('pgl-install', JSON.stringify({ hidden: true })) }, JSON.stringify(who.session))
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url); return p
}
const shot = async (p, n) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const done = async (p) => { expect(p.errors).toEqual([]); await p.context().close() }
const rowsOf = async (t) => (await S.api(SEO.token, `/data/tables/${t}/rows`)).rows

test('F-PSR-09 고객을 고르고, 없으면 그 자리에서 등록하고 돌아온다', async ({ browser }) => {
  await expect.poll(async () => (await rowsOf('t-customer')).length).toBe(2)
  const p = await open(browser, GARAM, WIDE, `/boards/${W.incident}`)
  await p.getByTestId('board-request-open').click()
  const form = p.getByTestId('board-request-form').first(), cust = form.locator('[data-field="customer"]')
  await form.locator('[data-field="title"] input').fill('설비 3호기 멈춤')
  await cust.getByRole('button', { name: '고객 고르기' }).click(); await expect(p.getByTestId('ref-pick-option')).toHaveCount(2); await shot(p, 'i0-pick-pc')
  await p.getByTestId('ref-pick-input').fill('다라'); await expect(p.getByTestId('ref-pick-option')).toHaveCount(1); await p.keyboard.press('Enter'); await expect(cust).toContainText('다라전자')
  // 처음 오는 고객
  await cust.getByRole('button', { name: '고객 고르기' }).click(); await p.getByTestId('ref-register').click()
  const reg = p.getByTestId('board-request-form').nth(1)
  await reg.locator('[data-field="name"] input').fill('마바물산'); await reg.getByRole('button', { name: '일반' }).click(); await shot(p, 'i1-register-pc')
  await reg.getByRole('button', { name: '시작하기' }).click()
  await expect(cust.getByTestId('ref-made')).toContainText('마바물산'); await expect(cust.locator('.rp')).toContainText('마바물산')
  expect(await form.locator('[data-field="title"] input').inputValue()).toBe('설비 3호기 멈춤'); await shot(p, 'i2-back-pc')
  await form.getByRole('button', { name: '시작하기' }).click(); await expect(p).toHaveURL(/\/routines\//)
  INST = decodeURIComponent(p.url().match(/routines\/([^/?]+)/)[1])
  await expect.poll(async () => (await rowsOf('t-incident')).length).toBe(1)
  const made = (await rowsOf('t-customer')).find((r) => r.vals['c-name'] === '마바물산')
  const [t] = await S.q("select output from todolist where proc_inst_id=$1 and activity_id='report'", [INST])
  expect(Object.values(t.output)[0].customer).toEqual({ id: made.id, name: '마바물산' })
  await shot(p, 'i3-work-pc')
  await p.goto('/data?tab=stats'); await expect(p.locator('[data-testid="data-saved"][data-name="고객별 인시던트 수"]')).toContainText('마바물산')
  await done(p)
})
test('F-PSR-10 업무 화면에서 고르기 · 지워진 고객', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE, `/routines/${encodeURIComponent(INST)}/work`)
  const cust = p.getByTestId('work-panel').locator('.field[data-field="customer"]')
  await cust.getByRole('button', { name: '고객 고르기' }).click(); await expect(p.getByTestId('ref-pick-option')).toHaveCount(3); await shot(p, 'i4-work-pick-phone')
  await p.getByTestId('ref-pick-option').filter({ hasText: '가나정밀' }).click(); await expect(cust).toContainText('가나정밀')
  const [g] = (await rowsOf('t-customer')).filter((r) => r.vals['c-name'] === '가나정밀')
  await S.api(SEO.token, `/data/tables/t-customer/rows/${g.id}`, { method: 'DELETE' })
  const go = p.getByTestId('work-panel').locator('.a2ui button, [data-testid="step-screen"] button').filter({ hasText: '승인' }).first()
  await go.click(); await expect(p.getByTestId('work-error')).toBeInViewport(); await shot(p, 'i5-gone-phone')
  await cust.getByRole('button', { name: '고객 고르기' }).click(); await p.getByTestId('ref-pick-option').filter({ hasText: '다라전자' }).click()
  await go.click()
  await expect.poll(async () => (await rowsOf('t-incident'))[0].vals['i-customer']).toBe((await rowsOf('t-customer')).find((r) => r.vals['c-name'] === '다라전자').id)
  await shot(p, 'i6-done-phone'); expect(await p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)).toBe(true); await done(p)
})

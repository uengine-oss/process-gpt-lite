// 배운 방식 화면 (change learn-from-raised-model, 스펙 learned-ways): 묻기 · 초안 고치기 · 저장 · 다음 일에 쓰기 · 두 번 못 함 · 설정 › 스킬 · 관리자.
// 자기 스택(lib/raiseStack.js)의 대역 에이전트와 모델을 쓴다 — 실제 모델은 부르지 않는다. 사람 · 거래처 이름은 지어낸 것이다.
//   F-LW-01 390px 올린 답 아래에서 배워 두기 → 남은 고객 내용을 고쳐야 저장 → 다음 일은 평소 모델이 그 방식으로
//   F-LW-02 390px 밤 화면 · 확인하지 못한 답은 맞는지 먼저 묻기 · 초안 실패는 다시 만들기 · 배우지 않기
//   F-LW-03 1280px 이어서 두 번 못 하면 세 갈래 → 다시 배우기로 2판 → 설정 › 스킬에서 앞뒤 비용 · 판 · 쉬게 · 거두기
//   F-LW-04 관리자 스위치(기본 꺼짐)와 합계, 끄면 묻지도 쓰지도 않음
//   F-LW-05 영어 화면 · 키보드만으로 저장
//   F-LW-06 390px 앞선 사례가 안 되면 바꾸지 않고 까닭을 보임 · 이미 되는 일은 사례로만 · 사례 보기와 지우기
//   F-LW-07 1280px 자주 함께 쓰는 두 방식 → 상위 방식(방식 선택 안내) 제안 → 저장
//   cd e2e && npx playwright test --project=feature tests/feature/learned-ways.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'
import { startRaise } from '../../lib/raiseStack.js'

test.describe.configure({ mode: 'default' })
const SHOTS = path.join(REPO, 'openspec/specs/learned-ways/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const GOOD = { name: '여러 시트 모으기', when: '여러 사람이 준 시트를 테이블 하나로 모을 때', steps: ['시트마다 열 이름을 먼저 맞춘다', '행을 이어 붙이고 겹친 행을 뺀다', '합계를 다시 낸다'], tools: ['read_file'], check: ['행 수의 합이 맞는지 본다'], stuck: ['열 이름이 다르면 멈춘다 → 뜻이 같은 열끼리 먼저 잇는다'] }
const WAY = '여러-시트-모으기'
let W
const learnOn = (learn = true) => W.save({ raise: { enabled: true, dayLimit: 50, learn } })
test.beforeAll(async () => { test.setTimeout(240_000); fs.mkdirSync(SHOTS, { recursive: true }); W = await startRaise({ tenant: 'learn-ui', slug: 'learn-ui', llmPort: 8966, agentPort: 8967, apiFrom: 8968, webFrom: 5368 }) })
test.afterAll(async () => { if (W) { fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports/bff-learn-ui.log'), W.S.logs.join('')); await W.S.q(`delete from pro_billing_usage where tenant_id='learn-ui'`); await W.stop() } })
test.beforeEach(async () => {
  Object.assign(W, { check: 'done', draft: GOOD, left: [], situation: null, decide: null, mark: null, pick: null, tie: null }); W.learnCalls.length = 0
  await W.clear()
  await W.S.q(`delete from pro_folders where tenant_id='learn-ui' and kind='skill'`); await W.S.q(`delete from pro_skill_visibility where tenant_id='learn-ui'`)
  await learnOn()
})

async function open(browser, opts, { who = W.A, theme = 'light', lang = 'ko', at = '/chat' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: W.S.web })
  await ctx.addInitScript(([s, t, l]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', t); localStorage.setItem('pgl-lang', l) }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(at)
  if (at === '/chat' && opts.viewport.width <= 760) await p.locator('.seg button').nth(1).click()
  if (at === '/chat') await box(p).waitFor()
  return p
}
const box = (p) => p.locator('.col > .foot [data-test="chat-composer"] textarea').first()
async function say(p, text) { const n = W.runs.length; await box(p).fill(text); await box(p).press('Enter'); await expect.poll(() => W.runs.length, { timeout: 20_000 }).toBe(n + 1); return W.runs[n] }
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name, at) => { if (at) await at.evaluate((e) => e.scrollIntoView({ block: 'center' })); await calm(p); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const fits = async (p, within = '.learn, [data-testid="learned-ways"]') => {
  await calm(p)
  const bad = await p.evaluate((w) => [...document.querySelectorAll(w)].flatMap((x) => [...x.querySelectorAll('button, input, textarea')]).map((b) => ({ t: b.textContent.trim(), r: b.getBoundingClientRect() }))
    .filter((x) => x.r.width < 43.5 || x.r.height < 43.5 || x.r.left < 0 || x.r.right > innerWidth + 0.5).map((x) => `${x.t} ${x.r.width}x${x.r.height}`), within)
  expect(bad).toEqual([])
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
}
const work = (text) => async (h) => { h.todo(0); await h.tool('read_file', { path: '자료.xlsx' }, { ms: 200 }); h.todo(3); await h.answer(text) }
const byWay = (text = '배운 순서로 모았어요.') => async (h) => { h.todo(0); await h.way(WAY); await h.tool('read_file', { path: '자료.xlsx' }, { ms: 200 }); h.todo(3); await h.answer(text) }
async function raise(p) {
  await p.getByTestId('raise-go').last().click()
  const yes = p.getByTestId('raise-external-yes')
  await Promise.race([yes.waitFor({ timeout: 6000 }), p.getByTestId('turn-card').waitFor({ timeout: 6000 })]).catch(() => {})
  if (await yes.isVisible()) await yes.click()
}
// 평소 모델이 막히고 높은 모델이 해낸 답까지
async function raised(p, text = '새벽별물산이 준 시트 세 개를 표 하나로 모아 줘') {
  W.script = work('시트 두 개만 모았어요.'); await say(p, text)
  await expect(p.getByTestId('raise-go')).toBeVisible({ timeout: 20_000 })
  W.script = work('시트 세 개를 표 하나로 모았어요.'); await raise(p)
}

test('F-LW-01 390px · 배워 두기 → 남은 고객 내용 고치기 → 다음 일은 평소 모델이 그 방식으로', async ({ browser }) => {
  test.setTimeout(150_000)
  W.draft = { ...GOOD, steps: ['새벽별물산 시트의 열 이름을 먼저 맞춘다', ...GOOD.steps.slice(1)] }
  W.left = [{ text: '새벽별물산', why: 'customer' }]
  const p = await open(browser, PHONE), card = p.getByTestId('learn-card')
  await raised(p)
  await expect(card).toHaveAttribute('data-state', 'offer', { timeout: 20_000 })
  await fits(p); await shot(p, 'lw-01-phone-offer', card)
  await p.getByTestId('learn-make').click()
  await expect(p.getByTestId('learn-making')).toBeVisible()
  await expect(p.getByTestId('learn-marks')).toContainText('1곳', { timeout: 20_000 })
  await expect(p.getByTestId('learn-marks')).toContainText('고객 이름')
  await expect(p.getByTestId('learn-save')).toBeDisabled()
  await expect(p.getByTestId('learn-what')).toContainText('새로 만들어요')
  await fits(p); await shot(p, 'lw-01-phone-marks', card)
  await p.locator('[data-caught]').click()
  expect(await p.getByTestId('learn-body').evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd))).toBe('새벽별물산')
  const body = p.getByTestId('learn-body')
  await body.fill((await body.inputValue()).replace('새벽별물산 시트', '시트'))
  await expect(p.getByTestId('learn-marks')).toContainText('표시된 곳을 모두 고쳤어요')
  await p.getByTestId('learn-save').click()
  await expect(p.getByTestId('learn-saved')).toContainText(WAY, { timeout: 20_000 })
  await fits(p); await shot(p, 'lw-01-phone-saved', card)
  // 다음 일: 평소 모델이 배운 순서를 읽고 한다
  W.script = byWay()
  const h = await say(p, '이번 달 시트 네 개도 하나로 모아 줘')
  expect(h.model).toBe('local-small')
  await expect(p.getByTestId('way-used')).toContainText(WAY, { timeout: 20_000 })
  await shot(p, 'lw-01-phone-used', p.getByTestId('way-used'))
  await p.getByTestId('way-used').click()
  await expect(p.getByTestId('way-body')).toBeVisible({ timeout: 10_000 })
  await expect(p.getByTestId('way-text')).toContainText('시트의 열 이름')
  await expect(p.getByTestId('way-text')).not.toContainText('새벽별물산')
  await expect(p.getByTestId('way-effect')).toContainText('5번이 되면')
  await fits(p, '[data-testid="learned-ways"]'); await shot(p, 'lw-01-phone-settings')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LW-02 390px 밤 화면 · 맞는지 먼저 묻기, 초안 실패, 배우지 않기', async ({ browser }) => {
  test.setTimeout(150_000)
  const p = await open(browser, PHONE, { theme: 'dark' }), card = p.getByTestId('learn-card')
  W.check = 'none'
  await raised(p)
  await expect(card).toHaveAttribute('data-state', 'ask', { timeout: 30_000 })
  await fits(p); await shot(p, 'lw-02-dark-ask', card)
  await p.getByTestId('learn-good').click()
  await expect(card).toHaveAttribute('data-state', 'offer')
  W.draft = null
  await p.getByTestId('learn-make').click()
  await expect(card).toHaveAttribute('data-draft', 'failed', { timeout: 30_000 })
  await expect(card).toContainText('저장된 것은 없어요')
  W.draft = GOOD
  await p.getByTestId('learn-make').click()
  await expect(p.getByTestId('learn-name')).toHaveValue(/시트/, { timeout: 20_000 })
  await fits(p); await shot(p, 'lw-02-dark-draft', card)
  await p.reload() // 초안은 그대로 있다
  await p.locator('.seg button').nth(1).click()
  await expect(p.getByTestId('learn-body')).toHaveValue(/겹친 행/, { timeout: 20_000 })
  // 저장하다 서버가 멈췄다: 고친 초안이 다시 열리고 저장할 수 있다(LW-28)
  await W.S.q(`update pro_learned_drafts set state='saving', body = body || E'\\n내가 고친 줄', updated_at = now() - interval '5 minutes' where tenant_id='learn-ui'`)
  await p.reload()
  await p.locator('.seg button').nth(1).click()
  await expect(p.getByTestId('learn-body')).toHaveValue(/내가 고친 줄/, { timeout: 20_000 })
  await expect(p.getByTestId('learn-save')).toBeEnabled()
  await p.getByTestId('learn-drop').click()
  await expect(card).toHaveCount(0)
  expect((await W.S.q(`select 1 from pro_learned_drafts where tenant_id='learn-ui'`)).length).toBe(0)
  expect((await W.S.api(W.A.token, '/learned/ways')).ways).toEqual([])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LW-03 1280px · 이어서 두 번 못 하면 세 갈래, 다시 배우면 2판, 설정에서 효과와 판', async ({ browser }) => {
  test.setTimeout(240_000)
  const p = await open(browser, DESK), card = p.getByTestId('learn-card')
  await raised(p)
  await p.getByTestId('learn-make').click({ timeout: 20_000 })
  await p.getByTestId('learn-save').click({ timeout: 20_000 })
  await expect(p.getByTestId('learn-saved')).toBeVisible({ timeout: 20_000 })
  W.check = 'missed'; W.script = byWay('다 모으지 못했어요.')
  for (const t of ['둘째 묶음도 모아 줘', '셋째 묶음도 모아 줘']) { await say(p, t); await expect(p.getByTestId('turn-card')).toHaveCount(0, { timeout: 30_000 }) }
  const notice = p.getByTestId('way-notice')
  await expect(notice).toHaveAttribute('data-kind', 'twice', { timeout: 20_000 })
  await shot(p, 'lw-03-desk-twice', notice)
  W.check = 'done'; W.script = work('높은 모델이 모았어요.')
  W.draft = { ...GOOD, steps: ['표 머리글이 두 줄이면 한 줄로 합친다', ...GOOD.steps] }
  await p.getByTestId('way-again').click()
  const yes = p.getByTestId('raise-external-yes')
  await Promise.race([yes.waitFor({ timeout: 6000 }), p.getByTestId('turn-card').waitFor({ timeout: 6000 })]).catch(() => {})
  if (await yes.isVisible()) await yes.click()
  await expect(card.last()).toContainText('고쳐 둘까요', { timeout: 30_000 })
  W.situation = '여러 시트 모으기 일인데 머리글이 두 줄이다'
  await p.getByTestId('learn-make').last().click()
  await expect(p.getByTestId('learn-what').last()).toContainText(`「${WAY}」 방식에 더할 내용`, { timeout: 20_000 })
  await expect(p.getByTestId('learn-tested').last()).toContainText('이전 사례 1건')
  await shot(p, 'lw-03-desk-tested', card.last())
  await p.getByTestId('learn-save').last().click({ timeout: 20_000 })
  await expect(p.getByTestId('learn-saved')).toHaveCount(2, { timeout: 20_000 })
  await expect(notice).toHaveAttribute('data-done', 'again')
  // 여섯 번 쓰인 뒤(지어낸 기록)의 화면
  const v = await W.S.q(`select versions from pro_learned_ways where tenant_id='learn-ui'`)
  expect(v[0].versions.length).toBe(2)
  await W.S.q(`delete from pro_billing_usage where tenant_id='learn-ui'`)
  for (let i = 0; i < 6; i++) {
    await W.S.q(`insert into pro_model_retry (tenant_id,user_id,run_id,job,state,skill,version) values ('learn-ui',$1,$2,'way',$3,$4,2)`, [W.A.id, `seed-${i}`, i ? 'did' : 'missed', WAY])
    await W.S.q(`insert into pro_billing_usage (request_id,tenant_id,user_id,pool,model,cost_usd,credits,at,run_id) values ($1,'learn-ui',$2,'seat','local-small',0.004,0,now(),$1)`, [`seed-${i}`, W.A.id])
  }
  await W.S.q(`update pro_learned_ways set versions = jsonb_set(versions, '{1,cost}', '0.09') where tenant_id='learn-ui'`)
  await p.getByTestId('learn-open').last().click()
  const eff = p.getByTestId('way-effect')
  await expect(eff).toContainText('6번 가운데 5번', { timeout: 10_000 })
  await expect(eff).toContainText('$0.09'); await expect(eff).toContainText('$0.0040')
  await expect(p.getByTestId('way-text')).toContainText('머리글이 두 줄')
  await shot(p, 'lw-03-desk-effect')
  await p.getByTestId('way-v1').click()
  await expect(p.getByTestId('way-text')).not.toContainText('머리글이 두 줄')
  await p.getByTestId('way-use').click()
  await expect(p.getByTestId('way-v1')).toContainText('쓰는 중')
  await p.getByTestId('way-body').getByTestId('way-rest').click()
  await expect(p.getByTestId('way-status')).toContainText('쉬는 중')
  await p.getByTestId('way-resume').click()
  await expect(p.getByTestId('way-status')).toHaveCount(0)
  await p.getByTestId('way-remove').click()
  await p.getByTestId('ways-removed').click()
  await p.getByTestId('way-restore').click()
  await expect(p.getByTestId('way')).toHaveAttribute('data-removed', 'false')
  await W.S.q(`delete from pro_billing_usage where tenant_id='learn-ui'`)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LW-04 관리자 스위치는 꺼진 채로 시작하고, 꺼져 있으면 묻지 않는다', async ({ browser }) => {
  test.setTimeout(150_000)
  await learnOn(false)
  const p = await open(browser, PHONE)
  await raised(p)
  await expect(p.getByTestId('raised-by').or(p.locator('[data-test="raised-by"]')).last()).toBeVisible({ timeout: 20_000 })
  await expect(p.getByTestId('turn-card')).toHaveCount(0)
  await expect(p.getByTestId('learn-card')).toHaveCount(0)
  await p.context().close()
  const a = await open(browser, DESK, { who: W.B, at: '/settings/system' })
  const sw = a.locator('[data-test="mr-admin-learn"]')
  await expect(sw).toHaveAttribute('aria-checked', 'false', { timeout: 15_000 })
  await sw.click()
  await a.locator('[data-test="mr-admin-save"]').click()
  await expect(a.locator('[data-test="mr-admin-note"]')).toBeVisible({ timeout: 40_000 })
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await expect(a.locator('[data-test="mr-admin-learn-day"]')).toHaveValue('30')
  expect((await W.S.api(W.A.token, '/learned/ways')).on).toBe(true)
  await sw.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(a, 'lw-04-desk-admin')
  expect(a.errors).toEqual([])
  await a.context().close()
})

test('F-LW-05 영어 화면 · 키보드만으로 배워 두고 저장', async ({ browser }) => {
  test.setTimeout(150_000)
  W.draft = { ...GOOD, name: 'Merge sheets', when: 'When several sheets become one table', steps: ['Match the column names first', 'Join the rows and drop repeats'], check: ['Row counts add up'], stuck: [] }
  const p = await open(browser, DESK, { lang: 'en' }), card = p.getByTestId('learn-card')
  await raised(p, 'Merge the three sheets into one table')
  await expect(card).toContainText('Keep this way of working?', { timeout: 20_000 })
  await p.getByTestId('learn-make').focus(); await p.keyboard.press('Enter')
  await p.getByTestId('learn-name').waitFor({ timeout: 20_000 })
  await p.getByTestId('learn-name').focus(); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab')
  await expect(p.getByTestId('learn-save')).toBeFocused()
  expect(await card.evaluate((e) => /[가-힣]/.test(e.innerText))).toBe(false)
  await shot(p, 'lw-05-english-draft', card)
  await p.keyboard.press('Enter')
  await expect(p.getByTestId('learn-saved')).toContainText('Learned', { timeout: 20_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

// 배운 방식 하나를 저장까지
async function learned(p, name, text) {
  W.draft = { ...GOOD, name }
  await raised(p, text)
  await p.getByTestId('learn-make').last().click({ timeout: 20_000 })
  await p.getByTestId('learn-save').last().click({ timeout: 20_000 })
  await expect(p.getByTestId('learn-saved').last()).toContainText(name.replace(/ /g, '-'), { timeout: 20_000 })
}
const toWay = (_user, ways) => ({ do: 'add', to: [ways.find((x) => x[2] === WAY)[1]], alike: [], why: '같은 종류의 일이에요.' })
test('F-LW-06 390px · 앞선 사례가 안 되면 바꾸지 않는다. 이미 되는 일은 사례로만 남고, 사례는 보고 지울 수 있다', async ({ browser }) => {
  test.setTimeout(200_000)
  const p = await open(browser, PHONE)
  await learned(p, GOOD.name)
  const was = (await W.S.api(W.A.token, `/learned/ways/${encodeURIComponent(WAY)}`)).body
  // 새 사례만 보고 다시 쓴 글: 겹친 행을 빼는 순서가 사라진다
  W.situation = '여러 시트 모으기 일인데 단위가 다르다'; W.decide = toWay
  W.caseOver = { must: ['단위를 맞춘다'] }
  W.draft = { ...GOOD, steps: ['단위를 맞춘다', '표를 붙인다'], check: [], stuck: [] }
  const words = { '열 이름을': '열 이름', '겹친 행을': '겹친 행', '단위를': '단위를 맞춘다' }
  W.mark = (must, plan) => Object.entries(words).every(([k, x]) => !must.includes(k) || plan.includes(x))
  await raised(p, '단위가 다른 시트 둘을 하나로 모아 줘')
  await p.getByTestId('learn-make').last().click({ timeout: 20_000 })
  const note = p.getByTestId('learn-noted').last()
  await expect(note).toHaveAttribute('data-why', 'broken', { timeout: 40_000 })
  await fits(p); await shot(p, 'lw-06-phone-broken', note)
  expect((await W.S.api(W.A.token, `/learned/ways/${encodeURIComponent(WAY)}`)).body).toBe(was)
  // 이미 되는 일
  W.caseOver = null; W.situation = '여러 시트 모으기 일을 다섯 장으로'; W.draft = GOOD
  await raised(p, '시트 다섯 장을 모아 줘')
  await p.getByTestId('learn-make').last().click({ timeout: 20_000 })
  await expect(p.getByTestId('learn-noted').last()).toHaveAttribute('data-why', 'enough', { timeout: 40_000 })
  await shot(p, 'lw-06-phone-enough', p.getByTestId('learn-noted').last())
  expect(W.learnCalls.filter((c) => c.key === 'case').length).toBe(3)
  await p.locator('[data-testid="learn-card"]').last().locator('.link').click()
  await p.getByTestId('way-cases').locator('summary').click({ timeout: 10_000 })
  await expect(p.getByTestId('way-case')).toHaveCount(2)
  await expect(p.getByTestId('way-case').last()).toContainText('확인에만 씀')
  await expect(p.getByTestId('ways-today')).toContainText('오늘 나는 3번(하루 최대 10번), 회사 전체는 3번(하루 최대 30번)')
  await fits(p, '[data-testid="learned-ways"]'); await shot(p, 'lw-06-phone-cases', p.getByTestId('way-cases'))
  await p.getByTestId('way-case-drop').last().click()
  await expect(p.getByTestId('way-case')).toHaveCount(1)
  // 바꾸지 않은 일의 사례도 보고 지울 수 있다
  await p.getByTestId('loose-cases').locator('summary').click()
  await expect(p.getByTestId('loose-case')).toContainText('단위가 다르다')
  await fits(p, '[data-testid="learned-ways"]'); await shot(p, 'lw-06-phone-loose', p.getByTestId('loose-cases'))
  await p.getByTestId('loose-case-drop').click()
  await expect(p.getByTestId('loose-cases')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})
test('F-LW-07 1280px · 자주 함께 쓰는 두 방식에 상위 방식을 제안하고, 저장하면 목록에 선다', async ({ browser }) => {
  test.setTimeout(260_000)
  const p = await open(browser, DESK)
  await learned(p, '여러 시트 모으기'); await learned(p, '표로 그림 그리기', '표로 막대 그림을 그려 줘')
  W.script = async (h) => { await h.way(WAY); await h.way('표로-그림-그리기'); await h.answer('모아서 그렸어요.') }
  for (let i = 0; i < 3; i++) { await say(p, `이번 달 시트를 모아 그림까지 그려 줘 ${i + 1}`); await expect(p.getByTestId('turn-card')).toHaveCount(0, { timeout: 30_000 }) }
  W.tie = () => ({ do: 'link', why: '모은 표로 곧바로 그림을 그리는 일이 잦아요.', name: '표 다루기', when: '흩어진 표를 모으거나 표로 그림을 그릴 때', rules: [`표가 여러 장이면 → '${WAY}'`, "표 하나로 그림만 필요하면 → '표로-그림-그리기'", `둘 다면 → '${WAY}' 다음에 '표로-그림-그리기'`] })
  // 정리가 도는 때(5분마다)를 기다리지 않는다: 같은 서버 코드를 이 회사로 한 번 부른다
  await W.tidy()
  await p.reload(); await box(p).waitFor()
  await expect(p.getByTestId('way-notice').last()).toHaveAttribute('data-kind', 'link', { timeout: 20_000 })
  await shot(p, 'lw-07-desk-notice', p.getByTestId('way-notice').last())
  await p.getByTestId('link-open').last().click()
  const l = p.getByTestId('way-link')
  await expect(l).toContainText('함께 쓴 일이 있어요', { timeout: 15_000 })
  await expect(p.getByTestId('way-link-text')).toContainText('다음에')
  await expect(p.getByTestId('way-link-keep')).toBeInViewport()
  await expect(p.getByTestId('way-text')).toHaveCount(0)
  await shot(p, 'lw-07-desk-link', l)
  await p.getByTestId('way-link-keep').click()
  await expect(l).toHaveCount(0, { timeout: 20_000 })
  await expect(p.locator('[data-way="표-다루기"] [data-testid="way-status"]')).toContainText('방식 선택 안내')
  await shot(p, 'lw-07-desk-kept', p.locator('[data-way="표-다루기"]'))
  W.script = async (h) => { await h.way('표-다루기'); await h.way(WAY); await h.answer('모았어요.') }
  await p.goto('/chat'); await box(p).waitFor()
  const h = await say(p, '시트만 모아 줘')
  expect(h.message.indexOf("'표-다루기'")).toBeLessThan(h.message.indexOf(`'${WAY}'`))
  await expect(p.getByTestId('way-used').last()).toContainText(WAY, { timeout: 20_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

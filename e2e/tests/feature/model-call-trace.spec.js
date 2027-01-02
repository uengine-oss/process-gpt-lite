// 모델 호출 기록 화면 (change model-call-trace, 스펙 model-call-trace). 자기 스택(lib/raiseStack.js)의 대역 모델과 에이전트 — 실제 모델은 부르지 않는다.
//   F-MCT-01 1280px 앞단 계획이 한도에서 끊긴 채팅: 목록에 「답이 끊김」, 나무와 막대, 끊긴 호출이 먼저 보이고 한도와 쓴 양 · 없는 본문의 까닭
//   F-MCT-02 1280px 내 실행의 본문을 켜면 내 말만 든 호출의 본문이 보이고, 끄면 지워진다 · 다른 사람의 실행은 값만, 이름도 없음
//   F-MCT-03 1280px 두 실행 비교 · JSON 내려받기는 화면과 같은 실행
//   F-MCT-04 390px 밤 화면: 목록 → 실행 → 뒤로, 옆으로 넘치지 않고 단추는 손가락 크기
//   F-MCT-05 관리자가 아니면 자리도 답도 없다 · 영어 화면에 한글이 남지 않는다
//   cd e2e && npx playwright test --project=feature tests/feature/model-call-trace.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'
import { startRaise } from '../../lib/raiseStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/model-call-trace/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const isPlan = (b) => String(b.messages?.[0]?.content || '').includes('what you understood and how the work will go')
let W, C, cut = false
const usage = (out, think = 0) => ({ prompt_tokens: 1840, completion_tokens: out, completion_tokens_details: { reasoning_tokens: think } })
test.beforeAll(async () => {
  test.setTimeout(240_000); fs.mkdirSync(SHOTS, { recursive: true })
  W = await startRaise({ tenant: 'trace-ui', slug: 'trace-ui', llmPort: 8966, agentPort: 8967, apiFrom: 8968, webFrom: 5368, env: { PRO_TRANSCRIBE_BASE_URL: 'http://127.0.0.1:9' } })
  C = await W.S.person('pro-rt-trace-ui-c@uengine.org', '김서연'); await W.S.join(C); await W.S.q('update users set is_admin=false where id=$1', [C.id])
  W.script = async (h) => { h.todo(0); await h.tool('read_file', { path: '자료.xlsx' }, { ms: 300 }); h.todo(3); await h.answer('자료 세 개를 표 하나로 정리했어요.') }
  W.llm = (b) => (isPlan(b) ? (cut ? { delay: 900, content: '{"understood":"올린 자료로 정', finish: 'length', usage: usage(b.max_tokens || 700, 330) } : { delay: 500, content: JSON.stringify(W.plan), usage: usage(240, 60) }) : null)
})
test.afterAll(async () => { if (W) { if (C) await W.S.q('delete from pro_threads where user_id=$1', [C.id]); fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports/bff-trace-ui.log'), W.S.logs.join('')); for (const t of ['runs', 'spans', 'bodies', 'prompts', 'trace_settings', 'trace_people', 'trace_days']) await W.S.q(`delete from pro_model_${t} where tenant_id='trace-ui'`); await W.stop() } })

async function open(browser, opts, { who = W.B, theme = 'light', lang = 'ko', at = '/settings/system' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: W.S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, t, l]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', t); localStorage.setItem('pgl-lang', l) }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(at)
  return p
}
const say = async (who, text) => {
  const [main] = await W.S.api(who.token, '/threads'), n = W.runs.length
  const r = await fetch(`${W.S.web}/api/threads/${main.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${who.token}` }, body: JSON.stringify({ text }) })
  await r.text()
  return { n, main }
}
const t = (p, id) => p.locator(`[data-test="${id}"]`)
const get = (who, at) => W.S.api(who.token, `/admin/model-trace${at}`)
const calm = (p) => p.waitForTimeout(350)
const shot = async (p, name) => { await calm(p); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const wide = async (p) => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.mt .detail, .mt .runs')].map((e) => e.scrollWidth - e.clientWidth)))).toBeLessThanOrEqual(0)
async function record(p) { await t(p, 'mt-admin-open').click(); await t(p, 'mt-view').waitFor(); await t(p, 'mt-run').first().waitFor() }

test('F-MCT-01 1280px · 답이 끊긴 호출이 한눈에 보인다', async ({ browser }) => {
  test.setTimeout(120_000)
  cut = true; await say(W.A, '올린 자료 세 개를 표 하나로 정리해 줘'); cut = false
  await say(W.A, '이번에는 표를 고쳐서 문서로 만들어 줘')
  const p = await open(browser, DESK)
  await t(p, 'mt-admin').scrollIntoViewIfNeeded()
  await expect(t(p, 'mt-admin-enabled')).toHaveAttribute('aria-checked', 'true')
  await expect(t(p, 'mt-admin-body')).toHaveAttribute('aria-checked', 'false')
  await shot(p, '01-설정')
  await record(p)
  await t(p, 'mt-status').selectOption('cut')
  await expect(t(p, 'mt-run')).toHaveCount(1)
  await expect(t(p, 'mt-run-cut')).toBeVisible()
  await t(p, 'mt-run').click()
  await expect(t(p, 'mt-cut-note')).toBeVisible()
  // the call that was cut off is the one shown first
  await expect(t(p, 'mt-call')).toContainText('turn/plan')
  await expect(t(p, 'mt-why')).toBeVisible()
  await expect(t(p, 'mt-limit')).toContainText('400')
  await expect(t(p, 'mt-no-body')).toHaveAttribute('data-why', 'excluded')
  await expect(p.locator('[data-test="mt-span"][data-kind="agent"]')).toHaveCount(1)
  await t(p, 'mt-template').locator('summary').click()
  await expect(t(p, 'mt-template').locator('pre')).toContainText('what you understood')
  await t(p, 'mt-template').locator('summary').click()
  await wide(p); await shot(p, '02-끊긴-답')
  // (not a word the person typed, nor who they are)
  expect(await t(p, 'mt-view').innerText()).not.toContain('자료 세 개')
  await t(p, 'mt-feature').selectOption('strategy')
  await expect(t(p, 'mt-empty')).toBeVisible()
  await t(p, 'mt-feature').selectOption('')
  await t(p, 'mt-prompt').selectOption('turn/plan')
  await expect(t(p, 'mt-run').first()).toContainText('turn/plan')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MCT-02 1280px · 본문은 켠 사람의 실행만, 그 사람에게만', async ({ browser }) => {
  test.setTimeout(120_000)
  const p = await open(browser, DESK)
  await t(p, 'mt-admin-body').click()
  await expect(t(p, 'mt-admin-days')).toHaveValue('7')
  // (a number outside the range is not kept, and the range is told)
  await t(p, 'mt-admin-days').fill('0'); await t(p, 'mt-admin-days').press('Tab')
  await expect(t(p, 'mt-admin').getByRole('alert')).toHaveText('보관 기한은 1일부터 14일까지 입력해 주세요.')
  await expect(t(p, 'mt-admin-days')).toHaveValue('7')
  await say(W.B, '고마워요'); await say(W.A, '고맙습니다')
  await record(p)
  await p.locator('[data-test="mt-run"]:has(.me)').first().click()
  const talk = p.locator('[data-test="mt-span"]', { hasText: 'quick-answer/talk' })
  await talk.click()
  await expect(t(p, 'mt-call').locator('pre').filter({ hasText: '고마워요' }).first()).toBeVisible()
  await expect(t(p, 'mt-answer')).toBeVisible()
  await t(p, 'mt-call').scrollIntoViewIfNeeded(); await shot(p, '03-내-본문')
  // (their first message: later ones carry the room's earlier answers, and keep no words for anyone)
  await p.locator('[data-test="mt-run"]:not(:has(.me))', { hasText: '채팅' }).last().click()
  await talk.click()
  await expect(t(p, 'mt-no-body')).toHaveAttribute('data-why', 'private')
  await shot(p, '04-다른-사람의-실행')
  const theirs = await get(W.B, `/runs/${(await get(W.B, '/runs')).runs.find((r) => !r.mine).id}`)
  for (const s of ['고맙습니다', W.A.id, '윤가람']) expect(JSON.stringify(theirs)).not.toContain(s)
  await t(p, 'mt-close').click()
  // (the company's switch off: one's own words can still be taken away)
  await t(p, 'mt-admin-enabled').click()
  await expect(t(p, 'mt-admin-enabled')).toHaveAttribute('aria-checked', 'false')
  await t(p, 'mt-admin-body').click()
  await expect(t(p, 'mt-admin-body')).toHaveCount(0)
  await expect.poll(async () => (await W.S.q("select count(body)::int as n from pro_model_bodies where tenant_id='trace-ui'"))[0].n).toBe(0)
  await t(p, 'mt-admin-enabled').click()
  await expect(t(p, 'mt-admin-body')).toHaveAttribute('aria-checked', 'false')
  await record(p)
  await p.locator('[data-test="mt-run"]:has(.me)').first().click()
  await talk.click()
  await expect(t(p, 'mt-no-body')).toHaveAttribute('data-why', 'erased')
  await p.context().close()
})

test('F-MCT-03 1280px · 두 실행 비교와 JSON', async ({ browser }) => {
  test.setTimeout(120_000)
  const p = await open(browser, DESK)
  await record(p)
  await t(p, 'mt-status').selectOption('cut'); await expect(t(p, 'mt-run')).toHaveCount(1); await t(p, 'mt-run').click()
  const [file] = await Promise.all([p.waitForEvent('download'), t(p, 'mt-download').click()])
  const doc = JSON.parse(fs.readFileSync(await file.path(), 'utf8'))
  expect([doc.format, doc.run.status]).toEqual(['model-trace/1', 'cut'])
  await t(p, 'mt-pair-start').click()
  await expect(t(p, 'mt-pairing')).toBeVisible()
  await t(p, 'mt-status').selectOption(''); await expect.poll(() => t(p, 'mt-run').count()).toBeGreaterThan(2)
  await t(p, 'mt-run').filter({ hasText: 'turn/plan' }).first().click()
  await expect(t(p, 'mt-compare')).toBeVisible()
  await expect(p.locator('[data-test="mt-pair"][data-diff~="status"]').first()).toBeVisible()
  await wide(p); await shot(p, '05-비교')
  await t(p, 'mt-compare-end').click()
  await expect(t(p, 'mt-run-detail')).toBeVisible()
  await p.context().close()
})

test('F-MCT-04 390px 밤 화면', async ({ browser }) => {
  test.setTimeout(120_000)
  const p = await open(browser, PHONE, { theme: 'dark' })
  await t(p, 'mt-admin').scrollIntoViewIfNeeded(); await shot(p, '06-휴대폰-설정')
  await record(p); await wide(p); await shot(p, '07-휴대폰-목록')
  await t(p, 'mt-run').filter({ has: t(p, 'mt-run-cut') }).click()
  await expect(t(p, 'mt-tree')).toBeVisible(); await wide(p); await shot(p, '08-휴대폰-실행')
  const small = await p.evaluate(() => [...document.querySelectorAll('.mt button:not(.link), .mt select')].map((b) => [b.textContent.trim().slice(0, 20), b.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 43.5 || r.width < 43.5)).map(([x, r]) => `${x} ${r.width}x${r.height}`))
  expect(small).toEqual([])
  await t(p, 'mt-pair-start').click(); await t(p, 'mt-run').first().click()
  await expect(t(p, 'mt-compare')).toBeVisible(); await wide(p); await shot(p, '09-휴대폰-비교')
  await t(p, 'mt-back').click(); await t(p, 'mt-back').click()
  await expect(t(p, 'mt-run').first()).toBeVisible()
  await p.context().close()
})

test('F-MCT-05 관리자만 · 영어 화면', async ({ browser }) => {
  test.setTimeout(120_000)
  const p = await open(browser, DESK, { who: C })
  await p.getByText('시스템 설정').first().waitFor(); await calm(p)
  await expect(t(p, 'mt-admin')).toHaveCount(0)
  await expect(get(C, '/runs')).rejects.toThrow(/403/)
  await p.context().close()
  const e = await open(browser, DESK, { lang: 'en' })
  await t(e, 'mt-admin').waitFor(); await calm(e)
  const korean = async (sel) => (await e.locator(sel).innerText()).split('\n').filter((x) => /[가-힣]/.test(x))
  expect(await korean('[data-test="mt-admin"]')).toEqual([])
  await record(e); await t(e, 'mt-run').filter({ has: t(e, 'mt-run-cut') }).click(); await t(e, 'mt-why').waitFor(); await calm(e)
  expect(await korean('[data-test="mt-view"]')).toEqual([])
  await shot(e, '10-영어')
  await t(e, 'mt-pair-start').click(); await t(e, 'mt-run').first().click(); await t(e, 'mt-compare').waitFor(); await calm(e)
  expect(await korean('[data-test="mt-view"]')).toEqual([])
  await e.context().close()
})

// 변형 「버리기」 — 화면 (change variation-discard-fix). 11-26(챔피언 폴더 P0)부터 src/foldersApi.js 의 `discard` 가 두 번 적혀 뒤의 것(빈 챔피언 폴더
// 지우기 DELETE /folders/:slug)이 이겨, 변형 화면의 「버리기」가 변형 대신 폴더 지우기를 불렀다(서버가 거절 — 변형은 그대로, 사람은 까닭 모를 오류).
//   F-VD-01 1280 · 변형 화면 「버리기」 → 확인 → 변형이 「버림」, 폴더는 그대로, 폴더 지우기(DELETE /folders/:slug) 요청은 없음
//   F-VD-02 390×844 · 같은 흐름을 휴대폰에서, 옆으로 넘치지 않음
// 단위: server/test/apiClientKeys.test.js(AK-U-01~03 — 화면의 API 객체에 같은 키가 두 번 없음).
// 자기 스택(lib/localStack.js: 회사 vdiscard-web 의 BFF + Vite, 8985 · 5385 부근의 빈 포트)을 띄우고 지운다. 모델은 부르지 않는다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run variation-discard -- npx playwright test --project=feature tests/feature/variation-discard.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/variation-seats/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'vdiscard-web'
const NOWHERE = 'http://127.0.0.1:9'

let S, OWNER
test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_VD_API_PORT || 8985), webFrom: Number(process.env.RT_VD_WEB_PORT || 5385), env: {
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '' } })
  OWNER = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(OWNER)
})
test.afterAll(async () => {
  if (!S) return
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

// a folder of 정하윤 with one file and a variation of it, through the folder API
async function folderWithVariation(tag) {
  const f = await S.api(OWNER.token, '/folders', { method: 'POST', body: { name: `견적 양식 ${tag}`, description: '변형 버리기 회귀 시험 폴더' } })
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${f.slug}/files?path=${encodeURIComponent('견적서.md')}`, { method: 'POST', headers: { Authorization: `Bearer ${OWNER.token}`, 'Content-Type': 'application/octet-stream' }, body: '# 견적서\n\n납기 14일\n' })
  if (!r.ok) throw new Error(`upload: ${r.status} ${await r.text()}`)
  const v = await S.api(OWNER.token, `/folders/${f.slug}/variations`, { method: 'POST', body: { title: `납기 바꿔 보기 ${tag}` } })
  return { f, v }
}
async function open(browser, opts) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', 'light')
    localStorage.setItem('pgl-lang', 'ko')
  }, [JSON.stringify(OWNER.session)])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  // every folder request the screen sends (method + path) — a folder DELETE must never be among them
  p.sent = []
  p.on('request', (q) => { const u = new URL(q.url()); if (u.pathname.includes('/api/folders/')) p.sent.push(`${q.method()} ${decodeURIComponent(u.pathname)}`) })
  p.on('dialog', (d) => d.accept())
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideways = async (p) => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth)).toBeLessThanOrEqual(1)

async function discardFlow(p, tag, { phone = false } = {}) {
  const { f, v } = await folderWithVariation(tag)
  await p.goto(`/folders/${f.slug}/v/${v.id}`)
  const btn = p.locator('button.ib[title="버리기"]')
  await expect(btn).toBeVisible({ timeout: 30_000 })
  await shot(p, `vd-${phone ? '390' : '1280'}-before`)
  await btn.click()
  // the variation is discarded — its status as the API tells it, and the folder is still there
  await expect.poll(async () => (await S.api(OWNER.token, `/folders/${f.slug}/variations/${v.id}`)).status, { timeout: 20_000 }).toBe('discarded')
  expect((await S.api(OWNER.token, '/folders')).some((x) => x.slug === f.slug)).toBe(true)
  expect(p.sent).toContain(`POST /api/folders/${f.slug}/variations/${v.id}/discard`)
  expect(p.sent.filter((s) => s === `DELETE /api/folders/${f.slug}`)).toEqual([])
  await expect(btn).toHaveCount(0, { timeout: 15_000 })
  if (phone) await noSideways(p)
  await shot(p, `vd-${phone ? '390' : '1280'}-after`)
  expect(p.errors).toEqual([])
}

test('F-VD-01 1280 · 변형 화면 「버리기」는 그 변형을 버리고, 폴더 지우기를 부르지 않는다', async ({ browser }) => {
  const p = await open(browser, DESK)
  await discardFlow(p, 'pc')
  await p.context().close()
})

test('F-VD-02 390 · 휴대폰에서도 같은 「버리기」, 옆으로 넘치지 않음', async ({ browser }) => {
  const p = await open(browser, PHONE)
  await discardFlow(p, 'phone', { phone: true })
  await p.context().close()
})

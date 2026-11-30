// A room's answer that ended while the page did not hear it (spec openspec/specs/turn-plan 「새로고침해도 진행 상황이 돌아온다」 — the 2026-12-01 recording: a turn ended
// while the phone slept, and 50 minutes later its room still said 「찾아보는 중」 with no answer; the end, the answer and its file cards were
// live events the page never got, and its reconnect read only the running turns). Fictional person: 정하윤.
// F-RS-05 a room is working and the page is put away (hidden, as a phone does); meanwhile the turn ends — its answer and a file card are
//         saved, the room's status cleared — with no event reaching the page. Back after 30 s or more: the room shows the answer and the
//         file, and the 「…하는 중」 row goes — 1280 and 390px. (The same reading again runs when the live events reconnect — src/api.js
//         'reconnect'; Playwright's offline mode does not cut an open event stream, so the test takes the page's own way back.)
// It starts its own stack (lib/localStack.js: a BFF in tenant resync-ui and Vite, on free ports from 8975 · 5375). No model.
//   cd e2e && npx playwright test --project=feature tests/feature/chat-resync.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/turn-plan/e2e/results')
const NOWHERE = 'http://127.0.0.1:9'
const DESK = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
let S, HY

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: 'resync-ui', apiFrom: 8975, webFrom: 5375, env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE } })
  HY = await S.person('pro-rt-resync-ui-h@uengine.org', '정하윤')
  await S.join(HY)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [HY.id])
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [HY.id])
})
test.afterAll(async () => {
  if (S) {
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [HY?.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [HY?.id]).catch(() => {})
    await S.stop()
  }
})

async function page(browser, opts) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(HY.session))
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}

for (const [label, opts] of [['desk', DESK], ['phone', PHONE]]) {
  test(`F-RS-05 놓친 끝: 이벤트가 끊긴 사이 끝난 답과 파일이 돌아오면 보이고, 「…하는 중」은 사라진다 (${label})`, async ({ browser }) => {
    // a room at work: her request, the room's status 'working'
    const [room] = await S.q(`insert into pro_threads (user_id, kind, title, status) values ($1, 'project', '교육 자료', 'working') returning *`, [HY.id])
    await S.q(`insert into pro_messages (thread_id, role, kind, content) values ($1, 'user', 'text', $2)`, [room.id, { text: '작업해봐' }])
    const p = await page(browser, opts)
    await p.goto(`/projects/${room.id}`)
    await expect(p.getByTestId('chat-working').first()).toBeVisible({ timeout: 20000 })
    await p.waitForTimeout(1500)
    // her phone puts the page away (hidden — its live events may stop without a word): the turn ends meanwhile — its answer, a file card,
    // the room idle — written where no event reaches her
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')) })
    await S.q(`insert into pro_messages (thread_id, role, kind, content) values ($1, 'agent', 'doc', $2)`, [room.id, { text: '# 교육 자료 v1\n커리큘럼 · 시나리오 · 평가 기준을 만들었어요.' }])
    await S.q(`insert into pro_messages (thread_id, role, kind, content) values ($1, 'agent', 'file', $2)`, [room.id, { name: '커리큘럼.md', path: 'v1/커리큘럼.md' }])
    await S.q(`update pro_threads set status=null where id=$1`, [room.id])
    await p.waitForTimeout(1500)
    await expect(p.getByTestId('chat-working').first()).toBeVisible()
    // back after a while (the page's clock moved on 31 s): what happened meanwhile is read again
    await p.evaluate(() => {
      const real = Date.now.bind(Date)
      Date.now = () => real() + 31_000
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(p.getByText('커리큘럼 · 시나리오 · 평가 기준을 만들었어요').first()).toBeVisible({ timeout: 25000 })
    await expect(p.locator('.row.k-file').filter({ hasText: '커리큘럼.md' })).toBeVisible({ timeout: 10000 })
    await expect(p.getByTestId('chat-working')).toHaveCount(0, { timeout: 10000 })
    if (label === 'phone') expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    await p.waitForTimeout(500)
    await p.screenshot({ path: path.join(SHOTS, `rs05-resync-${label}.png`) })
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

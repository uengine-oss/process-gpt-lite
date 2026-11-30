// A room's answer that ended while the page did not hear it (spec openspec/specs/turn-plan 「새로고침해도 진행 상황이 돌아온다」 — the 2026-12-01 recording: a turn ended
// while the phone slept, and 50 minutes later its room still said 「찾아보는 중」 with no answer; the end, the answer and its file cards were
// live events the page never got, and its reconnect read only the running turns). Fictional person: 정하윤.
// F-RS-05 a room is working and the page is put away (hidden, as a phone does); meanwhile the turn ends — its answer and a file card are
//         saved, the room's status cleared — with no event reaching the page. Back after 30 s or more: the room shows the answer and the
//         file, and the 「…하는 중」 row goes — 1280 and 390px. (The same reading again runs when the live events reconnect — src/api.js
//         'reconnect'; Playwright's offline mode does not cut an open event stream, so the test takes the page's own way back.)
// F-RS-06 she sends a message while that reading is on its way (the room's messages answer late): her message stays — the reading's older
//         snapshot does not take it away — and the room's line is not reset under her new message (review of #173, round 4)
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

test('F-RS-06 다시 읽는 동안 보낸 메시지는 그 읽기에 덮이지 않는다', async ({ browser }) => {
  const [room] = await S.q(`insert into pro_threads (user_id, kind, title, status) values ($1, 'project', '견적 자료', 'working') returning *`, [HY.id])
  await S.q(`insert into pro_messages (thread_id, role, kind, content) values ($1, 'user', 'text', $2)`, [room.id, { text: '견적 정리해 줘' }])
  const p = await page(browser, DESK)
  await p.goto(`/projects/${room.id}`)
  await expect(p.getByTestId('chat-working').first()).toBeVisible({ timeout: 20000 })
  await p.waitForTimeout(1000)
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')) })
  await S.q(`insert into pro_messages (thread_id, role, kind, content) values ($1, 'agent', 'text', $2)`, [room.id, { text: '견적을 정리했어요.' }])
  await S.q(`update pro_threads set status=null where id=$1`, [room.id])
  // the room's messages answer late — only the reading that comes now (the page's back)
  let hold = null
  const held = new Promise((ok) => { hold = ok })
  let delayed = false
  await p.route(`**/api/threads/${room.id}/messages`, async (route) => {
    if (route.request().method() === 'GET' && !delayed) { delayed = true; const r = await route.fetch(); await held; return route.fulfill({ response: r }) }
    return route.continue()
  })
  await p.evaluate(() => {
    const real = Date.now.bind(Date)
    Date.now = () => real() + 31_000
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => delayed, { timeout: 10000 }).toBe(true)
  // meanwhile she sends: the server saves it (its live event comes) while the reading's snapshot — taken before it — is still on the way
  await p.locator('.composer textarea').first().fill('추가로 단가표도 붙여 줘')
  await p.keyboard.press('Enter')
  await expect(p.getByText('추가로 단가표도 붙여 줘').first()).toBeVisible({ timeout: 10000 })
  await expect.poll(async () => (await S.q(`select count(*)::int n from pro_messages where thread_id=$1 and content->>'text'=$2`, [room.id, '추가로 단가표도 붙여 줘']))[0].n, { timeout: 10000 }).toBe(1)
  hold()
  await p.waitForTimeout(1500)
  // the reading landed: the answer that came unseen is there, and so is her message — once
  await expect(p.getByText('견적을 정리했어요.').first()).toBeVisible({ timeout: 10000 })
  await expect(p.getByText('추가로 단가표도 붙여 줘')).toHaveCount(1)
  expect(p.errors).toEqual([])
  await p.context().close()
})

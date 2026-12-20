// 상시 상황인식을 찾기 쉽게 · 켜져 있는지 늘 보이게 (change awareness-discoverable, 스펙 android-app): 앱 안의 Lite 화면은 앱의 상태
// (window.AndroidBridge.awarenessSupport — state · reason · 앱의 한 줄)를 읽어 휴대폰 메뉴(프로필 시트) 맨 위 줄, 위 막대 아바타의 점,
// Home 카드(처음 한 번 「켜 볼까요?」, 켜진 동안 상태 · 「상황」 카드가 없을 때 한 줄 안내)에 보이고, 누르면 앱의 상시 상황인식 설정을 연다.
// 가짜 다리가 앱을 맡는다(실제 앱은 에뮬레이터 — openspec/specs/android-app/e2e/README.md AD-E).
//   PGPT_URL=http://localhost:5244 API_URL=http://localhost:8844 npx playwright test tests/feature/awareness-discoverable.spec.js --project=feature
import { test, expect } from '../../lib/fixtures.js'

const PHONE = { width: 390, height: 844 }
const SHOTS = new URL('../../../openspec/specs/android-app/e2e/results/', import.meta.url).pathname
// the app's bridge with 상시 상황인식; window.__awState is what awarenessSupport answers (the test changes it), __awOpened counts the opens
async function withApp(page, state) {
  await page.context().addInitScript((s) => {
    window.__awState = s
    window.__awOpened = 0
    window.AndroidBridge = {
      getAppVersion: () => '0.3.0', raiseAlarm: () => 'bad', takeAcked: () => '[]', alarmSupport: () => '{}', openAlarmSettings() {},
      awarenessSupport: () => JSON.stringify(window.__awState),
      pendingClues: () => '[]', cluesSent: () => 0, setAwarenessSkill: () => 'same',
      openAwarenessSettings: () => { window.__awOpened++ },
    }
  }, state)
}
const toHome = async (page) => {
  await page.goto('/chat')
  await page.locator('.seg button').filter({ hasText: '홈' }).click()
}
const card = (page) => page.locator('[data-test="awareness-card"]')

test.describe('상시 상황인식 — 찾기 쉽게, 켜져 있는지 늘 보이게', () => {
  test('AD-F-01 처음 한 번 「상시 상황인식을 켜 볼까요?」: 「켜러 가기」는 앱 설정을, 「괜찮아요」는 다시 묻지 않음', async ({ pageAs, db, cleanup }) => {
    const page = await pageAs('aw-offer', { viewport: PHONE, dpr: 2, touch: true })
    cleanup(() => db.q(`delete from notifications where user_id=$1 and type='awareness'`, [page.user.id]))
    await withApp(page, { awareness: true, supported: true, on: false, state: 'off' })
    await toHome(page)
    await expect(card(page)).toHaveAttribute('data-mode', 'offer', { timeout: 20_000 })
    await expect(card(page)).toContainText('상시 상황인식을 켜 볼까요?')
    await expect(card(page)).toContainText('음성과 받아쓴 글은 휴대폰 밖으로 나가지 않아요')
    await card(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${SHOTS}ad-f-01-offer.png` })
    await page.locator('[data-test="awareness-no"]').click()
    await expect(card(page)).toHaveCount(0)
    await page.reload()
    await page.locator('.seg button').filter({ hasText: '홈' }).click()
    await expect(page.locator('aside.dock')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(card(page)).toHaveCount(0)
    // the offer's 「켜러 가기」 (asked again by clearing the answer): the app's own settings
    await page.evaluate(() => localStorage.removeItem('pgl-aw-offer'))
    await page.reload()
    await page.locator('.seg button').filter({ hasText: '홈' }).click()
    await page.locator('[data-test="awareness-go"]').click()
    expect(await page.evaluate(() => window.__awOpened)).toBe(1)
    await expect(card(page)).toHaveCount(0)
    expect(page.errors).toEqual([])
  })

  test('AD-F-02 켜진 동안: Home 카드 「상시 상황인식 · 모델 받는 중」 + 앱의 한 줄 + 「상황」 카드가 생기는 때, 아바타의 점, 휴대폰 메뉴 맨 위 줄', async ({ pageAs, as, db, cleanup }) => {
    const page = await pageAs('aw-status', { viewport: PHONE, dpr: 2, touch: true })
    cleanup(() => db.q(`delete from notifications where user_id=$1 and type='awareness'`, [page.user.id]))
    await withApp(page, { awareness: true, supported: true, on: true, state: 'deferred', reason: 'models', detail: '모델 내려받는 중 · whisper-small-q5_1 6%', pending: 0 })
    await toHome(page)
    await expect(card(page)).toHaveAttribute('data-mode', 'status', { timeout: 20_000 })
    await expect(page.locator('[data-test="awareness-state"]')).toHaveText('모델 받는 중')
    await expect(page.locator('[data-test="awareness-detail"]')).toHaveText('모델 내려받는 중 · whisper-small-q5_1 6%')
    await expect(page.locator('[data-test="awareness-hint"]')).toContainText('「상황」 카드가 생겨요')
    await expect(page.locator('[data-test="topbar-awareness"]')).toHaveClass(/wait/)
    await card(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${SHOTS}ad-f-02-status-models.png` })
    // the app moves on by itself (the models came): the page reads it again within a few seconds
    await page.evaluate(() => { window.__awState = { awareness: true, supported: true, on: true, state: 'listening', reason: '', detail: '듣는 중 · 오늘 말소리 0번 · 단서 0개', pending: 0 } })
    await expect(page.locator('[data-test="awareness-state"]')).toHaveText('듣는 중', { timeout: 10_000 })
    await expect(page.locator('[data-test="awareness-detail"]')).toHaveCount(0)
    await expect(page.locator('[data-test="topbar-awareness"]')).toHaveClass(/live/)
    await page.screenshot({ path: `${SHOTS}ad-f-02-status-listening.png` })
    await page.locator('[data-test="awareness-go"]').click()
    expect(await page.evaluate(() => window.__awOpened)).toBe(1)
    // the profile sheet (휴대폰 메뉴): its first row
    await page.locator('[data-test="topbar-avatar"]').click()
    const row = page.locator('[data-test="settings-awareness"]')
    await expect(row).toBeVisible({ timeout: 10_000 })
    await expect(row).toContainText('상시 상황인식')
    await expect(row).toContainText('듣는 중')
    await page.screenshot({ path: `${SHOTS}ad-f-02-profile-row.png` })
    await row.click()
    expect(await page.evaluate(() => window.__awOpened)).toBe(2)
    // a 「상황」 card on Home: the line about what makes one goes
    const u = await as('aw-status')
    const id = `aw-${Date.now().toString(36)}`
    const r = await u.post('/awareness/clues', { clues: [{ id, at: new Date().toISOString().replace(/\.\d+Z$/, '+00:00'), situation: '본사 회의실 계약서 검토 회의',
      summary: '내일 오후 3시 본사 회의실에서 계약서를 검토하기로 했다.', urgency: 'normal', confidence: 0.99,
      items: [{ kind: 'appointment', text: '본사 회의실 계약서 검토 회의', when: '내일 오후 3시' }], keywords: ['계약서'], models: { stt: 'whisper-small-q5_1', llm: 'qwen3-4b-instruct-2507-q4_k_m', skill: 'bundled' } }] })
    expect(r.status).toBe(200)
    await page.goto('/chat')
    await page.locator('.seg button').filter({ hasText: '홈' }).click()
    await expect(card(page)).toHaveAttribute('data-mode', 'status', { timeout: 20_000 })
    await expect(page.locator('[data-test="notice-card"].awareness')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('[data-test="awareness-hint"]')).toHaveCount(0)
    expect(page.errors).toEqual([])
  })

  test('AD-F-03 앱 밖(브라우저)과 상시 상황인식이 없는 앱 판에서는 아무것도 없다', async ({ pageAs }) => {
    const page = await pageAs('aw-none', { viewport: PHONE, dpr: 2, touch: true })
    await toHome(page)
    await expect(page.locator('aside.dock')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(card(page)).toHaveCount(0)
    await expect(page.locator('[data-test="topbar-awareness"]')).toHaveCount(0)
    await page.locator('[data-test="topbar-avatar"]').click()
    await expect(page.locator('.settings .list').first()).toBeVisible()
    await expect(page.locator('[data-test="settings-awareness"]')).toHaveCount(0)
    expect(page.errors).toEqual([])
  })
})

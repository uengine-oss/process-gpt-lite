// 알림 급함 등급 — 아주 긴급 · 보통 · 참고 (change notification-urgency-levels, 스펙 strong-alarm · android-app): Home 카드는 등급을 보이고
// (아주 긴급 — 빨간 꼬리표 · 「받음」, 참고 — 흐린 꼬리표), 앱 안의 페이지는 아주 긴급을 알람(raiseAlarm)으로, 보통 · 참고를 notifyNotice 로
// 넘기며(「상황」 카드는 등급과 상관없이 어느 쪽으로도 넘기지 않음 — 휴대폰이 판단한 그 자리에서 알렸으므로), 루틴 화면에서 등급을 셋 중 하나로 고른다. 알림 행은
// 시험이 직접 넣는다(루틴 실행 · 단서는 단위 시험 server/test/noticeLevels.test.js). 가짜 window.AndroidBridge 가 앱을 맡는다.
//   PGPT_URL=http://localhost:5245 API_URL=http://localhost:8845 PGPT_TENANT=urg-e2e npx playwright test tests/feature/notice-levels.spec.js --project=feature
import crypto from 'node:crypto'
import { test, expect } from '../../lib/fixtures.js'

const PHONE = { width: 390, height: 844 }
const SHOTS = new URL('../../../openspec/specs/strong-alarm/e2e/results/', import.meta.url).pathname
async function notice(db, userId, { type, title, text, level }) {
  const id = crypto.randomUUID()
  await db.q(`insert into notifications(id, user_id, title, type, description, url, tenant_id) values ($1,$2,$3,$4,$5,$6,$7)`,
    [id, userId, title, type, text, `/pro/test/${id}`, db.tenant])
  if (level && level !== 'normal') await db.q(`insert into pro_notice_levels(notification_id, tenant_id, level) values ($1,$2,$3)`, [id, db.tenant, level])
  return id
}
const toHome = async (page) => {
  await page.goto('/chat')
  await page.locator('.seg button').filter({ hasText: '홈' }).click()
}

test.describe('알림 급함 등급 — 아주 긴급 · 보통 · 참고', () => {
  test('NL-F-01a · b · c Home 카드의 등급과 앱에 넘기는 길: 아주 긴급 → 알람, 보통 · 참고 → notifyNotice, 「상황」 카드는 어느 쪽으로도 넘기지 않음', async ({ pageAs, db, cleanup }) => {
    const page = await pageAs('notice-levels', { viewport: PHONE, dpr: 2, touch: true })
    const me = page.user.id
    cleanup(async () => {
      await db.q(`delete from pro_notice_levels where notification_id in (select id::text from notifications where user_id=$1)`, [me])
      await db.q(`delete from notifications where user_id=$1`, [me])
    })
    const ids = {
      strong: await notice(db, me, { type: 'alarm_strong', title: '서버 응답 감시', text: '주문 서버가 3분째 응답하지 않아요.' }),
      urgent: await notice(db, me, { type: 'mission', title: '결제 실패 급증', text: '지난 10분 결제 실패가 평소의 5배예요.', level: 'urgent' }),
      clue: await notice(db, me, { type: 'awareness', title: '연기 · 화재 의심', text: '연기가 나는 것 같다는 말이 들렸어요.', level: 'urgent' }),
      clueNormal: await notice(db, me, { type: 'awareness', title: '거래처 미팅 약속', text: '금요일 오후 2시에 가나정밀 방문.' }),
      normal: await notice(db, me, { type: 'mission', title: '아침 일정 요약', text: '오늘 회의 2건, 마감 1건이 있어요.' }),
      info: await notice(db, me, { type: 'mission', title: '경쟁사 소식 모음', text: '가나정밀 신제품 기사 3건을 모았어요.', level: 'info' }),
    }
    await page.context().addInitScript(() => {
      window.__alarms = []; window.__notices = []
      window.AndroidBridge = {
        getAppVersion: () => '0.3.2', takeAcked: () => '[]', alarmSupport: () => '{}', openAlarmSettings() {},
        raiseAlarm: (j) => { window.__alarms.push(JSON.parse(j)); return 'ring' },
        notifyNotice: (j) => { window.__notices.push(JSON.parse(j)); return 'none' },
      }
    })
    await toHome(page)
    const card = (title) => page.locator('[data-test="notice-card"]').filter({ hasText: title })
    await expect(card('결제 실패 급증')).toBeVisible({ timeout: 20_000 })
    await expect(card('결제 실패 급증').locator('[data-test="notice-level"]')).toHaveText('아주 긴급')
    await expect(card('결제 실패 급증').locator('[data-test="notice-alarm-ack"]')).toBeVisible()
    await expect(card('경쟁사 소식 모음').locator('[data-test="notice-level"]')).toHaveText('참고')
    await expect(card('아침 일정 요약').locator('[data-test="notice-level"]')).toHaveCount(0)
    await expect(card('서버 응답 감시').locator('.verb')).toHaveText('강력 알람')
    await expect(card('연기 · 화재 의심').locator('[data-test="notice-level"]')).toHaveText('아주 긴급')
    // a 상황 card has no 「받음」 even when urgent: it is closed (or taken to the chat) as before
    await expect(card('연기 · 화재 의심').locator('[data-test="notice-alarm-ack"]')).toHaveCount(0)
    await expect(card('서버 응답 감시').locator('[data-test="notice-alarm-ack"]')).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.__alarms.map((a) => a.id).sort())).toEqual([ids.strong, ids.urgent].sort())
    expect((await page.evaluate(() => window.__alarms)).every((a) => a.level === 'strong'), 'the strong alarm level name an older app knows').toBe(true)
    const notices = await page.evaluate(() => window.__notices)
    const byId = Object.fromEntries(notices.map((n) => [n.id, n.level]))
    expect(byId[ids.normal]).toBe('normal')
    expect(byId[ids.info]).toBe('info')
    expect(byId[ids.clue], 'a 상황 card is handed nowhere — the phone told it when it judged it').toBeUndefined()
    expect(byId[ids.clueNormal]).toBeUndefined()
    expect(byId[ids.strong]).toBeUndefined()
    expect(notices.every((n) => n.level !== 'urgent'), 'notifyNotice never gets an urgent one').toBe(true)
    await card('결제 실패 급증').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${SHOTS}nl-f-01-home-levels.png` })
    // 「받음」 on an urgent card clears it on the server, as the strong alarm's
    await card('결제 실패 급증').locator('[data-test="notice-alarm-ack"]').click()
    await expect(card('결제 실패 급증')).toHaveCount(0)
    expect((await db.q(`select is_checked from notifications where id=$1`, [ids.urgent]))[0].is_checked).toBe(true)
    expect(page.errors).toEqual([])
  })

  test('NL-F-02 루틴 화면의 「알림 등급」: 아주 긴급 · 보통 · 참고 중 하나 — 루틴의 상태에 남고, 남의 루틴은 못 바꾼다', async ({ pageAs, as, db, cleanup }) => {
    const page = await pageAs('notice-levels-routine', { viewport: PHONE, dpr: 2, touch: true })
    const me = page.user.id
    const [s] = await db.q(`insert into pro_schedules(user_id, name, cron, prompt, notify, tenant_id) values ($1,'재고 부족 감시','0 0 31 2 *','A-12 부품 재고가 50개 아래로 떨어지면 알려 줘','always',$2) returning id`, [me, db.tenant])
    cleanup(() => db.q('delete from pro_schedules where id=$1', [s.id]))
    await page.goto('/settings/schedules')
    await page.locator('.li').filter({ hasText: '재고 부족 감시' }).click()
    const seg = page.locator('[data-test="mission-level"]')
    await expect(seg).toBeVisible({ timeout: 20_000 })
    await expect(seg.locator('button.on')).toHaveAttribute('data-level', 'normal')
    await seg.locator('[data-level="urgent"]').click()
    await expect(seg.locator('button.on')).toHaveAttribute('data-level', 'urgent')
    await expect.poll(async () => (await db.q('select state from pro_schedules where id=$1', [s.id]))[0].state?.alarm).toBe('strong')
    await page.screenshot({ path: `${SHOTS}nl-f-02-routine-level.png` })
    await seg.locator('[data-level="info"]').click()
    await expect.poll(async () => (await db.q('select state from pro_schedules where id=$1', [s.id]))[0].state?.alarm).toBe('info')
    await seg.locator('[data-level="normal"]').click()
    await expect.poll(async () => (await db.q('select state from pro_schedules where id=$1', [s.id]))[0].state?.alarm ?? null).toBe(null)
    // another person: 404 — and a level that is not one: 400
    const other = await as('notice-levels-other')
    expect((await other.post(`/schedules/${s.id}/alarm`, { level: 'urgent' })).status).toBe(404)
    const mine = await as('notice-levels-routine')
    expect((await mine.post(`/schedules/${s.id}/alarm`, { level: 'loud' })).status).toBe(400)
    expect((await mine.post(`/schedules/${s.id}/alarm`, { level: 'info' })).status).toBe(200)
    expect(page.errors).toEqual([])
  })
})

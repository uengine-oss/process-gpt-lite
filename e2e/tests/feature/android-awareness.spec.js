// 상시 상황인식 (change android-always-on-awareness, 스펙 android-app): the phone listens, transcribes and judges on the phone itself and
// keeps the clues it judged; the page in the app's WebView gives them to the server, which makes each a Home card of type 'awareness'
// (once — a clue sent again is not a second card), and the company's criteria go to the phone. Here a fake window.AndroidBridge stands in
// for the app (the app itself is checked on the emulator — openspec/specs/android-app/e2e/README.md AW-E).
//   PGPT_URL=http://localhost:5197 API_URL=http://localhost:8797 npx playwright test tests/feature/android-awareness.spec.js --project=feature
import crypto from 'node:crypto'
import { test, expect } from '../../lib/fixtures.js'

const PHONE = { width: 390, height: 844 }
const SHOTS = new URL('../../../openspec/specs/android-app/e2e/results/', import.meta.url).pathname

const clue = (id, extra = {}) => ({
  id, at: new Date().toISOString().replace(/\.\d+Z$/, '+00:00'), situation: '본사 회의실에서의 계약서 검토 회의',
  summary: '내일 오후 3시 본사 회의실에서 계약서 검토 회의를 하고, 그 전에 견적서를 오늘 저녁 6시까지 고쳐 보내기로 했다.',
  urgency: 'normal', confidence: 0.99,
  items: [{ kind: 'appointment', text: '본사 회의실에서 계약서 검토 회의', when: '내일 오후 3시' }, { kind: 'todo', text: '견적서 고쳐 메일로 보내기', when: '오늘 저녁 6시' }],
  keywords: ['계약서', '견적서'], models: { stt: 'whisper-small-q5_1', llm: 'qwen3-4b-instruct-2507-q4_k_m', skill: 'bundled' }, ...extra,
})

test.describe('상시 상황인식 — 휴대폰이 판단한 단서가 Home 카드로', () => {
  test('AW-F-01 서버: 단서마다 카드 하나(다시 보내도 하나), 단서의 칸만, 판단 기준은 앱에', async ({ as, db, cleanup }) => {
    const u = await as('awareness')
    cleanup(() => db.q(`delete from notifications where user_id=$1 and type='awareness'`, [u.id]))
    const a = `aw-${crypto.randomUUID()}`
    const r1 = await u.post('/awareness/clues', { clues: [clue(a, { transcript: '들은 말 전체가 실려 와도' })] })
    expect(r1.status).toBe(200)
    expect(r1.body).toMatchObject({ done: [a], stored: [a], later: [] })
    const r2 = await u.post('/awareness/clues', { clues: [clue(a)] })
    expect(r2.body).toMatchObject({ done: [a], stored: [] })
    const rows = await db.q(`select title, description, type, url from notifications where user_id=$1 and url=$2`, [u.id, `/pro/awareness/${a}`])
    expect(rows).toHaveLength(1)
    expect(rows[0].type).toBe('awareness')
    expect(rows[0].title).toBe('본사 회의실에서의 계약서 검토 회의')
    expect(rows[0].description).toContain('· 약속 — 본사 회의실에서 계약서 검토 회의 (내일 오후 3시)')
    expect(rows[0].description).not.toContain('들은 말 전체')
    // not a list → 400; signed out → 401
    expect((await u.post('/awareness/clues', { clues: 'x' })).status).toBe(400)
    const skill = await u.get('/awareness/skill')
    expect(skill.status).toBe(200)
    expect(skill.body.prompts.judge).toContain('단서')
    expect(skill.body.prompts.items).toContain('appointment')
    expect(skill.body.rules.models.llm[0].url).toMatch(/^https:\/\//)
  })

  test('AW-F-02 앱 안의 페이지: 기다리는 단서를 서버로 → Home 「상황」 카드, 받은 것만 휴대폰에서 지움 · 「대화로 이어 가기」', async ({ pageAs, db, cleanup }) => {
    const id = `aw-${crypto.randomUUID()}`
    const page = await pageAs('awareness-ui', { viewport: PHONE, dpr: 2, touch: true })
    cleanup(() => db.q(`delete from notifications where user_id=$1 and type='awareness'`, [page.user.id]))
    // the app's bridge: one clue waiting; what the page tells it is kept for the test
    await page.context().addInitScript((c) => {
      let pending = [c]
      window.__aw = { sent: [], skill: null }
      window.AndroidBridge = {
        getAppVersion: () => '0.3.0', raiseAlarm: () => 'bad', takeAcked: () => '[]', alarmSupport: () => '{}', openAlarmSettings() {},
        awarenessSupport: () => JSON.stringify({ awareness: true, supported: true, on: true, state: 'listening', pending: pending.length }),
        // (the page asks for the signed-in person's clues — the app keeps whose each is)
        pendingClues: (user) => { window.__aw.user = user; return JSON.stringify(pending) },
        cluesSent: (json, user) => { const ids = JSON.parse(json); window.__aw.sent.push(...ids); window.__aw.sentFor = user; pending = pending.filter((x) => !ids.includes(x.id)); return ids.length },
        setAwarenessSkill: (json) => { window.__aw.skill = JSON.parse(json).version; return 'new' },
        openAwarenessSettings: () => { window.__aw.settings = true },
      }
    }, clue(id))
    await page.goto('/chat')
    await page.locator('.seg button').filter({ hasText: '홈' }).click()
    const card = page.locator('[data-test="notice-card"].awareness').filter({ hasText: '본사 회의실에서의 계약서 검토 회의' })
    await expect(card).toBeVisible({ timeout: 20_000 })
    await expect(card.locator('.verb')).toHaveText('상황')
    await expect(card).toContainText('휴대폰 상황인식')
    await expect(card).toContainText('견적서 고쳐 메일로 보내기 (오늘 저녁 6시)')
    // the phone forgets only what the server took; the company's criteria went to the phone once
    await expect.poll(() => page.evaluate(() => window.__aw.sent)).toEqual([id])
    expect(await page.evaluate(() => [window.__aw.user, window.__aw.sentFor])).toEqual([page.user.id, page.user.id])
    await expect.poll(() => page.evaluate(() => window.__aw.skill)).toBeTruthy()
    await card.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${SHOTS}aw-f-02-home-card.png` })
    // a clue judged while the page is open: the app's event brings it at once
    const id2 = `aw-${crypto.randomUUID()}`
    await page.evaluate((c) => {
      const before = window.AndroidBridge.pendingClues
      let extra = [c]
      window.AndroidBridge.pendingClues = (u) => JSON.stringify([...JSON.parse(before(u)), ...extra])
      const sent = window.AndroidBridge.cluesSent
      window.AndroidBridge.cluesSent = (json, u) => { extra = extra.filter((x) => !JSON.parse(json).includes(x.id)); return sent(json, u) }
      window.dispatchEvent(new Event('pgl:awareness-clue'))
    }, clue(id2, { situation: '연기 · 화재 의심', summary: '연기가 나고 불이 난 것 같아 119에 신고하자고 했다.', urgency: 'high', items: [{ kind: 'risk', text: '연기 · 화재 의심, 119 신고', when: '지금' }] }))
    await expect(page.locator('[data-test="notice-card"].awareness').filter({ hasText: '연기 · 화재 의심' })).toBeVisible({ timeout: 20_000 })
    // 「대화로 이어 가기」: the chat, the clue in the composer — the person says what to do with it
    await card.getByRole('button', { name: '대화로 이어 가기' }).click()
    await expect(page).toHaveURL(/\/chat/)
    const box = page.locator('textarea').first()
    await expect(box).toHaveValue(/본사 회의실에서의 계약서 검토 회의/, { timeout: 10_000 })
    await page.screenshot({ path: `${SHOTS}aw-f-02-chat-draft.png` })
    expect(page.errors).toEqual([])
  })
})

// 말로 정한 알림 등급이 그대로 (change notification-urgency-levels — 2026-12-19 피드백 「말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을
// 긴급 등으로 말로 설정하면 그렇게 설정되어야한다」, 스펙 strong-alarm 「세기는 모델이 사람 말에서 읽고, 애매하면 묻는다」 · android-app 없음).
// Fictional person: 정하윤 (가나정밀). The chat's router is a fake OpenAI-compatible server of this file: each router request (one that offers
// schedule_task) gets the next scripted tool call — the reading the real router model makes in production (its own reading is measured
// apart: server/eval/alarmSpoken). Every other model call 503 — the alarm judge is counted: a level the person said is kept without it.
//   F-NL-S-01 (390) 새 루틴을 말로 만들며 「긴급으로」 → 「예약됨」 · 「강력 알람 · 받을 때까지 울려요」 칩, 묻지 않음(판정 0번), state.alarm strong
//   F-NL-S-02 (390) 이미 있는 루틴을 말로 「참고로만」 → 「참고로 바꿨어요」 칩, state.alarm info, 루틴 화면 「알림 등급」이 참고
//   F-NL-S-03 (390) 스킬의 주기 임무에도 「알림 등급」, 말로 「긴급으로」 바꾸면 strong — 프로세스 예약에는 없음(말로도 API 로도 — 400).
//             루틴 이름에 서비스 이름(채널)이 들어 있어도 라우터가 읽는다(커넥터 지름길로 새지 않음)
//   F-NL-S-04 (390) 바꿀 루틴을 찾지 못하면 그렇게 말하고 아무것도 바꾸지 않는다(새 대화 · 이름 없음 — 하나뿐인 루틴도 고르지 않음)
//   F-NL-S-05 (390) 라우터가 새 일을 「알림 등급 바꾸기」로 보내도(없는 예약 이름) — 같은 말을 예약 도구만 두고 다시 읽어 새 예약이 그 등급으로
//             생기고, 이 대화의 다른 예약은 그대로(실제 모델 평가 3회차의 잘못된 도구 선택)
//   F-NL-S-06 (390) 라우터가 이미 있는 예약의 id 를 정확히 넣어도, 곁의 판정이 「새 일」이면 바꾸지 않는다 — 다시 읽어 새 예약이 되거나(새 일),
//             그것도 아니면 「확실하지 않아 아무것도 바꾸지 않았어요」(실제 모델 평가 4회차 — 영어 「every morning at 9 … urgent」)
// The reading beside (lib/alarms.js confirmChange — 「바꾸라는 말인가, 새 일인가」) is answered here too: the next of `confirms`
// (default 「바꾸기」), as the first token's log-probabilities or as JSON.
// It starts its own stack (lib/localStack.js: a BFF in tenant notice-spoken-e2e and Vite, on free ports from 8860 · 5260).
//   cd e2e && npx playwright test --project=feature tests/feature/notice-levels-spoken.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/strong-alarm/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
let S, HY, model
const script = [] // the router's next answers, in order
const routed = [] // what the router was asked (the person's last words)
let alarmJudged = 0 // the alarm judge's questions (lib/alarms.js judgeInput — 「루틴이 할 일」)
const confirms = [] // the reading beside's next answers: 'change' | 'new'
const confirmed = [] // the tasks it was asked about
const CONFIRM_Q = '알림 세기만 바꾸라는 것입니까'

function startModel() {
  const srv = http.createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const b = (() => { try { return JSON.parse(raw) } catch { return {} } })()
    const tools = (b.tools || []).map((t) => t.function?.name)
    const all = JSON.stringify(b.messages || [])
    if (all.includes('루틴이 할 일')) alarmJudged++
    if (req.url.includes('/chat/completions') && all.includes(CONFIRM_Q)) {
      confirmed.push(/이미 있는 예약: «([^»]*)»/.exec(all)?.[1] || '')
      const want = confirms.shift() || 'change'
      const [pa, pb] = want === 'change' ? [0.96, 0.04] : [0.04, 0.96]
      res.writeHead(200, { 'content-type': 'application/json' })
      if (b.logprobs) {
        const top = [{ token: 'A', logprob: Math.log(pa) }, { token: 'B', logprob: Math.log(pb) }]
        return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: want === 'change' ? 'A' : 'B' }, logprobs: { content: [{ token: top[0].token, logprob: top[0].logprob, top_logprobs: top }] }, finish_reason: 'length' }] }))
      }
      return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({ choice: want === 'change' ? 'A' : 'B', confidence: 0.96 }) }, finish_reason: 'stop' }] }))
    }
    if (!req.url.includes('/chat/completions') || !tools.includes('schedule_task') || !script.length) { res.writeHead(503); return res.end('{}') }
    routed.push(String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || ''))
    const { name, args } = script.shift()
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }] }))
  })
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)))
}
async function page(browser, who) {
  const ctx = await browser.newContext({ ...PHONE, baseURL: S.web })
  await ctx.addInitScript((s) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-place', JSON.stringify({ lat: 36.35, lon: 127.38, place: '가나시, KR', approx: true })) } }, JSON.stringify(who.session))
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const send = async (p, text) => { await p.locator('.composer textarea').first().fill(text); await p.keyboard.press('Enter') }
const scheduleOf = async (name) => (await S.q('select * from pro_schedules where user_id=$1 and name=$2', [HY.id, name]))[0]
const openRoutine = async (p, name) => {
  await p.goto('/settings/schedules')
  await p.locator('.li').filter({ hasText: name }).click()
  await expect(p.locator('[data-test="mission-level"]')).toBeVisible({ timeout: 20_000 })
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  model = await startModel()
  S = await startStack({ tenant: 'notice-spoken-e2e', apiFrom: 8860, webFrom: 5260, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '1',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_ROUTER_TIMEOUT_MS: '15000' } })
  HY = await S.person('pro-rt-notice-spoken-a@uengine.org', '정하윤')
  await S.join(HY)
  await S.q('delete from pro_schedules where user_id=$1', [HY.id])
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id])
})
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus && S) fs.writeFileSync(info.outputPath('bff.log'), S.logs.join(''))
})
test.afterAll(async () => {
  if (S) {
    await S.q('delete from pro_schedules where user_id=$1', [HY?.id]).catch(() => {})
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY?.id]).catch(() => {})
    await S.stop()
  }
  model?.close()
})

test('F-NL-S-01 새 루틴을 말로 만들며 「긴급으로」 — 그 등급으로 저장, 칩, 묻지 않음(판정 0번)', async ({ browser }) => {
  const p = await page(browser, HY)
  await p.goto('/chat')
  script.push({ name: 'schedule_task', args: { name: '서버 점검', cron: '0 9 * * *', prompt: '쇼핑몰 서버 상태를 점검하고 문제가 있으면 알려 주기', notify: 'on_change', alarm: 'urgent', ack: '매일 9시에 서버를 점검하고, 문제가 있으면 아주 긴급으로 알려 드릴게요.' } })
  await send(p, '매일 9시에 서버 점검하고 문제 있으면 긴급으로 알려 줘')
  await expect(p.locator('[data-test="alarm-strong-chip"]').filter({ hasText: '서버 점검' })).toBeVisible({ timeout: 30_000 })
  await expect.poll(async () => (await scheduleOf('서버 점검'))?.state?.alarm, { timeout: 10_000 }).toBe('strong')
  await p.waitForTimeout(1500)
  await expect(p.locator('[data-test="alarm-ask"]')).toHaveCount(0)
  expect(alarmJudged, 'the level said is kept without the judge').toBe(0)
  await p.screenshot({ path: path.join(SHOTS, 'nl-s-01-said-urgent.png') })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-NL-S-02 이미 있는 루틴을 말로 「참고로만」 — 바꾼 칩, 루틴 화면의 「알림 등급」이 참고', async ({ browser }) => {
  const p = await page(browser, HY)
  await p.goto('/chat')
  script.push({ name: 'set_schedule_alarm', args: { schedule: '서버 점검', level: 'info', ack: '서버 점검 알림을 참고로 바꿀게요.' } })
  await send(p, '그 알림은 참고로만 받을래')
  const chip = p.locator('[data-test="alarm-level-chip"][data-alarm="info"]')
  await expect(chip).toContainText('참고로 바꿨어요 · 소리 없이 Home 목록에만 · 서버 점검', { timeout: 30_000 })
  expect((await scheduleOf('서버 점검')).state.alarm).toBe('info')
  await p.screenshot({ path: path.join(SHOTS, 'nl-s-02-changed-info.png') })
  await openRoutine(p, '서버 점검')
  await expect(p.locator('[data-test="mission-level"] button.on')).toHaveAttribute('data-level', 'info')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-NL-S-03 스킬의 주기 임무에도 「알림 등급」 — 말로 「긴급으로」 바꾸면 strong, 프로세스 예약에는 없음', async ({ browser }) => {
  const [m] = await S.q(`insert into pro_schedules(user_id, name, cron, prompt, notify, skill, params, tenant_id) values ($1,'경제 채널 요약','0 9 * * 1','스킬 youtube-digest 실행','on_change','youtube-digest','{"channel":"@경제사냥꾼"}',$2) returning id`, [HY.id, S.tenant])
  const [pr] = await S.q(`insert into pro_schedules(user_id, name, cron, prompt, notify, process_id, tenant_id) values ($1,'휴가 신청 정리','0 9 * * 5','프로세스 vacation 시작','always','vacation',$2) returning id`, [HY.id, S.tenant])
  const p = await page(browser, HY)
  await openRoutine(p, '경제 채널 요약')
  await expect(p.locator('[data-test="mission-level"] button.on')).toHaveAttribute('data-level', 'normal')
  await p.goto('/settings/schedules')
  await p.locator('.li').filter({ hasText: '휴가 신청 정리' }).click()
  await p.waitForTimeout(1200)
  await expect(p.locator('[data-test="mission-level"]')).toHaveCount(0)
  await p.goto('/chat')
  script.push({ name: 'set_schedule_alarm', args: { schedule: '경제 채널 요약', level: 'urgent', ack: '경제 채널 요약을 아주 긴급으로 바꿀게요.' } })
  await send(p, '경제 채널 요약은 긴급으로 바꿔 줘')
  await expect(p.locator('[data-test="alarm-strong-chip"]').filter({ hasText: '아주 긴급으로 바꿨어요' })).toBeVisible({ timeout: 30_000 })
  expect((await S.q('select state from pro_schedules where id=$1', [m.id]))[0].state.alarm).toBe('strong')
  // a process's schedule has no level of its own: said so, nothing set
  script.push({ name: 'set_schedule_alarm', args: { schedule: '휴가 신청 정리', level: 'urgent', ack: '바꿔 볼게요.' } })
  await send(p, '휴가 신청 정리도 긴급으로')
  await expect(p.locator('.row.r-agent').filter({ hasText: '알림 등급이 따로 없어요' }).first()).toBeVisible({ timeout: 30_000 })
  expect((await S.q('select state from pro_schedules where id=$1', [pr.id]))[0].state?.alarm).toBeUndefined()
  // nor through the API: 400
  const r = await p.request.post(`${S.web}/api/schedules/${pr.id}/alarm`, { headers: { Authorization: `Bearer ${HY.token}` }, data: { level: 'urgent' } })
  expect(r.status()).toBe(400)
  expect((await S.q('select state from pro_schedules where id=$1', [pr.id]))[0].state?.alarm).toBeUndefined()
  await p.screenshot({ path: path.join(SHOTS, 'nl-s-03-mission-urgent.png') })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-NL-S-04 바꿀 루틴을 찾지 못하면 — 「어느 예약 작업인지 찾지 못했어요」, 아무것도 바뀌지 않음', async ({ browser }) => {
  // a new conversation (nothing set up or run in it) and one routine only — the words name none
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id])
  await S.q("delete from pro_schedules where user_id=$1 and name <> '서버 점검'", [HY.id])
  const before = (await scheduleOf('서버 점검')).state?.alarm
  const p = await page(browser, HY)
  await p.goto('/chat')
  script.push({ name: 'set_schedule_alarm', args: { schedule: '주간 보고', level: 'urgent', ack: '바꿔 볼게요.' } })
  await send(p, '주간 보고 알림 긴급으로 해 줘')
  await expect(p.locator('.row.r-agent').filter({ hasText: '어느 예약 작업인지 찾지 못했어요' }).first()).toBeVisible({ timeout: 30_000 })
  expect((await scheduleOf('서버 점검')).state?.alarm).toBe(before)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-NL-S-05 새 일이 「알림 등급 바꾸기」로 와도 — 다시 읽어 새 예약이 그 등급으로, 이 대화의 다른 예약은 그대로', async ({ browser }) => {
  // a fresh conversation (F-NL-S-04's 「찾지 못했어요」 not in it); it sets up 「서버 점검 2」 first — the task a 「그 알림」 would mean
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id])
  const before = (await scheduleOf('서버 점검')).state?.alarm
  const p = await page(browser, HY)
  await p.goto('/chat')
  script.push({ name: 'schedule_task', args: { name: '서버 점검 2', cron: '0 8 * * *', prompt: '서버 상태 확인', alarm: 'urgent', ack: '네, 예약할게요.' } })
  await send(p, '매일 8시에 서버 상태도 확인해서 문제 있으면 긴급으로')
  await expect(p.locator('[data-test="alarm-strong-chip"]').filter({ hasText: '서버 점검 2' })).toBeVisible({ timeout: 30_000 })
  const routedBefore = routed.length
  // the router's first reading: 「알림 등급 바꾸기」 for a task the person does not have; read again with schedule_task alone: a new task
  script.push({ name: 'set_schedule_alarm', args: { schedule: '주간 매출 정리', level: 'info', ack: '주간 매출 정리 알림을 참고로 바꿀게요.' } })
  script.push({ name: 'schedule_task', args: { name: '주간 매출 정리', cron: '0 17 * * 5', prompt: '주간 매출을 정리해서 알려 주기', notify: 'always', alarm: 'info', ack: '매주 금요일 5시에 주간 매출을 정리해 참고로 남길게요.' } })
  await send(p, '매주 금요일 오후 5시에 주간 매출 정리해서 알려 주는데, 이건 참고로만 알려 줘')
  await expect(p.locator('[data-test="alarm-level-chip"][data-alarm="info"]').filter({ hasText: '주간 매출 정리' })).toBeVisible({ timeout: 30_000 })
  expect(routed.length - routedBefore, 'read twice: the second time with schedule_task alone').toBe(2)
  await expect.poll(async () => (await scheduleOf('주간 매출 정리'))?.state?.alarm, { timeout: 10_000 }).toBe('info')
  // nothing else changed: neither the task this conversation just set up nor the earlier one
  expect((await scheduleOf('서버 점검 2')).state?.alarm).toBe('strong')
  expect((await scheduleOf('서버 점검')).state?.alarm).toBe(before)
  // the first reading's 「바꿀게요」 is never said — the new task's own acknowledgement is
  await expect(p.locator('.row.r-agent').filter({ hasText: '주간 매출 정리 알림을 참고로 바꿀게요' })).toHaveCount(0)
  await expect(p.locator('.row.r-agent').filter({ hasText: '찾지 못했어요' })).toHaveCount(0)
  await p.screenshot({ path: path.join(SHOTS, 'nl-s-05-reread-new-task.png') })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-NL-S-06 라우터가 이미 있는 예약의 id 를 정확히 넣어도 — 곁의 판정이 「새 일」이면 바꾸지 않는다', async ({ browser }) => {
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id])
  const target = await scheduleOf('서버 점검')
  const before = target.state?.alarm
  const p = await page(browser, HY)
  await p.goto('/chat')
  // (a) the router names 「서버 점검」 by its exact id; the reading beside says new work; read again: a new task
  confirms.push('new')
  script.push({ name: 'set_schedule_alarm', args: { schedule: target.id, level: 'urgent', ack: 'Changing it to urgent.' } })
  script.push({ name: 'schedule_task', args: { name: 'Morning server check', cron: '0 9 * * *', prompt: 'check our server, alert if anything is wrong', notify: 'on_change', alarm: 'urgent', ack: "I'll check the server every morning at 9." } })
  await send(p, 'every morning at 9 check our server and alert me as urgent if anything is wrong')
  await expect(p.locator('[data-test="alarm-strong-chip"]').filter({ hasText: 'Morning server check' })).toBeVisible({ timeout: 30_000 })
  expect(confirmed.at(-1)).toBe('서버 점검')
  expect((await scheduleOf('서버 점검')).state?.alarm, 'the existing task is left as it was').toBe(before)
  await expect.poll(async () => (await scheduleOf('Morning server check'))?.state?.alarm, { timeout: 10_000 }).toBe('strong')
  await expect(p.locator('.row.r-agent').filter({ hasText: 'Changing it to urgent.' })).toHaveCount(0)
  // (b) the same, and the second reading sees no new task either: nothing changed, said so — no 「바꿀게요」 before it
  confirms.push('new')
  script.push({ name: 'set_schedule_alarm', args: { schedule: target.id, level: 'info', ack: '참고로 바꿀게요.' } })
  await send(p, '서버 쪽은 요즘 조용하네')
  await expect(p.locator('.row.r-agent').filter({ hasText: '확실하지 않아 아무것도 바꾸지 않았어요' })).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('.row.r-agent').filter({ hasText: '참고로 바꿀게요.' })).toHaveCount(0)
  expect((await scheduleOf('서버 점검')).state?.alarm).toBe(before)
  await p.screenshot({ path: path.join(SHOTS, 'nl-s-06-exact-id-not-changed.png') })
  expect(p.errors).toEqual([])
  await p.context().close()
})


// 같은 일을 하는 팀원과 정기 작업 결과를 나누고 구독하기 (change team-shared-jobs — spec shared-team-jobs). 서버의 규칙 · 권한은
// server/test/teamJobs.e2e.mjs 가 보고, 여기서는 사람이 누르는 길과 화면을 본다. 이 작업 트리의 BFF · Vite 에 대역 모델 · 에이전트를 붙인다.
//   F-TJ-01 PC 1280 · 윤가람: 예약 목록의 작업 → 「공유하기」 → 공유되는 것 · 공유되지 않는 것을 읽고 공유 → 팀 화면 위쪽에 카드. 메일 작업은 까닭이 보인다
//   F-TJ-02 한나래(같은 팀): 팀 화면의 카드 → 내 비슷한 작업을 골라 「구독하고 내 작업 일시정지」 → 다음 실행의 결과가 홈 카드로 → 「결과 보기」가 자기 대화를 연다
//   F-TJ-03 한나래의 실행 주기 변경 요청 → 윤가람의 홈 카드 → 수락 → 두 사람 화면의 주기가 바뀐다 · 아낀 크레딧의 셈법
//   F-TJ-04 결과 아래 제안 카드: 공유 제안 → 카드에서 바로 공유 · 구독 제안 → 팀 화면의 그 작업 · 「다시 묻지 않기」
//   F-TJ-05 서다온(다른 팀): 팀 범위의 작업이 보이지 않고, 주소를 받아 열어도 없는 작업과 같은 글
//   F-TJ-06 휴대폰 390(밝은 · 밤 · 영어): 보드 · 자세히 · 공유 창이 옆으로 넘치지 않는다
//   F-TJ-07 구독자가 있는 작업의 일시정지는 먼저 묻고, 구독 끊기는 멈춘 내 작업을 다시 시작하고, 공유 그만두기는 카드를 없앤다
// 실행: cd e2e && npx playwright test tests/feature/team-shared-jobs.spec.js --project=feature   (시험용 DB 의 PRO_* 를 환경에 두고)
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, freePort, REPO, waitFor } from '../../lib/localStack.js'
import { startFakes, envFor, seedOrg, wipe, PEOPLE, mail } from '../../../server/test/fixtures/teamJobsWorld.mjs'

const TENANT = 'team-jobs-ui', SECRET = crypto.randomBytes(16).toString('hex')
const SHOTS = path.join(REPO, 'openspec/specs/shared-team-jobs/e2e/results')
const PC = { viewport: { width: 1280, height: 800 } }, PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
let S, F, U = {}
const sch = {}

test.describe.configure({ mode: 'serial', timeout: 180_000 })
test.beforeAll(async () => {
  test.setTimeout(180_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const ports = { llmPort: freePort(9640), agentPort: freePort(9660) }
  F = await startFakes(ports)
  S = await startStack({ tenant: TENANT, env: { ...envFor(ports), PRO_CRON_SECRET: SECRET } })
  for (const p of PEOPLE) U[p.key] = await S.person(mail(p.key), p.name)
  const ids = Object.fromEntries(PEOPLE.map((p) => [p.key, U[p.key].id]))
  await wipe(S.q, [TENANT], Object.values(ids))
  await seedOrg(S.q, TENANT, ids)
  const add = async (key, who, name, prompt, cron = '0 8 * * *') => {
    const { thread } = await S.api(U[who].token, '/threads/main').catch(() => ({}))
    const id = thread?.id || (await S.q(`select id from pro_threads where user_id = $1 and kind = 'main' limit 1`, [U[who].id]))[0]?.id
    sch[key] = (await S.q(`insert into pro_schedules (user_id, name, cron, prompt, thread_id, notify, state, params, tenant_id) values ($1,$2,$3,$4,$5,'on_change','{}','{}',$6) returning id`, [U[who].id, name, cron, prompt, id, TENANT]))[0].id
  }
  await add('chart', 'garam', '아침 음원 순위', '음원 순위 사이트에서 어제 많이 들은 곡 다섯 개를 적어 줘')
  await add('mail', 'garam', '받은 메일 정리', '받은 메일을 읽고 답할 것을 골라 줘', '0 9 * * 1-5')
  await add('mine', 'narae', '음원 순위 보기', '음원 순위를 알려 줘', '30 8 * * *')
  await add('fxA', 'narae', '환율 확인', '오늘 환율을 정리해 줘', '0 9 * * 1-5')
  await add('fxB', 'garam', '아침 환율', '환율을 알려 줘', '0 8 * * 1-5')
  F.agent.on('음원 순위', { text: '어제 많이 들은 곡이에요.\n\n| 순위 | 곡 | 변화 |\n|---|---|---|\n| 1 | 새벽 산책 | ▲ 2 |\n| 2 | 파란 우산 | – |\n| 3 | 늦은 편지 | ▼ 1 |\n\n「새벽 산책」이 처음으로 1위에 올랐어요.' })
  F.agent.on('환율', { text: '달러 1,382원, 엔 905원이에요. 어제보다 달러가 4원 내렸어요.' })
})
test.afterAll(async () => {
  if (S) { await wipe(S.q, [TENANT], Object.values(U).map((u) => u.id)).catch((e) => console.warn(e.message)); fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join('')); await S.stop() }
  await F?.stop()
})

async function open(browser, who, opts = PC, { theme = 'light', lang = 'ko' } = {}) {
  await S.api(who.token, '/me/lang', { method: 'PUT', body: { lang } }).catch(() => {})
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: lang === 'en' ? 'en-US' : 'ko-KR' })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  const go = p.goto.bind(p)
  p.goto = async (u, o) => { const r = await go(u, o); await expect(p.locator('html')).toHaveAttribute('data-theme', theme, { timeout: 20_000 }); return r }
  return p
}
const done = async (p) => { expect(p.errors).toEqual([]); await p.context().close() }
const shot = async (p, name) => {
  await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 2000))]))
  await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const noSideways = async (p, where) => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth), where).toBeLessThanOrEqual(1)
const id = (p, t) => p.getByTestId(t)
const shareOf = async (key) => (await S.q(`select id from pro_job_shares where schedule_id = $1 and state <> 'ended'`, [sch[key]]))[0]?.id
async function fire(key) {
  const count = async () => (await S.q(`select count(*)::int as n from pro_mission_runs where schedule_id = $1 and status <> 'running'`, [sch[key]]))[0].n
  const n = await count()
  await fetch(`http://127.0.0.1:${S.apiPort}/api/cron/fire`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: sch[key], secret: SECRET }) })
  await waitFor(async () => (await count()) > n, 30000, `run of ${key}`)
}
const subText = async (who, share) => waitFor(async () => (await S.q(`select m.id from pro_messages m join pro_threads t on t.id = m.thread_id where t.user_id = $1 and m.content->'subscription'->>'share' = $2`, [who.id, share])).length, 20000, 'delivered')

test('F-TJ-01 예약 목록에서 공유하면 팀 화면 위쪽에 보인다', async ({ browser }) => {
  const p = await open(browser, U.garam)
  await p.goto(`/settings/schedules?open=${sch.mail}`)
  await expect(id(p, 'mission-share')).toHaveAttribute('data-state', 'can')
  await id(p, 'mission-share-start').click()
  await id(p, 'share-submit').click()
  await expect(id(p, 'share-error')).toContainText('메일·일정 같은 개인 자료를 읽는 작업')
  await shot(p, '01-pc-refused')
  await p.goto(`/settings/schedules?open=${sch.chart}`)
  await id(p, 'mission-share-start').click()
  await expect(id(p, 'share-notice')).toContainText('에이전트에게 시킨 글')
  await expect(id(p, 'share-reach').locator('[data-reach=team]')).toHaveAttribute('aria-checked', 'true')
  await id(p, 'share-about').fill('어제 많이 들은 곡 다섯 개')
  await shot(p, '01-pc-share-sheet')
  await id(p, 'share-submit').click()
  await expect(id(p, 'mission-share')).toHaveAttribute('data-state', 'on')
  await id(p, 'mission-share').scrollIntoViewIfNeeded()
  await shot(p, '01-pc-shared')
  await id(p, 'mission-share-open').click()
  await expect(id(p, 'job-sheet')).toBeVisible()
  await expect(id(p, 'job-sheet')).toContainText('아직 구독한 사람이 없어요.')
  await id(p, 'job-close').click()
  await expect(id(p, 'job-card')).toHaveCount(1)
  await expect(id(p, 'job-card')).toContainText('매일 오전 8시')
  await done(p)
})

test('F-TJ-02 구독하면 다음 결과가 홈과 내 대화로 온다', async ({ browser }) => {
  const share = await shareOf('chart')
  await fire('chart')
  const p = await open(browser, U.narae)
  await p.goto('/team-activity')
  await expect(id(p, 'job-card')).toContainText('새벽 산책')
  await shot(p, '02-pc-board-before')
  await id(p, 'job-card').click()
  await expect(id(p, 'job-results')).toContainText('늦은 편지')
  await id(p, 'pause-mine').selectOption(sch.mine)
  await shot(p, '02-pc-subscribe')
  await id(p, 'subscribe').click()
  await expect(id(p, 'job-subscribed')).toBeVisible()
  await expect(id(p, 'job-note')).toContainText('구독했어요')
  expect((await S.q('select paused from pro_schedules where id = $1', [sch.mine]))[0].paused).toBe(true)
  await fire('chart'); await subText(U.narae, share)
  await p.goto('/')
  const card = p.locator('[data-test=notice-card]').filter({ hasText: '아침 음원 순위' })
  await expect(card).toBeVisible()
  await expect(card).not.toContainText('|')
  await shot(p, '02-pc-home')
  await card.getByRole('button', { name: '결과 보기' }).click()
  await expect(p).toHaveURL(/\/chat\/c\/sub-/)
  await expect(id(p, 'sub-tag').first()).toContainText('윤가람님이 공유')
  await expect(p.locator('table')).toContainText('새벽 산책')
  await shot(p, '02-pc-chat')
  await id(p, 'sub-manage').first().click()
  await expect(id(p, 'job-sheet')).toHaveAttribute('data-job', share)
  await done(p)
})

test('F-TJ-03 실행 주기 변경은 요청하고, 제공자가 수락하면 바뀐다', async ({ browser }) => {
  const share = await shareOf('chart')
  const n = await open(browser, U.narae)
  await n.goto(`/team-activity?job=${share}`)
  await id(n, 'ask-interval').click()
  await id(n, 'ask-preset').selectOption('twice')
  await id(n, 'ask-time').fill('08:00')
  await expect(id(n, 'ask-preview')).toContainText('오전 8시, 오후 8시')
  await shot(n, '03-pc-ask')
  await id(n, 'ask-send').click()
  await expect(id(n, 'my-ask')).toBeVisible()
  // (아낀 횟수: 멈춘 내 작업이 그사이 한 번 돌았을 만큼 시간이 지났다)
  await S.q(`update pro_job_subs set created_at = now() - interval '2 days' where share_id = $1`, [share]); await fire('chart')
  await waitFor(async () => (await S.q('select 1 from pro_job_deliveries where share_id = $1 and saved', [share])).length, 20000, 'saved')
  await S.q('update pro_job_deliveries set cost_usd = 0.42 where share_id = $1 and saved', [share])
  const g = await open(browser, U.garam)
  await g.goto('/')
  const card = g.locator('[data-test=notice-card]').filter({ hasText: '실행 주기 변경 요청' })
  await expect(card).toBeVisible()
  await shot(g, '03-pc-home-ask')
  await card.getByRole('button', { name: '요청 보기' }).click()
  await expect(id(g, 'ask-row')).toContainText('한나래님이 실행 주기를 바꿔 달라고 요청했어요.')
  await shot(g, '03-pc-answer')
  await id(g, 'ask-accept').click()
  await expect(id(g, 'job-cron')).toContainText('매일 오전 8시, 오후 8시')
  await id(g, 'job-close').click()
  await expect(id(g, 'give-saved')).toHaveText('1회')
  await expect(id(g, 'give-credits')).not.toHaveText('–')
  await id(g, 'give-how').click()
  await expect(id(g, 'give-how-text')).toContainText('추정')
  await shot(g, '03-pc-board')
  await expect(id(n, 'job-cron')).toContainText('매일 오전 8시, 오후 8시')
  await done(n); await done(g)
})

test('F-TJ-04 비슷한 작업 제안을 결과 아래에서 바로 받는다', async ({ browser }) => {
  const { scheduleConversationId } = await import('../../../server/lib/ownConversations.js')
  await S.q(`insert into pro_context_shares (tenant_id, user_id, conversation_id, visibility, reach) values ($1, $2, $3, 'listed', 'team')`, [TENANT, U.garam.id, scheduleConversationId(sch.fxB)])
  await fire('fxB'); await fire('fxA')
  const offer = await waitFor(async () => (await S.q('select * from pro_job_offers where user_id = $1 and schedule_id = $2', [U.narae.id, sch.fxA]))[0], 20000, 'offer')
  expect(offer.kind).toBe('share')
  const [run] = await S.q(`select m.content->'context'->>'conversationId' as conv from pro_messages m join pro_threads t on t.id = m.thread_id where t.user_id = $1 and m.kind = 'job_offer'`, [U.narae.id])
  const p = await open(browser, U.narae)
  await p.goto(`/chat/c/${run.conv}`)
  const card = id(p, 'job-offer').last()
  await expect(card).toContainText('윤가람')
  await card.scrollIntoViewIfNeeded()
  await shot(p, '04-pc-offer-share')
  await id(p, 'job-offer-share').click()
  await id(p, 'share-submit').click()
  await expect(card).toHaveAttribute('data-state', 'done')
  // 이제 윤가람의 다음 실행에는 구독 제안이 온다
  await fire('fxB')
  await waitFor(async () => (await S.q(`select 1 from pro_job_offers where user_id = $1 and kind = 'subscribe'`, [U.garam.id])).length, 20000, 'subscribe offer')
  const g = await open(browser, U.garam)
  await g.goto('/team-activity')
  const o = id(g, 'offer').filter({ hasText: '아침 환율' })
  await expect(o).toHaveAttribute('data-kind', 'subscribe')
  await shot(g, '04-pc-board-offer')
  await o.getByTestId('offer-subscribe').click()
  await expect(id(g, 'subscribe-box')).toBeVisible()
  await expect(id(g, 'pause-mine').locator('optgroup').first()).toHaveAttribute('label', '비슷한 내 작업')
  await id(g, 'job-close').click()
  await o.getByTestId('offer-dismiss').click()
  await expect(o).toHaveCount(0)
  await g.reload(); await expect(id(g, 'job-cards')).toBeVisible(); await expect(id(g, 'offer')).toHaveCount(0)
  await done(p); await done(g)
})

test('F-TJ-05 다른 팀 사람에게는 있다는 것도 보이지 않는다', async ({ browser }) => {
  const share = await shareOf('chart')
  const p = await open(browser, U.daon)
  await p.goto('/team-activity?scope=company')
  await expect(id(p, 'team-board')).toBeVisible()
  await expect(id(p, 'job-card')).toHaveCount(0)
  await expect(p.locator('body')).not.toContainText('아침 음원 순위')
  const says = []
  for (const x of [share, crypto.randomUUID()]) { await p.goto(`/team-activity?job=${x}`); says.push(await id(p, 'job-gone').innerText()) }
  expect(says[0]).toBe(says[1])
  await shot(p, '05-pc-other-team')
  await done(p)
})

test('F-TJ-06 휴대폰 390: 밝은 화면 · 밤 · 영어', async ({ browser }) => {
  const share = await shareOf('chart')
  for (const [tag, opt] of [['day', {}], ['night', { theme: 'dark' }], ['en', { lang: 'en' }]]) {
    const p = await open(browser, U.narae, PHONE, opt)
    await p.goto('/team-activity')
    await expect(id(p, 'job-card').first()).toBeVisible()
    await noSideways(p, `board ${tag}`); await shot(p, `06-phone-${tag}-board`)
    if (tag === 'en') { const t = await id(p, 'team-board').innerText(); expect(t).toContain('Shared tasks'); expect(t).not.toMatch(/구독|공유|크레딧/) }
    await id(p, 'job-card').filter({ hasText: '아침 음원 순위' }).click()
    await id(p, 'ask-interval').click()
    await noSideways(p, `sheet ${tag}`); await shot(p, `06-phone-${tag}-sheet`)
    await p.goto(`/settings/schedules?open=${sch.mine}`)
    await id(p, 'mission-share').scrollIntoViewIfNeeded()
    await noSideways(p, `schedule ${tag}`)
    await done(p)
  }
  const g = await open(browser, U.garam, PHONE)
  await g.goto(`/settings/schedules?open=${sch.fxB}`)
  await id(g, 'mission-share-start').click()
  await expect(id(g, 'share-submit')).toBeEnabled()
  await noSideways(g, 'share sheet'); await shot(g, '06-phone-day-share')
  const h = await open(browser, U.narae, PHONE)
  await h.goto('/'); await expect(h.locator('[data-test=notice-card]').first()).toBeVisible(); await shot(h, '06-phone-day-home')
  await done(g); await done(h)
  expect(share).toBeTruthy()
})

test('F-TJ-07 멈추기 · 끊기 · 그만두기', async ({ browser }) => {
  const share = await shareOf('chart')
  const g = await open(browser, U.garam)
  await g.goto(`/settings/schedules?open=${sch.chart}`)
  await expect(id(g, 'mission-share-subs')).toHaveText('1명')
  await id(g, 'mission-pause').click()
  await expect(id(g, 'mission-ask')).toContainText('구독자 1명에게 알림이 가요.')
  await shot(g, '07-pc-pause-ask')
  await id(g, 'mission-ask-yes').click()
  const n = await open(browser, U.narae)
  await n.goto('/team-activity')
  await expect(id(n, 'waiting')).toContainText('음원 순위 보기')
  await shot(n, '07-pc-waiting')
  await n.goto(`/team-activity?job=${share}`)
  await id(n, 'unsubscribe').click()
  await expect(id(n, 'resume-mine')).toBeChecked()
  await shot(n, '07-pc-leave')
  await id(n, 'unsubscribe-yes').click()
  await expect(id(n, 'subscribe-box')).toBeVisible()
  expect((await S.q('select paused from pro_schedules where id = $1', [sch.mine]))[0].paused).toBe(false)
  await g.goto(`/team-activity?job=${share}`)
  await id(g, 'end-share').click()
  await expect(id(g, 'end-confirm')).toContainText('공유를 그만둘까요?')
  await id(g, 'end-yes').click()
  await expect(id(g, 'job-card').filter({ hasText: '아침 음원 순위' })).toHaveCount(0)
  await done(n); await done(g)
})

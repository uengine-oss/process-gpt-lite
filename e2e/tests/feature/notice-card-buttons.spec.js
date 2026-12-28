// Home 알림 카드의 단추 — 카드 종류마다 나오는 단추 전부를 센다 (change notice-card-open-button, 스펙 context-app-links
// 「가는 곳이 있는 약속에는 「길 안내」가 있다」). 「길 안내」가 단추를 가르는 조건 사이에 끼어, 약속 하나를 가리키는 알림에서 「열기」 · 「받음」이
// 사라지고 참고 요청 · 초대 카드에는 일반 「열기」가 덤으로 나왔다(2026-12-28).
//   F-NCB-01 휴대폰 390 · Android 앱: 약속(장소 · 온라인 · 아주 긴급 · 한 메시지에 둘), 출장 준비, 참고 요청, 초대, 자리 비움, 일반 · 아주 긴급 알림
//   F-NCB-02 휴대폰 390 밝은 · 밤: 「길 안내」 · 「받음」 · 「열기」가 카드 안에 있고 서로 겹치지 않음 — 앱 고르기를 펼쳐도
//   F-NCB-03 출장 준비 알림의 「열기」 → Home 의 그 「출장 준비」 카드가 화면 안에, 알림 카드는 사라짐
// 자기 스택(lib/localStack.js — 회사 notice-buttons-ui, BFF 9043 · Vite 5443 부터 빈 포트, PRO_BACKGROUND=0). 알림 행은 시험이 직접 넣는다.
// 장소는 그 사람의 답(POST /api/agenda/:id/place)으로 정해 모델을 부르지 않는다. 사람 · 회사는 지어낸 것이다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run notice-buttons -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/notice-card-buttons.spec.js
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.use({ channel: 'chromium' })
const SHOTS = path.join(REPO, 'openspec/specs/context-app-links/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'notice-buttons-ui'
const at = (days, hh) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10) + `T${hh}:00+09:00`

let S, HY, SY, ROOM, TRIP
const AWAY = crypto.randomUUID()
const NOTES = {} // title → {type, url, level}
// each notice's title → every button its card has, besides 「닫기」 (in the order shown)
const CARDS = {
  '1시간 뒤 · 시니어그룹 모임': ['길 안내', '열기'],
  '1시간 뒤 · 주간 회의': ['열기'], // online: nowhere to go
  '오늘 오후 12:00 · 점심': ['열기'], // two plans agreed in one message: which one is not known
  '지금 출발 · 현장 점검': ['길 안내', '받음', '열기'], // urgent
  '출장 준비 · 리더십 특강': ['길 안내', '열기'],
  '참고 요청 · 김서연 · 「가격 협상」 원문': ['거절', '허락'],
  '김서연 님이 프로젝트 「가을 제안」에 초대했어요': ['수락', '거절'],
  '자리 비운 동안 대신 답한 것 1건': ['열기', '정정 보내기'], // the answer's own two
  '아침 일정 요약': ['열기'],
  '결제 실패 급증': ['받음', '열기'],
}

test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 9043, webFrom: Number(process.env.RT_WEB_FROM) || 5443,
    env: { PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_ODDS_MODEL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
      PRO_JUDGE_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_AGENDA_ROOMS: '0', PRO_AGENDA_MAIL: '0' } })
  HY = await S.person(`pro-rt-${TENANT}-a@people-mail.test`, '정하윤')
  SY = await S.person(`pro-rt-${TENANT}-b@people-mail.test`, '김서연')
  for (const p of [HY, SY]) await S.join(p)
  await clean()
  for (const p of [HY, SY]) await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  ROOM = (await S.api(HY.token, '/team/threads', { method: 'POST', body: { members: [SY.id], title: '시니어그룹' } })).id

  const plan = async (msg, title, location, when, answer) => {
    const [r] = await S.q(`insert into pro_agenda_items (tenant_id, source_kind, room_id, message_ids, source, title, starts_at, tz, location, audience, participants)
                           values ($1,'room',$2,$3,$4,$5,$6,'Asia/Seoul',$7,'room',$8) returning id`,
    [TENANT, ROOM, [msg], { title: '시니어그룹' }, title, at(...when), location, [HY.id, SY.id]])
    await S.api(HY.token, `/agenda/${r.id}/place`, { method: 'POST', body: answer })
  }
  await plan('m-meet', '시니어그룹 모임', '강남역 스타벅스', [2, '15:00'], { query: '강남역 스타벅스' })
  await plan('m-zoom', '주간 회의', 'Zoom', [1, '10:00'], { none: true })
  await plan('m-site', '현장 점검', '역삼역', [3, '10:00'], { query: '역삼역' })
  await plan('m-two', '점심', '선릉역', [4, '12:00'], { query: '선릉역' })
  await plan('m-two', '저녁', '선릉역', [4, '19:00'], { query: '선릉역' })
  ;[{ id: TRIP }] = await S.q(`insert into pro_agenda_items (tenant_id, source_kind, mail_owner, mail_id, source, title, starts_at, tz, duration_min, location, audience, participants)
                               values ($1,'mail',$2,'mail-lecture',$3,'리더십 특강',$4,'Asia/Seoul',180,'대전 가람연수원 대강당','owner',$5) returning id`,
  [TENANT, HY.id, { subject: '12월 리더십 특강 요청', from: '문태오 <taeo.moon@garam-consulting.example>' }, at(5, '09:00'), [HY.id]])
  await S.api(HY.token, `/agenda/${TRIP}/place`, { method: 'POST', body: { query: '대전 가람연수원' } })
  await S.q(`insert into pro_agenda_trips (tenant_id, item_id, user_id, version, state, needs, odds, base) values ($1,$2,$3,1,'open',array['lodging','transport'],'{}'::jsonb,'Seoul, KR')`, [TENANT, TRIP, HY.id])

  const note = (type, title, url, level) => { NOTES[title] = { type, url, level } }
  note('agenda', '1시간 뒤 · 시니어그룹 모임', `/pro/team/${ROOM}/m-meet`)
  note('agenda', '1시간 뒤 · 주간 회의', `/pro/team/${ROOM}/m-zoom`)
  note('agenda', '오늘 오후 12:00 · 점심', `/pro/team/${ROOM}/m-two`)
  note('agenda', '지금 출발 · 현장 점검', `/pro/team/${ROOM}/m-site`, 'urgent')
  note('agenda_trip', '출장 준비 · 리더십 특강', `/pro/agenda/${TRIP}/trip`)
  note('mission', '아침 일정 요약', '/chat')
  note('mission', '결제 실패 급증', '/chat', 'urgent')
  // a teammate's request to read my conversation
  const [ask] = await S.q(`insert into pro_access_requests (tenant_id, requester, owner, conversation_id, target_title, depth, doing) values ($1,$2,$3,'nb-price','가격 협상','content','보고서 표') returning id`, [TENANT, SY.id, HY.id])
  note('context_access', '참고 요청 · 김서연 · 「가격 협상」 원문', `/pro/context-access/${ask.id}`)
  // an invitation into 김서연's project, sent as the app sends it
  const [prj] = await S.q(`insert into pro_threads (user_id, kind, title, conversation_id) values ($1,'project','가을 제안',$2) returning id`, [SY.id, `nb-${Date.now().toString(36)}`])
  await S.api(SY.token, `/threads/${prj.id}/members`, { method: 'POST', body: { userIds: [HY.id] } })
  const [inv] = await S.q(`select title, url from notifications where tenant_id=$1 and user_id=$2 and type='project_invite'`, [TENANT, HY.id])
  note('project_invite', inv.title, inv.url)
  // what my agent answered for me while I was away
  await S.q(`insert into pro_away_replies (tenant_id, owner_id, session, room_id, chat_uuid, asker_id, question, state, posted, reply, done_at) values ($1,$2,$3,$4,'m-ask',$5,'배포 언제예요?','answered',true,'금요일이에요.',now())`, [TENANT, HY.id, AWAY, ROOM, SY.id])
  note('away_back', '자리 비운 동안 대신 답한 것 1건', `/pro/away/${AWAY}`)
})
// the person's notices are these (Home shows the newest six)
async function put(titles) {
  await S.q('delete from notifications where tenant_id=$1 and user_id=$2', [TENANT, HY.id])
  for (const title of titles) {
    const id = crypto.randomUUID(), { type, url, level } = NOTES[title]
    if (level) await S.q('insert into pro_notice_levels (notification_id, tenant_id, level) values ($1,$2,$3)', [id, TENANT, level])
    await S.q('insert into notifications (id, user_id, title, type, description, url, tenant_id) values ($1,$2,$3,$4,$5,$6,$7)', [id, HY.id, title, type, '시험 알림', url, TENANT])
  }
}
async function clean() {
  const ids = [HY, SY].filter(Boolean).map((p) => p.id)
  for (const sql of ['delete from pro_notice_levels where tenant_id=$1', 'delete from notifications where tenant_id=$1', 'delete from pro_agenda_trips where tenant_id=$1', 'delete from pro_agenda_items where tenant_id=$1',
    'delete from pro_away_replies where tenant_id=$1', 'delete from pro_access_requests where tenant_id=$1', 'delete from pro_project_members where tenant_id=$1', 'delete from chats where tenant_id=$1',
    'delete from pro_chat_reads where room_id in (select id from chat_rooms where tenant_id=$1)', 'delete from chat_rooms where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [ids]).catch(() => {})
  await S.q(`delete from pro_threads where kind='project' and user_id = any($1::uuid[])`, [ids]).catch(() => {})
}
test.afterAll(async () => {
  if (!S) return
  await clean()
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

// Home on the phone, in the Android app (a stand-in for its bridge: 네이버 지도 is on this phone)
async function home(browser, titles, theme = 'light') {
  await put(titles)
  const ctx = await browser.newContext({ ...PHONE, locale: 'ko-KR', baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    window.AndroidBridge = {
      getAppVersion: () => '0.3.0', getServerUrl: () => location.origin, getFcmToken: () => '',
      raiseAlarm: () => 'bad', takeAcked: () => '[]', alarmSupport: () => '{}', openAlarmSettings: () => {},
      navApps: () => JSON.stringify(['naver', 'kakaomap', 'system'].map((id) => ({ id, installed: id !== 'kakaomap' }))),
      openNav: () => 'opened', openNavStore: () => 'opened',
    }
  }, [JSON.stringify(HY.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat', { timeout: 120_000 })
  await p.locator('.seg button').filter({ hasText: '홈' }).click({ timeout: 60_000 })
  for (const t of titles) await expect(cardOf(p, t), t).toHaveCount(1, { timeout: 30_000 })
  return p
}
const cardOf = (p, title) => p.locator('[data-test="notice-card"]').filter({ has: p.locator('.title', { hasText: title }) })
const softly = expect.configure({ soft: true })
const shot = async (card, name) => {
  // (the middle of the screen: clear of the tabs above and the composer below)
  await card.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await card.page().waitForTimeout(300)
  await card.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const buttonsOf = (card) => card.locator('button:visible:not([data-test="notice-close"])').evaluateAll((bs) => bs.map((b) => b.textContent.trim()))

test('F-NCB-01 카드 종류마다 제 단추가 모두, 제 단추만 나온다', async ({ browser }) => {
  const all = Object.keys(CARDS)
  for (const titles of [all.slice(0, 5), all.slice(5)]) {
    const p = await home(browser, titles)
    for (const title of titles) await softly.poll(() => buttonsOf(cardOf(p, title)), { message: title, timeout: 10_000 }).toEqual(CARDS[title])
    for (const [name, title] of [['access', '참고 요청'], ['invite', '초대했어요'], ['away', '대신 답한 것']]) {
      if (await cardOf(p, title).count()) await shot(cardOf(p, title), `f-ncb-01-${name}`)
    }
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

for (const theme of ['light', 'dark']) {
  test(`F-NCB-02 390 ${theme}: 「길 안내」 · 「받음」 · 「열기」가 겹치거나 잘리지 않는다`, async ({ browser }) => {
    const cards = { plan: '1시간 뒤 · 시니어그룹 모임', urgent: '지금 출발 · 현장 점검', trip: '출장 준비 · 리더십 특강' }
    const p = await home(browser, Object.values(cards), theme)
    for (const [name, title] of Object.entries(cards)) {
      const card = cardOf(p, title)
      await expect(card.getByRole('button', { name: '열기', exact: true })).toBeVisible()
      await fits(card)
      await shot(card, `f-ncb-02-${name}-${theme}`)
    }
    // 「어느 앱으로 열까요?」 open in the card: 「열기」 moves down, still whole
    const card = cardOf(p, '지금 출발 · 현장 점검')
    await card.locator('[data-test="place-go"]').click()
    await expect(card.locator('[data-test="place-pick"]')).toBeVisible()
    await fits(card)
    await shot(card, `f-ncb-02-pick-${theme}`)
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}
// every button of the card lies inside the card (and the 390 screen), and no two of them overlap
async function fits(card) {
  const { box, bs } = await card.evaluate((el) => {
    const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, name: e.textContent.trim(), cut: e.scrollWidth > e.clientWidth + 1 } }
    return { box: r(el), bs: [...el.querySelectorAll('button')].map(r) }
  })
  for (const b of bs) {
    expect(b.l >= Math.max(0, box.l) && b.r <= Math.min(390, box.r) && b.t >= box.t && b.b <= box.b && !b.cut, `「${b.name}」 is whole inside the card`).toBe(true)
  }
  for (const [i, a] of bs.entries()) for (const b of bs.slice(i + 1)) expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, `「${a.name}」 · 「${b.name}」 overlap`).toBe(false)
}

test('F-NCB-03 출장 준비 알림의 「열기」 → 그 「출장 준비」 카드', async ({ browser }) => {
  const p = await home(browser, ['출장 준비 · 리더십 특강'])
  await cardOf(p, '출장 준비 · 리더십 특강').getByRole('button', { name: '열기', exact: true }).click()
  await expect(cardOf(p, '출장 준비 · 리더십 특강')).toHaveCount(0)
  await expect(p.locator('[data-test="trip-card"], section.trip').first()).toBeInViewport()
  expect(p.errors).toEqual([])
  await p.context().close()
})

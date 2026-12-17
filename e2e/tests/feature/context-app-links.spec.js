// 길 안내(2026-12-16 요청: 「모바일앱에서 ㅡ 일단 안드로이드 ㅡ 출장지라던가 미리 예측된 일들이 있다면 알려진 국내 네비 앱으로 바로 연결하는 링크를
// 만들어준다던가」, change android-context-app-links — 스펙 specs/context-app-links · android-app). 지어낸 사람: 정하윤 · 김서연(「시니어그룹」 방).
//   F-PL-01 PC 1280: 장소가 분명한 약속은 「지도에서 보기」 → 새 창 카카오 지도 웹 검색, 온라인 약속은 단추 없음, 「본사 7층 대회의실」은 먼저
//           「어디로 안내할까요?」(장소 글 채움) → 고친 곳으로 열고 나에게만 기억(김서연은 여전히 묻기) — 판단은 Home 을 연 뒤 뒤에서(가짜 모델의 첫 글자 확률)
//   F-PL-02 휴대폰 390 · Android 앱(다리): 「길 안내」 → 「어느 앱으로 열까요?」(이 휴대폰에 있는 앱 · 없는 앱은 「설치」) → 네이버 지도 + 「다음부터
//           이 앱으로」 → 다리에 앱 id 와 검색어만, 길 안내 앱이 저장되고 다음엔 바로
//   F-PL-03 휴대폰 390 밤 · 설정 › 계정 › 연결 「길 안내 앱」을 카카오맵으로(약속 알림 설정은 그대로) → 이 휴대폰에 없음 → 「설치」 · 「다른 앱으로」 · 「웹 지도로」
//   F-PL-04 알림 카드 · 출장 준비 카드의 「길 안내」 — 약속 알림이 가리키는 약속이 하나일 때만(한 메시지에 약속 둘이면 알림 카드에는 없음)
//   F-PL-05 영어 화면(390 밤): 「Directions」 · 「Where to?」, 장소 글은 번역하지 않음
// 자기 스택(lib/localStack.js — 회사 place-ui, BFF 9003 · Vite 5403 부터 빈 포트, PRO_BACKGROUND=0), 가짜 모델(이 파일 — 장소 판단의 첫 글자 확률),
// Android 앱의 다리는 이 파일의 가짜(window.AndroidBridge — 실제 앱 · 실제 지도 앱은 에뮬레이터 AN-E). 실제 메일 · 실제 모델 없음.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/context-app-links.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO, waitFor } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
test.use({ channel: 'chromium' })
const SHOTS = path.join(REPO, 'openspec/changes/android-context-app-links/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const DESK = { viewport: { width: 1280, height: 800 } }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'place-ui'
const at = (days, hh) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10) + `T${hh}:00+09:00`

// ---- the fake model: the place judgment's first-token odds (A 찾아 갈 곳 · B 가는 곳 없음 · C 어디인지 모름) ----
const calls = []
const ODDS = { '강남역 스타벅스': [0.91, 0.03, 0.06], 'Zoom': [0.04, 0.93, 0.03], '본사 7층 대회의실': [0.2, 0.05, 0.75], '대전 가람연수원 대강당': [0.86, 0.02, 0.12], '역삼역': [0.9, 0.04, 0.06], '선릉역': [0.9, 0.04, 0.06] }
async function startModel() {
  const srv = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      let b = {}
      try { b = JSON.parse(raw) } catch { /* none */ }
      const sys = String(b.messages?.[0]?.content || '')
      const json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
      if (b.max_tokens === 1 && b.logprobs && sys.includes('지도 앱')) {
        const where = (/곳: (.+)/.exec(sys) || [])[1]?.trim() || ''
        const ps = ODDS[where] || [0.3, 0.3, 0.4]
        calls.push({ kind: 'place', where })
        return json({ choices: [{ message: { content: 'A' }, logprobs: { content: [{ token: 'A', top_logprobs: ps.map((p, i) => ({ token: 'ABC'[i], logprob: Math.log(p) })) }] } }] })
      }
      calls.push({ kind: 'other', sys: sys.slice(0, 60) })
      // (any other first-token reading gets odds too — a model that answers without them is taken as one that cannot, for a while)
      if (b.max_tokens === 1 && b.logprobs) return json({ choices: [{ message: { content: 'B' }, logprobs: { content: [{ token: 'B', top_logprobs: [{ token: 'A', logprob: Math.log(0.05) }, { token: 'B', logprob: Math.log(0.95) }] }] } }] })
      json({ choices: [{ message: { role: 'assistant', content: '{}' }, finish_reason: 'stop' }] })
    })
  })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${srv.address().port}/v1`, close: () => new Promise((ok) => srv.close(ok)) }
}

let S, M, HY, SY, ROOM
const P = {} // the plans: name → id
test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  M = await startModel()
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 9003, webFrom: Number(process.env.RT_WEB_FROM) || 5403,
    env: { PRO_LLM_BASE_URL: M.url, PRO_LLM_API_KEY: 'test', PRO_LLM_ODDS_MODEL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '',
      PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_AGENDA_ROOMS: '0', PRO_AGENDA_MAIL: '0' } })
  HY = await S.person(`pro-rt-${TENANT}-a@people-mail.test`, '정하윤')
  SY = await S.person(`pro-rt-${TENANT}-b@people-mail.test`, '김서연')
  for (const p of [HY, SY]) await S.join(p)
  await clean()
  for (const p of [HY, SY]) await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  ROOM = (await S.api(HY.token, '/team/threads', { method: 'POST', body: { members: [SY.id], title: '시니어그룹' } })).id
  const room = async (name, title, location, when, { link = '', msg = `m-${name}` } = {}) => {
    const [r] = await S.q(`insert into pro_agenda_items (tenant_id, source_kind, room_id, message_ids, source, title, starts_at, tz, location, link, audience, participants)
                           values ($1,'room',$2,$3,$4,$5,$6,'Asia/Seoul',$7,$8,'room',$9) returning id`,
    [TENANT, ROOM, [msg], { title: '시니어그룹' }, title, at(...when), location, link, [HY.id, SY.id]])
    P[name] = r.id
  }
  await room('meet', '시니어그룹 모임', '강남역 스타벅스', [2, '15:00'], { msg: 'm-meet' })
  await room('zoom', '주간 회의', 'Zoom', [1, '10:00'], { link: 'https://zoom.example/j/1' })
  await room('hq', '분기 리뷰', '본사 7층 대회의실', [3, '10:00'])
  // two plans agreed in one message: a reminder of it cannot say which
  await room('two1', '점심', '역삼역', [4, '12:00'], { msg: 'm-two' })
  await room('two2', '저녁', '선릉역', [4, '19:00'], { msg: 'm-two' })
  // a mail's plan (정하윤's) with a 출장 준비 card
  const [t] = await S.q(`insert into pro_agenda_items (tenant_id, source_kind, mail_owner, mail_id, source, title, starts_at, tz, duration_min, location, audience, participants)
                         values ($1,'mail',$2,'mail-lecture',$3,'리더십 특강',$4,'Asia/Seoul',180,'대전 가람연수원 대강당','owner',$5) returning id`,
  [TENANT, HY.id, { subject: '12월 리더십 특강 요청', from: '문태오 <taeo.moon@garam-consulting.example>' }, at(5, '09:00'), [HY.id]])
  P.lecture = t.id
  await S.q(`insert into pro_agenda_trips (tenant_id, item_id, user_id, version, state, needs, odds, base) values ($1,$2,$3,1,'open',array['lodging','transport'],'{}'::jsonb,'Seoul, KR')`, [TENANT, t.id, HY.id])
  // (a busy machine: Vite compiles the app on its first page — once here, before the tests count their seconds; the place judgments are
  // started by this first Home too)
  const warm = await open(browser, SY, { opts: DESK })
  await warm.goto('/chat', { timeout: 300_000 })
  await warm.locator('textarea').first().waitFor({ timeout: 300_000 })
  await warm.context().close()
})
async function clean() {
  const ids = [HY, SY].filter(Boolean).map((p) => p.id)
  for (const sql of ['delete from notifications where tenant_id=$1', 'delete from pro_agenda_items where tenant_id=$1', 'delete from chats where tenant_id=$1',
    'delete from pro_chat_reads where room_id in (select id from chat_rooms where tenant_id=$1)', 'delete from chat_rooms where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
  await S.q('update pro_profile set agenda = null where user_id = any($1::uuid[])', [ids]).catch(() => {})
}
// (a failure: the server's last lines with it)
test.afterEach(async ({}, info) => { if (info.status !== info.expectedStatus && S) console.log(S.logs.join('').split('\n').filter((l) => /agenda|place|error|Error/.test(l)).slice(-30).join('\n')) })
test.afterAll(async () => {
  if (S) {
    await clean().catch(() => {})
    const ids = [HY, SY].filter(Boolean).map((p) => p.id)
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [ids]).catch(() => {})
    await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  await M?.close()
})

// a fake of the Android app's bridge (MainActivity.Bridge — the real one is checked on the emulator, AN-E): which map apps this phone has, and
// what the page asked it to open (window.__nav)
const BRIDGE = (installed) => {
  window.__nav = []
  window.AndroidBridge = {
    getAppVersion: () => '0.3.0', getServerUrl: () => location.origin, getFcmToken: () => '',
    raiseAlarm: () => 'bad', takeAcked: () => '[]', alarmSupport: () => '{}', openAlarmSettings: () => {},
    navApps: () => JSON.stringify(['naver', 'kakaomap', 'system'].map((id) => ({ id, installed: installed.includes(id) }))),
    openNav: (json) => { const a = JSON.parse(json); window.__nav.push(a); return installed.includes(a.app) ? 'opened' : 'missing' },
    openNavStore: (id) => { window.__nav.push({ store: id }); return 'opened' },
  }
}
async function open(browser, who, { opts = PHONE, theme = 'light', lang = 'ko', app = null } = {}) {
  const ctx = await browser.newContext({ ...opts, locale: lang === 'en' ? 'en-US' : 'ko-KR', baseURL: S.web })
  // (the map on the web is not fetched: its address is what is checked)
  await ctx.route(/map\.kakao\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>kakao map stand-in</title>' }))
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  if (app) await ctx.addInitScript(BRIDGE, app)
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
async function home(p, { phone = true } = {}) {
  const booted = p.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/api/agenda') && r.request().method() === 'GET', { timeout: 120000 }).catch(() => null)
  await p.goto('/chat', { timeout: 120000 })
  await booted
  if (phone) await p.locator('.seg button').filter({ hasText: /^(홈|Home)$/ }).click()
}
const item = (p, id) => p.locator(`[data-test="agenda-item"][data-id="${id}"]`)
const navOf = async (who, id) => (await S.api(who.token, '/agenda')).items.find((x) => x.id === id)?.nav ?? null

test('F-PL-01 PC: 「지도에서 보기」 · 온라인은 없음 · 어디인지 모르는 곳은 먼저 묻고 나에게만 기억', async ({ browser }) => {
  const p = await open(browser, HY, { opts: DESK })
  await home(p, { phone: false })
  // the judgments run after Home was answered: the cards change in place (agenda event)
  await waitFor(async () => calls.filter((c) => c.kind === 'place').length >= 4, 120000, 'the place judgments')
  await expect(item(p, P.meet).locator('[data-test="place"]')).toHaveAttribute('data-state', 'go', { timeout: 20000 })
  await expect(item(p, P.meet).locator('[data-test="place-go"]')).toHaveText('지도에서 보기')
  await expect(item(p, P.zoom).locator('[data-test="place"]')).toHaveCount(0)
  await expect(item(p, P.hq).locator('[data-test="place"]')).toHaveAttribute('data-state', 'ask')
  // one judgment per place, however many people see it
  expect(calls.filter((c) => c.kind === 'place' && c.where === '강남역 스타벅스').length).toBe(1)
  // go: a new window on Kakao's map, searched for the place's words
  const [w1] = await Promise.all([p.context().waitForEvent('page'), item(p, P.meet).locator('[data-test="place-go"]').click()])
  expect(w1.url()).toBe(`https://map.kakao.com/link/search/${encodeURIComponent('강남역 스타벅스')}`)
  await w1.close()
  // ask: the place's words filled in — nothing opens until I say
  await item(p, P.hq).locator('[data-test="place-go"]').click()
  await expect(item(p, P.hq).locator('[data-test="place-where"]')).toHaveValue('본사 7층 대회의실')
  expect(p.context().pages().length).toBe(1)
  await shot(p, 'f-pl-01-desk-ask')
  await item(p, P.hq).locator('[data-test="place-where"]').fill('판교 알파돔타워')
  const [w2] = await Promise.all([p.context().waitForEvent('page'), item(p, P.hq).locator('[data-test="place-here"]').click()])
  expect(w2.url()).toBe(`https://map.kakao.com/link/search/${encodeURIComponent('판교 알파돔타워')}`)
  await w2.close()
  await expect.poll(() => navOf(HY, P.hq), { timeout: 15000 }).toEqual({ state: 'go', query: '판교 알파돔타워', mine: true })
  expect(await navOf(SY, P.hq)).toEqual({ state: 'ask', query: '본사 7층 대회의실' })
  await expect(item(p, P.hq).locator('[data-test="place"]')).toHaveAttribute('data-state', 'go')
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-pl-01-desk')
  expect(p.errors).toEqual([])
})

test('F-PL-02 휴대폰 · Android 앱: 「어느 앱으로 열까요?」 → 네이버 지도 · 다음부터 이 앱으로 → 바로', async ({ browser }) => {
  const p = await open(browser, HY, { app: ['naver', 'system'] })
  await home(p)
  const b = item(p, P.meet).locator('[data-test="place-go"]')
  await expect(b).toHaveText('길 안내', { timeout: 20000 })
  await b.click()
  const sheet = item(p, P.meet).locator('[data-test="place-pick"]')
  await expect(sheet).toContainText('어느 앱으로 열까요?')
  await expect(sheet.locator('[data-test="place-app-naver"]')).toHaveText('네이버 지도')
  await expect(sheet.locator('[data-test="place-install-kakaomap"]')).toHaveText('설치')
  await expect(sheet.locator('[data-test="place-remember"]')).toBeChecked()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-pl-02-phone-pick')
  await sheet.locator('[data-test="place-app-naver"]').click()
  // the page hands the app the app's id and the words — nothing else
  expect(await p.evaluate(() => window.__nav)).toEqual([{ app: 'naver', query: '강남역 스타벅스' }])
  await expect.poll(async () => (await S.api(HY.token, '/agenda/prefs')).nav, { timeout: 10000 }).toBe('naver')
  // the next press: no sheet
  await b.click()
  await expect(item(p, P.meet).locator('[data-test="place-pick"]')).toHaveCount(0)
  expect((await p.evaluate(() => window.__nav)).length).toBe(2)
  await shot(p, 'f-pl-02-phone')
  expect(p.errors).toEqual([])
})

test('F-PL-03 밤 · 설정에서 카카오맵으로(약속 알림은 그대로) → 이 휴대폰에 없음 → 설치 · 다른 앱으로 · 웹 지도로', async ({ browser }) => {
  const before = await S.api(HY.token, '/agenda/prefs')
  const p = await open(browser, HY, { theme: 'dark', app: ['naver', 'system'] })
  const booted = p.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/api/agenda/prefs'), { timeout: 45000 }).catch(() => null)
  await p.goto('/settings/accounts')
  await booted
  const row = p.locator('[data-test="agenda-nav"]')
  await expect(row).toBeVisible({ timeout: 20000 })
  await row.locator('select').selectOption('kakaomap')
  await expect.poll(async () => (await S.api(HY.token, '/agenda/prefs')).nav, { timeout: 10000 }).toBe('kakaomap')
  const after = await S.api(HY.token, '/agenda/prefs')
  expect([after.on, after.leadMin]).toEqual([before.on, before.leadMin])
  await row.scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-pl-03-phone-dark-settings')
  await home(p)
  await item(p, P.meet).locator('[data-test="place-go"]').click()
  const miss = item(p, P.meet).locator('[data-test="place-missing"]')
  await expect(miss).toContainText('카카오맵이 이 휴대폰에 없어요')
  await expect(miss.locator('[data-test="place-other"]')).toHaveText('다른 앱으로')
  await expect(miss.locator('[data-test="place-web"]')).toHaveText('웹 지도로')
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-pl-03-phone-dark-missing')
  await miss.locator('[data-test="place-store"]').click()
  expect((await p.evaluate(() => window.__nav)).at(-1)).toEqual({ store: 'kakaomap' })
  const [w] = await Promise.all([p.context().waitForEvent('page'), miss.locator('[data-test="place-web"]').click()])
  expect(w.url()).toBe(`https://map.kakao.com/link/search/${encodeURIComponent('강남역 스타벅스')}`)
  await w.close()
  expect(p.errors).toEqual([])
})

test('F-PL-04 알림 카드 · 출장 준비 카드의 「길 안내」 — 약속이 하나로 정해질 때만', async ({ browser }) => {
  const note = (title, url, type = 'agenda') => S.q(`insert into notifications (id, user_id, title, type, description, url, tenant_id) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)`,
    [HY.id, title, type, `${title} — 시험 알림`, url, TENANT])
  await note('1시간 뒤 · 시니어그룹 모임', `/pro/team/${ROOM}/m-meet`)
  await note('오늘 오후 12:00 · 점심', `/pro/team/${ROOM}/m-two`)
  await note('출장 준비 · 리더십 특강', `/pro/agenda/${P.lecture}/trip`, 'agenda_trip')
  const p = await open(browser, HY, { app: ['naver', 'system'] })
  await home(p)
  const card = (t) => p.locator('[data-test="notice-card"]').filter({ hasText: t })
  await expect(card('1시간 뒤 · 시니어그룹 모임').locator('[data-test="place-go"]')).toHaveText('길 안내', { timeout: 20000 })
  await expect(card('오늘 오후 12:00 · 점심')).toBeVisible()
  await expect(card('오늘 오후 12:00 · 점심').locator('[data-test="place"]')).toHaveCount(0)
  await expect(card('출장 준비 · 리더십 특강').locator('[data-test="place-go"]')).toBeVisible()
  // the trip card has it too
  const trip = p.locator('[data-test="trip-card"], section.trip').first()
  await expect(trip.locator('[data-test="place-go"]')).toBeVisible()
  await card('1시간 뒤 · 시니어그룹 모임').scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-pl-04-phone-notices')
  await card('1시간 뒤 · 시니어그룹 모임').locator('[data-test="place-go"]').click()
  await trip.locator('[data-test="place-go"]').click()
  const asked = await p.evaluate(() => window.__nav.filter((a) => a.app))
  expect(asked.map((a) => a.query)).toEqual(['강남역 스타벅스', '대전 가람연수원 대강당'])
  await trip.scrollIntoViewIfNeeded()
  await shot(p, 'f-pl-04-phone-trip')
  expect(p.errors).toEqual([])
})

test('F-PL-05 영어 화면(390 밤): Directions · Where to? — 장소 글은 그대로', async ({ browser }) => {
  await S.api(SY.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  try {
    const p = await open(browser, SY, { theme: 'dark', lang: 'en', app: ['naver', 'system'] })
    await home(p)
    await expect(item(p, P.meet).locator('[data-test="place-go"]')).toHaveText('Directions', { timeout: 20000 })
    await item(p, P.hq).locator('[data-test="place-go"]').click()
    const ask = item(p, P.hq).locator('[data-test="place-ask"]')
    await expect(ask).toContainText('Where to?')
    await expect(ask.locator('[data-test="place-where"]')).toHaveValue('본사 7층 대회의실')
    await expect(ask.locator('[data-test="place-here"]')).toHaveText('Go here')
    expect(await noOverflow(p)).toBe(true)
    await shot(p, 'f-pl-05-phone-dark-en')
    expect(p.errors).toEqual([])
  } finally { await S.api(SY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
})

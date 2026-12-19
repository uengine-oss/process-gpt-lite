// 바로 길 안내(2026-12-19 대시보드 피드백 「티맵과 바로길안내도 진행해」, change android-nav-direct-route — 스펙 specs/context-app-links ·
// android-app). 사용자 결정: 회사마다 자기 키 · 처음 바로 길 안내를 쓸 때 한 번 알림(설정에서 끔) · 분명하면 바로, 애매하면 후보 3개 중 고르기(기억).
// 지어낸 사람: 정하윤(관리자) · 김서연(「시니어그룹」 방).
//   F-RT-01 PC 1280 · 관리자: 설정 › 시스템 설정 › 지도 키 — 카카오 REST · 티맵 키 저장 → 「저장됨」만 보이고 값은 다시 보이지 않음(화면 · 응답)
//   F-RT-02 휴대폰 390 · Android 앱 0.3.2(다리): 「길 안내」 → 「어느 앱으로 열까요?」에 티맵(키가 있는 앱만, 카카오내비는 없음) → 처음 한 번
//           「바로 길 안내」 알림 → 계속 → 카카오 검색(검색어 하나) · 모델 「1번이 맞다」 → 다리에 티맵 · 곳 이름 · 좌표 · 티맵 키
//   F-RT-03 휴대폰 390 밤: 「스타벅스」처럼 애매한 곳 → 「어느 곳인가요?」 후보 셋 → 고른 곳으로 열고 나에게만 기억(다음엔 바로, 김서연에게는 없음)
//   F-RT-04 끄기: 김서연은 알림에서 「끄고 검색으로 열기」 → 검색 열기(카카오에 보내지 않음), 설정 › 계정 › 연결 「바로 길 안내」 줄 · 다시 켬
//   F-RT-05 옛 앱(0.3.1 — openRoute 없음)은 검색 열기 그대로 · 영어 화면 「Which one is it?」(김서연도 고르기 — 같은 찾기 결과, 카카오에 다시 묻지 않음)
// 자기 스택(lib/localStack.js — 회사 route-ui, BFF 9013 · Vite 5413 부터 빈 포트, PRO_BACKGROUND=0), 가짜 카카오 로컬(이 파일 — 검색어마다 후보),
// 가짜 모델(이 파일 — 장소 판단과 「1번이 맞나」의 첫 글자 확률), Android 앱의 다리는 이 파일의 가짜(실제 앱 · 실제 지도 앱은 에뮬레이터 AN-E).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/nav-direct-route.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO, waitFor } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
test.use({ channel: 'chromium' })
const SHOTS = path.join(REPO, 'openspec/changes/android-nav-direct-route/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const DESK = { viewport: { width: 1280, height: 800 } }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'route-ui'
const KEY = 'kakaoRestE2eKey0000000000001'
const TMAP = 'tmapAppE2eKey0000000000002'
const at = (days, hh) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10) + `T${hh}:00+09:00`

// ---- the fake Kakao Local: candidates for each searched word, what it was asked ----
const asked = []
const D = (id, name, cat, addr, y, x) => ({ id: String(id), place_name: name, category_name: cat, road_address_name: addr, address_name: '', x: String(x), y: String(y) })
const PLACES = {
  '강남역 스타벅스': [D(1001, '스타벅스 강남역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 강남대로 390', 37.4979502, 127.0276368), D(1002, '스타벅스 강남R점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 강남대로 396', 37.4985, 127.0272)],
  '스타벅스': [D(2001, '스타벅스 역삼역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 테헤란로 211', 37.5006, 127.0366), D(2002, '스타벅스 선릉역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 테헤란로 340', 37.5045, 127.0489),
    D(2003, '스타벅스 강남역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 강남대로 390', 37.4979502, 127.0276368), D(2004, '스타벅스 신논현역점', '음식점 > 카페 > 커피전문점 > 스타벅스', '서울 강남구 강남대로 470', 37.5045, 127.0249)],
}
async function startKakao() {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    const q = u.searchParams.get('query') || ''
    asked.push({ q, auth: req.headers.authorization, keys: [...u.searchParams.keys()].sort().join(',') })
    res.writeHead(req.headers.authorization === `KakaoAK ${KEY}` ? 200 : 401, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ documents: PLACES[q] || [], meta: { total_count: (PLACES[q] || []).length } }))
  })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((ok) => srv.close(ok)) }
}

// ---- the fake model: the place judgment (A 찾아 갈 곳 · B 가는 곳 없음 · C 어디인지 모름) and 「1번이 맞나」 (A 첫 결과 · B 후보 중 · C 없음) ----
const calls = []
const PLACE_ODDS = { '강남역 스타벅스': [0.91, 0.03, 0.06], '스타벅스': [0.85, 0.03, 0.12], 'Zoom': [0.04, 0.93, 0.03] }
const ROUTE_ODDS = { '강남역 스타벅스': [0.9, 0.08, 0.02], '스타벅스': [0.15, 0.8, 0.05] }
async function startModel() {
  const srv = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      let b = {}
      try { b = JSON.parse(raw) } catch { /* none */ }
      const sys = String(b.messages?.[0]?.content || '')
      const json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
      const odds = (ps) => json({ choices: [{ message: { content: 'A' }, logprobs: { content: [{ token: 'A', top_logprobs: ps.map((p, i) => ({ token: 'ABC'[i], logprob: Math.log(p) })) }] } }] })
      if (b.max_tokens === 1 && b.logprobs && sys.includes('지도 검색 결과')) {
        const words = (/곳\(약속에 적힌 글\): (.+)/.exec(sys) || [])[1]?.trim() || ''
        calls.push({ kind: 'route', words, sys })
        return odds(ROUTE_ODDS[words] || [0.3, 0.4, 0.3])
      }
      if (b.max_tokens === 1 && b.logprobs && sys.includes('지도 앱')) {
        const where = (/곳: (.+)/.exec(sys) || [])[1]?.trim() || ''
        calls.push({ kind: 'place', where })
        return odds(PLACE_ODDS[where] || [0.3, 0.3, 0.4])
      }
      calls.push({ kind: 'other' })
      if (b.max_tokens === 1 && b.logprobs) return json({ choices: [{ message: { content: 'B' }, logprobs: { content: [{ token: 'B', top_logprobs: [{ token: 'A', logprob: Math.log(0.05) }, { token: 'B', logprob: Math.log(0.95) }] }] } }] })
      json({ choices: [{ message: { role: 'assistant', content: '{}' }, finish_reason: 'stop' }] })
    })
  })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${srv.address().port}/v1`, close: () => new Promise((ok) => srv.close(ok)) }
}

let S, M, K, HY, SY, ROOM
const P = {}
test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  M = await startModel()
  K = await startKakao()
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 9013, webFrom: Number(process.env.RT_WEB_FROM) || 5413,
    env: { PRO_LLM_BASE_URL: M.url, PRO_LLM_API_KEY: 'test', PRO_LLM_ODDS_MODEL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '',
      PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_AGENDA_ROOMS: '0', PRO_AGENDA_MAIL: '0', PRO_KAKAO_LOCAL_URL: K.url } })
  HY = await S.person(`pro-rt-${TENANT}-a@people-mail.test`, '정하윤')
  SY = await S.person(`pro-rt-${TENANT}-b@people-mail.test`, '김서연')
  for (const p of [HY, SY]) await S.join(p)
  await clean()
  // 정하윤 is the company's administrator (the map keys)
  await S.q('update users set is_admin = true where id=$1', [HY.id]).catch(() => {})
  for (const p of [HY, SY]) await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  ROOM = (await S.api(HY.token, '/team/threads', { method: 'POST', body: { members: [SY.id], title: '시니어그룹' } })).id
  const room = async (name, title, location, when, { link = '' } = {}) => {
    const [r] = await S.q(`insert into pro_agenda_items (tenant_id, source_kind, room_id, message_ids, source, title, starts_at, tz, location, link, audience, participants)
                           values ($1,'room',$2,$3,$4,$5,$6,'Asia/Seoul',$7,$8,'room',$9) returning id`,
    [TENANT, ROOM, [`m-${name}`], { title: '시니어그룹' }, title, at(...when), location, link, [HY.id, SY.id]])
    P[name] = r.id
  }
  await room('meet', '시니어그룹 모임', '강남역 스타벅스', [1, '15:00'])
  await room('coffee', '커피 미팅', '스타벅스', [2, '10:00'])
  await room('zoom', '주간 회의', 'Zoom', [3, '10:00'], { link: 'https://zoom.example/j/1' })
  const warm = await open(browser, SY, { opts: DESK })
  await warm.goto('/chat', { timeout: 300_000 })
  await warm.locator('textarea').first().waitFor({ timeout: 300_000 })
  await warm.context().close()
  await waitFor(async () => calls.filter((c) => c.kind === 'place').length >= 3, 120000, 'the place judgments')
})
async function clean() {
  const ids = [HY, SY].filter(Boolean).map((p) => p.id)
  for (const sql of ['delete from notifications where tenant_id=$1', 'delete from pro_agenda_items where tenant_id=$1', 'delete from chats where tenant_id=$1',
    'delete from pro_chat_reads where room_id in (select id from chat_rooms where tenant_id=$1)', 'delete from chat_rooms where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
  await S.q('update pro_profile set agenda = null where user_id = any($1::uuid[])', [ids]).catch(() => {})
}
test.afterEach(async ({}, info) => { if (info.status !== info.expectedStatus && S) console.log(S.logs.join('').split('\n').filter((l) => /agenda|route|place|error|Error/.test(l)).slice(-30).join('\n')) })
test.afterAll(async () => {
  if (S) {
    await clean().catch(() => {})
    const ids = [HY, SY].filter(Boolean).map((p) => p.id)
    await S.api(HY.token, '/agenda/map-keys/kakaoRest', { method: 'DELETE' }).catch(() => {})
    await S.api(HY.token, '/agenda/map-keys/tmap', { method: 'DELETE' }).catch(() => {})
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [ids]).catch(() => {})
    await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  await M?.close()
  await K?.close()
})

// a fake of the Android app's bridge: which apps this phone has, what the page asked it to open (window.__nav · window.__route).
// version: '0.3.2' has openRoute (바로 길 안내); '0.3.1' does not
const BRIDGE = ([installed, version]) => {
  window.__nav = []
  window.__route = []
  window.AndroidBridge = {
    getAppVersion: () => version, getServerUrl: () => location.origin, getFcmToken: () => '',
    raiseAlarm: () => 'bad', takeAcked: () => '[]', alarmSupport: () => '{}', openAlarmSettings: () => {},
    navApps: () => JSON.stringify(['naver', 'kakaomap', 'system', 'tmap', 'kakaonavi'].map((id) => ({ id, installed: installed.includes(id) }))),
    openNav: (json) => { const a = JSON.parse(json); window.__nav.push(a); return installed.includes(a.app) ? 'opened' : 'missing' },
    openNavStore: (id) => { window.__nav.push({ store: id }); return 'opened' },
    ...(version >= '0.3.2' ? { openRoute: (json) => { const a = JSON.parse(json); window.__route.push(a); return installed.includes(a.app) ? 'opened' : 'missing' }, navKeyHash: () => 'testKeyHashAbc=' } : {}),
  }
}
async function open(browser, who, { opts = PHONE, theme = 'light', lang = 'ko', app = null, version = '0.3.2' } = {}) {
  const ctx = await browser.newContext({ ...opts, locale: lang === 'en' ? 'en-US' : 'ko-KR', baseURL: S.web })
  await ctx.route(/map\.kakao\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>kakao map stand-in</title>' }))
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  if (app) await ctx.addInitScript(BRIDGE, [app, version])
  const p = await ctx.newPage()
  p.errors = []
  p.texts = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  // (every answer the page got — a key must never be in one but the 티맵 press's)
  p.on('response', async (r) => { if (new URL(r.url()).pathname.startsWith('/api/')) p.texts.push({ path: new URL(r.url()).pathname, body: await r.text().catch(() => '') }) })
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
const keyIn = (p, key) => p.texts.filter((t) => t.body.includes(key)).map((t) => t.path)

test('F-RT-01 PC · 관리자: 지도 키는 「저장됨」만 — 값은 다시 보이지 않는다', async ({ browser }) => {
  const p = await open(browser, HY, { opts: DESK })
  const booted = p.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/api/agenda/map-keys'), { timeout: 60000 }).catch(() => null)
  await p.goto('/settings/system')
  await booted
  const box = p.locator('[data-testid="map-keys-admin"]')
  await expect(box).toBeVisible({ timeout: 30000 })
  await expect(box.locator('[data-testid="map-keys-state"]')).toHaveText('카카오 REST API 키가 없어 장소 검색으로 열어요')
  await box.locator('[data-testid="map-key-kakaoRest-input"]').fill(KEY)
  await box.locator('[data-testid="map-key-tmap-input"]').fill(TMAP)
  await box.locator('[data-testid="map-keys-save"]').click()
  await expect(box.locator('[data-testid="map-key-kakaoRest-state"]')).toContainText('저장됨', { timeout: 15000 })
  await expect(box.locator('[data-testid="map-key-tmap-state"]')).toContainText('저장됨')
  await expect(box.locator('[data-testid="map-key-kakaoNative-state"]')).toHaveText('없음')
  await expect(box.locator('[data-testid="map-keys-state"]')).toHaveText('바로 길 안내를 쓰고 있어요')
  // write-only: the inputs empty, the page and its answers without the values
  await expect(box.locator('[data-testid="map-key-kakaoRest-input"]')).toHaveValue('')
  expect(await p.content()).not.toContain(KEY)
  expect(keyIn(p, KEY)).toEqual([])
  expect(keyIn(p, TMAP)).toEqual([])
  // 카카오내비's registration: the package name and the released app's key hash; a debug app's differs (shown inside that app)
  await expect(box.locator('[data-testid="map-key-register"]')).toContainText('org.uengine.pgptpro')
  await expect(box.locator('[data-testid="map-key-hash-release"]')).toHaveText('7WJRjZs46H47hzf4ak5KWjCjIek=')
  await expect(box.locator('[data-testid="map-key-hash-note"]')).toContainText('개발용(디버그) 앱은 키 해시가 달라요')
  await box.scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-rt-01-desk-keys')
  // a member is not an administrator: 403
  await expect(S.api(SY.token, '/agenda/map-keys')).rejects.toMatchObject({ status: 403 })
  await expect(S.api(SY.token, '/agenda/map-keys', { method: 'PUT', body: { kakaoRest: 'someoneElsesKey00000' } })).rejects.toMatchObject({ status: 403 })
  expect(p.errors).toEqual([])
})

test('F-RT-02 휴대폰 · 앱 0.3.2: 티맵 → 처음 한 번 알림 → 카카오 검색 · 1번이 맞음 → 티맵으로 바로 길 안내', async ({ browser }) => {
  const p = await open(browser, HY, { app: ['naver', 'system', 'tmap'] })
  await home(p)
  const b = item(p, P.meet).locator('[data-test="place-go"]')
  await expect(b).toHaveText('길 안내', { timeout: 20000 })
  await b.click()
  const sheet = item(p, P.meet).locator('[data-test="place-pick"]')
  await expect(sheet.locator('[data-test="place-app-tmap"]')).toHaveText('티맵')
  // 카카오내비: the company has no native key — not offered
  await expect(sheet.locator('[data-test="place-app-kakaonavi"]')).toHaveCount(0)
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-rt-02-phone-pick')
  await sheet.locator('[data-test="place-app-tmap"]').click()
  // the first time: where the words go — nothing sent to Kakao yet
  const notice = item(p, P.meet).locator('[data-test="place-notice"]')
  await expect(notice).toContainText('장소 글을 카카오 검색에 보내')
  expect(asked.length).toBe(0)
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-rt-02-phone-notice')
  await notice.locator('[data-test="place-notice-ok"]').click()
  await expect.poll(() => p.evaluate(() => window.__route.length), { timeout: 20000 }).toBe(1)
  const sent = (await p.evaluate(() => window.__route))[0]
  expect(sent).toEqual({ app: 'tmap', name: '스타벅스 강남역점', lat: 37.4979502, lon: 127.0276368, id: '1001', key: TMAP })
  // Kakao was asked the words alone, with this company's key in the header
  expect(asked).toEqual([{ q: '강남역 스타벅스', auth: `KakaoAK ${KEY}`, keys: 'query,size' }])
  // the model saw the plan's title, the words and the candidates
  const judged = calls.filter((c) => c.kind === 'route')
  expect(judged.length).toBe(1)
  expect(judged[0].sys).toContain('1. 스타벅스 강남역점')
  expect(judged[0].sys).not.toContain('37.49')
  await expect.poll(async () => (await S.api(HY.token, '/agenda/prefs')).route.told, { timeout: 10000 }).toBe(true)
  // the next press: no notice, no second search (the plan's look-up is kept)
  await b.click()
  await expect.poll(() => p.evaluate(() => window.__route.length), { timeout: 20000 }).toBe(2)
  expect(asked.length).toBe(1)
  // the Kakao key is in no answer; the TMAP key only in the 티맵 press's
  expect(keyIn(p, KEY)).toEqual([])
  expect([...new Set(keyIn(p, TMAP))]).toEqual([`/api/agenda/${P.meet}/route`])
  await shot(p, 'f-rt-02-phone-opened')
  expect(p.errors).toEqual([])
})

test('F-RT-03 밤 · 애매한 곳: 「어느 곳인가요?」 셋 중 고르면 나에게만 기억', async ({ browser }) => {
  await S.api(HY.token, '/agenda/prefs', { method: 'PUT', body: { nav: 'naver' } })
  const p = await open(browser, HY, { theme: 'dark', app: ['naver', 'system', 'tmap'] })
  await home(p)
  const b = item(p, P.coffee).locator('[data-test="place-go"]')
  await expect(b).toHaveText('길 안내', { timeout: 20000 })
  await b.click()
  const list = item(p, P.coffee).locator('[data-test="place-cands"]')
  await expect(list).toContainText('어느 곳인가요?', { timeout: 20000 })
  await expect(list.locator('button.cand')).toHaveCount(3)
  await expect(list.locator('[data-test="place-cand-2002"]')).toContainText('스타벅스 선릉역점')
  await expect(list.locator('[data-test="place-cand-2002"]')).toContainText('서울 강남구 테헤란로 340')
  expect(await p.evaluate(() => window.__route.length)).toBe(0)
  await list.scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-rt-03-phone-dark-cands')
  await list.locator('[data-test="place-cand-2002"]').click()
  expect((await p.evaluate(() => window.__route)).at(-1)).toEqual({ app: 'naver', name: '스타벅스 선릉역점', lat: 37.5045, lon: 127.0489, id: '2002' })
  // kept for me and those words: the next press opens it at once — Home says where
  await expect.poll(async () => (await S.api(HY.token, '/agenda')).items.find((x) => x.id === P.coffee)?.nav?.dest?.name, { timeout: 10000 }).toBe('스타벅스 선릉역점')
  await b.click()
  await expect(item(p, P.coffee).locator('[data-test="place-cands"]')).toHaveCount(0)
  await expect.poll(() => p.evaluate(() => window.__route.length), { timeout: 10000 }).toBe(2)
  // 김서연 is not given my pick (she picks herself — F-RT-05, from the same look-up)
  expect((await S.api(SY.token, '/agenda')).items.find((x) => x.id === P.coffee)?.nav?.dest).toBeUndefined()
  expect(asked.filter((a) => a.q === '스타벅스').length).toBe(1)
  await shot(p, 'f-rt-03-phone-dark-opened')
  expect(p.errors).toEqual([])
})

test('F-RT-04 끄기: 알림에서 「끄고 검색으로 열기」 · 설정 › 계정 › 연결의 「바로 길 안내」', async ({ browser }) => {
  const before = asked.length
  await S.api(SY.token, '/agenda/prefs', { method: 'PUT', body: { nav: 'naver' } })
  const p = await open(browser, SY, { app: ['naver', 'system'] })
  await home(p)
  await item(p, P.meet).locator('[data-test="place-go"]').click()
  const notice = item(p, P.meet).locator('[data-test="place-notice"]')
  await expect(notice).toBeVisible({ timeout: 20000 })
  const saved = p.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/api/agenda/prefs') && r.request().method() === 'PUT', { timeout: 60000 })
  await notice.locator('[data-test="place-notice-off"]').click()
  // (the page keeps 「off」 on the server — its answer, before the server is asked again)
  const put = await saved
  expect([put.status(), (await put.json()).route?.on]).toEqual([200, false])
  // the map app searches the words, as before — nothing went to Kakao
  expect((await p.evaluate(() => window.__nav)).at(-1)).toEqual({ app: 'naver', query: '강남역 스타벅스' })
  expect(await p.evaluate(() => window.__route.length)).toBe(0)
  expect(asked.length).toBe(before)
  await expect.poll(async () => (await S.api(SY.token, '/agenda/prefs')).route.on, { timeout: 30000 }).toBe(false)
  // the setting row: off, and turned on again
  const booted = p.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/api/agenda/prefs'), { timeout: 45000 }).catch(() => null)
  await p.goto('/settings/accounts')
  await booted
  const row = p.locator('[data-test="agenda-route"]')
  await expect(row).toHaveAttribute('data-on', '0', { timeout: 20000 })
  await expect(p.locator('[data-test="agenda-nav-app"] option[value="tmap"]')).toHaveCount(0)
  await row.scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-rt-04-phone-settings-off')
  await row.locator('[data-test="agenda-route-switch"]').click()
  await expect(row).toHaveAttribute('data-on', '1')
  await expect.poll(async () => (await S.api(SY.token, '/agenda/prefs')).route.on, { timeout: 10000 }).toBe(true)
  // on: 티맵 is among the apps to choose (the company has its key)
  await expect(p.locator('[data-test="agenda-nav-app"] option[value="tmap"]')).toHaveCount(1)
  await shot(p, 'f-rt-04-phone-settings-on')
  expect(p.errors).toEqual([])
})

test('F-RT-05 옛 앱 0.3.1 은 검색 열기 그대로 · 영어 화면', async ({ browser }) => {
  const before = asked.length
  const old = await open(browser, HY, { app: ['naver', 'system'], version: '0.3.1' })
  await home(old)
  await item(old, P.meet).locator('[data-test="place-go"]').click()
  expect((await old.evaluate(() => window.__nav)).at(-1)).toEqual({ app: 'naver', query: '강남역 스타벅스' })
  expect(asked.length).toBe(before)
  await old.context().close()
  // English: the words and the places as they are
  await S.api(SY.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  const p = await open(browser, SY, { theme: 'dark', lang: 'en', app: ['naver', 'system'] })
  await home(p)
  await item(p, P.coffee).locator('[data-test="place-go"]').click()
  const list = item(p, P.coffee).locator('[data-test="place-cands"]')
  await expect(list).toContainText('Which one is it?', { timeout: 20000 })
  await expect(list).toContainText('스타벅스 선릉역점')
  await expect(list.locator('[data-test="place-cand-none"]')).toHaveText('Not here · Search instead')
  // (the plan's look-up, not a second one: Kakao was asked 「스타벅스」 once for everyone)
  expect(asked.filter((a) => a.q === '스타벅스').length).toBe(1)
  await list.scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-rt-05-phone-dark-en')
  await S.api(SY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  expect(p.errors).toEqual([])
})

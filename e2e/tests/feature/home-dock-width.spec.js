// Home 은 어느 폭에서도 단추를 누르면 보인다 (스펙 openspec/specs/home-dock 「Home 단추를 누르면 어느 폭에서도 Home 내용이 화면 안에 보인다」,
// 화면 views/MainView.vue · src/leftColumn.js). 2026-12-08 사용자(태블릿 가로 화면, CSS 폭 약 1000px, 문서 창 없음): 「이 사이즈에서는 홈 버튼의
// 콘텐츠가 안나온다.」 — 왼쪽 위 Home 단추는 켜져 있는데 Home(알림 · 브리프 카드)은 없고, 위쪽 머리줄 뒤로 흐릿한 띠(채팅 메시지)만 보였다.
// 원인: 휴대폰 배치는 창 폭 760px 이하(viewport.js narrow), 왼쪽 칸 배치는 페이지 폭 1000px 초과(wideLayout)였고, 그 사이(761~1000px — 세로 ·
// 가로 태블릿, 메신저를 붙여 둔 PC)에는 Home 을 그릴 규칙이 없었다(MainView dockShown 은 wide, mobileHome 은 narrow 를 요구).
//   F-HW-01 사용자 상황 그대로: 태블릿 가로 1000×755 · 문서 없음 · 대화 열림 — 열면 Home 카드가 머리줄 아래 화면 안에(스크롤), 다시 누르기 ·
//           바깥 누르기 · Esc 로 닫힘, 처음 열 때 단추와 보이는 것이 같다(태블릿은 꺼진 단추 · 대화 전체 — 채팅 위 패널은 단추를 기다린다)
//   F-HW-02 폭마다(문서 없음): 360 · 390 휴대폰 「홈」 탭 · 768 · 1000 채팅 위 · 1280 · 1600 채팅 옆 칸 — 처음 열 때 휴대폰 · 넓은 화면은 Home,
//           태블릿은 닫힌 채
//   F-HW-03 문서를 옆에 연 채: 768 · 1000 · 1280 · 1600 — Home 은 채팅 위(문서와 겹치지 않음), 닫기 셋
//   F-HW-04 열어 둔 채 폭이 바뀌면(화면 돌리기 · 창 크기) 자리를 다시 정한다: 1280 → 1000 → 390 → 768 → 1600
//   F-HW-05 밤 테마(태블릿 1000): 채팅 위 Home 의 바탕이 불투명하고 카드 글이 읽힌다
//   F-HW-06 PC 1280 에 메신저를 붙여 둠(페이지 868): Home 은 채팅 위
// 자기 스택(lib/localStack.js: 회사 home-dock-ui 의 BFF + Vite, 8871 · 5271 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM)을 띄우고 지운다. 모델 ·
// 에이전트 · 오피스 호스트는 부르지 않는다(문서 창은 편집기 없이 옆자리만 차지). 사람 · 회사는 지어낸 것(윤가람 · 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/home-dock-width.spec.js
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { XLSX, MIME } from '../../lib/seed.js'

const TENANT = 'home-dock-ui'
const NOWHERE = 'http://127.0.0.1:9'
const SHOTS = path.join(REPO, 'openspec/specs/home-dock/e2e/results')
// the top bar's height (TopBar .top)
const TOP = 68
const HEIGHT = { 360: 780, 390: 844, 768: 1024, 1000: 755, 1280: 800, 1600: 900 }
// a phone (≤ 760: Home is a tab of its own), a tablet (a finger, no hover) or a PC
const deviceAt = (w, h = HEIGHT[w] || 800) => (w <= 760 ? { viewport: { width: w, height: h }, hasTouch: true, isMobile: true }
  : w <= 1024 ? { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } : { viewport: { width: w, height: h } })
// where Home lies at this width with no document: a phone's tab, over the chat (no room beside it), or the column beside the chat
const placeAt = (w) => (w <= 760 ? 'tab' : w <= 1000 ? 'over' : 'column')
const CONV = 'hd-conv-delivery'
test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })

let S = null
let GR = null
let xlsx = null
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 8871), webFrom: Number(process.env.RT_WEB_FROM || 5271), env: {
    PRO_LLM_BASE_URL: NOWHERE + '/v1', PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[home-dock] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await seed()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GR) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [GR.id]).catch(() => {})
    await S.q('delete from pro_actions where user_id=$1', [GR.id]).catch(() => {})
    await S.q('delete from context_threads where tenant_id=$1', [TENANT]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

// Home's cards (notifications from process-gpt's table, cards made from mail) and a conversation in the main chat — as the server would
// have left them, no model
async function seed() {
  const notes = [
    ['가나정밀 브래킷 300개 견적 검토를 요청했어요', '영업팀 정하윤 · 오늘 오후 3시까지'],
    ['「가나정밀 3분기 납품 일정표」가 공유됐어요', '공유 폴더 · 납품 일정'],
    ['품질 회의가 30분 뒤에 시작해요', '가나정밀 2공장 회의실'],
    ['출하 검사 보고서에 의견이 달렸어요', '검사 3건 중 1건 재확인'],
    ['구매 요청 승인이 끝났어요', '알루미늄 판재 40장'],
    ['주간 생산 브리프가 준비됐어요', '라인 가동률 92% · 불량률 0.8%'],
  ]
  for (const [i, [title, text]] of notes.entries()) {
    await S.q(`insert into notifications(id,user_id,title,type,description,url,tenant_id,time_stamp) values ($1,$2,$3,'chat',$4,$5,$6, now() - ($7 || ' minutes')::interval)`,
      [crypto.randomUUID(), GR.email, title, text, `/chats?id=hd-room-${i}`, TENANT, String(i * 7)])
  }
  for (const [verb, text, subject] of [['Reply', '가나정밀 납기 문의에 답장하기', '[가나정밀] 12월 납기 문의'], ['Review', '가나정밀 견적서 초안 검토하기', '[가나정밀] 브래킷 견적 요청'], ['Reply', '가나정밀 샘플 발송 일정 회신하기', '[가나정밀] 샘플 발송 일정']]) {
    await S.q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,$2,$3,'',$4)`,
      [GR.id, verb, text, { mail_id: `hd-mail-${crypto.randomUUID().slice(0, 8)}`, from: '정하윤 <ha-yoon@gana.example>', subject }])
  }
  const [main] = await S.q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [GR.id])
  const th = main?.id || (await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning id`, [GR.id]))[0].id
  const ctx = { conversationId: CONV, action: 'new', title: '가나정밀 납품 일정', by: 'judge' }
  const msgs = [
    ['user', '가나정밀 12월 납품 일정을 주차별로 정리해 줘'],
    ['agent', '가나정밀 12월 납품 일정을 주차별로 정리했어요.\n\n| 주차 | 품목 | 수량 | 상태 |\n|---|---|---|---|\n| 1주 | 브래킷 A | 120 | 출하 완료 |\n| 2주 | 브래킷 B | 80 | 검사 중 |\n| 3주 | 커버 플레이트 | 200 | 생산 중 |\n| 4주 | 브래킷 A | 100 | 예정 |'],
    ['user', '3주 차 커버 플레이트 생산이 늦어지면 어떻게 돼?'],
    ['agent', '3주 차 커버 플레이트가 이틀 늦어지면 4주 차 브래킷 A 출하와 같은 날 검사가 겹쳐요. 검사 인원을 하루 늘리거나 커버 플레이트 출하를 둘로 나누면 납기를 지킬 수 있어요.'],
    ['user', '나눠서 출하하는 쪽으로 가나정밀에 보낼 안내문 초안도 써 줘'],
    ['agent', '안내문 초안이에요.\n\n가나정밀 구매팀 담당자님께, 3주 차 커버 플레이트 200개를 120개(12월 17일)와 80개(12월 19일)로 나누어 출하하려 합니다. 품질 검사 일정을 맞추기 위한 조정이며 최종 납기에는 변동이 없습니다.'],
  ]
  let t = Date.now() - msgs.length * 60_000
  for (const [role, text] of msgs) {
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$2,'text',$3, to_timestamp($4/1000.0))`,
      [th, role, role === 'agent' ? { text, context: ctx } : { text }, t += 60_000])
  }
  await S.q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,turns,updated_at) values ($1,$2,$3,$4,$5,$6,3,now())
             on conflict (tenant_id,user_id,conversation_id) do update set title=excluded.title, updated_at=now()`, [TENANT, GR.id, CONV, '가나정밀 납품 일정', '최근 요청: 나눠서 출하 안내문', '납품 일정'])
  // a document to open beside the page
  const buf = await XLSX([['주차', '품목', '수량'], ['1주', '브래킷 A', 120], ['2주', '브래킷 B', 80], ['3주', '커버 플레이트', 200]])
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', body: buf,
    headers: { Authorization: `Bearer ${GR.token}`, 'Content-Type': MIME.xlsx, 'X-File-Name': encodeURIComponent('가나정밀 납품 일정.xlsx') } })
  if (!r.ok) throw new Error(`upload: ${r.status} ${await r.text()}`)
  xlsx = await r.json()
}

async function open(browser, opts, { theme = 'light', dock = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: 'ko-KR' })
  await ctx.addInitScript(([s, th, d]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-chat-thread-list', '0')
    if (d) localStorage.setItem('pgl-messenger-dock', JSON.stringify({ dock: d, width: 400 }))
  }, [JSON.stringify(GR.session), theme, dock])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const dock = (p) => p.locator('.content > aside.dock')
const homeBtn = (p) => p.locator('header.top button.home')
const homeTab = (p) => p.locator('header.top nav.seg button[data-tab="home"]')
const chatTab = (p) => p.locator('header.top nav.seg button[data-tab="chat"]')
const sheet = (p) => p.locator('[data-test="office-sheet"] .sheet')
const store = (p, fn, arg) => p.evaluate(([f, a]) => {
  const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  // eslint-disable-next-line no-new-func
  return new Function('app', 'a', `return (${f})(app, a)`)(app, a)
}, [String(fn), arg])
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
// (Vue's fade starts on the next frame — a picture taken before it ends shows Home half see-through: wait for no -enter/-leave-active)
async function shot(p, name) {
  await p.waitForFunction(() => !document.querySelector('[class*="-enter-active"], [class*="-leave-active"]'), null, { timeout: 5000 }).catch(() => {})
  await calm(p)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const overlap = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5

async function chatReady(p) {
  await expect(p.getByText('나눠서 출하하는 쪽으로', { exact: false }).first()).toBeVisible({ timeout: 30_000 })
}
// Home closed, whatever it was when the page came (a phone: the 채팅 tab; elsewhere the round button when it is on)
async function homeClosed(p, w) {
  if (w <= 760) { await chatTab(p).click(); await expect(dock(p)).toHaveCount(0); return }
  if ((await homeBtn(p).getAttribute('aria-label')) === 'Home 접기') await homeBtn(p).click()
  await expect(homeBtn(p)).toHaveAttribute('aria-label', 'Home 펼치기')
  await expect(dock(p)).toHaveCount(0)
}
async function openHome(p, w, { tap = false } = {}) {
  if (w <= 760) { await (tap ? homeTab(p).tap() : homeTab(p).click()); return }
  await (tap ? homeBtn(p).tap() : homeBtn(p).click())
  await expect(homeBtn(p)).toHaveAttribute('aria-label', 'Home 접기')
  await expect(homeBtn(p)).toHaveClass(/\bon\b/)
}

// Home is on the screen: its box inside the window, its cards under the top bar and not covered (the point in a card's middle is Home's),
// and it scrolls when its cards are taller than it
async function seen(p, w, h, place = placeAt(w)) {
  const d = dock(p)
  await expect(d, `${w}px: Home 이 그려진다`).toHaveCount(1, { timeout: 10_000 })
  await expect(d).toBeVisible()
  if (place === 'over') await expect(d).toHaveClass(/\bover\b/)
  else await expect(d).not.toHaveClass(/\bover\b/)
  if (place === 'tab') await expect(d).toHaveClass(/\bmobile\b/)
  await calm(p)
  const b = await d.boundingBox()
  expect(b.x, `${w}px: Home 왼쪽이 화면 안`).toBeGreaterThanOrEqual(-0.5)
  expect(b.x + b.width, `${w}px: Home 오른쪽이 화면 안`).toBeLessThanOrEqual(w + 0.5)
  expect(b.y + b.height, `${w}px: Home 아래가 화면 안`).toBeLessThanOrEqual(h + 0.5)
  expect(b.height, `${w}px: Home 높이`).toBeGreaterThan(240)
  expect(b.width, `${w}px: Home 너비`).toBeGreaterThanOrEqual(200)
  // over the chat: a panel of its own under the top bar
  if (place === 'over') expect(b.y, `${w}px: 머리줄 아래`).toBeGreaterThanOrEqual(TOP)
  const card = d.locator('.stack > .nc').first()
  await expect(card).toBeVisible()
  const c = await card.boundingBox()
  expect(c.y, `${w}px: 첫 카드가 머리줄 아래`).toBeGreaterThanOrEqual(TOP)
  expect(c.y + c.height, `${w}px: 첫 카드가 화면 안`).toBeLessThanOrEqual(h)
  expect(c.x + c.width, `${w}px: 첫 카드가 화면 안`).toBeLessThanOrEqual(w + 0.5)
  const hit = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('aside.dock') ? 'home' : `${e.tagName}.${e.className}`) : 'none' }, [c.x + c.width / 2, c.y + c.height / 2])
  expect(hit, `${w}px: 첫 카드 가운데를 누르면 Home 이 받는다`).toBe('home')
  // scrolls (a wheel over it moves its cards, the window does not move)
  const sc = await d.evaluate((el) => ({ h: el.scrollHeight, c: el.clientHeight }))
  expect(sc.h, `${w}px: 카드가 Home 높이보다 길다(시험 데이터)`).toBeGreaterThan(sc.c)
  await p.mouse.move(b.x + b.width / 2, Math.max(b.y, TOP) + 200)
  await p.mouse.wheel(0, 400)
  await expect.poll(() => d.evaluate((el) => el.scrollTop), { message: `${w}px: Home 이 스크롤된다` }).toBeGreaterThan(0)
  await d.evaluate((el) => { el.scrollTop = 0 })
  // (headless Chromium repaints the blurred cards a moment after the scroll back: a picture right away can show them empty)
  await d.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 300)))))
  return b
}
// a press outside Home: on the chat beside it (no document) or between Home and the document
async function outside(p, w, h, b, { tap = false } = {}) {
  let x = w - 24
  if (await sheet(p).count()) { const s = await sheet(p).boundingBox(); x = (b.x + b.width + s.x) / 2 }
  const y = Math.round(h * 0.45)
  const hit = await p.evaluate(([px, py]) => { const e = document.elementFromPoint(px, py); return e ? !!e.closest('aside.dock') : true }, [x, y])
  expect(hit, '바깥을 누르는 자리는 Home 밖').toBe(false)
  await (tap ? p.touchscreen.tap(x, y) : p.mouse.click(x, y))
}
async function openDoc(p) {
  await store(p, (app, a) => app.setOfficeDoc(a), { url: xlsx.url, name: '가나정밀 납품 일정.xlsx' })
  await expect(p.locator('[data-test="office-sheet"]')).toHaveClass(/\bside\b/, { timeout: 20_000 })
  await expect(sheet(p)).toBeVisible()
}

test('F-HW-01 사용자 상황 그대로 — 태블릿 가로 1000 · 문서 없음 · 대화 열림: Home 단추로 Home 카드가 머리줄 아래 화면 안에, 다시 누르기 · 바깥 · Esc 로 닫힘', async ({ browser }) => {
  const w = 1000, h = HEIGHT[w]
  const p = await open(browser, deviceAt(w))
  await p.goto(`/chat/c/${CONV}`)
  await chatReady(p)
  // as the page came: the round button and what is on screen agree (the person's screen: the button on, no Home)
  await shot(p, 'hw-01-tablet-1000-loaded')
  if ((await homeBtn(p).getAttribute('aria-label')) === 'Home 접기') await expect(dock(p), '단추가 켜져 있으면 Home 이 보인다').toHaveCount(1)
  else await expect(dock(p)).toHaveCount(0)
  // a tablet: Home would lie over the chat — it waits for its button (the button off, the conversation in full)
  await expect(homeBtn(p)).toHaveAttribute('aria-label', 'Home 펼치기')
  await expect(dock(p)).toHaveCount(0)
  await homeClosed(p, w)
  // the person's press (a finger)
  await openHome(p, w, { tap: true })
  await shot(p, 'hw-01-tablet-1000-open')
  const b = await seen(p, w, h, 'over')
  // the round button again closes it
  await homeBtn(p).tap()
  await expect(dock(p)).toHaveCount(0)
  await expect(homeBtn(p)).not.toHaveClass(/\bon\b/)
  await shot(p, 'hw-01-tablet-1000-closed')
  // a press outside closes it
  await openHome(p, w, { tap: true })
  await seen(p, w, h, 'over')
  await outside(p, w, h, b, { tap: true })
  await expect(dock(p)).toHaveCount(0)
  await expect(homeBtn(p)).toHaveAttribute('aria-label', 'Home 펼치기')
  // Esc closes it
  await openHome(p, w)
  await expect(dock(p)).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(dock(p)).toHaveCount(0)
  // a card in Home is Home's: pressing it does not close Home
  await openHome(p, w)
  await dock(p).locator('.stack > .nc').first().locator('.title').first().dispatchEvent('pointerdown')
  await expect(dock(p)).toHaveCount(1)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-HW-02 폭마다(문서 없음) — 360 · 390 휴대폰 「홈」 탭, 768 · 1000 채팅 위, 1280 · 1600 채팅 옆 칸: 열면 화면 안에 보이고 닫힌다', async ({ browser }) => {
  for (const w of [360, 390, 768, 1000, 1280, 1600]) {
    const h = HEIGHT[w]
    const p = await open(browser, deviceAt(w))
    await p.goto('/chat')
    await expect(homeBtn(p)).toBeVisible({ timeout: 30_000 })
    if (w > 760) await chatReady(p)
    const place = placeAt(w)
    // as the page comes: a phone's Home tab and a wide page's column are open, a tablet's panel waits for its button
    if (place === 'over') await expect(homeBtn(p)).toHaveAttribute('aria-label', 'Home 펼치기')
    else await expect(dock(p), `${w}px: 처음에 Home`).toHaveCount(1)
    if (place === 'tab') await expect(homeTab(p)).toHaveClass(/\bon\b/)
    if (place === 'column') await expect(homeBtn(p)).toHaveAttribute('aria-label', 'Home 접기')
    await homeClosed(p, w)
    await openHome(p, w)
    const b = await seen(p, w, h, place)
    await shot(p, `hw-02-${w <= 760 ? 'phone' : w <= 1024 ? 'tablet' : 'pc'}-${w}`)
    if (place === 'tab') {
      // a phone: Home is a tab — 「채팅」 puts it away
      await chatTab(p).click()
      await expect(dock(p)).toHaveCount(0)
    } else if (place === 'over') {
      await homeBtn(p).click()
      await expect(dock(p)).toHaveCount(0)
      await openHome(p, w)
      await outside(p, w, h, b)
      await expect(dock(p)).toHaveCount(0)
      await openHome(p, w)
      await p.keyboard.press('Escape')
      await expect(dock(p)).toHaveCount(0)
    } else {
      // beside the chat: the chat starts right of it; a press on the chat leaves it open (it is a column, not a panel over the chat)
      const chat = await p.locator('.center').boundingBox()
      expect(chat.x, `${w}px: 채팅은 Home 오른쪽`).toBeGreaterThanOrEqual(b.x + b.width - 0.5)
      await outside(p, w, h, b)
      await expect(dock(p)).toHaveCount(1)
      await homeBtn(p).click()
      await expect(dock(p)).toHaveCount(0)
    }
    expect(p.errors, `${w}px`).toEqual([])
    await p.context().close()
  }
})

test('F-HW-03 문서를 옆에 연 채 — 768 · 1000 · 1280 · 1600: Home 은 채팅 위(문서와 겹치지 않음), 다시 누르기 · 바깥 · Esc 로 닫힘, 문서는 그대로', async ({ browser }) => {
  for (const w of [768, 1000, 1280, 1600]) {
    const h = HEIGHT[w]
    const p = await open(browser, deviceAt(w))
    await p.goto(`/chat/c/${CONV}`)
    await chatReady(p)
    await openDoc(p)
    // the document beside the page puts Home away (as before)
    await expect(dock(p)).toHaveCount(0)
    await openHome(p, w)
    const b = await seen(p, w, h, 'over')
    const s = await sheet(p).boundingBox()
    expect(overlap(b, s), `${w}px: Home 과 문서가 겹침 ${JSON.stringify([b, s])}`).toBe(false)
    await shot(p, `hw-03-doc-${w}`)
    await homeBtn(p).click()
    await expect(dock(p)).toHaveCount(0)
    await openHome(p, w)
    await outside(p, w, h, b)
    await expect(dock(p)).toHaveCount(0)
    await openHome(p, w)
    await p.keyboard.press('Escape')
    await expect(dock(p)).toHaveCount(0)
    // the document stayed open through it all
    await expect(sheet(p)).toBeVisible()
    expect(p.errors, `${w}px`).toEqual([])
    await p.context().close()
  }
})

test('F-HW-04 열어 둔 채 폭이 바뀌면 자리를 다시 정한다 — 1280 옆 칸 → 1000 채팅 위 → 390 「홈」 탭 → 768 채팅 위 → 1600 옆 칸', async ({ browser }) => {
  const p = await open(browser, { viewport: { width: 1280, height: 800 }, hasTouch: true })
  await p.goto(`/chat/c/${CONV}`)
  await chatReady(p)
  await homeClosed(p, 1280)
  await openHome(p, 1280)
  for (const [w, h] of [[1280, 800], [1000, 755], [390, 844], [768, 1024], [1600, 900]]) {
    await p.setViewportSize({ width: w, height: h })
    await seen(p, w, h, placeAt(w))
    if (w === 390) await expect(homeTab(p)).toHaveClass(/\bon\b/)
    else await expect(homeBtn(p)).toHaveAttribute('aria-label', 'Home 접기')
    await shot(p, `hw-04-resize-${w}`)
  }
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-HW-05 밤 테마 — 태블릿 1000: 채팅 위 Home 의 바탕이 불투명하고 카드 글이 읽힌다', async ({ browser }) => {
  const w = 1000, h = HEIGHT[w]
  const p = await open(browser, deviceAt(w), { theme: 'dark' })
  await p.goto(`/chat/c/${CONV}?hour=22`)
  await chatReady(p)
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await homeClosed(p, w)
  await openHome(p, w)
  await seen(p, w, h, 'over')
  const look = await dock(p).evaluate((el) => {
    const t = el.querySelector('.stack > .nc .title')
    return { bg: getComputedStyle(el).backgroundColor, color: t ? getComputedStyle(t).color : '' }
  })
  expect(look.bg, '패널 바탕').not.toBe('rgba(0, 0, 0, 0)')
  // light text on the dark theme
  const [r, g, b] = (look.color.match(/\d+(\.\d+)?/g) || []).map(Number)
  expect((r + g + b) / 3, `카드 제목 색 ${look.color}`).toBeGreaterThan(150)
  await shot(p, 'hw-05-dark-tablet-1000')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-HW-06 PC 1280 에 메신저를 붙여 둠(페이지 868): Home 은 채팅 위, 메신저와 겹치지 않음', async ({ browser }) => {
  const w = 1280, h = 800
  const p = await open(browser, deviceAt(w, h), { dock: 'right' })
  await p.goto(`/chat/c/${CONV}`)
  await chatReady(p)
  await p.locator('button.msg-btn').click()
  const m = p.locator('[data-test="messenger"]')
  await expect(m).toHaveAttribute('data-dock', 'right', { timeout: 20_000 })
  await homeClosed(p, w)
  await openHome(p, w)
  const b = await seen(p, w, h, 'over')
  await calm(p)
  expect(overlap(b, await m.boundingBox()), 'Home 과 메신저').toBe(false)
  await shot(p, 'hw-06-messenger-1280')
  await p.keyboard.press('Escape')
  await expect(dock(p)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

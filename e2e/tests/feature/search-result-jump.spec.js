// 검색 결과를 누르면 그 메시지로 (스펙 openspec/specs/chat-search — 변경 openspec/changes/search-result-jump, 화면 components/SearchOverlay.vue ·
// FindBar.vue · ChatColumn.vue · src/searchJump.js, 서버 lib/search.js). 2026-12-10 휴대폰 녹화: 위 검색에 「초밥」 → 결과(채팅 메시지 세 건)를
// 누르면 채팅 화면(맨 아래의 모닝 브리프)으로 돌아갈 뿐 그 메시지가 보이지 않았고, 자판이 결과를 가렸다. 지어낸 회사 · 사람 · 가게(가나정밀 ·
// 윤가람 · 가나초밥)와 지어낸 주소만 쓴다.
//   F-SRJ-00 고치기 전 기록: PC 1280 · 아주 옛 메시지(65일 전) 결과를 누르면 그 메시지가 화면 가운데에 보이고 강조된다(SRJ_LABEL=before 로
//            고치기 전 코드에서 돌리면 실패하고, 무엇이 일어났는지 results/srj-00-before.txt 에 남긴다)
//   F-SRJ-01 PC 1280: 최근 결과 → 그 메시지 · 「찾기」 띠 「3개 중 1」 → ↑ 두 번(옛 메시지까지 — 화면에 보이고 강조) → 맨 끝에서 ↑ 꺼짐 → ↓ → 메시지 안
//            낱말 표시 → 검색 창을 다시 열면 띠의 검색어 → Esc(검색 창) · 「+」 메뉴를 연 채 Esc(메뉴만) · Esc(띠 · 표시 사라짐)
//   F-SRJ-02 휴대폰 390: 검색 창이 위에 붙고, 자판이 올라와 보이는 높이가 줄어도 결과 목록이 그 안에 든다 · 「이동」(Enter)이면 자판이 내려감 ·
//            결과를 누르면 자판이 내려가고 그 메시지로 · 홈 탭에서 검색해도 채팅으로
//   F-SRJ-03 휴대폰 390 밤: 아주 옛 메시지로 · ↓ 로 최근까지 · ×(띠 · 표시 사라짐)
//   F-SRJ-04 다른 방의 메시지: 프로젝트 주제의 메시지 → 그 프로젝트의 그 주제가 열리고 그 메시지 · 「1개 중 1」 / 프로세스(진행 건)의 메시지 → 그 건의 화면 /
//            다른 방(채팅 탭)으로 가면 띠가 사라짐 / 그 사이 지워진 건 → 건 화면의 까닭 · 「다시 시도」 · 「닫기」, 띠 없음 / 휴대폰 · 프로젝트의 메시지
//   F-SRJ-05 같은 결과를 두 번(그 사이 맨 아래로 내려가도) 누르면 다시 그 메시지로 · 화면이 늦게 받은 메시지(다른 기기에서 생긴 것)도 방을 다시 읽어 찾아감 ·
//            주제 화면에 없는 프로젝트 메시지 → 프로젝트 전체(띠 그대로) · 누를 때 이미 지워진 메시지 → 「그 메시지를 찾지 못했어요 …」
//   F-SRJ-06 결과 목록: 어디에 있는 메시지인지(채팅 · 프로젝트 이름 · 프로세스) · 찾은 낱말이 보이는 쪽을 잘라 보여 줌 · 없으면 「찾은 메시지가 없어요」 · 갈 곳 없는 방(메신저 도우미 작업
//            방)과 화면에 없는 줄(note)은 결과에 없음
//   F-SRJ-07 영어 화면: 「1 of 3」 · 단추 이름(Older message · Close find) · 있는 곳(Chat)
//   사진: openspec/specs/chat-search/e2e/results (PC 1280 · 휴대폰 390 · 밤 · 영어)
// 자기 스택(lib/localStack.js: 회사 search-jump-web 의 BFF + Vite, 8941 · 5341 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM)을 띄우고 지운다. 모델 ·
// 에이전트 · 오피스 · 회사 지도는 부르지 않는다(메시지는 DB 에 바로 넣는다).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/search-result-jump.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

const TENANT = 'search-jump-web'
const NOWHERE = 'http://127.0.0.1:9'
const SHOTS = path.join(REPO, 'openspec/specs/chat-search/e2e/results')
const LABEL = process.env.SRJ_LABEL || 'after'
const DESK = { viewport: { width: 1280, height: 800 } }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const DAY = 86_400_000
test.describe.configure({ mode: 'serial' })
test.use({ channel: 'chromium' })

let S = null
let GR = null
const M = {}
let main = null
let pid = null
let inst = null
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 8941), webFrom: Number(process.env.RT_WEB_FROM || 5341), env: {
    PRO_LLM_BASE_URL: NOWHERE + '/v1', PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[search-jump] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  // (a run killed before its cleanup leaves its sign-in account: gone first)
  await S.q('delete from auth.users where email=$1', [`pro-rt-${TENANT}-a@uengine.org`]).catch(() => {})
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  const threads = await S.api(GR.token, '/threads')
  main = threads[0].id
  // the main chat: 70 days of other work (long answers — the old message is far up), three messages with 「초밥」, the morning's briefs last
  const now = Date.now()
  const rows = []
  const add = (key, role, text, at) => rows.push({ key, role, text, at })
  const TOPICS = ['견적서', '회의록', '출장 일정', '납품 일정', '설비 점검표', '교육 자료', '주간 보고', '구매 요청']
  for (let i = 0; i < 70; i++) {
    const at = now - (70 - i) * DAY
    const t = TOPICS[i % TOPICS.length]
    add(null, 'user', `${t} ${i + 1}번 정리해 줘`, at)
    add(null, 'agent', `${t} ${i + 1}번을 정리했어요.\n\n- 항목 ${i + 1}-1: 확인 끝\n- 항목 ${i + 1}-2: 담당자 정하윤\n- 항목 ${i + 1}-3: 다음 주 화요일까지\n\n바뀐 점은 표로 붙였어요.`, at + 60_000)
  }
  add(null, 'user', '가나역 근처 점심 먹을 곳 알려줘', now - 65 * DAY + 3_600_000)
  add('old', 'agent', '가나초밥은 가나시 중앙로 12 2층에 있어요(가나역 3번 출구에서 걸어서 4분). 점심 특선은 11시 30분부터예요.', now - 65 * DAY + 3_660_000)
  add('mid', 'agent', '점심 추천: 가나초밥 · 바다회관 · 솔밭국수 — 평점이 높은 순으로 골랐어요.', now - 30 * DAY + 3_600_000)
  add('recent', 'user', '어제 간 가나초밥 영수증 정리해 줘', now - 1 * DAY)
  add(null, 'agent', '영수증 3장을 정리했어요. 합계 84,000원이에요.', now - 1 * DAY + 60_000)
  for (let i = 0; i < 3; i++) add(null, 'agent', `모닝 브리프 — 오늘 할 일 ${i + 3}건, 회의 ${i + 1}건이 있어요. 가나정밀 설비 점검표 확인이 먼저예요.`, now - 3_600_000 + i * 60_000)
  rows.sort((a, b) => a.at - b.at)
  for (const r of rows) {
    const [m] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$2,'text',$3, to_timestamp($4/1000.0)) returning id`, [main, r.role, { text: r.text }, r.at])
    if (r.key) M[r.key] = m.id
  }
  // a project with a sub-topic (its answer carries the conversation it went to) — another room's message
  const [p] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1,'project','가나정밀 송년회') returning id`, [GR.id])
  pid = p.id
  const conv = 'rt-srj-party'
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2, now() - interval '3 days')`, [pid, { text: '송년회 장소 후보 정리해 줘', conv }])
  const [pm] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2, now() - interval '3 days' + interval '1 minute') returning id`,
    [pid, { text: '송년회 장소는 가나초밥 2층 단체석(30석)을 1순위로 잡았어요.', conv, context: { conversationId: conv, title: '송년회 장소', action: 'new' } }])
  M.project = pm.id
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2, now() - interval '2 days')`, [pid, { text: '송년회 경품 목록도 만들어 줘', conv: 'rt-srj-gift' }])
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2, now() - interval '2 days' + interval '1 minute')`,
    [pid, { text: '경품 목록을 만들었어요.', conv: 'rt-srj-gift', context: { conversationId: 'rt-srj-gift', title: '송년회 경품', action: 'new' } }])
  // a process instance of mine with its conversation (the page makes it on first view) and a message in it
  inst = await S.instance('가나정밀 회식 예약', [{ id: 'act_book', name: '식당 예약' }], [GR], { owner: GR.id })
  const d = await S.api(GR.token, `/instances/${encodeURIComponent(inst.inst)}`)
  const [im] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2, now() - interval '5 days') returning id`,
    [d.threadId, { text: '회식은 가나초밥 단체석으로 예약 요청을 넣었어요.' }])
  M.process = im.id
  // rooms with no screen of their own: a messenger helper's work room (kind team) — and a project plan row (kind note) — never results
  const [tt] = await S.q(`insert into pro_threads (user_id, kind, title, ref) values ($1,'team','팀 대화 · 회식 장소','assist:rt-srj') returning id`, [GR.id])
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','text',$2)`, [tt.id, { text: '팀원 대화방 요청: 가나초밥 예약 가능 시간 확인' }])
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','note',$2)`, [pid, { text: '프로젝트 계획: 가나초밥 예약 확인' }])
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GR) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [GR.id]).catch(() => {})
    await S.q('delete from pro_actions where user_id=$1', [GR.id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [GR.id]).catch(() => {})
  }
  await S.q('delete from context_threads where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  if (GR) await S.q('delete from auth.users where id=$1', [GR.id]).catch(() => {})
  await S.q("delete from bpm_proc_inst where tenant_id=$1", [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, opts, { theme = 'light', at = '/chat', lang = 'ko' } = {}) {
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang } })
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: lang === 'en' ? 'en-US' : 'ko-KR' })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-chat-thread-list', '0')
  }, [JSON.stringify(GR.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(at)
  await expect(p.locator('header.top nav.seg')).toBeVisible({ timeout: 30_000 })
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
async function shot(p, name) {
  await p.waitForFunction(() => !document.querySelector('[class*="-enter-active"], [class*="-leave-active"]'), null, { timeout: 5000 }).catch(() => {})
  await calm(p)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
// the chat is on screen and kept at its newest message (the briefs)
async function chatReady(p) {
  // (a phone opens on its Home tab: the chat tab first)
  const home = p.locator('header.top nav.seg button[data-tab="home"].on')
  if (await home.count()) await p.locator('header.top nav.seg button[data-tab="chat"]').click()
  await expect(p.locator('.msgs .row').filter({ hasText: '모닝 브리프' }).last()).toBeVisible({ timeout: 30_000 })
  await calm(p)
}
// the search box open, the words typed, the results in
async function search(p, words) {
  await p.getByRole('button', { name: '페이지와 메일 검색' }).first().click()
  const box = p.locator('.search input')
  await expect(box).toBeFocused()
  await box.fill(words)
  await expect(p.locator('.search .res li').first()).toBeVisible({ timeout: 15_000 })
  return box
}
const result = (p, text) => p.locator('.search .res li').filter({ hasText: text })
// where a message is: found in the list, any part of it between the top bar and the composer, lit as the one found
function where(p, id) {
  return p.evaluate((id) => {
    const sc = document.querySelector('.msgs')
    const el = sc?.querySelector(`[data-id="${CSS.escape(id)}"]`)
    const s = sc?.getBoundingClientRect()
    const foot = document.querySelector('.col > .foot')?.getBoundingClientRect()
    if (!el) return { found: false, url: location.pathname + location.search, scrollTop: sc?.scrollTop ?? null, scrollMax: sc ? sc.scrollHeight - sc.clientHeight : null }
    const r = el.getBoundingClientRect()
    const top = Math.max(s.top, 68), bottom = Math.min(s.bottom, foot?.top ?? s.bottom)
    return { found: true, url: location.pathname + location.search, top: Math.round(r.top), bottom: Math.round(r.bottom), seeTop: Math.round(top), seeBottom: Math.round(bottom),
      inView: r.bottom > top + 8 && r.top < bottom - 8, lit: el.classList.contains('srj-now') || el.classList.contains('lit'), now: el.classList.contains('srj-now'),
      scrollTop: Math.round(sc.scrollTop), scrollMax: Math.round(sc.scrollHeight - sc.clientHeight) }
  }, id)
}
async function expectAt(p, id, what) {
  await expect.poll(async () => { const w = await where(p, id); return w.found && w.inView && w.now }, { timeout: 15_000, message: `${what}: ${JSON.stringify(await where(p, id))}` }).toBe(true)
}
const bar = (p) => p.locator('[data-testid="find-bar"]')
const count = (p) => p.locator('[data-testid="find-count"]')
const hits = (p) => p.locator('.msgs .row.srj-hit')

test('F-SRJ-00 아주 옛 메시지 결과를 누르면 그 메시지가 화면에 보이고 강조된다(고치기 전 기록)', async ({ browser }) => {
  const p = await open(browser, DESK)
  await chatReady(p)
  const before = await where(p, M.old)
  await search(p, '초밥')
  const names = await p.locator('.search .res li').allInnerTexts()
  await result(p, '가나시 중앙로 12').click()
  await p.waitForTimeout(1500)
  const after = await where(p, M.old)
  fs.writeFileSync(path.join(SHOTS, `srj-00-${LABEL}.txt`), [
    `F-SRJ-00 (${LABEL}) — PC 1280, 「초밥」 검색 → 가장 옛 결과(65일 전 · 가나시 중앙로 12)를 누름`,
    `결과 ${names.length}건: ${names.map((t) => t.replace(/\s+/g, ' ').slice(0, 60)).join(' | ')}`,
    `누르기 전: ${JSON.stringify(before)}`,
    `누른 뒤 1.5초: ${JSON.stringify(after)}`,
    `검색 창: ${await p.locator('.search').count() ? '열려 있음' : '닫힘'}`,
  ].join('\n') + '\n')
  await shot(p, `f-srj-00-${LABEL}-1280`)
  await expectAt(p, M.old, '옛 메시지가 화면 가운데에 강조되어 보임')
  await p.context().close()
})

test('F-SRJ-01 PC: 최근 결과로 · 찾기 띠 3개 중 1 → ↑ 로 옛 메시지까지 → ↓ → 닫기', async ({ browser }) => {
  const p = await open(browser, DESK)
  await chatReady(p)
  await search(p, '초밥')
  await shot(p, 'f-srj-01-results-1280')
  await result(p, '영수증').click()
  await expect(p.locator('.search')).toHaveCount(0)
  await expectAt(p, M.recent, '최근 메시지')
  await expect(bar(p)).toBeVisible()
  await expect(count(p)).toHaveText('3개 중 1')
  await expect(hits(p)).toHaveCount(3)
  await expect(p.getByTestId('find-newer')).toBeDisabled()
  await shot(p, 'f-srj-01-recent-1280')
  await p.getByTestId('find-older').click()
  await expect(count(p)).toHaveText('3개 중 2')
  await expectAt(p, M.mid, '↑ 한 번: 30일 전 메시지')
  await p.getByTestId('find-older').click()
  await expect(count(p)).toHaveText('3개 중 3')
  await expectAt(p, M.old, '↑ 두 번: 65일 전 메시지')
  await expect(p.getByTestId('find-older')).toBeDisabled()
  await shot(p, 'f-srj-01-oldest-1280')
  await p.getByTestId('find-newer').click()
  await expect(count(p)).toHaveText('3개 중 2')
  await expectAt(p, M.mid, '↓: 다시 30일 전 메시지')
  // the words found inside the marked messages (CSS Custom Highlight API)
  expect(await p.evaluate(() => CSS.highlights.get('srj-find')?.size || 0)).toBeGreaterThanOrEqual(3)
  // the search box again: it opens with the bar's words; Esc closes it, the bar stays; Esc again puts the bar away
  await p.getByRole('button', { name: '페이지와 메일 검색' }).first().click()
  await expect(p.locator('.search input')).toHaveValue('초밥')
  await expect(p.locator('.search .res li')).toHaveCount(5)
  await p.keyboard.press('Escape')
  await expect(p.locator('.search')).toHaveCount(0)
  await expect(bar(p)).toBeVisible()
  // another layer open (the composer's 「+」 menu): Esc is that layer's, the bar stays
  await p.getByTestId('composer-plus').click()
  await expect(p.getByTestId('composer-plus-menu')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(p.getByTestId('composer-plus-menu')).toHaveCount(0)
  await expect(bar(p)).toBeVisible()
  await p.locator('.msgs').click({ position: { x: 20, y: 300 } })
  await p.keyboard.press('Escape')
  await expect(bar(p)).toHaveCount(0)
  await expect(hits(p)).toHaveCount(0)
  await expect(p.locator('.msgs .row.srj-now')).toHaveCount(0)
  expect(await p.evaluate(() => CSS.highlights.has('srj-find'))).toBe(false)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SRJ-02 휴대폰: 검색 창은 위에 · 자판이 올라와도 결과가 보임 · 고르면 자판이 내려가고 그 메시지로 · 홈 탭에서도', async ({ browser }) => {
  const p = await open(browser, PHONE)
  // the phone's Home tab first (the chat under it) — searching from there still shows the chat with the message
  await p.locator('header.top nav.seg button[data-tab="home"]').click()
  await expect(p.locator('header.top nav.seg button[data-tab="home"]')).toHaveClass(/\bon\b/)
  const box = await search(p, '초밥')
  const lay = await p.evaluate(() => { const b = document.querySelector('.search .box').getBoundingClientRect(); const l = document.querySelector('.search .res').getBoundingClientRect(); return { boxTop: b.top, boxBottom: b.bottom, resTop: l.top } })
  expect(lay.boxTop, '휴대폰에서는 검색 창이 위에 붙는다').toBeLessThan(90)
  // the keyboard up: what is visible is 420px high (the visual viewport) — the list ends inside it, its first two results whole
  await p.setViewportSize({ width: 390, height: 420 })
  await box.focus()
  await expect.poll(() => p.evaluate(() => Math.round(document.querySelector('.search .res').getBoundingClientRect().bottom)), { timeout: 5000 }).toBeLessThanOrEqual(420)
  const second = await p.locator('.search .res li').nth(1).boundingBox()
  expect(second.y + second.height, '두 번째 결과까지 보이는 높이 안').toBeLessThanOrEqual(420)
  await shot(p, 'f-srj-02-keyboard-390')
  // 「이동」(Enter): the keyboard goes down (the box lets go of its focus), the results stay
  await box.press('Enter')
  await expect(box).not.toBeFocused()
  await expect(p.locator('.search .res li')).toHaveCount(3 + 2)
  await p.setViewportSize(PHONE.viewport)
  await shot(p, 'f-srj-02-results-390')
  await box.focus()
  await result(p, '가나시 중앙로 12').click()
  await expect(p.locator('.search')).toHaveCount(0)
  expect(await p.evaluate(() => document.activeElement?.tagName), '결과를 고르면 입력 칸에서 손을 뗀다(자판이 내려감)').not.toBe('INPUT')
  await expect(p.locator('header.top nav.seg button[data-tab="chat"]')).toHaveClass(/\bon\b/)
  await expectAt(p, M.old, '홈 탭에서 검색 → 채팅의 옛 메시지')
  await expect(count(p)).toHaveText('3개 중 3')
  await shot(p, 'f-srj-02-old-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SRJ-03 휴대폰 밤: 옛 메시지로 · ↓ 로 최근까지', async ({ browser }) => {
  const p = await open(browser, PHONE, { theme: 'dark' })
  await chatReady(p)
  await search(p, '초밥')
  await shot(p, 'f-srj-03-results-390-dark')
  await result(p, '가나시 중앙로 12').click()
  await expectAt(p, M.old, '옛 메시지')
  await expect(count(p)).toHaveText('3개 중 3')
  await shot(p, 'f-srj-03-old-390-dark')
  await p.getByTestId('find-newer').click()
  await expectAt(p, M.mid, '↓ 한 번')
  await p.getByTestId('find-newer').click()
  await expectAt(p, M.recent, '↓ 두 번: 최근')
  await expect(count(p)).toHaveText('3개 중 1')
  await shot(p, 'f-srj-03-recent-390-dark')
  await p.getByTestId('find-close').click()
  await expect(bar(p)).toHaveCount(0)
  await expect(hits(p)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SRJ-04 다른 방: 프로젝트 주제의 메시지 · 프로세스 건의 메시지', async ({ browser }) => {
  const p = await open(browser, DESK)
  await chatReady(p)
  await search(p, '초밥')
  await result(p, '송년회 장소는').click()
  await expect.poll(() => new URL(p.url()).pathname, { timeout: 15_000 }).toBe(`/projects/${pid}/t/rt-srj-party`)
  await expectAt(p, M.project, '프로젝트 「송년회 장소」 주제의 메시지')
  await expect(count(p)).toHaveText('1개 중 1')
  await shot(p, 'f-srj-04-project-1280')
  await search(p, '초밥')
  await result(p, '단체석으로 예약 요청').click()
  await expect.poll(() => decodeURIComponent(new URL(p.url()).pathname), { timeout: 15_000 }).toBe(`/routines/${inst.inst}`)
  await expectAt(p, M.process, '프로세스 건의 메시지')
  await expect(count(p)).toHaveText('1개 중 1')
  await shot(p, 'f-srj-04-process-1280')
  // another room: the bar goes
  await p.locator('header.top nav.seg button[data-tab="chat"]').click()
  await chatReady(p)
  await expect(bar(p)).toHaveCount(0)
  await expect(hits(p)).toHaveCount(0)
  // a case that can no longer be opened (deleted meanwhile): its page says why, with 「다시 시도」 · 「닫기」 — no bar
  await search(p, '초밥')
  await S.q('delete from bpm_proc_inst where proc_inst_id=$1', [inst.inst])
  await result(p, '단체석으로 예약 요청').click()
  await expect(p.locator('[data-test="instance-loading"]')).toContainText('닫기', { timeout: 15_000 })
  await expect(bar(p)).toHaveCount(0)
  await shot(p, 'f-srj-04-process-gone-1280')
  // the phone: the project's message (its list page does not cover it)
  const m = await open(browser, PHONE)
  await search(m, '초밥')
  await result(m, '송년회 장소는').click()
  await expectAt(m, M.project, '휴대폰 · 프로젝트의 메시지')
  await shot(m, 'f-srj-04-project-390')
  expect([...p.errors, ...m.errors]).toEqual([])
  await m.context().close()
  await p.context().close()
})

test('F-SRJ-05 같은 결과 두 번 · 화면이 늦게 받은 메시지', async ({ browser }) => {
  const p = await open(browser, DESK)
  await chatReady(p)
  await search(p, '초밥')
  await result(p, '가나시 중앙로 12').click()
  await expectAt(p, M.old, '첫 번째')
  await p.getByTestId('find-close').click()
  await p.locator('.msgs').evaluate((el) => { el.scrollTop = el.scrollHeight })
  await expect.poll(async () => (await where(p, M.old)).inView).toBe(false)
  await search(p, '초밥')
  await result(p, '가나시 중앙로 12').click()
  await expectAt(p, M.old, '같은 결과를 다시 누름')
  // a message this page has not got (written straight to the room — another device's, its live event missed)
  const [late] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2, now() - interval '40 days') returning id`,
    [main, { text: '가나초밥 단체석은 30석이고 예약금은 없어요.' }])
  await search(p, '단체석은 30석')
  await result(p, '예약금은 없어요').click()
  await expectAt(p, late.id, '늦게 받은 메시지(방을 다시 읽음)')
  await S.q('delete from pro_messages where id=$1', [late.id])
  // a project's message whose sub-topic the screen does not show it in (its conversation mark is one the screen sets aside — 「none:…」):
  // the sub-topic opens, then the whole project, the bar staying
  const [aside] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2, now() - interval '1 day') returning id`,
    [pid, { text: '가나초밥 주차는 2시간 무료예요.', conv: 'none:rt-srj-aside' }])
  await search(p, '주차는 2시간')
  await result(p, '2시간 무료').click()
  await expect.poll(() => new URL(p.url()).pathname, { timeout: 15_000 }).toBe(`/projects/${pid}`)
  await expectAt(p, aside.id, '주제 화면에 없는 프로젝트 메시지 → 프로젝트 전체')
  await expect(count(p)).toHaveText('1개 중 1')
  await S.q('delete from pro_messages where id=$1', [aside.id])
  // a message gone by the time it is pressed (deleted on another device): read again, still not there — said so, no bar
  const [gone] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2, now() - interval '2 days') returning id`,
    [main, { text: '가나초밥 포장 주문은 전화로만 받아요.' }])
  await p.locator('header.top nav.seg button[data-tab="chat"]').click()
  await chatReady(p)
  await search(p, '포장 주문은')
  await S.q('delete from pro_messages where id=$1', [gone.id])
  await result(p, '전화로만').click()
  await expect(p.getByTestId('chat-notice')).toHaveText('그 메시지를 찾지 못했어요 — 지워졌거나 옮겨졌을 수 있어요')
  await expect(bar(p)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SRJ-06 결과 목록: 어디의 메시지인지 · 찾은 낱말 쪽 · 갈 곳 없는 방과 계획 줄은 없음', async ({ browser }) => {
  const r = await S.api(GR.token, `/search?q=${encodeURIComponent('초밥')}`)
  const texts = r.map((x) => x.text)
  expect(texts.some((t) => t.includes('팀원 대화방 요청')), '메신저 도우미 작업 방(kind team)은 결과에 없음').toBe(false)
  expect(texts.some((t) => t.includes('프로젝트 계획')), '프로젝트 계획 줄(kind note)은 결과에 없음').toBe(false)
  expect(r.find((x) => x.id === M.process)?.inst, '프로세스 건의 메시지는 건 번호와 함께').toBe(inst.inst)
  const p = await open(browser, DESK)
  await chatReady(p)
  await search(p, '초밥')
  await expect(p.locator('.search .res li')).toHaveCount(5)
  await expect(result(p, '송년회 장소는').locator('small')).toContainText('가나정밀 송년회')
  await expect(result(p, '단체석으로 예약 요청').locator('small')).toContainText('가나정밀 회식 예약')
  await expect(result(p, '영수증').locator('small')).toContainText('채팅')
  await expect(p.locator('.search .res mark').first()).toHaveText('초밥')
  // words nowhere: said so
  await p.locator('.search input').fill('없는낱말')
  await expect(p.getByTestId('search-none')).toHaveText('찾은 메시지가 없어요')
  await expect(p.locator('.search .res')).toHaveCount(0)
  // the search itself failing: said so
  await p.route('**/api/search?*', (r) => r.fulfill({ status: 500, body: '{}' }))
  await p.locator('.search input').fill('가나초밥')
  await expect(p.getByTestId('search-none')).toHaveText('검색하지 못했어요. 잠시 후 다시 해 주세요.')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SRJ-07 영어 화면: 띠 · 단추 이름 · 있는 곳', async ({ browser }) => {
  const p = await open(browser, DESK, { lang: 'en' })
  await chatReady(p)
  await p.getByRole('button', { name: 'Search pages and mail' }).first().click()
  await p.locator('.search input').fill('초밥')
  await expect(p.locator('.search .res li')).toHaveCount(5)
  await expect(result(p, '영수증').locator('small')).toContainText('Chat')
  await expect(result(p, '단체석으로 예약 요청').locator('small')).toContainText('가나정밀 회식 예약')
  await result(p, '영수증').click()
  await expectAt(p, M.recent, '영어 화면 · 최근 메시지')
  await expect(count(p)).toHaveText('1 of 3')
  await expect(p.getByTestId('find-older')).toHaveAttribute('aria-label', 'Older message')
  await expect(p.getByTestId('find-close')).toHaveAttribute('aria-label', 'Close find')
  await shot(p, 'f-srj-07-en-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})

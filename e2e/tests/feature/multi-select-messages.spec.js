// 글도 고르기 — AI 답 · 내가 쓴 글도 파일과 섞어 골라 한 맥락으로 새 프로젝트 · 프로젝트로 보내기 · 팀원에게 공유 (change
// openspec/changes/multi-select-messages, spec specs/file-multi-select · chat-to-project). 2026-12-12 대시보드 · PO: 「멀티셀렉트에는 파일이외에
// 생성된 글, 내가 쓴글 모두가 대상이 된다. 그걸 통으로 컨텍스트로 넘겨서 프로젝트를 만들거나 전달할 수 있는 것이다」.
//   F-MSM-01 휴대폰 390: 답을 길게 누르면 답 메뉴 그대로 + 「여러 개 고르기」, 내 글을 길게 누르면 메시지 메뉴(여러 개 고르기 · 글 선택 · 글 복사)
//            → 말풍선 모서리 체크 · 띠 · 글과 파일을 눌러 더하기 · 다시 길게 누르면 「고른 글 · 파일 N개」 묶음 메뉴
//   F-MSM-02 PC 1280: 포인터를 올리면 말풍선 모서리에 체크 칸 · 누르면 고르기 · 글 속 링크는 열리지 않음 · Shift 범위(대화 차례) · Enter ·
//            고르는 중 답의 「⋯」는 묶음 메뉴 · Esc
//   F-MSM-03 휴대폰 밤: 글 · 파일 묶음 → 「새 프로젝트로」 → 카드(가져갈 글 · 가져갈 파일) → 만들기 → 프로젝트 방에 「고른 맥락」 문서(대화 차례 ·
//            누가 썼는지) + 사본, 원칙에 출처 고정
//   F-MSM-04 PC: 「프로젝트로 보내기」 — 글 · 파일, 함께 보는 사람 확인 → 칩 「채팅에서 글 2개 · 파일 1개를 가져왔어요」 · 정하윤도 방에서 읽음
//   F-MSM-05 띠(사례 JSON mixes): 섞은 묶음마다 동작이 몇 개 · 까닭 · 휴대폰 360 · 390 · PC 1280 배치, 하나 남은 글의 「⋯」는 그 글의 메뉴
//   F-MSM-06 PC: 「팀원에게 공유」 — 고른 글 · 파일 이름 · 안내 → 정하윤의 「나에게 온 것」에 글 묶음(차례대로) · 파일
//   F-MSM-07 PC: 「내려받기」는 파일만(글은 뺐다고 알림), 글만 고르면 까닭과 함께 꺼짐
//   F-MSM-08 PC: 고른 것으로 만든 프로젝트(카드 이름 그대로)는 그 방의 첫 말로 이름을 다시 짓는다 — 인사는 두고, 의도를 말하면 그 이름(모델 대역)
//   F-MSM-09 프로젝트 이름 바꾸기: 산출물 상자의 「이름 바꾸기」 · PC 목록 오른쪽 클릭 · 휴대폰 길게 누르기(밤) — 정하윤(함께하는 사람)에게는 없음 · 403
// (모델 대역: 이 파일의 작은 서버가 프로젝트 이름 질문에만 답한다 — 사람의 말에 「시제품 공개」가 있으면 그 의도의 이름, 없으면 빈 이름. 다른 질문은 빈 JSON · 빈 글.
// 실제 모델이 뜻을 읽는 정확도는 이 시험의 대상이 아니다.)
// 자기 스택(lib/localStack.js: 회사 multi-select-messages 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 모델 · 에이전트는 없다(닿지 않는 주소 — 카드의
// 이름은 사람의 첫 글). 메시지 · 파일 카드 · 저장소 객체는 이 파일이 넣는다. 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤, 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/multi-select-messages.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { startStack, REPO, freePort } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/changes/multi-select-messages/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
// the cases the unit test walks too (server/test/pickedWords.test.js MSM-U-01)
const CASES = JSON.parse(fs.readFileSync(path.join(REPO, 'server/test/multi-select-messages-cases.json'), 'utf8'))
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'multi-select-messages'
const STAMP = Date.now().toString(36)
let S, GARAM, HAYUN, PLAN, MEMO, CHAT, admin, FAKE
const TITLE_SAID = '다음 주 시제품 공개 전까지 일정 위험을 줄일 계획을 세우자'
const TITLE_MADE = '가나정밀 시제품 공개 준비'
// the stand-in model (an OpenAI-style chat completions server): the project-title question only, by this file's sentence
function fakeModel(port) {
  const srv = http.createServer((req, res) => {
    let body = ''
    req.on('data', (d) => { body += d })
    req.on('end', () => {
      let b = {}
      try { b = JSON.parse(body || '{}') } catch { /* none */ }
      const sys = String(b.messages?.[0]?.content || '')
      const user = String(b.messages?.at(-1)?.content || '')
      const naming = /프로젝트의 이름을 짓는다|name a project/.test(sys)
      // (anything else: an empty JSON for a JSON question, no words for a free one — never a made-up title or answer)
      const content = naming ? JSON.stringify({ title: user.includes('시제품 공개') ? TITLE_MADE : '' }) : b.response_format ? '{}' : ''
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ id: 'fake', object: 'chat.completion', model: b.model || 'fake', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }))
    })
  })
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok(srv)))
}
const keys = []
const ids = {}

async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
async function put(name, data) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const key = `e2e-${TENANT}/${Date.now().toString(36)}-${keys.length}.${name.split('.').pop()}`
  const { error } = await admin.storage.from('files').upload(key, Buffer.from(data), { upsert: true, contentType: 'application/octet-stream' })
  if (error) throw error
  keys.push(key)
  return `${(await import(path.join(REPO, 'server/config.js'))).config.supabaseUrl}/storage/v1/object/public/files/${key}`
}
let tick = 0
async function msg(threadId, role, kind, content) {
  const [r] = await S.q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, now() - make_interval(secs => $5)) returning id`, [threadId, role, kind, content, 3600 - (tick++) * 2])
  return r.id
}
// the chat of the story: a meeting with 가나정밀 — the person's words, AI answers, a document answer, two documents and a mail's summary (private)
const WORDS = {
  q1: '가나정밀 미팅 자료 정리해 줘',
  a1: '미팅 자료를 정리했어요. 견적은 다음 주 화요일까지 보내기로 했고, 시제품은 12월 셋째 주에 보여 드리기로 했어요. 자세한 일정은 [가나정밀 일정표](https://example.com/gana-schedule) 에 있어요.',
  q2: '시제품 일정에서 위험한 부분만 짚어 줘',
  a2: '# 시제품 일정의 위험\n- 금형 수정이 한 번 더 나오면 1주 밀려요\n- 시험 성적서는 외부 기관이라 3일 걸려요\n- 포장 사양은 아직 정하지 않았어요',
  a3: '네, 화요일 전에 견적서를 한 번 더 볼게요.',
  pv: '받은 메일 요약 — 가나정밀 구매팀이 단가표를 다시 보내 달라고 했어요.',
}
const FILES = { '견적서_가나정밀.md': '# 견적서 — 가나정밀\n', '일정표.md': '# 시제품 일정표\n' }

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const fakePort = freePort(9070)
  FAKE = await fakeModel(fakePort)
  S = await startStack({ tenant: TENANT, apiFrom: 9020, webFrom: 5420, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${fakePort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_PROJECT_OFFERS_PER_MIN: '200', PRO_FILE_SEND_PER_MIN: '200',
  } })
  console.log(`[multi-select-messages] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  // (the shared dev DB goes into recovery mode under load now and then: a 5xx is tried again)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 8 || (e.status && e.status < 500)) throw e; await new Promise((r) => setTimeout(r, 5000)) } } }
  // (this run's own accounts — an account an earlier run left half made, under the dev DB's recovery mode, never gets in the way)
  GARAM = await again(() => S.person(`pro-msm-${STAMP}-owner@uengine.org`, '윤가람'))
  HAYUN = await again(() => S.person(`pro-msm-${STAMP}-hayun@uengine.org`, '정하윤'))
  for (const p of [GARAM, HAYUN]) await again(() => S.join(p))
  // (what an earlier run left — its clean-up cut short by the dev DB's recovery mode: the person's chat would be that one)
  for (const p of [GARAM, HAYUN]) {
    await S.q('delete from pro_threads where user_id=$1', [p.id])
    await S.q(`delete from chat_rooms where participants::text like $1`, [`%${p.id}%`]).catch(() => {})
    await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  }
  ;[CHAT] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning *`, [GARAM.id])
  ids.q1 = await msg(CHAT.id, 'user', 'text', { text: WORDS.q1 })
  ids.a1 = await msg(CHAT.id, 'agent', 'text', { text: WORDS.a1 })
  ids['견적서_가나정밀.md'] = await msg(CHAT.id, 'agent', 'file', { name: '견적서_가나정밀.md', url: await put('견적서_가나정밀.md', FILES['견적서_가나정밀.md']) })
  ids.q2 = await msg(CHAT.id, 'user', 'text', { text: WORDS.q2 })
  ids.a2 = await msg(CHAT.id, 'agent', 'doc', { text: WORDS.a2 })
  ids['일정표.md'] = await msg(CHAT.id, 'agent', 'file', { name: '일정표.md', url: await put('일정표.md', FILES['일정표.md']) })
  ids.a3 = await msg(CHAT.id, 'agent', 'text', { text: WORDS.a3 })
  ids.pv = await msg(CHAT.id, 'agent', 'text', { text: WORDS.pv, private: { owner: GARAM.id } })
  // the projects to send to: 「강의 기획」 (정하윤 in it) and 「개인 메모」
  PLAN = (await call(GARAM, 'POST', '/threads', { text: '강의 기획' })).body
  MEMO = (await call(GARAM, 'POST', '/threads', { text: '개인 메모' })).body
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PLAN.id, HAYUN.id, GARAM.id, TENANT])
  const w = await open(browser, GARAM, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('textarea').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const copies = []
  for (const p of [GARAM, HAYUN].filter(Boolean)) {
    const { data } = await admin.storage.from('files').list(`pgpt-pro/${p.id}`, { limit: 1000 }).catch(() => ({ data: [] }))
    for (const o of data || []) if (o.name && o.id) copies.push(`pgpt-pro/${p.id}/${o.name}`)
  }
  if (keys.length || copies.length) await admin.storage.from('files').remove([...keys, ...copies]).catch(() => {})
  for (const p of [GARAM, HAYUN].filter(Boolean)) {
    await S.q(`delete from chat_rooms where participants::text like $1`, [`%${p.id}%`]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  await S.q('delete from pro_shares where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q(`delete from auth.users where email like $1`, [`pro-msm-${STAMP}-%`]).catch(() => {})
  await S.stop()
  FAKE?.close()
})

async function open(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-artifact-view', 'recent')
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const inside = async (p, loc) => { const b = await loc.boundingBox(); const w = await p.evaluate(() => window.innerWidth); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(w + 1) }
async function longPress(p, el, ms = 700) {
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await calm(p)
  const b = await el.boundingBox()
  const x = b.x + Math.min(b.width / 2, 40), y = b.y + Math.min(b.height / 2, 24)
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
// a message's bubble (an answer, a document answer, a person's words) and a file's row of the chat
const bubble = (p, key) => p.locator(`.row[data-id="${ids[key]}"]`).locator('.bubble, .doc').first()
const mark = (p, key) => p.locator(`.row[data-id="${ids[key]}"] [data-test="pick-mark"]`)
const fileBtn = (p, name) => p.locator(`.filerow[data-file="${name}"] button.file, .frow[data-file="${name}"] button.file`).first()
const bar = (p) => p.locator('[data-test="pick-bar"]')
const count = (p) => p.locator('[data-test="pick-count"]')
const share = (p) => p.locator('[data-test="answer-share"]')
const pickMenu = (p) => p.locator('[data-test="pick-menu"]')
async function chat(p) {
  await p.goto('/chat')
  // (a phone opens on its home: the 「채팅」 tab of the top bar)
  if ((p.viewportSize()?.width || 1280) < 760) await p.locator('.seg button').filter({ hasText: /^(채팅|Chat)$/ }).click()
  await expect(bubble(p, 'a3')).toBeVisible({ timeout: 120_000 })
  await calm(p)
}
// which messages (keys) and files are picked now, in the page's order
const pickedNow = (p) => p.evaluate((all) => {
  const byId = Object.fromEntries(Object.entries(all).map(([k, v]) => [v, k]))
  return [...document.querySelectorAll('.row[data-id]')].filter((r) => r.querySelector('[data-picked]')).map((r) => byId[r.dataset.id]).filter(Boolean)
}, ids)
async function startOnAnswer(p, key = 'a1') {
  await longPress(p, bubble(p, key))
  await expect(share(p)).toBeVisible()
  await share(p).locator('[data-test="answer-share-pick"]').click()
  await expect(bar(p)).toBeVisible()
}

test('F-MSM-01 휴대폰 390: 답 메뉴 · 내 글 메뉴의 「여러 개 고르기」 → 글과 파일을 섞어 고르기 → 묶음 메뉴', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE)
  await chat(p)
  // my own words: held, the message menu (여러 개 고르기 · 글 선택 · 글 복사) — not the browser's selection
  await longPress(p, bubble(p, 'q1'))
  await expect(share(p)).toBeVisible()
  await expect(share(p)).toHaveAttribute('data-mine', '')
  await expect(share(p).locator('h2')).toHaveText('메시지')
  await expect(share(p).locator('[data-test="mine-sub"]')).toHaveText('내가 쓴 글')
  // (「언급하기」 first — the words' chip in the composer: change tablet-longpress-menus)
  await expect(share(p).locator('[role="menu"] > [role="menuitem"]')).toHaveText([/^언급하기/, /^여러 개 고르기/, /^글 선택/, /^글 복사/])
  for (const it of await share(p).locator('[role="menuitem"]').all()) await inside(p, it)
  await shot(p, 'f-msm-01-mine-menu-phone-390')
  await share(p).locator('[data-test="answer-share-close"]').click()
  await expect(bar(p)).toHaveCount(0)
  // an answer: its menu as it was, 「여러 개 고르기」 right after 「프로젝트로 시작」
  await longPress(p, bubble(p, 'a1'))
  await expect(share(p)).toBeVisible()
  const items = await share(p).locator('[role="menu"] > [role="menuitem"]').allInnerTexts()
  const at = items.findIndex((t) => t.startsWith('프로젝트로 시작'))
  expect(at).toBeGreaterThanOrEqual(0)
  expect(items[at + 1]).toMatch(/^여러 개 고르기/)
  await expect(share(p).locator('[data-test="answer-share-pick"]')).toContainText('이 답을 고르고, 다른 글이나 파일을 눌러 더 골라요')
  await shot(p, 'f-msm-01-answer-menu-phone-390')
  await share(p).locator('[data-test="answer-share-pick"]').click()
  await expect(share(p)).toHaveCount(0)
  await expect(count(p)).toHaveText('1개 골랐어요')
  await expect(bar(p)).toContainText('글이나 파일을 누르면 더 고르거나 빼요')
  // every message in words and every file shows its mark — the picked one filled, on the bubble's corner
  await expect(mark(p, 'a1')).toHaveAttribute('data-picked', '1')
  await expect(mark(p, 'q1')).toHaveClass(/\bon\b/)
  await expect(bubble(p, 'a1')).toHaveAttribute('aria-pressed', 'true')
  await expect(bubble(p, 'q1')).toHaveAttribute('aria-pressed', 'false')
  const mb = await mark(p, 'a1').boundingBox()
  const bb = await bubble(p, 'a1').boundingBox()
  expect(Math.abs(mb.x + mb.width / 2 - bb.x)).toBeLessThan(14)
  expect(Math.abs(mb.y + mb.height / 2 - bb.y)).toBeLessThan(14)
  // a tap on my words, a document answer and a file adds them; a tap again takes one out
  await bubble(p, 'q1').tap()
  await bubble(p, 'a2').tap()
  await fileBtn(p, '견적서_가나정밀.md').tap()
  await expect(count(p)).toHaveText('4개 골랐어요')
  await bubble(p, 'a2').tap()
  await expect(count(p)).toHaveText('3개 골랐어요')
  expect(await pickedNow(p)).toEqual(['q1', 'a1', '견적서_가나정밀.md'])
  await expect(p.locator('.composer textarea')).toBeHidden()
  await noSideScroll(p)
  await shot(p, 'f-msm-01-picking-phone-390')
  // held again: the picked things' menu
  await longPress(p, bubble(p, 'q1'))
  const menu = pickMenu(p)
  await expect(menu).toBeVisible()
  await expect(share(p)).toHaveCount(0)
  await expect(menu.locator('h2')).toHaveText('고른 글 · 파일 3개')
  await expect(menu.locator('[data-test="pick-menu-kinds"]')).toHaveText('글 2개 · 파일 1개')
  await expect(menu.locator('.sub')).toContainText('「가나정밀 미팅 자료 정리해 줘」')
  await expect(menu.locator('.sub')).toContainText('견적서_가나정밀.md')
  await expect(menu.locator('[role="menuitem"]')).toHaveText([/^새 프로젝트로 시작/, /^프로젝트로 보내기/, /^팀원에게 공유/, /^내려받기/, /^고르기 끝내기/])
  await expect(menu.locator('[data-test="pick-menu-new-project"]')).toContainText('고른 글과 파일을 한 맥락으로 담아 새 프로젝트를 만들어요')
  for (const it of await menu.locator('[role="menuitem"]').all()) await inside(p, it)
  await shot(p, 'f-msm-01-bulk-menu-phone-390')
  await menu.locator('[data-test="pick-menu-stop"]').click()
  await expect(bar(p)).toHaveCount(0)
  await expect(p.locator('[data-test="pick-mark"].on')).toHaveCount(0)
  await expect(bubble(p, 'a1')).not.toHaveAttribute('aria-pressed', /.*/)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MSM-02 PC 1280: 체크 칸 · 링크는 열리지 않음 · Shift 범위(대화 차례) · Enter · 「⋯」 · Esc', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await chat(p)
  await p.mouse.move(5, 5)
  await expect(mark(p, 'a1')).toBeHidden()
  await bubble(p, 'a1').hover()
  await expect(mark(p, 'a1')).toBeVisible()
  await shot(p, 'f-msm-02-hover-1280')
  await mark(p, 'a1').click()
  await expect(bar(p)).toBeVisible()
  await expect(count(p)).toHaveText('1개 골랐어요')
  // a link in the words picks nothing new and opens nothing (the press is the message's while picking)
  const pages = p.context().pages().length
  await bubble(p, 'a1').locator('a').first().click()
  expect(p.context().pages().length).toBe(pages)
  expect(p.url()).toMatch(/\/chat/)
  // (the press took it out — the picking ends with nothing picked; start again)
  await expect(bar(p)).toHaveCount(0)
  await bubble(p, 'q1').hover()
  await mark(p, 'q1').click()
  // Shift: everything between, in the chat's order — words and files
  await bubble(p, 'a2').click({ modifiers: ['Shift'] })
  expect(await pickedNow(p)).toEqual(['q1', 'a1', '견적서_가나정밀.md', 'q2', 'a2'])
  await expect(count(p)).toHaveText('5개 골랐어요')
  await shot(p, 'f-msm-02-range-1280')
  // the keyboard: Enter on the focused message takes it out
  await bubble(p, 'q2').focus()
  await p.keyboard.press('Enter')
  await expect(count(p)).toHaveText('4개 골랐어요')
  await expect(bubble(p, 'q2')).toHaveAttribute('aria-pressed', 'false')
  // an answer's ⋯ while picking: the picked things' menu (this one picked first)
  await bubble(p, 'a3').hover()
  await p.locator(`.row[data-id="${ids.a3}"] [data-test="msg-more"]`).click()
  await expect(pickMenu(p)).toBeVisible()
  await expect(pickMenu(p).locator('h2')).toHaveText('고른 글 · 파일 5개')
  await pickMenu(p).locator('[data-test="pick-menu-close"]').click()
  await p.keyboard.press('Escape')
  await expect(bar(p)).toHaveCount(0)
  // not picking: a link opens as before, the answer's ⋯ is its menu
  await bubble(p, 'a1').hover()
  await p.locator(`.row[data-id="${ids.a1}"] [data-test="msg-more"]`).click()
  await expect(share(p)).toBeVisible()
  await expect(share(p).locator('[data-test="answer-share-pick"]')).toBeVisible()
  await share(p).locator('[data-test="answer-share-close"]').click()
  // my own words' ⋯ (shown under the pointer)
  await bubble(p, 'q2').hover()
  await p.locator(`.row[data-id="${ids.q2}"] [data-test="mine-more"]`).click()
  await expect(share(p)).toHaveAttribute('data-mine', '')
  await shot(p, 'f-msm-02-mine-menu-1280')
  await share(p).locator('[data-test="answer-share-pick"]').click()
  await expect(count(p)).toHaveText('1개 골랐어요')
  await p.keyboard.press('Escape')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MSM-03 휴대폰 밤: 글 · 파일 → 「새 프로젝트로」 → 카드 → 만들기 → 「고른 맥락」 문서 + 사본', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE, { theme: 'dark' })
  await chat(p)
  await startOnAnswer(p, 'a1')
  await bubble(p, 'q1').tap()
  await fileBtn(p, '견적서_가나정밀.md').tap()
  await bubble(p, 'a2').tap()
  await expect(count(p)).toHaveText('4개 골랐어요')
  await bar(p).locator('[data-test="pick-new-project"]').tap()
  const offer = p.locator('[data-test="project-offer"][data-state="offered"]').last()
  await expect(offer).toBeVisible({ timeout: 60_000 })
  await expect(bar(p)).toHaveCount(0)
  await expect(offer).toContainText('프로젝트로 시작할까요?')
  expect((await S.q('select content from pro_messages where id=$1', [await offer.evaluate((e) => e.closest('.row')?.dataset.id)]))[0].content.text).toBe('고른 글과 파일로 프로젝트를 시작할까요?')
  await expect(offer.locator('[data-test="offer-title"]')).toHaveValue(WORDS.q1)
  await expect(offer.locator('[data-test="offer-words"]')).toContainText('윤가람 · 가나정밀 미팅 자료 정리해 줘')
  await expect(offer.locator('[data-test="offer-words"]')).toContainText('외 1개')
  await expect(offer.locator('[data-test="offer-words"]')).toContainText('대화에 나온 차례대로 문서 하나(「고른 맥락」)로 들어가요')
  await expect(offer.locator('[data-test="offer-files"]')).toContainText('견적서_가나정밀.md')
  await offer.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(p, 'f-msm-03-card-phone-390-dark')
  await offer.locator('[data-test="offer-title"]').fill('가나정밀 시제품 준비')
  await offer.locator('[data-test="offer-make"]').tap()
  const done = p.locator('[data-test="offer-made"]').last()
  await expect(done).toBeVisible({ timeout: 60_000 })
  await expect(done.locator('[data-test="offer-files-made"]')).toHaveText('글 3개(「고른 맥락」 문서) · 파일 1개를 담았어요')
  await done.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(p, 'f-msm-03-made-phone-390-dark')
  const pid = await done.getAttribute('data-project')
  const cards = await S.q(`select content from pro_messages where thread_id=$1 and kind='file' order by created_at`, [pid])
  expect(cards.map((c) => c.content.name)).toEqual([`고른 맥락 · ${WORDS.q1}.md`, '견적서_가나정밀.md'])
  expect(cards[0].content.bundle.items.map((x) => x.messageId)).toEqual([ids.q1, ids.a1, ids.a2])
  const text = await (await fetch(cards[0].content.url)).text()
  // the chat's order, who wrote each, the words as written, the file where it was
  const pos = [`**윤가람**\n\n${WORDS.q1}`, `**AI**\n\n${WORDS.a1}`, '📎 **파일** · 견적서_가나정밀.md', '**AI**\n\n# 시제품 일정의 위험'].map((s) => text.indexOf(s))
  expect(pos.every((x) => x > 0), JSON.stringify(pos)).toBe(true)
  expect([...pos].sort((a, b) => a - b)).toEqual(pos)
  expect(await (await fetch(cards[1].content.url)).text()).toBe(FILES['견적서_가나정밀.md'])
  // the plan says where the context is (pinned)
  const plan = await call(GARAM, 'GET', `/threads/${pid}/note`)
  expect(plan.status).toBe(200)
  expect(JSON.stringify(plan.body)).toContain('고른 맥락')
  // the originals stay
  expect((await S.q(`select count(*)::int n from pro_messages where id = any($1::uuid[])`, [[ids.q1, ids.a1, ids.a2, ids['견적서_가나정밀.md']]]))[0].n).toBe(4)
  await done.locator('[data-test="offer-open"]').tap()
  const doc = p.locator(`.filerow[data-file="고른 맥락 · ${WORDS.q1}.md"]`)
  await expect(doc).toBeVisible({ timeout: 60_000 })
  await expect(fileBtn(p, '견적서_가나정밀.md')).toBeVisible()
  await shot(p, 'f-msm-03-project-phone-390-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MSM-04 PC: 「프로젝트로 보내기」 — 글 · 파일, 함께 보는 사람 확인 → 칩 · 문서 · 사본 · 정하윤도 읽음', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await chat(p)
  await bubble(p, 'q2').hover()
  await mark(p, 'q2').click()
  await bubble(p, 'a2').click()
  await fileBtn(p, '일정표.md').click()
  await expect(count(p)).toHaveText('3개 골랐어요')
  await bar(p).locator('[data-test="pick-to-project"]').click()
  const sheet = p.locator('[data-test="send-project"]')
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('.sub')).toHaveText('고른 글 2개 · 파일 1개')
  await sheet.locator(`[data-test="send-project-option"][data-project="${PLAN.id}"]`).click()
  await expect(sheet.locator('[data-test="send-project-head"]')).toHaveText('「강의 기획」으로 글 2개 · 파일 1개를 보내요')
  await expect(sheet.locator('[data-test="send-project-files"] li')).toHaveText([`나 · ${WORDS.q2}`, 'AI · 시제품 일정의 위험', '일정표.md'])
  await expect(sheet.locator('[data-test="send-project-words-note"]')).toBeVisible()
  await expect(sheet.locator('[data-test="send-project-people"]')).toContainText('이 사람들도 고른 글과 파일을 보게 돼요')
  await sheet.locator('[data-test="send-project-ok"]').check()
  await shot(p, 'f-msm-04-confirm-1280')
  await sheet.locator('[data-test="send-project-go"]').click()
  await expect(sheet).toHaveCount(0)
  await expect(p.locator('[data-testid="chat-notice"]')).toHaveText('「강의 기획」 프로젝트로 글 2개 · 파일 1개를 보냈어요')
  await expect(bar(p)).toHaveCount(0)
  await p.goto(`/projects/${PLAN.id}`)
  await expect(p.locator('[data-test="from-chat"]')).toContainText('채팅에서 글 2개 · 파일 1개를 가져왔어요')
  const docName = `고른 맥락 · ${WORDS.q2}.md`
  await expect(p.locator(`.filerow[data-file="${docName}"]`)).toBeVisible()
  await expect(fileBtn(p, '일정표.md')).toBeVisible()
  await shot(p, 'f-msm-04-project-1280')
  // 정하윤 (in the project) reads the document and the copy in its room
  const seen = await call(HAYUN, 'GET', `/threads/${PLAN.id}/messages`)
  expect(seen.status).toBe(200)
  const files = seen.body.filter((m) => m.kind === 'file')
  expect(files.map((m) => m.content.name)).toEqual([docName, '일정표.md'])
  const text = await (await fetch(files[0].content.url)).text()
  expect(text.indexOf(`**윤가람**\n\n${WORDS.q2}`)).toBeGreaterThan(0)
  expect(text.indexOf('**AI**\n\n# 시제품 일정의 위험')).toBeGreaterThan(text.indexOf(WORDS.q2))
  expect(text).not.toContain(WORDS.pv)
  // again: 「이미 있어요」, nothing twice (HTTP)
  const again = await call(GARAM, 'POST', '/files/to-project', { ids: [ids.q2, ids.a2, ids['일정표.md']], project: PLAN.id, membersOk: true })
  expect(again.status).toBe(200)
  expect(again.body.skipped.map((s) => s.why)).toEqual(['already', 'already', 'already'])
  // someone else may not send my words (404 — not theirs to read, not their project)
  expect((await call(HAYUN, 'POST', '/files/to-project', { ids: [ids.q1], project: PLAN.id, membersOk: true })).status).toBe(404)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MSM-05 띠(사례 JSON mixes): 묶음마다 동작 · 까닭 · 배치, 하나 남은 글의 「⋯」', async ({ browser }) => {
  // the cases' messages, as this chat has them
  const of = { 'mine-text': 'q1', 'answer-text': 'a1', 'answer-doc': 'a2', 'private-text': 'pv', file: '견적서_가나정밀.md' }
  const press = async (p, k, touch) => { const loc = ids[k] && !k.includes('.') ? bubble(p, k) : fileBtn(p, k); await (touch ? loc.tap() : loc.click()) }
  for (const view of [{ id: 'phone-360', opts: { ...PHONE, viewport: { width: 360, height: 780 } } }, { id: 'phone-390-dark', opts: PHONE, theme: 'dark' }, { id: 'desk-1280', opts: DESK }]) {
    const p = await open(browser, GARAM, view.opts, { theme: view.theme || 'light' })
    await chat(p)
    const touch = !!view.opts.hasTouch
    for (const x of CASES.mixes) {
      const keys = x.pick.map((k) => of[k])
      if (touch) await startOnAnswer(p, keys[0] === '견적서_가나정밀.md' ? 'a3' : keys[0])
      else { const k0 = keys[0]; const host = k0.includes('.') ? fileBtn(p, k0) : bubble(p, k0); await host.hover(); await (k0.includes('.') ? host.locator('[data-test="pick-mark"]') : mark(p, k0)).click() }
      // (a file first on a phone: started from another answer, which is taken out again)
      if (touch && keys[0] === '견적서_가나정밀.md') { await press(p, keys[0], touch); await bubble(p, 'a3').tap() }
      for (const k of keys.slice(1)) await press(p, k, touch)
      await expect(count(p)).toHaveText(`${x.n}개 골랐어요`)
      const b = bar(p)
      for (const [t, k] of [['pick-new-project', 'project'], ['pick-share', 'share'], ['pick-download', 'download']]) {
        const a = b.locator(`[data-test="${t}"]`)
        if (x[k]) await expect(a, `${x.id} ${t}`).not.toHaveAttribute('aria-disabled', 'true')
        else await expect(a, `${x.id} ${t}`).toHaveAttribute('aria-disabled', 'true')
        if (x.why[k]) await expect(a).toHaveAttribute('title', x.why[k])
        await inside(p, a)
        expect(await a.evaluate((e) => { const s = e.querySelector('span'); return s.scrollWidth <= s.clientWidth + 1 })).toBe(true)
      }
      await expect(b).toHaveAttribute('aria-label', `고른 ${x.kind}`)
      await noSideScroll(p)
      if (x.id === 'words-and-files' || (x.id === 'words-only' && view.id === 'phone-360')) await shot(p, `f-msm-05-bar-${x.id}-${view.id}`)
      await b.locator('[data-test="pick-close"]').click()
      await expect(b).toHaveCount(0)
    }
    // one message left: the bar's ⋯ is that message's own menu
    if (touch) await startOnAnswer(p, 'a1')
    else { await bubble(p, 'a1').hover(); await mark(p, 'a1').click() }
    await bar(p).locator('[data-test="pick-more"]').click()
    await expect(share(p)).toBeVisible()
    await expect(share(p).locator('[data-test="answer-share-pick"]')).toHaveCount(0)
    await share(p).locator('[data-test="answer-share-close"]').click()
    await bar(p).locator('[data-test="pick-close"]').click()
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-MSM-06 PC: 「팀원에게 공유」 — 글 · 파일이 차례대로, 정하윤의 「나에게 온 것」', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await chat(p)
  await bubble(p, 'q1').hover()
  await mark(p, 'q1').click()
  await bubble(p, 'a1').click()
  await fileBtn(p, '견적서_가나정밀.md').click()
  await expect(count(p)).toHaveText('3개 골랐어요')
  await bar(p).locator('[data-test="pick-share"]').click()
  const dlg = p.getByRole('dialog', { name: '팀원에게 공유' })
  await expect(dlg).toBeVisible()
  await expect(dlg.locator('p.files')).toContainText('「가나정밀 미팅 자료 정리해 줘」')
  await expect(dlg.locator('p.files')).toContainText('견적서_가나정밀.md')
  await expect(dlg.locator('[data-test="share-words-note"]')).toHaveText('고른 글은 차례대로 메시지 하나로, 파일은 받는 분만 열 수 있게 보내요')
  await expect(bar(p)).toHaveCount(0)
  await dlg.locator('button.row', { hasText: '정하윤' }).first().click()
  await dlg.locator('textarea.note').fill('미팅 전에 한 번 봐 주세요')
  await shot(p, 'f-msm-06-share-1280')
  await dlg.locator('button.send').click()
  await expect(dlg).toHaveCount(0, { timeout: 60_000 })
  // 정하윤's 나에게 온 것: the words (kind answer — the picked ones in the chat's order, the file where it was) and the file's share
  let items = []
  await expect.poll(async () => { items = (await call(HAYUN, 'GET', '/team/inbox')).body || []; return items.filter((m) => m.sender?.id === GARAM.id).length }, { timeout: 60_000 }).toBeGreaterThanOrEqual(2)
  const words = items.find((m) => m.kind === 'answer')
  const file = items.find((m) => m.kind === 'share')
  expect(words?.answer?.title).toBe(`고른 맥락 · ${WORDS.q1}`)
  const t = words.answer.text
  expect(t.indexOf(`**윤가람**\n\n${WORDS.q1}`)).toBeGreaterThan(0)
  expect(t.indexOf(`**AI**\n\n${WORDS.a1}`)).toBeGreaterThan(t.indexOf(WORDS.q1))
  expect(t.indexOf('📎 **파일** · 견적서_가나정밀.md')).toBeGreaterThan(t.indexOf(WORDS.a1))
  expect(file?.artifacts?.[0]?.name).toBe('견적서_가나정밀.md')
  expect(words.answer.bundle).toBe(true)
  expect(t).toContain('파일은 이 메시지 다음에 따로 보내요')
  // (her notice says 「고른 글」 — people's words are in it, not only an AI answer)
  const notes = (await call(HAYUN, 'GET', '/notifications')).body || []
  expect(notes.some((n) => /윤가람님이 고른 글 「고른 맥락 · 가나정밀 미팅 자료 정리해 줘」[을를] 공유했어요/.test(n.title || ''))).toBe(true)
  expect(file?.body).toBe('미팅 전에 한 번 봐 주세요')
  // words only, with a note: the note is on the words, marked as a share's note (the handed-over work's card reads it — not team assist)
  const only = await call(GARAM, 'POST', '/team/share', { to: [{ type: 'user', id: HAYUN.id }], messageIds: [ids.q2], note: '이 일정 위험 같이 봐 주세요' })
  expect(only.status).toBe(200)
  const ready = await S.q('select intent from pro_room_suggestions limit 0').then(() => true, () => false)
  const [rowW] = await S.q('select messages from chats where uuid=$1', [only.body.sent[0].messageId])
  expect(rowW.messages.pgpt.kind).toBe('answer')
  expect(rowW.messages.content).toBe('이 일정 위험 같이 봐 주세요')
  if (ready) expect(rowW.messages.pgpt.context?.intent).toBe('handover')
  // 정하윤's messenger shows the words as the answer's card
  const h = await open(browser, HAYUN, DESK)
  await h.goto('/chat')
  await h.locator('button.msg-btn').click()
  await h.locator('.ms').waitFor()
  await h.locator('[data-test="msg-chip-forme"]').click().catch(() => {})
  const item = h.locator('.ms [data-test="forme-item"]').first()
  await expect(item).toBeVisible({ timeout: 30_000 })
  await shot(h, 'f-msm-06-received-1280')
  await h.context().close()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MSM-07 PC: 「내려받기」는 파일만 · 글만 고르면 꺼짐', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await chat(p)
  await bubble(p, 'a1').hover()
  await mark(p, 'a1').click()
  await fileBtn(p, '일정표.md').click()
  await expect(count(p)).toHaveText('2개 골랐어요')
  await bar(p).locator('[data-test="pick-more"]').count().then((n) => expect(n).toBe(0))
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120_000 }), bar(p).locator('[data-test="pick-download"]').click()])
  expect(dl.suggestedFilename()).toBe('일정표.md')
  expect(fs.readFileSync(await dl.path(), 'utf8')).toBe(FILES['일정표.md'])
  await expect(p.locator('[data-testid="chat-notice"]')).toHaveText('내려받았어요 · 글은 빼고 파일만 받아요')
  await expect(bar(p)).toHaveCount(0)
  await shot(p, 'f-msm-07-download-1280')
  // words only: no download, said on the button
  await bubble(p, 'a1').hover()
  await mark(p, 'a1').click()
  await bubble(p, 'q1').click()
  await expect(bar(p).locator('[data-test="pick-download"]')).toHaveAttribute('aria-disabled', 'true')
  await expect(bar(p).locator('[data-test="pick-download"]')).toHaveAttribute('title', '글은 내려받지 않아요 · 파일만 받아요')
  await p.keyboard.press('Escape')
  expect(p.errors).toEqual([])
  await p.context().close()
})


test('F-MSM-08 PC: 고른 것으로 만든 프로젝트는 그 방의 첫 말로 이름을 다시 짓는다 — 인사는 두고, 의도를 말하면', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await chat(p)
  await bubble(p, 'q2').hover()
  await mark(p, 'q2').click()
  await bubble(p, 'a2').click()
  await bar(p).locator('[data-test="pick-new-project"]').click()
  const offer = p.locator('[data-test="project-offer"][data-state="offered"]').last()
  await expect(offer).toBeVisible({ timeout: 60_000 })
  // (the card's name left as it is — no name of the person's own: provisional until the room's first words)
  await expect(offer.locator('[data-test="offer-title"]')).toHaveValue(WORDS.q2)
  // (this card's own row — an earlier test's made card is in the chat too)
  const oid = await offer.evaluate((e) => e.closest('.row')?.dataset.id)
  await offer.locator('[data-test="offer-make"]').click()
  const done = p.locator(`.row[data-id="${oid}"] [data-test="offer-made"]`)
  await expect(done).toBeVisible({ timeout: 60_000 })
  const pid = await done.getAttribute('data-project')
  await done.locator('[data-test="offer-open"]').click()
  const row = p.locator(`.plist [data-project="${pid}"]`)
  await expect(row).toContainText(WORDS.q2, { timeout: 30_000 })
  await shot(p, 'f-msm-08-provisional-1280')
  const box = p.locator('[data-test="chat-composer"] textarea').last()
  // a greeting says nothing of what the project is for: the name stays
  await box.fill('안녕하세요')
  await box.press('Enter')
  await p.waitForTimeout(4000)
  await expect(row).toContainText(WORDS.q2)
  // the words that say it: the name follows them (the list on screen too — the 'thread' event)
  await box.fill(TITLE_SAID)
  await box.press('Enter')
  await expect(row).toContainText(TITLE_MADE, { timeout: 30_000 })
  const [t] = await S.q('select title from pro_threads where id=$1', [pid])
  expect(t.title).toBe(TITLE_MADE)
  const [chip] = await S.q(`select content from pro_messages where thread_id=$1 and kind='chip' and content ? 'titleAuto'`, [pid])
  expect(chip.content.titleAuto.state).toBe('done')
  await shot(p, 'f-msm-08-named-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MSM-09 프로젝트 이름 바꾸기 — 산출물 상자 · PC 목록 오른쪽 클릭 · 휴대폰 길게 누르기(밤) · 함께하는 사람에게는 없음', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto(`/projects/${PLAN.id}`)
  // the box under the 산출물 button: the project's name and 「이름 바꾸기」
  const pile = p.locator('[data-test="pile"]')
  await expect(pile).toBeVisible({ timeout: 60_000 })
  await pile.click({ force: true })
  const box = p.locator('[data-test="pile-box"]')
  await expect(box.locator('[data-test="pile-project-title"]')).toContainText('강의 기획')
  await shot(p, 'f-msm-09-box-1280')
  await box.locator('[data-test="pile-project-rename"]').click()
  const sheet = p.locator('[data-test="project-rename"]')
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('[data-test="project-rename-input"]')).toHaveValue('강의 기획')
  await sheet.locator('[data-test="project-rename-input"]').fill('가나정밀 강의 기획')
  await shot(p, 'f-msm-09-sheet-1280')
  await sheet.locator('[data-test="project-rename-save"]').click()
  await expect(sheet).toHaveCount(0)
  await expect(p.locator('[data-testid="chat-notice"]')).toHaveText('프로젝트 이름을 「가나정밀 강의 기획」으로 바꿨어요')
  await expect(p.locator(`.plist [data-project="${PLAN.id}"]`)).toContainText('가나정밀 강의 기획')
  // the list: a right-click — 「이름 바꾸기」 in the row's menu (before 「삭제」); Esc · 취소 changes nothing
  await p.keyboard.press('Escape')
  await p.locator(`.plist [data-project="${MEMO.id}"]`).click({ button: 'right' })
  const menu = p.locator('[data-testid="row-menu"]')
  await expect(menu.locator('[role="menuitem"]')).toHaveText([/이름 바꾸기/, /삭제/])
  await shot(p, 'f-msm-09-list-menu-1280')
  await menu.locator('[data-testid="row-menu-rename"]').click()
  await sheet.locator('[data-test="project-rename-input"]').fill('바꾸지 않을 이름')
  await sheet.locator('[data-test="project-rename-cancel"]').click()
  expect((await S.q('select title from pro_threads where id=$1', [MEMO.id]))[0].title).toBe('개인 메모')
  // (empty: not saved, said so)
  await p.locator(`.plist [data-project="${MEMO.id}"]`).click({ button: 'right' })
  await menu.locator('[data-testid="row-menu-rename"]').click()
  await sheet.locator('[data-test="project-rename-input"]').fill('   ')
  await expect(sheet.locator('[data-test="project-rename-save"]')).toBeDisabled()
  await sheet.locator('[data-test="project-rename-close"]').click()
  expect(p.errors).toEqual([])
  await p.context().close()
  // a phone (밤): the list's row held — the same menu, 「이름 바꾸기」
  const m = await open(browser, GARAM, PHONE, { theme: 'dark' })
  await m.goto('/projects')
  const prow = m.locator(`.plist [data-project="${MEMO.id}"]`)
  await expect(prow).toBeVisible({ timeout: 60_000 })
  await longPress(m, prow)
  await expect(m.locator('[data-testid="row-menu-rename"]')).toBeVisible()
  await shot(m, 'f-msm-09-list-hold-phone-390-dark')
  await m.locator('[data-testid="row-menu-rename"]').click()
  await m.locator('[data-test="project-rename-input"]').fill('가나정밀 개인 메모')
  await m.locator('[data-test="project-rename-save"]').click()
  await expect(prow).toContainText('가나정밀 개인 메모')
  await shot(m, 'f-msm-09-renamed-phone-390-dark')
  await m.context().close()
  // 정하윤 (in 「가나정밀 강의 기획」, not its owner): no 「이름 바꾸기」 — 「프로젝트에서 나가기」 as before; the server refuses (403)
  const h = await open(browser, HAYUN, DESK)
  await h.goto(`/projects/${PLAN.id}`)
  const hrow = h.locator(`.plist [data-project="${PLAN.id}"]`)
  await expect(hrow).toBeVisible({ timeout: 60_000 })
  await hrow.click({ button: 'right' })
  await expect(h.locator('[data-testid="row-menu-leave"]')).toBeVisible()
  await expect(h.locator('[data-testid="row-menu-rename"]')).toHaveCount(0)
  await h.keyboard.press('Escape')
  await h.locator('[data-test="pile"]').click({ force: true })
  await expect(h.locator('[data-test="pile-project-title"]')).toContainText('가나정밀 강의 기획')
  await expect(h.locator('[data-test="pile-project-rename"]')).toHaveCount(0)
  const no = await call(HAYUN, 'PATCH', `/threads/${PLAN.id}`, { title: '정하윤의 이름' })
  expect(no.status).toBe(403)
  expect(no.body.code).toBe('not_owner')
  await h.context().close()
})

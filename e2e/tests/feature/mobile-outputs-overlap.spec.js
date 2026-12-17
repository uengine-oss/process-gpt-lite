// 휴대폰에서 떠 있는 「산출물」 단추(산출물 묶음)가 맨 아래 실행 카드를 가리지 않게 (변경 openspec/changes/mobile-outputs-button-overlap — 2026-12-17
// lite/local-agent-followup-progress 영상 녹화 중 발견: 휴대폰 대화 화면에서 묶음이 「내 PC」 실행 카드의 아래쪽을 가렸다. 묶음 자리는
// lite/pile-lower-more-room 의 결정 그대로 — 입력 상자 바로 위 오른쪽 구석. 규칙 src/artifactScope.js pileRoom, 스펙 chat-artifacts
// 「좁으면 입력창을 가리지 않는 더미」). 고치기 전에는 화면 자판이 올라와 있는 동안 목록이 묶음 몫의 공간을 비우지 않아(0) 맨 아래 카드의 오른쪽
// 아래가 묶음 밑에 깔렸다.
//   F-MOO-01 휴대폰 390 채팅(산출물 2), 맨 아래 「내 PC」 실행 카드(실행 중 · 「끝내기」): 자판이 내려가 있으면 카드의 아래 끝이 묶음(파일 수 배지
//            포함)보다 위 — 밝은 · 밤(회귀: 고치기 전에도 통과)
//   F-MOO-02 같은 화면에서 입력창을 눌러 자판이 올라오면: 목록은 맨 아래에 머물고 카드의 아래 끝이 여전히 묶음보다 위, 카드의 오른쪽 아래 ·
//            「끝내기」를 누르면 묶음이 아닌 카드, 묶음은 입력 상자 바로 위 그대로, 보내기 · 마이크 · 「+」 를 가리지 않음 → 자판이 내려가도 그대로
//            — 밝은 · 밤(고치기 전 코드에서는 실패: 카드 아래 끝이 묶음 위 끝보다 아래)
//   F-MOO-03 휴대폰 390 프로젝트 방(산출물 3 · 「산출물 · 원칙」), 맨 아래 실행 카드: 자판이 올라와도 · 내려가도 같은 조건
//   F-MOO-04 휴대폰 390 채팅, 실행 카드 아래로 다른 이야기가 이어진 뒤 그 실행에 추가 요청(#298 local-agent-followup-progress — 카드가 그 말풍선
//            아래로 옮겨짐): 목록은 맨 아래에 머물고 옮겨진 카드의 아래 끝이 묶음보다 위 — 녹화 장면의 흐름. 추가 요청 · 카드의 새 상태는 서버
//            이벤트 대신 화면의 상태(app.messages)에 넣는다(실제 PC 앱 · CLI 없이 — 카드 자리는 화면의 규칙 src/localFollowup.js 가 정한다)
// 자기 스택(lib/localStack.js: 회사 mob-outputs-ui 의 BFF + Vite, 8986 · 5386 부터 빈 곳)을 띄우고 지운다. 모델 · 에이전트는 부르지 않는다.
// 방 · 메시지 · 파일 카드 · 실행 카드(서버가 쓰는 local_run 카드 모양 — 실제 PC 앱 없이)는 DB 에 바로 넣는다. 화면 자판은 Playwright 에 없어
// 보이는 높이를 줄여 흉내 낸다(F-PLR-06 과 같음). 사람 · 회사는 지어낸 것이다(윤가람, 가나정밀).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run moo -- npx playwright test --project=feature tests/feature/mobile-outputs-overlap.spec.js --workers=1
//   고치기 전 코드와 비교: origin/main 작업 트리에 이 파일을 두고 MOO_BEFORE=1 MOO_SHOTS=<이 저장소>/openspec/specs/chat-artifacts/e2e/results
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

const BEFORE = !!process.env.MOO_BEFORE
test.describe.configure({ mode: BEFORE ? 'default' : 'serial', timeout: 240_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = process.env.MOO_SHOTS || path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const PFX = BEFORE ? 'moo-00-before-' : 'moo-'
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'mob-outputs-ui'
const CHAT_FILES = ['출장비 12월.xlsx', '영수증 목록.md']
const ROOM_FILES = ['라인1 점검표.xlsx', '유압 점검 기록.md', '1차 보고서 초안.docx']
let S, GARAM, MAIN, PRJ

// a chat run of 「내 PC」 Codex as the server writes it (lib/localAgents/chat.js cardOf): running, its turn done, waiting for its person to end it
const runCard = (words) => ({
  jobId: crypto.randomUUID(), chat: true, kind: 'chat', state: 'running', agent: 'codex', label: 'Codex', person: '윤가람', device: '윤가람의 맥',
  text: '내 PC 에서 Codex 실행 중 (윤가람의 맥)', startedAt: new Date(Date.now() - 125_000).toISOString(), idleUntil: new Date(Date.now() + 30 * 60_000).toISOString(),
  lines: Array.from({ length: 12 }, (_, i) => (i % 3 ? { kind: 'tool', text: `Bash sleep ${i}` } : { kind: 'text', text: `${i / 3 + 1}단계 — 출장비 표를 날짜별로 정리하는 중` })),
  steers: [], suggestions: [], conversation: false, terminal: false, terminalSoon: false, words, worker: true, owner: '윤가람', files: [], activity: '', canSuggest: false,
})
const at = (m) => `now() - interval '${m} minutes'`
async function seed() {
  await S.q('delete from pro_messages where thread_id=$1', [MAIN.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [MAIN.id])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, ${at(9)}), ($1,'agent','text',$3, ${at(8)})`,
    [MAIN.id, { text: '이번 달 출장비 정리해 줘' }, { text: '12월 출장비 표와 영수증 목록을 파일로 만들었어요.' }])
  for (const [i, name] of CHAT_FILES.entries()) await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, ${at(7 - i)})`, [MAIN.id, { name, type: 'application/octet-stream' }])
  const ask = '결재 올릴 수 있게 세 줄 요약도 붙여 줘'
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, ${at(3)}), ($1,'agent','local_run',$3, ${at(2)})`, [MAIN.id, { text: ask }, runCard(ask)])
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GARAM.id])
  ;[{ id: PRJ }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [GARAM.id, '가나정밀 설비 점검'])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, ${at(20)}), ($1,'agent','text',$3, ${at(19)})`,
    [PRJ, { text: '라인1 · 라인2 점검 자료를 정리해 줘' }, { text: '라인1 점검표와 유압 점검 기록을 정리하고, 1차 보고서 초안을 만들었어요.' }])
  for (const [i, name] of ROOM_FILES.entries()) await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, ${at(18 - i)})`, [PRJ, { name, type: 'application/octet-stream' }])
  const ask2 = '보고서 초안에 라인2 조치 항목도 넣어 줘'
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, ${at(3)}), ($1,'agent','local_run',$3, ${at(2)})`, [PRJ, { text: ask2 }, runCard(ask2)])
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8986, webFrom: Number(process.env.RT_WEB_FROM) || 5386,
    env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_TZ: 'Asia/Seoul' } })
  GARAM = await S.person(`pro-rt-${TENANT}-a@people-mail.test`, '윤가람')
  await S.join(GARAM)
  ;[MAIN] = await S.api(GARAM.token, '/threads')
  await seed()
  // (a fresh stack compiles the app the first time: warmed once)
  const w = await open(browser)
  await w.goto('/chat', { timeout: 240_000 })
  // (a phone opens on 홈: the chat is its own tab)
  await w.locator('.seg button').filter({ hasText: '채팅' }).click({ timeout: 240_000 })
  await ta(w).waitFor({ timeout: 240_000 })
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  if (GARAM) {
    for (const [sql, args] of [['delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GARAM.id]], ['delete from pro_threads where user_id=$1', [GARAM.id]],
      ['delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GARAM.id]], ['delete from pro_team_members where tenant_id=$1', [TENANT]], ['delete from pro_profile where user_id::text=$1', [GARAM.id]],
      ['delete from users where tenant_id=$1', [TENANT]], ['delete from auth.users where id::text=$1', [GARAM.id]], ['delete from tenants where id=$1', [TENANT]]]) await S.q(sql, args).catch(() => {})
  }
  await S.stop()
})

// ---- the page ----
async function open(browser, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...PHONE, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    // (the weather card's place: a made-up city)
    localStorage.setItem('pgpt-pro-place', JSON.stringify({ lat: 36.35, lon: 127.38, place: 'Gana City, KR', approx: true }))
  }, [JSON.stringify(GARAM.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const composer = (p) => p.locator('.col > .foot [data-test="chat-composer"]').first()
const ta = (p) => composer(p).locator('textarea')
const box = (p) => composer(p).locator('.box')
const card = (p) => p.locator('.col > .msgs .lr').last()
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const settle = async (p) => { await calm(p); await p.waitForTimeout(500); await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))) }
const shot = async (p, name) => { await settle(p); await p.screenshot({ path: path.join(SHOTS, `${PFX}${name}.png`) }) }
async function chat(p) {
  await p.goto('/chat')
  // (a phone opens on 홈: the chat is its own tab)
  await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await ta(p).waitFor({ timeout: 60_000 })
  await expect(card(p)).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('.astack')).toBeVisible({ timeout: 30_000 })
  await settle(p)
}
async function room(p) {
  await p.goto(`/projects/${PRJ}`)
  await ta(p).waitFor({ timeout: 60_000 })
  await expect(card(p)).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('.astack')).toBeVisible({ timeout: 30_000 })
  await settle(p)
}
// A phone's on-screen keyboard (Playwright has none): what is visible gets shorter by the keyboard's height (as F-PLR-06)
async function keyboard(p, up) {
  const v = p.viewportSize()
  if (up && !p.kbFrom) { p.kbFrom = v; await p.setViewportSize({ width: v.width, height: v.height - Math.min(324, Math.round(v.height / 2)) }) }
  if (!up && p.kbFrom) { await p.setViewportSize(p.kbFrom); p.kbFrom = null }
}
// where things are: the run card, the pile with its count's badge, the composer's box, how far the list is from its bottom, the room it keeps
const where = (p) => p.evaluate(() => {
  const r = (el) => { const b = el?.getBoundingClientRect(); return b ? { x: b.x, y: b.y, w: b.width, h: b.height, top: b.top, bottom: b.bottom, right: b.right } : null }
  const cards = document.querySelectorAll('.col > .msgs .lr'), s = document.querySelector('.astack'), c = document.querySelector('.astack .count')
  const msgs = document.querySelector('.col > .msgs')
  const pile = r(s)
  if (pile && c) pile.top = Math.min(pile.top, c.getBoundingClientRect().top)
  return { H: innerHeight, card: r(cards[cards.length - 1]), fin: r(cards[cards.length - 1]?.querySelector('[data-test="local-run-finish"]')), pile,
    box: r(document.querySelector('.col > .foot .composer > .box')), fromEnd: Math.round(msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight),
    room: document.querySelector('.col').style.getPropertyValue('--aside-room'), listEnd: parseFloat(getComputedStyle(msgs).paddingBottom) }
})
// what is on top at a point: the pile, the card (a button in it: its test id), or something else
const under = (p, x, y) => p.evaluate(([x, y]) => {
  const e = document.elementFromPoint(x, y)
  if (e?.closest('.astack')) return 'pile'
  const b = e?.closest('button')
  if (b && e.closest('.lr')) return b.getAttribute('data-test') || 'card-button'
  return e?.closest('.lr') ? 'card' : e?.tagName || null
}, [x, y])
// the card clear of the pile: its bottom over the pile's top (the badge's), its bottom-right corner and its 「끝내기」 the card's own
async function cardClear(p, what) {
  const w = await where(p)
  console.log(`[${what}]${BEFORE ? ' BEFORE' : ''} card ${Math.round(w.card.top)}–${Math.round(w.card.bottom)} · pile ${Math.round(w.pile.top)}–${Math.round(w.pile.bottom)} · box ${Math.round(w.box.top)} · H ${w.H} · fromEnd ${w.fromEnd} · room ${w.room} · listEnd ${w.listEnd}`)
  expect(w.fromEnd, `${what}: the list stays at its bottom`).toBeLessThanOrEqual(2)
  expect(w.card.bottom, `${what}: the run card ends over the pile (card bottom ${Math.round(w.card.bottom)}, pile top ${Math.round(w.pile.top)})`).toBeLessThanOrEqual(w.pile.top + 0.5)
  expect(await under(p, w.card.right - 8, w.card.bottom - 8), `${what}: the card's bottom-right corner`).not.toBe('pile')
  expect(await under(p, w.fin.x + w.fin.w / 2, w.fin.y + w.fin.h / 2), `${what}: 「끝내기」`).toBe('local-run-finish')
  return w
}
// the pile right over the box (pile-lower-more-room: 4~14px), the composer's buttons pressable
async function pileInPlace(p, what) {
  const w = await where(p)
  const gap = Math.round(w.box.top - w.pile.bottom)
  expect(gap, `${what}: the pile right over the box (gap ${gap})`).toBeGreaterThanOrEqual(4)
  expect(gap, `${what}: the pile right over the box (gap ${gap})`).toBeLessThanOrEqual(14)
  for (const t of ['composer-plus', 'composer-mic']) {
    const b = await composer(p).getByTestId(t).boundingBox()
    expect(await p.evaluate(([x, y]) => !document.elementFromPoint(x, y)?.closest('.astack'), [b.x + b.width / 2, b.y + b.height / 2]), `${what}: ${t} free`).toBe(true)
  }
  return w
}
const noSideScroll = async (p) => expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)

test('F-MOO-01 휴대폰 390 채팅 — 자판이 내려가 있으면 맨 아래 실행 카드의 아래 끝이 산출물 묶음보다 위(밝은 · 밤)', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, { theme })
    await chat(p)
    await cardClear(p, `F-MOO-01 ${theme}`)
    await pileInPlace(p, `F-MOO-01 ${theme}`)
    await noSideScroll(p)
    await shot(p, `01-chat-${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-MOO-02 휴대폰 390 채팅 — 자판이 올라와도 맨 아래 실행 카드를 묶음이 가리지 않고, 묶음은 입력 상자 바로 위 그대로(밝은 · 밤)', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, { theme })
    await chat(p)
    const down = await where(p)
    await ta(p).tap()
    await keyboard(p, true)
    await ta(p).fill('합계 줄도 굵게')
    await settle(p)
    await shot(p, `02-chat-keyboard-${theme}`)
    const up = await cardClear(p, `F-MOO-02 ${theme} keyboard up`)
    await pileInPlace(p, `F-MOO-02 ${theme} keyboard up`)
    // (the send button came in for the words: free too)
    const send = await composer(p).locator('.box .send').boundingBox()
    expect(await p.evaluate(([x, y]) => !document.elementFromPoint(x, y)?.closest('.astack'), [send.x + send.width / 2, send.y + send.height / 2])).toBe(true)
    // the pile keeps its room under the last card — the same as with the keyboard down
    expect(up.listEnd).toBe(down.listEnd)
    await ta(p).fill('')
    await ta(p).blur()
    await keyboard(p, false)
    await settle(p)
    await cardClear(p, `F-MOO-02 ${theme} keyboard down`)
    await pileInPlace(p, `F-MOO-02 ${theme} keyboard down`)
    await noSideScroll(p)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-MOO-03 휴대폰 390 프로젝트 방(「산출물 · 원칙」) — 자판이 올라와도 · 내려가도 맨 아래 실행 카드를 묶음이 가리지 않는다', async ({ browser }) => {
  const p = await open(browser)
  await room(p)
  await cardClear(p, 'F-MOO-03 keyboard down')
  await pileInPlace(p, 'F-MOO-03 keyboard down')
  await shot(p, '03-room')
  await ta(p).tap()
  await keyboard(p, true)
  await ta(p).fill('라인2 조치')
  await settle(p)
  await shot(p, '03-room-keyboard')
  await cardClear(p, 'F-MOO-03 keyboard up')
  await pileInPlace(p, 'F-MOO-03 keyboard up')
  await ta(p).fill('')
  await ta(p).blur()
  await keyboard(p, false)
  await settle(p)
  await cardClear(p, 'F-MOO-03 keyboard down again')
  await noSideScroll(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MOO-04 휴대폰 390 채팅 — 실행에 추가 요청을 보내 카드가 그 말풍선 아래로 옮겨져도 목록은 맨 아래, 카드는 묶음 위', async ({ browser }) => {
  // the run card higher up: the talk went on under it
  await seed()
  const [{ id: cardId }] = await S.q(`select id from pro_messages where thread_id=$1 and kind='local_run'`, [MAIN.id])
  for (let i = 0; i < 3; i++) await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '${50 - i * 10} seconds')`, [MAIN.id, { text: `${i + 1}. 다음 주 가나정밀 출장 일정도 정리해야 해요` }])
  const p = await open(browser)
  await chat(p)
  const w0 = await where(p)
  expect(w0.fromEnd).toBeLessThanOrEqual(2)
  // (the talk under it: the card ends well over the pile before the follow-up)
  expect(w0.card.bottom, 'the card is higher up before the follow-up').toBeLessThan(w0.pile.top - 100)
  // the person's follow-up to the run, and the card naming it (as the server's message events would bring them — lib/localAgents/chat.js)
  await p.evaluate((id) => {
    const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
    const list = app.messages[app.activeId]
    const fid = `moo-${Date.now()}`
    list.push({ id: fid, role: 'user', kind: 'text', content: { text: '합계 줄도 맨 아래에 넣어 줘' }, created_at: new Date().toISOString() })
    const c = list.find((x) => String(x.id) === String(id))
    c.content = { ...c.content, followupMessageId: fid, text: '세션에 추가 요청을 전달했어요.' }
  }, cardId)
  await settle(p)
  await expect(card(p).locator('[data-test="local-run-text"]')).toHaveText('세션에 추가 요청을 전달했어요.')
  await cardClear(p, 'F-MOO-04 follow-up')
  await shot(p, '04-chat-followup')
  expect(p.errors).toEqual([])
  await p.context().close()
})

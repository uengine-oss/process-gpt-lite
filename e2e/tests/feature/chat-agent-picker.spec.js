// The chat's agent picker (spec openspec/specs/local-agents 「채팅에서 고르는 에이전트」; the user's request 2026-11-24: 「채팅 입력창
// 보낼때 기본, codex, claude code 등 cli 에이전트를 선택할 수 있는 옵션이 대화창에 있으면 좋겠음」). Fictional person:
//   윤태호 — his PC (the desktop app's own runner, fake Claude Code · Codex — desktop/test/fixtures/fake-tui.js) answers his chat messages
// F-CA-01 no desktop: 기본, and the local entries off with why and the desktop app's link; his PC linked → they turn on (no reload)
// F-CA-02 by keyboard to 「Claude Code · 내 PC」, send: the tag under his message, the run card (대화 / 터미널), the answer, a file card
// F-CA-03 a follow-up goes into the same session (one run card, a second answer)
// F-CA-04 the choice is kept per chat (a reload, another browser, a project: 기본 there)
// F-CA-05 기본 again: the message goes to the server agent (no agent in the request, no run card)
// F-CA-06 his PC off: the picker says so; the run's card says the link is gone and offers 「기본으로 다시 보내기」; a new message waits
//         (「PC 앱이 꺼져 있어요」) with the same offer
// F-CA-07 390px phone: the picker in the composer's 「+」, its list inside the screen, no sideways scroll — light and dark
// F-CA-08 dark theme: the list and the chat's run card on a desk
// F-CA-09 a wide window, the composer itself narrow (docked messenger · side panel): no row over the box, the 「+」 in it, the words on one line
// Who answers is picked from the composer's 「+」 › 에이전트 변경 (change composer-plus-menu, 2026-12-09 — the chip that stood next to send
// or over a phone's box is gone): openAgents() opens the list that way; the + carries a dot and the agent's name once it is not 기본, and
// the list's root ([data-test=chat-agent]) keeps data-agent · data-title.
// F-CA-13 a project room with a plan and a rule (the 2026-12-01 recording: 「이 프로젝트 룸마다의 미션이 지금 전달이 되는지 확인해 줘」):
//         a link alone to Claude Code · 내 PC — the CLI gets the room's plan and rule first; the card's 「대화」 shows his words, the rest
//         folded (「방의 계획 · 규칙」); after the plan changes, his next message carries it once more after his words, folded under them;
//         the next run resumes the same session and gets it after his words too — 1280 and 390px
// F-CA-14 his PC's app older than 0.2.12 (the 2026-12-02 screenshot: 「auto mode로 시작부터 해주는 기능이 있으면 좋겠다」 — his Mac had 0.2.10):
//         his run card says an update starts Claude Code in auto mode from the next run, with 「새 버전 받기」 — 1280 and 390px
// F-CA-15 「전체 화면」 (the same screenshot: 「전체보기 모드 있으면 좋겠고」): on his phone the card covers the screen, his CLI takes its size
//         (about 12 px letters, nothing sideways), Esc still goes to the CLI, closing gives the CLI its size back; at his desk 「대화」 fills the window
// It starts its own stack (lib/localStack.js: a BFF in tenant chatagent-ui and Vite, on free ports from 8892 · 5292). No model, no shared
// service (deepagents · completion · the context router point nowhere).
//   cd e2e && npx playwright test --project=feature tests/feature/chat-agent-picker.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, SHOTS as LA_SHOTS, waitFor } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(LA_SHOTS, 'chat-agent')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
let S, TH, pc, main

async function page(browser, who, opts, { theme = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    if (th) localStorage.setItem('pgpt-pro-theme', th)
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
// (after the page's and the list's fade — .4s — so the picture shows what a person sees)
const shot = async (p, name) => { await p.waitForTimeout(600); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const plus = (p) => p.locator('[data-testid=composer-plus]').first()
// who answers now, by name (the list's root: 「기본」 · 「Claude Code · 내 PC」 …)
const agentOf = (p) => p.locator('[data-test=chat-agent]').first()
// the list of agents: the 「+」 › 에이전트 변경 (already open: left as it is). A list still fading out after a pick (ComposerAgent.vue
// <Transition name="fade">, about 0.15 s here) is not an open one — it goes, then the + opens it again: F-CA-06 turns the PC off right after
// a pick, and its presence can come back within that fade (measured 150 ~ 690 ms, 2026-12-18)
async function openAgents(p) {
  const menu = p.locator('[data-test=chat-agent-menu]')
  const leaving = () => menu.evaluate((e) => e.className.includes('-leave-'), null, { timeout: 1000 }).catch(() => true)
  if (await menu.isVisible() && !(await leaving())) return
  await expect(menu).toBeHidden()
  await plus(p).click()
  await p.locator('[data-testid=plus-agent]').first().click()
  await expect(p.locator('[data-test=chat-agent-menu]')).toBeVisible()
}
const option = (p, id) => p.locator(`[data-test=chat-agent-option][data-agent="${id}"]`)
const box = (p) => p.locator('.composer textarea').first()
const runCard = (p, jobId) => p.locator(`[data-test=local-run][data-job="${jobId}"]`)
const cliLog = () => (fs.existsSync(S.fakeEnv.FAKE_CLI_LOG) ? fs.readFileSync(S.fakeEnv.FAKE_CLI_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [])
const chatJobs = () => S.q(`select * from pro_local_jobs where tenant_id=$1 and kind='chat' order by created_at`, [S.tenant])
async function send(p, text) {
  await box(p).fill(text)
  await box(p).press('Enter')
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: 'chatagent-ui', apiFrom: Number(process.env.RT_API_FROM) || 8892, webFrom: Number(process.env.RT_WEB_FROM) || 5292, env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_DESKTOP_LATEST: '0.2.12' } })
  TH = await S.person('pro-rt-chatagent-ui-t@uengine.org', '윤태호')
  await S.join(TH)
  // (his chats start empty on every run)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH.id])
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [TH.id])
  await S.q(`delete from pro_chat_agents where user_id=$1`, [TH.id])
  ;[main] = await S.api(TH.token, '/threads')
})
test.afterAll(async () => {
  try { pc?.stop() } catch { /* gone */ }
  if (S) {
    await S.q(`delete from pro_chat_agents where tenant_id=$1`, [S.tenant]).catch(() => {})
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH?.id]).catch(() => {})
    await S.q(`delete from pro_thread_folders where user_id=$1`, [TH?.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [TH?.id]).catch(() => {})
    await S.stop()
  }
})

let desk
test('F-CA-01 PC 앱이 없으면 「기본」과, 까닭과 함께 꺼진 「Claude Code · 내 PC」 · 「Codex · 내 PC」 — PC 를 이으면 새로 고침 없이 켜진다', async ({ browser }) => {
  desk = await page(browser, TH, DESK)
  await desk.goto('/chat')
  await expect(plus(desk)).toBeVisible({ timeout: 20000 })
  await expect(agentOf(desk)).toHaveAttribute('data-title', /기본/)
  await openAgents(desk)
  for (const id of ['claude-code', 'codex']) {
    await expect(option(desk, id)).toHaveAttribute('aria-disabled', 'true')
    await expect(option(desk, id).locator('[data-test=chat-agent-why]')).toHaveText('PC 앱을 설치하고 로그인하면 쓸 수 있어요')
  }
  await expect(option(desk, 'claude-code')).toContainText('Claude Code · 내 PC')
  await expect(desk.locator('[data-test=chat-agent-download]')).toHaveAttribute('href', /processgptlite\.html#desktop$/)
  await shot(desk, 'ca01-no-desktop')
  // a disabled entry is not picked (aria-disabled: Playwright would not click it by itself)
  await option(desk, 'claude-code').click({ force: true })
  await expect(agentOf(desk)).toHaveAttribute('data-title', /기본/)
  // his PC comes on: the open list follows (the server's local_presence)
  // (settleMs: how long his run waits after a turn before it ends by itself — the card's 「N분 동안 새 입력이 없으면 저절로 끝나요」. F-CA-06
  // turns the PC off under the run F-CA-02 opened, after F-CA-04 · 05: 10 minutes, so a slow machine cannot end it first — 2026-12-18, with
  // 60 s the run closed itself while F-CA-04 · 05 took 72 s on a loaded Mac and F-CA-06 read 「세션을 닫았어요」)
  await openAgents(desk)
  pc = await S.pc(TH, { name: '윤태호의 맥', settleMs: 600_000 })
  await expect(option(desk, 'claude-code')).toHaveAttribute('aria-disabled', 'false', { timeout: 15000 })
  await expect(option(desk, 'codex')).toHaveAttribute('aria-disabled', 'false')
  await expect(option(desk, 'claude-code')).toContainText('윤태호의 맥')
  await shot(desk, 'ca01-desktop-linked')
  await desk.keyboard.press('Escape')
  await expect(desk.locator('[data-test=chat-agent-menu]')).toBeHidden()
})

let job1
test('F-CA-02 키보드로 「Claude Code · 내 PC」를 골라 보내면: 메시지 아래 「→ Claude Code · 내 PC」, 실행 카드, 답 메시지, 파일 카드', async () => {
  // (the 「+」 by the keyboard: ↓ opens its menu on 에이전트 변경, Enter opens the list on the agent chosen now)
  await plus(desk).focus()
  await desk.keyboard.press('ArrowDown')
  await expect(desk.locator('[data-testid=plus-agent]')).toBeFocused()
  await desk.keyboard.press('Enter')
  await expect(desk.locator('[data-test=chat-agent-menu]')).toBeVisible()
  await expect(option(desk, 'default')).toBeFocused()
  await desk.keyboard.press('ArrowDown')
  await expect(option(desk, 'claude-code')).toBeFocused()
  await desk.keyboard.press('Enter')
  await expect(desk.locator('[data-test=chat-agent-menu]')).toBeHidden()
  await expect(plus(desk)).toBeFocused()
  await expect(agentOf(desk)).toHaveAttribute('data-title', /Claude Code/)
  await expect(agentOf(desk)).toHaveAttribute('data-title', /내 PC/)
  // the + says so: a dot, and the agent in its name
  await expect(plus(desk)).toHaveAttribute('data-mark', 'on')
  await expect(plus(desk)).toHaveAttribute('aria-label', '추가 메뉴 · 에이전트 Claude Code · 내 PC')
  await expect(desk.locator('[data-test=chat-agent]')).toHaveAttribute('data-agent', 'claude-code')
  await send(desk, '회의록을 만들어 줘\nWRITE 회의록.md :: 안건 1. 예산 2. 일정')
  await expect(desk.locator('[data-test=msg-agent-tag]').last()).toHaveText('→ Claude Code · 내 PC', { timeout: 15000 })
  job1 = (await waitFor(async () => (await chatJobs())[0], 15000, 'the chat job')).id
  const card = runCard(desk, job1)
  await expect(card).toBeVisible({ timeout: 15000 })
  await expect(card.locator('[data-test=local-run-where]')).toContainText('내 PC 에이전트 작업 · 윤태호')
  await expect(desk.locator('[data-test=msg-local-answer]').first()).toHaveText('Claude Code · 내 PC', { timeout: 30000 })
  await expect(desk.locator('.row.r-agent.k-text').filter({ has: desk.locator('[data-test=msg-local-answer]') }).first()).toContainText('회의록.md')
  await expect(desk.locator('.row.k-file').filter({ hasText: '회의록.md' })).toBeVisible({ timeout: 20000 })
  // the card's two views of the session
  await expect(card.locator('[data-test=local-run-view][data-view=chat]')).toBeVisible({ timeout: 15000 })
  await expect(card).toHaveAttribute('data-state', 'running')
  await expect(card.locator('[data-test=local-run-chat-hint]')).toBeVisible()
  await card.scrollIntoViewIfNeeded()
  await shot(desk, 'ca02-sent-answer-file')
  expect(desk.errors).toEqual([])
})

test('F-CA-03 이어서 보낸 메시지는 같은 세션에 들어간다 — 실행 카드는 하나, 답이 하나 더', async () => {
  await send(desk, 'WRITE 할일.md :: 견적서 보내기')
  await expect(desk.locator('[data-test=msg-local-answer]')).toHaveCount(2, { timeout: 30000 })
  await expect(desk.locator('.row.k-file').filter({ hasText: '할일.md' })).toBeVisible({ timeout: 20000 })
  await expect(desk.locator('[data-test=local-run]')).toHaveCount(1)
  expect((await chatJobs()).length).toBe(1)
  expect(new Set(cliLog().filter((l) => l.received).map((l) => l.session)).size).toBe(1)
  const followup = desk.locator('.row.r-user.k-text').filter({ hasText: '견적서 보내기' }).last()
  await expect(followup.locator('xpath=following-sibling::*[@data-id][1]')).toHaveClass(/k-local_run/)
  await shot(desk, 'ca03-follow-up')
})

test('F-CA-04 고른 것은 대화마다 남는다 — 새로 고침 · 다른 브라우저에서도, 프로젝트는 따로(기본)', async ({ browser }) => {
  await desk.reload()
  await expect(agentOf(desk)).toHaveAttribute('data-title', /Claude Code/, { timeout: 20000 })
  // another browser (nothing in its storage): the server keeps it
  const other = await page(browser, TH, DESK)
  await other.goto('/chat')
  await expect(agentOf(other)).toHaveAttribute('data-title', /Claude Code/, { timeout: 20000 })
  await other.context().close()
  const proj = await S.api(TH.token, '/threads', { method: 'POST', body: { text: '세미나 준비' } })
  await desk.goto(`/projects/${proj.id}`)
  await expect(agentOf(desk)).toHaveAttribute('data-title', /기본/, { timeout: 20000 })
  await desk.goto('/chat')
  await expect(agentOf(desk)).toHaveAttribute('data-title', /Claude Code/, { timeout: 20000 })
})

test('F-CA-05 다시 「기본」을 고르면 서버의 에이전트로 간다 — 요청에 agent 가 없고 실행 카드가 생기지 않는다', async () => {
  await openAgents(desk)
  await option(desk, 'default').click()
  await expect(agentOf(desk)).toHaveAttribute('data-title', /기본/)
  const before = (await chatJobs()).length
  const req = desk.waitForRequest((r) => r.method() === 'POST' && /\/api\/threads\/[^/]+\/messages$/.test(r.url()))
  await send(desk, '오늘 할 일을 알려 줘')
  const body = JSON.parse((await req).postData() || '{}')
  expect(body.agent).toBeUndefined()
  // the server agent answered (here: no agent to reach — its own failure message, 「…연결하지 못했어요 … (원인)」 since 2f3453dc), never a CLI
  await expect(desk.locator('.row.r-agent.k-text').last()).toContainText(/처리하지 못했어요|에이전트에 연결하지 못했어요/, { timeout: 30000 })
  await expect(desk.locator('.row.r-agent.k-text').last().locator('[data-test=msg-local-answer]')).toHaveCount(0)
  expect((await chatJobs()).length).toBe(before)
  await expect(desk.locator('[data-test=msg-agent-tag]')).toHaveCount(2)
})

test('F-CA-06 PC 가 꺼지면: 고르기에 「PC 앱이 꺼져 있어요」, 실행 카드가 까닭과 「기본으로 다시 보내기」를 — 새 메시지는 기다린다', async () => {
  // (the run F-CA-02 opened is still on — it is the one whose link goes)
  expect((await S.q('select state from pro_local_jobs where id=$1', [job1]))[0]?.state, 'the run of F-CA-02 is still on').toBe('running')
  await openAgents(desk)
  await option(desk, 'claude-code').click()
  pc.stop()
  pc = null
  await expect(desk.locator('[data-test=chat-agent]')).toHaveAttribute('data-off', 'yes', { timeout: 15000 })
  await openAgents(desk)
  await expect(option(desk, 'claude-code').locator('[data-test=chat-agent-why]')).toHaveText('PC 앱이 꺼져 있어요')
  await expect(desk.locator('[data-test=chat-agent-nopc]')).toContainText('PC 앱을 켜면')
  await shot(desk, 'ca06-picker-off')
  await desk.keyboard.press('Escape')
  // the run that was on: its link is gone
  const card = runCard(desk, job1)
  await expect(card.locator('[data-test=local-run-text]')).toContainText('PC 앱 연결이 끊겼어요', { timeout: 15000 })
  await expect(card.locator('[data-test=local-run-fallback]')).toBeVisible()
  // 「기본으로 다시 보내기」: the run stops and the words without an answer go to the server agent
  await send(desk, '내일 회의 안건 정리해 줘')
  await expect(desk.locator('[data-test=msg-agent-tag]')).toHaveCount(3, { timeout: 15000 })
  const req = desk.waitForRequest((r) => r.method() === 'POST' && /\/api\/threads\/[^/]+\/messages$/.test(r.url()))
  await card.locator('[data-test=local-run-fallback]').click()
  const body = JSON.parse((await req).postData() || '{}')
  expect(body.text).toBe('내일 회의 안건 정리해 줘')
  expect(body.agent).toBeUndefined()
  await expect(card.locator('[data-test=local-run-text]')).toHaveText('기본 에이전트로 다시 보냈어요', { timeout: 15000 })
  // a new message while it is off: it waits for the PC, with the same offer
  await send(desk, '주간 보고서 초안 써 줘')
  const waiting = await waitFor(async () => (await chatJobs()).find((j) => j.state === 'queued'), 15000, 'a waiting run')
  const wc = runCard(desk, waiting.id)
  await expect(wc.locator('[data-test=local-run-text]')).toContainText('PC 앱이 꺼져 있어요', { timeout: 15000 })
  await expect(wc.locator('[data-test=local-run-state]')).toHaveText('PC 앱이 켜지면 시작')
  await expect(wc.locator('[data-test=local-run-fallback]')).toBeVisible()
  await wc.scrollIntoViewIfNeeded()
  await shot(desk, 'ca06-offline-card')
})

test('F-CA-07 · 08 휴대폰(390px) 밝게 · 어둡게: 입력창의 고르기, 화면 안의 목록, 옆으로 넘치지 않음 — 책상의 어두운 테마', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await page(browser, TH, PHONE, { theme })
    await p.goto('/chat')
    await expect(plus(p)).toBeVisible({ timeout: 20000 })
    await expect(agentOf(p)).toHaveAttribute('data-title', /Claude Code/)
    expect(await noOverflow(p)).toBe(true)
    await openAgents(p)
    const menu = p.locator('[data-test=chat-agent-menu]')
    await expect(menu).toBeVisible()
    const b = await menu.boundingBox()
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width).toBeLessThanOrEqual(390 + 1)
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `ca07-phone-${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  const dark = await page(browser, TH, DESK, { theme: 'dark' })
  await dark.goto('/chat')
  await expect(plus(dark)).toBeVisible({ timeout: 20000 })
  await expect(dark.locator('[data-test=local-run]').first()).toBeVisible({ timeout: 20000 })
  await dark.locator('[data-test=local-run]').first().scrollIntoViewIfNeeded()
  await shot(dark, 'ca08-desk-dark-card')
  await openAgents(dark)
  await shot(dark, 'ca08-desk-dark-menu')
  expect(dark.errors).toEqual([])
  await dark.context().close()
})

// F-CA-09 (2026-11-25 사용자: 「좁아질때 에이전트 설정 등 너무 많이 차지하는」 — a wide window, the composer narrowed by a docked
// messenger or a side panel: 「● 기본」 · 📎 · ＋ · 🎤 left the words three lines; the chip then moved to a row over the box). Since
// 2026-12-09 (composer-plus-menu) who answers is the 「+」's 에이전트 변경 at every width: no row over the box, the placeholder on one line.
test('F-CA-09 넓은 창에서 입력창만 좁아져도 입력창 위 줄이 생기지 않고 「+」 안에서 고른다 — 글은 한 줄에 들어간다', async ({ browser }) => {
  const p = await page(browser, TH, DESK)
  await p.goto('/chat')
  await expect(plus(p)).toBeVisible({ timeout: 20000 })
  for (const w of [640, 420]) {
    // (the widths are set here, not taken from the page around it: the window stays 1280 wide throughout)
    const tag = await p.addStyleTag({ content: `[data-test=chat-composer]{ width: ${w}px !important; }` })
    await expect(p.locator('.composer .agentrow')).toHaveCount(0)
    await expect(p.locator('[data-test=chat-agent-chip]')).toHaveCount(0)
    await expect(p.locator('.composer .box [data-testid=composer-plus]')).toBeVisible()
    const fits = await box(p).evaluate((t) => {
      const cs = getComputedStyle(t)
      const c = document.createElement('canvas').getContext('2d')
      c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      return c.measureText(t.placeholder).width <= t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
    })
    expect(fits, `${w}px: the placeholder on one line`).toBe(true)
    // the list still opens from the + and stays inside the window
    await openAgents(p)
    const b = await p.locator('[data-test=chat-agent-menu]').boundingBox()
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width).toBeLessThanOrEqual(1280)
    if (w === 420) await shot(p, 'ca09-desk-tight')
    await p.keyboard.press('Escape')
    await tag.evaluate((el) => el.remove())
  }
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CA-13 프로젝트 방의 계획 · 규칙이 내 PC 의 Claude Code 에 간다 — 대화 보기에는 내가 친 말, 넘겨준 계획 · 규칙은 접혀서', async ({ browser }) => {
  // (F-CA-06 leaves a message queued while his PC was off — it would take his PC first and this room's run would wait behind it)
  await S.q(`update pro_local_jobs set state='cancelled' where tenant_id=$1 and kind='chat' and state in ('queued','offered')`, [S.tenant])
  for (const j of await chatJobs()) if (j.state === 'running') await S.api(TH.token, `/local-agents/jobs/${j.id}/finish`, { method: 'POST' }).catch(() => {})
  if (!pc) pc = await S.pc(TH, { name: '윤태호의 맥', settleMs: 60_000 })
  // a project room of his own without a folder of its own (his personal folder): a plan and a rule, as the server keeps them
  const [room] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1, 'project', '링크 슬라이드') returning *`, [TH.id])
  const plan = (intent) => S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'system', 'note', $2)`, [room.id,
    { projectNote: { v: 1, intent, deliverables: [{ text: '슬라이드 PDF' }], tools: [], constraints: [{ text: '원문 링크를 함께 남긴다' }], decisions: [] } }])
  await plan('링크를 받아 NotebookLM 으로 슬라이드를 만든다')
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'text', $2)`, [room.id,
    { text: '이 방의 규칙으로 정했어요.', roomRule: { said: '앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘', action: '링크를 NotebookLM 소스로 넣고 슬라이드를 만든다', skill: 'notebooklm', runs: 0 } }])
  await desk.goto(`/projects/${room.id}`)
  await expect(agentOf(desk)).toHaveAttribute('data-title', /기본/, { timeout: 20000 })
  await openAgents(desk)
  await expect(option(desk, 'claude-code')).toHaveAttribute('aria-disabled', 'false', { timeout: 15000 })
  await option(desk, 'claude-code').click()
  const before = cliLog().length
  await send(desk, 'https://blog.example.com/m/4791\nSAY :: 링크를 받았어요')
  const job = await waitFor(async () => (await chatJobs()).find((j) => String(j.thread_id) === room.id), 15000, 'the room run')
  // what his PC's CLI got: the plan and the rule, before his words (F-CA-06's message, queued while his PC was off, may reach it first)
  const first = await waitFor(() => cliLog().slice(before).find((l) => l.received?.includes('[프로젝트 원칙(계획)]')), 30000, 'the CLI got it')
  expect(first.received).toMatch(/\[프로젝트 원칙\(계획\)\][\s\S]*NotebookLM 으로 슬라이드를 만든다/)
  expect(first.received).toMatch(/\[이 방의 규칙\]/)
  const card = runCard(desk, job.id)
  await expect(desk.locator('[data-test=msg-local-answer]').last()).toBeVisible({ timeout: 30000 })
  await expect(card.locator('[data-test=local-run-view][data-view=chat]')).toBeVisible({ timeout: 15000 })
  // (a desk opens a run on 「터미널」: he switches to 「대화」)
  await card.locator('[data-test=local-run-view][data-view=chat]').click()
  // 「대화」: his words as the bubble; the hand-over (the room's plan and rule first) folded under it
  const words = card.locator('[data-test=local-run-conv-words]').first()
  await expect(words).toContainText('https://blog.example.com/m/4791', { timeout: 15000 })
  await expect(words).not.toContainText('[이 방의 규칙]')
  const given = card.locator('[data-test=local-run-conv-given]').first()
  await expect(given).toContainText('프로젝트 원칙 · 규칙')
  await given.click()
  await expect(card.locator('[data-test=local-run-conv-given-text]').first()).toContainText('[이 방의 규칙]')
  await card.scrollIntoViewIfNeeded()
  await shot(desk, 'ca13-room-first')
  await given.click()
  // the plan changes; his next message: into the same CLI, the new plan first — folded under his words
  await plan('링크를 받아 슬라이드와 팟캐스트를 만든다')
  const mid = cliLog().length
  await send(desk, 'SAY :: 팟캐스트도 할게요')
  const next = await waitFor(() => cliLog().slice(mid).find((l) => l.received?.includes('팟캐스트도')), 30000, 'the second message in the CLI')
  // (his words first — the desktop knows a message by how it starts — then the room's part)
  expect(next.received).toMatch(/^SAY :: 팟캐스트도 할게요\n\n\[이 방에서 정해 둔 것\][\s\S]*슬라이드와 팟캐스트를 만든다/)
  const steerRow = card.locator('[data-test=local-run-conv-user]').filter({ hasText: '팟캐스트도 할게요' }).last()
  await expect(steerRow).toBeVisible({ timeout: 20000 })
  await expect(steerRow.locator('[data-test=local-run-conv-words]')).toHaveText('SAY :: 팟캐스트도 할게요')
  await expect(steerRow.locator('[data-test=local-run-conv-given]')).toContainText('넘겨준 내용 — 프로젝트 원칙 · 규칙')
  await steerRow.scrollIntoViewIfNeeded()
  await shot(desk, 'ca13-room-changed')
  // a phone (390px): the same card, nothing sideways
  const phone = await page(browser, TH, PHONE)
  await phone.goto(`/projects/${room.id}`)
  const pcard = runCard(phone, job.id)
  // (a phone opens it on 「대화」 — the view is remembered per person: press it if it is not on)
  const pv = pcard.locator('[data-test=local-run-view][data-view=chat]')
  await expect(pv).toBeVisible({ timeout: 20000 })
  if ((await pv.getAttribute('aria-pressed')) !== 'true' && (await pv.getAttribute('aria-selected')) !== 'true') await pv.click()
  await expect(pcard.locator('[data-test=local-run-conv-given]').first()).toContainText('프로젝트 원칙 · 규칙', { timeout: 20000 })
  await pcard.scrollIntoViewIfNeeded()
  expect(await noOverflow(phone)).toBe(true)
  await shot(phone, 'ca13-room-phone')
  expect(phone.errors).toEqual([])
  await phone.context().close()
  await S.api(TH.token, `/local-agents/jobs/${job.id}/finish`, { method: 'POST' })
  await waitFor(async () => (await S.q('select state from pro_local_jobs where id=$1', [job.id]))[0]?.state === 'done', 30000, 'the run ended')
  // the plan changes between runs; the next message resumes the same CLI session (the recording's case — 「같은 세션을 이어서」): the CLI
  // gets his words, what changed of the room after them; the new card's 「대화」 shows his words, the room's part folded
  await plan('링크를 받아 슬라이드 · 팟캐스트 · 요약을 만든다')
  const end = cliLog().length
  await send(desk, 'https://blog.example.com/m/5000\nSAY :: 다음 링크도요')
  const again = await waitFor(async () => (await chatJobs()).filter((j) => String(j.thread_id) === room.id).find((j) => j.id !== job.id), 15000, 'the next run')
  expect(again.chat.resumeOf).toBeTruthy()
  const third = await waitFor(() => cliLog().slice(end).find((l) => l.received?.includes('다음 링크도요')), 30000, 'the resumed run\'s first words')
  expect(third.received).toMatch(/^https:\/\/blog\.example\.com\/m\/5000\nSAY :: 다음 링크도요\n\n\[이 방에서 정해 둔 것\][\s\S]*슬라이드 · 팟캐스트 · 요약을 만든다/)
  const card2 = runCard(desk, again.id)
  await expect(card2).toBeVisible({ timeout: 15000 })
  await card2.locator('[data-test=local-run-view][data-view=chat]').click()
  const first2 = card2.locator('[data-test=local-run-conv-words]').last()
  await expect(first2).toContainText('다음 링크도요', { timeout: 20000 })
  await expect(first2).not.toContainText('[이 방의 규칙]')
  await expect(card2.locator('[data-test=local-run-conv-given]').last()).toContainText('넘겨준 내용 — 프로젝트 원칙 · 규칙')
  await card2.scrollIntoViewIfNeeded()
  await shot(desk, 'ca13-room-resumed')
  await S.api(TH.token, `/local-agents/jobs/${again.id}/finish`, { method: 'POST' })
  expect(desk.errors).toEqual([])
})

let oldRoom, oldJob
test('F-CA-14 PC 앱이 0.2.12 보다 오래되면 내 실행 카드에 「업데이트하면 다음 실행부터 Claude Code가 처음부터 auto mode로」와 「새 버전 받기」 — 책상 · 휴대폰(390px)', async ({ browser }) => {
  // (2026-12-02 사용자 「auto mode로 시작부터 해주는 기능이 있으면 좋겠다」 — his Mac still had 0.2.10; auto mode from the start came in 0.2.12,
  // and only the desktop app's own settings page offered the new one)
  await pc?.stop()
  pc = await S.pc(TH, { name: '윤태호의 맥', settleMs: 180_000, appVersion: '0.2.10' })
  ;[oldRoom] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1, 'project', '견적 정리') returning *`, [TH.id])
  await desk.goto(`/projects/${oldRoom.id}`)
  await expect(agentOf(desk)).toHaveAttribute('data-title', /기본/, { timeout: 20000 })
  await openAgents(desk)
  await expect(option(desk, 'claude-code')).toHaveAttribute('aria-disabled', 'false', { timeout: 15000 })
  await option(desk, 'claude-code').click()
  await send(desk, '견적서를 정리해 줘\nSAY :: 정리했어요')
  oldJob = await waitFor(async () => (await chatJobs()).find((j) => String(j.thread_id) === oldRoom.id), 15000, 'the run')
  const card = runCard(desk, oldJob.id)
  const upd = card.locator('[data-test=local-run-pc-update]')
  await expect(upd).toContainText('이 PC 앱은 0.2.10 버전이에요 — 0.2.12 버전으로 업데이트하면 다음 실행부터 Claude Code가 처음부터 auto mode로 시작해요(기본 설정)', { timeout: 20000 })
  await expect(card.locator('[data-test=local-run-pc-update-link]')).toHaveAttribute('href', /processgptlite/)
  await expect(card.locator('[data-test=local-run-pc-update-link]')).toHaveText('새 버전 받기')
  await card.scrollIntoViewIfNeeded()
  await shot(desk, 'ca14-update-desk')
  // his phone (where he watches his runs)
  const phone = await page(browser, TH, PHONE)
  await phone.goto(`/projects/${oldRoom.id}`)
  const pcard = runCard(phone, oldJob.id)
  await expect(pcard.locator('[data-test=local-run-pc-update]')).toContainText('auto mode로 시작해요', { timeout: 20000 })
  await pcard.locator('[data-test=local-run-pc-update]').scrollIntoViewIfNeeded()
  expect(await noOverflow(phone)).toBe(true)
  await shot(phone, 'ca14-update-phone')
  expect(phone.errors).toEqual([])
  await phone.context().close()
  expect(desk.errors).toEqual([])
})

test('F-CA-15 실행 카드의 「전체 화면」 — 휴대폰(390px): 화면 전체를 덮고, 내 CLI 는 그 화면 크기로(글자 약 12px, 옆으로 넘치지 않음), Esc 는 CLI 로, 닫으면 원래 크기 — 책상에서는 「대화」가 창을 채운다', async ({ browser }) => {
  // (2026-12-02 사용자 「전체보기 모드 있으면 좋겠고」 — his phone showed the CLI's screen in small letters, cut at the card's right edge)
  const phone = await page(browser, TH, PHONE)
  await phone.goto(`/projects/${oldRoom.id}`)
  const card = runCard(phone, oldJob.id)
  await expect(card).toBeVisible({ timeout: 20000 })
  await card.locator('[data-test=local-run-view][data-view=term]').click()
  const term = card.locator('[data-test=local-run-terminal]')
  await expect(term).toHaveAttribute('data-term-state', 'live', { timeout: 20000 })
  const rowsOf = () => term.locator('.xterm-rows > div').count()
  const fontOf = () => term.locator('.xterm-rows').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
  const before = await rowsOf()
  expect(await term.locator('.box').evaluate((b) => b.scrollWidth > b.clientWidth + 1)).toBe(true) // (the card: sideways, as in the screenshot)
  await card.locator('.hd').scrollIntoViewIfNeeded()
  await shot(phone, 'ca15-card-phone')
  await card.locator('[data-test=local-run-full]').click()
  await expect(card).toHaveAttribute('data-full', 'yes')
  await expect(card).toHaveAttribute('role', 'dialog')
  expect(await card.evaluate((e) => e.parentElement === document.body)).toBe(true)
  const bb = await card.boundingBox()
  expect([Math.round(bb.x), Math.round(bb.y), Math.round(bb.width), Math.round(bb.height)]).toEqual([0, 0, 390, 844])
  await waitFor(async () => (await rowsOf()) !== before, 10000, 'his CLI took the screen size')
  await waitFor(async () => (await term.locator('.box').evaluate((b) => b.scrollWidth <= b.clientWidth + 1)), 10000, 'nothing sideways')
  expect(await fontOf()).toBeGreaterThanOrEqual(11)
  expect(await phone.evaluate(() => document.documentElement.style.overflow)).toBe('hidden')
  await expect(card.locator('[data-test=local-run-stop], [data-test=local-run-full]').last()).toBeVisible()
  await shot(phone, 'ca15-full-phone')
  // Esc is the CLI's (it stops its turn) — the screen stays full
  const esc0 = cliLog().filter((x) => x.esc).length
  await card.locator('[data-test=local-run-keys] button', { hasText: 'esc' }).click()
  await waitFor(() => cliLog().filter((x) => x.esc).length > esc0, 10000, 'the CLI got Esc')
  await expect(card).toHaveAttribute('data-full', 'yes')
  // closing: the card is back in the room, the CLI its size from before, the page scrolls again
  await card.locator('[data-test=local-run-full]').click()
  await expect(card).toHaveAttribute('data-full', 'no')
  await waitFor(async () => (await rowsOf()) === before, 10000, 'his CLI got its size back')
  expect(await phone.evaluate(() => document.documentElement.style.overflow)).toBe('')
  expect(await card.evaluate((e) => e.parentElement !== document.body && !!e.closest('[data-test=local-run-slot]'))).toBe(true)
  expect(await noOverflow(phone)).toBe(true)
  // full again, then the page reloads (a phone tab its OS dropped): the server gives the CLI its size back when that connection goes
  await card.locator('[data-test=local-run-full]').click()
  await waitFor(async () => (await rowsOf()) !== before, 10000, 'his CLI took the screen size again')
  await phone.reload()
  const again = runCard(phone, oldJob.id)
  await expect(again).toHaveAttribute('data-full', 'no', { timeout: 20000 })
  await again.locator('[data-test=local-run-view][data-view=term]').click()
  await expect(again.locator('[data-test=local-run-terminal]')).toHaveAttribute('data-term-state', 'live', { timeout: 20000 })
  await waitFor(async () => (await again.locator('[data-test=local-run-terminal] .xterm-rows > div').count()) === before, 15000, 'his CLI got its size back after the reload')
  expect(phone.errors).toEqual([])
  await phone.context().close()
  // at his desk: 「대화」 full — the conversation takes the window's height (no 460 px box)
  const dcard = runCard(desk, oldJob.id)
  await dcard.locator('[data-test=local-run-view][data-view=chat]').click()
  await dcard.locator('[data-test=local-run-full]').click()
  await expect(dcard).toHaveAttribute('data-full', 'yes')
  const sh = await dcard.locator('[data-test=local-run-conversation] .scroller').evaluate((e) => e.getBoundingClientRect().height)
  expect(sh).toBeGreaterThan(560)
  await shot(desk, 'ca15-full-desk-chat')
  await dcard.locator('[data-test=local-run-full]').click()
  await expect(dcard).toHaveAttribute('data-full', 'no')
  await S.api(TH.token, `/local-agents/jobs/${oldJob.id}/finish`, { method: 'POST' })
  expect(desk.errors).toEqual([])
})

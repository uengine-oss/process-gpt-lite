// 내 PC 에서만 알 수 있는 일은 기본 에이전트가 그 사람의 PC 의 CLI 에 넘겨 답한다 (spec openspec/specs/local-agents, change
// openspec/changes/my-pc-handoff). 2026-12-09 the user pasted Lite's 「제가 노트북에서 시리얼 넘버를 직접 읽어 올 수는 없어요 … 그 에이전트에게
// 위 명령을 실행해 달라고 하면 …」 and asked the next day 「내 pc 시리얼 넘버 확인했나?」. Fictional person: 윤가람, her PC 「가람의 MacBook」
// (the desktop app's own runner with the fake interactive Claude Code — desktop/test/fixtures/fake-tui.js — a stand-in: it runs the directives
// in what it is given). The router's model and the server's agent are this file's stand-ins (the router answers by her words; the goal it
// writes carries the stand-in CLI's directives). The serial number is made up (C02ZK0FAKE9X).
//   F-MPH-00 (MPH_BEFORE=1, the code before the change): the same question — the server's agent answers 「직접 읽어 올 수는 없어요」 (its
//            stand-in replays the production answer's start), nothing goes to her PC — 1280
//   F-MPH-01 PC 1280: 기본, her PC on — 「내 노트북 시리얼 넘버 알려 줘」 → Lite's words, the run card (「Lite 가 넘긴 일」), the answer
//            「Claude Code · 내 PC(가람의 MacBook) · Lite 가 넘김」 — no card that asks
//   F-MPH-02 phone 390 (light and dark): the same chat, a follow-up 「이 노트북 모델 이름도」 goes into the same session — nothing sideways
//   F-MPH-03 1280: her PC off → 「꺼져 있어요 — 켜지면 …」 and the waiting run card → her PC on → the answer in the same chat
//   F-MPH-04 phone 390 · 1280: 「내 PC 에 jq 설치해 줘」 → the card 「내 PC 에서 할까요?」 (no run) → 「내 PC 에서 하기」 → the run → the answer
//   F-MPH-05 1280: the chat's agent picked as 「Claude Code · 내 PC」 → the question goes to that CLI (「→ Claude Code · 내 PC」), the router
//            is not asked
//   cd e2e && ~/.claude/tools/lite/reclock.sh run mph -- env NODE_PATH=<word-extractor> npx playwright test --project=feature tests/feature/my-pc-handoff.spec.js --workers=1
// Pictures: openspec/specs/local-agents/e2e/results/my-pc-handoff/ (MPH_SHOTS=<folder> changes it)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { startStack, SHOTS as LA_SHOTS, waitFor } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
test.use({ channel: 'chromium', trace: 'off', video: 'off', navigationTimeout: 60_000 })
const BEFORE = process.env.MPH_BEFORE === '1'
const SHOTS = process.env.MPH_SHOTS || path.join(LA_SHOTS, 'my-pc-handoff')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const SERIAL = 'C02ZK0FAKE9X'

// ---- the stand-ins: the router's model (by her words) and the server's agent ----
const ROUTES = {
  '시리얼 넘버': { goal: `이 노트북의 시리얼 넘버를 확인한다\nBASH system_profiler SPHardwareDataType | grep Serial :: Serial Number (system): ${SERIAL}\nSAY :: 시리얼 넘버는 ${SERIAL} 예요`, effect: 'read', ack: '볼게요' },
  '모델 이름': { goal: '이 노트북의 모델 이름을 확인한다\nBASH system_profiler SPHardwareDataType | grep "Model Name" :: Model Name: MacBook Pro\nSAY :: 모델은 MacBook Pro 예요', effect: 'read', ack: '볼게요' },
  'jq 설치': { goal: 'Homebrew 로 jq 를 설치한다\nBASH brew install jq :: jq 1.7.1 installed\nSAY :: jq 를 설치했어요', effect: 'change', ack: '설치할게요' },
}
const routerCalls = []
const agentCalls = []
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const reply = (res, message) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })) }
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/chat/stream')) {
    agentCalls.push(String(b.message || b.text || ''))
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    res.write(`data: ${JSON.stringify({ type: 'done', content: '# 노트북 시리얼 넘버 확인 방법\n제가 노트북에서 시리얼 넘버를 직접 읽어 올 수는 없어요. 지금 연결된 것은 Gmail, Google 드라이브, 공유 폴더 같은 서비스뿐이에요.\n\n- **Mac**: 터미널에서 `system_profiler SPHardwareDataType | grep Serial` 을 입력해도 돼요.\n\n이 방에서 「내 PC」 에이전트(Claude Code·Codex)를 쓰고 계시니, 그 에이전트에게 위 명령을 실행해 달라고 하면 결과를 바로 받아 보실 수 있어요.\n\n(서버 에이전트 대역 — 2026-12-09 운영 답의 앞부분)' })}\n\n`)
    return res.end()
  }
  if (req.url.startsWith('/chat/stop')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"stopped":false}') }
  if (!req.url.includes('/chat/completions')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('[]') }
  if (b.logprobs) return reply(res, { content: 'B' })
  const names = (b.tools || []).map((t) => t.function?.name)
  if (names.includes('browser_task')) {
    const said = String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || '')
    routerCalls.push({ said, tools: names })
    const hit = Object.entries(ROUTES).find(([k]) => said.includes(k))
    if (hit && names.includes('my_pc')) return reply(res, { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'my_pc', arguments: JSON.stringify(hit[1]) } }] })
    return reply(res, { content: 'DELEGATE' })
  }
  return reply(res, { content: b.response_format ? '{}' : '' })
})

let S, GR, pc, main
// (each test closes the pages it opened: a page left open keeps its live connections, and the next page's load waited on them)
const opened = []
test.afterEach(async () => { for (const c of opened.splice(0)) await c.close().catch(() => {}) })
async function pageAs(browser, opts, theme = 'light') {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  opened.push(ctx)
  await ctx.addInitScript(([s, th]) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th) } }, [JSON.stringify(GR.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(600); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const box = (p) => p.locator('.composer textarea').first()
async function send(p, text) {
  await box(p).fill(text)
  await box(p).press('Enter')
  await expect(p.locator('.row.r-user .bubble.user').filter({ hasText: text }).last()).toBeVisible({ timeout: 15000 })
}
const noSideways = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const handAnswer = (p) => p.locator('.row.r-agent.k-text').filter({ has: p.locator('[data-test=msg-local-handoff]') })
const projectRoom = async (title) => (await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id`, [GR.id, title]))[0].id

test.beforeAll(async () => {
  test.setTimeout(240_000)
  await new Promise((ok, no) => fakes.once('error', no).listen(0, '127.0.0.1', ok))
  const FAKE = `http://127.0.0.1:${fakes.address().port}`
  S = await startStack({ tenant: 'mypc-handoff-ui', apiFrom: Number(process.env.RT_API_FROM) || 9131, webFrom: Number(process.env.RT_WEB_FROM) || 5531, env: {
    PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_MODEL: 'main-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_DEEPAGENTS_URL: FAKE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MCP_HUB_URL: NOWHERE,
    PRO_MEMENTO_URL: NOWHERE, PRO_DESKTOP_LATEST: 'e2e' } })
  GR = await S.person('pro-rt-mph-ui-a@uengine.org', '윤가람')
  await S.join(GR)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [GR.id])
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GR.id])
  await S.q(`delete from pro_chat_agents where user_id=$1`, [GR.id]).catch(() => {})
  ;[main] = await S.api(GR.token, '/threads')
  pc = await S.pc(GR, { name: '가람의 MacBook', settleMs: 120_000 })
})
test.afterAll(async () => {
  try { pc?.stop() } catch { /* gone */ }
  if (S) {
    if (process.env.MPH_BFF_LOG) fs.writeFileSync(process.env.MPH_BFF_LOG, S.logs.join(''))
    await S.q(`delete from pro_chat_agents where user_id=$1`, [GR?.id]).catch(() => {})
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [GR?.id]).catch(() => {})
    await S.q(`delete from pro_thread_folders where user_id=$1`, [GR?.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GR?.id]).catch(() => {})
    await S.stop()
  }
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

test('F-MPH-00 고치기 전 코드: 같은 질문에 서버 에이전트가 「직접 읽어 올 수 없어요」 — 내 PC 로 가지 않는다', async ({ browser }) => {
  test.skip(!BEFORE, 'MPH_BEFORE=1 with the code before the change')
  const p = await pageAs(browser, DESK)
  await p.goto('/chat')
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  await send(p, '내 노트북 시리얼 넘버 알려 줘')
  // (the answer opens with a heading: it shows as a document-like answer, not a plain text row)
  await expect(p.locator('.row.r-agent').last()).toContainText('직접 읽어 올 수는 없어요', { timeout: 30000 })
  expect(routerCalls.at(-1).tools).not.toContain('my_pc')
  expect((await S.q(`select count(*)::int as n from pro_local_jobs where tenant_id=$1`, [S.tenant]))[0].n).toBe(0)
  await shot(p, 'mph-00-before-1280')
  fs.writeFileSync(path.join(SHOTS, 'mph-00-before.txt'), `고치기 전 코드(origin/main aea5e41f): 라우터 도구 = ${routerCalls.at(-1).tools.join(', ')} — my_pc 없음. 서버 에이전트(대역)가 받은 말: ${agentCalls.length}건. 내 PC 로 간 일: 0건.\n화면의 답: ${await p.locator('.row.r-agent').last().innerText()}\n`)
})

test('F-MPH-01 PC 1280: 기본 · PC 켜짐 — 시리얼 넘버를 묻지 않고 넘기고 그 답이 「Claude Code · 내 PC(가람의 MacBook) · Lite 가 넘김」으로', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await pageAs(browser, DESK)
  await p.goto('/chat')
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  await send(p, '내 노트북 시리얼 넘버 알려 줘')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: '내 PC(가람의 MacBook)의 Claude Code에게 알아봐 달라고 했어요' })).toBeVisible({ timeout: 20000 })
  const run = p.locator('[data-test=local-run]').first()
  await expect(run).toBeVisible()
  await expect(run.locator('[data-test=local-run-handoff]')).toHaveText('Lite 가 넘긴 일')
  await expect(p.locator('[data-test=pc-handoff]')).toHaveCount(0)
  await expect(handAnswer(p).first()).toContainText(SERIAL, { timeout: 40000 })
  await expect(handAnswer(p).first().locator('[data-test=msg-local-answer]')).toHaveText('Claude Code · 내 PC(가람의 MacBook) · Lite 가 넘김')
  expect(agentCalls.some((x) => x.includes('시리얼 넘버'))).toBe(false)
  await shot(p, 'mph-01-serial-1280')
  expect(p.errors).toEqual([])
})

test('F-MPH-02 휴대폰 390(낮 · 밤): 같은 대화에서 이어 물으면 같은 세션으로 — 옆으로 넘치지 않는다', async ({ browser }) => {
  test.skip(BEFORE)
  const p = await pageAs(browser, PHONE)
  await p.goto('/chat')
  // (a phone may open on Home, which has a box of its own: the 채팅 tab)
  await p.getByRole('button', { name: '채팅', exact: true }).first().click()
  await expect(handAnswer(p).first()).toBeVisible({ timeout: 20000 })
  await send(p, '이 노트북 모델 이름도 알려 줘')
  await expect(handAnswer(p)).toHaveCount(2, { timeout: 40000 })
  await expect(handAnswer(p).last()).toContainText('MacBook Pro')
  expect((await S.q(`select count(*)::int as n from pro_local_jobs where tenant_id=$1 and chat->>'key'=$2`, [S.tenant, `${main.id}#pc`]))[0].n).toBe(1)
  expect(await noSideways(p)).toBe(true)
  // (the run card's 「대화」: her words as the bubble, the hand-over folded as Lite's — not as attached files)
  await expect(p.locator('[data-test=local-run-conv-given]').first()).toContainText('넘겨준 내용 — Lite 가 넘긴 일 · 지킬 것', { timeout: 15000 })
  await shot(p, 'mph-02-followup-390')
  const d = await pageAs(browser, PHONE, 'dark')
  await d.goto('/chat')
  // (a phone may open on Home, which has a box of its own: the 채팅 tab)
  await d.getByRole('button', { name: '채팅', exact: true }).first().click()
  await expect(box(d)).toBeVisible({ timeout: 20000 })
  await expect(handAnswer(d).last()).toContainText('MacBook Pro', { timeout: 20000 })
  expect(await noSideways(d)).toBe(true)
  await shot(d, 'mph-02-followup-390-dark')
})

test('F-MPH-03 PC 1280: PC 가 꺼져 있으면 알리고 기다리다가, 켜지면 이어서 답한다', async ({ browser }) => {
  test.skip(BEFORE)
  pc.stop()
  await waitFor(async () => (await S.api(GR.token, '/local-agents/chat')).desktop.online === 0, 15000, 'her PC off')
  const room = await projectRoom('노트북 교체')
  const p = await pageAs(browser, DESK)
  await p.goto(`/projects/${room}`, { waitUntil: 'domcontentloaded' })
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  await send(p, '이 노트북 시리얼 넘버 알려 줘')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: '내 PC(가람의 MacBook)가 꺼져 있어요 — 켜지면 Claude Code에게 맡겨 이어서 답할게요.' })).toBeVisible({ timeout: 20000 })
  const run = p.locator('[data-test=local-run]').first()
  await expect(run).toContainText('PC 앱이 꺼져 있어요', { timeout: 10000 })
  await shot(p, 'mph-03-off-1280')
  pc = await S.pc(GR, { name: '가람의 MacBook', settleMs: 120_000 })
  await expect(handAnswer(p).first()).toContainText(SERIAL, { timeout: 40000 })
  await shot(p, 'mph-03-on-answer-1280')
})

test('F-MPH-04 휴대폰 390 · PC 1280: 설치는 「내 PC 에서 할까요?」 카드 먼저 — 「내 PC 에서 하기」 뒤에 실행 · 답', async ({ browser }) => {
  test.skip(BEFORE)
  const room = await projectRoom('개발 도구')
  const p = await pageAs(browser, PHONE)
  await p.goto(`/projects/${room}`, { waitUntil: 'domcontentloaded' })
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  await send(p, '내 PC 에 jq 설치해 줘')
  const card = p.locator('[data-test=pc-handoff][data-state=pending]')
  await expect(card).toBeVisible({ timeout: 20000 })
  await expect(card).toContainText('내 PC 에서 할까요?')
  await expect(card.locator('[data-test=pc-handoff-what]')).toHaveText('이 PC 를 바꾸는 일이에요')
  await expect(card.locator('[data-test=pc-handoff-where]')).toContainText('내 PC(가람의 MacBook) · Claude Code')
  await expect(p.locator('[data-test=local-run]')).toHaveCount(0)
  expect(await noSideways(p)).toBe(true)
  await shot(p, 'mph-04-card-390')
  const desk = await pageAs(browser, DESK)
  await desk.goto(`/projects/${room}`, { waitUntil: 'domcontentloaded' })
  await expect(desk.locator('[data-test=pc-handoff][data-state=pending]')).toBeVisible({ timeout: 20000 })
  await shot(desk, 'mph-04-card-1280')
  await card.locator('[data-test=pc-handoff-go]').click()
  await expect(p.locator('[data-test=pc-handoff][data-state=started]')).toBeVisible({ timeout: 15000 })
  await expect(desk.locator('[data-test=pc-handoff][data-state=started]')).toBeVisible({ timeout: 15000 })
  await expect(handAnswer(p).first()).toContainText('jq 를 설치했어요', { timeout: 40000 })
  expect(await noSideways(p)).toBe(true)
  await shot(p, 'mph-04-started-390')
})

test('F-MPH-05 PC 1280: 대화의 에이전트를 「Claude Code · 내 PC」로 골라 두면 그 CLI 가 답한다 — 라우터는 묻지 않는다', async ({ browser }) => {
  test.skip(BEFORE)
  // (her PC runs two at a time and the runs of the tests before still wait after their turns: her app comes on afresh — the newest link
  // with room takes the run)
  pc.stop()
  pc = await S.pc(GR, { name: '가람의 MacBook', settleMs: 120_000 })
  const room = await projectRoom('내 PC 대화')
  await S.api(GR.token, '/local-agents/chat/choice', { method: 'PUT', body: { key: room, agent: 'claude-code' } })
  const before = routerCalls.length
  const p = await pageAs(browser, DESK)
  await p.goto(`/projects/${room}`, { waitUntil: 'domcontentloaded' })
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  await expect(p.locator('[data-testid=composer-plus-mark]').first()).toBeVisible({ timeout: 15000 })
  // (the stand-in CLI runs the directives under her question)
  await box(p).fill(`내 노트북 시리얼 넘버 알려 줘\nBASH system_profiler SPHardwareDataType | grep Serial :: Serial Number (system): ${SERIAL}\nSAY :: 시리얼 넘버는 ${SERIAL} 예요`)
  await box(p).press('Enter')
  await expect(p.locator('[data-test=msg-agent-tag]').last()).toHaveText('→ Claude Code · 내 PC')
  await expect(p.locator('[data-test=msg-local-answer]').last()).toHaveText('Claude Code · 내 PC', { timeout: 40000 })
  await expect(p.locator('.row.r-agent.k-text').last()).toContainText(SERIAL)
  expect(routerCalls.length).toBe(before)
  await shot(p, 'mph-05-picked-1280')
})

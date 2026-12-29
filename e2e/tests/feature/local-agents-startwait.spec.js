// Handing work to the PC's own CLI when the CLI first waits in its terminal, and the hand-over message itself (spec
// openspec/specs/local-agents 「CLI 가 첫 메시지 전에 터미널에서 기다리면 …」 · 「채팅 실행의 첫 메시지는 …」; two phone recordings of
// 2026-11-29, 20:13 and 20:14: the 「대화」 view said only 「CLI 가 시작하기를 기다려요」 while Claude Code sat on its first-run theme choice —
// 「이거 누르기 전에는 내가 이거 엔터 칠 생각을 못 하겠지 … 그러니까 이거를 알려줘야 되는 거야」 — and the first message showed as raw
// <pasted_content …> text — 「이건 뭐니 지금」). Fictional people:
//   윤태호 — his PC (the desktop app's own runner; fake Claude Code — desktop/test/fixtures/fake-tui.js — as 2.1.332 on a computer where
//            it never ran: its theme choice and security notes first, a pasted message recorded wrapped in <pasted_content>)
//   서하린 — a participant of his instance, on a phone
// The model that reads the screen is a fake OpenAI-compatible server of this file (the judge's own call: the screen in, a key, how sure,
// and one line out) — no other model call answers (503).
// F-LA-01 서하린 (390px): the card — the model's line, the screen, 「윤태호님이 터미널에서 답해야 해요」, no keys; the 「터미널」 tab's dot
// F-LA-02 윤태호 (390px): the keys, Enter recommended → pressed → the next screen (unsure: no recommendation) → 「터미널 보기」 → Enter
//         from the card → the CLI takes the step's prompt: the card is gone for both, the prompt folded as 「단계 프롬프트」 without the
//         wrapper; the step's CLI started in the mode of the 「권한 확인」 setting (auto — change local-agent-no-stall)
// (These screens are the person's to answer here: an older Claude Code that does not skip its first run (FAKE_TUI_NO_DEMO), and the server
// choosing by itself turned off (PRO_LOCAL_WAIT_AUTO_MAX=0). With both on: local-agent-no-stall.spec.js.)
// F-LA-03 a chat run still starting (output flowing — nothing read yet): the empty line points to 「터미널」, 「터미널 보기」 switches
// F-LA-04 the chat run's first message: his own words as the bubble, 「넘겨준 내용 — 대화 요약 · 작업 폴더 안내」 folded, plain text, no wrapper
// F-LA-05 an older desktop that does not mark the first message (the conversation's `first` taken out on the way): still folded — and in
//         the chat's next run (the same CLI session resumed: the older hand-over is in its conversation too, and the CLI is given only the
//         words) a short reply 「네」 is this run's message, not the older hand-over that also holds 「네」 — which is folded too
// It starts its own stack (lib/localStack.js: a BFF in tenant localagent-wait and Vite, on free ports from 8790 · 5190).
//   cd e2e && npx playwright test --project=feature tests/feature/local-agents-startwait.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, SHOTS as LA_SHOTS, waitFor } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(LA_SHOTS, 'start-wait')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const THEME_SAYS = 'Claude Code 를 처음 켤 때 고르는 화면 테마예요. Enter 를 누르면 기본 테마로 시작해요'
const NOTES_SAYS = 'Claude Code 의 보안 안내예요. 읽은 뒤 Enter 를 누르면 넘어가요'
let S, TH, HR, inst, pcT, model, main
const asked = [] // what the fake model was asked: {screen}
const ACT = { id: 'memo', name: '회의 메모', instruction: 'WRITE_OUT 메모.md :: 안건 1. 예산' }

// the judge's model: by what the screen shows (the newest screen first — without the server's screen model the screen is the scrollback's tail)
function startModel() {
  const srv = http.createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const b = (() => { try { return JSON.parse(raw) } catch { return {} } })()
    const user = String(b.messages?.find((m) => m.role === 'user')?.content || '')
    if (!req.url.includes('/chat/completions') || !/\[지금 화면\]/.test(user)) { res.writeHead(503); return res.end('{}') }
    // (the screen is the prompt's last section — the prompt names 「[지금 화면]」 once more before it, saying it is data)
    const screen = user.split('[지금 화면]').pop() || ''
    // (the second question after a recommended key: does the screen ask to grant something? — these screens do not)
    const consentCheck = /\n- yes: /.test(user)
    asked.push({ screen, consentCheck })
    const a = consentCheck ? { key: 'no', confidence: 0.9 }
      : /Security notes/.test(screen) ? { key: 'enter', confidence: 0.55, say: NOTES_SAYS }
      : /Choose the text style/.test(screen) ? { key: 'enter', confidence: 0.93, say: THEME_SAYS }
        : { key: 'none', confidence: 0.9, say: '켜지는 중이에요' }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(a) }, finish_reason: 'stop' }] }))
  })
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)))
}
async function page(browser, who, { route = null } = {}) {
  const ctx = await browser.newContext({ ...PHONE, baseURL: S.web })
  await ctx.addInitScript(([s]) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, [JSON.stringify(who.session)])
  const p = await ctx.newPage()
  if (route) await p.routeWebSocket(/\/api\/local-agents\/term/, route)
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
// (an instance's page: the run cards above its conversation — the conversation's own card is the compact one; a chat: the card under the message)
const card = (p, jobId) => p.locator(`[data-test=local-runs] [data-test=local-run][data-job="${jobId}"], .row [data-test=local-run][data-job="${jobId}"]`).first()
const tab = (c, v) => c.locator(`[data-test=local-run-view][data-view=${v}]`)
const cliLog = () => (fs.existsSync(S.fakeEnv.FAKE_CLI_LOG) ? fs.readFileSync(S.fakeEnv.FAKE_CLI_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [])
const chatJobs = () => S.q(`select * from pro_local_jobs where tenant_id=$1 and kind='chat' order by created_at`, [S.tenant])

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  model = await startModel()
  const M = `http://127.0.0.1:${model.address().port}/v1`
  S = await startStack({ tenant: 'localagent-wait', apiFrom: 8790, webFrom: 5190, env: {
    PRO_LLM_BASE_URL: M, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '1', PRO_LOCAL_WAIT_QUIET_MS: '800', PRO_LOCAL_WAIT_AUTO_MAX: '0',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE } })
  TH = await S.person('pro-rt-local-wait-t@uengine.org', '윤태호')
  HR = await S.person('pro-rt-local-wait-h@uengine.org', '서하린')
  for (const p of [TH, HR]) await S.join(p)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH.id])
  await S.q(`delete from pro_chat_agents where user_id=$1`, [TH.id])
  ;[main] = await S.api(TH.token, '/threads')
  inst = await S.instance('주간 회의 — 첫 실행(기다림)', [ACT], [TH, HR], { owner: TH.id })
  // (his Claude Code was never set up on this computer; it keeps a pasted message wrapped, as 2.1.332 does)
  Object.assign(process.env, { FAKE_TUI_FIRST_RUN: '1', FAKE_TUI_NO_DEMO: '1', FAKE_TUI_PASTE_WRAP: '1' })
  pcT = await S.pc(TH, { name: '윤태호의 맥', settleMs: 1500 })
})
test.afterAll(async () => {
  for (const k of ['FAKE_TUI_FIRST_RUN', 'FAKE_TUI_NO_DEMO', 'FAKE_TUI_PASTE_WRAP', 'FAKE_TUI_SLOW_START']) delete process.env[k]
  try { pcT?.stop() } catch { /* gone */ }
  if (S) {
    await S.q(`delete from pro_chat_agents where tenant_id=$1`, [S.tenant]).catch(() => {})
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH?.id]).catch(() => {})
    await S.q(`delete from pro_thread_folders where user_id=$1`, [TH?.id]).catch(() => {})
    await S.stop()
  }
  model?.close()
})

let phoneH, phoneT, job, todo
test('F-LA-01 서하린(390px): CLI 가 첫 메시지 전에 터미널에서 기다리면 그 까닭 한 줄과 화면이 카드로, 키는 없고 「윤태호님이 터미널에서 답해야 해요」, 「터미널」 탭에 점', async ({ browser }) => {
  phoneH = await page(browser, HR)
  await phoneH.goto(`/projects/p/${encodeURIComponent(inst.inst)}`)
  todo = await inst.step(ACT, TH, { agent: 'claude-code', offline: 'wait' })
  job = await waitFor(async () => { const j = await S.jobOf(todo); return ['offered', 'running'].includes(j?.state) ? j : null }, 20000, 'sent')
  const c = card(phoneH, job.id)
  await expect(tab(c, 'chat')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 })
  const w = c.locator('[data-test=local-run-wait]')
  await expect(w).toBeVisible({ timeout: 30000 })
  await expect(w).toContainText('Claude Code가 시작하기 전에 터미널에서 답을 기다려요')
  await expect(w.locator('[data-test=local-run-wait-explain]')).toHaveText(THEME_SAYS)
  await expect(w.locator('[data-test=local-run-wait-screen]')).toContainText('Choose the text style that looks best with your terminal')
  await expect(w.locator('[data-test=local-run-wait-keys]')).toHaveCount(0)
  await expect(w.locator('[data-test=local-run-wait-other]')).toHaveText('윤태호님이 터미널에서 답해야 해요')
  await expect(c.locator('[data-test=local-run-term-dot]')).toBeVisible()
  await expect(c.locator('[data-test=local-run-conv-empty]')).toHaveCount(0)
  expect(cliLog().some((x) => x.onboarding === 'theme')).toBe(true)
  // the screen box scrolls inside itself; the page does not
  expect(await noOverflow(phoneH)).toBe(true)
  await w.scrollIntoViewIfNeeded()
  await shot(phoneH, 'la01-viewer-wait')
})

test('F-LA-02 윤태호(390px): 추천 키(Enter)를 누르면 다음 화면을 다시 읽고, 「터미널 보기」, 카드의 Enter 로 CLI 가 단계 프롬프트를 받으면 두 사람의 카드에서 사라진다', async ({ browser }) => {
  phoneT = await page(browser, TH)
  await phoneT.goto(`/projects/p/${encodeURIComponent(inst.inst)}`)
  const c = card(phoneT, job.id)
  await expect(tab(c, 'chat')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 })
  const w = c.locator('[data-test=local-run-wait]')
  await expect(w).toBeVisible({ timeout: 20000 })
  await expect(w).toHaveAttribute('data-key', 'enter')
  const keys = w.locator('[data-test=local-run-wait-key]')
  await expect(keys).toHaveCount(11)
  await expect(w.locator('[data-test=local-run-wait-key].rec')).toHaveAttribute('data-key', 'enter')
  await expect(w.locator('[data-test=local-run-wait-key].rec')).toContainText('추천')
  await expect(w.locator('[data-test=local-run-wait-other]')).toHaveCount(0)
  expect(await noOverflow(phoneT)).toBe(true)
  await w.scrollIntoViewIfNeeded()
  await shot(phoneT, 'la02-owner-wait-theme')
  const readings = asked.filter((x) => !x.consentCheck).length
  // (the recommended Enter was checked once more: the theme screen asks to grant nothing)
  expect(asked.some((x) => x.consentCheck && /Choose the text style/.test(x.screen))).toBe(true)
  // Enter, as the terminal's key bar sends it: the theme is kept, the security notes come — read again, unsure (no recommendation)
  await w.locator('[data-test=local-run-wait-key][data-key=enter]').click()
  await expect(w.locator('[data-test=local-run-wait-sent]')).toContainText('Enter를 눌렀어요')
  await waitFor(() => cliLog().some((x) => x.onboarding === 'notes'), 10000, 'the notes')
  await expect(w.locator('[data-test=local-run-wait-explain]')).toHaveText(NOTES_SAYS, { timeout: 20000 })
  await expect(w).toHaveAttribute('data-key', '')
  await expect(w.locator('[data-test=local-run-wait-key].rec')).toHaveCount(0)
  await expect(w.locator('[data-test=local-run-wait-screen]')).toContainText('Press Enter to continue')
  // (the screen box opens at its bottom — where the terminal asks — not at the theme lines above it)
  await expect.poll(() => w.locator('[data-test=local-run-wait-screen]').evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop), { timeout: 5000 }).toBeLessThan(4)
  expect(asked.filter((x) => !x.consentCheck).length - readings).toBe(1)
  await expect(card(phoneH, job.id).locator('[data-test=local-run-wait-explain]')).toHaveText(NOTES_SAYS)
  await w.scrollIntoViewIfNeeded()
  await shot(phoneT, 'la02-owner-wait-notes')
  // 「터미널 보기」: the card shows its terminal
  await w.locator('[data-test=local-run-wait-term]').click()
  await expect(tab(c, 'term')).toHaveAttribute('aria-selected', 'true')
  await expect(c.locator('[data-test=local-run-terminal] .xterm-rows')).toContainText('Security notes', { timeout: 15000 })
  await c.scrollIntoViewIfNeeded()
  await shot(phoneT, 'la02-owner-terminal')
  // back to 「대화」 and Enter from the card: the CLI starts and takes the step's prompt
  await tab(c, 'chat').click()
  await w.locator('[data-test=local-run-wait-key][data-key=enter]').click()
  await waitFor(() => cliLog().some((x) => x.onboarding === 'done'), 10000, 'set up')
  for (const p of [phoneT, phoneH]) {
    const pc = card(p, job.id)
    await expect(pc.locator('[data-test=local-run-wait]')).toHaveCount(0, { timeout: 20000 })
    await expect(pc.locator('[data-test=local-run-term-dot]')).toHaveCount(0)
    const first = pc.locator('[data-test=local-run-conv-user][data-first=yes]')
    await expect(first.locator('[data-test=local-run-conv-who]')).toHaveText('단계 프롬프트', { timeout: 20000 })
    await expect(first).not.toContainText('pasted_content')
  }
  // (the CLI's own record kept the wrapper — the view never shows it)
  expect(cliLog().some((x) => x.received && x.session)).toBe(true)
  // a process step's run: the person's setting too, auto when they chose nothing (local-agent-no-stall — before: acceptEdits)
  const start = cliLog().find((x) => Array.isArray(x.args) && x.kind === 'claude')
  expect(start.args.join(' ')).toContain('--permission-mode auto')
  await card(phoneT, job.id).scrollIntoViewIfNeeded()
  await shot(phoneT, 'la02-owner-taken')
  const done = await S.settled(todo, 60000)
  expect(done.state, done.error || '').toBe('done')
  for (const p of [phoneT, phoneH]) expect(p.errors).toEqual([])
})

let chatJob
// (「네」 is in it on purpose: F-LA-05's next message is just 「네」, which this older hand-over then holds too)
const WORDS = '다음 주 회의 메모를 네 줄로 남겨 줘\nWRITE 회의.md :: 안건 1. 예산 2. 일정'
test('F-LA-03 채팅 실행이 아직 켜지는 중이면(출력이 이어짐 — 읽기 전): 빈 줄이 「터미널」을 가리키고 「터미널 보기」로 바뀐다', async () => {
  await phoneT.goto('/chat')
  await expect(phoneT.locator('.composer textarea').first()).toBeVisible({ timeout: 20000 })
  // (a slow start: its spinner keeps the output going — the server reads nothing while it flows)
  process.env.FAKE_TUI_SLOW_START = '9000'
  const starts = () => cliLog().filter((x) => Array.isArray(x.args) && x.kind === 'claude').length
  const before = starts()
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${main.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TH.token}` },
    body: JSON.stringify({ text: WORDS, agent: 'claude-code' }) })
  await r.text()
  chatJob = (await waitFor(async () => (await chatJobs())[0], 15000, 'the chat job')).id
  await waitFor(() => starts() > before, 20000, 'its CLI started')
  // (a chat run the person started: auto mode — desktop 0.2.12, the setting's default, offered by the fake's help)
  expect(cliLog().filter((x) => Array.isArray(x.args) && x.kind === 'claude').at(-1).args.join(' ')).toContain('--permission-mode auto')
  delete process.env.FAKE_TUI_SLOW_START
  // (a phone opens on 홈: the chat is its 「채팅」 tab)
  await phoneT.locator('.top .seg button[data-tab="chat"]').click()
  const c = card(phoneT, chatJob)
  await expect(c).toBeVisible({ timeout: 20000 })
  await expect(tab(c, 'chat')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 })
  const empty = c.locator('[data-test=local-run-conv-empty]')
  await expect(empty).toContainText('CLI 가 시작하기를 기다려요 — 오래 걸리면 「터미널」에서 확인해 주세요', { timeout: 15000 })
  await expect(c.locator('[data-test=local-run-wait]')).toHaveCount(0)
  await c.scrollIntoViewIfNeeded()
  await shot(phoneT, 'la03-chat-starting')
  await empty.locator('[data-test=local-run-conv-term]').click()
  await expect(tab(c, 'term')).toHaveAttribute('aria-selected', 'true')
  await expect(c.locator('[data-test=local-run-terminal] .xterm-rows')).toContainText('Starting', { timeout: 10000 })
  await tab(c, 'chat').click()
})

test('F-LA-04 채팅 실행의 첫 메시지: 보낸 말 그대로가 말풍선, 「넘겨준 내용 — 대화 요약 · 작업 폴더 안내」는 접혀 있고 펼치면 일반 글(감싼 표시 없이)', async () => {
  const c = card(phoneT, chatJob)
  const first = c.locator('[data-test=local-run-conv-user][data-first=yes]')
  await expect(first.locator('[data-test=local-run-conv-words]')).toHaveText(WORDS, { timeout: 30000 })
  await expect(first.locator('[data-test=local-run-conv-who]')).toHaveText('윤태호 · 채팅에서 보냄')
  const given = first.locator('[data-test=local-run-conv-given]')
  await expect(given).toHaveText(/넘겨준 내용 — 대화 요약 · 작업 폴더 안내/)
  await expect(first.locator('[data-test=local-run-conv-given-text]')).toHaveCount(0)
  expect(await noOverflow(phoneT)).toBe(true)
  await first.scrollIntoViewIfNeeded()
  await shot(phoneT, 'la04-chat-first-folded')
  await given.click()
  const text = first.locator('[data-test=local-run-conv-given-text]')
  await expect(text).toContainText('[작업 폴더]')
  await expect(text).toContainText('안건 1. 예산 2. 일정')
  await expect(text).not.toContainText('pasted_content')
  await expect(c.locator('[data-test=local-run-conversation]')).not.toContainText('pasted_content')
  expect(await noOverflow(phoneT)).toBe(true)
  await text.scrollIntoViewIfNeeded()
  await shot(phoneT, 'la04-chat-first-open')
  // the CLI's own record has the wrapper (as 2.1.332's)
  const j = await waitFor(async () => { const x = (await chatJobs())[0]; return x?.session_id ? x : null }, 20000, 'session')
  const rec = fs.readdirSync(path.join(S.cliEnv.CLAUDE_CONFIG_DIR, 'projects')).map((d) => path.join(S.cliEnv.CLAUDE_CONFIG_DIR, 'projects', d, `${j.session_id}.jsonl`)).find((f) => fs.existsSync(f))
  expect(fs.readFileSync(rec, 'utf8')).toContain('<pasted_content id=')
  expect(phoneT.errors).toEqual([])
})

test('F-LA-05 첫 메시지 표시가 없는 이전 데스크톱(대화 항목의 first 를 빼고 전달): 그래도 보낸 말이 말풍선, 넘겨준 내용은 접혀 있다', async ({ browser }) => {
  // (the conversation's items on their way to this page are as a desktop up to 0.2.11 sends them for 2.1.332's record: no `first` on the
  // wrapped hand-over — and, in a resumed session, `first` on the first older message that starts with the run's words: 「네, 그렇게 해 주세요」
  // for 「네」)
  const startsYes = (t) => /^\s*(?:<pasted_content[^>]*>\n?)?네/.test(String(t || ''))
  const old = await page(browser, TH, { route: (ws) => {
    const server = ws.connectToServer()
    ws.onMessage((m) => server.send(m))
    server.onMessage((m) => {
      try {
        const x = JSON.parse(String(m))
        if (x.type === 'tx' && Array.isArray(x.items)) {
          for (const it of x.items) delete it.first
          const yes = x.items.find((it) => it.t === 'user' && startsYes(it.text) && !/^\s*(?:<pasted_content[^>]*>\n?)?네\s*$/.test(it.text))
          if (yes) yes.first = true
          return ws.send(JSON.stringify(x))
        }
      } catch { /* as it came */ }
      ws.send(m)
    })
  } })
  await old.goto('/chat')
  await old.locator('.top .seg button[data-tab="chat"]').click()
  const c = card(old, chatJob)
  await expect(tab(c, 'chat')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 })
  const first = c.locator('[data-test=local-run-conv-user][data-first=yes]')
  await expect(first.locator('[data-test=local-run-conv-words]')).toHaveText(WORDS, { timeout: 30000 })
  await expect(first.locator('[data-test=local-run-conv-given-text]')).toHaveCount(0)
  await expect(c.locator('[data-test=local-run-conversation]')).not.toContainText('pasted_content')
  await expect(c.locator('[data-test=local-run-conv-user]')).toHaveCount(1)
  await first.scrollIntoViewIfNeeded()
  await shot(old, 'la05-old-desktop-folded')
  // the chat's next runs, the same CLI session resumed each time: 「네, 그렇게 해 주세요」, then 「네」 — the last one's conversation starts with the
  // older hand-over (which holds 「네」 too) and the older 「네, 그렇게 해 주세요」 (which an old desktop marks as 「네」's first)
  const took = () => cliLog().filter((x) => x.received).length
  const say = async (text, n) => {
    await waitFor(async () => (await chatJobs())[n - 1]?.state === 'done', 30000, `run ${n} ended`)
    const before = took()
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${main.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TH.token}` },
      body: JSON.stringify({ text, agent: 'claude-code' }) })
    await r.text()
    const job = await waitFor(async () => (await chatJobs())[n], 15000, `run ${n + 1}`)
    expect(job.chat.resumeOf).toBeTruthy()
    await waitFor(() => took() > before, 30000, `run ${n + 1}'s CLI took its message`)
    return job
  }
  const yesJob = await say('네, 그렇게 해 주세요', 1)
  const next = await say('네', 2)
  const cy = card(old, yesJob.id)
  await expect(cy.locator('[data-test=local-run-conv-user][data-first=yes] [data-test=local-run-conv-words]')).toHaveText('네, 그렇게 해 주세요', { timeout: 30000 })
  const c2 = card(old, next.id)
  await expect(tab(c2, 'chat')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 })
  const mine = c2.locator('[data-test=local-run-conv-user][data-first=yes]')
  await expect(mine).toHaveCount(1, { timeout: 30000 })
  await expect(mine.locator('[data-test=local-run-conv-words]')).toHaveText('네')
  await expect(mine.locator('[data-test=local-run-conv-who]')).toHaveText('윤태호 · 채팅에서 이어서 보냄')
  // (a resumed session is given only the words — nothing more was handed over, so nothing is folded)
  await expect(mine.locator('[data-test=local-run-conv-given]')).toHaveCount(0)
  // the older hand-over is still in this session's conversation — not this run's first, and folded like one: its person's words as the
  // bubble, the recap and the folder's notes under 「넘겨준 내용」 (found by the hand-over's own section header, the wrapper gone, no `first`)
  const older = c2.locator('[data-test=local-run-conv-user][data-handover=yes]:not([data-first])')
  await expect(older).toHaveCount(1)
  await expect(older.locator('[data-test=local-run-conv-words]')).toHaveText(WORDS)
  await expect(older.locator('[data-test=local-run-conv-who]')).toHaveText('윤태호 · 앞선 실행 · 채팅에서 보냄')
  await expect(older.locator('[data-test=local-run-conv-given]')).toHaveText(/넘겨준 내용 — 대화 요약 · 작업 폴더 안내/)
  await expect(older.locator('[data-test=local-run-conv-given-text]')).toHaveCount(0)
  await expect(c2.locator('[data-test=local-run-conversation]')).not.toContainText('git 명령')
  await expect(c2.locator('[data-test=local-run-conversation]')).not.toContainText('님의 메시지]')
  await expect(c2.locator('[data-test=local-run-conversation]')).not.toContainText('pasted_content')
  // (the older 「네, 그렇게 해 주세요」 an old desktop marked as the first: a message of an earlier run — not this run's, not folded, its own credit)
  const yesOld = c2.locator('[data-test=local-run-conv-user]', { hasText: '네, 그렇게 해 주세요' })
  await expect(yesOld).toHaveCount(1)
  await expect(yesOld).not.toHaveAttribute('data-first', 'yes')
  await expect(yesOld).not.toHaveAttribute('data-handover', 'yes')
  await expect(yesOld.locator('[data-test=local-run-conv-who]')).toHaveText('윤태호 입력')
  await mine.scrollIntoViewIfNeeded()
  await shot(old, 'la05-old-desktop-resumed')
  expect(old.errors).toEqual([])
})

// The run card's 「대화」 · 「터미널」 · its own input — what the 2026-12-14 recording found (change local-agent-run-view, spec
// openspec/specs/local-agents):
//   「대화」 showed the person's words with the CLI's paste mark — 「다시해봐 </pasted_content id="df70">」 (Claude Code 2.1.341 closes a paste
//   with its id too); 「터미널」 spread every Hangul syllable a cell apart; in 「전체 화면」 there was no input — 「여기에 또 입력창이 있어야 해 …
//   터미널에 들어가야만 지금 입력을 할 수 있거든」 — and only the CLI's owner may type into it, everyone else suggests.
// Fictional people:
//   윤가람 — his PC (the desktop app's own runner, fake Claude Code — desktop/test/fixtures/fake-tui.js, recording a paste as 2.1.341 does:
//            FAKE_TUI_PASTE_WRAP=id) runs his chat's Claude Code and a step of 「세미나 견적」
//   정하윤 — a participant of that instance, at her desk
// F-LAV-01 「대화」: the person's words only — the first message and 「다시해봐」 (pasted into the running CLI), no paste mark
// F-LAV-02 a run an older PC app relays (its items keep the marks — the page takes them off): the same bubbles
// F-LAV-03 「터미널」: Hangul syllables close up — the glyph fills about 90 % of its two cells (before: about 72 % on a Mac)
// F-LAV-04 「전체 화면」 of a chat's run: its owner's own input under both views — the words go into that CLI and into the chat
// F-LAV-04b the same on his phone (390px, dark): the input inside the screen, the page never wider than it
// F-LAV-05 someone else's run in 「전체 화면」: only 「프롬프트 제안하기」, keys typed into the terminal never reach the CLI, …/steer 403
// It starts its own stack (lib/localStack.js: a BFF in tenant localagent-runview and Vite, on free ports from 8970 · 5370). No model.
//   cd e2e && npx playwright test --project=feature tests/feature/local-agent-run-view.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, SHOTS, waitFor } from '../../lib/localStack.js'
import { TERM_FONT, TERM_HANGUL } from '../../../src/localTermTheme.js'

test.describe.configure({ mode: 'serial' })
const DESK = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const FIRST = '세미나 견적서 초안을 써 줘'
const AGAIN = '다시해봐'
const MORE = '표로 다시 정리해 줘'
let S, TH, HR, main, pcT, chatJob

async function page(browser, who, { theme = null, view = null, opts = DESK } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, v]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    if (th) localStorage.setItem('pgpt-pro-theme', th)
    if (v) localStorage.setItem('pgl.localRun.view', v)
  }, [JSON.stringify(who.session), theme, view])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const card = (p, jobId) => p.locator(`[data-test=local-run][data-job="${jobId}"]`).first()
const tab = (c, v) => c.locator(`[data-test=local-run-view][data-view=${v}]`)
// (each person's bubble: a hand-over's words, a steer's words, a message typed into the CLI)
const words = (c) => c.locator('[data-test=local-run-conv-user] .bubble pre.plain')
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
const cliLog = () => (fs.existsSync(S.fakeEnv.FAKE_CLI_LOG) ? fs.readFileSync(S.fakeEnv.FAKE_CLI_LOG, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const chatJobs = () => S.q(`select * from pro_local_jobs where tenant_id=$1 and kind='chat' and user_id=$2 order by created_at`, [S.tenant, TH.id])
const say = async (who, text) => (await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${main.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${who.token}` },
  body: JSON.stringify({ text, agent: 'claude-code' }) })).text()
// the session records the CLI kept (its jsonl), every one under the stack's folder
function records(dir = S.root, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory() && e.name !== 'node_modules' && e.name !== '.git') records(p, out)
    else if (e.isFile() && e.name.endsWith('.jsonl')) out.push(fs.readFileSync(p, 'utf8'))
  }
  return out
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: 'localagent-runview', apiFrom: 19443, webFrom: 19444,
    env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE } })
  TH = await S.person('pro-rt-runview-t@uengine.org', '윤가람')
  HR = await S.person('pro-rt-runview-h@uengine.org', '정하윤')
  for (const p of [TH, HR]) await S.join(p)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH.id])
  await S.q(`delete from pro_chat_agents where user_id=$1`, [TH.id])
  ;[main] = await S.api(TH.token, '/threads')
  // (his Claude Code records a paste as 2.1.341 does — the closing tag with the id)
  process.env.FAKE_TUI_PASTE_WRAP = 'id'
  pcT = await S.pc(TH, { name: '윤가람의 맥', settleMs: 180_000 })
})
test.afterAll(async () => {
  delete process.env.FAKE_TUI_PASTE_WRAP
  try { pcT?.stop() } catch { /* gone */ }
  if (S) {
    await S.q(`delete from pro_chat_agents where tenant_id=$1`, [S.tenant]).catch(() => {})
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH?.id]).catch(() => {})
    await S.q(`delete from pro_thread_folders where user_id=$1`, [TH?.id]).catch(() => {})
    await S.stop()
  }
})

let desk
test('F-LAV-01 「대화」: 사람의 말만 — 첫 메시지도, 일하는 CLI 에 붙여 넣은 「다시해봐」도 붙여 넣기 표시 없이', async ({ browser }) => {
  desk = await page(browser, TH, { view: 'chat' })
  await desk.goto('/chat')
  await expect(desk.locator('.composer textarea').first()).toBeVisible({ timeout: 20000 })
  await say(TH, FIRST)
  chatJob = (await waitFor(async () => (await chatJobs())[0], 15000, 'the chat run')).id
  await waitFor(() => cliLog().some((x) => x.received), 30000, 'its CLI took the first message')
  await waitFor(async () => (await chatJobs())[0]?.state === 'running', 20000, 'running')
  // the next words go into the same CLI while it waits after its turn: a paste, recorded with the 2.1.341 marks
  await say(TH, AGAIN)
  await waitFor(() => cliLog().some((x) => x.received === AGAIN), 30000, 'its CLI took 「다시해봐」')
  expect((await chatJobs()).length, 'the same run').toBe(1)
  await waitFor(() => records().some((t) => t.includes(`${AGAIN}\\n</pasted_content id=\\"`)), 15000, 'the CLI kept 「다시해봐」 inside 2.1.341 paste marks')
  const c = card(desk, chatJob)
  await expect(c).toBeVisible({ timeout: 20000 })
  await expect(tab(c, 'chat')).toHaveAttribute('aria-selected', 'true')
  await expect(words(c)).toHaveText([FIRST, AGAIN], { timeout: 30000 })
  await expect(c.locator('[data-test=local-run-conversation]')).not.toContainText('pasted_content')
  await c.locator('[data-test=local-run-conv-user]').last().scrollIntoViewIfNeeded()
  await shot(desk, 'lav01-chat-no-paste-mark')
  expect(desk.errors).toEqual([])
  // the same on his phone (390px, dark): the chat's 「채팅」 tab, the run's 「대화」
  const ph = await page(browser, TH, { theme: 'dark', view: 'chat', opts: PHONE })
  await ph.goto('/chat')
  await ph.locator('.top .seg button[data-tab="chat"]').click()
  const pc = card(ph, chatJob)
  await expect(pc).toBeVisible({ timeout: 20000 })
  await expect(words(pc)).toHaveText([FIRST, AGAIN], { timeout: 30000 })
  await expect(pc.locator('[data-test=local-run-conversation]')).not.toContainText('pasted_content')
  expect(await ph.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await pc.locator('[data-test=local-run-conv-user]').last().scrollIntoViewIfNeeded()
  await shot(ph, 'lav01-phone-dark-chat')
  await ph.context().close()
})

test('F-LAV-02 옛 PC 앱이 보낸 대화(항목에 2.1.341 표시가 남아 있음): 화면이 표시를 떼고 같은 말풍선', async ({ browser }) => {
  const old = await page(browser, TH, { view: 'chat' })
  // (what a desktop from before this change relays: the person's items as the CLI recorded them)
  await old.routeWebSocket(/\/api\/local-agents\/term/, (ws) => {
    const server = ws.connectToServer()
    ws.onMessage((m) => server.send(m))
    server.onMessage((m) => {
      let o
      try { o = JSON.parse(String(m)) } catch { ws.send(m); return }
      if (o.type === 'tx' && Array.isArray(o.items)) {
        o.items = o.items.map((it) => (it.t === 'user' && !it.cmd ? { ...it, text: `<pasted_content id="df70">\n${it.text}\n</pasted_content id="df70">` } : it))
      }
      ws.send(JSON.stringify(o))
    })
  })
  await old.goto('/chat')
  const c = card(old, chatJob)
  await expect(c).toBeVisible({ timeout: 20000 })
  await expect(words(c)).toHaveText([FIRST, AGAIN], { timeout: 30000 })
  await expect(c.locator('[data-test=local-run-conversation]')).not.toContainText('pasted_content')
  await c.locator('[data-test=local-run-conv-user]').last().scrollIntoViewIfNeeded()
  await shot(old, 'lav02-old-desktop-no-paste-mark')
  await old.context().close()
})

test('F-LAV-03 「터미널」의 한글: 음절이 두 칸의 대부분을 채워 글자 사이가 벌어지지 않는다', async () => {
  const c = card(desk, chatJob)
  await tab(c, 'term').click()
  const term = c.locator('[data-test=local-run-terminal]')
  await expect(term).toHaveAttribute('data-term-state', 'live', { timeout: 20000 })
  await expect(term).toHaveAttribute('data-owner', 'yes')
  // (a browser: no app holds this run — the terminal comes through the server)
  await expect(term).toHaveAttribute('data-term-way', 'relay')
  await term.locator('.xterm-rows').click()
  const HANGUL = '견적서를 부가세 포함으로 고쳐 주세요'
  await desk.keyboard.insertText(HANGUL)
  await expect(term.locator('.xterm-rows')).toContainText(HANGUL, { timeout: 15000 })
  const m = await desk.evaluate(async ([font, face]) => {
    const rows = document.querySelector('[data-test=local-run-terminal] .xterm-rows')
    const size = getComputedStyle(rows).fontSize
    await document.fonts.load(`${size} "${face}"`, '가')
    const cx = document.createElement('canvas').getContext('2d')
    const ratio = (f) => { cx.font = `${size} ${f}`; return cx.measureText('가').width / (2 * cx.measureText('M').width) }
    return { now: ratio(font), before: ratio(font.replace(`"${face}", `, '')), family: getComputedStyle(rows).fontFamily }
  }, [TERM_FONT, TERM_HANGUL])
  console.log(`[F-LAV-03] 가 / two cells: ${m.now.toFixed(3)} (without the Hangul face: ${m.before.toFixed(3)})`)
  expect(m.family).toContain(TERM_HANGUL)
  expect(m.now).toBeGreaterThan(0.85)
  expect(m.now).toBeLessThanOrEqual(1)
  await c.scrollIntoViewIfNeeded()
  await shot(desk, 'lav03-terminal-hangul')
  await term.locator('.xterm-screen').screenshot({ path: path.join(SHOTS, 'lav03-terminal-hangul-close.png') })
  for (let i = 0; i < HANGUL.length; i++) await desk.keyboard.press('Backspace')
})

test('F-LAV-04 채팅 실행의 「전체 화면」: 주인의 입력창이 두 보기 아래에 — 보낸 말은 그 CLI 로, 채팅에도 그 사람의 말로', async () => {
  const c = card(desk, chatJob)
  await c.locator('[data-test=local-run-full]').click()
  await expect(c).toHaveAttribute('data-full', 'yes')
  const input = c.locator('[data-test=local-run-input]')
  await expect(input).toBeVisible()
  await expect(c.locator('[data-test=local-run-chat-hint]')).toHaveCount(0)
  await expect(input.locator('[data-test=local-run-steer]')).toHaveAttribute('placeholder', 'Claude Code에 이어서 말하기 — 같은 세션에 들어가요')
  await shot(desk, 'lav04-full-terminal-input')
  await tab(c, 'chat').click()
  await expect(input).toBeVisible()
  await input.locator('[data-test=local-run-steer]').fill(MORE)
  await input.locator('[data-test=local-run-steer-send]').click()
  await waitFor(() => cliLog().some((x) => x.received === MORE), 30000, 'its CLI took the words')
  await expect(input.locator('[data-test=local-run-steer]')).toHaveValue('')
  // the chat: the person's message, tagged with Claude Code
  const said = await waitFor(async () => (await S.q(`select content from pro_messages where thread_id=$1 and role='user' and content->>'text'=$2`, [main.id, MORE]))[0], 10000, 'the chat message')
  expect(said.content.agent?.id).toBe('claude-code')
  await expect(words(c)).toHaveText([FIRST, AGAIN, MORE], { timeout: 30000 })
  await expect(c.locator('[data-test=local-run-conversation]')).not.toContainText('pasted_content')
  await shot(desk, 'lav04-full-chat-sent')
  // closed again: the composer under the card is the input (the hint, no input of its own)
  await c.locator('[data-test=local-run-full]').click()
  await expect(c).toHaveAttribute('data-full', 'no')
  await expect(c.locator('[data-test=local-run-chat-hint]')).toBeVisible()
  await expect(c.locator('[data-test=local-run-input]')).toHaveCount(0)
  expect(desk.errors).toEqual([])
})

test('F-LAV-04b 휴대폰(390px · 밤)의 「전체 화면」에서도 주인의 입력란이 화면 안에 보인다', async ({ browser }) => {
  const ph = await page(browser, TH, { theme: 'dark', view: 'chat', opts: PHONE })
  await ph.goto('/chat')
  await ph.locator('.top .seg button[data-tab="chat"]').click()
  const c = card(ph, chatJob)
  await expect(c).toBeVisible({ timeout: 20000 })
  await c.locator('[data-test=local-run-full]').click()
  await expect(c).toHaveAttribute('data-full', 'yes')
  const input = c.locator('[data-test=local-run-input]')
  await expect(input).toBeVisible()
  const box = await input.boundingBox()
  expect(box.y + box.height).toBeLessThanOrEqual(844)
  expect(box.x + box.width).toBeLessThanOrEqual(390)
  await expect(words(c)).toHaveText([FIRST, AGAIN, MORE], { timeout: 30000 })
  expect(await ph.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await shot(ph, 'lav04-phone-dark-full-input')
  await ph.context().close()
})

test('F-LAV-05 남의 실행의 「전체 화면」: 「프롬프트 제안하기」만 — 터미널에 친 키는 CLI 에 가지 않고, 입력 API 는 403', async ({ browser }) => {
  const ACT = { id: 'quote', name: '견적서 작성', instruction: 'SAY :: 견적서 초안을 만들었어요 — 금액을 확인해 주세요' }
  const inst = await S.instance('세미나 견적 — 달빛커피(입력창)', [ACT], [TH, HR], { owner: TH.id })
  const todo = await inst.step(ACT, TH, { agent: 'claude-code', offline: 'wait' })
  const job = await waitFor(async () => { const j = await S.jobOf(todo); return j?.state === 'running' ? j : null }, 30000, 'the step running')
  const hp = await page(browser, HR, { view: 'term' })
  await hp.goto(`/routines/${encodeURIComponent(inst.inst)}`)
  const c = card(hp, job.id)
  await expect(c).toBeVisible({ timeout: 30000 })
  await expect(c).toHaveAttribute('data-worker', 'no')
  await c.locator('[data-test=local-run-full]').click()
  await expect(c).toHaveAttribute('data-full', 'yes')
  await expect(c.locator('[data-test=local-run-input]')).toHaveCount(0)
  await expect(c.locator('[data-test=local-run-no-steer]')).toHaveText('입력은 윤가람님만 해요 — 제안하면 윤가람님의 입력란에 쌓여요')
  const term = c.locator('[data-test=local-run-terminal]')
  await expect(term).toHaveAttribute('data-term-state', 'live', { timeout: 20000 })
  await expect(term).toHaveAttribute('data-owner', 'no')
  await expect(term.locator('.xterm-rows')).toContainText('견적서 초안을 만들었어요', { timeout: 20000 })
  // her keys in the terminal: nothing reaches the CLI
  await term.locator('.xterm-rows').click()
  await hp.keyboard.type('zzz')
  await hp.waitForTimeout(800)
  expect(cliLog().some((x) => x.typed?.includes('z'))).toBe(false)
  // the input API: the CLI's owner only
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/local-agents/jobs/${job.id}/steer`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HR.token}` },
    body: JSON.stringify({ text: '내가 직접 입력' }) })
  expect(r.status).toBe(403)
  // she suggests: it stacks at 윤가람's input
  await c.locator('[data-test=local-run-suggest]').fill('부가세 포함 금액으로 적어 주세요')
  await c.locator('[data-test=local-run-suggest-send]').click()
  await waitFor(async () => (await S.jobOf(todo))?.suggestions?.some((s) => s.text === '부가세 포함 금액으로 적어 주세요'), 10000, 'the suggestion')
  await shot(hp, 'lav05-other-full-suggest-only')
  await hp.context().close()
  // 윤가람's own card of that step in 「전체 화면」: his input, her suggestion waiting at it
  await desk.goto(`/routines/${encodeURIComponent(inst.inst)}`)
  const mine = card(desk, job.id)
  await expect(mine).toBeVisible({ timeout: 30000 })
  await mine.locator('[data-test=local-run-full]').click()
  await expect(mine.locator('[data-test=local-run-input]')).toBeVisible()
  await expect(mine.locator('[data-test=local-run-suggestions]')).toContainText('부가세 포함 금액으로 적어 주세요')
  await shot(desk, 'lav05-owner-full-input-suggestion')
})

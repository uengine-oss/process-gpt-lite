// A run nobody watches does not stand still at a screen (change local-agent-no-stall — 2026-12-29: a step's Claude Code waited on its first-run
// theme choice while the card said 「로컬 에이전트 실행 중」). The real Lite app in front of its own BFF, the desktop app's own runner, a fake Claude Code
// in a real terminal (desktop/test/fixtures/fake-tui.js), and a fake OpenAI-compatible server for the judge. Fictional people:
//   정하윤 — her PC runs the steps (1280 wide, then 390)   ·   윤가람 — a participant who only watches (390)
// F-LNS-01 a computer where Claude Code was never set up: the step runs through — no wait, auto mode, her config untouched, nobody notified
// F-LNS-02 a notice before it starts: 「나중에」 is chosen (the highlight moves to it first) and the 「대화」 says what and why
// F-LNS-03 a sign-in choice: nothing is pressed; the card says 「답 기다림」 and what for, the watcher sees it without keys, 정하윤 gets one notice
//          on Home → 「답하러 가기」 → she chooses → it goes on and the notice is gone
// F-LNS-04 a command that needs her permission, mid-run: 「답 기다림」, 「허락」 → 「실행 중」 again
// F-LNS-05 a question no hook tells about, mid-run: read once the screen is quiet, shown to her, never answered by itself
// F-LNS-06 dark and English
//   cd e2e && npx playwright test --project=feature tests/feature/local-agent-no-stall.spec.js      (its own stack, tenant localagent-nostall)
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO, waitFor } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = process.env.LNS_SHOTS || path.join(REPO, 'e2e/reports/local-agent-no-stall')
const PC = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TIP = [{ text: 'New: Claude Code for your editor. Install the extension?', options: ['Yes, install it', 'Show me what it does', 'Not now'], at: 0 }]
const LOGIN = [{ text: 'Select login method:', options: ['Claude account with subscription', 'Console account (API usage billing)'], at: 0 }]
const LOGIN_SAYS = '로그인 방법을 고르는 화면이에요. 쓰는 계정을 골라야 시작해요'
let S, HY, GR, inst, pc, model, desk, phoneG
const asked = []
const ACTS = { reply: { id: 'reply', name: '문의 답장 초안 쓰기', instruction: 'WRITE_OUT 답장.md :: 안녕하세요, 가나정밀입니다. 요청하신 납기는 다음 주 수요일이에요.' },
  sum: { id: 'sum', name: '주간 요약 쓰기', instruction: 'WRITE_OUT 요약.md :: 이번 주 문의 12건' },
  sort: { id: 'sort', name: '문의 분류하기', instruction: 'WRITE_OUT 분류.md :: 납기 문의 · 견적 문의' },
  test: { id: 'test', name: '점검 명령 돌리기', instruction: 'ASK npm run check' },
  ship: { id: 'ship', name: '결과 정리하기', instruction: 'HANG Keep the old report or replace it? :: Keep | Replace' } }

function startModel() {
  const srv = http.createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const b = (() => { try { return JSON.parse(raw) } catch { return {} } })()
    const user = String(b.messages?.find((m) => m.role === 'user')?.content || '')
    if (!req.url.includes('/chat/completions') || !/\[지금 화면\]/.test(user)) { res.writeHead(503); return res.end('{}') }
    const screen = user.split('[지금 화면]').pop().split('Question:')[0]
    const kind = /\n- L\d+: /.test(user) ? 'pick' : /\n- working: /.test(user) ? 'stall' : /\n- yes: /.test(user) ? 'consent' : 'read'
    asked.push({ kind, screen })
    const line = (w) => /\n- (L\d+): "[^"\n]*WORD/.source.replace('WORD', w)
    const keyOf = (w) => new RegExp(line(w)).exec(user)?.[1] || 'person'
    const a = {
      read: /Select login method/.test(screen) ? { key: 'consent', confidence: 0.95, say: LOGIN_SAYS } : /Install the extension/.test(screen) ? { key: '3', confidence: 0.92, say: '편집기 확장을 설치할지 권하는 안내예요' } : { key: 'none', confidence: 0.95, say: '켜지는 중이에요' },
      consent: { key: 'no', confidence: 0.95 },
      pick: { key: keyOf('Not now'), confidence: 0.94, say: '지금 설정을 바꾸지 않는 항목이에요' },
      stall: /Keep the old report/.test(screen) ? { key: 'person', confidence: 0.93, say: '예전 보고서를 둘지 바꿀지 골라야 해요' } : { key: 'working', confidence: 0.9, say: '일하는 중이에요' },
    }[kind]
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(a) }, finish_reason: 'stop' }] }))
  })
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)))
}
async function page(browser, who, opts, { theme = '', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, l, th]) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgl.localRun.view', 'chat'); localStorage.setItem('pgl-lang', l); if (th) localStorage.setItem('pgpt-pro-theme', th) } }, [JSON.stringify(who.session), lang, theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => { p.errors.push(String(e?.message || e)); if (process.env.LNS_DEBUG) console.log('pageerror', e) })
  if (process.env.LNS_DEBUG) p.on('requestfailed', (r) => console.log('failed', r.url(), r.failure()?.errorText))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const card = (p, jobId) => p.locator(`[data-test=local-runs] [data-test=local-run][data-job="${jobId}"]`).first()
const pill = (c) => c.locator('[data-test=local-run-state]')
const cliLog = () => (fs.existsSync(S.fakeEnv.FAKE_CLI_LOG) ? fs.readFileSync(S.fakeEnv.FAKE_CLI_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [])
const conf = () => path.join(S.cliEnv.CLAUDE_CONFIG_DIR, '.claude.json')
const notices = () => S.q(`select user_id, title, description, url, coalesce(is_checked,false) as seen from notifications where tenant_id=$1 and type='local_wait' order by time_stamp`, [S.tenant])
async function start(act) {
  const todo = await inst.step(act, HY, { agent: 'claude-code', offline: 'wait' })
  const job = await waitFor(async () => { const j = await S.jobOf(todo); return ['offered', 'running'].includes(j?.state) ? j : null }, 20000, 'sent')
  return { todo, id: job.id }
}
const instUrl = () => `/routines/${encodeURIComponent(inst.inst)}`

test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  model = await startModel()
  S = await startStack({ tenant: 'localagent-nostall', apiFrom: 8860, webFrom: 5260, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '1',
    PRO_LOCAL_WAIT_QUIET_MS: '800', PRO_LOCAL_STALL_QUIET_MS: '2500', PRO_LOCAL_NEED_NOTIFY_MS: '2000',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE } })
  HY = await S.person('pro-rt-local-nostall-h@uengine.org', '정하윤')
  GR = await S.person('pro-rt-local-nostall-g@uengine.org', '윤가람')
  for (const p of [HY, GR]) await S.join(p)
  inst = await S.instance('가나정밀 문의 처리', Object.values(ACTS), [HY, GR], { owner: HY.id })
  process.env.FAKE_TUI_FIRST_RUN = '1'
  process.env.FAKE_TUI_DEFAULT_ASK = '1'
  fs.writeFileSync(conf(), JSON.stringify({ hasCompletedOnboarding: false, theme: 'light-daltonized' }))
  pc = await S.pc(HY, { name: '정하윤의 맥', settleMs: 1200 })
})
test.afterAll(async () => {
  for (const k of ['FAKE_TUI_FIRST_RUN', 'FAKE_TUI_DEFAULT_ASK', 'FAKE_TUI_SCREENS']) delete process.env[k]
  try { pc?.stop() } catch { /* gone */ }
  if (S) { await S.q(`delete from notifications where tenant_id=$1`, [S.tenant]).catch(() => {}); await S.stop() }
  model?.close()
})

test('F-LNS-01 처음 켠 컴퓨터의 Claude Code: 첫 실행 화면에 서지 않고 단계가 끝까지 — 자동으로 허락하며 시작, 그 사람의 설정은 그대로, 알림 없음', async ({ browser }) => {
  test.setTimeout(240_000)
  desk = await page(browser, HY, PC)
  await desk.goto(instUrl())
  await expect(desk.getByText('가나정밀 문의 처리').first(), '첫 화면은 vite 가 처음 묶느라 늦다').toBeVisible({ timeout: 120000 })
  const j = await start(ACTS.reply)
  const c = card(desk, j.id)
  await expect(c).toBeVisible({ timeout: 20000 })
  const done = await S.settled(j.todo, 60000)
  expect(done.state, done.error || '').toBe('done')
  await expect(pill(c)).toHaveText('끝남', { timeout: 15000 })
  expect(cliLog().filter((x) => x.onboarding).map((x) => x.onboarding)).toEqual(['skipped'])
  expect(cliLog().some((x) => x.defaultAsk || x.trustAsked)).toBe(false)
  expect(cliLog().find((x) => Array.isArray(x.args) && x.kind === 'claude').args.join(' ')).toContain('--permission-mode auto')
  const after = JSON.parse(fs.readFileSync(conf(), 'utf8'))
  expect([after.hasCompletedOnboarding, after.theme]).toEqual([false, 'light-daltonized'])
  expect(await notices()).toHaveLength(0)
  await c.scrollIntoViewIfNeeded()
  await shot(desk, '01-first-run-goes-through')
})

test('F-LNS-02 시작하기 전 안내: 바꾸지 않는 항목으로 표시를 옮긴 뒤 고르고, 「대화」에 무엇을 왜 골랐는지 남는다', async () => {
  process.env.FAKE_TUI_SCREENS = JSON.stringify(TIP)
  const j = await start(ACTS.sum)
  await waitFor(() => cliLog().some((x) => x.picked), 30000, 'chosen')
  delete process.env.FAKE_TUI_SCREENS
  expect(cliLog().find((x) => x.picked).picked).toBe('Not now')
  const c = card(desk, j.id)
  const note = c.locator('[data-test=local-run-conv-note].auto')
  await expect(note).toContainText('시작 화면에서 「3. Not now」 항목을 자동으로 골랐어요 — 지금 설정을 바꾸지 않는 항목이에요', { timeout: 20000 })
  const done = await S.settled(j.todo, 60000)
  expect(done.state, done.error || '').toBe('done')
  await expect(note, '끝난 실행의 대화에도 남음').toBeVisible()
  await note.scrollIntoViewIfNeeded()
  await shot(desk, '02-chosen-automatically')
  expect(await notices()).toHaveLength(0)
})

test('F-LNS-03 로그인 화면: 아무것도 누르지 않는다 — 「답 기다림」과 까닭, 보는 사람에게는 키가 없음, 주인에게 알림 한 번 → 「답하러 가기」 → 고르면 이어지고 알림이 사라진다', async ({ browser }) => {
  phoneG = await page(browser, GR, PHONE)
  await phoneG.goto(instUrl())
  process.env.FAKE_TUI_SCREENS = JSON.stringify(LOGIN)
  const j = await start(ACTS.sort)
  const c = card(desk, j.id)
  await expect(pill(c)).toHaveText('답 기다림', { timeout: 30000 })
  delete process.env.FAKE_TUI_SCREENS
  await expect(c.locator('[data-test=local-run-text]')).toHaveText(`Claude Code가 답을 기다려요 — ${LOGIN_SAYS}`)
  const w = c.locator('[data-test=local-run-wait]')
  await expect(w.locator('[data-test=local-run-wait-consent]')).toHaveText('직접 정해야 하는 화면이에요. 내용을 읽고 골라 주세요')
  await expect(w.locator('.rec')).toHaveCount(0)
  await c.scrollIntoViewIfNeeded()
  await shot(desk, '03-waiting-owner')
  const g = card(phoneG, j.id)
  await expect(pill(g)).toHaveText('답 기다림', { timeout: 15000 })
  await expect(g.locator('[data-test=local-run-wait-keys]')).toHaveCount(0)
  expect(await noOverflow(phoneG)).toBe(true)
  await g.scrollIntoViewIfNeeded()
  await shot(phoneG, '03-waiting-viewer-390')
  await waitFor(async () => (await notices()).length, 20000, 'the notice')
  await desk.waitForTimeout(3000)
  let n = await notices()
  expect(n).toHaveLength(1)
  expect([n[0].user_id, n[0].title, n[0].description, n[0].url]).toEqual([HY.id, 'Claude Code가 답을 기다려요', '「문의 분류하기」 · 터미널 화면을 보고 답해 주세요', `/routines/${inst.inst}?run=${j.id}`])
  expect(cliLog().filter((x) => x.screen === 0 && x.picked && /account/i.test(x.picked))).toHaveLength(0)
  // her phone: the notice on Home, and from it to the card
  const phoneH = await page(browser, HY, PHONE)
  await phoneH.goto('/chat')
  const notice = phoneH.locator('.local_wait').first()
  await expect(notice).toBeVisible({ timeout: 20000 })
  // (the step's own card on Home says so too — it said 「실행 중」)
  await expect(phoneH.locator('[data-test=notice-local-run]').first()).toContainText(`답 기다림 (정하윤의 맥) — ${LOGIN_SAYS}`)
  await expect(phoneH.locator('[data-test=notice-local-run]', { hasText: '실행 중' })).toHaveCount(0)
  await notice.scrollIntoViewIfNeeded()
  await shot(phoneH, '03-notice-390')
  // the PC's link drops while it waits: the card and Home say that first; back again, they say what it waits for — still one notice
  const line = phoneH.locator('[data-test=notice-local-run]').first()
  const back = pc.link.connect.bind(pc.link)
  pc.link.connect = () => {}
  pc.link.ws.close()
  await expect(c.locator('[data-test=local-run-text]')).toContainText('연결이 끊겼어요', { timeout: 15000 })
  await expect(pill(c)).not.toHaveText('답 기다림')
  await expect(line).not.toContainText('답 기다림')
  // (one link only: a try of its own still due would make a second one of the same PC, and the two would keep replacing each other)
  pc.link.connect = back
  clearTimeout(pc.link.timer)
  back()
  await expect(pill(c)).toHaveText('답 기다림', { timeout: 20000 })
  await expect(line).toContainText('답 기다림', { timeout: 15000 })
  expect(await notices()).toHaveLength(1)
  await notice.getByText('답하러 가기').click()
  await expect(phoneH).toHaveURL(new RegExp('/routines/'))
  // (opened, not answered: the notice stays)
  await phoneH.waitForTimeout(800)
  expect((await notices()).map((x) => x.seen)).toEqual([false])
  const pcard = card(phoneH, j.id)
  await expect(pcard.locator('[data-test=local-run-wait-keys]')).toBeVisible({ timeout: 20000 })
  expect(await noOverflow(phoneH)).toBe(true)
  await pcard.locator('[data-test=local-run-wait]').scrollIntoViewIfNeeded()
  await shot(phoneH, '03-answer-390')
  await pcard.locator('[data-test=local-run-wait-key][data-key=enter]').click()
  await expect(pcard.locator('[data-test=local-run-wait]')).toHaveCount(0, { timeout: 20000 })
  await expect(pill(c)).not.toHaveText('답 기다림', { timeout: 15000 })
  const done = await S.settled(j.todo, 60000)
  expect(done.state, done.error || '').toBe('done')
  n = await notices()
  expect(n.map((x) => x.seen)).toEqual([true])
  expect(phoneH.errors).toEqual([])
  await phoneH.context().close()
})

test('F-LNS-04 일하는 중 명령을 허락할지 물으면 「답 기다림」과 그 명령, 허락하면 다시 「실행 중」', async () => {
  // (the card asks for the terminal a moment before the server has it: it asks again — it does not give up)
  await desk.route('**/api/local-agents/jobs/*/term', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"이 실행에는 터미널이 없어요."}' }), { times: 1 })
  const j = await start(ACTS.test)
  const c = card(desk, j.id)
  await expect(pill(c)).toHaveText('답 기다림', { timeout: 30000 })
  await expect(c.locator('[data-test=local-run-text]')).toHaveText('Claude Code가 답을 기다려요 — 명령 실행을 허락할까요? npm run check')
  await c.scrollIntoViewIfNeeded()
  await shot(desk, '04-permission')
  await c.locator('[data-test=local-run-ask-choice][data-choice=yes]').click()
  await expect(pill(c)).not.toHaveText('답 기다림', { timeout: 15000 })
  const done = await S.settled(j.todo, 60000)
  expect(done.state, done.error || '').toBe('done')
})

test('F-LNS-05 일하는 중 훅으로 알리지 않은 물음: 화면이 조용해지면 읽어 알리고, 대신 답하지 않는다', async () => {
  const j = await start(ACTS.ship)
  const c = card(desk, j.id)
  await expect(pill(c)).toHaveText('답 기다림', { timeout: 40000 })
  const w = c.locator('[data-test=local-run-wait]')
  await expect(w).toContainText('Claude Code가 일하는 중에 터미널에서 답을 기다려요')
  await expect(w.locator('[data-test=local-run-wait-explain]')).toHaveText('예전 보고서를 둘지 바꿀지 골라야 해요')
  await desk.waitForTimeout(2500)
  expect(cliLog().some((x) => x.screen === 'hang' && x.picked)).toBe(false)
  await c.scrollIntoViewIfNeeded()
  await shot(desk, '05-mid-run')
  // F-LNS-06 the same card, dark and in English
  const b = desk.context().browser()
  const dark = await page(b, GR, PHONE, { theme: 'dark' })
  await dark.goto(instUrl())
  await expect(pill(card(dark, j.id))).toHaveText('답 기다림', { timeout: 20000 })
  await card(dark, j.id).scrollIntoViewIfNeeded()
  await shot(dark, '06-dark-390')
  await dark.context().close()
  const en = await page(b, GR, PC, { theme: 'light', lang: 'en' })
  await en.goto(instUrl())
  await expect(pill(card(en, j.id))).toHaveText('Waiting for an answer', { timeout: 20000 })
  await expect(card(en, j.id).locator('[data-test=local-run-wait]')).toContainText('Claude Code is waiting for an answer in its terminal while it works')
  await expect(card(en, j.id).locator('[data-test=local-run-wait]')).toContainText('정하윤 has to answer in the terminal')
  await card(en, j.id).scrollIntoViewIfNeeded()
  await shot(en, '06-light-en')
  await en.context().close()
  await w.locator('[data-test=local-run-wait-key][data-key=enter]').click()
  await waitFor(() => cliLog().some((x) => x.screen === 'hang' && x.picked === 'Keep'), 10000, 'answered')
  await expect(w).toHaveCount(0, { timeout: 15000 })
  const done = await S.settled(j.todo, 60000)
  expect(done.state, done.error || '').toBe('done')
  expect(desk.errors).toEqual([])
  expect(phoneG.errors).toEqual([])
})

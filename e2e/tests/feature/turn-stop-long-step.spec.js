// 에이전트 실행의 「멈추기」 · 같은 할 일이 오래 갈 때 (change browser-stuck-handoff 갈래 3 · 5 — 2026-12-14 19:52 녹화: 프로젝트 방의 실행이 첫 할 일
// 「링크 내용 확인」에서 47분을 돌았고(브라우저 소식은 몇 초마다 — 「마지막 소식 24초 전」), 「멈추기」를 누르자 「■ 멈추는 중」이 한참 남음).
// 스펙 openspec/specs/turn-plan 「실행 중인 답의 「멈추기」는 몇 초 안에 …」 · 「같은 할 일이 오래 이어지면 사람에게 알린다」.
//   F-BSH-03 390px: 같은 할 일이 기준(이 시험은 PRO_TURN_STEP_NOTICE_MS=4000) 넘게 진행 중 — 도구 소식 · 같은 할 일 목록이 계속 와도 알약에
//            호박색 점, 진행 상황 「지금」에 「「링크 내용 확인」 단계가 4초 넘게 이어지고 있어요」 · 지난 시간 · 「멈추기」, 다음 할 일로 넘어가면
//            사라지고 새 할 일은 처음부터 셈 → 알림의 「멈추기」로 멈춤
//   F-BSH-04 1280px: deepagents 의 /chat/stop 이 20초 걸리고 스트림은 계속 소식을 보낼 때 — 입력창의 ■ → 멈추기 요청은 곧바로 답하고,
//            알약 · ■ 는 「멈추는 중」(소식이 더 와도 덮이지 않음), 몇 초 안에 「멈췄어요」 — 잰 값을 출력(고치기 전: 멈추기 요청이 deepagents 의
//            답을 기다리고(20초) 다시 8초)
// 자기 스택(lib/localStack.js: 회사 bsh-stop 의 BFF + Vite, 8938 · 5338 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM)을 띄우고 지운다. 가짜 모델(8936)과
// 가짜 deepagents(8937 — 할 일을 쓰고 0.4초마다 도구 소식, 세 번에 한 번 같은 할 일 목록을 다시, 끝나지 않음)는 이 파일이 띄운다. 실제 모델 ·
// 에이전트는 부르지 않는다.
//   cd e2e && npx playwright test --project=feature tests/feature/turn-stop-long-step.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = process.env.BSH_SHOTS || path.join(REPO, 'openspec/specs/turn-plan/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'bsh-stop'
const LLM_PORT = Number(process.env.RT_FAKE_LLM_PORT || 8936)
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 8937)
const NOTICE_MS = 4000
const STOP_SLOW_MS = 20_000
// BSH_BEFORE=1: the same steps on the code before this change (origin/main) — measured and written down only (F-BSH-04)
const BEFORE = process.env.BSH_BEFORE === '1'

// ---- the fake model: the front plan, the router (DELEGATE), a title ----
const FRONT = { understood: '링크의 글을 읽고 그 내용으로 슬라이드와 팟캐스트를 만들어 달라는 요청으로 이해했어요.', steps: ['링크 내용 확인', 'NotebookLM 소스 등록', '슬라이드·팟캐스트 생성'], tier: 'standard', certainty: 'sure' }
const textOf = (b) => (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...textOf(b).matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { delay: 150, content: JSON.stringify(FRONT) }
  if (b.tools) return { delay: 100, content: 'DELEGATE' }
  if (/제목을|A title for/.test(sys)) return { content: '링크 슬라이드 팟캐스트' }
  return { content: b.response_format ? '{}' : 'OK' }
}
// ---- the fake deepagents: the to-dos, then news every 0.4 s (a browser wait — 「브라우저에서 하는 중」), never an answer; next() makes the
// second to-do the active one. /chat/stop answers after STOP_SLOW_MS (a run deep in a tool call) ----
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const runs = []
const stops = []
const todos = (active) => FRONT.steps.map((content, i) => ({ content, status: i < active ? 'completed' : i === active ? 'in_progress' : 'pending' }))
function runAgent(body, res) {
  const h = { body, active: 0, closed: false, at: Date.now() }
  const say = (o) => { if (!h.closed && !res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  // (its conversation, as deepagents names one for a first message — what Lite asks /chat/stop about)
  h.conv = body.conversation_id || `bsh-${Math.random().toString(36).slice(2, 10)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: h.conv })}\n\n`)
  h.next = () => { h.active++; say({ type: 'plan_todos', todos: todos(h.active) }) }
  res.on('close', () => { h.closed = true; h.closedAt = Date.now(); clearInterval(h.tick) })
  runs.push(h)
  setTimeout(() => {
    say({ type: 'plan_todos', todos: todos(0) })
    let k = 0
    h.tick = setInterval(() => {
      say({ type: 'tool_start', tool: 'browser_task_wait', input: { task_id: 'x' } })
      say({ type: 'tool_end', tool: 'browser_task_wait', output: '{"state":"running"}' })
      if (++k % 3 === 0) say({ type: 'plan_todos', todos: todos(h.active) })
    }, 400)
  }, 600)
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
let S, YN

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  await listen(http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      let b = {}
      try { b = JSON.parse(raw) } catch { /* not json */ }
      const r = answerLlm(b)
      if (r.delay) await sleep(r.delay)
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
    })
  }), LLM_PORT)
  await listen(http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      if (req.url.startsWith('/chat/stop')) {
        stops.push(Date.now())
        await sleep(STOP_SLOW_MS)
        res.writeHead(200, { 'content-type': 'application/json' })
        return res.end('{"stopped":true}')
      }
      if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('[]') }
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      runAgent(body, res)
    })
  }), AGENT_PORT)
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 8938), webFrom: Number(process.env.RT_WEB_FROM || 5338), env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
    PRO_TURN_STEP_NOTICE_MS: String(NOTICE_MS),
  } })
  YN = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(YN)
  await S.api(YN.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  for (const h of runs) clearInterval(h.tick)
  for (const s of servers) { s.closeAllConnections?.(); await new Promise((ok) => s.close(ok)) }
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (YN) {
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [YN.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [YN.id]).catch(() => {})
    }
    await S.stop()
  }
})

async function open(browser, opts) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', 'light')
    localStorage.setItem('pgl-lang', 'ko')
  }, [JSON.stringify(YN.session)])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat')
  if (opts.viewport.width <= 760) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await composer(p).locator('textarea').waitFor()
  return p
}
async function clearMain() {
  const [main] = await S.api(YN.token, '/threads')
  await S.api(YN.token, `/threads/${main.id}/stop`, { method: 'POST', body: {} }).catch(() => {})
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, YN.id]).catch(() => {})
  return main.id
}
async function run(p, text = '이 링크 내용 확인해서 NotebookLM 으로 슬라이드랑 팟캐스트 만들어 줘 https://example.com/post') {
  const n = runs.length
  const ta = composer(p).locator('textarea')
  await ta.fill(text)
  await ta.press('Enter')
  await expect(pill(p)).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => runs.length, { timeout: 15_000 }).toBe(n + 1)
  return runs[n]
}
const composer = (p) => p.locator('.col > .foot [data-test="chat-composer"]').first()
const pill = (p) => p.locator('[data-testid="chat-working"]')
const stopBtn = (p) => composer(p).locator('.box button.stop')
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 1500)),
]))
const shot = async (p, testInfo, name) => {
  await calm(p)
  const file = path.join(SHOTS, `${name}.png`)
  await p.screenshot({ path: file })
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

test('F-BSH-03 390px · 같은 할 일이 기준 넘게 이어지면 — 소식이 계속 와도 알약에 호박색 점, 진행 상황에 알림과 「멈추기」, 다음 할 일이면 사라짐', async ({ browser }, testInfo) => {
  test.setTimeout(120_000)
  const th = await clearMain()
  const p = await open(browser, PHONE)
  const h = await run(p)
  await composer(p).locator('textarea').blur()
  // before the bar: no notice (the to-do is under way, news coming)
  await expect(p.getByTestId('turn-pill-long')).toHaveCount(0)
  await expect(pill(p)).not.toHaveAttribute('data-long', '1')
  // past it: the pill's amber dot — the words stay as they are
  await expect(p.getByTestId('turn-pill-long')).toBeVisible({ timeout: NOTICE_MS + 8000 })
  await expect(pill(p)).toHaveAttribute('data-long', '1')
  await expect(pill(p)).toHaveAttribute('title', '「링크 내용 확인」 단계가 4초 넘게 이어지고 있어요')
  const noticeAfter = Date.now() - h.at
  await pill(p).tap()
  const panel = p.getByTestId('turn-panel')
  await expect(panel).toBeVisible()
  const long = panel.getByTestId('turn-long-step')
  await expect(long.getByTestId('turn-long-step-text')).toHaveText('「링크 내용 확인」 단계가 4초 넘게 이어지고 있어요')
  await expect(long).toContainText('에이전트는 계속 일하고 있어요. 그만하려면 멈춰 주세요.')
  await expect(long.getByTestId('turn-long-step-stop')).toHaveText('멈추기')
  // (the time goes on — the news every 0.4 s does not set it back)
  const t1 = await long.getByTestId('turn-long-step-time').textContent()
  await p.waitForTimeout(2200)
  const t2 = await long.getByTestId('turn-long-step-time').textContent()
  expect(t2, `${t1} → ${t2}`).not.toBe(t1)
  // inside the phone's screen, nothing sideways
  const box = await long.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390.5)
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await shot(p, testInfo, 'bsh-f03-long-step-390')
  // the next to-do: the notice goes, and the new one is counted from now
  h.next()
  await expect(long).toHaveCount(0, { timeout: 5000 })
  await expect(p.getByTestId('turn-pill-long')).toHaveCount(0)
  await expect(panel.getByTestId('turn-long-step')).toHaveCount(0)
  // … until it too has been under way past the bar
  await expect(panel.getByTestId('turn-long-step-text')).toHaveText('「NotebookLM 소스 등록」 단계가 4초 넘게 이어지고 있어요', { timeout: NOTICE_MS + 8000 })
  // the notice's 멈추기 stops the run like any other
  const [res] = await Promise.all([p.waitForResponse((r) => r.url().includes(`/api/threads/${th}/stop`)), panel.getByTestId('turn-long-step-stop').tap()])
  expect(res.status()).toBe(200)
  await expect(p.locator('.row.r-agent .bubble.agent').last()).toContainText('멈췄어요', { timeout: 10_000 })
  await expect(pill(p)).toHaveCount(0)
  console.log(`[F-BSH-03] notice ${noticeAfter} ms after the run began (bar ${NOTICE_MS} ms, to-dos at 600 ms, news every 400 ms)`)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-BSH-04 1280px · deepagents 가 멈추기에 늦게 답해도 — 요청은 곧바로, 「멈추는 중」은 끝날 때까지, 몇 초 안에 「멈췄어요」', async ({ browser }, testInfo) => {
  test.setTimeout(120_000)
  const th = await clearMain()
  const p = await open(browser, DESK)
  const h = await run(p)
  await expect(stopBtn(p)).toBeVisible()
  // (news keeps coming: wait for a few)
  await p.waitForTimeout(1500)
  // what the pill and ■ say from here on — 「멈추는 중」 must not give way to another stage while the stream still sends news
  await p.evaluate(() => {
    window.__seen = []
    const look = () => {
      const pill = document.querySelector('[data-testid="turn-pill"]')?.textContent?.trim() || null
      const stop = document.querySelector('.col > .foot [data-test="chat-composer"] .box button.stop')?.getAttribute('aria-label') || null
      const last = window.__seen.at(-1)
      if (!last || last.pill !== pill || last.stop !== stop) window.__seen.push({ pill, stop, at: Date.now() })
    }
    window.__look = setInterval(look, 50)
  })
  const nStops = stops.length
  const t0 = Date.now()
  const [res] = await Promise.all([p.waitForResponse((r) => r.url().includes(`/api/threads/${th}/stop`), { timeout: 60_000 }), stopBtn(p).click()])
  const answered = Date.now() - t0
  // (the screen while it stops — taken at once: the turn may be over in a second or two)
  const stoppingShot = path.join(SHOTS, `bsh-f04-stopping-1280${BEFORE ? '-before' : ''}.png`)
  await p.screenshot({ path: stoppingShot })
  await testInfo.attach('bsh-f04-stopping-1280', { path: stoppingShot, contentType: 'image/png' })
  await expect(p.locator('.row.r-agent .bubble.agent').last()).toContainText('멈췄어요', { timeout: BEFORE ? 60_000 : 10_000 })
  const ended = Date.now() - t0
  await expect(pill(p)).toHaveCount(0)
  await expect(stopBtn(p)).toHaveCount(0)
  await expect.poll(() => stops.length).toBe(nStops + 1)
  const cut = h.closedAt ? h.closedAt - t0 : null
  const seen = await p.evaluate(() => { clearInterval(window.__look); return window.__seen })
  const stamp = JSON.stringify(seen.map((s) => [s.at - t0, s.pill, s.stop]))
  const line = `[F-BSH-04${BEFORE ? ' before' : ''}] stop request answered ${answered} ms · stream to deepagents cut ${cut} ms · 「멈췄어요」 ${ended} ms after 멈추기 (deepagents /chat/stop answers after ${STOP_SLOW_MS} ms) · pill · ■ over time ${stamp}`
  console.log(line)
  await testInfo.attach('bsh-f04-measure', { body: line, contentType: 'text/plain' })
  if (BEFORE) return p.context().close()
  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body.stopped).toBe(1)
  expect(body.turnIds).toHaveLength(1)
  // the page is told at once — deepagents (still asked, in the background) has not answered yet
  expect(answered, `the stop request answered in ${answered} ms`).toBeLessThan(STOP_SLOW_MS / 4)
  // from the press to the end: ■ says 「멈추는 중」 at once, the pill as soon as the server's stage comes (well under half a second), then
  // nothing — never back to another stage, nor ■ to 답 멈추기, while anything of the turn is still on the screen
  const after = seen.filter((s) => s.at >= t0 && (s.pill || s.stop))
  expect(after.length, stamp).toBeGreaterThan(0)
  for (const s of after) expect(s.stop, stamp).toBe('멈추는 중')
  for (const s of after.filter((x) => x.at >= t0 + 400)) expect([null, '멈추는 중'], stamp).toContain(s.pill)
  expect(after.some((s) => s.pill === '멈추는 중'), stamp).toBe(true)
  expect(ended, `「멈췄어요」 ${ended} ms after 멈추기`).toBeLessThan(6000)
  expect(cut, 'Lite closed its stream to deepagents').not.toBeNull()
  expect(cut).toBeLessThan(4000)
  await shot(p, testInfo, 'bsh-f04-stopped-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

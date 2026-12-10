// 채팅 아래를 한 줄로 — 일하는 동안의 진행 알약 · 「멈추기」 · 「기본」 칩 · 입력창이 휴대폰에서 세 줄을 차지하던 것을 입력창과 그 위 한 줄로
// (스펙 openspec/specs/turn-plan 「채팅 아래는 입력창과 그 위 한 줄」, 화면 ChatColumn.vue · Composer.vue).
// 사용자(2026-11-27 휴대폰 녹화): 「이 공간 지금 여기 너무 많이 잡아먹고 있어요 좀 줄일 방법이 없나 … 단순화 시키든 공간을 내가 타이핑하는
// 동안에도 이게 그대로 있잖아」. 2026-12-09(변경 composer-plus-menu): 「기본」 칩 · 📎 · 채팅의 ＋ 는 입력창 왼쪽 「+」 하나의 메뉴로 —
// 휴대폰의 칩 줄은 없고, 위 줄은 일하는 동안(알약) · 받아쓰기 동안에만 있다.
//   F-CC-01 390px · 일하는 동안: 진행 알약이 입력창 위 한 줄, 「멈추기」는 입력창 안 ■ — 아래 부분의 높이(전 166px)를 잰다
//   F-CC-02 390px · 글을 치는 동안(포커스 + 화면 자판): 위 줄이 접혀 입력창만, ■ · 「+」 는 그대로 — 자판을 내리면(포커스는 그대로) 다시 한 줄
//   F-CC-03 390px · 손이 닿는 것: 알약 → 진행 상황 시트, 「+」 → 에이전트 변경(목록) · 파일 첨부 · 폴더 붙이기(■ 동안 패널 등록 없음), 🎤,
//           Tab 으로 ■(답 멈추기) → 멈춤 · ■ 자리에 다른 단추가 오지 않고, 「+」 메뉴에 패널 등록이 돌아옴
//   F-CC-04 1280px: 알약만 입력창 위, ■ · 「+」 는 입력창 안, 패널은 그 줄 위에(알림이 오면 알림 위에) — 마우스 화면은 포커스가 있어도 접지 않음
//   F-CC-05 390px 프로젝트 방 · 휴대폰 홈 입력창도 같은 모양, 마지막 메시지(계획 카드)가 입력창 아래에 가리지 않음
//   F-CC-06 자판으로 접기: 터치 태블릿 820px 은 포커스만으로 접지 않음(하드웨어 키보드 · 자판 없음), 가로 휴대폰 844×390 은 자판이 오르면 접음
//   F-CC-07 360px · 브라우저 작업 독이 있는 채로 일하는 동안 글을 친다 — 독 · 입력창 · 단추가 겹치지 않고 화면 안
//   F-CC-08 위로 올려 읽던 사람의 자리는 줄이 접히고 펴져도 그대로
//   F-CC-09 받아쓰기가 없는 브라우저: 글을 쳐도 ■ 는 제자리(보내기는 ■ 오른쪽)
//   F-CC-10 화면 분할: 아무것도 입력하지 않을 때 화면이 낮아지면 새 기준 — 입력창을 눌러도 접지 않고, 그 뒤에 자판으로 더 낮아져야 접음
// 자기 스택(lib/localStack.js: 회사 compact-ui 의 BFF + Vite, 8998 · 5398 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM)을 띄우고 지운다.
// 가짜 모델(8996)과 가짜 deepagents(8997 — 할 일을 쓰고 오래 조용함: 「멈추기」 전까지 턴이 이어짐)는 이 파일이 띄운다. 실제 모델 · 에이전트는 부르지 않는다.
//   cd e2e && npx playwright test --project=feature tests/feature/compact-composer.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { PNG } from '../../lib/seed.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/turn-plan/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'compact-ui'
const LLM_PORT = Number(process.env.RT_FAKE_LLM_PORT || 8996)
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 8997)
// the bottom area on a 390 px phone before this change, measured the same way (scratchpad shots, main 0d32fe9): the pill row 38 + 12,
// the chip row 30 + 6, the box 48 and 32 under it
const BEFORE_PX = 166

// ---- the fake model: the front plan, the router (DELEGATE), a title ----
const FRONT = { understood: '앞서 정리한 교육 과정 내용으로 새 프로젝트를 만들고 싶으신 것으로 이해했어요.', steps: ['정리한 내용 읽기', '프로젝트 범위 정하기', '프로젝트 기본 틀 만들기'], tier: 'light', certainty: 'sure' }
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
  if (/제목을|A title for/.test(sys)) return { content: '교육 과정' }
  return { content: b.response_format ? '{}' : 'OK' }
}
// ---- the fake deepagents: its to-dos, then quiet until the turn is stopped (a message with "quick": the answer at once) ----
const ANSWER = '교육 과정 초안을 정리했어요.\n1. 1일차: 생성형 AI 이해\n2. 2일차: 바이브 코딩 실습\n3. 3일차: 팀 과제와 발표'
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
async function runAgent(body, res) {
  const quick = /quick/.test(String(body.message || ''))
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  if (body.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`)
  await sleep(quick ? 200 : 800)
  say({ type: 'plan_todos', todos: FRONT.steps.map((content, i) => ({ content, status: i === 0 ? 'in_progress' : 'pending' })) })
  await sleep(quick ? 200 : 180_000)
  say({ type: 'token', content: ANSWER })
  say({ type: 'done', content: ANSWER })
  res.end()
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
let S, HY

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
    req.on('end', () => {
      if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      runAgent(body, res).catch(() => res.end())
    })
  }), AGENT_PORT)
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 8998), webFrom: Number(process.env.RT_WEB_FROM || 5398), env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
  } })
  HY = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(HY)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // (a first turn on the new server loads what it reaches lazily)
  const [main] = await S.api(HY.token, '/threads')
  const warm = await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${main.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HY.token}` },
    body: JSON.stringify({ text: '준비 quick' }) })
  await warm.text()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (HY) {
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [HY.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [HY.id]).catch(() => {})
    }
    await S.stop()
  }
})

async function open(browser, opts, { theme = 'light', to = '/chat', tab = '채팅', init = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  if (init) await ctx.addInitScript(init)
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
  }, [JSON.stringify(HY.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(to)
  // (a phone opens on 홈: the chat is its own tab)
  if (tab && opts.viewport.width <= 760) await p.locator('.seg button').filter({ hasText: tab }).click()
  await composer(p).locator('textarea').waitFor()
  return p
}
async function clearMain() {
  const [main] = await S.api(HY.token, '/threads')
  await S.api(HY.token, `/threads/${main.id}/stop`, { method: 'POST', body: {} }).catch(() => {})
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, HY.id]).catch(() => {})
  return main.id
}
// a chat that looks like the recording: an earlier answer (put in before the page opens) …
const seed = (thread) => S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2), ($1,'agent','text',$3)`,
  [thread, { text: '가나정밀 신입 교육 3일 과정 초안을 정리해 줘' }, { text: `${ANSWER}\n\n원문 메일을 붙여 주시면 요청 항목과 하나씩 대조해 드릴게요.` }])
// … then the message whose turn runs now, sent by the keyboard's Enter
async function run(p, text = '이 내용을 기반으로 프로젝트를 하나 만들자') {
  const ta = composer(p).locator('textarea')
  await ta.fill(text)
  await ta.press('Enter')
  await expect(p.locator('[data-testid="turn-card"]').last()).toBeVisible({ timeout: 15_000 })
  await expect(p.locator('.foot button.stop')).toBeVisible({ timeout: 10_000 })
}
const composer = (p) => p.locator('.col > .foot [data-test="chat-composer"]').first()
const row = (p) => composer(p).locator('.agentrow')
const pill = (p) => p.locator('[data-testid="chat-working"]')
const stopBtn = (p) => composer(p).locator('.box button.stop')
// the box's 「+」 (에이전트 변경 · 파일 첨부 · 폴더 · 패널 등록 — ComposerPlus.vue) and its menu
const plusBtn = (p) => composer(p).getByTestId('composer-plus')
const plusMenu = (p) => composer(p).getByTestId('composer-plus-menu')
const noChip = (p) => expect(p.locator('[data-test="chat-agent-chip"]')).toHaveCount(0)
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
// how much of the screen's height the chat's bottom part takes: from the top of the highest thing over the composer to the bottom
// (→ {area, top: what is highest — for the log})
const bottomArea = (p) => p.evaluate(() => {
  // (the column's own foot — a plan card in the list has a .foot of its own)
  const foot = document.querySelector('.col > .foot')
  let best = null
  for (const el of foot.querySelectorAll('*')) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect()
    if (!r.height || !r.width || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0 || el.closest('.menu, .turn-panel, .pglhint')) continue
    if (!best || r.top < best.top) best = { top: r.top, who: `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}` }
  }
  return { area: Math.round(window.innerHeight - best.top), top: best.who }
})
const bb = async (loc) => { const b = await loc.boundingBox(); expect(b, 'on screen').toBeTruthy(); return b }
const overlaps = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5
const inScreen = (b, p) => { const v = p.viewportSize(); expect(b.x).toBeGreaterThanOrEqual(-0.5); expect(b.x + b.width).toBeLessThanOrEqual(v.width + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(v.height + 0.5) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
// A phone's on-screen keyboard (Playwright has none): what is visible gets shorter by the keyboard's height (as in the Android app's
// WebView and iOS; Android Chrome shrinks only the visual viewport — src/viewport.js reads that one) — and taller again when it goes
async function keyboard(p, up) {
  const v = p.viewportSize()
  if (up && !p.kbFrom) { p.kbFrom = v; await p.setViewportSize({ width: v.width, height: v.height - Math.min(324, Math.round(v.height / 2)) }) }
  if (!up && p.kbFrom) { await p.setViewportSize(p.kbFrom); p.kbFrom = null }
}
// what is under a point (the place ■ had — nothing pressable may come there when it goes)
const under = (p, b) => p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.closest('button')?.getAttribute('aria-label') || e?.tagName }, [b.x + b.width / 2, b.y + b.height / 2])
const NO_SPEECH = () => { for (const k of ['SpeechRecognition', 'webkitSpeechRecognition', 'AudioContext', 'webkitAudioContext']) try { delete window[k] } catch { /* */ } }

test('F-CC-01 390px · 처리 중 진행 알약은 입력창 위 한 줄, 「멈추기」는 입력창 안의 ■ — 아래 영역 축소', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    await seed(await clearMain())
    const p = await open(browser, PHONE, { theme })
    await run(p)
    // the keyboard down (the message went by the keyboard's Enter: the box still has the focus)
    await composer(p).locator('textarea').blur()
    await expect(composer(p)).toHaveAttribute('data-folded', 'no')
    await expect(pill(p)).toBeVisible()
    await expect(pill(p)).toHaveJSProperty('tagName', 'BUTTON')
    // (who answers is the box's 「+」 now — no chip on the row)
    await noChip(p)
    await expect(plusBtn(p)).toBeVisible()
    // (the pill pops in: measured once it has settled)
    await calm(p)
    // one row: the pill over the box
    const box = await bb(composer(p).locator('.box')), pb = await bb(pill(p)), sb = await bb(stopBtn(p)), plb = await bb(plusBtn(p))
    expect(pb.y + pb.height).toBeLessThanOrEqual(box.y)
    expect(plb.y).toBeGreaterThanOrEqual(box.y - 0.5)
    expect(plb.x + plb.width).toBeLessThanOrEqual(sb.x)
    // 멈추기 is the box's own ■, beside the mic, with the stop's name
    expect(sb.y).toBeGreaterThanOrEqual(box.y - 0.5)
    expect(sb.y + sb.height).toBeLessThanOrEqual(box.y + box.height + 0.5)
    await expect(stopBtn(p)).toHaveAttribute('aria-label', '답 멈추기')
    const mic = await bb(composer(p).getByTestId('composer-mic'))
    expect(sb.x + sb.width).toBeLessThanOrEqual(mic.x + 0.5)
    // no 멈추기 of its own over the composer any more, no 새 패널 ＋ of its own in the box (패널 등록 is the 「+」's)
    await expect(p.locator('.foot > button.stop')).toHaveCount(0)
    await expect(composer(p).getByRole('button', { name: '새 패널 만들기' })).toHaveCount(0)
    for (const b of [pb, sb, plb, box]) inScreen(b, p)
    await noSideScroll(p)
    const { area, top } = await bottomArea(p)
    console.log(`[F-CC-01] ${theme}: the bottom part while a turn runs ${area}px (before ${BEFORE_PX}px) — its top: ${top}`)
    expect(area).toBeLessThanOrEqual(120)
    await shot(p, `cc-work-phone-${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CC-02 390px · 글을 쓰는 동안 위 줄을 접고 입력창만 표시 — ■ 위치 유지, 자판을 내리면 포커스가 남아 있어도 위 줄 다시 표시', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    await seed(await clearMain())
    const p = await open(browser, PHONE, { theme })
    await run(p)
    const ta = composer(p).locator('textarea')
    await ta.blur()
    await expect(pill(p)).toBeVisible()
    await calm(p)
    // (the 「+」 is in the box: it stays through a fold, the same element)
    await plusBtn(p).evaluate((el) => { el.dataset.kept = 'yes' })
    // the box focused, the keyboard not up yet (a hardware keyboard): nothing folds
    await ta.tap()
    await ta.pressSequentially('3일 과정으로', { delay: 15 })
    await expect(composer(p)).toHaveAttribute('data-folded', 'no')
    await expect(pill(p)).toBeVisible()
    // typing: the keyboard up
    await keyboard(p, true)
    await expect(composer(p)).toHaveAttribute('data-folded', 'yes')
    await expect(row(p)).toBeHidden()
    await expect(pill(p)).toBeHidden()
    await expect(plusBtn(p)).toBeVisible()
    await expect(stopBtn(p)).toBeVisible()
    await expect(stopBtn(p)).toHaveClass(/\bbusy\b/)
    // the send button comes in left of ■; ■ and the mic keep their places
    const send = composer(p).getByRole('button', { name: '보내기' })
    await expect(send).toBeVisible()
    expect((await bb(send)).x + (await bb(send)).width).toBeLessThanOrEqual((await bb(stopBtn(p))).x + 0.5)
    const { area, top } = await bottomArea(p)
    console.log(`[F-CC-02] ${theme}: the bottom part while typing ${area}px (before ${BEFORE_PX}px) — its top: ${top}`)
    expect(area).toBeLessThanOrEqual(90)
    // what the keyboard leaves of a phone's screen (844 → 520): the conversation keeps most of it
    await calm(p)
    await shot(p, `cc-typing-phone-${theme}`)
    // the keyboard put away with Back (Android) — the box keeps its focus, no blur: the row comes back all the same, the words stay
    await keyboard(p, false)
    await expect(ta).toBeFocused()
    await expect(composer(p)).toHaveAttribute('data-folded', 'no')
    await expect(pill(p)).toBeVisible()
    await expect(plusBtn(p)).toHaveAttribute('data-kept', 'yes')
    await expect(ta).toHaveValue('3일 과정으로')
    await ta.fill('')
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CC-03 390px · 기능 접근: 알약 → 진행 상황, 「+」 → 에이전트 · 첨부 · 폴더, 🎤, 키보드로 ■ → 멈춤', async ({ browser }) => {
  const th = await clearMain()
  await seed(th)
  const p = await open(browser, PHONE)
  await run(p)
  await composer(p).locator('textarea').blur()
  // the pill: the progress sheet (지금 · 할 일 · 한 일 · 메모 · its own 멈추기), closed by ✕
  await pill(p).tap()
  const panel = p.getByTestId('turn-panel')
  await expect(panel).toBeVisible()
  await expect(panel.locator('h4')).toHaveText(['지금', '할 일', '한 일', '메모'])
  await expect(panel.getByTestId('turn-panel-stop')).toBeVisible()
  await panel.getByTestId('turn-panel-close').tap()
  await expect(panel).toHaveCount(0)
  // the 「+」: 에이전트 변경 · 파일 첨부 · 폴더 붙이기 — 패널 등록 waits while ■ has the box
  await plusBtn(p).tap()
  await expect(plusMenu(p).getByRole('menuitem')).toHaveText([/^에이전트 변경/, '파일 첨부', '지식 붙이기'])
  inScreen(await bb(plusMenu(p)), p)
  // 에이전트 변경: who answers (기본 · the PC ones), inside the screen
  await plusMenu(p).getByTestId('plus-agent').tap()
  const menu = composer(p).locator('[data-test="chat-agent-menu"]')
  await expect(menu).toBeVisible()
  await expect(menu.locator('[data-test="chat-agent-option"]').first()).toHaveAttribute('data-agent', 'default')
  inScreen(await bb(menu), p)
  await p.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  // a tap on the chat puts the 「+」's menu away
  await plusBtn(p).tap()
  await expect(plusMenu(p)).toBeVisible()
  await p.locator('.msgs').tap({ position: { x: 20, y: 200 } })
  await expect(plusMenu(p)).toHaveCount(0)
  // 🎤 is there, with its name
  await expect(composer(p).getByTestId('composer-mic')).toHaveAttribute('aria-label', '받아쓰기 시작')
  // ■ by the keyboard: Tab from the box reaches it by its name, Enter stops the turn
  await composer(p).locator('textarea').focus()
  let reached = false
  for (let i = 0; i < 6 && !reached; i++) {
    await p.keyboard.press('Tab')
    reached = await p.evaluate(() => document.activeElement?.getAttribute('aria-label') === '답 멈추기')
  }
  expect(reached, 'Tab reaches 답 멈추기').toBe(true)
  // (where ■ and the + are now: nothing comes into ■'s place when it goes, the + does not move)
  const stopAt = await bb(stopBtn(p)), plusAt = await bb(plusBtn(p))
  // (what ■ is called from here on: 「멈추는 중」 while it stops)
  await stopBtn(p).evaluate((el) => { window.__names = []; new MutationObserver(() => window.__names.push(el.getAttribute('aria-label'))).observe(el, { attributes: true, attributeFilter: ['aria-label'] }) })
  const [res] = await Promise.all([p.waitForResponse((r) => r.url().includes(`/api/threads/${th}/stop`)), p.keyboard.press('Enter')])
  expect(res.status()).toBe(200)
  // a touch screen: the box does not take the focus back (that opens the keyboard — a screen reader's activation is a click without a
  // pointer too); a mouse screen does (F-CC-04)
  await expect(composer(p).locator('textarea')).not.toBeFocused()
  await expect(p.locator('.row.r-agent .bubble.agent').last()).toContainText('멈췄어요', { timeout: 10_000 })
  await expect(stopBtn(p)).toHaveCount(0, { timeout: 10_000 })
  expect(await p.evaluate(() => window.__names)).toContain('멈추는 중')
  await expect(pill(p)).toHaveCount(0)
  // the turn over: no button comes where ■ was (the words' box grows into it), the + stays put — and 패널 등록 is back in its menu
  expect(await under(p, stopAt)).toBe('TEXTAREA')
  const plusNow = await bb(plusBtn(p))
  expect(Math.abs(plusNow.x - plusAt.x)).toBeLessThanOrEqual(0.5)
  await plusBtn(p).tap()
  await expect(plusMenu(p).getByTestId('plus-panel')).toBeVisible()
  await p.keyboard.press('Escape')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CC-04 1280px · 알약만 입력창 위, ■ · 「+」는 입력창 안, 패널은 그 줄 위 — 마우스를 사용하는 화면에서는 포커스가 있어도 위 줄 유지', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    await seed(await clearMain())
    const p = await open(browser, DESK, { theme })
    await run(p)
    await calm(p)
    const box = await bb(composer(p).locator('.box'))
    // (the message went by Enter: the box has the focus — a mouse screen keeps the row)
    await expect(composer(p).locator('textarea')).toBeFocused()
    await expect(composer(p)).toHaveAttribute('data-folded', 'no')
    const pb = await bb(pill(p))
    expect(pb.y + pb.height).toBeLessThanOrEqual(box.y)
    await noChip(p)
    await expect(composer(p).locator('.box [data-testid="composer-plus"]')).toBeVisible()
    await expect(composer(p).locator('.agentrow [data-test="chat-agent"]')).toHaveCount(0)
    const sb = await bb(stopBtn(p))
    expect(sb.y).toBeGreaterThanOrEqual(box.y - 0.5)
    expect(sb.x + sb.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
    await shot(p, `cc-work-desktop-${theme}`)
    // the panel opens over the row, clear of the box and the pill
    await pill(p).click()
    const panel = p.getByTestId('turn-panel')
    await expect(panel).toBeVisible()
    await calm(p)
    const qb = await bb(panel)
    expect(qb.y + qb.height).toBeLessThanOrEqual(pb.y + 0.5)
    expect(Math.round(qb.width)).toBe(420)
    if (theme === 'light') await shot(p, 'cc-panel-desktop-light')
    // a notice over the composer while the panel is open: the panel moves up, the notice stays readable (two lines too)
    for (const text of ['파일을 올렸어요.', '가나정밀 견적서를 받았어요. 담당자가 검토를 마치면 이 대화에 결과를 알려 드릴게요. 그동안 다른 일을 맡겨도 돼요.']) {
      await p.evaluate((t) => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app').notice = { text: t } }, text)
      const notice = p.getByTestId('chat-notice')
      await expect(notice).toHaveText(text)
      await calm(p)
      const nb = await bb(notice), q2 = await bb(panel)
      expect(overlaps(nb, q2)).toBe(false)
      expect(q2.y + q2.height).toBeLessThanOrEqual(nb.y + 0.5)
    }
    if (theme === 'light') await shot(p, 'cc-panel-notice-desktop-light')
    await p.evaluate(() => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app').notice = null })
    await panel.getByTestId('turn-panel-close').click()
    // a narrow box with a mouse (a docked messenger squeezes it — F-CA-09): still only the pill over the box, the 「+」 in it, focus folds nothing
    await p.addStyleTag({ content: '[data-test=chat-composer]{ width: 420px !important; }' })
    await composer(p).locator('textarea').focus()
    await expect(composer(p)).toHaveAttribute('data-folded', 'no')
    await expect(pill(p)).toBeVisible()
    await expect(composer(p).locator('.agentrow [data-test="chat-agent"]')).toHaveCount(0)
    await expect(plusBtn(p)).toBeVisible()
    await noSideScroll(p)
    // ■ by the keyboard on a mouse screen: the focus goes back to the box, not lost with the button
    let reached = false
    for (let i = 0; i < 6 && !reached; i++) {
      await p.keyboard.press('Tab')
      reached = await p.evaluate(() => document.activeElement?.getAttribute('aria-label') === '답 멈추기')
    }
    expect(reached, 'Tab reaches 답 멈추기').toBe(true)
    await p.keyboard.press('Enter')
    await expect(composer(p).locator('textarea')).toBeFocused()
    await expect(stopBtn(p)).toHaveCount(0, { timeout: 10_000 })
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CC-05 390px · 프로젝트 방과 휴대폰 홈 입력창도 같은 모양, 마지막 계획 카드가 입력창에 가려지지 않음', async ({ browser }) => {
  // a project's room: the same chat column
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project','신입 교육 과정') returning id`, [HY.id])
  await seed(id)
  const p = await open(browser, PHONE, { to: `/projects/${id}`, tab: null })
  await run(p, '이 과정을 3일 일정으로 나눠 줘')
  await composer(p).locator('textarea').blur()
  await expect(pill(p)).toBeVisible()
  await expect(stopBtn(p)).toBeVisible()
  await noChip(p)
  await expect(plusBtn(p)).toBeVisible()
  // the plan card's last line (자세히) stays above the row over the box when the chat is at its bottom
  const more = p.getByTestId('turn-details').last()
  await expect(more).toBeVisible()
  await calm(p)
  const mb = await bb(more), rb = await bb(row(p))
  expect(mb.y + mb.height).toBeLessThanOrEqual(rb.y + 0.5)
  console.log(`[F-CC-05] project: the bottom part ${(await bottomArea(p)).area}px`)
  await shot(p, 'cc-work-project-phone-light')
  // typing folds here too
  await composer(p).locator('textarea').tap()
  await keyboard(p, true)
  await expect(composer(p)).toHaveAttribute('data-folded', 'yes')
  await expect(pill(p)).toBeHidden()
  await expect(stopBtn(p)).toBeVisible()
  await keyboard(p, false)
  await expect(pill(p)).toBeVisible()
  await composer(p).locator('textarea').blur()
  await stopBtn(p).tap()
  await expect(stopBtn(p)).toHaveCount(0, { timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()

  // the phone's Home composer: nothing over the box (who answers is its 「+」) — the box alone, typing or not
  const h = await browser.newContext({ ...PHONE, baseURL: S.web })
  await h.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(HY.session))
  const hp = await h.newPage()
  hp.errors = []
  hp.on('pageerror', (e) => hp.errors.push(String(e?.message || e)))
  await hp.goto('/chat')
  const home = hp.locator('.mfoot [data-test="chat-composer"]')
  await expect(home).toBeVisible({ timeout: 20_000 })
  await expect(home.locator('.agentrow')).toHaveCount(0)
  await expect(home.getByTestId('composer-plus')).toBeVisible()
  await home.locator('textarea').tap()
  await keyboard(hp, true)
  await expect(home).toHaveAttribute('data-folded', 'yes')
  await expect(home.locator('.agentrow')).toHaveCount(0)
  await keyboard(hp, false)
  await expect(home).toHaveAttribute('data-folded', 'no')
  await expect(home.getByTestId('composer-plus')).toBeVisible()
  expect(hp.errors).toEqual([])
  await h.close()
})

test('F-CC-06 자판이 올라올 때만 접기 — 터치 태블릿 820px에서는 포커스만으로 접지 않음, 가로로 든 휴대폰 844×390에서는 자판이 올라오면 접음', async ({ browser }) => {
  // a touch tablet (820 × 1180): the box focused, no on-screen keyboard (a keyboard case, a hardware keyboard) — the row stays
  await seed(await clearMain())
  const tab = await open(browser, { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  await run(tab)
  await composer(tab).locator('textarea').tap()
  await tab.waitForTimeout(300)
  await expect(composer(tab)).toHaveAttribute('data-folded', 'no')
  await expect(pill(tab)).toBeVisible()
  // … with its on-screen keyboard up it folds like a phone, and comes back when the keyboard goes
  await keyboard(tab, true)
  await expect(composer(tab)).toHaveAttribute('data-folded', 'yes')
  await keyboard(tab, false)
  await expect(composer(tab)).toHaveAttribute('data-folded', 'no')
  await stopBtn(tab).tap()
  await expect(stopBtn(tab)).toHaveCount(0, { timeout: 10_000 })
  expect(tab.errors).toEqual([])
  await tab.context().close()
  // a phone held sideways (844 × 390 — wider than a phone's layout): the keyboard up folds the row too
  await seed(await clearMain())
  const side = await open(browser, { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  await run(side)
  await composer(side).locator('textarea').tap()
  await expect(composer(side)).toHaveAttribute('data-folded', 'no')
  await keyboard(side, true)
  await expect(composer(side)).toHaveAttribute('data-folded', 'yes')
  await expect(pill(side)).toBeHidden()
  await expect(stopBtn(side)).toBeVisible()
  await calm(side)
  await shot(side, 'cc-typing-landscape-light')
  await keyboard(side, false)
  await expect(composer(side)).toHaveAttribute('data-folded', 'no')
  await expect(pill(side)).toBeVisible()
  await stopBtn(side).tap()
  await expect(stopBtn(side)).toHaveCount(0, { timeout: 10_000 })
  expect(side.errors).toEqual([])
  await side.context().close()
})

test('F-CC-07 360px · 브라우저 작업 독이 떠 있고 턴이 처리되는 동안 글 입력 — 독 · 입력창 · 단추가 겹치지 않고 화면 안에 표시', async ({ browser }) => {
  const th = await clearMain()
  await seed(th)
  // a browser task at work (its live screen on the dock left of the composer — browser-dock F-BD-01)
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','task',$2)`, [th, { title: '교육 신청 페이지 확인', goal: 'g',
    steps: [{ text: '페이지 열기', done: true }, { text: '신청 양식 읽기', done: false }], state: 'running', shot: PNG(320, 200, [40, 120, 200]).toString('base64') }])
  const p = await open(browser, { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  await expect(p.locator('.foot .dock')).toBeVisible({ timeout: 20_000 })
  await run(p)
  const ta = composer(p).locator('textarea')
  await ta.tap()
  await ta.pressSequentially('신청 마감일도 알려 줘', { delay: 15 })
  await keyboard(p, true)
  await expect(composer(p)).toHaveAttribute('data-folded', 'yes')
  await calm(p)
  const dock = await bb(p.locator('.foot .dock')), box = await bb(composer(p).locator('.box'))
  const parts = { plus: await bb(plusBtn(p)), send: await bb(composer(p).getByRole('button', { name: '보내기' })),
    stop: await bb(stopBtn(p)), mic: await bb(composer(p).getByTestId('composer-mic')), ta: await bb(ta) }
  expect(overlaps(dock, box)).toBe(false)
  for (const [k, b] of Object.entries(parts)) {
    inScreen(b, p)
    expect(b.x, `${k} in the box`).toBeGreaterThanOrEqual(box.x - 1)
    expect(b.x + b.width, `${k} in the box`).toBeLessThanOrEqual(box.x + box.width + 1)
  }
  for (const [a, b] of [['plus', 'ta'], ['ta', 'send'], ['send', 'stop'], ['stop', 'mic']]) expect(overlaps(parts[a], parts[b]), `${a} · ${b}`).toBe(false)
  expect(parts.ta.width).toBeGreaterThanOrEqual(90)
  inScreen(dock, p)
  await noSideScroll(p)
  await shot(p, 'cc-typing-dock-360-light')
  await keyboard(p, false)
  await ta.fill('')
  await ta.blur()
  await stopBtn(p).tap()
  await expect(stopBtn(p)).toHaveCount(0, { timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CC-08 위로 올려 읽는 중 위 줄이 접히고 펼쳐져도 스크롤 위치 유지', async ({ browser }) => {
  const th = await clearMain()
  const rows = []
  for (let i = 1; i <= 14; i++) rows.push(['user', { text: `${i}일차 일정을 정리해 줘` }], ['agent', { text: `${i}일차는 오전에 이론, 오후에 실습을 해요.\n- 준비물: 노트북\n- 장소: 3층 교육실` }])
  for (const [role, content] of rows) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3)`, [th, role, content])
  const p = await open(browser, PHONE)
  await run(p)
  const ta = composer(p).locator('textarea')
  await ta.blur()
  await calm(p)
  // the person scrolls up to read an earlier day
  const list = p.locator('.col > .msgs')
  await list.evaluate((el) => { el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight - 900) })
  await p.waitForTimeout(400)
  const at = await list.evaluate((el) => el.scrollTop)
  expect(at).toBeGreaterThan(0)
  // the row folds (typing with the keyboard up) and comes back (keyboard down, then the box let go): the list stays where it was
  await ta.tap()
  await keyboard(p, true)
  await expect(composer(p)).toHaveAttribute('data-folded', 'yes')
  await p.waitForTimeout(300)
  expect(Math.abs((await list.evaluate((el) => el.scrollTop)) - at)).toBeLessThanOrEqual(2)
  await keyboard(p, false)
  await expect(composer(p)).toHaveAttribute('data-folded', 'no')
  await ta.blur()
  await p.waitForTimeout(300)
  expect(Math.abs((await list.evaluate((el) => el.scrollTop)) - at)).toBeLessThanOrEqual(2)
  await stopBtn(p).tap()
  await expect(stopBtn(p)).toHaveCount(0, { timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CC-09 받아쓰기가 없는 브라우저 — 글을 입력해도 ■ 위치 유지, 보내기는 ■ 오른쪽에 표시', async ({ browser }) => {
  await seed(await clearMain())
  const p = await open(browser, PHONE, { init: NO_SPEECH })
  await run(p)
  const ta = composer(p).locator('textarea')
  await ta.blur()
  await calm(p)
  const s0 = await bb(stopBtn(p))
  await expect(composer(p).getByTestId('composer-mic')).toBeVisible()
  await ta.fill('3일 과정으로')
  // the mic goes (no speech recognition), ■ stays, the send button comes in right of it
  await expect(composer(p).getByTestId('composer-mic')).toHaveCount(0)
  const send = composer(p).getByRole('button', { name: '보내기' })
  await expect(send).toBeVisible()
  await calm(p)
  const s1 = await bb(stopBtn(p))
  expect(Math.abs(s1.x - s0.x)).toBeLessThanOrEqual(1)
  expect((await bb(send)).x).toBeGreaterThanOrEqual(s1.x + s1.width - 0.5)
  await ta.fill('')
  await stopBtn(p).tap()
  await expect(stopBtn(p)).toHaveCount(0, { timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CC-10 화면 분할 — 입력 중이 아닐 때 줄어든 화면 높이는 자판이 올라온 것으로 판단하지 않음: 입력창에 포커스만 두면 접히지 않고, 그 뒤 자판으로 높이가 더 줄어들면 접힘', async ({ browser }) => {
  await seed(await clearMain())
  const p = await open(browser, PHONE)
  await run(p)
  const ta = composer(p).locator('textarea')
  await ta.blur()
  await expect(pill(p)).toBeVisible()
  // split screen (or leaving fullscreen): 844 → 520 with nothing focused — the new baseline, no keyboard
  await p.setViewportSize({ width: 390, height: 520 })
  await p.waitForTimeout(200)
  await ta.tap()
  await p.waitForTimeout(300)
  await expect(ta).toBeFocused()
  await expect(composer(p)).toHaveAttribute('data-folded', 'no')
  await expect(pill(p)).toBeVisible()
  // the keyboard comes up in the half screen (520 → 320, the box focused): now it folds
  await p.setViewportSize({ width: 390, height: 320 })
  await expect(composer(p)).toHaveAttribute('data-folded', 'yes')
  await expect(pill(p)).toBeHidden()
  await expect(stopBtn(p)).toBeVisible()
  // the keyboard goes (the box still focused): back
  await p.setViewportSize({ width: 390, height: 520 })
  await expect(composer(p)).toHaveAttribute('data-folded', 'no')
  // the whole screen again with nothing focused (split screen closed): no keyboard read into it either way
  await ta.blur()
  await p.setViewportSize({ width: 390, height: 844 })
  await ta.tap()
  await p.waitForTimeout(300)
  await expect(composer(p)).toHaveAttribute('data-folded', 'no')
  await ta.blur()
  await stopBtn(p).tap()
  await expect(stopBtn(p)).toHaveCount(0, { timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

// 2026-11-29 휴대폰 사진: 「다시해봐」를 치는 동안(자판이 낱말을 아직 조합하는 중) 보내기 단추가 없고 📎 · 마이크만 있었다 — v-model 은 조합이
// 끝나야 값을 받는다(src/imeModel.js). 자판의 조합은 페이지가 흉내 낸다: compositionstart → 조합 중인 input → (보낸 뒤) 확정
const composing = (ta, word) => ta.evaluate((el, w) => {
  el.dispatchEvent(new CompositionEvent('compositionstart', { data: '' }))
  el.value = w
  el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: w, isComposing: true }))
}, word)
test('F-CC-11 390px · 한글 낱말을 조합하는 동안에도 보내기 단추가 보이고, 조합 중에 보내면 자판이 확정해 넣는 그 낱말은 입력창에 다시 들어오지 않는다', async ({ browser }) => {
  await clearMain()
  const p = await open(browser, PHONE, { theme: 'light' })
  const ta = composer(p).locator('textarea')
  await ta.tap()
  await composing(ta, '다시해봐')
  const send = composer(p).getByRole('button', { name: '보내기' })
  await expect(send).toBeVisible()
  await expect(composer(p).getByRole('button', { name: /받아쓰기/ })).toBeVisible()
  await shot(p, 'f-cc-11-composing-send')
  await send.tap()
  // the keyboard commits the word it was composing a moment later
  await ta.evaluate((el) => {
    el.value = '다시해봐'
    el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: '다시해봐', isComposing: true }))
    el.dispatchEvent(new CompositionEvent('compositionend', { data: '다시해봐' }))
  })
  await expect(ta).toHaveValue('')
  await expect(p.getByText('다시해봐', { exact: true }).first()).toBeVisible({ timeout: 10_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

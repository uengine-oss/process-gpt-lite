// 인사 · 짧은 질문은 앞단 라우터가 바로 답하고 딥에이전트로 넘기지 않는다 (change openspec/changes/router-short-answers, 스펙 turn-plan 델타 ·
// 서버 lib/agent.js reply · lib/turnPlan.js answeredHere · talk).
// 근거: 2026-12-12 휴대폰 캡처 — 「안녕?」에 딥에이전트 계획 카드(「인사에 짧게 답하기 · 원하는 작업이 무엇인지 확인하기」, 「에이전트가 준비하는
// 중 7초」). 사용자: 「짧은 이러한 질문에는 기본 라우터에서 간단히 답하고 끝내도됨. 딥에이전트까지 갈게 아닌」.
//   F-RSA-01 휴대폰(밤): 「안녕?」 → 라우터의 답이 곧바로, 계획 카드의 단계 · 「에이전트」는 한 번도 보이지 않음, 에이전트 호출 없음
//   F-RSA-02 휴대폰(밤): 일을 시키는 짧은 말 「이거 PDF 로」 → 계획 카드에 「에이전트」와 단계, 에이전트가 답한다
//   F-RSA-03 휴대폰(밤): 「고마워!」 → 다시 곧바로 답, 앞의 대화를 보고 답함(라우터가 최근 대화를 읽음), 답 위에 접힌 계획 줄 없음
//   F-RSA-04 PC(밝은): 「방금 뭐 만들었지?」 → 이 대화에 보이는 것으로 곧바로 답
//   F-RSA-05 PC(영어 화면): 「hi there」 → 영어 답, 계획 카드 없음
// 짧아도 일은 에이전트로 (change openspec/changes/router-work-to-agent — lib/shortAnswer.js): 실제 모델 평가에서 라우터가 회의 메모 아래 「요약해 줘」를
// 요약으로 직접 답했다. 사용자: 「일은 에이전트로」. reply 의 kind 와 곁의 두 번째 읽기(판정)가 둘 다 「대화」일 때만 바로 답한다.
//   F-RWA-01 휴대폰(밤): 회의 메모 아래 「요약해 줘」 → 가짜 라우터가 요약을 써도(평가의 실수 그대로) 두 번째 읽기가 「일」 → 계획 카드에 「에이전트」,
//            에이전트의 요약, 라우터의 요약은 한 번도 안 보임
//   F-RWA-02 PC(밝은): 「표로 정리해 줘」는 에이전트, 같은 메모에 「견적서는 언제까지 보내기로 했지?」는 바로 답
// 짧은 대화인지는 모델의 판단이다 — 이 파일의 가짜 라우터 · 판정은 정해 둔 문장에만 그렇게 답한다(실제 판정은 server/eval/shortAnswers/live.mjs).
// 자기 스택(lib/localStack.js: 회사 router-short 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이 파일이 띄운다.
// Vite 가 저장소를 지켜보므로 Playwright 산출물은 저장소 밖(--output)에 둔다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run rsa -- env RT_WORKERS=1 npx playwright test --project=feature --output=/tmp/rsa-pw-out tests/feature/router-short-answers.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
// (#280's own shots live with its archived change; the follow-up's — F-RWA, change router-work-to-agent — with that change)
const SHOTS = process.env.RSA_SHOTS || path.join(REPO, 'openspec/changes/archive/2026-12-12-router-short-answers/e2e/results')
const SHOTS_RWA = process.env.RWA_SHOTS || path.join(REPO, 'openspec/changes/router-work-to-agent/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'router-short'
// (a demo recording slows the fake agent down so its card can be seen: RSA_SLOW=1)
const SLOW = process.env.RSA_SLOW === '1'

// ---- the fake model: the front plan (talk for the short conversations), the router (reply for those, else DELEGATE), odds readings ----
const SUMMARY = '주간 회의 요약이에요.\n- 다음 주 화요일까지 가나정밀 견적서를 보낸다.\n- 시제품 검토는 목요일 오후 2시.\n- 담당: 윤가람 · 서하린'
const REPLY = {
  '안녕?': '안녕하세요, 가람 님! 무엇을 도와드릴까요?',
  '고마워!': '천만에요! 회의 요약 PDF 는 위 카드에서 바로 열 수 있어요.',
  '방금 뭐 만들었지?': '방금 주간 회의 요약을 PDF 로 만들었어요. 위 파일 카드에서 열 수 있어요.',
  'hi there': 'Hi! What can I do for you today?',
  '견적서는 언제까지 보내기로 했지?': '다음 주 화요일까지 보내기로 했어요.',
}
// the reply tool's kind the stand-in router names for each (change router-work-to-agent: the kind comes first)
const KIND = { '안녕?': 'greeting', '고마워!': 'thanks', '방금 뭐 만들었지?': 'fact_in_chat', 'hi there': 'greeting', '견적서는 언제까지 보내기로 했지?': 'fact_in_chat' }
// work on the memo shown above it, which the stand-in router answers itself anyway — the mistake the real model made (2026-12-12 eval):
// the second reading (the judge) says work, so it must reach the agent and the router's text must never show
const MISREPLY = {
  '요약해 줘': '요약하면, 화요일까지 가나정밀 견적서를 보내고 목요일 오후 2시에 시제품을 검토해요.',
  '표로 정리해 줘': '| 할 일 | 언제 |\n|---|---|\n| 견적서 | 화요일 |',
}
const FRONT = {
  ko: { understood: '인사를 받았고, 무엇을 도와드릴지 확인하려는 상황이에요.', steps: ['인사에 짧게 답하기', '원하는 작업이 무엇인지 확인하기'] },
  work: { understood: '위의 회의 요약을 PDF 파일로 만들어 드릴게요.', steps: ['회의 요약 내용 정리', 'PDF 파일로 만들기', '파일 전달'] },
  '요약해 줘': { understood: '위의 회의 메모를 짧게 요약해 드릴게요.', steps: ['회의 메모 읽기', '핵심 세 줄로 요약', '요약 전달'] },
  '표로 정리해 줘': { understood: '위의 회의 메모를 할 일 표로 정리해 드릴게요.', steps: ['회의 메모 읽기', '할 일 · 날짜 · 담당 표 만들기', '표 전달'] },
  en: { understood: 'You said hello.', steps: ['Say hello back', 'Ask what to do'] },
}
const llm = { front: [], router: [], judge: [] }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const nowOf = (b, front) => { const t = String(b.messages?.at(-1)?.content || ''); return front ? t.split('The message now:\n').pop().split('\n')[0] : t.split('\n\n')[0] }
async function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) {
    const now = nowOf(b, true)
    llm.front.push({ at: Date.now(), now })
    const en = /LANGUAGE: English/.test(sys)
    const talk = now in REPLY
    const p = en ? FRONT.en : talk ? FRONT.ko : FRONT[now] || FRONT.work
    // (the plan comes first — before the router decides: what the card would have shown)
    return { delay: 200, content: JSON.stringify({ ...p, tier: 'light', certainty: 'sure', talk }) }
  }
  // the second reading of 「only conversation?」 (lib/shortAnswer.js — no judge server here, so the fast model is asked): talk for the short
  // conversations above, work for anything else
  if (sys.startsWith('You classify one remark')) {
    const said = /(?:이번 메시지|The message now): (.*)$/m.exec(String(b.messages?.[1]?.content || ''))?.[1] || ''
    llm.judge.push({ at: Date.now(), said })
    return { delay: 300, content: JSON.stringify(said in REPLY ? { key: 'talk', confidence: 0.95 } : { key: 'work', confidence: 0.9 }) }
  }
  if (b.tools) {
    const now = nowOf(b)
    const offered = b.tools.some((t) => t.function?.name === 'reply')
    llm.router.push({ at: Date.now(), now, offered, messages: b.messages })
    const reply = (kind, answer) => ({ delay: 700, body: { choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'reply', arguments: JSON.stringify({ kind, answer }) } }] }, finish_reason: 'stop' }] } })
    if (offered && now in REPLY) return reply(KIND[now], REPLY[now])
    if (offered && now in MISREPLY) return reply('fact_in_chat', MISREPLY[now])
    return { delay: 300, content: 'DELEGATE' }
  }
  if (/제목을|A title for/.test(sys)) return { content: '회의 요약' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: its to-dos, a pause, the answer ----
const agent = { bodies: [] }
const ANSWER = '주간 회의 요약을 PDF 로 만들었어요. 「주간 회의 요약.pdf」를 열어 보세요.'
const AGENT_ANSWER = {
  '요약해 줘': '회의 메모를 요약했어요.\n- 화요일까지 가나정밀 견적서 발송\n- 목요일 오후 2시 시제품 검토\n- 담당: 윤가람 · 서하린',
  '표로 정리해 줘': '할 일 표로 정리했어요.\n\n| 할 일 | 언제 | 담당 |\n|---|---|---|\n| 가나정밀 견적서 발송 | 화요일 | 윤가람 |\n| 시제품 검토 | 목요일 오후 2시 | 서하린 |',
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const asked = Object.keys(AGENT_ANSWER).find((k) => String(body.message || '').startsWith(k))
  const steps = (asked ? FRONT[asked] : FRONT.work).steps
  const todos = (states) => steps.map((content, i) => ({ content, status: states[i] }))
  const ANSWER_NOW = asked ? AGENT_ANSWER[asked] : ANSWER
  if (body.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`)
  await sleep(SLOW ? 1500 : 600)
  say({ type: 'plan_todos', todos: todos(['in_progress', 'pending', 'pending']) })
  await sleep(SLOW ? 2500 : 800)
  say({ type: 'plan_todos', todos: todos(['completed', 'in_progress', 'pending']) })
  await sleep(SLOW ? 3500 : 1200)
  say({ type: 'plan_todos', todos: todos(['completed', 'completed', 'in_progress']) })
  await sleep(SLOW ? 1500 : 400)
  say({ type: 'token', content: ANSWER_NOW })
  say({ type: 'plan_todos', todos: todos(['completed', 'completed', 'completed']) })
  say({ type: 'done', content: ANSWER_NOW })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
let S, KO, EN

test.beforeAll(async () => {
  test.setTimeout(240_000)
  for (const d of [SHOTS, SHOTS_RWA]) fs.mkdirSync(d, { recursive: true })
  const llmPort = await listen(http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      let b = {}
      try { b = JSON.parse(raw) } catch { /* not json */ }
      const r = await answerLlm(b)
      let gone = false
      res.on('close', () => { gone = true })
      if (r.delay) await sleep(r.delay)
      if (gone) return
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
    })
  }))
  const agentPort = await listen(http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      agent.bodies.push({ at: Date.now(), body })
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      runAgent(body, res).catch(() => res.end())
    })
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8961, webFrom: 5361, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
  } })
  KO = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  EN = await S.person(`pro-rt-${TENANT}-b@uengine.org`, 'Mira Song')
  for (const p of [KO, EN]) await S.join(p)
  await S.api(KO.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await S.api(EN.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  // a first turn on the new server (its first chat turn loads the modules it reaches lazily): not one of the measured ones
  const [main] = await S.api(EN.token, '/threads')
  const warm = await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${main.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${EN.token}` },
    body: JSON.stringify({ text: 'warm up' }) })
  await warm.text()
})
const keepLog = () => { if (!S) return; fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join('')) }
test.afterEach(keepLog)
test.afterAll(async () => {
  if (S) {
    keepLog()
    for (const p of [KO, EN].filter(Boolean)) await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [p.id]).catch(() => {})
    await S.stop()
  }
  // (the BFF's keep-alive connections to the fakes would hold close() open)
  for (const s of servers) { s.closeAllConnections?.(); await new Promise((ok) => s.close(ok)) }
  servers = []
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, l]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', l)
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat')
  if (opts === PHONE) await p.locator('.seg button').filter({ hasText: lang === 'en' ? 'Chat' : '채팅' }).click()
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  return p
}
async function clearMain(who) {
  const [main] = await S.api(who.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  return main.id
}
// what the page showed while a turn ran: whether the plan card ever had steps, an understood line or a handler — sampled every 40 ms
// forbidden: a text that must never show (the router's own answer to work — F-RWA)
const watch = (p, forbidden = '') => p.evaluate((f) => {
  window.__rsa = { steps: 0, understood: [], handlers: [], forbidden: false }
  clearInterval(window.__rsaT)
  window.__rsaT = setInterval(() => {
    const w = window.__rsa
    if (f && document.body.innerText.includes(f)) w.forbidden = true
    w.steps = Math.max(w.steps, document.querySelectorAll('[data-testid="turn-step"]').length)
    for (const el of document.querySelectorAll('[data-testid="turn-understood"]')) if (!w.understood.includes(el.innerText)) w.understood.push(el.innerText)
    for (const el of document.querySelectorAll('[data-testid="turn-handler"]')) if (!w.handlers.includes(el.innerText)) w.handlers.push(el.innerText)
  }, 40)
}, forbidden)
const seen = (p) => p.evaluate(() => { clearInterval(window.__rsaT); return window.__rsa })
async function send(p, text) {
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.fill(text)
  const t0 = Date.now()
  await ta.press('Enter')
  return t0
}
const answersOf = (p) => p.locator('.row.r-agent.k-text')
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name, dir = SHOTS) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(dir, `${name}.png`) }) }
const agentFor = (text) => agent.bodies.filter((x) => String(x.body.message || '').startsWith(text))

let P
test('F-RSA-01 휴대폰(밤): 「안녕?」 → 라우터의 답이 곧바로, 계획 카드의 단계 · 「에이전트」 없음, 에이전트 호출 없음', async ({ browser }) => {
  const tid = await clearMain(KO)
  // (the conversation so far: a meeting summary the agent wrote — 「이거」 in F-RSA-02 is it)
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2, now() - interval '3 minutes'), ($1,'agent','text',$3, now() - interval '2 minutes')`,
    [tid, { text: '오늘 주간 회의 메모 요약해 줘' }, { text: SUMMARY }])
  P = await open(browser, KO, PHONE, { theme: 'dark' })
  await expect(answersOf(P)).toHaveCount(1)
  await watch(P)
  const a0 = agent.bodies.length
  const t0 = await send(P, '안녕?')
  await expect(answersOf(P).last()).toContainText(REPLY['안녕?'], { timeout: 15_000 })
  const ms = Date.now() - t0
  console.log(`[F-RSA-01] answered ${ms} ms after Enter`)
  // (the fake router answers in 0.7 s; the rest is the server's own front stage — under a busy machine a few seconds more)
  expect(ms).toBeLessThan(10_000)
  await expect(P.locator('[data-testid="turn-card"]')).toHaveCount(0)
  const w = await seen(P)
  expect(w.steps, 'no plan steps were ever shown').toBe(0)
  expect(w.understood, 'no understood line').toEqual([])
  expect(w.handlers.filter((h) => h === '에이전트'), 'never 「에이전트」').toEqual([])
  expect(agent.bodies.length - a0, 'no agent call').toBe(0)
  expect(llm.router.at(-1).offered, 'reply was offered').toBe(true)
  // no folded plan line over the answer
  await expect(answersOf(P).last().locator('[data-testid="plan-fold"]')).toHaveCount(0)
  expect(P.errors).toEqual([])
  await shot(P, 'f-rsa-01-hello-phone-390-dark')
})

test('F-RSA-02 휴대폰(밤): 일을 시키는 짧은 말 「이거 PDF 로」 → 계획 카드에 「에이전트」와 단계, 에이전트가 답한다', async () => {
  await watch(P)
  await send(P, '이거 PDF 로')
  const card = P.locator('[data-testid="turn-card"]').last()
  await expect(card.locator('[data-testid="turn-handler"]')).toHaveText('에이전트', { timeout: 8000 })
  await expect(card.locator('[data-testid="turn-understood"]')).toHaveText(FRONT.work.understood)
  await expect(card.locator('[data-testid="turn-step"]')).toHaveCount(3)
  await shot(P, 'f-rsa-02-work-card-phone-390-dark')
  await expect(answersOf(P).last()).toContainText(ANSWER, { timeout: 20_000 })
  expect(agentFor('이거 PDF 로').length, 'the agent took it').toBe(1)
  const r = llm.router.filter((x) => x.now === '이거 PDF 로').at(-1)
  expect(r.offered, 'reply was offered — the router chose DELEGATE').toBe(true)
  await expect(answersOf(P).last().locator('[data-testid="plan-fold"]')).toHaveCount(1)
})

test('F-RSA-03 휴대폰(밤): 「고마워!」 → 다시 곧바로 답, 라우터가 앞의 대화를 읽음, 답 위에 계획 줄 없음', async () => {
  await watch(P)
  const a0 = agent.bodies.length
  const t0 = await send(P, '고마워!')
  await expect(answersOf(P).last()).toContainText(REPLY['고마워!'], { timeout: 15_000 })
  expect(Date.now() - t0).toBeLessThan(10_000)
  const w = await seen(P)
  expect(w.steps).toBe(0)
  expect(agent.bodies.length - a0).toBe(0)
  // the router read the room: the summary and the agent's last answer were in its messages
  const r = llm.router.filter((x) => x.now === '고마워!').at(-1)
  const said = r.messages.map((m) => String(m.content || ''))
  expect(said.some((c) => c.includes('주간 회의 요약이에요.'))).toBe(true)
  expect(said.some((c) => c.includes(ANSWER))).toBe(true)
  await expect(answersOf(P).last().locator('[data-testid="plan-fold"]')).toHaveCount(0)
  await shot(P, 'f-rsa-03-thanks-phone-390-dark')
})

test('F-RSA-04 PC(밝은): 「방금 뭐 만들었지?」 → 이 대화에 보이는 것으로 곧바로 답', async ({ browser }) => {
  const p = await open(browser, KO, DESK, { theme: 'light' })
  // (the conversation so far is on the page before the next message)
  await expect(answersOf(p)).toHaveCount(4)
  await expect(answersOf(p).last()).toContainText(REPLY['고마워!'])
  // (a desktop page opening fires the Home panels' many requests at once: the turn is sent once they are done)
  await p.waitForTimeout(5000)
  await watch(p)
  const a0 = agent.bodies.length
  const t0 = await send(p, '방금 뭐 만들었지?')
  await expect(answersOf(p).last()).toContainText(REPLY['방금 뭐 만들었지?'], { timeout: 45_000 })
  console.log(`[F-RSA-04] answered ${Date.now() - t0} ms after Enter`)
  expect((await seen(p)).steps).toBe(0)
  expect(agent.bodies.length - a0).toBe(0)
  expect(p.errors).toEqual([])
  await shot(p, 'f-rsa-04-question-desktop-1280-light')
  await p.context().close()
})

test('F-RSA-05 PC(영어 화면): 「hi there」 → 영어 답, 계획 카드 없음', async ({ browser }) => {
  await clearMain(EN)
  const p = await open(browser, EN, DESK, { theme: 'light', lang: 'en' })
  await watch(p)
  const a0 = agent.bodies.length
  await send(p, 'hi there')
  await expect(answersOf(p).last()).toContainText(REPLY['hi there'], { timeout: 15_000 })
  const w = await seen(p)
  expect(w.steps).toBe(0)
  expect(w.handlers.filter((h) => h === 'Agent')).toEqual([])
  expect(agent.bodies.length - a0).toBe(0)
  expect(p.errors).toEqual([])
  await shot(p, 'f-rsa-05-hello-desktop-1280-en')
  await p.context().close()
  await P.context().close()
})

// ---------- change router-work-to-agent: work, however short and about text shown here, goes to the agent ----------
// (the stand-in router answers these itself anyway — MISREPLY, the mistake of the real-model eval; the second reading says work)
const MEMO = '회의 메모: 1) 다음 주 화요일까지 가나정밀 견적서 보내기 2) 목요일 오후 2시 시제품 검토 3) 담당 윤가람 · 서하린'
async function memoChat(who) {
  const tid = await clearMain(who)
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2, now() - interval '3 minutes'), ($1,'agent','text',$3, now() - interval '2 minutes')`,
    [tid, { text: MEMO }, { text: '메모 잘 받았어요.' }])
  return tid
}
test('F-RWA-01 휴대폰(밤): 회의 메모 아래 「요약해 줘」 → 라우터가 요약을 써도 에이전트가 맡는다, 라우터의 요약은 한 번도 안 보임', async ({ browser }) => {
  await memoChat(KO)
  const p = await open(browser, KO, PHONE, { theme: 'dark' })
  await expect(answersOf(p)).toHaveCount(1)
  await watch(p, MISREPLY['요약해 줘'].slice(0, 20))
  const [a0, r0, j0] = [agent.bodies.length, llm.router.length, llm.judge.length]
  await send(p, '요약해 줘')
  const card = p.locator('[data-testid="turn-card"]').last()
  await expect(card.locator('[data-testid="turn-handler"]')).toHaveText('에이전트', { timeout: 15_000 })
  await expect(card.locator('[data-testid="turn-understood"]')).toHaveText(FRONT['요약해 줘'].understood)
  await shot(p, 'f-rwa-01-summary-card-phone-390-dark', SHOTS_RWA)
  await expect(answersOf(p).last()).toContainText('회의 메모를 요약했어요.', { timeout: 20_000 })
  const w = await seen(p)
  expect(w.forbidden, "the router's summary never showed").toBe(false)
  expect(w.handlers).not.toContain('바로 답')
  expect(agent.bodies.length - a0, 'the agent took it').toBe(1)
  // the router did answer it itself (the mistake), and the second reading said work
  expect(llm.router.slice(r0).some((x) => x.now === '요약해 줘' && x.offered)).toBe(true)
  expect(llm.judge.slice(j0).map((x) => x.said)).toContain('요약해 줘')
  await expect(answersOf(p).last().locator('[data-testid="plan-fold"]')).toHaveCount(1)
  expect(p.errors).toEqual([])
  await shot(p, 'f-rwa-01-summary-answer-phone-390-dark', SHOTS_RWA)
  await p.context().close()
})

test('F-RWA-02 PC(밝은): 「표로 정리해 줘」는 에이전트, 같은 메모에 「견적서는 언제까지 보내기로 했지?」는 바로 답', async ({ browser }) => {
  await memoChat(KO)
  const p = await open(browser, KO, DESK, { theme: 'light' })
  await expect(answersOf(p)).toHaveCount(1)
  await p.waitForTimeout(5000)
  await watch(p, MISREPLY['표로 정리해 줘'].slice(0, 12))
  let a0 = agent.bodies.length
  await send(p, '표로 정리해 줘')
  await expect(answersOf(p).last()).toContainText('할 일 표로 정리했어요.', { timeout: 45_000 })
  let w = await seen(p)
  expect(w.forbidden).toBe(false)
  expect(w.handlers).toContain('에이전트')
  expect(agent.bodies.length - a0).toBe(1)
  // a fact already shown: both readings say conversation — answered here, no agent, no plan steps
  await watch(p)
  a0 = agent.bodies.length
  await send(p, '견적서는 언제까지 보내기로 했지?')
  await expect(answersOf(p).last()).toContainText(REPLY['견적서는 언제까지 보내기로 했지?'], { timeout: 45_000 })
  w = await seen(p)
  expect(w.steps).toBe(0)
  expect(agent.bodies.length - a0).toBe(0)
  await expect(answersOf(p).last().locator('[data-testid="plan-fold"]')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await shot(p, 'f-rwa-02-table-and-fact-desktop-1280-light', SHOTS_RWA)
  await p.context().close()
})

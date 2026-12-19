// 상식 · 개념 질문은 계획 · 보고서 없이 곧바로 답한다 (change openspec/changes/router-quick-knowledge-answers — 스킬 skills/quick-answer,
// 서버 lib/shortAnswer.js readTalk · quickVerdict · lib/quickAnswer.js, 화면 components/Message.vue 「더 깊게 조사할까요?」).
// 근거: 2026-12-19 휴대폰 녹화 — 프로젝트 방에서 RDF 트리플 저장 방식과 그래프 RAG 의 컨텍스트 최적화를 물었더니 계획 카드(「RDF 트리플 저장 구조
// 분석 → 그래프 RAG 컨텍스트 최적화 비교 → 결론 도출」)와 딥 에이전트의 긴 보고서. 사용자: 「곧바로 상식선에서 답을 하면 되거든」 · 「이렇게 거창하게
// 항상 레포트를 쓰고 있단 말이야」.
//   F-QKA-01 휴대폰(밤): 개념 · 비교 질문 → 라우터는 DELEGATE(녹화의 실수 그대로)지만 곁의 읽기가 「아는 것」 → 계획 단계 · 「에이전트」는 한 번도
//            안 보이고, 답이 흘러 오며, 답 아래 「더 깊게 조사할까요?」. 에이전트 호출 없음
//   F-QKA-02 휴대폰(밤): 「더 깊게 조사할까요?」를 누르면 내 말 「더 깊게 조사해 줘」, 계획 카드에 「에이전트」와 단계, 에이전트가 처음 질문 · 앞의 답을
//            받아 답한다. 단추는 「…맡겼어요」로 바뀐다
//   F-QKA-03 PC(밝은): 진짜 일(출처 붙인 보고서로) → 계획 카드 「에이전트」, 에이전트의 답, 바로 답 · 단추 없음
//   F-QKA-04 PC(밝은) 프로젝트 방: 프로젝트 지식에 올린 문서를 읽기만 하면 되는 질문 → 그 문서를 읽고 곧바로 답(에이전트 없음)
//   F-QKA-05 PC(영어 화면): 개념 질문 → 영어 답, 「Look into it more deeply?」
// 바로 답인지는 모델의 판단이다 — 이 파일의 가짜 판정은 정해 둔 문장에만 그렇게 답한다(실제 판정: QUICK_ANSWER_EVAL=1 node --test test/quickAnswer.test.js).
// 자기 스택(lib/localStack.js: 회사 router-qka 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이 파일이 띄운다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run qka -- env RT_WORKERS=1 npx playwright test --project=feature --output=/tmp/qka-pw-out tests/feature/router-quick-knowledge.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = process.env.QKA_SHOTS || path.join(REPO, 'openspec/changes/router-quick-knowledge-answers/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'router-qka'
// (a demo recording slows the writing and the fake agent down so they can be seen: QKA_SLOW=1)
const SLOW = process.env.QKA_SLOW === '1'

// ---- what the stand-ins say ----
const CONCEPT = 'RDF 는 트리플을 한 줄씩 쌓아 두는 방식이지? 그래프 RAG 에서 한 사실에 이어진 지식을 통째로 컨텍스트로 가져오려면 속성 그래프(LPG)랑 어느 쪽이 유리해?'
const WORK = 'RDF 랑 LPG 를 그래프 RAG 관점에서 비교해서 출처 붙인 보고서로 정리해 줘'
const ROOM_Q = '요구사항 분류 문서에서 보안 항목은 몇 개야?'
const EN_Q = "What's the difference between a process and a thread?"
const DEEPER = '더 깊게 조사해 줘'
const ANSWER = [
  '결론부터 말하면, 한 사실에 이어진 지식을 통째로 끌어와야 하는 그래프 RAG 에는 보통 **속성 그래프(LPG)** 쪽이 다루기 편해요.\n\n',
  '다만 RDF 도 1차원 목록은 아니에요. 트리플(주어–술어–목적어)이 모이면 그 자체로 그래프가 되고, SPARQL 로 여러 단계를 따라갈 수 있어요. ',
  '관계에 속성(언제부터 · 신뢰도 · 출처)을 붙이려면 리피케이션이나 RDF-star 처럼 한 단계를 더 거쳐야 해서, 한 사실 주변을 모을 때 트리플 수가 빠르게 늘어나는 게 부담이에요.\n\n',
  'LPG 는 관계 자체에 속성을 달 수 있어서 「이 노드에서 두세 걸음 안의 이웃과 관계 속성」을 한 번에 꺼내 짧게 정리하기 좋아요. ',
  '반대로 여러 출처의 데이터를 표준 어휘로 합치고 추론까지 해야 한다면 RDF 쪽이 유리해요.',
]
const ROOM_ANSWER = ['「요구사항_분류결과_v1.md」 기준으로 보안 항목은 **9건**이에요. ', '개인정보 암호화 저장, 접근 기록 1년 보관, 관리자 2단계 인증이 대표적이에요.']
const EN_ANSWER = ['A process is a running program with its own memory space; ', 'threads run inside a process and share its memory, so switching between them is cheaper but they need care with shared data.']
const DOC = '# 요구사항 분류 결과 v1\n\n- 기능 요구사항: 25건\n- 비기능 요구사항: 8건 (응답 3초 이내, 동시 접속 500명)\n- 보안 요구사항: 9건 (개인정보 암호화 저장, 접근 기록 1년 보관, 관리자 2단계 인증 등)\n'
// the second reading (lib/shortAnswer.js — no judge server, the fast model is asked): its pick for each
const READ = { [CONCEPT]: 'knowledge', [ROOM_Q]: 'room', [EN_Q]: 'knowledge' }
const FRONT = {
  [CONCEPT]: { understood: 'RDF 와 LPG 가운데 그래프 RAG 에 무엇이 유리한지 물었어요.', steps: ['RDF 트리플 저장 구조 분석', '그래프 RAG 컨텍스트 최적화 비교', '장단점 및 적합성 결론 도출'], talk: true },
  [WORK]: { understood: 'RDF 와 LPG 를 그래프 RAG 관점에서 비교한 보고서를 출처와 함께 써 드릴게요.', steps: ['RDF · LPG 자료 찾기', '그래프 RAG 관점으로 비교', '출처를 붙여 보고서로 정리'], talk: false },
  [ROOM_Q]: { understood: '요구사항 분류 문서의 보안 항목 수를 물었어요.', steps: ['문서 읽기', '보안 항목 세기'], talk: true },
  [EN_Q]: { understood: 'You asked how a process differs from a thread.', steps: ['Explain a process', 'Explain a thread'], talk: true },
  deeper: { understood: 'RDF 와 LPG 를 그래프 RAG 관점에서 근거와 함께 더 깊게 살펴볼게요.', steps: ['RDF · LPG 저장 구조 자료 찾기', '그래프 RAG 컨텍스트 구성 사례 비교', '출처와 함께 정리'], talk: false },
}
const llm = { front: [], router: [], judge: [], writer: [] }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const lastUser = (b) => String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
async function answerLlm(b, res) {
  const sys = String(b.messages?.[0]?.content || '')
  if (b.stream) {
    // the answer written here (lib/quickAnswer.js writeQuick): streamed in pieces
    const q = String(b.messages?.at(-1)?.content || '')
    llm.writer.push({ at: Date.now(), q, messages: b.messages, model: b.model })
    const a = q === ROOM_Q ? ROOM_ANSWER : q === EN_Q ? EN_ANSWER : ANSWER
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const d of a) { res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: d } }] })}\n\n`); await sleep(SLOW ? 700 : 120) }
    res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`)
    res.end('data: [DONE]\n\n')
    return null
  }
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) {
    const now = String(b.messages?.at(-1)?.content || '').split('The message now:\n').pop().split('\n')[0]
    llm.front.push({ at: Date.now(), now })
    const p = FRONT[now] || (now.startsWith(CONCEPT) ? FRONT.deeper : FRONT[WORK])
    return { delay: 200, content: JSON.stringify({ ...p, tier: 'light', certainty: 'sure' }) }
  }
  // a judgment on the fast model (lib/judge.js — no judge server here): the second reading picks by the message; any other judgment, its
  // 「none of these」 option where it has one, else its last
  if (sys.startsWith('You classify one remark')) {
    const u = String(b.messages?.[1]?.content || '')
    const keys = [...u.matchAll(/^- ([a-z_0-9]+): /gm)].map((m) => m[1])
    if (keys.includes('knowledge')) {
      const said = /(?:이번 메시지|The message now): (.*)$/m.exec(u)?.[1] || ''
      llm.judge.push({ at: Date.now(), said, state: u })
      return { delay: 250, content: JSON.stringify({ key: READ[said] || 'work', confidence: 0.92 }) }
    }
    return { content: JSON.stringify({ key: keys.includes('other') ? 'other' : keys.includes('none') ? 'none' : keys.at(-1), confidence: 0.9 }) }
  }
  if (b.tools) {
    const now = lastUser(b)
    llm.router.push({ at: Date.now(), now, offered: b.tools.some((t) => t.function?.name === 'reply') })
    // the router's DELEGATE for a question — the 12-19 failure, kept on purpose: the reading beside it decides
    return { delay: 500, content: 'DELEGATE' }
  }
  if (/제목을|A title for|프로젝트 제목/.test(sys)) return { content: '차세대 구축' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: its to-dos, a pause, the answer ----
const agent = { bodies: [] }
const AGENT_ANSWER = {
  work: '「RDF vs LPG — 그래프 RAG 관점 비교」 보고서를 만들었어요. 출처 6건을 붙였어요.',
  deeper: '더 깊게 살펴봤어요. RDF-star 로 관계 속성을 담는 방법과, LPG 에서 2-hop 이웃을 모아 컨텍스트를 줄이는 사례를 출처 4건과 함께 정리했어요.',
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const msg = String(body.message || '')
  const deep = msg.startsWith(CONCEPT)
  const steps = (deep ? FRONT.deeper : FRONT[WORK]).steps
  const todos = (states) => steps.map((content, i) => ({ content, status: states[i] }))
  const answer = deep ? AGENT_ANSWER.deeper : AGENT_ANSWER.work
  if (body.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`)
  await sleep(SLOW ? 1500 : 500)
  say({ type: 'plan_todos', todos: todos(['in_progress', 'pending', 'pending']) })
  await sleep(SLOW ? 2500 : 700)
  say({ type: 'plan_todos', todos: todos(['completed', 'in_progress', 'pending']) })
  await sleep(SLOW ? 2500 : 700)
  say({ type: 'plan_todos', todos: todos(['completed', 'completed', 'in_progress']) })
  await sleep(SLOW ? 1500 : 400)
  say({ type: 'token', content: answer })
  say({ type: 'plan_todos', todos: todos(['completed', 'completed', 'completed']) })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
let S, KO, EN

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const llmPort = await listen(http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      let b = {}
      try { b = JSON.parse(raw) } catch { /* not json */ }
      let gone = false
      res.on('close', () => { gone = true })
      const r = await answerLlm(b, res)
      if (!r) return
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
  S = await startStack({ tenant: TENANT, apiFrom: 8971, webFrom: 5371, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_EMBED_URL: '',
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
    for (const p of [KO, EN].filter(Boolean)) {
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [p.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [p.id]).catch(() => {})
    }
    await S.stop()
  }
  for (const s of servers) { s.closeAllConnections?.(); await new Promise((ok) => s.close(ok)) }
  servers = []
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko', at = '/chat' } = {}) {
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
  await p.goto(at)
  if (opts === PHONE && at === '/chat') await p.locator('.seg button').filter({ hasText: lang === 'en' ? 'Chat' : '채팅' }).click()
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  return p
}
async function clearMain(who) {
  const [main] = await S.api(who.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  return main.id
}
// what the page showed while a turn ran: plan steps, understood lines, handlers — sampled every 40 ms
const watch = (p) => p.evaluate(() => {
  window.__qka = { steps: 0, understood: [], handlers: [] }
  clearInterval(window.__qkaT)
  window.__qkaT = setInterval(() => {
    const w = window.__qka
    w.steps = Math.max(w.steps, document.querySelectorAll('[data-testid="turn-step"]').length)
    for (const el of document.querySelectorAll('[data-testid="turn-understood"]')) if (!w.understood.includes(el.innerText)) w.understood.push(el.innerText)
    for (const el of document.querySelectorAll('[data-testid="turn-handler"]')) if (!w.handlers.includes(el.innerText)) w.handlers.push(el.innerText)
  }, 40)
})
const seen = (p) => p.evaluate(() => { clearInterval(window.__qkaT); return window.__qka })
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
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const agentFor = (text) => agent.bodies.filter((x) => String(x.body.message || '').startsWith(text))

let P
test('F-QKA-01 휴대폰(밤): 개념 · 비교 질문 → 계획 단계 · 「에이전트」 없이 답이 흘러 오고, 「더 깊게 조사할까요?」', async ({ browser }) => {
  await clearMain(KO)
  P = await open(browser, KO, PHONE, { theme: 'dark' })
  await watch(P)
  const a0 = agent.bodies.length
  const t0 = await send(P, CONCEPT)
  await expect(answersOf(P).last()).toContainText('결론부터 말하면', { timeout: 20_000 })
  console.log(`[F-QKA-01] first words ${Date.now() - t0} ms after Enter`)
  await expect(answersOf(P).last()).toContainText('RDF 쪽이 유리해요', { timeout: 20_000 })
  const deeper = answersOf(P).last().locator('[data-testid="quick-deeper-go"]')
  await expect(deeper).toHaveText('더 깊게 조사할까요?')
  const w = await seen(P)
  expect(w.steps, 'no plan steps were ever shown').toBe(0)
  expect(w.understood, 'no understood line').toEqual([])
  expect(w.handlers.filter((h) => h === '에이전트'), 'never 「에이전트」').toEqual([])
  expect(agent.bodies.length - a0, 'no agent call').toBe(0)
  // the router said DELEGATE (the 12-19 failure, kept by the stand-in) — the reading beside it said 「knowledge」, and the front model wrote it
  expect(llm.router.filter((x) => x.now === CONCEPT).at(-1)?.offered).toBe(true)
  expect(llm.judge.filter((x) => x.said === CONCEPT).length).toBe(1)
  const wrote = llm.writer.filter((x) => x.q === CONCEPT).at(-1)
  expect(wrote.model).toBe('front-fake')
  expect(String(wrote.messages[0].content)).toContain('핵심(결론)부터 말한다')
  await expect(answersOf(P).last().locator('[data-testid="plan-fold"]')).toHaveCount(0)
  expect(P.errors).toEqual([])
  await shot(P, 'f-qka-01-concept-answer-phone-390-dark')
})

test('F-QKA-02 휴대폰(밤): 「더 깊게 조사할까요?」 → 에이전트가 계획 카드와 함께 맡고, 처음 질문 · 앞의 답을 받는다', async () => {
  await watch(P)
  const a0 = agent.bodies.length
  await answersOf(P).last().locator('[data-testid="quick-deeper-go"]').click()
  await expect(P.locator('.row.r-user').last()).toContainText(DEEPER)
  const card = P.locator('[data-testid="turn-card"]').last()
  await expect(card.locator('[data-testid="turn-handler"]')).toHaveText('에이전트', { timeout: 10_000 })
  await expect(card.locator('[data-testid="turn-step"]')).toHaveCount(3)
  await shot(P, 'f-qka-02-deeper-card-phone-390-dark')
  await expect(answersOf(P).last()).toContainText(AGENT_ANSWER.deeper, { timeout: 25_000 })
  expect(agent.bodies.length - a0, 'the agent took it once').toBe(1)
  const got = String(agent.bodies.at(-1).body.message || '')
  expect(got.startsWith(CONCEPT), 'the question first').toBe(true)
  expect(got).toContain('「더 깊게 조사할까요?」를 눌렀어요')
  expect(got).toContain('[앞의 바로 답] (자료)')
  // the quick answer's button: handed over now
  await expect(answersOf(P).nth(-2).locator('[data-testid="quick-deeper-taken"]')).toContainText('맡겼어요')
  await expect(answersOf(P).nth(-2).locator('[data-testid="quick-deeper-go"]')).toHaveCount(0)
  expect(P.errors).toEqual([])
  await shot(P, 'f-qka-02-deeper-answer-phone-390-dark')
  await P.context().close()
})

test('F-QKA-03 PC(밝은): 진짜 일(출처 붙인 보고서로) → 계획 카드 「에이전트」, 에이전트의 답, 바로 답 · 단추 없음', async ({ browser }) => {
  await clearMain(KO)
  const p = await open(browser, KO, DESK, { theme: 'light' })
  // (a desktop page opening fires the Home panels' many requests at once: the turn is sent once they are done)
  await p.waitForTimeout(4000)
  await watch(p)
  const w0 = llm.writer.length
  await send(p, WORK)
  const card = p.locator('[data-testid="turn-card"]').last()
  await expect(card.locator('[data-testid="turn-handler"]')).toHaveText('에이전트', { timeout: 15_000 })
  await expect(card.locator('[data-testid="turn-understood"]')).toHaveText(FRONT[WORK].understood)
  await shot(p, 'f-qka-03-work-card-desktop-1280-light')
  await expect(answersOf(p).last()).toContainText(AGENT_ANSWER.work, { timeout: 30_000 })
  expect(agentFor(WORK).length).toBe(1)
  expect(llm.writer.length - w0, 'nothing written here').toBe(0)
  await expect(p.locator('[data-testid="quick-deeper"]')).toHaveCount(0)
  expect((await seen(p)).handlers).not.toContain('바로 답')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-QKA-04 PC(밝은) 프로젝트 방: 프로젝트 지식의 문서를 읽기만 하면 되는 질문 → 그 문서로 곧바로 답', async ({ browser }) => {
  // a project with its own knowledge, and a document put in it (the folder API — a commit, then the index)
  const proj = await S.api(KO.token, '/threads', { method: 'POST', body: { text: '가나정밀 차세대 구축' } })
  expect(proj.folder?.slug, "the project's own knowledge").toBeTruthy()
  const up = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${proj.folder.slug}/files?path=${encodeURIComponent('요구사항_분류결과_v1.md')}`,
    { method: 'POST', headers: { Authorization: `Bearer ${KO.token}`, 'Content-Type': 'application/octet-stream' }, body: DOC })
  expect(up.ok, await up.clone().text()).toBe(true)
  const p = await open(browser, KO, DESK, { theme: 'light', at: `/projects/${proj.id}` })
  await p.waitForTimeout(3000)
  await watch(p)
  const a0 = agent.bodies.length
  await send(p, ROOM_Q)
  await expect(answersOf(p).last()).toContainText('보안 항목은', { timeout: 30_000 })
  await expect(answersOf(p).last()).toContainText('9건')
  await expect(answersOf(p).last().locator('[data-testid="quick-deeper-go"]')).toBeVisible()
  expect(agent.bodies.length - a0).toBe(0)
  expect((await seen(p)).steps).toBe(0)
  // the reading saw the room's material by name, and the writing read the document itself, as material
  expect(llm.judge.filter((x) => x.said === ROOM_Q).at(-1).state).toContain('요구사항_분류결과_v1.md')
  const data = llm.writer.filter((x) => x.q === ROOM_Q).at(-1).messages.find((m) => String(m.content).startsWith('[이 방의 자료]'))
  expect(String(data?.content || '')).toContain('보안 요구사항: 9건')
  expect(p.errors).toEqual([])
  await shot(p, 'f-qka-04-room-material-desktop-1280-light')
  await p.context().close()
})

test('F-QKA-05 PC(영어 화면): 개념 질문 → 영어 답, 「Look into it more deeply?」', async ({ browser }) => {
  await clearMain(EN)
  const p = await open(browser, EN, DESK, { theme: 'light', lang: 'en' })
  await p.waitForTimeout(3000)
  await watch(p)
  const a0 = agent.bodies.length
  await send(p, EN_Q)
  await expect(answersOf(p).last()).toContainText('threads run inside a process', { timeout: 20_000 })
  await expect(answersOf(p).last().locator('[data-testid="quick-deeper-go"]')).toHaveText('Look into it more deeply?')
  expect((await seen(p)).steps).toBe(0)
  expect(agent.bodies.length - a0).toBe(0)
  expect(String(llm.writer.filter((x) => x.q === EN_Q).at(-1).messages[0].content)).toMatch(/^You are the person's work assistant\./)
  expect(p.errors).toEqual([])
  await shot(p, 'f-qka-05-concept-desktop-1280-en')
  await p.context().close()
})

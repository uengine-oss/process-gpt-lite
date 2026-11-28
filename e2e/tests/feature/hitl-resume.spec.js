// 에이전트가 사람에게 물으면(request_human_input) 그 질문의 답은 물은 실행을 이어 간다 — 새 턴으로 처음부터 하지 않는다(서버 lib/hitlResume.js ·
// lib/agent.js, 화면 components/Message.vue). Process GPT Classic(ChatRoomPage.vue)처럼 같은 /chat/stream 에 conversation_id = 물은 대화,
// metadata.run_state(deepagents 가 질문과 함께 보낸 것) + metadata.human_response_answer(사람이 고른 말 그대로)를 보낸다.
//   F-HR-01 PC(밝은): 질문 카드의 빠른 답 단추 → 가짜 deepagents 가 이어 가기 요청을 받음(물은 대화 · run_state · 고른 말, 계획 블록 없음) →
//           답이 보이고, 답 위의 계획은 물었던 턴의 계획(「계획 2/2」)이다 · 답한 질문 카드에는 답 단추가 더 없다
// 자기 스택(lib/localStack.js: 회사 hitlresume-ui 의 BFF + Vite, 8790 · 5190 부터 빈 포트)을 띄우고 지운다. 가짜 모델과 가짜 deepagents 는
// 이 파일이 빈 포트에 띄운다 — 실제 모델 · 에이전트는 부르지 않는다. 사람 · 회사는 지어낸 것(한서윤 · 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/hitl-resume.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/turn-plan/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'hitlresume-ui'
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

const ASK = '가나정밀 교육 자료로 보고서를 만들어 줘'
const STEPS = ['교육 자료 찾기', '보고서 쓰기']
const UNDERSTOOD = '가나정밀 교육 자료로 보고서를 만들어 드릴게요.'
const Q = '어떤 자료로 보고서를 만들까요?'
const CTX = '드라이브에서 「가나정밀 교육」 자료를 찾지 못했어요.'
const OPTIONS = ['공개 자료로 만들어 줘', '여기서 멈춰']
const ANSWER = '공개 자료로 교육 보고서를 만들었어요. 1장은 개요, 2장은 실습 일정이에요.'

// ---- the fake model: the front plan (the asked turn's; a short answer would get another one), the router (DELEGATE), the guard ----
const textOf = (b) => (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.at(-1)?.content || '')
  if (b.logprobs) {
    const letter = [...textOf(b).matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { raw: { choices: [{ message: { content: letter }, logprobs: { content: [{ token: letter, logprob: Math.log(0.95), top_logprobs: [{ token: letter, logprob: Math.log(0.95) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) {
    const asked = user.includes(ASK)
    return { delay: 150, content: JSON.stringify(asked ? { understood: UNDERSTOOD, steps: STEPS, tier: 'standard', certainty: 'sure' }
      : { understood: '공개 자료로 만들어 달라고 하셨어요.', steps: ['공개 자료 찾기', '정리하기', '전달'], tier: 'light', certainty: 'sure' }) }
  }
  if (b.tools) return { delay: 100, content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) return { content: JSON.stringify({ off: false, kind: 'none', confidence: 0.1, steps: STEPS.map((_, i) => ({ n: i + 1, state: 'done' })) }) }
  if (/제목을|A title for/.test(sys)) return { content: '교육 보고서' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: the first request asks the person (its run_state names its conversation); the answer resumes it ----
const agent = { requests: [] }
async function runAgent(body, res) {
  agent.requests.push(body)
  const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  await sleep(300)
  if (body.metadata?.run_state && body.metadata?.human_response_answer) {
    // resumed: the paused run goes on from the question (deepagents Command(resume=…)) — its tool call gets the answer, then the work
    say({ type: 'tool_end', tool: 'request_human_input', output: JSON.stringify({ answer: body.metadata.human_response_answer }) })
    await sleep(200)
    say({ type: 'tool_start', tool: 'fetch_url', input: { url: 'https://example.com/public-training' } })
    await sleep(200)
    say({ type: 'tool_end', tool: 'fetch_url', output: '<html>public training</html>' })
    await sleep(300)
    say({ type: 'token', content: ANSWER })
    say({ type: 'done', content: ANSWER })
    return res.end()
  }
  say({ type: 'tool_start', tool: 'drive_search', input: { query: '가나정밀 교육' } })
  await sleep(200)
  say({ type: 'tool_end', tool: 'drive_search', output: '[]' })
  await sleep(200)
  say({ type: 'token', content: '드라이브에서 찾지 못했어요. 여쭤볼게요.' })
  say({ type: 'tool_start', tool: 'request_human_input', input: { question: Q } })
  await sleep(400)
  say({ type: 'done', content: JSON.stringify({ type: 'human_input_required', question: Q, context: CTX, options: OPTIONS, multi_select: false,
    run_state: { pending_field: 'human_response', tool_name: 'request_human_input', last_question: Q, checkpoint_thread_id: conv } }) })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, P

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const llmPort = await listen(http.createServer(async (req, res) => {
    const r = answerLlm(await bodyOf(req))
    if (r.delay) await sleep(r.delay)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.raw || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const body = await bodyOf(req)
    if (req.url.startsWith('/chat/stop')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ stopped: false })) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch(() => res.end())
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8790, webFrom: 5190, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  P = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '한서윤')
  await S.join(P)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (P) {
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id like $2', [TENANT, `${P.id}%`]).catch(() => {})
    }
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
})

const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }

test('F-HR-01 질문 카드의 빠른 답 단추 → 물은 실행을 이어 가는 요청 → 답이 보이고 계획은 물었던 턴의 것', async ({ browser }) => {
  const ctx = await browser.newContext({ ...DESK, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', 'light')
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(P.session)])
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e?.message || e)))
  await p.goto('/chat')
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.waitFor()
  await ta.fill(ASK)
  await ta.press('Enter')

  // the agent asks: its question card, the options as quick reply buttons
  const asked = p.locator('.row.r-agent.k-text').filter({ hasText: Q })
  await expect(asked.locator('.bubble')).toContainText(CTX, { timeout: 30_000 })
  await expect(asked.locator('.replies .reply')).toHaveText(OPTIONS)
  await expect(asked.locator('[data-testid="plan-fold"]')).toContainText('물어볼 게 있어요')
  expect(agent.requests.length).toBe(1)
  expect(agent.requests[0].metadata?.run_state).toBeUndefined()
  const mine = `select id from pro_threads where user_id=$2`
  const [q1] = await S.q(`select content from pro_messages where role='agent' and thread_id in (${mine}) and content->'ask'->>'question' = $1 order by created_at desc limit 1`, [Q, P.id])
  const conv = q1?.content?.ask?.conv
  expect(conv, 'the question keeps the conversation it was asked in').toBeTruthy()
  expect(conv).toBe(agent.requests[0].conversation_id || q1.content.conv)
  await shot(p, 'f-hr-01-pc-asked')

  // the person taps an option: the request resumes the run that asked
  await asked.locator('.replies .reply', { hasText: OPTIONS[0] }).click()
  await expect.poll(() => agent.requests.length, { timeout: 30_000 }).toBe(2)
  const r = agent.requests[1]
  expect(r.conversation_id).toBe(conv)
  expect(r.metadata.run_state).toEqual({ pending_field: 'human_response', tool_name: 'request_human_input', last_question: Q, checkpoint_thread_id: conv })
  expect(r.metadata.human_response_answer).toBe(OPTIONS[0])
  expect(String(r.message)).not.toContain('[계획]')

  // the answer shows, under the asked turn's plan (not a new plan for the short answer)
  const done = p.locator('.row.r-agent.k-text').filter({ hasText: ANSWER })
  await expect(done.locator('.bubble')).toContainText(ANSWER, { timeout: 30_000 })
  await expect(done.locator('[data-testid="plan-fold"]')).toContainText('계획 2/2', { timeout: 20_000 })
  await done.locator('[data-testid="plan-fold"]').click()
  await expect(done.locator('[data-testid="plan-body"]')).toContainText(UNDERSTOOD)
  const steps = done.locator('[data-testid="plan-step"]')
  await expect(steps).toHaveText(STEPS.map((s) => new RegExp(`${s}$`)))
  expect(await steps.evaluateAll((li) => li.map((x) => x.dataset.state))).toEqual(['done', 'done'])
  await expect(p.locator('.row.r-user').filter({ hasText: OPTIONS[0] })).toHaveCount(1)
  // the question is answered: its reply buttons are gone (a tap there would resume nothing any more)
  await expect(asked.locator('.replies .reply')).toHaveCount(0)
  await expect(asked.locator('.bubble')).toContainText(Q)
  const [saved] = await S.q(`select content from pro_messages where role='agent' and thread_id in (${mine}) and content->>'text' = $1 order by created_at desc limit 1`, [ANSWER, P.id])
  expect(saved.content.resumes).toBeTruthy()
  expect(saved.content.plan.resumed).toBe(true)
  await shot(p, 'f-hr-01-pc-resumed')
  expect(errors).toEqual([])
  await ctx.close()
})

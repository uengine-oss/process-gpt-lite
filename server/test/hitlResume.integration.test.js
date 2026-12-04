// 에이전트가 사람에게 물은 뒤의 답은 그 실행을 이어 간다(lib/hitlResume.js · lib/agent.js delegate) — 실제 DB 위에서, deepagents · 문맥 라우터 ·
// 모델은 이 파일이 흉내 낸다(fetch 가로채기). Process GPT Classic 처럼 같은 /chat/stream 에 conversation_id = 물은 대화,
// metadata.run_state + metadata.human_response_answer(사람이 쓴 말 그대로)를 보낸다.
//   HR-I-01 같은 대화로 가는 답(라우터가 그 대화를 고름): run_state + 쓴 말, 계획 블록 없음, 답은 물었던 턴의 계획을 이어 가고(resumed),
//           지킴이는 처음 요청 · 물은 것 · 답으로 판정한다 · 질문의 Home 카드 · 알림은 확인되고, 질문 카드는 답한 것(답 단추 없음)이 된다
//   HR-I-02 그 대화에 에이전트의 다른 말이 나온 뒤의 메시지는 이어 가지 않는다(라우터에 먼저 묻지도 않음)
//   HR-I-03 다른 대화로 라우팅된 메시지는 이어 가지 않는다 — 그 뒤 물은 대화로 가는 메시지는 이어 간다(대화마다)
//   HR-I-04 지킴이가 멈추고 물은 질문은 이어 가지 않는다 — 입력창의 답도, 그 카드의 답 단추(answers)도
//   HR-I-05 질문 카드의 답 단추(answers): 채팅이 다른 대화에 있어도 물은 대화로, 라우터에 묻지 않고 이어 간다 · 더 이상 기다리지 않는 카드는 평소처럼
//   HR-I-06 라우터가 닿지 않으면 채팅이 그 대화에 서 있어도 이어 가지 않는다 — 그 대화의 보기에서 보낸 메시지는 이어 간다
//   HR-I-07 지난 카드의 답 단추(stale)는, 그 대화에 더 새 질문이 기다려도 아무것도 이어 가지 않는다
//   HR-I-08 질문이 나오기 전에 쓴 메시지(묻는 턴 뒤에 줄 선 것)는 그 질문의 답이 아니다
//   HR-I-09 습관 턴(routes/followups.js — habitId)은 이어 가지 않는다
//   HR-I-10 오래된 질문(기본 24시간, PRO_HITL_RESUME_HOURS)은 이어 가지 않고, 라우터에 먼저 묻지도 않는다
//   HR-I-11 화면 맥락(인스턴스 화면의 context)이 붙은 메시지는 이어 가지 않는다 — 이어 가면 에이전트가 그 맥락을 받지 못한다
//   HR-I-12 프로젝트: 하위 주제를 라우터가 고르지 못해 프로젝트의 대화로 그냥 간 메시지는 이어 가지 않는다 — 하위 주제 보기에서 보낸 메시지,
//           라우터가 그 하위 주제를 고른 메시지는 이어 간다
//   HR-I-13 예약 실행 같은 제 대화: 질문 뒤에 그 대화에 들어온 것(실행이 남긴 파일 등)이 있으면 이어 가지 않고(그 내용이 메시지 앞에 붙음),
//           질문 전의 것은 막지 않는다
// 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. 데이터베이스가 없으면 건너뜀.
//   cd server && node --test --test-concurrency=1 test/hitlResume.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.PRO_TENANT_ID = 'hitl-resume-it'
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_BACKGROUND = '0'
process.env.PRO_DEEPAGENTS_URL = 'http://deepagents.hitl-resume.test'
process.env.PRO_CONTEXT_ROUTER_URL = 'http://router.hitl-resume.test'
process.env.PRO_LLM_BASE_URL = 'http://llm.hitl-resume.test/v1'
process.env.PRO_LLM_API_KEY = 'fake'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'main-fake'
process.env.PRO_LLM_FAST_MODEL = 'fast-fake'
process.env.PRO_LLM_FRONT_MODEL = 'front-fake'
process.env.PRO_LLM_ODDS_MODEL = 'fast-fake'
process.env.PRO_COMPLETION_URL = 'http://completion.hitl-resume.test'
process.env.PRO_MEMENTO_URL = 'http://memento.hitl-resume.test'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_EMBED_URL = ''
// (the guard looks again right away: the stopping case reads one note)
process.env.PRO_PLAN_GUARD_GAP_MS = '0'

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)
const realFetch = globalThis.fetch
const enc = new TextEncoder()
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
const textOf = (b) => (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')

// ---- the fake model: the front plan (named after the message, so two turns' plans differ), the router (DELEGATE), odds, the guard ----
const llm = { guard: [] }
const OFF = { off: true, step: 1, kind: 'missing', what: '드라이브에서 자료를 찾지 못했는데, 공개 자료로 대신 만들려고 해요.', question: '어떻게 할까요?', options: ['자료 위치를 알려 줄게요', '여기서 멈춰'], confidence: 0.92 }
function fakeLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.at(-1)?.content || '')
  if (b.logprobs) {
    const letter = [...textOf(b).matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return json({ choices: [{ message: { content: letter }, logprobs: { content: [{ token: letter, logprob: Math.log(0.95), top_logprobs: [{ token: letter, logprob: Math.log(0.95) }, { token: letter === 'A' ? 'B' : 'A', logprob: Math.log(0.03) }] }] } }] })
  }
  if (sys.includes('what you understood and how the work will go')) {
    const said = (user.split('The message now:\n')[1] || '').split('\n')[0]
    return json({ choices: [{ message: { role: 'assistant', content: JSON.stringify({ understood: `「${said.slice(0, 24)}」 계획`, steps: ['자료 찾기', '만들기'], tier: 'standard', certainty: 'sure' }) }, finish_reason: 'stop' }] })
  }
  if (sys.includes("You watch an assistant's work")) {
    llm.guard.push({ final: sys.includes('"steps": [{"n"'), user })
    const stopping = /커리큘럼/.test(user.split("The person's request:")[1] || '') && /What the assistant wrote between steps/.test(user) && !sys.includes('"steps": [{"n"')
    return json({ choices: [{ message: { role: 'assistant', content: JSON.stringify(stopping ? OFF : { off: false, kind: 'none', confidence: 0.1, steps: [{ n: 1, state: 'done' }, { n: 2, state: 'done' }] }) }, finish_reason: 'stop' }] })
  }
  if (b.tools) return json({ choices: [{ message: { role: 'assistant', content: 'DELEGATE' }, finish_reason: 'stop' }] })
  return json({ choices: [{ message: { role: 'assistant', content: b.response_format ? '{}' : '제목' }, finish_reason: 'stop' }] })
}

// ---- the fake context router and deepagents: every /chat/stream becomes a stream the test writes into ----
const streams = []
const routes = [] // what /route was asked
let routeTo = null // the conversation the router picks (a function of the message, or {conv, action}), or 'down'
let wake = []
function stream(body, via, conv) {
  let ctl
  const h = { body, via, conv, closed: false }
  const rs = new ReadableStream({ start(c) { ctl = c } })
  h.push = (data, event = 'message') => { if (!h.closed) ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) }
  h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
  return { h, rs, abort: () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } } }
}
const decision = (c, action = 'continue') => ({ conversation_id: c, action, context: { conversation_id: c, title: `대화 ${c.slice(-4)}`, kind: 'conversation' }, decision: { confidence: 0.9, strategy: 'judge', notes: [] } })
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) return fakeLlm(opts.body ? JSON.parse(opts.body) : {})
  const body = opts.body ? JSON.parse(opts.body) : {}
  if (u.startsWith(config.contextRouterUrl)) {
    const picked = typeof routeTo === 'function' ? routeTo(String(body.message || body.metadata?.route_text || '')) : routeTo
    if (picked === 'down') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } })
    const pick = picked && typeof picked === 'object' ? picked.conv : picked
    if (u.endsWith('/route')) { routes.push({ message: body.message, at: Date.now() }); return json(pick ? decision(pick, picked?.action) : {}) }
    if (u.endsWith('/chat/stream')) {
      const s = stream(body, 'router', pick)
      opts.signal?.addEventListener('abort', s.abort)
      s.h.push({ conversation_id: pick, routing: decision(pick) }, 'metadata')
      streams.push(s.h)
      for (const w of wake.splice(0)) w()
      return new Response(s.rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return json({}, 404)
  }
  if (u.startsWith(config.deepagentsUrl)) {
    if (u.endsWith('/chat/stop')) {
      const h = streams.find((s) => s.conv === body.conversation_id && !s.closed)
      if (h) { h.push({ type: 'error', error: 'turn cancelled' }); h.end() }
      return json({ stopped: !!h })
    }
    if (u.endsWith('/chat/stream')) {
      const conv = body.conversation_id || `c${crypto.randomBytes(5).toString('hex')}`
      const s = stream(body, 'agent', conv)
      opts.signal?.addEventListener('abort', s.abort)
      s.h.push({ conversation_id: conv }, 'metadata')
      streams.push(s.h)
      for (const w of wake.splice(0)) w()
      return new Response(s.rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return json([])
  }
  if (/\/servers$|\/bindings$|\/skills\?/.test(u) || /\.hitl-resume\.test/.test(u)) return json([])
  // (the shared services on this machine are never called from here)
  if (/127\.0\.0\.1:(8888|8099|8500)|localhost:(8888|8099|8500)/.test(u)) throw new TypeError('fetch failed')
  return realFetch(url, opts)
}
const nth = async (n) => { while (streams.length < n) await new Promise((r) => wake.push(r)); return streams[n - 1] }
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await new Promise((r) => setTimeout(r, 30)) } }

const { runTurn } = await import('../lib/agent.js')

const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-fix-hr-${stamp}@uengine.org`, name: '시험' }
const session = { access_token: 'test-token' }
const threads = []
// (a person of this company: the question's Home card and notice are made for them — lib/askPerson.js ask)
let madeTenant = false
if (up) {
  madeTenant = (await q('insert into tenants (id) values ($1) on conflict do nothing returning id', [config.tenantId])).length > 0
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4) on conflict do nothing', [user.id, user.email, user.name, config.tenantId])
}
const notices = () => q(`select url, coalesce(is_checked,false) as checked from notifications where tenant_id=$1 and user_id=$2 and type='ai_ask'`, [config.tenantId, user.id])
async function chatThread() {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','시험') returning id`, [user.id])
  threads.push(t.id)
  return t.id
}
after(async () => {
  globalThis.fetch = realFetch
  if (up && threads.length) await q('delete from pro_threads where id = any($1)', [threads]).catch(() => {})
  if (up) await q('delete from context_threads where tenant_id=$1 and user_id like $2', [config.tenantId, `${user.id}%`]).catch(() => {})
  if (up) await q('delete from pro_followups where user_id=$1', [user.id]).catch(() => {})
  if (up) await q('delete from notifications where tenant_id=$1 and user_id=$2', [config.tenantId, user.id]).catch(() => {})
  if (up) await q('delete from users where id=$1 and tenant_id=$2', [user.id, config.tenantId]).catch(() => {})
  if (up && madeTenant) await q('delete from tenants where id=$1', [config.tenantId]).catch(() => {})
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

const RS = (conv, question) => ({ pending_field: 'human_response', tool_name: 'request_human_input', last_question: question, checkpoint_thread_id: conv })
const Q = '어떤 자료로 보고서를 만들까요?'
// the agent stops to ask (deepagents' HITL: the question as done.content, with its run_state)
function asks(h, conv, question = Q) {
  h.push({ type: 'token', content: '드라이브에서 자료를 찾지 못했어요. 여쭤볼게요.' })
  h.push({ type: 'tool_start', tool: 'request_human_input', input: { question } })
  h.push({ type: 'done', content: JSON.stringify({ type: 'human_input_required', question, context: '드라이브에서 「교육」 자료를 찾지 못했어요.', options: ['공개 자료로 만들어 줘', '여기서 멈춰'], multi_select: false, run_state: { ...RS(conv, question), extra_field: 'not kept' } }) })
  h.end()
}
const answer = (h, text) => { h.push({ type: 'token', content: text }); h.push({ type: 'done', content: text }); h.end() }
// a turn of the person's: its stream (the n-th since n0) and its answer
async function turn(tid, text, extra = {}) {
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text, ...extra })
  return { p, h: await nth(n0 + 1) }
}

test('HR-I-01 같은 대화로 가는 답은 run_state 와 쓴 말을 보내고, 물었던 턴의 계획을 이어 간다', { skip: !up }, async () => {
  const C = `hr-a-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '드라이브의 교육 자료로 보고서를 만들어 줘')
  assert.equal(t1.h.via, 'router', 'no question waits yet: the router\'s own stream')
  assert.equal(t1.h.body.metadata.run_state, undefined)
  asks(t1.h, C)
  const m1 = await t1.p
  assert.equal(m1.content.plan.state, 'asked')
  assert.deepEqual(m1.content.ask.run_state, RS(C, Q), 'only the fields deepagents needs')
  assert.equal(m1.content.ask.conv, C)
  assert.equal(m1.content.ask.request, '드라이브의 교육 자료로 보고서를 만들어 줘')
  const notice = await until(async () => (await notices()).find((n) => n.url.endsWith(`/${m1.id}`)))
  assert.equal(notice?.checked, false, 'the question\'s Home card waits')

  const r0 = routes.length
  const t2 = await turn(tid, '공개 자료로 만들어 줘')
  assert.equal(routes.length, r0 + 1, 'the router was asked first')
  assert.equal(t2.h.via, 'agent', 'straight to the agent')
  assert.equal(t2.h.body.conversation_id, C)
  assert.deepEqual(t2.h.body.metadata.run_state, RS(C, Q))
  assert.equal(t2.h.body.metadata.human_response_answer, '공개 자료로 만들어 줘')
  assert.ok(!String(t2.h.body.message).includes('[계획]'), 'no plan block for the short answer')
  assert.equal(t2.h.body.metadata.auto_route, undefined)
  answer(t2.h, '공개 자료로 보고서를 만들었어요.')
  const m2 = await t2.p
  assert.equal(m2.content.text, '공개 자료로 보고서를 만들었어요.')
  assert.equal(m2.content.resumes, m1.id)
  assert.equal(m2.content.ask, undefined)
  assert.equal(m2.content.plan.understood, m1.content.plan.understood, 'the asked turn\'s plan goes on')
  assert.equal(m2.content.plan.resumed, true)
  assert.equal(m2.content.conv, C)
  // the question is answered: its Home card and notice are checked off, the card says so (its reply buttons go) and is not resumed again
  assert.equal((await notices()).find((n) => n.url.endsWith(`/${m1.id}`))?.checked, true)
  const [card] = await q('select content from pro_messages where id=$1', [m1.id])
  const [said2] = await q(`select id::text as id from pro_messages where thread_id=$1 and role='user' and content->>'text'=$2`, [tid, '공개 자료로 만들어 줘'])
  assert.equal(card.content.ask.answered, said2.id)
  // the guard judged the resumed turn against what was first asked, the question and the answer
  const g = await until(() => llm.guard.find((x) => x.final && x.user.includes('the person answered: "공개 자료로 만들어 줘"')))
  assert.ok(g, 'the end check read the question and the answer')
  assert.match(g.user, /The person's request:\n드라이브의 교육 자료로 보고서를 만들어 줘/)
  const settled = await until(async () => (await q('select content from pro_messages where id=$1', [m2.id]))[0].content.plan.checking ? null : (await q('select content from pro_messages where id=$1', [m2.id]))[0])
  assert.deepEqual(settled.content.plan.steps.map((s) => s.state), ['done', 'done'])

  // HR-I-02 — the conversation's last agent word is that answer now: the next message is not an answer (and the router is not asked first)
  const r1 = routes.length
  const t3 = await turn(tid, '표로도 정리해 줘')
  assert.equal(routes.length, r1, 'no question waits: not routed first')
  assert.equal(t3.h.via, 'router')
  assert.equal(t3.h.body.metadata.run_state, undefined)
  assert.equal(t3.h.body.metadata.human_response_answer, undefined)
  assert.ok(String(t3.h.body.message).includes('[계획]'), 'an ordinary turn has its plan block')
  answer(t3.h, '표로 정리했어요.')
  await t3.p
})

test('HR-I-03 다른 대화로 라우팅된 메시지는 이어 가지 않고, 물은 대화로 가는 메시지는 이어 간다', { skip: !up }, async () => {
  const C = `hr-b-${stamp}`, D = `hr-c-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  asks(t1.h, C)
  const m1 = await t1.p
  routeTo = (m) => (m.includes('날씨') ? D : C)
  const t2 = await turn(tid, '내일 서울 날씨 알려 줘')
  assert.equal(t2.h.via, 'agent')
  assert.equal(t2.h.body.conversation_id, D)
  assert.equal(t2.h.body.metadata.run_state, undefined)
  assert.equal(t2.h.body.metadata.human_response_answer, undefined)
  assert.ok(String(t2.h.body.message).includes('[계획]'))
  answer(t2.h, '내일 서울은 맑아요.')
  const m2 = await t2.p
  assert.equal(m2.content.resumes, undefined)
  // the question in C still waits: a message the router sends there answers it
  const t3 = await turn(tid, '공개 자료로 해 줘')
  assert.equal(t3.h.body.conversation_id, C)
  assert.equal(t3.h.body.metadata.human_response_answer, '공개 자료로 해 줘')
  answer(t3.h, '만들었어요.')
  assert.equal((await t3.p).content.resumes, m1.id)
})

test('HR-I-04 지킴이가 멈추고 물은 질문은 이어 가지 않는다', { skip: !up }, async () => {
  const C = `hr-d-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '드라이브에서 「교육」 자료를 찾아서 커리큘럼을 만들어 줘')
  t1.h.push({ type: 'tool_start', tool: 'drive_search', input: { query: '교육' } })
  t1.h.push({ type: 'tool_end', tool: 'drive_search', output: '[]' })
  t1.h.push({ type: 'token', content: '드라이브에서 찾지 못했어요. 공개 자료로 만들게요.' })
  t1.h.push({ type: 'tool_start', tool: 'fetch_url', input: { url: 'https://example.com/public' } })
  // (the guard reads the note and stops the run: deepagents' /chat/stop ends this stream)
  const m1 = await t1.p
  assert.equal(m1.content.guard?.stopped, true, JSON.stringify(m1.content).slice(0, 300))
  assert.equal(m1.content.ask.question, OFF.question)
  assert.equal(m1.content.ask.run_state, undefined, 'no run waits on the guard\'s question')
  // typed in the composer: an ordinary message (the router\'s own stream — no question waits)
  const r0 = routes.length
  const t2 = await turn(tid, '자료 위치를 알려 줄게요')
  assert.equal(routes.length, r0)
  assert.equal(t2.h.body.metadata.run_state, undefined)
  assert.equal(t2.h.body.metadata.human_response_answer, undefined)
  answer(t2.h, '알려 주시면 그 자료로 할게요.')
  await t2.p
  // from the card's own reply button: the same
  const t3 = await turn(tid, '여기서 멈춰', { answers: m1.id })
  assert.equal(t3.h.body.metadata.run_state, undefined)
  assert.equal(t3.h.body.metadata.human_response_answer, undefined)
  answer(t3.h, '멈출게요.')
  assert.equal((await t3.p).content.resumes, undefined)
})

test('HR-I-05 답 단추: 채팅이 다른 대화에 있어도 물은 대화로 이어 가고, 지난 카드는 평소처럼', { skip: !up }, async () => {
  const C = `hr-e-${stamp}`, D = `hr-f-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  asks(t1.h, C)
  const m1 = await t1.p
  routeTo = D
  const t2 = await turn(tid, '회의실 예약 현황 알려 줘')
  assert.equal(t2.h.body.conversation_id, D)
  answer(t2.h, '오늘 오후 3시가 비어 있어요.')
  await t2.p
  assert.equal((await q('select conversation_id from pro_threads where id=$1', [tid]))[0].conversation_id, D, 'the chat stands in the other conversation')
  // the card's reply button: straight to the conversation that asked, the router not asked
  const r0 = routes.length
  const t3 = await turn(tid, '공개 자료로 만들어 줘', { answers: m1.id })
  assert.equal(routes.length, r0, 'not routed')
  assert.equal(t3.h.via, 'agent')
  assert.equal(t3.h.body.conversation_id, C)
  assert.deepEqual(t3.h.body.metadata.run_state, RS(C, Q))
  assert.equal(t3.h.body.metadata.human_response_answer, '공개 자료로 만들어 줘')
  answer(t3.h, '공개 자료로 만들었어요.')
  const m3 = await t3.p
  assert.equal(m3.content.resumes, m1.id)
  // the same card again: it no longer waits — the message goes the usual way (routed, no run_state)
  routeTo = C
  const t4 = await turn(tid, '여기서 멈춰', { answers: m1.id })
  assert.equal(t4.h.via, 'router')
  assert.equal(t4.h.body.metadata.run_state, undefined)
  answer(t4.h, '알겠어요.')
  assert.equal((await t4.p).content.resumes, undefined)
})

test('HR-I-06 라우터가 닿지 않으면 채팅이 서 있는 대화라도 이어 가지 않고, 그 대화의 보기에서 보낸 메시지는 이어 간다', { skip: !up }, async () => {
  const C = `hr-g-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  asks(t1.h, C)
  await t1.p
  assert.equal((await q('select conversation_id from pro_threads where id=$1', [tid]))[0].conversation_id, C)
  routeTo = 'down'
  // typed in the whole chat: the router cannot say where it goes — it goes on to the chat's conversation as before, as a message of its own
  const t2 = await turn(tid, '공개 자료로 만들어 줘')
  assert.equal(t2.h.via, 'agent')
  assert.equal(t2.h.body.conversation_id, C)
  assert.equal(t2.h.body.metadata.run_state, undefined)
  assert.equal(t2.h.body.metadata.human_response_answer, undefined)
  // (the agent asks again there)
  asks(t2.h, C, '공개 자료는 어디 것을 쓸까요?')
  const m2 = await t2.p
  assert.equal(m2.content.resumes, undefined)
  // from that conversation's own view (the page names it): it goes there — the answer resumes the question
  const t3 = await turn(tid, '정부 공개 자료로 해 줘', { conversation: { id: C, title: '보고서' } })
  assert.equal(t3.h.via, 'agent')
  assert.equal(t3.h.body.conversation_id, C)
  assert.deepEqual(t3.h.body.metadata.run_state, RS(C, '공개 자료는 어디 것을 쓸까요?'))
  assert.equal(t3.h.body.metadata.human_response_answer, '정부 공개 자료로 해 줘')
  answer(t3.h, '만들었어요.')
  assert.equal((await t3.p).content.resumes, m2.id)
})

test('HR-I-07 지난 카드의 답 단추는, 그 대화에 더 새 질문이 기다려도 아무것도 이어 가지 않는다', { skip: !up }, async () => {
  const C = `hr-h-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  asks(t1.h, C)
  const m1 = await t1.p
  // answered from its button: the run goes on — and asks a second question
  const t2 = await turn(tid, '공개 자료로 만들어 줘', { answers: m1.id })
  assert.equal(t2.h.body.metadata.human_response_answer, '공개 자료로 만들어 줘')
  asks(t2.h, C, '몇 쪽으로 만들까요?')
  const m2 = await t2.p
  assert.equal(m2.content.resumes, m1.id)
  // the first card's other button (a page that still showed it): stale — it goes as a message of its own, never as the second one's answer
  const r0 = routes.length
  const t3 = await turn(tid, '여기서 멈춰', { answers: m1.id })
  assert.equal(routes.length, r0, 'not even routed first for a question')
  assert.equal(t3.h.via, 'router')
  assert.equal(t3.h.body.metadata.run_state, undefined)
  assert.equal(t3.h.body.metadata.human_response_answer, undefined)
  answer(t3.h, '알겠어요.')
  assert.equal((await t3.p).content.resumes, undefined)
})

test('HR-I-08 질문이 나오기 전에 쓴 메시지는(묻는 턴 뒤에 줄 섬) 그 질문의 답이 아니다', { skip: !up }, async () => {
  const C = `hr-i-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  t1.h.push({ type: 'token', content: '찾아보는 중이에요.' })
  // written while that turn still runs: it waits its turn behind it in the same conversation
  const n0 = streams.length
  const pB = runTurn({ user, session, threadId: tid, text: '표지는 파란색으로 해 줘' })
  await until(async () => (await q(`select 1 from pro_messages where thread_id=$1 and role='user' and content->>'text'=$2 and (content ? 'queued')`, [tid, '표지는 파란색으로 해 줘'])).length)
  assert.equal(streams.length, n0, 'it waits')
  // …then the running turn asks
  asks(t1.h, C)
  await t1.p
  const hB = await nth(n0 + 1)
  assert.equal(hB.body.conversation_id, C)
  assert.equal(hB.body.metadata.run_state, undefined, 'written before the question: not its answer')
  assert.equal(hB.body.metadata.human_response_answer, undefined)
  answer(hB, '파란색으로 할게요.')
  assert.equal((await pB).content.resumes, undefined)
})

test('HR-I-09 습관 턴은 이어 가지 않는다', { skip: !up }, async () => {
  const C = `hr-j-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  asks(t1.h, C)
  await t1.p
  // a habit's step run for the person (routes/followups.js: runTurn with habitId, fresh) — not their answer
  const r0 = routes.length
  const t2 = await turn(tid, '보고서를 메일로 보내 줘', { habitId: crypto.randomUUID(), fresh: true })
  assert.equal(routes.length, r0)
  assert.equal(t2.h.body.metadata.run_state, undefined)
  assert.equal(t2.h.body.metadata.human_response_answer, undefined)
  answer(t2.h, '보냈어요.')
  assert.equal((await t2.p).content.resumes, undefined)
})

test('HR-I-10 오래된 질문은 이어 가지 않고, 라우터에 먼저 묻지도 않는다', { skip: !up }, async () => {
  const HR = await import('../lib/hitlResume.js')
  const C = `hr-k-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  asks(t1.h, C)
  await t1.p
  // the question was asked 25 hours ago
  await q(`update pro_messages set created_at = created_at - interval '25 hours' where thread_id=$1`, [tid])
  const [probe] = await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text','{"text":"probe"}') returning id::text as id`, [tid])
  assert.equal(await HR.anyWaiting(tid, { except: probe.id, by: user.id }), false, 'past the default 24 hours')
  process.env.PRO_HITL_RESUME_HOURS = '48'
  assert.equal(await HR.anyWaiting(tid, { except: probe.id, by: user.id }), true, 'the bound is what keeps it — 48 hours here')
  delete process.env.PRO_HITL_RESUME_HOURS
  await q('delete from pro_messages where id=$1', [probe.id])
  const r0 = routes.length
  const t2 = await turn(tid, '공개 자료로 만들어 줘', { conversation: { id: C, title: '보고서' } })
  assert.equal(routes.length, r0)
  assert.equal(t2.h.body.conversation_id, C)
  assert.equal(t2.h.body.metadata.run_state, undefined)
  assert.equal(t2.h.body.metadata.human_response_answer, undefined)
  answer(t2.h, '만들었어요.')
  assert.equal((await t2.p).content.resumes, undefined)
})

test('HR-I-11 화면 맥락이 붙은 메시지는 이어 가지 않는다', { skip: !up }, async () => {
  const C = `hr-l-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  asks(t1.h, C)
  await t1.p
  // from that conversation's view, with the page's context (an instance page sends its own — src/views/MainView.vue instanceContext)
  const t2 = await turn(tid, '공개 자료로 만들어 줘', { conversation: { id: C, title: '보고서' }, context: '(지금 보고 있는 인스턴스: 교육 보고서 작성 · 2단계 「자료 정리」)' })
  assert.equal(t2.h.body.conversation_id, C)
  assert.equal(t2.h.body.metadata.run_state, undefined)
  assert.equal(t2.h.body.metadata.human_response_answer, undefined)
  assert.ok(String(t2.h.body.message).includes('교육 보고서 작성 · 2단계'), 'the page\'s context reaches the agent')
  answer(t2.h, '만들었어요.')
  assert.equal((await t2.p).content.resumes, undefined)
})

test('HR-I-12 프로젝트: 하위 주제를 고르지 못해 그냥 간 메시지는 이어 가지 않고, 하위 주제 보기 · 라우터가 고른 메시지는 이어 간다', { skip: !up }, async () => {
  const P = `hr-m-${stamp}`
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','교육 보고서 프로젝트') returning id`, [user.id])
  threads.push(t.id)
  const tid = t.id
  routeTo = { conv: P, action: 'new' }
  const t1 = await turn(tid, '교육 자료로 보고서 만들어 줘')
  assert.equal(t1.h.body.conversation_id, P, 'the router picked the sub-topic')
  asks(t1.h, P)
  await t1.p
  assert.equal((await q('select conversation_id from pro_threads where id=$1', [tid]))[0].conversation_id, P)
  // the router cannot pick a sub-topic: the message goes to the project's own conversation (the one that asked) — as a message of its own
  routeTo = 'down'
  const t2 = await turn(tid, '공개 자료로 만들어 줘')
  assert.equal(t2.h.body.conversation_id, P)
  assert.equal(t2.h.body.metadata.run_state, undefined)
  assert.equal(t2.h.body.metadata.human_response_answer, undefined)
  asks(t2.h, P, '공개 자료는 어디 것을 쓸까요?')
  const m2 = await t2.p
  assert.equal(m2.content.resumes, undefined)
  // from the sub-topic's own view (the page names it): it answers the question there
  const t3 = await turn(tid, '정부 공개 자료로 해 줘', { conversation: { id: P, title: '교육 보고서' } })
  assert.equal(t3.h.body.conversation_id, P)
  assert.deepEqual(t3.h.body.metadata.run_state, RS(P, '공개 자료는 어디 것을 쓸까요?'))
  assert.equal(t3.h.body.metadata.human_response_answer, '정부 공개 자료로 해 줘')
  asks(t3.h, P, '몇 쪽으로 만들까요?')
  const m3 = await t3.p
  assert.equal(m3.content.resumes, m2.id)
  // (a question asked again keeps the request that started this run — the message t2 went as one of its own — and the answers so far)
  assert.equal(m3.content.ask.request, '공개 자료로 만들어 줘')
  assert.deepEqual(m3.content.ask.qa, [{ q: '공개 자료는 어디 것을 쓸까요?', a: '정부 공개 자료로 해 줘' }])
  // the router picks that sub-topic: the typed answer resumes it
  routeTo = { conv: P, action: 'continue' }
  const t4 = await turn(tid, '열 쪽으로')
  assert.equal(t4.h.body.conversation_id, P)
  assert.equal(t4.h.body.metadata.human_response_answer, '열 쪽으로')
  answer(t4.h, '열 쪽으로 만들었어요.')
  assert.equal((await t4.p).content.resumes, m3.id)
  const g = await until(() => llm.guard.find((x) => x.user.includes('the person answered: "열 쪽으로"')))
  assert.ok(g, 'the guard read the latest answer')
  assert.match(g.user, /answered: "정부 공개 자료로 해 줘"/, '…and the earlier one')
})

test('HR-I-13 제 대화(예약 실행): 질문 뒤에 들어온 것이 있으면 이어 가지 않고, 질문 전의 것은 막지 않는다', { skip: !up }, async () => {
  const C = `hr-n-${stamp}`
  routeTo = C
  const tid = await chatThread()
  const t1 = await turn(tid, '매일 아침 교육 자료 보고서 만들어 줘')
  asks(t1.h, C)
  await t1.p
  // the conversation is a scheduled task's own (lib/ownConversations.js), and a run's result came into it after the question
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,kind,turns,updated_at) values ($1,$2,$3,'아침 보고서','',  'schedule',1,now())
           on conflict (tenant_id,user_id,conversation_id) do update set kind='schedule'`, [config.tenantId, user.id, C])
  // (a file the run left there — not a word of the agent's on that conversation: only this check keeps the answer from resuming)
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','file',$2)`, [tid, { name: '오늘 자료.pdf', context: { conversationId: C, action: 'aside', kind: 'schedule' } }])
  const t2 = await turn(tid, '공개 자료로 만들어 줘', { conversation: { id: C, title: '아침 보고서' } })
  assert.equal(t2.h.body.conversation_id, C)
  assert.equal(t2.h.body.metadata.run_state, undefined, 'something came in since the question')
  assert.ok(String(t2.h.body.message).includes('오늘 자료.pdf'), 'it goes before the words, as before')
  asks(t2.h, C, '몇 쪽으로 만들까요?')
  const m2 = await t2.p
  // nothing new since this question: the older result does not keep the answer from resuming it
  const t3 = await turn(tid, '열 쪽으로', { conversation: { id: C, title: '아침 보고서' } })
  assert.equal(t3.h.body.conversation_id, C)
  assert.equal(t3.h.body.metadata.human_response_answer, '열 쪽으로')
  answer(t3.h, '만들었어요.')
  assert.equal((await t3.p).content.resumes, m2.id)
})

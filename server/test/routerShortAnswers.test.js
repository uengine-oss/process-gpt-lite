// 인사 · 짧은 질문은 앞단 라우터가 바로 답하고 딥에이전트로 넘기지 않는다 (change router-short-answers — lib/agent.js reply · routeTurn,
// lib/turnPlan.js answeredHere · talk). 2026-12-12 휴대폰 캡처: 「안녕?」에 딥에이전트 계획 카드(「인사에 짧게 답하기 · 원하는 작업이 무엇인지
// 확인하기」)와 7초. 사용자: 「짧은 이러한 질문에는 기본 라우터에서 간단히 답하고 끝내도됨. 딥에이전트까지 갈게 아닌」.
// 가짜 OpenAI 형식 서버로 — 실제 모델 없이(짧은 대화인지는 모델이 읽는다: 그 판정은 eval/shortAnswers/live.mjs 가 실제 모델로 잰다):
//   RSA-U-01 reply 를 주는 때: 그 사람이 직접 친 말, 넘긴 것(파일 · 페이지 맥락 · 가리킨 자료) 없음 — 지어낸 말 · 습관 · 되돌림 · 루틴 · 다시
//            보내기 · 카드 선택은 아님
//   RSA-U-02 라우터: reply 를 줄 때만 reply 도구(인자 answer 하나)와 시스템 한 줄, 파일이 있으면 없음, 다른 도구는 그대로, 영어 화면은 영어
//   RSA-U-03 라우터가 reply 를 부르면 그 답을 그대로 돌려준다, 방의 최근 대화 · 프로젝트 원칙도 함께 읽는다
//   RSA-U-04 앞단 계획의 talk: true 일 때만(형식 읽기), 계획 호출이 talk 를 묻는다
//   RSA-U-05 talk 계획은 처리 주체가 정해질 때까지 보이지 않음 — 에이전트로 가면 그때 보이고, 라우터가 답하면 끝까지 안 보임(스냅샷도)
//   RSA-U-06 answeredHere: 계획 없음(none) · 「바로 답」, 늦게 온 계획은 보이지 않고 답에 남지 않음, 앞단 호출은 멈춤
//   cd server && node --test test/routerShortAnswers.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

// ---- a fake OpenAI-style server: each test says how it answers (respond(body) → {delay, status, content, tool_calls}) ----
const calls = []
let respond = () => ({ content: '{}' })
const server = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d })
  req.on('end', async () => {
    const b = JSON.parse(raw || '{}')
    calls.push({ model: b.model, body: b, at: Date.now() })
    const r = (await respond(b)) || {}
    let closed = false
    res.on('close', () => { closed = true })
    if (r.delay) await new Promise((ok) => setTimeout(ok, r.delay))
    if (closed) return
    if (r.status && r.status !== 200) { res.writeHead(r.status, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'boom' } })) }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: r.content ?? null, ...(r.tool_calls ? { tool_calls: r.tool_calls } : {}) }, finish_reason: 'stop' }] }))
  })
})
const planJson = (o = {}) => JSON.stringify({ understood: '인사를 받았어요.', steps: ['인사에 짧게 답하기', '원하는 작업 확인하기'], tier: 'light', certainty: 'sure', ...o })
const replyCall = (answer, kind = 'greeting') => ({ tool_calls: [{ id: 'c1', type: 'function', function: { name: 'reply', arguments: JSON.stringify({ kind, answer }) } }] })

let TP, A, T, lang, bus
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${server.address().port}/v1`
  process.env.PRO_LLM_API_KEY = 'test'
  process.env.PRO_LLM_FAST_MODEL = 'fast-m'
  process.env.PRO_LLM_FRONT_MODEL = 'front-m'
  process.env.PRO_LLM_KEYS = 'off'
  // (the router's hints read the database and the catalogue: not what these tests are about)
  process.env.PRO_ROUTER_HINT_MS = '200'
  process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'
  TP = await import('../lib/turnPlan.js')
  A = await import('../lib/agent.js')
  T = await import('../lib/turns.js')
  lang = await import('../lib/lang.js')
  bus = await import('../lib/bus.js')
})
after(async () => {
  server.close()
  const { pool } = await import('../lib/supa.js')
  await pool.end().catch(() => {})
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

const user = { id: '00000000-0000-0000-0000-0000000000ab', name: '윤가람' }
const session = { access_token: 'test' }
const toolNames = (body) => (body.tools || []).map((t) => t.function.name)
const events = (lines) => lines.map((l) => ({ type: /^event: (.*)$/m.exec(l)[1], data: JSON.parse(/^data: (.*)$/m.exec(l)[1]) }))

test('RSA-U-01 reply 를 주는 때 — 그 사람이 직접 친 말이고 함께 넘긴 것이 없을 때만, PRO_ROUTER_REPLY=off 면 없음', () => {
  const own = { store: { typed: '안녕?' } }
  assert.equal(A.replyOffered(own), true)
  assert.equal(A.replyOffered({ store: { typed: '' } }), false, 'files or references alone: no words of their own')
  assert.equal(A.replyOffered({ store: { typed: '   ' } }), false)
  assert.equal(A.replyOffered({}), false, 'no turn store')
  assert.equal(A.replyOffered({ ...own, files: 1 }), false, 'a file handed over is material to read')
  assert.equal(A.replyOffered({ ...own, context: '(이 단계의 입력: …)' }), false, 'page context or pointed-at material')
  for (const [k, v] of [['composed', true], ['habitId', 'h1'], ['handback', { taskId: 't' }], ['again', true], ['auto', true], ['accepted', true]]) {
    assert.equal(A.replyOffered({ store: { ...own.store, [k]: v } }), false, k)
  }
  assert.equal(A.replyOffered({ ...own, on: false }), false, 'PRO_ROUTER_REPLY=off')
  // routerToolOffered: reply only with the flag; the other tools as they were
  const reply = { function: { name: 'reply' } }
  assert.equal(A.routerToolOffered({ reply: true })(reply), true)
  assert.equal(A.routerToolOffered({})(reply), false)
  assert.equal(A.routerToolOffered({ reply: true })({ function: { name: 'browser_task' } }), true)
  assert.equal(A.routerToolOffered({ reply: true })({ function: { name: 'my_pc' } }), false, 'my_pc still needs the PC line')
})

test('RSA-U-02 라우터: reply 를 줄 때만 reply 도구 · 시스템 한 줄 — 파일이 있으면 없음, 다른 도구는 그대로, 영어 화면은 영어', async () => {
  respond = () => ({ content: 'DELEGATE' })
  const hist = [{ role: 'user', content: '안녕?' }]
  let n0 = calls.length
  await A.routeTurn({ user, session, hist, now: 'now', reply: true })
  const on = calls[n0].body
  assert.ok(toolNames(on).includes('reply'))
  const tool = on.tools.find((t) => t.function.name === 'reply')
  // (change router-work-to-agent: the kind comes first, then the answer)
  assert.deepEqual(Object.keys(tool.function.parameters.properties), ['kind', 'answer'])
  assert.deepEqual(tool.function.parameters.required, ['kind', 'answer'])
  assert.match(tool.function.description, /anything you are unsure of\./)
  assert.match(tool.function.parameters.properties.answer.description, /해요체/)
  const sys = on.messages[0].content
  assert.match(sys, /DELEGATE 대신 reply 로 짧게 답해/)
  assert.match(sys, /확실하지 않으면 DELEGATE/)
  // not offered: no tool, no line — and the rest of the router's call is what it was
  n0 = calls.length
  await A.routeTurn({ user, session, hist, now: 'now' })
  const off = calls[n0].body
  assert.ok(!toolNames(off).includes('reply'), 'the default: no reply')
  assert.doesNotMatch(off.messages[0].content, /reply/)
  assert.deepEqual(toolNames(on).filter((n) => n !== 'reply'), toolNames(off), 'the other tools as they were')
  assert.equal(on.messages[0].content.replace(/\n단, 아무 일도 시키지 않는 대화[^\n]*$/, ''), off.messages[0].content, 'the system message only gains the line')
  // files with the message: no reply even when asked for
  n0 = calls.length
  await A.routeTurn({ user, session, hist, now: 'now', reply: true, attachments: 1 })
  assert.ok(!toolNames(calls[n0].body).includes('reply'), 'a message with files is never answered here')
  // English mode: the line and the answer's description in English
  n0 = calls.length
  await lang.withLang('en', () => A.routeTurn({ user, session, hist: [{ role: 'user', content: 'hi there' }], now: 'now', reply: true }))
  const en = calls[n0].body
  assert.match(en.messages[0].content, /answer it with reply instead of DELEGATE/)
  assert.doesNotMatch(en.messages[0].content, /DELEGATE 대신 reply/, 'not the Korean line')
  const enTool = en.tools.find((t) => t.function.name === 'reply')
  assert.match(enTool.function.parameters.properties.answer.description, /in English/)
})

test('RSA-U-03 라우터가 reply 를 부르면 그 답을 그대로 — 방의 최근 대화 · 프로젝트 원칙도 함께 읽는다', async () => {
  respond = () => replyCall('안녕하세요! 무엇을 도와드릴까요?')
  const hist = [
    { role: 'user', content: '가나정밀 견적서 초안 만들어 줘' },
    { role: 'assistant', content: '가나정밀 견적서 초안을 만들었어요. 단가는 지난 분기 기준이에요.' },
    { role: 'user', content: '고마워!' },
  ]
  const plan = '[프로젝트 원칙(계획)] 견적은 늘 부가세 별도로 적는다.'
  const n0 = calls.length
  const r = await A.routeTurn({ user, session, hist, now: 'now', reply: true, plan, inProject: true })
  assert.equal(r.call.function.name, 'reply')
  assert.deepEqual(r.args, { kind: 'greeting', answer: '안녕하세요! 무엇을 도와드릴까요?' })
  const sent = calls[n0].body.messages
  const said = sent.map((m) => String(m.content))
  assert.ok(said.includes(hist[1].content), 'the last answer in the room')
  assert.ok(said.includes(plan), "the project's principles")
  assert.equal(said.at(-1), '고마워!', 'the message now last')
})

test('RSA-U-04 앞단 계획의 talk — true 일 때만, 계획 호출이 talk 를 묻는다', async () => {
  assert.equal(TP.readPlan(planJson({ talk: true })).talk, true)
  for (const v of [false, 'true', 1, null, undefined]) assert.equal(TP.readPlan(planJson({ talk: v })).talk, undefined, String(v))
  const [sys] = TP.frontMessages({ text: '안녕?' })
  assert.match(sys.content, /"talk": true\|false/)
  // (change router-quick-knowledge-answers: a question answered from what is known or from this room's materials waits too)
  assert.match(sys.content, /- talk: true only when the message can be answered right here with nothing to be done — a greeting, thanks, small talk/)
  assert.match(sys.content, /a question answered from what is known \(explaining a concept, comparing things, an opinion on which is better/)
  assert.match(sys.content, /false when the person wants research, a report, sources, a file, a check outside or several steps/)
  respond = () => ({ content: planJson({ talk: true }) })
  const p = await TP.frontPlan({ text: '안녕?' })
  assert.equal(p.talk, true)
})

// a turn with its view, the bus lines it sent (seen) and its plan once the front call is done
async function viewed(text, tag) {
  const seen = []
  const userId = `u-rsa-${tag}-${Date.now()}`
  const off = bus.subscribe(userId, { write: (line) => seen.push(line) })
  const turn = T.enqueue({ userId, threadId: `00000000-0000-0000-0000-0000000000${tag}` })
  const v = TP.begin({ turn, userId, threadId: turn.threadId, msgId: `m-${tag}`, text })
  return { seen, off, turn, v, userId }
}

test('RSA-U-05 talk 계획은 처리 주체가 정해질 때까지 보이지 않는다 — 에이전트로 가면 그때, 라우터가 답하면 끝까지 안 보임', async () => {
  respond = () => ({ content: planJson({ talk: true }) })
  // (a) handed to the agent: shown with the handler line, then
  const a = await viewed('안녕? 근데 오늘 회의록 정리해 줘', 'c1')
  await a.v.ready
  assert.ok(!events(a.seen).some((e) => e.type === 'turn.plan'), 'held while no handler')
  const snap = TP.snapshot(a.userId, a.turn.threadId)[0]
  assert.equal(snap.planState, 'reading')
  assert.equal(snap.plan, null)
  TP.handler(a.turn, { kind: 'agent', label: '에이전트' })
  const shown = events(a.seen).filter((e) => e.type === 'turn.plan')
  assert.equal(shown.length, 1)
  assert.equal(shown[0].data.handler.label, '에이전트')
  assert.deepEqual(shown[0].data.steps.map((s) => s.text), ['인사에 짧게 답하기', '원하는 작업 확인하기'])
  assert.equal(TP.snapshot(a.userId, a.turn.threadId)[0].planState, 'planned')
  a.off(); TP.end(a.turn, 'done'); a.turn.finish()
  // (b) a plan that is not talk: shown at once, as before
  respond = () => ({ content: planJson({ talk: false, understood: '링크의 글을 요약해 드릴게요.' }) })
  const b = await viewed('https://example.com/a', 'c2')
  await b.v.ready
  assert.equal(events(b.seen).filter((e) => e.type === 'turn.plan').length, 1, 'not held')
  b.off(); TP.end(b.turn, 'done'); b.turn.finish()
  // (c) the router answered it itself: the held plan never shows, the card gets none with 「바로 답」
  respond = () => ({ content: planJson({ talk: true }) })
  const c = await viewed('안녕?', 'c3')
  await c.v.ready
  TP.answeredHere(c.turn, { kind: 'reply', label: '바로 답' })
  TP.handler(c.turn, { kind: 'reply', label: '바로 답' })
  const plans = events(c.seen).filter((e) => e.type === 'turn.plan')
  assert.equal(plans.length, 1)
  assert.equal(plans[0].data.none, true)
  assert.equal(plans[0].data.handler.label, '바로 답')
  assert.equal(TP.snapshot(c.userId, c.turn.threadId)[0].plan, null)
  assert.deepEqual(TP.saved(c.turn, 'done'), {}, 'the answer keeps no plan')
  c.off(); TP.end(c.turn, 'done'); c.turn.finish()
})

test('RSA-U-06 answeredHere: 계획 없음 · 앞단 호출은 멈추고, 늦게 온 계획은 보이지 않으며 답에 남지 않는다', async () => {
  // the front call is slow (still running when the router answers)
  respond = (b) => (String(b.messages?.[0]?.content || '').includes('what you understood') ? { delay: 1500, content: planJson({ talk: false }) } : { content: 'DELEGATE' })
  const n0 = calls.length
  const d = await viewed('고마워!', 'c4')
  // (once the front call is out: the room's history and task cards are read first)
  for (let i = 0; i < 200 && !calls.slice(n0).some((c) => String(c.body.messages?.[0]?.content || '').includes('what you understood')); i++) await new Promise((r) => setTimeout(r, 25))
  const t0 = Date.now()
  TP.answeredHere(d.turn, { kind: 'reply', label: '바로 답' })
  const plan = await d.v.ready
  assert.ok(Date.now() - t0 < 1000, 'the front call is aborted, not waited for')
  assert.equal(plan, null)
  const plans = events(d.seen).filter((e) => e.type === 'turn.plan')
  assert.deepEqual(plans.map((e) => !!e.data.none), [true], 'only the none')
  assert.deepEqual(TP.saved(d.turn, 'done'), {})
  assert.equal(await TP.planBlock(d.turn), '')
  d.off(); TP.end(d.turn, 'done'); d.turn.finish()
  // English mode: the same, the handler line as given
  const e = await lang.withLang('en', async () => { const x = await viewed('thanks!', 'c5'); TP.answeredHere(x.turn, { kind: 'reply', label: 'Answered here' }); return x })
  assert.equal(events(e.seen).find((x) => x.type === 'turn.plan').data.handler.label, 'Answered here')
  e.off(); TP.end(e.turn, 'done'); e.turn.finish()
  // a turn already over: nothing
  TP.answeredHere(d.turn, { kind: 'reply', label: '바로 답' })
  TP.answeredHere(null, { kind: 'reply' })
})

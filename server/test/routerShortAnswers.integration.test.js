// 인사 · 짧은 질문은 앞단 라우터가 바로 답하고 딥에이전트로 넘기지 않는다 — 채팅 턴(lib/agent.js runTurn)이 실제 DB 위에서, 앞단 계획 ·
// 라우터 모델 · 판정 · deepagents 는 대역(change router-short-answers). 짧은 대화인지는 대역 라우터가 정해 준다 — 여기서 보는 것은 그 다음:
//   RSA-I-01 라우터가 reply 로 답한 「안녕?」: 그 답 한 줄(content.front)로 끝 — 에이전트를 부르지 않고, 계획 카드는 「바로 답」만(먼저 온 앞단
//            계획도 보이지 않음), 답에 계획이 남지 않는다
//   RSA-I-02 일을 시키는 짧은 말(「이거 PDF 로」): 라우터가 DELEGATE → 에이전트가 맡고 계획이 「에이전트」와 함께 보인다
//   RSA-I-03 앞단 계획이 talk 로 읽었지만 라우터가 DELEGATE: 계획은 처리 주체가 정해질 때 「에이전트」와 함께 보이고 에이전트가 맡는다
//   RSA-I-04 프로젝트 방: 라우터가 최근 대화 · 프로젝트 원칙과 함께 읽고 답한다(reply 가 주어짐), 답은 방에 남는다
//   RSA-I-05 라우터가 빈 답으로 reply 를 부르면 에이전트가 맡는다(빈 말풍선 없음)
//   RSA-I-06 라우터가 늦거나 오류면 지금처럼 에이전트(애매하면 에이전트)
//   RSA-I-07 영어 화면: 답은 라우터의 영어 답, 처리 주체 「Answered here」
// 데이터베이스(supabase-db)가 없으면 건너뜀. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. 사람 · 회사는 지어낸 것(윤가람 · 가나정밀).
//   cd server && node --test --test-concurrency=1 test/routerShortAnswers.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import crypto from 'node:crypto'

// ---- the stand-in front plan, router model and judge (one server), set before config.js reads the environment ----
const routerAsked = [] // {text, body} the router model was asked about
const routerAnswer = new Map() // the message → { answer } (reply) · { status } · { delayMs } · nothing (DELEGATE)
const talkOf = new Map() // the message → the front plan's talk
const lastUser = (b) => String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const json = (res, o, status = 200) => { if (res.writableEnded) return; res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
const message = (res, m) => json(res, { choices: [{ message: { role: 'assistant', ...m }, finish_reason: 'stop' }] })
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  // (the second reading of 「only conversation?」 — change router-work-to-agent: these messages are, to the stand-in judge)
  if (req.url.startsWith('/judge')) {
    if ((b.options || []).some((o) => o.key === 'talk')) return json(res, { probabilities: { talk: 0.95, work: 0.05 }, model: 'stand-in' })
    return json(res, { probabilities: { other: 1 }, model: 'stand-in' })
  }
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return message(res, { content: 'B' })
  if (sys.includes('what you understood and how the work will go')) {
    const now = String(b.messages?.at(-1)?.content || '').split('The message now:\n').pop().split('\n')[0]
    const en = /LANGUAGE: English/.test(sys)
    return message(res, { content: JSON.stringify({ understood: en ? 'You said hello.' : '인사를 받았어요.', steps: en ? ['Say hello back', 'Ask what to do'] : ['인사에 짧게 답하기', '원하는 작업 확인하기'],
      tier: 'light', certainty: 'sure', talk: !!talkOf.get(now) }) })
  }
  if (names.includes('browser_task')) {
    const t = lastUser(b)
    routerAsked.push({ text: t, body: b })
    const r = routerAnswer.get(t)
    // (after the front plan: the plan is in when the router decides — what the screen would have shown first)
    await new Promise((ok) => setTimeout(ok, r?.delayMs ?? 400))
    if (r?.status) return json(res, { error: { message: 'down' } }, r.status)
    if (r && 'answer' in r) return message(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: 'reply', arguments: JSON.stringify({ kind: r.kind || 'greeting', answer: r.answer }) } }] })
    return message(res, { content: 'DELEGATE' })
  }
  return message(res, { content: b.response_format ? '{}' : 'OK' })
})
await new Promise((ok) => fakes.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fakes.address().port}`
const NOWHERE = 'http://127.0.0.1:9'
Object.assign(process.env, {
  PRO_JUDGE_URL: `${FAKE}/judge`, PRO_JUDGE_LLM: '0', PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_ROUTER_TIMEOUT_MS: '1500', PRO_ROUTER_RETRY_MS: '1500',
  PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9/rsa-agent', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
  PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9',
})

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const bus = await import('../lib/bus.js')
const lang = await import('../lib/lang.js')
const up = await q('select 1').then(() => true, () => false)

// ---- a scripted deepagents: every /chat/stream answers at once; what it was sent is kept ----
const realFetch = globalThis.fetch
const agentGot = [] // the messages the agent was sent
const enc = new TextEncoder()
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stream')) {
      agentGot.push(String(body.message || ''))
      const rs = new ReadableStream({ start(c) {
        if (body.conversation_id) c.enqueue(enc.encode(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`))
        c.enqueue(enc.encode(`event: message\ndata: ${JSON.stringify({ type: 'token', content: '에이전트의 답이에요.' })}\n\n`))
        c.close()
      } })
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return new Response(u.endsWith('/chat/stop') ? '{"stopped":false}' : '[]', { headers: { 'Content-Type': 'application/json' } })
  }
  return realFetch(url, opts)
}

const { runTurn } = await import('../lib/agent.js')
const N = await import('../lib/projectNote.js')
const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-fix-a-rsa-${stamp}@uengine.org`, name: '윤가람' }
const session = { access_token: 'test-token' }
const threads = []
async function room(kind = 'chat', title = '채팅') {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,$2,$3,$4) returning id`, [user.id, kind, title, `rsa-${stamp}-${threads.length}`])
  if (kind === 'project') await q('insert into pro_projects(id, kind, tenant_id) values ($1,$2,$3)', [t.id, kind, config.tenantId])
  threads.push(t.id)
  return t.id
}
const msgs = (tid) => q('select id, role, kind, content from pro_messages where thread_id=$1 order by created_at', [tid])
// one turn: what the router and the agent saw of it, the turn's events on the person's bus, how long it took
async function turn(text, { router, talk = false, tid, en = false } = {}) {
  if (router) routerAnswer.set(text, router)
  talkOf.set(text, talk)
  const [r0, a0] = [routerAsked.length, agentGot.length]
  tid = tid || await room()
  const seen = []
  const off = bus.subscribe(user.id, { write: (line) => seen.push(line) })
  const t0 = Date.now()
  const run = () => runTurn({ user, session, threadId: tid, text })
  const m = en ? await lang.withLang('en', run) : await run()
  const ms = Date.now() - t0
  off()
  const evs = seen.map((l) => ({ type: /^event: (.*)$/m.exec(l)?.[1], data: JSON.parse(/^data: (.*)$/m.exec(l)?.[1] || 'null') })).filter((e) => e.type?.startsWith('turn.') && e.data?.threadId === tid)
  return { tid, m, ms, routed: routerAsked.slice(r0).filter((x) => x.text === text), agent: agentGot.slice(a0), plans: evs.filter((e) => e.type === 'turn.plan').map((e) => e.data) }
}
const answers = async (tid) => (await msgs(tid)).filter((m) => m.role === 'agent' && m.kind === 'text')

after(async () => {
  globalThis.fetch = realFetch
  if (up && threads.length) {
    await q('delete from pro_messages where thread_id = any($1)', [threads]).catch(() => {})
    await q('delete from pro_threads where id = any($1)', [threads])
  }
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology()
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

test('RSA-I-01 라우터가 reply 로 답한 「안녕?」 — 그 답으로 끝, 에이전트 없음, 계획 카드는 「바로 답」만, 답에 계획 없음', { skip: !up }, async () => {
  const t = await turn('안녕?', { talk: true, router: { answer: '안녕하세요! 무엇을 도와드릴까요?' } })
  assert.equal(t.routed.length, 1, 'the router was asked once')
  assert.ok(t.routed[0].body.tools.some((x) => x.function.name === 'reply'), 'reply was offered')
  assert.equal(t.agent.length, 0, 'no agent')
  const [a] = await answers(t.tid)
  assert.equal(a.content.text, '안녕하세요! 무엇을 도와드릴까요?')
  assert.equal(a.content.front, true)
  assert.equal(a.content.plan, undefined, 'the answer keeps no plan')
  assert.equal((await answers(t.tid)).length, 1, 'one answer, no acknowledgement besides it')
  assert.equal(t.m.id, a.id, 'the turn returns that answer')
  // the card: the front plan (here before the router) is never shown — only none, with 「바로 답」
  assert.deepEqual(t.plans.map((p) => !!p.none), [true], JSON.stringify(t.plans))
  assert.equal(t.plans[0].handler.label, '바로 답')
  console.log(`[RSA-I-01] answered in ${t.ms} ms`)
})

test('RSA-I-02 일을 시키는 짧은 말(「이거 PDF 로」) — 라우터가 DELEGATE, 에이전트가 맡고 계획은 「에이전트」와 함께', { skip: !up }, async () => {
  const t = await turn('이거 PDF 로')
  assert.equal(t.routed.length, 1)
  assert.equal(t.agent.length, 1, 'the agent took it')
  assert.match(t.agent[0], /^이거 PDF 로/)
  const shown = t.plans.filter((p) => !p.none)
  assert.ok(shown.length >= 1, 'a plan was shown')
  assert.equal(shown.at(-1).handler?.label, '에이전트')
  const [a] = await answers(t.tid)
  assert.equal(a.content.text, '에이전트의 답이에요.')
  assert.equal(a.content.front, undefined)
})

test('RSA-I-03 앞단 계획은 talk 지만 라우터가 DELEGATE — 계획은 처리 주체가 정해질 때 「에이전트」와 함께, 에이전트가 맡는다', { skip: !up }, async () => {
  const t = await turn('안녕, 그런데 오늘 회의 메모 좀 정리해 줘', { talk: true })
  assert.equal(t.agent.length, 1)
  const shown = t.plans.filter((p) => !p.none)
  assert.ok(shown.length >= 1, 'shown once the agent took it')
  assert.ok(shown.every((p) => p.handler?.label === '에이전트'), 'never shown without its handler')
})

test('RSA-I-04 프로젝트 방 — 라우터가 최근 대화와 프로젝트 원칙을 함께 읽고 답한다', { skip: !up }, async () => {
  const tid = await room('project', '가나정밀 견적')
  await N.saveNote(user.id, tid, N.normalize({ intent: '가나정밀 견적서를 만든다', constraints: [{ text: '견적은 늘 부가세 별도로 적는다' }] }))
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2)`, [tid, { text: '가나정밀 견적서 초안 만들어 줘' }])
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','text',$2)`, [tid, { text: '가나정밀 견적서 초안을 만들었어요. 단가는 지난 분기 기준이에요.' }])
  const t = await turn('고마워! 단가는 어느 기준이었지?', { tid, talk: true, router: { answer: '천만에요! 단가는 지난 분기 기준이에요.' } })
  assert.equal(t.agent.length, 0)
  const said = t.routed[0].body.messages.map((m) => String(m.content))
  assert.ok(said.some((c) => c.includes('단가는 지난 분기 기준이에요')), 'the last answer in the room')
  assert.ok(said.some((c) => c.includes('견적은 늘 부가세 별도로 적는다')), "the project's principles")
  assert.ok(t.routed[0].body.tools.some((x) => x.function.name === 'reply'))
  const last = (await answers(tid)).at(-1)
  assert.equal(last.content.text, '천만에요! 단가는 지난 분기 기준이에요.')
  assert.equal(last.content.front, true)
})

test('RSA-I-05 라우터가 빈 답으로 reply 를 부르면 에이전트가 맡는다', { skip: !up }, async () => {
  const t = await turn('반가워요', { router: { answer: '  ' } })
  assert.equal(t.agent.length, 1)
  const as = await answers(t.tid)
  assert.deepEqual(as.map((a) => a.content.text), ['에이전트의 답이에요.'], 'no empty bubble')
})

test('RSA-I-06 라우터가 늦거나 오류면 지금처럼 에이전트', { skip: !up }, async () => {
  const slow = await turn('좋은 아침이에요', { router: { delayMs: 4000, answer: '좋은 아침이에요!' } })
  assert.equal(slow.agent.length, 1, 'too late: the agent')
  assert.equal((await answers(slow.tid)).filter((a) => a.content.front).length, 0)
  const down = await turn('잘 지냈어요?', { router: { status: 500 } })
  assert.equal(down.agent.length, 1, 'an error: the agent')
})

test('RSA-I-07 영어 화면 — 라우터의 영어 답, 처리 주체 「Answered here」', { skip: !up }, async () => {
  const t = await turn('hi there', { en: true, talk: true, router: { answer: 'Hi! What can I do for you?' } })
  assert.equal(t.agent.length, 0)
  assert.equal((await answers(t.tid))[0].content.text, 'Hi! What can I do for you?')
  assert.equal(t.plans.find((p) => p.none)?.handler.label, 'Answered here')
  assert.match(t.routed[0].body.messages[0].content, /answer it with reply instead of DELEGATE/)
})

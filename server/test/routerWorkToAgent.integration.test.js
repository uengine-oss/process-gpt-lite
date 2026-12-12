// 짧아도 일은 에이전트로 (change router-work-to-agent) — 채팅 턴(lib/agent.js runTurn)이 실제 DB 위에서, 앞단 계획 · 라우터 모델 · 판정 ·
// deepagents 는 대역. 실제 모델 평가에서 라우터가 회의 메모 아래 「요약해 줘」를 요약으로 직접 답한 일을 대역 라우터가 그대로 흉내 낸다 —
// 여기서 보는 것은 그 뒤의 문(두 번째 읽기 · kind)이 일을 에이전트로 돌리는지다:
//   RWA-I-01 회의 메모 아래 「요약해 줘」: 라우터가 대화라며(fact_in_chat) 요약을 써도, 두 번째 읽기가 「일」 → 에이전트가 맡고, 라우터의 요약은 채팅에
//            없으며, 계획은 「에이전트」와 함께 보인다
//   RWA-I-02 짧은 일 여러 말(번역 · 표로 · 다듬기): 같은 실수를 라우터가 해도 모두 에이전트
//   RWA-I-03 라우터가 스스로 「일」(kind work)이라 하면 두 번째 읽기와 상관없이 에이전트
//   RWA-I-04 인사 · 보이는 사실 물음은 둘 다 「대화」 → 지금처럼 바로 답(라우터 답 한 줄 · 에이전트 없음), 판정에는 앞 대화와 이번 메시지만 갔다
//   RWA-I-05 두 번째 읽기가 실패(판정 500 · 빠른 모델도 꺼짐)하면 에이전트 — 「안녕?」이어도(애매하면 에이전트)
// 데이터베이스(supabase-db)가 없으면 건너뜀. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. 사람 · 회사는 지어낸 것(윤가람 · 가나정밀).
//   cd server && node --test --test-concurrency=1 test/routerWorkToAgent.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import crypto from 'node:crypto'

// ---- the stand-in front plan, router model and judge (one server), set before config.js reads the environment ----
const routerAsked = []
const routerAnswer = new Map() // the message → { kind, answer } (reply) · nothing (DELEGATE)
const judgeAnswer = new Map() // the message → probabilities of talk / work · 'fail'
const judgeAsked = []
const lastUser = (b) => String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const json = (res, o, status = 200) => { if (res.writableEnded) return; res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
const message = (res, m) => json(res, { choices: [{ message: { role: 'assistant', ...m }, finish_reason: 'stop' }] })
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    if ((b.options || []).some((o) => o.key === 'talk')) {
      const said = /(?:이번 메시지|The message now): (.*)$/m.exec(String(b.state || ''))?.[1] || ''
      judgeAsked.push({ said, state: String(b.state || '') })
      const a = judgeAnswer.get(said)
      if (a === 'fail') return json(res, { error: 'down' }, 500)
      return json(res, { probabilities: a || { talk: 0.95, work: 0.05 }, model: 'stand-in' })
    }
    return json(res, { probabilities: { other: 1 }, model: 'stand-in' })
  }
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return message(res, { content: 'B' })
  if (sys.includes('what you understood and how the work will go')) return message(res, { content: JSON.stringify({ understood: '위 회의 메모를 요약해 드릴게요.', steps: ['메모 읽기', '요약 쓰기'], tier: 'light', certainty: 'sure', talk: false }) })
  // (the judge server failed: the fast model is asked the same — it is down too here, so nothing can be read)
  if (sys.startsWith('You classify one remark')) return json(res, { error: { message: 'down' } }, 500)
  if (names.includes('browser_task')) {
    const t = lastUser(b)
    routerAsked.push({ text: t, body: b })
    const r = routerAnswer.get(t)
    await new Promise((ok) => setTimeout(ok, 300))
    if (r) return message(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: 'reply', arguments: JSON.stringify(r) } }] })
    return message(res, { content: 'DELEGATE' })
  }
  return message(res, { content: b.response_format ? '{}' : 'OK' })
})
await new Promise((ok) => fakes.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fakes.address().port}`
const NOWHERE = 'http://127.0.0.1:9'
Object.assign(process.env, {
  PRO_JUDGE_URL: `${FAKE}/judge`, PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_ROUTER_TIMEOUT_MS: '3000',
  PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9/rwa-agent', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
  PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9',
})

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const bus = await import('../lib/bus.js')
const up = await q('select 1').then(() => true, () => false)

// ---- a scripted deepagents: every /chat/stream answers at once; what it was sent is kept ----
const realFetch = globalThis.fetch
const agentGot = []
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
const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-fix-a-rwa-${stamp}@uengine.org`, name: '윤가람' }
const session = { access_token: 'test-token' }
const threads = []
const MEMO = '회의 메모: 1) 다음 주 화요일까지 가나정밀 견적서 보내기 2) 목요일 오후 2시 시제품 검토 3) 담당 윤가람 · 서하린'
async function room() {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'chat','채팅',$2) returning id`, [user.id, `rwa-${stamp}-${threads.length}`])
  threads.push(t.id)
  await q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2, now() - interval '2 minutes'), ($1,'agent','text',$3, now() - interval '1 minute')`,
    [t.id, { text: MEMO }, { text: '메모 잘 받았어요.' }])
  return t.id
}
const answers = async (tid) => (await q(`select content from pro_messages where thread_id=$1 and role='agent' and kind='text' order by created_at`, [tid])).map((m) => m.content)
async function turn(text, { router, judged } = {}) {
  if (router) routerAnswer.set(text, router)
  if (judged) judgeAnswer.set(text, judged)
  const [r0, a0, j0] = [routerAsked.length, agentGot.length, judgeAsked.length]
  const tid = await room()
  const seen = []
  const off = bus.subscribe(user.id, { write: (line) => seen.push(line) })
  await runTurn({ user, session, threadId: tid, text })
  off()
  const plans = seen.map((l) => ({ type: /^event: (.*)$/m.exec(l)?.[1], data: JSON.parse(/^data: (.*)$/m.exec(l)?.[1] || 'null') }))
    .filter((e) => e.type === 'turn.plan' && e.data?.threadId === tid).map((e) => e.data)
  return { tid, routed: routerAsked.slice(r0).filter((x) => x.text === text).length, agent: agentGot.slice(a0), judged: judgeAsked.slice(j0).filter((x) => x.said === text), plans, said: (await answers(tid)).slice(1) }
}
const SUMMARY = '요약하면, 화요일까지 가나정밀 견적서를 보내고 목요일 오후 2시에 시제품을 검토해요.'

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

test('RWA-I-01 회의 메모 아래 「요약해 줘」 — 라우터가 요약을 써도 두 번째 읽기가 「일」이면 에이전트', { skip: !up }, async () => {
  const t = await turn('요약해 줘', { router: { kind: 'fact_in_chat', answer: SUMMARY }, judged: { talk: 0.08, work: 0.92 } })
  assert.equal(t.routed, 1)
  assert.equal(t.judged.length, 1, 'the second reading was asked once')
  assert.match(t.judged[0].state, /회의 메모: 1\) 다음 주 화요일까지/, 'it read the memo above the message')
  assert.equal(t.agent.length, 1, 'the agent took it')
  assert.match(t.agent[0], /^요약해 줘/)
  assert.deepEqual(t.said.map((c) => c.text), ['에이전트의 답이에요.'], "the router's summary is not in the chat")
  assert.ok(t.said.every((c) => !c.front))
  const shown = t.plans.filter((p) => !p.none)
  assert.equal(shown.at(-1)?.handler?.label, '에이전트', 'the plan, then with 「에이전트」')
  assert.ok(!t.plans.some((p) => p.none), 'never 「바로 답」')
})

test('RWA-I-02 짧은 일 여러 말 — 같은 실수를 라우터가 해도 모두 에이전트', { skip: !up }, async () => {
  for (const [text, answer] of [['영어로 번역해 줘', 'Meeting memo: send the quote by Tuesday.'], ['표로 정리해 줘', '| 할 일 | 언제 |'], ['좀 더 공손하게 다듬어 줘', '다음 주 화요일까지 견적서를 보내 드리겠습니다.']]) {
    const t = await turn(text, { router: { kind: 'fact_in_chat', answer }, judged: { talk: 0.1, work: 0.9 } })
    assert.equal(t.agent.length, 1, text)
    assert.ok(!t.said.some((c) => c.text === answer), `${text}: no router answer in the chat`)
  }
})

test('RWA-I-03 라우터가 스스로 「일」(kind work)이라 하면 에이전트 — 두 번째 읽기가 「대화」여도', { skip: !up }, async () => {
  const t = await turn('세 줄로 줄여 줘', { router: { kind: 'work', answer: '세 줄 요약: …' }, judged: { talk: 0.9, work: 0.1 } })
  assert.equal(t.agent.length, 1)
  assert.ok(!t.said.some((c) => c.front))
})

test('RWA-I-04 인사 · 보이는 사실 물음은 둘 다 「대화」 → 지금처럼 바로 답', { skip: !up }, async () => {
  for (const [text, kind, answer] of [['고마워!', 'thanks', '천만에요!'], ['견적서는 언제까지 보내기로 했지?', 'fact_in_chat', '다음 주 화요일까지예요.']]) {
    const t = await turn(text, { router: { kind, answer }, judged: { talk: 0.93, work: 0.07 } })
    assert.equal(t.agent.length, 0, text)
    assert.deepEqual(t.said.map((c) => [c.text, !!c.front]), [[answer, true]], text)
    assert.equal(t.plans.find((p) => p.none)?.handler?.label, '바로 답')
    assert.match(t.judged[0].state, new RegExp(`이번 메시지: ${text.replace(/[?!]/g, '\\$&')}$`))
  }
})

// (last: a judge server that failed is not asked again for a minute — lib/judge.js)
test('RWA-I-05 두 번째 읽기를 못 하면(판정 500 · 빠른 모델도 꺼짐) 에이전트 — 「안녕?」이어도', { skip: !up }, async () => {
  const t = await turn('안녕?', { router: { kind: 'greeting', answer: '안녕하세요!' }, judged: 'fail' })
  assert.equal(t.agent.length, 1, 'unread is the agent’s')
  assert.ok(!t.said.some((c) => c.front))
})

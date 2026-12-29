// 짧아도 일은 에이전트로 — 라우터는 인사 · 감사 · 보이는 사실 물음만 바로 답 (change router-work-to-agent, #280 router-short-answers 의 고침 —
// lib/shortAnswer.js · lib/agent.js reply). 2026-12-12 실제 모델 평가: 회의 메모 아래 「요약해 줘」를 라우터가 요약으로 직접 답함(32 중 2).
// 사용자 결정: 「일은 에이전트로」. 가짜 OpenAI 형식 서버로 — 실제 모델 없이(실제 판정은 eval/shortAnswers/live.mjs):
//   RWA-U-01 replyVerdict: 빈 답 · 종류가 일(work)이거나 모르는 종류 · 두 번째 읽기 없음 · 실패 · 「일」로 읽음 → 에이전트, 둘 다 대화일 때만 바로 답
//   RWA-U-02 readTalk: 판정 확률이 기준(0.7) 이상일 때만 대화, 확률 없음 · 오류 → 읽지 못함, 판정에 보이는 것(앞 대화 넷 · 이번 메시지), 영어 화면
//   RWA-U-03 라우터 계약: reply 의 kind 가 먼저(대화 종류 다섯 + work), 설명 · 시스템 줄이 「보이는 글을 두고 하는 일도 일」, 앞단 계획의 talk 도 같게
//   RWA-U-04 실제 judge(판정 서버 없음 → 빠른 모델)를 거친 두 번째 읽기: 분류 질문 하나, 「일」 0.9 → 대화 아님, 「대화」 0.95 → 대화
// (change router-quick-knowledge-answers: 두 번째 읽기의 보기가 talk · knowledge · (room) · work 로 늘었다 — 스킬 skills/quick-answer. 「대화」는
//  그대로 두 읽기가 모두 대화여야 라우터의 답이 턴의 답이고, 아는 것으로 답하는 질문은 test/quickAnswer.test.js 가 본다)
//   cd server && node --test test/routerWorkToAgent.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

const calls = []
let respond = () => ({ content: '{}' })
const server = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d })
  req.on('end', async () => {
    const b = JSON.parse(raw || '{}')
    calls.push({ model: b.model, body: b })
    const r = (await respond(b)) || {}
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: r.content ?? null, ...(r.tool_calls ? { tool_calls: r.tool_calls } : {}) }, finish_reason: 'stop' }] }))
  })
})

let SA, A, TP, lang
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${server.address().port}/v1`
  process.env.PRO_LLM_API_KEY = 'test'
  process.env.PRO_LLM_FAST_MODEL = 'fast-m'
  process.env.PRO_LLM_FRONT_MODEL = 'front-m'
  process.env.PRO_LLM_KEYS = 'off'
  // (no judge server: the judgment goes to the fast model, as in production behind the gateway)
  process.env.PRO_JUDGE_URL = ''
  process.env.PRO_ROUTER_HINT_MS = '200'
  process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'
  SA = await import('../lib/shortAnswer.js')
  A = await import('../lib/agent.js')
  TP = await import('../lib/turnPlan.js')
  lang = await import('../lib/lang.js')
})
after(async () => {
  server.close()
  const { pool } = await import('../lib/supa.js')
  await pool.end().catch(() => {})
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

test('RWA-U-01 replyVerdict — 둘 다 「대화」일 때만 바로 답, 나머지는 에이전트', () => {
  const talk = { talk: true, p: 0.93, via: 'llm' }
  const v = (args, read = talk) => SA.replyVerdict({ args, read })
  assert.deepEqual(v({ kind: 'greeting', answer: '안녕하세요!' }), { ok: true })
  for (const kind of SA.REPLY_KINDS) assert.equal(v({ kind, answer: '네' }).ok, true, kind)
  assert.deepEqual(v({ kind: 'greeting', answer: '   ' }), { ok: false, why: 'empty' })
  assert.deepEqual(v({ kind: 'work', answer: '요약하면 …' }), { ok: false, why: 'kind' }, 'the router itself named it work')
  assert.deepEqual(v({ kind: 'summary', answer: '…' }), { ok: false, why: 'kind' }, 'a kind the model made up is no reply')
  assert.deepEqual(v({ answer: '…' }), { ok: false, why: 'kind' }, 'no kind')
  assert.deepEqual(v({ kind: 'fact_in_chat', answer: '…' }, null), { ok: false, why: 'no-judge' }, 'not asked')
  assert.deepEqual(v({ kind: 'fact_in_chat', answer: '…' }, { talk: false, failed: true }), { ok: false, why: 'no-judge' }, 'the judge could not read it')
  assert.deepEqual(v({ kind: 'fact_in_chat', answer: '…' }, { talk: false, p: 0.1 }), { ok: false, why: 'judge' }, 'the second reading says work')
  assert.equal(SA.TALK_BAR, 0.7)
})

test('RWA-U-02 readTalk — 기준 이상일 때만 대화, 읽지 못하면 실패, 판정에 보이는 것', async () => {
  const seen = []
  const ask = (p) => async (q) => { seen.push(q); return { probabilities: p, via: 'server' } }
  let r = await SA.readTalk({ text: '고마워!', ask: ask({ talk: 0.92, work: 0.08 }) })
  assert.equal(r.talk, true); assert.equal(r.p, 0.92); assert.equal(r.via, 'server')
  r = await SA.readTalk({ text: '고마워!', ask: ask({ talk: 0.6, work: 0.4 }) })
  assert.equal(r.talk, false, 'under the bar: the agent')
  r = await SA.readTalk({ text: '고마워!', ask: async () => ({}) })
  assert.equal(r.failed, true)
  r = await SA.readTalk({ text: '고마워!', ask: async () => { throw new Error('judge 500') } })
  assert.equal(r.failed, true); assert.match(r.error, /judge 500/)
  // one deadline for the whole reading (the judge server, then the fast model): past it, unread — the agent's
  const t0 = Date.now()
  r = await SA.readTalk({ text: '고마워!', ask: () => new Promise(() => {}), timeoutMs: 80 })
  assert.equal(r.failed, true); assert.match(r.error, /no reading in 80 ms/)
  assert.ok(Date.now() - t0 < 1000)
  assert.equal(SA.TALK_MS, 6000)
  // what the judge reads: the last four lines, oldest first, and the message now — no tool, no way to answer
  seen.length = 0
  const recent = [1, 2, 3, 4, 5].map((i) => ({ role: i % 2 ? 'user' : 'assistant', content: `줄 ${i}` }))
  await SA.readTalk({ text: '요약해 줘', recent, ask: ask({ talk: 0.1, work: 0.9 }) })
  const q = seen[0]
  assert.deepEqual(q.options.map((o) => o.key), ['talk', 'knowledge', 'service', 'work'], 'no room option: this room has no materials')
  assert.match(q.state, /사람: 줄 3\n비서: 줄 4\n사람: 줄 5/)
  assert.doesNotMatch(q.state, /줄 1/)
  assert.match(q.state, /이번 메시지: 요약해 줘$/)
  assert.match(q.options.find((o) => o.key === 'work').label, /이 대화에 보이는 글을 두고 하는 말이어도 일이다/)
  assert.equal(q.timeoutMs, SA.TALK_MS)
  // English mode
  seen.length = 0
  await lang.withLang('en', () => SA.readTalk({ text: 'thanks', ask: ask({ talk: 0.9 }) }))
  assert.match(seen[0].question, /finishes by answering right here/)
  assert.match(seen[0].state, /The message now: thanks/)
  assert.match(seen[0].options.find((o) => o.key === 'work').label, /even about text already shown/)
})

test('RWA-U-03 라우터 계약 — kind 가 먼저, 보이는 글을 두고 하는 일도 일, 앞단 계획의 talk 도 같게', async () => {
  respond = () => ({ content: 'DELEGATE' })
  const n0 = calls.length
  await A.routeTurn({ user: { id: 'u-rwa' }, session: { access_token: 'x' }, hist: [{ role: 'user', content: '요약해 줘' }], now: 'now', reply: true })
  const body = calls[n0].body
  const tool = body.tools.find((t) => t.function.name === 'reply')
  assert.deepEqual(Object.keys(tool.function.parameters.properties), ['kind', 'answer'], 'the kind is named before the answer is written')
  assert.deepEqual(tool.function.parameters.properties.kind.enum, [...SA.REPLY_KINDS, 'work'])
  assert.match(tool.function.description, /A message that asks you to DO or MAKE anything is work for the agent, however short its words and even when the material is right here/)
  assert.match(tool.function.description, /never write that work in your answer/)
  assert.match(tool.function.parameters.properties.answer.description, /일의 결과\(요약 · 번역 · 표 같은 것\)를 쓰지 말고/)
  assert.match(body.messages[0].content, /이 대화에 보이는 글을 두고 하는 말이어도 일이니 DELEGATE/)
  // the front plan's talk: a request about text shown here is not talk
  const [sys] = TP.frontMessages({ text: '요약해 줘' })
  assert.match(sys.content, /false for any request to do or make something \(summarise, translate, tidy, put into a table, rewrite, send, look something up outside the company's own cases and data …\), however short and even about text shown in this conversation/)
  // English mode: the answer's description in English says the same
  const n1 = calls.length
  await lang.withLang('en', () => A.routeTurn({ user: { id: 'u-rwa' }, session: { access_token: 'x' }, hist: [{ role: 'user', content: 'summarise it' }], now: 'now', reply: true }))
  const en = calls[n1].body
  assert.match(en.tools.find((t) => t.function.name === 'reply').function.parameters.properties.answer.description, /Never write the result of work/)
  assert.match(en.messages[0].content, /is work however short it is, even about text shown in this conversation: DELEGATE/)
})

test('RWA-U-04 실제 judge(판정 서버 없음 → 빠른 모델)를 거친 두 번째 읽기', async () => {
  const asked = []
  respond = (b) => {
    const sys = String(b.messages?.[0]?.content || '')
    if (sys.startsWith('You classify one remark')) {
      asked.push(b)
      const said = /이번 메시지: (.*)$/m.exec(String(b.messages[1].content))?.[1] || ''
      return { content: JSON.stringify(said === '고마워!' ? { key: 'talk', confidence: 0.95 } : { key: 'work', confidence: 0.9 }) }
    }
    return { content: '{}' }
  }
  const work = await SA.readTalk({ text: '요약해 줘', recent: [{ role: 'assistant', content: '회의 메모: 화요일까지 견적서' }] })
  assert.equal(work.talk, false); assert.equal(work.p, 0); assert.equal(work.via, 'llm')
  const talk = await SA.readTalk({ text: '고마워!' })
  assert.equal(talk.talk, true); assert.equal(talk.p, 0.95)
  assert.equal(asked.length, 2, 'one classification each')
  assert.equal(asked[0].model, 'fast-m')
  assert.match(String(asked[0].messages[1].content), /Options:\n- talk: 대화일 뿐이다[^\n]*\n- knowledge: 아는 것으로 바로 답하는 질문이다[^\n]*\n- service: 지금 쓰는 이 업무 앱이나[^\n]*\n- work: 일을 시키는 말이다/)
  assert.equal(asked[0].tools, undefined, 'no tool: it only says which of two')
})

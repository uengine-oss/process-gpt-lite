// 모델 게이트웨이의 내부 오류를 사람 말로 · 한 번 더 다른 길로 (change person-habits-across-projects — lib/modelErrors.js, lib/agent.js delegate).
// 2026-12-19 휴대폰 녹화: 답 화면에 「…InternalServerError: OpenAIException - Internal server error: CUDA out of memory … Received Model
// Group=<회사 모델> … 'code': '500'」가 그대로 — 에이전트 실행(deepagents)이 자기 모델 호출의 게이트웨이 오류로 끝났고, 그 스트림의 error
// 사건이 답에 글자 그대로 붙었다.
//   ME-U-01 오류의 모양(상태 코드 · 오류 클래스)으로 종류를 읽는다 — 녹화의 글은 gateway 500, 429 busy, 문맥 초과 too_long, 401 refused, 그 밖 other
//   ME-U-02 사람이 읽는 말에는 오류 글 · 주소 · 모델 이름이 없다, 작업 기록 줄은 주소 · 토큰을 가린다, 에이전트에게 주는 쪽지
//   ME-I-01 (DB · 흉내 낸 deepagents) 지나가는 오류 → 같은 대화로 한 번 더(쪽지와 함께) → 두 번째 답만 보이고 원래 오류 글은 어디에도 없다, 작업 기록
//   ME-I-02 한 번 더도 실패 → 「한 번 더 해 봤지만」 사람 말, 세 번째는 없다
//   ME-I-03 지나가지 않는 오류(401) → 다시 보내지 않고 사람 말
//   ME-I-04 첫 시도가 만든 파일은 두 번째 답과 함께 카드로
//   cd server && node --test test/modelErrors.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

// (no model, no router: the turn goes straight to the agent — a failing router falls back to it; no front call)
Object.assign(process.env, { PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_FRONT_PLAN: 'off', PRO_JUDGE_URL: '', PRO_ROUTER_HINT_MS: '200', PRO_CONTEXT_ROUTER_URL: '' })
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const ME = await import('../lib/modelErrors.js')
const up = await q('select 1').then(() => true, () => false)

// the error as the recording showed it (the gateway's own words — an internal address put in to see it never comes out)
const OOM = "litellm.InternalServerError: InternalServerError: OpenAIException - Internal server error: CUDA out of memory. Tried to allocate 466.00 MiB. GPU 0 has a total capacity of 23.52 GiB of which 256.00 MiB is free. Process 1580310 has 2.04 GiB memory in use. Of the allocated memory 874.49 MiB is allocated by PyTorch. If reserved but unallocated memory is large try setting PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True to avoid fragmentation. See documentation for Memory Management (https://docs.pytorch.org/docs/stable/notes/cuda.html#environment-variables). Received Model Group=company-model\nAvailable Model Group Fallbacks=None (http://10.0.3.17:4000/v1/chat/completions) {'error': {'message': 'boom', 'type': None, 'param': None, 'code': '500'}}"
const LEAKS = [/CUDA/i, /company-model/, /litellm/i, /OpenAIException/, /10\.0\.3\.17/, /https?:\/\//, /Model Group/, /PyTorch/i]

test('ME-U-01 오류의 모양으로 종류를 읽는다', () => {
  assert.deepEqual(ME.agentErrorOf(OOM), { kind: 'gateway', status: 500, cls: 'InternalServerError' })
  assert.equal(ME.agentErrorOf("Error code: 503 - {'error': {'message': 'no healthy upstream'}}").kind, 'gateway')
  assert.equal(ME.agentErrorOf('APIConnectionError: Connection error.').kind, 'gateway')
  assert.deepEqual(ME.agentErrorOf("litellm.RateLimitError: RateLimitError: OpenAIException - Error code: 429"), { kind: 'busy', status: 429, cls: 'RateLimitError' })
  assert.equal(ME.agentErrorOf('litellm.ContextWindowExceededError: maximum context length is 32768 tokens').kind, 'too_long')
  assert.equal(ME.agentErrorOf('APITimeoutError: Request timed out.').kind, 'timeout')
  assert.equal(ME.agentErrorOf("AuthenticationError: Error code: 401 - {'error': 'invalid key'}").kind, 'refused')
  assert.equal(ME.agentErrorOf('deepagents 502: agent runner unreachable').kind, 'gateway')
  assert.deepEqual(ME.agentErrorOf('tool foo failed: no such file'), { kind: 'other', status: null, cls: '' })
  assert.equal(ME.passing(ME.agentErrorOf(OOM)), true)
  assert.equal(ME.passing(ME.agentErrorOf('AuthenticationError 401')), false)
  assert.equal(ME.passing(ME.agentErrorOf('something else')), false)
})

test('ME-U-02 사람이 읽는 말 · 작업 기록 줄 · 에이전트에게 주는 쪽지', () => {
  for (const kind of ME.KINDS) for (const retried of [false, true]) {
    const t = ME.personText({ kind }, { retried })
    for (const re of LEAKS) assert.equal(re.test(t), false, `${kind}: ${t}`)
    assert.ok(t.length > 10)
  }
  assert.match(ME.personText({ kind: 'gateway' }), /회사 AI 모델 서버/)
  assert.match(ME.personText({ kind: 'gateway' }, { retried: true }), /한 번 더 해 봤지만/)
  const line = ME.masked(`${OOM} Bearer abcdefghijklmnopqrstuvwxyz sk-abcdefghijklmnop1234`, 2000)
  for (const re of [/10\.0\.3\.17/, /https?:\/\//, /abcdefghijklmnopqrstuvwxyz/, /sk-abcdef/]) assert.equal(re.test(line), false, line)
  assert.match(line, /\[address\]/)
  assert.equal(ME.masked(OOM).length <= 200, true)
  const note = ME.retryNote({ kind: 'gateway' })
  assert.match(note, /another way/)
  for (const re of LEAKS) assert.equal(re.test(note), false)
})

// ---- a scripted deepagents (as test/agentTurn.integration.test.js): every /chat/stream call is a stream the test writes into ----
const realFetch = globalThis.fetch
const streams = []
let wake = []
const enc = new TextEncoder()
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) return new Response('{"stopped":false}', { headers: { 'Content-Type': 'application/json' } })
    if (u.endsWith('/chat/stream')) {
      let ctl
      const h = { body, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (event, data) => ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      if (body.conversation_id) h.push('metadata', { conversation_id: body.conversation_id })
      streams.push(h)
      for (const w of wake.splice(0)) w()
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
  }
  if (/\/servers$|\/bindings$/.test(u)) return new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  return realFetch(url, opts)
}
const nth = async (n) => { while (streams.length < n) await new Promise((r) => wake.push(r)); return streams[n - 1] }
const { runTurn } = await import('../lib/agent.js')
const J = await import('../lib/runJournal.js')

const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-rt-model-errors-${stamp}@uengine.org`, name: '정하윤' }
const session = { access_token: 'test-token' }
const threads = []
async function thread(conv) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'chat','시험',$2) returning id`, [user.id, conv])
  threads.push(t.id)
  return t.id
}
const answers = (tid) => q(`select kind, content from pro_messages where thread_id=$1 and role='agent' order by created_at`, [tid])
after(async () => {
  globalThis.fetch = realFetch
  if (up && threads.length) await q('delete from pro_threads where id = any($1)', [threads])
  if (up) await q('delete from pro_run_journal where user_id=$1', [user.id]).catch(() => {})
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})
const noLeak = (text) => { for (const re of LEAKS) assert.equal(re.test(text), false, `leaked ${re}: ${text.slice(0, 200)}`) }

test('ME-I-01 지나가는 오류 → 같은 대화로 한 번 더(쪽지와 함께) → 두 번째 답만, 원래 오류 글은 어디에도 없다', { skip: !up }, async () => {
  const conv = `me-a-${stamp}`
  const tid = await thread(conv)
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text: '강의 자료로 학습 노트북 만들어 줘' })
  const h1 = await nth(n0 + 1)
  h1.push('message', { type: 'token', content: '자료를 읽는 중이에요…' })
  h1.push('message', { type: 'error', message: OOM })
  h1.end()
  const h2 = await nth(n0 + 2)
  assert.equal(h2.body.conversation_id, conv, 'the same conversation')
  assert.match(h2.body.message, /^강의 자료로 학습 노트북 만들어 줘/)
  assert.match(h2.body.message, /the previous attempt at this request stopped partway/)
  noLeak(h2.body.message)
  h2.push('message', { type: 'done', content: '학습 노트북을 만들었어요.' })
  h2.end()
  const m = await p
  assert.equal(m.content.text, '학습 노트북을 만들었어요.')
  const all = await answers(tid)
  assert.equal(all.length, 1, 'one answer — the first attempt left none')
  noLeak(JSON.stringify(all))
  await J.flush()
  const rows = await q(`select kind, data from pro_run_journal where user_id=$1 and thread_id=$2 order by at`, [user.id, tid]).catch(() => [])
  if (rows.length) {
    const err = rows.find((r) => r.kind === 'error')
    assert.equal(err.data.kind, 'gateway')
    assert.equal(err.data.status, 500)
    // (the journal — the person's 「어떻게 했나요」 — keeps the error's first line for a post-mortem, its addresses and tokens taken out)
    for (const re of [/10\.0\.3\.17/, /https?:\/\//]) assert.equal(re.test(JSON.stringify(err.data)), false)
    assert.ok(rows.some((r) => r.kind === 'model_retry'))
  }
})

test('ME-I-02 한 번 더도 실패 → 「한 번 더 해 봤지만」, 세 번째는 없다', { skip: !up }, async () => {
  const conv = `me-b-${stamp}`
  const tid = await thread(conv)
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text: '보고서 정리해 줘' })
  const h1 = await nth(n0 + 1)
  h1.push('message', { type: 'error', message: OOM })
  h1.end()
  const h2 = await nth(n0 + 2)
  h2.push('message', { type: 'error', message: OOM })
  h2.end()
  const m = await p
  assert.match(m.content.text, /한 번 더 해 봤지만/)
  // (the failure is the whole answer: plain words, not wrapped in parentheses)
  assert.match(m.content.text, /^회사 AI 모델 서버가/)
  noLeak(m.content.text)
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(streams.length, n0 + 2, 'no third attempt')
})

test('ME-I-03 지나가지 않는 오류(401)는 다시 보내지 않고 사람 말로', { skip: !up }, async () => {
  const conv = `me-c-${stamp}`
  const tid = await thread(conv)
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text: '보고서 정리해 줘' })
  const h1 = await nth(n0 + 1)
  h1.push('message', { type: 'error', message: "litellm.AuthenticationError: AuthenticationError: OpenAIException - Error code: 401 - {'error': 'invalid key sk-abcdefghijklmnop1234'}" })
  h1.end()
  const m = await p
  assert.match(m.content.text, /이 모델을 쓸 수 없어요/)
  assert.equal(/sk-abcdef|litellm|401/.test(m.content.text), false)
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(streams.length, n0 + 1)
})

test('ME-I-04 첫 시도가 만든 파일은 두 번째 답과 함께 카드로', { skip: !up }, async () => {
  const conv = `me-d-${stamp}`
  const tid = await thread(conv)
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text: '슬라이드 초안 만들어 줘' })
  const h1 = await nth(n0 + 1)
  h1.push('message', { type: 'file_artifact', path: `/workspace/.bpmn/${conv}/초안.md`, name: '초안.md', ext: 'md', url: 'https://storage.example/초안.md' })
  h1.push('message', { type: 'error', message: OOM })
  h1.end()
  const h2 = await nth(n0 + 2)
  h2.push('message', { type: 'done', content: '초안을 다듬어 마쳤어요.' })
  h2.end()
  await p
  const all = await answers(tid)
  assert.deepEqual(all.map((r) => r.kind), ['text', 'file'])
  assert.equal(all[1].content.name, '초안.md')
  noLeak(all[0].content.text)
})

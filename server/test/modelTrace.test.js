// 모델 호출 기록 (change model-call-trace) — DB 와 진짜 모델 없이. 스펙 openspec/changes/model-call-trace/specs/model-call-trace.
//   MT-U-01 나란한 호출은 저마다 자기 단계 아래에 서고, 두 일이 섞이지 않는다
//   MT-U-02 내보낸 기록은 docs/model-call-trace/format.schema.json 을 지킨다(끊긴 답 · 다시 부름 · 읽지 못한 답 포함)
//   MT-U-03 한 실행은 회사나 사람을 섞지 않는다
//   MT-U-04 비밀값은 지운다 · 그림은 종류와 크기만
//   MT-U-05 본문은 스스로 밝힌 이름 있는 호출만, 뺀 기능과 도구가 가져온 글이 섞인 호출은 밝혀도 남기지 않는다
//   MT-U-06 일을 넘길 때의 표식은 이어지고, 틀린 표식은 새 실행이 된다
//   MT-U-07 켜지 않은 프로세스는 아무것도 하지 않는다
//   MT-U-08 흘려받는 답도 쓴 토큰이 남는다
//   MT-U-10 폴더 작업을 맡긴 것도 한 칸
//   MT-U-11 다시 물은 판정은 앞 호출을 가리킨다
//   MT-U-12 테이블이 없을 때 · MT-U-13 다시 물은 브라우저 판정
//   MT-U-09 맡긴 일을 사람이 멈추면 오류로 세지 않는다
import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import express from 'express'
import Ajv from 'ajv'
import addFormats from 'ajv-formats'

process.env.PRO_TENANT_FROM_HEADER ||= ''
process.env.PRO_LLM_BASE_URL = 'http://llm.test/v1'
process.env.PRO_LLM_API_KEY ||= 'test-key'
process.env.PRO_JUDGE_URL = ''
const { chat, chatJson, chatStream } = await import('../lib/llm.js')
const MT = await import('../lib/modelTrace.js')
const { bodyFor, NO_BODY } = await import('../lib/modelTraceBody.js')
const U = await import('../lib/usage.js')
const { hedgedRead, readEffect } = await import('../lib/browser.js')
const { quickPool } = await import('../lib/supa.js')
const { modelTraceRoutes } = await import('../routes/modelTrace.js')
const { firmJudge } = await import('../lib/judge.js')
const { config } = await import('../config.js')

const real = globalThis.fetch
afterEach(() => { globalThis.fetch = real })
// answers by the last message's words: {content, finish, wait, status}
const answers = (fn) => { globalThis.fetch = async (url, init) => {
  const b = JSON.parse(init.body), a = fn(b) || {}
  if (a.wait) await new Promise((r) => setTimeout(r, a.wait))
  if (a.status) return new Response(a.content || 'no', { status: a.status })
  return Response.json({ model: b.model, choices: [{ message: { role: 'assistant', content: a.content ?? 'ok' }, finish_reason: a.finish || 'stop' }], usage: { prompt_tokens: 12, completion_tokens: 5, completion_tokens_details: { reasoning_tokens: 2 } } })
} }
const said = (b) => b.messages.at(-1).content
const user = (content) => ({ messages: [{ role: 'user', content }] })
const schema = JSON.parse(fs.readFileSync(new URL('../../docs/model-call-trace/format.schema.json', import.meta.url), 'utf8'))
const ajv = new Ajv({ allErrors: true, strict: false }); addFormats(ajv)
const valid = ajv.compile(schema)
const follows = (doc) => assert.ok(valid(doc), JSON.stringify(valid.errors, null, 1))

test('MT-U-01 나란한 호출은 자기 단계 아래에 선다', async () => {
  answers((b) => ({ content: said(b), wait: said(b).endsWith('1') ? 25 : 2 }))
  const work = (n) => MT.capture(`일 ${n}`, () => Promise.all(['a', 'b', 'c'].map((s) => MT.step(`${n}-${s}`, () => Promise.all([1, 2].map((i) => chat({ ...user(`${n}-${s}-${i}`), prompt: MT.named(`${n}/${s}`, `틀 ${s}`), words: true })))))))
  const [x, y] = await Promise.all([work('x'), work('y')])
  assert.notEqual(x.trace.run.id, y.trace.run.id)
  for (const [n, { trace }] of [['x', x], ['y', y]]) {
    assert.equal(trace.run.calls, 6)
    const steps = new Map(trace.spans.filter((s) => s.kind === 'step').map((s) => [s.span_id, s.name]))
    assert.equal(steps.size, 3)
    for (const c of trace.spans.filter((s) => s.kind === 'call')) {
      const text = c.body['gen_ai.input.messages'][0].parts[0].content
      assert.equal(steps.get(c.parent_span_id), text.slice(0, 3))
      assert.ok(text.startsWith(n))
    }
  }
})

test('MT-U-02 내보낸 기록은 형식을 지킨다', async () => {
  let n = 0
  answers((b) => (said(b) === '끊김' ? { content: '{"steps": [', finish: 'length' } : said(b) === '못 읽음' ? { content: '여기 있어요' } : said(b) === '막힘' ? { status: 500, content: 'down' } : { content: `{"n":${++n}}` }))
  const { trace, value } = await MT.capture('네 가지', async () => {
    const first = await chatJson('틀', '끊김', { maxTokens: 50, prompt: MT.named('demo/plan', '틀') }).catch((e) => e)
    assert.equal(first.llm, 'cut')
    const again = await chatJson('틀', '다시', { maxTokens: 200, prompt: MT.named('demo/plan', '틀'), retryOf: first.call })
    await chatJson('틀', '못 읽음').catch(() => {})
    await chat({ ...user('막힘'), timeoutMs: 3000 }).catch(() => {})
    MT.agent('deepagents')(true)
    return again
  }, { source: 'eval' })
  assert.deepEqual(value, { n: 1 })
  follows(trace)
  const calls = trace.spans.filter((s) => s.kind === 'call')
  assert.deepEqual(calls.map((c) => c.status), ['cut', 'ok', 'error', 'error'])
  assert.deepEqual(calls[1].links, [{ span_id: calls[0].span_id, rel: 'retry_of' }])
  assert.equal(calls[0].attributes['gen_ai.request.max_tokens'], 50)
  assert.equal(calls[0].attributes['gen_ai.usage.reasoning.output_tokens'], 2)
  assert.equal(calls[2].attributes['error.type'], 'unread')
  assert.equal(calls[3].attributes['pgpt.error.status'], 500)
  assert.equal(trace.run.cuts, 1)
  assert.equal(Object.keys(trace.prompts).length, 1)
  follows(JSON.parse(fs.readFileSync(new URL('../../docs/model-call-trace/example.json', import.meta.url), 'utf8')))
})

test('MT-U-03 한 실행은 회사나 사람을 섞지 않는다', async () => {
  answers(() => ({}))
  MT._test.reset(); MT.start()
  const was = config.tenantId
  try {
    await U.withRun(async () => {
      for (const userId of ['a', 'b']) await U.withUsage({ ...U.usage(), userId }, () => chat(user('말')))
    })
    const [one, two] = MT._test.pending()
    assert.notEqual(one.run, two.run)
    assert.deepEqual([one.user, two.user], ['a', 'b'])
    assert.ok(one.tenant === two.tenant)
  } finally { assert.equal(config.tenantId, was); MT._test.reset() }
})

test('MT-U-04 비밀값은 지우고 그림은 종류와 크기만', async () => {
  answers(() => ({ content: '비밀번호는 hunter22 입니다' }))
  const secrets = [`GOCSPX-${'q'.repeat(28)}`, '-----BEGIN PRIVATE KEY-----\nMIIEcutoffkey', 'sk-abcdefghijklmnopqrstuvwx1234', 'AKIAABCDEFGHIJKLMNOP', 'password: hunter22', '"api_key":"zzzz9999"', '4111 1111 1111 1111', 'https://a.test/x?token=abcdef123456&q=1']
  const { trace } = await MT.capture('비밀', () => chat({ messages: [{ role: 'user', content: [{ type: 'text', text: secrets.join('\n') }, { type: 'image_url', image_url: { url: `data:image/png;base64,${'A'.repeat(4000)}` } }] }], prompt: MT.named('a/b', 't'), words: true }))
  follows(trace)
  const text = JSON.stringify(trace)
  for (const s of ['abcdefghijklmnopqrstuvwx1234', 'AKIAABCDEFGHIJKLMNOP', 'hunter22', 'zzzz9999', '4111 1111', 'abcdef123456', 'AAAAAAAA', 'qqqqqqqq']) assert.ok(!text.includes(s), s)
  assert.deepEqual(trace.spans[0].body['gen_ai.input.messages'][0].parts[1], { type: 'media', media_type: 'image/png', bytes: 3000 })
})

test('MT-U-05 본문은 스스로 밝힌 호출만', () => {
  const at = Date.now(), person = { days: 7, since: at - 1000 }
  const call = (more = {}) => ({ at, mayKeep: true, prompt: { name: 'a/b' }, thread: 't', feature: 'chat', job: null, body: { sent: [{ role: 'user', parts: [{ type: 'text', content: '말' }] }] }, ...more })
  assert.equal(bodyFor(call(), person).until, at + 7 * 86400_000)
  assert.equal(bodyFor(call(), null).why, 'off')
  assert.equal(bodyFor(call({ at: at - 5000 }), person).why, 'off') // before it was turned on
  assert.equal(bodyFor(call({ mayKeep: false }), person).why, 'excluded')
  assert.equal(bodyFor(call({ mayKeep: undefined }), person).why, 'excluded') // a new feature that says nothing
  assert.equal(bodyFor(call({ prompt: null }), person).why, 'excluded')
  assert.equal(bodyFor(call({ thread: null }), person).why, 'excluded')
  for (const feature of NO_BODY.features) assert.equal(bodyFor(call({ feature }), person).why, 'excluded', feature)
  for (const job of NO_BODY.jobs) assert.equal(bodyFor(call({ job }), person).why, 'excluded', job)
  for (const f of ['browser', 'mail', 'meeting', 'speech', 'local_agent']) assert.ok(NO_BODY.features.has(f), f)
  for (const j of ['browser_step', 'agent_tool', 'pdf_pages', 'video_read', 'company_data', 'mail_draft']) assert.ok(NO_BODY.jobs.has(j), j)
  // what a tool brought, repeated in a later call's messages
  const tool = { role: 'tool', parts: [{ type: 'tool_call_response', id: '1', response: '메일 글' }] }, asked = { role: 'assistant', parts: [{ type: 'tool_call', id: '1', name: 'mail_read', arguments: '{}' }] }
  for (const m of [tool, asked]) assert.equal(bodyFor(call({ body: { sent: [m, ...call().body.sent] } }), person).why, 'excluded')
  assert.equal(bodyFor(call({ job: 'goals_draft' }), person).until, at + 86400_000)
})

test('MT-U-05b 도구가 가져온 글이 섞인 호출의 말은 기억에도 두지 않는다', async () => {
  answers(() => ({}))
  MT._test.reset(); MT.start()
  try {
    await U.withUsage({ userId: 'a', feature: 'chat', thread: 't', run: U.newRun() }, async () => {
      const o = { prompt: MT.named('a/b', 't'), words: true }
      await chat({ messages: [{ role: 'assistant', content: null, tool_calls: [{ id: '1', type: 'function', function: { name: 'mail_read', arguments: '{}' } }] }, { role: 'tool', tool_call_id: '1', content: '메일 글' }], ...o })
      await chat({ ...user('내 말'), ...o })
      await chat(user('밝히지 않은 말'))
    })
    assert.deepEqual(MT._test.pending().map((s) => [s.kept.why, !!s.body]), [['excluded', false], ['off', true], ['excluded', false]])
  } finally { MT._test.reset() }
})

test('MT-U-06 넘긴 표식은 이어지고 틀린 표식은 새 실행이 된다', async () => {
  await U.withRun(async () => {
    const back = U.carriedRun(U.carryRun())
    assert.equal(back.id, U.currentRun().id)
    assert.equal(back.span, 'ab'.repeat(8))
  }, { ...U.newRun(), span: 'ab'.repeat(8) })
  for (const bad of [null, '', 'x', '00-1-2-01', `01-${'a'.repeat(32)}-${'b'.repeat(16)}-01`, `00-${'z'.repeat(32)}-${'b'.repeat(16)}-01`]) assert.match(U.carriedRun(bad).id, /^[0-9a-f]{32}$/)
  assert.equal(await U.withRun(() => U.currentRun(), { ...U.newRun(), at: Date.now() - 7 * 3600_000 }), null)
})

test('MT-U-08 흘려받는 답도 쓴 토큰과 끊긴 까닭이 남고, 토큰을 세어 주지 않는 곳에는 그 말을 빼고 다시 묻는다', async () => {
  const was = globalThis.fetch, seen = []
  globalThis.fetch = async (url, init) => {
    const b = JSON.parse(init.body); seen.push(b)
    if (b.model === 'plain-stream' && b.stream_options) return new Response('{"error":"Unrecognized request argument supplied: stream_options"}', { status: 400 })
    const lines = [{ choices: [{ delta: { content: '반쯤' } }] }, { choices: [{ delta: {}, finish_reason: 'length' }] }, ...(b.stream_options ? [{ choices: [], usage: { prompt_tokens: 7, completion_tokens: 90, completion_tokens_details: { reasoning_tokens: 60 } } }] : [])]
    return new Response(`${lines.map((l) => `data: ${JSON.stringify(l)}\n\n`).join('')}data: [DONE]\n\n`)
  }
  try {
    for (const model of ['counts-stream', 'plain-stream']) {
      const { value, trace } = await MT.capture('흘려받기', () => chatStream({ ...user('말'), model, maxTokens: 90 }))
      follows(trace)
      const a = trace.spans[0].attributes
      assert.deepEqual([value.content, trace.spans[0].status, a['gen_ai.usage.output_tokens'], a['gen_ai.usage.reasoning.output_tokens']], ['반쯤', 'cut', ...(model === 'counts-stream' ? [90, 60] : [undefined, undefined])])
    }
    assert.equal(seen.at(-1).stream_options, undefined)
  } finally { globalThis.fetch = was }
})

test('MT-U-09 맡긴 일: 사람이 멈추면 멈춤이고, 응답이 없거나 실패하면 오류다', async () => {
  for (const [args, status, type, errors] of [[[true], 'ok', undefined, 0], [[false, 'aborted'], 'error', 'aborted', 0], [[true, 'aborted'], 'error', 'aborted', 0], [[false, 'timeout'], 'error', 'timeout', 1], [[false], 'error', undefined, 1]]) {
    const { trace } = await MT.capture('맡김', async () => MT.agent('deepagents')(...args))
    follows(trace)
    assert.deepEqual([trace.spans[0].status, trace.spans[0].attributes['error.type'], trace.run.errors], [status, type, errors])
  }
})

test('MT-U-10 폴더 작업을 맡긴 것도 한 칸이고, 흐름 속의 오류와 기한 넘김을 가른다', async () => {
  const { runAgent } = await import('../lib/folders/runner.js')
  const was = globalThis.fetch
  const one = async (lines, signal) => {
    globalThis.fetch = async (url, init) => { if (init.signal?.aborted) throw init.signal.reason; return new Response(lines.map((l) => `data: ${JSON.stringify(l)}\n`).join('')) }
    const { trace } = await MT.capture('맡김', () => runAgent({ jwt: 'j', user: { id: 'u' }, conversationId: 'c', message: '고쳐 줘', signal }))
    follows(trace)
    assert.ok(!JSON.stringify(trace).includes('고쳐 줘'))
    return trace.spans.map((s) => [s.kind, s.status, s.attributes['error.type']])
  }
  try {
    assert.deepEqual(await one([{ type: 'token', content: '했어요' }]), [['agent', 'ok', undefined]])
    assert.deepEqual(await one([{ type: 'error', message: 'x' }]), [['agent', 'error', undefined]])
    assert.deepEqual(await one([], AbortSignal.abort()), [['agent', 'error', 'aborted']])
    assert.deepEqual(await one([], AbortSignal.abort(new DOMException('t', 'TimeoutError'))), [['agent', 'error', 'timeout']])
  } finally { globalThis.fetch = was }
})

test('MT-U-11 판정을 다시 물으면 한 단계 아래에 서고 앞 호출을 가리킨다', async () => {
  let n = 0
  answers((b) => (n++ ? { content: JSON.stringify({ key: 'a', confidence: 0.9 }) } : { content: '읽을 수 없는 답' }))
  const { value, trace } = await MT.capture('판정', () => firmJudge({ state: '상황', question: '무엇?', options: [{ key: 'a', label: '가' }, { key: 'b', label: '나' }] }))
  follows(trace)
  assert.equal(value.probabilities.a, 0.9)
  const [st] = trace.spans.filter((s) => s.kind === 'step'), calls = trace.spans.filter((s) => s.kind === 'call')
  assert.deepEqual(calls.map((s) => s.parent_span_id), [st.span_id, st.span_id])
  assert.deepEqual(calls[1].links, [{ span_id: calls[0].span_id, rel: 'retry_of' }])
})

test('MT-U-12 테이블이 아직 없으면 그렇다고 답하고, 일은 그대로 된다', async () => {
  const missing = Object.assign(new Error('relation "pro_model_runs" does not exist'), { code: '42P01' })
  const app = express()
  app.use(modelTraceRoutes((req, res, next) => { req.user = { id: 'u' }; next() }, { isAdmin: async () => true, lib: { readSettings: async () => { throw missing }, listRuns: async () => { throw missing } } }))
  const s = app.listen(0); await new Promise((r) => s.once('listening', r))
  try {
    for (const p of ['settings', 'runs']) { const r = await real(`http://127.0.0.1:${s.address().port}/api/admin/model-trace/${p}`); assert.deepEqual([r.status, (await r.json()).code], [503, 'not-ready']) }
  } finally { s.close() }
  const was = quickPool.query, warn = console.warn
  quickPool.query = async () => { throw missing }; console.warn = () => {}
  answers(() => ({}))
  MT._test.reset(); MT.start()
  try {
    assert.equal((await chat(user('말'))).content, 'ok')
    await MT.flush()
    assert.equal((await chat(user('말'))).content, 'ok')
    assert.equal(MT._test.pending().length, 0) // nothing piles up while they are missing
  } finally { quickPool.query = was; console.warn = warn; MT._test.reset() }
})

test('MT-U-13 브라우저 판정을 다시 물으면 앞 호출을 가리킨다', async () => {
  let n = 0
  answers(() => (n++ ? { content: JSON.stringify({ key: 'look', confidence: 0.9 }) } : { content: '읽을 수 없는 답' }))
  const { trace } = await MT.capture('판정', () => hedgedRead(readEffect, { kind: 'press', control: '보기', site: 'a.test', said: ['보여 줘'] }, {}, 3000))
  follows(trace)
  assert.deepEqual(trace.spans[1].links, [{ span_id: trace.spans[0].span_id, rel: 'retry_of' }])
})

test('MT-U-14 앞단 계획과 라우터: 틀은 실제로 보낸 지시이고, 사람 · 회사의 말은 없으며, 다시 부르면 앞 호출을 가리킨다', async () => {
  const { frontPlan } = await import('../lib/turnPlan.js')
  const plan = JSON.stringify({ understood: '정리', steps: [{ text: '읽기' }], tier: 'light', certainty: 'sure', talk: false })
  const front = async (a) => {
    let n = 0
    answers(() => ({ content: n++ ? plan : '읽을 수 없는 답' }))
    const { trace } = await MT.capture('앞단', () => frontPlan({ text: '가나정밀 견적 정리해 줘', front: 'front-m', fast: 'fast-m', ...a }))
    const calls = trace.spans.filter((s) => s.kind === 'call')
    assert.deepEqual(calls[1].links, [{ span_id: calls[0].span_id, rel: 'retry_of' }])
    return Object.values(trace.prompts)[0]
  }
  const [chatRoom, project, ways] = [await front({}), await front({ project: true, note: '[계획] 가나정밀' }), await front({ project: true, ways: '윤가람의 방식' })]
  assert.equal(new Set([chatRoom, project, ways].map((p) => p.version)).size, 3)
  const { routeTurn } = await import('../lib/agent.js')
  const route = async (a) => {
    const seen = []
    await routeTurn({ user: { id: '00000000-0000-4000-8000-000000000000' }, session: { access_token: '' }, hist: [{ role: 'user', content: '안녕' }], now: '2026-12-28 09:00', call: async (o) => { seen.push(o); return { content: 'DELEGATE' } }, ...a })
    const { prompt, messages } = seen[0]
    return { t: prompt.template, sent: messages[0].content }
  }
  const [r, p, short, t] = [await route({}), await route({ plan: '가나정밀 계획', inProject: true }), await route({ reply: true }), await route({ tasks: ['가나정밀 견적'] })]
  assert.equal(new Set([r.t, p.t, short.t, t.t]).size, 4)
  // (the same words as were sent, but for the marks)
  assert.equal(r.t.split(/\n?\{\{\w+\}\}/).every((part) => r.sent.includes(part)), true)
  assert.match(t.t, /\{\{tasks\}\}/); assert.match(t.sent, /가나정밀 견적/)
  for (const x of [chatRoom.template, project.template, ways.template, r.t, p.t, t.t]) assert.doesNotMatch(x, /가나정밀|윤가람|2026-12-28/)
})

test('MT-U-07 켜지 않은 프로세스는 남기지 않는다', async () => {
  answers(() => ({}))
  MT._test.reset()
  await chat(user('말'))
  assert.equal(MT._test.pending().length, 0)
  process.env.PRO_MODEL_TRACE = 'off'
  try { MT.start(); await chat(user('말')); assert.equal(MT._test.pending().length, 0) } finally { delete process.env.PRO_MODEL_TRACE; MT._test.reset() }
})

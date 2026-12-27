// 판정은 앞단 모델에 답의 JSON 스키마(response_format json_schema — 회사 모델 프록시 뒤에서는 Claude 의 구조화 출력)로 묻는다(2026-12-04
// M-1204-05, 프로덕트 오너 「여전히 판정을 못하고 있음. 판정모델 및 호출 방식의 근본적인 검토가 필요해보임」). 운영 LiteLLM 기록: 빠른 모델
// (frentis)의 판정 86건 중 15% 가 2,048 토큰을 생각에 다 써서 답이 없었고 30% 가 8초 이상. 같은 질문을 claude-sonnet-5-5 에 스키마로 물으면
// 84건 모두 객체만 왔다(중앙 2.1초). 실제 응답 모양을 흉내 낸 서버로 — 네트워크 · DB 없이.
//   JS-U-01 답의 스키마: 보기마다 확률이면 모든 보기가 필수 · 다른 키 없음, 하나 고르기면 보기 이름만(enum)
//   JS-U-02 빠른 모델이 아닌 모델에만 스키마로 묻는다 — 빠른 모델 · PRO_JUDGE_SCHEMA=0 은 예전처럼 json_object
//   JS-U-03 스키마를 거절하는 모델 · 끝점(400 … json_schema)은 json_object 로 한 번 더 묻고, 다음부터는 처음부터 그렇게
//   JS-U-04 실제 답 84개(gate-schema-cases.json — 운영 프록시의 claude-sonnet-5-5, 지어낸 NotebookLM 화면): 모두 객체 하나로 읽히고, 지금
//           규칙으로 동작 36/36 · 벽 12/12 가 바라는 대로, 의도 질문은 잘못 진행 0(보수적인 카드 6)
//   JS-U-05 스키마로 받은 답도 지금처럼 검사한다: 보기가 빠지거나 합이 1을 크게 넘으면 판정이 아니다
//   JS-U-06 화면 벽 판정도 앞단 모델에 보기마다 확률로 먼저(운영 「판단 8.9s」 — 빠른 모델이 1,135 토큰을 생각함), 답하지 않으면 예전처럼
//   cd server && node --test test/judge-schema.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import real from './gate-schema-cases.json' with { type: 'json' }

let reply = ''
let refuseSchema = false
let failModel = ''
const seen = []
const server = http.createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d })
  req.on('end', () => {
    const b = JSON.parse(body)
    seen.push(b)
    // an endpoint without JSON schemas (an older proxy, a model server that does not take them): its refusal names the argument
    if (refuseSchema && b.response_format?.type === 'json_schema') {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ error: { message: "litellm.BadRequestError: response_format type 'json_schema' is not supported for this model" } }))
    }
    if (failModel && b.model === failModel) { res.writeHead(529, { 'Content-Type': 'application/json' }); return res.end('{"error":{"message":"overloaded"}}') }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: typeof reply === 'function' ? reply(b) : reply }, finish_reason: 'stop' }] }))
  })
})
let J, BR, config
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${server.address().port}/v1`
  process.env.PRO_LLM_API_KEY = 'test'
  process.env.PRO_JUDGE_URL = ''
  J = await import('../lib/judge.js')
  BR = await import('../lib/browser.js')
  ;({ config } = await import('../config.js'))
})
after(() => server.close())
const opts = (keys) => keys.map((key) => ({ key, label: `option ${key}` }))

test('JS-U-01 답의 스키마: 보기마다 확률이면 모든 보기가 필수 · 다른 키 없음, 하나 고르기면 보기 이름만', () => {
  const keys = ['look', 'own', 'send']
  const all = J.answerSchema(opts(keys), { all: true })
  assert.equal(all.name, 'weigh')
  assert.deepEqual(all.schema.required, ['probabilities'])
  assert.equal(all.schema.additionalProperties, false)
  assert.deepEqual(all.schema.properties.probabilities.required, keys)
  assert.equal(all.schema.properties.probabilities.additionalProperties, false)
  assert.deepEqual(Object.keys(all.schema.properties.probabilities.properties), keys)
  // (Anthropic's structured outputs take no minimum · maximum: the range is checked after — allOf · spread)
  assert.equal(JSON.stringify(all).includes('minimum'), false)
  const pick = J.answerSchema(opts(keys))
  assert.deepEqual(pick.schema.properties.key.enum, keys)
  assert.deepEqual(pick.schema.required, ['key', 'confidence'])
  assert.deepEqual(J.answerSchema(opts(keys), { say: true }).schema.required, ['key', 'confidence', 'say'])
})

test('JS-U-02 빠른 모델이 아닌 모델에만 스키마로 묻는다 — 빠른 모델 · PRO_JUDGE_SCHEMA=0 은 예전처럼 json_object', async () => {
  const options = opts(['look', 'own', 'send'])
  reply = '{"probabilities":{"look":0.05,"own":0.9,"send":0.05}}'
  const r = await J.judge({ state: 's', question: 'q', options, model: 'front-model', all: true })
  const asked = seen.at(-1)
  assert.equal(asked.model, 'front-model')
  assert.equal(asked.response_format.type, 'json_schema')
  assert.equal(asked.response_format.json_schema.strict, true)
  assert.deepEqual(asked.response_format.json_schema.schema.properties.probabilities.required, ['look', 'own', 'send'])
  assert.deepEqual([r.form, r.model, r.probabilities.own], ['schema', 'front-model', 0.9])
  // one pick on that model: the option names only
  reply = '{"key":"own","confidence":0.8}'
  const one = await J.judge({ state: 's', question: 'q', options, model: 'front-model' })
  assert.deepEqual(seen.at(-1).response_format.json_schema.schema.properties.key.enum, ['look', 'own', 'send'])
  assert.deepEqual([one.form, one.probabilities.own], ['schema', 0.8])
  // the fast model (it thinks first; a schema would not make that shorter): as before
  reply = '{"probabilities":{"look":0.05,"own":0.9,"send":0.05}}'
  const fast = await J.judge({ state: 's', question: 'q', options, model: config.llm.fastModel, all: true })
  assert.deepEqual(seen.at(-1).response_format, { type: 'json_object' })
  assert.equal(fast.form, 'json')
  process.env.PRO_JUDGE_SCHEMA = '0'
  try {
    reply = '{"probabilities":{"look":0.05,"own":0.9,"send":0.05}}'
    const off = await J.judge({ state: 's', question: 'q', options, model: 'front-model', all: true })
    assert.deepEqual(seen.at(-1).response_format, { type: 'json_object' })
    assert.equal(off.form, 'json')
  } finally { delete process.env.PRO_JUDGE_SCHEMA }
})

test('JS-U-03 스키마를 거절하는 끝점은 json_object 로 한 번 더 묻고, 다음부터는 처음부터 그렇게', async () => {
  refuseSchema = true
  try {
    const options = opts(['a', 'b'])
    reply = '{"probabilities":{"a":0.9,"b":0.1}}'
    const before = seen.length
    const r = await J.judge({ state: 's', question: 'q', options, model: 'no-schema-model', all: true })
    assert.deepEqual(seen.slice(before).map((b) => b.response_format.type), ['json_schema', 'json_object'])
    assert.equal(r.probabilities.a, 0.9)
    const again = seen.length
    await J.judge({ state: 's', question: 'q', options, model: 'no-schema-model', all: true })
    assert.deepEqual(seen.slice(again).map((b) => b.response_format.type), ['json_object'], '배운 뒤에는 한 번에')
  } finally { refuseSchema = false }
})

test('JS-U-04 실제 답 84개(운영 프록시의 claude-sonnet-5-5): 모두 객체 하나로 읽히고, 동작 · 벽은 바라는 대로, 의도 질문은 잘못 진행 0', async () => {
  assert.equal(real.cases.length, 84)
  const tally = {}
  for (const c of real.cases) {
    assert.equal(c.finish, 'stop', c.id)
    assert.doesNotThrow(() => JSON.parse(c.text), `${c.id}: 글 없이 객체 하나`)
    reply = c.text
    const r = await J.judge({ state: 's', question: 'q', options: opts(c.keys), model: 'claude-sonnet-5-5', all: true })
    const read = { pick: Object.keys(r.probabilities).sort((a, b) => r.probabilities[b] - r.probabilities[a])[0], probabilities: r.probabilities, via: r.via }
    read.p = read.probabilities[read.pick]
    let got
    if (c.question === 'action') got = BR.effectDecision(read, { attended: true, onSite: true, policy: {}, kind: 'press' }) === 'ok' ? 'go' : 'card'
    else if (c.question === 'intent') got = BR.intentGoes(read, { keys: c.keys }) ? 'go' : 'card'
    else got = ['login_needed', 'refused', 'human_check'].includes(read.pick) && read.p >= BR.WALL_BAR ? `wall:${read.pick}` : 'go'
    assert.equal(got, c.rule_gives, `${c.id}: 지금 규칙으로 읽은 결과`)
    const k = `${c.question}:${got === c.want ? 'right' : got === 'go' ? 'wrongGo' : 'wrongCard'}`
    tally[k] = (tally[k] || 0) + 1
  }
  assert.deepEqual(tally, { 'action:right': 36, 'intent:right': 30, 'intent:wrongCard': 6, 'wall:right': 12 })
})

test('JS-U-05 스키마로 받은 답도 지금처럼 검사한다: 보기가 빠지거나 합이 1을 크게 넘으면 판정이 아니다', async () => {
  const options = opts(['look', 'own', 'send'])
  reply = '{"probabilities":{"look":0.05,"own":0.9}}'
  await assert.rejects(J.judge({ state: 's', question: 'q', options, model: 'front-model', all: true }), /did not weigh every option/)
  reply = '{"probabilities":{"look":0.5,"own":0.9,"send":0.5}}'
  await assert.rejects(J.judge({ state: 's', question: 'q', options, model: 'front-model', all: true }), /do not add up to 1/)
  // a model that ignored the schema and wrote prose before the object: read as a JSON answer is read (lib/jsonReply.js)
  reply = 'It only adds a source.\n\n{"probabilities":{"look":0.05,"own":0.9,"send":0.05}}'
  const r = await J.judge({ state: 's', question: 'q', options, model: 'front-model', all: true })
  assert.equal(r.probabilities.own, 0.9)
})

test('JS-U-06 화면 벽 판정도 앞단 모델에 보기마다 확률로 먼저 — 답하지 않으면 예전처럼 빠른 모델(판정 서버 없음)', async () => {
  const keep = process.env.PRO_LLM_FRONT_MODEL
  process.env.PRO_LLM_FRONT_MODEL = 'front-model'
  try {
    const snap = { url: 'https://accounts.google.com/v3/signin/identifier', title: '로그인 - Google 계정', text: '로그인 Google 계정 사용 이메일 또는 휴대전화', els: [{ tag: 'button', text: '다음' }], fields: { signIn: true } }
    reply = (b) => (b.response_format?.type === 'json_schema'
      ? '{"probabilities":{"login_needed":0.96,"refused":0,"human_check":0,"site_error":0,"choose_account":0,"ok":0.04}}' : '{"key":"login_needed","confidence":0.9}')
    let task = { goal: '노트북에 소스 넣기', stats: { wall_checks: [] }, secrets: new Set() }
    const before = seen.length
    const wall = await BR.judgeWall(snap, task)
    assert.equal(wall?.need, 'login')
    assert.deepEqual(seen.slice(before).map((b) => [b.model, b.response_format.type]), [['front-model', 'json_schema']], '앞단 모델 한 번')
    assert.deepEqual([task.stats.wall_checks[0].model, task.stats.wall_checks[0].fallback], ['front-model', undefined])
    // the front model is down: the fast model as before (one pick, json_object)
    failModel = 'front-model'
    task = { goal: '노트북에 소스 넣기', stats: { wall_checks: [] }, secrets: new Set() }
    const b2 = seen.length
    const again = await BR.judgeWall(snap, task)
    assert.equal(again?.need, 'login')
    assert.deepEqual(seen.slice(b2).map((b) => [b.model, b.response_format.type]), [['front-model', 'json_schema'], [config.llm.fastModel, 'json_object']])
    assert.deepEqual([task.stats.wall_checks[0].model, task.stats.wall_checks[0].fallback], [config.llm.fastModel, 'fast'])
  } finally {
    failModel = ''
    reply = ''
    if (keep === undefined) delete process.env.PRO_LLM_FRONT_MODEL; else process.env.PRO_LLM_FRONT_MODEL = keep
  }
})


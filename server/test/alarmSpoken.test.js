// 말로 정한 알림 등급이 그대로 (change notification-urgency-levels — 2026-12-19 피드백 「말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을
// 긴급 등으로 말로 설정하면 그렇게 설정되어야한다」). 사람의 말에서 등급을 읽는 것은 앞단 라우터 모델이다(lib/agent.js routeTurn) — 이 시험은
// 가짜 OpenAI 형식 서버로, 라우터에 가는 도구의 꼴과 돌아온 인자를 본다(실제 모델이 등급을 읽는지는 eval/alarmSpoken — 사례만, 오케스트레이터가
// 실제 모델로 돌림). 저장 · 칩은 test/noticeLevels.test.js NL-S-02~04.
//   NL-S-05 라우터의 schedule_task 에 alarm(urgent · normal · info, 사람이 말했을 때만 — 필수 아님)
//   NL-S-06 라우터의 set_schedule_alarm(schedule · level · ack) — 이미 있는 예약의 등급을 말로 바꾸기, 예약 목록 줄이 그 도구를 말함
//   NL-S-07 라우터가 돌려준 인자가 그대로 온다(말로 정한 긴급 · 바꾸기)
//   NL-S-09 settleAlarmTool — 「알림 등급 바꾸기」가 그 사람의 예약을 꼭 같게(id · 이름) 가리킬 때만 그 예약, 아니면 같은 말을 예약 도구만 두고
//           다시 읽어 새 예약이면 그것으로(실제 모델 평가 3회차: 「매주 금요일 … 정리해서 알려 주는데, 이건 참고로만」이 없는 예약 바꾸기로 감),
//           아니면 이 대화의 예약(target null) — 이름이 겹친다고(「주간 매출 정리」 ⊃ 「매출 정리」) 다른 예약을 고르지 않음
//   NL-S-10 routeTurn only — 다시 읽을 때 고를 수 있는 도구는 schedule_task 하나
//   NL-S-11 confirmChange — 이미 있는 예약을 바꾸기 전 곁의 판정(실제 모델 평가 4회차: 라우터가 「every morning at 9 … urgent」에 기존 예약의
//           id 를 정확히 넣음) — changeMin 이상의 「바꾸기」만, 읽지 못하면 바꾸지 않음
//   NL-S-08 느린 라우터에 두 번째로 물을 때는 긴 생각이 들어갈 자리(토큰 상한 4,000), 상한에서 잘려 도구 없이 끝난 답은 DELEGATE 가 아니라
//           라우터 실패(null) — 실제 모델 평가에서 두 번째 물음 뒤 DELEGATE 가 모두 같은 ~16초(1,500 토큰 상한)에 왔다
//   cd server && NODE_PATH=<word-extractor 가 있는 node_modules> node --test test/alarmSpoken.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

let respond = () => ({ content: 'DELEGATE' })
const calls = []
const server = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d })
  req.on('end', async () => {
    const b = JSON.parse(raw || '{}')
    calls.push(b)
    const r = (await respond(b)) || {}
    let closed = false
    res.on('close', () => { closed = true })
    if (r.delay) await new Promise((ok) => setTimeout(ok, r.delay))
    if (closed) return
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: r.content ?? null, ...(r.tool_calls ? { tool_calls: r.tool_calls } : {}) }, finish_reason: r.finish || 'stop' }] }))
  })
})

let A, lang
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${server.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_FAST_MODEL: 'fast-m',
    PRO_LLM_FRONT_MODEL: 'front-m', PRO_LLM_KEYS: 'off', PRO_ROUTER_HINT_MS: '200', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9' })
  A = await import('../lib/agent.js')
  lang = await import('../lib/lang.js')
})
after(async () => {
  server.close()
  const { pool } = await import('../lib/supa.js')
  await pool.end().catch(() => {})
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

const user = { id: '00000000-0000-0000-0000-0000000000ac', name: '정하윤' }
const session = { access_token: 'test' }
const tool = (body, name) => (body.tools || []).find((t) => t.function.name === name)?.function
const call = (name, args) => ({ tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] })

test('NL-S-05 schedule_task 에 alarm — 세 등급, 사람이 말했을 때만(필수 아님)', async () => {
  respond = () => ({ content: 'DELEGATE' })
  calls.length = 0
  await A.routeTurn({ user, session, hist: [{ role: 'user', content: '매일 아침 9시에 서버 점검해 줘' }], now: 'now' })
  const st = tool(calls.at(-1), 'schedule_task')
  assert.ok(st, 'schedule_task offered')
  assert.deepEqual(st.parameters.properties.alarm.enum, ['urgent', 'normal', 'info'])
  assert.ok(!st.parameters.required.includes('alarm'), 'left out when nothing was said')
  assert.match(st.parameters.properties.alarm.description, /only when their own words/)
  // (the boundary with set_schedule_alarm is in both descriptions — a new task that says its level is still a new task: real-model eval r1)
  assert.match(st.description, /still this tool, with that level in alarm/)
  assert.match(st.description, /set_schedule_alarm/)
})

test('NL-S-06 set_schedule_alarm — 이미 있는 예약의 등급을 말로, schedule · level · ack 필수', async () => {
  respond = () => ({ content: 'DELEGATE' })
  calls.length = 0
  await A.routeTurn({ user, session, hist: [{ role: 'user', content: '그거 바꿔 줘' }], now: 'now' })
  const sa = tool(calls.at(-1), 'set_schedule_alarm')
  assert.ok(sa, 'set_schedule_alarm offered')
  assert.deepEqual(sa.parameters.properties.level.enum, ['urgent', 'normal', 'info'])
  assert.deepEqual(sa.parameters.required, ['schedule', 'level', 'ack'])
  assert.match(sa.description, /EXISTING/)
  assert.match(sa.description, /it is a new task: schedule_task with alarm, never this tool/)
  // (English screen: the same tool, English words for what a person reads)
  calls.length = 0
  await lang.withLang('en', () => A.routeTurn({ user, session, hist: [{ role: 'user', content: 'change that' }], now: 'now' }))
  assert.ok(tool(calls.at(-1), 'set_schedule_alarm'))
})

test('NL-S-07 라우터가 읽은 등급이 인자로 그대로 온다 — 새 예약의 alarm, 이미 있는 예약의 level', async () => {
  respond = () => call('schedule_task', { name: '서버 점검', cron: '0 9 * * *', prompt: '서버 상태 확인, 문제 있으면 알림', alarm: 'urgent', ack: '네, 매일 9시에 점검할게요.' })
  let r = await A.routeTurn({ user, session, hist: [{ role: 'user', content: '매일 9시에 서버 점검하고 문제 있으면 긴급으로 알려 줘' }], now: 'now' })
  assert.equal(r.call.function.name, 'schedule_task')
  assert.equal(r.args.alarm, 'urgent')
  respond = () => call('set_schedule_alarm', { schedule: '서버 점검', level: 'info', ack: '참고로 바꿀게요.' })
  r = await A.routeTurn({ user, session, hist: [{ role: 'user', content: '서버 점검 알림은 참고로만 해 줘' }], now: 'now' })
  assert.equal(r.call.function.name, 'set_schedule_alarm')
  assert.deepEqual([r.args.schedule, r.args.level], ['서버 점검', 'info'])
})

test('NL-S-08 느린 라우터의 두 번째 물음 — 토큰 상한 4,000, 상한에서 잘려 도구 없이 끝나면 라우터 실패(null)', async () => {
  const toolJudge = async () => ({ probabilities: { tool: 0.97, agent: 0.03 }, choice: 'tool' })
  const hist = [{ role: 'user', content: '매일 9시에 서버 점검하고 문제 있으면 긴급으로 알려 줘' }]
  // the first ask is slow (past its limit), the second one answers with the tool: asked with room for a long deliberation
  let n = 0
  respond = () => (n++ === 0 ? { delay: 800, content: 'DELEGATE' } : call('schedule_task', { name: '서버 점검', cron: '0 9 * * *', prompt: '서버 점검', alarm: 'urgent', ack: '네' }))
  calls.length = 0
  let r = await A.routeTurn({ user, session, hist, now: 'now', judge: toolJudge, limitMs: 300, retryMs: 5000 })
  assert.equal(r.call.function.name, 'schedule_task')
  const asks = calls.filter((b) => (b.tools || []).length)
  assert.deepEqual(asks.map((b) => b.max_tokens), [A.ROUTER_TOKENS, A.ROUTER_RETRY_TOKENS])
  assert.ok(A.ROUTER_RETRY_TOKENS > A.ROUTER_TOKENS)
  // the second ask cut off at its cap mid-thought, no tool: not a DELEGATE — the router failed (null), counted
  const before = A.routerStats.fallbacks
  n = 0
  respond = () => (n++ === 0 ? { delay: 800, content: 'DELEGATE' } : { content: '먼저 이 요청이 예약인지 지금 할 일인지', finish: 'length' })
  r = await A.routeTurn({ user, session, hist, now: 'now', judge: toolJudge, limitMs: 300, retryMs: 5000 })
  assert.equal(r, null)
  assert.equal(A.routerStats.fallbacks, before + 1)
  // a plain DELEGATE (the router's own answer, not cut off) stays a DELEGATE
  respond = () => ({ content: 'DELEGATE' })
  r = await A.routeTurn({ user, session, hist: [{ role: 'user', content: 'RDF 트리플이 뭐야?' }], now: 'now' })
  assert.equal(r.call, null)
})

test('NL-S-09 settleAlarmTool — 꼭 같게 가리키고 곁의 판정이 「바꾸기」일 때만 그 예약, 아니면 예약 도구만 두고 다시 읽기, 그래도 아니면 확인된 이 대화의 예약 — 판정이 없으면 바꾸지 않음', async () => {
  const list = [{ id: '9f3a2c71-1111-4000-8000-000000000001', name: '노트 정리' }, { id: '4b8e0d12-2222-4000-8000-000000000002', name: '매출 정리' }]
  assert.equal(A.scheduleByArg(list, '9f3a2c71-1111-4000-8000-000000000001').name, '노트 정리')
  assert.equal(A.scheduleByArg(list, '4b8e0d12').name, '매출 정리', 'the id\'s first 8 characters (the router\'s list shows them)')
  assert.equal(A.scheduleByArg(list, ' 노트정리 ').name, '노트 정리', 'spaces aside')
  // the router's schedule line's own form 「<id 8> <name>」 (real-model eval r5) — the id's start and the name must be the same task's
  assert.equal(A.scheduleByArg(list, '9f3a2c71 노트 정리').name, '노트 정리')
  assert.equal(A.scheduleByArg(list, '9f3a2c71 매출 정리'), null, 'one task\'s id with another\'s name is neither')
  assert.equal(A.scheduleByArg(list, '9f3a2c71 주간 노트 정리'), null)
  assert.equal(A.scheduleByArg(list, '주간 매출 정리'), null, 'a name inside another is not that task')
  assert.equal(A.scheduleByArg(list, '그 알림'), null)
  assert.equal(A.scheduleByArg(list, ''), null)
  const change = (schedule) => ({ call: { function: { name: 'set_schedule_alarm', arguments: '{}' } }, args: { schedule, level: 'urgent', ack: '바꿀게요.' } })
  const newTask = { call: { function: { name: 'schedule_task', arguments: '{}' } }, args: { name: '서버 점검', cron: '0 9 * * *', prompt: '…', alarm: 'urgent', ack: '네' } }
  const none = async () => ({ call: null, args: {} })
  let asked = 0
  const reask = (r) => async () => { asked++; return r }
  const confirmed = (answer) => { const seen = []; const f = async (task, o) => { seen.push([task.name, o]); if (answer instanceof Error) throw answer; return answer }; f.seen = seen; return f }
  // named exactly and the reading beside says 「바꾸기」: that task, no second reading
  let c = confirmed(true)
  let r = await A.settleAlarmTool(change('노트 정리'), { list, reask: reask(newTask), confirm: c })
  assert.equal(r.target, list[0].id)
  assert.equal(asked, 0)
  assert.deepEqual(c.seen, [['노트 정리', { named: true, level: 'urgent' }]], 'the reading is told the level asked')
  // named exactly (by its id — eval r4) but the reading says new work, or is unsure, or gives none: never that change — read again
  for (const answer of [false, null, new Error('odds down')]) {
    asked = 0
    r = await A.settleAlarmTool(change('4b8e0d12-2222-4000-8000-000000000002'), { list, reask: reask(newTask), confirm: confirmed(answer) })
    assert.equal(asked, 1)
    assert.equal(r.call.function.name, 'schedule_task', 'the new task')
    assert.equal(r.reasked, true)
    // …and when the second reading sees no new task either: nothing changed, said as unsure
    r = await A.settleAlarmTool(change('4b8e0d12-2222-4000-8000-000000000002'), { list, reask: none, confirm: confirmed(answer) })
    assert.equal(r.call.function.name, 'set_schedule_alarm')
    assert.equal(r.target, null)
    assert.equal(r.unsure, true)
  }
  // no reading given at all: never a change
  r = await A.settleAlarmTool(change('노트 정리'), { list, reask: none })
  assert.equal(r.target, null)
  // named none of the person's: read again — new work is that new task
  asked = 0
  r = await A.settleAlarmTool(change('주간 매출 정리'), { list, reask: reask(newTask), confirm: confirmed(true) })
  assert.equal(r.reasked, true)
  // …no new task: this conversation's own task, if the reading beside confirms it too (「그 알림 …로 바꿔」)
  const own = list[1]
  c = confirmed(true)
  r = await A.settleAlarmTool(change('그 알림'), { list, reask: none, confirm: c, recent: async () => own })
  assert.equal(r.target, own.id)
  assert.deepEqual(c.seen, [['매출 정리', { recent: true, level: 'urgent' }]])
  r = await A.settleAlarmTool(change('그 알림'), { list, reask: none, confirm: confirmed(false), recent: async () => own })
  assert.equal(r.target, null)
  assert.equal(r.unsure, true)
  // …no task of this conversation: not found (not unsure)
  r = await A.settleAlarmTool(change('그 알림'), { list, reask: none, confirm: confirmed(true), recent: async () => null })
  assert.equal(r.target, null)
  assert.equal(r.unsure, false)
  // any other routing as it came
  const other = { call: { function: { name: 'run_schedule_now' } }, args: {} }
  assert.equal(await A.settleAlarmTool(other, { list, reask: async () => newTask }), other)
})

test('NL-S-11 confirmChange — 곁의 판정(첫 토큰 확률)으로 「이 예약의 세기만 바꾸라는 말인가, 새 일인가」, changeMin 이상일 때만 바꾸기, 읽지 못하면 null', async () => {
  const AL = await import('../lib/alarms.js')
  const task = { id: 't-1', name: '쇼핑몰 서버 점검', prompt: '쇼핑몰 서버 상태를 점검' }
  let got = null
  const pick = (probabilities, strategy = 'logprob') => async (state, question, options, o) => { got = { state, question, options, o }; return probabilities ? { choice: Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0][0], probabilities, confidence: Math.max(...Object.values(probabilities)), strategy } : null }
  let r = await AL.confirmChange({ text: '그 알림 긴급으로 바꿔', task: { ...task, state: { alarm: 'info' } }, level: 'urgent', recent: true, lang: 'ko' }, { pick: pick({ change: 0.93, new: 0.07 }) })
  assert.deepEqual([r.change, r.via], [true, 'logprob'])
  assert.deepEqual(got.options.map((o) => o.key), ['change', 'new'])
  assert.match(got.state, /사람이 말로 정한|이미 있는 예약의 세기를 바꾸면/)
  assert.match(got.state, /사람이 한 말: «그 알림 긴급으로 바꿔»/)
  assert.match(got.state, /이미 있는 예약: «쇼핑몰 서버 점검» — 하는 일: «쇼핑몰 서버 상태를 점검»/)
  assert.match(got.state, /방금 만들었거나 돌렸다: 예/)
  assert.match(got.state, /그 예약의 지금 세기: 참고/)
  assert.match(got.state, /라우터가 읽은 바꿀 세기: 아주 긴급/)
  // (the criteria: words that say only how to be told, with no work in them, are a change — eval r5 「노트 정리 알림은 다시 보통으로 돌려 줘」)
  assert.match(got.state, /알림을 받는 방식 · 세기만 말하면/)
  assert.match(got.question, /새로 할 일/)
  assert.equal(got.o.timeoutMs, 4000)
  // below changeMin (0.8), new work, no reading, an error: not a change
  assert.equal((await AL.confirmChange({ text: '…', task }, { pick: pick({ change: 0.7, new: 0.3 }) })).change, false)
  assert.equal((await AL.confirmChange({ text: 'every morning at 9 check our server and alert me as urgent', task }, { pick: pick({ change: 0.1, new: 0.9 }) })).change, false)
  assert.equal((await AL.confirmChange({ text: '…', task }, { pick: pick(null) })).change, null)
  assert.equal((await AL.confirmChange({ text: '…', task }, { pick: async () => { throw new Error('down') } })).change, null)
  // a model with no log-probabilities answers in JSON (one choice, its confidence)
  assert.equal((await AL.confirmChange({ text: '…', task }, { pick: async () => ({ choice: 'change', probabilities: { change: 0.9 }, confidence: 0.9, strategy: 'json' }) })).change, true)
  assert.equal((await AL.confirmChange({ text: '…', task }, { pick: async () => ({ choice: 'new', probabilities: { new: 0.9 }, confidence: 0.9, strategy: 'json' }) })).change, false)
})

test('NL-S-10 routeTurn only — 다시 읽을 때는 schedule_task 하나만', async () => {
  respond = () => ({ content: 'DELEGATE' })
  calls.length = 0
  await A.routeTurn({ user, session, hist: [{ role: 'user', content: '매주 금요일 오후 5시에 주간 매출 정리해서 알려 주는데, 이건 참고로만 알려 줘' }], now: 'now', only: ['schedule_task'] })
  assert.deepEqual((calls.at(-1).tools || []).map((t) => t.function.name), ['schedule_task'])
})

test('NL-S-12 두 번째 읽기(REASK)는 한 번에 길게 — 6초 첫 물음 없이 30초 · 토큰 상한 4,000, 시간이 넘으면 다시 묻지 않고 null', async () => {
  assert.deepEqual(A.REASK.only, ['schedule_task'])
  assert.equal(A.REASK.limitMs, A.ROUTER_REASK_MS)
  assert.equal(A.REASK.tokens, A.ROUTER_RETRY_TOKENS)
  assert.equal(A.REASK.retry, false)
  const hist = [{ role: 'user', content: 'every morning at 9 check our server and alert me as urgent if anything is wrong' }]
  // answers within its limit: one ask, the long cap, schedule_task alone
  respond = () => call('schedule_task', { name: 'Morning server check', cron: '0 9 * * *', prompt: 'check', alarm: 'urgent', ack: 'OK' })
  calls.length = 0
  let r = await A.routeTurn({ user, session, hist, now: 'now', ...A.REASK })
  assert.equal(r.call.function.name, 'schedule_task')
  const asks = calls.filter((b) => (b.tools || []).length)
  assert.deepEqual(asks.map((b) => [b.max_tokens, b.tools.map((t) => t.function.name)]), [[A.ROUTER_RETRY_TOKENS, ['schedule_task']]])
  // runs out of its time: not asked again — null (nothing changed, said so)
  respond = () => ({ delay: 800, content: 'DELEGATE' })
  calls.length = 0
  let judged = 0
  r = await A.routeTurn({ user, session, hist, now: 'now', ...A.REASK, limitMs: 300, judge: async () => { judged++; return { probabilities: { tool: 0.99, agent: 0.01 } } } })
  assert.equal(r, null)
  assert.equal(calls.filter((b) => (b.tools || []).length).length, 1, 'one ask only')
  assert.equal(judged, 0)
})


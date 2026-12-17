import test from 'node:test'
import assert from 'node:assert/strict'
import { retryForChat } from '../lib/modelRetryRuns.js'
import { runSteps } from '../lib/modelRetry.js'
import { fixture, policy } from './modelRetryFixture.mjs'
import { saveUnsent, loadUnsent } from '../../src/sendQueue.js'

const user = { id:'a' }
const room = { kind:'chat', user_id:user.id }
const body = { text:'다음 주 계획', modelRetry:{ job:'plan', external:true } }
const request = { job:'answer', text:'설명해 줘', signal:new AbortController().signal, policy, external:true }
const ok = { status:'ok', sections:{ 답변:'결론입니다', 근거:'참고 사항입니다' } }
const response = data => ({ finish:'stop', content:JSON.stringify(data) })
test('승급 경계 • 거절, 도구, 추가 입력, 인식 불가 응답은 다른 모델로 보내지 않는다', async () => {
  for (const result of [{status:'refused'}, {status:'needs_tools'}, {status:'needs_input'}, {status:'unrecognized'},
    {status:'incomplete', error:'forbidden'}, {...ok, tool_calls:['send']}]) {
    const out = await runSteps({ ...request, call: async () => response(result) })
    assert.ok(out.reason)
    assert.equal(out.attempts.length, 1)
    assert.equal(out.method, undefined)
  }
})
test('로컬·중간·Haiku·Opus 순서, 이전 제공자 응답은 다음 요청에 포함하지 않는다', async () => {
  const replies = [{status:'incomplete'}, {status:'ok', sections:{답변:'사라질 글'}},
    {status:'ok', sections:{답변:'중복',근거:'중복'}}, ok]
  const sent = []
  const out = await runSteps({ ...request, call: async opts => {
    sent.push(opts.model)
    assert.equal(opts.messages.length, 2)
    assert.equal(opts.messages[1].content, request.text)
    assert.doesNotMatch(opts.messages[0].content, /사라질 글/)
    assert.equal(opts.tools, undefined)
    return response(replies.shift())
  } })
  assert.deepEqual(sent, ['local','mid','haiku','opus'])
  assert.deepEqual(out.attempts.map(x=>x.model), ['로컬 프렌티스','중간 모델','Claude Haiku','Claude Opus'])
  assert.deepEqual(out.attempts.map(x=>x.outcome), ['풀이 미완성','필수 항목 누락','항목 내용 중복','성공'])
  assert.equal(out.method, 3)
})
test('채팅 • 본인 기본 채팅 이외, 섞인 요청, 모호한 동의, 가짜 유형은 거절', t => {
  const { deps, db } = fixture()
  t.after(()=>db.close())
  deps.tenant = () => 'one'
  const check = (data, r = room, p = policy) => retryForChat(deps, user, r, {...body, ...data}, crypto.randomUUID(), p)
  assert.ok(check({}))
  for (const data of [{ agent:'codex' }, {context:'첨부'}, {conversation:{id:'c'}}, {answers:'id'}, {files:[{}]},
    {refs:[{}]}, {openDoc:{}}, {text:'가'.repeat(4001)}, {modelRetry:{job:'pay',external:true}}, {modelRetry:{job:'plan',external:'true'}}])
    assert.equal(check(data), null)
  assert.equal(check({}, {...room, kind:'project'}), null)
  assert.equal(check({}, {...room, user_id:'b'}), null)
  // (a company with the feature off: no policy for the request)
  assert.equal(check({}, room, null), null)
})
test('전송 대기열을 다시 읽어도 같은 요청으로 유지되어 일반 에이전트로 넘어가지 않는다', () => {
  const map = new Map()
  const storage = { setItem: (k,v) => map.set(k,v), getItem: k => map.get(k) }
  const entry = { id:crypto.randomUUID(), threadId:'chat', ...body }
  saveUnsent(user.id, [entry], storage)
  assert.deepEqual(loadUnsent(user.id, storage), [entry])
})
test('채팅 • 동일 요청은 한 번만 처리하고 절차에 사용자 글을 담지 않는다', async t => {
  const { deps, db, calls } = fixture()
  t.after(()=>db.close())
  deps.tenant = () => 'one'
  const run = retryForChat(deps, user, room, body, crypto.randomUUID(), policy)
  let count = 0
  const results = await Promise.all([1,2].map(() => run({signal: request.signal, onClaim:()=>++count})))
  assert.equal(count, 1)
  assert.equal(results.filter(r => r.duplicate).length, 1)
  assert.equal(calls.length, 2)
  const { modelRetry } = results.find(r => !r.duplicate)
  assert.equal(modelRetry.state, 'pending')
  assert.doesNotMatch(JSON.stringify(modelRetry.steps), /다음 주 계획|시제품/)
})
test('전환 전 본인 요금제 재확인 • 허용 범위 밖, 조회 실패, 확인 중 중단은 호출하지 않는다', async t => {
  for (const mode of ['deny','error','cancel']) {
    const { deps, db, calls } = fixture()
    t.after(() => db.close())
    deps.tenant = () => 'one'
    const controller = new AbortController()
    const checks = []
    deps.modelAllowed = async (...args) => {
      checks.push(args)
      if (checks.length === 1) return true
      if (mode === 'error') throw new Error('unavailable')
      if (mode === 'cancel') controller.abort()
      return mode === 'cancel'
    }
    const run = retryForChat(deps, user, room, body, crypto.randomUUID(), policy)
    const { modelRetry } = await run({signal:controller.signal})
    assert.deepEqual(checks, policy.models.slice(0,2).map(m => ['one','a',m]))
    assert.equal(modelRetry.state, 'stopped')
    assert.equal(calls.length, 1)
  }
})

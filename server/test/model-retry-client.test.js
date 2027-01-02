// Don't import configuration or a DB client, even when running from a developer checkout.
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const hook = registerHooks({
  load(url, context, next) {
    if (url === new URL('../config.js', import.meta.url).href) return { shortCircuit: true, format: 'module',
      source: "export const config = { tenantId:'demo', llm:{ baseUrl:'https://model.invalid' }, llmKeys:{ mode:'litellm', secret:'fixture' } }" }
    if (url === new URL('../lib/supa.js', import.meta.url).href) return { shortCircuit: true, format: 'module',
      source: "export const q = () => { throw Error('unexpected database access') }; export const qQuick = q" }
    return next(url, context)
  },
})
const { chat } = await import('../lib/llm.js')
const { withUsage, featureOf } = await import('../lib/usage.js')
hook.deregister()

test('실제 클라이언트 • 권한·예산·호환성 거부에서 같은 요청을 재전송하지 않는다', async t => {
  const sent = []
  let status
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok(!Object.hasOwn(JSON.parse(init.body), 'temperature'))
    sent.push(init.headers['x-litellm-tags'])
    return new Response(status === 401 ? 'invalid api key' : status === 400 ? 'temperature unsupported' : 'quota', { status })
  })
  for (status of [401, 400, 429, 403]) {
    const before = sent.length
    await assert.rejects(withUsage({ userId: 'demo', feature: featureOf('/api/model-retry/run') },
      () => chat({ messages: [], model: 'local', singleAttempt: true })), new RegExp('LLM ' + status))
    assert.equal(sent.length, before + 1)
    assert.match(sent.at(-1), /feature:skill,tenant:demo,user:demo/)
  }
})
test('기존 호출은 호환성 재시도를 유지한다', async t => {
  const sent = []
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    sent.push(JSON.parse(init.body))
    return sent.length === 1 ? new Response('temperature unsupported', { status: 400 })
      : Response.json({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] })
  })
  assert.equal((await chat({ model: 'local', messages: [] })).content, 'ok')
  assert.equal(sent.length, 2)
  assert.equal(sent[0].temperature, 0.4)
  assert.equal(sent[1].temperature, undefined)
})

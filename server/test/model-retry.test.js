import test from 'node:test'
import assert from 'node:assert/strict'
import cases from './model-retry-cases.json' with { type: 'json' }
import { policy, models } from './modelRetryFixture.mjs'
import { extract, policyFor } from '../lib/modelRetry.js'

for (const c of cases) test(c.name, async () => {
  const ac = new AbortController(), called = []
  const result = await extract({ signal: ac.signal, external: c.external ?? true, text: 'abc', job: 'key',
    policy: { ...policy, external: c.allowed ?? true, limit: c.limit ?? 4, budget: c.budget ?? 6,
      models: models.map((m, i) => c.missing === i ? null : m) },
    async call(opts) {
      called.push(opts.model)
      assert.equal(opts.tools, undefined)
      assert.equal(opts.singleAttempt, true)
      if (c.throws) throw Error('403 hidden')
      if (c.cancel) ac.abort()
      return { finish: 'stop', content: called.length - 1 === c.at ? '{"items":["abc"]}' : '{}', ...c.reply }
    } })
  assert.deepEqual(called, models.slice(0, c.calls).map(m => m.id))
  assert.equal(result.reason, c.reason)
  assert.equal(result.method, c.at || undefined)
  assert.ok(!JSON.stringify(result).includes('hidden'))
})
test('정책 누락·오류는 비활성', () => {
  for (const value of [null, {}, { ...policy, limit: 5 }, { ...policy, budget: -1 }, { ...policy, models: [models[1]] },
    { ...policy, models: [models[0], models[1], models[1]] }])
    assert.equal(policyFor(JSON.stringify([{ tenant: 'one', user: 'a', ...value }]), 'one', 'a'), null)
  const row = { ...policy, tenant: 'one', user: 'a' }
  assert.equal(policyFor(JSON.stringify([row, row]), 'one', 'a'), null)
  assert.equal(policyFor('broken', 'one', 'a'), null)
})
test('빈 결과는 성공으로 끝내고 새 절차 저장을 제안하지 않는다', async () => {
  let count = 0
  const result = await extract({ signal: new AbortController().signal, job: 'decision', text: 'abc', external: true, policy,
    async call() { return { finish: 'stop', content: ++count === 1 ? '{}' : '{"items":[]}' } } })
  assert.equal(count, 2)
  assert.deepEqual(result.items, [])
  assert.equal(result.method, undefined)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import cases from './model-retry-cases.json' with { type: 'json' }
import { policy, models, settings } from './modelRetryFixture.mjs'
import { extract, policyOf, checkSettings, stepAllowed, DEFAULTS, STEPS } from '../lib/modelRetry.js'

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
test('회사 설정 • 꺼짐 · 로컬 모델 없음 · 잘못된 값은 비활성', () => {
  assert.equal(policyOf(null), null)
  assert.equal(policyOf(DEFAULTS), null)
  assert.equal(policyOf({ ...settings, enabled: false }), null)
  assert.equal(policyOf({ ...settings, steps: settings.steps.map((x, i) => (i ? x : { ...x, model: '' })) }), null)
  for (const bad of [{ budget: -1 }, { retentionDays: 0 }, { retentionDays: 3651 },
    { steps: settings.steps.map((x, i) => (i === 2 ? { ...x, model: 'mid' } : x)) },
    { steps: settings.steps.map((x, i) => (i === 1 ? { ...x, maxCost: 0 } : x)) },
    { steps: settings.steps.map((x, i) => (i === 3 ? { ...x, model: 'two words' } : x)) }]) {
    assert.throws(() => checkSettings({ ...settings, ...bad }), e => e.status === 400)
    assert.equal(policyOf({ ...settings, ...bad }), null)
  }
  assert.throws(() => checkSettings({ ...DEFAULTS, enabled: true }), /로컬 프렌티스/)
})
test('회사 설정 • 기본은 꺼짐 · Opus 꺼짐 · 90일, 꺼 둔 단계는 건너뛰고 로컬은 끌 수 없다', () => {
  assert.deepEqual([DEFAULTS.enabled, DEFAULTS.retentionDays, DEFAULTS.steps.map(x => x.on)], [false, 90, [true, true, true, false]])
  assert.deepEqual(STEPS.map(x => x.tier), [null, 'fast', 'standard', 'pro'])
  const named = DEFAULTS.steps.map((x, i) => ({ ...x, model: ['l', 'm', 'h', 'o'][i] }))
  const p = policyOf({ ...DEFAULTS, enabled: true, steps: named })
  assert.deepEqual(p.models.map(m => [m.id, m.name]), [['l', '로컬 프렌티스'], ['m', '중간 모델'], ['h', 'Claude Haiku']])
  assert.equal(p.limit, 3)
  const skip = policyOf({ ...DEFAULTS, enabled: true, steps: named.map((x, i) => (i === 1 ? { ...x, on: false } : i === 3 ? { ...x, on: true } : x)) })
  assert.deepEqual(skip.models.map(m => m.id), ['l', 'h', 'o'])
  assert.equal(checkSettings({ ...DEFAULTS, steps: named.map((x, i) => (i ? x : { ...x, on: false })) }).steps[0].on, true)
  assert.deepEqual(policy.models.map(m => m.id), ['local', 'mid', 'haiku', 'opus'])
})
test('요금제 • 좌석 등급 밖의 단계는 부르지 않고, 요금제가 없는 설치는 제한하지 않는다', () => {
  const [local, mid, haiku, opus] = policy.models
  assert.equal(stepAllowed(local, []), true)
  assert.deepEqual([mid, haiku, opus].map(s => stepAllowed(s, ['fast', 'standard'])), [true, true, false])
  assert.equal(stepAllowed(opus, ['fast', 'standard', 'pro']), true)
  assert.equal(stepAllowed(opus, null), true)
})
test('빈 결과는 성공으로 끝내고 새 절차 저장을 제안하지 않는다', async () => {
  let count = 0
  const result = await extract({ signal: new AbortController().signal, job: 'decision', text: 'abc', external: true, policy,
    async call() { return { finish: 'stop', content: ++count === 1 ? '{}' : '{"items":[]}' } } })
  assert.equal(count, 2)
  assert.deepEqual(result.items, [])
  assert.equal(result.method, undefined)
})

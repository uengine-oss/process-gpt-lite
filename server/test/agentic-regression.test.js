// Regression cases for the guardrails (plan.md P4: 시뮬레이션 테스트케이스): every case in agentic-cases.json —
// an action with its facts and the decision the seed catalog must give — against a tenant that has only the
// catalog (its policies as seeded, all on). A change to a policy or to the PDP that moves a decision fails here.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { evaluate, policiesOf } from '../lib/policy/pdp.js'
import { CATALOG } from '../lib/policy/catalog.js'
import { q, pool } from '../lib/supa.js'

const TEN = 'agentic-regression'
const CASES = JSON.parse(fs.readFileSync(new URL('./agentic-cases.json', import.meta.url), 'utf8'))
after(async () => {
  await q('delete from pro_policies where tenant_id=$1', [TEN])
  await pool.end()
})

test('seed the catalog for a clean tenant', async () => {
  await q('delete from pro_policies where tenant_id=$1', [TEN])
  // (a policy the catalog marks seedOff goes in switched off — 자리 비움 대신 답 허용, spec away-auto-reply: the administrator turns it on)
  assert.equal((await policiesOf(TEN)).length, CATALOG.filter((s) => !s.seedOff).length)
  const all = await policiesOf(TEN, { all: true })
  assert.equal(all.length, CATALOG.length)
  assert.deepEqual(all.filter((r) => !r.enabled).map((r) => r.id), CATALOG.filter((s) => s.seedOff).map((s) => s.id))
})

for (const c of CASES) {
  test(c.name, async () => {
    const r = await evaluate({ tenant: TEN, userId: null, action: { kind: c.kind, facts: c.facts } })
    assert.equal(r.decision, c.expect, `${c.name}: ${r.matched.map((m) => `${m.id}=${m.decision}`).join(', ')}`)
    if (c.approver) assert.equal(r.approver, c.approver)
  })
}

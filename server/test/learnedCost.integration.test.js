// 비용 수집기가 어느 실행의 비용인지 함께 적는다 (change learn-from-raised-model, spec llm-usage-tags). LiteLLM 의 두 표는 이 연결의 임시 표로 대신하고,
// 원장에 넣은 것은 모두 되돌린다. 데이터베이스가 없으면 건너뜀.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { q, pool } from '../lib/supa.js'
import { pass } from '../lib/plans/meter.js'

const up = await q('select run_id from pro_billing_usage limit 1').then(() => true, () => false)
after(() => pool.end())
test('run:<id> 꼬리표가 있으면 그 실행의 비용으로 적히고, 없으면 비어 있다', { skip: up ? false : 'no database (or sql/106 not applied)' }, async () => {
  const c = await pool.connect(), connect = pool.connect, T = `cost-${crypto.randomBytes(3).toString('hex')}`
  try {
    await c.query('begin')
    await c.query(`create temp table t_spend (request_id text, "startTime" timestamp, spend float, prompt_tokens int, completion_tokens int, status text, model_group text, model text, request_tags jsonb, api_key text, "user" text, team_id text)`)
    await c.query('create temp table t_token (token text, metadata jsonb)')
    await c.query(`insert into t_spend (request_id, "startTime", spend, model, request_tags, team_id) values ($1, now() at time zone 'utc', 0.5, 'm', '["feature:chat","run:abc-1"]', $3), ($2, now() at time zone 'utc', 0.1, 'm', '["feature:chat"]', $3)`, [`${T}-1`, `${T}-2`, `pgpt-${T}`])
    pool.connect = async () => ({ release() {}, query: (sql, args) => c.query(sql.replaceAll('litellm."LiteLLM_SpendLogs"', 't_spend').replaceAll('litellm."LiteLLM_VerificationToken"', 't_token'), args) })
    const r = await pass()
    assert.ok(!r.skipped)
    const { rows } = await c.query('select run_id, feature, cost_usd::float8 as usd from pro_billing_usage where tenant_id=$1 order by request_id', [T])
    assert.deepEqual(rows, [{ run_id: 'abc-1', feature: 'chat', usd: 0.5 }, { run_id: null, feature: 'chat', usd: 0.1 }])
    assert.equal((await pass()).recorded, 0)
  } finally {
    pool.connect = connect
    await c.query('rollback'); c.release()
  }
  assert.equal((await q('select 1 from pro_billing_usage where tenant_id=$1', [T])).length, 0)
})

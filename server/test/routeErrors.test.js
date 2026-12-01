// An unexpected error a route answers with 「처리하지 못했어요」 (lib/routeErrors.js — 2026-12-01: a production case start failed three times with
// nothing to tell why): in the person's run journal, and its first line for an administrator only.
// Run: node --test --test-concurrency=1 test/routeErrors.test.js  (the local database with sql/072; tenant "routeerr-test")
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

Object.assign(process.env, { PRO_TENANT_ID: 'routeerr-test', PRO_TENANT_HOSTS: '' })
delete process.env.PRO_RUN_JOURNAL
const { q, pool } = await import('../lib/supa.js')
const J = await import('../lib/runJournal.js')
const RE = await import('../lib/routeErrors.js')
const db = await q(`select 1 from pro_run_journal limit 1`).then(() => true, () => false)
const people = []
after(async () => {
  if (db && people.length) await q('delete from pro_run_journal where tenant_id=$1 and user_id = any($2)', ['routeerr-test', people])
  await pool.end()
})
const req = (id) => ({ method: 'POST', path: '/ontology/cases', user: { id } })
const dbError = () => Object.assign(new Error('insert into pro_threads failed: column "x" of relation "pro_threads" does not exist\n    at Query (pg)'), { code: '42703' })

test('RE-U-01 관리자에게는 오류 코드와 첫 줄, 그 밖의 사람에게는 아무것도 더하지 않는다', async () => {
  const a = await RE.unexpected(req(crypto.randomUUID()), dbError(), { area: 'ontology', isAdmin: async () => true })
  assert.equal(a.detail, '42703 insert into pro_threads failed: column "x" of relation "pro_threads" does not exist')
  assert.deepEqual(await RE.unexpected(req(crypto.randomUUID()), dbError(), { area: 'ontology', isAdmin: async () => false }), {})
  assert.deepEqual(await RE.unexpected(req(crypto.randomUUID()), dbError(), { area: 'ontology' }), {}, '관리자 확인이 없으면 더하지 않는다')
  assert.deepEqual(await RE.unexpected(req(crypto.randomUUID()), dbError(), { isAdmin: async () => { throw new Error('db down') } }), {}, '확인이 실패해도 던지지 않는다')
})

test('RE-U-02 그 사람의 작업 기록에 경로 · 코드 · 첫 줄(주소의 토큰은 사이트까지만)', { skip: !db }, async () => {
  J._test.reset()
  const id = crypto.randomUUID(); people.push(id)
  const e = Object.assign(new Error('fetch https://x.example/cb?token=secret123 failed\nstack'), { code: 'ECONNREFUSED' })
  await RE.unexpected(req(id), e, { area: 'ontology', isAdmin: async () => false })
  await RE.unexpected({ method: 'GET', path: '/x' }, e, { area: 'ontology' }) // (no person: nothing kept)
  await J.flush()
  const rows = await q(`select source, kind, data from pro_run_journal where tenant_id='routeerr-test' and user_id=$1`, [id])
  assert.equal(rows.length, 1)
  assert.deepEqual({ source: rows[0].source, kind: rows[0].kind }, { source: 'route', kind: 'error' })
  assert.deepEqual(rows[0].data, { area: 'ontology', method: 'POST', path: '/ontology/cases', err_code: 'ECONNREFUSED', error: 'fetch https://x.example failed' })
})

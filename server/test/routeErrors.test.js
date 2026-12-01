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
  assert.equal(a.admin_detail, '42703 insert into pro_threads failed: column "x" of relation "pro_threads" does not exist')
  assert.deepEqual(await RE.unexpected(req(crypto.randomUUID()), dbError(), { area: 'ontology', isAdmin: async () => false }), {})
  assert.deepEqual(await RE.unexpected(req(crypto.randomUUID()), dbError(), { area: 'ontology' }), {}, '관리자 확인이 없으면 더하지 않는다')
  assert.deepEqual(await RE.unexpected(req(crypto.randomUUID()), dbError(), { isAdmin: async () => { throw new Error('db down') } }), {}, '확인이 실패해도 던지지 않는다')
  // (a database that hangs: no admin after ADMIN_MS — the 500 is not held)
  const t0 = Date.now()
  assert.deepEqual(await RE.unexpected(req(crypto.randomUUID()), dbError(), { isAdmin: () => new Promise(() => {}) }), {})
  assert.ok(Date.now() - t0 < RE.ADMIN_MS + 500, `${Date.now() - t0}ms`)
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

test('RE-U-03 073 을 안 돌린 데이터베이스: route 행만 거절되고 같은 묶음의 다른 행은 써진다(묶음을 붙잡아 두지 않는다)', { skip: !db }, async () => {
  J._test.reset()
  const id = crypto.randomUUID(); people.push(id)
  await q(`alter table pro_run_journal drop constraint if exists pro_run_journal_source_check`)
  // (not valid: route rows other runs left stay; only new rows are checked — as on a database that never ran 073)
  await q(`alter table pro_run_journal add constraint pro_run_journal_source_check check (source in ('browser', 'agent', 'mcp', 'pc')) not valid`)
  try {
    J.note({ userId: id, taskId: 't-old', source: 'browser', kind: 'start' })
    J.note({ userId: id, source: 'route', kind: 'error', data: { error: 'x' } })
    J.note({ userId: id, taskId: 't-old', source: 'browser', kind: 'end' })
    assert.equal(await J.flush(), 2)
    const rows = await q(`select source, kind from pro_run_journal where tenant_id='routeerr-test' and user_id=$1 order by id`, [id])
    assert.deepEqual(rows.map((r) => `${r.source}:${r.kind}`), ['browser:start', 'browser:end'])
    J.note({ userId: id, taskId: 't-old', source: 'browser', kind: 'after' })
    assert.equal(await J.flush(), 1, '다음 행은 곧바로 써진다(기다림 없음)')
  } finally {
    await q(`alter table pro_run_journal drop constraint if exists pro_run_journal_source_check`)
    await q(`alter table pro_run_journal add constraint pro_run_journal_source_check check (source in ('browser', 'agent', 'mcp', 'pc', 'route'))`)
  }
})

test('RE-U-04 경로 오류 기록은 회사 관리자만 자기 것을 읽는다(?source=route) — 아닌 사람은 403', { skip: !db }, async () => {
  J._test.reset()
  const express = (await import('express')).default
  const http = await import('node:http')
  const { journalRoutes } = await import('../routes/journal.js')
  const admin = crypto.randomUUID(), member = crypto.randomUUID(); people.push(admin, member)
  await q(`insert into tenants (id) values ('routeerr-test') on conflict do nothing`)
  for (const [id, isAdmin] of [[admin, true], [member, false]]) {
    await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,'routeerr-test',$4) on conflict do nothing`, [id, `${id.slice(0, 6)}@routeerr.test`, id.slice(0, 6), isAdmin])
  }
  await RE.unexpected(req(admin), dbError(), { area: 'ontology' })
  await RE.unexpected(req(member), dbError(), { area: 'ontology' })
  await J.flush()
  const app = express()
  app.use('/api', journalRoutes((rq, rs, next) => { rq.user = { id: rq.headers['x-user'] }; next() }))
  const srv = http.createServer(app)
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  try {
    const get = (who) => fetch(`http://127.0.0.1:${srv.address().port}/api/journal?source=route`, { headers: { 'x-user': who } })
    const a = await get(admin)
    assert.equal(a.status, 200)
    const rows = (await a.json()).rows
    assert.equal(rows.length, 1)
    assert.deepEqual({ source: rows[0].source, err: rows[0].data.err_code }, { source: 'route', err: '42703' })
    assert.equal((await get(member)).status, 403)
  } finally {
    srv.close()
    await q(`delete from users where id = any($1) and tenant_id='routeerr-test'`, [[admin, member]])
  }
})

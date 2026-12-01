// An unexpected error a route answers with 「처리하지 못했어요」 (lib/routeErrors.js — 2026-12-01: a production case start failed three times with
// nothing to tell why): in the person's run journal, and its first line for an administrator only.
// Run: node --test --test-concurrency=1 test/routeErrors.test.js  (the local database with sql/072 · 073; tenant "routeerr-test", removed after)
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
  if (db) await q(`delete from tenants where id='routeerr-test' and not exists (select 1 from users where tenant_id='routeerr-test')`).catch(() => {})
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

test('RE-U-03 데이터베이스가 거절하는 행(073 전의 route 행과 같은 길)은 그 행만 버리고, 같은 묶음의 다른 행은 써진다(묶음을 붙잡아 두지 않는다)', { skip: !db }, async () => {
  J._test.reset()
  const id = crypto.randomUUID(); people.push(id)
  // (a time the database cannot hold: refused with a data error — 22009 — as a route row is refused with 23514 where 073 has not run;
  // no change to the shared table's constraint, so a dev server on the same database is never touched)
  J.note({ userId: id, taskId: 't-old', source: 'browser', kind: 'start' })
  J.note({ userId: id, taskId: 't-old', source: 'browser', kind: 'refused', at: new Date(8.64e15) })
  J.note({ userId: id, taskId: 't-old', source: 'browser', kind: 'end', data: { error: 'a\u0000b' } })
  assert.equal(await J.flush(), 2)
  const rows = await q(`select kind, data from pro_run_journal where tenant_id='routeerr-test' and user_id=$1 order by id`, [id])
  assert.deepEqual(rows.map((r) => r.kind), ['start', 'end'])
  assert.deepEqual(rows[1].data, { error: 'ab' }, '데이터베이스가 받지 않는 글자(\\u0000)는 빼고 남긴다 — 행이 통째로 거절되지 않게')
  J.note({ userId: id, taskId: 't-old', source: 'browser', kind: 'after' })
  assert.equal(await J.flush(), 1, '다음 행은 곧바로 써진다(기다림 없음)')
  // (a time that is not one: the row takes now — it never throws before the database and stays in the buffer)
  assert.ok(Math.abs(J.note({ userId: id, source: 'browser', kind: 'x', at: 'not a time' }).at.getTime() - Date.now()) < 5000)
  J._test.reset()
})

test('RE-U-04 경로 오류 기록은 회사 관리자만 읽는다(?source=route — 회사 사람 모두의 것, 사람마다 이름) — 아닌 사람은 403', { skip: !db }, async () => {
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
    // (an administrator reads the company's route errors — a member's too, each naming its person: the failure a post-mortem needs most)
    const rows = (await a.json()).rows.filter((r) => [admin, member].includes(r.user_id))
    assert.deepEqual(rows.map((r) => r.user_id).sort(), [admin, member].sort())
    assert.ok(rows.every((r) => r.source === 'route' && r.data.err_code === '42703'))
    assert.equal((await get(member)).status, 403)
    const mixed = await fetch(`http://127.0.0.1:${srv.address().port}/api/journal?source=route&task=t1`, { headers: { 'x-user': admin } })
    assert.equal(mixed.status, 400, 'source=route 는 작업 · 대화와 섞지 않는다')
  } finally {
    srv.close()
    await q(`delete from users where id = any($1) and tenant_id='routeerr-test'`, [[admin, member]])
  }
})

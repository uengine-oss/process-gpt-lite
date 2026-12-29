// 원본을 바로 세는 것이 함께 도는 수(DG-03): 사람 2 · 회사 3 · 서버 4 · 전체 8, 기다리기 · 그만두기 · 10초 뒤 busy · 죽은 서버의 자리.
// 표를 만들지 않는다. 전체의 자리는 DB 하나에 하나이므로 다른 시험과 함께 돌리지 않는다(--test-concurrency=1).
// Run: node --test test/data-turns.integration.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as F from './fixtures/sor.mjs'
await F.env()
const NAMES = ['PRO_SOR_COUNT_PERSON', 'PRO_SOR_COUNT_COMPANY', 'PRO_SOR_COUNT_SERVER', 'PRO_SOR_COUNT_ALL']
for (const n of NAMES) delete process.env[n]
const { count, caps, stats } = await import('../lib/sor/turns.js')
const { config } = await import('../config.js')
const { q, pool, newPool } = await import('../lib/supa.js')
const ok = await q('select 1').then(() => true, () => false), t = (n, f) => test(n, { skip: ok ? false : 'DB 가 없음' }, f)
const A = `${F.TENANT}-a`, B = `${F.TENANT}-b`, D = `${F.TENANT}-d`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), quick = { everyMs: 30 }
test.after(() => pool.end())
test.afterEach(async () => { for (const n of NAMES) delete process.env[n]; assert.equal(stats().all, 0, '서버의 자리가 모두 풀린다'); assert.equal(pool.totalCount - pool.idleCount, 0, '연결을 모두 돌려준다'); for (let i = 0; i < 40 && await locks(); i++) await sleep(50); assert.equal(await locks(), 0, '잠금이 남지 않는다') })
const locks = async () => (await q(`select count(*)::int as n from pg_locks where locktype = 'advisory' and granted and database = (select oid from pg_database where datname = current_database())`))[0].n

// a count that holds its turn until told → {held: it has one, end(), done}
function hold(tenant, user, opts = {}, more = {}) {
  let end, got; const until = new Promise((r) => { end = r }), held = new Promise((r) => { got = r })
  const h = { on: false, end, held }
  h.done = count({ tenant, user, ...more }, async (c) => { h.on = true; got(); await until; return (await c.query('select 7 as n')).rows[0].n }, { ...quick, ...opts })
  h.done.catch(() => {})
  return h
}
const finish = async (...list) => { for (const h of list) h.end(); return Promise.all(list.map((h) => h.done)) }
const waits = async (h, ms = 250) => { await sleep(ms); assert.equal(h.on, false, '기다린다') }

t('자리가 있으면 기다리지 않고, 읽기만 하는 트랜잭션에서 센다', async () => {
  let said = 0
  const { out, waited } = await count({ tenant: A, user: 'u1', onWait: () => said++ }, async (c) => (await c.query(`select current_setting('transaction_read_only') as ro, current_setting('statement_timeout') as ms, current_setting('search_path') as path, pro_sor_as_number('1,000원')::text as n`)).rows[0])
  assert.deepEqual(out, { ro: 'on', ms: '5s', path: 'pg_catalog, public, pg_temp', n: '1000' })
  assert.ok(waited < 900, String(waited)); assert.equal(said, 0)
  await assert.rejects(count({ tenant: A, user: 'u1' }, (c) => c.query('create table public.never (a int)')), { code: '25006' })
})

t('한 사람은 둘까지: 셋째는 기다렸다가 이어서 세고, 그동안 다른 사람은 센다', async () => {
  const a = hold(A, 'u1'), b = hold(A, 'u1'); await Promise.all([a.held, b.held])
  let said = 0
  const c = hold(A, 'u1', { sayMs: 100 }, { onWait: () => { said++ } }); await waits(c, 400)
  assert.equal(said, 1, '기다린다고 한 번만 알린다')
  const d = hold(A, 'u2'); await d.held; await finish(d)
  a.end(); await c.held; c.end()
  const { out, waited } = await c.done; assert.equal(out, 7); assert.ok(waited >= 400, String(waited)); assert.equal(said, 1)
  await finish(a, b)
})

t('회사는 셋까지: 넷째 사람은 기다리고 다른 회사는 센다', async () => {
  const three = ['u1', 'u2', 'u3'].map((u) => hold(A, u)); await Promise.all(three.map((h) => h.held))
  const four = hold(A, 'u4'); await waits(four)
  const other = hold(B, 'u1'); await other.held; await finish(other)
  three[0].end(); await four.held; await finish(...three, four)
})

t('서버 하나는 넷까지, 바꾼 수는 다음 물음부터 쓰고 바르지 않은 수는 기본값이다', async () => {
  const four = [[A, 'u1'], [A, 'u2'], [B, 'u1'], [B, 'u2']].map((x) => hold(...x)); await Promise.all(four.map((h) => h.held))
  assert.equal(stats().all, 4)
  const five = hold(D, 'u1'); await waits(five)
  process.env.PRO_SOR_COUNT_SERVER = '5'; await five.held; await finish(...four, five)
  assert.deepEqual(caps(), { person: 2, company: 3, server: 5, all: 8 })
  for (const bad of ['', '0', '-1', '2.5', '많이', '99999']) { for (const n of NAMES) process.env[n] = bad; assert.deepEqual(caps(), { person: 2, company: 3, server: 4, all: 8 }, bad) }
})

// another server: a process of its own, holding a turn in a running statement
const far = (tenant, user, secs = 4) => new Promise((yes, no) => { const p = spawn(process.execPath, [fileURLToPath(new URL('./fixtures/countHolder.mjs', import.meta.url)), tenant, user, String(secs)], { env: process.env, stdio: ['ignore', 'pipe', 'inherit'] }); p.gone = new Promise((r) => p.once('exit', r)); p.once('error', no); p.gone.then(() => no(new Error('the other server ended'))); p.stdout.on('data', (d) => { if (String(d).includes('held')) yes(p) }) })

t('설치된 곳 전체의 수는 서버가 둘이어도 함께 세고, 자리를 쥔 서버가 죽으면 자리가 풀린다', async () => {
  process.env.PRO_SOR_COUNT_ALL = '2'
  const other = await far(D, 'u9', 4)
  try {
    const mine = hold(A, 'u1'); await mine.held
    const more = hold(B, 'u1'); await waits(more, 400)
    const at = Date.now(); other.kill('SIGKILL'); await other.gone
    await more.held; assert.ok(Date.now() - at < 2500, `${Date.now() - at}ms`) // before the four seconds of its statement
    await finish(mine, more)
  } finally { other.kill('SIGKILL') }
})

t('한 사람의 수도 서버가 둘이어도 함께 센다', async () => {
  const other = await far(A, 'u1', 4)
  try { const a = hold(A, 'u1'); await a.held; const b = hold(A, 'u1'); await waits(b); other.kill('SIGKILL'); await b.held; await finish(a, b) } finally { other.kill('SIGKILL') }
})

t('끝까지 자리가 없으면 돌리지 않고 busy', async () => {
  const a = hold(A, 'u1'), b = hold(A, 'u1'); await Promise.all([a.held, b.held])
  const at = Date.now(), c = hold(A, 'u1', { maxMs: 500 })
  await assert.rejects(c.done, { status: 503, code: 'busy' }); assert.equal(c.on, false)
  assert.ok(Date.now() - at >= 450 && Date.now() - at < 1500, String(Date.now() - at))
  await finish(a, b)
})

t('기다리는 동안 연결을 쥐지 않는다', async () => {
  const db = newPool({ ...config.db, max: 3 }, 'test')
  try {
    process.env.PRO_SOR_COUNT_PERSON = '1'
    const a = hold(A, 'u1', { db }); await a.held
    const many = Array.from({ length: 12 }, () => hold(A, 'u1', { db, everyMs: 300, maxMs: 20_000 }))
    await sleep(100)
    let free = 0; for (let i = 0; i < 100; i++) { if (db.totalCount - db.idleCount === 1 && !db.waitingCount) free++; await sleep(10) }
    assert.ok(free > 50, `기다리는 열둘이 연결을 놓고 있던 때 ${free}/100`)
    const at = Date.now(); await db.query('select 1'); assert.ok(Date.now() - at < 300)
    await finish(a, ...many)
  } finally { await db.end() }
})

t('연결이 모두 쓰이고 있어도 그만두거나 때가 되면 끝나고, 늦게 온 연결은 돌려준다', async () => {
  const db = newPool({ ...config.db, max: 1 }, 'test')
  try {
    const c = await db.connect(), stop = new AbortController(), a = hold(A, 'u1', { db }, { signal: stop.signal }), b = hold(A, 'u2', { db, maxMs: 200 })
    setTimeout(() => stop.abort(), 80)
    await assert.rejects(a.done, { code: 'gone' }); await assert.rejects(b.done, { code: 'busy' })
    c.release(); await sleep(50)
    assert.equal(db.totalCount - db.idleCount, 0); assert.equal(stats().all, 0)
  } finally { await db.end() }
})

t('그만두기: 미리 · 기다리다가 · 세다가. 도는 문장도 멈추고 자리가 풀린다', async () => {
  await assert.rejects(count({ tenant: A, user: 'u1', signal: AbortSignal.abort() }, () => assert.fail('돌리지 않는다')), { code: 'gone' })
  const a = hold(A, 'u1'), b = hold(A, 'u1'); await Promise.all([a.held, b.held])
  const w = new AbortController(), c = hold(A, 'u1', { everyMs: 5000 }, { signal: w.signal }); await waits(c, 100)
  let at = Date.now(); w.abort(); await assert.rejects(c.done, { code: 'gone' }); assert.ok(Date.now() - at < 100); assert.equal(c.on, false)
  await finish(a, b)
  const s = new AbortController(); let pid
  const run = count({ tenant: A, user: 'u1', signal: s.signal }, async (x) => { pid = (await x.query('select pg_backend_pid() as p')).rows[0].p; setTimeout(() => s.abort(), 100); await x.query('select pg_sleep(4)') })
  await assert.rejects(run, { code: 'gone' }); at = Date.now()
  while ((await q('select 1 from pg_stat_activity where pid=$1', [pid])).length) { assert.ok(Date.now() - at < 2500, '문장이 아직 돈다'); await sleep(50) }
})

t('오류 뒤에도 잠금 · 연결 · 자리가 풀리고 오류는 그대로 온다', async () => {
  process.env.PRO_SOR_COUNT_PERSON = '1'
  const own = Object.assign(new Error('내 오류'), { code: 'mine' })
  await assert.rejects(count({ tenant: A, user: 'u1' }, () => { throw own }), (e) => e === own)
  await assert.rejects(count({ tenant: A, user: 'u1' }, (c) => c.query('select 1/0')), { code: '22012' })
  await assert.rejects(count({ tenant: A, user: 'u1' }, async (c) => { await c.query('set local statement_timeout = 100'); await c.query('select pg_sleep(2)') }), { code: '57014' })
  await assert.rejects(count({ tenant: A, user: 'u1' }, async (c) => { const [{ p }] = (await c.query('select pg_backend_pid() as p')).rows; await q('select pg_terminate_backend($1)', [p]); await c.query('select 1') }))
  assert.equal((await count({ tenant: A, user: 'u1', onWait: () => { throw new Error('화면이 닫힘') } }, async () => 3)).out, 3)
})

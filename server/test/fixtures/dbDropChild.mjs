// The Lite server's database side alone in a process of its own (test/dbDisconnect.test.js): it holds connections the way the server's code
// does — a transaction on a connection taken from the pool, a lease's quick connection, a lock's connection, queries under way — while the
// test drops them, and says what it saw. Commands come over the IPC channel ({ cmd }), answers go back ({ cmd, ok, … }). Were a dropped
// connection's 'error' event unheard, this process would end there (exit code ≠ 0) and the test would see it.
// Run by the test only: node test/fixtures/dbDropChild.mjs (cwd server, PRO_DB_HOST · PRO_DB_PORT at the test's own PostgreSQL)
import { pool, quickPool, q } from '../../lib/supa.js'
import { inLock } from '../../lib/projectMining.js'

const msg = (e) => String(e?.message || e)
let held = null

// one of each way the server holds a connection — and one at rest — each told apart by its backend pid
async function hold() {
  const pidOf = async (c) => (await c.query('select pg_backend_pid() as pid')).rows[0].pid
  const tx = await pool.connect()             // a transaction under way (team rooms · folders · projects)
  await tx.query('begin')
  const quick = await quickPool.connect()     // a shared folder's lease (quick pool)
  const busy = await pool.connect()           // a connection whose query is still running
  const busyQuery = busy.query('select pg_sleep(30)').then(() => 'answered', msg)
  const inFlight = q('select pg_sleep(30)').then(() => 'answered', msg)  // pool.query under way
  // a lock's connection (its own pool), kept until told to go on
  let go, lockPid
  const gate = new Promise((r) => { go = r })
  const locked = new Promise((r) => { lockPid = r })
  const lock = inLock('db-drop-test', async (run) => {
    lockPid((await run('select pg_backend_pid() as pid'))[0].pid)
    await gate
    await run('select 1')
    return 'answered'
  }).then((v) => v, msg)
  // and one resting in the pool (taken and given back while the others are held: the pool keeps it idle)
  const rest = await pool.connect()
  const idle = await pidOf(rest)
  rest.release()
  const pids = { tx: await pidOf(tx), quick: await pidOf(quick), busy: busy.processID, lock: await locked, idle }
  held = { tx, quick, busy, busyQuery, inFlight, go, lock }
  return { pids, idle: pool.idleCount }
}

// what the held connections do after the drop: each fails (that request only), each is given back; then a new query, retried until the
// database answers again (a restart)
async function after({ waitMs = 20_000 } = {}) {
  const { tx, quick, busy, busyQuery, inFlight, go, lock } = held
  held = null
  const out = {}
  out.tx = await tx.query('select 1').then(() => 'answered', msg)
  tx.release()
  out.quick = await quick.query('select 1').then(() => 'answered', msg)
  quick.release()
  out.busy = await busyQuery
  busy.release()
  out.inFlight = await inFlight
  go()
  out.lock = await lock
  const t = Date.now()
  for (;;) {
    try { out.again = (await q('select 41 + 1 as n'))[0].n; out.quickAgain = (await quickPool.query('select 1 as n')).rows[0].n; break } catch (e) {
      if (Date.now() - t > waitMs) { out.again = msg(e); break }
      await new Promise((r) => setTimeout(r, 200))
    }
  }
  out.pool = { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }
  return out
}

// while the database is down: a request's query fails, the process does not end
async function down() {
  return { query: await q('select 1').then(() => 'answered', msg) }
}

// a connection of its own (not from a pool — the rooms' LISTEN feed, the graph installer) with the server's guard
async function raw() {
  const { guardClient } = await import('../../lib/supa.js')
  const pg = (await import('pg')).default
  const { config } = await import('../../config.js')
  const c = guardClient(new pg.Client(config.db), 'test')
  await c.connect()
  const pid = (await c.query('select pg_backend_pid() as pid')).rows[0].pid
  held = { raw: c }
  return { pid }
}
async function rawAfter() {
  const c = held.raw
  held = null
  const out = { query: await c.query('select 1').then(() => 'answered', msg) }
  await c.end().catch(() => {})
  return out
}

const cmds = { hold, after, down, raw, rawAfter, exit: async () => { setTimeout(() => process.exit(0), 50); return {} } }
process.on('message', async ({ cmd, ...arg }) => {
  try { process.send({ cmd, ok: true, ...(await cmds[cmd](arg)) }) } catch (e) { process.send({ cmd, ok: false, error: msg(e) }) }
})
process.send({ cmd: 'ready', ok: true })

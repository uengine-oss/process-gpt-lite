// The database drops every connection at once (a restart, a failover, connections ended by the database) and the Lite server lives on
// (change db-disconnect-no-crash, 2026-12-17: an unheard 'error' event of a connection held through pool.connect() ended the server — every
// person's session with it). A PostgreSQL of this test's own (a temporary cluster, a Unix socket only — no port, nothing shared) is dropped
// under a process that holds connections the way the server does (fixtures/dbDropChild.mjs); the shared development database is never touched.
//   DBX-U-01 the database ends all the process's connections at once (pg_terminate_backend) — held ones, ones with a query under way and one
//            resting in the pool: the process lives, each held one fails (that request only)
//            and goes back to its pool, a new query opens a new connection
//   DBX-U-02 the database restarts (stopped, a request meanwhile, started again): the same, and the server answers again by itself
//   DBX-U-03 a connection of the server's own (not from a pool) with the guard: its drop is heard, the process lives
// Run: PGL_TEST_PG_BIN=<PostgreSQL bin folder> node --test test/dbDisconnect.test.js  (pg_ctl · initdb · postgres; else pg_config --bindir
// or pg_ctl on PATH; without one the tests are skipped)
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, fork } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const here = path.dirname(fileURLToPath(import.meta.url))
const SERVER = path.resolve(here, '..')

function pgBin() {
  const has = (d) => d && fs.existsSync(path.join(d, 'pg_ctl')) && fs.existsSync(path.join(d, 'initdb')) ? d : null
  const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' } }
  return has(process.env.PGL_TEST_PG_BIN) || has(sh('pg_config', ['--bindir'])) || has(path.dirname(sh('sh', ['-c', 'command -v pg_ctl']) || '.'))
}
const BIN = pgBin()
const skip = BIN ? false : 'no PostgreSQL binaries (PGL_TEST_PG_BIN)'

// the test's own cluster: /tmp keeps the socket's path short (macOS allows 104 bytes)
const PORT = 55432
let dir, data, sock, admin
const run = (exe, args) => execFileSync(path.join(BIN, exe), args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
const startDb = () => run('pg_ctl', ['-D', data, '-l', path.join(dir, 'log'), '-w', '-o', `-c listen_addresses='' -k ${sock} -p ${PORT} -c fsync=off`, 'start'])
const stopDb = () => run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop'])
async function adminQuery(text, params) {
  for (let i = 0; ; i++) {
    try {
      if (!admin) {
        admin = new pg.Client({ host: sock, port: PORT, user: 'postgres', database: 'postgres' })
        admin.on('error', () => { admin = null })
        await admin.connect()
      }
      return (await admin.query(text, params)).rows
    } catch (e) { admin = null; if (i > 20) throw e; await new Promise((r) => setTimeout(r, 250)) }
  }
}

before(() => {
  if (skip) return
  dir = fs.mkdtempSync('/tmp/pgl-dbx-')
  data = path.join(dir, 'data')
  sock = path.join(dir, 's')
  fs.mkdirSync(sock)
  run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-sync', '-E', 'UTF8', '--locale=C'])
  startDb()
})
after(async () => {
  if (skip) return
  await admin?.end().catch(() => {})
  try { stopDb() } catch { /* already stopped */ }
  fs.rmSync(dir, { recursive: true, force: true })
})

// the process holding the connections: its answers, and how it ended if it did
function child() {
  const p = fork(path.join(here, 'fixtures/dbDropChild.mjs'), [], {
    cwd: SERVER, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    // the test's own database; stand-in keys (no .env needed — nothing here reaches Supabase)
    env: { ...process.env, PRO_DB_HOST: sock, PRO_DB_PORT: String(PORT), PRO_DB_USER: 'postgres', PRO_DB_NAME: 'postgres', POSTGRES_PASSWORD: 'unused',
      SERVICE_ROLE_KEY: 'test-service-key', ANON_KEY: 'test-anon-key', PRO_SUPABASE_URL: 'http://127.0.0.1:9' },
  })
  const out = { stderr: '', exit: null }
  p.stderr.on('data', (d) => { out.stderr += d })
  p.stdout.on('data', (d) => { out.stderr += d })
  const exited = new Promise((r) => p.on('exit', (code, signal) => { out.exit = { code, signal }; r(out.exit) }))
  const ask = (cmd, arg = {}) => new Promise((resolve, reject) => {
    const onMsg = (m) => { if (m.cmd === cmd) { p.off('message', onMsg); m.ok ? resolve(m) : reject(new Error(`${cmd}: ${m.error}`)) } }
    p.on('message', onMsg)
    exited.then((e) => reject(new Error(`the process ended (code ${e.code}, signal ${e.signal}) while asked ${cmd}:\n${out.stderr.slice(-2500)}`)))
    if (cmd !== 'ready') p.send({ cmd, ...arg })
  })
  return { p, ask, out, exited, ready: ask('ready') }
}
const alive = (c) => assert.equal(c.out.exit, null, `the process ended: ${JSON.stringify(c.out.exit)}\n${c.out.stderr.slice(-2500)}`)
const failed = (v, what) => assert.notEqual(v, 'answered', `${what} answered after its connection was dropped`)

test('DBX-U-01 the database ends the held connections: the process lives, each held one fails alone, a new query opens a new connection', { skip, timeout: 60_000 }, async (t) => {
  const c = child()
  try {
    await c.ready
    const { pids, idle } = await c.ask('hold')
    assert.equal(idle, 1, 'one connection resting in the pool')
    // every connection of the process at once (the test's own is kept)
    const ended = await adminQuery(`select array_agg(pid)::int[] as pids from (select pid, pg_terminate_backend(pid) from pg_stat_activity
                                    where backend_type = 'client backend' and pid <> pg_backend_pid()) t`)
    for (const pid of Object.values(pids)) assert.ok(ended[0].pids.includes(pid), `${pid} not ended`)
    await new Promise((r) => setTimeout(r, 500))
    alive(c)
    const r = await c.ask('after')
    t.diagnostic(JSON.stringify(r))
    alive(c)
    for (const k of ['tx', 'quick', 'busy', 'inFlight', 'lock']) failed(r[k], k)
    assert.equal(r.again, 42)
    assert.equal(r.quickAgain, 1)
    // the dropped connections were not put back: what the pool has now are live ones only
    assert.ok(r.pool.total <= 2, JSON.stringify(r.pool))
  } finally { await c.ask('exit').catch(() => {}); await c.exited }
  assert.deepEqual(c.out.exit, { code: 0, signal: null }, c.out.stderr)
  assert.doesNotMatch(c.out.stderr, /Unhandled 'error' event/)
})

test('DBX-U-02 the database restarts: the process lives through the outage, a request meanwhile fails, the server answers again by itself', { skip, timeout: 90_000 }, async (t) => {
  const c = child()
  try {
    await c.ready
    await c.ask('hold')
    stopDb()                                       // every connection dropped at once (a fast shutdown: FATAL 57P01 to each)
    await new Promise((r) => setTimeout(r, 300))
    alive(c)
    const d = await c.ask('down')                  // a request while the database is down
    failed(d.query, 'a query while the database was down')
    alive(c)
    startDb()
    const r = await c.ask('after')
    t.diagnostic(JSON.stringify({ down: d, ...r }))
    alive(c)
    for (const k of ['tx', 'quick', 'busy', 'inFlight', 'lock']) failed(r[k], k)
    assert.equal(r.again, 42)
    assert.equal(r.quickAgain, 1)
  } finally { await c.ask('exit').catch(() => {}); await c.exited }
  assert.deepEqual(c.out.exit, { code: 0, signal: null }, c.out.stderr)
  assert.doesNotMatch(c.out.stderr, /Unhandled 'error' event/)
  assert.match(c.out.stderr, /\[db\] connection lost/)  // said once per connection, in the server's log
})

test('DBX-U-03 a connection of the server\'s own (not from a pool) with the guard: its drop is heard, the process lives', { skip, timeout: 60_000 }, async () => {
  const c = child()
  try {
    await c.ready
    const { pid } = await c.ask('raw')
    await adminQuery('select pg_terminate_backend($1)', [pid])
    await new Promise((r) => setTimeout(r, 500))
    alive(c)
    const r = await c.ask('rawAfter')
    failed(r.query, 'the dropped connection')
  } finally { await c.ask('exit').catch(() => {}); await c.exited }
  assert.deepEqual(c.out.exit, { code: 0, signal: null }, c.out.stderr)
})

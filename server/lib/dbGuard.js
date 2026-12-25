// The database connections of the server stay alive when the database drops them (change db-disconnect-no-crash, 2026-12-17).
// A connection the database drops — a restart, a failover, recovery mode, connections ended on the database's side — says so with an
// 'error' event on its client, and an 'error' event nobody hears ends the process: every person's session with it (the development
// database restarted under a reminder job holding a connection). A pool listens to its clients only while they are idle; one taken with
// pool.connect() (a transaction, a lock) has no listener while it is held, and a client opened on its own has none unless it is given one.
// So every client of the server's pools (newPool · guardPool) and every client it opens on its own (guardClient) gets one listener for its
// whole life: the drop is logged once per connection, the query under way fails — that request only — and the pool does not take the client
// back (pg-pool drops a client that can no longer be queried when it is released), so the next query opens a new connection: the server
// answers again by itself once the database is back. No dependencies but pg: lib/supa.js and the modules with pools or clients of their own
// (the lock pool of lib/projectMining.js, the graph installer of lib/ontology/store.js, the rooms' feed of lib/team/messenger.js) share it.
import pg from 'pg'

const GUARD = Symbol('pgLiteGuard')
const LOST = Symbol('pgLiteLost')
const lost = (name) => function onLost(e) {
  if (this[LOST]) return
  this[LOST] = true
  console.warn(`[db] connection lost (${name}): ${String(e?.message || e).slice(0, 200)}`)
}

// a client that outlives its 'error' event (one listener however often it is given — again after its listeners were all removed)
export function guardClient(client, name = 'client') {
  client[GUARD] ||= lost(name)
  if (!client.listeners('error').includes(client[GUARD])) client.on('error', client[GUARD])
  return client
}

// a pool whose clients are all guarded from the moment they connect (pg-pool says 'connect' before handing a new client to anyone); its own
// 'error' event — an idle client dropped — is then already said by that client's listener
export function guardPool(pool, name = 'pool') {
  pool.on('connect', (client) => guardClient(client, name))
  pool.on('error', () => {})
  return pool
}

export const newPool = (opts, name) => guardPool(new pg.Pool(opts), name)

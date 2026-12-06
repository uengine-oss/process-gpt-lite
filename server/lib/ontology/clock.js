// The time a write to the company graph is stamped with (validFrom): the database's clock, not this server's. The company graph lives in the
// same Postgres as Lite's tables (ontological-outside), and the engine reads every MATCH at the database's now — a node stamped by a server
// whose clock runs ahead is in the future there, so the writes that follow it (HAS_TASK, a definition draft, a SET with no validFrom) match
// nothing and are lost without an error (found on the real engine). One read per write path. Used by every write that names its validFrom:
// editmap.js (createSaid · removeSaid · a re-import's 「새 프로세스」 row, stamped with the same time), roles.js, timers.js, ways.js.
import { q } from '../supa.js'

// read: the query function (a caller inside a transaction of its own passes its connection's — projectMining.js inLock). The clock as it is
// now (clock_timestamp), not the transaction's start (now()): a write inside a transaction that waited for its lock is stamped when it is made
export async function graphNow(read = q) {
  const [r] = await read(`select to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as now`)
  return r.now
}

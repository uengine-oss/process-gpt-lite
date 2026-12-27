// 회사 자료 — 원본을 바로 세는 것의 자리(design 「여러 사용자 · 여러 대일 때」, DG-03). 업무가 쓰는 데이터베이스를 함께 쓰므로 함께 도는 수를 묶는다.
//   count({tenant, user, signal, onWait}, fn) → {out: fn 의 답, waited: 자리를 기다린 ms}
//   한 사람 · 회사 · 전체는 셈의 트랜잭션 안의 잠금으로(서버가 죽으면 저절로 풀린다), 서버 하나는 그 서버의 메모리로 센다.
// 하나라도 없으면 연결과 자리를 모두 놓고 조금 뒤에 다시 한다. 먼저 온 것이 꼭 먼저 되지는 않는다.
import { pool } from '../supa.js'
import { slots } from '../slots.js'
import { L } from './say.js'
import { err } from './types.js'
import { LIMITS } from './db.js'

export const WAIT = { sayMs: 1000, maxMs: 10_000, everyMs: 300 }
const here = slots()
const many = (v, normal) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n <= 1000 ? n : normal }
// read each time: a value that is not a count is as if it were not set
export const caps = () => ({ person: many(process.env.PRO_SOR_COUNT_PERSON, 2), company: many(process.env.PRO_SOR_COUNT_COMPANY, 3), server: many(process.env.PRO_SOR_COUNT_SERVER, 4), all: many(process.env.PRO_SOR_COUNT_ALL, 8) })
export const stats = () => here.stats()

const BEGIN = `begin read only; set local statement_timeout = ${LIMITS.statementMs}; set local lock_timeout = ${LIMITS.lockMs}; set local idle_in_transaction_session_timeout = 60000; set local search_path = pg_catalog, public, pg_temp;
  select set_config(name, '500', true) from pg_settings where name = 'client_connection_check_interval' and version() like '%linux%'`
// (the last line: a statement whose asker has hung up ends within half a second, and its turn with it; without it, at the time limit.
// Only Linux surely has it, and where it is missing the setting is an error)

export async function count({ tenant, user, signal, onWait }, fn, { db = pool, sayMs = WAIT.sayMs, maxMs = WAIT.maxMs, everyMs = WAIT.everyMs } = {}) {
  const from = Date.now(), left = () => maxMs - (Date.now() - from)
  const gone = () => err(499, L('그만뒀어요.', 'Stopped.'), 'gone')
  const busy = () => err(503, L('묻는 사람이 많아 아직 세지 못했어요. 옆의 단추로 다시 세어 보세요.', 'Many people are asking, so this is not counted yet. Use the button beside this to count again.'), 'busy')
  let stop
  const stopped = new Promise((_, no) => { stop = () => no(gone()) })
  stopped.catch(() => {})
  if (signal?.aborted) throw gone()
  signal?.addEventListener('abort', stop, { once: true })
  const say = onWait && setTimeout(() => { try { Promise.resolve(onWait()).catch(() => {}) } catch { /* the screen is gone */ } }, sayMs)
  try {
    for (;;) {
      const got = await attempt()
      if (got) return got
      if (left() <= 0) throw busy()
      let t
      await Promise.race([stopped, new Promise((r) => { t = setTimeout(r, Math.min(Math.max(1, left()), everyMs * (0.7 + Math.random() * 0.6))) })]).finally(() => clearTimeout(t))
      if (left() <= 0) throw busy()
    }
  } finally { clearTimeout(say); signal?.removeEventListener('abort', stop) }

  // one try: the server's place, a connection, then a lock for each count → null when any is missing, with nothing kept
  async function attempt() {
    const cap = caps(), place = here.take('count', { perUser: cap.server, atOnce: cap.server })
    if (place.refused) return null
    const c = await connected(place)
    let broken = null, quit = false
    const work = (p) => Promise.race([p, stopped.catch((e) => { quit = true; throw e })])
    try {
      await work(c.query(BEGIN))
      for (const [n, key] of [[cap.person, `person:${tenant}:${user}`], [cap.company, `company:${tenant}`], [cap.all, 'all']]) {
        // (the filter is asked row by row and stops at the first free number: only that one is taken)
        const { rowCount } = await work(c.query('select i from generate_series(1, $2::int) i where pg_try_advisory_xact_lock(hashtextextended($1 || i, 0)) limit 1', [`sor-count:${key}:`, n]))
        if (!rowCount) { await c.query('rollback'); return null }
      }
      clearTimeout(say)
      const waited = Date.now() - from, out = await work(Promise.resolve(fn(c)))
      await c.query('commit')
      return { out, waited }
    } catch (e) {
      // stopped: the connection is closed under the statement (a cancel sent from another connection could hit whatever runs there next)
      if (quit) broken = e
      else await c.query('rollback').catch((x) => { broken = x })
      throw e
    } finally { c.release(broken || undefined); place.release() }
  }
  // a connection, or the end of waiting for one: the server's own work may have them all. One that comes too late goes straight back
  async function connected(place) {
    const p = db.connect()
    let t
    try { return await Promise.race([p, stopped, new Promise((_, no) => { t = setTimeout(() => no(busy()), Math.max(1, left())) })]) } catch (e) {
      p.then((c) => c.release(), () => {}).finally(() => place.release())
      throw e
    } finally { clearTimeout(t) }
  }
}

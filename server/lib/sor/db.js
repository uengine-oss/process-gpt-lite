// 회사 자료 — 회사의 DB 에 들어가는 한 곳(data-architecture.md 2절). 모든 읽기 · 쓰기는 여기 tx() 를 거친다.
//   role 'app'  회사의 자료 계정: 자기 스키마의 행만 읽고 쓴다. 구조 · 기록 · 다른 회사 · pro_* 에 닿지 못한다
//   role 'own'  회사의 구조 계정: 자기 스키마의 테이블을 바꾼다. 변경 계획과 이력 읽기에만 쓴다
// 시간 · 잠금 상한은 계정 설정이 아니라 트랜잭션마다 건다(계정 설정은 세션이 스스로 풀 수 있다).
import crypto from 'node:crypto'
import dns from 'node:dns/promises'
import { config } from '../../config.js'
import { pool, q, newPool } from '../supa.js'
import { L } from './say.js'
import { hostRefusal, isBlockedAddress } from '../linkPreview.js'
import { sealFor, openFor } from '../vault.js'
import { err, quoted, literal, UUID } from './types.js'

export const LIMITS = { statementMs: 5000, lockMs: 300, changeMs: 120_000 }
// ---------- the connections of a company ----------
export const sysOf = (conn) => `${conn.schema_name}_sys`
export const ownRole = (conn) => `${conn.schema_name}_own`
export const appRole = (conn) => `${conn.schema_name}_app`
// a company's own name for its schema: letters it can be told by, and a hash so two ids never meet
export const schemaFor = (tenant) => `co_${String(tenant).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'c'}_${crypto.createHash('sha1').update(String(tenant)).digest('hex').slice(0, 8)}`

export async function home(tenant = config.tenantId) { const [c] = await q(`select * from pro_sor_connections where tenant_id=$1 and kind in ('inside','own') and state='on'`, [tenant]); return c || null }
export async function connection(id, tenant = config.tenantId) {
  const [c] = UUID.test(String(id)) ? await q('select * from pro_sor_connections where id=$1 and tenant_id=$2', [id, tenant]) : []
  if (!c) throw err(404, L('그런 자료 연결이 없어요.', 'There is no such data connection.'), 'not_found')
  return c
}
export const connections = (tenant = config.tenantId) => q('select * from pro_sor_connections where tenant_id=$1 order by (kind = $2), created_at', [tenant, 'outside'])

// ---------- another database ----------
// the address a company gives is opened by this server: only an address on the internet, unless this install allows its own network
// (PRO_SOR_PRIVATE_HOSTS=1 — an install of one company, tests). The address looked up is the one connected to.
export const privateAllowed = () => process.env.PRO_SOR_PRIVATE_HOSTS === '1'
export function readAddress(text) {
  let u
  try { u = new URL(String(text || '').trim()) } catch { throw err(400, L('접속 주소가 올바르지 않아요. postgresql:// 로 시작하는 주소를 넣어 주세요.', 'The address is not valid. It starts with postgresql://.'), 'address') }
  if (!['postgres:', 'postgresql:'].includes(u.protocol) || !u.hostname || !u.username) throw err(400, L('접속 주소가 올바르지 않아요. postgresql:// 로 시작하는 주소를 넣어 주세요.', 'The address is not valid. It starts with postgresql://.'), 'address')
  return { host: u.hostname, port: Number(u.port) || 5432, user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: decodeURIComponent(u.pathname.slice(1)) || 'postgres' }
}
export async function reachable(host) {
  const refuse = () => err(400, L('이 주소에는 연결할 수 없어요. 인터넷에서 닿는 데이터베이스 주소만 쓸 수 있어요.', "This address can't be used. Only a database reachable from the internet can be connected."), 'address')
  if (!privateAllowed() && hostRefusal(host)) throw refuse()
  const list = await dns.lookup(host, { all: true }).catch(() => [])
  if (!list.length) throw err(400, L('그 주소를 찾지 못했어요.', "That address wasn't found."), 'address')
  if (!privateAllowed() && list.some((x) => isBlockedAddress(x.address))) throw refuse()
  return list[0].address
}
const pools = new Map() // connection id → {stamp, pool}
export async function openAddress(a, { max = 3 } = {}) {
  const ip = await reachable(a.host)
  const local = privateAllowed() && isBlockedAddress(ip)
  // (encrypted always; the certificate's name is not checked — hosted Postgres often gives one of its own making)
  return newPool({ host: ip, port: a.port, user: a.user, password: a.password, database: a.database, max, connectionTimeoutMillis: 8000, idleTimeoutMillis: 30_000, allowExitOnIdle: true, ...(local ? {} : { ssl: { rejectUnauthorized: false, servername: a.host } }) }, 'company data')
}
export const seal = (id, address) => sealFor(id, JSON.stringify(address), 'sor')
async function poolOf(conn) {
  if (conn.kind === 'inside') return pool
  const stamp = `${conn.updated_at?.getTime?.() || conn.updated_at}`
  const had = pools.get(conn.id)
  if (had?.stamp === stamp) return had.pool
  if (had) { pools.delete(conn.id); had.pool.end().catch(() => {}) }
  const p = await openAddress(JSON.parse(await openFor(conn.id, conn.secret, 'sor')))
  pools.set(conn.id, { stamp, pool: p })
  return p
}
export async function forgetPool(id) { const h = pools.get(id); pools.delete(id); if (h) await h.pool.end().catch(() => {}) }

// ---------- one transaction in the company's database ----------
// act: who does it and why — {via: hand|step|sheet|import|change|restore|merge, actor, name, case_id, step_id, step_name, change_id, at, key}
//   the triggers put it beside every row they note; a session that says nothing here is noted as 「직접」 with its database account
export async function tx(conn, { role = 'app', readOnly = false, act = null, statementMs = LIMITS.statementMs, lockMs = LIMITS.lockMs, snapshot = false } = {}, fn) {
  const outside = conn.kind === 'outside'
  if (outside && (!readOnly || act)) throw err(403, L('이 자료는 읽기만 할 수 있어요.', 'This data can only be read.'), 'read_only')
  // (what the driver says of a connection it could not make has the address and the account in it: for a database that is not Lite's own, only its code goes on)
  const c = await (await poolOf(conn)).connect().catch((e) => { throw conn.kind === 'inside' || e.status ? e : Object.assign(new Error(`the company's database could not be reached (${e.code || 'unknown'})`), { code: e.code }) })
  let broken = null
  try {
    await c.query(`begin${snapshot ? ' isolation level repeatable read' : ''}${readOnly ? ' read only' : ''}`)
    await c.query(`set local statement_timeout = ${Math.round(statementMs)}; set local lock_timeout = ${Math.round(lockMs)}; set local idle_in_transaction_session_timeout = 60000; set local search_path = pg_catalog, pg_temp`)
    if (act) await c.query(`select ${quoted(sysOf(conn))}.begin_act($1::jsonb)`, [JSON.stringify(act)])
    if (!outside && role) await c.query(`set local role ${quoted(role === 'own' ? ownRole(conn) : appRole(conn))}`)
    const out = await fn(c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch((x) => { broken = x })
    throw e
  } finally { c.release(broken || undefined) }
}
// from here on in this transaction what is written is somebody else's doing (a value a person corrected, moved in with the step's own — outbox.js)
export async function acting(c, conn, act, role = 'app') {
  await c.query('reset role')
  await c.query(`select ${quoted(sysOf(conn))}.begin_act($1::jsonb)`, [JSON.stringify(act)])
  await c.query(`set local role ${quoted(role === 'own' ? ownRole(conn) : appRole(conn))}`)
}
// tries again while another session holds the table: gives way for a moment rather than making everybody behind it wait
export async function patient(fn, { tries = 8 } = {}) {
  for (let i = 0; ; i++) {
    try { return await fn() } catch (e) {
      if (!['55P03', '40P01'].includes(e.code)) throw e
      if (i + 1 >= tries) throw err(409, L('다른 작업이 이 테이블을 쓰고 있어서 바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.', 'Something else is using this table, so nothing was changed. Try again in a moment.'), 'busy')
      await new Promise((r) => setTimeout(r, 150 * 2 ** Math.min(i, 4) + Math.random() * 150))
    }
  }
}
export { quoted, literal, crypto }

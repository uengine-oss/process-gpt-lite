// 회사 자료 — 회사가 가진 데이터베이스 연결하기(data-architecture.md 2절).
//   outside  이미 있는 다른 시스템의 DB(ERP 등). 늘 읽기 전용 트랜잭션으로만 들어간다. 테이블마다 이름표 · 보는 사람 · 민감 열을 관리자가 정하고, 정하기 전에는 관리자만 본다
//   own      회사가 가진 Postgres 를 회사 자료의 집으로 쓴다. 아직 테이블을 하나도 만들지 않은 회사만 고를 수 있다
// 접속 정보는 암호화해 두고 화면 · 로그 · 오류 글에 다시 보이지 않는다.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import { read, tableOf, own } from './catalog.js'
import { build, upgrade } from './provision.js'
import * as G from './grown.js'
import { err, KINDS } from './types.js'
import { pick } from './rows.js'

const T = () => config.tenantId
async function boss(user) { const w = await AC.who(user); if (!w.admin) throw err(403, L('데이터베이스 연결은 관리자만 할 수 있어요.', 'Only an administrator can connect a database.'), 'forbidden'); return w }
// why it could not be reached, in words that hold nothing of the address
const why = (e) => { if (e.status) return e; const c = e.code || ''
  if (['28P01', '28000'].includes(c)) return err(422, L('계정이나 비밀번호가 맞지 않아요.', 'The account or password is not right.'), 'connect')
  if (c === '3D000') return err(422, L('그런 이름의 데이터베이스가 없어요.', 'There is no database of that name.'), 'connect')
  return err(422, L('연결하지 못했어요. 주소와 포트, 바깥에서 들어오는 연결을 받는지 확인해 주세요.', "It couldn't be reached. Check the address and port, and that it takes connections from outside."), 'connect') }
async function once(address, fn) { let p; try { p = await DB.openAddress(address, { max: 1 }); const c = await p.connect(); try { await c.query('begin read only'); await c.query("set local statement_timeout = 8000"); return await fn(c) } finally { await c.query('rollback').catch(() => {}); c.release() } } catch (e) { throw why(e) } finally { await p?.end().catch(() => {}) } }
// a first look: which groups of tables there are, and whether this account could write
export async function look(user, { address }) {
  await boss(user)
  return once(DB.readAddress(address), async (c) => {
    const { rows } = await c.query(`select n.nspname as name, count(*)::int as tables, bool_or(has_table_privilege(k.oid, 'insert') or has_table_privilege(k.oid, 'update') or has_table_privilege(k.oid, 'delete')) as writes from pg_class k join pg_namespace n on n.oid = k.relnamespace
      where k.relkind in ('r', 'p') and has_schema_privilege(n.oid, 'usage') and has_table_privilege(k.oid, 'select') and n.nspname !~ '^(pg_|information_schema$)' group by 1 order by (n.nspname = 'public') desc, 2 desc, 1 limit 50`)
    const { rows: [m] } = await c.query(`select has_database_privilege(current_database(), 'create') as makes, (select rolcreaterole or rolsuper from pg_roles where rolname = current_user) as roles, current_setting('server_version_num')::int as v`)
    return { schemas: rows, home: m.makes && m.roles && m.v >= 140000 }
  })
}
export async function connect(user, { name, address, schema = 'public', kind = 'outside' }) {
  await boss(user)
  const a = DB.readAddress(address), id = crypto.randomUUID(), label = String(name || '').trim().slice(0, 60)
  if (!label) throw err(422, L('이 자료의 이름을 적어 주세요.', 'Give this data a name.'), 'name')
  if (!['outside', 'own'].includes(kind)) throw err(400, L('고를 수 없는 값이에요.', 'That is not one of the values.'), 'kind')
  const place = `${a.host.split('.')[0].slice(0, 6)}…`, secret = await DB.seal(id, a)
  if (kind === 'outside') {
    await once(a, async (c) => { if (!(await c.query('select 1 from pg_namespace where nspname=$1 and has_schema_privilege(oid, $2)', [String(schema), 'usage'])).rows.length) throw err(422, L('그 묶음을 찾지 못했어요.', "That group of tables wasn't found."), 'schema') })
    await q(`insert into pro_sor_connections (id, tenant_id, kind, name, schema_name, secret, place, created_by) values ($1,$2,'outside',$3,$4,$5,$6,$7)`, [id, T(), label, String(schema), secret, place, user.id])
    return { id }
  }
  const seen = await look(user, { address })
  if (!seen.home) throw err(422, L('이 계정으로는 회사 자료의 집을 만들 수 없어요. 스키마와 계정을 만들 수 있는 계정(Supabase 는 postgres)으로 연결해 주세요.', "This account can't make the company's home. Connect with one that may create schemas and roles (postgres on Supabase)."), 'account')
  const had = await DB.home()
  const kept = () => err(409, L('사람이 고치거나 지운 값이 있어서 회사 자료를 두는 데이터베이스를 바꿀 수 없어요. 기존 데이터베이스를 그대로 쓰고, 이 데이터베이스는 바깥 자료로 연결해 주세요.', 'People have corrected or erased values here, so the home stays where it is. Connect this database as outside data instead.'), 'home')
  if (had) await upgrade(had)
  if (had && await G.any(had)) throw kept()
  if (had && (await read(had)).tables.length) throw err(409, L('이미 만든 테이블이 있어서 집을 옮길 수 없어요. 먼저 정한 자리에 그대로 두고, 이 데이터베이스는 바깥 자료로 연결해 주세요.', 'There already are tables, so the home stays where it is. Connect this database as outside data instead.'), 'home')
  const conn = { id, kind: 'own', schema_name: DB.schemaFor(T()), secret, updated_at: new Date() }
  try { await build(conn) } catch (e) { throw why(e) } finally { await DB.forgetPool(id) }
  // (looked at once more with everybody who writes one kept out — grown.js hold: whoever comes after finds the new home. What is defined on the originals
  // alone belongs to no database: it is let go of first, so it doesn't go with the old one)
  const move = async (run) => {
    if (had) {
      await run('update pro_sor_queries set connection_id=null where connection_id=$1', [had.id])
      await run(`delete from pro_sor_connections where id=$1 and not exists (select 1 from pro_sor_owners where connection_id=$1)`, [had.id])
    }
    await run(`insert into pro_sor_connections (id, tenant_id, kind, name, schema_name, secret, place, created_by) values ($1,$2,'own',$3,$4,$5,$6,$7)`, [id, T(), label, conn.schema_name, secret, place, user.id])
  }
  const lite = await pool.connect()
  try {
    await lite.query('begin')
    if (had) await DB.tx(had, { role: 'own' }, async (c) => {
      await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`sor-grown:${had.schema_name}`])
      if (await G.any(had, c) || (await read(had, c)).tables.length) throw kept()
      await move((s, v) => lite.query(s, v)); await lite.query('commit')
    })
    else { await move((s, v) => lite.query(s, v)); await lite.query('commit') }
  } catch (e) { await lite.query('rollback').catch(() => {}); throw e } finally { lite.release() }
  return { id }
}
// what the company says of each table of another system: its name in plain words, who sees it, which columns are not sensitive
export async function describe(user, id, { tables }) {
  await boss(user)
  const conn = await DB.connection(id)
  if (conn.kind !== 'outside') throw err(400, L('바깥 자료에서만 정할 수 있어요.', 'This is for outside data only.'), 'kind')
  const cat = await read(conn), set = { ...(conn.settings?.tables || {}) }, line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
  for (const [key, x] of Object.entries(tables || {})) {
    const t = tableOf(cat, key)
    if (!t) throw AC.denied()
    if (x.see !== undefined && !['team', 'roles', 'managers'].includes(x.see)) throw err(422, L('볼 수 있는 사람을 골라 주세요.', 'Choose who can see it.'), 'see')
    const was = set[t.name] || {}, columns = { ...(was.columns || {}) }
    for (const [ck, y] of Object.entries(x.columns || {})) { const c = own(t).find((z) => z.id === ck || z.name === ck); if (!c) throw AC.denied(); columns[c.name] = { ...(columns[c.name] || {}), ...(y.label !== undefined ? { label: line(y.label, 60) || c.name } : {}), ...(y.sensitive !== undefined ? { sensitive: !!y.sensitive } : {}), ...(y.kind && KINDS[y.kind] ? { kind: y.kind } : {}), ...(y.unit !== undefined ? { unit: line(y.unit, 20) } : {}) } }
    set[t.name] = { ...was, ...(x.label !== undefined ? { label: line(x.label, 60) || t.name } : {}), ...(x.desc !== undefined ? { desc: line(x.desc, 300) } : {}), ...(x.see !== undefined ? { see: x.see } : {}), ...(x.roles !== undefined ? { roles: (Array.isArray(x.roles) ? x.roles : []).map((r) => line(r, 60)).filter(Boolean).slice(0, 20) } : {}), ...(x.title !== undefined && own(t).some((c) => c.id === x.title || c.name === x.title) ? { title: x.title } : {}), columns }
  }
  await q('update pro_sor_connections set settings = settings || $2::jsonb where id=$1', [conn.id, JSON.stringify({ tables: set })])
  return { ok: true }
}
export async function disconnect(user, id) {
  await boss(user)
  const conn = await DB.connection(id)
  if (conn.kind !== 'outside') throw err(400, L('회사 자료의 집은 끊을 수 없어요.', "The company's home can't be disconnected."), 'kind')
  const home = await DB.home(), used = home ? (await read(home)).tables.flatMap((t) => t.columns.filter((c) => c.far?.connection === conn.id).map((c) => `${t.label} · ${c.label}`)) : []
  if (used.length) throw err(409, L(`이 자료의 항목을 고르는 열이 있어서 연결을 끊을 수 없어요: ${used.join(', ')}`, `Columns point to this data, so it can't be disconnected: ${used.join(', ')}`), 'used')
  await q('delete from pro_sor_connections where id=$1', [conn.id])
  await DB.forgetPool(conn.id)
  return { ok: true }
}

// ---------- 바깥 자료의 행을 가리키는 칸 ----------
export async function assertFar(ops) {
  for (const o of ops || []) for (const c of [o?.column, ...(Array.isArray(o?.columns) ? o.columns : [])]) if (c?.far) {
    const conn = await DB.connection(c.far.connection), t = conn.kind === 'outside' && tableOf(await read(conn), String(c.far.table))
    if (!t || !t.key) throw err(422, L('그 바깥 테이블은 가리킬 수 없어요. 행을 알아보는 열이 하나인 테이블만 고를 수 있어요.', "That outside table can't be pointed to: it needs one column that identifies its rows."), 'far')
  }
}
export const pickFar = (user, connection, table, opts = {}, given = {}) => pick(user, connection, table, opts, given)
// the names of outside rows by their keys. When it can't be reached or seen, that is said — the key itself is not a name
export async function farNames(user, far, keys, { w = null } = {}) {
  const out = new Map()
  try { for (let i = 0; i < keys.length; i += 50) for (const r of (await pickFar(user, far.connection, far.table, { ids: keys.slice(i, i + 50), limit: 50 }, { w })).rows) out.set(r.id, r.name) } catch (e) {
    if (!e.status) console.warn('[company data] outside', e.code || 'unreachable')
    for (const k of keys) if (!out.has(k)) out.set(k, e.status ? L('(볼 수 없는 자료)', "(can't be seen)") : L('(지금 연결되지 않음)', '(not reachable now)'))
  }
  for (const k of keys) if (!out.has(k)) out.set(k, L('(그 자료에 없음)', '(not in that data)'))
  return out
}

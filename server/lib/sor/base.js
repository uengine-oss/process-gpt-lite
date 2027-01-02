// 회사 자료 — 기준 사본 한 벌(change restore-from-change-log). 변경 기록으로 만들 수 없는 날(기록이 끊김 · 구조를 바꾸기 앞의 사본이 기한을 넘김)의 출발점이고,
// 한 주에 한 번 새 것으로 바뀐다.
//   Lite 안의 회사 자료   비공개 저장소(lib/privateStore.js)의 company-data/<회사>/<연결>/<기준 사본>/… — 압축하고, 사본마다 다른 키로 잠근다. 키는 회사의 _sys 에 봉해 둔다
//   회사가 가진 DB        그 DB 의 _sys 안에 둔다: 회사의 값을 그 DB 밖으로 가져오지 않는다
// 개인정보를 지우면(rows.js erase) 같은 트랜잭션에서 기준 사본의 줄과 키를 지운다 — 그때부터 아무도 못 읽고, 파일은 이어서 지운다. 새 사본은 다음 차례에 뜬다.
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { promisify } from 'node:util'
import { q, admin } from '../supa.js'
import * as PS from '../privateStore.js'
import { sealFor, openFor } from '../vault.js'
import * as DB from './db.js'
import * as PA from './past.js'
import { kept, placeOf } from './kept.js'
import { quoted } from './types.js'

const gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip)
export const KEEP = { days: 7, ms: 10 * 60_000, part: 8 * 1024 * 1024, rows: 2000, bytes: () => Number(process.env.PRO_SOR_BASE_MAX_MB || 2048) * 1024 * 1024 }
const FIELDS = `b.id, b.at, (extract(epoch from b.at) * 1000000)::bigint::text as us, b.mark_id, b.place, b.secret, b.parts, b.rows::text as rows, b.bytes::text as bytes`
// an erasing that had begun when the set was read is told by its time: one that began up to five minutes before may not be in it
const STALE = (sys) => `exists (select 1 from ${sys}.erased e where e.at > b.at - interval '5 minutes')`
const prefix = (conn) => `company-data/${PS.seg(conn.tenant_id)}/${conn.id}/`
const lock = (key, k, buf) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); c.setAAD(Buffer.from(key)); const out = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([iv, c.getAuthTag(), out]) }
const unlock = (key, k, buf) => { const d = crypto.createDecipheriv('aes-256-gcm', k, buf.subarray(0, 12)); d.setAAD(Buffer.from(key)); d.setAuthTag(buf.subarray(12, 28)); return Buffer.concat([d.update(buf.subarray(28)), d.final()]) }

export async function latest(c, conn) { return (await c.query(`select ${FIELDS}, ${STALE(quoted(DB.sysOf(conn)))} as stale from ${quoted(DB.sysOf(conn))}.bases b order by b.at desc limit 1`)).rows[0] || null }
// the files of sets that are no more. One that could not be removed is unreadable already (its key is gone) and is taken by the next sweep
export async function discard(rows) {
  const keys = rows.filter((r) => r.place === 'files').flatMap((r) => r.parts.flatMap((p) => p.keys))
  for (let i = 0; i < keys.length; i += 500) { const { error } = await admin.storage.from(PS.BUCKET).remove(keys.slice(i, i + 500)); if (error) throw new Error(`private store: ${error.message}`) }
  return keys.length
}
// (in the transaction that erases: when it is committed the set can no longer be opened) → what discard() takes
export async function forget(c, conn) {
  const sys = DB.sysOf(conn)
  if (!(await c.query('select to_regclass($1) as r', [`${quoted(sys)}.bases`])).rows[0].r) return [] // (a home made before there were any)
  return (await c.query(`delete from ${quoted(sys)}.bases returning id, place, parts`)).rows
}
// files no set speaks of: of a server that stopped halfway, or a removal that failed
export async function sweep(conn) {
  if (conn.kind !== 'inside') return 0
  const kept = await DB.tx(conn, { role: 'own', readOnly: true }, (c) => c.query(`select id::text as id from ${quoted(DB.sysOf(conn))}.bases`)).then((r) => r.rows.map((x) => x.id)), at = prefix(conn)
  const rows = await q(`select name from storage.objects where bucket_id = $1 and starts_with(name, $2) and created_at < now() - interval '1 hour' and split_part(name, '/', 4) <> all($3::text[]) limit 1000`, [PS.BUCKET, at, kept])
  return discard([{ place: 'files', parts: [{ keys: rows.map((r) => r.name) }] }])
}

// a new set in place of the last: every table as of one moment, with that moment's mark. → {rows, bytes, raw} | null (another server is at it) ; over a limit → throws {late}
export async function take(conn, { ms = KEEP.ms, max = KEEP.bytes() } = {}) {
  const id = crypto.randomUUID(), sys = quoted(DB.sysOf(conn)), files = conn.kind === 'inside', key = files ? crypto.randomBytes(32) : null, until = Date.now() + ms, sent = []
  const late = (why) => { throw Object.assign(new Error(`company data: the kept set was not taken (${why})`), { late: why }) }
  const secret = files ? await sealFor(conn.id, key.toString('base64'), 'sor-base') : null
  try {
    const out = await DB.tx(conn, { role: 'own', snapshot: true, statementMs: 60_000 }, async (c) => {
      if (!(await c.query('select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok', [`sor-base:${conn.schema_name}`])).rows[0].ok) return null
      const m = await PA.mark(c, conn), parts = [], blobs = []
      let rows = 0, bytes = 0, raw = 0
      for (const [n, t] of m.shape.entries()) {
        const p = { table: t.id, rows: 0, keys: [] }; let buf = [], size = 0
        const put = async () => {
          if (!size) return
          const name = `${files ? prefix(conn) : ''}${id}/${n}/${p.keys.length}`, zip = await gzip(Buffer.from(buf.join('\n')), { level: 6 })
          bytes += zip.length; raw += size; buf = []; size = 0
          if (bytes > max) late('size')
          if (files) { sent.push(name); await PS.put(name, lock(name, key, zip)) } else blobs.push([name, zip])
          p.keys.push(name)
        }
        await c.query(`declare part no scroll cursor for select to_jsonb(a.*)::text as j from ${quoted(placeOf(conn, t))}.${quoted(t.name)} a where ${kept(t).where || 'true'}`)
        for (;;) {
          if (Date.now() > until) late('time')
          const got = (await c.query(`fetch ${KEEP.rows} from part`)).rows
          for (const r of got) { buf.push(r.j); size += Buffer.byteLength(r.j) + 1; p.rows++; if (size >= KEEP.part) await put() }
          if (got.length < KEEP.rows) break
        }
        await put(); await c.query('close part'); parts.push(p); rows += p.rows
      }
      const old = (await c.query(`delete from ${sys}.bases returning id, place, parts`)).rows
      await c.query(`insert into ${sys}.bases (id, at, mark_id, place, secret, parts, rows, bytes) values ($1, $2, $3, $4, $5, $6, $7, $8)`, [id, m.at, m.id, files ? 'files' : 'own', secret, JSON.stringify(parts), rows, bytes])
      for (const [k, data] of blobs) await c.query(`insert into ${sys}.base_parts (base_id, key, data) values ($1, $2, $3)`, [id, k, data])
      return { rows, bytes, raw, old }
    })
    if (out) await discard(out.old).catch((e) => console.warn('[company data] old kept set', e.message))
    return out && { rows: out.rows, bytes: out.bytes, raw: out.raw }
  } catch (e) {
    if (sent.length) await discard([{ place: 'files', parts: [{ keys: sent }] }]).catch(() => {})
    if (e.code === '40001') return null // (somebody's data was erased meanwhile, and the last set with it: this one goes too, and the next turn takes another)
    throw e
  }
}
// what is there now is not to be kept: somebody's data was erased while or after it was read
export async function dropStale(conn) {
  const gone = await DB.tx(conn, { role: 'own' }, async (c) => (await c.query(`delete from ${quoted(DB.sysOf(conn))}.bases b where ${STALE(quoted(DB.sysOf(conn)))} returning id, place, parts`)).rows)
  if (gone.length) await discard(gone).catch((e) => console.warn('[company data] stale kept set', e.message)) // (unreadable already; sweep takes the files)
  return gone.length
}
// the set read back into tables of this transaction only → what past.js way() takes as `base`. ids: only these tables; slice: only that share of the rows
export async function load(c, conn, b, { ids = null, slice = null, until = Infinity } = {}) {
  const [mark] = await PA.marks(c, conn, 'id = $1', [b.mark_id]), key = b.place === 'files' ? Buffer.from(await openFor(conn.id, b.secret, 'sor-base'), 'base64') : null, tables = new Map()
  for (const p of b.parts) {
    const t = mark.shape.find((x) => x.id === p.table)
    if (!t || (ids && !ids.includes(t.id))) continue
    const rel = `pg_temp.${quoted(`base_${crypto.randomBytes(6).toString('hex')}`)}`
    await c.query(`create temp table ${rel.slice(8)} (${t.columns.map((x) => `${quoted(x.name)} ${x.type}`).join(', ')}) on commit drop`)
    for (const k of p.keys) {
      const zip = key ? unlock(k, key, (await PS.bytes(k)).buf) : (await c.query(`select data from ${quoted(DB.sysOf(conn))}.base_parts where base_id = $1 and key = $2`, [b.id, k])).rows[0].data
      const lines = (await gunzip(zip)).toString('utf8').split('\n')
      for (let i = 0; i < lines.length; i += KEEP.rows) {
        if (Date.now() > until) throw Object.assign(new Error('the kept set was not read in time'), { late: 'time' })
        await c.query(`insert into ${rel} select s.* from jsonb_populate_recordset(null::${rel}, $1::jsonb) s where true${PA.slicePart('s.id', slice)}`, [`[${lines.slice(i, i + KEEP.rows).join(',')}]`])
      }
    }
    await c.query(`alter table ${rel} add primary key (id)`); await c.query(`analyze ${rel}`)
    tables.set(t.id, { table: t, rel })
  }
  return { mark, tables }
}

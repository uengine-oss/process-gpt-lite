// 회사 자료 — 테이블 · 열 · 관계를 볼 때 DB 에서 읽는다. 따로 적어 두고 맞추지 않는다(data-architecture.md 4절).
//   업무 말로 된 이름 · 설명 · 바뀌지 않는 id 는 DB 의 COMMENT 에 JSON 으로 있다: {"id","label","desc","kind","unit","choices",…}
//   사람이 DB 에서 바로 만든 테이블 · 열은 COMMENT 가 없다: 이름이 이름표이고, 민감 여부를 정할 때까지 관리하는 사람만 값을 본다
import * as DB from './db.js'
import { KINDS, kindOf, quoted, literal } from './types.js'
import { TRIGGERS } from './provision.js'

// (pg_catalog, never information_schema: with many companies in one database the latter was 150 times slower)
const SQL = `
select c.relname as name, obj_description(c.oid, 'pg_class') as comment, greatest(c.reltuples, 0)::bigint as rows,
  (select json_agg(json_build_object('name', a.attname, 'n', a.attnum, 'type', format_type(a.atttypid, a.atttypmod), 'required', a.attnotnull, 'comment', col_description(c.oid, a.attnum), 'def', pg_get_expr(d.adbin, d.adrelid)) order by a.attnum)
     from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as cols,
  (select json_agg(json_build_object('name', k.conname, 'type', k.contype, 'cols', (select json_agg(a.attname order by x.o) from unnest(k.conkey) with ordinality x(n, o) join pg_attribute a on a.attrelid = k.conrelid and a.attnum = x.n),
      'to', t.relname, 'toSchema', tn.nspname, 'toCols', (select json_agg(a.attname order by x.o) from unnest(k.confkey) with ordinality x(n, o) join pg_attribute a on a.attrelid = k.confrelid and a.attnum = x.n), 'comment', obj_description(k.oid, 'pg_constraint'), 'valid', k.convalidated) order by k.conname)
     from pg_constraint k left join pg_class t on t.oid = k.confrelid left join pg_namespace tn on tn.oid = t.relnamespace where k.conrelid = c.oid and k.contype in ('p', 'f', 'u', 'c')) as cons,
  (select json_agg(json_build_object('name', i.relname, 'cols', (select json_agg(a.attname) from unnest(x.indkey) n join pg_attribute a on a.attrelid = c.oid and a.attnum = n), 'primary', x.indisprimary) order by i.relname) from pg_index x join pg_class i on i.oid = x.indexrelid where x.indrelid = c.oid) as indexes,
  (select json_agg(g.tgname) from pg_trigger g where g.tgrelid = c.oid and not g.tgisinternal and g.tgenabled in ('O', 'A')) as triggers
from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = $1 and c.relkind in ('r', 'p') order by c.relname`

const said = (comment) => { try { const x = JSON.parse(comment); return x && typeof x === 'object' && !Array.isArray(x) ? x : {} } catch { return comment ? { label: String(comment).slice(0, 60) } : {} } }
const SYSTEM = { id: 'uuid', created_at: 'timestamp with time zone', updated_at: 'timestamp with time zone' }

// a column no row can be made without
export const mustFill = (c) => c.required && c.def === null

export async function read(conn, c = null) {
  const run = async (x) => (await x.query(SQL, [conn.schema_name])).rows
  const rows = c ? await run(c) : await DB.tx(conn, { role: 'own', readOnly: true }, run)
  return shape(rows, conn)
}
// (pure) the rows of SQL → the company's model
export function shape(rows, conn) {
  const outside = conn.kind === 'outside', set = conn.settings?.tables || {}
  const idOf = new Map(rows.map((r) => [r.name, said(r.comment).id || `name:${r.name}`]))
  const tables = rows.map((r) => {
    const t = outside ? { label: said(r.comment).label, ...set[r.name] } : said(r.comment)
    const pk = (r.cons || []).find((k) => k.type === 'p')?.cols || []
    const fks = (r.cons || []).filter((k) => k.type === 'f' && k.cols.length === 1 && k.toSchema === conn.schema_name)
    const columns = (r.cols || []).map((a) => {
      const m = outside ? { label: said(a.comment).label, ...(set[r.name]?.columns?.[a.name] || {}) } : said(a.comment)
      const fk = fks.find((k) => k.cols[0] === a.name)
      const system = !outside && SYSTEM[a.name] === a.type && !m.id
      return {
        id: m.id || `name:${a.name}`, name: a.name, label: m.label || a.name, desc: m.desc || '', kind: kindOf(a.type, m.kind, !!fk), type: a.type, required: a.required, def: a.def || null,
        ...(m.choices ? { choices: m.choices } : {}), ...(m.unit ? { unit: m.unit } : {}), ...(m.currency_by ? { currency_by: m.currency_by } : {}), ...(m.far ? { far: m.far } : {}),
        sensitive: system ? false : m.sensitive !== false, said: m.sensitive !== undefined, ...(system ? { system: true } : {}),
        ...(fk ? { ref: { table: idOf.get(fk.to), name: fk.to, on: fk.toCols[0], constraint: fk.name, label: said(fk.comment).label || '', valid: fk.valid } } : {}),
      }
    })
    const own = columns.filter((x) => !x.system)
    return {
      id: idOf.get(r.name), name: r.name, label: t.label || r.name, desc: t.desc || '', see: ['team', 'case', 'roles', 'managers'].includes(t.see) ? t.see : 'managers', roles: Array.isArray(t.roles) ? t.roles : [],
      title: own.find((x) => x.id === t.title || x.name === t.title)?.id || own.find((x) => x.kind === 'text')?.id || own[0]?.id || null,
      rows: Number(r.rows), key: pk.length === 1 ? pk[0] : null, columns, indexes: (r.indexes || []).filter((i) => !i.primary).map((i) => ({ name: i.name, columns: i.cols })),
      checks: (r.cons || []).filter((k) => k.type === 'c').map((k) => k.name), logged: outside ? null : TRIGGERS.every((g) => (r.triggers || []).includes(g)), ...(outside ? { outside: true } : {}),
    }
  })
  return { connection: conn.id, schema: conn.schema_name, kind: conn.kind, tables }
}
export const tableOf = (cat, key) => cat.tables.find((t) => t.id === key) || cat.tables.find((t) => t.name === key) || null
export const columnOf = (t, key) => t?.columns.find((c) => c.id === key) || t?.columns.find((c) => c.name === key) || null
export const own = (t) => t.columns.filter((c) => !c.system)
export const titleOf = (t) => columnOf(t, t.title)

// what COMMENT holds: only what the database cannot say itself
export const tableComment = (t) => JSON.stringify({ id: t.id, label: t.label, ...(t.desc ? { desc: t.desc } : {}), see: t.see, ...(t.see === 'roles' ? { roles: t.roles } : {}), ...(t.title ? { title: t.title } : {}) })
export const columnComment = (c) => JSON.stringify({ id: c.id, label: c.label, kind: c.kind, ...(c.desc ? { desc: c.desc } : {}), ...(c.unit ? { unit: c.unit } : {}), ...(c.currency_by ? { currency_by: c.currency_by } : {}), ...(c.kind === 'choice' ? { choices: c.choices || [] } : {}), ...(c.far ? { far: c.far } : {}), sensitive: !!c.sensitive })
export const at = (cat, t) => `${quoted(cat.schema)}.${quoted(t.name)}`

// a column in a select list as the screens take it: days as days, amounts exact
export function show(c, alias = '') {
  const x = `${alias}${quoted(c.name)}`
  if (c.kind === 'date' || c.type === 'date') return `${x}::text`
  if (c.kind === 'datetime') return `to_char(${x}${c.type === 'timestamp without time zone' ? " at time zone 'Asia/Seoul'" : ''} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`
  if (KINDS[c.kind]?.sql === 'numeric') return `${x}::text`
  if (c.kind === 'other') return `left(${x}::text, 200)`
  return x
}
export const selectList = (cols, alias = '') => cols.map((c) => `${show(c, alias)} as ${quoted(c.name)}`).join(', ')
export const cast = (c, n) => (c.kind === 'choice' || c.type === 'text' ? `$${n}::text` : `$${n}::${c.type}`)
export { literal }

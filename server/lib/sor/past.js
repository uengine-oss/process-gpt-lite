// 회사 자료 — 변경 기록으로 지난날의 표 만들기(change restore-from-change-log). 테이블이 원본이고, 여기서 만든 표는 지난 모습을 볼 때만 쓴다.
//   mark(c, conn)            그날의 자리: 기록의 번호 · 그때 열려 있던 트랜잭션 · 테이블의 모양. 값은 없다
//   way(c, conn, m, t)       그날로 가는 길: 가장 가까운 온전한 표 하나 — 지금 표 · 구조를 바꾸기 앞의 사본 · 기준 사본. 없으면 까닭
//   rowsSql(...)             그 표에서 기록을 거꾸로(기준 사본이 그날보다 앞이면 앞으로) 적용한 조회문
// 맞는지 모르는 표를 만들지 않는다: 기록이 끊겼거나 구조가 기록 밖에서 바뀌었으면 만들 수 없다고 한다.
import * as DB from './db.js'
import { quoted, literal } from './types.js'
import { TRIGGERS } from './provision.js'
import { kept, placeOf } from './kept.js'

// a transaction may have been open for this long when a day was marked: its lines have lower numbers and still come after it
const OPEN = '6 hours'
const SHAPE = `select c.oid::text as oid, c.relname as name, obj_description(c.oid, 'pg_class') as comment, greatest(c.reltuples, 0)::bigint::text as rows,
  (select json_agg(json_build_object('n', a.attnum, 'name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'comment', col_description(c.oid, a.attnum)) order by a.attnum) from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as cols,
  (select array_agg(g.tgname::text) from pg_trigger g where g.tgrelid = c.oid and not g.tgisinternal and g.tgenabled in ('O', 'A')) as triggers
from pg_class c join pg_namespace n on n.oid = c.relnamespace where (n.nspname = $1 or (n.nspname = $2 and c.relname = 'grown_values')) and c.relkind = 'r' order by c.relname`
const said = (x) => { try { const v = JSON.parse(x); return v && typeof v === 'object' ? v : {} } catch { return {} } }
const SYSTEM = new Set(['id', 'created_at', 'updated_at'])
// the tables of the company as the database has them: whose columns they are is told by the database's own number of each, which a new column of an old name does not get
export async function shapes(c, conn) {
  return (await c.query(SHAPE, [conn.schema_name, DB.sysOf(conn)])).rows.map((r) => {
    const t = said(r.comment)
    return { id: t.id || `name:${r.name}`, name: r.name, label: t.label || r.name, oid: r.oid, rows: Number(r.rows), logged: TRIGGERS.every((g) => (r.triggers || []).includes(g)),
      columns: (r.cols || []).map((x) => { const m = said(x.comment); return { n: x.n, id: m.id || `name:${x.name}`, name: x.name, label: m.label || x.name, type: x.type, ...(SYSTEM.has(x.name) && !m.id ? { system: true } : {}) } }) }
  }).filter((t) => t.columns.some((x) => x.name === 'id' && x.type === 'uuid') && kept(t))
}
// (in a transaction of one snapshot: what the mark says and what is read beside it are of the same moment)
export async function mark(c, conn, { copied = false, id = null } = {}) {
  const sys = quoted(DB.sysOf(conn)), shape = await shapes(c, conn)
  const { rows: [m] } = await c.query(`insert into ${sys}.marks (id, seq, low, shape, copied)
    select coalesce($3::uuid, gen_random_uuid()), s.seq, coalesce((select l.seq from ${sys}.log l where l.seq <= s.seq and l.at <= now() - interval '${OPEN}' order by l.seq desc limit 1), 0), $1, $2
      from (select coalesce(max(seq), 0) as seq from ${sys}.log) s returning ${FIELDS}`, [JSON.stringify(shape), copied, id])
  return m
}
const US = (a) => `(extract(epoch from ${a}at) * 1000000)::bigint::text as us` // (a Date has no microseconds: two things of one moment would change places)
export const FIELDS = `id, at, ${US('')}, seq::text as seq, low::text as low, snap::text as snap, shape, copied`
export async function marks(c, conn, where = 'true', params = []) { return (await c.query(`select ${FIELDS} from ${quoted(DB.sysOf(conn))}.marks where ${where} order by at`, params)).rows }

// a line of the log (alias l) that came after a mark, or after a set taken while nobody could write (a copy: only its number)
const after = (p) => (p.snap ? `(l.seq > ${Number(p.low)} and (l.seq > ${Number(p.seq)} or not pg_visible_in_snapshot(l.xid, ${literal(p.snap)}::pg_snapshot)))` : `l.seq > ${Number(p.seq)}`)
// a structure change or a copy (its own time and transaction) made after a mark
const later = (a, m) => `((extract(epoch from ${a}.at) * 1000000)::bigint > ${Number(m.us)} or not pg_visible_in_snapshot(${a}.xid, ${literal(m.snap)}::pg_snapshot))`

// changes of structure that leave every value and every name as it was
const PLAIN = new Set(['add_table', 'add_column', 'set_table', 'set_column', 'set_required', 'add_relation', 'add_index'])
const holds = (cols, then, own) => then.every((x) => cols.some((y) => (own ? y.n === x.n && y.name === x.name && y.type === x.type : y.name === x.name && y.type === x.type && (x.system || !y.id || y.id === x.id))))
// → {from: 'now' | 'copy' | 'base', rel, seq…} | {why}. m: the mark; t: the table as the mark has it; base: the kept set, when it was read in (base.js)
export async function way(c, conn, m, t, { now = null, base = null, all = null } = {}) {
  const sys = quoted(DB.sysOf(conn)), list = now || await shapes(c, conn), live = list.find((x) => x.id === t.id)
  // the log has nothing to say of what happened between a mark and what is walked back from
  const gap = async (from, to) => {
    const { rows: [r] } = await c.query(`select exists (select 1 from ${sys}.log l where l.table_id = $1 and l.op = 'T' and ${after(from)}${to ? ` and not ${after(to)}` : ''}) as cut`, [t.id])
    return r.cut
  }
  const seen = all || await marks(c, conn, 'at >= $1::timestamptz', [new Date(Math.min(new Date(m.at), base ? new Date(base.mark.at) : Infinity))])
  // on every day between, the same columns, and the log kept → null, or what was not so
  const moved = (from, to) => { for (const x of seen) if (Number(x.us) > Number(from) && (!to || Number(x.us) < Number(to))) { const y = x.shape.find((z) => z.id === t.id); if (!y || y.oid !== t.oid || !holds(y.columns, t.columns, true)) return 'structure'; if (!y.logged) return 'off' } return null }
  if (!t.logged) return { why: 'off' }
  let why = null
  // the first set taken before a change of structure: until then nothing of the structure moved
  const { rows: changes } = await c.query(`select ${US('s.')}, s.ops from ${sys}.structure s where ${later('s', m)} and (exists (select 1 from jsonb_array_elements(s.before) x where x->>'id' = $1) or exists (select 1 from jsonb_array_elements(s.after) x where x->>'id' = $1)) order by s.at`, [t.id])
  const { rows: [copy] } = await c.query(`select b.copy, b.at, ${US('b.')}, b.log_seq::text as seq, b.structure->'columns' as cols from ${sys}.backups b where b.table_id = $1 and b.kind in ('change', 'restore') and ${later('b', m)} order by b.at limit 1`, [t.id])
  const first = changes.find((x) => !x.ops.every((o) => PLAIN.has(o.op)))
  if (copy && (!first || Number(copy.us) <= Number(first.us))) {
    why = (holds(copy.cols, t.columns, false) ? moved(m.us, copy.us) : 'structure') || (await gap(m, { seq: copy.seq }) ? 'gap' : null)
    if (!why) return { from: 'copy', rel: `${sys}.${quoted(copy.copy)}`, seq: copy.seq, at: copy.at }
  } else if (first) why = 'pruned' // (its copy is past its keeping)
  else if (!live) why = 'structure'
  else if (!live.logged) why = 'off'
  else if (live.oid !== t.oid || !holds(live.columns, t.columns, true)) why = 'structure'
  else if (moved(m.us, null)) why = moved(m.us, null)
  else if (await gap(m, null)) why = 'gap'
  else return { from: 'now', rel: `${quoted(placeOf(conn, live))}.${quoted(live.name)}` }
  // the kept set, from either side of the day
  const b = base?.tables.get(t.id)
  if (b && b.table.oid === t.oid && holds(b.table.columns, t.columns, true)) {
    const back = Number(base.mark.us) >= Number(m.us), [a, z] = back ? [m, base.mark] : [base.mark, m]
    const { rows: [r] } = await c.query(`select exists (select 1 from ${sys}.structure s where ${later('s', a)} and not ${later('s', z)} and not (select bool_and(o->>'op' = any($2)) from jsonb_array_elements(s.ops) o)
      and (exists (select 1 from jsonb_array_elements(s.before) x where x->>'id' = $1) or exists (select 1 from jsonb_array_elements(s.after) x where x->>'id' = $1))) as other`, [t.id, [...PLAIN]])
    if (!r.other && !moved(a.us, z.us) && !(await gap(a, z))) return { from: 'base', rel: b.rel, back, mark: base.mark, at: base.mark.at }
  }
  return { why }
}

// (the same share of the rows on both sides: a big table is looked over a part at a time)
const part = (id, slice) => (slice ? ` and mod(abs(hashtextextended(${id}::text, 0)::numeric), ${Number(slice.of)}) = ${Number(slice.n)}` : '')
export const slicePart = part
// the table of that day as a query: id, created_at, updated_at and the columns it had then. updated_at is not a value of the company and the log does not
// keep it: it is told by the last line there is before that day
export function rowsSql(conn, m, t, w, { slice = null } = {}) {
  const sys = quoted(DB.sysOf(conn)), T = literal(t.id), cols = t.columns.filter((x) => x.name !== 'id').map((x) => x.name), out = (a) => ['id', ...cols].map((n) => `${a}.${quoted(n)}`).join(', '), only = kept(t).where ? ` and ${kept(t).where}` : ''
  if (w.from !== 'base' || w.back) {
    const end = w.from === 'now' ? '' : ` and not ${after(w.from === 'copy' ? { seq: w.seq } : w.mark)}`
    // of every row the lines since: a row whose first line put it in was not there; one that was taken out is made of what that line and the ones before it say
    return `with e as materialized (select l.seq, l.row_id, l.op, l.old from ${sys}.log l where l.table_id = ${T} and l.row_id is not null and ${after(m)}${end}${part('l.row_id', slice)}),
      f as materialized (select row_id, (array_agg(op order by seq))[1] as first, min(seq) filter (where op = 'D') as cut from e group by row_id),
      k as (select distinct on (e.row_id, x.key) e.row_id, x.key, x.value from e join f using (row_id) cross join lateral jsonb_each(e.old) x where f.first <> 'I' and e.op <> 'I' and (f.cut is null or e.seq <= f.cut) order by e.row_id, x.key, e.seq),
      o as materialized (select row_id, jsonb_object_agg(key, value) as j from k group by row_id)
      select ${out('a')} from ${w.rel} a where not exists (select 1 from f where f.row_id = a.id)${only}${part('a.id', slice)}
      union all select ${out('r')} from ${w.rel} a join f on f.row_id = a.id left join o on o.row_id = a.id cross join lateral jsonb_populate_record(a.*, coalesce(o.j, '{}')) r where f.first <> 'I' and f.cut is null
      union all select ${out('r')} from f left join o using (row_id) cross join lateral jsonb_populate_record(null::${w.rel}, coalesce(o.j, '{}') || jsonb_build_object('id', f.row_id)) r where f.first <> 'I' and f.cut is not null`
  }
  // forward from the kept set: the last thing said of every cell since the row was last put in
  return `with e as materialized (select l.seq, l.at, l.made, l.row_id, l.op, l.new from ${sys}.log l where l.table_id = ${T} and l.row_id is not null and ${after(w.mark)} and not ${after(m)}${part('l.row_id', slice)}),
    f as materialized (select row_id, (array_agg(op order by seq desc))[1] as last, max(seq) filter (where op = 'I') as made, max(seq) filter (where op = 'D') as gone, (array_agg(coalesce(made, at) order by seq desc) filter (where op = 'I'))[1] as since, max(at) as at from e group by row_id),
    k as (select distinct on (e.row_id, x.key) e.row_id, x.key, x.value from e join f using (row_id) cross join lateral jsonb_each(e.new) x where f.last <> 'D' and e.op <> 'D' and e.seq >= coalesce(f.made, 0) order by e.row_id, x.key, e.seq desc),
    o as materialized (select row_id, jsonb_object_agg(key, value) as j from k group by row_id)
    select ${out('a')} from ${w.rel} a where not exists (select 1 from f where f.row_id = a.id)${only}${part('a.id', slice)}
    union all select ${out('r')} from ${w.rel} a join f on f.row_id = a.id left join o on o.row_id = a.id cross join lateral jsonb_populate_record(a.*, coalesce(o.j, '{}') || jsonb_build_object('updated_at', f.at)) r where f.last <> 'D' and f.made is null
    union all select ${out('r')} from f left join o using (row_id) cross join lateral jsonb_populate_record(null::${w.rel}, coalesce(o.j, '{}') || jsonb_build_object('id', f.row_id, 'created_at', f.since, 'updated_at', f.at)) r where f.last <> 'D' and f.made is not null`
}
// two tables of the same day, cell by cell → {rows, wrong, detail: {missing, extra, columns: {id: n}}}. updated_at is not compared (above)
const LIKE = ['text', 'numeric', 'boolean', 'date', 'uuid', 'timestamp with time zone', 'jsonb']
export async function compare(c, t, sql, rel, { slice = null } = {}) {
  const cols = t.columns.filter((x) => !['id', 'updated_at'].includes(x.name))
  // (a json null and an empty cell are the same to the log; a kind of its own is compared as it is written)
  const say = (a, x) => (x.type === 'jsonb' ? `nullif(${a}.${quoted(x.name)}, 'null'::jsonb)` : LIKE.includes(x.type) ? `${a}.${quoted(x.name)}` : `${a}.${quoted(x.name)}::text`)
  const { rows: [r] } = await c.query(`select count(b.id)::bigint::text as rows, count(*) filter (where p.id is null)::int as missing, count(*) filter (where b.id is null)::int as extra${cols.map((x, i) => `, count(*) filter (where p.id is not null and b.id is not null and ${say('p', x)} is distinct from ${say('b', x)})::int as c${i}`).join('')},
    count(*) filter (where p.id is null or b.id is null${cols.map((x) => ` or ${say('p', x)} is distinct from ${say('b', x)}`).join('')})::int as wrong
    from (${sql}) p full join (select * from ${rel} s where true${part('s.id', slice)}) b on b.id = p.id`)
  return { rows: Number(r.rows), wrong: r.wrong, detail: r.wrong ? { missing: r.missing, extra: r.extra, columns: Object.fromEntries(cols.map((x, i) => [x.id, r[`c${i}`]]).filter(([, n]) => n)) } : null }
}

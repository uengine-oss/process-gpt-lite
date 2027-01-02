// 회사 자료 — 행: 보기 · 찾아서 고르기 · 더하기 · 고치기 · 끝내기 · 지우기 · 이력 · 값 지우기(data-architecture.md 7절)
import crypto from 'node:crypto'
import { q } from '../supa.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import { read, tableOf, columnOf, own, titleOf, at, show, selectList, cast } from './catalog.js'
import { err, quoted, valueOf, same, UUID, isText } from './types.js'
import { names as namesThen } from './was.js'
import * as BA from './base.js'
import { unread } from './grown.js'

export const PAGE = 50
// a table as one person sees it. Asked by every call: {conn, cat, t, w, may, owns}
export async function open(user, connId, tableId, { w = null, cat = null } = {}) {
  const conn = connId ? await DB.connection(connId) : await DB.home()
  if (!conn) throw AC.denied()
  const me = w || await AC.who(user), model = cat || await read(conn), t = tableOf(model, String(tableId))
  if (!t) throw AC.denied()
  const owns = (await AC.owners(conn)).get(t.id) || null, may = AC.over(me, t, owns)
  if (may.sees === 'none') throw AC.denied()
  return { conn, cat: model, t, w: me, may, owns }
}
export const ended = (t) => own(t).find((c) => c.kind === 'choice' && c.choices?.some((x) => x.ended)) || null
const endedSql = (t, alias) => { const c = ended(t); return c ? { sql: `coalesce(${alias}.${quoted(c.name)}, '') <> all($)`, values: c.choices.filter((x) => x.ended).map((x) => x.value) } : null }
const refsOf = (cat, t) => own(t).filter((c) => c.ref).map((c) => ({ c, to: tableOf(cat, c.ref.table), key: c.ref.on })).filter((r) => r.to && titleOf(r.to))
const like = (s) => `%${String(s).replace(/[\\%_]/g, '\\$&')}%`

// names of the rows a page points to, where this person may see them (else only that there is one)
export async function linked(c, a, rows, t = a.t) {
  const out = {}
  const owns = await AC.owners(a.conn)
  for (const { c: col, to, key } of refsOf(a.cat, t)) {
    const ids = [...new Set(rows.map((r) => r[col.name]).filter(Boolean).map(String))]
    if (!ids.length) continue
    const may = AC.over(a.w, to, owns.get(to.id)), title = titleOf(to), got = {}
    if (may.sees !== 'none') {
      const params = [ids], cond = may.sees === 'case' ? ` and ${AC.mineSql(a.conn, to, a.w, 's', params)}` : ''
      const hide = title.sensitive && !may.open ? a.conn.kind === 'outside' ? 'null::text' : `case when ${AC.mineSql(a.conn, to, a.w, 's', params)} then ${show(title, 's.')}::text end` : `${show(title, 's.')}::text`
      for (const r of (await c.query(`select s.${quoted(key)}::text as id, ${hide} as name from ${at(a.cat, to)} s where s.${quoted(key)}::text = any($1)${cond}`, params)).rows) got[r.id] = r.name ?? L('(가려짐)', '(hidden)')
    }
    out[col.id] = { ...(may.sees !== 'none' ? { table: to.id } : {}), names: got }
  }
  return out
}
// far references: a column that holds the key of a row in another database (outside.js)
const forScreen = (t, at_) => own(t).map((c) => ({ id: c.id, name: c.name, label: c.label, kind: c.kind, desc: c.desc, required: c.required, sensitive: c.sensitive, ...(c.choices ? { choices: c.choices } : {}), ...(c.unit ? { unit: c.unit } : {}), ...(c.currency_by ? { currency_by: c.currency_by } : {}), ...(({ ref, ...x }) => ({ ...x, ...(ref ? { ref: ref.table } : {}) }))(at_(c)) }))

export async function list(user, connId, tableId, { search = '', page = 0, sort = null, dir = 'desc', by = null, row = null, open: onlyOpen = false } = {}, given = {}) {
  const a = await open(user, connId, tableId, given), { conn, cat, t, w, may } = a
  const params = [], where = []
  if (may.sees === 'case') where.push(AC.mineSql(conn, t, w, 's', params))
  const cols = own(t).filter((c) => c.kind !== 'other' || conn.kind === 'outside')
  const secret = cols.filter((c) => c.sensitive)
  let mine = 'true'
  if (!may.open && secret.length && conn.kind !== 'outside') mine = AC.mineSql(conn, t, w, 's', params)
  if (search) { // (a sensitive column is not looked through: what matches would say what it holds)
    const texts = cols.filter((c) => isText(c.kind) && (!c.sensitive || may.open)); params.push(like(search)); const n = params.length
    const via = refsOf(cat, t).filter((r) => (!r.c.sensitive || may.open) && !titleOf(r.to).sensitive && r.to.see === 'team').map((r) => `exists (select 1 from ${at(cat, r.to)} r where r.${quoted(r.key)} = s.${quoted(r.c.name)} and r.${quoted(titleOf(r.to).name)}::text ilike $${n})`)
    where.push(`(${[...texts.map((c) => `s.${quoted(c.name)} ilike $${n}`), ...via].join(' or ') || 'false'})`)
  }
  if (by && row) { const c = columnOf(t, by); if (!c || (c.sensitive && !may.open)) throw AC.denied(); params.push(String(row)); where.push(`s.${quoted(c.name)}::text = $${params.length}`) }
  if (onlyOpen) { const e = endedSql(t, 's'); if (e) { params.push(e.values); where.push(e.sql.replace('$', `$${params.length}`)) } }
  const s = columnOf(t, sort) && (!columnOf(t, sort).sensitive || may.open) ? columnOf(t, sort) : null
  const key = conn.kind === 'outside' ? t.key : 'id'
  const order = s ? `s.${quoted(s.name)} ${dir === 'asc' ? 'asc' : 'desc'} nulls last${key ? `, s.${quoted(key)}` : ''}` : conn.kind === 'outside' ? (key ? `s.${quoted(key)}` : '1') : 's.created_at desc, s.id'
  const cond = where.length ? `where ${where.join(' and ')}` : ''
  params.push(PAGE, Math.max(0, Math.floor(Number(page) || 0)) * PAGE)
  return DB.tx(conn, { readOnly: true }, async (c) => {
    const list_ = cols.map((x) => (x.sensitive && !may.open ? `${conn.kind === 'outside' ? 'null' : `case when ${mine} then ${show(x, 's.')} end`} as ${quoted(x.name)}` : `${show(x, 's.')} as ${quoted(x.name)}`)).join(', ')
    const { rows } = await c.query(`select ${key ? `s.${quoted(key)}::text` : 'null'} as "id", ${mine} as "_mine", count(*) over ()::int as "_n", ${list_ || 'null as "_none"'} from ${at(cat, t)} s ${cond} order by ${order} limit $${params.length - 1} offset $${params.length}`, params)
    const refs = await linked(c, a, rows)
    return { table: brief(a), columns: forScreen(t, await AC.pointers(w, cat, await AC.owners(conn))), rows: rows.map((r) => pack(t, r, may)), refs, total: rows[0]?._n || 0, page: Number(page) || 0, size: PAGE }
  })
}
export const brief = (a) => ({ id: a.t.id, name: a.t.name, label: a.t.label, desc: a.t.desc, title: a.t.title, see: a.t.see, connection: a.conn.id, outside: a.conn.kind === 'outside', manage: a.may.manage && a.conn.kind !== 'outside', add: a.conn.kind !== 'outside' && a.may.manage, logged: a.t.logged })
// by the columns' ids: the names in the database may change while a screen is open
const pack = (t, r, may) => ({ id: r.id, mine: !!r._mine, vals: Object.fromEntries(own(t).filter((c) => c.name in r).map((c) => [c.id, r[c.name]])), hidden: may.open || r._mine ? [] : own(t).filter((c) => c.sensitive).map((c) => c.id) })

export async function get(user, connId, tableId, id) {
  const a = await open(user, connId, tableId), { conn, cat, t, w, may } = a
  const key = conn.kind === 'outside' ? t.key : 'id'
  if (!key || (key === 'id' && conn.kind !== 'outside' && !UUID.test(String(id)))) throw AC.denied()
  const params = [String(id)], cond = may.sees === 'case' ? ` and ${AC.mineSql(conn, t, w, 's', params)}` : ''
  const mine = may.open || conn.kind === 'outside' ? 'true' : AC.mineSql(conn, t, w, 's', params)
  return DB.tx(conn, { readOnly: true }, async (c) => {
    const { rows: [r] } = await c.query(`select s.${quoted(key)}::text as "id", ${mine} as "_mine", ${selectList(own(t), 's.')} from ${at(cat, t)} s where s.${quoted(key)}::text = $1${cond}`, params)
    if (!r) throw AC.denied()
    if ((!r._mine && !may.open) || (conn.kind === 'outside' && !may.open)) for (const x of own(t).filter((y) => y.sensitive)) r[x.name] = null
    const refs = await linked(c, a, [r])
    // what points here, table by table: how many this person may see
    const owns = await AC.owners(conn), children = []
    for (const x of cat.tables) for (const col of own(x).filter((y) => y.ref?.table === t.id)) {
      const m = AC.over(w, x, owns.get(x.id))
      if (m.sees === 'none' || (col.sensitive && !m.open)) continue
      const p = [String(r.id)], cd = m.sees === 'case' ? ` and ${AC.mineSql(conn, x, w, 's', p)}` : ''
      children.push({ table: x.id, label: x.label, column: col.id, by: col.label, n: (await c.query(`select count(*)::int as n from ${at(cat, x)} s where s.${quoted(col.name)}::text = $1${cd}`, p)).rows[0].n })
    }
    return { table: brief(a), columns: forScreen(t, await AC.pointers(w, cat, await AC.owners(conn))), row: pack(t, r, may), refs, children, edit: conn.kind !== 'outside' && (may.manage || r._mine) }
  })
}

// ---------- 찾아서 고르기: what a reference field offers ----------
export async function pick(user, connId, tableId, { search = '', ids = null, limit = 20 } = {}, given = {}) {
  const a = await open(user, connId, tableId, given), { conn, cat, t, w, may } = a
  const title = titleOf(t), key = conn.kind === 'outside' ? t.key : 'id'
  if (!title || !key || (title.sensitive && !may.open && may.sees !== 'case')) throw AC.denied()
  const params = [], where = []
  let near = ''
  if (may.sees === 'case') where.push(AC.mineSql(conn, t, w, 's', params))
  if (title.sensitive && !may.open && may.sees !== 'case') where.push('false')
  if (ids) { params.push(ids.slice(0, 200).map(String)); where.push(`s.${quoted(key)}::text = any($${params.length})`) } else {
    const e = endedSql(t, 's'); if (e) { params.push(e.values); where.push(e.sql.replace('$', `$${params.length}`)) }
    if (search) { params.push(like(search)); where.push(`s.${quoted(title.name)}::text ilike $${params.length}`); params.push(String(search).toLowerCase()); near = `position($${params.length}::text in lower(s.${quoted(title.name)}::text)), ` }
  }
  // a second line that tells two of the same name apart: the next plain columns, none that is sensitive
  const more = own(t).filter((c) => c !== title && !c.sensitive && ['text', 'choice', 'email', 'phone'].includes(c.kind)).slice(0, 2)
  params.push(Math.min(50, limit) + 1)
  return DB.tx(conn, { readOnly: true }, async (c) => {
    const { rows } = await c.query(`select s.${quoted(key)}::text as id, ${show(title, 's.')}::text as name${more.map((x, i) => `, ${show(x, 's.')}::text as m${i}`).join('')} from ${at(cat, t)} s ${where.length ? `where ${where.join(' and ')}` : ''} order by ${near}s.${quoted(title.name)} limit $${params.length}`, params)
    const label = (x, v) => (x.kind === 'choice' ? x.choices?.find((y) => y.value === v)?.label || v : v)
    return { table: { id: t.id, label: t.label, title: title.label, connection: conn.id, outside: conn.kind === 'outside' }, rows: rows.slice(0, limit).map((r) => ({ id: r.id, name: r.name || L('(이름 없음)', '(no name)'), more: more.map((x, i) => label(x, r[`m${i}`])).filter(Boolean).join(' · ') })), more: rows.length > limit }
  })
}

// ---------- by hand ----------
const act = (user, more = {}) => ({ via: 'hand', actor: user.id, name: user.name, ...more })
export function valuesFrom(t, vals, { all = false } = {}) {
  const out = new Map()
  for (const [k, v] of Object.entries(vals || {})) {
    const c = columnOf(t, k)
    if (!c || c.system || c.kind === 'other') throw err(422, L(`「${t.label}」에 없는 열이에요.`, `"${t.label}" has no such column.`), 'column')
    const got = valueOf(c, v)
    if (!got.ok) throw err(422, L(`「${c.label}」에 넣을 수 없는 값이에요.`, `This can't be put in "${c.label}".`), 'value')
    if (got.value === null && c.required) throw err(422, L(`「${c.label}」은(는) 꼭 채워야 해요.`, `"${c.label}" is required.`), 'required')
    out.set(c, got.value)
  }
  if (all) for (const c of own(t)) if (c.required && !(out.get(c) ?? null)) { if (out.get(c) !== false && out.get(c) !== 0) throw err(422, L(`「${c.label}」은(는) 꼭 채워야 해요.`, `"${c.label}" is required.`), 'required') }
  return out
}
const param = (c, v) => (c.kind === 'file' && v ? JSON.stringify(v) : v)
export async function insertRow(c, cat, t, vals, id = crypto.randomUUID()) {
  const cols = [...vals.keys()]
  await c.query(`insert into ${at(cat, t)} (id${cols.map((x) => `, ${quoted(x.name)}`).join('')}) values ($1::uuid${cols.map((x, i) => `, ${cast(x, i + 2)}`).join('')})`, [id, ...cols.map((x) => param(x, vals.get(x)))])
  return id
}
export async function updateRow(c, cat, t, id, vals) {
  const cols = [...vals.keys()]
  if (!cols.length) return 0
  return (await c.query(`update ${at(cat, t)} set ${cols.map((x, i) => `${quoted(x.name)} = ${cast(x, i + 2)}`).join(', ')} where id = $1::uuid and (${cols.map((x, i) => `${quoted(x.name)} is distinct from ${cast(x, i + 2)}`).join(' or ')})`, [id, ...cols.map((x) => param(x, vals.get(x)))])).rowCount
}
// the database's own refusals, in words
export function explain(e, t, { deleting = false } = {}) {
  if (e.status) return e
  if (e.code === '23503') return err(422, deleting ? L('이어진 자료가 있어서 지울 수 없어요. 끝난 것으로 바꾸어 주세요.', "Other data is linked to it, so it can't be deleted. Mark it as ended instead.") : L('고른 자료가 지금은 없어요. 다시 골라 주세요.', 'What was picked is no longer there. Pick again.'), 'reference')
  if (e.code === '23502') { const c = columnOf(t, e.column); return err(422, L(`「${c?.label || e.column}」은(는) 꼭 채워야 해요.`, `"${c?.label || e.column}" is required.`), 'required') }
  if (['23514', '22P02', '22003', '22007', '22008', '23505'].includes(e.code)) return err(422, L(`「${t.label}」에 넣을 수 없는 값이에요.`, `This can't be put in "${t.label}".`), 'value')
  return e
}
// a reference is to a row this person may see: the key of one they can't is not taken
export async function assertRefs(user, a, vals) {
  for (const [c, v] of vals) if (c.ref && v) { const r = await pick(user, a.conn.id, c.ref.table, { ids: [v] }, { w: a.w, cat: a.cat }).catch((e) => { if (e.status === 404) return { rows: [] }; throw e }); if (!r.rows.length) throw err(422, L(`「${c.label}」에서 고른 것을 찾지 못했어요. 다시 골라 주세요.`, `What was picked in "${c.label}" wasn't found. Pick again.`), 'reference') }
}
export async function add(user, connId, tableId, { vals }) {
  const a = await open(user, connId, tableId)
  if (a.conn.kind === 'outside' || !a.may.manage) throw err(403, L(`「${a.t.label}」에 바로 더하는 것은 관리하는 사람만 할 수 있어요. 주 프로세스를 시작해 주세요.`, `Only its managers can add to "${a.t.label}" directly. Start its main process instead.`), 'forbidden')
  const m = valuesFrom(a.t, vals, { all: true })
  await assertRefs(user, a, m)
  const id = await DB.tx(a.conn, { act: act(user) }, async (c) => { const x = await insertRow(c, a.cat, a.t, m); await c.query(`select ${quoted(DB.sysOf(a.conn))}.hold_case($1, $2, $3, $4)`, [`hand:${user.id}`, a.t.id, x, x]); return x }).catch((e) => { throw explain(e, a.t) })
  return { id }
}
const mayEdit = async (c, a, id) => {
  const p = [id]
  const { rows: [r] } = await c.query(`select ${a.may.manage ? 'true' : AC.mineSql(a.conn, a.t, a.w, 's', p)} as ok, ${selectList(own(a.t), 's.')} from ${at(a.cat, a.t)} s where s.id = $1::uuid for update of s`, p)
  if (!r) throw AC.denied()
  if (!r.ok) throw err(403, L('그 건에 함께한 사람과 관리하는 사람만 고칠 수 있어요.', 'Only people on that case and the managers can change this.'), 'forbidden')
  return r
}
// was: what the person was looking at — a cell somebody changed meanwhile is not written over
export async function edit(user, connId, tableId, id, { vals, was = {} }) {
  const a = await open(user, connId, tableId)
  if (a.conn.kind === 'outside') throw err(403, L('이 자료는 읽기만 할 수 있어요.', 'This data can only be read.'), 'read_only')
  if (!UUID.test(String(id))) throw AC.denied()
  const m = valuesFrom(a.t, vals)
  await assertRefs(user, a, m)
  return DB.tx(a.conn, { act: act(user) }, async (c) => {
    const now = await mayEdit(c, a, id)
    const clash = [...m].filter(([col, v]) => col.id in was && !same(now[col.name], was[col.id]) && !same(now[col.name], v)).map(([col]) => ({ column: col.id, label: col.label, now: now[col.name] }))
    if (clash.length) throw err(409, L(`보는 동안 「${clash.map((x) => x.label).join(' · ')}」이(가) 바뀌었어요. 지금 값을 보고 다시 정해 주세요.`, `"${clash.map((x) => x.label).join(' · ')}" changed while you were looking. See what it is now and decide again.`), 'changed', { clash })
    return { changed: await updateRow(c, a.cat, a.t, id, m) }
  }).catch((e) => { throw explain(e, a.t) })
}
export async function remove(user, connId, tableId, id) {
  const a = await open(user, connId, tableId)
  if (a.conn.kind === 'outside' || !a.may.manage) throw err(403, L('지우는 것은 관리하는 사람만 할 수 있어요.', 'Only the managers can delete.'), 'forbidden')
  if (!UUID.test(String(id))) throw AC.denied()
  await DB.tx(a.conn, { act: act(user) }, async (c) => { await mayEdit(c, a, id); await c.query(`delete from ${at(a.cat, a.t)} where id = $1::uuid`, [id]) }).catch((e) => { throw explain(e, a.t, { deleting: true }) })
  return { ok: true }
}
// ---------- what happened to a row ----------
export async function history(user, connId, tableId, id) {
  const one = await get(user, connId, tableId, id), a = await open(user, connId, tableId)
  if (a.conn.kind === 'outside') return { list: [] }
  // (asked of the person, not of the columns there are now: a sensitive column may be gone and its values still be told here)
  const open_ = a.may.open || one.row.mine
  let then
  const rows = await DB.tx(a.conn, { role: 'own', readOnly: true }, async (c) => { then = await namesThen(c, a.conn, a.t); return (await c.query(`select l.seq::text as seq, l.at, l.op, l.old, l.new, l.login, a.via, a.actor, a.actor_name, a.case_id, a.step_name, a.happened_at, a.change_id from ${quoted(DB.sysOf(a.conn))}.log l left join ${quoted(DB.sysOf(a.conn))}.acts a on a.id = l.act where l.table_id = $1 and l.row_id = $2::uuid order by l.seq desc limit 200`, [a.t.id, id])).rows })
  const names = await namesOf([...new Set(rows.map((r) => r.actor).filter(Boolean))])
  const seen = new Set(a.w.cases)
  return { list: rows.map((r) => ({ seq: r.seq, at: r.happened_at && r.via === 'step' ? r.happened_at : r.at, op: r.op.trim(), via: r.via || 'direct', who: r.via ? names[r.actor] || r.actor_name || null : null, login: r.via ? null : r.login, step: r.step_name || null, case: r.case_id && (a.may.manage || seen.has(r.case_id)) ? r.case_id : null,
    erased: r.op.trim() !== 'T' && !r.old && !r.new,
    cells: [...new Set([...Object.keys(r.old || {}), ...Object.keys(r.new || {})])].map((k) => { const old = then.column(k, r.seq), c = old && (then.here(old.id) || old); return !open_ && (!c || c.sensitive) ? { label: c?.label || L('지금은 없는 열', 'A column that is gone'), hidden: true } : { column: c?.id || null, label: c?.label || k, kind: c?.kind || 'text', from: r.old?.[k] ?? null, to: r.new?.[k] ?? null } }) })) }
}
// a person asks for their data to be erased: the row's cells, and those cells in the log and in every kept copy. That it happened stays.
export async function erase(user, connId, tableId, id, { columns = null } = {}) {
  const a = await open(user, connId, tableId)
  if (a.conn.kind === 'outside' || !a.may.manage) throw err(403, L('값을 지우는 것은 관리하는 사람만 할 수 있어요.', 'Only the managers can erase values.'), 'forbidden')
  if (!UUID.test(String(id))) throw AC.denied()
  const cols = (columns || own(a.t).filter((c) => c.sensitive).map((c) => c.id)).map((k) => columnOf(a.t, k)).filter((c) => c && !c.system)
  if (!cols.length) throw err(422, L('값을 지울 열을 골라 주세요.', 'Choose what to erase.'), 'column')
  if (cols.some((c) => c.required)) throw err(422, L(`꼭 채워야 하는 열은 비울 수 없어요: ${cols.filter((c) => c.required).map((c) => c.label).join(', ')}. 행을 지우거나 다른 값으로 고쳐 주세요.`, `Required columns can't be emptied: ${cols.filter((c) => c.required).map((c) => c.label).join(', ')}. Delete the row or write something else.`), 'required')
  const sys = quoted(DB.sysOf(a.conn)), chosen = new Set(cols.map((c) => c.id))
  let gone = [id], base = []
  const copies = await DB.patient(() => DB.tx(a.conn, { role: 'own', act: act(user, { via: 'erase' }), statementMs: 60_000, lockMs: 5000 }, async (c) => {
    // (not while a set of the tables is being taken: it would hold what is erased here and nobody would know — change.js apart)
    await c.query(`lock table ${sys}.erased in row exclusive mode`)
    await mayEdit(c, a, id)
    await c.query(`update ${at(a.cat, a.t)} set ${cols.map((x) => `${quoted(x.name)} = null`).join(', ')} where id = $1::uuid`, [id])
    // the same columns under the names they had before, sensitive columns that are gone, and names no record explains. Rows a person said were
    // this one and joined to it (issues.js mergeRows) are the same person
    const then = await namesThen(c, a.conn, a.t), all = new Set(chosen), goes = (x) => { const yes = !x || chosen.has(x.id) || (x.sensitive && !then.here(x.id)); if (yes && x) all.add(x.id); return yes }
    const { rows: joined } = await c.query(`with recursive same(id) as (select $2::uuid union select split_part(a.key, ':', 2)::uuid from same s join ${sys}.acts a on a.via = 'merge' and a.step_id = $1 and split_part(a.key, ':', 3) = s.id::text) select id::text as id from same`, [a.t.id, id])
    const ids = joined.map((x) => x.id)
    for (const r of (await c.query(`select seq::text as seq, array(select jsonb_object_keys(coalesce(old, '{}') || coalesce(new, '{}'))) as keys from ${sys}.log where table_id = $1 and row_id = any($2::uuid[]) and (old is not null or new is not null)`, [a.t.id, ids])).rows) {
      const keys = r.keys.filter((k) => k !== 'created_at' && goes(then.column(k, r.seq))) // (when the row was made is nobody's value: a table of that day needs it)
      if (keys.length) await c.query(`update ${sys}.log set old = nullif(old - $2::text[], '{}'), new = nullif(new - $2::text[], '{}') where seq = $1`, [r.seq, keys])
    }
    const { rows } = await c.query(`select copy, structure->'columns' as cols, log_seq::text as seq from ${sys}.backups where table_id = $1`, [a.t.id])
    for (const r of rows) { const has = r.cols.filter((x) => !x.system && goes(then.known(x, r.seq))); if (has.length) await c.query(`update ${sys}.${quoted(r.copy)} set ${has.map((x) => `${quoted(x.name)} = null`).join(', ')} where id = any($1::uuid[])`, [ids]) }
    // (a step sent once more after a restore still has them: outbox.js leaves these cells empty for what ended before)
    await c.query(`insert into ${sys}.erased (table_id, row_id, col) select $1, r, k from unnest($2::uuid[]) r, unnest($3::text[]) k on conflict (table_id, row_id, col) do update set at = clock_timestamp()`, [a.t.id, ids, [...all]])
    base = await BA.forget(c, a.conn)
    gone = ids
    return rows.length
  }))
  await BA.discard(base).catch((e) => console.warn('[company data] erased kept set', e.message))
  await q(`update pro_sor_issues set detail = detail - 'sent' - 'now' - 'was', state='done' where table_id=$1 and row_id = any($2::uuid[])`, [a.t.id, gone])
  // (what was read of these cases for a question is let go of)
  await unread(await DB.tx(a.conn, { role: 'own', readOnly: true }, async (c) => (await c.query(`select distinct case_id from ${sys}.cases where table_id = $1 and row_id = any($2::uuid[])`, [a.t.id, gone])).rows.map((r) => r.case_id)))
  return { erased: cols.map((c) => c.label), copies, left: [L('단계에서 만든 자료와 그 건의 대화', "The step's own output and that case's chat"), L('내려받거나 연 엑셀 파일', 'Excel files already downloaded or opened')] }
}

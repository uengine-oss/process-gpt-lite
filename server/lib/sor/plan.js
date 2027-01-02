// 회사 자료 — 변경 계획(data-architecture.md 6절). 사람의 손이든 모델이든 정해진 꼴의 계획만 내고, SQL 은 여기서만 만든다.
//   check(cat, ops)      모르는 op · 모르는 key · 없는 테이블 · 정해지지 않은 바꿈 · 이름으로 쓸 수 없는 글자를 거절
//   compile(cat, ops)    → {after, sql: [문장], losses: [잃을 것을 세는 문장], kept: [대조할 테이블], blocks: [까닭]}
// DB 를 모르는 순수 함수다. 이름은 quoted(), 값은 literal() 로만 SQL 에 들어간다.
import crypto from 'node:crypto'
import { L } from './say.js'
import { KINDS, err, ident, quoted, literal, isNumeric, isText, kindName, UUID } from './types.js'
import { tableOf, columnOf, own, tableComment, columnComment, at } from './catalog.js'
import { trackSql } from './provision.js'

export const LIMITS = { ops: 40, columns: 80, tables: 200, choices: 60 }
const COL = ['name', 'label', 'kind', 'desc', 'unit', 'currency_by', 'choices', 'required', 'sensitive', 'ref', 'ref_label', 'far', 'id']
const KEYS = {
  add_table: ['name', 'label', 'desc', 'see', 'roles', 'title', 'columns', 'id'], add_column: ['table', 'column'], set_table: ['table', 'label', 'desc', 'see', 'roles', 'title'],
  set_column: ['table', 'column', 'label', 'desc', 'unit', 'currency_by', 'sensitive', 'choices', 'ref_label'], rename_column: ['table', 'column', 'name'], rename_table: ['table', 'name'], change_type: ['table', 'column', 'kind', 'choices', 'unit'],
  set_required: ['table', 'column', 'required'], add_relation: ['table', 'to', 'label', 'name', 'required', 'sensitive'], add_index: ['table', 'columns'], drop_column: ['table', 'column'], drop_table: ['table'],
  merge_text: ['table', 'column', 'into', 'matches', 'label', 'name'],
}
export const OPS = Object.keys(KEYS)
const RESERVED = new Set(['id', 'created_at', 'updated_at', 'tableoid', 'ctid', 'xmin', 'xmax', 'cmin', 'cmax'])
const line = (v, n) => String(v ?? '').replace(/[\s\0]+/g, ' ').trim().slice(0, n)
const bad = (ko, en) => err(422, L(ko, en), 'plan')
const hash8 = () => crypto.randomBytes(4).toString('hex')
const isId = (v) => /^[A-Za-z0-9_:-]{1,64}$/.test(String(v))
const cloneCat = (cat) => ({ ...cat, tables: cat.tables.map((t) => ({ ...t, columns: t.columns.map((c) => ({ ...c, ...(c.ref ? { ref: { ...c.ref } } : {}) })), indexes: [...t.indexes], checks: [...t.checks] })) })

const strict = (o, keys, where) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw bad('변경 계획의 꼴이 올바르지 않아요.', 'The change plan is not in a valid form.')
  for (const k of Object.keys(o)) if (!keys.includes(k)) throw bad(`변경 계획에 모르는 말이 있어요: ${where}.${String(k).slice(0, 40)}`, `The change plan has something unknown: ${where}.${String(k).slice(0, 40)}`)
}
const newName = (want, taken, prefix) => {
  const w = want === undefined || want === null || want === '' ? null : String(want)
  if (w !== null && !/^[a-z][a-z0-9_]{0,40}$/.test(w)) throw bad(`DB 이름으로 쓸 수 없는 글자예요: ${w.slice(0, 40)}`, `This can't be used as a database name: ${w.slice(0, 40)}`)
  let n = w && !RESERVED.has(w) ? w : w ? `${w}_1` : `${prefix}_${hash8()}`
  if (taken.has(n)) { if (w) throw bad(`같은 이름이 이미 있어요: ${n}`, `This name is already used: ${n}`); n = `${prefix}_${hash8()}` }
  return n
}
const choicesOf = (list) => {
  const out = [], seen = new Set()
  for (const x of Array.isArray(list) ? list : []) {
    const o = x && typeof x === 'object' ? x : { value: x }
    if (x && typeof x === 'object') strict(x, ['value', 'label', 'ended'], 'choices')
    const value = line(o.value ?? o.label, 80)
    if (!value || seen.has(value)) continue
    seen.add(value); out.push({ value, label: line(o.label ?? value, 80) || value, ...(o.ended ? { ended: true } : {}) })
  }
  if (out.length > LIMITS.choices) throw bad(`고를 것은 ${LIMITS.choices}개까지예요.`, `Up to ${LIMITS.choices} choices.`)
  return out
}

export function compile(cat0, ops, { newId = () => crypto.randomUUID(), now = 0 } = {}) {
  if (!Array.isArray(ops) || !ops.length) throw bad('바꿀 것이 없어요.', 'There is nothing to change.')
  if (ops.length > LIMITS.ops) throw bad(`한 번에 ${LIMITS.ops}가지까지 바꿀 수 있어요.`, `Up to ${LIMITS.ops} changes at a time.`)
  if (cat0.kind === 'outside') throw err(403, L('바깥 자료의 구조는 여기서 바꾸지 않아요.', "The structure of outside data isn't changed here."), 'read_only')
  const cat = cloneCat(cat0), sql = [], losses = [], blocks = [], done = [], made = new Set(), dropped = new Set()
  const sys = quoted(`${cat.schema}_sys`), T = (t) => at(cat, t)
  const table = (k) => { const t = tableOf(cat, String(k ?? '')); if (!t) throw bad(`그런 테이블이 없어요: ${line(k, 40)}`, `There is no such table: ${line(k, 40)}`); return t }
  const column = (t, k) => { const c = columnOf(t, String(k ?? '')); if (!c) throw bad(`「${t.label}」에 그런 열이 없어요: ${line(k, 40)}`, `"${t.label}" has no such column: ${line(k, 40)}`); if (c.system) throw bad(`「${c.name}」은(는) 바꿀 수 없는 열이에요.`, `"${c.name}" can't be changed.`); return c }
  // what a new column points to besides its own table: told of, and settled, only by the ones who may see that one (index.js changes)
  const points = (cols) => { const to = cols.flatMap((c) => (c.ref ? [c.ref.table] : c.far ? [{ far: c.far }] : [])).filter((x) => x.far || !made.has(x)); return to.length ? { about: to } : {} }
  const comment = (t, c = null) => sql.push(c ? `comment on column ${T(t)}.${quoted(c.name)} is ${literal(columnComment(c))}` : `comment on table ${T(t)} is ${literal(tableComment(t))}`)
  const checkSql = (t, c) => { const n = `${t.name.slice(0, 24)}_${c.name.slice(0, 24)}_choice`; t.checks = [...new Set([...t.checks, n])]; return `constraint ${quoted(n)} check (${quoted(c.name)} in (${c.choices.map((x) => literal(x.value)).join(', ')}))` }
  const dropCheck = (t, c) => { const n = `${t.name.slice(0, 24)}_${c.name.slice(0, 24)}_choice`; sql.push(`alter table ${T(t)} drop constraint if exists ${quoted(n)}`); t.checks = t.checks.filter((x) => x !== n) }

  // a column as a plan writes it → as the database will have it
  const newColumn = (t, raw) => {
    strict(raw, COL, 'column')
    const refd = raw.ref ? table(raw.ref) : null
    const kind = refd ? 'ref' : String(raw.kind || 'text')
    if (!KINDS[kind] || (kind === 'ref' && !refd)) throw bad(`모르는 종류예요: ${line(kind, 30)}`, `Unknown kind: ${line(kind, 30)}`)
    const label = line(raw.label, 60)
    if (!label) throw bad('열의 이름을 적어 주세요.', 'Give the column a name.')
    if (own(t).some((x) => x.label === label)) throw bad(`「${t.label}」에 「${label}」이(가) 이미 있어요.`, `"${t.label}" already has "${label}".`)
    if (raw.id !== undefined && !isId(raw.id)) throw bad('열의 식별자가 올바르지 않아요.', "The column's id is not valid.")
    const c = { id: raw.id && !t.columns.some((x) => x.id === raw.id) ? String(raw.id) : newId(), name: newName(raw.name, new Set(t.columns.map((x) => x.name)), 'c'), label, desc: line(raw.desc, 300), kind, type: KINDS[kind].sql, required: !!raw.required, def: null, sensitive: raw.sensitive !== undefined ? !!raw.sensitive : false }
    if (raw.unit) c.unit = line(raw.unit, 20)
    if (raw.currency_by) c.currency_by = String(raw.currency_by)
    if (kind === 'choice') { c.choices = choicesOf(raw.choices); if (!c.choices.length) throw bad(`「${label}」에서 고를 것을 적어 주세요.`, `List the choices of "${label}".`) }
    if (raw.far) { // the key of a row in another database: no foreign key can hold it, so it is looked up each time (outside.js)
      strict(raw.far, ['connection', 'table'], 'far')
      if (kind !== 'text' || !UUID.test(String(raw.far.connection)) || !raw.far.table) throw bad('바깥 자료의 항목을 고르는 열이 올바르지 않아요.', 'The link to outside data is not valid.')
      c.far = { connection: String(raw.far.connection), table: line(raw.far.table, 63) }
    }
    if (refd) c.ref = { table: refd.id, name: refd.name, on: 'id', constraint: `${t.name.slice(0, 20)}_${c.name.slice(0, 30)}_ref`, label: line(raw.ref_label, 60) || L(`${t.label}의 ${label}`, `${label} of ${t.label}`), valid: true }
    return c
  }
  const settle = (t) => { // (a currency column named by the plan is held by its id)
    for (const c of t.columns) if (c.currency_by) { const by = columnOf(t, c.currency_by); if (!by || by === c || !isText(by.kind)) throw bad(`「${c.label}」의 통화를 적는 열이 없어요.`, `There is no column for the currency of "${c.label}".`); c.currency_by = by.id }
  }
  const colSql = (t, c) => `${quoted(c.name)} ${c.type}${c.required ? ' not null' : ''}`
  const relate = (t, c) => {
    const to = table(c.ref.table)
    // (put on first, looked over after: writers wait a moment, not the whole look)
    sql.push(`alter table ${T(t)} add constraint ${quoted(c.ref.constraint)} foreign key (${quoted(c.name)}) references ${T(to)} (id) on delete restrict not valid`, `alter table ${T(t)} validate constraint ${quoted(c.ref.constraint)}`)
    sql.push(`comment on constraint ${quoted(c.ref.constraint)} on ${T(t)} is ${literal(JSON.stringify({ label: c.ref.label }))}`)
    addIndex(t, [c.name])
  }
  const addIndex = (t, names) => {
    if (t.indexes.some((i) => i.columns.join() === names.join())) return
    const n = `${t.name.slice(0, 24)}_${names.join('_').slice(0, 28)}_i`
    const free = t.indexes.some((i) => i.name === n) ? `${n.slice(0, 50)}_${hash8()}` : n
    t.indexes.push({ name: free, columns: names }); sql.push(`create index ${quoted(free)} on ${T(t)} (${names.map(quoted).join(', ')})`)
  }
  // (counted at its own place among the statements: a name may have changed on the way)
  const loss = (x) => losses.push({ ...x, at: sql.length })
  const asKind = (c, to) => { // → {using, lost: which rows cannot be read as the new kind} | null when there is no such change
    const x = quoted(c.name), from = c.kind
    if (KINDS[to]?.sql === c.type && to !== 'choice') return { using: null }
    if (isText(to) && isText(from)) return { using: null }
    if (isText(to)) return from === 'checkbox' ? { using: `case ${x} when true then ${literal(L('예', 'Yes'))} when false then ${literal(L('아니오', 'No'))} end` } : from === 'datetime' ? { using: `to_char(${x} at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI')` } : from === 'file' ? { using: `${x} ->> 'name'` } : ['number', 'money', 'date'].includes(from) ? { using: `${x}::text` } : null
    if (isText(from)) {
      const f = isNumeric(to) ? 'as_number' : { date: 'as_date', datetime: 'as_time', checkbox: 'as_bool' }[to]
      return f ? { using: `${sys}.${f}(${x})`, lost: `nullif(btrim(${x}), '') is not null and ${sys}.${f}(${x}) is null` } : null
    }
    if (isNumeric(from) && isNumeric(to)) return { using: null }
    if (from === 'date' && to === 'datetime') return { using: `${x}::timestamp at time zone 'Asia/Seoul'` }
    if (from === 'datetime' && to === 'date') return { using: `(${x} at time zone 'Asia/Seoul')::date`, lost: `(${x} at time zone 'Asia/Seoul')::time <> '00:00'`, part: true }
    return null
  }

  for (const raw of ops) {
    const op = raw?.op
    if (!KEYS[op]) throw bad(`모르는 변경이에요: ${line(op, 40)}`, `Unknown change: ${line(op, 40)}`)
    strict(raw, ['op', ...KEYS[op]], op)
    if (op === 'add_table') {
      if (cat.tables.length >= LIMITS.tables) throw bad(`테이블은 ${LIMITS.tables}개까지예요.`, `Up to ${LIMITS.tables} tables.`)
      const label = line(raw.label, 60)
      if (!label) throw bad('테이블의 이름을 적어 주세요.', 'Give the table a name.')
      if (cat.tables.some((t) => t.label === label)) throw bad(`「${label}」 테이블이 이미 있어요.`, `There already is a table "${label}".`)
      if (raw.id !== undefined && (!isId(raw.id) || cat.tables.some((t) => t.id === raw.id))) throw bad('테이블의 식별자가 올바르지 않아요.', "The table's id is not valid.")
      const t = { id: raw.id ? String(raw.id) : newId(), name: newName(raw.name, new Set(cat.tables.map((x) => x.name)), 't'), label, desc: line(raw.desc, 300), see: ['team', 'case', 'roles', 'managers'].includes(raw.see) ? raw.see : 'team', roles: rolesOf(raw.roles), title: null, rows: 0, key: 'id', columns: [
        { id: 'name:id', name: 'id', label: 'id', kind: 'other', type: 'uuid', required: true, system: true, sensitive: false }, { id: 'name:created_at', name: 'created_at', label: 'created_at', kind: 'datetime', type: 'timestamp with time zone', required: true, system: true, sensitive: false }, { id: 'name:updated_at', name: 'updated_at', label: 'updated_at', kind: 'datetime', type: 'timestamp with time zone', required: true, system: true, sensitive: false }], indexes: [], checks: [], logged: true }
      cat.tables.push(t); made.add(t.id)
      const cols = Array.isArray(raw.columns) ? raw.columns : []
      if (!cols.length || cols.length > LIMITS.columns) throw bad(`열은 1개에서 ${LIMITS.columns}개까지예요.`, `1 to ${LIMITS.columns} columns.`)
      for (const c of cols) t.columns.push(newColumn(t, c))
      settle(t)
      const pick = raw.title ? columnOf(t, String(raw.title)) || own(t).find((c) => c.label === raw.title) : null
      t.title = (pick || own(t).find((c) => c.kind === 'text') || own(t)[0]).id
      sql.push(`create table ${T(t)} (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), ${own(t).map((c) => colSql(t, c) + (c.kind === 'choice' ? ` ${checkSql(t, c)}` : '')).join(', ')})`)
      comment(t); for (const c of own(t)) comment(t, c)
      sql.push(...trackSql(cat.schema, t.name, t.id))
      for (const c of own(t)) if (c.ref) relate(t, c)
      done.push({ op, table: t.id, tableLabel: t.label, columns: own(t).map((c) => c.id), ...points(own(t)), text: L(`「${t.label}」 테이블을 만들어요 (${own(t).map((c) => c.label).join(' · ')})`, `Add the table "${t.label}" (${own(t).map((c) => c.label).join(' · ')})`) })
      continue
    }
    const t = table(raw.table)
    const note = (ko, en, more = {}) => done.push({ op, table: t.id, tableLabel: t.label, text: L(ko, en), ...more })
    const addColumn = (rawCol) => {
      if (own(t).length >= LIMITS.columns) throw bad(`열은 ${LIMITS.columns}개까지예요.`, `Up to ${LIMITS.columns} columns.`)
      const c = newColumn(t, rawCol)
      if (c.required && !made.has(t.id)) { loss({ block: true, sql: `select count(*)::int as n from ${T(t)}`, table: t, column: c, say: (n) => L(`이미 있는 ${n}건에는 「${c.label}」이(가) 비어 있어서 처음부터 꼭 채우게 할 수 없어요. 먼저 더하고 채운 뒤에 꼭 채우기로 바꿔 주세요.`, `The ${n} rows already there have no "${c.label}". Add it first, fill it in, then make it required.`) }) }
      t.columns.push(c); settle(t)
      sql.push(`alter table ${T(t)} add column ${colSql(t, c)}`)
      if (c.kind === 'choice') sql.push(`alter table ${T(t)} add ${checkSql(t, c)}`)
      comment(t, c); if (c.ref) relate(t, c)
      return c
    }
    if (op === 'add_column') { const c = addColumn(raw.column); note(`「${t.label}」에 「${c.label}」(${kindName(c.kind)})을(를) 더해요`, `Add "${c.label}" (${kindName(c.kind)}) to "${t.label}"`, { column: c.id, ...points([c]) }); continue }
    if (op === 'add_relation') {
      const to = table(raw.to)
      const c = addColumn({ label: raw.label || to.label, name: raw.name, ref: to.id, ref_label: L(`${t.label}의 ${line(raw.label, 40) || to.label}`, `${line(raw.label, 40) || to.label} of ${t.label}`), required: raw.required, sensitive: raw.sensitive })
      note(`「${t.label}」을(를) 「${to.label}」에 이어요`, `Link "${t.label}" to "${to.label}"`, { column: c.id, about: [to.id] }); continue
    }
    if (op === 'set_table') {
      if (raw.label !== undefined) { const l = line(raw.label, 60); if (!l || cat.tables.some((x) => x !== t && x.label === l)) throw bad('테이블의 이름이 비었거나 이미 있어요.', "The table's name is empty or already used."); t.label = l }
      if (raw.desc !== undefined) t.desc = line(raw.desc, 300)
      if (raw.see !== undefined) { if (!['team', 'case', 'roles', 'managers'].includes(raw.see)) throw bad('볼 수 있는 사람을 골라 주세요.', 'Choose who can see it.'); t.see = raw.see }
      if (raw.roles !== undefined) t.roles = rolesOf(raw.roles)
      if (raw.title !== undefined) t.title = column(t, raw.title).id
      comment(t); note(`「${t.label}」의 이름표 · 설명 · 보는 사람을 바꿔요`, `Change the label, description or who can see "${t.label}"`); continue
    }
    if (op === 'rename_table') {
      const was = t.name, to = newName(raw.name, new Set(cat.tables.filter((x) => x !== t).map((x) => x.name)), 't')
      if (to !== was) { sql.push(`alter table ${T(t)} rename to ${ident(to)}`); t.name = to; t.was = t.was || was; for (const x of cat.tables) for (const c of x.columns) if (c.ref?.table === t.id) c.ref.name = to }
      note(`「${t.label}」의 DB 이름을 ${to}(으)로 바꿔요`, `Rename "${t.label}" to ${to} in the database`); continue
    }
    if (op === 'add_index') {
      const names = (Array.isArray(raw.columns) ? raw.columns : []).slice(0, 4).map((k) => column(t, k).name)
      if (!names.length) throw bad('찾기를 빠르게 할 열을 골라 주세요.', 'Choose the columns to index.')
      addIndex(t, names); note(`「${t.label}」을(를) 더 빨리 찾게 해요`, `Make "${t.label}" faster to search`); continue
    }
    if (op === 'drop_table') {
      const from = cat.tables.filter((x) => x !== t).flatMap((x) => x.columns.filter((c) => c.ref?.table === t.id).map((c) => `${x.label} · ${c.label}`))
      if (from.length) { blocks.push(L(`「${t.label}」을(를) 가리키는 곳이 있어서 지울 수 없어요: ${from.join(', ')}`, `"${t.label}" can't be deleted: it is used by ${from.join(', ')}`)) } else {
        if (!made.has(t.id)) loss({ sql: `select count(*)::int as n from ${T(t)}`, table: t, say: (n) => L(`「${t.label}」의 ${n}건이 모두 사라져요.`, `All ${n} rows of "${t.label}" go away.`) })
        sql.push(`drop table ${T(t)}`); dropped.add(t.id); cat.tables = cat.tables.filter((x) => x !== t)
      }
      note(`「${t.label}」 테이블을 지워요`, `Delete the table "${t.label}"`); continue
    }
    const c = column(t, raw.column), x = quoted(c.name)
    if (op === 'set_column') {
      if (raw.label !== undefined) { const l = line(raw.label, 60); if (!l || own(t).some((y) => y !== c && y.label === l)) throw bad('열의 이름이 비었거나 이미 있어요.', "The column's name is empty or already used."); c.label = l }
      if (raw.desc !== undefined) c.desc = line(raw.desc, 300)
      if (raw.unit !== undefined) c.unit = line(raw.unit, 20)
      if (raw.currency_by !== undefined) { if (raw.currency_by) c.currency_by = String(raw.currency_by); else delete c.currency_by; settle(t) }
      if (raw.sensitive !== undefined) { c.sensitive = !!raw.sensitive; c.said = true }
      if (raw.ref_label !== undefined && c.ref) { c.ref.label = line(raw.ref_label, 60); sql.push(`comment on constraint ${quoted(c.ref.constraint)} on ${T(t)} is ${literal(JSON.stringify({ label: c.ref.label }))}`) }
      if (raw.choices !== undefined) {
        if (c.kind !== 'choice') throw bad(`「${c.label}」은(는) 다른 테이블의 행을 고르는 열이 아니에요.`, `"${c.label}" is not a choice.`)
        c.choices = choicesOf(raw.choices)
        if (!c.choices.length) throw bad(`「${c.label}」에서 고를 것을 적어 주세요.`, `List the choices of "${c.label}".`)
        const list = c.choices.map((y) => literal(y.value)).join(', ')
        dropCheck(t, c)
        loss({ sql: `select count(*)::int as n, (array_agg(distinct ${x}))[1:3] as eg from ${T(t)} where ${x} is not null and ${x} not in (${list})`, table: t, column: c, say: (n, eg) => L(`「${c.label}」이(가) 없어지는 보기인 ${n}건은 비워져요${eg}.`, `${n} rows have a choice that goes away; "${c.label}" is emptied there${eg}.`) })
        sql.push(`update ${T(t)} set ${x} = null where ${x} is not null and ${x} not in (${list})`, `alter table ${T(t)} add ${checkSql(t, c)}`)
      }
      if (!c.id || c.id.startsWith('name:')) c.id = newId()
      comment(t, c); note(`「${t.label} · ${c.label}」의 이름표 · 설명을 바꿔요`, `Change the label or description of "${t.label} · ${c.label}"`, { column: c.id }); continue
    }
    if (op === 'rename_column') {
      const was = c.name, to = newName(raw.name, new Set(t.columns.filter((y) => y !== c).map((y) => y.name)), 'c')
      if (to !== was) { dropCheck(t, c); sql.push(`alter table ${T(t)} rename column ${quoted(was)} to ${ident(to)}`); c.was = c.was || was; c.name = to; if (c.kind === 'choice') sql.push(`alter table ${T(t)} add ${checkSql(t, c)}`); for (const i of t.indexes) i.columns = i.columns.map((n) => (n === was ? to : n)) }
      note(`「${t.label} · ${c.label}」의 DB 이름을 ${to}(으)로 바꿔요`, `Rename "${t.label} · ${c.label}" to ${to} in the database`, { column: c.id }); continue
    }
    if (op === 'set_required') {
      const on = raw.required !== false
      if (on) loss({ block: true, sql: `select count(*)::int as n from ${T(t)} where ${x} is null`, table: t, column: c, say: (n) => L(`「${c.label}」이(가) 빈 것이 ${n}건 있어요. 먼저 채운 뒤에 꼭 채우기로 바꿀 수 있어요.`, `${n} rows have no "${c.label}". Fill them in first.`) })
      c.required = on; sql.push(`alter table ${T(t)} alter column ${x} ${on ? 'set' : 'drop'} not null`)
      note(on ? `「${t.label} · ${c.label}」을(를) 꼭 채우게 해요` : `「${t.label} · ${c.label}」을(를) 비워 둘 수 있게 해요`, on ? `Make "${t.label} · ${c.label}" required` : `Let "${t.label} · ${c.label}" be empty`, { column: c.id }); continue
    }
    if (op === 'change_type') {
      const to = String(raw.kind || ''), how = KINDS[to] && !c.ref && to !== 'ref' ? asKind(c, to) : null
      if (!how) throw bad(`「${c.label}」을(를) ${kindName(c.kind)}에서 ${KINDS[to] ? kindName(to) : line(to, 20)}(으)로 바꾸는 방법이 없어요.`, `"${c.label}" can't be changed from ${kindName(c.kind)} to ${KINDS[to] ? kindName(to) : line(to, 20)}.`)
      const was = c.kind
      if (was === 'choice') dropCheck(t, c)
      if (how.lost) loss({ sql: `select count(*)::int as n, (array_agg(${x}::text))[1:3] as eg from ${T(t)} where ${how.lost}`, table: t, column: c, say: (n, eg) => (how.part ? L(`「${c.label}」 ${n}건에서 시각이 사라지고 날짜만 남아요.`, `${n} rows of "${c.label}" lose their time of day.`) : L(`「${c.label}」 ${n}건은 ${kindName(to)}(으)로 읽을 수 없어서 비워져요${eg}.`, `${n} rows of "${c.label}" can't be read as ${kindName(to)} and are emptied${eg}.`)) })
      if (how.using) { if (c.required && how.lost) { sql.push(`alter table ${T(t)} alter column ${x} drop not null`); c.required = false } sql.push(`alter table ${T(t)} alter column ${x} type ${KINDS[to].sql} using ${how.using}`) }
      c.kind = to; c.type = KINDS[to].sql; delete c.choices; if (raw.unit) c.unit = line(raw.unit, 20)
      if (to === 'choice') {
        c.choices = choicesOf(raw.choices)
        if (!c.choices.length) throw bad(`「${c.label}」에서 고를 것을 적어 주세요.`, `List the choices of "${c.label}".`)
        const list = c.choices.map((y) => literal(y.value)).join(', ')
        loss({ sql: `select count(*)::int as n, (array_agg(distinct ${x}::text))[1:3] as eg from ${T(t)} where nullif(btrim(${x}::text), '') is not null and btrim(${x}::text) not in (${list})`, table: t, column: c, say: (n, eg) => L(`「${c.label}」이(가) 고를 것에 없는 ${n}건은 비워져요${eg}.`, `${n} rows have a "${c.label}" that is not one of the choices and are emptied${eg}.`) })
        sql.push(`update ${T(t)} set ${x} = case when btrim(${x}) in (${list}) then btrim(${x}) end where ${x} is not null and ${x} not in (${list})`, `alter table ${T(t)} add ${checkSql(t, c)}`)
      }
      c.changed = true; comment(t, c)
      note(`「${t.label} · ${c.label}」을(를) ${kindName(was)}에서 ${kindName(to)}(으)로 바꿔요`, `Change "${t.label} · ${c.label}" from ${kindName(was)} to ${kindName(to)}`, { column: c.id }); continue
    }
    if (op === 'drop_column') {
      if (own(t).length < 2) throw bad(`「${t.label}」에 열이 하나는 남아 있어야 해요.`, `"${t.label}" must keep at least one column.`)
      loss({ sql: `select count(*)::int as n from ${T(t)} where ${x} is not null`, table: t, column: c, say: (n) => L(`「${t.label} · ${c.label}」에 적힌 ${n}건의 값이 사라져요.`, `${n} values of "${t.label} · ${c.label}" go away.`) })
      sql.push(`alter table ${T(t)} drop column ${x}`)
      t.columns = t.columns.filter((y) => y !== c); t.indexes = t.indexes.filter((i) => !i.columns.includes(c.name))
      for (const y of t.columns) if (y.currency_by === c.id) { delete y.currency_by; comment(t, y) }
      if (t.title === c.id) { t.title = (own(t).find((y) => y.kind === 'text') || own(t)[0]).id; comment(t) }
      note(`「${t.label} · ${c.label}」을(를) 지워요`, `Delete "${t.label} · ${c.label}"`, { column: c.id }); continue
    }
    if (op === 'merge_text') { // names written as text → rows of the table they mean. Which is which was said by a person (matches), never by likeness
      const into = table(raw.into), title = columnOf(into, into.title)
      if (!isText(c.kind) || !title || into === t) throw bad('글로 적은 이름만 다른 테이블의 행으로 바꿀 수 있어요.', 'Only names written as text can become rows of another table.')
      const pairs = (Array.isArray(raw.matches) ? raw.matches : []).slice(0, 5000).map((m) => { strict(m, ['text', 'row'], 'matches'); if (m.row !== null && !/^[0-9a-f-]{36}$/i.test(String(m.row))) throw bad('이을 행이 올바르지 않아요.', 'The row to link is not valid.'); return { text: String(m.text), row: m.row } })
      const need = own(into).filter((y) => y.required && y !== title)
      if (need.length && pairs.some((p) => !p.row)) throw bad(`「${into.label}」에는 꼭 채워야 하는 열(${need.map((y) => y.label).join(', ')})이 있어서 이름만으로 새 행을 만들 수 없어요.`, `"${into.label}" has other required columns, so rows can't be made from names alone.`)
      const n = newColumn(t, { label: line(raw.label, 60) || `${into.label}`, name: raw.name, ref: into.id, sensitive: c.sensitive })
      t.columns.push(n)
      const list = (rows) => rows.map((p) => `(${literal(p.text)}${p.row ? `, ${literal(p.row)}::uuid` : ''})`).join(', ')
      sql.push(`alter table ${T(t)} add column ${colSql(t, n)}`); comment(t, n)
      const news = pairs.filter((p) => !p.row), olds = pairs.filter((p) => p.row)
      if (olds.length) sql.push(`update ${T(t)} s set ${quoted(n.name)} = m.r from (values ${list(olds)}) m(t, r) where btrim(s.${x}) = m.t`)
      if (news.length) sql.push(`with made as (insert into ${T(into)} (${quoted(title.name)}) select m.t from (values ${list(news)}) m(t) returning id, ${quoted(title.name)} as t) update ${T(t)} s set ${quoted(n.name)} = made.id from made where btrim(s.${x}) = made.t`)
      relate(t, n)
      loss({ sql: `select count(*)::int as n, (array_agg(distinct ${x}))[1:3] as eg from ${T(t)} where nullif(btrim(${x}), '') is not null and ${quoted(n.name)} is null`, table: t, column: c, say: (k, eg) => L(`누구인지 정하지 않은 ${k}건은 「${n.label}」이(가) 비어요${eg}.`, `${k} rows nobody matched are left with no "${n.label}"${eg}.`) })
      sql.push(`alter table ${T(t)} drop column ${x}`)
      const wasTitle = t.title === c.id
      t.columns = t.columns.filter((y) => y !== c); t.indexes = t.indexes.filter((i) => !i.columns.includes(c.name))
      if (wasTitle) { t.title = (own(t).find((y) => y.kind === 'text') || own(t)[0]).id; comment(t) }
      made.add(`rows:${into.id}`)
      note(`「${t.label} · ${c.label}」에 글로 적힌 이름을 「${into.label}」의 행으로 바꿔 이어요 (새로 ${news.length} · 있던 것 ${olds.length})`, `Turn the names in "${t.label} · ${c.label}" into rows of "${into.label}" (${news.length} new, ${olds.length} existing)`, { column: n.id })
    }
  }
  if (cat.tables.some((t) => own(t).length > LIMITS.columns)) throw bad(`열은 ${LIMITS.columns}개까지예요.`, `Up to ${LIMITS.columns} columns.`)
  // the tables there before: copied, and looked over after — every column that kept its place and kind must hold what it held
  const touched = [...new Set(done.map((d) => d.table))].map((id) => tableOf(cat0, id)).filter(Boolean)
  for (const o of ops) if (o.op === 'merge_text') { const i = tableOf(cat0, o.into); if (i && !touched.includes(i)) touched.push(i) }
  const kept = touched.filter((t) => !dropped.has(t.id)).map((t) => {
    const n = tableOf(cat, t.id)
    return { id: t.id, before: t, after: n, grows: made.has(`rows:${t.id}`), columns: t.columns.filter((c) => c.kind !== 'other' || c.system).map((c) => ({ was: c, now: c.system ? c : n.columns.find((y) => y.id === c.id || (y.was || y.name) === c.name) })).filter((p) => p.now && !p.now.changed && p.was.type === p.now.type && !p.was.system && !(p.was.kind === 'choice' && JSON.stringify(p.was.choices) !== JSON.stringify(p.now.choices))) }
  })
  return { after: cat, sql, losses, blocks, done, touched, kept }
}
const rolesOf = (v) => [...new Set((Array.isArray(v) ? v : []).map((x) => line(x, 60)).filter(Boolean))].slice(0, 20)

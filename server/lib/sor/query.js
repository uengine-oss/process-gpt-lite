// 회사 자료 — 조회 계획(data-architecture.md 9절, change data-grows-from-questions D13 · D14). 사람이든 모델이든 정해진 꼴로만 묻고 SQL 은 여기서 만든다.
//   plan = {table, measures: [{op, path?, column? | calc?, to?, label?}], group?: [{path?, column | calc, by?}], where?: [{path?, column | calc, op, value?}], list?: [{path?, column | calc}], order?: {by, dir}, limit?, chart?}
//   path   따라갈 참조 열들(이 테이블의 참조 → 그 테이블의 참조 …). 관계를 따라가면 양쪽 테이블을 모두 볼 수 있어야 한다
//   op     count · sum · avg · min · max · duration(두 날짜 사이의 평균 시간, column → to)
//   calc   적힌 값을 정해진 연산으로 바꾼 것(calc.js) · list 세지 않고 행을 보인다(measures · group 과 함께 쓰지 않는다)
//   table  회사 테이블, 또는 저장하지 않는 「건」(@cases) · 「단계」(@steps) — origin.js
// 통화가 다르면 섞어 더하지 않는다: 금액 열의 통화 열이 저절로 묶음이 된다. 빈 값은 빼고 몇 건에서 셌는지 함께 돌려준다.
// 평균은 수와 합으로 받아 서버가 나눈다(D10 의 약속 3): 따로 센 것을 합칠 수 있다.
import { L } from './say.js'
import { KINDS, err, quoted, isNumeric, isText, valueOf } from './types.js'
import { tableOf, columnOf, own, titleOf, at, show, cast } from './catalog.js'
import { checkCalc, calcSql, calcText, keepCalc } from './calc.js'
import * as AC from './access.js'

export const LIMITS = { measures: 4, group: 2, where: 6, path: 3, rows: 10_000, show: 200, list: 8, listed: 50, outs: 20 }
export const K = 3 // a number over a sensitive column needs this many rows
export const OPS = ['count', 'sum', 'avg', 'min', 'max', 'duration']
export const WHERE = ['is', 'is_not', 'contains', 'gt', 'gte', 'lt', 'lte', 'empty', 'filled', 'last_days', 'this_month', 'this_year']
export const SPANS = { day: 86400, hour: 3600 } // what a duration is told in → its seconds
const PERIODS = ['day', 'week', 'month', 'quarter', 'year']
const bad = (ko, en) => err(422, L(ko, en), 'query')
const only = (o, keys, what) => { if (!o || typeof o !== 'object' || Array.isArray(o)) throw bad('조회 계획의 꼴이 올바르지 않아요.', 'The query plan is not in a valid form.'); for (const k of Object.keys(o)) if (!keys.includes(k)) throw bad(`조회 계획에 모르는 말이 있어요: ${what}.${k.slice(0, 40)}`, `The query plan has something unknown: ${what}.${k.slice(0, 40)}`) }
const dated = (kind) => ['date', 'datetime'].includes(kind)

// the plan held to the company's tables as they are now → every column by its id, the tables it goes through
// fresh: a plan a model has just written — it says the unit of a duration itself. One kept from before units were said is in hours, as it was then
export function check(cat, raw, { fresh = false } = {}) {
  only(raw, ['table', 'measures', 'group', 'where', 'list', 'order', 'limit', 'chart', 'name'], 'plan')
  const t = tableOf(cat, String(raw.table ?? ''))
  if (!t) throw bad(`그런 테이블이 없어요: ${String(raw.table).slice(0, 40)}`, `There is no such table: ${String(raw.table).slice(0, 40)}`)
  const walk = (path) => {
    const p = path === undefined || path === null ? [] : Array.isArray(path) ? path : [path]
    if (p.length > LIMITS.path) throw bad('관계를 너무 멀리 따라가요.', 'This follows too many relations.')
    let x = t; const steps = []
    for (const k of p) { const c = columnOf(x, String(k)), to = c?.ref && (!c.virtual || c.home) && tableOf(cat, c.ref.table); if (!to) throw bad(`「${x.label}」에서 따라갈 수 없는 관계예요: ${String(k).slice(0, 40)}`, `"${x.label}" has no such relation: ${String(k).slice(0, 40)}`); steps.push(c); x = to }
    return { table: x, steps }
  }
  const find = (o) => {
    const w = walk(o.path), c = columnOf(w.table, String(o.column ?? ''))
    if (!c || (c.kind === 'other' && !c.system) || (c.name === 'id' && !c.virtual) || c.home) throw bad(`「${w.table.label}」에 그런 칸이 없어요: ${String(o.column).slice(0, 80)}`, `"${w.table.label}" has no such column: ${String(o.column).slice(0, 80)}`)
    // (a step's amount whose currency is in another field of the step, as whoever plans it says: the definition doesn't)
    const cur = o.currency !== undefined && o.currency !== null && isNumeric(c.kind) && !c.unit && !c.currency_by ? columnOf(w.table, String(o.currency)) : null
    if (o.currency && !cur && isNumeric(c.kind) && !c.unit && !c.currency_by) throw bad(`통화를 적는 칸이 없어요: ${String(o.currency).slice(0, 80)}`, `There is no such currency column: ${String(o.currency).slice(0, 80)}`)
    return { ...w, column: cur ? { ...c, kind: 'money', currency_by: cur.id } : c, path: w.steps.map((s) => s.id), ...(cur ? { currency: cur.id } : {}) }
  }
  // a column, or what is worked out from some
  const part = (o) => {
    if (o.calc === undefined || o.calc === null) return find(o)
    // (beside a calculation it would be passed over, and amounts in two currencies counted as one)
    if (o.currency !== undefined && o.currency !== null) throw bad('통화 칸은 식 안의 금액 칸에 적어 주세요.', 'Put the currency column on the amount inside the calculation.')
    const node = checkCalc(o.calc, find), text = L(...calcText(node, nameOf(cat))), inner = node.op === 'band' || node.op === 'map' ? calcText(node.of[0], nameOf(cat)) : null
    // (as a heading: 「금액 구간별 건 수」. How it is split is said beside the number, howOf)
    const short = !inner ? null : node.op === 'band' ? L(`${inner[0]} 구간`, `${inner[1]} range`) : L(`${inner[0]} 묶음`, `grouped ${inner[1]}`)
    return { calc: node, table: t, steps: [], path: [], column: { id: 'calc', name: 'calc', label: text, ...(short ? { short } : {}), kind: node.kind, type: KINDS[node.kind]?.sql || 'text', sensitive: node.leaves.some((l) => l.column.sensitive), ...(node.choices ? { choices: node.choices } : {}), ...(node.unit ? { unit: node.unit } : {}), ...(node.currency_by ? { currency_by: node.currency_by } : {}) } }
  }
  const flat = (f, how) => { if (f.column.many) throw bad(`「${f.column.label}」은(는) 한 건에 여럿일 수 있어 ${how[0]} 수 없어요. 「단계」(steps)에서 상태가 진행 중(now)인 것을 단계(step)로 세어 주세요.`, `One case can be in several steps, so "${f.column.label}" can't be ${how[1]}. Use "steps" where state is now.`); return f }
  const COL = ['path', 'column', 'kind', 'currency', 'calc']
  const list = (v, max, name) => { const a = v === undefined || v === null ? [] : v; if (!Array.isArray(a) || a.length > max) throw bad(`한 번에 볼 수 있는 수를 넘었어요(${name} ${max}개까지).`, `Too many at once (up to ${max} ${name}).`); return a }
  const listed = raw.list === undefined || raw.list === null ? null : list(raw.list, LIMITS.list, 'columns').map((x) => { only(x, COL, 'list'); return part(x) })
  if (listed && ((raw.measures || []).length || (raw.group || []).length)) throw bad('목록은 셈이나 묶음과 함께 볼 수 없어요. 하나만 골라 주세요.', 'A list cannot be asked together with measures or groups.')
  const measures = list(raw.measures, LIMITS.measures, 'measures').map((m) => {
    only(m, ['op', 'to', 'unit', 'label', ...COL], 'measures')
    if (m.unit !== undefined && m.unit !== null && (m.op !== 'duration' || !Object.hasOwn(SPANS, m.unit))) throw bad('단위는 걸린 시간에만 day(일) 나 hour(시간)로 적어 주세요.', 'A unit is given only for a duration: day or hour.')
    if (!OPS.includes(m.op)) throw bad(`모르는 셈이에요: ${String(m.op).slice(0, 30)}`, `Unknown measure: ${String(m.op).slice(0, 30)}`)
    if (m.op === 'count') return { op: 'count', label: m.label }
    const f = flat(part(m), ['셀', 'measured'])
    if (m.op === 'duration') { const to = columnOf(f.table, String(m.to ?? '')); if (f.calc || !dated(f.column.kind) || !dated(to?.kind)) throw bad('걸린 시간은 두 날짜 칸 사이에서만 셀 수 있어요.', 'A duration needs two date columns.')
      if (fresh && !m.unit) throw bad('걸린 시간의 단위(unit)가 없어요. 물은 말에 맞게 day(일) 나 hour(시간)를 적어 주세요.', 'The duration has no unit. Say day or hour, as it was asked.')
      if (fresh && m.unit === 'hour' && (f.column.kind === 'date' || to.kind === 'date')) throw bad('날짜만 적힌 칸으로는 몇 시간인지 알 수 없어요. unit 을 day 로 적어 주세요.', 'Hours can\'t be told from a date without a time. Use day.')
      return { ...f, op: m.op, to, unit: m.unit || 'hour', label: m.label } }
    if (['sum', 'avg'].includes(m.op) ? !isNumeric(f.column.kind) : !(isNumeric(f.column.kind) || dated(f.column.kind))) throw bad(`「${f.column.label}」은(는) 이렇게 셀 수 있는 칸이 아니에요.`, `"${f.column.label}" can't be measured that way.`)
    return { ...f, op: m.op, label: m.label }
  })
  if (!measures.length && !listed) measures.push({ op: 'count' })
  const group = list(raw.group, LIMITS.group, 'groups').map((g) => {
    only(g, ['by', ...COL], 'group')
    const f = flat(part(g), ['묶을', 'grouped by']), day = dated(f.column.kind)
    if (g.by !== undefined && g.by !== null && (!day || !PERIODS.includes(g.by))) throw bad('날짜 칸만 달 · 분기 · 해로 묶을 수 있어요.', 'Only date columns can be grouped by period.')
    if (f.column.kind === 'file' || f.column.kind === 'longtext') throw bad(`「${f.column.label}」(으)로는 묶을 수 없어요.`, `"${f.column.label}" can't be grouped by.`)
    return { ...f, ...(day ? { by: g.by || 'month' } : {}) }
  })
  const where = list(raw.where, LIMITS.where, 'filters').map((x) => {
    only(x, ['op', 'value', ...COL], 'where')
    const f = part(x), day = dated(f.column.kind)
    if (!WHERE.includes(x.op)) throw bad(`모르는 거르기예요: ${String(x.op).slice(0, 30)}`, `Unknown filter: ${String(x.op).slice(0, 30)}`)
    if (f.column.many && !['is', 'is_not', 'empty', 'filled'].includes(x.op)) throw bad('단계는 「이다」 · 「아니다」로만 거를 수 있어요.', 'A step can only be filtered by is or is not.')
    if (['empty', 'filled'].includes(x.op)) return { ...f, op: x.op }
    if (['this_month', 'this_year'].includes(x.op)) { if (!day) throw bad('기간은 날짜 칸에서만 고를 수 있어요.', 'A period needs a date column.'); return { ...f, op: x.op } }
    if (x.op === 'last_days') { const n = Number(x.value); if (!day || !Number.isInteger(n) || n < 1 || n > 3660) throw bad('기간은 1일에서 3,660일까지예요.', 'The period is 1 to 3,660 days.'); return { ...f, op: x.op, value: n } }
    if (x.op === 'contains') { if (!isText(f.column.kind) || f.calc) throw bad(`「${f.column.label}」은(는) 글로 찾을 수 있는 칸이 아니에요.`, `"${f.column.label}" isn't text.`); return { ...f, op: x.op, value: String(x.value ?? '').slice(0, 200) } }
    const values = (Array.isArray(x.value) ? x.value : [x.value]).slice(0, 50).map((v) => {
      const got = valueOf(f.column, v)
      if (!got.ok || got.value === null) throw bad(`「${f.column.label}」에 없는 값이에요: ${String(v).slice(0, 40)}`, `"${f.column.label}" has no such value: ${String(v).slice(0, 40)}`)
      return got.value
    })
    if (!values.length || (values.length > 1 && !['is', 'is_not'].includes(x.op))) throw bad('거를 값을 적어 주세요.', 'Give the value to filter by.')
    if (['gt', 'gte', 'lt', 'lte'].includes(x.op) && !(isNumeric(f.column.kind) || day)) throw bad(`「${f.column.label}」은(는) 크기를 견줄 수 있는 칸이 아니에요.`, `"${f.column.label}" can't be compared by size.`)
    return { ...f, op: x.op, value: values }
  })
  const oneOf = (x) => x.column.choices?.find((y) => y.value === x.value[0])?.label || x.value[0] // the one currency it is narrowed to: said beside the amounts
  // an amount in more than one currency is never added up as one: its currency becomes a group of its own
  const inOne = (m) => m.calc?.currency_at || m
  const money = [...measures.filter((m) => m.column?.currency_by && ['sum', 'avg', 'min', 'max'].includes(m.op)), ...group.filter((g) => g.calc?.currency_by)]
  let currency = null, pinned = null
  if (money.length) {
    const a = inOne(money[0]), c = columnOf(a.table, money[0].column.currency_by || money[0].calc.currency_by), by = (m) => m.column.currency_by || m.calc.currency_by
    if (money.some((m) => by(m) !== by(money[0]) || inOne(m).table !== a.table || inOne(m).path.join() !== a.path.join())) throw bad('통화를 적는 칸이 다른 금액은 한 번에 볼 수 없어요. 나누어 물어봐 주세요.', 'Amounts whose currencies are kept in different columns are asked one at a time.')
    pinned = c ? where.find((x) => x.column === c && x.path.join() === a.path.join() && x.op === 'is' && x.value.length === 1) : null
    if (c && !pinned && !group.some((g) => g.column === c && g.path.join() === a.path.join())) currency = { table: a.table, steps: a.steps, path: a.path, column: c }
  }
  // (an amount in a list says its own currency, row by row — unless the list has that column already, or was narrowed to one)
  for (const x of listed || []) {
    const a = inOne(x), by = x.column.currency_by || x.calc?.currency_by, c = x.column.kind === 'money' && by ? columnOf(a.table, by) : null, same = (y) => y.column === c && y.path.join() === a.path.join()
    if (!c || listed.some(same)) continue
    const only = where.find((y) => same(y) && y.op === 'is' && y.value.length === 1)
    if (only) x.in = oneOf(only); else x.cur = { table: a.table, steps: a.steps, path: a.path, column: c }
  }
  const o = raw.order && typeof raw.order === 'object' ? raw.order : {}
  if (raw.order) only(raw.order, ['by', 'dir'], 'order')
  const many = (listed || measures).length, by = Number.isInteger(o.by) && o.by >= 0 && o.by < many ? o.by : o.by === 'group' && !listed ? 'group' : null, day = group.some((g) => g.by)
  // (counted by a worked-out band or weekday: in their own order, not by size)
  const inTurn = day || (group.length === 1 && group[0].calc?.choices)
  return { table: t, measures, group, where, ...(listed ? { list: listed.length ? listed : [find({ column: titleOf(t)?.id })] } : {}), currency, ...(pinned ? { in: oneOf(pinned) } : {}), order: { by: by ?? (listed ? null : inTurn ? 'group' : 0), dir: o.dir === 'asc' ? 'asc' : o.dir === 'desc' ? 'desc' : inTurn || listed ? 'asc' : 'desc' }, limit: Math.min(listed || fresh ? LIMITS.listed : LIMITS.show, Math.max(1, Math.floor(Number(raw.limit) || 50))), chart: ['number', 'bar', 'line', 'table'].includes(raw.chart) ? raw.chart : null }
}
// the same plan by ids, as it is kept. A step's field says its kind too: the plan can be read without the place it is stored in (D10 의 약속 1)
const keepPart = (x) => (x.calc ? { calc: keepCalc(x.calc) } : { ...(x.path?.length ? { path: x.path } : {}), column: x.column.id, ...(x.column.field ? { kind: x.column.kind } : {}), ...(x.currency ? { currency: x.currency } : {}) })
export const keep = (p) => ({
  table: p.table.id, ...(p.list ? { list: p.list.map(keepPart) } : { measures: p.measures.map((m) => ({ op: m.op, ...(m.column ? keepPart(m) : {}), ...(m.to ? { to: m.to.id, unit: m.unit } : {}), ...(m.label ? { label: String(m.label).slice(0, 60) } : {}) })) }),
  ...(p.group.length ? { group: p.group.map((g) => ({ ...keepPart(g), ...(g.by ? { by: g.by } : {}) })) } : {}),
  ...(p.where.length ? { where: p.where.map((x) => ({ ...keepPart(x), op: x.op, ...(x.value !== undefined ? { value: x.value } : {}) })) } : {}), order: p.order, limit: p.limit, ...(p.chart ? { chart: p.chart } : {}),
})
export const partsOf = (p) => [...p.measures.filter((m) => m.column), ...p.group, ...p.where, ...(p.list || []), ...(p.list || []).map((x) => x.cur).filter(Boolean), ...(p.currency ? [p.currency] : [])]
// every column read, one by one: of a calculation, the ones it is made of
export const leavesOf = (p) => partsOf(p).flatMap((x) => (x.calc ? x.calc.leaves.map((l) => ({ ...l, of: x })) : [{ ...x, of: x }, ...(x.to ? [{ ...x, column: x.to, of: x }] : [])]))
export const tablesOf = (p) => [...new Set([p.table.id, ...leavesOf(p).flatMap((x) => x.steps.map((s) => s.ref.table))])]

// ---------- who may see what of it ----------
const hiddenOf = (p, sees) => leavesOf(p).filter((x) => (x.column.sensitive && !sees.get(x.table.id)?.open) || x.steps.some((c, i) => c.sensitive && !sees.get(i ? x.steps[i - 1].ref.table : p.table.id)?.open)).map((x) => x.of)
const secretOf = (p, sees) => (tablesOf(p).every((id) => sees.get(id)?.sees === 'case') ? new Set() : new Set(hiddenOf(p, sees)))
// What is hidden must not be found by asking: no filter, no group by a sensitive column, no list of it, and no filter at all beside a sensitive number (nor a
// sensitive number of the rows it points to: three rows here may all point to the same one there; nor the largest or smallest: that is one person's value,
// however many rows it was found among). Asked so, only the rows of the person's own cases are looked at — here and in every table on the way —
// and of those they may see everything (F-PSR-07-2). → the same map, or one narrowed to their own cases
export function narrow(conn, p, sees) {
  const secret = secretOf(p, sees)
  if (![...secret].some((x) => x.steps.length || x.calc || ['min', 'max'].includes(x.op) || !p.measures.includes(x)) && !(secret.size && p.where.length)) return sees
  if (conn?.kind === 'outside') throw err(403, L('「민감」으로 표시한 열이 물음에 들어 있어 답을 보여 드릴 수 없어요. 자료를 관리하는 사람에게 물어봐 주세요.', 'The question includes a column marked "Sensitive", so the answer can\'t be shown. Ask the people who manage the data.'), 'sensitive')
  return new Map([...sees].map(([id, m]) => [id, m.sees === 'none' ? m : { ...m, sees: 'case', narrowed: true }]))
}

// ---------- SQL ----------
// sees: Map(table id → access.over()). Every table on the way must be open to the person; of one they see only their own cases in, only those rows count
// src: where the rows come from when it isn't the tables as they are (coverage.js · origin.js)
//   {rel(table, alias, {params, sees}) → SQL | null, col(part) → SQL | null, st(part, alias) → SQL of how that cell stands | null, ghost: has it _ghost · _name · _inst · _mine, hand: _hand, cases: one case may be several rows, virtual,
//    within(alias, add) → SQL of the rows asked about (a project's or one case's) · page: {offset, size, search, drop}: the rows of a list as a screen turns them over}
// One row comes back: {rows: the groups (or the list), total: {n, cases, old, hand, n<i>, before, bad, out, uncounted}, outs: some that a person took out}
export function compile(conn, cat, p, w, given, src = null) {
  const sees = narrow(conn, p, given), params = [], joins = [], aliases = new Map([['', 's']]), conds = []
  const add = (v) => { params.push(v); return params.length }, d = (v) => `$${add(v)}`
  const limitTo = (t, alias) => { const m = sees.get(t.id); if (!m || m.sees === 'none') throw AC.denied(t.label); return m.sees === 'case' ? AC.mineSql(conn, t, w, alias, params) : null }
  const narrowed = [...sees.values()].some((m) => m.narrowed)
  const base = src?.rel?.(p.table, 's', { params, sees })
  if (!base) { const first = limitTo(p.table, 's'); if (first) conds.push({ sql: first }) }
  // (of the cases themselves: a hidden column of the company's tables narrows them to the ones this person is in)
  if (src?.virtual && narrowed) conds.push({ sql: `s.id = any(${d(w.cases)}::text[])` })
  if (src?.within) conds.push({ sql: src.within('s', d) })
  const alias = (x) => {
    if (src?.virtual) return 's'
    let key = '', a = 's'
    for (const c of x.steps) {
      const next = key ? `${key}.${c.id}` : c.id
      if (!aliases.has(next)) {
        const to = tableOf(cat, c.ref.table), n = `j${aliases.size}`, patched = src?.rel?.(to, n, { params, sees }), lim = limitTo(to, n)
        joins.push(`left join ${patched || at(cat, to)} ${n} on ${n}.${quoted(c.ref.on)} = ${a}.${quoted(c.name)}${lim ? ` and ${lim}` : ''}`); aliases.set(next, n)
        // (a row of somebody else's case is not told as an empty one)
        if (narrowed) conds.push({ sql: `(${a}.${quoted(c.name)} is null or ${n}.${quoted(c.ref.on)} is not null)` })
      }
      a = aliases.get(next); key = next
    }
    return a
  }
  const col = (x) => src?.col?.(x) || `${alias(x)}.${quoted(x.column.name)}`, st = (x) => src?.st?.(x, src.virtual ? 's' : alias(x)) || null
  const expr = (x) => (x.calc ? calcSql(x.calc, (l) => { const c = l.at.column, y = col(l.at); return isNumeric(c.kind) ? `(${y})::numeric` : y }, add) : col(x))
  const time = (c, x) => (c.kind === 'datetime' ? `(${x}${c.type === 'timestamp without time zone' ? '' : " at time zone 'Asia/Seoul'"})` : `${x}::timestamp`)
  const secret = secretOf(p, sees)
  for (const f of p.where) {
    const x = expr(f), c = f.column, on = f.calc ? f.calc.leaves : [f]
    let sql
    if (c.many) sql = f.op === 'empty' ? `${x} is null` : f.op === 'filled' ? `${x} is not null` : f.op === 'is' ? `${x} && ${d(f.value)}::text[]` : `(${x} is null or not (${x} && ${d(f.value)}::text[]))`
    else if (f.op === 'empty') sql = isText(c.kind) ? `nullif(btrim(${x}), '') is null` : `${x} is null`
    else if (f.op === 'filled') sql = isText(c.kind) ? `nullif(btrim(${x}), '') is not null` : `${x} is not null`
    else if (f.op === 'this_month' || f.op === 'this_year') { const u = f.op === 'this_month' ? 'month' : 'year'; sql = `date_trunc('${u}', ${time(c, x)}) = date_trunc('${u}', now() at time zone 'Asia/Seoul')` } else if (f.op === 'last_days') sql = `${time(c, x)} >= date_trunc('day', now() at time zone 'Asia/Seoul') - make_interval(days => ${d(f.value - 1)}::int) and ${time(c, x)} < date_trunc('day', now() at time zone 'Asia/Seoul') + interval '1 day'`
    else if (f.op === 'contains') sql = `${x} ilike ${d(`%${f.value.replace(/[\\%_]/g, '\\$&')}%`)}`
    else if (f.op === 'is') sql = `(${f.value.map((v) => `${x} = ${cast(c, add(v))}`).join(' or ')})`
    else if (f.op === 'is_not') sql = `(${x} is null or (${f.value.map((v) => `${x} <> ${cast(c, add(v))}`).join(' and ')}))`
    else sql = `${x} ${{ gt: '>', gte: '>=', lt: '<', lte: '<=' }[f.op]} ${cast(c, add(f.value[0]))}`
    // (a cell that can't be read, or that a person took out, answers no filter: the row is kept to be told of, not counted)
    conds.push({ sql, st: on.map((y) => st(y)).filter(Boolean) })
  }
  const FORMAT = { day: 'YYYY-MM-DD', week: 'YYYY-MM-DD', month: 'YYYY-MM', quarter: 'YYYY-"Q"Q', year: 'YYYY' }
  const keyOf = (g) => { const x = expr(g); return g.by ? `to_char(date_trunc('${g.by}', ${time(g.column, x)}), '${FORMAT[g.by]}')` : g.column.kind === 'choice' || isText(g.column.kind) ? `nullif(btrim(${x}), '')` : `${shown(g.column, x)}::text` }
  const shown = (c, x) => show({ ...c, name: 'q' }, '').replaceAll('"q"', x)
  const groups = [...p.group, ...(p.currency ? [p.currency] : [])], cols = groups.map((g, i) => `${keyOf(g)} as k${i}`)
  // how many rows had a value to count, and how many of those are not this person's own: what a sensitive number is judged by (stats.js)
  const mine = conn?.kind === 'outside' ? 'false' : !secret.size || src?.virtual ? 'true' : `(${src?.ghost ? 's._mine or ' : ''}${AC.mineSql(conn, p.table, w, 's', params)})`
  p.measures.forEach((m, i) => {
    if (m.op === 'count') return
    const x = expr(m)
    if (m.op === 'duration') { const from = time(m.column, x), to = time(m.to, col({ ...m, column: m.to })); cols.push(`case when ${to} >= ${from} then extract(epoch from (${to} - ${from})) / ${SPANS[m.unit]} end as m${i}`) } else cols.push(`${isNumeric(m.column.kind) ? `(${x})::numeric` : x} as m${i}`)
  });
  (p.list || []).forEach((x, i) => { const e = expr(x); cols.push(`${x.column.many ? `to_jsonb(${e})::text` : `${shown(x.column, e)}::text`} as c${i}`, ...(p.order.by === i ? [`${x.column.many ? `${e}[1]` : e} as o_`] : []), ...(x.cur ? [`nullif(btrim(${expr(x.cur)}::text), '') as u${i}`] : [])) })
  const leaves = leavesOf(p), sts = [...new Set(leaves.map((x) => st(x)).filter(Boolean))], any = (v) => (sts.length ? `(${sts.map((x) => `${x} = '${v}'`).join(' or ')})` : 'false')
  const calcs = partsOf(p).filter((x) => x.calc).map((x) => expr(x))
  const ghost = src?.ghost ? 's._ghost' : 'false', out = `(${ghost} or ${any('out')})`, unread = any('bad')
  const strict = conds.map((x) => `coalesce(${x.sql}, false)`), loose = conds.map((x) => (x.st?.length ? `(coalesce(${x.sql}, false) or ${x.st.map((y) => `${y} in ('bad', 'out')`).join(' or ')}${src?.ghost ? ' or s._ghost' : ''})` : src?.ghost ? `(coalesce(${x.sql}, false) or s._ghost)` : `(${x.sql})`))
  cols.push(`${[...strict, `not ${out}`, `not ${unread}`].join(' and ')} as ok_`, `${out} as out_`, `(${unread} and not ${out}) as bad_`, `${any('before')} as before_`, `${calcs.length ? `(${calcs.map((x) => `(${x}) is null`).join(' or ')})` : 'false'} as nocalc_`, `(${mine}) as mine_`)
  if (src?.virtual) cols.push('s.id as id_', 's.inst as inst_', 's._name as name_', 's.old as old_')
  else cols.push(`${conn?.kind === 'outside' ? 'null::text' : 's.id::text'} as id_`, `${src?.ghost ? 's._name' : 'null::text'} as name_`, `${src?.ghost ? 's._inst' : 'null::text'} as inst_`, 'false as old_')
  cols.push(`${src?.hand ? 's._hand' : 'false'} as hand_`)
  // (turned over on a screen — gather.js: also the rows with a cell that can't be read or was taken out, each cell saying how it stands; found by what a person reads in them)
  const page = src?.page || null
  if (page) {
    cols.push(`s._moved as moved_`, `(${[...strict, page.drop?.length ? `not (s.id = any(${d(page.drop)}::text[]))` : 'true'].join(' and ')}) as page_`)
    p.list.forEach((x, i) => { const y = !x.calc && st(x); cols.push(`${y || `'ok'`} as s${i}`) })
  }
  const found = page?.search ? `(${p.list.map((x, i) => (x.column.choices?.length && !x.column.many ? `coalesce(${d(JSON.stringify(Object.fromEntries(x.column.choices.map((c) => [c.value, c.label]))))}::jsonb->>c${i}, c${i})` : `c${i}`)).concat('name_').map((x) => `${x} ilike ${d(`%${String(page.search).replace(/[\\%_]/g, '\\$&')}%`)}`).join(' or ')})` : 'true'
  const theirs = (m, i) => (secret.has(m) ? `, 'o${i}', count(*) filter (where m${i} is not null and not mine_)` : '')
  const measure = (m, i) => {
    if (m.op === 'count') return `'v${i}', count(*)::text, 'n${i}', count(*)`
    const v = m.op === 'duration' || m.op === 'avg' ? `sum(m${i})::text` : isNumeric(m.column.kind) ? `${m.op}(m${i})::text` : `${show({ ...m.column, name: `m${i}` }, '').replace(quoted(`m${i}`), `${m.op}(m${i})`)}::text`
    return `'v${i}', ${v}, 'n${i}', count(m${i})${theirs(m, i)}`
  }
  const obj = (xs) => `jsonb_build_object(${xs.join(', ')})`, ks = groups.map((_, i) => `k${i}`)
  const rows = page ? `select ${obj([`'id', id_`, `'inst', inst_`, `'name', name_`, ...p.list.flatMap((x, i) => [`'c${i}', c${i}`, `'s${i}', s${i}`])])} as x from z where page_ and ${found} order by ${p.order.by !== null ? `o_ ${p.order.dir} nulls last, ` : ''}moved_ desc nulls last, id_ limit ${page.size} offset ${Math.max(0, Math.floor(page.offset || 0))}`
    : p.list ? `select ${obj([`'id', id_`, `'inst', inst_`, ...p.list.flatMap((x, i) => [`'c${i}', c${i}`, ...(x.cur ? [`'u${i}', u${i}`] : [])])])} as x from z where ok_ order by ${p.order.by !== null ? `o_ ${p.order.dir} nulls last, ` : ''}id_ limit ${p.limit}`
    : `select ${obj([...ks.map((k) => `'${k}', ${k}`), ...p.measures.map(measure), `'n', count(*)`])} as x from z where ok_${groups.some((g) => g.calc) ? ` and ${groups.map((g, i) => (g.calc ? `k${i} is not null` : null)).filter(Boolean).join(' and ')}` : ''}${ks.length ? ` group by ${ks.join(', ')}` : ''} limit ${LIMITS.rows + 1}`
  const sql = `with z as materialized (select ${cols.join(', ')} from ${base || `${at(cat, p.table)}`} s ${joins.join(' ')}${loose.length ? ` where ${loose.join(' and ')}` : ''})
    select (select coalesce(jsonb_agg(x), '[]'::jsonb) from (${rows}) r) as rows,
      (select ${obj([...(page ? [`'page', count(*) filter (where page_ and ${found})`] : []), `'n', count(*) filter (where ok_)`, `'cases', ${src?.cases ? 'count(distinct id_) filter (where ok_)' : 'null'}`, `'old', ${src?.cases ? 'count(distinct id_)' : 'count(*)'} filter (where ok_ and old_)`, `'hand', count(*) filter (where ok_ and hand_)`, `'before', count(*) filter (where ok_ and before_)`, `'bad', ${src?.cases ? 'count(distinct id_)' : 'count(*)'} filter (where bad_)`, `'out', ${src?.cases ? 'count(distinct id_)' : 'count(*)'} filter (where out_)`, `'nocalc', count(*) filter (where ok_ and nocalc_ and not before_)`])} from z) as total,
      (select coalesce(jsonb_agg(${obj([`'id', id_`, `'inst', inst_`, `'name', name_`])}), '[]'::jsonb) from (select distinct id_, inst_, name_ from z where out_ and inst_ is not null order by 1 limit ${LIMITS.outs}) o) as outs`
  return { sql, params, sees, secret: p.measures.map((m, i) => (secret.has(m) ? i : -1)).filter((i) => i >= 0) }
}

// ---------- what was counted, in plain words: made from the plan, never by the model ----------
const nameOf = (cat) => (x) => (x.steps?.length ? [`${tableOf(cat, x.steps.at(-1).ref.table).label}의 ${x.column.label}`, `${tableOf(cat, x.steps.at(-1).ref.table).label}'s ${x.column.label}`] : [x.column.label, x.column.label])
const counted = (t) => (t.virtual ? ['건', 'cases'] : [t.label, t.label])
// how what isn't written was worked out: null when nothing was
export const howOf = (cat, p) => { const all = [...new Set(partsOf(p).filter((x) => x.calc).map((x) => x.column.label))]; return all.length ? all.join(' · ') : null }
export function explain(cat, p) {
  const name = (x) => nameOf(cat)(x)[0], en = (x) => nameOf(cat)(x)[1]
  const PER = { day: ['날', 'day'], week: ['주', 'week'], month: ['달', 'month'], quarter: ['분기', 'quarter'], year: ['해', 'year'] }
  const M = { sum: ['합계', 'total'], avg: ['평균', 'average'], min: ['가장 작은 값', 'lowest'], max: ['가장 큰 값', 'highest'] }
  const m = p.measures.map((x) => (x.op === 'count' ? [`${counted(p.table)[0]} 수`, `number of ${counted(p.table)[1]}`] : x.op === 'duration' ? [`${name(x)}부터 ${x.to.label}까지 걸린 ${x.unit === 'day' ? '날수' : '시간'}의 평균`, `average ${x.unit === 'day' ? 'days' : 'hours'} from ${en(x)} to ${x.to.label}`] : [`${name(x)}의 ${M[x.op][0]}`, `${M[x.op][1]} ${en(x)}`]))
  const g = p.group.map((x) => (x.by ? [`${name(x)}의 ${PER[x.by][0]}마다`, `${PER[x.by][1]} of ${en(x)}`] : [`${x.column.short || name(x)}별`, x.column.short || en(x)]))
  const val = (x) => (Array.isArray(x.value) ? x.value.map((v) => (x.column.kind === 'choice' ? x.column.choices.find((c) => c.value === v)?.label || v : v === true ? L('예', 'yes') : v === false ? L('아니오', 'no') : x.column.kind === 'ref' || x.column.kind === 'person' ? L('고른 것', 'the one picked') : isNumeric(x.column.kind) ? String(v).replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ',') : v)).join(', ') : x.value)
  const W = { is: ['이(가) {v}', 'is {v}'], is_not: ['이(가) {v} 아님', 'is not {v}'], contains: ['에 「{v}」이(가) 들어 있음', 'contains "{v}"'], gt: ['이(가) {v} 초과', 'over {v}'], gte: ['이(가) {v} 이상', 'at least {v}'], lt: ['이(가) {v} 미만', 'under {v}'], lte: ['이(가) {v} 이하', 'at most {v}'], empty: ['이(가) 비어 있음', 'is empty'], filled: ['이(가) 적혀 있음', 'is filled in'], last_days: ['이(가) 최근 {v}일', 'in the last {v} days'], this_month: ['이(가) 이번 달', 'this month'], this_year: ['이(가) 올해', 'this year'] }
  const f = p.where.map((x) => [`${name(x)}${W[x.op][0].replace('{v}', val(x))}`, `${en(x)} ${W[x.op][1].replace('{v}', val(x))}`])
  const cur = p.currency ? ['통화마다 따로 셌어요. ', 'Counted separately for each currency. '] : ['', '']
  if (p.list) return L(`「${p.table.label}」에서 ${f.length ? '조건에 맞는 것을 찾았어요' : '모두 찾았어요'}.${f.length ? ` 조건: ${f.map((x) => x[0]).join(', ')}.` : ''}`, `Listed from "${p.table.label}".${f.length ? ` Only where ${f.map((x) => x[1]).join(', ')}.` : ''}`)
  return L(`「${p.table.label}」에서 ${g.length ? `${g.map((x) => x[0]).join(' · ')} ` : ''}${m.map((x) => x[0]).join(' · ')}을(를) 셌어요.${f.length ? ` 조건: ${f.map((x) => x[0]).join(', ')}.` : ''} ${cur[0]}`.trim(),
    `${m.map((x) => x[1]).join(', ')}${g.length ? ` by ${g.map((x) => x[1]).join(' and ')}` : ''}, from "${p.table.label}".${f.length ? ` Only where ${f.map((x) => x[1]).join(', ')}.` : ''} ${cur[1]}`.trim())
}
export function titleFor(cat, p) {
  if (p.list) return L(`${counted(p.table)[0]} 목록`, `List of ${counted(p.table)[1]}`)
  const M = { sum: ['합계', 'Total'], avg: ['평균', 'Average'], min: ['최소', 'Lowest'], max: ['최대', 'Highest'] }
  const g = p.group.map((x) => (x.column.id === titleOf(x.table)?.id ? x.table.label : x.column.short || x.column.label)), m = p.measures[0]
  const what = m.op === 'count' ? [`${counted(p.table)[0]} 수`, `Number of ${counted(p.table)[1]}`] : m.op === 'duration' ? [`${m.column.label}부터 ${m.to.label}까지 걸린 기간의 평균`, `Average time from ${m.column.label} to ${m.to.label}`] : [`${m.column.label} ${M[m.op][0]}`, `${M[m.op][1]} ${m.column.label}`]
  return L(`${g.length ? `${g.join(' · ')}별 ` : ''}${what[0]}`, `${what[1]}${g.length ? ` by ${g.join(', ')}` : ''}`)
}
export { own }

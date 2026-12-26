// 회사 자료 — 조회 계획(data-architecture.md 9절). 사람이든 모델이든 정해진 꼴로만 묻고 SQL 은 여기서 만든다.
//   plan = {table, measures: [{op, path?, column?, to?, label?}], group?: [{path?, column, by?}], where?: [{path?, column, op, value?}], order?: {by, dir}, limit?, chart?}
//   path   따라갈 참조 열들(이 테이블의 참조 → 그 테이블의 참조 …). 관계를 따라가면 양쪽 테이블을 모두 볼 수 있어야 한다
//   op     count · sum · avg · min · max · duration(두 날짜 사이의 평균 시간, column → to)
// 통화가 다르면 섞어 더하지 않는다: 금액 열의 통화 열이 저절로 묶음이 된다. 빈 값은 빼고 몇 건에서 셌는지 함께 돌려준다.
import { L } from './say.js'
import { err, quoted, isNumeric, isText, valueOf } from './types.js'
import { tableOf, columnOf, own, titleOf, at, show, cast } from './catalog.js'
import * as AC from './access.js'

export const LIMITS = { measures: 4, group: 2, where: 6, path: 3, rows: 10_000, show: 200 }
export const K = 3 // a number over a sensitive column needs this many rows
export const OPS = ['count', 'sum', 'avg', 'min', 'max', 'duration']
export const WHERE = ['is', 'is_not', 'contains', 'gt', 'gte', 'lt', 'lte', 'empty', 'filled', 'last_days', 'this_month', 'this_year']
const PERIODS = ['day', 'week', 'month', 'quarter', 'year']
const bad = (ko, en) => err(422, L(ko, en), 'query')
const only = (o, keys, what) => { if (!o || typeof o !== 'object' || Array.isArray(o)) throw bad('조회 계획의 꼴이 올바르지 않아요.', 'The query plan is not in a valid form.'); for (const k of Object.keys(o)) if (!keys.includes(k)) throw bad(`조회 계획에 모르는 말이 있어요: ${what}.${k.slice(0, 40)}`, `The query plan has something unknown: ${what}.${k.slice(0, 40)}`) }

// the plan held to the company's tables as they are now → every column by its id, the tables it goes through
export function check(cat, raw) {
  only(raw, ['table', 'measures', 'group', 'where', 'order', 'limit', 'chart', 'name'], 'plan')
  const t = tableOf(cat, String(raw.table ?? ''))
  if (!t) throw bad(`그런 테이블이 없어요: ${String(raw.table).slice(0, 40)}`, `There is no such table: ${String(raw.table).slice(0, 40)}`)
  const walk = (path) => {
    const p = path === undefined || path === null ? [] : Array.isArray(path) ? path : [path]
    if (p.length > LIMITS.path) throw bad('관계를 너무 멀리 따라가요.', 'This follows too many relations.')
    let x = t; const steps = []
    for (const k of p) { const c = columnOf(x, String(k)), to = c?.ref && tableOf(cat, c.ref.table); if (!to) throw bad(`「${x.label}」에서 따라갈 수 없는 관계예요: ${String(k).slice(0, 40)}`, `"${x.label}" has no such relation: ${String(k).slice(0, 40)}`); steps.push(c); x = to }
    return { table: x, steps }
  }
  const find = (o) => { const w = walk(o.path), c = columnOf(w.table, String(o.column ?? '')); if (!c || (c.kind === 'other' && !c.system) || c.name === 'id') throw bad(`「${w.table.label}」에 그런 칸이 없어요: ${String(o.column).slice(0, 40)}`, `"${w.table.label}" has no such column: ${String(o.column).slice(0, 40)}`); return { ...w, column: c, path: w.steps.map((s) => s.id) } }
  const list = (v, max, name) => { const a = v === undefined || v === null ? [] : v; if (!Array.isArray(a) || a.length > max) throw bad(`한 번에 볼 수 있는 수를 넘었어요(${name} ${max}개까지).`, `Too many at once (up to ${max} ${name}).`); return a }
  const measures = list(raw.measures, LIMITS.measures, 'measures').map((m) => {
    only(m, ['op', 'path', 'column', 'to', 'label'], 'measures')
    if (!OPS.includes(m.op)) throw bad(`모르는 셈이에요: ${String(m.op).slice(0, 30)}`, `Unknown measure: ${String(m.op).slice(0, 30)}`)
    if (m.op === 'count') return { op: 'count', label: m.label }
    const f = find(m)
    if (m.op === 'duration') { const to = columnOf(f.table, String(m.to ?? '')), day = (c) => ['date', 'datetime'].includes(c?.kind); if (!day(f.column) || !day(to)) throw bad('걸린 시간은 두 날짜 칸 사이에서만 셀 수 있어요.', 'A duration needs two date columns.'); return { ...f, op: m.op, to, label: m.label } }
    if (['sum', 'avg'].includes(m.op) ? !isNumeric(f.column.kind) : !(isNumeric(f.column.kind) || ['date', 'datetime'].includes(f.column.kind))) throw bad(`「${f.column.label}」은(는) 이렇게 셀 수 있는 칸이 아니에요.`, `"${f.column.label}" can't be measured that way.`)
    return { ...f, op: m.op, label: m.label }
  })
  if (!measures.length) measures.push({ op: 'count' })
  const group = list(raw.group, LIMITS.group, 'groups').map((g) => {
    only(g, ['path', 'column', 'by'], 'group')
    const f = find(g), dated = ['date', 'datetime'].includes(f.column.kind)
    if (g.by !== undefined && g.by !== null && (!dated || !PERIODS.includes(g.by))) throw bad('날짜 칸만 달 · 분기 · 해로 묶을 수 있어요.', 'Only date columns can be grouped by period.')
    if (f.column.kind === 'file' || f.column.kind === 'longtext') throw bad(`「${f.column.label}」(으)로는 묶을 수 없어요.`, `"${f.column.label}" can't be grouped by.`)
    return { ...f, ...(dated ? { by: g.by || 'month' } : {}) }
  })
  const where = list(raw.where, LIMITS.where, 'filters').map((x) => {
    only(x, ['path', 'column', 'op', 'value'], 'where')
    const f = find(x)
    if (!WHERE.includes(x.op)) throw bad(`모르는 거르기예요: ${String(x.op).slice(0, 30)}`, `Unknown filter: ${String(x.op).slice(0, 30)}`)
    const dated = ['date', 'datetime'].includes(f.column.kind)
    if (['empty', 'filled'].includes(x.op)) return { ...f, op: x.op }
    if (['this_month', 'this_year'].includes(x.op)) { if (!dated) throw bad('기간은 날짜 칸에서만 고를 수 있어요.', 'A period needs a date column.'); return { ...f, op: x.op } }
    if (x.op === 'last_days') { const n = Number(x.value); if (!dated || !Number.isInteger(n) || n < 1 || n > 3660) throw bad('기간은 1일에서 3,660일까지예요.', 'The period is 1 to 3,660 days.'); return { ...f, op: x.op, value: n } }
    if (x.op === 'contains') { if (!isText(f.column.kind)) throw bad(`「${f.column.label}」은(는) 글로 찾을 수 있는 칸이 아니에요.`, `"${f.column.label}" isn't text.`); return { ...f, op: x.op, value: String(x.value ?? '').slice(0, 200) } }
    const values = (Array.isArray(x.value) ? x.value : [x.value]).slice(0, 50).map((v) => {
      const got = valueOf(f.column.kind === 'choice' ? f.column : f.column, v)
      if (!got.ok || got.value === null) throw bad(`「${f.column.label}」에 없는 값이에요: ${String(v).slice(0, 40)}`, `"${f.column.label}" has no such value: ${String(v).slice(0, 40)}`)
      return got.value
    })
    if (!values.length || (values.length > 1 && !['is', 'is_not'].includes(x.op))) throw bad('거를 값을 적어 주세요.', 'Give the value to filter by.')
    if (['gt', 'gte', 'lt', 'lte'].includes(x.op) && !(isNumeric(f.column.kind) || dated)) throw bad(`「${f.column.label}」은(는) 크기를 견줄 수 있는 칸이 아니에요.`, `"${f.column.label}" can't be compared by size.`)
    return { ...f, op: x.op, value: values }
  })
  // an amount in more than one currency is never added up as one: its currency becomes a group of its own
  const money = measures.filter((m) => m.column?.currency_by && ['sum', 'avg', 'min', 'max'].includes(m.op))
  let currency = null
  if (money.length) {
    const c = columnOf(money[0].table, money[0].column.currency_by)
    if (money.some((m) => m.column.currency_by !== money[0].column.currency_by || m.table !== money[0].table)) throw bad('통화를 적는 칸이 다른 금액은 한 번에 볼 수 없어요. 나누어 물어봐 주세요.', 'Amounts whose currencies are kept in different columns are asked one at a time.')
    if (c && !group.some((g) => g.column === c && g.path.join() === money[0].path.join()) && !where.some((x) => x.column === c && x.op === 'is' && x.value.length === 1)) currency = { ...money[0], column: c }
  }
  const o = raw.order && typeof raw.order === 'object' ? raw.order : {}
  if (raw.order) only(raw.order, ['by', 'dir'], 'order')
  const by = Number.isInteger(o.by) && o.by >= 0 && o.by < measures.length ? o.by : o.by === 'group' ? 'group' : null
  const dated = group.some((g) => g.by)
  return { table: t, measures, group, where, currency, order: { by: by ?? (dated ? 'group' : 0), dir: o.dir === 'asc' ? 'asc' : o.dir === 'desc' ? 'desc' : dated ? 'asc' : 'desc' }, limit: Math.min(LIMITS.show, Math.max(1, Math.floor(Number(raw.limit) || 50))), chart: ['number', 'bar', 'line', 'table'].includes(raw.chart) ? raw.chart : null }
}
// the same plan by ids, as it is kept
export const keep = (p) => ({
  table: p.table.id, measures: p.measures.map((m) => ({ op: m.op, ...(m.path?.length ? { path: m.path } : {}), ...(m.column ? { column: m.column.id } : {}), ...(m.to ? { to: m.to.id } : {}), ...(m.label ? { label: String(m.label).slice(0, 60) } : {}) })),
  ...(p.group.length ? { group: p.group.map((g) => ({ ...(g.path.length ? { path: g.path } : {}), column: g.column.id, ...(g.by ? { by: g.by } : {}) })) } : {}),
  ...(p.where.length ? { where: p.where.map((x) => ({ ...(x.path.length ? { path: x.path } : {}), column: x.column.id, op: x.op, ...(x.value !== undefined ? { value: x.value } : {}) })) } : {}), order: p.order, limit: p.limit, ...(p.chart ? { chart: p.chart } : {}),
})
const parts = (p) => [...p.measures.filter((m) => m.column), ...p.group, ...p.where, ...(p.currency ? [p.currency] : [])]
export const tablesOf = (p) => [...new Set([p.table.id, ...parts(p).flatMap((x) => x.steps.map((s) => s.ref.table))])]

// ---------- SQL ----------
// sees: Map(table id → access.over()). Every table on the way must be open to the person; of one they see only their own cases in, only those rows count
export function compile(conn, cat, p, w, sees) {
  const params = [], joins = [], aliases = new Map([['', 's']]), conds = []
  const limitTo = (t, alias) => { const m = sees.get(t.id); if (!m || m.sees === 'none') throw AC.denied(t.label); return m.sees === 'case' ? AC.mineSql(conn, t, w, alias, params) : null }
  const first = limitTo(p.table, 's'); if (first) conds.push(first)
  const alias = (x) => {
    let key = '', a = 's'
    for (const c of x.steps) {
      const next = key ? `${key}.${c.id}` : c.id
      if (!aliases.has(next)) {
        const to = tableOf(cat, c.ref.table), n = `j${aliases.size}`, lim = limitTo(to, n)
        joins.push(`left join ${at(cat, to)} ${n} on ${n}.${quoted(c.ref.on)} = ${a}.${quoted(c.name)}${lim ? ` and ${lim}` : ''}`); aliases.set(next, n)
      }
      a = aliases.get(next); key = next
    }
    return a
  }
  const secret = parts(p).filter((x) => { const m = sees.get(x.table.id); return (x.column.sensitive || x.to?.sensitive || x.steps.some((c) => c.sensitive)) && !m?.open })
  // what is hidden must not be found by asking: no filter, no group by a sensitive column, and no filter at all beside a sensitive number
  // (nor a sensitive number of the rows it points to: three rows here may all point to the same one there)
  // (nor the largest or smallest: that is one person's value, however many rows it was found among)
  if (secret.some((x) => x.steps.length || ['min', 'max'].includes(x.op) || p.where.includes(x) || p.group.includes(x) || x === p.currency) || (secret.length && p.where.length)) throw err(403, L('민감한 칸이 들어 있어서 이렇게는 볼 수 없어요. 관리하는 사람에게 물어봐 주세요.', "This includes a sensitive column, so it can't be shown this way. Ask its managers."), 'sensitive')
  for (const x of parts(p)) for (const c of x.steps) if (c.sensitive && !sees.get(p.table.id)?.open) throw err(403, L('민감한 칸이 들어 있어서 이렇게는 볼 수 없어요. 관리하는 사람에게 물어봐 주세요.', "This includes a sensitive column, so it can't be shown this way. Ask its managers."), 'sensitive')
  const time = (c, x) => (c.kind === 'datetime' ? `(${x}${c.type === 'timestamp without time zone' ? '' : " at time zone 'Asia/Seoul'"})` : `${x}::timestamp`)
  const add = (v) => { params.push(v); return params.length }
  for (const f of p.where) {
    const a = alias(f), x = `${a}.${quoted(f.column.name)}`, c = f.column, local = time(c, x)
    if (f.op === 'empty') conds.push(isText(c.kind) ? `nullif(btrim(${x}), '') is null` : `${x} is null`)
    else if (f.op === 'filled') conds.push(isText(c.kind) ? `nullif(btrim(${x}), '') is not null` : `${x} is not null`)
    else if (f.op === 'this_month' || f.op === 'this_year') { const u = f.op === 'this_month' ? 'month' : 'year'; conds.push(`date_trunc('${u}', ${local}) = date_trunc('${u}', now() at time zone 'Asia/Seoul')`) } else if (f.op === 'last_days') conds.push(`${local} >= date_trunc('day', now() at time zone 'Asia/Seoul') - make_interval(days => $${add(f.value - 1)}::int) and ${local} < date_trunc('day', now() at time zone 'Asia/Seoul') + interval '1 day'`)
    else if (f.op === 'contains') conds.push(`${x} ilike $${add(`%${f.value.replace(/[\\%_]/g, '\\$&')}%`)}`)
    else if (f.op === 'is') conds.push(`(${f.value.map((v) => `${x} = ${cast(c, add(v))}`).join(' or ')})`)
    else if (f.op === 'is_not') conds.push(`(${x} is null or (${f.value.map((v) => `${x} <> ${cast(c, add(v))}`).join(' and ')}))`)
    else conds.push(`${x} ${{ gt: '>', gte: '>=', lt: '<', lte: '<=' }[f.op]} ${cast(c, add(f.value[0]))}`)
  }
  const FORMAT = { day: 'YYYY-MM-DD', week: 'YYYY-MM-DD', month: 'YYYY-MM', quarter: 'YYYY-"Q"Q', year: 'YYYY' }
  const keys = [...p.group, ...(p.currency ? [p.currency] : [])].map((g) => { const a = alias(g), x = `${a}.${quoted(g.column.name)}`; return g.by ? `to_char(date_trunc('${g.by}', ${time(g.column, x)}), '${FORMAT[g.by]}')` : g.column.kind === 'choice' || isText(g.column.kind) ? `nullif(btrim(${x}), '')` : `${show(g.column, `${a}.`)}::text` })
  // how many rows had a value to count, and how many of those are not this person's own: what a sensitive number is judged by (stats.js)
  const own_ = conn.kind === 'outside' ? 'false' : secret.length ? AC.mineSql(conn, p.table, w, 's', params) : null, theirs = (m, i, valued) => (secret.includes(m) ? `, count(*) filter (where ${valued} and not (${own_}))::int as o${i}` : '')
  const cols = p.measures.map((m, i) => {
    if (m.op === 'count') return `count(*)::text as v${i}, count(*)::int as n${i}`
    const a = alias(m), x = `${a}.${quoted(m.column.name)}`
    if (m.op === 'duration') { const from = time(m.column, x), to = time(m.to, `${a}.${quoted(m.to.name)}`); return `round(avg(extract(epoch from (${to} - ${from})) / 3600) filter (where ${to} >= ${from}), 1)::text as v${i}, count(*) filter (where ${to} >= ${from})::int as n${i}${theirs(m, i, `${to} >= ${from}`)}` }
    const v = isNumeric(m.column.kind) ? (m.op === 'avg' ? `round(avg(${x}::numeric), 2)` : `${m.op}(${x}::numeric)`) : show({ ...m.column, name: m.column.name }, '').replace(quoted(m.column.name), `${m.op}(${x})`)
    return `${v}::text as v${i}, count(${x})::int as n${i}${theirs(m, i, `${x} is not null`)}`
  })
  const sql = `select ${keys.map((k, i) => `${k} as k${i}, `).join('')}${cols.join(', ')}, count(*)::int as n from ${at(cat, p.table)} s ${joins.join(' ')} ${conds.length ? `where ${conds.join(' and ')}` : ''}${keys.length ? ` group by ${keys.map((_, i) => i + 1).join(', ')}` : ''} limit ${LIMITS.rows + 1}`
  return { sql, params, secret: p.measures.map((m, i) => (secret.includes(m) ? i : -1)).filter((i) => i >= 0) }
}

// ---------- what was counted, in plain words: made from the plan, never by the model ----------
export function explain(cat, p) {
  const name = (x) => (x.steps.length ? `${tableOf(cat, x.steps.at(-1).ref.table).label}의 ${x.column.label}` : x.column.label)
  const en = (x) => (x.steps.length ? `${tableOf(cat, x.steps.at(-1).ref.table).label}'s ${x.column.label}` : x.column.label)
  const PER = { day: ['날', 'day'], week: ['주', 'week'], month: ['달', 'month'], quarter: ['분기', 'quarter'], year: ['해', 'year'] }
  const M = { sum: ['합계', 'total'], avg: ['평균', 'average'], min: ['가장 작은 값', 'lowest'], max: ['가장 큰 값', 'highest'] }
  const m = p.measures.map((x) => (x.op === 'count' ? [`${p.table.label} 수`, `number of ${p.table.label}`] : x.op === 'duration' ? [`${name(x)}부터 ${x.to.label}까지 걸린 시간의 평균`, `average time from ${en(x)} to ${x.to.label}`] : [`${name(x)}의 ${M[x.op][0]}`, `${M[x.op][1]} ${en(x)}`]))
  const g = p.group.map((x) => (x.by ? [`${name(x)}의 ${PER[x.by][0]}마다`, `${PER[x.by][1]} of ${en(x)}`] : [`${name(x)}별`, en(x)]))
  const val = (x) => (Array.isArray(x.value) ? x.value.map((v) => (x.column.kind === 'choice' ? x.column.choices.find((c) => c.value === v)?.label || v : v === true ? L('예', 'yes') : v === false ? L('아니오', 'no') : x.column.kind === 'ref' || x.column.kind === 'person' ? L('고른 것', 'the one picked') : v)).join(', ') : x.value)
  const W = { is: ['이(가) {v}', 'is {v}'], is_not: ['이(가) {v} 아님', 'is not {v}'], contains: ['에 「{v}」이(가) 들어 있음', 'contains "{v}"'], gt: ['이(가) {v} 초과', 'over {v}'], gte: ['이(가) {v} 이상', 'at least {v}'], lt: ['이(가) {v} 미만', 'under {v}'], lte: ['이(가) {v} 이하', 'at most {v}'], empty: ['이(가) 비어 있음', 'is empty'], filled: ['이(가) 적혀 있음', 'is filled in'], last_days: ['이(가) 최근 {v}일', 'in the last {v} days'], this_month: ['이(가) 이번 달', 'this month'], this_year: ['이(가) 올해', 'this year'] }
  const f = p.where.map((x) => [`${name(x)}${W[x.op][0].replace('{v}', val(x))}`, `${en(x)} ${W[x.op][1].replace('{v}', val(x))}`])
  const cur = p.currency ? ['통화마다 따로 셌어요. ', 'Counted separately for each currency. '] : ['', '']
  return L(`「${p.table.label}」에서 ${g.length ? `${g.map((x) => x[0]).join(' · ')} ` : ''}${m.map((x) => x[0]).join(' · ')}을(를) 셌어요.${f.length ? ` 조건: ${f.map((x) => x[0]).join(', ')}.` : ''} ${cur[0]}`.trim(),
    `${m.map((x) => x[1]).join(', ')}${g.length ? ` by ${g.map((x) => x[1]).join(' and ')}` : ''}, from "${p.table.label}".${f.length ? ` Only where ${f.map((x) => x[1]).join(', ')}.` : ''} ${cur[1]}`.trim())
}
export function titleFor(cat, p) {
  const M = { sum: ['합계', 'Total'], avg: ['평균', 'Average'], min: ['최소', 'Lowest'], max: ['최대', 'Highest'] }
  const g = p.group.map((x) => (x.column.id === titleOf(x.table)?.id ? x.table.label : x.column.label)), m = p.measures[0]
  const what = m.op === 'count' ? [`${p.table.label} 수`, `Number of ${p.table.label}`] : m.op === 'duration' ? [`${m.column.label}에서 ${m.to.label}까지`, `${m.column.label} to ${m.to.label}`] : [`${m.column.label} ${M[m.op][0]}`, `${M[m.op][1]} ${m.column.label}`]
  return L(`${g.length ? `${g.join(' · ')}별 ` : ''}${what[0]}`, `${what[1]}${g.length ? ` by ${g.join(', ')}` : ''}`)
}
export { own }

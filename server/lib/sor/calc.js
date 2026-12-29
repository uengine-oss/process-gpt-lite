// 회사 자료 — 정해진 연산 여섯(design D13 · D14, DG-21). 모델은 식만 내고 셈은 DB 가 한다. DB 를 모르는 순수 함수만 있다.
//   {op: add|sub|mul|div, of: [식, 식]} · {op: band, of: 식, edges} · {op: days, of: [시작, 끝]} · {op: part, of: 식, unit} · {op: map, of: 식, to} · {op: compare, of: [식, 식], is} · {op: first, of: [식, …]}
//   잎은 {path?, column, currency?} · {value} · {today: true}
//   checkCalc(raw, find) → 마디 · calcSql(마디, colSql, add) → SQL · calcText(마디, nameOf) → [ko, en] · keepCalc(마디) → 저장하는 식
// 마디의 currency_by 는 통화를 적는 칸이고 currency_at 은 그 칸이 있는 자리(find 의 결과)다. 금액을 선으로 나누거나 수와 견준 것(고르기 · 예/아니오)에도
// 남는다: 통화마다 따로 세지 않으면 「100만 아래」에 원과 달러가 섞인다.
import { L } from './say.js'
import { josa, ro, iga, eulReul } from '../josa.js'
import { err, KINDS, isNumeric, numberOf, valueOf } from './types.js'

export const LIMITS = { ops: 12, depth: 3, of: 10, edges: 30 }
// what a model may say is missing when no operation does what was asked: only the kind is kept, never the question
export const NEEDS = ['median', 'percentile', 'running_total', 'rank', 'share', 'growth', 'cross_row', 'date_shift', 'business_days', 'text_split', 'unit_convert', 'currency_convert', 'forecast', 'other']

const bad = (ko, en) => err(422, L(ko, en), 'query')
const shape = () => bad('계산식의 꼴이 올바르지 않아요.', 'The calculation is not in a valid form.')
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const only = (o, keys) => { for (const k of Object.keys(o)) if (!keys.includes(k)) throw bad(`계산식에 모르는 말이 있어요: ${k.slice(0, 40)}`, `The calculation has something unknown: ${k.slice(0, 40)}`) }

const OPS = { add: ['of'], sub: ['of'], mul: ['of'], div: ['of'], band: ['of', 'edges'], days: ['of'], part: ['of', 'unit'], map: ['of', 'to'], compare: ['of', 'is'], first: ['of'] }
const IS = ['gt', 'gte', 'lt', 'lte', 'eq']
const PARTS = {
  weekday: [['월', 'Mon'], ['화', 'Tues'], ['수', 'Wednes'], ['목', 'Thurs'], ['금', 'Fri'], ['토', 'Satur'], ['일', 'Sun']].map(([ko, en], i) => [String(i + 1), `${ko}요일`, `${en}day`]),
  month: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((en, i) => [String(i + 1).padStart(2, '0'), `${i + 1}월`, en]),
  quarter: [1, 2, 3, 4].map((n) => [String(n), `${n}분기`, `Q${n}`]),
  year: [], // (any year)
}
const PART_NAME = { weekday: ['요일', 'day of the week'], month: ['월', 'month'], quarter: ['분기', 'quarter'], year: ['연도', 'year'] }
const OTHER = ['나머지', 'Other'], OTHERS = [...OTHER, '그 밖'] // (what the rest is called, and what a plan may call it)
const BIG = 1e100 // no number past this is reckoned with: the database's own decimals run out, and that would be an error

// ---------- kinds and units ----------
const TEXT = ['text', 'longtext', 'email', 'phone']
const family = (kind) => (TEXT.includes(kind) ? 'text' : kind === 'datetime' ? 'date' : kind)
const fixed = (n) => n.op === 'value' || (!!n.of && n.of.every(fixed)) // a number written in the calculation itself
// one currency written more than one way (a column's unit is what a person typed)
const CURRENCY = { 원: 'KRW', '₩': 'KRW', 달러: 'USD', $: 'USD', 유로: 'EUR', '€': 'EUR', 엔: 'JPY', 위안: 'CNY' }
const currency = (unit) => { const u = String(unit || '').trim(); return CURRENCY[u] || u.toUpperCase() }
const purse = (n) => (n.currency_by ? JSON.stringify([n.currency_at.table?.id, n.currency_at.path || [], n.currency_by]) : currency(n.unit))
// amounts that go into one calculation are in one currency → what the result says of it
function oneCurrency(nodes) {
  const all = nodes.filter((n) => n.kind === 'money' || n.currency_by)
  if (new Set(all.map(purse)).size > 1) throw all.every((n) => n.currency_by) ? bad('통화를 적는 칸이 다른 금액은 함께 계산할 수 없어요.', "Amounts whose currencies are kept in different columns can't be calculated together.") : bad('통화가 다른 금액은 함께 계산할 수 없어요.', "Amounts in different currencies can't be calculated together.")
  const n = all[0]
  return !n ? {} : n.currency_by ? { currency_by: n.currency_by, currency_at: n.currency_at } : n.unit ? { unit: n.unit } : {}
}
// (a choice or a yes/no made from amounts: no unit of its own, but still one per currency)
const carried = (nodes) => oneCurrency(nodes.filter((n) => n.currency_by))
const sameUnit = (nodes) => { const u = new Set(nodes.filter((n) => !fixed(n)).map((n) => n.unit)); return u.size === 1 && [...u][0] ? { unit: [...u][0] } : {} }
// the choices of several columns as one list: the same value must mean the same thing
function joined(nodes) {
  const by = new Map()
  for (const n of nodes) if (n.op !== 'value') for (const c of n.choices || []) { if (by.has(c.value) && by.get(c.value).label !== c.label) throw bad('보기의 뜻이 서로 다른 칸은 함께 계산할 수 없어요.', "Columns whose choices mean different things can't be calculated together."); by.set(c.value, c) }
  return [...by.values()]
}

// ---------- what a model wrote → a calculation that can be done ----------
export function checkCalc(raw, find) {
  let ops = 0
  const read = (o, depth) => {
    if (!isObj(o)) throw shape()
    if (o.op === undefined) return leaf(o, find)
    if (!Object.hasOwn(OPS, o.op)) throw bad(`모르는 계산이에요: ${String(o.op).slice(0, 30)}`, `Unknown calculation: ${String(o.op).slice(0, 30)}`)
    only(o, ['op', ...OPS[o.op]])
    if (++ops > LIMITS.ops) throw bad(`한 계산에 연산은 ${LIMITS.ops}개까지예요.`, `A calculation takes up to ${LIMITS.ops} operations.`)
    if (depth > LIMITS.depth) throw bad(`계산은 ${LIMITS.depth}겹까지만 겹칠 수 있어요.`, `Calculations can be nested ${LIMITS.depth} deep.`)
    const one = ['band', 'part', 'map'].includes(o.op), list = one && !Array.isArray(o.of) ? [o.of] : o.of
    if (!Array.isArray(list) || (one ? list.length !== 1 : o.op === 'first' ? list.length < 2 || list.length > LIMITS.of : list.length !== 2)) throw shape()
    const of = list.map((x) => read(x, depth + 1))
    // to look for a word in a text is not to know what it says: a text is only ever put in the place of an empty one
    if (o.op !== 'first' && of.some((n) => n.op !== 'value' && family(n.kind) === 'text')) throw bad('글이 적힌 칸은 「비었으면 다음 칸」 말고는 계산에 쓸 수 없어요.', "A text column can't be calculated with, except to stand in for an empty one.")
    const made = MAKE[o.op](of, o)
    return { op: o.op, of: made.of || of, ...made, leaves: of.flatMap((n) => n.leaves) }
  }
  const n = read(raw, 1)
  if (!n.of) throw bad('계산이 없는 식이에요. 칸을 그대로 쓰려면 column 으로 적어 주세요.', 'There is nothing to calculate. Use column for a column as it is.')
  if (!n.leaves.length) throw bad('계산에 칸이 하나는 있어야 해요.', 'A calculation needs at least one column.')
  return n
}
function leaf(o, find) {
  if (Object.hasOwn(o, 'today')) { only(o, ['today']); if (o.today !== true) throw shape(); return { op: 'today', kind: 'date', leaves: [] } }
  if (Object.hasOwn(o, 'value')) {
    only(o, ['value'])
    if (!(typeof o.value === 'number' && Number.isFinite(o.value)) && !(typeof o.value === 'string' && o.value.trim() && !o.value.includes('\0') && o.value.length <= 200)) throw bad('계산에 쓰는 값은 수나 글이어야 해요.', 'A value in a calculation is a number or a text.')
    return { op: 'value', value: o.value, kind: typeof o.value === 'number' ? 'number' : 'text', leaves: [] }
  }
  // (kind: what a step's column was when the calculation was kept)
  only(o, ['path', 'column', 'kind', 'currency'])
  if (typeof o.column !== 'string' || !o.column || (o.kind !== undefined && !Object.hasOwn(KINDS, o.kind))) throw shape()
  const at = find({ ...(o.path !== undefined && o.path !== null ? { path: o.path } : {}), column: o.column, ...(o.kind ? { kind: o.kind } : {}), ...(o.currency ? { currency: o.currency } : {}) }), c = at.column
  if (!isNumeric(c.kind) && !TEXT.includes(c.kind) && !['date', 'datetime', 'choice', 'checkbox'].includes(c.kind)) throw bad(`「${c.label}」은(는) 계산에 쓸 수 있는 칸이 아니에요.`, `"${c.label}" can't be calculated with.`)
  return { op: 'col', at, kind: c.kind, ...(c.kind === 'money' && c.currency_by ? { currency_by: c.currency_by, currency_at: at } : c.unit ? { unit: c.unit } : {}), ...(c.kind === 'choice' ? { choices: c.choices || [] } : {}), leaves: [at] }
}
const mismatch = (nodes) => bad(`종류가 맞지 않아 계산할 수 없어요: ${kindsOf(nodes, 'ko')}`, `These kinds can't be calculated together: ${kindsOf(nodes, 'en')}`)
const kindsOf = (nodes, l) => nodes.map((n) => (n.op === 'col' ? `${n.at.column.label}(${KINDS[n.kind][l]})` : KINDS[n.kind][l])).join(' · ')

// a value written in the calculation, read as the column beside it takes it
function as(n, beside) {
  if (n.op !== 'value') return n
  const f = family(beside.kind), v = n.value
  const got = (value, kind) => ({ ...n, value, kind })
  if (isNumeric(f)) { const x = numberOf(v); if (x !== null && String(x).length <= 60 && Math.abs(Number(x)) < BIG) return got(x, 'number') }
  if (f === 'date' && typeof v === 'string') {
    const day = valueOf({ kind: 'date' }, v), time = valueOf({ kind: 'datetime' }, v)
    // (a day beside a time is met as a day: "by the 5th" takes in all of the 5th)
    if (/[T:]/.test(v) ? time.ok : day.ok) return /[T:]/.test(v) ? got(time.value, 'datetime') : got(day.value, 'date')
  }
  if (f === 'choice') { const c = pick(beside, v); if (c) return got(c, 'choice') }
  if (f === 'text') return got(String(v).trim(), 'text')
  throw bad(`계산에 쓸 수 없는 값이에요: ${String(v).slice(0, 40)}`, `This value can't be used here: ${String(v).slice(0, 40)}`)
}
const pick = (n, v) => {
  const s = String(v).trim(), all = n.choices || []
  return (all.find((c) => c.value === s) || all.find((c) => c.label === s) || (n.op === 'part' && /^\d$/.test(s) && all.find((c) => c.value === s.padStart(2, '0'))) || (all.length ? null : { value: s }))?.value ?? null
}
// both sides of one kind, the values among them read by the column beside them
const paired = (of) => { const lead = of.find((n) => n.op !== 'value') || { kind: 'number' }, all = of.map((n) => as(n, lead)); if (new Set(all.filter((n) => !(isNumeric(lead.kind) && fixed(n))).map((n) => family(n.kind))).size > 1) throw mismatch(all); return all }
const numbers = (of) => { const all = of.map((n) => as(n, { kind: 'number' })); if (!all.every((n) => isNumeric(n.kind))) throw mismatch(all); return all }
const isMoney = (n) => n.kind === 'money'
const anyMoney = (of) => of.some(isMoney)
const sum = (raw) => {
  const of = numbers(raw)
  if (!anyMoney(of)) return { of, kind: 'number', ...sameUnit(of) }
  if (of.some((n) => !isMoney(n) && !fixed(n))) throw mismatch(of) // an amount and a count
  return { of, kind: 'money', ...oneCurrency(of) }
}
// A number times or by a plain one: the same thing scaled, or told in another unit (days × 24)? Which, can't be seen from the calculation, so its unit is
// no longer said. An amount stays an amount (a tenth of it, half of it) — but not one told in thousands or millions: 500 would be read as 500 won
// (by 1,000, 10,000, … or times 0.0001: a tenth of a percent, × 0.001, is a fee)
const inBig = (n, op) => { if (n.op !== 'value') return false; const x = Math.abs(op === 'mul' ? 1 / n.value : n.value), p = Math.round(Math.log10(x)); return p >= (op === 'mul' ? 4 : 3) && Math.abs(x / 10 ** p - 1) < 1e-9 }
const scaled = (of, op) => { if ((op === 'div' ? of.slice(1) : of).some((n) => inBig(n, op))) throw bad('금액의 단위를 바꾸는 계산은 하지 않아요. 나누지 않고 적힌 단위 그대로 세어 주세요.', "Amounts aren't changed into another unit. Count them in the unit they are written in.") }
const numbered = (names) => { const w = String(names.length - 1).length; return names.map((label, i) => ({ value: String(i).padStart(w, '0'), label })) }

const MAKE = {
  add: sum,
  sub: sum,
  mul(raw) {
    const of = numbers(raw)
    if (of.every(isMoney)) throw bad('금액끼리는 곱할 수 없어요.', "Two amounts can't be multiplied.")
    if (anyMoney(of)) { scaled(of, 'mul'); return { of, kind: 'money', ...oneCurrency(of) } }
    return { of, kind: 'number' }
  },
  div(raw) {
    const of = numbers(raw), [a, b] = of
    if (isMoney(b)) { if (!isMoney(a)) throw bad('수를 금액으로 나눌 수 없어요.', "A number can't be divided by an amount."); oneCurrency(of); return { of, kind: 'number' } }
    if (isMoney(a)) scaled(of, 'div')
    return { of, kind: a.kind, ...(isMoney(a) ? oneCurrency([a]) : {}) }
  },
  band(raw, o) {
    const of = numbers(raw)
    const edges = Array.isArray(o.edges) ? o.edges.map(numberOf0) : []
    if (!edges.length || edges.length > LIMITS.edges || edges.some((x) => x === null || Math.abs(Number(x)) >= 1e15)) throw bad(`구간을 나눌 수를 1개에서 ${LIMITS.edges}개까지 적어 주세요.`, `Give 1 to ${LIMITS.edges} numbers to split by.`)
    edges.sort((a, b) => a - b)
    if (edges.some((x, i) => i && Number(x) === Number(edges[i - 1]))) throw bad('구간을 나눌 수가 겹쳐요.', 'The numbers to split by repeat.')
    return { of, kind: 'choice', edges, choices: numbered(bandNames(of[0], edges).map(([ko, en]) => L(ko, en))), ...carried(of) }
  },
  days(raw) {
    const of = raw.map((n) => as(n, { kind: 'date' }))
    if (!of.every((n) => family(n.kind) === 'date')) throw mismatch(of)
    return { of, kind: 'number', unit: L('일', 'days') }
  },
  part(raw, o) {
    const of = raw.map((n) => as(n, { kind: 'date' }))
    if (family(of[0].kind) !== 'date') throw mismatch(of)
    if (!Object.hasOwn(PARTS, o.unit)) throw bad('날짜에서는 요일 · 달 · 분기 · 해를 볼 수 있어요.', 'A date gives its weekday, month, quarter or year.')
    return { of, kind: 'choice', by: o.unit, choices: PARTS[o.unit].map(([value, ko, en]) => ({ value, label: L(ko, en) })) }
  },
  map(raw, o) {
    const [n] = raw
    if (n.kind !== 'choice' || n.op === 'value') throw mismatch(raw)
    if (!isObj(o.to) || !Object.keys(o.to).length) throw bad('어느 보기를 무엇으로 묶을지 적어 주세요.', 'Say which choices go into which group.')
    const seen = new Set(), names = new Set(), order = new Map(n.choices.map((c, i) => [c.value, i]))
    const groups = Object.entries(o.to).map(([k, list]) => {
      const name = k.trim()
      if (!name || name.length > 60 || names.has(name) || !Array.isArray(list) || !list.length) throw bad('어느 보기를 무엇으로 묶을지 적어 주세요.', 'Say which choices go into which group.')
      names.add(name)
      return { name, from: list.map((v) => {
        const got = pick(n, v)
        if (got === null || !order.has(got)) throw bad(`그런 보기가 없어요: ${String(v).slice(0, 40)}`, `There is no such choice: ${String(v).slice(0, 40)}`)
        if (seen.has(got)) throw bad(`한 보기를 두 번 묶을 수 없어요: ${String(v).slice(0, 40)}`, `A choice goes into one group: ${String(v).slice(0, 40)}`)
        seen.add(got)
        return got
      }).sort((a, b) => order.get(a) - order.get(b)) }
    })
    // in the order of the choices themselves: a kept plan comes back with its names in another order (jsonb)
    groups.sort((a, b) => order.get(a.from[0]) - order.get(b.from[0]))
    const rest = groups.filter((g) => !OTHERS.includes(g.name)) // (a group called 「나머지」 is the one the rest goes to)
    return { of: raw, kind: 'choice', groups, choices: numbered([...rest.map((g) => g.name), L(...OTHER)]), ...carried(raw) }
  },
  compare(raw, o) {
    if (!IS.includes(o.is)) throw bad(`모르는 견주기예요: ${String(o.is).slice(0, 30)}`, `Unknown comparison: ${String(o.is).slice(0, 30)}`)
    const of = paired(raw), k = family(of[0].kind)
    if (k === 'text') throw mismatch(of)
    if (!isNumeric(k) && k !== 'date' && o.is !== 'eq') throw bad('고르기와 예/아니오는 같은지만 견줄 수 있어요.', 'Choices and yes/no can only be compared for being the same.')
    if (k === 'choice' && of.every((n) => n.op !== 'value')) { joined(of); if (of.every((n) => n.choices.length) && !of[0].choices.some((c) => of[1].choices.some((d) => d.value === c.value))) throw bad('같은 보기가 없는 칸끼리는 견줄 수 없어요.', "Columns with no choice in common can't be compared.") }
    if (anyMoney(of)) oneCurrency(of)
    // (two amounts of one row are in the same currency, whichever it is; an amount beside a plain number is not the same line in every currency)
    return { of, kind: 'checkbox', is: o.is, ...(of.every(isMoney) ? {} : carried(of)) }
  },
  first(raw) {
    if (raw.slice(0, -1).some((n) => n.op === 'today' || fixed(n))) throw bad('비지 않는 값은 맨 뒤에만 둘 수 있어요.', 'A value that is never empty can only come last.')
    const of = paired(raw), kinds = new Set(of.filter((n) => n.op !== 'value').map((n) => n.kind)), k = family(of[0].kind)
    if (isNumeric(k)) return { of, kind: k, ...(k === 'money' ? oneCurrency(of) : sameUnit(of)) }
    // (a day has no time to give: with one among them, all are taken as days)
    if (k === 'date') return { of, kind: of.every((n) => n.kind === 'datetime') ? 'datetime' : 'date' }
    if (k === 'choice') return { of, kind: k, choices: of.some((n) => n.op !== 'value' && !n.choices.length) ? [] : joined(of), ...carried(of) }
    return { of, kind: k !== 'text' ? k : kinds.size === 1 ? [...kinds][0] : kinds.has('longtext') ? 'longtext' : 'text', ...carried(of) }
  },
}
const numberOf0 = (v) => (typeof v === 'number' || typeof v === 'string' ? numberOf(v) : null)

// ---------- the same calculation as it is kept ----------
export function keepCalc(n) {
  if (n.op === 'value') return { value: n.value }
  if (n.op === 'today') return { today: true }
  if (n.op === 'col') return { ...(n.at.path?.length ? { path: n.at.path } : {}), column: n.at.column.id, ...(String(n.at.column.id).startsWith('@') ? { kind: n.at.column.kind } : {}), ...(n.at.currency ? { currency: n.at.currency } : {}) }
  const of = n.of.map(keepCalc)
  return { op: n.op, of: ['band', 'part', 'map'].includes(n.op) ? of[0] : of, ...(n.op === 'band' ? { edges: n.edges } : n.op === 'part' ? { unit: n.by } : n.op === 'map' ? { to: Object.fromEntries(n.groups.map((g) => [g.name, g.from])) } : n.op === 'compare' ? { is: n.is } : {}) }
}

// ---------- SQL ----------
// colSql(leaf): the leaf node ({op: 'col', at, kind, …}) as a value of its kind. Whatever cannot be reckoned is null, never an error, and
// every operand is written once (a step's value is dug out of a document each time it is named).
export function calcSql(n, colSql, add) {
  // outside these a number overflows and a day cannot be moved to another time zone; an endless date and NaN go with them.
  // (least() passes over a null, so a null too comes out as the upper end, and that is null)
  const within = (x, lo, hi) => `nullif(nullif(greatest(least(${x}, ${hi}), ${lo}), ${hi}), ${lo})`
  const sql = (m) => calcSql(m, colSql, add)
  const day = (m) => (m.kind === 'datetime' ? `(${sql(m)} at time zone 'Asia/Seoul')::date` : sql(m))
  const V = { number: 'numeric', money: 'numeric', date: 'date', datetime: 'timestamptz' }
  switch (n.op) {
    case 'value': return `$${add(String(n.value))}::${V[n.kind] || 'text'}`
    case 'today': return "(now() at time zone 'Asia/Seoul')::date"
    case 'col': {
      const x = `(${colSql(n)})`
      if (isNumeric(n.kind)) return within(`${x}::numeric`, '-1e100', '1e100')
      if (n.kind === 'date') return within(`${x}::date`, "date '0001-01-01 BC'", "date '10000-01-01'")
      if (n.kind === 'datetime') return within(`${x}::timestamptz`, "timestamptz '0001-01-01 00:00Z BC'", "timestamptz '10000-01-01 00:00Z'")
      return n.kind === 'checkbox' ? `${x}::boolean` : `nullif(btrim(${x}::text), '')`
    }
    case 'add': case 'sub': case 'mul': return `(${sql(n.of[0])} ${{ add: '+', sub: '-', mul: '*' }[n.op]} ${sql(n.of[1])})`
    case 'div': return `(${sql(n.of[0])} / nullif(${sql(n.of[1])}, 0))`
    // how many of the edges it has reached: a value on an edge is in the band above it
    case 'band': return `lpad(width_bucket(${sql(n.of[0])}, $${add(n.edges.map(String))}::numeric[])::text, ${n.choices[0].value.length}, '0')`
    case 'days': { const [a, b] = n.of.map(day); return `(${b} - ${a})::numeric` }
    case 'part': return `lpad(extract(${n.by === 'weekday' ? 'isodow' : n.by} from ${day(n.of[0])})::int::text, ${{ month: 2, year: 4 }[n.by] || 1}, '0')`
    case 'map': {
      // the place of the value among the choices → the group at that place. A null is found at the null put last; one found nowhere is 「나머지」
      const rest = n.choices.at(-1).value, to = n.groups.flatMap((g) => g.from.map((v) => [v, OTHERS.includes(g.name) ? rest : n.choices.find((c) => c.label === g.name).value]))
      const x = sql(n.of[0])
      return `($${add([...to.map((p) => p[1]), null, rest])}::text[])[coalesce(array_position($${add([...to.map((p) => p[0]), null])}::text[], ${x}), ${to.length + 2})]`
    }
    case 'compare': {
      const days = n.of.some((m) => m.kind === 'date'), [a, b] = n.of.map(days ? day : sql)
      return `(${a} ${{ gt: '>', gte: '>=', lt: '<', lte: '<=', eq: '=' }[n.is]} ${b})`
    }
    case 'first': return `coalesce(${n.of.map(n.kind === 'date' ? day : sql).join(', ')})`
  }
  throw shape()
}

// ---------- how it was calculated, in words: made from the calculation, never by the model ----------
const grouped = (v) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 }).format(v)
const DAYS = ['일', 'days']
const unitNames = (n) => (n.kind === 'money' ? (currency(n.unit) === 'KRW' ? ['원', 'KRW'] : [n.unit || '', n.unit || '']) : DAYS.includes(n.unit) ? DAYS : [n.unit || '', n.unit || ''])
// 1,000,000 beside an amount in won → ['100만 원', '1,000,000 KRW']
function amount(v, beside) {
  const [ko, en] = unitNames(beside), g = grouped(v), x = Math.abs(Number(v)), won = beside.kind === 'money' && x >= 1e4 && x < 1e15 && x % 1e4 === 0
  const big = won ? [[Math.floor(x / 1e8), '억'], [(x % 1e8) / 1e4, '만']].filter(([k]) => k).map(([k, w]) => `${grouped(k)}${w}`).join(' ') : ''
  return [won ? `${Number(v) < 0 ? '-' : ''}${big}${ko ? ` ${ko}` : ''}` : `${g}${/^[A-Za-z]/.test(ko) ? ' ' : ''}${ko}`, `${g}${en ? ` ${en}` : ''}`]
}
// (the last one says its number too: on a chart it is read alone)
const bandNames = (of, edges) => { const at = edges.map((e) => amount(e, of)), [ko, en] = at.at(-1); return [...at.map(([k, e]) => [`${k} 미만`, `under ${e}`]), [`${ko} 이상`, `${en} or more`]] }
// a choice by its value, in both languages where this file named it
function choiceName(n, value) {
  const i = (n.choices || []).findIndex((c) => c.value === value)
  if (n.op === 'part' && i >= 0) return PARTS[n.by][i].slice(1)
  if (n.op === 'band' && i >= 0) return bandNames(n.of[0], n.edges)[i]
  if (n.op === 'map' && i === n.choices.length - 1) return OTHER
  if (n.op === 'first') { const m = n.of.find((x) => x.choices?.some((c) => c.value === value)); if (m) return choiceName(m, value) }
  const label = i >= 0 ? n.choices[i].label : value
  return [label, label]
}
function literalName(n, beside) {
  if (isNumeric(n.kind)) return amount(n.value, beside)
  if (n.kind === 'choice') return choiceName(beside, n.value)
  if (n.kind === 'datetime') { const s = new Date(new Date(n.value).getTime() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' '); return [s, s] }
  return [String(n.value), String(n.value)]
}
const wa = (w) => `${w}${josa(w, '과', '와')}`
export function calcText(n, nameOf, inside = false) {
  const plain = { kind: 'number' }, lead = n.of?.find((m) => m.op !== 'value') || plain, loose = ['mul', 'div'].includes(n.op)
  // (a plain number beside an amount is an amount, unless it multiplies or divides it)
  const both = (n.of || []).map((m) => (m.op === 'value' ? literalName(m, loose ? plain : lead) : calcText(m, nameOf, true))), ko = both.map((x) => x[0]), en = both.map((x) => x[1])
  const [a, b] = ko, [c, d] = en, wrap = (s) => (inside ? `(${s})` : s)
  switch (n.op) {
    case 'value': return literalName(n, plain)
    case 'today': return ['오늘', 'today']
    case 'col': return nameOf(n.at)
    case 'add': return [`${a}에 ${eulReul(b)} 더한 값`, wrap(`${c} plus ${d}`)]
    case 'sub': return [`${a}에서 ${eulReul(b)} 뺀 값`, wrap(`${c} minus ${d}`)]
    case 'mul': return [`${a}에 ${eulReul(b)} 곱한 값`, wrap(`${c} times ${d}`)]
    case 'div': return [`${eulReul(a)} ${b}${ro(b)} 나눈 값`, wrap(`${c} divided by ${d}`)]
    case 'days': return [`${a}부터 ${b}까지 지난 날수`, `days from ${c} to ${d}`]
    case 'part': return [`${a}의 ${PART_NAME[n.by][0]}`, `${PART_NAME[n.by][1]} of ${c}`]
    case 'band': { const names = bandNames(n.of[0], n.edges), list = names.map((x) => x[0]).join(' · '); return [`${eulReul(a)} ${list}${ro(list)} 나눈 구간`, wrap(`${c} split into ${names.map((x) => x[1]).join(' · ')}`)] }
    case 'map': {
      const g = n.groups.map((x) => { const names = x.from.map((v) => choiceName(n.of[0], v)), k = names.map((y) => y[0]).join(' · '); return [`${eulReul(k)} ${x.name}${ro(x.name)}`, `${names.map((y) => y[1]).join(' · ')} as ${x.name}`] })
      // (a column's choices say which column they are of; those of a calculation do not)
      return [`${n.of[0].op === 'col' ? '' : `${a}에서 `}${g.map((x) => x[0]).join(', ')} 묶은 것`, wrap(`${n.of[0].op === 'col' ? '' : `${c}: `}${g.map((x) => x[1]).join(', ')}`)]
    }
    case 'first': return [`${a}(비었으면 ${ko.slice(1).join(', 그것도 비었으면 ')})`, `${c} (or ${en.slice(1).join(', or ')} if empty)`]
    case 'compare': {
      if (family(n.of[0].kind) === 'date') return [`${iga(a)} ${{ gt: `${b}보다 뒤에 오는지`, gte: `${wa(b)} 같은 날이거나 뒤에 오는지`, lt: `${b}보다 앞에 오는지`, lte: `${wa(b)} 같은 날이거나 앞에 오는지`, eq: `${wa(b)} 같은지` }[n.is]}`, `whether ${c} is ${{ gt: 'after', gte: 'on or after', lt: 'before', lte: 'on or before', eq: 'the same as' }[n.is]} ${d}`]
      return [`${iga(a)} ${{ gt: `${b}보다 큰지`, gte: `${b}보다 크거나 같은지`, lt: `${b}보다 작은지`, lte: `${b}보다 작거나 같은지`, eq: `${wa(b)} 같은지` }[n.is]}`, `whether ${c} is ${{ gt: 'over', gte: 'at least', lt: 'under', lte: 'at most', eq: 'the same as' }[n.is]} ${d}`]
    }
  }
  throw shape()
}

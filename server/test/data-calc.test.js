// 정해진 연산 여섯(DG-21, design D13 · D14): 계산식의 검사 · 계산한 법의 말 · 저장했다가 다시 읽기. DB 없이.
//   cd server && node --test test/data-calc.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { withLang } from '../lib/lang.js'
import { find, nameOf, col, val, op, today } from './fixtures/calc.mjs'
const C = await import('../lib/sor/calc.js')

const check = (raw) => C.checkCalc(raw, find)
const no = (raw, says) => assert.throws(() => check(raw), (e) => { assert.equal(e.status, 422, e.stack); assert.equal(e.code, 'query'); if (says) assert.match(e.message, says); return true }, JSON.stringify(raw))
const band = (c, edges = [1]) => op('band', col(c), { edges })

test('종류와 단위: 금액 · 수 · 고르기 · 예/아니오', () => {
  const is = (raw, kind, unit) => { const n = check(raw); assert.equal(n.kind, kind, JSON.stringify(raw)); assert.equal(n.unit, unit, JSON.stringify(raw)); return n }
  is(op('sub', [col('quote'), col('real')]), 'money', '원') // 원 and KRW are the same
  is(op('add', [col('quote'), val(1000)]), 'money', '원')
  is(op('mul', [col('quote'), col('count')]), 'money', '원')
  is(op('mul', [val(2), col('quote')]), 'money', '원')
  is(op('div', [col('quote'), col('count')]), 'money', '원')
  is(op('div', [col('quote'), col('real')]), 'number', undefined)
  is(op('mul', [op('div', [col('quote'), col('real')]), val(100)]), 'number', undefined)
  // a number with a unit, times or by a plain one: another unit, or the same one scaled? It isn't said — 210.9 hours are never told as 210.9 days
  is(op('mul', [op('days', [col('in'), today]), val(24)]), 'number', undefined)
  is(op('div', [col('hours'), val(8)]), 'number', undefined)
  is(op('mul', [col('quote'), val(0.001)]), 'money', '원') // (a fee)
  is(op('mul', [col('hours'), col('count')]), 'number', undefined)
  is(op('add', [col('hours'), col('hours')]), 'number', '시간')
  is(op('days', [col('in'), today]), 'number', '일')
  is(op('first', [col('real'), col('quote')]), 'money', 'KRW')
  is(op('first', [col('at'), col('at2')]), 'datetime')
  is(op('first', [col('due'), col('at')]), 'date')
  is(op('first', [col('memo'), col('long'), val('없음')]), 'longtext')
  is(op('compare', [col('at'), col('due')], { is: 'gt' }), 'checkbox')
  is(op('compare', [col('level'), val('높음')], { is: 'eq' }), 'checkbox')
  is(op('compare', [col('ok'), col('ok2')], { is: 'eq' }), 'checkbox')
  const n = is(op('div', [col('each'), col('count')]), 'money')
  assert.equal(n.currency_by, 'c-cur'); assert.equal(n.currency_at.column.id, 'c-each')
  assert.deepEqual(check(op('sub', [col('each'), col('paid')])).leaves.map((x) => x.column.id), ['c-each', 'c-paid'])
})

test('금액을 선으로 나누거나 수와 견준 것에는 통화의 칸이 남고, 금액끼리 견준 것에는 남지 않는다', () => {
  assert.equal(check(band('each')).currency_by, 'c-cur')
  assert.equal(check(op('compare', [col('each'), val(100)], { is: 'gt' })).currency_by, 'c-cur')
  assert.equal(check(op('map', band('each'), { to: { 작음: ['0'] } })).currency_by, 'c-cur')
  assert.equal(check(op('compare', [col('each'), col('paid')], { is: 'gt' })).currency_by, undefined)
  assert.equal(check(op('div', [col('each'), col('paid')])).currency_by, undefined)
  assert.equal(check(band('quote')).unit, undefined)
})

test('통화가 다르거나 알 수 없는 금액은 거절한다', () => {
  for (const [a, b] of [['quote', 'usd'], ['quote', 'each'], ['each', 'other'], ['quote', 'bare']]) {
    for (const f of ['add', 'sub', 'div', 'first']) no(op(f, [col(a), col(b)]), /통화/)
    no(op('compare', [col(a), col(b)], { is: 'gt' }), /통화/)
  }
  no(op('add', [col('each'), col('each', ['r-customer'])]), /통화/) // the same column of another row
  no(op('compare', [band('each'), band('other')], { is: 'eq' }), /통화/)
})

test('금액을 천 · 만 · 백만으로 나누는 계산은 받지 않는다: 500(만 원)이 500원으로 보인다', () => {
  for (const x of [1000, '10,000', 1e6, 1e8, -10000]) no(op('div', [col('quote'), val(x)]), /단위/)
  no(op('mul', [col('quote'), val(0.0001)]), /단위/); no(op('add', [op('div', [col('each'), val(1e4)]), col('each')]), /단위/)
  for (const x of [2, 10, 12, 1.1, 1500]) check(op('div', [col('quote'), val(x)]))
  check(op('div', [col('count'), val(1000)]))
})

test('종류가 맞지 않으면 거절한다', () => {
  no(op('mul', [col('quote'), col('real')]), /곱할 수 없/)
  no(op('div', [col('count'), col('quote')]), /나눌 수 없/)
  no(op('add', [col('quote'), col('count')]), /종류/)
  no(op('compare', [col('quote'), col('count')], { is: 'gt' }), /종류/)
  no(op('sub', [col('due'), col('in')]), /종류/)
  no(op('add', [col('ok'), val(1)]), /종류/)
  no(op('add', [col('level'), val(1)]), /종류/)
  no(op('days', [col('in'), col('count')]), /종류/)
  no(op('part', col('count'), { unit: 'month' }), /종류/)
  no(op('map', col('count'), { to: { a: ['1'] } }), /종류/)
  no(op('first', [col('due'), col('count')]), /종류/)
  no(op('compare', [col('level'), val('high')], { is: 'gt' }), /같은지만/)
  no(op('compare', [col('level'), val('없는 보기')], { is: 'eq' }))
  no(op('compare', [col('level'), col('clash')], { is: 'eq' }), /뜻이 서로 다른/)
  no(op('first', [col('level'), col('clash')]), /뜻이 서로 다른/)
  no(op('compare', [col('level'), col('cur')], { is: 'eq' }), /같은 보기가 없는/)
  no(op('compare', [col('in'), val('2026-02-30')], { is: 'eq' }))
  no(op('add', [col('count'), val('많이')]))
  for (const c of ['who', 'file']) no(op('first', [col(c), col(c)]), /계산에 쓸 수 있는 칸이 아니/)
})

test('글 칸은 비었으면 다음 칸에만 쓴다(같은지 견주기도 안 된다)', () => {
  for (const c of ['memo', 'long', 'mail', 'phone']) {
    no(op('compare', [col(c), val('보안')], { is: 'eq' }), /글이 적힌 칸/)
    no(op('add', [col(c), val(1)]), /글이 적힌 칸/)
    no(band(c), /글이 적힌 칸/)
    no(op('map', col(c), { to: { a: ['b'] } }), /글이 적힌 칸/)
    no(op('compare', [op('first', [col(c), val('없음')]), val('없음')], { is: 'eq' }), /글이 적힌 칸/)
    assert.ok(check(op('first', [col(c), col('memo')])))
  }
})

test('꼴: 모르는 말 · 연산의 수 · 깊이 · 칸이 없는 식', () => {
  for (const x of [null, 'a', 3, [], {}, { op: 'add' }, op('add', [col('count')]), op('add', [col('count'), col('count'), col('count')]), op('first', [col('count')]), op('days', col('in')), { today: 1 }, { column: 3 }, { column: 'c-count', kind: 'sql' }]) no(x)
  no({ ...op('add', [col('count'), val(1)]), sql: 'x' }, /모르는 말/)
  no(op('add', [{ ...col('count'), cast: 'int' }, val(1)]), /모르는 말/)
  no(op('median', [col('count')]), /모르는 계산/)
  no(op('constructor', [col('count')]), /모르는 계산/)
  no(col('count'), /계산이 없는/)
  no(op('add', [val(1), val(2)]), /칸이 하나는/)
  no(op('days', [val('2026-01-01'), today]), /칸이 하나는/)
  for (const v of [null, true, NaN, Infinity, '', {}, [1]]) no(op('add', [col('count'), val(v)]))
  no(op('add', [col('count'), val(1e100)]))
  const nest = (n) => (n ? op('add', [nest(n - 1), val(1)]) : col('count'))
  assert.ok(check(nest(3))); no(nest(4), /3겹/); no(nest(5000))
  const wide = (n) => op('first', Array.from({ length: n }, () => op('add', [col('count'), val(1)])))
  assert.ok(check(op('first', [wide(5), wide(5).of[0], ...wide(5).of.slice(0, 4)]))) // 1 + 6 + 5 = 12
  no(op('first', [wide(5), ...wide(5).of, op('add', [col('count'), val(1)])]), /12개/)
  no(op('first', [val(0), col('count')]), /맨 뒤/)
  no(op('first', [today, col('due')]), /맨 뒤/)
  no(op('compare', [col('count'), val(1)], { is: 'like' })); no(op('part', col('in'), { unit: 'hour' }))
})

test('구간: 차례 · 이름 · 선의 검사', () => {
  const n = check(op('band', col('quote'), { edges: [10_000_000, '1,000,000'] }))
  assert.deepEqual(n.choices, [{ value: '0', label: '100만 원 미만' }, { value: '1', label: '1,000만 원 미만' }, { value: '2', label: '1,000만 원 이상' }])
  const many = check(band('count', Array.from({ length: 12 }, (_, i) => i))).choices.map((c) => c.value)
  assert.equal(many.length, 13); assert.deepEqual([...many].sort(), many)
  for (const edges of [undefined, [], [1, 1], ['x'], [null], [Infinity], Array.from({ length: 31 }, (_, i) => i)]) no(op('band', col('count'), { edges }))
  assert.equal(check(band('quote', [150_000_000])).choices[0].label, '1억 5,000만 원 미만')
  assert.equal(check(band('usd', [1000])).choices[0].label, '1,000 USD 미만')
  assert.equal(check(op('band', op('days', [col('in'), col('end')]), { edges: [7] })).choices[0].label, '7일 미만')
})

test('보기 묶기: 그 칸에 있는 보기만 · 한 번씩 · 짝이 없으면 그 밖', () => {
  const n = check(op('map', col('level'), { to: { 여유: ['낮음'], 급함: ['high', '긴급'] } }))
  assert.deepEqual(n.choices, [{ value: '0', label: '급함' }, { value: '1', label: '여유' }, { value: '2', label: '나머지' }])
  assert.deepEqual(check(op('map', col('level'), { to: { 급함: ['high'], '그 밖': ['low'] } })).choices.map((c) => c.label), ['급함', '나머지'])
  for (const to of [undefined, {}, [], { a: [] }, { a: 'high' }, { a: ['없음'] }, { a: ['high'], b: ['높음'] }, { ' ': ['high'] }, { a: ['high'], ' a': ['low'] }]) no(op('map', col('level'), { to }))
  assert.deepEqual(check(op('map', op('part', col('in'), { unit: 'weekday' }), { to: { 주말: ['토요일', 7] } })).groups, [{ name: '주말', from: ['6', '7'] }])
  assert.deepEqual(check(op('map', op('part', col('in'), { unit: 'month' }), { to: { 여름: [6, '7월', '08'] } })).groups[0].from, ['06', '07', '08'])
})

test('계산한 법을 사람의 말로 적는다(두 말)', () => {
  const says = (raw, ko, en) => assert.deepEqual(C.calcText(check(raw), nameOf), [ko, en])
  says(op('days', [col('in'), col('end')]), '접수일부터 끝난 날까지 지난 날수', 'days from received date to end date')
  says(op('days', [today, col('due')]), '오늘부터 납기일까지 지난 날수', 'days from today to due date')
  says(op('band', col('quote'), { edges: [1e6, 1e7] }), '견적 금액을 100만 원 미만 · 1,000만 원 미만 · 1,000만 원 이상으로 나눈 구간', 'quote split into under 1,000,000 KRW · under 10,000,000 KRW · 10,000,000 KRW or more')
  says(op('map', col('level'), { to: { 급함: ['urgent', 'high'] } }), '긴급 · 높음을 급함으로 묶은 것', '긴급 · 높음 as 급함')
  says(op('map', op('part', col('in'), { unit: 'weekday' }), { to: { 주말: [6, 7] } }), '접수일의 요일에서 토요일 · 일요일을 주말로 묶은 것', 'day of the week of received date: Saturday · Sunday as 주말')
  says(op('sub', [col('real'), col('quote')]), '실제 금액에서 견적 금액을 뺀 값', 'actual amount minus quote')
  says(op('div', [op('sub', [col('real'), col('quote')]), col('quote')]), '실제 금액에서 견적 금액을 뺀 값을 견적 금액으로 나눈 값', '(actual amount minus quote) divided by quote')
  says(op('mul', [col('quote'), val(10000)]), '견적 금액에 10,000을 곱한 값', 'quote times 10,000')
  says(op('add', [col('quote'), val(10000)]), '견적 금액에 1만 원을 더한 값', 'quote plus 10,000 KRW')
  says(op('first', [col('real'), col('quote'), val(0)]), '실제 금액(비었으면 견적 금액, 그것도 비었으면 0원)', 'actual amount (or quote, or 0 KRW if empty)')
  says(op('compare', [col('end'), col('due')], { is: 'gt' }), '끝난 날이 납기일보다 뒤에 오는지', 'whether end date is after due date')
  says(op('compare', [op('days', [col('in'), col('end')]), val(7)], { is: 'lte' }), '접수일부터 끝난 날까지 지난 날수가 7일보다 작거나 같은지', 'whether days from received date to end date is at most 7 days')
  says(op('compare', [col('level'), val('high')], { is: 'eq' }), '긴급도가 높음과 같은지', 'whether urgency is the same as 높음')
  says(op('part', col('at'), { unit: 'quarter' }), '끝난 때의 분기', 'quarter of end time')
  says(op('compare', [col('at'), val('2026-03-01T09:30')], { is: 'lt' }), '끝난 때가 2026-03-01 09:30보다 앞에 오는지', 'whether end time is before 2026-03-01 09:30')
})

test('영어로 볼 때의 보기 이름과 까닭', () => withLang('en', () => {
  assert.deepEqual(check(band('quote', [1e6])).choices.map((c) => c.label), ['under 1,000,000 KRW', '1,000,000 KRW or more'])
  assert.equal(check(op('part', col('in'), { unit: 'month' })).choices[2].label, 'March')
  assert.equal(check(op('days', [col('in'), col('end')])).unit, 'days')
  no(op('add', [col('quote'), col('usd')]), /currencies/)
}))

test('저장한 식을 다시 읽으면 같은 마디다(저장소가 이름의 차례를 바꾸어도)', () => {
  const shuffle = (v) => (Array.isArray(v) ? v.map(shuffle) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1)).map(([k, x]) => [k, shuffle(x)])) : v)
  for (const raw of [
    op('sub', [col('quote'), col('real')]), op('band', op('first', [col('real'), col('quote'), val('1,000')]), { edges: ['1,000,000', 5] }), op('days', [col('in', ['r-customer']), today]), op('part', col('at'), { unit: 'year' }),
    op('map', col('level'), { to: { '중요하지 않음': ['보통'], 급: ['높음', 'urgent'], 1: ['low'] } }), op('compare', [col('at'), val('2026-01-02 10:00')], { is: 'gte' }), op('compare', [col('level'), val('높음')], { is: 'eq' }), op('add', [col('@def/p/접수/금액'), val(1)]), op('first', [col('memo'), val(' 없음 ')]),
  ]) {
    const n = check(raw), kept = C.keepCalc(n)
    assert.deepEqual(check(shuffle(JSON.parse(JSON.stringify(kept)))), n)
  }
  assert.deepEqual(C.keepCalc(check(op('add', [col('@def/p/접수/금액'), { path: ['r'], column: 'c-count' }]))), { op: 'add', of: [{ column: '@def/p/접수/금액', kind: 'number' }, { path: ['r'], column: 'c-count' }] })
})

test('SQL 에 값과 이름이 글로 들어가지 않는다', () => {
  const params = [], sql = C.calcSql(check(op('map', col('level'), { to: { "급'); drop table x; --": ['high'] } })), () => 'x', (v) => params.push(v))
  assert.doesNotMatch(sql, /drop|high/); assert.match(JSON.stringify(params), /high/)
  assert.ok(C.NEEDS.includes('other') && new Set(C.NEEDS).size === C.NEEDS.length)
})

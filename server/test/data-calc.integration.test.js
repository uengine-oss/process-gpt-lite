// 정해진 연산 여섯(DG-21)이 DB 에서 내는 값: 연산마다 · 빈 값 · 0으로 나누기 · 그 밖 · 구간의 끝값 · 종류가 다른 값 · 큰 수 · 한국 시각의 자정 앞뒤.
// 표를 만들지 않고 값만 셈한다. Run: node --test test/data-calc.integration.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from './fixtures/sor.mjs'
import { find, col, val, op, today } from './fixtures/calc.mjs'
await F.env()
const C = await import('../lib/sor/calc.js')
const { q, pool } = await import('../lib/supa.js')
const [{ ok }] = await q(`select to_regprocedure('public.pro_sor_as_number(text)') is not null as ok`).catch(() => [{ ok: false }])
const t = (n, f) => test(n, { skip: ok ? false : '101 을 돌리지 않은 DB' }, f)
test.after(() => pool.end())

const TYPE = { number: 'numeric', money: 'numeric', date: 'date', datetime: 'timestamptz', checkbox: 'boolean' }
const node = (raw) => C.checkCalc(raw, find)
// the value of a calculation over one row {column: value}; as: how a leaf is read (a step's value is a text read as its kind)
async function value(raw, row = {}, as) {
  const n = node(raw), params = [], add = (v) => params.push(v)
  const leaf = (x) => { const v = row[x.at.column.id.slice(2)] ?? null; return as ? `public.pro_sor_as_${as[x.kind] || 'number'}($${add(v)}::text)` : `$${add(v)}::text::${TYPE[x.kind] || 'text'}` }
  const sql = C.calcSql(n, leaf, add)
  const [r] = await q(`select (${sql})::text as v, pg_typeof(${sql})::text as t`, params)
  assert.equal(r.t, { number: 'numeric', money: 'numeric', date: 'date', datetime: 'timestamp with time zone', checkbox: 'boolean' }[n.kind] || 'text')
  return r.v
}
const num = async (raw, row, as) => { const v = await value(raw, row, as); return v === null ? null : Number(v) }
const label = async (raw, row) => { const v = await value(raw, row); return v === null ? null : node(raw).choices.find((c) => c.value === v)?.label ?? v }

t('적힌 값을 읽는 규칙은 테이블에 넣을 때(types.js)와 원본에서 셀 때(SQL 101)가 같다', async () => {
  const { valueOf } = await import('../lib/sor/types.js'), FN = { number: 'number', date: 'date', datetime: 'time', checkbox: 'bool' }
  const SAID = { number: ['1,200', '1 200원', '₩3,000', '-₩50', '+7', '１２３', '0.50', '.5', '5.', '1e3', '--1', '12개', '약 100', '1,2,3', '-0', '원', '1.2.3'],
    date: ['2026-03-01', '2026.3.1', '2026. 3. 1.', '2026/12/31', '2026-02-29', '2028-02-29', '2026-13-01', '0000-01-01', '2026-03-01T10:00:00Z', '3월 1일', '20260301', ' 2026-03-01 ', '2026-3-1.'],
    datetime: ['2026-03-01', '2026-03-01 09:30', '2026-03-01T09:30', '2026-03-01T09:30:15Z', '2026-03-01T09:30:15+09:00', '2026-03-01T24:00', '2026-02-30T10:00', '오늘', '2026.3.1'],
    checkbox: ['true', 'False', '1', '0', '예', '아니오', '아니요', 'Y', 'o', 'X', '참', '거짓', '네', 'maybe'] }
  for (const [kind, list] of Object.entries(SAID)) for (const s of list) {
    const js = valueOf({ kind }, s), [r] = await q(`select public.pro_sor_as_${FN[kind]}($1)${kind === 'datetime' ? '' : '::text'} as v`, [s]), one = (v) => (v === null || v === undefined ? null : kind === 'number' ? Number(v) + 0 : kind === 'datetime' ? new Date(v).getTime() : String(v))
    assert.equal(one(r.v), js.ok ? one(js.value) : null, `${kind}: ${s}`)
  }
})
t('사칙: 값 · 빈 값 · 0으로 나누기', async () => {
  const r = { quote: '1500', real: '1000.5', count: '4' }
  assert.equal(await value(op('add', [col('quote'), col('real')]), r), '2500.5')
  assert.equal(await value(op('sub', [col('real'), col('quote')]), r), '-499.5')
  assert.equal(await value(op('mul', [col('quote'), val(0.1)]), r), '150.0')
  assert.equal(await num(op('div', [col('quote'), col('count')]), r), 375)
  for (const [f, c] of [['add', 'real'], ['sub', 'real'], ['mul', 'count'], ['div', 'count']]) assert.equal(await value(op(f, [col('quote'), col(c)]), { quote: '1' }), null, f)
  assert.equal(await value(op('div', [col('quote'), col('count')]), { quote: '1', count: '0' }), null)
  assert.equal(await value(op('div', [col('quote'), op('sub', [col('count'), col('count')])]), r), null)
})

t('큰 수도 정확하고, 셀 수 없이 큰 수는 오류가 아니라 빈 값이다', async () => {
  assert.equal(await value(op('add', [col('quote'), val('0.01')]), { quote: '12345678901234567890.12' }), '12345678901234567890.13')
  assert.equal(await value(op('mul', [col('count'), val('99999999999999999999')]), { count: '99999999999999999999' }), '9999999999999999999800000000000000000001')
  for (const x of ['NaN', 'Infinity', '-Infinity', `1${'0'.repeat(120)}`, `-1${'0'.repeat(130000)}`]) assert.equal(await value(op('mul', [col('count'), col('count')]), { count: x }), null)
  const tiny = `0.${'0'.repeat(16000)}1`, by = (n) => (n ? op('div', [by(n - 1), col('hours')]) : col('count'))
  await value(by(3), { count: '9'.repeat(99), hours: tiny })
  await value(op('mul', [op('mul', [by(1), by(1)]), op('mul', [by(1), by(1)])]), { count: '9'.repeat(99), hours: tiny })
})

t('구간: 선에 닿은 값은 그 위의 구간에 든다', async () => {
  const b = op('band', col('quote'), { edges: [1e6, 1e7] })
  for (const [v, l] of [['-5', '100만 원 미만'], ['999999.99', '100만 원 미만'], ['1000000', '1,000만 원 미만'], ['9999999.9', '1,000만 원 미만'], ['10000000', '1,000만 원 이상'], [null, null]]) assert.equal(await label(b, { quote: v }), l, String(v))
  const many = op('band', col('count'), { edges: Array.from({ length: 12 }, (_, i) => i) })
  assert.equal(await value(many, { count: '1' }), '02'); assert.equal(await value(many, { count: '11' }), '12')
})

t('날수와 날짜의 부분: 한국 시각으로 하루를 가른다', async () => {
  assert.equal(await value(op('days', [col('in'), col('end')]), { in: '2026-02-27', end: '2026-03-02' }), '3')
  assert.equal(await value(op('days', [col('in'), col('end')]), { in: '2026-03-02', end: '2026-02-27' }), '-3')
  assert.equal(await value(op('days', [col('in'), col('end')]), { in: '2026-03-02' }), null)
  // 23:59 and 00:01 of the Korean clock are two days, whatever the day is in London
  assert.equal(await value(op('days', [col('at'), col('at2')]), { at: '2026-01-01T14:59:00Z', at2: '2026-01-01T15:01:00Z' }), '1')
  assert.equal(await value(op('days', [col('at'), col('at2')]), { at: '2026-01-01T15:01:00Z', at2: '2026-01-02T14:59:00Z' }), '0')
  const part = (unit, c, v) => label(op('part', col(c), { unit }), { [c]: v })
  assert.equal(await part('weekday', 'in', '2026-12-27'), '일요일'); assert.equal(await part('weekday', 'in', '2026-12-28'), '월요일')
  assert.deepEqual([await part('year', 'at', '2025-12-31T14:59:59Z'), await part('year', 'at', '2025-12-31T15:00:00Z')], ['2025', '2026'])
  assert.deepEqual([await part('month', 'at', '2025-12-31T15:00:00Z'), await part('quarter', 'at', '2026-09-30T15:00:00Z')], ['1월', '4분기'])
  assert.equal(await part('month', 'in', null), null)
  for (const v of ['infinity', '-infinity']) { assert.equal(await part('year', 'in', v), null); assert.equal(await part('year', 'at', v), null); assert.equal(await value(op('days', [col('in'), today]), { in: v }), null) }
  assert.equal(await part('year', 'at', '294276-12-31T23:59:00Z'), null)
  const [{ d }] = await q("select (now() at time zone 'Asia/Seoul')::date::text as d")
  assert.equal(await value(op('days', [col('in'), today]), { in: d }), '0')
})

t('보기 묶기: 짝이 없는 보기와 이제 없는 보기는 그 밖, 빈 값은 빈 값', async () => {
  const m = op('map', col('level'), { to: { 급함: ['urgent', 'high'], 여유: ['low'] } })
  for (const [v, l] of [['urgent', '급함'], ['high', '급함'], ['low', '여유'], ['normal', '나머지'], ['gone', '나머지'], ['', null], [' ', null], [null, null]]) assert.equal(await label(m, { level: v }), l, String(v))
  assert.equal(await label(op('map', col('level'), { to: { 급함: ['high'], '그 밖': ['low'] } }), { level: 'low' }), '나머지')
  assert.equal(await label(op('map', op('part', col('in'), { unit: 'weekday' }), { to: { 주말: [6, 7] } }), { in: '2026-12-27' }), '주말')
})

t('견주기: 크기 · 날짜 · 날과 때 · 고르기 · 예/아니오', async () => {
  const cmp = (a, b, is, row) => value(op('compare', [a, b], { is }), row)
  assert.deepEqual(await Promise.all(['gt', 'gte', 'lt', 'lte', 'eq'].map((is) => cmp(col('quote'), val(100), is, { quote: '100.00' }))), ['false', 'true', 'false', 'true', 'true'])
  assert.equal(await cmp(col('quote'), val(100), 'gt', {}), null)
  assert.equal(await cmp(col('end'), col('due'), 'gt', { end: '2026-03-02', due: '2026-03-01' }), 'true')
  // finished late in the evening of the day it was due: not late. One minute into the next Korean day: late
  assert.equal(await cmp(col('at'), col('due'), 'gt', { at: '2026-03-01T14:59:00Z', due: '2026-03-01' }), 'false')
  assert.equal(await cmp(col('at'), col('due'), 'gt', { at: '2026-03-01T15:01:00Z', due: '2026-03-01' }), 'true')
  assert.equal(await cmp(col('at'), val('2026-03-01'), 'lte', { at: '2026-03-01T14:59:00Z' }), 'true')
  assert.equal(await cmp(col('at'), val('2026-03-01T09:00'), 'eq', { at: '2026-03-01T00:00:00Z' }), 'true')
  assert.equal(await cmp(col('at'), col('at2'), 'lt', { at: '2026-03-01T00:00:00Z', at2: '2026-03-01T00:00:01Z' }), 'true')
  assert.equal(await cmp(col('level'), val('높음'), 'eq', { level: 'high' }), 'true')
  assert.equal(await cmp(col('level'), col('level2'), 'eq', { level: 'high', level2: 'urgent' }), 'false')
  assert.equal(await cmp(col('ok'), col('ok2'), 'eq', { ok: 'true', ok2: 'true' }), 'true')
  assert.equal(await cmp(op('band', col('count'), { edges: [10] }), val('10 미만'), 'eq', { count: '3' }), 'true')
})

t('비었으면 다음 칸: 빈칸뿐인 글도 비었다', async () => {
  assert.equal(await value(op('first', [col('real'), col('quote'), val(0)]), { quote: '5' }), '5')
  assert.equal(await value(op('first', [col('real'), col('quote'), val(0)]), {}), '0')
  assert.equal(await value(op('first', [col('real'), col('quote')]), { real: '0', quote: '5' }), '0')
  assert.equal(await value(op('first', [col('memo'), col('long'), val('없음')]), { memo: '  ', long: '' }), '없음')
  assert.equal(await value(op('first', [col('due'), col('at')]), { at: '2026-03-01T15:00:00Z' }), '2026-03-02')
  assert.equal(await label(op('first', [col('level'), col('level2')]), { level: '', level2: 'high' }), '높음')
})

t('통화를 적는 칸이 같은 금액은 그 행의 통화로 셈한다', async () => {
  assert.equal(await value(op('sub', [col('each'), col('paid')]), { each: '300', paid: '100' }), '200')
  assert.equal(await num(op('div', [col('paid'), col('each')]), { each: '400', paid: '100' }), 0.25)
})

t('단계에 적힌 글: 종류가 다른 값은 빈 값이 되고 오류가 없다', async () => {
  const as = { date: 'date', datetime: 'time', checkbox: 'bool' }
  assert.equal(await value(op('add', [col('quote'), val(1)]), { quote: '1,200,000원' }, as), '1200001')
  for (const x of ['미정', '1.2.3', '', '12개월', '--5', '1e5']) assert.equal(await value(op('add', [col('quote'), val(1)]), { quote: x }, as), null, x)
  assert.equal(await value(op('days', [col('in'), col('end')]), { in: '2026.3.1', end: '2026-03-05' }, as), '4')
  for (const x of ['2026-02-30', '다음 주', '0000-00-00']) assert.equal(await value(op('days', [col('in'), col('end')]), { in: x, end: '2026-03-05' }, as), null, x)
  // (every depth and operation at once)
  assert.equal(await label(op('band', op('div', [op('sub', [col('real'), col('quote')]), col('quote')]), { edges: [0, 0.1] }), { quote: '100', real: '105' }), '0.1 미만')
})

t('묶음과 합 안에서도 쓸 수 있다', async () => {
  const params = [], add = (v) => params.push(v), leaf = (x) => `s.${x.at.column.name}`
  const g = C.calcSql(node(op('band', col('quote'), { edges: [10] })), leaf, add), s = C.calcSql(node(op('sub', [col('quote'), col('real')])), leaf, add)
  const rows = await q(`select ${g} as k, sum(${s})::text as v, count(${s})::int as n, count(*)::int as all from (values (5::numeric, 1::numeric), (6, null), (20, 5)) s(quote, real) group by 1 order by 1`, params)
  assert.deepEqual(rows, [{ k: '0', v: '4', n: 1, all: 2 }, { k: '1', v: '15', n: 1, all: 1 }])
})

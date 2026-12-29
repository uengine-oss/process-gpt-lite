// 회사 자료의 순수한 부분(server/lib/sor — DB 없음): 단계의 칸 읽기 · 이음 제안 · 값의 종류 · 변경 계획 · 조회 계획 · 시트 견주기 · 닮은 이름. change process-system-of-record
import test from 'node:test'
import assert from 'node:assert/strict'
import { env, FORMS, PACKS } from './fixtures/sor.mjs'
await env()
const S = await import('../lib/sor/sources.js'), B = await import('../lib/sor/bind.js'), PL = await import('../lib/sor/plan.js'), Q = await import('../lib/sor/query.js'), G = await import('../lib/sor/merge.js'), Y = await import('../lib/sor/types.js'), DB = await import('../lib/sor/db.js'), O = await import('../lib/sor/outbox.js')
const none = { kind: 'inside', schema: 'co_t', connection: 'c', tables: [] }
const after = (cat, ops) => PL.compile(cat, ops).after
const all = after(after(after(none, PACKS.customer.ops), PACKS.incident.ops), PACKS.sales.ops)
const bad = (fn, code = 'plan') => assert.throws(fn, (e) => e.code === code || e.status === 422)

test('단계의 칸은 양식이나 「남길 것」에서 오고, 낱말의 뜻을 코드가 정하지 않는다', () => {
  assert.deepEqual(S.fieldsOfStep({}, { fields: FORMS.register }).map((f) => [f.key, f.type]), [['name', 'text'], ['grade', 'choice'], ['contact', 'phone']])
  const out = S.fieldsOfStep({ outputs: [{ key: 'price', name: '단가', type: 'number' }, { name: '검토 의견' }, { name: '도면', format: 'pdf' }] }, { fields: [{ key: 'result', text: '결과', type: 'textarea' }] })
  assert.deepEqual(out.map((f) => f.type), ['number', 'text', 'file']); assert.match(out[1].key, /^o_[0-9a-f]{8}$/)
  assert.deepEqual(S.fieldsOfStep({ name: '검토', outputs: ['검토 결과', null, { name: ' ' }] }, null), [{ key: 'result', name: '검토 결과', type: 'longtext' }], '칸을 정하지 않은 단계는 글 하나를 남긴다')
  const h = S.outputKey({ name: '단가' })
  for (const k of ['result', 'title', 'a2ui', 'extra', '1a', 'a-b', '가격', 'a'.repeat(49)]) assert.equal(S.outputKey({ key: k, name: '단가' }), h, k)
  assert.deepEqual(S.readOutput({ d_form: { amount: 3, extra: { x: 1 }, a2ui: { button: '승인' } } }, 'd_form').values, { amount: 3 })
  assert.deepEqual(S.readOutput({ old_form: { amount: 1 } }, 'd_form').values, { amount: 1 }); assert.deepEqual(S.readOutput(null, 'd_form'), { values: {}, way: null })
})
test('값은 열의 종류로 읽고, 맞지 않으면 맞지 않는다고 한다', () => {
  const v = (kind, raw, more) => { const r = Y.valueOf({ kind, ...more }, raw); return r.ok ? r.value : '!' }
  assert.deepEqual(['1,200,000원', '₩300', 12.5, '-3', '협의', '12만'].map((x) => v('money', x)), ['1200000', '300', 12.5, '-3', '!', '!'])
  assert.deepEqual(['2026-1-5', '2026. 1. 5.', '2026-02-30', '다음 주'].map((x) => v('date', x)), ['2026-01-05', '2026-01-05', '!', '!'])
  assert.equal(v('datetime', '2026-01-05 09:00'), '2026-01-05T00:00:00.000Z'); assert.equal(v('checkbox', '아니오'), false); assert.equal(v('ref', '가나정밀'), '!')
  assert.equal(v('choice', '높음', { choices: [{ value: 'high', label: '높음' }] }), 'high'); assert.equal(v('choice', '중간', { choices: [{ value: 'high', label: '높음' }] }), '!'); assert.equal(v('text', ''), null)
  assert.ok(Y.same('1200', 1200) && Y.same('10.50', '10.5') && !Y.same('1', '01a') && Y.same('2026-01-05T00:00:00Z', '2026-01-05T09:00:00+09:00') && !Y.same(null, ''))
})
test('변경 계획은 정해진 말만 받고, 이름과 값은 따옴표를 벗어나지 못한다', () => {
  for (const ops of [[], 'drop', [{ op: 'sql' }], [{ op: 'drop_table', table: 't-customer', cascade: true }], [{ op: 'drop_column', table: 't-customer', column: 'id' }], [{ op: 'add_table', name: 'A b', label: 'x', columns: [{ label: 'y' }] }], [{ op: 'add_table', label: '고객', columns: [{ label: 'y' }] }], [{ op: 'add_column', table: 't-lead', column: { label: 'x', kind: 'geometry' } }], [{ op: 'change_type', table: 't-incident', column: 'i-done', kind: 'number' }], [{ op: 'change_type', table: 't-incident', column: 'i-customer', kind: 'text' }]]) bad(() => PL.compile(all, ops))
  const p = PL.compile(all, [{ op: 'set_table', table: 't-lead', desc: `o'x\\'; drop table a; --` }])
  assert.ok(p.sql[0].includes(` E'`) && p.sql[0].includes(`o''x\\\\\\\\''; drop`), p.sql[0])
  assert.match(PL.compile(all, [{ op: 'drop_table', table: 't-customer' }]).blocks[0], /인시던트 · 고객/)
  assert.throws(() => PL.compile({ ...all, kind: 'outside' }, [{ op: 'set_table', table: 't-lead', label: 'x' }]), (e) => e.status === 403)
  assert.equal(all.tables[0].name, 'customers', '받은 것을 바꾸지 않는다'); assert.equal(PL.compile(all, [{ op: 'rename_table', table: 't-customer', name: 'clients' }]).after.tables[1].columns.find((c) => c.ref).ref.name, 'clients')
})
test('조회 계획은 있는 테이블 · 열 · 관계만 받고, 무엇을 셌는지는 계획에서 만든 말이다', () => {
  const plan = { table: 'leads', measures: [{ op: 'sum', column: 'amount' }], group: [{ path: ['customer_id'], column: 'grade' }], where: [{ column: 'currency', op: 'is', value: '원' }] }
  const p = Q.check(all, plan); assert.deepEqual(Q.tablesOf(p), ['t-lead', 't-customer']); assert.equal(p.where[0].value[0], 'KRW'); assert.equal(p.currency, null, '통화를 하나로 거르면 따로 나누지 않는다')
  assert.equal(Q.titleFor(all, p), '등급별 예상 금액 합계'); assert.match(Q.explain(all, p), /「영업 리드」에서 고객의 등급별 예상 금액의 합계를 셌어요\. 조건: 통화가 원\./)
  assert.deepEqual(Q.keep(Q.check(all, Q.keep(p))), Q.keep(p)); assert.equal(Q.check(all, { ...plan, where: [] }).currency.column.id, 'l-currency')
  for (const x of [{ table: 'nope' }, { ...plan, sql: '1' }, { ...plan, measures: [{ op: 'sum', column: 'subject' }] }, { ...plan, group: [{ path: ['amount'], column: 'name' }] }, { ...plan, where: [{ column: 'currency', op: 'is', value: '엔' }] }, { ...plan, group: [{ column: 'currency', by: 'month' }] }, { table: 'incidents', measures: [{ op: 'duration', column: 'title', to: 'done_at' }] }, { table: 'leads', group: [{ column: 'id' }] }]) bad(() => Q.check(all, x), 'query')
})
test('걸린 시간은 단위를 스스로 말한다: 모델의 새 계획에 없으면 까닭을 주어 다시 받고, 옛 통계는 시간 그대로다', () => {
  const span = (more) => ({ table: 'incidents', measures: [{ op: 'duration', column: 'done_at', to: 'done_at', ...more }] }), fresh = { fresh: true }
  assert.throws(() => Q.check(all, span(), fresh), (e) => e.code === 'query' && /단위\(unit\)/.test(e.message)); assert.throws(() => Q.check(all, span({ unit: 'hour' }), fresh), /몇 시간인지 알 수 없어요/)
  const day = Q.check(all, span({ unit: 'day' }), fresh); assert.equal(Q.keep(day).measures[0].unit, 'day'); assert.match(Q.explain(all, day), /걸린 날수의 평균/); assert.deepEqual(Q.keep(Q.check(all, Q.keep(day))), Q.keep(day))
  const old = Q.check(all, span()); assert.equal(old.measures[0].unit, 'hour'); assert.match(Q.explain(all, old), /걸린 시간의 평균/)
  bad(() => Q.check(all, span({ unit: 'week' })), 'query'); bad(() => Q.check(all, { table: 'leads', measures: [{ op: 'sum', column: 'amount', unit: 'day' }] }), 'query')
})
test('모델의 제안은 정의와 지금 테이블에 대어 본다: 있는 대상은 가리키고, 남의 테이블에는 잇지 않으며, 놓을 곳이 없는 칸은 드러난다', () => {
  const steps = [{ id: 'report', name: '접수', role: '', fields: S.fieldsOfStep({}, { fields: FORMS.report }) }], owns = new Map([['t-customer', { kind: 'def', key: 'other' }]]), cat = after(none, PACKS.customer.ops)
  const raw = { tables: [{ key: 'inc', label: '고객', name: 'incidents', see: 'team', rows: 'case', title: 'title', columns: [{ key: 'customer', label: '고객', kind: 'text', ref: { table: 'customers', sure: true, why: '고객을 적는 칸' } }, { key: 'title', label: '일', kind: 'number', sensitive: false }, { key: 'made_up', label: '없는 칸', kind: 'text' }] }],
    links: [{ step: 'report', source: 'customer', table: 'inc', column: 'customer' }, { step: 'report', source: 'title', table: 'inc', column: 'title' }, { step: 'ghost', source: 'x', table: 'inc', column: 'title' }, { step: 'report', source: 'title', table: 'customers', column: 'name' }], queries: [{ table: 'inc', measures: [{ op: 'count' }], group: [{ column: 'customer' }] }, { table: 'inc', measures: [{ op: 'sum', column: 'nope' }] }] }
  const p = B.fromModel(raw, steps, cat, { kind: 'def', key: 'mine', owns })
  assert.equal(p.ops.length, 1); assert.equal(p.ops[0].label, '고객 2'); assert.deepEqual(p.ops[0].columns.map((c) => c.label), ['고객', '일']); assert.equal(p.ops[0].columns[0].ref, 't-customer'); assert.equal(p.ops[0].columns[1].kind, 'number')
  assert.equal(p.links.length, 2); assert.deepEqual(p.ignored, [{ step: 'report', source: 'level' }]); assert.equal(p.queries.length, 1); assert.equal(p.asks[0].to, 't-customer')
  assert.ok(PL.compile(cat, p.ops).sql.length); assert.throws(() => B.fromModel({ tables: [], links: [] }, steps, cat, { kind: 'def', key: 'mine' }))
  const plain = B.plain('접수', steps, cat); assert.equal(plain.links.length, 3); assert.ok(plain.ops[0].columns[0].sensitive); assert.equal(plain.ops[0].see, 'case'); assert.ok(PL.compile(cat, plain.ops))
  assert.throws(() => B.check(cat, steps, { links: [{ step: 'report', source: 'nothing', table: 't-customer', column: 'c-name' }] }), (e) => e.code === 'link')
})
test('정의가 바뀌면 이어 둔 칸에 생긴 일만 말한다', () => {
  const was = [{ id: 'a', name: '가', fields: [{ key: 'x', name: '엑스', type: 'text' }, { key: 'y', name: '와이', type: 'text' }] }], links = [{ step: 'a', source: 'x' }]
  assert.equal(B.changeOf(was, [{ ...was[0], fields: [was[0].fields[0]] }], links), null); assert.equal(B.changeOf(was, [{ ...was[0], fields: [] }], links).gone[0].key, 'x'); assert.equal(B.changeOf(was, [{ ...was[0], fields: [{ ...was[0].fields[0], type: 'number' }, was[0].fields[1]] }], links).retyped.length, 1)
})
test('한 단계의 두 칸이 한 열로 갈 때 빈 칸이 적힌 값을 지우지 않고, 부모만 남은 테이블은 만들지 않는다', () => {
  const b = { steps: [{ id: 's', fields: [{ key: 'a', type: 'text', name: 'a' }, { key: 'b', type: 'text', name: 'b' }] }], links: [{ step: 's', source: 'a', table: 't', column: 'c' }, { step: 's', source: 'b', table: 't', column: 'c' }, { step: 's', source: '$row:t', table: 'child', column: 'p' }] }
  const m = O.split({ step_id: 's', payload: { values: { a: '값', b: '' } } }, b); assert.equal(m.get('t').get('c').raw, '값'); assert.equal(m.has('child'), false)
})
test('저장한 시트: 고친 칸만 들어가고, 같은 칸은 묻고, 행은 _id 로만 안다', () => {
  const base = new Map([['1', { vals: { a: 'x', n: 1 } }], ['2', { vals: { a: 'y', n: 2 } }], ['3', { vals: { a: 'z', n: 3 } }]]), now = new Map([['1', { vals: { a: 'x', n: 9 } }], ['2', { vals: { a: '화면', n: 2 } }], ['3', { vals: { a: 'z', n: 3 } }]])
  const r = G.threeWay({ fields: ['a', 'n'], base, now, given: ['1', '2', '3'], rows: [{ id: '1', vals: { a: '고침', n: 1 } }, { id: '2', vals: { a: '엑셀', n: 2 } }, { id: '1', vals: { a: '베낌', n: 7 } }, { id: null, vals: { a: '새', n: '' } }, { id: '9', vals: { a: '?', n: 1 } }] })
  assert.deepEqual(r.edits, [{ id: '1', vals: { a: '고침' } }]); assert.deepEqual(r.conflicts, [{ id: '2', vals: { a: '엑셀' }, base: { a: 'y' } }]); assert.deepEqual(r.adds.map((x) => x.vals.a), ['베낌', '새']); assert.deepEqual(r.removes, ['3']); assert.equal(r.refused[0].why, 'unknown')
})
test('닮은 이름은 후보일 뿐이고, 회사의 스키마 이름은 서로 겹치지 않는다', () => {
  assert.deepEqual(G.lookAlikes('(주)가나정밀', [{ id: 1, name: '가나정밀' }, { id: 2, name: '다라물산' }]), [1]); assert.deepEqual(G.lookAlikes('가나', [{ id: 1, name: '다라' }]), [])
  const n = ['a-b', 'a_b', 'A-B', '가나', '다라', `x"; drop schema public; --`].map(DB.schemaFor); assert.equal(new Set(n).size, n.length); for (const x of n) assert.match(x, /^co_[a-z0-9_]{1,33}$/)
  for (const u of ['http://a/b', 'postgresql://', 'x', 'postgresql://host/db']) assert.throws(() => DB.readAddress(u), (e) => e.code === 'address')
})

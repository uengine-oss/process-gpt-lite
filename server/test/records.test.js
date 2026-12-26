// 업무 원장의 순수한 부분(server/lib/records — DB 없음): 연결 제안 · 접기 · 세 갈래 맞추기 · 통계. change process-system-of-record
//   REC-U-01 정의의 항목 읽기(I1 · I2)   REC-U-02 연결 확인 · 제안(꾸러미 · 모델 · 단순안)   REC-U-03 정의가 바뀐 것   REC-U-04 값 읽기
//   REC-U-05 접기 규칙   REC-U-06 세 갈래 맞추기   REC-U-07 통계의 숫자   REC-U-08 닮은 이름
import test from 'node:test'
import assert from 'node:assert/strict'
import { env, FORMS, MAPPING, STEPS, clone } from './fixtures/records.mjs'
await env()
const S = await import('../lib/records/sources.js')
const M = await import('../lib/records/mapping.js')
const F = await import('../lib/records/fold.js')
const G = await import('../lib/records/merge.js')
const ST = await import('../lib/records/stats.js')
const { readValues } = await import('../lib/records/catchup.js')

const steps = STEPS.map(([id, name, role]) => ({ id, name, role, formId: `d_${id}_form`, fields: S.fieldsOfStep({}, { fields: FORMS[id] }) }))

test('REC-U-01 a step\'s fields come from its form, else its outputs; a key is never read for meaning', () => {
  assert.deepEqual(steps[0].fields.map((f) => [f.key, f.type]), [['company', 'text'], ['contact', 'phone'], ['channel', 'choice'], ['due', 'date']])
  assert.deepEqual(steps[0].fields[2].options[0], { value: 'web', label: '홈페이지' })
  const out = S.fieldsOfStep({ outputs: [{ key: 'price', name: '단가', type: 'number' }, { name: '검토 의견' }, { name: '도면', format: 'pdf' }] }, { fields: [{ key: 'result', text: '결과', type: 'textarea' }] })
  assert.deepEqual(out.map((f) => f.type), ['number', 'text', 'file'])
  assert.equal(out[1].key, S.outputKey({ name: '검토 의견' }))
  assert.match(out[1].key, /^o_[0-9a-f]{8}$/)
  // the same rule as the step's screen: bare words are no items, a key that can't be bound or is reserved gives way to one of the name
  assert.deepEqual(S.fieldsOfStep({ outputs: ['검토 결과', null, { name: ' ' }] }, null), [])
  const h = S.outputKey({ name: '단가' })
  for (const k of ['result', 'summary', 'title', 'checkpoints', 'mail', 'assumptions', 'a2ui', 'checkpointCheck', 'checkpointsChecked', 'doneCheck', 'doneChecked', 'extra', '1a', 'a-b', '가격', 'a'.repeat(49)]) assert.equal(S.outputKey({ key: k, name: '단가' }), h, k)
  for (const k of ['price', 'Price_1', 'a'.repeat(48)]) assert.equal(S.outputKey({ key: k, name: '단가' }), k)
  assert.deepEqual(S.fieldsOfStep({ outputs: [{ key: '가격' }, { name: ' 단가 ', type: 'number-field' }] }, null).map((f) => [f.key, f.name, f.type]), [[S.outputKey({ name: '가격' }), '가격', 'text'], [h, '단가', 'number']])
  // I1: the way chosen, and the model's own parts are not items
  const r = S.readOutput({ d_form: { amount: 3, result: '글', extra: { x: 1 }, a2ui: { event: 'submit', button: '승인', way: { kind: 'flow', toId: 'close', toName: '수주 확인' } } } }, 'd_form')
  assert.deepEqual(r.values, { amount: 3, result: '글' })
  assert.equal(r.way.toName, '수주 확인')
  // an older hand-in without any of it, or keyed by another form
  assert.deepEqual(S.readOutput(null, 'd_form'), { values: {}, way: null })
  assert.deepEqual(S.readOutput({ old_form: { amount: 1 } }, 'd_form').values, { amount: 1 })
})

test('REC-U-02 a mapping is held to the definition; a proposal falls back from pack to model to plain', async () => {
  const m = M.normalize(clone(MAPPING), steps)
  assert.equal(m.links.length, 10)
  assert.equal(m.stats.length, 5)
  assert.throws(() => M.normalize({ ...clone(MAPPING), links: [{ step: 'intake', source: 'nothing', object: 'deal', field: 'due' }] }, steps), /정의에 없는/)
  assert.throws(() => M.normalize({ ...clone(MAPPING), objects: clone(MAPPING.objects).map((o) => ({ ...o, identity: [] })) }, steps), /무엇이 같으면/)
  // not said to be plain = sensitive
  assert.equal(M.isSensitive({ sensitive: null }), true)
  const plain = await M.propose({ name: '영업', steps }, { chatFn: async () => { throw new Error('no model') } })
  assert.equal(plain.source, 'plain')
  assert.equal(plain.mapping.objects.length, 1)
  assert.ok(plain.mapping.objects[0].fields.every((f) => f.sensitive === null))
  assert.ok(plain.mapping.stats.some((s) => s.kind === 'sum') && plain.mapping.stats.some((s) => s.kind === 'by_period') && plain.mapping.stats.some((s) => s.by === 'channel'))
  // the model's kinds and made-up links are not believed
  const wrong = clone(MAPPING); wrong.objects[0].fields[2].type = 'text'; wrong.links.push({ step: 'ghost', source: 'x', object: 'deal', field: 'due' })
  const model = await M.propose({ name: '영업', steps }, { chatFn: async () => wrong })
  assert.equal(model.source, 'model')
  assert.equal(model.mapping.objects[0].fields.find((f) => f.key === 'amount').type, 'number')
  assert.equal(model.mapping.links.length, 10)
  const pack = await M.propose({ name: '영업', steps, pack: { objects: MAPPING.objects, mappings: MAPPING.links, stats: MAPPING.stats, visibility: 'team', store: 'sheet' } }, { chatFn: async () => { throw new Error('not asked') } })
  assert.equal(pack.source, 'pack'); assert.equal(pack.store, 'sheet')
  await assert.rejects(M.propose({ name: 'x', steps: [{ id: 'a', name: 'a', fields: [] }] }), /정의된 항목이 없어요/)
})

test('REC-U-03 a changed definition is told, and only what is linked matters when it goes', () => {
  const now = clone(steps); now[1].fields.push({ key: 'tax', name: '세금', type: 'number' }); now[2].fields = now[2].fields.filter((f) => f.key !== 'memo')
  const c = M.changeOf(M.stepsSnapshot(steps), now, M.normalize(clone(MAPPING), steps))
  assert.deepEqual(c.added.map((x) => x.key), ['tax']); assert.deepEqual(c.gone.map((x) => x.key), ['memo'])
  assert.equal(M.changeOf(M.stepsSnapshot(steps), steps, MAPPING), null)
})

test('REC-U-04 values are read by the kind of the item; what does not fit is kept as such', () => {
  const m = M.normalize(clone(MAPPING), steps)
  const r = readValues('quote', { company: ' 바다상사 ', amount: '3,800만 원', chance: '아직', file: { url: 'https://x/y/견적.pdf', name: '견적.pdf' }, extra2: '모르는 값', result: '글' }, m, steps)
  const deal = r.data.find((d) => d.type === 'deal')
  assert.equal(deal.vals.amount, 38000000)
  assert.deepEqual(deal.bad, { chance: '아직' })
  assert.equal(deal.vals.file.name, '견적.pdf')
  assert.deepEqual(r.unknown, ['extra2'])
  assert.equal(r.data.find((d) => d.type === 'customer').vals.name, '바다상사')
  const intake = readValues('intake', { channel: 'ref' }, m, steps)
  assert.equal(intake.data[0].vals.channel, '소개')
  assert.equal(M.valueOf({ type: 'choice', choices: ['가, 나', '다'] }, ['가, 나', '다']).value, '가, 나, 다')
  assert.equal(M.valueOf({ type: 'date' }, '2026-13-40').ok, false)
})

const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b'
let n = 0
const ev = (kind, o = {}) => ({ seq: ++n, kind, at: o.at || new Date(1_700_000_000_000 + n * 60_000).toISOString(), body: {}, data: [], ...o })
const step = (vals, o = {}) => ev('step', { case_id: 'c1', step_id: 's', step_name: '견적', todo_id: `t${n}`, data: [{ object_id: A, type: 'deal', vals }], ...o })

test('REC-U-05 folding: later wins, a blank says nothing, a person\'s correction stays over a step that began before it', () => {
  const st = F.emptyState()
  const go = (e) => { F.apply(st, e); return e }
  const first = go(step({ amount: 10, due: '2026-01-02' }))
  go(step({ amount: '', due: '2026-02-02' }))
  assert.deepEqual(st.objects.get(A).vals, { amount: 10, due: '2026-02-02' })
  go(step({ amount: 5 }, { at: new Date(new Date(first.at).getTime() - 1).toISOString() })) // read late
  assert.equal(st.objects.get(A).vals.amount, 10)
  go(step({ amount: '' }, { todo_id: first.todo_id })) // the same work item sent again, blank now
  assert.equal(st.objects.get(A).vals.amount, undefined)
  const edit = go(ev('edit', { data: [{ object_id: A, type: 'deal', vals: { amount: 77 } }] }))
  go(step({ amount: 80 }, { started_at: first.at }))
  assert.equal(st.objects.get(A).vals.amount, 77)
  assert.equal(st.issues.get(`edit:${A}:amount`).detail.sent, 80)
  go(step({ amount: 90 }, { started_at: new Date(new Date(edit.at).getTime() + 1000).toISOString() }))
  assert.equal(st.objects.get(A).vals.amount, 90)
  assert.equal(st.issues.size, 0)
  // erased: what was written before does not come back, what is written after does
  const er = go(ev('erase', { body: { fields: ['amount'] }, data: [{ object_id: A, type: 'deal' }] }))
  go(step({ amount: 1 }, { at: new Date(new Date(er.at).getTime() - 5).toISOString() }))
  assert.equal('amount' in st.objects.get(A).vals, false)
  go(step({ amount: 2 }))
  assert.equal(st.objects.get(A).vals.amount, 2)
  // a cancelled case hides what only it made; a merge moves the case over
  go(ev('case', { case_id: 'c1', body: { state: 'cancelled', rev: 1 } }))
  assert.equal(st.objects.get(A).active, false)
  go(ev('case', { case_id: 'c1', body: { state: 'running', rev: 2 } }))
  go(ev('add', { data: [{ object_id: B, type: 'deal', vals: { memo: '글' } }] }))
  go(ev('merge', { body: { from: A, into: B }, data: [{ object_id: A, type: 'deal' }, { object_id: B, type: 'deal' }] }))
  assert.deepEqual(st.objects.get(B).cases, ['c1']); assert.equal(st.cases.get('c1').links.deal, B)
  go(step({ amount: 3 })) // still written to the old id: it is the other one now
  assert.equal(st.objects.get(B).vals.amount, 3)
})

test('REC-U-06 a saved sheet against the record: separate cells both stay, the same cell waits, rows are known by _id only', () => {
  const obj = (vals, meta = {}, active = true) => ({ vals, meta, active })
  const base = new Map([[A, obj({ amount: 1, due: 'x' })], [B, obj({ amount: 5 })]])
  const now = new Map([[A, obj({ amount: 1, due: 'y' }, { due: { seq: 9 } })], [B, obj({ amount: 6 }, { amount: { seq: 9 } })]])
  const run = (rows, more = {}) => G.threeWay({ fields: ['amount', 'due'], rows, given: [A, B], base, now, baseSeq: 5, ...more })
  let r = run([{ id: A, vals: { amount: 2, due: 'x' } }, { id: B, vals: { amount: 5, due: '' } }])
  assert.deepEqual(r.edits, [{ id: A, vals: { amount: 2 } }]); assert.equal(r.conflicts.length, 0); assert.equal(r.applied, 1)
  r = run([{ id: B, vals: { amount: 7, due: '' } }, { id: A, vals: { amount: 1, due: 'x' } }]) // rows moved: no matter
  assert.deepEqual(r.conflicts, [{ id: B, vals: { amount: 7 }, base: { amount: 5 } }]); assert.equal(r.waiting, 1)
  r = run([{ id: A, vals: { amount: 1, due: 'x' } }, { id: A, vals: { amount: 9, due: 'z' } }, { id: null, vals: { amount: 3, due: '' } }])
  assert.equal(r.adds.length, 2) // a copied row and a new one
  assert.deepEqual(r.removes, [B]); assert.equal(r.waiting, 1) // a row gone from the sheet waits for a person
  assert.equal(run([{ id: A, vals: { amount: 2, due: 'x' } }, { id: B, vals: { amount: 5 } }], { editable: () => false }).refused[0].why, 'permission')
  now.get(A).meta.amount = { seq: 9, erased: true }; delete now.get(A).vals.amount
  assert.equal(run([{ id: A, vals: { amount: 1, due: 'x' } }, { id: B, vals: { amount: 5 } }], { base: new Map([[A, obj({ due: 'x' })], [B, obj({ amount: 5 })]]) }).edits.length, 0)
})

test('REC-U-07 statistics give the numbers of a known fixture; sensitive ones only over three cases', () => {
  const h = (x) => new Date(Date.UTC(2026, 9, 1) + x * 3600e3).toISOString()
  const cases = [{ case_id: '1', state: 'done', started_at: h(0), ended_at: h(10) }, { case_id: '2', state: 'done', started_at: h(0), ended_at: h(30) }, { case_id: '3', state: 'running', started_at: h(800) }, { case_id: '4', state: 'cancelled', started_at: h(0) }]
  let s = 0
  const e = (c, id, a, b, more = {}) => ({ seq: ++s, kind: 'step', case_id: c, step_id: id, step_name: id, todo_id: `${c}${id}${s}`, rev: 1, started_at: h(a), at: h(b), body: {}, ...more })
  const way = (toId) => ({ body: { way: { kind: 'flow', toId, toName: toId } } })
  const events = [e('1', 'a', 0, 2, way('승인')), e('2', 'a', 0, 4, way('반려')), e('2', 'a', 5, 11, way('승인')), e('3', 'a', 800, 808), e('4', 'a', 0, 99), e('1', 'b', 2, 10)]
  const C = ST.common({ cases, events, steps: [{ id: 'a', name: '검토' }, { id: 'b', name: '승인' }], now: [{ case_id: '3', step_id: 'b', step_name: '승인' }] })
  assert.deepEqual(C.cases, { total: 3, running: 1, done: 2, early: 0, cancelled: 1 })
  assert.equal(C.finish.median, 20)
  assert.deepEqual([C.steps[0].done, C.steps[0].cases, C.steps[0].again, C.steps[0].median, C.steps[1].now], [4, 3, 1, 5, 1])
  assert.deepEqual(C.ways[0].options.map((o) => [o.label, o.n, o.share]), [['승인', 2, 66.7], ['반려', 1, 33.3]]); assert.equal(C.ways[0].none, 1)
  assert.deepEqual(C.months.map((m) => [m.month, m.started, m.ended]), [['2026-10', 2, 2], ['2026-11', 1, 0]])
  const objects = [['1', 100, 50, '소개', '2026-01-03'], ['2', 200, 10, '소개', '2026-03-03'], ['3', 300, 100, '홈페이지', '']].map(([c, amount, chance, channel, due]) => ({ id: c, type: 'deal', cases: [c], vals: { amount, chance, channel, ...(due ? { due } : {}) } }))
  const m = M.normalize(clone(MAPPING), steps)
  const own = (list, map = m) => ST.own({ stats: map.stats, mapping: map, objects: list, events, cases, now: [] })
  const r = own(objects)
  assert.equal(r[0].value, 600); assert.equal(r[1].value, 50 + 20 + 300)
  assert.deepEqual(r[2].groups.map((g) => [g.label, g.value]), [['소개', 2], ['홈페이지', 1]])
  assert.deepEqual(r[3].months.map((x) => x.n), [1, 0, 1])
  const guarded = clone(m); guarded.objects[0].fields.find((f) => f.key === 'amount').sensitive = true
  assert.equal(own(objects, guarded)[0].value, 600)
  assert.deepEqual([own(objects.slice(0, 2), guarded)[0].few, own(objects.slice(0, 2), guarded)[0].value], [true, undefined])
  // one record three cases share is one value, not three
  assert.equal(own([{ ...objects[0], cases: ['1', '2', '3'] }], guarded)[0].few, true)
  // what is hidden does not come out by subtraction: groups of 3 and 1 → none of them, and nothing for a chosen period
  const cut = clone(guarded); cut.stats = [{ id: 's1', kind: 'sum', object: 'deal', field: 'amount', by: 'channel', label: 'x' }, cut.stats[0]]
  const rows4 = ['소개', '소개', '소개', '홈페이지'].map((channel, i) => ({ id: `r${i}`, type: 'deal', cases: [`c${i}`], vals: { amount: 10 + i, channel } }))
  const ask = (o) => ST.own({ stats: cut.stats, mapping: cut, objects: rows4, events: [], cases: [], now: [], ...o })
  assert.deepEqual([ask({})[0].few, ask({})[0].groups, ask({})[1].value], [true, undefined, 46])
  assert.deepEqual(ask({ ranged: true }).map((x) => [x.whole, x.value, x.groups]), [[true, undefined, undefined], [true, undefined, undefined]])
  const all4 = ask({ ranged: true, open: new Set(rows4.map((x) => x.id)) }); assert.deepEqual([all4[0].groups[0].value, all4[1].value], [33, 46])
  // their own two of three: the total would leave the third
  assert.equal(ST.own({ stats: [cut.stats[1]], mapping: cut, objects: rows4.slice(0, 3), events: [], cases: [], now: [], open: new Set(['r0', 'r1']) })[0].few, true)
  // the months of a sensitive date are its values
  const dated = clone(m); dated.objects[0].fields.find((f) => f.key === 'due').sensitive = true
  const due = (open) => ST.own({ stats: dated.stats, mapping: dated, objects: rows4.map((x) => ({ ...x, vals: { due: '2026-03-01' } })), events: [], cases: [], now: [], open: new Set(open) })[3]
  assert.deepEqual([due([]).sealed, due([]).months, due(['r0', 'r1', 'r2', 'r3']).months], [true, undefined, [{ month: '2026-03', n: 4 }]])
  // groups are named by the values themselves: of a sensitive item, only for who may see it on every one of them
  const by = clone(m); by.objects[0].fields.find((f) => f.key === 'channel').sensitive = true
  const four = [...objects, { ...objects[0], id: '5', cases: ['5'] }]
  const see = (open) => ST.own({ stats: by.stats, mapping: by, objects: four, events, cases, now: [], open: new Set(open) })[2]
  assert.deepEqual([see([]).sealed, see(['1', '2', '3']).groups], [true, undefined])
  assert.deepEqual(see(['1', '2', '3', '5']).groups.map((g) => [g.label, g.value]), [['소개', 3]])
})

test('REC-U-08 look-alikes are candidates by spelling only', () => {
  const others = [{ id: '1', name: '바다상사' }, { id: '2', name: '가나정밀' }, { id: '3', name: '(주)바다 상사' }]
  assert.deepEqual(G.lookAlikes('바다상사㈜', others).sort(), ['1', '3'])
  assert.deepEqual(G.lookAlikes('한빛유통', others), [])
})

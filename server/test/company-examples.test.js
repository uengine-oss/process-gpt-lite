// 회사 예제 넷의 명세 — 갈림길 규칙 · 가는 곳 · 두 엔진의 같은 끝 · 회사 자료 꾸러미 · 양식 칸의 key (change company-process-examples).
// 부르는 것 없음(DB · 모델 없음).
import test from 'node:test'
import assert from 'node:assert/strict'
import * as X from '../lib/examples/company/index.js'
import { SAMPLES, PICKS } from '../lib/examples/company/samples.js'
import { defBpmn } from '../lib/examples/company/bpmn.js'
import { fromDefinition } from '../lib/stepUi/ways.js'
import { evalCond, scopeOf } from '../lib/stepUi/cond.js'
import { stepFields } from '../lib/stepUi/fields.js'
import { fieldsOfStep } from '../lib/sor/sources.js'
import { check } from '../lib/sor/bind.js'
import { check as checkQuery } from '../lib/sor/query.js'
import { actId } from '../lib/ontology/run.js'

const J = (v) => (typeof v === 'string' ? JSON.parse(v || '{}') : v || {})
// (processes.js getDefinition's shape, as ways.js reads it)
const shaped = (d) => ({ steps: [...d.activities.map((a) => ({ id: a.id, name: a.name, kind: 'human', type: a.type })), ...d.gateways.map((g) => ({ id: g.id, name: g.name, kind: 'gateway', type: g.type })), ...d.events.map((e) => ({ id: e.id, name: e.name, kind: e.type === 'endEvent' ? 'end' : 'start' }))],
  flows: d.sequences.map((s) => ({ id: s.id, source: s.source, target: s.target, condition: s.condition, properties: s.properties })) })
const recSteps = (spec, kind) => { const d = X.definitionOf(spec), forms = X.formsOf(spec)
  return spec.steps.map((s) => (kind === 'def'
    ? { id: s.id, name: s.name, fields: fieldsOfStep(d.activities.find((a) => a.id === s.id), forms.find((f) => f.step === s.id)) }
    : { id: actId(s.name), name: s.name, fields: fieldsOfStep({ outputs: [...(s.fields || []).map((f) => ({ name: f.text, key: f.key, type: f.type, options: f.options?.map((o) => (Array.isArray(o) ? o[1] : o)) })), ...(s.doc ? [{ name: s.doc.name, key: s.doc.key, format: s.doc.format }] : [])] }, null) })) }

for (const spec of X.EXAMPLES) {
  test(`CPE-R-01 ${spec.name}: 갈림길을 적는 규칙`, () => {
    const d = X.definitionOf(spec), forms = X.formsOf(spec).map((f) => f.id)
    assert.ok(d.gateways.length)
    for (const g of d.gateways) {
      assert.equal(g.type, 'exclusiveGateway')
      const into = d.sequences.filter((s) => s.target === g.id), outs = d.sequences.filter((s) => s.source === g.id)
      assert.equal(into.length, 1, '갈림길 바로 앞에 합류가 없다')
      assert.equal(into[0].name + into[0].condition, '', '들어가는 선에는 이름이 없다')
      const ps = outs.map((o) => J(o.properties)), n = ps.map((p) => p.priority)
      assert.ok(n.every(Number.isInteger) && new Set(n).size === n.length, '우선순위는 서로 다른 정수')
      const rest = ps.filter((p) => p.isDefault)
      assert.equal(rest.length, 1); assert.equal(scopeOf(rest[0].conditionFunction, forms).expr, 'True'); assert.equal(rest[0].priority, Math.max(...n))
      for (const p of ps) { const s = scopeOf(p.conditionFunction, forms); assert.ok(forms.includes(s.scope), p.conditionFunction); assert.notEqual(evalCond(s.expr, { decision: 'x' }), null) }
    }
  })

  test(`CPE-R-02 ${spec.name}: 모든 길이 어디로 가는지 확실하다`, () => {
    const d = X.definitionOf(spec), forms = X.formsOf(spec), def = shaped(d)
    const formFields = new Map(forms.map((f) => [f.id, f.fields.map((x) => x.key)]))
    for (const s of spec.steps) {
      const form = forms.find((f) => f.step === s.id), W = fromDefinition(def, s.id, form, { formFields })
      assert.equal(W.sure, true, s.name)
      if (!s.ways) continue
      assert.deepEqual(W.ways.map((w) => [w.value, w.to]), s.ways.map((w) => [w.value, w.to]), s.name)
      for (const w of s.ways) { const got = W.ways.find((x) => x.value === w.value); assert.equal(got.label, w.label); assert.equal(got.kind, w.kind); assert.equal(!!got.needsReason, w.kind === 'reject'); assert.deepEqual(got.roles || [], w.roles || []) }
    }
    // every step is reached from the first, and the end from every step
    const next = (id) => { const s = X.stepBy(spec, id); return s ? s.ways ? s.ways.map((w) => w.to) : [s.next || X.END] : [] }
    const reach = (from) => { const seen = new Set([from]), todo = [from]; while (todo.length) for (const n of next(todo.pop())) if (!seen.has(n)) { seen.add(n); todo.push(n) } return seen }
    assert.deepEqual([...reach(spec.steps[0].id)].sort(), [...spec.steps.map((s) => s.id), X.END].sort())
    for (const s of spec.steps) assert.ok(reach(s.id).has(X.END), s.name)
  })

  test(`CPE-R-03 ${spec.name}: 지도의 흐름은 정의와 같은 곳으로 간다 · 역할이 갈리는 단추가 있다`, () => {
    const M = X.mapOf(spec), name = (id) => (id === X.END ? '__end__' : X.stepBy(spec, id).name)
    for (const s of spec.steps) {
      const got = M.next.filter((e) => e.from === s.name)
      assert.deepEqual(new Set(got.map((e) => e.to)), new Set((s.ways || [{ to: s.next || X.END }]).map((w) => name(w.to))), s.name)
      assert.equal(new Set(got.map((e) => e.to)).size, got.length, `${s.name}: 지도에서는 같은 곳으로 가는 길이 하나다`)
      assert.equal(X.mapActId(s.name), actId(s.name))
    }
    const roles = new Set(spec.roles.map((r) => r.name))
    for (const s of spec.steps) { assert.ok(roles.has(s.role)); for (const w of s.ways || []) for (const r of w.roles || []) assert.ok(roles.has(r)) }
    assert.ok(spec.steps.some((s) => s.ways?.some((w) => w.roles?.length)))
  })

  test(`CPE-R-04 ${spec.name}: 화면의 칸과 업무 기록의 칸이 같은 key 다`, () => {
    for (const f of X.formsOf(spec)) {
      const step = X.stepBy(spec, f.step), ui = stepFields({ form: f }).map((x) => x.key), rec = recSteps(spec, 'def').find((x) => x.id === f.step).fields.map((x) => x.key)
      assert.deepEqual(rec, f.fields.map((x) => x.key)); for (const k of ui) assert.ok(rec.includes(k), `${step.name}.${k}`)
      const outs = recSteps(spec, 'map').find((x) => x.name === step.name).fields.map((x) => x.key)
      assert.deepEqual(outs, rec.filter((k) => !['decision', 'decision_reason'].includes(k)), step.name)
    }
  })

  for (const kind of ['def', 'map']) test(`CPE-R-05 ${spec.name}: 회사 자료 꾸러미가 정의와 맞는다 (${kind})`, () => {
    const pack = X.packOf(spec, kind), steps = recSteps(spec, kind), p = check({ tables: [] }, steps, pack)
    assert.equal(p.links.length, pack.links.length); assert.deepEqual(p.owns, X.tableIds(spec)); assert.equal(p.ops.length, pack.ops.length)
    assert.ok(pack.queries.length <= 10); for (const x of pack.queries) assert.doesNotThrow(() => checkQuery(p.after, x.plan), x.name)
    for (const o of pack.ops) for (const c of o.columns) assert.equal(typeof c.sensitive, 'boolean', `${o.label}.${c.label}`)
    // nothing of a form is left out unsaid
    for (const s of steps) for (const f of s.fields) assert.ok([...pack.links, ...p.ignored].some((l) => l.step === s.id && l.source === f.key), `${s.name}.${f.key}`)
    // a button's value is one of its column's choices, so what was pressed is always kept
    for (const s of kind === 'def' ? spec.steps.filter((x) => x.decisionRec) : []) for (const rec of [s.decisionRec].flat()) { const [t, c] = rec.split('.'), col = spec.tables.find((x) => x.key === t).columns.find((x) => x.key === c); for (const w of s.ways) assert.ok(col.choices.some((x) => x.value === w.value), `${s.name} ${w.value}`) }
    // the customer is somebody else's: a cell that picks, never a table of its own
    if (spec.needs) { const c = p.after.tables.find((t) => t.id === spec.tables[0].id).columns.find((x) => x.ref?.table === 't-customer'); assert.ok(c); assert.ok(pack.links.some((l) => l.column === c.id)); assert.ok(!pack.links.some((l) => l.table === 't-customer')); assert.ok(!p.owns.includes('t-customer')) }
  })

  test(`CPE-R-06 ${spec.name}: 보기용 건은 정의대로 간다 · 그림이 그려진다`, () => {
    for (const s of SAMPLES[spec.id]) {
      let at = spec.steps[0].id
      for (const [id, values, choice, , why] of s.path) {
        assert.equal(id, at, s.name); const step = X.stepBy(spec, id), w = choice ? X.wayOf(step, choice) : null
        assert.equal(!!w, !!step.ways, `${s.name} ${id}`); assert.equal(w?.kind === 'reject', !!why, `${s.name} ${id}`)
        for (const [k, v] of Object.entries(values)) { const f = step.fields.find((x) => x.key === k); assert.ok(f, `${id}.${k}`); if (f.options) assert.ok(f.options.some((o) => (Array.isArray(o) ? o[0] : o) === v), `${id}.${k}=${v}`) }
        at = w ? w.to : step.next || X.END
      }
    }
    assert.match(defBpmn(X.definitionOf(spec)), /<(bpmn:)?definitions/)
  })
}

test('CPE-R-07 고객 테이블은 어느 꾸러미에서나 같은 하나다 · 보기용 건의 고객은 모두 등록된 고객이다', () => {
  const ops = ['def', 'map'].flatMap((k) => X.EXAMPLES.filter((x) => x.needs).map((x) => X.packOf(x, k).ops.find((o) => o.id === 't-customer')))
  for (const o of ops) assert.deepEqual(o, X.packOf(X.exampleOf('customer-register')).ops[0])
  const names = new Set(SAMPLES['customer-register'].map((s) => s.path[0][1].name))
  for (const [id, cell] of Object.entries(PICKS)) for (const s of SAMPLES[id]) assert.ok(names.has(s.path[0][1][cell]), s.name)
})

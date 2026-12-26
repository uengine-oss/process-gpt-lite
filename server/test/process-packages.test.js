// 프로세스 패키지 넷의 명세 — 갈림길 규칙 · 가는 곳 · 두 엔진의 같은 끝 · 회사 자료 꾸러미 · 양식 칸의 key (CPE-R), 그리고 패키지의 형식(PKG-U)
// (change company-process-examples).
// 부르는 것 없음(DB · 모델 없음).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as X from './fixtures/packages.mjs'
import * as F from '../lib/packages/format.js'
import { defBpmn } from '../lib/packages/bpmn.js'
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
    for (const l of kind === 'def' ? pack.links.filter((x) => x.source === 'decision') : []) { const col = pack.ops.find((o) => o.id === l.table).columns.find((c) => c.id === l.column); for (const w of X.stepBy(spec, l.step).ways) assert.ok(col.choices.some((x) => x.value === w.value), `${l.step} ${w.value}`) }
    // the customer is somebody else's: a cell that picks, never a table of its own
    if (spec.needs.length) { const c = p.after.tables.find((t) => t.id === X.tableIds(spec)[0]).columns.find((x) => x.ref?.table === 't-customer'); assert.ok(c); assert.ok(pack.links.some((l) => l.column === c.id)); assert.ok(!pack.links.some((l) => l.table === 't-customer')); assert.ok(!p.owns.includes('t-customer')) }
  })

  test(`CPE-R-06 ${spec.name}: 그림이 그려지고, 단계가 쓰는 스킬이 정의와 지도에 있다`, () => {
    const d = X.definitionOf(spec); assert.match(defBpmn(d), /<(bpmn:)?definitions/)
    for (const s of spec.steps.filter((x) => x.skills)) { assert.deepEqual(d.activities.find((a) => a.id === s.id).skills, s.skills); assert.ok(X.taskMd(s).includes(`skills: [${s.skills.join(', ')}]`)) }
    assert.ok(spec.steps.some((s) => s.skills))
  })
}

test('CPE-R-07 고객 테이블은 어느 꾸러미에서나 같은 하나다', () => {
  const ops = ['def', 'map'].flatMap((k) => X.EXAMPLES.filter((x) => x.needs.length).map((x) => X.packOf(x, k).ops.find((o) => o.id === 't-customer')))
  assert.equal(ops.length, 4); for (const o of ops) assert.deepEqual(o, X.packOf(X.exampleOf('customer-register')).ops[0])
})

// ---------- the format: only what is written in FORMAT.md is taken ----------
const base = () => X.filesIn(path.join(X.ROOT, 'customer-register'))
const read = (change) => { const f = base(); change(f); return F.readPackage(f, { dir: 'customer-register' }) }
const refused = (at, change, what) => assert.throws(() => read(change), (e) => { assert.ok(e instanceof F.FormatError, e.stack); assert.ok(e.problems.some((p) => p.at.includes(at)), `${what || at}: ${e.message}`); assert.ok(e.problems.every((p) => p.ko && p.en)); return true })
const json = (p, fn) => (f) => { const v = JSON.parse(f.get(p).toString()); fn(v); f.set(p, Buffer.from(JSON.stringify(v))) }
const DEF = 'process/process-definition.json', FORM = 'forms/company_customer_register_a_register_form.json', T = 'data/tables.json', MD = 'skills/customer-duplicate-check/SKILL.md'

test('PKG-U-01 네 패키지는 형식에 맞고, 다시 만든 정의가 파일과 똑같다', () => {
  for (const p of X.PACKAGES) { assert.equal(F.differs(p.def, X.definitionOf(p.spec)), null); assert.match(p.digest, /^[0-9a-f]{64}$/) }
  assert.equal(X.packageOf('customer-register').digest, X.packageOf('customer-register').digest)
  assert.ok(F.newer('1.10.0', '1.9.9')); assert.ok(!F.newer('1.0.0', '1.0.0')); assert.ok(!F.newer('1.0.0', '2.0.0'))
})
test('PKG-U-02 있어서는 안 되는 파일 · 자리를 벗어나는 이름을 받지 않는다', () => {
  for (const p of ['../x.md', 'skills/a/../../x.md', '/etc/x', 'skills/customer-duplicate-check/run.py', 'skills/customer-duplicate-check/run.sh', 'skills/customer-duplicate-check/.git/config', 'forms/a.html', 'data/seed.sql', 'package.json', 'skills\\\\a.md', 'MANIFEST.json', 'skills/customer-duplicate-check/skill.md']) refused(p, (f) => f.set(p, Buffer.from('x')))
  refused(MD, (f) => f.set(MD, Buffer.from([0xff, 0xfe, 0x00]))); refused(MD, (f) => f.set(MD, Buffer.alloc(F.LIMITS.fileBytes + 1, 97)))
  refused('/', (f) => { for (let i = 0; i < F.LIMITS.files; i++) f.set(`skills/customer-duplicate-check/n${i}.md`, Buffer.from('x')) })
  refused('/', (f) => { for (let i = 0; i < 6; i++) f.set(`skills/customer-duplicate-check/n${i}.md`, Buffer.alloc(199 * 1024, 97)) })
})
test('PKG-U-03 정의에는 사람의 단계와 정해진 식만 있다', () => {
  const act = (fn) => json(DEF, (d) => fn(d.activities[0], d))
  refused('type', act((a) => { a.type = 'scriptTask' })); refused('tool', act((a) => { a.tool = 'mcp:run' })); refused('customProperties', act((a) => { a.customProperties = [{ name: 'x' }] })); refused('.pythonCode', act((a) => { a.pythonCode = 'import os' })); refused('.agent', act((a) => { a.agent = 'x' }))
  refused('conditionFunction', json(DEF, (d) => { const s = d.sequences.find((x) => x.source.startsWith('gw_')); s.properties = s.properties.replace("decision == 'ok'", '__import__(1)') }))
  refused('sequences', json(DEF, (d) => { d.sequences.find((x) => x.target === 'a_check').target = 'nowhere' })); refused('skills', act((a) => { a.skills = ['no-such-skill'] })); refused('roles', json(DEF, (d) => { d.roles[0].endpoint = 'someone' })); refused('role', act((a) => { a.role = '없는 역할' }))
})
test('PKG-U-04 양식은 칸만 적는다 — 화면 코드는 받지 않는다', () => {
  refused('.html', json(FORM, (v) => { v.html = '<script>1</script>' })); refused('type', json(FORM, (v) => { v.fields[0].type = 'html' })); refused('key', json(FORM, (v) => { v.fields[0].key = "a'] = 1" })); refused(FORM, (f) => f.delete(FORM))
  // what is written in a field's name stays words in the screen the server makes
  const p = read((f) => { json(FORM, (v) => { v.fields[2].text = `"><img src=x onerror='1'>` })(f) }), html = X.formHtml('x', p.forms[0].fields)
  assert.ok(!html.includes('<img')); assert.ok(html.includes('&lt;img src=x onerror=&#39;1&#39;>'))
})
test('PKG-U-05 테이블은 만들기만 한다 — SQL 도, 남의 테이블로 쓰기도 받지 않는다', () => {
  refused('ops[1]', json(T, (v) => v.ops.push({ op: 'drop_table', table: 't-customer' }))); refused('.sql', json(T, (v) => { v.ops[0].sql = 'drop table x' })); refused('.default', json(T, (v) => { v.ops[0].columns[0].default = 'now()' })); refused('name', json(T, (v) => { v.ops[0].name = 'x"; drop table y' })); refused('kind', json(T, (v) => { v.ops[0].columns[0].kind = 'jsonb' }))
  refused('ref', json(T, (v) => { delete v.ops[0].columns[1].kind; delete v.ops[0].columns[1].choices; v.ops[0].columns[1].ref = 't-somewhere' })); refused('links', json(T, (v) => { v.owns = [] })); refused('links', json(T, (v) => { v.links.pop() })); refused('rows', json(T, (v) => { v.rows = [{ name: '실제 고객' }] }))
})
test('PKG-U-06 이름 · 버전 · 스킬의 머리말', () => {
  const m = (fn) => json('manifest.json', fn)
  refused('componentId', m((v) => { v.componentId = 'other' })); refused('version', m((v) => { v.version = '1.0' })); refused('schemaVersion', m((v) => { v.schemaVersion = 2 })); refused('tenant_id', m((v) => { v.tenant_id = 'x' })); refused('__proto__', (f) => f.set('manifest.json', Buffer.from(f.get('manifest.json').toString().replace('{', '{"__proto__": {"a": 1},'))))
  refused(MD, (f) => f.set(MD, Buffer.from(f.get(MD).toString().replace('name: customer-duplicate-check', 'name: else')))); refused(MD, (f) => f.set(MD, Buffer.from(f.get(MD).toString().replace('---\n\n#', 'allowed-tools: Bash\n---\n\n#'))))
})
test('PKG-U-09 패키지 저장소에 있는 것과 여기의 사본이 같다', { skip: fs.existsSync(path.join(import.meta.dirname, '../../../process-gpt-packages/packages')) ? false : '패키지 저장소가 옆에 없다' }, () => {
  const repo = path.join(import.meta.dirname, '../../../process-gpt-packages')
  assert.equal(F.digestOf(X.filesIn(path.join(repo, 'packages'))), F.digestOf(X.filesIn(X.ROOT)), 'packages/ → server/test/fixtures/process-packages/')
  for (const f of ['format.js', 'spec.js']) assert.equal(fs.readFileSync(path.join(repo, 'tools/lib', f), 'utf8'), fs.readFileSync(path.join(import.meta.dirname, '../lib/packages', f), 'utf8'), f)
})

// 회사 예제 넷을 켜고 두 엔진에서 끝까지 돌린다 — 실제 DB(로컬 Supabase, 이 시험만의 회사) · 실제 경로 (change company-process-examples).
// 엔진은 e2e/lib/fakeCompletion.js(조건 식을 셈한다), 회사 지도는 메모리 대역, 모델은 부르지 않는다(부르면 빈 답).
//   CPE-I-01 켜기는 관리자만 · 역할마다 사람이 있어야 한다 · 두 번 켜도 덮지 않는다 · 함께 눌러도 하나
//   CPE-W-01~04 (def) 예제마다 모든 길: 시작 → 끝 · 돌아가는 길 · 까닭을 적고 끝내는 길 · 길마다 그 역할의 사람만
//   CPE-W-11~14 (map) 같은 길, 같은 끝 · CPE-W-21~24 (snap) 지도의 프로세스가 스냅샷 정의로 돌 때(제품의 기본)
//   CPE-I-02 지도에 넣다 끊긴 뒤 다시 켜기 · CPE-W-31 스냅샷 정의로 도는 건의 초안(앞 단계의 값 · 저절로 쓰기)
//   CPE-C-01 고객사 등록 → 영업의 고객 칸에서 고르기 → 회차마다 한 줄 → 통계 · CPE-C-02 같은 테이블은 한 엔진의 프로세스만 맡는다 · CPE-C-03 지도의 건도 같은 테이블에
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/company-examples-run.integration.test.js  (needs the local Supabase)
import test, { after, before, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `cpe-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_ONTO_ENGINE: 'map', PRO_STEP_UI: 'off',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_MINER_URL: '', PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
})
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const X = await import('../lib/examples/company/index.js')
const W = await import('../lib/boards/work.js')
const { actId } = await import('../lib/ontology/run.js')
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js')
const { dropHome } = await import('./fixtures/sor.mjs')
const { startFakeCompletion } = await import('../../e2e/lib/fakeCompletion.js')
G.seed(TENANT, { tasks: [], processes: [], next: [], roles: [] })
const up = await q('select 1').then(() => true, () => false)
const LIMIT = { timeout: 240_000, skip: up ? false : 'no database' }
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => (String(url).startsWith(config.llm.baseUrl) ? Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] }) : real(url, init))

const NAMES = ['윤가람', '정하윤', '한서윤', '도윤서', '오세린']
const people = []
let ADMIN, fc, base, server
async function person(name, isAdmin = false) {
  const id = crypto.randomUUID(), email = `pro-cpe-${id.slice(0, 8)}@example.test`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, name, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  return { id, email, name }
}
before(async () => {
  if (!up) return
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  for (const n of NAMES) people.push(await person(n))
  ADMIN = await person('문관리', true)
  fc = await startFakeCompletion({ q })
  config.completionUrl = fc.url
  const express = (await import('express')).default
  const auth = (req, res, next) => { const me = [...people, ADMIN].find((x) => x.id === req.headers['x-test-user']); if (!me) return res.status(401).json({ error: 'unauthorized' }); req.user = { ...me }; req.session = {}; next() }
  const app = express()
  app.use(express.json())
  for (const [f, n] of [['process', 'processRoutes'], ['boards', 'boardRoutes'], ['ontology', 'ontologyRoutes'], ['examples', 'exampleRoutes'], ['sor', 'sorRoutes']]) app.use('/api', (await import(`../routes/${f}.js`))[n](auth))
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message, code: err.code }))
  server = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  base = `http://127.0.0.1:${server.address().port}/api`
})
after(async () => {
  globalThis.fetch = real
  server?.close()
  await fc?.close()
  if (up) {
    const ids = [...people, ADMIN].map((x) => x.id)
    const insts = (await q('select proc_inst_id as id from bpm_proc_inst where tenant_id=$1', [TENANT])).map((r) => r.id)
    const cases = (await q('select id::text as id from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])).map((r) => r.id)
    for (const c of cases) for (const t of ['pro_case_steps', 'pro_case_runs']) await q(`delete from ${t} where case_id::text=$1`, [c]).catch(() => {})
    for (const t of ['events', 'pro_step_ui']) await q(`delete from ${t} where proc_inst_id = any($1)`, [insts]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [ids]).catch(() => {})
    await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
    for (const t of ['todolist', 'bpm_proc_inst', 'form_def', 'proc_def', 'pro_po_cases', 'pro_role_assignments', 'pro_team_members', 'pro_case_lanes', 'pro_run_settings', 'notifications', 'handover_events', 'pro_policy_decisions', 'pro_onto_answers', 'pro_onto_task_defs']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const c of await q(`select schema_name from pro_sor_connections where tenant_id=$1 and kind='inside'`, [TENANT]).catch(() => [])) await dropHome(pool, c.schema_name)
    for (const t of ['pro_sor_issues', 'pro_sor_outbox', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs', 'pro_sor_owners', 'pro_sor_processes', 'pro_sor_connections']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
    await q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
})

async function call(who, method, p, body) {
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': who.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const workOf = async (who, inst) => (await W.workOf(who, inst)).work
const rolesFor = (spec) => Object.fromEntries(spec.roles.map((r, i) => [r.name, people[i].id]))
const holderOf = (spec, step) => people[spec.roles.findIndex((r) => r.name === step.role)]
// a value of each kind, made up here
const SAY = { text: (f) => `${f.text} 값`, textarea: (f) => `${f.text} 내용`, number: () => 12, date: () => '2027-01-08' }
// (a choice on a screen of the step's own — the map's — is a list; on the step's form, its value)
const cells = {}
const typed = (step) => (step.fields || []).filter((f) => f.type !== 'file')
const valuesOf = (step, kind) => Object.fromEntries(typed(step).map((f) => { if (cells[f.key]) return [f.key, cells[f.key]]; const o = f.options && (Array.isArray(f.options[0]) ? f.options[0][kind !== 'def' ? 1 : 0] : f.options[0]); return [f.key, f.options ? (kind !== 'def' ? [o] : o) : SAY[f.type](f)] }))
const press = (work, w, reason) => {
  const cs = work.screen.uiPlain.createSurface, b = cs.components.find((c) => c.component === 'Button' && c.action.event.name === w.event)
  return { a2ui: { version: '1.0', action: { surfaceId: cs.surfaceId, name: w.event, sourceComponentId: b.id, timestamp: new Date().toISOString(), context: {} } }, ...(reason ? { decision: { reason } } : {}) }
}
const open = async (inst) => (await q(`select id::text as id, activity_id, activity_name, user_id from todolist where proc_inst_id=$1 and status::text not in ('DONE','SUBMITTED','CANCELLED')`, [inst]))
const stateOf = async (inst) => (await q('select status::text as s from bpm_proc_inst where proc_inst_id=$1', [inst]))[0].s

async function begin(spec, kind) {
  const first = spec.steps[0], who = holderOf(spec, first)
  if (kind === 'def') {
    const r = await call(who, 'POST', `/processes/${spec.pid}/start`, { values: valuesOf(first) })
    assert.equal(r.status, 200, JSON.stringify(r.body))
    return r.body.instId
  }
  // (snap: the map's process as the product runs it by default — a snapshot definition on Process GPT's engine)
  process.env.PRO_ONTO_ENGINE = kind === 'snap' ? 'bpm' : 'map'
  const r = await call(who, 'POST', '/ontology/cases', { proc: spec.mapKey, entry: first.name, body: '가나정밀에서 온 새 일', typed: true })
  process.env.PRO_ONTO_ENGINE = 'map'
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const inst = (await q('select instances from pro_po_cases where id=$1', [r.body.caseId]))[0].instances[0]
  await stepOn(spec, kind, inst, first, null)
  return inst
}
// one step by its holder, by the button that goes to `to` — and what everyone else sees at it
async function stepOn(spec, kind, inst, step, way, { others = false } = {}) {
  const who = holderOf(spec, step), w = await workOf(who, inst)
  assert.deepEqual([w.state, w.step.name], ['mine', step.name], `${spec.id} ${kind}`)
  assert.deepEqual((kind === 'def' ? w.form.fields.filter((f) => !['decision', 'decision_reason', w.doc?.key].includes(f.key)) : [...(w.screen.refs || []), ...w.screen.fields]).map((f) => f.key), typed(step).map((f) => f.key), step.name)
  if (step.doc) assert.deepEqual([w.doc.key, w.doc.format, w.doc.label], [step.doc.key, step.doc.format, step.doc.name], step.name)
  const target = way ? (way.to === X.END ? null : X.stepBy(spec, way.to).name) : null
  let b = w.screen.ways[0]
  if (way) {
    b = w.screen.ways.find((x) => (kind === 'def' ? x.value === way.value : (x.toName || null) === target))
    assert.ok(b, `${step.name}: ${way.label} 없음 — ${w.screen.ways.map((x) => `${x.label}→${x.toName}`)}`)
    assert.equal(b.toName, target); assert.deepEqual(b.roles || [], way.roles || [])
  } else if (kind !== 'def') b = w.screen.ways.find((x) => x.kind === 'go') || b
  assert.ok(!w.screen.locked.some((l) => l.action === `way:${b.event}`), `${step.name}: 맡은 사람의 단추가 꺼져 있다`)
  if (others) for (const p of people.slice(0, spec.roles.length).filter((x) => x.id !== who.id)) {
    const seen = await workOf(p, inst).catch(() => null)
    if (!seen) continue
    assert.notEqual(seen.state, 'mine'); assert.equal(seen.screen.locked.length, seen.screen.ways.length, `${step.name}: ${p.name}`)
    assert.equal((await call(p, 'POST', `/todos/${w.todoId}/submit`, { values: valuesOf(step, kind), ...press(w, b, '까닭') })).status, 403)
  }
  if (b.needsReason) assert.equal((await call(who, 'POST', `/todos/${w.todoId}/submit`, { values: valuesOf(step, kind), ...press(w, b) })).status, 400, '까닭 없이는 끝나지 않는다')
  const r = await call(who, 'POST', `/todos/${w.todoId}/submit`, { values: valuesOf(step, kind), ...press(w, b, b.needsReason ? '지금은 하지 않기로 했어요' : '') })
  assert.equal(r.status, 200, `${step.name}: ${JSON.stringify(r.body)}`)
  const out = Object.values((await q('select output from todolist where id=$1', [w.todoId]))[0].output)[0]
  if (way) { assert.equal(out.a2ui.way.toName, target); if (b.needsReason) assert.equal(out.a2ui.way.reason, '지금은 하지 않기로 했어요') }
  for (const f of typed(step)) assert.ok(out[f.key] !== undefined, `${step.name}.${f.key}`)
  return b
}
// every way of every split, each by its own case: the shortest way there, the way itself, then the usual ways to the end
const usual = (s) => (s.ways ? [...s.ways].filter((w) => w.kind !== 'back').sort((a, b) => b.p - a.p)[0] : null)
function pathTo(spec, id) {
  const seen = new Map([[spec.steps[0].id, []]]), todo = [spec.steps[0].id]
  while (todo.length) { const at = todo.shift(); if (at === id) return seen.get(at); const s = X.stepBy(spec, at); for (const w of s.ways || [{ to: s.next || X.END }]) if (w.to !== X.END && !seen.has(w.to)) { seen.set(w.to, [...seen.get(at), [s, s.ways ? w : null]]); todo.push(w.to) } }
  assert.fail(id)
}
async function walk(spec, kind, split, way) {
  const inst = await begin(spec, kind), path = [...pathTo(spec, split.id), [split, way]].slice(1)
  let at = null
  for (const [s, w] of path) { await stepOn(spec, kind, inst, s, w, { others: s === split }); at = w ? w.to : s.next || X.END }
  for (let i = 0; at !== X.END; i++) {
    assert.ok(i < 20, '끝나지 않는다')
    assert.deepEqual((await open(inst)).map((x) => x.activity_name), [X.stepBy(spec, at).name])
    const s = X.stepBy(spec, at), w = usual(s)
    await stepOn(spec, kind, inst, s, w); at = w ? w.to : s.next || X.END
  }
  assert.deepEqual([(await open(inst)).length, await stateOf(inst)], [0, 'COMPLETED'], `${split.name} · ${way.label}`)
}

test('CPE-I-01 켜기는 관리자만, 역할마다 사람이 있어야 하고, 두 번 넣지 않는다', LIMIT, async () => {
  const spec = X.EXAMPLES[0]
  assert.equal((await call(people[0], 'GET', '/examples')).status, 403)
  assert.equal((await call(people[0], 'POST', `/examples/${spec.id}/install`, { roles: rolesFor(spec) })).status, 403)
  const l = await call(ADMIN, 'GET', '/examples')
  assert.equal(l.status, 200, JSON.stringify(l.body)); assert.equal(l.body.examples.length, 4)
  assert.deepEqual(l.body.examples.map((e) => e.with.map((x) => x.name)), [[], ['고객사 등록'], ['고객사 등록'], []])
  const none = await call(ADMIN, 'POST', `/examples/${spec.id}/install`, { roles: { ...rolesFor(spec), PO: '' } })
  assert.deepEqual([none.status, none.body.code], [400, 'role'])
  assert.equal((await q('select 1 from proc_def where tenant_id=$1', [TENANT])).length, 0)
  const both = await Promise.all([0, 1].map(() => call(ADMIN, 'POST', `/examples/${spec.id}/install`, { roles: rolesFor(spec) })))
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both.map((r) => r.body)))
  await q(`update proc_def set name='우리 이름' where tenant_id=$1 and id=$2`, [TENANT, spec.pid])
  assert.equal((await call(ADMIN, 'POST', `/examples/${spec.id}/install`, { roles: rolesFor(spec) })).status, 409)
  assert.equal((await q('select name from proc_def where tenant_id=$1 and id=$2', [TENANT, spec.pid]))[0].name, '우리 이름')
  for (const s of X.EXAMPLES.slice(1)) assert.equal((await call(ADMIN, 'POST', `/examples/${s.id}/install`, { roles: rolesFor(s) })).status, 200)
  // a step of the same name on the map is somebody's own: nothing is put in, neither on the map nor among the roles
  const g = G.graph(TENANT), name = X.EXAMPLES[1].steps[2].name, size = () => [g.nodes.Task.size, g.nodes.Process.size, g.rels.length]
  g.nodes.Task ||= new Map(); g.nodes.Process ||= new Map()
  g.nodes.Task.set(name, { key: name, name, status: 'active', sources: '' })
  const was = size(), held = await call(ADMIN, 'POST', `/examples/${X.EXAMPLES[1].id}/install`, { roles: rolesFor(X.EXAMPLES[1]), engine: 'map' })
  assert.deepEqual([held.status, held.body.code, size()], [409, 'taken', was])
  assert.equal((await q('select 1 from pro_role_assignments where tenant_id=$1 and proc_def_id=$2', [TENANT, X.EXAMPLES[1].mapKey.toLowerCase()])).length, 0)
  g.nodes.Task.delete(name)
  for (const s of X.EXAMPLES) { const r = await call(ADMIN, 'POST', `/examples/${s.id}/install`, { roles: rolesFor(s), engine: 'map' }); assert.equal(r.status, 200, JSON.stringify(r.body)) }
  // it goes on the map as 「제안」: a step that goes to someone else waits for whoever started the case
  const spec1 = X.EXAMPLES[0], inst = await begin(spec1, 'map'), [w] = await open(inst)
  assert.equal(w.activity_name, '계획 검토'); assert.equal((await workOf(people[1], inst)).state, 'view')
  // an administrator takes it in, on the map's own way in (its check before that says what it finds)
  for (const s of X.EXAMPLES) {
    let r = await call(ADMIN, 'POST', '/ontology/processes/status', { key: s.mapKey, status: 'adopted', ack: true })
    if (r.status === 409) r = await call(ADMIN, 'POST', '/ontology/processes/status', { key: s.mapKey, status: 'adopted', ack: true, warnings: r.body.warnings })
    assert.equal(r.status, 200, JSON.stringify(r.body))
  }
  assert.deepEqual((await call(ADMIN, 'GET', '/examples')).body.examples.map((e) => e.on), X.EXAMPLES.map(() => ({ def: true, map: true })))
})

test('CPE-I-02 지도에 넣다 끊겨도 다시 켜면 마저 들어가고, 두 벌이 되지 않는다', LIMIT, async () => {
  const spec = X.EXAMPLES[1], g = G.graph(TENANT), whole = () => JSON.stringify([g.nodes.Task.size, g.nodes.Process.size, g.rels.length])
  const was = whole(), kept = { process: g.nodes.Process.get(spec.mapKey), rels: [...g.rels], status: g.nodes.Process.get(spec.mapKey).status }
  // it stopped after the steps and before the process itself was written: the steps and some of the flow are there
  const mine = new Set(spec.steps.map((s) => s.name))
  g.nodes.Process.delete(spec.mapKey)
  const cut = g.rels.filter((r) => ![r.from, r.to, r.a, r.b].some((x) => x === spec.mapKey || x?.key === spec.mapKey)), flow = cut.filter((r) => [r.from, r.a].some((x) => mine.has(x) || mine.has(x?.key)))
  assert.ok(flow.length > 3 && cut.length < g.rels.length, JSON.stringify(g.rels[0]))
  g.rels.length = 0; g.rels.push(...cut.filter((r) => !flow.slice(3).includes(r)))
  assert.notEqual(whole(), was)
  assert.equal((await call(ADMIN, 'GET', '/examples')).body.examples[1].on.map, false)
  const r = await call(ADMIN, 'POST', `/examples/${spec.id}/install`, { roles: rolesFor(spec), engine: 'map' })
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(whole(), was)
  // it stopped while the process was being linked to its steps: not on for anybody yet, and it goes on from there
  g.nodes.Process.get(spec.mapKey).status = 'gone'
  g.rels.splice(g.rels.findIndex((x) => x.type === 'HAS_TASK' && x.from === spec.mapKey), 1)
  assert.equal((await call(ADMIN, 'GET', '/examples')).body.examples[1].on.map, false)
  assert.equal((await call(ADMIN, 'POST', `/examples/${spec.id}/install`, { roles: rolesFor(spec), engine: 'map' })).status, 200); assert.equal(whole(), was)
  assert.equal(g.nodes.Process.get(spec.mapKey).status, 'suggested')
  // the roles can't be kept: it doesn't show either, so turning it on again isn't refused
  g.nodes.Process.get(spec.mapKey).status = 'gone'
  await q('alter table pro_role_assignments add constraint cpe_no_roles check (tenant_id <> $$' + TENANT + '$$) not valid')
  try { assert.equal((await call(ADMIN, 'POST', `/examples/${spec.id}/install`, { roles: rolesFor(spec), engine: 'map' })).status, 500) } finally { await q('alter table pro_role_assignments drop constraint cpe_no_roles') }
  assert.equal(g.nodes.Process.get(spec.mapKey).status, 'gone')
  assert.equal((await call(ADMIN, 'POST', `/examples/${spec.id}/install`, { roles: rolesFor(spec), engine: 'map' })).status, 200); assert.equal(whole(), was)
  let a = await call(ADMIN, 'POST', '/ontology/processes/status', { key: spec.mapKey, status: 'adopted', ack: true })
  if (a.status === 409) a = await call(ADMIN, 'POST', '/ontology/processes/status', { key: spec.mapKey, status: 'adopted', ack: true, warnings: a.body.warnings })
  assert.equal(a.status, 200, JSON.stringify(a.body)); assert.equal(g.nodes.Process.get(spec.mapKey).status, kept.status)
})

test('CPE-W-31 (snap) 제안서 초안이 앞 단계의 값을 담고, 저절로 쓰기도 이어진다', LIMIT, async () => {
  await import('../lib/drafts/index.js')
  const { due } = await import('../lib/drafts/auto.js'), { factsOf } = await import('../lib/drafts/facts.js'), JSZip = (await import('jszip')).default
  const spec = X.exampleOf('sales-pipeline'), at = (id) => X.stepBy(spec, id), step = at('a_propose')
  const inst = await begin(spec, 'snap')
  for (const [s, w] of pathTo(spec, step.id).slice(1)) await stepOn(spec, 'snap', inst, s, w)
  const [t] = await open(inst), row = (await q('select * from todolist where id=$1', [t.id]))[0]
  assert.equal(t.activity_name, step.name); assert.match(row.proc_def_id, /^onto_/)
  assert.ok((await due(50)).some((x) => x.id === t.id), '저절로 쓸 단계로 보인다')
  const facts = await factsOf(row), items = facts.steps.flatMap((s) => s.items)
  for (const s of spec.steps.slice(0, 2)) for (const f of typed(s)) assert.ok(items.some((x) => x.key === f.key && x.label === f.text && x.value), `${s.name}.${f.key}: ${JSON.stringify(items)}`)
  let buf
  const office = { publishBuffer: async (_, name, b) => { buf = b; return { name, url: `http://files.example.test/pgpt-pro/${crypto.randomUUID()}/a.pptx` } } }
  await W.writeDocument(holderOf(spec, step), t.id, {}, { office, llm: { chatJson: async () => { throw new Error('down') } } })
  const z = await JSZip.loadAsync(buf), text = (await Promise.all(Object.keys(z.files).filter((n) => /slides\/slide\d+\.xml$/.test(n)).map((n) => z.file(n).async('string')))).join('')
  for (const s of spec.steps.slice(0, 2)) for (const f of typed(s).filter((x) => ['text', 'textarea'].includes(x.type) && !x.options)) assert.ok(text.includes(SAY[f.type](f)), `${s.name}.${f.key}`)
})

for (const [i, spec] of X.EXAMPLES.entries()) for (const kind of ['def', 'map', 'snap']) {
  for (const s of spec.steps.filter((x) => x.ways)) for (const w of s.ways) {
    test(`CPE-W-${{ def: 0, map: 1, snap: 2 }[kind]}${i + 1} (${kind}) ${spec.name}: 「${s.name}」 ${w.label} → ${w.to === X.END ? '끝' : X.stepBy(spec, w.to).name}`, LIMIT, () => walk(spec, kind, s, w))
  }
}

// sent back again and again: a person's decision each time, so neither engine ends the case by itself (the map stops only its own rounds after three)
for (const kind of ['def', 'map', 'snap']) test(`CPE-W-${{ def: '05', map: '15', snap: '25' }[kind]} (${kind}) 검수에서 네 번 돌려보내도 건은 이어진다`, LIMIT, async () => {
  const spec = X.exampleOf('software-factory'), at = (id) => X.stepBy(spec, id), way = (id, v) => at(id).ways.find((w) => w.value === v)
  const inst = await begin(spec, kind)
  await stepOn(spec, kind, inst, at('a_plan'), way('a_plan', 'approve'))
  for (let i = 0; i < 5; i++) {
    for (const id of ['a_build', 'a_verify']) { assert.deepEqual((await open(inst)).map((x) => x.activity_name), [at(id).name], `${i + 1}번째`); await stepOn(spec, kind, inst, at(id), null) }
    await stepOn(spec, kind, inst, at('a_review'), way('a_review', i < 4 ? 'feedback' : 'accept'))
  }
  assert.deepEqual((await open(inst)).map((x) => x.activity_name), [at('a_release').name])
})

// ---------- 회사 자료 ----------
const turnOn = (spec, kind = 'def') => S.confirm(ADMIN, { kind, key: kind === 'map' ? spec.mapKey : spec.pid, ...X.packOf(spec, kind) })
const settle = async () => { for (const p of await q('select id from pro_sor_processes where tenant_id=$1', [TENANT])) await OB.drain(p.id) }
const rowsOf = async (who, table) => (await S.rows.list(who, null, table)).rows
const CUSTOMER = X.exampleOf('customer-register'), SALES = X.exampleOf('sales-pipeline'), CS = X.exampleOf('customer-support'), FACTORY = X.exampleOf('software-factory')

test('CPE-C-04 고객사 등록을 지도에 넣지 못하면 고른 예제만 켜지고, 회사 자료는 켜지 않는다', LIMIT, async () => {
  const g = G.graph(TENANT), name = CUSTOMER.steps[0].name, kept = [SALES, CUSTOMER].map((s) => [s.mapKey, g.nodes.Process.get(s.mapKey).status]), task = { ...g.nodes.Task.get(name) }
  for (const [key] of kept) g.nodes.Process.get(key).status = 'gone'
  g.nodes.Task.get(name).sources = 'somebody'
  const r = await call(ADMIN, 'POST', `/examples/${SALES.id}/install`, { roles: { ...rolesFor(CUSTOMER), ...rolesFor(SALES) }, engine: 'map', data: true })
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.deepEqual([r.body.data, r.body.also], [null, undefined]); assert.match(r.body.dataWhy, /고객을 등록할 「고객사 등록」/)
  assert.equal((await q('select 1 from pro_sor_owners where tenant_id=$1', [TENANT])).length, 0, '주인 없는 고객 테이블을 만들지 않는다')
  Object.assign(g.nodes.Task.get(name), task); for (const [key, status] of kept) g.nodes.Process.get(key).status = status
})

test('CPE-C-01 고객사 등록이 만든 고객을 영업의 고객 칸에서 고르고, 회차마다 한 줄이 쌓여 통계가 나온다', LIMIT, async () => {
  // (the cases of the walks above were run with no company data: their customers are plain words)
  await q('delete from todolist where tenant_id=$1', [TENANT]); await q('delete from bpm_proc_inst where tenant_id=$1', [TENANT]); await q('delete from pro_po_cases where tenant_id=$1', [TENANT])
  await turnOn(CUSTOMER); await turnOn(SALES)
  // registering is one step: the customer can be picked before anybody checks it
  cells.name = '가나정밀'
  const reg = await begin(CUSTOMER, 'def'); delete cells.name
  const made = await call(people[0], 'GET', `/data/tables/t-customer/made?case=${encodeURIComponent(reg)}`)
  assert.equal(made.status, 200, JSON.stringify(made.body)); assert.equal(made.body.row.name, '가나정밀')
  const found = await call(people[0], 'GET', `/data/tables/t-customer/pick?search=${encodeURIComponent('가나')}`)
  assert.deepEqual(found.body.rows.map((x) => x.name), ['가나정밀'])
  // the sales form's first cell picks from it, and says who keeps it
  const b = await call(people[0], 'GET', `/boards/${SALES.pid}`), f = b.body.startForm.fields.find((x) => x.key === 'customer')
  assert.equal(f.ref.table, 't-customer'); assert.equal(f.ref.main.name, '고객사 등록'); assert.match(b.body.data.url, /^\/data/)
  const typedName = await call(people[0], 'POST', `/processes/${SALES.pid}/start`, { values: { ...valuesOf(SALES.steps[0]), customer: '적어 넣은 이름' } })
  assert.equal(typedName.status, 422, JSON.stringify(typedName.body))
  cells.customer = { id: made.body.row.id, name: made.body.row.name }
  const inst = await begin(SALES, 'def'), at = (id) => X.stepBy(SALES, id), way = (id, v) => at(id).ways.find((w) => w.value === v)
  for (const [id, v] of [['a_meet', 'propose'], ['a_propose', 'negotiate'], ['a_quote', 'approve'], ['a_approve', 'contract'], ['a_contract', 'collect'], ['a_collect', 'collect'], ['a_collect', 'care']]) await stepOn(SALES, 'def', inst, at(id), way(id, v))
  const lost = await begin(SALES, 'def'); await stepOn(SALES, 'def', lost, at('a_meet'), way('a_meet', 'lost'))
  await settle()
  const deals = await rowsOf(ADMIN, 't-deal'), pays = await rowsOf(ADMIN, 't-payment')
  assert.equal(deals.length, 2); assert.equal(pays.length, 2, '회차마다 한 줄')
  for (const d of deals) assert.equal(d.vals['deal-customer'], cells.customer.id)
  assert.deepEqual(deals.map((d) => [d.vals['deal-stage'], d.vals['deal-lost_why']]).sort(), [['care', null], ['lost', '지금은 하지 않기로 했어요']])
  assert.equal((await rowsOf(ADMIN, 't-customer')).length, 1, '영업은 고객을 만들지 않는다')
  // every statistic that came with it runs, for an administrator and for one who is in the cases
  const list = await S.stats.saved(ADMIN, { kind: 'def', key: SALES.pid })
  assert.deepEqual(list.map((x) => x.name), SALES.queries.map((x) => x.name))
  const run = async (who, name) => { const r = await S.stats.run(who, null, list.find((x) => x.name === name).plan); return Object.fromEntries(r.rows.map((x) => [x.labels.join('/'), x.values.map(Number)])) }
  for (const x of list) await S.stats.run(people[0], null, x.plan)
  assert.deepEqual(await run(ADMIN, '영업 단계별 수와 금액'), { 유지보수: [12, 1], 실주: [12, 1] })
  assert.deepEqual(await run(people[0], '고객별 금액'), { 가나정밀: [24, 2] })
  assert.deepEqual(await run(ADMIN, '받은 금액 합계'), { '': [24] })
  // someone in no case sees no row of the deals, and the link leads nobody to settings that aren't theirs
  assert.equal((await rowsOf(people[4], 't-deal')).length, 0); assert.equal((await rowsOf(people[4], 't-customer')).length, 1)
  assert.equal((await S.linkFor(SALES.pid, { kind: 'def', user: people[0] })).url, '/data?tab=stats')
  assert.match((await S.linkFor(SALES.pid, { kind: 'def', user: ADMIN })).url, /^\/data\?process=/)
  const open_ = await q(`select kind, detail from pro_sor_issues where tenant_id=$1 and state='open' and kind <> 'same'`, [TENANT]); assert.deepEqual(open_, []) // (같은 이름의 기회 둘을 같은 것인지 묻는 것은 맞다)
})

test('CPE-C-02 같은 테이블은 한 엔진의 프로세스만 맡는다 — 다른 쪽은 켜진 채 까닭을 말한다', LIMIT, async () => {
  await q(`update proc_def set isdeleted=true where tenant_id=$1 and id=$2`, [TENANT, SALES.pid]) // (휴지통에 버린 것은 다시 켤 수 있다)
  const again = await call(ADMIN, 'POST', `/examples/${SALES.id}/install`, { roles: rolesFor(SALES), data: true })
  assert.equal(again.status, 200, JSON.stringify(again.body)); assert.ok(again.body.data); assert.equal(again.body.dataWhy, undefined); assert.equal(again.body.also, undefined, '고객사 등록은 이미 켜져 있다')
  assert.equal((await rowsOf(ADMIN, 't-deal')).length, 2, '전에 쌓인 것은 그대로다')
  await assert.rejects(turnOn(SALES, 'map'), (e) => e.code === 'owned' && /다른 프로세스가 관리/.test(e.message))
})

test('CPE-C-03 지도의 건도 같은 고객을 고르고 회사의 테이블에 쌓인다', LIMIT, async () => {
  await turnOn(CS, 'map'); await turnOn(FACTORY, 'map')
  const [c] = await rowsOf(ADMIN, 't-customer'); cells.company = { id: c.id, name: '가나정밀' }
  for (const [spec, kind, table, kids, path] of [[CS, 'snap', 't-ticket', 't-visit', [['a_analyze'], ['a_confirm'], ['a_answer', 'send'], ['a_field', 'failed'], ['a_confirm'], ['a_answer', 'send'], ['a_field', 'solved']]], [FACTORY, 'map', 't-change', 't-review', [['a_plan', 'approve'], ['a_build'], ['a_verify'], ['a_review', 'feedback'], ['a_build'], ['a_verify'], ['a_review', 'accept']]]]) {
    const before_ = [table, kids].map(async (t) => (await rowsOf(ADMIN, t)).length), [n, k] = await Promise.all(before_)
    const inst = await begin(spec, kind); for (const [id, v] of path) await stepOn(spec, kind, inst, X.stepBy(spec, id), v ? X.stepBy(spec, id).ways.find((w) => w.value === v) : null)
    await settle()
    assert.equal((await rowsOf(ADMIN, table)).length, n + 1, spec.name); assert.equal((await rowsOf(ADMIN, kids)).length, k + 2, `${spec.name}: 할 때마다 한 줄`)
    for (const x of await S.stats.saved(ADMIN, { kind: 'map', key: spec.mapKey })) assert.ok(!x.problem && await S.stats.run(ADMIN, null, x.plan), x.name)
  }
  assert.deepEqual((await rowsOf(ADMIN, 't-ticket')).map((x) => x.vals['ticket-customer']), [c.id])
})

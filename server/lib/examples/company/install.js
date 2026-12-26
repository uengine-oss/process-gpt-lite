// 예제 켜기 — 관리자가 고른 예제의 정의 · 양식 · 역할 담당 · 업무 기록 꾸러미를 넣는다 (change company-process-examples, design.md D2). 켜고 나면 이
// 회사의 프로세스다: 고친 것을 예제가 덮지 않는다(다시 켜면 409). 여러 서버에서 함께 눌러도 하나만 들어간다(회사 · 예제마다 잠금 하나, 한 트랜잭션).
//   engine 'def' — 등록된 정의(Process GPT 의 엔진) · 'map' — 회사 프로세스 지도의 프로세스(지도에서 바로 도는 건)
import crypto from 'node:crypto'
import { config } from '../../../config.js'
import { pool, q } from '../../supa.js'
import { L } from '../../lang.js'
import { isAdmin, listTeam } from '../../team.js'
import { wayEvent } from '../../stepUi/ways.js'
import { cypher, ontologyEnabled } from '../../ontology/store.js'
import * as X from './index.js'
import { defBpmn } from './bpmn.js'
import { SAMPLES } from './samples.js'

const T = () => config.tenantId
const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const SAMPLE = 'sample-'
export const assertAdmin = async (user) => { if (!await isAdmin(user)) throw err(403, L('예제는 관리자만 켤 수 있어요.', 'Only an administrator can turn on an example.'), 'not_admin') }
const specOf = (id) => X.exampleOf(id) || (() => { throw err(404, L('그런 예제가 없어요.', 'There is no such example.'), 'no_example') })()

// ---------- what can be turned on, and who can be chosen ----------
export async function list(user) {
  await assertAdmin(user)
  const R = await import('../../records/index.js')
  const defs = new Map((await q('select lower(id) as id, coalesce(isdeleted,false) as gone from proc_def where tenant_id=$1 and lower(id) = any($2)', [T(), X.EXAMPLES.map((x) => x.pid)])).map((r) => [r.id, r]))
  const map = ontologyEnabled()
  let onMap = new Set(), mapDown = false
  if (map) { try { onMap = new Set((await cypher('MATCH (b:Process) RETURN b.key AS key, b.status AS status')).filter((r) => r.status !== 'gone').map((r) => r.key)) } catch (e) { mapDown = true; console.warn('[examples] map', e.message) } }
  const records = await R.ready().catch(() => false)
  const agents = await q('select id::text as id, username as name from users where tenant_id=$1 and is_agent and not coalesce(is_draft,false) order by username', [T()]).catch(() => [])
  const samples = new Map((await q(`select proc_def_id as id, count(*)::int as n from bpm_proc_inst where tenant_id=$1 and proc_def_id = any($2) and proc_inst_id like '%.${SAMPLE}%' and not coalesce(is_deleted,false) group by 1`, [T(), X.EXAMPLES.map((x) => x.pid)])).map((r) => [r.id, r.n]))
  return {
    people: (await listTeam()).map((p) => ({ id: String(p.id), name: p.name })), agents, map: map && !mapDown, records,
    examples: X.EXAMPLES.map((x) => {
      const p = X.packOf(x)
      return { id: x.id, name: x.name, icon: x.icon, description: x.description, pid: x.pid, mapKey: x.mapKey, on: { def: !!defs.get(x.pid) && !defs.get(x.pid).gone, map: onMap.has(x.mapKey) }, samples: SAMPLES[x.id].length, sampleCases: samples.get(x.pid) || 0,
        roles: x.roles.map((r) => ({ name: r.name, hint: r.hint, agent: !!r.agent, steps: x.steps.filter((s) => s.role === r.name).map((s) => s.name) })),
        steps: x.steps.map((s) => ({ name: s.name, role: s.role, ways: (s.ways || []).map((w) => w.label), doc: s.doc ? { name: s.doc.name, format: s.doc.format, auto: !!s.doc.auto } : null })),
        record: { objects: p.objects.map((o) => ({ label: o.label, icon: o.icon, fields: o.fields.map((f) => ({ label: f.label, sensitive: f.sensitive })) })), stats: p.stats.map((s) => s.label) } }
    }),
  }
}

// each role's holder, checked: a person of the team — an agent of this company only where the example says an agent may hold it
async function holders(spec, given) {
  const people = new Set((await listTeam()).map((p) => String(p.id)))
  const agents = new Set((await q('select id::text as id from users where tenant_id=$1 and is_agent and not coalesce(is_draft,false)', [T()])).map((r) => r.id))
  const roles = {}, byAgent = {}
  for (const r of spec.roles) {
    const id = String(given?.[r.name] || '')
    if (people.has(id) && !agents.has(id)) roles[r.name] = id
    else if (r.agent && agents.has(id)) byAgent[r.name] = id
    else throw err(400, L(`「${r.name}」을(를) 맡을 사람을 골라 주세요.`, `Choose who holds "${r.name}".`), 'role')
  }
  return { roles, agents: byAgent }
}

export async function install(user, id, { roles: given = {}, samples = false, records = false, engine = 'def' } = {}) {
  await assertAdmin(user)
  const spec = specOf(id)
  if (!['def', 'map'].includes(engine)) throw err(400, L('어디에서 돌릴지 골라 주세요.', 'Choose where it runs.'), 'engine')
  const who = await holders(spec, given)
  if (engine === 'map' && Object.keys(who.agents).length) throw err(400, L('회사 프로세스 지도에서는 단계의 에이전트를 지도에서 정해요 — 역할은 사람으로 골라 주세요.', "On the company's process map a step's agent is set on the map — choose a person for each role."), 'role')
  const key = engine === 'map' ? spec.mapKey : spec.pid
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`pgl-example:${T()}:${spec.id}`])
    if (engine === 'def') await toDefinition(c, user, spec, who.agents)
    for (const [role, userId] of Object.entries(who.roles)) await c.query(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,$2,$3,$4,$5)
      on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id, updated_by=excluded.updated_by, updated_at=now()`, [T(), key.toLowerCase(), role, userId, user.id])
    if (samples && engine === 'def') await seedSamples((t, p) => c.query(t, p).then((r) => r.rows), spec, who)
    // (the map last: the graph is not part of this transaction — a map that fails takes the roles back)
    if (engine === 'map') await toMap(user, spec)
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
  // the pack is a proposal; turning the records on is the same press, by the one who saw what is kept and who sees it (records/index.js enable)
  const R = await import('../../records/index.js')
  let record = null, recordWhy = ''
  if (await R.ready().catch(() => false)) {
    try {
      await R.installPack(key, X.packOf(spec, engine), { kind: engine })
      if (records) { const p = await R.propose(user, { kind: engine, key }); record = (await R.enable(user, { kind: engine, key, mapping: p.mapping, store: 'db', visibility: 'people', source: 'pack' })).id }
    } catch (e) { console.warn('[examples] records', e.message); recordWhy = e.message }
  } else if (records) recordWhy = L('업무 기록은 아직 준비 중이에요.', 'Records are not ready yet.')
  console.log(`[examples] ${spec.id} · ${engine} on`)
  return { ok: true, id: spec.id, engine, board: engine === 'map' ? `/boards/map/${encodeURIComponent(key)}` : `/boards/${key}`, record, ...(recordWhy ? { recordWhy } : {}) }
}

const already = () => err(409, L('이미 켜 둔 예제예요. 고친 것을 덮지 않도록 다시 넣지 않아요.', 'This example is already on. It is not put in again, so what you changed stays.'), 'on')
async function toDefinition(c, user, spec, agents) {
  const { rows: [had] } = await c.query('select coalesce(isdeleted,false) as gone from proc_def where lower(id)=$1 and tenant_id=$2', [spec.pid, T()])
  if (had && !had.gone) throw already()
  const def = X.definitionOf(spec, { agents })
  // (one put in the trash before: the example as it is now takes its place — its old cases keep the version they ran on)
  if (had) { await c.query('delete from form_def where proc_def_id=$1 and tenant_id=$2', [spec.pid, T()]); await c.query('delete from proc_def where lower(id)=$1 and tenant_id=$2', [spec.pid, T()]) }
  await c.query(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type, is_draft, description, saved_at, owner) values ($1,$2,$3,$4,$5,false,'bpmn',false,$6,now(),$7)`,
    [spec.pid, spec.name, def, defBpmn(def), T(), spec.description, String(user.id)])
  for (const f of X.formsOf(spec)) await c.query('insert into form_def (uuid, id, html, proc_def_id, activity_id, tenant_id, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)', [f.id, X.formHtml(f.id, f.fields), spec.pid, f.step, T(), JSON.stringify(f.fields)])
}

// On the map: the steps with their definitions, the process (제안 — people do its steps until it is taken in), the flow with its loops, its ways out and
// the roles a way is for. The map's own ways to add a process (말로 만들기 · 옮기기) keep no loops and no roles of a way, so they are written here.
// A step of the same name already on the map is somebody's own work: nothing is written, and it says which.
async function toMap(user, spec) {
  if (!ontologyEnabled()) throw err(503, L('회사 프로세스 지도가 연결되지 않아 지도에 넣지 못해요. 「등록된 프로세스」로 켜 주세요.', "The company's process map is not connected. Turn it on as a registered process."), 'no_map')
  const M = X.mapOf(spec), p = M.processes[0]
  const [was] = await cypher('MATCH (b:Process {key:$key}) RETURN b.status AS status, b.summary AS summary', { key: p.key })
  if (was && was.status !== 'gone') throw already()
  const have = new Map((await cypher('MATCH (t:Task) RETURN t.key AS key, t.sources AS sources, t.status AS status')).map((r) => [r.key, r]))
  const mark = JSON.stringify({ example: spec.id })
  const taken = M.tasks.filter((t) => have.has(t.key) && have.get(t.key).sources !== mark && have.get(t.key).status !== 'gone').map((t) => t.key)
  if (taken.length) throw err(409, L(`지도에 같은 이름의 단계가 이미 있어요: ${taken.map((x) => `「${x}」`).join(' · ')}. 「등록된 프로세스」로 켜 주세요.`, `The map already has steps of the same name: ${taken.join(', ')}. Turn it on as a registered process.`), 'taken')
  const w = { actor: user.email || String(user.id), reason: `예제 켜기 — ${spec.name}` }
  const { saveDefinition } = await import('../../ontology/taskdef.js')
  for (const t of M.tasks) {
    if (have.has(t.key)) await cypher('MATCH (t:Task {key:$key}) SET t.status=$status, t.role=$role, t.sources=$sources', { key: t.key, status: 'active', role: t.role, sources: mark }, w)
    else await cypher(`CREATE (t:Task {key:$key, name:$key, role:$role, kind:'said', n:0, n_cases:0, entry_share:0, exit_share:0, people:0, status:'active', pinned:false, candidate:false, sources:$sources})`, { key: t.key, role: t.role, sources: mark }, w)
    await saveDefinition(user, t.key, t.definition_md)
  }
  const [end] = await cypher(`MATCH (e:End {key:'__end__'}) RETURN e.key AS key`)
  if (!end) await cypher(`CREATE (e:End {key:'__end__'})`)
  const edges = new Set((await cypher('MATCH (a:Task)-[e:NEXT]->(b) RETURN a.key AS from, b.key AS to')).map((r) => `${r.from}\u0000${r.to}`))
  for (const e of M.next) {
    const b = e.to === '__end__' ? "(b:End {key:'__end__'})" : '(b:Task {key:$to})', params = { from: e.from, to: e.to, p: e.p, n: e.n, cond: e.cond || '', roles: e.roles || [] }
    if (edges.has(`${e.from}\u0000${e.to}`)) await cypher(`MATCH (a:Task {key:$from})-[e:NEXT]->${b} SET e.p=$p, e.n=$n, e.cond=$cond, e.roles=$roles, e.status='active', e.pinned=true`, params, w)
    else await cypher(`MATCH (a:Task {key:$from}), ${b} CREATE (a)-[e:NEXT {p:$p, n:$n, cond:$cond, roles:$roles, status:'active', pinned:true}]->(b)`, params, w)
  }
  const pp = { key: p.key, name: p.name, summary: p.summary, tasks: p.tasks, entries: p.entries, owner: user.email || '' }
  // (not there for anybody — 'gone' — until its steps are linked: one that stopped halfway can be turned on again)
  if (was) await cypher(`MATCH (b:Process {key:$key}) SET b.name=$name, b.summary=$summary, b.tasks=$tasks, b.entries=$entries`, pp, w)
  else await cypher(`CREATE (b:Process {key:$key, name:$name, summary:$summary, kind:'flow', status:'gone', autonomy:'draft', tasks:$tasks, entries:$entries, cases:0, band:'said', theta:0.05, summary_theta:0, half_life:0, theta_start:false, owner:$owner})`, pp, w)
  const linked = new Set((await cypher('MATCH (b:Process {key:$key})-[:HAS_TASK]->(t:Task) RETURN t.key AS key', { key: p.key }).catch(() => [])).map((r) => r.key))
  for (const t of p.tasks) if (!linked.has(t)) await cypher(`MATCH (b:Process {key:$key}), (t:Task {key:$task}) CREATE (b)-[:HAS_TASK {n:0, share:0, entry_share:0}]->(t)`, { key: p.key, task: t }, w)
  await cypher(`MATCH (b:Process {key:$key}) SET b.status='suggested'`, { key: p.key }, w)
}

// ---------- 보기용 건 ----------
// the cases as the engine leaves them: each step handed in, by its role's holder, with the way that was pressed; the step after the last one open
async function seedSamples(run, spec, { roles, agents }) {
  const holder = { ...roles, ...agents }
  const stamp = (h) => new Date(Date.now() + 9 * 3600e3 - h * 3600e3).toISOString().slice(0, 19).replace('T', ' ')
  for (const [i, s] of SAMPLES[spec.id].entries()) {
    const inst = `${spec.pid}.${SAMPLE}${i + 1}-${crypto.randomUUID()}`
    // (the times: from the day it began, each step as long as it says, all before now)
    let at = s.daysAgo * 24, open = spec.steps[0].id
    const total = s.path.reduce((a, [, , , h]) => a + (h || 0), 0), scale = Math.min(1, (at - 2) / Math.max(1, total)), rows = []
    for (const [id, values, choice, hours = 1, why = ''] of s.path) {
      const step = X.stepBy(spec, id), w = choice ? X.wayOf(step, choice) : null, to = w ? w.to : step.next, from = at
      at = Math.max(1, at - (hours || 1) * scale)
      const dates = Object.fromEntries((step.fields || []).filter((f) => f.type === 'date' && !(f.key in values) && (to === X.END || f.key.endsWith('_on') && id !== 'a_lead')).map((f) => [f.key, stamp(at).slice(0, 10)]))
      const out = { ...values, ...dates, ...(w ? { decision: w.value, ...(why ? { decision_reason: why } : {}), a2ui: { event: wayEvent(`decision=${w.value}`), button: w.label, way: { kind: w.kind, toId: to, toName: to === X.END ? null : X.stepBy(spec, to).name, ...(why ? { reason: why } : {}) }, at: new Date(Date.now() - at * 3600e3).toISOString() } } : {}) }
      rows.push([step, from, at, { [X.formIdOf(spec, step)]: out }])
      open = to
    }
    const done = open === X.END, everyone = [...new Set(Object.values(holder))]
    const bindings = spec.roles.map((r) => ({ name: r.name, endpoint: [holder[r.name]], default: [holder[r.name]] }))
    await run(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, role_bindings, variables_data, start_date, end_date, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,'[]',$9,$10,now() - make_interval(hours => $11))`,
      [inst, `(예시) ${s.name}`, spec.pid, done ? 'COMPLETED' : 'RUNNING', T(), everyone, done ? [] : [open], JSON.stringify(bindings), stamp(s.daysAgo * 24), done ? stamp(at) : null, Math.round(at)])
    const add = (step, from, to, output) => run(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date, description, updated_at)
      values (gen_random_uuid(),$1,$2,$3,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())`, [T(), holder[step.role], inst, spec.pid, step.id, step.name, output ? 'DONE' : 'IN_PROGRESS', output, stamp(from), output ? stamp(to) : null, step.instruction || ''])
    for (const [step, from, to, output] of rows) await add(step, from, to, output)
    if (!done) await add(X.stepBy(spec, open), at, null, null)
  }
}
// they leave the boards as a discarded case does (버림 — is_deleted); the records keep their events and mark them cancelled
export async function clearSamples(user, id) {
  await assertAdmin(user)
  const spec = specOf(id)
  const { cancelSet } = await import('../../enums.js')
  const rows = await q(`with gone as (update bpm_proc_inst set is_deleted=true, deleted_at=now(), updated_at=now() where tenant_id=$1 and proc_def_id=$2 and proc_inst_id like $3 and not coalesce(is_deleted,false) returning proc_inst_id),
      stop as (update todolist set ${await cancelSet()}, updated_at=now() where proc_inst_id in (select proc_inst_id from gone) and tenant_id=$1 and status::text not in ('DONE','CANCELLED') returning id) select proc_inst_id from gone`, [T(), spec.pid, `${spec.pid}.${SAMPLE}%`])
  return { ok: true, cleared: rows.length }
}

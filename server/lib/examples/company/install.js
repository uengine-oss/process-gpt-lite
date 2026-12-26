// 예제 켜기 — 관리자가 고른 예제의 정의 · 양식 · 역할 담당 · 회사 자료 꾸러미를 넣는다 (change company-process-examples, design.md D2). 켜고 나면 이
// 회사의 프로세스다: 고친 것을 예제가 덮지 않는다(다시 켜면 409). 여러 서버에서 함께 눌러도 하나만 들어간다(회사 · 예제마다 잠금 하나, 한 트랜잭션).
// 고객 칸이 있는 예제는 「고객사 등록」이 고객 테이블의 주인이다: 아직 주인이 없으면 같은 누르기로 함께 켠다.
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
import { SAMPLES, PICKS } from './samples.js'

const T = () => config.tenantId
const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const SAMPLE = 'sample-'
export const assertAdmin = async (user) => { if (!await isAdmin(user)) throw err(403, L('예제는 관리자만 켤 수 있어요.', 'Only an administrator can turn on an example.'), 'not_admin') }
const specOf = (id) => X.exampleOf(id) || (() => { throw err(404, L('그런 예제가 없어요.', 'There is no such example.'), 'no_example') })()

const sor = () => import('../../sor/index.js')
// the company's tables somebody keeps — a process in the trash keeps none
const kept = async () => new Set((await q(`select o.table_id as id from pro_sor_owners o where o.tenant_id=$1 and (o.proc_kind <> 'def' or exists (select 1 from proc_def d where d.tenant_id=$1 and lower(d.id)=lower(o.proc_key) and not coalesce(d.isdeleted,false)))`, [T()])).map((r) => r.id))

// ---------- what can be turned on, and who can be chosen ----------
export async function list(user) {
  await assertAdmin(user)
  const defs = new Map((await q('select lower(id) as id, coalesce(isdeleted,false) as gone from proc_def where tenant_id=$1 and lower(id) = any($2)', [T(), X.EXAMPLES.map((x) => x.pid)])).map((r) => [r.id, r]))
  const map = ontologyEnabled()
  let onMap = new Set(), mapDown = false
  if (map) { try { onMap = new Set((await cypher('MATCH (b:Process) RETURN b.key AS key, b.status AS status')).filter((r) => r.status !== 'gone').map((r) => r.key)) } catch (e) { mapDown = true; console.warn('[examples] map', e.message) } }
  const data = await (await sor()).ready().catch(() => false), main = data ? await kept() : new Set()
  const tablesOf = (x, p = X.packOf(x)) => p.ops.filter((o) => p.owns.includes(o.id)).map((o) => ({ label: o.label, rows: p.tables[o.id].rows, see: o.see, fields: o.columns.map((c) => ({ label: c.label, sensitive: c.sensitive })) }))
  const agents = await q('select id::text as id, username as name from users where tenant_id=$1 and is_agent and not coalesce(is_draft,false) order by username', [T()]).catch(() => [])
  const samples = new Map((await q(`select proc_def_id as id, count(*)::int as n from bpm_proc_inst where tenant_id=$1 and proc_def_id = any($2) and proc_inst_id like '%.${SAMPLE}%' and not coalesce(is_deleted,false) group by 1`, [T(), X.EXAMPLES.map((x) => x.pid)])).map((r) => [r.id, r.n]))
  return {
    people: (await listTeam()).map((p) => ({ id: String(p.id), name: p.name })), agents, map: map && !mapDown, data,
    examples: X.EXAMPLES.map((x) => {
      const p = X.packOf(x)
      return { id: x.id, name: x.name, icon: x.icon, description: x.description, pid: x.pid, mapKey: x.mapKey, on: { def: !!defs.get(x.pid) && !defs.get(x.pid).gone, map: onMap.has(x.mapKey) }, samples: SAMPLES[x.id].length, sampleCases: samples.get(x.pid) || 0,
        roles: x.roles.map((r) => ({ name: r.name, hint: r.hint, agent: !!r.agent, steps: x.steps.filter((s) => s.role === r.name).map((s) => s.name) })),
        steps: x.steps.map((s) => ({ name: s.name, role: s.role, ways: (s.ways || []).map((w) => w.label), doc: s.doc ? { name: s.doc.name, format: s.doc.format, auto: !!s.doc.auto } : null })),
        // turned on with it when nothing keeps the customers yet: its roles are asked for in the same place
        with: (x.needs || []).map(X.exampleOf).filter((n) => !X.tableIds(n).every((t) => main.has(t))).map((n) => ({ id: n.id, name: n.name, roles: n.roles.map((r) => ({ name: r.name, hint: r.hint, agent: false, steps: n.steps.filter((s) => s.role === r.name).map((s) => s.name) })), tables: tablesOf(n) })),
        picks: (x.shared || []).map((t) => ({ label: t.label, from: X.EXAMPLES.find((n) => X.tableIds(n).includes(t.id)).name })),
        record: { tables: tablesOf(x, p), stats: p.queries.map((s) => s.name) } }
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

const keyOf = (spec, engine) => (engine === 'map' ? spec.mapKey : spec.pid)
const boardOf = (spec, engine) => (engine === 'map' ? `/boards/map/${encodeURIComponent(spec.mapKey)}` : `/boards/${spec.pid}`)
export async function install(user, id, { roles: given = {}, samples = false, data = false, engine = 'def' } = {}) {
  await assertAdmin(user)
  const spec = specOf(id)
  if (!['def', 'map'].includes(engine)) throw err(400, L('어디에서 돌릴지 골라 주세요.', 'Choose where it runs.'), 'engine')
  const S = await sor(), ready = await S.ready().catch(() => false), main = data && ready ? await kept() : null
  // whose table this example's own cells pick from: put in first, when nobody keeps it
  const before = main ? (spec.needs || []).map(specOf).filter((n) => !X.tableIds(n).every((t) => main.has(t))) : []
  const who = new Map(); for (const x of [...before, spec]) who.set(x.id, await holders(x, given))
  if (engine === 'map' && [...who.values()].some((w) => Object.keys(w.agents).length)) throw err(400, L('회사 프로세스 지도에서는 단계의 에이전트를 지도에서 정해요 — 역할은 사람으로 골라 주세요.', "On the company's process map a step's agent is set on the map — choose a person for each role."), 'role')
  if (engine === 'def' && await onAlready(spec)) throw already()
  // (on the map the asked-for one goes first: a step of the same name there stops it before anything else is put in)
  if (engine === 'map') await put(user, spec, who.get(spec.id), { engine })
  const seed = samples && engine === 'def', why = [], also = []
  let taken = false, noMain = null
  for (const x of before) {
    // (on already with its data off: only the data is turned on)
    try { await put(user, x, who.get(x.id), { engine }); also.push({ id: x.id, name: x.name, board: boardOf(x, engine) }) } catch (e) { if (e.code !== 'on') { if (engine === 'def') throw e; why.push(e.message); noMain = x; continue } }
    const r = await keep(user, S, x, engine); if (r.why) why.push(r.why); taken ||= r.taken
  }
  const picks = seed && main && spec.needs ? await sampleRows(user, S) : null
  if (engine === 'def') await put(user, spec, who.get(spec.id), { engine, seed, picks })
  let mine = { id: null, why: '' }
  // (nobody to keep the customers: its tables aren't made either — a cell nothing can be registered for would be a dead end)
  if (noMain) mine.why = L(`「${spec.name}」의 회사 자료도 켜지 않았어요. 고객을 등록할 「${noMain.name}」을(를) 먼저 켜 주세요.`, `The company data of "${spec.name}" was not turned on either. Turn on "${noMain.name}", which registers the customers, first.`)
  if (ready) { const r = await keep(user, S, spec, engine, data && !noMain); if (!noMain) mine = r }
  else if (data) mine.why = L('회사 자료는 아직 준비 중이에요.', 'Company data is not ready yet.')
  if (mine.why) why.push(mine.why); taken ||= mine.taken
  console.log(`[examples] ${spec.id} · ${engine} on`)
  return { ok: true, id: spec.id, engine, board: boardOf(spec, engine), data: mine.id, ...(also.length ? { also } : {}), ...(why.length ? { dataWhy: [...new Set(why), ...(ready && !taken ? [L('「회사 자료」 화면에서 있는 테이블에 이어 켤 수 있어요.', 'On the Company data screen it can be linked to the tables you have.')] : [])].join(' ') } : {}) }
}
// the definition or the map's process, its roles and its sample cases: one transaction, one at a time for a company's example
async function put(user, spec, who, { engine, seed = false, picks = null }) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`pgl-example:${T()}:${spec.id}`])
    if (engine === 'def') await toDefinition(c, user, spec, who.agents)
    const roles = async (run) => { for (const [role, userId] of Object.entries(who.roles)) await run(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,$2,$3,$4,$5)
      on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id, updated_by=excluded.updated_by, updated_at=now()`, [T(), keyOf(spec, engine).toLowerCase(), role, userId, user.id]) }
    if (engine === 'def') await roles((t, p) => c.query(t, p))
    if (seed) await seedSamples((t, p) => c.query(t, p).then((r) => r.rows), spec, who, picks)
    // (the graph is not part of this transaction, which only holds the lock here: the roles are kept before the process shows, so one that
    // is on always has them — stopped before that, it isn't on for anybody and turning it on again goes on from there)
    if (engine === 'map') await toMap(user, spec, () => roles(q))
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
// its tables, links and statistics: the pack is there for whoever turns the data on later, and on is the same press by the one who saw what is kept.
// Nothing of what is there is changed: when it can't be put in as it is, the process stays on and it says why
async function keep(user, S, spec, engine, on = true) {
  const pack = X.packOf(spec, engine), key = keyOf(spec, engine)
  try {
    await S.installPack(key, pack)
    return { id: on ? (await S.confirm(user, { kind: engine, key, ...pack })).id : null, why: '' }
  } catch (e) { console.warn('[examples] company data', spec.id, e.message); return { id: null, taken: e.code === 'owned', why: L(`「${spec.name}」의 회사 자료는 켜지 않았어요: ${e.message}`, `The company data of "${spec.name}" was not turned on: ${e.message}`) } }
}
const onAlready = async (spec) => (await q('select 1 from proc_def where lower(id)=$1 and tenant_id=$2 and not coalesce(isdeleted,false)', [spec.pid, T()])).length > 0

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
async function toMap(user, spec, beforeShown) {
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
  await beforeShown()
  await cypher(`MATCH (b:Process {key:$key}) SET b.status='suggested'`, { key: p.key }, w)
}

// ---------- 보기용 건 ----------
// the cases as the engine leaves them: each step handed in, by its role's holder, with the way that was pressed; the step after the last one open
async function seedSamples(run, spec, { roles, agents }, picks = null) {
  const cell = PICKS[spec.id]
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
      // (a customer is the customer's own row; when nobody keeps the customers as cases, the cell is left empty)
      const row = picks && cell in values ? { [cell]: picks.get(values[cell]) ?? null } : {}
      const out = { ...values, ...row, ...dates, ...(w ? { decision: w.value, ...(why ? { decision_reason: why } : {}), a2ui: { event: wayEvent(`decision=${w.value}`), button: w.label, way: { kind: w.kind, toId: to, toName: to === X.END ? null : X.stepBy(spec, to).name, ...(why ? { reason: why } : {}) }, at: new Date(Date.now() - at * 3600e3).toISOString() } } : {}) }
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
// the sample customers as rows of the company's table → Map(name → {id, name}); their cases are put in when the register has none yet
async function sampleRows(user, S) {
  const reg = X.exampleOf('customer-register'), like = `${reg.pid}.${SAMPLE}%`, table = X.tableIds(reg)[0], out = new Map()
  const p = await S.linkFor(reg.pid, { kind: 'def' })
  if (!p || !await onAlready(reg)) return out
  const cases = () => q(`select proc_inst_id as id from bpm_proc_inst where tenant_id=$1 and proc_def_id=$2 and proc_inst_id like $3 and not coalesce(is_deleted,false)`, [T(), reg.pid, like])
  let list = await cases()
  if (!list.length) {
    const held = new Map((await q('select role, user_id::text as id from pro_role_assignments where tenant_id=$1 and proc_def_id=$2', [T(), reg.pid])).map((r) => [r.role, r.id]))
    const c = await pool.connect()
    try {
      await c.query('begin'); await c.query('select pg_advisory_xact_lock(hashtext($1))', [`pgl-example:${T()}:${reg.id}`])
      if (!(await c.query('select 1 from bpm_proc_inst where tenant_id=$1 and proc_def_id=$2 and proc_inst_id like $3 and not coalesce(is_deleted,false) limit 1', [T(), reg.pid, like])).rows.length) await seedSamples((t, x) => c.query(t, x).then((r) => r.rows), reg, { roles: Object.fromEntries(reg.roles.map((r) => [r.name, held.get(r.name) || String(user.id)])), agents: {} })
      await c.query('commit')
    } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
    list = await cases()
  }
  await (await import('../../sor/outbox.js')).drain(p.id)
  for (const x of list) { const { row } = await S.madeBy(user, { case: x.id, table }); if (row) out.set(row.name, { id: row.id, name: row.name }) }
  return out
}
// they leave the boards as a discarded case does (버림 — is_deleted), and the rows they made leave the company's tables: a customer another
// row points to stays with its case (치울 수 있게 되면 그때 치운다), and it says so
export async function clearSamples(user, id) {
  await assertAdmin(user)
  const spec = specOf(id)
  const { cancelSet } = await import('../../enums.js')
  const left = await clearRows(user, spec)
  const rows = await q(`with gone as (update bpm_proc_inst set is_deleted=true, deleted_at=now(), updated_at=now() where tenant_id=$1 and proc_def_id=$2 and proc_inst_id like $3 and not (proc_inst_id = any($4)) and not coalesce(is_deleted,false) returning proc_inst_id),
      stop as (update todolist set ${await cancelSet()}, updated_at=now() where proc_inst_id in (select proc_inst_id from gone) and tenant_id=$1 and status::text not in ('DONE','CANCELLED') returning id) select proc_inst_id from gone`, [T(), spec.pid, `${spec.pid}.${SAMPLE}%`, left])
  return { ok: true, cleared: rows.length, left: left.length }
}
async function clearRows(user, spec) {
  const S = await sor()
  if (!await S.ready().catch(() => false)) return []
  const p = await S.linkFor(spec.pid, { kind: 'def' }), conn = p && await S.db.home()
  if (!conn) return []
  await (await import('../../sor/outbox.js')).drain(p.id)
  const made = (await S.db.tx(conn, { readOnly: true }, (c) => c.query(`select distinct table_id, row_id::text as id, case_id from "${S.db.sysOf(conn)}".cases where case_id like $1 and table_id = any($2)`, [`${spec.pid}.${SAMPLE}%`, X.tableIds(spec)]))).rows
  const left = new Set()
  // (the rows that point to another go before it)
  for (const t of [...spec.tables].reverse()) for (const r of made.filter((x) => x.table_id === t.id)) await S.rows.remove(user, null, t.id, r.id).catch((e) => { if (e.status === 404) return; if (e.code !== 'reference') throw e; left.add(r.case_id) })
  return [...left]
}

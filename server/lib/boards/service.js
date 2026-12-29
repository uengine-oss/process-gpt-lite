// 프로세스 보드 — the server side (change process-kanban-sales-example, design.md). A board is a view of one registered process definition
// (PO 12-20 「실행에 대해서는 순수하게 기존 프로세스 실행 엔진과 수행방법과 같다 … 칸반은 … 별도의 ui/ux 일뿐」):
//   - its columns are the definition's steps, its cards are the definition's instances where Process GPT's engine left them
//     (bpm_proc_inst.current_activity_ids — several in a parallel part), read here and never written;
//   - per column: how many are there and how long they have waited (the bottleneck);
//   - who sees which instance: the instance page's own rule (lib/processes.js canSeeInstance — a company administrator all of them, anyone
//     else the ones they take part in or hold a work item of);
//   - a batch of one step's work items handed in with one choice (단계별 승인 일괄 처리): each one through the engine's own hand-in
//     (lib/engine.js submitTodo — the same call as the instance page and the Home card's choice buttons), each with its own result.
// Starting an instance is the existing POST /api/processes/:id/start with the definition's start form. A card opens its case at the step it
// is in now (the work screen — /routines/<instId>/work, lib/boards/work.js — change process-board-first-workitem-view); the whole instance page
// stays a link from there. The hub lists the process that moved most recently first (PO 12-27 「최근에 업데이트된 … 그것부터」 — rules.js hubOrder), and
// a board or the hub can be filtered by a project the cases hang on (lib/boards/projects.js — its table, SQL 094, is the only one).
import * as RF from '../stepUi/refs.js'
import { config } from '../../config.js'
import { q, ENGINE_TZ } from '../supa.js'
import { L } from '../lang.js'
import { isAdmin } from '../team.js'
import { people } from '../people.js'
import { INVOLVED, isMyStep } from '../processes.js'
import { choicesOf } from '../notify.js'
import { isMapSnapshot } from '../ontology/classic.js'
import * as R from './rules.js'
import * as PJ from './projects.js'
import { labelOf } from '../instanceName.js'

const T = () => config.tenantId
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export class BoardError extends Error {
  constructor(status, message, code = null) { super(message); this.status = status; if (code) this.code = code }
}
const fail = (status, message, code = null) => new BoardError(status, message, code)
const notFound = () => fail(404, L('프로세스를 찾지 못했어요.', 'The process was not found.'), 'not_found')
// at most this many work items in one batch (each is one engine call, one after another), and this many instances on one board (the
// newest — the screen says so when there are more)
export const BATCH_MAX = 50
export const BOARD_MAX = 500

// the instances a person sees: the instance page's own rule (lib/processes.js INVOLVED — $2 email · $3 id)
const who = (user) => [user.email || '(no-email)', String(user.id)]

// ---------- the boards (the hub): every registered definition, with how many of its instances are open for this person ----------
// Process GPT's (Classic) definitions only — the same ones the map's 「Classic 정의」 list offers (lib/ontology/classic.js isClassic): a
// snapshot the company's process map made for a case it runs (onto_…) is not a board — that case is the map's (its 「지켜보기」 and
// instance page), started from the map's start card, not from a board.
export async function listBoards(user, { project = '' } = {}, deps = {}) {
  const P = deps.processes || await import('../processes.js')
  const defs = (await P.listDefinitions()).filter((d) => !isMapSnapshot(d.id))
  // a project (the hub filtered by one — a project's 「프로세스」): only its cases count, and only the processes it has cases of are listed
  const pj = project ? await PJ.projectOf(user, project) : null
  const inProject = pj ? await PJ.instancesOf(pj.id) : null
  // (an instance of no definition — a case the map runs itself — is no board's here; 「내 차례」 is a join over the work items, one pass — a look
  // per instance took 2 s for 500 instances, change process-board-map-bpmn MB-I-06)
  const [counts, mineRows] = await Promise.all([
    q(`select lower(i.proc_def_id) as def, count(*) filter (where i.status::text <> 'COMPLETED')::int as open, count(*)::int as cases,
         max(coalesce(i.updated_at, i.start_date at time zone '${ENGINE_TZ}')) as last
       from bpm_proc_inst i where i.tenant_id=$1 and i.proc_def_id is not null and not coalesce(i.is_deleted,false) and ${INVOLVED}
         and ($4::text[] is null or i.proc_inst_id = any($4::text[])) group by 1`, [T(), ...who(user), inProject]),
    q(`select lower(i.proc_def_id) as def, count(distinct i.proc_inst_id)::int as mine
       from bpm_proc_inst i join todolist t on t.proc_inst_id = i.proc_inst_id
       where i.tenant_id=$1 and i.proc_def_id is not null and not coalesce(i.is_deleted,false)
         and t.status::text in ('IN_PROGRESS','TODO','NEW') and (t.status::text in ('IN_PROGRESS','SUBMITTED','PENDING') or t.activity_id = any(i.current_activity_ids))
         and not (coalesce(t.agent_orch,'') <> '' and t.agent_mode::text = 'COMPLETE')
         and (t.user_id like '%'||$2||'%' or t.user_id like '%'||$3||'%')
         and ($4::text[] is null or i.proc_inst_id = any($4::text[])) group by 1`, [T(), ...who(user), inProject]),
  ])
  const mineBy = new Map(mineRows.map((r) => [r.def, r.mine]))
  const by = new Map(counts.map((r) => [r.def, { ...r, mine: mineBy.get(r.def) || 0 }]))
  const boards = defs.map((d, i) => {
    const c = by.get(String(d.id).toLowerCase())
    return { id: d.id, name: d.name, description: d.description || '', open: c?.open || 0, mine: c?.mine || 0, cases: c?.cases || 0, last: c?.last ? new Date(c.last).getTime() : null, order: i }
  })
  // the processes of the company's process map, each a board too (change process-board-map-bpmn — lib/boards/mapBoard.js: read from the map
  // when the hub is looked at, nothing stored); a map that cannot be read now leaves the hub with the definitions
  const MB = deps.mapBoard || await import('./mapBoard.js')
  const maps = await MB.mapBoards(user, { inProject }, deps).catch((e) => { console.warn('[boards] map processes', e.message); return [] })
  const all = [...boards, ...maps.map((b, i) => ({ ...b, order: boards.length + i }))].filter((b) => !pj || b.cases > 0)
  return { boards: R.hubOrder(all).map(({ order: _o, ...b }) => b), admin: await isAdmin(user), project: pj }
}

// A process of the company's process map → the Process GPT definition it was moved from (pro_def_links — process-map-formal 「Classic 정의를
// 골라 지도로 옮긴다」), or null. The map's 「보드」 opens the process's own board (lib/boards/mapBoard.js — change process-board-map-bpmn
// D3); this is the link from there to the cases the definition still runs on Process GPT's engine. (a snapshot the map made is not one)
export async function linkedDefOf(key) {
  const [l] = await q(`select l.proc_def_id as id, d.name from pro_def_links l left join proc_def d on d.id = l.proc_def_id and d.tenant_id = l.tenant_id
                       where l.tenant_id=$1 and l.proc_key=$2 and l.state <> 'removed' order by l.at desc limit 1`, [T(), String(key || '').slice(0, 300)]).catch(() => [])
  return l && !isMapSnapshot(l.id) ? { id: l.id, name: l.name || l.id } : null
}

// ---------- one board ----------
async function definition(defId, deps) {
  const P = deps.processes || await import('../processes.js')
  const def = isMapSnapshot(defId) ? null : await P.getDefinition(String(defId || ''))
  if (!def) throw notFound()
  return { def, P }
}

// the instances of the definition this person sees (open ones, and the ones finished in the last 30 days), with their work items
async function instancesOf(def, user, only = null) {
  const rows = await q(`select i.proc_inst_id, i.proc_inst_name, i.status::text as status, i.current_activity_ids, i.start_date, i.end_date, i.updated_at
                        from bpm_proc_inst i where i.tenant_id=$1 and lower(i.proc_def_id)=lower($4) and not coalesce(i.is_deleted,false)
                          and (i.status::text <> 'COMPLETED' or coalesce(i.end_date, i.start_date) > (now() at time zone '${ENGINE_TZ}') - interval '30 days')
                          and ${INVOLVED} and ($5::text[] is null or i.proc_inst_id = any($5::text[]))
                        order by coalesce(i.updated_at, i.start_date at time zone '${ENGINE_TZ}') desc nulls last limit ${BOARD_MAX + 1}`, [T(), ...who(user), def.id, only])
  // (one more than the cap is read only to tell 「more than 500」 — the board shows the latest 500 and says so)
  const over = rows.length > BOARD_MAX
  if (over) rows.length = BOARD_MAX
  const todos = rows.length ? await q(`select id::text as id, proc_inst_id, activity_id, status::text as status, user_id, agent_orch, agent_mode::text as agent_mode, output, start_date, updated_at
                                       from todolist where proc_inst_id = any($1::text[]) order by start_date nulls last`, [rows.map((r) => r.proc_inst_id)]) : []
  const by = new Map()
  for (const t of todos) (by.get(t.proc_inst_id) || by.set(t.proc_inst_id, []).get(t.proc_inst_id)).push(t)
  return Object.assign(rows.map((i) => ({ i, todos: by.get(i.proc_inst_id) || [] })), { over })
}

// one instance as a card: its columns now, since when it has been in each, who holds its current steps, the work item of a current step
// that is this person's (a batch hands those in), and what was asked (the first hand-in's values — for the search and the card's line)
//   def: the board's definition — a case whose name is still mechanical (the definition's own · an id · the old 「<정의>_<uuid>」) shows as
//   「<process> · <start time>」 until completion's naming step names it (lib/instanceName.js)
export function cardOf(columns, { i, todos }, user, held = new Set(), def = null) {
  const where = R.instanceStages(columns, i, todos)
  const current = where.closed ? [] : where.stages
  const open = todos.filter((t) => current.includes(String(t.activity_id)) && R.OPEN_TODO.includes(String(t.status)))
  const owners = [...new Set(open.flatMap((t) => R.holdersOf(t.user_id)).filter((x) => UUID.test(x)))]
  const mine = {}
  for (const t of open) if (!held.has(String(t.id)) && isMyStep(t, user, R.reachedOf(t, i))) mine[String(t.activity_id)] = t.id
  const first = todos.find((t) => t.output && typeof t.output === 'object')
  const vals = first ? Object.values(first.output).find((v) => v && typeof v === 'object' && !Array.isArray(v)) || first.output : {}
  return {
    id: i.proc_inst_id, title: labelOf(i, def), status: i.status, stages: where.stages, primary: where.primary, closed: where.closed,
    since: Object.fromEntries(current.map((k) => [k, R.enteredAt(todos, k, i)])), owners, mine,
    fields: Object.fromEntries(Object.entries(vals || {}).filter(([, v]) => v == null || typeof v !== 'object').slice(0, 20)),
    started_at: i.start_date, ended_at: i.end_date, updated_at: i.updated_at || i.start_date,
  }
}

// (what 「새 건」 says of the first step: its completion criteria · nothing has to be written on one without a form)
const startsWith = (def) => { const f = def.steps.find((x) => x.id === def.firstActivity); return { checkpoints: f?.checkpoints || [], step: f?.name || '', closes: true, ...(def.startForm.plain ? { optional: true } : {}) } }
export async function getBoard(user, defId, filters = {}, deps = {}) {
  const { def, P } = await definition(defId, deps)
  const columns = R.columnsOf(def)
  // each step's choice (its form's 「승인 · 반려」) — what a batch of that column offers
  for (const c of columns) {
    if (!c.formId) continue
    const form = await P.getForm(c.formId).catch(() => null)
    const ch = choicesOf(form)
    if (ch) c.choice = ch
  }
  // a project (the board filtered by one — ?project=): only its cases; the project must be one this person is in
  const pj = filters.project ? await PJ.projectOf(user, filters.project) : null
  const rows = await instancesOf(def, user, pj ? await PJ.instancesOf(pj.id) : null)
  const held = await heldOf(rows.flatMap((x) => x.todos.filter((t) => R.OPEN_TODO.includes(String(t.status))).map((t) => t.id)), deps)
  // the project each case hangs on — named only to the people in that project (lib/boards/projects.js)
  const [links, mineP] = await Promise.all([PJ.linksOf(rows.map((x) => x.i.proc_inst_id)).catch(() => new Map()), PJ.myProjects(user).catch(() => new Map())])
  const all = rows.map((x) => {
    const c = cardOf(columns, x, user, held, def)
    const p = links.get(c.id)
    return p && mineP.has(p) ? { ...c, project: { id: p, title: mineP.get(p) } } : c
  })
  const now = Date.now()
  const neck = R.bottleneck(columns, all, now)
  const cards = R.filterCards(all, filters)
  const names = await people([...new Set(all.flatMap((c) => c.owners))])
  return {
    board: { id: def.id, name: def.name, description: def.description || '', roles: def.roles || [] },
    columns, stats: neck.stats, bottleneck: neck.top, now,
    cards, total: all.length, capped: !!rows.over,
    // the start form (the definition's first step) — 「＋ 신규」 starts an instance with it through POST /api/processes/:id/start
    startForm: def.startForm ? { fields: RF.withRefs(def.startForm, await RF.startRefs(user, def)).fields || [], ...startsWith(def) } : null, canStart: !!def.firstActivity,
    startWhy: def.firstActivity ? null : L('첫 단계가 없는 정의라 새 건을 시작하지 못해요.', 'This definition has no first step to start from.'),
    people: Object.fromEntries([...names].map(([k, p]) => [k, { name: p.name, picture: p.picture }])),
    me: { id: String(user.id), admin: await isAdmin(user) },
    project: pj,
    data: await (await import('../sor/index.js')).linkFor(def.id, { kind: 'def', user }),
    ask: await (await import('../companyData.js')).offered(user),
    // the projects of this person's that cases on this board hang on (the board's 「프로젝트」 filter)
    projects: [...new Map(all.filter((c) => c.project).map((c) => [c.project.id, c.project])).values()],
  }
}

// a step a case of the map holds until its owner's 「진행」 (lib/ontology/runmode.js heldTodos — the same as 내 할 일, lib/processes.js
// myTodos) is no one's to hand in yet
export async function heldOf(ids, deps = {}) {
  if (!ids.length) return new Set()
  const M = deps.runmode || await import('../ontology/runmode.js')
  return M.heldTodos(ids).catch(() => new Set())
}

// ---------- 단계별 일괄 처리: one step's work items, one choice, each handed in through the engine ----------
// body: {activity, todos: [work item ids], choice} — the choice is one of the step form's own options (the server reads them again: a value
// the screen made up is refused). Each work item must be this definition's, at this step, still open, reached and this person's (as
// their Home card and their instance page would hand it in) — otherwise that one is refused and the others go on. Each is handed in with
// its draft values and the choice (as the Home card's choice buttons do — lib/notify.js act), one after another. → {results: [{todo, inst,
// ok, code?, error?}]}
export async function batch(user, defId, body = {}, deps = {}) {
  const { def, P } = await definition(defId, deps)
  const col = R.columnsOf(def).find((c) => c.key === String(body.activity || '') && c.kind !== 'done')
  if (!col) throw fail(400, L('그런 단계가 없어요.', 'There is no such step.'), 'no_step')
  const choice = choicesOf(col.formId ? await P.getForm(col.formId).catch(() => null) : null)
  if (!choice) throw fail(400, L('이 단계는 고를 것(승인 · 반려 같은)이 없어 한꺼번에 처리할 수 없어요. 건마다 인스턴스 화면에서 제출해 주세요.', 'This step has no choice (such as approve or reject) to hand in together. Hand each one in on its instance page.'), 'no_choice')
  const pick = String(body.choice ?? '')
  if (!choice.options.some((o) => o.key === pick)) throw fail(400, L('보기에서 골라 주세요.', 'Choose one of the options.'), 'bad_choice')
  const ids = [...new Set((Array.isArray(body.todos) ? body.todos : []).map(String))].filter((x) => UUID.test(x))
  if (!ids.length) throw fail(400, L('처리할 건을 골라 주세요.', 'Choose the items to hand in.'), 'empty')
  if (ids.length > BATCH_MAX) throw fail(400, L(`한 번에 ${BATCH_MAX}건까지예요.`, `Up to ${BATCH_MAX} at a time.`), 'too_many')
  const E = deps.engine || await import('../engine.js')
  const results = []
  for (const id of ids) {
    const [t] = await q(`select t.id::text as id, t.proc_inst_id, t.proc_def_id, t.activity_id, t.status::text as status, t.user_id, t.agent_orch, t.agent_mode::text as agent_mode, i.current_activity_ids
                         from todolist t left join bpm_proc_inst i on i.proc_inst_id = t.proc_inst_id where t.id::text=$1 and t.tenant_id=$2`, [id, T()])
    if (!t || String(t.proc_def_id || '').toLowerCase() !== String(def.id).toLowerCase() || String(t.activity_id) !== col.key) { results.push({ todo: id, inst: t?.proc_inst_id || null, ok: false, code: 'not_here', error: L('이 단계의 건이 아니에요.', 'Not an item of this step.') }); continue }
    if ((await heldOf([id], deps)).has(id) || !isMyStep(t, user, R.reachedOf(t, t))) { results.push({ todo: id, inst: t.proc_inst_id, ok: false, code: 'not_yours', error: L('내가 처리할 차례가 아니에요.', 'Not yours to hand in now.') }); continue }
    try {
      const d = await P.getTodo(id)
      await E.submitTodo({ me: user, todoId: id, values: { ...(d?.values || {}), [choice.field]: pick } })
      results.push({ todo: id, inst: t.proc_inst_id, ok: true })
    } catch (e) {
      console.warn('[boards] batch item', id, e.message)
      results.push({ todo: id, inst: t.proc_inst_id, ok: false, code: 'failed', error: L('제출하지 못했어요.', "It couldn't be handed in.") + (e.message ? ` (${String(e.message).slice(0, 120)})` : '') })
    }
  }
  console.log(`[boards] batch ${def.id} · ${col.key} · ${pick} → ${results.filter((r) => r.ok).length}/${results.length}`)
  return { results, choice: pick }
}

// 프로세스 보드 — a process of the company's process map (change process-board-map-bpmn, design.md D1 · D2 · D3). PO 12-25: 「온톨로지 (프로세스
// 지도) 프로세스도 보드를 만들 수 있음. (사실 보드는 만들어지는게 아니라, 그 정의를 읽어서 곧바로 UI 가 만들어지는거지... (별도 보드를 위한
// 메타데이터 등등의 동기화 할 필요가 없었어야 함)」. So nothing is made or stored for it:
//   - its columns are its definition's steps, read from the map when the board is looked at (lib/ontology/run.js procGraph · unfold — the
//     same walk its BPMN view draws, keyed by run.js actId — rules.js mapColumnsOf);
//   - its cards are its cases (pro_po_cases — both engines: a case the map runs itself, onto-map.…, and one the map runs through a snapshot
//     definition, onto_…) where their engine left them: the instance each runs in now (the last of its instances — a moved or rewound case
//     runs in a new one) read as any instance is (current_activity_ids · its work items — service.js cardOf, the same card as a definition's);
//   - who sees which case is the instance page's rule (lib/processes.js INVOLVED), the bottleneck, the filters and the project are the
//     definition board's own (rules.js bottleneck · filterCards · projects.js — a case hangs on a project by its first instance, which a
//     move keeps).
// 「＋ 신규」 (change process-board-case-flow D1): the content of the process's first step, typed here, starts a case through the map's own start
// (POST /api/ontology/cases — the start card's) — or the reason it does not start now (events.js notStartable: 관찰 · a proposal not adopted).
// No batch: a map step's form has no choice (승인 · 반려) to hand in together. Server route: GET /api/boards/map/:key (routes/boards.js).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'
import { isAdmin } from '../team.js'
import { people } from '../people.js'
import { INVOLVED } from '../processes.js'
import { statusSql } from '../enums.js'
import * as R from './rules.js'
import * as PJ from './projects.js'
import { cardOf, heldOf, linkedDefOf, BoardError, BOARD_MAX } from './service.js'

const T = () => config.tenantId
const fail = (status, message, code = null) => new BoardError(status, message, code)
const notFound = () => fail(404, L('프로세스를 찾지 못했어요.', 'The process was not found.'), 'not_found')
const who = (user) => [user.email || '(no-email)', String(user.id)]
const END = '__end__'
// the instance a case runs in now, and the one it started in (a project's link is on it — it stays when a move starts a new instance)
const NOW_INST = 'c.instances[cardinality(c.instances)]'
const FIRST_INST = 'c.instances[1]'
// a work item of this person's to hand in now (the hub's 「내 차례」 — listBoards' reading) that the map is not holding for its owner's 「진행」.
// The person's open work items and the open cases' instances now, each read once (materialized parts), then matched: a case's instance now
// is an expression (its last instance), and read as one join the planner — misjudging how many cases there are just after many came in —
// read the whole work item table once per case: 500 cases, 3 s (MB-I-06)
const MINE_SQL = `with mine as materialized (
                    select t.id, t.proc_inst_id, t.activity_id, t.status::text as status from todolist t
                    where t.status::text in ('IN_PROGRESS','TODO','NEW') and not (coalesce(t.agent_orch,'') <> '' and t.agent_mode::text = 'COMPLETE')
                      and (t.user_id like '%'||$2||'%' or t.user_id like '%'||$3||'%')
                      and not exists (select 1 from pro_case_steps s where s.todo_id = t.id and s.state in ('waiting','planned') and s.hold_item))
                  , cur as materialized (
                    select c.bundle, c.instances[cardinality(c.instances)] as inst from pro_po_cases c
                    where c.tenant_id = $1 and c.status = 'running' and ($4::text[] is null or c.instances[1] = any($4::text[])))
                  select c.bundle as proc, count(distinct i.proc_inst_id)::int as mine
                  from mine t join bpm_proc_inst i on i.proc_inst_id = t.proc_inst_id and i.tenant_id = $1 join cur c on c.inst = i.proc_inst_id
                  where i.status::text <> 'COMPLETED' and not coalesce(i.is_deleted,false)
                    and (t.status = 'IN_PROGRESS' or t.activity_id = any(i.current_activity_ids)) group by 1`

async function store(deps) { return deps.store || import('../ontology/store.js') }
async function run(deps) { return deps.run || import('../ontology/run.js') }

// ---------- the hub: the map's processes, each a board ----------
// every flow of the map (not a routine) that starts cases now (자동 · 제안 — events.js listableOf), and any other with cases of its own (one
// watched now — 관찰 — whose cases started before). No map (Ontological not connected): none. inProject: the instances of a project (the hub
// filtered by one) — a case counts when its first instance is one of them.
export async function mapBoards(user, { inProject = null } = {}, deps = {}) {
  const S = await store(deps)
  if (!S.ontologyEnabled()) return []
  const procs = (await S.cypher('MATCH (b:Process) RETURN b')).map((r) => S.parseProcess(r.b)).filter((b) => b?.key && b.status !== 'gone' && (b.kind || 'flow') !== 'routine')
  if (!procs.length) return []
  const [counts, mine] = await Promise.all([
    q(`select c.bundle as proc,
         count(*) filter (where c.status = 'running' and i.status::text <> 'COMPLETED')::int as open, count(*)::int as cases,
         max(coalesce(i.updated_at, c.updated_at)) as last
       from pro_po_cases c join bpm_proc_inst i on i.proc_inst_id = ${NOW_INST} and i.tenant_id = c.tenant_id
       where c.tenant_id=$1 and not coalesce(i.is_deleted,false) and ${INVOLVED}
         and ($4::text[] is null or ${FIRST_INST} = any($4::text[])) group by 1`, [T(), ...who(user), inProject]),
    q(MINE_SQL, [T(), ...who(user), inProject]),
  ])
  const by = new Map(counts.map((r) => [r.proc, r]))
  const mineBy = new Map(mine.map((r) => [r.proc, r.mine]))
  const { listableOf } = deps.events || await import('../ontology/events.js')
  const offered = new Set(listableOf(procs).map((b) => b.key))
  return procs.filter((b) => offered.has(b.key) || by.get(b.key)?.cases).map((b) => {
    const c = by.get(b.key)
    return { id: b.key, kind: 'map', stage: b.status || '', name: b.name || b.key, description: b.description || '', open: c?.open || 0, mine: mineBy.get(b.key) || 0, cases: c?.cases || 0, last: c?.last ? new Date(c.last).getTime() : null }
  })
}

// ---------- one board ----------
// The process as the map has it now (refined when a person corrected it — what its cases run): its starts and the walk from each
export async function mapDefinition(key, deps = {}) {
  const S = await store(deps)
  if (!S.ontologyEnabled()) throw fail(503, L('회사 프로세스 지도가 연결되지 않아 이 보드를 읽지 못했어요.', "The company's process map is not connected, so this board can't be read."), 'no_map')
  const Run = await run(deps)
  let view
  try { view = await Run.procGraph(String(key || '').slice(0, 300)) } catch (e) { if (e.status === 404) throw notFound(); throw e }
  if (view.proc.kind === 'routine') throw fail(400, L('루틴은 흐름이 없어 보드가 없어요.', 'A routine has no flow, so it has no board.'), 'routine')
  const theta = view.proc.theta ?? 0.05
  // the main start first (procbpmn.js viewAndEntry — the one its BPMN view draws), then the others
  const entries = (view.proc.entries || []).filter((k) => view.tasks.has(k))
  if (!entries.length && view.tasks.size) entries.push([...view.tasks.keys()][0])
  const walks = entries.map((e) => Run.unfold(view, e, theta).nodes.filter((k) => k !== END))
  return { view, entries, walks, actId: Run.actId }
}

// the cases of the process this person sees (open ones, and the ones finished in the last 30 days), each with the instance it runs in now
// and that instance's work items
async function casesOf(key, user, only = null) {
  const rows = await q(`select c.id::text as case_id, c.engine, c.status as case_status, ${FIRST_INST} as first_inst, c.request,
                          i.proc_inst_id, i.proc_inst_name, i.status::text as status, i.current_activity_ids, i.start_date, i.end_date, i.updated_at
                        from pro_po_cases c join bpm_proc_inst i on i.proc_inst_id = ${NOW_INST} and i.tenant_id = c.tenant_id
                        where c.tenant_id=$1 and c.bundle=$4 and not coalesce(i.is_deleted,false)
                          and ((c.status = 'running' and i.status::text <> 'COMPLETED') or coalesce(i.updated_at, c.updated_at) > now() - interval '30 days')
                          and ${INVOLVED} and ($5::text[] is null or ${FIRST_INST} = any($5::text[]))
                        order by coalesce(i.updated_at, c.updated_at) desc nulls last limit ${BOARD_MAX + 1}`, [T(), ...who(user), key, only])
  // (one more than the cap is read only to tell 「more than 500」 — the board shows the latest 500 and says so)
  const over = rows.length > BOARD_MAX
  if (over) rows.length = BOARD_MAX
  const todos = rows.length ? await q(`select id::text as id, proc_inst_id, activity_id, activity_name, ${statusSql()} as status, user_id, agent_orch, agent_mode::text as agent_mode, output, start_date, updated_at
                                       from todolist where proc_inst_id = any($1::text[]) order by start_date nulls last`, [rows.map((r) => r.proc_inst_id)]) : []
  const by = new Map()
  for (const t of todos) (by.get(t.proc_inst_id) || by.set(t.proc_inst_id, []).get(t.proc_inst_id)).push(t)
  return Object.assign(rows.map((r) => ({ i: R.mapCaseInst(r), todos: by.get(r.proc_inst_id) || [], c: r })), { over })
}

// the request's plain values a case started with (a map case keeps them on its row — its first step has no 요청 접수 form): the card's search
const plain = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => v != null && v !== '' && typeof v !== 'object').map(([k, v]) => [k, String(v).slice(0, 500)]).slice(0, 10))

// how a case starts from here: what the first step leaves — the items its definition names, else one text (lib/firstStep.js). One form per start
async function startOf(user, view, entries, deps) {
  const { notStartable } = deps.events || await import('../ontology/events.js')
  const why = entries.length ? notStartable(view.proc) : L('시작하는 단계가 없어 새 건을 시작하지 못해요.', 'It has no step to start from.')
  if (why) return { canStart: false, startWhy: why, startForm: null }
  const FS = deps.firstStep || await import('../firstStep.js')
  const lanes = await (deps.lanesOf || (async () => { const Ln = await import('../ontology/lanes.js'); return Ln.freezeLanes(view.proc.key, [...view.tasks.values()].map(Ln.laneRoleOf)) }))().catch(() => null)
  const forms = {}
  for (const e of entries) forms[e] = { id: null, step: e, ...await FS.formOf(user, view, e, { lanes }) }
  return { canStart: true, startWhy: null, startForm: forms[entries[0]], startForms: forms }
}

export async function getMapBoard(user, key, filters = {}, deps = {}) {
  const k = String(key || '').slice(0, 300)
  const { view, entries, walks, actId } = await mapDefinition(k, deps)
  const pj = filters.project ? await PJ.projectOf(user, filters.project) : null
  const rows = await casesOf(k, user, pj ? await PJ.instancesOf(pj.id) : null)
  const columns = R.mapColumnsOf(walks, view.tasks, { idOf: actId, extra: R.stepsAt(rows) })
  const held = await heldOf(rows.flatMap((x) => x.todos.filter((t) => R.OPEN_TODO.includes(String(t.status))).map((t) => t.id)), deps)
  const [links, mineP] = await Promise.all([PJ.linksOf(rows.map((x) => x.c.first_inst).filter(Boolean)).catch(() => new Map()), PJ.myProjects(user).catch(() => new Map())])
  const all = rows.map((x) => {
    const card = cardOf(columns, x, user, held)
    const out = { ...card, caseId: x.c.case_id, engine: x.c.engine || 'bpm', fields: { ...plain(x.c.request), ...card.fields } }
    const p = links.get(x.c.first_inst)
    return p && mineP.has(p) ? { ...out, project: { id: p, title: mineP.get(p) } } : out
  })
  const now = Date.now()
  const neck = R.bottleneck(columns, all, now)
  const cards = R.filterCards(all, filters)
  const names = await people([...new Set(all.flatMap((c) => c.owners))])
  // the Process GPT definition the process was moved from (its own board — the cases that definition still runs on Process GPT's engine)
  const linked = await linkedDefOf(k)
  return {
    board: { id: k, kind: 'map', name: view.proc.name || k, description: view.proc.description || '', stage: view.proc.status || '', roles: [...new Set(columns.map((c) => c.role).filter(Boolean))] },
    map: { key: k, entry: entries[0] || null, entries, linked },
    columns, stats: neck.stats, bottleneck: neck.top, now,
    cards, total: all.length, capped: !!rows.over,
    ...(await startOf(user, view, entries, deps)),
    people: Object.fromEntries([...names].map(([id, p]) => [id, { name: p.name, picture: p.picture }])),
    me: { id: String(user.id), admin: await isAdmin(user) },
    project: pj,
    data: await (await import('../sor/index.js')).linkFor(k, { kind: 'map', user }),
    // (its cases may be asked about in words here — 「묻기」, change data-ask-anywhere)
    ask: await (await import('../companyData.js')).offered(user),
    projects: [...new Map(all.filter((c) => c.project).map((c) => [c.project.id, c.project])).values()],
  }
}

// ---------- a case of the map, from one of its instances (the work screen — lib/boards/work.js) ----------
// → {id, proc, engine, status, started_by, first, instances, request} | null (an instance no case of the map runs in)
export async function mapCaseOf(instId) {
  const [c] = await q(`select id::text as id, bundle as proc, entry_task, engine, status, started_by::text as started_by, instances[1] as first, instances, request, history, trigger
                       from pro_po_cases where tenant_id=$1 and $2 = any(instances) limit 1`, [T(), String(instId || '')])
  return c || null
}
// the instance a case's project link is kept on: its first one (a map case's) — any other instance is its own
export async function projectKeyOf(instId) {
  const c = await mapCaseOf(instId).catch(() => null)
  return c?.first || String(instId || '')
}

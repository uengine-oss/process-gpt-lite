// 레인(역할)마다 누가 하나 · 에이전트 우선순위 · 템플릿 폴더 (녹화 rec-1815 2026-11-29 — 「스윔레인에 대해서 해당 에이전트가 곧바로 사용되는
// 걸로, 그 에이전트 설정할 때 템플릿 폴더를 설정할 수도 있고 … 전체 흐름의 템플릿 폴더가 있을 수도 있겠고 … 우선순위를 정할 수 있고, 그 중에서
// 가장 최선의 걸 상황 따라 못 쓸 수도 있기 때문에」). 계약: lib/ontology/contracts.md.
//   표 sql/069 pro_lane_agents — 이력: 저장할 때마다 한 줄, (proc_key, role)마다 가장 늦은 줄이 지금 설정(047 간선 설정처럼). proc_key '*' =
//     회사 기본, role '*' = 프로세스 전체(템플릿 폴더만).
//   읽는 순서: 일 정의가 직접 정한 것(머리말 agent: local:* · lane: own) → (프로세스, 역할) → (회사, 역할) → 없음(지금처럼).
//   건은 시작할 때 그때의 레인을 고정한다(sql/070 pro_po_cases.lanes — freezeLanes): 바꾸면 새 건부터, 진행 중인 건은 고정한 것을 쓴다. 고정한
//     것이 없는 건(070 전에 시작한 건)은 레인 없이 지금처럼 돈다.
//   단계가 만들어질 때(mapengine.js createItem · run.js contractOf) laneFor → stepPlan 이 단계의 꼴(사람 · 초안 · 에이전트)과 로컬 CLI 설정을
//     정하고, 데스크톱 CLI 는 그 단계를 가져갈 때 우선순위 목록에서 고른다(localAgents/steps.js take → agents.js pickAgent).
// 상태는 모두 DB 에 — 이 파일은 메모리에 아무것도 두지 않는다(서버가 여러 대여도 같다).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { NAMES, NOT_FIRST, SERVER, localOf, normalize, badTemplateLabel } from '../localAgents/agents.js'
import { L } from '../lang.js'

const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const ALL = '*'
export const MODES = ['person', 'draft', 'complete']
export const MODE_KO = { person: '사람', draft: 'AI 초안 먼저', complete: 'AI 끝까지' }
export const MAX_AGENTS = 6
export const MAX_FOLDERS = 10
export const MAX_WAIT = 60 * 24 * 14
// the lane a task of the map is in: its role (an agent's step of the map stays in its role's lane — the lane names its agent)
export const laneRoleOf = (t) => clean(t?.role) || '담당자'
// a task's runner as a lane's mode
export const runnerMode = (runner) => (runner === 'agent' ? 'complete' : runner === 'draft' ? 'draft' : 'person')
// a step's kind (stepPlan) as the lane mode it runs in — what a screen shows as 「누가」 (effectiveMode)
export const modeOfKind = (kind) => (kind === 'agent' ? 'complete' : kind === 'draft' ? 'draft' : 'person')

// ---------- pure ----------
// A request to set a lane → {mode, agents, waitMinutes, folders} (400 with what is wrong). role '*' (the process as a whole) holds only folders.
// 사람(mode person) keeps no agents and no wait: a list left on a person's lane would come back the day its mode changes. wait: the screen's
// 「못 쓸 때」 choice — true needs its minutes (a blank is refused, never saved as 「다음 순위로 바로」), false drops them; left out, the minutes
// alone say it (as before). A template folder's label of dots and spaces only names no folder (agents.js templateDir) — refused.
export function cleanLane(body = {}, { role = '' } = {}) {
  const whole = role === ALL
  let mode = body.mode == null || body.mode === '' ? null : String(body.mode)
  if (mode !== null && !MODES.includes(mode)) throw err(400, L(`mode 는 ${MODES.join(' · ')} 가운데 하나예요(사람 · AI 초안 먼저 · AI 끝까지).`, `mode is one of ${MODES.join(' · ')} (person · AI drafts first · AI to the end).`))
  const raw = Array.isArray(body.agents) ? body.agents.map((x) => clean(x)).filter(Boolean) : []
  const unknown = raw.filter((x) => !NAMES.includes(x))
  if (unknown.length) throw err(400, L(`모르는 에이전트예요: ${unknown.join(', ')} — ${NAMES.join(' · ')} 가운데서 골라요.`, `Unknown agent: ${unknown.join(', ')} — pick from ${NAMES.join(' · ')}.`))
  let agents = [...new Set(raw)]
  if (agents.length > MAX_AGENTS) throw err(400, L(`에이전트는 ${MAX_AGENTS}개까지 순서를 정해요.`, `Up to ${MAX_AGENTS} agents can be put in order.`))
  if (NOT_FIRST.includes(agents[0])) throw err(400, L('deepagents · Claude Code(서버)는 1순위로 둘 수 없어요 — 2순위부터 골라요(앞 순위를 못 쓸 때 넘길 곳).', 'deepagents · Claude Code (server) cannot come first — put them second or later (where a step goes when the one before cannot run it).'))
  let waitMinutes = null
  const wait = body.wait === true || body.wait === 'true' ? true : body.wait === false || body.wait === 'false' ? false : null
  const given = body.waitMinutes != null && String(body.waitMinutes).trim() !== ''
  if (wait === true && !given) throw err(400, L('기다리기를 골랐으면 몇 분 기다릴지 적어 주세요(1분 이상).', 'Waiting was chosen: say how many minutes to wait (1 or more).'))
  if (given && wait !== false) {
    const n = Number(body.waitMinutes)
    if (!Number.isFinite(n) || n <= 0) throw err(400, L('waitMinutes 는 1 이상의 분이거나 비워 두세요(다음 순위로 바로).', 'waitMinutes is a number of minutes, 1 or more — or leave it empty (the next one at once).'))
    waitMinutes = Math.min(Math.round(n), MAX_WAIT)
  }
  const fs = Array.isArray(body.folders) ? body.folders : []
  if (fs.length > MAX_FOLDERS) throw err(400, L(`템플릿 폴더는 ${MAX_FOLDERS}개까지예요.`, `Up to ${MAX_FOLDERS} template folders.`))
  const folders = []
  for (const f of fs) {
    const id = String(f?.folderId || f?.id || '').trim()
    if (!UUID.test(id)) throw err(400, L('템플릿 폴더는 id(folderId)로 골라요.', 'Pick a template folder by its id (folderId).'))
    if (folders.some((x) => x.folderId === id)) continue
    const label = clean(f?.label).slice(0, 80)
    if (badTemplateLabel(label)) throw err(400, L(`템플릿 폴더 이름 「${label}」은 쓸 수 없어요 — 점(.)과 빈칸만으로 된 이름은 폴더 이름이 아니에요.`, `The template folder name "${label}" cannot be used — a name of dots and spaces only is not a folder name.`))
    folders.push({ folderId: id, label })
  }
  if (mode === 'person') { agents = []; waitMinutes = null }
  if (whole) { mode = null; agents = []; waitMinutes = null }
  return { mode, agents, waitMinutes, folders }
}

const keyOf = (proc, role) => `${proc}\u0000${role}`
// a lane row as a setting (a cleared row is no setting)
export const rowLane = (r) => (!r || r.cleared ? null : {
  mode: MODES.includes(r.mode) ? r.mode : null,
  agents: (Array.isArray(r.agents) ? r.agents : []).filter((x) => NAMES.includes(x)),
  waitMinutes: Number.isFinite(Number(r.wait_minutes)) && Number(r.wait_minutes) > 0 ? Number(r.wait_minutes) : null,
  folders: (Array.isArray(r.folders) ? r.folders : []).filter((f) => f?.folderId).map((f) => ({ folderId: String(f.folderId), label: String(f.label || '') })),
})
// the latest row of each (proc_key, role) — rows newest first (the history's order) → Map(key → setting | null)
export function latestOf(rows = []) {
  const out = new Map()
  for (const r of rows) { const k = keyOf(r.proc_key, r.role); if (!out.has(k)) out.set(k, rowLane(r)) }
  return out
}
// the lane setting of a role in a process from the latest rows: the process's own, else the company's (null: none)
export function settingOf(latest, procKey, role) {
  const own = latest.get(keyOf(procKey, role))
  if (own) return { ...own, from: 'process' }
  const co = latest.get(keyOf(ALL, role))
  return co ? { ...co, from: 'company' } : null
}
// a lane setting of the process's or the company's (not the task's own say, not none): it decides the step's kind and agent (stepPlan)
export const isLaneDriven = (lane) => lane?.from === 'process' || lane?.from === 'company'
// a task whose definition decides for itself (「이 일만」): it names a local CLI (agent: local:…), or says lane: own
export const ownsLane = (def) => !!(def && (def.local || def.lane === 'own'))
function taskLane(def) {
  const mode = runnerMode(def.runner)
  const agents = def.local ? [`local:${def.local.agent}`, def.local.serverAgent || 'onto'] : mode === 'person' ? [] : ['onto']
  return { mode, agents: [...new Set(agents)], waitMinutes: def.local?.waitMinutes ?? null }
}

// The lane a step follows, from a case's frozen lanes (freezeLanes; null — a case started before lanes were kept: no lane) and the
// task's definition (taskdef.js taskDefinition — its own say comes first). → {mode, agents, waitMinutes, folders, from}
// A lane saved without a mode (only its folders, or only its agents) keeps mode null — the step is then what its definition says, an
// adopted process drafting every person's step first (stepPlan's 「as before」): filling it in from the runner here made an adopted
// process's person steps plain person steps (review C1). What a step runs as is stepPlan's (effectiveModeOf), not this mode.
export function laneFor(frozen, role, def = null) {
  const lane = frozen?.roles?.[role] || null
  const folders = lane?.folders || []
  if (ownsLane(def)) return { ...taskLane(def), folders, from: 'task' }
  if (lane) return { mode: MODES.includes(lane.mode) ? lane.mode : null, agents: lane.agents || [], waitMinutes: lane.waitMinutes ?? null, folders, from: lane.from || 'process' }
  return { mode: runnerMode(def?.runner), agents: [], waitMinutes: null, folders: [], from: null }
}

// What a step is (kind) and which local CLI settings it carries, from its definition and its lane (laneFor). A lane the task does not
// decide itself (from process · company): its mode says person · draft · agent (a lane left without a mode: as the definition says), its
// list's first local CLI is where the step starts (the whole list rides along — the desktop is chosen when the step is taken), a list
// that starts with the business agent runs it on the business agent. Otherwise (the task's own say, or no lane) as before: the
// definition's runner, every person's step of an adopted process drafted first, the definition's own local agent. A step whose 「사람」 is
// its own explicit choice (def.runnerOwn — the process's set_runner for it, or its own lane: own) stays a person's step in an adopted
// process too (검토 N5: an explicit choice for the step wins over the adoption default).
// → {kind: 'agent' | 'draft' | 'person', local: {agent, offline, serverAgent, waitMinutes, agents?} | null}
export const personSaid = (def = {}) => !!def.runnerOwn && (def.runner || 'person') === 'person'
export function stepPlan(def = {}, lane = null, { adopted = false } = {}) {
  const asBefore = () => {
    const runner = def.runner === 'agent'
    const draft = !runner && (def.runner === 'draft' || (adopted && !personSaid(def)))
    return { kind: runner ? 'agent' : draft ? 'draft' : 'person', local: runner || draft ? def.local || null : null }
  }
  if (!lane || lane.from === 'task' || lane.from == null) return asBefore()
  const kind = lane.mode === 'complete' ? 'agent' : lane.mode === 'draft' ? 'draft' : lane.mode === 'person' ? 'person' : asBefore().kind
  if (kind === 'person') return { kind, local: null }
  const agents = lane.agents || []
  const first = agents[0]
  if (!localOf(first)) return { kind, local: null }
  const serverAgent = agents.find((x, i) => i > 0 && SERVER.includes(x)) || 'onto'
  return { kind, local: normalize({ agent: first, offline: lane.waitMinutes ? 'wait' : 'server', serverAgent, waitMinutes: lane.waitMinutes, agents }) }
}
// the mode a step runs in: its kind (stepPlan) as a lane mode — person · draft · complete
export const effectiveModeOf = (def, lane, { adopted = false } = {}) => modeOfKind(stepPlan(def || {}, lane, { adopted }).kind)
// The modes a lane's steps run in (effectiveMode): each step of the lane in this process (its definition and the lane — a step that
// decides for itself is its own), and the lane's as a whole — the one mode its steps share that follow the lane, 'mixed' when they
// differ, and for a lane with no such step what a person's step of it would run as. tasks: [{key, role, def}] (deps.rolesOf).
export function laneModes(setting, role, tasks = [], { adopted = false } = {}) {
  const frozen = setting ? { roles: { [role]: setting } } : null
  const steps = (tasks || []).filter((t) => laneRoleOf(t) === role).map((t) => {
    const lane = laneFor(frozen, role, t.def || {})
    return { task: t.key, effectiveMode: effectiveModeOf(t.def || {}, lane, { adopted }), from: lane.from }
  })
  const follow = [...new Set(steps.filter((x) => x.from !== 'task').map((x) => x.effectiveMode))]
  const effectiveMode = follow.length === 1 ? follow[0] : follow.length > 1 ? 'mixed' : effectiveModeOf({ runner: 'person' }, laneFor(frozen, role, { runner: 'person' }), { adopted })
  return { effectiveMode, steps }
}

// the process's lanes as the screen lists them: its roles in the map's order (then roles with a setting of this process the map no
// longer has — extra), each with its setting and where it came from, and what its steps run as (effectiveMode · steps — laneModes; mode
// is only what was saved, null = not set). tasks · adopted: the process's steps with their definitions and its stage (deps.rolesOf).
export function lanesView(latest, procKey, roles = [], { tasks = [], adopted = false } = {}) {
  const names = [...new Set(roles.map((r) => clean(r)).filter((r) => r && r !== ALL))]
  const extra = [...latest.keys()].map((k) => k.split('\u0000')).filter(([p, r]) => p === procKey && r !== ALL && !names.includes(r) && latest.get(keyOf(p, r))).map(([, r]) => r)
  const lanes = [...names, ...extra].map((role) => {
    const s = settingOf(latest, procKey, role)
    return { role, mode: s?.mode || null, ...laneModes(s, role, tasks, { adopted }), agents: s?.agents || [], waitMinutes: s?.waitMinutes ?? null, folders: s?.folders || [], from: s?.from || null,
      ...(extra.includes(role) ? { extra: true } : {}) }
  })
  return { lanes, processFolders: latest.get(keyOf(procKey, ALL))?.folders || [], adopted: !!adopted }
}

// a case's lanes, kept on it when it starts → {at, processFolders, roles: {role: {mode, agents, waitMinutes, folders, from}}} (only the
// roles that have a setting — of this process, or the company's)
export function frozenOf(latest, procKey, roles = [], at = new Date()) {
  const names = new Set(roles.map((r) => clean(r)).filter(Boolean))
  for (const k of latest.keys()) { const [p, r] = k.split('\u0000'); if ((p === procKey || p === ALL) && r !== ALL) names.add(r) }
  const out = {}
  // (in a fixed order: the roles come in the graph's order, which the engine does not fix — run.js snapshot hashes these)
  for (const role of [...names].sort()) { const s = settingOf(latest, procKey, role); if (s) out[role] = s }
  return { at: new Date(at).toISOString(), processFolders: latest.get(keyOf(procKey, ALL))?.folders || [], roles: out }
}

// every template folder a case's lanes name (the process's, then each lane's), once
export function foldersOf(frozen, roles = null) {
  const seen = new Set(), out = []
  const add = (f) => { if (f?.folderId && !seen.has(f.folderId)) { seen.add(f.folderId); out.push({ folderId: f.folderId, label: f.label || '' }) } }
  for (const f of frozen?.processFolders || []) add(f)
  for (const [role, l] of Object.entries(frozen?.roles || {})) if (!roles || roles.includes(role)) for (const f of l.folders || []) add(f)
  return out
}

// a process's roles in the order its flow goes (order: refine.js flowOrder). Not the order the graph gives its tasks in: an unordered
// MATCH on the engine answers in its storage order, which moves as tasks are written (a refined view's proc.tasks is in that order)
export const rolesInFlow = (view, order) => [...new Set(order([...(view?.tasks?.values() || [])], view?.edges || [], view?.proc?.entries || []).filter(Boolean).map(laneRoleOf))]

// ---------- the database ----------
// (tests replace rolesOf: the process's roles come from the map — the graph — with its steps' definitions and its stage, for what each
// lane's steps run as: {name, roles, tasks?: [{key, role, def}], adopted?})
export const deps = {
  rolesOf: async (procKey) => {
    const { procGraph } = await import('./run.js')
    const { flowOrder } = await import('./refine.js')
    const { taskDefinition } = await import('./taskdef.js')
    const view = await procGraph(procKey)
    const tasks = []
    for (const t of flowOrder([...(view?.tasks?.values() || [])], view?.edges || [], view?.proc?.entries || []).filter((x) => x && x.status !== 'retired')) {
      tasks.push({ key: t.key, role: laneRoleOf(t), def: await taskDefinition(t.key, t) })
    }
    return { name: view.proc?.name || procKey, roles: rolesInFlow(view, flowOrder), tasks, adopted: view.proc?.status === 'adopted' }
  },
}

// the latest rows that bear on a process: its own and the company's (the history keeps the rest)
export async function latestFor(procKey) {
  const rows = await q(`select distinct on (proc_key, role) * from pro_lane_agents where tenant_id=$1 and proc_key = any($2)
                        order by proc_key, role, at desc, id desc`, [T(), [String(procKey), ALL]]).catch((e) => { if (e.code === '42P01') return []; throw e })
  return latestOf(rows)
}

// the company's defaults (proc '*' — 「운영 › 역할」 on the whole map): each role that has a company setting, then the roles asked for
// (roles — e.g. the one the sheet opened on) without one (from null). No process folders: they are a process's own.
export function companyLanes(latest, roles = []) {
  const named = [...latest.keys()].map((k) => k.split('\u0000')).filter(([p, r]) => p === ALL && r !== ALL && latest.get(keyOf(p, r))).map(([, r]) => r)
  const names = [...new Set([...named, ...roles.map((r) => clean(r)).filter((r) => r && r !== ALL)])]
  // (effectiveMode: a company default runs as its mode; without one, as each process's steps say — null)
  return {
    lanes: names.map((role) => {
      const s = latest.get(keyOf(ALL, role))
      return { role, mode: s?.mode || null, effectiveMode: s?.mode || null, steps: [], agents: s?.agents || [], waitMinutes: s?.waitMinutes ?? null, folders: s?.folders || [], from: s ? 'company' : null }
    }),
    processFolders: [],
  }
}

export async function lanesOf(procKey, roles = null) {
  if (clean(procKey) === ALL) return companyLanes(await latestFor(ALL), roles || [])
  // (roles given — another process's lanes asked with the roles it has: their steps unknown here)
  const of = roles ? { roles, tasks: [], adopted: false } : await deps.rolesOf(procKey)
  return lanesView(await latestFor(procKey), procKey, of.roles, { tasks: of.tasks || [], adopted: !!of.adopted })
}
// What one step of a process runs as now (the step panel — PUT /ontology/tasks/:key/settings?proc=…): its lane's saved mode and the mode
// it runs in (effectiveMode), where that came from → {proc, task, role, mode, effectiveMode, from, adopted} | null (not a step of it)
export async function effectiveFor(procKey, taskKey) {
  const of = await deps.rolesOf(procKey)
  const t = (of.tasks || []).find((x) => x.key === taskKey)
  if (!t) return null
  const role = laneRoleOf(t)
  const s = settingOf(await latestFor(procKey), procKey, role)
  const lane = laneFor(s ? { roles: { [role]: s } } : null, role, t.def || {})
  return { proc: procKey, task: taskKey, role, mode: s?.mode || null, effectiveMode: effectiveModeOf(t.def || {}, lane, { adopted: !!of.adopted }), from: lane.from, adopted: !!of.adopted }
}
export async function laneOf(procKey, role, { def = null } = {}) {
  const latest = await latestFor(procKey)
  return laneFor(frozenOf(latest, procKey, [role]), role, def)
}
export async function processFoldersOf(procKey) {
  return (await latestFor(procKey)).get(keyOf(procKey, ALL))?.folders || []
}
export async function freezeLanes(procKey, roles = []) {
  return frozenOf(await latestFor(procKey), procKey, roles)
}

// the lanes kept on a case as it starts (sql/070 — before it is applied the column is missing: the case runs without, as before)
export async function keepLanes(caseId, lanes) {
  if (!caseId || !lanes) return
  await q(`update pro_po_cases set lanes=$2 where id=$1`, [String(caseId), JSON.stringify(lanes)]).catch((e) => { if (e.code !== '42703') console.warn('[lanes] keep on case', e.message) })
}

// the folders a lane names must be this company's managed shared folders (a template folder, or any folder the screen offers) that the
// administrator saving it may read themselves (folders/service.js roleOf — an id alone is not enough: the lane hands the folder to the
// lane's people's runs); their name is the label when none was given — a name of dots and spaces only is refused (agents.js templateDir).
// Only the folders this save adds are checked (검토 N3): one the lane's latest row holds already was checked when it was added — an
// administrator who cannot read a folder another administrator put on the lane can still save other changes (kept keeps its label)
async function checkFolders(folders, me, kept = []) {
  const had = new Map((kept || []).map((f) => [String(f.folderId), f]))
  for (const f of folders) if (had.has(f.folderId) && !f.label) f.label = had.get(f.folderId).label || ''
  const added = folders.filter((f) => !had.has(f.folderId))
  if (!added.length) return folders
  const rows = await q(`select * from pro_folders where tenant_id=$1 and id = any($2::uuid[])`, [T(), added.map((f) => f.folderId)])
  const by = new Map(rows.map((r) => [String(r.id), r]))
  const { roleOf } = await import('../folders/service.js')
  for (const f of added) {
    const r = by.get(f.folderId)
    if (!r || r.kind !== 'managed') throw err(400, L('템플릿 폴더로 쓸 수 없는 지식이에요 — 이 회사의 지식(관리형)만 골라요.', 'That knowledge cannot be a template folder — pick one of this company\'s shared (managed) knowledge items.'))
    if (!me?.id || !(await roleOf(r, { id: String(me.id) }))) throw err(400, L(`템플릿 폴더 「${clean(r.name)}」을 읽을 수 없어요 — 내가 읽을 수 있는 지식만 레인에 둘 수 있어요.`, `You cannot read the template folder "${clean(r.name)}" — a lane can only hold knowledge items you can read.`))
    if (!f.label) f.label = clean(r.name).slice(0, 80)
    if (badTemplateLabel(f.label)) throw err(400, L(`지식 이름 「${f.label}」은 템플릿 폴더 이름으로 쓸 수 없어요 — 이름(label)을 따로 적어 주세요.`, `The knowledge name "${f.label}" cannot name a template folder — give it a label.`))
  }
  return folders
}

// PUT /ontology/processes/:proc/lanes (an administrator — the route checks): one row of history, the decision ledger, then the lanes again
export async function setLane(me, procKey, body = {}) {
  const proc = clean(procKey)
  if (!proc) throw err(400, L('프로세스를 골라 주세요.', 'Pick a process.'))
  const role = clean(body.role).slice(0, 120)
  if (!role) throw err(400, L('role 을 적어 주세요(역할 이름, 프로세스 전체 템플릿 폴더는 *).', 'Give the role (a role name, or * for the whole process\'s template folders).'))
  // proc '*' (the company's defaults — 「운영 › 역할」 on the whole map) always saves the company's row
  const scope = proc === ALL || body.scope === 'company' ? 'company' : 'process'
  if (role === ALL && scope === 'company') throw err(400, L('프로세스 전체 템플릿 폴더는 프로세스마다 정해요(scope: process).', 'The whole process\'s template folders are set per process (scope: process).'))
  const at = scope === 'company' ? ALL : proc
  const why = clean(body.reason).slice(0, 300) || null
  const by = me?.email || String(me?.id || '')
  const was = (await latestFor(proc)).get(keyOf(at, role)) || null
  if (body.clear === true) {
    await q(`insert into pro_lane_agents (tenant_id, proc_key, role, cleared, reason, by_user) values ($1,$2,$3,true,$4,$5)`, [T(), at, role, why, by])
  } else {
    const v = cleanLane(body, { role })
    await checkFolders(v.folders, me, was?.folders || [])
    await q(`insert into pro_lane_agents (tenant_id, proc_key, role, mode, agents, wait_minutes, folders, reason, by_user) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [T(), at, role, v.mode, JSON.stringify(v.agents), v.waitMinutes, JSON.stringify(v.folders), why, by])
  }
  const { ledger } = await import('./review.js')
  const now = (await latestFor(proc)).get(keyOf(at, role)) || null
  await ledger(me, 'ontology.lane', `${scope === 'company' ? '회사 전체' : `「${proc}」`} ${role === ALL ? '프로세스 전체 템플릿 폴더' : `「${role}」 레인`}: ${body.clear === true ? '설정 비움' : laneText(now)}`,
    { process: proc, role, scope, setting: now, was, reason: why })
  return lanesOf(proc, proc === ALL ? [role] : null)
}
export const laneText = (s) => (!s ? '설정 없음' : [s.mode ? MODE_KO[s.mode] : null, s.agents?.length ? s.agents.join(' → ') : null,
  s.waitMinutes ? `못 쓰면 ${s.waitMinutes}분 기다림` : null, s.folders?.length ? `템플릿 폴더 ${s.folders.length}` : null].filter(Boolean).join(' · ') || '빈 설정')

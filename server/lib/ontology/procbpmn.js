// 프로세스 하나의 「BPMN」 보기와 시뮬레이션의 읽기(rec-1815 녹화 「스냅샷이 아니라 BPMN 보기 … 바로 볼 수 있는 탭」 · PLAN (e)2 · (d)).
//   GET  /ontology/processes/:proc/bpmn?entry&at — 같은 지도(다듬은 흐름)를 스냅샷 실행이 펼치는 그대로(run.js contractOf: 역할마다 레인,
//        에이전트가 하는 일은 「업무 에이전트」 레인, 나란히 · 갈림) BPMN XML 로(casebpmn.js createBpmnXml). 저장하지 않는다 — proc_def ·
//        form_def 행도, Snapshot 노드도 만들지 않는다(「보기 › 스냅샷 보기」(GET /ontology/snapshot)는 볼 때마다 proc_def 를 저장했다).
//        스냅샷이 엔진을 위해 넣는 요청 접수(intake)는 그림에서 뺀다(viewModelOf — 지도의 첫 일이 「요청 접수」면 두 번 보였다).
//        레인은 지금 레인 설정 그대로(lanes.js freezeLanes 를 contractOf 에 — AI 가 하는 단계도 레인이 정했으면 그 역할의 레인에 남는다).
//        레인마다 머리 배지: 맡을 사람(bindings.js — 설정의 담당자 → 프로세스의 담당자, 시작 전이라 시작한 사람은 모름), 에이전트 순서 · 템플릿
//        폴더 수(트랙 A laneFor), 경고(맡을 사람 없음 · 여러 명 — 서버 에이전트가 끝까지 하는 레인은 빼고 · 돌릴 에이전트 없음). 일 ↔ 요소
//        id(run.js actId) — 화면이 누른 요소를 단계 패널로 잇는다.
//   POST /ontology/processes/:proc/simulate — simulate.js(순수)에 넘길 것을 모두 읽기만 해서 모은다: 일 정의 · 완료 기준 · 단계의 관문 사실
//        (runmode.js stepFacts) · 레인 · 맡을 사람 · 담당자 컴퓨터(pro_local_devices) · 템플릿 폴더를 읽을 수 있는지 · 보통 시간(flowload.js).
// 둘 다 모델을 부르지 않고 쓰지 않는다. contractOf 가 부르는 업무 에이전트 사용자(run.js agentId)는 회사마다 한 번 만들어 두는 행이라
// 이미 있으면 그대로다(on conflict do nothing).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { roleKey } from '../team.js'
import { END } from './stats.js'
import { procGraph, contractOf, unfold, actId } from './run.js'
import { createBpmnXml } from './casebpmn.js'
import { resolveBindings, AGENT_ROLE } from './bindings.js'
import { taskDefinition, parseDefinition } from './taskdef.js'
import { simulate, pickFallback, planFallback, DEFAULT_LANE, STARTER } from './simulate.js'
import { L } from '../lang.js'

const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })
const uniq = (xs) => [...new Set(xs)]
const UUID = /^[0-9a-f-]{36}$/i
const fin = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0 }
const eul = (w) => (fin(w) ? '을' : '를')

// Track A's lanes (lanes.js freezeLanes — the lanes now, read once; laneFor(frozen, role, def) — a step's lane, the task's own say first;
// stepPlan — who does the step) and agent pick (localAgents/agents.js pickAgent), injected in tests. A server without them reads every
// role as unset (지금처럼) and decides by simulate.js planFallback · pickFallback (the same rules).
export async function laneDeps(deps = {}) {
  const L = await import('./lanes.js').catch(() => null)
  const A = await import('../localAgents/agents.js').catch(() => null)
  const fn = (name, mod, fallback) => deps[name] || (typeof mod?.[name] === 'function' ? mod[name] : fallback)
  return {
    freezeLanes: fn('freezeLanes', L, async () => null),
    laneFor: fn('laneFor', L, () => ({ ...DEFAULT_LANE })),
    stepPlan: fn('stepPlan', L, planFallback),
    pickAgent: fn('pickAgent', A, pickFallback),
  }
}
const laneOfRole = (D, frozen, role, def = null) => { try { return D.laneFor(frozen, role, def) || { ...DEFAULT_LANE } } catch { return { ...DEFAULT_LANE } } }

// the process and where it starts: the start asked (it must be one of its steps), else its main start
async function viewAndEntry(procKey, { entry = '', at } = {}) {
  const view = await procGraph(String(procKey || ''), { validAt: at || undefined })
  if (view.proc.kind === 'routine') throw err(400, L('루틴은 흐름이 없어요.', 'A routine has no flow.'))
  const e = String(entry || '').trim()
  if (e && !view.tasks.has(e)) throw err(400, L(`「${e}」${eul(e)} 이 프로세스에서 찾지 못했어요.`, `"${e}" was not found in this process.`))
  const start = e || (view.proc.entries || []).find((k) => view.tasks.has(k)) || [...view.tasks.keys()][0]
  if (!start) throw err(404, L('이 프로세스에는 아직 일이 없어요.', 'This process has no steps yet.'))
  return { view, entry: start, theta: view.proc.theta ?? 0.05 }
}

// ---------- the lanes' badges (pure) ----------
// roles: the contract's roles ([{name}]) · byRole: role → the map steps in that lane · bindings: Map roleKey → binding · lanes: Map role →
// the role's lane · taskRole: step → its own role (a step the business agent does on its own is in 업무 에이전트's lane; its settings are
// its own role's) · needPerson: Map role → whether a step of the lane waits for a person (a lane whose every step an agent finishes on the
// server needs nobody — no 「맡을 사람 없음」 there) · modes: Map role → Set of the modes its steps run in (the contract's activities —
// effectiveMode: the one they share, 'mixed' when they differ; mode stays the lane's saved one, 'person' when none was saved).
// No 「돌릴 에이전트 없음」 badge: an empty agent list is the business agent (the server's default), and whether a list's CLIs run is the
// person's computers' to say (the simulation's, by them)
export function laneSummaries({ roles = [], byRole = new Map(), bindings = new Map(), lanes = new Map(), taskRole = new Map(), needPerson = new Map(), modes = new Map() }) {
  const shared = (role, none) => { const m = [...(modes.get(role) || [])]; return m.length === 1 ? m[0] : m.length > 1 ? 'mixed' : none }
  return roles.map((r) => {
    const role = r.name
    const steps = byRole.get(role) || []
    if (role === AGENT_ROLE) {
      const own = uniq(steps.map((k) => taskRole.get(k) || STARTER))
      const agents = uniq(own.flatMap((x) => lanes.get(x)?.agents || [])).filter(Boolean)
      return { role, label: role, kind: 'agent', people: [], agents: agents.length ? agents : ['onto'], mode: 'complete', effectiveMode: 'complete', folders: uniq(own.flatMap((x) => (lanes.get(x)?.folders || []).map((f) => f.folderId))).length, steps }
    }
    const lane = lanes.get(role) || DEFAULT_LANE
    // the lane of 요청 접수 only: whoever starts the case
    if (role === STARTER && !steps.length) return { role, label: role, kind: 'starter', people: [], agents: [], mode: 'person', effectiveMode: 'person', folders: 0, steps, from: 'starter' }
    const b = bindings.get(roleKey(role)) || null
    const people = b?.userId ? [{ id: String(b.userId), name: b.name || '', from: b.from }] : (b?.candidates || []).map((c) => ({ id: String(c.id), name: c.name || '', from: 'several' }))
    const need = needPerson.get(role) !== false
    const warn = need && b?.from === 'several' ? 'several' : need && b && !b.userId ? 'no_person' : null
    return { role, label: people.length === 1 ? `${role} · ${people[0].name || L('이름 없음', 'no name')}` : role, kind: 'person', people, agents: [...(lane.agents || [])], mode: lane.mode || 'person',
      effectiveMode: shared(role, lane.mode || 'person'), waitMinutes: lane.waitMinutes ?? null, folders: (lane.folders || []).length, from: lane.from ?? null, steps, ...(warn ? { warn } : {}) }
  })
}

// The snapshot's contract as a picture of the map (pure): the snapshot's own 요청 접수 (intake — how the bpm engine takes a request in) is
// left out, the start event leads to the first step and sits in its lane, the end in the lane of a step that ends — as the map's case
// diagram draws it (casebpmn.js caseContract); a lane nothing is left in goes. A sequence's properties come as JSON text from contractOf
// (save_contract reads them so); createBpmnXml wants an object.
const asObject = (p) => { if (p && typeof p === 'object') return p; try { const o = JSON.parse(p || '{}'); return o && typeof o === 'object' ? o : {} } catch { return {} } }
export function viewModelOf(pd = {}) {
  let els = (pd.elements || []).map((e) => (e.elementType === 'Sequence' ? { ...e, ...(e.properties !== undefined ? { properties: asObject(e.properties) } : {}) } : { ...e }))
  const next = els.find((e) => e.elementType === 'Sequence' && e.source === 'intake')?.target
  if (els.some((e) => e.id === 'intake')) {
    els = els.filter((e) => e.id !== 'intake' && !(e.elementType === 'Sequence' && (e.source === 'intake' || e.target === 'intake')))
    if (next) els.push({ elementType: 'Sequence', id: `s_start_${next}`, source: 'start', target: next, condition: '' })
  }
  const roleOf = (id) => els.find((e) => e.id === id && e.elementType !== 'Sequence')?.role
  const start = els.find((e) => e.elementType === 'Event' && e.type === 'StartEvent')
  const first = start && els.find((e) => e.elementType === 'Sequence' && e.source === start.id)?.target
  if (start && roleOf(first)) start.role = roleOf(first)
  const end = els.find((e) => e.elementType === 'Event' && e.type === 'EndEvent')
  const last = end && els.filter((e) => e.elementType === 'Sequence' && e.target === end.id).map((s) => roleOf(s.source)).find(Boolean)
  if (end && last) end.role = last
  const used = new Set(els.filter((e) => e.elementType !== 'Sequence').map((e) => e.role))
  return { ...pd, elements: els, roles: (pd.roles || []).filter((r) => used.has(r.name)) }
}

// the contract's process definition with the lanes' labels → the XML (left to right: the BPMN tab is the card's whole width)
export function bpmnOf(processDefinition, lanes = []) {
  const label = new Map(lanes.map((l) => [l.role, l.label]))
  const model = viewModelOf(processDefinition)
  return createBpmnXml({ ...model, roles: model.roles.map((r) => ({ ...r, label: label.get(r.name) || r.name })) }, true)
}

// GET /ontology/processes/:proc/bpmn
export async function processBpmn(me, procKey, { entry = '', at } = {}, deps = {}) {
  const { view, entry: start, theta } = await viewAndEntry(procKey, { entry, at })
  const D = await laneDeps(deps)
  const draft = view.proc.status === 'adopted'
  const { nodes: reach } = unfold(view, start, theta)
  const taskRole = new Map(reach.filter((k) => k !== END).map((k) => [k, view.tasks.get(k)?.role || STARTER]))
  // the lanes as they are now, once — the same the diagram's steps are drawn with (contractOf lanes)
  const frozen = await D.freezeLanes(view.proc.key, uniq(taskRole.values())).catch(() => null)
  const { nodes, contract } = await contractOf(view, start, theta, { starterRole: STARTER, key: `${T()}|${view.proc.key}|${start}|${theta}|view`, draft, lanes: frozen })
  const pd = viewModelOf(contract.processDefinition)
  const acts = pd.elements.filter((e) => e.elementType === 'Activity' && e.id !== 'intake')
  const byRole = new Map(), needPerson = new Map(), modes = new Map()
  const MODE = { complete: 'complete', draft: 'draft' }
  for (const a of acts) {
    if (!byRole.has(a.role)) byRole.set(a.role, [])
    byRole.get(a.role).push(a.name)
    if (!modes.has(a.role)) modes.set(a.role, new Set())
    modes.get(a.role).add(MODE[a.agentMode] || 'person')
    // a person does it, drafts it, or runs it on their own computer — only a step the server agent finishes needs nobody
    if (a.agentMode !== 'complete' || a.localAgent) needPerson.set(a.role, true)
    else if (!needPerson.has(a.role)) needPerson.set(a.role, false)
  }
  const lanes = new Map()
  for (const r of uniq([...pd.roles.map((x) => x.name), ...taskRole.values()])) if (r !== AGENT_ROLE) lanes.set(r, laneOfRole(D, frozen, r))
  const personRoles = pd.roles.map((r) => r.name).filter((r) => r !== AGENT_ROLE && (byRole.get(r) || []).length)
  const bound = personRoles.length ? await resolveBindings(view, start, { theta, roles: personRoles.map((r) => ({ role: r, tasks: byRole.get(r), agent: false })) }) : []
  const bindings = new Map(bound.map((b) => [roleKey(b.role), b]))
  const summaries = laneSummaries({ roles: pd.roles, byRole, bindings, lanes, taskRole, needPerson, modes })
  const processFolders = frozen?.processFolders || []
  return {
    proc: { key: view.proc.key, name: view.proc.name, status: view.proc.status }, entry: start, entries: (view.proc.entries || []).filter((k) => view.tasks.has(k)), theta,
    xml: bpmnOf(pd, summaries), lanes: summaries.map(({ steps, ...l }) => l), processFolders: processFolders.length,
    tasks: nodes.filter((k) => k !== END).map((k) => ({ key: k, elementId: actId(k), lane: acts.find((a) => a.name === k)?.role || '' })),
  }
}

// ---------- the simulation's reading ----------
const strList = (v) => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : [])
export async function simulateProcess(me, procKey, body = {}, deps = {}) {
  const { view, entry, theta } = await viewAndEntry(procKey, { entry: body.start })
  const D = await laneDeps(deps)
  const { nodes } = unfold(view, entry, theta)
  const keys = nodes.filter((k) => k !== END)
  const defs = new Map()
  for (const k of keys) {
    const t = view.tasks.get(k)
    const d = await taskDefinition(k, t)
    defs.set(k, { ...d, done: strList(parseDefinition(t?.definition_md || '').front.done) })
  }
  const R = await import('./runmode.js')
  const facts = await R.stepFacts(view.proc.key, { view }).catch(() => new Map())
  const roles = uniq(keys.map((k) => view.tasks.get(k)?.role || STARTER))
  const frozen = await D.freezeLanes(view.proc.key, roles).catch(() => null)
  const lanes = new Map(roles.map((r) => [r, laneOfRole(D, frozen, r)]))
  // (a task may decide for itself — its own local CLI, lane: own — so each step's lane is read with its definition)
  const taskLanes = new Map(keys.map((k) => [k, laneOfRole(D, frozen, view.tasks.get(k)?.role || STARTER, defs.get(k))]))
  const processFolders = frozen?.processFolders || []
  // who starts it (a person of this company — the role nobody holds goes to them, as when a case starts)
  let starter = null
  if (UUID.test(String(body.starter || ''))) starter = (await q(`select id::text as id from users where tenant_id=$1 and id::text=$2 and not coalesce(is_agent,false)`, [T(), String(body.starter)]))[0]?.id || null
  const bound = await resolveBindings(view, entry, { starter, theta, roles: roles.map((r) => ({ role: r, tasks: keys.filter((k) => (view.tasks.get(k)?.role || STARTER) === r), agent: false })) })
  const bindings = new Map(bound.map((b) => [roleKey(b.role), b]))
  const people = uniq(bound.map((b) => b.userId).filter(Boolean).map(String))
  const devices = new Map()
  for (const d of people.length ? await q(`select user_id::text as user_id, caps, prefs, revoked_at from pro_local_devices where tenant_id=$1 and user_id::text = any($2) and revoked_at is null
                                           order by coalesce(last_seen_at, created_at) desc`, [T(), people]).catch(() => []) : []) {
    if (!devices.has(d.user_id)) devices.set(d.user_id, [])
    devices.get(d.user_id).push(d)
  }
  const folderIds = uniq([...[...lanes.values()].flatMap((l) => (l.folders || []).map((f) => f.folderId)), ...processFolders.map((f) => f.folderId)].filter((x) => UUID.test(String(x || ''))).map(String))
  let folders = null
  if (folderIds.length) {
    const exists = new Set((await q(`select id::text as id from pro_folders where tenant_id=$1 and id::text = any($2)`, [T(), folderIds]).catch(() => [])).map((r) => r.id))
    const { readableFolderIds } = await import('../folders/service.js')
    const readable = new Map()
    for (const p of people) readable.set(p, new Set((await readableFolderIds(p).catch(() => [])).map(String)))
    folders = { exists, readable }
  }
  const typical = new Map()
  if (body.typical !== false) {
    const fv = await (await import('./flowload.js')).flowView(me, { proc: view.proc.key }).catch(() => null)
    for (const t of fv?.tasks || []) if (t.time && t.time.grade !== 'none' && Number.isFinite(t.time.medH)) typical.set(t.key, Math.round(t.time.medH * 60))
  }
  const off = body.offline === true || body.offline === '*' ? new Set(['*']) : new Set(strList(body.offline))
  const mode = ['hotl', 'hitl'].includes(body.mode) ? body.mode : body.mode === 'adopted' ? 'hotl' : body.mode === 'suggested' ? 'hitl' : R.modeOfStage(view.proc.status)
  const amount = body.amount === undefined || body.amount === null || body.amount === '' ? null : Number(String(body.amount).replace(/[,\s원]/g, ''))
  const r = simulate({ view, entry, theta, defs, facts, lanes, taskLanes, processFolders, bindings, roleKey, devices, offline: off, folders, mode,
    amount: Number.isFinite(amount) ? amount : null, choices: body.choices || null, typical, pick: D.pickAgent, plan: D.stepPlan })
  // (who may read which folder and why a person's computer could not run an agent are the company administrators' to see — review S3)
  const full = await (deps.isAdmin || (async (u) => (await import('./service.js')).isAdmin(u)))(me).catch(() => false)
  return { proc: { key: view.proc.key, name: view.proc.name, status: view.proc.status }, theta, starter, amount: Number.isFinite(amount) ? amount : null, ...(full ? r : limitedView(r)), limited: !full }
}

// The simulation as someone who is not a company administrator sees it: the same walk — who does each step, which agent, where it stops
// and the stop's general reason — without what it learned of the people: why each agent ahead was passed over on their computers (tried ·
// waitMinutes' cause) and whether each of them may read each template folder (readable, and the warnings that say so). (pure)
export function limitedView(r = {}) {
  const step = ({ tried, folders, ...s }) => ({ ...s, tried: [], folders: (folders || []).map(({ readable, ...f }) => f) })
  return { ...r, steps: (r.steps || []).map(step), warnings: (r.warnings || []).filter((w) => w.kind !== 'folder_unreadable') }
}

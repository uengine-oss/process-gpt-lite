// 프로세스 하나의 「BPMN」 보기와 시뮬레이션의 읽기(rec-1815 녹화 「스냅샷이 아니라 BPMN 보기 … 바로 볼 수 있는 탭」 · PLAN (e)2 · (d)).
//   GET  /ontology/processes/:proc/bpmn?entry&at — 같은 지도(다듬은 흐름)를 스냅샷 실행이 펼치는 그대로(run.js contractOf: 역할마다 레인,
//        에이전트가 하는 일은 「업무 에이전트」 레인, 나란히 · 갈림) BPMN XML 로(casebpmn.js createBpmnXml). 저장하지 않는다 — proc_def ·
//        form_def 행도, Snapshot 노드도 만들지 않는다(「보기 › 스냅샷 보기」(GET /ontology/snapshot)는 볼 때마다 proc_def 를 저장했다).
//        레인마다 머리 배지: 맡을 사람(bindings.js — 설정의 담당자 → 프로세스의 담당자, 시작 전이라 시작한 사람은 모름), 에이전트 순서 · 템플릿
//        폴더 수(lanes.js laneOf, 트랙 A), 경고(맡을 사람 없음 · 여러 명 · 돌릴 에이전트 없음). 일 ↔ 요소 id(run.js actId) — 화면이 누른 요소를
//        단계 패널로 잇는다.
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
import { simulate, pickFallback, DEFAULT_LANE, STARTER } from './simulate.js'

const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })
const uniq = (xs) => [...new Set(xs)]
const UUID = /^[0-9a-f-]{36}$/i
const fin = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0 }
const eul = (w) => (fin(w) ? '을' : '를')

// track A's lane settings (lanes.js laneOf · processFoldersOf) and agent pick (localAgents/agents.js pickAgent) — injected in tests; a
// server without them reads every role as unset (사람이 해요) and picks by simulate.js pickFallback (the same rule)
export async function laneDeps(deps = {}) {
  const L = deps.laneOf ? null : await import('./lanes.js').catch(() => null)
  const A = deps.pickAgent ? null : await import('../localAgents/agents.js').catch(() => null)
  return {
    laneOf: deps.laneOf || (typeof L?.laneOf === 'function' ? L.laneOf : async () => ({ ...DEFAULT_LANE })),
    processFoldersOf: deps.processFoldersOf || (typeof L?.processFoldersOf === 'function' ? L.processFoldersOf : async () => []),
    pickAgent: deps.pickAgent || (typeof A?.pickAgent === 'function' ? A.pickAgent : pickFallback),
  }
}

// the process and where it starts: the start asked (it must be one of its steps), else its main start
async function viewAndEntry(procKey, { entry = '', at } = {}) {
  const view = await procGraph(String(procKey || ''), { validAt: at || undefined })
  if (view.proc.kind === 'routine') throw err(400, '루틴은 흐름이 없어요.')
  const e = String(entry || '').trim()
  if (e && !view.tasks.has(e)) throw err(400, `「${e}」${eul(e)} 이 프로세스에서 찾지 못했어요.`)
  const start = e || (view.proc.entries || []).find((k) => view.tasks.has(k)) || [...view.tasks.keys()][0]
  if (!start) throw err(404, '이 프로세스에는 아직 일이 없어요.')
  return { view, entry: start, theta: view.proc.theta ?? 0.05 }
}

// ---------- the lanes' badges (pure) ----------
// roles: the contract's roles ([{name}]) · byRole: role → the map steps in that lane · bindings: Map roleKey → binding · lanes: Map role →
// laneOf(role) · taskRole: step → its own role (an agent's step is in 업무 에이전트's lane; its settings are its own role's)
export function laneSummaries({ roles = [], byRole = new Map(), bindings = new Map(), lanes = new Map(), taskRole = new Map() }) {
  return roles.map((r) => {
    const role = r.name
    const steps = byRole.get(role) || []
    if (role === AGENT_ROLE) {
      const own = uniq(steps.map((k) => taskRole.get(k) || STARTER))
      const agents = uniq(own.flatMap((x) => lanes.get(x)?.agents || [])).filter(Boolean)
      return { role, label: role, kind: 'agent', people: [], agents: agents.length ? agents : ['onto'], mode: 'complete', folders: uniq(own.flatMap((x) => (lanes.get(x)?.folders || []).map((f) => f.folderId))).length, steps }
    }
    const lane = lanes.get(role) || DEFAULT_LANE
    // the lane of 요청 접수 only: whoever starts the case
    if (role === STARTER && !steps.length) return { role, label: role, kind: 'starter', people: [], agents: [], mode: 'person', folders: 0, steps, from: 'starter' }
    const b = bindings.get(roleKey(role)) || null
    const people = b?.userId ? [{ id: String(b.userId), name: b.name || '', from: b.from }] : (b?.candidates || []).map((c) => ({ id: String(c.id), name: c.name || '', from: 'several' }))
    const warn = b?.from === 'several' ? 'several' : b && !b.userId ? 'no_person' : lane.mode !== 'person' && !(lane.agents || []).length ? 'no_agent' : null
    return { role, label: people.length === 1 ? `${role} · ${people[0].name || '이름 없음'}` : role, kind: 'person', people, agents: [...(lane.agents || [])], mode: lane.mode || 'person',
      waitMinutes: lane.waitMinutes ?? null, folders: (lane.folders || []).length, from: lane.from ?? null, steps, ...(warn ? { warn } : {}) }
  })
}

// the contract's process definition with the lanes' labels → the XML (left to right: the BPMN tab is the card's whole width)
export function bpmnOf(processDefinition, lanes = []) {
  const label = new Map(lanes.map((l) => [l.role, l.label]))
  return createBpmnXml({ ...processDefinition, roles: (processDefinition.roles || []).map((r) => ({ ...r, label: label.get(r.name) || r.name })) }, true)
}

// GET /ontology/processes/:proc/bpmn
export async function processBpmn(me, procKey, { entry = '', at } = {}, deps = {}) {
  const { view, entry: start, theta } = await viewAndEntry(procKey, { entry, at })
  const D = await laneDeps(deps)
  const draft = view.proc.status === 'adopted'
  const { nodes, contract } = await contractOf(view, start, theta, { starterRole: STARTER, key: `${T()}|${view.proc.key}|${start}|${theta}|view`, draft })
  const pd = contract.processDefinition
  const acts = pd.elements.filter((e) => e.elementType === 'Activity' && e.id !== 'intake')
  const byRole = new Map()
  for (const a of acts) { if (!byRole.has(a.role)) byRole.set(a.role, []); byRole.get(a.role).push(a.name) }
  const taskRole = new Map(nodes.map((k) => [k, view.tasks.get(k)?.role || STARTER]))
  const roleNames = uniq([...pd.roles.map((r) => r.name), ...taskRole.values()])
  const lanes = new Map()
  for (const r of roleNames) if (r !== AGENT_ROLE) lanes.set(r, (await D.laneOf(view.proc.key, r).catch(() => null)) || { ...DEFAULT_LANE })
  const personRoles = pd.roles.map((r) => r.name).filter((r) => r !== AGENT_ROLE && (byRole.get(r) || []).length)
  const bound = personRoles.length ? await resolveBindings(view, start, { theta, roles: personRoles.map((r) => ({ role: r, tasks: byRole.get(r), agent: false })) }) : []
  const bindings = new Map(bound.map((b) => [roleKey(b.role), b]))
  const summaries = laneSummaries({ roles: pd.roles, byRole, bindings, lanes, taskRole })
  const processFolders = await D.processFoldersOf(view.proc.key).catch(() => [])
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
  const lanes = new Map()
  for (const r of roles) lanes.set(r, (await D.laneOf(view.proc.key, r).catch(() => null)) || { ...DEFAULT_LANE })
  const processFolders = await D.processFoldersOf(view.proc.key).catch(() => [])
  // who starts it (a person of this company — the role nobody holds goes to them, as when a case starts)
  let starter = null
  if (UUID.test(String(body.starter || ''))) starter = (await q(`select id::text as id from users where tenant_id=$1 and id::text=$2 and not coalesce(is_agent,false)`, [T(), String(body.starter)]))[0]?.id || null
  const bound = await resolveBindings(view, entry, { starter, theta, roles: roles.map((r) => ({ role: r, tasks: keys.filter((k) => (view.tasks.get(k)?.role || STARTER) === r), agent: false })) })
  const bindings = new Map(bound.map((b) => [roleKey(b.role), b]))
  const people = uniq(bound.map((b) => b.userId).filter(Boolean).map(String))
  const devices = new Map((people.length ? await q(`select distinct on (user_id) user_id::text as user_id, caps, prefs from pro_local_devices
                                                      where tenant_id=$1 and user_id::text = any($2) and revoked_at is null order by user_id, coalesce(last_seen_at, created_at) desc`, [T(), people]).catch(() => []) : [])
    .map((d) => [d.user_id, d]))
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
  const r = simulate({ view, entry, theta, defs, facts, lanes, processFolders, bindings, roleKey, devices, offline: off, folders, mode,
    amount: Number.isFinite(amount) ? amount : null, choices: body.choices || null, typical, pick: D.pickAgent })
  return { proc: { key: view.proc.key, name: view.proc.name, status: view.proc.status }, theta, starter, amount: Number.isFinite(amount) ? amount : null, ...r }
}

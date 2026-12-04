// 시뮬레이션(rec-1815 녹화 「이걸로 했을 때 일이 어떤 식으로 가는지 시뮬레이션」 · PLAN (d)): 채택하기 전에, 지금 지도 그대로 건 하나가
// 어떻게 갈지 한 걸음씩 걸어 본다. 모델을 부르지 않고 · 아무것도 쓰지 않고 · 상태를 두지 않는다 — 여기는 순수 함수만(읽기는
// procbpmn.js simulateProcess 가 모아 넘긴다).
//   걷기: 시작 일부터 run.js unfold 가 펼치는 그대로(mapengine.js waysOut — θ · 고정 · 사람이 정한 길 · 꼭), 갈림은 사람이 고른 길(choices)
//   → 금액 조건(amount) → 지난 건의 비율(pickWay, 글 조건은 모델 없이 읽지 않는다 — 「확실하지 않음」), 나란히 하는 두 일은 둘 다 한 뒤
//   합류(joinNext). 같은 일은 세 번까지(pickWay maxRepeat), 걸음은 MAX_STEPS 까지.
//   걸음마다: 레인(일의 역할 — lanes.js laneOf) · 하는 이(일 정의의 runner 가 먼저, 없으면 레인의 사람 / AI 초안 먼저 / AI 끝까지) · 맡을
//   사람(bindings.js bindingFor — 설정의 담당자 → 프로세스의 담당자 → 시작한 사람) · 고른 에이전트와 앞에서 건너뛴 것의 까닭(pickAgent — 꺼진
//   컴퓨터는 offline) · 템플릿 폴더(레인 + 프로세스 전체, 읽을 수 있는지) · 양식 · 체크포인트(완료 기준 — 목록 하나, checkpoints.js) · 멈추는 곳과 까닭(runmode.js
//   decideStep — 엔진의 관문과 같은 판단) · 고정 · 보통 시간.
//   채택 전 점검(warnings): 시작 일에서 닿는 모든 일에 대해 — 맡을 사람 없는 레인 · 여러 명인 레인 · 돌릴 에이전트 없는 단계 · 체크포인트 없는
//   단계(no_checkpoints) · 읽을 수 없는 템플릿 폴더 · 조건 없는 갈림 · 되풀이 상한.
import { END } from './stats.js'
import { unfold } from './run.js'
import { waysOut, pickWay, joinNext } from './mapengine.js'
import { decideStep, whyLines } from './runmode.js'
import { localOf, SERVER } from '../localAgents/agents.js'
import { L } from '../lang.js'
import { checkpointsOf } from './checkpoints.js'

export const STARTER = '담당자'
export const MAX_STEPS = 60
export const MAX_REPEAT = 3
// a role nobody set (lanes.js laneOf from: null)
export const DEFAULT_LANE = Object.freeze({ mode: 'person', agents: [], waitMinutes: null, folders: [], from: null })
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase()
const fin = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0 }
const eul = (w) => (fin(w) ? '을' : '를')
const iga = (w) => (fin(w) ? '이' : '가')
const list = (v) => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : [])

// The agent of a step out of a lane's list (track A's localAgents/agents.js pickAgent has the same shape and wins when it is there — this
// is the same rule, kept for a server without it): the first local CLI one of the assignee's computers runs, else the first server agent;
// deepagents · cliagents are never first. devices: the person's pro_local_devices rows {caps:{clis:{…}}, prefs:{enabled}} (one or a list;
// none — no computer, or it is off)
export function pickFallback(agents = [], devices = null, { waitMinutes = null } = {}) {
  const list = (Array.isArray(devices) ? devices : devices ? [devices] : []).filter((d) => d && !d.revoked_at)
  const whyNot = (local) => {
    if (!list.length) return 'no_device'
    const on = list.filter((d) => d.prefs?.enabled !== false)
    if (!on.length) return 'disabled'
    const have = on.filter((d) => d.caps?.clis?.[local]?.installed)
    if (!have.length) return 'not_installed'
    return have.some((d) => d.caps.clis[local].runnable !== false && d.caps.clis[local].loggedIn !== false) ? null : 'not_runnable'
  }
  const tried = []
  let agent = null
  for (const [i, a] of agents.entries()) {
    const local = localOf(a)
    if (!local && !SERVER.includes(a)) { tried.push({ agent: a, why: 'unknown' }); continue }
    if (!local && i === 0 && (a === 'deepagents' || a === 'cliagents')) { tried.push({ agent: a, why: 'not_first' }); continue }
    const why = local ? whyNot(local) : null
    if (why) { tried.push({ agent: a, why }); continue }
    agent = a
    break
  }
  const w = Number(waitMinutes) > 0 ? Math.round(Number(waitMinutes)) : null
  return { agent, serverAgent: agents.find((a) => SERVER.includes(a) && a !== agent) || (SERVER.includes(agent) ? agent : 'onto'), local: !!localOf(agent), offline: w ? 'wait' : 'server', waitMinutes: w, tried }
}

// Who does a step (track A's lanes.js stepPlan has the same rule and wins when it is there): a lane of the process's or the company's
// decides (사람 · AI 초안 먼저 · AI 끝까지); without one — or when the task decides for itself (lane from 'task') — as before: the
// definition's runner, every person's step of an adopted (자동) process drafted first. → {kind: agent | draft | person}
export function planFallback(def = {}, lane = null, { adopted = false } = {}) {
  // (a 「사람」 the step chose itself — def.runnerOwn — is not drafted in an adopted process: lanes.js personSaid)
  const own = !!def?.runnerOwn && (def?.runner || 'person') === 'person'
  const before = def?.runner === 'agent' ? 'agent' : def?.runner === 'draft' || (adopted && !own) ? 'draft' : 'person'
  if (!lane || lane.from === 'task' || lane.from == null) return { kind: before }
  return { kind: lane.mode === 'complete' ? 'agent' : lane.mode === 'draft' ? 'draft' : lane.mode === 'person' ? 'person' : before }
}
// the agents a step would try, in order: its lane's list, else the task's own local CLI then its server agent, else the business agent
// (an empty list is the server's default: the engines run an activity's own deepagents · cliagents on the business agent too)
export function agentsOf(def = {}, lane = DEFAULT_LANE) {
  if (lane?.agents?.length) return [...lane.agents]
  if (def.local?.agent) return [`local:${def.local.agent}`, def.local.serverAgent || 'onto']
  return ['onto']
}
// a split's choice a person made for this run: {task: next} or [{at, to}] → Map(task → next); 「끝」 is the end
export function choicesOf(choices) {
  const out = new Map()
  const put = (at, to) => { const a = String(at || '').trim(), t = String(to || '').trim(); if (a && t) out.set(a, ['끝', 'end', END].includes(t) ? END : t) }
  if (Array.isArray(choices)) for (const c of choices) put(c?.at ?? c?.from, c?.to)
  else if (choices && typeof choices === 'object') for (const [a, t] of Object.entries(choices)) put(a, t)
  return out
}

// One run of the process from `entry`. In (all read before — nothing here reads or writes):
//   view {proc, tasks: Map, edges} (run.js procGraph) · entry · theta
//   defs: Map task → {runner, checkpoints, outputs, local, agent} (taskdef.js taskDefinition — checkpoints the one list; a def handed in with an
//   old done beside them is read folded, checkpoints.js checkpointsOf)
//   facts: Map task → runmode.js stepFacts row (responsible · irreversible · policy) — optional
//   lanes: Map role → laneOf(procKey, role) · taskLanes: Map task → laneOf(procKey, role, {def}) (wins — a task that decides for itself)
//   · processFolders [{folderId, label}] · plan: stepPlan(def, lane, {adopted}) → {kind}
//   bindings: Map roleKey(role) → {userId, name, from, candidates?} (bindings.js resolveBindings) · roleKey (team.js)
//   devices: Map userId → the person's device rows · offline: Set of userIds whose computer is off ('*': every one)
//   folders: {exists: Set(folderId), readable: Map userId → Set(folderId)} — a folder nobody can check is taken as readable
//   mode: hotl | hitl (runmode.js) · amount · choices · typical: Map task → minutes · pick: pickAgent(list, device, opts)
export function simulate({ view, entry, theta, defs = new Map(), facts = new Map(), lanes = new Map(), taskLanes = new Map(), processFolders = [], bindings = new Map(), roleKey = norm,
  devices = new Map(), offline = new Set(), folders = null, mode = 'hitl', amount = null, choices = null, typical = new Map(), pick = pickFallback, plan = planFallback, maxSteps = MAX_STEPS } = {}) {
  const th = Number.isFinite(theta) ? theta : view?.proc?.theta ?? 0.05
  if (!view?.tasks?.has(entry)) throw Object.assign(new Error(L('그 일은 이 프로세스에 없어요.', 'That step is not in this process.')), { status: 400 })
  const { nodes } = unfold(view, entry, th)
  const chosen = choicesOf(choices)
  const amt = amount === null || amount === undefined || amount === '' ? null : Number(amount)
  const off = offline instanceof Set ? offline : new Set(list(offline))
  const adopted = view.proc?.status === 'adopted'
  const warnings = [], warned = new Set()
  const warn = (kind, at, text) => { const k = `${kind}\u0000${at}`; if (!warned.has(k)) { warned.add(k); warnings.push({ kind, at, text }) } }
  const canRead = (f, person) => {
    if (!folders) return true
    if (folders.exists && !folders.exists.has(f.folderId)) return false
    const r = person && folders.readable?.get(person.id)
    return r ? r.has(f.folderId) : true
  }

  // ---- each step once: who · which agent · what it carries · where it stops
  const info = new Map()
  const stepInfo = (k) => {
    if (info.has(k)) return info.get(k)
    const t = view.tasks.get(k) || { key: k }
    const d = defs.get(k) || {}
    const role = t.role || STARTER
    const lane = taskLanes.get(k) || lanes.get(role) || DEFAULT_LANE
    const kind = plan(d, lane, { adopted })?.kind || 'person'
    const b = bindings.get(roleKey(role)) || null
    const person = b?.userId ? { id: String(b.userId), name: b.name || '', from: b.from } : null
    const s = { task: k, lane: role, kind, laneFrom: lane.from ?? null, tried: [], folders: [], checkpoints: checkpointsOf(d), pinned: !!t.pinned }
    if (person) s.person = person
    // a role with people steps and nobody to do them (no one set, no one starting) · several to pick from
    if (kind !== 'agent' && b && !b.userId) {
      if (b.from === 'several') warn('several', role, L(`「${role}」${iga(role)} 맡을 사람이 여러 명이에요 — 건마다 골라야 해요.`, `Several people hold "${role}" — someone has to pick one for each case.`))
      else warn('no_person', role, L(`「${role}」${eul(role)} 맡을 사람이 없어요 — 설정의 팀 · 역할에서 정해 주세요.`, `Nobody holds "${role}" — set someone in Settings › Team · roles.`))
    }
    if (kind !== 'person') {
      const agents = agentsOf(d, lane)
      const device = person && !off.has('*') && !off.has(person.id) ? devices.get(person.id) || null : null
      const r = pick(agents, device, { waitMinutes: lane.waitMinutes ?? d.local?.waitMinutes ?? null }) || {}
      s.agent = r.agent || null
      s.tried = Array.isArray(r.tried) ? r.tried : []
      if (r.waitMinutes && s.tried.some((x) => localOf(x.agent))) s.waitMinutes = r.waitMinutes
      // nothing in the list runs (the runtime's rule — localAgents/steps.js take): a lane that waits waits for the computer, else the lane's
      // person does the step (never a server agent the list does not name)
      if (!s.agent) {
        s.then = s.waitMinutes ? 'wait' : 'person'
        warn('no_agent', k, L(`「${k}」${eul(k)} 돌릴 에이전트가 없어요 — 담당자가 직접 해요. 레인의 에이전트 순서를 확인해 주세요.`, `No agent can run "${k}" — the assignee does it. Check the lane's agent order.`))
      }
    }
    for (const f of [...(lane.folders || []), ...processFolders]) {
      if (!f?.folderId || s.folders.some((x) => x.folderId === f.folderId)) continue
      const readable = canRead(f, person)
      s.folders.push({ folderId: f.folderId, label: f.label || '', readable })
      const label = f.label || '이름 없는 폴더'
      if (!readable) warn('folder_unreadable', f.folderId, L(`템플릿 폴더 「${label}」${eul(label)} 읽을 수 없어요 — ${person?.name ? `${person.name}님에게 ` : ''}권한이 없거나 폴더가 없어졌을 수 있어요.`,
        `The template folder "${label}" cannot be read — ${person?.name ? `${person.name} may have no access to it, ` : 'nobody may have access to it, '}or it is gone.`))
    }
    const form = (Array.isArray(d.outputs) ? d.outputs : []).map((o) => (typeof o === 'string' ? o : o?.template || o?.name || '')).find(Boolean)
    if (form) s.form = form
    if (!s.checkpoints.length) warn('no_checkpoints', k, L(`「${k}」에 체크포인트(완료 기준)가 없어요.`, `"${k}" has no checkpoints (definition of done).`))
    // the gate the engine runs as the step comes (no approval yet, no 꼭 · 선택 reading — that needs the case)
    const f = facts.get(k) || null
    const g = decideStep({ mode, kind, responsible: !!f?.responsible?.on, irreversible: !!f?.irreversible?.on, policy: f?.policy || null })
    if (kind !== 'person' && !s.agent && s.then === 'wait') {
      s.stop = 'wait'
      s.why = L(`담당자 컴퓨터가 켜지기를 최대 ${s.waitMinutes}분 기다려요 — 그래도 돌릴 수 없으면 담당자가 직접 해요.`, `Waits up to ${s.waitMinutes} minutes for the assignee's computer — if it still cannot run, the assignee does it.`)
    } else if (kind !== 'person' && !s.agent) { s.stop = 'no_agent'; s.why = L('레인의 에이전트를 돌릴 수 없어 담당자가 직접 해요.', 'No agent of the lane can run it, so the assignee does it.') }
    else if (g.act === 'wait') { s.stop = 'ask'; s.why = whyLines(g.why, f).join(' · ') || L('사람이 정할 때까지 기다려요.', 'Waits until a person decides.') }
    else if (g.draftFirst) { s.stop = 'draft_first'; s.why = whyLines(g.why, f).join(' · ') || L('보낼 것을 초안으로 먼저 보이고 기다려요.', 'Shows what would go out as a draft first, and waits.') }
    else if (kind !== 'agent' && b && !b.userId) { s.stop = 'no_person'; s.why = b.from === 'several' ? L('맡을 사람을 골라야 해요.', 'Someone has to be picked to do it.') : L('맡을 사람이 없어요.', 'Nobody to do it.') }
    const min = typical.get(k)
    if (Number.isFinite(min) && min > 0) s.typicalMin = Math.round(min)
    info.set(k, s)
    return s
  }

  // ---- 채택 전 점검: every step a case from here can reach, and every split without a condition
  for (const k of nodes) {
    if (k === END) continue
    stepInfo(k)
    const { outs, par } = waysOut(view, k, th)
    if (!par && outs.length > 1 && !outs.some((o) => o.cond || o.condInfo || o.required)) warn('no_condition', k, L(`「${k}」 뒤 갈림에 조건이 없어요 — 지난 건의 비율로만 골라요.`, `The split after "${k}" has no condition — the way is picked by past cases' shares only.`))
  }

  // ---- the walk
  const steps = [], count = new Map()
  let x = entry, via = null, ended = 'end'
  while (x && x !== END) {
    if (steps.length >= maxSteps) { ended = 'cap'; break }
    count.set(x, (count.get(x) || 0) + 1)
    const s = { ...stepInfo(x), ...(via ? { via } : {}) }
    steps.push(s)
    const { outs, par } = waysOut(view, x, th)
    if (par) {
      // two side by side: both, then the step after both (the snapshot's join)
      for (const t of par.targets) {
        count.set(t, (count.get(t) || 0) + 1)
        steps.push({ ...stepInfo(t), via: { how: 'parallel', from: x }, parallel: x })
      }
      const next = joinNext(view, par.targets, th)
      s.next = { to: next === END ? '끝' : next, how: 'parallel', why: L(`「${par.targets.join('」 · 「')}」${eul(par.targets.at(-1))} 나란히 한 뒤 이어 가요`, `Goes on after "${par.targets.join('" · "')}" are done side by side`) }
      via = { how: 'join', from: par.targets.join(' · ') }
      if (next !== END && (count.get(next) || 0) >= MAX_REPEAT) { ended = 'loop'; warn('loop', next, L(`「${next}」${eul(next)} ${MAX_REPEAT}번 해서 멈췄어요.`, `Stopped: "${next}" was done ${MAX_REPEAT} times.`)); break }
      x = next
      continue
    }
    if (!outs.length) break
    let pickd
    const c = chosen.get(x)
    if (outs.length > 1 && c && outs.some((o) => o.to === c)) pickd = { to: c, how: 'chosen', why: L('이 시뮬레이션에서 고른 길이에요', 'The way picked for this simulation') }
    else pickd = outs.length === 1 ? { to: outs[0].to, how: 'single', why: L('이 흐름의 다음 단계예요', 'The next step of this flow') } : pickWay(outs, { amount: Number.isFinite(amt) ? amt : null, done: count, maxRepeat: MAX_REPEAT })
    s.next = { to: pickd.to === END ? '끝' : pickd.to, how: pickd.how, why: pickd.why || '', ...(pickd.unsure ? { unsure: true } : {}) }
    if (pickd.to === END) break
    if ((count.get(pickd.to) || 0) >= MAX_REPEAT) { ended = 'loop'; warn('loop', pickd.to, L(`「${pickd.to}」${eul(pickd.to)} ${MAX_REPEAT}번 해서 멈췄어요.`, `Stopped: "${pickd.to}" was done ${MAX_REPEAT} times.`)); break }
    via = { how: pickd.how, from: x }
    x = pickd.to
  }

  const people = new Set(steps.filter((s) => s.kind !== 'agent' && s.person).map((s) => s.person.id))
  const summary = {
    people: people.size, agents: steps.filter((s) => s.kind !== 'person' && s.agent).length, stops: steps.filter((s) => s.stop).length,
    minutes: steps.reduce((n, s) => n + (s.typicalMin || 0), 0), steps: steps.length, personSteps: steps.filter((s) => s.kind === 'person').length, ended,
  }
  return { entry, mode, steps, summary, warnings }
}

// Which agent does an activity: the company process map's activity settings (the task definition's front matter) name it.
//   agent: local:claude-code | local:codex | local:openhands   — the assignee's own CLI on their desktop (lib/localAgents)
//          onto | deepagents | cliagents                         — a server agent, as before (onto: Lite's 업무 에이전트)
//   when_offline: server | wait      — the assignee's desktop is off: hand the step to the server agent, or wait for the desktop
//   server_agent: onto | deepagents | cliagents   — the server agent for that (default onto)
//   wait_minutes: 120                — waiting longer than this hands it to the server agent (empty: wait as long as it takes)
// Pure: no database here (test/localAgents.test.js).
import { L } from '../lang.js'

export const ORCH = 'pgpt-pro-local'
export const LOCAL = ['claude-code', 'codex', 'openhands']
export const SERVER = ['onto', 'deepagents', 'cliagents']
// (PERSON: where a local run of a lane goes when its list names no server agent — the lane's person does the step; it is never one of
// an activity's or a list's agents, only a job's server_agent: steps.js delegate)
export const PERSON = 'person'
export const LABEL = { 'claude-code': 'Claude Code', codex: 'Codex', openhands: 'OpenHands', onto: '업무 에이전트', deepagents: 'deepagents', cliagents: 'Claude Code (서버)', person: '담당자' }
export const LABEL_EN = { 'claude-code': 'Claude Code', codex: 'Codex', openhands: 'OpenHands', onto: 'Business agent', deepagents: 'deepagents', cliagents: 'Claude Code (server)', person: 'assignee' }
export const OFFLINE = ['server', 'wait']

// ---------- a template folder's place in a desktop run ----------
// The folder a template is copied to in a run: <work folder>/.pgl-templates/<this>/ (desktop/src/runner/templates.js dirOf names it the
// same way — the prompt tells the CLI where it is, steps.js promptFor). Trimmed, its leading dots dropped (no hidden folder), the path's
// characters made '-' — and a name of dots and spaces only (「..」, 「. ..」, 「 .」) is never a name: it would be the work folder itself,
// whose .claude/settings.json the CLI loads (hooks run commands). Such a label falls back to template-<the folder id's first 8>.
const UNSAFE = /[\\/:*?"<>|\u0000-\u001f\u007f]+/g
// (a name Windows keeps for a device — CON · PRN · AUX · NUL · COM1–9 · LPT1–9, with or without an extension, any case — gets a leading 「_」;
// trailing dots go, as Windows drops them)
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
export const onlyDots = (s) => /^[.\s]*$/.test(String(s ?? ''))
const nameOf = (label) => String(label ?? '').normalize('NFC').replace(UNSAFE, '-').trim().replace(/^\.+/, '').trim().slice(0, 80).trim().replace(/[.\s]+$/, '')
export function templateDir(label, folderId = '') {
  const s = nameOf(label)
  if (s && !onlyDots(s)) return RESERVED.test(s) ? `_${s}` : s
  const id = String(folderId || '').toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 8)
  return id ? `template-${id}` : 'template'
}
// the places of a run's template folders, in the order they are sent (desktop/src/runner/templates.js dirsOf — the desktop names them
// before it fetches any): a name taken in any case after NFC (macOS · Windows keep one folder for 「Forms」 and 「forms」) gets 「 (2)」 …
export function templateDirs(templates = []) {
  const fold = (s) => String(s).normalize('NFC').toLowerCase()
  const taken = new Set()
  return (Array.isArray(templates) ? templates : []).map((t) => {
    const base = templateDir(t?.label, t?.folderId)
    let name = base
    for (let n = 2; taken.has(fold(name)); n++) name = `${base} (${n})`
    taken.add(fold(name))
    return name
  })
}
// a label a lane may not save (lanes.js cleanLane · checkFolders): one given that names no folder — dots and spaces only (「..」 · 「. ..」 · 「 .」)
export const badTemplateLabel = (label) => String(label ?? '').trim() !== '' && onlyDots(nameOf(label))

// "local:claude-code" → "claude-code"; anything else → null
export function localOf(agent) {
  const m = /^local:([a-z-]+)$/.exec(String(agent || '').trim())
  return m && LOCAL.includes(m[1]) ? m[1] : null
}

const int = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 60 * 24 * 14) : null }

// local settings in their one shape {agent, offline, serverAgent, waitMinutes} (an act's localAgent, a work item's agent_config.local),
// from that shape or a front matter's keys → null when it is not a local agent. A lane's setting (lib/ontology/lanes.js stepPlan) also
// carries its priority list (agents: ['local:claude-code', 'local:codex', 'onto'] …): the step's desktop is chosen from it when it is
// taken (steps.js take → pickAgent), the first local CLI being where it starts
export function normalize(s) {
  if (!s || typeof s !== 'object') return null
  const agent = LOCAL.includes(s.agent) ? s.agent : localOf(s.agent)
  if (!agent) return null
  const offline = OFFLINE.includes(s.offline) ? s.offline : 'server'
  const agents = cleanList(s.agents)
  return { agent, offline, serverAgent: SERVER.includes(s.serverAgent) ? s.serverAgent : 'onto', waitMinutes: offline === 'wait' ? int(s.waitMinutes) : null,
    ...(agents.length ? { agents } : {}) }
}

// ---------- a priority list (a lane's agents, lib/ontology/lanes.js) ----------
// every name a list may hold: the assignee's own CLIs, then the server agents
export const NAMES = [...LOCAL.map((a) => `local:${a}`), ...SERVER]
// deepagents · cliagents never come first: the engines run an activity's own agent on the business agent (frontOf above), so they are
// only what a step is handed to when the one before them cannot run it
export const NOT_FIRST = ['deepagents', 'cliagents']
const cleanList = (list) => [...new Set((Array.isArray(list) ? list : []).map((x) => String(x || '').trim()).filter((x) => NAMES.includes(x)))]

// why one of a person's desktops cannot run `agent` (a LOCAL id) now, by what it last told the server (pro_local_devices caps · prefs):
// null when one can
export function whyNot(devices, agent) {
  const list = (Array.isArray(devices) ? devices : devices ? [devices] : []).filter((d) => d && !d.revoked_at)
  if (!list.length) return 'no_device'
  if (list.some((d) => canRun(d, agent))) return null
  if (list.every((d) => d.prefs?.enabled === false)) return 'disabled'
  return list.some((d) => d.prefs?.enabled !== false && d.caps?.clis?.[agent]?.installed) ? 'not_runnable' : 'not_installed'
}

// The agent of a step from a priority list, for the person whose desktop(s) these are: the list is read from the front — a local CLI is
// taken when one of the person's desktops can run it (by its caps in the database: whether it is connected right now is the queue's to
// find out — jobs.js route waits or hands it on, as an activity's own local agent does), a server agent is always there (deepagents ·
// cliagents not as the first). → {agent, serverAgent, local, offline, waitMinutes, tried: [{agent, why}]} — tried: what came before the
// one taken and why it was passed over; agent null when nothing in the list can run (a list of local CLIs on a person with no desktop).
// serverAgent: what a local run is handed to when its desktop is off after all — the first server agent after the one taken (else onto).
// fallback: where the step goes when the agent taken cannot run it after all (its desktop is off, the person declines, the wait ran out)
// or — agent null — at once (after the wait, when the lane waits): that server agent, or PERSON when the list names none (a list of local
// CLIs only never goes to a server agent the administrator did not put in it — the lane's person does the step; steps.js take · delegate).
// An empty list is the business agent (the server's default — no lane list at all).
export function pickAgent(list, devices, { waitMinutes = null } = {}) {
  const tried = []
  let agent = null
  const raw = Array.isArray(list) ? list.map((x) => String(x || '').trim()).filter(Boolean) : []
  for (const [i, name] of raw.entries()) {
    if (!NAMES.includes(name)) { tried.push({ agent: name, why: 'unknown' }); continue }
    if (i === 0 && NOT_FIRST.includes(name)) { tried.push({ agent: name, why: 'not_first' }); continue }
    const id = localOf(name)
    if (!id) { agent = name; break }
    const why = whyNot(devices, id)
    if (!why) { agent = name; break }
    tried.push({ agent: name, why })
  }
  const after = agent ? raw.slice(raw.indexOf(agent) + 1) : raw
  const named = after.find((x) => SERVER.includes(x) && !(x === raw[0] && NOT_FIRST.includes(x)))
  const serverAgent = named || 'onto'
  const wait = int(waitMinutes)
  return { agent, serverAgent, fallback: named || (raw.length ? PERSON : 'onto'), local: !!localOf(agent), offline: wait ? 'wait' : 'server', waitMinutes: wait, tried }
}
// the local CLI a lane's step waits on when nothing in its list runs now and the lane waits (pickAgent agent null): the first of the list
// one of the person's desktops has installed (off, local runs off, not signed in — it may run once that is back), else the list's first
export function waitOn(list, devices) {
  const ids = (Array.isArray(list) ? list : []).map(localOf).filter(Boolean)
  const mine = (Array.isArray(devices) ? devices : devices ? [devices] : []).filter((d) => d && !d.revoked_at)
  return ids.find((id) => mine.some((d) => d.caps?.clis?.[id]?.installed)) || ids[0] || null
}
export function settingsOf(front = {}) {
  const f = front || {}
  if (!localOf(f.agent)) return null
  return normalize({ agent: f.agent, offline: f.when_offline, serverAgent: f.server_agent, waitMinutes: f.wait_minutes })
}

// a request from the settings screen → the front matter keys to set (back to the business agent: the local keys cleared).
// The activity's own agent is the business agent (onto) or a local CLI: deepagents · cliagents as an activity's agent were never read by
// the engines (contractOf · createItem run agent steps on the business agent), so they are refused here — they stay what a local step is
// handed to when the desktop is off (server_agent), where the step's agent_orch is set to them (steps.js delegate).
export function frontOf(body = {}) {
  const agent = String(body.agent || '').trim()
  if (!agent || agent === 'onto') return { agent: null, when_offline: null, server_agent: null, wait_minutes: null }
  if (SERVER.includes(agent)) throw Object.assign(new Error(L('활동의 에이전트로는 업무 에이전트나 담당자 컴퓨터의 CLI(local:claude-code · local:codex · local:openhands)를 골라요. deepagents · Claude Code(서버)는 데스크톱이 꺼져 있을 때 맡길 서버 에이전트로만 고를 수 있어요.',
    "An activity's agent is the business agent or a CLI on the assignee's computer (local:claude-code · local:codex · local:openhands). deepagents · Claude Code (server) can only be the server agent a step goes to while the desktop is off.")), { status: 400 })
  if (!localOf(agent)) throw Object.assign(new Error(L('agent 는 local:claude-code · local:codex · local:openhands 이거나 업무 에이전트(onto)예요.', 'agent is local:claude-code · local:codex · local:openhands or the business agent (onto).')), { status: 400 })
  const offline = OFFLINE.includes(body.whenOffline) ? body.whenOffline : 'server'
  const serverAgent = SERVER.includes(body.serverAgent) ? body.serverAgent : 'onto'
  const wait = offline === 'wait' ? int(body.waitMinutes) : null
  return { agent, when_offline: offline, server_agent: serverAgent, wait_minutes: wait }
}

// The front matter keys a change of the activity's agent sets (front: the definition's front matter now; body: the settings screen's
// request {agent, whenOffline, serverAgent, waitMinutes, runner}). A local CLI makes the step an agent's (draft only, unless said
// otherwise): what the step was before — a person's step, a draft, an agent's — is kept (runner_before_local) and put back when the
// activity goes back to the business agent, so choosing a local agent and back leaves the step as it was.
export function agentPatch(front = {}, body = {}) {
  const patch = frontOf(body)
  const wasLocal = !!localOf(front.agent)
  const runners = ['agent', 'draft']
  if (localOf(patch.agent)) {
    if (!wasLocal && !front.runner_before_local) patch.runner_before_local = runners.includes(front.runner) ? front.runner : 'person'
    if (runners.includes(body.runner)) patch.runner = body.runner
    else if (!runners.includes(front.runner)) patch.runner = 'draft'
    return patch
  }
  if (front.runner_before_local) {
    const before = front.runner_before_local
    patch.runner = runners.includes(before) ? before : null
    patch.runner_before_local = null
  }
  if (runners.includes(body.runner)) patch.runner = body.runner
  return patch
}

// the front matter with these keys set (null removes one), keeping the order of the others
export function withFront(front, patch) {
  const out = { ...front }
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === '') delete out[k]
    else out[k] = v
  }
  return out
}

// whose desktop runs a step: the first person among its assignees (todolist.user_id: ids or e-mails, comma separated), not an agent
export function assigneeOf(userIds, { agents = new Set(), emails = new Map() } = {}) {
  for (const raw of String(userIds || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    if (agents.has(raw)) continue
    if (/^[0-9a-f-]{36}$/i.test(raw)) return raw
    if (emails.has(raw.toLowerCase())) return emails.get(raw.toLowerCase())
  }
  return null
}

// what a desktop says it can run (caps.clis[agent] = {installed, version, loggedIn}) and whether it runs anything now (prefs.enabled)
export function canRun(device, agent) {
  if (!device || device.prefs?.enabled === false) return false
  const c = device.caps?.clis?.[agent]
  return !!c?.installed && c.runnable !== false
}

// the queue's order: oldest first; a desktop takes at most `limit` at once
export function pickNext(queued, running, limit = 2) {
  if (running >= limit) return []
  return [...queued].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).slice(0, limit - running)
}

// a waiting job past its wait time
export function overdue(job, now = Date.now()) {
  if (job.state !== 'queued' || job.offline !== 'wait' || !job.wait_minutes) return false
  return now - new Date(job.created_at).getTime() >= job.wait_minutes * 60_000
}

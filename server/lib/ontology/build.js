// 온톨로지 셈하기: the facts (handover_events + pro_mail_history) → task names → cases →
// tasks, NEXT edges, processes and their automatic values → Ontological, written in one batch with only what changed.
// The first build of a company also writes the weeks before (each week's graph with that week as its effective date),
// so the map can be looked at as it was on a past day; later builds write today's.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { chatJson } from '../llm.js'
import { resolveLabels, consolidate, nameHabits } from './names.js'
import { cypher, readGraph } from './store.js'
import { timerHabits, writeTimers, minedTimers } from './timers.js'
import { prompt } from './discovery.js'
import { sayer } from './feed.js'
import { toCases, graphOf, clusterCases, autoValues, bandOf, summaryTheta, staleness, outTimesOf, pickHalfLife, learnThreshold, END, DAY } from './stats.js'
import { structureOf, clsOf, routinesOf, artifactEvent, CLS_KO } from './structure.js'
import { isProjectRow, originOf } from '../projectMining.js'
import { loadHandoverEvents, HANDOVER_SOURCE } from './handoverSource.js'

// the map's sources (Meta.sources — the header's 「메일 N건 · … · 프로젝트 N건」): events by source, except 'project' — the projects, one case
// each (lib/projectMining.js caseOfProject), not their rows; a project's own case even when its case is counted as a chunk (thread — streams.js) —
// and a folder handover's (handoverSource.js): the handovers, one case each
// (pure)
export function sourceCounts(events = []) {
  const out = {}
  const projects = new Set()
  const handovers = new Set()
  for (const e of events) {
    if (e.source === 'project') projects.add(e.thread || e.case)
    else if (e.source === HANDOVER_SOURCE) handovers.add(e.thread || e.case)
    else out[e.source] = (out[e.source] || 0) + 1
  }
  if (projects.size) out.project = projects.size
  if (handovers.size) out[HANDOVER_SOURCE] = handovers.size
  return out
}
import crypto from 'node:crypto'

const T = () => config.tenantId
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
const iso = (t) => new Date(t).toISOString()
const day = (t) => iso(t).slice(0, 10)

// the role each person holds in this company (Settings › 팀·역할, every process): the role they own, else one they are a member of (as
// membersOf reads them — a member who is not the role's owner is not read as their own name)
async function rolesOfPeople() {
  const rows = await q(`select user_id::text as id, role from pro_role_assignments where tenant_id=$1 and proc_def_id='*'`, [T()])
  const members = await q(`select user_id::text as id, role from pro_role_members where tenant_id=$1 order by role`, [T()]).catch(() => [])
  const m = new Map()
  for (const r of [...rows, ...members]) if (!m.has(r.id)) m.set(r.id, r.role)
  return m
}

// who holds which roles (the per-process owner in pro_role_assignments and the role members, several per role) — with
// names, so a member who has done no work yet is still on the map
export async function membersOf() {
  const rows = await q(`select x.user_id::text as id, x.role, coalesce(u.username, u.email) as name, coalesce(u.is_agent,false) as agent
                          from (select user_id, role from pro_role_assignments where tenant_id=$1 and proc_def_id='*'
                                union select user_id, role from pro_role_members where tenant_id=$1) x
                          left join users u on u.id = x.user_id and u.tenant_id = $1`, [T()]).catch(() => [])
  const m = new Map()
  for (const r of rows) { if (!m.has(r.id)) m.set(r.id, { roles: new Set(), name: r.name, agent: r.agent }); m.get(r.id).roles.add(r.role) }
  return m
}

const rawOf = (r) => clean(r.activity_label) || clean(r.next_activity_label) || clean(r.instruction)

// a review is named after who reviews (Lite's recorder does the same: '<역할> 검토'), not after the words of the message:
// an approval is the reviewer's review, a request to review/approve is the review of whom it goes to
export const reviewOf = (role) => (role ? `${String(role).replace(/\s*(담당자|담당)$/, '').trim()} 검토` : null)
export function taskOf(task, act, { fromRole, toRole, fromAgent = false, toAgent = false, reviewers } = {}) {
  if (!task) return task
  if (act === 'approve' && reviewOf(fromRole) && !fromAgent) return reviewOf(fromRole)
  // a request for a review goes by the reviewer's role only when that role is one that approves (finance, not a colleague
  // asked to take another look)
  if (act === 'request' && /검토|승인/.test(task) && reviewOf(toRole) && !toAgent && (!reviewers || reviewers.has(toRole))) return reviewOf(toRole)
  return task
}

// the event log: one event per handover and per mail that is work, each as {case, task, at, who, role, source, person}
// ask: false — only the names the count has already settled (pro_onto_labels), no model asked: a screen that reads what the map counted
// (the map's source filter — procSources.js) never names a text itself
export async function loadEvents({ until, ask = true } = {}) {
  const ho = await q(`select id::text as hid, case_id, source, occurred_at, from_user_id, from_user_name, from_role, from_is_agent, to_user_id, to_user_name, to_role, to_is_agent,
                             activity_label, next_activity_label, instruction, artifact_refs
                        from handover_events where tenant_id=$1 ${until ? 'and occurred_at <= $2' : ''} order by occurred_at`, until ? [T(), until] : [T()])
  const mh = await q(`select mail_id, case_id, occurred_at, owner_id::text as owner, from_addr, to_addrs, from_role, to_role, activity_label, act, attrs, artifacts
                        from pro_mail_history where tenant_id=$1 ${until ? 'and occurred_at <= $2' : ''} order by occurred_at`, until ? [T(), until] : [T()])
  const labels = await resolveLabels([...ho.map((r) => ({ raw: rawOf(r) })), ...mh.map((r) => ({ raw: r.activity_label, hint: r.act }))], ask ? {} : { tries: 0 })
  const roles = await rolesOfPeople()
  const known = new Set([...roles.values(), ...(await q(`select distinct role from pro_role_members where tenant_id=$1`, [T()]).catch(() => [])).map((r) => r.role)])
  // the company's people and agents by address (who did a mail step) — outside people are not performers
  const people = new Map((await q(`select id::text as id, lower(email) as email, coalesce(username, email) as name, coalesce(is_agent,false) as agent from users where tenant_id=$1`, [T()]))
    .map((u) => [u.email, { id: u.id, name: u.name, agent: u.agent }]))
  // (a project's file is its kind only — lib/projectMining.js fileRef: a file's name can name the customer)
  const kinds = (list) => [...new Set((list || []).map((f) => clsOf(f?.name) || (['xlsx', 'docx', 'hwpx', 'pptx', 'pdf', 'dxf'].includes(f?.type) ? clsOf(`x.${f.type}`) : null)
    || (f?.origin === 'project' && f?.kind ? clsOf(`x.${f.kind}`) : null)).filter(Boolean))]
  // the roles that approve something (their approvals are reviews named after them)
  const reviewers = new Set([...mh.filter((r) => (r.act || labels.get(clean(r.activity_label))?.act) === 'approve').map((r) => r.from_role),
    ...ho.filter((r) => labels.get(rawOf(r))?.act === 'approve').map((r) => r.from_role)].filter(Boolean))
  const events = []
  for (const r of ho) {
    const l = { ...(labels.get(rawOf(r)) || {}) }
    if (!l.task) continue
    l.task = taskOf(l.task, l.act, { fromRole: r.from_role, toRole: r.to_role, fromAgent: r.from_is_agent, toAgent: r.to_is_agent, reviewers })
    // a project's work (lib/projectMining.js): its own source; its rows are the steps the person's agent did (from and to sides alike)
    const proj = isProjectRow(r)
    const toSide = l.act === 'request'
    const id = toSide ? r.to_user_id : r.from_user_id
    const isAgent = toSide ? r.to_is_agent : r.from_is_agent
    // a role written on the handover that the company does not have (a model's guess, 「영업 담당」) gives way to the person's own
    const said = toSide ? r.to_role : r.from_role
    const role = (said && known.has(said) ? said : roles.get(String(id)) || said) || (isAgent ? '에이전트' : (toSide ? r.to_user_name : r.from_user_name)) || '담당자'
    const name = toSide ? r.to_user_name : r.from_user_name
    // (every person's agent is 'deepagents': a project's step is done by that person's agent — told apart by the person, the mark's `by`, or
    // the project for a row written before it was kept; a step a person did themselves — a fork's, lib/projectMining.js recordFork — is theirs)
    const mark = proj && isAgent ? originOf(r) : null
    const doer = id ? (mark ? `${id}:${mark.by || mark.thread}` : String(id)) : null
    events.push({ case: r.case_id, task: l.task, at: r.occurred_at, who: doer, role, source: proj ? 'project' : r.source, person: String(r.from_user_id || r.to_user_id || ''),
      arts: l.act === 'request' ? [] : kinds(r.artifact_refs), actor: doer ? { id: doer, name: name || doer, agent: !!isAgent } : null,
      ref: `ho:${r.hid}`, said: rawOf(r) })
  }
  for (const r of mh) {
    const l = { ...(labels.get(clean(r.activity_label)) || {}) }
    if (!l.task) continue
    const act = r.act || l.act
    l.task = taskOf(l.task, act, { fromRole: r.from_role, toRole: r.to_role, reviewers })
    const role = (act === 'request' ? r.to_role : r.from_role) || '담당자'
    const addr = String((act === 'request' ? r.to_addrs?.[0] : r.from_addr) || '').toLowerCase()
    // a result handed over by mail (the sender's work); a request's attachments are what the work starts from, not its result
    // a chat export's rows (lib/ontology/chatlog.js) sit beside the mail's, marked as such
    const chat = r.attrs?.source === 'chat'
    events.push({ case: r.case_id, task: l.task, at: r.occurred_at, who: addr || null, role, source: chat ? 'chat_export' : 'mail_history', person: `${chat ? 'chat' : 'mail'}:${r.owner}`, amount: r.attrs?.amount ?? null,
      arts: act === 'request' ? [] : kinds(r.artifacts), actor: people.get(addr) || null,
      // which record it was (the evidence of a step: lib/ontology/conditions.js reads the branch examples by it)
      ref: r.mail_id, owner: r.owner, said: r.activity_label })
  }
  // a project's folder handovers (handoverSource.js — its own source, project_handover): handed → taken → returned → merged and who did each,
  // read here on the server; the folder's path and what was asked stay in the project
  events.push(...await loadHandoverEvents({ until, roles }))
  // a case joined to a chunk of the same work (streams.js) is counted as that chunk
  const links = await (await import('./streams.js')).caseLinks()
  if (links.size) for (const e of events) { const to = links.get(e.case); if (to) { e.thread = e.case; e.case = to } }
  return events
}

// prompt: the process-discovery skill's prompts/name-process.md
async function nameProcess(tasks, entry) {
  try {
    const r = await chatJson(await prompt('name-process'), JSON.stringify({ steps: tasks, starts_with: entry }), { timeoutMs: 30000, temperature: 0 })
    if (r?.name) return { name: String(r.name).slice(0, 30), summary: String(r.summary || '') }
  } catch (e) { console.warn('[ontology] proc name', e.message) }
  return { name: `${entry} 흐름`, summary: '' }
}

// one state of the company's process: graph + processes with their values, as of `now`
const set0 = (b) => b.tasks.length > 0
export function stateAt(events, now, { halfLife, assigned = new Map() } = {}) {
  const evs = events.filter((e) => new Date(e.at).getTime() <= now)
  const cases = toCases(evs)
  if (!cases.length) return null
  const hl = halfLife ? { halfLife, start: false, scores: [] } : pickHalfLife(cases, { now })
  const g = graphOf(cases, { halfLife: hl.halfLife, now })
  const outs = outTimesOf(g)
  for (const e of g.edges.values()) Object.assign(e, staleness(e, outs.get(e.from)))
  // learned conditions: at a split, does the case's stated total tell the branches apart? (design §2.5)
  // the amount at a split is the one the step before it stated (the quote mail's total), not any amount in the case —
  // a customer's budget in the first mail is not the quote
  const stated = new Map() // case → [{task, at, amount}]
  for (const e of evs) if (Number.isFinite(e.amount)) { if (!stated.has(e.case)) stated.set(e.case, []); stated.get(e.case).push({ task: e.task, at: new Date(e.at).getTime(), amount: e.amount }) }
  const splits = new Map()
  for (const c of cases) c.steps.forEach((s, i) => {
    if (!splits.has(s.task)) splits.set(s.task, [])
    const said = (stated.get(c.id) || []).filter((x) => x.task === s.task && x.at >= s.at && x.at <= s.end).at(-1)
    splits.get(s.task).push({ x: said ? said.amount : NaN, y: c.steps[i + 1]?.task || END })
  })
  for (const [from, rows] of splits) {
    const c = learnThreshold(rows)
    if (!c) continue
    const won = new Intl.NumberFormat('ko-KR').format(c.threshold)
    const info = JSON.stringify({ attr: 'amount', threshold: c.threshold, accuracy: c.accuracy, loo: c.loo, baseline: c.baseline, n: c.n })
    const hi = g.edges.get(`${from}\u0000${c.high}`), lo = g.edges.get(`${from}\u0000${c.low}`)
    if (hi) Object.assign(hi, { cond: `금액(amount)이 ${won}원 이상`, condInfo: info })
    if (lo) Object.assign(lo, { cond: `금액(amount)이 ${won}원 미만`, condInfo: info })
  }
  const byId = new Map(cases.map((c) => [c.id, c]))
  const processes = clusterCases(cases).map((b) => {
    const bc = b.caseIds.map((id) => byId.get(id))
    const set = new Set(b.tasks)
    const firsts = new Map()
    for (const c of bc) firsts.set(c.steps[0].task, (firsts.get(c.steps[0].task) || 0) + 1)
    const entries = [...firsts].sort((x, y) => y[1] - x[1]).map(([t]) => t)
    const values = autoValues(bc, { now })
    const sub = graphOf(bc, { halfLife: hl.halfLife, now })
    return { key: `process:${crypto.createHash('sha1').update(b.key).digest('hex').slice(0, 10)}`, core: b.core, tasks: b.tasks, caseIds: b.caseIds, entries, cases: bc.length, values, band: bandOf(values), summaryTheta: summaryTheta(sub) }
  }).filter((b) => b.cases >= 2)
  return { g, cases, processes, halfLife: hl, now, structure: structureOf(cases, g, processes, { assigned }) }
}

// write a state to the graph with `validFrom` as its effective date; names: proc key → {name, summary}
// Writes split into "update what exists" (UNWIND … MATCH … SET) and "create what is new" (UNWIND … CREATE): on a temporal
// type with a key, Ontological's UNWIND … MERGE that updates an existing node collides with that key (measured: a single
// MERGE with parameters works, UNWIND + MERGE does not — reported to Ontological), so MERGE is not used for batches.
const sets = (alias, keys) => keys.map((k) => `${alias}.${k}=r.${k}`).join(', ')
const createMap = (keys, extra = []) => `{${[...keys.map((k) => `${k}:r.${k}`), ...extra].join(', ')}}`
async function upsertNodes(label, rows, keys, extra, w) {
  if (!rows.length) return
  const have = new Set((await cypher(`MATCH (x:${label}) RETURN x.key AS key`)).map((r) => r.key))
  const old = rows.filter((r) => have.has(r.key)), neu = rows.filter((r) => !have.has(r.key))
  for (let i = 0; i < old.length; i += 200) await cypher(`UNWIND $rows AS r MATCH (x:${label} {key:r.key}) SET ${sets('x', keys)}`, { rows: old.slice(i, i + 200) }, w)
  for (let i = 0; i < neu.length; i += 200) await cypher(`UNWIND $rows AS r CREATE (x:${label} ${createMap(['key', ...keys], extra)})`, { rows: neu.slice(i, i + 200) }, w)
}
async function upsertEdges(rows, keys, w) {
  if (!rows.length) return
  const have = new Set((await cypher(`MATCH (a:Task)-[e:NEXT]->(b) RETURN a.key AS from, b.key AS to`)).map((r) => `${r.from}>${r.to}`))
  for (const [target, list] of [['Task', rows.filter((r) => r.to !== END)], ['End', rows.filter((r) => r.to === END)]]) {
    const old = list.filter((r) => have.has(`${r.from}>${target === 'End' ? '__end__' : r.to}`)), neu = list.filter((r) => !have.has(`${r.from}>${target === 'End' ? '__end__' : r.to}`))
    const b = target === 'End' ? `(b:End {key:'__end__'})` : `(b:Task {key:r.to})`
    for (let i = 0; i < old.length; i += 200) await cypher(`UNWIND $rows AS r MATCH (a:Task {key:r.from})-[e:NEXT]->${b} SET ${sets('e', keys)}`, { rows: old.slice(i, i + 200) }, w)
    for (let i = 0; i < neu.length; i += 200) await cypher(`UNWIND $rows AS r MATCH (a:Task {key:r.from}), ${b} CREATE (a)-[e:NEXT ${createMap(keys, ["status:'active'", 'pinned:false'])}]->(b)`, { rows: neu.slice(i, i + 200) }, w)
  }
}

// any other relation, between two labels by their keys (the same split into update and create)
async function upsertRel(rel, fromLabel, toLabel, rows, keys, w, extra = []) {
  if (!rows.length) return
  const have = new Set((await cypher(`MATCH (a:${fromLabel})-[e:${rel}]->(b:${toLabel}) RETURN a.key AS from, b.key AS to`)).map((r) => `${r.from}>${r.to}`))
  const old = rows.filter((r) => have.has(`${r.from}>${r.to}`)), neu = rows.filter((r) => !have.has(`${r.from}>${r.to}`))
  if (keys.length) for (let i = 0; i < old.length; i += 200) await cypher(`UNWIND $rows AS r MATCH (a:${fromLabel} {key:r.from})-[e:${rel}]->(b:${toLabel} {key:r.to}) SET ${sets('e', keys)}`, { rows: old.slice(i, i + 200) }, w)
  const props = keys.length || extra.length ? ` ${createMap(keys, extra)}` : ''
  for (let i = 0; i < neu.length; i += 200) await cypher(`UNWIND $rows AS r MATCH (a:${fromLabel} {key:r.from}), (b:${toLabel} {key:r.to}) CREATE (a)-[e:${rel}${props}]->(b)`, { rows: neu.slice(i, i + 200) }, w)
}

// events, process membership, roles and performers of a state (structure.js) — events and performers have no history
async function writeStructure(S, w) {
  const now = { actor: w.actor, reason: w.reason }
  await upsertNodes('Event', S.events.map((e) => ({ key: e.key, kind: e.kind, cls: e.cls, name: e.name, n: e.n })), ['kind', 'cls', 'name', 'n'], [], now)
  await upsertRel('TRIGGERS', 'Event', 'Task', S.triggers, ['n', 'p', 'split', 'cond', 'source', 'scope', 'people'], w, ["status:'active'", 'pinned:false', 'shared:0'])
  // 「앞 단계 완료」 edges this count no longer sees (the step now raises a result, or the way is gone) are gone; seen again → active
  const liveDone = new Set(S.triggers.filter((t) => t.from.startsWith('done:')).map((t) => `${t.from}>${t.to}`))
  const doneRels = await cypher(`MATCH (e:Event)-[t:TRIGGERS]->(x:Task) WHERE e.kind = 'done' RETURN e.key AS from, x.key AS to, t.status AS status`).catch(() => [])
  for (const x of doneRels) {
    const want = liveDone.has(`${x.from}>${x.to}`) ? 'active' : 'gone'
    if (x.status !== want) await cypher('MATCH (e:Event {key:$from})-[t:TRIGGERS]->(x:Task {key:$to}) SET t.status=$status RETURN e.key AS key', { from: x.from, to: x.to, status: want }, w)
  }
  await upsertRel('RAISES', 'Task', 'Event', S.raises, ['n', 'p'], w)
  await upsertRel('HAS_TASK', 'Process', 'Task', S.hasTask, ['n', 'share', 'entry_share'], w)
  await upsertRel('STARTS_ON', 'Process', 'Event', S.startsOn, ['n', 'share'], w)
  await upsertNodes('Role', S.roles, ['name', 'outside', 'n', 'members', 'load', 'agent_share', 'handovers_in', 'handovers_out', 'artifacts', 'tasks', 'single_tasks'], ['confirmed:false'], w)
  await upsertRel('PERFORMED_BY', 'Task', 'Role', S.performedBy, ['n', 'share'], w)
  await upsertNodes('Performer', S.performers, ['name', 'is_agent'], [], now)
  await upsertRel('PLAYS', 'Performer', 'Role', S.plays, ['n', 'share', 'assigned'], w)
}

// write a state to the graph with `validFrom` as its effective date; names: proc key → {name, summary}
async function writeState(st, validFrom, names, meta) {
  const { g, processes } = st
  // a task shown in several processes (a shared step like 고객 회신) is coloured by the one with the most cases
  // (a task's processes are read from the processes' task lists — a shared step like 고객 회신 is in several)
  const tasks = [...g.tasks.values()].map((t) => ({
    key: t.key, name: t.key, role: t.role || '', kind: 'flow', n: t.n, n_cases: t.cases.size, entry_share: t.entryShare, exit_share: t.exitShare,
    first_seen: iso(t.first), last_seen: iso(t.last), sources: JSON.stringify(Object.fromEntries(t.sources)), people: t.people.size,
  }))
  const w = { validFrom, actor: meta.actor, reason: meta.reason }
  const [end] = await cypher(`MATCH (e:End {key:'__end__'}) RETURN e.key AS key`)
  if (!end) await cypher(`CREATE (e:End {key:'__end__'})`)
  await upsertNodes('Task', tasks, ['name', 'role', 'kind', 'n', 'n_cases', 'entry_share', 'exit_share', 'first_seen', 'last_seen', 'sources', 'people'],
    ["status:'active'", 'pinned:false', 'candidate:false'], w)
  const edges = [...g.edges.values()].map((e) => ({
    from: e.from, to: e.to, n: e.n, p: e.p, share: e.share, dependency: e.dependency, w: e.w, wait_h: e.avgWaitH, ci_low: e.ci.low, ci_high: e.ci.high, thin: e.thin,
    first_seen: iso(e.firstSeen), last_seen: iso(e.lastSeen), stale: !!e.stale, expected: e.expected || 0, p_value: e.pValue ?? 1, gap_days: e.gapDays || 0,
    by_source: JSON.stringify(Object.fromEntries(e.sources)), people: e.people.size, cond: e.cond || '', cond_cases: e.condInfo || '',
    parallel: e.to !== END && Math.abs(e.dependency) < 0.34 && (g.edges.get(`${e.to}\u0000${e.from}`)?.n || 0) > 0,
  }))
  await upsertEdges(edges, ['n', 'p', 'share', 'dependency', 'w', 'wait_h', 'ci_low', 'ci_high', 'thin', 'first_seen', 'last_seen', 'stale', 'expected', 'p_value',
    'gap_days', 'by_source', 'people', 'parallel', 'cond', 'cond_cases'], w)
  const rows = processes.map((b) => ({
    key: b.key, name: names.get(b.key)?.name || b.entries[0] || b.tasks[0], summary: names.get(b.key)?.summary || '', band: b.band, theta: b.values.theta, theta_start: b.values.thetaStart,
    half_life: st.halfLife.halfLife, half_life_start: !!st.halfLife.start, a1: b.values.accuracy.top1, a3: b.values.accuracy.top3, held: b.values.heldCases,
    held_transitions: b.values.heldTransitions, curve: JSON.stringify(b.values.curve), hl_scores: JSON.stringify(st.halfLife.scores || []), tasks: b.tasks, entries: b.entries,
    cases: b.cases, summary_theta: b.summaryTheta, kind: 'flow', role: '',
  }))
  await upsertNodes('Process', rows, ['name', 'summary', 'band', 'theta', 'theta_start', 'half_life', 'half_life_start', 'a1', 'a3', 'held', 'held_transitions', 'curve',
    'hl_scores', 'tasks', 'entries', 'cases', 'summary_theta', 'kind', 'role'], ["status:'suggested'", "autonomy:'draft'"], w)
  await writeStructure(st.structure, w)
}

// personal habits (후행 습관 pro_followups · 방 규칙 — 그 방 안내 메시지의 roomRule) → role routines: every habit is
// counted, unless the company set 「개인 습관 공개」 to off (then none is written — spec followup-habits 「개인 습관을 회사 지도에 쓰는 것은 회사
// 설정을 따른다」); the other settings only decide what the map shows (service.js). The graph gets the role, the task and how many
// people, never a name or the words. A role's routine is a process of its own (kind routine) hung on the role.
// 이/가 after a Korean word (받침)
const iGa = (w) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이' : '가' }
const shaOf = (x) => crypto.createHash('sha1').update(String(x)).digest('hex').slice(0, 10)
const roleEvent = (role, cls) => (cls === 'link' ? { key: `link:@${role}`, kind: 'link', cls: 'link', name: `${CLS_KO.link} 올림(${role})` }
  : { key: `artifact:@${role}:${cls}`, kind: 'artifact', cls, name: `${CLS_KO[cls] || cls} 결과물(${role})` })
// The company's setting for personal habits (service.js habitSettings, pro_onto_settings.habit_publish): off means they are not put on the graph
// at all — not only hidden when the map is read (spec followup-habits 「개인 습관을 회사 지도에 쓰는 것은 회사 설정을 따른다」)
export async function habitPublishOff() {
  const { habitSettings } = await import('./service.js')
  return (await habitSettings()).mode === 'off'
}
// the routine steps in the graph that no habit counted now stands behind (pure): [{from, to, status, scope}] and the live `from>to` keys →
// the ones to put away (a company's own trigger — a process timer, scope company — is not a habit and stays)
export const staleRoutineTriggers = (before = [], live = new Set()) =>
  before.filter((x) => String(x.scope || '').startsWith('role:') && !live.has(`${x.from}>${x.to}`) && x.status !== 'gone')
async function retireHabitRoutines(w) {
  const before = await cypher(`MATCH (e:Event)-[t:TRIGGERS]->(x:Task) WHERE t.source IN $sources RETURN e.key AS from, x.key AS to, t.status AS status, t.scope AS scope`, { sources: ['habit', 'told', 'rule'] }).catch(() => [])
  for (const x of staleRoutineTriggers(before)) await cypher('MATCH (e:Event {key:$from})-[t:TRIGGERS]->(x:Task {key:$to}) SET t.status=$status RETURN e.key AS key', { from: x.from, to: x.to, status: 'gone' }, w)
  await writeTimers([], () => 1, w)
}
async function habitRoutines(final, meta, assigned) {
  // off: nothing of the people's habits is written, and what an earlier count wrote leaves the map (kept in the history)
  if (await habitPublishOff()) {
    await retireHabitRoutines({ validFrom: iso(final.now), actor: meta.actor, reason: `${meta.reason}(역할 루틴 끔)` })
    return { keys: [], tasks: [], routines: 0, off: true }
  }
  const rows = await q(`select id::text as id, user_id::text as user_id, event_cls as cls, action, seen, origin from pro_followups
                          where tenant_id=$1 and state <> 'removed' and (seen >= 2 or origin = 'told')`, [T()]).catch(() => [])
  // a room's rule is kept on the room's notice message (lib/roomRules.js content.roomRule), the person is the room's owner
  const rules = await q(`select m.id::text as id, t.user_id::text as user_id, m.content->'roomRule'->>'action' as action
                           from pro_messages m join pro_threads t on t.id = m.thread_id
                           join users u on u.id::text = t.user_id::text and u.tenant_id = $1
                          where jsonb_typeof(m.content->'roomRule') = 'object' and coalesce(m.content->'roomRule'->>'off', '') = ''
                            and coalesce(m.content->'roomRule'->>'action', '') <> ''`, [T()]).catch(() => [])
  const shared = new Set((await q(`select followup_id::text as id from pro_habit_shares where tenant_id=$1 and answer='shared' and status <> 'withdrawn'`, [T()]).catch(() => [])).map((r) => r.id))
  // each person's role: the assignment, else the role they performed most in the cases
  const played = new Map()
  for (const p of final.structure.plays) if (!played.has(p.from) || played.get(p.from).n < p.n) played.set(p.from, { role: p.to, n: p.n })
  const roleOf = (id) => [...(assigned.get(id)?.roles || [])][0] || played.get(id)?.role || null
  // the schedules people keep (예약) are habits on a clock: timer events (timers.js)
  const timers = await timerHabits(roleOf)
  if (!rows.length && !rules.length && !timers.length) return { keys: [], routines: 0 }
  const goals = await nameHabits([...rows, ...rules].map((r) => r.action))
  const habits = [
    ...rows.map((r) => ({ userId: r.user_id, role: roleOf(r.user_id), cls: r.cls, task: goals.get(clean(r.action)), seen: r.seen, told: r.origin === 'told', shared: shared.has(r.id), source: r.origin === 'told' ? 'told' : 'habit' })),
    ...rules.map((r) => ({ userId: r.user_id, role: roleOf(r.user_id), cls: 'link', task: goals.get(clean(r.action)), seen: 1, told: true, shared: false, source: 'rule' })),
    ...timers,
  ]
  const routines = routinesOf(habits)
  if (!routines.length) return { keys: [], routines: 0 }
  const w = { validFrom: iso(final.now), actor: meta.actor, reason: `${meta.reason}(역할 루틴)` }
  const plain = { actor: meta.actor, reason: w.reason }
  const evs = new Map()
  for (const r of routines) { if (r.cls === 'timer') continue; const e = roleEvent(r.role, r.cls); evs.set(e.key, { ...e, n: (evs.get(e.key)?.n || 0) + r.n }); r.event = e.key }
  await upsertNodes('Event', [...evs.values()], ['kind', 'cls', 'name', 'n'], [], plain)
  const flowTasks = new Set(final.g.tasks.keys())
  const habitTasks = new Map()
  for (const r of routines) if (!flowTasks.has(r.task)) habitTasks.set(r.task, { key: r.task, name: r.task, role: r.role, kind: 'habit', n: (habitTasks.get(r.task)?.n || 0) + r.n })
  await upsertNodes('Task', [...habitTasks.values()], ['name', 'role', 'kind', 'n'], ["status:'active'", 'pinned:false', 'candidate:false'], w)
  // members of a role: who performed it in the cases, else who holds it in the assignments
  const members = new Map(final.structure.roles.map((x) => [x.key, x.members]))
  const held = new Map()
  for (const a of assigned.values()) for (const role of a.roles || []) held.set(role, (held.get(role) || 0) + 1)
  const size = (role) => Math.max(members.get(role) || 0, held.get(role) || 0)
  const byEvent = routines.filter((r) => r.cls !== 'timer')
  await upsertRel('TRIGGERS', 'Event', 'Task', byEvent.map((r) => ({ from: r.event, to: r.task, n: r.n, p: r.people / Math.max(r.people, size(r.role), 1), split: '', cond: '',
    source: r.source, scope: `role:${r.role}`, people: r.people, shared: r.shared, status: 'active' })), ['n', 'p', 'split', 'cond', 'source', 'scope', 'people', 'shared', 'status'], w, ['pinned:false'])
  // a routine step nobody does any more (or one named differently now) leaves the map, kept in the history
  const liveTrig = new Set(byEvent.map((r) => `${r.event}>${r.task}`))
  const before = await cypher(`MATCH (e:Event)-[t:TRIGGERS]->(x:Task) WHERE t.source IN $sources RETURN e.key AS from, x.key AS to, t.status AS status, t.scope AS scope`, { sources: ['habit', 'told', 'rule'] }).catch(() => [])
  // (a company's own trigger — a process timer, scope company — is not a habit and stays)
  for (const x of staleRoutineTriggers(before, liveTrig)) await cypher('MATCH (e:Event {key:$from})-[t:TRIGGERS]->(x:Task {key:$to}) SET t.status=$status RETURN e.key AS key', { from: x.from, to: x.to, status: 'gone' }, w)
  const peopleOf = (h) => routines.find((r) => r.role === h.role && r.cls === 'timer' && r.task === h.task)?.people || 1
  await writeTimers(timers.filter((h) => h.role), peopleOf, w)
  const byRole = new Map()
  for (const r of routines) { if (!byRole.has(r.role)) byRole.set(r.role, []); byRole.get(r.role).push(r) }
  const procs = [...byRole].map(([role, rs]) => ({ key: `routine:${shaOf(role)}`, name: `${role} 루틴`, summary: rs.some((r) => r.cls === 'timer') ? `${role}${iGa(role)} 결과물 뒤에 · 정해 둔 시각에 혼자 하는 일` : `${role}${iGa(role)} 결과물 뒤에 혼자 이어서 하는 일`, kind: 'routine', role,
    tasks: [...new Set(rs.map((r) => r.task))], entries: [], cases: Math.max(...rs.map((r) => r.people)), band: 'open' }))
  await upsertNodes('Process', procs, ['name', 'summary', 'kind', 'role', 'tasks', 'entries', 'cases', 'band'], ["status:'suggested'", "autonomy:'draft'", 'theta:0', 'summary_theta:0', 'half_life:0'], w)
  await upsertRel('HAS_TASK', 'Process', 'Task', procs.flatMap((p) => byRole.get(p.role).map((r) => ({ from: p.key, to: r.task, n: r.people, share: r.people / Math.max(size(p.role), r.people, 1), entry_share: 0 }))),
    ['n', 'share', 'entry_share'], w)
  // a task that left a routine (renamed, or nobody does it now) leaves its membership too
  const liveHas = new Set(procs.flatMap((p) => p.tasks.map((t) => `${p.key}>${t}`)))
  for (const x of await cypher(`MATCH (p:Process)-[h:HAS_TASK]->(t:Task) WHERE p.kind = 'routine' RETURN p.key AS p, t.key AS t`).catch(() => []))
    if (!liveHas.has(`${x.p}>${x.t}`)) await cypher('MATCH (p:Process {key:$p})-[h:HAS_TASK]->(t:Task {key:$t}) DELETE h', x, w).catch((e) => console.warn('[ontology] routine membership', e.message))
  await upsertNodes('Role', [...byRole.keys()].filter((r) => !members.has(r)).map((r) => ({ key: r, name: r })), ['name'], ['confirmed:false'], w)
  await upsertRel('OF_ROLE', 'Process', 'Role', procs.map((p) => ({ from: p.key, to: p.role, n: p.cases })), ['n'], plain)
  return { keys: procs.map((p) => p.key), tasks: [...habitTasks.keys()], routines: routines.length, roles: byRole.size }
}

// one sentence per task that has none yet (who does what) — the start-task questions name the work this way
// prompt: the process-discovery skill's prompts/describe-tasks.md
async function describeTasks(st, meta) {
  const have = new Map((await cypher('MATCH (t:Task) RETURN t.key AS key, t.description AS d')).map((r) => [r.key, r.d]))
  const want = [...st.g.tasks.values()].filter((t) => !have.get(t.key))
  if (!want.length) return
  const ctx = want.map((t) => ({ name: t.key, role: t.role, before: [...st.g.edges.values()].filter((e) => e.to === t.key).sort((a, b) => b.n - a.n)[0]?.from || null,
    after: [...st.g.edges.values()].filter((e) => e.from === t.key && e.to !== END).sort((a, b) => b.n - a.n)[0]?.to || null }))
  const r = await chatJson(await prompt('describe-tasks'), JSON.stringify(ctx), { temperature: 0, timeoutMs: 90000 })
  const rows = (r?.items || []).filter((x) => want.some((t) => t.key === x.name) && x.description).map((x) => ({ key: x.name, description: String(x.description).slice(0, 80) }))
  if (rows.length) await cypher('UNWIND $rows AS r MATCH (t:Task {key:r.key}) SET t.description=r.description', { rows }, { actor: meta.actor, reason: '일 설명' })
}

// 말로 만든 프로세스(editmap.js, key said:…): a person's, not the count's — a build keeps it and its steps (their numbers grow when mail and
// chat cases do the same work, on the same task nodes), and no mined cluster takes its key
export const isSaid = (key) => String(key || '').startsWith('said:')
// what a build leaves on the map: the processes still live (this count's, the routines', the said ones), the tasks to put away (no longer
// counted, not pinned, not a live said process's step) and the tasks that come back (pure: processes [{key, status, tasks}], tasks [{key, kind,
// status, pinned}], mined: this count's process keys, habitKeys, flowLive: this count's task keys, habitLive: the routines' (null: not counted))
export function keptAfterBuild({ processes = [], tasks = [], mined = [], habitKeys = [], flowLive = new Set(), habitLive = null } = {}) {
  const said = processes.filter((p) => isSaid(p.key) && p.status !== 'gone')
  const saidTasks = new Set(said.flatMap((p) => p.tasks || []))
  const live = [...new Set([...mined, ...habitKeys, ...said.map((p) => p.key)])]
  const isLive = (t) => flowLive.has(t.key) || !!habitLive?.has(t.key) || (t.kind === 'habit' && !habitLive) || saidTasks.has(t.key)
  const goneTasks = tasks.filter((t) => t.status !== 'gone' && !t.pinned && !isLive(t)).map((t) => t.key)
  const backTasks = tasks.filter((t) => t.status === 'gone' && (flowLive.has(t.key) || habitLive?.has(t.key) || saidTasks.has(t.key))).map((t) => t.key)
  return { live, goneTasks, backTasks }
}

// one count at a time per company (tenant → its build): another company's count neither waits for it nor takes its result
const running = new Map()
export function rebuild(opts = {}) {
  const t = T()
  if (!running.has(t)) running.set(t, doBuild(opts).finally(() => running.delete(t)))
  return running.get(t)
}

async function doBuild({ actor = 'system', reason = '온톨로지 다시 셈하기', job } = {}) {
  const say = sayer(job, 20)
  // the mail rows as the rules stand now (no model): cases redrawn, mails no one answered off the map (history.js)
  try {
    const { refreshMailCases } = await import('./history.js')
    const r = await refreshMailCases()
    if (r.dropped) await say(`회사 쪽에서 답장 · 전달한 적이 없는 메일 ${r.dropped.toLocaleString('ko-KR')}통은 받기만 한 안내 · 홍보라서 지도에서 뺐어요.`)
    if (r.moved) await say(`메일 ${r.moved.toLocaleString('ko-KR')}통의 건을 지금 규칙으로 다시 나눴어요.`)
  } catch (e) { console.warn('[ontology] mail cases', e.message) }
  // cases cut apart (a mail thread, a chat subject) that are one piece of work are joined first (streams.js)
  try {
    const { linkCases } = await import('./streams.js')
    const own = (await q(`select distinct lower(split_part(email,'@',2)) as d from users where tenant_id=$1 and email like '%@%'`, [T()])).map((r) => r.d)
    await linkCases({ say, companyDomains: own })
  } catch (e) { console.warn('[ontology] link cases', e.message) }
  // names first: every text gets a name, then names that mean the same work are joined
  const first = graphOf(toCases(await loadEvents()))
  await say(`일 이름 ${first.tasks.size}개를 서로 견줘 같은 일을 다르게 부른 말을 찾고 있어요.`)
  const top2 = (xs) => [...xs].sort((a, b) => b.n - a.n).slice(0, 2).map((e) => e.name)
  const merged = await consolidate([...first.tasks.values()].map((t) => ({ name: t.key, count: t.n,
    before: top2([...first.edges.values()].filter((e) => e.to === t.key).map((e) => ({ name: e.from, n: e.n }))),
    after: top2([...first.edges.values()].filter((e) => e.from === t.key && e.to !== END).map((e) => ({ name: e.to, n: e.n }))) })))
  const events = await loadEvents()
  if (!events.length) return { empty: true, events: 0 }
  if (merged.length) await say(`같은 일을 다르게 부른 이름을 맞췄어요: ${merged.slice(0, 3).map((x) => `「${x.from}」→「${x.to}」`).join(' · ')}${merged.length > 3 ? ` 외 ${merged.length - 3}개` : ''}`)
  // 간선 설정(edgecond.js)의 일 · 사건 키도 남는 이름으로 옮긴다 — 정한 꼭 · 선택 · 분류가 떨어지지 않게
  if (merged.length) await (await import('./edgecond.js')).renameTaskKeys(merged).catch((e) => console.warn('[ontology] edge settings rename', e.message))
  const now = Date.now()
  const assigned = await membersOf()
  const final = stateAt(events, now, { assigned })
  await say(`건 ${final.cases.length}개의 일 순서를 셌어요. 반복되는 흐름을 묶고 있어요.`)
  // proc names: kept when the proc is already named in the graph
  const have = new Map((await cypher('MATCH (b:Process) RETURN b.key AS key, b.name AS name, b.summary AS summary')).map((r) => [r.key, r]))
  // names are given once a proc's key is settled (and kept when the graph already has one)
  const names = new Map()
  // (a name is kept while the proc still holds every task it was named for: one that lost a task — a quote flow that used
  // to carry a training notice — is named again, not left as 「교육 안내 · 견적」; one that only grew keeps its name)
  const named = new Map((await cypher('MATCH (b:Process) RETURN b.key AS key, b.tasks AS tasks')).map((r) => [r.key, r.tasks || []]))
  const nameAll = async (st) => {
    for (const b of st.processes) {
      if (names.has(b.key)) continue
      const old = have.get(b.key)
      const kept = (named.get(b.key) || []).every((t) => b.tasks.includes(t))
      names.set(b.key, old?.name && old.name !== b.entries[0] && kept ? old : await nameProcess(b.tasks, b.entries[0]))
    }
  }
  // a proc keeps its key from week to week: a cluster takes the key of the known proc it overlaps most (Jaccard ≥ 0.5)
  const known = new Map((await cypher('MATCH (b:Process) WHERE b.status <> \'gone\' RETURN b.key AS key, b.tasks AS tasks')).filter((r) => !isSaid(r.key)).map((r) => [r.key, r.tasks || []]))
  const stable = (st) => {
    for (const b of st.processes) {
      let best = null, score = 0
      for (const [k, tasks] of known) {
        const inter = b.tasks.filter((t) => tasks.includes(t)).length
        const j = inter / new Set([...b.tasks, ...tasks]).size
        if (j > score) { score = j; best = k }
      }
      if (best && score >= 0.5 && !st.processes.some((x) => x !== b && x.key === best)) b.key = best
      known.set(b.key, b.tasks)
    }
  }
  const [m] = await cypher(`MATCH (m:Meta {key:'meta'}) RETURN m.backfilled AS backfilled`)
  const meta = { actor, reason }
  let weeks = 0
  if (!m?.backfilled) {
    // the weeks before: what the graph would have said at the end of each week (effective date = that day)
    const start = final.g.first
    for (let t = start + 14 * DAY; t < now - DAY; t += 7 * DAY) {
      const st = stateAt(events, t, { halfLife: final.halfLife.halfLife, assigned })
      if (!st) continue
      stable(st)
      await nameAll(st)
      await writeState(st, day(t), names, { ...meta, reason: `${reason}(지난 기록 ${day(t)})` })
      weeks++
      if (job) await q('update pro_onto_jobs set detail = detail || $2 where id=$1', [job, { weeks }]).catch(() => {})
    }
  }
  if (weeks) await say(`지난 ${weeks}주의 지도도 주마다 다시 셌어요(지난 시점으로 돌려 볼 수 있어요).`)
  stable(final)
  await nameAll(final)
  const bandKo = { paved: '굳은 길', open: '열린 일', watch: '지켜보기' }
  await say(`반복되는 흐름 ${final.processes.length}개를 찾았어요: ${final.processes.slice(0, 4).map((b) => `「${names.get(b.key)?.name || b.entries[0]}」(${bandKo[b.band] || b.band}, ${b.cases}건)`).join(' · ')}`)
  const conds = [...final.g.edges.values()].filter((e) => e.cond)
  for (const e of conds.slice(0, 3)) await say(`갈림길에서 조건을 배웠어요: 「${e.from}」 → 「${e.to}」 — ${String(e.cond).replace(/\s*\([a-z_]+\)/gi, '')}`, 'cond')
  const stale = [...final.g.edges.values()].filter((e) => e.stale)
  if (stale.length) await say(`예전에는 쓰였지만 요즘 안 쓰이는 길 ${stale.length}개를 은퇴 후보로 올렸어요.`)
  await say(`역할 ${final.structure.roles.filter((r) => !r.outside).length}개 · 일을 일으키는 사건 ${final.structure.events.length}개를 찾았어요.`)
  await writeState(final, iso(now), names, meta)
  await describeTasks(final, meta).catch((e) => console.warn('[ontology] describe', e.message))
  const habits = await habitRoutines(final, meta, assigned).catch((e) => { console.warn('[ontology] routines', e.message); return { keys: [], routines: 0 } })
  // work the mail does at set times (a weekly report, a month-end statement): timer events with no clock yet (timers.js)
  const timers = await minedTimers({ validFrom: iso(now), actor: meta.actor, reason: `${meta.reason}(메일의 정해진 때)` }, { tasks: new Set(final.g.tasks.keys()) })
    .catch((e) => { console.warn('[ontology] mined timers', e.message); return [] })
  const { cronKo } = await import('./timers.js')
  for (const t of (timers || []).slice(0, 4)) await say(`정해진 때에 하는 일을 찾았어요: ${cronKo(t.cron)} · 「${t.task}」(기록 ${t.n}건)`, 'timer')
  if (habits.routines) await say(`개인 습관 ${habits.routines}개를 역할 루틴으로 모았어요(지도에는 설정한 기준만큼 보여요).`)
  // processes of earlier weeks that are not in today's picture are gone (kept in the history, hidden on the map)
  // tasks no longer in today's count (a name merged into another, or corrected) are gone the same way — a pinned one stays;
  // habit tasks only when the routines were counted this time. One that comes back is active again. A process made by words stays (keptAfterBuild).
  const flowLive = new Set(final.g.tasks.keys()), habitLive = Array.isArray(habits.tasks) ? new Set(habits.tasks) : null
  const allTasks = await cypher('MATCH (t:Task) RETURN t.key AS key, t.kind AS kind, t.status AS status, t.pinned AS pinned')
  const allProcs = await cypher('MATCH (b:Process) RETURN b.key AS key, b.status AS status, b.tasks AS tasks')
  const { live, goneTasks, backTasks } = keptAfterBuild({ processes: allProcs, tasks: allTasks, mined: final.processes.map((b) => b.key), habitKeys: habits.keys, flowLive, habitLive })
  await cypher(`MATCH (b:Process) WHERE NOT b.key IN $live AND b.status <> 'gone' SET b.status='gone'`, { live }, { ...meta, validFrom: iso(now) })
  if (goneTasks.length) await cypher(`UNWIND $keys AS k MATCH (t:Task {key:k}) SET t.status='gone'`, { keys: goneTasks }, { ...meta, validFrom: iso(now) })
  if (backTasks.length) await cypher(`UNWIND $keys AS k MATCH (t:Task {key:k}) SET t.status='active'`, { keys: backTasks }, { ...meta, validFrom: iso(now) })
  const sources = sourceCounts(events)
  await cypher(`MERGE (m:Meta {key:'meta'}) SET m.built_at=$at, m.events=$events, m.cases=$cases, m.data_start=$ds, m.data_end=$de, m.sources=$sources,
                m.values=$values, m.backfilled=true`, {
    at: iso(now), events: events.length, cases: final.cases.length, ds: iso(final.g.first), de: iso(final.g.last), sources: JSON.stringify(sources),
    values: JSON.stringify({ halfLife: final.halfLife.halfLife, halfLifeStart: !!final.halfLife.start, halfLifeScores: final.halfLife.scores, tested: final.halfLife.tested }),
  })
  await say('지도를 다 그렸어요.')
  return { events: events.length, cases: final.cases.length, tasks: final.g.tasks.size, edges: final.g.edges.size, processes: final.processes.length, weeks, sources, merged,
    happenings: final.structure.events.length, roles: final.structure.roles.length, routines: habits.routines }
}

export { readGraph }

// Read side of process-gpt BPM: definitions, forms, instances, work items, artifacts.
import { holds } from './boards/permits.js'
import { q, ENGINE_TZ } from './supa.js'
import { statusSql } from './enums.js'
import { config } from '../config.js'
import { failures } from './stepRetry.js'
import { L } from './lang.js'
import { checkpointsOf } from './ontology/checkpoints.js'
import { labelOf } from './instanceName.js'

const T = () => config.tenantId
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Order a definition's nodes by walking sequences from the start event (BFS).
function orderSteps(def) {
  const acts = def.activities || []
  const gws = def.gateways || []
  const evs = def.events || []
  const seqs = def.sequences || []
  const node = new Map()
  for (const a of acts) node.set(a.id, { ...a, kind: a.type === 'userTask' && (!a.agentMode || a.agentMode === 'none') && !a.orchestration ? 'human' : 'agent' })
  for (const g of gws) node.set(g.id, { ...g, kind: 'gateway' })
  for (const e of evs) node.set(e.id, { ...e, kind: e.type === 'startEvent' ? 'start' : e.type === 'endEvent' ? 'end' : 'event' })
  const out = new Map()
  for (const s of seqs) (out.get(s.source) || out.set(s.source, []).get(s.source)).push(s.target)
  const start = evs.find((e) => e.type === 'startEvent')?.id || acts[0]?.id
  const seen = new Set()
  const order = []
  const queue = [start]
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id)) continue
    seen.add(id)
    if (node.has(id)) order.push(node.get(id))
    for (const n of out.get(id) || []) queue.push(n)
  }
  for (const n of node.values()) if (!seen.has(n.id)) order.push(n)
  return order
}

const formIdOf = (a) => (a?.tool || '').startsWith('formHandler:') ? a.tool.slice('formHandler:'.length) : null

export async function getForm(formId) {
  if (!formId) return null
  const [f] = await q('select id, html, fields_json from form_def where id=$1 and tenant_id=$2', [formId, T()])
  if (!f) return null
  // fields_json is a derived index; the form HTML is what process-gpt renders. Take missing
  // choice lists from the field tag's items='[...]' attribute.
  const fields = (f.fields_json || []).map((x) => {
    if (x.items || !/select|radio|checkbox|multiselect/.test(x.type || '')) return x
    const tagRe = new RegExp(`<[\\w-]+[^>]*\\bname=['"]${x.key}['"][^>]*>`)
    const tag = (f.html || '').match(tagRe)?.[0] || ''
    const raw = tag.match(/\bitems='([^']*)'/)?.[1] || tag.match(/\bitems="([^"]*)"/)?.[1]
    try { return raw ? { ...x, items: JSON.parse(raw.replace(/&quot;/g, '"')) } : x } catch { return x }
  })
  return { id: f.id, fields }
}

// A definition's description for people to read. Classic's BPMN → definition converter (process-gpt frontend utils/bpmnXmlToDefinition.js)
// always writes the placeholder 'process.description' into definition.description and the process's own words into shortDescription
// (text, or {text}) — shown as is, the board's cards read 「process.description」 (2026-12-25 PO recording). The placeholder is that
// converter's constant, not words to understand: it is passed over like an empty value.
export const DESCRIPTION_PLACEHOLDER = 'process.description'
export function describe(column, def = {}) {
  const own = (v) => { const t = typeof v === 'string' ? v : v && typeof v === 'object' && typeof v.text === 'string' ? v.text : ''; return t.trim() && t.trim() !== DESCRIPTION_PLACEHOLDER ? t.trim() : '' }
  return own(column) || own(def?.description) || own(def?.shortDescription) || ''
}

export async function listDefinitions(search) {
  const rows = await q(
    `select id, name, description, definition->'description' as ddesc, definition->'shortDescription' as dshort, saved_at
     from proc_def where tenant_id=$1 and not coalesce(isdeleted,false) and coalesce(type,'') <> 'dmn'
       and jsonb_array_length(coalesce(definition->'activities','[]'::jsonb)) > 0
       and ($2::text is null or name ilike '%'||$2||'%' or id ilike '%'||$2||'%' or coalesce(description,'') ilike '%'||$2||'%')
     order by saved_at desc nulls last limit 200`, [T(), search || null])
  return rows.map((r) => ({ id: r.id, name: r.name, description: describe(r.description, { description: r.ddesc, shortDescription: r.dshort }), saved_at: r.saved_at }))
}

const plainStart = async (first) => { const f = (await import('./firstStep.js')).plainForm(first); return f.fields.length ? f : null }
export async function getDefinition(id) {
  const [r] = await q('select id, name, description, definition from proc_def where id=$1 and tenant_id=$2', [id, T()])
  if (!r) return null
  const def = r.definition || {}
  // like the process-gpt frontend: activity.tool names the form, else form_def by (proc_def_id, activity_id)
  const byAct = Object.fromEntries((await q('select id, activity_id from form_def where proc_def_id=$1 and tenant_id=$2', [id, T()])).map((f) => [f.activity_id, f.id]))
  const steps = orderSteps(def).map((n) => ({
    id: n.id, name: n.name || n.id, role: n.role || '', kind: n.kind, description: n.description || '',
    // what the step asks of whoever does it (Classic's activity.instruction — the engine puts it in the work item's query beside the
    // description): the work screen's 「지시」
    instruction: typeof n.instruction === 'string' ? n.instruction : '', type: n.type || null,
    formId: formIdOf(n) || byAct[n.id] || null, agentMode: n.agentMode || null, orchestration: n.orchestration || null,
    skills: Array.isArray(n.skills) ? n.skills : [],
    // 체크포인트(완료 기준 — Classic's checkpoints, one list: lib/ontology/checkpoints.js) — every one to tick on the hand-in screen; a snapshot
    // of the company's process map made before the one list (lib/ontology/run.js contractOf) may carry done beside them: folded in. Its 레인
    // (lib/ontology/contracts.md)
    checkpoints: checkpointsOf(n), lane: n.lane || null,
    // what the step leaves (남길 것 — {name, format}): a format says the step's deliverable is a file (lib/boards/deliverable.js)
    outputs: Array.isArray(n.outputs) ? n.outputs : [],
    // a gateway's own list of the form fields its ways are read from (「<form id>.<field>」)
    ...(n.kind === 'gateway' ? { conditionData: Array.isArray(n.conditionData) ? n.conditionData.map(String) : [] } : {}),
  }))
  const first = steps.find((s) => s.kind === 'human' || s.kind === 'agent')
  return {
    id: r.id, name: r.name, description: describe(r.description, def),
    // the definition's instance name pattern (Classic's instanceNamePattern): completion's naming step follows it, and a name it makes
    // with the instance's id in it is not taken for a mechanical one (lib/instanceName.js)
    namePattern: typeof def.instanceNamePattern === 'string' && def.instanceNamePattern !== 'null' ? def.instanceNamePattern : '',
    roles: (def.roles || []).map((x) => x.name),
    steps,
    // the arrows between the steps (the work screen says what comes after a step that did not move on — lib/boards/workRules.js nextOf)
    // (id · properties: a split's expression, its default and priority — which way a choice takes, lib/stepUi/ways.js)
    flows: (def.sequences || []).map((x) => ({ id: x.id, name: typeof x.name === 'string' ? x.name : '', source: x.source, target: x.target, condition: typeof x.condition === 'string' ? x.condition : '', properties: x.properties || null })),
    firstActivity: first?.id || null,
    // (a first step no one drew a form for: the items it lists, else one text — what is written there is its output, change start-fills-first-step)
    startForm: first?.kind === 'human' ? await getForm(first.formId) || await plainStart(first) : null,
  }
}

// An agent step is only "running" while a worker holds it (polling/cli-agent claim it: consumer,
// lease, draft STARTED). A queued agent step or a step waiting on a person is not.
// compared as text: some databases' todo_status has no CANCELLED (an unknown enum literal fails the query)
const AGENT_RUNNING = `t.agent_orch is not null and t.status::text not in ('DONE','CANCELLED')
  and (t.draft_status::text = 'STARTED' or t.consumer is not null or t.lease_until > now())`
const agentRunning = (t) => !!t?.agent_orch && !['DONE', 'CANCELLED'].includes(t.status) &&
  (t.draft_status === 'STARTED' || !!t.consumer || (t.lease_until && new Date(t.lease_until) > new Date()))

// Who may see an instance: a tenant admin, a participant, or anyone holding one of its work items
// ($2 = email, $3 = user id — the same parameters listInstances already binds; the process board reads its cards with it too, lib/boards)
export const INVOLVED = `(exists (select 1 from users u where u.id::text = $3 and u.is_admin)
       or $3 = any(i.participants::text[])
       or exists (select 1 from todolist w where w.proc_inst_id = i.proc_inst_id
                  and (w.user_id like '%'||$2||'%' or w.user_id like '%'||$3||'%')))`

// A work item that is this person's to hand in now: reached, not handed in yet, theirs (the engine writes one id or address, or a comma
// list). An agent's step that finishes itself is not the person's to hand in, even when they are on it — a local CLI agent's step names
// its person: their desktop runs it, lib/localAgents. The instance page's 「내 입력이 필요해요」 and the process board's 「내 차례」 · batch
// (lib/boards) read it here.
export function isMyStep(t, me, reached) {
  return !!(t && reached && ['TODO', 'IN_PROGRESS', 'NEW'].includes(t.status) && !(t.agent_orch && String(t.agent_mode || '').toUpperCase() === 'COMPLETE') &&
    holds(me, t))
}

export async function canSeeInstance(instId, me) {
  const [hit] = await q(`select 1 from bpm_proc_inst i where i.proc_inst_id=$1 and i.tenant_id=$4 and ${INVOLVED}`,
    [instId, me.email || '(no-email)', String(me.id), T()])
  return !!hit
}

// A work item's words, its drafts and its activity are read by whoever may see its case (change process-board-case-flow D14): a participant,
// anyone with a step of the case, an administrator — an item outside any case, by the person it is for or an administrator.
// → {id, proc_inst_id, user_id, …} | throws 404 (no such item in this company) · 403
export async function readableTodo(todoId, me) {
  const id = String(todoId || '')
  const [t] = !UUID.test(id) ? [] : await q(`select id::text as id, proc_inst_id, user_id, activity_name, ${statusSql()} as status, agent_orch, agent_mode::text as agent_mode, draft_status::text as draft_status, consumer, lease_until, start_date, updated_at
                       from todolist where id=$1 and tenant_id=$2`, [id, T()])
  if (!t) throw Object.assign(new Error(L('할 일을 찾지 못했어요.', 'The work item was not found.')), { status: 404, code: 'not_found' })
  const may = t.proc_inst_id ? await canSeeInstance(t.proc_inst_id, me) : holds(me, t) || await (await import('./team.js')).isAdmin(me)
  if (!may) throw Object.assign(new Error(L('이 할 일을 볼 권한이 없어요.', "You can't see this work item.")), { status: 403, code: 'forbidden' })
  return t
}

// display_name: what a screen shows for the case (lib/instanceName.js — its own name once it has a meaningful one, else 「<process> · <start>」)
export async function listInstances({ userEmail, userId, status, limit = 30 }) {
  const rows = await q(
    `select i.proc_inst_id, i.proc_inst_name, i.proc_def_id, i.status, i.current_activity_ids, i.start_date, i.end_date, i.updated_at,
            d.name as def_name, nullif(d.definition->>'instanceNamePattern', 'null') as name_pattern,
            -- a case of the company's process map (lib/ontology): its case, its engine (map: 지도에서 바로 — no definition) and who started it
            oc.id as case_id, oc.engine, oc.bundle as case_proc, (select coalesce(nullif(u.username,''), u.email) from users u where u.id = oc.started_by and u.tenant_id = i.tenant_id) as starter_name,
            exists (select 1 from todolist t where t.proc_inst_id=i.proc_inst_id
                    and (t.status = 'IN_PROGRESS' or (t.status in ('TODO','NEW') and t.activity_id = any(i.current_activity_ids)))
                    and (t.user_id like '%'||$2||'%' or t.user_id like '%'||$3||'%')) as needs_me,
            exists (select 1 from todolist t where t.proc_inst_id=i.proc_inst_id and ${AGENT_RUNNING}) as agent_running,
            exists (select 1 from todolist t where t.proc_inst_id=i.proc_inst_id and t.agent_orch is null
                    and (t.status = 'IN_PROGRESS' or (t.status in ('TODO','NEW') and t.activity_id = any(i.current_activity_ids)))) as human_waiting,
            exists (select 1 from todolist t where t.proc_inst_id=i.proc_inst_id and t.agent_orch is not null
                    and t.status = 'IN_PROGRESS' and t.draft_status::text = 'FAILED') as agent_failed
     from bpm_proc_inst i left join proc_def d on d.id=i.proc_def_id and d.tenant_id=i.tenant_id
     left join lateral (select c.id::text as id, c.engine, c.bundle, c.started_by from pro_po_cases c where c.tenant_id = i.tenant_id and i.proc_inst_id = any(c.instances) limit 1) oc on true
     where i.tenant_id=$1 and not coalesce(i.is_deleted,false) and ($4::text is null or i.status::text=$4)
       and ${INVOLVED}
     order by coalesce(i.updated_at, i.start_date at time zone '${ENGINE_TZ}') desc nulls last limit $5`,
    [T(), userEmail, userId, status || null, limit])
  return rows.map(({ name_pattern, ...r }) => ({ ...r, display_name: labelOf(r, { name: r.def_name || '', namePattern: name_pattern || '' }) }))
}

// Everything needed to draw one instance: definition steps with live status, work items, outputs.
export async function getInstance(instId, me) {
  const [inst] = await q('select * from bpm_proc_inst where proc_inst_id=$1 and tenant_id=$2', [instId, T()])
  if (!inst) return null
  // a case run from the company's process map has no definition: its steps are its work items as the case's flowchart reads them, and
  // the page draws that flowchart (the case's BPMN) in place of a definition's — mapCase says which case (lib/ontology/mapengine.js)
  const M = await import('./ontology/mapengine.js')
  if (M.isMapInst(instId)) {
    const v = await M.instanceView(inst, me)
    const artifacts = []
    for (const t of v.todos) if (t.output && ['DONE', 'SUBMITTED', 'PENDING'].includes(t.status)) artifacts.push(...flattenOutput(t))
    return { ...v, artifacts }
  }
  const def = await getDefinition(inst.proc_def_id)
  const todos = await q(
    // an agent's name as this tenant knows it: the same agent id can be in several tenants (the mining
    // agents are), and the engine wrote whichever row it found first (Korean names in English tenants)
    // (status: a work item a move cancelled on a database without CANCELLED is DONE with Lite's mark — read back as CANCELLED, lib/enums.js)
    `select id, activity_id, activity_name, ${statusSql('t.')} as status, user_id,
            coalesce((select u.username from users u where u.is_agent and u.id::text = t.user_id and u.tenant_id = t.tenant_id), username) as username,
            start_date, end_date, updated_at, output, draft,
            output_url, agent_mode, agent_orch, log, description, draft_status::text as draft_status, consumer, lease_until
     from todolist t where proc_inst_id=$1 order by coalesce(start_date, updated_at at time zone '${ENGINE_TZ}') asc`, [instId])
  const byAct = new Map()
  for (const t of todos) byAct.set(t.activity_id, t) // latest wins
  const current = new Set(inst.current_activity_ids || [])
  const steps = (def?.steps || []).map((s) => {
    const t = byAct.get(s.id)
    let state = 'pending'
    // process-gpt pre-creates the next work item as TODO ("New"); it is only underway once
    // IN_PROGRESS/SUBMITTED/PENDING or listed in current_activity_ids
    const reached = current.has(s.id) || ['IN_PROGRESS', 'SUBMITTED', 'PENDING'].includes(t?.status)
    if (t) state = t.status === 'DONE' ? 'done' : t.status === 'CANCELLED' ? 'cancelled' : reached ? 'active' : 'pending'
    else if (current.has(s.id)) state = 'active'
    if (s.kind === 'start') state = 'done'
    if (s.kind === 'end') state = inst.status === 'COMPLETED' ? 'done' : 'pending'
    const mine = isMyStep(t, me, reached)
    return { ...s, state, todoId: t?.id || null, todoStatus: t?.status || null, mine: !!mine, assignee: t?.username || t?.user_id || null,
      running: state === 'active' && agentRunning(t),
      // an agent step that stopped on an error (lib/stepRetry.js): shown with 「다시 시도」
      failed: !!t?.agent_orch && t.status === 'IN_PROGRESS' && t.draft_status === 'FAILED' }
  })
  const fail = await failures(steps.filter((s) => s.failed).map((s) => s.todoId)).catch(() => ({}))
  for (const s of steps) if (s.failed) s.failure = fail[s.todoId] || null
  // gateways have no work item: done once anything after them is done
  steps.forEach((s, i) => { if (s.kind === 'gateway' && steps.slice(i + 1).some((n) => n.state === 'done')) s.state = 'done' })
  // a finished instance did not take the other branches
  if (inst.status === 'COMPLETED') for (const s of steps) if (s.state !== 'done') s.state = 'skipped'
  const artifacts = []
  const labels = {}
  // (the steps' forms read at once — one after another they held the page's first paint by a query per step: 2026-12-25 PO recording,
  // the instance page blank for 3 · 4 seconds)
  const forms = await Promise.all((def?.steps || []).map((s) => getForm(s.formId).catch(() => null)))
  for (const f of forms) for (const x of f?.fields || []) labels[x.key] = x.text
  for (const t of todos) {
    if (!t.output || t.status !== 'DONE' && t.status !== 'SUBMITTED' && t.status !== 'PENDING') continue
    artifacts.push(...flattenOutput(t).map((a) => ({ ...a, label: a.field ? labels[a.field] : undefined })))
  }
  // each step's form (step id → {id, fields}) — the work screen's tabs show an earlier step's output with its field names (lib/boards/work.js)
  const stepForms = Object.fromEntries((def?.steps || []).map((s, i) => [s.id, forms[i] ? { id: forms[i].id, fields: forms[i].fields || [] } : null]))
  return { inst: { ...inst, display_name: labelOf(inst, def) }, def, steps, todos, artifacts, forms: stepForms }
}

// A file's name from its link: the last path part when it names a file (…/견적서.xlsx), else the fallback —
// process-gpt keeps each step's result document in Google Docs (…/document/d/<id>/edit?usp=drivesdk),
// whose last part would show as "edit?usp=drivesdk&ouid=…" on the reviewer's card
export function urlName(url, fallback) {
  try {
    const seg = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || '')
    return /\.[a-z0-9]{2,5}$/i.test(seg) ? seg : fallback
  } catch { return fallback }
}

// todolist.output is {formId: {field: value}} (sometimes flat). Pull out documents and files.
function flattenOutput(t) {
  const out = []
  const all = t.output && typeof t.output === 'object' ? t.output : {}
  // cli-agent adds run metadata beside the form values; the worktree branch is a result of its own
  const { worktree, media: _m, cliagents_session_id: _s, replay_limited: _r, ...rest } = all
  // an agent's raw answer rides beside the form it filled; the form is the result to show
  const hasForm = Object.values(rest).some((v) => v && typeof v === 'object' && !Array.isArray(v))
  const { text: _t, ...formsOnly } = rest
  const forms = hasForm ? formsOnly : rest
  const groups = Object.values(forms).every((v) => v && typeof v === 'object' && !Array.isArray(v)) ? forms : { _: forms }
  for (const [formId, vals] of Object.entries(groups)) {
    for (const [k, v] of Object.entries(vals || {})) {
      if (v && typeof v === 'object' && v.url) out.push({ kind: 'file', name: v.name || k, url: v.url, activity: t.activity_name, todoId: t.id })
      else if (typeof v === 'string' && v.length > 280) out.push({ kind: 'doc', field: k, text: v, activity: t.activity_name, todoId: t.id, formId })
    }
  }
  if (t.output_url) out.push({ kind: 'file', name: urlName(t.output_url, L(`${t.activity_name} 결과 문서`, `${t.activity_name} result document`)), url: t.output_url, activity: t.activity_name, todoId: t.id })
  if (worktree?.commit) out.push({ kind: 'branch', ...worktree, activity: t.activity_name, todoId: t.id })
  // media a CLI agent left in its run workspace (demo video and the like), served through cli-agent
  for (const m of all.media || []) {
    // the finished video, not the silent screen capture or per-scene clips it was built from
    const top = m.path.split('/').slice(-2, -1)[0] === '.pgpt-demo'
    const kind = top && /\.(mp4|webm)$/i.test(m.name) && !/^screen\./.test(m.name) ? 'video' : null
    if (kind) out.push({ kind, name: m.name, runId: m.run_id, path: m.path, activity: t.activity_name, todoId: t.id })
  }
  return out
}

export async function myTodos(me) {
  const rows = await q(
    `select t.id, t.proc_inst_id, t.proc_def_id, t.activity_id, t.activity_name, t.status, t.start_date, t.due_date, t.description,
            i.proc_inst_name, i.start_date as inst_start, d.name as def_name, nullif(d.definition->>'instanceNamePattern', 'null') as name_pattern
     from todolist t left join bpm_proc_inst i on i.proc_inst_id=t.proc_inst_id
     left join proc_def d on d.id=t.proc_def_id and d.tenant_id=t.tenant_id
     where t.tenant_id=$1
       and (t.status = 'IN_PROGRESS' or (t.status in ('TODO','NEW') and t.activity_id = any(i.current_activity_ids)))
       -- an agent's step is not anyone's to do — except a draft step: the agent writes the draft, the person hands it in
       and (coalesce(t.agent_orch,'') = '' or upper(coalesce(t.agent_mode::text,'')) = 'DRAFT')
       and (t.user_id like '%'||$2||'%' or t.user_id like '%'||$3||'%')
     order by t.start_date desc nulls last limit 20`, [T(), me.email, me.id])
  // a map process's step still waiting for its owner's 「진행」(lib/ontology/runmode.js) is not on anyone's list yet
  const held = await import('./ontology/runmode.js').then((m) => m.heldTodos(rows.map((t) => t.id))).catch(() => new Set())
  const named = rows.map(({ inst_start, name_pattern, ...t }) => ({ ...t, display_name: labelOf({ proc_inst_name: t.proc_inst_name, proc_inst_id: t.proc_inst_id, proc_def_id: t.proc_def_id, start_date: inst_start }, { name: t.def_name || '', namePattern: name_pattern || '' }) }))
  return held.size ? named.filter((t) => !held.has(String(t.id))) : named
}

// ui: with the step's input screen (lib/stepUi — may start making it). A map step's by default (its chat card), a definition's when asked:
// 'card' — a step without a form of its own · 'work' — any step (the work screen draws its buttons)
// me: who looks (a screen's buttons they may not press are named beside it — lib/boards/wayRoles.js)
export async function getTodo(todoId, { ui = null, me = null } = {}) {
  const [t] = await q('select * from todolist where id=$1', [todoId])
  if (!t) return null
  const [inst] = await q('select proc_inst_id, proc_inst_name, proc_def_id, start_date from bpm_proc_inst where proc_inst_id=$1', [t.proc_inst_id])
  // a step of a case run from the company's process map (no process definition): its activity and form come from the map's task; its
  // instance has a row like any other (the name below)
  const M = await import('./ontology/mapengine.js')
  if (!t.proc_def_id && M.isMapInst(t.proc_inst_id)) return { ...(await M.todoView(t, { ui: ui !== false, me })), ...(inst?.proc_inst_name ? { instName: inst.proc_inst_name } : {}) }
  const def = await getDefinition(t.proc_def_id)
  const step = def?.steps.find((s) => s.id === t.activity_id)
  const form = await getForm(step?.formId)
  const vals = t.draft || t.output || {}
  const values = form ? (vals[form.id] || vals) : vals.defaultform || vals[step?.formId] || {}
  const screen = ui ? await import('./stepUi/index.js').then((U) => U.viewFor(t, { forms: ui !== false, values, me })).catch((e) => { console.warn('[step-ui] view', e.message); return {} }) : {}
  // (its form as this person fills it: a field that points to a row of the company's tables is picked — lib/stepUi/refs.js)
  const RF = me && form && !['DONE', 'SUBMITTED', 'CANCELLED'].includes(String(t.status)) ? await import('./stepUi/refs.js') : null
  return { todo: t, step, form: RF ? RF.withRefs(form, await RF.refsOf(me, t)) : form, instName: inst ? labelOf(inst, def) : def?.name, values, ...screen }
}

// Same lookup order as the process-gpt frontend's getRawDefinition({type:'bpmn'}):
// latest proc_def_version snapshot, then proc_def.bpmn.
export async function getBpmn(defId) {
  // the newest saved version: by when it was saved — version is text, and '9.0' sorts after '10.0'
  const [v] = await q(`select snapshot from proc_def_version where proc_def_id=$1 and tenant_id=$2 and coalesce(snapshot,'') <> ''
                       order by "timeStamp" desc nulls last limit 1`, [defId, T()]).catch(() => [])
  if (v?.snapshot) return v.snapshot
  const [d] = await q('select bpmn from proc_def where id=$1 and tenant_id=$2', [defId, T()])
  return d?.bpmn || null
}

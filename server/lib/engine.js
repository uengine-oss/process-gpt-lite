// Write side of process-gpt BPM. Both starting an instance and submitting a work item go
// through completion's POST /complete; the polling service then advances the instance and
// deepagents picks up agent steps (status IN_PROGRESS).
import crypto from 'node:crypto'
import { config } from '../config.js'
import { pool, q } from './supa.js'
import { emit } from './bus.js'
import { updateMessage } from './store.js'
import { getDefinition, getTodo } from './processes.js'
import { roleMap, roleKey } from './team.js'
import { L, lang } from './lang.js'
import { labelOf, retitleThreads } from './instanceName.js'

// The instance's name is not made here: process-gpt's completion names it — one naming step (polling_service/semantic_naming.py), from the
// first hand-in, in the language it is given at the start (name_language: the person's language, so the English edition gets English
// names). Until it has, the instance carries the definition's name as a placeholder and screens show 「<process> · <start time>」
// (lib/instanceName.js labelOf). (Before change instance-name-ai, English mode rewrote a Korean name here by a Hangul regex into
// 「<process> · <the first short form value>」 — gone: no rule decides what a name means.)

async function complete(input, { ms = null } = {}) {
  const res = await fetch(`${config.completionUrl}/complete`, {
    method: 'POST',
    // completion takes the tenant from the first label of X-Forwarded-Host, not from input.tenant_id
    // (process-gpt main.py; a host with 'localhost' in it is the localhost tenant)
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-Host': `${config.tenantId}.process-gpt.local` },
    body: JSON.stringify({ input: { ...input, tenant_id: config.tenantId } }),
    ...(ms ? { signal: AbortSignal.timeout(ms) } : {}),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`completion ${res.status}: ${text.slice(0, 200)}`)
  try { return JSON.parse(text) } catch { return { raw: text } }
}

// roles: role name → user id chosen for this instance (a case of the company's process map — lib/ontology/bindings.js); wins over the team's
// activity: the activity handed in with the start when it is not the definition's first (a case of the map — its first step, its values already looked
// at: lib/firstStep.js) · check: what the model said of the first step's completion criteria (lib/stepCheck.js)
// unattended: nobody is at the start form to pick a row (a schedule, a mail) — a name the values hold stays as written (stepUi/refs.js unattendedStart)
export async function startProcess({ me, defId, values, messageId, roles: picked = null, unattended = false, activity = null, check = null }) {
  const [row] = await q('select definition from proc_def where id=$1 and tenant_id=$2', [defId, config.tenantId])
  if (!row) throw new Error('process not found')
  const def = await getDefinition(defId)
  const first = def.steps.find((s) => (activity ? s.id === activity : s.kind === 'human' || s.kind === 'agent'))
  if (!first) throw new Error('process has no activities')
  const formId = first.formId || 'defaultform'
  const RF = await import('./stepUi/refs.js')
  if (!activity) {
    const FS = await import('./firstStep.js'), SC = await import('./stepCheck.js')
    const { checkpointCheck: _, ...said } = values || {} // (said by this server only — below)
    values = said
    if (def.startForm?.plain) values = FS.plainValues(first, values || {})
    values = await (unattended ? RF.unattendedStart : RF.checkedStart)(me, def, values || {})
    values = SC.withCheck(values, SC.opened(check, { at: FS.startAt(def.id, first.id), values, fields: FS.defFields(def) }), first.checkpoints)
  }

  // Human roles go to the teammate assigned to them (Settings → 팀·역할); a role nobody holds
  // goes to whoever started the process — the person who set the work up owns it by default.
  // process-gpt's todolist trigger then notifies exactly that person when their step comes up.
  const roles = JSON.parse(JSON.stringify(row.definition.roles || []))
  const assigned = await roleMap(defId)
  // a role whose endpoint is an agent keeps it; a person written into the definition (often the
  // modeller's own account, e.g. demo@localhost) is not a team assignment and does not count
  const ids = roles.flatMap((x) => [].concat(x.endpoint || [])).map(String).filter(Boolean)
  const agents = new Set(ids.length ? (await q('select id::text from users where is_agent and id::text = any($1)', [ids])).map((r) => r.id) : [])
  for (const x of roles) {
    const eps = [].concat(x.endpoint || []).map(String).filter(Boolean)
    if (eps.length && eps.every((e) => agents.has(e))) continue // agents keep their own endpoint
    const mine = picked ? Object.entries(picked).find(([k]) => roleKey(k) === roleKey(x.name))?.[1] : null
    const who = mine || assigned[roleKey(x.name)] || me.id
    x.endpoint = [who]; x.default = [who]
  }

  const instId = `${defId.toLowerCase()}.${crypto.randomUUID()}`
  await complete({
    process_definition_id: defId.toLowerCase(),
    process_instance_id: instId,
    chat_room_id: instId,
    activity_id: first.id,
    answer: '',
    form_values: { [formId]: values || {} },
    role_mappings: roles,
    version_tag: 'major',
    version: null,
    source_list: [],
    email: me.email,
    // the language completion's naming step names this instance in (process-gpt keeps it with the instance — variables_data __name_language)
    name_language: lang(),
  })
  const [inst] = await q('select proc_inst_id, proc_inst_name, proc_def_id, start_date from bpm_proc_inst where proc_inst_id=$1', [instId])
  const instName = labelOf(inst || { proc_inst_id: instId, proc_def_id: defId }, def)
  if (messageId) await updateMessage(me.id, messageId, { state: 'started', instId, instName })
  emit(me.id, 'process', { instId, type: 'started' })
  watchInstance(me, instId)
  return { instId, instName }
}

// Every hand-in of a work item comes through here — the work screen, a chat card, a Home card's choice, the board's batch, a purchase brief —
// and is taken only from the person the step is for (change process-board-case-flow D14). What the engine hands in by itself says so:
//   behalf: {by: 'step-rule', person: the id it acts for, why} — a step rule that skips a step (ontology/steprule.js skipStep) acts for whoever
//   skipped it or the case's owner. No person decides there, so a split's decision is not asked.
export async function submitTodo({ me, todoId, values, messageId, a2ui = null, decision = null, behalf = null, check = null }) {
  const d = await getTodo(todoId, { ui: false })
  if (!d) throw Object.assign(new Error(L('할 일을 찾지 못했어요.', 'The work item was not found.')), { status: 404, code: 'not_found' })
  const t = d.todo
  await assertMaySubmit(me, d, behalf)
  const UI = await import('./stepUi/index.js')
  const WY = await import('./stepUi/ways.js')
  // a case of the company's process map run from the map itself (no process definition — lib/ontology/mapengine.js): the step is
  // handed in there and the map says what comes next
  const M = await import('./ontology/mapengine.js')
  const map = M.isMapInst(t.proc_inst_id)
  // what the step's screen stands on now: its ways (the map reads them once more where it takes one), its form, the file it leaves. Through the step's input screen the action is
  // read against that screen — only its keys, checked, with the text the next steps read; without it the values go as they come
  const ctx = UI.eligible(t) ? await UI.contextOf(t, { me }) : null
  if (ctx && !behalf) (await import('./stepUi/refs.js')).unchecked(ctx.refsFailed, values)
  const via = a2ui ? await UI.handIn({ me, todo: t, ctx: ctx || {}, values, a2ui, reason: decision?.reason || '' }) : null
  const { assertWay } = await import('./boards/wayRoles.js')
  const formId = ctx?.formId || d.form?.id || d.step?.formId || 'defaultform'
  let out = via?.values || values || {}
  // what the model said of the completion criteria, as this server said it of these very words (lib/stepCheck.js) — never as the page tells it
  const SC = await import('./stepCheck.js')
  if (!behalf && ctx) { const { checkpointCheck: _, ...rest } = out; out = SC.withCheck(rest, SC.opened(check, { at: `todo:${t.id}`, values: UI.withFile(t, ctx, rest, me), fields: UI.fieldsOf(ctx) }), UI.criteriaOf(ctx)) }
  // (picked fields handed in without the screen: looked at the same way — an agent's own hand-in goes as it is, what fits nowhere is asked about in the company's data)
  if (!via && ctx && !behalf) out = await (await import('./stepUi/refs.js')).checked(me, ctx.refs, out)
  if (map) {
    // a way pressed on the screen, or named by the caller — checked against the map again where it is taken (submitPerson)
    if (!behalf && ctx?.failed) throw Object.assign(new Error(L('갈래를 읽지 못했어요 — 잠시 뒤 다시 내 주세요.', "The ways out couldn't be read — hand it in again in a moment.")), { status: 503, code: 'ways' })
    const way = via?.way.to ? { to: via.way.to, reason: decision?.reason || '' } : decision
    // (a split: the way is said — never left to the map — as on a case Process GPT's engine runs)
    if (!behalf && ctx?.W.source === 'map' && !way?.to) WY.takeWay(ctx.W, {})
    // (a way narrowed to a role is its people's only — asked of the way named, or that one be named)
    if (!behalf && ctx?.W) await assertWay(me, t, ctx.W.ways, way?.to ? ctx.W.ways.find((w) => w.to === way.to) || { event: null } : null)
    await M.submitPerson({ me, todo: t, payload: { [formId]: ctx ? UI.withFile(t, ctx, out, behalf ? null : me) : out }, decision: way })
    if (messageId) await updateMessage(me.id, messageId, { state: 'submitted' })
    emit(me.id, 'process', { instId: t.proc_inst_id, type: 'submitted' })
    return { ok: true }
  }
  const W = ctx?.W
  let rejected = null
  if (W?.source === 'form') {
    // Process GPT's engine reads the choice from the form's own field. A snapshot's decision (「진행」 · 「거부」 — run.js contractOf) must be there and
    // one of its ways: with none its split would quietly take the default
    if (decision?.to && !W.pair) throw refuseWay()
    const named = decision?.to ? W.ways.find((w) => w.to === decision.to || w.toName === decision.to || (decision.to === '__end__' && ['reject', 'finish'].includes(w.kind))) : null
    if (decision?.to && !named) { if (W.pair) WY.takeWay(W, { event: '' }); throw refuseWay() }
    const picked = via?.way || (named ? WY.takeWay(W, { event: named.event, reason: decision.reason }) : W.pair && !behalf ? WY.takeWay(W, { value: out[W.field], reason: decision?.reason || out[WY.DECISION_WHY] }) : null)
    // (a choice of its form is one it has now, handed in without the screen too)
    if (!behalf && !picked && String(out[W.field] ?? '')) WY.takeWay(W, { value: out[W.field] })
    if (!behalf) await assertWay(me, t, W.ways, picked || W.ways.find((w) => w.value !== undefined && w.value === String(out[W.field] ?? '')) || null)
    if (W.pair && picked?.kind === 'reject') rejected = picked.reason || ''
    if (picked) out = { ...out, [W.field]: picked.value, ...(W.pair && picked.reason ? { [WY.DECISION_WHY]: picked.reason } : {}) }
  } else if (decision?.to) throw refuseWay()
  const handing = ctx ? UI.withFile(t, ctx, out, behalf ? null : me) : out
  await handOnce(t, () => complete({
    answer: '',
    form_values: { [formId]: handing },
    process_instance_id: t.proc_inst_id,
    process_definition_id: t.proc_def_id,
    activity_id: t.activity_id,
    chat_room_id: t.proc_inst_id,
    task_id: t.id,
    version_tag: t.version_tag || 'major',
    version: t.version || null,
    email: me.email,
  }, { ms: HAND_IN_MS }))
  // (a 「거부」 on a case the company's map runs through this engine is kept as on one it runs itself: the case's history and the decision ledger)
  if (rejected !== null) await (await import('./ontology/run.js')).keepRejected(me, t, rejected).catch((e) => console.warn('[process] rejected', e.message))
  if (messageId) await updateMessage(me.id, messageId, { state: 'submitted' })
  emit(me.id, 'process', { instId: t.proc_inst_id, type: 'submitted' })
  watchInstance(me, t.proc_inst_id)
  return { ok: true }
}
// A work item goes to the engine once, whichever server and screen it is handed in from: under a lock of its own (let go when this ends, or when the
// server does), its state read once more there — the engine marks it SUBMITTED before it answers, so the one that comes after finds it over.
const HAND_IN_MS = 60_000 // (the engine only takes it down before it answers; the lock's connection is not held longer than this)
async function handOnce(t, hand) {
  const over = (m) => Object.assign(new Error(m), { status: 409, code: 'closed' })
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [l] } = await c.query('select pg_try_advisory_xact_lock(hashtext($1)) as ok', [`pgl-hand-in:${t.id}`])
    if (!l.ok) throw over(L('이 단계를 다른 화면에서 지금 내고 있어요 — 화면을 다시 읽어 주세요.', 'This step is being handed in from another screen — read the screen again.'))
    const { rows: [now] } = await c.query('select status::text as status from todolist where id::text=$1', [String(t.id)])
    if (!now || ['DONE', 'SUBMITTED', 'CANCELLED'].includes(now.status)) throw over(L('이미 닫힌 단계예요.', 'This step is already over.'))
    return await hand()
  } finally {
    await c.query('rollback').catch(() => {})
    c.release()
  }
}
// (Process GPT's engine takes no chosen way of its own: it reads the split's conditions against the values — a way it can't be told is refused, not dropped)
const refuseWay = () => Object.assign(new Error(L('이 프로세스의 갈림길은 낸 값으로 정해져요 — 길을 따로 고를 수 없어요.', "This process's split is decided by the values handed in — a way can't be chosen here.")), { status: 400, code: 'no_way' })

// Who may hand a work item in: the step's own person — or the engine, naming whom it acts for (behalf) — and not on a discarded case (change
// process-board-first-workitem-view: its open steps were cancelled; the engine is not given them again), nor a step already over
const ACTORS = ['step-rule']
async function assertMaySubmit(me, d, behalf) {
  const todo = d.todo
  const [i] = await q('select coalesce(is_deleted,false) as gone from bpm_proc_inst where proc_inst_id=$1 and tenant_id=$2', [todo.proc_inst_id, config.tenantId])
  if (i?.gone) throw Object.assign(new Error(L('버린 건이에요 — 낼 수 없어요.', 'This case was discarded — it cannot be handed in.')), { status: 409, code: 'discarded' })
  if (behalf) {
    if (!ACTORS.includes(behalf.by) || !behalf.person) throw new Error('submitTodo: behalf needs {by, person}')
    return
  }
  ;(await import('./stepUi/index.js')).assertAssignee(me, todo)
  if (['DONE', 'SUBMITTED', 'CANCELLED'].includes(String(todo.status))) throw Object.assign(new Error(L('이미 닫힌 단계예요.', 'This step is already over.')), { status: 409, code: 'closed' })
  // (its document is being written — by Lite, or by the step's agent: it would close without it. The same reading as the screen's — deliverable.js)
  if ((await import('./boards/deliverable.js')).docOfTodo(d)?.state === 'drafting') throw Object.assign(new Error(L('에이전트가 이 단계의 문서를 쓰는 중이에요 — 다 쓰면 낼 수 있어요.', "The agent is writing this step's document — hand it in when it is done.")), { status: 409, code: 'drafting' })
}
// Before a step is handed in: does what it holds meet its completion criteria (change start-fills-first-step D4)? Read as the hand-in would take it —
// the same screen, the same file → {met, unmet, notes, seal} | {failed} | null (it has none)
export async function checkTodo({ me, todoId, values, a2ui = null }) {
  const d = await getTodo(todoId, { ui: false })
  if (!d) throw Object.assign(new Error(L('할 일을 찾지 못했어요.', 'The work item was not found.')), { status: 404, code: 'not_found' })
  await assertMaySubmit(me, d, null)
  const t = d.todo, UI = await import('./stepUi/index.js'), SC = await import('./stepCheck.js')
  const ctx = UI.eligible(t) ? await UI.contextOf(t, { me }) : null
  const criteria = ctx ? UI.criteriaOf(ctx) : d.step?.checkpoints || []
  if (!criteria.length) return null
  const { checkpointCheck: _, ...out } = a2ui ? (await UI.handIn({ me, todo: t, ctx: ctx || {}, values, a2ui, reason: '' })).values : values || {}
  return SC.checkOf({ at: `todo:${t.id}`, checkpoints: criteria, values: ctx ? UI.withFile(t, ctx, out, me) : out, fields: ctx ? UI.fieldsOf(ctx) : [], read: !!ctx })
}
export async function assertCanSubmit(me, todoId) {
  const d = await getTodo(todoId, { ui: false })
  if (!d) throw Object.assign(new Error(L('할 일을 찾지 못했어요.', 'The work item was not found.')), { status: 404, code: 'not_found' })
  await assertMaySubmit(me, d, null)
}

// 「다시 진행」 on the work screen (lib/boards/work.js resend — change process-board-first-workitem-view): a step handed in (DONE · SUBMITTED)
// whose case did not move on is handed in again with the values it was handed in with, through completion like any hand-in — completion
// marks the work item SUBMITTED again and the engine takes the case on from that step (process-gpt completion submit_workitem with task_id).
// A case of the company's process map is not handed in again here (its page has its own controls).
export async function resubmitTodo({ me, todoId }) {
  const d = await getTodo(todoId)
  if (!d) throw new Error('work item not found')
  const t = d.todo
  const M = await import('./ontology/mapengine.js')
  // (and one the map runs through a snapshot definition it made — onto_…: moved · rewound from the map's page, not handed in again here)
  const { isMapSnapshot } = await import('./ontology/classic.js')
  if (M.isMapInst(t.proc_inst_id) || isMapSnapshot(t.proc_def_id)) throw Object.assign(new Error('a case of the process map moves on from its own page'), { status: 409, code: 'map' })
  const formId = d.form?.id || d.step?.formId || 'defaultform'
  const out = t.output && typeof t.output === 'object' ? t.output : {}
  const values = out[formId] && typeof out[formId] === 'object' ? out[formId] : out
  await complete({
    answer: '',
    form_values: { [formId]: values || {} },
    process_instance_id: t.proc_inst_id,
    process_definition_id: t.proc_def_id,
    activity_id: t.activity_id,
    chat_room_id: t.proc_inst_id,
    task_id: t.id,
    version_tag: t.version_tag || 'major',
    version: t.version || null,
    email: me.email,
  })
  emit(me.id, 'process', { instId: t.proc_inst_id, type: 'submitted' })
  watchInstance(me, t.proc_inst_id)
  return { ok: true }
}

// an instance's row with its definition's name and name pattern — what lib/instanceName.js labelOf shows for it
const instRow = (instId) => q(`select i.proc_inst_id, i.proc_inst_name, i.proc_def_id, i.start_date, d.name as def_name,
                                      nullif(d.definition->>'instanceNamePattern', 'null') as name_pattern
                                from bpm_proc_inst i left join proc_def d on d.id=i.proc_def_id and d.tenant_id=i.tenant_id where i.proc_inst_id=$1`, [instId])

// Where an instance lives for a person: its page (/routines/<instId>, 루틴) and one conversation there (the
// instance page's, routes/process.js GET /instances/:id) — what started it (a mail, a schedule) and talk
// about it stay in that context. A step of mine is announced by the Home card process-gpt's todolist
// trigger makes (lib/notify.js), which opens that page; nothing is added to the main chat (2026-11-18:
// "전체 대화 목록에 어펜드되기보다는 해당 인스턴스 쪽에서 열리는 게 맞다").
export async function instanceThread(userId, instId, title = null) {
  let [t] = await q('select id from pro_threads where user_id=$1 and ref=$2 order by created_at limit 1', [userId, instId])
  if (!t) {
    const [i] = await instRow(instId)
    ;[t] = await q(`insert into pro_threads(user_id,kind,title,ref) values ($1,'process',$2,$3) returning id`, [userId, title || labelOf(i || { proc_inst_id: instId }), instId])
  }
  return t.id
}

// A Home card that opens the instance page (started from a mail or a schedule, finished): the same
// notifications table, so process-gpt's bell and phone push carry it too.
export async function notifyInstance(userId, instId, { type, title, text }) {
  const { notifyUser } = await import('./notify.js')
  await notifyUser(userId, { type, title, text: text || '', url: `/routines/${instId}` })
}

// Follow an instance while it runs: push changes to the client and surface new work
// items assigned to the user (hark-style "needs your input", announceStep).
const watching = new Map()
export function watchInstance(me, instId) {
  if (watching.has(instId)) return
  let last = ''
  let lastName = null
  let idle = 0
  const tick = async () => {
    try {
      const [i] = await q('select status, current_activity_ids, proc_inst_name, updated_at from bpm_proc_inst where proc_inst_id=$1', [instId])
      const todos = await q(`select id, activity_id, activity_name, status, draft_status, user_id, agent_orch, updated_at from todolist where proc_inst_id=$1`, [instId])
      // (the name too: completion's naming step names the case from its first hand-in — an open board · page shows the new name, and the
      // case's rooms titled with a stand-in take it: lib/instanceName.js retitleThreads)
      const sig = JSON.stringify([i?.status, i?.current_activity_ids, i?.proc_inst_name, todos.map((t) => [t.id, t.status, t.draft_status])])
      if (sig !== last) {
        last = sig
        idle = 0
        if (lastName !== null && i && i.proc_inst_name !== lastName) {
          const [n] = await instRow(instId)
          if (n) await retitleThreads(n).catch((e) => console.warn('[watch] rooms', e.message))
        }
        lastName = i?.proc_inst_name ?? null
        // the input screen of a step that just opened is made while its person is told (lib/stepUi — nothing waits for it)
        const opened = todos.filter((t) => String(t.status) === 'IN_PROGRESS').map((t) => t.id)
        if (opened.length) import('./stepUi/index.js').then((U) => opened.forEach((id) => U.soon(id))).catch(() => {})
        // an open instance page (and its Home card) follow the change; a step of mine is the Home card's
        emit(me.id, 'process', { instId, type: 'changed', status: i?.status })
        if (i?.status === 'COMPLETED') {
          const [n] = await instRow(instId)
          const name = labelOf(n || { proc_inst_id: instId })
          await notifyInstance(me.id, instId, { type: 'process_done', title: L(`완료 · ${name}`, `Done · ${name}`) })
        }
      } else idle++
      if (i?.status === 'COMPLETED' || idle > 360) return stop()
    } catch (e) { console.warn('[watch]', e.message) }
  }
  const stop = () => { clearInterval(watching.get(instId)); watching.delete(instId) }
  // (unref: the server's listener keeps it running; a script or test that hands a step in is not held open by the watch)
  const every = setInterval(tick, 5000)
  every.unref?.()
  watching.set(instId, every)
  tick()
}

// 지금 단계 업무 화면 — the server side (change process-board-first-workitem-view, design.md D4~D7). A card of a process board opens its case
// at the step it is in now — not the whole instance page: what the step asks (지시), what the agent drafted (에이전트 초안), the checkpoints
// (완료 기준), what came before (입력), what to hand in (출력 — the step's form) and the decision; under it the case's conversation, where the
// person asks the agent to change the draft. Handing in is the engine's own (lib/engine.js submitTodo — the same call as the instance page, the
// Home card and the board's batch: POST /todos/:id/submit); the checkpoints are the instance page's (every one ticked to hand in). When there is
// nothing for this person to hand in at that step, the screen says why the case is where it is and offers what can be done (workRules explain ·
// actionsFor): another person's step, an agent's (running · waiting · stopped — 「다시 시도」), handed in and being taken on, or done and not moved
// on (the recorded case — 「다시 진행」 hands the finished step in again through the engine, 「관리자에게 알리기」 tells the administrators).
// Who sees a case is the instance page's rule (lib/processes.js canSeeInstance). A case of the company's process map opens here too, with what
// its engine takes (change process-board-map-bpmn D4 — workOf).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'
import { isAdmin } from '../team.js'
import { people } from '../people.js'
import { isMyStep } from '../processes.js'
import { choicesOf } from '../notify.js'
import * as R from './rules.js'
import * as W from './workRules.js'
import * as PJ from './projects.js'
import { isMapSnapshot } from '../ontology/classic.js'
import { allowed, explainMay, holds, holdersIn, whyNot } from './permits.js'
import { adminsOf, personIds } from './wayRoles.js'
import { whoText } from './whoCan.js'
import { deliverableOf, extOf, fileOf, showAs, uploadedBy, writerOf } from './deliverable.js'

const T = () => config.tenantId
export class WorkError extends Error {
  constructor(status, message, code = null) { super(message); this.status = status; if (code) this.code = code }
}
const fail = (status, message, code = null) => new WorkError(status, message, code)
const notFound = () => fail(404, L('프로세스 건을 찾지 못했어요.', 'The case was not found.'), 'not_found')
const forbidden = () => fail(403, L('이 프로세스를 볼 권한이 없어요.', "You can't see this process."), 'forbidden')
const mod = async (deps, k, path) => deps[k] || import(path)
const discarded = () => fail(409, L('버린 건이에요 — 다시 진행 · 피드백 · 알리기를 하지 않아요.', 'This case was discarded — nothing is moved on, sent or told.'), 'discarded')
// the work at the step of this work item (a parallel case: the step the request is about, not the screen's first one)
const workAt = async (user, t, deps) => {
  const r = await workOf(user, t.proc_inst_id, { asked: t.activity_id || '' }, deps)
  if (r.work.state === 'discarded') throw discarded()
  return r
}
const TODO_SQL = `select t.id::text as id, t.proc_inst_id, t.activity_id, md5(t.draft::text) as draft_fp from todolist t where t.id::text=$1 and t.tenant_id=$2`

// an agent's step is running while a worker holds it (lib/processes.js agentRunning — the instance page's 「실행 중」)
const running = (t) => !!t?.agent_orch && !['DONE', 'CANCELLED'].includes(t.status) &&
  (t.draft_status === 'STARTED' || !!t.consumer || (t.lease_until && new Date(t.lease_until) > new Date()))

// Lite writes the step's document now (writeDocument): held on the work item itself until then, so every server and every screen knows
const writing = (t) => !!t && !['DONE', 'SUBMITTED', 'CANCELLED'].includes(String(t.status)) && !!t.lease_until && new Date(t.lease_until) > new Date()

async function held(ids, deps) {
  if (!ids.length) return new Set()
  const M = await mod(deps, 'runmode', '../ontology/runmode.js')
  return M.heldTodos(ids).catch(() => new Set())
}

// (started by hand with the first step's content: the first step's own tab says it — nothing else came with the request)
const saidOnce = (mc) => mc.trigger?.first === 'done' && !mc.request?.subject && !mc.request?.customer && !mc.request?.sender

// The case at one step for this person. instId; asked: the step the card was in (?step=). → {instance, work}
//   instance — what the case's page keeps (inst · def · steps · artifacts · threadId — the same shape the instance page reads, so 「건 전체 보기」
//              opens at once and the conversation under the screen is the case's own)
//   work     — the step: {step, todoId, state, reason, actions, mine, holders, since, draft, values, form, choice, checkpoints, inputs, next,
//              parallel, project, board}
export async function workOf(user, instId, { asked = '' } = {}, deps = {}) {
  const P = await mod(deps, 'processes', '../processes.js')
  const id = String(instId || '').slice(0, 300)
  if (!(await P.canSeeInstance(id, user))) {
    const [any] = await q('select 1 from bpm_proc_inst where proc_inst_id=$1 and tenant_id=$2', [id, T()])
    throw any ? forbidden() : notFound()
  }
  const v = await P.getInstance(id, user)
  if (!v) throw notFound()
  const E = await mod(deps, 'engine', '../engine.js')
  const threadId = await E.instanceThread(user.id, id, v.inst.display_name || v.inst.proc_inst_name || v.def?.name)
  // rooms of this case still titled with a stand-in take the engine's name once it has one (lib/instanceName.js — not waited for)
  if (!deps.engine) import('../instanceName.js').then((N) => N.retitleThreads(v.inst, v.def)).catch((e) => console.warn('[work] rooms', e.message))
  const instance = { inst: v.inst, def: v.def ? { id: v.def.id, name: v.def.name, description: v.def.description } : null, steps: v.steps, artifacts: v.artifacts || [], mapCase: v.mapCase || null, threadId }
  // A case of the company's process map opens here too (change process-board-map-bpmn D4 — it went to its own page before,
  // process-board-first-workitem-view D12): one the map runs itself (mapCase — no definition: its steps are its work items) and one the map runs
  // through a snapshot definition it made (onto_…, classic.js isMapSnapshot — a definition like any other here). What its engine takes is
  // offered: 승인 (the same hand-in — lib/engine.js submitTodo hands a map step to the map), 질문하기, 피드백 (by the conversation's model — the
  // map's agent worker does not read a line sent back), 다시 시도, 관리자에게 알리기, and the map's own 「진행」 for a step it holds; no 다시 진행 and
  // no 버림 (workRules actionsFor · canDiscard). Its board is the map process's (/boards/map/<key>), its project hangs on its first instance.
  const MB = await mod(deps, 'mapBoard', './mapBoard.js')
  const isMap = !!v.mapCase || (!!v.def && isMapSnapshot(v.def.id))
  const mc = isMap ? await MB.mapCaseOf(id) : null
  // (an instance of the map no case runs in any more: its own page)
  if (!v.def && !mc) return { instance, work: { state: 'map', reason: { code: 'map' }, board: null } }
  const def = v.def || { id: null, name: mc.proc, steps: W.mapStepsOf(v.steps || []), flows: [] }
  const inst = mc ? R.mapCaseInst({ ...v.inst, case_status: mc.status }) : v.inst
  const todos = v.todos || []
  const forms = v.forms || W.mapFormsOf(todos)
  const columns = R.columnsOf(def)
  const where = R.instanceStages(columns, inst, todos)
  const open = todos.filter((t) => R.OPEN_TODO.includes(String(t.status)))
  const heldIds = await held(open.map((t) => String(t.id)), deps)
  const mineAt = new Set(open.filter((t) => !heldIds.has(String(t.id)) && isMyStep(t, user, R.reachedOf(t, inst))).map((t) => String(t.activity_id)))
  const key = W.pickStep(where, { asked, mineAt })
  const admin = await isAdmin(user)
  const projKey = mc?.first || id
  const links = await PJ.linksOf([projKey]).catch(() => new Map())
  const mine = await PJ.myProjects(user).catch(() => new Map())
  const linked = links.get(projKey)
  const project = linked && mine.has(linked) ? { id: linked, title: mine.get(linked) } : null
  const base = { board: isMap ? null : def.id, mapBoard: mc?.proc || null, map: isMap ? { caseId: mc?.id || null, engine: mc?.engine || (v.def ? 'bpm' : 'map') } : null,
    project, linkedElsewhere: !!linked && !project, parallel: where.closed ? [] : where.stages.map((k) => ({ key: k, name: columns.find((c) => c.key === k)?.name || k, mine: mineAt.has(k) })) }
  // (a map case's request — on its row, no 요청 접수 step carries it: the oldest input · a snapshot case whose start handed the first step in has none either)
  const historyAll = (opts) => { const h = W.historyOf(todos, forms, { ...opts, outputs: Object.fromEntries((def.steps || []).map((x) => [x.id, x.outputs || []])) }); const r = mc && (!v.def || !todos.some((t) => t.activity_id === 'intake')) && !saidOnce(mc) ? W.requestTab(mc.request, new Date(v.inst.start_date || 0).getTime() || null) : null; return r ? [...h, r] : h }
  // a discarded case (버림 — Classic is_deleted; its trash can bring it back): read only — nothing is moved on, sent, handed in or told
  if (v.inst.is_deleted) return { instance, work: { ...base, parallel: [], state: 'discarded', reason: { code: 'discarded', at: new Date(v.inst.deleted_at || v.inst.updated_at || 0).getTime() || null }, actions: [], history: historyAll(), canDiscard: false } }
  if (!key) return { instance, work: { ...base, state: 'closed', reason: { code: 'closed', at: new Date(v.inst.end_date || v.inst.updated_at || 0).getTime() || null, ...W.rejectedOf(mc?.history) }, actions: [], history: historyAll(), canDiscard: false } }

  const t0 = W.newestTodo(todos, key)
  const d = t0 ? await P.getTodo(t0.id, { ui: false }).catch(() => null) : null
  // (a map case's work items are read with the case's steps — the row as the engine keeps it adds the draft, the worker's hold, the lines sent)
  const t = t0 && d?.todo ? { ...d.todo, ...t0 } : t0
  // the step: the definition's; a map case's from its step record (mapengine.js todoView — 지시 · 완료 기준 · 역할 as the map gave them)
  const step = (!v.def && d?.step) || def.steps.find((s) => String(s.id) === key) || { id: key, name: key, kind: 'human' }
  const isMine = !!t && !heldIds.has(String(t.id)) && isMyStep(t, user, R.reachedOf(t, inst))
  const isHeld = !!t && heldIds.has(String(t.id))
  const reason = W.explain({ inst, step, todo: t, mine: isMine, held: isHeld, running: running(t), others: todos })
  const involved = (v.inst.participants || []).map(String).includes(String(user.id)) || holds(user, t)
  // the map's 「진행」 for a step it holds: its step record (lib/ontology/runmode.js decide takes a waiting one, once someone holds it), for the
  // case's owner or an administrator
  let release = null
  let controls = null
  if (mc && reason.code === 'held') {
    const [g] = await q(`select id::text as id, state, why from pro_case_steps where todo_id::text=$1 and tenant_id=$2 order by created_at desc limit 1`, [String(t.id), T()]).catch(() => [])
    const RM = await mod(deps, 'runmode', '../ontology/runmode.js')
    const as = controls = await RM.controlOf(user, { started_by: mc.started_by }).catch(() => null)
    const unbound = (g?.why || []).includes('unbound')
    if (unbound) reason.unbound = true
    // (a case someone stopped on the map: its 「진행」 is refused until 「이어 가기」 — runmode.decide; the button waits for that, the line says so)
    const [run] = await q(`select paused from pro_case_runs where case_id::text=$1`, [String(mc.id)]).catch(() => [])
    if (run?.paused) reason.paused = true
    release = g ? { stepId: g.id, ready: g.state === 'waiting' && !unbound && !run?.paused, mayControl: !!as } : null
  }
  const form = d?.form || null
  // a case the map runs through a snapshot definition: its first step after 요청 접수 opens with the request too (a map-run one: todoView)
  const values = d?.values || {}
  const request = isMine && v.def && mc && step.name === mc.entry_task && !t.draft && !t.output && !W.agentWrites(t) ? mc.trigger?.filled || W.intakeValue(form, mc.request, values) : null
  const opened = request ? { ...values, ...request } : values
  // the step's input screen (lib/stepUi — A2UI): its fields, and a button for each way out the server read from the definition (change
  // process-board-case-flow D8). The map's split is read from the map now (mapengine.js decisionOf); not read just now: said so, and nothing is
  // handed in — a plain 승인 would let the engine choose without telling. Someone else's step: the same screen, its buttons off (may, below)
  const U = await mod(deps, 'stepUi', '../stepUi/index.js')
  const screen = t && !isHeld && R.OPEN_TODO.includes(String(t.status)) ? await U.viewFor(d?.todo || t, { me: user, holder: isMine, forms: true, may: isMine, values: opened, ...(deps.mapengine ? { mapWays: deps.mapengine.decisionOf } : {}) })
    .catch((e) => { console.warn('[work] screen', e.message); return { waysFailed: true } }) : {}
  const waysFailed = isMine && !!screen.waysFailed
  const ways = isMine && !v.def && mc && screen.ways?.length > 1 ? screen.ways : null
  const holderIds = R.holdersOf(t?.user_id).filter((x) => /^[0-9a-f-]{36}$/i.test(x))
  const names = await people(holderIds).catch(() => new Map())
  if (reason.code === 'agent_failed' && t) {
    const SR = await mod(deps, 'stepRetry', '../stepRetry.js')
    const f = await SR.failures([t.id]).catch(() => ({}))
    reason.failure = f[t.id] || null
  }
  // (a holder that is an agent: its name as this company knows it — the instance page's assignee)
  const holders = holderIds.map((x) => names.get(x)?.name || null).filter(Boolean)
  if (!holders.length && t?.username) holders.push(t.username)
  // 「피드백 보내기」 to the engine's agent: a Classic step its agent writes (the agent worker redoes it with the line); a map step's agent worker does
  // not read the line (lib/ontology/run.js runStep), so a map case's feedback goes to the conversation's model, as a step without an agent's
  const agentWrites = !isMap && W.agentWrites(t)
  // the agent writes the step's draft now: a new draft not taken yet, a worker on it, or a 「피드백 보내기」 waiting for the worker (FB_REQUESTED);
  // a map step's: while its worker is on it
  const drafting = !!t && isMine && (writing(t) || W.agentWrites(t) && (running(t) || (!isMap && (t.draft_status === 'FB_REQUESTED' || (!t.draft && !t.draft_status && String(t.status) === 'IN_PROGRESS')))))
  // the file the step leaves (deliverable.js): what is there of it now — the draft's (the reviewer's saved edits are in it), or what was handed in
  const closedStep = !!t && ['DONE', 'SUBMITTED'].includes(String(t.status))
  const unwritten = !!t && W.agentWrites(t) && !t.draft && !t.draft_status && String(t.status) === 'IN_PROGRESS'
  const doc = t ? deliverableOf({ step, form, values, drafting: !closedStep && (drafting || running(t) || writing(t) || unwritten), failed: String(t.draft_status || '') === 'FAILED' }) : null
  // who may do what here (permits.js — the server's own refusals read the same table), with the names behind it: for this person, read now
  const offered = [...W.offeredFor(reason.code, { admin, cancelled: !!reason.cancelled, map: isMap, release: !!release?.ready })]
  if (screen.uiPlain || waysFailed) offered.push('decide')
  if (screen.uiPlain && !isHeld) offered.push('feedback')
  if (doc && screen.uiPlain) offered.push('document')
  offered.push('ask')
  if (!isMap) offered.push('discard')
  const is = { holder: isMine, admin, party: involved, opener: mineAt.size > 0, starter: controls === 'owner', linked: !!project }
  const named = async (ids) => { const list = [...new Set(ids.map(String))]; const m = await people(list).catch(() => new Map()); return list.map((x) => ({ id: m.get(x) ? x : null, name: m.get(x)?.name || '' })).filter((x) => x.name) }
  const agents = new Set((await q('select id::text as id from users where tenant_id=$1 and is_agent and id::text = any($2)', [T(), holdersIn(t?.user_id)]).catch(() => [])).map((u) => u.id))
  const who = {
    holder: await named((await personIds(holdersIn(t?.user_id))).filter((x) => !agents.has(x))),
    admin: await adminsOf(),
    party: await named((v.inst.participants || []).map(String)),
    opener: await named(await personIds(open.filter((x) => !heldIds.has(String(x.id)) && !(x.agent_orch && String(x.agent_mode || '').toUpperCase() === 'COMPLETE')).flatMap((x) => holdersIn(x.user_id)))),
    starter: mc?.started_by ? await named([mc.started_by]) : [],
  }
  // (the decision, and each way narrowed to a role: wayRoles.js mayDecide — read with the screen)
  const may = { ...Object.fromEntries(offered.map((a) => [a, explainMay(a, is, { people: who, role: step.role || '', me: user })])), ...(screen.may || {}) }
  return {
    instance,
    work: {
      ...base,
      state: isMine ? 'mine' : 'view', may, offered, screen, doc,
      step: { id: step.id, name: step.name, kind: step.kind, role: step.role || '', description: step.description || '', instruction: step.instruction || '', skills: step.skills || [] },
      formId: screen.formId || form?.id || step.formId || 'defaultform', heldBy: t?.user_id ?? null, agentBusy: running(t) || writing(t),
      todoId: t ? String(t.id) : null, todoStatus: t?.status || null, agentMode: t?.agent_mode || null,
      reason, actions: W.actionsFor(reason.code, { admin, involved, cancelled: !!reason.cancelled, map: isMap, release: !!(release?.ready && release.mayControl) }),
      ...(release ? { release } : {}),
      holders, since: R.enteredAt(todos, key, inst),
      // what the agent drafted (a draft step), the values the form opens with (the draft, or what was handed in) and the form itself
      draft: W.draftOf(t, form), draftAt: t?.updated_at || null, drafting,
      values: opened, form: form ? { id: form.id, fields: form.fields || [] } : null, choice: choicesOf(form), ways, waysFailed,
      checkpoints: step.checkpoints || [],
      // the earlier steps' outputs, one tab each (newest first — not this step's own work item; a map case's request the oldest)
      history: historyAll({ exclude: t?.id }),
      // 「피드백 보내기」: to the engine's agent that writes this step (agentWrites), else the conversation's model; the lines sent so far
      agentWrites, feedback: W.feedbackOf(d?.todo?.feedback),
      // (a case the map runs itself: what comes next is the map's to say when the step is handed in)
      next: v.def ? W.nextOf(def, key) : [],
      output: t && ['DONE', 'SUBMITTED'].includes(String(t.status)) ? (d?.values || null) : null,
      canDiscard: W.canDiscard({ admin, mineOpen: mineAt.size > 0, map: isMap }),
      admin,
    },
  }
}

// ---------- 「다시 진행」: a finished step whose case did not move on, handed in again through the engine ----------
// The engine's own hand-in (completion /complete with the work item — lib/engine.js resubmitTodo) with the values that step was handed in
// with: the engine takes the case on from that step as it does after any hand-in. Only when the screen's reading is still not_advanced (nothing
// else open, the case running), for the administrator, the step's own person or a participant.
export async function resend(user, todoId, deps = {}) {
  const t = await todoOf(todoId)
  const { work } = await workAt(user, t, deps)
  if (work.offered?.includes('resend') && !work.may.resend.ok) throw fail(403, work.may.resend.why, 'not_allowed')
  if (work.todoId !== t.id || !work.actions?.includes('resend')) throw fail(409, L('이 건은 지금 다시 진행할 수 없어요. 화면을 다시 읽었어요.', "This case can't be moved on from here now. The screen was read again."), 'not_stuck')
  const E = await mod(deps, 'engine', '../engine.js')
  await E.resubmitTodo({ me: user, todoId: t.id })
  console.log(`[work] resend ${t.proc_inst_id} · ${t.id}`)
  return { ok: true }
}

// ---------- 「관리자에게 알리기」 ----------
// A Home card for each of the company's administrators: the case, the step, why — opening the same screen. Once per administrator, case and
// step (notifyUser once — a second press does not ring them again).
export async function notifyStuck(user, instId, { step = '' } = {}, deps = {}) {
  const { instance, work } = await workOf(user, instId, { asked: String(step || '') }, deps)
  if (work.state === 'discarded') throw discarded()
  if (!work.actions?.includes('notify')) throw fail(409, L('이 건은 알릴 일이 없어요.', 'Nothing to tell about this case.'), 'not_stuck')
  const admins = await adminsOf()
  const { notifyUser } = await mod(deps, 'notify', '../notify.js')
  const name = instance.inst.display_name || instance.inst.proc_inst_name || instance.def?.name || instId
  const url = `/routines/${encodeURIComponent(instId)}/work?step=${encodeURIComponent(work.step?.id || '')}`
  let sent = 0
  for (const a of admins) {
    const ok = await notifyUser(a.id, { type: 'process_stuck', title: L(`멈춘 건 · ${name}`, `Stuck · ${name}`),
      text: L(`「${work.step?.name}」에서 멈췄어요 — ${user.name || user.email || '팀원'} 님이 알렸어요.`, `It stopped at "${work.step?.name}" — ${user.name || user.email || 'a teammate'} told you.`), url }, { once: true }).catch(() => null)
    if (ok) sent++
  }
  return { ok: true, sent, admins: admins.length }
}

// ---------- 「프로젝트」: hang the case on a project of the person's, or take it off ----------
// (a case of the company's process map hangs on a project by its first instance — a move starts a new one and the case stays on its project)
export async function setProject(user, instId, projectId, deps = {}) {
  const P = await mod(deps, 'processes', '../processes.js')
  const shown = String(instId || '').slice(0, 300)
  if (!(await P.canSeeInstance(shown, user))) throw notFound()
  const [row] = await q('select coalesce(is_deleted,false) as gone from bpm_proc_inst where proc_inst_id=$1 and tenant_id=$2', [shown, T()])
  if (row?.gone) throw discarded()
  const id = await (await mod(deps, 'mapBoard', './mapBoard.js')).projectKeyOf(shown)
  // taking it off or moving it to another project: whoever may see the case and is in its project now (or the administrator)
  const linked = (await PJ.linksOf([id])).get(id)
  if (linked && linked !== String(projectId || '') && !allowed('unlink', { admin: await isAdmin(user), linked: (await PJ.myProjects(user)).has(linked) })) throw fail(403, whyNot('unlink'), 'not_member')
  // (written only if it is still on the project checked here — design 「여러 사용자」)
  if (projectId) return { project: await PJ.setLink(user, id, String(projectId), 'manual', { was: linked || null }) }
  await PJ.setLink(user, id, null, 'manual', { was: linked || null })
  return { project: null }
}

// ---------- 대화로 초안 고치기: the conversation under the screen, about this step's output ----------
// The person says what to change (or asks about it); the model reads the step (지시 · 체크포인트 · the form's fields), what came before and the
// values on the screen, and answers with the form's values and a line for the person. The values only fill the screen's form — nothing is handed
// in (the person decides with the buttons). Both lines go in the case's conversation (the person's words and the agent's answer), as any message
// there. Only the person whose step it is (the one who hands it in).
const REDRAFT_SYSTEM = () => L(
  `당신은 업무 프로세스의 한 단계를 끝내도록 사람을 돕는 에이전트입니다. 사람이 낼 출력은 그 단계의 양식입니다.
입력: 단계(이름 · 지시 · 체크포인트), 양식의 칸(key · 이름 · 종류 · 보기), 지금 화면의 값, 앞 단계의 산출물, 그리고 사람의 말.
사람의 말대로 양식의 값을 고쳐 JSON 으로만 답하세요: {"values": {<칸 key>: 값}, "note": "<사람에게 한두 문장 — 무엇을 고쳤는지 또는 물음의 답>", "met": [<지금 값이 채운 체크포인트 글 그대로>]}.
- values 에는 양식의 칸 key 만 넣습니다. 고르기 칸은 보기 가운데 하나만, 숫자 칸은 숫자만.
- 사람이 쓴 값은 고치라고 하지 않으면 그대로 둡니다.
- 사람이 묻기만 하면 values 는 지금 값 그대로 두고 note 에 답합니다. 누가 무엇을 할 수 있는지 물으면 입력의 who_can 만 보고 답합니다.
- 앞 단계 산출물에 없는 사실을 지어내지 않습니다. 모르면 note 에 무엇이 필요한지 말합니다.
- 고쳐 달라는 말이 아니라 이 건에 적힌 값이나 몇인지를 묻는 말이면 다른 것은 적지 말고 {"question": true} 로만 답합니다. 고쳐 달라는 말과 함께 물으면 고치고 note 에 답합니다.
- erased 에 이름이 있는 값은 관리하는 사람이 지운 것입니다. 그 값을 채워 달라거나 물으면 지워진 값이라고 note 에 말하고 채우지 않습니다. earlier_unread 가 true 이면 앞 단계 산출물을 읽지 못했다고 note 에 말합니다.`,
  `You are an agent helping a person finish one step of a business process. What the person hands in is the step's form.
Input: the step (name, instruction, checkpoints), the form's fields (key, name, type, options), the values on screen now, the earlier steps' outputs, and what the person said.
Change the form's values as the person says and answer only with JSON: {"values": {<field key>: value}, "note": "<one or two sentences to the person — what you changed, or the answer to their question>", "met": [<the checkpoints the values now meet, word for word>]}.
- values holds only the form's field keys. A choice field takes one of its options only, a number field a number only.
- Keep what the person wrote unless they ask to change it.
- If the person only asks something, keep values as they are and answer in note. If they ask who may do what, answer from who_can in the input only.
- Do not make up facts the earlier outputs do not have. If something is missing, say in note what is needed.
- If the person asks for a value written in this case, or how many, and asks for no change, answer only {"question": true}. If they ask along with a change, make the change and answer in note.
- The values named in erased were removed by the people who manage the data. If asked for one, say in note that it was removed and do not fill it in. If earlier_unread is true, say in note that the earlier steps' outputs could not be read.`)

// the earlier steps' outputs as the model reads them (the tabs' text — files by name)
const earlierText = (history = [], max = 7000) => history.map((h) => `[${h.name}]\n${h.fields.map((f) => `${f.label}: ${f.kind === 'file' ? f.file.name : f.text.slice(0, 2500)}`).join('\n')}`).join('\n\n').slice(0, max)
const todoOf = async (todoId) => {
  const [t] = await q(TODO_SQL, [String(todoId || ''), T()])
  if (!t) throw notFound()
  return t
}

// What the person fills in on this step now, as the model reads it: the step's form, or — when its input screen was made for it (lib/stepUi) and is
// the one on screen (surface: its id) — that screen's fields. → {fields, clean(proposed, before) → {values, changed}}
async function fieldsOf(work, surface) {
  const S = work.screen || {}
  const cs = S.ui?.createSurface
  if (S.uiMode !== 'full') { const fields = work.form?.fields || []; return { fields, clean: (p, before) => W.cleanRedraft(fields, before, p) } }
  const V = await import('../stepUi/values.js')
  const shown = cs && String(surface || '') === cs.surfaceId ? S.ui : S.uiPlain
  if (!shown) return { fields: [], clean: (p, before) => ({ values: before, changed: [] }) }
  const TYPE = { TextField: 'textarea', CheckBox: 'boolean', ChoicePicker: 'multiselect', DateTimeInput: 'date', Slider: 'number' }
  const fields = V.inputsOf(shown.createSurface).map(({ c, key }) => ({ key, text: typeof c.label === 'string' ? c.label : key, type: c.variant === 'number' ? 'number' : TYPE[c.component], ...(c.options ? { items: c.options.map((o) => ({ [o.value]: o.label })) } : {}) }))
  return { fields, clean: (p, before) => {
    // (a choice is a list on the screen; a model may answer with the one value)
    const asked = Object.fromEntries(Object.entries(p || {}).map(([k, v]) => { const f = fields.find((x) => x.key === k); return [k, f?.type === 'multiselect' && v != null && !Array.isArray(v) ? [String(v)] : f?.type === 'number' && typeof v === 'number' ? String(v) : v] }))
    const got = V.cleanSome(shown, asked).values
    const changed = Object.keys(got).filter((k) => JSON.stringify(got[k]) !== JSON.stringify(before[k] ?? ''))
    return { values: { ...before, ...got }, changed }
  } }
}

export async function redraft(user, todoId, { ask = '', values = {}, surface = '' } = {}, deps = {}) {
  const words = String(ask || '').trim().slice(0, 2000)
  if (!words) throw fail(400, L('무엇을 고칠지 적어 주세요.', 'Say what to change.'), 'empty')
  const t = await todoOf(todoId)
  const { instance, work } = await workAt(user, t, deps)
  if (work.todoId !== t.id || !allowed('feedback', { holder: work.state === 'mine' })) throw fail(403, L('이 단계를 낼 사람만 초안을 고칠 수 있어요.', 'Only the person who hands this step in can change its draft.'), 'not_yours')
  const S = await mod(deps, 'store', '../store.js')
  await S.addMessage(user.id, instance.threadId, 'user', 'text', { text: words })
  const { fields, clean } = await fieldsOf(work, surface)
  const before = { ...work.values, ...(values && typeof values === 'object' ? values : {}) }
  // (what the people who manage the data had taken away is not in it; not known now — the company's database can't be reached — none of it is)
  const was = await outputsOf(user, instance, work.history, deps), inputs = earlierText(was.history)
  const payload = {
    step: { name: work.step.name, instruction: work.step.instruction || work.step.description || '', checkpoints: work.checkpoints },
    fields: fields.map((f) => ({ key: f.key, name: f.text || f.key, type: String(f.type || 'text').replace(/-field$/, ''), ...(f.items ? { options: f.items } : {}) })),
    values: Object.fromEntries(fields.map((f) => [f.key, before[f.key] ?? ''])),
    earlier: inputs, ...(was.erased.length ? { erased: was.erased } : {}), ...(was.down ? { earlier_unread: true } : {}), who_can: whoText(work), said: words,
  }
  const LLM = await mod(deps, 'llm', '../llm.js')
  let out
  try {
    out = await LLM.chatJson(REDRAFT_SYSTEM(), JSON.stringify(payload), { maxTokens: 2500, timeoutMs: 90_000 })
  } catch (e) {
    console.warn('[work] redraft', e.message)
    const msg = L('초안을 고치지 못했어요 — 모델에 닿지 못했어요. 잠시 뒤 다시 말해 주세요.', "I couldn't change the draft — the model couldn't be reached. Say it again in a moment.")
    await S.addMessage(user.id, instance.threadId, 'agent', 'text', { text: msg }).catch(() => {})
    throw fail(502, msg, 'model')
  }
  // (a value asked, not a change: answered as 「질문하기」 answers it — nothing on the screen changes)
  if (out?.question === true) { const a = await answered(user, instance, work, words, deps); return { values: before, changed: [], met: [], note: a.answer, ...(a.data ? { data: a.data } : {}) } }
  const { values: next, changed } = clean(out?.values || {}, before)
  const met = (Array.isArray(out?.met) ? out.met : []).map(String).filter((x) => work.checkpoints.includes(x))
  const label = (k) => fields.find((f) => f.key === k)?.text || k
  const note = String(out?.note || '').trim().slice(0, 1200)
  const tail = changed.length ? L(`\n\n고친 칸: ${changed.map(label).join(' · ')} — 화면의 출력에 채웠어요. 확인하고 결정해 주세요.`, `\n\nChanged: ${changed.map(label).join(' · ')} — filled into the output on screen. Check it and decide.`) : ''
  const unread = was.down ? L('\n\n앞 단계 산출물은 지금 읽지 못해 보지 않고 고쳤어요.', "\n\nThe earlier steps' outputs couldn't be read just now, so this was changed without them.") : ''
  await S.addMessage(user.id, instance.threadId, 'agent', 'text', { text: (note || L('그대로 두었어요.', 'I left it as it was.')) + tail + unread })
  return { values: next, changed, met, note }
}

// ---------- 파일을 내는 단계의 초안 (deliverable.js, design.md D11) ----------
// The reviewer's edits and a draft written again are kept on the work item itself (todolist.draft, under the step's form): the file handed in is the
// one kept here (stepUi withFile), whoever opens the step next — a handover, another device — sees the same one. The files before it stay listed
// (documentVersions). Only the step's person, only while it is open, and only if the step is still theirs when it is written.
// until: the writing's own hold on the step (writeDocument) — one that was let go, or taken by another writing, leaves nothing. A person's file (no
// hold of its own) waits for a writing that is going on: the draft that ends later would replace it
async function keepOnDraft(t, work, user, values, until = null) {
  const formId = work.formId
  const [ok] = await q(`update todolist set draft = (case when jsonb_typeof(draft) = 'object' then draft else '{}'::jsonb end)
                               || jsonb_build_object($2::text, (case when jsonb_typeof(draft->$2::text) = 'object' then draft->$2::text else '{}'::jsonb end) || $3::jsonb), updated_at = now()
                        where id::text=$1 and tenant_id=$4 and status::text not in ('DONE','SUBMITTED','CANCELLED') and user_id is not distinct from $5 and (case when $6::timestamptz is null then lease_until is null or lease_until < now() else lease_until = $6::timestamptz end) returning id`, [t.id, formId, JSON.stringify(values), T(), work.heldBy, until])
  if (ok) return
  if (!until && (await q('select 1 from todolist where id::text=$1 and tenant_id=$2 and lease_until > now()', [t.id, T()])).length) throw busyWriting()
  throw fail(409, L('이 단계가 그사이 바뀌었어요 — 화면을 다시 읽어 주세요.', 'This step changed meanwhile — read the screen again.'), 'moved')
}
const versionsWith = (work, user) => [...(Array.isArray(work.values?.documentVersions) ? work.values.documentVersions : []), ...(work.doc?.file ? [{ ...work.doc.file, at: new Date().toISOString(), by: String(user.id) }] : [])].slice(-20)
async function openDocument(user, todoId, deps) {
  const t = await todoOf(todoId)
  const r = await workAt(user, t, deps)
  const { work } = r
  if (work.todoId !== t.id || !allowed('document', { holder: work.state === 'mine' })) throw fail(403, whyNot('document'), 'not_yours')
  if (!work.doc) throw fail(409, L('이 단계는 파일을 내는 단계가 아니에요.', 'This step leaves no file.'), 'no_document')
  return { t, ...r }
}

// The editor saved: its copy (put beside the file it opened — OfficeEditorFrame) becomes the step's file. Only a copy of that file: in the same
// folder of the same store, of the same format — an address of anywhere else is refused. uploaded: a file of theirs instead (POST /files keeps it in
// their own folder of this company's store) — for a step with no draft yet, or a format the agent does not write.
export async function keepDocument(user, todoId, { url = '', name = '', uploaded = false } = {}, deps = {}) {
  const { t, work } = await openDocument(user, todoId, deps)
  // (its agent — the engine's worker or Lite — writes it now, or is to: what would be kept is written over)
  if (work.doc.state === 'drafting') throw busyWriting()
  const now = work.doc.file
  if (uploaded) {
    if (!uploadedBy(user, url)) throw fail(400, L('내가 올린 파일만 넣을 수 있어요.', 'Only a file you uploaded can be used.'), 'not_uploaded')
    const file = { name: String(name || '').trim().slice(0, 200) || fileOf({ url }).name, url: String(url) }
    await keepOnDraft(t, work, user, { [work.doc.key]: file, documentVersions: versionsWith(work, user) })
    return { file }
  }
  const beside = (() => {
    try {
      const a = new URL(String(url)), b = new URL(now.url), dir = (u) => u.pathname.slice(0, u.pathname.lastIndexOf('/') + 1)
      return a.origin === b.origin && dir(a) === dir(b) && extOf(a.pathname) === extOf(b.pathname)
    } catch { return false }
  })()
  if (!now || !beside) throw fail(400, L('이 단계의 파일을 고친 사본만 넣을 수 있어요.', "Only an edited copy of this step's file can be kept."), 'not_a_copy')
  const file = { name: now.name, url: String(url) }
  if (file.url !== now.url) await keepOnDraft(t, work, user, { [work.doc.key]: file, documentVersions: versionsWith(work, user) })
  return { file }
}

// a file's own words, for the writer that rewrites it (none for a kind docFacts does not read)
async function wordsOfFile(file) {
  if (showAs(file.name) !== 'editor') return ''
  const { docFacts } = await import('../ontology/formats.js')
  const r = await fetch(file.url, { signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`document ${r.status}`)
  return ((await docFacts(file.name, Buffer.from(await r.arrayBuffer())))?.body || []).join('\n').slice(0, 12_000)
}

// Lite writes the draft itself — a first one (no agent, or its try stopped), or one written again from the reviewer's feedback, from the text of the
// file as it is now (their edits included), by the writer of its format (deliverable.js writers: Word is Lite's own; another module adds its own). Kept as the step's file; nothing is handed in.
// quiet: written by itself when the step opened (lib/drafts/auto.js) — a try that fails is only logged, the next one or the person writes it.
// A writer that takes long (write.background — a recorded video) goes on after the answer: the step says 쓰는 중 on every screen until its file is in.
export async function writeDocument(user, todoId, { ask = '', quiet = false } = {}, deps = {}) {
  const { t, instance, work } = await openDocument(user, todoId, deps)
  const doc = work.doc
  if (doc.state === 'drafting') throw busyWriting()
  // (written by itself: a first draft only — the person may have put their file in since the step was picked)
  if (quiet && doc.file) throw fail(409, L('이 단계에는 이미 파일이 있어요.', 'This step already has a file.'), 'has_file')
  // (a format nobody writes here says so — deliverable.js registerWriter; a file field without a format gets a Word file)
  const write = writerOf(doc.format || 'docx')
  if (!write) throw fail(409, L('이 형식은 에이전트가 초안을 쓰지 않아요 — 파일을 올려 주세요.', "The agent doesn't write drafts in this format — upload the file."), 'format')
  // One writing at a time per work item, on every server: held on its own row, for as long as a writing may take (a server that stopped halfway lets
  // it go by itself). A step its agent is writing, is to write again or has not picked up yet is the agent's (deliverable.js docOfTodo reads the same).
  const [hold] = await q(`update todolist set lease_until = now() + make_interval(secs => $3) where id::text=$1 and tenant_id=$2 and status::text not in ('DONE','SUBMITTED','CANCELLED')
                            and (lease_until is null or lease_until < now()) and coalesce(draft_status::text,'') not in ('STARTED','FB_REQUESTED')
                            and (coalesce(agent_orch::text,'none') like 'none%' or draft is not null or draft_status is not null)
                            and md5(draft::text) is not distinct from $4 returning lease_until::text as until`, [t.id, T(), WRITE_SECONDS, t.draft_fp])
  // (the last condition: a file put in after this step was read is not written over — read again first)
  if (!hold) throw busyWriting()
  // a writing that takes longer keeps its hold (a video waits its turn, is recorded and converted); one that has lost it is not kept (keepOnDraft)
  let beating = null
  const beat = setInterval(() => { beating = q(`update todolist set lease_until = now() + make_interval(secs => $3) where id::text=$1 and lease_until = $2::timestamptz returning lease_until::text as until`, [t.id, hold.until, WRITE_SECONDS])
    .then(([r]) => { if (r) hold.until = r.until }).catch((e) => console.warn('[work] document', e.message)) }, deps.beatMs || 60_000)
  beat.unref?.()
  const writing = writeHeld(user, { t, instance, work, doc, write, ask, quiet, hold, stop: async () => { clearInterval(beat); await beating } }, deps).finally(() => clearInterval(beat)).finally(() =>
    q(`update todolist set lease_until = null where id::text=$1 and lease_until = $2::timestamptz`, [t.id, hold.until]).catch((e) => console.warn('[work] document', e.message)))
  if (!write.background || quiet) return writing
  writing.catch(() => {}) // (said in the conversation — writeHeld)
  return { via: 'document', state: 'drafting' }
}
const WRITE_SECONDS = 300
const busyWriting = () => fail(409, L('에이전트가 지금 이 문서를 쓰는 중이에요 — 끝난 뒤 해 주세요.', 'The agent is writing this document now — try when it is done.'), 'drafting')
async function writeHeld(user, { t, instance, work, doc, write, ask, quiet = false, hold, stop }, deps) {
  const words = String(ask || '').trim().slice(0, 4000)
  const S = await mod(deps, 'store', '../store.js')
  if (words) await S.addMessage(user.id, instance.threadId, 'user', 'text', { text: L(`피드백 · ${words}`, `Feedback · ${words}`) })
  let out, text = ''
  try {
    if (doc.file) text = await wordsOfFile(doc.file)
    const [todo] = await q('select * from todolist where id::text=$1', [t.id])
    out = await write({ todo, ask: words, step: { name: work.step.name, instruction: work.step.instruction || '', description: work.step.description || '', checkpoints: work.checkpoints, skills: await (await import('../packages/skills.js')).textsOf(work.step.skills), label: doc.label || '',
      earlier: earlierText(work.history), history: work.history, file: doc.file || null, text, owner: user.id, threadId: instance.threadId, chatJson: (await mod(deps, 'llm', '../llm.js')).chatJson, publish: (await mod(deps, 'office', '../office.js')).publishBuffer } })
    if (!fileOf(out)) throw new Error('no document')
  } catch (e) {
    console.warn('[work] document', e.message)
    const msg = e.say || L('문서 초안을 쓰지 못했어요 — 모델에 닿지 못했거나 답이 비었어요. 지금 문서는 그대로예요. 잠시 뒤 다시 해 주세요.', "I couldn't write the draft — the model couldn't be reached or answered nothing. The document is as it was. Try again in a moment.")
    if (!quiet) await S.addMessage(user.id, instance.threadId, 'agent', 'text', { text: msg }).catch(() => {})
    throw fail(502, msg, 'model')
  }
  const file = fileOf(out), name = file.name
  await stop() // (the hold stays as it is while the file is kept)
  await keepOnDraft(t, work, user, { [doc.key]: file, documentVersions: versionsWith(work, user) }, hold.until)
  const summary = String(out.summary || '').trim().slice(0, 600)
  await S.addMessage(user.id, instance.threadId, 'agent', 'text', { text: `${summary ? `${summary}\n\n` : ''}${L(`「${name}」 초안을 ${doc.file ? '고쳐' : ''} 써 두었어요 — 업무 화면에서 열어 확인하고 결정해 주세요.`, `The draft of "${name}" is ${doc.file ? 'rewritten' : 'written'} — open it on the work screen, check it and decide.`)}` })
  console.log(`[work] document ${t.proc_inst_id} · ${t.id}`)
  return { via: 'document', file, note: summary }
}

// ---------- 「피드백 보내기」: the step's output sent back with a line, to be written again ----------
// PO 12-25 피드백 (the change board's 「피드백 보내기 — 작업자에게 글로」): to whoever writes the output. A step the engine's agent writes (agent_mode
// DRAFT · COMPLETE) gets Classic's agent feedback — the line on todolist.feedback ({time, content, user_id}, as process-gpt AgentMonitor writes it)
// and draft_status FB_REQUESTED: the agent worker takes the step again (process-gpt-agent-sdk fetch_pending_task) and redoes the draft with the
// line as its instruction (deepagents executor 「재작업 요청 — 피드백」); the screen shows the agent writing until the new draft is in. Not while
// a worker is on it now (a second worker would take it as well). A step without an agent: the conversation's model rewrites the screen's form
// (redraft above). Only the person whose step it is. Nothing is handed in.
export async function feedback(user, todoId, { text = '', values = {}, surface = '' } = {}, deps = {}) {
  const words = String(text || '').trim().slice(0, 4000)
  if (!words) throw fail(400, L('보낼 피드백을 적어 주세요.', 'Write the feedback to send.'), 'empty')
  const t = await todoOf(todoId)
  const { instance, work } = await workAt(user, t, deps)
  if (work.todoId !== t.id || !allowed('feedback', { holder: work.state === 'mine' })) throw fail(403, L('이 단계를 낼 사람만 피드백을 보낼 수 있어요.', 'Only the person who hands this step in can send feedback.'), 'not_yours')
  // (no agent of the engine's writes this step: a step that leaves a document has the document written again, any other its fields filled again)
  if (!work.agentWrites && work.doc?.file && work.doc.writes) return writeDocument(user, todoId, { ask: words }, deps)
  if (!work.agentWrites) return { via: 'model', ...(await redraft(user, todoId, { ask: words, values, surface }, deps)) }
  if (work.drafting) throw fail(409, L('에이전트가 지금 이 단계를 쓰는 중이에요 — 끝난 뒤 보내 주세요.', 'The agent is writing this step now — send it when it is done.'), 'drafting')
  const entry = { time: new Date().toISOString(), content: words, user_id: String(user.id) }
  const [ok] = await q(`update todolist set feedback = (case when jsonb_typeof(feedback) = 'array' then feedback else '[]'::jsonb end) || jsonb_build_array($2::jsonb),
                               draft_status = 'FB_REQUESTED', updated_at = now()
                        where id::text=$1 and tenant_id=$3 and status::text not in ('DONE','SUBMITTED','CANCELLED')
                          and coalesce(draft_status::text,'') not in ('FB_REQUESTED','STARTED') returning id::text as id`, [t.id, JSON.stringify(entry), T()])
  if (!ok) throw fail(409, L('이 단계는 지금 피드백을 받을 수 없어요 — 이미 끝났거나 에이전트가 쓰는 중이에요.', "This step can't take feedback now — it is over, or the agent is writing it."), 'drafting')
  const S = await mod(deps, 'store', '../store.js')
  await S.addMessage(user.id, instance.threadId, 'user', 'text', { text: L(`피드백 · ${words}`, `Feedback · ${words}`) })
  await S.addMessage(user.id, instance.threadId, 'agent', 'text', { text: L('피드백을 이 단계의 에이전트에게 보냈어요 — 다시 쓴 초안이 오면 출력에 채워져요.', 'Sent to the agent of this step — the draft it writes again fills the output.') }).catch(() => {})
  console.log(`[work] feedback ${t.proc_inst_id} · ${t.id}`)
  return { via: 'agent', feedback: [...(work.feedback || []), { at: Date.parse(entry.time), text: words, by: String(user.id) }] }
}

// ---------- 「질문하기」: a question about the work item — answered, nothing changes ----------
// The change board's 「질문하기 — 답만 받아요 · 재작업 아님」: anyone who may see the case asks about it (why it is here, what the analysis says);
// the model reads the step (지시 · 체크포인트 · where it is and why), the output on screen and the earlier steps' outputs and answers in a few
// sentences. Both lines go in the case's conversation; the answer shows where it was asked. Nothing is handed in, no draft changes.
const ASK_SYSTEM = () => L(
  `당신은 업무 프로세스의 한 건을 함께 보는 에이전트입니다. 사람이 이 건의 지금 단계에 대해 묻습니다.
입력: 건과 프로세스 이름, 지금 단계(이름 · 지시 · 체크포인트 · 지금 상태와 까닭 · 담당), 이 단계의 출력(초안이나 낸 값), 앞 단계들의 산출물, 이 건에 이어진 회사 테이블의 행(company_rows, 이 사람이 볼 수 있는 것만), 그리고 물음.
JSON 으로만 답하세요: {"answer": "<물음의 답 — 세 문장 안팎, 입력에 있는 사실만>"}.
- 입력에 없는 사실을 지어내지 않습니다. 모르면 무엇을 보면 알 수 있는지 말합니다.
- 건 수나 금액은 입력의 글에 적힌 것만 말하고 회사 전체의 수를 짐작하지 않습니다.
- erased 에 이름이 있는 값은 관리하는 사람이 지운 것입니다. 물으면 지워진 값이라고 말합니다. earlier_unread 가 true 이면 앞 단계 산출물을 읽지 못했다고 말합니다.
- 누가 무엇을 할 수 있는지 물으면 입력의 who_can 만 보고 답합니다.
- 값을 고치거나 단계를 내지 않습니다. 고치게 하려면 「피드백 보내기」를 쓰라고 알려 줍니다.`,
  `You are an agent looking at one case of a business process with a person, who asks about the case's step now.
Input: the case and process names, the step now (name, instruction, checkpoints, its state and why, who holds it), the step's output (the draft or what was handed in), the earlier steps' outputs, the rows of the company's tables linked to this case (company_rows, only what this person may see), and the question.
Answer only with JSON: {"answer": "<the answer — about three sentences, only facts the input has>"}.
- Do not make up facts the input does not have. If you do not know, say what would tell.
- State only counts and amounts written in the input's text; never guess one for the company.
- The values named in erased were removed by the people who manage the data: say so if asked. If earlier_unread is true, say the earlier steps' outputs could not be read.
- If they ask who may do what, answer from who_can in the input only.
- You change no value and hand nothing in. To have it changed, tell them to use "Send feedback".`)

export async function ask(user, instId, { text = '', step = '' } = {}, deps = {}) {
  const words = String(text || '').trim().slice(0, 2000)
  if (!words) throw fail(400, L('물을 것을 적어 주세요.', 'Write what to ask.'), 'empty')
  const { instance, work } = await workOf(user, instId, { asked: step }, deps)
  const S = await mod(deps, 'store', '../store.js')
  await S.addMessage(user.id, instance.threadId, 'user', 'text', { text: L(`질문 · ${words}`, `Question · ${words}`) })
  return answered(user, instance, work, words, deps)
}
// (the company's data and a case's earlier outputs as they may be told: tests give their own — deps.sor)
const outputsOf = async (user, instance, history, deps) => (deps.sor === null ? { history: history || [], erased: [], down: false } : (await mod(deps, 'originals', '../sor/originals.js')).outputs(user, instance.inst.proc_inst_id, history || []))
// A question about the case: a value or a count is answered from the company's data within this case (lib/sor/ask.js — change data-ask-anywhere); anything
// else — why it is here, what the analysis says — by the model that reads the step and the earlier outputs
async function answered(user, instance, work, words, deps) {
  const S = await mod(deps, 'store', '../store.js')
  const told = deps.sor === null ? null : await (await mod(deps, 'companyData', '../companyData.js')).caseTurn({ user, instId: instance.inst.proc_inst_id, text: words, deps: { ...deps.data, ...deps.on } }).catch((e) => { console.warn('[work] company data', e.message); return null })
  if (told) { await S.addMessage(user.id, instance.threadId, 'agent', 'text', told); return { answer: told.text, data: told.data } }
  // (the step on the screen, handed in already: what was erased of it is not told either)
  const own = work.output && work.step ? { own: true, activity: work.step.id, name: work.step.name, at: (await q('select end_date from todolist where id::text = $1 and tenant_id = $2', [String(work.todoId), T()]))[0]?.end_date || 0, fields: Object.keys(work.output).map((key) => ({ key, label: work.form?.fields?.find((f) => (f.key || f.id) === key)?.text || key })) } : null
  const all = await outputsOf(user, instance, [...work.history, ...(own ? [own] : [])], deps), was = { ...all, history: all.history.filter((h) => !h.own) }
  // (what the company's tables hold of this case, as this person may see it: with the database away, nothing)
  const rows = deps.sor === null || was.down ? [] : await (await mod(deps, 'originals', '../sor/originals.js')).rowsOfCase?.(user, instance.inst.proc_inst_id).catch((e) => { if (e.status !== 404) console.warn('[work] company rows', e.message); return [] }) || []
  const mine = all.history.find((h) => h.own), now = own ? Object.fromEntries(Object.entries(work.output).filter(([k]) => mine?.fields.some((f) => f.key === k))) : work.draft?.values || work.values || {}
  const payload = {
    case: instance.inst?.display_name || instance.inst?.proc_inst_name || '', process: instance.def?.name || '',
    step: work.step ? { name: work.step.name, instruction: work.step.instruction || work.step.description || '', checkpoints: work.checkpoints || [], state: work.state, why: work.reason?.code || '', holders: work.holders || [] } : null,
    output: was.down ? {} : now,
    earlier: earlierText(was.history), ...(rows.length ? { company_rows: rows } : {}), ...(was.erased.length ? { erased: was.erased } : {}), ...(was.down ? { earlier_unread: true } : {}), who_can: whoText(work), question: words,
  }
  const LLM = await mod(deps, 'llm', '../llm.js')
  let out
  try {
    out = await LLM.chatJson(ASK_SYSTEM(), JSON.stringify(payload), { maxTokens: 1200, timeoutMs: 60_000 })
  } catch (e) {
    console.warn('[work] ask', e.message)
    const msg = L('답하지 못했어요 — 모델에 닿지 못했어요. 잠시 뒤 다시 물어 주세요.', "I couldn't answer — the model couldn't be reached. Ask again in a moment.")
    await S.addMessage(user.id, instance.threadId, 'agent', 'text', { text: msg }).catch(() => {})
    throw fail(502, msg, 'model')
  }
  const answer = String(out?.answer || '').trim().slice(0, 2000) || L('답할 거리를 찾지 못했어요.', "I couldn't find an answer.")
  await S.addMessage(user.id, instance.threadId, 'agent', 'text', { text: answer })
  return { answer }
}

// ---------- 「버림」: the case stopped and put away ----------
// Classic's 인스턴스 삭제 (process-gpt ProcessGPTBackend deleteInstance — bpm_proc_inst is_deleted · deleted_at; its trash can bring it back):
// the case leaves every list and board (they read is_deleted). Its open work items are cancelled as Lite cancels a moved case (lib/enums.js
// cancelSet — an agent does not go on working on a case nobody wants, a Home card does not stay). Behind a confirm on the screen; the reason
// goes in the case's conversation. The administrator, or a person with a step of the case open now.
export async function discard(user, instId, { reason = '' } = {}, deps = {}) {
  const { instance, work } = await workOf(user, instId, {}, deps)
  if (work.state === 'discarded') throw discarded()
  if (work.state === 'map' || work.map) throw fail(409, L('회사 프로세스 지도의 건은 버리지 않고 그 건 화면에서 멈춰요.', "A case of the company's process map is not discarded — it is stopped on its own page."), 'map')
  if (!work.canDiscard) throw fail(403, whyNot('discard'), 'not_allowed')
  const id = instance.inst.proc_inst_id
  const { cancelSet } = await import('../enums.js')
  // one statement (one transaction): the case is marked gone and its open steps stop together, or neither — and only once (two people
  // discarding at the same time: the second finds it gone)
  const [r] = await q(`with gone as (update bpm_proc_inst set is_deleted = true, deleted_at = now(), updated_at = now()
                         where proc_inst_id=$1 and tenant_id=$2 and coalesce(is_deleted,false) = false returning proc_inst_id),
                       stop as (update todolist set ${await cancelSet()}, updated_at = now()
                         where proc_inst_id in (select proc_inst_id from gone) and tenant_id=$2 and status::text not in ('DONE','CANCELLED') returning id)
                       select (select count(*) from gone)::int as gone, (select count(*) from stop)::int as stopped`, [id, T()])
  if (!r?.gone) throw discarded()
  await q(`update notifications set is_checked = true where tenant_id=$1 and url like $2`, [T(), `/routines/${encodeURIComponent(id)}%`]).catch(() => {})
  const why = String(reason || '').trim().slice(0, 1000)
  const S = await mod(deps, 'store', '../store.js')
  await S.addMessage(user.id, instance.threadId, 'user', 'text', { text: why ? L(`이 건을 버렸어요 — 까닭: ${why}`, `Discarded this case — why: ${why}`) : L('이 건을 버렸어요.', 'Discarded this case.') }).catch(() => {})
  const { emit } = await import('../bus.js')
  emit(user.id, 'process', { instId: id, type: 'changed' })
  console.log(`[work] discard ${id}`)
  return { ok: true, board: work.board || null }
}

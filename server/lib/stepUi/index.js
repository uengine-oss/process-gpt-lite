// 단계 입력 화면(스펙 step-ui-a2ui): 사람 단계에, 그 단계에 맞는 입력 화면을 모델이 A2UI v1.0 으로 만들어 준다 — 「지도에서 바로」 도는 건
// (ontology/mapengine.js)도, Process GPT 의 엔진이 도는 건(지도의 스냅샷 · 등록된 정의)도 (change process-board-case-flow D8 — 앞은 지도 건만이었다).
//   - 무엇이 그 화면에 있나: 칸(그 단계에서 적을 것)과 결정 단추. 결정 단추의 목록은 서버가 정의에서 읽어 정한다(ways.js) — 모델은 말과 자리만.
//     자기 양식이 있는 단계(등록된 정의)는 그 양식이 칸이고, 화면은 안내와 결정 단추다(mode 'form').
//   - 모델을 기다리지 않는다: 서버가 만든 기본 화면(plain.js)이 먼저 보이고, 만든 화면이 오면 바꾼다. 못 만들면 기본 화면 그대로.
// 엔진 · 일 정의 · 값의 약속은 그대로다:
//   - 언제 만드나: 사람 단계가 그 사람에게 열릴 때(mapengine.js toPerson), 에이전트가 초안을 다 썼을 때(run.js — 초안을 첫 값으로), 그리고
//     그 전에 누가 할 일을 열면 그때(todoView — 만드는 동안은 「만드는 중」). 엔진은 기다리지 않는다(부르고 잊는다).
//   - 무엇을 보고: 일 정의(설명 · 지시 · 남길 것 · 점검 항목) · 요청 · 앞 단계 결과 · 초안, 맡은 사람의 언어로(lang.js asUser).
//   - 어디에: pro_step_ui(sql/053) — 할 일 하나에 화면 하나. 양식 정의(form_def)가 아니다: 그 건 · 그 단계에서 한 번 쓰는 화면이다.
//   - 낼 때: 저장한 화면에 대고 다시 본다(values.js) — 맡은 사람만, 화면에 있는 버튼 · 키 · 꼴 · 검사. 값은 지금처럼 {<formId>: 값}, 그 옆에
//     다음 단계가 읽는 result(라벨: 값)와 무엇을 눌렀는지(a2ui).
//   - 못 만들면(꺼짐 · 모델 오류 · 검사에 두 번 걸림 · 비밀을 묻는 화면): 지금의 글 한 칸(결과) 그대로.
import crypto from 'node:crypto'
import { q } from '../supa.js'
import { config } from '../../config.js'
import { rules as skillRules } from '../ontology/discovery.js'
import { checkpointsOf } from '../ontology/checkpoints.js'
import { CATALOG_ID } from './catalogInfo.js'
import { checkAction } from './validate.js'
import { extraOf, readSubmit, resultText } from './values.js'
import * as DC from '../dayCalendar.js'
import { L, lang as asked } from '../lang.js'
import * as WY from './ways.js'
import { plainSurface, plainIdOf, isPlain } from './plain.js'
import { holds } from '../boards/permits.js'
import { fileIn, fileOf, knownFormat, typeOf, uploadedBy, wantedOf } from '../boards/deliverable.js'
import { listedOutputs, typedValues } from './fields.js'
import * as RF from './refs.js'

const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })
// (mapengine.js MAP_PREFIX — not imported: mapengine imports this module)
const isMapInst = (id) => String(id || '').startsWith('onto-map.')
const CLOSED = ['DONE', 'SUBMITTED', 'CANCELLED']

// the skill's switch and limits; PRO_STEP_UI=off|on wins (an install that wants none, a test that wants it)
export async function settings() {
  const R = (await skillRules().catch(() => ({}))).stepUi || {}
  const env = String(process.env.PRO_STEP_UI || '').trim().toLowerCase()
  return { ...R, enabled: env === 'off' ? false : env === 'on' ? true : R.enabled !== false }
}

// a person's step (a draft step too: the agent drafts, the person hands it in) — not an agent's own step
export function eligible(t) {
  if (!t || !(isMapInst(t.proc_inst_id) || t.proc_def_id)) return false
  return !t.agent_orch || String(t.agent_mode || '').toUpperCase() === 'DRAFT'
}
export const surfaceIdOf = (todoId) => `step_${String(todoId).replace(/[^0-9a-f]/gi, '')}`
const formIdOf = (t, act) => (String(act?.tool || '').startsWith('formHandler:') ? act.tool.slice(12) : `${t.activity_id}_form`)
const isDraftStep = (t) => String(t.agent_mode || '').toUpperCase() === 'DRAFT'
// the agent's draft for this step (run.js writes {result, title, summary} under the form id)
function draftOf(t, formId) {
  const d = t.draft?.[formId] || null
  return d && typeof d === 'object' && Object.keys(d).length ? d : null
}
// (its words only — a file the reviewer edits does not make the screen again)
const wordsOf = (draft) => Object.entries(draft || {}).filter(([, v]) => typeof v === 'string' && v.trim())
// what a screen was made from: the draft's words, the step's ways and what it fills in — any of them changed: made again
const basisOf = (draft, ctx) => crypto.createHash('sha1').update(JSON.stringify([wordsOf(draft), ctx.mode, ctx.W.ways.map((w) => [w.event, w.kind, w.cond || '']), (ctx.form?.fields || []).map((f) => f.key), ctx.listed.map((f) => [f.key, f.type, (f.options || []).map((o) => o.value)]), ...(ctx.refs.length ? [ctx.refs.map((r) => r.key)] : [])])).digest('hex').slice(0, 16)
// the person the step is for (a draft step lists the agent first)
function personOf(t, act) {
  return String(t.user_id || '').split(',').map((x) => x.trim()).filter((x) => x && x !== act?.agent)[0] || null
}
const staleAfter = (R) => Math.round(((R.timeoutMs || 45000) * (1 + (R.retries ?? 1))) / 1000) + 30

async function stepOf(t) {
  const [s] = await q(`select s.act, s.case_id, c.request, c.trigger, c.instances from pro_case_steps s left join pro_po_cases c on c.id = s.case_id where s.todo_id=$1`, [t.id])
  return s || null
}

// Is the definition read here (proc_def) the one the engine runs this case on? The engine takes the version the case was pinned to at its start
// once a newer one is saved, or the one put in use (completion database.py) — where any of them splits otherwise, no way is promised.
async function sameSplits(t) {
  const rows = await q(`select (v.definition->'sequences') = (d.definition->'sequences') as same from proc_def d
                        join proc_def_version v on v.proc_def_id = d.id and v.tenant_id = d.tenant_id
                        left join bpm_proc_inst i on i.proc_inst_id = $3
                        where d.id=$1 and d.tenant_id=$2 and v.definition is not null
                          and (v.arcv_id = i.proc_def_version or v.arcv_id = d.prod_version or v.version::text = d.prod_version
                               or v."timeStamp" = (select max(x."timeStamp") from proc_def_version x where x.proc_def_id = d.id and x.tenant_id = d.tenant_id))`, [t.proc_def_id, T(), t.proc_inst_id])
  return rows.every((r) => r.same !== false)
}

// Everything the screen of a step stands on, on either engine:
//   {act, formId, form, mode: 'full' (the screen's own fields) | 'form' (the step's own form stays), listed: the items its definition lists
//    (fields.js — [] none: the model makes the fields), fields: the plain screen's, W: ways.js, s}
// mapWays: the map's ways read otherwise (tests) · fresh: read the ways again (a hand-in) · me: who looks (the picked fields — refs.js; none: whose step it is)
//  refs: the fields picked from a table of the company's, drawn by the host · free: the definition lists nothing, the model makes the fields
export async function contextOf(t, { me = null, ...o } = {}) {
  const own = me ? null : personOf(t, null), who = me || (own && /^[0-9a-f-]{36}$/i.test(own) ? { id: own } : null)
  const [ctx, refs] = await Promise.all([readContext(t, o), who ? RF.refsOf(who, t) : {}])
  return RF.split(ctx, refs)
}
async function readContext(t, { fresh = false, mapWays = null } = {}) {
  const map = isMapInst(t.proc_inst_id)
  const s = await stepOf(t).catch(() => null)
  if (map) {
    const act = s?.act || {}
    const read = mapWays || (await import('../ontology/mapengine.js')).decisionOf
    let W, failed = false
    // (404: its process is no longer on the map — there is no way out to choose, now or later: the step is handed in as a plain one)
    try { W = WY.fromMap(await read(t.id, { fresh })) } catch (e) { console.warn('[step-ui] ways', e.message); failed = e.status !== 404; W = failed ? { source: 'map', sure: false, ways: [] } : WY.fromMap(null) }
    return { map, s, act, formId: formIdOf(t, act), form: null, mode: 'full', W, failed, ...itemsOf(act, t, null) }
  }
  const P = await import('../processes.js')
  const def = await P.getDefinition(t.proc_def_id)
  const act = def?.steps.find((x) => String(x.id) === String(t.activity_id)) || { id: t.activity_id, name: t.activity_name }
  const form = await P.getForm(act.formId)
  const formId = form?.id || act.formId || 'defaultform'
  const forms = await q('select id, fields_json from form_def where tenant_id=$2 and (proc_def_id=$1 or id = any($3))', [t.proc_def_id, T(), (def?.steps || []).map((s) => s.formId).filter(Boolean)]).catch(() => [])
  const formFields = new Map(forms.map((f) => [f.id, (f.fields_json || []).map((x) => x.key)]))
  // (a definition that could not be compared: nothing promised)
  const certain = form ? await sameSplits(t).catch((e) => { console.warn('[step-ui] versions', e.message); return false }) : true
  // what the case's other work items were handed in with: the engine reads an expression that names no form against all of it (completion get_all_input_data)
  const before = form ? await q(`select activity_id, output from todolist where tenant_id=$1 and root_proc_inst_id=(select coalesce(root_proc_inst_id, proc_inst_id) from todolist where id::text=$2) and id::text<>$2 and output is not null`, [T(), String(t.id)]).catch((e) => { console.warn('[step-ui] values', e.message); return null }) : []
  const W = WY.fromDefinition(def, act.id, form, { formFields, certain, others: WY.namesIn(before || []), reused: !before || before.some((r) => String(r.activity_id) !== String(t.activity_id) && r.output && typeof r.output === 'object' && Object.hasOwn(r.output, form?.id)) })
  // a step the map's snapshot made carries one 결과 field (and its decision): the screen's own fields take its place, as on the map; a step no
  // one drew a form for: the same. Any other form is its designer's and stays.
  const own = (form?.fields || []).filter((f) => !(W.pair && [WY.DECISION, WY.DECISION_WHY].includes(f.key)))
  const { isMapSnapshot } = await import('../ontology/classic.js')
  const full = !own.length || (isMapSnapshot(t.proc_def_id) && own.length === 1 && own[0].key === 'result')
  return { map, s, act, formId, form, mode: full ? 'full' : 'form', W, failed: false, ...(full ? itemsOf(act, t, own[0]?.text) : { listed: [], fields: [] }) }
}
function itemsOf(act, t, label) {
  const listed = listedOutputs(act.outputs, { isFile: knownFormat })
  return { listed, fields: listed.length ? listed : [{ key: 'result', name: label || L(`${t.activity_name} 결과`, `${t.activity_name} — result`), type: 'text' }] }
}
const plainOf = (t, ctx, values = {}) => (ctx.W.ways.length ? plainSurface({ surfaceId: surfaceIdOf(t.id), ways: ctx.W.ways, fields: ctx.fields.map((f) => ({ ...f, value: values[f.key] })) }) : null)
const cut = (s, n) => String(s || '').slice(0, n)

// what the model sees (input of prompts/step-ui.md)
export async function inputOf(t, ctx, draft, R, lang) {
  const C = R.inputChars || {}
  const { s, act, W } = ctx
  const req = s?.request || {}
  const { earlierOfCase } = await import('../ontology/runmode.js')
  const earlier = await earlierOfCase({ instances: s?.instances?.length ? s.instances : [t.proc_inst_id] }).catch(() => [])
  const file = wantedOf({ step: act, form: ctx.form })
  return {
    lang,
    today: new Date().toISOString().slice(0, 10),
    // (every weekday counted by the server — lib/dayCalendar.js, change weekday-from-date)
    calendar: await DC.readCalendarSafe(),
    step: t.activity_name,
    role: act.role || '',
    definition: { description: cut(act.description, 1500), instruction: cut(act.instruction, 1500), outputs: act.outputs || [], checkpoints: checkpointsOf(act) },
    request: { subject: cut(req.subject || s?.trigger?.subject, 300), body: cut(req.body, C.request ?? 1500), from: cut(req.sender || s?.trigger?.from, 200), customer: cut(req.customer, 200) },
    earlier: earlier.slice(-(C.earlierSteps ?? 5)).map((e) => ({ step: e.task, title: cut(e.title, 160), text: cut(e.text, C.earlier ?? 600) })),
    ...(draft ? { draft: { title: cut(draft.title, 200), summary: cut(draft.summary, 400), text: cut(draft.result || wordsOf(draft).filter(([k]) => !['title', 'summary'].includes(k)).map(([k, v]) => `${k}: ${v}`).join('\n'), C.draft ?? 3000) } } : {}),
    // the items to fill in, as the definition keeps them: an input for each, by its key
    ...(ctx.listed.length ? { fields: ctx.listed } : {}),
    // the decisions the server read from the definition: a Button for each, by its event
    ways: W.ways.map((w) => ({ event: w.event, label: w.label, ...(w.toName ? { goes_to: w.toName } : {}), ...(w.cond ? { condition: cut(w.cond, 300) } : {}),
      ...(['reject', 'finish'].includes(w.kind) ? { ends_the_case: true } : {}), ...(w.needsReason ? { host_asks_why: true } : {}) })),
    // the step's own form, drawn by the host above this screen
    // (and the fields picked from the company's tables: the host's too — refs.js)
    ...(ctx.mode === 'form' ? { form: (ctx.form?.fields || []).filter((f) => f.key !== W.field).map((f) => f.text || f.key) } : ctx.refs.length ? { form: ctx.refs.map((r) => r.name) } : {}),
    ...(file ? { file: { name: file.name, format: file.format } } : {}),
  }
}

const worthMaking = (ctx) => (ctx.mode === 'full' && !ctx.refOnly) || ctx.W.ways.length > 1

// Make (or make again) the screen of a work item. → 'ready' | 'fallback' | 'making' (someone else is on it) | null (not for this step)
export async function ensure(todoId, { redo = false, chatFn, odds } = {}) {
  const R = await settings()
  if (!R.enabled) return null
  const [t] = await q('select * from todolist where id=$1', [todoId])
  if (!t || !eligible(t) || CLOSED.includes(String(t.status))) return null
  const ctx = await contextOf(t)
  if (ctx.failed) return null
  // (its own form and one way on: the server's screen says it all — no model is asked)
  if (!worthMaking(ctx)) return null
  const { act, formId } = ctx
  const draft = draftOf(t, formId)
  const basis = basisOf(draft, ctx)
  const person = personOf(t, act)
  if (!person) return null
  // claim the row: a new one, or one that is not being made now (or was left half-made by a server that stopped)
  const [claimed] = await q(`insert into pro_step_ui (todo_id, tenant_id, proc_inst_id, status, catalog_id, basis, updated_at) values ($1,$2,$3,'making',$4,$5,now())
                             on conflict (todo_id) do update set status='making', basis=excluded.basis, errors=null, updated_at=now()
                               where pro_step_ui.status <> 'making' and ($6 or pro_step_ui.basis is distinct from excluded.basis or pro_step_ui.status <> 'ready')
                                  or pro_step_ui.updated_at < now() - make_interval(secs => $7)
                             returning todo_id`, [t.id, T(), t.proc_inst_id, CATALOG_ID, basis, !!redo, staleAfter(R)])
  if (!claimed) {
    const [have] = await q('select status from pro_step_ui where todo_id=$1', [t.id])
    return have?.status || null
  }
  const { asUser, langOf } = await import('../lang.js')
  const lang = await langOf(person).catch(() => 'ko')
  try {
    // (the ways' words in the person's language too)
    const mine = await asUser(person, () => contextOf(t))
    const input = await inputOf(t, mine, draft, R, lang)
    const { makeSurface } = await import('./generate.js')
    const judge = odds || (R.secretCheck === false ? null : (await import('../decide.js')).oddsOf)
    const out = await asUser(person, () => makeSurface(input, { surfaceId: surfaceIdOf(t.id), R, ways: mine.W.ways, fields: mine.listed, formOnly: mine.mode === 'form' || mine.refOnly, ...(chatFn ? { chatFn } : {}), odds: judge }), (await import('../usage.js')).jobOf('step_ui'))
    const status = out.msg ? 'ready' : 'fallback'
    await q(`update pro_step_ui set status=$2, surface=$3, lang=$4, model=$5, tries=$6, ms=$7, errors=$8, updated_at=now() where todo_id=$1`,
      [t.id, status, out.msg, lang, out.model || null, out.tries || 0, out.ms || null, out.errors?.length ? JSON.stringify(out.errors) : null])
    console.log(`[step-ui] 「${t.activity_name}」 ${status === 'ready' ? `화면 · 칸 ${out.inputs} · 버튼 ${out.buttons}` : `글 한 칸으로(${(out.errors || []).join(' / ').slice(0, 200)})`} — ${out.tries}번 · ${out.ms}ms`)
    return status
  } catch (e) {
    await q(`update pro_step_ui set status='fallback', errors=$2, updated_at=now() where todo_id=$1`, [t.id, JSON.stringify([e.message.slice(0, 300)])]).catch(() => {})
    console.warn('[step-ui]', t.activity_name, e.message)
    return 'fallback'
  }
}

// One at a time per work item on this server, without holding the caller (the engine, a page) — the promise is for tests
const inflight = new Map()
export function soon(todoId, opts = {}) {
  const id = String(todoId || '')
  if (!id) return Promise.resolve(null)
  if (inflight.has(id) && !opts.redo) return inflight.get(id)
  const p = (inflight.get(id) || Promise.resolve()).catch(() => {}).then(() => ensure(id, opts))
    .catch((e) => { console.warn('[step-ui]', e.message); return null })
    .finally(() => { if (inflight.get(id) === p) inflight.delete(id) })
  inflight.set(id, p)
  return p
}

// What the work item's view carries about its screen (GET /todos/:id · the work screen):
//   {uiPlain, ways, mode, …} always while the step is open — the server's own screen (plain.js), usable at once — and beside it
//   {ui, uiState: 'ready', uiLang} · {uiState: 'making', uiWait} · {uiState: 'fallback'} · no uiState (not made for this step now)
//   a step handed in: {ui, uiState: 'ready', uiLang, uiValues} when it was handed in through a made screen
// forms: also for a step with its own form (the work screen draws its buttons; the chat's card keeps the form's own 제출)
// may: false — nobody waits for the screen here (a viewer): nothing is made for them
// me (when someone looks): may — who may take the decision and each narrowed way · locked — the buttons this person may not press, computed now and
// never kept with the screen (lib/boards/wayRoles.js)
export async function viewFor(t, { me = null, ...o } = {}) {
  const v = await screenOf(t, { ...o, me, may: o.may ?? (!me || holds(me, t)) })
  if (!me || !v.uiPlain) return v
  const WR = await import('../boards/wayRoles.js')
  const m = await WR.mayDecide(me, t, { ways: v.ways, role: v.role, ...(o.holder === undefined ? {} : { holder: o.holder }) })
  return { ...v, may: m.may, locked: WR.lockedOf([v.uiPlain, v.ui], m) }
}
async function screenOf(t, { forms = false, may = true, mapWays = null, values = null, ctx: given = null, me = null } = {}) {
  if (!eligible(t)) return {}
  const [row] = await q('select status, surface, lang, basis, updated_at, extract(epoch from now() - updated_at)::int as age from pro_step_ui where todo_id=$1', [t.id])
  const closed = CLOSED.includes(String(t.status))
  if (closed) {
    const s = isMapInst(t.proc_inst_id) ? await stepOf(t) : null
    const vals = s ? t.output?.[formIdOf(t, s.act || {})] : Object.values(t.output || {}).find((v) => v?.a2ui)
    // (handed in on the plain screen: the made one was not what the person filled in)
    if (isPlain(vals?.a2ui?.surfaceId)) return {}
    return row?.status === 'ready' && row.surface?.createSurface?.components?.some((c) => c.value) ? { ui: row.surface, uiState: 'ready', uiLang: row.lang, uiValues: vals?.a2ui?.form || vals || null } : {}
  }
  if (String(t.status) !== 'IN_PROGRESS' && isMapInst(t.proc_inst_id)) return {}
  const ctx = given || await contextOf(t, { mapWays, me })
  if (ctx.mode === 'form' && !forms) return {}
  const draft = draftOf(t, ctx.formId)
  const base = { uiPlain: plainOf(t, ctx, values || draft || {}), uiMode: ctx.mode, role: ctx.act?.role || '', formId: ctx.formId, ways: ctx.W.ways, waysFailed: ctx.failed, fields: ctx.listed, refs: ctx.refs.map((r) => RF.asField(r, r)), waysAfter: ctx.W.after || [], waysSure: ctx.W.sure, wayField: ctx.W.field || null }
  if (ctx.failed) return base
  if (!worthMaking(ctx)) return base
  const R = await settings()
  const fits = row?.status === 'ready' && row.basis === basisOf(draft, ctx)
  if (!R.enabled) return fits ? { ...base, ui: row.surface, uiState: 'ready', uiLang: row.lang } : base
  const wait = R.waitSeconds ?? 60
  if (fits) return { ...base, ui: row.surface, uiState: 'ready', uiLang: row.lang }
  if (row?.status === 'fallback' && row.basis === basisOf(draft, ctx)) return { ...base, uiState: 'fallback' }
  if (row?.status === 'making' && row.age < staleAfter(R)) return { ...base, uiState: 'making', uiWait: wait }
  // a draft step whose draft is not written yet: made when the agent saves it (run.js)
  if ((isDraftStep(t) && !draft) || !may || !personOf(t, ctx.act)) return base
  // the first look, or the agent's draft came (or the ways changed) after the screen was made: made (again), the draft as its first values
  soon(t.id)
  return { ...base, uiState: 'making', uiWait: wait }
}

// Only the person the step is for hands it in
export function assertAssignee(me, todo) {
  if (!holds(me, todo)) throw Object.assign(err(403, L('이 단계를 맡은 사람만 낼 수 있어요.', 'Only the person this step is for can hand it in.')), { code: 'not_yours' })
}

// A hand-in through a screen (engine.js submitTodo, body.a2ui = the A2UI action): read against the screen — the made one as it is stored, or the
// server's own, built again — and against the step's ways as they are now → {values: what goes under the form's id, way}. ctx: contextOf(fresh)
export async function handIn({ me, todo, ctx, values, a2ui, reason = '' }) {
  if (!eligible(todo)) throw err(400, '이 단계는 입력 화면으로 내지 않아요.')
  assertAssignee(me, todo)
  if (ctx.failed) throw err(503, L('갈래를 읽지 못했어요 — 잠시 뒤 다시 내 주세요.', "The ways out couldn't be read — hand it in again in a moment."))
  const action = a2ui.action && typeof a2ui.action === 'object' ? a2ui.action : a2ui
  const shape = checkAction({ version: '1.0', action })
  if (!shape.ok) throw err(400, `보낸 동작의 꼴이 맞지 않아요(${shape.errors[0] || ''}).`)
  const plain = isPlain(action.surfaceId)
  const [row] = plain ? [] : await q(`select surface, lang from pro_step_ui where todo_id=$1 and status='ready'`, [todo.id])
  const surface = plain ? plainOf(todo, ctx) : row?.surface
  if (!surface) throw err(409, '이 단계의 입력 화면이 바뀌었어요 — 다시 열어 주세요.')
  // the way first: a button the step no longer has says so, whatever the fields hold
  const way = WY.takeWay(ctx.W, { event: action.name, reason })
  const R = await settings()
  const given = values && typeof values === 'object' && !Array.isArray(values) ? values : {}
  // (every way on hands the step in: its fields are checked whichever button the screen made its main one; a rejection asks only why)
  const read = readSubmit(surface, { values: given, action }, { maxValueChars: R.maxValueChars || 8000 }, { all: !['reject', 'back'].includes(way.kind) })
  // (what was picked from the company's tables: read again, its name the table's; a step refused with a rejection asks only why)
  const picked = ['reject', 'back'].includes(way.kind) ? {} : await RF.pickedOf(me, ctx.refs, given)
  const ticks = new Set(checkpointsOf(ctx.act))
  const ticked = Array.isArray(given.checkpointsChecked) ? given.checkpointsChecked.filter((x) => ticks.has(x)) : []
  // what was pressed, beside the values (D9 · 계약 I1): the way as the server knows it · form: what the screen's own components held, to show it again
  const free = ctx.free
  const { actId } = ctx.map ? await import('../ontology/run.js') : {}
  const record = { a2ui: { event: read.button.name, button: read.button.label, way: WY.wayRecord(ctx.W, way, actId), at: new Date().toISOString(),
    surfaceId: surface.createSurface.surfaceId, sourceComponentId: read.button.id, ...(ctx.mode === 'full' && !(free && plain) ? { form: read.values } : {}) } }
  // the step's items by the definition's keys · the fields a model made up only as words (result · extra) — never as items (D10)
  const lang = row?.lang || asked()
  const said = [...RF.linesOf(ctx.refs, picked), resultText(surface, read.values, read.button, lang)].filter(Boolean).join('\n')
  const words = ctx.mode === 'form' ? Object.fromEntries(Object.entries(given).filter(([k]) => !ctx.refs.some((r) => r.key === k))) : free && plain ? read.values
    : { ...(free ? { extra: extraOf(surface, read.values, lang) } : typedValues(ctx.listed, read.values)), result: said }
  return { way, values: { ...words, ...picked, ...(ticked.length ? { checkpointsChecked: ticked } : {}), ...record } }
}

// the step's fields by name, and its completion criteria (lib/stepCheck.js)
export const fieldsOf = (ctx) => (ctx.form?.fields?.length && ctx.mode === 'form' ? ctx.form.fields : [...ctx.listed, ...ctx.refs]).map((f) => ({ key: f.key, name: f.name || f.text || f.key }))
export const criteriaOf = (ctx) => checkpointsOf(ctx.act)

// The step's own file goes on with the hand-in: the one kept on the server (its draft — the reviewer's saved edits are there, work.js
// keepDocument), not an address the page sends. Any other file among the values is one the draft already holds, or one this person uploaded (a
// form's file field, the chat's card); an address of anywhere else is refused. me: null — the engine's own hand-in, with values of its own.
export function withFile(todo, ctx, values, me = null) {
  const d = draftOf(todo, ctx.formId) || {}
  const want = wantedOf({ step: ctx.act, form: ctx.form })
  const kept = fileIn(want, d), at = kept ? want?.key || kept.at : null
  const out = { ...values }
  if (me) {
    const fields = new Set([want?.key, ...(ctx.form?.fields || []).filter((f) => typeOf(f) === 'file').map((f) => f.key)].filter(Boolean))
    const had = [d, todo.output?.[ctx.formId] || {}].flatMap((x) => Object.values(x)).flat().map((x) => fileOf(x)?.url).filter(Boolean)
    const own = (v) => {
      const f = fileOf(v)
      if (f && had.includes(f.url)) return v
      if (!f || !uploadedBy(me, f.url)) throw Object.assign(new Error(L('내가 올린 파일만 넣을 수 있어요.', 'Only a file you uploaded can be used.')), { status: 400, code: 'not_uploaded' })
      return { ...f, ...(v.size ? { size: Number(v.size) || 0 } : {}), ...(v.type ? { type: String(v.type).slice(0, 200) } : {}) }
    }
    for (const [k, v] of Object.entries(out)) {
      if (k === at || v == null || v === '') continue
      const list = Array.isArray(v) ? v : [v]
      if (list.length && (fields.has(k) || list.some((x) => fileOf(x)))) out[k] = Array.isArray(v) ? v.map(own) : own(v)
    }
  }
  if (kept) out[at] = { ...d[kept.at], ...kept.file }
  return out
}

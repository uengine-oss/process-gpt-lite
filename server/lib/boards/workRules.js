// 지금 단계 업무 화면 — the rules without a database (change process-board-first-workitem-view, design.md D4 · D5). PO 12-25 녹화 2:11~4:40:
// 「해당 지금 단계에 있는 것만 나는 보려고 하는 거잖아 … 지금 현재 단계에서 승인이나 뭔가 액션을 하기 위한 화면」 · 「인스트럭션이 나와야 되고 …
// 에이전트한테 초안 맡긴 결과가 여기 있고 … 완료 기준 … 인풋 … 아웃풋 … 대화를 나누면서 … 아웃풋을 완성 … 수정하거나 억셉트 하는 밑에 의사결정 버튼」.
// A card of the board opens its instance's step where it is now; this reads which step, what that step asks, what the agent drafted, what came
// before it (the inputs) — and, when there is nothing for this person to hand in there, why the case is where it is (the recorded case: the
// board said 「비용 분석」 367 days, the step was done and the next one never started). Nothing here reads the meaning of what people or agents
// wrote (U1): states are the engine's own columns, the next steps are the definition's arrows.
import { OPEN_TODO, UNDERWAY, DONE_COLUMN, reachedOf } from './rules.js'
import { allowed } from './permits.js'
import { fileOf } from './deliverable.js'
import { isDecisionPair, DECISION } from '../stepUi/ways.js'
import { optionsOf } from '../stepUi/fields.js'

// a work item handed in that the engine has not taken on after this long has not moved on (the engine takes a hand-in on within seconds)
export const SUBMITTED_STALE_MS = 10 * 60_000

// Which step the screen opens on: the one asked for (the column the card was in — a parallel case is in several) when the case is there,
// else the first of its current steps that holds a work item of this person's, else its first current step.
// where: R.instanceStages → {stages, primary, closed}; mineAt: Set of the step keys where a work item is this person's
export function pickStep(where, { asked = '', mineAt = new Set() } = {}) {
  if (where.closed) return null
  if (asked && where.stages.includes(String(asked))) return String(asked)
  return where.stages.find((k) => mineAt.has(k)) || where.primary
}

// The newest work item of a step (the engine writes a new one when a step is reached again — a loop back): by when it started.
export function newestTodo(todos = [], activity) {
  const of = todos.filter((t) => String(t.activity_id) === String(activity))
  if (!of.length) return null
  const at = (t) => new Date(t.start_date || t.updated_at || 0).getTime() || 0
  return of.reduce((a, b) => (at(b) >= at(a) ? b : a))
}

// What comes after a step, by the definition's arrows: each next node (a step, a gateway — 갈림길 — or the end) with, for a gateway, the
// nodes after it. → [{id, name, kind, then?: [{id, name, kind}]}]
export function nextOf(def, stepId) {
  const nodes = new Map((def?.steps || []).map((s) => [String(s.id), s]))
  const flows = def?.flows || []
  const node = (id) => { const s = nodes.get(String(id)); return { id: String(id), name: s?.name || String(id), kind: s?.kind || 'event' } }
  const after = (id) => flows.filter((f) => String(f.source) === String(id)).map((f) => f.target)
  return after(stepId).map((id) => {
    const n = node(id)
    return n.kind === 'gateway' ? { ...n, then: after(id).map(node) } : n
  })
}

// Why the case is where it is for this person, at the step the screen shows. inp:
//   inst: {status, current_activity_ids}, step: {id, kind}, todo: its newest work item (or null), mine: this person hands it in now,
//   held: a step of a map case waiting for its owner's 「진행」, running: an agent holds it now, others: the instance's other open work items,
//   now: ms
// → {code, at?}
//   closed — the case finished · mine — this person's to hand in · held — waits for 「진행」 on the map · not_reached — the engine has not come here
//   no_todo — the engine says the case is here, but made no work item for it · submitted — handed in, the engine is taking it on
//   not_advanced — done (or handed in long ago), and the case did not move on: nothing else is open · waiting — done; another step of the case
//   is still open (a parallel part) · agent_failed · agent_running · agent_queued — an agent's step · others — a person's step, not this one's
export function explain({ inst = {}, step = {}, todo = null, mine = false, held = false, running = false, others = [], now = Date.now() } = {}) {
  if (String(inst.status || '') === 'COMPLETED') return { code: 'closed' }
  if (mine) return { code: 'mine' }
  const current = (inst.current_activity_ids || []).map(String)
  if (!todo) return { code: current.includes(String(step.id)) ? 'no_todo' : 'not_reached' }
  if (held) return { code: 'held' }
  const st = String(todo.status || '')
  const doneAt = new Date(todo.end_date || todo.updated_at || todo.start_date || 0).getTime() || null
  const othersOpen = others.filter((t) => String(t.id) !== String(todo.id) && (UNDERWAY.includes(String(t.status)) || (OPEN_TODO.includes(String(t.status)) && reachedOf(t, inst))))
  if (st === 'SUBMITTED' && (!doneAt || now - doneAt < SUBMITTED_STALE_MS)) return { code: 'submitted', at: doneAt }
  if (st === 'DONE' || st === 'SUBMITTED' || st === 'CANCELLED') {
    if (othersOpen.length) return { code: 'waiting', at: doneAt, on: [...new Set(othersOpen.map((t) => String(t.activity_id)))] }
    // (a step someone cancelled: the case did not move on either, but its values are not handed in again — no 「다시 진행」, actionsFor)
    return st === 'CANCELLED' ? { code: 'not_advanced', at: doneAt, cancelled: true } : { code: 'not_advanced', at: doneAt }
  }
  // still open: an agent's step (the agent finishes it — a draft step is the person's, the agent only writes its draft), else a person's
  const agentDoes = !!todo.agent_orch && String(todo.agent_mode || '').toUpperCase() !== 'DRAFT'
  if (agentDoes) {
    if (st === 'IN_PROGRESS' && String(todo.draft_status || '') === 'FAILED') return { code: 'agent_failed' }
    if (running) return { code: 'agent_running', at: new Date(todo.start_date || 0).getTime() || null }
    return { code: 'agent_queued', at: new Date(todo.start_date || todo.updated_at || 0).getTime() || null }
  }
  if (!reachedOf(todo, inst)) return { code: 'not_reached' }
  return { code: 'others' }
}

// The actions each reading offers (the screen draws them; the server checks them again when pressed):
//   resend — hand the finished step in to the engine again (its own hand-in, the same values), so the engine takes the case on from there:
//            not_advanced only (not a cancelled step's), for the company's administrator, the step's own person or a participant of the case
//   notify — tell the company's administrators where the case is stuck (a Home card each): a stuck reading, for someone who is not one
//   retry  — an agent step that stopped on an error back in the agent queue (lib/stepRetry.js — the instance page's 「다시 시도」)
//   release — a case of the company's process map holding the step for its owner's 「진행」 (held): the map's own 「진행」 (POST /ontology/steps/
//            :id {action: go} — lib/ontology/runmode.js decide), for the case's owner or an administrator, once someone holds the step
//            (change process-board-map-bpmn D4)
// A case of the map (map): no 「다시 진행」 — its engine does not take a finished step again (lib/engine.js resubmitTodo refuses it); it moves on
// from its own page (옮기기 · 되감기) and the map's sweep takes a stalled map case on (mapengine.js sweepMap).
// offered (change process-board-case-flow D12): every action that stands at this reading, whoever looks — the screen shows the ones this person may
// not press too, off and with who may; actionsFor keeps those they may. Who may: permits.js, the one table.
export function offeredFor(code, { admin = false, cancelled = false, map = false, release = false } = {}) {
  return actionsFor(code, { admin, involved: true, cancelled, map, release })
}
const STUCK = ['not_advanced', 'no_todo', 'agent_queued', 'agent_failed']
export function actionsFor(code, { admin = false, involved = false, cancelled = false, map = false, release = false } = {}) {
  const out = []
  if (code === 'agent_failed' && allowed('retry', { admin, party: involved })) out.push('retry')
  if (code === 'not_advanced' && !cancelled && !map && allowed('resend', { admin, party: involved })) out.push('resend')
  if (code === 'held' && release) out.push('release')
  if (STUCK.includes(code) && !admin) out.push('notify')
  return out
}

// ---------- a case of the company's process map (change process-board-map-bpmn, design.md D4) ----------
// A case the map runs itself has no definition: its steps are its work items as the instance page reads them (lib/ontology/mapengine.js
// instanceSteps — one per work item made, in the order made). As a definition's steps for the screen: one per step, the first time it was made
// → [{id, name, kind, role}]
export function mapStepsOf(steps = []) {
  const out = new Map()
  for (const s of steps) {
    const id = String(s.activityId || '')
    if (id && !out.has(id)) out.set(id, { id, name: s.name || id, kind: s.kind === 'agent' ? 'agent' : 'human', role: s.role || '' })
  }
  return [...out.values()]
}
// what a map step hands in (mapengine.js todoView): one 「<step> 결과」 — the earlier steps' tabs name their values so → historyOf's forms
export const mapFormsOf = (todos = []) => Object.fromEntries(todos.map((t) => [String(t.activity_id), { id: null, fields: [{ key: 'result', text: `${t.activity_name || t.activity_id} 결과` },
  { key: 'decision', text: '결정' }, { key: 'decision_reason', text: '결정한 까닭' }] }]))
// a case a person's 「거부」 ended (its history's last line — mapengine.js completeCase): where and why, for the closed screen
export function rejectedOf(history) {
  const h = (Array.isArray(history) ? history : []).at(-1)
  return h?.state === 'rejected' ? { rejected: { step: h.task || '', why: h.reason || '' } } : {}
}
// the request as the first step's output (change process-board-case-flow D2): in the form's one long text field, when it is still empty
// (a request whose words start with its title says them once)
export const requestText = (r) => [r?.subject, r?.body].map((x) => String(x || '').trim()).filter((x, i, a) => x && !(i === 0 && a[1]?.startsWith(x))).join('\n\n')
export function intakeValue(form, request, values = {}) {
  const f = (form?.fields || []).filter((x) => String(x.type || '').replace(/-field$/, '') === 'textarea')
  const text = requestText(request)
  return f.length === 1 && text && !values[f[0].key] ? { [f[0].key]: text } : null
}
// The request a case of the map started with (the case's row — a map case has no 요청 접수 step to carry it: lib/ontology/run.js caseIntake),
// as the oldest of the inputs: its plain values by the names the start card asks them with. null: nothing in it.
const REQUEST_LABEL = { subject: '제목', body: '내용', customer: '고객', sender: '보낸 사람' }
export function requestTab(request, at = null) {
  const r = request && typeof request === 'object' ? request : {}
  const fields = Object.entries(r).filter(([, v]) => v != null && v !== '' && typeof v !== 'object')
    .map(([k, v]) => ({ key: k, label: REQUEST_LABEL[k] || k, kind: 'text', text: String(v).slice(0, 6000), cut: String(v).length > 6000 }))
  return fields.length ? { todoId: 'request', activity: 'request', name: '요청', by: null, at: at || null, agent: false, fields } : null
}

// What the agent drafted for the step (a draft step — agent_mode DRAFT: the agent writes, the person hands in): the draft's values of the
// step's form ({formId: {field: value}} — sometimes flat), only the form's fields and the agent's own check of the checkpoints. null: no draft.
export function draftOf(todo, form) {
  const d = todo?.draft
  if (!d || typeof d !== 'object') return null
  const vals = form?.id && d[form.id] && typeof d[form.id] === 'object' ? d[form.id] : d
  const keys = new Set((form?.fields || []).map((f) => f.key))
  const values = Object.fromEntries(Object.entries(vals).filter(([k, v]) => (keys.size ? keys.has(k) : true) && v != null && v !== ''))
  const check = ['checkpointCheck', 'doneCheck', 'checkpoints'].reduce((o, k) => (vals[k] != null ? { ...o, [k]: vals[k] } : o), {})
  if (!Object.keys(values).length && !Object.keys(check).length) return null
  return { values, check }
}

// What came before the step, one tab each (PO 12-25 피드백 「소프트웨어 공장 UI 처럼 한 워크아이템을 열면 기존 단계의 산출물들이 탭으로 열려서 쉽게
// 검토가능하게」 — the change board's 문서 tabs): every earlier step that was handed in (DONE · SUBMITTED, not a cancelled one), its newest work
// item only (a step reached again — a loop back — shows what it gave last), newest first, with what it gave: the step's form fields in the
// form's order with their names (a value the form does not name, after them), a file as a file, the result document link. The step's own
// work item is not one of them (its draft is the 「이 단계」 tab). A long text is cut for the screen.
//   todos: the instance's work items (getInstance), forms: step id → {id, fields}, exclude: the step's own work item id, outputs: step id → what
//   the definition says the step leaves ([{key, name}] — a file's name)
// → [{todoId, activity, name, by, at, agent, fields: [{key, label, kind: 'text'|'file', text?, file?}]}]
const META = new Set(['checkpointCheck', 'doneCheck', 'checkpoints', 'checkpointsChecked', 'worktree', 'media', 'cliagents_session_id', 'replay_limited', 'text', 'lite_cancelled', 'documentVersions', 'a2ui'])
export function historyOf(todos = [], forms = {}, { exclude = null, textMax = 6000, outputs = {} } = {}) {
  const at = (t) => new Date(t.end_date || t.updated_at || t.start_date || 0).getTime() || 0
  const latest = new Map()
  for (const t of todos) {
    if (!['DONE', 'SUBMITTED'].includes(String(t.status)) || String(t.id) === String(exclude || '')) continue
    const was = latest.get(String(t.activity_id))
    if (!was || at(t) >= at(was)) latest.set(String(t.activity_id), t)
  }
  return [...latest.values()].sort((a, b) => at(b) - at(a)).map((t) => {
    const form = forms?.[t.activity_id] || null
    const out = t.output && typeof t.output === 'object' ? t.output : {}
    const vals = form?.id && out[form.id] && typeof out[form.id] === 'object' ? out[form.id] : Object.values(out).find((v) => v && typeof v === 'object' && !Array.isArray(v) && !v.url) || out
    const one = (key, label, v) => {
      if (v == null || v === '' || META.has(key)) return null
      const f = fileOf(v)
      if (f) return { key, label, kind: 'file', file: f }
      // (a row picked from the company's tables: by its name)
      if (typeof v === 'object' && !(v.id && typeof v.name === 'string')) return null
      const s = typeof v === 'object' ? v.name : String(v)
      return { key, label, kind: 'text', text: s.slice(0, textMax), cut: s.length > textMax }
    }
    // (a choice by its words)
    const said = (f, v) => optionsOf(f.items).find((o) => o.value === String(v))?.label ?? v
    const viaA2ui = !!vals.a2ui && vals.result != null
    // (a form of the decision alone: 「결과」 says what was chosen, beside the step's items)
    const pairOnly = viaA2ui && isDecisionPair(form) && form.fields.length === 2
    const named = (form?.fields || []).filter((f) => !(pairOnly && f.key === DECISION)).map((f) => one(f.key, f.text || f.key, said(f, vals[f.key]))).filter(Boolean)
    const keys = new Set((form?.fields || []).map((f) => f.key))
    // (handed in through the step's input screen — lib/stepUi: 「결과」 already says every field by its name; the screen's own keys are not repeated)
    const viaScreen = viaA2ui && (!form || pairOnly || keys.has('result'))
    if (viaScreen && !keys.has('result')) named.unshift(one('result', '결과', vals.result))
    const nameOf = (k, v) => (outputs?.[t.activity_id] || []).find((o) => o?.key === k)?.name || (viaScreen && fileOf(v) ? '문서' : k.replace(/_/g, ' '))
    const rest = Object.entries(vals).filter(([k, v]) => !keys.has(k) && (!viaScreen || fileOf(v))).map(([k, v]) => one(k, nameOf(k, v), v)).filter(Boolean)
    const fields = [...named, ...rest]
    if (t.output_url) fields.push({ key: 'output_url', label: '결과 문서', kind: 'file', file: { name: '결과 문서', url: t.output_url } })
    return { todoId: String(t.id), activity: String(t.activity_id), name: t.activity_name || String(t.activity_id), by: t.username || null, at: at(t) || null,
      agent: !!t.agent_orch && String(t.agent_mode || '').toUpperCase() !== 'DRAFT', fields }
  })
}

// 「피드백 보내기」 goes to whoever writes the step's output: the engine's agent when the step has one (agent_mode DRAFT · COMPLETE — Classic's
// agent feedback: todolist.feedback gets the line and draft_status FB_REQUESTED, the agent worker takes the step again and redoes it with the
// line as its instruction — process-gpt AgentMonitor · deepagents executor), else the conversation's model rewrites the screen's form.
export const agentWrites = (todo) => ['DRAFT', 'COMPLETE'].includes(String(todo?.agent_mode || '').toUpperCase())
// the lines sent so far on a work item (todolist.feedback — Classic writes [{time, content, user_id}]) → [{at, text, by}], oldest first
export function feedbackOf(raw) {
  let list = raw
  if (typeof list === 'string') { try { list = JSON.parse(list) } catch { list = [] } }
  if (!Array.isArray(list)) return []
  return list.map((x) => (x && typeof x === 'object' ? { at: new Date(x.time || 0).getTime() || null, text: String(x.content ?? ''), by: x.user_id ? String(x.user_id) : null } : { at: null, text: String(x ?? ''), by: null }))
    .filter((x) => x.text.trim())
}

// 「버림」: the company's administrator, or a person with a step of the case open now (the one working on it) — not someone who only watches;
// never a finished case (nothing left to stop) or a case of the company's process map (it has no 버림: Classic's is_deleted would leave its
// case row running and the map's sweep could take it on again — it is stopped on its own page, 멈추기)
export const canDiscard = ({ admin = false, mineOpen = false, closed = false, map = false } = {}) => !closed && !map && allowed('discard', { admin, opener: mineOpen })

// The person's values for the screen's form from a redraft the model wrote: only the form's own fields, a choice only one of its options,
// a number only a number; anything else is dropped (the screen keeps what it had). → {values, changed: [keys]}
export function cleanRedraft(fields = [], before = {}, proposed = {}) {
  const values = { ...before }
  const changed = []
  const opts = (f) => (f.items || []).map((o) => (typeof o === 'object' ? (o.key !== undefined ? String(o.key) : Object.keys(o)[0]) : String(o)))
  for (const f of fields) {
    if (!(f.key in (proposed || {}))) continue
    let v = proposed[f.key]
    const kind = String(f.type || 'text').replace(/-field$/, '')
    if (v == null) continue
    if (kind === 'file' || f.readonly === true || f.readonly === 'true' || f.disabled === 'true') continue
    if (kind === 'radio' || kind === 'select') { v = String(v); if (!opts(f).includes(v)) continue }
    else if (kind === 'multiselect' || (kind === 'checkbox' && f.items)) { if (!Array.isArray(v)) continue; v = v.map(String).filter((x) => opts(f).includes(x)) }
    else if (kind === 'number') { const n = Number(v); if (!Number.isFinite(n)) continue; v = n }
    else if (kind === 'boolean' || kind === 'checkbox') v = v === true || v === 'true'
    else v = typeof v === 'string' ? v : JSON.stringify(v)
    if (JSON.stringify(values[f.key] ?? '') !== JSON.stringify(v)) changed.push(f.key)
    values[f.key] = v
  }
  return { values, changed }
}

export { DONE_COLUMN }

// 사람 단계에서 고를 수 있는 길 — 입력 화면의 결정 단추는 여기서만 나온다 (change process-board-case-flow, design.md D8 · D9). 어느 엔진의 건이든 한 모양:
//   {event, kind, label, to?, toName?, cond?, needsReason?, value?, roles?}   (roles: only people of these roles among the step's holders — D12)
// 모델은 이 목록을 받아 말과 자리를 정할 뿐이다: 검사(validate.js)가 이 이벤트들이 하나씩, 빠짐없이, 더함 없이 있는지 보고, 낸 뒤에도 서버가
// 지금의 목록에 대고 다시 본다(index.js handIn). 길이 하나면 이벤트 「submit」 하나.
//   map   — 지도에서 바로: 지도의 갈래(mapengine.js decisionOf). 고른 길이 그대로 다음 단계가 된다.
//   form  — 양식에 고르기 칸이 있는 단계: 그 보기가 단추다. 정의의 갈림길이 그 칸을 모델 없이 셈하는 식이면(conditionFunction — cond.js) 보기마다
//           어디로 가는지까지 안다(sure). 식이 아니라 글로 적힌 조건이면 엔진의 모델이 읽어 정하므로 어디로 가는지 약속하지 않는다.
//   one   — 갈림길이 없거나, 엔진이 낸 값을 읽어 정하는 단계: 내기 하나. (after: 엔진이 읽을 길과 조건 — 화면이 그대로 말한다)
import crypto from 'node:crypto'
import { L } from '../lang.js'
import { labelFor } from '../ontology/decision.js'
import { evalCond, scopeOf } from './cond.js'

export const wayEvent = (x) => `way_${crypto.createHash('sha1').update(String(x)).digest('hex').slice(0, 10)}`
export const ONE = 'submit'
const plainType = (t) => String(t || '').replace(/-field$/, '')
const optionsOf = (f) => (f.items || []).map((it) => (it && typeof it === 'object' ? (it.key !== undefined ? [it.key, it.label ?? it.key] : Object.entries(it)[0]) : [it, it])).filter(Boolean).map(([value, label]) => ({ value: String(value), label: String(label) }))
const pickFields = (form) => (form?.fields || []).filter((f) => ['radio', 'select'].includes(plainType(f.type)) && f.items?.length)

// a snapshot step's decision (run.js contractOf): the pair of fields it adds — the choice, and why it was rejected
export const DECISION = 'decision', DECISION_WHY = 'decision_reason'
export const isDecisionPair = (form) => { const k = new Set((form?.fields || []).map((f) => f.key)); return k.has(DECISION) && k.has(DECISION_WHY) }

export const oneWay = () => [{ event: ONE, kind: 'go', label: L('승인', 'Approve') }]

// the map's ways (decision.js optionsOf) as the screen's
export const fromMap = (options) => (options?.length ? { source: 'map', sure: true, ways: options.map((o) => ({ ...o, event: wayEvent(o.to), toName: o.to === '__end__' ? null : o.to })) } : { source: 'one', sure: true, ways: oneWay() })

const J = (v) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v || '{}') || {} } catch { return {} } }
const isTrue = (v) => v === true
// the roles a way names (a sequence's property, the map way's): a list of names, or one name
export const rolesOf = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).map((x) => String(x || '').trim()).filter(Boolean)

// The exclusive gateway right after a step: → {gate, outs: [{id, target, name, cond, fn, priority, isDefault}]} | null (one way on, or a part done
// side by side). seqs: the definition's sequences as they are kept.
export function gateAfter(def, stepId) {
  const kind = new Map((def?.steps || []).map((s) => [String(s.id), s]))
  const after = (id) => (def?.flows || []).filter((f) => String(f.source) === String(id))
  const outs = after(stepId)
  if (outs.length !== 1) return null
  const g = kind.get(String(outs[0].target))
  if (g?.kind !== 'gateway' || !['exclusiveGateway', 'xor', 'xorGateway'].includes(String(g.type))) return null
  const ways = after(g.id).map((f) => {
    const p = J(f.properties)
    const n = kind.get(String(f.target))
    return { id: String(f.id || ''), target: String(f.target), name: n?.name || String(f.target), end: n ? n.kind === 'end' : true, way: typeof p.way === 'string' ? p.way : '', cond: f.condition || '', fn: typeof p.conditionFunction === 'string' ? p.conditionFunction.trim() : '',
      roles: rolesOf(p.roles), priority: Number.parseInt(p.priority, 10) || 0, isDefault: ['default', 'isDefault', 'defaultFlow', 'default_flow'].some((k) => isTrue(p[k])) }
  })
  return ways.length > 1 ? { gate: String(g.id), outs: ways } : null
}

// Which way each option of a choice field takes, as the engine computes it — or null when it cannot be told for certain:
//   every way carries an expression (a way with words only is read by the engine's model; one with nothing counts as true), each option makes
//   exactly one of them true (or none, and there is a default), and an expression that names no form cannot also be met by another form's
//   field of the same name.
export function takenBy(field, form, gate, { formIds = [], shared = () => false } = {}) {
  if (!gate?.outs.length || gate.outs.some((o) => !o.fn)) return null
  const out = new Map()
  for (const { value } of optionsOf(field)) {
    const met = []
    for (const o of gate.outs) {
      const { scope, expr } = scopeOf(o.fn, formIds)
      if (scope && scope !== form.id) return null
      if (!scope && shared(field.key)) return null
      const r = evalCond(expr, { [field.key]: value })
      if (r === null) return null
      if (r) met.push(o)
    }
    let way = met.length === 1 ? met[0] : null
    if (met.length > 1) {
      const top = [...met].sort((a, b) => a.priority - b.priority)
      if (top[0].priority === top[1].priority) return null
      way = top[0]
    }
    if (!met.length) way = gate.outs.find((o) => o.isDefault) || null
    if (!way) return null
    out.set(value, way)
  }
  return out
}

// A definition's step (Process GPT's engine): its form's choice, and where each option goes when that is certain.
// def: processes.js getDefinition · form: getForm · formFields: Map(formId → [field keys]) of the definition's forms · certain: the definition read
// here is the one the engine runs this case on (index.js)
export function fromDefinition(def, stepId, form, { formFields = new Map(), certain = true } = {}) {
  const gate = gateAfter(def, stepId)
  const ids = [...new Set([...formFields.keys(), form?.id].filter(Boolean))]
  const shared = (key) => [...formFields].some(([id, keys]) => id !== form?.id && keys.includes(key))
  const after = gate ? gate.outs.map((o) => ({ to: o.end ? null : o.name, cond: o.cond || (o.fn ? scopeOf(o.fn, ids).expr : '') })) : []
  const fields = pickFields(form)
  const pair = isDecisionPair(form)
  const sureFor = (f) => (gate ? takenBy(f, form, gate, { formIds: ids, shared }) : null)
  // the field the split reads, else the form's first choice (its own buttons as before)
  const hit = fields.map((f) => [f, sureFor(f)]).find(([, m]) => m)
  const f = hit?.[0] || fields[0]
  if (!f) return { source: 'one', sure: !gate, ways: oneWay(), after }
  // (a definition that is not surely the one the case runs on: where a choice goes is not said — whom a way is for still counts)
  const read = hit?.[1] || null, map = certain ? read : null
  return {
    source: 'form', field: f.key, sure: !!map || !gate, after: map ? [] : after, pair,
    ways: optionsOf(f).map(({ value, label: written }) => {
      const w = map?.get(value) || null, roles = read?.get(value)?.roles || []
      // (a snapshot's ways say what they are — run.js contractOf; any other definition's: on, or to the end)
      const kind = pair && w?.way ? w.way : w?.end ? 'finish' : 'go'
      const rejects = pair && kind === 'reject'
      // (the form keeps the words of whoever started the first case; the button says it in the viewer's language)
      const label = (pair && w?.way && labelFor(value, kind, w.name)) || written
      return { event: wayEvent(`${f.key}=${value}`), kind, label, value, ...(w ? { to: w.target, toName: w.end ? null : w.name, cond: w.cond || '' } : {}), ...(rejects ? { needsReason: true } : {}), ...(roles.length ? { roles } : {}) }
    }),
  }
}

// a way as the step's record keeps it (계약 I1): {kind, toId, toName} — where it goes only when that is certain · actId: a map step's activity id
export const wayRecord = (W, w, actId = (x) => x) => ({ kind: w.kind, toId: w.to == null ? null : w.to === '__end__' ? '__end__' : W.source === 'map' ? actId(w.to) : w.to, toName: w.toName ?? null, ...(w.reason ? { reason: w.reason } : {}) })

const refuse = (status, message, code) => Object.assign(new Error(message), { status, code })
export const REASON_MAX = 1000
// what was pressed (an event) or handed in as a value, against the ways as they are now → the way, with its reason | throws {status, code}
export function takeWay(W, { event = null, value = null, reason = '' } = {}) {
  const w = W.ways.find((x) => (event != null ? x.event === event : x.value !== undefined && x.value === String(value ?? '')))
  if (!w) {
    if (event == null && (value == null || value === '')) throw refuse(400, L('어느 길로 갈지 골라 주세요.', 'Choose which way to go.'), 'decision')
    throw refuse(409, L('그 길은 이 단계에서 더 고를 수 없어요 — 화면을 다시 읽어 주세요.', "That way can't be taken from this step any more — read the screen again."), 'no_way')
  }
  const why = String(reason || '').trim().slice(0, REASON_MAX)
  if (w.needsReason && !why) throw refuse(400, L('거부하는 까닭을 적어 주세요.', 'Say why you reject it.'), 'reason')
  return { ...w, ...(why ? { reason: why } : {}) }
}

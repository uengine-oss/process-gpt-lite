// 업무 원장 — 이벤트를 접어 지금 상태로(design.md R1 · R3 · R5 · R7). DB 를 모른다: 같은 이벤트를 같은 차례로 접으면 늘 같은 상태가 된다.
//   event = {seq, kind, at, started_at, actor, actor_kind, case_id, step_id, step_name, todo_id, body, data: [{object_id, type, vals, base, bad}]}
//   state = {objects: Map id → 대상, issues: Map key → 확인할 것, cases: Map case_id → 건}
//   대상의 meta[항목] = {seq, at, by: 'step'|'hand', step, todo, actor} | {seq, at, erased} — 지금 값이 어디서 왔는지
// 값은 이벤트의 data 에만 있고 봉투(body)에는 없다 — 지워 달라는 요청에 값만 줄일 수 있게. 이벤트가 건드린 대상은 모두 data 에 한 줄씩 있다.
import crypto from 'node:crypto'

const has = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k)
const time = (t) => (t ? new Date(t).getTime() : 0)
// keys in one order: what jsonb gives back and what was sent compare the same
const canon = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : Array.isArray(v) ? v.map(canon) : v ?? '')
export const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b))
export const emptyState = () => ({ objects: new Map(), issues: new Map(), cases: new Map(), touched: new Set(), casesTouched: new Set() })
export const pairKey = (a, b) => `same:${[a, b].sort().join(':')}`

// one object per case: the same id wherever and whenever it is read
export function caseObjectId(recordId, type, caseId) {
  const h = crypto.createHash('sha1').update(`${recordId} ${type} ${caseId}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

// an object merged into another is that other one from then on
export function finalId(state, id) {
  for (let i = 0; i < 20; i++) { const o = state.objects.get(id); if (!o?.merged_into) return id; id = o.merged_into }
  return id
}

function ensure(state, id, type, ev, via) {
  let o = state.objects.get(id)
  if (!o) {
    o = { id, type, vals: {}, meta: {}, active: true, gone: null, merged_into: null, via, cases: [], seq: 0, created_at: ev.at, created_by: ev.actor || null }
    state.objects.set(id, o)
  }
  return o
}
// (times as text, as they are stored: a state folded again compares the same)
const issue = (state, ev, key, kind, object_id, field, detail) => state.issues.set(key, { key, kind, object_id: object_id || null, field: field || null, detail: 'at' in detail ? { ...detail, at: new Date(detail.at).toISOString() } : detail, seq: ev.seq })
const clearObject = (state, id, field = null) => { for (const [k, x] of state.issues) if ((x.object_id === id || k.startsWith('same:') && k.includes(id)) && (field === null || x.field === field)) state.issues.delete(k) }

function setActive(state, o) {
  const cancelled = o.via === 'step' && o.cases.length > 0 && o.cases.every((c) => state.cases.get(c)?.state === 'cancelled')
  const gone = o.merged_into ? 'merged' : ['removed', 'erased'].includes(o.gone) ? o.gone : cancelled ? 'cancelled' : null
  o.gone = gone
  o.active = !gone
}

function put(o, k, v, ev, by) {
  if (v === '') delete o.vals[k]; else o.vals[k] = v
  o.meta[k] = { seq: ev.seq, at: new Date(ev.at).toISOString(), by, ...(ev.step_id ? { step: ev.step_id, name: ev.step_name } : {}), ...(ev.todo_id ? { todo: ev.todo_id } : {}), ...(ev.actor ? { actor: ev.actor } : {}) }
}

// a value a finished step leaves
function stepValue(state, o, k, v, ev) {
  const m = o.meta[k]
  if (m?.erased && time(ev.at) <= time(m.at)) return // asked to be erased after it was written: it does not come back
  if (m && !m.erased) {
    const again = m.by === 'step' && m.todo === ev.todo_id
    if (v === '' && !again) return // a step that left the field blank says nothing about what another one wrote
    if (m.by === 'hand' && time(ev.started_at || ev.at) < time(m.at)) {
      // a person corrected it after this step had begun: the correction stays, and both are shown
      if (!same(o.vals[k] ?? '', v)) issue(state, ev, `edit:${o.id}:${k}`, 'conflict', o.id, k, { sent: v, by: 'step', step: ev.step_name || ev.step_id, actor: ev.actor || null, at: ev.at, what: 'step' })
      return
    }
    if (m.by === 'step' && !again && time(ev.at) < time(m.at)) return // read late: the later step's value stays
  } else if (v === '') return
  put(o, k, v, ev, 'step')
  state.issues.delete(`bad:${o.id}:${k}`)
  state.issues.delete(`edit:${o.id}:${k}`)
}

export function apply(state, ev) {
  const body = ev.body || {}
  const touch = (id) => { const o = state.objects.get(id); if (o) { o.seq = ev.seq; state.touched.add(id) } }
  const caseOf = () => {
    if (!ev.case_id) return null
    let c = state.cases.get(ev.case_id)
    if (!c) { c = { case_id: ev.case_id, state: 'running', rev: 0, links: {}, insts: ev.inst_id ? [ev.inst_id] : [], started_at: null, ended_at: null }; state.cases.set(ev.case_id, c) }
    state.casesTouched.add(ev.case_id)
    return c
  }
  if (ev.kind === 'step') {
    const c = caseOf()
    if (c && ev.inst_id && !c.insts.includes(ev.inst_id)) c.insts = [...c.insts, ev.inst_id]
    for (const d of ev.data || []) {
      ensure(state, d.object_id, d.type, ev, 'step')
      const o = state.objects.get(finalId(state, d.object_id)) || state.objects.get(d.object_id)
      if (c) { c.links[d.type] = o.id; if (!o.cases.includes(c.case_id)) o.cases = [...o.cases, c.case_id] }
      let wrote = false
      for (const [k, v] of Object.entries(d.vals || {})) { const was = o.meta[k]?.seq; stepValue(state, o, k, v, ev); wrote ||= o.meta[k]?.seq !== was }
      for (const [k, raw] of Object.entries(d.bad || {})) {
        if (o.meta[k]?.erased && time(ev.at) <= time(o.meta[k].at)) continue
        issue(state, ev, `bad:${o.id}:${k}`, 'bad', o.id, k, { raw, step: ev.step_name || ev.step_id, case: ev.case_id })
      }
      setActive(state, o)
      if (wrote && ['removed', 'erased'].includes(o.gone)) issue(state, ev, `gone:${o.id}`, 'gone', o.id, null, { step: ev.step_name || ev.step_id })
      touch(o.id)
      if (o.id !== d.object_id) touch(d.object_id)
    }
    for (const k of body.unknown || []) issue(state, ev, `unknown:${ev.step_id}:${k}`, 'unknown', null, k, { step: ev.step_id, stepName: ev.step_name || ev.step_id, case: ev.case_id })
  } else if (ev.kind === 'case') {
    const c = caseOf()
    Object.assign(c, { state: body.state, rev: body.rev, insts: body.insts || c.insts, started_at: body.started_at || c.started_at, ended_at: body.ended_at || null })
    for (const o of state.objects.values()) if (o.cases.includes(ev.case_id)) { const was = o.active; setActive(state, o); if (was !== o.active) touch(o.id) }
  } else if (['add', 'edit', 'resolve', 'restore'].includes(ev.kind)) {
    for (const d of ev.data || []) {
      const o = ensure(state, d.object_id, d.type, ev, 'hand')
      for (const [k, v] of Object.entries(d.vals || {})) { put(o, k, v, ev, 'hand'); state.issues.delete(`edit:${o.id}:${k}`); state.issues.delete(`bad:${o.id}:${k}`) }
      if (ev.kind === 'restore') { o.gone = null; state.issues.delete(`gone:${o.id}`); state.issues.delete(`remove:${o.id}`) }
      setActive(state, o)
      touch(o.id)
    }
    if (body.issue) state.issues.delete(body.issue)
  } else if (ev.kind === 'remove') {
    for (const d of ev.data || []) { const o = state.objects.get(d.object_id); if (!o) continue; o.gone = 'removed'; setActive(state, o); clearObject(state, o.id); touch(o.id) }
  } else if (ev.kind === 'conflict') {
    for (const d of ev.data || []) {
      if (body.remove) issue(state, ev, `remove:${d.object_id}`, 'remove', d.object_id, null, { actor: ev.actor || null, at: ev.at, what: body.what || 'edit' })
      for (const [k, v] of Object.entries(d.vals || {})) issue(state, ev, `edit:${d.object_id}:${k}`, 'conflict', d.object_id, k, { sent: v, base: d.base?.[k] ?? '', by: 'hand', actor: ev.actor || null, at: ev.at, what: body.what || 'edit' })
      touch(d.object_id)
    }
  } else if (ev.kind === 'merge') {
    const from = state.objects.get(body.from), into = state.objects.get(body.into)
    if (from && into && from !== into) {
      // what only the merged one had comes along; where both have a value the kept one's stays
      for (const [k, v] of Object.entries(from.vals)) if (!has(into.vals, k) && !into.meta[k]?.erased) { into.vals[k] = v; into.meta[k] = from.meta[k] }
      into.cases = [...new Set([...into.cases, ...from.cases])]
      from.merged_into = into.id
      for (const id of from.cases) { const c = state.cases.get(id); if (c && c.links[from.type] === from.id) { c.links[from.type] = into.id; state.casesTouched.add(id) } }
      clearObject(state, from.id)
      setActive(state, from); setActive(state, into)
      touch(from.id); touch(into.id)
    }
  } else if (ev.kind === 'differ') {
    state.issues.delete(pairKey(body.a, body.b))
  } else if (ev.kind === 'erase') {
    for (const d of ev.data || []) {
      const o = state.objects.get(d.object_id)
      if (!o) continue
      for (const k of body.fields || []) { delete o.vals[k]; o.meta[k] = { seq: ev.seq, at: new Date(ev.at).toISOString(), erased: true }; clearObject(state, o.id, k) }
      if (body.all) { o.gone = 'erased'; clearObject(state, o.id) }
      setActive(state, o)
      touch(o.id)
    }
  } else if (ev.kind === 'mapping') {
    const known = new Set(body.known || [])
    for (const [k, x] of state.issues) if (x.kind === 'unknown' && known.has(`${x.detail.step} ${x.field}`)) state.issues.delete(k)
  } else if (ev.kind === 'dismiss') {
    state.issues.delete(body.issue)
  } else if (ev.kind === 'file') {
    // the workbook in the folder could not be read back: what was in it is in the folder's history
    issue(state, ev, `file:${body.type}`, 'file', null, null, { type: body.type, problem: body.problem })
  }
  // look-alikes found when the object was named
  for (const [a, b] of body.similar || []) { const x = finalId(state, a), y = finalId(state, b); if (x !== y) issue(state, ev, pairKey(x, y), 'same', x, null, { with: y }) }
  return state
}

export function fold(events, state = emptyState()) {
  for (const ev of events) apply(state, ev)
  return state
}
// the state as it is stored — for comparing a rebuild with the live one
export function snapshotOf(state) {
  return {
    objects: [...state.objects.values()].map((o) => canon({ ...o, created_at: new Date(o.created_at).toISOString() })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    issues: [...state.issues.values()].map(canon).sort((a, b) => (a.key < b.key ? -1 : 1)),
    cases: [...state.cases.values()].map((c) => canon({ ...c, started_at: c.started_at ? new Date(c.started_at).toISOString() : null, ended_at: c.ended_at ? new Date(c.ended_at).toISOString() : null })).sort((a, b) => (a.case_id < b.case_id ? -1 : 1)),
  }
}

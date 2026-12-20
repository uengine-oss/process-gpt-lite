// 프로세스 보드 — the rules without a database (change process-kanban-sales-example, design.md). PO 12-20: 「실행에 대해서는 순수하게 기존
// 프로세스 실행 엔진과 수행방법과 같다. 칸반은 각 건이 가장 많이 쌓인곳 확인하고(병목) 각 건의 진행상태만 보여주는것, 각 단계에 대한 승인 처리
// 일괄처리 등을 위한 별도의 ui/ux 일뿐이다」. So a board is a view of one registered process definition: its columns are the definition's
// steps, its cards are the definition's instances where the engine left them (current_activity_ids — several in a parallel part), and the
// only things done from it are the engine's own: starting an instance and handing in a step's work item. Nothing here reads the meaning
// of what people wrote (U1): the search is the text as typed, the choice is the step form's own field.
import { L } from '../lang.js'

// the work item states the instance page reads as 「underway」 (lib/processes.js getInstance)
export const UNDERWAY = ['IN_PROGRESS', 'SUBMITTED', 'PENDING']
// the work item states still to be handed in (lib/processes.js myTodos)
export const OPEN_TODO = ['IN_PROGRESS', 'TODO', 'NEW']
export const DONE_COLUMN = '__done'

// The board's columns: the definition's human and agent steps in its own order (lib/processes.js getDefinition steps), then 「완료」 for
// the finished instances.
export function columnsOf(def) {
  const steps = (def?.steps || []).filter((s) => s.kind === 'human' || s.kind === 'agent')
  return [...steps.map((s) => ({ key: String(s.id), name: s.name || s.id, role: s.role || '', kind: s.kind, formId: s.formId || null })),
    { key: DONE_COLUMN, name: L('완료', 'Done'), role: '', kind: 'done' }]
}

// Where an instance is now: its current_activity_ids (Process GPT's array — several in a parallel part), with the activities whose work
// item is underway when the array lags (the instance page's own reading), in the columns' order. A finished instance (COMPLETED) is in
// 「완료」. One whose activities match no column (a step the definition no longer has): the first column.
// → {stages: [column keys], primary, closed}
export function instanceStages(columns, inst = {}, todos = []) {
  if (String(inst.status || '') === 'COMPLETED') return { stages: [DONE_COLUMN], primary: DONE_COLUMN, closed: true }
  const active = new Set([...(inst.current_activity_ids || []).map(String), ...todos.filter((t) => UNDERWAY.includes(String(t.status))).map((t) => String(t.activity_id))])
  const keys = columns.filter((c) => c.kind !== 'done' && active.has(c.key)).map((c) => c.key)
  if (!keys.length) return { stages: [columns[0].key], primary: columns[0].key, closed: false }
  return { stages: keys, primary: keys[0], closed: false }
}

// When the instance came into a step: the start of that step's newest work item (the engine writes one when the step is reached), else
// the instance's own last change. Times in ms.
export function enteredAt(todos = [], activity, inst = {}) {
  const ts = todos.filter((t) => String(t.activity_id) === String(activity)).map((t) => new Date(t.start_date || t.updated_at || 0).getTime()).filter((n) => n > 0)
  if (ts.length) return Math.max(...ts)
  const fb = new Date(inst.updated_at || inst.start_date || 0).getTime()
  return fb > 0 ? fb : null
}

// The bottleneck (PO 「각 건이 가장 많이 쌓인곳 확인」): per column, how many open instances are in it and how long they have been there
// (the longest and the average, ms); the column where most have piled up — two at least — is the bottleneck (ties: the longer average wait).
export function bottleneck(columns, cards, now = Date.now()) {
  const stats = {}
  for (const c of columns) {
    if (c.kind === 'done') { stats[c.key] = { count: cards.filter((x) => x.closed).length, avgMs: null, maxMs: null }; continue }
    const waits = cards.filter((x) => !x.closed && x.stages.includes(c.key)).map((x) => (x.since?.[c.key] ? Math.max(0, now - x.since[c.key]) : null))
    const known = waits.filter((w) => w != null)
    stats[c.key] = { count: waits.length, avgMs: known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null, maxMs: known.length ? Math.max(...known) : null }
  }
  const open = columns.filter((c) => c.kind !== 'done' && stats[c.key].count >= 2)
  const top = open.sort((a, b) => stats[b.key].count - stats[a.key].count || (stats[b.key].avgMs || 0) - (stats[a.key].avgMs || 0))[0]
  return { stats, top: top?.key || null }
}

// The board's filters (the server applies them — GET /api/boards/:defId?stage=&status=&owner=&q=): a column the card is in (any of a
// parallel card's), open | closed, someone among the people holding its current steps, words found in its title or any value of what was
// asked (a search the person typed — the text as it is).
export function filterCards(cards = [], { stage = '', status = '', owner = '', q = '' } = {}) {
  const words = String(q || '').trim().toLowerCase()
  return cards.filter((c) => {
    if (stage && !c.stages.includes(stage)) return false
    if (status === 'open' && c.closed) return false
    if (status === 'closed' && !c.closed) return false
    if (owner && !c.owners.map(String).includes(String(owner))) return false
    if (words) {
      const hay = [c.title, ...Object.values(c.fields || {})].map((v) => String(v ?? '').toLowerCase()).join('\n')
      if (!hay.includes(words)) return false
    }
    return true
  })
}

// a work item's people: the engine writes one id or address, or a comma list of them (a draft step: 'agent,person')
export const holdersOf = (userId) => String(userId || '').split(',').map((x) => x.trim()).filter(Boolean)
// a work item that is this person's to hand in now (lib/processes.js myTodos: theirs, not finished, reached)
export function isMine(todo, me, inst = {}) {
  if (!todo || !OPEN_TODO.includes(String(todo.status))) return false
  const reached = String(todo.status) === 'IN_PROGRESS' || (inst.current_activity_ids || []).map(String).includes(String(todo.activity_id))
  const who = holdersOf(todo.user_id)
  return reached && (who.includes(String(me.id)) || (!!me.email && who.includes(me.email)))
}

// The step's choice (a 「승인 · 반려」 radio or select — the first one of its form, as the Home card shows a step's choices as buttons,
// lib/notify.js): {field, options: [{key, label}]} or null — a batch hands every chosen item in with the same choice
export function choiceOf(form) {
  const f = (form?.fields || []).find((x) => ['radio', 'select'].includes(x.type) && x.items?.length)
  if (!f) return null
  const opt = (it) => (it && typeof it === 'object' && it.key !== undefined ? { key: String(it.key), label: String(it.label ?? it.key) } : it && typeof it === 'object' ? { key: String(Object.keys(it)[0]), label: String(Object.values(it)[0]) } : { key: String(it), label: String(it) })
  return { field: f.key, label: f.text || f.key, options: f.items.map(opt) }
}

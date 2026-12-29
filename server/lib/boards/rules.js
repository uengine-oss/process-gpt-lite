// 프로세스 보드 — the rules without a database (change process-kanban-sales-example, design.md). PO 12-20: 「실행에 대해서는 순수하게 기존
// 프로세스 실행 엔진과 수행방법과 같다. 칸반은 각 건이 가장 많이 쌓인곳 확인하고(병목) 각 건의 진행상태만 보여주는것, 각 단계에 대한 승인 처리
// 일괄처리 등을 위한 별도의 ui/ux 일뿐이다」. So a board is a view of one registered process definition: its columns are the definition's
// steps, its cards are the definition's instances where the engine left them (current_activity_ids — several in a parallel part), and the
// only things done from it are the engine's own: starting an instance and handing in a step's work item. Nothing here reads the meaning
// of what people wrote (U1): the search is the text as typed, the choice is the step form's own field. A process of the company's process
// map has its board the same way (change process-board-map-bpmn): its columns are its definition's steps, read each time (mapColumnsOf).
import { L } from '../lang.js'

// the work item states the instance page reads as 「underway」 (lib/processes.js getInstance)
export const UNDERWAY = ['IN_PROGRESS', 'SUBMITTED', 'PENDING']
// the work item states still to be handed in (lib/processes.js isMyStep · myTodos)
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
// whether a work item's step has been reached (the instance page's reading, lib/processes.js getInstance): underway, or its activity is in
// the instance's current_activity_ids — a pre-made next work item (TODO) is not. Whose it is to hand in is the instance page's own rule
// (lib/processes.js isMyStep) and a step's choice is the Home card's (lib/notify.js choicesOf): the board does not keep copies of them.
export function reachedOf(todo, inst = {}) {
  if (!todo) return false
  return UNDERWAY.includes(String(todo.status)) || (inst.current_activity_ids || []).map(String).includes(String(todo.activity_id))
}

// ---------- a process of the company's process map (change process-board-map-bpmn, design.md D1 · D2) ----------
// Its board is read from its definition when the board is looked at — nothing is made or stored for the board (PO 12-25 「사실 보드는
// 만들어지는게 아니라, 그 정의를 읽어서 곧바로 UI 가 만들어지는거지 … 별도 보드를 위한 메타데이터 등등의 동기화 할 필요가 없었어야 함」). Its
// columns: the steps the definition unfolds to from its main start (lib/ontology/run.js unfold — the same walk its BPMN view and a snapshot
// draw), then the steps only its other starts reach, each keyed by the id the engines write as a work item's activity (run.js actId — the
// step's BPMN element id too); then a step an open case is at that the definition no longer walks to (the map changed after the case got
// there — offMap: every card is in a real column, none falls into the first); then 「완료」.
//   walks: [[task key …] per start, the main one first] · tasks: Map key → {role, runner} · idOf: task key → element id (run.js actId)
//   extra: [{id, name}] — the steps open cases are at (their work items' activity_id · activity_name); the snapshot's own 요청 접수 (intake)
//   is not a step of the map
export function mapColumnsOf(walks = [], tasks = new Map(), { idOf = (k) => k, extra = [] } = {}) {
  const seen = new Set(), out = []
  for (const walk of walks) {
    for (const k of walk || []) {
      const id = String(idOf(k))
      if (seen.has(id)) continue
      seen.add(id)
      const t = tasks.get(k) || {}
      out.push({ key: id, name: k, role: t.role || '', kind: t.runner === 'agent' ? 'agent' : 'human', formId: null, task: k })
    }
  }
  for (const x of extra) {
    const id = String(x?.id || '')
    if (!id || id === 'intake' || seen.has(id)) continue
    seen.add(id)
    out.push({ key: id, name: x.name || id, role: '', kind: 'human', formId: null, task: x.name || id, offMap: true })
  }
  return [...out, { key: DONE_COLUMN, name: L('완료', 'Done'), role: '', kind: 'done' }]
}

// Where a case of the map is, for its card (pro_po_cases + the instance it runs in now — the last of its instances: a moved or rewound case
// of the snapshot engine runs in a new one, lib/ontology/run.js moveCase): the instance's own reading, and a case its engine ended (done ·
// ended_early) is finished whatever its instance still says.
export const mapCaseInst = (row = {}) => (String(row.case_status || 'running') !== 'running' ? { ...row, status: 'COMPLETED' } : row)

// The steps open cases are at that a board's columns do not have (rows: [{i, todos}]) → [{id, name}] — mapColumnsOf's extra
export function stepsAt(rows = []) {
  const out = new Map()
  for (const { i, todos = [] } of rows) {
    if (String(i?.status || '') === 'COMPLETED') continue
    const named = new Map(todos.map((t) => [String(t.activity_id), t.activity_name || '']))
    const at = [...(i?.current_activity_ids || []).map(String), ...todos.filter((t) => UNDERWAY.includes(String(t.status))).map((t) => String(t.activity_id))]
    for (const id of at) if (!out.has(id)) out.set(id, { id, name: named.get(id) || id })
  }
  return [...out.values()]
}

// The hub's order (change data-grows-from-questions DG-01 — PO 12-27 「최근에 업데이트된 프로세스 인스턴스가 있는 해당 그것부터 보여주는게 맞지 않을까」): the
// process a case moved in most recently first — started, on to another step, or finished (a finished case counts too); the same time — the
// one with more open cases; then the definitions' own order (newest saved first). One without a case is last. boards: [{open, last (ms |
// null), order}]
export function hubOrder(boards = []) {
  return [...boards].sort((a, b) => (b.last || 0) - (a.last || 0) || (b.open || 0) - (a.open || 0) || (a.order ?? 0) - (b.order ?? 0))
}

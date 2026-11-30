// 체크포인트 하나(docs/process-interop/design.md §4.1 · PI-01 · PI-02 · PI-06 — 사용자 2026-11-30 「그냥 하나로 가도 될 것 같은데 … 체크
// 포인트에다 반영을 해버리면 돼」): a task's completion criteria are one list, Classic's `checkpoints`. Lite's old `done` list (완료 기준) is
// folded into it wherever it is still met — a definition's front matter, a snapshot's activity, a step record frozen when its case started:
// the checkpoints first, then the done items not already there, in order. Pure (no I/O): taskdef.js · run.js · mapengine.js · stepdoc.js ·
// stepUi · localAgents/steps.js · processes.js · simulate.js read through it.

// a list a person edits: at most LIST_MAX items of LIST_CHARS each (PUT /ontology/tasks/:key/settings refuses more)
export const LIST_MAX = 20, LIST_CHARS = 200
// (PI-06) a folded list may hold more than LIST_MAX (20 checkpoints + 20 done): read up to READ_MAX without cutting at LIST_MAX — the step
// panel asks to shorten it, the criteria are never lost on the way
export const READ_MAX = 40

// short lines: text items (an object item — Classic writes strings, an older export {name|text} — by its text), spaces folded, empty ones out
export const listOf = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v])
  .map((x) => (x && typeof x === 'object' ? x.name ?? x.text ?? x.checkpoint ?? '' : x))
  .map((x) => String(x ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)

// checkpoints ∪ done — order kept, the same text once
export const foldedList = (checkpoints, done) => [...new Set([...listOf(checkpoints), ...listOf(done)])]

// what a step judges and shows: {checkpoints, done?} — a front matter, an activity, a step record — as one list (up to READ_MAX)
export const checkpointsOf = (x) => foldedList(x?.checkpoints, x?.done).slice(0, READ_MAX)

// A front matter with its old done list folded into checkpoints: checkpoints stay where they were (done's place when there were none), the
// done key goes; a list that folds to nothing leaves neither key. A front matter without done is returned as it is.
export function foldFront(front) {
  if (!front || typeof front !== 'object' || !Object.hasOwn(front, 'done')) return front
  const merged = foldedList(front.checkpoints, front.done)
  const has = Object.hasOwn(front, 'checkpoints')
  const out = {}
  for (const [k, v] of Object.entries(front)) {
    if (k === 'done') { if (!has && merged.length) out.checkpoints = merged; continue }
    if (k === 'checkpoints') { if (merged.length) out.checkpoints = merged; continue }
    out[k] = v
  }
  return out
}

// A result's judgement as one shape, {met, unmet, notes} (design §4.1 「결과에 남는 모양」): checkpointCheck, else what an older record kept —
// doneCheck (the done judge), or checkpoints: [{checkpoint, ok, note}] (the old file check; ok null = not judged = unmet). null: none.
export function checkResultOf(values) {
  const v = values && typeof values === 'object' ? values : {}
  const one = (x) => (x && typeof x === 'object' && (Array.isArray(x.met) || Array.isArray(x.unmet)) ? x : null)
  const a = one(v.checkpointCheck), b = one(v.doneCheck)
  const rows = Array.isArray(v.checkpoints) ? v.checkpoints.filter((x) => x && typeof x === 'object' && 'checkpoint' in x) : []
  if (!a && !b && !rows.length) return null
  const met = [], unmet = [], notes = {}
  const put = (item, ok, note) => {
    const c = listOf([item])[0]
    if (!c || met.includes(c) || unmet.includes(c)) return
    ;(ok ? met : unmet).push(c)
    if (note) notes[c] = String(note).slice(0, 200)
  }
  for (const x of [a, b].filter(Boolean)) {
    for (const c of x.met || []) put(c, true, x.notes?.[c])
    for (const c of x.unmet || []) put(c, false, x.notes?.[c])
  }
  for (const r of rows) put(r.checkpoint, r.ok === true, r.note)
  return { met, unmet, notes }
}

// a judgement as the conversation's ✓ · ✗ list shows it (Message.vue onto-checks): [{checkpoint, ok, note}] in the items' order
export const checksOf = (items = [], check = null) => (check ? listOf(items).map((c) => ({ checkpoint: c, ok: (check.met || []).includes(c), note: check.notes?.[c] || '' })) : [])

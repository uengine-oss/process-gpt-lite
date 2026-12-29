// 정리한 것과 받은 줄 → 보드의 연산(ops) — change goals-board, design.md 결정 10 · 12의 5. 화면은 빈 보드에 이것을 얹어 보여 주고, 사람이 정하면 그대로 저장한다.
//   opsOf      첫 초안: 과제 · 단계의 한 줄 · 확인할 것(담당 · 날짜 · 근거) · 마일스톤마다 이를 단계
//   rereadOps  정한 뒤의 「다시 읽기」: 지금 보드에 없는 것만 더하고, 비어 있던 날짜와 담당만 채운다. 있는 것은 고치지 않는다
// 담당 · 날짜 · 근거는 모델이 옮겨 쓰지 않는다. 모델은 어느 일인지(s3)만 가리키고, 값은 정리(lib/projectReadMerge.js)의 것을 쓴다.
// 만든 연산은 보드와 같은 함수(shared/boardOps.js applyOps)로 확인하고, 할 수 없는 것은 뺀다.
import { L, isEn } from './lang.js'
import { evidenceOf } from './projectGoals.js'
import { toBoard } from './projectBoardStore.js'
import { applyOps, BoardError, LIMITS } from '../shared/boardOps.js'
import { fromOf, proofOf, span } from './projectReadMerge.js'

const arr = (x) => (Array.isArray(x) ? x : [])
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
// (dates that differ: both are written where the person reads the item, and neither is put in as its date)
const differ = (x) => (x?.conflict?.length > 1 ? L(` (자료마다 날짜가 달라요: ${x.conflict.map(span).join(' 또는 ')})`, ` (dates differ: ${x.conflict.map(span).join(' or ')})`) : '')
const withDates = (text, x, n) => { const d = differ(x).slice(0, n - 20); return `${cut(text, n - d.length)}${d}` }
const days = (x) => ({ ...(x.starts ? { starts: x.starts } : {}), ...(x.due ? { due: x.due } : {}) })
const at = (key, e) => { const v = e && evidenceOf(e); return v ? { [key]: v } : {} }
const initiativeOp = (d, i, id) => ({ op: 'add_initiative', id, title: i.title, ...(i.about || i.conflict ? { about: withDates(i.about || i.title, i, LIMITS.longAbout) } : {}), ...(i.lead ? { lead: { text: i.lead } } : {}), ...days(i), ...at('from', fromOf(d, i)), by: 'assistant' })
const stepFields = (d, x) => ({ ...(x.lead ? { assignee: { text: x.lead } } : {}), ...days(x), ...at('from', fromOf(d, x)), ...at('found', proofOf(d, x)) })
const daysOf = (ms) => ms.flatMap((m) => [m.date, m.end])
// what the board has no place for, told to the person: the steps no row took (rest), and the days found that nothing on the board goes by — a document's
// milestones, which only a person puts in (known: the days the milestones there are have already)
const loose = (d, rest, known = []) => {
  const used = new Set([...(d?.initiatives || []), ...(d?.prepare || []), ...(d?.steps || [])].flatMap((x) => x.refs))
  return [...rest.map((x) => ({ text: x.text, ...(x.lead ? { lead: x.lead } : {}), ...days(x), ...at('from', fromOf(d, x)) })),
    ...(d?.cands || []).filter((c) => c.kind === 'date' && (c.starts || c.due) && !used.has(c.id) && !known.includes(c.due || c.starts)).map((c) => ({ text: c.text, ...days(c), ...at('from', c.from) }))]
}
// the row the preparation goes to: the work's; a company's table without one — the first row of its way of working
export const workOf = (R) => (R.wires.find((w) => w.key === 'work') || R.wires.find((w) => w.view === 'work') || R.wires[0]).key
export const isPrepare = (ref) => /^p\d+$/.test(ref)

// the ops that can be done, one after another on this board; the others are left out → { ops, left }
export function able(board, ops) {
  const out = [...ops]
  let left = 0
  while (out.length) {
    try { applyOps(board, out, { owner: true, max: Infinity }); break } catch (e) { if (!(e instanceof BoardError) || e.at === null) throw e; out.splice(e.at, 1); left += 1 }
  }
  if (left) console.warn(`[goals] ${left} op(s) left out: the board does not take them`)
  return { ops: out.slice(0, LIMITS.startOps), left }
}
const bareBoard = (R, milestones) => toBoard(null, { initiatives: [], abouts: [], milestones }, { R, en: isEn(), people: [], milestones, set: false }).board

// d: the digest or null (a room with little in it) · got: the lines as they came (lib/projectGoalParts.js) · bones.steps: { <row>: [{ ref, level }] } · set: the
// draft in the older form (what a level says when nothing came for it; the milestones' levels) → { ops, unplaced: the steps no row took · days nothing goes by }
export function opsOf({ d, bones, got, set, R, milestones }) {
  const ops = [], items = new Map(d ? [...d.prepare, ...d.steps].map((x) => [x.id, x]) : []), ids = new Map(), work = workOf(R)
  d?.initiatives.forEach((i, n) => { ids.set(i.id, `new:i${n + 1}`); ops.push(initiativeOp(d, i, `new:i${n + 1}`)) })
  const placed = new Set()
  R.wires.forEach((w, wi) => {
    const own = set.wires.find((x) => x.key === w.key), line = arr(got[w.key]), names = w.levels.ko, by = names.map(() => []), put = (n, c) => by[n - 1]?.push(c)
    const allot = arr(bones.steps?.[w.key])
    line.forEach((l, i) => {
      l.checks.forEach((text, k) => {
        const f = l.fields?.[k] || {}, x = items.get(f.ref), e = l.evidence.find((y) => y.check === k + 1 && y.confidence >= R.minConfidence)
        if (x && placed.has(x.id)) return
        if (x) placed.add(x.id)
        const own = ids.get(x?.initiative || f.initiative)
        // (what prepares stays where it was put: at the beginning)
        put(x && isPrepare(x.id) ? allot.find((a) => a.ref === x.id)?.level || 1 : i + 1, { text: withDates(text, x, LIMITS.text), ...(own ? { initiative: own } : {}), ...(x ? stepFields(d, x) : {}), ...(e && !proofOf(d || { cands: [] }, x) ? { ...at('found', e.evidence), confidence: e.confidence } : {}) })
      })
    })
    // (a step given to this row that no checkpoint of it speaks for)
    for (const a of allot) { const x = items.get(a.ref); if (!x || placed.has(x.id)) continue; placed.add(x.id); put(a.level, { text: withDates(x.text, x, LIMITS.text), ...(ids.get(x.initiative) ? { initiative: ids.get(x.initiative) } : {}), ...stepFields(d, x) }) }
    names.forEach((_, i) => {
      if (line[i]?.about) ops.push({ op: 'describe_level', wire: w.key, level: i + 1, about: line[i].about })
      const list = by[i].length ? by[i] : arr(own?.levels[i]?.checks).slice(0, 1).map((c) => ({ text: c.text }))
      list.slice(0, LIMITS.checksPerLevel).forEach((c, k) => ops.push({ op: 'add_check', id: `new:k${wi + 1}-${i + 1}-${k + 1}`, wire: w.key, level: i + 1, ...c, by: 'assistant' }))
    })
  })
  // (preparation no row was given: the work's first level)
  let n = 0
  for (const x of d?.prepare || []) if (!placed.has(x.id)) { placed.add(x.id); ops.push({ op: 'add_check', id: `new:p${++n}`, wire: work, level: 1, text: withDates(x.text, x, LIMITS.text), ...stepFields(d, x), by: 'assistant' }) }
  // (a row of the project's own: put in with what the draft has to confirm on it. The draft's id for it stays in the op's, so that a goal on it finds it)
  const rows = new Map(set.wires.map((w) => [w.id, w.key === 'custom' ? `new:${w.id}` : w.key]))
  for (const w of set.wires.filter((x) => x.key === 'custom')) {
    ops.push({ op: 'add_wire', id: rows.get(w.id), title: w.title, view: w.view, ...(w.about ? { about: w.about } : {}), levels: w.levels.map((l) => l.name), by: 'assistant' })
    w.levels.forEach((l, i) => l.checks.forEach((c, k) => ops.push({ op: 'add_check', id: `new:${w.id}-${i + 1}-${k + 1}`, wire: rows.get(w.id), level: i + 1, text: c.text, ...(c.evidence ? { ...at('found', c.evidence), ...(typeof c.confidence === 'number' ? { confidence: c.confidence } : {}) } : {}), by: 'assistant' })))
  }
  for (const [m, t] of Object.entries(set.targets || {})) for (const [w, level] of Object.entries(t)) if (rows.has(w)) ops.push({ op: 'set_target', milestone: m, wire: rows.get(w), level })
  return { ops: able(bareBoard(R, milestones), ops).ops, unplaced: loose(d, (d?.steps || []).filter((x) => !placed.has(x.id)), daysOf(milestones)) }
}

// ---------- 다시 읽기 ----------
// same: { <i1 · p1 · s1>: what of the board it is — an initiative, a checkpoint, or 'gone' (a person took it out) } · place: { <s1>: { wire: row id, level } }
export function rereadOps({ d, board, same, place, R }) {
  const ops = [], rest = [], conflicts = conflictsWith(d, board, same), ids = new Map(), work = board.wires.find((w) => w.key === workOf(R)) || board.wires[0], checks = new Map(board.wires.flatMap((w) => w.levels.flatMap((l) => l.checks.map((c) => [c.id, c]))))
  // (empty fields only — and both days, or the one that fits the one there)
  const fill = (was, x, who) => { const t = {}; if (!x.conflict) { if (!was.starts && x.starts && !(was.due && x.starts > was.due)) t.starts = x.starts; if (!was.due && x.due && !((was.starts || t.starts) && x.due < (was.starts || t.starts))) t.due = x.due } if (!was[who] && x.lead) t[who] = { text: x.lead }; return Object.keys(t).length ? t : null }
  d.initiatives.forEach((i, n) => {
    const to = same[i.id]
    if (to === 'gone') return
    const was = to && board.initiatives.find((x) => x.id === to)
    if (was) { ids.set(i.id, was.id); const t = fill(was, i, 'lead'); if (t) ops.push({ op: 'edit_initiative', initiative: was.id, ...t }); return }
    ids.set(i.id, `new:i${n + 1}`); ops.push(initiativeOp(d, i, `new:i${n + 1}`))
  })
  let n = 0
  for (const x of [...d.prepare, ...d.steps]) {
    const to = same[x.id], was = checks.get(to)
    if (to === 'gone') continue
    if (was) { const t = was.state === 'done' ? null : fill(was, x, 'assignee'); if (t) ops.push({ op: 'edit_check', check: was.id, ...t }); continue }
    const at = isPrepare(x.id) ? { wire: work.id, level: 1 } : place[x.id]
    if (!at) rest.push(x)
    else ops.push({ op: 'add_check', id: `new:k${++n}`, ...at, text: withDates(x.text, x, LIMITS.text), ...(ids.get(x.initiative) ? { initiative: ids.get(x.initiative) } : {}), ...stepFields(d, x), by: 'assistant' })
  }
  return { ops: able(board, ops).ops, conflicts, unplaced: loose(d, rest, daysOf(board.milestones)) }
}
// where the material gives another day than the board has: told, never written over
function conflictsWith(d, board, same) {
  const all = new Map([...board.initiatives, ...board.wires.flatMap((w) => w.levels.flatMap((l) => l.checks))].map((x) => [x.id, x]))
  return [...d.initiatives, ...d.prepare, ...d.steps].flatMap((x) => {
    const was = all.get(same[x.id]), said = x.conflict || (x.starts || x.due ? [{ ...days(x), ...at('from', fromOf(d, x)) }] : [])
    const other = was ? said.filter((s) => (s.starts && was.starts && s.starts !== was.starts) || (s.due && was.due && s.due !== was.due)) : x.conflict?.length > 1 ? said : []
    return other.length ? [{ title: was ? was.title || was.text : x.title || x.text, ...(was ? { id: was.id, now: days(was) } : {}), dates: other }] : []
  })
}

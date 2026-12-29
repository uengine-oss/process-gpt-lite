// 목표 보드 — what the board's screen computes (components/goals/board/, change goals-board). Pure. The rules of counting and changing are not here:
// they are server/shared/boardOps.js, the one file the server saves with too, so what is seen before saving is what is saved.
//   · the ops a person made are a list laid onto the board that was read (layOps): one that no longer fits is left out and said, the rest stay
//   · addOp keeps that list short: a line dragged five times is one op — only where the board comes out exactly the same
//   · the milestone lines: which are shown, their lane in the gap beside a level, their path from row to row, how far a row is from one
// Words come as [ko, en] pairs or take en: they hold names people wrote, so the page's translator leaves them alone (data-no-i18n).
import { applyOps, BoardError, diffOf, findCheck, isTemp, wordOf, LIMITS } from '../server/shared/boardOps.js'
import { dayLabel } from './milestones.js'
import { josa } from './josa.js'

const list = (x) => (Array.isArray(x) ? x : [])
const plain = (x) => JSON.parse(JSON.stringify(x))

// ---------- the table ----------
// the rows under their viewpoint, in the viewpoints' order; a row of a viewpoint the board does not name goes last
export function blocksOf(b) {
  const views = list(b.views), known = new Set(views.map((v) => v.key))
  const rest = b.wires.filter((w) => !known.has(w.view))
  return [...views.map((v) => ({ ...v, rows: b.wires.filter((w) => w.view === v.key) })), ...(rest.length ? [{ key: '', title: '', rest: true, rows: rest }] : [])].filter((v) => v.rows.length)
}
export const columnsOf = (b) => b.wires.reduce((n, w) => Math.max(n, w.levels.length), 0)
export const levelName = (w, n, en = false) => w.levels[n - 1]?.name || (en ? 'Not started' : '첫 단계 전')
// a card's counts: confirmed · left · with something found that waits for the owner
export function countsOf(level) {
  const done = level.checks.filter((c) => c.state === 'done').length
  return { all: level.checks.length, done, left: level.checks.length - done, asks: level.checks.filter((c) => c.state === 'proposed' || !!c.reopen).length }
}
// reached · now (the level being worked on) · later · empty (nothing to check, so the row cannot pass it). On one initiative's board (boardOf puts
// none on its rows) a level without checks of its own is only not its concern
export const cellState = (w, l) => (l.reached ? 'reached' : !l.checks.length && w.none === undefined ? 'empty' : l.n === w.level + 1 && !w.finished && !w.none ? 'now' : 'later')
// the initiatives standing at a level now (0: before the first), [{ initiative, finished }]
export const standingAt = (w, n) => list(w.parts).filter((p) => p.initiative && p.level === n)
export const stillBehind = (w) => list(w.behind).filter(Boolean)

// ---------- milestones ----------
const endOf = (m) => m.end || m.date
export const sortedMilestones = (b) => [...list(b.milestones)].sort((x, y) => (endOf(x) < endOf(y) ? -1 : endOf(x) > endOf(y) ? 1 : 0))
export const hasLine = (b, m) => Object.keys(b.targets[m.id] || {}).length > 0
// the lines shown before the person chooses: every one, but no more than three still to come (more at once cannot be told apart)
export function firstShown(b) {
  const all = sortedMilestones(b).filter((m) => hasLine(b, m))
  if (all.length <= 3) return all.map((m) => m.id)
  const open = all.filter((m) => !m.done)
  return (open.length ? open : all.slice(-3)).slice(0, 3).map((m) => m.id)
}
// how a row stands against a milestone: null when that asks nothing of it
export function against(b, w, id) {
  const want = b.targets[id]?.[w.id] || 0
  if (!want || w.none) return null
  // (an initiative that has nothing more of its own is not short of anything)
  const gap = w.finished ? 0 : Math.max(0, want - w.level)
  return { want, gap, met: !gap }
}
export function leftFor(b, id) { return b.wires.filter((w) => against(b, w, id)?.gap).length }
export const focusOf = (b, shown) => sortedMilestones(b).find((m) => shown.includes(m.id) && !m.done && hasLine(b, m)) || null
// the line's look — a colour and a dash, told apart without the colour too — by the milestone's place among all, so hiding one repaints none
export const LOOKS = 5
export const lookOf = (b, id) => Math.max(0, sortedMilestones(b).findIndex((m) => m.id === id)) % LOOKS

// ---------- a line's path ----------
// rows: [{ top, bottom, x (null: this milestone asks nothing of the row) }] down the board. It runs beside the cards and turns only between rows,
// just above the next one (gap: the room there, shift: this line's lane in it). from: where it starts, at its flag → an SVG path
export function linePath(rows, { gap = 10, shift = 0, from = null, r = 6 } = {}) {
  let d = '', prev = null
  rows.forEach((row, i) => {
    if (row.x === null || row.x === undefined) { prev = null; return }
    const turn = row.top - gap / 2 + shift
    if (!prev) d += `${d ? ' ' : ''}M${f(row.x)} ${f(!d && from !== null ? from : i ? turn : row.top)}`
    else if (prev.x !== row.x) {
      const s = Math.sign(row.x - prev.x), q = Math.min(r, Math.abs(row.x - prev.x) / 2)
      d += ` V${f(turn - q)} Q${f(prev.x)} ${f(turn)} ${f(prev.x + s * q)} ${f(turn)} H${f(row.x - s * q)} Q${f(row.x)} ${f(turn)} ${f(row.x)} ${f(turn + q)}`
    }
    d += ` V${f(row.bottom)}`
    prev = row
  })
  return d
}
const f = (n) => Math.round(n * 10) / 10
// lane i of k, around the middle of the gap
export const laneShift = (i, k, step) => (i - (k - 1) / 2) * step
// the level whose right edge is nearest to x (edges: [{ n, x }])
export const nearestLevel = (edges, x) => edges.reduce((best, e) => (best && Math.abs(best.x - x) <= Math.abs(e.x - x) ? best : e), null)?.n ?? null

// ---------- the person's ops ----------
export const newId = () => `new:${[...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(16).padStart(2, '0')).join('')}`
// Every op that can still be done, in order, onto the board → applyOps' answer with ops (those laid) and dropped: [{ op, code }]
export function layOps(base, ops, { owner = !!base.canEdit } = {}) {
  const left = [...ops], dropped = []
  while (left.length) {
    try { return { ...applyOps(base, left, { owner, max: Infinity }), ops: left, dropped } } catch (e) {
      if (!(e instanceof BoardError) || e.at === null) throw e
      dropped.push({ op: left[e.at], code: e.code })
      left.splice(e.at, 1)
    }
  }
  return { board: base, changes: [], leveled: [], touched: [], ops: [], dropped }
}
const keyOf = (o) => ({ set_target: `t:${o.milestone}/${o.wire}`, describe_level: `d:${o.wire}/${o.level}/${o.initiative || ''}`, move_check: `m:${o.check}`, edit_check: `e:${o.check}`, edit_initiative: `i:${o.initiative}`, rename_wire: `n:${o.wire}` })[o.op] || null
const names = (o, id) => [o.id, o.check, o.initiative, o.before].includes(id)
export const sameBoard = (a, b) => !diffOf(a, b, [...a.wires, ...b.wires].flatMap((w) => w.levels.flatMap((l) => l.checks.map((c) => c.id))))
// One more op onto the list. Throws (BoardError) when it cannot be done. An earlier op on the same thing goes when nothing on the board tells the
// difference; when the thing is back where it was, both do
export function addOp(base, ops, op, { owner = !!base.canEdit } = {}) {
  const full = [...ops, op], want = applyOps(base, full, { owner, max: Infinity }).board
  const comes = (l) => { try { return sameBoard(want, l.length ? applyOps(base, l, { owner, max: Infinity }).board : base) } catch { return false } }
  const tries = [ops], gone = op.op === 'remove_check' ? op.check : op.op === 'remove_initiative' ? op.initiative : null, key = keyOf(op)
  if (gone && isTemp(gone)) tries.push(ops.filter((o) => !names(o, gone)))
  if (gone) tries.push([...ops.filter((o) => o.check !== gone), op])
  if (key) {
    const rest = ops.filter((o) => keyOf(o) !== key), was = ops.filter((o) => keyOf(o) === key)
    if (was.length) tries.push(rest, [...rest, op.op.startsWith('edit_') || op.op === 'move_check' ? Object.assign({}, ...was.map(({ before, ...o }) => o), op) : op])
  }
  return tries.sort((a, b) => a.length - b.length).find((l) => l.length < full.length && comes(l)) || full
}
// ops from elsewhere (말로 고치기 · 다시 읽기) may name their new things as the person's own already are: those get names of their own
export function renamed(ops, taken) {
  const used = new Set(taken.map((o) => o.id).filter(Boolean)), map = new Map()
  for (const o of ops) if (o.id && used.has(o.id)) map.set(o.id, newId())
  const to = (x) => map.get(x) || x
  return !map.size ? plain(ops) : ops.map((o) => { const n = plain(o); for (const k of ['id', 'check', 'initiative', 'before', 'wire']) if (typeof n[k] === 'string') n[k] = to(n[k]); return n })
}
// a milestone without a line gets one along where the rows are now (at least their first level), to be moved from there
export const newLine = (b, id) => b.wires.map((w) => ({ op: 'set_target', milestone: id, wire: w.id, level: Math.max(1, w.level) }))

// ---------- moving ----------
// a checkpoint's next place by an arrow key: ← → the level beside, ↑ ↓ its order. null: nowhere to go
export function nudge(b, id, key) {
  const at = findCheck(b, id)
  if (!at) return null
  const { wire, level, i } = at, op = { op: 'move_check', check: id }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const n = level.n + (key === 'ArrowLeft' ? -1 : 1)
    return wire.levels.some((l) => l.n === n) ? { ...op, wire: wire.id, level: n } : null
  }
  if (key === 'ArrowUp') return i > 0 ? { ...op, wire: wire.id, level: level.n, before: level.checks[i - 1].id } : null
  if (key === 'ArrowDown') return i < level.checks.length - 1 ? { ...op, wire: wire.id, level: level.n, ...(level.checks[i + 2] ? { before: level.checks[i + 2].id } : {}) } : null
  return null
}
// dropped on a level (before: the checkpoint it was let go above) → an op, or null when it is there already
export function dropOp(b, id, { wire, level, before = null }) {
  const at = findCheck(b, id)
  if (!at || before === id) return null
  const here = at.wire.id === wire && at.level.n === level
  const next = at.level.checks[at.i + 1]?.id || null
  if (here && (before === next || (!before && !next))) return null
  return { op: 'move_check', check: id, wire, level, ...(before ? { before } : {}) }
}
// the arrows over the table's cells: { wire, n } → the next one (n 0: the row's own button)
export function moveCell(rows, at, key) {
  const r = rows.findIndex((w) => w.id === at.wire), w = rows[r]
  if (!w) return null
  const to = (row, n) => ({ wire: row.id, n: Math.min(n, row.levels.length) })
  if (key === 'ArrowRight') return to(w, at.n + 1)
  if (key === 'ArrowLeft') return to(w, Math.max(0, at.n - 1))
  if (key === 'ArrowDown') return to(rows[Math.min(rows.length - 1, r + 1)], at.n)
  if (key === 'ArrowUp') return to(rows[Math.max(0, r - 1)], at.n)
  if (key === 'Home') return to(w, 0)
  if (key === 'End') return to(w, w.levels.length)
  return null
}

// ---------- words ----------
export const dayOf = (d, b, en = false) => dayLabel(d, { today: b.today, en })
export const spanOf = (x, b, en = false) => (x.starts && x.due ? `${dayOf(x.starts, b, en)} ${en ? '–' : '~'} ${dayOf(x.due, b, en)}` : x.due ? (en ? `by ${dayOf(x.due, b, true)}` : `${dayOf(x.due, b)}까지`) : x.starts ? (en ? `from ${dayOf(x.starts, b, true)}` : `${dayOf(x.starts, b)}부터`) : '')
export const titleOf = (b, id) => b.initiatives.find((i) => i.id === id)?.title || ''
export const whoOf = (x, b) => (x?.userId && b.people.find((p) => p.id === x.userId)?.name) || x?.text || ''
export function againstText(b, w, m, en = false) {
  const a = m && against(b, w, m.id)
  if (!a) return ''
  return en ? (a.met ? `Ready for “${m.title}”` : `${a.gap} level${a.gap > 1 ? 's' : ''} short of “${m.title}”`) : a.met ? `「${m.title}」까지 갖춤` : `「${m.title}」까지 ${a.gap}단계 남음`
}
export function warnText(x, b, en = false) {
  const day = (d) => dayOf(d, b, en)
  if (x.kind === 'empty_level') return en ? 'Nothing to check here, so the row cannot pass this level' : '확인할 것이 없어서 다음 단계로 갈 수 없어요'
  if (x.kind === 'after_milestone') { const t = b.milestones.find((m) => m.id === x.milestone)?.title || ''; return en ? `Due ${day(x.due)}, after “${t}” (${day(x.by)})` : `${day(x.due)}까지라서 「${t}」(${day(x.by)})보다 늦어요` }
  const t = titleOf(b, x.initiative)
  return en ? `Due ${day(x.due)}, after “${t}” ends (${day(x.by)})` : `${day(x.due)}까지라서 「${t}」${josa(t)} 끝나는 날(${day(x.by)})보다 늦어요`
}
export function leveledText(x, b, en = false) {
  const w = b.wires.find((r) => r.id === x.wire)
  if (!w) return ''
  const of = x.initiative ? `${titleOf(b, x.initiative)} · ` : '', up = x.to > x.from, name = levelName(w, x.to, en)
  if (en) return `${of}${w.title}: ${up ? 'up' : 'down'} from ${levelName(w, x.from, true)} to ${name}`
  return `${of}${w.title}: 「${levelName(w, x.from)}」에서 「${name}」${up ? '로 올라가요' : '로 내려가요'}`.replace(/」로 (?=올|내)/, `」${roOf(name)} `)
}
const roOf = (w) => { const c = String(w).slice(-1).charCodeAt(0) - 0xac00, j = c >= 0 && c < 11172 ? c % 28 : 0; return j && j !== 8 ? '으로' : '로' }
// a card said whole, for a screen reader: row, level, this project's words, counts, the lines that end there, who stands there
export function cellLabel(b, w, l, { lines = [], en = false } = {}) {
  const c = countsOf(l), st = cellState(w, l), late = b.warnings.filter((x) => x.wire === w.id && (x.level === l.n || l.checks.some((k) => k.id === x.check))).length
  const here = standingAt(w, l.n).map((p) => titleOf(b, p.initiative)).filter(Boolean)
  const bits = en
    ? [w.title, `level ${l.n} ${l.name}`, { reached: 'reached', now: 'in progress', later: 'later', empty: 'nothing to check' }[st], l.about, c.all && `${c.done} of ${c.all} confirmed`, c.asks && `${c.asks} waiting for the owner`, late && `${late} to look at`, lines.length && `by ${lines.join(', ')}`, here.length && `now here: ${here.join(', ')}`]
    : [w.title, `${l.n}단계 ${l.name}`, { reached: '이룸', now: '진행 중', later: '아직', empty: '확인할 것 없음' }[st], l.about, c.all && `${c.all}개 가운데 ${c.done}개 확인함`, c.asks && `주인이 볼 것 ${c.asks}개`, late && `살펴볼 것 ${late}개`, lines.length && `${lines.join(', ')}까지`, here.length && `지금 여기: ${here.join(', ')}`]
  return bits.filter(Boolean).join(', ')
}
export function rowLabel(b, w, m, en = false) {
  const n = w.levels.length, behind = stillBehind(w).map((id) => titleOf(b, id)).filter(Boolean)
  const bits = en
    ? [w.title, w.level ? `level ${w.level} of ${n}, ${levelName(w, w.level, true)}` : `not at the first of ${n} levels yet`, againstText(b, w, m, true), behind.length && `held back by ${behind.join(', ')}`]
    : [w.title, w.level ? `${n}단계 가운데 ${w.level}단계 ${levelName(w, w.level)}` : `${n}단계 가운데 첫 단계 전`, againstText(b, w, m), behind.length && `늦은 과제: ${behind.join(', ')}`]
  return bits.filter(Boolean).join(', ')
}
export const opFailText = (code, en = false) => wordOf(code, en)
export const newBoardText = (n, en = false) => (en ? `The board changed meanwhile. ${n ? `Your ${n} change${n > 1 ? 's are' : ' is'} on the new one.` : ''}`.trim() : `그사이 보드가 바뀌었어요.${n ? ` 고친 것 ${n}개를 새 보드에 다시 적용했어요.` : ''}`)
export const tooMany = (n, b) => n > (b.limits?.ops || LIMITS.ops)
export { isTemp }
// said where nothing is changed yet
export const dragHint = (en) => (en ? 'Drag a checkpoint or a line to move it' : '확인할 것이나 선을 끌어 옮겨요')

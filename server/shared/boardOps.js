// 목표 보드의 셈과 고치기 — 서버와 화면이 함께 쓰는 한 벌 (change goals-board, design.md 「공통 약속」). 순수한 함수뿐이고 아무것도 import 하지 않는다: 서버는
// lib/projectBoard.js 가, 화면은 src 에서 이 파일을 그대로 가져다 쓴다(install/docker/pgpt.Dockerfile 의 web-build 가 이 폴더를 복사한다).
//   · 보드(board)는 GET /api/threads/:id/board 의 답 그대로다. 고치기는 연산(op)의 목록이고, 화면 · 말 · AI 초안이 모두 같은 op 를 쓴다.
//     applyOps(board, ops) → 고친 보드 · 바뀐 단계 · 사람이 읽을 줄. 저장하지 않으므로 미리 보기가 곧 이것이다. 저장은 서버가 같은 함수로 다시 한다.
//   · 단계는 저장하지 않고 센다. 전체 보드의 단계 = 아래에서부터 그 단계의 확인할 것이 (모든 과제의 것까지) 다 확인된 단계의 수 — 그래서 저절로 가장 늦은
//     과제를 따른다. 확인할 것이 하나도 없는 단계는 이루지 못한 단계다(뷰 pro_project_alpha_now 와 같은 규칙).
//   · 이루었다는 확인은 op 에 없다. 확인은 언제나 POST …/goals/checks/:check 이고 주인만 한다. 퍼센트는 어디에도 없다.
//   · 뜻은 보지 않는다. 여기서 보는 것은 있는 것인지 · 길이 · 날짜의 꼴 · 순서뿐이다.

export const LIMITS = { ops: 200, startOps: 1500, initiatives: 12, checksPerLevel: 40, customWires: 2, levels: [3, 6], levelName: 40, text: 120, about: 120, title: 60, longAbout: 200, who: 40 }
export const OPS = ['move_check', 'add_check', 'edit_check', 'remove_check', 'describe_level', 'set_target', 'add_initiative', 'edit_initiative', 'remove_initiative', 'rename_wire', 'add_wire']
// what only the project's owner may do; the rest also a person the owner gave the plan to (canPlan)
export const OWNER_OPS = ['rename_wire', 'add_wire']

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const arr = (x) => (Array.isArray(x) ? x : [])
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
// (a board is JSON, and the page hands in a reactive one: structuredClone would refuse it)
const copy = (x) => JSON.parse(JSON.stringify(x))
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const TEMP = /^new:[A-Za-z0-9_-]{1,40}$/
export const isTemp = (id) => TEMP.test(String(id ?? ''))
export const isDay = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? '')); const d = m && new Date(`${s}T00:00:00Z`); return !!d && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s }

// ---------- why an op is refused: code → [ko, en] ----------
export const WORDS = {
  bad_op: ['무엇을 바꾸는지 알 수 없어요.', "That change isn't one we know."],
  too_many_ops: ['한 번에 바꿀 수 있는 수를 넘었어요. 나눠서 저장해 주세요.', 'That is too many changes at once. Save them in parts.'],
  no_wire: ['그 줄을 찾지 못했어요.', "That row couldn't be found."],
  no_level: ['그 단계를 찾지 못했어요.', "That level couldn't be found."],
  no_check: ['그 확인할 것은 이미 없어요.', 'That checkpoint is not there any more.'],
  no_initiative: ['그 과제는 이미 없어요.', 'That initiative is not there any more.'],
  no_milestone: ['그 마일스톤은 이미 없어요.', 'That milestone is not there any more.'],
  no_text: ['확인할 것을 한 문장으로 적어 주세요.', 'Write the checkpoint in one sentence.'],
  no_title: ['이름을 적어 주세요.', 'Write a name.'],
  bad_date: ['날짜를 확인해 주세요.', 'Check the date.'],
  dates_order: ['끝나는 날이 시작하는 날보다 빨라요.', 'The end date is before the start date.'],
  bad_person: ['이 프로젝트에 함께하는 사람만 담당이 될 수 있어요.', "Only people in this project can be assigned."],
  bad_id: ['새로 만든 것의 번호가 맞지 않아요.', "The new item's id isn't right."],
  full_level: [`한 단계에는 ${LIMITS.checksPerLevel}개까지 둘 수 있어요.`, `A level holds up to ${LIMITS.checksPerLevel} checkpoints.`],
  too_many_initiatives: [`과제는 ${LIMITS.initiatives}개까지예요.`, `Up to ${LIMITS.initiatives} initiatives.`],
  too_many_wires: [`따로 더하는 줄은 ${LIMITS.customWires}개까지예요.`, `Up to ${LIMITS.customWires} rows of your own.`],
  bad_levels: [`단계는 ${LIMITS.levels[0]}~${LIMITS.levels[1]}개이고, 단계마다 이름이 있어야 해요.`, `A row has ${LIMITS.levels[0]}–${LIMITS.levels[1]} levels, each with a name.`],
  empty_wire: ['줄마다 확인할 것이 하나 이상 있어야 해요.', 'Every row needs at least one checkpoint.'],
  owner_only: ['프로젝트 주인만 할 수 있어요.', "Only the project's owner can do this."],
}
export class BoardError extends Error {
  constructor(code, at = null) { super(WORDS[code]?.[0] || code); this.name = 'BoardError'; this.code = code; this.at = at }
}
export const wordOf = (code, en = false) => WORDS[code]?.[en ? 1 : 0] || code

// ---------- finding ----------
// a wire by its id or its key ('result'; a wire of the project's own, by its id only)
export const wireOf = (b, ref) => b.wires.find((w) => w.id === ref) || b.wires.find((w) => w.key !== 'custom' && w.key === ref) || null
export const initiativeOf = (b, id) => b.initiatives.find((i) => i.id === id) || null
export function findCheck(b, id) {
  for (const wire of b.wires) for (const level of wire.levels) { const i = level.checks.findIndex((c) => c.id === id); if (i >= 0) return { wire, level, i, check: level.checks[i] } }
  return null
}
const allChecks = (w) => w.levels.flatMap((l) => l.checks)

// ---------- counting ----------
// The levels reached, from the bottom. of: only this initiative's checks hold a level back (undefined: everyone's). A level nobody has a check in is
// not reached — for an initiative too, so that the whole board's level is exactly that of the initiative furthest behind
export function levelOf(wire, of) {
  let n = 0
  for (const l of wire.levels) {
    if (!l.checks.length || l.checks.some((c) => (of === undefined || c.initiative === of) && c.state !== 'done')) break
    n += 1
  }
  return n
}
// where each initiative that has something to check on this wire is: { initiative (null — what everyone shares), level — what its page shows, last — the
// highest level it has a check in, finished — everything of its own is confirmed: it holds the row back no more }
export function partsOf(wire, initiatives) {
  return [null, ...initiatives.map((i) => i.id)].flatMap((id) => {
    const last = wire.levels.reduce((n, l) => (l.checks.some((c) => c.initiative === id) ? l.n : n), 0)
    if (!last) return []
    const through = levelOf(wire, id)
    return [{ initiative: id, level: Math.min(through, last), last, finished: through >= last }]
  })
}
const endOf = (m) => m.end || m.date
// What to tell, not to stop: a level under others with nothing to check (the row stops there) · a checkpoint, or an initiative's, dated after the
// milestone by which its level is wanted. Only what the days say; a milestone's date is never copied onto a checkpoint
export function warningsOf(b) {
  const out = []
  const ms = b.milestones.filter((m) => b.targets[m.id]).sort((x, y) => (endOf(x) < endOf(y) ? -1 : 1))
  for (const w of b.wires) {
    const top = w.levels.reduce((n, l) => (l.checks.length ? l.n : n), 0)
    for (const l of w.levels) {
      if (!l.checks.length && l.n < top) out.push({ kind: 'empty_level', wire: w.id, level: l.n })
      const m = ms.find((x) => (b.targets[x.id][w.id] || 0) >= l.n)
      if (m) for (const c of l.checks) if (c.state !== 'done' && c.due && c.due > endOf(m)) out.push({ kind: 'after_milestone', wire: w.id, level: l.n, check: c.id, milestone: m.id, due: c.due, by: endOf(m) })
    }
  }
  for (const i of b.initiatives) {
    if (!i.due) continue
    for (const w of b.wires) for (const c of allChecks(w)) if (c.initiative === i.id && c.due && c.due > i.due) out.push({ kind: 'after_initiative', wire: w.id, check: c.id, initiative: i.id, due: c.due, by: i.due })
  }
  return out
}
// Everything a board says that is counted, put on it anew → the same board
export function derive(b) {
  for (const w of b.wires) {
    w.level = levelOf(w)
    w.parts = partsOf(w, b.initiatives)
    // who holds the row back: an open check of theirs in the next level
    w.behind = [...new Set((w.levels[w.level]?.checks || []).filter((c) => c.state !== 'done').map((c) => c.initiative))]
    w.asks = allChecks(w).filter((c) => c.state === 'proposed' || !!c.reopen).length
    for (const l of w.levels) l.reached = l.n <= w.level
  }
  b.warnings = warningsOf(b)
  return b
}
// One initiative's own board: the same frame, its own checks and words, the project's milestone lines. A row it has nothing in is level 0 with none: true
export function boardOf(board, id) {
  const b = copy(board)
  for (const w of b.wires) {
    const part = partsOf(w, b.initiatives).find((p) => p.initiative === id)
    for (const l of w.levels) { l.checks = l.checks.filter((c) => c.initiative === id); l.about = l.abouts[id] || l.about; l.reached = !!part && l.n <= part.level }
    Object.assign(w, { level: part?.level || 0, finished: !!part?.finished, none: !part, asks: allChecks(w).filter((c) => c.state === 'proposed' || !!c.reopen).length })
  }
  b.initiative = id
  b.warnings = board.warnings.filter((x) => !x.check || !!findCheck(b, x.check))
  return b
}
// which rows go up or down between two boards → [{ wire, initiative: null — the whole board's, from, to }]
export function leveledOf(before, after) {
  const out = []
  for (const w of after.wires) {
    const old = before.wires.find((x) => x.id === w.id)
    if (!old) continue
    if (old.level !== w.level) out.push({ wire: w.id, initiative: null, from: old.level, to: w.level })
    for (const i of after.initiatives) {
      const a = old.parts.find((p) => p.initiative === i.id), z = w.parts.find((p) => p.initiative === i.id)
      if (a && z && a.level !== z.level) out.push({ wire: w.id, initiative: i.id, from: a.level, to: z.level })
    }
  }
  return out
}

// ---------- changing ----------
function whoOf(b, x) {
  if (x === null || x === undefined || x === '') return null
  const userId = isObj(x) && x.userId ? String(x.userId) : null, text = clean(isObj(x) ? x.text : x, LIMITS.who)
  if (userId && !b.people.some((p) => p.id === userId)) throw new BoardError('bad_person')
  return userId ? { userId, text: b.people.find((p) => p.id === userId).name || text } : text ? { text } : null
}
const dayOf = (x) => { if (x === null || x === undefined || x === '') return null; if (!isDay(x)) throw new BoardError('bad_date'); return x }
// the fields of a thing with a person and days, those an op names (put: onto what)
function onto(b, put, op) {
  if (has(op, 'starts')) put.starts = dayOf(op.starts)
  if (has(op, 'due')) put.due = dayOf(op.due)
  if (put.starts && put.due && put.due < put.starts) throw new BoardError('dates_order')
}
const must = (x, code) => { if (!x) throw new BoardError(code); return x }
const levelAt = (wire, n) => must(wire.levels.find((l) => l.n === n), 'no_level')
const place = (level, check, before) => { const i = before ? level.checks.findIndex((c) => c.id === before) : -1; level.checks.splice(i < 0 ? level.checks.length : i, 0, check) }
const fresh = (b, id) => { if (!isTemp(id) || findCheck(b, id) || initiativeOf(b, id) || b.wires.some((w) => w.id === id)) throw new BoardError('bad_id'); return id }
const initiativeRef = (b, x) => (x === null || x === undefined || x === '' ? null : must(initiativeOf(b, x), 'no_initiative').id)
const titleOf = (x) => must(clean(x, LIMITS.title), 'no_title')
const short = (s) => (s.length > 40 ? `${s.slice(0, 39)}…` : s)

// each op onto b → [ko, en]: what it did, in words
const DO = {
  move_check(b, op) {
    const at = must(findCheck(b, op.check), 'no_check'), wire = must(wireOf(b, op.wire ?? at.wire.id), 'no_wire'), level = levelAt(wire, op.level ?? at.level.n)
    if (level !== at.level && level.checks.length >= LIMITS.checksPerLevel) throw new BoardError('full_level')
    at.level.checks.splice(at.i, 1)
    if (!allChecks(at.wire).length && wire !== at.wire) throw new BoardError('empty_wire')
    place(level, at.check, op.before)
    if (has(op, 'initiative')) at.check.initiative = initiativeRef(b, op.initiative)
    const from = `${at.wire.title} ${at.level.name}`, to = `${wire.title} ${level.name}`, t = short(at.check.text)
    return at.level === level ? [`「${t}」 순서를 바꿈`, `Reordered “${t}”`] : [`「${t}」 옮김: ${from} → ${to}`, `Moved “${t}”: ${from} → ${to}`]
  },
  add_check(b, op) {
    const wire = must(wireOf(b, op.wire), 'no_wire'), level = levelAt(wire, op.level), text = must(clean(op.text, LIMITS.text), 'no_text')
    if (level.checks.length >= LIMITS.checksPerLevel) throw new BoardError('full_level')
    // (found: words that say it may be true already — it waits for the owner's 「확인」, never done by itself)
    const c = { id: fresh(b, op.id), text, initiative: initiativeRef(b, op.initiative), assignee: whoOf(b, op.assignee), starts: null, due: null, state: op.found ? 'proposed' : 'open',
      ...(op.found ? { evidence: op.found, ...(typeof op.confidence === 'number' ? { confidence: op.confidence } : {}) } : {}), ...(op.from ? { from: op.from } : {}), by: op.by === 'assistant' ? 'assistant' : 'person' }
    onto(b, c, op)
    place(level, c, op.before)
    return [`더함: ${wire.title} ${level.name} — ${short(text)}`, `Added to ${wire.title} ${level.name}: ${short(text)}`]
  },
  edit_check(b, op) {
    const { check: c } = must(findCheck(b, op.check), 'no_check')
    if (has(op, 'text')) c.text = must(clean(op.text, LIMITS.text), 'no_text')
    if (has(op, 'initiative')) c.initiative = initiativeRef(b, op.initiative)
    if (has(op, 'assignee')) c.assignee = whoOf(b, op.assignee)
    onto(b, c, op)
    return [`고침: ${short(c.text)}`, `Changed: ${short(c.text)}`]
  },
  remove_check(b, op) {
    const at = must(findCheck(b, op.check), 'no_check')
    at.level.checks.splice(at.i, 1)
    if (!allChecks(at.wire).length) throw new BoardError('empty_wire')
    return [`뺌: ${short(at.check.text)}`, `Removed: ${short(at.check.text)}`]
  },
  describe_level(b, op) {
    const wire = must(wireOf(b, op.wire), 'no_wire'), level = levelAt(wire, op.level), id = initiativeRef(b, op.initiative), text = clean(op.about, LIMITS.about)
    if (id === null) level.about = text || null
    else if (text) level.abouts[id] = text
    else delete level.abouts[id]
    const at = `${wire.title} ${level.name}${id ? ` (${initiativeOf(b, id).title})` : ''}`
    return text ? [`설명: ${at} — ${short(text)}`, `Described ${at}: ${short(text)}`] : [`설명 지움: ${at}`, `Cleared the description of ${at}`]
  },
  // by this milestone, up to this level of the row (level null: nothing is wanted of the row by then)
  set_target(b, op) {
    const m = must(b.milestones.find((x) => x.id === op.milestone), 'no_milestone'), wire = must(wireOf(b, op.wire), 'no_wire'), t = { ...(b.targets[m.id] || {}) }
    const level = op.level === null || op.level === 0 ? null : levelAt(wire, op.level)
    if (level) t[wire.id] = level.n; else delete t[wire.id]
    if (Object.keys(t).length) b.targets[m.id] = t; else delete b.targets[m.id]
    return level ? [`「${m.title}」까지: ${wire.title} → ${level.name}`, `By “${m.title}”: ${wire.title} → ${level.name}`] : [`「${m.title}」에서 ${wire.title} 뺌`, `Took ${wire.title} off “${m.title}”`]
  },
  add_initiative(b, op) {
    if (b.initiatives.length >= LIMITS.initiatives) throw new BoardError('too_many_initiatives')
    const i = { id: fresh(b, op.id), title: titleOf(op.title), about: clean(op.about, LIMITS.longAbout) || null, lead: whoOf(b, op.lead), starts: null, due: null, ...(op.from ? { from: op.from } : {}), ...(op.by === 'assistant' ? { by: 'assistant' } : {}) }
    onto(b, i, op)
    b.initiatives.push(i)
    return [`과제 더함: ${i.title}`, `Added the initiative ${i.title}`]
  },
  edit_initiative(b, op) {
    const i = must(initiativeOf(b, op.initiative), 'no_initiative')
    if (has(op, 'title')) i.title = titleOf(op.title)
    if (has(op, 'about')) i.about = clean(op.about, LIMITS.longAbout) || null
    if (has(op, 'lead')) i.lead = whoOf(b, op.lead)
    onto(b, i, op)
    return [`과제 고침: ${i.title}`, `Changed the initiative ${i.title}`]
  },
  // what was the initiative's to check stays, as everyone's
  remove_initiative(b, op) {
    const i = must(initiativeOf(b, op.initiative), 'no_initiative')
    b.initiatives = b.initiatives.filter((x) => x !== i)
    for (const w of b.wires) for (const l of w.levels) { delete l.abouts[i.id]; for (const c of l.checks) if (c.initiative === i.id) c.initiative = null }
    return [`과제 뺌: ${i.title} (확인할 것은 함께하는 것으로 남음)`, `Removed the initiative ${i.title} (its checkpoints stay, shared by all)`]
  },
  rename_wire(b, op) {
    const w = must(wireOf(b, op.wire), 'no_wire'), was = w.title, title = clean(op.title, LIMITS.title)
    // (without a name: back to the frame's own; a row the project made itself has none to go back to)
    if (!title && !w.frame) throw new BoardError('no_title')
    w.title = title || w.frame; w.renamed = !!title && title !== w.frame
    return [`줄 이름: ${was} → ${w.title}`, `Renamed the row ${was} → ${w.title}`]
  },
  // a row of the project's own, beside the frame's seven: its name, viewpoint and levels. Nothing takes such a row out but going back on the change that
  // put it in (undoOn). The server refuses to save one with nothing to check (projectBoard.js)
  add_wire(b, op) {
    if (b.wires.filter((w) => w.key === 'custom').length >= LIMITS.customWires) throw new BoardError('too_many_wires')
    const id = fresh(b, op.id), title = titleOf(op.title), names = arr(op.levels).map((x) => clean(x, LIMITS.levelName)), about = clean(op.about, LIMITS.longAbout)
    if (names.length < LIMITS.levels[0] || names.length > LIMITS.levels[1] || names.some((x) => !x)) throw new BoardError('bad_levels')
    const views = [...arr(b.views).map((v) => v.key), ...b.wires.map((w) => w.view)]
    b.wires.push({ id, key: 'custom', view: views.includes(op.view) ? op.view : views[0], title, frame: null, renamed: false, ...(about ? { about } : {}), ...(op.by === 'assistant' ? { by: 'assistant' } : {}),
      levels: names.map((name, i) => ({ id: `${id}.${i + 1}`, n: i + 1, name, about: null, abouts: {}, checks: [] })) })
    return [`줄 더함: ${title}`, `Added the row ${title}`]
  },
}
// The ops, in order, onto a copy of the board. Any one that cannot be done throws (BoardError: code, at — its place) and nothing is done.
// owner: may do what only the owner may · max: how many at once → { board, changes: [{ op, i, ko, en }], leveled, touched: ids whose place an op named }
export function applyOps(board, ops, { owner = !!board.canEdit, max = LIMITS.ops } = {}) {
  if (!Array.isArray(ops) || !ops.length) throw new BoardError('bad_op')
  if (ops.length > max) throw new BoardError('too_many_ops')
  const b = derive(copy(board)), before = copy(b), changes = [], touched = new Set()
  ops.forEach((op, i) => {
    try {
      if (!isObj(op) || !has(DO, op.op)) throw new BoardError('bad_op')
      // (what was found to be true already is the draft's word to the owner)
      if (!owner && (OWNER_OPS.includes(op.op) || op.found)) throw new BoardError('owner_only')
      const [ko, en] = DO[op.op](b, op)
      if (['move_check', 'add_check', 'remove_check'].includes(op.op)) touched.add(op.check || op.id)
      changes.push({ op: op.op, i, ko, en })
    } catch (e) { if (e instanceof BoardError) e.at = i; throw e }
  })
  derive(b)
  return { board: b, changes, leveled: leveledOf(before, b), touched: [...touched] }
}

// ---------- what changed, and back ----------
// A board as parts, each by a key: k — a checkpoint's place and fields (never its judgements: those stay with it and are not undone here) · i — an
// initiative · w — a row of the project's own · d — a level's words (d:<level>, d:<level>/<initiative>) · t — a milestone's level · n — a name a person gave a row
function partsMap(b) {
  const m = new Map()
  for (const w of b.wires) {
    if (w.key === 'custom') m.set(`w:${w.id}`, { view: w.view, levels: w.levels.map((l) => l.name) })
    if (w.renamed) m.set(`n:${w.id}`, w.title)
    for (const l of w.levels) {
      if (l.about) m.set(`d:${l.id}`, l.about)
      for (const [i, t] of Object.entries(l.abouts)) m.set(`d:${l.id}/${i}`, t)
      l.checks.forEach((c, ord) => m.set(`k:${c.id}`, { text: c.text, level: l.id, initiative: c.initiative ?? null, assignee: c.assignee ?? null, starts: c.starts ?? null, due: c.due ?? null, ord }))
    }
  }
  b.initiatives.forEach((i) => m.set(`i:${i.id}`, { title: i.title, about: i.about ?? null, lead: i.lead ?? null, starts: i.starts ?? null, due: i.due ?? null }))
  for (const [ms, t] of Object.entries(b.targets)) for (const [w, n] of Object.entries(t)) m.set(`t:${ms}/${w}`, n)
  return m
}
// touched: the checkpoints an op placed — the others' order only shifted, which is no change of theirs → { before, after }: key → value | null
export function diffOf(prev, next, touched = []) {
  const a = partsMap(prev), z = partsMap(next), placed = new Set(touched), before = {}, after = {}
  for (const k of new Set([...a.keys(), ...z.keys()])) {
    let x = a.get(k) ?? null, y = z.get(k) ?? null
    if (x && y && k[0] === 'k' && x.level === y.level && !placed.has(k.slice(2))) { x = { ...x }; y = { ...y }; delete x.ord; delete y.ord }
    if (!same(x, y)) { before[k] = x; after[k] = y }
  }
  return Object.keys(after).length ? { before, after } : null
}
// One saved change taken back, part by part and field by field, where nothing changed them since → { board, n: how many parts went back, touched }.
// gone: id → a checkpoint or an initiative taken out (as it would stand now): what comes back is that very one
export function undoOn(board, detail, gone = new Map()) {
  const b = derive(copy(board)), touched = new Set()
  let n = 0
  const levels = new Map(b.wires.flatMap((w) => w.levels.map((l) => [l.id, l])))
  const keys = Object.keys(detail?.after || {}).sort((x, y) => 'indtkw'.indexOf(x[0]) - 'indtkw'.indexOf(y[0]))
  const back = (o, was, is, fields) => { let did = false; for (const f of fields) if (!same(was[f], is[f]) && same(o[f], is[f])) { o[f] = was[f] ?? null; did = true } return did }
  const dropped = [], rows = []
  for (const k of keys) {
    const was = detail.before?.[k] ?? null, is = detail.after[k] ?? null, id = k.slice(2), [at, sub] = id.split('/')
    if (k[0] === 'i') {
      const i = initiativeOf(b, id)
      if (was && is) { if (i && back(i, was, is, ['title', 'about', 'lead', 'starts', 'due'])) n += 1 }
      else if (was && !i) { b.initiatives.push({ id, ...was, ...(gone.get(id)?.from ? { from: gone.get(id).from } : {}) }); n += 1 }
      else if (!was && i) dropped.push(i)
    } else if (k[0] === 'w') {
      if (!was && b.wires.some((w) => w.id === id)) rows.push(id)
    } else if (k[0] === 'n') {
      const w = b.wires.find((x) => x.id === id)
      if (w && same(w.renamed ? w.title : null, is) && (was || w.frame)) { w.title = was || w.frame; w.renamed = !!was; n += 1 }
    } else if (k[0] === 'd') {
      const l = levels.get(at)
      if (!l || !same(sub ? l.abouts[sub] : l.about, is) || (sub && !initiativeOf(b, sub))) continue
      if (!sub) l.about = was; else if (was) l.abouts[sub] = was; else delete l.abouts[sub]
      n += 1
    } else if (k[0] === 't') {
      const t = { ...(b.targets[at] || {}) }
      if (!same(t[sub], is) || !b.milestones.some((m) => m.id === at) || !b.wires.some((w) => w.id === sub)) continue
      if (was) t[sub] = was; else delete t[sub]
      if (Object.keys(t).length) b.targets[at] = t; else delete b.targets[at]
      n += 1
    } else if (k[0] === 'k') {
      const cur = findCheck(b, id), put = (c, level, ord) => { levels.get(level).checks.splice(Math.min(ord ?? Infinity, levels.get(level).checks.length), 0, c); touched.add(id) }
      if (!was) { if (cur && cur.level.id === is.level) { cur.level.checks.splice(cur.i, 1); touched.add(id); n += 1 } continue }
      if (!is) {
        if (!cur && gone.has(id) && levels.has(was.level)) { put({ ...gone.get(id), text: was.text, assignee: was.assignee, starts: was.starts, due: was.due, initiative: initiativeOf(b, was.initiative) ? was.initiative : null }, was.level, was.ord); n += 1 }
        continue
      }
      if (!cur) continue
      let did = back(cur.check, was, is, ['text', 'initiative', 'assignee', 'starts', 'due'])
      if (cur.check.initiative && !initiativeOf(b, cur.check.initiative)) cur.check.initiative = null
      if (has(was, 'ord') && cur.level.id === is.level && levels.has(was.level) && (was.level !== is.level || was.ord !== is.ord)) { cur.level.checks.splice(cur.i, 1); put(cur.check, was.level, was.ord); did = true }
      if (did) n += 1
    }
  }
  // (an initiative the change added goes last, once its checkpoints went — unless someone gave it others since)
  for (const i of dropped) {
    if (b.wires.some((w) => allChecks(w).some((c) => c.initiative === i.id))) continue
    b.initiatives = b.initiatives.filter((x) => x !== i)
    for (const l of levels.values()) delete l.abouts[i.id]
    n += 1
  }
  // (a row it added, too, once nothing is left to check on it)
  for (const id of rows) {
    if (allChecks(b.wires.find((w) => w.id === id)).length) continue
    b.wires = b.wires.filter((w) => w.id !== id)
    for (const [m, t] of Object.entries(b.targets)) { delete t[id]; if (!Object.keys(t).length) delete b.targets[m] }
    n += 1
  }
  return { board: derive(b), n, touched: [...touched] }
}
// One line for the project's record and its chip
export function summaryOf(changes, en = false) {
  const first = changes[0]?.[en ? 'en' : 'ko'] || ''
  return changes.length > 1 ? (en ? `Changed the plan: ${first} and ${changes.length - 1} more` : `계획을 고쳤어요: ${first} 외 ${changes.length - 1}개`) : en ? `Changed the plan: ${first}` : `계획을 고쳤어요: ${first}`
}

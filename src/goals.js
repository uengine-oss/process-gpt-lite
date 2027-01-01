// 프로젝트 목표 — what the panel and its sheet compute from GET /threads/:id/goals (server lib/projectGoals.js keeps the goals, the wires' levels
// and their checkpoints; ProjectGoals.vue · ProjectGoalsSheet.vue show them — change project-goals-alignment). Pure: a wire's level and beads,
// where each wire stands against the next milestone (갖춤 · 남음 · 멈춤 — stuck first), the counts' words, a KPI's numbers, the document an edit
// sends back, and a first draft laid on the empty board (the board's own rules: server/shared/boardOps.js). A level is a name, never a percentage: nothing here divides.
import { dayLabel, badgeOf, localDay } from './milestones.js'
import { applyOps, BoardError, LIMITS } from '../server/shared/boardOps.js'

export const VIEWS = ['customer', 'solution', 'work']
const VIEW_NAME = { customer: ['고객', 'Customer'], solution: ['솔루션', 'Solution'], work: ['일하는 방식', 'Way of working'] }
export const viewName = (key, en = false) => VIEW_NAME[key]?.[en ? 1 : 0] || ''
const list = (x) => (Array.isArray(x) ? x : [])
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)

// ---------- a wire ----------
const full = (l, ok) => list(l?.checks).length > 0 && l.checks.every((c) => ok.includes(c.state))
const climbed = (w, ok) => { let n = 0; for (const l of list(w?.levels)) { if (!full(l, ok)) break; n += 1 } return n }
// how many levels from the first one up are reached (every checkpoint of each done) — the server says it (level); the same rule when it did not
export const levelOf = (w) => (Number.isInteger(w?.level) ? w.level : climbed(w, ['done']))
// what a draft's evidence would reach once the person confirms it (a draft holds proposed checks, never done ones)
export const foundLevel = (w) => climbed(w, ['done', 'proposed'])
export const levelName = (w, n = levelOf(w)) => list(w?.levels)[n - 1]?.name || ''
// said of a draft's wire: where the owner's confirming would bring it — 「확인하면 1단계 「누구인지 앎」」, never as reached; '' when it stays
export function ifConfirmed(w, en = false) {
  const n = foundLevel(w)
  return n > levelOf(w) ? (en ? `Level ${n}, “${levelName(w, n)}”, once confirmed` : `확인하면 ${n}단계 「${levelName(w, n)}」`) : ''
}
// a checkpoint waiting for the owner's word: found by the AI, or found to no longer hold
export function asksOne(c) { return c?.state === 'proposed' || (c?.state === 'done' && isObj(c.reopen)) }
export const asksOf = (w) => list(w?.levels).flatMap((l) => list(l.checks)).filter(asksOne).length
export const kpiAsks = (g) => isObj(g?.kpi?.proposed)
export const asksCount = (s) => list(s?.wires).reduce((n, w) => n + asksOf(w), 0) + list(s?.goals).filter(kpiAsks).length

// ---------- against the next milestone ----------
const wantOf = (s, id) => list(s?.next?.wires).find((x) => x.id === id) || null
// every wire as the panel shows it, in the viewpoints' order
//   beads  [{n, name, on: reached, want: the level the next milestone wants}]
//   status met · left · stuck · none (no level wanted by the next milestone)      gap  how many levels are left to it
export function rowsOf(s) {
  const at = (w) => { const i = VIEWS.indexOf(w.view); return i < 0 ? VIEWS.length : i }
  return [...list(s?.wires)].sort((a, b) => at(a) - at(b)).map((w) => {
    const level = levelOf(w)
    const x = wantOf(s, w.id)
    const want = Number(x?.want) > 0 ? Number(x.want) : 0
    return { id: w.id, wire: w, view: w.view, title: w.title || '', level, levelName: levelName(w, level), want, wantName: want ? levelName(w, want) : '',
      status: want ? x.status || (level >= want ? 'met' : 'left') : 'none', gap: Math.max(0, want - level), asks: asksOf(w),
      beads: list(w.levels).map((l, i) => ({ n: i + 1, name: l.name, on: i < level, want: i + 1 === want })) }
  })
}
const ORDER = { stuck: 0, left: 1, none: 2, met: 3 }
// what is still to be reached, the stuck ones first (each group in the viewpoints' order)
export const todoRows = (rows) => rows.filter((r) => r.status === 'stuck' || r.status === 'left').sort((a, b) => ORDER[a.status] - ORDER[b.status])
export const metRows = (rows) => rows.filter((r) => r.status === 'met')
// the strip: one segment a wire that the milestone wants something of — reached, then left, then stuck
export const segments = (rows) => ['met', 'left', 'stuck'].flatMap((st) => rows.filter((r) => r.status === st).map((r) => ({ id: r.id, status: st })))
export const countsOf = (rows) => ({ met: rows.filter((r) => r.status === 'met').length, left: rows.filter((r) => r.status === 'left').length, stuck: rows.filter((r) => r.status === 'stuck').length })
// 「3개 갖춤 · 3개 남음 · 1개 멈춤」 (short — the folded head: 「3 갖춤 · 3 남음 · 1 멈춤」); a zero is left out, except when all are
export function countsText({ met = 0, left = 0, stuck = 0 } = {}, { en = false, short = false } = {}) {
  const u = short ? '' : '개'
  const parts = en ? [[met, `${met} reached`], [left, `${left} to go`], [stuck, `${stuck} stuck`]] : [[met, `${met}${u} 갖춤`], [left, `${left}${u} 남음`], [stuck, `${stuck}${u} 멈춤`]]
  const some = parts.filter(([n]) => n > 0)
  return (some.length ? some : parts.slice(0, 1)).map(([, t]) => t).join(' · ')
}
// a row's last word in the panel
export const rowWord = (r, en = false) => (r.status === 'stuck' ? (en ? 'Stuck' : '멈춤') : r.status === 'met' ? (en ? 'Reached' : '갖춤') : r.gap ? (en ? `${r.gap} level${r.gap > 1 ? 's' : ''} to go` : `${r.gap}단계 남음`) : '')
// the whole of a row for a screen reader: 「기회, 6단계 가운데 2단계 해결책이 필요함, 멈춤, 가치를 확인함까지 필요」
export function rowLabel(r, en = false) {
  const n = r.beads.length
  const bits = en
    ? [r.title, r.level ? `level ${r.level} of ${n}, ${r.levelName}` : `not at the first of ${n} levels yet`, r.status === 'stuck' && 'stuck', r.want && r.status !== 'met' && `${r.wantName} wanted next`, r.asks && `${r.asks} to confirm`]
    : [r.title, r.level ? `${n}단계 가운데 ${r.level}단계 ${r.levelName}` : `${n}단계 가운데 아직 첫 단계 전`, r.status === 'stuck' && '멈춤', r.want && r.status !== 'met' && `「${r.wantName}」까지 필요`, r.asks && `확인할 것 ${r.asks}개`]
  return bits.filter(Boolean).join(', ')
}
export const leveledText = (title, name, up, en = false) => (en ? `${title} is ${up ? 'now at' : 'back to'} “${name}”` : `${title}: ${up ? '이제' : '다시'} 「${name}」 단계예요`)
// days since a wire last moved (a moment → whole days), null when it never did
export const daysStill = (w, now = Date.now()) => { const t = Date.parse(w?.lastChangeAt || ''); return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / 86400000)) }

// ---------- milestones ----------
export const msDay = (m, { today = localDay(), en = false } = {}) => (m ? dayLabel(m.date, { today, en }) : '')
export const msBadge = (m, { today = localDay(), en = false, soonDays = 7 } = {}) => (m ? badgeOf(m, today, soonDays, en) : '')

// ---------- goals and their numbers ----------
// a number the person typed (「1,200」 · 「2.5」) → number, null when empty, NaN when it is not one
export function numOf(v) {
  const s = String(v ?? '').replace(/,/g, '').trim()
  return s === '' ? null : Number(s)
}
export const kpiText = (n, unit = '') => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)) ? '' : `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 })}${unit ? (/^[A-Za-z]{2,}/.test(unit) ? ` ${unit}` : unit) : ''}`)
export const newId = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('')
export const formOf = (g = null) => ({ id: g?.id || null, title: g?.title || '', name: g?.kpi?.name || '', unit: g?.kpi?.unit || '', base: g?.kpi?.base ?? '', now: g?.kpi?.now ?? '', target: g?.kpi?.target ?? '', milestone: g?.milestone || '', wire: g?.wire || '' })
export const formBad = (f) => (!String(f.title || '').trim() ? 'title' : ['base', 'now', 'target'].some((k) => Number.isNaN(numOf(f[k]))) ? 'number' : null)
// the form put onto the goal it was opened from (null: a new one) — a goal the person wrote or changed is theirs (by person, pinned)
export function goalFrom(f, was = null, at = new Date().toISOString()) {
  const nums = { base: numOf(f.base), now: numOf(f.now), target: numOf(f.target) }
  const has = String(f.name || '').trim() || Object.values(nums).some((n) => n !== null)
  const { kpi: old, ...rest } = was || {}
  const moved = nums.now !== (old?.now ?? null)
  const { nowFrom, nowAt, proposed, ...kept } = old || {}
  const kpi = has ? { ...kept, name: String(f.name || '').trim() || String(f.title).trim(), unit: String(f.unit || '').trim(), ...nums,
    ...(moved ? (nums.now === null ? {} : { nowAt: at }) : { ...(nowAt ? { nowAt } : {}), ...(nowFrom ? { nowFrom } : {}), ...(proposed ? { proposed } : {}) }) } : null
  return { ...rest, id: was?.id || f.id || newId(), title: String(f.title).trim(), wire: f.wire || null, milestone: f.milestone || null, ...(kpi ? { kpi } : {}), by: 'person', pinned: true, at }
}
// what PUT /goals takes back: the document alone, without what the server derived for the screen
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]))
export const docOf = (s) => ({ goals: list(s?.goals), wires: list(s?.wires).map((w) => pick(w, ['id', 'key', 'view', 'title', 'about', 'parent', 'levels'])), targets: isObj(s?.targets) ? s.targets : {}, ...(list(s?.stakeholders).length ? { stakeholders: s.stakeholders } : {}) })
export const withGoal = (doc, g) => ({ ...doc, goals: doc.goals.some((x) => x.id === g.id) ? doc.goals.map((x) => (x.id === g.id ? g : x)) : [...doc.goals, g] })
export const withoutGoal = (doc, id) => ({ ...doc, goals: doc.goals.filter((g) => g.id !== id) })
// ---------- evidence ----------
// a document in one of the app's folders, as evidence names it (folder:<slug>:<path>) → { slug, path }, null when it is none
export function folderFile(file) { const m = /^folder:([^:\s]+):(.+)$/s.exec(String(file || '')); return m && { slug: m[1], path: m[2] } }
// evidence this person may not open: whose it is, never its name or words (the server leaves those out — ownerOnly). '' when it is open to them
export function shutText(ev, en = false) {
  if (!ev?.ownerOnly) return ''
  if (ev.mail) return en ? 'Found in a mail. Only the owner can open it.' : '메일에서 찾은 근거예요. 주인만 열 수 있어요.'
  if (ev.file) return en ? 'Found in a document. Only people who can open it see what it says.' : '문서에서 찾은 근거예요. 그 문서를 열 수 있는 사람만 내용을 볼 수 있어요.'
  return en ? 'Found in a message only the owner can see.' : '주인에게만 보이는 메시지에서 찾은 근거예요.'
}

// ---------- 말로 고치기 ----------
// what goes back with the answers to what it asked: the first words, then each question with its answer
export const answeredText = (first, asks, en = false) => [first, ...list(asks).map((a) => (en ? `(Asked: ${a.text} Answer: ${a.answer.trim()})` : `(물음: ${a.text} 답: ${a.answer.trim()})`))].join('\n')

// ---------- the first draft, on the board (server lib/projectGoalJobs.js result.ops) ----------
// bare: the empty board as it is read → { board, ops: those that hold, dropped: how many do not any more (a milestone gone since) }
export function layDraft(bare, ops, rev = 'draft') {
  const left = [...list(ops)]
  let dropped = 0
  while (left.length) {
    try { return { board: { ...applyOps(bare, left, { owner: true, max: Infinity }).board, rev }, ops: left, dropped } } catch (e) {
      if (!(e instanceof BoardError) || !Number.isInteger(e.at)) throw e
      left.splice(e.at, 1); dropped += 1
    }
  }
  return { board: { ...bare, rev }, ops: [], dropped }
}
// a row that came with nothing to confirm (the AI's answer for it did not come) gets one a level, as it always did — unless the person put some in (mine)
export const fillOps = (board, mine = [], en = false) => list(board?.wires).filter((w) => w.levels.every((l) => !l.checks.length) && !list(mine).some((o) => ['add_check', 'move_check'].includes(o.op) && [w.id, w.key].includes(o.wire)))
  .flatMap((w) => w.levels.map((l) => ({ op: 'add_check', id: `new:fill-${w.key === 'custom' ? w.id.replace(/^new:/, '') : w.key}-${l.n}`, wire: w.id, level: l.n, text: en ? `“${l.name}” was confirmed` : `「${l.name}」에 이르렀는지 확인했어요`, by: 'assistant' })))
// what 「이대로 정하기」 sends of the draft beside the board: the goals and the stakeholders, their row by its key — one of the project's own by
// what the draft's changes call it (server lib/projectReadOps.js add_wire)
export function draftDoc(d) {
  const key = (id) => { const w = list(d?.wires).find((x) => x.id === id || x.key === id); return !w ? null : w.key === 'custom' ? `new:${w.id}` : w.key }
  return { goals: list(d?.goals).map((g) => ({ ...g, wire: key(g.wire) })), stakeholders: list(d?.stakeholders).map((h) => ({ ...h, wire: key(h.wire) })) }
}
// a draft the AI found by itself (GET …/goals draft: rows with their levels — server lib/projectGoals.js fill) as the board's changes, as the ones a reading
// brings are: what has evidence is found, so it waits for the owner's word once the goals are set
export function draftOps(d) {
  const wires = list(d?.wires), ref = (w) => (w.key === 'custom' ? `new:${w.id}` : w.key), by = 'assistant'
  return [
    ...wires.filter((w) => w.key === 'custom').map((w) => ({ op: 'add_wire', id: ref(w), title: w.title, view: w.view, ...(w.about ? { about: w.about } : {}), levels: w.levels.map((l) => l.name), by })),
    ...wires.flatMap((w) => w.levels.flatMap((l, i) => l.checks.map((c) => ({ op: 'add_check', id: `new:${c.id}`, wire: ref(w), level: i + 1, text: c.text, ...(c.state === 'proposed' && c.evidence ? { found: c.evidence } : {}), by })))),
    ...Object.entries(isObj(d?.targets) ? d.targets : {}).flatMap(([milestone, t]) => Object.entries(t).flatMap(([id, level]) => { const w = wires.find((x) => x.id === id); return w ? [{ op: 'set_target', milestone, wire: ref(w), level }] : [] })),
  ]
}
export const START_OPS = LIMITS.startOps
const WHY = { limit: ['너무 길거나 많아서 다 읽지 못했어요', 'too long to read all of it'], open: ['열지 못했어요', "couldn't be opened"], kind: ['읽을 수 없는 형식이에요', "a format that can't be read"], picture: ['그림 속 글을 읽지 못했어요', "the words in its pictures couldn't be read"], time: ['시간 안에 읽지 못했어요', 'there was no time to read it'], skip: ['목표와 관련이 없어 보여 건너뛰었어요', 'passed over: it looked unrelated to the goals'] }
// a document that was not read, or not all of it: { name, why, place? } → its name and place, and why
export const unreadText = (u, en = false) => ({ name: [u?.name, u?.place].filter(Boolean).join(' · '), why: (WHY[u?.why] || WHY.open)[en ? 1 : 0] })
// What a reading brought beside the changes, for the person to know: { read, unread, conflicts: [{ title, id?, now?, dates: [{ starts?, due?, from? }] }] — the
// material gives other days —, unplaced: [{ text, lead?, starts?, due?, from? }] — nothing on the board took it }
export const foundOf = (r) => ({ read: r?.read || null, unread: list(r?.unread), conflicts: list(r?.conflicts), unplaced: list(r?.unplaced) })
// A reading's changes onto a board that may have moved on since (it was read minutes, or a day, ago): what is on it already is left out — the same words, a
// day or a person that was filled in meanwhile. Only the very same; whether two different sentences mean one thing was the reading's to judge
export function stillNew(board, ops) {
  const checks = list(board?.wires).flatMap((w) => w.levels.flatMap((l) => l.checks)), there = new Map()
  return list(ops).flatMap((o) => {
    const op = there.has(o.initiative) ? { ...o, initiative: there.get(o.initiative) } : o
    if (op.op === 'add_initiative') { const i = board.initiatives.find((x) => x.title === op.title); if (i) { there.set(op.id, i.id); return [] } }
    if (op.op === 'add_check' && checks.some((c) => c.text === op.text)) return []
    if (op.op !== 'edit_check' && op.op !== 'edit_initiative') return [op]
    const was = op.op === 'edit_check' ? checks.find((c) => c.id === op.check) : board.initiatives.find((i) => i.id === op.initiative)
    const { op: kind, check, initiative, ...fields } = op, empty = Object.fromEntries(Object.entries(fields).filter(([k]) => was && !was[k]))
    return Object.keys(empty).length ? [{ op: kind, ...(kind === 'edit_check' ? { check } : { initiative }), ...empty }] : []
  })
}
// what 다시 읽기 found, looked at and done with: on this device, until it is read again
const SEEN = (id) => `pgl-goals-reread:${id}`
export const rereadSeen = (id) => { try { return localStorage.getItem(SEEN(id)) || '' } catch { return '' } }
export const setRereadSeen = (id, job) => { try { localStorage.setItem(SEEN(id), job || '') } catch { /* a private window */ } }
// which of them one is, whatever else of the list has gone since
export const foundKey = (o) => o.id || `${o.op}:${o.check || o.initiative || ''}`
// those chosen of them (keys) → [{ key, op }]: a checkpoint whose initiative was not chosen comes as everyone's
export function chosenOf(ops, keys) {
  const picked = new Set(keys), out = new Set(ops.filter((o) => o.op === 'add_initiative' && !picked.has(foundKey(o))).map((o) => o.id))
  return ops.filter((o) => picked.has(foundKey(o))).map((o) => ({ key: foundKey(o), op: out.has(o.initiative) ? { ...o, initiative: null } : o }))
}
// 「대화 420개와 문서 14개를 읽었어요」
export function readText(r, en = false) {
  const m = Number(r?.messages) || 0, f = Number(r?.files) || 0
  if (!m && !f) return ''
  return en ? `Read ${[m && `${m} message${m > 1 ? 's' : ''}`, f && `${f} document${f > 1 ? 's' : ''}`].filter(Boolean).join(' and ')}.` : `${[m && `대화 ${m}개`, f && `문서 ${f}개`].filter(Boolean).join('와 ')}를 읽었어요.`
}
export const isEmpty = (s) => !s || !!s.empty || (!list(s.goals).length && !list(s.wires).length)

// ---------- a skill ----------
// the words put into the room's composer for a company skill (never sent by itself)
export function trySkill(c, need, en = false) {
  const label = c.label || c.name
  const as = c.label && c.name && c.label !== c.name ? ` (${c.name})` : ''
  return en ? `Use the “${label}” skill${as} for this: ${need || ''}`.trimEnd() : `「${label}」 스킬${as}로 해 줘: ${need || ''}`.trimEnd()
}
// an https address on github.com, or '' — the one kind of outside link the card opens
export function githubUrl(u) { try { const x = new URL(String(u)); return x.protocol === 'https:' && x.hostname === 'github.com' ? x.href : '' } catch { return '' } }
export const repoOf = (u) => { const h = githubUrl(u); return h ? new URL(h).pathname.split('/').filter(Boolean).slice(0, 2).join('/') : '' }

// ---------- 「목표 정하기」: the first screen filled from what was read (server lib/projectGoalStart.js readStart) ----------
// a field: its words, what it was read from and the words it had then — once the person changed them, the source is no longer said to be theirs
export const field = (x = {}) => ({ text: x.text || '', was: x.text || '', evidence: x.evidence || null, question: x.question || '' })
export const sourceNow = (f) => (f?.evidence && f.text.trim() === f.was ? f.evidence : null)
export const firstForm = (r) => ({ purposeWas: r?.purposeWas, purpose: field(r?.purpose), goals: list(r?.goals).map((g) => ({ goal: { id: g.id, title: g.title, ...(g.kpi ? { kpi: g.kpi } : {}) }, was: g.title, evidence: g.evidence || null, success: field(g.success) })),
  asks: list(r?.asks).map((a) => ({ id: a.id, label: a.label, hint: a.hint || '', ...field(a) })) })
// what is sent to be put in order: only what the person has in front of them
export const confirmedForm = (f) => ({ purpose: f.purpose.text.trim(),
  goals: f.goals.map(({ goal, was, evidence, success }) => ({ title: goal.title, ...(goal.kpi ? { kpi: goal.kpi } : {}), ...(goal.milestone ? { milestone: goal.milestone } : {}), success: success.text.trim(), ...(evidence && goal.title === was ? { evidence } : {}), by: goal.by === 'person' ? 'person' : 'assistant' })),
  answers: f.asks.map((a) => ({ id: a.id, q: a.question || a.label, ...(a.text.trim() ? { text: a.text.trim() } : { skipped: true }) })) })
// …and back, when the window was closed meanwhile (the job keeps both)
export function backToForm(first, input) {
  const f = firstForm(first)
  if (!input) return f
  f.purpose.text = input.purpose || ''
  const old = f.goals
  f.goals = list(input.goals).map((g, i) => { const o = old.find((x) => x.was === g.title); return { goal: { id: `k${i + 1}`, title: g.title, ...(g.kpi ? { kpi: g.kpi } : {}), ...(g.milestone ? { milestone: g.milestone } : {}), ...(g.by === 'person' ? { by: 'person' } : {}) }, was: o?.was || '', evidence: o?.evidence || null, success: { ...(o?.success || field()), text: g.success || '' } } })
  for (const a of f.asks) a.text = list(input.answers).find((x) => x.id === a.id)?.a || ''
  return f
}
// what stays with a goal once it is set: the room's messages and files, a document of the project's folder, and the mail (the others are shown here only)
export const staysWith = (e) => !!(e?.messageId || e?.mail || folderFile(e?.file))
const FROM = { message: ['대화에서', 'From the chat'], file: ['파일에서', 'From a file'], mail: ['받은 메일에서', 'From a received mail'], principles: ['프로젝트 원칙에서', "From the project's principles"], topic: ['대화 주제 요약에서', "From a topic's summary"], milestone: ['마일스톤에서', 'From a milestone'], card: ['시작 카드에서', 'From the start card'] }
export const sourceText = (e, en = false) => `${(FROM[e?.kind] || ['프로젝트 자료에서', "From the project's material"])[en ? 1 : 0]}${e?.name ? ` · ${e.name}` : ''}`
// where one was found: the document and its place in it, the conversation, or the mail
export const placeText = (e, en = false) => (e?.name ? [e.name, e.place].filter(Boolean).join(' · ') : e?.mail ? FROM.mail[en ? 1 : 0] : e?.messageId ? FROM.message[en ? 1 : 0] : e?.place || '')
// how long it has been, once that is worth saying — a reading may take minutes
export const sinceText = (job, en = false) => { const m = Math.floor((Number(job?.seconds) || 0) / 60); return m < 1 ? '' : en ? `${m} min so far` : `시작한 지 ${m}분 됐어요` }
// how long it may take (about: seconds, once the server knows how much there is to read) — and once it took longer than that, so
export const aboutText = (job, en = false) => {
  const about = Number(job?.about) || 0, m = Math.max(1, Math.round(about / 60))
  if (!about) return ''
  if ((Number(job.seconds) || 0) > about) return en ? 'It is taking longer than expected' : '예상보다 오래 걸리고 있어요'
  return en ? `About ${m} min in all` : `전체 ${m}분쯤 걸려요`
}
// what is being read, a line a step: done · now · next (file 0: no document of its own — choosing what to read, putting together what was read: name says so)
export function readingSteps(job, en = false) {
  const p = job?.progress || {}, at = { chat: 0, files: 1, write: 2, lines: 3 }[p.step] ?? 0
  const read = at > 1, part = p.chunks > 1 ? ` (${p.chunk}/${p.chunks})` : ''
  if (job?.status === 'queued') return [{ text: en ? 'Waiting for its turn — others are being read' : '차례를 기다리고 있어요. 앞의 초안이 끝나면 시작해요', state: 'now' }]
  const lines = [
    read ? (en ? `Read ${p.messages} messages${p.topics ? ` · ${p.topics} topic summaries` : ''}` : `대화 ${p.messages}개${p.topics ? ` · 주제 요약 ${p.topics}개` : ''}를 읽었어요`) : at === 1 ? (en ? 'Read the chat, principles and milestones' : '대화 · 원칙 · 마일스톤을 읽었어요') : `${en ? 'Reading the chat, principles and milestones' : '대화 · 원칙 · 마일스톤을 읽고 있어요'}${p.step === 'chat' ? part : ''}`,
    read ? (en ? (p.files ? `Read ${p.files} files` : 'No files to read') : p.files ? `산출물 ${p.files}개를 읽었어요` : '읽을 산출물은 없어요') : p.step === 'files' && !p.file && p.name ? `${p.name}${part}` : p.step === 'files' ? (en ? `Reading files ${p.file}/${p.files} · ${p.name}${part}` : `산출물 ${p.file}/${p.files} · ${p.name}${part}`) : (en ? 'Files' : '산출물 읽기'),
    ...(job?.kind === 'draft' ? [en ? 'Putting the goals in order' : '확인한 목표 정리하기', (en ? 'Writing the levels and what to confirm' : '단계마다 확인할 것 쓰기') + (p.step === 'lines' ? ` ${p.done}/${p.total}` : '')] : job?.kind === 'reread' ? [en ? 'Comparing with the board' : '지금 보드와 비교하기'] : [en ? 'Writing a draft with its sources' : '근거를 붙여 초안 쓰기']),
  ]
  return lines.map((text, i) => ({ text, state: i < at ? 'done' : i === at ? 'now' : 'next' }))
}

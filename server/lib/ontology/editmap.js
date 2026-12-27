// 말로 프로세스 지도 고치기 · 더하기: a person says what to change — on the map's instruction box, in chat, or on a step of
// a running case — and the words become operations on the company's process map, the same corrections 다듬기 keeps (refine.js
// pro_corrections, source said, why = the words). Three scopes, from what is selected: nothing → a new process from words; a process → change
// it; steps/ways inside it → change only within that range (enforced here, not only in the prompt: what the words ask outside is not applied
// and is listed 「범위 밖이라 하지 않았어요」).
//   words → the model (prompts/edit-map.md, rules.edit.judge — the same judge as 다듬기) → operations → checked here: names matched to the
//   company's work (names.js resolveLabels, kept nowhere before 적용), the scope, whether each applies on top of the others (refine.js
//   wontApply) → a preview (before · after drawn with 더함 · 뺌 · 바뀜, a plain list, one question back when unclear) → 적용 (admin) stores
//   them. Nothing changes before 적용; every change is one row in 「고친 기록」 and is undone one by one there.
// A process made by words is a Process on the map with the key said:… (stage 제안, band said): its new steps are Task nodes (kind said, n 0),
// its ways are its new_process row (all decided, in at any θ). A build keeps it (build.js keptAfterBuild); cases that do the same work later
// count on the same task nodes. It runs on both engines like any process (procGraph → snapshot · map engine).
// The model sees only the scope's steps (names, roles, who does them, counts) and ways, never mail text; people's names are masked before
// and put back after.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { maskPii } from '../policy/pii.js'
import { cypher, readGraph } from './store.js'
import { END } from './stats.js'
import { prompt, promptTag, rules as skillRules } from './discovery.js'
import { judge } from './judge.js'
import { ledger } from './review.js'
import { L } from '../lang.js'
import { ALL_OPS, EDIT_OPS, SIDE_OPS, normFix, labelOf, applyCorrections, refinedView, insertCorrection, correctionsOf, baseOf, isSaidKey, wontApply, flowOrder } from './refine.js'
import { graphNow } from './clock.js'

const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })
const sha = (s, n = 10) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, n)
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const flat = (s) => String(s || '').replace(/\s+/g, '')
const fin = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0 }
const iga = (w) => (fin(w) ? '이' : '가')
const eul = (w) => (fin(w) ? '을' : '를')
const wid = (a, b) => `${a}\u0000${b}`
export const OUT_OF_RANGE = '범위 밖이라 하지 않았어요'
export const ADMIN_ONLY = '적용은 관리자만 할 수 있어요 — 의견으로 남길 수 있어요'
const DEFAULTS = { judge: { via: 'claude-cli', model: 'claude-fable-5-2', fallback: 'gateway' }, timeoutMs: 240000, matchTimeoutMs: 30000, maxOps: 12, maxSteps: 16, wordsChars: 600, neighbours: 1, companySteps: 120 }
export const editRules = async () => ({ ...DEFAULTS, ...((await skillRules()).edit || {}) })
const KIND_OF = { add_task: 'add', add_edge: 'add', new_process: 'add', remove_task: 'remove', remove_edge: 'remove' }

// ---------- the scope (pure) ----------
// what an operation touches: the steps and ways it changes (opinions.js reads it too)
export function touchOf({ op, args: a = {} }) {
  switch (op) {
    case 'reverse_edge': case 'remove_edge': case 'add_edge': case 'set_cond': return { tasks: [], ways: [[a.from, a.to]] }
    case 'rename_task': case 'set_role': case 'set_runner': case 'set_requirement': case 'remove_task': return { tasks: [a.task], ways: [] }
    case 'merge_task': return { tasks: [a.task, a.into], ways: [] }
    case 'set_parallel': return { tasks: [a.a, a.b], ways: [] }
    case 'move_task': return { tasks: [a.task, a.after, a.before].filter((k) => k && k !== END), ways: [] }
    case 'add_task': return a.after && a.before ? { tasks: [], ways: [[a.after, a.before]] } : { tasks: [a.after || a.before].filter((k) => k && k !== END), ways: [] }
    case 'set_timer': return { tasks: [a.entry].filter(Boolean), ways: [], process: true }
    case 'new_process': return { tasks: (a.steps || []).map((s) => s.name), ways: (a.ways || []).map((w) => [w.from, w.to]), process: true }
    default: return { tasks: [], ways: [] }
  }
}

// '' when the operation stays inside the range (range: {tasks, ways:[{from,to}]}), else why it does not. Ways inside the range: the ones picked
// and any between two picked steps (to 끝 too); a step's own change needs the step picked; putting a step between two needs that way.
export function inRange(fix, range) {
  if (!range) return ''
  const T0 = new Set(range.tasks || [])
  const W = new Set((range.ways || []).map((w) => wid(w.from, w.to)))
  const way = (a, b) => W.has(wid(a, b)) || (T0.has(a) && (b === END || T0.has(b)))
  const a = fix.args || {}
  switch (fix.op) {
    case 'reverse_edge': case 'remove_edge': case 'add_edge': case 'set_cond': return way(a.from, a.to) ? '' : OUT_OF_RANGE
    case 'rename_task': case 'set_role': case 'set_runner': case 'set_requirement': case 'remove_task': return T0.has(a.task) ? '' : OUT_OF_RANGE
    case 'merge_task': return T0.has(a.task) && T0.has(a.into) ? '' : OUT_OF_RANGE
    case 'set_parallel': return T0.has(a.a) && T0.has(a.b) ? '' : OUT_OF_RANGE
    case 'move_task': return T0.has(a.task) && (!a.after || T0.has(a.after)) && (!a.before || (a.before === END ? !!a.after : T0.has(a.before))) ? '' : OUT_OF_RANGE
    case 'add_task':
      if (a.after && a.before) return way(a.after, a.before) ? '' : OUT_OF_RANGE
      if (a.after) return T0.has(a.after) ? '' : OUT_OF_RANGE
      return a.before && a.before !== END && T0.has(a.before) ? '' : OUT_OF_RANGE
    default: return OUT_OF_RANGE
  }
}
const rangeOf = (scope) => {
  const tasks = [...new Set((scope?.tasks || []).map(clean).filter(Boolean))]
  const ways = (scope?.ways || []).map((w) => ({ from: clean(w?.from), to: clean(w?.to) === '끝' ? END : clean(w?.to) })).filter((w) => w.from && w.to)
  return tasks.length || ways.length ? { tasks, ways } : null
}

// ---------- names (pure part) ----------
// a name said → the one the pool has: the same, or the same without spaces (null: not known)
export function sameName(name, pool) {
  const n = clean(name)
  if (!n) return null
  if (pool.has(n)) return n
  const f = flat(n)
  for (const k of pool) if (flat(k) === f) return k
  return null
}
// A step said as new is the company's work of another name only when it is the same kind of work: the reader of mail (names.js) folds
// 「견적서 송부」 into 「견적서 작성」 — right for a mail, wrong for a step of its own. So the last word (what is done) must be the same or of the
// same family (만들기 · 작성, 발송 · 송부 …); a name that differs only in spacing is always the same.
const FAMILIES = [['작성', '만들기', '만듦', '쓰기', '작성하기', '초안', '작업'], ['발송', '송부', '전송', '보내기', '보냄', '전달', '회신', '답장', '제출'], ['승인', '결재', '허가', '재가'],
  ['검토', '확인', '점검', '검수'], ['보고', '공유', '알림', '안내'], ['접수', '받기', '수신'], ['준비', '마련'], ['진행', '실시', '운영']]
const actionOf = (name) => { const w = clean(name).split(' '); return w.length > 1 ? w.at(-1) : (/(작성|발송|송부|승인|결재|검토|확인|보고|공유|접수|준비|진행|회신|전달|안내|요청)$/.exec(flat(name))?.[1] || '') }
export function sameWork(said, known) {
  if (flat(said) === flat(known)) return true
  const a = actionOf(said), b = actionOf(known)
  if (!a || !b) return false
  return a === b || FAMILIES.some((f) => f.includes(a) && f.includes(b))
}

// every name an operation refers to as a step that is there already ([field, value] — rewritten by setRef)
const REFS = { reverse_edge: ['from', 'to'], remove_edge: ['from', 'to'], add_edge: ['from', 'to'], set_cond: ['from', 'to'], rename_task: ['task'], set_role: ['task'],
  set_runner: ['task'], set_requirement: ['task'], remove_task: ['task'], merge_task: ['task', 'into'], set_parallel: ['a', 'b'], move_task: ['task', 'after', 'before'],
  add_task: ['after', 'before'], set_timer: ['entry'] }
export const refsOf = (fix) => (REFS[fix.op] || []).map((k) => [k, fix.args?.[k]]).filter(([, v]) => v && v !== END)

// ---------- people's names: masked for the model, put back after ----------
export function masker(names = [], extra = null) {
  const list = [...new Set(names.map(clean).filter((x) => x.length >= 2))].sort((a, b) => b.length - a.length)
  const back = new Map(), fwd = new Map()
  const token = (name) => { if (!fwd.has(name)) { const t = `사람${fwd.size + 1}`; fwd.set(name, t); back.set(t, name) } return fwd.get(name) }
  const mask = (text) => {
    let t = String(text || '')
    for (const n of list) if (t.includes(n)) t = t.split(n).join(token(n))
    if (extra) t = t.replace(extra, (m, ...g) => { const title = g[0] || ''; const name = m.slice(0, m.length - title.length).trim(); return `${token(name)} ${title}`.trim() })
    return maskPii(t)
  }
  const unmask = (v) => {
    if (typeof v === 'string') { let s = v; for (const [t, n] of back) s = s.split(t).join(n); return s }
    if (Array.isArray(v)) return v.map(unmask)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unmask(x)]))
    return v
  }
  return { mask, unmask, back }
}
async function peopleOf(roles = []) {
  const rows = await q(`select coalesce(nullif(username,''), '') as name from users where tenant_id=$1 and not coalesce(is_agent,false)
                        union select coalesce(p.name,'') from pro_profile p join users u on u.id::text = p.user_id::text and u.tenant_id=$1`, [T()]).catch(() => [])
  const skip = new Set(roles.map(clean))
  return rows.map((r) => clean(r.name)).filter((n) => n && !skip.has(n) && !/@/.test(n))
}

// ---------- the flow as drawn (Flow, .scratch/editmap-contract.md) ----------
export function flowOf(view) {
  if (!view) return null
  const tasks = [...view.tasks.values()].map((t) => {
    const n = t.n || 0
    return { key: t.key, role: t.role || '', n, origin: t.origin === undefined ? t.key : t.origin, ...(t.added ? { added: true } : {}), ...(t.said ? { said: true } : {}),
      ...(t.runner ? { runner: t.runner } : {}), ...(t.decided || t.added || t.said ? { decided: true } : {}), ...((t.decided || t.added || t.said) && !n ? { unseen: true } : {}) }
  })
  const edges = view.edges.filter((e) => e.status !== 'retired' && e.from !== e.to).map((e) => ({ from: e.from, to: e.to, n: e.n || 0, p: +(e.p || 0).toFixed(3),
    ...(e.decided ? { decided: true } : {}), ...(e.decided && !e.n ? { unseen: true } : {}), ...(e.added ? { added: true } : {}), ...(e.cond ? { cond: e.cond } : {}),
    ...(e.parallel ? { parallel: true } : {}), ...(e.pinned ? { pinned: true } : {}), status: e.status || 'active', ...(e.stale ? { stale: true } : {}), ...(e.thin ? { thin: true } : {}) }))
  const order = flowOrder(tasks, edges, view.proc?.entries || [])
  return { tasks: order, edges, entries: (view.proc?.entries || []).filter((k) => view.tasks.has(k)) }
}

// before → after with 더함 · 뺌 · 바뀜 on the after (removed things stay, marked, so the drawing can strike them). A step is the same step
// across a rename (its origin); a way is the same way between the same steps.
export function diffFlows(before, after) {
  const idT = (t) => t.origin || `+${t.key}`
  const bT = new Map((before?.tasks || []).map((t) => [idT(t), t]))
  const aT = new Map(after.tasks.map((t) => [idT(t), t]))
  const keyB = new Map((before?.tasks || []).map((t) => [t.key, idT(t)])), keyA = new Map(after.tasks.map((t) => [t.key, idT(t)]))
  const idE = (e, m) => wid(m.get(e.from) || e.from, e.to === END ? END : m.get(e.to) || e.to)
  const bE = new Map((before?.edges || []).map((e) => [idE(e, keyB), e]))
  const aE = new Set(after.edges.map((e) => idE(e, keyA)))
  const RUN = { agent: '에이전트', person: '사람' }
  const tasks = after.tasks.map((t) => {
    if (!before) return { ...t, diff: 'add' }
    const b = bT.get(idT(t))
    if (!b) return { ...t, diff: 'add' }
    const ch = []
    if (b.key !== t.key) ch.push(`이름: ${b.key} → ${t.key}`)
    if ((b.role || '') !== (t.role || '')) ch.push(`역할: ${b.role || '없음'} → ${t.role || '없음'}`)
    if ((b.runner || 'person') !== (t.runner || 'person') && (b.runner || t.runner)) ch.push(`하는 이: ${RUN[b.runner || 'person']} → ${RUN[t.runner || 'person']}`)
    return ch.length ? { ...t, diff: 'change', change: ch.join(' · '), ...(b.key !== t.key ? { was: b.key } : {}) } : t
  })
  const edges = after.edges.map((e) => {
    if (!before) return { ...e, diff: 'add' }
    const b = bE.get(idE(e, keyA))
    if (!b) return { ...e, diff: 'add' }
    const ch = []
    if ((b.cond || '') !== (e.cond || '')) ch.push(`조건: ${b.cond || '없음'} → ${e.cond || '없음'}`)
    if (!!b.parallel !== !!e.parallel) ch.push(e.parallel ? '나란히' : '차례로')
    return ch.length ? { ...e, diff: 'change', change: ch.join(' · ') } : e
  })
  if (before) {
    // what the after has no more: by origin (a renamed step is not gone); its ways keep the before's names
    for (const [id, b] of bT) if (!aT.has(id)) tasks.push({ ...b, diff: 'remove' })
    const shownKey = (k) => (k === END ? END : [...aT.values()].find((t) => idT(t) === (keyB.get(k) || k))?.key || k)
    for (const [id, b] of bE) if (!aE.has(id)) edges.push({ ...b, from: shownKey(b.from), to: shownKey(b.to), diff: 'remove' })
  }
  return { tasks, edges, entries: after.entries }
}

// ---------- reading what the words need ----------
async function mapFacts() {
  const g = await readGraph({})
  const roles = [...new Set([...g.roles.filter((r) => !r.outside).map((r) => r.name || r.key), ...(await q(`select distinct role from pro_role_members where tenant_id=$1 union select distinct role from pro_role_assignments where tenant_id=$1`, [T()]).catch(() => [])).map((r) => r.role)].filter(Boolean))]
  return { g, roles }
}
async function viewOf(g, procKey) {
  const proc = g.processes.find((p) => p.key === procKey)
  if (!proc || proc.kind === 'routine') throw err(404, '프로세스를 찾지 못했어요.')
  const cs = await correctionsOf(procKey)
  const base = baseOf(g, proc, cs)
  const found = { tasks: [...base.tasks.values()].map((t) => ({ key: t.key, role: t.role || '', n: t.n || 0 })),
    edges: base.edges.filter((e) => e.status !== 'retired').map((e) => ({ from: e.from, to: e.to, n: e.n || 0, p: e.p || 0 })) }
  return { proc, cs, base, found, view: cs.length ? refinedView(base, cs) : refinedView(base, []) }
}
// who does each step now (the definition, or what a person said for this process)
async function runnersOf(view) {
  const { taskDefinition } = await import('./taskdef.js')
  const out = new Map()
  for (const t of view.tasks.values()) out.set(t.key, (await taskDefinition(t.key, t)).runner)
  return out
}

// what the model gets: the scope's steps and ways (a range: the picked ones and their neighbours, marked), the company's roles — no mail of
// its own reading. material (a new process only): the steps and ways of what the person attached (materialInput); materials: every material
// when there are several or one has no steps (a mail thread the person attached: its subject and start)
export async function modelInput({ kind, proc, view, range, words, answer, roles, company, runners, requirements, R, material = null, materials = null }) {
  if (kind === 'new') return { scope: 'new', roles: roles.slice(0, 60), company_steps: company.slice(0, R.companySteps), words, ...(answer ? { answer } : {}), ...(material ? { material } : {}), ...(materials?.length ? { materials } : {}) }
  const inside = range ? new Set([...range.tasks, ...range.ways.flatMap((w) => [w.from, w.to])]) : null
  let keys = [...view.tasks.keys()]
  if (inside) {
    const near = new Set(inside)
    for (let i = 0; i < (R.neighbours ?? 1); i++) for (const e of view.edges) { if (near.has(e.from) && e.to !== END) near.add(e.to); if (near.has(e.to)) near.add(e.from) }
    keys = keys.filter((k) => near.has(k))
  }
  const ks = new Set(keys)
  const wayIn = (e) => !range || range.ways.some((w) => w.from === e.from && w.to === e.to) || (range.tasks.includes(e.from) && (e.to === END || range.tasks.includes(e.to)))
  return {
    scope: range ? 'range' : 'process',
    process: { name: proc.name, summary: proc.summary || '', starts_with: (view.proc.entries || []).slice(0, 3) },
    steps: keys.map((k) => { const t = view.tasks.get(k); return { name: k, role: t.role || '', runner: runners.get(k) || 'person', n: t.n || 0, ...(requirements.get(k)?.requirement ? { requirement: requirements.get(k).requirement } : {}), ...(inside ? { in_range: range.tasks.includes(k) } : {}) } }),
    ways: view.edges.filter((e) => e.status !== 'retired' && ks.has(e.from) && (e.to === END || ks.has(e.to)) && e.from !== e.to)
      .map((e) => ({ from: e.from, to: e.to === END ? '끝' : e.to, n: e.n || 0, ...(e.cond ? { cond: String(e.cond).replace(/\s*\(amount\)/, '') } : {}), ...(e.parallel ? { parallel: true } : {}), ...(range ? { in_range: wayIn(e) } : {}) })),
    roles: roles.slice(0, 60), words, ...(answer ? { answer } : {}),
  }
}

// ---------- checking operations (no model) ----------
// raw operations (the model's or a card's) → {ok, refused, matched}: each read (normFix), its names matched, inside the scope, applying on
// top of the corrections already there and the ones before it. kind: new | process | range. match(names, pool) → Map(name → known name)
export async function checkOps({ kind, raw = [], found, cs = [], view = null, range = null, company = new Set(), R = DEFAULTS, match = null }) {
  const ok = [], refused = [], matched = []
  const inProc = new Set(view ? [...view.tasks.keys()] : [])
  const refuse = (fix, why, raw0) => refused.push({ op: fix?.op || clean(raw0?.op) || '?', args: fix?.args || raw0?.args || {}, label: fix ? labelOf(fix) : clean(raw0?.op) || '읽지 못한 동작', why })
  // the names: steps there already (this process), new steps (the company's work of that name when there is one)
  const fixes = raw.slice(0, (R.maxOps || 12) * 2).map((x) => ({ raw: x, fix: normFix(x) }))
  const refNames = new Set(), newNames = new Set()
  for (const { fix } of fixes) {
    if (!fix) continue
    for (const [, v] of refsOf(fix)) if (!sameName(v, inProc)) refNames.add(v)
    if (fix.op === 'add_task' && !sameName(fix.args.name, inProc) && !sameName(fix.args.name, company)) newNames.add(fix.args.name)
    if (fix.op === 'new_process') for (const s of fix.args.steps) if (!sameName(s.name, company)) newNames.add(s.name)
  }
  const fromModel = match ? await match([...refNames, ...newNames], { inProc, company }).catch(() => new Map()) : new Map()
  const known = (name, pool, allowModel = true) => sameName(name, pool) || (allowModel && pool.has(fromModel.get(name)) ? fromModel.get(name) : null)
  const note = (said, task) => { if (said !== task && !matched.some((m) => m.said === said)) matched.push({ said, task }) }
  const seen = new Set()
  let overlay = []
  for (const { raw: r0, fix: f0 } of fixes) {
    if (!f0) { refuse(null, '읽지 못한 동작이에요.', r0); continue }
    const fix = JSON.parse(JSON.stringify(f0))
    if (kind === 'new' && fix.op !== 'new_process') { refuse(fix, '새 프로세스를 그릴 때는 고르지 않은 동작이에요.'); continue }
    if (kind !== 'new' && fix.op === 'new_process') { refuse(fix, '고르고 있는 프로세스가 있어 새 프로세스는 만들지 않았어요 — 아무것도 고르지 않고 말해 주세요.'); continue }
    // names that are there: as this process has them
    let missing = ''
    for (const [k, v] of refsOf(fix)) {
      const m = known(v, inProc)
      if (!m) { missing ||= `「${v}」${iga(v)} 이 프로세스에 없어요.`; continue }
      if (m !== v) { note(v, m); fix.args[k] = m }
    }
    if (missing) { refuse(fix, missing); continue }
    if (fix.op === 'add_task') {
      if (sameName(fix.args.name, inProc)) { refuse(fix, `「${sameName(fix.args.name, inProc)}」${eul(fix.args.name)} 이 프로세스에 이미 있어요 — 옮기려면 「옮겨 줘」라고 말해 주세요.`); continue }
      // a step the company already does elsewhere: that work (its definition and records), not a second name for it
      const m = known(fix.args.name, company)
      if (m && m !== fix.args.name && !inProc.has(m) && sameWork(fix.args.name, m)) { note(fix.args.name, m); fix.args.name = m }
    }
    if (fix.op === 'new_process') {
      // (two steps said apart stay apart: a match that lands on another step of the same process is not taken)
      const rename = new Map(), taken = new Set(fix.args.steps.map((s) => s.name))
      for (const s of fix.args.steps) {
        const m = known(s.name, company)
        if (!m || m === s.name || !sameWork(s.name, m) || (taken.has(m) && m !== s.name) || [...rename.values()].includes(m)) continue
        note(s.name, m); rename.set(s.name, m); taken.add(m); s.name = m
      }
      const rn = (k) => rename.get(k) || k
      fix.args.ways = fix.args.ways.map((w) => ({ ...w, from: rn(w.from), to: rn(w.to) })).filter((w) => w.from !== w.to)
      fix.args.start = rn(fix.args.start)
      if (fix.args.parallel) fix.args.parallel = fix.args.parallel.map(([x, y]) => [rn(x), rn(y)])
      if (fix.args.steps.length > (R.maxSteps || 16)) { refuse(fix, `단계가 ${fix.args.steps.length}개예요 — 한 번에 ${R.maxSteps || 16}개까지 그려요.`); continue }
      if (!fix.args.ways.length && fix.args.steps.length > 1) fix.args.ways = fix.args.steps.slice(1).map((s, i) => ({ from: fix.args.steps[i].name, to: s.name }))
      if (!fix.args.ways.some((w) => w.to === END)) {
        const outs = new Set(fix.args.ways.map((w) => w.from))
        for (const s of fix.args.steps) if (!outs.has(s.name)) fix.args.ways.push({ from: s.name, to: END })
      }
    }
    const k = JSON.stringify([fix.op, fix.args])
    if (seen.has(k)) continue
    seen.add(k)
    const out = inRange(fix, kind === 'range' ? range : null)
    if (out) { refuse(fix, out); continue }
    if (fix.op === 'set_timer') {
      if (fix.args.entry && !inProc.has(fix.args.entry)) { refuse(fix, '시작할 일을 이 프로세스에서 찾지 못했어요.'); continue }
      const { cronKo } = await import('./timers.js')
      if (cronKo(fix.args.cron) === fix.args.cron) { refuse(fix, '주기를 읽지 못했어요.'); continue }
      fix.args.when = cronKo(fix.args.cron)
    }
    if (fix.op === 'set_requirement' && !inProc.has(fix.args.task)) { refuse(fix, '그 단계가 이 프로세스에 없어요.'); continue }
    // applies on top of what is there and what came before (the overlay, no model)
    if (EDIT_OPS.includes(fix.op) && found) {
      const why = wontApply(found, [...cs, ...overlay], fix)
      if (why) { refuse(fix, why); continue }
      overlay = [...overlay, { ...fix, id: `p${overlay.length}` }]
    }
    if (ok.length >= (R.maxOps || 12)) { refuse(fix, `한 번에 ${R.maxOps || 12}가지까지 고쳐요.`); continue }
    ok.push({ ...fix, label: labelOf(fix) })
  }
  return { ok, refused, matched }
}

// the model's name matching for what is not plainly the same (names.js, kept nowhere: a preview writes nothing)
async function modelMatch(names, { inProc, company }) {
  const out = new Map()
  if (!names.length) return out
  const { resolveLabels } = await import('./names.js')
  const pool = [...new Set([...inProc, ...company])]
  // (a preview waits for a person: a short try, no retry — unmatched names stay as said)
  const R = await editRules()
  const r = await resolveLabels(names.map((raw) => ({ raw })), { known: pool, keep: false, timeoutMs: R.matchTimeoutMs || 30000, tries: 1 })
  for (const n of names) { const x = r.get(clean(n)); if (x?.task && pool.includes(x.task)) out.set(n, x.task) }
  return out
}

// ---------- the plan (the preview) ----------
// ops ok → the drawing before and after, the plain list
export function previewOf({ kind, base, cs, ok, newProc = null, g = null }) {
  if (kind === 'new') {
    const np = ok.find((x) => x.op === 'new_process')
    if (!np) return { before: null, after: { tasks: [], edges: [], entries: [] } }
    const steps = np.args.steps.map((s) => s.name)
    const proc = { key: 'said:new', name: np.args.name, kind: 'flow', status: 'suggested', tasks: steps, entries: [np.args.start] }
    const fake = { tasks: g?.tasks || [], edges: g?.edges || [], processes: [proc] }
    const b = baseOf(fake, proc, [np])
    for (const s of steps) if (!b.tasks.has(s)) b.tasks.set(s, { key: s, role: '', n: 0, status: 'active' })
    const after = flowOf(refinedView(b, [{ ...np, id: 'np' }]))
    return { before: null, after: diffFlows(null, after) }
  }
  const before = flowOf(refinedView(base, cs))
  const overlay = ok.filter((x) => EDIT_OPS.includes(x.op) || x.op === 'new_process').map((x, i) => ({ op: x.op, args: x.args, id: `p${i}` }))
  const after = flowOf(refinedView(base, [...cs, ...overlay]))
  return { before, after: diffFlows(before, after) }
}
export const changesOf = (ok) => ok.map((x) => ({ kind: KIND_OF[x.op] || 'change', text: x.label }))

// words → the plan. me: who asks (적용 is the admin's; anyone may leave it as an opinion). material: what the person attached to a new
// process (materialOps — planMaterial): the model reads its steps beside the words
export async function planEdit(me, { proc: procKey = '', scope = null, words = '', answer = '', material = null, materials = null } = {}) {
  const R = await editRules()
  const said = clean(words).slice(0, R.wordsChars || 600)
  if (!said) throw err(400, '무엇을 바꿀지 말해 주세요.')
  const t0 = Date.now()
  const { g, roles } = await mapFacts()
  const kind = !procKey ? 'new' : rangeOf(scope) ? 'range' : 'process'
  const range = kind === 'range' ? rangeOf(scope) : null
  const company = new Set(g.tasks.filter((t) => t.kind !== 'habit').map((t) => t.key))
  const companyByN = [...g.tasks].filter((t) => t.kind !== 'habit').sort((a, b) => (b.n || 0) - (a.n || 0)).map((t) => t.key)
  let ctx = null, runners = new Map(), requirements = new Map()
  if (kind !== 'new') {
    ctx = await viewOf(g, procKey)
    runners = await runnersOf(ctx.view)
    requirements = await (await import('./edgecond.js')).stepRequirementsOf(procKey, ctx.view).catch(() => new Map())
    if (range) for (const k of range.tasks) if (!ctx.view.tasks.has(k)) throw err(400, `고른 「${k}」${iga(k)} 이 프로세스의 흐름에 없어요.`)
  }
  // (several materials, or one with no steps: all of them as materials[]; the first with steps stays material — the prompt reads both)
  const all = kind === 'new' ? (materials || (material ? [material] : [])).map(materialInput).filter(Boolean) : []
  const first = all.find((x) => x.steps) || null
  const input = await modelInput({ kind, proc: ctx?.proc, view: ctx?.view, range, words: said, answer: clean(answer).slice(0, 300), roles, company: companyByN, runners, requirements, R,
    material: first, materials: all.length > 1 || (all.length && !first) ? all : null })
  const m = masker(await peopleOf(roles), null)
  const { r, model } = await judge(await prompt('edit-map'), m.mask(JSON.stringify(input)), { judge: R.judge, timeoutMs: R.timeoutMs, prompt: await promptTag('edit-map') })
  const out = m.unmask(r || {})
  const raw = Array.isArray(out.ops) ? out.ops : []
  const checked = await checkOps({ kind, raw, found: ctx?.found || null, cs: ctx?.cs || [], view: ctx?.view || null, range, company, R, match: modelMatch })
  const plan = await shapePlan(me, { kind, ctx, range, words: said, checked, g, question: clean(out.question).slice(0, 200), note: clean(out.note).slice(0, 300), model, ms: Date.now() - t0 })
  if (kind !== 'new' && plan.ops.length) plan.effect = await effectOf(me, plan.proc.key, plan.ops)
  return plan
}

// 예상 효과(설계 §5.2 끝): the plan's operations as levers on the map's numbers (flowplan.js) — 지금 들어오면 · 보통 건 · 병목, before → after.
// null when none of the operations is one the arithmetic reads (이름 · 순서만 바꾸는 고침) or the map has no run records yet
export async function effectOf(me, procKey, ops = []) {
  try {
    const { normLever } = await import('./flowplan.js')
    const levers = ops.map(normLever).filter(Boolean)
    if (!levers.length) return null
    const w = await (await import('./flowload.js')).whatIfView(me, { proc: procKey, levers })
    const side = (s) => ({ pastH: s.pastH, nowH: s.nowH, bottleneck: s.bottleneck, constraint: s.constraint ? { role: s.constraint.role, perPerson: s.constraint.perPerson, rho: s.constraint.rho } : null })
    return { before: side(w.before), after: side(w.after), levers: w.levers.map((l) => l.label), moved: w.moved, notes: w.notes, estimated: true }
  } catch (e) { console.warn('[ontology] effect', e.message); return null }
}

async function shapePlan(me, { kind, ctx, range, words, checked, g, question = '', note = '', model = '', ms = 0 }) {
  const { ok, refused, matched } = checked
  const { before, after } = previewOf({ kind, base: ctx?.base, cs: ctx?.cs || [], ok, g })
  const admin = me ? await (await import('./service.js')).isAdmin(me).catch(() => false) : false
  const np = ok.find((x) => x.op === 'new_process')
  return {
    scope: kind, proc: ctx ? { key: ctx.proc.key, name: ctx.proc.name } : null, words, range, name: np?.args?.name || '',
    ops: ok.map(({ op, args, label }) => ({ op, args, label })), refused, matched, question, note,
    before, after, changes: changesOf(ok), model, ms,
    canApply: admin && ok.length > 0, whyNot: !admin ? ADMIN_ONLY : ok.length ? '' : '바꿀 것이 없어요.', canVoice: kind !== 'new',
  }
}

// a plan from operations already made (a chat draft's contract, an opinion): no model
// matchNames: false — the names are the ones a preview already matched (적용 asks no model)
// maxSteps: how many steps a new process may have — only Classic 옮기기(classic.js) lifts the cap (a definition is moved as it is)
export async function planOps(me, { proc: procKey = '', scope = null, words = '', ops = [], kind: forced = null, matchNames = true, maxSteps = null } = {}) {
  const R0 = await editRules()
  const R = maxSteps ? { ...R0, maxSteps } : R0
  const { g } = await mapFacts()
  const kind = forced || (!procKey ? 'new' : rangeOf(scope) ? 'range' : 'process')
  const range = kind === 'range' ? rangeOf(scope) : null
  const company = new Set(g.tasks.filter((t) => t.kind !== 'habit').map((t) => t.key))
  const ctx = kind === 'new' ? null : await viewOf(g, procKey)
  const checked = await checkOps({ kind, raw: ops, found: ctx?.found || null, cs: ctx?.cs || [], view: ctx?.view || null, range, company, R, match: kind === 'new' && matchNames ? modelMatch : null })
  return shapePlan(me, { kind, ctx, range, words: clean(words).slice(0, R.wordsChars || 600), checked, g })
}

// ---------- 적용 ----------
// (graphNow — the time a write is stamped with, the database's clock, not this server's: clock.js; kept here for the callers that import it)
export { graphNow }

// The steps a process no longer has after Classic 다시 옮기기 (the definition dropped or renamed them) that go off the map with it — the rule
// 이 프로세스 지우기 (removeSaid) uses: a step made by words (kind said), with no cases of its own (n 0), that no other live process lists. A
// step with cases, or one another process lists, stays as it is. g: readGraph's {processes, tasks} (gone ones left out) · before · after: the
// process's steps then and now (pure)
export function retiredOf(g, key, before = [], after = []) {
  const keep = new Set(after)
  const others = new Set((g?.processes || []).filter((b) => b.key !== key).flatMap((b) => b.tasks || []))
  const own = new Set((g?.tasks || []).filter((t) => t.kind === 'said' && !others.has(t.key) && !(t.n > 0)).map((t) => t.key))
  return [...new Set(before)].filter((k) => !keep.has(k) && own.has(k))
}

// a process made by words on the map: its new steps as tasks (kind said, n 0), the process (stage 제안), its membership.
// key: a fixed key (Classic 옮기기 — one process per definition, classic.js classicKey) instead of one made from the name and the time, so
// doing it again is the same process: one already there (a run that stopped half way) gets only the steps and links it lacks, one taken off
// the map (이 프로세스 지우기) comes back as 제안. replace (Classic 다시 옮기기 — a definition changed since it was moved): the process there
// takes the new name · summary · steps · start (its stage stays), and the steps it no longer has go off the map by retiredOf (their HAS_TASK
// stays — the map leaves gone steps out, as after 이 프로세스 지우기). reason: the line the graph's history keeps → {key, retired}
// band: the chip's mark — 'said' (「말로 정함」), 'project' for one sent from a project (proposeNew)
async function createSaid(me, args, { key: fixed = null, reason = '', replace = false, now: at = null, band = 'said' } = {}) {
  const now = at || await graphNow()
  const w = { validFrom: now, actor: me.email || String(me.id), reason: reason || `말로 만든 프로세스 — ${args.name}` }
  const key = fixed || `said:${sha(`${T()}|${args.name}|${now}`)}`
  const have = new Map((await cypher('MATCH (t:Task) RETURN t.key AS key, t.status AS status')).map((r) => [r.key, r.status]))
  const steps = args.steps.map((s) => s.name)
  for (const s of args.steps) {
    if (!have.has(s.name)) {
      await cypher(`CREATE (t:Task {key:$key, name:$key, role:$role, kind:'said', n:0, n_cases:0, entry_share:0, exit_share:0, people:0, status:'active', pinned:false, candidate:false, sources:$sources})`,
        { key: s.name, role: s.role || '', sources: JSON.stringify({ said: 1 }) }, w)
    } else if (have.get(s.name) === 'gone') await cypher('MATCH (t:Task {key:$key}) SET t.status=$status', { key: s.name, status: 'active' }, w)
  }
  const [was] = fixed ? await cypher('MATCH (b:Process {key:$key}) RETURN b.status AS status', { key }) : []
  if (!was) {
    await cypher(`CREATE (b:Process {key:$key, name:$name, summary:$summary, kind:'flow', status:'suggested', autonomy:'draft', tasks:$tasks, entries:$entries, cases:0, band:$band,
                   theta:0.05, summary_theta:0, half_life:0, theta_start:false, owner:$owner})`,
    { key, name: args.name, summary: args.summary || '', tasks: steps, entries: [args.start || steps[0]], owner: me.email || '', band }, w)
    for (const s of steps) await cypher(`MATCH (b:Process {key:$key}), (t:Task {key:$task}) CREATE (b)-[:HAS_TASK {n:0, share:0, entry_share:0}]->(t)`, { key, task: s }, w)
    return { key, retired: [] }
  }
  let retired = []
  if (was.status === 'gone') {
    await cypher('MATCH (b:Process {key:$key}) SET b.status=$status, b.name=$name, b.summary=$summary, b.tasks=$tasks, b.entries=$entries, b.band=$band',
      { key, status: 'suggested', name: args.name, summary: args.summary || '', tasks: steps, entries: [args.start || steps[0]], band }, w)
  } else if (replace) {
    const g = await readGraph({})
    const before = g.processes.find((b) => b.key === key)?.tasks || []
    await cypher('MATCH (b:Process {key:$key}) SET b.name=$name, b.summary=$summary, b.tasks=$tasks, b.entries=$entries',
      { key, name: args.name, summary: args.summary || '', tasks: steps, entries: [args.start || steps[0]] }, w)
    retired = retiredOf(g, key, before, steps)
    if (retired.length) await cypher(`UNWIND $keys AS k MATCH (t:Task {key:k}) SET t.status='gone'`, { keys: retired }, w)
  }
  const linked = new Set((await cypher('MATCH (b:Process {key:$key})-[:HAS_TASK]->(t:Task) RETURN t.key AS key', { key })).map((r) => r.key))
  for (const s of steps) if (!linked.has(s)) await cypher(`MATCH (b:Process {key:$key}), (t:Task {key:$task}) CREATE (b)-[:HAS_TASK {n:0, share:0, entry_share:0}]->(t)`, { key, task: s }, w)
  return { key, retired }
}

// whether a suggestion may go in (pure — throws the refusal): was — the process at the fixed key now ({status, name} or none); from: where it
// comes from; sent: the processes this person sent from projects in the last 24 hours (new ones and re-sends alike). An administrator took
// it off the map (gone): sending it again would undo that — 409, ask an administrator. Adopted or 관찰: 409, change it on the map. A send
// from a project past PROJECT_SENDS_PER_DAY: 429.
export function proposeGate({ was = null, from = 'said', sent = 0 } = {}) {
  if (was && was.status === 'gone') {
    throw err(409, L(`이 프로젝트에서 보낸 「${was.name}」 프로세스는 관리자가 지도에서 내렸어요 — 다시 올리려면 관리자에게 물어봐 주세요.`,
      `The "${was.name}" process sent from this project was taken off the map by an administrator — ask an administrator to put it back.`))
  }
  if (was && was.status !== 'suggested') {
    throw err(409, L(`이 프로젝트는 이미 「${was.name}」 프로세스로 지도에 보냈고, 지금은 ${was.status === 'adopted' ? '채택' : '관찰'} 단계예요 — 바꾸려면 지도에서 말로 고쳐 주세요.`,
      `This project was already sent as "${was.name}", which is ${was.status === 'adopted' ? 'adopted' : 'being watched'} now — change it on the map by words.`))
  }
  if (from === 'project' && sent >= PROJECT_SENDS_PER_DAY) {
    throw err(429, L(`프로젝트에서 프로세스 지도로 보내기는 하루에 ${PROJECT_SENDS_PER_DAY}번까지 할 수 있어요 — 내일 다시 보내 주세요.`,
      `You can send to the process map from projects up to ${PROJECT_SENDS_PER_DAY} times a day — please send it again tomorrow.`))
  }
}
// how many times this person sent a process from a project in the last 24 hours (this company's ledger — proposeNew's lines, a re-send too)
// read: the query function (proposeNew's lock passes its own)
export const PROJECT_SENDS_PER_DAY = 5
export async function sentToday(me, read = q) {
  const [r] = await read(`select count(*)::int as n from pro_policy_decisions where tenant_id=$1 and user_id=$2 and action_kind='ontology.edit'
    and facts->>'from'='project' and facts->>'op'='new_process' and created_at > now() - interval '24 hours'`, [T(), me.id])
  return r?.n || 0
}

// 제안으로 넣기(프로젝트에서 「프로세스 지도로 보내」 — lib/projectMining.js, 2026-12-04): a new process only, at stage 제안 — nothing on the map
// changes and nothing runs on it until an administrator adopts it (routes/ontology.js processes/status), so it is not the administrator's 적용:
// anyone may suggest. ops: a plan's operations (planEdit — the new_process is checked again here, no model); key: a fixed key (one process per
// project: sending again gives the process its new flow while it is still 제안 — one an administrator adopted, set to 관찰 or took off the
// map is not touched, 409); band: the chip's mark ('project' — 「프로젝트에서」; such a process is inert while 제안 — events.js inertProcess);
// from: where it came from (the ledger's line; 'project' is capped at PROJECT_SENDS_PER_DAY sends a person a day, 429 — counted, put in and
// written to the ledger under the person's lock, so two sends at once cannot both pass the count: projectMining.js inLock);
// count: the day's count · lock (tests replace them). → as applyEdit's result
// Under the lock everything of Lite's database is in the lock's one transaction (the count, the correction row, the ledger line): a send
// that fails there leaves none of them — the ledger line is not a best effort here, the day's limit counts it. (The graph is written
// before them and is not undone with them.)
export async function proposeNew(me, { ops = [], words = '', key: fixedKey = null, band = 'said', reason = '', from = 'said' } = {}, { count = sentToday, lock = null } = {}) {
  const plan = await planOps(me, { words, ops, kind: 'new', matchNames: false })
  const np = plan.ops.find((x) => x.op === 'new_process')
  if (!np) {
    const why = plan.refused.length ? ` — ${plan.refused.map((x) => `${x.label}: ${x.why}`).join(' / ')}` : '.'
    throw err(409, L(`지도에 넣을 새 프로세스가 없어요${why}`, `There is no new process to put on the map${why}`))
  }
  const put = async (run = null) => {
    const [was] = fixedKey ? await cypher('MATCH (b:Process {key:$key}) RETURN b.status AS status, b.name AS name', { key: fixedKey }) : []
    proposeGate({ was, from, sent: from === 'project' ? await count(me, run || q) : 0 })
    const again = !!(was && was.status === 'suggested')
    const at = await graphNow(run || q)
    // (the database's rows first, the graph last: a row or the ledger line that fails leaves the graph as it was — the lock's transaction
    // undoes the rows; the graph is not part of it. The steps a send again takes off the map are known only once it is written: the
    // ledger line gets them then, in the same transaction)
    const key = fixedKey || `said:${sha(`${T()}|${np.args.name}|${at}`)}`
    const steps = np.args.steps.map((s) => s.name)
    const why = clean(words).slice(0, 300) || reason || '제안'
    const batch = crypto.randomUUID()
    const id = await insertCorrection(me, key, { op: 'new_process', args: np.args, why, source: 'said', batch, at }, run || q)
    const line = await ledger(me, 'ontology.edit', `${from === 'project' ? '프로젝트에서 보낸' : '제안한'} 프로세스 「${np.args.name}」: ${np.label}${again ? ' — 다시 보냄' : ''}`,
      { proc: key, op: 'new_process', words: why, batch, id, source: 'said', from, steps, ...(again ? { again: true, retired: [] } : {}) }, run)
    const { retired } = await createSaid(me, np.args, { key, reason, replace: again, now: at, band })
    // (that line by its id — the primary key: the person's other sends wait on this transaction)
    if (again && retired.length && line) {
      await (run || q)(`update pro_policy_decisions set facts = jsonb_set(facts, '{retired}', $2::jsonb) where id = $1`, [line, JSON.stringify(retired)])
    }
    return { proc: { key, name: np.args.name }, applied: [{ id, op: 'new_process', label: np.label }], refused: plan.refused, said: true, batch, steps, suggested: true,
      ...(again ? { replaced: true, retired } : {}) }
  }
  if (from !== 'project') return put()
  const inLock = lock || (await import('../projectMining.js')).inLock
  return inLock(`project-send:${T()}:${me.id}`, put)
}
// Whether a suggestion may go in now, before anything is planned (projectMining.js sendByWords asks it before the model): the gate on the
// process at the fixed key and the day's count. proposeNew asks again under the lock. Throws the refusal (409 · 429). deps (tests): count
export async function proposeCheck(me, { key = null, from = 'said' } = {}, { count = sentToday } = {}) {
  const [was] = key ? await cypher('MATCH (b:Process {key:$key}) RETURN b.status AS status, b.name AS name', { key }) : []
  proposeGate({ was, from, sent: from === 'project' ? await count(me) : 0 })
}

// key · maxSteps · reason · replace: Classic 옮기기 only (classic.js — never from a request): a fixed process key (doing it again makes no
// second process), the step cap lifted, the graph history's line, and — 다시 옮기기 of a definition that changed since — the process's steps
// take the definition as it is now, and a new 「새 프로세스」 row stamped with the graph's time stands for the process from then on (검토 N9:
// the earlier row stays as it was — a case pinned to before, a view of a time before, still reads the earlier flow; refine.js currentRows
// lays the latest row as of a time in the first one's place, so the corrections made after it stay on top of it, as 다듬기 lays them)
export async function applyEdit(me, { proc: procKey = '', scope = null, words = '', ops = [], messageId = null, resolve = null, opinionId = null, source = 'said', key: fixedKey = null, maxSteps = null, reason = '', replace = false } = {}) {
  const { isAdmin } = await import('./service.js')
  if (!(await isAdmin(me))) throw err(403, ADMIN_ONLY)
  const plan = await planOps(me, { proc: procKey, scope, words, ops, matchNames: false, maxSteps })
  if (!plan.ops.length) throw err(409, `적용할 것이 없어요${plan.refused.length ? ` — ${plan.refused.map((x) => `${x.label}: ${x.why}`).join(' / ')}` : '.'}`)
  const why = clean(words).slice(0, 300) || '말로 고침'
  const batch = crypto.randomUUID()
  const applied = []
  let key = procKey, name = plan.proc?.name || '', steps = null, retired = []
  if (plan.scope === 'new') {
    const np = plan.ops.find((x) => x.op === 'new_process')
    const again = !!(fixedKey && replace)
    // (one time for the graph's writes and the row: a case pinned to a time reads both as of then — refine.js currentRows)
    const at = await graphNow()
    ;({ key, retired } = await createSaid(me, np.args, { key: fixedKey, reason, replace: again, now: at }))
    name = np.args.name
    steps = np.args.steps.map((s) => s.name)
    // (a fixed key's process may have its row already — a run that stopped after it, or the definition moved before)
    const [had] = fixedKey ? await q(`select id::text as id from pro_corrections where tenant_id=$1 and proc_key=$2 and op='new_process' order by at limit 1`, [T(), key]) : []
    // (검토 N9) moved again: the earlier 「새 프로세스」 row stays as it was (the cases and views before now keep their flow) and a new one,
    // stamped with the graph's time, is the process from now on — the history keeps both. Its note names the steps that went off the map
    const off = had && again && retired.length ? ` — 지도에서 내린 일: ${retired.join(' · ')}` : ''
    const id = had && !again ? had.id : await insertCorrection(me, key, { op: 'new_process', args: np.args, why: `${why}${off}`, source, batch, opinionId, at })
    applied.push({ id, op: 'new_process', label: np.label })
    if (had && again) {
      await ledger(me, 'ontology.edit', `Classic 정의에서 다시 옮긴 프로세스 「${name}」: ${np.label}${off}`, { proc: key, op: 'new_process', words: why, batch, id, source, steps, again: true, retired, earlier: had.id })
    } else if (!had) await ledger(me, 'ontology.edit', `${source === 'classic' ? 'Classic 정의에서 옮긴' : '말로 만든'} 프로세스 「${name}」: ${np.label}`, { proc: key, op: 'new_process', words: why, batch, id, source, steps })
  } else {
    for (const x of plan.ops) {
      let args = x.args
      if (x.op === 'set_requirement') {
        // 꼭 · 선택 lives on the ways into the step (edge settings, edgecond.js) — every way into it in this process, each keeping its rules
        const was = await (await import('./edgecond.js')).setStepRequirement(me, key, args.task, args.requirement, { reason: why })
        args = { ...args, was }
      } else if (x.op === 'set_timer') {
        const t = await (await import('./timers.js')).addProcessTimer(me, { proc: key, entry: args.entry, cron: args.cron })
        args = { ...args, entry: t.entry, when: t.when, event: t.key }
      }
      const id = await insertCorrection(me, key, { op: x.op, args, why, source, batch, opinionId })
      applied.push({ id, op: x.op, label: x.label })
      await ledger(me, 'ontology.edit', `말로 고침 「${name}」: ${x.label}`, { proc: key, op: x.op, args, words: why, batch, id, ...(opinionId ? { opinion: opinionId } : {}) })
    }
  }
  const result = { proc: { key, name }, applied, refused: plan.refused, said: isSaidKey(key), batch, ...(steps ? { steps, matched: plan.matched } : {}), ...(replace && fixedKey ? { replaced: true, retired } : {}) }
  if (resolve?.opinions?.length) await (await import('./opinions.js')).closeAs(me, key, resolve.opinions, { state: 'merged', note: resolve.note || '', batch })
  if (messageId) await markMessage(me, messageId, { applied: result })
  return result
}

// 되돌리기 of a change kept in its own table (refine.js removeCorrection): the 꼭 · 선택 it replaced (only when nobody changed it since) · the timer
export async function undoSide(me, procKey, row) {
  const a = row.args || {}
  if (row.op === 'set_requirement') {
    // (a change made before edge settings kept one step row in `was` — nothing on the edges to put back)
    if (Array.isArray(a.was)) await (await import('./edgecond.js')).restoreStepRequirement(me, procKey, { task: a.task, requirement: a.requirement, was: a.was }, { reason: '말로 고친 것을 되돌림' })
  }
  if (row.op === 'set_timer' && a.event) await (await import('./timers.js')).setTimerStatus(me, a.event, 'gone').catch((e) => { if (e.status !== 404) throw e })
}

// 이 프로세스 지우기 (a process made by words): off the map (kept in the history), its own new steps too when no other live process has them;
// its rows (corrections, 꼭 · 선택), its timers and its open opinions go
export async function removeSaid(me, procKey) {
  const { isAdmin } = await import('./service.js')
  if (!(await isAdmin(me))) throw err(403, '관리자만 지울 수 있어요.')
  if (!isSaidKey(procKey)) throw err(400, '말로 만든 프로세스만 지울 수 있어요.')
  const g = await readGraph({})
  const p = g.processes.find((x) => x.key === procKey)
  if (!p) throw err(404, '프로세스를 찾지 못했어요.')
  const w = { validFrom: await graphNow(), actor: me.email || String(me.id), reason: `말로 만든 프로세스 지움 — ${p.name}` }
  await cypher('MATCH (b:Process {key:$key}) SET b.status=$status', { key: procKey, status: 'gone' }, w)
  const others = new Set(g.processes.filter((x) => x.key !== procKey).flatMap((x) => x.tasks || []))
  // (in the process's own order — the graph gives its tasks in the engine's storage order, which moves as they are written)
  const own = new Set(g.tasks.filter((t) => t.kind === 'said' && !others.has(t.key) && !(t.n > 0)).map((t) => t.key))
  const mine = [...new Set(p.tasks || [])].filter((k) => own.has(k))
  if (mine.length) await cypher(`UNWIND $keys AS k MATCH (t:Task {key:k}) SET t.status='gone'`, { keys: mine }, w)
  for (const s of g.startsOn.filter((x) => x.from === procKey && String(x.to).startsWith('timer:'))) await (await import('./timers.js')).setTimerStatus(me, s.to, 'gone').catch(() => {})
  await q(`delete from pro_corrections where tenant_id=$1 and proc_key=$2`, [T(), procKey])
  await q(`delete from pro_step_requirements where tenant_id=$1 and proc_key=$2`, [T(), procKey])
  await q(`delete from pro_edge_conditions where tenant_id=$1 and proc_key=$2`, [T(), procKey]).catch(() => {})
  await q(`update pro_map_opinions set state='declined', note='프로세스를 지웠어요', decided_by=$3, decided_at=now(), updated_at=now() where tenant_id=$1 and proc_key=$2 and state='open'`, [T(), procKey, String(me.id)]).catch(() => {})
  // a process moved from a Classic definition (sql/071): the definition can be moved again (the definition itself was never touched)
  await q(`update pro_def_links set state='removed', by_user=$3, at=now() where tenant_id=$1 and proc_key=$2`, [T(), procKey, me.email || String(me.id)]).catch(() => {})
  await ledger(me, 'ontology.edit', `말로 만든 프로세스 지움: ${p.name}`, { proc: procKey, tasks: mine })
  return { removed: procKey, tasks: mine }
}

// the decided flow of every process a person refined or made by words, for the map to draw (service.js map: refined) — as of validAt
export async function refinedFlows(g, procs, { validAt } = {}) {
  const rows = await q(`select proc_key, id::text as id, op, args from pro_corrections where tenant_id=$1 and ($2::timestamptz is null or at <= $2) order by at, id`, [T(), validAt || null]).catch(() => [])
  const by = new Map()
  for (const r of rows) { if (!by.has(r.proc_key)) by.set(r.proc_key, []); by.get(r.proc_key).push(r) }
  const out = {}
  for (const p of procs) {
    const cs = by.get(p.key) || []
    if (p.kind === 'routine' || (!cs.length && !isSaidKey(p.key))) continue
    const v = refinedView(baseOf(g, p, cs), cs)
    out[p.key] = { ...flowOf(v), removed: v.refined.removed, corrections: cs.length, said: isSaidKey(p.key) }
  }
  return out
}

// ---------- chat ----------
// a process draft card's contract (process-gpt's generation: activities, sequences, gateways, roles) → one new_process operation. Sequences
// are followed through gateways to the next activities (or the end); an exclusive gateway's conditions become the ways' conditions (an amount
// when it reads as one), a parallel gateway's branches are side by side; an activity an agent does is the agent's.
export function opsFromContract(contract) {
  const pd = contract?.processDefinition || {}
  const els = Array.isArray(pd.elements) ? pd.elements : []
  const acts = els.length ? els.filter((e) => e.elementType === 'Activity') : (pd.activities || []).map((a) => ({ ...a, elementType: 'Activity' }))
  const seqs = els.length ? els.filter((e) => e.elementType === 'Sequence') : (pd.sequences || []).map((s) => ({ ...s, elementType: 'Sequence' }))
  const gws = new Map((els.length ? els.filter((e) => e.elementType === 'Gateway') : pd.gateways || []).map((g) => [g.id, g]))
  const events = new Map((els.length ? els.filter((e) => e.elementType === 'Event') : pd.events || []).map((e) => [e.id, e]))
  const byId = new Map(acts.map((a) => [a.id, a]))
  const nameOf = (a) => clean(a.name).slice(0, 60)
  const isAgent = (a) => (a.agentMode && a.agentMode !== 'none') || !!a.orchestration || /에이전트|agent/i.test(a.role || '')
  const out = (id) => seqs.filter((s) => (s.source || s.sourceRef) === id)
  // where a sequence leads: activities (with the condition on the way) — through gateways, at most a few levels
  const reach = (id, cond = '', depth = 0, par = false) => {
    if (byId.has(id)) return [{ to: nameOf(byId.get(id)), cond, par }]
    if (events.has(id) || depth > 6) return [{ to: END, cond, par }]
    const g = gws.get(id)
    if (!g) return []
    const p = /parallel/i.test(`${g.type || ''} ${g.gateWayType || ''}`)
    return out(id).flatMap((s) => reach(s.target || s.targetRef, (p ? '' : clean(s.condition)) || cond, depth + 1, p || par))
  }
  const steps = acts.map((a) => ({ name: nameOf(a), role: isAgent(a) ? '' : clean(a.role).slice(0, 40), ...(isAgent(a) ? { runner: 'agent' } : { runner: 'person' }) })).filter((s) => s.name)
  const ways = [], parallel = []
  for (const a of acts) {
    const from = nameOf(a)
    const targets = out(a.id).flatMap((s) => reach(s.target || s.targetRef, clean(s.condition)))
    for (const t of targets) if (t.to && t.to !== from && !ways.some((w) => w.from === from && w.to === t.to)) ways.push({ from, to: t.to, ...(t.cond ? { when: whenOfText(t.cond) } : {}) })
    const par = targets.filter((t) => t.par && t.to !== END).map((t) => t.to)
    if (par.length >= 2) parallel.push([par[0], par[1]])
  }
  // the start: the activity the start event leads to (else the first)
  const startEv = [...events.values()].find((e) => /start/i.test(e.type || '') || /시작|요청/.test(e.name || ''))
  const start = startEv ? reach(startEv.id).find((t) => t.to !== END)?.to : null
  return [{ op: 'new_process', args: { name: clean(pd.processDefinitionName || pd.name).slice(0, 40), summary: clean(pd.description).slice(0, 200), start: start || steps[0]?.name || '', steps, ways, ...(parallel.length ? { parallel } : {}) } }]
}
// a condition's words → an amount (「500만 원 이상」 · 「금액 >= 5000000」) when they read as one, else the words
export function whenOfText(text) {
  const t = clean(text)
  const m = /(\d[\d,.]*)\s*(억|천만|백만|만)?\s*원?\s*(이상|초과|이하|미만)/.exec(t) || /(?:금액|amount)\s*(>=|>|<=|<)\s*(\d[\d,]*)/i.exec(t)
  if (m && /이상|초과|이하|미만/.test(m[3] || '')) {
    const unit = { 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4 }[m[2]] || 1
    const value = Math.round(Number(m[1].replace(/,/g, '')) * unit)
    return { amount: { op: { 이상: '>=', 초과: '>', 이하: '<=', 미만: '<' }[m[3]], value } }
  }
  if (m && /[<>]/.test(m[1])) return { amount: { op: m[1], value: Number(m[2].replace(/,/g, '')) } }
  return { text: t.slice(0, 120) }
}

// ---------- materials (rec-1815 새 프로세스 패널): what a person attaches, read again here from its reference ----------
// A material is named by a reference {kind, id} only — the screen never sends its text — and read again here with the person's own access:
//   procedure   a procedure an uploaded document describes (documents.js, the Procedure node's key) — the company's documents
//   document    an uploaded document by its name (documents.js Document) — its procedures, else only its name
//   suggestion  a process mining recommendation (pro_mining_suggestions.id) — an administrator's (routes/mining.js shows them to admins only)
//   mail        a mail thread of the person's own (their Home card from that mail — mailFlow.js cardByRef): its subject, what the card says
//               to do and the start of the mail as it arrived (best effort — the mailbox may not answer)
// A Classic definition is not a material: 「Classic 정의」 moves it (classic.js — linked to the definition, one process however often).
// One material with steps and no words: its process, previewed like words without a model (planOps kind new, names matched by spelling only).
// Words, several materials, or a material with no steps (a mail): the model reads them all beside the words (planEdit). 적용 as any.
export const MATERIALS = ['procedure', 'document', 'suggestion', 'mail']
export const MATERIALS_MAX = 5
const MAIL_CHARS = 1500
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const stepRef = (p) => ({ name: clean(p.name).slice(0, 60), role: clean(p.role).slice(0, 40) })
// a document's procedure (documents.js documents(): {name, description, steps:[{name, role, order}], then:[{from, to, cond}]}): its steps in
// the document's order, the ways the document gives (their conditions as amounts when they read as one), else one after another
export function opsFromProcedure(p) {
  const steps = []
  for (const s of [...(p?.steps || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
    const x = stepRef(s)
    if (x.name && !steps.some((y) => y.name === x.name)) steps.push({ ...x, runner: 'person' })
  }
  const names = new Set(steps.map((s) => s.name))
  let ways = (p?.then || []).map((t) => ({ from: clean(t.from).slice(0, 60), to: clean(t.to).slice(0, 60), cond: clean(t.cond) }))
    .filter((w) => names.has(w.from) && names.has(w.to) && w.from !== w.to).map(({ cond, ...w }) => ({ ...w, ...(cond ? { when: whenOfText(cond) } : {}) }))
  if (!ways.length) ways = steps.slice(1).map((s, i) => ({ from: steps[i].name, to: s.name }))
  const into = new Set(ways.map((w) => w.to))
  return [{ op: 'new_process', args: { name: clean(p?.name).slice(0, 40), summary: clean(p?.description).slice(0, 200), start: steps.find((s) => !into.has(s.name))?.name || steps[0]?.name || '', steps, ways } }]
}
// a mining recommendation: the definition the miner drew (the same reading as a chat draft), else its pattern's usual order
export function opsFromSuggestion(row) {
  const def = row?.definition && typeof row.definition === 'object' ? row.definition : null
  if (def && ((Array.isArray(def.activities) && def.activities.length) || (Array.isArray(def.elements) && def.elements.length))) {
    return opsFromContract({ processDefinition: { ...def, processDefinitionName: clean(row.name) || def.processDefinitionName, description: clean(row.summary) || def.description || '' } })
  }
  const pat = row?.pattern || {}
  const roleOf = new Map((pat.steps || []).map((s) => [clean(s.activity), clean(s.role)]))
  const order = [...new Set([...(pat.main_variant || []), ...(pat.core_activities || [])].map(clean).filter(Boolean))]
  const steps = order.map((n) => ({ ...stepRef({ name: n, role: roleOf.get(n) || '' }), runner: 'person' })).filter((s) => s.name)
  return [{ op: 'new_process', args: { name: clean(row?.name).slice(0, 40), summary: clean(row?.summary).slice(0, 200), start: steps[0]?.name || '', steps, ways: steps.slice(1).map((s, i) => ({ from: steps[i].name, to: s.name })) } }]
}
// a material by its reference → {kind, id, name, ops, text?, parts?} (404 when this company — or, for a mail, this person — has no such thing)
export async function materialOps(me, { kind = '', id = '' } = {}) {
  const k = clean(kind), ref = String(id ?? '').trim().slice(0, 300)
  if (k === 'classic') throw err(400, L('Classic 정의는 재료로 넣지 않아요 — 「Classic 정의」 탭의 가져오기로 옮기면 정의와 지도가 이어져요(다시 옮겨도 프로세스 하나).',
    "A Classic definition isn't a material — move it with the import in the Classic definitions tab, so the map stays linked to the definition (one process however often you move it)."))
  if (!MATERIALS.includes(k) || !ref) throw err(400, L(`재료는 ${MATERIALS.join(' · ')} 중 하나와 그 id 예요.`, `A material is one of ${MATERIALS.join(' · ')} with its id.`))
  if (k === 'procedure' || k === 'document') {
    const D = await (await import('./documents.js')).documents()
    if (k === 'procedure') {
      const p = D.procedures.find((x) => x.key === ref)
      if (!p) throw err(404, L('그 문서 절차를 찾지 못했어요.', "That document procedure couldn't be found."))
      return { kind: k, id: ref, name: p.name, ops: opsFromProcedure(p) }
    }
    const d = D.documents.find((x) => x.name === ref || x.key === ref)
    if (!d) throw err(404, L('그 문서를 찾지 못했어요.', "That document couldn't be found."))
    const procs = D.procedures.filter((p) => p.doc_key === d.key || p.doc === d.name)
    if (procs.length === 1) return { kind: k, id: ref, name: d.name, ops: opsFromProcedure(procs[0]) }
    return { kind: k, id: ref, name: d.name, ops: [], parts: procs.slice(0, MATERIALS_MAX).map((p) => ({ kind: 'procedure', id: p.key, name: p.name, ops: opsFromProcedure(p) })) }
  }
  if (k === 'suggestion') {
    // (as the mining screen: a recommendation is an administrator's to see)
    if (!(await (await import('./service.js')).isAdmin(me))) throw err(403, L('마이닝 추천은 관리자만 재료로 쓸 수 있어요.', 'Only an administrator can use a mining recommendation as a material.'))
    if (!UUID_RE.test(ref)) throw err(404, L('그 마이닝 추천을 찾지 못했어요.', "That mining recommendation couldn't be found."))
    const [row] = await q(`select id::text as id, name, summary, pattern, definition from pro_mining_suggestions where tenant_id=$1 and id=$2`, [T(), ref])
    if (!row) throw err(404, L('그 마이닝 추천을 찾지 못했어요.', "That mining recommendation couldn't be found."))
    return { kind: k, id: ref, name: row.name, ops: opsFromSuggestion(row) }
  }
  // a mail thread: the person's own card from it (by the card's id or the mail's), never another person's
  const MF = await import('../mailFlow.js')
  const card = await MF.cardByRef(me.id, { action: UUID_RE.test(ref) ? ref : null, mail: ref }).catch((e) => { if (e.status === 404) return null; throw e })
  if (!card) throw err(404, L('그 메일 스레드를 찾지 못했어요 — 내 메일에서 만든 카드만 재료로 넣을 수 있어요.', "That mail thread couldn't be found — only a card made from your own mail can be a material."))
  const subject = clean(card.source?.subject) || clean(card.text).slice(0, 80) || L('(제목 없음)', '(no subject)')
  let body = ''
  try {
    const R = await import('../mailReply.js')
    const m = await Promise.race([R.mailOfCard(me, card.id), new Promise((ok) => setTimeout(() => ok(null), 8000))])
    body = String(m?.mail?.text || '').replace(/\s+/g, ' ').trim().slice(0, MAIL_CHARS)
  } catch (e) { if (!e.status) console.warn('[ontology] material mail', e.message) }
  const text = [`${L('제목', 'Subject')}: ${subject}`, clean(card.text) && `${L('할 일', 'To do')}: ${clean(card.text).slice(0, 300)}`, body && `${L('메일', 'Mail')}: ${body}`].filter(Boolean).join('\n')
  return { kind: k, id: ref, name: subject.slice(0, 80), ops: [], text }
}
const MATERIAL_WORD = () => ({ procedure: L('문서 절차', 'document procedure'), document: L('문서', 'document'), suggestion: L('마이닝 추천', 'mining recommendation'), mail: L('메일 스레드', 'mail thread') })
// the references a request names: {materials: [{kind, id}]} (or the one {kind, id} of before), each once, at most MATERIALS_MAX
export function materialRefs({ kind = '', id = '', materials = null } = {}) {
  const list = Array.isArray(materials) && materials.length ? materials : kind || id ? [{ kind, id }] : []
  const out = []
  for (const m of list) {
    const r = { kind: clean(m?.kind), id: String(m?.id ?? '').trim() }
    if (!out.some((x) => x.kind === r.kind && x.id === r.id)) out.push(r)
  }
  if (!out.length) throw err(400, L('재료를 하나 이상 넣어 주세요.', 'Add at least one material.'))
  if (out.length > MATERIALS_MAX) throw err(400, L(`재료는 한 번에 ${MATERIALS_MAX}개까지 넣어요.`, `Up to ${MATERIALS_MAX} materials at a time.`))
  return out
}
// 「재료로 만들기」: the materials' process. One material with steps and no words: previewed like words, without a model. Otherwise the model
// reads every material beside the words (planEdit) and the plan is the model's
export async function planMaterial(me, { kind = '', id = '', materials = null, words = '' } = {}) {
  const refs = materialRefs({ kind, id, materials })
  const ms = []
  for (const r of refs) ms.push(await materialOps(me, r))
  const said = clean(words)
  const shown = ms.map((m) => ({ kind: m.kind, id: m.id, name: m.name }))
  const flows = ms.filter((m) => (m.ops || []).some((x) => x.op === 'new_process'))
  if (!said && ms.length === 1 && flows.length === 1) {
    const m = ms[0]
    const plan = await planOps(me, { words: L(`${MATERIAL_WORD()[m.kind]} 「${m.name}」에서 만듦`, `Made from the ${MATERIAL_WORD()[m.kind]} "${m.name}"`), ops: m.ops, kind: 'new', matchNames: false })
    return { ...plan, material: shown[0], materials: shown }
  }
  const asked = said || L('재료대로 새 프로세스 하나를 그려 줘.', 'Draw one new process from the materials.')
  return { ...(await planEdit(me, { words: asked, materials: ms })), material: shown[0], materials: shown }
}
// what the model is shown of a material: its steps and ways as names, a mail's subject and start (people's names masked with the rest of the
// input — planEdit), a document's procedures
export const materialInput = (m) => {
  if (!m) return null
  const np = (m.ops || []).find((x) => x.op === 'new_process')
  const flow = np ? { steps: np.args.steps.map((s) => ({ name: s.name, role: s.role || '', ...(s.runner && s.runner !== 'person' ? { runner: s.runner } : {}) })),
    ways: np.args.ways.map((w) => ({ from: w.from, to: w.to === END ? '끝' : w.to, ...(w.when ? { when: w.when } : {}) })) } : null
  const parts = (m.parts || []).map(materialInput).filter(Boolean)
  if (!flow && !m.text && !parts.length && m.kind !== 'document') return null
  return { kind: m.kind, name: m.name, ...(flow || {}), ...(m.text ? { text: m.text } : {}), ...(parts.length ? { procedures: parts } : {}) }
}

const ownMessage = async (me, id, kind) => (await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and t.user_id=$2${kind ? ' and m.kind=$3' : ''}`, kind ? [id, me.id, kind] : [id, me.id]))[0] || null
async function markMessage(me, id, { applied, voiced }) {
  const m = await ownMessage(me, id)
  if (!m) return
  const { updateMessage } = await import('../store.js')
  if (m.kind === 'process_draft' && applied) await updateMessage(me.id, id, { mapApplied: { proc: applied.proc, at: new Date().toISOString() } })
  if (m.kind === 'onto-edit') await updateMessage(me.id, id, applied ? { state: 'applied', applied } : { state: 'voiced', ...voiced })
}
export async function voicedOnMessage(me, id, voiced) { if (id) await markMessage(me, id, { voiced }) }

// 「지도에 넣기」 on a process draft card: the draft as a process made by words, previewed on the card
export async function fromDraft(me, msgId) {
  const m = await ownMessage(me, msgId, 'process_draft')
  if (!m) throw err(404, '카드를 찾지 못했어요.')
  const ops = opsFromContract(m.content?.contract)
  const pd = m.content?.contract?.processDefinition || {}
  const plan = await planOps(me, { words: `채팅에서 만든 초안 「${clean(pd.processDefinitionName)}」${pd.description ? ` — ${clean(pd.description).slice(0, 160)}` : ''}`, ops, kind: 'new' })
  const { updateMessage } = await import('../store.js')
  await updateMessage(me.id, msgId, { mapPlan: plan })
  return plan
}

// chat «○○ 프로세스에서 …를 바꿔 줘» (agent.js router, intent edit_map): the process it names (asked when unclear), a card with the preview
export function pickProcess(processes, { name = '', text = '' } = {}) {
  const flows = processes.filter((p) => p.kind !== 'routine' && p.status !== 'gone')
  const said = `${clean(name)} ${clean(text)}`
  const f = flat(said)
  const exact = flows.filter((p) => p.name && (f.includes(flat(p.name)) || (name && flat(p.name) === flat(name))))
  if (exact.length === 1) return { proc: exact[0] }
  const words = said.split(/[\s·,.]+/).filter((x) => x.length >= 2)
  const score = (p) => words.filter((x) => String(p.name || '').includes(x) || (p.tasks || []).some((t) => t.includes(x))).length
  const ranked = (exact.length ? exact : flows).map((p) => ({ p, s: score(p) })).filter((x) => x.s > 0 || exact.length).sort((a, b) => b.s - a.s || (b.p.cases || 0) - (a.p.cases || 0))
  if (ranked.length === 1 || (ranked.length > 1 && ranked[0].s >= 2 && ranked[0].s > ranked[1].s)) return { proc: ranked[0].p }
  return { choices: (ranked.length ? ranked : flows.map((p) => ({ p })).slice(0, 6)).slice(0, 6).map((x) => ({ key: x.p.key, name: x.p.name })) }
}
export async function chatEdit({ user, threadId, query = '', process: name = '', text = '' }) {
  const { addMessage } = await import('../store.js')
  const g = await readGraph({})
  const words = clean(query || text)
  const pick = pickProcess(g.processes, { name, text: `${query} ${text}` })
  if (!pick.proc) return addMessage(user.id, threadId, 'agent', 'onto-edit', { state: 'ask', words, proc: null, choices: pick.choices })
  const msg = await addMessage(user.id, threadId, 'agent', 'onto-edit', { state: 'pending', words, proc: { key: pick.proc.key, name: pick.proc.name } })
  planEdit(user, { proc: pick.proc.key, words })
    .then((plan) => import('../store.js').then((S) => S.updateMessage(user.id, msg.id, { state: 'preview', plan })))
    .catch((e) => import('../store.js').then((S) => S.updateMessage(user.id, msg.id, { state: 'failed', error: e.status ? e.message : '말을 지도로 옮기지 못했어요.' })))
  return msg
}
export async function chatEditAction(me, msgId, body = {}) {
  const m = await ownMessage(me, msgId, 'onto-edit')
  if (!m) throw err(404, '카드를 찾지 못했어요.')
  const { updateMessage } = await import('../store.js')
  if (body.action === 'stop') return (await updateMessage(me.id, msgId, { state: 'stopped' })).content
  const key = clean(body.proc) || m.content?.proc?.key
  if (!key) throw err(400, '어느 프로세스인지 골라 주세요.')
  const g = await readGraph({})
  const p = g.processes.find((x) => x.key === key)
  if (!p) throw err(404, '프로세스를 찾지 못했어요.')
  const plan = await planEdit(me, { proc: key, scope: m.content?.plan?.range || null, words: m.content?.words || '', answer: clean(body.answer) })
  return (await updateMessage(me.id, msgId, { state: 'preview', proc: { key, name: p.name }, plan, choices: null })).content
}

export { ALL_OPS, SIDE_OPS }

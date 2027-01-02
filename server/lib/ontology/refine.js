// 프로세스 다듬기 ① 바로잡기 · ② 단계 가르기(plan-process-refinement §3 · §4): 찾은 지도는 「있는 그대로」라 순서가 틀리고 관문과
// 없어도 되는 단계가 섞여 있다. 찾은 흐름(지도의 프로세스 하나: 일 · 넘어감)은 그대로 두고(원칙 1), 고친 것은 pro_corrections(sql/040)에
// 한 줄씩 쌓아 그 위에 차례로 얹는다(applyCorrections, 모델 없음 — 줄을 지우면 되돌아간다). ① AI(rules.refine.judge, 기본 Fable)가
// 일 · 넘어감과 실제 건 몇 개(날짜 · 읽힌 말 · 메일 · 대화 앞부분, 개인정보 가림)를 prompts/review-sequence.md 로 보고 고칠 곳(순서 ·
// 섞인 일 · 기록 탓 · 빠진 단계)마다 동작 하나를 제안하고 「사실은 이럴 것」을 그린다. 사람이 받아들인 것만 고친 기록이 된다.
// ② 다듬은 흐름의 단계마다 관문 · 사람이 꼭 · AI · 걷어냄 · 건너뛰었지만 해야 함을 prompts/classify-steps.md 로 가르는 AI 제안을 만든다(AI 후보
// 판단 · 「사람이 꼭」 규칙과 어긋나지 않게). 제안은 그 단계로 들어오는 간선의 설정에 남고, 정하는 것은 사건 보기의 간선에서 한다
// (edgecond.js, edge-step-condition — 다듬기 화면에서 분류를 정하던 「단계 가르기」는 없앴다). 결정은 모두 결정 원장에.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { maskPii } from '../policy/pii.js'
import { readGraph } from './store.js'
import { loadEvents } from './build.js'
import { stepsOf, textsOf } from './conditions.js'
import { taskFacts, humanByRule } from './candidates.js'
import { prompt, promptTag, rules as skillRules, discoverySkill } from './discovery.js'
import { ledger } from './review.js'
import { judge } from './judge.js'

const T = () => config.tenantId
export const END = '__end__'
export const OPS = ['reverse_edge', 'remove_edge', 'add_edge', 'rename_task', 'merge_task', 'add_task', 'remove_task', 'set_role']
// 말로 고치기(editmap.js) adds: overlay ops (move_task · set_cond · set_parallel · set_runner), side ops that live in their own tables
// (set_requirement → the edge settings of the ways into the step, edgecond.js; set_timer → a company timer; the overlay leaves them), and new_process (a process made by words:
// its steps are on the map, its ways are this row)
export const EDIT_OPS = [...OPS, 'move_task', 'set_cond', 'set_parallel', 'set_runner']
export const SIDE_OPS = ['set_requirement', 'set_timer']
export const ALL_OPS = [...EDIT_OPS, ...SIDE_OPS, 'new_process']
// draft: the person does it with the agent's draft first (AI 초안 먼저 — the step alone, as an adopted process does for all its people's steps)
export const RUNNERS = ['agent', 'person', 'draft']
export const REQUIREMENTS = ['required', 'optional']
export const AMOUNT_OPS = { '>=': '이상', '>': '초과', '<=': '이하', '<': '미만' }
export const KINDS = ['order', 'mixed', 'artifact', 'missing']
export const CLASSES = ['gate', 'human', 'ai', 'drop', 'skipped', 'none']
export const CLASS_KO = { gate: '꼭 하는 관문', human: '사람이 꼭', ai: 'AI가 맡음', drop: '걷어냄', skipped: '건너뛰었지만 해야 함', none: '그대로' }
const sha = (s, n = 12) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, n)
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const err = (status, message) => Object.assign(new Error(message), { status })
const day = (t) => new Date(t).toISOString().slice(0, 10)

// ---------- the overlay (pure) ----------
// Korean particles after a word: by whether its last syllable has a final consonant (ㄹ takes 로)
const fin = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0 }
const eul = (w) => (fin(w) ? '을' : '를')
const ro = (w) => (fin(w) && fin(w) !== 8 ? '으로' : '로')
const gwa = (w) => (fin(w) ? '과' : '와')
const iga = (w) => (fin(w) ? '이' : '가')
const shown = (k) => (k === END ? '끝' : k)
const word = (s) => clean(s).slice(0, 60)
const endOf = (s) => (['끝', 'end', END].includes(word(s)) ? END : word(s))

// a correction's args as the overlay reads them (null when the shape is wrong)
export function normFix(x) {
  const op = clean(x?.op), a = x?.args || {}
  if (!ALL_OPS.includes(op)) return null
  const need = (...ks) => ks.every((k) => k)
  if (op === 'reverse_edge' || op === 'remove_edge' || op === 'add_edge') { const args = { from: word(a.from), to: endOf(a.to) }; return need(args.from, args.to) ? { op, args } : null }
  if (op === 'rename_task') { const args = { task: word(a.task), name: word(a.name) }; return need(args.task, args.name) ? { op, args } : null }
  if (op === 'merge_task') { const args = { task: word(a.task), into: word(a.into) }; return need(args.task, args.into) ? { op, args } : null }
  if (op === 'remove_task') { const args = { task: word(a.task) }; return need(args.task) ? { op, args } : null }
  // 맡는 역할 바로잡기: 지도가 기록에서 고른 역할이 틀렸을 때(그 일을 실제로 맡는 역할로)
  if (op === 'set_role') { const args = { task: word(a.task), role: word(a.role) }; return need(args.task, args.role) ? { op, args } : null }
  if (op === 'set_runner') { const args = { task: word(a.task), runner: clean(a.runner) }; return args.task && RUNNERS.includes(args.runner) ? { op, args } : null }
  if (op === 'move_task') {
    const args = { task: word(a.task) }
    if (word(a.after)) args.after = word(a.after)
    if (word(a.before)) args.before = endOf(a.before)
    return args.task && (args.after || args.before) && args.after !== args.task && args.before !== args.task ? { op, args } : null
  }
  if (op === 'set_cond') {
    const args = { from: word(a.from), to: endOf(a.to), when: normWhen(a.when) }
    return need(args.from, args.to) && args.when !== undefined ? { op, args } : null
  }
  if (op === 'set_parallel') { const args = { a: word(a.a), b: word(a.b) }; return need(args.a, args.b) && args.a !== args.b ? { op, args } : null }
  if (op === 'set_requirement') {
    const r = a.requirement === null || a.requirement === '' || a.requirement === 'map' ? null : clean(a.requirement)
    const args = { task: word(a.task), requirement: REQUIREMENTS.includes(r) ? r : null }
    return args.task && (r === null || REQUIREMENTS.includes(r)) ? { op, args } : null
  }
  if (op === 'set_timer') {
    const cron = clean(a.cron), args = { cron, entry: word(a.entry) }
    return cron.split(' ').length === 5 && /^[\d*/,\- ]+$/.test(cron) ? { op, args } : null
  }
  if (op === 'new_process') {
    const steps = []
    for (const s of Array.isArray(a.steps) ? a.steps : []) {
      const name = word(s?.name ?? s)
      if (!name || name === END || steps.some((x) => x.name === name)) continue
      steps.push({ name, role: word(s?.role), ...(RUNNERS.includes(clean(s?.runner)) ? { runner: clean(s.runner) } : {}) })
    }
    const names = new Set(steps.map((x) => x.name))
    const ways = []
    for (const w of Array.isArray(a.ways) ? a.ways : []) {
      const from = word(w?.from), to = endOf(w?.to)
      if (!names.has(from) || !(to === END || names.has(to)) || from === to || ways.some((x) => x.from === from && x.to === to)) continue
      const when = normWhen(w?.when)
      ways.push({ from, to, ...(when ? { when } : {}) })
    }
    const parallel = (Array.isArray(a.parallel) ? a.parallel : []).map((x) => [word(x?.[0] ?? x?.a), word(x?.[1] ?? x?.b)]).filter(([x, y]) => names.has(x) && names.has(y) && x !== y)
    const start = names.has(word(a.start)) ? word(a.start) : steps[0]?.name || ''
    const args = { name: clean(a.name).slice(0, 40), summary: clean(a.summary).slice(0, 200), start, steps, ways, ...(parallel.length ? { parallel } : {}) }
    return args.name && steps.length ? { op, args } : null
  }
  const args = { name: word(a.name), role: word(a.role) }
  if (word(a.after)) args.after = word(a.after)
  if (word(a.before)) args.before = endOf(a.before)
  if (RUNNERS.includes(clean(a.runner))) args.runner = clean(a.runner)
  return need(args.name) ? { op, args } : null
}

// a split's condition as said: an amount ({amount: {op, value}}) or words ({text}); null clears it (undefined: unreadable)
export function normWhen(w) {
  if (w === null || w === '' || w?.clear) return null
  const am = w?.amount
  if (am && typeof am === 'object') {
    const v = Math.round(Number(String(am.value).replace(/[,\s원]/g, '')))
    return AMOUNT_OPS[am.op] && Number.isFinite(v) && v > 0 ? { amount: { op: am.op, value: v } } : undefined
  }
  const text = clean(w?.text ?? (typeof w === 'string' ? w : '')).slice(0, 120)
  return text ? { text } : undefined
}
const won = (n) => new Intl.NumberFormat('ko-KR').format(n)
// the condition as the engines read it: an amount the way the build writes a learned one (pickWay · the snapshot), or the words
export const condOfWhen = (w) => (!w ? { cond: '', condInfo: null }
  : w.amount ? { cond: `금액(amount)이 ${won(w.amount.value)}원 ${AMOUNT_OPS[w.amount.op]}`, condInfo: { attr: 'amount', threshold: w.amount.value, op: w.amount.op, said: true } }
    : { cond: w.text, condInfo: null })
export const whenKo = (w) => (!w ? '조건 없음' : w.amount ? `금액 ${won(w.amount.value)}원 ${AMOUNT_OPS[w.amount.op]}` : w.text)

// what a correction did, in a line a person reads (「강의 준비 → 교육 진행」으로 뒤집음)
export function labelOf({ op, args: a = {} }) {
  switch (op) {
    case 'reverse_edge': return `「${shown(a.to)} → ${a.from}」${ro(a.from)} 뒤집음`
    case 'remove_edge': return `「${a.from} → ${shown(a.to)}」 끊음`
    case 'add_edge': return `「${a.from} → ${shown(a.to)}」 이음`
    case 'rename_task': return `「${a.task}」${eul(a.task)} 「${a.name}」${ro(a.name)} 이름 바꿈`
    case 'merge_task': return `「${a.task}」${eul(a.task)} 「${a.into}」에 합침`
    case 'remove_task': return `「${a.task}」${eul(a.task)} 이 프로세스에서 뺌`
    case 'set_role': return `「${a.task}」의 맡는 역할을 「${a.role}」${ro(a.role)} 바꿈`
    case 'set_runner': return a.runner === 'draft' ? `「${a.task}」${fin(a.task) ? '은' : '는'} AI가 초안을 먼저 쓰고 사람이 마무리하게 함` : `「${a.task}」${fin(a.task) ? '은' : '는'} ${a.runner === 'agent' ? '에이전트가' : '사람이'} 하게 함`
    case 'move_task': {
      if (a.after && a.before) return `「${a.task}」${eul(a.task)} 「${a.after}」${gwa(a.after)} 「${shown(a.before)}」 사이로 옮김`
      return a.after ? `「${a.task}」${eul(a.task)} 「${a.after}」 뒤로 옮김` : `「${a.task}」${eul(a.task)} 「${shown(a.before)}」 앞으로 옮김`
    }
    case 'set_cond': return a.when ? `「${a.from} → ${shown(a.to)}」${ro(shown(a.to))} 가는 조건을 「${whenKo(a.when)}」${ro(whenKo(a.when))} 정함` : `「${a.from} → ${shown(a.to)}」의 조건을 지움`
    case 'set_parallel': return `「${a.a}」${gwa(a.a)} 「${a.b}」${eul(a.b)} 나란히 하게 함`
    case 'set_requirement': return a.requirement === 'required' ? `「${a.task}」${eul(a.task)} 꼭 하는 단계로 정함` : a.requirement === 'optional' ? `「${a.task}」${eul(a.task)} 해도 되고 안 해도 되는 단계로 정함` : `「${a.task}」${eul(a.task)} 지도대로 하게 함`
    case 'set_timer': return `${a.when || a.cron}에 「${a.entry || '첫 일'}」부터 시작하게 함`
    case 'new_process': return `새 프로세스 「${a.name}」${eul(a.name)} 만듦(일 ${(a.steps || []).length}개)`
    case 'add_task': {
      const it = `「${a.name}」${a.role || a.runner === 'agent' ? `(${[a.role, a.runner === 'agent' ? '에이전트' : ''].filter(Boolean).join(' · ')})` : ''}`
      if (a.after && a.before) return `「${a.after}」${gwa(a.after)} 「${shown(a.before)}」 사이에 ${it} 더함`
      if (a.after) return `「${a.after}」 뒤에 ${it} 더함`
      if (a.before) return `「${shown(a.before)}」 앞에 ${it} 더함`
      return `${it} 더함`
    }
    default: return op
  }
}

// found {tasks:[{key,role,n}], edges:[{from,to,n,p}]} + corrections in order → the refined flow. found is not changed.
// Added things carry added:true; removed lists the found tasks · edges the overlay took out (a renamed task is the same task).
// The probabilities out of a task the overlay changed are its edges' shares of n; the others stay as found.
// A correction that does not apply any more (the map changed under it) is skipped with its reason.
// A process moved again from its changed Classic definition (classic.js again — 검토 N9) keeps each 「새 프로세스」 row: the first one made it,
// each re-import added one stamped with its own time (the graph's time — editmap.js graphNow). Of the rows read — up to a time (at <=
// validAt) — the latest stands in the first one's place: the corrections made after the first stay on top of it, as they did before the
// definition changed, and a time before the re-import reads the first row alone (a case pinned to its start keeps its flow). Other rows as
// they are; one 「새 프로세스」 row (or none) leaves the list as it is.
export function currentRows(cs = []) {
  const np = (cs || []).filter((c) => c?.op === 'new_process')
  if (np.length < 2) return cs || []
  const first = np[0], last = np[np.length - 1]
  return cs.filter((c) => c?.op !== 'new_process' || c === first).map((c) => (c === first ? { ...first, args: last.args } : c))
}
// of a process's 「새 프로세스」 rows (oldest first), the ids that no longer stand for its flow now — kept for the cases and views before them
export const earlierRows = (cs = []) => { const np = (cs || []).filter((c) => c?.op === 'new_process'); return new Set(np.slice(0, -1).map((c) => c.id)) }

export function applyCorrections(found, corrections = []) {
  let tasks = new Map((found.tasks || []).map((t) => [t.key, { key: t.key, role: t.role || '', n: t.n || 0, origin: t.key }]))
  let edges = (found.edges || []).map((e) => ({ from: e.from, to: e.to, n: e.n || 0, p: e.p || 0 }))
  let touched = new Set()
  const skipped = []
  const isTask = (k) => tasks.has(k)
  const isNode = (k) => k === END || tasks.has(k)
  const find = (a, b) => edges.find((e) => e.from === a && e.to === b)
  const add = (from, to, n, p = 0) => {
    if (from === to) return null
    let e = find(from, to)
    if (e) e.n += n; else { e = { from, to, n, p }; edges.push(e) }
    touched.add(from)
    return e
  }
  // a way a person decided (말로 고치기): in the run whatever θ
  const decide = (e) => { if (e) e.dec = true; return e }
  // put a step in (add_task · move_task): between two, right after one (what went out of it goes out of the step), or right before one
  const insert = (name, { after, before }, mark = false) => {
    const m = mark ? decide : (e) => e
    if (after && before) {
      const e = find(after, before)
      if (e) cut((x) => x === e)
      m(add(after, name, e?.n || 0)); m(add(name, before, e?.n || 0))
    } else if (after) {
      const outs = edges.filter((e) => e.from === after)
      cut((e) => e.from === after)
      for (const o of outs) { const x = add(name, o.to, o.n, o.p); if (x && o.dec) x.dec = true; if (x && o.condSet) Object.assign(x, { condSet: true, cond: o.cond, condInfo: o.condInfo }) }
      m(add(after, name, outs.reduce((s, o) => s + o.n, 0)))
    } else if (before) {
      const ins = edges.filter((e) => e.to === before)
      cut((e) => e.to === before)
      for (const i of ins) { const x = add(i.from, name, i.n); if (x && i.dec) x.dec = true; if (x && i.condSet) Object.assign(x, { condSet: true, cond: i.cond, condInfo: i.condInfo }) }
      m(add(name, before, ins.reduce((s, i) => s + i.n, 0)))
    }
  }
  // take a step out with the way going on (remove_task · move_task)
  const takeOut = (k) => {
    const ins = edges.filter((e) => e.to === k && e.from !== k)
    const outs = edges.filter((e) => e.from === k && e.to !== k)
    cut((e) => e.from === k || e.to === k)
    for (const i of ins) for (const o of outs) if (i.from !== o.to && !find(i.from, o.to)) { const x = add(i.from, o.to, Math.min(i.n, o.n)); if (x && (i.dec || o.dec)) x.dec = true }
  }
  // 나란히: what comes into the first comes into both, what goes out of the second goes out of both; the way between them is the marker
  const sideBySide = (a, b) => {
    let first = a, second = b
    if (find(b, a) && !find(a, b)) { first = b; second = a }
    const ins = edges.filter((e) => e.to === first && e.from !== second && e.from !== first)
    if (!ins.length) return `「${first}」 앞에 오는 일이 있어야 나란히 할 수 있어요.`
    const outs = edges.filter((e) => e.from === second && e.to !== first && e.to !== second)
    cut((e) => e.from === second && e.to === first)
    for (const i of ins) decide(add(i.from, second, 0))
    for (const o of outs) decide(add(first, o.to, 0))
    const m = find(first, second) || add(first, second, 0)
    m.par = true; m.dec = true
    return ''
  }
  const setCond = (e, when) => { const c = condOfWhen(when); Object.assign(e, { condSet: true, cond: c.cond, condInfo: c.condInfo, dec: true }) }
  const cut = (pred) => { edges = edges.filter((e) => { if (!pred(e)) return true; touched.add(e.from); return false }) }
  const step = ({ op, args: a = {} }) => {
    switch (op) {
      case 'reverse_edge': {
        if (a.to === END) return '끝으로 가는 화살표는 뒤집을 수 없어요.'
        const e = find(a.from, a.to)
        if (!e) return '그 화살표가 없어요.'
        cut((x) => x === e); add(a.to, a.from, e.n)
        return ''
      }
      case 'remove_edge': {
        const e = find(a.from, a.to)
        if (!e) return '그 화살표가 없어요.'
        cut((x) => x === e)
        return ''
      }
      case 'add_edge': {
        if (!isTask(a.from) || !isNode(a.to)) return '그 일이 없어요.'
        if (a.from === a.to) return '같은 일로는 이을 수 없어요.'
        if (find(a.from, a.to)) return '이미 이어져 있어요.'
        add(a.from, a.to, 0)
        return ''
      }
      case 'rename_task': {
        if (!isTask(a.task)) return '그 일이 없어요.'
        if (a.name === END || isTask(a.name)) return '그 이름의 일이 이미 있어요 — 합치기를 쓰세요.'
        const mv = (k) => (k === a.task ? a.name : k)
        tasks = new Map([...tasks].map(([k, t]) => (k === a.task ? [a.name, { ...t, key: a.name }] : [k, t])))
        edges = edges.map((e) => ({ ...e, from: mv(e.from), to: mv(e.to) }))
        touched = new Set([...touched].map(mv))
        return ''
      }
      case 'merge_task': {
        if (!isTask(a.task) || !isTask(a.into)) return '그 일이 없어요.'
        if (a.task === a.into) return '같은 일이에요.'
        tasks.get(a.into).n += tasks.get(a.task).n
        tasks.delete(a.task)
        const old = edges
        edges = []
        touched.delete(a.task)
        for (const e of old) {
          const from = e.from === a.task ? a.into : e.from, to = e.to === a.task ? a.into : e.to
          // one step now: the way between the two is gone
          if (from === to) { touched.add(from); continue }
          if (from === e.from && to === e.to && !find(from, to)) { edges.push(e); continue }
          add(from, to, e.n, e.p)
        }
        return ''
      }
      case 'remove_task': {
        if (!isTask(a.task)) return '그 일이 없어요.'
        // the way still goes on: what came in goes where it went out (only ways not there yet)
        takeOut(a.task)
        tasks.delete(a.task)
        touched.delete(a.task)
        return ''
      }
      case 'set_role': {
        if (!isTask(a.task)) return '그 일이 없어요.'
        if (tasks.get(a.task).role === a.role) return '이미 그 역할이에요.'
        tasks.get(a.task).role = a.role
        return ''
      }
      case 'add_task': {
        if (!a.name || a.name === END || isTask(a.name)) return '그 이름의 일이 이미 있어요.'
        if (a.after && !isTask(a.after)) return `「${a.after}」${iga(a.after)} 없어요.`
        if (a.before && !isNode(a.before)) return `「${a.before}」${iga(a.before)} 없어요.`
        if (a.before === END && !a.after) return '끝 앞에 더하려면 어느 일 뒤인지도 정하세요.'
        tasks.set(a.name, { key: a.name, role: a.role || '', n: 0, origin: null, ...(a.runner ? { runner: a.runner } : {}) })
        // right after it: what went out of it now goes out of the new step
        insert(a.name, a)
        return ''
      }
      case 'move_task': {
        if (!isTask(a.task)) return '그 일이 없어요.'
        if (a.after && !isTask(a.after)) return `「${a.after}」${iga(a.after)} 없어요.`
        if (a.before && !isNode(a.before)) return `「${a.before}」${iga(a.before)} 없어요.`
        if (a.before === END && !a.after) return '끝 앞으로 옮기려면 어느 일 뒤인지도 정하세요.'
        if (a.after && find(a.after, a.task) && (!a.before || find(a.task, a.before)) && edges.filter((e) => e.to === a.task).length === 1) return '이미 그 자리예요.'
        takeOut(a.task)
        insert(a.task, a, true)
        tasks.get(a.task).dec = true
        return ''
      }
      case 'set_cond': {
        const e = find(a.from, a.to)
        if (!e) return '그 화살표가 없어요.'
        if (a.when && edges.filter((x) => x.from === a.from).length < 2) return `「${a.from}」 뒤에 갈림길이 없어요 — 먼저 다른 길을 이어 주세요.`
        setCond(e, a.when)
        return ''
      }
      case 'set_parallel': {
        if (!isTask(a.a) || !isTask(a.b)) return '그 일이 없어요.'
        return sideBySide(a.a, a.b)
      }
      case 'set_runner': {
        if (!isTask(a.task)) return '그 일이 없어요.'
        // (a runner the 새 프로세스 row gave every step is not the step's own say: saying it for the step is still a change — runnerSaid,
        // which wins over an adopted process's 「AI 초안 먼저」, lanes.js stepPlan)
        if (tasks.get(a.task).runner === a.runner && tasks.get(a.task).runnerSaid) return a.runner === 'agent' ? '이미 에이전트가 해요.' : a.runner === 'draft' ? '이미 AI가 초안을 먼저 써요.' : '이미 사람이 해요.'
        tasks.get(a.task).runner = a.runner
        tasks.get(a.task).runnerSaid = true
        tasks.get(a.task).dec = true
        return ''
      }
      // a process made by words: its steps (on the map with it — a step the map lost comes back bare), their roles and who does them,
      // and its ways, all decided
      case 'new_process': {
        for (const st of a.steps || []) {
          if (!st?.name || st.name === END) continue
          if (!isTask(st.name)) tasks.set(st.name, { key: st.name, role: st.role || '', n: 0, origin: null })
          const t = tasks.get(st.name)
          if (st.role) t.role = st.role
          if (st.runner) t.runner = st.runner
          t.dec = true; t.said = true
        }
        for (const w of a.ways || []) {
          if (!isTask(w.from) || !isNode(w.to) || w.from === w.to) continue
          const e = decide(find(w.from, w.to) || add(w.from, w.to, 0))
          if (w.when) setCond(e, w.when)
        }
        for (const [x, y] of a.parallel || []) if (isTask(x) && isTask(y)) sideBySide(x, y)
        return ''
      }
      // kept in their own tables (steprule.js · timers.js): the record is here, the flow is not changed
      case 'set_requirement': case 'set_timer': return ''
      default: return '모르는 고치기예요.'
    }
  }
  for (const c of currentRows(corrections)) {
    const why = step(c)
    if (why) skipped.push({ id: c.id ?? null, why })
  }
  for (const from of touched) {
    const outs = edges.filter((e) => e.from === from)
    const tot = outs.reduce((s, e) => s + e.n, 0)
    // (ways no case took yet — a process made by words: an even share)
    for (const e of outs) e.p = tot ? +(e.n / tot).toFixed(3) : +(1 / outs.length).toFixed(3)
  }
  // what is new and what is gone, against found (a renamed task is the same task, so are its ways)
  const cur = new Map([...tasks.values()].filter((t) => t.origin).map((t) => [t.origin, t.key]))
  const mapped = (e) => { const a = cur.get(e.from), b = e.to === END ? END : cur.get(e.to); return a && b ? `${a}\u0000${b}` : null }
  const foundWays = new Set((found.edges || []).map(mapped).filter(Boolean))
  const now = new Set(edges.map((e) => `${e.from}\u0000${e.to}`))
  const origin = {}
  for (const t of tasks.values()) if (t.origin) origin[t.key] = t.origin
  return {
    tasks: [...tasks.values()].map((t) => ({ key: t.key, role: t.role, n: t.n, ...(t.origin ? {} : { added: true }), ...(t.runner ? { runner: t.runner } : {}), ...(t.runnerSaid ? { runnerSaid: true } : {}), ...(t.dec ? { decided: true } : {}), ...(t.said ? { said: true } : {}) })),
    edges: edges.map((e) => ({ from: e.from, to: e.to, n: e.n, p: e.p, ...(foundWays.has(`${e.from}\u0000${e.to}`) ? {} : { added: true }),
      ...(e.condSet ? { cond: e.cond, condInfo: e.condInfo } : {}), ...(e.par ? { parallel: true } : {}), ...(e.dec ? { decided: true } : {}) })),
    removed: {
      tasks: (found.tasks || []).filter((t) => !cur.has(t.key)).map((t) => t.key),
      edges: (found.edges || []).filter((e) => { const k = mapped(e); return !k || !now.has(k) }).map((e) => ({ from: e.from, to: e.to })),
    },
    origin, skipped,
  }
}

// A process made by words (editmap.js, key said:…) is its new_process row and the corrections after it: of the ways the mail and chat count
// between its steps only those a person said are its own (their numbers are what was observed); the others belong to the mined processes
export const isSaidKey = (key) => String(key || '').startsWith('said:')
export function saidWays(cs = []) {
  const out = new Set()
  for (const c of currentRows(cs)) {
    if (c.op === 'new_process') for (const w of c.args?.ways || []) out.add(`${w.from}\u0000${w.to}`)
    if (c.op === 'add_edge' && c.args) out.add(`${c.args.from}\u0000${c.args.to}`)
  }
  return out
}
// the process as found on the map, from a graph read (readGraph): its tasks, the ways between them, the graph — what refinedView takes
export function baseOf(g, proc, cs = []) {
  const set = new Set(proc.tasks)
  const tasks = new Map(g.tasks.filter((t) => set.has(t.key)).map((t) => [t.key, t]))
  let edges = g.edges.filter((e) => set.has(e.from) && (e.to === END || set.has(e.to)))
  if (isSaidKey(proc.key)) { const ways = saidWays(cs); edges = edges.filter((e) => ways.has(`${e.from}\u0000${e.to}`)) }
  return { proc, tasks, edges, all: g }
}

// The refined flow as a case runs it (run.js procGraph → snapshot · start task · run mode): {proc, tasks: Map, edges, all} in,
// the same shape out, with the corrections laid on the found flow. A task keeps its map node (definition, pins, numbers) under
// its new name; a step a person added is the company's work of that name when the map has it in another process (its
// definition and records), else a bare step. A way keeps what the map knows of it (status, pins, parallel, condition) with the
// refined share; a way the corrections made is one a person decided — `decided`, in the snapshot whatever θ. The starts are
// the steps nothing leads into, then the found starts still there.
export function refinedView(base, corrections) {
  const found = {
    tasks: [...base.tasks.values()].map((t) => ({ key: t.key, role: t.role || '', n: t.n || 0 })),
    edges: base.edges.filter((e) => e.status !== 'retired').map((e) => ({ from: e.from, to: e.to, n: e.n || 0, p: e.p || 0 })),
  }
  const r = applyCorrections(found, corrections)
  const global = new Map((base.all?.tasks || []).map((t) => [t.key, t]))
  const tasks = new Map()
  for (const t of r.tasks) {
    const origin = r.origin[t.key] || null
    const node = origin ? base.tasks.get(origin) : global.get(t.key)
    // decided: a person added it, said it, renamed it, gave it another role or runner, or moved it
    const decided = !origin || !!t.decided || origin !== t.key || (!!node && (t.role || '') !== (node.role || ''))
    tasks.set(t.key, { ...(node || { status: 'active' }), key: t.key, role: t.role || node?.role || '', n: t.n, origin, ...(origin ? {} : { added: true }),
      ...(t.runner ? { runner: t.runner } : {}), ...(t.runnerSaid ? { runnerSaid: true } : {}), ...(decided ? { decided: true } : {}), ...(t.said ? { said: true } : {}) })
  }
  const keyOf = (k) => (k === END ? END : r.origin[k] || k)
  const was = new Map(base.edges.map((e) => [`${e.from}\u0000${e.to}`, e]))
  // a condition or side by side a person set wins over what the map learned
  const own = (e) => ({ ...(e.cond !== undefined ? { cond: e.cond, cond_cases: e.condInfo || null } : {}), ...(e.parallel ? { parallel: true } : {}), ...(e.roles?.length ? { roles: e.roles } : {}) })
  const edges = r.edges.map((e) => {
    const w = was.get(`${keyOf(e.from)}\u0000${keyOf(e.to)}`)
    if (w && !e.added) return { ...w, from: e.from, to: e.to, n: e.n, p: e.p, ...own(e), ...(e.decided ? { decided: true } : {}) }
    return { from: e.from, to: e.to, n: e.n, p: e.p, status: 'active', decided: true, parallel: !!w?.parallel, cond: w?.cond || '', ...(w?.cond_cases ? { cond_cases: w.cond_cases } : {}), ...own(e) }
  })
  const into = new Set(r.edges.filter((e) => e.to !== END && e.from !== e.to).map((e) => e.to))
  const heads = r.tasks.filter((t) => !into.has(t.key)).sort((a, b) => (b.n || 0) - (a.n || 0)).map((t) => t.key)
  const renamed = (k) => Object.keys(r.origin).find((x) => r.origin[x] === k) || k
  const entries = [...new Set([...heads, ...(base.proc.entries || []).map(renamed).filter((k) => tasks.has(k))])]
  return { proc: { ...base.proc, tasks: [...tasks.keys()], entries }, tasks, edges, all: base.all, refined: { corrections: corrections.length, removed: r.removed, skipped: r.skipped } }
}

// why a correction would not apply on top of the others ('' when it would)
export function wontApply(found, corrections, fix) {
  const r = applyCorrections(found, [...corrections, { ...fix, id: '__try__' }])
  return r.skipped.find((s) => s.id === '__try__')?.why || ''
}
const sameFix = (a, b) => a && b && a.op === b.op && JSON.stringify(a.args) === JSON.stringify(b.args)

// the tasks in the order the flow goes: from the starts, the most travelled way first; the rest by how often
export function flowOrder(tasks, edges, entries = []) {
  const keys = new Map(tasks.map((t) => [t.key, t])), out = new Map(), into = new Set()
  for (const e of edges) {
    if (e.to === END || !keys.has(e.from) || !keys.has(e.to)) continue
    if (!out.has(e.from)) out.set(e.from, [])
    out.get(e.from).push(e); into.add(e.to)
  }
  const byN = [...tasks].sort((a, b) => (b.n || 0) - (a.n || 0))
  const starts = [...new Set([...entries.filter((k) => keys.has(k)), ...byN.filter((t) => !into.has(t.key)).map((t) => t.key)])]
  const seen = new Set(), order = []
  for (const s of [...starts, ...byN.map((t) => t.key)]) {
    const queue = [s]
    while (queue.length) {
      const x = queue.shift()
      if (seen.has(x)) continue
      seen.add(x); order.push(keys.get(x))
      for (const e of (out.get(x) || []).sort((a, b) => (b.n || 0) - (a.n || 0))) if (!seen.has(e.to)) queue.push(e.to)
    }
  }
  return order
}

// ---------- reading ----------
// the process as found on the map (retired ways left out: a person already took them out)
export async function foundOf(procKey) {
  const g = await readGraph({})
  const proc = g.processes.find((p) => p.key === procKey)
  if (!proc) throw err(404, '프로세스를 찾지 못했어요.')
  const set = new Set(proc.tasks)
  const ways = isSaidKey(procKey) ? saidWays(await correctionsOf(procKey)) : null
  const edges = g.edges.filter((e) => e.status !== 'retired' && set.has(e.from) && (e.to === END || set.has(e.to)) && (!ways || ways.has(`${e.from}\u0000${e.to}`)))
    .map((e) => ({ from: e.from, to: e.to, n: e.n || 0, p: +(e.p || 0).toFixed(3) }))
  const tasks = flowOrder(g.tasks.filter((t) => set.has(t.key)).map((t) => ({ key: t.key, role: t.role || '', n: t.n || 0 })), edges, proc.entries || [])
  return { proc, graph: g, found: { tasks, edges } }
}

export async function correctionsOf(procKey) {
  return q(`select id::text as id, op, args, why, source, issue_id, by_user, at, batch, opinion_id::text as opinion_id from pro_corrections where tenant_id=$1 and proc_key=$2 order by at, id`, [T(), procKey])
}
async function rowOf(procKey) {
  const [r] = await q(`select review, classes, model, version, facts_hash, made_at from pro_refine_reviews where tenant_id=$1 and proc_key=$2`, [T(), procKey])
  return r || null
}
async function jobOf(procKey) {
  const [j] = await q(`select id, status, detail, error from pro_onto_jobs where tenant_id=$1 and kind='refine' and detail->>'proc'=$2 order by started_at desc limit 1`, [T(), procKey])
  return j ? { id: j.id, status: j.status, detail: { ...(j.detail || {}), ...(j.error ? { error: j.error } : {}) } } : null
}
export async function runningJob(procKey) {
  const [j] = await q(`select id from pro_onto_jobs where tenant_id=$1 and kind='refine' and status='running' and detail->>'proc'=$2 and started_at > now() - interval '30 minutes' order by started_at desc limit 1`, [T(), procKey])
  return j?.id || null
}

// everything the 「다듬기」 screen shows for one process
export async function refineView(me, procKey) {
  const { proc, found } = await foundOf(procKey)
  const cs = await correctionsOf(procKey)
  const r = applyCorrections(found, cs)
  const row = await rowOf(procKey)
  const skipped = new Map(r.skipped.map((s) => [s.id, s.why]))
  const earlier = earlierRows(cs)
  const entries = (proc.entries || []).map((k) => Object.keys(r.origin).find((x) => r.origin[x] === k) || k)
  // whose opinion an applied change was (opinions.js)
  const ops = [...new Set(cs.map((c) => c.opinion_id).filter(Boolean))]
  const voiced = new Map((ops.length ? await q(`select id::text as id, by_name, role from pro_map_opinions where id::text = any($1)`, [ops]).catch(() => []) : []).map((o) => [o.id, { name: o.by_name || '', role: o.role || '' }]))
  return {
    proc: { key: proc.key, name: proc.name },
    found,
    refined: { tasks: flowOrder(r.tasks, r.edges, entries), edges: r.edges, removed: r.removed },
    review: row?.review ? { summary: row.review.summary || '', issues: row.review.issues || [], proposed: row.review.proposed || { steps: [], flows: [] }, model: row.model, made_at: row.made_at } : null,
    // (검토 N9) an earlier 「새 프로세스」 row (the definition moved again since) is kept for the cases and views before it — said so
    corrections: cs.map((c) => ({ id: c.id, op: c.op, args: c.args, label: labelOf(c) + (skipped.has(c.id) ? ` — 지금 지도에는 맞지 않아 빠졌어요(${skipped.get(c.id)})` : '')
      + (earlier.has(c.id) ? ' — 앞선 정의(그 전에 시작한 건 · 그때의 지도가 써요)' : ''), ...(earlier.has(c.id) ? { earlier: true } : {}),
      why: c.why, source: c.source, by: c.by_user, at: c.at, batch: c.batch || null, voiced: voiced.get(c.opinion_id) || null,
      undo: c.op !== 'new_process', undoWhy: c.op === 'new_process' ? '이 프로세스를 만든 기록이에요 — 프로세스를 지우려면 지도에서 「이 프로세스 지우기」를 눌러 주세요.' : '' })),
    job: await jobOf(procKey),
  }
}

// ---------- ① 바로잡기: the review ----------
// the process's real cases: mostly its own tasks (rules.refine.minInside), two steps or more once the others are left out
// (a step the case did again right after is one step, with how many records it holds); the widest and latest first
export function caseSequences(steps, taskKeys, { minInside = 0.6, examples = 8 } = {}) {
  const set = new Set(taskKeys), out = []
  for (const [id, s] of steps) {
    const inside = s.filter((x) => set.has(x.task))
    if (!inside.length || inside.length / s.length < minInside) continue
    const merged = []
    for (const x of inside) { const last = merged.at(-1); if (last && last.task === x.task) last.recs.push(...x.recs); else merged.push({ task: x.task, recs: [...x.recs] }) }
    if (merged.length < 2) continue
    out.push({ id, steps: merged, wide: new Set(merged.map((x) => x.task)).size, last: Math.max(...merged.flatMap((x) => x.recs.map((r) => new Date(r.at).getTime()))) })
  }
  return out.sort((a, b) => b.wide - a.wide || b.last - a.last).slice(0, examples)
}

const versionOf = async (R) => { const p = (await discoverySkill()).prompts; return sha(`${p['review-sequence'] || ''}|${p['classify-steps'] || ''}|${JSON.stringify([R.judge || {}, R.examples, R.stepsPerCase, R.textChars])}`, 10) }

export async function reviewInput(proc, found, cs, R) {
  const cases = caseSequences(stepsOf(await loadEvents()), found.tasks.map((t) => t.key), { minInside: R.minInside ?? 0.6, examples: R.examples || 8 })
  const per = R.stepsPerCase || 16, chars = R.textChars || 160
  const texts = await textsOf(cases.flatMap((c) => c.steps.slice(0, per).flatMap((s) => [s.recs[0], s.recs.at(-1)])), chars)
  const show = (r) => { const t = texts.get(r?.ref); return t ? maskPii(clean([t.subject, t.text].filter(Boolean).join(' — '))).slice(0, chars) : '' }
  const said = (s) => [...new Set(s.recs.map((r) => maskPii(clean(r.said)).slice(0, 40)).filter(Boolean))].slice(0, 2).join(' / ')
  const shownCases = cases.map((c, k) => ({
    id: `c${k + 1}`,
    steps: c.steps.slice(0, per).map((s, i) => ({ i, task: s.task, when: day(s.recs[0].at), times: s.recs.length,
      ...(s.recs.length > 1 ? { until: day(s.recs.at(-1).at) } : {}), said: said(s), text: show(s.recs[0]) || undefined })),
    ...(c.steps.length > per ? { more: c.steps.length - per } : {}),
  }))
  const input = {
    process: { name: proc.name, starts_with: proc.entries || [] },
    tasks: found.tasks.map((t) => ({ name: t.key, role: t.role, n: t.n })),
    edges: found.edges.map((e) => ({ from: e.from, to: shown(e.to), n: e.n, p: e.p })),
    cases: shownCases,
    already: cs.map((c) => labelOf(c)),
  }
  return { input, cases, shownCases }
}

// the model's answer → the review as kept (issue ids are stable over a re-run: a dismissed one stays dismissed)
export function shapeReview(r, { found, corrections, shownCases, before = null, maxIssues = 6 }) {
  const prev = new Map((before?.issues || []).map((x) => [x.id, x]))
  const issues = []
  for (const x of (Array.isArray(r?.issues) ? r.issues : []).slice(0, maxIssues)) {
    const title = clean(x?.title).slice(0, 60)
    if (!title) continue
    const kind = KINDS.includes(x.kind) ? x.kind : 'order'
    const n0 = normFix(x.fix), n = n0 && OPS.includes(n0.op) ? n0 : null
    const done = n && corrections.find((c) => sameFix(c, n))
    const fix = n && (done || !wontApply(found, corrections, n)) ? { ...n, label: labelOf(n) } : null
    let id = sha(`${kind}|${title}|${JSON.stringify(n)}`, 8)
    while (issues.some((y) => y.id === id)) id = sha(id, 8)
    const evidence = (Array.isArray(x.evidence) ? x.evidence : []).map((v) => {
      const c = shownCases.find((y) => y.id === clean(v?.case)), s = c?.steps.find((y) => y.i === Number(v?.step))
      return s ? { at: s.when, said: maskPii(clean(v.said)).slice(0, 40) || s.said || s.task } : null
    }).filter(Boolean).slice(0, 3)
    const status = done ? 'accepted' : prev.get(id)?.status === 'dismissed' ? 'dismissed' : 'open'
    issues.push({ id, kind, title, why: maskPii(clean(x.why)).slice(0, 200), evidence, fix, status })
  }
  const steps = (Array.isArray(r?.proposed?.steps) ? r.proposed.steps : []).map((s) => ({ task: word(s?.task), role: word(s?.role) })).filter((s) => s.task)
  const names = new Set(steps.map((s) => s.task))
  const flows = (Array.isArray(r?.proposed?.flows) ? r.proposed.flows : []).map((f) => ({ from: word(f?.from), to: endOf(f?.to) }))
    .filter((f) => names.has(f.from) && (f.to === END || names.has(f.to)) && f.from !== f.to)
  return { summary: maskPii(clean(r?.summary)).slice(0, 300), issues, proposed: { steps, flows } }
}

// ---------- ② 단계 가르기 ----------
// the model's class for each step → kept consistently with the AI candidates: a reason a person must do it keeps it off
// 「AI」, 「걷어냄」 only with who gets the information instead, a pinned step is not dropped
export function shapeClass(x, { human = [], pinned = false } = {}) {
  let cls = CLASSES.includes(x?.class) ? x.class : 'none'
  let why = maskPii(clean(x?.why)).slice(0, 160)
  const instead = maskPii(clean(x?.instead)).slice(0, 80)
  if (cls === 'ai' && human.length) { cls = 'human'; why = `${why} — 사람이 꼭 해야 하는 까닭(${human.join(' · ')})이 있어 사람으로` }
  if (cls === 'drop' && pinned) { cls = 'none'; why = `${why} — 이미 고정된 단계라 걷어내지 않아요` }
  else if (cls === 'drop' && !instead) { cls = 'none'; why = `${why} — 걷어낼 수도 있지만 누가 대신 받는지 알 수 없어 그대로 둬요` }
  else if (cls === 'drop') why = `${why} — 대신 ${instead}`
  return { class: cls, why: why.replace(/^ — /, '') }
}

async function classifySteps(proc, found, cs, review, graph, R) {
  const r = applyCorrections(found, cs)
  const H = ((await skillRules()).candidates || {}).human || {}
  const facts = new Map((await taskFacts()).tasks.map((t) => [t.name, t]))
  const origins = r.tasks.map((t) => r.origin[t.key]).filter(Boolean)
  const cands = new Map((origins.length ? await q(`select task, fit, how, why, human from pro_ai_candidates where tenant_id=$1 and task = any($2)`, [T(), origins]) : []).map((x) => [x.task, x]))
  const gtasks = new Map(graph.tasks.map((t) => [t.key, t]))
  const near = (edges, k, dir) => edges.filter((e) => e[dir === 'prev' ? 'to' : 'from'] === k).sort((a, b) => (b.n || 0) - (a.n || 0)).slice(0, 2).map((e) => shown(e[dir === 'prev' ? 'from' : 'to']))
  const steps = r.tasks.map((t) => ({ name: t.key, role: t.role, n: t.n, origin: r.origin[t.key] || null, prev: near(r.edges, t.key, 'prev'), next: near(r.edges, t.key, 'next') }))
  // the review's 「사실은 있어야 하는 단계」 not in the refined flow yet: classed now, shown once a person adds it
  const flows = review?.proposed?.flows || []
  for (const s of review?.proposed?.steps || []) {
    if (steps.some((x) => x.name === s.task)) continue
    steps.push({ name: s.task, role: s.role, n: 0, origin: null, proposed: true, prev: flows.filter((f) => f.to === s.task).map((f) => f.from).slice(0, 2), next: flows.filter((f) => f.from === s.task).map((f) => shown(f.to)).slice(0, 2) })
  }
  // a reason a person must do it, as the AI candidates settled it (rule + model, candidates.js mergeHuman) — enforced;
  // the rule's word hits alone may only share a word (「강의 계획 공유」), so they go to the model as a hint
  const humanOf = (s) => ((s.origin && cands.get(s.origin)?.human) || []).map((h) => h.key)
  const ruleOf = (s) => humanByRule(facts.get(s.origin) || { name: s.name, said: [], acts: {} }, H).map((h) => h.key)
  const input = {
    process: { name: proc.name, summary: review?.summary || '' },
    human_kinds: (H.kinds || []).map((k) => ({ key: k.key, name: k.name, why: k.why })),
    steps: steps.map((s, i) => {
      const c = s.origin && cands.get(s.origin)
      return { i, name: s.name, role: s.role, n: s.n, prev: s.prev, next: s.next, ...(c ? { ai: { fit: c.fit, how: c.how, why: c.why, human: (c.human || []).map((h) => h.key) } } : {}),
        human_rule: c ? humanOf(s) : ruleOf(s), ...(s.origin && gtasks.get(s.origin)?.pinned ? { pinned: true } : {}), ...(s.proposed ? { proposed: true } : {}) }
    }),
  }
  const { r: out, model } = await judge(await prompt('classify-steps'), JSON.stringify(input), { ...R, timeoutMs: R.classifyTimeoutMs || R.timeoutMs, prompt: await promptTag('classify-steps') })
  const classes = {}
  for (const x of Array.isArray(out?.items) ? out.items : []) {
    const s = steps[Number(x?.i)]
    if (!s) continue
    classes[s.name] = shapeClass(x, { human: humanOf(s), pinned: !!(s.origin && gtasks.get(s.origin)?.pinned) })
  }
  return { classes, model }
}

// a person's decisions stay over a re-run; the AI's suggestion is kept beside them
export function mergeClasses(have = {}, made = {}) {
  const out = {}
  for (const [k, c] of Object.entries(have || {})) if (c?.decided) out[k] = c
  for (const [k, c] of Object.entries(made)) {
    const ai = { class: c.class, why: c.why }
    out[k] = out[k]?.decided ? { ...out[k], ai } : { class: c.class, why: c.why, by: 'ai', decided: false, ai, ...(have?.[k]?.pinned_here ? { pinned_here: true } : {}) }
  }
  return out
}

// the job's work (service.js startRefine): ① the review, kept as soon as it is made, then ② the classes
export async function runReview(me, procKey, { say = async () => {} } = {}) {
  const R = (await skillRules()).refine || {}
  const version = await versionOf(R)
  const { proc, found, graph } = await foundOf(procKey)
  const cs = await correctionsOf(procKey)
  await say(`「${proc.name}」의 일 ${found.tasks.length}개 · 넘어감 ${found.edges.length}개와 실제 건을 모아요.`)
  const { input, cases, shownCases } = await reviewInput(proc, found, cs, R)
  await say(`실제 건 ${cases.length}개의 순서로 지도를 점검해요 — 몇 분 걸릴 수 있어요.`)
  const { r, model } = await judge(await prompt('review-sequence'), JSON.stringify(input), { ...R, prompt: await promptTag('review-sequence') })
  const before = (await rowOf(procKey))?.review || null
  const review = shapeReview(r, { found, corrections: cs, shownCases, before, maxIssues: R.maxIssues || 6 })
  const hash = sha(JSON.stringify([found.tasks.map((t) => [t.key, t.n]), found.edges.map((e) => [e.from, e.to, e.n]), cases.map((c) => c.id)]))
  await q(`insert into pro_refine_reviews (tenant_id, proc_key, review, model, version, facts_hash) values ($1,$2,$3,$4,$5,$6)
           on conflict (tenant_id, proc_key) do update set review=excluded.review, model=excluded.model, version=excluded.version, facts_hash=excluded.facts_hash, made_at=now()`,
  [T(), procKey, JSON.stringify(review), model, version, hash])
  const count = (k) => review.issues.filter((x) => x.kind === k).length
  const KO = { order: '순서', mixed: '섞인 일', artifact: '기록 탓', missing: '빠진 단계' }
  await say(review.issues.length ? `고칠 곳 ${review.issues.length}개를 찾았어요 — ${KINDS.filter(count).map((k) => `${KO[k]} ${count(k)}`).join(' · ')}.` : '순서에서 고칠 곳은 찾지 못했어요.')
  if (review.proposed.steps.length) await say(`사실은 이렇게 흐를 거예요: ${review.proposed.steps.map((s) => s.task).join(' → ')}`)
  // the AI's class for each step — a suggestion on the ways into it (edge settings, edgecond.js); a person decides on the edge
  await say('단계마다 관문 · 사람이 꼭 · AI · 걷어냄 제안을 만들어요.')
  let classed = 0, classModel = ''
  try {
    const { classes, model: m } = await classifySteps(proc, found, cs, review, graph, R)
    const { procGraph } = await import('./run.js')
    const ways = await (await import('./edgecond.js')).putAiClasses(procKey, await procGraph(procKey), classes)
    classed = Object.keys(classes).length; classModel = m
    const n = (c) => Object.values(classes).filter((x) => x.class === c).length
    await say(`단계 ${classed}개에 제안을 남겼어요 — 관문 ${n('gate')} · 사람이 꼭 ${n('human')} · AI ${n('ai')} · 걷어냄 ${n('drop')} · 해야 함 ${n('skipped')}. 사건 보기에서 간선을 눌러 정해요(바뀐 간선 ${ways}개).`)
  } catch (e) {
    console.warn('[ontology] refine classes', e.message)
    await say('단계 분류 제안은 이번에 만들지 못했어요 — 다시 점검하면 다시 해요.')
  }
  return { proc: procKey, issues: review.issues.length, cases: cases.length, classes: classed, model, classModel }
}

// ---------- a person's decisions ----------
const subject = (proc, text) => `다듬기 「${proc.name}」: ${text}`
async function saveIssues(procKey, issues) {
  await q(`update pro_refine_reviews set review = jsonb_set(review, '{issues}', $3::jsonb) where tenant_id=$1 and proc_key=$2`, [T(), procKey, JSON.stringify(issues)])
}
// at: the row's time when the caller stamps the graph with the same one (editmap.js — a re-import's 「새 프로세스」 row), else the database's now
// run: the query function (editmap.js proposeNew passes its lock's — the row is written in that transaction)
export async function insertCorrection(me, procKey, { op, args, why, source, issueId = null, batch = null, opinionId = null, at = null }, run = q) {
  const [c] = await run(`insert into pro_corrections (tenant_id, proc_key, op, args, why, source, issue_id, by_user, batch, opinion_id, at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, coalesce($11::timestamptz, now())) returning id::text as id`,
    [T(), procKey, op, JSON.stringify(args), clean(why).slice(0, 300), source, issueId, me.email || String(me.id), batch, opinionId, at])
  return c.id
}

// 제안대로 고침(accept: the issue's fix becomes a correction, source ai) · 그대로 둠(dismiss: and a fix taken before is taken back)
export async function decideIssue(me, procKey, issueId, { action } = {}) {
  if (!['accept', 'dismiss'].includes(action)) throw err(400, 'action 은 accept 나 dismiss 예요.')
  const { proc, found } = await foundOf(procKey)
  const row = await rowOf(procKey)
  const issues = row?.review?.issues || []
  const issue = issues.find((x) => x.id === issueId)
  if (!issue) throw err(404, '그 제안을 찾지 못했어요.')
  if (action === 'accept' && issue.status !== 'accepted' && issue.fix) {
    const cs = await correctionsOf(procKey)
    const why = wontApply(found, cs, issue.fix)
    if (why) throw err(409, `지금 흐름에는 적용할 수 없어요 — ${why}`)
    await insertCorrection(me, procKey, { op: issue.fix.op, args: issue.fix.args, why: issue.why || issue.title, source: 'ai', issueId })
  }
  if (action === 'dismiss') await q(`delete from pro_corrections where tenant_id=$1 and proc_key=$2 and issue_id=$3`, [T(), procKey, issueId])
  const status = action === 'accept' ? 'accepted' : 'dismissed'
  await saveIssues(procKey, issues.map((x) => (x.id === issueId ? { ...x, status } : x)))
  await ledger(me, 'ontology.refine', subject(proc, `${action === 'accept' ? '제안대로 고침' : '그대로 둠'} — ${issue.title}`),
    { proc: procKey, action, issue: issueId, kind: issue.kind, fix: issue.fix ? { op: issue.fix.op, args: issue.fix.args } : null })
  return refineView(me, procKey)
}

// 내가 고침: one correction on top of the others (refused when it would not apply)
export async function addCorrection(me, procKey, { op, args, why = '' } = {}) {
  const fix = normFix({ op, args })
  if (!fix || !EDIT_OPS.includes(fix.op)) throw err(400, `op 는 ${EDIT_OPS.join(' · ')} 중 하나이고, 그에 맞는 args 가 있어야 해요.`)
  const { proc, found } = await foundOf(procKey)
  const cs = await correctionsOf(procKey)
  const no = wontApply(found, cs, fix)
  if (no) throw err(409, no)
  const id = await insertCorrection(me, procKey, { ...fix, why, source: 'person' })
  await ledger(me, 'ontology.refine', subject(proc, labelOf(fix)), { proc: procKey, action: 'correct', id, op: fix.op, args: fix.args, why: clean(why).slice(0, 300) })
  return refineView(me, procKey)
}

// 되돌리기: the correction goes (the flow is found + the rest again); an issue it came from is open again
export async function removeCorrection(me, procKey, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) throw err(404, '그 고친 기록을 찾지 못했어요.')
  const { proc } = await foundOf(procKey)
  const [row] = await q(`select op, args from pro_corrections where tenant_id=$1 and proc_key=$2 and id=$3`, [T(), procKey, id])
  if (!row) throw err(404, '그 고친 기록을 찾지 못했어요.')
  // a process made by words is removed as a whole (editmap.js removeSaid); a change kept in its own table is put back there first
  if (row.op === 'new_process') throw err(409, '이 프로세스를 만든 기록이에요 — 프로세스를 지우려면 지도에서 「이 프로세스 지우기」를 눌러 주세요.')
  if (SIDE_OPS.includes(row.op)) await (await import('./editmap.js')).undoSide(me, procKey, row)
  const [c] = await q(`delete from pro_corrections where tenant_id=$1 and proc_key=$2 and id=$3 returning op, args, issue_id`, [T(), procKey, id])
  if (!c) throw err(404, '그 고친 기록을 찾지 못했어요.')
  if (c.issue_id) {
    const issues = (await rowOf(procKey))?.review?.issues || []
    if (issues.some((x) => x.id === c.issue_id)) await saveIssues(procKey, issues.map((x) => (x.id === c.issue_id ? { ...x, status: 'open' } : x)))
  }
  await ledger(me, 'ontology.refine', subject(proc, `되돌림 — ${labelOf(c)}`), { proc: procKey, action: 'undo', id, op: c.op, args: c.args, issue: c.issue_id || null })
  return refineView(me, procKey)
}

// (분류 확정은 간선 설정으로 옮겼다 — edgecond.js setEdgeCondition, edge-step-condition)

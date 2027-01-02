// 목표 보드를 말로 고치기 — 「2단계 마일스톤을 검증까지로 옮겨 줘」를 연산(op)의 목록으로 바꾼다 (change goals-board, tasks 4.4).
//   · 저장하지 않는다. 답은 연산과 한마디뿐이고, 화면이 미리 보인 뒤 사람이 저장하면 그때 POST …/board/ops 로 간다(권한과 판 번호는 거기서 또 본다).
//   · 무엇을 가리키는지는 모델이 고른다. 코드는 모델에게 준 번호(c1 · m1 · i1 · p1)를 진짜 id 로 되돌리고, server/shared/boardOps.js 로 되는 것인지만 본다.
//   · 분명하지 않으면 묻는다(asks). 묻는 답에는 연산이 없다: 알아들은 데까지만 고치면 무엇이 빠졌는지 사람이 모른다.
//   · 물을 때 고를 답은 모델이 줄 · 단계 · 항목의 번호로 가리키고, 사람이 읽을 이름은 여기서 보드의 것으로 만든다(labelOf). 모델에게 준 번호가 화면에 나가지 않는다.
//   · 정하기 전의 초안이나 아직 저장하지 않은 연산(ops)을 함께 받으면 그것을 얹은 보드에서 판단한다. 받은 연산도 저장할 때와 같이 확인한다(projectBoard.js withOps).
//   · 이루었다는 확인 · 목표 · 마일스톤의 날짜에는 연산이 없다. 그런 말에는 어디서 하는지만 답한다. 모델이 근거(from · found)나 by 를 적을 자리도 없다.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { chatJson } from './llm.js'
import { forProject } from './usage.js'
import { L, isEn } from './lang.js'
import * as B from './projectBoard.js'
import { goalsSkill, promptOf } from './projectGoals.js'
import { countCall } from './projectCalls.js'
import { codeOf } from './projectGoalJobs.js'
import { applyOps, diffOf, wordOf, findCheck, BoardError, OPS } from '../shared/boardOps.js'

// (a company's skill may set its own under rules.say)
export const SAY = { chars: 1000, tokens: 8000, timeoutMs: 40000, asks: 3, options: 6 }
const SAY_LIMIT = { kinds: ['say'], person: { n: 30, minutes: 60 } }
const FIELDS = ['text', 'title', 'about', 'initiative', 'assignee', 'lead', 'starts', 'due', 'before']
const arr = (x) => (Array.isArray(x) ? x : [])
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const fail = (status, message, code, more = {}) => Object.assign(new Error(message), { status, code, ...more })

const orNull = (x) => ({ ...x, type: [x.type, 'null'] })
const obj = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties })
const str = { type: 'string' }
export const SCHEMA = { name: 'board_change', schema: obj({
  ops: { type: 'array', items: obj({ op: { type: 'string', enum: OPS.filter((o) => o !== 'add_wire') }, item: orNull(str), wire: orNull(str), level: orNull({ type: 'integer' }),
    fields: { type: 'array', items: obj({ name: { type: 'string', enum: FIELDS }, value: orNull(str) }) } }) },
  asks: { type: 'array', items: obj({ text: str, options: { type: 'array', items: obj({ text: str, wire: orNull(str), level: orNull({ type: 'integer' }), item: orNull(str) }) } }) },
  note: str }) }

// ---------- the board, as the model reads it ----------
// → { text, refs: the short number in it → { kind, id } }. What people wrote is quoted (JSON), so that it cannot pass for a line of ours
export function material(board, { owner = false, today = board.today, en = isEn() } = {}) {
  const refs = new Map(), short = new Map(), add = (ref, kind, id) => { refs.set(ref, { kind, id }); short.set(`${kind}:${id}`, ref); return ref }
  const t = JSON.stringify
  board.people.forEach((p, n) => add(`p${n + 1}`, 'person', p.id))
  board.initiatives.forEach((x, n) => add(`i${n + 1}`, 'initiative', x.id))
  const ms = [...board.milestones].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  ms.forEach((m, n) => add(`m${n + 1}`, 'milestone', m.id))
  let k = 0
  board.wires.forEach((w, n) => add(`w${n + 1}`, 'wire', w.id))
  const who = (x) => (x ? ` ${en ? 'assignee' : '담당'} ${short.get(`person:${x.userId}`) || t(x.text)}` : '')
  const days = (x) => (x.starts || x.due ? ` ${x.starts || ''}~${x.due || ''}` : '')
  const out = [], head = (ko, eng) => out.push(`${out.length ? '\n' : ''}## ${en ? eng : ko}`)
  head('오늘', 'Today')
  out.push(`${today} (${new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${today}T00:00:00Z`))})`)
  head('말한 사람', 'Who is speaking')
  out.push(owner ? (en ? 'the project owner' : '프로젝트 주인') : (en ? 'keeps the plan for the owner: may not rename rows' : '계획 관리를 맡은 사람 — 줄 이름은 바꿀 수 없음'))
  head('함께하는 사람', 'People')
  board.people.forEach((p, n) => out.push(`p${n + 1} ${t(p.name)}`))
  head('과제', 'Initiatives')
  board.initiatives.forEach((x, n) => out.push(`i${n + 1} ${t(x.title)}${x.about ? ` — ${t(x.about)}` : ''}${who(x.lead)}${days(x)}`))
  if (!board.initiatives.length) out.push('-')
  head('마일스톤 (날짜 순서. 화살표는 그때까지 이르러야 하는 줄의 단계)', 'Milestones (by date; the arrow is the level each row must reach by then)')
  for (const m of ms) out.push(`${short.get(`milestone:${m.id}`)} ${t(m.title)} ${m.date}${m.end ? `~${m.end}` : ''} : ${Object.entries(board.targets[m.id] || {}).map(([w, n]) => `${short.get(`wire:${w}`)}→${n}`).join(', ') || '-'}`)
  if (!ms.length) out.push('-')
  head('줄 · 단계 · 확인할 것', 'Rows, levels and checkpoints')
  for (const w of board.wires) {
    out.push(`### ${short.get(`wire:${w.id}`)} ${t(w.title)}${w.frame && w.frame !== w.title ? ` (${t(w.frame)})` : ''} — ${en ? 'now at level' : '지금'} ${w.level}${en ? '' : '단계'}`)
    for (const l of w.levels) {
      out.push(`${l.n} ${t(l.name)}${l.about ? ` — ${t(l.about)}` : ''}${Object.entries(l.abouts || {}).map(([i, x]) => ` · ${short.get(`initiative:${i}`)}: ${t(x)}`).join('')}`)
      for (const c of l.checks) out.push(`  ${add(`c${k += 1}`, 'check', c.id)} ${t(c.text)}${c.initiative ? ` ${short.get(`initiative:${c.initiative}`)}` : ''}${c.state === 'done' ? (en ? ' confirmed' : ' 확인됨') : ''}${who(c.assignee)}${days(c)}`)
    }
  }
  return { text: out.join('\n'), refs }
}

// ---------- the model's answer → ops ----------
const MISSING = { check: 'no_check', initiative: 'no_initiative', milestone: 'no_milestone', wire: 'no_wire', person: 'bad_person' }
export function toOps(list, refs, tag = crypto.randomBytes(3).toString('hex')) {
  const made = (x) => (/^n\d{1,3}$/.test(String(x ?? '')) ? `new:s${tag}-${String(x).slice(1)}` : null)
  const at = (kind, x) => { const r = refs.get(String(x ?? '').trim()); if (r?.kind !== kind) throw new BoardError(MISSING[kind]); return r.id }
  // (an initiative or a checkpoint this very answer makes is called by its n…)
  const one = (kind, x) => made(x) || at(kind, x)
  let n = 900
  return arr(list).map((o, i) => {
    try {
      const f = new Map(arr(o?.fields).filter((x) => FIELDS.includes(x?.name)).map((x) => [x.name, x.value ?? null])), out = { op: o?.op }
      const put = (...names) => { for (const k of names) if (f.has(k)) out[k] = f.get(k) }
      const person = (k) => { if (f.has(k)) { const v = f.get(k), r = refs.get(String(v ?? '').trim()); out[k] = v === null ? null : r?.kind === 'person' ? { userId: r.id } : { text: v } } }
      const initiative = () => { if (f.has('initiative')) out.initiative = f.get('initiative') === null ? null : one('initiative', f.get('initiative')) }
      const spot = () => { if (o.wire !== null && o.wire !== undefined) out.wire = at('wire', o.wire); if (Number.isInteger(o.level)) out.level = o.level }
      const before = () => { if (f.get('before')) out.before = one('check', f.get('before')) }
      switch (o?.op) {
        case 'move_check': out.check = one('check', o.item); spot(); initiative(); before(); break
        case 'add_check': out.id = made(o.item) || made(`n${n += 1}`); spot(); put('text', 'starts', 'due'); person('assignee'); initiative(); before(); break
        case 'edit_check': out.check = one('check', o.item); put('text', 'starts', 'due'); person('assignee'); initiative(); break
        case 'remove_check': out.check = one('check', o.item); break
        case 'describe_level':
          spot(); initiative()
          if (!f.has('about') && !f.has('text')) throw new BoardError('bad_op')
          out.about = f.has('about') ? f.get('about') : f.get('text'); break
        case 'set_target': out.milestone = at('milestone', o.item); out.wire = at('wire', o.wire); out.level = Number.isInteger(o.level) ? o.level : null; break
        case 'add_initiative': out.id = made(o.item) || made(`n${n += 1}`); put('title', 'about', 'starts', 'due'); person('lead'); break
        case 'edit_initiative': out.initiative = one('initiative', o.item); put('title', 'about', 'starts', 'due'); person('lead'); break
        case 'remove_initiative': out.initiative = one('initiative', o.item); break
        case 'rename_wire': out.wire = at('wire', o.wire); if (!f.has('title')) throw new BoardError('bad_op'); put('title'); break
        default: throw new BoardError('bad_op')
      }
      return out
    } catch (e) { if (e instanceof BoardError) e.at = i; throw e }
  })
}

// ---------- the answers to choose from, as the person reads them ----------
// o: { text, wire, level, item } — what it points at is named as the board names it; its own words stand only where it points at nothing on the board
export function labelOf(o, board, refs, en = isEn()) {
  if (typeof o === 'string') return clean(o, 80)
  const at = (x) => refs.get(String(x ?? '').trim()), q = (x) => (en ? `“${x}”` : `「${x}」`)
  const r = at(o?.item), w = at(o?.wire)?.kind === 'wire' ? board.wires.find((x) => x.id === at(o.wire).id) : r?.kind === 'wire' ? board.wires.find((x) => x.id === r.id) : null
  const l = w?.levels.find((x) => x.n === o?.level)
  const name = { check: () => findCheck(board, r.id)?.check.text, initiative: () => board.initiatives.find((x) => x.id === r.id)?.title, milestone: () => board.milestones.find((x) => x.id === r.id)?.title, person: () => board.people.find((x) => x.id === r.id)?.name }[r?.kind]?.()
  const parts = [name && q(name), w && `${q(w.title)}${l ? (en ? ` level ${l.n} (${l.name})` : ` ${l.n}단계(${l.name})`) : ''}`].filter(Boolean)
  return parts.length ? parts.join(' · ') : clean(o?.text, 80)
}

// What a sentence means on this board → { ops, note, asks? }. Reads and writes nothing; what cannot be done is said, not half done
export async function plan({ board, text, sk, call, owner = false, today = board.today }) {
  const R = { ...SAY, ...(isObj(sk.rules.say) ? sk.rules.say : {}) }, { text: about, refs } = material(board, { owner, today })
  const ask = async () => {
    const x = await call(promptOf(sk, 'board-say'), `${about}\n\n## ${L('사람이 한 말', 'What the person said')}\n${text}`,
      { model: sk.rules.model || config.llm.frontModel, temperature: 0, maxTokens: R.tokens, effort: 'low', timeoutMs: R.timeoutMs, schema: SCHEMA })
    if (!isObj(x) || !Array.isArray(x.ops)) throw Object.assign(new Error('the model gave no usable answer'), { llm: 'unread' })
    return x
  }
  // (an answer that cannot be read is asked for again, a set number of times — as the goals' other direct calls: parts.unread)
  let j
  for (let left = sk.rules.parts?.unread ?? 2; !j; left--) try { j = await ask() } catch (e) { if (e.llm !== 'unread' || left <= 0) throw e }
  const note = clean(j.note, 300)
  const asks = arr(j.asks).map((a) => ({ text: clean(a?.text, 200), options: [...new Set(arr(a?.options).map((x) => labelOf(x, board, refs)).filter(Boolean))].slice(0, R.options) })).filter((a) => a.text).slice(0, R.asks)
  if (asks.length) return { ops: [], note, asks }
  if (!j.ops.length) return { ops: [], note: note || L('보드에서 바꿀 것을 찾지 못했어요. 무엇을 어떻게 바꿀지 조금 더 적어 주세요.', "I couldn't find what to change on the board. Say a little more about what to change, and how.") }
  try {
    const ops = toOps(j.ops, refs), done = applyOps(board, ops, { owner })
    if (!diffOf(board, done.board, done.touched)) return { ops: [], note: L('이미 그렇게 되어 있어요.', 'It is already like that.') }
    return { ops, note }
  } catch (e) {
    if (!(e instanceof BoardError)) throw e
    const why = wordOf(e.code, isEn())
    return { ops: [], note: L(`말씀하신 대로 바꾸지 못했어요. ${why}`, `That couldn't be done. ${why}`), code: e.code }
  }
}

// POST /threads/:id/board/say {text, rev, ops?} → { ops, note, asks? }. ops: the changes on the person's screen that are not saved — a draft's, before the
// goals are set (none on a board nothing was written on yet, and no rev), or their own. What comes back goes after them
export async function say(user, threadId, { text, rev, ops } = {}, { call = forProject(threadId, chatJson) } = {}) {
  const now = await B.readFor(user.id, threadId), draft = now.empty && Array.isArray(ops) && (ops.length > 0 || !rev)
  if (!(now.empty ? now.canEdit : now.canPlan)) throw fail(403, L('프로젝트 주인이나 계획 관리를 맡은 사람만 고칠 수 있어요.', "Only the project's owner, or someone the owner gave the plan to, can change this."), 'not_planner')
  const sk = await goalsSkill(), max = sk.rules.say?.chars || SAY.chars, words = String(text ?? '').trim()
  if (!words) throw fail(400, L('무엇을 바꿀지 적어 주세요.', 'Write what to change.'), 'no_text')
  if (words.length > max) throw fail(400, L(`한 번에 ${max}자까지 적을 수 있어요. 나눠서 적어 주세요.`, `Up to ${max} characters at a time. Write it in parts.`), 'too_long')
  if (now.empty && !draft) throw fail(409, L('먼저 목표를 정해 주세요.', 'Set the goals first.'), 'not_set')
  if (!draft && String(rev || '') !== String(now.rev)) throw fail(409, L('그사이 목표가 바뀌었어요. 다시 불러올게요.', 'The goals changed meanwhile. Loading them again.'), 'stale')
  const board = await B.withOps(user.id, threadId, now, ops)
  // (a company's own copy of the skill may be from before this had a limit of its own)
  const limits = sk.rules.limits?.say ? sk.rules.limits : { ...sk.rules.limits, say: SAY_LIMIT }
  await countCall({ userId: user.id, group: 'say', kind: 'say', limits })
  try {
    const { code, ...r } = await plan({ board, text: words, sk, call, owner: board.canEdit })
    if (code) console.log(`[board] say refused: ${code}`)
    return r
  } catch (e) {
    const why = codeOf(e)
    console.warn(`[board] say failed ${why}: ${String(e.message).slice(0, 120)}`)
    if (why === 'server') throw e
    // (503: the gateway puts its own page in place of a 502)
    throw why === 'cut' ? fail(400, L('한 번에 바꿀 것이 너무 많아요. 나눠서 말해 주세요.', 'That is too much at once. Say it in parts.'), 'cut')
      : fail(503, L('지금은 말을 알아듣지 못했어요. 잠시 뒤 다시 해 주세요.', "I couldn't work that out just now. Try again in a moment."), 'model')
  }
}

// 프로세스 보드 — the rules without a database (change process-kanban-sales-example, design.md §3 · §8 · §9): the one place the board's
// vocabulary (event kinds and states, stage kinds, field types — sql/095's CHECKs are the same lists, test/boards-rules.test.js compares them),
// what a board's JSON may hold, the request form's checks, who may do what, which moves the server refuses and who hears of what.
// A board belongs to one Lite process (process_kind 'map' — a process of the company's process map, 'def' — a registered process definition):
// its stages are drafted from that process's steps (stagesFromSteps) and people change them. Nothing here reads what people wrote for its
// meaning (U1) — a question's meaning is the model's (lib/boards/question.js).
import { L } from '../lang.js'

export const PROCESS_KINDS = ['map', 'def']
export const EVENT_KINDS = ['created', 'moved', 'message', 'question', 'answer', 'approval_request', 'decision', 'assigned', 'edited']
export const ACTOR_KINDS = ['person', 'ai', 'system']
export const EVENT_STATES = ['open', 'answered', 'pending', 'approved', 'rejected', 'withdrawn']
// a stage is open (work on it), won (finished — 완료 · 인도) or lost (stopped — 실패 · 중단; a reason is asked)
export const STAGE_KINDS = ['open', 'won', 'lost']
export const FIELD_TYPES = ['text', 'textarea', 'number', 'select', 'date', 'email']
// who sees a board's cards: its members (and each requester their own) · the whole team; who may send a request: the team · members only
export const VISIBILITY = ['members', 'team']
export const REQUESTERS = ['team', 'members']
// how long a question may wait on the model before it goes to the card's owner (question.js — the next time the card is read)
export const ROUTING_STALE_MS = 2 * 60_000
export const LIMITS = { stages: 12, roles: 8, form: 16, name: 60, hint: 140, option: 60, options: 20, text: 2000, textarea: 8000, body: 4000, guide: 12000, prefix: 12 }

export class BoardError extends Error {
  constructor(status, message, code = null, extra = {}) { super(message); this.status = status; if (code) this.code = code; Object.assign(this, extra) }
}
const bad = (msg, code = 'invalid') => new BoardError(400, msg, code)

const KEY = /^[a-z][a-z0-9_]{0,31}$/
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const text = (v, n) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, n)

// ---------- a board's JSON ----------
// → {stages, roles, form, settings, guide, prefix} checked and trimmed, or a 400 naming what is wrong
export function normalizeBoard({ stages = [], roles = [], form = [], settings = {}, guide = '', prefix = '' } = {}) {
  if (!Array.isArray(roles) || roles.length > LIMITS.roles) throw bad(L(`역할은 ${LIMITS.roles}개까지예요.`, `Up to ${LIMITS.roles} roles.`))
  const R = roles.map((r) => ({ key: String(r?.key || ''), name: str(r?.name, LIMITS.name), hint: str(r?.hint, LIMITS.hint) }))
  const roleKeys = new Set()
  for (const r of R) {
    if (!KEY.test(r.key) || roleKeys.has(r.key)) throw bad(L('역할의 키가 비었거나 겹쳐요.', 'A role key is empty or repeated.'))
    if (!r.name) throw bad(L('이름이 없는 역할이 있어요.', 'A role has no name.'))
    roleKeys.add(r.key)
  }
  if (!Array.isArray(form) || form.length > LIMITS.form) throw bad(L(`신청 양식의 칸은 ${LIMITS.form}개까지예요.`, `Up to ${LIMITS.form} request fields.`))
  const F = form.map(field)
  const fieldKeys = new Set()
  for (const f of F) {
    if (fieldKeys.has(f.key)) throw bad(L('신청 양식의 칸 키가 겹쳐요.', 'A request field key is repeated.'))
    fieldKeys.add(f.key)
  }
  if (!Array.isArray(stages) || !stages.length || stages.length > LIMITS.stages) throw bad(L(`단계는 1개에서 ${LIMITS.stages}개까지예요.`, `A board has 1 to ${LIMITS.stages} stages.`))
  const S = stages.map((s) => {
    const kind = STAGE_KINDS.includes(s?.kind) ? s.kind : 'open'
    const out = { key: String(s?.key || ''), name: str(s?.name, LIMITS.name), hint: str(s?.hint, LIMITS.hint), kind, role: s?.role ? String(s.role) : null }
    if (s?.step) out.step = str(s.step, LIMITS.name) // the process step it was drafted from (shown beside its name)
    if (s?.approval?.role) out.approval = { role: String(s.approval.role) }
    const own = Array.isArray(s?.fields) ? s.fields.map(field) : []
    if (own.length) out.fields = own
    const req = Array.isArray(s?.requires) ? [...new Set(s.requires.map(String))] : []
    if (req.length) out.requires = req
    return out
  })
  const stageKeys = new Set()
  const allFields = new Set([...fieldKeys, ...S.flatMap((s) => (s.fields || []).map((f) => f.key))])
  if (allFields.size !== fieldKeys.size + S.reduce((n, s) => n + (s.fields || []).length, 0)) throw bad(L('단계 칸의 키가 신청 양식이나 다른 단계와 겹쳐요.', 'A stage field key repeats another field.'))
  for (const s of S) {
    if (!KEY.test(s.key) || stageKeys.has(s.key)) throw bad(L('단계의 키가 비었거나 겹쳐요.', 'A stage key is empty or repeated.'))
    if (!s.name) throw bad(L('이름이 없는 단계가 있어요.', 'A stage has no name.'))
    if (s.role && !roleKeys.has(s.role)) throw bad(L(`단계 「${s.name}」의 역할이 보드에 없어요.`, `The role of stage “${s.name}” is not on the board.`))
    if (s.approval && !roleKeys.has(s.approval.role)) throw bad(L(`단계 「${s.name}」의 승인 역할이 보드에 없어요.`, `The approving role of stage “${s.name}” is not on the board.`))
    for (const k of s.requires || []) if (!allFields.has(k)) throw bad(L(`단계 「${s.name}」이 채우라는 칸이 없어요.`, `Stage “${s.name}” requires a field that does not exist.`))
    stageKeys.add(s.key)
  }
  if (!S.some((s) => s.kind === 'open')) throw bad(L('진행하는 단계가 하나는 있어야 해요.', 'At least one stage must be an open one.'))
  const set = {
    visibility: VISIBILITY.includes(settings?.visibility) ? settings.visibility : 'members',
    requesters: REQUESTERS.includes(settings?.requesters) ? settings.requesters : 'team',
    // the card's title from the request: '{company} · {product}' (field keys in braces), else the first text field
    title: str(settings?.title, 120),
  }
  return { stages: S, roles: R, form: F, settings: set, guide: text(guide, LIMITS.guide), prefix: str(prefix, LIMITS.prefix) }
}

function field(f) {
  const key = String(f?.key || '')
  if (!KEY.test(key)) throw bad(L('양식 칸의 키가 올바르지 않아요.', 'A form field key is not valid.'))
  const type = FIELD_TYPES.includes(f?.type) ? f.type : 'text'
  const out = { key, label: str(f?.label, LIMITS.name) || key, type, required: !!f?.required }
  if (f?.hint) out.hint = str(f.hint, LIMITS.hint)
  if (type === 'select') {
    const opts = [...new Set((Array.isArray(f?.options) ? f.options : []).map((o) => str(o, LIMITS.option)).filter(Boolean))].slice(0, LIMITS.options)
    if (!opts.length) throw bad(L(`고르기 칸 「${out.label}」에 보기가 없어요.`, `The choice field “${out.label}” has no options.`))
    out.options = opts
  }
  if (type === 'number' && f?.unit) out.unit = str(f.unit, 12)
  return out
}

// ---------- the request form ----------
// values typed into fields → {values, missing, errors}: each value checked by its field's type (a number is a number, a choice one of its options,
// a date YYYY-MM-DD, an address has an @ and a dot after it — forms, not meanings); only the form's own keys are kept. partial: a patch of some fields
export function checkFields(fields, input = {}, { partial = false } = {}) {
  const values = {}, missing = [], errors = []
  for (const f of fields) {
    const has = Object.prototype.hasOwnProperty.call(input || {}, f.key)
    if (partial && !has) continue
    const raw = input?.[f.key]
    const empty = raw === undefined || raw === null || String(raw).trim() === ''
    if (empty) { if (f.required && !partial) missing.push(f.key); else if (partial && has) values[f.key] = null; continue }
    if (f.type === 'number') {
      const n = Number(String(raw).replace(/,/g, ''))
      if (!Number.isFinite(n)) { errors.push({ key: f.key, error: L('숫자를 넣어 주세요.', 'Enter a number.') }); continue }
      values[f.key] = n
    } else if (f.type === 'select') {
      const v = String(raw).trim()
      if (!f.options.includes(v)) { errors.push({ key: f.key, error: L('보기에서 골라 주세요.', 'Choose one of the options.') }); continue }
      values[f.key] = v
    } else if (f.type === 'date') {
      const v = String(raw).trim()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) { errors.push({ key: f.key, error: L('날짜(YYYY-MM-DD)를 넣어 주세요.', 'Enter a date (YYYY-MM-DD).') }); continue }
      values[f.key] = v
    } else if (f.type === 'email') {
      const v = String(raw).trim().slice(0, 200)
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { errors.push({ key: f.key, error: L('이메일 주소를 넣어 주세요.', 'Enter an email address.') }); continue }
      values[f.key] = v
    } else values[f.key] = f.type === 'textarea' ? text(raw, LIMITS.textarea) : str(raw, LIMITS.text)
  }
  return { values, missing, errors }
}

// the card's title: the board's title pattern with the request's values, else its first filled text field
export function titleOf(board, values = {}) {
  const pat = board.settings?.title || ''
  if (pat) {
    const t = pat.replace(/\{([a-z][a-z0-9_]*)\}/g, (_, k) => (values[k] == null ? '' : String(values[k]))).replace(/\s*·\s*$/, '').replace(/^\s*·\s*/, '').trim()
    if (t) return t.slice(0, 160)
  }
  const f = (board.form || []).find((x) => ['text', 'textarea', 'select'].includes(x.type) && values[x.key])
  return f ? String(values[f.key]).split('\n')[0].slice(0, 160) : L('새 신청', 'New request')
}

export const stageOf = (board, key) => (board.stages || []).find((s) => s.key === key) || null
export const firstStage = (board) => (board.stages || []).find((s) => s.kind === 'open') || board.stages[0]
export const cardKey = (board, card) => `${board.prefix || 'B'}-${card.no}`
// every field a card can hold: the request form's and each stage's own
export const allFields = (board) => [...(board.form || []), ...(board.stages || []).flatMap((s) => s.fields || [])]

// ---------- who may do what (design §8) ----------
// me: {id, admin, roles: Set of the board's role keys I hold}. A team check (requireMember) comes before any of this.
export function accessOf(board, me) {
  const owner = String(board.owner_id) === String(me.id)
  const manage = !!me.admin || owner
  const member = manage || (me.roles?.size || 0) > 0
  const seeAll = member || board.settings?.visibility === 'team'
  const request = member || board.settings?.requesters !== 'members'
  return { manage, member, seeAll, request, owner, admin: !!me.admin }
}
// a card: everyone who sees the board's cards, and its requester
export const canSeeCard = (acc, card, me) => acc.seeAll || String(card.requester_id) === String(me.id)
// moving a card · asking for approval · changing its fields or owner: the board's managers, the card's owner, and holders of the role of the
// stage it is in or of the stage it goes to
export function canWork(board, card, me, acc, to = null) {
  if (acc.manage) return true
  if (String(card.owner_id || '') === String(me.id)) return true
  const roles = me.roles || new Set()
  const here = stageOf(board, card.stage)?.role
  const there = to ? stageOf(board, to)?.role : null
  return (!!here && roles.has(here)) || (!!there && roles.has(there))
}
// deciding an approval: the approving role's holders, or a company administrator (the board's owner decides only when they hold the role) —
// never the one who asked for it (네 눈 원칙, design D18): requestedBy, when given, is that person
export const canDecide = (board, toStage, me, requestedBy = null) => {
  const role = stageOf(board, toStage)?.approval?.role
  if (requestedBy && String(requestedBy) === String(me.id)) return false
  return !!role && (!!me.admin || (me.roles || new Set()).has(role))
}

// ---------- moving a card (design §3 D2) ----------
// → null when the move may go, else {status, code, message, …}: an unknown stage, the stage it is already in, a lost stage with no reason,
// fields the stage needs that the card does not have, an approval the stage asks for that has not been given
export function moveRefusal(board, card, to, { reason = '', approved = false, values = null } = {}) {
  const target = stageOf(board, to)
  if (!target) return { status: 400, code: 'unknown_stage', message: L('그런 단계가 없어요.', 'There is no such stage.') }
  if (card.stage === to) return { status: 409, code: 'same_stage', message: L('이미 그 단계에 있어요.', 'The card is already in that stage.') }
  if (target.kind === 'lost' && !String(reason || '').trim()) return { status: 409, code: 'needs_reason', message: L(`「${target.name}」로 옮기려면 까닭을 적어 주세요.`, `Say why to move it to “${target.name}”.`) }
  const have = { ...(card.fields || {}), ...(values || {}) }
  const missing = (target.requires || []).filter((k) => have[k] == null || String(have[k]).trim() === '')
  if (missing.length) {
    const fs = allFields(board).filter((f) => missing.includes(f.key))
    return { status: 409, code: 'needs_fields', message: L(`「${target.name}」로 옮기려면 ${fs.map((f) => f.label).join(', ')}을(를) 채워 주세요.`, `Fill in ${fs.map((f) => f.label).join(', ')} to move it to “${target.name}”.`), fields: fs }
  }
  if (target.approval && !approved) return { status: 409, code: 'needs_approval', message: L(`「${target.name}」로 옮기려면 승인이 있어야 해요.`, `Moving it to “${target.name}” needs an approval.`), role: target.approval.role }
  return null
}

// ---------- who gets the new card (design §3 D3) ----------
// candidates: [{id, open, added_at}] — the people holding the first stage's role; the one with the fewest open cards, then the earliest added
export function pickOwner(candidates = []) {
  const list = [...candidates].sort((a, b) => (a.open - b.open) || (new Date(a.added_at) - new Date(b.added_at)) || String(a.id).localeCompare(String(b.id)))
  return list[0]?.id || null
}

// ---------- who hears of what (design §9) ----------
// ctx: {actor, owner, requester, talkers: [ids who wrote on the card], stageHolders: [ids holding the new stage's role], to: [explicit ids]}
// → ids, the actor left out, each once
export function recipients(kind, ctx = {}) {
  const ids = []
  const add = (...xs) => { for (const x of xs.flat()) if (x) ids.push(String(x)) }
  if (kind === 'created') add(ctx.owner || ctx.stageHolders || [])
  else if (kind === 'moved') add(ctx.owner, ctx.requester, ctx.talkers || [], ctx.stageHolders || [])
  else if (kind === 'message') add(ctx.owner, ctx.requester, ctx.talkers || [])
  else add(ctx.to || [])
  return [...new Set(ids)].filter((x) => x !== String(ctx.actor || ''))
}

// ---------- drafting a board from its process (design §3 D1 · 보강 12-20) ----------
// steps: the process's steps in their usual order, [{name, role}] (a map process's main path, a definition's human · agent activities).
// → {stages, roles}: one open stage per step (its name, the step it came from, its role), then 「완료」(won) and 「중단」(lost); one role per
// distinct role name the steps carry. People change all of it before (and after) the board is made.
export function stagesFromSteps(steps = []) {
  const roles = []
  const roleKeyOf = new Map()
  const uniq = []
  for (const s of steps) {
    const name = str(s?.name, LIMITS.name)
    if (!name || uniq.some((x) => x.name === name)) continue
    uniq.push({ name, role: str(s?.role, LIMITS.name) })
  }
  for (const s of uniq) if (s.role && !roleKeyOf.has(s.role) && roles.length < LIMITS.roles) { const k = `r${roles.length + 1}`; roleKeyOf.set(s.role, k); roles.push({ key: k, name: s.role, hint: '' }) }
  const open = uniq.slice(0, LIMITS.stages - 2).map((s, i) => ({ key: `s${i + 1}`, name: s.name, hint: '', kind: 'open', role: roleKeyOf.get(s.role) || null, step: s.name }))
  if (!open.length) open.push({ key: 's1', name: L('접수', 'Received'), hint: '', kind: 'open', role: null })
  return {
    stages: [...open, { key: 'done', name: L('완료', 'Done'), hint: '', kind: 'won', role: null }, { key: 'stopped', name: L('중단', 'Stopped'), hint: '', kind: 'lost', role: null }],
    roles,
  }
}
// the request form a board starts with when nothing else is chosen: a title and what is asked
export const defaultForm = () => [
  { key: 'title', label: L('제목', 'Title'), type: 'text', required: true },
  { key: 'detail', label: L('내용', 'Details'), type: 'textarea', required: false },
]

// ---------- a template in the screen's language ----------
// a template's words are {ko, en}; everything else as it is
export function localize(x, lang = 'ko') {
  if (Array.isArray(x)) return x.map((v) => localize(v, lang))
  if (x && typeof x === 'object') {
    const keys = Object.keys(x)
    if (keys.length && keys.every((k) => k === 'ko' || k === 'en')) return x[lang] ?? x.ko
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, localize(v, lang)]))
  }
  return x
}

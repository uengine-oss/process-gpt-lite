// 프로젝트 계획 — 프로젝트의 목적과 약속을 그 방의 모든 대화가 먼저 읽는다 (설계 turnplan §4 「Project memory」 · §6 P2). 화면 이름은 「프로젝트 원칙」
// (2026-12-04 녹화: 「산출물이라고 표현하기 보다는 프로젝트 원칙? 이런식으로」 — 산출물이 아니다): 사람이 보는 말(칩 · 바뀐 기록 · 오류)은 「원칙」,
// 모델이 읽는 머리는 「[프로젝트 원칙(계획)]」(PLAN_HEAD — 프롬프트 · 스킬 project-plan 이 말하는 「계획」과 같은 것이라는 표시, 사람에게는
// 「프로젝트 원칙」이라 부른다). 옛 머리 「[프로젝트 계획]」을 단 메시지도 남아 있다(src/components/LocalConversation.vue 는 둘 다 읽는다).
// 2026-11-27 녹화(운영, 프로젝트 「링크 슬라이드 팟캐스트」): 「이게 뭔가 해당 프로젝트에 공통적인 미션으로 초반에 넣어 놨기 때문에 … 이 프로젝트의 방향이
// 목적이 이렇다 라고 하는 것을 … 클로드MD처럼 뭔가 마스터 플랜 같은 이런게 있어야 되겠죠」. 그 방에서는 작업에 준 세부 지시(어느 사이트의 글은
// 내 계정으로 인쇄해 PDF 로 넣으라는 말)가 방의 규칙(원래 미션)을 덮어썼고, 링크만 보낸 다음 턴은 그 미션을 몰랐고, 목적을 다시 말한 「앞으로 …」는
// 후행 습관으로 갔다. (판단 코드라 사이트 · 서비스 이름은 여기 쓰지 않는다 — 그 지식은 스킬 모듈에만)
//
// 계획의 원본은 테이블이다(change project-goals-alignment — pro_projects · pro_project_principles · pro_project_tools, 행과 이 꼴 사이는
// lib/projectNoteStore.js). 바뀐 기록은 pro_project_changes(subject principles), 계획의 판(id)은 가장 새 기록의 id 다. 읽는 꼴은 그대로다:
//   { v: 1, intent, intentPinned?, deliverables: [{text, pinned?}], tools: [{name, kind, ref, how, pinned?}], constraints: [{text, pinned?}],
//     decisions: [{text, pinned?}], habits: [{text, site?, how?, by?, at?, task?, pinned?}], habitsOff: [{text, site?}],
//     upTo: <이 계획이 읽은 마지막 메시지 id>, updatedAt, editedBy: 'person'|'assistant' }
// 브라우저 습관(habits — 2026-12-04 M-1204-12): 사람이 이 프로젝트의 브라우저 작업에서 한 번 보여 준 것 — 카드에서 승인한 동작, 「직접 제어」로
// 직접 한 단계 — 을 앞단 모델이 사이트 · 상황을 붙인 한 줄로 쓴 것(lib/browserHabits.js, addHabit). 다음 작업부터 그 줄이 그 상황을 덮는다
// (lib/browser.js 의도 판정의 by_habit — 그 사이트의 습관만). 계획을 고치는 모델(처음 채우기 · 고치기)은 이 목록을 쓰지도 지우지도, 읽지도
// 않는다(그대로 넘긴다) — 사람이 시트에서 고치거나 빼고, 칩의 「되돌리기」로 되돌린다. 습관은 계획의 글(noteText — 다른 프롬프트가 읽는 것)에
// 들어가지 않는다: 브라우저 작업의 의도 판정과 시트에서만 읽힌다(독립 검토 2026-12-04). 사람이 되돌리거나 시트에서 뺀 습관은 habitsOff 에
// 남아(사이트와 함께) 같은 줄을 다시 배우지 않는다 — 사람이 다시 넣으면 거기서 빠진다. 습관은 글과 사이트로 하나다(같은 글도 사이트가 다르면 둘).
// (설계의 문자열 목록 대신 항목마다 {text, pinned} — 사람이 고친 항목만 고정해 모델이 손대지 못하게 하려면 항목에 표시가 있어야 한다)
//   · 처음 채우기(backfill): 계획이 없는 프로젝트의 첫 턴 — 지난 40 메시지 · 하위 대화의 제목과 요지 · 지금 규칙 · 방 이름에서
//   · 고치기(update): 턴이 끝나고 앞단 계획이 「계획에 남길 말」이라고 했거나 5 턴이 지났을 때(목적 · 만들 것 · 쓰는 도구만 — 지킬 것 · 정한 것은
//     그대로: 2026-12-06), 규칙을 정할 때(받아 적기 전에 기다림 — 계획 전체)
//   · 원칙에 넣기(addPrinciple — 2026-12-06): 일하는 에이전트가 그 턴 안에서, 사람이 원칙으로 남기려는 말이라고 판단했을 때 도구로
//     (lib/projectPrinciple.js project_principle_add) — 지킬 것 · 정한 것 한 항목으로(고정)
//   · 계획에 넣기(addFromMessage): 방 판정이 plan 을 고른 말을 에이전트가 아니라 이 방의 브라우저 작업이나 규칙 실행이 받을 때 — 그 일과 나란히
//   · 사람이 고침(editNote, PUT): 고친 항목은 고정. 고치는 사람은 방의 주인뿐(사용자 결정 11-25 「프로젝트 메모 = 주인만」)
// 바뀐 것은 방에 칩으로(「원칙에 넣었어요: … · 되돌리기 · 원칙 보기」), 되돌리기는 그 기록의 앞 계획으로.
// 칩은 기록을 가리키기만 한다(content.projectChange = { changeId } — lib/projectStore.js).
// 바뀐 기록(2026-11-27 사용자: 「중간중간 방향을 개선하거나 수정한 내용 등이 이 파일에 관리되어야 한다」): 바뀔 때마다 그 변경
// (언제 · 누가 · 무엇이 · 어느 메시지에서 · 바뀐 항목)이 남고, 시트의 「바뀐 기록」에서 하나씩 되돌린다(revertChange).
// 계획은 방의 기록과 따로 읽힌다(「뒤로 갈수록 휘발」 — 같은 날 사용자): 대화가 아무리 길어도 턴마다 계획을 읽어 넘기고, 처음 채우기는
// 마지막 40개만이 아니라 방의 처음 메시지와 규칙을 정한 메시지도 읽는다.
// 계획은 배경이고 이번 메시지가 결정한다(설계의 위험 항목). 말의 뜻은 모델이 읽는다 — 질문 · 프롬프트는 스킬 project-plan(skills/project-plan).
// 검토 PR #105: 저장은 다듬지 않은 계획 그대로(1,200자 맞춤은 프롬프트에 넣을 때만), 모델이 빠뜨린 칸은 그대로 두고 한꺼번에 여럿을 지우는 답은
// 받지 않는다, 모델 호출은 쓰기(withProject — 프로젝트의 행을 잡은 한 트랜잭션, 서버가 여럿이어도 하나씩) 밖에서 하고 그 안에서는
// 그사이 바뀌었는지 보고 쓴다(바뀌었으면 모델이 바꾼 것만 얹는다), 실패한 방은
// 10분 동안 다시 묻지 않는다, 지킬 것 · 정한 것은 사람의 말에서만(비서 · 작업 카드 · 웹 페이지 글은 맥락 자료로 표시한다).
import { config } from '../config.js'
import { q } from './supa.js'
import { emit } from './bus.js'
import { L, isEn } from './lang.js'
import { chatJson } from './llm.js'
import { forProject } from './usage.js'
import { emitToRoom } from './store.js'
import * as PS from './projectStore.js'
import * as ST from './projectNoteStore.js'
import { fieldsOf, verified, WHY_MAX } from './habitWhy.js'
import { skillPack, readSkillDir, bundledDir } from './skillPack.js'
import { browserSkills, hostsOf } from './browserSkills.js'
import { signInPlaces, onPlaces } from './signInSteps.js'
import { taskLine } from './turnPlan.js'
import * as DC from './dayCalendar.js'
import { fromSkill } from './modelTrace.js'

export const SKILL = 'project-plan'
export const KINDS = ['browser_skill', 'connector', 'service', 'app', 'agent_skill', 'local_agent']
export const LISTS = { deliverables: [5, 80], constraints: [6, 120], decisions: [6, 120], habits: [6, 120] }
// the lists the plan's model writes (backfill · update) — never the habits: what the person approved or showed is theirs (addHabit)
export const MODEL_LISTS = ['deliverables', 'constraints', 'decisions']
// how a habit came: approved on a task's card · shown by the person's own hand (「직접 제어」)
export const HABIT_HOW = ['approved', 'shown']
// the habits the person took back (undid, or took out in the sheet), kept so that the same line on that site is not learned again — a
// hundred, by their site and words (confirmation review 2026-12-04: with twelve, an old take-back fell out and could be learned again)
export const OFF_MAX = 100
// a habit's site: the exact host it was learned on (lib/browser.js habitHost)
export const SITE_MAX = 100
export const LIMITS = { intent: 200, tools: 8, toolName: 60, how: 120, ref: 80 }
const DEFAULTS = { model: '', timeoutMs: 30000, maxTokens: 2000, backfillWaitMs: 8000, backfillMessages: 40, backfillFirst: 6, backfillTopics: 12, everyTurns: 5,
  sinceMessages: 12, sinceChars: 600, keepRows: 20, textCap: 1200, failMinutes: 10, ruleWaitMs: 8000, dropLimit: 3 }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const same = (a, b) => clean(a, 999).toLowerCase() === clean(b, 999).toLowerCase()

// ---------- the skill (questions, options, prompts — a company may change them) ----------
let bundled = null
const bundledSkill = () => (bundled ||= readSkillDir(bundledDir(SKILL)) || { rules: {}, prompts: {}, version: '-' })
export async function planSkill() {
  const s = await skillPack(SKILL).catch(() => ({ name: SKILL, source: 'bundled', ...bundledSkill() }))
  return { ...s, rules: { ...DEFAULTS, ...(s.rules || {}) } }
}
export const promptOf = (sk, name) => (isEn() && sk.prompts?.[`${name}-en`]) || sk.prompts?.[name] || ''
// the same, for the record of calls (lib/modelTrace.js)
export const tagOf = (sk, name) => fromSkill(sk, isEn() && sk.prompts?.[`${name}-en`] ? `${name}-en` : name)
// a prompt in a given language, the bundled one when a company's copy has none (the agent's tool description — tool.md, 2026-12-06 — came
// after companies copied the skill)
export function planPrompt(sk, name, lang = isEn() ? 'en' : 'ko') {
  const b = bundledSkill().prompts || {}
  const p = sk?.prompts || {}
  return (lang === 'en' && (p[`${name}-en`] || b[`${name}-en`])) || p[name] || b[name] || ''
}
// the room judge's question and option labels in the language of the turn (lib/roomRules.js); the bundled ones when no skill is given.
// Filled key by key from the bundled skill: a company's copy made before an option was added still asks it, in the bundled words, and never
// with an empty label; what the company changed stays theirs. (room.now — the second question of 2026-12-05 — is gone: whether words are a
// principle is the working agent's judgment now, lib/projectPrinciple.js; a company's copy that still has it is not read.)
function textsOf(r = {}, b = {}) {
  const lang = isEn() ? 'en' : 'ko'
  const pick = (x) => x?.[lang] || x?.ko || ''
  const keys = [...new Set([...Object.keys(b.options?.ko || {}), ...Object.keys(r.options?.ko || {})])]
  const options = Object.fromEntries(keys.map((k) => [k, r.options?.[lang]?.[k] || r.options?.ko?.[k] || b.options?.[lang]?.[k] || b.options?.ko?.[k] || '']))
  return { question: pick(r.question) || pick(b.question), options }
}
export function roomTexts(sk = null) {
  const base = bundledSkill().rules?.room || {}
  const r = (sk || bundledSkill()).rules?.room || base
  return textsOf(r, base)
}

// ---------- pure: the note's shape ----------
export const emptyNote = () => ({ v: 1, intent: '', deliverables: [], tools: [], constraints: [], decisions: [], habits: [] })
export const isEmpty = (n) => !n || (!n.intent && !n.deliverables?.length && !n.tools?.length && !n.constraints?.length && !n.decisions?.length && !n.habits?.length)
// the registered names a tool's ref may be: the browser skills (lib/browserSkills.js) and any the caller adds (agent skills …)
export const refSet = (extra = []) => new Set([...browserSkills().map((s) => s.name), ...extra.filter(Boolean)])
// a browser skill's name as people know it (metadata.label in its SKILL.md), else its name
export const skillLabel = (name) => { const s = browserSkills().find((x) => x.name === name); return s ? s.label || s.name : '' }

// over the count: the oldest item that is not pinned goes first (a list is oldest first)
export function cut(list, max) {
  const out = [...list]
  while (out.length > max) {
    const i = out.findIndex((x) => !x.pinned)
    out.splice(i < 0 ? out.length - 1 : i, 1)
  }
  return out
}
// a habit's own fields beside its text: the site it is about (as people name it), how it came, who approved or showed it, when, the task
export function habitMeta(x) {
  if (!x || typeof x !== 'object') return {}
  const at = x.at && !Number.isNaN(Date.parse(x.at)) ? new Date(x.at).toISOString() : ''
  const m = { site: clean(x.site, SITE_MAX), how: HABIT_HOW.includes(x.how) ? x.how : '', by: clean(x.by, 64), at, task: clean(x.task, 64) }
  // (why · how_to_apply · modified: the person's own quoted words or a fixed event — lib/habitWhy.js)
  return { ...Object.fromEntries(Object.entries(m).filter(([, v]) => v)), ...fieldsOf(x) }
}
function items(v, [max, n], { meta = false } = {}) {
  const out = []
  for (const x of Array.isArray(v) ? v : []) {
    const text = clean(typeof x === 'string' ? x : x?.text, n)
    // (a habit is its words and its site: the same words for another site are another habit)
    if (!text || out.some((o) => same(o.text, text) && (!meta || same(o.site || '', clean(x?.site, SITE_MAX))))) continue
    out.push({ text, ...(meta ? habitMeta(x) : {}), ...(x && typeof x === 'object' && x.pinned ? { pinned: true } : {}) })
  }
  return cut(out, max)
}
// the same habit: its words and its site
export const sameHabit = (a, b) => same(a?.text, b?.text) && same(a?.site || '', b?.site || '')
// the habits taken back: [{text, site?}], the newest last
function offItems(v) {
  const out = []
  for (const x of Array.isArray(v) ? v : []) {
    const h = { text: clean(x?.text, LISTS.habits[1]), ...(clean(x?.site, SITE_MAX) ? { site: clean(x?.site, SITE_MAX) } : {}) }
    if (h.text && !out.some((o) => sameHabit(o, h))) out.push(h)
  }
  return out.slice(-OFF_MAX)
}
// After a person's change (an undo, the sheet): the habits that were there and are not now are taken back — kept so they are not learned
// again — and one that is there again (they put it back) is no longer taken back
export function offAfter(prev, next) {
  const gone = (prev?.habits || []).filter((x) => !(next?.habits || []).some((y) => sameHabit(x, y))).map((x) => ({ text: x.text, ...(x.site ? { site: x.site } : {}) }))
  return offItems([...(prev?.habitsOff || []), ...(next?.habitsOff || []), ...gone].filter((x) => !(next?.habits || []).some((y) => sameHabit(x, y))))
}
// any JSON → a note in shape (lengths, counts, kinds; a ref that is not a registered name is blanked — design §4.1)
export function normalize(raw, { refs = null } = {}) {
  const j = raw && typeof raw === 'object' ? raw : {}
  const known = refs || refSet()
  const tools = []
  for (const t of Array.isArray(j.tools) ? j.tools : []) {
    const name = clean(typeof t === 'string' ? t : t?.name, LIMITS.toolName)
    if (!name || tools.some((o) => same(o.name, name))) continue
    const ref0 = clean(t?.ref, LIMITS.ref)
    // (a tool named by a registered skill's own name or label, word for word, is that skill — format, not meaning)
    const byName = browserSkills().find((s) => same(s.name, name) || (s.label && same(s.label, name)))?.name || ''
    const ref = ref0 && known.has(ref0) ? ref0 : byName && known.has(byName) ? byName : ''
    const browser = ref && browserSkills().some((s) => s.name === ref)
    const kind = browser ? 'browser_skill' : KINDS.includes(t?.kind) ? t.kind : 'service'
    tools.push({ name, kind, ref, how: clean(t?.how, LIMITS.how), ...(t && typeof t === 'object' ? fieldsOf(t) : {}), ...(t && typeof t === 'object' && t.pinned ? { pinned: true } : {}) })
  }
  const out = { v: 1, intent: clean(j.intent, LIMITS.intent), ...(j.intentPinned && clean(j.intent, 1) ? { intentPinned: true } : {}),
    deliverables: items(j.deliverables, LISTS.deliverables), tools: cut(tools, LIMITS.tools),
    constraints: items(j.constraints, LISTS.constraints), decisions: items(j.decisions, LISTS.decisions), habits: items(j.habits, LISTS.habits, { meta: true }),
    habitsOff: offItems(j.habitsOff) }
  if (UUID.test(String(j.upTo || ''))) out.upTo = String(j.upTo)
  if (j.updatedAt) out.updatedAt = String(j.updatedAt)
  if (['person', 'assistant'].includes(j.editedBy)) out.editedBy = j.editedBy
  return out
}

// A model's answer, as data: the pinned marks are the person's and never come from a model (review PR #105 #10)
export function fromModel(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null
  const { intentPinned, pinned, ...rest } = j
  for (const k of ['deliverables', 'tools', 'constraints', 'decisions']) {
    if (Array.isArray(rest[k])) rest[k] = rest[k].map((x) => (x && typeof x === 'object' ? (({ pinned: _p, why: _w, how_to_apply: _a, modified: _m, ...r }) => r)(x) : x))
  }
  // (the habits are never a model's: what the person approved or showed — addHabit)
  delete rest.habits
  delete rest.habitsOff
  return rest
}
// a key the model's answer left out is the plan's as it was — an answer with only the purpose does not empty the lists (review PR #105 #3)
// What the plan's model gives for a tool's why · when: the words it quotes — kept only when they are in one of the person's own lines
// (lib/habitWhy.js verified); a sentence it wrote itself is never kept. own: the person's own lines' texts. → the answer with why · how_to_apply on its tools
export function bindQuotes(a, own = []) {
  if (!a || !Array.isArray(a.tools)) return a
  const tools = a.tools.map((t) => {
    if (!t || typeof t !== 'object') return t
    const { said, when, ...r } = t
    const why = verified(said, own)
    const how_to_apply = verified(when, own)
    return { ...r, ...(why ? { why } : {}), ...(how_to_apply ? { how_to_apply } : {}) }
  })
  return { ...a, tools }
}
// A tool as the note had it keeps its why · how_to_apply · modified; a quote that came now replaces them. modified moves only when the tool's
// use (how · ref) changed or a quote came; a new tool is modified now. (the server's, never a model's or a sheet's)
export function carryTools(tools = [], prev = null, now = new Date().toISOString()) {
  return tools.map((t) => {
    const was = (prev?.tools || []).find((u) => same(u.name, t.name))
    const { why: w0, how_to_apply: h0, modified: m0, ...rest } = t
    const why = w0 && !(was && was.why === w0) ? w0 : was?.why || w0 || ''
    const how_to_apply = h0 && !(was && was.how_to_apply === h0) ? h0 : was?.how_to_apply || h0 || ''
    const fresh = !was || !same(was.how, t.how) || was.ref !== t.ref || (w0 && was.why !== w0) || (h0 && was.how_to_apply !== h0)
    const modified = fresh ? now : was.modified || prev?.updatedAt || ''
    return { ...rest, ...(why ? { why: why.slice(0, WHY_MAX) } : {}), ...(how_to_apply ? { how_to_apply: how_to_apply.slice(0, WHY_MAX) } : {}), ...(modified ? { modified } : {}) }
  })
}
export const PLAN_KEYS = ['intent', 'deliverables', 'tools', 'constraints', 'decisions']
export const keepMissing = (j, prev) => (prev ? Object.fromEntries(PLAN_KEYS.map((k) => [k, k in j ? j[k] : prev[k]])) : j)
// how many items a change takes out of the plan, and how many the plan had
// (what the plan's model writes: the habits are not counted — it never changes them)
const countItems = (n) => (n ? (n.intent ? 1 : 0) + n.deliverables.length + n.tools.length + n.constraints.length + n.decisions.length : 0)
const countRemoved = (d) => [...MODEL_LISTS, 'tools'].reduce((s, k) => s + (d?.removed?.[k] || []).length, 0) + (d?.intent && !d.intent.to ? 1 : 0)
// an update that would take many items out at once is not taken (a model rewriting from a short window, or a bad answer): never the way a
// plan shrinks — the person removes, or 「되돌리기」
export const dropsTooMuch = (prev, d, limit = DEFAULTS.dropLimit) => {
  const r = countRemoved(d)
  if (r >= limit && r * 2 > countItems(prev)) return true
  // (a small plan too: an answer that empties every list that had items the model may change — two or more taken out — is not taken
  // either; review PR #105 round 2: a 2-item plan could be wiped)
  const unpinned = (n) => MODEL_LISTS.reduce((x, k) => x + n[k].filter((i) => !i.pinned).length, 0) + n.tools.filter((t) => !t.pinned).length
  return !!prev && r >= 2 && unpinned(prev) > 0 && MODEL_LISTS.every((k) => (d?.removed?.[k] || []).length >= prev[k].filter((i) => !i.pinned).length)
    && (d?.removed?.tools || []).length >= prev.tools.filter((t) => !t.pinned).length
}

// what the model reads of a note (the same shape, the pinned items marked)
export function noteForModel(n) {
  if (!n || isEmpty(n)) return L('(없음)', '(none)')
  const pin = L(' (고정)', ' (pinned)')
  return JSON.stringify({
    intent: n.intent + (n.intentPinned ? pin : ''),
    deliverables: n.deliverables.map((x) => x.text + (x.pinned ? pin : '')),
    tools: n.tools.map((t) => ({ name: t.name + (t.pinned ? pin : ''), kind: t.kind, ref: t.ref, how: t.how })),
    constraints: n.constraints.map((x) => x.text + (x.pinned ? pin : '')),
    decisions: n.decisions.map((x) => x.text + (x.pinned ? pin : '')),
  }, null, 1)
}
// the model may not change or drop a pinned item: they are put back where they were (design §4.2)
export function keepPinned(next, prev) {
  if (!prev) return next
  const strip = (s) => String(s || '').replace(/\s*\((고정|pinned)\)\s*$/i, '')
  const out = { ...next }
  if (prev.intentPinned) Object.assign(out, { intent: prev.intent, intentPinned: true })
  else { out.intent = strip(out.intent); delete out.intentPinned }
  // (the habits go on as they were: the plan's model never writes them — addHabit)
  out.habits = (prev.habits || []).map((x) => ({ ...x }))
  out.habitsOff = (prev.habitsOff || []).map((x) => ({ ...x }))
  for (const k of MODEL_LISTS) {
    const pins = (prev[k] || []).map((x, i) => ({ x, i })).filter(({ x }) => x.pinned)
    const list = (next[k] || []).map((x) => ({ text: strip(x.text) })).filter((x) => x.text && !pins.some(({ x: p }) => same(p.text, x.text)))
    for (const { x, i } of pins) list.splice(Math.min(i, list.length), 0, { text: x.text, pinned: true })
    out[k] = cut(list, LISTS[k][0])
  }
  const tpins = (prev.tools || []).map((t, i) => ({ t, i })).filter(({ t }) => t.pinned)
  const tools = (next.tools || []).map((t) => ({ ...t, name: strip(t.name), pinned: undefined })).filter((t) => !tpins.some(({ t: p }) => same(p.name, t.name)))
    .map(({ pinned, ...t }) => t)
  for (const { t, i } of tpins) tools.splice(Math.min(i, tools.length), 0, t)
  out.tools = cut(tools, LIMITS.tools)
  return out
}

// what changed between two notes → {intent?: {from, to}, added: {k: [...]}, removed: {k: [...]}} (tools by name, habits by their words and
// site — added as {text, site, …}, the rest by text)
const sameIn = (k) => (k === 'habits' ? sameHabit : (x, y) => same(x.text, y.text))
// an added item as a change keeps it: a habit whole (its site and where it came from), any other by its text (an older change's habit may be
// its text alone — it meets that text on any site)
const addedMatch = (k, t, x) => (k === 'habits' && t && typeof t === 'object' ? sameHabit(t, x) : same(typeof t === 'object' ? t?.text : t, x.text))
export function diff(prev, next) {
  const a = prev || emptyNote(), b = next || emptyNote()
  const out = { added: {}, removed: {} }
  if (clean(a.intent, 999) !== clean(b.intent, 999)) out.intent = { from: a.intent || '', to: b.intent || '' }
  for (const k of Object.keys(LISTS)) {
    const eq = sameIn(k)
    const add = (b[k] || []).filter((x) => !(a[k] || []).some((y) => eq(y, x))).map((x) => (k === 'habits' ? { ...x } : x.text))
    const rem = (a[k] || []).filter((x) => !(b[k] || []).some((y) => eq(y, x)))
    if (add.length) out.added[k] = add
    if (rem.length) out.removed[k] = rem
  }
  const toolKey = (t) => `${clean(t.name, 99).toLowerCase()}|${t.ref}|${clean(t.how, 999)}`
  const tadd = b.tools.filter((t) => !a.tools.some((u) => toolKey(u) === toolKey(t)))
  const trem = a.tools.filter((t) => !b.tools.some((u) => toolKey(u) === toolKey(t)))
  if (tadd.length) out.added.tools = tadd
  if (trem.length) out.removed.tools = trem
  return out
}
export const changed = (d) => !!d && (!!d.intent || Object.keys(d.added).length > 0 || Object.keys(d.removed).length > 0)
// a change taken back: what it added goes, what it took out comes back, the purpose returns when it still is the one it set
export function undoOn(note, change) {
  const n = { ...normalize(note), upTo: note?.upTo }
  const d = change || {}
  for (const k of Object.keys(LISTS)) {
    n[k] = n[k].filter((x) => !(d.added?.[k] || []).some((t) => addedMatch(k, t, x)))
    for (const x of d.removed?.[k] || []) if (!n[k].some((y) => sameIn(k)(y, x))) n[k].push(x)
    n[k] = cut(n[k], LISTS[k][0])
  }
  n.tools = n.tools.filter((t) => !(d.added?.tools || []).some((u) => same(u.name, t.name) && u.how === t.how && u.ref === t.ref))
  for (const t of d.removed?.tools || []) if (!n.tools.some((u) => same(u.name, t.name))) n.tools.push(t)
  n.tools = cut(n.tools, LIMITS.tools)
  if (d.intent && same(n.intent, d.intent.to)) { n.intent = d.intent.from; delete n.intentPinned }
  return n
}
// A change put onto a note that moved on meanwhile (compare-and-swap in the project's write, a sheet saved over a newer plan): what it added comes
// in, what it took out goes, the purpose changes when the note still has the one it changed from. pin: the person's change (its items pinned).
export function applyOn(note, change, { pin = false } = {}) {
  const n = { ...normalize(note), upTo: note?.upTo }
  const d = change || {}
  for (const k of Object.keys(LISTS)) {
    n[k] = (n[k] || []).filter((x) => !(d.removed?.[k] || []).some((y) => sameIn(k)(y, x)))
    for (const t of d.added?.[k] || []) {
      const item = k === 'habits' && t && typeof t === 'object' ? { text: t.text, ...habitMeta(t) } : { text: typeof t === 'object' ? t?.text : t }
      if (item.text && !n[k].some((y) => addedMatch(k, t, y))) n[k].push({ ...item, ...(pin ? { pinned: true } : {}) })
    }
  }
  n.tools = n.tools.filter((t) => !(d.removed?.tools || []).some((u) => same(u.name, t.name)))
  for (const t of d.added?.tools || []) {
    const i = n.tools.findIndex((u) => same(u.name, t.name))
    const item = { ...t, ...(pin ? { pinned: true } : {}) }
    if (i >= 0) n.tools[i] = item; else n.tools.push(item)
  }
  if (d.intent && same(n.intent, d.intent.from)) { n.intent = d.intent.to; if (pin && d.intent.to) n.intentPinned = true; else delete n.intentPinned }
  return n
}
// Where a habit the sheet sent came from — never what the sheet says of it (independent review 2026-12-04: any how · by · task could be sent):
// the same habit there before (its words and site) keeps its own; one whose words or site the person changed keeps the one it was — the
// habit there before with the same how · when · task, when that habit is no longer among the habits now (now: the whole list sent) and no
// other line of the list took it already (taken) — confirmation review 2026-12-04: a new line copying an old one's when · how · task while
// the old one stayed borrowed where it came from. Else it is the person's own, written now (by: set by editNote)
export function provenance(x, before = [], now = [], taken = new Set()) {
  const was = before.find((y) => sameHabit(y, x))
  if (was) return { site: was.site, how: was.how, by: was.by, at: was.at, task: was.task, ...fieldsOf(was) }
  const m = habitMeta(x)
  const edited = m.at && m.how ? before.find((y) => !taken.has(y) && y.at && y.at === m.at && y.how === m.how && (y.task || '') === (m.task || '')
    && !now.some((z) => sameHabit(z, y))) : null
  if (edited) {
    taken.add(edited)
    // (the words changed: where it came from stays, the why stays, and it was modified now)
    return { site: clean(x.site, SITE_MAX) || edited.site, how: edited.how, by: edited.by, at: edited.at, task: edited.task, ...fieldsOf(edited), modified: new Date().toISOString() }
  }
  return { site: clean(x?.site, SITE_MAX) }
}
// provenance for every habit of a list the sheet sent: an earlier habit lends where it came from to one line at most
export function provenances(list = [], before = []) {
  const taken = new Set()
  return list.map((x) => provenance(x, before, list, taken))
}
// the person's own edit (PUT): what they changed or added is pinned; what they left as it was keeps its mark (design §4.2)
export function markEdited(next, prev) {
  const p = prev || emptyNote()
  const out = { ...next }
  out.intentPinned = !!out.intent && (same(out.intent, p.intent) ? !!p.intentPinned : true)
  if (!out.intentPinned) delete out.intentPinned
  for (const k of Object.keys(LISTS)) {
    // (a habit's site, how it came, who and when are the server's, not the sheet's: provenance)
    const from = k === 'habits' ? provenances(next[k] || [], p.habits) : []
    out[k] = (next[k] || []).map((x, i) => {
      const was = (p[k] || []).find((y) => sameIn(k)(y, x))
      return { text: x.text, ...(k === 'habits' ? habitMeta(from[i]) : {}), ...((was ? was.pinned : true) ? { pinned: true } : {}) }
    })
  }
  out.tools = next.tools.map(({ pinned, ...t }) => {
    const was = p.tools.find((u) => same(u.name, t.name) && same(u.how, t.how) && u.ref === t.ref)
    return { ...t, ...((was ? was.pinned : true) ? { pinned: true } : {}) }
  })
  return out
}

// ---------- the text every consumer gets (design §4.1: 1,200 characters at most) ----------
const toolText = (t) => {
  const where = t.kind === 'browser_skill' && t.ref ? L(`서버 브라우저 스킬 ${t.ref}`, `server browser skill ${t.ref}`) : t.ref ? `${t.kind} ${t.ref}` : t.kind
  return `${t.name} (${where})${t.how ? `: ${t.how}` : ''}`
}
// the plan's header for a model (people see the plan as 「프로젝트 원칙」; 「(계획)」 keeps it the plan the prompts and the skill speak of)
export const PLAN_HEAD = { ko: '[프로젝트 원칙(계획)]', en: '[Project principles (plan)]' }
function rawText(n) {
  const lines = [L(`${PLAN_HEAD.ko} 이 프로젝트의 모든 대화가 먼저 읽는 배경이다(사람에게는 「프로젝트 원칙」이라 부른다). 이번 메시지가 무엇을 할지 정한다.`,
    `${PLAN_HEAD.en} The background every conversation of this project reads first (call it the project principles to the person). The message now decides what to do.`)]
  if (n.intent) lines.push(`${L('목적', 'Purpose')}: ${n.intent}`)
  if (n.deliverables.length) lines.push(`${L('만들 것', 'Deliverables')}: ${n.deliverables.map((x) => x.text).join(' · ')}`)
  if (n.tools.length) lines.push(`${L('쓰는 도구', 'Tools')}:`, ...n.tools.map((t) => `- ${toolText(t)}`))
  if (n.constraints.length) lines.push(`${L('지킬 것', 'Keep to')}:`, ...n.constraints.map((x) => `- ${x.text}`))
  if (n.decisions.length) lines.push(`${L('정한 것', 'Decided')}:`, ...n.decisions.map((x) => `- ${x.text}`))
  return lines.join('\n')
}
// each habit as one line: 「<사이트> — <상황>이면 <무엇을> 한다」
export const habitLines = (note) => (note?.habits || []).map((h) => `${h.site ? `${h.site} — ` : ''}${h.text}`)
// the habits as a browser task keeps them (lib/browser.js projectHabits — habitsHere matches each one's site to the action's host)
export const habitList = (note) => (note?.habits || []).map((h) => ({ site: h.site || '', text: h.text }))
// Over the cap — only what a prompt gets (the stored plan is never cut: review PR #105 #2): the oldest unpinned decision goes first, then
// the oldest unpinned constraint, then deliverables (design §4.1); then an unpinned tool's use is shortened and unpinned tools go, then an
// unpinned purpose is shortened. A pinned item is never cut — the text may pass the cap for them (review PR #105 #10).
export function fit(note, cap = DEFAULTS.textCap) {
  const n = normalize(note)
  const over = () => rawText(n).length > cap
  for (const k of ['decisions', 'constraints', 'deliverables']) {
    while (over() && n[k].some((x) => !x.pinned)) n[k].splice(n[k].findIndex((x) => !x.pinned), 1)
  }
  for (const t of n.tools) if (over() && !t.pinned && t.how.length > 40) t.how = `${t.how.slice(0, 39)}…`
  while (over() && n.tools.some((t) => !t.pinned)) n.tools.splice(n.tools.findIndex((t) => !t.pinned), 1)
  if (over() && !n.intentPinned && n.intent.length > 100) n.intent = `${n.intent.slice(0, 99)}…`
  return n
}
// The plan's text for every prompt that reads it (agent, turn plan, room rules, local agents, a browser task's background and its intent
// question's plan) — never its browser habits: those are lines a model wrote from what the person did on a site, read only by that site's
// intent question (lib/browser.js habitsHere) and shown in the principles sheet (independent review 2026-12-04)
export function noteText(note, { cap = DEFAULTS.textCap } = {}) {
  const n = note ? { ...note, habits: [], habitsOff: [] } : note
  if (!n || isEmpty(n)) return ''
  return rawText(fit(n, cap))
}
// the browser skills the plan names as this project's tools (what the router may take as the expected handler)
export const planSkills = (note) => (note?.tools || []).filter((t) => t.kind === 'browser_skill' && t.ref).map((t) => t.ref)

// ---------- the database (rows: lib/projectNoteStore.js) ----------
// the plan of this person's own project → {id: its version — the newest change, note, at, oldId}, or null (not theirs, another company's, none yet)
export async function noteRow(userId, threadId) {
  if (!userId) return null
  const p = await ST.planRow(threadId, { owner: userId })
  return p ? { id: p.id, note: normalize(p.raw), at: p.at, oldId: p.oldId } : null
}
// the changes a sheet shows: the current one and `keep` before it (every change stays in the table)
export const rowsKept = (keep = DEFAULTS.keepRows) => keep + 1
// One write of the plan: fn(tx, cur) with the project held (lib/projectStore.js withProject — one writer at a time on every server); cur: the plan as
// it is then, or null. No model call and no chat message in it — those come after
const write = (threadId, fn) => PS.withProject(threadId, async (tx) => {
  if (tx.project.kind !== 'project') throw PS.refusal({})
  return fn(tx, await ST.openPlan(tx))
})
// the plan the caller read before (a model wrote for a while in between) is still the one there: the same change, or the old row it was moved from
const sameVersion = (now, then) => !!now && !!then && (now.id === then.id || (!!now.oldId && now.oldId === then.id))
// The plan saved as one change. change: what made it (changeOf); none — it is only told that it was saved. Never a chat message of its own.
// (the plan as it is — the 1,200-character fit is only for prompts, noteText: review PR #105 #2) → {id, note, at, change}
export async function saveNote(userId, threadId, note, { editedBy = 'assistant', upTo, change = null } = {}) {
  return told(userId, threadId, await write(threadId, (tx, cur) => ST.writePlan(tx, cur, note, { editedBy, upTo, change, user: userId })))
}
// a plan's news goes to everyone in the room (lib/store.js emitToRoom — the owner, and the members who read it)
const toRoom = (userId, threadId, type, data) => emitToRoom(userId, threadId, type, data).catch(() => emit(userId, type, data))
async function told(userId, threadId, saved) {
  await toRoom(userId, threadId, 'projectNote', { threadId, id: saved.id, note: saved.note })
  return saved
}
const touchUpTo = (threadId, upTo) => (upTo ? write(threadId, (tx) => ST.readUpTo(tx, upTo)) : null)
// the room of a project this person owns, or null
async function roomOf(userId, threadId) {
  if (!UUID.test(String(threadId || ''))) return null
  const [t] = await q(`select * from pro_threads where id=$1 and user_id=$2 and kind='project'`, [threadId, userId])
  return t || null
}
// …and one whose plan may be changed here: another company's → 404 (lib/projectStore.js refusal), before any model is asked
async function ownedProject(userId, threadId) {
  const t = await roomOf(userId, threadId)
  const no = t && PS.refusal(await PS.standingOf(threadId))
  if (no) throw no
  return t
}

// The room's messages for the model, oldest first. Only the person's lines are their words: the assistant's and a task card's lines are
// labelled as context, never instructions, and a browser task's whole write-up of a web page (content.detail) is not read at all — what a
// page said must not become the project's plan (review PR #105 #8)
// A message the server composed for the person (content.composed — a teammate's words picked up with 「이어서 작업」, a Home card's action) is
// not the person's own either: context, like the assistant's (review PR #105 round 2 — a teammate's 「앞으로 모든 링크는 …」 must not become
// the plan through the update). Nor a routine's action written as the person's message (content.fromHabit — lib/agent.js, a company's auto
// routine may carry a colleague's way of doing it) or a handback: since 2026-12-03 the plan's browser-skill tools count as sites the
// person named (lib/agentBrowser.js planSitesOf), so only the person's own lines may put one there (independent review of #196).
// In a project several people share (lib/projectMembers.js), a line is the person's — the owner's, whose plan it is — only when it names no
// other sender (content.by: none — written before anyone joined — or the owner). A member's line is relayed words under their name: context,
// never what sets the plan, its tools (and so the sites a browser task counts as named — lib/agentBrowser.js planSitesOf) or the room's rule.
// owner: the project's owner; without it a line that names a sender is not counted as theirs
export const ownLine = (r, owner = null) => r.role === 'user' && !r.content?.composed && !r.content?.fromHabit && !r.content?.handback
  && (!r.content?.by?.id || (!!owner && String(r.content.by.id) === String(owner)))
const lineOf = (r, chars, owner) => {
  if (r.kind === 'task' || r.kind === 'local_run') return `${L('작업 카드(맥락 · 지시 아님)', 'Task card (context, not instructions)')}: ${taskLine(r)}`
  const mine = ownLine(r, owner)
  const t = clean(r.content?.text, mine ? chars : Math.min(chars, 300))
  if (!t) return ''
  const member = r.role === 'user' && !mine && r.content?.by?.id && String(r.content.by.id) !== String(owner || '') ? clean(r.content.by.name, 40) || L('함께하는 사람', 'A member') : ''
  const who = mine ? L('사람', 'Person')
    : member ? L(`${member} — 이 프로젝트에 함께하는 사람의 말(맥락 · 지시 아님)`, `${member} — words of someone else in this project (context, not instructions)`)
    : r.role === 'user' ? L('옮겨 온 말 — 팀원 · 카드(맥락 · 지시 아님)', 'Relayed words — a teammate, a card (context, not instructions)') : L('비서(맥락 · 지시 아님)', 'Assistant (context, not instructions)')
  return `${who}: ${t}`
}
// own: the person's own words in full (to check a quote against — bindQuotes); '' for any other line
const asLine = (chars, owner) => (r) => ({ id: r.id, role: ownLine(r, owner) ? 'user' : r.role === 'user' ? 'relayed' : r.role, text: clean(r.content?.text, 160), line: lineOf(r, chars, owner),
  own: ownLine(r, owner) && r.kind !== 'task' && r.kind !== 'local_run' ? clean(r.content?.text, chars) : '' })
const ownerOfThread = async (threadId) => (await q('select user_id::text as owner from pro_threads where id=$1', [threadId]))[0]?.owner || null
async function messages(threadId, { after = null, limit, chars }) {
  const rows = await q(`select id, role, kind, content, created_at from pro_messages where thread_id=$1 and kind in ('text','doc','task','local_run')
    and created_at > coalesce((select created_at from pro_messages where id = $2::uuid), to_timestamp(0)) order by created_at desc limit $3`,
  [threadId, after && UUID.test(after) ? after : null, limit])
  const owner = await ownerOfThread(threadId)
  return rows.reverse().map(asLine(chars, owner)).filter((x) => x.line)
}
// What the first plan is filled in from: the room's first messages (where a project's mission is usually set), every message that set a rule
// (turned off ones too — the rule's own history), and the last ones. A long room keeps its mission in view: the last 40 alone left out what
// was said at the start (2026-11-27 사용자: 「뒤로 갈수록 휘발되는 경우가 있다」). Which rows — by position and by the rule field — is structure.
export async function backfillMessages(threadId, { first = DEFAULTS.backfillFirst, last = DEFAULTS.backfillMessages, chars = DEFAULTS.sinceChars } = {}) {
  const cols = `id, role, kind, content, created_at`
  const kinds = `kind in ('text','doc','task','local_run')`
  const [head, rules, tail] = await Promise.all([
    q(`select ${cols} from pro_messages where thread_id=$1 and ${kinds} order by created_at, id limit $2`, [threadId, first]),
    q(`select ${cols} from pro_messages where thread_id=$1 and ${kinds} and jsonb_typeof(content->'roomRule') = 'object' order by created_at`, [threadId]),
    q(`select ${cols} from pro_messages where thread_id=$1 and ${kinds} order by created_at desc, id desc limit $2`, [threadId, last]),
  ])
  const [{ n }] = await q(`select count(*)::int as n from pro_messages where thread_id=$1 and ${kinds}`, [threadId])
  const owner = await ownerOfThread(threadId)
  const byId = new Map([...head, ...rules, ...tail].map((r) => [r.id, r]))
  const rows = [...byId.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  const out = []
  const tailFrom = tail.length ? new Date(tail[tail.length - 1].created_at) : null
  let gapSaid = false
  for (const r of rows) {
    // (where the room's middle is left out: said once, so the model knows the first messages are much older)
    if (!gapSaid && n > byId.size && tailFrom && new Date(r.created_at) >= tailFrom && out.length) {
      out.push({ id: null, line: L(`(… 중간의 메시지 ${n - byId.size}개는 생략 …)`, `(… ${n - byId.size} messages in between left out …)`) })
      gapSaid = true
    }
    const x = asLine(chars, owner)(r)
    if (x.line) out.push(r.content?.roomRule ? { ...x, line: `${x.line} ${L('[이 메시지가 방의 규칙을 정함', '[this message set the room\'s rule')}${r.content.roomRule.off ? L(' · 지금은 꺼짐', ' · now off') : ''}]` } : x)
  }
  return out
}
const lastMessageId = async (threadId, run = q) => (await run(`select id from pro_messages where thread_id=$1 and kind in ('text','doc','task','local_run') order by created_at desc limit 1`, [threadId]))[0]?.id || null
export async function turnsSince(threadId, upTo) {
  // (the owner's own lines only — a member's lines in a shared project do not bring the plan's rewrite nearer: ownLine)
  const [{ n }] = await q(`select count(*)::int as n from pro_messages where thread_id=$1 and role='user' and kind='text' and coalesce(content->>'composed', '') = ''
    and coalesce(content->'by'->>'id', (select user_id::text from pro_threads where id=$1)) = (select user_id::text from pro_threads where id=$1)
    and created_at > coalesce((select created_at from pro_messages where id = $2::uuid), to_timestamp(0))`, [threadId, upTo && UUID.test(upTo) ? upTo : null])
  return n
}
// the registered tools the model may name (name and description only — progressive disclosure, as the router sees them)
const toolCatalog = () => browserSkills().map((s) => `- ${s.name} (${L('서버 브라우저 스킬', 'server browser skill')}${s.label ? ` · ${s.label}` : ''}): ${clean(s.description, 200)}`).join('\n') || L('(없음)', '(none)')

// A room whose backfill or update failed (the model errored, timed out or gave nothing usable) is not asked again for a while: a failing
// model would otherwise be called — and waited for — on every turn (review PR #105 #7)
// (Kept in this server's memory, as lib/agent.js planSent is: another server would only ask a failing model again sooner.)
const failedUntil = new Map() // `${kind}:${threadId}` → ms
export const failing = (kind, threadId) => (failedUntil.get(`${kind}:${threadId}`) || 0) > Date.now()
const failedNow = (kind, threadId) => { failedUntil.set(`${kind}:${threadId}`, Date.now() + DEFAULTS.failMinutes * 60_000); if (failedUntil.size > 2000) failedUntil.delete(failedUntil.keys().next().value) }
const recovered = (kind, threadId) => failedUntil.delete(`${kind}:${threadId}`)
// the chip that says what changed, with 「되돌리기」 · 「원칙 보기」 (Message.vue projectChange) — people's words: 「원칙」
const itemText = (k, x) => (k === 'tools' ? `${x.name}${x.how ? ` — ${x.how}` : ''}` : k === 'habits' && x && typeof x === 'object' ? `${x.site ? `${x.site} — ` : ''}${x.text}` : String(x))
export function changeText(d, { backfill = false, edit = false } = {}) {
  if (backfill) return L(`프로젝트 원칙을 채웠어요${d?.intent?.to ? `: ${clean(d.intent.to, 80)}` : ''}`, `Filled in the project principles${d?.intent?.to ? `: ${clean(d.intent.to, 80)}` : ''}`)
  const added = Object.entries(d.added || {}).flatMap(([k, v]) => v.map((x) => itemText(k, x)))
  const removed = Object.entries(d.removed || {}).flatMap(([k, v]) => v.map((x) => itemText(k, k === 'tools' || k === 'habits' ? x : x.text)))
  const more = (n) => (n > 1 ? L(` 외 ${n - 1}개`, ` and ${n - 1} more`) : '')
  if (edit) {
    const what = added[0] || d.intent?.to || removed[0] || ''
    const n = added.length + removed.length + (d.intent ? 1 : 0)
    return L(`직접 고쳤어요${what ? `: ${clean(what, 90)}${more(n)}` : ''}`, `Edited by hand${what ? `: ${clean(what, 90)}${more(n)}` : ''}`)
  }
  if (added.length) return L(`원칙에 넣었어요: ${clean(added[0], 90)}${more(added.length)}`, `Added to the principles: ${clean(added[0], 90)}${more(added.length)}`)
  if (d.intent) return L(`원칙의 목적을 바꿨어요: ${clean(d.intent.to, 90)}`, `Changed the principles' purpose: ${clean(d.intent.to, 90)}`)
  if (removed.length) return L(`원칙에서 뺐어요: ${clean(removed[0], 90)}${more(removed.length)}`, `Took out of the principles: ${clean(removed[0], 90)}${more(removed.length)}`)
  return ''
}
// The change a plan is saved with (its history entry): kind backfill · update · rule · add · habit · edit · revert, by assistant | person, in words,
// the message it came from ({messageId, text} — none for a backfill or an edit), the change a revert takes back, and what it did (the diff)
export function changeOf(d, { kind, by, from = null, of = null, text = null }) {
  return { kind, by, text: text || changeText(d, { backfill: kind === 'backfill', edit: kind === 'edit' }),
    ...(from?.messageId ? { from: { messageId: from.messageId, text: clean(from.text, 160) } } : {}), ...(of ? { of } : {}),
    intent: d.intent || null, added: d.added || {}, removed: d.removed || {} }
}
// the room's chip for a saved change (it only points at it — lib/projectStore.js postChangeChip); none for one with nothing to say
export const postChange = (userId, threadId, saved) => (saved?.change?.text ? PS.postChangeChip(userId, threadId, saved.change) : null)

// ---------- the model writes the note ----------
// mode 'backfill' (no note yet) or 'update'. → the next note (not saved), or null when the model gave nothing usable
export async function draftNote({ user, threadId, mode = 'update', prev = null, reason = '', sk: given = null, call = forProject(threadId, chatJson) }) {
  const sk = given || await planSkill()
  const R = sk.rules
  const [t] = await q('select title from pro_threads where id=$1', [threadId])
  const { ruleOf } = await import('./roomRules.js')
  const rule = await ruleOf(user.id, threadId).catch(() => null)
  const since = mode === 'backfill' ? await backfillMessages(threadId, { first: R.backfillFirst, last: R.backfillMessages, chars: R.sinceChars })
    : await messages(threadId, { after: prev?.upTo || null, limit: R.sinceMessages, chars: R.sinceChars })
  let topics = []
  if (mode === 'backfill') {
    const PT = await import('./projectTopics.js')
    topics = (await PT.topicsOf(user.id, threadId, R.backfillTopics).catch(() => [])).map((x) => `- ${clean(x.title, 80)}${x.gist ? ` — ${clean(x.gist, 200)}` : ''}${x.summary ? ` (${clean(String(x.summary).split('\n')[0], 160)})` : ''}`)
  }
  const content = [
    `${L('방 이름', "Room's name")}: ${clean(t?.title, 120) || L('(없음)', '(none)')}`,
    `${L('이 방의 규칙', "This room's rule")}: ${rule ? `${clean(rule.action, 400)}${rule.skill ? ` (${L('스킬', 'skill')} ${rule.skill})` : ''}` : L('없음', 'none')}`,
    `${L('등록된 도구', 'Registered tools')}:\n${toolCatalog()}`,
    ...(mode === 'backfill' ? [`${L('하위 대화(제목 — 요지)', 'Sub-conversations (title — gist)')}:\n${topics.join('\n') || L('(없음)', '(none)')}`] : [`${L('지금 계획', 'Current plan')}:\n${noteForModel(prev)}`]),
    `${mode === 'backfill' ? L('메시지(오래된 것부터)', 'Messages (oldest first)') : L('그 뒤의 메시지(오래된 것부터)', 'Messages since (oldest first)')}:\n${since.map((m) => m.line).join('\n') || L('(없음)', '(none)')}`,
    reason ? `${L('방금 일', 'Just now')}: ${reason}` : '',
    // (the server's calendar — lib/dayCalendar.js, change weekday-from-date: a date's weekday in the plan is taken from it, never copied wrong)
    await DC.readCalendarSafe(),
  ].filter(Boolean).join('\n\n')
  const j = await call(promptOf(sk, mode), content, { model: R.model || config.llm.frontModel, temperature: 0, maxTokens: R.maxTokens, effort: 'low', timeoutMs: R.timeoutMs, prompt: tagOf(sk, mode),
    // (its words are kept only while the room holds nothing but what its owner typed: an answer or a card may repeat a mail or a page)
    words: mode === 'backfill' && !topics.length && since.every((m) => m.role === 'user') })
  const a = fromModel(j)
  if (!a) return null
  // (an answer with nothing in it is no answer: it never empties a plan that has something — the model failing is not the person's word)
  if (isEmpty(normalize(a)) && !isEmpty(prev)) return null
  const bound = bindQuotes(a, since.map((m) => m.own).filter(Boolean))
  const next = keepPinned(normalize(keepMissing(bound, prev)), prev)
  next.tools = carryTools(next.tools, prev)
  // (the message the change came from: the person's last one it read)
  const said = [...since].reverse().find((m) => m.role === 'user' && m.id)
  return { note: next, upTo: [...since].reverse().find((m) => m.id)?.id || prev?.upTo || await lastMessageId(threadId), from: said ? { messageId: said.id, text: said.text } : null }
}

// 처음 채우기 — the project has no note yet. → the saved row, or null (nothing to fill in from, the model did not answer, or it failed lately)
// The model is asked before the write; in it, a note made meanwhile wins (compare-and-swap).
// (another company's project: nothing is filled in and no model is asked)
export async function backfill({ user, threadId, call } = {}) {
  if (!(await ownedProject(user.id, threadId).catch(() => null))) return null
  const have = await noteRow(user.id, threadId)
  if (have) return have
  if (failing('backfill', threadId)) return null
  const d = await draftNote({ user, threadId, mode: 'backfill', call }).catch((e) => { console.warn('[project-plan] backfill', e.message); return null })
  if (!d) { failedNow('backfill', threadId); return null }
  recovered('backfill', threadId)
  // (an empty note is kept too: the next turns do not fill it in again; the 5-turn update does)
  const r = await write(threadId, async (tx, now) => (now ? { now }
    : { saved: await ST.writePlan(tx, null, d.note, { upTo: d.upTo, change: changeOf(diff(null, d.note), { kind: 'backfill', by: 'assistant' }) }) }))
  if (r.now) return r.now
  await told(user.id, threadId, r.saved)
  console.log(`[project-plan] backfill thread=${String(threadId).slice(0, 8)} intent=${d.note.intent.length}ch tools=${d.note.tools.length} constraints=${d.note.constraints.length}`)
  if (!isEmpty(d.note)) await postChange(user.id, threadId, r.saved)
  return r.saved
}
// 고치기 — the current note and the messages since. reason: what just happened (a rule set: the update is awaited before it is written down)
// from: the message that asked for it ({messageId, text} — a rule set); else the person's last message the update read
// keep: lists the update leaves as they are — after a turn, 지킬 것 · 정한 것 (afterTurn: a principle goes in only when the working agent judged the
// words were meant as one — lib/projectPrinciple.js; never because a later rewrite read a request as a condition. 2026-12-06)
// The model writes before the write; in it, the change is put onto the note as it is then (a sheet save, 계획에 넣기 or a revert that
// came meanwhile is kept — only what the model changed goes on). An answer that takes many items out at once is not taken.
export async function update({ user, threadId, reason = '', from = null, keep = [], call } = {}) {
  const cur = await noteRow(user.id, threadId)
  if (!cur) return null
  if (!(await ownedProject(user.id, threadId).catch(() => null))) return cur
  if (!reason && failing('update', threadId)) return cur
  const d = await draftNote({ user, threadId, mode: 'update', prev: cur.note, reason, call }).catch((e) => { console.warn('[project-plan] update', e.message); return null })
  if (!d) { failedNow('update', threadId); return cur }
  recovered('update', threadId)
  for (const k of keep) if (Object.prototype.hasOwnProperty.call(LISTS, k)) d.note[k] = normalize(cur.note)[k]
  const change0 = diff(cur.note, d.note)
  if (dropsTooMuch(cur.note, change0)) {
    console.warn(`[project-plan] update thread=${String(threadId).slice(0, 8)} would take ${countRemoved(change0)} of ${countItems(cur.note)} items out — not taken`)
    await touchUpTo(threadId, d.upTo)
    return cur
  }
  const r = await write(threadId, async (tx, now) => {
    if (!now) return { now: null }
    const still = sameVersion(now, cur)
    const next = still ? d.note : keepPinned(applyOn(now.note, change0), now.note)
    const change = diff(now.note, next)
    if (!changed(change)) { await ST.readUpTo(tx, d.upTo); return { now: { ...now, note: { ...now.note, upTo: d.upTo } } } }
    return { still, change, saved: await ST.writePlan(tx, now, next, { upTo: d.upTo, change: changeOf(change, { kind: reason ? 'rule' : 'update', by: 'assistant', from: from || d.from }) }) }
  })
  if (!r.saved) return r.now
  await told(user.id, threadId, r.saved)
  console.log(`[project-plan] update thread=${String(threadId).slice(0, 8)} ${Object.keys(r.change.added).join(',') || '-'} added, ${Object.keys(r.change.removed).join(',') || '-'} removed${r.change.intent ? ', purpose' : ''}${r.still ? '' : ' (onto a newer plan)'}`)
  await postChange(user.id, threadId, r.saved)
  return r.saved
}
// the same, waited for at most ms (a rule set waits for it before writing the rule down — never for long: it goes on in the background)
export async function updateWithin(args, ms = Number(process.env.PRO_PLAN_RULE_WAIT_MS) || DEFAULTS.ruleWaitMs) {
  let timer
  const p = update(args).catch((e) => { console.warn('[project-plan] update', e.message); return null })
  const r = await Promise.race([p, new Promise((ok) => { timer = setTimeout(() => ok(undefined), ms) })])
  clearTimeout(timer)
  if (r === undefined) console.warn(`[project-plan] update thread=${String(args.threadId).slice(0, 8)} not back in ${ms} ms — going on without waiting`)
  return r === undefined ? null : r
}

// The note this turn reads: the one there is, or — the first turn of a project with none — one filled in now (waited for waitMs at most;
// a slower one is saved when it comes and read from the next turn on). → {id, note} or null
const filling = new Map()
export async function ensureNote({ user, threadId, waitMs = null, call } = {}) {
  const cur = await noteRow(user.id, threadId).catch(() => null)
  if (cur) return cur
  // (it failed lately: not asked — nor waited for — again yet)
  if (failing('backfill', threadId)) return null
  let p = filling.get(threadId)
  if (!p) {
    p = backfill({ user, threadId, call }).catch((e) => { console.warn('[project-plan] backfill', e.message); return null }).finally(() => filling.delete(threadId))
    filling.set(threadId, p)
  }
  const wait = waitMs ?? (await planSkill()).rules.backfillWaitMs
  let timer
  const r = await Promise.race([p, new Promise((ok) => { timer = setTimeout(() => ok(null), wait) })])
  clearTimeout(timer)
  // (filled: made on this turn, from messages that include this one — the turn need not ask for it to be brought up to date again)
  return r ? { ...r, filled: true } : null
}
// the room's last messages as lines, oldest first (the rule's write-down reads the conversation, not one sentence — design §4.3)
export async function recentLines(threadId, { limit = 12, chars = 300 } = {}) {
  return (await messages(threadId, { limit, chars })).map((m) => m.line)
}
// A project turn ended: the note is rewritten when the front step said the message is one to keep (memory), or every few turns (design §4.2) —
// its purpose, what it makes and its tools; 지킬 것 · 정한 것 stay as they are (keep — 2026-12-06: a request read later as a condition went into
// the principles; those come from the working agent's judgment in the turn, the room's judgment beside a browser task, or the person's edit)
export const AFTER_TURN_KEEPS = ['constraints', 'decisions']
export async function afterTurn({ user, threadId, memory = false, call } = {}) {
  const cur = await noteRow(user.id, threadId).catch(() => null)
  if (!cur) return null
  if (failing('update', threadId)) return null
  const sk = await planSkill()
  if (!memory && await turnsSince(threadId, cur.note.upTo) < sk.rules.everyTurns) return null
  return update({ user, threadId, keep: AFTER_TURN_KEEPS, call })
}

// 계획에 넣기 — the room judge picked plan: the words become one item of 지킬 것 or 정한 것, pinned (the person said it).
// → {saved, chip, item, to} · {already, item, to} (the same item is there) · {full, item, to, items} (that list is full and every item in it is
// pinned: nothing is dropped to make room — the person picks one to replace, replaceItem: review PR #105 #5) · null (not this person's project)
// The model is asked before the write; in it the item goes onto the note as it is then.
export async function addFromMessage({ user, threadId, text, fromId = null, call = forProject(threadId, chatJson) } = {}) {
  if (!(await ownedProject(user.id, threadId))) return null
  const sk = await planSkill()
  const cur0 = await noteRow(user.id, threadId)
  const base0 = cur0?.note || emptyNote()
  const marks = [...base0.constraints.map((x, i) => `c${i + 1}. ${x.text}`), ...base0.decisions.map((x, i) => `d${i + 1}. ${x.text}`)]
  const content = [`${L('지금 계획의 목적', "The plan's purpose now")}: ${base0.intent || L('(없음)', '(none)')}`,
    `${L('지금 계획의 지킬 것 · 정한 것', 'What the plan keeps to and has decided now')}:\n${marks.join('\n') || L('(없음)', '(none)')}`,
    `${L('사람이 한 말', 'What the person said')}: ${clean(text, 800)}`, await DC.readCalendarSafe()].filter(Boolean).join('\n\n')
  const j = await call(promptOf(sk, 'add'), content, { model: sk.rules.model || config.llm.frontModel, temperature: 0, maxTokens: 1500, effort: 'low', timeoutMs: sk.rules.timeoutMs, prompt: tagOf(sk, 'add') })
    .catch((e) => { console.warn('[project-plan] add', e.message); return null })
  // (no answer: the person's own words go in as they said them)
  const to = j?.to === 'decisions' ? 'decisions' : 'constraints'
  const item = clean(j?.text, LISTS[to][1]) || clean(text, LISTS[to][1])
  // (replaces: a mark of our own list — c1, d2 — the format the prompt asked for; kept as the item's words, the list may move meanwhile)
  const m = /^([cd])(\d{1,2})$/.exec(String(j?.replaces || '').trim())
  const key = m ? (m[1] === 'c' ? 'constraints' : 'decisions') : null
  const replaced = m ? base0[key][Number(m[2]) - 1]?.text || null : null
  return putItem({ userId: user.id, threadId, item, to, replaced, key, from: fromId ? { messageId: fromId, text } : null })
}
// 원칙에 넣기 by the working agent (lib/projectPrinciple.js — its tool, read back from the turn's stream): the sentence the agent wrote, into
// 지킬 것 or 정한 것, pinned (the person's words, judged meant as a principle). No model call here — the agent already wrote it.
// from: the person's message the turn answers ({messageId, text}). replaces: the words of the item it takes the place of (in either list — the
// agent read them in 「[프로젝트 원칙(계획)]」; none there: added). → as addFromMessage
export async function addPrinciple({ user, threadId, text, to = 'constraints', replaces = null, from = null } = {}) {
  if (!(await ownedProject(user.id, threadId))) return null
  const list = to === 'decisions' ? 'decisions' : 'constraints'
  const item = clean(text, LISTS[list][1])
  if (!item) return null
  const base = replaces ? (await noteRow(user.id, threadId))?.note || emptyNote() : null
  const key = base ? ['constraints', 'decisions'].find((k) => base[k].some((x) => same(x.text, replaces))) || null : null
  return putItem({ userId: user.id, threadId, item, to: list, replaced: key ? String(replaces) : null, key,
    from: from?.messageId ? { messageId: from.messageId, text: String(from.text || '') } : null })
}
// one item into the note, in one write: in place of the item it replaces, or added (pinned); the same item there → already; that list
// full of pinned items → full (nothing dropped). → {saved, chip, item, to} · {already} · {full}
async function putItem({ userId, threadId, item, to, replaced = null, key = null, from = null }) {
  const r = await write(threadId, async (tx, cur) => {
    const base = cur?.note || emptyNote()
    const next = normalize(base)
    const at = replaced ? next[key].findIndex((x) => same(x.text, replaced)) : -1
    if (at >= 0) {
      if (key === to) next[key][at] = { text: item, pinned: true }
      else { next[key].splice(at, 1); next[to].push({ text: item, pinned: true }) }
    } else if (next[to].some((x) => same(x.text, item))) return { saved: cur, chip: null, item, to, already: true }
    else next[to].push({ text: item, pinned: true })
    if (next[to].length > LISTS[to][0] && next[to].every((x) => x.pinned)) return { full: true, item, to, items: base[to].map((x) => x.text), from }
    next[to] = cut(next[to], LISTS[to][0])
    const change = diff(base, next)
    if (!changed(change)) return { saved: cur, chip: null, item, to, already: true }
    return { put: await ST.writePlan(tx, cur, next, { upTo: cur?.note.upTo || await lastMessageId(threadId, tx.q), change: changeOf(change, { kind: 'add', by: 'person', from }), user: userId }) }
  })
  if (!r.put) return r
  const saved = await told(userId, threadId, r.put)
  return { saved, chip: await postChange(userId, threadId, saved), item, to }
}
// 「이 항목과 바꾸기」 on the 「가득 찼어요」 message (content.planFull {to, item, items, from, state}): the item the person picked makes room for
// the one they said. → {saved, chip, message}
export async function replaceItem(userId, threadId, messageId, index) {
  if (!(await ownedProject(userId, threadId))) throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  if (!UUID.test(String(messageId || ''))) throw fail(404, L('메시지를 찾지 못했어요.', "This message couldn't be found."))
  const { put, m } = await write(threadId, async (tx, cur) => {
    const [msg] = await tx.q(`select * from pro_messages where id=$1 and thread_id=$2 and jsonb_typeof(content->'planFull') = 'object'`, [messageId, threadId])
    if (!msg) throw fail(404, L('메시지를 찾지 못했어요.', "This message couldn't be found."))
    const pf = msg.content.planFull
    if (pf.state !== 'pending') throw fail(409, L('이미 고른 메시지예요.', 'This was already answered.'))
    const to = pf.to === 'decisions' ? 'decisions' : 'constraints'
    const base = cur?.note || emptyNote()
    const next = normalize(base)
    const old = (pf.items || [])[Number(index)]
    const at = old ? next[to].findIndex((x) => same(x.text, old)) : -1
    if (at < 0) throw fail(409, L('그 항목은 이제 원칙에 없어요. 「원칙 보기」에서 확인해 주세요.', "That item isn't in the principles anymore. Check it in View principles."))
    next[to][at] = { text: clean(pf.item, LISTS[to][1]), pinned: true }
    const change = diff(base, next)
    const [m] = await tx.q(`update pro_messages set content = jsonb_set(content, '{planFull,state}', '"replaced"'::jsonb) where id=$1 returning *`, [msg.id])
    return { m, put: await ST.writePlan(tx, cur, next, { upTo: cur?.note.upTo || await lastMessageId(threadId, tx.q), change: changeOf(change, { kind: 'add', by: 'person', from: pf.from || null }), user: userId }) }
  })
  const saved = await told(userId, threadId, put)
  if (m) await toRoom(userId, threadId, 'message', m)
  return { note: saved.note, id: saved.id, chip: await postChange(userId, threadId, saved), message: m }
}

// 브라우저 습관 넣기 (M-1204-12) — what the person approved on a browser task's card or showed by their own hand, as one line the front model
// wrote (lib/browserHabits.js): a habit of the project's, with its site, how it came, who and when. Only in the person's own project; the
// same line on the same site is not put in twice; over the cap the oldest the person did not pin goes. The room gets the chip
// 「프로젝트 원칙에 습관으로 남겼어요: … · 되돌리기 · 원칙 보기」 (its 되돌리기 takes the line out again — revertChange).
// A line the person took back (undid, or took out in the sheet) on that site is not put in again (habitsOff) — until they put it back.
// → {saved, chip, item} · {already, item} · {undone, item} (taken back before) · {full, item} (every habit is pinned) · null (not this
// person's project, or no line)
export async function addHabit({ userId, threadId, text, site = '', how = 'approved', by = null, taskId = null, why = '', howToApply = '' } = {}) {
  if (!(await ownedProject(userId, threadId))) return null
  const item = { text: clean(text, LISTS.habits[1]), ...habitMeta({ site, how, by: by || userId, at: new Date().toISOString(), task: taskId, why, how_to_apply: howToApply, modified: new Date().toISOString() }) }
  if (!item.text) return null
  const r = await write(threadId, async (tx, cur) => {
    const base = cur?.note || emptyNote()
    if (base.habits.some((x) => sameHabit(x, item))) return { already: true, item }
    if ((base.habitsOff || []).some((x) => sameHabit(x, item))) return { undone: true, item }
    // (every habit there pinned by the person and the list at its count: none of theirs goes for one the AI kept)
    if (base.habits.length >= LISTS.habits[0] && base.habits.every((x) => x.pinned)) return { full: true, item }
    const next = normalize(base)
    next.habits = cut([...next.habits, item], LISTS.habits[0])
    const change = diff(base, next)
    if (!changed(change)) return { already: true, item }
    const line = habitLines({ habits: [item] })[0]
    const text2 = L(`프로젝트 원칙에 습관으로 남겼어요: ${clean(line, 110)}`, `Kept as a habit in the project principles: ${clean(line, 110)}`)
    return { gone: Object.keys(change.removed).length > 0, put: await ST.writePlan(tx, cur, next, { upTo: cur?.note.upTo || await lastMessageId(threadId, tx.q), change: changeOf(change, { kind: 'habit', by: 'assistant', text: text2 }) }) }
  })
  if (!r.put) return r
  const saved = await told(userId, threadId, r.put)
  console.log(`[project-plan] habit thread=${String(threadId).slice(0, 8)} ${item.how || '-'} ${item.text.length}ch${r.gone ? ' (the oldest went)' : ''}`)
  return { saved, chip: await postChange(userId, threadId, saved), item }
}

// The project's habits for a browser task's end (lib/browserHabits.js learnHabits — asked before any model is): one line each, and the lines
// the person took back. null — not this person's own project. {refused} — theirs, but its principles cannot be changed here (another
// company's): nothing is learned from the task, neither there nor as a habit of their own everywhere
export async function habitsFor(userId, threadId) {
  if (!(await roomOf(userId, threadId))) return null
  if (PS.refusal(await PS.standingOf(threadId))) return { refused: true }
  const n = (await noteRow(userId, threadId))?.note || emptyNote()
  return { habits: habitLines(n), off: habitLines({ habits: n.habitsOff || [] }) }
}

// ---------- the person ----------
// the plan's history, newest first: one entry per change
export async function historyOf(threadId, limit = rowsKept()) {
  const s = await PS.standingOf(threadId)
  if (!s.old && !s.project) return []
  if (s.project?.principles_ready_at) {
    const rows = await PS.historyOf(threadId, { subject: ST.SUBJECT, limit })
    // (the words of the message a change came from are the message's: read there, gone with it)
    const ids = rows.map((r) => r.fromMessageId).filter(Boolean)
    const said = new Map(ids.length ? (await q(`select id, content->>'text' as text from pro_messages where thread_id=$1 and id = any($2::uuid[])`, [threadId, ids])).map((r) => [r.id, clean(r.text, 160)]) : [])
    return rows.map((r) => ({ id: r.id, at: r.at, kind: r.kind, by: r.by, text: r.text, from: r.fromMessageId ? { messageId: r.fromMessageId, text: said.get(r.fromMessageId) || '' } : null,
      of: r.revertsId, reverted: r.reverted, current: r.current, revertable: r.revertable }))
  }
  // (a project not moved yet: as its old rows tell it — not to be taken back)
  return (await ST.oldChanges(threadId, limit)).map(({ id, at, change: c, by }, i) => ({ id, at: c?.at || at, kind: c?.kind || 'saved', by: c?.by || by || 'assistant',
    text: c?.text || L('원칙을 저장했어요', 'Saved the principles'), from: c?.from || null, of: c?.of || null, reverted: !!c?.reverted, current: i === 0, revertable: false }))
}
// The sites the sheet offers for a habit: each browser skill's exact hosts — a habit is for one host (lib/browser.js habitHost) — never a
// sign-in host (any skill's metadata.sign_in, this app's sign-in places): confirmation review 2026-12-04 — 「Google 로그인」 was offered.
// [{ host, label }] (label: the skill's name people know)
export function habitSites() {
  const skills = browserSkills()
  const signIn = new Set(skills.flatMap((k) => hostsOf(k.signIn)))
  const out = []
  for (const k of skills) {
    for (const host of k.hosts || []) {
      if (signIn.has(host) || onPlaces(`https://${host}/`, signInPlaces()) || out.some((o) => o.host === host)) continue
      out.push({ host, label: k.label || k.name })
    }
  }
  return out
}
export async function getNote(userId, threadId) {
  // (a member of a project shared with them reads the same plan — the owner's — without editing it: lib/projectMembers.js)
  let owner = userId
  let readOnly = false
  if (!(await roomOf(userId, threadId))) {
    const t = await import('./projectMembers.js').then((PM) => PM.projectFor(userId, threadId)).catch(() => null)
    if (!t?.member || t.kind !== 'project') throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
    owner = String(t.user_id)
    readOnly = true
  }
  // (another company's project: nothing of it is shown)
  const no = PS.refusal(await PS.standingOf(threadId))
  if (no) throw no
  const row = await noteRow(owner, threadId)
  return { note: row?.note || emptyNote(), id: row?.id || null, at: row?.at || null, skills: browserSkills().map((s) => ({ name: s.name, label: s.label || s.name })), habitSites: habitSites(),
    history: await historyOf(threadId), ...(readOnly ? { readOnly: true } : {}) }
}
export async function editNote(userId, threadId, body) {
  if (!(await ownedProject(userId, threadId))) throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  // the plan the sheet was opened on: its id, or null — opened on an empty plan (no row yet) — when the sheet says so
  const based = !!body && Object.prototype.hasOwnProperty.call(body, 'baseId')
  const baseId = UUID.test(String(body?.baseId || '')) ? String(body.baseId) : null
  const r = await write(threadId, async (tx, cur) => {
    const src = body?.note || body || {}
    const draft = normalize(src)
    // (what was taken back is the server's own record: never the sheet's)
    draft.habitsOff = []
    // (a sheet that does not send the habits — an older screen — leaves them as they are; one that sends them changes them as the person did)
    if (!Object.prototype.hasOwnProperty.call(src, 'habits')) draft.habits = (cur?.note.habits || []).map((x) => ({ ...x }))
    let next = markEdited(draft, cur?.note)
    let merged = false
    let conflict = null
    // the sheet was opened on an older plan (an update, 계획에 넣기, a revert — or the first plan filled in while the sheet showed an empty one —
    // came meanwhile): only what the person changed in the sheet goes onto the plan as it is now; what came meanwhile is not taken out
    // (review PR #105 #4). Its base gone from the history: 409, reload.
    if (based && cur && !sameVersion(cur, { id: baseId })) {
      let base = emptyNote()
      if (baseId) {
        const b = await PS.changeById(threadId, baseId, tx.q)
        if (b?.subject !== ST.SUBJECT || !b.detail?.after) throw fail(409, L('그사이 원칙이 바뀌었어요. 새 원칙을 불러왔으니 다시 고쳐 주세요.', 'The principles changed meanwhile. The new principles are loaded — please make your edit again.'))
        base = normalize(b.detail.after)
      }
      const mine = diff(base, draft)
      next = applyOn(cur.note, mine, { pin: true })
      // (a habit keeps where it came from — the server's, never the sheet's: provenance)
      const from = provenances(next.habits, cur.note.habits)
      next.habits = next.habits.map((x, i) => ({ text: x.text, ...habitMeta(from[i]), ...(x.pinned ? { pinned: true } : {}) }))
      // (round 2) the purpose changed in the sheet and meanwhile elsewhere: the sheet's is not put over it silently — the rest is saved and
      // the conflict is said, with both purposes (the person writes it again on the plan as it is now)
      if (mine.intent && !same(cur.note.intent, base.intent) && !same(cur.note.intent, mine.intent.to)) conflict = { intent: { mine: mine.intent.to, now: cur.note.intent } }
      // (round 2) a list that filled up meanwhile with pinned items: the person's new item would be the one dropped while the history said it
      // was added — the save is refused with the list named, the sheet keeps the edit (the person takes one out and saves again)
      for (const k of Object.keys(LISTS)) {
        if (next[k].length > LISTS[k][0] && next[k].every((x) => x.pinned)) {
          const what = { constraints: L('지킬 것', 'Keep to'), decisions: L('정한 것', 'Decided'), deliverables: L('만들 것', 'Deliverables'), habits: L('브라우저 습관', 'Browser habits') }[k]
          throw Object.assign(fail(409, L(`그사이 「${what}」이 고정 항목으로 가득 차서 저장하지 못했어요(${LISTS[k][0]}개). 하나를 빼고 다시 저장해 주세요.`, `Meanwhile "${what}" filled up with pinned items (${LISTS[k][0]}). Take one out and save again.`)), { code: 'full', list: k })
        }
      }
      merged = true
    }
    // (a tool keeps its why · when · modified — the server's, never the sheet's: what the sheet sent of them is dropped, carryTools gives the earlier ones)
    next.tools = carryTools(next.tools.map(({ why: _w, how_to_apply: _a, modified: _m, ...t }) => t), cur?.note)
    // (a habit the person wrote in the sheet themselves: who and when — as one the AI kept says whose approval it came from; how it came is
    // none — the person wrote it)
    next.habits = (next.habits || []).map((x) => (x.by ? x : { ...x, by: String(userId).slice(0, 64), at: x.at || new Date().toISOString(), modified: x.modified || new Date().toISOString() }))
    // (what they took out is not learned again, what they put back is no longer taken back — offAfter)
    next.habitsOff = offAfter(cur?.note, next)
    const d = diff(cur?.note, next)
    // (nothing changed: no new row — the history only holds changes)
    if (cur && !changed(d)) return { is: cur, merged, conflict }
    return { merged, conflict, put: await ST.writePlan(tx, cur, next, { upTo: cur?.note.upTo || await lastMessageId(threadId, tx.q), change: changeOf(d, { kind: 'edit', by: 'person' }), user: userId }) }
  })
  const is = r.put ? await told(userId, threadId, r.put) : r.is
  return { note: is.note, id: is.id, at: is.at, merged: r.merged, conflict: r.conflict, history: await historyOf(threadId) }
}
// The purpose alone, as the person confirmed it with the project's goals (lib/projectGoals.js put — in its transaction, so that neither is kept
// without the other). was: the purpose they had been shown; another one there by now is not written over silently — 409 with it, to press again on.
export async function writeIntent(tx, userId, intent, { was, upTo = null } = {}) {
  const cur = await ST.openPlan(tx), now = cur?.note.intent || ''
  if (same(now, intent)) return null
  if (was !== undefined && !same(now, was)) throw Object.assign(fail(409, L(`그사이 프로젝트 원칙의 목적이 「${now || '빈칸'}」(으)로 바뀌었어요. 적은 목적으로 바꾸려면 「이대로 정하기」를 한 번 더 눌러 주세요.`, `The purpose in the project's principles changed meanwhile to "${now || '(empty)'}". To put yours in its place, press "Set these goals" once more.`)), { code: 'purpose_changed', purpose: now })
  const next = markEdited(normalize({ ...(cur?.note || emptyNote()), intent }), cur?.note)
  return ST.writePlan(tx, cur, next, { upTo: cur?.note.upTo || upTo, change: changeOf(diff(cur?.note, next), { kind: 'edit', by: 'person' }), user: userId })
}
export const tellPlan = told
// 「되돌리기」 on one entry of the history (and on a change chip): the plan goes back to the one before that change when it is the newest;
// when later changes came after it, only what that change did is taken back. The revert is a change of its own in the history, and the entry and
// its chips say it was taken back. (design P2: 「the note returns to its previous row」; 2026-11-27: every change can be reverted)
// changeId: the change's id. (one made before the principles moved to the tables is only told)
export async function revertChange(userId, threadId, changeId) {
  if (!(await ownedProject(userId, threadId))) throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  const saved = await write(threadId, async (tx, cur) => {
    const ch = await PS.changeById(threadId, changeId, tx.q)
    if (ch?.subject !== ST.SUBJECT) throw fail(404, L('바뀐 기록을 찾지 못했어요.', "This change couldn't be found."))
    if (ch.legacyRowId) throw PS.movedChange()
    if (ch.kind === 'revert') throw fail(400, L('되돌릴 수 없는 기록이에요.', "This entry can't be reverted."))
    if (ch.reverted) throw fail(409, L('이미 되돌렸어요.', 'Already undone.'), 'already_reverted')
    if (!ch.revertable) throw fail(400, L('되돌릴 수 없는 기록이에요.', "This entry can't be reverted."))
    const next = ch.current && ch.detail.before ? normalize(ch.detail.before) : undoOn(cur?.note || emptyNote(), ch.detail)
    // (a habit this takes out is taken back: not learned again on its site — offAfter; one it brings back is no longer taken back)
    next.habitsOff = offAfter(cur?.note, next)
    // (the messages that change read stay read: the next update does not put back what was just taken out — cur's upTo)
    return ST.writePlan(tx, cur, next, { upTo: cur?.note.upTo, user: userId,
      change: changeOf(diff(cur?.note, next), { kind: 'revert', by: 'person', of: ch.id, text: L(`되돌렸어요: ${clean(ch.text, 100)}`, `Undid: ${clean(ch.text, 100)}`) }) })
  })
  await told(userId, threadId, saved)
  return { note: saved.note, id: saved.id, history: await historyOf(threadId) }
}
// 「되돌리기」 by the change chip's own id: the change that chip points at (revertChange). A chip of before the move has none
export async function undoChange(userId, threadId, chipId) {
  if (!(await ownedProject(userId, threadId))) throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  const [chip] = UUID.test(String(chipId || '')) ? await q(`select content from pro_messages where id=$1 and thread_id=$2 and kind='chip' and (content ? 'projectChange' or content ? 'planChange')`, [chipId, threadId]) : []
  if (!chip) throw fail(404, L('칩을 찾지 못했어요.', "This chip couldn't be found."))
  if (!chip.content.projectChange) throw PS.movedChange()
  return revertChange(userId, threadId, chip.content.projectChange.changeId)
}

// a web address without its query or fragment (a signed one's signature is never kept — as lib/craftLive.js openDocOf keeps it), or null
const webAddress = (u) => {
  try { const x = new URL(String(u || '')); return x.protocol === 'http:' || x.protocol === 'https:' ? `${x.origin}${x.pathname}`.slice(0, 500) : null } catch { return null }
}
// 「지금 반영하기」 (2026-12-05 녹화 — open-doc-request-is-task): words that went only into the principles, in a room where there was something to
// apply them to (the document open on the page when they were sent, or an output of the last days — lib/agent.js), get a button on their chip.
// The chip keeps it: content.projectChange.apply (an old chip: planChange.apply) {state: offered | applied, said: the person's message, doc: that document (no signed query)}.
// → the chip as it is now, or null (not a plan chip of this room)
const CHIP = `(case when jsonb_typeof(content->'projectChange') = 'object' then 'projectChange' when jsonb_typeof(content->'planChange') = 'object' then 'planChange' end)`
export async function offerApply(userId, threadId, chipId, { said, doc = null } = {}) {
  if (!UUID.test(String(chipId || '')) || !UUID.test(String(said || ''))) return null
  const keep = doc?.file ? { file: clean(doc.file, 200), ...(doc.editor ? { editor: String(doc.editor).slice(0, 20) } : {}), ...(UUID.test(String(doc.msgId || '')) ? { msgId: String(doc.msgId) } : {}),
    ...(webAddress(doc.url) ? { url: webAddress(doc.url) } : {}) } : null
  const [chip] = await q(`update pro_messages m set content = jsonb_set(m.content, array[${CHIP}, 'apply'], $3::jsonb) from pro_threads t
    where m.id=$1 and m.thread_id=$2 and t.id = m.thread_id and t.user_id=$4 and m.kind='chip' and ${CHIP} is not null
    returning m.*`, [chipId, threadId, JSON.stringify({ state: 'offered', said: String(said), ...(keep ? { doc: keep } : {}) }), userId])
  if (chip) emit(userId, 'message', chip)
  return chip || null
}
// The button pressed: the chip is taken once — only a chip still offered turns applied, in one update, so two presses (on two servers too)
// start one run. → { chip, said: the person's words, doc } · 404 (not this person's project, no such chip, no button on it) · 409 (pressed)
export async function claimApply(userId, threadId, chipId) {
  if (!(await ownedProject(userId, threadId))) throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  if (!UUID.test(String(chipId || ''))) throw fail(404, L('칩을 찾지 못했어요.', "This chip couldn't be found."))
  const [chip] = await q(`update pro_messages set content = jsonb_set(jsonb_set(content, array[${CHIP}, 'apply', 'state'], '"applied"'::jsonb), array[${CHIP}, 'apply', 'at'], to_jsonb(now()))
    where id=$1 and thread_id=$2 and kind='chip' and content->${CHIP}->'apply'->>'state' = 'offered' returning *`, [chipId, threadId])
  if (!chip) {
    const [was] = await q(`select content->${CHIP}->'apply'->>'state' as state from pro_messages where id=$1 and thread_id=$2 and kind='chip'`, [chipId, threadId])
    if (was?.state === 'applied') throw fail(409, L('이미 반영을 시작했어요.', 'Already started.'))
    throw fail(404, L('칩을 찾지 못했어요.', "This chip couldn't be found."))
  }
  const ap = (chip.content.projectChange || chip.content.planChange).apply
  const [m] = await q(`select content from pro_messages where id=$1 and thread_id=$2 and role='user'`, [ap.said, threadId])
  const said = String(m?.content?.text || '').trim()
  if (!said) {
    await releaseApply(userId, threadId, chipId)
    throw fail(404, L('보낸 메시지를 찾지 못했어요.', "The message it came from couldn't be found."))
  }
  emit(userId, 'message', chip)
  return { chip, said, doc: ap.doc || null }
}
// the run could not start: the button comes back (the same request — a server that died meanwhile leaves it pressed, as any turn it held)
export async function releaseApply(userId, threadId, chipId) {
  const [chip] = await q(`update pro_messages set content = jsonb_set(content, array[${CHIP}, 'apply', 'state'], '"offered"'::jsonb)
    where id=$1 and thread_id=$2 and kind='chip' and content->${CHIP}->'apply'->>'state' = 'applied' returning *`, [chipId, threadId]).catch(() => [])
  if (chip) emit(userId, 'message', chip)
  return chip || null
}

// tests: backfills in flight
export const _test = { filling, rawText, failedUntil }

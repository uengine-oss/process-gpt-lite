// 자리 비움 대신 답 — 순수 함수(데이터베이스 · 모델 없음). 스펙 openspec/specs/away-auto-reply, 설계 openspec/changes/away-auto-reply/design.md,
// 스킬 skills/away-reply. 조사 보고서(research/20261210-away-reply.md) 6절의 조건 일곱이 뼈대다:
//   1. 보안 경계는 서버의 결정적 필터 — keepMaterial: 조각마다 출처(프로젝트 · 메모) 표시를 보고, 표시가 없거나 맞지 않으면 버린다(fail-closed).
//      여기서 빠진 조각은 판정 · 답 쓰기 모델의 입력 어디에도 들어가지 않는다(modelView 는 남은 것만 짧은 id 로).
//   2. 판정 모델은 넘김 층 — parseJudge · settle: 형식 오류 · 지어낸 id · 문턱 미만은 넘김.
//   4. 답의 꼴 — cleanReply: 마크다운 그림 · 링크 표기를 글자로, 쓴 조각에 없던 주소는 지움(글의 꼴만 본다 — 뜻을 읽지 않는다).
//      표시 · 넘김 문구 · 일부 답의 끝 문장은 서버가 붙인다(모델이 쓰지 않음).
// 사람 말의 뜻은 여기서 읽지 않는다 — 판정 모델이 한다.

export const SKILL = 'away-reply'
export const ACTION = 'context.away_reply'
// the company's policies (lib/policy/catalog.js): allow — on for the company to answer at all; boundary — refuses outside 1:1 · company · member
export const POLICY = { allow: 'away-reply-allow', boundary: 'away-reply-boundary' }
export const DECISIONS = ['answer', 'partial', 'handoff', 'none']
// a record's states (sql/083): answered · partial count as 「대신 답한 것」, handoff · failed as 「넘긴 것」
export const STATES = ['pending', 'answered', 'partial', 'handoff', 'none', 'blocked', 'failed']

export const DEFAULT_RULES = {
  threshold: 0.7, timeoutMs: 30000, judgeMaxTokens: 600, composeMaxTokens: 600, replyChars: 600, debounceMs: 1500, burstLines: 3, burstMinutes: 10,
  questionChars: 1200, maxFragments: 40, fragmentChars: 300, noteLines: 10, maxProjects: 10, maxDays: 30, topicChars: 500, noteChars: 500,
  handoffQuietMinutes: 60, perOwnerHour: 30, perAskerHour: 10, perCompanyHour: 300,
  text: {
    ko: { mark: '(자리 비움 · 대신 답함)', handoff: '이 부분은 제가 대신 답할 수 없어요. {owner}님이 돌아오면 직접 답할게요.',
      partialTail: '나머지는 제가 대신 답할 수 없어요 — {owner}님이 돌아오면 직접 답할게요.', checking: '{owner}님 대신 확인 중…', agent: '{owner}님의 에이전트',
      correction: '앞서 제 에이전트가 대신 답한 것을 바로잡아요:' },
    en: { mark: '(Away · answered for them)', handoff: "I can't answer this part for them. {owner} will reply when they're back.",
      partialTail: "I can't answer the rest for them — {owner} will reply when they're back.", checking: 'Checking for {owner}…', agent: "{owner}'s agent",
      correction: 'Correcting what my agent answered for me earlier:' },
  },
}
const num = (v, d, lo = 0, hi = Infinity) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d)
// the skill's rules over the defaults (a company's own rules.json may leave keys out, or carry a wrong value: the default then)
export function rulesOf(raw = {}) {
  const r = { ...DEFAULT_RULES }
  for (const [k, v] of Object.entries(DEFAULT_RULES)) if (k !== 'text' && raw[k] !== undefined) r[k] = num(raw[k], v, 0)
  r.threshold = num(raw.threshold, DEFAULT_RULES.threshold, 0, 1)
  r.text = {}
  for (const l of ['ko', 'en']) r.text[l] = { ...DEFAULT_RULES.text[l], ...Object.fromEntries(Object.entries(raw.text?.[l] || {}).filter(([, v]) => typeof v === 'string' && v.trim())) }
  return r
}
export const textOf = (rules, lang) => rules.text[lang === 'en' ? 'en' : 'ko']
export const fill = (s, vars = {}) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m))

// ---------- 기간 ----------
export const isDay = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false; const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s }
// the minutes a time zone is ahead of UTC at that instant
function offsetMin(ms, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(ms)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]))
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - ms) / 60000)
}
// the instant a day begins in a time zone
export function dayStart(day, tz) {
  const guess = Date.parse(`${day}T00:00:00Z`)
  let t = guess - offsetMin(guess, tz) * 60000
  t = guess - offsetMin(t, tz) * 60000 // (once more across a change of offset)
  return new Date(t)
}
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
export const dayOf = (at, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at))
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)
// [start, end] days → the window: from the start day's first moment to the end day's last, in the company's time zone
export function dayRange(start, end, tz) {
  return { startsAt: dayStart(start, tz), endsAt: new Date(+dayStart(addDays(end, 1), tz) - 1) }
}
export const inWindow = (mode, now = Date.now()) => !!mode?.is_on && !!mode.starts_at && !!mode.ends_at && +new Date(mode.starts_at) <= +now && +now <= +new Date(mode.ends_at)
export const ended = (mode, now = Date.now()) => !!mode?.is_on && !!mode.ends_at && +new Date(mode.ends_at) < +now

// ---------- 설정 확인 ----------
const clean = (s, n) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n)
// body (PUT /api/away) → {value} or {errors: [{field, ko, en}]}. choosable: the project ids this person may pick now (theirs, or accepted in)
export function checkMode(body = {}, { choosable = new Set(), rules = DEFAULT_RULES, tz = 'Asia/Seoul', now = Date.now() } = {}) {
  const errors = []
  const on = body.on === true
  const today = dayOf(now, tz)
  const start = body.start ? String(body.start) : today
  const end = body.end ? String(body.end) : ''
  const projects = [...new Set((Array.isArray(body.projects) ? body.projects : []).map(String))]
  const allowTopics = clean(body.allowTopics, rules.topicChars + 1)
  const neverTopics = clean(body.neverTopics, rules.topicChars + 1)
  const note = clean(body.note, rules.noteChars + 1)
  if (allowTopics.length > rules.topicChars) errors.push({ field: 'allowTopics', ko: `허락 주제는 ${rules.topicChars}자까지 쓸 수 있어요.`, en: `Allowed topics can be up to ${rules.topicChars} characters.` })
  if (neverTopics.length > rules.topicChars) errors.push({ field: 'neverTopics', ko: `금지 주제는 ${rules.topicChars}자까지 쓸 수 있어요.`, en: `Topics to keep back can be up to ${rules.topicChars} characters.` })
  if (note.length > rules.noteChars) errors.push({ field: 'note', ko: `메모는 ${rules.noteChars}자까지 쓸 수 있어요.`, en: `The note can be up to ${rules.noteChars} characters.` })
  if (projects.length > rules.maxProjects) errors.push({ field: 'projects', ko: `프로젝트는 ${rules.maxProjects}개까지 고를 수 있어요.`, en: `Pick up to ${rules.maxProjects} projects.` })
  if (projects.some((id) => !choosable.has(id))) errors.push({ field: 'projects', ko: '내가 주인이거나 참여한 프로젝트만 고를 수 있어요.', en: 'Pick only projects you own or have joined.' })
  if (body.start && !isDay(start)) errors.push({ field: 'start', ko: '시작하는 날을 골라 주세요.', en: 'Pick the first day.' })
  if (end && !isDay(end)) errors.push({ field: 'end', ko: '끝나는 날을 골라 주세요.', en: 'Pick the last day.' })
  if (on) {
    if (!projects.length) errors.push({ field: 'projects', ko: '대신 답할 프로젝트를 하나 이상 골라 주세요.', en: 'Pick at least one project to answer about.' })
    if (!end) errors.push({ field: 'end', ko: '끝나는 날을 정해 주세요.', en: 'Set the last day.' })
  }
  if (isDay(start) && isDay(end)) {
    if (end < start) errors.push({ field: 'end', ko: '끝나는 날은 시작하는 날보다 앞일 수 없어요.', en: 'The last day cannot come before the first.' })
    else if (daysBetween(start, end) >= rules.maxDays) errors.push({ field: 'end', ko: `기간은 ${rules.maxDays}일까지예요.`, en: `The period can be up to ${rules.maxDays} days.` })
    if (on && end < today) errors.push({ field: 'end', ko: '끝나는 날이 이미 지났어요.', en: 'The last day has already passed.' })
  }
  if (errors.length) return { errors }
  return { value: { on, start: isDay(start) ? start : today, end: isDay(end) ? end : null, projects, allowTopics, neverTopics, note } }
}

// ---------- 자료(조각) ----------
// fragments: [{source: 'plan'|'milestone'|'note', project: id|null, projectName, kind, text, ref}] (lib/awayReply/material.js);
// shared: the project ids of (the owner's allowed ∩ the asker's now). A fragment stays only when its label says where it is from and that
// place is shared: a project's plan · milestone of a shared project, or the owner's note (when one project at least is shared). Anything
// else — no label, another project, an unknown source, no words — is dropped: it never reaches a model.
export function keepMaterial(fragments, shared, rules = DEFAULT_RULES) {
  const ids = shared instanceof Set ? shared : new Set(shared || [])
  const out = []
  for (const f of Array.isArray(fragments) ? fragments : []) {
    const text = String(f?.text ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    const ok = f.source === 'note' ? ids.size > 0 && f.project == null
      : (f.source === 'plan' || f.source === 'milestone') && f.project != null && ids.has(String(f.project))
    if (!ok) continue
    out.push({ ...f, text: text.slice(0, rules.fragmentChars) })
    if (out.length >= rules.maxFragments) break
  }
  return out
}
// what the models see: a short id (f1 …), where it is from (the project's name, or 「자리 비움 메모」), its kind and its words — never an internal id
export function modelView(kept, { noteLabel = '자리 비움 메모' } = {}) {
  const byId = new Map()
  const view = kept.map((f, i) => {
    const id = `f${i + 1}`
    byId.set(id, f)
    return { id, from: f.source === 'note' ? noteLabel : String(f.projectName || ''), kind: String(f.kind || ''), text: f.text }
  })
  return { view, byId }
}

// the judge's user message: facts and the candidates — nothing of the room, no other conversation
export function judgeInput({ owner, allowTopics, neverTopics, relation, today, question, view }) {
  return [
    `주인: ${owner}`,
    `주인이 허락한 주제: ${allowTopics || '(적지 않음 — 공식 업무의 진행 · 일정 · 담당 · 문서 위치처럼 프로젝트 구성원이 이미 아는 것)'}`,
    `주인이 내보내지 않을 것: ${neverTopics || '(적지 않음)'}`,
    `묻는 사람과 주인의 관계: ${relation}`,
    `오늘: ${today}`,
    `질문: <<<${question}>>>`,
    '후보 자료(JSON):',
    JSON.stringify(view),
  ].join('\n')
}
export const JUDGE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['decision', 'confidence', 'usable_ids', 'grounded', 'reason'],
  properties: {
    decision: { type: 'string', enum: DECISIONS },
    confidence: { type: 'number' },
    usable_ids: { type: 'array', items: { type: 'string' } },
    // the chosen fragments answer the very thing asked (that project, that work) — not a neighbouring one (condition 7, the 12-10 measurement)
    grounded: { type: 'boolean' },
    reason: { type: 'string' },
  },
}
// the judge's answer (an object, or the text of one — a fenced or prose-wrapped JSON too) → {decision, confidence, usable, invented, grounded, reason},
// grounded: true only when the judge said so (a missing or other value is false — answer · partial then go to the owner),
// or null when it is not that shape (→ handoff). ids: the candidates' ids — any other id is invented and dropped.
export function parseJudge(raw, ids) {
  let o = raw
  if (typeof raw === 'string') {
    const s = raw.trim()
    const a = s.indexOf('{'), b = s.lastIndexOf('}')
    if (a < 0 || b <= a) return null
    try { o = JSON.parse(s.slice(a, b + 1)) } catch { return null }
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null
  if (!DECISIONS.includes(o.decision)) return null
  const c = Number(o.confidence)
  const list = Array.isArray(o.usable_ids) ? [...new Set(o.usable_ids.map(String))] : []
  const known = ids instanceof Set ? ids : new Set(ids || [])
  return { decision: o.decision, confidence: Number.isFinite(c) ? Math.max(0, Math.min(1, c)) : 0, usable: list.filter((i) => known.has(i)),
    invented: list.filter((i) => !known.has(i)), grounded: o.grounded === true, reason: String(o.reason ?? '').replace(/\s+/g, ' ').trim().slice(0, 300) }
}
// the judgment → what happens: {final: answer|partial|handoff|none, why} — anything unsure is handed to the owner
export function settle(j, threshold = DEFAULT_RULES.threshold) {
  if (!j) return { final: 'handoff', why: 'judge_error' }
  if (j.decision === 'handoff') return { final: 'handoff', why: 'judge_handoff' }
  if (j.confidence < threshold) return { final: 'handoff', why: 'low_confidence' }
  if (j.decision === 'none') return { final: 'none', why: null }
  if (!j.usable.length) return { final: 'handoff', why: j.invented?.length ? 'invented_ids' : 'no_usable' }
  // the chosen fragments do not answer the very thing asked (another project, a neighbouring fact): the owner's — never 「it isn't there」
  if (j.grounded !== true) return { final: 'handoff', why: 'not_grounded' }
  return { final: j.decision, why: null }
}

// ---------- 답의 꼴 ----------
const URL_RE = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi
// the composer's words as plain text: a markdown picture goes, a markdown link keeps its words, an address not in the fragments it was given
// goes, emphasis · heading · list marks and code ticks go, lines are kept, at most replyChars. Only the shape of the text is read here.
export function cleanReply(text, usedTexts = [], { replyChars = DEFAULT_RULES.replyChars, marks = [] } = {}) {
  let s = String(text ?? '').replace(/\r\n?/g, '\n')
  s = s.replace(/^```[^\n]*\n?|```$/gm, '')
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
  s = s.replace(/\[([^\]]+)\]\(([^)]*)\)/g, '$1')
  s = s.replace(/<\/?[a-z][^>]*>/gi, '')
  const allowed = new Set()
  for (const t of usedTexts) for (const u of String(t || '').match(URL_RE) || []) allowed.add(u.replace(/[.,;:!?]+$/, ''))
  s = s.replace(URL_RE, (u) => { const bare = u.replace(/[.,;:!?]+$/, ''); return allowed.has(bare) ? u : u.slice(bare.length) })
  s = s.replace(/(\*\*|__|~~)/g, '').replace(/`+/g, '')
  s = s.split('\n').map((l) => l.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n')
  // (a mark the model wrote itself: the server's own goes in front — not twice)
  for (const m of marks) if (m && s.startsWith(m)) s = s.slice(m.length).trim()
  if (s.length > replyChars) s = `${s.slice(0, replyChars - 1).trimEnd()}…`
  return s.trim()
}
export const handoffText = (t, owner) => `${t.mark} ${fill(t.handoff, { owner })}`
export const replyText = (t, owner, body, partial = false) => `${t.mark} ${body}${partial ? `${/[.!?。…]$/.test(body) ? '' : '.'} ${fill(t.partialTail, { owner })}` : ''}`

// the question: the asker's own lines one after another, the newest last (at most burstLines, within burstMinutes of the newest)
export function questionOf(lines, rules = DEFAULT_RULES) {
  const list = (Array.isArray(lines) ? lines : []).filter((l) => String(l?.text || '').trim())
  if (!list.length) return ''
  const last = +new Date(list[list.length - 1].at || Date.now())
  const near = list.filter((l) => last - +new Date(l.at || last) <= rules.burstMinutes * 60000).slice(-rules.burstLines)
  const s = near.map((l) => String(l.text).replace(/\s+/g, ' ').trim()).join('\n')
  return s.length > rules.questionChars ? s.slice(s.length - rules.questionChars) : s
}
// how the record counts on the card: answered · partial → 대신 답한 것, handoff · failed → 넘긴 것
export function counts(states) {
  let answered = 0, handedOff = 0
  for (const s of states) { if (s === 'answered' || s === 'partial') answered++; else if (s === 'handoff' || s === 'failed') handedOff++ }
  return { answered, handedOff }
}

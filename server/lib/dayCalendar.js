// 요일은 날짜로 계산한다 — 2026-12-11 대시보드 요청(change weekday-from-date): 「요일이 질못됨. 입력단계에서 잘못 입력되었더라도 날짜기준으로
// 정확한 요일계산필요」. 서버가 회사 시간대의 오늘과 몇 달 치 날짜별 요일을 계산해, 모델에게 주는 달력 블록으로 만든다.
//   weekdayIndex · weekdayName   — 'YYYY-MM-DD' → 0(일) … 6(토) · 「금」 / "Fri"
//   todayOf · todayText          — 회사 시간대의 오늘 · 「2026-12-11(금) · Asia/Seoul」
//   monthLines                   — 「2026-12 | 1(화) 2(수) … 6(일) / 7(월) …」 — 달마다 한 줄, 주는 월요일에 시작
//   calendarBlock                — 머리말 · 오늘 · 달력 · 지시(스킬의 prompts) 한 덩어리
//   turnCalendar · readCalendar  — 에이전트 턴에 붙이는 것 · 날짜를 읽는 모델 호출에 붙이는 것(스킬 weekday-calendar 의 범위와 지시)
//   saidMismatch                 — 모델이 답한 「글에 적힌 요일」(0~6)이 날짜의 요일과 다르면 그 숫자, 아니면 null
// 글에서 날짜나 요일을 찾는 일은 여기서 하지 않는다(정규식 · 낱말 목록 금지 — 모델이 읽는다). 여기는 날짜 → 요일 계산만 한다.
// 서버의 요일 계산은 여기 한 곳이다: projectMilestones.weekday · dayOf 는 이것을 다시 내보내고, calendarEvent.whenText · agenda(read · store ·
// trip)의 요일도 여기서 얻는다(spec-check B1 — 같은 계산을 두 벌 두지 않는다). 맨 위에서 가져오는 것은 lang.js 뿐이라(스킬은 필요할 때 읽는다)
// 순수 모듈인 calendarEvent.js 도 가져다 쓴다.
import { isEn } from './lang.js'

export const SKILL = 'weekday-calendar'
export const DEFAULTS = { turns: true, monthsBefore: 1, monthsAfter: 3, browserMonthsAfter: 1 }
export const TZ = () => process.env.PRO_TZ || 'Asia/Seoul'
const KO = ['일', '월', '화', '수', '목', '금', '토']
const EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

// a calendar day that exists, written YYYY-MM-DD → its weekday 0 (Sun) … 6 (Sat), else null
export function weekdayIndex(day) {
  const m = DAY.exec(String(day ?? ''))
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = new Date(Date.UTC(y, mo - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
  return t.getUTCDay()
}
export const weekdayName = (day, en = isEn()) => { const i = weekdayIndex(day); return i === null ? '' : (en ? EN : KO)[i] }
// a weekday number as written (0–6) → its short name
export const nameOfIndex = (i, en = isEn()) => (Number.isInteger(i) && i >= 0 && i <= 6 ? (en ? EN : KO)[i] : '')
// 「2026-12-18(금)」 · "2026-12-18 (Fri)"
export const dayWithWeekday = (day, en = isEn()) => { const w = weekdayName(day, en); return w ? (en ? `${day} (${w})` : `${day}(${w})`) : String(day ?? '') }

const validTz = (tz) => { if (!tz || typeof tz !== 'string') return null; try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz } catch { return null } }
// the day a moment falls on in a time zone (the company's by default)
export const todayOf = (now = Date.now(), tz = TZ()) => new Intl.DateTimeFormat('en-CA', { timeZone: validTz(tz) || 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
// 「2026-12-11(금) · Asia/Seoul」
export const todayText = ({ now = Date.now(), tz = TZ(), en = isEn() } = {}) => `${dayWithWeekday(todayOf(now, tz), en)} · ${validTz(tz) || 'Asia/Seoul'}`

const pad = (n) => String(n).padStart(2, '0')
// one month as a line: 「2026-12 | 1(화) 2(수) 3(목) 4(금) 5(토) 6(일) / 7(월) …」 — 「/」 before every Monday but the first day
export function monthLine(y, m, en = isEn()) {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const parts = []
  for (let d = 1; d <= days; d++) {
    const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    parts.push(`${d > 1 && w === 1 ? '/ ' : ''}${d}(${(en ? EN : KO)[w]})`)
  }
  return `${y}-${pad(m)} | ${parts.join(' ')}`
}
// a count of months from the skill: a number is brought within 0…max (-3 → 0, 100 → max); anything else is the default
export const clampMonths = (v, max, dflt) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : dflt }
// the months from `before` months back to `after` months ahead of today's month
export function monthLines({ now = Date.now(), tz = TZ(), en = isEn(), before = DEFAULTS.monthsBefore, after = DEFAULTS.monthsAfter } = {}) {
  const [y, m] = todayOf(now, tz).split('-').map(Number)
  const out = []
  const b = clampMonths(before, 12, DEFAULTS.monthsBefore), a = clampMonths(after, 24, DEFAULTS.monthsAfter)
  for (let k = -b; k <= a; k++) {
    const t = new Date(Date.UTC(y, m - 1 + k, 1))
    out.push(monthLine(t.getUTCFullYear(), t.getUTCMonth() + 1, en))
  }
  return out
}

// The block a model reads: a head, today, the months, then what to do with them (the skill's words — instruction).
export function calendarBlock({ now = Date.now(), tz = TZ(), en = isEn(), before = DEFAULTS.monthsBefore, after = DEFAULTS.monthsAfter, instruction = '' } = {}) {
  const head = en ? "[Calendar — weekdays the server computed from the dates (the company's time zone)]" : '[달력 — 서버가 날짜로 계산한 요일(회사 시간대)]'
  const today = `${en ? 'Today' : '오늘'}: ${todayText({ now, tz, en })}`
  const weeks = en ? '(Weeks start on Monday; "/" marks a new week.)' : '(주는 월요일에 시작하고 「/」가 새 주다.)'
  return [head, today, weeks, ...monthLines({ now, tz, en, before, after }), String(instruction || '').trim()].filter(Boolean).join('\n')
}

// the skill (range and words — a company may change them); its bundled version when it cannot be read
let bundledSkill = null
export async function calendarSkill() {
  try {
    const { skillPack } = await import('./skillPack.js')
    const s = await skillPack(SKILL)
    return { ...s, rules: { ...DEFAULTS, ...(s.rules || {}) } }
  } catch {
    bundledSkill ||= { name: SKILL, source: 'bundled', rules: { ...DEFAULTS }, prompts: {} }
    return bundledSkill
  }
}
const promptOf = (sk, name, en) => String((en && sk?.prompts?.[`${name}-en`]) || sk?.prompts?.[name] || '').trim()

// What an agent's turn gets (lib/agent.js delegate): today and the months around it, and the skill's turn.md — '' when the skill turns it off.
export async function turnCalendar({ now = Date.now(), tz = TZ(), en = isEn(), skill = null } = {}) {
  const sk = skill || await calendarSkill()
  if (sk.rules.turns === false) return ''
  return calendarBlock({ now, tz, en, before: sk.rules.monthsBefore, after: sk.rules.monthsAfter, instruction: promptOf(sk, 'turn', en) })
}
// What a model call that reads or writes dates gets (milestones, plans, mail events, the project's plan …): the skill's read.md.
// tz: the zone that call already uses (a plan's · a mail event's: the person's); after: months ahead when the caller keeps its own range
// (the milestones — project-milestones calendarMonths); use 'browser': this month and browserMonthsAfter
export async function readCalendar({ now = Date.now(), tz = TZ(), en = isEn(), skill = null, use = 'read', after = null } = {}) {
  const sk = skill || await calendarSkill()
  const R = sk.rules
  const ahead = after ?? (use === 'browser' ? R.browserMonthsAfter : R.monthsAfter)
  const before = use === 'browser' ? 0 : R.monthsBefore
  return calendarBlock({ now, tz, en, before, after: ahead, instruction: promptOf(sk, 'read', en) })
}
// the same, never failing: '' when even that cannot be made (a model call goes on without it)
export const readCalendarSafe = (opts) => readCalendar(opts).catch(() => '')

// The weekday the model said was written beside a date (0–6, or null) against the date's own: the written one when they differ, else null.
export function saidMismatch(day, said) {
  const n = said === null || said === undefined || said === '' ? NaN : Number(said)
  if (!Number.isInteger(n) || n < 0 || n > 6) return null
  const w = weekdayIndex(day)
  return w === null || w === n ? null : n
}

// 프로젝트 마일스톤 — the panel's days (server lib/projectMilestones.js keeps the list; ProjectMilestones.vue shows it). Pure: a day's label as the
// other columns write a day (「12. 18.(금)」 — whenText's 「12. 2.」 with its weekday), where an item stands against today (past · today · soon ·
// later), and which rows a folded list shows. A day is YYYY-MM-DD, the company's day (the server says which day today is).
import { ro } from './josa.js'
const WEEK = { ko: ['일', '월', '화', '수', '목', '금', '토'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parts = (day) => String(day || '').split('-').map(Number)
const utc = (day) => { const [y, m, d] = parts(day); return Date.UTC(y, m - 1, d) }
export const isDay = (s) => {
  const [y, m, d] = parts(s)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000)
// this browser's day, when the server did not say (YYYY-MM-DD)
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const weekday = (day, en = false) => WEEK[en ? 'en' : 'ko'][new Date(utc(day)).getUTCDay()]
// the weekday the source text wrote that the day does not have (2026-12-11 change weekday-from-date — the server keeps it as said
// {weekday?, endWeekday?}, 0 Sun … 6 Sat): 「글에는 (목)으로 적혀 있었어요 — 12. 18.은 (금)」 · "The text said (Thu) — Dec 18 is a (Fri)"; '' when none
export function saidNote(it, { today = localDay(), en = false } = {}) {
  const s = it?.said
  if (!s || typeof s !== 'object') return ''
  const start = Number.isInteger(s.weekday) && s.weekday >= 0 && s.weekday <= 6
  const day = start ? it.date : it.end
  const w = start ? s.weekday : s.endWeekday
  if (!isDay(day) || !Number.isInteger(w) || w < 0 || w > 6) return ''
  const was = WEEK[en ? 'en' : 'ko'][w]
  const [y, m, d] = parts(day)
  const other = String(y) !== String(today).slice(0, 4)
  const bare = en ? `${MONTH[m - 1]} ${d}${other ? `, ${y}` : ''}` : `${other ? `${y}. ` : ''}${m}. ${d}.`
  return en ? `The text said (${was}) — ${bare} is a (${weekday(day, true)})` : `글에는 (${was})${ro(was)} 적혀 있었어요 — ${bare}은 (${weekday(day)})`
}
// the label in two pieces, so the panel can put another year's on its own small line above the day (the day column stays narrow):
// { year: '2027. ', main: '3. 18.(목)' } — this year's has no year; English { year: '2027', main: 'Mar 18 (Thu)' }
export function dayParts(day, { today = localDay(), en = false } = {}) {
  if (!isDay(day)) return { year: '', main: '' }
  const [y, m, d] = parts(day)
  const other = String(y) !== String(today).slice(0, 4)
  return en ? { year: other ? String(y) : '', main: `${MONTH[m - 1]} ${d} (${weekday(day, true)})` } : { year: other ? `${y}. ` : '', main: `${m}. ${d}.(${weekday(day)})` }
}
// 「12. 18.(금)」, the year when it is not this year's (「2027. 3. 18.(목)」); English 「Dec 18 (Fri)」
export function dayLabel(day, { today = localDay(), en = false } = {}) {
  if (!isDay(day)) return ''
  const [y, m, d] = parts(day)
  const other = String(y) !== String(today).slice(0, 4)
  return en ? `${MONTH[m - 1]} ${d}${other ? `, ${y}` : ''} (${weekday(day, true)})` : `${other ? `${y}. ` : ''}${m}. ${d}.(${weekday(day)})`
}
// the last day of a span: 「~ 12. 20.(일)」 (the month left out when it is the same — 「~ 20.(일)」)
export function endLabel(it, { today = localDay(), en = false } = {}) {
  if (!it?.end || it.end === it.date || !isDay(it.end)) return ''
  const [y, m] = parts(it.date)
  const [y2, m2, d2] = parts(it.end)
  if (y === y2 && m === m2) return en ? `– ${d2} (${weekday(it.end, true)})` : `~ ${d2}.(${weekday(it.end)})`
  return `${en ? '–' : '~'} ${dayLabel(it.end, { today, en })}`
}
// where an item stands: past (its last day went by) · today (today is one of its days) · soon (within soonDays) · later; days until its first day
export function statusOf(it, today = localDay(), soonDays = 7) {
  if (!it || !isDay(it.date)) return { status: 'later', days: null }
  const last = it.end && isDay(it.end) ? it.end : it.date
  const days = daysBetween(today, it.date)
  if (daysBetween(today, last) < 0) return { status: 'past', days }
  if (days <= 0) return { status: 'today', days }
  return { status: days <= soonDays ? 'soon' : 'later', days }
}
// the badge's words: 오늘 · 진행 중 (a span under way) · 내일 · D-3 · 지남
export function badgeOf(it, today = localDay(), soonDays = 7, en = false) {
  const { status, days } = statusOf(it, today, soonDays)
  if (status === 'past') return en ? 'Past' : '지남'
  if (status === 'today') return days === 0 ? (en ? 'Today' : '오늘') : en ? 'Under way' : '진행 중'
  if (days === 1) return en ? 'Tomorrow' : '내일'
  return `D-${days}`
}
// date order (then its last day, then its name)
export const sortItems = (items = []) => [...items].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.end || a.date) < (b.end || b.date) ? -1 : (a.end || a.date) > (b.end || b.date) ? 1 : String(a.title).localeCompare(String(b.title))))
// What the folded panel shows: the past ones folded away (counted), then up to max of the rest in date order; open — every item.
// → { rows, past (how many past are folded), more (how many after max) }
export function shownRows(items = [], { today = localDay(), soonDays = 7, open = false, max = 4 } = {}) {
  const all = sortItems(items)
  if (open) return { rows: all, past: 0, more: 0 }
  const live = all.filter((it) => statusOf(it, today, soonDays).status !== 'past')
  return { rows: live.slice(0, max), past: all.length - live.length, more: Math.max(0, live.length - max) }
}

// 상시 상황인식 (always-on awareness — the Android app, openspec/specs/android-app): the phone listens, transcribes and judges on the
// phone itself (Silero VAD → whisper.cpp → a light LLM with the skill awareness-clue's criteria), and hands the clues it judged — never
// audio, never the transcript — to the page in its WebView, which gives them here (src/androidAwareness.js). Each becomes a Home card of
// type 'awareness' in process-gpt's `notifications` table (the shared store: every device of the person sees it, the bell and push carry
// it, 「닫기」 is the usual dismiss).
//   skillForApp — the skill as the phone needs it: {version, source, rules, prompts:{judge, items}} (a company's copy wins — lib/skillPack.js)
//   checkClue   — one clue as the phone sent it → the fields kept (clipped, closed sets), or null
//   noticeOf    — a clue → the card's title and text
//   addClues    — a page's clues → cards (lib/notify.js notifyUser, once): each once (its id is in the card's url — a clue sent again is
//                 not a second card), at most server.maxPerRequest at a time and server.maxPerHour cards an hour per person (the rest wait on
//                 the phone — the hour's count is read before the inserts, so two servers at the same moment may go a little over it)
import { q } from './supa.js'
import { config } from '../config.js'
import { notifyUser } from './notify.js'
import { L } from './lang.js'
import { skillPack } from './skillPack.js'

export const SKILL = 'awareness-clue'
export const NOTICE_TYPE = 'awareness'
export const DEFAULTS = { maxPerRequest: 20, maxPerHour: 30 }
const KINDS = ['appointment', 'todo', 'decision', 'risk', 'other']
const URGENCY = ['low', 'normal', 'high']
const ID = /^[A-Za-z0-9-]{4,64}$/

export const urlOf = (id) => `/pro/awareness/${id}`
export const idOfUrl = (url) => (/^\/pro\/awareness\/([A-Za-z0-9-]{4,64})$/.exec(String(url || '')) || [])[1] || null

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** the skill for the phone: its rules (thresholds, VAD, power, the model list) and the judge's criteria */
export async function skillForApp({ pack = null } = {}) {
  const s = pack || await skillPack(SKILL)
  return { version: s.version, source: s.source || 'bundled', rules: s.rules || {}, prompts: { judge: s.prompts?.judge || '', items: s.prompts?.items || '' } }
}

/** the server's caps (rules.json 「server」) */
export const capsOf = (rules = {}) => ({ ...DEFAULTS, ...(rules.server || {}) })

/** one clue → what is kept of it, or null (no id, nothing said) */
/** a clue's notice level (lib/noticeLevels.js): the urgency the phone's model judged — high · normal · low → urgent · normal · info */
export const levelOfClue = (c) => ({ high: 'urgent', low: 'info' })[c?.urgency] || 'normal'

export function checkClue(raw, now = new Date()) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id ?? '').trim()
  if (!ID.test(id)) return null
  const items = (Array.isArray(raw.items) ? raw.items : []).map((it) => ({
    kind: KINDS.includes(it?.kind) ? it.kind : 'other', text: clip(it?.text, 200), when: clip(it?.when, 80),
  })).filter((it) => it.text).slice(0, 3)
  const summary = clip(raw.summary, 400)
  const situation = clip(raw.situation, 120)
  if (!summary && !items.length) return null
  // when it was said: the phone's own wall clock (its offset kept) — a time far off is not believed
  const at = typeof raw.at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)$/.test(raw.at.trim()) ? raw.at.trim() : null
  const t = at ? Date.parse(at) : NaN
  const ok = Number.isFinite(t) && t > now.getTime() - 30 * 86400_000 && t < now.getTime() + 86400_000
  const conf = Number(raw.confidence)
  const m = raw.models && typeof raw.models === 'object' ? raw.models : {}
  return {
    id, situation, summary, items,
    at: ok ? at : null,
    urgency: URGENCY.includes(raw.urgency) ? raw.urgency : 'normal',
    confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, conf)) : null,
    keywords: (Array.isArray(raw.keywords) ? raw.keywords : []).map((k) => clip(k, 40)).filter(Boolean).slice(0, 5),
    models: { stt: clip(m.stt, 60), llm: clip(m.llm, 60), skill: clip(m.skill, 40) },
  }
}

const KIND_WORD = () => ({ appointment: L('약속', 'Appointment'), todo: L('할 일', 'To-do'), decision: L('결정', 'Decision'), risk: L('위험', 'Risk'), other: L('메모', 'Note') })

/** a clue → the Home card: the situation (or its first item) as the title; the summary, its items and when it was heard as the text */
export function noticeOf(c) {
  const words = KIND_WORD()
  const title = clip(c.situation || c.items[0]?.text || L('휴대폰이 알아챈 상황', 'Something your phone noticed'), 120)
  // the phone's own wall clock, as it wrote it (MM/DD HH:mm)
  const heard = c.at ? `${c.at.slice(5, 7)}/${c.at.slice(8, 10)} ${c.at.slice(11, 16)}` : ''
  const lines = [
    c.summary,
    ...c.items.map((it) => `· ${words[it.kind] || words.other} — ${it.text}${it.when ? ` (${it.when})` : ''}`),
    heard ? L(`${heard}에 들은 대화 · 휴대폰 상황인식`, `Heard ${heard} · phone awareness`) : '',
  ].filter(Boolean)
  return { title, text: lines.join('\n').slice(0, 1200) }
}

/**
 * the page's clues (from the phone) → Home cards. → {done, stored, later, skipped}
 *   done    — ids the phone may forget: made now, made before (sent again), or not a clue (it would never be one)
 *   stored  — ids made into cards now
 *   later   — ids over this hour's cap: they stay on the phone and come again
 */
export async function addClues(me, list, { query = q, notify = notifyUser, pack = null, now = new Date() } = {}) {
  if (!me?.id) throw Object.assign(new Error('sign in'), { status: 401 })
  if (!Array.isArray(list)) throw Object.assign(new Error(L('clues 는 목록이어야 해요.', 'clues must be a list.')), { status: 400 })
  const caps = capsOf((pack || await skillPack(SKILL).catch(() => ({ rules: {} }))).rules)
  const done = []; const stored = []; const later = []; const skipped = []
  const batch = list.slice(0, Math.max(1, caps.maxPerRequest))
  for (const raw of list.slice(batch.length)) if (raw?.id) later.push(String(raw.id)) // over the request's cap: next time
  const clues = []
  for (const raw of batch) {
    const c = checkClue(raw, now)
    if (!c) { skipped.push(String(raw?.id ?? '')); if (raw?.id) done.push(String(raw.id)); continue }
    clues.push(c)
  }
  if (!clues.length) return { done, stored, later, skipped }
  const T = config.tenantId
  const had = new Set((await query(`select url from notifications where tenant_id=$1 and user_id=$2 and url = any($3)`,
    [T, me.id, clues.map((c) => urlOf(c.id))])).map((r) => idOfUrl(r.url)))
  const [{ n } = { n: 0 }] = await query(`select count(*)::int as n from notifications where tenant_id=$1 and user_id=$2 and type=$3
    and time_stamp > now() - interval '1 hour'`, [T, me.id, NOTICE_TYPE])
  let room = Math.max(0, caps.maxPerHour - Number(n || 0))
  for (const c of clues) {
    if (had.has(c.id)) { done.push(c.id); continue }
    if (room <= 0) { later.push(c.id); continue }
    const { title, text } = noticeOf(c)
    // the usual notice of one person (lib/notify.js notifyUser), once per clue: the same clue from a second request at the same moment
    // is checked in the insert too
    // (its level: the urgency the phone's model judged — high is 아주 긴급, low 참고, else 보통 — change notification-urgency-levels; the
    // phone rings an urgent clue itself when it judges it, so the page does not hand this card to the app's alarm again)
    const id = await notify(me.id, { type: NOTICE_TYPE, title, text, url: urlOf(c.id), level: levelOfClue(c) }, { once: true, query })
    if (id) { stored.push(c.id); room-- }
    done.push(c.id)
  }
  return { done, stored, later, skipped }
}

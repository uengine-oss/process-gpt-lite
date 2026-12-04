// 출장 준비 (2026-12-04 사용자 요청을 줄여 적으면: 다른 지역에 강의하러 가는 약속처럼 출장이면, 메일 내용을 보여 주는 데서 그치지 말고 숙소 같은
// 예약을 미리 해야 한다고 알려 달라 — spec openspec/specs/agenda-reminders 「출장 준비」, skill agenda-reminders prompts/trip.md · trip-ask.md ·
// rules.json trip).
// A plan made or changed (lib/agenda/store.js applyOps) is weighed for each person it is for: does it take them away from where they usually
// are, and overnight? When it does, they get a 「출장 준비」 card on Home — 「숙소 · 교통 예약이 필요해 보여요」 — with 「숙소 알아봐 줘」 (an agent
// turn in the background that only looks: a booking or a payment is never its own — the browser task's approvals stay as they are),
// 「이미 했어요」 and 「필요 없어요」; a notice soon after (in the daytime), and while nobody answered, the mornings D-7 and D-3 (lib/agenda/fire.js).
//   tripState  — what the model is shown: the plan (title · when · how long · where · notes), where the person usually is (their profile's
//                place — or 「모름」), and the words the plan was read from (cut short)
//   judgeTrip  — four options, a weight each: the first token's odds (lib/decide.js oddsOf), else the model weighs every option in JSON
//                (lib/judge.js judge {all}) → {p: {none, transport, stay, arranged}, by, model} or null
//   decideTrip — the rules on those weights (rules.trip needMin · stayMin): a card or not, and what it needs. No word is read here.
//   tripSlots  — when to say it: soon (now in the daytime, else the next remindAt), and remindAt on D-7 · D-3 — what is past is left out, and a
//                D-n morning within closeHours of the first notice too
//   afterOps   — the ops a reading applied → the trip rows of their people (pro_agenda_trips): made, judged again when the time or the place
//                changed, ended when the plan is cancelled or the person is no longer in it
//   tripsOf · answer · ask · endTrips · rearm · retryUnread — what the screens, the settings and the ticker ask
// Nothing here reads meaning from words: the model weighs, the rules count (test/agenda-trip.test.js · test/agenda-trip-cases.json).
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { L, isEn } from '../lang.js'
import { oddsOf } from '../decide.js'
import { judge } from '../judge.js'
import * as E from '../calendarEvent.js'
import { startOf, isOver, whenWords, hideUrls, sourceWords } from './remind.js'

export const TRIP_DEFAULTS = {
  on: true,
  // a card when the weights of 「교통편만」 and 「숙소와 교통편」 add up to needMin; lodging is among the needs from stayMin of 「숙소와 교통편」
  needMin: 0.5, stayMin: 0.4,
  // the notices: soon after (findNotice — in the daytime, from remindAt to quietAt), and remindAt on each of remindDays before the day
  findNotice: true, remindDays: [7, 3], remindAt: '09:00', quietAt: '21:00', closeHours: 20,
  // what the model reads: the words the plan came from (wordsChars), its answer within timeoutMs
  wordsChars: 1500, timeoutMs: 12000,
  // a judgment that did not come: tried again from the ticker, retryMin apart, at most tries times
  retryMin: 10, tries: 3,
}
const NEEDS = ['lodging', 'transport']
const OPEN = `('open', 'asked')`
const COLS = `i.*, to_char(i.all_day_date, 'YYYY-MM-DD') as all_day`
const T = () => config.tenantId
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code && { code }) })
const clean = (s, n = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const r3 = (x) => Math.round(Number(x) * 1000) / 1000
const hhmm = (s, d) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || '')) ? String(s) : d)
const at = () => new Date().toISOString()

export const tripRules = (sk) => ({ ...TRIP_DEFAULTS, ...(sk?.rules?.trip || {}) })

// ---------- what the model is asked (pure) ----------
export const tripOptions = () => [
  { key: 'none', label: L('준비할 것 없음 — 온라인이거나, 평소 있는 곳에서 그날 오가면 되는 가까운 곳이다',
    'Nothing to arrange — it is online, or near enough to where the person usually is to go and come back that day') },
  { key: 'transport', label: L('교통편만 — 기차나 비행기를 미리 잡아야 하는 먼 곳이지만 그날 돌아올 수 있다',
    'Transport only — far enough to book a train or a flight ahead, but back the same day') },
  { key: 'stay', label: L('숙소와 교통편 — 먼 곳이라 하룻밤 이상 묵어야 한다(이른 시작 · 늦은 끝 · 여러 날)',
    'A place to stay and transport — far away, with at least one night there (an early start, a late end, several days)') },
  { key: 'arranged', label: L('이미 마련됨 — 먼 곳이지만 숙소와 교통을 이미 잡았거나 주최 측이 마련해 준다',
    'Already arranged — far away, but the stay and the travel are booked already or provided by the hosts') },
]

// the person's usual place as their profile keeps it (pro_profile.place · lat · lon — the browser's location the person allowed, or the
// one their connection gave: rough) → '' when nothing is kept
export function baseText(p) {
  const place = clean(p?.place, 80)
  const lat = Number(p?.lat), lon = Number(p?.lon)
  const ll = Number.isFinite(lat) && Number.isFinite(lon) && (p?.lat ?? null) !== null && (p?.lon ?? null) !== null ? `${lat.toFixed(2)}, ${lon.toFixed(2)}` : ''
  if (place && ll) return `${place} (${ll})`
  return place || (ll ? `(${ll})` : '')
}

// the words a plan was read from, for the model: a mail's subject and the start of its text, a room's newest lines
export function wordsOf(input, rules = TRIP_DEFAULTS) {
  const n = rules.wordsChars || TRIP_DEFAULTS.wordsChars
  if (!input) return ''
  if (input.where === 'mail') {
    const m = input.mail || {}
    return [`${L('제목', 'Subject')}: ${clean(m.subject, 300)}`, `${L('보낸 사람', 'From')}: ${clean(m.from, 200)}`, String(m.text || '')].join('\n').slice(0, n)
  }
  const lines = (input.messages || []).map((m) => `${m.who}: ${String(m.text || '').replace(/\s+/g, ' ').trim()}`)
  return lines.join('\n').slice(-n)
}

const KO_DAY = '일월화수목금토'
const DEFAULT_LENGTH = 60 // lib/agenda/read.js DEFAULTS.defaultDurationMin
const dayWord = (date) => KO_DAY[new Date(`${date}T00:00:00Z`).getUTCDay()]
// item: lib/agenda/store.js itemOf; base: baseText ('' = not known); words: wordsOf
export function tripState(item, { base = '', words = '' } = {}) {
  // (a length the words did not give is the reading's default — not said to the model as if it were known)
  const len = Number(item.durationMin) && Number(item.durationMin) !== DEFAULT_LENGTH ? `, ${Number(item.durationMin)}${L('분', ' min')}` : ''
  const when = item.allDay ? `${item.date} (${dayWord(item.date)}) ${L('종일', 'all day')}` : `${item.date} (${dayWord(item.date)}) ${item.start}${len}`
  return [
    `${L('약속', 'Plan')}: ${clean(item.title, 200)}`,
    `${L('때', 'When')}: ${when}`,
    `${L('곳', 'Where')}: ${clean(item.location, 300) || L('(글에 없음)', '(not said)')}`,
    ...(item.link ? [`${L('온라인 참여 주소가 있음', 'Has an online join address')}`] : []),
    ...(item.notes ? [`${L('메모', 'Notes')}: ${clean(item.notes, 300)}`] : []),
    ...(item.bring ? [`${L('챙길 것', 'Bring')}: ${clean(item.bring, 200)}`] : []),
    `${L('이 사람이 평소 있는 곳', 'Where this person usually is')}: ${base ? `${base} ${L('— 대략', '— rough')}` : L('모름 — 글만 보고 판단', 'not known — judge from the words alone')}`,
    '',
    L('약속을 읽은 글:', 'The words the plan was read from:'),
    String(words || '').trim() || L('(없음)', '(none)'),
  ].join('\n')
}

// ---------- the rules (pure) ----------
// p: {none, transport, stay, arranged} → {trip, needs, need, away, why: trip | arranged | near}
export function decideTrip(p, rules = TRIP_DEFAULTS) {
  const w = (k) => Math.max(0, Number(p?.[k]) || 0)
  const need = w('transport') + w('stay')
  const away = need + w('arranged')
  const needMin = rules.needMin ?? TRIP_DEFAULTS.needMin
  // (why: only said, never acted on — far but arranged, or near · online)
  if (need < needMin) return { trip: false, needs: [], need: r3(need), away: r3(away), why: w('arranged') > w('none') ? 'arranged' : 'near' }
  return { trip: true, needs: w('stay') >= (rules.stayMin ?? TRIP_DEFAULTS.stayMin) ? ['lodging', 'transport'] : ['transport'], need: r3(need), away: r3(away), why: 'trip' }
}

// → {p, by: 'logprob' | 'llm', model} or null (the model could not be read). deps (tests): {odds, weigh}
export async function judgeTrip(item, { base = '', words = '', skill = null, odds = oddsOf, weigh = judge } = {}) {
  const sk = skill || await (await import('./read.js')).agendaSkill()
  const rules = tripRules(sk)
  const state = tripState(item, { base, words })
  const question = sk.prompts?.trip || DEFAULT_QUESTION
  const options = tripOptions()
  const fromOdds = await odds(state, question, options, { timeoutMs: Math.min(rules.timeoutMs, 8000) }).catch(() => null)
  if (fromOdds?.probabilities) return { p: roundAll(fromOdds.probabilities), by: 'logprob', model: fromOdds.model || null }
  try {
    const j = await weigh({ state, question, options, all: true, timeoutMs: rules.timeoutMs })
    if (j?.probabilities) return { p: roundAll(j.probabilities), by: j.via || 'llm', model: j.model || null }
  } catch (e) { console.warn('[agenda] trip', String(e.message).slice(0, 120)) }
  return null
}
const roundAll = (p) => Object.fromEntries(tripOptions().map((o) => [o.key, r3(Math.max(0, Number(p?.[o.key]) || 0))]))
const DEFAULT_QUESTION = '이 약속에 가려고 이 사람이 미리 잡아 둘 것이 있습니까?'

// ---------- when (pure) ----------
const minusDays = (date, n) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10) }
// the first notice: now when it is daytime on the person's clock (remindAt … quietAt), else the next remindAt
export function soonAt(now, zone, rules = TRIP_DEFAULTS) {
  const t = new Date(now)
  const { date, time } = E.localParts(t, zone)
  const from = hhmm(rules.remindAt, '09:00'), until = hhmm(rules.quietAt, '21:00')
  if (time >= from && time < until) return t.getTime()
  return E.zonedToUtc(time < from ? date : E.nextDay(date), from, zone).getTime()
}
// fresh: the card was just made (or made again): the first notice too. → [{slot: 'trip' | 'trip<n>', dueAt}]
export function tripSlots(item, { now = new Date(), tz = null, rules = TRIP_DEFAULTS, fresh = true, prefs = {} } = {}) {
  if (!item?.date || (!item.allDay && !item.start) || prefs.on === false) return []
  const zone = tz || item.tz || E.DEFAULT_TZ
  const t = new Date(now).getTime()
  const start = startOf(item).getTime()
  if (start <= t) return []
  const day = item.allDay ? item.date : E.localParts(new Date(start), zone).date
  const out = []
  let first = null
  if (fresh && rules.findNotice !== false) {
    const soon = soonAt(now, zone, rules)
    if (soon < start) { out.push({ slot: 'trip', dueAt: new Date(soon) }); first = soon }
  }
  const close = (Number(rules.closeHours) || 0) * 3600_000
  for (const n of [...new Set((rules.remindDays || []).map(Number).filter((x) => Number.isInteger(x) && x > 0 && x < 100))].sort((a, b) => b - a)) {
    const due = E.zonedToUtc(minusDays(day, n), hhmm(rules.remindAt, '09:00'), zone).getTime()
    if (due <= t || due >= start) continue
    if (first !== null && Math.abs(due - first) < close) continue
    out.push({ slot: `trip${n}`, dueAt: new Date(due) })
  }
  return out
}

// ---------- in words (pure) ----------
// 「숙소 · 교통」 / "a place to stay and transport"; 「교통편(기차 · 비행기)」 / "transport (train or flight)"
export const needWords = (needs, lang = 'ko') => (needs.includes('lodging')
  ? (lang === 'en' ? 'a place to stay and transport' : '숙소 · 교통')
  : (lang === 'en' ? 'transport (train or flight)' : '교통편(기차 · 비행기)'))
// the card's and the notice's own lines. sure: the person's usual place was known to the model (said plainly: 「…필요해 보여요」); not
// known: 「…필요할 수 있어요」 and why it is a guess — never stated as certain.
export function needLine(needs, { sure = true, lang = 'ko' } = {}) {
  const what = needWords(needs, lang)
  if (lang === 'en') return sure ? `You'll likely need to book ${what}.` : `You may need to book ${what}.`
  return sure ? `${what} 예약이 필요해 보여요.` : `${what} 예약이 필요할 수 있어요.`
}
export const guessLine = (lang = 'ko') => (lang === 'en' ? "I don't know where you usually are, so this is a guess from the words alone."
  : '평소 계신 곳을 몰라 글만 보고 짐작했어요.')
// 「12월 18일 (금) 대전 가람연수원 특강」: the day, and the place before the title when the title does not hold it already
export function headOf(item, { lang = 'ko', fromMail = false } = {}) {
  const hide = (t) => (fromMail ? hideUrls(t, lang) : t)
  const title = clean(hide(item.title), 80), place = clean(hide(item.location), 60)
  const day = E.whenText({ date: item.date, start: null }, lang).replace(lang === 'en' ? / \(all day\)$/ : / 종일$/, '')
  const what = place && !title.includes(place) ? (lang === 'en' ? `${title} at ${place}` : `${place} ${title}`) : title
  return `${day} ${what}`.trim()
}
// a notice: slot 'trip' (soon after the card) · 'trip<n>' (n days before) → {title, text}
export function tripText(item, trip, slot, { now = new Date(), tz = null, lang = 'ko', source = null } = {}) {
  const fromMail = (source || item.source)?.kind === 'mail'
  const head = headOf(item, { lang, fromMail })
  const n = Number(/^trip(\d+)$/.exec(slot)?.[1] || 0)
  const left = n ? (lang === 'en' ? `${n} days to go, and it isn't marked done yet.` : `${n}일 남았어요. 아직 「이미 했어요」를 누르지 않으셨어요.`) : ''
  const lines = [
    `${head}: ${needLine(trip.needs || [], { sure: !!trip.base, lang })}`,
    trip.changed ? (lang === 'en' ? 'The plan changed — check your bookings too.' : '약속이 바뀌었어요 — 예약도 확인해 보세요.') : '',
    trip.base ? '' : guessLine(lang),
    left,
    `${lang === 'en' ? 'When' : '때'}: ${whenWords(item, { now, tz, lang })}`,
    sourceWords(source || item.source, lang),
  ]
  return { title: `${lang === 'en' ? 'Trip prep' : '출장 준비'} · ${head}`.slice(0, 200), text: lines.filter(Boolean).join('\n').slice(0, 600) }
}

// ---------- the rows ----------
async function basesOf(userIds) {
  const rows = userIds.length ? await q('select user_id, place, lat, lon from pro_profile where user_id = any($1::uuid[])', [userIds]).catch(() => []) : []
  return new Map(userIds.map((u) => [u, baseText(rows.find((r) => String(r.user_id) === u))]))
}
// the notices of one person's trip on the plan's current version (fresh: the first one too) — never twice at the same moment
async function armTrip(item, userId, { now = new Date(), fresh = false, rules } = {}) {
  const { prefsOf } = await import('./store.js')
  const prefs = await prefsOf(userId)
  let n = 0
  for (const s of tripSlots(item, { now, tz: prefs.tz || item.tz, rules, fresh, prefs })) {
    const r = await q(`insert into pro_agenda_reminders (tenant_id, item_id, user_id, slot, version, due_at)
                       select $1,$2,$3,$4,$5,$6 where not exists (select 1 from pro_agenda_reminders s where s.item_id=$2 and s.user_id=$3 and s.slot=$4
                         and s.sent_at is not null and s.due_at=$6)
                       on conflict (item_id, user_id, slot, version) do nothing returning id`, [item.tenantId || T(), item.id, userId, s.slot, item.version, s.dueAt])
    n += r.length
  }
  return n
}
// one person's trip notices not sent yet, taken back (answered, ended)
async function disarmTrip(itemId, userId, why) {
  const r = await q(`update pro_agenda_reminders set cancelled_at = now(), outcome = $4 where tenant_id=$1 and item_id=$2 and user_id=$3 and slot like 'trip%'
                     and sent_at is null and cancelled_at is null returning id`, [T(), itemId, userId, why])
  return r.length
}

// a judgment, made a row: state none | open (with its needs) | unread (asked again later), and its notices
// prev: the row before (null: none); reopen: an answered row comes back (the time or the place changed)
async function put(item, userId, j, { base, words, now, rules, prev, reopen = false, why = 'read' }) {
  const d = j ? decideTrip(j.p, rules) : null
  const state = !d ? 'unread' : d.trip ? 'open' : 'none'
  // an answer stays (asked · done · not needed) unless the plan moved under it; an open card stays open (its needs follow the new weights)
  const answered = prev && ['asked', 'done', 'not_needed'].includes(prev.state)
  if (answered && !reopen) return prev
  if (answered && reopen && state !== 'open') {
    // (the plan moved and needs nothing now: an answer that was about lodging keeps its card only while it was running — asked goes)
    if (prev.state !== 'asked') return prev
  }
  const fresh = state === 'open' && (!prev || !['open'].includes(prev.state) || reopen)
  const changed = state === 'open' && (reopen || (prev?.state === 'open' && !!prev.changed))
  const entry = { at: at(), op: why, version: item.version, state, ...(d ? { needs: d.needs, need: d.need, away: d.away, why: d.why } : {}), ...(j ? { p: j.p, by: j.by } : {}) }
  const [row] = await q(`insert into pro_agenda_trips (tenant_id, item_id, user_id, version, state, needs, odds, base, words, tries, changed, answer, run, history)
                         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,0,$10,null,null,$11::jsonb)
                         on conflict (item_id, user_id) do update set version=excluded.version, state=excluded.state, needs=excluded.needs, odds=excluded.odds,
                           base=excluded.base, words=excluded.words, tries=case when excluded.state='unread' then pro_agenda_trips.tries else 0 end, changed=excluded.changed,
                           answer = case when excluded.state = 'open' and $12 then null else pro_agenda_trips.answer end,
                           run = case when excluded.state = 'open' and $12 then null else pro_agenda_trips.run end,
                           history = pro_agenda_trips.history || excluded.history, updated_at=now()
                         returning *`,
  [T(), item.id, userId, item.version, state, d?.needs || [], j ? { ...j.p, by: j.by, model: j.model || null, need: d.need, away: d.away } : {}, base || '',
    state === 'unread' ? String(words || '').slice(0, rules.wordsChars || 1500) : '', changed, JSON.stringify([entry]), !!reopen])
  if (state === 'open') await armTrip(item, userId, { now, fresh, rules })
  else await disarmTrip(item.id, userId, state === 'none' ? 'no_trip' : 'unread')
  return row
}

// end the trip cards of a plan (one person's: userId) — cancelled, put away, the person no longer in it
export async function endTrips(itemId, { userId = null, keep = [], why = 'ended' } = {}) {
  const rows = await q(`update pro_agenda_trips set state='ended', history = history || $5::jsonb, updated_at=now()
                        where tenant_id=$1 and item_id=$2 and ($3::uuid is null or user_id=$3) and not (user_id::text = any($4::text[]))
                          and state in ('open', 'asked', 'unread', 'none') returning user_id`,
  [T(), itemId, userId, keep.map(String), JSON.stringify([{ at: at(), op: 'end', why }])])
  for (const r of rows) await disarmTrip(itemId, r.user_id, why)
  return rows.map((r) => String(r.user_id))
}

const WHEN_WHERE = ['date', 'start', 'allDay', 'location', 'durationMin']
// the ops a reading applied (lib/agenda/store.js applyOps: [{op, item}] — an update's changed fields are on the op) → trips
// (an update's entry carries the fields it changed: changed). ctx: {words, now, skill, deps: {odds, weigh}}
export async function afterOps(done, { words = '', now = new Date(), skill = null, deps = {} } = {}) {
  if (process.env.PRO_AGENDA_TRIP === '0' || !done?.length) return []
  const sk = skill || await (await import('./read.js')).agendaSkill()
  const rules = tripRules(sk)
  if (rules.on === false) return []
  const out = []
  for (const { op, item, changed = [] } of done) {
    try {
      if (op === 'cancel') { out.push({ item: item.id, ended: await endTrips(item.id, { why: 'cancelled' }) }); continue }
      out.push({ item: item.id, people: await weighPlan(item, { op, changed, words, now, sk, rules, deps }) })
    } catch (e) {
      if (e?.code === '42P01') throw e // (no 출장 준비 table yet: said once by the caller — lib/agenda/store.js missing)
      console.warn('[agenda] trip after', item?.id, String(e.message).slice(0, 160))
    }
  }
  return out
}

async function weighPlan(item, { op, changed, words, now, sk, rules, deps }) {
  if (!['active', 'changed'].includes(item.status) || isOver(item, now)) return []
  const people = item.participants.filter((u) => !item.dismissedBy.includes(u))
  // the people no longer in it: their cards end
  await endTrips(item.id, { keep: people, why: 'left' })
  const prev = new Map((await q('select * from pro_agenda_trips where tenant_id=$1 and item_id=$2', [T(), item.id])).map((r) => [String(r.user_id), r]))
  const moved = op === 'update' && changed.some((k) => WHEN_WHERE.includes(k))
  const placeMoved = op === 'update' && changed.includes('location')
  // who is weighed now: everyone on a new plan or a moved one; on any other change only the people with no row yet (and the unread)
  const ask = people.filter((u) => op === 'create' || moved || !prev.has(u) || ['unread', 'ended'].includes(prev.get(u).state))
  // (the others' notices come back on the plan's new version — an update took them back)
  for (const u of people.filter((x) => !ask.includes(x))) if (prev.get(u)?.state === 'open') await armTrip(item, u, { now, fresh: false, rules })
  const bases = await basesOf(ask)
  // one judgment per usual place: the people of one place get the same answer
  const groups = new Map()
  for (const u of ask) (groups.get(bases.get(u)) || groups.set(bases.get(u), []).get(bases.get(u))).push(u)
  const made = []
  for (const [base, users] of groups) {
    const j = await judgeTrip(item, { base, words, skill: sk, ...(deps.odds ? { odds: deps.odds } : {}), ...(deps.weigh ? { weigh: deps.weigh } : {}) })
    for (const u of users) {
      const p0 = prev.get(u) || null
      // an answered card comes back when the plan moved under it: a booking (done · asked) on a new time or place, 「필요 없어요」 on a new place
      const reopen = !!p0 && ((['done', 'asked'].includes(p0.state) && moved) || (p0.state === 'not_needed' && placeMoved))
      const row = await put(item, u, j, { base, words, now, rules, prev: p0, reopen, why: op })
      made.push({ user: u, state: row.state, needs: row.needs })
    }
  }
  for (const u of new Set(made.map((m) => m.user))) emit(u, 'agenda', {})
  return made
}

// a judgment that did not come, asked again (the ticker — lib/agenda/fire.js): rows left unread for retryMin, at most `tries` times
export async function retryUnread({ now = new Date(), deps = {}, limit = 5 } = {}) {
  const S = await import('./store.js')
  if (process.env.PRO_AGENDA_TRIP === '0' || S.absent('trip')) return []
  const sk = await (await import('./read.js')).agendaSkill()
  const rules = tripRules(sk)
  const rows = await q(`update pro_agenda_trips t set tries = tries + 1, updated_at = now()
                        where t.id in (select id from pro_agenda_trips where tenant_id=$1 and state='unread' and tries < $2
                                         and updated_at < $3::timestamptz - make_interval(mins => $4) order by updated_at limit $5 for update skip locked)
                        returning *`, [T(), rules.tries, new Date(now), rules.retryMin, limit])
  const out = []
  for (const t of rows) {
    const [r] = await q(`select ${COLS} from pro_agenda_items i where i.id=$1 and i.tenant_id=$2 and i.status in ('active', 'changed')`, [t.item_id, T()])
    if (!r) { await endTrips(t.item_id, { userId: t.user_id, why: 'gone' }); continue }
    const item = S.itemOf(r)
    if (isOver(item, now) || !item.participants.includes(String(t.user_id))) { await endTrips(item.id, { userId: t.user_id, why: 'gone' }); continue }
    const base = (await basesOf([String(t.user_id)])).get(String(t.user_id))
    const j = await judgeTrip(item, { base, words: t.words, skill: sk, ...(deps.odds ? { odds: deps.odds } : {}), ...(deps.weigh ? { weigh: deps.weigh } : {}) })
    if (!j) { out.push({ id: t.id, state: 'unread' }); continue }
    const row = await put(item, String(t.user_id), j, { base, words: t.words, now, rules, prev: { ...t, state: 'unread' }, why: 'retry' })
    emit(String(t.user_id), 'agenda', {})
    out.push({ id: t.id, state: row.state })
  }
  return out
}

// my settings changed (lib/agenda/store.js savePrefs): the notices of my open trips come back — never the first one again
export async function rearm(userId, { now = new Date() } = {}) {
  const S = await import('./store.js')
  const sk = await (await import('./read.js')).agendaSkill()
  const rules = tripRules(sk)
  const rows = await q(`select ${COLS} from pro_agenda_items i join pro_agenda_trips t on t.item_id = i.id and t.tenant_id = i.tenant_id
                        where ${S.VISIBLE('$1', '$2')} and i.status in ('active', 'changed') and t.user_id=$2 and t.state='open'`, [T(), userId])
  let n = 0
  for (const it of rows.map(S.itemOf)) if (!isOver(it, now)) n += await armTrip(it, String(userId), { now, fresh: false, rules })
  return n
}

// ---------- what the screens ask ----------
const badgeOf = (date) => {
  if (!date) return null
  const [, m, d] = date.split('-').map(Number)
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay()
  return { d: `${m}/${d}`, w: L(KO_DAY[wd], E.WEEKDAY_EN[wd]) }
}
export function tripView(item, t, { now = new Date() } = {}) {
  const lang = isEn() ? 'en' : 'ko'
  const run = t.run || null
  return {
    id: item.id, tripId: t.id, title: item.title, location: item.location, date: item.date, badge: badgeOf(item.date),
    when: whenWords(item, { now, lang }), head: headOf(item, { lang }), state: t.state, needs: t.needs || [], changed: !!t.changed, sure: !!t.base,
    line: needLine(t.needs || [], { sure: !!t.base, lang }), ...(t.base ? {} : { guess: guessLine(lang) }),
    lodging: (t.needs || []).includes('lodging'),
    ...(run ? { run: { status: run.status, conv: run.conv || null, title: run.title || '', at: run.at || null, endedAt: run.endedAt || null, ...(run.error ? { error: String(run.error).slice(0, 160) } : {}) } } : {}),
    source: item.kind === 'room' ? { kind: 'room', roomId: item.roomId, messageId: item.messageIds[item.messageIds.length - 1] || null }
      : { kind: 'mail', mailId: item.mailId, actionId: item.source.actionId || null, subject: item.source.subject || '' },
  }
}
// 출장 준비 on Home: my open trips (and the ones the agent is looking into), soonest first
export async function tripsOf(viewer, { now = new Date() } = {}) {
  const S = await import('./store.js')
  if (S.absent('trip')) return []
  const rows = await q(`select ${COLS}, row_to_json(t.*) as trip from pro_agenda_items i join pro_agenda_trips t on t.item_id = i.id and t.tenant_id = i.tenant_id
                        where ${S.VISIBLE('$1', '$2')} and i.status in ('active', 'changed') and t.user_id=$2 and t.state in ${OPEN}
                        order by coalesce(i.starts_at, i.all_day_date::timestamptz) limit 20`, [T(), viewer.id]).catch((e) => {
    // (a database without SQL 067's trips yet: no cards — said once, lib/agenda/store.js missing)
    if (S.missing(e, 'trip')) return []
    throw e
  })
  return rows.map((r) => ({ item: S.itemOf(r), t: r.trip })).filter(({ item }) => !isOver(item, now)).map(({ item, t }) => tripView(item, t, { now }))
}

async function mine(viewer, itemId) {
  const S = await import('./store.js')
  const it = await S.visible(viewer.id, itemId)
  if (!it || !['active', 'changed'].includes(it.status)) throw fail(404, L('약속을 찾지 못했어요.', "That plan couldn't be found."))
  const [t] = await q('select * from pro_agenda_trips where tenant_id=$1 and item_id=$2 and user_id=$3', [T(), it.id, viewer.id])
  if (!t || !['open', 'asked'].includes(t.state)) throw fail(404, L('준비할 출장이 없어요.', 'There is no trip to prepare.'), 'no_trip')
  return { it, t }
}

// 「이미 했어요」 (done) · 「필요 없어요」 (not_needed): the card goes, its notices are taken back, and the answer stays on the row
export async function answer(viewer, itemId, kind) {
  if (!['done', 'not_needed'].includes(kind)) throw fail(400, 'kind')
  const { it, t } = await mine(viewer, itemId)
  const [row] = await q(`update pro_agenda_trips set state=$4, answer=$5, history = history || $6::jsonb, updated_at=now()
                         where id=$1 and tenant_id=$2 and user_id=$3 and state in ${OPEN} returning *`,
  [t.id, T(), viewer.id, kind, { kind, at: at() }, JSON.stringify([{ at: at(), op: 'answer', kind, by: viewer.id }])])
  await disarmTrip(it.id, viewer.id, 'answered')
  emit(viewer.id, 'agenda', {})
  return { ok: true, state: row?.state || kind }
}

const STALE_MS = 20 * 60_000
const fill = (t, vars) => String(t || '').replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '')
// 「숙소 알아봐 줘」: the agent looks for places to stay (and the trains or flights) in the background, in a conversation of its own in my
// chat — it only looks: booking, paying, signing up or sending mail are not its to do (the prompt says so, and a browser task's own
// approvals still ask before money is committed — lib/browserApprovals.js). The card says where the result is. deps (tests): {delegate, wait}
export async function ask(viewer, session, itemId, deps = {}) {
  const { it, t } = await mine(viewer, itemId)
  const prev = t.run
  if (t.state === 'asked' && prev?.status === 'running' && Date.now() - Date.parse(prev.at || 0) < STALE_MS) return { ok: true, already: true, run: prev }
  const sk = await (await import('./read.js')).agendaSkill()
  const lang = isEn() ? 'en' : 'ko'
  const head = headOf(it, { lang, fromMail: it.kind === 'mail' })
  const title = clean(`${(t.needs || []).includes('lodging') ? L('숙소 알아보기', 'Places to stay') : L('교통편 알아보기', 'Transport')} · ${head}`, 80)
  const { mainThread, addMessage } = await import('../store.js')
  const threadId = (await mainThread(viewer.id)).id
  const conv = `trip-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`
  const run = { status: 'running', at: at(), threadId, conv, title }
  // one run at a time, even when two presses arrive together
  const [claimed] = await q(`update pro_agenda_trips set state='asked', run=$4, answer=$5, history = history || $6::jsonb, updated_at=now()
                             where id=$1 and tenant_id=$2 and user_id=$3 and (state='open' or (state='asked' and (coalesce(run->>'status', '') <> 'running'
                               or (run->>'at')::timestamptz < now() - interval '20 minutes'))) returning *`,
  [t.id, T(), viewer.id, run, { kind: 'ask', at: at() }, JSON.stringify([{ at: at(), op: 'ask', by: viewer.id }])])
  if (!claimed) {
    const [now] = await q('select run from pro_agenda_trips where id=$1', [t.id])
    return { ok: true, already: true, run: now?.run || run }
  }
  await disarmTrip(it.id, viewer.id, 'answered')
  emit(viewer.id, 'agenda', {})
  const base = t.base || ''
  const prompt = fill(sk.prompts['trip-ask'] || '{{needs}} — {{plan}}', {
    needs: needWords(t.needs || [], 'ko'), plan: head, title: clean(it.title, 120), when: whenWords(it, { lang: 'ko' }), place: clean(it.location, 200) || '(글에 없음)',
    base: base || '(모름 — 약속을 읽은 글과 대화로 짐작하거나 먼저 물어보세요)', notes: clean(it.notes, 300) || '(없음)',
  })
  const said = `${(t.needs || []).includes('lodging') ? L('숙소 알아봐 줘', 'Find me a place to stay') : L('교통편 알아봐 줘', 'Look into transport')} — ${head}`
  const setRun = async (patch) => {
    const [row] = await q(`update pro_agenda_trips set run = run || $3::jsonb, updated_at=now() where id=$1 and tenant_id=$2 and run->>'at' = $4 returning id`,
      [t.id, T(), patch, run.at])
    if (row) emit(viewer.id, 'agenda', {})
  }
  const job = (async () => {
    const A = deps.agent || await import('../agent.js')
    const { aside } = await import('../ownConversations.js')
    await addMessage(viewer.id, threadId, 'user', 'text', { text: said, trip: { itemId: it.id }, ...aside({ conversationId: conv, title, kind: 'conversation' }, { named: true }) })
    if (A.fileConversation) await A.fileConversation(viewer, { conversationId: conv, title }, said)
    let msg = null, why = ''
    try {
      msg = await (deps.delegate || A.delegate)({ user: viewer, session, threadId, text: prompt, background: true, pin: { conversationId: conv, title } })
    } catch (e) { why = e.message; console.warn('[agenda] trip ask', e.message) }
    const text = String(msg?.content?.text || '')
    const ok = !!msg && !msg.content?.stopped && !msg.content?.failed && !!text.trim() && ![A.EMPTY_TEXT, A.EMPTY_TEXT_EN].includes(text)
    if (ok && A.fileConversation) await A.fileConversation(viewer, { conversationId: conv, title }, said, text)
    await setRun({ status: ok ? 'done' : 'failed', msgId: msg?.id || null, endedAt: at(), ...(ok ? {} : { error: (why || text || L('답을 받지 못했어요.', 'No answer came back.')).slice(0, 200) }) })
  })().catch((e) => { console.warn('[agenda] trip ask', e.message); return setRun({ status: 'failed', error: String(e.message).slice(0, 200), endedAt: at() }).catch(() => {}) })
  if (deps.wait) await job
  return { ok: true, run }
}

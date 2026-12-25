// 길 안내 (spec openspec/specs/context-app-links, change android-context-app-links): where a plan of mine is — a place a map app can find,
// no place to go (online · a call), or a place whose words do not say where — and the 「길 안내」 it gives on Home's cards.
// 2026-12-16 요청: 「모바일앱에서 … 출장지라던가 미리 예측된 일들이 있다면 알려진 국내 네비 앱으로 바로 연결하는 링크를 만들어준다던가」.
//   placeState · placeOptions — what the model is shown: the plan's title and place (an address in them only by its domain — remind.js hideUrls)
//                 and whether it has an online join address; nothing else (no notes, no words it was read from, no people, no coordinates)
//   judgePlace  — three options, a weight each (lib/agenda/weigh.js — the first token's odds, else JSON), → {p: {go, none, unclear}, by, model}
//   decidePlace — the rules on those weights (rules.place goMin · noneMin) → 'go' | 'none' | 'ask'. No word is read here.
//   searchWords — the words a map app is given: an address left out, one line, at most queryChars (100)
//   navOf       — the 「길 안내」 of one plan for one person: {state: 'go' | 'ask', query, mine?} or null (no button)
//   owePlaces   — the plans Home shows that have no judgment for their place yet: judged in the background (one server per plan — a claim on
//                 the row; at most rules.judges at once per process, the rest left for the next Home — no queue), never waited for; when it comes, the people who may see the plan hear `agenda`
//   answerPlace — 「이 곳으로 안내」 · 「안내할 곳 없어요」: my answer, for that plan and that place only
// The judgment and the answers live on the plan's row (pro_agenda_items.place_nav, sql/088_agenda_place.sql):
//   {judged: {loc, state, p, by, model, at}, judging: <when a server took it>, retry: {loc, tries, next}, people: {<user>: {loc, query | none, at}}}
// Every write touches its own keys only (`||` / jsonb_set on the row's current value): a judgment never takes an answer away, nor an answer a
// judgment. A database where 088 has not run yet: the column is not read by name anywhere (the plans are read with `i.*`), so Home keeps its
// plans; a write meets 42703 on place_nav — said once (part 「place」), quiet for 10 minutes, and the button only asks.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { L } from '../lang.js'
import { withTenant } from '../tenant.js'
import { hideUrls, dropUrls } from './remind.js'
import { weighOptions, limiter } from './weigh.js'
// (the column a 42703 names — the agenda's one reading of it; store.js imports this module too, used only inside functions both ways)
import { columnOf } from './store.js'

export const PLACE_DEFAULTS = {
  on: true,
  // a button that opens at once from goMin of 「찾아 갈 곳」; none from noneMin of 「가는 곳 없음」; anything else asks
  goMin: 0.6, noneMin: 0.6,
  // the model's answer within timeoutMs (the first token at most 8 s, then the JSON answer); a judgment that did not come is tried again
  // retryMin later (when Home shows the plan), at most tries times; judges at once per server process; a claim older than claimMin is taken over
  timeoutMs: 8000, retryMin: 10, tries: 3, judges: 3, claimMin: 2,
  // the most a map app is given, and the most a person's answer may be
  queryChars: 100,
}
export const NAV_CHOICES = ['ask', 'naver', 'kakaomap', 'system']
// 바로 길 안내 (lib/agenda/route.js, change android-nav-direct-route): apps that open only on a route — chosen only where the company has their
// key (routes/agenda.js PUT /agenda/prefs)
export const ROUTE_ONLY = ['tmap', 'kakaonavi']
const T = () => config.tenantId
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code && { code }) })
const clean = (s, n = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const at = () => new Date().toISOString()

export const placeRules = (sk) => ({ ...PLACE_DEFAULTS, ...(sk?.rules?.place || {}) })
// the company's skill (rules.place.on) and the server (PRO_AGENDA_PLACE=0) can turn it off
export const placeOn = (rules = PLACE_DEFAULTS) => rules?.on !== false && process.env.PRO_AGENDA_PLACE !== '0'

// ---------- a database where sql/088_agenda_place.sql has not run yet ----------
const COLUMN = 'place_nav'
export const notYet = (e) => e?.code === '42703' && columnOf(e) === COLUMN
let gone = 0
let told = false
export function placeMissing(e) {
  if (!notYet(e)) return false
  gone = Date.now()
  if (!told) {
    told = true
    console.warn('[agenda] 길 안내 (pro_agenda_items.place_nav) is not in this database yet — run server/sql/088_agenda_place.sql; until then the button only asks')
  }
  return true
}
export const placeAbsent = () => !!gone && Date.now() - gone < 10 * 60_000
// (tests) as a server just started
export const _forgetPlaceMissing = () => { gone = 0; told = false }

// ---------- what the model is asked (pure) ----------
export const placeOptions = () => [
  { key: 'go', label: L('찾아 갈 곳 — 주소 · 건물 · 가게 · 역 · 시설 이름처럼 지도 앱에서 검색해 찾아갈 수 있는 곳이다',
    'A place to go — an address, a building, a shop, a station or a venue a map app can find by searching') },
  { key: 'none', label: L('가는 곳 없음 — 온라인 · 화상 회의 · 전화라서 갈 곳이 없다',
    'Nowhere to go — it is online, a video call or a phone call') },
  { key: 'unclear', label: L('어디인지 모름 — 가는 곳이지만 「3층 회의실」 · 「본사」 · 「거기」처럼 글만으로는 지도에서 찾을 이름이 없다',
    "Somewhere, but where is not said — a place to go whose words (「the 3rd floor meeting room」, 「head office」, 「there」) give no name a map could find") },
]
// item: lib/agenda/store.js itemOf. An address in the title or the place only by its domain (the same as in the notices); the join address
// itself is never shown — only that there is one
export function placeState(item, lang = 'ko') {
  return [
    `${L('약속', 'Plan')}: ${clean(hideUrls(item.title, lang), 200)}`,
    `${L('곳', 'Where')}: ${clean(hideUrls(item.location, lang), 300) || L('(글에 없음)', '(not said)')}`,
    item.link ? L('온라인 참여 주소가 있음', 'Has an online join address') : L('온라인 참여 주소 없음', 'No online join address'),
  ].join('\n')
}
const DEFAULT_QUESTION = '이 약속의 곳은 지도 앱에서 찾아 갈 수 있는 곳입니까?'

// → {p: {go, none, unclear}, by, model} or null (the model could not be read). deps (tests): {odds, weigh}
export async function judgePlace(item, { skill = null, odds, weigh } = {}) {
  const sk = skill || await (await import('./read.js')).agendaSkill()
  const rules = placeRules(sk)
  return weighOptions({ state: placeState(item), question: sk.prompts?.place || DEFAULT_QUESTION, options: placeOptions(),
    oddsMs: rules.timeoutMs, timeoutMs: rules.timeoutMs, tag: 'place', ...(odds ? { odds } : {}), ...(weigh ? { weigh } : {}) })
}

// ---------- the rules (pure) ----------
export function decidePlace(p, rules = PLACE_DEFAULTS) {
  const w = (k) => Math.max(0, Number(p?.[k]) || 0)
  if (w('go') >= (rules.goMin ?? PLACE_DEFAULTS.goMin)) return 'go'
  if (w('none') >= (rules.noneMin ?? PLACE_DEFAULTS.noneMin)) return 'none'
  return 'ask'
}
// the words a map app is given: no address, one line, at most n characters
export const searchWords = (text, n = PLACE_DEFAULTS.queryChars) => dropUrls(text).replace(/\s+/g, ' ').trim().slice(0, n)

// a place found for 바로 길 안내 (lib/agenda/route.js — Kakao's id, name, address and coordinates)
export const destOf = (c) => (c ? { id: String(c.id || ''), name: String(c.name || ''), addr: String(c.addr || ''), lat: Number(c.lat), lon: Number(c.lon) } : null)
// the place already found for these words: my own pick, else the plan's look-up when it was clear (place_nav.routes[<words>].state 'go')
export function knownDest(pn = {}, mine = null, words = '') {
  if (mine?.pick && mine.pick.q === words) return destOf(mine.pick)
  const r = pn?.routes?.[words]
  return r?.state === 'go' && r.cands?.[0] ? destOf(r.cands[0]) : null
}

// the 「길 안내」 of one plan for one person → {state: 'go' | 'ask', query, mine?, dest?} or null (no button). The place's words as they are now
// (item.location) decide which judgment and which answer still hold: one made for other words is not used. dest: where 바로 길 안내 opens
// at once (a place already found for the words — lib/agenda/route.js), only for a button that opens at once.
export function navOf(item, userId, rules = PLACE_DEFAULTS) {
  if (!placeOn(rules)) return null
  const loc = String(item?.location || '')
  const query = searchWords(loc, rules.queryChars)
  const pn = item?.placeNav || {}
  const mine = pn.people?.[String(userId)]
  const withDest = (nav) => { const dest = knownDest(pn, mine?.loc === loc ? mine : null, nav.query); return dest ? { ...nav, dest } : nav }
  // (a pick alone — 바로 길 안내's 「어느 곳인가요?」 — keeps the place's own words)
  if (mine && mine.loc === loc) return mine.none ? null : withDest({ state: 'go', query: String(mine.query || query), mine: true })
  if (!query) return null
  const j = pn.judged
  if (j && j.loc === loc) {
    if (j.state === 'none') return null
    return j.state === 'go' ? withDest({ state: 'go', query }) : { state: 'ask', query }
  }
  return { state: 'ask', query }
}

// the whole of one judgment (the first token and the JSON answer together — lib/judge.js may itself try a judgment server, then the model):
// at most twice timeoutMs, and always 10 s short of claimMin — a judgment still out by then is taken as not received, so a server never
// judges a place another server has taken over (spec 「여러 서버 · 여러 사람이어도…」)
export const budgetOf = (rules = PLACE_DEFAULTS) => Math.max(1000, Math.min(2 * (Number(rules.timeoutMs) || PLACE_DEFAULTS.timeoutMs),
  (Number(rules.claimMin) || PLACE_DEFAULTS.claimMin) * 60_000 - 10_000))
export async function judgeWithin(item, { sk = null, rules = PLACE_DEFAULTS, deps = {} } = {}) {
  const budget = budgetOf(rules)
  let timer
  const late = new Promise((r) => { timer = setTimeout(() => r(null), budget) })
  try {
    return await Promise.race([judgePlace(item, { skill: sk, ...(deps.odds ? { odds: deps.odds } : {}), ...(deps.weigh ? { weigh: deps.weigh } : {}) }).catch(() => null), late])
  } finally { clearTimeout(timer) }
}

// ---------- the judgments (DB) ----------
const judges = limiter()
// (tests) every judgment started, finished
export const idle = () => judges.idle()

// does this plan still need a judgment for the words of its place, and may it be asked now? (what the claim below checks again in the DB)
export function owed(item, rules = PLACE_DEFAULTS, now = new Date()) {
  const loc = String(item?.location || '')
  if (!searchWords(loc, rules.queryChars)) return false
  const pn = item?.placeNav || {}
  if (pn.judged?.loc === loc) return false
  const t = new Date(now).getTime()
  if (pn.judging && t - Date.parse(pn.judging) < (rules.claimMin ?? PLACE_DEFAULTS.claimMin) * 60_000) return false
  const r = pn.retry
  if (r?.loc === loc && (Number(r.tries) >= (rules.tries ?? PLACE_DEFAULTS.tries) || t < Date.parse(r.next || 0))) return false
  return true
}

// one server takes the judgment of a plan's place: the row says so first (a claim older than claimMin may be taken over); → true when this
// server has it
async function claim(item, rules) {
  const rows = await q(`update pro_agenda_items set place_nav = coalesce(place_nav, '{}'::jsonb) || jsonb_build_object('judging', now()::text)
                        where id=$1 and tenant_id=$2 and location=$3
                          and (place_nav->'judged'->>'loc') is distinct from $3
                          and (place_nav->>'judging' is null or (place_nav->>'judging')::timestamptz < now() - make_interval(mins => $4))
                          and ((place_nav->'retry'->>'loc') is distinct from $3
                               or ((place_nav->'retry'->>'tries')::int < $5 and (place_nav->'retry'->>'next')::timestamptz <= now()))
                        returning id`, [item.id, T(), item.location, Number(rules.claimMin) || PLACE_DEFAULTS.claimMin, Number(rules.tries) || PLACE_DEFAULTS.tries])
  return rows.length > 0
}

// the judgment of one plan (claimed): written for the words it was made for — the other keys (the people's answers) stay as they are
async function judgeOne(item, { sk, rules, deps = {} }) {
  if (!(await claim(item, rules))) return null
  const j = await judgeWithin(item, { sk, rules, deps })
  if (!j) {
    await q(`update pro_agenda_items set place_nav = (coalesce(place_nav, '{}'::jsonb) - 'judging') || jsonb_build_object('retry', jsonb_build_object('loc', $3::text,
               'tries', case when place_nav->'retry'->>'loc' = $3 then coalesce((place_nav->'retry'->>'tries')::int, 0) + 1 else 1 end,
               'next', (now() + make_interval(mins => $4))::text))
             where id=$1 and tenant_id=$2`, [item.id, T(), item.location, Number(rules.retryMin) || PLACE_DEFAULTS.retryMin])
    return { item: item.id, state: null }
  }
  const state = decidePlace(j.p, rules)
  const judged = { loc: item.location, state, p: j.p, by: j.by, model: j.model || null, at: at() }
  await q(`update pro_agenda_items set place_nav = (coalesce(place_nav, '{}'::jsonb) - 'judging' - 'retry') || jsonb_build_object('judged', $3::jsonb)
           where id=$1 and tenant_id=$2 and location=$4`, [item.id, T(), JSON.stringify(judged), item.location])
  // the people who may see the plan: their open Home cards change in place (those of this server's connections — lib/bus.js is per process)
  for (const u of item.participants || []) if (!(item.dismissedBy || []).includes(u)) emit(u, 'agenda', {})
  return { item: item.id, state }
}

// the plans Home is about to show (lib/agenda/store.js upcoming · lib/agenda/trip.js tripsOf): those with no judgment for their place yet are
// judged in the background — never waited for (deps.wait: a test waits)
// Only as many as there are free places in this process (rules.judges), never one already being judged here: the rest wait for no one —
// the next Home that shows them picks them again (nothing piles up in memory)
const judging = new Set() // tenant:plan being judged in this process
export function owePlaces(items, { sk = null, rules = PLACE_DEFAULTS, now = new Date(), deps = {} } = {}) {
  if (!placeOn(rules) || placeAbsent()) return null
  const tenant = T()
  const free = Math.max(0, (Number(rules.judges) || PLACE_DEFAULTS.judges) - judging.size)
  const list = (items || []).filter((it) => owed(it, rules, now) && !judging.has(`${tenant}:${it.id}`)).slice(0, free)
  if (!list.length) return null
  for (const it of list) judging.add(`${tenant}:${it.id}`)
  // (every judgment settles before the job does — one that fails does not leave the others counted as under way)
  const job = withTenant(tenant, () => Promise.allSettled(list.map((item) => judgeOne(item, { sk, rules, deps })
    .finally(() => judging.delete(`${tenant}:${item.id}`)))))
    .then((rs) => {
      for (const r of rs) if (r.status === 'rejected' && !placeMissing(r.reason)) console.warn('[agenda] place judge', String(r.reason?.message).slice(0, 160))
      return rs.map((r) => (r.status === 'fulfilled' ? r.value : null))
    })
  judges.track(job)
  return job
}
// (tests) how many judgments this process has under way
export const underWay = () => judging.size

// 「이 곳으로 안내」 {query} · 「안내할 곳 없어요」 {none: true} · 바로 길 안내's 「어느 곳인가요?」 {pick: <candidate id>, query?}: mine, for this plan
// and the words of its place as they are now → {nav}. A pick is one of the candidates this server found for those words (place_nav.routes —
// lib/agenda/route.js); the page names only its id, the place and its coordinates are the server's.
export async function answerPlace(viewer, itemId, body = {}, { rules = PLACE_DEFAULTS } = {}) {
  if (!placeOn(rules)) throw fail(409, L('이 회사는 길 안내를 쓰지 않아요.', 'Directions are turned off here.'), 'place_disabled')
  const S = await import('./store.js')
  const it = await S.visible(viewer.id, itemId)
  if (!it || !['active', 'changed'].includes(it.status)) throw fail(404, L('약속을 찾지 못했어요.', "That plan couldn't be found."))
  const n = Number(rules.queryChars) || PLACE_DEFAULTS.queryChars
  let ans
  if (body?.none === true) ans = { loc: it.location, none: true, at: at() }
  else if (body?.pick != null) {
    const own = searchWords(it.location, n)
    const words = searchWords(String(body.query ?? '').replace(/\s+/g, ' ').trim(), n) || own
    const c = (it.placeNav?.routes?.[words]?.cands || []).find((x) => String(x.id) === String(body.pick))
    if (!c) throw fail(400, L('고를 수 있는 곳이 아니에요. 다시 눌러 주세요.', "That isn't one of the places found. Please press again."), 'bad_pick')
    // (my answer's words when I picked for them, else the place's own words — the pick is for exactly those)
    ans = { loc: it.location, ...(words !== own ? { query: words } : {}), pick: { q: words, ...destOf(c) }, at: at() }
  } else {
    const raw = String(body?.query ?? '').replace(/\s+/g, ' ').trim()
    const query = searchWords(raw, n)
    if (!raw || raw.length > n || !query) throw fail(400, L(`안내할 곳을 ${n}자 안에서 적어 주세요(주소 링크만은 안 돼요).`, `Say where, in ${n} characters at most (a link alone won't do).`), 'bad_place')
    // (a place I already picked for these very words stays — the same answer given again)
    const prev = it.placeNav?.people?.[String(viewer.id)]
    ans = { loc: it.location, query, ...(prev?.loc === it.location && prev.pick?.q === query ? { pick: prev.pick } : {}), at: at() }
  }
  if (placeAbsent()) throw fail(503, L('길 안내 기억은 곧 쓸 수 있어요.', 'Directions will remember this soon.'), 'place_off')
  let row
  try {
    ;[row] = await q(`update pro_agenda_items set place_nav = coalesce(place_nav, '{}'::jsonb)
                        || jsonb_build_object('people', coalesce(place_nav->'people', '{}'::jsonb) || jsonb_build_object($3::text, $4::jsonb))
                      where id=$1 and tenant_id=$2 returning *, to_char(all_day_date, 'YYYY-MM-DD') as all_day`, [it.id, T(), String(viewer.id), JSON.stringify(ans)])
  } catch (e) {
    if (placeMissing(e)) throw fail(503, L('길 안내 기억은 곧 쓸 수 있어요.', 'Directions will remember this soon.'), 'place_off')
    throw e
  }
  emit(viewer.id, 'agenda', {})
  return { ok: true, nav: navOf(row ? S.itemOf(row) : it, viewer.id, rules) }
}

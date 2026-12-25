// 바로 길 안내 (spec openspec/specs/context-app-links 「바로 길 안내는…」, change android-nav-direct-route — 2026-12-19 대시보드 피드백 「티맵과
// 바로길안내도 진행해」): the words of a plan's place → where exactly that is (Kakao Local keyword search, with the company's own REST key —
// lib/mapKeys.js) → the person's map app opened on a route to it, not on a search.
// 사용자 결정(2026-12-19): 키는 회사마다 자기 키 · 처음 바로 길 안내를 쓸 때 「장소 글을 카카오 검색에 보낸다」를 한 번 알리고 설정에서 끌 수 있게 ·
// 검색 결과가 분명하면 바로, 애매하면 후보 3개 중 고르기(고른 것은 그 사람 · 그 장소 글에 기억).
//   searchPlaces — the words → candidate places {id, name, addr, cat, lat, lon} (Kakao Local keyword search). Only the words go to Kakao (the
//                  place's words or the person's own answer — an address in them left out, at most 100 characters): no title, no person,
//                  no location of anyone. The key goes in the request's header and nowhere else (no log line, no error message has it).
//   judgeRoute   — is the first candidate the plan's place? The model weighs three options (the first · one of them, but which is not said ·
//                  none of them) — the first token's odds, else JSON (lib/agenda/weigh.js, as the place judgment); it is shown the plan's
//                  title and place words (an address only by its domain) and the candidates' public names, categories and addresses.
//   decideRoute  — the rules (skills/agenda-reminders rules.json `route`): first ≥ firstMin → 'go' (that place); none ≥ noneMin → 'search'
//                  (the map app searches the words, as before); anything else → 'pick' (the person picks among rules.cands candidates).
//                  No word is read here.
//   routeFor     — POST /api/agenda/:id/route: one search and one judgment for the words of one plan, whichever server and however many
//                  people press (a claim on the row — place_nav.routing[<words>] — then the result in place_nav.routes[<words>]); a server
//                  that finds the words claimed waits for the result a little, else the press searches as before. The person's own pick
//                  (place_nav.people[<user>].pick — lib/agenda/place.js answerPlace {pick}) comes first.
//   routeInfo    — what Home is told (prefs.route): whether 바로 길 안내 is there for this person, and which keyed apps (티맵 · 카카오내비) are.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'
import { hideUrls } from './remind.js'
import { weighOptions } from './weigh.js'
import { placeOn, placeRules, searchWords, placeMissing, placeAbsent, PLACE_DEFAULTS, destOf } from './place.js'
// (the company's keys — read only when 바로 길 안내 is asked about: lib/mapKeys.js opens the vault)
const MK = () => import('../mapKeys.js')
const mapKey = async (which) => (await MK()).mapKey(which)
const mapKeysInfo = async () => (await MK()).mapKeysInfo()

export const ROUTE_DEFAULTS = {
  on: true,
  // 'go' from firstMin of 「첫 결과」; 'search' from noneMin of 「없음」; anything else: the person picks among `cands` candidates
  firstMin: 0.7, noneMin: 0.6, cands: 3,
  // how many candidates the model is shown (Kakao's first `fetch`), how long Kakao may take, the model's answer (the first token, then JSON)
  fetch: 5, searchMs: 3000, timeoutMs: 8000,
  // the whole of one look-up (search and judgment) and a waiting press; a claim older than claimSec is someone else's to take over
  waitMs: 12000, claimSec: 30,
  // at most perHour new look-ups (Kakao and the model) for one person in one server process an hour — past it a press searches as before
  perHour: 30,
}
// the apps a route opens (android NavApps.kt — the same ids). 티맵 · 카카오내비 open only on a route, and only with the company's app key
export const ROUTE_APPS = ['naver', 'kakaomap', 'system', 'tmap', 'kakaonavi']
export const KEYED = { tmap: 'tmap', kakaonavi: 'kakaoNative' }
const T = () => config.tenantId
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code && { code }) })
const clean = (s, n = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

export const routeRules = (sk) => ({ ...ROUTE_DEFAULTS, ...(sk?.rules?.route || {}) })
// the company's skill (rules.route.on) and the server (PRO_AGENDA_ROUTE=0) can turn it off; it needs 길 안내 itself on
export const routeOn = (rules = ROUTE_DEFAULTS, place = PLACE_DEFAULTS) => placeOn(place) && rules?.on !== false && process.env.PRO_AGENDA_ROUTE !== '0'

// ---------- what Home is told ----------
// prefs: lib/agenda/store.js prefsOf. → {can: false} | {can: true, on, told, apps}
//   can  — the company has its Kakao REST key and 길 안내 · 바로 길 안내 are on
//   on   — mine: 바로 길 안내 on (설정 › 계정 › 연결 — off: the map app searches, as before)
//   told — I have been told once that the words of a place go to Kakao's search (the first 바로 길 안내)
//   apps — the apps a route may open here: the three of 길 안내, and 티맵 · 카카오내비 when the company has their keys
export async function routeInfo(prefs = {}, { place = PLACE_DEFAULTS, rules = ROUTE_DEFAULTS, keys = mapKeysInfo } = {}) {
  if (!routeOn(rules, place)) return { can: false }
  const has = await keys().catch(() => ({}))
  if (!has?.kakaoRest?.saved) return { can: false }
  return { can: true, on: prefs.route !== false, told: !!prefs.routeTold,
    apps: ['naver', 'kakaomap', 'system', ...Object.keys(KEYED).filter((a) => has?.[KEYED[a]]?.saved)] }
}

// ---------- Kakao Local keyword search ----------
// → [{id, name, addr, cat, lat, lon}] (Kakao's order — its accuracy). A failure throws {status} without the key in it.
export async function searchPlaces(words, key, { size = ROUTE_DEFAULTS.fetch, timeoutMs = ROUTE_DEFAULTS.searchMs, fetchFn = fetch } = {}) {
  const base = process.env.PRO_KAKAO_LOCAL_URL || 'https://dapi.kakao.com'
  const u = `${base}/v2/local/search/keyword.json?query=${encodeURIComponent(words)}&size=${Math.max(1, Math.min(15, Number(size) || 5))}`
  let r
  try {
    r = await fetchFn(u, { headers: { Authorization: `KakaoAK ${key}` }, signal: AbortSignal.timeout(timeoutMs) })
  } catch (e) { throw fail(504, `kakao local: ${e?.name === 'TimeoutError' ? 'timeout' : 'unreachable'}`) }
  if (!r.ok) throw fail(r.status, `kakao local: ${r.status}`)
  const j = await r.json().catch(() => ({}))
  return (Array.isArray(j?.documents) ? j.documents : []).map((d) => ({
    id: clean(d.id, 40), name: clean(d.place_name, 80), addr: clean(d.road_address_name || d.address_name, 120), cat: clean(d.category_name, 80),
    lat: Number(d.y), lon: Number(d.x),
  })).filter((c) => c.name && Number.isFinite(c.lat) && Number.isFinite(c.lon) && Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180)
}

// ---------- what the model is asked (pure) ----------
export const routeOptions = () => [
  { key: 'first', label: L('첫 결과 — 검색 결과의 1번이 이 약속의 곳이다(이름 · 지점 · 지역이 맞고 다른 후보와 헷갈릴 여지가 적다)',
    "The first — result 1 is this plan's place (its name, branch and area fit, and it is hard to mistake for another)") },
  { key: 'pick', label: L('후보 중 고름 — 약속의 곳은 후보 가운데 있을 수 있지만 글만으로는 1번이라고 정할 수 없다(같은 이름의 지점이 여럿 등)',
    "One of them — the place may be among the results, but the words do not say it is result 1 (many branches of one name, …)") },
  { key: 'none', label: L('없음 — 검색 결과 가운데 이 약속의 곳이 없어 보인다', "None — the plan's place does not seem to be among the results") },
]
// item: lib/agenda/store.js itemOf. The plan's title and the words searched (an address only by its domain), and the candidates as Kakao
// gave them — nothing else of the plan (no notes, no people, no join address, no coordinates)
export function routeState(item, words, cands, lang = 'ko') {
  return [
    `${L('약속', 'Plan')}: ${clean(hideUrls(item.title, lang), 200)}`,
    `${L('곳(약속에 적힌 글)', 'Where (as the plan says)')}: ${clean(hideUrls(words, lang), 200)}`,
    `${L('지도 검색 결과', 'Map search results')}:`,
    ...cands.map((c, i) => `${i + 1}. ${clean(c.name, 80)}${c.cat ? ` · ${clean(c.cat, 80)}` : ''}${c.addr ? ` · ${clean(c.addr, 120)}` : ''}`),
  ].join('\n')
}
const DEFAULT_QUESTION = '지도 검색 결과의 1번이 이 약속의 곳입니까?'

// → {p: {first, pick, none}, by, model} or null. deps (tests): {odds, weigh}
export async function judgeRoute(item, words, cands, { skill = null, odds, weigh } = {}) {
  const sk = skill || await (await import('./read.js')).agendaSkill()
  const rules = routeRules(sk)
  return weighOptions({ state: routeState(item, words, cands), question: sk.prompts?.route || DEFAULT_QUESTION, options: routeOptions(),
    oddsMs: rules.timeoutMs, timeoutMs: rules.timeoutMs, tag: 'route', ...(odds ? { odds } : {}), ...(weigh ? { weigh } : {}) })
}

// ---------- the rules (pure) ----------
export function decideRoute(p, rules = ROUTE_DEFAULTS) {
  const w = (k) => Math.max(0, Number(p?.[k]) || 0)
  if (w('first') >= (rules.firstMin ?? ROUTE_DEFAULTS.firstMin)) return 'go'
  if (w('none') >= (rules.noneMin ?? ROUTE_DEFAULTS.noneMin)) return 'search'
  return 'pick'
}
// a stored look-up → what a press does: {state: 'go', dest} · {state: 'pick', cands} · {state: 'search'}
export function pressOf(found, rules = ROUTE_DEFAULTS) {
  if (found?.state === 'go' && found.cands?.[0]) return { state: 'go', dest: destOf(found.cands[0]) }
  if (found?.state === 'pick' && found.cands?.length) return { state: 'pick', cands: found.cands.slice(0, rules.cands || 3).map((c) => ({ ...destOf(c), cat: c.cat || '' })) }
  return { state: 'search' }
}
// the whole of one look-up, always short of the claim (a server never looks up words another server has taken over)
export const budgetOf = (rules = ROUTE_DEFAULTS) => Math.max(1000, Math.min(Number(rules.waitMs) || ROUTE_DEFAULTS.waitMs,
  (Number(rules.claimSec) || ROUTE_DEFAULTS.claimSec) * 1000 - 5000))

// ---------- one look-up per plan and words, whichever server (DB) ----------
async function claim(item, words, rules) {
  const rows = await q(`update pro_agenda_items set place_nav = coalesce(place_nav, '{}'::jsonb)
                          || jsonb_build_object('routing', coalesce(place_nav->'routing', '{}'::jsonb) || jsonb_build_object($3::text, now()::text))
                        where id=$1 and tenant_id=$2
                          and (place_nav->'routes'->$3::text) is null
                          and ((place_nav->'routing'->>$3::text) is null or (place_nav->'routing'->>$3::text)::timestamptz < now() - make_interval(secs => $4))
                        returning id`, [item.id, T(), words, Number(rules.claimSec) || ROUTE_DEFAULTS.claimSec])
  return rows.length > 0
}
const release = (item, words) => q(`update pro_agenda_items set place_nav = coalesce(place_nav, '{}'::jsonb)
                                      || jsonb_build_object('routing', coalesce(place_nav->'routing', '{}'::jsonb) - $3::text)
                                    where id=$1 and tenant_id=$2`, [item.id, T(), words])
// the result for those words — only those keys (the people's answers · the place judgment stay as they are). The look-ups kept are those
// of words still in use: these, the place's own (own), and the people's answers — one an answer no longer has goes (no pile of old words)
const keep = (item, words, found, own) => q(`update pro_agenda_items set place_nav = coalesce(place_nav, '{}'::jsonb)
                                          || jsonb_build_object('routes', (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
                                                                           from jsonb_each(coalesce(place_nav->'routes', '{}'::jsonb) || jsonb_build_object($3::text, $4::jsonb)) e
                                                                           where e.key = $3 or e.key = $5
                                                                              or e.key in (select p.value->>'query' from jsonb_each(coalesce(place_nav->'people', '{}'::jsonb)) p)),
                                                                'routing', coalesce(place_nav->'routing', '{}'::jsonb) - $3::text)
                                        where id=$1 and tenant_id=$2`, [item.id, T(), words, JSON.stringify(found), own])
const stored = async (item, words) => (await q(`select place_nav->'routes'->$3::text as r from pro_agenda_items where id=$1 and tenant_id=$2`, [item.id, T(), words]))[0]?.r || null
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
function within(ms, p) {
  let timer
  return Promise.race([p, new Promise((r) => { timer = setTimeout(() => r(null), ms) })]).finally(() => clearTimeout(timer))
}

// → the stored look-up {state, cands, p, by, model, at} or a fallback {state: 'search'} (not stored: Kakao or the database could not be
// reached in time — the next press tries again)
export async function lookUp(item, words, { key, rules = ROUTE_DEFAULTS, skill = null, deps = {} } = {}) {
  if (placeAbsent()) return { state: 'search' }
  let mine
  try { mine = await claim(item, words, rules) } catch (e) { if (placeMissing(e)) return { state: 'search' }; throw e }
  const budget = budgetOf(rules)
  if (!mine) {
    // another server has these words: its result, when it comes in time
    for (const end = Date.now() + budget; Date.now() < end; await sleep(deps.pollMs || 400)) {
      const r = await stored(item, words)
      if (r) return r
    }
    return { state: 'search' }
  }
  const job = (async () => {
    const cands = await (deps.search || searchPlaces)(words, key, { size: rules.fetch, timeoutMs: rules.searchMs })
    if (!cands.length) return { state: 'search', n: 0, at: new Date().toISOString() }
    const shown = cands.slice(0, Math.max(rules.cands || 3, rules.fetch || 5))
    const j = await judgeRoute(item, words, shown, { skill, ...(deps.odds ? { odds: deps.odds } : {}), ...(deps.weigh ? { weigh: deps.weigh } : {}) }).catch(() => null)
    // (no judgment: the person picks — never a guess)
    const state = j ? decideRoute(j.p, rules) : 'pick'
    return { state, cands: state === 'go' ? shown.slice(0, 1) : state === 'pick' ? shown.slice(0, rules.cands || 3) : [], n: cands.length,
      p: j?.p || null, by: j?.by || null, model: j?.model || null, at: new Date().toISOString() }
  })()
  let found = null
  try { found = await within(budget, job) } catch (e) {
    console.warn('[agenda] route search', String(e?.message || '').slice(0, 80))
  }
  if (!found) { await release(item, words).catch(() => {}); return { state: 'search' } }
  await keep(item, words, found, searchWords(item.location, PLACE_DEFAULTS.queryChars)).catch((e) => { if (!placeMissing(e)) console.warn('[agenda] route keep', String(e?.message).slice(0, 120)) })
  return found
}

// one person's new look-ups in this server process (rules.perHour an hour): a safety net under the words a press may use (the place's own
// or the person's saved answer) — per process, like the place judgments' rules.judges
const looks = new Map() // `${tenant}:${user}` → [times]
export function mayLookUp(userId, rules = ROUTE_DEFAULTS, now = Date.now()) {
  const k = `${T()}:${userId}`
  const hour = now - 3600_000
  const ts = (looks.get(k) || []).filter((t) => t > hour)
  if (ts.length >= (Number(rules.perHour) || ROUTE_DEFAULTS.perHour)) { looks.set(k, ts); return false }
  ts.push(now)
  looks.set(k, ts)
  if (looks.size > 5000) for (const [key, v] of looks) if (!v.some((t) => t > hour)) looks.delete(key)
  return true
}
// (tests) as a server just started
export const _forgetLooks = () => looks.clear()

// POST /api/agenda/:id/route {query, app} → {state: 'go', dest, key?} | {state: 'pick', cands, key?} | {state: 'search'}
//   query — the words the press opens: the place's own, or my saved answer for the place as it is now (「어디로 안내할까요?」 — anything else
//   is 400 not_this_place: only a plan's words go to Kakao); app — the app it opens (ROUTE_APPS). key: the app key of 티맵 · 카카오내비 (those
//   apps open only with it — the Android app takes it from here at the press and keeps nothing); no other app is given a key.
// 409 route_off (no company key · turned off) · route_mine_off (I turned it off) · route_untold (I have not been told yet that the words go
// to Kakao — the notice comes first, on the server too) · route_app_off (no key for that app), 404, 400.
export async function routeFor(viewer, itemId, body = {}, { sk = null, deps = {} } = {}) {
  const skill = sk || await (await import('./read.js')).agendaSkill()
  const place = placeRules(skill)
  const rules = routeRules(skill)
  const keyOf = deps.key || mapKey
  if (!routeOn(rules, place)) throw fail(409, L('이 회사는 바로 길 안내를 쓰지 않아요.', 'Direct directions are turned off here.'), 'route_off')
  const app = String(body?.app || '')
  if (!ROUTE_APPS.includes(app)) throw fail(400, L('고를 수 없는 길 안내 앱이에요.', "That directions app can't be chosen."), 'bad_nav')
  const key = await keyOf('kakaoRest')
  if (!key) throw fail(409, L('이 회사는 바로 길 안내를 쓰지 않아요.', 'Direct directions are turned off here.'), 'route_off')
  const appKey = KEYED[app] ? await keyOf(KEYED[app]) : null
  if (KEYED[app] && !appKey) throw fail(409, L('이 회사는 그 앱으로 바로 길 안내를 쓰지 않아요.', "That app can't be used for directions here."), 'route_app_off')
  const S = await import('./store.js')
  const prefs = await (deps.prefsOf || S.prefsOf)(viewer.id)
  if (prefs.route === false) throw fail(409, L('바로 길 안내를 꺼 두셨어요.', 'You turned direct directions off.'), 'route_mine_off')
  if (!prefs.routeTold) throw fail(409, L('바로 길 안내를 처음 쓰기 전에 안내를 먼저 봐 주세요.', 'Please read the note on direct directions first.'), 'route_untold')
  const it = await (deps.visible || S.visible)(viewer.id, itemId)
  if (!it || !['active', 'changed'].includes(it.status)) throw fail(404, L('약속을 찾지 못했어요.', "That plan couldn't be found."))
  const n = Number(place.queryChars) || PLACE_DEFAULTS.queryChars
  const raw = String(body?.query ?? '').replace(/\s+/g, ' ').trim()
  const words = searchWords(raw, n)
  if (!raw || raw.length > n || !words) throw fail(400, L(`안내할 곳을 ${n}자 안에서 적어 주세요(주소 링크만은 안 돼요).`, `Say where, in ${n} characters at most (a link alone won't do).`), 'bad_place')
  // (the key only when the app may open now — a place found or to be picked; a press that searches as before is given none)
  const withKey = (r) => (appKey && r.state !== 'search' ? { ...r, key: appKey } : r)
  // the words: the place's own, or my answer for the place as it is now — nothing else goes to Kakao
  const mine = it.placeNav?.people?.[String(viewer.id)]
  const answered = mine?.loc === it.location && mine.query ? String(mine.query) : null
  if (words !== searchWords(it.location, n) && words !== answered) {
    throw fail(400, L('이 약속의 곳이나 내가 답한 곳만 찾을 수 있어요.', "Only this plan's place, or the one you said, can be looked up."), 'not_this_place')
  }
  // my own pick for these words, for the place as it is now
  if (mine?.loc === it.location && mine.pick?.q === words) return withKey({ state: 'go', dest: destOf(mine.pick), mine: true })
  const stored = it.placeNav?.routes?.[words]
  if (stored) return withKey(pressOf(stored, rules))
  if (!(deps.mayLookUp || mayLookUp)(viewer.id, rules)) return withKey({ state: 'search' })
  return withKey(pressOf(await (deps.lookUp || lookUp)(it, words, { key, rules, skill, deps }), rules))
}

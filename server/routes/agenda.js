// 약속 알림 (lib/agenda/*, spec openspec/specs/agenda-reminders): Home's 「다가오는 약속」, 「이건 아니에요」, 「캘린더에 추가」, and the person's
// 약속 알림 settings. Every plan is read through the one privacy rule (lib/agenda/store.js VISIBLE): mine, of a room I am in now, or of my
// own mailbox — anything else is 404.
//   GET  /agenda                → {items, trips, calendar, prefs}   (items: the next rules.upcomingDays days, soonest first; trips: my open
//                                 출장 준비 cards — lib/agenda/trip.js tripsOf — however far ahead)
//   POST /agenda/:id/dismiss    → {ok, status}
//   POST /agenda/:id/trip/ask   → {ok, run, already?}   「숙소 알아봐 줘」: a look that only reads public pages (lib/agenda/trip.js ask)
//   POST /agenda/:id/trip/done · /trip/skip → {ok, state}   「이미 했어요」 · 「필요 없어요」
//   POST /agenda/:id/calendar   → {ok, plan, already?}
//   GET  /agenda/prefs · PUT /agenda/prefs {on, leadMin, nav} → {on, leadMin, nav, place, choices}   (nav: the person's 길 안내 app —
//                                 lib/agenda/place.js NAV_CHOICES; saving it alone takes no reminder back; place: whether 길 안내 is on here)
//   POST /agenda/:id/place {query} | {none: true} → {ok, nav}   「이 곳으로 안내」 · 「안내할 곳 없어요」 — mine, for that plan and the words of its
//                                 place (lib/agenda/place.js answerPlace): 400 bad_place · 404 · 409 place_disabled · 503 place_off (sql/088 not run)
//   POST /agenda/test/tick {now} — a test stack's clock: the due reminders as of that moment are sent now (lib/agenda/fire.js fireDue).
//        Only with PRO_AGENDA_TEST_CLOCK=1 (production never sets it; otherwise there is no such path — 404), from this machine with no
//        proxy or tunnel in between (X-Forwarded-For · Forwarded · CF-Connecting-IP — a tunnel on the same host looks like this machine:
//        403), signed in (401) as an administrator of the company (403). Review #6.
import express from 'express'
import { L } from '../lib/lang.js'
import { q } from '../lib/supa.js'
import * as S from '../lib/agenda/store.js'
import { agendaSkill } from '../lib/agenda/read.js'
import { fireDue } from '../lib/agenda/fire.js'
import * as TR from '../lib/agenda/trip.js'
import * as PL from '../lib/agenda/place.js'
import { isAdmin as teamAdmin } from '../lib/team.js'

const LOCAL = ['127.0.0.1', '::1', '::ffff:127.0.0.1']
const PROXIED = ['x-forwarded-for', 'forwarded', 'cf-connecting-ip', 'x-real-ip']

// deps (tests): {isAdmin, fire, ask: 「숙소 알아봐 줘」's stand-ins — lib/agenda/trip.js ask deps, answer: TR.answer, savePrefs: S.savePrefs}
export function agendaRoutes(auth, { isAdmin = teamAdmin, fire = fireDue, ask = {}, answer = TR.answer, savePrefs = S.savePrefs, saveNav = S.saveNav, answerPlace = PL.answerPlace } = {}) {
  const r = express.Router()
  // part: what a missing table or column of SQL 067's switches off for a while (lib/agenda/store.js missing) — 'trip' for the 출장 준비 answers
  // (a database with the plans but not the trips yet keeps its plans: independent review)
  const h = (fn, part = 'agenda') => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      // (a database where sql/067_agenda.sql has not run yet — a table, or a column such as pro_profile.agenda: said once on the server —
      // lib/agenda/store.js missing — and 503 here)
      if (S.missing(e, part)) {
        return res.status(503).json({ error: L('약속 알림은 곧 쓸 수 있어요.', 'Plan reminders will be available soon.'), code: 'agenda_off' })
      }
      if (!e.status) console.warn('[agenda]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}) })
    }
  }
  const calendarOf = async (user) => {
    const [acc] = await q('select provider from pro_mail_accounts where user_id=$1', [user.id])
    return (await import('../lib/mailCard.js')).calendarMode(user.id, acc?.provider).catch(() => 'none')
  }
  r.get('/agenda', auth, h(async (req) => {
    const sk = await agendaSkill()
    // (길 안내 — lib/agenda/place.js: each plan's and trip's `nav`; plans with no judgment of their place yet are judged in the background)
    const rules = PL.placeRules(sk)
    const place = { sk, rules }
    // (a database where sql/067_agenda.sql has not run yet: Home shows nothing here — no error, the server said so once)
    const none = (e) => { if (S.missing(e)) return []; throw e }
    const [items, trips, calendar, prefs] = await Promise.all([
      S.absent() ? [] : S.upcoming(req.user, { days: Number(process.env.PRO_AGENDA_UPCOMING_DAYS) || sk.rules.upcomingDays || 7, place }).catch(none),
      S.absent() ? [] : TR.tripsOf(req.user, { place }), calendarOf(req.user), S.prefsOf(req.user.id)])
    return { items, trips, calendar, prefs: { on: prefs.on, leadMin: prefs.leadMin, nav: prefs.nav, place: PL.placeOn(rules) } }
  }))
  r.post('/agenda/:id/place', auth, h(async (req) => answerPlace(req.user, req.params.id, req.body || {}, { rules: PL.placeRules(await agendaSkill()) })))
  r.post('/agenda/:id/dismiss', auth, h((req) => S.dismiss(req.user, req.params.id)))
  r.post('/agenda/:id/calendar', auth, h((req) => S.addToCalendar(req.user, req.params.id)))
  r.post('/agenda/:id/trip/ask', auth, h((req) => TR.ask(req.user, req.session, req.params.id, ask), 'trip'))
  r.post('/agenda/:id/trip/done', auth, h((req) => answer(req.user, req.params.id, 'done'), 'trip'))
  r.post('/agenda/:id/trip/skip', auth, h((req) => answer(req.user, req.params.id, 'not_needed'), 'trip'))
  r.get('/agenda/prefs', auth, h(async (req) => {
    const [p, sk] = await Promise.all([S.prefsOf(req.user.id), agendaSkill()])
    return { on: p.on, leadMin: p.leadMin, nav: p.nav, place: PL.placeOn(PL.placeRules(sk)), choices: sk.rules.leadChoices, navChoices: PL.NAV_CHOICES }
  }))
  // {on, leadMin} and/or {nav}: the 길 안내 app alone is saved without touching the reminders (lib/agenda/store.js saveNav)
  r.put('/agenda/prefs', auth, h(async (req) => {
    const sk = await agendaSkill()
    const body = req.body || {}
    const place = PL.placeOn(PL.placeRules(sk))
    if (body.nav !== undefined) {
      if (!place) throw Object.assign(new Error(L('이 회사는 길 안내를 쓰지 않아요.', 'Directions are turned off here.')), { status: 409, code: 'place_disabled' })
      if (!PL.NAV_CHOICES.includes(body.nav)) throw Object.assign(new Error(L('고를 수 없는 길 안내 앱이에요.', "That directions app can't be chosen.")), { status: 400, code: 'bad_nav' })
    }
    const reminders = body.on !== undefined || body.leadMin !== undefined
    if (reminders) await savePrefs(req.user, { on: body.on, leadMin: body.leadMin }, { choices: sk.rules.leadChoices })
    if (body.nav !== undefined) await saveNav(req.user, body.nav)
    const p = await S.prefsOf(req.user.id)
    return { on: p.on, leadMin: p.leadMin, nav: p.nav, place, choices: sk.rules.leadChoices }
  }))
  r.post('/agenda/test/tick', (req, res, next) => (process.env.PRO_AGENDA_TEST_CLOCK === '1' ? next() : res.status(404).end()), auth, async (req, res) => {
    if (!LOCAL.includes(req.socket.remoteAddress) || PROXIED.some((h) => req.headers[h] != null)) return res.status(403).json({ error: 'this machine only' })
    if (!(await isAdmin(req.user).catch(() => false))) return res.status(403).json({ error: 'administrators only' })
    const now = new Date(req.body?.now || Date.now())
    if (Number.isNaN(now.getTime())) return res.status(400).json({ error: 'now' })
    res.json({ sent: await fire({ now }) })
  })
  return r
}

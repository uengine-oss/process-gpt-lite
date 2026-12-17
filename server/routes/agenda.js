// 약속 알림 (lib/agenda/*, spec openspec/specs/agenda-reminders): Home's 「다가오는 약속」, 「이건 아니에요」, 「캘린더에 추가」, and the person's
// 약속 알림 settings. Every plan is read through the one privacy rule (lib/agenda/store.js VISIBLE): mine, of a room I am in now, or of my
// own mailbox — anything else is 404.
//   GET  /agenda                → {items, trips, calendar, prefs}   (items: the next rules.upcomingDays days, soonest first; trips: my open
//                                 출장 준비 cards — lib/agenda/trip.js tripsOf — however far ahead)
//   POST /agenda/:id/dismiss    → {ok, status}
//   POST /agenda/:id/trip/ask   → {ok, run, already?}   「숙소 알아봐 줘」: a look that only reads public pages (lib/agenda/trip.js ask)
//   POST /agenda/:id/trip/done · /trip/skip → {ok, state}   「이미 했어요」 · 「필요 없어요」
//   POST /agenda/:id/calendar   → {ok, plan, already?}
//   GET  /agenda/prefs · PUT /agenda/prefs {on, leadMin} → {on, leadMin, choices}
//   GET  /agenda/prep-prefs → {topics: [{topic, label, choices: [{value, label}], value}]} · PUT /agenda/prep-prefs {topic, value|null} → {topic, value}
//   POST /agenda/test/tick {now} — a test stack's clock: the due reminders as of that moment are sent now (lib/agenda/fire.js fireDue).
//        Only with PRO_AGENDA_TEST_CLOCK=1 (production never sets it; otherwise there is no such path — 404), from this machine with no
//        proxy or tunnel in between (X-Forwarded-For · Forwarded · CF-Connecting-IP — a tunnel on the same host looks like this machine:
//        403), signed in (401) as an administrator of the company (403). Review #6.
import express from 'express'
import { prefsView, savePref } from '../lib/agenda/prep.js'
import { L, isEn } from '../lib/lang.js'
import { q } from '../lib/supa.js'
import * as S from '../lib/agenda/store.js'
import { agendaSkill } from '../lib/agenda/read.js'
import { fireDue } from '../lib/agenda/fire.js'
import * as TR from '../lib/agenda/trip.js'
import { isAdmin as teamAdmin } from '../lib/team.js'

const LOCAL = ['127.0.0.1', '::1', '::ffff:127.0.0.1']
const PROXIED = ['x-forwarded-for', 'forwarded', 'cf-connecting-ip', 'x-real-ip']

// deps (tests): {isAdmin, fire, ask: 「숙소 알아봐 줘」's stand-ins — lib/agenda/trip.js ask deps, answer: TR.answer, savePrefs: S.savePrefs}
export function agendaRoutes(auth, { isAdmin = teamAdmin, fire = fireDue, ask = {}, answer = TR.answer, savePrefs = S.savePrefs } = {}) {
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
    // (a database where sql/067_agenda.sql has not run yet: Home shows nothing here — no error, the server said so once)
    const none = (e) => { if (S.missing(e)) return []; throw e }
    const [items, trips, calendar, prefs] = await Promise.all([
      S.absent() ? [] : S.upcoming(req.user, { days: Number(process.env.PRO_AGENDA_UPCOMING_DAYS) || sk.rules.upcomingDays || 7 }).catch(none),
      S.absent() ? [] : TR.tripsOf(req.user), calendarOf(req.user), S.prefsOf(req.user.id)])
    return { items, trips, calendar, prefs: { on: prefs.on, leadMin: prefs.leadMin } }
  }))
  r.post('/agenda/:id/dismiss', auth, h((req) => S.dismiss(req.user, req.params.id)))
  r.post('/agenda/:id/calendar', auth, h((req) => S.addToCalendar(req.user, req.params.id)))
  r.post('/agenda/:id/trip/ask', auth, h((req) => TR.ask(req.user, req.session, req.params.id, ask), 'trip'))
  r.post('/agenda/:id/trip/done', auth, h((req) => answer(req.user, req.params.id, 'done'), 'trip'))
  r.post('/agenda/:id/trip/skip', auth, h((req) => answer(req.user, req.params.id, 'not_needed'), 'trip'))
  // 준비 선호 — my own preparation choices (topics and choices are the skill's: agenda-reminders rules.prep.preferences — lib/agenda/prep.js)
  r.get('/agenda/prep-prefs', auth, h((req) => prefsView(req.user.id, { en: isEn() }), 'prep'))
  r.put('/agenda/prep-prefs', auth, h((req) => savePref(req.user.id, String(req.body?.topic || ''), req.body?.value ?? null), 'prep'))
  r.get('/agenda/prefs', auth, h(async (req) => {
    const [p, sk] = await Promise.all([S.prefsOf(req.user.id), agendaSkill()])
    return { on: p.on, leadMin: p.leadMin, choices: sk.rules.leadChoices }
  }))
  r.put('/agenda/prefs', auth, h(async (req) => {
    const sk = await agendaSkill()
    const p = await savePrefs(req.user, { on: req.body?.on, leadMin: req.body?.leadMin }, { choices: sk.rules.leadChoices })
    return { ...p, choices: sk.rules.leadChoices }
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

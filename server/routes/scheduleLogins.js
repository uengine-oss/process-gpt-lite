// 예약마다 로그인 동의 (lib/scheduleLogins.js — spec openspec/specs/scheduled-login-consent). The schedule's owner only, in this company
// (anyone else 404 — the server checks, never the screen alone):
//   GET  /schedule-logins                         → [{scheduleId, name, status, sites, labels, until, capped?, cappedText?, policy?, …}]
//   POST /schedules/:id/login {answer, consentId?}  → the consent — the card's 「허락」 · 「안 함」 (consentId), or Settings' 「허락하기」 (none);
//                                                    409 answered (answered already — another device, another server), 409 capped, 422 no_sites
//   POST /schedules/:id/login/revoke              → the consent — 거두기 (its consented tasks under way stop)
//   POST /schedules/:id/login/allow/revoke        → the consent — 「기억 거두기」: its remembered approvals go, the consent stays
import express from 'express'
import * as SL from '../lib/scheduleLogins.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[schedule-login]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}), ...(e.login ? { login: e.login } : {}) })
})

export function scheduleLoginRoutes(auth) {
  const r = express.Router()
  r.get('/schedule-logins', auth, (req, res) => send(res, SL.list(req.user)))
  r.post('/schedules/:id/login', auth, (req, res) => send(res, SL.answer(req.user, req.params.id, { consentId: String(req.body?.consentId || ''), answer: String(req.body?.answer || '') })))
  r.post('/schedules/:id/login/revoke', auth, (req, res) => send(res, SL.revoke(req.user, req.params.id)))
  r.post('/schedules/:id/login/allow/revoke', auth, (req, res) => send(res, SL.revokeAllow(req.user, req.params.id)))
  return r
}

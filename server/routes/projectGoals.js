// 프로젝트 목표(lib/projectGoals.js): the project's goals, KPIs and the levels of each viewpoint — read by its owner and the people in the project (anyone
// else 404), changed and confirmed by the owner only (403 not_owner). Skills for a wire that does not move: the company's, and — only when the
// owner asks, with the very words shown — outside directories. Bringing one in is POST /folders/github (lib/folders/gitImport.js).
import express from 'express'
import * as PG from '../lib/projectGoals.js'
import * as J from '../lib/projectGoalJobs.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[goals]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}), ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}), ...(typeof e.purpose === 'string' ? { purpose: e.purpose } : {}) })
})

export function projectGoalRoutes(auth) {
  const r = express.Router()
  const at = '/threads/:id/goals'
  r.get(at, auth, (req, res) => send(res, Promise.all([PG.readFor(req.user.id, req.params.id), J.brief(req.params.id)]).then(([s, job]) => (s.canEdit && job ? { ...s, job } : s))))
  // {doc: {goals, wires, targets}, baseId, interview?: {answers}, purpose?}
  r.put(at, auth, (req, res) => send(res, PG.put(req.user.id, req.params.id, req.body || {}).then(async (s) => { await J.forget(req.params.id); return s })))
  // 「목표 정하기」 — the reading and the writing go on behind (lib/projectGoalJobs.js): POST puts the work in and answers at once, GET says how it goes
  // {kind: 'start', fresh?} · {kind: 'draft', purpose, goals: [{title, success, kpi?, evidence?}], answers: [{id, q?, text} | {id, skipped: true}]}
  r.post(`${at}/job`, auth, (req, res) => send(res, J.enqueue(req.user.id, req.params.id, req.body || {})))
  r.get(`${at}/job`, auth, (req, res) => send(res, J.read(req.user.id, req.params.id)))
  // {action: confirm · reject · check · uncheck}
  r.post(`${at}/checks/:check`, auth, (req, res) => send(res, PG.checkAction(req.user.id, req.params.id, req.params.check, req.body?.action)))
  // {action: confirm · reject} — a proposed current value
  r.post(`${at}/kpi/:goal`, auth, (req, res) => send(res, PG.kpiAction(req.user.id, req.params.id, req.params.goal, req.body?.action)))
  // {role, name?, key?, wants?} — who has to be satisfied; a name only as a person writes it
  r.post(`${at}/stakeholders`, auth, (req, res) => send(res, PG.stakeholder(req.user.id, req.params.id, null, req.body || {})))
  r.patch(`${at}/stakeholders/:who`, auth, (req, res) => send(res, PG.stakeholder(req.user.id, req.params.id, req.params.who, req.body || {})))
  r.delete(`${at}/stakeholders/:who`, auth, (req, res) => send(res, PG.stakeholder(req.user.id, req.params.id, req.params.who, null)))
  // {rowId} (a change's id) · {chipId}
  r.post(`${at}/revert`, auth, (req, res) => send(res, PG.revert(req.user.id, req.params.id, req.body || {})))
  r.post(`${at}/wires/:wire/skills`, auth, (req, res) => send(res, PG.wireSkills(req.user, req.params.id, req.params.wire)))
  // {query} — the words that go out, as the person saw them
  r.post(`${at}/wires/:wire/skills/outside`, auth, (req, res) => send(res, PG.wireSkillsOutside(req.user, req.params.id, req.params.wire, req.body || {})))
  // {origin: 'company', skill} · {origin: 'outside', slug, license?} — the owner put this skill to use on the wire
  r.post(`${at}/wires/:wire/practices`, auth, (req, res) => send(res, PG.practice(req.user, req.params.id, req.params.wire, req.body || {})))
  return r
}

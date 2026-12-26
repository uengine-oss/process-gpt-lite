// 프로젝트 목표(lib/projectGoals.js): the project's goals, KPIs and the levels of each viewpoint — read by its owner and the people in the project (anyone
// else 404), changed and confirmed by the owner only (403 not_owner). Skills for a wire that does not move: the company's, and — only when the
// owner asks, with the very words shown — outside directories. Bringing one in is POST /folders/github (lib/folders/gitImport.js).
import express from 'express'
import * as PG from '../lib/projectGoals.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[goals]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}), ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}) })
})

export function projectGoalRoutes(auth) {
  const r = express.Router()
  const at = '/threads/:id/goals'
  r.get(at, auth, (req, res) => send(res, PG.readFor(req.user.id, req.params.id)))
  // {doc: {goals, wires, targets}, baseId, interview?: {answers}}
  r.put(at, auth, (req, res) => send(res, PG.put(req.user.id, req.params.id, req.body || {})))
  r.post(`${at}/interview`, auth, (req, res) => send(res, PG.interview(req.user.id, req.params.id)))
  // {answers: [{id, q?, text} | {id, skipped: true}]}
  r.post(`${at}/draft`, auth, (req, res) => send(res, PG.draft(req.user.id, req.params.id, req.body || {})))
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

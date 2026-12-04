// 프로젝트를 여럿이(lib/projectMembers.js — spec openspec/specs/project-room 「프로젝트를 여럿이」): the people of a project room.
//   GET    /threads/:id/members           → { owner, members: [{id, name, email, state, invitedBy, invitedAt}], me: {mine, member}, ready }
//                                           (the owner or an accepted member; anyone else 404 — a project of someone else's stays unseen)
//   POST   /threads/:id/members {userIds} → { invited, already } — the owner or an accepted member, teammates only (403), 503 not_ready
//                                           without the table (sql/077)
//   POST   /threads/:id/members/answer {choice: accept | decline} → { project } | { declined: true } — the invitee
//   DELETE /threads/:id/members/:uid     → { ok } — oneself: leave; someone else: the owner takes them out
//   GET    /threads/:id/room              → { room: {id, title, members} | null, people, mine } — the project's messenger room (「프로젝트
//                                           대화방」 — lib/projectRoom.js), set right to the project's people; null while no one else is in
import express from 'express'
import * as PM from '../lib/projectMembers.js'
import * as PR from '../lib/projectRoom.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[project-members]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function projectMemberRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/members', auth, (req, res) => send(res, (async () => {
    const t = await PM.projectFor(req.user.id, req.params.id)
    // (not in this project — or no such project: the same 404 either way)
    if (!t || t.kind !== 'project') throw PM.notFound()
    const m = await PM.membersOf(t)
    return { ...m, me: { mine: !t.member, member: !!t.member }, ready: PM.ready() }
  })()))
  r.post('/threads/:id/members', auth, (req, res) => send(res, PM.invite(req.user, req.params.id, req.body?.userIds)))
  r.post('/threads/:id/members/answer', auth, (req, res) => send(res, PM.answer(req.user, req.params.id, req.body?.choice)))
  r.delete('/threads/:id/members/:uid', auth, (req, res) => send(res, PM.remove(req.user, req.params.id, req.params.uid)))
  r.get('/threads/:id/room', auth, (req, res) => send(res, PR.roomFor(req.user, req.params.id)))
  return r
}

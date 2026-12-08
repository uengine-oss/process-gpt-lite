// 프로젝트의 하위 폴더를 통째로 팀원에게 맡기기(lib/projectHandovers.js — spec openspec/changes/project-folder-view-handover specs/project-room).
//   GET  /threads/:id/handovers                     → { ready, handovers: [...], can: {hand, owner, holds, why?} } — the project's people; anyone else 404
//   GET  /threads/:id/handovers/events              → { ready, events: [...] } — the handovers' events, oldest first (the project's process mining)
//   POST /threads/:id/handovers {path, to, note, key} → the handover — the project's owner, or someone holding a folder it is in (403 otherwise);
//                                                      409 taken · place, 404 gone (no such folder now), 503 not_ready without the table (sql/079)
//   POST /threads/:id/handovers/:hid/accept         → {handover, fork} — the receiver: the working copy of that folder alone and its sub-room
//   POST /threads/:id/handovers/:hid/decline {note} · cancel   the receiver declines · the giver (or the project's owner) takes it back
import express from 'express'
import * as HO from '../lib/projectHandovers.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[handovers]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function projectHandoverRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/handovers', auth, (req, res) => send(res, HO.list(req.user, req.params.id)))
  r.get('/threads/:id/handovers/events', auth, (req, res) => send(res, HO.events(req.user, req.params.id)))
  r.post('/threads/:id/handovers', auth, (req, res) => send(res, HO.offer(req.user, req.params.id, { path: req.body?.path || '', to: req.body?.to || null, note: req.body?.note || '', key: req.body?.key || null })))
  r.post('/threads/:id/handovers/:hid/accept', auth, (req, res) => send(res, HO.accept(req.user, req.params.id, req.params.hid)))
  r.post('/threads/:id/handovers/:hid/decline', auth, (req, res) => send(res, HO.decline(req.user, req.params.id, req.params.hid, { note: req.body?.note || '' })))
  r.post('/threads/:id/handovers/:hid/cancel', auth, (req, res) => send(res, HO.cancel(req.user, req.params.id, req.params.hid)))
  return r
}

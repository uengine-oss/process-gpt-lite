// 프로젝트 마일스톤(lib/projectMilestones.js): the room's key dates — read by its owner and the people in the project (a project they cannot
// read is 404), filled once when its owner first opens a project with none, one item added, changed (its name, first and last day) or taken
// out on the panel, a change taken back from its chip or the panel. :item — the id the list gives (an 8-character one or a uuid). The owner changes any item; someone in the project adds, and changes or
// takes out what they added (403 not_yours otherwise — 2026-12-07 change milestone-end-date-edit).
import express from 'express'
import { readFor, addItem, editItem, removeItem, revert, undoChip } from '../lib/projectMilestones.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[milestones]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function projectMilestoneRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/milestones', auth, (req, res) => send(res, readFor(req.user.id, req.params.id)))
  // 「+ 더하기」 {title, date, end?, kind?}
  r.post('/threads/:id/milestones', auth, (req, res) => send(res, addItem(req.user.id, req.params.id, req.body || {})))
  // 고치기 {title?, date?, end? (null or '' — a single day)}
  r.patch('/threads/:id/milestones/:item', auth, (req, res) => send(res, editItem(req.user.id, req.params.id, req.params.item, req.body || {})))
  r.delete('/threads/:id/milestones/:item', auth, (req, res) => send(res, removeItem(req.user.id, req.params.id, req.params.item)))
  // 「되돌리기」: a change by its id {changeId} (the panel's answers call it rowId), or the one a chip points at {chipId}
  r.post('/threads/:id/milestones/revert', auth, (req, res) => send(res, req.body?.chipId ? undoChip(req.user.id, req.params.id, req.body.chipId) : revert(req.user.id, req.params.id, req.body?.changeId || req.body?.rowId)))
  return r
}

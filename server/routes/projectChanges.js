// 프로젝트의 바뀐 기록(lib/projectStore.js): what the room's chips say — a chip's row keeps only content.projectChange = { changeId }.
// GET /api/threads/:id/project-changes?ids=a,b → { changes: [{ id, subject, kind, by, text, at, reverted, revertable }] } — the project's owner and its accepted
// members; revertable is the owner's or the one's who made the change — a saved plan's (kind 'plan'), the owner's or theirs who keep the plan now. Taking one back is each module's own route.
import express from 'express'
import { config } from '../config.js'
import { q } from '../lib/supa.js'
import { L } from '../lib/lang.js'
import { projectFor } from '../lib/projectMembers.js'
import { changesByIds } from '../lib/projectStore.js'
import { plans } from '../lib/projectBoardStore.js'

export async function changesFor(userId, threadId, ids) {
  const t = await projectFor(userId, threadId)
  if (t?.kind !== 'project') throw Object.assign(new Error(L('프로젝트를 찾지 못했어요.', "This project couldn't be found.")), { status: 404 })
  const rows = await changesByIds(threadId, ids)
  const keeps = !t.member || (rows.some((c) => c.kind === 'plan') && await plans(q, threadId, config.tenantId, userId))
  return { changes: rows.map((c) => ({ id: c.id, ...(c.legacyRowId ? { legacyRowId: c.legacyRowId } : {}), subject: c.subject, kind: c.kind, by: c.by, text: c.text, at: c.at, reverted: c.reverted,
    revertable: c.revertable && (!t.member || (c.kind === 'plan' ? keeps : String(c.byUser) === String(userId))) })) }
}

export function projectChangeRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/project-changes', auth, (req, res) => changesFor(req.user.id, req.params.id, String(req.query.ids || '').split(','))
    .then((x) => res.json(x)).catch((e) => {
      if (!e.status) console.warn('[project-changes]', e.stack || e.message)
      res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
    }))
  return r
}

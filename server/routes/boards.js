// HTTP routes of the process boards (프로세스 보드 — change process-kanban-sales-example, server lib/boards/service.js): a board is a view
// of a registered process definition — its instances by step, the bottleneck, filters, and one step's work items handed in together.
// Starting an instance (POST /api/processes/:id/start) and opening one (/routines/<instId>) are the existing ones. Teammates only.
import express from 'express'
import { L } from '../lib/lang.js'
import { requireMember, TeamError } from '../lib/team/access.js'
import * as B from '../lib/boards/service.js'

export function boardRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try {
      await requireMember(req.user)
      const out = await fn(req, res)
      if (out !== undefined && !res.headersSent) res.json(out)
    } catch (e) {
      const known = e instanceof B.BoardError || e instanceof TeamError
      if (!known) console.warn('[boards]', req.method, req.path, e.message)
      if (!res.headersSent) res.status(e.status || 500).json({ error: known ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}) })
    }
  }
  const str = (v) => (typeof v === 'string' ? v.slice(0, 200) : '')
  r.get('/boards', auth, h((req) => B.listBoards(req.user)))
  // a process of the company's process map → its definition's board (the map's 「보드」): {defId | null}
  r.get('/boards/for-map', auth, h((req) => B.boardForMap(req.user, str(req.query.key))))
  r.get('/boards/:defId', auth, h((req) => B.getBoard(req.user, req.params.defId, { stage: str(req.query.stage), status: str(req.query.status), owner: str(req.query.owner), q: str(req.query.q) })))
  r.post('/boards/:defId/batch', auth, h((req) => B.batch(req.user, req.params.defId, req.body || {})))
  return r
}

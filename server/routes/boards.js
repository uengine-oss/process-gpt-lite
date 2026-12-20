// HTTP routes of the process boards (프로세스 보드 — change process-kanban-sales-example, server lib/boards/service.js). Every route is for
// the company's teammates only (requireMember); what each may do on a board is the service's (lib/boards/rules.js — design §8).
import express from 'express'
import { L } from '../lib/lang.js'
import { requireMember, TeamError } from '../lib/team/access.js'
import * as B from '../lib/boards/service.js'
import { BoardError } from '../lib/boards/rules.js'

export function boardRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try {
      await requireMember(req.user)
      const out = await fn(req, res)
      if (out !== undefined && !res.headersSent) res.json(out)
    } catch (e) {
      const known = e instanceof BoardError || e instanceof TeamError
      if (!known) console.warn('[boards]', req.method, req.path, e.message)
      if (!res.headersSent) {
        res.status(e.status || 500).json({ error: known ? e.message : L('처리하지 못했어요.', "I couldn't do that."),
          ...(e.code ? { code: e.code } : {}), ...(e.fields ? { fields: e.fields } : {}), ...(e.role ? { role: e.role } : {}),
          ...(e.missing ? { missing: e.missing } : {}), ...(e.errors ? { errors: e.errors } : {}) })
      }
    }
  }
  const body = (req) => req.body || {}

  r.get('/boards', auth, h((req) => B.listBoards(req.user)))
  r.get('/boards/processes', auth, h((req) => B.processes(req.user)))
  r.get('/boards/templates', auth, h(() => ({ templates: B.templates() })))
  // the board of a process (the process map's 「보드」): {board: id | null}
  r.get('/boards/for', auth, h((req) => B.boardFor(req.user, { kind: String(req.query.kind || ''), key: String(req.query.key || '') })))
  // the board a person would make for a process, nothing saved (its stages from the process's steps, or a template's)
  r.get('/boards/draft', auth, h((req) => B.draft(req.user, { kind: String(req.query.kind || ''), key: String(req.query.key || ''), template: req.query.template ? String(req.query.template) : null })))
  r.post('/boards', auth, h((req) => B.createBoard(req.user, body(req))))
  r.get('/boards/cards/:card', auth, h((req) => B.getCard(req.user, req.params.card)))
  r.post('/boards/cards/:card/move', auth, h((req) => B.moveCard(req.user, req.params.card, body(req))))
  r.patch('/boards/cards/:card', auth, h((req) => B.editCard(req.user, req.params.card, body(req))))
  r.post('/boards/cards/:card/events', auth, h((req) => B.postEvent(req.user, req.params.card, body(req))))
  r.post('/boards/events/:ev/decide', auth, h((req) => B.decide(req.user, req.params.ev, body(req))))
  r.post('/boards/events/:ev/answer', auth, h((req) => B.answer(req.user, req.params.ev, body(req))))
  r.post('/boards/events/:ev/ask-person', auth, h((req) => B.askPerson(req.user, req.params.ev)))
  r.get('/boards/:id', auth, h((req) => B.getBoard(req.user, req.params.id)))
  r.put('/boards/:id', auth, h((req) => B.updateBoard(req.user, req.params.id, body(req))))
  r.put('/boards/:id/members', auth, h((req) => B.setMembers(req.user, req.params.id, body(req).members)))
  r.post('/boards/:id/cards', auth, h((req) => B.createCard(req.user, req.params.id, body(req))))
  return r
}

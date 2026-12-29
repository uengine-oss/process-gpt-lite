// HTTP routes of the process boards (프로세스 보드 — change process-kanban-sales-example, server lib/boards/service.js): a board is a view
// of a registered process definition — its instances by step, the bottleneck, filters, and one step's work items handed in together.
// Starting an instance (POST /api/processes/:id/start) is the existing one; a card opens its case's work screen (/routines/<instId>/work —
// lib/boards/work.js), the instance page (/routines/<instId>) a link from there. A process of the company's process map has its board too
// (/boards/map/:key — lib/boards/mapBoard.js, change process-board-map-bpmn). Teammates only.
import express from 'express'
import { L } from '../lib/lang.js'
import { requireMember, TeamError } from '../lib/team/access.js'
import * as B from '../lib/boards/service.js'
import * as W from '../lib/boards/work.js'
import { linesOf } from '../lib/lines.js'

export function boardRoutes(auth) {
  const r = express.Router()
  const fail = (req, res, e) => {
    const known = e instanceof B.BoardError || e instanceof W.WorkError || e instanceof TeamError || (e.code && e.status && e.status < 500) || e.code === 'not_ready' || e.code === 'model'
    if (!known) console.warn('[boards]', req.method, req.path, e.message)
    if (!res.headersSent) res.status(e.status || 500).json({ error: known ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}) })
  }
  const h = (fn) => async (req, res) => {
    try {
      await requireMember(req.user)
      const out = await fn(req, res)
      if (out !== undefined && !res.headersSent) res.json(out)
    } catch (e) { fail(req, res, e) }
  }
  // (asked about the case: how far its reading is comes line by line to a page that reads lines, change data-ask-anywhere)
  const flow = linesOf({ ready: (req) => requireMember(req.user), fail, name: 'boards' })
  const told = (fn) => (req, res) => (req.accepts(['json', 'application/x-ndjson']) === 'application/x-ndjson' ? flow(fn) : h((q) => fn(q)))(req, res)
  const str = (v) => (typeof v === 'string' ? v.slice(0, 200) : '')
  r.get('/boards', auth, h((req) => B.listBoards(req.user, { project: str(req.query.project) })))
  const filters = (req) => ({ stage: str(req.query.stage), status: str(req.query.status), owner: str(req.query.owner), q: str(req.query.q), project: str(req.query.project) })
  // a process of the company's process map — its board read from its definition each time (change process-board-map-bpmn, lib/boards/mapBoard.js)
  r.get('/boards/map/:key', auth, h(async (req) => (await import('../lib/boards/mapBoard.js')).getMapBoard(req.user, req.params.key, filters(req))))
  r.get('/boards/:defId', auth, h((req) => B.getBoard(req.user, req.params.defId, filters(req))))
  r.post('/boards/:defId/batch', auth, h((req) => B.batch(req.user, req.params.defId, req.body || {})))
  // 지금 단계 업무 화면 (change process-board-first-workitem-view — lib/boards/work.js): a case at the step it is in now (?step= the column the
  // card was in), 「다시 진행」 · 「관리자에게 알리기」 for a case that did not move on, the conversation's 「초안 고치기」, its project, and the
  // action row's 「피드백 보내기」 · 「질문하기」 · 「버림」 (승인 is the instance page's hand-in, POST /todos/:id/submit)
  const text = (v) => (typeof v === 'string' ? v : '')
  r.get('/work/:instId', auth, h((req) => W.workOf(req.user, req.params.instId, { asked: str(req.query.step) })))
  r.post('/work/todos/:todoId/resend', auth, h((req) => W.resend(req.user, req.params.todoId)))
  r.post('/work/todos/:todoId/redraft', auth, told((req, on) => W.redraft(req.user, req.params.todoId, { ask: text(req.body?.ask), values: req.body?.values, surface: str(req.body?.surface) }, { on })))
  r.post('/work/todos/:todoId/feedback', auth, h((req) => W.feedback(req.user, req.params.todoId, { text: text(req.body?.text), values: req.body?.values, surface: str(req.body?.surface) })))
  // the file a step leaves (lib/boards/deliverable.js — change process-board-case-flow D11): the editor's saved copy kept as the step's file, and its
  // draft written here (the first one when no agent did, or again from the reviewer's words)
  r.put('/work/todos/:todoId/document', auth, h((req) => W.keepDocument(req.user, req.params.todoId, { url: text(req.body?.url).slice(0, 2000), name: str(req.body?.name), uploaded: req.body?.uploaded === true })))
  r.post('/work/todos/:todoId/document', auth, h((req) => W.writeDocument(req.user, req.params.todoId, { ask: text(req.body?.ask) })))
  // what the agent is doing on a step, in a line or two (lib/boards/activity.js — D13)
  r.get('/work/todos/:todoId/activity', auth, h(async (req) => (await import('../lib/boards/activity.js')).activityOf(req.user, req.params.todoId)))
  r.post('/work/:instId/ask', auth, told((req, on) => W.ask(req.user, req.params.instId, { text: text(req.body?.text), step: str(req.body?.step) }, { on })))
  r.post('/work/:instId/discard', auth, h((req) => W.discard(req.user, req.params.instId, { reason: text(req.body?.reason) })))
  r.post('/work/:instId/notify', auth, h((req) => W.notifyStuck(req.user, req.params.instId, { step: str(req.body?.step) })))
  r.put('/work/:instId/project', auth, h((req) => W.setProject(req.user, req.params.instId, req.body?.projectId ? String(req.body.projectId) : null)))
  return r
}

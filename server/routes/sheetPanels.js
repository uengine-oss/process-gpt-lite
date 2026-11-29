// HTTP routes of a Home panel bound to a Google sheet (spec sheet-panels): the panel's own frame calls these through
// its parent page (src/components/PanelFrame.vue). Only the panel's owner, with their own Google connection.
//   GET  /api/panels/:id/sheet        the rows (newest first) and the counts by the status column
//   POST /api/panels/:id/sheet/rows   {values: {A: '…', D: true}} → one new row in the bound tab (input columns only)
// A refusal is {error, code, problems?} with 4xx — never 401 (that would sign the person out of Lite).
import express from 'express'
import * as SP from '../lib/sheetPanels/service.js'

export function sheetPanelRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[sheetPanels]', req.method, req.path, e.message)
      const status = e.status && e.status !== 401 ? e.status : e.status === 401 ? 409 : 500
      res.status(status).json({ error: e.message, ...(e.code ? { code: e.code } : {}), ...(e.problems ? { problems: e.problems } : {}) })
    }
  }
  // (the signed-in address goes along: a refusal says when the connected Google account is another one)
  r.get('/panels/:id/sheet', auth, h((req) => SP.rows(req.user.id, req.params.id, { loginEmail: req.user.email })))
  r.post('/panels/:id/sheet/rows', auth, h((req) => SP.append(req.user.id, req.params.id, req.body?.values, { loginEmail: req.user.email })))
  return r
}

// HTTP routes of the company example processes (소프트웨어 공장 · 영업기회 관리 · CS 관리 · 고객사 등록 — lib/examples/company, change company-process-examples):
// what can be turned on, turning one on with who holds each role, taking its sample cases away. Administrators only (the service checks).
import express from 'express'
import { L } from '../lib/lang.js'
import { requireMember, TeamError } from '../lib/team/access.js'
import * as I from '../lib/examples/company/install.js'

export function exampleRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { await requireMember(req.user); res.json(await fn(req)) } catch (e) {
      const known = e instanceof TeamError || (e.code && e.status && e.status < 500) || e.code === 'no_map'
      if (!known) console.warn('[examples]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: known ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}) })
    }
  }
  r.get('/examples', auth, h((req) => I.list(req.user)))
  r.post('/examples/:id/install', auth, h((req) => I.install(req.user, req.params.id, { roles: req.body?.roles && typeof req.body.roles === 'object' ? req.body.roles : {}, samples: req.body?.samples === true, data: req.body?.data === true, engine: String(req.body?.engine || 'def') })))
  r.delete('/examples/:id/samples', auth, h((req) => I.clearSamples(req.user, req.params.id)))
  return r
}

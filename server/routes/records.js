// HTTP routes of the process records (업무 원장 — lib/records). Every route asks lib/records/access.js who the person is to the record.
import express from 'express'
import * as RC from '../lib/records/index.js'

export function recordRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { await RC.assertReady(); res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[records]', req.method, req.path, e.message)
      if (!res.headersSent) res.status(e.status || 500).json({ error: e.message, ...(e.problems ? { problems: e.problems } : {}), ...(e.code && e.status ? { code: e.code } : {}), ...(e.id ? { id: e.id } : {}) })
    }
  }
  const me = (req) => ({ id: req.user.id, name: req.user.name, email: req.user.email, jwt: req.session.access_token })
  const b = (req) => req.body || {}
  r.get('/records', auth, h((q) => RC.list(me(q))))
  r.get('/records/candidates', auth, h((q) => RC.candidates(me(q))))
  r.post('/records/propose', auth, h((q) => RC.propose(me(q), { kind: b(q).kind, key: b(q).key })))
  r.post('/records', auth, h((q) => RC.enable(me(q), b(q))))
  r.get('/records/:id', auth, h((q) => RC.get(me(q), q.params.id)))
  r.get('/records/:id/mapping', auth, h((q) => RC.mapping(me(q), q.params.id)))
  r.put('/records/:id/mapping', auth, h((q) => RC.confirmMapping(me(q), q.params.id, b(q))))
  r.put('/records/:id/settings', auth, h((q) => RC.settings(me(q), q.params.id, b(q))))
  r.post('/records/:id/rebuild', auth, h((q) => RC.rebuild(me(q), q.params.id)))
  r.get('/records/:id/rows', auth, h((q) => RC.rows(me(q), q.params.id, { type: q.query.type, search: q.query.search || '', page: Math.max(0, Number(q.query.page) || 0) })))
  r.post('/records/:id/rows', auth, h((q) => RC.addRow(me(q), q.params.id, b(q))))
  r.put('/records/:id/rows/:oid', auth, h((q) => RC.editRow(me(q), q.params.id, q.params.oid, b(q))))
  r.delete('/records/:id/rows/:oid', auth, h((q) => RC.removeRow(me(q), q.params.id, q.params.oid)))
  r.get('/records/:id/rows/:oid/history', auth, h((q) => RC.history(me(q), q.params.id, q.params.oid)))
  r.post('/records/:id/rows/:oid/erase', auth, h((q) => RC.erase(me(q), q.params.id, q.params.oid, b(q))))
  r.post('/records/:id/sheet', auth, h((q) => RC.sheet(me(q), q.params.id, b(q))))
  r.post('/records/:id/sheet-saved', auth, h((q) => RC.sheetSaved(me(q), q.params.id, b(q))))
  r.get('/records/:id/stats', auth, h((q) => RC.stats(me(q), q.params.id, { from: q.query.from || null })))
  r.get('/records/:id/issues', auth, h((q) => RC.issues(me(q), q.params.id)))
  r.post('/records/:id/issues/resolve', auth, h((q) => RC.resolve(me(q), q.params.id, b(q))))
  return r
}

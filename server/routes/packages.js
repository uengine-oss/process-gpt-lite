// HTTP routes of the process packages (lib/packages, change company-process-examples): what the package repository holds, one package looked
// at, and installing it. Administrators only (the service checks). The repository is the server's setting — no address is taken from a request.
import express from 'express'
import { L } from '../lib/lang.js'
import { requireMember, TeamError } from '../lib/team/access.js'
import * as I from '../lib/packages/install.js'

const TOLD = new Set(['pkg_off', 'pkg_no_repo', 'pkg_network', 'pkg_commit', 'pkg_size', 'skill', 'failed'])
export function packageRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { await requireMember(req.user); res.json(await fn(req)) } catch (e) {
      const known = e instanceof TeamError || (e.code && e.status && e.status < 500) || TOLD.has(e.code)
      if (!known) console.warn('[packages]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: known ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(known && e.code ? { code: e.code } : {}) })
    }
  }
  const jwt = (req) => req.session?.access_token || null, engine = (v) => (v === 'map' ? 'map' : 'def')
  r.get('/packages', auth, h((req) => I.list(req.user, jwt(req), { fresh: req.query.fresh === '1' })))
  r.get('/packages/:id', auth, h((req) => I.detail(req.user, jwt(req), req.params.id, { engine: engine(req.query.engine) })))
  r.post('/packages/:id/install', auth, h((req) => { const b = req.body || {}; return I.install(req.user, jwt(req), req.params.id, { commit: String(b.commit || ''), engine: engine(b.engine), roles: b.roles && typeof b.roles === 'object' && !Array.isArray(b.roles) ? b.roles : {}, name: typeof b.name === 'string' ? b.name : '', withoutTables: b.withoutTables === true, replace: b.replace === true }) }))
  return r
}

// 프로젝트에서 찾아낸 흐름(lib/projectFlow.js): the steps this project's events went through — read by its owner and the people in the project
// (a project they cannot read is 404; a find runs in the background when there are enough new events), 「틀로 저장」 by the owner, and the
// owner's saved flows across their projects.
import express from 'express'
import { readFor, saveTemplate, templatesOf } from '../lib/projectFlow.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[project-flow]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function projectFlowRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/flow', auth, (req, res) => send(res, readFor(req.user.id, req.params.id)))
  // 「틀로 저장」 {name?}
  r.post('/threads/:id/flow/template', auth, (req, res) => send(res, saveTemplate(req.user.id, req.params.id, req.body || {})))
  r.get('/project-flow/templates', auth, (req, res) => send(res, templatesOf(req.user.id)))
  return r
}

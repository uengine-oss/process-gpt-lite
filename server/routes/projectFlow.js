// 프로젝트에서 찾아낸 흐름(lib/projectFlow.js): the steps this project went through — read by its owner and the people in the project
// (a project they cannot read is 404), and 「프로세스 지도로 보내기」 by the owner (lib/projectMining.js sendByWords — the same as saying it).
import express from 'express'
import { readFor, sendToMap } from '../lib/projectFlow.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[project-flow]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function projectFlowRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/flow', auth, (req, res) => send(res, readFor(req.user.id, req.params.id, { bpmn: req.query.bpmn === '1' })))
  r.post('/threads/:id/flow/send', auth, (req, res) => send(res, sendToMap(req.user, req.params.id)))
  return r
}

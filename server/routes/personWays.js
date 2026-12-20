// 내 방식(lib/personWays.js — change person-habits-across-projects): the ways and browser habits the person's other projects made theirs, in
// Settings › 습관, and their 「모든 프로젝트에 적용」 — the person's own, this company's only (the server reads who asks from the session).
import express from 'express'
import { list, setAll } from '../lib/personWays.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[person-ways]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message })
})

export function personWayRoutes(auth) {
  const r = express.Router()
  r.get('/person/ways', auth, (req, res) => send(res, list(req.user.id)))
  // body: { skill, all } — a way; { site, text, all } — another project's browser habit
  r.put('/person/ways', auth, (req, res) => {
    const b = req.body || {}
    if (typeof b.all !== 'boolean' || (!b.skill && !(b.site && b.text))) return res.status(400).json({ error: 'skill or site and text, and all (true or false)' })
    send(res, setAll(req.user.id, { skill: String(b.skill || ''), site: String(b.site || ''), text: String(b.text || ''), all: b.all }).then((r) => {
      if (!r.ok) throw Object.assign(new Error(r.why === 'no_column' ? 'nowhere to keep it on this server' : String(r.why || 'not kept')), { status: r.why === 'no_column' ? 501 : 409 })
      return r
    }))
  })
  return r
}

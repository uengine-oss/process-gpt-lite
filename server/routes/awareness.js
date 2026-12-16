// 상시 상황인식 (lib/awareness.js — the Android app's page hands over what the phone judged). Signed-in, the person's own only.
//   GET  /awareness/skill            → {version, source, rules, prompts:{judge, items}}   (the phone judges with the company's copy)
//   POST /awareness/clues {clues:[…]} → {done, stored, later, skipped}            (each clue a Home card of type 'awareness', once)
import express from 'express'
import { L } from '../lib/lang.js'
import * as AW from '../lib/awareness.js'

export function awarenessRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[awareness]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that.") })
    }
  }
  r.get('/awareness/skill', auth, h(() => AW.skillForApp()))
  r.post('/awareness/clues', auth, h((req) => AW.addClues(req.user, req.body?.clues)))
  return r
}

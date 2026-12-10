// 넘겨받은 일의 「이렇게 할까요?」 카드에 답하기(lib/handoverIntent.js — change handover-intent-next-steps, spec specs/handover-intent).
//   POST /handover-intents/:id/answer {choice: 'yes'|'edit'|'no'|'ask', steps?: [string]}
//     → {card, id} (a project's sub-room card) · {suggestion} (a 1:1 room's or a handover room's card, as its receiver sees it)
//     404 not a card this person may see · 403 not the receiver · 409 answered already / asked already / the handed work is no longer theirs
//     (the sub-room closed · the variation merged, discarded or moved on · the share taken back) / the giver is no longer a teammate ·
//     400 a choice that is none of these, or 고치기 with no step
// What runs is the place's own way, as the person who answered: a turn in the sub-room (lib/agent.js runTurn), the team assist run in the
// 1:1 room (routes/teamAssist.js runAs) with the card's work order, their agent on the variation (lib/folders/handover.js workAsReceiver).
import express from 'express'
import * as HI from '../lib/handoverIntent.js'
import { runTurn } from '../lib/agent.js'
import { runAs } from './teamAssist.js'
import { workAsReceiver } from '../lib/folders/handover.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[handover-intent]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function handoverIntentRoutes(auth) {
  const r = express.Router()
  r.post('/handover-intents/:id/answer', auth, (req, res) => send(res, HI.answer(req.user, req.session, req.params.id,
    { choice: String(req.body?.choice || ''), steps: Array.isArray(req.body?.steps) ? req.body.steps.slice(0, 10) : null }, {
      turn: (args) => runTurn(args),
      share: (s, task) => runAs(req.user, req.session, { task })(s),
      folder: (s, ctx) => workAsReceiver(s, { ...ctx, jwt: req.session?.access_token }),
    })))
  return r
}

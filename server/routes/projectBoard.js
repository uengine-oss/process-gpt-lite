// 목표 보드(lib/projectBoard.js): 읽기는 주인과 함께하는 사람(그 밖은 404), 고치기 · 되돌리기는 주인과 「계획 관리」를 맡은 사람(403 not_planner), 맡기기는 주인만.
// 처음 정하는 저장은 PUT /threads/:id/goals 의 board 이고, 체크의 확인은 POST /threads/:id/goals/checks/:check 다.
import express from 'express'
import * as B from '../lib/projectBoard.js'
import { say } from '../lib/projectBoardSay.js'
import { settle } from '../lib/projectBoardChat.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[board]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}), ...(Number.isInteger(e.at) ? { at: e.at } : {}), ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}) })
})
export function projectBoardRoutes(auth) {
  const r = express.Router(), at = '/threads/:id/board'
  r.get(at, auth, (req, res) => send(res, B.readFor(req.user.id, req.params.id)))
  // {rev, ops, via?}
  r.post(`${at}/ops`, auth, (req, res) => send(res, B.save(req.user.id, req.params.id, req.body || {})))
  // {text, rev, ops?} → {ops, note, asks?}: what the words mean, as ops — nothing is saved. ops: the changes on the screen that are not saved yet
  r.post(`${at}/say`, auth, (req, res) => send(res, say(req.user, req.params.id, req.body || {})))
  // {messageId, choice: save · cancel · answer · again, answers?} — the card a room's words got (lib/projectBoardChat.js)
  r.post(`${at}/card`, auth, (req, res) => send(res, settle(req.user, req.params.id, req.body || {})))
  // {changeId} · {chipId}
  r.post(`${at}/revert`, auth, (req, res) => send(res, B.revert(req.user.id, req.params.id, req.body || {})))
  // {userIds}
  r.put(`${at}/planners`, auth, (req, res) => send(res, B.setPlanners(req.user.id, req.params.id, req.body || {})))
  return r
}

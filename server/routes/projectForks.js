// 프로젝트 방에서 포크하기(lib/projectForks.js — spec openspec/changes/project-fork-thread specs/project-room): a project's working copies.
//   GET  /threads/:id/forks                    → { ready, forks: [...], can: {fork, why?}, limits } — the project's people; anyone else 404
//   POST /threads/:id/forks {from, title, key} → the fork — its working copy and sub-room made together (one per key); 409 limit · place,
//                                                503 not_ready without the table (sql/078)
//   POST /threads/:id/forks/:fid/discard       → the fork, discarded — its person or the project's owner
//   POST …/:fid/request {note} · withdraw · pull     its person: ask to merge (something changed) · take it back · the project's latest
//   POST …/:fid/revert-outside                       its person (a handed folder's): put back what changed outside the folder
//   GET  …/:fid/review · diff?path=                  anyone of the project: the changed files · one file's two sides
//   POST …/:fid/merge {includeOutOfScope?} · return {note} · choose {choices: {path: 'project'|'fork'}} · agent · abort; GET …/:fid/conflict?path=
//                                                    the project's owner: merge · send back · a conflict's sides and its resolution
//                                                    (includeOutOfScope: true — a handed folder's copy merged with what it changed outside
//                                                    its folder too; anyone else 403, without it 409 scope)
import express from 'express'
import * as PK from '../lib/projectForks.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[forks]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function projectForkRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/forks', auth, (req, res) => send(res, PK.list(req.user, req.params.id)))
  r.post('/threads/:id/forks', auth, (req, res) => send(res, PK.create(req.user, req.params.id, { from: req.body?.from || null, title: req.body?.title || '', key: req.body?.key || null })))
  r.post('/threads/:id/forks/:fid/discard', auth, (req, res) => send(res, PK.discard(req.user, req.params.id, req.params.fid)))
  // P2: the request, its review, the merge and a conflict's resolution (lib/projectForks.js — who may do which is decided there)
  r.post('/threads/:id/forks/:fid/request', auth, (req, res) => send(res, PK.request(req.user, req.params.id, req.params.fid, { note: req.body?.note || '' })))
  r.post('/threads/:id/forks/:fid/withdraw', auth, (req, res) => send(res, PK.withdraw(req.user, req.params.id, req.params.fid)))
  r.post('/threads/:id/forks/:fid/return', auth, (req, res) => send(res, PK.sendBack(req.user, req.params.id, req.params.fid, { note: req.body?.note || '' })))
  r.get('/threads/:id/forks/:fid/review', auth, (req, res) => send(res, PK.review(req.user, req.params.id, req.params.fid)))
  r.get('/threads/:id/forks/:fid/diff', auth, (req, res) => send(res, PK.diff(req.user, req.params.id, req.params.fid, String(req.query.path || ''))))
  r.post('/threads/:id/forks/:fid/merge', auth, (req, res) => send(res, PK.merge(req.user, req.params.id, req.params.fid, { includeOutOfScope: req.body?.includeOutOfScope === true })))
  r.get('/threads/:id/forks/:fid/conflict', auth, (req, res) => send(res, PK.conflictSides(req.user, req.params.id, req.params.fid, String(req.query.path || ''))))
  r.post('/threads/:id/forks/:fid/choose', auth, (req, res) => send(res, PK.resolve(req.user, req.params.id, req.params.fid, { choices: req.body?.choices || {} })))
  r.post('/threads/:id/forks/:fid/agent', auth, (req, res) => send(res, PK.resolve(req.user, req.params.id, req.params.fid, { agent: true, jwt: req.session?.access_token || null })))
  r.post('/threads/:id/forks/:fid/abort', auth, (req, res) => send(res, PK.stopMerge(req.user, req.params.id, req.params.fid)))
  r.post('/threads/:id/forks/:fid/pull', auth, (req, res) => send(res, PK.pull(req.user, req.params.id, req.params.fid)))
  // 「범위 밖 변경 되돌리기」: a handed folder's working copy — what it changed outside its folder goes back as the project's folder has it
  r.post('/threads/:id/forks/:fid/revert-outside', auth, (req, res) => send(res, PK.revertOutside(req.user, req.params.id, req.params.fid)))
  return r
}

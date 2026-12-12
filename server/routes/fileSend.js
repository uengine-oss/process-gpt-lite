// 고른 파일을 프로젝트로 (lib/fileSend.js — change openspec/changes/file-multi-select, spec file-multi-select · chat-to-project)
//   POST /api/files/project-offer   {ids, threadId}            → {offer, skipped} — the confirm card of 「프로젝트로 시작」 for these files
//   GET  /api/files/project-targets                            → {projects} — the person's own projects, with who reads each room
//   POST /api/files/to-project      {ids, project, membersOk}  → {project, copied, skipped}
// Every file is checked as opening it is (lib/fileCards.js cardsFor). Refusals: 400 · 404 · 409 confirm_members {members} · busy · 413
// too-many | too-big · 429 — {error, code, members?, skipped?}.
import express from 'express'
import { L } from '../lib/lang.js'
import * as FS from '../lib/fileSend.js'

export function fileSendRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try {
      const out = await fn(req, res)
      if (out !== undefined && !res.headersSent) res.json(out)
    } catch (e) {
      if (!e.status) console.warn('[file-send]', req.method, req.path, e.code || e.name || 'error')
      if (!res.headersSent) {
        res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}),
          ...(e.members ? { members: e.members } : {}), ...(e.skipped ? { skipped: e.skipped } : {}) })
      }
    }
  }
  const me = (req) => ({ id: req.user.id, email: req.user.email, name: req.user.name })
  r.post('/files/project-offer', auth, h((req) => FS.offerFiles(me(req), { ids: req.body?.ids, threadId: req.body?.threadId ? String(req.body.threadId) : null })))
  r.get('/files/project-targets', auth, h((req) => FS.targets(me(req))))
  r.post('/files/to-project', auth, h((req) => FS.toProject(me(req), { ids: req.body?.ids, project: req.body?.project ? String(req.body.project) : null, membersOk: req.body?.membersOk === true })))
  return r
}

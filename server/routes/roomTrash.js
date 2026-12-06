// 프로젝트 · 대화 지우기 — 휴지통 (lib/roomTrash.js — spec openspec/specs/project-thread-delete)
//   POST   /api/threads/:id/trash              a project of mine → the trash (409 busy · busy_task · scheduled)
//   POST   /api/threads/:id/restore            back from the trash, as it was
//   DELETE /api/threads/:id                    영구 삭제 — only a project already in the trash
//   POST   /api/conversations/:cid/trash       a conversation of my chat → the trash, its messages with it (409 standing · busy · busy_task)
//   POST   /api/conversations/:cid/restore     back to the chat
//   DELETE /api/conversations/:cid             영구 삭제 — only a conversation already in the trash
//   GET    /api/trash                          what is in my trash, newest first
import express from 'express'
import { L } from '../lib/lang.js'
import * as RT from '../lib/roomTrash.js'

export function roomTrashRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try {
      const out = await fn(req, res)
      if (out !== undefined && !res.headersSent) res.json(out)
    } catch (e) {
      if (!e.status) console.warn('[trash]', req.method, req.path, e.message)
      if (!res.headersSent) {
        res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}),
          ...(e.schedules ? { schedules: e.schedules } : {}) })
      }
    }
  }
  const me = (req) => ({ id: req.user.id, email: req.user.email, name: req.user.name })
  r.get('/trash', auth, h((req) => RT.list(me(req))))
  r.post('/threads/:id/trash', auth, h((req) => RT.trashProject(me(req), req.params.id)))
  r.post('/threads/:id/restore', auth, h((req) => RT.restoreProject(me(req), req.params.id)))
  r.delete('/threads/:id', auth, h((req) => RT.purgeProject(me(req), req.params.id)))
  r.post('/conversations/:cid/trash', auth, h((req) => RT.trashConversation(me(req), req.params.cid)))
  r.post('/conversations/:cid/restore', auth, h((req) => RT.restoreConversation(me(req), req.params.cid)))
  r.delete('/conversations/:cid', auth, h((req) => RT.purgeConversation(me(req), req.params.cid)))
  return r
}

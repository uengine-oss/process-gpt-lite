// 프로젝트 산출물 구글 드라이브 동기화(lib/driveSync.js — change artifacts-drive-sync). Who may: the owner changes it (403 owner_only for anyone
// else of the project), the project's people read it, press 「지금 동기화」 and open archived files; anyone else gets the project's 404.
//   GET    /threads/:id/drive-sync                 the band and the sheet
//   POST   /threads/:id/drive-sync                 켜기 {archive?}, or the 「오래 바뀌지 않으면 아카이브」 setting {allowArchive}
//   DELETE /threads/:id/drive-sync                 끄기
//   POST   /threads/:id/drive-sync/now             지금 동기화
//   POST   /threads/:id/drive-sync/overwrite       서버 판으로 덮기
//   POST   /threads/:id/drive-sync/restart         새 폴더로 다시 시작
//   POST   /threads/:id/drive-sync/postpone        미루기
//   POST   /threads/:id/drive-sync/archive         아카이브(확인 창 뒤)
//   POST   /threads/:id/drive-sync/restore         되살리기 {again?: the failed restore's card — anyone of the project}
//   GET    /threads/:id/drive-sync/file?path=      an archived file: {name, url (private, short-lived)}
import express from 'express'
import * as DS from '../lib/driveSync.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[drive-sync]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
})

export function driveSyncRoutes(auth) {
  const r = express.Router()
  r.get('/threads/:id/drive-sync', auth, (req, res) => send(res, DS.status(req.user, req.params.id)))
  r.post('/threads/:id/drive-sync', auth, (req, res) => send(res, typeof req.body?.allowArchive === 'boolean'
    ? DS.setArchive(req.user, req.params.id, req.body.allowArchive) : DS.turnOn(req.user, req.params.id, { archive: req.body?.archive !== false })))
  r.delete('/threads/:id/drive-sync', auth, (req, res) => send(res, DS.turnOff(req.user, req.params.id)))
  r.post('/threads/:id/drive-sync/now', auth, (req, res) => send(res, DS.requestNow(req.user, req.params.id)))
  r.post('/threads/:id/drive-sync/overwrite', auth, (req, res) => send(res, DS.overwrite(req.user, req.params.id)))
  r.post('/threads/:id/drive-sync/restart', auth, (req, res) => send(res, DS.restart(req.user, req.params.id)))
  r.post('/threads/:id/drive-sync/postpone', auth, (req, res) => send(res, DS.postpone(req.user, req.params.id)))
  r.post('/threads/:id/drive-sync/archive', auth, (req, res) => send(res, DS.requestArchive(req.user, req.params.id)))
  r.post('/threads/:id/drive-sync/restore', auth, (req, res) => send(res, DS.requestRestore(req.user, req.params.id, { again: req.body?.again ? String(req.body.again) : null })))
  r.get('/threads/:id/drive-sync/file', auth, (req, res) => send(res, DS.openFile(req.user, req.params.id, String(req.query.path || ''))))
  return r
}

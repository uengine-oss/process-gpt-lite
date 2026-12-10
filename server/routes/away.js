// 자리 비움 대신 답(lib/awayReply/service.js, 스펙 openspec/specs/away-auto-reply). 모두 로그인한 그 사람의 것만 — 남의 설정 · 기록은 없다.
//   GET  /away                          → {available, company:{on}, mode, candidates, counts, limits, today, handoff}
//   PUT  /away {on, start, end, projects, allowTopics, neverTopics, note}   → 같은 꼴(400 무엇이 빠졌나 · 409 회사 정책이 꺼짐)
//   POST /away/preview {…설정, question?} → {material, handoff, sample?}   (아무 방에도 쓰지 않고 기록하지 않음)
//   GET  /away/replies?session=         → {session, counts, items}       (주인만 — 남의 회차는 404)
//   POST /away/replies/:id/correct {text} → {ok, message}               (주인의 메시지로 그 1:1 방에, 한 번 — 409 · 404)
// SQL 084 가 없으면 503 away_off.
import express from 'express'
import { L } from '../lib/lang.js'
import * as AW from '../lib/awayReply/service.js'

export function awayRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[away]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}), ...(e.fields ? { fields: e.fields } : {}) })
    }
  }
  r.get('/away', auth, h((req) => AW.getMode(req.user)))
  r.put('/away', auth, h((req) => AW.saveMode(req.user, req.body || {})))
  r.post('/away/preview', auth, h((req) => AW.preview(req.user, req.body || {})))
  r.get('/away/replies', auth, h((req) => AW.replies(req.user, req.query.session ? String(req.query.session) : null)))
  r.post('/away/replies/:id/correct', auth, h((req) => AW.correct(req.user, String(req.params.id), req.body?.text)))
  return r
}

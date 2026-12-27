// 정기 작업 나누기 (change team-shared-jobs, spec shared-team-jobs) — 규칙은 lib/teamJobs/service.js 의 머리말.
//   GET    /api/team-jobs?scope=team|department|company   팀 보드: {jobs, givers, offers, waiting}
//   GET    /api/team-jobs/shares/:id                      하나 자세히(최근 결과 5개, 구독하면서 멈출 수 있는 내 작업)
//   GET    /api/team-jobs/schedules/:id                   내 예약의 상태: {share} 또는 {share: null, can, why}
//   POST   /api/team-jobs/shares {scheduleId, reach, title, about}   공유하기 · PATCH …/:id · POST …/:id/resume · DELETE …/:id
//   POST   /api/team-jobs/shares/:id/subscription {pauseSchedule}    구독 · DELETE {resumeMine}
//   POST   /api/team-jobs/shares/:id/resume-mine          구독하면서 멈춘 내 작업만 다시 켜기(구독은 그대로)
//   POST   /api/team-jobs/shares/:id/asks {cron}          주기 변경 요청 · POST /api/team-jobs/asks/:id {accept}
//   GET    /api/team-jobs/offers/:id · DELETE             제안 카드 · 다시 묻지 않기
import express from 'express'
import * as SV from '../lib/teamJobs/service.js'
import * as O from '../lib/teamJobs/offers.js'

export function teamJobsRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[team-jobs]', req.method, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : 'server error', ...(e.code && e.status ? { code: e.code } : {}) })
    }
  }
  r.get('/team-jobs', auth, h(async (req) => ({ ...(await SV.board(req.user, String(req.query.scope || 'team'))), waiting: await SV.waitingMine(req.user) })))
  r.get('/team-jobs/schedules/:id', auth, h((req) => SV.ofSchedule(req.user, req.params.id)))
  r.post('/team-jobs/shares', auth, h((req) => SV.share(req.user, req.body || {})))
  r.get('/team-jobs/shares/:id', auth, h((req) => SV.detail(req.user, req.params.id)))
  r.patch('/team-jobs/shares/:id', auth, h((req) => SV.edit(req.user, req.params.id, req.body || {})))
  r.post('/team-jobs/shares/:id/resume', auth, h((req) => SV.resume(req.user, req.params.id)))
  r.delete('/team-jobs/shares/:id', auth, h((req) => SV.stop(req.user, req.params.id)))
  r.post('/team-jobs/shares/:id/subscription', auth, h((req) => SV.subscribe(req.user, req.params.id, req.body || {})))
  r.delete('/team-jobs/shares/:id/subscription', auth, h((req) => SV.unsubscribe(req.user, req.params.id, req.body || {})))
  r.post('/team-jobs/shares/:id/resume-mine', auth, h((req) => SV.resumeMine(req.user, req.params.id)))
  r.post('/team-jobs/shares/:id/asks', auth, h((req) => SV.ask(req.user, req.params.id, req.body || {})))
  r.post('/team-jobs/asks/:id', auth, h((req) => SV.decide(req.user, req.params.id, req.body || {})))
  r.get('/team-jobs/offers/:id', auth, h((req) => O.oneOffer(req.user, req.params.id)))
  r.delete('/team-jobs/offers/:id', auth, h((req) => O.dismiss(req.user, req.params.id)))
  return r
}

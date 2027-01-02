// 모델 호출 기록 (change model-call-trace, lib/modelTrace.js): 설정 › 시스템 설정, the company's administrators only.
// GET/PUT …/settings · GET …/prompts · GET …/runs?feature&job&prompt&status&from&to&before&limit · GET …/runs/:id[?bodies=0][&download=1]
import { Router } from 'express'
import * as MT from '../lib/modelTrace.js'
import { L } from '../lib/lang.js'

export function modelTraceRoutes(auth, { isAdmin, lib = MT }) {
  const router = Router()
  const base = '/api/admin/model-trace'
  const adminOnly = async (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (await isAdmin(req.user).catch(() => false)) return next()
    res.status(403).json({ error: L('회사 관리자만 볼 수 있어요. 회사 관리자에게 문의해 주세요.', 'Only company administrators can see this.') })
  }
  // (without its tables yet — server/sql/104 — the screen says so instead of failing)
  const answer = (fn) => async (req, res) => {
    try { await fn(req, res) } catch (e) {
      if (e?.code === '42P01') return res.status(503).json({ code: 'not-ready', error: L('기록을 저장할 테이블이 아직 준비되지 않았어요. 운영 담당자에게 알려 주세요.', 'The tables for the record of model calls are not there yet.') })
      if (e?.status) return res.status(e.status).json({ error: e.message })
      console.warn('[model-trace]', String(e?.message || e).slice(0, 160))
      res.status(500).json({ error: L('모델 호출 기록을 처리하지 못했어요.', 'The record of model calls could not be handled.') })
    }
  }
  router.get(`${base}/settings`, auth, adminOnly, answer(async (req, res) => res.json(await lib.readSettings(req.user))))
  router.put(`${base}/settings`, auth, adminOnly, answer(async (req, res) => res.json(await lib.saveSettings(req.user, req.body || {}))))
  router.get(`${base}/prompts`, auth, adminOnly, answer(async (req, res) => res.json({ names: await lib.promptNames() })))
  router.get(`${base}/runs`, auth, adminOnly, answer(async (req, res) => {
    const one = Object.fromEntries(['feature', 'job', 'prompt', 'status', 'from', 'to', 'before', 'limit'].filter((k) => typeof req.query[k] === 'string').map((k) => [k, req.query[k]]))
    res.json(await lib.listRuns(req.user, one))
  }))
  router.get(`${base}/runs/:id`, auth, adminOnly, answer(async (req, res) => {
    const doc = await lib.readRun(req.user, req.params.id, { bodies: req.query.bodies !== '0' })
    if (!doc) return res.status(404).json({ error: L('기록이 없어요. 보관 기한이 지났을 수 있어요. 다른 실행을 골라 주세요.', 'There is no such record. It may be past the days it is kept.') })
    if (req.query.download === '1') res.set('Content-Disposition', `attachment; filename="model-trace-${req.params.id.slice(0, 12)}.json"`)
    res.json(doc)
  }))
  return router
}

// 정식 프로세스의 지도 쪽(rec-1815 녹화 · PLAN 트랙 B): Classic 정의 옮기기(lib/ontology/classic.js) · 프로세스 하나의 BPMN 보기 ·
// 시뮬레이션(procbpmn.js · simulate.js) · 재료로 새 프로세스(editmap.js planMaterial). 모양은 정식 프로세스 트랙 사이 계약을 따른다.
// 보기 · 미리 보기 · 시뮬레이션은 회사의 누구나(아무것도 쓰지 않는다), 옮기기 적용은 관리자(서버가 막는다 — 403). 모두 요청의 회사 안.
import express from 'express'
import { cypherTimer } from '../lib/ontology/store.js'
import { longJson } from '../lib/longJson.js'

export function ontologyFormalRoutes(auth) {
  const r = express.Router()
  const fail = (req, e) => {
    if (!e.status) console.warn('[ontology]', req.method, req.path, e.message)
    return { status: e.status || 500, body: { error: e.status ? e.message : '처리하지 못했어요.' } }
  }
  const h = (fn) => async (req, res) => {
    const t = { n: 0, ms: 0 }, t0 = performance.now()
    try {
      const body = await cypherTimer.run(t, () => fn(req))
      if (!res.headersSent) res.set('Server-Timing', `onto;desc="cypher x${t.n}";dur=${t.ms.toFixed(1)}, app;dur=${(performance.now() - t0).toFixed(1)}`)
      res.json(body)
    } catch (e) { const f = fail(req, e); res.status(f.status).json(f.body) }
  }
  // (재료와 함께 한 말은 모델이 읽는다 — 몇 분 걸릴 수 있어 routes/ontology.js 의 hl 처럼)
  const hl = (fn) => (req, res) => longJson(res, () => fn(req), { fail: (e) => fail(req, e) })
  const C = () => import('../lib/ontology/classic.js')
  const P = () => import('../lib/ontology/procbpmn.js')
  const ids = (req) => (Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [])

  // Classic 정의 옮기기: 목록 · 미리 보기 · 적용(작업 — GET /ontology/jobs/:id 로 진행)
  r.get('/ontology/classic', auth, h(async () => (await C()).listClassic()))
  r.post('/ontology/classic/plan', auth, h(async (req) => (await C()).planClassic(req.user, { ids: ids(req) })))
  r.post('/ontology/classic/apply', auth, h(async (req) => (await C()).startClassic(req.user, { ids: ids(req) })))

  // 프로세스 하나: BPMN 보기(저장하지 않음) · 시뮬레이션(모델 없음 · 쓰기 없음)
  r.get('/ontology/processes/:proc/bpmn', auth, h(async (req) => (await P()).processBpmn(req.user, req.params.proc, { entry: String(req.query.entry || ''), at: req.query.at || undefined })))
  r.post('/ontology/processes/:proc/simulate', auth, h(async (req) => {
    const b = req.body || {}
    return (await P()).simulateProcess(req.user, req.params.proc, {
      start: b.start ? String(b.start) : '', amount: b.amount ?? null, choices: b.choices && typeof b.choices === 'object' ? b.choices : null,
      offline: b.offline === true || b.offline === '*' ? b.offline : Array.isArray(b.offline) ? b.offline.map(String).slice(0, 50) : [],
      starter: b.starter ? String(b.starter) : null, mode: b.mode ? String(b.mode) : null, typical: b.typical !== false,
    })
  }))

  // 재료로 새 프로세스: 문서 절차 · 마이닝 추천 · Classic 정의 하나 → 말로 고치기와 같은 미리 보기(적용은 POST /ontology/edit/apply)
  r.post('/ontology/edit/material', auth, hl(async (req) => (await import('../lib/ontology/editmap.js')).planMaterial(req.user, {
    kind: String(req.body?.kind || ''), id: String(req.body?.id || ''), words: String(req.body?.words || ''),
  })))
  return r
}

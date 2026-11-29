// 정식 프로세스의 지도 쪽(rec-1815 녹화 · PLAN 트랙 B): Classic 정의 옮기기(lib/ontology/classic.js) · 프로세스 하나의 BPMN 보기 ·
// 시뮬레이션(procbpmn.js · simulate.js) · 재료로 새 프로세스(editmap.js planMaterial). 모양은 정식 프로세스 트랙 사이 계약을 따른다.
// 보기 · 미리 보기 · 시뮬레이션은 회사의 누구나(아무것도 쓰지 않는다), 옮기기 적용은 관리자(서버가 막는다 — 403). 모두 요청의 회사 안.
// (서버가 화면에 보이는 글은 L(ko, en) — lib/lang.js)
import express from 'express'
import { cypherTimer } from '../lib/ontology/store.js'
import { longJson } from '../lib/longJson.js'
import { L } from '../lib/lang.js'

export function ontologyFormalRoutes(auth) {
  const r = express.Router()
  const fail = (req, e) => {
    if (!e.status) console.warn('[ontology]', req.method, req.path, e.message)
    return { status: e.status || 500, body: { error: e.status ? e.message : L('처리하지 못했어요.', "Couldn't process it.") } }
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
  const list = (v) => (Array.isArray(v) ? v.map(String) : [])
  const ids = (req) => list(req.body?.ids)

  // Classic 정의 옮기기: 목록(?q= 이름 · id 로 찾기, ?offset= 다음 쪽) · 미리 보기 · 적용(작업 — GET /ontology/jobs/:id 로 진행; again: 정의가
  // 바뀐 뒤 다시 고른 것 — 지금 정의대로 다시 옮긴다)
  r.get('/ontology/classic', auth, h(async (req) => (await C()).listClassic({ q: String(req.query.q || ''), offset: req.query.offset, limit: req.query.limit })))
  r.post('/ontology/classic/plan', auth, h(async (req) => (await C()).planClassic(req.user, { ids: ids(req) })))
  r.post('/ontology/classic/apply', auth, h(async (req) => (await C()).startClassic(req.user, { ids: ids(req), again: list(req.body?.again) })))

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

  // 재료로 새 프로세스: {materials: [{kind, id}] (5개까지) | kind, id, words} — 문서 절차 · 문서 · 마이닝 추천(관리자) · 내 메일 스레드를 서버가
  // 다시 읽어 말로 고치기와 같은 미리 보기(적용은 POST /ontology/edit/apply). Classic 정의는 재료가 아니다(400 — 「Classic 정의」 가져오기로)
  r.post('/ontology/edit/material', auth, hl(async (req) => (await import('../lib/ontology/editmap.js')).planMaterial(req.user, {
    kind: String(req.body?.kind || ''), id: String(req.body?.id || ''), words: String(req.body?.words || ''),
    materials: Array.isArray(req.body?.materials) ? req.body.materials.slice(0, 20).map((m) => ({ kind: String(m?.kind || ''), id: String(m?.id ?? '') })) : null,
  })))
  return r
}

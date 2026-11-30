// 레인 설정 · 단계 설정 HTTP(계약 lib/ontology/contracts.md — 녹화 rec-1815): BPMN 보기의 레인 머리 · 단계 패널 · 「운영 › 역할」의 레인 시트가
// 부른다. 보기는 로그인한 사람, 바꾸기는 회사 관리자(다른 ontology 관리 경로와 같은 검사 — routes/ontology.js admin).
//   GET /ontology/processes/:proc/lanes   → {lanes:[{role, mode, agents, waitMinutes, folders, from}], processFolders}
//   PUT /ontology/processes/:proc/lanes   {role|'*', scope:'process'|'company', mode?, agents?, waitMinutes?, folders?, clear?, reason?} → 같은 꼴
//     proc '*' = 회사 기본(「운영 › 역할」 전체 지도에서): GET 은 회사 기본이 있는 역할들(?role= 이면 그 역할도), PUT 은 늘 scope company
//   PUT /ontology/tasks/:key/settings     {checkpoints?, runner?, lane?, proc?} → GET /ontology/tasks/:key 의 꼴
//     (?proc= 또는 body.proc 가 있으면 + effective: {proc, task, role, mode, effectiveMode, from, adopted} — 그 프로세스에서 이 일이 실제로 도는 꼴)
//     체크포인트 하나(docs/process-interop/design.md §4.1): 옛 화면 · 옛 데스크톱 앱이 보내는 done(완료 기준)도 한동안 받아 checkpoints 에 합쳐 저장
//   POST /ontology/checkpoints/fold      (관리자) 옛 일 정의의 done 을 checkpoints 에 합치는 작업을 다시 돌린다 → {job, tasks, folded, raced, over}
//     (작업 테이블 pro_onto_jobs kind fold_checkpoints — 서버가 회사마다 한 번 저절로 돌리고, 다시 돌려도 같다: taskdef.js foldJob)
import express from 'express'
import * as S from '../lib/ontology/service.js'
import * as LN from '../lib/ontology/lanes.js'
import * as D from '../lib/ontology/taskdef.js'
import { L } from '../lib/lang.js'

export function ontologyLaneRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[ontology lanes]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', 'That could not be done.') })
    }
  }
  const admin = async (req) => { if (!(await S.isAdmin(req.user))) throw S.err(403, L('관리자만 할 수 있어요.', 'Only an administrator can do that.')) }
  // (proc '*' = the company's defaults; ?role= also lists that role when it has no company setting yet)
  r.get('/ontology/processes/:proc/lanes', auth, h((req) => LN.lanesOf(req.params.proc, req.params.proc === LN.ALL && req.query.role ? [String(req.query.role)] : null)))
  r.put('/ontology/processes/:proc/lanes', auth, h(async (req) => { await admin(req); return LN.setLane(req.user, req.params.proc, req.body || {}) }))
  r.put('/ontology/tasks/:key/settings', auth, h(async (req) => {
    await admin(req)
    const view = await D.setSettings(req.user, req.params.key, req.body || {})
    // (what the step now runs as in the process the panel is on — its lane's mode alone does not say it: lanes.js effectiveFor)
    const proc = String(req.query.proc || req.body?.proc || '').trim()
    const effective = proc ? await LN.effectiveFor(proc, req.params.key).catch((e) => { console.warn('[ontology lanes] effective', e.message); return null }) : null
    return effective ? { ...view, effective } : view
  }))
  r.post('/ontology/checkpoints/fold', auth, h(async (req) => { await admin(req); return D.foldJob({ me: req.user, force: true }) }))
  return r
}

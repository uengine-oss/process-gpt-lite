// HTTP routes for process mining: recommendations from repeated ad-hoc work and the admin's decision.
import express from 'express'
import * as M from '../lib/mining/service.js'
import * as Talk from '../lib/mining/talk.js'
import * as PF from '../lib/mining/projectFlows.js'
import { q, eachTenant } from '../lib/supa.js'
import { canSeeInstance, getInstance } from '../lib/processes.js'
import { mainThread, addMessage } from '../lib/store.js'
import { L } from '../lib/lang.js'
import { openDriveOutput } from '../lib/driveOutputs.js'

// The outputs of a work item's instance (files the earlier steps produced), for whoever reviews it.
// Only a participant or work-item holder of that instance may see or open them (canSeeInstance).
async function outputsOf(me, todoId) {
  const [t] = await q('select proc_inst_id from todolist where id=$1', [todoId])
  if (!t?.proc_inst_id) throw Object.assign(new Error(L('작업을 찾지 못했어요.', "I couldn't find that work item.")), { status: 404 })
  if (!(await canSeeInstance(t.proc_inst_id, me))) throw Object.assign(new Error(L('이 프로세스를 볼 권한이 없어요.', "You don't have access to this process.")), { status: 403 })
  const d = await getInstance(t.proc_inst_id, me)
  const seen = new Set()
  return { instId: t.proc_inst_id, files: (d?.artifacts || []).filter((a) => a.kind === 'file' && a.url && !seen.has(a.url) && seen.add(a.url))
    .map((a) => ({ name: a.name, url: a.url, step: a.activity })) }
}

export function miningRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[mining]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that.") })
    }
  }
  const admin = async (req) => { if (!(await M.isAdmin(req.user))) throw Object.assign(new Error(L('관리자만 볼 수 있어요.', 'Only an administrator can see this.')), { status: 403 }) }

  r.get('/todos/:id/outputs', auth, h((req) => outputsOf(req.user, req.params.id)))
  // open one output: the reviewer gets their own file card (edits save to their card, never the step's file)
  r.post('/todos/:id/outputs/open', auth, h(async (req) => {
    const { files } = await outputsOf(req.user, req.params.id)
    const f = files.find((x) => x.url === req.body?.url)
    if (!f) throw Object.assign(new Error(L('산출물을 찾지 못했어요.', "I couldn't find that output.")), { status: 404 })
    const t = await mainThread(req.user.id)
    const [have] = await q(`select * from pro_messages where thread_id=$1 and kind='file' and content->>'source_url'=$2 order by created_at desc limit 1`, [t.id, f.url])
    return have || addMessage(req.user.id, t.id, 'agent', 'file', { name: f.name, url: f.url, source_url: f.url, step: f.step })
  }))
  // an output kept in the tenant's Google Drive, opened read-only in the app's viewer (lib/driveOutputs.js)
  r.post('/outputs/drive', auth, h((req) => openDriveOutput(req.user, req.body?.url)))
  r.get('/mining/me', auth, h(async (req) => ({ admin: await M.isAdmin(req.user) })))
  // 보기는 회사 구성원 누구나(2026-12-09 PO 「마이닝은 자동으로 되는 것이며 관리자만 나오는건 아니다」 — change mining-admin-project-cases),
  // 정하는 것(다시 찾기 · 확인 필요 · 단계 · 대화 · 정식 등록 · 보류)은 관리자만. 남의 메일 건은 가려진다(M.caseFor)
  r.get('/mining/suggestions', auth, h(() => M.list()))
  r.post('/mining/scan', auth, h(async (req) => { await admin(req); return { made: (await M.scanNow()).map((s) => s.id) } }))
  // work the miner could not place: the admin says which kind of work it is (case_id in the body —
  // a case id contains ':', so it is not a path segment)
  r.get('/mining/unclassified', auth, h(async (req) => { await admin(req); return M.unclassified() }))
  r.post('/mining/cases/category', auth, h((req) => M.setCategory(req.user, req.body?.case_id, req.body?.category)))
  // the project side of the same screen (change mining-admin-project-cases): the company map's processes that project work fell under — what
  // the 「프로세스」 tab's 「새로 발견」 reads, nothing counted anew (lib/mining/projectFlows.js). Every member, as the map; a case's steps to its project's owner
  r.get('/mining/project-flows', auth, h(() => PF.projectFlows()))
  r.get('/mining/project-flows/:key', auth, h(async (req) => {
    const f = await PF.projectFlow(req.params.key, { viewer: { id: String(req.user.id) } })
    if (!f) throw Object.assign(new Error(L('프로젝트 흐름을 찾지 못했어요.', "I couldn't find that project flow.")), { status: 404 })
    return f
  }))
  r.get('/mining/suggestions/:id', auth, h(async (req) => {
    const s = await M.get(req.params.id, { id: String(req.user.id), admin: await M.isAdmin(req.user) })
    if (!s) throw Object.assign(new Error(L('추천을 찾지 못했어요.', "I couldn't find that recommendation.")), { status: 404 })
    return s
  }))
  // the admin's conversation about one recommendation: why it is grouped so, and what they confirm
  // (steps 필수·옵션, which process a case belongs to, the proposal) — lib/mining/talk.js
  r.get('/mining/suggestions/:id/talk', auth, h((req) => Talk.history(req.user, req.params.id)))
  r.post('/mining/suggestions/:id/talk', auth, h((req) => Talk.say(req.user, req.params.id, req.body?.text)))
  // the admin decides one branch from the screen (확인 필요: 초안대로 · 필수로), the same as in the talk
  r.post('/mining/suggestions/:id/steps', auth, h(async (req) => {
    const b = req.body || {}
    await M.setStep(req.user, req.params.id, b.activity, b.kind, b.kind === 'choice' ? b.when : b.kind === 'loop' ? b.redo_when : b.skip_when)
    return M.get(req.params.id)
  }))
  // 정식 등록 전 미리보기: the BPMN XML 정식 등록 would save, nothing written (M.preview)
  r.get('/mining/suggestions/:id/bpmn', auth, async (req, res) => {
    try {
      const { bpmn, token } = await M.preview(req.user, req.params.id)
      res.set('X-Preview-Token', token).set('Cache-Control', 'no-store').type('application/xml').send(bpmn)
    } catch (e) {
      if (!e.status) console.warn('[mining]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('BPMN 을 그리지 못했어요.', "I couldn't draw the BPMN.") })
    }
  })
  // (preview: the token of the preview the admin saw — 정식 등록 saves only that same definition)
  r.post('/mining/suggestions/:id/register', auth, h((req) => M.register(req.user, req.params.id, { preview: req.body?.preview || '' })))
  r.post('/mining/suggestions/:id/hold', auth, h((req) => M.hold(req.user, req.params.id)))
  return r
}

// the miner looks again now and then: a pattern appears once enough cases have piled up
export function startMiningScan() {
  setInterval(() => eachTenant(() => M.scan()).catch((e) => console.warn('[mining] scan', e.message)), 60_000)
  setTimeout(() => eachTenant(() => M.scan()).catch((e) => console.warn('[mining] scan', e.message)), 8000)
}

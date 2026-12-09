// HTTP routes for process mining: the review card's earlier-step outputs, and the miner's recommendations as the company map's material.
// (2026-12-09 change mining-admin-project-cases · D-1209-03 — PO: 「마이닝은 기존 프로세스 지도 내에 있는 기능에 중복 … 거기에 흡수되어야지 별도 메뉴로
// 존재할 필요가 뭐가 있는지」: the separate 「마이닝」 screen (/mining) is gone and so are the routes only it called — /mining/me · scan ·
// unclassified · cases/category · suggestions/:id (+ talk · steps · bpmn · register · hold) · project-flows. The map already lists, counts,
// shows evidence, adopts, recounts, edits by words and draws BPMN; its source filter reads GET /ontology/process-sources. What stays:
// GET /mining/suggestions — the map's 「새 프로세스」 panel offers a recommendation as material (an administrator's, as before) — and the
// periodic scan, whose notice now opens the map (lib/mining/service.js suggestionUrl))
import express from 'express'
import * as M from '../lib/mining/service.js'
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
  // the map's 「새 프로세스」 panel: the miner's recommendations as material (components/ontology/OntoCreatePanel.vue — an administrator's)
  r.get('/mining/suggestions', auth, h(async (req) => { await admin(req); return M.list() }))
  return r
}

// the miner looks again now and then: a pattern appears once enough cases have piled up. Not on an install without the company process
// map (no Ontological — M.scanOn): its recommendations and notices would have nowhere to go (D-1209-03); registered flows still take mail.
// → whether it started
export function startMiningScan() {
  if (!M.scanOn()) {
    console.log(`[mining] periodic search off — ${M.minerEnabled() ? 'no company process map (PRO_ONTOLOGY_BOLT_URL unset)' : 'no process-miner (PRO_MINER_URL empty)'}`)
    return false
  }
  setInterval(() => eachTenant(() => M.scan()).catch((e) => console.warn('[mining] scan', e.message)), 60_000)
  setTimeout(() => eachTenant(() => M.scan()).catch((e) => console.warn('[mining] scan', e.message)), 8000)
  return true
}

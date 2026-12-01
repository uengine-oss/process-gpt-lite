// The browser tasks the agent started in the middle of its turn (lib/agentBrowser.js), for the screen of the app the agent works in: Process
// GPT's own chat has no Lite task card, so it draws its own progress card from these (it reaches this server as /lite/api/… through the
// gateway, with the person's own sign-in token). Lite's own agent tasks answer here too.
//   GET  /api/agent-browser/tasks?conversation=<id>   the person's tasks the agent started in that conversation, newest first → {tasks}
//   GET  /api/agent-browser/tasks/:id                  {id, state, title, goal, steps, question?, options?, result?, startedAt, endedAt, readOnly}
//   GET  /api/agent-browser/tasks/:id/frame            the newest picture of its screen (image/jpeg), 204 when there is none yet
//   POST /api/agent-browser/tasks/:id/stop             stops it (nothing is handed back to the agent for it) → {ok, state}
// Only the task's owner, in the company the task was started for (the request's tenant), gets anything: for anyone else, or from another
// company's address, the task does not exist (404). Tasks are this server's memory (a couple of hours).
// (the tenant is the request's — server/index.js auth runs the route inside it — read by lib/agentBrowser.js agentTaskOf · agentTasksIn)
// And the company's switch for what those tasks ask first (Settings › 시스템 설정 › 브라우저 작업 승인, administrators — lib/browserApprovals.js):
//   GET  /api/admin/browser-approvals                  {classes: {asked, publish, send, payment, irreversible, unclear, leave, account}} — each
//                                                      'auto' · 'audit' · 'ask' · 'deny' (the guardrail items with no site — routes/guardrails.js has them all)
//   PUT  /api/admin/browser-approvals {class, mode}    payment · send · publish · irreversible, mode 'ask' · 'auto' → {classes} (kept as evidence)
import express from 'express'
import { config } from '../config.js'
import { L } from '../lib/lang.js'
import * as AB from '../lib/agentBrowser.js'
import * as BA from '../lib/browserApprovals.js'
import { isAdmin } from '../lib/team.js'
import { taskFrame } from '../lib/browser.js'

// deps (tests): admin — lib/team.js isAdmin
export function agentBrowserRoutes(auth, { admin = isAdmin } = {}) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try {
      const out = await fn(req, res)
      if (out !== undefined) res.json(out)
    } catch (e) {
      if (!e.status) console.warn('[agent-browser]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that.") })
    }
  }
  const notFound = () => Object.assign(new Error(L('그 브라우저 작업을 찾지 못했어요.', "Couldn't find that browser task.")), { status: 404 })
  const mine = (req) => { const rec = AB.agentTaskOf(req.user.id, req.params.id); if (!rec) throw notFound(); return rec }
  // (what it shows is the person's own: never kept by a browser cache or a proxy)
  const fresh = (res) => res.set('Cache-Control', 'no-store')

  r.get('/agent-browser/tasks', auth, h((req, res) => {
    fresh(res)
    const conv = typeof req.query.conversation === 'string' ? req.query.conversation.trim() : ''
    if (!conv) throw Object.assign(new Error(L('conversation 이 필요해요.', 'conversation is required.')), { status: 400 })
    return { tasks: AB.agentTasksIn(req.user.id, conv).map((rec) => AB.taskView(rec)) }
  }))
  r.get('/agent-browser/tasks/:id', auth, h((req, res) => { fresh(res); return AB.taskView(mine(req)) }))
  r.get('/agent-browser/tasks/:id/frame', auth, h((req, res) => {
    const rec = mine(req)
    fresh(res)
    // the live view's newest picture (kept for the last few dozen tasks, up to two hours)
    const data = taskFrame(rec.id)?.data || null
    if (!data) { res.status(204).end(); return undefined }
    res.type('image/jpeg').send(Buffer.from(data, 'base64'))
    return undefined
  }))
  r.post('/agent-browser/tasks/:id/stop', auth, h((req) => AB.stopTask(mine(req))))

  const adminOnly = async (req, res, next) => ((await admin(req.user)) ? next()
    : res.status(403).json({ error: L('회사 관리자만 바꿀 수 있어요.', 'Only a company administrator can change this.') }))
  r.get('/admin/browser-approvals', auth, adminOnly, h(async () => ({ classes: await BA.approvalPolicy(config.tenantId) })))
  r.put('/admin/browser-approvals', auth, adminOnly, h(async (req) => ({ classes: await BA.setApproval(config.tenantId, String(req.body?.class || ''), String(req.body?.mode || ''), req.user.id, { actor: req.user }) })))
  return r
}

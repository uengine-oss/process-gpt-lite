// The browser agent's guardrails (lib/policy/guardrails.js — spec openspec/specs/guardrails): the items with their decision and site scope,
// changed by the company's administrators on the screen (Settings › 정책·가드레일 › 브라우저 에이전트) or by words in the chat (a confirm card —
// lib/guardrailChat.js), and every change kept as evidence (pro_guardrail_changes — server/sql/075_guardrail_changes.sql).
//   GET  /api/guardrails                       {admin, evidence, items: [{id, key, decide, sites, dflt, floor, changed, title, explain, label}]}
//   PUT  /api/guardrails/:id {decide, sites, reason, confirmFloor}   administrators → {item, change, unchanged}
//                                              409 {code: 'floor'} — payment or irreversible below 「묻기」 without confirmFloor;
//                                              503 {code: 'no_evidence'} — the change log table is not there yet (nothing is changed)
//   PUT  /api/guardrails/self-check {on, reason}   administrators — the browser agent judges its own actions, or a call of its own does
//                                              → {on, change, unchanged}; GET /api/guardrails gives selfCheck: {id, on, inUse}
//   GET  /api/policies/:id/changes             {evidence, changes} — everyone in the company: who, when, before → after, from where; the words
//                                              of the instruction for administrators and the one who said them; the chat link for that one
//   POST /api/guardrails/confirm {messageId, choice: 'apply'|'cancel', confirmFloor}   the chat card → {message, change}
//   POST /api/guardrails/ask-admin {messageId}  a non-administrator's card: the administrators are notified → {message, notified}
import express from 'express'
import { config } from '../config.js'
import { L } from '../lib/lang.js'
import { isAdmin } from '../lib/team.js'
import * as G from '../lib/policy/guardrails.js'
import * as GC from '../lib/guardrailChat.js'
import { forget } from '../lib/browserApprovals.js'

// (lib/browser.js is read when asked for: it is large, and this file is loaded with the server's routes)
const selfCheckInUse = async () => { const { judgesApart, selfOffHere } = await import('../lib/browser.js'); return !judgesApart() && !selfOffHere() }

// deps (tests): admin — lib/team.js isAdmin; query — lib/supa.js q (the guardrail module's)
export function guardrailRoutes(auth, { admin = isAdmin, query } = {}) {
  const r = express.Router()
  const dq = query ? { query } : {}
  const h = (fn) => async (req, res) => {
    try {
      const out = await fn(req, res)
      if (out !== undefined) res.json(out)
    } catch (e) {
      if (!e.status) console.warn('[guardrails]', req.method, req.path, e.message)
      res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}) })
    }
  }
  const mustAdmin = async (req) => {
    if (!(await admin(req.user))) throw Object.assign(new Error(L('회사 관리자만 가드레일을 바꿀 수 있어요.', 'Only a company administrator can change guardrails.')), { status: 403 })
  }

  r.get('/guardrails', auth, h(async (req) => ({
    admin: await admin(req.user),
    evidence: await G.evidenceOn(dq),
    items: await G.guardrailsOf(config.tenantId, dq),
    // (inUse: this server has no judge model of its own, so the switch counts here — lib/browser.js judgesApart)
    selfCheck: { id: G.SELF_CHECK.id, ...(await G.selfCheckOf(config.tenantId, dq)), inUse: await selfCheckInUse() },
  })))
  r.put('/guardrails/self-check', auth, h(async (req) => {
    await mustAdmin(req)
    const out = await G.setSelfCheck(req.user, req.body?.on, { instruction: String(req.body?.reason || '') }, dq)
    forget(config.tenantId)
    return out
  }))
  r.put('/guardrails/:id', auth, h(async (req) => {
    await mustAdmin(req)
    const b = req.body || {}
    const out = await G.setGuardrail(req.user, req.params.id, { decide: String(b.decide || ''), sites: b.sites ?? [], via: 'settings', instruction: String(b.reason || ''), confirmFloor: b.confirmFloor === true }, dq)
    forget(config.tenantId)
    return out
  }))
  r.get('/policies/:id/changes', auth, h(async (req) => G.changesOf(req.params.id, { me: req.user, admin: await admin(req.user), limit: Number(req.query.limit) || 50 }, dq)))
  r.post('/guardrails/confirm', auth, h(async (req) => {
    const choice = req.body?.choice === 'apply' ? 'apply' : req.body?.choice === 'cancel' ? 'cancel' : null
    if (!choice || !req.body?.messageId) throw Object.assign(new Error('messageId, choice: apply | cancel'), { status: 400 })
    return GC.settle(req.user, String(req.body.messageId), choice, { confirmFloor: req.body.confirmFloor === true }, { admin })
  }))
  r.post('/guardrails/ask-admin', auth, h(async (req) => {
    if (!req.body?.messageId) throw Object.assign(new Error('messageId'), { status: 400 })
    return GC.askAdmin(req.user, String(req.body.messageId))
  }))
  return r
}

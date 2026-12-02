// HTTP routes for the Agentic BPM PoC core (plan.md): the policy catalog and its switches, the decision ledger,
// approvals and undo (lib/policy), the strategy graph (lib/strategy). The scenarios add their own routers
// (routes/scenario-*.js).
import express from 'express'
import { q } from '../lib/supa.js'
import { config } from '../config.js'
import { L } from '../lib/lang.js'
import { isAdmin } from '../lib/team.js'
import { policiesOf, savePolicy, setEnabled, evaluate } from '../lib/policy/pdp.js'
import { readingStatus } from '../lib/decide.js'
import { answer, undo, canApprove } from '../lib/policy/pep.js'
import { graphOf, saveObjective, saveLink, removeObjective } from '../lib/strategy/graph.js'
import { report, suggestions, applySuggestion } from '../lib/policy/insights.js'
import { named } from '../lib/people.js'
import { recordChange, isGuardrail } from '../lib/policy/guardrails.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[agentic]', e.stack || e.message)
  res.status(e.status || 500).json({ error: e.message })
})
const T = () => config.tenantId
// A browser guardrail (lib/policy/guardrails.js) changes only through routes/guardrails.js — with the floor's second confirmation and its
// evidence written with it — never through the general policy switch or a retuning suggestion
const guardrailElsewhere = () => Object.assign(new Error(L('브라우저 에이전트 가드레일은 설정 › 정책·가드레일 › 브라우저 에이전트에서 바꿔요(PUT /api/guardrails/:id).',
  "Browser agent guardrails change in Settings › Policies & guardrails › Browser agent (PUT /api/guardrails/:id).")), { status: 409, code: 'guardrail' })

// deps (tests): admin — lib/team.js isAdmin
export function agenticRoutes(auth, { admin: isAdminOf = isAdmin } = {}) {
  const r = express.Router()
  const mustAdmin = async (me) => {
    if (!(await isAdminOf(me))) throw Object.assign(new Error(L('관리자만 바꿀 수 있어요.', 'Only administrators can change this.')), { status: 403 })
  }

  // the catalog: every policy with its switch
  r.get('/policies', auth, (req, res) => send(res, (async () => ({ admin: await isAdmin(req.user), policies: await policiesOf(T(), { all: true }), reading: readingStatus() }))()))
  r.put('/policies/:id', auth, (req, res) => send(res, (async () => {
    await mustAdmin(req.user)
    if (isGuardrail(req.params.id)) throw guardrailElsewhere()
    const [was] = await q('select enabled, spec from pro_policies where tenant_id=$1 and id=$2', [T(), req.params.id])
    if (req.body.spec) await savePolicy(req.user, { ...req.body.spec, id: req.params.id }, { enabled: req.body.enabled !== false })
    else await setEnabled(req.user, req.params.id, req.body.enabled)
    // (kept as evidence when the change log is there — lib/policy/guardrails.js recordChange)
    const [now] = await q('select enabled, spec from pro_policies where tenant_id=$1 and id=$2', [T(), req.params.id])
    const shape = (r) => (r ? { enabled: r.enabled !== false, decide: r.spec?.decide || null, ...(Array.isArray(r.spec?.sites) ? { sites: r.spec.sites } : {}) } : null)
    if (now && JSON.stringify(shape(was)) !== JSON.stringify(shape(now))) {
      await recordChange({ policyId: req.params.id, before: shape(was), after: shape(now), scope: now.spec?.sites || [], actor: req.user, via: 'settings', instruction: String(req.body.reason || '') })
        .catch((e) => console.warn('[agentic] change log', e.message))
    }
    return { ok: true }
  })()))
  // try an action against the policies without running or recording it
  r.post('/policies/evaluate', auth, (req, res) => send(res, evaluate({ userId: req.user.id, action: req.body })))

  // the ledger: decisions (an administrator sees everyone's, a person their own and those they may approve)
  r.get('/decisions', auth, (req, res) => send(res, (async () => {
    const admin = await isAdmin(req.user)
    const rows = await q(`select d.id, d.user_id, u.username as name, d.action_kind, d.subject, d.facts, d.decision, d.matched, d.dry_run, d.status,
        d.approver_role, d.approved_by, d.approved_at, d.result, d.created_at, a.undo_until, a.decision_id is not null as kept
      from pro_policy_decisions d left join users u on u.id=d.user_id and u.tenant_id=d.tenant_id left join pro_policy_actions a on a.decision_id=d.id
      where d.tenant_id=$1 and ($2 or d.user_id=$3 or d.status='pending') and ($4::text is null or d.status=$4) and ($5 or not d.dry_run)
      order by d.created_at desc limit 200`, [T(), admin, req.user.id, req.query.status || null, req.query.dry === '1'])
      .then((r) => named(r, { id: 'user_id' }))
    const out = []
    for (const d of rows) {
      // 원장에서 승인하는 것은 승인 뒤 실행할 행위가 보관된 결정만(팀원 맥락 참고는 주인이 홈 카드에서 정한다)
      const mayDecide = d.status === 'pending' && d.kept && await canApprove(req.user, d.approver_role)
      if (admin || String(d.user_id) === String(req.user.id) || mayDecide) out.push({ ...d, mayDecide })
    }
    return { admin, decisions: out }
  })()))
  r.post('/decisions/:id/approve', auth, (req, res) => send(res, answer(req.user, req.params.id, true, req.body?.note || '')))
  r.post('/decisions/:id/reject', auth, (req, res) => send(res, answer(req.user, req.params.id, false, req.body?.note || '')))
  r.post('/decisions/:id/undo', auth, (req, res) => send(res, undo(req.user, req.params.id)))

  // what the ledger teaches: the month's report and policy retuning suggestions (applied by an administrator)
  r.get('/agentic/report', auth, (req, res) => send(res, (async () => { await mustAdmin(req.user); return report({ days: Number(req.query.days) || 30 }) })()))
  r.post('/agentic/suggestions/apply', auth, (req, res) => send(res, (async () => {
    await mustAdmin(req.user)
    if (isGuardrail(req.body?.policy)) throw guardrailElsewhere()
    const s = (await suggestions({ days: Number(req.body.days) || 30 })).find((x) => x.policy === req.body.policy && x.kind === req.body.kind)
    if (!s?.to) throw Object.assign(new Error(L('적용할 제안이 없어요.', 'No such suggestion to apply.')), { status: 404 })
    return { policy: s.policy, spec: await applySuggestion(req.user, s) }
  })()))

  // the strategy graph
  r.get('/strategy', auth, (req, res) => send(res, graphOf()))
  r.put('/strategy/objectives/:id', auth, (req, res) => send(res, (async () => { await mustAdmin(req.user); await saveObjective({ ...req.body, id: req.params.id }); return graphOf() })()))
  r.delete('/strategy/objectives/:id', auth, (req, res) => send(res, (async () => { await mustAdmin(req.user); await removeObjective(req.params.id); return graphOf() })()))
  r.put('/strategy/links', auth, (req, res) => send(res, (async () => { await mustAdmin(req.user); await saveLink(req.body); return graphOf() })()))

  return r
}

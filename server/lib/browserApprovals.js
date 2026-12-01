// What a browser task the agent started asks the person before doing (2026-11-29, the person: 「브라우저 작업할 때 불필요한 승인이 너무 많아
// … 파일 업로드부터 해 가지고 대부분 다 자동으로 해도 되는 것들이고 … 결제를 한다든지 크리티컬한 것들을 제외하고는 … 이메일 발송한다든지 뭔가
// 돌이킬 수 없는 것들 그런 것들이 아니면 다 자동 승인이야 물론 정책을 우리가 정할 수도 있겠지만」) — and, since 2026-12-02, the company's
// guardrail items for those tasks (lib/policy/guardrails.js: 「조직설정에서 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도
// 가드레일 설정을 할 수 있다」).
//
// The items, each a policy of the policy engine (pro_policies, kind browser.approval — lib/policy/catalog.js), each with a decision and an
// optional site scope:
//   asked         what the person's own words asked for on a site they named — goes on (default)
//   publish       publishing, public comments, who can see something — asks (default)
//   send          sending mail or messages to other people, sharing, inviting — asks (default)
//   payment       shopping steps (adding to a cart, picking a plan or options, opening checkout) — asks (default); committing money (paying,
//                 placing or confirming an order, confirming a booking or subscription, entering payment details) asks whatever this says
//   irreversible  deleting, cancelling, transferring, closing an account, changing account, security or password settings — asks (default)
//   unclear       an action the judgment came back on without naming a class — asks (default); one with no judgment asks whatever this says
//   leave         a task held to its room rule's sites opening another site — asks (default)
//   account       a task the agent started working as the person at all, in their signed-in browser — goes on (default)
// (looking, clicking · making things in the person's own workspace off the sites they named, and opening other public sites need no
// approval; typing on a site their words do not name asks.) Which class an action is, the judge reads (lib/browser.js EFFECT_OPTIONS —
// never a word list); what each class does is the company's: allow → 'auto' (goes on), allow_audit → 'audit' (goes on, and the decision
// ledger keeps a line of it), require_approval → 'ask' (the task card), deny → 'deny' (not done). A company that never touched an item
// has the catalog's default (no row = the default). A row an administrator switched off (the older switch) goes on.
// What stays whatever the setting says (protections, not approvals): committing money asks in an agent's task even with payment allowed,
// payment details are never filled in an agent's task, the final control that spends money still asks (lib/browser.js purchaseGate), a
// judgment that did not come asks, a run nobody watches only reads in a browser of its own, private networks and sign-in walls keep their
// guards, another person's conversation is refused.
import { q } from './supa.js'
import { config } from '../config.js'
import { L } from './lang.js'
import { CATALOG } from './policy/catalog.js'
import * as G from './policy/guardrails.js'

export const CLASSES = G.KEYS
export const POLICY_ID = G.ID
// what each class does when the company never set it (the catalog's own decisions)
export const DEFAULTS = Object.freeze(Object.fromEntries(G.ITEMS.map((i) => [i.key, G.MODE[i.dflt]])))
// (read for every judged action: kept a little while per company — a change made in Settings › 정책 shows within this time; one made
// through this file or lib/policy/guardrails.js at once)
const TTL_MS = 30_000
const cache = new Map() // tenant → {at, rows}

// a policy row → 'auto' · 'audit' · 'ask' · 'deny' at a host (lib/policy/dsl.js DECISIONS): turned off → auto; on, by its decision there
// (its site scope: as set on those sites, the catalog's own decision elsewhere); no row → the catalog's default for that class (key), and a
// decision it does not know asks
export function modeOf(row, { host = '', key = '' } = {}) {
  const dflt = key && G.itemOf(key) ? G.MODE[G.itemOf(key).dflt] : 'ask'
  if (!row) return dflt
  if (!row.enabled) return 'auto'
  const d = G.decisionAt({ ...row.spec, id: row.id || row.spec?.id || G.ID[key] }, host)
  return G.MODE[d] || 'ask'
}

async function rowsFor(tenant, query) {
  const t = String(tenant)
  const hit = cache.get(t)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.rows
  const rows = await query('select id, enabled, spec from pro_policies where tenant_id=$1 and id = any($2)', [t, Object.values(POLICY_ID)])
  const by = new Map(rows.map((r) => [r.id, r]))
  cache.set(t, { at: Date.now(), rows: by })
  return by
}

// → {asked, publish, send, payment, irreversible, unclear, leave, account}: each 'auto' · 'audit' · 'ask' · 'deny' — at that host (a site
// scope counts there; no host: as everywhere else). A table that cannot be read gives the defaults (asking where they ask), and is read
// again next time. deps (tests): query — lib/supa.js q
export async function approvalPolicy(tenant = config.tenantId, { query = q, host = '' } = {}) {
  let by
  try { by = await rowsFor(tenant, query) } catch (e) {
    if (e.code !== '42P01') console.warn('[browser-approvals] read', String(e.message || e).slice(0, 80))
    return { ...DEFAULTS }
  }
  // (publishing was part of 「보내기」 before it was an item: a company that set that one keeps it for publishing, until it sets publishing)
  const rowOf = (c) => by.get(POLICY_ID[c]) || (c === 'publish' && by.get(POLICY_ID.send) ? { ...by.get(POLICY_ID.send), id: POLICY_ID.publish, spec: { ...by.get(POLICY_ID.send).spec, sites: [] } } : null)
  return Object.fromEntries(CLASSES.map((c) => [c, modeOf(rowOf(c), { host, key: c })]))
}

// An administrator switches one class from the older switch (PUT /api/admin/browser-approvals): 'ask' (the policy on, deciding
// require_approval) or 'auto' (the policy off). Kept as evidence when the change log is there (lib/policy/guardrails.js recordChange).
// → the policy now. deps (tests): query
export async function setApproval(tenant, cls, mode, by, { query = q, actor = null } = {}) {
  if (!['payment', 'send', 'publish', 'irreversible'].includes(cls) || !['ask', 'auto'].includes(mode)) {
    throw Object.assign(new Error(L('결제 · 보내기 · 게시 · 되돌릴 수 없는 일 가운데 하나를 묻기 · 자동으로 골라 주세요.', 'Choose ask or auto for payment, send, publish or irreversible.')), { status: 400 })
  }
  const spec = CATALOG.find((s) => s.id === POLICY_ID[cls])
  const on = mode === 'ask'
  const was = (await approvalPolicy(tenant, { query }).catch(() => ({})))[cls]
  try {
    // (turned back to ask: a decision edited to allow in Settings › 정책 goes back to asking — deny stays deny)
    await query(`insert into pro_policies(tenant_id, id, spec, enabled, updated_by) values ($1,$2,$3,$4,$5)
      on conflict (tenant_id, id) do update set enabled=$4, updated_by=$5, updated_at=now(),
        spec = case when $4 and coalesce(pro_policies.spec->>'decide', '') not in ('require_approval', 'deny')
                    then jsonb_set(pro_policies.spec, '{decide}', '"require_approval"') else pro_policies.spec end`,
    [String(tenant), spec.id, spec, on, by || null])
  } catch (e) {
    if (e.code === '42P01') throw Object.assign(new Error(L('정책 테이블이 없어요 — server/sql/024_agentic_bpm.sql 을 먼저 실행해 주세요.', 'The policy table is missing — run server/sql/024_agentic_bpm.sql first.')), { status: 503 })
    throw e
  }
  cache.delete(String(tenant))
  const now = await approvalPolicy(tenant, { query })
  if (was !== now[cls]) {
    const word = { auto: 'allow', audit: 'allow_audit', ask: 'require_approval', deny: 'deny' }
    await G.recordChange({ tenant, policyId: spec.id, before: { decide: word[was] || null }, after: { decide: word[now[cls]] }, actor: actor || (by ? { id: by } : null), via: 'settings' }, { query })
      .catch((e) => console.warn('[browser-approvals] change log', String(e.message || e).slice(0, 80)))
  }
  return now
}

// What a guardrail set to 「기록」 (allow_audit) leaves: one line in the decision ledger (pro_policy_decisions) for an action of a task the
// agent started that went on under it — the class, the site, what it was (a control's name, an address's host; never what was typed).
// Never stands in the way: a line that cannot be written is only logged. → the ledger row's id, or null
export async function recordAudit({ userId = null, cls, host = '', what = '', taskId = null, kind = null }, { query = q, tenant = config.tenantId } = {}) {
  const id = POLICY_ID[cls]
  if (!id) return null
  const spec = CATALOG.find((s) => s.id === id)
  const subject = L(`${host || '사이트'}: ${String(what || G.labelOf(cls)).slice(0, 120)}`, `${host || 'a site'}: ${String(what || G.labelOf(cls)).slice(0, 120)}`)
  try {
    const [r] = await query(`insert into pro_policy_decisions(tenant_id, user_id, action_kind, subject, facts, decision, matched, status, ref)
      values ($1,$2,'browser.approval',$3,$4,'allow_audit',$5,'executed',$6) returning id`,
    [String(tenant), userId, subject, { class: cls, host: host || null, ...(kind ? { action: kind } : {}) },
      JSON.stringify([{ id, category: spec?.category || 'audit', decision: 'allow_audit', title: spec?.title || null, explain: spec?.explain || null, sources: spec?.sources || [], approver: null, notes: [] }]),
      taskId ? `task:${taskId}` : null])
    return r?.id || null
  } catch (e) {
    console.warn('[browser-approvals] audit line', String(e.message || e).slice(0, 80))
    return null
  }
}

export function _reset() { cache.clear() }
// (a guardrail changed by lib/policy/guardrails.js setGuardrail: this company's items are read again at once)
export function forget(tenant = config.tenantId) { cache.delete(String(tenant)) }

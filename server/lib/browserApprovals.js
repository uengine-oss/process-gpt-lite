// What a browser task the agent started asks the person before doing (2026-11-29, the person: 「브라우저 작업할 때 불필요한 승인이 너무 많아
// … 파일 업로드부터 해 가지고 대부분 다 자동으로 해도 되는 것들이고 … 결제를 한다든지 크리티컬한 것들을 제외하고는 … 이메일 발송한다든지 뭔가
// 돌이킬 수 없는 것들 그런 것들이 아니면 다 자동 승인이야 물론 정책을 우리가 정할 수도 있겠지만」).
//
// Three classes of action ask by default; everything else goes on without a card:
//   payment       shopping steps (adding to a cart, picking a plan or options, opening checkout) and committing money (paying, placing
//                 or confirming an order, confirming a booking or subscription, entering payment details)
//   send          sending mail or messages to other people, posting publicly, sharing with others or making something public, inviting
//   irreversible  deleting, cancelling, transferring, closing an account, changing account, security or password settings
// (looking, clicking · making things in the person's own workspace, typing on the sites the person's words name, uploading the task's
// own files there and opening other public sites need no approval). Which class an action is, the judge reads (lib/browser.js
// EFFECT_OPTIONS — never a word list); whether a class asks is the company's: one policy each in the policy engine (pro_policies, ids
// browser-ask-* — lib/policy/catalog.js), switched by an administrator in Settings › 시스템 설정 › 브라우저 작업 승인 (or Settings › 정책).
// On = 묻기, off = 자동; a company that never touched them asks (no row = the catalog's default). A policy whose decision an administrator
// edited to "deny" refuses an action judged to be of that class (one whose class cannot be told still asks on a card).
// What stays whatever the setting says (protections, not approvals): committing money asks in an agent's task even with payment on 자동
// (자동 lets the shopping steps go on), payment details are never filled in an agent's task, the final control that spends money still
// asks (lib/browser.js purchaseGate), a run nobody watches only reads in a browser of its own, private networks and sign-in walls keep
// their guards, another person's conversation is refused.
import { q } from './supa.js'
import { config } from '../config.js'
import { L } from './lang.js'
import { CATALOG } from './policy/catalog.js'

export const CLASSES = ['payment', 'send', 'irreversible']
export const POLICY_ID = { payment: 'browser-ask-payment', send: 'browser-ask-send', irreversible: 'browser-ask-irreversible' }
export const DEFAULTS = Object.freeze({ payment: 'ask', send: 'ask', irreversible: 'ask' })
// (read for every judged action: kept a little while per company — a change made in Settings › 정책 shows within this time; one made
// here at once)
const TTL_MS = 30_000
const cache = new Map() // tenant → {at, policy}

// a policy row → 'ask' · 'auto' · 'deny' (lib/policy/dsl.js DECISIONS): turned off → auto; on, by its decision — require_approval asks,
// deny refuses, allow · allow_audit go on; no row, or a decision it does not know, asks (the catalog's default)
export function modeOf(row) {
  if (!row) return 'ask'
  if (!row.enabled) return 'auto'
  const d = row.spec?.decide
  return d === 'deny' ? 'deny' : d === 'allow' || d === 'allow_audit' ? 'auto' : 'ask'
}

// → {payment, send, irreversible}: each 'ask' · 'auto' · 'deny'. A table that cannot be read asks (the safe default), and is read again
// next time. deps (tests): query — lib/supa.js q
export async function approvalPolicy(tenant = config.tenantId, { query = q } = {}) {
  const t = String(tenant)
  const hit = cache.get(t)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.policy
  let rows
  try {
    rows = await query('select id, enabled, spec from pro_policies where tenant_id=$1 and id = any($2)', [t, Object.values(POLICY_ID)])
  } catch (e) {
    if (e.code !== '42P01') console.warn('[browser-approvals] read', String(e.message || e).slice(0, 80))
    return { ...DEFAULTS }
  }
  const by = new Map(rows.map((r) => [r.id, r]))
  const policy = Object.fromEntries(CLASSES.map((c) => [c, modeOf(by.get(POLICY_ID[c]))]))
  cache.set(t, { at: Date.now(), policy })
  return policy
}

// An administrator switches one class: 'ask' (the policy on, deciding require_approval) or 'auto' (the policy off). → the policy now.
// deps (tests): query
export async function setApproval(tenant, cls, mode, by, { query = q } = {}) {
  if (!CLASSES.includes(cls) || !['ask', 'auto'].includes(mode)) {
    throw Object.assign(new Error(L('결제 · 보내기 · 되돌릴 수 없는 일 가운데 하나를 묻기 · 자동으로 골라 주세요.', 'Choose ask or auto for payment, send or irreversible.')), { status: 400 })
  }
  const spec = CATALOG.find((s) => s.id === POLICY_ID[cls])
  const on = mode === 'ask'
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
  return approvalPolicy(tenant, { query })
}

export function _reset() { cache.clear() }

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
// (read for every judged action: kept a little while per company — a change made elsewhere shows within this time; one made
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
  const rows = await query('select id, enabled, spec from pro_policies where tenant_id=$1 and id = any($2)', [t, [...Object.values(POLICY_ID), G.SELF_CHECK.id]])
  const by = new Map(rows.map((r) => [r.id, r]))
  cache.set(t, { at: Date.now(), rows: by })
  return by
}

// → {asked, publish, send, payment, irreversible, unclear, leave, account}: each 'auto' · 'audit' · 'ask' · 'deny' — at that host (a site
// scope counts there; no host: as everywhere else). Publishing with no row of its own follows 「보내기」 only when that has no site scope
// (lib/policy/guardrails.js rowFor). A company with no policy table (an install without server/sql/024) has the catalog's defaults; a table
// that cannot be read now asks for every item — the ones that go on by default too (it fails closed) — and is read again next time.
// deps (tests): query — lib/supa.js q
export const ALL_ASK = Object.freeze(Object.fromEntries(CLASSES.map((c) => [c, 'ask'])))
export async function approvalPolicy(tenant = config.tenantId, { query = q, host = '' } = {}) {
  let by
  try { by = await rowsFor(tenant, query) } catch (e) {
    if (e.code === '42P01') return withSet({ ...DEFAULTS }, [])
    console.warn('[browser-approvals] policies not read — every guardrail item asks this time:', String(e.message || e).slice(0, 80))
    return withSet({ ...ALL_ASK }, CLASSES)
  }
  return withSet(Object.fromEntries(G.ITEMS.map((item) => [item.key, modeOf(G.rowFor(item, by), { host, key: item.key })])),
    G.ITEMS.filter((item) => setHere(item, G.rowFor(item, by), host)).map((item) => item.key))
}
// May the browser agent judge its own actions where this server has no judge model apart (lib/browser.js selfMode)? The company's switch
// (lib/policy/guardrails.js SELF_CHECK) — on unless an administrator turned it off; a table that cannot be read now: no, each action is judged by
// a call of its own, the stronger way. deps (tests): query
export async function selfCheckOn(tenant = config.tenantId, { query = q } = {}) {
  try { return (await rowsFor(tenant, query)).get(G.SELF_CHECK.id)?.enabled !== false } catch (e) { return e.code === '42P01' }
}
// Which items the company set itself, at this host (not the catalog's default — rows are seeded with it: lib/policy/pdp.js policiesOf): one
// whose setting differs from the catalog's, as the guardrail screen says it (lib/policy/guardrails.js standing — changed: another decision,
// or a site scope), and that counts at this host (no site scope, or one that holds it). A row saved again with the default is the default
// (confirmation review 2026-12-04: a saved version or who saved it once kept it set for ever). A class set to 「묻기」 this way keeps its
// card even when what the person asked for covers the action (lib/browser.js explicitAsk — independent review 2026-12-04). A table that
// cannot be read now counts as set (it fails closed). Kept beside the modes as `explicit`, a Set that does not enumerate (the modes read as
// before)
const setHere = (item, row, host) => {
  if (!row || row.enabled === false) return false
  const s = G.standing(item, row)
  return s.changed && (!s.sites.length || G.onSites(host, s.sites))
}
const withSet = (modes, keys) => Object.defineProperty(modes, 'explicit', { value: new Set(keys), enumerable: false })

// What a guardrail set to 「기록」 (allow_audit) leaves: one line in the decision ledger (pro_policy_decisions) for an action of a task the
// agent started that went on under it — the class, the site, what it was (a control's name, an address's host; never what was typed).
// Never stands in the way: a line that cannot be written is only logged. → the ledger row's id, or null
// decision · status · approvedBy (a schedule's sign-in permission under a 「묻기」 guardrail — lib/scheduleLogins.js): the person answered the
// company's question on the card, so the line reads require_approval · approved, by them, then — not an ordinary 「기록」 line
export async function recordAudit({ userId = null, cls, host = '', what = '', taskId = null, kind = null, decision = 'allow_audit', status = 'executed', approvedBy = null }, { query = q, tenant = config.tenantId } = {}) {
  const id = POLICY_ID[cls]
  if (!id) return null
  const spec = CATALOG.find((s) => s.id === id)
  const subject = L(`${host || '사이트'}: ${String(what || G.labelOf(cls)).slice(0, 120)}`, `${host || 'a site'}: ${String(what || G.labelOf(cls)).slice(0, 120)}`)
  const dec = ['allow_audit', 'require_approval'].includes(decision) ? decision : 'allow_audit'
  const st = ['executed', 'approved'].includes(status) ? status : 'executed'
  try {
    const [r] = await query(`insert into pro_policy_decisions(tenant_id, user_id, action_kind, subject, facts, decision, matched, status, ref, approved_by, approved_at)
      values ($1,$2,'browser.approval',$3,$4,$7,$5,$8,$6,$9::uuid,case when $9::uuid is null then null else now() end) returning id`,
    [String(tenant), userId, subject, { class: cls, host: host || null, ...(kind ? { action: kind } : {}) },
      JSON.stringify([{ id, category: spec?.category || 'audit', decision: dec, title: spec?.title || null, explain: spec?.explain || null, sources: spec?.sources || [], approver: null, notes: [] }]),
      taskId ? `task:${taskId}` : null, dec, st, approvedBy ? String(approvedBy) : null])
    return r?.id || null
  } catch (e) {
    console.warn('[browser-approvals] audit line', String(e.message || e).slice(0, 80))
    return null
  }
}

export function _reset() { cache.clear() }
// (a guardrail changed by lib/policy/guardrails.js setGuardrail: this company's items are read again at once)
export function forget(tenant = config.tenantId) { cache.delete(String(tenant)) }

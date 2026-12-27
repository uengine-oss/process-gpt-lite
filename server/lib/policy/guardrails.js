// The guardrails of a browser task the agent started, as items of the policy engine (2026-12-02). The person, after a task he had asked
// for — 「이 영상을 내 유튭 계정에 올려줘」 — stopped at 「동영상 업로드」 for his approval: 「올릴때 또 물어본다.. 이것도 가드레일짓인가? 이러면
// 못쓴다.」 · 「이유가 가드레일에 막히는 매카니즘인가? 조직설정에서 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일
// 설정을 할 수 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」.
//
// Each item is one policy row (pro_policies, kind browser.approval, fact class — lib/policy/catalog.js) with the policy engine's own
// decisions: allow (바로) · allow_audit (하고 기록) · require_approval (작업 카드에서 묻기) · deny (하지 않음), and an optional site scope
// (spec.sites, host names: the decision holds on those sites and the names under them; elsewhere the catalog's own decision, today's
// behaviour). lib/browserApprovals.js reads them for the gates of lib/browser.js and lib/agentBrowser.js.
//   asked         what the person's own words asked for on a site they named (an upload, a save, typing, making something there)
//   publish       publishing, public comments, who can see something
//   send          mail or messages to other people, sharing, inviting, submitting the person's details elsewhere
//   payment       shopping steps (committing money itself asks whatever this says — and payment details are never filled)
//   irreversible  deleting, cancelling, account and security settings
//   unclear       a judgment that came but names no class (one that did not come asks whatever this says)
//   leave         a task held to its room rule's sites opening another site
//   account       the task working as the person at all, in their signed-in browser (asked once before it starts, or only reading)
// The floor: payment and irreversible go below 「묻기」 only with a second confirmation (the screen asks once more, the chat card too —
// confirmFloor). Who changes them: the company's administrators — on the screen (Settings › 정책·가드레일 › 브라우저 에이전트) or by words
// in the chat (the router's change_guardrail → a confirm card). Every change is kept as evidence (pro_guardrail_changes — server/sql/
// 075_guardrail_changes.sql): who, when, before → after, from where, and the words of the instruction as they were said.
import { q, pool } from '../supa.js'
import { config } from '../../config.js'
import { L } from '../lang.js'
import { CATALOG } from './catalog.js'
import { DECISIONS, rank, validate } from './dsl.js'

export const ITEMS = [
  { key: 'asked', id: 'browser-asked-work', dflt: 'allow', label: ['사람이 시킨 동작(올리기 · 제출 · 저장)', 'What the person asked for (upload, submit, save)'] },
  { key: 'publish', id: 'browser-ask-publish', dflt: 'require_approval', label: ['게시 · 공개 범위 바꾸기', 'Publishing, changing who can see it'] },
  { key: 'send', id: 'browser-ask-send', dflt: 'require_approval', label: ['메시지 · 메일 보내기', 'Sending messages or mail'] },
  { key: 'payment', id: 'browser-ask-payment', dflt: 'require_approval', floor: true, label: ['결제 · 구매', 'Paying, buying'] },
  { key: 'irreversible', id: 'browser-ask-irreversible', dflt: 'require_approval', floor: true, label: ['지우기 · 되돌릴 수 없는 일', 'Deleting, what cannot be undone'] },
  { key: 'unclear', id: 'browser-ask-unclear', dflt: 'require_approval', label: ['무엇을 하는지 확실하지 않은 동작', 'Actions whose effect is unclear'] },
  { key: 'leave', id: 'browser-leave-rule-sites', dflt: 'require_approval', label: ['규칙의 사이트 밖으로 나가기', 'Leaving the room rule\'s sites'] },
  { key: 'account', id: 'browser-as-person', dflt: 'allow', label: ['내 계정(로그인한 브라우저)으로 하는 작업', 'Working as me, in my signed-in browser'] },
]
export const KEYS = ITEMS.map((i) => i.key)
export const ID = Object.fromEntries(ITEMS.map((i) => [i.key, i.id]))
const byId = new Map(ITEMS.map((i) => [i.id, i]))
const byKey = new Map(ITEMS.map((i) => [i.key, i]))
export const itemOf = (idOrKey) => byId.get(String(idOrKey)) || byKey.get(String(idOrKey)) || null
// Not an item but how the items are read (2026-12-27, change browser-agent-keeps-goal, the PO): where the server has no judge model of its own,
// the browser agent judges its action in the answer that chooses it (lib/browserSelfCheck.js) — a switch, on by default. Its row is kept as the
// others are (pro_policies, its class never one an action has), so its changes have the same evidence; no row: on.
export const SELF_CHECK = Object.freeze({ id: 'browser-self-check', category: 'security', scope: { action: ['browser.approval'] }, when: { '==': [{ var: 'class' }, 'self_check'] }, decide: 'allow',
  title: ['브라우저 작업: 에이전트가 스스로 판정', 'Browser tasks: the agent judges its own actions'],
  explain: ['따로 판정하는 모델이 없을 때, 브라우저 에이전트가 동작을 고르는 답에서 물어야 하는 일인지도 함께 판정합니다. 빠르지만 따로 확인하는 것보다 약합니다.', 'Where there is no separate judge model, the browser agent also judges whether an action needs asking, in the answer that chooses it. Quick, but weaker than a separate check.'] })
export const isGuardrail = (id) => byId.has(String(id)) || String(id) === SELF_CHECK.id
export const catalogSpec = (id) => CATALOG.find((s) => s.id === id) || null
// the decision a policy of the catalog has (the default of an item), or null for one that is not the catalog's
export const defaultOf = (id) => catalogSpec(id)?.decide || null
// a decision → what a gate does: 'auto' (goes on) · 'audit' (goes on, recorded in the decision ledger) · 'ask' (the task card) · 'deny'
export const MODE = { allow: 'auto', allow_audit: 'audit', require_approval: 'ask', deny: 'deny' }
export const goes = (mode) => mode === 'auto' || mode === 'audit'
export const MAX_SITES = 10

// a host name as typed or as the model gave it → its bare name ('' when it is not one): the scheme, a path, a port, 「www.」 and a final dot
// go; letters, digits, dots and hyphens only, at least one dot
export function cleanHost(h) {
  let s = String(h || '').trim().toLowerCase()
  if (!s) return ''
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '').replace(/^www\./, '').replace(/^\*\./, '')
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) && s.length <= 253 ? s : ''
}
// → {sites, bad}: the cleaned unique host names (at most MAX_SITES), and what could not be read as one
export function cleanSites(list) {
  const raw = Array.isArray(list) ? list : String(list || '').split(/[\s,·]+/)
  const sites = [], bad = []
  for (const x of raw) {
    if (!String(x || '').trim()) continue
    const h = cleanHost(x)
    if (!h) bad.push(String(x).trim().slice(0, 80))
    else if (!sites.includes(h)) sites.push(h)
  }
  return { sites: sites.slice(0, MAX_SITES), bad, over: sites.length > MAX_SITES }
}
// is this host one of the scope's sites, or a name under one (studio.youtube.com under youtube.com)?
export function onSites(host, sites = []) {
  const h = cleanHost(host)
  return !!h && (sites || []).some((s) => { const x = cleanHost(s); return !!x && (h === x || h.endsWith(`.${x}`)) })
}
// What a policy decides for an action on this host: its decision on its sites (all sites when it names none); elsewhere the catalog's own
// decision — or null (the policy does not speak there) for one that is not the catalog's
export function decisionAt(spec, host) {
  const sites = Array.isArray(spec?.sites) ? spec.sites : []
  if (!sites.length || onSites(host, sites)) return spec?.decide
  return defaultOf(spec?.id)
}
// is going from this decision to that one lowering a floor item below 「묻기」?
export const belowFloor = (key, decide) => !!itemOf(key)?.floor && rank(decide) < rank('require_approval')
// the strictest of a few modes (deny > ask > audit > auto)
const MODE_RANK = ['auto', 'audit', 'ask', 'deny']
export const strictestMode = (modes) => modes.reduce((a, m) => (MODE_RANK.indexOf(m) > MODE_RANK.indexOf(a) ? m : a), 'auto')

// One item as it stands for a company: the policy row (or the catalog when there is none). A row an administrator switched off in the
// old switch is 「허용」 (it does not ask). → {id, key, decide, sites, dflt, enabled, changed, floor, updatedAt}
export function standing(item, row) {
  const spec = row?.spec || catalogSpec(item.id) || {}
  const enabled = row ? row.enabled !== false : true
  const decide = enabled ? (DECISIONS.includes(spec.decide) ? spec.decide : item.dflt) : 'allow'
  const sites = Array.isArray(spec.sites) ? spec.sites : []
  return { id: item.id, key: item.key, decide, sites, dflt: item.dflt, enabled, changed: decide !== item.dflt || sites.length > 0, floor: !!item.floor,
    updatedAt: row?.updated_at || null }
}
// what one line says, in words (the chat card, the history): 「묻기」, 「허용 — studio.youtube.com 에서만」
export const DECISION_WORDS = { allow: ['허용', 'Allow'], allow_audit: ['기록', 'Record'], require_approval: ['묻기', 'Ask'], deny: ['차단', 'Block'] }
export const decisionWord = (d) => L(...(DECISION_WORDS[d] || [d, d]))
export function stateWords({ decide, sites = [] }) {
  return sites.length ? L(`${decisionWord(decide)}(${sites.join(' · ')}에서만)`, `${decisionWord(decide)} (on ${sites.join(' · ')} only)`) : decisionWord(decide)
}
export const labelOf = (key) => { const i = itemOf(key); return i ? L(i.label[0], i.label[1]) : String(key) }

// ---------- the evidence (pro_guardrail_changes) ----------
// Is the table there (server/sql/075_guardrail_changes.sql)? Until it is, changing a guardrail is off with a clear message — a change that
// could not be kept as evidence is not made. A yes is kept; a no is asked again after a little while. deps (tests): query
let tableAt = 0, tableOn = null
export async function evidenceOn({ query = q, fresh = false } = {}) {
  if (!fresh && tableOn === true) return true
  if (!fresh && tableOn === false && Date.now() - tableAt < 15_000) return false
  try {
    const [r] = await query(`select to_regclass('public.pro_guardrail_changes') is not null as on`)
    tableOn = !!r?.on
  } catch { tableOn = false }
  tableAt = Date.now()
  return tableOn
}
export const NO_EVIDENCE = () => L('가드레일 변경 기록 테이블이 아직 없어 바꾸지 않았어요. 바꾼 사람 · 시각 · 지시한 말을 증거로 남길 수 있어야 바꿀 수 있어요 — 관리자가 server/sql/075_guardrail_changes.sql 을 실행하면 켜져요.',
  'The guardrail change log table is not there yet, so nothing was changed. A change is made only when who made it, when and the words of the instruction can be kept as evidence — it turns on once server/sql/075_guardrail_changes.sql is run.')
const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra })

// The rows of the items for a company (one read) → Map id → row
async function rowsOf(tenant, query) {
  const rows = await query('select id, enabled, spec, version, updated_at from pro_policies where tenant_id=$1 and id = any($2)', [tenant, ITEMS.map((i) => i.id)])
  return new Map(rows.map((r) => [r.id, r]))
}
// The row an item is read from. Publishing was part of 「메시지 · 메일 보내기」 before it was an item of its own: a company that has no
// publishing row of its own follows its 「보내기」 row only when that row has no site scope (as the older switch could set it — every site);
// a 「보내기」 row with sites never speaks for publishing, and the catalog's default holds. Companies get a publishing row of their own from
// server/sql/075_guardrail_changes.sql (a copy of 「보내기」, its sites too), from the policy list's first read (lib/policy/pdp.js policiesOf)
// and from setGuardrail before 「보내기」 changes. → the row, or null (the catalog's default)
export function rowFor(itemOrKey, rows) {
  const item = typeof itemOrKey === 'string' ? itemOf(itemOrKey) : itemOrKey
  if (!item) return null
  const own = rows.get(item.id)
  if (own || item.key !== 'publish') return own || null
  const send = rows.get(ID.send)
  if (!send || (Array.isArray(send.spec?.sites) && send.spec.sites.length)) return null
  return { ...send, id: ID.publish, spec: { ...send.spec, id: ID.publish }, inherited: true }
}
// every item for a company, in the screen's order → [{...standing, title, explain, inherited?}]
export async function guardrailsOf(tenant = config.tenantId, { query = q } = {}) {
  const rows = await rowsOf(tenant, query)
  return ITEMS.map((item) => {
    const row = rowFor(item, rows)
    const spec = catalogSpec(item.id)
    return { ...standing(item, row), title: spec.title, explain: spec.explain, label: item.label, ...(row?.inherited ? { inherited: 'send' } : {}) }
  })
}

// the switch as it stands → {on}
export async function selfCheckOf(tenant = config.tenantId, { query = q } = {}) {
  const [r] = await query('select enabled from pro_policies where tenant_id=$1 and id=$2', [String(tenant), SELF_CHECK.id])
  return { on: r?.enabled !== false }
}
// An administrator turns it on or off: the row and its evidence in one statement, under the same lock as the items → {on, change, unchanged}
export async function setSelfCheck(me, on, { instruction = '' } = {}, { query = q, tenant = config.tenantId } = {}) {
  if (typeof on !== 'boolean') throw fail(400, 'on: true | false')
  if (!(await evidenceOn({ query }))) throw fail(503, NO_EVIDENCE(), { code: 'no_evidence' })
  const name = String(me?.name || '').trim() || String(me?.email || '').split('@')[0] || null
  const run = query === q ? (fn) => inTransaction(String(tenant), fn) : (fn) => fn(query)
  return run(async (tq) => {
    const was = (await selfCheckOf(tenant, { query: tq })).on
    if (was === on) return { on, change: null, unchanged: true }
    const [r] = await tq(`with up as (
        insert into pro_policies(tenant_id, id, spec, enabled, updated_by) values ($1,$2,$3,$4,$5)
        on conflict (tenant_id, id) do update set spec=$3, enabled=$4, version=pro_policies.version+1, updated_by=$5, updated_at=now()
        returning id)
      insert into pro_guardrail_changes(tenant_id, policy_id, before, after, scope, actor_id, actor_name, via, instruction, created_at)
      select $1, up.id, $6, $7, '[]', $5, $8, 'settings', $9, clock_timestamp() from up returning id, created_at`,
    [String(tenant), SELF_CHECK.id, SELF_CHECK, on, me?.id || null, { enabled: was }, { enabled: on }, name, String(instruction || '').slice(0, 4000)])
    return { on, change: { id: r.id, at: r.created_at, before: { enabled: was }, after: { enabled: on }, via: 'settings' }, unchanged: false }
  })
}

// One transaction with the company's guardrail lock: changes of one company's guardrails run one after another, each reading what it
// changes from (the evidence's 「before」) after the one before it has written. The lock — and any row lock on the way — is waited for
// LOCK_MS at most (PRO_GUARDRAIL_LOCK_MS, 5 s): a change that would wait longer stops with BUSY (503), and its connection goes back to the pool
// only when nothing went wrong (a client that failed is dropped). deps (tests): a query function stands in for the transaction
export const LOCK_MS = () => Math.max(50, Number(process.env.PRO_GUARDRAIL_LOCK_MS) || 5000)
export const BUSY = () => L('다른 가드레일 변경이 아직 끝나지 않았어요. 잠시 뒤에 다시 해 주세요.', "Another guardrail change hasn't finished yet. Try again in a moment.")
async function inTransaction(tenant, fn) {
  const c = await pool.connect()
  let failed = null
  try {
    await c.query('begin')
    const tq = (sql, params) => c.query(sql, params).then((r) => r.rows)
    await tq("select set_config('lock_timeout', $1, true)", [`${LOCK_MS()}ms`])
    await tq('select pg_advisory_xact_lock(hashtext($1))', [`guardrails:${tenant}`])
    const out = await fn(tq)
    await c.query('commit')
    return out
  } catch (e) {
    failed = e
    await c.query('rollback').catch(() => {})
    // (55P03: the lock was not had in time)
    if (e.code === '55P03') throw fail(503, BUSY(), { code: 'busy' })
    throw e
  } finally { c.release(failed || undefined) }
}

// An administrator changes one item: decide (one of DECISIONS) and sites (host names; [] = every site). via: 'settings' | 'chat';
// instruction: the words of it as said (chat: the message; settings: the reason typed, may be empty); threadId · messageId · cardId: where
// it was said (chat). confirmFloor: the second confirmation for lowering payment or irreversible below 「묻기」. In one transaction under the
// company's guardrail lock: what it was (read after any change before it), the publishing row when 「보내기」 changes and publishing has
// none of its own yet (its standing kept as it was, so a change of 「보내기」 never moves publishing), and the policy row with its evidence
// row in one statement (both or neither), stamped when written (after the lock — changes line up in the order they were made).
// → {item, change, unchanged}
// deps (tests): query (then no transaction: the query is used as it is), tenant
export async function setGuardrail(me, idOrKey, { decide, sites = [], via = 'settings', instruction = '', threadId = null, messageId = null, cardId = null, confirmFloor = false } = {},
  { query = q, tenant = config.tenantId } = {}) {
  const item = itemOf(idOrKey)
  if (!item) throw fail(404, L('그런 가드레일 항목이 없어요.', 'There is no such guardrail item.'))
  if (!DECISIONS.includes(decide)) throw fail(400, L('허용 · 기록 · 묻기 · 차단 가운데 하나를 골라 주세요.', 'Choose allow, record, ask or block.'))
  if (!['settings', 'chat'].includes(via)) throw fail(400, 'via: settings | chat')
  const cs = cleanSites(sites)
  if (cs.bad.length) throw fail(400, L(`사이트 이름으로 읽지 못했어요: ${cs.bad.join(', ')}`, `These are not site names: ${cs.bad.join(', ')}`), { code: 'sites' })
  if (cs.over) throw fail(400, L(`사이트는 ${MAX_SITES}개까지 정할 수 있어요.`, `Up to ${MAX_SITES} sites.`), { code: 'sites' })
  if (belowFloor(item.key, decide) && !confirmFloor) {
    throw fail(409, L(`「${labelOf(item.key)}」을(를) 묻지 않고 하게 하려면 한 번 더 확인해 주세요. 되돌릴 수 없거나 돈이 나가는 일이에요.`,
      `Confirm once more to let "${labelOf(item.key)}" go on without asking — it is about money or what cannot be undone.`), { code: 'floor' })
  }
  if (!(await evidenceOn({ query }))) throw fail(503, NO_EVIDENCE(), { code: 'no_evidence' })
  const spec = { ...catalogSpec(item.id), decide, ...(cs.sites.length ? { sites: cs.sites } : {}) }
  const errs = validate(spec)
  if (errs.length) throw fail(400, errs.join('; '))
  const name = String(me?.name || '').trim() || String(me?.email || '').split('@')[0] || null
  const run = query === q ? (fn) => inTransaction(String(tenant), fn) : (fn) => fn(query)
  return run(async (tq) => {
    const rows = await rowsOf(String(tenant), tq)
    const before = standing(item, rowFor(item, rows))
    if (before.decide === decide && before.enabled && sameSites(before.sites, cs.sites)) return { item: before, change: null, unchanged: true }
    // (「보내기」 changes and publishing has no row of its own: publishing keeps what it is now, in a row of its own)
    if (item.key === 'send' && !rows.has(ID.publish)) {
      const was = rowFor(ID.publish, rows)
      const pub = was ? { ...catalogSpec(ID.publish), decide: was.spec?.decide || catalogSpec(ID.publish).decide } : catalogSpec(ID.publish)
      await tq('insert into pro_policies(tenant_id, id, spec, enabled) values ($1,$2,$3,$4) on conflict (tenant_id, id) do nothing',
        [String(tenant), ID.publish, pub, was ? was.enabled !== false : true])
    }
    const [r] = await tq(`with up as (
        insert into pro_policies(tenant_id, id, spec, enabled, updated_by) values ($1,$2,$3,true,$4)
        on conflict (tenant_id, id) do update set spec=$3, enabled=true, version=pro_policies.version+1, updated_by=$4, updated_at=now()
        returning id, updated_at)
      insert into pro_guardrail_changes(tenant_id, policy_id, before, after, scope, actor_id, actor_name, via, instruction, thread_id, message_id, card_id, created_at)
      select $1, up.id, $5, $6, $7, $4, $8, $9, $10, $11, $12, $13, clock_timestamp() from up
      returning id, created_at`,
    [String(tenant), item.id, spec, me?.id || null, { decide: before.decide, sites: before.sites }, { decide, sites: cs.sites }, JSON.stringify(cs.sites),
      name, via, String(instruction || '').slice(0, 4000), threadId || null, messageId || null, cardId || null])
    const after = { ...before, decide, sites: cs.sites, enabled: true, changed: decide !== item.dflt || cs.sites.length > 0 }
    delete after.inherited
    return { item: after, change: { id: r.id, at: r.created_at, before: { decide: before.decide, sites: before.sites }, after: { decide, sites: cs.sites }, via }, unchanged: false }
  })
}
const sameSites = (a = [], b = []) => a.length === b.length && a.every((x) => b.includes(x))

// A change of a policy that is not a browser guardrail (Settings › 정책's switch for the other policies — routes/agentic.js) is kept too,
// when the table is there, and goes on unrecorded as before when it is not. The browser guardrails change only through setGuardrail.
// → true when recorded
export async function recordChange({ tenant = config.tenantId, policyId, before, after, scope = [], actor = null, via = 'settings', instruction = '', threadId = null, messageId = null, cardId = null }, { query = q } = {}) {
  if (!(await evidenceOn({ query }))) return false
  const name = String(actor?.name || '').trim() || String(actor?.email || '').split('@')[0] || null
  await query(`insert into pro_guardrail_changes(tenant_id, policy_id, before, after, scope, actor_id, actor_name, via, instruction, thread_id, message_id, card_id)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [String(tenant), policyId, before ?? null, after, JSON.stringify(scope || []), actor?.id || null, name, via, String(instruction || '').slice(0, 4000), threadId, messageId, cardId])
  return true
}

// A policy's change history, newest first. Everyone in the company sees who changed it, when, from what to what and from where; the
// words of the instruction are the administrators' to read (an administrator's chat is their own — another person sees that it was
// said in the chat, not what); the link to the chat message goes only to the person who said it (it is their chat).
// → {evidence: bool, changes: [{id, at, actor: {id, name}, via, before, after, instruction?, link?}]}
// deps (tests): query
export async function changesOf(policyId, { me = null, admin = false, tenant = config.tenantId, limit = 50 } = {}, { query = q } = {}) {
  if (!(await evidenceOn({ query }))) return { evidence: false, changes: [] }
  const rows = await query(`select c.id, c.created_at, c.actor_id, c.actor_name, c.via, c.before, c.after, c.scope, c.instruction, c.thread_id, c.message_id, t.kind as thread_kind
    from pro_guardrail_changes c left join pro_threads t on t.id = c.thread_id
    where c.tenant_id=$1 and c.policy_id=$2 order by c.created_at desc limit $3`, [String(tenant), String(policyId), clampLimit(limit)])
  return {
    evidence: true,
    changes: rows.map((r) => {
      const mine = !!me?.id && String(r.actor_id) === String(me.id)
      const link = mine && r.message_id ? (r.thread_kind === 'project' ? `/projects/${r.thread_id}?m=${r.message_id}` : `/chat?m=${r.message_id}`) : null
      return { id: r.id, at: r.created_at, actor: { id: r.actor_id, name: r.actor_name }, via: r.via, before: r.before, after: r.after,
        ...(admin || mine ? { instruction: r.instruction || '' } : {}), ...(link ? { link } : {}), ...(r.message_id ? { fromChat: true } : {}) }
    }),
  }
}

// (how many history lines one read gives: 1 to 200, 50 when it is not a number)
export const clampLimit = (n) => { const v = Math.floor(Number(n)); return Number.isFinite(v) ? Math.min(Math.max(v, 1), 200) : 50 }

export function _reset() { tableAt = 0; tableOn = null }

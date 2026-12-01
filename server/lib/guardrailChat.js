// 채팅으로 가드레일 바꾸기 (2026-12-02, the person: 「관리자는 채팅으로도 가드레일 설정을 할 수 있다. 그 결정순간의 지시했던 순간은 증거로
// 기록한다」 — spec openspec/specs/guardrails, lib/policy/guardrails.js).
//   offer   the chat's router picked change_guardrail (lib/agent.js — the model reads what the words mean and fills the item, the decision and
//           the sites; never a pattern of words here). An administrator gets a confirm card in their chat (content.guardrail):
//           「가드레일 바꾸기: <항목> <지금> → <바꿀 값>」 with the words it acted on, and 「바꾸기」 · 「취소」 — nothing changes before 「바꾸기」.
//           Anyone else gets one line — only a company administrator changes guardrails — and 「관리자에게 부탁하기」 (no change).
//   settle  「바꾸기」 (POST /api/guardrails/confirm {messageId, choice: 'apply'}): the administrator is checked again, the item is changed and
//           the change kept as evidence with the message's words, its thread and its id (lib/policy/guardrails.js setGuardrail); lowering
//           payment or irreversible below 「묻기」 takes a second press (confirmFloor). 「취소」: nothing changes. Settled once.
//   askAdmin  「관리자에게 부탁하기」 (POST /api/guardrails/ask-admin {messageId}): the company's administrators get a notice with the words.
import { q } from './supa.js'
import { config } from '../config.js'
import { L } from './lang.js'
import { addMessage } from './store.js'
import { emit } from './bus.js'
import { isAdmin } from './team.js'
import { notifyUser } from './notify.js'
import * as G from './policy/guardrails.js'
import { DECISIONS } from './policy/dsl.js'
import { forget } from './browserApprovals.js'
import { judge as judgeOf } from './judge.js'

const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra })
const cap = (s, n = 1000) => String(s || '').trim().slice(0, n)

// Are these words an administrator's change of the company's guardrails? Read by the judge (the model reads what they mean — never a list of
// words), and asked only before a shortcut would hand the message past the router: a message naming a connected service (「유튜브에 올리는 건
// 묻지 말고」 would go straight to the agent) or one the project room's judge read as its plan or rule. Only an administrator's words are read
// (anyone else's go their usual way — the agent may tell them). → true when the judge is sure (GUARD_BAR)
export const GUARD_BAR = 0.7
export const GUARD_QUESTION = 'Does this message change, from now on, a company setting for the browser tasks the agent starts?'
export const GUARD_OPTIONS = [
  { key: 'guardrail', label: "Yes: it sets, from now on, whether a kind of browser action of the agent (uploading, publishing or changing who can see something, sending, paying, deleting, opening other sites, working signed in as the person) is done without asking, done and recorded, asked first on the task card, or never done — for every site or for some sites." },
  { key: 'other', label: 'No: it asks for work to be done now, asks a question, answers a card, sets what this room does with links or files, or anything else.' },
]
export async function guardrailAsked(user, text, { admin = isAdmin, ask = judgeOf, timeoutMs = 6000 } = {}) {
  const words = cap(text, 800)
  if (!words || !(await admin(user).catch(() => false))) return false
  try {
    const r = await ask({ state: `An administrator of the company wrote in their chat: "${words}"`, question: GUARD_QUESTION, options: GUARD_OPTIONS, timeoutMs })
    const p = Number(r?.probabilities?.guardrail) || 0
    console.log(`[guardrail] words read: guardrail ${p.toFixed(2)} via ${r?.via || '-'}`)
    return p >= GUARD_BAR
  } catch (e) {
    console.warn('[guardrail] words not read', String(e.message || e).slice(0, 80))
    return false
  }
}

// the card's first line: 「가드레일 바꾸기: 게시 · 공개 범위 바꾸기 묻기 → 허용(studio.youtube.com에서만)」
export const cardLine = ({ key, from, to }) => L(`가드레일 바꾸기: ${G.labelOf(key)} ${G.stateWords(from)} → ${G.stateWords(to)}`,
  `Change a guardrail: ${G.labelOf(key)} ${G.stateWords(from)} → ${G.stateWords(to)}`)

// The router's arguments → {key, decide, sites, dropped} — or null when they name no item or decision the guardrails have
export function readArgs(args = {}) {
  const key = G.itemOf(String(args.item || '').trim())?.key || null
  const decide = DECISIONS.includes(String(args.decision || '').trim()) ? String(args.decision).trim() : null
  if (!key || !decide) return null
  const { sites, bad } = G.cleanSites(Array.isArray(args.sites) ? args.sites : args.sites ? [args.sites] : [])
  return { key, decide, sites, dropped: bad }
}

// The card in the chat. own: the words are the person's own, typed by them (not composed by Lite, not a habit's) — only those change a
// guardrail. deps (tests): admin — lib/team.js isAdmin; post — lib/store.js addMessage; standing — the item now; evidence — the change log
// is there. → the message
export async function offer(user, { threadId, said, saidId = null, args, own = true, tag = {} }, { admin = isAdmin, post = addMessage, standing = null, evidence = G.evidenceOn } = {}) {
  const words = cap(said)
  const read = readArgs(args)
  if (!read) {
    return post(user.id, threadId, 'agent', 'text', { text: L('어느 가드레일을 어떻게 바꿀지 알아듣지 못했어요. 설정 › 정책·가드레일 › 브라우저 에이전트에서 항목을 골라 바꿀 수 있어요.',
      "I couldn't tell which guardrail to change, or how. You can pick the item in Settings › Policies & guardrails › Browser agent."), ...tag })
  }
  const items = standing || await G.guardrailsOf(config.tenantId)
  const now = items.find((i) => i.key === read.key) || G.standing(G.itemOf(read.key), null)
  const from = { decide: now.decide, sites: now.sites || [] }
  const to = { decide: read.decide, sites: read.sites }
  const base = { said: words, saidId, key: read.key, id: G.ID[read.key], from, to, floor: G.belowFloor(read.key, read.decide), ...(read.dropped.length ? { dropped: read.dropped } : {}) }
  const line = cardLine({ key: read.key, from, to })
  if (!(await admin(user))) {
    return post(user.id, threadId, 'agent', 'text', { text: L(`가드레일은 회사 관리자만 바꿀 수 있어요. 지금 「${G.labelOf(read.key)}」은(는) ${G.stateWords(from)}이에요. 관리자에게 부탁할 수 있어요.`,
      `Only a company administrator can change guardrails. "${G.labelOf(read.key)}" is ${G.stateWords(from)} now. You can ask an administrator.`), guardrail: { ...base, state: 'not_admin' }, ...tag })
  }
  if (!own) {
    return post(user.id, threadId, 'agent', 'text', { text: L('가드레일은 관리자가 직접 적은 말로만 바꿔요. 바꾸려면 원하는 것을 직접 적어 주세요.', 'Guardrails change only on words an administrator typed. Type what you want changed.'), ...tag })
  }
  if (!(await evidence())) return post(user.id, threadId, 'agent', 'text', { text: `${line}\n${G.NO_EVIDENCE()}`, guardrail: { ...base, state: 'off' }, ...tag })
  const same = from.decide === to.decide && from.sites.length === to.sites.length && from.sites.every((h) => to.sites.includes(h))
  if (same) return post(user.id, threadId, 'agent', 'text', { text: L(`「${G.labelOf(read.key)}」은(는) 이미 ${G.stateWords(from)}이에요.`, `"${G.labelOf(read.key)}" is ${G.stateWords(from)} already.`), guardrail: { ...base, state: 'same' }, ...tag })
  return post(user.id, threadId, 'agent', 'text', { text: line, guardrail: { ...base, state: 'pending' }, ...tag })
}

// the card, the person's own (a card in another person's chat is never settled from here)
async function cardOf(userId, messageId) {
  const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id = m.thread_id
    where m.id::text=$1 and t.user_id::text=$2 and jsonb_typeof(m.content->'guardrail') = 'object'`, [String(messageId), String(userId)])
  return m || null
}
const patch = (id, g, from = null) => q(`update pro_messages set content = jsonb_set(content, '{guardrail}', $2::jsonb) where id=$1 ${from ? "and content->'guardrail'->>'state' = $3" : ''} returning *`,
  from ? [id, JSON.stringify(g), from] : [id, JSON.stringify(g)])

// 「바꾸기」 · 「취소」 on the card → {message, change?} (throws: 404 no such card of theirs, 403 not an administrator now, 409 answered
// already or a floor to confirm, 503 no change log). deps (tests): admin; set — setGuardrail
export async function settle(user, messageId, choice, { confirmFloor = false } = {}, { admin = isAdmin, set = G.setGuardrail } = {}) {
  const m = await cardOf(user.id, messageId)
  if (!m) throw fail(404, L('그 카드를 찾지 못했어요.', "Couldn't find that card."))
  const g = m.content.guardrail
  if (g.state !== 'pending') throw fail(409, L('이미 답한 카드예요.', 'This card was already answered.'), { message: m })
  if (choice === 'cancel') {
    const [u] = await patch(m.id, { ...g, state: 'cancelled', at: new Date().toISOString() }, 'pending')
    if (!u) throw fail(409, L('이미 답한 카드예요.', 'This card was already answered.'))
    emit(user.id, 'message', u)
    return { message: u }
  }
  if (choice !== 'apply') throw fail(400, 'choice: apply | cancel')
  if (!(await admin(user))) throw fail(403, L('회사 관리자만 가드레일을 바꿀 수 있어요.', 'Only a company administrator can change guardrails.'))
  if (g.floor && !confirmFloor) throw fail(409, L(`「${G.labelOf(g.key)}」을(를) 묻지 않고 하게 하려면 한 번 더 확인해 주세요.`, `Confirm once more to let "${G.labelOf(g.key)}" go on without asking.`), { code: 'floor' })
  // (claimed first: two presses at once change it once)
  const [claimed] = await patch(m.id, { ...g, state: 'applying' }, 'pending')
  if (!claimed) throw fail(409, L('이미 답한 카드예요.', 'This card was already answered.'))
  let r
  try {
    r = await set(user, g.key, { decide: g.to.decide, sites: g.to.sites || [], via: 'chat', instruction: g.said, threadId: m.thread_id, messageId: g.saidId || null, cardId: m.id, confirmFloor: !!confirmFloor })
  } catch (e) {
    await patch(m.id, { ...g, state: 'pending' }).catch(() => {})
    throw e
  }
  forget(config.tenantId)
  const [u] = await patch(m.id, { ...g, state: r.unchanged ? 'same' : 'applied', at: new Date().toISOString(), ...(r.change ? { changeId: r.change.id } : {}) })
  emit(user.id, 'message', u)
  return { message: u, change: r.change || null }
}

// 「관리자에게 부탁하기」 on a card a non-administrator got: the company's administrators get a notice with the person's words (no change).
// → {message, notified}. deps (tests): admins — the administrators' ids; notify — lib/notify.js notifyUser
export async function askAdmin(user, messageId, { admins = adminIds, notify = notifyUser } = {}) {
  const m = await cardOf(user.id, messageId)
  if (!m) throw fail(404, L('그 카드를 찾지 못했어요.', "Couldn't find that card."))
  const g = m.content.guardrail
  if (g.state !== 'not_admin') throw fail(409, L('이미 부탁했거나 부탁할 수 없는 카드예요.', 'Already asked, or not a card to ask from.'))
  const [claimed] = await patch(m.id, { ...g, state: 'asked', at: new Date().toISOString() }, 'not_admin')
  if (!claimed) throw fail(409, L('이미 부탁한 카드예요.', 'Already asked.'))
  const ids = (await admins()).filter((id) => String(id) !== String(user.id))
  const who = String(user.name || '').trim() || String(user.email || '').split('@')[0] || L('팀원', 'A teammate')
  for (const id of ids) {
    await notify(id, { type: 'policy', url: `/settings/policies?g=${encodeURIComponent(g.id || G.ID[g.key])}`,
      title: L(`가드레일 변경 부탁 — ${G.labelOf(g.key)}`, `Guardrail change asked — ${G.labelOf(g.key)}`),
      text: L(`${who}님이 「${G.labelOf(g.key)}」을(를) ${G.stateWords(g.to)}(으)로 바꿔 달라고 했어요: 「${cap(g.said, 300)}」`, `${who} asked for "${G.labelOf(g.key)}" to be ${G.stateWords(g.to)}: "${cap(g.said, 300)}"`),
    }).catch((e) => console.warn('[guardrail] notify', String(e.message || e).slice(0, 80)))
  }
  emit(user.id, 'message', claimed)
  return { message: claimed, notified: ids.length }
}
async function adminIds() {
  const rows = await q(`select u.id::text as id from users u where u.tenant_id=$1 and u.is_admin and not coalesce(u.is_agent, false)
    union select t.owner::text from tenants t where t.id=$1 and t.owner is not null`, [config.tenantId])
  return [...new Set(rows.map((r) => r.id).filter(Boolean))]
}

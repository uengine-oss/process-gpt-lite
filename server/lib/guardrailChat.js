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
// Cards are made only from the person's own typed words (ownWords), carry the company they were made in, and name only sites read as hosts.
import { q } from './supa.js'
import { config } from '../config.js'
import { L } from './lang.js'
import { addMessage, emitToRoom } from './store.js'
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

// The router's arguments → {key, decide, sites, dropped} — or null when they name no item or decision the guardrails have (dropped: what
// could not be read as a host name — offer makes no card then)
export function readArgs(args = {}) {
  const key = G.itemOf(String(args.item || '').trim())?.key || null
  const decide = DECISIONS.includes(String(args.decision || '').trim()) ? String(args.decision).trim() : null
  if (!key || !decide) return null
  const { sites, bad } = G.cleanSites(Array.isArray(args.sites) ? args.sites : args.sites ? [args.sites] : [])
  return { key, decide, sites, dropped: bad }
}

// Are these the person's own words, typed by them for this message — not composed by Lite (a teammate's words, a Home card, a handback),
// not a habit's, not the action of a habit offer they accepted (the turn then runs the habit's words)? Only those make a guardrail card —
// the card carries them as the instruction, and the evidence keeps them as said. A message run once more (again — 「① … 마저 끝내고 →
// ② …」 runs ② when ① is over) has no verdict of its own: it counts only when the message in the chat with those words is one Lite marked
// as the person's own typed words (againTyped — content.typed); the action of an accepted habit offer is no such message.
export function ownWords({ typed = '', text = '', composed = false, habitId = null, handback = null, accepted = false, again = false, againTyped = false } = {}) {
  const t = String(typed || '').trim()
  if (again && !againTyped) return false
  return !!t && t === String(text || '').trim() && !composed && !habitId && !handback && !accepted
}

// The card in the chat. said: the person's own words (lib/agent.js passes what they typed, never the words a turn ran with); own: whether
// they are (ownWords) — anything else makes no card, for an administrator or not. A site the model gave that is not a host name makes no
// card either (it would widen the change to every site): the person is asked to say the sites as addresses. deps (tests): admin —
// lib/team.js isAdmin; post — lib/store.js addMessage; standing — the items now; evidence — the change log is there. → the message
export async function offer(user, { threadId, said, saidId = null, args, own = true, tag = {} }, { admin = isAdmin, post = addMessage, standing = null, evidence = G.evidenceOn } = {}) {
  const words = cap(said)
  const read = readArgs(args)
  const say = (text, more = {}) => post(user.id, threadId, 'agent', 'text', { text, ...more, ...tag })
  if (!read) {
    return say(L('어느 가드레일을 어떻게 바꿀지 알아듣지 못했어요. 설정 › 정책·가드레일 › 브라우저 에이전트에서 항목을 골라 바꿀 수 있어요.',
      "I couldn't tell which guardrail to change, or how. You can pick the item in Settings › Policies & guardrails › Browser agent."))
  }
  const isAdm = await admin(user)
  if (!own) {
    return say(isAdm ? L('가드레일은 관리자가 직접 적은 말로만 바꿔요. 바꾸려면 원하는 것을 직접 적어 주세요.', 'Guardrails change only on words an administrator typed. Type what you want changed.')
      : L('가드레일은 회사 관리자만 바꿀 수 있어요. 바꿀 일이 있으면 관리자에게 알려 주세요.', 'Only a company administrator can change guardrails. If something should change, tell an administrator.'))
  }
  if (read.dropped.length) {
    return say(L(`「${read.dropped.join('」, 「')}」은(는) 사이트 주소로 읽지 못해 바꾸지 않았어요. 사이트는 studio.youtube.com 처럼 주소로 다시 말씀해 주세요.`,
      `"${read.dropped.join('", "')}" could not be read as a site address, so nothing was changed. Say the sites again as addresses, like studio.youtube.com.`))
  }
  const items = standing || await G.guardrailsOf(config.tenantId)
  const now = items.find((i) => i.key === read.key) || G.standing(G.itemOf(read.key), null)
  const from = { decide: now.decide, sites: now.sites || [] }
  const to = { decide: read.decide, sites: read.sites }
  // (the company the card was made in: it is settled only there — cardOf; by: whose words they are — only that person settles it, in a
  // room several people share too)
  const base = { said: words, saidId, key: read.key, id: G.ID[read.key], from, to, floor: G.belowFloor(read.key, read.decide), tenant: config.tenantId, by: String(user.id) }
  const line = cardLine({ key: read.key, from, to })
  if (!isAdm) {
    return say(L(`가드레일은 회사 관리자만 바꿀 수 있어요. 지금 「${G.labelOf(read.key)}」은(는) ${G.stateWords(from)}이에요. 관리자에게 부탁할 수 있어요.`,
      `Only a company administrator can change guardrails. "${G.labelOf(read.key)}" is ${G.stateWords(from)} now. You can ask an administrator.`), { guardrail: { ...base, state: 'not_admin' } })
  }
  if (!(await evidence())) return say(`${line}\n${G.NO_EVIDENCE()}`, { guardrail: { ...base, state: 'off' } })
  const same = from.decide === to.decide && from.sites.length === to.sites.length && from.sites.every((h) => to.sites.includes(h))
  if (same) return say(L(`「${G.labelOf(read.key)}」은(는) 이미 ${G.stateWords(from)}이에요.`, `"${G.labelOf(read.key)}" is ${G.stateWords(from)} already.`), { guardrail: { ...base, state: 'same' } })
  return say(line, { guardrail: { ...base, state: 'pending' } })
}

// the card, the person's own — made from their words (guardrail.by; a card from before that was written is its room's owner's), in a room
// they are still in (a project shared with them: lib/projectMembers.js projectFor) — made in this company. Anyone else's card, in another
// person's chat or another company, is never settled here: a member's words are never applied as the room owner's instruction
async function cardOf(userId, messageId) {
  const [m] = await q(`select m.*, t.user_id::text as room_owner from pro_messages m join pro_threads t on t.id = m.thread_id
    where m.id::text=$1 and jsonb_typeof(m.content->'guardrail') = 'object'`, [String(messageId)])
  if (!m || m.content.guardrail.tenant !== config.tenantId) return null
  const { room_owner: owner, ...card } = m
  if (String(card.content.guardrail.by || owner) !== String(userId)) return null
  if (owner !== String(userId) && !(await (await import('./projectMembers.js')).projectFor(userId, card.thread_id).catch(() => null))) return null
  return card
}
// a card as it is now, to everyone in its room (a project shared with others — lib/store.js)
const show = (userId, m) => emitToRoom(userId, m.thread_id, 'message', m).catch(() => emit(userId, 'message', m))
const patch = (id, g, from = null) => q(`update pro_messages set content = jsonb_set(content, '{guardrail}', $2::jsonb) where id=$1 ${from ? "and content->'guardrail'->>'state' = $3" : ''} returning *`,
  from ? [id, JSON.stringify(g), from] : [id, JSON.stringify(g)])
// (a write of the card's outcome that fails is tried again a couple of times — the change itself is already made and kept)
async function patchHard(id, g, { tries = 3, write = patch } = {}) {
  for (let i = 0; i < tries; i++) {
    try { const [u] = await write(id, g); if (u) return u } catch (e) { console.warn('[guardrail] card', String(e.message || e).slice(0, 80)) }
    await new Promise((r) => setTimeout(r, 200 * (i + 1)))
  }
  return null
}

// 「바꾸기」 · 「취소」 on the card → {message, change?} (throws: 404 no such card of theirs here, 403 not an administrator now, 409 answered
// already or a floor to confirm, 503 no change log). A card whose outcome could not be written after the change was made still says
// 「applying」 in the chat: the card then points to the settings, where the change shows. deps (tests): admin; set — setGuardrail; write —
// the card's write (patch)
export async function settle(user, messageId, choice, { confirmFloor = false } = {}, { admin = isAdmin, set = G.setGuardrail, write = patch } = {}) {
  const m = await cardOf(user.id, messageId)
  if (!m) throw fail(404, L('그 카드를 찾지 못했어요.', "Couldn't find that card."))
  const g = m.content.guardrail
  if (g.state !== 'pending') throw fail(409, L('이미 답한 카드예요.', 'This card was already answered.'), { message: m })
  if (choice === 'cancel') {
    const [u] = await write(m.id, { ...g, state: 'cancelled', at: new Date().toISOString() }, 'pending')
    if (!u) throw fail(409, L('이미 답한 카드예요.', 'This card was already answered.'))
    await show(user.id, u)
    return { message: u }
  }
  if (choice !== 'apply') throw fail(400, 'choice: apply | cancel')
  if (!(await admin(user))) throw fail(403, L('회사 관리자만 가드레일을 바꿀 수 있어요.', 'Only a company administrator can change guardrails.'))
  if (g.floor && !confirmFloor) throw fail(409, L(`「${G.labelOf(g.key)}」을(를) 묻지 않고 하게 하려면 한 번 더 확인해 주세요.`, `Confirm once more to let "${G.labelOf(g.key)}" go on without asking.`), { code: 'floor' })
  // (claimed first: two presses at once change it once)
  const [claimed] = await write(m.id, { ...g, state: 'applying' }, 'pending')
  if (!claimed) throw fail(409, L('이미 답한 카드예요.', 'This card was already answered.'))
  let r
  try {
    r = await set(user, g.key, { decide: g.to.decide, sites: g.to.sites || [], via: 'chat', instruction: g.said, threadId: m.thread_id, messageId: g.saidId || null, cardId: m.id, confirmFloor: !!confirmFloor })
  } catch (e) {
    await write(m.id, { ...g, state: 'pending' }).catch(() => {})
    throw e
  }
  forget(config.tenantId)
  const done = { ...g, state: r.unchanged ? 'same' : 'applied', at: new Date().toISOString(), ...(r.change ? { changeId: r.change.id } : {}) }
  const u = await patchHard(m.id, done, { write })
  if (!u) console.warn(`[guardrail] card ${String(m.id).slice(0, 8)}: changed (${r.change?.id || 'unchanged'}) but the card's outcome was not written — it still says applying`)
  const message = u || { ...claimed, content: { ...claimed.content, guardrail: done } }
  await show(user.id, message)
  return { message, change: r.change || null }
}

// 「관리자에게 부탁하기」 on a card a non-administrator got: the company's administrators get a notice with the person's words (no change).
// The card is claimed first (not_admin → asking: two presses at once tell the administrators once), then the notices go; once at least one
// administrator was told it says 「부탁했어요」 (asked), and when none could be told it goes back to not_admin, to be pressed again.
// → {message, notified}. deps (tests): admins — the administrators' ids; notify — lib/notify.js notifyUser
export async function askAdmin(user, messageId, { admins = adminIds, notify = notifyUser } = {}) {
  const m = await cardOf(user.id, messageId)
  if (!m) throw fail(404, L('그 카드를 찾지 못했어요.', "Couldn't find that card."))
  const g = m.content.guardrail
  if (g.state !== 'not_admin') throw fail(409, L('이미 부탁했거나 부탁할 수 없는 카드예요.', 'Already asked, or not a card to ask from.'))
  const [claimed] = await patch(m.id, { ...g, state: 'asking' }, 'not_admin')
  if (!claimed) throw fail(409, L('이미 부탁했거나 부탁하는 중이에요.', 'Already asked, or being asked.'))
  await show(user.id, claimed)
  const back = async (e) => {
    const [u] = await patch(m.id, g, 'asking').catch(() => [])
    if (u) await show(user.id, u)
    throw e
  }
  let ids
  try { ids = (await admins()).filter((id) => String(id) !== String(user.id)) } catch (e) { return back(e) }
  if (!ids.length) return back(fail(409, L('알릴 회사 관리자가 없어요.', 'There is no company administrator to tell.')))
  const who = String(user.name || '').trim() || String(user.email || '').split('@')[0] || L('팀원', 'A teammate')
  let told = 0
  for (const id of ids) {
    try {
      await notify(id, { type: 'policy', url: `/settings/policies?g=${encodeURIComponent(g.id || G.ID[g.key])}`,
        title: L(`가드레일 변경 부탁 — ${G.labelOf(g.key)}`, `Guardrail change asked — ${G.labelOf(g.key)}`),
        text: L(`${who}님이 「${G.labelOf(g.key)}」을(를) ${G.stateWords(g.to)}(으)로 바꿔 달라고 했어요: 「${cap(g.said, 300)}」`, `${who} asked for "${G.labelOf(g.key)}" to be ${G.stateWords(g.to)}: "${cap(g.said, 300)}"`),
      })
      told++
    } catch (e) { console.warn('[guardrail] notify', String(e.message || e).slice(0, 80)) }
  }
  if (!told) return back(fail(502, L('관리자에게 알리지 못했어요. 잠시 뒤 다시 눌러 주세요.', "Couldn't tell an administrator. Press it again in a moment.")))
  const [marked] = await patch(m.id, { ...g, state: 'asked', at: new Date().toISOString() }, 'asking')
  const message = marked || (await cardOf(user.id, messageId)) || claimed
  await show(user.id, message)
  return { message, notified: told }
}
async function adminIds() {
  const rows = await q(`select u.id::text as id from users u where u.tenant_id=$1 and u.is_admin and not coalesce(u.is_agent, false)
    union select t.owner::text from tenants t where t.id=$1 and t.owner is not null`, [config.tenantId])
  return [...new Set(rows.map((r) => r.id).filter(Boolean))]
}

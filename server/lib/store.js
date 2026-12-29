import { q } from './supa.js'
import { emit } from './bus.js'
import { L } from './lang.js'
import { audienceOf, recipients, memberView } from './projectAudience.js'
import { person } from './people.js'
import { privateSeenBy } from './privateStore.js'

export async function mainThread(userId) {
  const [t] = await q(`select * from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [userId])
  if (t) return t
  const [n] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat',$2) returning *`, [userId, L('채팅', 'Chat')])
  return n
}

export const getThread = async (userId, id) =>
  (await q('select * from pro_threads where id=$1 and user_id=$2', [id, userId]))[0]

// A room's new line goes to whoever acted; in a project shared with others (sql/077, lib/projectMembers.js) to its owner and every member who
// accepted too — the room is one 단톡방 (spec project-room 「프로젝트를 여럿이」). Any other room: to whoever acted, as always.
// (a room's own row — a 'thread' event — reaches a member without its internal ids: memberView)
// (a private card — someone's own mail attachment, a page their browser task printed: lib/privateStore.js — reaches its own person only)
// (what was asked and learned of a raised answer is its own person's: the others get the answer without it — ownBits)
async function fanout(userId, threadId, type, data) {
  const a = threadId ? await audienceOf(threadId).catch(() => null) : null
  if (a?.kind !== 'project') return emit(userId, type, data)
  const hidden = (id) => type === 'message' && data?.content?.private && !privateSeenBy(data.content, id)
  for (const id of recipients({ actor: userId, owner: a.owner, members: a.members })) if (!hidden(id)) emit(id, type, type === 'thread' && id !== a.owner ? memberView(data) : type === 'message' ? seenBy(ownBits(data, id), id) : data)
}
// (what an answer from the company data says of its asker's own rights — there is more they may see beyond the room — is for them alone: lib/companyData.js)
const seenBy = (m, id) => { const d = m?.content?.data; if (!d?.more || !d.asker || String(d.asker) === String(id)) return m; const { more, ...rest } = d; return { ...m, content: { ...m.content, data: rest } } }
export { fanout as emitToRoom }

// 배우기의 물음과 배운 방식의 이름 (change learn-from-raised-model): only for the person whose work it was (content.way.by, else content.raise.by)
const LEARN_BITS = ['learn', 'learned', 'way', 'wayNotice']
export function ownBits(m, viewerId) {
  if (!m?.content || !LEARN_BITS.some((k) => k in m.content) || String(m.content.way?.by || m.content.raise?.by || '') === String(viewerId)) return m
  return { ...m, content: Object.fromEntries(Object.entries(m.content).filter(([k]) => !LEARN_BITS.includes(k))) }
}

// who wrote a person's line in a project shared with others ({id, name} — the others' screens show their face and name on it). A line by
// anyone but the owner always carries it — a member's first line too, whatever this server last read of the room's members
async function byOf(userId, threadId, role, content) {
  if (role !== 'user' || !userId || content?.by) return null
  // (not caught: a line whose room could not be read is not written as anyone's)
  const a = await audienceOf(threadId)
  if (a?.kind !== 'project' || (!a.members?.length && String(userId) === String(a.owner))) return null
  const p = await person(userId).catch(() => null)
  return { id: String(userId), name: p?.name || '' }
}

// once(threadId): a line there may be only one of (a partial unique index on pro_messages — the 「프로젝트로 시작」 card of a set of files, a mail,
// a conversation: server/sql/087_offer_once.sql). It goes in with insert … on conflict do nothing, one statement on any server; when another
// caller's got in first, once(the room it would have gone to) reads that one, and that one is the answer (nothing written, nothing emitted).
// once() finding none (closed again meanwhile): the line is tried again — three rounds at most, then null.
export async function addMessage(userId, threadId, role, kind, content, { once = null } = {}) {
  // a line filed aside into a conversation of the main chat that now lives in a project (lib/conversationMove.js — a mail's line, a
  // follow-up's): it goes there, under its sub-topic, so the conversation stays in one place
  const aside = content?.context?.action === 'aside' && content.context.conversationId ? String(content.context.conversationId) : null
  if (aside) {
    const to = await import('./conversationMove.js').then((CM) => CM.redirectOf(userId, threadId, aside)).catch(() => null)
    if (to) { threadId = to; content = { ...content, conv: aside } }
  }
  const by = await byOf(userId, threadId, role, content)
  if (by) content = { ...content, by }
  for (let round = 0; ; round++) {
    const [m] = await q(
      `insert into pro_messages(thread_id,role,kind,content) values ($1,$2,$3,$4)${once ? ' on conflict do nothing' : ''} returning *`,
      [threadId, role, kind, content])
    if (m) {
      await q('update pro_threads set updated_at=now() where id=$1', [threadId])
      await fanout(userId, threadId, 'message', m)
      return m
    }
    const other = await once(threadId)
    if (other || round >= 2) return other || null
  }
}

export async function updateMessage(userId, id, content) {
  const [m] = await q(`update pro_messages set content=content || $2::jsonb where id=$1 returning *`, [id, JSON.stringify(content)])
  if (m) await fanout(userId, m.thread_id, 'message', m)
  return m
}

export async function setThreadStatus(userId, threadId, status) {
  const [t] = await q('update pro_threads set status=$2, updated_at=now() where id=$1 returning *', [threadId, status])
  if (t) await fanout(userId, t.id, 'thread', t)
}

// A room's lines for one person's screen (GET /api/threads/:id/messages): all but its plan rows (GET /api/threads/:id/note —
// lib/projectNote.js), and never someone else's private card — their own mail attachment, a page their browser task printed (lib/privateStore.js)
export async function roomRows(threadId, viewerId) {
  const rows = await q(`select * from pro_messages where thread_id=$1 and kind <> 'note' order by created_at`, [threadId])
  return rows.filter((m) => !m.content?.private || privateSeenBy(m.content, viewerId)).map((m) => seenBy(ownBits(m, viewerId), viewerId))
}

// Where a private card of this person's goes (their own mail attachment, a page their browser task printed — lib/privateStore.js): the room
// when it is theirs; a room someone else owns (a project shared with them — lib/projectMembers.js) never holds it, so their own main chat
export async function privateRoomOf(userId, threadId) {
  if (!threadId) return null
  const [t] = await q('select user_id::text as owner from pro_threads where id=$1', [threadId])
  if (t && String(t.owner) === String(userId)) return threadId
  return (await mainThread(userId)).id
}

// (a project's plan rows are not the room's conversation: they never take a place in its windows — lib/projectNote.js)
export async function history(threadId, limit = 30) {
  const rows = await q(
    `select id, role, kind, content from pro_messages where thread_id=$1 and kind <> 'note' order by created_at desc limit $2`, [threadId, limit])
  return rows.reverse()
}

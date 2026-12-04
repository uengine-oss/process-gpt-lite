// A project shared by several people (2026-12-04 녹화 — 사용자: 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 「이 자체가
// 하나의 단톡방이지」; spec openspec/specs/project-room 「프로젝트를 여럿이」, design docs/project-members/design.md, table sql/077).
// The owner of a project is its pro_threads.user_id, as always. Anyone the owner — or a member who accepted — invites gets a row
// (pro_project_members, 'invited') and a notice on Home with 「수락」 · 「거절」; accepted, the project is theirs to read and talk in: its
// messages, its sub-topics, its plan (read only — the plan stays the owner's to edit), and their own turns there run as themselves (their
// tools, their Google account, their session) in the room's shared AI conversation (lib/agent.js takes the room through turnThread).
//   projectFor(userId, threadId) → the room for the owner (the row as it is) or an accepted member of a project ({...row, member: true}),
//                                  else null. Any other room (the chat, a project of someone who never invited them) stays the owner's only.
//   accessOf(thread, userId, state) → {mine, member} or null — the same rule without a database (server/test/projectMembers.test.js)
//   membersOf(thread) · memberProjects(userId) · invite · answer · leave · remove — the routes' (routes/projectMembers.js)
//   inviteByWords — the router tool invite_to_project (lib/agent.js): names resolved on the team list, never guessed
//   membersNote(thread) — who is in the room, for the agent's context (so it can address them and notify_member them)
// Folders: accepting an invitation the owner sent gives the member 'editor' on the shared folder the project works in (pro_thread_folders
// mode 'project') — only when the owner holds at least that there themselves, and unless the member already had as much; an invitation a
// member sent gives no folder role. Leaving (or being taken out) takes back only what accepting gave, and only while it is still as given
// (folder_grants — grantFor · revokeFor; sql/077's trigger drops the record when the role is changed anywhere else meanwhile). The grant
// and its record are written in one transaction.
// States: invited → accepted | declined; accepted → left (they left) | removed (the owner took them out, or they are off the team). Only
// the owner invites a removed person again. An invitation a member sent is void once that member is no longer in the project (410).
// Without the table (sql/077 not run yet) nobody is a member: every room is its owner's alone as before, the members list is empty, and
// an invite is refused with 503 code not_ready (looked for again a minute later — lib/projectAudience.js).
import { config } from '../config.js'
import { q, pool } from './supa.js'
import { emit } from './bus.js'
import { L, langOf, withLang } from './lang.js'
import { people, person } from './people.js'
import { addMessage } from './store.js'
import * as PA from './projectAudience.js'

export const STATES = ['invited', 'accepted', 'declined', 'left', 'removed']
// people one invite may name at once
export const PER_REQUEST = 20
// a folder role ranks as lib/folders/service.js RANK (kept here so the rule below needs no database)
const RANK = { viewer: 1, runner: 2, editor: 3, owner: 4 }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const T = () => config.tenantId
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
// (one answer for a project that is not there and one this person is not in: the same 404, the same words)
export const notFound = () => fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))

export const notReady = () => fail(503, L('프로젝트에 사람을 초대하는 기능은 아직 준비 중이에요. 관리자에게 알려 주세요.',
  'Inviting people into a project is not ready yet. Tell your administrator.'), 'not_ready')

// ---------- rules without a database ----------
// who may open a room: its owner (any room), an accepted member (a project only) — {mine, member} or null
export function accessOf(thread, userId, state = null) {
  if (!thread || !userId) return null
  if (String(thread.user_id) === String(userId)) return { mine: true, member: false }
  if (thread.kind !== 'project') return null
  return state === 'accepted' ? { mine: false, member: true } : null
}

// the people named by words (names or e-mails, as said) on the team list → { found: [person], ambiguous: [{said, candidates}], none: [said] }
// e-mail exactly, else the name exactly, else a name that contains the words or that the words contain (two letters at least) — one
// person each; several who fit are named back, never guessed (as lib/team.js findMembers)
export function resolvePeople(said = [], team = []) {
  const out = { found: [], ambiguous: [], none: [] }
  const seen = new Set()
  for (const raw of (Array.isArray(said) ? said : [said]).map((s) => String(s || '').trim()).filter(Boolean)) {
    const s = raw.replace(/\s*(님|씨)$/u, '').trim()
    let hits
    if (s.includes('@')) hits = team.filter((m) => String(m.email || '').toLowerCase() === s.toLowerCase())
    else {
      hits = team.filter((m) => m.name === s)
      if (!hits.length) {
        const part = (n) => !!n && n.length >= 2 && s.length >= 2 && (n.includes(s) || s.includes(n))
        hits = team.filter((m) => part(m.name))
      }
    }
    if (hits.length === 1) { if (!seen.has(String(hits[0].id))) { seen.add(String(hits[0].id)); out.found.push(hits[0]) } }
    else if (hits.length > 1) out.ambiguous.push({ said: raw, candidates: hits })
    else out.none.push(raw)
  }
  return out
}

// the folder role accepting gives: editor — never more than the owner holds there (none when the owner holds less than editor), and
// nothing when the member already holds as much → {grant, before, role}
export function grantFor(current, ownerRole) {
  if (Math.min(RANK[ownerRole] || 0, RANK.editor) < RANK.editor) return { grant: false }
  if (current && (RANK[current] || 0) >= RANK.editor) return { grant: false }
  return { grant: true, before: current || null, role: 'editor' }
}
// does accepting this invitation give folder roles? only when the project's owner sent it (an invitation a member sent gives none)
export const grantsFolders = (row, thread) => !!row?.invited_by && !!thread?.user_id && String(row.invited_by) === String(thread.user_id)
// leaving: what to do with the role accepting gave — 'restore' (back to what it was), 'delete' (they had none), 'keep' (it is not as given
// any more — changed or given again since: not ours to take back)
export function revokeFor(grant, current) {
  if (!grant || current !== (grant.role || 'editor')) return 'keep'
  return grant.before ? 'restore' : 'delete'
}
// what a member's screen gets of a project row: not the agent's conversation or other internal ids (the owner's own rows keep them)
export { memberView } from './projectAudience.js'

// ---------- the table, or its absence ----------
// a query that must reach the table (an invite, an answer): without it → 503 not_ready
async function must(sql, params) {
  if (PA.tableMissing()) throw notReady()
  try {
    const r = await q(sql, params)
    PA.noteFound()
    return r
  } catch (e) {
    if (PA.noteMissing(e)) throw notReady()
    throw e
  }
}
// a read: without the table, nobody is a member
async function read(sql, params, fallback = []) {
  if (PA.tableMissing()) return fallback
  try {
    const r = await q(sql, params)
    PA.noteFound()
    return r
  } catch (e) {
    if (PA.noteMissing(e)) return fallback
    throw e
  }
}
export const ready = () => !PA.tableMissing()
// one transaction (an accept with its folder grant, a leave with its revoke); pgl.project_grant tells sql/077's trigger these folder role
// changes are the invitation's own. → fn's answer; without the table → 503 not_ready
async function tx(fn) {
  if (PA.tableMissing()) throw notReady()
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query(`select set_config('pgl.project_grant', 'on', true)`)
    const r = await fn((sql, params) => c.query(sql, params).then((x) => x.rows))
    await c.query('commit')
    PA.noteFound()
    return r
  } catch (e) {
    await c.query('rollback').catch(() => {})
    if (PA.noteMissing(e)) throw notReady()
    throw e
  } finally { c.release() }
}

export async function stateOf(threadId, userId) {
  const [r] = await read('select state from pro_project_members where thread_id=$1 and user_id=$2', [threadId, userId])
  return r?.state || null
}

// ---------- who may open a room ----------
// still on the team (lib/team/access.js — someone an administrator took off the team is not let back in by the room). A failed check
// throws: the caller lets nobody in on it and takes nothing away (teamNow)
const onTeam = async (userId) => (await import('./team/access.js')).isMember(String(userId))
// → true | false | null (not known just now)
const teamNow = (userId) => onTeam(userId).catch((e) => { console.warn('[project-members] team check', e.message); return null })
export async function projectFor(userId, threadId) {
  if (!userId || !UUID.test(String(threadId || ''))) return null
  const [t] = await q('select * from pro_threads where id=$1', [threadId])
  if (!t) return null
  if (String(t.user_id) === String(userId)) return t
  if (t.kind !== 'project') return null
  const a = accessOf(t, userId, await stateOf(t.id, userId))
  if (!a?.member) return null
  // (off the team since: out of the room — and what accepting gave them in the folder goes back; not known just now: not let in this time)
  const team = await teamNow(userId)
  if (team === null) return null
  if (!team) { await offTeam(t, userId).catch((e) => console.warn('[project-members] off the team', e.message)); return null }
  return { ...t, member: true }
}
// the room a turn runs in (lib/agent.js — in place of lib/store.js getThread): the owner's as before, a project's for its members too
export const turnThread = (userId, threadId) => projectFor(userId, threadId)

// a conversation of the project room this person is in as a member — the project's own one or one of its sub-topics — asked from that very
// room (threadId: the project). Never from another room: a chat of theirs does not take a project's conversation (lib/ownConversations.js)
export async function memberConversation(userId, conv, threadId) {
  const id = String(conv || '')
  if (!userId || !id || id.length > 200 || !threadId || PA.tableMissing()) return null
  const t = await projectFor(userId, threadId)
  if (!t?.member) return null
  const PT = await import('./projectTopics.js')
  return (await PT.isTopic(userId, t, id).catch(() => false)) ? { kind: 'conversation' } : null
}

// ---------- reading ----------
// the owner and the people invited or in → { owner: {id, name, email}, members: [{id, name, email, state, invitedBy, invitedAt}] }
export async function membersOf(thread) {
  const rows = await read(`select user_id::text as id, state, invited_by::text as invited_by, invited_at, answered_at from pro_project_members
    where thread_id=$1 and state in ('invited', 'accepted') order by invited_at`, [thread.id])
  const by = await people([thread.user_id, ...rows.map((r) => r.id)])
  const face = (id) => { const p = by.get(String(id)); return { id: String(id), name: p?.name || '', email: p?.email || null } }
  return {
    owner: face(thread.user_id),
    members: rows.map((r) => ({ ...face(r.id), state: r.state, invitedBy: r.invited_by, invitedAt: r.invited_at })),
  }
}

// the projects a person is a member of (not theirs): the rows as the project list shows them (without the internal ids — memberView), with
// whose they are. Someone off the team since has none (and is taken out of each)
export async function memberProjects(userId) {
  const rows = await read(`select t.* from pro_project_members pm join pro_threads t on t.id = pm.thread_id
    where pm.user_id=$1 and pm.state='accepted' and t.kind='project' order by t.updated_at desc`, [userId])
  if (!rows.length) return []
  const team = await teamNow(userId)
  if (team === null) return []
  if (!team) {
    for (const t of rows) await offTeam(t, userId).catch((e) => console.warn('[project-members] off the team', e.message))
    return []
  }
  const by = await people(rows.map((r) => r.user_id))
  return rows.map((r) => ({ ...PA.memberView(r), member: true, owner: { id: String(r.user_id), name: by.get(String(r.user_id))?.name || '' } }))
}

// the people a room's news goes to: owner and accepted members
async function tellRoom(threadId, type, data, extra = []) {
  PA.forgetAudience(threadId)
  const a = await PA.audienceOf(threadId).catch(() => null)
  for (const id of PA.recipients({ owner: a?.owner, members: [...(a?.members || []), ...extra] })) emit(id, type, data)
}
// a line in the room that says who came or went (not anyone's words: a divider, which no agent history reads)
const roomLine = (actorId, threadId, text, members) => addMessage(actorId, threadId, 'system', 'divider', { text, members }).catch((e) => console.warn('[project-members] line', e.message))

// ---------- inviting ----------
export const inviteUrl = (threadId) => `/pro/project/${threadId}/invite`
export function parseInviteUrl(url) {
  const m = /^\/pro\/project\/([0-9a-f-]{36})\/invite$/i.exec(String(url || ''))
  return m ? m[1] : null
}

// me invites these teammates (ids) into the project → { invited: [{id, name}], already: [{id, name, state}] }
// (already: in it or invited already; 'removed' — the owner took them out, and only the owner invites them again)
export async function invite(me, threadId, userIds) {
  const t = await projectFor(me.id, threadId)
  if (!t || t.kind !== 'project') throw notFound()
  if (PA.tableMissing()) throw notReady()
  const mine = !t.member
  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).map((x) => String(x || '')).filter((x) => UUID.test(x)))]
    .filter((x) => x !== String(me.id) && x !== String(t.user_id))
  if (!ids.length) throw fail(400, L('초대할 사람을 골라 주세요.', 'Pick the people to invite.'))
  if (ids.length > PER_REQUEST) throw fail(400, L(`한 번에 ${PER_REQUEST}명까지 초대할 수 있어요.`, `Up to ${PER_REQUEST} people at a time.`))
  const { notOnTeam } = await import('./team/access.js')
  if ((await notOnTeam(ids)).length) throw fail(403, L('같은 회사 팀원만 초대할 수 있어요.', 'Only teammates of this company can be invited.'))
  // (a row already 'invited' or 'accepted' stays as it is; one that declined or left is invited again — one the owner took out, only by
  // the owner)
  const rows = await must(`insert into pro_project_members(thread_id, user_id, state, invited_by) select $1, x::uuid, 'invited', $3 from unnest($2::text[]) x
    on conflict (thread_id, user_id) do update set state='invited', invited_by=excluded.invited_by, invited_at=now(), answered_at=null, folder_grants='[]'::jsonb
      where pro_project_members.state in ('declined', 'left') or ($4 and pro_project_members.state = 'removed')
    returning user_id::text as id`, [t.id, ids, me.id, mine])
  const fresh = new Set(rows.map((r) => r.id))
  const states = await read('select user_id::text as id, state from pro_project_members where thread_id=$1 and user_id = any($2::uuid[])', [t.id, ids])
  const by = await people([me.id, ...ids])
  const nameOf = (id) => by.get(String(id))?.name || ''
  const from = nameOf(me.id) || me.name || ''
  const title = String(t.title || '').slice(0, 60)
  for (const id of fresh) {
    const lang = await langOf(id).catch(() => 'ko')
    await withLang(lang, () => q(`insert into notifications(id,user_id,title,type,description,url,from_user_id,tenant_id)
      values (gen_random_uuid(),$1,$2,'project_invite',$3,$4,$5,$6)`, [id,
      L(`${from} 님이 프로젝트 「${title}」에 초대했어요`, `${from} invited you to the project "${title}"`),
      L('수락하면 이 프로젝트의 대화방에 함께해요 — 지난 대화 · 산출물도 함께 보이고, 같은 AI 에게 일을 맡겨요.',
        "Accept to join this project's room — you see its earlier conversation and outputs too, and give work to the same AI."),
      inviteUrl(t.id), me.email || null, T()])).catch((e) => console.warn('[project-members] notice', e.message))
    emit(id, 'notifications', {})
  }
  const invited = [...fresh].map((id) => ({ id, name: nameOf(id) }))
  if (invited.length) {
    await roomLine(me.id, t.id, L(`${from} 님이 ${invited.map((p) => `${p.name} 님`).join(', ')}을 초대했어요 · 수락하면 함께해요`,
      `${from} invited ${invited.map((p) => p.name).join(', ')} · they join once they accept`), { event: 'invited', by: String(me.id), ids: [...fresh] })
    await tellRoom(t.id, 'project.members', { threadId: String(t.id) })
  }
  const already = states.filter((s) => !fresh.has(s.id)).map((s) => ({ id: s.id, name: nameOf(s.id), state: s.state }))
  return { invited, already }
}

// the invitee's answer: 'accept' | 'decline' → { project } (the row as their list shows it) | { declined: true }
// An invitation a member sent is void once that member is not in the project any more (410 — the card goes). Accepting, the state and the
// folder role it gives (an invitation the owner sent — grantsFolders) are one transaction.
export async function answer(me, threadId, choice) {
  if (!['accept', 'decline'].includes(choice)) throw fail(400, 'choice: accept | decline')
  if (!UUID.test(String(threadId || ''))) throw fail(404, L('초대를 찾지 못했어요.', "This invitation couldn't be found."))
  const [row] = await must('select state, invited_by::text as invited_by from pro_project_members where thread_id=$1 and user_id=$2', [threadId, me.id])
  const [t] = await q(`select * from pro_threads where id=$1 and kind='project'`, [threadId])
  if (!row || !t) throw fail(404, L('초대를 찾지 못했어요.', "This invitation couldn't be found."))
  if (row.state !== 'invited') throw fail(409, row.state === 'accepted' ? L('이미 함께하고 있는 프로젝트예요.', 'You are already in this project.') : L('이미 답한 초대예요.', 'This invitation was already answered.'), row.state)
  // (only someone still on the team joins — lib/team/access.js)
  if (choice === 'accept' && !(await onTeam(me.id))) throw fail(403, L('팀원만 프로젝트에 함께할 수 있어요.', 'Only teammates can join a project.'), 'off_team')
  // who sent the invitation, and whether it still holds, is read again under the row's lock in the transaction that answers it: the
  // folder role goes with the invitation this answer changes, not with one read a moment before
  const done = await tx(async (tq) => {
    const [cur] = await tq(`select state, invited_by::text as invited_by from pro_project_members where thread_id=$1 and user_id=$2 for update`, [threadId, me.id])
    if (cur?.state !== 'invited') return null
    if (choice === 'accept' && !(await inviterStillIn(cur, t))) {
      await tq(`delete from pro_project_members where thread_id=$1 and user_id=$2 and state='invited'`, [threadId, me.id])
      return { void: true }
    }
    const [d] = await tq(`update pro_project_members set state=$3, answered_at=now() where thread_id=$1 and user_id=$2 and state='invited' returning state`,
      [threadId, me.id, choice === 'accept' ? 'accepted' : 'declined'])
    if (d && choice === 'accept' && grantsFolders(cur, t)) await grantFolders(tq, t, me.id)
    return d
  })
  if (done?.void) {
    await q('update notifications set is_checked=true where tenant_id=$1 and url=$2 and user_id=$3', [T(), inviteUrl(threadId), String(me.id)]).catch(() => {})
    emit(me.id, 'notifications', {})
    PA.forgetAudience(threadId)
    throw fail(410, L('초대한 사람이 이 프로젝트에서 빠져서 이 초대는 더 쓸 수 없어요. 함께하려면 프로젝트 주인에게 다시 초대해 달라고 해 주세요.',
      'The person who invited you is no longer in this project, so this invitation no longer works. Ask the project owner to invite you again.'), 'void')
  }
  if (!done) throw fail(409, L('이미 답한 초대예요.', 'This invitation was already answered.'))
  PA.forgetAudience(t.id)
  await q('update notifications set is_checked=true where tenant_id=$1 and url=$2 and user_id=$3', [T(), inviteUrl(threadId), String(me.id)]).catch(() => {})
  emit(me.id, 'notifications', {})
  const name = (await person(me.id).catch(() => null))?.name || me.name || ''
  const title = String(t.title || '').slice(0, 60)
  if (choice === 'decline') {
    // the owner hears it in a line on Home (in their language)
    const { notifyUser } = await import('./notify.js')
    const lang = await langOf(t.user_id).catch(() => 'ko')
    await withLang(lang, () => notifyUser(String(t.user_id), { type: 'project_member', title: L(`${name} 님이 프로젝트 「${title}」 초대를 거절했어요`, `${name} declined the invitation to the project "${title}"`),
      text: '', url: `/projects/${t.id}` })).catch((e) => console.warn('[project-members] decline notice', e.message))
    await tellRoom(t.id, 'project.members', { threadId: String(t.id) })
    return { declined: true }
  }
  await roomLine(me.id, t.id, L(`${name} 님이 참여했어요`, `${name} joined`), { event: 'joined', id: String(me.id) })
  await tellRoom(t.id, 'project.members', { threadId: String(t.id) })
  const owner = (await person(t.user_id).catch(() => null))?.name || ''
  const row2 = { ...PA.memberView(t), member: true, owner: { id: String(t.user_id), name: owner } }
  const { withFolders } = await import('./folders/threadFolders.js')
  const [shown] = await withFolders([row2]).catch(() => [row2])
  return { project: shown }
}
// the one who sent an invitation is still in the project: its owner, or a member who accepted and is still on the team (a failed team
// check throws: the answer's transaction is rolled back and nothing changes)
async function inviterStillIn(row, thread) {
  if (!row?.invited_by) return false
  if (String(row.invited_by) === String(thread.user_id)) return true
  return (await stateOf(thread.id, row.invited_by)) === 'accepted' && (await onTeam(row.invited_by))
}

// a member leaves (themselves — an invitation not answered yet, too), or the owner takes someone out ('removed': only the owner invites
// them again). Anyone else — not in the project — gets the same 404 as for a project that is not there.
export async function leave(me, threadId) {
  return out(me, threadId, String(me.id))
}
export async function remove(me, threadId, userId) {
  if (String(userId) === String(me.id)) return leave(me, threadId)
  return out(me, threadId, String(userId))
}
async function out(me, threadId, who) {
  if (!UUID.test(String(threadId || '')) || !UUID.test(who)) throw notFound()
  const self = who === String(me.id)
  let t = await projectFor(me.id, threadId)
  if (!t && self && (await stateOf(threadId, me.id)) === 'invited') [t] = await q(`select * from pro_threads where id=$1 and kind='project'`, [threadId])
  if (!t || t.kind !== 'project') throw notFound()
  if (self && String(t.user_id) === who) throw fail(400, L('프로젝트 주인은 나갈 수 없어요.', "The project's owner can't leave it."))
  if (!self && String(t.user_id) !== String(me.id)) throw fail(403, L('다른 사람은 프로젝트 주인만 뺄 수 있어요.', 'Only the project owner can take someone else out.'))
  const row = await tx(async (tq) => {
    const [r] = await tq(`update pro_project_members p set state=$3, answered_at=now(), folder_grants='[]'::jsonb
      from (select state as was, folder_grants as grants from pro_project_members where thread_id=$1 and user_id=$2 for update) o
      where p.thread_id=$1 and p.user_id=$2 and p.state in ('invited', 'accepted')
      returning o.was, o.grants`, [threadId, who, self ? 'left' : 'removed'])
    if (r) await revokeFolders(tq, r.grants, who)
    return r
  })
  if (!row) throw fail(404, L('이 프로젝트에 함께하는 사람이 아니에요.', 'They are not in this project.'))
  // (an invite not answered yet goes off their Home)
  await q('update notifications set is_checked=true where tenant_id=$1 and url=$2 and user_id=$3', [T(), inviteUrl(threadId), who]).catch(() => {})
  emit(who, 'notifications', {})
  PA.forgetAudience(threadId)
  const by = await people([who, me.id])
  const name = by.get(who)?.name || ''
  if (row.was === 'accepted') {
    await roomLine(me.id, threadId, self ? L(`${name} 님이 나갔어요`, `${name} left`) : L(`${by.get(String(me.id))?.name || ''} 님이 ${name} 님을 프로젝트에서 뺐어요`, `${by.get(String(me.id))?.name || ''} took ${name} out of the project`),
      { event: self ? 'left' : 'removed', id: who })
  }
  await tellRoom(threadId, 'project.members', { threadId: String(threadId) }, [])
  // (the one who left hears it too: their list drops the project)
  emit(who, 'project.members', { threadId: String(threadId), gone: true })
  return { ok: true, state: self ? 'left' : 'removed' }
}
// someone taken off the team (lib/team/access.js) is out of the projects they were in: 'removed', and the folder role accepting gave goes back
async function offTeam(thread, userId) {
  const row = await tx(async (tq) => {
    const [r] = await tq(`update pro_project_members p set state='removed', answered_at=now(), folder_grants='[]'::jsonb
      from (select folder_grants as grants from pro_project_members where thread_id=$1 and user_id=$2 for update) o
      where p.thread_id=$1 and p.user_id=$2 and p.state='accepted' returning o.grants`, [thread.id, userId])
    if (r) await revokeFolders(tq, r.grants, userId)
    return r
  })
  if (!row) return
  PA.forgetAudience(thread.id)
  const name = (await person(userId).catch(() => null))?.name || ''
  await roomLine(String(thread.user_id), thread.id, L(`${name} 님은 팀에서 빠져서 이 프로젝트에서도 빠졌어요`, `${name} is no longer on the team, so they are out of this project too`), { event: 'removed', id: String(userId), why: 'team' })
  await tellRoom(thread.id, 'project.members', { threadId: String(thread.id) })
  emit(String(userId), 'project.members', { threadId: String(thread.id), gone: true })
}
// Someone an administrator takes off the team (lib/team.js removeMember): out of every project they were in at once — not when they next
// open one — with what accepting gave them in a folder taken back, and an invitation still open to them is void ('removed': only a
// project's owner invites them again). → how many projects they were taken out of
export async function leaveTeam(userId) {
  if (!userId || PA.tableMissing()) return 0
  const rows = await read(`select pm.state as member_state, t.* from pro_project_members pm join pro_threads t on t.id = pm.thread_id
    where pm.user_id=$1 and pm.state in ('accepted', 'invited')`, [String(userId)])
  let n = 0
  for (const r of rows) {
    const { member_state: state, ...t } = r
    if (state === 'accepted') { await offTeam(t, userId).catch((e) => console.warn('[project-members] off the team', e.message)); n++; continue }
    await q(`update pro_project_members set state='removed', answered_at=now() where thread_id=$1 and user_id=$2 and state='invited'`, [t.id, String(userId)])
      .catch((e) => console.warn('[project-members] off the team', e.message))
    await q('update notifications set is_checked=true where tenant_id=$1 and url=$2 and user_id=$3', [T(), inviteUrl(t.id), String(userId)]).catch(() => {})
    await tellRoom(t.id, 'project.members', { threadId: String(t.id) })
  }
  return n
}

// the people of these projects other than their owner — accepted, or invited (they see the room's past once they accept) → Map threadId →
// [{id, name, state}] (lib/conversationMove.js: who will see a conversation moved there)
export async function roomPeople(threadIds = []) {
  const ids = [...new Set((threadIds || []).map(String).filter((x) => UUID.test(x)))]
  if (!ids.length) return new Map()
  const rows = await read(`select thread_id::text as t, user_id::text as id, state from pro_project_members
    where thread_id = any($1::uuid[]) and state in ('accepted', 'invited')`, [ids])
  const by = rows.length ? await people(rows.map((r) => r.id)) : new Map()
  const out = new Map()
  for (const r of rows) {
    const p = by.get(String(r.id))
    out.set(r.t, [...(out.get(r.t) || []), { id: r.id, name: p?.name || p?.email || '', state: r.state }])
  }
  return out
}

// ---------- folders ----------
// (inside the accept's or the leave's transaction — tq; the row is locked while it is read and written)
const directRole = async (tq, folderId, userId) =>
  (await tq(`select role from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2 for update`, [folderId, String(userId)]))[0]?.role || null
// accepting an invitation the owner sent: editor on the project's shared folder — at most the owner's own role there — recorded (folder_grants)
// so that leaving takes back only that
async function grantFolders(tq, thread, userId) {
  const { linkOf } = await import('./folders/threadFolders.js')
  const link = await linkOf(thread.id)
  if (link?.mode !== 'project') return []
  const S = await import('./folders/service.js')
  const folder = await S.folderById(link.folder_id)
  if (!folder) return []
  const g = grantFor(await directRole(tq, folder.id, userId), await S.roleOf(folder, { id: thread.user_id }))
  if (!g.grant) return []
  // (the same row folders/service.js setMember writes, here in the accept's transaction)
  await tq(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,$3,$4)
           on conflict (folder_id, principal_type, principal_id) do update set role=$3`, [folder.id, String(userId), g.role, thread.user_id])
  const grants = [{ folder_id: String(folder.id), before: g.before, role: g.role }]
  await tq(`update pro_project_members set folder_grants = $3::jsonb where thread_id=$1 and user_id=$2`, [thread.id, userId, JSON.stringify(grants)])
  return grants
}
// leaving: each recorded grant back — only while the role is still the one it gave (revokeFor)
async function revokeFolders(tq, grants, userId) {
  for (const g of Array.isArray(grants) ? grants : []) {
    if (!g?.folder_id) continue
    const act = revokeFor(g, await directRole(tq, g.folder_id, userId))
    if (act === 'restore') await tq(`update pro_folder_members set role=$3 where folder_id=$1 and principal_type='user' and principal_id=$2`, [g.folder_id, String(userId), g.before])
    else if (act === 'delete') await tq(`delete from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2`, [g.folder_id, String(userId)])
  }
}

// ---------- the router tool (lib/agent.js invite_to_project) ----------
// people: names or e-mails as said; project: a project's name as said ('' — this project); own: the person typed this request themselves
// (lib/guardrailChat.js ownWords) — an invite goes out only then; tag: where the answer is filed (the acknowledgement's)
export async function inviteByWords(user, { threadId, people: said = [], project = '', own = true, tag = {} }) {
  const say = (text, more = {}) => addMessage(user.id, threadId, 'agent', 'text', { text, ...more, ...tag })
  if (!own) return say(L('초대는 직접 적어 주신 요청에서만 보내요. 「○○님을 이 프로젝트에 초대해 줘」처럼 적거나, 프로젝트 위의 「초대」를 눌러 주세요.',
    'Invitations go out only on a request you typed yourself. Type «invite ○○ to this project», or press 「Invite」 above the project.'))
  if (PA.tableMissing()) return say(notReady().message)
  // the project: the one named (among the person's own and the ones they are in), else this room when it is a project
  const target = await targetProject(user, threadId, String(project || '').trim())
  if (target?.ask) return say(target.ask)
  const names = (Array.isArray(said) ? said : [said]).map((s) => String(s || '').trim()).filter(Boolean)
  if (!names.length) return say(L('누구를 초대할지 이름이나 이메일로 알려 주세요.', 'Tell me who to invite, by name or e-mail.'))
  const { listTeam, candidateList } = await import('./team.js')
  const team = (await listTeam()).filter((m) => String(m.id) !== String(user.id) && String(m.id) !== String(target.user_id))
  const r = resolvePeople(names, team)
  if (r.ambiguous.length) {
    return say(r.ambiguous.map((a) => L(`'${a.said}' 에 맞는 팀원이 여럿이에요: ${candidateList(a.candidates)}.`, `Several teammates match '${a.said}': ${candidateList(a.candidates)}.`)).join('\n')
      + L(' 누구인지 전체 이름이나 이메일로 다시 말씀해 주세요. 아직 아무도 초대하지 않았어요.', ' Say which one by full name or e-mail. No one is invited yet.'))
  }
  if (r.none.length) {
    return say(L(`${r.none.map((s) => `'${s}'`).join(', ')} 팀원을 찾지 못했어요. 같은 회사 팀원만 초대할 수 있어요 — 설정 › 팀·역할에서 확인해 주세요. 아직 아무도 초대하지 않았어요.`,
      `I couldn't find ${r.none.map((s) => `'${s}'`).join(', ')} on the team. Only teammates can be invited — check Settings › Team & roles. No one is invited yet.`))
  }
  try {
    const res = await invite(user, target.id, r.found.map((p) => p.id))
    const here = String(target.id) === String(threadId) ? '' : L(` (프로젝트 「${String(target.title || '').slice(0, 40)}」)`, ` (project "${String(target.title || '').slice(0, 40)}")`)
    const lines = []
    if (res.invited.length) lines.push(L(`${res.invited.map((p) => `${p.name} 님`).join(', ')}께 초대를 보냈어요${here} · 수락하면 이 프로젝트에 함께해요`, `Invited ${res.invited.map((p) => p.name).join(', ')}${here} · they join this project once they accept`))
    const inAlready = res.already.filter((p) => p.state === 'accepted')
    const waiting = res.already.filter((p) => p.state === 'invited')
    if (inAlready.length) lines.push(L(`${inAlready.map((p) => `${p.name} 님`).join(', ')}은 이미 함께하고 있어요`, `${inAlready.map((p) => p.name).join(', ')} already in this project`))
    if (waiting.length) lines.push(L(`${waiting.map((p) => `${p.name} 님`).join(', ')}은 초대를 받고 아직 수락 전이에요`, `${waiting.map((p) => p.name).join(', ')} invited already, not accepted yet`))
    const removed = res.already.filter((p) => p.state === 'removed')
    if (removed.length) lines.push(L(`${removed.map((p) => `${p.name} 님`).join(', ')}은 프로젝트 주인만 다시 초대할 수 있어요`, `Only the project owner can invite ${removed.map((p) => p.name).join(', ')} again`))
    return addMessage(user.id, threadId, 'agent', 'chip', { icon: 'send', text: lines.join(' · '), projectInvite: { threadId: String(target.id), ids: res.invited.map((p) => p.id) }, ...tag })
  } catch (e) {
    if (!e.status || (e.status >= 500 && e.code !== 'not_ready')) console.warn('[project-members] invite by words', e.message)
    return say(e.status ? e.message : L('초대를 보내지 못했어요. 프로젝트 위의 「초대」로 다시 해 주세요.', "I couldn't send the invitation. Try again with 「Invite」 above the project."))
  }
}
async function targetProject(user, threadId, name) {
  const here = await projectFor(user.id, threadId).catch(() => null)
  if (!name) {
    if (here?.kind === 'project') return here
    return { ask: L('어느 프로젝트에 초대할지 프로젝트 이름으로 알려 주세요. 프로젝트 안에서 말하면 그 프로젝트에 초대해요.', 'Tell me which project to invite them to, by its name — said inside a project, it is that project.') }
  }
  const own = await q(`select * from pro_threads where user_id=$1 and kind='project' order by updated_at desc limit 200`, [user.id])
  const all = [...own, ...(await memberProjects(user.id))]
  const s = name.replace(/\s*프로젝트$/u, '').trim()
  let hits = all.filter((p) => String(p.title || '').trim() === name || String(p.title || '').trim() === s)
  if (!hits.length) hits = all.filter((p) => { const t = String(p.title || ''); return s.length >= 2 && (t.includes(s) || (t.length >= 2 && s.includes(t))) })
  if (here?.kind === 'project' && hits.some((p) => String(p.id) === String(here.id))) return here
  if (hits.length === 1) return hits[0]
  if (hits.length > 1) return { ask: L(`'${name}' 에 맞는 프로젝트가 여럿이에요: ${hits.slice(0, 5).map((p) => `「${p.title}」`).join(', ')}. 어느 프로젝트인지 정확한 이름으로 다시 말씀해 주세요.`, `Several projects match '${name}': ${hits.slice(0, 5).map((p) => `"${p.title}"`).join(', ')}. Say which one by its exact name.`) }
  return { ask: L(`'${name}' 프로젝트를 찾지 못했어요. 프로젝트 탭의 이름으로 다시 말씀해 주세요.`, `I couldn't find a project called '${name}'. Say it as it is named in the Projects tab.`) }
}

// ---------- the agent's context ----------
// who is in this project room, for the agent (a turn of the room — lib/agent.js): their names, and how inviting works here, so it never
// describes a menu that is not there
// actor: who sent this turn's message — said when others are in the room (the agent's history does not say whose each message is)
export async function membersNote(thread, { actor = null } = {}) {
  if (thread?.kind !== 'project') return ''
  const m = await membersOf(thread).catch(() => null)
  if (!m) return ''
  const inRoom = m.members.filter((x) => x.state === 'accepted')
  const waiting = m.members.filter((x) => x.state === 'invited')
  const who = (p) => `${p.name || p.email || ''}${p.email ? ` <${p.email}>` : ''}`
  const sender = actor?.id && inRoom.length ? [m.owner, ...inRoom].find((p) => String(p.id) === String(actor.id)) : null
  const now = sender ? L(` · 이번 메시지를 보낸 사람: ${sender.name || sender.email || ''}`, ` · this message is from: ${sender.name || sender.email || ''}`) : ''
  return L(`[이 프로젝트의 사람들] 주인: ${who(m.owner)}${inRoom.length ? ` · 함께하는 사람: ${inRoom.map(who).join(', ')}` : ' · 아직 함께하는 사람 없음'}${waiting.length ? ` · 초대받고 수락 전: ${waiting.map(who).join(', ')}` : ''}${now}
이 방의 사람 누구든 메시지를 보낼 수 있고, 각자의 메시지는 보낸 사람이 한 요청이다. 사람을 이 프로젝트에 초대하는 것은 사람이 「○○님을 이 프로젝트에 초대해 줘」라고 말하거나 프로젝트 위의 「초대」 버튼을 누르는 것이고, 초대받은 사람이 수락해야 함께한다. 함께하는 사람에게 알리려면 「○○님께 알려 줘」(알림)다. 이 밖의 메뉴(참여자 메뉴, 공유 설정 화면 같은 것)는 없으니 있다고 말하지 말 것.`,
  `[People of this project] owner: ${who(m.owner)}${inRoom.length ? ` · in the room: ${inRoom.map(who).join(', ')}` : ' · no one else yet'}${waiting.length ? ` · invited, not accepted yet: ${waiting.map(who).join(', ')}` : ''}${now}
Anyone in this room may send a message; each message is the request of whoever sent it. People are invited into this project when someone says «invite ○○ to this project» or presses the 「Invite」 button above the project, and they join once they accept. To tell someone in the room about something, «let ○○ know» (a notification). There is no other menu for this (no members menu, no sharing settings screen) — never say there is.`)
}

// ---------- the Home notice ----------
// the invitation a 'project_invite' notice is about, while it still waits for this person's answer → {id, title, owner: {id, name}} | null
export async function inviteOf(url, userId) {
  const id = parseInviteUrl(url)
  if (!id) return null
  if ((await stateOf(id, userId)) !== 'invited') return null
  const [t] = await q(`select id, title, user_id from pro_threads where id=$1 and kind='project'`, [id])
  if (!t) return null
  return { id: String(t.id), title: t.title || '', owner: { id: String(t.user_id), name: (await person(t.user_id).catch(() => null))?.name || '' } }
}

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
// Folders: accepting gives the member 'editor' on the shared folder the project works in (pro_thread_folders mode 'project') unless they
// already had as much; leaving (or being taken out) takes back only what accepting gave (folder_grants — grantFor · revokeFor).
// Without the table (sql/077 not run yet) nobody is a member: every room is its owner's alone as before, the members list is empty, and
// an invite is refused with 503 code not_ready (looked for again a minute later — lib/projectAudience.js).
import { config } from '../config.js'
import { q } from './supa.js'
import { emit } from './bus.js'
import { L, langOf, withLang } from './lang.js'
import { people, person } from './people.js'
import { addMessage } from './store.js'
import * as PA from './projectAudience.js'

export const STATES = ['invited', 'accepted', 'declined', 'left']
// people one invite may name at once
export const PER_REQUEST = 20
// a folder role ranks as lib/folders/service.js RANK (kept here so the rule below needs no database)
const RANK = { viewer: 1, runner: 2, editor: 3, owner: 4 }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const T = () => config.tenantId
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })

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

// the folder role accepting gives: editor, unless the member already holds as much → {grant, before}
export function grantFor(current) {
  if (current && (RANK[current] || 0) >= RANK.editor) return { grant: false }
  return { grant: true, before: current || null }
}
// leaving: what to do with the role accepting gave — 'restore' (back to what it was), 'delete' (they had none), 'keep' (someone changed it
// since: it is not ours to take back)
export function revokeFor(grant, current) {
  if (current !== 'editor') return 'keep'
  return grant?.before ? 'restore' : 'delete'
}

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

export async function stateOf(threadId, userId) {
  const [r] = await read('select state from pro_project_members where thread_id=$1 and user_id=$2', [threadId, userId])
  return r?.state || null
}

// ---------- who may open a room ----------
export async function projectFor(userId, threadId) {
  if (!userId || !UUID.test(String(threadId || ''))) return null
  const [t] = await q('select * from pro_threads where id=$1', [threadId])
  if (!t) return null
  if (String(t.user_id) === String(userId)) return t
  if (t.kind !== 'project') return null
  const a = accessOf(t, userId, await stateOf(t.id, userId))
  return a?.member ? { ...t, member: true } : null
}
// the room a turn runs in (lib/agent.js — in place of lib/store.js getThread): the owner's as before, a project's for its members too
export const turnThread = (userId, threadId) => projectFor(userId, threadId)

// a conversation of a project this person is a member of (the project's own one, or one of its sub-topics) — lib/ownConversations.js
export async function memberConversation(userId, conv) {
  const id = String(conv || '')
  if (!userId || !id || id.length > 200 || PA.tableMissing()) return null
  const [hit] = await read(`select 1 from pro_project_members pm join pro_threads t on t.id = pm.thread_id
    where pm.user_id = $1 and pm.state = 'accepted' and t.kind = 'project'
      and (t.conversation_id = $2 or exists (select 1 from context_threads c where c.tenant_id = $3 and c.user_id = t.user_id::text || '/project/' || t.id::text and c.conversation_id = $2))
    limit 1`, [userId, id, T()])
  return hit ? { kind: 'conversation' } : null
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

// the projects a person is a member of (not theirs): the rows as the project list shows them, with whose they are
export async function memberProjects(userId) {
  const rows = await read(`select t.* from pro_project_members pm join pro_threads t on t.id = pm.thread_id
    where pm.user_id=$1 and pm.state='accepted' and t.kind='project' order by t.updated_at desc`, [userId])
  if (!rows.length) return []
  const by = await people(rows.map((r) => r.user_id))
  return rows.map((r) => ({ ...r, member: true, owner: { id: String(r.user_id), name: by.get(String(r.user_id))?.name || '' } }))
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
export async function invite(me, threadId, userIds) {
  const t = await projectFor(me.id, threadId)
  if (!t || t.kind !== 'project') throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  if (PA.tableMissing()) throw notReady()
  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).map((x) => String(x || '')).filter((x) => UUID.test(x)))]
    .filter((x) => x !== String(me.id) && x !== String(t.user_id))
  if (!ids.length) throw fail(400, L('초대할 사람을 골라 주세요.', 'Pick the people to invite.'))
  if (ids.length > PER_REQUEST) throw fail(400, L(`한 번에 ${PER_REQUEST}명까지 초대할 수 있어요.`, `Up to ${PER_REQUEST} people at a time.`))
  const { notOnTeam } = await import('./team/access.js')
  if ((await notOnTeam(ids)).length) throw fail(403, L('같은 회사 팀원만 초대할 수 있어요.', 'Only teammates of this company can be invited.'))
  // (a row already 'invited' or 'accepted' stays as it is; one that declined or left is invited again)
  const rows = await must(`insert into pro_project_members(thread_id, user_id, state, invited_by) select $1, x::uuid, 'invited', $3 from unnest($2::text[]) x
    on conflict (thread_id, user_id) do update set state='invited', invited_by=excluded.invited_by, invited_at=now(), answered_at=null
      where pro_project_members.state in ('declined', 'left')
    returning user_id::text as id`, [t.id, ids, me.id])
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
      L('수락하면 이 프로젝트의 대화방에 함께해요 — 같은 대화를 보고, 같은 AI 에게 일을 맡겨요.', "Accept to join this project's room — you see the same conversation and give work to the same AI."),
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
export async function answer(me, threadId, choice) {
  if (!['accept', 'decline'].includes(choice)) throw fail(400, 'choice: accept | decline')
  if (!UUID.test(String(threadId || ''))) throw fail(404, L('초대를 찾지 못했어요.', "This invitation couldn't be found."))
  const [row] = await must('select state, invited_by::text as invited_by from pro_project_members where thread_id=$1 and user_id=$2', [threadId, me.id])
  const [t] = await q(`select * from pro_threads where id=$1 and kind='project'`, [threadId])
  if (!row || !t) throw fail(404, L('초대를 찾지 못했어요.', "This invitation couldn't be found."))
  if (row.state !== 'invited') throw fail(409, row.state === 'accepted' ? L('이미 함께하고 있는 프로젝트예요.', 'You are already in this project.') : L('이미 답한 초대예요.', 'This invitation was already answered.'), row.state)
  const [done] = await must(`update pro_project_members set state=$3, answered_at=now() where thread_id=$1 and user_id=$2 and state='invited' returning state`,
    [threadId, me.id, choice === 'accept' ? 'accepted' : 'declined'])
  if (!done) throw fail(409, L('이미 답한 초대예요.', 'This invitation was already answered.'))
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
  await grantFolders(t, me.id).catch((e) => console.warn('[project-members] folder grant', e.message))
  PA.forgetAudience(t.id)
  await roomLine(me.id, t.id, L(`${name} 님이 참여했어요`, `${name} joined`), { event: 'joined', id: String(me.id) })
  await tellRoom(t.id, 'project.members', { threadId: String(t.id) })
  const owner = (await person(t.user_id).catch(() => null))?.name || ''
  const { withFolders } = await import('./folders/threadFolders.js')
  const [shown] = await withFolders([{ ...t, member: true, owner: { id: String(t.user_id), name: owner } }]).catch(() => [{ ...t, member: true, owner: { id: String(t.user_id), name: owner } }])
  return { project: shown }
}

// a member leaves (themselves), or the owner takes someone out (an invite not answered yet too)
export async function leave(me, threadId) {
  return out(me, threadId, String(me.id))
}
export async function remove(me, threadId, userId) {
  if (String(userId) === String(me.id)) return leave(me, threadId)
  return out(me, threadId, String(userId))
}
async function out(me, threadId, who) {
  if (!UUID.test(String(threadId || '')) || !UUID.test(who)) throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  const [t] = await q(`select * from pro_threads where id=$1 and kind='project'`, [threadId])
  if (!t) throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
  const self = who === String(me.id)
  if (self && String(t.user_id) === who) throw fail(400, L('프로젝트 주인은 나갈 수 없어요.', "The project's owner can't leave it."))
  if (!self && String(t.user_id) !== String(me.id)) throw fail(403, L('다른 사람은 프로젝트 주인만 뺄 수 있어요.', 'Only the project owner can take someone else out.'))
  const [row] = await must(`update pro_project_members p set state='left', answered_at=now()
    from (select state as was from pro_project_members where thread_id=$1 and user_id=$2) o
    where p.thread_id=$1 and p.user_id=$2 and p.state in ('invited', 'accepted')
    returning o.was, p.folder_grants`, [threadId, who])
  if (!row) throw fail(404, L('이 프로젝트에 함께하는 사람이 아니에요.', 'They are not in this project.'))
  await revokeFolders(row.folder_grants, who, threadId).catch((e) => console.warn('[project-members] folder revoke', e.message))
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
  return { ok: true, state: 'left' }
}

// ---------- folders ----------
async function directRole(folderId, userId) {
  const [m] = await q(`select role from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2`, [folderId, String(userId)])
  return m?.role || null
}
// accepting: editor on the project's shared folder, recorded (folder_grants) so that leaving takes back only that
async function grantFolders(thread, userId) {
  const { linkOf } = await import('./folders/threadFolders.js')
  const link = await linkOf(thread.id)
  if (link?.mode !== 'project') return []
  const S = await import('./folders/service.js')
  const folder = await S.folderById(link.folder_id)
  if (!folder) return []
  const g = grantFor(await directRole(folder.id, userId))
  if (!g.grant) return []
  await S.setMember(folder, { id: thread.user_id }, { type: 'user', id: userId, role: 'editor' })
  const grants = [{ folder_id: String(folder.id), before: g.before }]
  await q(`update pro_project_members set folder_grants = $3::jsonb where thread_id=$1 and user_id=$2`, [thread.id, userId, JSON.stringify(grants)])
  return grants
}
async function revokeFolders(grants, userId, threadId) {
  const list = Array.isArray(grants) ? grants : []
  for (const g of list) {
    if (!g?.folder_id) continue
    const act = revokeFor(g, await directRole(g.folder_id, userId))
    if (act === 'restore') await q(`update pro_folder_members set role=$3 where folder_id=$1 and principal_type='user' and principal_id=$2`, [g.folder_id, String(userId), g.before])
    else if (act === 'delete') await q(`delete from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2 and role='editor'`, [g.folder_id, String(userId)])
  }
  if (list.length) await q(`update pro_project_members set folder_grants='[]'::jsonb where thread_id=$1 and user_id=$2`, [threadId, userId])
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
export async function membersNote(thread) {
  if (thread?.kind !== 'project') return ''
  const m = await membersOf(thread).catch(() => null)
  if (!m) return ''
  const inRoom = m.members.filter((x) => x.state === 'accepted')
  const waiting = m.members.filter((x) => x.state === 'invited')
  const who = (p) => `${p.name || p.email || ''}${p.email ? ` <${p.email}>` : ''}`
  return L(`[이 프로젝트의 사람들] 주인: ${who(m.owner)}${inRoom.length ? ` · 함께하는 사람: ${inRoom.map(who).join(', ')}` : ' · 아직 함께하는 사람 없음'}${waiting.length ? ` · 초대받고 수락 전: ${waiting.map(who).join(', ')}` : ''}
이 방의 사람 누구든 메시지를 보낼 수 있고, 각자의 메시지는 보낸 사람이 한 요청이다. 사람을 이 프로젝트에 초대하는 것은 사람이 「○○님을 이 프로젝트에 초대해 줘」라고 말하거나 프로젝트 위의 「초대」 버튼을 누르는 것이고, 초대받은 사람이 수락해야 함께한다. 함께하는 사람에게 알리려면 「○○님께 알려 줘」(알림)다. 이 밖의 메뉴(참여자 메뉴, 공유 설정 화면 같은 것)는 없으니 있다고 말하지 말 것.`,
  `[People of this project] owner: ${who(m.owner)}${inRoom.length ? ` · in the room: ${inRoom.map(who).join(', ')}` : ' · no one else yet'}${waiting.length ? ` · invited, not accepted yet: ${waiting.map(who).join(', ')}` : ''}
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

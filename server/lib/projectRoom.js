// 프로젝트 대화방 (2026-12-05 — 장진영: 「메신저를 프로젝트가 선택된 상태에서 누르면 프로젝트 대화방탭이 있어서 단톡이 가능한」; spec
// openspec/specs/project-room 「프로젝트 대화방」, design docs/project-members/design.md 2026-12-05). A project shared with others has a
// messenger group room of its own, where its people talk to each other (the project's room itself is where they give work to the AI).
// It is the messenger's own room — a process-gpt chat_rooms row (lib/team/messenger.js), read · reactions · @AI · meetings · files as in
// any group room — not a new kind of conversation and no table of its own:
//   chat_rooms.context.pgpt = { kind: 'project', project: <pro_threads id>, assist: true } · chat_rooms.name = the project's title
// Its people are the project's: the owner and the members who accepted (lib/projectAudience.js MEMBERS_SQL — this company's, on its team;
// none but the owner when the owner is off the team). They are kept the same:
//   sync(threadId)        the room set right to the project's people — made once someone besides the owner is in, a person who joined added,
//                         one who left (or was taken out, or is off the team) taken off; its name the project's title. Called whenever the
//                         project's people change (lib/projectMembers.js tellRoom) and whenever the room is asked for (roomFor). One project,
//                         one room: an advisory lock in one transaction (two servers, two accepts at once — still one room).
//   roomFor(me, threadId) the room as the messenger's 「프로젝트 대화방」 tab shows it (GET /threads/:id/room): the owner and accepted members
//                         only (projectFor — anyone else the same 404); { room: null } while no one else is in the project
// The messenger lets only the project's people in (lib/team/messenger.js memberThread asks projectFor too), so a person out of the project
// is out of its room even before the room was set right. Inviting is the project's (a messenger 「초대」 there opens the project's
// invitation — the invitee joins the room when they accept); its name follows the project's.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q, pool } from './supa.js'
import { emit } from './bus.js'
import * as PA from './projectAudience.js'

const T = () => config.tenantId
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// (pg_advisory_xact_lock(key, hashtext(project)) — the first key only keeps this lock apart from others')
const LOCK = 7_120_501
const NAME_MAX = 50
const iso = () => new Date().toISOString()
export const KIND = 'project'

// the room's name: the project's title, as a room's name is kept (lib/team/messenger.js NAME_MAX — Process GPT's 50)
export const roomName = (thread) => [...String(thread?.title || '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('') || null

// What changes in a room's participants for the project's people (no database — server/test/projectRoom.test.js):
//   participants  the room's (Process GPT's shape: people, agents, its System entry)
//   want          the project's people's ids, the owner first
//   → { keep: [participant] (people staying, as they are, in the room's order), add: [id] (to add, in want's order), gone: [id], others:
//       [participant] (agents and any entry that is not a person — kept), changed }
export function plan(participants, want, split) {
  const all = Array.isArray(participants) ? participants : []
  const { humans } = split(all)
  const ids = new Set((want || []).map(String))
  const have = humans.map((p) => String(p.id))
  const keep = humans.filter((p) => ids.has(String(p.id)))
  const add = [...ids].filter((id) => !have.includes(id))
  const gone = have.filter((id) => !ids.has(id))
  const others = all.filter((p) => !humans.includes(p))
  return { keep, add, gone, others, changed: add.length > 0 || gone.length > 0 }
}

// the project's people: [owner, ...accepted members on the team] (the owner alone without the table — sql/077 not run yet)
export async function peopleOf(thread) {
  const owner = String(thread.user_id)
  if (PA.tableMissing()) return [owner]
  try {
    const rows = await q(PA.MEMBERS_SQL, [thread.id, String(T() || ''), owner])
    PA.noteFound()
    return [owner, ...rows.map((r) => String(r.id)).filter((id) => id !== owner)]
  } catch (e) {
    if (PA.noteMissing(e)) return [owner]
    throw e
  }
}

// the project's room, if it has one (this company's)
export async function roomOf(threadId) {
  if (!UUID.test(String(threadId || ''))) return null
  const [r] = await q(`select * from chat_rooms where tenant_id=$1 and context->'pgpt'->>'kind'=$2 and context->'pgpt'->>'project'=$3 limit 1`, [T(), KIND, String(threadId)])
  return r || null
}

// The room set right to the project's people (above). create: make it when there is none and someone besides the owner is in.
// → { room, made, changed, gone: [ids taken off] } | null (not a project · no room and none made)
export async function sync(threadId, { create = true } = {}) {
  if (!UUID.test(String(threadId || ''))) return null
  const [t] = await q('select id, user_id, title, kind from pro_threads where id=$1', [threadId])
  if (!t || t.kind !== 'project') return null
  const want = await peopleOf(t)
  const M = await import('./team/messenger.js')
  const name = roomName(t)
  let room = null, made = false, changed = false, gone = []
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('select pg_advisory_xact_lock($1, hashtext($2))', [LOCK, String(t.id)])
    const { rows: [r] } = await c.query(`select * from chat_rooms where tenant_id=$1 and context->'pgpt'->>'kind'=$2 and context->'pgpt'->>'project'=$3 limit 1 for update`, [T(), KIND, String(t.id)])
    if (!r) {
      if (!create || want.length < 2) { await c.query('commit'); return null }
      const ps = await M.users(want)
      ;({ rows: [room] } = await c.query(`insert into chat_rooms(id, participants, message, name, primary_agent_id, tenant_id, context)
        values ($1,$2,$3,$4,null,$5,$6) returning *`, [crypto.randomUUID(), JSON.stringify(ps.map(M.participant)), { msg: 'NEW', type: 'text', createdAt: iso() }, name, T(),
        { pgpt: { kind: KIND, project: String(t.id), assist: true }, auto_name_pending: false }]))
      made = true
      changed = true
    } else {
      const p = plan(r.participants, want, M.split)
      const added = p.add.length ? (await M.users(p.add)).map(M.participant) : []
      gone = p.gone
      changed = p.changed || (r.name || null) !== name
      if (changed) {
        ;({ rows: [room] } = await c.query(`update chat_rooms set participants=$2, name=$3, context = coalesce(context, '{}'::jsonb) || '{"auto_name_pending": false}'::jsonb
          where id=$1 returning *`, [r.id, JSON.stringify([...p.keep, ...added, ...p.others]), name]))
      } else room = r
    }
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
  if (changed) {
    // every open messenger of the room hears of it at once: its people and name; one taken off loses it from their list
    const members = (await M.membersOf(room.id)).map(({ id, name: n, email }) => ({ id, name: n, email }))
    for (const m of members) emit(m.id, 'team', { type: 'room', threadId: room.id, project: String(t.id), name: name || '', members })
    for (const id of gone) emit(id, 'team', { type: 'room', threadId: room.id, project: String(t.id), gone: true })
  }
  return { room, made, changed, gone }
}

// The 「프로젝트 대화방」 tab (GET /threads/:id/room) → { room: {id, title, members: [{id, name, email}]} | null, people: n, mine }
// (room null while the project is its owner's alone — the tab offers to invite then)
export async function roomFor(me, threadId) {
  const PM = await import('./projectMembers.js')
  const t = await PM.projectFor(me.id, threadId)
  if (!t || t.kind !== 'project') throw PM.notFound()
  const s = await sync(t.id)
  const people = (await peopleOf(t)).length
  if (!s?.room || people < 2) return { room: null, people, mine: !t.member }
  const M = await import('./team/messenger.js')
  const members = (await M.membersOf(s.room.id)).map(({ id, name, email }) => ({ id, name, email }))
  return { room: { id: s.room.id, title: roomName(t) || '', members }, people, mine: !t.member }
}

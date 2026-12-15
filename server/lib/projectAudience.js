// Who hears a project room's new lines (2026-12-04 녹화: 「이 자체가 하나의 단톡방이지」 — spec openspec/specs/project-room 「프로젝트를
// 여럿이」, design docs/project-members/design.md). A room's messages used to go only to the person who sent them (lib/store.js emit to one
// id); a project shared with others is heard by its owner and every member who accepted (sql/077 pro_project_members, state 'accepted').
//   audienceOf(threadId) → { owner, kind, members: [accepted ids] } — kept a little while (a project's members 30 s, any other room 10 min:
//                          its owner never changes), dropped at once on this server when the members change (forgetAudience)
//   recipients({actor, owner, members}) → the ids to emit to, the one who acted first, each once (no database — server/test/projectMembers.test.js)
// Without the table (sql/077 not run yet) a project has no members: only its owner hears it, as before — the table is looked for again a
// minute later, so running 077 after a deploy turns members on without a restart (the same way as lib/browserWhere.js).
// Members are this company's (the request's tenant — a row carries the one it was invited in) and still on its team; a room whose owner is
// off the team is heard by its owner only (lib/projectMembers.js takes its members out). One account may be in several companies: the
// audience is kept per company.
import { config } from '../config.js'
import { q } from './supa.js'

export const MEMBERS_MS = 30_000
export const SOLO_MS = 10 * 60_000
export const NO_TABLE_MS = 60_000
const UNDEFINED_TABLE = '42P01'

let noTableAt = 0 // (when the table was found missing: no one asks again for NO_TABLE_MS)
export const tableMissing = () => noTableAt > 0 && Date.now() - noTableAt < NO_TABLE_MS
export const isMissingTable = (e) => e?.code === UNDEFINED_TABLE
// an error of a query on pro_project_members: true (and remembered) when it is the missing table
export function noteMissing(e) {
  if (!isMissingTable(e)) return false
  noTableAt = Date.now()
  return true
}
// the table answered: it is there now
export const noteFound = () => { noTableAt = 0 }

// What a member's screen gets of a project's row (the project list, a 'thread' event): not the agent's conversation id or the row's other
// internal ids — those are the owner's (a conversation is reached only from inside the project's room: lib/ownConversations.js)
const INTERNAL = ['conversation_id', 'ref', 'share_ref']
export function memberView(thread) {
  if (!thread || typeof thread !== 'object') return thread
  const out = { ...thread }
  for (const k of INTERNAL) delete out[k]
  // (the skills · work kits the project's own folder reads: a member sees them locked here — their own view of each comes with
  // GET /threads/:id/folder, by their own role in the original: folders/threadFolders.js sourcesFor)
  if (out.folder && Array.isArray(out.folder.sources)) out.folder = { ...out.folder, sources: out.folder.sources.map((x) => ({ id: x.id, slot: x.slot, label: x.label, locked: true })) }
  return out
}

// the ids a line goes to: whoever acted first (their own page shows it at once), then the owner and the members — each once
export function recipients({ actor = null, owner = null, members = [] } = {}) {
  return [...new Set([actor, owner, ...(members || [])].filter(Boolean).map(String))]
}

const cache = new Map() // threadId → Map(tenant → { at, ttl, owner, kind, members })
let kept = 0

// the accepted members of this company still on its team — none when the room's owner is not on it (sql/077 tenant_id; lib/team/access.js
// pro_team_members: an administrator's removal takes the row away)
export const MEMBERS_SQL = `select p.user_id::text as id from pro_project_members p
  join pro_team_members tm on tm.tenant_id = p.tenant_id and tm.user_id = p.user_id
  where p.thread_id=$1 and p.tenant_id=$2 and p.state='accepted'
    and exists (select 1 from pro_team_members o where o.tenant_id=$2 and o.user_id=$3::uuid)`

export async function audienceOf(threadId) {
  const id = String(threadId || '')
  if (!id) return null
  const tenant = String(config.tenantId || '')
  const c = cache.get(id)?.get(tenant)
  if (c && Date.now() - c.at < c.ttl) return c
  // (a failed read throws: a line is not written without knowing whose room it is in — lib/store.js byOf)
  const [t] = await q('select user_id::text as owner, kind from pro_threads where id=$1', [id])
  if (!t) return null
  let members = []
  if (t.kind === 'project' && !tableMissing()) {
    try {
      members = (await q(MEMBERS_SQL, [id, tenant, t.owner])).map((r) => r.id)
      noteFound()
    } catch (e) {
      if (!noteMissing(e)) console.warn('[project-members] audience', e.message)
    }
  }
  const a = { at: Date.now(), ttl: t.kind === 'project' ? MEMBERS_MS : SOLO_MS, owner: t.owner, kind: t.kind, members }
  if (!cache.has(id)) cache.set(id, new Map())
  if (!cache.get(id).has(tenant)) kept++
  cache.get(id).set(tenant, a)
  if (kept > 5000) { const first = cache.keys().next().value; kept -= cache.get(first)?.size || 0; cache.delete(first) }
  return a
}

// (every company's: the members changed)
export const forgetAudience = (threadId) => { const id = String(threadId || ''); kept -= cache.get(id)?.size || 0; cache.delete(id) }

// (tests)
export function _forget() { cache.clear(); kept = 0; noTableAt = 0 }
// (tests) as if the table had been found missing ms ago
export function _missingSince(ms) { noTableAt = Date.now() - ms }

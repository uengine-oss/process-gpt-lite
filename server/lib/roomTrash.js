// 프로젝트 · 대화 지우기 — 휴지통으로 (2026-12-05 사용자: 「프로젝트나 채팅 쓰레드를 삭제할 방법? Hark.com 가서 ui모방」 — spec
// openspec/specs/project-thread-delete, design openspec/changes/project-thread-delete/design.md).
//
// Deleting is a move to the person's trash, never a loss on the first press: a row's 「삭제」 takes it out of every list at once, the toast and
// the trash list bring it back as it was, and only 「영구 삭제」 in the trash removes it. No new table and no new column — the same rows change
// place, the way a conversation moves into a project (lib/conversationMove.js):
//   - a project (pro_threads kind 'project') becomes kind 'project_trash': every list and picker of projects asks for kind 'project', so it
//     goes from all of them at once (the project list, 「프로젝트로 옮기기」 targets, a link to a moved conversation) and comes back the same
//     way. When and by whom is a line in the person's trash room (below: kind 'trash_mark', content.trashed {project, title, at, by}).
//   - a conversation of the main chat (a context_threads row, src/convOf.js) goes to the person's trash key `<user>/trash` — the chat's
//     list and the router's candidates read the person's own key only — and its messages to the person's trash room (a pro_threads row of
//     kind 'trash', one per person, made the first time), each marked content.trashed {from, conv, by, at}. Back: the row to the person's
//     key, the messages to the chat filed aside in it (src/convOf.js — it never takes the chat's other messages with it).
// The claim is the row, in one statement with what moves with it (a data-modifying CTE): two presses, two screens — the second finds the
// row gone and says so.
// Who may: the person whose project or conversation it is (a Lite project row is one person's; nobody else sees it in a list). Kept out —
// 409 — while something still writes into it: an answer being written there, a browser task at work in it, a scheduled task whose runs go
// to that project, a scheduled task's or the briefs' conversation (their runs keep arriving in the chat).
import { config } from '../config.js'
import { q } from './supa.js'
import { emit } from './bus.js'
import { L } from './lang.js'
import { mainThread } from './store.js'
import * as CM from './conversationMove.js'
import * as CV from './conversations.js'
import * as PT from './projectTopics.js'
import * as turns from './turns.js'

const T = () => config.tenantId
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (status, message, code, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...extra })
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
// an id the screen makes for an old run or brief it cannot name yet (src/convOf.js) — never a conversation of the person's own
const screenOnly = (id) => /^(sched-old-|brief-old)/.test(String(id))
const validConv = (cid) => { const s = String(cid || ''); return s && s.length <= 200 && !screenOnly(s) ? s : null }

export const PROJECT = 'project'
export const PROJECT_TRASH = 'project_trash'
export const TRASH_ROOM = 'trash'
export const MARK = 'trash_mark'
/** the key a trashed conversation's row lives under: not the person's own (the chat's list) nor a project's (`<user>/project/<id>`) */
export const trashKey = (userId) => `${userId}/trash`

// ---------- pure (server/test/roomTrash.test.js) ----------
/** why a project cannot go to the trash now, or null — {busy: a turn not finished there, task: a browser task at work there, schedules: names of
 *  scheduled tasks whose runs go there (not paused)} */
export function projectRefusal({ busy = false, task = false, schedules = [] } = {}) {
  if (busy) return fail(409, L('이 프로젝트에서 아직 답을 쓰고 있어요. 답이 끝난 뒤에 지워 주세요.', 'An answer is still being written in this project. Delete it once it is done.'), 'busy')
  if (task) return fail(409, L('이 프로젝트에서 브라우저 작업이 아직 진행 중이에요. 작업이 끝난 뒤에 지워 주세요.', 'A browser task is still at work in this project. Delete it once it is done.'), 'busy_task')
  if (schedules.length) {
    const names = schedules.slice(0, 3).map((n) => `「${clip(n, 30)}」`).join(', ')
    return fail(409, L(`예약 작업 ${names}의 결과가 이 프로젝트로 와요. 예약 작업을 먼저 멈추거나 지워 주세요.`, `The scheduled task ${names} posts into this project. Pause or delete it first.`), 'scheduled', { schedules: schedules.slice(0, 10) })
  }
  return null
}
/** why a conversation of the chat cannot go to the trash now, or null — the chat as lib/conversationMove.js inChat reads it, and the chat's turns
 *  not finished (lib/turns.js unsettled) */
export function conversationRefusal(c, live = []) {
  // (a subscription's conversation — lib/teamJobs — may go: the person can end it, and one that goes on starts a new conversation row)
  if (CM.STANDING.includes(c.kind) && c.kind !== 'subscription') {
    return fail(409, c.kind === 'schedule'
      ? L('예약 작업의 대화는 지울 수 없어요. 실행 결과가 계속 채팅으로 와요. 예약 작업을 먼저 지워 주세요.', "A scheduled task's conversation can't be deleted — its runs keep coming to the chat. Delete the scheduled task first.")
      : L('브리프 대화는 지울 수 없어요. 새 브리프가 계속 채팅으로 와요.', "The briefs' conversation can't be deleted — new briefs keep coming to the chat."), 'standing')
  }
  if (CM.busyTurn(live, c.convId)) {
    return fail(409, live.some((x) => !x.finished && String(x.conv) === String(c.convId))
      ? L('이 대화에서 아직 답을 쓰고 있어요. 답이 끝난 뒤에 지워 주세요.', 'An answer is still being written in this conversation. Delete it once it is done.')
      : L('채팅에서 아직 답을 쓰고 있어요. 답이 끝나면 다시 지워 주세요.', 'An answer is still being written in the chat. Delete it again once it is done.'), 'busy')
  }
  if (CM.busyTask(c.rows, c.ids)) return fail(409, L('이 대화에서 브라우저 작업이 아직 진행 중이에요. 작업이 끝난 뒤에 지워 주세요.', 'A browser task is still at work in this conversation. Delete it once it is done.'), 'busy_task')
  return null
}
/** the trash list's rows, newest first: projects (from their marks) and conversations (from their rows and the messages that went with them) */
export function trashRows({ marks = [], convRows = [], counts = {} } = {}) {
  const at = (v) => { const t = new Date(v).getTime(); return Number.isFinite(t) ? t : 0 }
  const projects = marks.map((m) => ({ type: 'project', id: String(m.project), title: m.title || L('제목 없는 프로젝트', 'Untitled project'), at: m.at || null }))
  const conversations = convRows.map((r) => ({ type: 'conversation', id: String(r.conversation_id), title: r.title || L('제목 없는 대화', 'Untitled conversation'), at: r.updated_at || null, count: counts[r.conversation_id] || 0 }))
  return [...projects, ...conversations].sort((a, b) => at(b.at) - at(a.at))
}

// ---------- the trash room ----------
/** the person's trash room (made the first time): where a trashed conversation's messages wait, and the marks of trashed projects */
export async function trashRoom(userId) {
  const [t] = await q(`select * from pro_threads where user_id=$1 and kind=$2 order by created_at limit 1`, [userId, TRASH_ROOM])
  if (t) return t
  const [n] = await q(`insert into pro_threads(user_id,kind,title) values ($1,$2,$3) returning *`, [userId, TRASH_ROOM, L('휴지통', 'Trash')])
  return n
}

// ---------- projects ----------
async function ownProject(user, id, kind) {
  if (!UUID.test(String(id || ''))) return null
  const [p] = await q(`select * from pro_threads where id=$1 and user_id=$2 and kind=$3`, [String(id), user.id, kind])
  return p || null
}
async function browserBusy(userId, threadId) {
  try { return (await import('./browser.js')).runningIn(userId, threadId) } catch { return false }
}

// POST /api/threads/:id/trash → {trashed, project: {id, title}}
//   404 not a project of this person's (or already in the trash: {already})   409 busy · busy_task · scheduled
export async function trashProject(user, id) {
  const p = await ownProject(user, id, PROJECT)
  if (!p) {
    const gone = await ownProject(user, id, PROJECT_TRASH)
    if (gone) return { already: true, trashed: false, project: { id: gone.id, title: gone.title } }
    throw fail(404, L('프로젝트를 찾지 못했어요.', "I couldn't find that project."))
  }
  const schedules = (await q(`select name from pro_schedules where user_id=$1 and thread_id=$2 and not coalesce(paused, false)`, [user.id, p.id]).catch(() => [])).map((r) => r.name)
  const why = projectRefusal({ busy: turns.unsettled({ userId: user.id, threadId: p.id }).length > 0, task: await browserBusy(user.id, p.id), schedules })
  if (why) throw why
  const room = await trashRoom(user.id)
  const mark = { trashed: { project: p.id, title: clip(p.title, 120), by: String(user.id), at: new Date().toISOString() } }
  // the claim (the kind changes once) and the mark, in one statement
  const [r] = await q(`with claim as (update pro_threads set kind=$3, status=null where id=$1 and user_id=$2 and kind=$4 returning *),
      mark as (insert into pro_messages(thread_id, role, kind, content) select $5, 'system', $6, $7::jsonb where exists (select 1 from claim) returning id)
    select (select row_to_json(claim) from claim) as row, (select id from mark) as mark_id`, [p.id, user.id, PROJECT_TRASH, PROJECT, room.id, MARK, JSON.stringify(mark)])
  if (!r?.row) {
    const gone = await ownProject(user, id, PROJECT_TRASH)
    if (gone) return { already: true, trashed: false, project: { id: gone.id, title: gone.title } }
    throw fail(404, L('프로젝트를 찾지 못했어요.', "I couldn't find that project."))
  }
  emit(user.id, 'thread.trashed', { id: p.id, title: p.title })
  console.log(`[trash] project=${String(p.id).slice(0, 8)} → trash`)
  return { trashed: true, project: { id: p.id, title: p.title } }
}

// POST /api/threads/:id/restore → {restored, project: row}
export async function restoreProject(user, id) {
  const p = await ownProject(user, id, PROJECT_TRASH)
  if (!p) {
    const back = await ownProject(user, id, PROJECT)
    if (back) return { already: true, restored: false, project: back }
    throw fail(404, L('휴지통에 그 프로젝트가 없어요.', "That project isn't in the trash."))
  }
  const room = await trashRoom(user.id)
  const [r] = await q(`with claim as (update pro_threads set kind=$3, updated_at=now() where id=$1 and user_id=$2 and kind=$4 returning *),
      unmark as (delete from pro_messages where thread_id=$5 and kind=$6 and content->'trashed'->>'project' = $1::text and exists (select 1 from claim) returning id)
    select (select row_to_json(claim) from claim) as row`, [p.id, user.id, PROJECT, PROJECT_TRASH, room.id, MARK])
  if (!r?.row) {
    const back = await ownProject(user, id, PROJECT)
    if (back) return { already: true, restored: false, project: back }
    throw fail(404, L('휴지통에 그 프로젝트가 없어요.', "That project isn't in the trash."))
  }
  const TF = await import('./folders/threadFolders.js').catch(() => null)
  const [row] = TF ? await TF.withFolders([r.row]).catch(() => [r.row]) : [r.row]
  emit(user.id, 'thread.restored', row)
  console.log(`[trash] project=${String(p.id).slice(0, 8)} ← trash`)
  return { restored: true, project: row }
}

// A conversation moved into the project from the chat (lib/conversationMove.js) goes back to the chat before the project is deleted for good —
// spec thread-to-project: 「프로젝트를 지우는 기능 … 옮겨 온 대화를 먼저 채팅으로 되돌린 뒤 프로젝트를 지운다」. The same as 「채팅으로 되돌리기」
// (its BACK): its messages — the moved ones and what was said in it in the project since (lib/conversations.js topicOf) — to the chat, each
// filed aside in it, their earlier tag back; its row to the person's key (a row there already, written by a late answer: that one stays);
// the project's chip about the move goes. The project is in the trash meanwhile: nothing more is asked in it (index.js postMessage 409).
export async function returnMoved(user, p) {
  const rows = await q(`select id, role, kind, created_at, content from pro_messages where thread_id=$1 and kind <> 'note' order by created_at`, [p.id])
  const convs = [...new Set(rows.filter((r) => r.content?.moved?.conv && !r.content.moved.note).map((r) => String(r.content.moved.conv)))]
  if (!convs.length) return []
  const main = await mainThread(user.id)
  const of = CV.topicOf(rows)
  const scope = PT.scopeKey(user.id, p.id)
  const out = []
  for (const conv of convs) {
    const notes = rows.filter((r) => r.content?.moved?.note && String(r.content.moved.conv) === conv).map((r) => r.id)
    const ids = rows.filter((r) => of[r.id] === conv && !notes.includes(r.id) && !r.content?.planChange && !r.content?.projectChange).map((r) => r.id)
    const [own] = await q('select 1 from context_threads where tenant_id=$1 and user_id=$2 and conversation_id=$3', [T(), String(user.id), conv])
    if (own) await q('delete from context_threads where tenant_id=$1 and user_id=$2 and conversation_id=$3', [T(), scope, conv])
    else await q('update context_threads set user_id=$2, updated_at=now() where tenant_id=$1 and user_id=$3 and conversation_id=$4', [T(), String(user.id), scope, conv])
    await q(`update pro_messages m set thread_id = $1,
        content = (m.content - 'moved' - 'conv')
          || case when jsonb_typeof(m.content->'moved'->'prevConv') in ('string', 'object') then jsonb_build_object('conv', m.content->'moved'->'prevConv') else '{}'::jsonb end
          || jsonb_build_object('context', case when jsonb_typeof(m.content->'context') = 'object' then m.content->'context' else '{}'::jsonb end
               || jsonb_build_object('conversationId', $2::text, 'action', 'aside'))
       where m.id = any($3::uuid[]) and m.thread_id = $4`, [main.id, conv, ids, p.id])
    if (notes.length) await q('delete from pro_messages where id = any($1::uuid[]) and thread_id=$2', [notes, p.id])
    emit(user.id, 'conversation.restored', { conv, to: main.id, count: ids.length })
    out.push({ conv, count: ids.length })
  }
  return out
}

// DELETE /api/threads/:id → {purged, returned}: only a project already in the trash. A conversation moved in from the chat goes back to the chat
// first (returnMoved); then its room goes with its messages and its folder link (on delete cascade), its sub-topics' rows (`<user>/project/<id>`)
// and its mark too. A folder it chose stays (a shared folder has its own trash); its own folder goes (folders/projectFolder.js purgeFor).
export async function purgeProject(user, id) {
  const p = await ownProject(user, id, PROJECT_TRASH)
  if (!p) throw fail(404, L('휴지통에 그 프로젝트가 없어요.', "That project isn't in the trash."))
  const returned = await returnMoved(user, p)
  const room = await trashRoom(user.id)
  const [r] = await q(`with gone as (delete from pro_threads where id=$1 and user_id=$2 and kind=$3 returning id),
      unmark as (delete from pro_messages where thread_id=$4 and kind=$5 and content->'trashed'->>'project' = $1::text and exists (select 1 from gone) returning id),
      topics as (delete from context_threads where tenant_id=$6 and user_id=$7 and exists (select 1 from gone) returning 1)
    select (select count(*) from gone)::int as gone`, [p.id, user.id, PROJECT_TRASH, room.id, MARK, T(), PT.scopeKey(user.id, p.id)])
  if (!r?.gone) throw fail(404, L('휴지통에 그 프로젝트가 없어요.', "That project isn't in the trash."))
  // (the project's own folder goes with it — a folder the person chose stays: folders/projectFolder.js)
  await (await import('./folders/projectFolder.js')).purgeFor(p.id).catch((e) => console.warn('[trash] project folder', e.message))
  emit(user.id, 'trash', { purged: { type: 'project', id: p.id } })
  console.log(`[trash] project=${String(p.id).slice(0, 8)} purged returned=${returned.length}`)
  return { purged: true, type: 'project', id: p.id, returned }
}

// ---------- conversations of the chat ----------
// One statement: the row (the claim) to the trash key — or, for a conversation the router never wrote a row for, a new row there — and, only
// when that went, the messages to the trash room, marked. → {claimed, made, moved}
const TRASH_SQL = `
with claim as (
  update context_threads set user_id = $4, updated_at = now() where tenant_id = $1 and user_id = $2 and conversation_id = $3 returning 1
), made as (
  insert into context_threads (tenant_id, user_id, conversation_id, title, summary, gist, kind, turns, created_at, updated_at)
  select $1, $4, $3, $5, '', '', 'conversation', 1, now(), now()
   where $6::boolean and not exists (select 1 from context_threads where tenant_id = $1 and user_id = $2 and conversation_id = $3)
  on conflict do nothing returning 1
), ok as (select 1 from claim union all select 1 from made),
moved as (
  update pro_messages m set thread_id = $7,
    content = m.content || jsonb_build_object('trashed', jsonb_build_object('from', $8::text, 'conv', $3::text, 'by', $2::text, 'at', now()))
   where m.id = any($9::uuid[]) and m.thread_id = $8 and exists (select 1 from ok)
  returning m.id
)
select (select count(*) from claim)::int as claimed, (select count(*) from made)::int as made, (select count(*) from moved)::int as moved`
// a line filed under it the instant before the statement: the same marks, while the row stays in the trash
const SWEEP_SQL = `
update pro_messages m set thread_id = $3,
  content = m.content || jsonb_build_object('trashed', jsonb_build_object('from', $2::text, 'conv', $4::text, 'by', $5::text, 'at', now()))
 where m.id = any($1::uuid[]) and m.thread_id = $2
   and exists (select 1 from context_threads where tenant_id = $6 and user_id = $7 and conversation_id = $4)
returning m.id`

async function inTrash(user, conv) {
  const [row] = await q(`select conversation_id, title, updated_at from context_threads where tenant_id=$1 and user_id=$2 and conversation_id=$3`, [T(), trashKey(user.id), conv])
  return row || null
}

// POST /api/conversations/:cid/trash → {trashed, conversation: {id, title}, ids, count}
//   404 not a conversation of this person's chat (in the trash already: {already})   409 standing · busy · busy_task
export async function trashConversation(user, cid) {
  const conv = validConv(cid)
  if (!conv) throw fail(404, L('대화를 찾지 못했어요.', "I couldn't find that conversation."))
  const already = async () => { const row = await inTrash(user, conv); return row ? { already: true, trashed: false, conversation: { id: conv, title: row.title || '' }, ids: [], count: 0 } : null }
  const c = await CM.inChat(user, conv)
  if (!c.row && !c.count) {
    const done = await already()
    if (done) return done
    throw fail(404, L('대화를 찾지 못했어요.', "I couldn't find that conversation."))
  }
  const why = conversationRefusal(c, turns.unsettled({ userId: user.id, threadId: c.main.id }))
  if (why) throw why
  const room = await trashRoom(user.id)
  const key = trashKey(user.id)
  const [r] = await q(TRASH_SQL, [T(), String(user.id), conv, key, clip(c.title, 120), !c.row, room.id, c.main.id, c.ids])
  if (!r.claimed && !r.made) {
    const done = await already()
    if (done) return done
    throw fail(409, L('다른 곳에서 이 대화를 옮기는 중이에요. 잠시 후 다시 해 주세요.', 'This conversation is being moved elsewhere. Try again in a moment.'), 'moving')
  }
  // a line that came in the instant before the statement: it goes too
  const after = await CM.inChat(user, conv).catch(() => null)
  const stray = after?.ids?.length ? await q(SWEEP_SQL, [after.ids, c.main.id, room.id, conv, String(user.id), T(), key]).catch(() => []) : []
  const ids = [...c.ids, ...stray.map((x) => x.id)]
  // the chat no longer stands in it (an unsure next message must not go on in a deleted conversation)
  await q('update pro_threads set conversation_id=null where id=$1 and conversation_id=$2', [c.main.id, conv]).catch(() => {})
  emit(user.id, 'conversation.trashed', { conv, from: c.main.id, ids, title: c.title })
  console.log(`[trash] conv=${conv.slice(0, 12)} → trash messages=${ids.length}`)
  return { trashed: true, conversation: { id: conv, title: c.title }, ids, count: ids.length }
}

// One statement: the row back to the person's key (the claim), the messages back to the chat — each filed aside in it — without the mark.
const BACK_SQL = `
with claim as (
  update context_threads set user_id = $2, updated_at = now() where tenant_id = $1 and user_id = $3 and conversation_id = $4 returning 1
), back as (
  update pro_messages m set thread_id = $5,
    content = (m.content - 'trashed')
      || jsonb_build_object('context', case when jsonb_typeof(m.content->'context') = 'object' then m.content->'context' else '{}'::jsonb end
           || jsonb_build_object('conversationId', $4::text, 'action', 'aside'))
   where m.thread_id = $6 and m.content->'trashed'->>'conv' = $4 and exists (select 1 from claim)
  returning m.id
)
select (select count(*) from claim)::int as claimed, (select count(*) from back)::int as back`

// POST /api/conversations/:cid/restore → {restored, conversation: {id, title}, ids, count}
export async function restoreConversation(user, cid) {
  const conv = validConv(cid)
  if (!conv) throw fail(404, L('휴지통에 그 대화가 없어요.', "That conversation isn't in the trash."))
  const row = await inTrash(user, conv)
  if (!row) throw fail(404, L('휴지통에 그 대화가 없어요.', "That conversation isn't in the trash."))
  const main = await mainThread(user.id)
  const room = await trashRoom(user.id)
  const key = trashKey(user.id)
  // a row for it under the person's own key — a late answer of the chat wrote one meanwhile — would collide with the row going back: it is folded
  // into the trashed row first (the larger turn count, the later time), while that row is still there
  const fold = () => q(`with kept as (select 1 from context_threads where tenant_id=$1 and user_id=$4 and conversation_id=$3 for update),
    stray as (delete from context_threads where tenant_id=$1 and user_id=$2 and conversation_id=$3 and exists (select 1 from kept) returning turns, updated_at)
    update context_threads c set turns = greatest(c.turns, coalesce((select max(turns) from stray), 0)), updated_at = greatest(c.updated_at, coalesce((select max(updated_at) from stray), c.updated_at))
    where c.tenant_id=$1 and c.user_id=$4 and c.conversation_id=$3`, [T(), String(user.id), conv, key])
  let r = null
  for (let i = 0; i < 3 && !r; i++) {
    await fold()
    try { [r] = await q(BACK_SQL, [T(), String(user.id), key, conv, main.id, room.id]) } catch (e) { if (e.code !== '23505' || i === 2) throw e }
  }
  if (!r?.claimed) throw fail(404, L('휴지통에 그 대화가 없어요.', "That conversation isn't in the trash."))
  const ids = (await q(`select id from pro_messages where thread_id=$1 and content->'context'->>'conversationId' = $2 and content->'context'->>'action' = 'aside'`, [main.id, conv]).catch(() => [])).map((x) => x.id)
  await q('update pro_threads set updated_at=now() where id=$1', [main.id]).catch(() => {})
  emit(user.id, 'conversation.restored', { conv, to: main.id, count: r.back })
  console.log(`[trash] conv=${conv.slice(0, 12)} ← trash messages=${r.back}`)
  return { restored: true, conversation: { id: conv, title: row.title || '' }, ids, count: r.back }
}

// DELETE /api/conversations/:cid → {purged}: only a conversation already in the trash — its row and the messages that went with it
export async function purgeConversation(user, cid) {
  const conv = validConv(cid)
  if (!conv || !(await inTrash(user, conv))) throw fail(404, L('휴지통에 그 대화가 없어요.', "That conversation isn't in the trash."))
  const room = await trashRoom(user.id)
  const [r] = await q(`with gone as (delete from context_threads where tenant_id=$1 and user_id=$2 and conversation_id=$3 returning 1),
      msgs as (delete from pro_messages where thread_id=$4 and content->'trashed'->>'conv' = $3 and exists (select 1 from gone) returning id)
    select (select count(*) from gone)::int as gone, (select count(*) from msgs)::int as messages`, [T(), trashKey(user.id), conv, room.id])
  if (!r?.gone) throw fail(404, L('휴지통에 그 대화가 없어요.', "That conversation isn't in the trash."))
  emit(user.id, 'trash', { purged: { type: 'conversation', id: conv } })
  console.log(`[trash] conv=${conv.slice(0, 12)} purged messages=${r.messages}`)
  return { purged: true, type: 'conversation', id: conv, messages: r.messages }
}

// ---------- the list ----------
// GET /api/trash → {items: [{type: project | conversation, id, title, at, count?}]} newest first
export async function list(user) {
  const room = await trashRoom(user.id)
  const [marks, convRows, counts] = await Promise.all([
    q(`select m.content->'trashed' as t from pro_messages m join pro_threads p on p.id::text = m.content->'trashed'->>'project' and p.user_id=$2 and p.kind=$3
       where m.thread_id=$1 and m.kind=$4 order by m.created_at desc limit 200`, [room.id, user.id, PROJECT_TRASH, MARK]),
    q(`select conversation_id, title, updated_at from context_threads where tenant_id=$1 and user_id=$2 order by updated_at desc limit 200`, [T(), trashKey(user.id)]),
    q(`select content->'trashed'->>'conv' as conv, count(*)::int as n from pro_messages where thread_id=$1 and content ? 'trashed' and content->'trashed' ? 'conv' group by 1`, [room.id]),
  ])
  return { items: trashRows({ marks: marks.map((m) => m.t).filter(Boolean), convRows, counts: Object.fromEntries(counts.map((c) => [c.conv, c.n])) }) }
}

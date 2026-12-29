// 프로젝트의 저장 — 상위 타입 pro_threads 와 하위 타입 pro_projects 의 규칙, 그리고 원칙 · 마일스톤 · 목표가 함께 쓰는 것(잠금 · 바뀐 기록 · 근거 · 칩)을
// 아는 한 곳 (change project-goals-alignment — 설계 data-model.md, SQL server/sql/096_project_goals.sql).
//   · 프로젝트 방은 createProject 로만 만든다: 방과 pro_projects 행이 한 문장으로 함께 생긴다(시험 projectStore.test.js 가 다른 자리를 막는다).
//   · 지금의 회사(config.tenantId)의 프로젝트만 읽고 쓴다. 행이 없는 옛 프로젝트는 볼 때 옛 note 행을 읽고
//     (아무것도 쓰지 않는다), 권한이 있는 사람이 처음 고칠 때 지금 회사의 것으로 행을 만들고 옛 원칙 · 마일스톤을 함께 옮긴다(withProject). 흔적이 다른
//     회사만 가리키거나 주인이 지금 회사에 없으면 다른 회사의 프로젝트다(change project-company-is-tenant).
//   · 쓰기는 withProject 안에서: 그 프로젝트의 행을 잡은 한 트랜잭션이라 여러 서버에서도 한 번에 하나다. 모델 호출 · 다른 연결의 질의(q, addMessage)는 밖에서.
//   · 방의 칩은 알리기만 한다: content.projectChange = { changeId }. 글과 「되돌리기」는 changesByIds(GET /api/threads/:id/project-changes)가 답한다.
import { config } from '../config.js'
import { q, pool } from './supa.js'
import { L } from './lang.js'
import { addMessage } from './store.js'

export const SUBJECTS = ['goals', 'milestones', 'alphas', 'stakeholders', 'principles']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isUuid = (x) => UUID.test(String(x ?? ''))
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// ---------- 프로젝트 ----------
// A project room and its pro_projects row, in one statement, for the request's company → the pro_threads row. shareRef: a room there may be only
// one of per person (sql/021) — null when that person has it already (the caller reads the one that is there)
export async function createProject({ userId, title, shareRef = null }) {
  const [t] = await q(`with room as (
      insert into pro_threads(user_id, kind, title, share_ref) values ($1, 'project', $2, $3)
      on conflict (user_id, share_ref) where share_ref is not null do nothing returning *
    ), project as (insert into pro_projects(id, kind, tenant_id) select id, kind, $4 from room)
    select * from room`, [userId, title, shareRef, config.tenantId])
  return t || null
}

// The companies an old project's traces name (its members, linked cases, work folder), as a subquery of rows (t). thread: an SQL expression
export const tracesSql = (thread) => `(select tenant_id as t from pro_project_members where thread_id = ${thread} and tenant_id is not null
  union select tenant_id from pro_instance_projects where thread_id = ${thread}
  union select f.tenant_id from pro_thread_folders l join pro_folders f on f.id = l.folder_id where l.thread_id = ${thread} and f.tenant_id is not null)`
// A project without a row is this company's (an SQL condition; t: the pro_threads alias, tenant: an expression): its owner is in this company, and
// its traces name it — or name none. Traces that name only other companies: theirs, not ours
export const oursSql = (t, tenant) => `(exists (select 1 from users u where u.id = ${t}.user_id and u.tenant_id = ${tenant})
  and coalesce((select bool_or(x.t = ${tenant}) from ${tracesSql(`${t}.id`)} x), true))`
// The row of a project made before the table — once: whoever comes second (another server, a script) finds the first one's. → was it made here
export async function addRow(run, thread, tenant) {
  const made = await run('insert into pro_projects(id, kind, tenant_id, created_at) values ($1, $2, $3, coalesce($4, now())) on conflict (id) do nothing returning id',
    [thread.id, thread.kind, tenant, thread.created_at])
  await run('delete from pro_project_backfill_issues where project_id = $1', [thread.id])
  return made.length > 0
}

// Where a room stands: { project } — its row, of this company · { old: true } — this company's too, made before the table: no row yet, its old
// note rows are what it says and the first change makes the row (withProject) · { elsewhere: true } — a project of another company · {} — not a
// project (or no such room). Only reads. The trash's projects are projects too (project.kind)
export async function standingOf(threadId, run = q) {
  if (!isUuid(threadId)) return {}
  const [r] = await run(`select t.kind as room_kind, case when p.id is null then ${oursSql('t', '$2')} end as ours, p.* from pro_threads t left join pro_projects p on p.id = t.id where t.id = $1`, [threadId, config.tenantId])
  if (!r || !['project', 'project_trash'].includes(r.room_kind)) return {}
  if (!r.id) return r.ours ? { old: true } : { elsewhere: true }
  if (r.tenant_id !== config.tenantId) return { elsewhere: true }
  const { room_kind, ours, ...project } = r
  return { project }
}
// the row, or null: not a project of this company, or an old one that has none yet (standingOf says which)
export const projectOf = async (threadId) => (await standingOf(threadId)).project || null

// why a project cannot be written to, or null
export function refusal(s) {
  if (s.project || s.old) return null
  // (another company's project, like one that is not there: 404 in the same words)
  return fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."))
}

// taking back a change made before the project's records were moved to the tables (one with legacyRowId, or an old chip): it is only told
export const movedChange = () => fail(409, L('저장 방식을 옮기기 전의 변경이라 되돌릴 수 없어요. 직접 고쳐 주세요.', "This change was made before the project's records were moved, so it can't be undone. Please edit it directly instead."), 'moved_change')

// One writer of a project at a time, on every server: fn(tx) in one transaction holding the project's row. tx: { q — this transaction's query →
// rows, project — the row read under the lock, threadId, tenantId }. What fn returns is returned once committed; a throw rolls all of it back.
// The room is held first (key share), then the project: the order in which the trash (kind, cascading) takes them, so the two never deadlock.
// An old project (its row, or what its old note rows say, not in the tables yet) is moved here first, in the same transaction, by the scripts' own
// functions — so the caller has checked that this person may change it: only then is its company settled. A throw leaves it as it was.
// Never inside another withProject of the same project, and no q · addMessage · model call in fn: those wait outside this transaction.
export async function withProject(threadId, fn) {
  if (!isUuid(threadId)) throw refusal({})
  return transaction(async (run) => {
    const [thread] = await run('select * from pro_threads where id = $1 for key share', [threadId])
    const hold = () => run('select 1 from pro_projects where id = $1 for no key update', [threadId])
    await hold()
    let s = await standingOf(threadId, run)
    if (s.old) {
      // (made meanwhile by another — a server, the backfill: this waits for it, then reads whose it became)
      await addRow(run, thread, config.tenantId)
      await hold()
      s = await standingOf(threadId, run)
    }
    const why = refusal(s)
    if (why) throw why
    const tx = { q: run, project: s.project, threadId: s.project.id, tenantId: s.project.tenant_id }
    if (!tx.project.principles_ready_at) await (await import('./projectNoteStore.js')).movePrinciples(tx)
    if (!tx.project.milestones_ready_at) await (await import('./projectMilestoneStore.js')).moveOne(tx)
    return fn(tx)
  })
}
export async function transaction(fn, { rollback = false } = {}) {
  const c = await pool.connect()
  const run = (sql, params) => c.query(sql, params).then((r) => r.rows)
  let broken = null
  try {
    await run('begin')
    const out = await fn(run)
    await run(rollback ? 'rollback' : 'commit')
    return out
  } catch (e) {
    // (a connection that cannot even roll back is not given back to the pool)
    await run('rollback').catch((x) => { broken = x })
    throw e
  } finally { c.release(broken || undefined) }
}

// ---------- 바뀐 기록 ----------
// One line of what changed (tx: withProject's). byKind 'assistant' | 'person'. detail: { before, after, … } — a change with a `before` (null: there
// was nothing) can be taken back; without one it is only told. revertsId: the change this one takes back — a second time: 409 already_reverted
export async function logChange(tx, { subject, kind, byKind, byUser = null, summary, fromMessageId = null, revertsId = null, detail = null, legacyRowId = null, at = null }) {
  if (revertsId) {
    const [r] = await tx.q('select exists (select 1 from pro_project_changes r where r.reverts_id = c.id) as done from pro_project_changes c where c.id = $1 and c.project_id = $2 and c.subject = $3', [revertsId, tx.threadId, subject])
    if (!r) throw fail(404, L('되돌릴 기록을 찾지 못했어요.', "The change to undo couldn't be found."))
    if (r.done) throw fail(409, L('이미 되돌렸어요.', "It's been undone already."), 'already_reverted')
  }
  // (a message deleted meanwhile, or one of another room: the change is kept without it)
  const [row] = await tx.q(`insert into pro_project_changes(tenant_id, project_id, subject, kind, by_kind, by_user, summary, from_message_id, reverts_id, detail, legacy_row_id, at)
    values ($1, $2, $3, $4, $5, $6, $7, (select id from pro_messages where id = $8 and thread_id = $2), $9, $10, $11, coalesce($12, clock_timestamp())) returning *`,
  [tx.tenantId, tx.threadId, subject, kind, byKind, byUser, clip(summary, 400), isUuid(fromMessageId) ? fromMessageId : null, revertsId, detail === null ? null : JSON.stringify(detail), legacyRowId, at])
  return viewOf({ ...row, reverted: false, current: true })
}
// as the pages read a change: revertable — it has what was before, is not itself an undo, was not undone, and was made in the tables (a change moved
// here from an old note row is only told)
const viewOf = (r) => ({ id: r.id, projectId: r.project_id, subject: r.subject, kind: r.kind, by: r.by_kind, byUser: r.by_user, text: r.summary, fromMessageId: r.from_message_id,
  revertsId: r.reverts_id, detail: r.detail, legacyRowId: r.legacy_row_id, at: r.at, current: !!r.current, reverted: !!r.reverted,
  revertable: !r.legacy_row_id && !r.reverts_id && !r.reverted && !!r.detail && Object.hasOwn(r.detail, 'before') })
const CHANGES = `select c.*, exists (select 1 from pro_project_changes r where r.reverts_id = c.id) as reverted,
    not exists (select 1 from pro_project_changes n where n.project_id = c.project_id and n.subject = c.subject and (n.at, n.id) > (c.at, c.id)) as current
  from pro_project_changes c where c.project_id = $1 and c.tenant_id = $2`
// newest first; subject: one of SUBJECTS or a list of them. run: a transaction's query
export async function historyOf(threadId, { subject = null, limit = 20, run = q } = {}) {
  if (!isUuid(threadId)) return []
  return (await run(`${CHANGES} and ($3::text[] is null or c.subject = any($3)) order by c.at desc, c.id desc limit $4`,
    [threadId, config.tenantId, subject ? [].concat(subject) : null, limit])).map(viewOf)
}
export async function changesByIds(threadId, ids, run = q) {
  const list = [...new Set([].concat(ids || []).map(String))].filter(isUuid).slice(0, 200)
  if (!isUuid(threadId) || !list.length) return []
  return (await run(`${CHANGES} and (c.id = any($3::uuid[]) or c.legacy_row_id = any($3::uuid[])) order by c.at desc, c.id desc`, [threadId, config.tenantId, list])).map(viewOf)
}
// one change of this project (its id, or the old note row's a moved one came from), or null
export const changeById = async (threadId, id, run = q) => (await changesByIds(threadId, [id], run))[0] || null

// ---------- 근거 ----------
// Where something was said (tx: withProject's) → the pro_project_evidence row. Exactly one source: { messageId } — a message of this very room ·
// { mail: { owner, id } } · { file: 'folder:<slug>:<path>' } · { instance: proc_inst_id }. quote: one line, 160 characters. at: when it was said (default now)
export async function addEvidence(tx, { messageId = null, mail = null, file = null, instance = null, quote = null, at = null, name = null, place = null }) {
  const kinds = [messageId && 'message', mail && 'mail', file && 'file', instance && 'instance'].filter(Boolean)
  if (kinds.length !== 1) throw fail(400, L('근거는 한 곳을 가리켜야 해요.', 'Evidence has to point at one source.'), 'evidence')
  if (messageId && !(isUuid(messageId) && (await tx.q('select 1 from pro_messages where id = $1 and thread_id = $2', [messageId, tx.threadId])).length)) {
    throw fail(400, L('이 프로젝트의 메시지만 근거가 될 수 있어요.', "Only this project's messages can be evidence."), 'evidence')
  }
  const [row] = await tx.q(`insert into pro_project_evidence(tenant_id, project_id, source_kind, message_id, mail_owner, mail_id, file_ref, proc_inst_id, quote, at, name, place)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10, now()), $11, $12) returning *`,
  [tx.tenantId, tx.threadId, kinds[0], messageId, mail?.owner ?? null, mail?.id ?? null, file, instance, quote ? clip(quote, 160) : null, at, name ? clip(name, 120) : null, place ? clip(place, 80) : null])
  return row
}

// ---------- 방의 칩 ----------
// The chip that says a change was made (after withProject returned — never inside it): the room's row only points at the change
export const postChangeChip = (userId, threadId, change, { icon = 'check' } = {}) =>
  addMessage(userId, threadId, 'agent', 'chip', { icon, projectChange: { changeId: change.id } })

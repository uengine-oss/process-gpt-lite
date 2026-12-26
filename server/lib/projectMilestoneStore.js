// 프로젝트 마일스톤의 저장(change project-goals-alignment, data-model.md 3.2) — pro_project_milestones 의 행과 lib/projectMilestones.js 가 다루는 목록
// ({items, upTo}) 사이. 읽기는 행에서 목록을 만들고, 쓰기는 앞 목록과 다음 목록의 차이만 행에 옮기고 바뀐 기록(pro_project_changes) 하나를 남긴다.
//   · 항목의 id 는 하나로 보인다: 옮겨 온 항목은 legacy_key(옛 8자 — 이미 만든 알림이 이것으로 이어져 있다), 새 항목은 행의 id(uuid). 뷰
//     pro_current_milestones 의 source.milestone 과 같다. 받는 쪽(findItem)은 옮겨 온 항목의 행 id 도 안다.
//   · 행은 지우지 않는다: 뺀 것은 removed_at(되돌리면 그 행이 돌아온다 — pro_project_milestone_targets 가 가리킨다), 끝낸 것은 done_at.
//   · 근거의 인용은 pro_project_evidence 에만 둔다. 바뀐 기록의 detail 에는 근거 행의 id 만 — 메시지를 지우면 인용이 어디에도 남지 않는다.
//   · 옛 note 행(content.projectMilestones)은 읽기만 한다: 아직 옮기지 않은 프로젝트(milestones_ready_at 이 빔)와 행이 없는 옛 프로젝트. 옮기는
//     것은 스크립트(project-move-milestones.mjs)이거나, 그 프로젝트를 처음 고칠 때 같은 트랜잭션에서(projectStore.js withProject → moveOne) — 읽기는 아무것도 쓰지 않는다.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q } from './supa.js'
import { L } from './lang.js'
import { addEvidence, logChange, oursSql } from './projectStore.js'
import { normalize, sortItems } from './projectMilestones.js'

const SUBJECT = 'milestones'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isUuid = (x) => UUID.test(String(x ?? ''))
const iso = (x) => { const d = new Date(x); return x && !Number.isNaN(d.getTime()) ? d.toISOString() : null }
const NOTE = `kind='note' and jsonb_typeof(content->'projectMilestones') = 'object'`

// ---------- rows → the list ----------
const ROWS = `select m.id, m.legacy_key, m.title, to_char(m.starts_on, 'YYYY-MM-DD') as day, to_char(m.ends_on, 'YYYY-MM-DD') as last, m.kind, m.done_at, m.pinned, m.created_by_kind,
    m.created_by, m.created_at, m.confidence, m.removed_at, m.evidence_id, e.message_id, e.mail_id, e.quote
  from pro_project_milestones m left join pro_project_evidence e on e.id = m.evidence_id where m.project_id = $1 and m.tenant_id = $2`
const idOf = (r) => r.legacy_key || r.id
const fromOf = (e) => (!e?.message_id && !e?.mail_id ? null : { ...(e.message_id ? { messageId: e.message_id } : { mail: e.mail_id }), ...(e.quote ? { text: e.quote } : {}) })
const itemOf = (r) => ({ id: idOf(r), title: r.title, date: r.day, ...(r.last ? { end: r.last } : {}), kind: r.kind, ...(r.done_at ? { done: true } : {}),
  ...(r.confidence === null ? {} : { confidence: Number(r.confidence) }), ...(fromOf(r) ? { from: fromOf(r) } : {}), by: r.created_by_kind, ...(r.pinned ? { pinned: true } : {}),
  at: iso(r.created_at), ...(r.created_by ? { createdBy: r.created_by } : {}) })
const listOf = (rows, upTo) => ({ v: 1, items: sortItems(rows.filter((r) => !r.removed_at).map(itemOf)), ...(upTo ? { upTo } : {}) })
const lastChange = async (threadId, tenant, run) => (await run(`select id, at, by_kind from pro_project_changes where project_id=$1 and tenant_id=$2 and subject='${SUBJECT}'
  order by at desc, id desc limit 1`, [threadId, tenant]))[0] || null

// The list of a project of this owner, or null: not theirs, another company's, or nothing yet (never filled, never written). Writes nothing.
// → { id — the newest change (an old row's id while the project has not moved), list, at }
export async function readList(ownerId, threadId) {
  if (!isUuid(threadId)) return null
  const [t] = await q(`select p.tenant_id, p.milestones_ready_at as ready, p.milestones_read_up_to as up_to,
      case when p.id is null then ${oursSql('t', '$3')} else p.tenant_id = $3 end as here from pro_threads t left join pro_projects p on p.id = t.id
    where t.id=$1 and t.user_id=$2 and t.kind='project'`, [threadId, ownerId, config.tenantId])
  if (!t?.here) return null
  if (!t.ready) {
    const [n] = await q(`select id, content->'projectMilestones' as doc, created_at from pro_messages where thread_id=$1 and ${NOTE} order by created_at desc, id desc limit 1`, [threadId])
    return n ? { id: n.id, list: normalize(n.doc), at: n.created_at } : null
  }
  const [rows, last] = await Promise.all([q(`${ROWS} and m.removed_at is null`, [threadId, t.tenant_id]), lastChange(threadId, t.tenant_id, q)])
  return { id: last?.id || null, list: { ...listOf(rows, t.up_to), updatedAt: iso(last?.at || t.ready), ...(last ? { editedBy: last.by_kind } : {}) }, at: last?.at || t.ready }
}
// the changes of a project that has not moved yet, as its old rows tell them (read only): [{id, at, change}]
export const oldChanges = (threadId, limit, run = q) => run(`select id, created_at as at, content->'projectMilestones'->'change' as change from pro_messages where thread_id=$1 and ${NOTE}
  order by created_at desc, id desc limit $2`, [threadId, limit])

// ---------- writing (tx: withProject's) ----------
// The project as it is under the lock (withProject has moved its old list here, when it had not been).
// → { rows — every row, the removed ones too, list, filled — it has a list already (even an empty one), lastId }
export async function openList(tx) {
  const rows = await tx.q(ROWS, [tx.threadId, tx.tenantId])
  const [p] = await tx.q('select milestones_read_up_to as up_to from pro_projects where id=$1', [tx.threadId])
  return { rows, list: listOf(rows, p.up_to), filled: !!tx.project.milestones_ready_at }
}
// an item by the id people and reminders know, or by its row's
export function findItem(st, id) {
  const r = st.rows.find((x) => !x.removed_at && (idOf(x) === String(id) || x.id === String(id)))
  return r ? st.list.items.find((x) => x.id === idOf(r)) || null : null
}
export const setReadUpTo = (tx, upTo) => (isUuid(upTo) ? tx.q('update pro_projects set milestones_read_up_to=$2 where id=$1', [tx.threadId, upTo]) : null)

// where it was said → the evidence row's id: the one this project has for the same words, else a new one; null — nothing to point at any more (the
// message was deleted, or is not in this room)
async function evidenceOf(tx, from) {
  if (!from?.messageId && !isUuid(from?.mail)) return null
  const [m] = from.messageId ? await tx.q('select created_at from pro_messages where id=$1 and thread_id=$2', [from.messageId, tx.threadId]) : [{ created_at: null }]
  if (!m) return null
  const [have] = await tx.q(`select id from pro_project_evidence where project_id=$1 and tenant_id=$2 and message_id is not distinct from $3::uuid and mail_id is not distinct from $4::text
    and source_kind=$5 and quote is not distinct from $6::text limit 1`, [tx.threadId, tx.tenantId, from.messageId || null, from.messageId ? null : from.mail, from.messageId ? 'message' : 'mail', from.text || null])
  if (have) return have.id
  const [{ owner }] = await tx.q('select user_id as owner from pro_threads where id=$1', [tx.threadId])
  return (await addEvidence(tx, { ...(from.messageId ? { messageId: from.messageId } : { mail: { owner, id: from.mail } }), quote: from.text || null, at: m.created_at })).id
}
const sameFrom = (a, b) => (a?.messageId || a?.mail || '') === (b?.messageId || b?.mail || '') && (a?.text || '') === (b?.text || '')
const same = (a, b) => a.title === b.title && a.date === b.date && (a.end || '') === (b.end || '') && a.kind === b.kind && !!a.done === !!b.done && !!a.pinned === !!b.pinned && a.by === b.by
  && (a.createdBy || '') === (b.createdBy || '') && (a.confidence ?? null) === (b.confidence ?? null) && sameFrom(a.from, b.from)
// an item as the change's record keeps it: its evidence by id (never the quote), when it was done
const recordOf = (r) => { const { from, ...x } = itemOf(r); return { ...x, ...(r.evidence_id ? { evidence: r.evidence_id } : {}), ...(r.done_at ? { doneAt: iso(r.done_at) } : {}) } }

// The next list onto the rows: only what differs from st.list. doneAt: Map(item id → when it was done, when known).
// → { before, after } — the touched items as they were and as they are (the change's record)
export async function putList(tx, st, next, { doneAt = new Map() } = {}) {
  const was = new Map(st.list.items.map((x) => [x.id, x]))
  const will = new Map(next.items.map((x) => [x.id, x]))
  const rowOf = (id) => st.rows.find((r) => idOf(r) === id)
  const gone = [...was.keys()].filter((id) => !will.has(id))
  const edited = next.items.filter((x) => was.has(x.id) && !same(was.get(x.id), x))
  const fresh = next.items.filter((x) => !was.has(x.id))
  const before = [...gone, ...edited.map((x) => x.id)].map((id) => recordOf(rowOf(id)))
  // (the changed rows step out too while the days are written: two milestones of one name may move onto each other's day)
  if (before.length) await tx.q('update pro_project_milestones set removed_at=now() where project_id=$1 and id = any($2::uuid[])', [tx.threadId, [...gone, ...edited.map((x) => x.id)].map((id) => rowOf(id).id)])
  for (const x of [...edited, ...fresh]) {
    const r = rowOf(x.id)
    const evidence = r?.evidence_id && sameFrom(fromOf(r), x.from) ? r.evidence_id : await evidenceOf(tx, x.from)
    const v = [x.title, x.date, x.end || null, x.kind, x.done ? doneAt.get(x.id) || iso(r?.done_at) || new Date().toISOString() : null, !!x.pinned, x.by, x.createdBy || null, evidence, x.confidence ?? null]
    if (r) {
      await tx.q(`update pro_project_milestones set title=$3, starts_on=$4, ends_on=$5, kind=$6, done_at=$7, pinned=$8, created_by_kind=$9, created_by=$10, evidence_id=$11, confidence=$12,
        removed_at=null where project_id=$1 and id=$2`, [tx.threadId, r.id, ...v])
    } else {
      await tx.q(`insert into pro_project_milestones(tenant_id, project_id, id, legacy_key, title, starts_on, ends_on, kind, done_at, pinned, created_by_kind, created_by, evidence_id, confidence, created_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,coalesce($15::timestamptz, now()))`,
      [tx.tenantId, tx.threadId, isUuid(x.id) ? x.id : crypto.randomUUID(), isUuid(x.id) ? null : x.id, ...v, x.at || null])
    }
  }
  st.rows = await tx.q(ROWS, [tx.threadId, tx.tenantId])
  const touched = new Set([...edited, ...fresh].map((x) => x.id))
  return { before, after: st.rows.filter((r) => !r.removed_at && touched.has(idOf(r))).map(recordOf) }
}

// One change of the list: the rows, the project's marks (it has a list now; how far the conversation was read) and the change's record.
// log: { kind, byKind, byUser?, summary, fromMessageId?, revertsId? } or null — nothing to tell (a fill that found nothing)
// → { id — the change's, list, at, change }
export async function commitList(tx, st, next, { upTo, log = null, doneAt } = {}) {
  let detail
  try { detail = await putList(tx, st, next, { doneAt }) } catch (e) {
    // (the database holds two names as one that this server told apart)
    if (e.code === '23505') throw Object.assign(new Error(L('같은 마일스톤이 이미 있어요.', 'That milestone is there already.')), { status: 409, code: 'same' })
    throw e
  }
  const [p] = await tx.q(`update pro_projects set milestones_ready_at = coalesce(milestones_ready_at, now()), milestones_read_up_to = coalesce($2::uuid, milestones_read_up_to) where id=$1
    returning milestones_read_up_to as up_to, milestones_ready_at as ready`, [tx.threadId, isUuid(upTo) ? upTo : null])
  const change = log ? await logChange(tx, { subject: SUBJECT, detail, ...log }) : null
  st.list = { ...listOf(st.rows, p.up_to), updatedAt: iso(change?.at || p.ready), ...(change ? { editedBy: change.by } : {}) }
  return { id: change?.id || null, list: st.list, at: change?.at || p.ready, change }
}
// What a change did, from its record, on the list as it is now: {added, removed, changed} for undoOn, and when its items had been done. An item that
// got its old-style id since (exported back once) is found by either.
export async function recordedChange(tx, st, detail) {
  const nowId = (id) => { const r = st.rows.find((x) => x.id === id || x.legacy_key === id); return r ? idOf(r) : id }
  const said = [...new Set([...(detail.before || []), ...(detail.after || [])].map((x) => x.evidence).filter(isUuid))]
  const quotes = new Map((said.length ? await tx.q('select id, message_id, mail_id, quote from pro_project_evidence where project_id=$1 and id = any($2::uuid[])', [tx.threadId, said]) : []).map((e) => [e.id, fromOf(e)]))
  const doneAt = new Map()
  const back = (x) => {
    const { evidence, doneAt: at, ...item } = x
    if (at) doneAt.set(nowId(x.id), at)
    return { ...item, id: nowId(x.id), ...(quotes.get(evidence) ? { from: quotes.get(evidence) } : {}) }
  }
  const after = (detail.after || []).map(back), before = (detail.before || []).map(back)
  return { added: after.filter((x) => !before.some((y) => y.id === x.id)), removed: before.filter((x) => !after.some((y) => y.id === x.id)),
    changed: before.map((x) => ({ before: x, after: after.find((y) => y.id === x.id) })).filter((c) => c.after), doneAt }
}

// ---------- the old rows → the tables, and back (server/scripts/project-*-milestones*.mjs) ----------
// tx: withProject's or runOverProjects' — the project's own company (tx.tenantId), never the request's.
// moveOne → 'moved' · 'already' · 'nothing' (no old list: it stays unfilled, so its first opening fills it as before) · 'undecided'
// The newest row's items become the rows, every row's change a record (told, not taken back). A project moved, exported back and moved again
// keeps its rows: what the old server changed meanwhile is written onto them.
export async function moveOne(tx) {
  if (!tx.project) return 'undecided'
  if (tx.project.milestones_ready_at) return 'already'
  const notes = await tx.q(`select id, content->'projectMilestones' as doc, created_at from pro_messages where thread_id=$1 and ${NOTE} order by created_at desc, id desc`, [tx.threadId])
  if (!notes.length) return 'nothing'
  const rows = await tx.q(ROWS, [tx.threadId, tx.tenantId])
  // (when each was finished: the change that said so, else the last time the list was written)
  const doc = normalize(notes[0].doc)
  const doneAt = new Map()
  for (const x of doc.items.filter((i) => i.done)) {
    const c = notes.find((n) => (n.doc.change?.changed || []).some((y) => y.after?.id === x.id && y.after.done === true && y.before?.done !== true))
    doneAt.set(x.id, iso(c?.doc.change.at) || iso(c?.created_at) || iso(doc.updatedAt) || iso(notes[0].created_at))
  }
  await putList(tx, { rows, list: listOf(rows) }, { ...doc, items: doc.items.map((x) => ({ ...x, at: x.at || iso(notes[0].created_at) })) }, { doneAt })
  const moved = new Map((await tx.q(`select id, legacy_row_id, reverts_id from pro_project_changes where project_id=$1 and subject='${SUBJECT}' and legacy_row_id is not null`, [tx.threadId])).map((r) => [r.legacy_row_id, r.id]))
  const undone = new Set()
  for (const n of [...notes].reverse()) {
    const c = n.doc.change
    if (!c || typeof c !== 'object' || moved.has(n.id)) continue
    const bare = (x) => { const { from, ...rest } = x || {}; return rest }
    const list = (x) => (Array.isArray(x) ? x : [])
    const of = c.of && !undone.has(c.of) ? moved.get(c.of) || null : null
    if (of) undone.add(c.of)
    const row = await logChange(tx, { subject: SUBJECT, kind: String(c.kind || 'saved'), byKind: c.by === 'person' ? 'person' : 'assistant', byUser: isUuid(c.who) ? c.who : null,
      summary: String(c.text || '') || L('마일스톤을 저장했어요', 'Saved the milestones'), fromMessageId: c.from?.messageId || null, revertsId: of, legacyRowId: n.id, at: iso(c.at) || n.created_at,
      detail: { before: [...list(c.removed), ...list(c.changed).map((y) => y?.before)].map(bare), after: [...list(c.added), ...list(c.changed).map((y) => y?.after)].map(bare) } })
    moved.set(n.id, row.id)
  }
  await tx.q('update pro_projects set milestones_ready_at=now(), milestones_read_up_to=$2 where id=$1', [tx.threadId, doc.upTo || null])
  tx.project = { ...tx.project, milestones_ready_at: new Date() }
  return 'moved'
}

// exportOne — the way back: the list as it is now, as ONE old row the old server reads, and the project marked as not moved (the reminders read that
// row). The old server knows 8-character ids only: a new item gets one, and its plan in the reminders follows, so nothing is told twice.
// → 'exported' · 'nothing' (not in the tables)
export async function exportOne(tx) {
  if (!tx.project?.milestones_ready_at) return 'nothing'
  const rows = await tx.q(ROWS, [tx.threadId, tx.tenantId])
  const taken = new Set(rows.map((r) => r.legacy_key).filter(Boolean))
  for (const r of rows.filter((x) => !x.legacy_key)) {
    let key = r.id.slice(0, 8)
    while (taken.has(key)) key = crypto.randomBytes(4).toString('hex')
    taken.add(key)
    await tx.q('update pro_project_milestones set legacy_key=$2 where id=$1', [r.id, key])
    await tx.q(`update pro_agenda_items set source = jsonb_set(source, '{milestone}', to_jsonb($4::text)) where tenant_id=$1 and source_kind='project' and source->>'project'=$2 and source->>'milestone'=$3`,
      [tx.tenantId, tx.threadId, r.id, key])
    r.legacy_key = key
  }
  const last = await lastChange(tx.threadId, tx.tenantId, tx.q)
  const doc = { ...listOf(rows, tx.project.milestones_read_up_to), updatedAt: iso(last?.at || tx.project.milestones_ready_at), editedBy: last?.by_kind || 'assistant' }
  await tx.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'system', 'note', $2)`, [tx.threadId, { projectMilestones: doc }])
  await tx.q('update pro_projects set milestones_ready_at=null where id=$1', [tx.threadId])
  return 'exported'
}
export const exportIds = async (only = null) => (await q('select id from pro_projects where milestones_ready_at is not null and ($1::uuid is null or id=$1) order by created_at, id', [only])).map((r) => r.id)

// purgeOne — the old rows of a project that moved at least `days` ago, once everything they hold is in the tables: every item of the newest row, and
// every change. → 'purged' · 'nothing' · 'too_soon' · 'not_covered' (kept: look at it) · 'not_moved'
export async function purgeOne(tx, { days = 30 } = {}) {
  const ready = tx.project?.milestones_ready_at
  const notes = await tx.q(`select id, content->'projectMilestones' as doc, created_at from pro_messages where thread_id=$1 and ${NOTE} order by created_at desc, id desc`, [tx.threadId])
  if (!notes.length) return 'nothing'
  if (!ready) return 'not_moved'
  if (Date.now() - new Date(ready).getTime() < days * 86400000) return 'too_soon'
  const keys = new Set((await tx.q('select legacy_key from pro_project_milestones where project_id=$1 and legacy_key is not null', [tx.threadId])).map((r) => r.legacy_key))
  const told = new Set((await tx.q(`select legacy_row_id from pro_project_changes where project_id=$1 and subject='${SUBJECT}' and legacy_row_id is not null`, [tx.threadId])).map((r) => r.legacy_row_id))
  const covered = new Date(notes[0].created_at) <= new Date(ready) && normalize(notes[0].doc).items.every((x) => keys.has(x.id)) && notes.every((n) => !n.doc.change || told.has(n.id))
  if (!covered) return 'not_covered'
  await tx.q('delete from pro_messages where thread_id=$1 and id = any($2::uuid[])', [tx.threadId, notes.map((n) => n.id)])
  return 'purged'
}
// the ids purge looks at, and the question to ask before and after it: how many projects still have old rows, by where they stand
export const noteIds = async (only = null) => (await q(`select distinct thread_id as id from pro_messages where ${NOTE} and ($1::uuid is null or thread_id=$1) order by thread_id`, [only])).map((r) => r.id)
export const PURGE_CHECK = `select case when p.id is null then 'undecided' when p.milestones_ready_at is null then 'not_moved' when p.milestones_ready_at > now() - interval '30 days' then 'too_soon'
    else 'ready' end as state, count(distinct m.thread_id)::int as projects, count(*)::int as rows
  from pro_messages m left join pro_projects p on p.id = m.thread_id where m.kind='note' and jsonb_typeof(m.content->'projectMilestones') = 'object' group by 1 order by 1`

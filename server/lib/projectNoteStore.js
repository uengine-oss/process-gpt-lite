// 프로젝트 원칙의 저장(change project-goals-alignment, data-model.md 3.0 · 3.4) — pro_projects(목적) · pro_project_principles(만들 것 · 지킬 것 · 정한 것 ·
// 브라우저 습관) · pro_project_tools(쓰는 도구)의 행과, lib/projectNote.js 가 다루는 계획 한 벌({intent, deliverables, tools, …}) 사이.
//   · 읽기(planRow · plansOf)는 한 문장으로 행에서 계획을 만든다. 쓰기(writePlan)는 다음 계획과 행의 차이만 옮기고 바뀐 기록(pro_project_changes,
//     subject principles) 하나를 남긴다 — withProject 의 tx 안에서만. 계획의 판(id)은 가장 새 기록의 id 다.
//   · 행은 지우지 않는다: 뺀 것은 removed_at, 다시 들어오면 그 행이 돌아온다. 사람이 뺀 습관(removed_by_kind 'person')이 계획의 habitsOff 다.
//   · 바뀐 기록의 detail: { intent, added, removed — 한 일, before · after — 앞 · 뒤의 계획 }. 어느 메시지에서 왔는지는 from_message_id 만 두고 글은
//     읽을 때 메시지에서 가져온다(메시지를 지우면 기록에도 남지 않는다).
//   · 옛 note 행(content.projectNote)은 읽기만 한다: 행이 없는 옛 프로젝트와 아직 옮기지 않은 프로젝트(principles_ready_at 이 빔). 옮기는
//     것은 스크립트(project-move-principles.mjs)이거나 그 프로젝트를 처음 고칠 때 같은 트랜잭션에서(projectStore.js withProject → movePrinciples). 읽기는 아무것도 쓰지 않는다.
import { config } from '../config.js'
import { q } from './supa.js'
import { L } from './lang.js'
import { logChange, oursSql } from './projectStore.js'
import { normalize, sameHabit } from './projectNote.js'

export const SUBJECT = 'principles'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const uuid = (x) => (UUID.test(String(x ?? '')) ? String(x) : null)
const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
const iso = (v) => (v && !Number.isNaN(new Date(v).getTime()) ? new Date(v).toISOString() : null)
// the plan's lists and their rows' kind
const KIND = { deliverables: 'deliverable', constraints: 'constraint', decisions: 'decision', habits: 'habit' }
export const NOTE = `kind='note' and jsonb_typeof(content->'projectNote') = 'object'`

// a stored plan in shape, its tools' names as they were checked when written (an agent skill's name, a skill this machine does not have)
export const inShape = (raw) => normalize(raw, { refs: new Set((Array.isArray(raw?.tools) ? raw.tools : []).map((t) => String(t?.ref || '').trim()).filter(Boolean)) })

// ---------- rows → the plan ----------
// t: the room · w: its row, any company's · p: the same row, of the company given ($1) only · here: this company's, with a row or (an old one) without · old: the newest old note row, while nothing moved
const PLAN = `select t.id as thread_id, t.title, case when w.id is null then ${oursSql('t', '$1')} else p.id is not null end as here, p.principles_ready_at as ready, p.purpose, p.purpose_pinned, p.read_up_to,
    (select coalesce(json_agg(x order by x.removed_at, x.ord, x.id), '[]') from pro_project_principles x where x.project_id = p.id and x.tenant_id = p.tenant_id
      and (x.removed_at is null or (x.kind = 'habit' and x.removed_by_kind = 'person'))) as principles,
    (select coalesce(json_agg(x order by x.ord, x.id), '[]') from pro_project_tools x where x.project_id = p.id and x.tenant_id = p.tenant_id and x.removed_at is null) as tools,
    (select json_build_object('id', c.id, 'by', c.by_kind, 'at', c.at, 'old', c.legacy_row_id) from pro_project_changes c where c.project_id = p.id and c.tenant_id = p.tenant_id
      and c.subject = '${SUBJECT}' order by c.at desc, c.id desc limit 1) as last,
    case when w.id is null or (p.id is not null and p.principles_ready_at is null) then (select json_build_object('id', m.id, 'at', m.created_at, 'note', m.content->'projectNote')
      from pro_messages m where m.thread_id = t.id and m.${NOTE.replace('(content', '(m.content')} order by m.created_at desc, m.id desc limit 1) end as old
  from pro_threads t left join pro_projects w on w.id = t.id left join pro_projects p on p.id = t.id and p.tenant_id = $1`
const why = (r) => ({ ...(r.why ? { why: r.why } : {}), ...(r.applies_when ? { how_to_apply: r.applies_when } : {}), ...(r.modified_at ? { modified: iso(r.modified_at) } : {}) })
const pin = (r) => (r.pinned ? { pinned: true } : {})
const habitOf = (r) => ({ text: r.text, ...(r.site ? { site: r.site } : {}), ...(r.how ? { how: r.how } : {}),
  // (when it came is known when anything of where it came from is)
  ...(r.by_user ? { by: r.by_user } : {}), ...(r.by_user || r.how || r.task ? { at: iso(r.created_at) } : {}), ...(r.task ? { task: r.task } : {}), ...why(r), ...pin(r) })
function rawOf(r) {
  const live = (kind) => r.principles.filter((x) => x.kind === kind && !x.removed_at)
  const texts = (kind) => live(kind).map((x) => ({ text: x.text, ...pin(x) }))
  return { v: 1, intent: r.purpose || '', ...(r.purpose_pinned ? { intentPinned: true } : {}), deliverables: texts('deliverable'),
    tools: r.tools.map((t) => ({ name: t.name, kind: t.kind || 'service', ref: t.ref || '', how: t.how || '', ...why(t), ...pin(t) })),
    constraints: texts('constraint'), decisions: texts('decision'), habits: live('habit').map(habitOf),
    habitsOff: r.principles.filter((x) => x.kind === 'habit' && x.removed_at).map((x) => ({ text: x.text, ...(x.site ? { site: x.site } : {}) })),
    ...(r.read_up_to ? { upTo: r.read_up_to } : {}), updatedAt: iso(r.last?.at || r.ready), ...(r.last ? { editedBy: r.last.by } : {}) }
}
// → { thread, title, raw, id, at, oldId }, or null: another company's, or nothing yet (never filled, never written)
function planOf(r) {
  if (!r?.here) return null
  const base = { thread: r.thread_id, title: r.title }
  if (r.ready) return { ...base, raw: rawOf(r), id: r.last?.id || null, at: new Date(r.last?.at || r.ready), oldId: r.last?.old || null }
  return r.old ? { ...base, raw: r.old.note, id: r.old.id, at: new Date(r.old.at), oldId: r.old.id } : null
}
// one room's plan. owner: only when the room is theirs · project: only a project that is not in the trash
export async function planRow(threadId, { owner = null, run = q, tenant = config.tenantId } = {}) {
  if (!uuid(threadId)) return null
  const [r] = await run(`${PLAN} where t.id = $2 and t.kind = 'project' and ($3::uuid is null or t.user_id = $3)`, [tenant, threadId, owner])
  return planOf(r)
}
// the plans of a person's own latest projects (lib/personWays.js)
export async function plansOf(userId, { limit = 40, run = q } = {}) {
  const rows = await run(`${PLAN} where t.id in (select x.id from pro_threads x left join pro_projects y on y.id = x.id where x.user_id = $2 and x.kind = 'project'
    and (y.tenant_id = $1 or (y.id is null and ${oursSql('x', '$1')})) order by x.updated_at desc nulls last limit $3) order by t.id`, [config.tenantId, userId, limit])
  return rows.map(planOf).filter(Boolean)
}
// the changes of a project that has not moved, as its old rows tell them (read only), newest first
export const oldChanges = (threadId, limit, run = q) => run(`select id, created_at as at, content->'projectNote'->'change' as change, content->'projectNote'->>'editedBy' as by
  from pro_messages where thread_id = $1 and ${NOTE} order by created_at desc, id desc limit $2`, [threadId, limit])

// ---------- the plan → rows (tx: withProject's, or a script's) ----------
// The project's plan under the lock (withProject has moved it here, when it had not been). → { id, note, at, oldId }, or null (nothing yet)
export async function openPlan(tx) {
  const [r] = await tx.q(`${PLAN} where t.id = $2`, [tx.tenantId, tx.threadId])
  const p = planOf(r)
  return p ? { id: p.id, note: normalize(p.raw), at: p.at, oldId: p.oldId } : null
}
const differs = (row, want) => Object.entries(want).some(([k, v]) => (row[k] instanceof Date || k.endsWith('_at') ? iso(row[k]) !== iso(v) : (row[k] ?? null) !== (v ?? null)))
async function put(tx, table, row, want) {
  const cols = Object.keys(want)
  if (row) {
    if (differs(row, want)) await tx.q(`update ${table} set ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')} where id = $1 and tenant_id = $2`, [row.id, tx.tenantId, ...Object.values(want)])
    return
  }
  await tx.q(`insert into ${table}(tenant_id, project_id, ${cols.join(', ')}) values ($1, $2, ${cols.map((_, i) => `$${i + 3}`).join(', ')})`, [tx.tenantId, tx.threadId, ...Object.values(want)])
}
// the rows as the plan says, the difference only. by: who changed it ('person' | 'assistant') · user: that person · from: the message it came from
async function writeRows(tx, note, { by, user = null, from = null }) {
  const now = new Date().toISOString()
  const source = uuid(from) ? (await tx.q('select id from pro_messages where id = $1 and thread_id = $2', [from, tx.threadId]))[0]?.id || null : null
  const rows = await tx.q('select * from pro_project_principles where project_id = $1 and tenant_id = $2 order by removed_at desc nulls first, ord', [tx.threadId, tx.tenantId])
  const kept = new Set()
  // (a row that is there first, else the one taken out last: it comes back)
  const take = (list, eq) => { const r = list.find((x) => !kept.has(x.id) && eq(x)); if (r) kept.add(r.id); return r || null }
  for (const [key, kind] of Object.entries(KIND)) {
    const mine = rows.filter((r) => r.kind === kind)
    for (const [ord, x] of note[key].entries()) {
      const row = take(mine, (r) => (kind === 'habit' ? sameHabit(r, x) : same(r.text, x.text)))
      const fresh = !row || !!row.removed_at
      await put(tx, 'pro_project_principles', row, { kind, text: x.text, ord, pinned: !!x.pinned, removed_at: null, removed_by_kind: null,
        ...(kind === 'habit' ? { site: x.site || null, how: x.how || null, task: x.task || null, why: x.why || null, applies_when: x.how_to_apply || null, modified_at: x.modified || null,
          by_kind: x.how ? 'assistant' : 'person', by_user: uuid(x.by), created_at: x.at || (row ? row.created_at : now) }
          : fresh ? { by_kind: by, by_user: by === 'person' ? user : null } : {}),
        ...(fresh ? { from_message_id: source } : {}) })
    }
  }
  // what is not in the plan any more: taken out. A habit in habitsOff — by the person (not learned again); any other habit row is only out
  const off = [...(note.habitsOff || [])]
  const wasOff = new Set()
  for (const r of rows.filter((x) => !kept.has(x.id))) {
    const i = r.kind === 'habit' ? off.findIndex((h) => sameHabit(h, r)) : -1
    if (i >= 0) wasOff.add(i)
    const who = r.kind === 'habit' ? (i >= 0 ? 'person' : 'assistant') : r.removed_at ? r.removed_by_kind : by
    await put(tx, 'pro_project_principles', r, { removed_at: r.removed_at && (r.kind !== 'habit' || r.removed_by_kind === who) ? r.removed_at : now, removed_by_kind: who })
  }
  for (const [ord, h] of off.entries()) {
    if (!wasOff.has(ord)) await put(tx, 'pro_project_principles', null, { kind: 'habit', text: h.text, site: h.site || null, ord, by_kind: 'assistant', removed_at: now, removed_by_kind: 'person' })
  }
  const tools = await tx.q('select * from pro_project_tools where project_id = $1 and tenant_id = $2 order by removed_at desc nulls first, ord', [tx.threadId, tx.tenantId])
  for (const [ord, t] of note.tools.entries()) {
    await put(tx, 'pro_project_tools', take(tools, (r) => same(r.name, t.name)), { name: t.name, kind: t.kind, ref: t.ref || null, how: t.how || null, why: t.why || null, applies_when: t.how_to_apply || null,
      modified_at: t.modified || null, pinned: !!t.pinned, ord, removed_at: null })
  }
  for (const r of tools) if (!kept.has(r.id) && !r.removed_at) await put(tx, 'pro_project_tools', r, { removed_at: now })
  await tx.q(`update pro_projects set purpose = $3, purpose_pinned = $4, read_up_to = $5, principles_ready_at = coalesce(principles_ready_at, now()) where id = $1 and tenant_id = $2`,
    [tx.threadId, tx.tenantId, note.intent || null, !!note.intentPinned, uuid(note.upTo)])
}
// a plan as a change keeps it — what a revert goes back to, what a sheet opened on it is compared with (habitsOff is the record of now: never gone
// back to — lib/projectNote.js offAfter)
const snapshot = (note) => { const { habitsOff: _o, upTo: _u, updatedAt: _t, editedBy: _e, ...n } = inShape(note); return n }
// The plan is this one now, by one change (lib/projectNote.js changeOf; none: it is only told that it was saved). cur: openPlan's.
// → { id, note, at, change }
export async function writePlan(tx, cur, note, { editedBy = 'assistant', upTo, change = null, user = null } = {}) {
  const next = { ...normalize(note), upTo: upTo !== undefined ? upTo : note?.upTo || null }
  const by = change?.by || editedBy
  await writeRows(tx, next, { by, user, from: change?.from?.messageId || null })
  tx.project.principles_ready_at ||= new Date()
  const row = await logChange(tx, { subject: SUBJECT, kind: change?.kind || 'saved', byKind: by, byUser: by === 'person' ? user : null, summary: change?.text || L('원칙을 저장했어요', 'Saved the principles'),
    fromMessageId: change?.from?.messageId || null, revertsId: change?.of || null,
    detail: { ...(change ? { intent: change.intent, added: change.added, removed: change.removed, before: cur ? snapshot(cur.note) : null } : {}), after: snapshot(next) } })
  const p = await openPlan(tx)
  return { id: p.id, note: p.note, at: p.at, change: row }
}
// the plan's model read up to this message (no change: the plan's id stays)
export const readUpTo = (tx, upTo) => (uuid(upTo) ? tx.q('update pro_projects set read_up_to = $3 where id = $1 and tenant_id = $2 and principles_ready_at is not null', [tx.threadId, tx.tenantId, upTo]) : null)

// ---------- old note rows (scripts, and a project's first write) ----------
// The newest old row's plan into the rows, every old row's change into the changes — once (principles_ready_at says so). The old rows stay as they
// are. 'ready' (moved before, or made here) · 'moved' · 'nothing' (no old row: its first turn fills it in, as ever)
// (what an export back left here is replaced: from then on the old rows were the plan)
export async function movePrinciples(tx) {
  if (!tx.project) return 'undecided'
  if (tx.project.principles_ready_at) return 'ready'
  const old = await tx.q(`select id, created_at::text as at, content->'projectNote' as note from pro_messages where thread_id = $1 and ${NOTE} order by created_at, id`, [tx.threadId])
  if (!old.length) return 'nothing'
  const now = inShape(old.at(-1).note)
  await tx.q('delete from pro_project_principles where project_id = $1', [tx.threadId])
  await tx.q('delete from pro_project_tools where project_id = $1', [tx.threadId])
  await writeRows(tx, now, { by: 'assistant' })
  // (an item the person set: pinned)
  await tx.q(`update pro_project_principles set by_kind = 'person' where project_id = $1 and kind <> 'habit' and pinned`, [tx.threadId])
  const have = new Map((await tx.q('select id, legacy_row_id from pro_project_changes where project_id = $1 and subject = $2 and legacy_row_id is not null', [tx.threadId, SUBJECT])).map((r) => [r.legacy_row_id, r.id]))
  const undone = new Set((await tx.q('select reverts_id from pro_project_changes where project_id = $1 and reverts_id is not null', [tx.threadId])).map((r) => r.reverts_id))
  for (const r of old) {
    if (have.has(r.id)) continue
    const c = r.note.change || {}
    const of = have.get(c.of) || null
    const by = c.by || r.note.editedBy
    const row = await logChange(tx, { subject: SUBJECT, kind: c.kind || 'saved', byKind: by === 'person' ? 'person' : 'assistant', summary: c.text || L('원칙을 저장했어요', 'Saved the principles'),
      fromMessageId: c.from?.messageId || null, revertsId: of && !undone.has(of) ? of : null, legacyRowId: r.id, at: r.at,
      detail: { ...(r.note.change ? { intent: c.intent || null, added: c.added || {}, removed: c.removed || {} } : {}), after: snapshot(r.note) } })
    if (row.revertsId) undone.add(row.revertsId)
    have.set(r.id, row.id)
  }
  tx.project = { ...tx.project, principles_ready_at: new Date() }
  return 'moved'
}
// Back to the old server: the plan as it is now, as one note row it reads. principles_ready_at is empty again, so this server reads that row too, and
// the next move takes it. 'exported' · 'nothing' (not moved: the old rows are the plan already)
export async function exportPrinciples(tx) {
  if (!tx.project?.principles_ready_at) return 'nothing'
  const [r] = await tx.q(`${PLAN} where t.id = $2`, [tx.tenantId, tx.threadId])
  const [c] = await tx.q(`select * from pro_project_changes where project_id = $1 and subject = $2 order by at desc, id desc limit 1`, [tx.threadId, SUBJECT])
  const said = c?.from_message_id ? (await tx.q(`select left(content->>'text', 160) as text from pro_messages where id = $1`, [c.from_message_id]))[0]?.text : null
  const change = c ? { kind: c.kind, by: c.by_kind, at: iso(c.at), text: c.summary, prevId: null, ...(c.from_message_id ? { from: { messageId: c.from_message_id, text: said || '' } } : {}),
    intent: c.detail?.intent || null, added: c.detail?.added || {}, removed: c.detail?.removed || {} } : null
  await tx.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'system', 'note', $2, clock_timestamp())`,
    [tx.threadId, { projectNote: { ...inShape(rawOf(r)), ...(change ? { change } : {}) } }])
  await tx.q('update pro_projects set principles_ready_at = null where id = $1', [tx.threadId])
  tx.project = { ...tx.project, principles_ready_at: null }
  return 'exported'
}
// The old rows of a project moved more than `days` ago (a person runs it, never the server): only when each of them is in the changes. One that is
// not — an old server wrote after the move — keeps them all. 'purged' · 'recent' · 'unmoved_rows' · 'nothing'
export async function purgeOld(tx, { days = 30 } = {}) {
  const [s] = await tx.q(`select count(*)::int as n, count(*) filter (where c.id is null)::int as unmoved, (select principles_ready_at < now() - make_interval(days => $3) from pro_projects where id = $1) as due
    from pro_messages m left join pro_project_changes c on c.project_id = m.thread_id and c.subject = $2 and c.legacy_row_id = m.id where m.thread_id = $1 and m.${NOTE.replace('(content', '(m.content')}`, [tx.threadId, SUBJECT, days])
  if (!tx.project?.principles_ready_at || !s.n) return 'nothing'
  if (!s.due) return 'recent'
  if (s.unmoved) return 'unmoved_rows'
  await tx.q(`delete from pro_messages where thread_id = $1 and ${NOTE}`, [tx.threadId])
  return 'purged'
}

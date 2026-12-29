// 목표 보드의 저장 — 테이블의 행과 보드(server/shared/boardOps.js 가 다루는 것, GET /api/threads/:id/board 의 답) 사이 (change goals-board; SQL 107).
// 줄 · 단계 · 체크 · 판정은 목표(lib/projectGoalStore.js load)가 읽은 것을 그대로 쓰고, 여기서는 보드만의 것(과제 · 서술 · 담당 · 날짜)을 더 읽는다.
//   · 줄 일곱은 늘 있다. 행이 없는 줄은 id 가 그 줄의 key 이고, 처음 저장할 때 행이 생긴다(layRows).
//   · 체크를 옮기면 그 행의 단계만 바뀐다. 판정 기록 · 근거는 체크를 가리키므로 저절로 따라간다.
//   · 지우지 않는다: 뺀 체크는 retired_at, 뺀 과제는 removed_at. 되돌리면 그 행이 돌아온다.
import crypto from 'node:crypto'
import { q } from './supa.js'
import { areaOf, viewOf } from './projectMethods.js'
import { addEvidence } from './projectStore.js'
import { load } from './projectGoalStore.js'
import { derive, diffOf, isTemp } from '../shared/boardOps.js'

const uid = () => crypto.randomUUID()
const whoOf = (user, text, people) => (user || text ? { ...(user ? { userId: user } : {}), text: (user && people.find((p) => p.id === user)?.name) || text || '' } : null)

export async function extrasOf(run, threadId, tenantId) {
  const initiatives = await run('select *, starts_on::text as starts_on, due_on::text as due_on from pro_project_initiatives where project_id=$1 and tenant_id=$2 order by ord, created_at, id', [threadId, tenantId])
  const abouts = await run(`select x.initiative_id as initiative, x.project_alpha_state_id as state, x.about from pro_project_initiative_states x join pro_project_initiatives i on i.id = x.initiative_id
    where i.project_id=$1 and x.tenant_id=$2`, [threadId, tenantId])
  const milestones = await run(`select coalesce(legacy_key, id::text) as id, title, starts_on::text as date, ends_on::text as end, done_at is not null as done from pro_project_milestones
    where project_id=$1 and tenant_id=$2 and removed_at is null order by starts_on, coalesce(ends_on, starts_on), title`, [threadId, tenantId])
  return { initiatives, abouts, milestones }
}
// (the goals first, then the rest: what is newer in between comes with the older number, and a save on it is refused — never the other way round)
export const readRows = async (threadId, tenantId, run = q) => { const st = await load(run, threadId, tenantId); return { st, x: await extrasOf(run, threadId, tenantId) } }

// The frame with nothing on it: the method's rows and levels
const frameWire = (w, en) => ({ id: w.key, key: w.key, view: w.view, title: en ? w.en : w.ko, frame: en ? w.en : w.ko, renamed: false,
  levels: w.levels[en ? 'en' : 'ko'].map((name, i) => ({ id: `${w.key}.${i + 1}`, n: i + 1, name, about: null, abouts: {}, checks: [] })) })
const pub = ({ rejected, confidence, ...c }) => c
const isSet = (st) => !!st && !st.isDraft && (st.doc.goals.length > 0 || st.doc.wires.length > 0)

// → { board, gone: what was taken out (undoOn), missing: the frame's rows that are not rows yet }. set false (nothing set yet, or only a draft the AI
// found): the bare frame
export function toBoard(st, x, { R, en = false, people = [], milestones = x.milestones, set = isSet(st) } = {}) {
  const live = set ? x.initiatives.filter((i) => !i.removed_at) : [], ids = new Set(live.map((i) => i.id)), gone = new Map(), wires = []
  const initiative = (i) => ({ id: i.id, title: i.title, about: i.about, lead: whoOf(i.lead_user, i.lead_text, people), starts: i.starts_on, due: i.due_on, ...(st.ev.get(i.evidence_id) ? { from: st.ev.get(i.evidence_id) } : {}) })
  const check = ({ row, doc }) => ({ ...pub(doc), initiative: ids.has(row.initiative_id) ? row.initiative_id : null, assignee: whoOf(row.assignee_user, row.assignee_text, people),
    starts: row.starts_on || null, due: row.due_on || null, ...(st.ev.get(row.evidence_id) ? { from: st.ev.get(row.evidence_id) } : {}) })
  const by = new Map(), about = new Map()
  if (set) {
    for (const i of x.initiatives) if (i.removed_at) gone.set(i.id, initiative(i))
    for (const c of st.raw.checks.values()) {
      if (c.row.retired_at) gone.set(c.row.id, check(c))
      else by.set(c.row.project_alpha_state_id, [...(by.get(c.row.project_alpha_state_id) || []), check(c)])
    }
    for (const a of x.abouts) if (ids.has(a.initiative)) about.set(a.state, { ...about.get(a.state), [a.initiative]: a.about })
    for (const a of st.raw.alphas) {
      const own = st.raw.states.get(a.id) || [], frame = a.def ? a.def[en ? 'en' : 'ko'] : null
      // (a row the project made itself, taken out)
      if (!a.def && !own.some((s) => by.has(s.id))) continue
      wires.push({ id: a.id, key: a.def?.key || 'custom', view: viewOf(a.area), title: a.title_by_person || !frame ? a.title : frame, frame, renamed: !!a.title_by_person, ...(a.about ? { about: a.about } : {}),
        levels: own.map((s) => ({ id: s.id, n: s.ord, name: (en ? s.en : s.ko) || s.name, about: s.about || null, abouts: about.get(s.id) || {}, checks: by.get(s.id) || [] })) })
    }
  }
  const missing = R.wires.filter((r) => !wires.some((w) => w.key === r.key))
  wires.push(...missing.map((r) => frameWire(r, en)))
  const at = (w) => { const i = R.wires.findIndex((r) => r.key === w.key); return i < 0 ? R.wires.length : i }
  wires.sort((a, b) => at(a) - at(b))
  const keys = new Map((st?.milestones || []).map((m) => [m.id, m.key])), targets = {}
  for (const t of set ? st.raw.targets : []) if (milestones.some((m) => m.id === keys.get(t.milestone)) && wires.some((w) => w.id === t.alpha)) (targets[keys.get(t.milestone)] ||= {})[t.alpha] = t.ord
  return { board: derive({ rev: st?.id || null, empty: !set, people, milestones: milestones.map((m) => ({ id: m.id, title: m.title, date: m.date, end: m.end || null, done: !!m.done })), initiatives: live.map(initiative), wires, targets }), gone, missing }
}

// The frame's rows that are not there yet, put in (in the project's lock; an op that then fails takes them back with it)
export async function layRows(tx, missing, R, userId) {
  for (const w of missing) {
    const id = uid()
    await tx.q(`insert into pro_project_alphas(id, tenant_id, project_id, alpha_def_id, area, title, ord, created_by_kind, created_by) values ($1,$2,$3,$4,$5,$6,$7,'person',$8)`,
      [id, tx.tenantId, tx.threadId, w.defId, areaOf(w.view), w.ko, R.wires.indexOf(w), userId])
    await tx.q('insert into pro_project_alpha_states(tenant_id, project_alpha_id, state_def_id, ord, name) select $1, $2, s, n, name from unnest($3::uuid[], $4::text[]) with ordinality as x(s, name, n)',
      [tx.tenantId, id, w.stateIds, w.levels.ko])
  }
}

// What an op called 'new:…' → a row's id, everywhere in the board (in place) → { temp: id }
export function realIds(b) {
  const ids = {}, of = (id) => (isTemp(id) ? (ids[id] ||= uid()) : id), rows = new Set(b.wires.filter((w) => isTemp(w.id)))
  for (const i of b.initiatives) i.id = of(i.id)
  for (const w of b.wires) {
    w.id = of(w.id)
    w.behind = w.behind.map(of)
    for (const p of w.parts) p.initiative = of(p.initiative)
    for (const l of w.levels) {
      if (rows.has(w)) l.id = uid()
      l.abouts = Object.fromEntries(Object.entries(l.abouts).map(([k, v]) => [of(k), v]))
      for (const c of l.checks) { c.id = of(c.id); c.initiative = of(c.initiative) }
    }
  }
  for (const [m, t] of Object.entries(b.targets)) b.targets[m] = Object.fromEntries(Object.entries(t).map(([w, n]) => [of(w), n]))
  return ids
}

// Onto the rows, what differs between two boards (in the lock; st · before: as just read, after: its ids real). → { before, after } (diffOf) or null
export async function writeBoard(tx, st, before, after, { userId, touched = [] }) {
  const detail = diffOf(before, after, touched)
  if (!detail) return null
  const evs = new Map(st.evId), key = (e) => `${e.messageId || e.mail || e.file}|${e.text || ''}`
  const evidence = async (e) => {
    if (!e) return null
    if (!evs.has(key(e))) evs.set(key(e), (await addEvidence(tx, { ...(e.messageId ? { messageId: e.messageId } : e.mail ? { mail: { owner: st.owner, id: e.mail } } : { file: e.file }), name: e.name, place: e.place, quote: e.text })).id)
    return evs.get(key(e))
  }
  // ---- initiatives
  const had = new Set((await tx.q('select id from pro_project_initiatives where project_id=$1', [tx.threadId])).map((r) => r.id))
  for (const [ord, i] of after.initiatives.entries()) {
    const v = [i.id, tx.tenantId, tx.threadId, i.title, i.about, i.lead?.userId || null, i.lead?.text || null, i.starts, i.due, ord]
    if (had.has(i.id)) await tx.q('update pro_project_initiatives set title=$4, about=$5, lead_user=$6, lead_text=$7, starts_on=$8, due_on=$9, ord=$10, removed_at=null where id=$1 and tenant_id=$2 and project_id=$3', v)
    else {
      await tx.q(`insert into pro_project_initiatives(id, tenant_id, project_id, title, about, lead_user, lead_text, starts_on, due_on, ord, created_by_kind, created_by, evidence_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [...v, i.by === 'assistant' ? 'assistant' : 'person', userId, await evidence(i.from)])
    }
  }
  await tx.q('update pro_project_initiatives set removed_at=now() where project_id=$1 and removed_at is null and not (id = any($2::uuid[]))', [tx.threadId, after.initiatives.map((i) => i.id)])

  // ---- rows of the project's own that were not there
  const known = new Set(st.raw.alphas.map((a) => a.id))
  for (const [ord, w] of after.wires.entries()) {
    if (known.has(w.id)) continue
    await tx.q(`insert into pro_project_alphas(id, tenant_id, project_id, area, title, about, ord, created_by_kind, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [w.id, tx.tenantId, tx.threadId, areaOf(w.view), w.title, w.about || null, ord, w.by === 'assistant' ? 'assistant' : 'person', userId])
    await tx.q('insert into pro_project_alpha_states(id, tenant_id, project_alpha_id, ord, name) select s, $1, $2, n, name from unnest($3::uuid[], $4::text[]) with ordinality as x(s, name, n)', [tx.tenantId, w.id, w.levels.map((l) => l.id), w.levels.map((l) => l.name)])
  }

  // ---- checkpoints: where each stands now and its fields (their judgements are not looked at)
  const rows = [], fresh = []
  for (const w of after.wires) for (const l of w.levels) for (const [ord, c] of l.checks.entries()) {
    const old = st.raw.checks.get(c.id)?.row
    const r = { id: c.id, state: l.id, ord, text: c.text, initiative: c.initiative, auser: c.assignee?.userId || null, atext: c.assignee?.text || null, starts: c.starts, due: c.due }
    if (old) rows.push({ ...r, by: old.text === c.text ? old.written_by_kind : 'person' })
    else fresh.push({ ...r, by: c.by === 'assistant' ? 'assistant' : 'person', evidence: await evidence(c.from), found: c.state === 'proposed' ? await evidence(c.evidence) : null, confidence: c.confidence ?? null })
  }
  const REC = 'id uuid, state uuid, ord int, text text, initiative uuid, auser uuid, atext text, starts date, due date, by text'
  await tx.q(`update pro_project_checkpoints c set project_alpha_state_id=x.state, ord=x.ord, text=x.text, initiative_id=x.initiative, assignee_user=x.auser, assignee_text=x.atext, starts_on=x.starts, due_on=x.due,
      written_by_kind=x.by, created_at=case when c.retired_at is null then c.created_at else now() end, retired_at=null from jsonb_to_recordset($2::jsonb) as x(${REC})
    where c.id=x.id and c.tenant_id=$1 and (c.retired_at is not null or (c.project_alpha_state_id, c.ord, c.text, c.initiative_id, c.assignee_user, c.assignee_text, c.starts_on, c.due_on) is distinct from (x.state, x.ord, x.text, x.initiative, x.auser, x.atext, x.starts, x.due))`,
  [tx.tenantId, JSON.stringify(rows)])
  if (fresh.length) {
    await tx.q(`insert into pro_project_checkpoints(id, tenant_id, project_alpha_state_id, ord, text, initiative_id, assignee_user, assignee_text, starts_on, due_on, written_by_kind, evidence_id)
      select id, $1, state, ord, text, initiative, auser, atext, starts, due, by, evidence from jsonb_to_recordset($2::jsonb) as x(${REC}, evidence uuid)`, [tx.tenantId, JSON.stringify(fresh)])
    // (found true already in what was read: it waits for the owner, as every proposal does)
    await tx.q(`insert into pro_project_check_events(tenant_id, checkpoint_id, kind, by_kind, evidence_id, confidence) select $1, id, 'proposed', 'assistant', found, confidence
      from jsonb_to_recordset($2::jsonb) as x(id uuid, found uuid, confidence numeric) where found is not null`, [tx.tenantId, JSON.stringify(fresh)])
  }
  const kept = new Set(rows.map((r) => r.id)), out = [...st.raw.checks.values()].filter((c) => !c.row.retired_at && !kept.has(c.row.id)).map((c) => c.row.id)
  if (out.length) await tx.q('update pro_project_checkpoints set retired_at=now() where id = any($1::uuid[]) and tenant_id=$2', [out, tx.tenantId])

  // ---- words, names, milestone lines: only what changed
  const msId = new Map(st.milestones.map((m) => [m.key, m.id])), stateOf = (w, n) => after.wires.find((x) => x.id === w).levels[n - 1].id
  for (const [k, v] of Object.entries(detail.after)) {
    const [at, sub] = k.slice(2).split('/')
    if (k[0] === 'd' && !sub) await tx.q('update pro_project_alpha_states set about=$2 where id=$1 and tenant_id=$3', [at, v, tx.tenantId])
    else if (k[0] === 'd' && v) await tx.q('insert into pro_project_initiative_states(tenant_id, initiative_id, project_alpha_state_id, about) values ($1,$2,$3,$4) on conflict (initiative_id, project_alpha_state_id) do update set about=excluded.about', [tx.tenantId, sub, at, v])
    else if (k[0] === 'd') await tx.q('delete from pro_project_initiative_states where initiative_id=$1 and project_alpha_state_id=$2', [sub, at])
    else if (k[0] === 't' && v) await tx.q('insert into pro_project_milestone_targets(tenant_id, milestone_id, project_alpha_id, project_alpha_state_id) values ($1,$2,$3,$4) on conflict (milestone_id, project_alpha_id) do update set project_alpha_state_id=excluded.project_alpha_state_id', [tx.tenantId, msId.get(at), sub, stateOf(sub, v)])
    else if (k[0] === 't') await tx.q('delete from pro_project_milestone_targets where milestone_id=$1 and project_alpha_id=$2', [msId.get(at), sub])
    else if (k[0] === 'n') await tx.q('update pro_project_alphas a set title=coalesce($2::text, (select d.title_ko from pro_alpha_defs d where d.id=a.alpha_def_id), a.title), title_by_person=$2::text is not null where a.id=$1 and a.project_id=$3', [at, v, tx.threadId])
  }
  return detail
}

// ---------- 계획 관리를 맡은 사람 ----------
// still in the project, and given the plan since they (last) joined it
const PLANNERS = `select p.user_id::text as id, p.granted_at as at from pro_project_planners p join pro_project_members m on m.thread_id = p.project_id and m.user_id = p.user_id and m.tenant_id = p.tenant_id
  where p.project_id = $1 and p.tenant_id = $2 and m.state = 'accepted' and coalesce(m.answered_at, m.invited_at) <= p.granted_at`
export const plannersOf = (run, threadId, tenantId) => run(`${PLANNERS} order by p.granted_at`, [threadId, tenantId])
export const plans = async (run, threadId, tenantId, userId) => (await run(`${PLANNERS} and p.user_id = $3`, [threadId, tenantId, userId])).length > 0
export async function setPlanners(tx, userIds, by) {
  await tx.q('delete from pro_project_planners where project_id=$1 and tenant_id=$2 and not (user_id = any($3::uuid[]))', [tx.threadId, tx.tenantId, userIds])
  await tx.q('insert into pro_project_planners(tenant_id, project_id, user_id, granted_by) select $1, $2, x, $4 from unnest($3::uuid[]) x on conflict (project_id, user_id) do update set granted_by=excluded.granted_by, granted_at=now()', [tx.tenantId, tx.threadId, userIds, by])
}

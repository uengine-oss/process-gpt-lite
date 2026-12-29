// 프로젝트 목표의 저장(change project-goals-alignment, data-model.md 3.2) — 테이블의 행과 lib/projectGoals.js 가 다루는 문서({goals, wires, targets,
// stakeholders}) 사이. load 는 한 문장으로 행을 읽어 문서를 만들고, write 는 앞 문서와 다음 문서의 차이만 행에 옮긴다(withProject 안에서만).
//   · 체크의 상태는 어디에도 적혀 있지 않다: 판정 기록(pro_project_check_events — 더하기만 한다)에서 읽는다. 되고 안 되고는 사람이 정한 가장 새 판정
//     (confirmed · checked · unchecked)이, 기다리는 제안은 가장 새 행(proposed · reopen_proposed)이 말한다. 뷰 pro_project_alpha_now 와 같은 규칙이다.
//   · 측정값(pro_project_kpi_measures)도 더하기만 한다: 확인 · 거절은 그 제안을 가리키는(of_id) 새 행이다. 「지금」은 가장 새 confirmed(그것을 가리키는
//     rejected 가 있으면 비운 것), 기다리는 제안은 뒤의 어느 행도 가리키지 않는 proposed. 두 테이블은 DB 의 트리거도 고치기 · 지우기를 막는다(096).
//   · 지우지 않는다: 뺀 목표는 dropped, 뺀 지표 · 이해관계자는 removed_at, 뺀 체크는 retired_at. 살아 있는 체크가 하나도 없는 줄은 뺀 줄이다(되돌리면 그 행이 돌아온다).
//   · 초안(AI 가 찾은 것)은 state 가 draft 인 목표다. 다른 목표가 없는 동안 줄 · 목표 단계 · 이해관계자는 그 초안의 것이다.
//   · 근거의 인용은 pro_project_evidence 에만 있다. 바뀐 기록의 detail 에는 근거 행의 id 만 둔다 — 메시지를 지우면 인용이 어디에도 남지 않는다.
//   · 마일스톤은 밖에서 옛 8자 id(legacy_key) 또는 행의 id 로 불린다. 여기서 행으로 바꾼다.
import crypto from 'node:crypto'
import { areaOf, viewOf } from './projectMethods.js'
import { addEvidence } from './projectStore.js'
import { patchOf } from './projectGoals.js'

export const SUBJECTS = ['goals', 'alphas', 'stakeholders']
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const iso = (x) => (x ? new Date(x).toISOString() : null)
const group = (rows, key) => { const m = new Map(); for (const r of rows) { if (!m.has(r[key])) m.set(r[key], []); m.get(r[key]).push(r) } return m }
const sourceOf = (e) => e?.messageId || e?.mail || e?.file || null
const evKey = (e) => `${sourceOf(e)}|${e?.text || ''}`

// ---------- rows → the document ----------
// (sql: an aggregate as far as its closing parenthesis)
const list = (sql) => `(select coalesce(${sql}), '[]'::jsonb)`
const mine = (t) => `${t}.tenant_id = p.tenant_id`
const ALPHA = `join pro_project_alphas a on a.id = s.project_alpha_id and a.project_id = p.id`
const READ = `select p.goals_ready_at as ready, p.goals_read_up_to as up_to, coalesce(p.goals_fill_until > now(), false) as filling, t.user_id::text as owner,
  (select jsonb_build_object('id', c.id, 'at', c.at) from pro_project_changes c where c.project_id = p.id and ${mine('c')} and c.subject = any($3) order by c.at desc, c.id desc limit 1) as last,
  ${list(`jsonb_agg(to_jsonb(a) || jsonb_build_object('def', case when d.id is null then null else jsonb_build_object('key', d.key, 'ko', coalesce(nd.title_ko, d.title_ko), 'en', coalesce(nd.title_en, d.title_en)) end) order by a.ord, a.created_at, a.id`)}
    from pro_project_alphas a left join pro_alpha_defs d on d.id = a.alpha_def_id
    left join lateral (select x.title_ko, x.title_en from pro_alpha_defs x join pro_methods n on n.id = x.method_id join pro_methods o on o.id = d.method_id
      where o.tenant_id = '*' and n.tenant_id = '*' and n.key = o.key and x.key = d.key order by n.version desc limit 1) nd on true where a.project_id = p.id and ${mine('a')}) as alphas,
  ${list(`jsonb_agg(to_jsonb(s) || jsonb_build_object('ko', d.name_ko, 'en', d.name_en) order by s.ord`)}
    from pro_project_alpha_states s ${ALPHA} left join pro_alpha_state_defs d on d.id = s.state_def_id where ${mine('s')}) as states,
  ${list(`jsonb_agg(to_jsonb(c) order by c.ord, c.created_at, c.id`)}
    from pro_project_checkpoints c join pro_project_alpha_states s on s.id = c.project_alpha_state_id ${ALPHA} where ${mine('c')}) as checks,
  ${list(`jsonb_agg(to_jsonb(e) order by e.at, e.id`)}
    from pro_project_check_events e join pro_project_checkpoints c on c.id = e.checkpoint_id join pro_project_alpha_states s on s.id = c.project_alpha_state_id ${ALPHA} where ${mine('e')}) as events,
  ${list(`jsonb_agg(jsonb_build_object('id', e.id, 'message_id', e.message_id, 'mail_id', e.mail_id, 'file_ref', e.file_ref, 'name', e.name, 'place', e.place, 'quote', e.quote)`)}
    from pro_project_evidence e where e.project_id = p.id and ${mine('e')} and (e.mail_id is not null or e.file_ref is not null or exists (select 1 from pro_messages m where m.id = e.message_id and m.thread_id = p.id))) as evidence,
  ${list(`jsonb_agg(to_jsonb(g) order by g.ord, g.created_at, g.id`)} from pro_project_goals g where g.project_id = p.id and ${mine('g')}) as goals,
  ${list(`jsonb_agg(to_jsonb(k) order by k.removed_at desc nulls first, k.id`)} from pro_project_kpis k join pro_project_goals g on g.id = k.goal_id where g.project_id = p.id and ${mine('k')}) as kpis,
  ${list(`jsonb_agg(to_jsonb(x) order by x.at, x.id`)}
    from pro_project_kpi_measures x join pro_project_kpis k on k.id = x.kpi_id join pro_project_goals g on g.id = k.goal_id where g.project_id = p.id and ${mine('x')}) as measures,
  ${list(`jsonb_agg(jsonb_build_object('id', m.id, 'key', coalesce(m.legacy_key, m.id::text), 'removed', m.removed_at is not null)`)}
    from pro_project_milestones m where m.project_id = p.id and ${mine('m')}) as milestones,
  ${list(`jsonb_agg(jsonb_build_object('milestone', x.milestone_id, 'alpha', x.project_alpha_id, 'ord', s.ord)`)}
    from pro_project_milestone_targets x join pro_project_alpha_states s on s.id = x.project_alpha_state_id ${ALPHA} where ${mine('x')}) as targets,
  ${list(`jsonb_agg(to_jsonb(h) order by h.is_key desc, h.role, h.id`)} from pro_project_stakeholders h where h.project_id = p.id and ${mine('h')}) as stakeholders
  from pro_projects p join pro_threads t on t.id = p.id where p.id = $1 and p.tenant_id = $2`

// One check from its row and its judgements, oldest first (ev: evidence id → {messageId|mail, text}; an id that is not there: its source was deleted)
export function checkOf(row, events, ev) {
  let done = null, last = null
  const rejected = []
  const refuse = (id) => { const s = sourceOf(ev.get(id)); if (s && !rejected.includes(s)) rejected.push(s) }
  for (const e of events) {
    if (e.kind === 'confirmed' || e.kind === 'checked') done = e
    else if (e.kind === 'unchecked') { refuse(done?.evidence_id); done = null } else if (e.kind === 'rejected') refuse(e.evidence_id)
    last = e
  }
  const found = ev.get(last?.evidence_id)
  const c = { id: row.id, text: row.text, state: done ? 'done' : last?.kind === 'proposed' && found ? 'proposed' : 'open' }
  if (c.state === 'proposed') c.evidence = found
  if (done) {
    const e = ev.get(done.evidence_id)
    if (done.kind === 'checked') c.manual = true
    else if (e) c.evidence = e
    // (confirmed, and what it was read from was deleted since: it stands, and the page says so)
    else c.gone = true
    if (last.kind === 'reopen_proposed' && found) c.reopen = { evidence: found, at: iso(last.at) }
  }
  return { ...c, ...(rejected.length ? { rejected: rejected.slice(-20) } : {}), by: last?.by_kind || row.written_by_kind, ...(last?.by_user ? { who: last.by_user } : {}), at: iso(last?.at || row.created_at) }
}
export const directionOf = (base, target) => (base !== null && target !== null && target < base ? 'down' : 'up')
const num = (x) => (x === null || x === undefined ? null : Number(x))
// of a KPI's values, oldest first: { open — the proposal no later row points at, now — the newest confirmed one, unless it was cleared since }
export function standOf(measures) {
  const answered = new Set(measures.map((m) => m.of_id).filter(Boolean))
  const newest = measures.filter((m) => m.state === 'confirmed').at(-1)
  return { open: measures.filter((m) => m.state === 'proposed' && !answered.has(m.id)).at(-1) || null, now: newest && !answered.has(newest.id) ? newest : null }
}
// a goal's KPI from its row and values, oldest first. draft: nothing of a draft is confirmed — its first value is the one the AI read
export function kpiOf(row, measures, ev, draft = false) {
  const stand = standOf(measures), now = draft ? stand.open : stand.now
  const from = ev.get(now?.evidence_id), found = draft ? null : ev.get(stand.open?.evidence_id)
  const rejected = [...new Set(measures.filter((m) => m.state === 'rejected').map((m) => sourceOf(ev.get(m.evidence_id))).filter(Boolean))].slice(-20)
  return { name: row.name, unit: row.unit || '', base: num(row.base_value), target: num(row.target_value), direction: row.direction, now: num(now?.value), ...(now ? { nowAt: iso(now.at) } : {}), ...(from ? { nowFrom: from } : {}),
    ...(found ? { proposed: { now: num(stand.open.value), evidence: found, at: iso(stand.open.at) } } : {}), ...(rejected.length ? { rejected } : {}) }
}

function build(r) {
  const ev = new Map(r.evidence.map((e) => [e.id, { ...(e.message_id ? { messageId: e.message_id } : e.mail_id ? { mail: e.mail_id } : { file: e.file_ref }), ...(e.name ? { name: e.name } : {}), ...(e.place ? { place: e.place } : {}), text: e.quote || '' }]))
  const states = group(r.states, 'project_alpha_id'), rows = group(r.checks, 'project_alpha_state_id'), events = group(r.events, 'checkpoint_id')
  const checks = new Map(r.checks.map((c) => [c.id, { row: c, doc: checkOf(c, events.get(c.id) || [], ev) }]))
  const names = new Map(), wires = []
  for (const a of r.alphas) {
    const own = states.get(a.id) || []
    const levels = own.map((s) => ({ id: s.id, name: s.name, checks: (rows.get(s.id) || []).filter((c) => !c.retired_at).map((c) => checks.get(c.id).doc) }))
    if (!levels.some((l) => l.checks.length)) continue
    wires.push({ id: a.id, key: a.def?.key || 'custom', view: viewOf(a.area), title: a.title, ...(a.about ? { about: a.about } : {}), ...(a.parent_id ? { parent: a.parent_id } : {}), levels })
    // (its own version's names, in both languages: a newer version of the method does not rename the levels of a project under way. The row's own name is
    // the newest one Lite comes with — a.def, READ — unless a person named the row, or the company keeps a table of its own: change goals-board)
    if (a.def) names.set(a.id, { ko: a.title_by_person ? a.title : a.def.ko, en: a.title_by_person ? a.title : a.def.en, levels: { ko: own.map((s) => s.ko || s.name), en: own.map((s) => s.en || s.name) } })
  }
  const live = new Set(wires.map((w) => w.id)), msKey = new Map(r.milestones.map((m) => [m.id, m.key]))
  const measures = group(r.measures, 'kpi_id'), kpis = new Map(), gone = new Map()
  for (const k of r.kpis) {
    if (!k.removed_at) kpis.set(k.goal_id, k)
    else gone.set(k.goal_id, [...(gone.get(k.goal_id) || []), { row: k, measures: measures.get(k.id) || [], doc: kpiOf(k, measures.get(k.id) || [], ev) }])
  }
  const goals = new Map(r.goals.map((g) => {
    const k = kpis.get(g.id), from = ev.get(g.evidence_id)
    return [g.id, { row: g, kpi: k || null, measures: k ? measures.get(k.id) || [] : [], gone: gone.get(g.id) || [], doc: { id: g.id, title: g.title, wire: live.has(g.project_alpha_id) ? g.project_alpha_id : null, milestone: msKey.get(g.milestone_id) || null,
      ...(k ? { kpi: kpiOf(k, measures.get(k.id) || [], ev, g.state === 'draft') } : {}), ...(from ? { from } : {}), ...(['draft', 'active', 'dropped'].includes(g.state) ? {} : { state: g.state }),
      by: g.created_by_kind === 'person' ? 'person' : 'assistant', ...(g.created_by_kind === 'person' ? { pinned: true } : {}), at: iso(g.created_at) } }]
  }))
  const targets = {}
  for (const x of r.targets) if (live.has(x.alpha) && msKey.has(x.milestone)) (targets[msKey.get(x.milestone)] ||= {})[x.alpha] = x.ord
  const stakeholders = r.stakeholders.filter((h) => !h.removed_at).map((h) => ({ id: h.id, role: h.role, ...(h.name ? { name: h.name } : {}), ...(h.is_key ? { key: true } : {}), ...(h.wants ? { wants: h.wants } : {}), ...(live.has(h.project_alpha_id) ? { wire: h.project_alpha_id } : {}) }))
  const of = (state) => [...goals.values()].filter((g) => state(g.row.state)).map((g) => g.doc)
  const set = of((s) => !['draft', 'dropped'].includes(s)), found = of((s) => s === 'draft')
  const rest = { wires, targets, ...(stakeholders.length ? { stakeholders } : {}) }
  const isDraft = found.length > 0 && !set.length
  const doc = { v: 1, ...(isDraft ? { goals: [], wires: [], targets: {}, draft: { goals: found, ...rest } } : { goals: set, ...rest }) }
  if (r.ready && !isDraft && !set.length && !wires.length) doc.declined = true
  if (r.up_to) doc.upTo = r.up_to
  return { id: r.last?.id || null, at: iso(r.last?.at), ready: !!r.ready, filling: r.filling, doc, names, owner: r.owner, isDraft, raw: { alphas: r.alphas, states, checks, goals, targets: r.targets, stakeholders: r.stakeholders }, ev,
    evId: new Map([...ev].reverse().map(([id, e]) => [evKey(e), id])), milestones: r.milestones }
}
// The goals of one project of this company as they are now → { id — the newest change, at, doc, names (wire id → its method's names), filling, … } | null
// (no pro_projects row of this company). run: a transaction's query, or lib/supa.js q
export async function load(run, threadId, tenantId) {
  const [r] = await run(READ, [threadId, tenantId, SUBJECTS])
  return r ? build(r) : null
}

// ---------- the document → rows ----------
const bulk = (tx, table, cols, rows) => (rows.length ? tx.q(`insert into ${table}(tenant_id, ${cols}) select $2, ${cols} from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [JSON.stringify(rows), tx.tenantId]) : null)
const sameEv = (a, b) => evKey(a) === evKey(b) || (!a && !b)

// Onto the rows, what differs between st (load, read under the lock) and next — a document in shape (normSet), whose new things may carry any id: what is
// not this project's gets one here. byKind 'assistant': proposals and drafts only — nothing is confirmed. draft: next is a set the AI found.
// interview: the goals the AI wrote from the owner's answers. undo: a change taken back — a KPI it brings back is the row that was taken out.
// → the project's goals read again
export async function write(tx, st, next, { byKind = 'person', byUser = null, wires: rules = [], draft = false, interview = false, undo = false, dayOf = (x) => iso(x).slice(0, 10) } = {}) {
  const person = byKind === 'person', uid = () => crypto.randomUUID()
  const who = { by_kind: byKind, by_user: person ? byUser : null }
  const evs = new Map(st.evId)
  // where it was said → its row's id; null: nothing to point at (deleted meanwhile, or not of this room)
  const evidence = async (e) => {
    if (!sourceOf(e)) return null
    if (evs.has(evKey(e))) return evs.get(evKey(e))
    const [m] = e.messageId ? await tx.q('select created_at from pro_messages where id = $1 and thread_id = $2', [e.messageId, tx.threadId]) : [{ created_at: null }]
    const id = m ? (await addEvidence(tx, { ...(e.messageId ? { messageId: e.messageId } : e.mail ? { mail: { owner: st.owner, id: e.mail } } : { file: e.file }), name: e.name, place: e.place, quote: e.text || null, at: m.created_at })).id : null
    evs.set(evKey(e), id)
    return id
  }
  // (rows that were not the project's own until now — a draft taken up, a wire put back — wait from today)
  const adopted = st.isDraft && !draft

  // ---- wires and their levels
  const wireId = new Map(), levelIds = new Map(), put = { alphas: [], states: [], checks: [], events: [] }
  next.wires.forEach((w, i) => {
    const rule = w.key === 'custom' ? null : rules.find((x) => x.key === w.key)
    const row = st.raw.alphas.find((a) => a.id === w.id) || (rule && st.raw.alphas.find((a) => a.alpha_def_id === rule.defId))
    const id = row?.id || uid()
    const have = row ? st.raw.states.get(row.id) || [] : w.levels.map((l, n) => ({ id: uid(), project_alpha_id: id, state_def_id: rule?.stateIds[n] || null, ord: n + 1, name: l.name }))
    wireId.set(w.id, id)
    levelIds.set(id, have.map((s) => s.id))
    if (!row) { put.alphas.push({ id, project_id: tx.threadId, alpha_def_id: rule?.defId || null, area: areaOf(w.view), title: w.title, about: w.about || null, ord: i, created_by_kind: byKind, created_by: who.by_user, created_at: new Date().toISOString() }); put.states.push(...have) }
  })
  await bulk(tx, 'pro_project_alphas', 'id, project_id, alpha_def_id, area, title, about, ord, created_by_kind, created_by, created_at', put.alphas)
  await bulk(tx, 'pro_project_alpha_states', 'id, project_alpha_id, state_def_id, ord, name', put.states)
  await tx.q(`update pro_project_alphas a set title = x.title, about = x.about, ord = x.ord, parent_id = x.parent_id from jsonb_to_recordset($2::jsonb) as x(id uuid, title text, about text, ord int, parent_id uuid)
    where a.id = x.id and a.project_id = $1 and (a.title, a.about, a.ord, a.parent_id) is distinct from (x.title, x.about, x.ord, x.parent_id)`,
  [tx.threadId, JSON.stringify(next.wires.map((w, i) => ({ id: wireId.get(w.id), title: w.title, about: w.about || null, ord: i, parent_id: wireId.get(w.parent) || null })))])

  // ---- checks and what was judged of them
  const kept = new Set(), edits = []
  for (const w of next.wires) {
    for (const [n, l] of w.levels.entries()) {
      const state = levelIds.get(wireId.get(w.id))[n]
      if (!state) continue
      for (const [i, c] of l.checks.entries()) {
        const old = st.raw.checks.get(c.id), was = old?.doc, id = old ? c.id : uid()
        kept.add(id)
        const back = adopted || !!old?.row.retired_at
        if (!old) put.checks.push({ id, project_alpha_state_id: state, ord: i, text: c.text, written_by_kind: person && c.by !== 'assistant' ? 'person' : 'assistant', created_at: new Date().toISOString() })
        else if (back || old.row.text !== c.text || old.row.ord !== i || old.row.project_alpha_state_id !== state) edits.push({ id, state, ord: i, text: c.text, by: person && old.row.text !== c.text ? 'person' : old.row.written_by_kind, back })
        const say = async (kind, e, by = who, confidence = null) => {
          const evidence_id = await evidence(e)
          // (a proposal stands on its evidence: without any there is none)
          if (evidence_id || !['proposed', 'reopen_proposed'].includes(kind)) put.events.push({ id: uid(), checkpoint_id: id, kind, ...by, evidence_id, confidence })
        }
        const AI = { by_kind: 'assistant', by_user: null }
        const isDone = c.state === 'done', wasDone = was?.state === 'done'
        if (person && isDone && !wasDone) await say(c.manual || (!c.evidence && !c.gone) ? 'checked' : 'confirmed', c.manual ? null : c.evidence)
        else if (person && !isDone && wasDone) await say('unchecked', was.reopen?.evidence)
        else if (person && isDone && was.reopen && !c.reopen) await say('rejected', was.reopen.evidence)
        if (isDone && c.reopen && !was?.reopen) await say('reopen_proposed', c.reopen.evidence, AI, c.reopen.confidence)
        if (c.state === 'proposed' && !(was?.state === 'proposed' && sameEv(was.evidence, c.evidence))) await say('proposed', c.evidence, AI, c.confidence)
        if (person && c.state === 'open' && was?.state === 'proposed') await say('rejected', was.evidence)
      }
    }
  }
  await bulk(tx, 'pro_project_checkpoints', 'id, project_alpha_state_id, ord, text, written_by_kind, created_at', put.checks)
  if (edits.length) {
    await tx.q(`update pro_project_checkpoints c set project_alpha_state_id = x.state, ord = x.ord, text = x.text, written_by_kind = x.by, retired_at = null, created_at = case when x.back then now() else c.created_at end
      from jsonb_to_recordset($2::jsonb) as x(id uuid, state uuid, ord int, text text, by text, back boolean) where c.id = x.id and c.tenant_id = $1`, [tx.tenantId, JSON.stringify(edits)])
  }
  const out = [...st.raw.checks.values()].filter((c) => !c.row.retired_at && !kept.has(c.row.id)).map((c) => c.row.id)
  if (out.length) await tx.q('update pro_project_checkpoints set retired_at = now() where id = any($1::uuid[]) and tenant_id = $2', [out, tx.tenantId])
  // (one after another in time: what was judged last is the newest, also within one transaction)
  if (put.events.length) {
    await tx.q(`insert into pro_project_check_events(id, tenant_id, checkpoint_id, kind, by_kind, by_user, evidence_id, confidence, at) select e.id, $2, e.checkpoint_id, e.kind, e.by_kind, e.by_user, e.evidence_id, e.confidence,
      t.at + e.n * interval '1 microsecond' from (select clock_timestamp() as at) t, rows from (jsonb_to_recordset($1::jsonb) as (id uuid, checkpoint_id uuid, kind text, by_kind text, by_user uuid, evidence_id uuid, confidence numeric))
      with ordinality as e(id, checkpoint_id, kind, by_kind, by_user, evidence_id, confidence, n)`, [JSON.stringify(put.events), tx.tenantId])
  }

  // ---- goals and their numbers
  const msId = new Map(st.milestones.flatMap((m) => [[m.id, m.id], [m.key, m.id]]))
  const goals = new Set()
  for (const [i, g] of next.goals.entries()) {
    const old = st.raw.goals.get(g.id), id = old?.row.id || uid()
    goals.add(id)
    const by = g.by === 'person' ? 'person' : old?.row.created_by_kind === 'interview' || interview ? 'interview' : 'assistant'
    const v = [g.title, wireId.get(g.wire) || null, msId.get(g.milestone) || null, draft ? 'draft' : g.state || 'active', i, by, by === 'person' ? (old?.row.created_by_kind === 'person' ? old.row.created_by : byUser) : null, await evidence(g.from)]
    if (!old) await tx.q('insert into pro_project_goals(id, tenant_id, project_id, title, project_alpha_id, milestone_id, state, ord, created_by_kind, created_by, evidence_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [id, tx.tenantId, tx.threadId, ...v])
    else {
      await tx.q(`update pro_project_goals set title=$3, project_alpha_id=$4, milestone_id=$5, state=$6, ord=$7, created_by_kind=$8, created_by=$9, evidence_id=$10, closed_at = case when $6 in ('draft', 'active') then null else closed_at end
        where id=$1 and project_id=$2 and (title, project_alpha_id, milestone_id, state, ord, created_by_kind, created_by, evidence_id) is distinct from ($3, $4::uuid, $5::uuid, $6, $7::int, $8, $9::uuid, $10::uuid)`, [id, tx.threadId, ...v])
    }
    await writeKpi(tx, { goalId: id, want: g.kpi, old, draft, undo, person, who, evidence, dayOf })
  }
  const dropped = [...st.raw.goals.values()].filter((g) => g.row.state !== 'dropped' && !goals.has(g.row.id)).map((g) => g.row.id)
  if (dropped.length) await tx.q(`update pro_project_goals set state='dropped', closed_at=now() where id = any($1::uuid[]) and project_id=$2`, [dropped, tx.threadId])

  // ---- the level each wire should have reached by a milestone
  const want = []
  for (const [m, t] of Object.entries(next.targets || {})) {
    for (const [w, n] of Object.entries(t)) {
      const state = levelIds.get(wireId.get(w))?.[n - 1]
      if (msId.has(m) && state) want.push({ milestone: msId.get(m), alpha: wireId.get(w), state })
    }
  }
  // (of the wires this document held or holds: a row of the board with nothing to check yet is not in it, and keeps its line)
  await tx.q(`delete from pro_project_milestone_targets x using pro_project_alphas a where a.id = x.project_alpha_id and a.project_id = $1 and a.id = any($3::uuid[])
    and not exists (select 1 from jsonb_to_recordset($2::jsonb) as w(milestone uuid, alpha uuid) where w.milestone = x.milestone_id and w.alpha = x.project_alpha_id)`, [tx.threadId, JSON.stringify(want), [...new Set([...(st.doc.draft || st.doc).wires.map((w) => w.id), ...wireId.values()])]])
  if (want.length) {
    await tx.q(`insert into pro_project_milestone_targets(tenant_id, milestone_id, project_alpha_id, project_alpha_state_id) select $1, milestone, alpha, state from jsonb_to_recordset($2::jsonb) as w(milestone uuid, alpha uuid, state uuid)
      on conflict (milestone_id, project_alpha_id) do update set project_alpha_state_id = excluded.project_alpha_state_id`, [tx.tenantId, JSON.stringify(want)])
  }

  // ---- the people the project has to satisfy
  const people = new Set()
  for (const h of next.stakeholders || []) {
    const old = st.raw.stakeholders.find((x) => x.id === h.id), id = old?.id || uid()
    people.add(id)
    // (a name only a person wrote: the assistant's hand never puts one in)
    const v = [h.role, person ? h.name || null : old?.name || null, !!h.key, h.wants || null, wireId.get(h.wire) || null]
    if (old) await tx.q('update pro_project_stakeholders set role=$3, name=$4, is_key=$5, wants=$6, project_alpha_id=$7, removed_at=null where id=$1 and project_id=$2', [id, tx.threadId, ...v])
    else await tx.q('insert into pro_project_stakeholders(id, tenant_id, project_id, role, name, is_key, wants, project_alpha_id) values ($1,$2,$3,$4,$5,$6,$7,$8)', [id, tx.tenantId, tx.threadId, ...v])
  }
  await tx.q('update pro_project_stakeholders set removed_at=now() where project_id=$1 and tenant_id=$2 and removed_at is null and not (id = any($3::uuid[]))', [tx.threadId, tx.tenantId, [...people]])
  return load(tx.q, tx.threadId, tx.tenantId)
}
// One goal's KPI: its row, and a new row for each value said or judged — never one changed
async function writeKpi(tx, { goalId, want, old, draft, undo, person, who, evidence, dayOf }) {
  let row = old?.kpi || null, cur = old?.doc.kpi || null, said = old?.measures || []
  if (!want) { if (row) await tx.q('update pro_project_kpis set removed_at=now() where id=$1', [row.id]); return }
  // (back as it was taken out: the same row, with its values)
  const back = !row && undo ? old?.gone.find((k) => ['name', 'unit', 'base', 'target', 'direction', 'now'].every((f) => k.doc[f] === want[f])) : null
  if (back) ({ row, doc: cur, measures: said } = back)
  const v = [want.name, want.unit || null, want.direction || directionOf(want.base, want.target), want.base, want.target]
  const id = row?.id || (await tx.q('insert into pro_project_kpis(tenant_id, goal_id, name, unit, direction, base_value, target_value) values ($1,$2,$3,$4,$5,$6,$7) returning id', [tx.tenantId, goalId, ...v]))[0].id
  if (row) await tx.q('update pro_project_kpis set name=$2, unit=$3, direction=$4, base_value=$5, target_value=$6, removed_at=null where id=$1 and (removed_at is not null or (name, unit, direction, base_value, target_value) is distinct from ($2, $3, $4, $5::numeric, $6::numeric))', [id, ...v])
  const { open, now } = standOf(said)
  const add = async (value, state, by, e, at, of = null) => tx.q('insert into pro_project_kpi_measures(tenant_id, kpi_id, value, measured_on, state, by_kind, by_user, evidence_id, of_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [tx.tenantId, id, value, dayOf(at || new Date()), state, by.by_kind, by.by_user, await evidence(e), of])
  // (a value judged: a new row that points at it, with the same value, day and evidence)
  const judge = (rowId, state) => tx.q(`insert into pro_project_kpi_measures(tenant_id, kpi_id, value, measured_on, state, by_kind, by_user, evidence_id, of_id)
    select tenant_id, kpi_id, value, measured_on, $2, $3, $4, evidence_id, id from pro_project_kpi_measures where id=$1`, [rowId, state, who.by_kind, who.by_user])
  // (a proposal takes the place of the one still open)
  const propose = (value, e, at) => add(value, 'proposed', { by_kind: 'assistant', by_user: null }, e, at, open?.id)
  const offers = want.proposed && !(cur?.proposed && cur.proposed.now === want.proposed.now && sameEv(cur.proposed.evidence, want.proposed.evidence))
  if (draft) { if (want.now !== null && want.now !== cur?.now) await propose(want.now, want.nowFrom, want.nowAt); return }
  if (!person) { if (offers) await propose(want.proposed.now, want.proposed.evidence); return }
  // a draft's value is taken up with the draft; a proposal by its 「확인」
  const wasDraft = old?.row.state === 'draft'
  const offered = wasDraft || cur?.proposed ? open : null
  let taken = false
  if (want.now === null) { if (!wasDraft && now) await judge(now.id, 'rejected') }
  else if (wasDraft || !cur || want.now !== cur.now || !sameEv(want.nowFrom, cur.nowFrom)) {
    taken = !!offered && Number(offered.value) === want.now && !want.proposed
    if (taken) await judge(offered.id, 'confirmed'); else await add(want.now, 'confirmed', who, want.nowFrom, want.nowAt)
  }
  if (offered && !taken && !want.proposed) await judge(offered.id, 'rejected')
  else if (offers) await propose(want.proposed.now, want.proposed.evidence)
}

// ---------- a change's record ----------
// parts (patchOf's) → { before, after }: part → its value, null — not there. Evidence only by its row's id
export function detailOf(prev, now) {
  const ids = new Map([...prev.evId, ...now.evId])
  const strip = (x) => {
    if (Array.isArray(x)) return x.map(strip)
    if (!isObj(x)) return x
    if (sourceOf(x)) return { ev: ids.get(evKey(x)) || null }
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, strip(v)]))
  }
  const patch = patchOf(prev.doc, now.doc)
  return patch.length ? { before: Object.fromEntries(patch.map((p) => [p.k, strip(p.before)])), after: Object.fromEntries(patch.map((p) => [p.k, strip(p.after)])) } : null
}
// … and back → [{k, before, after}], each piece of evidence as it is now: one deleted since is not there, as load reads it
export function patchFrom(detail, st) {
  const put = (x) => {
    if (Array.isArray(x)) return x.map(put)
    if (!isObj(x)) return x
    if (Object.hasOwn(x, 'ev')) return st.ev.get(x.ev) || null
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, put(v)]))
  }
  const settle = (k, raw) => {
    if (raw === null || raw === undefined) return null
    const x = put(raw)
    if (k[0] === 'c') {
      if (x.evidence === null) { delete x.evidence; if (x.state === 'proposed') x.state = 'open'; else if (x.state === 'done') x.gone = true }
      if (x.reopen && !x.reopen.evidence) delete x.reopen
    } else if (k[0] === 'g') {
      if (x.from === null) delete x.from
      if (x.kpi?.nowFrom === null) delete x.kpi.nowFrom
      if (x.kpi?.proposed && !x.kpi.proposed.evidence) delete x.kpi.proposed
    }
    return x
  }
  return Object.keys(detail?.after || {}).map((k) => ({ k, before: settle(k, detail.before?.[k]), after: settle(k, detail.after[k]) }))
}

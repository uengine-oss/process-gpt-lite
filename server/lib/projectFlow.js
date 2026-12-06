// 프로젝트에서 찾아낸 흐름 — 이 프로젝트가 실제로 거쳐 온 단계를 프로젝트 카드(「마일스톤」 아래, 「사람」 위)에 미리 보여 준다(2026-12-07
// 휴대폰 녹화 · change project-process-preview: 「여기서 식별된 프로세스를 미리 좀 볼 수 있어도 좋고 … 이 프로젝트를 관리하는 어떤 하나의
// 틀처럼 프로세스로 잡힐 수 있다」, 같은 날 피드백: 「기존에 존재하던 마이닝 기능과 추가될 부분을 명확히 해야함. 거의 추가될게 없어야 맞음」).
//
// 새로 만드는 것은 어댑터 하나다. 마이닝은 이미 있다.
//   · 프로젝트에서 한 일은 이미 마이닝 사건으로 쌓인다: lib/projectMining.js recordTurn → handover_events, 건 `project:<방 id>`
//     (change project-to-map, 2026-12-04). 일 이름은 회사 지도가 맞춘 이름(lib/ontology/names.js resolveLabels, pro_onto_labels)을
//     그대로 읽는다 — 모델을 새로 부르지 않는다(맞춘 적 없는 이름은 기록된 단계 이름 그대로).
//   · 그 밖의 프로젝트 사건은 원천마다 어댑터가 같은 꼴(마이닝 입력 — stats.js toCases 의 { case, task, at, role, source })로 바꾼다:
//     마일스톤의 바뀐 기록(projectMilestones.js historyOf)과 지난 날짜, 참여(방의 사람 구분선 — projectMembers.js), 포크(pro_project_forks — 078 이 없으면
//     빈 원천), 프로젝트 폴더의 인계(handover_events chat_handover). 폴더 맡기기(change project-folder-view-handover — 아직 꼴이 정해지지
//     않았다)는 이 파일이 모른다: 그 변경이 registerSource('folder', read) 로 붙이고, 상태 이름 「맡김 · 받음 · 돌려줌 · 반영 · 되돌림」만
//     받는다. 붙지 않았으면 나머지 원천만으로 돈다.
//   · 순서 · 넘김은 회사 지도와 같은 셈(lib/ontology/stats.js toCases → graphOf), 그림은 지도 건 화면과 같은 생성기(lib/ontology/casebpmn.js
//     caseBpmn — 그래프를 그 생성기가 읽는 보기 꼴로만 넘긴다). 저장하지 않는다(읽을 때마다 셈 — 모델 호출 · 테이블 · 메시지 행 없음).
//     최근 MAX_EVENTS 개 사건만 셈하고, 그림(XML)은 「흐름도」를 펼칠 때만 보낸다(?bpmn=1).
//   · 「틀」로 남기는 길도 이미 있다: 프로젝트에서 「프로세스 지도로 보내」(projectMining.js sendByWords → 지도의 「제안」 프로세스 →
//     관리자 채택). 패널의 단추는 그 함수를 부르기만 한다(주인만 — 말로 보낼 때와 같다). 결과는 그 기능의 카드(onto-edit)가 방에 남긴다.
// 읽기는 주인과 함께하는 사람(lib/projectMembers.js projectFor). 누가 했는지는 역할(주인 · 참여자 · AI · 일정)로만 보인다.
import { config } from '../config.js'
import { q } from './supa.js'
import { L } from './lang.js'
import { toCases, graphOf, END } from './ontology/stats.js'
import { hashOf } from './ontology/names.js'
import { caseOfProject } from './projectMining.js'

export const MIN_EVENTS = 6
export const MIN_SOURCES = 2
export const MAX_EVENTS = 120 // the latest ones are counted (a busy project's whole history is not drawn on each read)
export const SOURCES = ['work', 'milestone', 'member', 'fork', 'handover', 'folder']
// the states each management source's events can be in (their step names: LABELS); work events carry their own step name
export const STATES = {
  milestone: ['filled', 'added', 'changed', 'removed', 'passed'],
  member: ['invited', 'joined', 'left'],
  fork: ['made', 'requested', 'merged', 'discarded'],
  handover: ['handed', 'finished'],
  folder: ['handed', 'accepted', 'returned', 'applied', 'reverted'],
}
// 폴더 맡기기의 상태 이름(그 원천이 주는 말 — 한국어 이름 또는 이 영어 키)
export const FOLDER_STATES = { 맡김: 'handed', 받음: 'accepted', 돌려줌: 'returned', 반영: 'applied', 되돌림: 'reverted',
  handed: 'handed', accepted: 'accepted', returned: 'returned', applied: 'applied', reverted: 'reverted' }
const LABELS = {
  milestone: { filled: ['AI가 마일스톤을 채움', 'The AI filled the milestones'], added: ['마일스톤 더함', 'Added a milestone'], changed: ['마일스톤 바꿈', 'Changed a milestone'],
    removed: ['마일스톤 뺌', 'Took a milestone out'], passed: ['마일스톤 날짜가 지남', "A milestone's day passed"] },
  member: { invited: ['사람 초대', 'Invited someone'], joined: ['참여', 'Joined'], left: ['나감', 'Left'] },
  fork: { made: ['작업본 만듦', 'Made a working copy'], requested: ['병합 요청', 'Asked to merge'], merged: ['병합', 'Merged'], discarded: ['작업본 버림', 'Discarded a working copy'] },
  handover: { handed: ['인계', 'Handed over'], finished: ['인계받은 일 끝남', 'The handed-over work was done'] },
  folder: { handed: ['폴더 맡김', 'Handed a folder'], accepted: ['맡은 폴더 받음', 'Took on a folder'], returned: ['폴더 돌려줌', 'Gave a folder back'],
    applied: ['맡긴 폴더 반영', "Applied a handed folder's work"], reverted: ['반영 되돌림', 'Took an applied change back'] },
}
export const labelOf = (e) => { const x = LABELS[e?.source]?.[e?.state]; return x ? L(x[0], x[1]) : '' }
export const ROLES = ['owner', 'member', 'ai', 'schedule']
export const roleLabel = (r) => ({ owner: L('주인', 'Owner'), member: L('참여자', 'Member'), ai: 'AI', schedule: L('일정', 'Schedule') }[r] || L('참여자', 'Member'))
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
const clean = (s, n = 60) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const iso = (t) => { const d = t instanceof Date ? t : new Date(t); return Number.isFinite(d.getTime()) ? d.toISOString() : null }

// ---------- pure: the adapter (a project's events → the mining's input) ----------
// who did it, as a role: the project's owner, someone else in it, the AI (no person), or the calendar (a day passed)
export function roleOf(e, ownerId) {
  if (e.source === 'work') return 'ai'
  if (e.source === 'milestone' && e.state === 'passed') return 'schedule'
  if (!e.actor) return 'ai'
  return String(e.actor) === String(ownerId) ? 'owner' : 'member'
}
// one source's item → the mining's event { case, task, at, role, source }, or null (an unknown state, no time, no step name)
export function eventOf(x, source, { caseId, ownerId }) {
  if (!x || !SOURCES.includes(source)) return null
  const state = source === 'folder' ? FOLDER_STATES[String(x.state ?? '').trim()] : x.state
  const task = source === 'work' ? clean(x.task, 40) : STATES[source].includes(state) ? labelOf({ source, state }) : ''
  const at = iso(x.at)
  // (a step named like the mining's end mark would end the diagram there)
  if (!task || task === END || !at) return null
  const actor = x.actor ? String(x.actor) : null
  return { case: caseId, task, at, role: roleOf({ source, state, actor }, ownerId), source }
}
export function eventsFrom(lists, { caseId = 'project', ownerId } = {}) {
  const out = []
  for (const [source, list] of Object.entries(lists || {})) for (const x of Array.isArray(list) ? list : []) { const e = eventOf(x, source, { caseId, ownerId }); if (e) out.push(e) }
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
}
export const sourcesOf = (events) => events.reduce((m, e) => ({ ...m, [e.source]: (m[e.source] || 0) + 1 }), {})
// enough to call it a flow (delegated judgment D-1207-23): MIN_EVENTS events from MIN_SOURCES sources or more
export const enough = (events) => events.length >= MIN_EVENTS && Object.keys(sourcesOf(events)).length >= MIN_SOURCES

// ---------- pure: the flow (the map's mining — stats.js; the map case's diagram — casebpmn.js) ----------
// → { steps: [{key, name, role, n, first, last}], xml, xmlWide } — the steps in the order the project first met them
export async function flowOf(events, { id = 'project_flow', bpmn = true } = {}) {
  const cases = toCases(events)
  if (!cases.length) return null
  const g = graphOf(cases)
  const tasks = [...g.tasks.values()].sort((a, b) => a.first - b.first)
  const steps = tasks.map((t) => ({ key: t.key, name: t.key, role: t.role || 'member', n: t.n, first: new Date(t.first).toISOString(), last: new Date(t.last).toISOString() }))
  const ways = [...g.edges.values()].filter((e) => e.to !== END).length
  if (!bpmn) return { steps, ways }
  // (the graph as the case diagram reads a map's process: its tasks with their lanes, its ways with their shares)
  const view = { proc: { key: id, name: L('이 프로젝트', 'This project'), theta: 0, entries: [tasks[0].key] },
    tasks: new Map(tasks.map((t) => [t.key, { key: t.key, role: roleLabel(t.role), n: t.n }])),
    edges: [...g.edges.values()].map((e) => ({ from: e.from, to: e.to, p: e.p, n: e.n })) }
  const { caseBpmn } = await import('./ontology/casebpmn.js')
  const { xml, xmlWide } = caseBpmn(view, { entry: tasks[0].key, theta: 0, startName: L('프로젝트 시작', 'Project start'), id })
  return { steps, ways, xml, xmlWide }
}

// ---------- the sources (one adapter each; a missing table or a failed read leaves that source empty) ----------
const has = async (table) => (await q('select to_regclass($1) as t', [`public.${table}`]).catch(() => [{}]))[0]?.t != null
// the project's work, as the mining recorded it (projectMining.js recordTurn) — named as the map named it: the names names.js has already
// matched (pro_onto_labels, by the same hash); no model is asked here
async function workEvents(t) {
  const rows = await q(`select occurred_at, activity_label, next_activity_label from handover_events where tenant_id=$1 and case_id=$2 order by occurred_at desc limit $3`,
    [config.tenantId, caseOfProject(t.id), MAX_EVENTS])
  if (!rows.length) return []
  const raw = (r) => clean(r.activity_label, 2000) || clean(r.next_activity_label, 2000)
  const hashes = [...new Set(rows.map((r) => hashOf(raw(r))))]
  const named = new Map((await q('select raw_hash, task from pro_onto_labels where tenant_id=$1 and raw_hash = any($2)', [config.tenantId, hashes]).catch(() => []))
    .filter((r) => r.task).map((r) => [r.raw_hash, r.task]))
  return rows.map((r) => ({ task: named.get(hashOf(raw(r))) || raw(r), at: r.occurred_at }))
}
// the milestones' history (projectMilestones.js — the AI's fill and update, the owner's changes) and the days that passed
async function milestoneEvents(t) {
  const PMS = await import('./projectMilestones.js')
  const STATE = { fill: 'filled', update: 'changed', add: 'added', change: 'changed', say: 'changed', remove: 'removed' }
  const out = (await PMS.historyOf(t.id, PMS.DEFAULTS.keepRows + 1)).filter((h) => STATE[h.kind])
    .map((h) => ({ state: STATE[h.kind], at: h.at, actor: h.by === 'person' ? t.user_id : null }))
  const row = await PMS.rowOf(t.user_id, t.id).catch(() => null)
  const today = PMS.today()
  for (const it of row?.list?.items || []) {
    const last = it.end || it.date
    const at = `${last}T12:00:00.000Z`
    if (last < today && at > iso(t.created_at)) out.push({ state: 'passed', at })
  }
  return out
}
// people invited, joining, leaving — the room's lines (projectMembers.js roomLine: content.members {event, by?, id?, why?}); someone taken
// out is the owner's doing, someone off the team left on their own account
async function memberEvents(t) {
  const rows = await q(`select content->'members' as m, created_at from pro_messages where thread_id=$1 and kind='divider' and jsonb_typeof(content->'members') = 'object'
    order by created_at desc limit $2`, [t.id, MAX_EVENTS])
  const out = []
  for (const { m, created_at: at } of rows) {
    if (m.event === 'invited') out.push({ state: 'invited', at, actor: m.by || t.user_id })
    else if (m.event === 'joined') out.push({ state: 'joined', at, actor: m.id })
    else if (m.event === 'left') out.push({ state: 'left', at, actor: m.id })
    else if (m.event === 'removed') out.push({ state: 'left', at, actor: m.why === 'team' ? m.id : t.user_id })
  }
  return out
}
// working copies made, asked to merge, merged, discarded (pro_project_forks)
async function forkEvents(t) {
  if (!(await has('pro_project_forks'))) return []
  const rows = await q(`select user_id, status, created_at, requested_at, merged_at, merged_by, updated_at from pro_project_forks where thread_id=$1 and tenant_id=$2`, [t.id, config.tenantId])
  const out = []
  for (const f of rows) {
    out.push({ state: 'made', at: f.created_at, actor: f.user_id })
    if (f.requested_at) out.push({ state: 'requested', at: f.requested_at, actor: f.user_id })
    if (f.merged_at) out.push({ state: 'merged', at: f.merged_at, actor: f.merged_by || t.user_id })
    if (f.status === 'discarded') out.push({ state: 'discarded', at: f.updated_at, actor: f.user_id })
  }
  return out
}
// the project folder's handovers (folders/handover.js — handover_events chat_handover)
async function handoverEvents(t) {
  const rows = await q(`select h.from_user_id, h.to_user_id, h.to_is_agent, h.occurred_at, h.returned_at
    from handover_events h join pro_folders f on h.artifact_refs @> jsonb_build_array(jsonb_build_object('folder_id', f.id::text))
    where f.settings->>'project' = $1 and f.tenant_id = $2 and h.tenant_id = $2 and h.source = 'chat_handover' order by h.occurred_at`, [String(t.id), config.tenantId])
  const out = []
  for (const h of rows) {
    out.push({ state: 'handed', at: h.occurred_at, actor: h.from_user_id })
    if (h.returned_at) out.push({ state: 'finished', at: h.returned_at, actor: h.to_is_agent ? null : h.to_user_id })
  }
  return out
}
// sources other changes plug in (folder — project-folder-view-handover): read({ thread }) → [{ state, at, actor? }]
const plugged = new Map()
export function registerSource(source, read) {
  if (source !== 'folder' || typeof read !== 'function') throw new Error(`unknown source ${source}`)
  plugged.set(source, read)
  return () => plugged.get(source) === read && plugged.delete(source)
}
const BUILT_IN = { work: workEvents, milestone: milestoneEvents, member: memberEvents, fork: forkEvents, handover: handoverEvents }
// every source's events for the project (a source that fails is left out, the rest still count)
export async function eventsOf(t) {
  const lists = {}
  await Promise.all(SOURCES.map(async (s) => {
    const read = plugged.get(s) ? () => plugged.get(s)({ thread: t }) : BUILT_IN[s] ? () => BUILT_IN[s](t) : null
    if (!read) return
    lists[s] = await Promise.resolve().then(read).then((r) => (Array.isArray(r) ? r : [])).catch((e) => { console.warn(`[project-flow] ${s}`, e.message); return [] })
  }))
  const all = eventsFrom(lists, { caseId: caseOfProject(t.id), ownerId: t.user_id })
  const out = all.slice(-MAX_EVENTS)
  out.total = all.length
  return out
}

// ---------- the routes' reads and the one write ----------
async function projectOf(userId, threadId) {
  const PM = await import('./projectMembers.js')
  const t = await PM.projectFor(userId, threadId)
  if (!t || t.kind !== 'project') throw fail(404, L('프로젝트를 찾지 못했어요.', "I couldn't find that project."))
  return { t, isOwner: String(t.user_id) === String(userId) }
}
// GET /threads/:id/flow[?bpmn=1] → { state: few | found, count, need, sources, steps?, xml?, xmlWide?, canSend } — the diagram only when asked
// (「흐름도」 opened); 「프로세스 지도로 보내기」 only for the owner and only when the agent has done work here (what sendByWords sends)
export async function readFor(userId, threadId, { bpmn = false } = {}) {
  const { t, isOwner } = await projectOf(userId, threadId)
  const events = await eventsOf(t)
  const sources = sourcesOf(events)
  const base = { count: events.total ?? events.length, need: Math.max(0, MIN_EVENTS - events.length), sources, canSend: false }
  if (!enough(events)) return { state: 'few', ...base }
  const flow = await flowOf(events, { id: `project_flow_${String(t.id).slice(0, 8)}`, bpmn })
  if (!flow || flow.steps.length < 2) return { state: 'few', ...base }
  return { state: 'found', ...base, ...flow, canSend: isOwner && (sources.work || 0) > 0 }
}
// 「프로세스 지도로 보내기」 (the owner's): the project's work to the company map as a suggested process — projectMining.js sendByWords,
// the same as saying it in the room (its card in the room says how it went)
export async function sendToMap(user, threadId, { send } = {}) {
  const { t, isOwner } = await projectOf(user.id, threadId)
  if (!isOwner) throw fail(403, L('프로세스 지도로 보내는 일은 프로젝트 주인이 해요.', "Only the project's owner can send it to the process map."), 'not_owner')
  const m = await (send || (await import('./projectMining.js')).sendByWords)(user, { threadId: t.id, said: '', own: true })
  return { ok: true, message: m?.id || null }
}

export const _test = { plugged }

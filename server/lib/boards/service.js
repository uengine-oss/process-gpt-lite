// 프로세스 보드 — the server side (change process-kanban-sales-example, design.md): a board belongs to one Lite process (a process of the
// company's process map, or a registered definition — read only), its columns are stages drafted from that process's steps, its cards are
// cases sent in with the board's request form, and each card keeps one conversation (pro_board_events) everyone on it reads.
// Every action is one API and one transaction (lib/supa.js tx — 헌법 C3); the notices it sends are written in the same transaction
// (lib/notify.js notifyUser { query }) and the screens that show the board hear 'board' after it commits. The rules are lib/boards/rules.js;
// a question's routing (the model) is lib/boards/question.js, outside any transaction.
// Tables: sql/095_process_boards.sql (Lite's own — Classic's proc_def · bpm_proc_inst · todolist are never written; notifications only through
// notifyUser, the way Lite already writes it).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../../config.js'
import { q, tx } from '../supa.js'
import { emit } from '../bus.js'
import { L, isEn, langOf, withLang } from '../lang.js'
import { isAdmin, roleKey } from '../team.js'
import { notOnTeam } from '../team/access.js'
import { people } from '../people.js'
import { notifyUser } from '../notify.js'
import * as R from './rules.js'

const T = () => config.tenantId
const here = path.dirname(fileURLToPath(import.meta.url))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (status, message, code = null, extra = {}) => new R.BoardError(status, message, code, extra)
const notFound = () => fail(404, L('보드나 카드를 찾지 못했어요.', "The board or card couldn't be found."), 'not_found')
const uuid = (v) => (UUID.test(String(v || '')) ? String(v) : null)

// ---------- templates ----------
const TEMPLATES = new Map()
function template(key) {
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(String(key || ''))) return null
  if (!TEMPLATES.has(key)) {
    const f = path.join(here, 'templates', `${key}.json`)
    TEMPLATES.set(key, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null)
  }
  return TEMPLATES.get(key)
}
const lang = () => (isEn() ? 'en' : 'ko')
export function templates() {
  return fs.readdirSync(path.join(here, 'templates')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort()
    .map((k) => { const t = R.localize(template(k), lang()); return { key: k, name: t.name, description: t.description, stages: t.stages.length, examples: (t.examples || []).length } })
}

// ---------- the process a board belongs to ----------
// → {kind, key, name, steps: [{name, role}]} — a map process's usual path (its main entry, then the most likely next step each time; the
// process's other steps after it), a definition's human and agent activities in order. 404 when there is no such process.
export async function processOf(kind, key, deps = {}) {
  if (!R.PROCESS_KINDS.includes(kind) || !String(key || '').trim()) throw fail(400, L('어느 프로세스의 보드인지 알려 주세요.', 'Say which process the board is for.'), 'no_process')
  if (kind === 'def') {
    const { getDefinition } = deps.processes || await import('../processes.js')
    const d = await getDefinition(String(key))
    if (!d) throw fail(404, L('프로세스를 찾지 못했어요.', 'The process was not found.'), 'no_process')
    return { kind, key: d.id, name: d.name || d.id, steps: d.steps.filter((s) => s.kind === 'human' || s.kind === 'agent').map((s) => ({ name: s.name, role: s.role || '' })) }
  }
  const S = deps.store || await import('../ontology/store.js')
  if (!S.ontologyEnabled()) throw fail(503, L('회사 프로세스 지도가 연결되지 않았어요.', 'The company process map is not connected.'), 'no_map')
  const run = deps.run || await import('../ontology/run.js')
  const view = await run.procGraph(String(key))
  const { proc, tasks, edges } = view
  const { start, path: rest } = run.mainPath(proc, tasks, edges, [])
  const order = [start, ...rest].filter(Boolean)
  for (const k of proc.tasks || []) if (!order.includes(k)) order.push(k)
  const name = (k) => tasks.get(k)?.name || k
  return { kind, key: proc.key, name: proc.name || proc.key, steps: order.filter((k) => tasks.has(k)).map((k) => ({ name: name(k), role: tasks.get(k)?.role || '' })) }
}

// The board a person would make for a process (nothing is saved): its stages and roles from the process's steps, the default request form
// (or a template's stages, roles, form, guide and settings — a worked example of such a draft), and who would hold each role (the company's
// tenant-wide holder of a role with the same name — 설정 › 팀 · 역할).
export async function draft(me, { kind, key, template: tkey = null } = {}, deps = {}) {
  const proc = await processOf(kind, key, deps)
  const [existing] = await q(`select id from pro_boards where tenant_id=$1 and process_kind=$2 and process_key=$3 and archived_at is null`, [T(), proc.kind, proc.key])
  const base = R.stagesFromSteps(proc.steps)
  let board = { name: proc.name, description: '', prefix: String(proc.name || '').replace(/\s+/g, '').slice(0, 4), stages: base.stages, roles: base.roles, form: R.defaultForm(),
    settings: { visibility: 'members', requesters: 'team', title: '' }, guide: '', template: null, examples: 0 }
  if (tkey) {
    const t = template(tkey)
    if (!t) throw fail(404, L('그런 템플릿이 없어요.', 'There is no such template.'), 'no_template')
    const x = R.localize(t, lang())
    board = { name: proc.name || x.name, description: x.description, prefix: x.prefix, stages: x.stages, roles: x.roles, form: x.form, settings: x.settings, guide: x.guide, template: t.key, examples: (x.examples || []).length }
  }
  return { process: { kind: proc.kind, key: proc.key, name: proc.name, steps: proc.steps }, board, existing: existing?.id || null, holders: await holdersByName(board.roles), templates: templates() }
}

// role key → [{id, name}] — the company's tenant-wide holder of a role with the same name (pro_role_assignments, proc_def_id '*')
async function holdersByName(roles = []) {
  const rows = await q(`select a.role, a.user_id::text as id from pro_role_assignments a where a.tenant_id=$1 and a.proc_def_id='*'`, [T()]).catch(() => [])
  const by = new Map(rows.map((r) => [roleKey(r.role), r.id]))
  const names = await people(rows.map((r) => r.id))
  const out = {}
  for (const r of roles) { const id = by.get(roleKey(r.name)); if (id) out[r.key] = [{ id, name: names.get(id)?.name || null }] }
  return out
}

// ---------- reading ----------
const boardView = (b) => ({
  id: b.id, process: { kind: b.process_kind, key: b.process_key }, name: b.name, description: b.description, prefix: b.prefix,
  stages: b.stages, form: b.form, roles: b.roles, settings: b.settings, guide: b.guide, template: b.template, owner_id: b.owner_id,
  created_at: b.created_at, updated_at: b.updated_at,
})
async function boardRow(id, query = q) {
  if (!uuid(id)) return null
  const [b] = await query(`select * from pro_boards where id=$1 and tenant_id=$2 and archived_at is null`, [id, T()])
  return b || null
}
async function myRoles(boardId, userId, query = q) {
  return new Set((await query(`select role from pro_board_members where board_id=$1 and user_id=$2 and tenant_id=$3`, [boardId, userId, T()])).map((r) => r.role))
}
// the person as the rules see them on one board: {id, admin, roles}
async function meOn(user, board, query = q) {
  return { id: String(user.id), admin: await isAdmin(user), roles: await myRoles(board.id, user.id, query) }
}
async function holders(boardId, role, query = q) {
  if (!role) return []
  return (await query(`select user_id::text as id from pro_board_members where board_id=$1 and role=$2 and tenant_id=$3 order by added_at`, [boardId, role, T()])).map((r) => r.id)
}
async function admins(query = q) {
  return (await query(`select id::text as id from users where tenant_id=$1 and is_admin and not coalesce(is_agent,false)`, [T()])).map((r) => r.id)
}

// the boards this person may open (the ones they see, and the ones they may send a request to), with a few numbers each
export async function listBoards(user) {
  const admin = await isAdmin(user)
  const rows = await q(`select b.*, (select array_agg(distinct m.role) from pro_board_members m where m.board_id=b.id and m.user_id=$2) as my_roles,
                          (select count(*) from pro_board_cards c where c.board_id=b.id and c.closed_at is null)::int as open_cards,
                          (select count(*) from pro_board_cards c where c.board_id=b.id and c.closed_at is null and c.owner_id=$2)::int as mine,
                          (select count(*) from pro_board_cards c where c.board_id=b.id and c.requester_id=$2)::int as requested
                        from pro_boards b where b.tenant_id=$1 and b.archived_at is null order by b.created_at`, [T(), user.id])
  const out = []
  for (const b of rows) {
    const me = { id: String(user.id), admin, roles: new Set(b.my_roles || []) }
    const acc = R.accessOf(b, me)
    if (!acc.seeAll && !acc.request && !b.requested) continue
    out.push({ ...boardView(b), access: acc, counts: { open: acc.seeAll ? b.open_cards : null, mine: b.mine, requested: b.requested } })
  }
  return { boards: out, admin }
}

// the processes a person could open a board for (the hub's 「보드가 없는 프로세스」 — a company administrator's): the map's, when it is connected,
// and the registered definitions; each with its board when it has one
export async function processes(user, deps = {}) {
  const admin = await isAdmin(user)
  const boards = new Map((await q(`select id, process_kind, process_key from pro_boards where tenant_id=$1 and archived_at is null`, [T()])).map((b) => [`${b.process_kind}:${b.process_key}`, b.id]))
  const out = []
  const S = deps.store || await import('../ontology/store.js')
  if (S.ontologyEnabled()) {
    const g = await S.readGraph({}).catch((e) => { console.warn('[boards] map', e.message); return null })
    for (const p of (g?.processes || []).filter((x) => x.kind !== 'routine' && x.status !== 'retired')) out.push({ kind: 'map', key: p.key, name: p.name || p.key, steps: (p.tasks || []).length, board: boards.get(`map:${p.key}`) || null })
  }
  const { listDefinitions } = deps.processes || await import('../processes.js')
  for (const d of await listDefinitions().catch(() => [])) out.push({ kind: 'def', key: d.id, name: d.name || d.id, board: boards.get(`def:${d.id}`) || null })
  return { processes: out, admin, map: S.ontologyEnabled() }
}

// the board of a process, if there is one (the process map's 「보드」 button)
export async function boardFor(user, { kind, key }) {
  const [b] = await q(`select id from pro_boards where tenant_id=$1 and process_kind=$2 and process_key=$3 and archived_at is null`, [T(), String(kind || ''), String(key || '')])
  return { board: b?.id || null, admin: await isAdmin(user) }
}

const CARD_COLS = `c.id, c.no, c.title, c.stage, c.owner_id::text as owner_id, c.requester_id::text as requester_id, c.fields, c.created_at, c.updated_at, c.stage_at, c.closed_at,
  (select count(*) from pro_board_events e where e.card_id=c.id and e.kind='question' and e.state='open')::int as open_questions,
  (select e.data->>'to' from pro_board_events e where e.card_id=c.id and e.kind='approval_request' and e.state='pending' limit 1) as pending_to,
  (select e.actor_id::text from pro_board_events e where e.card_id=c.id and e.kind='approval_request' and e.state='pending' limit 1) as pending_by,
  (select count(*) from pro_board_events e where e.card_id=c.id and e.kind in ('message','question','answer'))::int as talk,
  (select max(e.created_at) from pro_board_events e where e.card_id=c.id) as last_at`

// one board: its stages and the cards this person sees (a requester who is not on the board — only their own), the people named on them, and
// what they may do. Closed cards (won · lost) older than 30 days are left out of the columns.
export async function getBoard(user, id) {
  const b = await boardRow(id)
  if (!b) throw notFound()
  const me = await meOn(user, b)
  const acc = R.accessOf(b, me)
  if (!acc.seeAll && !acc.request) {
    const [own] = await q(`select 1 from pro_board_cards where board_id=$1 and requester_id=$2 limit 1`, [b.id, user.id])
    if (!own) throw notFound()
  }
  const cards = await q(`select ${CARD_COLS} from pro_board_cards c where c.board_id=$1 and ($2::boolean or c.requester_id=$3)
                           and (c.closed_at is null or c.closed_at > now() - interval '30 days') order by c.stage_at desc`, [b.id, acc.seeAll, user.id])
  const members = await q(`select user_id::text as id, role from pro_board_members where board_id=$1 and tenant_id=$2 order by added_at`, [b.id, T()])
  const ids = [...new Set([...cards.flatMap((c) => [c.owner_id, c.requester_id]), ...members.map((m) => m.id), String(b.owner_id)].filter(Boolean))]
  const names = await people(ids)
  const decidable = new Set(b.stages.filter((s) => s.approval && R.canDecide(b, s.key, me)).map((s) => s.key))
  return {
    board: boardView(b), access: acc, me: { id: me.id, roles: [...me.roles], admin: me.admin },
    cards: cards.map((c) => ({ ...c, key: R.cardKey(b, c), waiting_me: !!c.pending_to && decidable.has(c.pending_to) && c.pending_by !== me.id })),
    members, people: Object.fromEntries([...names].map(([k, p]) => [k, { name: p.name, picture: p.picture }])),
  }
}

// one card with its conversation; a question the model has been reading for too long (its server went away) goes to the card's owner now
export async function getCard(user, cardId, deps = {}) {
  const { b, c, me, acc } = await cardCtx(user, cardId)
  const QN = deps.question || await import('./question.js')
  await QN.recoverStale({ board: b, card: c }).catch((e) => console.warn('[boards] stale question', e.message))
  const events = await q(`select id, kind, actor_kind, actor_id::text as actor_id, body, data, state, reply_to, created_at from pro_board_events where card_id=$1 order by created_at, id`, [c.id])
  const ids = [...new Set([c.owner_id, c.requester_id, ...events.map((e) => e.actor_id), ...events.flatMap((e) => e.data?.route?.people || [])].filter(Boolean).map(String))]
  const names = await people(ids)
  const stageHolders = {}
  for (const s of b.stages) if (s.role) stageHolders[s.key] = await holders(b.id, s.role)
  const pending = events.find((e) => e.kind === 'approval_request' && e.state === 'pending')
  return {
    board: boardView(b), access: acc, me: { id: me.id, roles: [...me.roles], admin: me.admin },
    card: { ...c, owner_id: c.owner_id ? String(c.owner_id) : null, requester_id: String(c.requester_id), key: R.cardKey(b, c) },
    events, people: Object.fromEntries([...names].map(([k, p]) => [k, { name: p.name, picture: p.picture }])),
    can: {
      work: R.canWork(b, c, me, acc),
      moveTo: b.stages.filter((s) => s.key !== c.stage && R.canWork(b, c, me, acc, s.key)).map((s) => s.key),
      decide: !!pending && R.canDecide(b, pending.data?.to, me, pending.actor_id),
      talk: true,
    },
    stageHolders,
  }
}

// a card and the person on it, or 404 (a card one may not see is not there for them)
async function cardCtx(user, cardId, query = q, { lock = false } = {}) {
  if (!uuid(cardId)) throw notFound()
  const [c] = await query(`select * from pro_board_cards where id=$1 and tenant_id=$2${lock ? ' for update' : ''}`, [cardId, T()])
  if (!c) throw notFound()
  const b = await boardRow(c.board_id, query)
  if (!b) throw notFound()
  const me = await meOn(user, b, query)
  const acc = R.accessOf(b, me)
  if (!R.canSeeCard(acc, c, me)) throw notFound()
  return { b, c, me, acc }
}

// ---------- making and changing a board (a company administrator; the board's owner changes their own) ----------
export async function createBoard(user, body = {}) {
  if (!(await isAdmin(user))) throw fail(403, L('보드는 회사 관리자가 만들어요.', 'A company administrator makes boards.'), 'not_admin')
  const proc = await processOf(body.process?.kind, body.process?.key)
  const t = body.template ? template(body.template) : null
  if (body.template && !t) throw fail(404, L('그런 템플릿이 없어요.', 'There is no such template.'), 'no_template')
  const x = t ? R.localize(t, lang()) : null
  const norm = R.normalizeBoard({ stages: body.stages, roles: body.roles, form: body.form?.length ? body.form : R.defaultForm(), settings: body.settings, guide: body.guide, prefix: body.prefix })
  const name = String(body.name || proc.name).replace(/\s+/g, ' ').trim().slice(0, R.LIMITS.name) || proc.name
  // who holds each role: as sent (teammates only), else the company's holder of a role with the same name
  const sent = Array.isArray(body.members) ? body.members.filter((m) => uuid(m?.user_id) && norm.roles.some((r) => r.key === m.role)) : null
  const auto = sent ? [] : Object.entries(await holdersByName(norm.roles)).flatMap(([role, ps]) => ps.map((p) => ({ user_id: p.id, role })))
  const members = sent || auto
  if ((await notOnTeam(members.map((m) => m.user_id))).length) throw fail(403, L('보드에는 이 회사의 팀원만 넣을 수 있어요.', 'Only teammates of this company can be on a board.'), 'not_team')
  const out = await tx(async (Q) => {
    let b
    try {
      ;[b] = await Q(`insert into pro_boards (tenant_id, process_kind, process_key, name, description, prefix, stages, form, roles, settings, guide, template, owner_id)
                      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
      [T(), proc.kind, proc.key, name, String(body.description ?? x?.description ?? '').slice(0, 400), norm.prefix, JSON.stringify(norm.stages), JSON.stringify(norm.form),
        JSON.stringify(norm.roles), norm.settings, norm.guide, t?.key || null, user.id])
    } catch (e) {
      if (e.code === '23505') throw fail(409, L('이 프로세스에는 이미 보드가 있어요.', 'This process already has a board.'), 'exists')
      throw e
    }
    for (const m of members) await Q(`insert into pro_board_members (board_id, user_id, role, tenant_id, added_by) values ($1,$2,$3,$4,$5) on conflict do nothing`, [b.id, m.user_id, m.role, T(), user.id])
    // a template's example cases (all fictional — 「(가상)」), when asked for
    if (x && body.examples) await addExamples(Q, b, x.examples || [], user)
    return b
  })
  for (const id of await viewers(out)) emit(id, 'board', { boardId: out.id, kind: 'board' })
  return { board: boardView(out) }
}

// the template's fictional cases on a new board: each in its stage, the owner the stage's role holder with the fewest open cards (else the
// board's maker), a message or a pending approval when the example has one. They are marked example in their 'created' event.
async function addExamples(Q, b, list, user) {
  for (const ex of list) {
    const stage = R.stageOf(b, ex.stage) || R.firstStage(b)
    const role = stage.role || R.firstStage(b).role
    const owner = await ownerFor(Q, b, role) || user.id
    const [{ no }] = await Q(`update pro_boards set next_no = next_no + 1 where id=$1 returning next_no - 1 as no`, [b.id])
    const closed = stage.kind !== 'open'
    const [c] = await Q(`insert into pro_board_cards (tenant_id, board_id, no, title, fields, stage, owner_id, requester_id, closed_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
      [T(), b.id, no, R.titleOf(b, ex.fields || {}), ex.fields || {}, stage.key, owner, user.id, closed ? new Date() : null])
    await event(Q, b, c, { kind: 'created', actor: user.id, data: { stage: stage.key, example: true } })
    if (closed) await event(Q, b, c, { kind: 'moved', actor: user.id, body: ex.reason || '', data: { from: R.firstStage(b).key, to: stage.key, example: true } })
    for (const m of ex.messages || []) await event(Q, b, c, { kind: 'message', actor: owner, body: m, data: { example: true } })
    if (ex.approval && R.stageOf(b, ex.approval)?.approval) {
      await event(Q, b, c, { kind: 'approval_request', actor: owner, body: ex.approvalNote || '', state: 'pending', data: { to: ex.approval, from: stage.key, role: R.stageOf(b, ex.approval).approval.role, example: true } })
    }
  }
}

export async function updateBoard(user, id, body = {}) {
  const b = await boardRow(id)
  if (!b) throw notFound()
  const me = await meOn(user, b)
  if (!R.accessOf(b, me).manage) throw fail(403, L('보드 설정은 관리자와 보드 주인이 바꿔요.', 'Only administrators and the board owner change a board.'), 'not_manager')
  const norm = R.normalizeBoard({ stages: body.stages ?? b.stages, roles: body.roles ?? b.roles, form: body.form ?? b.form, settings: body.settings ?? b.settings, guide: body.guide ?? b.guide, prefix: body.prefix ?? b.prefix })
  const out = await tx(async (Q) => {
    // a stage with cards in it stays (move them first)
    const keep = new Set(norm.stages.map((s) => s.key))
    const used = await Q(`select stage, count(*)::int as n from pro_board_cards where board_id=$1 group by stage`, [b.id])
    const gone = used.filter((u) => !keep.has(u.stage))
    if (gone.length) throw fail(409, L(`카드가 있는 단계는 뺄 수 없어요(${gone.map((u) => R.stageOf(b, u.stage)?.name || u.stage).join(', ')}). 카드를 먼저 옮겨 주세요.`, `Stages with cards stay (${gone.map((u) => R.stageOf(b, u.stage)?.name || u.stage).join(', ')}). Move their cards first.`), 'stage_in_use')
    const [r] = await Q(`update pro_boards set name=$2, description=$3, prefix=$4, stages=$5, form=$6, roles=$7, settings=$8, guide=$9, updated_at=now() where id=$1 returning *`,
      [b.id, String(body.name ?? b.name).replace(/\s+/g, ' ').trim().slice(0, R.LIMITS.name) || b.name, String(body.description ?? b.description).slice(0, 400), norm.prefix,
        JSON.stringify(norm.stages), JSON.stringify(norm.form), JSON.stringify(norm.roles), norm.settings, norm.guide])
    // a role taken off the board takes its people with it
    await Q(`delete from pro_board_members where board_id=$1 and not (role = any($2::text[]))`, [b.id, norm.roles.map((x) => x.key)])
    return r
  })
  for (const v of await viewers(out)) emit(v, 'board', { boardId: out.id, kind: 'board' })
  return { board: boardView(out) }
}

// who holds which role: the whole list, replaced
export async function setMembers(user, id, list = []) {
  const b = await boardRow(id)
  if (!b) throw notFound()
  const me = await meOn(user, b)
  if (!R.accessOf(b, me).manage) throw fail(403, L('참여자는 관리자와 보드 주인이 정해요.', 'Only administrators and the board owner choose its people.'), 'not_manager')
  const roles = new Set(b.roles.map((r) => r.key))
  const rows = (Array.isArray(list) ? list : []).filter((m) => uuid(m?.user_id) && roles.has(m?.role)).slice(0, 200)
  if ((await notOnTeam(rows.map((m) => m.user_id))).length) throw fail(403, L('보드에는 이 회사의 팀원만 넣을 수 있어요.', 'Only teammates of this company can be on a board.'), 'not_team')
  const before = new Set((await q(`select user_id::text as id from pro_board_members where board_id=$1`, [b.id])).map((r) => r.id))
  await tx(async (Q) => {
    await Q(`delete from pro_board_members where board_id=$1`, [b.id])
    for (const m of rows) await Q(`insert into pro_board_members (board_id, user_id, role, tenant_id, added_by) values ($1,$2,$3,$4,$5) on conflict do nothing`, [b.id, m.user_id, m.role, T(), user.id])
  })
  for (const v of new Set([...before, ...(await viewers(b))])) emit(v, 'board', { boardId: b.id, kind: 'members' })
  return { members: await q(`select user_id::text as id, role from pro_board_members where board_id=$1 order by added_at`, [b.id]) }
}

// ---------- cards ----------
async function ownerFor(Q, b, role) {
  if (!role) return null
  const rows = await Q(`select m.user_id::text as id, min(m.added_at) as added_at,
                          (select count(*) from pro_board_cards c where c.board_id=$1 and c.owner_id=m.user_id and c.closed_at is null)::int as open
                        from pro_board_members m where m.board_id=$1 and m.role=$2 group by m.user_id`, [b.id, role])
  return R.pickOwner(rows)
}

async function event(Q, b, c, { kind, actor = null, actorKind = 'person', body = '', data = {}, state = null, replyTo = null }) {
  const [e] = await Q(`insert into pro_board_events (tenant_id, board_id, card_id, kind, actor_kind, actor_id, body, data, state, reply_to) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
                       returning id, kind, actor_kind, actor_id::text as actor_id, body, data, state, reply_to, created_at`,
  [T(), b.id, c.id, kind, actorKind, actor, String(body || '').slice(0, R.LIMITS.body), data, state, replyTo])
  return e
}

// notices for these people, each in their own language (fn makes {title, text} under it), written with the transaction's query
// type: board_request · board_move · board_message · board_question · board_answer · board_approval · board_decision · board_assign — the
// Home card's word for it (src/components/NotificationCard.vue)
export const NOTICE_TYPES = ['board_request', 'board_move', 'board_message', 'board_question', 'board_answer', 'board_approval', 'board_decision', 'board_assign']
async function notice(Q, ids, b, c, type, fn) {
  const url = `/boards/${b.id}?card=${c.id}`
  for (const id of [...new Set(ids.map(String))].filter((x) => uuid(x))) {
    const n = await withLang(await langOf(id), () => fn())
    await notifyUser(id, { type, title: String(n.title).slice(0, 200), text: String(n.text || '').slice(0, 400), url }, { query: Q })
  }
}
// the people whose open screens follow a board: its owner and members, and each card's owner and requester
async function viewers(b, c = null) {
  const ids = (await q(`select user_id::text as id from pro_board_members where board_id=$1`, [b.id])).map((r) => r.id)
  return [...new Set([String(b.owner_id), ...ids, ...(c ? [c.owner_id, c.requester_id] : [])].filter(Boolean).map(String))]
}
const after = async (b, c, kind, extra = []) => { for (const id of new Set([...(await viewers(b, c)), ...extra.map(String)])) emit(id, 'board', { boardId: b.id, cardId: c.id, kind }) }
const talkers = async (Q, c) => (await Q(`select distinct actor_id::text as id from pro_board_events where card_id=$1 and actor_kind='person' and kind in ('message','question','answer') and actor_id is not null`, [c.id])).map((r) => r.id)
const short = (s, n = 80) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// 신청: the request form's values → a card in the first stage, its owner chosen, its 'created' event, the owner's notice
export async function createCard(user, boardId, { values = {} } = {}) {
  const b = await boardRow(boardId)
  if (!b) throw notFound()
  const me = await meOn(user, b)
  const acc = R.accessOf(b, me)
  if (!acc.request) throw fail(403, L('이 보드에는 참여자만 신청할 수 있어요.', 'Only the people on this board can send requests to it.'), 'no_request')
  const { values: v, missing, errors } = R.checkFields(b.form, values)
  if (missing.length || errors.length) throw fail(400, L('신청 양식을 확인해 주세요.', 'Please check the request form.'), 'invalid_fields', { missing, errors })
  const first = R.firstStage(b)
  const out = await tx(async (Q) => {
    const [{ no }] = await Q(`update pro_boards set next_no = next_no + 1 where id=$1 returning next_no - 1 as no`, [b.id])
    const owner = await ownerFor(Q, b, first.role)
    const [c] = await Q(`insert into pro_board_cards (tenant_id, board_id, no, title, fields, stage, owner_id, requester_id) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [T(), b.id, no, R.titleOf(b, v), v, first.key, owner, user.id])
    const e = await event(Q, b, c, { kind: 'created', actor: user.id, data: { stage: first.key } })
    // (no owner: the first stage's people; nobody holds that role either: the company's administrators — a new request is never nobody's)
    const stageHolders = owner ? [] : await holders(b.id, first.role, Q)
    const to = R.recipients('created', { actor: user.id, owner, stageHolders: owner || stageHolders.length ? stageHolders : await admins(Q) })
    await notice(Q, to, b, c, 'board_request', () => ({ title: L(`새 신청 · ${R.cardKey(b, c)} ${c.title}`, `New request · ${R.cardKey(b, c)} ${c.title}`), text: L(`${b.name} · ${first.name} · ${user.name || ''}님이 신청했어요`, `${b.name} · ${first.name} · sent by ${user.name || ''}`) }))
    return { c, e, to }
  })
  await after(b, out.c, 'created', out.to)
  return { card: { ...out.c, key: R.cardKey(b, out.c) } }
}

// moving a card (design §3 D2): who may (canWork), what the stage needs (rules.moveRefusal — a 409 with the code the screen acts on),
// the stage it was in when the person saw it (from — a card someone else moved meanwhile is a 409 stale), the stage's own fields filled
// on the way (values), all in one transaction with its 'moved' event and the notices
export async function moveCard(user, cardId, { to, from = null, reason = '', values = null } = {}) {
  const res = await tx(async (Q) => {
    const { b, c, me, acc } = await cardCtx(user, cardId, Q, { lock: true })
    if (!R.canWork(b, c, me, acc, to)) throw fail(403, L('이 카드를 옮길 수 있는 사람은 담당자와 그 단계의 역할이에요.', "Only the card's owner and the stage's role can move this card."), 'no_move')
    if (from && from !== c.stage) throw fail(409, L('그사이 다른 사람이 카드를 옮겼어요. 다시 보여 드릴게요.', 'Someone moved this card meanwhile. Showing it again.'), 'stale')
    const patch = values ? R.checkFields(R.allFields(b), values, { partial: true }) : { values: {}, errors: [] }
    if (patch.errors.length) throw fail(400, L('칸을 확인해 주세요.', 'Please check the fields.'), 'invalid_fields', { errors: patch.errors })
    const refusal = R.moveRefusal(b, c, to, { reason, values: patch.values })
    if (refusal) throw fail(refusal.status, refusal.message, refusal.code, { fields: refusal.fields, role: refusal.role })
    return move(Q, b, c, user, { to, reason, values: patch.values })
  })
  await after(res.b, res.card, 'moved', res.to)
  return { card: { ...res.card, key: R.cardKey(res.b, res.card) } }
}
async function move(Q, b, c, user, { to, reason = '', values = {}, approval = null }) {
  const target = R.stageOf(b, to)
  const fields = { ...(c.fields || {}), ...Object.fromEntries(Object.entries(values || {}).filter(([, v]) => v !== null)) }
  for (const [k, v] of Object.entries(values || {})) if (v === null) delete fields[k]
  const [card] = await Q(`update pro_board_cards set stage=$2, fields=$3, stage_at=now(), updated_at=now(), closed_at=$4 where id=$1 and stage=$5 returning *`,
    [c.id, to, fields, target.kind === 'open' ? null : new Date(), c.stage])
  if (!card) throw fail(409, L('그사이 다른 사람이 카드를 옮겼어요. 다시 보여 드릴게요.', 'Someone moved this card meanwhile. Showing it again.'), 'stale')
  await event(Q, b, card, { kind: 'moved', actor: user.id, body: reason, data: { from: c.stage, to, ...(Object.keys(values || {}).length ? { fields: Object.keys(values) } : {}), ...(approval ? { approval } : {}) } })
  // a pending approval for another stage is over once the card moved somewhere else
  await Q(`update pro_board_events set state='withdrawn' where card_id=$1 and kind='approval_request' and state='pending' and coalesce(data->>'to','') <> $2`, [c.id, to])
  const from = R.stageOf(b, c.stage)
  const to2 = R.recipients('moved', { actor: user.id, owner: card.owner_id, requester: card.requester_id, talkers: await talkers(Q, card), stageHolders: await holders(b.id, target.role, Q) })
  await notice(Q, to2, b, card, 'board_move', () => ({ title: L(`${R.cardKey(b, card)} → ${target.name}`, `${R.cardKey(b, card)} → ${target.name}`),
    text: L(`${card.title} · ${from?.name || c.stage}에서 ${target.name}(으)로 · ${user.name || ''}${reason ? ` — ${short(reason)}` : ''}`, `${card.title} · from ${from?.name || c.stage} to ${target.name} · ${user.name || ''}${reason ? ` — ${short(reason)}` : ''}`) }))
  return { b, card, to: to2 }
}

// a card's fields (the stage's own — 견적 금액 — or the request's), changed by the people who work on it
export async function editCard(user, cardId, { values = {}, owner_id: ownerId } = {}) {
  const res = await tx(async (Q) => {
    const { b, c, me, acc } = await cardCtx(user, cardId, Q, { lock: true })
    if (!R.canWork(b, c, me, acc)) throw fail(403, L('카드는 담당자와 그 단계의 역할이 고쳐요.', "Only the card's owner and the stage's role change it."), 'no_edit')
    let card = c
    const to = []
    if (values && Object.keys(values).length) {
      const patch = R.checkFields(R.allFields(b), values, { partial: true })
      if (patch.errors.length) throw fail(400, L('칸을 확인해 주세요.', 'Please check the fields.'), 'invalid_fields', { errors: patch.errors })
      const fields = { ...(c.fields || {}) }
      for (const [k, v] of Object.entries(patch.values)) { if (v === null) delete fields[k]; else fields[k] = v }
      ;[card] = await Q(`update pro_board_cards set fields=$2, updated_at=now() where id=$1 returning *`, [c.id, fields])
      await event(Q, b, card, { kind: 'edited', actor: user.id, data: { fields: Object.keys(patch.values) } })
    }
    if (ownerId !== undefined && String(ownerId || '') !== String(c.owner_id || '')) {
      if (ownerId && !uuid(ownerId)) throw fail(400, L('담당자를 골라 주세요.', 'Choose an owner.'), 'invalid_owner')
      if (ownerId) {
        const [m] = await Q(`select 1 from pro_board_members where board_id=$1 and user_id=$2 limit 1`, [b.id, ownerId])
        if (!m && String(ownerId) !== String(b.owner_id)) throw fail(400, L('담당자는 이 보드의 참여자 가운데서 골라요.', 'The owner is one of the people on this board.'), 'invalid_owner')
      }
      ;[card] = await Q(`update pro_board_cards set owner_id=$2, updated_at=now() where id=$1 returning *`, [c.id, ownerId || null])
      await event(Q, b, card, { kind: 'assigned', actor: user.id, data: { from: c.owner_id || null, to: ownerId || null } })
      if (ownerId && String(ownerId) !== String(user.id)) {
        to.push(String(ownerId))
        await notice(Q, [ownerId], b, card, 'board_assign', () => ({ title: L(`담당이 되었어요 · ${R.cardKey(b, card)} ${card.title}`, `You own ${R.cardKey(b, card)} ${card.title}`), text: L(`${b.name} · ${user.name || ''}님이 맡겼어요`, `${b.name} · assigned by ${user.name || ''}`) }))
      }
    }
    return { b, card, to }
  })
  await after(res.b, res.card, 'edited', res.to)
  return { card: { ...res.card, key: R.cardKey(res.b, res.card) } }
}

// ---------- the card's conversation ----------
// message · question · approval_request. A question is saved open and routed after (question.js, outside the transaction): the AI answers
// from the board's guide and the card's record, or a role's people are asked.
export async function postEvent(user, cardId, { kind, body = '', to = null, note = '' } = {}, deps = {}) {
  const text = String(body || note || '').trim()
  if (kind === 'message' || kind === 'question') {
    if (!text) throw fail(400, L('글을 적어 주세요.', 'Write something first.'), 'empty')
    const res = await tx(async (Q) => {
      const { b, c } = await cardCtx(user, cardId, Q)
      const e = await event(Q, b, c, { kind, actor: user.id, body: text, state: kind === 'question' ? 'open' : null, data: kind === 'question' ? { routing: 'reading', asked_at: new Date().toISOString() } : {} })
      let rcpt = []
      if (kind === 'message') {
        rcpt = R.recipients('message', { actor: user.id, owner: c.owner_id, requester: c.requester_id, talkers: await talkers(Q, c) })
        await notice(Q, rcpt, b, c, 'board_message', () => ({ title: L(`${R.cardKey(b, c)} · ${user.name || ''}: ${short(text, 60)}`, `${R.cardKey(b, c)} · ${user.name || ''}: ${short(text, 60)}`), text: `${b.name} · ${c.title}` }))
      }
      return { b, c, e, rcpt }
    })
    await after(res.b, res.c, kind, res.rcpt)
    if (kind === 'question') {
      const QN = deps.question || await import('./question.js')
      // (the person sees the question at once; the answer — or who it went to — comes as its own event)
      QN.routeQuestion({ board: res.b, card: res.c, question: res.e, asker: user }).catch((e) => console.warn('[boards] route question', e.message))
    }
    return { event: res.e }
  }
  if (kind === 'approval_request') {
    const res = await tx(async (Q) => {
      const { b, c, me, acc } = await cardCtx(user, cardId, Q, { lock: true })
      const target = R.stageOf(b, to)
      if (!target?.approval) throw fail(400, L('그 단계는 승인이 필요 없어요. 바로 옮기면 돼요.', 'That stage needs no approval. Move the card there.'), 'no_gate')
      if (!R.canWork(b, c, me, acc, to)) throw fail(403, L('승인 요청은 담당자와 그 단계의 역할이 내요.', "Only the card's owner and the stage's role ask for approval."), 'no_move')
      // what the stage needs besides the approval is asked first (fields, a reason): the approver decides on a card that can go
      const refusal = R.moveRefusal(b, c, to, { approved: true })
      if (refusal) throw fail(refusal.status, refusal.message, refusal.code, { fields: refusal.fields })
      let e
      try {
        e = await event(Q, b, c, { kind: 'approval_request', actor: user.id, body: text, state: 'pending', data: { to, from: c.stage, role: target.approval.role } })
      } catch (err) {
        if (err.code === '23505') throw fail(409, L('이미 기다리는 승인 요청이 있어요.', 'An approval request is already waiting.'), 'pending_exists')
        throw err
      }
      const approvers = (await holders(b.id, target.approval.role, Q)).filter((x) => x !== String(user.id))
      const rcpt = approvers.length ? approvers : (await admins(Q)).filter((x) => x !== String(user.id))
      const roleName = b.roles.find((r) => r.key === target.approval.role)?.name || target.approval.role
      await notice(Q, rcpt, b, c, 'board_approval', () => ({ title: L(`승인 요청 · ${R.cardKey(b, c)} → ${target.name}`, `Approval asked · ${R.cardKey(b, c)} → ${target.name}`),
        text: L(`${c.title} · ${user.name || ''}님 · ${roleName} 승인${text ? ` — ${short(text)}` : ''}`, `${c.title} · ${user.name || ''} · ${roleName} approval${text ? ` — ${short(text)}` : ''}`) }))
      return { b, c, e, rcpt }
    })
    await after(res.b, res.c, 'approval_request', res.rcpt)
    return { event: res.e }
  }
  throw fail(400, L('그런 종류의 글은 없어요.', 'There is no such kind of post.'), 'bad_kind')
}

// 승인 · 반려 (design §3 D6): the approving role's people (or an administrator) decide; an approval moves the card to the stage in the same
// transaction. The request is decided once (state pending → approved | rejected, on the row itself).
export async function decide(user, eventId, { decision, note = '' } = {}) {
  if (!['approve', 'reject'].includes(decision)) throw fail(400, L('승인이나 반려를 골라 주세요.', 'Choose approve or reject.'), 'bad_decision')
  const res = await tx(async (Q) => {
    if (!uuid(eventId)) throw notFound()
    const [ap] = await Q(`select * from pro_board_events where id=$1 and tenant_id=$2 and kind='approval_request'`, [eventId, T()])
    if (!ap) throw notFound()
    const { b, c, me } = await cardCtx(user, ap.card_id, Q, { lock: true })
    if (String(ap.actor_id || '') === String(user.id)) throw fail(403, L('자기가 낸 승인 요청은 다른 사람이 결정해요.', 'Someone else decides an approval you asked for.'), 'self_decide')
    if (!R.canDecide(b, ap.data?.to, me)) {
      const role = b.roles.find((r) => r.key === ap.data?.role)?.name || ap.data?.role
      throw fail(403, L(`${role} 역할이 승인해요.`, `The ${role} role decides this.`), 'no_decide')
    }
    const [d] = await Q(`update pro_board_events set state=$2 where id=$1 and state='pending' returning id`, [ap.id, decision === 'approve' ? 'approved' : 'rejected'])
    if (!d) throw fail(409, L('이미 결정한 요청이에요.', 'This request was already decided.'), 'decided')
    const text = String(note || '').trim()
    await event(Q, b, c, { kind: 'decision', actor: user.id, body: text, state: decision === 'approve' ? 'approved' : 'rejected', replyTo: ap.id, data: { to: ap.data?.to } })
    const target = R.stageOf(b, ap.data?.to)
    let card = c, moved = []
    if (decision === 'approve' && c.stage !== ap.data?.to) {
      const refusal = R.moveRefusal(b, c, ap.data.to, { approved: true })
      if (refusal) throw fail(refusal.status, refusal.message, refusal.code, { fields: refusal.fields })
      const r = await move(Q, b, c, user, { to: ap.data.to, approval: ap.id })
      card = r.card; moved = r.to
    }
    const rcpt = [...new Set([String(ap.actor_id || ''), String(c.owner_id || '')])].filter((x) => x && x !== String(user.id) && !moved.includes(x))
    await notice(Q, rcpt, b, card, 'board_decision', () => (decision === 'approve'
      ? { title: L(`승인됨 · ${R.cardKey(b, card)} → ${target?.name || ''}`, `Approved · ${R.cardKey(b, card)} → ${target?.name || ''}`), text: L(`${card.title} · ${user.name || ''}님이 승인해 ${target?.name || ''}(으)로 옮겼어요${text ? ` — ${short(text)}` : ''}`, `${card.title} · ${user.name || ''} approved and moved it to ${target?.name || ''}${text ? ` — ${short(text)}` : ''}`) }
      : { title: L(`반려 · ${R.cardKey(b, card)} → ${target?.name || ''}`, `Rejected · ${R.cardKey(b, card)} → ${target?.name || ''}`), text: L(`${card.title} · ${user.name || ''}님${text ? ` — ${short(text)}` : ''}`, `${card.title} · ${user.name || ''}${text ? ` — ${short(text)}` : ''}`) }))
    return { b, card, rcpt: [...rcpt, ...moved] }
  })
  await after(res.b, res.card, 'decision', res.rcpt)
  return { card: { ...res.card, key: R.cardKey(res.b, res.card) } }
}

// a person answers a question on the card (anyone who sees it); the asker hears of it
export async function answer(user, questionId, { body = '' } = {}) {
  const text = String(body || '').trim()
  if (!text) throw fail(400, L('답을 적어 주세요.', 'Write the answer first.'), 'empty')
  const res = await tx(async (Q) => {
    if (!uuid(questionId)) throw notFound()
    const [qe] = await Q(`select * from pro_board_events where id=$1 and tenant_id=$2 and kind='question'`, [questionId, T()])
    if (!qe) throw notFound()
    const { b, c } = await cardCtx(user, qe.card_id, Q)
    // (the one who asked waits for someone else's answer — they add to it as a message)
    if (String(qe.actor_id || '') === String(user.id)) throw fail(403, L('자기 질문에는 메시지로 덧붙여 주세요. 답은 다른 사람이 해요.', 'Add to your own question as a message; someone else answers it.'), 'self_answer')
    const e = await event(Q, b, c, { kind: 'answer', actor: user.id, body: text, replyTo: qe.id })
    await Q(`update pro_board_events set state='answered' where id=$1`, [qe.id])
    const rcpt = R.recipients('answer', { actor: user.id, to: [qe.actor_id] })
    await notice(Q, rcpt, b, c, 'board_answer', () => ({ title: L(`답 · ${R.cardKey(b, c)} · ${short(qe.body, 50)}`, `Answer · ${R.cardKey(b, c)} · ${short(qe.body, 50)}`), text: `${user.name || ''}: ${short(text, 200)}` }))
    return { b, c, e, rcpt }
  })
  await after(res.b, res.c, 'answer', res.rcpt)
  return { event: res.e }
}

// 「사람에게 묻기」 after the AI answered: the question opens again for the card's owner (or the role it was routed to before)
export async function askPerson(user, questionId) {
  if (!uuid(questionId)) throw notFound()
  const [qe] = await q(`select * from pro_board_events where id=$1 and tenant_id=$2 and kind='question'`, [questionId, T()])
  if (!qe) throw notFound()
  const { b, c, me } = await cardCtx(user, qe.card_id)
  // (the one who asked — or a company administrator — sends it on to a person)
  if (String(qe.actor_id || '') !== String(user.id) && !me.admin) throw fail(403, L('질문한 사람이 사람에게 다시 물어요.', 'The one who asked sends it on to a person.'), 'not_asker')
  const QN = await import('./question.js')
  return QN.toPerson({ board: b, card: c, question: qe, asker: { id: qe.actor_id }, why: 'asked', by: user })
}

export const _test = { boardView, template }

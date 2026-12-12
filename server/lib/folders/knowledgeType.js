// 지식 · 스킬 · 업무 키트는 한 항목의 유형이다 (openspec/changes/knowledge-types — 사용자 2026-12-10: 「어차피 스킬이던 기존 폴더 ㅡ 지식이던 같은
// 방식으로 저장관리되는것리 아니었던가. 그냥 타입만 바뀌는 구조로 생각을 했다」 · 「세 가지 종류가 있는 거지 … 그 타입에 따라서 알아서 유형이 정해지는
// 거야」). One row of pro_folders is one item; its type is what that row already says (design 결정 1):
//   지식      kind managed (or linked), no settings.template
//   업무 키트  kind managed + settings.template {by, at, auto?}   (folders/templates.js — 「이 키트로 일 시작」)
//   스킬      kind skill + settings.skill_name + one pro_skill_visibility row (folder_id = this row); a knowledge changed into a skill has
//            settings.skill_audience = 'members' (its members run it — folders/skills.js runAccess, 결정 14)
// Changing the type changes that same row (its repository, history, members, variations, GitHub or computer source stay): toSkill ·
// toKnowledge · kitOn · kitOff, each in one transaction holding the row (two servers at once: one changes it, the other gets 409).
// The type is judged by the files' NAMES and PLACES only (knowledge-types.json — the page judges with the same data: src/knowledgeType.js),
// never by what a text means: typeOf. A new item whose files come after it is made (GitHub · a computer's folder · the chat) is judged once
// when its first content is in main (applyFirst — settings.type_auto: pending → running {server, at} → done {result, error}), before its
// skills are asked about (folders/indexer.js); what an owner's knowledge is by its structure is suggested in the list (suggestions).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../../config.js'
import { q, pool } from '../supa.js'
import { emit } from '../bus.js'
import { L } from '../lang.js'
import { skillName } from '../skills.js'
import * as G from './git.js'
import * as S from './service.js'
import * as SK from './skills.js'
import { matchGlob, isSkillMd } from './kit.js'
import { skillLimits, overText } from './secrets.js'
import { takeSlot } from './sending.js'

const here = path.dirname(fileURLToPath(import.meta.url))
export const RULES = JSON.parse(fs.readFileSync(path.join(here, 'knowledge-types.json'), 'utf8'))
const T = () => config.tenantId
const err = (status, message, code = null, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...extra })
// a type_auto still 'running' this long after it was claimed: its server stopped — taken over (design 「여러 사용자 · 여러 서버 환경」)
export const STALE_MS = () => Math.max(1000, Number(process.env.PRO_TYPE_STALE_MS) || 10 * 60_000)
const ME = `${os.hostname()}:${process.pid}`
const now = () => new Date().toISOString()

// ---------- the judgment (design 결정 2) ----------
// A kit signal's group: a SKILL.md → 'skills'; otherwise the second name of the glob it matched ('.claude/agents/*.md' → 'agents',
// '.claude/commands/**/*.md' → 'commands'). Each path counts once (the first glob it matches).
export const groupOf = (glob, rel) => (isSkillMd(rel) ? 'skills' : String(glob).split('/')[1]?.toLowerCase() || 'other')
// paths: ['a/b.md', …] or [{path}, …] — the item's top is ''. → {type: 'kit'|'skill'|'knowledge', signals: {agents, skills, commands},
// skillMd: the top SKILL.md's path (the first by name when there are two spellings) | null}
export function typeOf(paths, rules = RULES) {
  const signals = { agents: 0, skills: 0, commands: 0 }
  const tops = []
  for (const x of paths || []) {
    const rel = typeof x === 'string' ? x : x?.path
    if (!rel) continue
    const glob = (rules.kit || []).find((g) => matchGlob(g, rel))
    if (glob) { const g = groupOf(glob, rel); signals[g] = (signals[g] || 0) + 1 }
    if ((rules.skill || []).some((g) => matchGlob(g, rel))) tops.push(rel)
  }
  const skillMd = tops.sort()[0] || null
  const kit = Object.values(signals).some((n) => n > 0)
  const type = (rules.order || ['kit', 'skill', 'knowledge']).find((t) => (t === 'kit' ? kit : t === 'skill' ? !!skillMd : true)) || 'knowledge'
  return { type, signals, skillMd }
}
// what an existing knowledge is by its structure: 'kit' · 'skill' · null (knowledge) — from paths already indexed (never a file read)
export function suggestOf(kitPaths = [], filePaths = [], rules = RULES) {
  const t = typeOf([...(kitPaths || []), ...(filePaths || [])], rules)
  return t.type === 'knowledge' ? null : t.type
}
// the first names kit signals start with ('.claude', '.codex', '.agents') — what of an index is read for them
const signalRoots = (rules = RULES) => [...new Set((rules.kit || []).map((g) => String(g).split('/')[0].toLowerCase()))]

// ---------- registration (design 결정 3) ----------
export const TYPES = ['knowledge', 'kit', 'auto', 'skill']
// the settings a new item starts with for its chosen type: 'kit' — a work kit from the start (decided at registration: auto); 'auto' ·
// 'skill' — judged when the first content comes (type_auto pending); 'knowledge' — nothing, except a GitHub 「지식으로 두기」, which is kept
// so the item is never suggested again (type_kept)
export function settingsFor(user, type, { via = null } = {}) {
  if (!TYPES.includes(type)) throw err(400, L('유형은 지식 · 스킬 · 업무 키트 가운데 하나예요.', 'The type is one of knowledge, skill and work kit.'), 'bad_type')
  const by = String(user.id), at = now()
  if (type === 'kit') return { template: { by, at, auto: true } }
  if (type === 'auto' || type === 'skill') return { type_auto: { state: 'pending', want: type, by, at, ...(via ? { via } : {}) } }
  return via === 'github' ? { type_kept: { by, at } } : {}
}

// ---------- what stands in the way of a type change ----------
const owners = async (folder, user) => (await q(`select role from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2`, [folder.id, String(user.id)]))[0]?.role === 'owner'
const plainManaged = (f) => f.kind === 'managed' && !f.settings?.work && !f.settings?.project
const NOT_MANAGED = () => L('관리형 지식만 유형을 바꿀 수 있어요 — 작업 지식 · 프로젝트 지식 · 연결형은 바꾸지 않아요.', "Only a managed knowledge item's type changes — not a work folder's, a project's own, or a linked one's.")
const OWNER_ONLY = () => L('유형은 소유자가 바꿔요.', 'The owner changes the type.')
// What a refusal names (spec knowledge-types KT-I-13): only what the person asking may see — a knowledge item they have a role in, their own
// chat, a project they are in, a meeting they started; the rest is said as a count per kind ({kind, hidden: true, n}), never its name.
// The process lanes are the company's map, which everyone in it reads.
const hiddenOf = (kind, n) => (n ? [{ kind, hidden: true, n }] : [])
// the other knowledge items whose reference slots read it, and the process lanes that read it as their work kit → [{kind, name, slug?}]
async function readBy(folder, viewer = null) {
  const places = []
  const refs = await q(`select f.*, r.slot as ref_slot from pro_folder_refs r join pro_folders f on f.id=r.folder_id
                        where r.source_folder_id=$1 and r.tenant_id=$2 and ${S.notTrashed('f')} order by f.name limit 20`, [folder.id, T()]).catch((e) => { if (e.code === '42P01') return []; throw e })
  let unseen = 0
  for (const r of refs) {
    if (viewer && (await S.roleOf(r, viewer).catch(() => null))) places.push({ kind: 'ref', name: r.name, slug: r.slug, slot: r.ref_slot })
    else unseen++
  }
  places.push(...hiddenOf('ref', unseen))
  const { laneUses, withProcessNames } = await import('./laneUses.js')
  const uses = await withProcessNames((await laneUses([folder.id])).get(String(folder.id)) || []).catch(() => [])
  for (const u of uses) places.push({ kind: 'lane', name: u.role === '*' ? (u.name || u.proc) : u.role, proc: u.proc, ...(u.name ? { process: u.name } : {}) })
  return places
}
// the chats · projects it is attached to, and the live meetings it is a material of → [{kind, name}] (others': counted)
async function attachedTo(folder, viewer = null) {
  const places = []
  const me = viewer?.id != null ? String(viewer.id) : ''
  const hid = { chat: 0, project: 0, meeting: 0 }
  let working = 0
  for (const t of await q(`select t.title, t.kind, t.user_id::text as owner, x.mode,
                                  exists (select 1 from pro_project_members pm where pm.thread_id=t.id and pm.user_id::text=$2 and pm.state='accepted') as member
                           from pro_thread_folders x join pro_threads t on t.id=x.thread_id where x.folder_id=$1 order by t.updated_at desc nulls last limit 20`, [folder.id, me]).catch(() => [])) {
    const kind = t.kind === 'project' ? 'project' : 'chat'
    // (a project that works in it — mode 'project': its variation lives as long as the project; nobody detaches it)
    if (t.mode === 'project') working++
    if (me && (t.owner === me || (kind === 'project' && t.member))) places.push({ kind, name: t.title || '', ...(t.mode === 'project' ? { working: true } : {}) })
    else hid[kind]++
  }
  for (const m of await q(`select mm.title, m.started_by::text as host from pro_meeting_materials mm join pro_meetings m on m.id=mm.meeting_id
                           where mm.kind='folder' and mm.ref->>'folderId'=$1 and m.state='live' and m.tenant_id=$2 limit 20`, [String(folder.id), T()]).catch(() => [])) {
    if (me && m.host === me) places.push({ kind: 'meeting', name: m.title || '' })
    else hid.meeting++
  }
  places.push(...hiddenOf('chat', hid.chat), ...hiddenOf('project', hid.project), ...hiddenOf('meeting', hid.meeting))
  places.working = working
  return places
}
// the variations whose working copy is out (a server workroom, a computer, a run) → [{kind: 'variation', name, id}]
async function openSeats(folder) {
  const seats = await q(`select v.id, v.title from pro_variation_seats s join pro_folder_variations v on v.id=s.variation_id where s.folder_id=$1`, [folder.id])
    .catch((e) => { if (e.code === '42P01') return []; throw e })
  const out = new Map(seats.map((v) => [String(v.id), v]))
  for (const v of await q(`select id, title from pro_folder_variations where folder_id=$1 and worktree_path is not null and status in ('open','ready','conflicted')`, [folder.id])) out.set(String(v.id), v)
  return [...out.values()].map((v) => ({ kind: 'variation', name: v.title || '', id: v.id }))
}
const hiddenWord = (p) => (p.kind === 'ref' ? L(`볼 수 없는 지식의 참조 자리 ${p.n}곳`, `${p.n} reference slot(s) in knowledge you can't see`)
  : p.kind === 'project' ? L(`다른 사람의 프로젝트 ${p.n}개`, `${p.n} of other people's projects`) : p.kind === 'meeting' ? L(`다른 사람의 회의 자료 ${p.n}개`, `${p.n} of other people's meeting materials`)
    : L(`다른 사람의 대화 ${p.n}개`, `${p.n} of other people's chats`))
const placeWord = (p) => p.hidden ? hiddenWord(p) : (p.kind === 'ref' ? L(`지식 「${p.name}」의 참조 자리`, `a reference slot of "${p.name}"`) : p.kind === 'lane' ? L(`레인 「${p.name}」`, `the lane "${p.name}"`)
  : p.kind === 'project' ? L(`프로젝트 「${p.name}」`, `the project "${p.name}"`) : p.kind === 'meeting' ? L(`회의 자료 「${p.name}」`, `the meeting material "${p.name}"`)
    : p.kind === 'chat' ? L(`대화 「${p.name}」`, `the chat "${p.name}"`) : p.name)
const listed = (places) => places.slice(0, 3).map(placeWord).join(' · ') + (places.length > 3 ? L(` 외 ${places.length - 3}곳`, ` and ${places.length - 3} more`) : '')

// The top SKILL.md of main and whether the item may be a skill now — every check of 「유형을 스킬로 바꾸기」 (design 결정 4) but the owner and the
// name's row (the caller's). → {name, md, files, bytes}; throws 400 · 409 · 413 with its code (and places)
async function skillPlan(f, { name = null, viewer = null } = {}) {
  if (f.kind === 'skill') throw err(409, L('이미 스킬이에요.', 'It is a skill already.'), 'skill')
  if (!plainManaged(f)) throw err(400, NOT_MANAGED(), 'not_managed')
  if (f.settings?.template) throw err(409, L('업무 키트예요 — 먼저 지식으로 바꿔 주세요.', 'It is a work kit — change it to knowledge first.'), 'kit')
  const tree = (await G.lsTree(f.repo_path, f.default_branch)).filter((x) => x.path !== '.gitattributes' || S.ownAttributes(f))
  const top = tree.filter((x) => !x.path.includes('/') && isSkillMd(x.path)).sort((a, b) => a.path.localeCompare(b.path))[0]
  if (!top) throw err(400, L('맨 위에 SKILL.md 가 있어야 스킬이 돼요.', 'A skill needs a SKILL.md at its top.'), 'no_skill_md')
  const OFFER = await import('./skillOffer.js')
  const text = (await G.git(f.repo_path, ['cat-file', 'blob', top.sha], { buffer: true })).subarray(0, 64 * 1024).toString('utf8')
  const front = OFFER.frontOf(text, f.name)
  if (front.problem && front.problem !== 'bad_name') throw err(400, OFFER.problemText(front.problem), front.problem)
  const given = name != null && String(name).trim() ? skillName(name) : null
  if (name != null && String(name).trim() && !given) throw err(400, OFFER.problemText('bad_name'), 'bad_name')
  const want = given || front.name
  if (!want) throw err(400, OFFER.problemText('bad_name'), 'bad_name')
  const max = skillLimits()
  const bytes = tree.reduce((a, x) => a + (Number(x.size) || 0), 0)
  if (tree.length > max.files || bytes > max.bytes) throw err(413, overText(max), 'too_big')
  const read = await readBy(f, viewer)
  if (read.length) throw err(409, L(`이 지식을 다른 곳에서 읽고 있어요 — ${listed(read)}. 먼저 그 자리에서 빼 주세요.`, `This knowledge is read elsewhere — ${listed(read)}. Take it out there first.`), 'referenced', { places: read })
  const att = await attachedTo(f, viewer)
  // (a project working in it cannot be detached by anyone — it lasts as long as the project: said so, not 「떼어 주세요」 — design 결정 4)
  if (att.length) {
    throw err(409, att.working ? L(`${listed(att)}에 붙어 있어요 — 이 지식에서 일하는 프로젝트는 뗄 수 없어, 그 프로젝트가 이 지식에서 일하는 동안에는 스킬로 바꿀 수 없어요.`, `It is attached to ${listed(att)} — a project working in this knowledge cannot be detached, so it cannot become a skill while that project works in it.`)
      : L(`${listed(att)}에 붙어 있어요 — 먼저 떼어 주세요.`, `It is attached to ${listed(att)} — detach it first.`), 'attached', { places: [...att], ...(att.working ? { working: att.working } : {}) })
  }
  const seats = await openSeats(f)
  if (seats.length) throw err(409, L(`열린 작업본 ${seats.length}개를 먼저 저장하고 돌려주세요.`, `Save and give back the ${seats.length} open working cop${seats.length === 1 ? 'y' : 'ies'} first.`), 'open_seats', { places: seats })
  // (the name: any skill of the company, anyone's private one, or a skill folder with that name — the visibility row's key decides at last)
  if (await SK.visibility(want) || await SK.skillFolder(want)) throw err(409, L('같은 이름의 스킬이 이미 있어요 — 다른 이름을 적어 주세요.', 'A skill with that name already exists — enter another name.'), 'name_taken', { skillName: want })
  return { name: want, md: top.path, files: tree.length, bytes }
}

// ---------- the skill offer's questions close when the type changes (folders/skillOffer.js) ----------
// called holding the row (the caller's transaction): the sub-folders asked about are no longer asked, and the open card says why
async function offerClosed(st, to) {
  const next = { ...(st || {}), pending: [], typed: { to, at: now() } }
  if (st?.card) {
    const [m] = await q('select id, content from pro_messages where id=$1', [st.card]).catch(() => [])
    if (m && m.content?.state === 'ask') {
      const { updateMessage } = await import('../store.js')
      await updateMessage(String(m.content.owner || st.by), m.id, { state: 'typed', to,
        result: to === 'kit' ? L('업무 키트로 바뀌어 묻지 않아요', 'It became a work kit — not asked any more') : L('스킬로 바뀌어 묻지 않아요', 'It became a skill — not asked any more') }).catch(() => {})
    }
  }
  return next
}

// one transaction holding the item's row: fn(row, client) → its result. A row that is gone, or in the trash, is 404.
async function locked(folderId, fn) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [f] } = await c.query('select * from pro_folders where id=$1 and tenant_id=$2 for update', [folderId, T()])
    if (!f || f.settings?.trash || (f.kind === 'linked' && !S.linkingOn())) throw err(404, L('지식을 찾지 못했어요.', "I couldn't find that knowledge."))
    const out = await fn(f, c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally { c.release() }
}
const tell = async (folder, extra = {}) => {
  for (const m of await S.members(folder.id).catch(() => [])) if (m.type === 'user') emit(String(m.id), 'folders', { slug: folder.slug, ...extra })
}

// 「유형을 스킬로 바꾸기」 (design 결정 4): the owner; the same row becomes a skill — its visibility row (private, the owner its author), kind
// skill, its name, the 「구성원」 audience — and the questions about its sub-folders close; after the transaction, the author's run copy
// (members' copies are made when they first use it). A copy that cannot be made is marked (settings.skill_copy 'stale' — the sweep makes it
// again). name: another name for it (SKILL.md is not changed). → the row
export async function toSkill(folder, user, { name = null } = {}) {
  let plan
  const row = await locked(folder.id, async (f, c) => {
    if (!(await owners(f, user))) throw err(403, OWNER_ONLY(), 'owner_only')
    plan = await skillPlan(f, { name, viewer: user })
    try {
      await c.query(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id, folder_id) values ($1,$2,'private',$3,$4)`, [T(), plan.name, user.id, f.id])
    } catch (e) {
      if (e.code === '23505') throw err(409, L('같은 이름의 스킬이 이미 있어요 — 다른 이름을 적어 주세요.', 'A skill with that name already exists — enter another name.'), 'name_taken', { skillName: plan.name })
      throw e
    }
    const offer = await offerClosed(f.settings?.skill_offer, 'skill')
    const { rows: [x] } = await c.query(`update pro_folders set kind='skill', settings = (coalesce(settings, '{}'::jsonb) - 'type_kept' - 'skill_copy' - 'skill_main' - 'member_copies')
                                           || jsonb_build_object('skill_name', $2::text, 'skill_audience', 'members', 'skill_offer', $3::jsonb), updated_at=now() where id=$1 returning *`,
    [f.id, plan.name, JSON.stringify(offer)])
    return x
  })
  await copyOrMark(row)
  console.log(`[knowledge-types] '${row.slug}' → skill '${plan.name}' by ${String(user.id).slice(0, 8)}`)
  await tell(row, { typed: 'skill' })
  return row
}
async function copyOrMark(row) {
  try { await SK.materialize(row) } catch (e) {
    console.warn(`[knowledge-types] run copy of '${row.settings?.skill_name}': ${e.message} — made again by the sweep`)
    await q(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || '{"skill_copy":"stale"}'::jsonb where id=$1`, [row.id]).catch(() => {})
  }
}

// 「지식으로 되돌리기」 (design 결정 5): its author; not shared with the company, no live fork or open merge request, no agent set to use it.
// The same row becomes a knowledge again — its visibility row goes (the name is free for another skill), kind managed, kept from being
// suggested again (type_kept from 'skill'); the run copies (the author's, the members') go. → the row
export async function toKnowledge(folder, user) {
  let name = null, author = null
  const row = await locked(folder.id, async (f, c) => {
    if (f.kind !== 'skill') throw err(409, L('스킬이 아니에요.', 'It is not a skill.'), 'not_skill')
    name = f.settings?.skill_name
    const v = await SK.visibility(name)
    author = v?.author_id ? String(v.author_id) : null
    if (!author || author !== String(user.id)) throw err(403, L('지식으로 되돌리기는 스킬 작성자가 해요.', "The skill's author turns it back into knowledge."), 'author_only')
    if (v.visibility === 'tenant') throw err(409, L('회사에 공유한 스킬은 지식으로 되돌리지 않아요.', 'A skill shared with the company is not turned back into knowledge.'), 'shared')
    const forks = await q(`select holder_name from pro_folder_variations where folder_id=$1 and source->>'skill_fork'='true' and status in ('open','ready','conflicted')`, [f.id])
    const prs = await q(`select title from resource_pull_requests where tenant_id=$1 and resource_type='skill' and resource_id=$2 and status in ('OPEN','CHANGES_REQUESTED','APPROVED')`, [T(), name]).catch(() => [])
    if (forks.length || prs.length) {
      throw err(409, L('살아 있는 「내 fork」나 열린 반영 요청이 있어요 — 먼저 반영하거나 버려 주세요.', 'A fork is still live or a merge request is open — merge or discard it first.'), 'live_forks',
        { places: [...forks.map((x) => ({ kind: 'fork', name: x.holder_name || '' })), ...prs.map((x) => ({ kind: 'request', name: x.title || '' }))] })
    }
    const agents = await q(`select u.username as name from agent_skills a join users u on u.id=a.user_id and u.tenant_id=a.tenant_id where a.tenant_id=$1 and a.skill_name=$2`, [T(), name]).catch(() => [])
    if (agents.length) throw err(409, L(`이 스킬을 쓰도록 정한 에이전트가 있어요 — ${agents.slice(0, 3).map((a) => a.name).join(' · ')}`, `Agents are set to use this skill — ${agents.slice(0, 3).map((a) => a.name).join(' · ')}`), 'in_use', { places: agents.map((a) => ({ kind: 'agent', name: a.name })) })
    // (the copies are noted before the row forgets them)
    const copies = Object.keys(f.settings?.member_copies || {})
    await c.query('delete from pro_skill_visibility where tenant_id=$1 and skill_name=$2', [T(), name])
    const { rows: [x] } = await c.query(`update pro_folders set kind='managed', settings = (coalesce(settings, '{}'::jsonb) - 'skill_name' - 'skill_audience' - 'skill_copy' - 'skill_main' - 'member_copies')
                                           || jsonb_build_object('type_kept', $2::jsonb), updated_at=now() where id=$1 returning *`, [f.id, JSON.stringify({ by: String(user.id), at: now(), from: 'skill' })])
    x._copies = copies
    return x
  })
  const fsp = await import('node:fs/promises')
  for (const uid of new Set([author, ...(row._copies || [])].filter(Boolean))) await fsp.rm(SK.privateDir(uid, name), { recursive: true, force: true }).catch(() => {})
  delete row._copies
  console.log(`[knowledge-types] '${row.slug}' → knowledge (was skill '${name}') by ${String(user.id).slice(0, 8)}`)
  await tell(row, { typed: 'knowledge' })
  return row
}

// 「업무 키트로 바꾸기」 · 「지식으로 바꾸기」 (the owner — the same mark as PATCH {template}, folders/templates.js): a kit's projects keep their
// workspaces. auto: decided at registration (applyFirst). → the row
export async function kitOn(folder, user, { auto = false, check = true } = {}) {
  const row = await locked(folder.id, async (f, c) => {
    if (check && !(await owners(f, user))) throw err(403, OWNER_ONLY(), 'owner_only')
    if (f.kind === 'skill') throw err(409, L('스킬이에요 — 먼저 지식으로 되돌려 주세요.', 'It is a skill — turn it back into knowledge first.'), 'skill')
    if (!plainManaged(f)) throw err(400, NOT_MANAGED(), 'not_managed')
    if (f.settings?.template) return f
    const offer = await offerClosed(f.settings?.skill_offer, 'kit')
    const { rows: [x] } = await c.query(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('template', $2::jsonb, 'skill_offer', $3::jsonb), updated_at=now()
                                         where id=$1 returning *`, [f.id, JSON.stringify({ by: String(user.id), at: now(), ...(auto ? { auto: true } : {}) }), JSON.stringify(offer)])
    return x
  })
  await tell(row, { typed: 'kit' })
  return row
}
export async function kitOff(folder, user) {
  const row = await locked(folder.id, async (f, c) => {
    if (!(await owners(f, user))) throw err(403, OWNER_ONLY(), 'owner_only')
    if (f.kind === 'skill') throw err(409, L('스킬이에요 — 「지식으로 되돌리기」를 써 주세요.', 'It is a skill — use “Turn back into knowledge”.'), 'skill')
    if (!f.settings?.template) return f
    const { rows: [x] } = await c.query(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) - 'template', updated_at=now() where id=$1 returning *`, [f.id])
    return x
  })
  await tell(row, { typed: 'knowledge' })
  return row
}

// whether this person is one of the item's owners (its members' rows — never a project's or a skill's derived role)
export const ownerOf = (folder, user) => owners(folder, user)
// what was asked about the item's sub-folders closes (a kit mark set by PATCH {template} — routes/folders.js)
export async function closeOffers(folder, to) {
  await locked(folder.id, async (f, c) => {
    const offer = await offerClosed(f.settings?.skill_offer, to)
    await c.query(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('skill_offer', $2::jsonb) where id=$1`, [f.id, JSON.stringify(offer)])
  })
}

// POST /folders/:slug/type {to, name?} → the row
export async function setType(folder, user, { to, name = null } = {}) {
  if (to === 'skill') {
    if (folder.kind === 'managed' && folder.settings?.template) throw err(409, L('업무 키트예요 — 먼저 지식으로 바꿔 주세요.', 'It is a work kit — change it to knowledge first.'), 'kit')
    return toSkill(folder, user, { name })
  }
  if (to === 'kit') return kitOn(folder, user)
  if (to === 'knowledge') {
    if (folder.kind === 'skill') return toKnowledge(folder, user)
    if (folder.settings?.template) return kitOff(folder, user)
    if (!(await owners(folder, user))) throw err(403, OWNER_ONLY(), 'owner_only')
    return folder
  }
  throw err(400, L('유형은 지식 · 스킬 · 업무 키트 가운데 하나예요.', 'The type is one of knowledge, skill and work kit.'), 'bad_type')
}

// ---------- the first content (design 결정 3 · 「여러 사용자 · 여러 서버 환경」) ----------
async function personOf(id) {
  const [u] = await q(`select u.id::text as id, coalesce(p.name, u.username) as name, coalesce(p.email, u.email) as email from users u left join pro_profile p on p.user_id::text=u.id::text
                       where u.id::text=$1 and u.tenant_id=$2`, [String(id), T()]).catch(() => [])
  return u || { id: String(id), name: '', email: null }
}
// pending → running {server, at} under the row's lock — only one server applies it; a running one past STALE_MS is taken over
async function claim(folderId) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [r] } = await c.query('select settings from pro_folders where id=$1 for update', [folderId])
    const ta = r?.settings?.type_auto
    const fresh = ta?.state === 'running' && Date.now() - Date.parse(ta.at || 0) < STALE_MS()
    if (!r || r.settings?.trash || !ta || ta.state === 'done' || fresh) { await c.query('rollback'); return null }
    const next = { ...ta, state: 'running', server: ME, at: now(), ...(ta.state === 'running' ? { resumed: true } : {}) }
    await c.query(`update pro_folders set settings = jsonb_set(settings, '{type_auto}', $2::jsonb) where id=$1`, [folderId, JSON.stringify(next)])
    await c.query('commit')
    return next
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally { c.release() }
}
async function finish(folderId, ta, patch) {
  const done = { state: 'done', want: ta.want, by: ta.by, ...(ta.via ? { via: ta.via } : {}), at: now(), ...patch }
  await q(`update pro_folders set settings = jsonb_set(settings, '{type_auto}', $2::jsonb) where id=$1 and settings->'type_auto'->>'state' = 'running' and settings->'type_auto'->>'server' = $3`,
    [folderId, JSON.stringify(done), ta.server])
  return done
}
// why a first content did not become a skill (the band: 「유형을 스킬로 바꾸지 못했어요 — <까닭>」)
const why = (e) => ({ code: e.code || (e.status === 413 ? 'too_big' : 'failed'), message: String(e.message || '').slice(0, 300), ...(e.places ? { places: e.places.slice(0, 10) } : {}) })

// A new item's type from its first content in main, once (settings.type_auto): judged by typeOf (the person's choice first — 'skill' with a
// top SKILL.md is a skill even beside kit signals), then applied in the registrant's name — a kit mark, or 「유형을 스킬로 바꾸기」 on the same
// row. Nothing yet in main (an empty repository, an import still coming): left pending. held: the caller holds this server's turn for it (a
// GitHub import's job — gitImport.js); otherwise a turn is taken now — the import turn for a GitHub item, the person's 「올리는 중」 slot for
// the others — and with none free it is left pending (the sweep, or someone opening the item, does it later). files: main's [{path}] when
// the caller has them. → {result, error?} | {deferred} | {empty} | null (nothing to do)
export async function applyFirst(folder, { files = null, held = false } = {}) {
  const [cur] = await q('select * from pro_folders where id=$1', [folder.id])
  const ta = cur?.settings?.type_auto
  if (!cur || cur.settings?.trash || !ta || ta.state === 'done') return null
  if (ta.state === 'running' && Date.now() - Date.parse(ta.at || 0) < STALE_MS()) return null
  const list = (files || await G.lsTree(cur.repo_path, cur.default_branch).catch(() => [])).filter((x) => x.path !== '.gitattributes' || S.ownAttributes(cur))
  if (!list.length) return { empty: true }
  let free = () => {}
  if (!held) {
    const got = cur.settings?.origin ? (await import('./gitImport.js')).trySlot() : takeSlot(`${T()}:${ta.by}`)
    if (!got) return { deferred: true }
    free = got
  }
  try {
    const run = await claim(cur.id)
    if (!run) return null
    const row = (await q('select * from pro_folders where id=$1', [cur.id]))[0]
    const t = typeOf(list.map((x) => x.path))
    let out
    // (taken over from a server that stopped after it changed the row: what is there is what it became — nothing is made again)
    if (row.kind === 'skill') out = { result: 'skill', name: row.settings?.skill_name }
    else if (row.settings?.template) out = { result: 'kit', signals: t.signals }
    else if (run.want === 'skill' && !t.skillMd) out = { result: 'knowledge', error: { code: 'no_skill_md', message: L('맨 위에 SKILL.md 가 없어 스킬로 바꾸지 못했어요.', "There's no SKILL.md at the top, so it didn't become a skill.") } }
    else if (run.want === 'skill' || t.type === 'skill') {
      const who = await personOf(run.by)
      try {
        const x = await toSkill(row, who)
        out = { result: 'skill', name: x.settings?.skill_name, notes: await notesOf(x).catch(() => null) }
      } catch (e) { out = { result: 'knowledge', error: why(e) } }
    } else if (t.type === 'kit') {
      try { await kitOn(row, await personOf(run.by), { auto: true, check: true }); out = { result: 'kit', signals: t.signals } } catch (e) { out = { result: 'knowledge', error: why(e) } }
    } else out = { result: 'knowledge' }
    const done = await finish(cur.id, run, out)
    console.log(`[knowledge-types] first content of '${cur.slug}': ${out.result}${out.error ? ` (${out.error.code})` : ''}${run.resumed ? ' — taken over' : ''}`)
    await tell(cur, { typed: out.result })
    return done
  } finally { free() }
}
// what a skill made from a first content runs by itself (its scripts, its front matter's run keys) — what the drop preview says
// (folders/skillOffer.js skillsOf), said again on the notice and the skill's screen
async function notesOf(folder) {
  const OFFER = await import('./skillOffer.js')
  const files = await G.lsTree(folder.repo_path, folder.default_branch)
  const top = files.find((x) => !x.path.includes('/') && isSkillMd(x.path))
  if (!top) return null
  const read = async (p) => { const f = files.find((x) => x.path === p); return f ? (await G.git(folder.repo_path, ['cat-file', 'blob', f.sha], { buffer: true })).subarray(0, 64 * 1024).toString('utf8') : null }
  // (the top one only: the SKILL.md files under it are sub-folders' skills, not this one's notes)
  const [s] = (await OFFER.skillsOf(files.filter((x) => x.path === top.path || !isSkillMd(x.path)), read)).filter((x) => x.dir === '')
  return s ? { scripts: s.scripts || [], runs: s.runs || [] } : null
}

// ---------- what an owner's knowledge is by its structure (design 결정 12) ----------
// rows: listed folders (with the viewer's role) → Map(id → 'kit' | 'skill'): only for their owner, only a plain managed knowledge that is not
// a kit, not kept (type_kept), not one the system made (a project's, a mail's work, the chat's 「내 PC」 one, a panel app's data, one made
// while filing), not one whose type is being decided, and not one whose top was registered as a copy before (its copy goes on as it was).
// Judged from the index (agent assets · the file list's top and signal places) — no file is read.
export async function suggestions(rows) {
  const cand = (rows || []).filter((f) => f.role === 'owner' && f.kind === 'managed' && !f.settings?.template && !f.settings?.type_kept && !f.settings?.work && !f.settings?.project
    && !f.settings?.local_chat && !f.settings?.made && !(f.settings?.skill_offer?.registered && '' in f.settings.skill_offer.registered)
    && !['pending', 'running'].includes(f.settings?.type_auto?.state))
  const out = new Map()
  if (!cand.length) return out
  const ids = cand.map((f) => String(f.id))
  const apps = new Set((await q('select distinct folder_id::text as f from pro_panel_apps where folder_id = any($1::uuid[])', [ids]).catch(() => [])).map((r) => r.f))
  const paths = new Map(ids.map((id) => [id, []]))
  for (const r of await q(`select folder_id::text as f, path from pro_folder_files where folder_id = any($1::uuid[])
                           and (position('/' in path) = 0 or rtrim(lower(split_part(path, '/', 1)), '. ') = any($2::text[]))`, [ids, signalRoots()])) paths.get(r.f)?.push(r.path)
  for (const r of await q(`select folder_id::text as f, path from pro_folder_kit where folder_id = any($1::uuid[]) and type in ('skill','agent','command')`, [ids]).catch(() => [])) paths.get(r.f)?.push(r.path)
  for (const id of ids) {
    if (apps.has(id)) continue
    const s = suggestOf([], paths.get(id) || [])
    if (s) out.set(id, s)
  }
  return out
}
// one item's suggestion for this viewer (GET /folders/:slug) → 'kit' | 'skill' | null
export async function suggestFor(folder, role) {
  return (await suggestions([{ ...folder, role }])).get(String(folder.id)) || null
}
// The band's 「이 지식은 스킬 구조예요 — 유형을 스킬로 바꿀까요?」 (GET /folders/:slug): a plain knowledge with a SKILL.md at its top, not kept and
// not a legacy top copy — for its editors (only the owner may change it: canChange), with what stands in the way for the owner
// (problem: a code of skillPlan). → {to: 'skill', canChange, problem?, places?} | null
export async function typeOfferFor(folder, user, role) {
  if (!plainManaged(folder) || folder.settings?.template || folder.settings?.type_kept || folder.settings?.local_chat || folder.settings?.made) return null
  if (folder.settings?.skill_offer?.registered && '' in folder.settings.skill_offer.registered) return null
  if (['pending', 'running'].includes(folder.settings?.type_auto?.state)) return null
  if (S.RANK[role] < S.RANK.editor) return null
  const tops = (await q(`select path from pro_folder_files where folder_id=$1 and position('/' in path) = 0`, [folder.id])).map((r) => r.path)
  if (!typeOf(tops).skillMd) return null
  const canChange = role === 'owner'
  if (!canChange) return { to: 'skill', canChange }
  try { await skillPlan(folder, { viewer: user }) } catch (e) { return { to: 'skill', canChange, problem: e.code || 'failed', ...(e.places ? { places: e.places } : {}), message: e.message } }
  return { to: 'skill', canChange }
}
// what GET /folders/:slug says of the type (type_auto as the page shows it)
export const autoView = (ta) => (ta ? { state: ta.state, want: ta.want, result: ta.result || null, error: ta.error || null, ...(ta.signals ? { signals: ta.signals } : {}),
  ...(ta.name ? { name: ta.name } : {}), ...(ta.notes ? { notes: ta.notes } : {}), ...(ta.via ? { via: ta.via } : {}) } : null)

// ---------- every ten minutes, per company (localAgents/pcTools.js startSweeper's frame) ----------
// a type left pending (no turn was free) or a running one whose server stopped; a skill's run copy that could not be made; members' copies of
// those who may not run the skill any more (a change the member paths missed)
export async function sweep() {
  let n = 0
  for (const f of await q(`select * from pro_folders where tenant_id=$1 and settings->'type_auto'->>'state' in ('pending','running') and ${S.notTrashed('pro_folders')}`, [T()])) {
    const r = await applyFirst(f).catch((e) => { console.warn(`[knowledge-types] sweep '${f.slug}': ${e.message}`); return null })
    if (r?.state === 'done') n++
  }
  for (const f of await q(`select * from pro_folders where tenant_id=$1 and kind='skill' and settings->>'skill_copy' = 'stale'`, [T()])) {
    await SK.materialize(f).then(() => n++).catch((e) => console.warn(`[knowledge-types] run copy '${f.settings?.skill_name}': ${e.message}`))
  }
  for (const f of await q(`select * from pro_folders where tenant_id=$1 and kind='skill' and settings->'member_copies' is not null and settings->'member_copies' <> '{}'::jsonb`, [T()])) {
    n += await SK.pruneMemberCopies(f).catch(() => 0)
  }
  return n
}

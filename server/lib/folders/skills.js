// Skills as shared folders (스킬 공유). A skill's folder (kind 'skill') holds its files on main;
// changes are variations; a 반영 요청 is process-gpt's resource_pull_requests row; only the author
// (tenant_skills.owner_id / pro_skill_visibility.author_id) or the boss of an agent that uses the
// skill (pro_agent_owners × agent_skills) may merge.
// Visibility: a new skill is private — it is NOT installed as a tenant skill (so no one else's
// run can load or list it); the author's own runs get a copy at /workspace/.pro-skills/<uid>/<name>
// and are told to follow it. Sharing installs it (deepagents /skills/upload → tenant_skills), and
// after every merge the installed (or private) copy is brought in line with main.
// When the tenant has a git provider (tenant_git_config), process-gpt's own skill repository and PR
// routes hold the branches; that mode is detected and reported (see design.md) — locally there is
// none, so the folder's own git does the work.
import fs from 'node:fs/promises'
import { openAsBlob, createReadStream, createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { chat } from '../llm.js'
import { emit } from '../bus.js'
import * as G from './git.js'
import * as S from './service.js'
import { reindex } from './indexer.js'
import { runAgent } from './runner.js'
import { addMessage } from '../store.js'
import { PGPT_ROOT } from '../paths.js'
import { L, isEn, langOf } from '../lang.js'
import { dropLinks } from '../noLinks.js'

const T = () => config.tenantId
const PGPT = PGPT_ROOT
const err = (status, message, code = null) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
export const installedDir = (name) => path.join(PGPT, 'services/deepagents/skills', config.tenantId, 'local', name)
const privateRoot = (userId) => path.join(S.workspaceDir(), '.pro-skills', String(userId).slice(0, 8))
export const privateDir = (userId, name) => path.join(privateRoot(userId), name)
export const privateContainer = (userId, name) => `/workspace/.pro-skills/${String(userId).slice(0, 8)}/${name}`
const exists = (p) => fs.stat(p).then(() => true, () => false)
const run = (cmd, args, opts = {}) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 64 << 20, ...opts }, (e, out) => (e ? rej(e) : res(out))))

export async function providerConfigured() {
  const [r] = await q('select count(*)::int as n from tenant_git_config where tenant_id=$1', [T()]).catch(() => [{ n: 0 }])
  return r.n > 0
}

// visibility of a skill: its row, or — for a skill installed before sharing existed — tenant-wide
export async function visibility(name) {
  const [v] = await q('select * from pro_skill_visibility where tenant_id=$1 and skill_name=$2', [T(), name])
  if (v) return v
  const [ts] = await q('select owner_id from tenant_skills where tenant_id=$1 and skill_name=$2', [T(), name])
  if (ts || await exists(installedDir(name))) return { skill_name: name, visibility: 'tenant', author_id: ts?.owner_id || null, legacy: true }
  return null
}
export async function bossesOf(name) {
  return (await q(`select distinct o.owner_user_id::text as id from agent_skills a join pro_agent_owners o on o.agent_user_id=a.user_id and o.tenant_id=a.tenant_id
                   where a.tenant_id=$1 and a.skill_name=$2`, [T(), name])).map((r) => r.id)
}
export async function canMerge(folder, user) {
  const name = folder.settings?.skill_name
  const v = await visibility(name)
  if (v?.author_id && String(v.author_id) === String(user.id)) return true
  if ((await bossesOf(name)).includes(String(user.id))) return true
  // (a skill that was a knowledge item: its editors and owners merge and write it as before — S.fromKnowledge)
  if (S.fromKnowledge(folder) && user?.id) {
    const [m] = await q(`select role from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2`, [folder.id, String(user.id)])
    return !!m && S.RANK[m.role] >= S.RANK.editor
  }
  return false
}

// ---------- a skill item's main written outside a merge (openspec/changes/knowledge-types 결정 6) ----------
// A skill's main is what runs read: a file uploaded into it, an editor's save, GitHub's 받기, a computer's push — only by those who may merge
// it (its author, the owners of agents that use it — and a knowledge-origin skill's editors, canMerge). Anyone else sends theirs as a variation.
// One check for every such way in.
export const SKILL_MAIN_TEXT = () => L('이 스킬은 작성자 · 담당자가 고쳐요 — 고칠 내용은 변형으로 내 주세요', 'The author and the owners of agents using this skill change it — send what you would change as a variation')
export async function assertMainWrite(folder, user) {
  if (folder?.kind !== 'skill') return
  if (!user?.id || !(await canMerge(folder, user))) throw Object.assign(new Error(SKILL_MAIN_TEXT()), { status: 403, code: 'skill_main' })
}

// ---------- who runs a skill (its audience — openspec/changes/knowledge-types 결정 14) ----------
// A skill's audience: 'tenant' (shared with the company), 'members' (a private skill whose item says so — settings.skill_audience: its author
// and the item's members with the run role or more), 'private' (its author only). pro_skill_visibility keeps 'private' for both of the
// last two: an older server reads a members' skill as its author's own, never as wider.
export const audienceOf = (folder, v) => (v?.visibility === 'tenant' ? 'tenant' : folder?.settings?.skill_audience === 'members' ? 'members' : 'private')
// May this person's runs use the skill (and make their own fork of it)? → 'author' · 'tenant' · 'merge' (an owner of an agent that uses it) ·
// 'member' (a members' skill, run role or more in its item) · null. Asked of the database each time — never kept.
export async function runAccess(folder, user) {
  if (!folder || folder.kind !== 'skill' || !user?.id) return null
  const name = folder.settings?.skill_name
  const v = await visibility(name)
  if (!v) return null
  if (v.author_id && String(v.author_id) === String(user.id)) return 'author'
  if (v.visibility === 'tenant') return 'tenant'
  if ((await bossesOf(name)).includes(String(user.id))) return 'merge'
  if (audienceOf(folder, v) !== 'members') return null
  const [m] = await q(`select role from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2`, [folder.id, String(user.id)])
  return m && S.RANK[m.role] >= S.RANK.runner ? 'member' : null
}

// ---------- folders ----------
export async function skillFolder(name) {
  const [f] = await q(`select * from pro_folders where tenant_id=$1 and kind='skill' and settings->>'skill_name'=$2`, [T(), name])
  return f || null
}
const slugFor = (name) => `skill-${String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || crypto.createHash('sha1').update(name).digest('hex').slice(0, 8)}`

// a skill's folder, made from its files the first time someone opens it (installed or private)
export async function ensureSkillFolder(name, { fromDir, author, cards = true } = {}) {
  const found = await skillFolder(name)
  if (found) return found
  const vis = await visibility(name)
  const src = fromDir || (vis?.visibility === 'private' && vis.author_id ? privateDir(vis.author_id, name) : installedDir(name))
  if (!(await exists(src))) throw err(404, L(`'${name}' 스킬의 파일을 찾지 못했어요.`, `I couldn't find the files of the skill '${name}'.`))
  let slug = slugFor(name)
  // (any folder's slug — one in the trash too — and anything already on the disk there is taken: folders/service.js slugTaken)
  for (let i = 2; await S.slugTaken(slug); i++) slug = `${slugFor(name)}-${i}`
  const dir = path.join(S.foldersRoot(), slug)
  await fs.mkdir(dir, { recursive: true })
  if ((await fs.readdir(dir)).length) throw err(409, L('스킬 자리를 만들지 못했어요. 잠시 뒤 다시 해 주세요.', "The skill folder's place couldn't be made. Please try again in a moment."))
  await G.git(dir, ['init', '-q', '-b', 'main'])
  await fs.cp(src, dir, { recursive: true, filter: (p) => !/(^|\/)(\.git|__pycache__|\.DS_Store)(\/|$)/.test(p) })
  const authorId = author?.id || vis?.author_id || null
  const [u] = authorId ? await q('select username, email from users where id=$1 and tenant_id=$2', [authorId, T()]) : []
  await G.commitAll(dir, L(`스킬 '${name}' 가져오기`, `Import skill '${name}'`), { name: author?.name || u?.username || L('스킬 작성자', 'Skill author'), email: author?.email || u?.email })
  const md = await fs.readFile(path.join(dir, 'SKILL.md'), 'utf8').catch(() => '')
  const desc = (/^description:\s*(.+)$/m.exec(md)?.[1] || '').replace(/^["']|["']$/g, '').slice(0, 160)
  const [f] = await q(`insert into pro_folders (tenant_id, slug, name, description, kind, repo_path, settings, created_by)
                       values ($1,$2,$3,$4,'skill',$5,$6,$7) returning *`, [T(), slug, name, desc || L('스킬', 'Skill'), dir, { skill_name: name }, authorId])
  if (authorId) await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,'owner',$3) on conflict do nothing`, [f.id, String(authorId), authorId])
  if (vis && !vis.legacy) await q('update pro_skill_visibility set folder_id=$3 where tenant_id=$1 and skill_name=$2', [T(), name, f.id])
  await reindex(f, { cards }).catch(() => {})
  return f
}

// a skill's name as its folder name is matched (case, '-' '_' and spaces aside)
export const nameKey = (n) => String(n || '').normalize('NFC').toLowerCase().replace(/[\s_-]+/g, '-')
// the names installed for the company: the skill folders on disk and tenant_skills (a skill folder's row comes when it is first opened)
async function companyNames() {
  const names = new Set((await fs.readdir(path.dirname(installedDir('x'))).catch(() => [])).filter((n) => !n.startsWith('.')))
  for (const r of await q('select skill_name from tenant_skills where tenant_id=$1', [T()])) names.add(r.skill_name)
  return names
}
// the skills a person can see in the folder screen: shared ones, and their own private ones
export async function listSkills(user) {
  const names = await companyNames()
  const vis = await q('select * from pro_skill_visibility where tenant_id=$1', [T()])
  for (const v of vis) names.add(v.skill_name)
  const folders = new Map((await q(`select f.*, (select count(*) from pro_folder_variations v where v.folder_id=f.id and v.status in ('open','ready','conflicted'))::int as live
                                    from pro_folders f where tenant_id=$1 and kind='skill'`, [T()])).map((f) => [f.settings?.skill_name, f]))
  const owners = new Map((await q('select skill_name, owner_id from tenant_skills where tenant_id=$1', [T()])).map((r) => [r.skill_name, String(r.owner_id)]))
  const users = new Map((await q('select id::text, username from users where tenant_id=$1', [T()])).map((r) => [r.id, r.username]))
  // the private skill items this person is a member of (a knowledge whose type became a skill keeps its members — openspec/changes/
  // knowledge-types): listed for them with their audience (「구성원 공개」 · 「비공개 — 작성자만 실행」); whether their runs use one is runAccess's
  // (their role in it rides along — 새 프로젝트's 「작업할 지식」 lists it for a role that may make a variation: openspec/changes/project-start-pick-types)
  const memberOf = new Map((await q(`select f.settings->>'skill_name' as name, m.role from pro_folders f join pro_folder_members m on m.folder_id=f.id and m.principal_type='user' and m.principal_id=$2
                                      where f.tenant_id=$1 and f.kind='skill' and ${S.notTrashed('f')}`, [T(), String(user.id)])).filter((r) => r.name).map((r) => [r.name, r.role]))
  const out = []
  for (const name of names) {
    const v = vis.find((x) => x.skill_name === name)
    const visibilityOf = v?.visibility || 'tenant'
    const author = v?.author_id ? String(v.author_id) : owners.get(name) || null
    const member = memberOf.has(name) && author !== String(user.id)
    if (visibilityOf === 'private' && author !== String(user.id) && !member) continue
    const f = folders.get(name)
    out.push({ name, visibility: visibilityOf, audience: audienceOf(f, v || { visibility: visibilityOf }), ...(member ? { member: true, role: memberOf.get(name) } : {}),
      ...(S.fromKnowledge(f) ? { fromKnowledge: true } : {}),
      author: author ? { id: author, name: users.get(author) || '' } : null, mine: author === String(user.id), folder: f ? { slug: f.slug, live: f.live, updated_at: f.updated_at, description: f.description } : null,
      // the skills it calls that were not there when it was registered (folders/skillOffer.js — 「필요한 스킬 N개 없음」): those still missing
      needs: Array.isArray(f?.settings?.needs) ? f.settings.needs : [] })
  }
  const seen = new Set(out.map((s) => nameKey(s.name)))
  for (const s of out) s.needs = s.needs.filter((n) => n?.name && !seen.has(nameKey(n.name)))
  return out.sort((a, b) => (b.mine - a.mine) || String(b.folder?.updated_at || '').localeCompare(String(a.folder?.updated_at || '')) || a.name.localeCompare(b.name))
}

// ---------- a new skill (from skill-creator's draft) starts private ----------
export async function saveDraftPrivate(user, hostDir, name, { cards = true } = {}) {
  if (await visibility(name)) throw err(409, L(`'${name}' 이름의 스킬이 이미 있어요.`, `A skill named '${name}' already exists.`))
  await q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,$2,'private',$3)`, [T(), name, user.id])
  const f = await ensureSkillFolder(name, { fromDir: hostDir, author: user, cards })
  await materialize(f)
  return f
}

// main of the skill folder at `rev` → a run copy at `target` (written whole: what was there goes). A top skill.md in another case is the copy's
// SKILL.md (where runs look: a skill item changed in place from a knowledge keeps its own file name in main — openspec/changes/knowledge-types)
async function copyTo(folder, target, rev = folder.default_branch) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pro-skill-'))
  try {
    await run('sh', ['-c', `git -C "$1" archive --format=tar "$3" | tar -x -C "$2"`, 'sh', folder.repo_path, tmp, rev])
    await dropLinks(tmp)
    const top = (await fs.readdir(tmp).catch(() => [])).filter((n) => n.toLowerCase().replace(/[. ]+$/, '') === 'skill.md')
    if (top.length && !top.includes('SKILL.md')) await fs.rename(path.join(tmp, top[0]), path.join(tmp, 'SKILL.md'))
    // (the server's own .gitattributes is no file of the skill)
    if (!folder.settings?.champion && !folder.settings?.origin) await fs.rm(path.join(tmp, '.gitattributes'), { force: true }).catch(() => {})
    // (whole, then swapped in by rename beside it — a run reading the copy never sees half of it)
    await fs.mkdir(path.dirname(target), { recursive: true })
    const stage = `${target}.new-${process.pid}-${Date.now().toString(36)}`, old = `${target}.old-${process.pid}-${Date.now().toString(36)}`
    await fs.cp(tmp, stage, { recursive: true })
    const had = await fs.rename(target, old).then(() => true).catch(() => false)
    await fs.rename(stage, target)
    if (had) await fs.rm(old, { recursive: true, force: true }).catch(() => {})
  } finally { fs.rm(tmp, { recursive: true, force: true }).catch(() => {}) }
  return target
}
// main of the skill folder → where runs read it (installed tenant skill, or the author's copy); the main it copied is kept on the item
// (settings.skill_main — main moving outside a merge is followed once: folders/indexer.js) and the members' own copies follow it (a 「구성원」
// skill — openspec/changes/knowledge-types 결정 14)
export async function materialize(folder) {
  const name = folder.settings.skill_name
  const v = await visibility(name)
  const target = v?.visibility === 'private' ? privateDir(v.author_id, name) : installedDir(name)
  const head = await G.head(folder.repo_path, folder.default_branch).catch(() => null)
  await copyTo(folder, target, head || folder.default_branch)
  if (head && folder.id) {
    await q(`update pro_folders set settings = (coalesce(settings, '{}'::jsonb) - 'skill_copy') || jsonb_build_object('skill_main', $2::text) where id=$1 and kind='skill'`, [folder.id, head])
      .catch((e) => console.warn('[skills] main mark', e.message))
    // (the members' own copies follow main when each is used next — memberCopy, from the member's run note: a main that moves often — an
    // editor's saves in a skill that was knowledge — copies only what is used, never every member's copy each time)
  }
  return target
}

// ---------- the members' run copies (a 「구성원」 skill — openspec/changes/knowledge-types 결정 14) ----------
// A member who may run it gets their own copy where a private skill's runs read (privateDir — /workspace/.pro-skills/<person>/<name>),
// made when it is put in their run's note and again only when main moved since (settings.member_copies: {person: {main, at, told?}} — the
// main each copy holds, the same on every server). A copy goes when its person may not run it any more.
const copiesOf = async (folderId) => ((await q('select settings from pro_folders where id=$1', [folderId]))[0]?.settings?.member_copies) || {}
async function noteCopy(folderId, userId, entry) {
  await q(`update pro_folders set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{member_copies}', coalesce(settings->'member_copies', '{}'::jsonb) || jsonb_build_object($2::text, $3::jsonb))
           where id=$1`, [folderId, String(userId), JSON.stringify(entry)])
}
export async function memberCopy(folder, userId) {
  const name = folder.settings?.skill_name
  const dir = privateDir(userId, name)
  const head = await G.head(folder.repo_path, folder.default_branch)
  const had = (await copiesOf(folder.id))[String(userId)] || null
  if (had?.main === head && await exists(path.join(dir, 'SKILL.md'))) return { dir, made: false, entry: had }
  await copyTo(folder, dir, head)
  const entry = { main: head, at: new Date().toISOString(), ...(had?.told ? { told: had.told } : {}) }
  await noteCopy(folder.id, userId, entry)
  return { dir, made: true, entry }
}
// main moved: the copies there are follow it (only those already made — nobody's copy is made here)
// the copies of these people (null: everyone's) go
export async function dropMemberCopies(folder, userIds = null) {
  const name = folder.settings?.skill_name
  const copies = await copiesOf(folder.id)
  const ids = (userIds || Object.keys(copies)).map(String)
  if (!ids.length) return 0
  for (const uid of ids) {
    // (never the author's own copy — the same place a private skill's runs read)
    const v = name ? await visibility(name) : null
    if (name && !(v?.author_id && String(v.author_id) === uid)) await fs.rm(privateDir(uid, name), { recursive: true, force: true }).catch(() => {})
  }
  await q(`update pro_folders set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{member_copies}', coalesce(settings->'member_copies', '{}'::jsonb) - $2::text[]) where id=$1`, [folder.id, ids])
  return ids.length
}
// the copies of those who may not run it any more (left the item, down to viewer, the audience back to 「비공개」, shared with the company)
export async function pruneMemberCopies(folder) {
  const f = (await q('select * from pro_folders where id=$1', [folder.id]))[0] || folder
  const copies = f.settings?.member_copies || {}
  const gone = []
  for (const uid of Object.keys(copies)) {
    const how = await runAccess(f, { id: uid })
    if (how !== 'member' && how !== 'merge') gone.push(uid)
  }
  if (gone.length) await dropMemberCopies(f, gone)
  return gone.length
}

// The 「구성원」 skills a person's turn may use (openspec/changes/knowledge-types 결정 14 — the model chooses by name and description, as it
// chooses an installed company skill; nothing reads the person's words to pick one): those of items they run in (runner or more) whose
// audience is 「구성원」, the latest changed first, at most `max`. Each one's copy is made here when it is missing or main moved since.
// text: the person's message — a skill called by `/<name>` (its form, not its meaning) is to be used first. → {text, skills: [{name, runsOff,
// tell}]} (runsOff: the person may not merge it and it has run settings — left off in their runs; tell: say so once in their chat)
export async function memberSkillsNote(user, text = '', { max = 20 } = {}) {
  if (!user?.id) return { text: '', skills: [] }
  const rows = await q(`select f.* from pro_folders f join pro_folder_members m on m.folder_id=f.id and m.principal_type='user' and m.principal_id=$2
                        where f.tenant_id=$1 and f.kind='skill' and f.settings->>'skill_audience' = 'members' and m.role in ('runner','editor','owner')
                          and ${S.notTrashed('f')} order by f.updated_at desc limit $3`, [T(), String(user.id), Math.max(1, max * 2)])
  const lines = [], skills = []
  const said = String(text || '')
  for (const f of rows) {
    if (skills.length >= max) break
    const how = await runAccess(f, user).catch(() => null)
    // (their own skill — the author's way stays as it is; a company skill is installed for them already)
    if (how !== 'member' && how !== 'merge') continue
    const name = f.settings.skill_name
    let copy
    try { copy = await memberCopy(f, user.id) } catch (e) { console.warn(`[skills] member copy '${name}': ${e.message}`); continue }
    const mayMerge = await canMerge(f, user).catch(() => false)
    const runs = mayMerge ? [] : await runSettingsOf(f).catch(() => [])
    const runsOff = runs.length > 0
    const tell = runsOff && !copy.entry?.told
    // (what the skill says it is for: its SKILL.md's description — a knowledge changed into a skill keeps the item's own description)
    const md = await fs.readFile(path.join(copy.dir, 'SKILL.md'), 'utf8').catch(() => '')
    const desc = ((await import('./skillOffer.js')).frontOf(md.slice(0, 64 * 1024), name).description || f.description || '').replace(/\s+/g, ' ').slice(0, 300)
    skills.push({ name, slug: f.slug, runsOff, runs, tell, description: desc })
    lines.push(L(`- '${name}': ${desc} — 사본: ${privateContainer(user.id, name)}/SKILL.md${runsOff ? ' (이 사람의 실행에서는 이 스킬의 실행 설정 — 설정 파일과 front matter 의 hooks · allowed-tools 같은 실행 키 — 을 켜지 않아요. 그 설정은 따르지 말고 나머지 절차만 쓰세요)' : ''}`,
      `- '${name}': ${desc} — copy: ${privateContainer(user.id, name)}/SKILL.md${runsOff ? " (this person's runs leave its run settings off — its settings files and front matter run keys such as hooks or allowed-tools: do not follow them, use the rest of the procedure)" : ''}`))
  }
  if (!skills.length) return { text: '', skills: [] }
  const called = skills.find((s) => said.includes(`/${s.name}`))
  const head = L('[구성원 스킬] 이 사람이 구성원으로 쓸 수 있는 스킬이에요(설치 목록에는 없어요). 요청에 맞으면 그 사본의 SKILL.md 를 읽고 절차대로 하세요(같은 폴더의 파일도 참고):',
    '[Member skills] Skills this person may use as a member of them (not in the installed list). When one fits the request, read its copy\'s SKILL.md and follow it (see the files beside it too):')
  const first = called ? `\n${L(`사람이 /${called.name} 로 불렀어요 — 이 스킬을 먼저 쓰세요.`, `The person called /${called.name} — use this skill first.`)}` : ''
  return { text: `\n\n${head}\n${lines.join('\n')}${first}`, skills }
}
// once a person was told their runs leave a skill's run settings off (memberSkillsNote tell)
export async function markTold(folderSlugOrId, userId) {
  const [f] = await q(`select id, settings from pro_folders where tenant_id=$1 and (slug=$2 or id::text=$2)`, [T(), String(folderSlugOrId)])
  if (!f) return
  const c = f.settings?.member_copies?.[String(userId)]
  if (c) await noteCopy(f.id, userId, { ...c, told: new Date().toISOString() })
}
// what of a skill's main runs things by itself on a computer: its front matter's run keys and the run settings files (kit.js frontRuns ·
// localAgents/chat.js RUN_SETTINGS — the template-folders CLI rule's own reading)
async function runSettingsOf(folder) {
  const { frontRuns } = await import('./kit.js')
  const { RUN_SETTINGS } = await import('../localAgents/chat.js')
  const tree = await G.lsTree(folder.repo_path, folder.default_branch)
  const fold = (p) => p.split('/').map((n) => n.toLowerCase().replace(/[. ]+$/, '')).join('/')
  const out = tree.map((x) => x.path).filter((p) => RUN_SETTINGS.includes(fold(p)))
  const md = tree.find((x) => !x.path.includes('/') && fold(x.path) === 'skill.md')
  if (md) {
    const buf = await G.git(folder.repo_path, ['cat-file', 'blob', md.sha], { buffer: true }).catch(() => null)
    if (buf) out.push(...frontRuns(buf.subarray(0, 1024 * 1024).toString('utf8'), { truncated: buf.length > 1024 * 1024 }))
  }
  return out
}

// 전사에 공유: install as a tenant skill (deepagents' own upload: tenant_skills row, owner = author). The ZIP (zipDir — UTF-8 names) goes from its file, never read
// whole into memory here (a skill carries up to one upload's bytes — openspec/changes/skill-size-no-limit); deepagents refusing it for
// its size (413 — its SKILL_UPLOAD_MAX_MB) is said as that, by the status alone: the skill stays as it was (private), to share again once
// that limit is raised
export async function share(folder, user, jwt) {
  const name = folder.settings.skill_name
  const v = await visibility(name)
  if (!v || String(v.author_id) !== String(user.id)) throw err(403, L('스킬을 공유할 수 있는 사람은 작성자예요.', 'Only the author can share the skill.'))
  if (v.visibility === 'tenant') return { shared: true }
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pro-skill-'))
  try {
    const dir = path.join(tmp, name)
    await fs.mkdir(dir)
    await run('sh', ['-c', `git -C "$1" archive --format=tar main | tar -x -C "$2"`, 'sh', folder.repo_path, dir])
    await dropLinks(dir)
    const zip = path.join(tmp, `${name}.zip`)
    await zipDir(dir, name, zip)
    const size = (await fs.stat(zip)).size
    const form = new FormData()
    form.set('tenant_id', config.tenantId)
    form.set('owner_id', user.id)
    // (the name as it is — deepagents takes it over the ZIP's folder name)
    form.set('skill_name', name)
    form.set('file', await openAsBlob(zip), `${name}.zip`)
    const r = await fetch(`${config.deepagentsUrl}/skills/upload`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: form })
    const j = await r.json().catch(() => ({}))
    if (r.status === 413) {
      const mb = `${(size / 1048576).toFixed(1)} MB`
      throw err(413, L(`에이전트 서버가 받는 스킬 크기를 넘어 회사에 공유하지 못했어요(압축해서 ${mb}) — 스킬은 내 스킬로 남아 있어요. 에이전트 서버의 한도가 늘면 스킬 화면에서 다시 공유할 수 있어요.`,
        `Over the skill size the agent server takes, so it was not shared with the company (${mb} zipped) — it stays your own skill. Share it again from the skill's screen once that limit is raised.`), 'agent_too_big')
    }
    if (!r.ok) throw err(r.status, j.error || L(`스킬을 설치하지 못했어요 (${r.status})`, `I couldn't install the skill (${r.status})`))
  } finally { fs.rm(tmp, { recursive: true, force: true }).catch(() => {}) }
  await q(`update pro_skill_visibility set visibility='tenant', shared_at=now(), shared_by=$3 where tenant_id=$1 and skill_name=$2`, [T(), name, user.id])
  await fs.rm(privateDir(user.id, name), { recursive: true, force: true }).catch(() => {})
  // (a 「구성원」 skill's members run the company's install now: their own copies go)
  if (folder.id) await dropMemberCopies(folder).catch((e) => console.warn('[skills] member copies', e.message))
  await materialize(folder)
  return { shared: true }
}
// A skill's folder as a ZIP for deepagents (its /skills/upload unpacks it with python's zipfile): every file under `name/`, its name in
// UTF-8 with the flag that says so (JSZip sets it for a name that is not ASCII) — the zip command does not set it, and python then reads a
// Korean name (견적서-쓰기, 양식.md) as cp437; each file streamed from the disk, never the whole skill in memory. What is compressed
// already (pictures, video, archives, office files — by the file's extension) is stored as it is: deflating it again only takes time.
const PACKED = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'heic', 'mp3', 'm4a', 'aac', 'ogg', 'mp4', 'mov', 'webm', 'mkv', 'zip', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar',
  'woff', 'woff2', 'pdf', 'docx', 'xlsx', 'pptx', 'hwpx', 'odt', 'ods', 'odp', 'jar', 'apk'])
async function zipDir(dir, name, out) {
  const JSZip = (await import('jszip')).default
  const z = new JSZip()
  for (const e of await fs.readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue
    const abs = path.join(e.parentPath ?? e.path, e.name)
    const ext = path.extname(e.name).slice(1).toLowerCase()
    z.file(`${name}/${path.relative(dir, abs).split(path.sep).join('/')}`, createReadStream(abs), { binary: true, compression: PACKED.has(ext) ? 'STORE' : 'DEFLATE' })
  }
  await pipeline(z.generateNodeStream({ type: 'nodebuffer', streamFiles: true, compression: 'DEFLATE', compressionOptions: { level: 6 } }), createWriteStream(out))
}
export async function keepPrivate(folder, user) {
  await q(`update pro_skill_visibility set asked_at=coalesce(asked_at, now()) where tenant_id=$1 and skill_name=$2 and author_id=$3`, [T(), folder.settings.skill_name, user.id])
}

// the learned ways of a person (lib/learned/ways.js · sql/101) → {all, off, resting}: off = put away, or every one while the company has
// learning off; one shared with the company is a company skill, and none of these — handed to no run, however it is called; resting = handed only when called by name
export async function learnedOf(userId) {
  const rows = await q(`select w.skill, w.paused, w.removed_at from pro_learned_ways w join pro_skill_visibility v on v.tenant_id=w.tenant_id and v.skill_name=w.skill
    and v.visibility='private' and v.author_id::text=w.user_id where w.tenant_id=$1 and w.user_id=$2`, [T(), String(userId)]).catch(() => [])
  const on = rows.length > 0 && !!(await (await import('../raise/ladder.js')).raiseOn(T()).catch(() => null))?.learn
  const names = (l) => new Set(l.map((r) => r.skill))
  return { all: names(rows), off: names(rows.filter((r) => !on || r.removed_at)), resting: names(rows.filter((r) => r.paused)) }
}
// which of these names the text calls by `/<name>`, the longest first. `/견적서-정리` calls that skill, not 「견적서」: a name ends there (no
// letter of a skill name goes on), and no other skill of the company with a longer name that starts the same is the one called
export async function calledSkills(text, names) {
  const t = String(text || ''), ends = (n) => { for (let i = t.indexOf(`/${n}`); i >= 0; i = t.indexOf(`/${n}`, i + 1)) if (!/[\w-]/.test(t[i + 1 + n.length] || '')) return true; return false }
  const hit = names.filter(ends).sort((a, b) => b.length - a.length)
  if (!hit.length) return []
  const all = (await q(`select settings->>'skill_name' as n from pro_folders f where tenant_id=$1 and kind='skill' and strpos($2, '/' || (settings->>'skill_name')) > 0 and ${S.notTrashed('f')}`, [T(), t]).catch(() => [])).map((r) => r.n)
  for (const n of await companyNames().catch(() => [])) if (t.includes(`/${n}`)) all.push(n)
  return hit.filter((n) => ![...all, ...hit].some((x) => x !== n && x.startsWith(n)))
}
// a private skill the author names in chat ("/이름" or the name itself): where their run reads it
export async function privateSkillFor(user, text) {
  const mine = await q(`select skill_name from pro_skill_visibility where tenant_id=$1 and author_id=$2 and visibility='private'`, [T(), user.id])
  const t = String(text || '')
  // (a way learned from a raise is offered to the model instead — lib/learned/ways.js: only its own `/<name>` call finds it here)
  // (not one that is off — ways.js offCalled says so to the person)
  const { all: learned, off } = mine.length ? await learnedOf(user.id) : { all: new Set(), off: new Set() }
  // (the longest name first: `/정산-월말` is not `/정산`)
  const called = await calledSkills(t, mine.map((r) => r.skill_name))
  const hit = mine.find((r) => r.skill_name === called[0]) || mine.sort((a, b) => b.skill_name.length - a.skill_name.length).find((r) => !learned.has(r.skill_name) && /스킬|skill/i.test(t) && (t.includes(r.skill_name) || t.includes(r.skill_name.replace(/-/g, ' '))))
  if (!hit || off.has(hit.skill_name)) return null
  const f = await skillFolder(hit.skill_name)
  if (f) await materialize(f)
  return { name: hit.skill_name, path: `${privateContainer(user.id, hit.skill_name)}/SKILL.md`, folder: f, learned: learned.has(hit.skill_name) }
}

// ---------- 반영 요청 (resource_pull_requests) ----------
async function prTriggerExists() {
  const [r] = await q(`select count(*)::int as n from pg_trigger where tgname='feedback_merge_request_notification_trigger'`)
  return r.n > 0
}
export async function prOf(v) {
  if (!v.source?.pr_id) return null
  const [pr] = await q('select * from resource_pull_requests where id=$1', [v.source.pr_id])
  return pr || null
}

// refresh: a request still open takes the new title and summary (a fork's — skillForks.js: one request per fork, its reviewers told once)
export async function requestMerge(folder, v, user, { title, description, refresh = false } = {}) {
  const name = folder.settings.skill_name
  const existing = await prOf(v)
  if (existing && ['OPEN', 'CHANGES_REQUESTED', 'APPROVED'].includes(existing.status)) {
    if (refresh) await q(`update resource_pull_requests set title=$2, description=$3, updated_at=now() where id=$1`, [existing.id, title || v.title, description || v.change_card?.summary || existing.description || ''])
    return existing
  }
  const vis = await visibility(name)
  // (the author's own candidate — their fork — has no reviewer: process-gpt's trigger tells the reviewer, and the author asked it themself)
  const reviewer = vis?.author_id && String(vis.author_id) !== String(user.id) ? vis.author_id : null
  const [pr] = await q(`insert into resource_pull_requests (tenant_id, resource_type, resource_id, branch_name, base_branch, title, description, status, requester_id, reviewer_id)
                        values ($1,'skill',$2,$3,$4,$5,$6,'OPEN',$7,$8) returning *`,
  [T(), name, v.branch, folder.default_branch, title || v.title, description || v.change_card?.summary || '', [user.id], reviewer])
  await q(`update pro_folder_variations set source = source || $2, updated_at=now() where id=$1`, [v.id, { pr_id: pr.id }])
  // the owner hears about it from process-gpt's own trigger when it is installed; bosses (and the
  // owner otherwise) get the same kind of notification from here
  const to = new Set(await bossesOf(name))
  if (reviewer && !(await prTriggerExists())) to.add(String(reviewer))
  to.delete(String(user.id))
  for (const id of to) {
    await q(`insert into notifications (id, user_id, type, title, description, url, is_checked, time_stamp, from_user_id, tenant_id)
             values (gen_random_uuid(),$1,'merge_request',$2,$3,$4,false,now(),$5,$6)`,
    // in the recipient's saved language
    (await langOf(id)) === 'en'
      ? [id, `[Skill] Merge request — ${name}`, `${user.name} asked you to merge their changes to the '${name}' skill: ${pr.title}`, `/folders/${folder.slug}/v/${v.id}`, user.email || user.id, T()]
      : [id, `[스킬] 반영 요청 — ${name}`, `${user.name} 님이 '${name}' 스킬에 바꾼 점을 반영해 달라고 요청했어요: ${pr.title}`, `/folders/${folder.slug}/v/${v.id}`, user.email || user.id, T()])
    emit(id, 'notifications', {})
  }
  return pr
}

// after a merge: the run copy follows main, the PRs close, contributors are credited
// picks: {variationId: [paths]} of candidates only partly merged (「고른 파일 반영」 — merge.js): their request stays open, they stay candidates;
// then every open fork takes main, a fork with nothing left closes, and each candidate's person hears it (skillForks.js afterMerge)
export async function afterMerge(folder, variationIds, user, { picks = {} } = {}) {
  const name = folder.settings?.skill_name
  if (!name) return
  await materialize(folder).catch((e) => console.warn('[skills] materialize', e.message))
  const vis = await visibility(name)
  for (const id of variationIds) {
    const v = await S.variationById(id)
    const pr = await prOf(v)
    const requester = pr?.requester_id?.[0] || v.created_by || (v.holder_type === 'user' ? v.holder_id : null)
    const whole = v.status === 'merged'
    // the review is done: its Home cards go away (a candidate partly merged is still to review)
    if (whole) await q(`update notifications set is_checked=true where tenant_id=$1 and url=$2`, [T(), `/folders/${folder.slug}/v/${v.id}`])
    if (pr && whole) {
      await q(`update resource_pull_requests set status='MERGED', merged_at=now() where id=$1`, [pr.id])
      await q(`insert into resource_pr_reviews (pr_id, tenant_id, reviewer_id, action, comment) values ($1,$2,$3,'APPROVED',$4)`, [pr.id, T(), user.id, L('병합', 'Merged')])
    }
    if (requester) {
      const [u] = await q('select username from users where id::text=$1 and tenant_id=$2', [String(requester), T()])
      const type = pr && String(requester) !== String(vis?.author_id) ? 'PROPOSAL_APPROVED' : 'MODIFIED'
      await q(`insert into skill_contributions (tenant_id, skill_name, contributor_user_id, contributor_name, contribution_type, source_proposal_id) values ($1,$2,$3,$4,$5,$6)`,
        [T(), name, String(requester), u?.username || v.holder_name || null, type, pr?.id || null])
    }
  }
  await (await import('./skillForks.js')).afterMerge(folder, { variation_ids: variationIds, picks }, user).catch((e) => console.warn('[skill-forks] after merge', e.message))
}

export async function contributions(name) {
  return q(`select contributor_user_id as id, contributor_name as name, contribution_type as type, created_at from skill_contributions
            where tenant_id=$1 and skill_name=$2 order by created_at desc limit 50`, [T(), name])
}

// ---------- agent bosses ----------
export async function agentsUsing(name) {
  return q(`select a.user_id::text as id, u.username as name, u.agent_type, o.owner_user_id::text as boss_id, b.username as boss_name
            from agent_skills a join users u on u.id=a.user_id and u.tenant_id=a.tenant_id
            left join pro_agent_owners o on o.agent_user_id=a.user_id and o.tenant_id=a.tenant_id
            left join users b on b.id=o.owner_user_id and b.tenant_id=a.tenant_id
            where a.tenant_id=$1 and a.skill_name=$2 order by u.username`, [T(), name])
}
export async function setBoss(me, agentId, ownerId) {
  const [cur] = await q('select owner_user_id from pro_agent_owners where tenant_id=$1 and agent_user_id=$2', [T(), agentId])
  // the current boss hands it over; an agent without a boss can be claimed by anyone in the tenant
  if (cur && String(cur.owner_user_id) !== String(me.id)) throw err(403, L('이 에이전트의 담당자만 바꿀 수 있어요.', "Only this agent's owner can change it."))
  await q(`insert into pro_agent_owners (tenant_id, agent_user_id, owner_user_id, set_by) values ($1,$2,$3,$4)
           on conflict (tenant_id, agent_user_id) do update set owner_user_id=$3, set_by=$4, updated_at=now()`, [T(), agentId, ownerId, me.id])
}

// ---------- pre-merge verification ----------
// Local mode (no git provider): the same cases run with main's and the variation's skill, each
// graded. Cases come from the skill's saved scenarios when process-gpt has them, otherwise two are
// written from the variation's SKILL.md. With a provider, process-gpt's own verification route runs.
async function versionDir(folder, ref, room) {
  const dir = path.join(S.workspaceDir(), '.bpmn', room, 'skill', folder.settings.skill_name)
  await fs.rm(dir, { recursive: true, force: true })
  await fs.mkdir(dir, { recursive: true })
  await run('sh', ['-c', `git -C "$1" archive --format=tar "$3" | tar -x -C "$2"`, 'sh', folder.repo_path, dir, ref])
  await dropLinks(dir)
  return `/workspace/.bpmn/${room}/skill/${folder.settings.skill_name}`
}
async function writeCases(folder, v) {
  const md = (await G.show(folder.repo_path, v.branch, 'SKILL.md').catch(() => Buffer.from(''))).toString('utf8').slice(0, 6000)
  const changed = v.change_card?.summary || ''
  const m = await chat({ model: config.llm.fastModel, temperature: 0, json: true, messages: [
    { role: 'system', content: '스킬의 병합 전 회귀 검증 시나리오를 만든다. JSON 으로만: {"cases":[{"prompt":"사용자가 이 스킬에 줄 실제 요청 한 문장(필요한 입력값 포함)","expect":"좋은 결과가 갖춰야 할 점 1~2문장"}]} — 2개. 하나는 기존 핵심 동작, 하나는 이번 변경과 관련된 동작. 외부 계정·로그인이 필요 없는 요청으로.' },
    { role: 'user', content: `이번 변경: ${changed}\n\nSKILL.md:\n${md}` }] })
  return (JSON.parse(m.content).cases || []).slice(0, 2)
}
async function grade(c, output) {
  const m = await chat({ model: config.llm.fastModel, temperature: 0, json: true, messages: [
    { role: 'system', content: '스킬 실행 결과를 채점한다. 기대의 핵심(무엇을 담아야 하는지)을 갖췄으면 통과, 핵심이 빠졌거나 틀렸으면 실패. 사소한 문구·서식 차이나 덧붙인 설명은 실패 사유가 아니다. JSON 으로만: {"pass": true|false, "note": "판단 근거 한 문장(해요체)"}' },
    { role: 'user', content: `요청: ${c.prompt}\n기대: ${c.expect}\n\n결과:\n${String(output).slice(0, 6000)}` }] })
  const j = JSON.parse(m.content)
  return { pass: !!j.pass, note: String(j.note || '') }
}

// A verification runs in this server's memory: it has a deadline, and a row still 'running' long past
// it (the server restarted mid-run, or the agent never answered) is closed as failed when read.
const VERIFY_MS = () => Number(process.env.PRO_VERIFY_MS || 20 * 60000)

export async function verify(folder, v, user, jwt) {
  if (await providerConfigured()) {
    const pr = await prOf(v)
    if (!pr?.git_pr_number) throw err(409, L('git 공급자 모드에서는 process-gpt 의 병합 요청 번호가 있어야 검증할 수 있어요.', "In git provider mode a process-gpt merge request number is needed to verify."))
    const r = await fetch(`${config.deepagentsUrl}/skills/${encodeURIComponent(folder.settings.skill_name)}/pull-requests/${pr.git_pr_number}/verification?tenant_id=${config.tenantId}`,
      { method: 'POST', headers: { Authorization: `Bearer ${jwt}` } })
    return { mode: 'provider', ...(await r.json().catch(() => ({}))) }
  }
  const pr = await prOf(v)
  const [row] = await q(`insert into pro_skill_verifications (folder_id, variation_id, pr_id, mode, status, created_by) values ($1,$2,$3,'local','running',$4) returning *`,
    [folder.id, v.id, pr?.id || null, user.id])
  const stop = AbortSignal.timeout(VERIFY_MS())
  ;(async () => {
    try {
      const cases = await writeCases(folder, v)
      await q('update pro_skill_verifications set cases=$2 where id=$1', [row.id, JSON.stringify(cases)])
      const one = async (c, i, side) => {
        const room = `fold-verify-${row.id.slice(0, 8)}-${side}-${i}`
        const base = await versionDir(folder, side === 'base' ? folder.default_branch : v.branch, room)
        const out = await runAgent({ jwt, user, conversationId: room, signal: stop, message: L(`아래 요청을 이 스킬 문서의 절차대로 처리하세요: ${base}/SKILL.md (같은 폴더의 파일도 참고). 설치된 다른 스킬은 쓰지 마세요. 사람에게 되묻지 말고 필요한 값은 합리적으로 정해 끝까지 처리하세요.\n\n요청: ${c.prompt}`, `Handle the request below by following this skill document: ${base}/SKILL.md (see the files in the same folder too). Do not use other installed skills. Do not ask anyone back; choose any value you need sensibly and finish.\n\nRequest: ${c.prompt}`) })
        if (stop.aborted) throw stop.reason
        return { ...(await grade(c, out)), output: out.slice(0, 1500) }
      }
      const results = await Promise.all(cases.map(async (c, i) => {
        const [base, head] = await Promise.all([one(c, i, 'base'), one(c, i, 'head')])
        return { case: c, base, head }
      }))
      const summary = { cases: results.length, base_pass: results.filter((r) => r.base.pass).length, head_pass: results.filter((r) => r.head.pass).length, broken: results.filter((r) => r.base.pass && !r.head.pass).length }
      await q(`update pro_skill_verifications set status='succeeded', results=$2, summary=$3, updated_at=now() where id=$1`, [row.id, JSON.stringify(results), summary])
    } catch (e) {
      const why = stop.aborted || e?.name === 'TimeoutError' || e?.name === 'AbortError'
        ? L(`시간 초과 — ${Math.round(VERIFY_MS() / 60000)}분 안에 끝나지 않아 멈췄어요. 시나리오가 너무 크거나 에이전트가 응답하지 않았어요.`, `Timed out — stopped after ${Math.round(VERIFY_MS() / 60000)} min. The scenario was too big or the agent did not answer.`)
        : String(e?.message || e)
      await q(`update pro_skill_verifications set status='failed', error=$2, updated_at=now() where id=$1 and status='running'`, [row.id, why.slice(0, 400)])
    }
    emit(user.id, 'folders', { slug: folder.slug, variation: v.id })
  })()
  return row
}
export async function latestVerification(v) {
  const [r] = await q('select * from pro_skill_verifications where variation_id=$1 order by created_at desc limit 1', [v.id])
  if (r?.status === 'running' && Date.now() - new Date(r.created_at).getTime() > VERIFY_MS() + 2 * 60000) {
    const [x] = await q(`update pro_skill_verifications set status='failed', error=$2, updated_at=now() where id=$1 and status='running' returning *`,
      [r.id, L('검증이 중단됐어요(서버가 다시 시작됐거나 시간 안에 끝나지 않았어요). 다시 검증해 주세요.', 'The verification stopped (the server restarted or it ran out of time). Please verify again.')])
    return x || r
  }
  return r || null
}

// "전사에 공유하시겠어요?" once more, after the first successful use of a private skill
export async function askShareAfterUse(user, threadId, name) {
  const [v] = await q(`update pro_skill_visibility set asked_at=now() where tenant_id=$1 and skill_name=$2 and author_id=$3 and visibility='private' and asked_at is null returning *`, [T(), name, user.id])
  if (!v) return null
  const f = await skillFolder(name)
  return addMessage(user.id, threadId, 'agent', 'skill_share', { skill: name, folder: f?.slug, after: 'use' })
}

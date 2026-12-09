// 스킬이 든 폴더 (openspec/changes/folder-as-skill — the user, 2026-12-09: 「폴더에 그냥 등록하면 분석해서 스킬이 포함된 경우 "스킬이 포함된
// 폴더입니다. 해당 스킬을 등록할까요...?" 가 뜨면 어떨까나」). A folder put up as a plain shared folder — 「폴더 올리기」, a drop, a ZIP opened
// in the page, a computer's sync, GitHub — may hold skills: a SKILL.md with the files beside it. They are found by the file's NAME and the
// SHAPE of its front matter, never by what any text means. When a new SKILL.md comes into main (indexer.reindex: a path that was not there
// before), the folder's editors are asked once — a band on the folder's screen and a card in the chat of the person who put it there:
// 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」. A chosen sub-folder becomes a skill folder of its own (kind 'skill' — folders/skills.js:
// private first, 「회사에 공유」 installs it by the skills' own rule); the folder itself stays the plain folder it was.
// The page's own 「스킬로 등록」 (설정 › 스킬 › ＋ 스킬 추가 — a folder or a ZIP of this computer — and the preview of a dropped folder) sends a
// skill's files straight here (importSkill). Either way the files are checked as a run's proposal's are (localAgents/pcTools.js
// checkSkillFiles: paths, size, secrets' names, keys of a sure shape), the skill is made the skill-creator's way (skills.js
// saveDraftPrivate), and a name that is taken is never written over: 409 (「다른 이름으로」), or — for whoever may merge that skill — its new
// content as a variation of it to merge (「새 내용으로 바꾸기」), 403 for anyone else.
// State (pro_folders.settings.skill_offer): {pending: [dir], asked_at, by, card, never, registered: {dir: name}, quiet: {dir: at}}.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { L } from '../lang.js'
import { summarizeSkill } from '../skills.js'
import * as G from './git.js'
import * as S from './service.js'
import * as SK from './skills.js'
import { frontRuns } from './kit.js'

const T = () => config.tenantId
const err = (status, message, code = null, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...extra })
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
const READ_MAX = 64 * 1024
// how long a sub-folder the person chose in the preview (registered right after it went up) is not asked about
const QUIET_MS = 10 * 60_000

// ---------- what a skill is, by its file's name and its front matter's shape ----------
// a file named SKILL.md (any case — a Mac and Windows find skill.md as SKILL.md — without the dots and spaces Windows drops from a name's end)
export const isSkillMd = (rel) => String(rel || '').split('/').pop().toLowerCase().replace(/[. ]+$/, '') === 'skill.md'
// the folder a SKILL.md is in ('' — the top)
export const dirOf = (rel) => (String(rel).includes('/') ? String(rel).slice(0, String(rel).lastIndexOf('/')) : '')
const baseOf = (p) => String(p || '').split('/').filter(Boolean).pop() || ''
// a skill's name: letters, digits, '-' and '_' (a space becomes '-'), 64 at most — the folder name runs read it by (pcTools.skillName)
export function skillName(v) {
  const n = String(v ?? '').normalize('NFC').trim().replace(/\s+/g, '-').slice(0, 64)
  return /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(n) ? n : null
}
// The front matter as agents read it: '---' on the first line and another '---' line after it, with a description (what an agent reads to
// know when to use it). The name is its `name`, else the folder's own name. → {name, description, problem}
//   problem: 'no_front' (none, or never closed) · 'no_description' · 'bad_name' (neither name is one a skill can have) · null
export function frontOf(text, dirName = '') {
  const md = String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  if (!md.startsWith('---\n') || !/\n---[ \t]*(\n|$)/.test(md.slice(3))) return { name: skillName(dirName) || '', description: '', problem: 'no_front' }
  const s = summarizeSkill(md)
  const name = skillName(s.name) || skillName(dirName) || ''
  const description = clip(s.description, 300)
  return { name, description, problem: !description ? 'no_description' : !name ? 'bad_name' : null }
}
// files that run something on the computer of whoever uses the skill: scripts and programs, by their extension (the file's name only)
const RUNS_EXT = new Set(['sh', 'bash', 'zsh', 'fish', 'py', 'rb', 'pl', 'php', 'js', 'mjs', 'cjs', 'ts', 'ps1', 'psm1', 'bat', 'cmd', 'command', 'vbs',
  'applescript', 'scpt', 'exe', 'dll', 'so', 'dylib', 'bin', 'jar', 'msi', 'app', 'apk', 'deb', 'rpm', 'pkg', 'dmg'])
export const isScript = (rel) => { const b = baseOf(rel).toLowerCase(); const i = b.lastIndexOf('.'); return i > 0 && RUNS_EXT.has(b.slice(i + 1)) }

// The skills in a list of files — [{path, size}] (a folder's main, or what the page found in a dropped folder) and read(path) → its text
// (the first 64 KB) or null. Every SKILL.md is one skill: the files of its folder (and below) are its files.
// → [{dir, path, name, description, problem, files, bytes, scripts: [path in the skill], runs: [front matter keys that run things]}]
export async function skillsOf(entries, read) {
  const list = (entries || []).filter((e) => e?.path)
  const out = []
  for (const e of list.filter((x) => isSkillMd(x.path)).sort((a, b) => a.path.localeCompare(b.path))) {
    const dir = dirOf(e.path)
    const inside = list.filter((x) => (dir ? x.path.startsWith(`${dir}/`) : true))
    const text = await read(e.path).catch(() => null)
    const front = frontOf(text, dir ? baseOf(dir) : '')
    const rel = (p) => (dir ? p.slice(dir.length + 1) : p)
    out.push({ dir, path: e.path, ...front, files: inside.length, bytes: inside.reduce((a, x) => a + (Number(x.size) || 0), 0),
      scripts: inside.map((x) => rel(x.path)).filter(isScript).slice(0, 20), runs: text ? frontRuns(text) : [] })
  }
  return out
}
const SKILL_MAX = async () => { const P = await import('../localAgents/pcTools.js'); return { files: P.SKILL_MAX_FILES, bytes: P.SKILL_MAX_BYTES } }
// over a skill's size (300 files · 8 MB — the same as a run's proposal): said with the skill, it cannot be registered from here
async function withLimits(skills) {
  const max = await SKILL_MAX()
  return skills.map((s) => (s.problem || (s.files <= max.files && s.bytes <= max.bytes) ? s : { ...s, problem: 'too_big' }))
}

// ---------- a folder's main ----------
async function mainSkills(folder) {
  if (!folder || folder.kind !== 'managed') return []
  const files = await G.lsTree(folder.repo_path, folder.default_branch)
  const read = async (p) => {
    const f = files.find((x) => x.path === p)
    if (!f || Number(f.size) > 1024 * 1024) return null
    const buf = await G.git(folder.repo_path, ['cat-file', 'blob', f.sha], { buffer: true })
    return buf.subarray(0, READ_MAX).toString('utf8')
  }
  return withLimits(await skillsOf(files, read))
}
const stateOf = async (folder) => ((await q('select settings from pro_folders where id=$1', [folder.id]))[0]?.settings?.skill_offer) || {}
// read · change · write the offer's state, one at a time per folder (the folder's own queue — service.serial)
function saveState(folder, change) {
  return S.serial(`skill-offer:${folder.id}`, async () => {
    const next = await change({ ...(await stateOf(folder)) })
    if (!next) return null
    await q(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('skill_offer', $2::jsonb) where id=$1`, [folder.id, JSON.stringify(next)])
    return next
  })
}
// the person who put a SKILL.md there (its newest commit's author, when they are one of this company's people), else the folder's maker
async function putBy(folder, rel) {
  const email = (await G.git(folder.repo_path, ['log', '-1', '--format=%ae', folder.default_branch, '--', rel], { check: false }).catch(() => '')).trim()
  if (email) {
    const [u] = await q(`select id::text from users where tenant_id=$1 and lower(email)=lower($2) limit 1`, [T(), email]).catch(() => [])
    if (u && S.RANK[await S.roleOf(folder, { id: u.id }).catch(() => null)] >= S.RANK.editor) return u.id
  }
  return folder.created_by ? String(folder.created_by) : null
}

// New SKILL.md files in main (indexer.reindex: paths that were not there before) → ask, unless the folder said 「이 폴더는 묻지 않기」, the
// sub-folder is registered already, or the person chose it in the preview a moment ago (it is being registered)
export async function noticeAdded(folder, added) {
  if (folder?.kind !== 'managed' || folder.settings?.project || !added?.length) return null
  const dirs = [...new Set(added.filter(isSkillMd).map(dirOf))]
  let asked = null
  const st = await saveState(folder, (s) => {
    const now = Date.now()
    const quiet = Object.fromEntries(Object.entries(s.quiet || {}).filter(([, at]) => now - new Date(at).getTime() < QUIET_MS))
    const fresh = dirs.filter((d) => !(s.registered || {})[d] && !quiet[d])
    if (s.never || !fresh.length) return Object.keys(quiet).length !== Object.keys(s.quiet || {}).length ? { ...s, quiet } : null
    asked = fresh
    return { ...s, quiet, pending: [...new Set([...(s.pending || []), ...fresh])], asked_at: new Date().toISOString() }
  })
  if (!asked) return null
  const by = await putBy(folder, added.find((p) => asked.includes(dirOf(p))))
  if (by) await cardFor(folder, by, st).catch((e) => console.warn('[skill-offer] card', e.message))
  console.log(`[skill-offer] '${folder.slug}' — ${asked.length} skill(s) to ask about${by ? ` (asks ${by.slice(0, 8)})` : ''}`)
  return asked
}
// the card in the chat of the person asked (one per folder while it asks — a new SKILL.md later updates it)
async function cardFor(folder, userId, st) {
  const { mainThread, addMessage, updateMessage } = await import('../store.js')
  const content = { folder: folder.slug, name: folder.name, dirs: st.pending || [], state: 'ask', owner: String(userId),
    text: L('스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?', 'This folder holds skills. Register them?') }
  if (st.card) {
    const [m] = await q(`select id, content from pro_messages where id=$1`, [st.card]).catch(() => [])
    if (m && m.content?.state === 'ask' && String(m.content?.owner) === String(userId)) { await updateMessage(userId, m.id, content); return m.id }
  }
  const m = await addMessage(userId, (await mainThread(userId)).id, 'agent', 'skill_offer', content)
  await saveState(folder, (s) => ({ ...s, card: m.id, by: String(userId) }))
  emit(String(userId), 'folders', { slug: folder.slug, skillOffer: true })
  return m.id
}
// the card says what came of it ('done' · 'later' · 'never'), for whoever has it
async function closeCard(folder, st, state, extra = {}) {
  if (!st?.card || (st.pending || []).length) return
  const [m] = await q(`select id, content from pro_messages where id=$1`, [st.card]).catch(() => [])
  if (!m || m.content?.state !== 'ask') return
  const { updateMessage } = await import('../store.js')
  await updateMessage(String(m.content.owner || st.by), m.id, { state, ...extra })
}

// ---------- what the band · the card show (GET /folders/:slug/skill-offer) ----------
// all: every skill in main (the folder menu's 「스킬로 등록」), not only the ones being asked about
export async function offerView(folder, user, role, { all = false } = {}) {
  const st = await stateOf(folder)
  const pending = new Set(st.pending || [])
  const every = await mainSkills(folder)
  const skills = []
  for (const s of every.filter((x) => all || pending.has(x.dir))) skills.push({ ...s, registered: (st.registered || {})[s.dir] || null, taken: s.name && !(st.registered || {})[s.dir] ? await takenOf(s.name, user) : null })
  // here: the names of every skill in the folder (what the skills' calls are looked up among first — skillDeps)
  return { folder: folder.slug, name: folder.name, ask: !all && !st.never && skills.length > 0, never: !!st.never, all, skills,
    canRegister: S.RANK[role] >= S.RANK.editor, here: every.map((s) => s.name).filter(Boolean) }
}
// a name already a skill's: whether this person may put new content into it (its author, or the boss of an agent that uses it)
export async function takenOf(name, user) {
  if (!(await SK.visibility(name))) return null
  return { canReplace: await SK.canMerge({ settings: { skill_name: name } }, user) }
}

// 「나중에」 (the band and the card go; the folder menu's 「스킬로 등록」 still finds them) · 「이 폴더는 묻지 않기」 (kept in the folder's settings)
export async function dismiss(folder, user, { never = false } = {}) {
  const st = await saveState(folder, (s) => ({ ...s, pending: [], ...(never ? { never: true, never_by: String(user.id), never_at: new Date().toISOString() } : {}) }))
  await closeCard(folder, st, never ? 'never' : 'later')
  return { ok: true, never: !!st?.never }
}
// the preview's own 「스킬로 등록」: those sub-folders are registered by the page right after they go up — not asked about
export async function expect(folder, dirs) {
  const now = new Date().toISOString()
  const list = (Array.isArray(dirs) ? dirs : []).map((d) => String(d ?? '')).filter((d) => d.length <= 1024).slice(0, 50)
  await saveState(folder, (s) => ({ ...s, quiet: { ...(s.quiet || {}), ...Object.fromEntries(list.map((d) => [d, now])) } }))
  return { ok: true }
}

// one SKILL.md of main as text (the first 64 KB) — what skillDeps reads
export async function mdAt(folder, rel) {
  return (await G.show(folder.repo_path, folder.default_branch, rel)).subarray(0, READ_MAX).toString('utf8')
}

// ---------- making the skill ----------
// a sub-folder of main as a skill's files ([{path, buf}] — paths inside it), within a skill's size
async function filesUnder(folder, dir) {
  const max = await SKILL_MAX()
  const all = (await G.lsTree(folder.repo_path, folder.default_branch)).filter((f) => (dir ? f.path.startsWith(`${dir}/`) : true))
  if (all.length > max.files) throw err(413, L(`스킬로 등록하기에는 파일이 너무 많아요(${max.files}개까지).`, `Too many files for a skill (${max.files} at most).`), 'too_many')
  if (all.reduce((a, f) => a + (Number(f.size) || 0), 0) > max.bytes) throw err(413, L('스킬로 등록하기에는 너무 커요(8 MB까지).', 'Too big for a skill (8 MB at most).'), 'too_big')
  const out = []
  for (const f of all) out.push({ path: dir ? f.path.slice(dir.length + 1) : f.path, buf: await G.git(folder.repo_path, ['cat-file', 'blob', f.sha], { buffer: true }) })
  return out
}
// POST /folders/:slug/skill-offer/register {dir, name, share, replace} — one sub-folder of main (editors and up)
export async function registerFrom(folder, user, { dir = '', name = null, share = false, replace = false, needs = null, jwt = null } = {}) {
  const d = String(dir ?? '')
  const s = (await mainSkills(folder)).find((x) => x.dir === d)
  if (!s) throw err(404, L('그 자리에서 SKILL.md 를 찾지 못했어요.', "I couldn't find a SKILL.md there."), 'no_skill')
  const want = name != null && String(name).trim() ? skillName(name) : s.name
  if (!want) throw err(400, L('스킬 이름은 글자 · 숫자 · - · _ 로 64자까지예요.', 'A skill name is letters, digits, - and _, 64 at most.'), 'bad_name')
  if (s.problem && s.problem !== 'bad_name') throw err(400, problemText(s.problem), s.problem)
  const out = await createSkill(user, { files: await filesUnder(folder, d), name: want, share, replace, jwt, needs, from: { slug: folder.slug, name: folder.name, dir: d } })
  const st = await saveState(folder, (x) => ({ ...x, pending: (x.pending || []).filter((p) => p !== d), registered: out.replaced ? x.registered || {} : { ...(x.registered || {}), [d]: want } }))
  await closeCard(folder, st, 'done', { registered: Object.values(st?.registered || {}) })
  return out
}
export const problemText = (p) => ({
  no_front: L('SKILL.md 맨 위에 front matter(--- 로 둘러싼 name · description)가 없어요.', 'The SKILL.md has no front matter (name · description between --- lines) at its top.'),
  no_description: L('SKILL.md 의 front matter 에 description 이 없어요 — 에이전트가 언제 쓸지 알 수 없어요.', "The SKILL.md's front matter has no description — an agent would not know when to use it."),
  bad_name: L('스킬 이름으로 쓸 수 없는 이름이에요 — 다른 이름을 적어 주세요.', "That can't be a skill's name — enter another name."),
  too_big: L('스킬로 등록하기에는 파일이 너무 많거나 커요(300개 · 8 MB까지).', 'Too many files or too big for a skill (300 files · 8 MB at most).'),
}[p] || p)

// POST /folders/skills/import — a skill's files from the page (a folder of this computer, or a ZIP opened in the page): {name, share, replace}
export async function importSkill(user, { files, name = null, share = false, replace = false, needs = null, jwt = null } = {}) {
  const md = (files || []).find((f) => isSkillMd(f.path) && !String(f.path).includes('/'))
  if (!md) throw err(400, L('맨 위에 SKILL.md 가 있어야 스킬이 돼요 — 채팅으로 만들 수도 있어요.', 'A skill needs a SKILL.md at its top — or make one in the chat.'), 'no_skill_md')
  const front = frontOf(md.buf.toString('utf8').slice(0, READ_MAX), name || '')
  if (front.problem && front.problem !== 'bad_name') throw err(400, problemText(front.problem), front.problem)
  const want = name != null && String(name).trim() ? skillName(name) : front.name
  if (!want) throw err(400, L('스킬 이름은 글자 · 숫자 · - · _ 로 64자까지예요.', 'A skill name is letters, digits, - and _, 64 at most.'), 'bad_name')
  return createSkill(user, { files, name: want, share, replace, jwt, needs, from: { upload: 'page' } })
}

// The skill itself: its files checked as a run's proposal's are, then (a new name) a private skill of this person — shared when asked —
// or (a name taken) 409, or its new content as a variation of that skill for whoever may merge it (replace), 403 for anyone else.
// needs: the skills it calls that are not there (skillDeps — kept on its folder: 「필요한 스킬 N개 없음」)
async function createSkill(user, { files, name, share, replace, jwt, needs, from }) {
  const { checkSkillFiles } = await import('../localAgents/pcTools.js')
  const checked = await checkSkillFiles(files || [])
  // (SKILL.md under the name agents look for, whatever case it came in)
  const list = checked.files.map((f) => (isSkillMd(f.path) && !f.path.includes('/') ? { ...f, path: 'SKILL.md' } : f))
  if (!list.some((f) => f.path === 'SKILL.md')) throw err(400, L('맨 위에 SKILL.md 가 있어야 스킬이 돼요.', 'A skill needs a SKILL.md at its top.'), 'no_skill_md')
  if (await SK.visibility(name)) {
    const canReplace = await SK.canMerge({ settings: { skill_name: name } }, user)
    if (!replace) throw err(409, L(`「${name}」라는 스킬이 이미 있어요 — ${canReplace ? '새 내용으로 바꾸거나 ' : ''}다른 이름으로 등록해 주세요.`, `A skill named "${name}" already exists — ${canReplace ? 'replace its content or ' : ''}register it under another name.`), 'name_taken', { canReplace })
    if (!canReplace) throw err(403, L(`「${name}」 스킬은 작성자와 그 스킬을 쓰는 에이전트의 담당자만 바꿀 수 있어요 — 다른 이름으로 등록해 주세요.`, `Only the author of "${name}" and the owners of agents using it can change it — register it under another name.`), 'not_allowed')
    return replaceWith(user, name, list)
  }
  const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-skill-'))
  let folder
  try {
    for (const f of list) {
      const to = path.join(stage, ...f.path.split('/'))
      await fs.mkdir(path.dirname(to), { recursive: true })
      await fs.writeFile(to, f.buf)
    }
    folder = await SK.saveDraftPrivate(user, stage, name)
  } catch (e) {
    // (the name it took for this, while no folder came of it: free again — as a run's proposal does, pcTools.register)
    await q(`delete from pro_skill_visibility where tenant_id=$1 and skill_name=$2 and author_id=$3 and folder_id is null
             and not exists (select 1 from pro_folders f where f.tenant_id=$1 and f.kind='skill' and f.settings->>'skill_name'=$2)`, [T(), name, user.id]).catch(() => {})
    if (e.code === '23505' || /already exists|이미 있어요/.test(e.message)) throw err(409, L(`「${name}」라는 스킬이 이미 있어요 — 다른 이름으로 등록해 주세요.`, `A skill named "${name}" already exists — register it under another name.`), 'name_taken', { canReplace: false })
    throw e
  } finally { fs.rm(stage, { recursive: true, force: true }).catch(() => {}) }
  const keep = { from, ...(Array.isArray(needs) ? { needs: needs.filter((n) => n?.name).slice(0, 20).map((n) => ({ name: clip(n.name, 64), why: clip(n.why, 200) })) } : {}) }
  await q(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || $2::jsonb where id=$1`, [folder.id, JSON.stringify(keep)])
  let visibility = 'private'
  let shareError = null
  if (share) {
    try { await SK.share(folder, user, jwt); visibility = 'tenant' } catch (e) { shareError = clip(e.message, 200); console.warn(`[skill-offer] share '${name}': ${e.message}`) }
  }
  emit(String(user.id), 'folders', { slug: folder.slug })
  console.log(`[skill-offer] skill '${name}' registered (${visibility}) user=${String(user.id).slice(0, 8)} files=${list.length}`)
  return { slug: folder.slug, name, visibility, files: list.length, ...(shareError ? { shareError } : {}), ...(checked.dropped.length ? { dropped: checked.dropped } : {}) }
}

// 「새 내용으로 바꾸기」: the new content as a variation of that skill's folder (one commit — exactly these files), to look at and merge
// there (its 반영 runs the skills' own checks — skills.js verify · afterMerge)
async function replaceWith(user, name, files) {
  const folder = await SK.ensureSkillFolder(name)
  const repo = folder.repo_path
  const main = await G.head(repo, folder.default_branch)
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-skill-'))
  try {
    const work = path.join(tmp, 'work')
    for (const f of files) {
      const to = path.join(work, ...f.path.split('/'))
      await fs.mkdir(path.dirname(to), { recursive: true })
      await fs.writeFile(to, f.buf)
    }
    // (a tree of exactly these files, built in a temporary index — no working copy of the skill is touched)
    const env = { GIT_INDEX_FILE: path.join(tmp, 'index') }
    await G.git(repo, ['--work-tree', work, 'add', '-A', '.'], { env })
    const tree = (await G.git(repo, ['write-tree'], { env })).trim()
    const title = L('새 내용으로 바꾸기', 'Replace with new content')
    const who = { GIT_AUTHOR_NAME: user.name || 'pgpt-pro', GIT_AUTHOR_EMAIL: user.email || 'folders@pgpt-pro.local', GIT_COMMITTER_NAME: user.name || 'pgpt-pro', GIT_COMMITTER_EMAIL: user.email || 'folders@pgpt-pro.local' }
    const commit = (await G.git(repo, ['commit-tree', tree, '-p', main, '-m', `${title}\n\n${L('폴더 · ZIP 에서 올린 스킬의 새 내용', "A skill's new content from a folder or a ZIP")}`], { env: who })).trim()
    let branch
    do branch = `var/u/${String(user.id).replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}/replace-${crypto.randomBytes(4).toString('hex')}`
    while (await G.branchExists(repo, branch))
    const v = await S.createVariation(folder, { title, kind: 'person', base: main, branch, holder: { type: 'user', id: user.id, name: user.name }, createdBy: user.id, source: { replace: true } })
    await G.git(repo, ['update-ref', `refs/heads/${branch}`, commit, main])
    await q(`update pro_folder_variations set head_commit=$2, status='ready', updated_at=now() where id=$1`, [v.id, commit])
    emit(String(user.id), 'folders', { slug: folder.slug, variation: v.id })
    return { replaced: true, slug: folder.slug, name, variation: v.id }
  } finally { fs.rm(tmp, { recursive: true, force: true }).catch(() => {}) }
}

// a skill's name as its folder name is matched (case, '-' '_' and spaces aside — skills.js nameKey)
export const norm = (n) => String(n || '').normalize('NFC').toLowerCase().replace(/[\s_-]+/g, '-')

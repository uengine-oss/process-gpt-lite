// 스킬이 든 폴더 (openspec/changes/folder-as-skill — the user, 2026-12-09: 「폴더에 그냥 등록하면 분석해서 스킬이 포함된 경우 "스킬이 포함된
// 폴더입니다. 해당 스킬을 등록할까요...?" 가 뜨면 어떨까나」). A folder put up as a plain shared folder — 「폴더 올리기」, a drop, a computer's
// sync, GitHub — may hold skills: a SKILL.md with the files beside it. They are found by the file's NAME and the SHAPE of its front matter,
// never by what any text means. When a new SKILL.md comes into main (indexer.reindex: a path that was not there before), the folder's
// editors are asked — a band on the folder's screen and ONE card per folder in the chat of the person who put it there: 「스킬이 포함된
// 폴더입니다. 해당 스킬을 등록할까요?」 (someone else putting a new one there later: the first card says 「다른 사람에게 넘김」 and closes,
// the new person gets the card). A chosen sub-folder becomes a skill folder of its own (kind 'skill' — folders/skills.js: private first,
// 「회사에 공유」 installs it after one more confirmation, as a run's proposal does); the folder itself stays the plain folder it was. When
// a registered sub-folder changes afterwards, its skill gets the new content as a candidate to merge — a variation with a merge request,
// one per source (a newer change updates the candidate that is still open) — and those who may merge it are told.
// The page's own 「스킬로 등록」 (설정 › 스킬 › ＋ 스킬 추가 — a folder or a ZIP of this computer — and the preview of a dropped folder) sends a
// skill's files straight here (importSkill). Either way the files are checked as a run's proposal's are (localAgents/pcTools.js
// checkSkillFiles), the skill is made the skill-creator's way (skills.js saveDraftPrivate), and a name that is taken is never written over:
// 409 (「다른 이름으로」), or — for whoever may merge that skill — its new content as a variation of it (「새 내용으로 바꾸기」), 403 for anyone else.
// State (pro_folders.settings.skill_offer): {pending: [dir], asked_at, by, card, never, registered: {dir: name}, quiet: {dir: at}} — read and
// written only inside a transaction that holds the folder's row (several app servers may serve one company), never as a copy kept here.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q, pool } from '../supa.js'
import { emit } from '../bus.js'
import { L, langOf } from '../lang.js'
import { summarizeSkill, skillName } from '../skills.js'
import * as G from './git.js'
import * as S from './service.js'
import * as SK from './skills.js'
import { frontRuns, isSkillMd } from './kit.js'
import { skillLimits, overText } from './secrets.js'

export { isSkillMd, skillName }
const T = () => config.tenantId
const err = (status, message, code = null, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...(extra || {}) })
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
const READ_MAX = 64 * 1024
// how long a sub-folder the person chose in the preview (registered right after it went up) is not asked about
const QUIET_MS = 10 * 60_000

// ---------- what a skill is, by its file's name and its front matter's shape ----------
// the folder a SKILL.md is in ('' — the top)
export const dirOf = (rel) => (String(rel).includes('/') ? String(rel).slice(0, String(rel).lastIndexOf('/')) : '')
const baseOf = (p) => String(p || '').split('/').filter(Boolean).pop() || ''
const under = (dir, p) => (dir ? p === dir || p.startsWith(`${dir}/`) : true)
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

// The skills in a list of files — [{path, size}] (a folder's main) and read(path) → its text (the first 64 KB) or null. Every SKILL.md is
// one skill: the files of its folder (and below) are its files.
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
// over what one upload carries (no limit of a skill's own — secrets.js skillLimits, openspec/changes/skill-size-no-limit): said with the
// skill, it cannot be registered from here
function withLimits(skills) {
  const max = skillLimits()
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

// ---------- the offer's state: one transaction holding the folder's row ----------
// change(state) → the new state (written) or null (nothing to write); it may do other work meanwhile (a chat card) — whoever comes next on
// any server waits for the row, so two cards for one folder are never made at once
async function withState(folder, change) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [row] } = await c.query(`select settings->'skill_offer' as o from pro_folders where id=$1 for update`, [folder.id])
    if (!row) { await c.query('rollback'); return null }
    const next = await change({ ...(row.o || {}) })
    if (next) await c.query(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('skill_offer', $2::jsonb) where id=$1`, [folder.id, JSON.stringify(next)])
    await c.query('commit')
    return next || { ...(row.o || {}) }
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally { c.release() }
}
const stateOf = async (folder) => ((await q('select settings from pro_folders where id=$1', [folder.id]))[0]?.settings?.skill_offer) || {}
const personOf = async (id) => {
  if (!id) return null
  const [u] = await q(`select u.id::text as id, coalesce(p.name, u.username) as name, coalesce(p.email, u.email) as email from users u left join pro_profile p on p.user_id::text=u.id::text
                       where u.id::text=$1 and u.tenant_id=$2`, [String(id), T()]).catch(() => [])
  return u || null
}
const editor = async (folder, id) => !!id && S.RANK[await S.roleOf(folder, { id: String(id) }).catch(() => null)] >= S.RANK.editor
// who is asked: the person whose upload brought it (when the caller knows them and they may edit the folder), else the newest commit's
// author when they are one of this company's editors (a computer's sync — GitHub's authors are whatever the commits say), else its maker (an editor too)
async function askWhom(folder, rel, by) {
  if (by && await editor(folder, by)) return String(by)
  const email = (await G.git(folder.repo_path, ['log', '-1', '--format=%ae', folder.default_branch, '--', rel], { check: false }).catch(() => '')).trim()
  if (email) {
    const [u] = await q(`select id::text from users where tenant_id=$1 and lower(email)=lower($2) limit 1`, [T(), email]).catch(() => [])
    if (u && await editor(folder, u.id)) return u.id
  }
  // (its maker only while they may still edit it — one who left it would get a card they cannot open: then no card, the band is there for its editors)
  return folder.created_by && await editor(folder, folder.created_by) ? String(folder.created_by) : null
}

// New SKILL.md files in main (indexer.reindex: paths that were not there before) → ask, unless the folder said 「이 폴더는 묻지 않기」, the
// sub-folder is registered already, or the person chose it in the preview a moment ago (it is being registered). by: the uploader
// Never in a work kit (its skills are used where its work starts — openspec/changes/knowledge-types 결정 11) and never the item's own top:
// a knowledge with a SKILL.md at its top is offered 「유형을 스킬로 바꾸기」 instead (결정 7 — knowledgeType.js typeOfferFor)
export async function noticeAdded(folder, added, { by = null } = {}) {
  if (folder?.kind !== 'managed' || folder.settings?.project || folder.settings?.template || !added?.length) return null
  const dirs = [...new Set(added.filter(isSkillMd).map(dirOf))].filter((d) => d !== '')
  if (!dirs.length) return null
  let asked = null
  await withState(folder, async (s) => {
    const now = Date.now()
    const quiet = Object.fromEntries(Object.entries(s.quiet || {}).filter(([, at]) => now - new Date(at).getTime() < QUIET_MS))
    const fresh = dirs.filter((d) => !(s.registered || {})[d] && !quiet[d])
    if (s.never || !fresh.length) return Object.keys(quiet).length !== Object.keys(s.quiet || {}).length ? { ...s, quiet } : null
    asked = fresh
    const next = { ...s, quiet, pending: [...new Set([...(s.pending || []), ...fresh])], asked_at: new Date().toISOString() }
    const whom = await askWhom(folder, added.find((p) => fresh.includes(dirOf(p))), by)
    if (whom) Object.assign(next, await cardFor(folder, whom, next))
    return next
  })
  if (asked) console.log(`[skill-offer] '${folder.slug}' — ${asked.length} skill(s) to ask about`)
  return asked
}
// The one open card of a folder (called holding its row): the same person's is brought up to date; a card of someone else that still asks is
// closed as 「다른 사람에게 넘김」 and the new person gets one. → {card, by}
async function cardFor(folder, userId, st) {
  const { mainThread, addMessage, updateMessage } = await import('../store.js')
  const content = { folder: folder.slug, name: folder.name, dirs: st.pending || [], state: 'ask', owner: String(userId),
    text: L('스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?', 'This knowledge holds skills. Register them?') }
  const [m] = st.card ? await q(`select id, content from pro_messages where id=$1`, [st.card]).catch(() => []) : []
  if (m && m.content?.state === 'ask') {
    if (String(m.content.owner) === String(userId)) { await updateMessage(String(userId), m.id, content); return { card: m.id, by: String(userId) } }
    const to = await personOf(userId)
    await updateMessage(String(m.content.owner), m.id, { state: 'handed', to: to?.name || '' })
  }
  const made = await addMessage(String(userId), (await mainThread(userId)).id, 'agent', 'skill_offer', content)
  emit(String(userId), 'folders', { slug: folder.slug, skillOffer: true })
  return { card: made.id, by: String(userId) }
}
// the card says what came of it ('done' · 'later' · 'never' · 'gone') once nothing is asked any more — called holding the folder's row
// (inside withState's change, with the state about to be written), so a notice for the same card cannot slip in between
async function closeCard(st, state, extra = {}) {
  if (!st?.card || (st.pending || []).length) return
  const [m] = await q(`select id, content from pro_messages where id=$1`, [st.card]).catch(() => [])
  if (!m || m.content?.state !== 'ask') return
  const { updateMessage } = await import('../store.js')
  await updateMessage(String(m.content.owner || st.by), m.id, { state, ...extra })
}

// A change in main (indexer.reindex — added, changed and removed paths; present: what main holds now):
//   - a SKILL.md being asked about that went away: no longer asked about (the card closes as 'gone' when none is left)
//   - a sub-folder registered as a skill that changed: its new content becomes that skill's candidate to merge (proposeFromSource)
// (an item whose own type became a skill keeps making the candidates of the sub-folders it registered before — openspec/changes/knowledge-types)
export async function noticeChanged(folder, changed, { by = null, present = null } = {}) {
  if (!['managed', 'skill'].includes(folder?.kind) || folder.settings?.project || !changed?.length) return
  const st0 = await stateOf(folder)
  const there = (d) => [...present].some((p) => isSkillMd(p) && dirOf(p) === d)
  if ((st0.pending || []).length && present && (st0.pending || []).some((d) => !there(d))) {
    await withState(folder, async (s) => {
      const gone = (s.pending || []).filter((d) => !there(d))
      if (!gone.length) return null
      const next = { ...s, pending: (s.pending || []).filter((d) => !gone.includes(d)) }
      await closeCard(next, 'gone')
      return next
    })
  }
  for (const [dir, name] of Object.entries(st0.registered || {})) {
    if (!changed.some((p) => under(dir, p))) continue
    if (present && ![...present].some((p) => isSkillMd(p) && dirOf(p) === dir)) continue   // (its SKILL.md went: nothing to propose)
    await proposeFromSource(folder, dir, name, by).catch((e) => console.warn(`[skill-offer] candidate '${name}' from '${folder.slug}/${dir}': ${e.message}`))
  }
}

// ---------- what the band · the card show (GET /folders/:slug/skill-offer) ----------
// all: every skill in main (the folder menu's 「스킬로 등록」), not only the ones being asked about
// The item's own top (dir '') is never one of `skills` here (openspec/changes/knowledge-types 결정 7): its 「유형을 스킬로 바꾸기」 comes as
// typeOffer (knowledgeType.js typeOfferFor — its owner may change it, an editor is told the owner does) — a top registered as a copy before
// this change is still listed with its copy (registered), as it goes on. A work kit is never asked (its menu's 「스킬로 등록」 still lists its
// SKILL.md files).
export async function offerView(folder, user, role, { all = false } = {}) {
  const st = await stateOf(folder)
  const pending = new Set((st.pending || []).filter((d) => d !== ''))
  const every = await mainSkills(folder)
  const skills = []
  const legacyTop = (d) => d === '' && !!(st.registered || {})['']
  for (const s of every.filter((x) => (x.dir !== '' || legacyTop(x.dir)) && (all || pending.has(x.dir)))) skills.push({ ...s, registered: (st.registered || {})[s.dir] || null, taken: s.name && !(st.registered || {})[s.dir] ? await takenOf(s.name, user) : null })
  // only editors are asked (the band and the card): one who may only look gets ask:false — they cannot register (403) anyway
  const canRegister = S.RANK[role] >= S.RANK.editor
  // here: the names of every skill in the folder (what the skills' calls are looked up among first — skillDeps)
  // limits: what 'too_big' means here (the band says it with these numbers)
  const max = skillLimits()
  const typeOffer = await (await import('./knowledgeType.js')).typeOfferFor(folder, user, role).catch(() => null)
  return { folder: folder.slug, name: folder.name, ask: canRegister && !all && !st.never && !folder.settings?.template && skills.length > 0, never: !!st.never, all, skills,
    canRegister, here: every.map((s) => s.name).filter(Boolean), limits: { files: max.files, bytes: max.bytes }, typeOffer }
}
// a name already a skill's that this person can see (a company skill, or their own private one — what 「설정 › 스킬」 lists for them):
// whether they may put new content into it (its author, or the boss of an agent that uses it). Someone else's private skill is not told
// here — registering it is still refused (409 name_taken) by createSkill.
export async function takenOf(name, user) {
  const v = await SK.visibility(name)
  if (!v) return null
  if (v.visibility === 'private' && String(v.author_id || '') !== String(user.id)) return null
  return { canReplace: await SK.canMerge({ settings: { skill_name: name } }, user) }
}

// 「나중에」 (the band and the card go; the folder menu's 「스킬로 등록」 still finds them) · 「이 폴더는 묻지 않기」 (kept in the folder's settings)
export async function dismiss(folder, user, { never = false } = {}) {
  const st = await withState(folder, async (s) => {
    const next = { ...s, pending: [], ...(never ? { never: true, never_by: String(user.id), never_at: new Date().toISOString() } : {}) }
    await closeCard(next, never ? 'never' : 'later')
    return next
  })
  return { ok: true, never: !!st?.never }
}
// the preview's own 「스킬로 등록」: those sub-folders are registered by the page right after they go up — not asked about
export async function expect(folder, dirs) {
  const now = new Date().toISOString()
  const list = (Array.isArray(dirs) ? dirs : []).map((d) => String(d ?? '')).filter((d) => d.length <= 1024).slice(0, 50)
  await withState(folder, (s) => ({ ...s, quiet: { ...(s.quiet || {}), ...Object.fromEntries(list.map((d) => [d, now])) } }))
  return { ok: true }
}

// one SKILL.md of main as text (the first 64 KB) — what skillDeps reads
export async function mdAt(folder, rel) {
  return (await G.show(folder.repo_path, folder.default_branch, rel)).subarray(0, READ_MAX).toString('utf8')
}

// ---------- making the skill ----------
// a sub-folder of main as a skill's files ([{path, buf}] — paths inside it), within one upload's limits (read before any of it is)
async function filesUnder(folder, dir) {
  const max = skillLimits()
  const all = (await G.lsTree(folder.repo_path, folder.default_branch)).filter((f) => (dir ? f.path.startsWith(`${dir}/`) : true))
  if (all.length > max.files) throw err(413, overText(max), 'too_many')
  if (all.reduce((a, f) => a + (Number(f.size) || 0), 0) > max.bytes) throw err(413, overText(max), 'too_big')
  const out = []
  for (const f of all) out.push({ path: dir ? f.path.slice(dir.length + 1) : f.path, buf: await G.git(folder.repo_path, ['cat-file', 'blob', f.sha], { buffer: true }) })
  return out
}
// POST /folders/:slug/skill-offer/register {dir, name, share, companyOk, replace} — one sub-folder of main (editors and up)
export async function registerFrom(folder, user, { dir = '', name = null, share = false, companyOk = false, replace = false, needs = null, jwt = null } = {}) {
  const d = String(dir ?? '')
  // (the item's own top is not copied into a second item: its type changes in place — POST /folders/:slug/type, openspec/changes/knowledge-types)
  if (d === '') throw err(400, L('맨 위의 SKILL.md 는 따로 등록하지 않아요 — 이 지식의 유형을 스킬로 바꿔 주세요(소유자).', 'The top SKILL.md is not registered apart — change this knowledge\'s type to a skill instead (its owner).'), 'use_type_change')
  const s = (await mainSkills(folder)).find((x) => x.dir === d)
  if (!s) throw err(404, L('그 자리에서 SKILL.md 를 찾지 못했어요.', "I couldn't find a SKILL.md there."), 'no_skill')
  const want = name != null && String(name).trim() ? skillName(name) : s.name
  if (!want) throw err(400, L('스킬 이름은 글자 · 숫자 · - · _ 로 64자까지예요.', 'A skill name is letters, digits, - and _, 64 at most.'), 'bad_name')
  if (s.problem && s.problem !== 'bad_name') throw err(s.problem === 'too_big' ? 413 : 400, problemText(s.problem), s.problem)
  const out = await createSkill(user, { files: await filesUnder(folder, d), name: want, share, companyOk, replace, jwt, needs, from: { slug: folder.slug, name: folder.name, dir: d } })
  await withState(folder, async (x) => {
    const next = { ...x, pending: (x.pending || []).filter((p) => p !== d), registered: out.replaced ? x.registered || {} : { ...(x.registered || {}), [d]: want } }
    await closeCard(next, 'done', { registered: Object.values(next.registered || {}) })
    return next
  })
  return out
}
export const problemText = (p) => ({
  no_front: L('SKILL.md 맨 위에 front matter(--- 로 둘러싼 name · description)가 없어요.', 'The SKILL.md has no front matter (name · description between --- lines) at its top.'),
  no_description: L('SKILL.md 의 front matter 에 description 이 없어요 — 에이전트가 언제 쓸지 알 수 없어요.', "The SKILL.md's front matter has no description — an agent would not know when to use it."),
  bad_name: L('스킬 이름으로 쓸 수 없는 이름이에요 — 다른 이름을 적어 주세요.', "That can't be a skill's name — enter another name."),
  too_big: overText(),
}[p] || p)

// POST /folders/skills/import — a skill's files from the page (a folder or a ZIP opened in the page): {name, share, companyOk, replace}
export async function importSkill(user, { files, name = null, share = false, companyOk = false, replace = false, needs = null, jwt = null } = {}) {
  const md = (files || []).find((f) => isSkillMd(f.path) && !String(f.path).includes('/'))
  if (!md) throw err(400, L('맨 위에 SKILL.md 가 있어야 스킬이 돼요 — 채팅으로 만들 수도 있어요.', 'A skill needs a SKILL.md at its top — or make one in the chat.'), 'no_skill_md')
  const front = frontOf(md.buf.toString('utf8').slice(0, READ_MAX), name || '')
  if (front.problem && front.problem !== 'bad_name') throw err(400, problemText(front.problem), front.problem)
  const want = name != null && String(name).trim() ? skillName(name) : front.name
  if (!want) throw err(400, L('스킬 이름은 글자 · 숫자 · - · _ 로 64자까지예요.', 'A skill name is letters, digits, - and _, 64 at most.'), 'bad_name')
  return createSkill(user, { files, name: want, share, companyOk, replace, jwt, needs, from: { upload: 'page' } })
}

// what would run on the computer of whoever uses it — the same reading as a run's proposal (pcTools: the front matter's run keys and the
// run settings files)
async function runsOf(list) {
  const { RUN_SETTINGS } = await import('../localAgents/chat.js')
  const md = list.find((f) => f.path === 'SKILL.md')
  const fold = (p) => p.split('/').map((n) => n.toLowerCase().replace(/[. ]+$/, '')).join('/')
  const keys = md ? frontRuns(md.buf.subarray(0, 1024 * 1024).toString('utf8'), { truncated: md.buf.length > 1024 * 1024 }) : []
  const files = list.map((f) => f.path).filter((p) => RUN_SETTINGS.some((x) => fold(p) === x || fold(p).endsWith(`/${x}`)))
  return [...keys, ...files]
}

// The skill itself: its files checked as a run's proposal's are, then (a new name) a private skill of this person — shared when asked and
// confirmed once more — or (a name taken) 409, or its new content as a variation of that skill for whoever may merge it (replace), 403 for
// anyone else. needs: the skills it calls that are not there (skillDeps — kept on its folder: 「필요한 스킬 N개 없음」)
async function createSkill(user, { files, name, share, companyOk, replace, jwt, needs, from }) {
  const { checkSkillFiles } = await import('../localAgents/pcTools.js')
  const checked = await checkSkillFiles(files || [])
  // (SKILL.md under the name agents look for, whatever case it came in)
  const list = checked.files.map((f) => (isSkillMd(f.path) && !f.path.includes('/') ? { ...f, path: 'SKILL.md' } : f))
  if (!list.some((f) => f.path === 'SKILL.md')) throw err(400, L('맨 위에 SKILL.md 가 있어야 스킬이 돼요.', 'A skill needs a SKILL.md at its top.'), 'no_skill_md')
  // 「회사에 공유」: always one more confirmation (the run's proposal card's rule — local-agents): without it nothing is made
  if (share && companyOk !== true) {
    const runs = await runsOf(list)
    throw runs.length ? err(409, L('실행 설정이 있는 스킬을 회사 스킬로 등록하려면 한 번 더 확인해 주세요.', 'A skill with run settings needs one more confirmation to become a company skill.'), 'runs_confirm', { runs })
      : err(409, L('회사 스킬로 등록하려면 한 번 더 확인해 주세요.', 'A company skill needs one more confirmation.'), 'company_confirm')
  }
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
    // (taken meanwhile — by the name's own row, or two registering it at once: the database's unique key)
    if (e.status === 409 || e.code === '23505') throw err(409, L(`「${name}」라는 스킬이 이미 있어요 — 다른 이름으로 등록해 주세요.`, `A skill named "${name}" already exists — register it under another name.`), 'name_taken', { canReplace: false })
    throw e
  } finally { fs.rm(stage, { recursive: true, force: true }).catch(() => {}) }
  const keep = { from, ...(Array.isArray(needs) ? { needs: needs.filter((n) => n?.name).slice(0, 20).map((n) => ({ name: clip(n.name, 64), why: clip(n.why, 200) })) } : {}) }
  await q(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || $2::jsonb where id=$1`, [folder.id, JSON.stringify(keep)])
  let visibility = 'private'
  let shareError = null
  let shareCode = null
  if (share) {
    try { await SK.share(folder, user, jwt); visibility = 'tenant' } catch (e) { shareError = clip(e.message, 240); shareCode = e.code || null; console.warn(`[skill-offer] share '${name}': ${e.message}`) }
  }
  emit(String(user.id), 'folders', { slug: folder.slug })
  console.log(`[skill-offer] skill '${name}' registered (${visibility}) user=${String(user.id).slice(0, 8)} files=${list.length}`)
  return { slug: folder.slug, name, visibility, files: list.length, ...(shareError ? { shareError, ...(shareCode ? { shareCode } : {}) } : {}), ...(checked.dropped.length ? { dropped: checked.dropped } : {}) }
}

// one commit of exactly these files on top of `parent`, in the skill folder's repository — built in a temporary index (no working copy of
// the skill is touched) → {tree, commit}; same: the tree is the parent's own (nothing new)
async function commitFiles(repo, files, parent, who, message) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-skill-'))
  try {
    const work = path.join(tmp, 'work')
    for (const f of files) {
      const to = path.join(work, ...f.path.split('/'))
      await fs.mkdir(path.dirname(to), { recursive: true })
      await fs.writeFile(to, f.buf)
    }
    const env = { GIT_INDEX_FILE: path.join(tmp, 'index') }
    await G.git(repo, ['--work-tree', work, 'add', '-A', '.'], { env })
    const tree = (await G.git(repo, ['write-tree'], { env })).trim()
    const was = (await G.git(repo, ['rev-parse', `${parent}^{tree}`])).trim()
    if (tree === was) return { tree, commit: null, same: true }
    const env2 = { GIT_AUTHOR_NAME: who?.name || 'pgpt-pro', GIT_AUTHOR_EMAIL: who?.email || 'folders@pgpt-pro.local', GIT_COMMITTER_NAME: who?.name || 'pgpt-pro', GIT_COMMITTER_EMAIL: who?.email || 'folders@pgpt-pro.local' }
    const commit = (await G.git(repo, ['commit-tree', tree, '-p', parent, '-m', message], { env: env2 })).trim()
    return { tree, commit, same: false }
  } finally { fs.rm(tmp, { recursive: true, force: true }).catch(() => {}) }
}
const freshBranch = async (repo, user, kind) => {
  let b
  do b = `var/u/${String(user?.id || 'system').replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}/${kind}-${crypto.randomBytes(4).toString('hex')}`
  while (await G.branchExists(repo, b))
  return b
}

// 「새 내용으로 바꾸기」: the new content as a variation of that skill's folder (one commit — exactly these files), to look at and merge
// there (its 반영 runs the skills' own checks — skills.js verify · afterMerge)
async function replaceWith(user, name, files) {
  const folder = await SK.ensureSkillFolder(name)
  const repo = folder.repo_path
  const main = await G.head(repo, folder.default_branch)
  const title = L('새 내용으로 바꾸기', 'Replace with new content')
  const c = await commitFiles(repo, files, main, user, `${title}\n\n${L('폴더 · ZIP 에서 올린 스킬의 새 내용', "A skill's new content from a folder or a ZIP")}`)
  if (c.same) throw err(409, L(`「${name}」 스킬에 이미 같은 내용이 있어요.`, `The skill "${name}" already has the same content.`), 'same')
  const branch = await freshBranch(repo, user, 'replace')
  const v = await S.createVariation(folder, { title, kind: 'person', base: main, branch, holder: { type: 'user', id: user.id, name: user.name }, createdBy: user.id, source: { replace: true } })
  await G.git(repo, ['update-ref', `refs/heads/${branch}`, c.commit, main])
  await q(`update pro_folder_variations set head_commit=$2, status='ready', updated_at=now() where id=$1`, [v.id, c.commit])
  emit(String(user.id), 'folders', { slug: folder.slug, variation: v.id })
  return { replaced: true, slug: folder.slug, name, variation: v.id }
}

// ---------- the source changed after it was registered: the skill's candidate to merge ----------
// one at a time per skill and source, on every app server (a session-level advisory lock on its own connection)
async function oneAtATime(key, fn) {
  const c = await pool.connect()
  try {
    await c.query('select pg_advisory_lock(hashtext($1))', [key])
    try { return await fn() } finally { await c.query('select pg_advisory_unlock(hashtext($1))', [key]).catch(() => {}) }
  } finally { c.release() }
}
// A registered sub-folder's new content → that skill's 「새 내용으로 바꾸기」 candidate: a variation with a merge request (the skills' own
// 반영 요청 — resource_pull_requests), one per source while it is not merged (a newer change is one more commit on it), and those who may
// merge the skill are told. Nothing when the skill is gone, the new content does not pass a skill's checks, or it is what the skill has.
export async function proposeFromSource(folder, dir, name, by = null) {
  const skill = await SK.skillFolder(name)
  if (!skill) return null
  const { checkSkillFiles } = await import('../localAgents/pcTools.js')
  let list
  try {
    list = (await checkSkillFiles(await filesUnder(folder, dir))).files.map((f) => (isSkillMd(f.path) && !f.path.includes('/') ? { ...f, path: 'SKILL.md' } : f))
  } catch (e) { console.warn(`[skill-offer] '${name}': the new content is not a skill's (${e.code || e.status})`); return null }
  if (!list.some((f) => f.path === 'SKILL.md')) return null
  const origin = `${folder.id}:${dir}`
  return oneAtATime(`skill-candidate:${skill.id}:${origin}`, async () => {
    const repo = skill.repo_path
    const requester = (await personOf(by)) || (await personOf(folder.created_by)) || { id: null, name: L('원본 지식', 'The source knowledge'), email: null }
    const title = L(`원본 지식 「${folder.name}」의 새 내용`, `New content from the source knowledge "${folder.name}"`)
    const [open] = await q(`select * from pro_folder_variations where folder_id=$1 and source->>'origin'=$2 and status in ('open','ready','conflicted') order by created_at desc limit 1`, [skill.id, origin])
    const main = await G.head(repo, skill.default_branch)
    const message = `${title}\n\n${L(`${folder.name}/${dir || '.'} 이 바뀌어 만든 개선 후보`, `A candidate made because ${folder.name}/${dir || '.'} changed`)}`
    let v
    if (open) {
      const head = await G.head(repo, `refs/heads/${open.branch}`)
      const c = await commitFiles(repo, list, head, requester, message)
      if (c.same) return { variation: open.id, same: true }
      await G.git(repo, ['update-ref', `refs/heads/${open.branch}`, c.commit, head])
      ;[v] = await q(`update pro_folder_variations set head_commit=$2, status='ready', updated_at=now() where id=$1 returning *`, [open.id, c.commit])
    } else {
      const c = await commitFiles(repo, list, main, requester, message)
      if (c.same) return null
      const branch = await freshBranch(repo, requester, 'source')
      v = await S.createVariation(skill, { title, kind: 'person', base: main, branch, holder: { type: 'user', id: requester.id, name: requester.name }, createdBy: requester.id,
        source: { origin, from: { slug: folder.slug, name: folder.name, dir }, candidate: 'source' } })
      await G.git(repo, ['update-ref', `refs/heads/${branch}`, c.commit, main])
      ;[v] = await q(`update pro_folder_variations set head_commit=$2, status='ready', updated_at=now() where id=$1 returning *`, [v.id, c.commit])
    }
    if (requester.id) await SK.requestMerge(skill, v, requester, { title, description: L(`원본 지식 「${folder.name}」(${dir || '맨 위'})가 바뀌었어요 — 이 스킬에 반영할지 골라 주세요.`, `The source knowledge "${folder.name}" (${dir || 'top'}) changed — choose whether to merge it into this skill.`) })
    await tellMergers(skill, v, title)
    console.log(`[skill-offer] candidate for '${name}' from '${folder.slug}/${dir}' (${open ? 'updated' : 'new'})`)
    return { variation: v.id, updated: !!open }
  })
}
// everyone who may merge the skill (its author, the bosses of agents that use it) has the variation in their notifications once
async function tellMergers(skill, v, title) {
  const name = skill.settings?.skill_name
  const vis = await SK.visibility(name)
  const who = new Set([...(vis?.author_id ? [String(vis.author_id)] : []), ...(await SK.bossesOf(name))])
  const url = `/folders/${skill.slug}/v/${v.id}`
  for (const id of who) {
    const [has] = await q(`select 1 from notifications where tenant_id=$1 and user_id::text=$2 and url=$3 and not is_checked`, [T(), id, url]).catch(() => [])
    if (has) continue
    const ko = (await langOf(id).catch(() => 'ko')) !== 'en'
    await q(`insert into notifications (id, user_id, type, title, description, url, is_checked, time_stamp, tenant_id) values (gen_random_uuid(),$1,'merge_request',$2,$3,$4,false,now(),$5)`,
      [id, ko ? `[스킬] 개선 후보 — ${name}` : `[Skill] Candidate — ${name}`, ko ? `${title} · 반영할지 골라 주세요.` : `${title} · choose whether to merge it.`, url, T()]).catch((e) => console.warn('[skill-offer] notice', e.message))
    emit(id, 'notifications', {})
  }
}

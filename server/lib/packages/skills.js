// 패키지의 스킬을 회사 스킬로 — 넣기 · 새 버전으로 바꾸기 · 되돌리기 (change company-process-examples, design.md D2). 스킬의 자리와 공유는 있던
// 것(folders/skills.js: 스킬 폴더 → deepagents 등록)을 그대로 쓴다. 이름이 같은 회사 스킬은 건드리지 않는다: 내용이 같으면 그것을 쓰고, 다르면 다른 이름으로 넣는다.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'
import * as SK from '../folders/skills.js'
import * as S from '../folders/service.js'
import * as G from '../folders/git.js'
import { deleteSkill } from '../skills.js'
import { digestOf } from './format.js'

const T = () => config.tenantId
// the skill under the name it gets here (its front matter says that name)
export function filesAs(skill, name) {
  const out = new Map(skill.files)
  if (name !== skill.name) out.set('SKILL.md', Buffer.from(out.get('SKILL.md').toString('utf8').replace(`name: ${skill.name}\n`, `name: ${name}\n`)))
  return out
}
async function mainFiles(folder) {
  const list = (await G.lsTree(folder.repo_path, folder.default_branch || 'main')).filter((f) => f.path !== '.gitattributes'), body = new Map()
  await G.catBatch(folder.repo_path, [...new Set(list.map((f) => f.sha))], (s, b) => { body.set(s, Buffer.from(b)) })
  return new Map(list.map((f) => [f.path, body.get(f.sha)]))
}
// the names the engines keep for the skills they run by code
async function builtIn(name) { const [R, W] = await Promise.all([import('../ontology/run.js'), import('../mining/worker.js')]).catch(() => [{}, {}]); return !!(R.ONTO_SKILLS?.[name] || W.SKILLS?.[name]) }
// what a name holds now → { state: 'free' | 'company' | 'taken', digest?, folder? }
async function at(name) {
  if (await builtIn(name)) return { state: 'taken' }
  const v = await SK.visibility(name), folder = await SK.skillFolder(name)
  if (!v && !folder) return { state: 'free' }
  if (!v || v.visibility !== 'tenant') return { state: 'taken' } // (somebody's own skill: the company can't use it)
  try {
    const files = folder ? await mainFiles(folder) : await filesIn(SK.installedDir(name))
    return { state: 'company', folder, digest: digestOf(files) }
  } catch { return { state: 'taken' } }
}
async function filesIn(dir, base = dir, out = new Map()) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== '.git') await filesIn(p, base, out) } else if (e.isFile()) out.set(path.relative(base, p), await fs.readFile(p)) }
  return out
}
// what putting these in would do. was: {<name in the package>: {as, digest}} — what the last install left
//   new  넣는다 · same  같은 내용이 있어 그것을 쓴다 · renamed  이름이 겹쳐 다른 이름으로 넣는다 · update  새 내용으로 바꾼다 · kept  회사에서 고친 것이라 그대로 둔다
export async function plan(skills, was = {}, taken = new Set()) {
  const out = []
  for (const s of skills) {
    const before = was[s.name], mine = before ? await at(before.as) : null
    if (mine?.state === 'company') {
      const d = digestOf(filesAs(s, before.as))
      out.push({ name: s.name, as: before.as, digest: d, state: mine.digest === d ? 'same' : mine.digest === before.digest && mine.folder ? 'update' : 'kept', ...(mine.digest === d || mine.digest === before.digest ? {} : { digest: before.digest }) }); continue
    }
    for (let i = 1; i < 50; i++) {
      const as = i === 1 ? s.name : `${s.name}-${i}`, has = taken.has(as) ? { state: 'taken' } : await at(as), d = digestOf(filesAs(s, as))
      if (has.state === 'free' || (has.state === 'company' && has.digest === d)) { taken.add(as); out.push({ name: s.name, as, digest: d, state: has.state === 'free' ? (i === 1 ? 'new' : 'renamed') : 'same' }); break }
    }
  }
  return out
}

async function onDisk(files, fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-skill-'))
  try { for (const [rel, b] of files) { const p = path.join(dir, rel); await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, b) } return await fn(dir) } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}) }
}
export async function add(user, jwt, skill, as) {
  const folder = await onDisk(filesAs(skill, as), (dir) => SK.saveDraftPrivate(user, dir, as, { cards: false }))
  try { await SK.share(folder, user, jwt) } catch (e) {
    console.warn('[packages] skill', as, e.message)
    throw Object.assign(new Error(L(`「${as}」 스킬을 회사에 등록하지 못했어요. 스킬을 맡는 에이전트 서버가 받지 않았어요.`, `The skill "${as}" could not be registered. The agent server that keeps skills did not take it.`)), { status: 502, code: 'skill' })
  }
}
// one more commit on its main that holds exactly these files
export async function replace(user, as, files, message) {
  const folder = await SK.skillFolder(as), dir = folder.repo_path
  for (const f of await mainFiles(folder)) if (!files.has(f[0])) await fs.rm(path.join(dir, f[0]), { force: true })
  for (const [rel, b] of files) { const p = path.join(dir, rel); await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, b) }
  await G.commitAll(dir, message, { name: user.name, email: user.email })
  await SK.materialize(folder)
}
export const filesNow = async (as) => mainFiles(await SK.skillFolder(as))
// a skill this install made goes away again (only one made since `since`, by the one who installed)
export async function remove(userId, jwt, as, since) {
  const [v] = await q(`select 1 from pro_skill_visibility where tenant_id=$1 and skill_name=$2 and author_id::text=$3 and created_at >= $4::timestamptz`, [T(), as, String(userId), since])
  if (!v) return
  const folder = await SK.skillFolder(as)
  const [had] = await q('select 1 from tenant_skills where tenant_id=$1 and skill_name=$2', [T(), as])
  if (had) await deleteSkill(jwt, as).catch((e) => console.warn('[packages] skill back', as, e.message))
  await q('delete from tenant_skills where tenant_id=$1 and skill_name=$2', [T(), as])
  if (folder) {
    await q('delete from pro_folders where id=$1', [folder.id])
    if (path.dirname(folder.repo_path) === path.resolve(S.foldersRoot())) await fs.rm(folder.repo_path, { recursive: true, force: true })
  }
  await q('delete from pro_skill_visibility where tenant_id=$1 and skill_name=$2', [T(), as])
  await fs.rm(SK.privateDir(userId, as), { recursive: true, force: true }).catch(() => {})
  await fs.rm(SK.installedDir(as), { recursive: true, force: true }).catch(() => {})
}
// the words of a step's skills, for whoever writes its draft: [{name, text}] — a skill that isn't the company's (gone, or somebody's own) is left out
export async function textsOf(names) {
  const out = []
  for (const n of [...new Set(names || [])].slice(0, 5)) {
    try {
      if ((await SK.visibility(n))?.visibility !== 'tenant') continue
      const f = await SK.skillFolder(n)
      const md = f ? await G.git(f.repo_path, ['show', `${f.default_branch || 'main'}:SKILL.md`]) : await fs.readFile(path.join(SK.installedDir(n), 'SKILL.md'), 'utf8')
      out.push({ name: n, text: md.replace(/^---\n[\s\S]*?\n---\n/, '').trim().slice(0, 8000) })
    } catch (e) { console.warn('[packages] skill text', n, e.message) }
  }
  return out
}

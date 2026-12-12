// A project's own folder (2026-12-06 — spec openspec/specs/project-room 「프로젝트마다 프로젝트 폴더가 하나 있다」, design
// openspec/changes/project-fork-thread/design.md 결정 1 · 2). Every project works in a folder: the one its person chose (a shared folder, a
// template — threadFolders.js projectFolder · linkProject), else one of its own made here — a managed folder marked settings.project = the
// project's id, with no member row (it is in no folder list, search, picker or recommendation: those read membership) and its people the
// project's (service.js roleOf → projectRole: the owner owns it, an accepted member runs in it, anyone else gets 404 as for no folder).
//   - a new project: made with the project (index.js POST /api/threads), nothing to bring in
//   - a project from before (no folder at all): made the first time its room is used again (a turn, a fork) — one only, under the project's
//     own lock, whoever comes first — and the room's earlier outputs (the newest of each path) brought in once (importOld)
//   - the room's own turns land in it at once (landMain): the project's variation is merged into main when the turn ends — the folder is the
//     project's alone, there is nobody else to review it. When a fork merged meanwhile touched the same file, the turn's change stays on the
//     variation and the room says so (the folder screen's merge sheet resolves it). Before a turn the variation follows main (followMain),
//     so the room always works on what the project has, forks merged in included.
// A project with a folder attached for reference only (mode 'ref', from before) keeps it: it has no folder of its own, and no forks.
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { dropLinks } from '../noLinks.js'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'
import { addMessage } from '../store.js'
import * as G from './git.js'
import * as S from './service.js'
import * as SE from './seats.js'
import * as M from './merge.js'

const MAX_IMPORT = 60
const MAX_BYTES = 50 * 1024 * 1024
// the wait for the project's lock (a fork made, a turn landing, the folder made): a merge of a fork can take a while
export const LOCK_WAIT_MS = 120_000

// ---------- pure ----------
export const isProjectFolder = (f) => !!S.projectOf(f)
// the folder of this project's own (not a chosen one, not another project's)
export const ownFolderOf = (f, threadId) => !!f && S.projectOf(f) === String(threadId)
// the folder's name: never shown in a list (only in its project), kept readable in git logs and the folder screen
export const folderName = (title) => L(`프로젝트 · ${String(title || '').trim().slice(0, 60) || '이름 없음'}`, `Project · ${String(title || '').trim().slice(0, 60) || 'untitled'}`)
const slugOf = (threadId) => `p-${String(threadId).replace(/-/g, '').slice(0, 12)}`

// Where an earlier output card of the room goes in the folder: its path in the conversation folder (`/workspace/.bpmn/<conv>/…` → `…`), else
// its path under the workspace, else its name. Never an upload's place. → a safe relative path, or null
export function oldRel(c = {}) {
  const p = String(c.path || '')
  let rel = null
  const room = /^\/workspace\/\.bpmn\/[^/]+\/(.+)$/.exec(p)
  if (room) rel = room[1]
  else if (/^\/workspace\//.test(p)) rel = p.slice('/workspace/'.length)
  else if (c.name) rel = String(c.name)
  if (!rel || /^uploads\//.test(rel)) return null
  try { return S.safeRel(rel.normalize('NFC')) } catch { return null }
}
// The cards to bring in: each path once — its newest card. Never a private card (a mail's attachment), a person's own upload, a card that
// already names the folder, or a fork's. rows: the room's file rows, oldest first → [{rel, c, id}]
export function toImport(rows = []) {
  const latest = new Map()
  for (const r of rows) {
    const c = r.content || {}
    if (c.private?.key || c.attached || c.projectFile || c.fork) continue
    const rel = oldRel(c)
    if (!rel) continue
    latest.set(rel.toLowerCase(), { rel, c, id: r.id })
  }
  return [...latest.values()].slice(-MAX_IMPORT)
}

// ---------- the folder ----------
async function linkRow(threadId) {
  const [l] = await q('select * from pro_thread_folders where thread_id=$1', [threadId])
  return l || null
}
// a new project's own folder, made with it (POST /api/threads): nothing to bring in
export async function createFor(user, thread) {
  const f = await S.createFolder(user, { name: folderName(thread.title), slug: slugOf(thread.id), project: thread.id })
  await S.patchFolder(f, { set: { imported: { at: new Date().toISOString(), n: 0, new: true } } }).catch(() => {})
  const [l] = await q(`insert into pro_thread_folders (thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project') on conflict (thread_id) do nothing returning thread_id`,
    [thread.id, thread.user_id || user.id, f.id])
  if (!l) { await drop(f); return null }
  return f
}
// a project's own folder made for a project that is not made after all (its work kit could not be laid down — threadFolders.js linkStart):
// its link, its row and its repository go
export async function dropOwn(f, threadId) {
  await q('delete from pro_thread_folders where thread_id=$1 and folder_id=$2', [threadId, f.id]).catch((e) => console.warn('[project folder] drop link', e.message))
  await drop(f)
}
async function drop(f) {
  await q('delete from pro_folders where id=$1', [f.id]).catch((e) => console.warn('[project folder] drop', e.message))
  if (f.repo_path) await fs.rm(f.repo_path, { recursive: true, force: true }).catch(() => {})
}

// A project with no folder at all (made before this) gets its own the first time its room is used — one only (the project's lock: two
// people, two servers), and its earlier outputs brought in. A project that has any link (its own, a chosen folder, one for reference, one
// whose folder is in the folder trash) is left as it is. → the folder made, or null
export async function ensureFor(user, thread) {
  if (thread?.kind !== 'project') return null
  if (await linkRow(thread.id)) return null
  return SE.onDisk(String(thread.id), async () => {
    if (await linkRow(thread.id)) return null
    const f = await createFor(user, { ...thread, user_id: thread.user_id })
    if (f) await S.patchFolder(f, { drop: ['imported'] }).catch(() => {})
    if (f) console.log(`[project folder] made for an earlier project thread=${String(thread.id).slice(0, 8)} folder=${f.slug}`)
    return f
  }, { wait: LOCK_WAIT_MS })
}

// The room's earlier outputs into the folder, once: the newest card of each path, its bytes from the card's own copy in this server's storage,
// else the conversation folder, else the room's store. What cannot be read, a private card, an upload: not brought in — the room's line names
// how many and which. A failure of the whole (git, storage down) leaves the mark off: tried again next time. → {n, missed} | null
export async function importOld(user, thread, folder) {
  if (!ownFolderOf(folder, thread.id) || folder.settings?.imported) return null
  return SE.onDisk(String(thread.id), async () => {
    const cur = await S.folderById(folder.id)
    if (!cur || cur.settings?.imported) return null
    const rows = await q(`select id, content, created_at from pro_messages where thread_id=$1 and kind='file' order by created_at`, [thread.id])
    const items = [], missed = []
    for (const { rel, c } of toImport(rows)) {
      const buf = await bytesOf(c).catch(() => null)
      if (buf && buf.length <= MAX_BYTES) items.push({ path: rel, buf })
      else missed.push(c.name || path.posix.basename(rel))
    }
    let written = []
    if (items.length) {
      const r = await S.uploadMany(cur, user, items, { label: L('이전 산출물', 'Earlier outputs'), session: `import-${String(thread.id).replace(/-/g, '')}` })
      written = r.written
      missed.push(...r.refused.map((x) => path.posix.basename(x.path)))
    }
    await S.patchFolder(cur, { set: { imported: { at: new Date().toISOString(), n: written.length, missed: missed.length } } })
    if (written.length || missed.length) {
      const names = missed.slice(0, 5).join(', ') + (missed.length > 5 ? L(` 외 ${missed.length - 5}개`, ` and ${missed.length - 5} more`) : '')
      const text = L(`이전 산출물 ${written.length}개를 프로젝트 지식으로 가져왔어요${missed.length ? ` · 가져오지 못한 파일 ${missed.length}개: ${names}` : ''}`,
        `Brought ${written.length} earlier outputs into the project knowledge${missed.length ? ` · ${missed.length} could not be brought in: ${names}` : ''}`)
      await addMessage(user.id, thread.id, 'agent', 'chip', { icon: 'check', imported: { n: written.length, missed: missed.length }, text })
    }
    console.log(`[project folder] earlier outputs thread=${String(thread.id).slice(0, 8)} in=${written.length} missed=${missed.length}`)
    return { n: written.length, missed }
  }, { wait: LOCK_WAIT_MS })
}
const STORAGE = () => `${String(config.supabaseUrl || '').replace(/\/+$/, '')}/storage/v1/object/public/`
async function bytesOf(c) {
  // (only a copy in this server's own storage is fetched — never an address a tool's answer named)
  if (c.url && STORAGE().length > 30 && String(c.url).startsWith(STORAGE())) {
    const r = await fetch(c.url)
    if (r.ok) return Buffer.from(await r.arrayBuffer())
  }
  const p = String(c.path || '')
  if (!p.startsWith('/workspace/') || p.split('/').includes('..')) return null
  const { workspaceHostPath } = await import('../missions.js')
  const host = await workspaceHostPath(p).catch(() => null)
  const root = await workspaceHostPath('/workspace').catch(() => null)
  if (host && root) {
    const [real, realRoot] = await Promise.all([fs.realpath(host).catch(() => null), fs.realpath(root).catch(() => null)])
    if (real && realRoot && real.startsWith(realRoot + path.sep)) {
      const st = await fs.stat(real).catch(() => null)
      if (st?.isFile()) return fs.readFile(real)
    }
  }
  const { fetchRoomFile } = await import('../roomStore.js')
  return (await fetchRoomFile(p).catch(() => null))?.buf || null
}

// ---------- the room's turns ----------
// Before a room's turn: the project's variation follows main (forks merged meanwhile) — only when it holds nothing main does not (a turn whose
// landing failed keeps its change there), nobody has it on disk and no seat holds it
export async function followMain(folder, v) {
  if (!isProjectFolder(folder) || !v) return v
  return SE.onDisk(String(v.id), async () => {
    const cur = await S.variationById(v.id)
    if (!cur || cur.worktree_path || !['ready', 'open'].includes(cur.status)) return cur
    if (await SE.seatOf(cur.id).catch(() => null)) return cur
    const ab = await G.aheadBehind(folder.repo_path, folder.default_branch, cur.branch)
    if (ab.ahead || !ab.behind) return cur
    const head = await G.head(folder.repo_path, folder.default_branch)
    const at = await G.head(folder.repo_path, `refs/heads/${cur.branch}`)
    await G.git(folder.repo_path, ['update-ref', `refs/heads/${cur.branch}`, head, at])
    const [nv] = await q(`update pro_folder_variations set base_commit=$2, head_commit=$2, updated_at=now() where id=$1 returning *`, [cur.id, head])
    return nv || cur
  }, { wait: 30_000 }).catch((e) => { console.warn('[project folder] follow main', e.message); return v })
}

// After a room's turn that changed files: the project's variation into main (one merge at a time per project — the project's lock), then the
// variation goes on from main. → {landed, why?, files?}: why 'conflict' (a merged fork changed the same file — files), 'busy' (a merge of
// the folder is waiting on someone's choice), 'error'
export async function landMain({ user, thread, folder, v }) {
  if (!ownFolderOf(folder, thread.id)) return { landed: false, why: 'not-own' }
  return SE.onDisk(String(thread.id), () => landNow({ user, folder, v }), { wait: LOCK_WAIT_MS })
    .catch((e) => ({ landed: false, why: 'busy', error: e.message }))
}
// (under the project's lock already — a fork's merge lands what waited)
export async function landNow({ user, folder, v }) {
  const cur = await S.variationById(v.id)
  if (!cur || cur.status !== 'ready') return { landed: false, why: 'status' }
  const ab = await G.aheadBehind(folder.repo_path, folder.default_branch, cur.branch)
  if (!ab.ahead) return { landed: true, nothing: true }
  let r
  try { r = await M.start(folder, user, [cur.id], 'stop') } catch (e) { return { landed: false, why: e.status === 409 ? 'busy' : 'error', error: e.message } }
  if (r.status !== 'done') {
    const files = (r.conflicts || []).map((c) => c.path)
    await M.abort(folder, r).catch((e) => console.warn('[project folder] abort', e.message))
    return { landed: false, why: 'conflict', files }
  }
  await goOn(folder, cur)
  return { landed: true }
}
// the merged variation goes on from main (its branch moved to main's head, only from where the merge left it)
async function goOn(folder, v) {
  const head = await G.head(folder.repo_path, folder.default_branch)
  const at = await G.head(folder.repo_path, `refs/heads/${v.branch}`)
  await G.git(folder.repo_path, ['update-ref', `refs/heads/${v.branch}`, head, at], { check: false })
  await q(`update pro_folder_variations set status='ready', base_commit=$2, head_commit=$2, updated_at=now() where id=$1 and status='merged'`, [v.id, head])
}

// ---------- the project's trash ----------
// A project deleted for good takes its own folder with it (its room, messages and link go by the database's cascade — lib/roomTrash.js)
export async function purgeFor(threadId) {
  // (whatever company's session made it: settings.project is the project's id, written by this server only — and the project is gone)
  const rows = await q(`select * from pro_folders where settings->>'project' = $1`, [String(threadId)])
  // (its variations, merges, seats and index go with the row — the database's cascade)
  for (const f of rows) await drop(f)
  return rows.length
}

// ---------- 새 프로젝트's work kit: laid down as the project's structure (openspec/changes/project-start-pick-types) ----------
// The PO 2026-12-13: 「업무 키트는 템플릿에 가깝지 … 일을 하는 스킬과 지식이 통째로 들어있는 일을 디베이전트가 밑바닥에 깔고 갈 수 있는 바탕 …
// 그 프로젝트의 구조가 된다」. The kit's main as it is now — its files (CLAUDE.md · .claude · TEMPLATE.md · forms …) and its reference slots — goes into
// the project's own folder once, as one commit; the project's agent works on it in its working folder, its outputs stay there, and the kit itself
// is not touched (a change to the kit is asked of the kit — the chat's way). What it came from is kept on the folder (settings.kit).
const runSh = (script, args) => new Promise((ok, no) => execFile('sh', ['-c', script, 'sh', ...args], { maxBuffer: 64 << 20 }, (e, out) => (e ? no(e) : ok(out))))
const mayEditKit = async (kit, user) => { const role = await S.roleOf(kit, user).catch(() => null); return !!role && S.RANK[role] >= S.RANK.editor }
// the kit's files laid out in `dir`: its run settings files go, the files whose front matter names run keys are listed (lib/localAgents/chat.js
// RUN_SETTINGS · isFrontFile, lib/folders/kit.js frontRuns — the same lists the desktop leaves off) → {files, front}
async function leaveOffRuns(dir) {
  const { RUN_SETTINGS, isFrontFile } = await import('../localAgents/chat.js')
  const { frontRuns } = await import('./kit.js')
  const fold = (rel) => String(rel).split('/').map((n) => n.toLowerCase().replace(/[. ]+$/, '')).join('/')
  const files = [], front = []
  const go = async (sub = '') => {
    for (const e of await fs.readdir(path.join(dir, sub), { withFileTypes: true }).catch(() => [])) {
      const rel = sub ? `${sub}/${e.name}` : e.name
      if (e.isDirectory()) { await go(rel); continue }
      if (RUN_SETTINGS.includes(fold(rel))) { await fs.rm(path.join(dir, rel), { force: true }); files.push(rel); continue }
      if (isFrontFile(rel)) {
        const head = await fs.readFile(path.join(dir, rel)).then((b) => b.subarray(0, 1024 * 1024).toString('utf8')).catch(() => '')
        if (head && frontRuns(head).length) front.push(rel)
      }
    }
  }
  await go()
  return files.length || front.length ? { files, front } : null
}
export async function seedFromKit(own, kit, user) {
  let runsOff = null
  const commit = await G.head(kit.repo_path, kit.default_branch).catch(() => null)
  if (!commit || !/^[0-9a-f]{40}$/.test(String(commit).trim())) throw new Error(`the kit '${kit.slug}' has no main to lay down`)
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-kit-'))
  try {
    // (the archive to a file first: a pipe would hide git's failure behind tar's exit)
    const tar = path.join(tmp, '.kit.tar')
    await runSh('git -C "$1" archive --format=tar -o "$2" "$3"', [kit.repo_path, tar, String(commit).trim()])
    const out = path.join(tmp, 'kit')
    await fs.mkdir(out)
    await runSh('tar -x -f "$1" -C "$2"', [tar, out])
    await fs.rm(tar, { force: true })
    await dropLinks(out)
    // (the server's own .gitattributes is the project folder's already)
    await fs.rm(path.join(out, '.gitattributes'), { force: true }).catch(() => {})
    // (the kit's run settings — files that make a CLI run things by itself, and front matter run keys — stay the kit's for someone who may not
    // edit the kit, as in its workspace (spec template-folders): its settings files are not laid down, and which files name run keys is kept)
    runsOff = await mayEditKit(kit, user) ? null : await leaveOffRuns(out)
    await fs.cp(out, own.repo_path, { recursive: true })
  } finally { fs.rm(tmp, { recursive: true, force: true }).catch(() => {}) }
  await G.commitAll(own.repo_path, L(`업무 키트 '${kit.name}' 를 바탕으로 시작`, `Start from the work kit '${kit.name}'`), { name: user.name, email: user.email })
  const commitStr = String(commit).trim()
  // (the kit's reference slots too — each read as its reader may; one this person may not add is left out and said in the log)
  const REFS = await import('./refs.js')
  for (const r of await REFS.rowsOf(kit.id).catch(() => [])) {
    await REFS.add(await S.folderById(own.id), 'owner', user, { source: r.source_folder_id, path: r.source_path || '', slot: r.slot, label: r.label })
      .catch((e) => console.warn(`[project folder] kit slot '${r.slot}' not carried: ${e.message}`))
  }
  const TPL = await import('./templates.js')
  const info = await TPL.infoOf(kit).catch(() => null)
  const row = await S.patchFolder(own, { set: { kit: { folder_id: String(kit.id), slug: kit.slug, name: kit.name, commit: commitStr, outputs: TPL.outputsOf(info?.outputs), at: new Date().toISOString(), ...(runsOff ? { runsOff } : {}) } } })
  const { reindex } = await import('./indexer.js')
  reindex(row).catch((e) => console.warn('[project folder] kit index', e.message))
  return row
}

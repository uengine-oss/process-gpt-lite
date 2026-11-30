// 휴지통 (2026-11-30 사용자, 운영 Lite: 「만든 폴더를 삭제하는 기능이 없구만... 폴더내의 폴더만 지우는 옵션도 없고... 지우면 실제 지우지는
// 말고 휴지통으로 들어가고 30일...」 · 「휴지통 뒤지는 기능도 있어야 하고..」). Two kinds of trash, no table of its own (no SQL to apply):
//
//   A whole folder (its owner only) — the row stays, marked settings.trash = {at, by, name, members}. Its members are taken out of
//   pro_folder_members into that mark in the same transaction, so nothing that reads membership sees the folder any more: the folder list,
//   search, the agents' folder tools (readableFolderIds · catalog), shares, panel apps and their rows (panel_data RLS), a desktop's sync.
//   Every lookup of a folder by slug or id passes it by (service.js usable), and the few queries that list folders without membership
//   leave it out (LIVE). Its owners see it in the trash (who · when · days left), browse its files read only, restore it as it was
//   (members, settings, history — a name taken meanwhile gets 「(되살림)」), or remove it for good. PRO_FOLDER_TRASH_DAYS (30; 0 never)
//   after it went there, the sweep removes it for good: its rows and its repository on this server — a linked folder only its link here,
//   never the repository it points at. What is refused, and why: a skill's folder (skills are managed on their own screen), the chat's
//   「내 PC」 folder, the work folder of a process still running, a folder whose variation has a working copy out (someone's workroom, a
//   PC, a running agent) or whose merge is under way, a template whose projects still work in it.
//
//   A file or a sub-folder inside a folder (editors and up) — one commit of main that removes it, carrying the trailers
//   「Trash-Path: "<path>"」 · 「Trash-Kind: file|dir」. Restoring is a new commit (「Restored-From: <sha>」 · 「Restored-Path: "<where>"」)
//   that puts the version before the removal back where it was — beside it with 「(되살림)」 when that place is taken meanwhile. The trash
//   list is read from git itself: main's trash commits of the last PRO_FOLDER_TRASH_DAYS that no restore names. Past the days an item only
//   leaves the list; the folder's history still has it (nothing is rewritten).
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import { q, pool } from '../supa.js'
import { L } from '../lang.js'
import { people } from '../people.js'
import { assertNoLink } from '../noLinks.js'
import * as G from './git.js'
import * as S from './service.js'
import * as REFS from './refs.js'

const T = () => config.tenantId
const err = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
const DAY = 86400_000
// (fractions of a day are taken as they are — a test shortens the time that way; 0 keeps everything)
const num = (name, d) => { const raw = process.env[name]; const v = Number(raw); return raw !== undefined && raw !== '' && Number.isFinite(v) && v >= 0 ? v : d }
export const TRASH = () => ({ days: num('PRO_FOLDER_TRASH_DAYS', 30), everyMs: num('PRO_FOLDER_TRASH_SWEEP_HOURS', 24) * 3600_000 })
export const isTrashed = (f) => !!f?.settings?.trash
// a folder that is not in the trash, in SQL (alias: the folders' table)
export const LIVE = (a = 'f') => `not (coalesce(${a}.settings, '{}'::jsonb) ? 'trash')`
// when what went to the trash at `at` leaves it (null: never — days 0), and how many days that is from now (rounded up)
export const leavesAt = (at, days = TRASH().days) => (days > 0 ? new Date(new Date(at).getTime() + days * DAY).toISOString() : null)
export const daysLeft = (at, now = Date.now(), days = TRASH().days) => (days > 0 ? Math.max(0, Math.ceil((new Date(at).getTime() + days * DAY - now) / DAY)) : null)
const expired = (at, now, days) => days > 0 && new Date(at).getTime() + days * DAY <= now
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SHA = /^[0-9a-f]{40}$/
const nfc = (s) => String(s ?? '').normalize('NFC')

// one transaction on its own connection
async function tx(fn) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const out = await fn((text, params) => c.query(text, params).then((r) => r.rows))
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally { c.release() }
}

// ======================= a whole folder =======================

// Why this folder may not go to the trash now (null: it may) — said to its owner as it is
export async function whyNotTrash(folder, role) {
  if (!folder) return L('폴더를 찾지 못했어요.', "I couldn't find that folder.")
  if (role !== 'owner') return L('폴더는 소유자만 지울 수 있어요.', 'Only an owner of the folder can delete it.')
  if (folder.kind === 'skill') return L('스킬 폴더는 여기서 지우지 않아요 — 스킬은 스킬 화면에서 관리해요.', "A skill's folder isn't deleted here — skills are managed on their own screen.")
  if (folder.settings?.local_chat) return L('채팅의 「내 PC」 에이전트가 일하는 내 폴더라 지우지 않아요.', 'This is your own folder the "My PC" agents of the chat work in, so it is not deleted.')
  const insts = (folder.settings?.work?.instances || []).map(String)
  if (insts.length) {
    const [r] = await q(`select count(*)::int as n from bpm_proc_inst where proc_inst_id = any($1) and status::text in ('RUNNING', 'NEW') and not coalesce(is_deleted, false)`, [insts]).catch(() => [{ n: 0 }])
    if (r?.n) return L('진행 중인 업무의 작업 폴더예요 — 업무가 끝난 뒤에 지울 수 있어요.', 'This is the work folder of a process still under way — it can be deleted once the work is done.')
  }
  const [m] = await q(`select count(*)::int as n from pro_folder_integrations where folder_id=$1 and status in ('running','conflicted','resolving')`, [folder.id])
  if (m?.n) return L('일괄 반영이 진행 중이에요 — 끝내거나 그만둔 뒤에 지울 수 있어요.', 'A merge is under way in this folder — finish or stop it first.')
  // (a variation's working copy somewhere — a workroom, a PC, a running agent: its seat, or a checkout on this server)
  const seated = await q(`select v.title, v.holder_name from pro_folder_variations v where v.folder_id=$1 and (v.worktree_path is not null
                            or exists (select 1 from pro_variation_seats s where s.variation_id=v.id)) order by v.updated_at desc limit 3`, [folder.id])
    .catch(() => q(`select v.title, v.holder_name from pro_folder_variations v where v.folder_id=$1 and v.worktree_path is not null limit 3`, [folder.id]))
  if (seated.length) {
    const who = seated.map((v) => `「${v.title}」${v.holder_name ? `(${v.holder_name})` : ''}`).join(', ')
    return L(`작업본이 열려 있는 변형이 있어요 — ${who}. 작업본을 돌려놓은 뒤에 지울 수 있어요.`, `A variation's working copy is out — ${who}. Put it back first.`)
  }
  const [w] = await q(`select count(*)::int as n from pro_folder_variations v where v.folder_id=$1 and coalesce(v.source, '{}'::jsonb) ? 'template' and v.status in ('open','ready','conflicted')`, [folder.id])
  if (w?.n) return L(`이 템플릿으로 시작한 프로젝트 ${w.n}개가 이 폴더에서 일하고 있어요 — 다른 사람의 작업이라 지우지 않아요.`, `${w.n} project(s) started from this template still work in it — that is other people's work, so it is not deleted.`)
  return null
}

// the owners as the trash mark keeps them
const ownersOf = (f) => (f?.settings?.trash?.members || []).filter((m) => m.principal_type === 'user' && m.role === 'owner').map((m) => String(m.principal_id))
const ownerOf = (f, user) => !!user?.id && ownersOf(f).includes(String(user.id))

// The folder goes to the trash: its members into the mark, the mark on the row — one transaction. → the mark (without the members)
export async function trashFolder(folder, user, role, { now = Date.now() } = {}) {
  const why = await whyNotTrash(folder, role)
  if (why) throw err(role === 'owner' ? 409 : 403, why, 'trash_refused')
  const at = new Date(now).toISOString()
  const done = await tx(async (tq) => {
    const [f] = await tq('select * from pro_folders where id=$1 and tenant_id=$2 for update', [folder.id, T()])
    if (!f || isTrashed(f)) throw err(404, L('폴더를 찾지 못했어요.', "I couldn't find that folder."))
    const members = await tq(`delete from pro_folder_members where folder_id=$1 returning principal_type, principal_id, role, added_by, created_at`, [f.id])
    const mark = { at, by: String(user.id), name: String(user.name || user.email || ''), members }
    const [row] = await tq(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('trash', $2::jsonb) where id=$1 returning *`, [f.id, JSON.stringify(mark)])
    return { row, members }
  })
  console.log(`[folders trash] ${T()}/${folder.slug}: to the trash by ${String(user.id).slice(0, 8)} (${done.members.length} member(s))`)
  return { ok: true, at, leavesAt: leavesAt(at), daysLeft: daysLeft(at, now), members: done.members.filter((m) => m.principal_type === 'user').map((m) => String(m.principal_id)) }
}

// a trashed folder of this tenant by id, for one of its owners — else 404 (whether it is there is said to its owners only)
export async function trashedFor(id, user) {
  const [f] = UUID.test(String(id || '')) ? await q('select * from pro_folders where id=$1 and tenant_id=$2', [id, T()]) : []
  if (!f || !isTrashed(f) || !ownerOf(f, user)) throw err(404, L('휴지통에서 그 폴더를 찾지 못했어요.', "That folder isn't in your trash."))
  return f
}

// what the trash shows of a folder
async function trashedView(f, now, days) {
  const t = f.settings.trash
  const by = (await people([t.by]).catch(() => new Map())).get(String(t.by))
  const users = (t.members || []).filter((m) => m.principal_type === 'user')
  return { id: f.id, slug: f.slug, name: f.name, description: f.description || '', kind: f.kind, linked: f.kind === 'linked', champion: !!f.settings?.champion,
    at: t.at, by: { id: t.by, name: by?.name || t.name || '' }, members: users.length, files: Number(f.index_state?.files) || 0,
    leavesAt: leavesAt(t.at, days), daysLeft: daysLeft(t.at, now, days) }
}

// the folders this person put — or owns that were put — in the trash, newest first; query: by name
export async function trashedFolders(user, { query = '', now = Date.now() } = {}) {
  const { days } = TRASH()
  const rows = await q(`select * from pro_folders where tenant_id=$1 and settings ? 'trash'
                          and exists (select 1 from jsonb_array_elements(coalesce(settings->'trash'->'members', '[]'::jsonb)) m
                                      where m->>'principal_type'='user' and m->>'principal_id'=$2 and m->>'role'='owner')
                        order by settings->'trash'->>'at' desc limit 200`, [T(), String(user.id)])
  const k = nfc(query).trim().toLowerCase()
  const hit = (f) => !k || nfc(f.name).toLowerCase().includes(k) || nfc(f.description).toLowerCase().includes(k)
  return Promise.all(rows.filter(hit).map((f) => trashedView(f, now, days)))
}

// Back as it was: its members, settings and history. A name another folder took meanwhile → 「<name> (되살림)」 (said: renamed). A linked
// folder whose repository was linked again as another folder meanwhile is not brought back (the other one is that repository's folder now).
export async function restoreFolder(id, user) {
  const f0 = await trashedFor(id, user)
  const out = await tx(async (tq) => {
    const [f] = await tq('select * from pro_folders where id=$1 and tenant_id=$2 for update', [f0.id, T()])
    if (!f || !isTrashed(f) || !ownerOf(f, user)) throw err(404, L('휴지통에서 그 폴더를 찾지 못했어요.', "That folder isn't in your trash."))
    if (f.kind === 'linked') {
      const [other] = await tq(`select name from pro_folders f where tenant_id=$1 and repo_path=$2 and id<>$3 and ${LIVE('f')}`, [T(), f.repo_path, f.id])
      if (other) throw err(409, L(`이 저장소가 「${other.name}」 폴더로 다시 연결돼 있어 되살리지 않았어요.`, `This repository is linked again as "${other.name}", so it was not brought back.`), 'trash_taken')
    }
    let name = f.name
    const taken = async (n) => (await tq(`select 1 from pro_folders f where tenant_id=$1 and name=$2 and id<>$3 and ${LIVE('f')}`, [T(), n, f.id])).length > 0
    for (let n = 1; await taken(name); n++) name = `${f.name} (${L('되살림', 'restored')}${n > 1 ? ` ${n}` : ''})`
    for (const m of f.settings.trash.members || []) {
      await tq(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by, created_at) values ($1,$2,$3,$4,$5,coalesce($6::timestamptz, now()))
                on conflict (folder_id, principal_type, principal_id) do nothing`, [f.id, m.principal_type, String(m.principal_id), m.role, m.added_by || null, m.created_at || null])
    }
    const [row] = await tq(`update pro_folders set settings = settings - 'trash', name=$2, updated_at=now() where id=$1 returning *`, [f.id, name])
    return { row, renamed: name !== f.name ? name : null, members: (f.settings.trash.members || []).filter((m) => m.principal_type === 'user').map((m) => String(m.principal_id)) }
  })
  console.log(`[folders trash] ${T()}/${out.row.slug}: restored by ${String(user.id).slice(0, 8)}`)
  return { folder: S.publicFolder(out.row), renamed: out.renamed, members: out.members }
}

// Removed for good: its rows (members, variations, the index, references to it — those show 「찾을 수 없음」), a panel app's table, and on
// this server's disk its repository and what its variations left (only under the folders' root — a linked folder's repository, which this
// server only pointed at, is never touched). cutoff: only when it went to the trash at or before that time (the sweep — a restore or a
// second sweep meanwhile leaves it). → {id, slug, name, kind} | null
export async function purge(id, { cutoff = null } = {}) {
  // (its panel apps, read first — a table that is not there must not end the transaction below)
  const apps = await q(`select * from pro_panel_apps where folder_id=$1`, [id]).catch(() => [])
  const gone = await tx(async (tq) => {
    const [f] = await tq('select * from pro_folders where id=$1 for update', [id])
    if (!f || !isTrashed(f)) return null
    if (cutoff && new Date(f.settings.trash.at).getTime() > cutoff) return null
    const vids = (await tq('select id::text as id from pro_folder_variations where folder_id=$1', [f.id])).map((r) => r.id)
    await tq('delete from pro_folders where id=$1', [f.id])
    return { f, vids }
  })
  if (!gone) return null
  const { f, vids } = gone
  // (a panel app whose rows were in a table of their own: that table goes too — panelApps/db.js)
  for (const a of apps.filter((x) => x.tier === 'db')) {
    await (await import('../panelApps/db.js')).dropTable(a).catch((e) => console.warn('[folders trash] panel table', String(e.message).slice(0, 80)))
  }
  const root = path.resolve(S.foldersRoot())
  const under = (p) => !!p && path.resolve(p).startsWith(root + path.sep)
  if (f.kind !== 'linked' && under(f.repo_path)) await fs.rm(f.repo_path, { recursive: true, force: true }).catch((e) => console.warn('[folders trash] repository', e.message))
  const integrate = path.join(root, '.integrate', f.slug)
  if (under(integrate)) await fs.rm(integrate, { recursive: true, force: true }).catch(() => {})
  for (const v of vids) {
    const kept = path.join(S.keptRootOf(), v)
    if (under(kept)) await fs.rm(kept, { recursive: true, force: true }).catch(() => {})
  }
  console.log(`[folders trash] ${f.tenant_id}/${f.slug}: removed for good${f.kind === 'linked' ? ' (the link only — the repository stays)' : ''}`)
  return { id: f.id, slug: f.slug, name: f.name, kind: f.kind }
}
// 「지금 영구 삭제」 — an owner, now (confirm: the folder's id again — the page asks first)
export async function purgeNow(id, user, confirm) {
  const f = await trashedFor(id, user)
  if (String(confirm || '') !== String(f.id)) throw err(400, L('영구 삭제는 확인한 뒤에만 해요.', 'Deleting for good needs a confirmation.'))
  return purge(f.id)
}

// The sweep: this tenant's folders past their days in the trash go for good — one server at a time (an advisory lock per tenant, as
// storageCopies.js), at most MAX_PER_RUN a run. now · days: an injected clock and time (tests). → {busy} | {count, removed}
export const MAX_PER_RUN = 200
export async function sweepTrash({ now = Date.now(), days = TRASH().days } = {}) {
  if (!(days > 0)) return { count: 0, removed: [] }
  const lock = `pgpt-lite/folder-trash/${T()}`
  const client = await pool.connect()
  try {
    const got = (await client.query('select pg_try_advisory_lock(hashtext($1)) as ok', [lock])).rows[0]?.ok
    if (!got) return { busy: true, count: 0, removed: [] }
    try {
      const cutoff = now - days * DAY
      const rows = await q(`select id from pro_folders where tenant_id=$1 and settings ? 'trash' and (settings->'trash'->>'at')::timestamptz <= $2
                            order by settings->'trash'->>'at' limit $3`, [T(), new Date(cutoff).toISOString(), MAX_PER_RUN])
      const removed = []
      for (const r of rows) {
        try { const x = await purge(r.id, { cutoff }); if (x) removed.push(x) } catch (e) { console.warn('[folders trash] sweep', String(e.message).slice(0, 120)) }
      }
      return { count: removed.length, removed }
    } finally { await client.query('select pg_advisory_unlock(hashtext($1))', [lock]).catch(() => {}) }
  } finally { client.release() }
}

// a trashed folder's files, read only, for its owner: the list (main), one file's bytes, and a private copy to open in the editors
export async function trashedTree(id, user) {
  const f = await trashedFor(id, user)
  const files = await G.lsTree(f.repo_path, f.default_branch)
  return { folder: await trashedView(f, Date.now(), TRASH().days), files: files.filter((x) => x.path !== '.gitattributes' || f.settings?.champion).map((x) => ({ path: x.path, size: x.size, sha: x.sha })) }
}
export async function trashedBlob(id, user, rel) {
  const f = await trashedFor(id, user)
  const p = S.safeRel(rel)
  const sha = await S.blobAt(f, f.default_branch, p)
  if (!sha) throw err(404, L('파일이 없어요.', "That file isn't there."))
  return { folder: f, path: p, sha }
}
export async function trashedPublish(id, user, rel) {
  const { folder, path: p, sha } = await trashedBlob(id, user, rel)
  // (only its owner may read it now: a private copy, never the folder's shared public one)
  return { ...(await S.publishBlob(folder, p, sha, { private: true })), editable: false }
}

// ======================= a file or a sub-folder inside a folder =======================

const TR = { path: 'Trash-Path', kind: 'Trash-Kind', from: 'Restored-From', to: 'Restored-Path' }
const trailer = (body, key) => { const m = new RegExp(`^${key}: (.+)$`, 'm').exec(body || ''); return m ? m[1].trim() : null }
const unquote = (s) => { try { const v = JSON.parse(String(s)); return typeof v === 'string' ? v : null } catch { return null } }
const literal = (p) => `:(literal)${p}`
const typeAt = async (repo, rev, p) => (await G.git(repo, ['cat-file', '-t', `${rev}:${p}`], { check: false })).trim()
const parentsOf = (p) => { const out = []; for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) out.push(p.slice(0, i)); return out }

// One commit of main that removes a file or a folder inside it (editors and up — the route checks), marked so the trash can find it.
// Refused: a linked folder's files, the folder's .gitattributes, a reference slot or a folder holding one, a path that is not there.
// → {commit, path, kind, files}
export async function trashPath(folder, user, rel) {
  if (folder.kind === 'linked') throw err(400, L('연결형 폴더의 파일은 지울 수 없어요.', "Files of a linked folder can't be deleted."))
  const p = S.safeRel(String(rel ?? '').replace(/\/+$/, ''))
  if (p === '.gitattributes') throw err(400, L('.gitattributes 는 지우지 않아요 — 폴더의 속성은 서버가 정해요.', "The .gitattributes isn't deleted — the server keeps the folder's attributes."))
  try { await REFS.assertWritable(folder, p) } catch (e) {
    const holds = (await REFS.rowsOf(folder.id).catch(() => [])).some((r) => nfc(r.slot).startsWith(`${nfc(p)}/`))
    if (holds) throw err(409, L('이 폴더 안에 참조 자리가 있어요 — 참조를 먼저 뺀 뒤에 지워 주세요.', 'A reference slot is inside this folder — remove the reference first.'), 'ref_inside')
    throw e
  }
  await assertNoLink(folder.repo_path, p)
  return S.serial(folder.id, async () => {
    const repo = folder.repo_path
    const t = await typeAt(repo, folder.default_branch, p)
    if (t !== 'blob' && t !== 'tree') throw err(404, L('지울 파일이나 폴더가 없어요.', "There's no such file or folder to delete."))
    const kind = t === 'tree' ? 'dir' : 'file'
    const files = kind === 'dir' ? (await G.git(repo, ['ls-tree', '-r', '-z', '--name-only', `${folder.default_branch}:${p}`])).split('\0').filter(Boolean).length : 1
    const what = kind === 'dir' ? L(` (파일 ${files}개)`, ` (${files} files)`) : ''
    const message = `${L(`휴지통으로: ${p}${what}`, `To the trash: ${p}${what}`)}\n\n${TR.path}: ${JSON.stringify(p)}\n${TR.kind}: ${kind}`
    // (only this removal goes into the commit: the index starts from main's last commit)
    await G.git(repo, ['reset', '-q'], { check: false })
    try {
      await G.git(repo, ['rm', '-r', '-q', '-f', '--', literal(p)])
      await G.git(repo, [...G.who(user.name, user.email), 'commit', '-q', '-m', message])
    } catch (e) {
      // (nothing changes when it fails: the index and the files go back to main's last commit)
      await G.git(repo, ['reset', '-q'], { check: false })
      await G.git(repo, ['checkout', '-q', 'HEAD', '--', literal(p)], { check: false })
      throw e
    }
    await S.touch(folder)
    return { commit: await G.head(repo), path: p, kind, files }
  })
}

// main's trash and restore commits (within `since` when given) → {items: [{id, parent, path, kind, by, email, at}], restored: Set(sha)}
async function trashLog(folder, { since = null, limit = 2000 } = {}) {
  const out = await G.git(folder.repo_path, ['log', folder.default_branch, `-n${limit}`, ...(since ? [`--since=${since}`] : []),
    `--grep=^${TR.path}: `, `--grep=^${TR.from}: `, '--format=%x1e%H%x00%P%x00%an%x00%ae%x00%cI%x00%B'], { check: false })
  const items = [], restored = new Map()
  for (const rec of out.split('\x1e')) {
    if (!rec.trim()) continue
    const [sha, parents, an, ae, at, body] = rec.split('\0')
    const from = trailer(body, TR.from)
    if (from && SHA.test(from)) restored.set(from, { sha, to: unquote(trailer(body, TR.to)), at, by: an })
    const p = unquote(trailer(body, TR.path))
    const kind = trailer(body, TR.kind)
    const parent = String(parents || '').split(' ')[0]
    if (p && SHA.test(sha) && SHA.test(parent) && (kind === 'file' || kind === 'dir')) items.push({ id: sha, parent, path: p, kind, by: an, email: ae, at })
  }
  return { items, restored }
}

// The folder's trash: what went to it within the days and is not back, newest first — only entries git confirms (the version before it
// had that path as that kind). query: by name (the path). → {days, items: [{id, path, name, dir, kind, by, at, daysLeft, leavesAt, rev, files, size}]}
export async function folderTrash(folder, { query = '', now = Date.now(), limit = 300 } = {}) {
  const { days } = TRASH()
  if (folder.kind === 'linked') return { days, items: [] }
  const since = days > 0 ? new Date(now - days * DAY).toISOString() : null
  const { items, restored } = await trashLog(folder, { since })
  const k = nfc(query).trim().toLowerCase()
  const open = items.filter((x) => !restored.has(x.id) && !expired(x.at, now, days) && !/[\n\r]/.test(x.path) && (!k || nfc(x.path).toLowerCase().includes(k))).slice(0, limit)
  // (most folders have nothing in the trash: one git call each — the 「휴지통 뒤지기」 view reads every folder I edit)
  if (!open.length) return { days, items: [] }
  const checked = await REFS.typesOfMany(folder.repo_path, open.map((x) => ({ rev: x.parent, path: x.path })))
  const ok = open.filter((x, i) => checked[i]?.type === (x.kind === 'dir' ? 'tree' : 'blob'))
  const out = []
  for (const x of ok) {
    let files = 1, size = 0
    if (x.kind === 'dir') {
      const list = await G.lsTree(folder.repo_path, `${x.parent}:${x.path}`)
      files = list.length; size = list.reduce((a, b) => a + b.size, 0)
    } else size = Number((await G.git(folder.repo_path, ['cat-file', '-s', `${x.parent}:${x.path}`], { check: false })).trim()) || 0
    out.push({ id: x.id, path: x.path, name: path.posix.basename(x.path), dir: path.posix.dirname(x.path) === '.' ? '' : path.posix.dirname(x.path), kind: x.kind,
      by: x.by, at: x.at, daysLeft: daysLeft(x.at, now, days), leavesAt: leavesAt(x.at, days), rev: x.parent, files, size })
  }
  return { days, items: out }
}

// one item of the folder's trash, checked: a trash commit on main, within the days, not restored, its path there before it
async function itemOf(folder, sha, { now = Date.now() } = {}) {
  const none = () => err(404, L('휴지통에서 그 항목을 찾지 못했어요.', "That item isn't in the trash."))
  if (!SHA.test(String(sha || ''))) throw none()
  const repo = folder.repo_path
  // (a commit main holds — never one only a variation or a workspace has)
  const heads = (await G.git(repo, ['for-each-ref', '--format=%(refname)', '--contains', String(sha), 'refs/heads/'], { check: false })).split('\n').map((x) => x.trim())
  if (!heads.includes(`refs/heads/${folder.default_branch}`)) throw none()
  const [parents, at, an, body] = (await G.git(repo, ['log', '-1', '--format=%P%x00%cI%x00%an%x00%B', String(sha)], { check: false })).split('\0')
  const p = unquote(trailer(body, TR.path))
  const kind = trailer(body, TR.kind)
  const parent = String(parents || '').split(' ')[0]
  if (!p || !SHA.test(parent) || !['file', 'dir'].includes(kind)) throw none()
  const { days } = TRASH()
  if (expired(at, now, days)) throw err(410, L('휴지통에 둔 날이 지나 목록에서 빠졌어요 — 폴더 이력에는 남아 있어요.', 'It has been in the trash past its days and left the list — the folder\'s history still has it.'))
  const back = (await G.git(repo, ['log', folder.default_branch, '-n1', '--format=%H', `--grep=^${TR.from}: ${sha}$`], { check: false })).trim()
  if (back) throw err(409, L('이미 되살렸어요.', 'It has been restored already.'), 'restored')
  if ((await typeAt(repo, parent, p)) !== (kind === 'dir' ? 'tree' : 'blob')) throw none()
  return { id: String(sha), parent, path: p, kind, at, by: an }
}

// a trashed folder-item's files (a sub-folder: what it held; a file: itself) at the version before it went, for the preview
export async function itemFiles(folder, sha) {
  const it = await itemOf(folder, sha)
  if (it.kind === 'file') {
    const size = Number((await G.git(folder.repo_path, ['cat-file', '-s', `${it.parent}:${it.path}`], { check: false })).trim()) || 0
    return { item: it, rev: it.parent, files: [{ path: it.path, size }] }
  }
  const list = await G.lsTree(folder.repo_path, `${it.parent}:${it.path}`)
  return { item: it, rev: it.parent, files: list.map((x) => ({ path: `${it.path}/${x.path}`, size: x.size, sha: x.sha })) }
}

// a place for what comes back: its own when nothing is there now (in main, on the disk, under a slot, in another case, or a file where one
// of its folders would be), else beside it — 「a (되살림).md」, 「a (되살림 2).md」 — or at the top when even its folder is taken by a file
function besideName(p, kind, n) {
  const dir = path.posix.dirname(p), base = path.posix.basename(p)
  const ext = kind === 'file' ? path.posix.extname(base) : ''
  const stem = ext && ext !== base ? base.slice(0, base.length - ext.length) : base
  const name = `${stem} (${L('되살림', 'restored')}${n > 1 ? ` ${n}` : ''})${ext}`
  return dir === '.' ? name : `${dir}/${name}`
}
async function placeFor(folder, p, kind) {
  const repo = folder.repo_path
  const writable = await REFS.writableCheck(folder)
  const free = async (t) => {
    if (await typeAt(repo, folder.default_branch, t)) return false
    for (const d of parentsOf(t)) if ((await typeAt(repo, folder.default_branch, d)) === 'blob') return false
    if (await fs.lstat(path.join(repo, t)).catch(() => null)) return false
    if ((await S.caseClashes(repo, [t])).size) return false
    try { writable(t) } catch { return false }
    try { await assertNoLink(repo, t) } catch { return false }
    return true
  }
  if (await free(p)) return p
  for (const base of [p, path.posix.basename(p)]) {
    for (let n = 1; n < 50; n++) { const t = besideName(base, kind, n); if (await free(t)) return t }
  }
  throw err(409, L('되살릴 자리를 찾지 못했어요.', "Couldn't find a place to restore it to."))
}

// 「되살리기」: what the trash commit removed comes back as a new commit of main — at its place, or beside it when that is taken.
// → {commit, path (where it was), to (where it is now), beside, kind, files}
export async function restoreItem(folder, user, sha) {
  if (folder.kind === 'linked') throw err(400, L('연결형 폴더에는 되살리지 않아요.', "Nothing is restored into a linked folder."))
  return S.serial(folder.id, async () => {
    const it = await itemOf(folder, sha)
    const repo = folder.repo_path
    const to = await placeFor(folder, it.path, it.kind)
    let entries
    if (it.kind === 'dir') {
      entries = (await G.git(repo, ['ls-tree', '-r', '-z', `${it.parent}:${it.path}`])).split('\0').filter(Boolean).map((l) => {
        const [meta, rel] = l.split('\t')
        const [mode, , obj] = meta.split(' ')
        return { mode, obj, path: `${to}/${rel}` }
      })
    } else {
      const dir = path.posix.dirname(it.path)
      const row = (await G.git(repo, ['ls-tree', '-z', `${it.parent}:${dir === '.' ? '' : dir}`])).split('\0').filter(Boolean).map((l) => l.split('\t')).find(([, name]) => name === path.posix.basename(it.path))
      const [mode, , obj] = (row?.[0] || '').split(' ')
      entries = mode && obj ? [{ mode, obj, path: to }] : []
    }
    if (!entries.length) throw err(404, L('되살릴 내용을 찾지 못했어요.', "Couldn't find what to restore."))
    const moved = to !== it.path
    const message = `${moved ? L(`되살리기: ${it.path} → ${to}`, `Restore: ${it.path} → ${to}`) : L(`되살리기: ${it.path}`, `Restore: ${it.path}`)}\n\n${TR.from}: ${it.id}\n${TR.to}: ${JSON.stringify(to)}`
    await G.git(repo, ['reset', '-q'], { check: false })
    try {
      // (each file as git kept it — its mode and content, straight into the index — then the commit, then the files on the disk)
      await G.git(repo, ['update-index', '-z', '--add', '--index-info'], { input: entries.map((e) => `${e.mode} ${e.obj}\t${e.path}`).join('\0') + '\0' })
      await G.git(repo, [...G.who(user.name, user.email), 'commit', '-q', '-m', message])
    } catch (e) {
      await G.git(repo, ['reset', '-q'], { check: false })
      throw e
    }
    await G.git(repo, ['checkout', '-q', '--', literal(to)])
    await S.touch(folder)
    return { commit: await G.head(repo), path: it.path, to, beside: moved, kind: it.kind, files: entries.length }
  })
}

// ======================= 「휴지통 뒤지기」 =======================
// What this person's trash view lists: the folders they own in the trash, and the items of the folders they can edit (one folder only:
// slug — that folder's own trash), grouped by folder, newest first; query: by name. → {days, folders, groups: [{folder, items}]}
const AT_ONCE = 4
export async function browse(user, { query = '', slug = '', now = Date.now() } = {}) {
  const { days } = TRASH()
  let targets
  if (slug) {
    const { folder, role } = await S.access(slug, user, 'editor')
    targets = [{ ...folder, role }]
  } else {
    targets = await q(`select f.*, m.role from pro_folders f join pro_folder_members m on m.folder_id=f.id and m.principal_type='user' and m.principal_id=$2
                       where f.tenant_id=$1 and f.kind='managed' and m.role in ('owner','editor') and ${LIVE('f')} order by f.updated_at desc limit 300`, [T(), String(user.id)])
  }
  const groups = []
  await REFS.eachLimit(targets, AT_ONCE, async (f) => {
    const { items } = await folderTrash(f, { query, now }).catch((e) => { console.warn('[folders trash] list', f.slug, String(e.message).slice(0, 80)); return { items: [] } })
    if (items.length || slug) groups.push({ folder: { id: f.id, slug: f.slug, name: f.name, kind: f.kind, role: f.role }, items })
  })
  groups.sort((a, b) => String(b.items[0]?.at || '').localeCompare(String(a.items[0]?.at || '')))
  const folders = slug ? [] : await trashedFolders(user, { query, now })
  return { days, folders, groups }
}

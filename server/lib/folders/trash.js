// 휴지통 (2026-11-30 사용자, 운영 Lite: 「만든 폴더를 삭제하는 기능이 없구만... 폴더내의 폴더만 지우는 옵션도 없고... 지우면 실제 지우지는
// 말고 휴지통으로 들어가고 30일...」 · 「휴지통 뒤지는 기능도 있어야 하고..」). Two kinds of trash, no table of its own (no SQL to apply):
//
//   A whole folder (its owner only) — the row stays, marked settings.trash = {at, by, name, members}. Its members are taken out of
//   pro_folder_members into that mark in the same transaction, so nothing that reads membership sees the folder any more: the folder list,
//   search, the agents' folder tools (readableFolderIds · catalog), shares, panel apps and their rows (panel_data RLS), a desktop's sync.
//   Every lookup of a folder by slug or id passes it by (service.js usable), and the few queries that list folders without membership
//   leave it out (LIVE). Its owners see it in the trash (who · when · days left), browse its files read only, restore it as it was
//   (members, settings, history — a name taken meanwhile gets 「(되살림)」), or remove it for good. PRO_FOLDER_TRASH_DAYS (30; 0 never)
//   after it went there, the sweep removes it for good: its rows, its copies in storage and its repository on this server — a linked
//   folder only its link here, never the repository it points at. Chat file cards whose own copy went once this folder held their content
//   (storageCopies.js) get that copy back first — when it goes to the trash, and again before it goes for good. What is refused, and why: a
//   skill's folder (skills are managed on their own screen), the chat's 「내 PC」 folder, the work folder of a process still running, a
//   folder whose variation has a working copy out (someone's workroom, a PC, a running agent) or whose merge is under way, a template
//   whose projects still work in it. Other people's variations go with it — said before (trashWarnings).
//
//   A file or a sub-folder inside a folder (editors and up) — one commit of main that removes it, committed by this server's own trash
//   identity (TRASH_COMMITTER — the person stays its author) and carrying the trailers 「Trash-Path: "<path>"」 · 「Trash-Kind: file|dir」.
//   Restoring is a new commit (「Restored-From: <sha>」 · 「Restored-Path: "<where>"」, the same identity) that puts the version before the
//   removal back where it was — beside it with 「(되살림)」 when that place is taken meanwhile. The trash list is read from git itself: main's
//   trash commits of the last PRO_FOLDER_TRASH_DAYS that no restore names — only commits of that identity, only the trailer block at the
//   end of the message (a path is written there as a JSON string, and the subject's copy of it has no line breaks). Past the days an item
//   only leaves the list; the folder's history still has it (nothing is rewritten).
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q, pool, admin } from '../supa.js'
import { L } from '../lang.js'
import { people } from '../people.js'
import { assertNoLink } from '../noLinks.js'
import * as PS from '../privateStore.js'
import * as G from './git.js'
import * as S from './service.js'
import * as REFS from './refs.js'
import { TRASH_COMMITTER_EMAIL } from './pushCheck.js'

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
// what touches the disk, git and storage (the tests make one of them fail)
export const deps = {
  git: (...a) => G.git(...a),
  rename: (a, b) => fs.rename(a, b),
  rm: (p, o) => fs.rm(p, o),
  remove: (bucket, keys) => admin.storage.from(bucket).remove(keys),
  upload: (bucket, key, buf, type) => admin.storage.from(bucket).upload(key, buf, { contentType: type, upsert: true }),
  fetch: (...a) => fetch(...a),
}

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
  if (!folder) return L('지식을 찾지 못했어요.', "I couldn't find that knowledge.")
  if (role !== 'owner') return L('지식은 소유자만 지울 수 있어요.', 'Only an owner of the knowledge can delete it.')
  if (folder.kind === 'skill') return L('스킬은 여기서 지우지 않아요 — 스킬 화면에서 관리해요.', "A skill's folder isn't deleted here — skills are managed on their own screen.")
  // (a project's own folder goes to the trash with its project — lib/roomTrash.js, folders/projectFolder.js)
  if (folder.settings?.project) return L('프로젝트의 지식은 프로젝트와 함께 지워요 — 프로젝트를 휴지통으로 보내 주세요.', "A project's knowledge is deleted with its project — move the project to the trash.")
  if (folder.settings?.local_chat) return L('채팅의 「내 PC」 에이전트가 일하는 내 지식이라 지우지 않아요.', 'This is your own knowledge the "My PC" agents of the chat work in, so it is not deleted.')
  const insts = (folder.settings?.work?.instances || []).map(String)
  if (insts.length) {
    // (when the process's state cannot be read, the folder is not let go: it may still be working in it)
    const [r] = await q(`select count(*)::int as n from bpm_proc_inst where proc_inst_id = any($1) and status::text in ('RUNNING', 'NEW') and not coalesce(is_deleted, false)`, [insts]).catch(() => [null])
    if (!r) return L('이 작업 지식의 업무가 끝났는지 확인하지 못했어요 — 잠시 뒤 다시 해 주세요.', "Couldn't check whether this work knowledge's process is done — please try again in a moment.")
    if (r.n) return L('진행 중인 업무의 작업 지식이에요 — 업무가 끝난 뒤에 지울 수 있어요.', 'This is the work knowledge of a process still under way — it can be deleted once the work is done.')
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
  if (w?.n) return L(`이 업무 키트로 시작한 프로젝트 ${w.n}개가 이 지식에서 일하고 있어요 — 다른 사람의 작업이라 지우지 않아요.`, `${w.n} project(s) started from this work kit still work in it — that is other people's work, so it is not deleted.`)
  return null
}

// What its owner is told before the folder goes (not a refusal): other people's (and agents') variations still in progress go with it,
// and chat file cards filed into it keep opening (their own copy is put back). me: the owner asking → [sentence]
export async function trashWarnings(folder, me) {
  const out = []
  const vs = await q(`select v.holder_type, v.holder_id, v.holder_name, count(*)::int as n from pro_folder_variations v
                      where v.folder_id=$1 and v.status in ('open','ready','conflicted') and not (coalesce(v.source, '{}'::jsonb) ? 'template')
                        and not (v.holder_type='user' and v.holder_id=$2)
                      group by 1, 2, 3 order by 4 desc, 3`, [folder.id, String(me?.id || '')]).catch(() => [])
  const names = await people(vs.filter((v) => v.holder_type === 'user' && v.holder_id).map((v) => String(v.holder_id))).catch(() => new Map())
  for (const v of vs.slice(0, 4)) {
    const who = (v.holder_type === 'user' && names.get(String(v.holder_id))?.name) || v.holder_name || L('다른 사람', 'someone else')
    out.push(L(`${who}의 진행 중인 변형 ${v.n}개도 함께 휴지통으로 가요 — 영구 삭제되면 함께 지워져요.`, `${who}'s ${v.n} variation(s) in progress go to the trash with it — and are deleted with it for good.`))
  }
  if (vs.length > 4) out.push(L(`그 밖에 ${vs.length - 4}명의 변형도 함께 가요.`, `Variations of ${vs.length - 4} more go with it too.`))
  const [c] = await q(`select count(*)::int as n from pro_messages where kind='file' and content->'copyGone'->>'why'='filed' and content->'filing'->'filed'->>'folderId'=$1`, [String(folder.id)]).catch(() => [null])
  if (c?.n) out.push(L(`채팅에서 이 지식으로 정리한 파일 카드 ${c.n}개는 카드의 사본을 되살려 두어 그대로 열려요.`, `${c.n} chat file card(s) filed into this knowledge get their own copy back, so they keep opening.`))
  return out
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
    if (!f || isTrashed(f)) throw err(404, L('지식을 찾지 못했어요.', "I couldn't find that knowledge."))
    const members = await tq(`delete from pro_folder_members where folder_id=$1 returning principal_type, principal_id, role, added_by, created_at`, [f.id])
    const mark = { at, by: String(user.id), name: String(user.name || user.email || ''), members }
    const [row] = await tq(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('trash', $2::jsonb) where id=$1 returning *`, [f.id, JSON.stringify(mark)])
    return { row, members }
  })
  // (chat file cards whose own copy went because this folder held their content: their copy back now — they keep opening meanwhile)
  const cards = await keepFiledCards(done.row).catch((e) => { console.warn('[folders trash] cards', String(e.message).slice(0, 120)); return { kept: 0 } })
  console.log(`[folders trash] ${T()}/${folder.slug}: to the trash by ${String(user.id).slice(0, 8)} (${done.members.length} member(s), ${cards.kept} card copies back)`)
  return { ok: true, at, leavesAt: leavesAt(at), daysLeft: daysLeft(at, now), members: done.members.filter((m) => m.principal_type === 'user').map((m) => String(m.principal_id)) }
}

// Chat file cards filed into this folder whose own storage copy went once the folder held the same content (storageCopies.js — the card
// then read that content from the folder): each gets its copy back, where it was (the card owner's att/ key, as saveAttachment makes one —
// a new one there when the old address is not the owner's), from the blob the filing named; the card's address again, copyGone gone.
// A card is said to be gone (copyGone why 'folder-gone') only when the folder's repository is there and readable and git itself answers it
// has no such object (`cat-file -e` → 1) — or the filing never named a blob id at all. Anything else — the repository missing (a tombstone,
// a disk not mounted), a git error, a time-out, storage refusing the copy — leaves that card as it is (left) and throws at the end, after
// the rest went on: the folder is that card's only source, so a purge never goes on without it (never relaxed). → {kept, gone}
// whether a folder's repository is there and git reads it: its own top folder (never a repository around it)
async function repoReadable(repo) {
  if (!repo || !(await fs.lstat(repo).catch(() => null))?.isDirectory()) return false
  const top = (await deps.git(repo, ['rev-parse', '--show-toplevel'], { check: false }).catch(() => '')).trim()
  if (!top) return false
  const real = async (p) => fs.realpath(p).catch(() => path.resolve(p))
  return (await real(top)) === (await real(repo))
}
// what git says of one object in a readable repository: 'present' · 'absent' (git's own answer: no such object) · 'unknown' (anything else)
async function blobState(repo, sha) {
  try { await deps.git(repo, ['cat-file', '-e', sha]); return 'present' } catch (e) { return e?.code === 1 ? 'absent' : 'unknown' }
}
export async function keepFiledCards(folder) {
  const rows = await q(`select m.id, m.content, t.user_id::text as owner from pro_messages m join pro_threads t on t.id=m.thread_id
                        where m.kind='file' and m.content->'copyGone'->>'why'='filed' and m.content->'filing'->'filed'->>'folderId'=$1`, [String(folder.id)])
  if (!rows.length) return { kept: 0, gone: 0 }
  const { ownKey } = await import('../storageCopies.js')
  const readable = await repoReadable(folder.repo_path)
  let kept = 0, gone = 0
  const left = []
  const markGone = async (r) => { await q(`update pro_messages set content = jsonb_set(content, '{copyGone,why}', '"folder-gone"'::jsonb) where id=$1 and content->'copyGone'->>'why'='filed'`, [r.id]); gone++ }
  for (const r of rows) {
    const filed = r.content?.filing?.filed || {}
    const name = String(r.content?.name || filed.path || 'file')
    const ext = (path.extname(name).slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || path.extname(String(filed.path || '')).slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin')
    if (!SHA.test(String(filed.blob || ''))) { await markGone(r); continue }
    if (!readable) { left.push(`${r.id} (the folder's repository is not there or not readable)`); continue }
    const state = await blobState(folder.repo_path, filed.blob)
    if (state === 'absent') { await markGone(r); continue }
    let buf = null
    if (state === 'present') buf = await deps.git(folder.repo_path, ['cat-file', 'blob', filed.blob], { buffer: true }).catch(() => null)
    if (!buf) { left.push(`${r.id} (its content could not be read now)`); continue }
    const key = ownKey(filed.url, r.owner) || `pgpt-pro/${r.owner}/att/${crypto.randomUUID()}.${ext}`
    const { error } = (await deps.upload('files', key, buf, S.MIME[ext] || r.content?.type || 'application/octet-stream').catch((e) => ({ error: e }))) || {}
    if (error) { left.push(`${r.id} (${String(error.message || error).slice(0, 80)})`); continue }
    const url = `${config.supabaseUrl}/storage/v1/object/public/files/${key}`
    await q(`update pro_messages set content = (content - 'copyGone') || jsonb_build_object('url', $2::text) where id=$1 and content->'copyGone'->>'why'='filed'`, [r.id, url])
    kept++
  }
  if (left.length) throw Object.assign(new Error(`${left.length} chat file card(s) could not get their own copy back: ${left.slice(0, 3).join(', ')}`), { cards: left.length })
  return { kept, gone }
}

// A chat file card's filed content while its folder is in the trash (lib/fileCards.js openFileCard): for a person who was a member of it
// (the trash's mark keeps them), the blob the filing named, as a private copy (a signed address) → {url, path} | null (not in the trash,
// not theirs, no such content)
export async function filedFromTrash(filed, user) {
  const at = await filedBlobFromTrash(filed, user)
  if (!at) return null
  const pub = await S.publishBlob(at.folder, at.path, at.blob, { private: true })
  return { url: pub.url, path: at.path }
}
// the same content where it is — the trashed folder's git object, for the same people (a download reads it there: lib/fileCards.js
// cardSource) → {folder, repo, blob, path}, or null
export async function filedBlobFromTrash(filed, user) {
  if (!UUID.test(String(filed?.folderId || '')) || !SHA.test(String(filed?.blob || '')) || !user?.id) return null
  const [f] = await q('select * from pro_folders where id=$1 and tenant_id=$2', [filed.folderId, T()])
  if (!isTrashed(f)) return null
  if (!(f.settings.trash.members || []).some((m) => m.principal_type === 'user' && String(m.principal_id) === String(user.id))) return null
  if ((await G.git(f.repo_path, ['cat-file', '-t', filed.blob], { check: false })).trim() !== 'blob') return null
  const p = S.safeRel(filed.path || `file.${path.extname(String(filed.path || '')).slice(1) || 'bin'}`)
  return { folder: f, repo: f.repo_path, blob: filed.blob, path: p }
}

// a trashed folder of this tenant by id, for one of its owners — else 404 (whether it is there is said to its owners only)
export async function trashedFor(id, user) {
  const [f] = UUID.test(String(id || '')) ? await q('select * from pro_folders where id=$1 and tenant_id=$2', [id, T()]) : []
  if (!f || !isTrashed(f) || !ownerOf(f, user)) throw err(404, L('휴지통에서 그 지식을 찾지 못했어요.', "That knowledge isn't in your trash."))
  return f
}

// what the trash shows of a folder (variations: other people's still in progress — they go with it for good)
async function trashedView(f, now, days) {
  const t = f.settings.trash
  const by = (await people([t.by]).catch(() => new Map())).get(String(t.by))
  const users = (t.members || []).filter((m) => m.principal_type === 'user')
  const [v] = await q(`select count(*)::int as n from pro_folder_variations where folder_id=$1 and status in ('open','ready','conflicted')
                         and not (holder_type='user' and holder_id=$2)`, [f.id, String(t.by)]).catch(() => [{ n: 0 }])
  return { id: f.id, slug: f.slug, name: f.name, description: f.description || '', kind: f.kind, linked: f.kind === 'linked', champion: !!f.settings?.champion,
    at: t.at, by: { id: t.by, name: by?.name || t.name || '' }, members: users.length, files: Number(f.index_state?.files) || 0, variations: v?.n || 0,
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
// A folder a purge is clearing now (settings.trash.purging, fresher than PURGING_MS) is not brought back; its repository must be there — a
// tombstone of it (a purge that stopped after the move) goes back first; neither: refused rather than an empty folder.
export async function restoreFolder(id, user) {
  const f0 = await trashedFor(id, user)
  if (purgingNow(f0)) throw purgingRefusal()
  await repositoryBack(f0)
  const out = await tx(async (tq) => {
    const [f] = await tq('select * from pro_folders where id=$1 and tenant_id=$2 for update', [f0.id, T()])
    if (!f || !isTrashed(f) || !ownerOf(f, user)) throw err(404, L('휴지통에서 그 지식을 찾지 못했어요.', "That knowledge isn't in your trash."))
    if (purgingNow(f)) throw purgingRefusal()
    if (f.kind === 'linked') {
      const [other] = await tq(`select name from pro_folders f where tenant_id=$1 and repo_path=$2 and id<>$3 and ${LIVE('f')}`, [T(), f.repo_path, f.id])
      if (other) throw err(409, L(`이 저장소가 「${other.name}」 지식으로 다시 연결돼 있어 되살리지 않았어요.`, `This repository is linked again as "${other.name}", so it was not brought back.`), 'trash_taken')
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

// a purge's mark: {at, token} while it clears the folder's copies (purge); one older than PURGING_MS is a purge that stopped — not one now
export const PURGING_MS = 30 * 60_000
const purgingNow = (f, now = Date.now()) => { const at = Date.parse(f?.settings?.trash?.purging?.at || ''); return Number.isFinite(at) && now - at < PURGING_MS }
const purgingRefusal = () => err(409, L('영구 삭제 중이라 되살릴 수 없어요.', "It is being deleted for good, so it can't be restored."), 'trash_purging')
// the folder's repository in its place before it comes back: there — fine; a tombstone of it (this folder's full id) — moved back; neither
// — refused (a linked folder's repository, which this server only points at, must be there as it is)
async function repositoryBack(f) {
  if (await fs.lstat(f.repo_path).catch(() => null)) return
  const missing = () => err(409, L('이 지식의 저장소를 찾지 못해 되살리지 않았어요.', "This knowledge's repository can't be found, so it was not brought back."), 'trash_repository')
  if (f.kind === 'linked' || !insideRoot(f.repo_path)) throw missing()
  const tombs = (await fs.readdir(tombRoot()).catch(() => [])).map((n) => ({ n, t: tombOf(n) })).filter((x) => x.t?.id === String(f.id).toLowerCase()).sort((a, b) => b.t.at - a.t.at)
  for (const { n } of tombs) {
    try { await deps.rename(path.join(tombRoot(), n), f.repo_path); console.warn(`[folders trash] ${f.tenant_id}/${f.slug}: its repository came back from a tombstone`); return } catch {
      if (await fs.lstat(f.repo_path).catch(() => null)) return // (put back meanwhile — the sweep)
    }
  }
  throw missing()
}

// ---------- for good ----------
// Where a repository goes while it is removed: <folders>/.purging/<slug>--<folder id>--<ms> — a rename (same filesystem) made in the
// purge's transaction before its row goes, so the slug and the directory a new folder would take are free of it at once even when
// removing it fails. Never a slug (slugs are a-z, 0-9 and single -). The time is in the name (a rename keeps a directory's own times) and
// set on it too. A tombstone left behind is looked at by the sweep (dropTombs): its folder's row gone — removed; the row still there (a
// purge that stopped between the move and its commit) — the repository goes back where it was.
export const tombRoot = () => path.join(S.foldersRoot(), '.purging')
const insideRoot = (p) => !!p && path.resolve(p).startsWith(path.resolve(S.foldersRoot()) + path.sep)
export const tombName = (f, at = Date.now()) => `${f.slug}--${f.id}--${at}`
export function tombOf(name) {
  const m = /^(.+)--([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})--(\d{10,})$/i.exec(String(name))
  return m ? { slug: m[1], id: m[2].toLowerCase(), at: Number(m[3]) } : null
}
async function entomb(f) {
  if (f.kind === 'linked' || !insideRoot(f.repo_path)) return null
  if (!(await fs.lstat(f.repo_path).catch(() => null))) return null
  await fs.mkdir(tombRoot(), { recursive: true })
  const now = Date.now()
  const tomb = path.join(tombRoot(), tombName(f, now))
  await deps.rename(f.repo_path, tomb)
  await fs.utimes(tomb, new Date(now), new Date(now)).catch(() => {})
  return tomb
}
// The tombstones a removal left, older than olderThan ms (by the time in their name; one without it, by its own time): its folder's row
// gone → removed; the row still there → back to the folder's place when that is free (else left, and said); never one of another
// tenant's folders (a row of another company: left). Runs under the trash's lock (sweepTrash), so no purge is between its move and its
// commit meanwhile. → {removed, back}
export async function dropTombs({ olderThan = 10 * 60_000 } = {}) {
  let removed = 0, back = 0
  for (const name of await fs.readdir(tombRoot()).catch(() => [])) {
    const p = path.join(tombRoot(), name)
    const st = await fs.lstat(p).catch(() => null)
    if (!st) continue
    const t = tombOf(name)
    if (Date.now() - (t ? t.at : st.mtimeMs) < olderThan) continue
    const [row] = t ? await q('select id, tenant_id, repo_path, kind from pro_folders where id=$1', [t.id]) : []
    if (row) {
      if (row.tenant_id === T() && row.kind !== 'linked' && insideRoot(row.repo_path) && !(await fs.lstat(row.repo_path).catch(() => null))) {
        await deps.rename(p, row.repo_path).then(() => { back++; console.warn(`[folders trash] ${row.tenant_id}/${t.slug}: a removal that did not finish — its repository is back in place`) },
          (e) => console.warn(`[folders trash] tombstone ${name} could not go back: ${String(e.message).slice(0, 80)}`))
      } else console.warn(`[folders trash] tombstone ${name} kept: its folder is still there`)
      continue
    }
    await deps.rm(p, { recursive: true, force: true }).then(() => { removed++ }, (e) => console.warn('[folders trash] tombstone', String(e.message).slice(0, 80)))
  }
  return { removed, back }
}
// One purge or sweep at a time in a company (an advisory lock, as storageCopies.js): a sweep's look at the tombstones never meets a purge
// between its move and its commit. wait: how long to wait for it (0: busy at once — the sweep) → fn's result | {busy: true}
const lockKey = () => `pgpt-lite/folder-trash/${T()}`
async function underLock(fn, { wait = 0 } = {}) {
  const client = await pool.connect()
  try {
    const t0 = Date.now()
    for (;;) {
      if ((await client.query('select pg_try_advisory_lock(hashtext($1)) as ok', [lockKey()])).rows[0]?.ok) break
      if (Date.now() - t0 >= wait) return { busy: true }
      await new Promise((ok) => setTimeout(ok, 250))
    }
    try { return await fn() } finally { await client.query('select pg_advisory_unlock(hashtext($1))', [lockKey()]).catch(() => {}) }
  } finally { client.release() }
}

// What a folder keeps in storage, removed before its row goes (a failure stops the purge — the next one tries again; after PURGE_TRIES
// failed purges what still fails is left and said in the log): the shared copies an opening made and the editors' saved copies (files:
// pgpt-pro/folders/<id>/…), the private copies (lite-private: folders/<tenant>/<id>/…), and — PRO_FOLDERS_TO_MEMENTO=1 — the knowledge
// base's copies of its documents (pgpt-folders/<slug>/…). A copy anything still names is kept where it is: a chat file card a 「내 PC」 run
// or folder_open made (its url, or its private key), a messenger share (pro_shares.object_key), a schedule, a step's output … (the places
// storageCopies.js SCANS reads) — it keeps opening after the folder is gone. → {removed, kept, left}
const BATCH = 100
async function keysUnder(bucket, prefix) {
  return (await q(`select name from storage.objects where bucket_id=$1 and starts_with(name, $2) order by name`, [bucket, prefix])).map((r) => r.name)
}
// which of these keys something names — the whole key (an address holds it, a private card or a share keeps it), as it is or
// percent-encoded, anywhere in a message, a share or a place storageCopies.js SCANS reads → Set of keys. except {thread, paths}: that room's file
// cards of those project-folder paths are not looked at (an archived project's cards of files its Drive copy holds — lib/driveSync.js: they
// open the Drive copy now). Every other message — that room's cards of files deleted before, too — still keeps what it names.
export async function namedKeys(keys, { except = null } = {}) {
  const named = new Set()
  if (!keys.length) return named
  const { SCANS } = await import('../storageCopies.js')
  const tables = new Set((await q(`select table_name as t from information_schema.tables where table_schema='public'`)).map((r) => r.t))
  const columns = new Set((await q(`select table_name || '.' || column_name as c from information_schema.columns where table_schema='public'`)).map((r) => r.c))
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  for (let i = 0; i < keys.length; i += 200) {
    const part = keys.slice(i, i + 200)
    const names = new Map()
    for (const k of part) for (const n of new Set([k, encodeURIComponent(k)])) names.set(n, [...(names.get(n) || []), k])
    const re = [...names.keys()].map(esc).join('|')
    const note = (text) => { for (const [n, ks] of names) if (String(text).includes(n)) ks.forEach((k) => named.add(k)) }
    for (const r of await (except?.thread ? q(`select content::text as t from pro_messages where content::text ~ $1
        and not (thread_id = $2::uuid and kind = 'file' and content->'projectFile'->>'path' = any($3::text[]))`, [re, except.thread, except.paths || []])
      : q(`select content::text as t from pro_messages where content::text ~ $1`, [re]))) note(r.t)
    if (tables.has('pro_shares')) for (const r of await q(`select object_key as t from pro_shares where object_key ~ $1`, [re])) note(r.t)
    for (const [table, column] of SCANS) {
      if (!tables.has(table) || (column && !columns.has(`${table}.${column}`))) continue
      const what = column ? `"${column}"::text` : 'x::text'
      for (const r of await q(`select ${what} as t from "${table}" x where ${what} ~ $1`, [re])) note(r.t)
    }
  }
  return named
}
export async function dropStored(f, { lenient = false, except = null } = {}) {
  let removed = 0, kept = 0, left = 0
  for (const [bucket, prefix] of [['files', `pgpt-pro/folders/${f.id}/`], [PS.BUCKET, `${PS.folderDir({ tenant: f.tenant_id, folderId: f.id })}/`]]) {
    const all = await keysUnder(bucket, prefix)
    const named = await namedKeys(all, { except })
    if (named.size) console.log(`[folders trash] ${f.tenant_id}/${f.slug}: ${named.size} copy(ies) in ${bucket} kept — something still names them`)
    kept += named.size
    const keys = all.filter((k) => !named.has(k))
    for (let i = 0; i < keys.length; i += BATCH) {
      const batch = keys.slice(i, i + BATCH)
      const { error } = (await deps.remove(bucket, batch).catch((e) => ({ error: e }))) || {}
      if (!error) { removed += batch.length; continue }
      if (!lenient) throw new Error(`storage ${bucket}: ${error.message || error}`)
      console.warn(`[folders trash] ${f.tenant_id}/${f.slug}: left ${batch.length} copy(ies) in ${bucket} (${String(error.message || error).slice(0, 80)}): ${batch.slice(0, 5).join(', ')}${batch.length > 5 ? ' …' : ''}`)
      left += batch.length
    }
  }
  if (process.env.PRO_FOLDERS_TO_MEMENTO === '1') {
    const m = await dropMemento(f, { lenient })
    removed += m.removed; left += m.left
  }
  return { removed, kept, left }
}
// the knowledge base's copies (memento: DELETE /knowledge/files for each, as the company's owner — the uploads were the server's). Memento
// down or failing (5xx, no answer): the purge waits — lenient: left and said; a copy it refuses (4xx) is left and logged.
async function dropMemento(f, { lenient = false } = {}) {
  const rows = await q(`select source_ref from knowledge_files where tenant_id=$1 and source_type='upload' and (folder_path=$2 or starts_with(folder_path, $2 || '/'))`,
    [f.tenant_id, `pgpt-folders/${f.slug}`]).catch((e) => { if (e.code === '42P01') return []; throw e })
  if (!rows.length) return { removed: 0, left: 0 }
  const [t] = await q('select owner::text as owner from tenants where id=$1', [f.tenant_id]).catch(() => [])
  const base = process.env.PRO_MEMENTO_URL || 'http://127.0.0.1:8005'
  let removed = 0, left = 0
  for (const r of rows) {
    const u = new URL('/knowledge/files', base)
    for (const [k, v] of Object.entries({ tenant_id: f.tenant_id, source_type: 'upload', source_ref: r.source_ref, ...(t?.owner ? { requester_uid: t.owner } : {}) })) u.searchParams.set(k, v)
    const res = await deps.fetch(u, { method: 'DELETE', signal: AbortSignal.timeout(30_000) }).catch((e) => ({ status: 599, ok: false, why: e.message }))
    if (res.ok) { removed++; continue }
    if (res.status >= 500 && !lenient) throw new Error(`memento ${res.status}`)
    console.warn(`[folders trash] ${f.tenant_id}/${f.slug}: memento kept ${r.source_ref} (${res.status})`)
    left++
  }
  return { removed, left }
}

// Removed for good, in three steps, none of them a long transaction:
//   1. under the folder's row lock, briefly: still in the trash and due? — then marked settings.trash.purging = {at, token} (a restore
//      refuses it from then on: 「영구 삭제 중이라 되살릴 수 없어요」; a restore that came first leaves nothing marked, and the purge does nothing)
//   2. with no lock held: the chat file cards filed into it get their own copy back (keepFiledCards — never relaxed: one that cannot
//      waits for the next try), its own copies in storage go (dropStored — what something still names stays; relaxed after PURGE_TRIES
//      failed sweeps: what still fails is left and said)
//   3. under the row lock, briefly: still marked by this purge — its repository moves to a tombstone and its row goes (members, variations,
//      the index, references to it — those show 「찾을 수 없음」); then a panel app's table and the tombstone, what its variations left, its
//      merge worktrees. A linked folder's repository, which this server only pointed at, is never touched.
// A step that fails clears the mark (the row stays, the repository goes back in place); a sweep's failure counts one try (settings.trash.
// tries — never a 「지금 영구 삭제」 click's). cutoff: only when it went to the trash at or before that time (the sweep). sweep: this is the
// sweep's try. Call it under the trash's lock (purgeNow · sweepTrash). → {id, slug, name, kind, left} | null
export const PURGE_TRIES = 3
export async function purge(id, { cutoff = null, sweep = false } = {}) {
  const still = (f) => f && isTrashed(f) && !(cutoff && new Date(f.settings.trash.at).getTime() > cutoff)
  const token = crypto.randomUUID()
  const marked = await tx(async (tq) => {
    const [f] = await tq('select * from pro_folders where id=$1 for update', [id])
    if (!still(f)) return null
    const [row] = await tq(`update pro_folders set settings = jsonb_set(settings, '{trash,purging}', $2::jsonb) where id=$1 returning *`, [f.id, JSON.stringify({ at: new Date().toISOString(), token })])
    return row
  })
  if (!marked) return null
  const unmark = () => q(`update pro_folders set settings = settings #- '{trash,purging}' where id=$1 and settings->'trash'->'purging'->>'token'=$2`, [id, token]).catch(() => {})
  let stored
  try {
    // (its repository in its place first — a tombstone of it, left by a purge that stopped after its move, comes back; none: not now —
    // what its cards still need may be in it, and nothing proves it is gone)
    await repositoryBack(marked).catch((e) => {
      if (e.code !== 'trash_repository') throw e
      throw err(409, L('이 지식의 저장소를 찾지 못해 영구 삭제하지 않았어요 — 지식은 휴지통에 그대로예요.', "This knowledge's repository can't be found, so it was not deleted for good — it is still in the trash."), 'trash_repository')
    })
    await keepFiledCards(marked)
    stored = await dropStored(marked, { lenient: (Number(marked.settings.trash.tries) || 0) >= PURGE_TRIES })
  } catch (e) {
    await unmark()
    if (sweep) await q(`update pro_folders set settings = jsonb_set(settings, '{trash,tries}', to_jsonb(coalesce((settings->'trash'->>'tries')::int, 0) + 1)) where id=$1 and settings ? 'trash'`, [id]).catch(() => {})
    throw e
  }
  // (its panel apps, read first — a table that is not there must not end the transaction below)
  const apps = await q(`select * from pro_panel_apps where folder_id=$1`, [id]).catch(() => [])
  let tomb = null, from = null
  let gone
  try {
    gone = await tx(async (tq) => {
      const [f] = await tq('select * from pro_folders where id=$1 for update', [id])
      if (!isTrashed(f) || f.settings.trash.purging?.token !== token) return null
      const vids = (await tq('select id::text as id from pro_folder_variations where folder_id=$1', [f.id])).map((r) => r.id)
      from = f.repo_path
      tomb = await entomb(f)
      await tq('delete from pro_folders where id=$1', [f.id])
      return { f, vids }
    })
  } catch (e) {
    // (the row stayed: its repository goes back where it was)
    if (tomb) await fs.rename(tomb, from).catch((e2) => console.warn('[folders trash] tombstone back', e2.message))
    await unmark()
    throw e
  }
  if (!gone) { await unmark(); return null }
  const { f, vids } = gone
  const left = stored?.left || 0
  // (a panel app whose rows were in a table of their own: that table goes too — panelApps/db.js)
  for (const a of apps.filter((x) => x.tier === 'db')) {
    await (await import('../panelApps/db.js')).dropTable(a).catch((e) => console.warn('[folders trash] panel table', String(e.message).slice(0, 80)))
  }
  if (tomb) await deps.rm(tomb, { recursive: true, force: true }).catch((e) => console.warn(`[folders trash] tombstone left for the next sweep (${path.basename(tomb)}): ${String(e.message).slice(0, 80)}`))
  const integrate = path.join(S.foldersRoot(), '.integrate', f.slug)
  if (insideRoot(integrate)) await deps.rm(integrate, { recursive: true, force: true }).catch(() => {})
  for (const v of vids) {
    const kept = path.join(S.keptRootOf(), v)
    if (insideRoot(kept)) await deps.rm(kept, { recursive: true, force: true }).catch(() => {})
  }
  console.log(`[folders trash] ${f.tenant_id}/${f.slug}: removed for good${f.kind === 'linked' ? ' (the link only — the repository stays)' : ''}${left ? ` — ${left} of its own storage copies could not be cleared and were left (see above)` : ''}`)
  return { id: f.id, slug: f.slug, name: f.name, kind: f.kind, left }
}
// 「지금 영구 삭제」 — an owner, now (confirm: the folder's id again — the page asks first), under the trash's lock (a sweep running: it
// waits a few seconds, else says so). A step that failed is said; the folder stays.
export async function purgeNow(id, user, confirm, { wait = 5000 } = {}) {
  const f = await trashedFor(id, user)
  if (String(confirm || '') !== String(f.id)) throw err(400, L('영구 삭제는 확인한 뒤에만 해요.', 'Deleting for good needs a confirmation.'))
  const out = await underLock(async () => {
    try { return { gone: await purge(f.id) } } catch (e) {
      if (e.status) throw e
      console.warn('[folders trash] purge', String(e.message).slice(0, 160))
      // (a chat file card whose only source is this folder could not get its own copy: the folder waits for it, never goes without it)
      if (e.cards) throw err(503, L('채팅 파일 카드의 사본을 먼저 저장해야 하는데 저장소가 받지 않아 지우지 않았어요 — 지식은 휴지통에 그대로예요. 잠시 뒤 다시 해 주세요.', "A chat file card's own copy has to be saved first and storage did not take it, so the knowledge was not deleted — it is still in the trash. Please try again in a moment."), 'trash_cards')
      throw err(503, L('저장소의 사본을 정리하지 못해 지우지 않았어요 — 지식은 휴지통에 그대로예요. 잠시 뒤 다시 해 주세요.', "The knowledge's copies in storage couldn't be cleared, so it was not deleted — it is still in the trash. Please try again in a moment."))
    }
  }, { wait })
  if (out.busy) throw err(409, L('휴지통을 정리하는 중이에요 — 잠시 뒤 다시 해 주세요.', 'The trash is being cleared right now — please try again in a moment.'), 'trash_busy')
  return out.gone
}

// The sweep: tombstones an earlier removal left, then this tenant's folders past their days in the trash go for good — one server at a
// time (the trash's lock per tenant), at most MAX_PER_RUN a run. now · days: an injected clock and time (tests). → {busy} | {count, removed}
export const MAX_PER_RUN = 200
export async function sweepTrash({ now = Date.now(), days = TRASH().days } = {}) {
  if (!(days > 0)) return { count: 0, removed: [] }
  const out = await underLock(async () => {
    await dropTombs()
    const cutoff = now - days * DAY
    const rows = await q(`select id from pro_folders where tenant_id=$1 and settings ? 'trash' and (settings->'trash'->>'at')::timestamptz <= $2
                          order by settings->'trash'->>'at' limit $3`, [T(), new Date(cutoff).toISOString(), MAX_PER_RUN])
    const removed = []
    for (const r of rows) {
      try { const x = await purge(r.id, { cutoff, sweep: true }); if (x) removed.push(x) } catch (e) { console.warn('[folders trash] sweep — tried again next time:', String(e.message).slice(0, 160)) }
    }
    return { count: removed.length, removed }
  })
  return out.busy ? { busy: true, count: 0, removed: [] } : out
}

// a trashed folder's files, read only, for its owner: the list (main), one file's bytes, and a private copy to open in the editors
export async function trashedTree(id, user) {
  const f = await trashedFor(id, user)
  const files = await G.lsTree(f.repo_path, f.default_branch)
  return { folder: await trashedView(f, Date.now(), TRASH().days), files: files.filter((x) => x.path !== '.gitattributes' || S.ownAttributes(f)).map((x) => ({ path: x.path, size: x.size, sha: x.sha })) }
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

// the identity this server commits its trash and restore commits as (the person stays the author): only its commits' trailers count
// (a push may not bring a commit in its name — pushCheck.js)
export const TRASH_COMMITTER = { name: 'Process GPT Lite', email: TRASH_COMMITTER_EMAIL }
const AS_TRASH = { GIT_COMMITTER_NAME: TRASH_COMMITTER.name, GIT_COMMITTER_EMAIL: TRASH_COMMITTER.email }
const TR = { path: 'Trash-Path', kind: 'Trash-Kind', from: 'Restored-From', to: 'Restored-Path' }
// the trailer block: the last paragraph of the message, every line of it 「Key: value」 (anything else there — no trailers at all)
export function trailersOf(body) {
  const blocks = String(body || '').replace(/\s+$/, '').split(/\n[ \t]*\n/)
  if (blocks.length < 2) return {}
  const out = {}
  for (const line of blocks[blocks.length - 1].split('\n')) {
    const m = /^([A-Za-z][A-Za-z0-9-]*): (.*)$/.exec(line)
    if (!m) return {}
    if (!(m[1] in out)) out[m[1]] = m[2].trim()
  }
  return out
}
const unquote = (s) => { try { const v = JSON.parse(String(s)); return typeof v === 'string' ? v : null } catch { return null } }
// a path as the subject shows it: one line (control characters as 「?」) — the path itself is in its trailer, as a JSON string
const shown = (p) => String(p).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, '?')
const literal = (p) => `:(literal)${p}`
const typeAt = async (repo, rev, p) => (await G.git(repo, ['cat-file', '-t', `${rev}:${p}`], { check: false })).trim()
const parentsOf = (p) => { const out = []; for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) out.push(p.slice(0, i)); return out }

// One commit of main that removes a file or a folder inside it (editors and up — the route checks), marked so the trash can find it.
// Refused: a linked folder's files, the folder's .gitattributes, a reference slot or a folder holding one, a path that is not there.
// → {commit, path, kind, files}
export async function trashPath(folder, user, rel) {
  if (folder.kind === 'linked') throw err(400, L('연결형 지식의 파일은 지울 수 없어요.', "Files of a linked knowledge can't be deleted."))
  // (a skill's main is what runs read: only those who may merge it remove a file of it — openspec/changes/knowledge-types 결정 6)
  await (await import('./skills.js')).assertMainWrite(folder, user)
  const p = S.safeRel(String(rel ?? '').replace(/\/+$/, ''))
  if (p === '.gitattributes') throw err(400, L('.gitattributes 는 지우지 않아요 — 지식의 속성은 서버가 정해요.', "The .gitattributes isn't deleted — the server keeps the knowledge's attributes."))
  try { await REFS.assertWritable(folder, p) } catch (e) {
    const holds = (await REFS.rowsOf(folder.id).catch(() => [])).some((r) => nfc(r.slot).startsWith(`${nfc(p)}/`))
    if (holds) throw err(409, L('이 지식 안에 참조 자리가 있어요 — 참조를 먼저 뺀 뒤에 지워 주세요.', 'A reference slot is inside this knowledge — remove the reference first.'), 'ref_inside')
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
    const message = `${L(`휴지통으로: ${shown(p)}${what}`, `To the trash: ${shown(p)}${what}`)}\n\n${TR.path}: ${JSON.stringify(p)}\n${TR.kind}: ${kind}`
    // (only this removal goes into the commit: the index starts from main's last commit)
    await deps.git(repo, ['reset', '-q'], { check: false })
    try {
      await deps.git(repo, ['rm', '-r', '-q', '-f', '--', literal(p)])
      await deps.git(repo, [...G.who(user.name, user.email), 'commit', '-q', '-m', message], { env: AS_TRASH })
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

// main's trash and restore commits by the trash identity (within `since` when given) → {items: [{id, parent, path, kind, by, email, at}],
// restored: Map(sha → {sha, to, at, by})}
async function trashLog(folder, { since = null, limit = 2000 } = {}) {
  const out = await G.git(folder.repo_path, ['log', folder.default_branch, `-n${limit}`, ...(since ? [`--since=${since}`] : []),
    `--grep=^${TR.path}: `, `--grep=^${TR.from}: `, '--format=%x1e%H%x00%P%x00%an%x00%ae%x00%cI%x00%ce%x00%B'], { check: false })
  const items = [], restored = new Map()
  for (const rec of out.split('\x1e')) {
    if (!rec.trim()) continue
    const [sha, parents, an, ae, at, ce, body] = rec.split('\0')
    if (ce !== TRASH_COMMITTER.email) continue
    const tr = trailersOf(body)
    const from = tr[TR.from]
    if (from && SHA.test(from)) restored.set(from, { sha, to: unquote(tr[TR.to]), at, by: an })
    const p = unquote(tr[TR.path])
    const kind = tr[TR.kind]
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

// one item of the folder's trash, checked: a trash commit of the trash identity on main, within the days, not restored, its path there before it
async function itemOf(folder, sha, { now = Date.now() } = {}) {
  const none = () => err(404, L('휴지통에서 그 항목을 찾지 못했어요.', "That item isn't in the trash."))
  if (!SHA.test(String(sha || ''))) throw none()
  const repo = folder.repo_path
  // (a commit main holds — never one only a variation or a workspace has)
  const heads = (await G.git(repo, ['for-each-ref', '--format=%(refname)', '--contains', String(sha), 'refs/heads/'], { check: false })).split('\n').map((x) => x.trim())
  if (!heads.includes(`refs/heads/${folder.default_branch}`)) throw none()
  const [parents, at, an, ce, body] = (await G.git(repo, ['log', '-1', '--format=%P%x00%cI%x00%an%x00%ce%x00%B', String(sha)], { check: false })).split('\0')
  if (ce !== TRASH_COMMITTER.email) throw none()
  const tr = trailersOf(body)
  const p = unquote(tr[TR.path])
  const kind = tr[TR.kind]
  const parent = String(parents || '').split(' ')[0]
  if (!p || !SHA.test(parent) || !['file', 'dir'].includes(kind)) throw none()
  const { days } = TRASH()
  if (expired(at, now, days)) throw err(410, L('휴지통에 둔 날이 지나 목록에서 빠졌어요 — 지식 이력에는 남아 있어요.', 'It has been in the trash past its days and left the list — the knowledge\'s history still has it.'))
  // (restored already: a restore commit of the trash identity naming it)
  const backs = (await G.git(repo, ['log', folder.default_branch, '--format=%x1e%ce%x00%B', `--grep=^${TR.from}: ${sha}$`], { check: false })).split('\x1e').filter((x) => x.trim())
  if (backs.some((rec) => { const [c, b] = rec.split('\0'); return c === TRASH_COMMITTER.email && trailersOf(b)[TR.from] === String(sha) })) throw err(409, L('이미 되살렸어요.', 'It has been restored already.'), 'restored')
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

// a place for what comes back: its own when nothing is there now (in main, on the disk — at it or where one of its folders would be —,
// under a slot, in another case, or a file in main where one of its folders would be), else beside it — 「a (되살림).md」, 「a (되살림 2).md」 —
// or at the top when even its folder is taken by a file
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
    for (const d of parentsOf(t)) {
      if ((await typeAt(repo, folder.default_branch, d)) === 'blob') return false
      const st = await fs.lstat(path.join(repo, d)).catch(() => null)
      if (st && !st.isDirectory()) return false
    }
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
// what a restore wrote on the disk taken away again (it was free before: placeFor), and the folders it made that are empty again
async function unwrite(repo, to) {
  await fs.rm(path.join(repo, to), { recursive: true, force: true }).catch(() => {})
  for (let d = path.posix.dirname(to); d && d !== '.'; d = path.posix.dirname(d)) {
    if (!(await fs.rmdir(path.join(repo, d)).then(() => true, () => false))) break
  }
}

// 「되살리기」: what the trash commit removed comes back as a new commit of main — at its place, or beside it when that is taken. The files
// go into the index and onto the disk first, the commit last; when a step fails the index and the disk are as they were (nothing half done).
// → {commit, path (where it was), to (where it is now), beside, kind, files}
export async function restoreItem(folder, user, sha) {
  if (folder.kind === 'linked') throw err(400, L('연결형 지식에는 되살리지 않아요.', "Nothing is restored into a linked knowledge."))
  await (await import('./skills.js')).assertMainWrite(folder, user)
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
    const message = `${moved ? L(`되살리기: ${shown(it.path)} → ${shown(to)}`, `Restore: ${shown(it.path)} → ${shown(to)}`) : L(`되살리기: ${shown(it.path)}`, `Restore: ${shown(it.path)}`)}\n\n${TR.from}: ${it.id}\n${TR.to}: ${JSON.stringify(to)}`
    const head = await G.head(repo)
    await deps.git(repo, ['reset', '-q'], { check: false })
    try {
      // (each file as git kept it — its mode and content, straight into the index —, onto the disk from the index, then the commit)
      await deps.git(repo, ['update-index', '-z', '--add', '--index-info'], { input: entries.map((e) => `${e.mode} ${e.obj}\t${e.path}`).join('\0') + '\0' })
      await deps.git(repo, ['checkout', '-q', '--', literal(to)])
      await deps.git(repo, [...G.who(user.name, user.email), 'commit', '-q', '-m', message], { env: AS_TRASH })
    } catch (e) {
      // (main where it was — a commit made after all is taken back —, the index as main's, and nothing of it left on the disk)
      if (head && (await G.head(repo)) !== head) await G.git(repo, ['reset', '-q', '--soft', head], { check: false })
      await G.git(repo, ['reset', '-q'], { check: false })
      await unwrite(repo, to)
      throw e
    }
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

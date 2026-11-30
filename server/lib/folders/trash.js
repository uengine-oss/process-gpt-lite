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
  if (!folder) return L('폴더를 찾지 못했어요.', "I couldn't find that folder.")
  if (role !== 'owner') return L('폴더는 소유자만 지울 수 있어요.', 'Only an owner of the folder can delete it.')
  if (folder.kind === 'skill') return L('스킬 폴더는 여기서 지우지 않아요 — 스킬은 스킬 화면에서 관리해요.', "A skill's folder isn't deleted here — skills are managed on their own screen.")
  if (folder.settings?.local_chat) return L('채팅의 「내 PC」 에이전트가 일하는 내 폴더라 지우지 않아요.', 'This is your own folder the "My PC" agents of the chat work in, so it is not deleted.')
  const insts = (folder.settings?.work?.instances || []).map(String)
  if (insts.length) {
    // (when the process's state cannot be read, the folder is not let go: it may still be working in it)
    const [r] = await q(`select count(*)::int as n from bpm_proc_inst where proc_inst_id = any($1) and status::text in ('RUNNING', 'NEW') and not coalesce(is_deleted, false)`, [insts]).catch(() => [null])
    if (!r) return L('이 작업 폴더의 업무가 끝났는지 확인하지 못했어요 — 잠시 뒤 다시 해 주세요.', "Couldn't check whether this work folder's process is done — please try again in a moment.")
    if (r.n) return L('진행 중인 업무의 작업 폴더예요 — 업무가 끝난 뒤에 지울 수 있어요.', 'This is the work folder of a process still under way — it can be deleted once the work is done.')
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
  if (c?.n) out.push(L(`채팅에서 이 폴더로 정리한 파일 카드 ${c.n}개는 카드의 사본을 되살려 두어 그대로 열려요.`, `${c.n} chat file card(s) filed into this folder get their own copy back, so they keep opening.`))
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
    if (!f || isTrashed(f)) throw err(404, L('폴더를 찾지 못했어요.', "I couldn't find that folder."))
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
// a new one there when the old address is not the owner's), from the blob the filing named; the card's address again, copyGone gone. A
// blob the folder no longer has: the card says it is gone (copyGone why 'folder-gone'). A storage failure throws — a purge waits for it.
// → {kept, gone}
export async function keepFiledCards(folder) {
  const rows = await q(`select m.id, m.content, t.user_id::text as owner from pro_messages m join pro_threads t on t.id=m.thread_id
                        where m.kind='file' and m.content->'copyGone'->>'why'='filed' and m.content->'filing'->'filed'->>'folderId'=$1`, [String(folder.id)])
  if (!rows.length) return { kept: 0, gone: 0 }
  const { ownKey } = await import('../storageCopies.js')
  let kept = 0, gone = 0
  for (const r of rows) {
    const filed = r.content?.filing?.filed || {}
    const name = String(r.content?.name || filed.path || 'file')
    const ext = (path.extname(name).slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || path.extname(String(filed.path || '')).slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin')
    const buf = SHA.test(String(filed.blob || '')) ? await deps.git(folder.repo_path, ['cat-file', 'blob', filed.blob], { buffer: true, check: false }).catch(() => null) : null
    if (!buf?.length) {
      await q(`update pro_messages set content = jsonb_set(content, '{copyGone,why}', '"folder-gone"'::jsonb) where id=$1 and content->'copyGone'->>'why'='filed'`, [r.id])
      gone++
      continue
    }
    const key = ownKey(filed.url, r.owner) || `pgpt-pro/${r.owner}/att/${crypto.randomUUID()}.${ext}`
    const { error } = (await deps.upload('files', key, buf, S.MIME[ext] || r.content?.type || 'application/octet-stream')) || {}
    if (error) throw new Error(`storage: ${error.message || error}`)
    const url = `${config.supabaseUrl}/storage/v1/object/public/files/${key}`
    await q(`update pro_messages set content = (content - 'copyGone') || jsonb_build_object('url', $2::text) where id=$1 and content->'copyGone'->>'why'='filed'`, [r.id, url])
    kept++
  }
  return { kept, gone }
}

// a trashed folder of this tenant by id, for one of its owners — else 404 (whether it is there is said to its owners only)
export async function trashedFor(id, user) {
  const [f] = UUID.test(String(id || '')) ? await q('select * from pro_folders where id=$1 and tenant_id=$2', [id, T()]) : []
  if (!f || !isTrashed(f) || !ownerOf(f, user)) throw err(404, L('휴지통에서 그 폴더를 찾지 못했어요.', "That folder isn't in your trash."))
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

// ---------- for good ----------
// Where a repository goes while it is removed: <folders>/.purging/<slug>-<id>-<time> — a rename (same filesystem) made before its row goes,
// so the slug and the directory a new folder would take are free of it at once even when removing it fails (then a later sweep removes
// the tombstone: dropTombs). Never a slug: slugs are a-z, 0-9 and - only.
export const tombRoot = () => path.join(S.foldersRoot(), '.purging')
const insideRoot = (p) => !!p && path.resolve(p).startsWith(path.resolve(S.foldersRoot()) + path.sep)
async function entomb(f) {
  if (f.kind === 'linked' || !insideRoot(f.repo_path)) return null
  if (!(await fs.lstat(f.repo_path).catch(() => null))) return null
  await fs.mkdir(tombRoot(), { recursive: true })
  const tomb = path.join(tombRoot(), `${f.slug}-${String(f.id).slice(0, 8)}-${Date.now().toString(36)}`)
  await deps.rename(f.repo_path, tomb)
  return tomb
}
// tombstones a removal left (older than olderThan ms — a purge of another server may be making one now) → how many went
export async function dropTombs({ olderThan = 10 * 60_000 } = {}) {
  let n = 0
  for (const name of await fs.readdir(tombRoot()).catch(() => [])) {
    const p = path.join(tombRoot(), name)
    const st = await fs.lstat(p).catch(() => null)
    if (!st || Date.now() - st.mtimeMs < olderThan) continue
    await deps.rm(p, { recursive: true, force: true }).then(() => { n++ }, (e) => console.warn('[folders trash] tombstone', String(e.message).slice(0, 80)))
  }
  return n
}

// What a folder keeps in storage, removed before its row goes (a failure stops the purge — the next sweep tries again; nothing is lost):
// the shared copies an opening made and the editors' saved copies (files: pgpt-pro/folders/<id>/…), the private copies (lite-private:
// folders/<tenant>/<id>/…), and — PRO_FOLDERS_TO_MEMENTO=1 — the knowledge base's copies of its documents (pgpt-folders/<slug>/…)
const BATCH = 100
async function keysUnder(bucket, prefix) {
  return (await q(`select name from storage.objects where bucket_id=$1 and starts_with(name, $2) order by name`, [bucket, prefix])).map((r) => r.name)
}
export async function dropStored(f) {
  let n = 0
  for (const [bucket, prefix] of [['files', `pgpt-pro/folders/${f.id}/`], [PS.BUCKET, `${PS.folderDir({ tenant: f.tenant_id, folderId: f.id })}/`]]) {
    const keys = await keysUnder(bucket, prefix)
    for (let i = 0; i < keys.length; i += BATCH) {
      const { error } = (await deps.remove(bucket, keys.slice(i, i + BATCH))) || {}
      if (error) throw new Error(`storage ${bucket}: ${error.message || error}`)
      n += Math.min(BATCH, keys.length - i)
    }
  }
  if (process.env.PRO_FOLDERS_TO_MEMENTO === '1') n += await dropMemento(f)
  return n
}
// the knowledge base's copies (memento: DELETE /knowledge/files for each, as the company's owner — the uploads were the server's). Memento
// down or failing (5xx): the purge waits; a copy it refuses (4xx) is left and logged — it is never asked for again.
async function dropMemento(f) {
  const rows = await q(`select source_ref from knowledge_files where tenant_id=$1 and source_type='upload' and (folder_path=$2 or starts_with(folder_path, $2 || '/'))`,
    [f.tenant_id, `pgpt-folders/${f.slug}`]).catch((e) => { if (e.code === '42P01') return []; throw e })
  if (!rows.length) return 0
  const [t] = await q('select owner::text as owner from tenants where id=$1', [f.tenant_id]).catch(() => [])
  const base = process.env.PRO_MEMENTO_URL || 'http://127.0.0.1:8005'
  let n = 0
  for (const r of rows) {
    const u = new URL('/knowledge/files', base)
    for (const [k, v] of Object.entries({ tenant_id: f.tenant_id, source_type: 'upload', source_ref: r.source_ref, ...(t?.owner ? { requester_uid: t.owner } : {}) })) u.searchParams.set(k, v)
    const res = await deps.fetch(u, { method: 'DELETE', signal: AbortSignal.timeout(30_000) })
    if (res.status >= 500) throw new Error(`memento ${res.status}`)
    if (!res.ok) console.warn(`[folders trash] memento kept ${r.source_ref} (${res.status})`)
    else n++
  }
  return n
}

// Removed for good, in this order — each step safe to do again when a later one fails (the row stays until the end, so the next sweep
// picks it up): the chat file cards filed into it get their own copy back (keepFiledCards), its copies in storage go (dropStored), then in
// one transaction its repository moves to a tombstone and its row goes (members, variations, the index, references to it — those show
// 「찾을 수 없음」); then a panel app's table and the tombstone, what its variations left, its merge worktrees. A linked folder's repository,
// which this server only pointed at, is never touched. cutoff: only when it went to the trash at or before that time (the sweep — a restore
// or a second sweep meanwhile leaves it). → {id, slug, name, kind} | null
export async function purge(id, { cutoff = null } = {}) {
  const [f0] = await q('select * from pro_folders where id=$1', [id])
  const still = (f) => f && isTrashed(f) && !(cutoff && new Date(f.settings.trash.at).getTime() > cutoff)
  if (!still(f0)) return null
  await keepFiledCards(f0)
  await dropStored(f0)
  // (its panel apps, read first — a table that is not there must not end the transaction below)
  const apps = await q(`select * from pro_panel_apps where folder_id=$1`, [id]).catch(() => [])
  let tomb = null
  let gone
  try {
    gone = await tx(async (tq) => {
      const [f] = await tq('select * from pro_folders where id=$1 for update', [id])
      if (!still(f)) return null
      const vids = (await tq('select id::text as id from pro_folder_variations where folder_id=$1', [f.id])).map((r) => r.id)
      tomb = await entomb(f)
      await tq('delete from pro_folders where id=$1', [f.id])
      return { f, vids }
    })
  } catch (e) {
    // (the row stayed: its repository goes back where it was)
    if (tomb) await fs.rename(tomb, f0.repo_path).catch((e2) => console.warn('[folders trash] tombstone back', e2.message))
    throw e
  }
  if (!gone) return null
  const { f, vids } = gone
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
  console.log(`[folders trash] ${f.tenant_id}/${f.slug}: removed for good${f.kind === 'linked' ? ' (the link only — the repository stays)' : ''}`)
  return { id: f.id, slug: f.slug, name: f.name, kind: f.kind }
}
// 「지금 영구 삭제」 — an owner, now (confirm: the folder's id again — the page asks first). A step that failed is said; the folder stays.
export async function purgeNow(id, user, confirm) {
  const f = await trashedFor(id, user)
  if (String(confirm || '') !== String(f.id)) throw err(400, L('영구 삭제는 확인한 뒤에만 해요.', 'Deleting for good needs a confirmation.'))
  try { return await purge(f.id) } catch (e) {
    if (e.status) throw e
    console.warn('[folders trash] purge', String(e.message).slice(0, 160))
    throw err(503, L('저장소의 사본을 정리하지 못해 지우지 않았어요 — 폴더는 휴지통에 그대로예요. 잠시 뒤 다시 해 주세요.', "The folder's copies in storage couldn't be cleared, so it was not deleted — it is still in the trash. Please try again in a moment."))
  }
}

// The sweep: this tenant's folders past their days in the trash go for good — one server at a time (an advisory lock per tenant, as
// storageCopies.js), at most MAX_PER_RUN a run; tombstones an earlier removal left go too. now · days: an injected clock and time (tests).
// → {busy} | {count, removed}
export const MAX_PER_RUN = 200
export async function sweepTrash({ now = Date.now(), days = TRASH().days } = {}) {
  if (!(days > 0)) return { count: 0, removed: [] }
  const lock = `pgpt-lite/folder-trash/${T()}`
  const client = await pool.connect()
  try {
    const got = (await client.query('select pg_try_advisory_lock(hashtext($1)) as ok', [lock])).rows[0]?.ok
    if (!got) return { busy: true, count: 0, removed: [] }
    try {
      await dropTombs()
      const cutoff = now - days * DAY
      const rows = await q(`select id from pro_folders where tenant_id=$1 and settings ? 'trash' and (settings->'trash'->>'at')::timestamptz <= $2
                            order by settings->'trash'->>'at' limit $3`, [T(), new Date(cutoff).toISOString(), MAX_PER_RUN])
      const removed = []
      for (const r of rows) {
        try { const x = await purge(r.id, { cutoff }); if (x) removed.push(x) } catch (e) { console.warn('[folders trash] sweep — tried again next time:', String(e.message).slice(0, 120)) }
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

// the identity this server commits its trash and restore commits as (the person stays the author): only its commits' trailers count
export const TRASH_COMMITTER = { name: 'Process GPT Lite', email: 'folder-trash@pgpt-lite.local' }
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
  if (expired(at, now, days)) throw err(410, L('휴지통에 둔 날이 지나 목록에서 빠졌어요 — 폴더 이력에는 남아 있어요.', 'It has been in the trash past its days and left the list — the folder\'s history still has it.'))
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

// 프로젝트 산출물 구글 드라이브 동기화 · 끝난 프로젝트 아카이브 (2026-12-10 채팅 요청 — spec openspec/changes/artifacts-drive-sync specs/
// project-drive-sync, ADR design.md; 사용자 결정 2026-12-10: 켠 사람의 내 드라이브 · 한 방향 · 켤 때 한 번 허락 → 저절로 아카이브 · 60분).
//
// What it is: a project's own folder (folders/projectFolder.js — settings.project) mirrored, one way, into a new folder of the owner's own Google
// Drive, made and changed with the owner's own connection (drive.file: Lite changes only what it made; reads also use drive.readonly). A
// project that stays unchanged long enough is archived: its copy on Drive checked file by file (size · MD5) first, then that copy is the
// original, and after a grace period the server's copy goes. A message, a fork or a scheduled run in an archived room restores it first.
//   - who: only the project's owner turns it on or off, allows archiving, overwrites, archives or restores by the button; the project's people
//     see it, press 「지금 동기화」 and open archived files. Everything with the registrant's (by_user) connection, read from their vault each
//     time — never kept in a row, a log or an answer.
//   - where the state is: pro_drive_syncs (one row a project — also the worker's queue) and pro_drive_sync_files (one row a file on Drive).
//     The worker (lib/driveSyncWorker.js) claims rows with a lease (for update skip locked) — one server per project at a time — under per-server
//     and per-company caps. The folders' repositories are on this server's disk: today one server does the work (design 결정 5).
//   - the agent takes no part: no tool, no words read. A project's turn only asks beforeTurn whether its room is archived.
// Pure helpers first (server/test/driveSync.test.js), then the database, git and Drive.
import os from 'node:os'
import crypto from 'node:crypto'
import path from 'node:path'
import { config } from '../config.js'
import { q, pool } from './supa.js'
import { L } from './lang.js'

const T = () => config.tenantId
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY = 86_400_000
const fail = (status, message, code, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...extra })
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// ---------- the vocabulary (the SQL's checks are these — server/test/driveSync.test.js compares them with sql/083_drive_sync.sql) ----------
export const STATES = ['on', 'stopped', 'archived']
export const FILE_KINDS = ['file', 'dir']
export const ORIGINS = ['lite', 'drive']
export const FILE_STATES = ['ok', 'drive_changed', 'too_big', 'failed']
// the open forks of a project (pro_project_forks.status — sql/078): a fork still working, asked to merge, merging or in conflict
export const OPEN_FORKS = ['working', 'requested', 'merging', 'conflicted']
export const MAX_BYTES = 50 * 1024 * 1024

// ---------- settings (server/.env.example · install/README.md) ----------
const num = (name, d) => { const raw = process.env[name]; const v = Number(raw); return raw !== undefined && raw !== '' && Number.isFinite(v) && v >= 0 ? v : d }
export const LIMITS = () => ({
  on: String(process.env.PRO_DRIVE_SYNC || 'on').toLowerCase() !== 'off',
  everyMin: num('PRO_DRIVE_SYNC_EVERY_MIN', 60),
  parallel: Math.max(1, Math.floor(num('PRO_DRIVE_SYNC_PARALLEL', 2))),
  companyParallel: Math.max(1, Math.floor(num('PRO_DRIVE_SYNC_COMPANY_PARALLEL', 1))),
  filesPerRun: Math.max(1, Math.floor(num('PRO_DRIVE_SYNC_FILES_PER_RUN', 200))),
  idleDays: num('PRO_DRIVE_ARCHIVE_IDLE_DAYS', 30),
  noticeDays: num('PRO_DRIVE_ARCHIVE_NOTICE_DAYS', 7),
  graceDays: num('PRO_DRIVE_ARCHIVE_GRACE_DAYS', 30),
  // (tests: the worker's beat and how often each row's daily look comes round)
  tickMs: num('PRO_DRIVE_SYNC_TICK_SEC', 60) * 1000,
  dailyMs: num('PRO_DRIVE_SYNC_DAILY_HOURS', 24) * 3600_000,
  leaseMs: 120_000,
  beatMs: 30_000,
})

// ---------- pure ----------
// the Drive folder's name for a project
export const folderNameOf = (title) => clip(`Process GPT Lite · ${String(title || '').trim() || L('이름 없는 프로젝트', 'Untitled project')}`, 200)
export const md5Of = (buf) => crypto.createHash('md5').update(buf).digest('hex')
// where a path's parent folders are: 'a/b/c.md' → ['a', 'a/b']
export const parentsOf = (p) => { const parts = String(p).split('/').slice(0, -1); return parts.map((_, i) => parts.slice(0, i + 1).join('/')) }
export const dirOf = (p) => String(p).split('/').slice(0, -1).join('/')

// What one pass does (spec 「동기화는 서버에서 드라이브로 한 방향이고, 바뀐 것만 맞춘다」). rows: the file rows ({path, kind, drive_id, blob, md5, origin,
// state, reason}); tree: the folder's main now ([{path, sha, size}]); meta: Drive's answer for the ids a pass may change (id → {md5, trashed}
// — missing: Drive has no such file); limit: at most this many Drive writes this pass.
//   create · update · trash: what goes to Drive; replace: a 「드라이브에서 온 파일」 whose server content changed (or came converted) — a new
//   Lite file, the person's own one stays; changed: Lite's copy edited on Drive since (never overwritten unless the owner chose 「서버 판으로
//   덮기」 — reason 'overwrite'); tooBig · forget (rows that go without a Drive change); dirs: folders to make first, shallow ones first.
export function plan({ rows = [], tree = [], meta = {}, limit = Infinity, maxBytes = MAX_BYTES } = {}) {
  const files = new Map(rows.filter((r) => r.kind !== 'dir').map((r) => [r.path, r]))
  const dirRows = new Map(rows.filter((r) => r.kind === 'dir' && r.drive_id).map((r) => [r.path, r]))
  const out = { create: [], update: [], replace: [], trash: [], changed: [], tooBig: [], forget: [], skip: 0, dirs: [], more: false }
  let writes = 0
  const room = () => writes < limit
  const here = new Set()
  for (const f of [...tree].sort((a, b) => a.path.localeCompare(b.path))) {
    here.add(f.path)
    const r = files.get(f.path)
    if (f.size > maxBytes) { out.tooBig.push(f.path); continue }
    if (r && r.drive_id && r.blob === f.sha && r.state !== 'drive_changed' && r.state !== 'failed' && r.state !== 'too_big' && r.reason !== 'overwrite') { out.skip++; continue }
    if (!r || !r.drive_id) { if (room()) { out.create.push({ path: f.path, blob: f.sha, size: f.size }); writes++ } else out.more = true; continue }
    if (r.origin === 'drive') { if (room()) { out.replace.push({ path: f.path, blob: f.sha, size: f.size, driveId: r.drive_id }); writes++ } else out.more = true; continue }
    const m = meta[r.drive_id]
    // (Lite's own copy gone or put in Drive's trash by a person: made again — it is the mirror's file)
    if (!m || m.trashed) { if (room()) { out.create.push({ path: f.path, blob: f.sha, size: f.size, again: true }); writes++ } else out.more = true; continue }
    const edited = r.md5 && m.md5 && m.md5 !== r.md5
    if (edited && r.reason !== 'overwrite') { out.changed.push(f.path); continue }
    if (r.blob === f.sha && !edited && r.state === 'drive_changed') { out.skip++; continue }
    if (room()) { out.update.push({ path: f.path, blob: f.sha, size: f.size, driveId: r.drive_id }); writes++ } else out.more = true
  }
  for (const r of files.values()) {
    if (here.has(r.path)) continue
    // (a person's own file restored from Drive, or one that never reached Drive: only the row goes)
    if (r.origin === 'drive' || !r.drive_id) { out.forget.push(r.path); continue }
    const m = meta[r.drive_id]
    // (edited on Drive since Lite put it there: left where it is — the person's edit is not thrown away)
    if (!m || m.trashed || (r.md5 && m.md5 && m.md5 !== r.md5)) { out.forget.push(r.path); continue }
    if (room()) { out.trash.push({ path: r.path, driveId: r.drive_id }); writes++ } else out.more = true
  }
  const need = new Set([...out.create, ...out.replace].flatMap((x) => parentsOf(x.path)))
  out.dirs = [...need].filter((d) => !dirRows.has(d)).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
  return out
}
// the Drive ids a pass needs Drive's word on (whether a person changed them): every Lite copy it would change or put in the trash
export function metaWanted({ rows = [], tree = [] } = {}) {
  const now = new Map(tree.map((f) => [f.path, f.sha]))
  return rows.filter((r) => r.kind !== 'dir' && r.drive_id && r.origin !== 'drive' && (!now.has(r.path) || now.get(r.path) !== r.blob || r.state === 'drive_changed' || r.reason === 'overwrite')).map((r) => r.drive_id)
}

// Is the project over (spec 「오래 바뀌지 않은 프로젝트는 미리 알린 뒤 아카이브한다」)? facts: lastChange (ms — the newest message of the room, commit
// of main, restore or 「미루기」), archiveOk, company (the account has a company domain), forks · busy · task · schedules (what still works in it),
// noticeAt (when the notice went, ms or null). → {idle (whole days), why (null: nothing in the way), noticeDue, archiveDue, archiveOn (ms)}
export function idleVerdict({ now = Date.now(), lastChange = now, archiveOk = false, company = false, forks = 0, busy = false, task = false, schedules = [], noticeAt = null,
  idleDays = LIMITS().idleDays, noticeDays = LIMITS().noticeDays } = {}) {
  const idle = Math.max(0, Math.floor((now - lastChange) / DAY))
  const why = !(idleDays > 0) ? 'off' : !archiveOk ? 'not_allowed' : !company ? 'personal_account' : forks ? 'forks_open' : busy ? 'busy' : task ? 'busy_task' : schedules.length ? 'scheduled' : null
  const archiveOn = lastChange + idleDays * DAY
  const noticed = noticeAt && noticeAt >= lastChange
  // (no notice went yet — the server was off through the notice days: the notice first, the archive a notice's days after it)
  const on = noticeDays > 0 && noticed ? Math.max(archiveOn, noticeAt + noticeDays * DAY) : archiveOn
  return { idle, why, archiveOn: on,
    noticeDue: !why && noticeDays > 0 && !noticed && now > archiveOn - Math.min(noticeDays, idleDays) * DAY,
    archiveDue: !why && now >= on && (noticeDays <= 0 || !!noticed) }
}

// Does Drive hold the server's copy, file by file (the archive's check and the purge's — spec 「아카이브는 드라이브 사본을 대조한 뒤에만 하고 …」)?
// tree: main now; rows: the file rows; listing: id → Drive's metadata of every file under the sync folder; root: the sync folder's own metadata.
// → {ok, problems: [{path, why}]} — why: folder_gone · not_synced · too_big · missing · trashed · size · md5 · drive_changed
export function verifyCopy({ tree = [], rows = [], listing = {}, root = null, maxBytes = MAX_BYTES } = {}) {
  const problems = []
  if (!root || root.trashed) return { ok: false, problems: [{ path: '', why: 'folder_gone' }] }
  const files = new Map(rows.filter((r) => r.kind !== 'dir').map((r) => [r.path, r]))
  for (const f of tree) {
    const r = files.get(f.path)
    if (f.size > maxBytes) { problems.push({ path: f.path, why: 'too_big' }); continue }
    if (!r?.drive_id || r.blob !== f.sha) { problems.push({ path: f.path, why: r?.state === 'drive_changed' ? 'drive_changed' : 'not_synced' }); continue }
    const m = listing[r.drive_id]
    if (!m) { problems.push({ path: f.path, why: 'missing' }); continue }
    if (m.trashed) { problems.push({ path: f.path, why: 'trashed' }); continue }
    if (m.size != null && Number(m.size) !== Number(f.size)) { problems.push({ path: f.path, why: 'size' }); continue }
    if (!m.md5 || !r.md5 || m.md5 !== r.md5) { problems.push({ path: f.path, why: 'md5' }); continue }
  }
  return { ok: problems.length === 0, problems }
}
const WHY = {
  folder_gone: () => L('드라이브 폴더가 없어요', 'the Drive folder is gone'),
  not_synced: () => L('아직 드라이브에 맞추지 못했어요', 'not on Drive yet'),
  too_big: () => L('50MB 를 넘어 올리지 못했어요', 'over 50 MB, not uploaded'),
  missing: () => L('드라이브에 없어요', 'not on Drive'),
  trashed: () => L('드라이브 휴지통에 있어요', 'in the Drive trash'),
  size: () => L('크기가 달라요', 'the size differs'),
  md5: () => L('내용(MD5)이 달라요', 'the content (MD5) differs'),
  drive_changed: () => L('드라이브에서 바뀌었어요', 'changed on Drive'),
  connection: () => L('대조하지 못했어요(Google 연결 문제)', 'could not be checked (Google connection)'),
}
// the problems said in one line: 「`견적.csv` 가 드라이브에 없어요 외 2개」
export function problemsLine(problems = []) {
  if (!problems.length) return ''
  const p = problems[0]
  const one = p.path ? L(`「${clip(p.path, 60)}」 — ${(WHY[p.why] || WHY.md5)()}`, `"${clip(p.path, 60)}" — ${(WHY[p.why] || WHY.md5)()}`) : (WHY[p.why] || WHY.md5)()
  return problems.length > 1 ? L(`${one} 외 ${problems.length - 1}개`, `${one} and ${problems.length - 1} more`) : one
}
// the same reason again is not said again (spec: 까닭이 처음 생겼을 때와 바뀌었을 때만)
export const reasonKey = (problems = [], code = '') => `${code}|${problems.map((p) => `${p.why}:${p.path}`).sort().join(',')}`

// A Drive refusal as the band says it (lib/google.js driveRefusal codes, the vault's 「not connected」), for the registrant (mine) or anyone else
export function stopOf(e, { mine = true, name = '' } = {}) {
  const code = e?.code || (e?.googleStatus === 401 ? 'google_expired'
    : e?.googleStatus === 403 && (e.googleReasons || []).some((r) => QUOTA.has(r)) ? 'google_quota' : 'drive_error')
  const who = name || L('켠 사람', 'the person who turned it on')
  const own = {
    google_not_connected: L('Google 연결이 없어 동기화를 멈췄어요. Google 을 연결해 주세요.', 'Sync stopped: Google is not connected. Please connect Google.'),
    google_expired: L('Google 연결이 만료돼 동기화를 멈췄어요. 다시 연결해 주세요.', 'Sync stopped: the Google connection expired. Please connect again.'),
    drive_upload_scope: L('Drive 에 올리기 권한이 없어 동기화를 멈췄어요. 「Drive 에 올리기 허용」을 눌러 주세요.', 'Sync stopped: uploading to Drive is not allowed. Press "Allow Drive uploads".'),
    drive_full: L('드라이브 저장 공간이 가득 차 동기화를 멈췄어요.', 'Sync stopped: the Drive storage is full.'),
    drive_api_off: L('회사 Google 클라이언트의 Drive API 가 꺼져 동기화를 멈췄어요. 회사 관리자에게 알려 주세요.', "Sync stopped: the Drive API is off in the company's Google client. Tell the company administrator."),
    google_quota: L('구글 하루 한도에 걸려 멈췄어요 · 내일 다시 맞춰요.', "Stopped at Google's daily limit · syncs again tomorrow."),
    other_account: L('동기화를 시작한 Google 계정과 지금 연결된 계정이 달라요.', 'The Google account connected now is not the one sync started with.'),
    drive_folder_gone: L('드라이브 폴더가 지워졌어요.', 'The Drive folder was deleted.'),
  }
  const msg = mine ? own[code] || L(`드라이브에 맞추지 못했어요 — ${clip(e?.message, 120)}`, `Could not sync with Drive — ${clip(e?.message, 120)}`)
    : code === 'google_quota' || code === 'drive_folder_gone' ? own[code]
      : L(`${who}의 Google 연결 문제로 동기화가 멈췄어요.`, `Sync stopped: a problem with ${who}'s Google connection.`)
  return { code, message: msg }
}
// Google's own reason codes for its limits (ErrorInfo.reason · errors[].reason — structure, not words)
const QUOTA = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'dailyLimitExceeded', 'quotaExceeded', 'RATE_LIMIT_EXCEEDED'])
// codes after which trying again on the hour cannot help: the owner has to act
export const NEEDS_OWNER = new Set(['other_account', 'drive_folder_gone'])

// ---------- the table ----------
let missingUntil = 0
export async function tableMissing() {
  if (Date.now() < missingUntil) return true
  try { await q('select 1 from pro_drive_syncs limit 1'); return false } catch (e) {
    if (e.code === '42P01') { missingUntil = Date.now() + 60_000; return true }
    throw e
  }
}
export const forgetMissing = () => { missingUntil = 0 }
const unavailable = () => fail(503, L('이 서버에서는 드라이브 동기화를 쓸 수 없어요.', 'Drive sync is not available on this server.'), 'drive_sync_unavailable')

export async function rowOf(threadId) {
  if (!UUID.test(String(threadId || '')) || await tableMissing()) return null
  const [r] = await q('select * from pro_drive_syncs where thread_id=$1 and tenant_id=$2', [threadId, T()])
  return r || null
}
export const fileRows = (threadId) => q('select * from pro_drive_sync_files where thread_id=$1 order by path', [threadId])

// ---------- what touches Google, git and the room (the tests replace some) ----------
export const deps = {
  // writing (drive.file — the 「Drive 에 올리기 허용」 connection, or a main one that holds it) and reading (the main connection's Drive
  // reading; else what Lite made, with the upload connection) — two connections since Google refuses drive.file with youtube.readonly
  // in one consent (change drive-sync-consent-scope)
  token: async (userId) => (await import('./mail.js')).driveFileToken(userId),
  readToken: async (userId) => (await import('./mail.js')).driveReadToken(userId),
  grant: async (userId) => (await import('./sheetPanels/gsheet.js')).grantOf(userId),
  google: async () => import('./google.js'),
  project: async (userId, threadId) => (await import('./projectMembers.js')).projectFor(userId, threadId),
  person: async (id) => (await import('./people.js')).person(id).catch(() => null),
  notify: async (userId, n) => (await import('./notify.js')).notifyUser(userId, n),
  post: async (userId, threadId, content) => (await import('./store.js')).addMessage(userId, threadId, 'agent', 'chip', content),
  busy: async (userId, threadId) => {
    const turns = await import('./turns.js')
    const task = await import('./browser.js').then((m) => m.runningIn(userId, threadId)).catch(() => false)
    return { busy: turns.unsettled({ userId, threadId }).length > 0, task: !!task }
  },
  now: () => Date.now(),
}
const SERVER = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
export const serverId = () => SERVER

// ---------- the project and its folder ----------
async function projectOf(user, threadId) {
  const t = await deps.project(user.id, threadId)
  if (!t || !['project', 'project_trash'].includes(t.kind)) throw fail(404, L('프로젝트를 찾지 못했어요.', "I couldn't find that project."))
  return { thread: t, owner: String(t.user_id) === String(user.id) }
}
const ownerOnly = () => fail(403, L('드라이브 동기화는 프로젝트 주인만 바꿀 수 있어요.', 'Only the project owner can change Drive sync.'), 'owner_only')
// the project's own folder (or why not): {folder} | {why: 'none' | 'not_own', name}
export async function ownFolder(threadId) {
  const S = await import('./folders/service.js')
  const [l] = await q('select * from pro_thread_folders where thread_id=$1', [threadId])
  if (!l) return { why: 'none' }
  const f = l.folder_id ? await S.folderById(l.folder_id) : null
  if (l.mode !== 'project' || !f || S.projectOf(f) !== String(threadId)) return { why: 'not_own', name: f?.name || '' }
  return { folder: f }
}
const notOwn = (name) => fail(409, L(`이 프로젝트는 지식 「${clip(name, 40)}」에서 일해서 드라이브 동기화를 켤 수 없어요. 전용 폴더가 있는 프로젝트만 동기화해요.`,
  `This project works in the knowledge "${clip(name, 40)}", so Drive sync can't be turned on. Only projects with a folder of their own sync.`), 'not_own_folder')
async function treeOf(folder) {
  const G = await import('./folders/git.js')
  const S = await import('./folders/service.js')
  const head = await G.head(folder.repo_path, folder.default_branch)
  const tree = head ? (await G.lsTree(folder.repo_path, head)).filter((f) => f.path !== '.gitattributes' || S.ownAttributes(folder)) : []
  return { head, tree }
}
const blobBytes = async (folder, sha) => (await import('./folders/git.js')).git(folder.repo_path, ['cat-file', 'blob', sha], { buffer: true })

// ---------- the view (GET /api/threads/:id/drive-sync) ----------
export async function status(user, threadId) {
  const { thread, owner } = await projectOf(user, threadId)
  if (await tableMissing()) return { available: false }
  const L0 = LIMITS()
  const r = await rowOf(thread.id)
  if (!r) {
    const own = await ownFolder(thread.id).catch(() => ({ why: 'none' }))
    return { available: L0.on, on: false, owner, can: { turnOn: owner && L0.on && thread.kind === 'project' }, own: !own.why || own.why === 'none', folderName: own.name || null }
  }
  return viewOf(r, { user, owner, thread })
}
async function viewOf(r, { user, owner, thread }) {
  const L0 = LIMITS()
  const mine = String(r.by_user) === String(user.id)
  const by = await deps.person(r.by_user)
  const name = by?.name || ''
  const files = await fileRows(r.thread_id)
  const count = (st) => files.filter((f) => f.kind !== 'dir' && f.state === st).map((f) => f.path)
  let ahead = null
  if (r.state !== 'archived') {
    const own = await ownFolder(r.thread_id).catch(() => ({}))
    if (own.folder) {
      const G = await import('./folders/git.js')
      const { head, tree } = await treeOf(own.folder).catch(() => ({ head: null, tree: [] }))
      if (head && head !== r.synced_commit) ahead = r.synced_commit ? (await G.changes(own.folder.repo_path, r.synced_commit, head).catch(() => [])).length : tree.length
      else ahead = 0
    }
  }
  const now = deps.now()
  const leased = r.lease_until && new Date(r.lease_until).getTime() > now
  const waiting = !leased && (r.requested_at || r.restore_requested_at || r.archive_requested_at)
  let queue = 0
  if (waiting) {
    const [x] = await q(`select count(*)::int as n from pro_drive_syncs where tenant_id=$1 and thread_id<>$2 and (lease_until > now()
                          or coalesce(restore_requested_at, archive_requested_at, requested_at) < coalesce($3::timestamptz, now()))`,
    [T(), r.thread_id, r.restore_requested_at || r.archive_requested_at || r.requested_at])
    queue = x?.n || 0
  }
  const phase = leased ? (r.progress?.phase || 'syncing') : waiting ? (queue ? 'queued' : 'preparing') : 'idle'
  const stop = r.stop_code ? stopOf({ code: r.stop_code, message: r.stop_message }, { mine, name }) : null
  if (stop && mine && r.stop_code === 'other_account') stop.accounts = { started: r.google_email, now: r.progress?.nowAccount || null }
  const verdict = r.state === 'on' ? await idleFacts(r, thread).then((f) => idleVerdict({ ...f, now })).catch(() => null) : null
  const tryOf = (t) => (t ? { code: t.code || null, line: t.line || '', at: t.at || null } : null)
  return {
    available: L0.on || r.state === 'archived', on: true, owner, mine, state: r.state, phase,
    progress: leased ? { done: r.progress?.done || 0, total: r.progress?.total || 0 } : null, queue,
    registrant: { id: String(r.by_user), name }, account: mine ? r.google_email : null, personal: !r.google_hd,
    folder: { name: r.drive_folder_name || null, link: mine && r.drive_folder_id ? `https://drive.google.com/drive/folders/${r.drive_folder_id}` : null },
    syncedAt: r.synced_at, checkedAt: r.checked_at, ahead, everyMin: L0.everyMin,
    // the last pass (the run a person started ends with it: phase back to idle) and how many of the project's files are on Drive now
    last: r.progress?.last ? { at: r.progress.last.at || null, sent: r.progress.last.sent || 0, trashed: r.progress.last.trashed || 0, more: !!r.progress.last.more, same: !!r.progress.last.same } : null,
    onDrive: files.filter((f) => f.kind !== 'dir' && f.drive_id && f.state !== 'too_big').length,
    stop, driveChanged: count('drive_changed'), tooBig: count('too_big'), failed: count('failed'), fromDrive: files.filter((f) => f.origin === 'drive').length,
    archive: {
      ok: !!r.archive_ok, allowed: !!r.google_hd, idleDays: L0.idleDays, graceDays: L0.graceDays,
      on: verdict && !verdict.why ? new Date(verdict.archiveOn).toISOString() : null, why: verdict?.why || null, idle: verdict?.idle ?? null,
      noticeAt: r.notice_at, requested: !!r.archive_requested_at, archivedAt: r.archived_at, purgeAt: r.purge_at, purgedAt: r.purged_at,
      paused: !!r.purge_paused_at, try: tryOf(r.archive_try), purgeTry: tryOf(r.purge_try),
    },
    can: {
      now: r.state === 'on' && L0.on && thread.kind === 'project', overwrite: owner && r.state === 'on', archive: owner && r.state === 'on' && !!r.google_hd && L0.on,
      postpone: owner && r.state === 'on', restore: owner && r.state === 'archived', off: owner && r.state !== 'archived', allow: owner && r.state === 'on' && !!r.google_hd,
      restart: owner && ['stopped', 'on'].includes(r.state) && !!r.stop_code && NEEDS_OWNER.has(r.stop_code),
    },
  }
}

// ---------- the owner's buttons ----------
// 켜기: {archive} — whether 「오래 바뀌지 않으면 아카이브」 is allowed too (default on; only a company account may)
export async function turnOn(user, threadId, { archive = true } = {}) {
  const { thread, owner } = await projectOf(user, threadId)
  if (!owner) throw ownerOnly()
  if (thread.kind !== 'project') throw fail(409, L('휴지통에 있는 프로젝트예요.', 'This project is in the trash.'), 'trashed')
  if (!LIMITS().on || await tableMissing()) throw unavailable()
  const had = await rowOf(thread.id)
  if (had) return viewOf(had, { user, owner, thread })
  let own = await ownFolder(thread.id)
  if (own.why === 'none') {
    await (await import('./folders/projectFolder.js')).ensureFor(user, thread)
    own = await ownFolder(thread.id)
  }
  if (own.why) throw notOwn(own.name)
  const g = await deps.grant(user.id)
  if (!g?.connected) throw fail(409, L('Google 을 먼저 연결해 주세요.', 'Please connect Google first.'), 'google_not_connected')
  if (!g.upload) throw fail(409, L('연결한 Google 계정에 Drive 에 올리기 권한이 아직 없어요. 「Drive 에 올리기 허용」을 눌러 주세요.', 'The connected Google account cannot upload to Drive yet. Press "Allow Drive uploads".'), 'drive_upload_scope')
  const G = await deps.google()
  const token = await writeToken(user.id)
  const me = await G.googleUserInfo(user.id, { token: await deps.readToken(user.id) })
  // the row first (two presses, two servers: one row), then the Drive folder
  const [mine] = await q(`insert into pro_drive_syncs (thread_id, tenant_id, by_user, google_email, google_hd, state, archive_ok, due_at, requested_at)
                          values ($1,$2,$3,$4,$5,'on',$6, now(), now()) on conflict (thread_id) do nothing returning *`,
  [thread.id, T(), user.id, me.email || g.email || null, me.hd, !!archive && !!me.hd])
  if (!mine) return viewOf(await rowOf(thread.id), { user, owner, thread })
  try {
    const f = await G.driveCreateFolder(user.id, { name: folderNameOf(thread.title) }, { token })
    await q('update pro_drive_syncs set drive_folder_id=$2, drive_folder_name=$3, updated_at=now() where thread_id=$1', [thread.id, f.id, f.name])
  } catch (e) {
    await q('delete from pro_drive_syncs where thread_id=$1 and drive_folder_id is null', [thread.id]).catch(() => {})
    throw G.driveRefusal(e, { write: true })
  }
  console.log(`[drive-sync] on thread=${String(thread.id).slice(0, 8)} archive=${!!archive && !!me.hd}`)
  kick()
  return viewOf(await rowOf(thread.id), { user, owner, thread })
}
// the owner's writing token for a button (turn on · start again): no upload connection (or it was taken back at Google) is the 409 the
// sheet answers with 「Drive 에 올리기 허용」
async function writeToken(userId) {
  try { return await deps.token(userId) } catch (e) {
    if (e.code === 'drive_upload_scope' || e.code === 'google_not_connected') throw fail(409, e.message, e.code)
    throw e
  }
}
// the row of an owner's button: the owner of a project that has sync on
async function ownersRow(user, threadId) {
  const { thread, owner } = await projectOf(user, threadId)
  if (await tableMissing()) throw unavailable()
  const r = await rowOf(thread.id)
  if (!r) throw fail(404, L('이 프로젝트는 드라이브 동기화가 꺼져 있어요.', 'Drive sync is off for this project.'), 'sync_off')
  return { thread, owner, r }
}
const view = async (user, threadId) => status(user, threadId)

export async function setArchive(user, threadId, on) {
  const { owner, r } = await ownersRow(user, threadId)
  if (!owner) throw ownerOnly()
  if (on && !r.google_hd) throw personal()
  await q('update pro_drive_syncs set archive_ok=$2, notice_at=null, updated_at=now() where thread_id=$1', [r.thread_id, !!on])
  return view(user, threadId)
}
const personal = () => fail(409, L('개인 Google 계정의 드라이브에만 남은 사본은 회사가 이어받을 수 없어서, 서버 사본을 지우는 아카이브는 회사 Google 계정으로 켠 동기화에서만 해요.',
  "A copy left only in a personal Google account's Drive can't be taken over by the company, so archiving (removing the server's copy) is only for sync turned on with a company Google account."), 'personal_account')

// 「지금 동기화」 — the owner or anyone of the project; a pass already waiting or under way is not asked for again
export async function requestNow(user, threadId) {
  const { thread, r } = await ownersRow(user, threadId)
  if (!LIMITS().on) throw unavailable()
  if (thread.kind !== 'project') throw fail(409, L('휴지통에 있는 프로젝트예요.', 'This project is in the trash.'), 'trashed')
  if (r.state === 'archived') throw fail(409, L('아카이브한 프로젝트예요.', 'This project is archived.'), 'archived')
  await q(`update pro_drive_syncs set requested_at = coalesce(requested_at, now()), state = case when state='stopped' then 'on' else state end, updated_at=now() where thread_id=$1`, [r.thread_id])
  kick()
  return view(user, threadId)
}
// 「서버 판으로 덮기」: the files changed on Drive get the server's content on the next pass
export async function overwrite(user, threadId) {
  const { owner, r } = await ownersRow(user, threadId)
  if (!owner) throw ownerOnly()
  await q(`update pro_drive_sync_files set state='ok', reason='overwrite' where thread_id=$1 and state='drive_changed'`, [r.thread_id])
  await q(`update pro_drive_syncs set requested_at = coalesce(requested_at, now()), synced_commit=null, updated_at=now() where thread_id=$1`, [r.thread_id])
  kick()
  return view(user, threadId)
}
// 「동기화 끄기」: the row goes (its files with it); the Drive folder stays as it is
export async function turnOff(user, threadId) {
  const { owner, r } = await ownersRow(user, threadId)
  if (!owner) throw ownerOnly()
  if (r.state === 'archived') throw fail(409, L('아카이브한 프로젝트는 드라이브 사본이 원본이라 동기화를 끌 수 없어요. 먼저 되살려 주세요.', 'An archived project keeps its original on Drive, so sync cannot be turned off. Restore it first.'), 'archived')
  const [gone] = await q(`delete from pro_drive_syncs where thread_id=$1 and (lease_until is null or lease_until < now()) returning thread_id`, [r.thread_id])
  if (!gone) throw fail(409, L('지금 맞추는 중이에요. 끝난 뒤 다시 눌러 주세요.', 'A sync is under way. Try again when it is done.'), 'busy')
  console.log(`[drive-sync] off thread=${String(r.thread_id).slice(0, 8)}`)
  return view(user, threadId)
}
// 「새 폴더로 다시 시작」 (the Drive folder was deleted, or another account is connected now): a new Drive folder with the owner's connection
export async function restart(user, threadId) {
  const { owner, r, thread } = await ownersRow(user, threadId)
  if (!owner) throw ownerOnly()
  if (r.state === 'archived') throw fail(409, L('아카이브한 프로젝트예요.', 'This project is archived.'), 'archived')
  const G = await deps.google()
  const token = await writeToken(user.id)
  const me = await G.googleUserInfo(user.id, { token: await deps.readToken(user.id) })
  const f = await G.driveCreateFolder(user.id, { name: folderNameOf(thread.title) }, { token }).catch((e) => { throw G.driveRefusal(e, { write: true }) })
  await q('delete from pro_drive_sync_files where thread_id=$1', [r.thread_id])
  await q(`update pro_drive_syncs set by_user=$2, google_email=$3, google_hd=$4, archive_ok = archive_ok and $4::text is not null, drive_folder_id=$5, drive_folder_name=$6, state='on',
           stop_code=null, stop_message=null, stopped_at=null, synced_commit=null, requested_at=now(), progress='{}'::jsonb, updated_at=now() where thread_id=$1`,
  [r.thread_id, user.id, me.email || null, me.hd, f.id, f.name])
  kick()
  return view(user, threadId)
}
// 「미루기」: the unchanged days are counted again from now
export async function postpone(user, threadId) {
  const { owner, r } = await ownersRow(user, threadId)
  if (!owner) throw ownerOnly()
  await q('update pro_drive_syncs set postponed_at=now(), notice_at=null, archive_requested_at=null, updated_at=now() where thread_id=$1', [r.thread_id])
  return view(user, threadId)
}
// 「아카이브」 (after the confirm window): the same rules as the archive the days bring, now — refused while something still works in it
export async function requestArchive(user, threadId) {
  const { owner, r, thread } = await ownersRow(user, threadId)
  if (!owner) throw ownerOnly()
  if (!LIMITS().on) throw unavailable()
  if (r.state !== 'on') throw fail(409, r.state === 'archived' ? L('이미 아카이브했어요.', 'Already archived.') : L('동기화가 멈춰 있어 아카이브하지 못해요. 먼저 동기화 문제를 풀어 주세요.', 'Sync is stopped, so it cannot be archived. Fix the sync first.'), r.state === 'archived' ? 'archived' : 'stopped')
  if (!r.google_hd) throw personal()
  const facts = await idleFacts(r, thread)
  const why = facts.forks ? 'forks_open' : facts.busy ? 'busy' : facts.task ? 'busy_task' : facts.schedules.length ? 'scheduled' : null
  if (why === 'forks_open') throw fail(409, L('열린 작업본(포크)이 있어 아카이브하지 못해요. 병합하거나 버린 뒤 다시 눌러 주세요.', 'There are open forks. Merge or discard them, then try again.'), 'forks_open')
  if (why) throw (await import('./roomTrash.js')).projectRefusal({ busy: why === 'busy', task: why === 'busy_task', schedules: facts.schedules })
  await q('update pro_drive_syncs set archive_requested_at=coalesce(archive_requested_at, now()), updated_at=now() where thread_id=$1', [r.thread_id])
  kick()
  return view(user, threadId)
}
// 「되살리기」 — the owner's button; again: 「다시 시도」 under a failed restore a message started (anyone of the project) {msgId}
export async function requestRestore(user, threadId, { again = null } = {}) {
  const { owner, r } = await ownersRow(user, threadId)
  if (!owner && !again) throw ownerOnly()
  if (r.state !== 'archived') return view(user, threadId)
  await q(`update pro_drive_syncs set restore_requested_at=coalesce(restore_requested_at, now()), restore_again=$2::jsonb, updated_at=now() where thread_id=$1`,
    [r.thread_id, again ? JSON.stringify({ by: String(user.id), msg: String(again).slice(0, 60) }) : null])
  kick()
  return view(user, threadId)
}

// ---------- the facts of 「끝났는가」 ----------
export async function idleFacts(r, thread) {
  const G = await import('./folders/git.js')
  const own = await ownFolder(r.thread_id).catch(() => ({}))
  const [m] = await q(`select extract(epoch from max(created_at))*1000 as at from pro_messages where thread_id=$1 and not (content ? 'driveSync')`, [r.thread_id])
  let commitAt = 0
  if (own.folder) {
    const out = await G.git(own.folder.repo_path, ['log', '-1', '--format=%ct', own.folder.default_branch], { check: false }).catch(() => '')
    commitAt = (Number(String(out).trim()) || 0) * 1000
  }
  const times = [Number(m?.at) || 0, commitAt, ...[r.postponed_at, r.restored_at, r.created_at].map((x) => (x ? new Date(x).getTime() : 0))]
  const [f] = await q(`select count(*)::int as n from pro_project_forks where thread_id=$1 and status = any($2::text[])`, [r.thread_id, OPEN_FORKS]).catch(() => [{ n: 0 }])
  const schedules = (await q(`select name from pro_schedules where thread_id=$1 and not coalesce(paused, false)`, [r.thread_id]).catch(() => [])).map((x) => x.name)
  const b = await deps.busy(thread?.user_id || r.by_user, r.thread_id).catch(() => ({ busy: false, task: false }))
  return { lastChange: Math.max(...times), archiveOk: !!r.archive_ok, company: !!r.google_hd, forks: f?.n || 0, busy: b.busy, task: b.task, schedules,
    noticeAt: r.notice_at ? new Date(r.notice_at).getTime() : null }
}

// ---------- the lease ----------
// The lease's owner is one piece of work, not a server: a token of its own (this server's id + a random part) — so a second piece of work
// on the same server (a purge, a message's restore, another person's message at the same moment) cannot take a row one already holds.
export const leaseToken = () => `${SERVER}:${crypto.randomBytes(4).toString('hex')}`
// one row, for one piece of work, now (the worker's claim is lib/driveSyncWorker.js): → the row (its lease_owner the work's token), or null when
// any work — on this server or another — holds it
export async function takeLease(threadId) {
  const [r] = await q(`update pro_drive_syncs set lease_owner=$2, lease_until=now() + ($3::int * interval '1 millisecond') where thread_id=$1 and tenant_id=$4
                         and (lease_until is null or lease_until < now()) returning *`, [threadId, leaseToken(), LIMITS().leaseMs, T()])
  return r || null
}
// still this work's? (renewed) — false: it went to another (the work stops where it is). progress is laid over what the row has (the phase ·
// done · total of this work; the last pass's result — `last` — and the account seen at a stop stay until a pass writes its own)
export async function beat(threadId, token, progress = null) {
  const [r] = await q(`update pro_drive_syncs set lease_until=now() + ($3::int * interval '1 millisecond')${progress ? ', progress = progress || $4::jsonb' : ''} where thread_id=$1 and lease_owner=$2 returning 1`,
    progress ? [threadId, token, LIMITS().leaseMs, JSON.stringify(progress)] : [threadId, token, LIMITS().leaseMs])
  return !!r
}
export const release = (threadId, token) => q(`update pro_drive_syncs set lease_owner=null, lease_until=null, progress = progress - 'phase' - 'done' - 'total' where thread_id=$1 and lease_owner=$2`, [threadId, token]).catch(() => {})
// a beat every beatMs while fn runs; fn gets lost() — true once the lease is gone. token: the work's (takeLease's or the claim's lease_owner)
async function underLease(threadId, token, phase, fn) {
  let lost = false, last = Date.now()
  const progress = { phase, done: 0, total: 0 }
  await beat(threadId, token, progress)
  const tick = async (done, total) => {
    progress.done = done; progress.total = total
    if (Date.now() - last < Math.min(LIMITS().beatMs, 5000)) return !lost
    last = Date.now()
    if (!(await beat(threadId, token, progress))) lost = true
    return !lost
  }
  try { return await fn({ tick, lost: () => lost }) } finally { await release(threadId, token) }
}

// ---------- one pass (the worker calls it with the lease held) ----------
// (a stop ends the run: a last pass that hit the per-pass cap is not carried into the next press — lastOf adds only to a run still going)
async function setStop(r, e, extra = {}) {
  const s = stopOf(e)
  const state = NEEDS_OWNER.has(s.code) ? 'stopped' : r.state
  const L0 = LIMITS()
  const due = s.code === 'google_quota' ? 'now() + interval \'1 day\'' : `now() + (${Math.max(1, L0.everyMin)} * interval '1 minute')`
  await q(`update pro_drive_syncs set stop_code=$2, stop_message=$3, stopped_at=coalesce(stopped_at, now()), state=$4, requested_at=null, due_at=${due},
           progress = case when progress ? 'last' then jsonb_set(progress || $5::jsonb, '{last,more}', 'false') else progress || $5::jsonb end,
           updated_at=now() where thread_id=$1`, [r.thread_id, s.code, s.message, state, JSON.stringify(extra)])
  console.log(`[drive-sync] stopped thread=${String(r.thread_id).slice(0, 8)} code=${s.code}`)
  return { stopped: s.code }
}
const clearStop = (threadId) => q(`update pro_drive_syncs set stop_code=null, stop_message=null, stopped_at=null, progress = progress - 'nowAccount' where thread_id=$1`, [threadId])
// the connection to use and whether it is still the account sync began with (the main connection's — 「지금 연결된 계정」) →
// {G, token (writing), read (reading)} | throws (code). write false: reading only (the check before an archive or a purge, a restore) —
// no upload connection needed then
async function connection(r, { write = true } = {}) {
  const G = await deps.google()
  let read
  try { read = await deps.readToken(r.by_user) } catch (e) { throw Object.assign(e, { code: e.code || 'google_expired' }) }
  if (r.google_email) {
    const me = await G.googleUserInfo(r.by_user, { token: read }).catch((e) => { throw Object.assign(e, { code: e.googleStatus === 401 ? 'google_expired' : 'drive_error' }) })
    if (me.email && me.email.toLowerCase() !== String(r.google_email).toLowerCase()) throw Object.assign(new Error('other account'), { code: 'other_account', nowAccount: me.email })
  }
  if (!write) return { G, token: read, read }
  let token
  try { token = await deps.token(r.by_user) } catch (e) { throw Object.assign(e, { code: e.code || 'google_expired' }) }
  return { G, token, read }
}

// What a pass did, for the band and the sheet to say when it ends (change drive-sync-done-feedback — 「드라이브에 파일 N개를 올렸어요」): files sent
// (made · replaced · changed) and put in Drive's trash. A pass that stopped at the per-pass cap (more) is added to by the next one, so the run
// a person started is told as one.
export function lastOf(r, { sent = 0, trashed = 0, more = false, same = false } = {}) {
  const prev = r?.progress?.last?.more ? r.progress.last : null
  return { at: new Date(deps.now()).toISOString(), sent: (prev?.sent || 0) + sent, trashed: (prev?.trashed || 0) + trashed, more: !!more, ...(same && !prev ? { same: true } : {}) }
}
// Keep the project's Drive folder in step with its folder's main. → {skipped} | {done, more, ...counts} | {stopped}
export async function syncOne(r0, { tick = async () => true } = {}) {
  const r = (await rowOf(r0.thread_id)) || r0
  const L0 = LIMITS()
  const nextDue = `now() + (${Math.max(1, L0.everyMin || 1)} * interval '1 minute')`
  const own = await ownFolder(r.thread_id).catch(() => ({}))
  if (!own.folder) { await q(`update pro_drive_syncs set requested_at=null, checked_at=now(), due_at=${nextDue} where thread_id=$1`, [r.thread_id]); return { skipped: 'no_folder' } }
  const { head, tree } = await treeOf(own.folder)
  const files = await fileRows(r.thread_id)
  const pending = files.some((f) => f.reason === 'overwrite' || f.state === 'failed')
  if (head === r.synced_commit && !pending) {
    await q(`update pro_drive_syncs set requested_at=null, checked_at=now(), due_at=${nextDue}, progress = progress || jsonb_build_object('last', $2::jsonb) where thread_id=$1`,
      [r.thread_id, JSON.stringify(lastOf(r, { same: true }))])
    return { skipped: 'same' }
  }
  let G, token, read
  try { ({ G, token, read } = await connection(r)) } catch (e) { return setStop(r, e, e.nowAccount ? { nowAccount: e.nowAccount } : {}) }
  const root = await G.driveMeta(r.by_user, { fileId: r.drive_folder_id }, { token: read }).catch((e) => ({ error: e }))
  if (root?.error) return setStop(r, G.driveRefusal(root.error))
  if (!root || root.trashed) return setStop(r, { code: 'drive_folder_gone' })
  const meta = {}
  for (const id of metaWanted({ rows: files, tree })) {
    const m = await G.driveMeta(r.by_user, { fileId: id }, { token: read }).catch((e) => ({ error: e }))
    if (m?.error) return setStop(r, G.driveRefusal(m.error))
    if (m) meta[id] = m
  }
  const p = plan({ rows: files, tree, meta, limit: L0.filesPerRun })
  const total = p.create.length + p.update.length + p.replace.length + p.trash.length
  let done = 0
  const dirIds = new Map(files.filter((f) => f.kind === 'dir' && f.drive_id).map((f) => [f.path, f.drive_id]))
  const parentOf = (rel) => (dirOf(rel) ? dirIds.get(dirOf(rel)) : r.drive_folder_id)
  const upsert = (rel, x) => q(`insert into pro_drive_sync_files (thread_id, path, kind, drive_id, blob, size, md5, drive_modified, origin, state, reason, synced_at)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
      on conflict (thread_id, path) do update set kind=$3, drive_id=$4, blob=$5, size=$6, md5=$7, drive_modified=$8, origin=$9, state=$10, reason=$11, synced_at=now()`,
  [r.thread_id, rel, x.kind || 'file', x.drive_id || null, x.blob || null, x.size ?? null, x.md5 || null, x.modified || null, x.origin || 'lite', x.state || 'ok', x.reason || null])
  const S = await import('./folders/service.js')
  const mimeOf = (rel) => S.MIME[String(path.extname(rel)).slice(1).toLowerCase()] || 'application/octet-stream'
  try {
    for (const d of p.dirs) {
      const f = await G.driveCreateFolder(r.by_user, { name: path.posix.basename(d), parentId: parentOf(d) }, { token })
      dirIds.set(d, f.id)
      await upsert(d, { kind: 'dir', drive_id: f.id })
    }
    const fields = 'id,name,mimeType,webViewLink,size,parents,md5Checksum,modifiedTime'
    const send = async (x, fileId = null) => {
      const buf = await blobBytes(own.folder, x.blob)
      const up = await G.driveUpload(r.by_user, { name: path.posix.basename(x.path), bytes: buf, mimeType: mimeOf(x.path), parentId: fileId ? null : parentOf(x.path), fileId },
        { token, fields })
      await upsert(x.path, { drive_id: up.id, blob: x.blob, size: buf.length, md5: up.md5 || md5Of(buf), modified: up.modifiedTime, origin: 'lite' })
    }
    for (const x of p.create) { await send(x); if (!(await tick(++done, total))) return { lost: true } }
    for (const x of p.replace) { await send(x); if (!(await tick(++done, total))) return { lost: true } }
    for (const x of p.update) { await send(x, x.driveId); if (!(await tick(++done, total))) return { lost: true } }
    for (const x of p.trash) {
      await G.driveTrash(r.by_user, { fileId: x.driveId }, { token })
      await q('delete from pro_drive_sync_files where thread_id=$1 and path=$2', [r.thread_id, x.path])
      if (!(await tick(++done, total))) return { lost: true }
    }
  } catch (e) {
    if (e.code === 'drive_too_big') return { failed: true }
    return setStop(r, G.driveRefusal(e, { write: true }))
  }
  for (const rel of p.changed) await q(`update pro_drive_sync_files set state='drive_changed', reason=null where thread_id=$1 and path=$2`, [r.thread_id, rel])
  for (const rel of p.tooBig) await upsert(rel, { ...(files.find((f) => f.path === rel) || {}), state: 'too_big', reason: 'size' })
  for (const rel of p.forget) await q('delete from pro_drive_sync_files where thread_id=$1 and path=$2', [r.thread_id, rel])
  // (folders no file is in any more: only the rows go — a Drive folder Lite made is left, it may hold a person's files)
  const live = new Set(tree.flatMap((f) => parentsOf(f.path)))
  for (const d of files.filter((f) => f.kind === 'dir' && !live.has(f.path))) await q('delete from pro_drive_sync_files where thread_id=$1 and path=$2', [r.thread_id, d.path])
  await clearStop(r.thread_id)
  const last = JSON.stringify(lastOf(r, { sent: p.create.length + p.replace.length + p.update.length, trashed: p.trash.length, more: p.more }))
  if (p.more) {
    await q(`update pro_drive_syncs set requested_at=coalesce(requested_at, now()), checked_at=now(), state='on', updated_at=now(),
             progress = progress || jsonb_build_object('last', $2::jsonb) where thread_id=$1`, [r.thread_id, last])
  } else {
    await q(`update pro_drive_syncs set synced_commit=$2, synced_at=now(), checked_at=now(), requested_at=null, due_at=${nextDue}, state='on', updated_at=now(),
             progress = progress || jsonb_build_object('last', $3::jsonb) where thread_id=$1`, [r.thread_id, head, last])
  }
  console.log(`[drive-sync] thread=${String(r.thread_id).slice(0, 8)} new=${p.create.length + p.replace.length} changed=${p.update.length} trashed=${p.trash.length} drive-edited=${p.changed.length}${p.more ? ' more' : ''}`)
  return { done: true, more: p.more, created: p.create.length + p.replace.length, updated: p.update.length, trashed: p.trash.length, changed: p.changed.length, tooBig: p.tooBig.length }
}

// every file under the sync folder (folders walked down — the rows of kind dir, and any folder found) → {root, listing: id → meta, byPath}
async function driveListing(G, r, token) {
  const root = await G.driveMeta(r.by_user, { fileId: r.drive_folder_id }, { token })
  const listing = {}, byPath = new Map()
  if (!root || root.trashed) return { root, listing, byPath }
  const walk = async (id, at) => {
    for (const m of await G.driveChildren(r.by_user, { folderId: id }, { token })) {
      listing[m.id] = m
      const rel = at ? `${at}/${m.name}` : m.name
      if (m.folder) { if (!m.trashed) await walk(m.id, rel) } else if (!m.trashed && !byPath.has(rel)) byPath.set(rel, m)
    }
  }
  await walk(root.id, '')
  return { root, listing, byPath }
}

// Archive (the lease held): the last pass, the check, then — in one transaction that looks again — the mark. → {archived} | {not, code, problems}
export async function archiveOne(r0, { tick = async () => true } = {}) {
  const r = (await rowOf(r0.thread_id)) || r0
  const clearReq = () => q('update pro_drive_syncs set archive_requested_at=null where thread_id=$1', [r.thread_id])
  const L0 = LIMITS()
  if (r.state !== 'on' || !r.google_hd) { await clearReq(); return { not: true, code: r.google_hd ? 'state' : 'personal_account' } }
  const started = new Date().toISOString()
  const pass = await syncOne(r, { tick })
  if (pass.lost) return pass
  if (pass.stopped) return tried(r, 'connection', [{ path: '', why: 'connection' }])
  if (pass.more) return { not: true, more: true }
  const own = await ownFolder(r.thread_id).catch(() => ({}))
  if (!own.folder) { await clearReq(); return { not: true, code: 'no_folder' } }
  const { head, tree } = await treeOf(own.folder)
  let v
  try {
    const { G, read } = await connection(r, { write: false })
    const { root, listing } = await driveListing(G, r, read)
    v = verifyCopy({ tree, rows: await fileRows(r.thread_id), listing, root })
  } catch { v = { ok: false, problems: [{ path: '', why: 'connection' }] } }
  if (!v.ok) return tried(r, 'verify', v.problems)
  const thread = (await q('select * from pro_threads where id=$1', [r.thread_id]))[0]
  const facts = await idleFacts(r, thread)
  if (facts.forks || facts.busy || facts.task || facts.schedules.length) return tried(r, facts.forks ? 'forks_open' : facts.busy ? 'busy' : facts.task ? 'busy_task' : 'scheduled', [])
  // (the mark: only while main is the commit just checked and nothing new came into the room since the check began)
  const c = await pool.connect()
  let marked = false
  try {
    await c.query('begin')
    const [row] = (await c.query('select * from pro_drive_syncs where thread_id=$1 for update', [r.thread_id])).rows
    const [{ n }] = (await c.query(`select count(*)::int as n from pro_messages where thread_id=$1 and created_at > $2 and not (content ? 'driveSync')`, [r.thread_id, started])).rows
    const G2 = await import('./folders/git.js')
    const headNow = await G2.head(own.folder.repo_path, own.folder.default_branch)
    if (row?.state === 'on' && !n && headNow === head && row.synced_commit === head) {
      await c.query(`update pro_drive_syncs set state='archived', archived_at=now(), archived_commit=$2, purge_at=now() + ($3::numeric * interval '1 day'), archive_requested_at=null,
                     archive_try=null, purge_try=null, purge_paused_at=null, notice_at=null, updated_at=now() where thread_id=$1`, [r.thread_id, head, L0.graceDays])
      marked = true
    }
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
  if (!marked) {
    // (something came in meanwhile: it is not over — the days count again from that change, nothing is removed)
    await clearReq()
    console.log(`[drive-sync] archive put off — the project changed during the check thread=${String(r.thread_id).slice(0, 8)}`)
    return { not: true, code: 'changed' }
  }
  await deps.notify(r.by_user, { type: 'drive_archive', title: L('프로젝트를 아카이브했어요', 'Project archived'),
    text: L(`「${clip(thread?.title, 40)}」의 산출물은 이제 구글 드라이브 사본이 원본이에요. 서버 사본은 ${L0.graceDays}일 뒤 지워요. 언제든 되살릴 수 있어요.`,
      `The outputs of "${clip(thread?.title, 40)}" now live on Google Drive. The server's copy goes in ${L0.graceDays} days. You can restore it any time.`),
    url: `/projects/${r.thread_id}?drive=1` }).catch((e) => console.warn('[drive-sync] notice', e.message))
  console.log(`[drive-sync] archived thread=${String(r.thread_id).slice(0, 8)} files=${tree.length}`)
  return { archived: true }
}
// an archive that could not be done now: tried again with the next daily look; the owner hears of a reason once (again when it changes)
async function tried(r, code, problems) {
  // (what the check found is shown where it is fixed: a copy changed on Drive among 「드라이브에서 바뀐 파일」 — 「서버 판으로 덮기」; a copy gone
  // from Drive is made again on the next pass)
  for (const p of problems) {
    if (['md5', 'size'].includes(p.why)) await q(`update pro_drive_sync_files set state='drive_changed', reason=null where thread_id=$1 and path=$2 and origin='lite'`, [r.thread_id, p.path])
    else if (['missing', 'trashed'].includes(p.why)) await q(`update pro_drive_sync_files set state='failed', reason=$3 where thread_id=$1 and path=$2`, [r.thread_id, p.path, p.why])
  }
  const key = reasonKey(problems, code)
  const line = code === 'verify' || code === 'connection' ? problemsLine(problems) : code
  const was = r.archive_try?.key
  await q(`update pro_drive_syncs set archive_requested_at=null, archive_try=$2::jsonb, updated_at=now() where thread_id=$1`,
    [r.thread_id, JSON.stringify({ at: new Date().toISOString(), code, key, line, files: problems.slice(0, 20) })])
  if (was !== key && (code === 'verify' || code === 'connection')) {
    const [t] = await q('select title from pro_threads where id=$1', [r.thread_id])
    await deps.notify(r.by_user, { type: 'drive_archive', title: L('아카이브하지 못했어요', 'Not archived'),
      text: L(`「${clip(t?.title, 40)}」 — ${line}. 서버 사본은 그대로예요.`, `"${clip(t?.title, 40)}" — ${line}. The server's copy stays.`), url: `/projects/${r.thread_id}?drive=1` }).catch(() => {})
  }
  console.log(`[drive-sync] not archived thread=${String(r.thread_id).slice(0, 8)} code=${code} ${line}`)
  return { not: true, code, problems }
}

// After the grace days (the lease held, under the company's purge lock): the same check again, then the server's copy goes. → {purged} | {kept, code}
export async function purgeOne(r) {
  if (r.state !== 'archived' || r.purged_at) return { kept: true, code: 'state' }
  const own = await ownFolder(r.thread_id).catch(() => ({}))
  if (!own.folder) { await q('update pro_drive_syncs set purged_at=now() where thread_id=$1', [r.thread_id]); return { purged: true, nothing: true } }
  const { tree } = await treeOf(own.folder)
  let v
  try {
    const { G, read } = await connection(r, { write: false })
    const { root, listing } = await driveListing(G, r, read)
    v = verifyCopy({ tree, rows: await fileRows(r.thread_id), listing, root })
  } catch { v = { ok: false, problems: [{ path: '', why: 'connection' }] } }
  if (!v.ok) {
    const key = reasonKey(v.problems, 'purge')
    if (r.purge_try?.key !== key) {
      const [t] = await q('select title from pro_threads where id=$1', [r.thread_id])
      await deps.notify(r.by_user, { type: 'drive_archive', title: L('드라이브 사본이 서버 사본과 달라요', "The Drive copy doesn't match"),
        text: L(`「${clip(t?.title, 40)}」 — ${problemsLine(v.problems)} · 서버 사본으로 되살리거나 드라이브를 확인해 주세요. 서버 사본은 지우지 않았어요.`,
          `"${clip(t?.title, 40)}" — ${problemsLine(v.problems)} · Restore from the server's copy or check Drive. The server's copy was not removed.`), url: `/projects/${r.thread_id}?drive=1` }).catch(() => {})
    }
    await q(`update pro_drive_syncs set purge_try=$2::jsonb, updated_at=now() where thread_id=$1`, [r.thread_id, JSON.stringify({ at: new Date().toISOString(), key, line: problemsLine(v.problems), files: v.problems.slice(0, 20) })])
    console.log(`[drive-sync] purge put off thread=${String(r.thread_id).slice(0, 8)} ${problemsLine(v.problems)}`)
    return { kept: true, code: 'verify', problems: v.problems }
  }
  const TR = await import('./folders/trash.js')
  await TR.keepFiledCards(own.folder)
  // (only the copies of what the Drive copy holds now: a card of a file deleted before the archive keeps its own copy — 「만든 때의 내용」)
  const paths = (await fileRows(r.thread_id)).filter((f) => f.kind === 'file' && f.drive_id).map((f) => f.path)
  const stored = await TR.dropStored(own.folder, { except: { thread: r.thread_id, paths }, lenient: (Number(r.purge_try?.tries) || 0) >= 3 })
  await (await import('./folders/projectFolder.js')).purgeFor(r.thread_id)
  await q(`update pro_drive_syncs set purged_at=now(), purge_try=null, updated_at=now() where thread_id=$1`, [r.thread_id])
  console.log(`[drive-sync] server copy removed thread=${String(r.thread_id).slice(0, 8)} files=${tree.length} copies=${stored.removed} kept=${stored.kept}`)
  return { purged: true, stored }
}

// Restore (the lease held): Drive's sync folder as it is now into the project's own folder — one commit; within the grace days on the folder
// that is still there (its history stays), after them into a new one. by: who asked (the commit's author). → {restored, n, skipped} | throws
export const RESTORE_BATCH = { files: 20, bytes: 60 * 1024 * 1024, guessBytes: 5 * 1024 * 1024 }
export async function restoreOne(r0, { by = null } = {}) {
  const r = (await rowOf(r0.thread_id)) || r0
  if (r.state !== 'archived') return { restored: false, already: true }
  const [thread] = await q('select * from pro_threads where id=$1', [r.thread_id])
  if (!thread) throw fail(404, L('프로젝트를 찾지 못했어요.', "I couldn't find that project."))
  const ownerUser = await userOf(thread.user_id)
  const author = by ? await userOf(by.id || by) : ownerUser
  const S = await import('./folders/service.js')
  const PF = await import('./folders/projectFolder.js')
  let own = await ownFolder(r.thread_id).catch(() => ({}))
  // Drive's files as they are now, listed first; then read and put into the folder a batch at a time (never the whole project in memory:
  // RESTORE_BATCH files or bytes — one commit a batch, 「드라이브에서 되살림 (1/3)」)
  let skipped = [], fromServer = false, written = []
  const meta = new Map()
  let listed = null, G = null, token = null
  try {
    ({ G, read: token } = await connection(r, { write: false }))
    const { root, byPath } = await driveListing(G, r, token)
    if (!root || root.trashed) throw Object.assign(new Error('folder gone'), { code: 'drive_folder_gone' })
    listed = byPath
  } catch (e) {
    // (Drive cannot be read: within the grace days the server's copy is still there — that is restored as it is)
    if (!own.folder) throw Object.assign(fail(409, stopOf(e).message, e.code || 'restore_failed'), { why: stopOf(e).message })
    fromServer = true
  }
  if (!own.folder) {
    const f = await PF.createFor(ownerUser, thread)
    own = f ? { folder: f } : await ownFolder(r.thread_id)
  }
  if (listed) {
    const todo = []
    for (const [rel0, m] of listed) {
      const exp = G.DRIVE_EXPORT[m.mimeType]
      todo.push({ rel: exp && !rel0.toLowerCase().endsWith(`.${exp[1]}`) ? `${rel0}.${exp[1]}` : rel0, m, converted: !!exp })
    }
    const batches = []
    let cur = [], bytes = 0
    for (const x of todo) {
      const size = x.m.size ?? RESTORE_BATCH.guessBytes
      if (cur.length && (cur.length >= RESTORE_BATCH.files || bytes + size > RESTORE_BATCH.bytes)) { batches.push(cur); cur = []; bytes = 0 }
      cur.push(x); bytes += size
    }
    if (cur.length) batches.push(cur)
    const session = `drive-restore-${String(r.thread_id).replace(/-/g, '')}`
    for (let i = 0; i < batches.length; i++) {
      const items = []
      for (const x of batches[i]) {
        try {
          const buf = await G.driveBytes(r.by_user, x.m, { token })
          if (!buf) { skipped.push({ path: x.rel, why: 'too_big' }); continue }
          items.push({ path: x.rel, buf })
          meta.set(x.rel, { m: x.m, converted: x.converted })
        } catch (e) { skipped.push({ path: x.rel, why: e.code === 'drive_no_export' ? 'no_export' : 'read' }) }
      }
      if (!items.length) continue
      const up = await S.uploadMany(own.folder, author, items, { label: L('드라이브에서 되살림', 'Restored from Drive'), part: i + 1, parts: batches.length, session })
      written.push(...(up.written || []))
      skipped.push(...(up.refused || []).map((x) => ({ path: x.path, why: x.reason || 'refused' })))
    }
  }
  const { head, tree } = await treeOf(own.folder)
  const rows = await fileRows(r.thread_id)
  const known = new Map(rows.filter((x) => x.kind !== 'dir').map((x) => [x.drive_id, x]))
  if (!fromServer) {
    for (const f of tree) {
      const x = meta.get(f.path)
      if (!x) continue
      const lite = known.has(x.m.id) && known.get(x.m.id).origin === 'lite' && !x.converted
      await q(`insert into pro_drive_sync_files (thread_id, path, kind, drive_id, blob, size, md5, drive_modified, origin, state, reason, synced_at)
               values ($1,$2,'file',$3,$4,$5,$6,$7,$8,'ok',null, now())
               on conflict (thread_id, path) do update set kind='file', drive_id=$3, blob=$4, size=$5, md5=$6, drive_modified=$7, origin=$8, state='ok', reason=null, synced_at=now()`,
      [r.thread_id, f.path, x.m.id, x.converted ? null : f.sha, f.size, x.converted ? null : x.m.md5, x.m.modifiedTime, lite ? 'lite' : 'drive'])
    }
  }
  await q(`update pro_drive_syncs set state='on', archived_at=null, archived_commit=null, purge_at=null, purge_paused_at=null, purged_at=null, purge_try=null, archive_try=null,
           restore_requested_at=null, restore_again=null, restored_at=now(), notice_at=null, synced_commit=null, requested_at=now(), updated_at=now() where thread_id=$1`,
  [r.thread_id])
  await dropOpened(r.thread_id, { all: true }).catch(() => 0)
  console.log(`[drive-sync] restored thread=${String(r.thread_id).slice(0, 8)} files=${written.length} skipped=${skipped.length}${fromServer ? ' (server copy — Drive unreadable)' : ''} head=${String(head).slice(0, 8)}`)
  return { restored: true, n: written.length, skipped, fromServer }
}
async function userOf(id) {
  const p = await deps.person(id)
  return { id: String(id), name: p?.name || 'Process GPT Lite', email: p?.email || 'folders@pgpt-pro.local' }
}

// ---------- a turn in an archived room (lib/agent.js before the project's work; lib/projectForks.js before a fork) ----------
// Restored first, here and now (this server takes the row's lease — waiting a while for another that holds it). → null (go on) or {stop}
// when it could not be restored: the room is told why, with 「다시 시도」; a scheduled run says its name (spec DS-I-16 · DS-I-21).
export async function beforeTurn(user, thread, { schedule = null, fork = false } = {}) {
  if (thread?.kind !== 'project') return null
  const r = await rowOf(thread.id).catch(() => null)
  if (!r || r.state !== 'archived') return null
  await deps.post(user.id, thread.id, { icon: 'refresh', driveSync: { restoring: true }, text: L('드라이브에서 산출물을 되받는 중이에요', 'Bringing the outputs back from Drive') }).catch(() => {})
  try {
    const t0 = Date.now()
    let held = await takeLease(thread.id)
    while (!held && Date.now() - t0 < 90_000) {
      await new Promise((ok) => setTimeout(ok, 1500))
      const now = await rowOf(thread.id)
      if (now?.state !== 'archived') return null
      held = await takeLease(thread.id)
    }
    if (!held) throw fail(409, L('다른 서버가 이 프로젝트를 맞추고 있어요.', 'Another server is working on this project.'), 'busy')
    await underLease(thread.id, held.lease_owner, 'restoring', () => restoreOne(held, { by: user }))
    return null
  } catch (e) {
    const why = e.why || e.message
    let text
    if (schedule) {
      const [s] = await q('select name from pro_schedules where id::text=$1', [String(schedule)]).catch(() => [])
      text = L(`드라이브에서 산출물을 되받지 못해 예약 작업 「${clip(s?.name, 40)}」을 실행하지 못했어요 — ${why}`, `Could not bring the outputs back from Drive, so the scheduled task "${clip(s?.name, 40)}" did not run — ${why}`)
    } else text = fork ? L(`드라이브에서 산출물을 되받지 못해 포크하지 못했어요 — ${why}`, `Could not bring the outputs back from Drive, so no fork was made — ${why}`)
      : L(`드라이브에서 산출물을 되받지 못해 이 말에 답하지 못했어요 — ${why}`, `Could not bring the outputs back from Drive, so this message was not answered — ${why}`)
    await deps.post(user.id, thread.id, { icon: 'refresh', go: 'drive-restore', driveSync: { restoreFailed: true, schedule: schedule || null }, text, failed: true }).catch(() => {})
    console.warn(`[drive-sync] restore before a turn failed thread=${String(thread.id).slice(0, 8)}: ${clip(why, 120)}`)
    return { stop: true, message: text }
  }
}

// ---------- an archived project's file, opened (lib/fileCards.js openFileCard — and the artifacts list, which opens the same way) ----------
// Only a path the sync rows hold, read with the registrant's connection after this person's right to the project; a private, short-lived copy.
// → the card's content with that address, or null (not archived — the folder as before)
export async function openArchived(user, m, c) {
  if (await tableMissing()) return null
  const r = await rowOf(m.thread_id)
  if (!r || r.state !== 'archived') return null
  const t = await deps.project(user.id, m.thread_id)
  if (!t) throw fail(404, L('파일 카드를 찾지 못했어요.', "I couldn't find the file card."))
  const rel = String(c.projectFile?.path || '')
  const [f] = rel ? await q(`select 1 from pro_drive_sync_files where thread_id=$1 and path=$2 and kind='file' and drive_id is not null`, [r.thread_id, rel]) : []
  if (!f) {
    // (a file deleted from the project's folder before the archive: its card's own copy, as before — chat-artifacts 「…폴더의 파일이다」)
    if (c.url) return { ...c, folder: undefined, opened: true, projectGone: true }
    throw fail(410, L('이 파일은 프로젝트 폴더에서 지워졌어요(또는 옮겨졌어요).', 'This file was deleted from the project folder (or moved).'))
  }
  return openPath(r, rel, { name: c.name, openerId: user.id })
}
export async function openFile(user, threadId, rel) {
  const { thread } = await projectOf(user, threadId)
  if (await tableMissing()) throw unavailable()
  const r = await rowOf(thread.id)
  if (!r || r.state !== 'archived') throw fail(404, L('아카이브한 파일이 아니에요.', 'That is not an archived file.'), 'not_archived')
  return openPath(r, String(rel || ''), { openerId: user.id })
}
// Opening archived files: how many downloads at once (each up to 50 MB through the app server)
export const OPEN_LIMITS = () => ({ person: Math.max(1, Math.floor(num('PRO_DRIVE_OPEN_PERSON', 1))), company: Math.max(1, Math.floor(num('PRO_DRIVE_OPEN_COMPANY', 4))),
  waitMs: num('PRO_DRIVE_OPEN_WAIT_MS', 10_000) })
// a slot of the person's and of the company's (pg_try_advisory_lock on a connection of its own, held while fn runs — any server sees it)
async function withOpenSlot(userId, fn) {
  const L0 = OPEN_LIMITS()
  const c = await pool.connect()
  const held = []
  const take = async (keys) => { for (const k of keys) if ((await c.query('select pg_try_advisory_lock(hashtext($1)) as ok', [k])).rows[0]?.ok) { held.push(k); return true } return false }
  try {
    const t0 = Date.now()
    const mine = Array.from({ length: L0.person }, (_, i) => `pgl-drive-open:${T()}:${userId || 'anyone'}:${i}`)
    const company = Array.from({ length: L0.company }, (_, i) => `pgl-drive-open:${T()}:company:${i}`)
    let got = { person: false, company: false }
    for (;;) {
      if (!got.person) got.person = await take(mine)
      if (got.person && !got.company) got.company = await take(company)
      if (got.person && got.company) break
      if (Date.now() - t0 >= L0.waitMs) {
        throw fail(429, got.person ? L('지금 이 회사에서 드라이브 사본을 여는 일이 많아요. 잠시 뒤 다시 열어 주세요.', 'Many Drive copies are being opened in this company right now. Please open it again in a moment.')
          : L('앞의 파일을 드라이브에서 받는 중이에요. 그게 끝난 뒤 다시 열어 주세요.', 'An earlier file is still coming from Drive. Open this one once it is done.'), 'drive_open_busy')
      }
      await new Promise((ok) => setTimeout(ok, 300))
    }
    return await fn()
  } finally {
    for (const k of held) await c.query('select pg_advisory_unlock(hashtext($1))', [k]).catch(() => {})
    c.release()
  }
}
async function openPath(r, rel, { name = '', openerId = null } = {}) {
  const [f] = rel ? await q(`select * from pro_drive_sync_files where thread_id=$1 and path=$2 and kind='file'`, [r.thread_id, rel]) : []
  if (!f?.drive_id) throw fail(404, L('파일을 찾지 못했어요.', "I couldn't find that file."))
  const G = await deps.google()
  let token
  try { token = await deps.readToken(r.by_user) } catch {
    const who = (await deps.person(r.by_user))?.name || L('켠 사람', 'the person who turned it on')
    throw fail(409, L(`${who}의 Google 연결 문제로 드라이브 사본을 열 수 없어요.`, `The Drive copy cannot be opened: a problem with ${who}'s Google connection.`), 'google_connection')
  }
  const m = await G.driveMeta(r.by_user, { fileId: f.drive_id }, { token }).catch((e) => { throw fail(502, G.driveRefusal(e).message, 'drive_error') })
  if (!m || m.trashed) {
    throw fail(410, r.purged_at ? L('드라이브에서 이 파일을 찾지 못했어요.', "This file can't be found on Drive.")
      : L('드라이브 사본이 사라졌어요 — 서버 사본으로 되살려 주세요.', 'The Drive copy is gone — restore from the server copy.'), 'drive_copy_gone')
  }
  const PS = await import('./privateStore.js')
  const S = await import('./folders/service.js')
  const fileName = name || path.posix.basename(rel)
  // (the same version opened again — Drive's MD5, or for a Google format its id and change time — reuses the private copy: nothing is downloaded)
  const ver = m.md5 || crypto.createHash('sha1').update(`${m.id}:${m.modifiedTime || ''}`).digest('hex').slice(0, 32)
  const key = `drive/${PS.seg(T())}/${String(r.thread_id).toLowerCase()}/${ver}/file.${PS.extOf(fileName)}`
  if (!(await PS.exists(key).catch(() => false))) {
    // a download of up to 50 MB on the app server: one at a time a person, OPEN_LIMITS().company at a time a company — shared locks of the
    // database (every server sees them); a slot waited for a little, then said
    await withOpenSlot(openerId, async () => {
      const buf = await G.driveBytes(r.by_user, m, { token })
      if (!buf) throw fail(413, L('50MB 보다 큰 파일은 여기서 열 수 없어요.', "Files over 50 MB can't be opened here."))
      await PS.put(key, buf, S.MIME[PS.extOf(fileName)] || 'application/octet-stream')
    })
  }
  const url = await PS.signedUrl(key, 600)
  return { name: fileName, url, opened: true, readOnly: true, fromDrive: { archived: true, path: rel }, folder: undefined, projectGone: undefined }
}

// The private copies an opening made (drive/<tenant>/<project>/…): kept OPENED_DAYS (1) for a second look, then removed by the daily look; all
// of them once the project is restored (its folder opens again). → how many went
export const OPENED_MS = () => num('PRO_DRIVE_OPENED_HOURS', 24) * 3600_000
export async function dropOpened(threadId, { all = false } = {}) {
  const PS = await import('./privateStore.js')
  const prefix = `drive/${PS.seg(T())}/${String(threadId).toLowerCase()}/`
  const keys = (await q(`select name from storage.objects where bucket_id=$1 and starts_with(name, $2) and ($3 or created_at < now() - ($4::bigint * interval '1 millisecond'))`,
    [PS.BUCKET, prefix, !!all, OPENED_MS()]).catch(() => [])).map((x) => x.name)
  if (!keys.length) return 0
  const { admin } = await import('./supa.js')
  const { error } = await admin.storage.from(PS.BUCKET).remove(keys)
  if (error) { console.warn('[drive-sync] opened copies', String(error.message).slice(0, 80)); return 0 }
  return keys.length
}

// ---------- the worker's kick (lib/driveSyncWorker.js listens) ----------
let kicker = null
export const onKick = (fn) => { kicker = fn }
export function kick() { try { kicker?.() } catch { /* the worker runs on its own beat anyway */ } }
export { underLease }

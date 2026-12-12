// 「GitHub 와 동기화」 — a folder whose source is a GitHub repository (spec openspec/specs/folder-github-sync, change
// openspec/changes/folder-github-source). It is an ordinary managed folder (variations, seats, the index, agents over /api/git, the
// trash — all as they are) with two differences:
//   1. its main IS the GitHub branch: the same commits, the same ids. Registration takes the branch's commit as it is, one deep (no past
//      history, nothing left out — so what a snapshot would have left out is shown first and the owner agrees), and every later pull
//      takes the new commits whole, so a push is always a fast-forward of what GitHub has.
//   2. a person moves it: 「GitHub 에서 받기」 (editors — fast-forward only; both sides changed → 409 and said why) and 「GitHub 로
//      올리기」 (the owner who registered it — main to the registered branch, never forced, the outgoing commits looked at first).
// Whose GitHub: the person who registered the folder (origin.by — user's decision 2026-12-06). Their 「연결」 token is read from their vault
// at the moment of each fetch or push, server-side, and never stored with the folder, in its git data, on a command line or in a log.
// Agents never touch GitHub: they work in variations as always, a variation merged into main is the way in, and a person pushes main.
// What the folder knows of GitHub lives in its row (settings.origin — every server reads it) and in one hidden ref per branch,
// refs/pgl-upstream/tip/<branch> (the GitHub commit main last matched — gitHttp.js hides refs/pgl-upstream from every token).
import fs from 'node:fs/promises'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { q } from '../supa.js'
import { L } from '../lang.js'
import * as G from './git.js'
import * as S from './service.js'
import * as SECRETS from './secrets.js'
import { broughtIn } from './sources.js'
import { gitPart } from '../gitPart.js'
import { emit } from '../bus.js'
import { reindex } from './indexer.js'
import * as IMP from './gitImport.js'

export const HIDDEN = 'refs/pgl-upstream'
export const tipRef = (branch) => `${HIDDEN}/tip/${branch}`
export const inRef = (branch) => `${HIDDEN}/in/${branch}`
// PRO_FOLDERS_SYNC=0 turns 「GitHub 와 동기화」 off (「한 번 가져오기」 stays)
export const syncOn = () => process.env.PRO_FOLDERS_SYNC !== '0' && IMP.importOn()
// how often opening a folder may ask GitHub for its branch's tip (ls-remote only — nothing is fetched)
export const LIMITS = { checkMs: 5 * 60_000, githubFileBytes: 100 * 1024 * 1024 }
// (tests: the time a pull or push may run before it shows as stopped)
const BUSY = new Set(['pulling', 'pushing'])
// (its own: gitImport.js imports this file, so nothing of it is read while the two load)
const err = (status, message, code, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...extra })
const fold = (s) => String(s || '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/https?:\/\/[^\s/@]+@/g, 'https://')

// ---------- what the page sees ----------
const busyOf = (o, at = Date.now()) => !!(o?.sync && BUSY.has(o.sync.state) && at - Date.parse(o.sync.beat || 0) <= IMP.LIMITS.stallMs)
// the sync parts of IMP.originView (no git here — statusOf adds the counts)
export function viewOf(o, at = Date.now()) {
  const busy = busyOf(o, at)
  const sy = o.sync || {}
  return {
    registrant: o.by ? { id: String(o.by), name: o.by_name || null } : null,
    review: o.state === 'review' ? { sha: o.fetched || null, notes: o.notes || null } : null,
    notes: o.notes || null, consent: o.consent || null, upstream: o.upstream || o.commit || null,
    sync: { state: busy ? sy.state : 'idle', by_name: busy ? sy.by_name || null : null, code: busy ? null : sy.code || null, error: busy ? null : sy.error || null, at: sy.at || null },
    pulled_at: o.pulled_at || null, pulled_by_name: o.pulled_by_name || null, pushed_at: o.pushed_at || null, pushed_by_name: o.pushed_by_name || null,
    checked_at: o.checked_at || null, remote_tip: o.remote_tip || null,
  }
}

// the counts and the band's state — 올릴 것 (main's commits GitHub has not got) · 받을 것 (GitHub's commits main has not got, when
// known: counted here when they were fetched, else GitHub's own compare), and who may press what
export async function statusOf(folder, view, { user = null, role = null } = {}) {
  const o = folder.settings?.origin
  if (!o || o.mode !== 'sync') return view
  // (a skill's 받기: those who may merge it — its author and the owners of agents using it, openspec/changes/knowledge-types 결정 6)
  const pullOk = folder.kind === 'skill' ? !!user && await (await import('./skills.js')).canMerge(folder, user).catch(() => false) : !!role && S.RANK[role] >= S.RANK.editor
  const may = { pull: pullOk && !!o.commit, push: !!user && role === 'owner' && String(o.by) === String(user.id) && !!o.commit,
    relink: role === 'owner' && !!user && String(o.by) !== String(user.id), consent: role === 'owner' }
  if (!o.commit) return { ...view, may }
  const repo = folder.repo_path
  const tip = await G.head(repo, tipRef(o.branch))
  const main = await G.head(repo, 'refs/heads/main')
  const ahead = tip && main ? Number((await G.git(repo, ['rev-list', '--count', main, `^${tip}`], { check: false })).trim()) || 0 : 0
  let behind = 0
  const remote = o.remote_tip
  if (remote && remote !== tip) {
    const known = (await G.git(repo, ['cat-file', '-t', remote], { check: false })).trim() === 'commit'
    behind = known && tip ? Number((await G.git(repo, ['rev-list', '--count', remote, `^${tip}`], { check: false })).trim()) || null : (Number.isFinite(o.behind_hint) && o.behind_hint > 0 ? o.behind_hint : null)
  }
  const pending = remote && remote !== tip
  // (the band's state — never the import's own `state`, which stays 'done')
  const band = view.sync?.state !== 'idle' ? view.sync.state : ahead && pending ? 'diverged' : ahead ? 'ahead' : pending ? 'behind' : 'synced'
  const last = [o.pushed_at, o.pulled_at, o.at].filter(Boolean).sort().pop() || null
  return { ...view, upstream: tip || view.upstream, ahead, behind, pending: !!pending, band, last_sync: last, may }
}

// ---------- the registrant and their connection ----------
// The person whose GitHub connection the folder uses: its registrant (origin.by), while they are still one of its owners
async function registrant(folder) {
  const o = folder.settings.origin
  const [m] = await q(`select role from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2`, [folder.id, String(o.by || '')])
  if (m?.role !== 'owner') {
    throw err(409, L('지식을 등록한 사람이 이제 이 지식의 소유자가 아니에요 — 소유자가 「내 GitHub 연결로 바꾸기」를 해 주세요.', "The person who registered this knowledge is no longer its owner — an owner should press “Use my GitHub connection”."), 'gh_registrant_gone', { relink: true })
  }
  return { id: String(o.by), name: o.by_name || null }
}
const specOf = (o) => ({ host: o.host, owner: o.owner, repo: o.repo, full: o.full, web: o.web })
// what a failed talk with GitHub means, said about the registrant's connection (the presser may be someone else)
function connectionFailure(e, token, reg, user, what) {
  const f = IMP.remoteFailure(e, token, what)
  if (f.code !== 'gh_no_access') return f
  const me = user && String(user.id) === String(reg.id)
  if (!token) {
    return err(409, me ? L('GitHub 연결이 없어 이 비공개 저장소를 볼 수 없어요 — 「설정 › 연결 › GitHub」에서 토큰을 넣어 주세요.', "There's no GitHub connection to see this private repository — add a token in Settings › Connections › GitHub.")
      : L(`지식을 등록한 ${reg.name || '사람'}의 GitHub 연결이 없어요. 그분이 다시 연결하거나, 소유자가 「내 GitHub 연결로 바꾸기」를 해 주세요.`, `${reg.name || 'The person who registered this folder'} has no GitHub connection. They can connect again, or an owner can press “Use my GitHub connection”.`),
    'gh_no_connection', { needsToken: me, relink: !me })
  }
  return err(403, me ? L('내 GitHub 연결로 이 저장소를 볼 수 없어요 — 토큰이 만료됐거나 이 저장소 권한이 없어요. 「설정 › 연결 › GitHub」에서 다시 연결해 주세요.', "Your GitHub connection can't see this repository — the token expired or has no access to it. Connect again in Settings › Connections › GitHub.")
    : L(`지식을 등록한 ${reg.name || '사람'}의 GitHub 연결로 이 저장소를 볼 수 없어요(만료됐거나 권한이 없어요). 그분이 다시 연결하거나, 소유자가 「내 GitHub 연결로 바꾸기」를 해 주세요.`, `${reg.name || 'The registrant'}'s GitHub connection can't see this repository (expired or no access). They can connect again, or an owner can press “Use my GitHub connection”.`),
  'gh_no_access', { needsToken: me, relink: !me })
}

// ---------- registration (gitImport.js job → here) ----------
// the size a fetch into the folder's own repository brought so far: the packs git is writing (tmp_pack_*) — the rest of the folder is not
// counted (a fetch under fetch.unpackLimit objects writes loose ones: small by definition)
async function incomingBytes(repo) {
  const dir = path.join(repo, '.git', 'objects', 'pack')
  let n = 0
  for (const f of await fs.readdir(dir).catch(() => [])) if (f.startsWith('tmp_')) n += (await fs.stat(path.join(dir, f)).catch(() => ({ size: 0 }))).size
  return n
}
const UNIT = { bytes: 1, KiB: 1024, MiB: 1024 * 1024, GiB: 1024 ** 3 }
// one branch of GitHub into one hidden ref of the folder's repository (depth 1 at registration, whole afterwards), stopped past the size
// (the import's limit — PRO_FOLDERS_IMPORT_MAX_MB), the time, or the folders' disk going below what an import leaves free — objects
// checked as they arrive, nothing of the host's git configuration, the token as a header only (gitImport.js). Every blob comes: a synced
// folder's commits are GitHub's own and keep what a snapshot would leave out once its owner agreed — a partial fetch (gitImport.js
// fetchSnapshot) would leave the folder's own repository without the blobs its files are.
async function fetchInto(repo, t, branch, dest, token, { depth = 0, onProgress = () => {} } = {}) {
  const ctl = {}
  let got = 0, pct = 0, phase = 'remote'
  const watch = setInterval(async () => {
    const n = await incomingBytes(repo)
    got = Math.max(got, n)
    if (n > IMP.LIMITS.maxBytes) ctl.stop?.('size')
    if (await IMP.diskLow()) ctl.stop?.('disk')
  }, 1000)
  const onErr = (s) => {
    for (const piece of s.split(/[\r\n]+/)) {
      const r = /Receiving objects:\s+(\d+)%.*?(?:,\s+([\d.]+)\s+(bytes|KiB|MiB|GiB))?/.exec(piece)
      if (r) { phase = 'receive'; pct = Number(r[1]); if (r[2]) got = Math.max(got, Math.round(Number(r[2]) * UNIT[r[3]])) }
      const d = /Resolving deltas:\s+(\d+)%/.exec(piece)
      if (d) { phase = 'deltas'; pct = Number(d[1]) }
    }
    if (got > IMP.LIMITS.maxBytes) ctl.stop?.('size')
    onProgress({ phase, pct, bytes: got })
  }
  try {
    await IMP.runGit(repo, [...IMP.remoteArgs(t), 'fetch', '--progress', '--no-tags', '--no-write-fetch-head', ...(depth ? [`--depth=${depth}`] : []), t.git, `+refs/heads/${branch}:${dest}`],
      { env: IMP.remoteEnv(token), timeoutMs: IMP.LIMITS.timeoutMs, onErr, ctl })
  } catch (e) {
    // (a fetch stopped part way leaves its pack behind: gone with it)
    for (const f of await fs.readdir(path.join(repo, '.git', 'objects', 'pack')).catch(() => [])) if (f.startsWith('tmp_')) await fs.rm(path.join(repo, '.git', 'objects', 'pack', f), { force: true }).catch(() => {})
    throw e
  } finally { clearInterval(watch) }
  return (await G.git(repo, ['rev-parse', '--verify', `${dest}^{commit}`])).trim()
}

const LFS_HEAD = 'version https://git-lfs.github.com/spec/'
// What the branch's commit holds that a snapshot (「한 번 가져오기」) would have left out — a sync folder keeps it all (its commit ids are
// GitHub's), so it is said before it goes in: links, submodules, .gitmodules · .lfsconfig, git control paths, secret file names, files over
// 50MB, keys of a sure shape in a text (the champion folders' rules — secrets.js), and LFS pointers (kept as the small texts they are).
// → {files, bytes, notes: {total, by: {reason: n}, paths: [{path, reason, line?}] (50 at most)}} — over the limits (files · bytes) refused
export async function survey(repo, ref) {
  const out = await G.git(repo, ['ls-tree', '-r', '-l', '-z', '--full-tree', ref])
  const found = [], blobs = []
  let files = 0, bytes = 0
  for (const line of out.split('\0').filter(Boolean)) {
    const tab = line.indexOf('\t')
    const [mode, type, sha, size] = line.slice(0, tab).split(/\s+/)
    const p = line.slice(tab + 1)
    const e = { path: p, mode, type, sha, size: Number(size) || 0 }
    if (type === 'commit') { found.push({ path: p, reason: 'submodule' }); continue }
    files++; bytes += e.size
    const reason = SECRETS.structureOf(e) || (gitPart(p) ? 'path' : null) || (SECRETS.groupOf(p) === 'secret' ? 'name' : null) || (e.size > SECRETS.LIMITS.largeFileBytes ? 'large' : null)
    if (reason) found.push({ path: p, reason })
    else if (e.size <= SECRETS.TEXT_MAX) blobs.push(e)
  }
  if (files > IMP.LIMITS.maxFiles) {
    throw err(413, L(`파일이 너무 많아요(${files.toLocaleString()}개) — 한 번에 ${IMP.LIMITS.maxFiles.toLocaleString()}개까지 받아요.`, `Too many files (${files.toLocaleString()}) — up to ${IMP.LIMITS.maxFiles.toLocaleString()} are taken at a time.`), 'gh_too_many')
  }
  if (bytes > IMP.LIMITS.maxBytes) {
    throw err(413, L(`파일을 모두 합친 크기가 ${IMP.fmtBytes(bytes)}예요 — 한 번에 ${IMP.fmtBytes(IMP.LIMITS.maxBytes)}까지 받아요.`, `The files come to ${IMP.fmtBytes(bytes)} together — up to ${IMP.fmtBytes(IMP.LIMITS.maxBytes)} is taken at a time.`), 'gh_too_big')
  }
  const bySha = new Map()
  for (const e of blobs) { if (!bySha.has(e.sha)) bySha.set(e.sha, []); bySha.get(e.sha).push(e.path) }
  const hits = new Map(), lfs = new Set()
  await G.catBatch(repo, [...bySha.keys()], (sha, buf) => {
    const hit = SECRETS.blockIn(buf)
    if (hit) hits.set(sha, hit)
    else if (buf.length < 1024 && buf.subarray(0, LFS_HEAD.length).toString('latin1') === LFS_HEAD) lfs.add(sha)
  }, { timeout: IMP.LIMITS.timeoutMs })
  for (const [sha, paths] of bySha) {
    for (const p of paths) {
      if (hits.has(sha)) found.push({ path: p, reason: 'shape', shape: hits.get(sha).reason, line: hits.get(sha).line })
      else if (lfs.has(sha)) found.push({ path: p, reason: 'lfs' })
    }
  }
  const by = {}
  for (const x of found) by[x.reason] = (by[x.reason] || 0) + 1
  return { files, bytes, lfs: by.lfs || 0, notes: { total: found.length, by, paths: found.slice(0, 50) } }
}

// main becomes the GitHub commit, in the folder's writer's turn: only while it is still the empty commit the folder was made with and no
// variation stands on it (nothing was made in it meanwhile)
async function landRegistered(folder, o, sha) {
  const repo = folder.repo_path
  const head = await G.head(repo, 'refs/heads/main')
  const [{ n }] = await q('select count(*)::int as n from pro_folder_variations where folder_id=$1', [folder.id])
  if (head !== o.local || n) {
    throw err(409, L('등록하는 동안 이 지식에 다른 파일이나 변형이 생겨 그만뒀어요. 새 동기화 지식으로 다시 등록해 주세요.', 'Other files or a variation came into this knowledge during the registration, so it stopped. Register a new synced knowledge again.'), 'gh_diverged')
  }
  // (the work tree had nothing of its own: the empty first commit — now the branch's files, links and submodules as plain files and
  // empty folders, the server's own neutral attributes — service.js CHAMPION_ATTRIBUTES — so no filter of the repository runs)
  await G.git(repo, ['reset', '-q', '--hard', sha])
  await G.git(repo, ['update-ref', tipRef(o.branch), sha])
}

async function afterLand(folder, slug) {
  await S.touch(folder)
  const fresh = await S.folderById(folder.id)
  // (the file list is the index's rows: the members are told once those are written — told earlier, a screen that reloads at once
  // lists the few rows written so far; the cards go on behind)
  if (fresh) await reindex(fresh).catch((e) => console.warn('[folders/github] index', e.message))
  for (const m of await S.members(folder.id).catch(() => [])) if (m.type === 'user') emit(m.id, 'folders', { slug })
}

// the registration job (gitImport.js job, in its slot and run): fetch one deep → look → wait for the owner when something was found,
// else main := that commit. set: gitImport's state writer (a newer run or the trash ends this one); aside: what the job set aside of the
// folders' disk (gitImport.js room)
export async function registerJob(folder, o, set, { aside = 0 } = {}) {
  const spec = specOf(o)
  const reg = { id: String(o.by), name: o.by_name || null }
  const token = await IMP.tokenOf(reg, spec)
  await set({ state: 'fetching', progress: { phase: 'remote', pct: 0, bytes: 0 } })
  let last = 0
  let sha
  try {
    sha = await fetchInto(folder.repo_path, IMP.transport(spec), o.branch, tipRef(o.branch), token, { depth: 1, onProgress: (progress) => {
      if (Date.now() - last < 1000) return
      last = Date.now()
      IMP.setOrigin(folder.id, o.run, { progress }).catch(() => {})
    } })
  } catch (e) { throw e.status ? e : connectionFailure(e, token, reg, reg, 'fetch') }
  await set({ state: 'checking', progress: null })
  const seen = await survey(folder.repo_path, tipRef(o.branch))
  const facts = { fetched: sha, files: seen.files, bytes: seen.bytes, lfs: seen.lfs, notes: seen.notes }
  if (seen.notes.total) {
    // what a snapshot would have left out: nothing goes in before an owner says so (consent below) — the commit waits in the hidden ref
    await set({ state: 'review', ...facts, error: null, progress: null })
    for (const m of await S.members(folder.id).catch(() => [])) if (m.type === 'user') emit(m.id, 'folders', { slug: folder.slug })
    return
  }
  // (the files on disk: room for them, now that their size is known — the commit is already in the folder's repository)
  await IMP.room(seen.bytes, aside)
  await set({ state: 'saving', ...facts })
  await S.serial(folder.id, () => landRegistered(folder, o, sha))
  // (the new item's type from this first content, in the import's turn — gitImport.js applyType; the same item goes on syncing)
  await IMP.applyType(folder.id)
  // (the index before 「done」: a screen that reloads when it sees 「done」 lists every file)
  await afterLand(folder, folder.slug)
  await set({ state: 'done', commit: sha, upstream: sha, remote_tip: sha, local: sha, at: IMP.now(), checked_at: IMP.now(), error: null, progress: null, imports: 1 })
}

// 「그래도 동기화」: an owner agrees to what the registration found (the commit they were shown — sha) → main := that commit
export async function consent(folder, user, role, { sha } = {}) {
  const o = folder.settings?.origin
  if (o?.mode !== 'sync' || o.state !== 'review') throw err(409, L('확인을 기다리는 등록이 아니에요.', "This isn't a registration waiting for a confirmation."), 'gh_no_review')
  if (role !== 'owner') throw err(403, L('등록 확인은 지식 소유자만 할 수 있어요.', 'Only a knowledge item owner can confirm the registration.'), 'gh_owner_only')
  if (!sha || sha !== o.fetched) throw err(409, L('확인한 것과 받은 판이 달라요. 화면을 새로 고쳐 다시 확인해 주세요.', 'What you checked differs from what was received. Reload and check again.'), 'gh_review_moved')
  const run = IMP.newRun()
  const [row] = await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', (settings->'origin') || $3::jsonb)
                         where id=$1 and settings->'origin'->>'run' = $2 and settings->'origin'->>'state' = 'review' and ${S.notTrashed('pro_folders')} returning id`,
  [folder.id, o.run, JSON.stringify({ run, state: 'saving', beat: IMP.now(), consent: { by: String(user.id), by_name: user.name || null, at: IMP.now(), sha } })])
  if (!row) throw err(409, L('다른 사람이 먼저 확인했어요.', 'Someone else confirmed it first.'), 'gh_busy')
  const set = async (patch) => { const x = await IMP.setOrigin(folder.id, run, patch); if (!x) throw err(409, L('지식이 그 사이 바뀌었어요.', 'The knowledge changed meanwhile.'), 'gh_busy'); return x }
  try {
    await S.serial(folder.id, () => landRegistered(folder, { ...o, run }, sha))
  } catch (e) {
    await IMP.setOrigin(folder.id, run, { state: 'failed', error: e.status ? e.message : L('넣지 못했어요. 다시 해 주세요.', "Couldn't put it in. Please try again."), code: e.code || null }).catch(() => {})
    throw e
  }
  await set({ state: 'done', commit: sha, upstream: sha, remote_tip: sha, local: sha, at: IMP.now(), checked_at: IMP.now(), error: null, imports: 1 })
  await afterLand(folder, folder.slug)
  return { ok: true, commit: sha }
}

// 「한 번 가져오기로 바꾸기」: the registration becomes a snapshot import (gitImport.js) — the hidden ref and its shallow mark go, a new run
// takes the branch's files the way a snapshot does (what it leaves out, left out)
export async function toSnapshot(folder, user, role) {
  const o = folder.settings?.origin
  if (o?.mode !== 'sync' || o.commit || !['review', 'failed'].includes(IMP.originView(o).state)) throw err(409, L('등록을 마치기 전의 동기화 지식만 바꿀 수 있어요.', 'Only a synced knowledge not yet registered can be changed.'), 'gh_no_review')
  if (role !== 'owner') throw err(403, L('지식 소유자만 바꿀 수 있어요.', 'Only a knowledge item owner can change it.'), 'gh_owner_only')
  const repo = folder.repo_path
  await S.serial(folder.id, async () => {
    await G.git(repo, ['update-ref', '-d', tipRef(o.branch)], { check: false })
    // (the commit is unreachable now: its shallow mark too — the folder's history starts at its own first commit again)
    if (!(await G.git(repo, ['for-each-ref', '--format=%(refname)', HIDDEN], { check: false })).trim()) await fs.rm(path.join(repo, '.git', 'shallow'), { force: true })
  })
  const [row] = await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', ((settings->'origin') - 'mode' - 'notes' - 'fetched' - 'files' - 'bytes' - 'lfs') || $3::jsonb)
                         where id=$1 and settings->'origin'->>'run' is not distinct from $2 and ${S.notTrashed('pro_folders')} returning *`,
  [folder.id, o.run || null, JSON.stringify({ state: 'failed', switched_at: IMP.now(), error: null })])
  if (!row) throw err(409, L('지식이 그 사이 바뀌었어요.', 'The knowledge changed meanwhile.'), 'gh_busy')
  return IMP.pull(row, user)
}

// ---------- pull and push: one at a time per folder (origin.sync.run) ----------
async function claim(folder, user, state) {
  const run = IMP.newRun()
  const [row] = await q(`update pro_folders set settings = jsonb_set(settings, '{origin,sync}', coalesce(settings->'origin'->'sync', '{}'::jsonb) || $2::jsonb)
                         where id=$1 and ${S.notTrashed('pro_folders')} and settings->'origin'->>'mode' = 'sync' and settings->'origin'->>'state' = 'done'
                           and (coalesce(settings->'origin'->'sync'->>'state', 'idle') not in ('pulling', 'pushing')
                                or coalesce(settings->'origin'->'sync'->>'beat', '1970-01-01')::timestamptz < now() - make_interval(secs => $3))
                         returning id`, [folder.id, JSON.stringify({ run, state, beat: IMP.now(), by: String(user.id), by_name: user.name || null, code: null, error: null }), IMP.LIMITS.stallMs / 1000])
  if (!row) throw err(409, L('지금 GitHub 와 주고받는 중이에요. 끝나면 다시 해 주세요.', "It's talking with GitHub now. Please try again once it's done."), 'gh_busy')
  return run
}
// one write of a pull's or push's outcome (top: origin's own fields · sync: origin.sync's), only while this run is the folder's
async function write(folderId, run, { top = {}, sync = {} } = {}) {
  const [row] = await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', (settings->'origin') || $3::jsonb
                           || jsonb_build_object('sync', coalesce(settings->'origin'->'sync', '{}'::jsonb) || $4::jsonb))
                         where id=$1 and settings->'origin'->'sync'->>'run' = $2 and ${S.notTrashed('pro_folders')} returning settings->'origin' as origin`,
  [folderId, run, JSON.stringify(top), JSON.stringify({ beat: IMP.now(), ...sync })])
  return row?.origin || null
}
// the branch's tip on GitHub now (ls-remote of that one branch), with the registrant's connection
async function remoteTip(o, token, reg, user) {
  let heads
  try { heads = await IMP.lsRemote(IMP.transport(specOf(o)), token) } catch (e) { throw connectionFailure(e, token, reg, user, 'probe') }
  const sha = heads.branches.get(o.branch)
  if (!sha) throw err(400, L(`브랜치 ‘${o.branch}’가 GitHub 에 없어요.`, `The branch ‘${o.branch}’ is no longer on GitHub.`), 'gh_no_branch')
  return sha
}
// (git's answer is its exit code — G.git reads output only)
const isAncestor = (repo, a, b) => new Promise((res) => execFile('git', [...G.baseArgs(), 'merge-base', '--is-ancestor', a, b], { cwd: repo, env: G.gitEnv() }, (e) => res(!e)))
const dirty = async (repo) => !!(await G.git(repo, ['status', '--porcelain', '--untracked-files=normal'], { check: false })).trim()
const DIVERGED = () => err(409, L('GitHub 과 이 지식이 따로 바뀌었어요 — 이 지식에 GitHub 로 올리지 않은 커밋(또는 저장하지 않은 고침)이 있고, GitHub 에도 새 커밋이 있어요. 지금은 앞으로 감기만 하므로 받지 않았어요. 두 쪽을 합치는 받기는 다음 단계에서 열려요 — 지금은 GitHub 쪽 고침을 이 지식에 옮기거나, 이 지식의 고침을 GitHub 에서 먼저 합쳐 주세요.',
  "GitHub and this knowledge changed apart — this knowledge has commits (or unsaved edits) not on GitHub, and GitHub has new commits too. Pulling only fast-forwards for now, so nothing was taken. A pull that merges both sides comes next — for now, bring GitHub's change into this knowledge, or merge this knowledge's change on GitHub first."), 'gh_diverged')

// 「GitHub 에서 받기」 (editors and up — with the registrant's connection): the branch's new commits, fast-forward only. Up to date →
// {upToDate}; both sides changed → 409 (nothing fetched); otherwise the fetch runs behind it → {started, run}
export async function pull(folder, user) {
  const o = folder.settings.origin
  if (busyOf(o)) throw err(409, L('지금 GitHub 와 주고받는 중이에요. 끝나면 다시 해 주세요.', "It's talking with GitHub now. Please try again once it's done."), 'gh_busy')
  const reg = await registrant(folder)
  const token = await IMP.tokenOf(reg, specOf(o))
  const remote = await remoteTip(o, token, reg, user)
  const repo = folder.repo_path
  const tip = await G.head(repo, tipRef(o.branch))
  const main = await G.head(repo, 'refs/heads/main')
  await noteCheck(folder, remote)
  if (remote === tip) return { upToDate: true, commit: tip }
  if (main !== tip || await dirty(repo)) throw DIVERGED()
  const run = await claim(folder, user, 'pulling')
  const p = pullJob(folder, user, reg, run).catch((e) => console.warn('[folders/github] pull', e.message))
  jobs.set(run, p); p.finally(() => jobs.delete(run))
  return { started: true, run }
}
const jobs = new Map()
export const settled = (run) => jobs.get(run) || Promise.resolve()
async function pullJob(folder, user, reg, run) {
  const o = folder.settings.origin
  const repo = folder.repo_path
  try {
    const token = await IMP.tokenOf(reg, specOf(o))
    let last = 0
    let incoming
    try {
      incoming = await fetchInto(repo, IMP.transport(specOf(o)), o.branch, inRef(o.branch), token, { onProgress: (progress) => {
        if (Date.now() - last < 1000) return
        last = Date.now()
        write(folder.id, run, { sync: { progress } }).catch(() => {})
      } })
    } catch (e) { throw e.status ? e : connectionFailure(e, token, reg, user, 'fetch') }
    const head = await S.serial(folder.id, async () => {
      const tip = await G.head(repo, tipRef(o.branch))
      // (GitHub's history was written over — a force push: nothing is taken; matching it again comes later)
      if (tip && !(await isAncestor(repo, tip, incoming))) {
        throw err(409, L('GitHub 의 이 브랜치 이력이 다시 쓰였어요(강제로 올린 것 같아요) — 이 지식은 받지 않았어요. 지식의 고침이 사라지지 않게 그대로 두었어요.', "This branch's history on GitHub was rewritten (a forced push, it seems) — this knowledge didn't take it, and kept its own edits as they are."), 'gh_rewritten')
      }
      // people's edits in main first (as a merge does), in the presser's name
      await S.commitMainNow(folder, user, L('파일 고침', 'Edit files'))
      const main = await G.head(repo, 'refs/heads/main')
      if (!(await isAncestor(repo, main, incoming))) throw DIVERGED()
      if (main !== incoming) await G.git(repo, ['merge', '--ff-only', '-q', incoming])
      await G.git(repo, ['update-ref', tipRef(o.branch), incoming])
      return incoming
    })
    // (the index first: a screen waiting for the pull to end lists the new files once it sees it ended)
    await afterLand(folder, folder.slug).catch((e) => console.warn('[folders/github] after pull', e.message))
    const at = IMP.now()
    await write(folder.id, run, { top: { upstream: head, commit: head, remote_tip: head, behind_hint: 0, checked_at: at, pulled_at: at, pulled_by: String(user.id), pulled_by_name: user.name || null },
      sync: { state: 'idle', code: null, error: null, at, progress: null } })
  } catch (e) {
    if (!e.status) console.warn('[folders/github] pull', e.message)
    await write(folder.id, run, { sync: { state: 'idle', code: e.code || 'gh_failed', error: e.status ? e.message : L('GitHub 에서 받지 못했어요. 잠시 뒤 다시 해 주세요.', "Couldn't take it from GitHub. Please try again in a moment."), progress: null, at: IMP.now() } }).catch(() => {})
  } finally {
    await G.git(repo, ['update-ref', '-d', inRef(o.branch)], { check: false })
  }
}

// the 5-minute look at GitHub when a folder is opened (nothing fetched): the branch's tip, and how far ahead of what the folder has
// (GitHub's compare, when it answers). At most one look per folder per LIMITS.checkMs — the row says when the last one was.
export async function check(folder) {
  const o = folder.settings?.origin
  if (o?.mode !== 'sync' || !o.commit || busyOf(o)) return null
  const [row] = await q(`update pro_folders set settings = jsonb_set(settings, '{origin,checked_at}', to_jsonb($2::text))
                         where id=$1 and ${S.notTrashed('pro_folders')} and coalesce(settings->'origin'->>'checked_at', '1970-01-01')::timestamptz < now() - make_interval(secs => $3)
                         returning id`, [folder.id, IMP.now(), LIMITS.checkMs / 1000])
  if (!row) return null
  let reg
  try { reg = await registrant(folder) } catch { return null }
  const spec = specOf(o)
  const token = await IMP.tokenOf(reg, spec)
  let remote
  try { remote = await remoteTip(o, token, reg, null) } catch (e) {
    await patchOrigin(folder.id, { check_code: e.code || 'gh_failed' })
    return null
  }
  return noteCheck(folder, remote, token)
}
async function noteCheck(folder, remote, token = undefined) {
  const o = folder.settings.origin
  const tip = await G.head(folder.repo_path, tipRef(o.branch))
  let hint = 0
  if (remote !== tip && tip) {
    const t = IMP.transport(specOf(o))
    const tok = token === undefined ? await IMP.tokenOf({ id: o.by }, specOf(o)) : token
    hint = await compareCount(t, specOf(o), tip, remote, tok)
  }
  await patchOrigin(folder.id, { remote_tip: remote, behind_hint: hint, checked_at: IMP.now(), check_code: null })
  return { remote, behind: hint }
}
// GitHub's own count of the commits from → to (the repository's compare API) — null when it does not answer
async function compareCount(t, spec, from, to, token) {
  try {
    const r = await fetch(`${t.api}/repos/${spec.owner}/${spec.repo}/compare/${from}...${to}`, { redirect: 'manual', signal: AbortSignal.timeout(IMP.LIMITS.apiMs),
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'process-gpt-lite-folders', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}) } })
    if (!r.ok) return null
    const j = await r.json()
    return Number.isInteger(j?.ahead_by) ? j.ahead_by : null
  } catch { return null }
}
async function patchOrigin(folderId, patch) {
  await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', (settings->'origin') || $2::jsonb) where id=$1 and ${S.notTrashed('pro_folders')}`, [folderId, JSON.stringify(patch)])
}

// ---------- push ----------
// The commits that would go (tip..main): each with its author and committer, the files they change, and the names · emails that would be
// on GitHub; and what of them must not go — a secret's file name or a key of a sure shape in any blob they bring in (secrets.js — the
// rules a computer's upload goes by), or a file over GitHub's 100MB
async function outgoing(repo, tip, head) {
  const log = (await G.git(repo, ['log', '--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%aI%x00%s', head, `^${tip}`])).split('\n').filter(Boolean)
  const commits = log.map((l) => { const [sha, an, ae, cn, ce, at, subject] = l.split('\0'); return { sha, short: sha.slice(0, 7), name: an, email: ae, committer: cn, committerEmail: ce, at, subject } })
  const people = new Map()
  for (const c of commits) for (const [n, e] of [[c.name, c.email], [c.committer, c.committerEmail]]) { const k = `${n}\0${e}`; if (!people.has(k)) people.set(k, { name: n, email: e, commits: 0 }) }
  for (const c of commits) people.get(`${c.name}\0${c.email}`).commits++
  const files = (await G.git(repo, ['diff', '--name-only', '-z', '--no-renames', tip, head])).split('\0').filter(Boolean).length
  const brought = await broughtIn(repo, tip, head)
  const blocked = (await SECRETS.refusedIn(brought.filter((f) => f.mode !== '160000'), (shas, each) => G.catBatch(repo, shas, each)))
    .map((x) => ({ path: x.path, reason: x.reason === 'name' ? 'name' : 'shape', line: x.line || null }))
  for (const f of brought) if (f.size > LIMITS.githubFileBytes && !blocked.some((x) => x.path === f.path)) blocked.push({ path: f.path, reason: 'large', line: null })
  return { commits, files, authors: [...people.values()], blocked: blocked.slice(0, 50) }
}

// whether this person may push it, and the registrant's connection (a token is needed to push, public repository or not)
async function pusher(folder, user, role) {
  const o = folder.settings?.origin
  if (o?.mode !== 'sync' || !o.commit) throw err(400, L('GitHub 와 동기화하는 지식이 아니에요.', "This knowledge isn't synced with GitHub."), 'gh_not_sync')
  if (role !== 'owner') throw err(403, L('GitHub 로 올리기는 지식 소유자만 할 수 있어요.', 'Only a knowledge item owner can push to GitHub.'), 'gh_owner_only')
  if (String(o.by) !== String(user.id)) {
    throw err(403, L(`이 지식은 등록한 ${o.by_name || '사람'}의 GitHub 연결로 동기화해요 — 올리기도 그분이 해요. 내 연결로 바꾸려면 「내 GitHub 연결로 바꾸기」를 눌러 주세요.`, `This knowledge syncs with the GitHub connection of ${o.by_name || 'the person who registered it'} — they push too. To use yours, press “Use my GitHub connection”.`), 'gh_not_registrant', { relink: true })
  }
  const reg = await registrant(folder)
  const token = await IMP.tokenOf(reg, specOf(o))
  if (!token) throw err(409, L('GitHub 연결이 없어 올릴 수 없어요 — 「설정 › 연결 › GitHub」에서 이 저장소에 쓸 수 있는 토큰(Contents 쓰기)을 넣어 주세요.', "There's no GitHub connection to push with — add a token that may write to this repository (Contents: write) in Settings › Connections › GitHub."), 'gh_no_connection', { needsToken: true })
  return { o, reg, token }
}

// What 「GitHub 로 올리기」 would do, for the confirm sheet (nothing goes): people's edits in main committed first, GitHub's tip checked
// (moved → 「먼저 받기」), the commits · files · names and emails that would be on GitHub, and what must not go
export async function preview(folder, user, role) {
  const { o, reg, token } = await pusher(folder, user, role)
  if (busyOf(o)) throw err(409, L('지금 GitHub 와 주고받는 중이에요. 끝나면 다시 해 주세요.', "It's talking with GitHub now. Please try again once it's done."), 'gh_busy')
  await S.commitMain(folder, user, L('파일 고침', 'Edit files'))
  const repo = folder.repo_path
  const tip = await G.head(repo, tipRef(o.branch))
  const head = await G.head(repo, 'refs/heads/main')
  const remote = await remoteTip(o, token, reg, user)
  await noteCheck(folder, remote, token)
  if (remote !== tip) throw MUST_PULL()
  if (head === tip) return { nothing: true, head, upstream: tip }
  if (!(await isAncestor(repo, tip, head))) throw DIVERGED()
  const out = await outgoing(repo, tip, head)
  return { head, upstream: tip, branch: o.branch, full: o.full, web: o.web, private: o.private ?? null, count: out.commits.length, commits: out.commits.slice(0, 30),
    files: out.files, authors: out.authors, blocked: out.blocked }
}
const MUST_PULL = () => err(409, L('GitHub 에 이 지식이 아직 받지 않은 커밋이 있어요 — 먼저 「GitHub 에서 받기」를 해 주세요.', "GitHub has commits this knowledge hasn't taken yet — press “Pull from GitHub” first."), 'gh_must_pull')

// 「GitHub 로 올리기」: main (exactly the head the sheet showed) to the registered branch — `<head>:refs/heads/<branch>`, the one refspec
// this server ever pushes, never forced (no + and no --force anywhere: GitHub refuses what is not a fast-forward) — with the registrant's
// token as a header. Then the hidden tip is main. → {pushed, head, count}
export async function push(folder, user, role, { head: shown } = {}) {
  const { o, reg, token } = await pusher(folder, user, role)
  const sheet = await preview(folder, user, role)
  if (sheet.nothing) return { nothing: true, head: sheet.head }
  if (!shown || shown !== sheet.head) throw err(409, L('확인 창을 연 뒤 지식이 바뀌었어요 — 다시 확인해 주세요.', 'The knowledge changed after the sheet opened — check it again.'), 'gh_moved_on')
  if (sheet.blocked.length) {
    throw err(422, L(`비밀로 보이는 파일이 있어 GitHub 로 올리지 않았어요(${sheet.blocked.length}개) — 그 파일을 지우는 커밋만으로는 이력에 남아요. 그 커밋을 빼고 다시 만들어 주세요.`, `Files that look secret are in it (${sheet.blocked.length}), so nothing was pushed — a commit that deletes them still leaves them in the history. Make the commits again without them.`), 'gh_secret', { paths: sheet.blocked })
  }
  const run = await claim(folder, user, 'pushing')
  const repo = folder.repo_path
  const t = IMP.transport(specOf(o))
  try {
    await IMP.runGit(repo, [...IMP.remoteArgs(t), '-c', 'push.gpgSign=false', '-c', 'push.recurseSubmodules=no', 'push', '--porcelain', '--no-verify', '--no-follow-tags', t.git, refspec(sheet.head, o.branch)],
      { env: IMP.remoteEnv(token), timeoutMs: IMP.LIMITS.timeoutMs })
  } catch (e) {
    const f = pushFailure(e, { reg, user, branch: o.branch })
    await write(folder.id, run, { sync: { state: 'idle', code: f.code, error: f.message, at: IMP.now() } }).catch(() => {})
    throw f
  }
  await G.git(repo, ['update-ref', tipRef(o.branch), sheet.head, sheet.upstream])
  const at = IMP.now()
  await write(folder.id, run, { top: { upstream: sheet.head, commit: sheet.head, remote_tip: sheet.head, behind_hint: 0, checked_at: at, pushed_at: at, pushed_by: String(user.id), pushed_by_name: user.name || null, pushes: (o.pushes || 0) + 1 },
    sync: { state: 'idle', code: null, error: null, at } })
  console.log(`[folders/github] ${folder.slug} pushed ${sheet.count} commit(s) to ${o.full} ${o.branch}`)
  for (const m of await S.members(folder.id).catch(() => [])) if (m.type === 'user') emit(m.id, 'folders', { slug: folder.slug })
  return { pushed: true, head: sheet.head, count: sheet.count }
}
// the one thing a push ever names: that commit, onto the registered branch — no `+`, nothing else
export function refspec(head, branch) {
  if (!/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(String(head))) throw err(400, 'bad head')
  if (!branch || /^[+:]|[\s:~^?*[\\]|\.\.|@\{/.test(branch)) throw err(400, 'bad branch')
  return `${head}:refs/heads/${branch}`
}

// what a refused push means, in plain words (GitHub's own message shown where it says something only GitHub can say)
export function pushFailure(e, { reg = {}, user = null, branch = '' } = {}) {
  const text = fold(`${e?.stderr || ''}\n${e?.stdout || ''}\n${e?.message || ''}`)
  const said = text.split('\n').map((l) => l.trim()).filter((l) => /^remote:/.test(l)).map((l) => l.replace(/^remote:\s*/, '').trim()).filter((l) => l && !/^-+$/.test(l)).join(' ').slice(0, 400)
  const why = /\[remote rejected\][^(\n]*\(([^)\n]+)\)/.exec(text)?.[1] || ''
  const github = said || why
  const me = user && String(user.id) === String(reg.id)
  if (e?.stopped === 'timeout') return err(504, L('GitHub 가 제때 답하지 않아 올리기를 그만뒀어요. 잠시 뒤 다시 해 주세요.', "GitHub didn't answer in time, so the push stopped. Please try again in a moment."), 'gh_network')
  if (/GH006|protected branch/i.test(text)) {
    return err(409, L(`GitHub 에서 ‘${branch}’ 브랜치가 보호돼 있어 바로 올릴 수 없어요. 「브랜치로 올리고 PR 열기」는 다음 단계에서 열려요 — 지금은 GitHub 에서 보호 규칙을 확인해 주세요.${github ? ` (GitHub: ${github})` : ''}`,
      `The branch ‘${branch}’ is protected on GitHub, so it can't be pushed to directly. “Push to a branch and open a PR” comes next — for now, check the protection rules on GitHub.${github ? ` (GitHub: ${github})` : ''}`), 'gh_protected', { github })
  }
  if (/SAML|single sign-on|\bSSO\b/i.test(text)) {
    return err(403, L('이 저장소의 조직은 SSO 로그인을 요구해요 — GitHub 의 토큰 설정에서 이 조직에 「Configure SSO › Authorize」를 해 주세요.', "This repository's organization requires SSO — authorize the token for it on GitHub (Configure SSO › Authorize)."), 'gh_sso', { github })
  }
  if (/workflow.*scope|`workflow` scope|without .?workflow/i.test(text)) {
    return err(403, L('.github/workflows 의 파일을 바꾸는 커밋이에요 — 토큰에 workflow 권한(Workflows: 쓰기)이 있어야 올릴 수 있어요.', 'These commits change files in .github/workflows — the token needs the workflow permission (Workflows: write).'), 'gh_workflow', { github })
  }
  if (/GH013|push protection|repository rule violations|secret/i.test(why + said) && /\[remote rejected\]/.test(text)) {
    return err(422, L(`GitHub 가 올리기를 거절했어요 — ${github || '저장소 규칙'}`, `GitHub refused the push — ${github || 'repository rules'}`), 'gh_rejected', { github })
  }
  if (/\[rejected\]|fetch first|non-fast-forward|stale info/i.test(text)) return MUST_PULL()
  if (/Permission to .* denied|returned error: 403|403 Forbidden|write access to repository not granted/i.test(text)) {
    return err(403, me ? L('내 GitHub 연결에 이 저장소 쓰기 권한이 없어요 — 토큰에 이 저장소의 Contents 쓰기(클래식 토큰은 repo) 권한을 주고 「설정 › 연결 › GitHub」에서 다시 연결해 주세요.', "Your GitHub connection may not write to this repository — give the token Contents: write on it (repo for a classic token) and connect again in Settings › Connections › GitHub.")
      : L(`지식을 등록한 ${reg.name || '사람'}의 GitHub 연결에 이 저장소 쓰기 권한이 없어요.`, `${reg.name || 'The registrant'}'s GitHub connection may not write to this repository.`), 'gh_no_write', { needsToken: !!me })
  }
  if (/could not read (Username|Password)|Authentication failed|terminal prompts disabled|returned error: 401|Invalid username or (password|token)/i.test(text)) {
    return err(403, L('GitHub 연결이 만료됐거나 취소됐어요 — 「설정 › 연결 › GitHub」에서 다시 연결해 주세요.', 'The GitHub connection expired or was revoked — connect again in Settings › Connections › GitHub.'), 'gh_no_connection', { needsToken: !!me })
  }
  if (/\[remote rejected\]/.test(text)) return err(422, L(`GitHub 가 올리기를 거절했어요 — ${github || '까닭을 말하지 않았어요'}`, `GitHub refused the push — ${github || 'no reason given'}`), 'gh_rejected', { github })
  if (/Could not resolve host|Failed to connect|Connection (timed out|refused|reset)|SSL|TLS|unable to access|early EOF|RPC failed/i.test(text)) return err(502, L('GitHub 에 닿지 못했어요. 잠시 뒤 다시 해 주세요.', "Couldn't reach GitHub. Please try again in a moment."), 'gh_network')
  console.warn('[folders/github] push', text.trim().slice(-400))
  return err(502, L('GitHub 로 올리지 못했어요. 잠시 뒤 다시 해 주세요.', "Couldn't push to GitHub. Please try again in a moment."), 'gh_failed')
}

// ---------- 「내 GitHub 연결로 바꾸기」 ----------
// An owner who is not the registrant takes the folder's GitHub side over (ownership moved): only with a connection of their own that sees the
// repository now. → {ok, canPush}
export async function relink(folder, user, role) {
  const o = folder.settings?.origin
  if (o?.mode !== 'sync') throw err(400, L('GitHub 와 동기화하는 지식이 아니에요.', "This knowledge isn't synced with GitHub."), 'gh_not_sync')
  if (role !== 'owner') throw err(403, L('지식 소유자만 바꿀 수 있어요.', 'Only a knowledge item owner can change it.'), 'gh_owner_only')
  const spec = specOf(o)
  const token = await IMP.tokenOf(user, spec)
  if (!token) throw err(409, L('내 GitHub 연결이 없어요 — 먼저 「설정 › 연결 › GitHub」에서 토큰을 넣어 주세요.', "You have no GitHub connection — add a token in Settings › Connections › GitHub first."), 'gh_no_connection', { needsToken: true })
  const me = { id: String(user.id), name: user.name || null }
  await remoteTip(o, token, me, user)
  const meta = await IMP.apiInfo(spec, IMP.transport(spec), token)
  await patchOrigin(folder.id, { by: String(user.id), by_name: user.name || null, relinked_at: IMP.now(), relinked_from: o.by_name || null })
  return { ok: true, canPush: meta.canPush ?? null }
}

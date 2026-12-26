// 「GitHub 주소로 폴더 만들기」 (spec openspec/specs/folder-from-github, change openspec/changes/folder-add-from-github-url): a
// person pastes a GitHub address in 「새 폴더」 and a managed shared folder is made from that repository — its files as they are on
// the branch (the default one, or the one in the address), the address and the commit kept in the folder (settings.origin).
//
// What comes in is a snapshot, never the repository's history: one shallow fetch of that branch into a staging repository of its own
// (never the folder's), the files looked at there (the champion folders' rules — what an upload may not carry is left out and said),
// then one commit in the folder on top of what it held — so the folder is an ordinary managed folder (variations, index, agents) whose
// first own commit says where it came from. 「GitHub 에서 다시 받기」 takes the branch's newest the same way, only while the folder
// holds exactly what the last import left (fast-forward only).
//
// A server that serves several companies (production) fetches here, so the address is never trusted as given: it is read into
// host · owner · repository · branch and the URL fetched is built from those — https only, github.com only (PRO_FOLDERS_GIT_HOSTS adds
// a company's own GitHub host), no name or password in it, no local path, no redirect followed, none of the host's git configuration
// (no credential helper, no URL rewriting), no submodule, no LFS, no hook, objects checked as they arrive, the size, the file count and
// the time bounded. The fetch runs off the request: the folder is made at once with its state (queued → fetching → checking → saving →
// done | failed) in its row, which every server reads, with a heartbeat so a job a restart cut off shows as stopped.
// A private repository is fetched with the person's own GitHub connection (the 「연결」 GitHub token in their vault — mcp/connectors/
// saas.js), sent as a header only to that GitHub host, never written anywhere.
// 「GitHub 와 동기화」 (origin.mode 'sync' — folders/gitSync.js, change openspec/changes/folder-github-source) starts here too: the same
// address, the same job and state, but the branch's commit comes into the folder's own repository as it is (its real id, one deep) and
// becomes main once looked at (and, when it carries what a snapshot would leave out, once the owner agreed).
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { config } from '../../config.js'
import { q } from '../supa.js'
import * as G from './git.js'
import * as S from './service.js'
import * as SECRETS from './secrets.js'
import { gitPart } from '../gitPart.js'
import { L } from '../lang.js'
import { getSecret } from '../vault.js'
import { emit } from '../bus.js'
import { reindex } from './indexer.js'
import * as SYNC from './gitSync.js'

export const err = (status, message, code, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...extra })
const MB = 1024 * 1024
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)
// (0 is a value here: keep nothing free past the other one)
const zeroOk = (v, d) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d)

// what one import may take (tests change them here) — its own limits, not an upload's (change openspec/changes/folder-import-size-2g):
// the bytes received and the kept files' bytes together (PRO_FOLDERS_IMPORT_MAX_MB, 2048 — 2GB), the files kept (20,000), the time of
// the fetch (15 min: 2GB at 2.3MB/s — measured from github.com 16–25MB/s), how long a probe of the address may take, and how long a job
// may go without a heartbeat before it shows as stopped.
// filter: the blobs over largeFileBytes are not fetched at all (git's partial fetch, --filter=blob:limit) — they would be left out anyway.
// keepFree*: what the folders' disk keeps free after an import (the folders of every company share it) — the larger of a size (1GB) and a
// share of the disk (none unless set: on a large disk shared with other things a share is too much)
export const LIMITS = {
  maxBytes: num(process.env.PRO_FOLDERS_IMPORT_MAX_MB, 2048) * MB,
  maxFiles: num(process.env.PRO_FOLDERS_IMPORT_MAX_FILES, 20000),
  largeFileBytes: SECRETS.LIMITS.largeFileBytes,
  timeoutMs: num(process.env.PRO_FOLDERS_IMPORT_TIMEOUT_S, 900) * 1000,
  probeMs: 20000,
  apiMs: 8000,
  stallMs: 90000,
  parallel: num(process.env.PRO_FOLDERS_IMPORT_PARALLEL, 2),
  filter: true,
  keepFreeBytes: zeroOk(process.env.PRO_FOLDERS_IMPORT_KEEP_FREE_MB, 1024) * MB,
  keepFreePct: Math.min(90, zeroOk(process.env.PRO_FOLDERS_IMPORT_KEEP_FREE_PCT, 0)),
}
// for tests in this process: a stand-in for github.com (a loopback http server — git smart HTTP and the repository API) and the
// person's GitHub token without a vault. A BFF the tests start reads the stand-in from PRO_FOLDERS_GITHUB_STANDIN.
export const TEST = { standIn: null, tokenOf: null, awaitIndex: false, disk: null }

export const importOn = () => process.env.PRO_FOLDERS_IMPORT !== '0'
const GITHUB = 'github.com'
// github.com, and the hosts a company adds (its own GitHub Enterprise: PRO_FOLDERS_GIT_HOSTS=git.example.com — https, host[:port])
export function allowedHosts() {
  const extra = String(process.env.PRO_FOLDERS_GIT_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter((h) => /^[a-z0-9.-]+(:\d{1,5})?$/.test(h))
  return [...new Set([GITHUB, ...extra])]
}
// the stand-in, only ever a loopback http address
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])
export function standIn() {
  const v = TEST.standIn ?? process.env.PRO_FOLDERS_GITHUB_STANDIN
  if (!v) return null
  try { const u = new URL(v); return u.protocol === 'http:' && LOOPBACK.has(u.hostname) ? u.origin : null } catch { return null }
}
// where the git data and the API of a parsed address really are
export function transport(spec) {
  const si = spec.host === GITHUB ? standIn() : null
  if (si) return { git: `${si}/${spec.owner}/${spec.repo}.git`, api: `${si}/api`, http: true }
  return { git: `https://${spec.host}/${spec.owner}/${spec.repo}.git`, api: spec.host === GITHUB ? 'https://api.github.com' : `https://${spec.host}/api/v3`, http: false }
}

// ---------- the address ----------
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const REPO = /^[A-Za-z0-9._-]{1,100}$/
// github.com's own pages that look like an owner
const NOT_OWNER = new Set(['orgs', 'organizations', 'settings', 'marketplace', 'topics', 'features', 'sponsors', 'login', 'logout', 'signup', 'about',
  'explore', 'search', 'notifications', 'apps', 'users', 'new', 'collections', 'trending', 'pricing', 'enterprise', 'codespaces', 'issues', 'pulls', 'site'])
const bad = (ko, en, code = 'gh_bad') => err(400, L(ko, en), code)
const NOT_REPO = () => bad('저장소 주소가 아니에요 — https://github.com/<소유자>/<저장소> 모양으로 붙여 넣어 주세요.', 'That is not a repository address — paste it as https://github.com/<owner>/<repository>.', 'gh_not_repo')
const decode = (s) => { try { return decodeURIComponent(s) } catch { return s } }

// A pasted address → {host, owner, repo, full, ref, web}: https://github.com/o/r · …/r.git · …/tree/<branch> (or /blob/<branch>/<file>)
// · github.com/o/r · www.github.com/o/r · http://github.com/o/r (fetched over https all the same) · git@github.com:o/r.git · o/r.
// ref: what follows tree/ or blob/ (a branch, perhaps with slashes, perhaps followed by a path — the probe matches it against the
// branches). Refused (400, said why): nothing, a local path, file: and other schemes, a name · password · token in it, another host,
// something that is not owner/repository.
export function parseRepoUrl(input, { hosts = allowedHosts() } = {}) {
  let s = String(input ?? '').trim().replace(/^[<"'`(]+|[>"'`)]+$/g, '').trim()
  if (!s) throw bad('GitHub 주소를 붙여 넣어 주세요.', 'Paste a GitHub address.', 'gh_empty')
  if (s.length > 500) throw bad('주소가 너무 길어요.', 'That address is too long.')
  if (/\s/.test(s)) throw bad('주소 하나만 붙여 넣어 주세요.', 'Paste one address only.')
  const scp = /^git@([A-Za-z0-9.-]+):(?!\/)(.+)$/.exec(s)
  if (scp) s = `https://${scp[1]}/${scp[2]}`
  if (/^(\/|~|\.{1,2}([\\/]|$)|[A-Za-z]:[\\/]|\\\\)/.test(s) || /^file:/i.test(s)) {
    throw bad('내 컴퓨터나 서버의 경로는 가져올 수 없어요 — GitHub 주소(https://github.com/…)를 붙여 넣어 주세요.', "A path on a computer or the server can't be taken — paste a GitHub address (https://github.com/…).", 'gh_local')
  }
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s)?.[1]?.toLowerCase()
  if (scheme && /^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    if (scheme !== 'https' && scheme !== 'http') throw bad('https 로 시작하는 GitHub 주소만 가져올 수 있어요.', 'Only a GitHub address starting with https can be taken.', 'gh_scheme')
  } else if (scheme && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(s)) {
    // ext::…, ssh:…, a scheme without //
    throw bad('https 로 시작하는 GitHub 주소만 가져올 수 있어요.', 'Only a GitHub address starting with https can be taken.', 'gh_scheme')
  } else {
    const first = s.split('/')[0]
    if (!/[.:]/.test(first)) {
      // owner/repo
      if (s.split('/').filter(Boolean).length !== 2) throw NOT_REPO()
      s = `https://${GITHUB}/${s}`
    } else s = `https://${s}`
  }
  let u
  try { u = new URL(s) } catch { throw bad('주소를 읽지 못했어요 — https://github.com/<소유자>/<저장소> 모양으로 붙여 넣어 주세요.', "Couldn't read that address — paste it as https://github.com/<owner>/<repository>.") }
  if (u.username || u.password) {
    throw bad('주소에 이름 · 비밀번호 · 토큰을 넣지 마세요. 비공개 저장소는 「연결」에서 GitHub 를 연결하면 가져올 수 있어요.', "Don't put a name, password or token in the address. A private repository can be taken once GitHub is connected in Connections.", 'gh_credentials')
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '') + (u.port ? `:${u.port}` : '')
  if (!hosts.includes(host)) {
    throw hosts.length > 1
      ? bad(`가져올 수 있는 곳은 ${hosts.join(' · ')} 뿐이에요.`, `Only ${hosts.join(', ')} can be taken from.`, 'gh_host')
      : bad('GitHub(github.com) 주소만 가져올 수 있어요.', 'Only GitHub (github.com) addresses can be taken.', 'gh_host')
  }
  const segs = u.pathname.split('/').filter(Boolean)
  if (segs.length < 2) throw NOT_REPO()
  const owner = segs[0]
  const repo = segs[1].replace(/\.git$/i, '')
  if (!OWNER.test(owner) || NOT_OWNER.has(owner.toLowerCase()) || !REPO.test(repo) || /^\.+$/.test(repo)) throw NOT_REPO()
  const ref = (segs[2] === 'tree' || segs[2] === 'blob') && segs.length > 3 ? segs.slice(3).map(decode).join('/') : null
  return { host, owner, repo, full: `${owner}/${repo}`, ref, web: `https://${host}/${owner}/${repo}` }
}

// ---------- talking to GitHub ----------
export async function tokenOf(user, spec) {
  if (spec.host !== GITHUB || !user?.id) return null
  if (TEST.tokenOf) return TEST.tokenOf(user)
  try {
    const sec = (await getSecret(user.id, 'oauth', 'github')) || (await getSecret(user.id, 'apikey', 'github'))
    return sec?.access_token || sec?.key || null
  } catch { return null }
}

// the repository API (optional: the description, the default branch, private or not, a size, the name after a rename — and, asked with a
// token, whether that token may push: canPush). Missing (404/401) → {missing}, anything else that is not an answer (rate limit, network)
// → {down} — the git side then says what is so.
export async function apiInfo(spec, t, token) {
  const url = `${t.api}/repos/${spec.owner}/${spec.repo}`
  const opts = { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'process-gpt-lite-folders', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, redirect: 'manual' }
  let r
  try {
    r = await fetch(url, { ...opts, signal: AbortSignal.timeout(LIMITS.apiMs) })
    // a renamed or moved repository: one hop, on the API's own origin only
    if ([301, 302, 307, 308].includes(r.status)) {
      const loc = new URL(r.headers.get('location') || '', url)
      if (loc.origin !== new URL(url).origin) return { down: true }
      r = await fetch(loc, { ...opts, signal: AbortSignal.timeout(LIMITS.apiMs) })
    }
  } catch { return { down: true } }
  if (r.status === 404 || r.status === 401) return { missing: true }
  if (!r.ok) return { down: true }
  const j = await r.json().catch(() => null)
  const [owner, repo] = String(j?.full_name || '').split('/')
  if (!OWNER.test(owner || '') || !REPO.test(repo || '')) return { down: true }
  return { owner, repo, description: String(j.description || '').replace(/\s+/g, ' ').trim().slice(0, 300), defaultBranch: typeof j.default_branch === 'string' ? j.default_branch : null,
    private: !!j.private, sizeKb: Number(j.size) || 0, archived: !!j.archived, canPush: token && j.permissions ? !!j.permissions.push : null }
}

// git with none of the host's configuration (no credential helper, no URL rewriting, no proxy command), no prompt, and the person's
// token — when there is one — as a header that git sends to this URL only (never in the URL, never in a file)
export function remoteEnv(token) {
  const env = { ...G.gitEnv(), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' }
  for (const k of ['GIT_ASKPASS', 'SSH_ASKPASS', 'GIT_SSH', 'GIT_SSH_COMMAND', 'GIT_PROXY_COMMAND', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_EXEC_PATH']) delete env[k]
  if (token) Object.assign(env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}` })
  return env
}
export const remoteArgs = (t) => ['-c', 'protocol.allow=never', '-c', `protocol.${t.http ? 'http' : 'https'}.allow=always`, '-c', 'http.followRedirects=false',
  '-c', 'credential.helper=', '-c', 'core.askPass=', '-c', 'transfer.fsckObjects=true', '-c', 'fetch.fsckObjects=true', '-c', 'fetch.recurseSubmodules=false',
  '-c', 'submodule.recurse=false', '-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=60']

// git, its stderr streamed (a fetch's progress), stopped at a time limit or when ctl.stop(why) is called
export function runGit(cwd, args, { env, timeoutMs, onErr, ctl = {} } = {}) {
  return new Promise((resolve, reject) => {
    // (a group of its own: git talks to the remote through a helper process, and killing git alone leaves that one waiting on the remote with our pipes open)
    const group = process.platform !== 'win32', child = spawn('git', [...G.baseArgs(), ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: group })
    let out = '', errText = '', stopped = null
    const stop = (why) => { if (!stopped) { stopped = why; try { if (group && child.pid) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL') } catch { /* gone */ } } }
    ctl.stop = stop
    const timer = setTimeout(() => stop('timeout'), timeoutMs)
    child.stdout.on('data', (d) => { if (out.length < 8 * MB) out += d })
    child.stderr.on('data', (d) => { const s = String(d); errText = (errText + s).slice(-64000); onErr?.(s) })
    child.on('error', (e) => { clearTimeout(timer); reject(e) })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (stopped) return reject(Object.assign(new Error(`git ${args.find((a) => !a.startsWith('-') && !a.includes('='))} stopped: ${stopped}`), { stopped, stderr: errText, stdout: out }))
      if (code) return reject(Object.assign(new Error(`git failed: ${errText.trim().slice(-300)}`), { exit: code, stderr: errText, stdout: out }))
      resolve(out)
    })
  })
}

// what a failed talk with the remote means for the person (git's own words go to the log only)
export function remoteFailure(e, token, what = 'probe') {
  const s = String(e?.stderr || e?.message || '')
  if (e?.stopped === 'disk') return noSpace(null)
  if (e?.stopped === 'size') return err(413, L(`저장소가 너무 커요 — 받은 크기가 ${fmtBytes(LIMITS.maxBytes)}를 넘어 그만뒀어요.`, `The repository is too big — stopped after receiving more than ${fmtBytes(LIMITS.maxBytes)}.`), 'gh_too_big')
  if (e?.stopped === 'timeout') {
    return what === 'fetch'
      ? err(504, L(`${Math.round(LIMITS.timeoutMs / 60000)}분 안에 받지 못해 그만뒀어요. 더 작은 저장소나 브랜치를 골라 주세요.`, `Couldn't receive it within ${Math.round(LIMITS.timeoutMs / 60000)} min, so it stopped. Pick a smaller repository or branch.`), 'gh_timeout')
      : err(504, L('GitHub 가 제때 답하지 않았어요. 잠시 뒤 다시 해 주세요.', "GitHub didn't answer in time. Please try again in a moment."), 'gh_network')
  }
  if (/returned error: 30[1278]/i.test(s)) return err(409, L('저장소가 다른 주소로 옮겨졌어요 — GitHub 에서 지금 주소를 확인해 붙여 넣어 주세요.', 'The repository moved to another address — check its address on GitHub and paste that.'), 'gh_moved')
  if (/could not read (Username|Password)|Authentication failed|terminal prompts disabled|Repository not found|returned error: (401|403|404)|not found/i.test(s)) {
    return token
      ? err(404, L('연결한 GitHub 계정으로도 이 저장소를 볼 수 없어요. 주소와 저장소 권한을 확인해 주세요.', "The connected GitHub account can't see this repository either. Check the address and the repository's access."), 'gh_no_access')
      : err(404, L('저장소를 찾지 못했어요. 주소가 맞는지 확인해 주세요 — 비공개 저장소라면 「연결」에서 GitHub 를 연결한 뒤 다시 해 주세요.', "Couldn't find the repository. Check the address — if it is private, connect GitHub in Connections and try again."), 'gh_no_access', { needsToken: true })
  }
  if (/Could not resolve host|Failed to connect|Connection (timed out|refused|reset)|SSL|TLS|unable to access|early EOF|RPC failed/i.test(s)) return err(502, L('GitHub 에 닿지 못했어요. 잠시 뒤 다시 해 주세요.', "Couldn't reach GitHub. Please try again in a moment."), 'gh_network')
  console.warn('[folders/github]', what, s.trim().slice(-400))
  return err(502, L('GitHub 에서 받지 못했어요. 잠시 뒤 다시 해 주세요.', "Couldn't receive it from GitHub. Please try again in a moment."), 'gh_failed')
}

// the branches and the default one: {branches: Map name → sha, head}
export async function lsRemote(t, token) {
  const out = await runGit(os.tmpdir(), [...remoteArgs(t), 'ls-remote', '--symref', t.git, 'HEAD', 'refs/heads/*'], { env: remoteEnv(token), timeoutMs: LIMITS.probeMs })
  const branches = new Map()
  let head = null
  for (const line of out.split('\n')) {
    const sym = /^ref: refs\/heads\/(.+)\tHEAD$/.exec(line)
    if (sym) { head = sym[1]; continue }
    const m = /^([0-9a-f]{40,64})\trefs\/heads\/(.+)$/.exec(line)
    if (m) branches.set(m[2], m[1])
  }
  return { branches, head }
}
// the branch an address names: the longest run of its first parts that is a branch (「feature/x/docs/a.md」 → feature/x)
export function branchOf(ref, branches) {
  const parts = String(ref || '').split('/').filter(Boolean)
  for (let i = parts.length; i > 0; i--) { const b = parts.slice(0, i).join('/'); if (branches.has(b)) return b }
  return null
}

// 「폴더 하나만」 (change project-goals-alignment — most outside skills are one folder of a repository): what an address names after its branch
// (「…/tree/main/skills/a」 → skills/a; a file's address is its folder's, found once the tree is here). '' — the repository's top. Refused:
// a part that climbs or is git's own.
export function folderOf(ref, branch) {
  const parts = String(ref || '').split('/').filter(Boolean).slice(String(branch || '').split('/').filter(Boolean).length)
  const dir = parts.join('/')
  if (dir.length > 400 || parts.some((p) => p === '.' || p === '..' || /[\0-\x1f\\]/.test(p)) || (dir && gitPart(dir))) throw err(400, L('저장소 안의 폴더 주소가 아니에요.', "That isn't a folder in the repository."), 'gh_bad_folder')
  return dir
}
const LICENSE_FILES = new Set(['license', 'license.md', 'license.txt', 'licence', 'licence.md', 'licence.txt', 'copying', 'notice', 'notice.md', 'notice.txt'])
// the fetched commit narrowed to that folder (refs/heads/src): its files become the top. The repository's licence and notice files come along where
// the folder has none of its own — the terms the files are under stay with them.
async function narrow(staging, dir) {
  const kind = async (p) => (await G.git(staging, ['cat-file', '-t', `refs/heads/src:${p}`], { check: false })).trim()
  let at = dir
  if (await kind(at) === 'blob') at = path.posix.dirname(at) === '.' ? '' : path.posix.dirname(at)
  if (!at) return ''
  if (await kind(at) !== 'tree') throw err(404, L(`저장소에 ‘${at.slice(0, 80)}’ 폴더가 없어요.`, `The repository has no folder ‘${at.slice(0, 80)}’.`), 'gh_no_folder')
  const list = async (t) => (await G.git(staging, ['ls-tree', '-z', t])).split('\0').filter(Boolean)
  const nameOf = (line) => line.slice(line.indexOf('\t') + 1).toLowerCase()
  const own = await list(`refs/heads/src:${at}`)
  const terms = own.some((l) => LICENSE_FILES.has(nameOf(l))) ? [] : (await list('refs/heads/src')).filter((l) => l.startsWith('100') && LICENSE_FILES.has(nameOf(l)))
  const tree = (await G.git(staging, ['mktree', '-z', '--missing'], { input: `${[...own, ...terms].join('\0')}\0` })).trim()
  const who = { GIT_AUTHOR_NAME: 'pgpt-pro', GIT_AUTHOR_EMAIL: 'folders@pgpt-pro.local', GIT_COMMITTER_NAME: 'pgpt-pro', GIT_COMMITTER_EMAIL: 'folders@pgpt-pro.local' }
  const c = (await G.git(staging, ['commit-tree', tree, '-m', 'folder'], { env: who })).trim()
  await G.git(staging, ['update-ref', 'refs/heads/src', c])
  return at
}

export const fmtBytes = (n) => (n >= 1024 * MB ? `${(n / 1024 / MB).toFixed(1).replace(/\.0$/, '')}GB` : n >= MB ? `${Math.round(n / MB)}MB` : n >= 1024 ? `${Math.round(n / 1024)}KB` : `${n}B`)

// ---------- the folders' disk ----------
// An import writes where the folders are (PRO_FOLDERS_ROOT — its staging repository too, never the pod's /tmp): the staging's pack, the
// folder's own copy and the folder's files on disk — measured with a 0.7GB snapshot, about three times it at the peak, twice it after.
// Every company's folders share that disk, so an import leaves keepFree of it free (PRO_FOLDERS_IMPORT_KEEP_FREE_MB · _PCT).
// {free, total} of that disk (TEST.disk: what the tests make it say — {free, total} or a function giving it)
export async function diskOf(dir = S.foldersRoot()) {
  if (TEST.disk) return typeof TEST.disk === 'function' ? TEST.disk() : TEST.disk
  // (the folder may not be there yet: its nearest parent that is)
  for (let at = dir; ;) {
    try { const st = await fs.statfs(at); return { free: Number(st.bavail) * Number(st.bsize), total: Number(st.blocks) * Number(st.bsize) } } catch {
      const up = path.dirname(at)
      if (up === at) return null
      at = up
    }
  }
}
// what an import leaves free: the larger of the two
export const keepFree = (total) => Math.max(LIMITS.keepFreeBytes, Math.floor((Number(total) || 0) * LIMITS.keepFreePct / 100))
// the bytes the imports running on this server have set aside (each its own until it ends) — two at once may not both count the same room
let reserved = 0
export const asideNow = () => reserved
export function setAside(n) { reserved += n; let done = false; return () => { if (!done) { done = true; reserved = Math.max(0, reserved - n) } } }
export const noSpace = (need) => err(507, need
  ? L(`서버에 남은 저장 공간이 모자라 가져오지 않았어요 — 이 저장소에는 약 ${fmtBytes(need)}의 공간이 필요해요. 관리자에게 알려 주세요.`, `There isn't enough storage left on the server, so nothing was taken — this repository needs about ${fmtBytes(need)}. Please tell your administrator.`)
  : L('서버에 남은 저장 공간이 모자라 받기를 그만뒀어요. 관리자에게 알려 주세요.', "The server ran short of storage, so receiving stopped. Please tell your administrator."), 'gh_no_space')
// room for `need` more bytes after keepFree and what the other running imports set aside (own: what the asker set aside itself) —
// else 507 gh_no_space. A disk that cannot be read refuses nothing.
export async function room(need, own = 0) {
  const d = await diskOf().catch(() => null)
  if (!d) return
  if (d.free - Math.max(0, reserved - own) - keepFree(d.total) < need) throw noSpace(need)
}
// while git writes: the disk below what must stay free (the fetch stops — 'disk')
export async function diskLow() {
  const d = await diskOf().catch(() => null)
  return !!d && d.free < keepFree(d.total)
}
// what a fetch may write before anything is known: the API's size (the whole history — more than the one commit fetched) up to the limit,
// or the limit when the API did not say
export const estimate = (sizeKb) => Math.min(LIMITS.maxBytes, Number(sizeKb) > 0 ? Number(sizeKb) * 1024 : LIMITS.maxBytes)

// What an address is, before anything is fetched: {host, owner, repo, full, web, branch, defaultBranch, fromUrl, sha, description, private,
// sizeKb, archived, auth} — the repository found (the API when it answers, git's own list of branches always), its branch resolved
export async function probe(input, user) {
  if (!importOn()) throw err(403, L('이 서버에서는 GitHub 에서 지식을 가져올 수 없어요.', "Knowledge can't be taken from GitHub on this server."), 'gh_off')
  let spec = typeof input === 'string' ? parseRepoUrl(input) : input
  const token = await tokenOf(user, spec)
  const meta = await apiInfo(spec, transport(spec), token)
  if (meta.owner && (meta.owner !== spec.owner || meta.repo !== spec.repo)) {
    spec = { ...spec, owner: meta.owner, repo: meta.repo, full: `${meta.owner}/${meta.repo}`, web: `https://${spec.host}/${meta.owner}/${meta.repo}` }
  }
  // (the API's size is the whole history of every branch — 1.7GB for a branch whose newest commit is 0.75GB, 0.65GB fetched: it refuses
  // nothing. What one fetch receives and what is kept are what the limit is held to, while it comes. The disk only: room for about twice
  // what it may write — the staging repository and the folder's copy)
  await room(2 * estimate(meta.sizeKb))
  let heads
  try { heads = await lsRemote(transport(spec), token) } catch (e) { throw remoteFailure(e, token) }
  if (!heads.branches.size) throw err(400, L('빈 저장소예요 — 가져올 파일이 없어요.', 'The repository is empty — there are no files to take.'), 'gh_empty_repo')
  let branch
  if (spec.ref) {
    branch = branchOf(spec.ref, heads.branches)
    if (!branch) throw err(400, L(`브랜치 ‘${spec.ref.slice(0, 80)}’를 찾지 못했어요 — 브랜치 주소(…/tree/<브랜치>)나 저장소 주소를 붙여 넣어 주세요.`, `Couldn't find the branch ‘${spec.ref.slice(0, 80)}’ — paste a branch address (…/tree/<branch>) or the repository's.`), 'gh_no_branch')
  } else {
    branch = [heads.head, meta.defaultBranch, 'main', 'master'].find((b) => b && heads.branches.has(b)) || [...heads.branches.keys()][0]
  }
  const { ref, ...rest } = spec
  return { ...rest, ref: ref || null, branch, defaultBranch: heads.head || meta.defaultBranch || branch, fromUrl: !!ref, sha: heads.branches.get(branch),
    description: meta.description || '', private: meta.missing ? true : meta.down ? null : !!meta.private, sizeKb: meta.sizeKb || null, archived: !!meta.archived, auth: token ? 'user' : 'none',
    // (whether this person's own connection may push to it — what 「새 폴더」 offers first: 「GitHub 와 동기화」 when it may)
    canPush: meta.canPush ?? null, syncable: spec.host === GITHUB && SYNC.syncOn(),
    // (what one import may take on this server — 「새 폴더」 says it)
    maxBytes: LIMITS.maxBytes }
}

// a folder name not taken yet: the repository's, then 「repo (owner)」, then 「repo 2」…
async function freeName(info) {
  const taken = async (n) => (await q(`select 1 from pro_folders f where tenant_id=$1 and name=$2 and ${S.notTrashed('f')}`, [config.tenantId, n])).length > 0
  for (const n of [info.repo, `${info.repo} (${info.owner})`]) if (!(await taken(n))) return n
  for (let i = 2; i < 100; i++) if (!(await taken(`${info.repo} ${i}`))) return `${info.repo} ${i}`
  return `${info.repo} ${crypto.randomBytes(2).toString('hex')}`
}
// what 「새 폴더」 shows as soon as an address is pasted (nothing is made): the probe and the name it would get
export async function peek(url, user) {
  const info = await probe(url, user)
  return { ...info, name: await freeName(info) }
}

// ---------- the job ----------
export const RUNNING = new Set(['queued', 'fetching', 'checking', 'saving'])
export const now = () => new Date().toISOString()
export const newRun = () => crypto.randomBytes(6).toString('hex')
// the import as a page shows it: a job without a heartbeat for a while (a restart cut it off) shows as failed, and may be run again
export function originView(o, at = Date.now()) {
  if (!o) return null
  const stalled = RUNNING.has(o.state) && at - Date.parse(o.beat || 0) > LIMITS.stallMs
  const state = stalled ? 'failed' : o.state
  return {
    kind: o.kind || 'github', host: o.host, owner: o.owner, repo: o.repo, full: o.full, web: o.web, branch: o.branch, default_branch: o.default_branch, private: o.private ?? null,
    ...(o.dir ? { dir: o.dir } : {}), commit: o.commit || null, at: o.at || null, by_name: o.by_name || null, state, running: RUNNING.has(state), progress: RUNNING.has(state) ? o.progress || null : null,
    error: stalled ? L('가져오다 멈췄어요(서버가 다시 시작됐을 수 있어요). 다시 해 주세요.', 'The import stopped (the server may have restarted). Please run it again.') : state === 'failed' ? o.error || null : null,
    needsToken: state === 'failed' && !stalled && !!o.needsToken, left: o.left || null, files: o.files ?? null, bytes: o.bytes ?? null, lfs: o.lfs || 0, unchanged: !!o.unchanged, imports: o.imports || 0,
    commitUrl: o.commit && o.web ? `${o.web}/commit/${o.commit}` : null, branchUrl: o.web && o.branch ? `${o.web}/tree/${o.branch.split('/').map(encodeURIComponent).join('/')}` : null,
    // 「GitHub 와 동기화」 (folders/gitSync.js): the mode, who registered it (whose GitHub connection it uses), what was found before it
    // went in and who agreed, the last pull and push — the counts (올릴 것 · 받을 것) are added by gitSync.statusOf
    mode: o.mode === 'sync' ? 'sync' : 'snapshot', ...(o.mode === 'sync' ? SYNC.viewOf(o, at) : {}),
  }
}
// one write of the import's state, only while this run is the folder's run (a newer run, or the folder in the trash, ends this one)
export async function setOrigin(folderId, run, patch) {
  const [row] = await q(`update pro_folders set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{origin}', coalesce(settings->'origin', '{}'::jsonb) || $3::jsonb)
                         where id=$1 and settings->'origin'->>'run' = $2 and ${S.notTrashed('pro_folders')} returning settings->'origin' as origin`,
  [folderId, run, JSON.stringify({ ...patch, beat: now() })])
  return row?.origin || null
}

// at most LIMITS.parallel fetches at a time on this server: the others wait their turn (queued, with a heartbeat)
let active = 0
const waiting = []
export async function slot(beat) {
  if (active < LIMITS.parallel) { active++; return }
  const t = setInterval(() => { beat().catch(() => {}) }, 15000)
  try { await new Promise((res) => waiting.push(res)) } finally { clearInterval(t) }
}
export function release() { const next = waiting.shift(); if (next) next(); else active = Math.max(0, active - 1) }
// a turn now or none (never waits — a new item's type applied outside its import's own job, folders/knowledgeType.js) → release() | null
export function trySlot() {
  if (active >= LIMITS.parallel) return null
  active++
  let held = true
  return () => { if (held) { held = false; release() } }
}

const UNIT = { bytes: 1, KiB: 1024, MiB: MB, GiB: 1024 * MB }
// the bytes under a folder (the staging repository's objects)
export async function dirBytes(dir) {
  let n = 0
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) n += await dirBytes(p)
    else if (e.isFile()) n += (await fs.stat(p).catch(() => ({ size: 0 }))).size
  }
  return n
}

// the branch's newest commit, one deep, into the staging repository (refs/heads/src), stopped past the size or the time
// — the blobs over largeFileBytes not fetched at all (left out anyway: 'large'), when the host does partial fetches (github.com does; one
// that does not sends them, and they are left out as before)
async function fetchSnapshot(staging, t, branch, token, onProgress) {
  const ctl = {}
  let got = 0, pct = 0, phase = 'remote'
  const watch = setInterval(async () => {
    const n = await dirBytes(path.join(staging, '.git', 'objects'))
    got = Math.max(got, n)
    if (n > LIMITS.maxBytes) ctl.stop?.('size')
    if (await diskLow()) ctl.stop?.('disk')
  }, 1000)
  const onErr = (s) => {
    for (const piece of s.split(/[\r\n]+/)) {
      const r = /Receiving objects:\s+(\d+)%.*?(?:,\s+([\d.]+)\s+(bytes|KiB|MiB|GiB))?/.exec(piece)
      if (r) { phase = 'receive'; pct = Number(r[1]); if (r[2]) got = Math.max(got, Math.round(Number(r[2]) * UNIT[r[3]])) }
      const d = /Resolving deltas:\s+(\d+)%/.exec(piece)
      if (d) { phase = 'deltas'; pct = Number(d[1]) }
    }
    if (got > LIMITS.maxBytes) ctl.stop?.('size')
    onProgress({ phase, pct, bytes: got })
  }
  const cfg = path.join(staging, '.git', 'config')
  const own = await fs.readFile(cfg)
  const filter = LIMITS.filter ? [`--filter=blob:limit=${LIMITS.largeFileBytes + 1}`] : []
  try {
    await runGit(staging, [...remoteArgs(t), 'fetch', '--progress', '--no-tags', '--depth=1', ...filter, t.git, `+refs/heads/${branch}:refs/heads/src`], { env: remoteEnv(token), timeoutMs: LIMITS.timeoutMs, onErr, ctl })
  } catch (e) { throw remoteFailure(e, token, 'fetch') } finally {
    clearInterval(watch)
    // A partial fetch writes the address into the repository as the place to fetch what it left out from (remote.<url>.promisor): git
    // would go and fetch each such blob the moment anything asks for it — ls-tree -l asks every blob's size — with none of the settings
    // above. The staging repository's own config as git init wrote it comes back, so what was left out stays out (ls-tree: BAD,
    // cat-file: missing) and nothing else is ever fetched.
    await fs.writeFile(cfg, own)
  }
  return got
}

const LFS_HEAD = 'version https://git-lfs.github.com/spec/'
// the fetched tree, looked at: what an upload may not carry is left out ([{path, reason, line?}] — reason: symlink · submodule ·
// gitmodules · lfsconfig · path · name · large · a key's shape id), the rest counted against the limits; LFS pointers are kept as the
// small text files they are, and counted
async function look(staging) {
  const out = await G.git(staging, ['ls-tree', '-r', '-l', '-z', '--full-tree', 'refs/heads/src'])
  const keep = [], left = []
  for (const line of out.split('\0').filter(Boolean)) {
    const tab = line.indexOf('\t')
    const [mode, type, sha, size] = line.slice(0, tab).split(/\s+/)
    const p = line.slice(tab + 1)
    // (a blob the partial fetch did not bring — over largeFileBytes: its size is not known here, ls-tree says BAD)
    const absent = type === 'blob' && !/^\d+$/.test(size)
    const e = { path: p, mode, type, sha, size: absent ? 0 : Number(size) || 0 }
    const reason = type === 'commit' ? 'submodule' : SECRETS.structureOf(e) || (gitPart(p) ? 'path' : null) || (SECRETS.groupOf(p) === 'secret' ? 'name' : null)
      || (absent || e.size > LIMITS.largeFileBytes ? 'large' : null)
    if (reason) left.push({ path: p, reason })
    else keep.push(e)
  }
  if (keep.length > LIMITS.maxFiles) {
    throw err(413, L(`파일이 너무 많아요(${keep.length.toLocaleString()}개) — 한 번에 ${LIMITS.maxFiles.toLocaleString()}개까지 가져와요.`, `Too many files (${keep.length.toLocaleString()}) — up to ${LIMITS.maxFiles.toLocaleString()} are taken at a time.`), 'gh_too_many')
  }
  const total = keep.reduce((n, e) => n + e.size, 0)
  if (total > LIMITS.maxBytes) {
    throw err(413, L(`파일을 모두 합친 크기가 ${fmtBytes(total)}예요 — 한 번에 ${fmtBytes(LIMITS.maxBytes)}까지 가져와요.`, `The files come to ${fmtBytes(total)} together — up to ${fmtBytes(LIMITS.maxBytes)} is taken at a time.`), 'gh_too_big')
  }
  // keys of a sure shape in the text files, and LFS pointers: one reader for every small blob
  const bySha = new Map()
  for (const e of keep) if (e.size <= SECRETS.TEXT_MAX) { if (!bySha.has(e.sha)) bySha.set(e.sha, []); bySha.get(e.sha).push(e) }
  const shape = new Map(), lfs = new Set()
  await G.catBatch(staging, [...bySha.keys()], (sha, buf) => {
    const hit = SECRETS.blockIn(buf)
    if (hit) shape.set(sha, hit)
    else if (buf.length < 1024 && buf.subarray(0, LFS_HEAD.length).toString('latin1') === LFS_HEAD) lfs.add(sha)
  }, { timeout: LIMITS.timeoutMs })
  const kept = keep.filter((e) => {
    const hit = shape.get(e.sha)
    if (hit) left.push({ path: e.path, reason: hit.reason, line: hit.line })
    return !hit
  })
  return { kept, left, bytes: kept.reduce((n, e) => n + e.size, 0), lfs: kept.filter((e) => lfs.has(e.sha)).length }
}

// the fetched tree without what is left out, as a commit of no parent (refs/heads/snap) — what the folder fetches
async function snapshot(staging, left) {
  const env = { GIT_INDEX_FILE: path.join(staging, '.git', 'pgl-index') }
  await G.git(staging, ['read-tree', 'refs/heads/src'], { env })
  if (left.length) await G.git(staging, ['update-index', '--force-remove', '-z', '--stdin'], { env, input: `${left.map((x) => x.path).join('\0')}\0` })
  const tree = (await G.git(staging, ['write-tree'], { env })).trim()
  const who = { GIT_AUTHOR_NAME: 'pgpt-pro', GIT_AUTHOR_EMAIL: 'folders@pgpt-pro.local', GIT_COMMITTER_NAME: 'pgpt-pro', GIT_COMMITTER_EMAIL: 'folders@pgpt-pro.local' }
  const snap = (await G.git(staging, ['commit-tree', tree, '-m', 'snapshot'], { env: who })).trim()
  await G.git(staging, ['update-ref', 'refs/heads/snap', snap])
  return tree
}

const REASON = { symlink: ['링크', 'link'], submodule: ['하위 저장소', 'submodule'], gitmodules: ['.gitmodules', '.gitmodules'], lfsconfig: ['.lfsconfig', '.lfsconfig'],
  path: ['git 제어 경로', 'git control path'], name: ['비밀 파일', 'secret file'], large: ['큰 파일', 'large file'] }
const reasonWord = (r) => L(...(REASON[r] || ['열쇠 · 토큰이 든 파일', 'file holding a key or token']))
const leftSummary = (left) => {
  const by = {}
  for (const x of left) { const k = REASON[x.reason] ? x.reason : 'shape'; by[k] = (by[k] || 0) + 1 }
  return { total: left.length, by, paths: left.slice(0, 30).map((x) => ({ path: x.path, reason: x.reason, word: reasonWord(x.reason) })) }
}

// The snapshot into the folder, in its writer's turn: only on top of what the last import left (main moved meanwhile → refused, the
// folder as it is); the same tree as main → nothing to commit. → {local, unchanged}
async function land(folder, user, o, staging, tree, sha) {
  const repo = folder.repo_path
  const head = await G.head(repo, 'refs/heads/main')
  if (!head || head !== o.local) {
    throw err(409, o.commit
      ? L('이 지식에서 바뀐 것이 있어 GitHub 의 새 판을 바로 받을 수 없어요 — 「다시 받기」는 가져온 뒤 이 지식을 고치지 않았을 때만 해요.', "This knowledge has changed, so GitHub's newer version can't be taken as is — taking it again only works while the knowledge is unchanged since the import.")
      : L('가져오는 동안 이 지식에 다른 파일이 들어와 그만뒀어요. 다시 해 주세요.', 'Other files came into this knowledge during the import, so it stopped. Please run it again.'), 'gh_diverged')
  }
  const cur = (await G.git(repo, ['rev-parse', `${head}^{tree}`])).trim()
  if (cur === tree) return { local: head, unchanged: true }
  await G.git(repo, ['fetch', '-q', '--no-tags', staging, '+refs/heads/snap:refs/pgl-import/snap'])
  try {
    const short = sha.slice(0, 7)
    const subject = o.commit
      ? L(`GitHub 에서 다시 받음: ${o.full} · ${o.branch} @ ${short}`, `Taken again from GitHub: ${o.full} · ${o.branch} @ ${short}`)
      : L(`GitHub 에서 가져옴: ${o.full} · ${o.branch} @ ${short}`, `Taken from GitHub: ${o.full} · ${o.branch} @ ${short}`)
    const msg = `${subject}\n\n${o.web}/tree/${o.branch}${o.dir ? `/${o.dir}` : ''}\n${L('커밋', 'commit')} ${sha}`
    const name = user.name || 'pgpt-pro', email = user.email || 'folders@pgpt-pro.local'
    const commit = (await G.git(repo, ['commit-tree', tree, '-p', head, '-m', msg], { env: { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email } })).trim()
    await G.git(repo, ['merge', '--ff-only', '-q', commit])
    return { local: commit, unchanged: false }
  } finally { await G.git(repo, ['update-ref', '-d', 'refs/pgl-import/snap'], { check: false }) }
}

const STOP = Symbol('superseded')
const importsRoot = () => path.join(S.foldersRoot(), '.imports')
const jobs = new Map()   // run → promise (tests wait on it)
// Staging repositories no run uses any more — a restart cut their run off (up to the import limit each, on the folders' shared disk):
// gone at every run's start, once when the server starts and every night (folders/gc.js). Each is <folder id>-<run>: kept while that run
// is this server's or still the folder's own run with a heartbeat (another server's); without a database answer, only an old one goes.
export async function sweep() {
  const root = importsRoot()
  let gone = 0
  for (const n of await fs.readdir(root).catch(() => [])) {
    const p = path.join(root, n)
    const cut = n.lastIndexOf('-')
    const folderId = n.slice(0, cut), run = n.slice(cut + 1)
    if (jobs.has(run)) continue
    const st = await fs.stat(p).catch(() => null)
    if (!st) continue
    let live
    try {
      const o = cut > 0 ? (await S.folderById(folderId))?.settings?.origin : null
      live = !!o && o.run === run && originView(o).running
    } catch { live = Date.now() - st.mtimeMs < 6 * 3600 * 1000 }
    if (!live) { await fs.rm(p, { recursive: true, force: true }).catch(() => {}); gone++ }
  }
  return gone
}
export const settled = (run) => jobs.get(run) || Promise.resolve()

// one run: wait for a turn, fetch, look, land, index. Every step writes the state; a newer run or the trash ends this one quietly.
export function launch(folderId, user, run) {
  const p = job(folderId, user, run).catch((e) => console.warn('[folders/github] job', e.message)).finally(() => jobs.delete(run))
  jobs.set(run, p)
  return p
}
async function job(folderId, user, run) {
  const set = async (patch) => { const o = await setOrigin(folderId, run, patch); if (!o) throw STOP; return o }
  let staging = null
  let held = false
  let unset = null
  try {
    await slot(() => set({}))
    held = true
    const folder = await S.folderById(folderId)
    const o = folder?.settings?.origin
    if (!o || o.run !== run) return
    const spec = { host: o.host, owner: o.owner, repo: o.repo, full: o.full, web: o.web }
    // the disk, now that it is this run's turn: room for twice what the fetch may write, set aside until the run ends
    let aside = 2 * estimate(o.size_kb)
    await room(aside)
    unset = setAside(aside)
    // 「GitHub 와 동기화」: the commit as it is, into the folder's own repository (folders/gitSync.js) — with the registrant's connection
    if (o.mode === 'sync') return await SYNC.registerJob(folder, o, set, { aside })
    const token = await tokenOf(user, spec)
    await set({ state: 'fetching', progress: { phase: 'remote', pct: 0, bytes: 0 } })
    sweep().catch(() => {})
    staging = path.join(importsRoot(), `${folderId}-${run}`)
    await fs.mkdir(staging, { recursive: true })
    // (a repository of its own with a work tree that is never checked out: git takes a temporary index only where there is one)
    await G.git(staging, ['init', '-q'])
    let last = 0
    await fetchSnapshot(staging, transport(spec), o.branch, token, (progress) => {
      if (Date.now() - last < 1000) return
      last = Date.now()
      setOrigin(folderId, run, { progress }).catch(() => {})
    })
    const sha = (await G.git(staging, ['rev-parse', '--verify', 'refs/heads/src^{commit}'])).trim()
    await set({ state: 'checking', progress: null })
    if (o.dir) { const dir = await narrow(staging, o.dir); if (dir !== o.dir) await set({ dir }) }
    const seen = await look(staging)
    // what the folder takes is known now: its own copy (packed — at most that size) and its files on disk
    unset(); aside = 2 * seen.bytes
    await room(aside)
    unset = setAside(aside)
    const tree = await snapshot(staging, seen.left)
    await set({ state: 'saving' })
    const out = await S.serial(folderId, () => land(folder, user, o, staging, tree, sha))
    await set({ state: 'done', commit: sha, local: out.local, at: now(), unchanged: out.unchanged, error: null, progress: null, files: seen.kept.length, bytes: seen.bytes,
      lfs: seen.lfs, left: leftSummary(seen.left), imports: (o.imports || 0) + (out.unchanged ? 0 : 1) })
    await S.touch(folder)
    // (the type of a new item, from this first content — inside this run's turn, before the turn is given back: design 「무게와 상한」 of
    // openspec/changes/knowledge-types. A skill made here is the same item: the index below reads it as one)
    await applyType(folderId)
    const fresh = await S.folderById(folderId)
    const indexed = fresh ? reindex(fresh).catch((e) => console.warn('[folders/github] index', e.message)) : null
    if (TEST.awaitIndex) await indexed
    for (const m of await S.members(folderId).catch(() => [])) if (m.type === 'user') emit(m.id, 'folders', { slug: folder.slug })
  } catch (e) {
    if (e === STOP) return
    if (!e.status) console.warn('[folders/github] import', e.message)
    const message = e.status ? e.message : L('가져오지 못했어요. 잠시 뒤 다시 해 주세요.', "Couldn't take it. Please try again in a moment.")
    await setOrigin(folderId, run, { state: 'failed', error: message, code: e.code || null, needsToken: !!e.needsToken, progress: null }).catch(() => {})
  } finally {
    unset?.()
    if (held) release()
    if (staging) await fs.rm(staging, { recursive: true, force: true }).catch(() => {})
  }
}

// the type of a new item from its first content (folders/knowledgeType.js applyFirst) while this server's fetch turn is held — the import job
// (and a sync registration — folders/gitSync.js) call it before they give their turn back
export async function applyType(folderId) {
  const f = await S.folderById(folderId)
  if (!f?.settings?.type_auto || f.settings.type_auto.state === 'done') return null
  return (await import('./knowledgeType.js')).applyFirst(f, { held: true }).catch((e) => { console.warn('[folders/github] type', e.message); return null })
}

// 「가져오기」: the address probed again (nothing the page said is trusted), the folder made at once — empty, its state queued — and the
// fetch started behind it. → the folder row (its settings.origin)
// type (openspec/changes/knowledge-types): 'auto' (the default — 「내용을 보고 정하기」: the first content decides — folders/knowledgeType.js) ·
// 'knowledge' (「지식으로 두기」: never judged, never suggested again — type_kept)
// subfolder: only the folder the address names (…/tree/<branch>/<folder>) — a snapshot only; without it the whole branch comes, as ever
export async function startImport(user, { url, name, description, mode, type = 'auto', subfolder = false } = {}) {
  const sync = mode === 'sync'
  if (!['auto', 'knowledge'].includes(type)) throw err(400, L('유형은 「내용을 보고 정하기」나 「지식으로 두기」예요.', 'The type is “Decide by its content” or “Keep as knowledge”.'), 'bad_type')
  if (sync && !SYNC.syncOn()) throw err(403, L('이 서버에서는 GitHub 와 동기화하는 지식을 만들 수 없어요. 「한 번 가져오기」로 만들어 주세요.', "Knowledge synced with GitHub can't be made on this server. Use “Import once”."), 'gh_sync_off')
  const info = await probe(String(url ?? ''), user)
  if (sync && info.host !== GITHUB) throw err(400, L('GitHub(github.com) 저장소만 동기화할 수 있어요. 이 저장소는 「한 번 가져오기」로 만들어 주세요.', 'Only GitHub (github.com) repositories can be synced. Use “Import once” for this one.'), 'gh_sync_host')
  const dir = subfolder ? folderOf(info.ref, info.branch) : ''
  if (dir && sync) throw err(400, L('저장소의 폴더 하나는 「한 번 가져오기」로만 가져와요.', 'One folder of a repository can only be imported once, not synced.'), 'gh_bad_folder')
  const last = dir.split('/').filter((p) => p.toLowerCase() !== 'skill.md').at(-1)
  const nm = String(name || '').trim() || await freeName(last ? { ...info, repo: last } : info)
  const desc = String(description ?? '').trim() ? String(description).trim().slice(0, 300) : info.description
  const run = newRun()
  const origin = { kind: 'github', host: info.host, owner: info.owner, repo: info.repo, full: info.full, web: info.web, branch: info.branch, default_branch: info.defaultBranch,
    private: info.private, by: String(user.id), by_name: user.name || null, created_at: now(), state: 'queued', run, beat: now(), progress: null, commit: null, error: null,
    size_kb: info.sizeKb || null, ...(dir ? { dir } : {}), ...(sync ? { mode: 'sync' } : {}) }
  const folder = await S.createFolder(user, { name: nm, description: desc, origin, type, typeVia: 'github' })
  launch(folder.id, user, run)
  return folder
}

// 「GitHub 에서 다시 받기」 (and 「다시 시도」 after a failed import): the branch's newest, only while the folder holds what the last import
// left. Already there → {upToDate}; otherwise a new run → {started, run}.
export async function pull(folder, user) {
  const o = folder.settings?.origin
  if (!o) throw err(400, L('GitHub 에서 가져온 지식이 아니에요.', "This knowledge wasn't taken from GitHub."), 'gh_not_imported')
  // (a skill's main is what runs read: only those who may merge it take GitHub's into it — openspec/changes/knowledge-types 결정 6)
  await (await import('./skills.js')).assertMainWrite(folder, user)
  if (originView(o).running) throw err(409, L('지금 가져오는 중이에요. 끝나면 다시 해 주세요.', "It's being taken now. Please try again once it's done."), 'gh_busy')
  // 「GitHub 와 동기화」: 「GitHub 에서 받기」 (fast-forward only — folders/gitSync.js); a registration that failed before anything went in
  // runs again below like a failed import
  if (o.mode === 'sync') {
    if (o.state === 'review') throw err(409, L('소유자가 등록을 확인하기를 기다리고 있어요.', 'Waiting for the owner to confirm the registration.'), 'gh_review')
    if (o.commit) return SYNC.pull(folder, user)
  }
  const head = await G.head(folder.repo_path, 'refs/heads/main')
  if (head !== o.local) {
    throw err(409, L('이 지식에서 바뀐 것이 있어 GitHub 의 새 판을 바로 받을 수 없어요 — 「다시 받기」는 가져온 뒤 이 지식을 고치지 않았을 때만 해요.', "This knowledge has changed, so GitHub's newer version can't be taken as is — taking it again only works while the knowledge is unchanged since the import."), 'gh_diverged')
  }
  // (a sync folder's registration, run again: with the registrant's connection, as it always fetches)
  const info = await probe({ host: o.host, owner: o.owner, repo: o.repo, full: o.full, web: o.web, ref: o.branch }, o.mode === 'sync' ? { id: o.by } : user)
  if (info.branch !== o.branch) throw err(400, L(`브랜치 ‘${o.branch}’가 GitHub 에 없어요.`, `The branch ‘${o.branch}’ is no longer on GitHub.`), 'gh_no_branch')
  if (o.state === 'done' && o.commit && info.sha === o.commit) return { upToDate: true, commit: o.commit }
  const run = newRun()
  const [row] = await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', (settings->'origin') || $3::jsonb)
                         where id=$1 and settings->'origin'->>'run' is not distinct from $2 and ${S.notTrashed('pro_folders')} returning id`,
  [folder.id, o.run || null, JSON.stringify({ run, state: 'queued', beat: now(), error: null, code: null, needsToken: false, progress: null, by_pull: String(user.id), size_kb: info.sizeKb || null })])
  if (!row) throw err(409, L('지금 가져오는 중이에요. 끝나면 다시 해 주세요.', "It's being taken now. Please try again once it's done."), 'gh_busy')
  launch(folder.id, user, run)
  return { started: true, run }
}

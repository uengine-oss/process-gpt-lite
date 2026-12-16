'use strict'
// The Process GPT tools of a chat run (design docs/local-agents/design.md §13, desktop 0.2.8): what the stdio MCP server the CLI starts
// (mcp/server.js) hands to the app. The person asks their own CLI in the chat — 「내 PC 의 ○○ 스킬을 등록해 줘」, 「이 폴더 올려 줘」 — and
// the CLI, reading the tools' descriptions (mcp/tools.js), calls one. Nothing here reads the person's words.
//   lite_list_pc_skills   the skills on this computer: Claude Code's (~/.claude/skills or $CLAUDE_CONFIG_DIR/skills), Codex's
//                         ($CODEX_HOME/skills, ~/.agents/skills), the run's work folder's .claude/skills — or under a folder the person named
//   lite_list_my_skills   the person's skills on the server (theirs and the company's) — read-only, with the run's tool token
//   lite_propose_skill    one skill folder, read here by the app (the model never carries a file): the champion folders' scan (sync.js —
//                         the same groups, key shapes, links and git control files left out), a SKILL.md at its top, a skill's size; then
//                         the files go to the server as a PROPOSAL, which shows the card 「스킬을 등록할까요?」 in the chat. Registered only
//                         when the person presses 「등록」 there.
//   lite_list_my_folders  the shared folders the person is a member of — read-only
//   lite_propose_folder   one folder of this computer: the champion folders' own pick and first look (sync.js FolderSync.pick — the same
//                         checks, the same preview); the preview goes to the server, which shows 「폴더를 올릴까요?」. When the person presses
//                         「올리기」 there, the server makes the Lite folder and asks this app over its link (tools:upload) to bind and upload
//                         it — FolderSync.bind, the existing upload, with the card as the person's yes. The server names only a pick this app
//                         made for a proposal of one of its runs: it never names a path, and a pick of the page's own dialog is never bound
//                         this way.
// Which folders: one the person or the list named, as an absolute path, ~/…, or relative to the CLI's work folder (never escaping it). Never
// a link (the named folder itself — the folder it points to may be named instead), the disk's or a volume's top, the home folder or above
// it, the system's folders (~/Library — a cloud drive's folders in it aside —, /System, /usr, /var's system places — its temporary and
// cache folders too —, /opt/homebrew, ~/snap, /run/user, C:\Windows, AppData …), anything in the CLIs' own homes (~/.claude, ~/.codex,
// ~/.agents — only their skills folders may be named), any hidden folder right under the home folder (~/.ssh, ~/.kube, ~/.docker, ~/.config,
// keyrings, browser profiles …) and what is in it, a folder of the champion folders' secret or personal groups anywhere on its path (.ssh,
// .aws, .gnupg, .claude/projects, .codex/sessions, .vscode …), or this app's data.
// A folder proposed from a chat goes up only as it was shown: the card's 「올리기」 makes the upload look at it again (checked again, its real
// path unchanged), and when what would go up is not what the proposal's first look found (each path with its size, inode and
// modification time), nothing goes up — the card says the folder changed; the upload's own round holds to the same files once more,
// before and after it reads them (FolderSync.round — strict).
//   browser_*             the app's browser, driven by the CLI one action a call (change local-agent-browser-mcp): only for a run the
//                         server says may (job.tools.browser); each call goes to the server with the run's token (POST /browser), which
//                         hands it to a browser task of the person's as that task's model (server/lib/localAgents/pcBrowser.js). The page
//                         is read and acted on where the person's browser tasks run — this PC's app browser (browser/host.js, over this
//                         app's link, as for any browser task) by its 「브라우저 작업」 setting, else the server's. Nothing of the browser
//                         is opened to the CLI here: no port, no debugger, no profile folder — only the tool calls, with this run's key.
// The channel: one local socket of this app — a unix socket in a temporary folder only this user can open (0700), a named pipe on
// Windows (which any local program may open: there the boundary is the key). Each chat run has its own key, 32 random bytes, in the MCP
// server's config file (0600, in the run's own state folder) — a call without it gets nothing — and the run's token for the server stays in
// this process.
const crypto = require('node:crypto')
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const { EventEmitter } = require('node:events')
const SY = require('./sync')
const RS = require('./runSettings')
const MT = require('../mcp/tools')

const WIN = process.platform === 'win32'
const CASELESS = process.platform === 'darwin' || WIN
// A skill's size: no limit of its own — the champion folders' (one upload's) limits, which scan() already counts (secret-shapes.json:
// headMaxFiles · pushMaxBytes — openspec/changes/skill-size-no-limit). A server that does not say skillBatch for the run (an older one)
// takes a skill as JSON within its old limits — these, kept only for it.
const LEGACY_SKILL_MAX_FILES = 300
const LEGACY_SKILL_MAX_BYTES = 8 * 1024 * 1024
const LIST_MAX = 200
const HTTP_MS = 120_000
// a browser call: the server answers within its own wait (4 minutes at most — pcBrowser.js WAIT_MS) — a little more here
const BROWSER_HTTP_MS = 270_000
const nfc = (s) => String(s).normalize('NFC')
const T = (lang, ko, en) => (lang === 'en' ? en : ko)
const sizeText = (b) => (b >= 100 * 1024 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`)
const isInside = (child, parent) => { const r = path.relative(parent, child); return r === '' || (!!r && !r.startsWith('..') && !path.isAbsolute(r)) }
const same = (a, b) => (CASELESS ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase() : path.resolve(a) === path.resolve(b))
// (the disk's own spelling: a CLAUDE_CONFIG_DIR written in another case than the folder's is still that folder)
const realOr = (p) => { try { return fs.realpathSync.native(p) } catch { return path.resolve(p) } }

// ---------- which folder ----------
// the text a tool was given → an absolute path, or {error}: '~' and '~/…' are the home folder; a relative path is the work folder's and may
// not leave it
function resolvePath(input, { cwd, home = os.homedir() } = {}) {
  const s = String(input ?? '').trim()
  if (!s || s.length > 4096 || s.includes('\0')) return { error: 'bad_path' }
  let abs
  if (s === '~' || s.startsWith('~/') || (WIN && s.startsWith('~\\'))) abs = path.resolve(home, s.slice(2))
  else if (s.startsWith('~')) return { error: 'bad_path' }
  else if (path.isAbsolute(s)) abs = path.resolve(s)
  else {
    if (!cwd) return { error: 'bad_path' }
    abs = path.resolve(cwd, s)
    if (!isInside(abs, path.resolve(cwd))) return { error: 'escapes' }
  }
  return { abs: nfc(abs) }
}

// the system's own folders: never one of them, never inside one (exact: only that folder itself — a person's folder may be below it).
// /var (macOS: /private/var) is the system's as a whole — its state, logs, databases, caches and each user's own temporary files — but for
// a person's places under it: a home there (Fedora Silverblue's /var/home), a site's folder (/var/www/…), a service's data (/var/srv/…) —
// varOwn. A volume's top (/Volumes/<name>, /media/<user>/<name> …) — volumeTop
const VAR_OWN = ['home', 'www', 'srv']
function systemFolders(home = os.homedir(), env = process.env) {
  if (WIN) {
    const e = (k) => env[k] || ''
    return { inside: [e('SystemRoot') || 'C:\\Windows', e('ProgramFiles'), e('ProgramFiles(x86)'), e('ProgramData'), e('APPDATA'), e('LOCALAPPDATA'), path.join(home, 'AppData')].filter(Boolean),
      exact: [path.join(path.parse(home).root, 'Users')] }
  }
  return { inside: ['/System', '/Library', '/usr', '/bin', '/sbin', '/etc', '/private/etc', '/dev', '/proc', '/sys', '/boot', '/root', '/Applications',
    '/opt/homebrew', '/snap', '/run/user', path.join(home, 'Library'), path.join(home, 'snap')],
    exact: ['/Users', '/home', '/Volumes', '/private', '/var', '/private/var', '/tmp', '/private/tmp', '/opt', '/mnt', '/media', '/run', '/run/media'] }
}
// the top of a mounted volume: /Volumes/<name> (macOS), /mnt/<name> · /media/<name> · /media/<user>/<name> · /run/media/<user> and
// /run/media/<user>/<name> (Linux)
function volumeTop(real) {
  if (WIN) return false
  const up = path.dirname(real)
  const up2 = path.dirname(up)
  return ['/Volumes', '/mnt', '/media', '/run/media'].some((d) => same(up, d)) || ['/media', '/run/media'].some((d) => same(up2, d))
}
// a folder of a cloud drive's app: a person's own work, although ~/Library is the system's — ~/Library/CloudStorage/<Dropbox · OneDrive ·
// Google Drive …>/<folder>…, iCloud Drive (~/Library/Mobile Documents/com~apple~CloudDocs/<folder>…) and an app's iCloud documents
// (~/Library/Mobile Documents/<app>/Documents/<folder>…). Never the place itself or a drive's top, never an app's own iCloud data (mail,
// text replacements, settings), never a hidden folder in a drive (its cache, its trash)
function inCloudDrive(real, home) {
  const r = path.relative(path.join(home, 'Library'), real)
  if (!r || r.startsWith('..') || path.isAbsolute(r)) return false
  const seg = r.split(path.sep)
  if (seg.slice(1).some((x) => x.startsWith('.'))) return false
  if (seg[0] === 'CloudStorage') return seg.length >= 3
  if (seg[0] !== 'Mobile Documents') return false
  if (seg[1] === 'com~apple~CloudDocs') return seg.length >= 3
  return seg[2] === 'Documents' && seg.length >= 4
}
// the system folders rule for one real path (home: its real path) → true when it is one of them, in one, or a volume's top. A system
// folder that holds the home folder (the home's own way there is refused as above the home) leaves what is in the home to the other rules
function systemFolderOf(real, h, env = process.env) {
  const sys = systemFolders(h, env)
  const cloud = !WIN && inCloudDrive(real, h)
  const inHome = isInside(real, h)
  for (const d of sys.inside) {
    const r = realOr(d)
    if (inHome && isInside(h, r)) continue
    if (cloud && same(r, realOr(path.join(h, 'Library')))) continue
    if (same(real, r) || isInside(real, r)) return true
  }
  for (const d of sys.exact) if (same(real, realOr(d))) return true
  if (!WIN && !inHome) {
    for (const v of ['/var', '/private/var']) {
      const rv = realOr(v)
      if (isInside(real, rv) && !VAR_OWN.includes(path.relative(rv, real).split(path.sep)[0])) return true
    }
  }
  return volumeTop(real)
}

// why this folder is not one to send, or null → {error} | {real}
async function checkFolder(abs, { home = os.homedir(), env = process.env, dataDir = null, rules = SY.compileRules() } = {}) {
  let st
  try { st = await fsp.lstat(abs) } catch { return { error: 'not_found' } }
  // (the named folder itself is never a link: the folder it leads to is named instead — nothing is followed)
  if (st.isSymbolicLink()) return { error: 'link' }
  if (!st.isDirectory()) return { error: 'not_folder' }
  const real = nfc(await fsp.realpath(abs))
  if (path.parse(real).root === real || (CASELESS && path.parse(real).root.toLowerCase() === real.toLowerCase())) return { error: 'system_folder' }
  const h = realOr(home)
  if (same(real, h) || isInside(h, real)) return { error: 'home_folder' }
  if (systemFolderOf(real, h, env)) return { error: 'system_folder' }
  // the CLIs' own homes (their sign-ins, settings, histories, sessions): nothing in them but their skills folders
  const homes = cliHomes(home, env).map(realOr)
  const inSkills = homes.some((d) => isInside(real, path.join(d, 'skills')))
  if (!inSkills && homes.some((d) => same(real, d) || isInside(real, d))) return { error: 'cli_home' }
  // a folder of the champion folders' secret or personal groups anywhere on the way (.ssh, .aws, .gnupg · .claude/projects, .codex/sessions,
  // .vscode …) — by the names on its whole path
  const rel = path.relative(path.parse(real).root, real).split(path.sep).join('/')
  const g = SY.groupOf(rules, rel, true)
  if (g === 'secret') return { error: 'secret_folder' }
  if (g === 'personal') return { error: 'personal_folder' }
  // a hidden folder right under the home folder, and what is in it: a program's own place (~/.kube, ~/.docker, ~/.config, keyrings, browser
  // profiles …) — the CLIs' skills folders aside
  const under = path.relative(h, real)
  if (!inSkills && under && !under.startsWith('..') && !path.isAbsolute(under) && under.split(path.sep)[0].startsWith('.')) return { error: 'hidden_folder' }
  if (dataDir) {
    const data = realOr(dataDir)
    if (isInside(data, real) || isInside(real, path.dirname(data))) return { error: 'app_folder' }
  }
  try { await fsp.access(real, fs.constants.R_OK) } catch { return { error: 'not_readable' } }
  return { real }
}

// the CLIs' own homes on this computer (the run's environment names theirs when they moved them)
const cliHomes = (home = os.homedir(), env = process.env) => [env.CLAUDE_CONFIG_DIR, path.join(home, '.claude'), env.CODEX_HOME, path.join(home, '.codex'), path.join(home, '.agents')].filter(Boolean)

// what the person sees of where a folder is: the home folder as ~ (never sent to the server — only the CLI hears it)
const shown = (p, home = os.homedir()) => (isInside(p, home) ? `~${path.sep}${path.relative(home, p)}`.replace(/[\\/]$/, '') : p)

// ---------- skills on this computer ----------
// where a CLI keeps the skills it finds by itself (env: the run's — its config folders)
function skillRoots({ cwd = null, home = os.homedir(), env = process.env } = {}) {
  const claude = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude')
  const codex = env.CODEX_HOME || path.join(home, '.codex')
  return [
    { where: 'claude', dir: path.join(claude, 'skills') },
    { where: 'codex', dir: path.join(codex, 'skills') },
    { where: 'agents', dir: path.join(home, '.agents', 'skills') },
    ...(cwd ? [{ where: 'work', dir: path.join(cwd, '.claude', 'skills') }] : []),
  ]
}
// a SKILL.md's head → {name, description}
async function headOf(file) {
  let fh
  try {
    fh = await fsp.open(file, 'r')
    const b = Buffer.alloc(16384)
    const { bytesRead } = await fh.read(b, 0, b.length, 0)
    const text = b.subarray(0, bytesRead).toString('utf8')
    const fm = SY.frontMatter(text)
    return { name: String(fm.name || '').slice(0, 80), description: String(fm.description || '').replace(/\s+/g, ' ').slice(0, 300), runs: RS.frontRuns(text, { truncated: bytesRead >= b.length }) }
  } catch { return null } finally { await fh?.close().catch(() => {}) }
}
// the skills in one folder: the folder itself when it holds a SKILL.md, else each folder one level down that does. A link is listed as one
// (its own target named — never read through)
async function skillsIn(dir, where, home) {
  const out = []
  let st
  try { st = await fsp.lstat(dir) } catch { return out }
  if (st.isSymbolicLink() || !st.isDirectory()) return out
  if (fs.existsSync(path.join(dir, 'SKILL.md'))) {
    const h = await headOf(path.join(dir, 'SKILL.md'))
    if (h) out.push({ name: h.name || path.basename(dir), description: h.description, path: shown(dir, home), where, runs: h.runs.length > 0 })
    return out
  }
  let ents = []
  try { ents = await fsp.readdir(dir, { withFileTypes: true }) } catch { return out }
  for (const e of ents.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (out.length >= LIST_MAX) break
    if (e.name.startsWith('.')) continue
    const p = path.join(dir, e.name)
    if (e.isSymbolicLink()) {
      let to = null
      try { to = path.resolve(dir, await fsp.readlink(p)) } catch { /* unreadable */ }
      out.push({ name: e.name, description: '', path: shown(p, home), where, link: true, ...(to ? { pointsTo: shown(to, home) } : {}) })
      continue
    }
    if (!e.isDirectory() || !fs.existsSync(path.join(p, 'SKILL.md'))) continue
    const h = await headOf(path.join(p, 'SKILL.md'))
    if (h) out.push({ name: h.name || e.name, description: h.description, path: shown(p, home), where, runs: h.runs.length > 0 })
  }
  return out
}

// ---------- a skill read here ----------
// the champion folders' scan of the skill folder (sync.js — the same rules), then its files → {skill} | {error, detail}
// git's own control files of a skill folder (its .gitignore · .gitattributes — the scan already leaves .gitmodules · .lfsconfig out): a
// skill's folder on the server is the server's own repository, so they stay here (counted as left out)
const CONTROL = new Set(['.gitignore', '.gitattributes', '.gitmodules', '.lfsconfig'])
// (as Windows and a Mac read a name: case aside, trailing dots and spaces dropped)
const isControl = (rel) => CONTROL.has(String(rel).split('/').pop().trim().toLowerCase().replace(/[. ]+$/, ''))
// legacy: an older server (JSON, 300 files · 8 MB) — else one upload's limits (scan's warnings). files: [{path, size, buf}]
async function packSkill(dir, { gitDir, rules = SY.compileRules(), places, legacy = false } = {}) {
  const s = await SY.scan(dir, { gitDir, rules, ...(places ? { places } : {}) })
  const control = s.files.filter(isControl)
  if (control.length) {
    s.files = s.files.filter((r) => !isControl(r))
    const g = s.preview.excluded.find((x) => x.group === 'structure') || (s.preview.excluded.push({ group: 'structure', count: 0, samples: [] }), s.preview.excluded.at(-1))
    g.count += control.length
    g.samples = [...g.samples, ...control].slice(0, 5)
  }
  if (!s.files.includes('SKILL.md')) return { error: 'no_skill_md' }
  if (legacy && s.files.length > LEGACY_SKILL_MAX_FILES) return { error: 'legacy_too_many', detail: { files: s.files.length, max: LEGACY_SKILL_MAX_FILES } }
  for (const w of ['too_many', 'too_big']) if (!legacy && s.preview.warnings.includes(w)) return { error: w, detail: { files: s.preview.files, bytes: s.preview.bytes } }
  const maxBytes = legacy ? LEGACY_SKILL_MAX_BYTES : rules.limits.pushMaxBytes
  const files = []
  let bytes = 0
  // (the folder as the disk spells it, like each file below — on Windows a short 8.3 name and its long one are the same folder)
  const root = realOr(dir)
  for (const rel of s.files) {
    const abs = path.join(dir, ...rel.split('/'))
    // (each file once more as it is now: a plain file inside the folder, never a link)
    const st = await fsp.lstat(abs).catch(() => null)
    if (!st || !st.isFile() || st.isSymbolicLink()) continue
    if (!isInside(realOr(abs), root)) continue
    bytes += st.size
    if (bytes > maxBytes) return { error: legacy ? 'legacy_too_big' : 'too_big', detail: { bytes, max: maxBytes } }
    const buf = await fsp.readFile(abs)
    files.push({ path: rel, size: buf.length, buf })
  }
  const md = files.find((f) => f.path === 'SKILL.md')
  // (its SKILL.md was listed but is not a plain file inside the folder now — gone, or a link since)
  if (!md) return { error: 'no_skill_md' }
  const text = md.buf.toString('utf8')
  const fm = SY.frontMatter(text)
  // what would run on the computer of whoever uses it: the front matter's run keys (hooks, allowed-tools …) and settings files in it
  const runs = RS.frontRuns(text)
  const runFiles = files.map((f) => f.path).filter((p) => RS.FILES.some((x) => p.toLowerCase() === x || p.toLowerCase().endsWith(`/${x}`)))
  return {
    skill: {
      name: String(fm.name || '').trim(), description: String(fm.description || '').replace(/\s+/g, ' ').trim().slice(0, 1000),
      files, bytes: files.reduce((n, f) => n + f.size, 0), runs, runFiles,
      excluded: s.preview.excluded, flagged: s.report.flagged || 0, warnings: s.preview.warnings.filter((w) => w !== 'empty'),
    },
  }
}

// A skill's files as one batch — the folder upload's own form (the server reads it with lib/folders/batchBody.js readBatch; the page writes
// it with src/folderDrop.js batchBody — the server's test reads all three the same): "PGLB1\n" · u32 meta length · meta JSON
// ({...meta, count}) · per file u16 path length · path (UTF-8) · u32 size · its bytes
const MAGIC = Buffer.from('PGLB1\n')
function batchOf(files, meta) {
  const m = Buffer.from(JSON.stringify({ ...meta, count: files.length }), 'utf8')
  const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b }
  const parts = [MAGIC, u32(m.length), m]
  for (const f of files) {
    const p = Buffer.from(f.path, 'utf8')
    const h = Buffer.alloc(2); h.writeUInt16BE(p.length)
    parts.push(h, p, u32(f.buf.length), f.buf)
  }
  return Buffer.concat(parts)
}

// ---------- what the CLI is told ----------
const WHY = {
  bad_path: ['경로를 알아볼 수 없어요', 'that path could not be read'],
  escapes: ['작업 폴더 밖을 가리키는 상대 경로예요. 절대 경로나 ~/로 시작하는 경로를 알려 주세요', 'the relative path leaves the working folder — name it with an absolute path or ~/'],
  not_found: ['그런 폴더가 없어요', 'there is no such folder'],
  not_folder: ['폴더가 아니에요', 'that is not a folder'],
  link: ['링크(바로 가기)는 따라가지 않아요. 링크가 가리키는 실제 폴더를 알려 주세요', 'links are not followed — name the folder the link points to'],
  system_folder: ['디스크 최상위 폴더나 시스템 폴더는 보낼 수 없어요', 'the top of a disk or a system folder cannot be sent'],
  home_folder: ['홈 폴더 전체는 보낼 수 없어요. 그 안의 폴더를 골라 주세요', 'the whole home folder cannot be sent — pick a folder inside it'],
  cli_home: ['CLI 설정 폴더와 그 안의 폴더는 보낼 수 없어요(스킬 폴더만 보낼 수 있어요). 로그인 정보와 사용 기록이 들어 있어요', 'a CLI\'s own settings folder and what is in it cannot be sent (only its skills folder) — it holds sign-ins and histories'],
  personal_folder: ['CLI 대화 기록이나 편집기 설정처럼 이 PC에만 보관하는 폴더는 보낼 수 없어요', 'a folder kept on this PC only (a CLI\'s histories, an editor\'s settings) cannot be sent'],
  hidden_folder: ['홈 폴더 바로 아래에 있는 숨김 폴더(~/.kube · ~/.docker · ~/.config처럼 프로그램이 쓰는 곳)는 보낼 수 없어요', 'a hidden folder right under the home folder (a program\'s own place, like ~/.kube, ~/.docker, ~/.config) cannot be sent'],
  secret_folder: ['인증 정보를 보관하는 폴더(.ssh · .aws · .gnupg)는 보낼 수 없어요', 'a folder for secret keys (.ssh, .aws, .gnupg) cannot be sent'],
  app_folder: ['이 앱의 데이터 폴더는 보낼 수 없어요', 'this app\'s own data cannot be sent'],
  not_readable: ['그 폴더를 읽을 수 없어요', 'that folder cannot be read'],
  no_skill_md: ['그 폴더의 최상위에 SKILL.md가 없어 스킬로 인식할 수 없어요', 'there is no SKILL.md at the top of that folder, so it is not a skill'],
  too_many: ['한 번에 올릴 수 있는 파일 수(2만 개)를 넘어요. 필요 없는 파일을 빼 달라고 사용자에게 말해 주세요', 'over the number of files one upload can carry (20,000) — ask the person to leave some files out'],
  too_big: ['한 번에 올릴 수 있는 크기(200 MB)를 넘어요. 큰 파일을 빼 달라고 사용자에게 말해 주세요', 'over the size one upload can carry (200 MB) — ask the person to leave big files out'],
  // (an older server — it takes a skill within its old limits only)
  legacy_too_many: ['스킬은 파일 300개까지 올릴 수 있어요. 파일이 너무 많으니 폴더로 올리기(lite_propose_folder)를 권해 주세요', 'too many files for a skill (300 at most) — suggest uploading it as a folder (lite_propose_folder)'],
  legacy_too_big: ['스킬은 8 MB까지 올릴 수 있어요. 용량이 너무 크니 폴더로 올리기(lite_propose_folder)를 권해 주세요', 'too big for a skill (8 MB at most) — suggest uploading it as a folder (lite_propose_folder)'],
  empty: ['올릴 파일이 없어요', 'there is nothing to upload in it'],
  folders_off: ['이 PC 앱이 서버와 연동되지 않아 지금은 폴더를 올릴 수 없어요', 'this desktop app cannot upload folders now (not paired with the server)'],
  other_user: ['이 PC 앱에 다른 사람이 로그인해 있어요', 'someone else is signed in to this desktop app'],
  stopped: ['이 PC 앱이 멈췄어요', 'this desktop app stopped'],
  no_token: ['이번 실행에서는 Process GPT 도구를 쓸 수 없어요. 채팅에서 요청을 다시 보내 주세요', 'the Process GPT tools are not available in this run — send the message again from the chat'],
  offline: ['서버에 연결하지 못했어요', 'the server could not be reached'],
}
const why = (lang, code, extra = '') => `${T(lang, ...(WHY[code] || [code, code]))}${extra}`
const fail = (text) => ({ text, isError: true })

// ---------- the tools ----------
class ToolDesk extends EventEmitter {
  // dataDir: the app's data folder (the scan's own repository, never inside a folder that goes up) · server: the Lite base address ·
  // folders: the champion folders' engine (sync.js FolderSync) of this person on this server, or null · send(msg): the link ·
  // fetchImpl: the server's API (tests) · home: whose home folder (tests)
  constructor({ dataDir, server, folders = null, send = () => false, fetchImpl = (...a) => globalThis.fetch(...a), log = () => {}, home = os.homedir(), rules = SY.compileRules() } = {}) {
    super()
    this.dataDir = path.resolve(dataDir)
    this.server = String(server || '').replace(/\/+$/, '')
    this.folders = folders
    this.sendFn = send
    this.fetch = fetchImpl
    this.logFn = log
    this.home = home
    this.rules = rules
    this.runs = new Map()      // key → {jobId, cwd, lang, env, token, at}
    this.proposed = new Map()  // pickId → {proposalId, key, at} (a folder proposed from a run — the only picks tools:upload may bind)
    this.listener = null
    this.addr = null
    this.secrets = new Set()
  }
  log(...a) { let s = a.join(' '); for (const t of this.secrets) if (t) s = s.split(t).join('***'); this.logFn(s) }
  gitDir() { return path.join(this.dataDir, 'tools', 'scan.git') }

  // ---------- the local channel ----------
  async listen() {
    if (this.addr) return this.addr
    if (this.listening) return this.listening
    this.listening = (async () => {
      let addr
      if (WIN) addr = `\\\\.\\pipe\\pgl-tools-${crypto.randomBytes(12).toString('hex')}`
      else {
        // (a socket's path has room for about 100 characters: the system's temporary folder, else /tmp)
        let base = os.tmpdir()
        if (path.join(base, 'pgl-t-XXXXXX', 's').length > 100) base = '/tmp'
        this.sockDir = fs.mkdtempSync(path.join(base, 'pgl-t-'))
        fs.chmodSync(this.sockDir, 0o700)
        addr = path.join(this.sockDir, 's')
      }
      const srv = net.createServer((sock) => this.serve(sock))
      await new Promise((res, rej) => { srv.once('error', rej); srv.listen(addr, () => { srv.off('error', rej); res() }) })
      srv.on('error', (e) => this.log(`[tools] ${e.message}`))
      this.listener = srv
      this.addr = addr
      return addr
    })().finally(() => { this.listening = null })
    return this.listening
  }
  serve(sock) {
    let buf = ''
    sock.setEncoding('utf8')
    sock.on('error', () => {})
    sock.on('data', async (d) => {
      buf += d
      if (buf.length > 1024 * 1024) return sock.destroy()
      const n = buf.indexOf('\n')
      if (n < 0) return
      const line = buf.slice(0, n)
      buf = ''
      let m = null
      try { m = JSON.parse(line) } catch { /* broken */ }
      const r = m && typeof m === 'object' ? await this.call(String(m.key || ''), String(m.tool || ''), m.args || {}).catch((e) => fail(String(e?.message || e))) : fail('unreadable')
      try { sock.end(`${JSON.stringify({ id: m?.id ?? null, text: r.text, isError: !!r.isError, ...(r.image ? { image: r.image } : {}) })}\n`) } catch { /* gone */ }
    })
  }

  // A chat run opens the tools for its CLI → {file, program} — the MCP server's config (its key; written 0600 in the run's state folder) and
  // how the CLI starts it. ctx: {jobId, cwd, lang, env (the CLI's), token (the server's tool token of this run)}
  // browser: the server lets this run drive the app's browser (job.tools.browser) — its tools are listed then · agent: the run's CLI (a
  // picture of the page goes to Claude Code only: Codex gives a tool's answer to its model as text)
  async open({ stateDir, jobId, cwd, lang = 'ko', env = process.env, token = null, skillBatch = false, browser = false, agent = '' } = {}) {
    const ipc = await this.listen()
    const key = crypto.randomBytes(32).toString('hex')
    const web = !!browser && !!token
    this.runs.set(key, { jobId: String(jobId || ''), cwd: cwd ? path.resolve(cwd) : null, lang: lang === 'en' ? 'en' : 'ko', env, token: token || null, skillBatch: !!skillBatch,
      browser: web, pictures: agent !== 'codex', at: Date.now() })
    if (token) this.secrets.add(token)
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 })
    const file = path.join(stateDir, 'lite-tools.json')
    fs.writeFileSync(file, JSON.stringify({ ipc, key, lang, ...(web ? { browser: true } : {}) }), { mode: 0o600 })
    return { key, file, program: mcpProgram(file), browser: web }
  }
  close(key) {
    const r = this.runs.get(key)
    this.runs.delete(key)
    if (r?.token) this.secrets.delete(r.token)
  }
  stop() {
    this.runs.clear()
    this.proposed.clear()
    try { this.listener?.close() } catch { /* gone */ }
    this.listener = null
    this.addr = null
    if (this.sockDir) { try { fs.rmSync(this.sockDir, { recursive: true, force: true }) } catch { /* gone */ } this.sockDir = null }
  }

  // ---------- one call ----------
  async call(key, tool, args = {}) {
    const run = this.runs.get(key)
    if (!run) return fail('This run\'s Process GPT tools are closed (the run ended). / 이 실행의 Process GPT 도구가 닫혔어요.')
    const a = args && typeof args === 'object' ? args : {}
    if (run.browser && MT.BROWSER_NAMES.includes(tool)) { this.log(`[tools] ${tool} (${run.jobId.slice(0, 8)})`); return this.browserCall(run, tool, a) }
    if (!MT.NAMES.includes(tool)) return fail(`Unknown tool: ${tool}`)
    this.log(`[tools] ${tool} (${run.jobId.slice(0, 8)})`)
    if (tool === 'lite_list_pc_skills') return this.listPcSkills(run, a)
    if (tool === 'lite_propose_skill') return this.proposeSkill(run, a)
    if (tool === 'lite_propose_folder') return this.proposeFolder(run, a)
    if (tool === 'lite_list_my_skills') return this.listServer(run, 'skills')
    if (tool === 'lite_list_my_folders') return this.listServer(run, 'folders')
    return fail(`Unknown tool: ${tool}`)
  }
  async folderOf(run, input, { skill = false } = {}) {
    const r = resolvePath(input, { cwd: run.cwd, home: this.home })
    if (r.error) return r
    let abs = r.abs
    // (a skill's SKILL.md named: its folder)
    if (skill && path.basename(abs) === 'SKILL.md') {
      const st = await fsp.lstat(abs).catch(() => null)
      if (st?.isFile()) abs = path.dirname(abs)
    }
    return checkFolder(abs, { home: this.home, env: run.env, dataDir: this.dataDir, rules: this.rules })
  }

  async listPcSkills(run, { under } = {}) {
    let list = []
    if (under) {
      const f = await this.folderOf(run, under)
      if (f.error) return fail(why(run.lang, f.error))
      list = await skillsIn(f.real, 'named', this.home)
    } else {
      for (const r of skillRoots({ cwd: run.cwd, home: this.home, env: run.env })) list.push(...await skillsIn(r.dir, r.where, this.home))
    }
    const where = { claude: 'Claude Code (personal)', codex: 'Codex', agents: 'agents', work: 'this work folder', named: 'the folder named' }
    return { text: JSON.stringify({ skills: list.slice(0, LIST_MAX).map((s) => ({ ...s, where: where[s.where] || s.where })),
      note: list.some((s) => s.link) ? 'Entries with link: true are links; to propose one, pass the folder in pointsTo.' : undefined }) }
  }

  // An action of the app's browser: the server does it (its browser task — pcBrowser.js) and answers with the page as read after it, and its
  // picture when asked (only for Claude Code — pictures). Arguments are passed on as they are; the server takes only what each action takes.
  async browserCall(run, tool, args) {
    const r = await this.api(run, '/browser', { method: 'POST', body: { tool, args }, ms: BROWSER_HTTP_MS })
    if (r.error) return fail(r.error === 'server' ? (r.status === 404 ? T(run.lang, '이 Process GPT 서버는 아직 앱 브라우저 도구를 모르는 판이에요.', 'This Process GPT server does not know the app\'s browser tools yet.') : r.message) : why(run.lang, r.error))
    const d = r.data || {}
    return { text: String(d.text ?? ''), ...(d.isError ? { isError: true } : {}), ...(run.pictures && typeof d.image === 'string' && d.image ? { image: d.image } : {}) }
  }

  // body: JSON · raw: bytes as they are (a skill's batch — type its Content-Type) · ms: how long the server may take
  async api(run, p, { method = 'GET', body = null, raw = null, type = 'application/octet-stream', ms = HTTP_MS } = {}) {
    if (!run.token) return { error: 'no_token' }
    let r
    try {
      const sent = raw ? { headers: { 'Content-Type': type }, body: raw } : body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: {} }
      r = await this.fetch(`${this.server}/api/local-agents/tools${p}`, { method, signal: AbortSignal.timeout(ms),
        headers: { Authorization: `Bearer ${run.token}`, 'X-PGL-Lang': run.lang, ...sent.headers }, ...(sent.body ? { body: sent.body } : {}) })
    } catch (e) { this.log(`[tools] ${method} ${p}: ${e.message}`); return { error: 'offline' } }
    let j = null
    try { j = await r.json() } catch { /* not JSON */ }
    if (!r.ok) return { error: 'server', status: r.status, message: String(j?.error || `HTTP ${r.status}`), code: j?.code || null }
    return { ok: true, data: j }
  }
  async listServer(run, what) {
    const r = await this.api(run, `/${what}`)
    if (r.error) return fail(r.error === 'server' ? r.message : why(run.lang, r.error))
    return { text: JSON.stringify(r.data) }
  }

  async proposeSkill(run, { path: p, name, scope } = {}) {
    const f = await this.folderOf(run, p, { skill: true })
    if (f.error) return fail(why(run.lang, f.error))
    if (!run.token) return fail(why(run.lang, 'no_token'))
    fs.mkdirSync(path.dirname(this.gitDir()), { recursive: true })
    // (a server that said skillBatch for this run takes the files as one batch within one upload's limits; an older one, JSON within its own)
    const batch = !!run.skillBatch
    const k = await packSkill(f.real, { gitDir: this.gitDir(), rules: this.rules, legacy: !batch })
    if (k.error) return fail(why(run.lang, k.error))
    const s = k.skill
    const where = skillRoots({ cwd: run.cwd, home: this.home, env: run.env }).find((r) => isInside(f.real, realOr(r.dir)))?.where || 'other'
    const meta = { name: String(name || s.name || path.basename(f.real)).trim().slice(0, 80), description: s.description, scope: scope === 'company' ? 'company' : 'mine',
      source: { where, label: path.basename(f.real) },
      summary: { files: s.files.length, bytes: s.bytes, excluded: s.excluded, flagged: s.flagged, runs: s.runs, runFiles: s.runFiles, warnings: s.warnings } }
    const r = batch
      ? await this.api(run, '/skills/propose', { method: 'POST', raw: batchOf(s.files, meta), type: 'application/x-pgl-batch' })
      : await this.api(run, '/skills/propose', { method: 'POST', body: { ...meta, files: s.files.map((x) => ({ path: x.path, size: x.size, data: x.buf.toString('base64') })) } })
    if (r.error) return fail(r.error === 'server' ? r.message : why(run.lang, r.error))
    const left = (s.excluded || []).reduce((n, g) => n + g.count, 0) + (s.flagged || 0)
    return { text: T(run.lang,
      `제안했어요. 채팅에 「스킬을 등록할까요?」 카드가 떴어요. 스킬 「${r.data.name}」, 파일 ${s.files.length}개(${sizeText(s.bytes)})${left ? `, 제외한 항목 ${left}개` : ''}예요.${s.runs.length || s.runFiles.length ? ' 실행 설정이 있어요.' : ''} ` +
      `아직 등록되지 않았어요. 사람이 ${r.data.expiresInMinutes || 60}분 안에 카드에서 「등록」을 눌러야 등록돼요. 사람에게 카드를 확인해 달라고 말하고 여기서 멈추세요. 도구를 다시 부르지 마세요.`,
      `Proposed. A card 「스킬을 등록할까요?」 (Register this skill?) is now in the chat — the skill "${r.data.name}", ${s.files.length} files (${sizeText(s.bytes)})${left ? `, ${left} left out` : ''}${s.runs.length || s.runFiles.length ? ', with run settings' : ''}. ` +
      `It is NOT registered yet: the person presses 「등록」 (Register) on the card (within ${r.data.expiresInMinutes || 60} minutes). Ask them to check the card and stop here — do not call this again.`) }
  }

  async proposeFolder(run, { path: p, name } = {}) {
    const fs_ = this.folders
    if (!fs_) return fail(why(run.lang, 'folders_off'))
    const f = await this.folderOf(run, p)
    if (f.error) return fail(why(run.lang, f.error))
    if (!run.token) return fail(why(run.lang, 'no_token'))
    // the champion folders' own pick and first look (the same checks and preview as 「내 PC 폴더 올리기」)
    const pick = await fs_.pick(f.real)
    if (pick.error) return fail(why(run.lang, pick.error))
    const pv = pick.preview || {}
    for (const w of ['empty', 'too_big', 'too_many']) if ((pv.warnings || []).includes(w)) return fail(why(run.lang, w === 'empty' ? 'empty' : w, w === 'empty' ? '' : T(run.lang, ' — 내 PC 폴더 올리기 한도(200 MB · 파일 2만 개)를 넘어요', ' — over the limits of uploading a folder from a PC (200 MB, 20,000 files)')))
    const r = await this.api(run, '/folders/propose', { method: 'POST', body: { pickId: pick.pickId, label: pick.label, name: String(name || pick.label).trim().slice(0, 80), preview: pv } })
    if (r.error) return fail(r.error === 'server' ? r.message : why(run.lang, r.error))
    for (const [k, x] of this.proposed) if (Date.now() - x.at > 2 * 3600_000) this.proposed.delete(k)
    // (what the card shows: what this look would upload — the upload must find the same; and where, with the run's environment, to check
    // the folder again then — the run may be over by the time the card is pressed)
    this.proposed.set(pick.pickId, { proposalId: String(r.data.id), at: Date.now(), seen: fs_.picks.get(pick.pickId)?.seen || null, dir: f.real, env: run.env })
    const left = (pv.excluded || []).reduce((n, g) => n + g.count, 0)
    const kit = (pv.kit || []).length
    return { text: T(run.lang,
      `제안했어요. 채팅에 「폴더를 올릴까요?」 카드가 떴어요. 폴더 「${r.data.name}」, 파일 ${pv.files}개(${sizeText(pv.bytes)})${left ? `, 제외한 항목 ${left}개` : ''}${kit ? `, 에이전트 자산 ${kit}개` : ''}예요. ` +
      `아직 업로드되지 않았어요. 사람이 ${r.data.expiresInMinutes || 60}분 안에 카드에서 「올리기」를 눌러야 업로드돼요. 사람에게 카드를 확인해 달라고 말하고 여기서 멈추세요. 도구를 다시 부르지 마세요.`,
      `Proposed. A card 「폴더를 올릴까요?」 (Upload this folder?) is now in the chat — "${r.data.name}", ${pv.files} files (${sizeText(pv.bytes)})${left ? `, ${left} left out` : ''}${kit ? `, ${kit} agent assets` : ''}. ` +
      `Nothing is uploaded yet: the person presses 「올리기」 (Upload) on the card (within ${r.data.expiresInMinutes || 60} minutes). Ask them to check the card and stop here — do not call this again.`) }
  }

  // ---------- the server's word over the link ----------
  handles(msg) { return typeof msg?.type === 'string' && msg.type.startsWith('tools:') }
  async handle(msg) {
    if (msg.type !== 'tools:upload') return
    const proposalId = String(msg.proposalId || '')
    const pickId = String(msg.pickId || '')
    const answer = (o) => this.sendFn({ type: 'tools:uploaded', proposalId, ...o })
    const mine = this.proposed.get(pickId)
    // (only a pick this app made for that proposal — never the page's own dialog's, never a path)
    if (!mine || mine.proposalId !== proposalId) return answer({ ok: false, why: 'no_pick' })
    if (!this.folders) return answer({ ok: false, why: 'folders_off' })
    // the folder as the proposal found it: checked again (the same rules), its real path the one that was looked at — a folder renamed or
    // replaced by a link meanwhile is not followed
    const pick = this.folders.picks.get(pickId)
    if (!pick) return answer({ ok: false, why: 'no_pick' })
    const again = await checkFolder(pick.dir, { home: this.home, env: mine.env || process.env, dataDir: this.dataDir, rules: this.rules })
    let real = null
    try { real = nfc(fs.realpathSync.native(pick.dir)) } catch { /* gone */ }
    const gone = (why) => { this.proposed.delete(pickId); this.folders.picks.delete(pickId); this.log(`[tools] upload ${proposalId.slice(0, 8)}: ${why}`); return answer({ ok: false, why }) }
    if (again.error || real !== pick.dir || again.real !== pick.dir || (mine.dir && mine.dir !== pick.dir)) return gone('changed')
    this.emit('notice', { kind: 'pc-upload', folderName: String(msg.folderName || '').slice(0, 120) })
    // the champion folders' own first upload — the person's yes was the card's 「올리기」, for what the card showed: the upload's own look must
    // find the same files (each path with its size, inode and modification time) as the proposal's, or nothing goes up
    let changed = false
    const yes = async (now) => {
      const seen = mine.seen
      if (!seen || now?.fingerprint !== seen.fingerprint || now?.files !== seen.files || now?.bytes !== seen.bytes) { changed = true; return false }
      return true
    }
    const r = await this.folders.bind({ pickId, folderId: String(msg.folderId || ''), folderName: String(msg.folderName || '').slice(0, 120) }, { confirm: yes, strict: true })
      .catch((e) => ({ ok: false, why: 'failed', error: e.message }))
    // (changed before the yes — or after it: the upload's own round found other files, or the folder elsewhere — FolderSync.round)
    if (!r.ok && (changed || r.why === 'changed')) return gone('changed')
    if (r.ok) this.proposed.delete(pickId)
    this.log(`[tools] upload ${proposalId.slice(0, 8)}: ${r.ok ? 'ok' : r.why}`)
    answer({ ok: !!r.ok, why: r.ok ? null : String(r.why || 'failed'), ...(r.pushed ? { pushed: r.pushed } : {}), ...(Array.isArray(r.paths) ? { paths: r.paths.slice(0, 20) } : {}) })
  }
}

// How a CLI starts the MCP server: the desktop app's own binary as its node (ELECTRON_RUN_AS_NODE — no window, no app; the RunAsNode fuse
// stays as Electron ships it: scripts/adhoc-sign.js), or this Node in a plain runner (tests)
function mcpProgram(configFile) {
  const script = path.join(__dirname, '..', 'mcp', 'server.js')
  if (process.versions.electron) return { command: process.execPath, args: [script, '--config', configFile], env: { ELECTRON_RUN_AS_NODE: '1' } }
  return { command: process.execPath, args: [script, '--config', configFile], env: {} }
}

module.exports = { ToolDesk, resolvePath, checkFolder, skillRoots, skillsIn, packSkill, batchOf, mcpProgram, systemFolders, systemFolderOf, volumeTop, inCloudDrive, LEGACY_SKILL_MAX_FILES, LEGACY_SKILL_MAX_BYTES, WHY }

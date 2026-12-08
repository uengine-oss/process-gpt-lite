// A stand-in for github.com in tests — no network: git smart HTTP (git http-backend over the repositories it keeps) and the repository
// API (/api/repos/<owner>/<repo>, …/compare/<a>...<b>) on one loopback port. A private repository answers only with its token (git: Basic
// x-access-token, API: Bearer) — git gets 401, the API 404, as on GitHub; a moved one answers 301 (git) and its new name (API), as after a
// rename. Pushes (receive-pack — folders synced with GitHub, lib/folders/gitSync.js): only with a writer's token (`writers`) — none → 401,
// another token → 403 「Permission to o/r.git denied」 as GitHub says it; a protected branch (protect()) and a repository rule (rule()) are
// refused by a pre-receive hook in GitHub's own words (GH006 · GH013). Partial fetches (--filter=blob:limit=…) are answered as GitHub
// answers them (uploadpack.allowFilter) — filter: false makes a repository's host one that does not, and the client gets every blob.
// The Lite server is pointed at it with PRO_FOLDERS_GITHUB_STANDIN=<url> (or gitImport.js TEST.standIn in the same process): the
// addresses people paste stay https://github.com/….
//   import { startFakeGithub } from './fixtures/fakeGithub.mjs'
//   const gh = await startFakeGithub(); await gh.repo('gana/handbook', { files: { 'README.md': '# 안내' } })
//   node test/fixtures/fakeGithub.mjs --port 8977 --seed demo        (the browser tests' and the demo's stand-in, until killed)
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const gitIn = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Fake GitHub', '-c', 'user.email=fake@example.test', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...a], { cwd, stdio: 'pipe' }).toString().trim()

export async function startFakeGithub({ port = 0, root = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-fakegh-')) } = {}) {
  const repos = new Map()        // 'owner/repo' → {description, private, token, writers, moved, slowMs, sizeKb (the API's size), work, bare, defaultBranch}
  const requests = []            // {method, path, auth} — what the server under test asked
  const writeFiles = (work, files) => {
    for (const [rel, v] of Object.entries(files || {})) {
      const p = path.join(work, rel)
      fs.mkdirSync(path.dirname(p), { recursive: true })
      if (v && typeof v === 'object' && !Buffer.isBuffer(v) && v.symlink) { fs.rmSync(p, { force: true }); fs.symlinkSync(v.symlink, p) }
      else if (v === null) fs.rmSync(p, { force: true })
      else fs.writeFileSync(p, v)
    }
  }
  const commitAll = (work, msg, gitlinks = {}, by = null) => {
    gitIn(work, 'add', '-A')
    for (const [p, sha] of Object.entries(gitlinks)) gitIn(work, 'update-index', '--add', '--cacheinfo', `160000,${sha},${p}`)
    gitIn(work, ...(by ? ['-c', `user.name=${by.name}`, '-c', `user.email=${by.email}`] : []), 'commit', '-q', '--allow-empty', '-m', msg)
    return gitIn(work, 'rev-parse', 'HEAD')
  }
  const fake = {
    root, requests,
    // a repository: files on its default branch, more branches ({name: files} — each from the default branch), a submodule entry
    // (gitlinks {path: sha}), private (its token), its description
    // writers: the tokens that may push (a private repository's token reads; give it here too to let it write)
    // filter: whether its host answers partial fetches (GitHub does)
    repo(full, { files = { 'README.md': `# ${full}\n` }, branches = {}, defaultBranch = 'main', description = '', private: priv = false, token = null, gitlinks = {}, writers = [], history = 1, filter = true } = {}) {
      const work = path.join(root, '_work', full)
      const bare = path.join(root, `${full}.git`)
      fs.rmSync(work, { recursive: true, force: true }); fs.rmSync(bare, { recursive: true, force: true })
      fs.mkdirSync(work, { recursive: true })
      gitIn(work, 'init', '-q', '-b', defaultBranch)
      // (history: commits before the one that holds the files — a repository with a past, which a sync folder does not take)
      for (let i = 1; i < history; i++) { fs.writeFileSync(path.join(work, 'HISTORY.md'), `${i}\n`); commitAll(work, `past ${i}`) }
      if (history > 1) fs.rmSync(path.join(work, 'HISTORY.md'), { force: true })
      writeFiles(work, files)
      const head = commitAll(work, 'first', gitlinks)
      for (const [b, bf] of Object.entries(branches)) {
        gitIn(work, 'checkout', '-q', '-b', b, defaultBranch)
        writeFiles(work, bf)
        commitAll(work, `on ${b}`)
      }
      gitIn(work, 'checkout', '-q', defaultBranch)
      fs.mkdirSync(path.dirname(bare), { recursive: true })
      gitIn(root, 'clone', '-q', '--bare', work, bare)
      gitIn(bare, 'config', 'http.receivepack', 'true')
      gitIn(bare, 'config', 'uploadpack.allowFilter', filter ? 'true' : 'false')
      // (its own hooks only — protect() · rule() — whatever the machine's git configuration says)
      gitIn(bare, 'config', 'core.hooksPath', path.join(bare, 'hooks'))
      fs.rmSync(path.join(bare, 'hooks'), { recursive: true, force: true }); fs.mkdirSync(path.join(bare, 'hooks'))
      repos.set(full.toLowerCase(), { full, description, private: priv, token, writers: [...writers], work, bare, defaultBranch, slowMs: 0, moved: null, protected: new Set(), rule: null })
      return head
    },
    // a new commit on a branch (an upstream change): → its sha (by: {name, email} — who made it on GitHub)
    commit(full, branch, files, msg = 'change', by = null) {
      const r = repos.get(full.toLowerCase())
      // (what was pushed to it meanwhile first: the work copy follows the repository)
      gitIn(r.work, 'fetch', '-q', r.bare, `+refs/heads/${branch}:refs/remotes/gh/${branch}`)
      gitIn(r.work, 'checkout', '-q', '-B', branch, `refs/remotes/gh/${branch}`)
      writeFiles(r.work, files)
      const sha = commitAll(r.work, msg, {}, by)
      gitIn(r.work, 'push', '-q', r.bare, `${branch}:${branch}`)
      gitIn(r.work, 'checkout', '-q', r.defaultBranch)
      return sha
    },
    head: (full, branch) => gitIn(repos.get(full.toLowerCase()).bare, 'rev-parse', `refs/heads/${branch}`),
    // the branch's commits on the stand-in, newest first: [{sha, author, email, subject}]
    log: (full, branch, n = 20) => gitIn(repos.get(full.toLowerCase()).bare, 'log', `-n${n}`, '--format=%H%x09%an%x09%ae%x09%s', `refs/heads/${branch}`).split('\n').filter(Boolean)
      .map((l) => { const [sha, author, email, subject] = l.split('\t'); return { sha, author, email, subject } }),
    // a file on the stand-in's branch
    show: (full, branch, rel) => gitIn(repos.get(full.toLowerCase()).bare, 'show', `refs/heads/${branch}:${rel}`),
    // the branch's history written over (a forced push on GitHub): its tip replaced by a commit on its parent with other files
    rewrite(full, branch, files, msg = 'rewritten') {
      const r = repos.get(full.toLowerCase())
      gitIn(r.work, 'fetch', '-q', r.bare, `+refs/heads/${branch}:refs/remotes/gh/${branch}`)
      gitIn(r.work, 'checkout', '-q', '-B', branch, `refs/remotes/gh/${branch}~1`)
      writeFiles(r.work, files)
      const sha = commitAll(r.work, msg)
      gitIn(r.work, 'push', '-q', '--force', r.bare, `${branch}:${branch}`)
      gitIn(r.work, 'checkout', '-q', r.defaultBranch)
      return sha
    },
    // a protected branch (GitHub's branch protection: pushes refused — GH006), or a repository rule that refuses every push (GH013)
    protect(full, branch) { const r = repos.get(full.toLowerCase()); r.protected.add(branch); hooks(r) },
    rule(full, lines) { const r = repos.get(full.toLowerCase()); r.rule = lines; hooks(r) },
    unprotect(full) { const r = repos.get(full.toLowerCase()); r.protected.clear(); r.rule = null; hooks(r) },
    // renamed: the old name answers 301 (git) and the new name (API)
    move(from, to) { const r = repos.get(from.toLowerCase()); repos.set(to.toLowerCase(), { ...r, full: to }); repos.set(from.toLowerCase(), { ...r, moved: to }) },
    set(full, patch) { Object.assign(repos.get(full.toLowerCase()), patch) },
    apiDown: false,
  }
  // the repository's pre-receive hook: GitHub's words for a protected branch and a repository rule
  const hooks = (r) => {
    const f = path.join(r.bare, 'hooks', 'pre-receive')
    if (!r.protected.size && !r.rule) return fs.rmSync(f, { force: true })
    const lines = ['#!/bin/sh', 'refused=0', 'while read old new ref; do', '  case "$ref" in']
    for (const b of r.protected) lines.push(`    refs/heads/${b}) echo "error: GH006: Protected branch update failed for $ref." >&2; echo "error: Changes must be made through a pull request." >&2; refused=1;;`)
    lines.push('  esac', 'done')
    if (r.rule) for (const l of r.rule) lines.push(`echo ${JSON.stringify(l)} >&2`)
    lines.push(r.rule ? 'exit 1' : 'exit $refused')
    fs.writeFileSync(f, `${lines.join('\n')}\n`, { mode: 0o755 })
  }
  const tokenIn = (h) => {
    const m = /^Basic (.+)$/.exec(h || '')
    if (m) { const [u, pw] = Buffer.from(m[1], 'base64').toString().split(':'); return u === 'x-access-token' ? pw : null }
    return /^Bearer (.+)$/.exec(h || '')?.[1] || null
  }
  const authOk = (r, h) => !r.private || h === `Basic ${Buffer.from(`x-access-token:${r.token}`).toString('base64')}` || h === `Bearer ${r.token}`
  const mayWrite = (r, h) => { const t = tokenIn(h); return !!t && r.writers.includes(t) }
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x')
    // (bytes: what it answered with — a fetch's pack; command: a POST's protocol v2 command)
    const rec = { method: req.method, path: u.pathname, auth: req.headers.authorization || null, bytes: 0, command: null }
    requests.push(rec)
    const cmp = /^\/api\/repos\/([^/]+)\/([^/]+)\/compare\/([0-9a-f]{40})\.\.\.([0-9a-f]{40})$/.exec(u.pathname)
    if (cmp) {
      const r = repos.get(`${cmp[1]}/${cmp[2]}`.toLowerCase())
      if (fake.apiDown || !r || !authOk(r, req.headers.authorization)) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"message":"Not Found"}') }
      try {
        const n = (a, b) => Number(gitIn(r.bare, 'rev-list', '--count', b, `^${a}`))
        const ahead = n(cmp[3], cmp[4]), behind = n(cmp[4], cmp[3])
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ ahead_by: ahead, behind_by: behind, status: ahead && behind ? 'diverged' : ahead ? 'ahead' : behind ? 'behind' : 'identical' }))
      } catch { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"message":"No common ancestor"}') }
    }
    const api = /^\/api\/repos\/([^/]+)\/([^/]+)\/?$/.exec(u.pathname)
    if (api) {
      if (fake.apiDown) { res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end('{"message":"API rate limit exceeded"}') }
      const r = repos.get(`${api[1]}/${api[2]}`.toLowerCase())
      if (r?.moved) { res.writeHead(301, { Location: `/api/repos/${r.moved}` }); return res.end() }
      if (!r || !authOk(r, req.headers.authorization)) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"message":"Not Found"}') }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      // (asked with a token: what that token may do here, as GitHub answers it)
      const tok = tokenIn(req.headers.authorization)
      return res.end(JSON.stringify({ full_name: r.full, description: r.description || null, default_branch: r.defaultBranch, private: r.private, size: r.sizeKb ?? 12, archived: false,
        ...(tok ? { permissions: { admin: false, push: r.writers.includes(tok), pull: true } } : {}) }))
    }
    const g = /^\/([^/]+)\/([^/]+?)\.git(\/.*)$/.exec(u.pathname)
    const r = g && repos.get(`${g[1]}/${g[2]}`.toLowerCase())
    if (!r) { res.writeHead(404); return res.end('not found') }
    if (r.moved) { res.writeHead(301, { Location: `/${r.moved}.git${g[3]}${u.search}` }); return res.end() }
    if (!authOk(r, req.headers.authorization)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="GitHub"' }); return res.end('auth') }
    // a push: a writer's token only — none asks for one (401), another is refused as GitHub refuses it (403, its words to the client)
    const pushing = g[3] === '/git-receive-pack' || (g[3] === '/info/refs' && u.searchParams.get('service') === 'git-receive-pack')
    if (pushing && !tokenIn(req.headers.authorization)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="GitHub"' }); return res.end('auth') }
    if (pushing && !mayWrite(r, req.headers.authorization)) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end(`Permission to ${r.full}.git denied to someone.\n`) }
    if (r.slowMs) await new Promise((ok) => setTimeout(ok, r.slowMs))
    const cgi = spawn('git', ['http-backend'], {
      env: { ...process.env, GIT_PROJECT_ROOT: root, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: `/${path.relative(root, r.bare).split(path.sep).join('/')}${g[3]}`, QUERY_STRING: u.search.slice(1), REQUEST_METHOD: req.method,
        CONTENT_TYPE: req.headers['content-type'] || '', HTTP_CONTENT_ENCODING: req.headers['content-encoding'] || '', GIT_PROTOCOL: req.headers['git-protocol'] || '', REMOTE_ADDR: '127.0.0.1',
        ...(pushing ? { REMOTE_USER: 'writer' } : {}) },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    // (which protocol v2 command a POST is — ls-refs or fetch)
    req.once('data', (d) => { rec.command = /command=([a-z-]+)/.exec(d.subarray(0, 64).toString('latin1'))?.[1] || null })
    req.pipe(cgi.stdin)
    let head = Buffer.alloc(0), sent = false
    cgi.stdout.on('data', (d) => {
      rec.bytes += d.length
      if (sent) return res.write(d)
      head = Buffer.concat([head, d])
      const at = head.indexOf('\r\n\r\n')
      if (at < 0) return
      const headers = {}
      let status = 200
      for (const line of head.subarray(0, at).toString().split('\r\n')) {
        const i = line.indexOf(':')
        const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim()
        if (k.toLowerCase() === 'status') status = Number(v.split(' ')[0])
        else headers[k] = v
      }
      res.writeHead(status, headers)
      sent = true
      res.write(head.subarray(at + 4))
    })
    cgi.on('close', () => { if (!sent) res.writeHead(500); res.end() })
  })
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok))
  fake.port = server.address().port
  fake.url = `http://127.0.0.1:${fake.port}`
  fake.close = () => new Promise((ok) => { server.close(() => ok()); server.closeAllConnections?.() })
  return fake
}

// what the browser tests and the demo use: a handbook (a public repository with documents), a branch with a slash, and a private one
export const DEMO_TOKEN = 'fake-gh-token-for-tests'
export function seedDemo(gh) {
  gh.repo('gana-lab/team-handbook', {
    description: '가나랩 팀 안내서 — 일하는 방식 · 온보딩 · 회의 규칙',
    files: {
      'README.md': '# 팀 안내서\n\n가나랩 팀이 일하는 방식을 모았어요.\n',
      'docs/온보딩.md': '# 온보딩\n\n첫 주에 할 일: 계정 만들기, 팀 소개, 첫 과제.\n',
      'docs/회의 규칙.md': '# 회의 규칙\n\n- 안건은 하루 전에\n- 회의록은 30분 안에\n',
      'docs/일하는 방식.md': '# 일하는 방식\n\n작게 나누고, 자주 공유해요.\n',
      '.claude/skills/weekly-report/SKILL.md': '---\nname: weekly-report\ndescription: 주간 보고 초안\n---\n주간 보고 초안을 써요.\n',
      '.env': 'TOKEN=not-for-folders\n',
      'docs/latest.md': { symlink: 'README.md' },
    },
    branches: { 'release/2026-12': { 'CHANGES.md': '# 12월 판\n\n- 회의 규칙 고침\n' } },
  })
  gh.repo('gana-lab/private-notes', { private: true, token: DEMO_TOKEN, description: '비공개 메모', files: { 'README.md': '# 비공개 메모\n' } })
}

// what the sync browser tests and the demo use (openspec/changes/folder-github-source): a field guide its people write on GitHub
// (DEMO_TOKEN may push; READ_TOKEN only reads), a kit holding what a snapshot would leave out (an env file, a link, a submodule),
// and a guide whose main is protected
export const READ_TOKEN = 'fake-gh-read-token-for-tests'
export function seedSync(gh) {
  gh.repo('gana-lab/field-guide', {
    description: '가나랩 현장 안내서 — 점검 순서 · 안전 수칙 · 월간 점검표',
    writers: [DEMO_TOKEN], history: 3,
    files: {
      'README.md': '# 현장 안내서\n\n현장에서 쓰는 점검 순서와 안전 수칙을 모았어요.\n',
      'docs/점검 순서.md': '# 점검 순서\n\n1. 전원 확인\n2. 계기 확인\n3. 기록\n',
      'docs/안전 수칙.md': '# 안전 수칙\n\n- 보호구 착용\n- 두 사람이 함께\n',
      'checklists/월간 점검.md': '# 월간 점검\n\n- [ ] 소화기\n- [ ] 비상등\n',
    },
  })
  gh.repo('gana-lab/site-kit', {
    description: '현장 도구 모음 — 설정 · 스크립트',
    writers: [DEMO_TOKEN],
    files: {
      'README.md': '# 현장 도구 모음\n',
      'config/.env.production': 'DB_PASSWORD=not-a-secret\n',
      'docs/latest.md': { symlink: 'README.md' },
      'scripts/run.md': '# 실행\n',
    },
    gitlinks: { 'vendor/shared-tools': '0123456789abcdef0123456789abcdef01234567' },
  })
  gh.repo('gana-lab/locked-guide', { description: '보호된 브랜치가 있는 안내서', writers: [DEMO_TOKEN],
    files: { 'README.md': '# 보호된 안내서\n\nmain 은 PR 로만 바꿔요.\n' } })
  gh.protect('gana-lab/locked-guide', 'main')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
  const gh = await startFakeGithub({ port: Number(arg('--port', 0)) })
  if (arg('--seed', '') === 'demo') seedDemo(gh)
  if (arg('--seed', '') === 'sync') seedSync(gh)
  console.log(`fake github on ${gh.url} (root ${gh.root})`)
  process.on('SIGTERM', async () => { await gh.close(); fs.rmSync(gh.root, { recursive: true, force: true }); process.exit(0) })
}

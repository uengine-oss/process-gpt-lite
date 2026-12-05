// A stand-in for github.com in tests — no network: git smart HTTP (git http-backend over the repositories it keeps) and the repository
// API (/api/repos/<owner>/<repo>) on one loopback port. A private repository answers only with its token (git: Basic x-access-token,
// API: Bearer) — git gets 401, the API 404, as on GitHub; a moved one answers 301 (git) and its new name (API), as after a rename.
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
  const repos = new Map()        // 'owner/repo' → {description, private, token, moved, slowMs, sizeKb (the API's size), work, bare, defaultBranch}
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
  const commitAll = (work, msg, gitlinks = {}) => {
    gitIn(work, 'add', '-A')
    for (const [p, sha] of Object.entries(gitlinks)) gitIn(work, 'update-index', '--add', '--cacheinfo', `160000,${sha},${p}`)
    gitIn(work, 'commit', '-q', '--allow-empty', '-m', msg)
    return gitIn(work, 'rev-parse', 'HEAD')
  }
  const fake = {
    root, requests,
    // a repository: files on its default branch, more branches ({name: files} — each from the default branch), a submodule entry
    // (gitlinks {path: sha}), private (its token), its description
    repo(full, { files = { 'README.md': `# ${full}\n` }, branches = {}, defaultBranch = 'main', description = '', private: priv = false, token = null, gitlinks = {} } = {}) {
      const work = path.join(root, '_work', full)
      const bare = path.join(root, `${full}.git`)
      fs.rmSync(work, { recursive: true, force: true }); fs.rmSync(bare, { recursive: true, force: true })
      fs.mkdirSync(work, { recursive: true })
      gitIn(work, 'init', '-q', '-b', defaultBranch)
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
      gitIn(bare, 'config', 'http.receivepack', 'false')
      repos.set(full.toLowerCase(), { full, description, private: priv, token, work, bare, defaultBranch, slowMs: 0, moved: null })
      return head
    },
    // a new commit on a branch (an upstream change): → its sha
    commit(full, branch, files, msg = 'change') {
      const r = repos.get(full.toLowerCase())
      gitIn(r.work, 'checkout', '-q', branch)
      writeFiles(r.work, files)
      const sha = commitAll(r.work, msg)
      gitIn(r.work, 'push', '-q', r.bare, `${branch}:${branch}`)
      gitIn(r.work, 'checkout', '-q', r.defaultBranch)
      return sha
    },
    head: (full, branch) => gitIn(repos.get(full.toLowerCase()).bare, 'rev-parse', `refs/heads/${branch}`),
    // renamed: the old name answers 301 (git) and the new name (API)
    move(from, to) { const r = repos.get(from.toLowerCase()); repos.set(to.toLowerCase(), { ...r, full: to }); repos.set(from.toLowerCase(), { ...r, moved: to }) },
    set(full, patch) { Object.assign(repos.get(full.toLowerCase()), patch) },
    apiDown: false,
  }
  const authOk = (r, h) => !r.private || h === `Basic ${Buffer.from(`x-access-token:${r.token}`).toString('base64')}` || h === `Bearer ${r.token}`
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x')
    requests.push({ method: req.method, path: u.pathname, auth: req.headers.authorization || null })
    const api = /^\/api\/repos\/([^/]+)\/([^/]+)\/?$/.exec(u.pathname)
    if (api) {
      if (fake.apiDown) { res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end('{"message":"API rate limit exceeded"}') }
      const r = repos.get(`${api[1]}/${api[2]}`.toLowerCase())
      if (r?.moved) { res.writeHead(301, { Location: `/api/repos/${r.moved}` }); return res.end() }
      if (!r || !authOk(r, req.headers.authorization)) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"message":"Not Found"}') }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ full_name: r.full, description: r.description || null, default_branch: r.defaultBranch, private: r.private, size: r.sizeKb ?? 12, archived: false }))
    }
    const g = /^\/([^/]+)\/([^/]+?)\.git(\/.*)$/.exec(u.pathname)
    const r = g && repos.get(`${g[1]}/${g[2]}`.toLowerCase())
    if (!r) { res.writeHead(404); return res.end('not found') }
    if (r.moved) { res.writeHead(301, { Location: `/${r.moved}.git${g[3]}${u.search}` }); return res.end() }
    if (!authOk(r, req.headers.authorization)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="GitHub"' }); return res.end('auth') }
    if (r.slowMs) await new Promise((ok) => setTimeout(ok, r.slowMs))
    const cgi = spawn('git', ['http-backend'], {
      env: { ...process.env, GIT_PROJECT_ROOT: root, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: `/${path.relative(root, r.bare).split(path.sep).join('/')}${g[3]}`, QUERY_STRING: u.search.slice(1), REQUEST_METHOD: req.method,
        CONTENT_TYPE: req.headers['content-type'] || '', HTTP_CONTENT_ENCODING: req.headers['content-encoding'] || '', GIT_PROTOCOL: req.headers['git-protocol'] || '', REMOTE_ADDR: '127.0.0.1' },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    req.pipe(cgi.stdin)
    let head = Buffer.alloc(0), sent = false
    cgi.stdout.on('data', (d) => {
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
  const gh = await startFakeGithub({ port: Number(arg('--port', 0)) })
  if (arg('--seed', '') === 'demo') seedDemo(gh)
  console.log(`fake github on ${gh.url} (root ${gh.root})`)
  process.on('SIGTERM', async () => { await gh.close(); fs.rmSync(gh.root, { recursive: true, force: true }); process.exit(0) })
}

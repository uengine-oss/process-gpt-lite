// 「GitHub 와 동기화」 (lib/folders/gitSync.js, change openspec/changes/folder-github-source): a folder whose source is a GitHub branch.
// GS-U: what needs no repository — the one refspec a push names, a refused push said in plain words, the refs no token sees.
// GS-I: real git against the stand-in for github.com (test/fixtures/fakeGithub.mjs — git smart HTTP with pushes, the repository API,
// branch protection and repository rules) and the local database: registration keeps GitHub's commit ids (one deep), what a snapshot would
// leave out is shown and waits for an owner, pull fast-forwards only, a merged variation is pushed by the registrant only and lands on the
// stand-in as the same commit, both sides changed are refused, failures said in plain words, the registrant's token never written down,
// the shallow folder served to agents over /api/git as before (clone, pgpt-agent/* push, main and the hidden refs refused).
// Run: node --test test/folderGithubSync.test.js  (folders in a temporary directory, rows in the tenant "folder-gsync-test", removed after)
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync, execFile } from 'node:child_process'
import express from 'express'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-gsync-'))
const TENANT = 'folder-gsync-test'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_TENANT_HOSTS = ''
delete process.env.PRO_FOLDERS_GIT_HOSTS
delete process.env.PRO_FOLDERS_GITHUB_STANDIN
// every git this process starts goes through a wrapper that writes its command line down (GS-I-07: no token on any command line)
const REAL_GIT = execFileSync('which', ['git']).toString().trim()
const WRAP = path.join(ROOT, 'bin')
const ARGV_LOG = path.join(ROOT, 'git-argv.log')
fsSync.mkdirSync(WRAP, { recursive: true })
fsSync.writeFileSync(path.join(WRAP, 'git'), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${ARGV_LOG}'\nexec '${REAL_GIT}' "$@"\n`, { mode: 0o755 })
process.env.PATH = `${WRAP}:${process.env.PATH}`
// …and everything the server writes to its log is kept here too
const LOGGED = []
for (const k of ['log', 'warn', 'error', 'info']) { const was = console[k]; console[k] = (...a) => { LOGGED.push(a.map(String).join(' ')); was.apply(console, a) } }

const IMP = await import('../lib/folders/gitImport.js')
const SYNC = await import('../lib/folders/gitSync.js')
const H = await import('../lib/folders/gitHttp.js')
const { hiddenBy } = await import('../lib/folders/pushCheck.js')
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1 from pro_folders limit 1').then(() => true).catch(() => false)
const S = await import('../lib/folders/service.js')
const G = await import('../lib/folders/git.js')
const M = await import('../lib/folders/merge.js')
const SRC = await import('../lib/folders/sources.js')
const { startFakeGithub } = await import('./fixtures/fakeGithub.mjs')
const gh = await startFakeGithub()
IMP.TEST.standIn = gh.url
IMP.TEST.awaitIndex = true
// (the folders' disk as a roomy one: what an import checks of the disk is test/folderImportSize.test.js's — this machine's free space is not)
IMP.TEST.disk = { free: 64 * 1024 ** 3, total: 128 * 1024 ** 3 }
const tokens = new Map()
IMP.TEST.tokenOf = (u) => tokens.get(String(u.id)) || null
const skip = !db && 'no database'
let server, base
before(async () => {
  if (!db) return
  const app = express()
  app.use('/api/git', H.gitRoutes())
  server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  server?.close()
  if (db) await q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
  await pool.end()
  await gh.close()
  await fs.rm(ROOT, { recursive: true, force: true })
  await fs.rm(gh.root, { recursive: true, force: true })
})

const WRITE = `gs-write-${crypto.randomBytes(6).toString('hex')}`     // the registrant's token: may push
const READ = `gs-read-${crypto.randomBytes(6).toString('hex')}`       // reads, may not push
const OTHER = `gs-other-${crypto.randomBytes(6).toString('hex')}`     // another owner's own token: may push
const owner = { id: crypto.randomUUID(), name: '정하윤', email: 'gs-owner@example.test' }
const editor = { id: crypto.randomUUID(), name: '윤가람', email: 'gs-editor@example.test' }
const other = { id: crypto.randomUUID(), name: '박도윤', email: 'gs-other@example.test' }
tokens.set(owner.id, WRITE)
const tag = () => crypto.randomBytes(3).toString('hex')
const files = (f, ref = 'main') => execFileSync(REAL_GIT, ['ls-tree', '-r', '--name-only', '-z', ref], { cwd: f.repo_path }).toString().split('\0').filter(Boolean).sort()
const head = (f, ref = 'refs/heads/main') => G.head(f.repo_path, ref)
const code = (p) => p.then(() => 'ok', (e) => `${e.status} ${e.code || ''}`.trim())
const view = async (f, who = owner, role = 'owner') => SYNC.statusOf(f, IMP.originView(f.settings.origin), { user: who, role })
async function synced(full, opts = {}, who = owner) {
  const f = await IMP.startImport(who, { url: `https://github.com/${full}`, mode: 'sync', ...opts })
  assert.equal(f.settings.origin.mode, 'sync')
  await IMP.settled(f.settings.origin.run)
  return S.folderById(f.id)
}
async function pulled(f, who = owner) {
  const r = await SYNC.pull(f, who)
  if (r.started) await SYNC.settled(r.run)
  return { r, f: await S.folderById(f.id) }
}
// a person's change through a variation (the server workroom's way: a checkout, a commit, merged into main)
async function viaVariation(f, who, rel, text, msg) {
  const v = await S.createVariation(f, { title: msg, holder: { type: 'user', id: who.id, name: who.name }, createdBy: who.id })
  const dir = path.join(ROOT, 'work', tag())
  await S.checkout(f, v, dir)
  await fs.mkdir(path.dirname(path.join(dir, rel)), { recursive: true })
  await fs.writeFile(path.join(dir, rel), text)
  await S.commitVariation(f, await S.variationById(v.id), who, msg)
  await S.release(f, await S.variationById(v.id))
  const r = await M.start(f, who, [v.id])
  assert.equal(r.status, 'done', JSON.stringify(r))
  return S.folderById(f.id)
}
const gitc = (cwd, args, env = {}) => new Promise((resolve) => {
  execFile(REAL_GIT, ['-c', 'credential.helper=', '-c', 'user.name=agent', '-c', 'user.email=agent@example.test', ...args],
    { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env } }, (err, stdout, stderr) => resolve({ code: err ? err.code || 1 : 0, stdout, stderr }))
})

// ---------- no repository ----------
test('GS-U-01 올리기가 부르는 것은 늘 하나 — <커밋>:refs/heads/<등록한 브랜치>, 강제 없음', async () => {
  const sha = 'a'.repeat(40)
  assert.equal(SYNC.refspec(sha, 'main'), `${sha}:refs/heads/main`)
  assert.equal(SYNC.refspec(sha, 'release/2026-12'), `${sha}:refs/heads/release/2026-12`)
  for (const [h, b] of [['main', 'main'], [`+${sha}`, 'main'], [sha, '+main'], [sha, ':main'], [sha, 'a..b'], [sha, 'x y'], [sha, ''], ['abc', 'main']]) {
    assert.throws(() => SYNC.refspec(h, b), (e) => e.status === 400, `${h} ${b}`)
  }
  // nothing in the code forces a push: no --force, no -f, no force-with-lease, no `+` before what is pushed
  const src = await fs.readFile(new URL('../lib/folders/gitSync.js', import.meta.url), 'utf8')
  const pushCall = src.slice(src.indexOf("'push', '--porcelain'"), src.indexOf('\n', src.indexOf("'push', '--porcelain'")))
  assert.ok(pushCall.includes('refspec(sheet.head, o.branch)'), pushCall)
  const code = src.split('\n').map((l) => l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, '')).join('\n')
  assert.doesNotMatch(code, /--force|force-with-lease|'-f'|"-f"|--mirror/)
})

test('GS-U-02 거절된 올리기는 말로 — 보호된 브랜치 · 저장소 규칙(GitHub 의 말) · workflow · SSO · 먼저 받기 · 쓰기 권한 · 연결 만료 · 네트워크', () => {
  const reg = { id: 'r1', name: '정하윤' }
  const said = (stderr, user = { id: 'r1' }) => { const e = SYNC.pushFailure({ stderr }, { reg, user, branch: 'main' }); return { code: e.code, message: e.message, github: e.github, needsToken: !!e.needsToken } }
  let x = said('remote: error: GH006: Protected branch update failed for refs/heads/main.\nremote: error: Changes must be made through a pull request.\n ! [remote rejected] a -> main (protected branch hook declined)\nerror: failed to push some refs')
  assert.equal(x.code, 'gh_protected'); assert.match(x.message, /‘main’ 브랜치가 보호돼 있어/); assert.match(x.message, /GH006/)
  x = said('remote: error: GH013: Repository rule violations found for refs/heads/main.\nremote: - GITHUB PUSH PROTECTION\nremote:   Push cannot contain secrets\n ! [remote rejected] a -> main (push declined due to repository rule violations)')
  assert.equal(x.code, 'gh_rejected'); assert.match(x.message, /^GitHub 가 올리기를 거절했어요 — .*GH013.*Push cannot contain secrets/)
  x = said(' ! [remote rejected] a -> main (refusing to allow a Personal Access Token to create or update workflow `.github/workflows/ci.yml` without `workflow` scope)')
  assert.equal(x.code, 'gh_workflow')
  x = said("remote: The 'gana-lab' organization has enabled or enforced SAML SSO. To access this repository, you must re-authorize\nfatal: unable to access 'https://github.com/gana-lab/x.git/': The requested URL returned error: 403")
  assert.equal(x.code, 'gh_sso')
  x = said(' ! [rejected]        a -> main (fetch first)\nerror: failed to push some refs')
  assert.equal(x.code, 'gh_must_pull'); assert.match(x.message, /먼저 「GitHub 에서 받기」/)
  x = said("remote: Permission to gana-lab/x.git denied to someone.\nfatal: unable to access 'https://github.com/gana-lab/x.git/': The requested URL returned error: 403")
  assert.equal(x.code, 'gh_no_write'); assert.match(x.message, /내 GitHub 연결에 이 저장소 쓰기 권한이 없어요/); assert.equal(x.needsToken, true)
  x = said("fatal: unable to access 'https://github.com/gana-lab/x.git/': The requested URL returned error: 403", { id: 'someone-else' })
  assert.match(x.message, /지식을 등록한 정하윤의 GitHub 연결에 이 저장소 쓰기 권한이 없어요/); assert.equal(x.needsToken, false)
  x = said("fatal: could not read Username for 'https://github.com': terminal prompts disabled")
  assert.equal(x.code, 'gh_no_connection'); assert.match(x.message, /만료됐거나 취소됐어요/)
  x = said(' ! [remote rejected] a -> main (pre-receive hook declined)\nremote: Something only GitHub knows')
  assert.equal(x.code, 'gh_rejected'); assert.match(x.message, /Something only GitHub knows/)
  assert.equal(said("fatal: unable to access 'https://github.com/o/r.git/': Could not resolve host: github.com").code, 'gh_network')
  assert.equal(SYNC.pushFailure({ stopped: 'timeout' }, { reg }).code, 'gh_network')
  // (an address with a name in it never comes back in a message)
  x = said(' ! [remote rejected] a -> main (nope)\nremote: see https://x-access-token:SECRETVALUE@github.com/o/r')
  assert.doesNotMatch(x.message, /SECRETVALUE/)
})

test('GS-U-03 GitHub 쪽 ref(refs/pgl-upstream · refs/pgl-import)는 어떤 토큰에게도 숨긴다', async () => {
  for (const r of ['refs/pgl-upstream/tip/main', 'refs/pgl-upstream/in/release/2026-12', 'refs/pgl-import/snap']) assert.equal(hiddenBy(r, H.SERVER_REFS), true, r)
  for (const r of ['refs/heads/main', 'refs/heads/pgpt-agent/x', 'refs/heads/pgl-upstream']) assert.equal(hiddenBy(r, H.SERVER_REFS), false, r)
  // (every token's list starts with them — a sync token, a seat token, a run token alike)
  const fake = { id: crypto.randomUUID(), repo_path: ROOT }
  for (const claims of [{}, { scope: 'sync', device: 'd1' }]) {
    const hide = await H.hiddenFor(fake, claims).catch(() => null)
    if (hide) assert.deepEqual(hide.slice(0, 2), H.SERVER_REFS)
  }
})

test('GS-U-04 띠의 상태 — 받기 · 올리기가 멈춘 지 오래면 쉬는 상태로, 등록 확인 대기는 확인할 것을 보인다', () => {
  const stale = new Date(Date.now() - IMP.LIMITS.stallMs - 5000).toISOString()
  assert.equal(SYNC.viewOf({ sync: { state: 'pushing', beat: stale } }).sync.state, 'idle')
  assert.equal(SYNC.viewOf({ sync: { state: 'pulling', beat: new Date().toISOString(), by_name: '윤가람' } }).sync.state, 'pulling')
  const r = SYNC.viewOf({ state: 'review', fetched: 'b'.repeat(40), notes: { total: 2 }, by: 'u1', by_name: '정하윤' })
  assert.deepEqual(r.review, { sha: 'b'.repeat(40), notes: { total: 2 } })
  assert.deepEqual(r.registrant, { id: 'u1', name: '정하윤' })
  assert.equal(IMP.originView({ mode: 'sync', state: 'done' }).mode, 'sync')
  assert.equal(IMP.originView({ state: 'done' }).mode, 'snapshot')
})

// ---------- with the stand-in and the database ----------
test('GS-I-01 등록 — GitHub 커밋 번호 그대로(얕게 한 단계), 폴더 main = 그 커밋, 파일이 들어오고 띠는 「최신」', { skip }, async () => {
  const full = `gana-lab/handbook-${tag()}`
  const sha = gh.repo(full, { description: '팀 안내서', files: { 'README.md': '# 안내\n', 'docs/온보딩.md': '# 온보딩\n', '.gitattributes': '*.md text\n' }, writers: [WRITE], history: 3 })
  const peek = await IMP.peek(`https://github.com/${full}`, owner)
  assert.equal(peek.canPush, true, 'the API says this connection may push')
  assert.equal(peek.syncable, true)
  const f = await synced(full)
  const o = f.settings.origin
  assert.equal(o.state, 'done', o.error)
  assert.equal(o.mode, 'sync')
  assert.equal(await head(f), sha, 'main is GitHub\'s commit, the same id')
  assert.equal(await head(f, SYNC.tipRef('main')), sha)
  assert.equal(o.commit, sha); assert.equal(o.upstream, sha)
  assert.equal((await fs.readFile(path.join(f.repo_path, '.git/shallow'), 'utf8')).trim(), sha, 'one deep: no past history came')
  assert.equal(execFileSync(REAL_GIT, ['rev-list', '--count', 'main'], { cwd: f.repo_path }).toString().trim(), '1')
  assert.deepEqual(files(f), ['.gitattributes', 'README.md', 'docs/온보딩.md'])
  assert.equal(await fs.readFile(path.join(f.repo_path, 'docs/온보딩.md'), 'utf8'), '# 온보딩\n')
  assert.equal(execFileSync(REAL_GIT, ['status', '--porcelain'], { cwd: f.repo_path }).toString().trim(), '')
  assert.equal(execFileSync(REAL_GIT, ['remote'], { cwd: f.repo_path }).toString().trim(), '', 'no remote in its git data')
  const v = await view(f)
  assert.equal(v.band, 'synced'); assert.equal(v.ahead, 0); assert.equal(v.behind, 0)
  assert.equal(v.may.push, true); assert.equal(v.may.pull, true)
  const idx = await q('select path from pro_folder_files where folder_id=$1 order by path', [f.id])
  assert.deepEqual(idx.map((r) => r.path).sort(), ['.gitattributes', 'README.md', 'docs/온보딩.md'], 'indexed like any folder')
})

test('GS-I-02 한 번 가져오기라면 뺐을 것 — 수 · 경로를 보이고 소유자가 「그래도 동기화」를 눌러야 들어온다 / 「한 번 가져오기로 바꾸기」', { skip }, async () => {
  const PEM = `-----BEGIN ${'RSA PRIVATE'} KEY-----`
  const lfs = 'version https://git-lfs.github.com/spec/v1\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 12345\n'
  const mixed = { 'README.md': 'ok\n', 'link.md': { symlink: 'README.md' }, '.env': 'A=1\n', 'keys/deploy.txt': `x\n${PEM}\n`, 'media/movie.mp4': lfs, '.gitmodules': '[submodule "v"]\n\tpath = v\n\turl = https://example.invalid/v\n' }
  const full = `gana-lab/mixed-${tag()}`
  const sha = gh.repo(full, { files: mixed, gitlinks: { v: 'a'.repeat(40) }, writers: [WRITE] })
  let f = await synced(full)
  let o = f.settings.origin
  assert.equal(o.state, 'review', o.error)
  assert.equal(o.fetched, sha)
  assert.deepEqual(o.notes.by, { submodule: 1, symlink: 1, gitmodules: 1, name: 1, shape: 1, lfs: 1 })
  assert.deepEqual(Object.fromEntries(o.notes.paths.map((x) => [x.path, x.reason])), { v: 'submodule', 'link.md': 'symlink', '.gitmodules': 'gitmodules', '.env': 'name', 'keys/deploy.txt': 'shape', 'media/movie.mp4': 'lfs' })
  assert.deepEqual(files(f), [], 'nothing went in yet')
  assert.notEqual(await head(f), sha)
  const vr = IMP.originView(o)
  assert.equal(vr.running, false); assert.equal(vr.review.sha, sha)
  assert.equal(await code(IMP.pull(f, owner)), '409 gh_review', 'no pull while waiting')
  assert.equal(await code(SYNC.consent(f, editor, 'editor', { sha })), '403 gh_owner_only')
  assert.equal(await code(SYNC.consent(f, owner, 'owner', { sha: 'c'.repeat(40) })), '409 gh_review_moved')
  const ok = await SYNC.consent(f, owner, 'owner', { sha })
  assert.equal(ok.commit, sha)
  f = await S.folderById(f.id)
  o = f.settings.origin
  assert.equal(o.state, 'done'); assert.equal(o.consent.by, owner.id); assert.equal(o.consent.sha, sha)
  assert.equal(await head(f), sha)
  assert.deepEqual(files(f), ['.env', '.gitmodules', 'README.md', 'keys/deploy.txt', 'link.md', 'media/movie.mp4', 'v'], 'all of it, as on GitHub')
  // (a link is a plain file here, a submodule an empty folder — nothing followed)
  assert.equal(fsSync.lstatSync(path.join(f.repo_path, 'link.md')).isSymbolicLink(), false)
  // (the server's git — links as plain files, git.js BASE — sees nothing changed)
  assert.equal((await G.git(f.repo_path, ['status', '--porcelain'])).trim(), '')
  // the same repository, registered again, then made a snapshot import instead: what a snapshot leaves out, left out
  const g = await synced(full, { name: `mixed again ${tag()}` })
  assert.equal(g.settings.origin.state, 'review')
  assert.equal(await code(SYNC.toSnapshot(g, editor, 'editor')), '403 gh_owner_only')
  const r = await SYNC.toSnapshot(g, owner, 'owner')
  await IMP.settled(r.run)
  const g2 = await S.folderById(g.id)
  assert.equal(g2.settings.origin.mode, undefined); assert.equal(g2.settings.origin.state, 'done', g2.settings.origin.error)
  assert.deepEqual(files(g2), ['README.md', 'media/movie.mp4'])
  assert.equal(await head(g2, SYNC.tipRef('main')), null)
  assert.equal(fsSync.existsSync(path.join(g2.repo_path, '.git/shallow')), false)
})

test('GS-I-03 받기 — GitHub 의 새 커밋을 앞으로 감기로(같은 번호), 연결 없는 편집자도 등록한 사람의 연결로 받는다 · 그대로면 「최신」', { skip }, async () => {
  const full = `gana-lab/private-${tag()}`
  gh.repo(full, { private: true, token: WRITE, writers: [WRITE], files: { 'README.md': 'v1\n' } })
  let f = await synced(full)
  assert.equal(f.settings.origin.state, 'done', f.settings.origin.error)
  await S.setMember(f, owner, { type: 'user', id: editor.id, role: 'editor' })
  assert.deepEqual((await SYNC.pull(f, editor)), { upToDate: true, commit: await head(f) })
  const s2 = gh.commit(full, 'main', { 'README.md': 'v2\n', 'docs/new.md': 'new\n' }, '새 문서')
  const s3 = gh.commit(full, 'main', { 'docs/new.md': 'newer\n' }, '고침')
  // the folder opened: GitHub's tip looked at (no fetch) — 받을 것 2 by GitHub's compare
  await q(`update pro_folders set settings = jsonb_set(settings, '{origin,checked_at}', '"2000-01-01T00:00:00Z"') where id=$1`, [f.id])
  const seen = await SYNC.check(await S.folderById(f.id))
  assert.deepEqual(seen, { remote: s3, behind: 2 })
  let v = await view(await S.folderById(f.id), editor, 'editor')
  assert.equal(v.band, 'behind'); assert.equal(v.behind, 2); assert.equal(v.may.push, false); assert.equal(v.may.pull, true)
  assert.equal(await SYNC.check(await S.folderById(f.id)), null, 'not again within 5 minutes')
  const out = await pulled(f, editor)
  assert.equal(out.r.started, true)
  f = out.f
  assert.equal(f.settings.origin.sync.state, 'idle', f.settings.origin.sync.error)
  assert.equal(await head(f), s3, 'fast-forwarded to GitHub\'s own commit')
  assert.equal(await head(f, SYNC.tipRef('main')), s3)
  assert.equal(await fs.readFile(path.join(f.repo_path, 'docs/new.md'), 'utf8'), 'newer\n')
  assert.equal(f.settings.origin.pulled_by_name, '윤가람')
  assert.equal(await head(f, SYNC.inRef('main')), null, 'the incoming ref is gone')
  v = await view(f)
  assert.equal(v.band, 'synced'); assert.equal(v.behind, 0)
  assert.ok((await q('select 1 from pro_folder_files where folder_id=$1 and path=$2', [f.id, 'docs/new.md'])).length, 'reindexed')
})

test('GS-I-04 변형 반영 → 올릴 것 1 → 확인 창(커밋 · 파일 · 이름 · 메일) → 올리기 → GitHub 에 같은 커밋', { skip }, async () => {
  const full = `gana-lab/push-${tag()}`
  gh.repo(full, { writers: [WRITE], files: { 'README.md': '# 안내\n' } })
  let f = await synced(full)
  f = await viaVariation(f, owner, 'docs/회의 규칙.md', '# 회의 규칙\n', '회의 규칙 더함')
  const main = await head(f)
  let v = await view(f)
  assert.equal(v.ahead >= 1, true); assert.equal(v.band, 'ahead')
  const sheet = await SYNC.preview(f, owner, 'owner')
  assert.equal(sheet.head, main)
  assert.equal(sheet.count, v.ahead)
  assert.equal(sheet.files, 1)
  assert.ok(sheet.commits.some((c) => c.subject.includes('회의 규칙 더함') && c.name === '정하윤' && c.email === 'gs-owner@example.test'))
  assert.ok(sheet.authors.some((a) => a.email === 'gs-owner@example.test'))
  assert.deepEqual(sheet.blocked, [])
  assert.equal(sheet.private, false)
  assert.equal(await code(SYNC.push(f, owner, 'owner', { head: 'd'.repeat(40) })), '409 gh_moved_on')
  const r = await SYNC.push(f, owner, 'owner', { head: main })
  assert.equal(r.pushed, true)
  assert.equal(gh.head(full, 'main'), main, 'GitHub has the folder\'s commit, the same id')
  assert.equal(gh.show(full, 'main', 'docs/회의 규칙.md'), '# 회의 규칙')
  f = await S.folderById(f.id)
  assert.equal(f.settings.origin.pushed_by_name, '정하윤')
  assert.equal(await head(f, SYNC.tipRef('main')), main)
  v = await view(f)
  assert.equal(v.band, 'synced'); assert.equal(v.ahead, 0)
  assert.deepEqual(await SYNC.preview(f, owner, 'owner'), { nothing: true, head: main, upstream: main })
  // GitHub moves on from what the folder pushed: the next pull is a fast-forward again
  const s2 = gh.commit(full, 'main', { 'README.md': '# 안내 v2\n' })
  const out = await pulled(f)
  assert.equal(await head(out.f), s2)
})

test('GS-I-05 두 쪽이 다 바뀜 — 받기는 409 「따로 바뀌었어요」(아무것도 받지 않음), 올리기는 「먼저 받기」', { skip }, async () => {
  const full = `gana-lab/both-${tag()}`
  gh.repo(full, { writers: [WRITE], files: { 'README.md': 'v1\n' } })
  let f = await synced(full)
  f = await viaVariation(f, owner, 'local.md', 'here\n', '이 폴더의 고침')
  const before = await head(f)
  gh.commit(full, 'main', { 'remote.md': 'there\n' }, 'GitHub 의 고침')
  const e = await SYNC.pull(f, owner).catch((x) => x)
  assert.equal(e.status, 409); assert.equal(e.code, 'gh_diverged'); assert.match(e.message, /GitHub 과 이 지식이 따로 바뀌었어요/)
  assert.equal(await head(f), before)
  assert.equal(await head(f, SYNC.inRef('main')), null, 'nothing fetched')
  assert.equal(await code(SYNC.preview(f, owner, 'owner')), '409 gh_must_pull')
  assert.equal((await view(await S.folderById(f.id))).band, 'diverged')
  // an edit not yet committed in main counts as a change too
  const full2 = `gana-lab/dirty-${tag()}`
  gh.repo(full2, { writers: [WRITE], files: { 'README.md': 'v1\n' } })
  const g = await synced(full2)
  await fs.writeFile(path.join(g.repo_path, 'README.md'), 'edited here\n')
  gh.commit(full2, 'main', { 'README.md': 'v2\n' })
  assert.equal(await code(SYNC.pull(g, owner)), '409 gh_diverged')
  assert.equal(await fs.readFile(path.join(g.repo_path, 'README.md'), 'utf8'), 'edited here\n', 'the edit is untouched')
})

test('GS-I-06 올리기 실패를 말로 — 등록한 사람만 · 연결 없음 · 읽기만 되는 토큰 · 보호된 브랜치 · 저장소 규칙(GitHub 의 말)', { skip }, async () => {
  const full = `gana-lab/fail-${tag()}`
  gh.repo(full, { writers: [WRITE, OTHER], files: { 'README.md': 'v1\n' } })
  let f = await synced(full)
  f = await viaVariation(f, owner, 'a.md', 'a\n', 'a')
  const main = await head(f)
  await S.setMember(f, owner, { type: 'user', id: other.id, role: 'owner' })
  await S.setMember(f, owner, { type: 'user', id: editor.id, role: 'editor' })
  assert.equal(await code(SYNC.preview(f, editor, 'editor')), '403 gh_owner_only')
  const e = await SYNC.preview(f, other, 'owner').catch((x) => x)
  assert.equal(e.code, 'gh_not_registrant'); assert.equal(e.relink, true); assert.match(e.message, /등록한 정하윤의 GitHub 연결로 동기화해요/)
  // the registrant's connection gone
  tokens.delete(owner.id)
  try {
    const x = await SYNC.preview(f, owner, 'owner').catch((y) => y)
    assert.equal(x.code, 'gh_no_connection'); assert.equal(x.needsToken, true); assert.match(x.message, /GitHub 연결이 없어 올릴 수 없어요/)
    // a token that reads but may not write: GitHub's 403, said
    tokens.set(owner.id, READ)
    const y = await SYNC.push(f, owner, 'owner', { head: main }).catch((z) => z)
    assert.equal(y.code, 'gh_no_write', y.message); assert.match(y.message, /쓰기 권한이 없어요/)
    assert.equal(gh.head(full, 'main') === main, false)
  } finally { tokens.set(owner.id, WRITE) }
  f = await S.folderById(f.id)
  assert.equal(f.settings.origin.sync.code, 'gh_no_write', 'the last failure stays in the band')
  gh.protect(full, 'main')
  let z = await SYNC.push(f, owner, 'owner', { head: main }).catch((x) => x)
  assert.equal(z.code, 'gh_protected', z.message); assert.match(z.message, /보호돼 있어/); assert.match(z.message, /GH006/)
  gh.unprotect(full)
  gh.rule(full, ['error: GH013: Repository rule violations found for refs/heads/main.', '- GITHUB PUSH PROTECTION', '  Push cannot contain secrets'])
  z = await SYNC.push(f, owner, 'owner', { head: main }).catch((x) => x)
  assert.equal(z.code, 'gh_rejected', z.message); assert.match(z.message, /GitHub 가 올리기를 거절했어요 — .*GH013.*Push cannot contain secrets/)
  gh.unprotect(full)
  assert.notEqual(gh.head(full, 'main'), main, 'nothing went')
  // the band is free again, and the push goes once the rule is gone
  assert.equal((await SYNC.push(await S.folderById(f.id), owner, 'owner', { head: main })).pushed, true)
  assert.equal(gh.head(full, 'main'), main)
})

test('GS-I-07 등록한 사람의 토큰은 어디에도 남지 않는다 — .git/config · 폴더의 git 자료 · 명령줄 · 서버 기록 · 응답 · 폴더 행', { skip }, async () => {
  const full = `gana-lab/secret-token-${tag()}`
  gh.repo(full, { private: true, token: WRITE, writers: [WRITE], files: { 'README.md': 'v1\n' } })
  let f = await synced(full)
  f = await viaVariation(f, owner, 'b.md', 'b\n', 'b')
  const sheet = await SYNC.preview(f, owner, 'owner')
  const pushed = await SYNC.push(f, owner, 'owner', { head: sheet.head })
  gh.commit(full, 'main', { 'c.md': 'c\n' })
  const out = await pulled(await S.folderById(f.id), owner)
  const b64 = Buffer.from(`x-access-token:${WRITE}`).toString('base64')
  for (const needle of [WRITE, b64]) {
    const hits = []
    for (const e of await fs.readdir(f.repo_path, { withFileTypes: true, recursive: true })) {
      if (!e.isFile()) continue
      const p = path.join(e.parentPath || e.path, e.name)
      if ((await fs.readFile(p)).includes(Buffer.from(needle))) hits.push(p)
    }
    assert.deepEqual(hits, [], 'in no file of the folder, its git data included')
    assert.ok(!(await fs.readFile(ARGV_LOG, 'utf8')).includes(needle), 'on no git command line')
    assert.ok(!LOGGED.join('\n').includes(needle), 'in no line the server logged')
    assert.ok(!JSON.stringify([sheet, pushed, out.r]).includes(needle), 'in no answer')
    const [row] = await q('select settings::text as s from pro_folders where id=$1', [f.id])
    assert.ok(!row.s.includes(needle), 'not in the row')
  }
  assert.ok((await fs.readFile(ARGV_LOG, 'utf8')).includes(' push --porcelain'), 'the push did go through the wrapper')
  assert.doesNotMatch(await fs.readFile(path.join(f.repo_path, '.git/config'), 'utf8'), /remote|extraheader|github/i)
})

test('GS-I-08 에이전트는 그대로 — /api/git 토큰으로 얕은 폴더를 clone, pgpt-agent/ 가지를 올리고 반영 → 올리기, main · GitHub 쪽 ref 는 안 보이고 못 올린다', { skip }, async () => {
  const full = `gana-lab/agent-${tag()}`
  gh.repo(full, { writers: [WRITE], files: { 'README.md': '# 안내\n', 'docs/a.md': 'a\n' }, history: 4 })
  const f = await synced(full)
  const tok = H.mintToken({ folderId: f.id })
  const auth = ['-c', `http.extraHeader=Authorization: Bearer ${tok}`]
  const dir = path.join(ROOT, `agent-${tag()}`)
  let r = await gitc(ROOT, [...auth, 'clone', '-q', `${base}/api/git/${f.id}.git`, dir])
  assert.equal(r.code, 0, r.stderr)
  assert.equal(await fs.readFile(path.join(dir, 'docs/a.md'), 'utf8'), 'a\n')
  assert.equal((await gitc(dir, ['rev-parse', 'HEAD'])).stdout.trim(), await head(f))
  // the hidden refs: not listed, not fetchable
  r = await gitc(dir, [...auth, 'ls-remote', 'origin'])
  assert.equal(r.code, 0, r.stderr)
  assert.doesNotMatch(r.stdout, /pgl-upstream|pgl-import/)
  r = await gitc(dir, [...auth, 'fetch', 'origin', `${SYNC.tipRef('main')}:refs/x`])
  assert.notEqual(r.code, 0, 'a hidden ref cannot be fetched by name')
  await gitc(dir, ['checkout', '-q', '-b', 'pgpt-agent/run1'])
  await fs.writeFile(path.join(dir, 'docs/a.md'), 'a — 에이전트가 고침\n')
  await gitc(dir, ['commit', '-qam', '에이전트 고침'])
  r = await gitc(dir, [...auth, 'push', 'origin', 'pgpt-agent/run1'])
  assert.equal(r.code, 0, `a shallow clone pushes its branch to the shallow folder: ${r.stderr}`)
  r = await gitc(dir, [...auth, 'push', 'origin', 'HEAD:main'])
  assert.match(r.stderr, /remote rejected/)
  r = await gitc(dir, [...auth, 'push', 'origin', `HEAD:${SYNC.tipRef('main')}`])
  assert.notEqual(r.code, 0)
  assert.equal(await head(f), f.settings.origin.commit, 'main as GitHub left it')
  // the agent's branch is brought in as a variation's work would be: a variation on it, merged, then the owner pushes
  const v = await S.createVariation(f, { title: '에이전트 작업', base: 'pgpt-agent/run1', holder: { type: 'user', id: owner.id, name: owner.name }, createdBy: owner.id })
  await q(`update pro_folder_variations set status='ready' where id=$1`, [v.id])
  const m = await M.start(f, owner, [v.id])
  assert.equal(m.status, 'done', JSON.stringify(m))
  const g = await S.folderById(f.id)
  const sheet = await SYNC.preview(g, owner, 'owner')
  assert.ok(sheet.commits.some((c) => c.subject === '에이전트 고침' && c.email === 'agent@example.test'), 'the agent\'s name and email are on the sheet')
  await SYNC.push(g, owner, 'owner', { head: sheet.head })
  assert.equal(gh.head(full, 'main'), sheet.head)
  assert.equal(gh.show(full, 'main', 'docs/a.md'), 'a — 에이전트가 고침')
})

test('GS-I-09 PC 자리 · 내 PC 올리기 검사는 바뀐 것만 — 원래 있던 링크 · 하위 저장소 · 비밀 모양 때문에 거절되지 않는다', { skip }, async () => {
  const full = `gana-lab/seat-${tag()}`
  const sha = gh.repo(full, { files: { 'README.md': 'ok\n', 'link.md': { symlink: 'README.md' }, '.env': 'A=1\n' }, gitlinks: { v: 'a'.repeat(40) }, writers: [WRITE] })
  let f = await synced(full)
  await SYNC.consent(f, owner, 'owner', { sha })
  f = await S.folderById(f.id)
  // a working copy's new commit on main (what a seat or a sync push brings): one changed file
  const tree = execFileSync(REAL_GIT, ['rev-parse', 'main^{tree}'], { cwd: f.repo_path }).toString().trim()
  const idx = path.join(ROOT, `idx-${tag()}`)
  execFileSync(REAL_GIT, ['read-tree', tree], { cwd: f.repo_path, env: { ...process.env, GIT_INDEX_FILE: idx } })
  const blob = execFileSync(REAL_GIT, ['hash-object', '-w', '--stdin'], { cwd: f.repo_path, input: '고친 안내\n' }).toString().trim()
  execFileSync(REAL_GIT, ['update-index', '--add', '--cacheinfo', `100644,${blob},README.md`], { cwd: f.repo_path, env: { ...process.env, GIT_INDEX_FILE: idx } })
  const t2 = execFileSync(REAL_GIT, ['write-tree'], { cwd: f.repo_path, env: { ...process.env, GIT_INDEX_FILE: idx } }).toString().trim()
  const c2 = execFileSync(REAL_GIT, ['-c', 'user.name=PC', '-c', 'user.email=pc@example.test', 'commit-tree', t2, '-p', sha, '-m', 'PC 에서 고침'], { cwd: f.repo_path }).toString().trim()
  assert.equal(await SRC.inspect(f, sha, c2), null, 'only README.md is looked at')
})

test('GS-I-10 나갈 커밋에 비밀 모양이 있으면 올리지 않는다 — 지운 커밋이 뒤에 있어도(이력에 남으므로)', { skip }, async () => {
  const full = `gana-lab/leak-${tag()}`
  gh.repo(full, { writers: [WRITE], files: { 'README.md': 'v1\n' } })
  let f = await synced(full)
  const PEM = `-----BEGIN ${'OPENSSH PRIVATE'} KEY-----`
  f = await viaVariation(f, owner, 'keys/id.txt', `${PEM}\nxx\n`, '열쇠를 실수로')
  f = await viaVariation(f, owner, 'keys/id.txt', 'removed\n', '열쇠 지움')
  const sheet = await SYNC.preview(f, owner, 'owner')
  assert.ok(sheet.blocked.some((b) => b.path === 'keys/id.txt' && b.reason === 'shape'), JSON.stringify(sheet.blocked))
  const e = await SYNC.push(f, owner, 'owner', { head: sheet.head }).catch((x) => x)
  assert.equal(e.status, 422); assert.equal(e.code, 'gh_secret'); assert.ok(e.paths.some((p) => p.path === 'keys/id.txt'))
  assert.notEqual(gh.head(full, 'main'), sheet.head, 'nothing went')
})

test('GS-I-11 한 번에 하나 · GitHub 이력이 다시 쓰이면 받지 않는다 · 휴지통의 폴더는 받지 않는다', { skip }, async () => {
  const full = `gana-lab/once-${tag()}`
  gh.repo(full, { writers: [WRITE], files: { 'README.md': 'v1\n' } })
  let f = await synced(full)
  gh.commit(full, 'main', { 'a.md': 'a\n' })
  gh.set(full, { slowMs: 700 })
  const [a, b] = await Promise.all([SYNC.pull(f, owner).catch((e) => e), SYNC.pull(f, owner).catch((e) => e)])
  const started = [a, b].filter((x) => x.started)
  assert.equal(started.length, 1, JSON.stringify([a, b]))
  assert.ok([a, b].some((x) => x.code === 'gh_busy'))
  await assert.rejects(SYNC.preview(await S.folderById(f.id), owner, 'owner'), (e) => e.code === 'gh_busy')
  await SYNC.settled(started[0].run)
  gh.set(full, { slowMs: 0 })
  f = await S.folderById(f.id)
  const kept = await head(f)
  // GitHub's branch written over (a forced push there): not taken, the folder as it is
  gh.rewrite(full, 'main', { 'other.md': 'x\n' })
  const out = await pulled(f)
  assert.equal(out.f.settings.origin.sync.code, 'gh_rewritten', out.f.settings.origin.sync.error)
  assert.match(out.f.settings.origin.sync.error, /이력이 다시 쓰였어요/)
  assert.equal(await head(out.f), kept)
  // a folder sent to the trash while a pull fetches: nothing written
  const full2 = `gana-lab/trash-${tag()}`
  gh.repo(full2, { writers: [WRITE] })
  const g = await synced(full2)
  gh.commit(full2, 'main', { 'b.md': 'b\n' })
  gh.set(full2, { slowMs: 800 })
  const r = await SYNC.pull(g, owner)
  await q(`update pro_folders set settings = settings || '{"trash": {"at": "2026-12-06T00:00:00Z"}}'::jsonb where id=$1`, [g.id])
  await SYNC.settled(r.run)
  const [row] = await q('select settings from pro_folders where id=$1', [g.id])
  assert.equal(row.settings.origin.sync.state, 'pulling', 'no state written after the trash')
})

test('GS-I-12 등록한 사람 — 연결이 없으면 편집자에게 그렇게 말하고, 소유자를 떠나면 멈추며, 다른 소유자가 자기 연결로 넘겨받는다', { skip }, async () => {
  const full = `gana-lab/relink-${tag()}`
  gh.repo(full, { private: true, token: WRITE, writers: [WRITE, OTHER], files: { 'README.md': 'v1\n' } })
  let f = await synced(full)
  await S.setMember(f, owner, { type: 'user', id: editor.id, role: 'editor' })
  await S.setMember(f, owner, { type: 'user', id: other.id, role: 'owner' })
  tokens.delete(owner.id)
  try {
    const e = await SYNC.pull(f, editor).catch((x) => x)
    assert.equal(e.code, 'gh_no_connection'); assert.equal(e.relink, true); assert.match(e.message, /지식을 등록한 정하윤의 GitHub 연결이 없어요/)
  } finally { tokens.set(owner.id, WRITE) }
  // the registrant leaves the owners: nothing uses their connection any more
  await S.setMember(f, other, { type: 'user', id: owner.id, role: 'editor' })
  assert.equal(await code(SYNC.pull(f, editor)), '409 gh_registrant_gone')
  // another owner takes it over — with a connection of their own that sees the repository
  assert.equal(await code(SYNC.relink(f, other, 'owner')), '409 gh_no_connection')
  tokens.set(other.id, OTHER)
  gh.set(full, { token: OTHER, writers: [WRITE, OTHER] })
  try {
    const r = await SYNC.relink(f, other, 'owner')
    assert.equal(r.canPush, true)
    f = await S.folderById(f.id)
    assert.equal(f.settings.origin.by, other.id); assert.equal(f.settings.origin.by_name, '박도윤')
    assert.equal((await view(f, other, 'owner')).may.push, true)
    assert.equal((await view(f, owner, 'editor')).may.push, false)
    gh.commit(full, 'main', { 'n.md': 'n\n' })
    const out = await pulled(f, editor)
    assert.equal(out.f.settings.origin.sync.code, null, out.f.settings.origin.sync.error)
  } finally { tokens.delete(other.id); gh.set(full, { token: WRITE }) }
})

test('GS-I-13 동기화는 github.com 만 · 꺼 둔 서버(PRO_FOLDERS_SYNC=0)는 403, 한 번 가져오기는 그대로', { skip }, async () => {
  process.env.PRO_FOLDERS_SYNC = '0'
  try {
    assert.equal(await code(IMP.startImport(owner, { url: 'gana-lab/x', mode: 'sync' })), '403 gh_sync_off')
    assert.equal((await IMP.peek(`https://github.com/gana-lab/${(await (async () => { const n = `off-${tag()}`; gh.repo(`gana-lab/${n}`); return n })())}`, owner)).syncable, false)
  } finally { delete process.env.PRO_FOLDERS_SYNC }
})

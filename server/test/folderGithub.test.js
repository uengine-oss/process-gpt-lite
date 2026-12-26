// 「GitHub 주소로 폴더 만들기」 (lib/folders/gitImport.js, spec openspec/specs/folder-from-github): the address read and refused without
// any request (GH-U), then real git against a stand-in for github.com on a loopback port (test/fixtures/fakeGithub.mjs — git smart
// HTTP and the repository API; no network) with the local database (GH-I): the folder made at once and its files landing in one commit,
// the branch from the address, what an upload may not carry left out and said, a private repository with and without the person's
// GitHub connection, the limits, 「다시 받기」 fast-forward only, a run a restart cut off, a renamed repository.
// Run: node --test test/folderGithub.test.js  (folders in a temporary directory, rows in the tenant "folder-github-test", removed after)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-folder-github-'))
const TENANT = 'folder-github-test'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_TENANT_HOSTS = ''
delete process.env.PRO_FOLDERS_GIT_HOSTS
delete process.env.PRO_FOLDERS_GITHUB_STANDIN

const IMP = await import('../lib/folders/gitImport.js')
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1 from pro_folders limit 1').then(() => true).catch(() => false)
const S = await import('../lib/folders/service.js')
const { startFakeGithub, DEMO_TOKEN } = await import('./fixtures/fakeGithub.mjs')
const gh = await startFakeGithub()
IMP.TEST.standIn = gh.url
IMP.TEST.awaitIndex = true
// (the folders' disk as a roomy one: what an import checks of the disk is test/folderImportSize.test.js's — this machine's free space is not)
IMP.TEST.disk = { free: 64 * 1024 ** 3, total: 128 * 1024 ** 3 }
let tokens = new Map()
IMP.TEST.tokenOf = (u) => tokens.get(String(u.id)) || null
const skip = !db && 'no database'
after(async () => {
  if (db) await q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
  await pool.end()
  await gh.close()
  await fs.rm(ROOT, { recursive: true, force: true })
  await fs.rm(gh.root, { recursive: true, force: true })
})
const owner = { id: crypto.randomUUID(), name: '정하윤', email: 'gh-owner@example.test' }
const tag = () => crypto.randomBytes(3).toString('hex')
const files = (f) => execFileSync('git', ['ls-tree', '-r', '--name-only', '-z', 'main'], { cwd: f.repo_path }).toString().split('\0').filter(Boolean).sort()
const log = (f) => execFileSync('git', ['log', '--format=%an|%s', 'main'], { cwd: f.repo_path }).toString().trim().split('\n')
// the files under a folder whose bytes hold a text
async function holding(dir, text) {
  const out = []
  for (const e of await fs.readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue
    const p = path.join(e.parentPath || e.path, e.name)
    if ((await fs.readFile(p)).includes(Buffer.from(text))) out.push(p)
  }
  return out
}
const code = (p) => p.then(() => 'ok', (e) => `${e.status} ${e.code || ''}`.trim())
async function imported(url, opts = {}, who = owner) {
  const f = await IMP.startImport(who, { url, ...opts })
  await IMP.settled(f.settings.origin.run)
  return S.folderById(f.id)
}

// ---------- the address (no request at all) ----------
test('GH-U-01 붙여 넣는 여러 모양 — 주소 · .git · tree/<브랜치> · blob · www · http · git@ · owner/repo', () => {
  const p = (s) => { const x = IMP.parseRepoUrl(s); return `${x.host} ${x.full}${x.ref ? ` @${x.ref}` : ''}` }
  assert.equal(p('https://github.com/gana-lab/handbook'), 'github.com gana-lab/handbook')
  assert.equal(p('https://github.com/gana-lab/handbook.git'), 'github.com gana-lab/handbook')
  assert.equal(p('https://github.com/gana-lab/handbook/'), 'github.com gana-lab/handbook')
  assert.equal(p('https://github.com/gana-lab/handbook/tree/release/2026-12'), 'github.com gana-lab/handbook @release/2026-12')
  assert.equal(p('https://github.com/gana-lab/handbook/blob/main/docs/a.md?plain=1#L3'), 'github.com gana-lab/handbook @main/docs/a.md')
  assert.equal(p('https://github.com/gana-lab/handbook/issues/3'), 'github.com gana-lab/handbook')
  assert.equal(p('github.com/gana-lab/handbook'), 'github.com gana-lab/handbook')
  assert.equal(p('https://www.github.com/Gana-Lab/Hand.Book'), 'github.com Gana-Lab/Hand.Book')
  assert.equal(p('http://github.com/gana-lab/handbook'), 'github.com gana-lab/handbook')
  assert.equal(p('git@github.com:gana-lab/handbook.git'), 'github.com gana-lab/handbook')
  assert.equal(p('gana-lab/handbook'), 'github.com gana-lab/handbook')
  assert.equal(p('  <https://github.com/gana-lab/handbook>  '), 'github.com gana-lab/handbook')
  assert.equal(IMP.parseRepoUrl('https://github.com/gana-lab/handbook/tree/%ED%95%9C%EA%B8%80').ref, '한글')
  // what is fetched is built from the parts — never the text as given
  assert.equal(IMP.parseRepoUrl('http://github.com/gana-lab/handbook.git?x=1').web, 'https://github.com/gana-lab/handbook')
})

test('GH-U-02 거절하는 것 — 빈칸 · 내 PC/서버 경로 · file/ssh/ext · 이름·비밀번호·토큰 · 다른 곳 · 저장소가 아닌 주소', () => {
  const why = (s) => { try { IMP.parseRepoUrl(s); return 'ok' } catch (e) { assert.equal(e.status, 400, s); return e.code } }
  assert.equal(why(''), 'gh_empty')
  for (const s of ['/srv/repos/x', '~/x', './x', '../x', 'C:\\repos\\x', '\\\\server\\x', 'file:///etc/passwd', 'file://localhost/srv/x']) assert.equal(why(s), 'gh_local', s)
  for (const s of ['ssh://git@github.com/o/r.git', 'git://github.com/o/r.git', 'ext::sh -c touch% /tmp/x', 'ftp://github.com/o/r']) assert.ok(['gh_scheme', 'gh_bad'].includes(why(s)), s)
  for (const s of ['https://user:pw@github.com/o/r', 'https://ghp_token@github.com/o/r', 'https://x-access-token:abc@github.com/o/r.git']) assert.equal(why(s), 'gh_credentials', s)
  for (const s of ['https://gitlab.com/o/r', 'https://github.com.evil.example/o/r', 'https://127.0.0.1/o/r', 'http://169.254.169.254/latest/meta-data', 'https://localhost:8443/o/r',
    'https://github.com:8443/o/r', 'https://gist.github.com/o/abc', 'https://raw.githubusercontent.com/o/r/main/a', 'https://api.github.com/repos/o/r']) assert.equal(why(s), 'gh_host', s)
  for (const s of ['https://github.com/', 'https://github.com/gana-lab', 'https://github.com/orgs/gana-lab/repositories', 'https://github.com/settings/tokens',
    'https://github.com/-x/r', 'https://github.com/o/..', 'https://github.com/o/r%2F..', 'a/b/c', 'https://github.com/o/r r']) assert.ok(['gh_not_repo', 'gh_bad'].includes(why(s)), s)
  assert.equal(why('github.com/o/r with words'), 'gh_bad')
})

test('GH-U-03 다른 곳은 설정으로만 — PRO_FOLDERS_GIT_HOSTS 에 적은 회사 GitHub 만 더 받는다', () => {
  const saved = process.env.PRO_FOLDERS_GIT_HOSTS
  try {
    process.env.PRO_FOLDERS_GIT_HOSTS = 'git.example.com, ghe.example.com:8443, bad host, '
    assert.deepEqual(IMP.allowedHosts(), ['github.com', 'git.example.com', 'ghe.example.com:8443'])
    assert.equal(IMP.parseRepoUrl('https://git.example.com/team/docs').web, 'https://git.example.com/team/docs')
    assert.equal(IMP.parseRepoUrl('https://ghe.example.com:8443/team/docs.git').host, 'ghe.example.com:8443')
    assert.throws(() => IMP.parseRepoUrl('https://ghe.example.com/team/docs'), (e) => e.code === 'gh_host', 'the port is part of the host')
    assert.throws(() => IMP.parseRepoUrl('https://gitlab.com/o/r'), (e) => e.code === 'gh_host' && /git\.example\.com/.test(e.message))
  } finally { if (saved === undefined) delete process.env.PRO_FOLDERS_GIT_HOSTS; else process.env.PRO_FOLDERS_GIT_HOSTS = saved }
})

test('GH-U-04 대역은 루프백 http 만 · 주소의 브랜치는 가장 긴 브랜치 이름 · 멈춘 실행은 실패로 보인다', () => {
  const saved = IMP.TEST.standIn
  try {
    for (const [v, want] of [['http://127.0.0.1:8977', 'http://127.0.0.1:8977'], ['http://localhost:9/x', 'http://localhost:9'], ['https://127.0.0.1:8977', null], ['http://10.0.0.5:80', null], ['http://evil.example', null], ['nonsense', null]]) {
      IMP.TEST.standIn = v
      assert.equal(IMP.standIn(), want, v)
    }
  } finally { IMP.TEST.standIn = saved }
  const b = new Map([['main', 'a'], ['release', 'b'], ['release/2026-12', 'c']])
  assert.equal(IMP.branchOf('release/2026-12/CHANGES.md', b), 'release/2026-12')
  assert.equal(IMP.branchOf('release/x', b), 'release')
  assert.equal(IMP.branchOf('nope/main', b), null)
  const beat = new Date(Date.now() - IMP.LIMITS.stallMs - 5000).toISOString()
  const v = IMP.originView({ state: 'fetching', beat, web: 'https://github.com/o/r', branch: 'a/b' })
  assert.equal(v.state, 'failed'); assert.equal(v.running, false); assert.match(v.error, /멈췄어요/)
  assert.equal(v.branchUrl, 'https://github.com/o/r/tree/a/b')
  assert.equal(IMP.originView({ state: 'fetching', beat: new Date().toISOString() }).running, true)
})

// ---------- with the stand-in and the database ----------
test('GH-I-01 공개 저장소 — 폴더가 바로 생기고(대기), 기본 브랜치의 파일이 한 커밋으로 들어오며 출처 · 커밋이 남는다', { skip }, async () => {
  const name = `handbook-${tag()}`
  const sha = gh.repo(`gana-lab/${name}`, { description: '팀 안내서', files: { 'README.md': '# 안내\n', 'docs/온보딩.md': '# 온보딩\n', '.gitattributes': '*.md text\n' } })
  const made = await IMP.startImport(owner, { url: `https://github.com/gana-lab/${name}` })
  assert.equal(made.kind, 'managed')
  assert.equal(made.settings.origin.state, 'queued')
  assert.equal(made.name, name, 'the name is the repository\'s')
  assert.equal(made.description, '팀 안내서', 'the description from the API')
  await IMP.settled(made.settings.origin.run)
  const f = await S.folderById(made.id)
  const o = IMP.originView(f.settings.origin)
  assert.equal(o.state, 'done', JSON.stringify(f.settings.origin))
  assert.equal(o.commit, sha)
  assert.equal(o.branch, 'main')
  assert.equal(o.web, `https://github.com/gana-lab/${name}`)
  assert.equal(o.commitUrl, `https://github.com/gana-lab/${name}/commit/${sha}`)
  assert.equal(o.files, 3)
  assert.deepEqual(files(f), ['.gitattributes', 'README.md', 'docs/온보딩.md'])
  assert.deepEqual(log(f), [`정하윤|GitHub 에서 가져옴: gana-lab/${name} · main @ ${sha.slice(0, 7)}`, '정하윤|지식 만들기'])
  // an ordinary managed folder: its files on the disk as committed, the repository's .gitattributes a file like any other (listed,
  // indexed) — what git applies is the server's own neutral attributes; no remote, no token anywhere in its git data
  assert.equal(await fs.readFile(path.join(f.repo_path, 'docs/온보딩.md'), 'utf8'), '# 온보딩\n')
  assert.ok((await S.tree(f, 'main')).some((x) => x.path === '.gitattributes'))
  assert.match(await fs.readFile(path.join(f.repo_path, '.git/info/attributes'), 'utf8'), /-filter/)
  assert.equal(execFileSync('git', ['remote'], { cwd: f.repo_path }).toString().trim(), '')
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: f.repo_path }).toString().trim(), '', 'the work tree is clean')
  const idx = await q('select path from pro_folder_files where folder_id=$1 order by path', [f.id])
  assert.deepEqual(idx.map((r) => r.path).sort(), ['.gitattributes', 'README.md', 'docs/온보딩.md'], 'indexed like any folder')
  assert.equal(fsSync.existsSync(path.join(S.foldersRoot(), '.imports', `${f.id}-${f.settings.origin.run}`)), false, 'the staging repository is gone')
})

test('GH-I-02 주소의 브랜치(슬래시 포함 · 파일 주소)가 폴더의 main 이 된다 · 이름이 겹치면 「repo (owner)」', { skip }, async () => {
  const name = `rel-${tag()}`
  gh.repo(`gana-lab/${name}`, { files: { 'README.md': 'main\n' }, branches: { 'release/2026-12': { 'CHANGES.md': '# 12월\n' } } })
  const peek = await IMP.peek(`https://github.com/gana-lab/${name}/blob/release/2026-12/CHANGES.md`, owner)
  assert.equal(peek.branch, 'release/2026-12'); assert.equal(peek.fromUrl, true); assert.equal(peek.defaultBranch, 'main')
  const f = await imported(`https://github.com/gana-lab/${name}/tree/release/2026-12`)
  assert.equal(f.settings.origin.branch, 'release/2026-12')
  assert.equal(f.default_branch, 'main', 'the folder\'s own branch stays main')
  assert.deepEqual(files(f), ['CHANGES.md', 'README.md'])
  assert.equal((await IMP.peek(`gana-lab/${name}`, owner)).name, `${name} (gana-lab)`, 'the repository name is taken')
  assert.equal(await code(IMP.peek(`https://github.com/gana-lab/${name}/tree/nope`, owner)), '400 gh_no_branch')
})

test('GH-I-03 올리기에서 받지 않는 것은 빼고 알린다 — 링크 · 하위 저장소 · .gitmodules · .lfsconfig · 비밀 파일 · 열쇠 모양 · 큰 파일, LFS 안내 파일은 센다', { skip }, async () => {
  const saved = IMP.LIMITS.largeFileBytes
  IMP.LIMITS.largeFileBytes = 4096
  try {
    const name = `mixed-${tag()}`
    const PEM = `-----BEGIN ${'RSA PRIVATE'} KEY-----`
    const lfs = 'version https://git-lfs.github.com/spec/v1\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 12345\n'
    gh.repo(`gana-lab/${name}`, {
      files: { 'README.md': 'ok\n', 'link.md': { symlink: 'README.md' }, '.gitmodules': '[submodule "v"]\n\tpath = v\n\turl = https://example.invalid/v\n', '.lfsconfig': '[lfs]\n',
        '.env': 'A=1\n', 'keys/deploy.txt': `x\n${PEM}\n`, 'big.bin': Buffer.alloc(5000, 1), 'media/movie.mp4': lfs },
      gitlinks: { v: 'a'.repeat(40) },
    })
    const f = await imported(`gana-lab/${name}`)
    const o = f.settings.origin
    assert.equal(o.state, 'done', o.error)
    assert.deepEqual(files(f), ['README.md', 'media/movie.mp4'])
    assert.deepEqual(Object.fromEntries(o.left.paths.map((x) => [x.path, x.reason])), { 'link.md': 'symlink', v: 'submodule', '.gitmodules': 'gitmodules', '.lfsconfig': 'lfsconfig',
      '.env': 'name', 'big.bin': 'large', 'keys/deploy.txt': 'private_key' })
    assert.equal(o.left.total, 7)
    assert.equal(o.lfs, 1, 'an LFS pointer comes as the small text it is, counted')
    assert.equal(fsSync.existsSync(path.join(f.repo_path, 'v')), false)
  } finally { IMP.LIMITS.largeFileBytes = saved }
})

test('GH-I-04 비공개 저장소 — 연결 없이는 분명한 안내(요청에 토큰 없음), 내 GitHub 연결로는 가져오고 토큰은 어디에도 남지 않는다', { skip }, async () => {
  const name = `private-${tag()}`
  gh.repo(`gana-lab/${name}`, { private: true, token: DEMO_TOKEN, files: { 'README.md': '# 비공개\n' } })
  const before = gh.requests.length
  await assert.rejects(IMP.peek(`gana-lab/${name}`, owner), (e) => e.status === 404 && e.code === 'gh_no_access' && e.needsToken === true && /「연결」에서 GitHub 를 연결/.test(e.message))
  assert.ok(gh.requests.slice(before).every((r) => !r.auth), 'nothing was sent as a credential')
  const other = { id: crypto.randomUUID(), name: '윤가람', email: 'gh-other@example.test' }
  tokens.set(String(other.id), 'someone-elses-token')
  await assert.rejects(IMP.peek(`gana-lab/${name}`, other), (e) => e.status === 404 && /연결한 GitHub 계정으로도/.test(e.message) && !e.needsToken)
  tokens.set(String(owner.id), DEMO_TOKEN)
  try {
    const peek = await IMP.peek(`gana-lab/${name}`, owner)
    assert.equal(peek.private, true); assert.equal(peek.auth, 'user')
    const f = await imported(`gana-lab/${name}`)
    assert.equal(f.settings.origin.state, 'done', f.settings.origin.error)
    assert.deepEqual(files(f), ['README.md'])
    assert.equal(f.settings.origin.private, true)
    assert.deepEqual(await holding(f.repo_path, DEMO_TOKEN), [], 'the token is in no file of the folder (its git data included)')
  } finally { tokens.delete(String(owner.id)) }
  const [row] = await q(`select settings::text as s from pro_folders where tenant_id=$1 and name=$2`, [TENANT, name])
  assert.ok(!row.s.includes(DEMO_TOKEN), 'not in the row either')
})

test('GH-I-05 한도 — 파일 수 · 크기 · 시간을 넘으면 실패로 남고 까닭을 말한다, 폴더는 비어 있어 지울 수 있다', { skip }, async () => {
  const saved = { ...IMP.LIMITS }
  try {
    const many = `many-${tag()}`
    gh.repo(`gana-lab/${many}`, { files: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`f${i}.md`, `${i}\n`])) })
    IMP.LIMITS.maxFiles = 5
    let f = await imported(`gana-lab/${many}`)
    assert.equal(f.settings.origin.state, 'failed')
    assert.equal(f.settings.origin.code, 'gh_too_many')
    assert.match(f.settings.origin.error, /파일이 너무 많아요\(6개\) — 한 번에 5개까지/)
    assert.deepEqual(files(f), [], 'nothing landed')
    await S.discardEmptyChampion(f, 'owner')
    assert.equal(await S.folderById(f.id), null, 'a failed import\'s empty folder can be removed')
    IMP.LIMITS.maxFiles = saved.maxFiles

    const big = `big-${tag()}`
    gh.repo(`gana-lab/${big}`, { files: { 'noise.bin': crypto.randomBytes(400 * 1024) } })
    IMP.LIMITS.maxBytes = 100 * 1024
    f = await imported(`gana-lab/${big}`)
    assert.equal(f.settings.origin.state, 'failed')
    assert.equal(f.settings.origin.code, 'gh_too_big', f.settings.origin.error)
    IMP.LIMITS.maxBytes = saved.maxBytes

    // the API's size (the whole history of every branch) refuses nothing any more — what comes is held to the limit as it comes
    // (change folder-import-size-2g: test/folderImportSize.test.js FIS-I-01)
    const huge = `huge-${tag()}`
    gh.repo(`gana-lab/${huge}`, {})
    gh.set(`gana-lab/${huge}`, { sizeKb: 6_500_000 })
    assert.equal((await IMP.peek(`https://github.com/gana-lab/${huge}`, owner)).sizeKb, 6_500_000)

    const slow = `slow-${tag()}`
    gh.repo(`gana-lab/${slow}`, {})
    const made = await IMP.startImport(owner, { url: `gana-lab/${slow}` })
    gh.set(`gana-lab/${slow}`, { slowMs: 3000 })
    IMP.LIMITS.timeoutMs = 1200
    await IMP.settled(made.settings.origin.run)
    f = await S.folderById(made.id)
    assert.equal(f.settings.origin.code, 'gh_timeout', f.settings.origin.error)
    assert.match(f.settings.origin.error, /안에 받지 못해 그만뒀어요/)
  } finally { Object.assign(IMP.LIMITS, saved) }
})

test('GH-I-06 다시 받기 — 그대로면 「최신」, 새 커밋은 한 커밋으로 더하고, 이 폴더를 고친 뒤에는 받지 않는다', { skip }, async () => {
  const name = `pull-${tag()}`
  gh.repo(`gana-lab/${name}`, { files: { 'README.md': 'v1\n', 'old.md': 'old\n' } })
  let f = await imported(`gana-lab/${name}`)
  assert.deepEqual(await IMP.pull(f, owner), { upToDate: true, commit: f.settings.origin.commit })
  const sha2 = gh.commit(`gana-lab/${name}`, 'main', { 'README.md': 'v2\n', 'old.md': null, 'new.md': 'new\n' })
  const out = await IMP.pull(f, owner)
  assert.equal(out.started, true)
  await IMP.settled(out.run)
  f = await S.folderById(f.id)
  assert.equal(f.settings.origin.state, 'done', f.settings.origin.error)
  assert.equal(f.settings.origin.commit, sha2)
  assert.equal(f.settings.origin.imports, 2)
  assert.deepEqual(files(f), ['README.md', 'new.md'])
  assert.equal(await fs.readFile(path.join(f.repo_path, 'README.md'), 'utf8'), 'v2\n')
  assert.equal(log(f)[0], `정하윤|GitHub 에서 다시 받음: gana-lab/${name} · main @ ${sha2.slice(0, 7)}`)
  // a person's edit in the folder: taking again would overwrite it — refused, nothing fetched
  await S.upload(f, owner, '메모.md', Buffer.from('내 메모\n'))
  gh.commit(`gana-lab/${name}`, 'main', { 'README.md': 'v3\n' })
  f = await S.folderById(f.id)
  await assert.rejects(IMP.pull(f, owner), (e) => e.status === 409 && e.code === 'gh_diverged')
  assert.ok(files(f).includes('메모.md'))
})

test('GH-I-07 한 번에 하나 · 멈춘 실행은 다시 · 휴지통에 간 폴더의 실행은 조용히 끝난다', { skip }, async () => {
  const name = `once-${tag()}`
  gh.repo(`gana-lab/${name}`, {})
  gh.set(`gana-lab/${name}`, { slowMs: 600 })
  const made = await IMP.startImport(owner, { url: `gana-lab/${name}` })
  await assert.rejects(IMP.pull(await S.folderById(made.id), owner), (e) => e.code === 'gh_busy')
  await IMP.settled(made.settings.origin.run)
  gh.set(`gana-lab/${name}`, { slowMs: 0 })
  // a run a restart cut off: its heartbeat stops — it shows as failed and may run again
  const stalled = { ...((await S.folderById(made.id)).settings.origin), state: 'fetching', beat: new Date(Date.now() - 10 * 60000).toISOString(), commit: null }
  await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', $2::jsonb) where id=$1`, [made.id, JSON.stringify(stalled)])
  let f = await S.folderById(made.id)
  assert.equal(IMP.originView(f.settings.origin).state, 'failed')
  const again = await IMP.pull(f, owner)
  assert.equal(again.started, true)
  await IMP.settled(again.run)
  f = await S.folderById(made.id)
  assert.equal(f.settings.origin.state, 'done')
  // a folder sent to the trash while its files come: the run stops writing, nothing lands
  const gone = `gone-${tag()}`
  gh.repo(`gana-lab/${gone}`, {})
  const g = await IMP.startImport(owner, { url: `gana-lab/${gone}` })
  gh.set(`gana-lab/${gone}`, { slowMs: 800 })
  await q(`update pro_folders set settings = settings || '{"trash": {"at": "2026-12-05T00:00:00Z"}}'::jsonb where id=$1`, [g.id])
  await IMP.settled(g.settings.origin.run)
  const [row] = await q('select settings from pro_folders where id=$1', [g.id])
  assert.equal(row.settings.origin.state, 'queued', 'no state written after the trash')
  assert.deepEqual(files(g), [])
})

test('GH-I-08 이름이 바뀐 저장소 — API 가 알려 주면 새 이름으로, 아니면 다른 주소로 따라가지 않고 안내한다', { skip }, async () => {
  const old = `old-${tag()}`, now = `new-${tag()}`
  gh.repo(`gana-lab/${old}`, { files: { 'README.md': 'moved\n' } })
  gh.move(`gana-lab/${old}`, `gana-lab/${now}`)
  const peek = await IMP.peek(`gana-lab/${old}`, owner)
  assert.equal(peek.full, `gana-lab/${now}`)
  gh.apiDown = true
  try {
    await assert.rejects(IMP.peek(`gana-lab/${old}`, owner), (e) => e.code === 'gh_moved')
    // without the API the branch still comes from git, and nothing but the description is missing
    const p2 = await IMP.peek(`gana-lab/${now}`, owner)
    assert.equal(p2.branch, 'main'); assert.equal(p2.description, ''); assert.equal(p2.private, null)
  } finally { gh.apiDown = false }
})

test('GH-I-09 다른 곳 · 경로는 요청 한 번 없이 거절 · 꺼 둔 서버(PRO_FOLDERS_IMPORT=0)는 403', { skip }, async () => {
  const before = gh.requests.length
  assert.equal(await code(IMP.startImport(owner, { url: 'https://gitlab.com/gana-lab/handbook' })), '400 gh_host')
  assert.equal(await code(IMP.startImport(owner, { url: '/etc' })), '400 gh_local')
  assert.equal(await code(IMP.peek('https://user:pw@github.com/gana-lab/x', owner)), '400 gh_credentials')
  assert.equal(gh.requests.length, before)
  process.env.PRO_FOLDERS_IMPORT = '0'
  try { assert.equal(await code(IMP.peek('gana-lab/handbook', owner)), '403 gh_off') } finally { delete process.env.PRO_FOLDERS_IMPORT }
})

test('GH-I-11 저장소의 폴더 하나만(subfolder) — 그 폴더가 맨 위가 되고 스킬로 등록, 저장소의 라이선스가 따라오고, 다시 받아도 그 폴더만 · 없는 폴더 · 오르는 경로 · 동기화는 거절', { skip }, async () => {
  assert.equal(IMP.folderOf('feature/x/skills/a', 'feature/x'), 'skills/a')
  assert.equal(IMP.folderOf('main', 'main'), '')
  for (const bad of ['main/../etc', 'main/a/./b', 'main/.git/hooks', 'main/a\\b']) assert.throws(() => IMP.folderOf(bad, 'main'), (e) => e.status === 400 && e.code === 'gh_bad_folder', bad)
  const name = `skills-${tag()}`, skill = `interview-${tag()}`
  const md = `---\nname: ${skill}\ndescription: 이해관계자 인터뷰를 준비한다\n---\n\n# 인터뷰\n`
  gh.repo(`gana-lab/${name}`, { files: { LICENSE: 'MIT License', 'README.md': '# all', [`skills/${skill}/SKILL.md`]: md, [`skills/${skill}/refs/a.md`]: 'a', 'skills/other/SKILL.md': '# other', 'skills/own/SKILL.md': '# own', 'skills/own/LICENSE.txt': 'own terms' } })
  const url = `https://github.com/gana-lab/${name}/tree/main/skills/${skill}`
  const f = await imported(url, { subfolder: true })
  const o = f.settings.origin
  assert.equal(o.state, 'done', o.error)
  assert.deepEqual(files(f), ['LICENSE', 'SKILL.md', 'refs/a.md'])
  assert.deepEqual([o.dir, IMP.originView(o).dir, o.commit.length], [`skills/${skill}`, `skills/${skill}`, 40])
  assert.equal(f.name, skill)
  assert.equal(f.kind, 'skill', '맨 위에 SKILL.md 가 있어 스킬이 된다')
  assert.ok(execFileSync('git', ['log', '-1', '--format=%B', 'main'], { cwd: f.repo_path }).toString().includes(`/tree/main/skills/${skill}`))
  // the address of its SKILL.md is its folder's; a folder with terms of its own keeps only those
  const own = await imported(`https://github.com/gana-lab/${name}/blob/main/skills/own/SKILL.md`, { subfolder: true, type: 'knowledge' })
  assert.equal(own.settings.origin.state, 'done', own.settings.origin.error)
  assert.deepEqual([files(own), own.settings.origin.dir, own.name], [['LICENSE.txt', 'SKILL.md'], 'skills/own', 'own'])
  // taken again: the branch's newest, that folder only
  gh.repo(`gana-lab/${name}`, { files: { LICENSE: 'MIT License', 'README.md': '# all 2', [`skills/${skill}/SKILL.md`]: `${md}\n둘째 판\n`, 'skills/other/SKILL.md': '# other' } })
  const again = await IMP.pull(f, owner)
  assert.equal(again.started, true)
  await IMP.settled(again.run)
  const f2 = await S.folderById(f.id)
  assert.equal(f2.settings.origin.state, 'done', f2.settings.origin.error)
  assert.deepEqual([files(f2), log(f2).length], [['LICENSE', 'SKILL.md'], log(f).length])
  assert.ok(execFileSync('git', ['show', 'main:SKILL.md'], { cwd: f2.repo_path }).toString().includes('둘째 판'))
  gh.repo(`gana-lab/${name}`, { files: { LICENSE: 'MIT License', [`skills/${skill}/SKILL.md`]: md, 'skills/other/SKILL.md': '# other' } })
  // without subfolder the whole branch comes, as before
  assert.ok(files(await imported(url, { type: 'knowledge' })).includes('skills/other/SKILL.md'))
  const none = await imported(`https://github.com/gana-lab/${name}/tree/main/skills/nope`, { subfolder: true })
  assert.deepEqual([none.settings.origin.state, none.settings.origin.code], ['failed', 'gh_no_folder'])
  assert.equal(await code(IMP.startImport(owner, { url, subfolder: true, mode: 'sync' })), '400 gh_bad_folder')
})

test('GH-I-10 채팅의 folder_create 에 github 를 주면 같은 가져오기 — 이름 · 설명은 저장소의 것, 다른 곳은 거절', { skip }, async () => {
  const CF = await import('../lib/chatFolders.js')
  const name = `chat-${tag()}`
  gh.repo(`gana-lab/${name}`, { description: '채팅에서 가져온 안내서', files: { 'README.md': '# 채팅\n' } })
  const deps = { who: async () => ({ threadId: 'thread-gh', request: true }), author: async (u) => u }
  const r = await CF.createFolder(owner, { github: `https://github.com/gana-lab/${name}` }, { conv: 'conv-gh' }, deps)
  assert.equal(r.made, true); assert.equal(r.importing, true)
  assert.equal(r.folder.name, name)
  assert.deepEqual(r.from, { repository: `gana-lab/${name}`, branch: 'main', address: `https://github.com/gana-lab/${name}` })
  let f = await S.folderBySlug(r.folder.slug)
  assert.equal(f.description, '채팅에서 가져온 안내서')
  await IMP.settled(f.settings.origin.run)
  f = await S.folderBySlug(r.folder.slug)
  assert.equal(f.settings.origin.state, 'done')
  assert.deepEqual(files(f), ['README.md'])
  await assert.rejects(CF.createFolder(owner, { github: 'https://gitlab.com/gana-lab/x' }, { conv: 'conv-gh' }, deps), (e) => e.status === 400 && e.code === 'gh_host')
  await assert.rejects(CF.createFolder(owner, {}, { conv: 'conv-gh' }, deps), (e) => e.code === 'folder_bad_call')
})

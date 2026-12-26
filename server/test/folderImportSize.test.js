// 「GitHub 주소로 새 폴더」 한도 2GB · 이력 크기로 미리 거절하지 않음 · 큰 파일은 받지 않음 (lib/folders/gitImport.js, change
// openspec/changes/folder-import-size-2g): the import's own limits (PRO_FOLDERS_IMPORT_MAX_MB 2048 by default — not an upload's 200MB),
// a repository whose history alone is big taken all the same, what is received held to the limit while it comes, the blobs over 50MB not
// fetched at all (a partial fetch — and nothing fetched later for them), the folders' disk checked before and while it comes, the
// staging repositories a stopped run left removed, and 「GitHub 와 동기화」 held to the same limits.
// Real git against the stand-in for github.com (test/fixtures/fakeGithub.mjs — git smart HTTP, partial fetches as GitHub answers them,
// the repository API) and the local database; the disk is a stand-in (gitImport TEST.disk) where a test says so.
// Run: node --test test/folderImportSize.test.js  (folders in a temporary directory, rows in the tenant "folder-import-size-test", removed after)
// FIS_GITHUB=1 adds FIS-R-01: the user's own public repository from github.com, taken whole (network, about a minute — off by default).
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SERVER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-import-size-'))
const TENANT = 'folder-import-size-test'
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
const SECRETS = await import('../lib/folders/secrets.js')
const { startFakeGithub } = await import('./fixtures/fakeGithub.mjs')
const gh = await startFakeGithub()
IMP.TEST.standIn = gh.url
IMP.TEST.awaitIndex = true
const tokens = new Map()
IMP.TEST.tokenOf = (u) => tokens.get(String(u.id)) || null
const skip = !db && 'no database'
after(async () => {
  if (db) await q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
  await pool.end()
  await gh.close()
  await fs.rm(ROOT, { recursive: true, force: true })
  await fs.rm(gh.root, { recursive: true, force: true })
})
const MB = 1024 * 1024, GB = 1024 * MB
const owner = { id: crypto.randomUUID(), name: '윤가람', email: 'fis-owner@example.test' }
const WRITE = `fis-write-${crypto.randomBytes(6).toString('hex')}`
tokens.set(owner.id, WRITE)
const tag = () => crypto.randomBytes(3).toString('hex')
const files = (f) => execFileSync('git', ['ls-tree', '-r', '--name-only', '-z', 'main'], { cwd: f.repo_path }).toString().split('\0').filter(Boolean).sort()
const code = (p) => p.then(() => 'ok', (e) => `${e.status} ${e.code || ''}`.trim())
async function imported(url, opts = {}, who = owner) {
  const f = await IMP.startImport(who, { url, ...opts })
  await IMP.settled(f.settings.origin.run)
  return S.folderById(f.id)
}
// the fetches (protocol v2 「fetch」 POSTs — not the lists of branches) the stand-in answered for a repository since `from`, and the bytes
// it sent with them
const packs = (full, from) => gh.requests.slice(from).filter((r) => r.method === 'POST' && r.path === `/${full}.git/git-upload-pack` && r.command === 'fetch')
// every limit as the test left it, put back after
const keep = async (fn) => { const saved = { ...IMP.LIMITS }; const disk = IMP.TEST.disk; try { return await fn() } finally { Object.assign(IMP.LIMITS, saved); IMP.TEST.disk = disk } }
const waitFor = async (fn, ms = 10_000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('waited too long'); await new Promise((r) => setTimeout(r, 50)) } }

// ---------- the limits (no database) ----------
test('FIS-U-01 한도는 가져오기 자신의 값 — 기본 2GB · 2만 개 · 15분 · 1GB 남김, 환경 변수로 바뀐다', () => {
  const limitsWith = (env) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', "const m = await import('./lib/folders/gitImport.js'); console.log(JSON.stringify(m.LIMITS)); process.exit(0)"], {
    cwd: SERVER, env: { ...process.env, PRO_FOLDERS_IMPORT_MAX_MB: '', PRO_FOLDERS_IMPORT_MAX_FILES: '', PRO_FOLDERS_IMPORT_TIMEOUT_S: '', PRO_FOLDERS_IMPORT_KEEP_FREE_MB: '', PRO_FOLDERS_IMPORT_KEEP_FREE_PCT: '', ...env },
  }).toString().trim().split('\n').pop())
  const d = limitsWith({})
  assert.equal(d.maxBytes, 2048 * MB, 'not the upload limit (200MB) any more')
  assert.equal(d.maxFiles, 20000)
  assert.equal(d.timeoutMs, 900_000)
  assert.equal(d.largeFileBytes, 50 * MB)
  assert.equal(d.filter, true)
  assert.equal(d.keepFreeBytes, 1024 * MB)
  assert.equal(d.keepFreePct, 0)
  const e = limitsWith({ PRO_FOLDERS_IMPORT_MAX_MB: '5120', PRO_FOLDERS_IMPORT_MAX_FILES: '50000', PRO_FOLDERS_IMPORT_TIMEOUT_S: '1800', PRO_FOLDERS_IMPORT_KEEP_FREE_MB: '0', PRO_FOLDERS_IMPORT_KEEP_FREE_PCT: '15' })
  assert.equal(e.maxBytes, 5120 * MB); assert.equal(e.maxFiles, 50000); assert.equal(e.timeoutMs, 1_800_000)
  assert.equal(e.keepFreeBytes, 0, '0 is a value: no floor'); assert.equal(e.keepFreePct, 15)
  assert.equal(limitsWith({ PRO_FOLDERS_IMPORT_MAX_MB: 'lots' }).maxBytes, 2048 * MB, 'a value that is not a number: the default')
  // the words the person reads say the limit as it is
  assert.equal(IMP.fmtBytes(2048 * MB), '2GB')
  assert.equal(IMP.fmtBytes(1.73 * GB), '1.7GB')
})

test('FIS-U-02 디스크 — 남길 공간은 크기와 비율 중 큰 쪽, 다른 가져오기가 잡아 둔 몫도 빼고 본다, 읽을 수 없는 디스크는 막지 않는다', async () => keep(async () => {
  IMP.LIMITS.keepFreeBytes = 1 * GB; IMP.LIMITS.keepFreePct = 10
  assert.equal(IMP.keepFree(10 * GB), 1 * GB)
  assert.equal(IMP.keepFree(40 * GB), 4 * GB)
  IMP.TEST.disk = { free: 5 * GB, total: 10 * GB }
  await IMP.room(4 * GB)
  await assert.rejects(IMP.room(4 * GB + 1), (e) => e.status === 507 && e.code === 'gh_no_space' && /약 4GB의 공간이 필요해요/.test(e.message))
  const unset = IMP.setAside(3 * GB)
  try {
    assert.equal(await code(IMP.room(2 * GB)), '507 gh_no_space', 'another import set 3GB aside')
    assert.equal(await code(IMP.room(2 * GB, 3 * GB)), 'ok', 'its own share is not counted against itself')
  } finally { unset(); unset() }
  assert.equal(IMP.asideNow(), 0, 'set aside once, given back once')
  IMP.TEST.disk = { free: 0.5 * GB, total: 10 * GB }
  assert.equal(await IMP.diskLow(), true)
  IMP.TEST.disk = () => null
  await IMP.room(100 * GB)
  assert.equal(await IMP.diskLow(), false)
  // what a fetch may write before anything is known: the API's size up to the limit, the limit when it did not say
  assert.equal(IMP.estimate(12), 12 * 1024)
  assert.equal(IMP.estimate(1_730_771), 1_730_771 * 1024)
  assert.equal(IMP.estimate(6_500_000), IMP.LIMITS.maxBytes)
  assert.equal(IMP.estimate(null), IMP.LIMITS.maxBytes)
  // the real disk of the folders (no stand-in): a free and a total size
  IMP.TEST.disk = null
  const d = await IMP.diskOf()
  assert.ok(d && d.total > 0 && d.free >= 0 && d.free <= d.total, JSON.stringify(d))
}))

// ---------- with the stand-in and the database ----------
test('FIS-I-01 이력만 큰 저장소(API 크기 6.2GB · 1.7GB)도 받기 전에 거절하지 않는다 — 카드에 한도, 가져오기는 끝난다', { skip }, async () => keep(async () => {
  IMP.TEST.disk = { free: 64 * GB, total: 128 * GB }
  for (const sizeKb of [6_500_000, 1_730_771]) {
    const name = `site-${tag()}`
    const sha = gh.repo(`gana-lab/${name}`, { files: { 'index.html': '<h1>가나정밀</h1>\n', 'docs/안내.md': '# 안내\n' } })
    gh.set(`gana-lab/${name}`, { sizeKb })
    const peek = await IMP.peek(`https://github.com/gana-lab/${name}`, owner)
    assert.equal(peek.sizeKb, sizeKb, 'the API size is still shown')
    assert.equal(peek.maxBytes, 2048 * MB, 'and the limit, for 「새 폴더」 to say')
    const f = await imported(`https://github.com/gana-lab/${name}`)
    const o = f.settings.origin
    assert.equal(o.state, 'done', o.error)
    assert.equal(o.commit, sha)
    assert.equal(o.size_kb, sizeKb, 'kept for the job\'s disk check')
    assert.deepEqual(files(f), ['docs/안내.md', 'index.html'])
  }
}))

test('FIS-I-02 받는 동안 받은 크기가 한도를 넘으면 그 자리에서 멈춘다 · 남길 파일 합이 넘어도 거절 — 까닭에 한도가 보인다', { skip }, async () => keep(async () => {
  IMP.TEST.disk = { free: 64 * GB, total: 128 * GB }
  // many incompressible files: git reports what it received as it comes
  const name = `noise-${tag()}`
  gh.repo(`gana-lab/${name}`, { files: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`raw/${i}.bin`, crypto.randomBytes(64 * 1024)])) })
  IMP.LIMITS.maxBytes = 1 * MB
  let f = await imported(`gana-lab/${name}`)
  assert.equal(f.settings.origin.state, 'failed')
  assert.equal(f.settings.origin.code, 'gh_too_big', f.settings.origin.error)
  assert.match(f.settings.origin.error, /한 번에 1MB까지 가져와요|받은 크기가 1MB를 넘어 그만뒀어요/)
  assert.deepEqual(files(f), [], 'nothing landed')
  // the files kept, together, over the limit (one commit's files — compressible, so what comes is small)
  const text = `text-${tag()}`
  gh.repo(`gana-lab/${text}`, { files: { 'a.txt': 'a'.repeat(700 * 1024), 'b.txt': 'b'.repeat(700 * 1024) } })
  f = await imported(`gana-lab/${text}`)
  assert.equal(f.settings.origin.code, 'gh_too_big', f.settings.origin.error)
  assert.match(f.settings.origin.error, /파일을 모두 합친 크기가 1MB예요 — 한 번에 1MB까지 가져와요/)
  // the git received-bytes stop, said in words
  assert.match(IMP.remoteFailure({ stopped: 'size' }, null, 'fetch').message, /받은 크기가 1MB를 넘어 그만뒀어요/)
}))

test('FIS-I-03 50MB 넘는 파일은 받지도 않는다(부분 받기) · 남기지 않고 「뺀 것」에 나온다 · 뒤에 git 이 그 파일을 받으러 가지 않는다', { skip }, async () => keep(async () => {
  IMP.TEST.disk = { free: 64 * GB, total: 128 * GB }
  IMP.LIMITS.largeFileBytes = 256 * 1024
  const big = crypto.randomBytes(400 * 1024)
  const name = `media-${tag()}`
  gh.repo(`gana-lab/${name}`, { files: { 'README.md': '# 가나정밀 홈페이지\n', 'media/intro.mp4': big, 'media/small.png': crypto.randomBytes(10 * 1024), 'docs/안내.md': '# 안내\n' } })
  const from = gh.requests.length
  const f = await imported(`gana-lab/${name}`)
  const o = f.settings.origin
  assert.equal(o.state, 'done', o.error)
  assert.deepEqual(files(f), ['README.md', 'docs/안내.md', 'media/small.png'])
  assert.deepEqual(o.left.paths.map((x) => [x.path, x.reason]), [['media/intro.mp4', 'large']])
  assert.equal(o.left.by.large, 1)
  assert.equal(o.files, 3)
  const got = packs(`gana-lab/${name}`, from)
  assert.equal(got.length, 1, 'one fetch — nothing went back for what was left out (ls-tree -l · cat-file · the folder\'s own fetch)')
  assert.ok(got[0].bytes < big.length, `the big file never came (${got[0].bytes} bytes sent, the file is ${big.length})`)
  assert.equal(fsSync.existsSync(path.join(f.repo_path, 'media/intro.mp4')), false)
  const bigSha = execFileSync('git', ['hash-object', '--stdin'], { input: big }).toString().trim()
  assert.throws(() => execFileSync('git', ['cat-file', '-e', bigSha], { cwd: f.repo_path, stdio: 'ignore' }), 'not in the folder\'s git data either')
}))

test('FIS-I-04 부분 받기를 모르는 곳(대역에서 끔)이면 큰 파일도 받지만 남기지 않는다 — 결과는 같다', { skip }, async () => keep(async () => {
  IMP.TEST.disk = { free: 64 * GB, total: 128 * GB }
  IMP.LIMITS.largeFileBytes = 256 * 1024
  const big = crypto.randomBytes(400 * 1024)
  const name = `old-host-${tag()}`
  gh.repo(`gana-lab/${name}`, { filter: false, files: { 'README.md': '# 안내\n', 'media/intro.mp4': big } })
  const from = gh.requests.length
  const f = await imported(`gana-lab/${name}`)
  assert.equal(f.settings.origin.state, 'done', f.settings.origin.error)
  assert.deepEqual(files(f), ['README.md'])
  assert.deepEqual(f.settings.origin.left.paths.map((x) => [x.path, x.reason]), [['media/intro.mp4', 'large']])
  const got = packs(`gana-lab/${name}`, from)
  assert.equal(got.length, 1)
  assert.ok(got[0].bytes > big.length, 'a host without partial fetches sends it — and it is left out all the same')
  // and with the server's own switch off, a host that does them sends everything too
  IMP.LIMITS.filter = false
  const off = `filter-off-${tag()}`
  gh.repo(`gana-lab/${off}`, { files: { 'README.md': '# 안내\n', 'media/intro.mp4': big } })
  const at = gh.requests.length
  const g = await imported(`gana-lab/${off}`)
  assert.equal(g.settings.origin.state, 'done', g.settings.origin.error)
  assert.ok(packs(`gana-lab/${off}`, at)[0].bytes > big.length)
}))

test('FIS-I-05 디스크 — 붙여 넣을 때 모자라면 말로(요청 없이 git 을 부르지 않음), 받는 동안 모자라지면 멈추고, 남길 파일이 들어갈 자리가 없으면 넣지 않는다', { skip }, async () => keep(async () => {
  IMP.LIMITS.keepFreeBytes = 1 * GB; IMP.LIMITS.keepFreePct = 0
  // (1) before anything: the API says 1.5GB — room for about twice that is not there
  const name = `wide-${tag()}`
  gh.repo(`gana-lab/${name}`, { files: { 'README.md': '# 안내\n' } })
  gh.set(`gana-lab/${name}`, { sizeKb: 1_500_000 })
  IMP.TEST.disk = { free: 3 * GB, total: 10 * GB }
  const from = gh.requests.length
  const no = await IMP.peek(`gana-lab/${name}`, owner).then(() => null, (e) => e)
  assert.equal(`${no?.status} ${no?.code}`, '507 gh_no_space')
  assert.match(no.message, /서버에 남은 저장 공간이 모자라 가져오지 않았어요 — 이 저장소에는 약 2\.9GB의 공간이 필요해요/)
  assert.ok(!/3GB|2GB 남/.test(no.message), 'what the server has free is never said')
  assert.equal(gh.requests.slice(from).filter((r) => !r.path.startsWith('/api/')).length, 0, 'git was not asked')
  // (2) while it comes: the disk goes below what must stay free → stopped, said, nothing landed
  const slow = `slow-${tag()}`
  gh.repo(`gana-lab/${slow}`, { files: { 'README.md': '# 안내\n' } })
  let low = false
  IMP.TEST.disk = () => ({ free: low ? 0.5 * GB : 50 * GB, total: 100 * GB })
  const made = await IMP.startImport(owner, { url: `gana-lab/${slow}` })
  gh.set(`gana-lab/${slow}`, { slowMs: 3000 })
  await waitFor(async () => (await S.folderById(made.id)).settings.origin.state === 'fetching')
  low = true
  await IMP.settled(made.settings.origin.run)
  let f = await S.folderById(made.id)
  assert.equal(f.settings.origin.code, 'gh_no_space', f.settings.origin.error)
  assert.match(f.settings.origin.error, /남은 저장 공간이 모자라 받기를 그만뒀어요/)
  assert.deepEqual(files(f), [])
  gh.set(`gana-lab/${slow}`, { slowMs: 0 })
  // (3) the API says 12KB (room enough before), but the files are 1.2MB: the room for them is looked at once they are known
  const fat = `fat-${tag()}`
  gh.repo(`gana-lab/${fat}`, { files: { 'a.txt': 'a'.repeat(600 * 1024), 'b.txt': 'b'.repeat(600 * 1024) } })
  IMP.TEST.disk = { free: 1 * GB + 1 * MB, total: 10 * GB }
  f = await imported(`gana-lab/${fat}`)
  assert.equal(f.settings.origin.code, 'gh_no_space', f.settings.origin.error)
  assert.match(f.settings.origin.error, /약 2MB의 공간이 필요해요/)
  assert.deepEqual(files(f), [], 'nothing landed')
  assert.equal(IMP.asideNow(), 0, 'every run gave back what it set aside')
}))

test('FIS-I-06 멈춘 실행이 남긴 받기 자리는 치운다 — 이 서버 · 다른 서버의 살아 있는 실행 것은 둔다', { skip }, async () => keep(async () => {
  IMP.TEST.disk = { free: 64 * GB, total: 128 * GB }
  const root = path.join(S.foldersRoot(), '.imports')
  await fs.mkdir(root, { recursive: true })
  // a run a restart cut off (its folder gone), one of a folder whose run is another now, and junk
  const orphan = path.join(root, `${crypto.randomUUID()}-0123456789ab`)
  await fs.mkdir(path.join(orphan, '.git/objects'), { recursive: true })
  await fs.writeFile(path.join(orphan, '.git/objects/pack.tmp'), crypto.randomBytes(1024))
  const done = await imported(`gana-lab/${(() => { const n = `swept-${tag()}`; gh.repo(`gana-lab/${n}`, {}); return n })()}`)
  const stale = path.join(root, `${done.id}-aaaaaaaaaaaa`)
  await fs.mkdir(stale, { recursive: true })
  // a run going on on this server (slow), and one another server runs (its heartbeat fresh in the row)
  const busy = `busy-${tag()}`
  gh.repo(`gana-lab/${busy}`, {})
  const going = await IMP.startImport(owner, { url: `gana-lab/${busy}` })
  gh.set(`gana-lab/${busy}`, { slowMs: 2500 })
  const mine = path.join(root, `${going.id}-${going.settings.origin.run}`)
  await waitFor(() => fsSync.existsSync(mine))
  const elsewhere = await S.folderById(done.id)
  const otherRun = 'bbbbbbbbbbbb'
  await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', (settings->'origin') || $2::jsonb) where id=$1`, [done.id, JSON.stringify({ run: otherRun, state: 'fetching', beat: new Date().toISOString() })])
  const theirs = path.join(root, `${done.id}-${otherRun}`)
  await fs.mkdir(theirs, { recursive: true })
  // (the run that started above swept too, as every run does at its start: what it left, this one takes)
  await IMP.sweep()
  assert.equal(fsSync.existsSync(orphan), false, 'a stopped run\'s staging goes')
  assert.equal(fsSync.existsSync(stale), false, 'not the folder\'s run any more: goes')
  assert.equal(fsSync.existsSync(mine), true, 'this server\'s running import keeps its own')
  assert.equal(fsSync.existsSync(theirs), true, 'another server\'s run, still beating, keeps its own')
  await IMP.settled(going.settings.origin.run)
  gh.set(`gana-lab/${busy}`, { slowMs: 0 })
  assert.equal((await S.folderById(going.id)).settings.origin.state, 'done')
  assert.equal(fsSync.existsSync(mine), false, 'gone with its run')
  await q(`update pro_folders set settings = jsonb_set(settings, '{origin}', $2::jsonb) where id=$1`, [done.id, JSON.stringify(elsewhere.settings.origin)])
  await fs.rm(theirs, { recursive: true, force: true })
}))

test('FIS-I-07 「GitHub 와 동기화」도 같은 한도 — 받은 크기 · 파일 합 · 디스크, 큰 파일은 받되 소유자 확인을 기다린다', { skip }, async () => keep(async () => {
  IMP.TEST.disk = { free: 64 * GB, total: 128 * GB }
  // the same limit: over it, refused in the same words
  const wide = `sync-wide-${tag()}`
  gh.repo(`gana-lab/${wide}`, { writers: [WRITE], files: { 'a.txt': 'a'.repeat(700 * 1024), 'b.txt': 'b'.repeat(700 * 1024) } })
  IMP.LIMITS.maxBytes = 1 * MB
  let f = await imported(`https://github.com/gana-lab/${wide}`, { mode: 'sync' })
  assert.equal(f.settings.origin.mode, 'sync')
  assert.equal(f.settings.origin.code, 'gh_too_big', f.settings.origin.error)
  assert.match(f.settings.origin.error, /한 번에 1MB까지 받아요/)
  IMP.LIMITS.maxBytes = 2048 * MB
  // a file over 50MB is fetched whole (its commit is GitHub's own) and waits for the owner, as before
  const large = SECRETS.LIMITS.largeFileBytes
  IMP.LIMITS.largeFileBytes = SECRETS.LIMITS.largeFileBytes = 256 * 1024
  const media = `sync-media-${tag()}`
  const big = crypto.randomBytes(400 * 1024)
  gh.repo(`gana-lab/${media}`, { writers: [WRITE], files: { 'README.md': '# 안내\n', 'media/intro.mp4': big } })
  const from = gh.requests.length
  f = await imported(`https://github.com/gana-lab/${media}`, { mode: 'sync' })
  assert.equal(f.settings.origin.state, 'review', f.settings.origin.error)
  // (the folder's own first commit is offered as common ground: a round of negotiation before the pack — the bytes of all its rounds)
  assert.ok(packs(`gana-lab/${media}`, from).reduce((n, r) => n + r.bytes, 0) > big.length, 'a synced folder fetches every blob')
  assert.deepEqual(f.settings.origin.notes.paths.map((x) => [x.path, x.reason]), [['media/intro.mp4', 'large']])
  SECRETS.LIMITS.largeFileBytes = large
  // the disk: no room for its files once they are known → said, nothing in
  const fat = `sync-fat-${tag()}`
  gh.repo(`gana-lab/${fat}`, { writers: [WRITE], files: { 'a.txt': 'a'.repeat(600 * 1024), 'b.txt': 'b'.repeat(600 * 1024) } })
  IMP.TEST.disk = { free: 1 * GB + 512 * 1024, total: 10 * GB }
  IMP.LIMITS.keepFreeBytes = 1 * GB; IMP.LIMITS.keepFreePct = 0
  f = await imported(`https://github.com/gana-lab/${fat}`, { mode: 'sync' })
  assert.equal(f.settings.origin.code, 'gh_no_space', f.settings.origin.error)
  assert.equal(f.settings.origin.commit, null)
}))

test('FIS-U-03 답이 없는 원격은 한도에서 멈춘다 — git 의 도우미 프로세스가 남아 더 기다리게 하지 않는다', { timeout: 60_000 }, async () => {
  const saved = IMP.TEST.standIn, ms = IMP.LIMITS.probeMs
  const silent = http.createServer(() => { /* never answers */ })
  await new Promise((ok) => silent.listen(0, '127.0.0.1', ok))
  // (what a helper left alone would hold on to: let go after 15 s, so a failure shows as a time and not as a hang)
  const letGo = setTimeout(() => silent.closeAllConnections(), 15_000)
  IMP.TEST.standIn = `http://127.0.0.1:${silent.address().port}`
  IMP.LIMITS.probeMs = 1500
  try {
    const t0 = Date.now()
    const e = await IMP.lsRemote(IMP.transport({ host: 'github.com', owner: 'example', repo: 'silent' }), null).then(() => null, (x) => x)
    assert.equal(e?.stopped, 'timeout')
    assert.ok(Date.now() - t0 < 8000, `stopped after ${Date.now() - t0} ms`)
  } finally {
    clearTimeout(letGo); IMP.TEST.standIn = saved; IMP.LIMITS.probeMs = ms
    silent.closeAllConnections(); silent.close()
  }
})

// ---------- the user's own repository on github.com (FIS_GITHUB=1) ----------
const real = process.env.FIS_GITHUB === '1' ? false : 'FIS_GITHUB=1 to fetch from github.com'
test('FIS-R-01 github.com 의 실제 공개 저장소(이력 1.7GB · 최신 판 0.75GB · 88MB 파일 하나)를 끝까지 가져온다', { skip: skip || real, timeout: 20 * 60_000 }, async () => {
  const saved = IMP.TEST.standIn
  IMP.TEST.standIn = null
  try {
    const url = process.env.FIS_GITHUB_URL || 'https://github.com/uengine-oss/uengine-new.github.io'
    // (someone with no GitHub connection: the stand-in's tokens would be sent to github.com otherwise)
    const nobody = { id: crypto.randomUUID(), name: '윤가람', email: 'fis-real@example.test' }
    const t0 = Date.now()
    const peek = await IMP.peek(url, nobody)
    const f = await imported(url, {}, nobody)
    const ms = Date.now() - t0
    const o = f.settings.origin
    const disk = Number(execFileSync('du', ['-sk', f.repo_path]).toString().split(/\s+/)[0]) * 1024
    const line = { url, apiSizeKb: peek.sizeKb, state: o.state, error: o.error || null, files: o.files, bytes: o.bytes, left: o.left?.by, seconds: Math.round(ms / 100) / 10, folderDiskBytes: disk }
    console.log(`FIS-R-01 ${JSON.stringify(line)}`)
    if (process.env.FIS_GITHUB_OUT) await fs.writeFile(process.env.FIS_GITHUB_OUT, `${JSON.stringify(line, null, 1)}\n`)
    assert.equal(o.state, 'done', o.error)
    assert.ok(o.files > 1000)
    assert.ok(o.left.by.large >= 1, 'the file over 50MB is left out')
  } finally { IMP.TEST.standIn = saved }
})

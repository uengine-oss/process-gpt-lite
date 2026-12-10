// 스킬 등록에 스킬만의 크기 한도를 두지 않는다 — with the database, real git and a stand-in deepagents that unpacks what Lite sends the way
// the real one does (python zipfile, its own size limit — SKILL_UPLOAD_MAX_MB) (openspec/changes/skill-size-no-limit). 사람 · 회사는 지어낸
// 것이다(가나정밀 · 윤가람 · 정하윤).
//   SSN-I-01 15 MB(화면의 폴더 등록) · 50 MB(폴더 띠에서) · 500개 스킬 → 회사에 공유: 대역 에이전트 서버가 받은 ZIP 을 풀면 지문이 스킬 폴더와
//            같다, 회사 설치본도 · 비공개면 내 실행 사본도 같다 / 폴더 띠의 too_big 은 한 번 올리기 한도로만
//   SSN-I-02 에이전트 서버가 크기 때문에 거절(413) → 내 스킬(비공개)로 남고 「에이전트 서버가 받는 스킬 크기를 넘어…」(shareCode agent_too_big)
//   SSN-I-04 한 사람의 무거운 요청은 둘까지(폴더 올리기와 같은 표) — 셋째는 본문을 읽기 전에 429 busy, 다른 사람은 막히지 않음
//   SSN-I-05 한 번 올리기 한도에 가까운 스킬(199 MB)을 등록하고 회사에 공유하는 데 걸리는 시간(기록 — SSN_BIG=0 이면 건너뜀)
// Run: node --test --test-concurrency=1 test/skillSize.integration.test.js  (the local database; tenant "ssn-test")
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { bigSkill, fingerprints, fingerprintsOf, treeBytes } from './fixtures/bigSkill.mjs'

const TENANT = 'ssn-test'
const MB = 1024 * 1024
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-ssn-'))
// the stand-in deepagents: POST /skills/upload unpacked as deepagents does (python zipfile), refused over its limit (413, as its
// check_size), the bytes it got kept for the test
const stand = { maxMb: 100, uploads: [] }
const dagents = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const json = (status, o) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
  try {
    const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': req.headers['content-type'] } }).formData()
    const file = form.get('file')
    const zip = Buffer.from(await file.arrayBuffer())
    if (zip.length > stand.maxMb * MB) return json(413, { error: `File size ${zip.length} exceeds limit ${stand.maxMb * MB}` })
    const at = await fsp.mkdtemp(path.join(ROOT, 'up-'))
    await fsp.writeFile(path.join(at, 'in.zip'), zip)
    execFileSync('python3', ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', path.join(at, 'in.zip'), path.join(at, 'out')])
    stand.uploads.push({ name: file.name, bytes: zip.length, dir: path.join(at, 'out', file.name.replace(/\.zip$/, '')) })
    json(201, { registered: true })
  } catch (e) { json(500, { error: e.message }) }
})
await new Promise((r) => dagents.listen(0, '127.0.0.1', r))
{
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
  const real = [path.join(repo, 'backends', 'process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => fs.existsSync(path.join(p, 'services')))
  const env = real && fs.existsSync(path.join(real, '.env')) ? (await import('dotenv')).parse(fs.readFileSync(path.join(real, '.env'))) : {}
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
}
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PGPT_ROOT: path.join(ROOT, 'pgpt'),
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_DEEPAGENTS_URL: `http://127.0.0.1:${dagents.address().port}`, PRO_BACKGROUND: '0' })
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services'), { recursive: true })
const { q, pool } = await import('../lib/supa.js')
const S = await import('../lib/folders/service.js')
const SK = await import('../lib/folders/skills.js')
const O = await import('../lib/folders/skillOffer.js')
const SEC = await import('../lib/folders/secrets.js')
const { reindex } = await import('../lib/folders/indexer.js')
const { withLang } = await import('../lib/lang.js')
const { batchBody } = await import('../../src/folderDrop.js')
const db = await q('select 1 from pro_skill_visibility limit 1').then(() => true).catch(() => false)
if (db) await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@ssn.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
after(async () => {
  if (db) {
    for (const t of ['pro_folders', 'pro_skill_visibility', 'resource_pull_requests', 'notifications', 'skill_contributions']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const u of users) {
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u]).catch(() => {})
      await q(`delete from users where id=$1`, [u]).catch(() => {})
    }
  }
  dagents.close()
  await pool.end()
  await fsp.rm(ROOT, { recursive: true, force: true })
})
const ko = (fn) => withLang('ko', fn)
const items = (tree) => Object.entries(tree).map(([p, buf]) => ({ path: p, buf }))
const status = async (p) => { try { await p; return 200 } catch (e) { return `${e.status}${e.code ? ` ${e.code}` : ''}` } }
let yoon, jung

test('SSN-I-01 15 MB · 50 MB · 500개 스킬 — 등록하고 회사에 공유하면 에이전트 서버가 받아 푼 것 · 설치본 · 내 사본이 모두 같다', { skip: !db }, async () => ko(async () => {
  yoon = await person('윤가람')
  jung = await person('정하윤')
  // 15 MB — the page's folder (importSkill), shared after the second check
  const deck = bigSkill({ name: '가나정밀-발표-템플릿', bytes: 15 * MB })
  const a = await O.importSkill(yoon, { files: items(deck), share: true, companyOk: true })
  assert.equal(a.visibility, 'tenant', JSON.stringify(a))
  assert.equal(a.files, 25)
  const up = stand.uploads.at(-1)
  assert.equal(up.name, '가나정밀-발표-템플릿.zip')
  assert.deepEqual(fingerprintsOf(up.dir), fingerprints(deck), 'what the agent server unpacked: every file, byte for byte')
  assert.deepEqual(fingerprintsOf(SK.installedDir('가나정밀-발표-템플릿')), fingerprints(deck), 'the company install runs read')
  assert.deepEqual(fingerprintsOf((await SK.skillFolder('가나정밀-발표-템플릿')).repo_path), fingerprints(deck))
  // 50 MB — in a plain folder, registered from its band (registerFrom)
  const fifty = bigSkill({ name: '가나정밀-브랜드-자산', bytes: 50 * MB, files: 30 })
  const f = await S.createFolder(yoon, { name: '가나정밀 브랜드' })
  const put = await S.uploadMany(f, yoon, items(fifty).map((x) => ({ ...x, path: `brand/${x.path}` })), { label: '가나정밀 브랜드', session: crypto.randomBytes(8).toString('hex') })
  assert.ok(put.commit, JSON.stringify(put.refused))
  const folder = await S.folderBySlug(f.slug)
  await reindex(folder, { cards: false, by: yoon.id })
  const view = await O.offerView(folder, yoon, 'owner', { all: true })
  const sk = view.skills.find((x) => x.dir === 'brand')
  assert.equal(sk.problem, null, 'no limit of a skill\'s own')
  assert.equal(sk.bytes, treeBytes(fifty))
  assert.deepEqual(view.limits, { files: 20000, bytes: 200 * MB }, 'what too_big means here')
  const b = await O.registerFrom(folder, yoon, { dir: 'brand', share: true, companyOk: true })
  assert.equal(b.visibility, 'tenant', JSON.stringify(b))
  assert.deepEqual(fingerprintsOf(stand.uploads.at(-1).dir), fingerprints(fifty))
  assert.deepEqual(fingerprintsOf(SK.installedDir('가나정밀-브랜드-자산')), fingerprints(fifty))
  // 500 files, private: my runs' copy holds them all
  const many = bigSkill({ name: '가나정밀-오백', files: 500, bytes: 15 * MB })
  const c = await O.importSkill(yoon, { files: items(many) })
  assert.equal(c.visibility, 'private')
  assert.equal(c.files, 500)
  assert.deepEqual(fingerprintsOf(SK.privateDir(yoon.id, '가나정밀-오백')), fingerprints(many))
  // the band's too_big — over one upload's limits only (made small here), and registering it then: 413
  const was = { ...SEC.BATCH }
  SEC.BATCH.uploadBytes = 40 * MB
  try {
    const small = await O.offerView(folder, yoon, 'owner', { all: true })
    assert.equal(small.skills.find((x) => x.dir === 'brand').problem, 'too_big')
    assert.deepEqual(small.limits, { files: 20000, bytes: 40 * MB })
    assert.equal(await status(O.registerFrom(folder, yoon, { dir: 'brand', name: '가나정밀-브랜드-자산-2' })), '413 too_big')
  } finally { Object.assign(SEC.BATCH, was) }
}))

test('SSN-I-02 에이전트 서버가 크기 때문에 받지 않으면 — 내 스킬로 남고 까닭을 크기로', { skip: !db }, async () => ko(async () => {
  stand.maxMb = 10
  try {
    const deck = bigSkill({ name: '가나정밀-발표-큰판', bytes: 15 * MB })
    const r = await O.importSkill(yoon, { files: items(deck), share: true, companyOk: true })
    assert.equal(r.visibility, 'private')
    assert.equal(r.shareCode, 'agent_too_big')
    assert.match(r.shareError, /^에이전트 서버가 받는 스킬 크기를 넘어 회사에 공유하지 못했어요\(압축해서 1\d\.\d MB\) — 스킬은 내 스킬로 남아 있어요\. 에이전트 서버의 한도가 늘면 스킬 화면에서 다시 공유할 수 있어요\.$/)
    assert.equal((await SK.visibility('가나정밀-발표-큰판')).visibility, 'private')
    assert.deepEqual(fingerprintsOf(SK.privateDir(yoon.id, '가나정밀-발표-큰판')), fingerprints(deck), 'my own runs still have it all')
    assert.ok(!fs.existsSync(SK.installedDir('가나정밀-발표-큰판')), 'not installed for the company')
  } finally { stand.maxMb = 100 }
}))

test('SSN-I-04 한 사람의 무거운 요청은 둘까지 — 셋째는 본문을 읽기 전에 429 busy, 다른 사람은 그대로', { skip: !db }, async () => {
  const express = (await import('express')).default
  const { folderRoutes } = await import('../routes/folders.js')
  const PEOPLE = new Map([yoon, jung].map((u) => [u.id, u]))
  const app = express()
  app.use(express.json())
  app.use('/api', folderRoutes((req, res, next) => {
    const u = PEOPLE.get(String(req.headers['x-test-user'] || ''))
    if (!u) return res.status(401).json({ error: 'sign in' })
    req.user = { ...u }; req.session = { access_token: 'test' }
    next()
  }))
  const server = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  const port = server.address().port
  const body = Buffer.from(await batchBody(Object.entries(bigSkill({ name: '가나정밀-천천히', bytes: 2 * MB })).map(([p, b]) => ({ path: p, size: b.length, file: new Blob([b]) })), {}).arrayBuffer())
  // a request that sends its first bytes and then waits (holding its place)
  const slow = (who) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/api/folders/skills/import', method: 'POST', headers: { 'x-test-user': who.id, 'content-type': 'application/x-pgl-batch', 'content-length': body.length, 'x-pgl-lang': 'ko' } })
    const done = new Promise((ok) => { req.on('response', (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => ok({ status: res.statusCode, body: JSON.parse(Buffer.concat(c).toString() || '{}') })) }); req.on('error', (e) => ok({ status: 'error', e })) })
    req.write(body.subarray(0, 1024))
    return { req, done, finish: () => req.end(body.subarray(1024)) }
  }
  const quick = async (who) => {
    const r = await fetch(`http://127.0.0.1:${port}/api/folders/skills/import`, { method: 'POST', headers: { 'x-test-user': who.id, 'content-type': 'application/x-pgl-batch', 'x-pgl-lang': 'ko' }, body: Buffer.from('PGLB1\n') })
    return { status: r.status, body: await r.json() }
  }
  try {
    const one = slow(yoon)
    const two = slow(yoon)
    await new Promise((ok) => setTimeout(ok, 300))
    const third = await quick(yoon)
    assert.equal(third.status, 429)
    assert.deepEqual(third.body, { error: '올리는 중인 것이 있어요 — 끝난 뒤에 다시 해 주세요.', code: 'busy' })
    // someone else is not held up (refused for what they sent, not for being busy)
    const other = await quick(jung)
    assert.notEqual(other.status, 429)
    one.finish(); two.finish()
    const [a, b] = await Promise.all([one.done, two.done])
    assert.deepEqual([a.status, b.status].sort(), [200, 409], JSON.stringify([a.body, b.body]))
    assert.equal([a, b].find((x) => x.status === 409).body.code, 'name_taken', 'the second of the same skill: taken by the first')
    // their places are free again
    assert.notEqual((await quick(yoon)).status, 429)
  } finally { await new Promise((ok) => server.close(ok)) }
})

test('SSN-I-05 199 MB 스킬 — 등록하고 회사에 공유하는 데 걸리는 시간', { skip: !db || process.env.SSN_BIG === '0' }, async () => ko(async () => {
  stand.maxMb = 256
  try {
    const huge = bigSkill({ name: '가나정밀-영상-자산', bytes: 199 * MB, files: 60 })
    const t0 = Date.now()
    const r = await O.importSkill(yoon, { files: items(huge), share: true, companyOk: true })
    const ms = Date.now() - t0
    assert.equal(r.visibility, 'tenant', JSON.stringify(r))
    assert.deepEqual(fingerprintsOf(stand.uploads.at(-1).dir), fingerprints(huge))
    console.log(`[SSN-I-05] 199 MB · 60 files: registered and shared in ${(ms / 1000).toFixed(1)} s (zip ${(stand.uploads.at(-1).bytes / MB).toFixed(1)} MB) · rss ${(process.memoryUsage().rss / MB).toFixed(0)} MB`)
    assert.ok(ms < 10 * 60_000, 'well inside the front\'s time limit (nginx proxy_read_timeout 3600 s)')
  } finally { stand.maxMb = 100 }
}))

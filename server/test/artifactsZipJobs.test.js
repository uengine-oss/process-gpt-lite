// 「모두 내려받기」를 일(job)로 — lib/artifactsZipJobs.js · routes/artifacts.js (change openspec/changes/download-all-large-fix, spec chat-artifacts
// 「산출물을 한꺼번에 zip 하나로 내려받는다」). 2026-12-10 19:17 운영 태블릿: 산출물 59개 · 동영상 셋 → 「내려받지 못했어요 — 연결을 확인하고 …」.
// 사람 · 회사는 지어낸 것이다(윤가람 · 문태오).
//   DLF-U-01 임시 zip: 준비 → 줄 → 모으기(N/M) → 묶기 → 다 됨 · 서버의 임시 폴더(pro-azip-)에 zip 파일 · 경로 · 내용 · UTF-8 이름 · STORE
//   DLF-U-02 서명 주소: 맞는 주소 ok · 바꾼 서명 bad · 다른 사람(u) bad · 다른 회사 bad · 지난 주소 expired · 지운 묶음 expired
//   DLF-U-03 권한: 남의 묶음 상태 404 · 열 수 있는 카드 없음 404 none · 고른 것 없음 400 · id 수 413
//   DLF-U-04 읽기 실패: 한 번 실패한 파일은 다시 읽어 담음 · 끝까지 못 읽은 파일은 빼고 이름 · 반만 읽힌 파일은 넣지 않음 · 하나도 없으면 none
//   DLF-U-05 한도: 파일 하나 · 전체가 묶음 한도를 넘으면 too-big(그 파일 이름) · 임시 자리의 절반이 더 작으면 그 값이 한도
//   DLF-U-06 여러 요청: 같은 사람 다른 묶음 409 mine · 같은 묶음은 그 묶음 · 동시 수 1 이면 뒤 묶음은 queued 뒤 이어서 · 줄 가득 409 busy ·
//            줄에서 10분 → busy 실패
//   DLF-U-07 임시 자리: 두 묶음이 함께 들어가지 않으면 뒤 묶음은 앞 묶음이 다 만들어져 자리가 줄 때까지 기다림
//   DLF-U-08 정리: 실패한 묶음의 폴더는 바로 지움 · 남는 시간이 지나면 zip 과 기록을 지움 · 보내는 중이면 끝난 뒤 · 새 묶음을 만들면 예전 zip 을 지움
//   DLF-I-01 (로컬 Supabase · HTTP) 실제 저장소 객체로 일 → 상태 → 서명 주소로 받기(로그인 없이) · Range 206 · 416 · 바꾼 서명 403 · 남의 상태 404 ·
//            저장소에서 사라진 카드는 빼고 이름 · 만료 뒤 410
// Run: node --test test/artifactsZipJobs.test.js
import test, { after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import JSZip from 'jszip'

process.env.PRO_KEPT_ZIPS_AT_ONCE = '1'
const JZ = await import('../lib/artifactsZipJobs.js')
const SE = await import('../lib/folders/seats.js')
const { config } = await import('../config.js')
const MB = 1024 * 1024

const ME = { id: crypto.randomUUID() }
const OTHER = { id: crypto.randomUUID() }
const THIRD = { id: crypto.randomUUID() }
const IDS = (n) => Array.from({ length: n }, () => crypto.randomUUID())
// entries as sourcesOf gives them, from {path: bytes}; their bytes come from deps.open (src.data — or src.fail: how it fails)
const entriesOf = (files) => Object.entries(files).map(([p, data], i) => ({ id: `card-${i}`, name: p.split('/').pop(), parts: p.split('/'), size: Buffer.byteLength(data), src: { kind: 'storage', data: Buffer.from(data), p } }))
function fake(files, { skippedNames = [], fails = {}, slow = 0 } = {}) {
  const tries = {}
  return {
    check: async (_u, ids) => new Map(ids.map((id) => [id, { id }])),
    sources: async () => ({ entries: entriesOf(files), skipped: skippedNames.length, skippedNames }),
    open: async (src) => {
      tries[src.p] = (tries[src.p] || 0) + 1
      const how = fails[src.p]
      if (slow) await new Promise((r) => setTimeout(r, slow))
      // 'once': the first read breaks off, the second is whole; 'always': half of it, then an error — never whole
      if (how === 'always' || (how === 'once' && tries[src.p] === 1)) {
        return Readable.from((async function* () { yield src.data.subarray(0, Math.floor(src.data.length / 2)); throw Object.assign(new Error('reset'), { code: 'ECONNRESET' }) })())
      }
      return Readable.from([src.data])
    },
    tries,
  }
}
const until = async (fn, ms = 5000) => { const t = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 10)) } }
const settled = (user, id) => until(() => { const v = JZ.jobView(user, id); return ['ready', 'failed'].includes(v.state) ? v : null })
const unzip = async (file) => {
  const buf = fs.readFileSync(file)
  const z = await JSZip.loadAsync(buf)
  const out = {}
  for (const f of Object.values(z.files).filter((f) => !f.dir)) out[f.name] = await f.async('string')
  return { out, buf }
}
const jobOf = (id) => JZ.jobsNow().find((j) => j.id === id)
beforeEach(async () => { await JZ.resetJobs(); delete process.env.PRO_ARTIFACTS_ZIP_MAX_MB; delete process.env.PRO_ARTIFACTS_ZIP_SPACE_MB; delete process.env.PRO_ARTIFACTS_ZIP_QUEUE; delete process.env.PRO_ARTIFACTS_ZIP_KEEP_MINUTES })
after(async () => { await JZ.resetJobs() })

test('DLF-U-01 임시 zip: 준비 → 모으기 → 묶기 → 다 됨, 서버 임시 폴더의 zip 파일 · 경로 · 내용 · UTF-8 이름 · STORE', async () => {
  const files = { '강의자료/01장/요약.md': '# 1장\n', '영상/demo.mp4': 'MP4DATA'.repeat(1000), 'README.md': '# 가나정밀 교육 영상\n' }
  const { job, again } = await JZ.startJob(ME, { ids: IDS(3), name: '가나정밀 교육 영상 산출물' }, { deps: fake(files) })
  assert.equal(again, false)
  assert.equal(job.state, 'preparing')
  const v = await settled(ME, job.id)
  assert.equal(v.state, 'ready')
  assert.equal(v.count, 3)
  assert.equal(v.done, 3)
  assert.equal(v.total, 3)
  assert.equal(v.percent, 100)
  assert.equal(v.name, '가나정밀 교육 영상 산출물.zip')
  assert.match(v.url, new RegExp(`^/artifacts/zip/jobs/${job.id}/file\\?u=${ME.id}&exp=\\d+&sig=[A-Za-z0-9_-]{43}$`))
  assert.ok(Date.parse(v.expiresAt) > Date.now() + 14 * 60_000)
  // the zip is a file in this server's temporary folder, under the job's own (swept: pro-azip-)
  const j = jobOf(job.id)
  assert.ok(j.file.startsWith(path.join(os.tmpdir(), JZ.PREFIX)))
  assert.equal(fs.statSync(j.file).size, v.size)
  // (the copies read for it are gone once it is written)
  assert.equal(fs.existsSync(path.join(j.dir, 'f')), false)
  const { out, buf } = await unzip(j.file)
  assert.deepEqual(out, files)
  // UTF-8 names (bit 11) and the video kept as it is (STORE — method 0)
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) !== 0x06054b50) continue
    for (let at = buf.readUInt32LE(i + 16), k = buf.readUInt16LE(i + 10); k > 0; k--) {
      const n = buf.readUInt16LE(at + 28), name = buf.subarray(at + 46, at + 46 + n).toString('utf8')
      if (/[^\x00-\x7f]/.test(name)) assert.ok(buf.readUInt16LE(at + 8) & 0x0800, name)
      if (name.endsWith('.mp4')) assert.equal(buf.readUInt16LE(at + 10), 0, name)
      at += 46 + n + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32)
    }
    break
  }
  // its place is given back once the zip is written; it holds the zip's size of the space now
  assert.equal(SE.zipsGoing(), 0)
  assert.equal(JZ.spaceUsed(), v.size)
})

test('DLF-U-02 서명 주소: 맞는 주소 · 바꾼 서명 · 다른 사람 · 다른 회사 · 지난 주소 · 지운 묶음', async () => {
  const { job } = await JZ.startJob(ME, { ids: IDS(1), name: 'a' }, { deps: fake({ 'a.md': 'x' }) })
  const v = await settled(ME, job.id)
  const q = Object.fromEntries(new URL(`http://x${v.url}`).searchParams)
  assert.equal(JZ.checkLink(job.id, q).v, 'ok')
  const bent = { ...q, sig: (q.sig[0] === 'A' ? 'B' : 'A') + q.sig.slice(1) }
  assert.equal(JZ.checkLink(job.id, bent).v, 'bad')
  assert.equal(JZ.checkLink(job.id, { ...q, u: OTHER.id }).v, 'bad')
  assert.equal(JZ.checkLink(job.id, q, { tenant: 'another-company' }).v, 'bad')
  assert.equal(JZ.checkLink(crypto.randomUUID(), q).v, 'bad')
  assert.equal(JZ.checkLink(job.id, q, { now: Date.now() + 16 * 60_000 }).v, 'expired')
  // its time passed and it was swept: the address is gone, not wrong
  JZ.sweepJobs(Date.now() + 16 * 60_000)
  assert.equal(JZ.checkLink(job.id, q).v, 'expired')
  assert.throws(() => JZ.jobView(ME, job.id), (e) => e.status === 404)
})

test('DLF-U-03 권한: 남의 묶음 상태 404 · 열 수 있는 카드 없음 404 · 고른 것 없음 400 · id 수 413', async () => {
  const { job } = await JZ.startJob(ME, { ids: IDS(1) }, { deps: fake({ 'a.md': 'x' }) })
  await settled(ME, job.id)
  assert.throws(() => JZ.jobView(OTHER, job.id), (e) => e.status === 404)
  const none = { ...fake({ 'a.md': 'x' }), check: async () => new Map() }
  await assert.rejects(JZ.startJob(OTHER, { ids: IDS(2) }, { deps: none }), (e) => e.status === 404 && e.why === 'none')
  await assert.rejects(JZ.startJob(OTHER, { ids: ['../x', 3] }, { deps: fake({}) }), (e) => e.status === 400)
  process.env.PRO_KEPT_ZIP_MAX_FILES = '2'
  try { await assert.rejects(JZ.startJob(OTHER, { ids: IDS(3) }, { deps: fake({}) }), (e) => e.status === 413 && e.why === 'too-big') } finally { delete process.env.PRO_KEPT_ZIP_MAX_FILES }
  assert.equal(JZ.jobsNow().filter((j) => j.user === OTHER.id).length, 0)
})

test('DLF-U-04 읽기 실패: 다시 읽어 담고, 끝까지 못 읽은 파일은 빼고 이름을 알린다 · 반만 읽힌 파일은 없다', async () => {
  const files = { 'a.md': 'aaaaaaaa', '영상/demo.webm': 'W'.repeat(4096), '지난주 메모.md': '# 메모\n' }
  const d = fake(files, { fails: { '영상/demo.webm': 'once', '지난주 메모.md': 'always' }, skippedNames: ['이미 지운 파일.md'] })
  const { job } = await JZ.startJob(ME, { ids: IDS(4) }, { deps: d })
  const v = await settled(ME, job.id)
  assert.equal(v.state, 'ready')
  assert.equal(v.count, 2)
  assert.equal(v.skipped, 2)
  assert.deepEqual(v.skippedNames.sort(), ['이미 지운 파일.md', '지난주 메모.md'].sort())
  assert.equal(d.tries['영상/demo.webm'], 2)
  assert.equal(d.tries['지난주 메모.md'], JZ.TRIES)
  const { out } = await unzip(jobOf(job.id).file)
  assert.deepEqual(Object.keys(out).sort(), ['a.md', '영상/demo.webm'])
  assert.equal(out['영상/demo.webm'], files['영상/demo.webm'])
  // nothing could be read: it fails, saying so — its folder gone
  const { job: j2 } = await JZ.startJob(OTHER, { ids: IDS(1) }, { deps: fake({ 'b.md': 'bbbb' }, { fails: { 'b.md': 'always' } }) })
  const v2 = await settled(OTHER, j2.id)
  assert.equal(v2.state, 'failed')
  assert.equal(v2.why, 'none')
  assert.equal(jobOf(j2.id).dir, null)
})

test('DLF-U-05 한도: 파일 하나 · 전체가 넘으면 too-big(어느 파일 · 한도), 임시 자리의 절반이 더 작으면 그 값', async () => {
  process.env.PRO_ARTIFACTS_ZIP_MAX_MB = '1'
  const big = await JZ.startJob(ME, { ids: IDS(2) }, { deps: fake({ 'a.md': 'x', '현장 영상.mp4': Buffer.alloc(2 * MB) }) })
  const v = await settled(ME, big.job.id)
  assert.equal(v.state, 'failed')
  assert.equal(v.why, 'too-big')
  assert.match(v.error, /「현장 영상\.mp4」 파일의 크기가 2\.0 MB로, 한 번에 내려받을 수 있는 한도\(1 MB\)/)
  const all = await JZ.startJob(OTHER, { ids: IDS(2) }, { deps: fake({ 'a.bin': Buffer.alloc(700 * 1024), 'b.bin': Buffer.alloc(700 * 1024) }) })
  const v2 = await settled(OTHER, all.job.id)
  assert.equal(v2.why, 'too-big')
  assert.match(v2.error, /전체 크기가 1\.4 MB로, 한 번에 내려받을 수 있는 한도\(1 MB\)/)
  // the space's half is smaller than one zip may be: that is the limit said
  process.env.PRO_ARTIFACTS_ZIP_MAX_MB = '100'
  process.env.PRO_ARTIFACTS_ZIP_SPACE_MB = '2'
  const half = await JZ.startJob(THIRD, { ids: IDS(1) }, { deps: fake({ 'v.mp4': Buffer.alloc(Math.floor(1.5 * MB)) }) })
  const v3 = await settled(THIRD, half.job.id)
  assert.equal(v3.why, 'too-big')
  assert.match(v3.error, /한도\(1 MB\)/)
  assert.equal(JZ.spaceUsed(), 0)
  assert.equal(SE.zipsGoing(), 0)
})

test('DLF-U-06 여러 요청: mine · 같은 묶음 · 줄(queued → 이어서) · 줄 가득 busy · 10분 기다리면 busy', async () => {
  // (this file runs with PRO_KEPT_ZIPS_AT_ONCE=1: one made at a time)
  const ids = IDS(2)
  const first = await JZ.startJob(ME, { ids, name: '가' }, { deps: fake({ 'a.md': 'a', 'b.md': 'b' }, { slow: 150 }) })
  // the same one again: that job (a page opened again follows it); another: 409 mine
  const same = await JZ.startJob(ME, { ids, name: '가' }, { deps: fake({}) })
  assert.equal(same.again, true)
  assert.equal(same.job.id, first.job.id)
  await assert.rejects(JZ.startJob(ME, { ids: IDS(1), name: '나' }, { deps: fake({}) }), (e) => e.status === 409 && e.why === 'mine')
  // another person while the place is taken: queued, then made
  await until(() => jobOf(first.job.id).state === 'collecting')
  const second = await JZ.startJob(OTHER, { ids: IDS(1) }, { deps: fake({ 'c.md': 'c' }) })
  await until(() => JZ.jobView(OTHER, second.job.id).state === 'queued')
  assert.equal(JZ.jobView(OTHER, second.job.id).position, 1)
  assert.equal((await settled(ME, first.job.id)).state, 'ready')
  assert.equal((await settled(OTHER, second.job.id)).state, 'ready')
  // the queue full: 409 busy
  process.env.PRO_ARTIFACTS_ZIP_QUEUE = '1'
  const holder = await JZ.startJob(THIRD, { ids: IDS(1) }, { deps: fake({ 'd.md': 'd' }, { slow: 300 }) })
  await until(() => jobOf(holder.job.id).state === 'collecting')
  const waiting = await JZ.startJob({ id: crypto.randomUUID() }, { ids: IDS(1) }, { deps: fake({ 'e.md': 'e' }) })
  await until(() => jobOf(waiting.job.id).state === 'queued')
  await assert.rejects(JZ.startJob({ id: crypto.randomUUID() }, { ids: IDS(1) }, { deps: fake({ 'f.md': 'f' }) }), (e) => e.status === 409 && e.why === 'busy')
  // waited ten minutes without its turn: it fails, saying the server was busy
  JZ.sweepJobs(Date.now() + JZ.QUEUE_WAIT_MS + 1000)
  assert.equal(jobOf(waiting.job.id).state, 'failed')
  assert.equal(jobOf(waiting.job.id).why, 'busy')
  await until(() => jobOf(holder.job.id).state === 'ready')
})

test('DLF-U-07 임시 자리: 둘이 함께 들어가지 않으면 뒤 묶음은 앞 묶음이 다 만들어질 때까지 기다린다', async () => {
  process.env.PRO_KEPT_ZIPS_AT_ONCE = '2'
  process.env.PRO_ARTIFACTS_ZIP_SPACE_MB = '3'
  // (a zip stays 5 minutes here: its time passes before the queue's ten)
  process.env.PRO_ARTIFACTS_ZIP_KEEP_MINUTES = '5'
  try {
    // each puts in 0.7 MB and holds twice (1.4 MB) while it is made: two do not fit in 3 MB with a ready one of 0.7 MB … one at a time
    const a = await JZ.startJob(ME, { ids: IDS(1) }, { deps: fake({ 'a.bin': crypto.randomBytes(700 * 1024) }, { slow: 200 }) })
    await until(() => jobOf(a.job.id).state === 'collecting')
    const b = await JZ.startJob(OTHER, { ids: IDS(1) }, { deps: fake({ 'b.bin': crypto.randomBytes(1400 * 1024) }) })
    await until(() => jobOf(b.job.id).state === 'queued')
    // (a's 1.4 MB held + b's 2.8 MB > 3 MB: b waits though a place is free)
    assert.equal(SE.zipsGoing(), 1)
    await settled(ME, a.job.id)
    // a ready holds its zip (≈ 0.7 MB): 0.7 + 2.8 > 3 — b still waits until a's zip goes
    assert.equal(jobOf(b.job.id).state, 'queued')
    JZ.sweepJobs(Date.now() + 6 * 60_000)
    assert.equal((await settled(OTHER, b.job.id)).state, 'ready')
  } finally { process.env.PRO_KEPT_ZIPS_AT_ONCE = '1' }
})

test('DLF-U-08 정리: 실패하면 바로 · 남는 시간 뒤 · 보내는 중이면 끝난 뒤 · 새 묶음을 만들면 예전 zip 을 지운다', async () => {
  const ours = () => new Set(fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith(JZ.PREFIX)).map((n) => path.join(os.tmpdir(), n)))
  const before = ours()
  const a = await JZ.startJob(ME, { ids: IDS(1) }, { deps: fake({ 'a.md': 'aaaa' }) })
  await settled(ME, a.job.id)
  const ja = jobOf(a.job.id)
  const dir = ja.dir
  assert.ok(fs.existsSync(ja.file))
  // being sent when its time passes: kept until that is over
  const f = JZ.takeFile(ja)
  assert.equal(JZ.sweepJobs(Date.now() + 16 * 60_000), 0)
  assert.ok(fs.existsSync(ja.file))
  ja.until = Date.now() - 1
  f.done()
  await until(() => !fs.existsSync(dir))
  assert.equal(jobOf(a.job.id), undefined)
  assert.equal(JZ.spaceUsed(), 0)
  // a new one of the same person: the zip made before goes (its address gone)
  const b = await JZ.startJob(ME, { ids: IDS(1), name: 'b' }, { deps: fake({ 'b.md': 'bbbb' }) })
  const vb = await settled(ME, b.job.id)
  const qb = Object.fromEntries(new URL(`http://x${vb.url}`).searchParams)
  const bdir = jobOf(b.job.id).dir
  const c = await JZ.startJob(ME, { ids: IDS(1), name: 'c' }, { deps: fake({ 'c.md': 'cccc' }) })
  await until(() => !fs.existsSync(bdir))
  assert.equal(JZ.checkLink(b.job.id, qb).v, 'expired')
  await settled(ME, c.job.id)
  // a failed one: its folder at once
  process.env.PRO_ARTIFACTS_ZIP_MAX_MB = '1'
  const d = await JZ.startJob(OTHER, { ids: IDS(1) }, { deps: fake({ 'x.bin': Buffer.alloc(2 * MB) }) })
  assert.equal((await settled(OTHER, d.job.id)).state, 'failed')
  assert.equal(jobOf(d.job.id).dir, null)
  // and the record of the failure goes once its time has passed
  JZ.sweepJobs(Date.now() + 16 * 60_000)
  assert.equal(jobOf(d.job.id), undefined)
  // (that sweep took c's zip too — its time had passed: no folder these jobs made is left in the temporary folder)
  assert.equal(jobOf(c.job.id), undefined)
  await until(() => [...ours()].filter((p) => !before.has(p)).length === 0)
})

// ---------- with the local Supabase: real storage objects, over HTTP ----------
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1 from pro_project_members limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [], keys: [] }
async function person(name, role) {
  const id = crypto.randomUUID()
  const email = `pro-dlf-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `dlf-${role}-${stamp}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
  made.users.push(id)
  return { id, email, name }
}
after(async () => {
  if (!db) return pool.end().catch(() => {})
  const { admin } = await import('../lib/supa.js')
  if (made.keys.length) await admin.storage.from('files').remove(made.keys).catch(() => {})
  for (const id of made.threads) await q('delete from pro_threads where id=$1', [id]).catch(() => {})
  for (const id of made.users) {
    await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await pool.end().catch(() => {})
})

test('DLF-I-01 HTTP: 일 → 상태 → 서명 주소로 받기(로그인 없이) · Range · 바꾼 서명 403 · 남의 상태 404 · 사라진 카드 · 만료 410', { skip: !db && 'no local database' }, async () => {
  const express = (await import('express')).default
  const { artifactRoutes } = await import('../routes/artifacts.js')
  const { admin } = await import('../lib/supa.js')
  const GARAM = await person('윤가람', 'owner')
  const TAEO = await person('문태오', 'other')
  // (the sign-in stands in: a header names the person)
  const people = { [GARAM.id]: GARAM, [TAEO.id]: TAEO }
  const auth = (req, res, next) => { const u = people[req.headers['x-test-user']]; if (!u) return res.status(401).end(); req.user = u; next() }
  const app = express()
  app.use(express.json())
  app.use('/api', artifactRoutes(auth))
  const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  const base = `http://127.0.0.1:${srv.address().port}/api`
  try {
    const [t] = await q('insert into pro_threads(user_id,kind,title) values ($1,$2,$3) returning *', [GARAM.id, 'chat', '채팅'])
    made.threads.push(t.id)
    const card = async (content) => (await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [t.id, content]))[0].id
    const put = async (key, data) => { const { error } = await admin.storage.from('files').upload(key, data, { upsert: true, contentType: 'application/octet-stream' }); assert.equal(error, null); made.keys.push(key); return `${config.supabaseUrl}/storage/v1/object/public/files/${key}` }
    const video = crypto.randomBytes(3 * MB)
    const k = `e2e-dlf-${stamp}`
    const ids = [
      await card({ name: 'demo.mp4', url: await put(`${k}/v.mp4`, video) }),
      await card({ name: '견적서.md', url: await put(`${k}/q.md`, Buffer.from('# 견적서\n')), path: '/workspace/.bpmn/r1/납품/견적서.md' }),
      await card({ name: '지난주 메모.md', url: `${config.supabaseUrl}/storage/v1/object/public/files/${k}/none.md` }),
    ]
    const call = (who, p, init = {}) => fetch(`${base}${p}`, { ...init, headers: { 'Content-Type': 'application/json', ...(who ? { 'x-test-user': who.id } : {}), ...(init.headers || {}) } })
    const r = await call(GARAM, '/artifacts/zip/jobs', { method: 'POST', body: JSON.stringify({ ids, name: '채팅 산출물' }) })
    assert.equal(r.status, 202)
    const job = await r.json()
    // another person: not theirs to see; nothing of it theirs to make
    assert.equal((await call(TAEO, `/artifacts/zip/jobs/${job.id}`)).status, 404)
    assert.equal((await call(TAEO, '/artifacts/zip/jobs', { method: 'POST', body: JSON.stringify({ ids }) })).status, 404)
    let v
    for (let i = 0; i < 200; i++) { v = await (await call(GARAM, `/artifacts/zip/jobs/${job.id}`)).json(); if (['ready', 'failed'].includes(v.state)) break; await new Promise((ok) => setTimeout(ok, 50)) }
    assert.equal(v.state, 'ready')
    assert.equal(v.count, 2)
    assert.equal(v.skipped, 1)
    assert.deepEqual(v.skippedNames, ['지난주 메모.md'])
    // the signed address: no sign-in — the whole zip, then a part of it
    const whole = await fetch(`${base}${v.url}`)
    assert.equal(whole.status, 200)
    assert.equal(whole.headers.get('content-type'), 'application/zip')
    assert.equal(whole.headers.get('accept-ranges'), 'bytes')
    assert.match(whole.headers.get('content-disposition'), /filename\*=UTF-8''%EC%B1%84%ED%8C%85/)
    const buf = Buffer.from(await whole.arrayBuffer())
    assert.equal(buf.length, v.size)
    const z = await JSZip.loadAsync(buf)
    assert.equal(Buffer.compare(await z.files['demo.mp4'].async('nodebuffer'), video), 0)
    assert.equal(await z.files['납품/견적서.md'].async('string'), '# 견적서\n')
    const part = await fetch(`${base}${v.url}`, { headers: { Range: 'bytes=100-199' } })
    assert.equal(part.status, 206)
    assert.equal(part.headers.get('content-range'), `bytes 100-199/${v.size}`)
    assert.equal(Buffer.compare(Buffer.from(await part.arrayBuffer()), buf.subarray(100, 200)), 0)
    assert.equal((await fetch(`${base}${v.url}`, { headers: { Range: `bytes=${v.size + 10}-` } })).status, 416)
    const u = new URL(`http://x${v.url}`)
    u.searchParams.set('sig', `${u.searchParams.get('sig').startsWith('A') ? 'B' : 'A'}${u.searchParams.get('sig').slice(1)}`)
    assert.equal((await fetch(`${base}${u.pathname}${u.search}`)).status, 403)
    // its time passed (swept as the server does): 410, and its file is gone
    const file = jobOf(job.id).file
    JZ.sweepJobs(Date.now() + 16 * 60_000)
    const gone = await fetch(`${base}${v.url}`)
    assert.equal(gone.status, 410)
    assert.equal((await gone.json()).why, 'expired')
    await until(() => !fs.existsSync(file))
  } finally { await new Promise((ok) => srv.close(ok)) }
})

// 프로젝트 산출물 구글 드라이브 동기화 · 아카이브 · 되살리기 (server/lib/driveSync.js · driveSyncWorker.js — spec openspec/changes/
// artifacts-drive-sync specs/project-drive-sync). 로컬 Supabase · 진짜 git · 가짜 구글(test/fixtures/fake-google.mjs 의 드라이브 대역 —
// 진짜 구글에는 아무것도 보내지 않는다). 사람은 지어낸 것이다(한서윤 — 주인, 문태오 — 함께하는 사람, 윤하람 — 바깥 팀원).
//   DS-I-01 주인만 켠다 · 켜면 드라이브 폴더와 첫 맞추기        DS-I-02 연결 · 범위가 없다        DS-I-03 전용 폴더가 아닌 프로젝트
//   DS-I-05 바뀌지 않았으면 Google 을 부르지 않음 · 바뀐 파일만 · 두 번 눌러도 한 번
//   DS-U-02 드라이브에서 고친 파일은 덮지 않고 「서버 판으로 덮기」만       DS-I-04 드라이브 폴더가 지워짐
//   DS-I-06 토큰은 어디에도 없다        DS-I-07 연결이 끊기거나 계정이 바뀜        DS-I-26 Drive 올리기 연결만 거두어짐        DS-I-08 한 차례 상한 · 임대를 쥔 서버 · 이어 하기
//   DS-I-09 회사 상한과 줄        DS-I-18 개인 계정이면 아카이브 없음
//   DS-I-27 한 차례가 끝나면 상태에 그 결과(last · onDrive) — 올린 수 · 상한에 걸린 차례 이어 더하기 · 바뀐 것 없음 · 멈춤(change drive-sync-done-feedback)
//   DS-I-12 대조가 맞지 않으면 아카이브하지 않음(알림 한 번)        DS-I-20 대조하는 사이에 새 파일 → 미룸
//   아카이브 → DS-I-14 열기 권한 · 목록 밖 경로 404        DS-I-22 영구 삭제 직전 대조 · DS-I-13 유예 뒤 영구 삭제(지워진 파일 카드 사본은 남김)
//   DS-I-15 되살리기(유예 안 — 이력 위 · 드라이브 편집 · 사람이 넣은 구글 문서 → docx)        DS-I-19 되살린 뒤 드라이브에서 온 파일 맞추기
//   DS-I-16 · DS-I-21 말 · 예약 전에 되살리기, 실패하면 턴 없이 까닭과 「다시 시도」        DS-I-17 끄기 · 아카이브 중 끄기 409 · 휴지통 동안 멈춤
// Run: NODE_PATH=… node --test --test-concurrency=1 --test-timeout=300000 test/driveSync.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { startFakeGoogle } from './fixtures/fake-google.mjs'

const ROOT = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-drivesync-')))
const TENANT = 'drive-sync-test'
const fg = await startFakeGoogle({ clients: {} })
Object.assign(process.env, fg.env)
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_DRIVE_SYNC_TICK_SEC = '0'
for (const k of ['PRO_DRIVE_SYNC', 'PRO_DRIVE_SYNC_EVERY_MIN', 'PRO_DRIVE_SYNC_FILES_PER_RUN', 'PRO_DRIVE_SYNC_COMPANY_PARALLEL', 'PRO_DRIVE_ARCHIVE_GRACE_DAYS']) delete process.env[k]

const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_drive_syncs limit 1').then(() => true).catch(() => false)
const DS = await import('../lib/driveSync.js')
const W = await import('../lib/driveSyncWorker.js')
const S = await import('../lib/folders/service.js')
const G = await import('../lib/folders/git.js')
const PF = await import('../lib/folders/projectFolder.js')
const GO = await import('../lib/google.js')

// (the company itself: users and team rows belong to one)
const hadTenant = db && (await q('select 1 from tenants where id=$1', [TENANT]).catch(() => [])).length > 0
if (db && !hadTenant) await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT]).catch((e) => console.warn('tenant row', e.message))
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [] }
const notices = []
const tokens = new Map() // user id → the token their vault would give (from the fake Google)
const logs = []
const origWarn = console.warn, origLog = console.log
console.log = (...a) => { logs.push(a.join(' ')); origLog(...a) }
console.warn = (...a) => { logs.push(a.join(' ')); origWarn(...a) }
// (writing and reading are two connections since change drive-sync-consent-scope: the 「Drive 에 올리기 허용」 one writes, the main one reads
// and says which account is connected — here the same fake token, and writeLost: an upload connection Google took back)
const writeLost = new Set()
DS.deps.readToken = async (id) => { const t = tokens.get(String(id)); if (!t) throw Object.assign(new Error('google not connected'), { code: 'google_not_connected' }); return t }
DS.deps.token = async (id) => {
  if (writeLost.has(String(id))) throw Object.assign(new Error('Drive 에 올리기 허용이 거두어졌어요. 「Drive 에 올리기 허용」을 다시 눌러 주세요.'), { code: 'drive_upload_scope' })
  return DS.deps.readToken(id)
}
DS.deps.grant = async (id) => ({ connected: tokens.has(String(id)), upload: !fg.drive.noUpload.has(emailOf(id)), email: emailOf(id) })
DS.deps.notify = async (userId, n) => { notices.push({ userId, ...n }) }
DS.deps.busy = async () => ({ busy: false, task: false })
const emails = new Map()
const emailOf = (id) => emails.get(String(id)) || ''

after(async () => {
  if (db) {
    for (const t of made.threads) {
      for (const f of await q(`select * from pro_folders where settings->>'project' = $1 or tenant_id=$2`, [String(t), TENANT]).catch(() => [])) {
        await q('delete from pro_folders where id=$1', [f.id]).catch(() => {})
      }
      await q('delete from pro_threads where id=$1', [t]).catch(() => {})
    }
    await q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
    for (const id of made.users) {
      await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
      await q('delete from users where id=$1', [id]).catch(() => {})
    }
    await q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
    if (!hadTenant) await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    const keys = (await q(`select name from storage.objects where bucket_id='lite-private' and starts_with(name, $1)`, [`drive/${TENANT}/`]).catch(() => [])).map((r) => r.name)
    if (keys.length) await admin.storage.from('lite-private').remove(keys).catch(() => {})
  }
  await pool.end()
  await fg.close()
  await fs.rm(ROOT, { recursive: true, force: true })
  console.log = origLog; console.warn = origWarn
})

async function person(name, role, { hd = 'gana.example' } = {}) {
  const id = crypto.randomUUID()
  const email = `pro-rt-drive-sync-${role}-${stamp}@gana.example`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `ds-${role}-${stamp}`, TENANT])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  made.users.push(id)
  emails.set(id, email)
  if (hd) fg.hd[email] = hd
  return { id, email, name }
}
let SEO, TAEO, HARAM, SOLO
async function people() {
  if (SEO) return
  SEO = await person('한서윤', 'owner'); TAEO = await person('문태오', 'lead'); HARAM = await person('윤하람', 'haram')
  SOLO = await person('백서진', 'solo', { hd: null })
  for (const u of [SEO, TAEO, SOLO]) tokens.set(u.id, fg.tokenFor(u.email))
}
async function project(owner, title, { members = [], files = {} } = {}) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [owner.id, title])
  made.threads.push(t.id)
  for (const m of members) await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [t.id, m.id, owner.id, TENANT])
  const f = await PF.createFor(owner, t)
  if (Object.keys(files).length) await put(f, owner, files)
  return { t, f: await S.folderById(f.id) }
}
const put = (f, who, files) => S.uploadMany(f, who, Object.entries(files).map(([p, b]) => ({ path: p, buf: Buffer.from(b) })), { label: 'test', session: `t-${crypto.randomBytes(3).toString('hex')}` })
const rowOf = (t) => DS.rowOf(t.id)
// one pass of the worker for one project, now (as its beat would)
async function pass(t) {
  // (the other projects of these tests wait: the company's cap is one at a time)
  await q(`update pro_drive_syncs set requested_at=null, archive_requested_at=null, restore_requested_at=null, due_at=now() + interval '1 day'
           where tenant_id=$1 and thread_id<>$2`, [TENANT, t.id])
  await q('update pro_drive_syncs set requested_at=coalesce(requested_at, now()) where thread_id=$1', [t.id])
  const rows = await W.claim(5)
  const mine = rows.filter((r) => r.thread_id === t.id)
  for (const r of rows.filter((x) => x.thread_id !== t.id)) await DS.release(r.thread_id, r.lease_owner)
  assert.equal(mine.length, 1, 'the row is claimed')
  return W.work(mine[0])
}
const driveTree = async (t) => fg.drive.tree((await rowOf(t)).drive_folder_id)
const userOf = (u) => ({ id: u.id, email: u.email, name: u.name })

test('DS-I-01 · DS-I-02 · DS-I-03 · DS-I-18 켜기: 주인만, 연결 · 범위 · 전용 폴더 · 회사 계정', { skip: !db && 'no database' }, async () => {
  await people()
  const { t } = await project(SEO, '가람 제안', { members: [TAEO], files: { '제안서/목차.md': '# 목차\n', '견적.csv': 'a,b\n1,2\n' } })
  const before = fg.drive.files.size
  await assert.rejects(DS.turnOn(userOf(TAEO), t.id), (e) => e.status === 403 && e.code === 'owner_only')
  await assert.rejects(DS.status(userOf(HARAM), t.id), (e) => e.status === 404)
  await assert.rejects(DS.turnOn(userOf(HARAM), t.id), (e) => e.status === 404)
  // no upload scope, not connected: nothing sent to Google
  fg.drive.noUpload.add(SEO.email)
  await assert.rejects(DS.turnOn(userOf(SEO), t.id), (e) => e.status === 409 && e.code === 'drive_upload_scope')
  fg.drive.noUpload.delete(SEO.email)
  await assert.rejects(DS.turnOn(userOf(HARAM.id ? { ...HARAM } : HARAM), t.id), (e) => e.status === 404)
  const { t: other } = await project(TAEO, '태오 메모')
  const tok = tokens.get(TAEO.id); tokens.delete(TAEO.id)
  await assert.rejects(DS.turnOn(userOf(TAEO), other.id), (e) => e.code === 'google_not_connected')
  tokens.set(TAEO.id, tok)
  assert.equal(fg.drive.files.size, before, '드라이브에는 아무것도 없다')
  // a project working in a shared folder: 409 not_own_folder
  const shared = await S.createFolder(userOf(SEO), { name: `영업 자료 ${stamp}` })
  const [ts] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','공유 폴더 프로젝트') returning *`, [SEO.id]); made.threads.push(ts.id)
  await q(`insert into pro_thread_folders (thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project')`, [ts.id, SEO.id, shared.id])
  await assert.rejects(DS.turnOn(userOf(SEO), ts.id), (e) => e.status === 409 && e.code === 'not_own_folder' && /영업 자료/.test(e.message))
  // on: the Drive folder, the first pass
  const v = await DS.turnOn(userOf(SEO), t.id, { archive: true })
  assert.equal(v.on, true); assert.equal(v.mine, true); assert.equal(v.account, SEO.email); assert.equal(v.archive.ok, true)
  assert.equal(v.folder.name, 'Process GPT Lite · 가람 제안')
  assert.match(v.folder.link, /drive\.google\.com\/drive\/folders\//)
  const out = await pass(t)
  assert.equal(out.done, true)
  assert.deepEqual(Object.keys(await driveTree(t)).sort(), ['견적.csv', '제안서/목차.md'])
  assert.equal((await driveTree(t))['제안서/목차.md'].bytes.toString(), '# 목차\n')
  const mv = await DS.status(userOf(TAEO), t.id)
  assert.equal(mv.mine, false); assert.equal(mv.account, null, '함께하는 사람에게는 계정 주소가 없다'); assert.equal(mv.folder.link, null)
  assert.equal(mv.registrant.name, '한서윤'); assert.equal(mv.ahead, 0)
  // a personal account: sync, never archive (DS-I-18)
  const { t: p } = await project(SOLO, '개인 프로젝트', { files: { 'a.md': 'a' } })
  const sv = await DS.turnOn(userOf(SOLO), p.id, { archive: true })
  assert.equal(sv.archive.ok, false); assert.equal(sv.personal, true)
  await assert.rejects(DS.setArchive(userOf(SOLO), p.id, true), (e) => e.code === 'personal_account')
  await assert.rejects(DS.requestArchive(userOf(SOLO), p.id), (e) => e.code === 'personal_account')
  await DS.turnOff(userOf(SOLO), p.id)
})

test('DS-I-05 · DS-U-02 · DS-I-04 · DS-I-06 · DS-I-07 맞추기: 바뀐 것만, 드라이브 편집 보호, 멈춘 까닭, 토큰 없음', { skip: !db && 'no database' }, async () => {
  await people()
  const { t, f } = await project(SEO, '맞추기', { members: [TAEO], files: { 'a.md': 'one', 'b.csv': 'two', 'c.txt': 'three' } })
  await DS.turnOn(userOf(SEO), t.id)
  await pass(t)
  // nothing changed: Google is not asked
  const n0 = fg.drive.log.length
  assert.equal((await pass(t)).skipped, 'same')
  assert.equal(fg.drive.log.length, n0, 'Google 에 아무것도 묻지 않았다')
  // one file changed, one deleted, one new: only those
  await put(f, SEO, { 'a.md': 'one!', '그림/d.png': 'png' })
  const cur = await S.folderById(f.id)
  await G.git(cur.repo_path, ['rm', '-q', '--cached', 'c.txt']).catch(() => {})
  await G.git(cur.repo_path, ['commit', '-q', '-m', 'rm c', '--author', 'x <x@x>'], { env: { GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: 'x@x' } }).catch(() => {})
  const ahead = await DS.status(userOf(TAEO), t.id)
  assert.ok(ahead.ahead >= 2, `앞선 파일 ${ahead.ahead}`)
  const cId = (await driveTree(t))['c.txt'].id
  const out = await pass(t)
  assert.equal(out.updated, 1); assert.equal(out.created, 1)
  const tree = await driveTree(t)
  assert.equal(tree['a.md'].bytes.toString(), 'one!')
  assert.equal(tree['그림/d.png'].bytes.toString(), 'png')
  assert.equal(fg.drive.files.get(cId).trashed, true, 'c.txt 는 드라이브 휴지통으로(영구 삭제 아님)')
  // two presses at once: one pass
  const [x1, x2] = await Promise.all([DS.requestNow(userOf(TAEO), t.id), DS.requestNow(userOf(SEO), t.id)])
  assert.equal(x1.phase === 'idle', false); assert.equal(x2.phase === 'idle', false)
  const claimed = await W.claim(5)
  assert.equal(claimed.filter((r) => r.thread_id === t.id).length, 1)
  for (const r of claimed) { await DS.release(r.thread_id, r.lease_owner) }
  await q('update pro_drive_syncs set requested_at=null where thread_id=$1', [t.id])
  // edited on Drive by a person: not overwritten; 「서버 판으로 덮기」 overwrites
  fg.drive.edit(tree['a.md'].id, 'edited on drive')
  await put(f, SEO, { 'a.md': 'server v2' })
  await pass(t)
  assert.equal((await driveTree(t))['a.md'].bytes.toString(), 'edited on drive')
  const st = await DS.status(userOf(SEO), t.id)
  assert.deepEqual(st.driveChanged, ['a.md'])
  await assert.rejects(DS.overwrite(userOf(TAEO), t.id), (e) => e.code === 'owner_only')
  await DS.overwrite(userOf(SEO), t.id)
  await pass(t)
  assert.equal((await driveTree(t))['a.md'].bytes.toString(), 'server v2')
  assert.deepEqual((await DS.status(userOf(SEO), t.id)).driveChanged, [])
  // the connection expired: stopped, said to each in their own words
  const tok = tokens.get(SEO.id); tokens.delete(SEO.id)
  await put(f, SEO, { 'e.md': 'e' })
  assert.equal((await pass(t)).stopped, 'google_not_connected')
  assert.match((await DS.status(userOf(SEO), t.id)).stop.message, /Google 을 연결해 주세요/)
  assert.equal((await DS.status(userOf(TAEO), t.id)).stop.message, '한서윤의 Google 연결 문제로 동기화가 멈췄어요.')
  tokens.set(SEO.id, tok)
  // connected again with another account: stopped until the owner chooses
  const otherEmail = `other-${stamp}@gana.example`
  tokens.set(SEO.id, fg.tokenFor(otherEmail))
  assert.equal((await pass(t)).stopped, 'other_account')
  const so = await DS.status(userOf(SEO), t.id)
  assert.equal(so.state, 'stopped'); assert.deepEqual(so.stop.accounts, { started: SEO.email, now: otherEmail })
  assert.equal((await DS.status(userOf(TAEO), t.id)).stop.accounts, undefined)
  tokens.set(SEO.id, tok)
  await DS.requestNow(userOf(SEO), t.id)
  assert.equal((await pass(t)).done, true)
  // DS-I-26 only the upload connection taken back at Google (its refresh refused): stopped as drive_upload_scope — the owner's fix is
  // 「Drive 에 올리기 허용」, not 「Google 연결」; the others see whose connection it is
  writeLost.add(SEO.id)
  await put(f, SEO, { 'g.md': 'g' })
  assert.equal((await pass(t)).stopped, 'drive_upload_scope')
  const su = await DS.status(userOf(SEO), t.id)
  assert.equal(su.stop.code, 'drive_upload_scope')
  assert.match(su.stop.message, /Drive 에 올리기 허용/)
  assert.equal((await DS.status(userOf(TAEO), t.id)).stop.message, '한서윤의 Google 연결 문제로 동기화가 멈췄어요.')
  await assert.rejects(DS.restart(userOf(SEO), t.id), (e) => e.status === 409 && e.code === 'drive_upload_scope')
  writeLost.delete(SEO.id)
  await DS.requestNow(userOf(SEO), t.id)
  assert.equal((await pass(t)).done, true)
  assert.ok((await driveTree(t))['g.md'])
  // the Drive folder put in the trash by a person: stopped, never made again
  fg.drive.trash((await rowOf(t)).drive_folder_id)
  await put(f, SEO, { 'f.md': 'f' })
  const foldersBefore = [...fg.drive.files.values()].filter((x) => x.name === 'Process GPT Lite · 맞추기').length
  assert.equal((await pass(t)).stopped, 'drive_folder_gone')
  assert.equal([...fg.drive.files.values()].filter((x) => x.name === 'Process GPT Lite · 맞추기').length, foldersBefore)
  const sv = await DS.status(userOf(SEO), t.id)
  assert.equal(sv.can.restart, true)
  await DS.restart(userOf(SEO), t.id)
  assert.equal((await pass(t)).done, true)
  assert.ok((await driveTree(t))['f.md'])
  // DS-I-06: the tokens are nowhere
  const all = [...tokens.values()]
  const rows = JSON.stringify(await q('select * from pro_drive_syncs where tenant_id=$1', [TENANT])) + JSON.stringify(await q('select f.* from pro_drive_sync_files f join pro_drive_syncs s using (thread_id) where s.tenant_id=$1', [TENANT]))
  const answers = JSON.stringify([await DS.status(userOf(SEO), t.id), await DS.status(userOf(TAEO), t.id)])
  for (const tk of all) {
    assert.ok(!rows.includes(tk), '행에 토큰 없음'); assert.ok(!answers.includes(tk), '응답에 토큰 없음'); assert.ok(!logs.join('\n').includes(tk), '기록에 토큰 없음')
  }
})

test('DS-I-08 · DS-I-09 한 차례 상한 · 임대 · 회사 상한과 줄', { skip: !db && 'no database' }, async () => {
  await people()
  const files = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`x/${i}.md`, `n${i}`]))
  const { t } = await project(SEO, '상한', { files })
  await DS.turnOn(userOf(SEO), t.id)
  process.env.PRO_DRIVE_SYNC_FILES_PER_RUN = '2'
  try {
    const a = await pass(t)
    assert.equal(a.more, true)
    assert.equal(Object.keys(await driveTree(t)).length, 2)
    // another server holds the lease: not claimed here
    await q(`update pro_drive_syncs set lease_owner='other-server', lease_until=now() + interval '1 minute' where thread_id=$1`, [t.id])
    assert.equal((await W.claim(5)).filter((r) => r.thread_id === t.id).length, 0)
    // its lease ran out (it stopped): taken here, the rest only
    await q(`update pro_drive_syncs set lease_until=now() - interval '1 second' where thread_id=$1`, [t.id])
    await pass(t); await pass(t)
    const tree = await driveTree(t)
    assert.deepEqual(Object.keys(tree).sort(), Object.keys(files).sort())
    assert.equal([...fg.drive.files.values()].filter((x) => x.name === '0.md' && !x.trashed).length, 1, '같은 파일이 둘씩 생기지 않는다')
  } finally { delete process.env.PRO_DRIVE_SYNC_FILES_PER_RUN }
  // the company's cap: one at a time — the second waits, its band says so
  const { t: t2 } = await project(SEO, '줄', { files: { 'q.md': 'q' } })
  await DS.turnOn(userOf(SEO), t2.id)
  await q(`update pro_drive_syncs set lease_owner='other-server', lease_until=now() + interval '1 minute' where thread_id=$1`, [t.id])
  await DS.requestNow(userOf(SEO), t2.id)
  assert.equal((await W.claim(5)).length, 0, '회사 상한 1')
  const qv = await DS.status(userOf(SEO), t2.id)
  assert.equal(qv.phase, 'queued'); assert.equal(qv.queue, 1)
  await q(`update pro_drive_syncs set lease_owner=null, lease_until=null where thread_id=$1`, [t.id])
  assert.equal((await pass(t2)).done, true)
})

test('DS-I-27 한 차례가 끝나면 상태가 그 결과를 말한다 — 올린 수 · 이어 더하기 · 바뀐 것 없음 · 멈춤', { skip: !db && 'no database' }, async () => {
  await people()
  const files = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`r/${i}.md`, `r${i}`]))
  const { t, f } = await project(SEO, '결과', { members: [TAEO], files })
  const on = await DS.turnOn(userOf(SEO), t.id)
  // pressed: a pass is waiting (the screen follows it until the phase is idle again)
  assert.notEqual(on.phase, 'idle'); assert.equal(on.last, null); assert.equal(on.onDrive, 0)
  process.env.PRO_DRIVE_SYNC_FILES_PER_RUN = '3'
  try {
    assert.equal((await pass(t)).more, true)
    const mid = await DS.status(userOf(SEO), t.id)
    assert.notEqual(mid.phase, 'idle', '상한에 걸린 차례 뒤에도 아직 끝나지 않았다')
    assert.equal(mid.last.more, true)
    // the next pass: the run told as one (5 files), the lease's progress laid over — not wiped
    assert.equal((await pass(t)).done, true)
  } finally { delete process.env.PRO_DRIVE_SYNC_FILES_PER_RUN }
  const done = await DS.status(userOf(SEO), t.id)
  assert.equal(done.phase, 'idle')
  assert.deepEqual([done.last.sent, done.last.trashed, done.last.more, done.onDrive], [5, 0, false, 5])
  assert.ok(Date.parse(done.last.at) > Date.now() - 60_000)
  // the person who pressed it may be anyone of the project: the same words, no link (the folder's link is the owner's)
  const member = await DS.status(userOf(TAEO), t.id)
  assert.equal(member.last.sent, 5); assert.equal(member.folder.link, null)
  // 「지금 동기화」 with nothing new: told as such
  await DS.requestNow(userOf(TAEO), t.id)
  assert.equal((await pass(t)).skipped, 'same')
  const same = await DS.status(userOf(SEO), t.id)
  assert.deepEqual([same.phase, same.last.sent, same.last.same, same.onDrive], ['idle', 0, true, 5])
  // one changed, one gone: 1 sent, 1 to Drive's trash
  await put(f, SEO, { 'r/0.md': 'r0!' })
  const cur = await S.folderById(f.id)
  await G.git(cur.repo_path, ['rm', '-q', '--cached', 'r/4.md']).catch(() => {})
  await G.git(cur.repo_path, ['commit', '-q', '-m', 'rm r4', '--author', 'x <x@x>'], { env: { GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: 'x@x' } }).catch(() => {})
  await pass(t)
  const two = await DS.status(userOf(SEO), t.id)
  assert.deepEqual([two.last.sent, two.last.trashed, two.onDrive], [1, 1, 4])
  // a pass that stops: idle with the reason (the screen says it where the button was), the earlier result left as it was
  await put(f, SEO, { 'r/9.md': 'new' })
  writeLost.add(String(SEO.id))
  try {
    assert.ok((await pass(t)).stopped)
    const stop = await DS.status(userOf(SEO), t.id)
    assert.equal(stop.phase, 'idle'); assert.equal(stop.stop.code, 'drive_upload_scope')
    assert.match(stop.stop.message, /Drive 에 올리기 허용/)
  } finally { writeLost.delete(String(SEO.id)) }
  // a run cut short by a stop after a pass that hit the per-pass cap: the next press is told on its own (not added to the stopped one)
  let fin
  await DS.requestNow(userOf(SEO), t.id)
  await put(f, SEO, { 'r/1.md': 'r1!', 'r/2.md': 'r2!' })
  process.env.PRO_DRIVE_SYNC_FILES_PER_RUN = '2'
  try {
    assert.equal((await pass(t)).more, true)
    const firstCut = await DS.status(userOf(SEO), t.id)
    assert.deepEqual([firstCut.last.sent, firstCut.last.more], [2, true])
    writeLost.add(String(SEO.id))
    try { assert.ok((await pass(t)).stopped) } finally { writeLost.delete(String(SEO.id)) }
    const cut = await DS.status(userOf(SEO), t.id)
    assert.equal(cut.last.more, false, '멈춘 차례는 이어지지 않는다')
    await DS.requestNow(userOf(SEO), t.id)
    fin = await pass(t)
  } finally { delete process.env.PRO_DRIVE_SYNC_FILES_PER_RUN }
  const after = await DS.status(userOf(SEO), t.id)
  assert.equal(after.phase, 'idle'); assert.equal(after.stop, null)
  assert.equal(fin.done, true)
  assert.equal(after.last.sent, fin.created + fin.updated, `멈춘 뒤 다시 누른 차례는 그 차례에 올린 것만(멈춘 차례의 2 를 더하지 않음): ${JSON.stringify(after.last)}`)
})

test('아카이브 · 열기 · 영구 삭제 · 되살리기 (DS-I-11 · 12 · 13 · 14 · 15 · 19 · 20 · 22)', { skip: !db && 'no database' }, async () => {
  await people()
  const { t, f } = await project(SEO, '아카이브', { members: [TAEO], files: { '제안서/목차.md': '# 목차', '견적.csv': '1,2', '지울것.md': 'old' } })
  await DS.turnOn(userOf(SEO), t.id)
  await pass(t)
  // a card of the room for 목차.md and one for a file deleted before the archive (its own copy, as before)
  const card = async (rel, url = null) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','file',$2::jsonb) returning *`,
    [t.id, JSON.stringify({ name: path.posix.basename(rel), projectFile: { folder: f.id, slug: f.slug, path: rel, line: 'main' }, ...(url ? { url } : {}) })]))[0]
  const c1 = await card('제안서/목차.md')
  const c2 = await card('지울것.md', 'https://storage.example/old-copy.md')
  const cur = await S.folderById(f.id)
  await G.git(cur.repo_path, ['rm', '-q', '--cached', '지울것.md']).catch(() => {})
  await G.git(cur.repo_path, ['commit', '-q', '-m', 'rm', '--author', 'x <x@x>'], { env: { GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: 'x@x' } }).catch(() => {})
  await pass(t)
  // the notice seven days before (23 → 24 days)
  const day = 86_400_000
  await q(`update pro_drive_syncs set created_at=now() - interval '40 days' where thread_id=$1`, [t.id])
  const facts = { ...(await DS.idleFacts(await rowOf(t), t)) }
  assert.equal(facts.forks, 0)
  // DS-I-12: Drive's copy differs → not archived, said once
  const tree = await driveTree(t)
  fg.drive.edit(tree['견적.csv'].id, '9,9')
  await DS.requestArchive(userOf(SEO), t.id)
  const r1 = await pass(t)
  assert.equal(r1.not, true)
  const n1 = notices.filter((n) => n.title === '아카이브하지 못했어요').length
  assert.equal(n1, 1)
  assert.match((await DS.status(userOf(SEO), t.id)).archive.try.line, /견적\.csv/)
  // (the same reason again: not said again)
  await q(`update pro_drive_syncs set archive_requested_at=now() where thread_id=$1`, [t.id])
  await pass(t)
  assert.equal(notices.filter((n) => n.title === '아카이브하지 못했어요').length, 1)
  await DS.overwrite(userOf(SEO), t.id); await pass(t)
  // DS-I-20: something comes into the room during the check → put off
  const orig = DS.deps.google
  DS.deps.google = async () => {
    const g = await orig()
    return { ...g, driveChildren: async (...a) => { await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text','{"text":"추가"}')`, [t.id]); DS.deps.google = orig; return g.driveChildren(...a) } }
  }
  await DS.requestArchive(userOf(SEO), t.id)
  const r2 = await pass(t)
  DS.deps.google = orig
  assert.equal(r2.code, 'changed', JSON.stringify(r2))
  assert.equal((await rowOf(t)).state, 'on')
  // the archive
  await DS.requestArchive(userOf(SEO), t.id)
  const r3 = await pass(t)
  assert.equal(r3.archived, true, JSON.stringify(r3))
  const ar = await DS.status(userOf(TAEO), t.id)
  assert.equal(ar.state, 'archived')
  await assert.rejects(DS.turnOff(userOf(SEO), t.id), (e) => e.code === 'archived')
  // DS-I-14: opened from Drive — the project's people only, only a synced path
  const FC = await import('../lib/fileCards.js')
  const o = await FC.openFileCard(userOf(TAEO), c1.id)
  assert.match(o.url, /\/storage\/v1\/object\/sign\/lite-private\//)
  assert.equal(o.readOnly, true); assert.equal(o.fromDrive.archived, true)
  const got = await fetch(o.url).then((r) => r.text())
  assert.equal(got, '# 목차')
  await assert.rejects(FC.openFileCard(userOf(HARAM), c1.id), (e) => e.status === 404)
  // (the private copy an opening made: gone with the daily look past its day — here all at once)
  assert.ok(await DS.dropOpened(t.id, { all: true }) >= 1)
  const n2 = fg.drive.log.length
  await assert.rejects(DS.openFile(userOf(TAEO), t.id, '../다른폴더/급여.xlsx'), (e) => e.status === 404)
  assert.equal(fg.drive.log.length, n2, '목록 밖 경로는 드라이브에 묻지 않는다')
  // a card of a file deleted before the archive: its own copy
  const o2 = await FC.openFileCard(userOf(SEO), c2.id)
  assert.equal(o2.url, 'https://storage.example/old-copy.md'); assert.equal(o2.projectGone, true)
  // DS-I-22: the purge's own check — a file deleted on Drive → kept, said once
  await q(`update pro_drive_syncs set purge_at=now() - interval '1 minute' where thread_id=$1`, [t.id])
  fg.drive.trash(tree['견적.csv'].id)
  const p1 = await W.purgeDue()
  assert.equal(p1.purged, 0)
  assert.ok(await S.folderById(f.id), '서버 사본은 그대로')
  const said = notices.filter((n) => n.title === '드라이브 사본이 서버 사본과 달라요').length
  assert.equal(said, 1)
  // DS-I-15: restored within the grace days — on the folder that is there (history kept), Drive's edits and a person's Google doc come in
  fg.drive.files.get(tree['견적.csv'].id).trashed = false
  fg.drive.edit(tree['제안서/목차.md'].id, '# 목차 (드라이브에서 고침)')
  const root = (await rowOf(t)).drive_folder_id
  fg.drive.put({ owner: SEO.email, name: '메모', parent: root, mimeType: 'application/vnd.google-apps.document', exported: 'DOCX BYTES' })
  const commits = Number((await G.git(cur.repo_path, ['rev-list', '--count', 'main'])).trim())
  await assert.rejects(DS.requestRestore(userOf(TAEO), t.id), (e) => e.code === 'owner_only')
  await DS.requestRestore(userOf(SEO), t.id)
  const rs = await pass(t)
  assert.equal(rs.restored, true, JSON.stringify(rs))
  const after1 = await S.folderById(f.id)
  assert.equal(after1.id, f.id, '같은 폴더')
  assert.equal(Number((await G.git(after1.repo_path, ['rev-list', '--count', 'main'])).trim()), commits + 1, '이력 위에 커밋 하나')
  assert.equal((await G.show(after1.repo_path, 'main', '제안서/목차.md')).toString(), '# 목차 (드라이브에서 고침)')
  assert.equal((await G.show(after1.repo_path, 'main', '메모.docx')).toString(), 'DOCX BYTES')
  // DS-I-19: the next pass — the person's Google doc stays, Lite's docx beside it
  const rb = await pass(t)
  assert.equal(rb.done, true)
  const t2 = await driveTree(t)
  assert.ok(t2['메모'] && t2['메모.docx'], '구글 문서 「메모」와 메모.docx 가 함께 있다')
  assert.equal(t2['메모.docx'].byApp, true)
  const st = await DS.status(userOf(SEO), t.id)
  assert.equal(st.state, 'on'); assert.equal(st.fromDrive, 0)
  // archive again, then the purge after the grace days: the server's copy goes
  await DS.requestArchive(userOf(SEO), t.id)
  assert.equal((await pass(t)).archived, true)
  await q(`update pro_drive_syncs set purge_at=now() - interval '1 minute' where thread_id=$1`, [t.id])
  const p2 = await W.purgeDue()
  assert.equal(p2.purged, 1)
  assert.equal(await S.folderById(f.id), null, '전용 폴더가 지워졌다')
  assert.equal(await fs.stat(f.repo_path).then(() => true, () => false), false, '저장소도')
  assert.equal((await FC.openFileCard(userOf(TAEO), c1.id)).fromDrive.archived, true, '카드는 드라이브 사본으로 열린다')
  // DS-I-16: a message after the purge: restored into a new folder first
  const gate = await DS.beforeTurn(userOf(TAEO), t)
  assert.equal(gate, null)
  const own = await DS.ownFolder(t.id)
  assert.ok(own.folder && own.folder.id !== f.id, '새 전용 폴더')
  assert.equal((await G.show(own.folder.repo_path, 'main', '제안서/목차.md')).toString(), '# 목차 (드라이브에서 고침)')
  const msgs = (await q(`select content from pro_messages where thread_id=$1 and kind='chip' order by created_at`, [t.id])).map((m) => m.content)
  assert.ok(msgs.some((c) => c.driveSync?.restoring && /되받는 중/.test(c.text)))
})

test('DS-I-16 · DS-I-21 · DS-I-17 되살리기 실패 · 예약 · 끄기 · 휴지통', { skip: !db && 'no database' }, async () => {
  await people()
  const { t } = await project(SEO, '실패', { members: [TAEO], files: { 'a.md': 'a' } })
  await DS.turnOn(userOf(SEO), t.id)
  await pass(t)
  await DS.requestArchive(userOf(SEO), t.id)
  assert.equal((await pass(t)).archived, true)
  await q(`update pro_drive_syncs set purge_at=now() - interval '1 minute' where thread_id=$1`, [t.id])
  assert.equal((await W.purgeDue()).purged, 1)
  const tok = tokens.get(SEO.id); tokens.delete(SEO.id)
  const g1 = await DS.beforeTurn(userOf(TAEO), t)
  assert.equal(g1.stop, true)
  assert.match(g1.message, /드라이브에서 산출물을 되받지 못해 이 말에 답하지 못했어요/)
  const [s] = await q(`insert into pro_schedules (user_id, thread_id, name, cron, prompt) values ($1,$2,'월말 보고 정리','0 9 1 * *','정리해 줘') returning id`, [SEO.id, t.id]).catch(() => [null])
  if (s) {
    const g2 = await DS.beforeTurn(userOf(SEO), t, { schedule: s.id })
    assert.match(g2.message, /예약 작업 「월말 보고 정리」을 실행하지 못했어요/)
    await q('delete from pro_schedules where id=$1', [s.id])
  }
  const chips = (await q(`select content from pro_messages where thread_id=$1 and kind='chip' order by created_at`, [t.id])).map((m) => m.content)
  assert.ok(chips.some((c) => c.go === 'drive-restore' && c.driveSync?.restoreFailed))
  // 「다시 시도」 by someone of the project, once Google is back
  tokens.set(SEO.id, tok)
  await DS.requestRestore(userOf(TAEO), t.id, { again: 'm1' })
  assert.equal((await pass(t)).restored, true)
  const back = (await q(`select content from pro_messages where thread_id=$1 and kind='chip' order by created_at desc limit 1`, [t.id]))[0].content
  assert.match(back.text, /되살렸어요/)
  // off: the Drive folder stays
  const folderId = (await rowOf(t)).drive_folder_id
  await DS.turnOff(userOf(SEO), t.id)
  assert.equal(await rowOf(t), null)
  assert.equal(fg.drive.files.get(folderId).trashed, false)
  // in the trash: no pass; back: it goes on
  const { t: tt } = await project(SEO, '휴지통', { files: { 'z.md': 'z' } })
  await DS.turnOn(userOf(SEO), tt.id)
  await q(`update pro_threads set kind='project_trash' where id=$1`, [tt.id])
  assert.equal((await W.claim(5)).filter((r) => r.thread_id === tt.id).length, 0)
  await q(`update pro_threads set kind='project' where id=$1`, [tt.id])
  assert.equal((await pass(tt)).done, true)
})

test('DS-I-23 같은 서버 안에서도 한 번에 하나 — 영구 삭제 중의 되살리기는 기다리고, 동시에 온 말 둘은 한 번만 되살린다', { skip: !db && 'no database' }, async () => {
  await people()
  const { t } = await project(SEO, '한 번에 하나', { members: [TAEO], files: { 'a.md': 'a', 'b.md': 'b' } })
  await DS.turnOn(userOf(SEO), t.id)
  await pass(t)
  await DS.requestArchive(userOf(SEO), t.id)
  assert.equal((await pass(t)).archived, true)
  // (a) this server's own two pieces of work: the second never takes a row the first holds
  const held = await DS.takeLease(t.id)
  assert.ok(held?.lease_owner)
  assert.equal(await DS.takeLease(t.id), null, '같은 서버의 두 번째 일은 임대를 잡지 못한다')
  // (b) a message while the row is held (as a purge holds it): the restore waits, nothing is written meanwhile
  const own0 = (await DS.ownFolder(t.id)).folder
  const commits = async (f) => Number((await G.git(f.repo_path, ['rev-list', '--count', 'main'])).trim())
  const before = await commits(own0)
  const waiting = DS.beforeTurn(userOf(TAEO), t)
  await new Promise((ok) => setTimeout(ok, 2500))
  assert.equal((await rowOf(t)).state, 'archived', '임대를 쥔 동안에는 되살리지 않는다')
  assert.equal(await commits(own0), before, '쥔 동안 폴더에 아무것도 쓰지 않는다')
  await DS.release(t.id, held.lease_owner)
  assert.equal(await waiting, null)
  assert.equal((await rowOf(t)).state, 'on')
  // (c) archived again — two messages at the same moment: one restore
  await DS.requestArchive(userOf(SEO), t.id)
  assert.equal((await pass(t)).archived, true)
  // (the server's own log says each restore once — the folder may not change, as Drive holds the same content)
  const said = () => logs.filter((l) => l.includes(`[drive-sync] restored thread=${String(t.id).slice(0, 8)}`)).length
  const n0 = said()
  const [g1, g2] = await Promise.all([DS.beforeTurn(userOf(TAEO), t), DS.beforeTurn(userOf(SEO), t)])
  assert.equal(g1, null); assert.equal(g2, null)
  assert.equal(said() - n0, 1, '동시에 온 말 둘 — 되살리기는 한 번')
  assert.equal((await rowOf(t)).state, 'on')
})

test('DS-I-24 아카이브 뒤 열기 — 같은 판은 다시 받지 않고, 사람 · 회사의 동시 받기 상한에 걸리면 까닭과 함께 거절', { skip: !db && 'no database' }, async () => {
  await people()
  const { t } = await project(SEO, '열기 상한', { members: [TAEO], files: { '자료.md': '# 자료' } })
  await DS.turnOn(userOf(SEO), t.id)
  await pass(t)
  await DS.requestArchive(userOf(SEO), t.id)
  assert.equal((await pass(t)).archived, true)
  const media = () => fg.drive.log.filter((l) => /alt=media/.test(l)).length
  const m0 = media()
  const o1 = await DS.openFile(userOf(TAEO), t.id, '자료.md')
  assert.equal(media(), m0 + 1)
  const o2 = await DS.openFile(userOf(SEO), t.id, '자료.md')
  assert.equal(media(), m0 + 1, '같은 판은 비공개 사본을 다시 쓴다(드라이브에서 다시 받지 않음)')
  assert.notEqual(o1.url, '')
  assert.equal(new URL(o1.url).pathname, new URL(o2.url).pathname)
  // the person's slot held elsewhere (another download of theirs): refused after a short wait, with the reason
  await DS.dropOpened(t.id, { all: true })
  process.env.PRO_DRIVE_OPEN_WAIT_MS = '300'
  const c = await pool.connect()
  try {
    const k = `pgl-drive-open:${TENANT}:${TAEO.id}:0`
    assert.equal((await c.query('select pg_try_advisory_lock(hashtext($1)) as ok', [k])).rows[0].ok, true)
    await assert.rejects(DS.openFile(userOf(TAEO), t.id, '자료.md'), (e) => e.status === 429 && e.code === 'drive_open_busy' && /앞의 파일/.test(e.message))
    // someone else of the project is not held back by it
    assert.ok((await DS.openFile(userOf(SEO), t.id, '자료.md')).url)
    await DS.dropOpened(t.id, { all: true })
    // the company's slots all taken: refused with the company's reason
    for (let i = 0; i < 4; i++) await c.query('select pg_advisory_lock(hashtext($1))', [`pgl-drive-open:${TENANT}:company:${i}`])
    await assert.rejects(DS.openFile(userOf(SEO), t.id, '자료.md'), (e) => e.status === 429 && /회사에서 드라이브 사본을 여는 일이 많아요/.test(e.message))
  } finally {
    await c.query('select pg_advisory_unlock_all()').catch(() => {})
    c.release()
    delete process.env.PRO_DRIVE_OPEN_WAIT_MS
  }
})

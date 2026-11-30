// 서버와 저장소에 저절로 쌓이는 것 비우기 (2026-11-30 사용자: 「500MB를 넘거나 30일 안쓰면 그래 그런 식으로 비우기 해주고 저장소에 올라간 다운로드
// 사본 폴더에 넣은 사본 … 얘도 30일 기준으로 … 위의 값이 기본이고 시스템 환경 변수에서 다 설정도 할 수 있게」).
//   CL-01 브라우저 프로필: 500MB 넘거나 30일 안 쓴 것은 로그인(쿠키 · 저장된 로그인 · Local Storage · 설정)만 남기고 비움, 열렸을 수 있는 것은 그대로
//   CL-01b 열렸을 수 있음: 이 기계의 Chromium 이 그 프로필로 돌고 있으면(명령줄의 --user-data-dir) 알아본다
//   CL-02 값은 환경 변수로 — 기본값 500MB · 30일 · 24시간 · 30일 · 0 · 24시간, 0 은 그 규칙을 끔(시작할 때도 돌지 않음), 아주 긴 주기도 넘치지 않음
//   CL-03 저장소 사본: 폴더가 같은 내용을 갖고 있고 넣은 지 30일 지난 카드의 사본만 지우고 카드는 폴더에서 읽기 전용으로 열림.
//         넣은 뒤 고친 카드 · 폴더에서 빠진 파일 · 다른 메시지가 이름을 부르는 사본 · 넣은 지 얼마 안 된 카드 · 하나뿐인 다운로드(기본)는 그대로
// Run: node --test --test-concurrency=1 --test-timeout=180000 test/cleanups.integration.test.js  (CL-03 needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-cleanups-test-'))
process.env.PRO_FOLDERS_ROOT = path.join(tmp, 'folders')
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = 'localhost'
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'

const BP = await import('../lib/browserProfiles.js')
const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_folders limit 1').then(() => true).catch(() => false)

const write = (p, bytes = 10) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(bytes, 1)) }
const age = (p, days) => { const t = new Date(Date.now() - days * 24 * 3600_000); fs.utimesSync(p, t, t) }
function profile(dir, id, { bigMB = 0 } = {}) {
  const p = path.join(dir, id)
  for (const f of ['Local State', 'Default/Preferences', 'Default/Cookies', 'Default/Network/Cookies', 'Default/Login Data', 'Default/Local Storage/leveldb/000003.log']) write(path.join(p, f))
  for (const f of ['Default/Cache/Cache_Data/data_1', 'Default/Code Cache/js/index', 'Default/IndexedDB/https_site.example_0.indexeddb.leveldb/000003.log', 'Default/Service Worker/CacheStorage/x', 'GrShaderCache/data_0']) write(path.join(p, f))
  if (bigMB) write(path.join(p, 'Default/Cache/Cache_Data/big'), bigMB * 1024 * 1024)
  return p
}
const files = (p) => {
  const out = []
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); e.isDirectory() ? walk(f) : out.push(path.relative(p, f)) } }
  walk(p)
  return out.sort()
}
const SIGN_INS = ['Default/Cookies', 'Default/Local Storage/leveldb/000003.log', 'Default/Login Data', 'Default/Network/Cookies', 'Default/Preferences', 'Local State']

test('CL-01 브라우저 프로필: 너무 크거나 오래 안 쓴 것은 로그인만 남기고 비우고, 열렸을 수 있는 것 · 작고 쓰는 것은 그대로', async () => {
  const dir = path.join(tmp, 'profiles')
  const big = profile(dir, 'big', { bigMB: 3 })
  const idle = profile(dir, 'idle')
  for (const f of ['Local State', 'Default/Preferences', 'Default/Cookies', 'Default/Network/Cookies']) age(path.join(idle, f), 40)
  const open = profile(dir, 'open', { bigMB: 3 })
  const fresh = profile(dir, 'fresh')
  const limits = { maxBytes: 2 * 1024 * 1024, idleMs: 30 * 24 * 3600_000, everyMs: 0 }
  const out = await BP.sweepProfiles({ dir, limits, isOpen: (p) => p === open })
  assert.deepEqual(out.map((x) => [x.id, x.why]).sort(), [['big', 'size'], ['idle', 'idle']])
  assert.ok(out.find((x) => x.id === 'big').removed.includes('Default/Cache'))
  assert.deepEqual(files(big), SIGN_INS, '로그인에 필요한 것만 남는다')
  assert.deepEqual(files(idle), SIGN_INS)
  assert.ok(files(open).includes('Default/Cache/Cache_Data/big'), '열린 브라우저의 프로필은 건드리지 않는다')
  assert.ok(files(fresh).includes('Default/IndexedDB/https_site.example_0.indexeddb.leveldb/000003.log'), '작고 쓰는 프로필은 그대로')
  // emptied before and still idle: nothing more to free, not said again
  assert.deepEqual(await BP.sweepProfiles({ dir, limits, isOpen: (p) => p === open }), [])
  // nothing is touched when it may be open (the default)
  const big2 = profile(dir, 'big2', { bigMB: 3 })
  assert.deepEqual(await BP.sweepProfiles({ dir, limits }), [])
  assert.ok(files(big2).includes('Default/Cache/Cache_Data/big'))
})

test('CL-01b 열렸을 수 있음: 이 기계에서 그 프로필로 도는 Chromium(명령줄의 --user-data-dir)을 알아본다', async () => {
  const { spawn } = await import('node:child_process')
  const { profilesRunning } = await import('../lib/browserSteps.js')
  const p = path.join(tmp, 'profiles', 'running')
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)', '--', `--user-data-dir=${p}`], { stdio: 'ignore' })
  try {
    await new Promise((r) => setTimeout(r, 200))
    assert.ok(profilesRunning().has(path.resolve(p)))
  } finally { child.kill() }
})

test('CL-02 값은 환경 변수로: 기본 500MB · 30일 · 24시간 · 30일 · 0 · 24시간, 0 은 끔(시작할 때도 안 돎), 긴 주기도 넘치지 않음', async () => {
  const keep = { ...process.env }
  const SC = await import('../lib/storageCopies.js')
  const { every } = await import('../lib/every.js')
  try {
    for (const k of ['PRO_BROWSER_PROFILE_MAX_MB', 'PRO_BROWSER_PROFILE_IDLE_DAYS', 'PRO_BROWSER_PROFILE_SWEEP_HOURS', 'PRO_FILED_COPY_DAYS', 'PRO_DOWNLOAD_COPY_DAYS', 'PRO_STORAGE_SWEEP_HOURS']) delete process.env[k]
    assert.deepEqual(BP.PROFILE_LIMITS(), { maxBytes: 500 * 1024 * 1024, idleMs: 30 * 24 * 3600_000, everyMs: 24 * 3600_000 })
    assert.deepEqual(SC.COPY_LIMITS(), { filedDays: 30, downloadDays: 0, everyMs: 24 * 3600_000 })
    process.env.PRO_BROWSER_PROFILE_MAX_MB = '1024'; process.env.PRO_BROWSER_PROFILE_IDLE_DAYS = '0'; process.env.PRO_BROWSER_PROFILE_SWEEP_HOURS = 'abc'; process.env.PRO_FILED_COPY_DAYS = '7.5'
    assert.deepEqual(BP.PROFILE_LIMITS(), { maxBytes: 1024 * 1024 * 1024, idleMs: 0, everyMs: 24 * 3600_000 })
    assert.equal(SC.COPY_LIMITS().filedDays, 7, '날 수는 정수로')
  } finally { for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k]; Object.assign(process.env, keep) }
  // 0: never — not even once at start; a very long period does not fire at once
  let n = 0
  every(0, () => { n++ }, { first: 0 })
  const stop = every(720 * 3600_000, () => { n++ }, { first: 30 * 24 * 3600_000 })
  await new Promise((r) => setTimeout(r, 50))
  stop()
  assert.equal(n, 0)
})

const users = [], folders = []
after(async () => {
  for (const f of folders) await q('delete from pro_folders where id=$1', [f]).catch(() => {})
  for (const u of users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
    const keys = (await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${u.id}/`]).catch(() => [])).map((r) => r.name)
    if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  }
  await pool.end()
  fs.rmSync(tmp, { recursive: true, force: true })
})

test('CL-03 저장소 사본: 폴더가 같은 내용을 갖고 있고 넣은 지 30일 지난 카드의 사본만 지우고, 카드는 폴더에서 읽기 전용으로 열린다', { skip: !db }, async () => {
  const SC = await import('../lib/storageCopies.js')
  const { saveAttachment } = await import('../lib/attachments.js')
  const { addMessage } = await import('../lib/store.js')
  const { openFileCard } = await import('../lib/fileCards.js')
  const F = await import('../lib/folders/filing.js')
  const S = await import('../lib/folders/service.js')
  const id = crypto.randomUUID()
  const u = { id, email: `cl-${id.slice(0, 8)}@example.test`, name: '정하윤' }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,'localhost')`, [id, u.email, u.name])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, u.name, u.email])
  const [t] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','받은 자료') returning id`, [id])
  const card = async (name, body, extra = {}) => {
    const s = await saveAttachment({ id }, name, '', Buffer.from(body))
    return addMessage(id, t.id, 'agent', 'file', { name: s.name, url: s.url, size: s.size, ...extra })
  }
  const exists = async (url) => (await fetch(url)).status === 200
  const filed = await card('견적서.pdf', '%PDF 견적서', { taskId: crypto.randomUUID() })
  const edited = await card('제안서.docx', 'docx 제안서 처음', { taskId: crypto.randomUUID() })
  const moved = await card('계약서.pdf', '%PDF 계약서', { taskId: crypto.randomUUID() })
  const named = await card('명단.xlsx', 'xlsx 명단', { taskId: crypto.randomUUID() })
  const recent = await card('새견적.pdf', '%PDF 새견적', { taskId: crypto.randomUUID() })
  const only = await card('오디오.m4a', 'm4a 오디오', { taskId: crypto.randomUUID() })
  const put = await F.putMany(u, [filed, edited, moved, named, recent].map((m) => ({ ref: { messageId: m.id } })), { newFolder: `받은 자료 ${id.slice(0, 4)}` })
  const folder = await S.folderBySlug(put.folder.slug)
  folders.push(folder.id)
  // filed 40 days ago (all but 「recent」 — created 40 days ago, filed today); 「only」 was never filed
  const back = async (m, filedToo = true) => {
    await q(`update pro_messages set created_at = now() - interval '40 days' where id=$1`, [m.id])
    if (filedToo) await q(`update pro_messages set content = jsonb_set(content, '{filing,filed,at}', to_jsonb((now() - interval '40 days')::text)) where id=$1`, [m.id])
  }
  for (const m of [filed, edited, moved, named]) await back(m)
  await back(recent, false); await back(only, false)
  const [fr] = await q('select content from pro_messages where id=$1', [filed.id])
  assert.equal(fr.content.filing.filed.folderId, folder.id)
  assert.match(fr.content.filing.filed.blob, /^[0-9a-f]{40}$/)
  assert.equal(fr.content.filing.filed.url, filed.content.url)
  // edited after filing: the editor's copy is the card's address now
  const ed = await saveAttachment({ id }, 'edited-제안서.docx', '', Buffer.from('docx 제안서 고친 것'))
  await q(`update pro_messages set content = content || jsonb_build_object('url', $2::text) where id=$1`, [edited.id, ed.url])
  // taken out of the folder since
  await S.removeFile(folder, { id, name: u.name, email: u.email }, '계약서.pdf')
  // another message names this copy (the person's own message with the file)
  await addMessage(id, t.id, 'user', 'text', { text: '명단 보냈어요', files: [{ name: '명단.xlsx', url: named.content.url }] })
  const urls = { filed: filed.content.url, edited: ed.url, moved: moved.content.url, named: named.content.url, recent: recent.content.url, only: only.content.url }
  const r = await SC.sweepCopies({ limits: { filedDays: 30, downloadDays: 0, everyMs: 0 }, users: [id] })
  assert.deepEqual(r.removed.map((x) => [x.id, x.why]), [[filed.id, 'filed']])
  assert.equal(await exists(urls.filed), false, '폴더가 같은 내용을 가진 카드의 사본만 지운다')
  for (const k of ['edited', 'moved', 'named', 'recent', 'only']) assert.equal(await exists(urls[k]), true, `${k} 는 남는다`)
  // the card opens the filed content from the folder, read only
  const opened = await openFileCard(u, filed.id)
  assert.equal(opened.fromFolder.slug, folder.slug)
  assert.equal(opened.folder.editable, false)
  assert.equal(await (await fetch(opened.url)).text(), '%PDF 견적서')
  // still a document: put into another folder, its bytes come from the folder that holds them
  const again = await F.putMany(u, [{ ref: { messageId: filed.id } }], { newFolder: `다시 넣기 ${id.slice(0, 4)}` })
  const folder2 = await S.folderBySlug(again.folder.slug)
  folders.push(folder2.id)
  assert.deepEqual(again.placed.map((x) => x.path), ['견적서.pdf'], JSON.stringify(again.skipped))
  // (the card's filing is the newer one now: it opens from there)
  assert.equal((await openFileCard(u, filed.id)).fromFolder.slug, folder2.slug)
  // someone no longer in the folder: told so
  await q(`delete from pro_folder_members where folder_id=$1 and principal_id=$2`, [folder2.id, id])
  await assert.rejects(openFileCard(u, filed.id), (e) => e.status === 403 && /구성원만/.test(e.message))
  // the only copy goes only when switched on — then the card says so
  const on = await SC.sweepCopies({ limits: { filedDays: 30, downloadDays: 30, everyMs: 0 }, users: [id] })
  assert.ok(on.removed.some((x) => x.id === only.id && x.why === 'old'))
  assert.equal(await exists(urls.only), false)
  await assert.rejects(openFileCard(u, only.id), (e) => e.status === 410 && /오래되어 저장소에서 지웠어요/.test(e.message))
  // not this person's own: never
  assert.equal(SC.ownKey(urls.recent, crypto.randomUUID()), null)
  assert.equal(SC.ownKey('https://elsewhere.example/storage/v1/object/public/files/pgpt-pro/x/att/a.pdf', 'x'), null)
  assert.equal(SC.ownKey('%E0%A4%A', id), null, '깨진 주소도 멈추지 않고 건너뛴다')
})

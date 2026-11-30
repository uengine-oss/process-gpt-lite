// 서버와 저장소에 저절로 쌓이는 것 비우기 (2026-11-30 사용자: 「500MB를 넘거나 30일 안쓰면 그래 그런 식으로 비우기 해주고 저장소에 올라간 다운로드
// 사본 폴더에 넣은 사본 … 얘도 30일 기준으로 … 위의 값이 기본이고 시스템 환경 변수에서 다 설정도 할 수 있게」).
//   CL-01 브라우저 프로필: 500MB 넘거나 30일 안 쓴 것은 로그인(쿠키 · 저장된 로그인 · Local Storage · 설정)만 남기고 비움, 열린 브라우저는 그대로
//   CL-02 값은 환경 변수로 — 기본값 500MB · 30일 · 24시간, 0 은 그 규칙을 끔
//   CL-03 저장소 사본: 폴더에 넣은 카드의 사본은 30일 뒤 지우고 카드는 폴더의 파일로 열림, 하나뿐인 다운로드 사본은 기본으로 남김(켜면 지우고 410),
//         다른 카드가 같은 사본을 쓰면 그대로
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

test('CL-01 브라우저 프로필: 너무 크거나 오래 안 쓴 것은 로그인만 남기고 비우고, 열린 브라우저 · 작고 쓰는 것은 그대로', () => {
  const dir = path.join(tmp, 'profiles')
  const big = profile(dir, 'big', { bigMB: 3 })
  const idle = profile(dir, 'idle')
  for (const f of ['Local State', 'Default/Preferences', 'Default/Cookies', 'Default/Network/Cookies']) age(path.join(idle, f), 40)
  const open = profile(dir, 'open', { bigMB: 3 })
  const fresh = profile(dir, 'fresh')
  const limits = { maxBytes: 2 * 1024 * 1024, idleMs: 30 * 24 * 3600_000, everyMs: 0 }
  const out = BP.sweepProfiles({ dir, limits, isOpen: (p) => p === open })
  assert.deepEqual(out.map((x) => [x.id, x.why]).sort(), [['big', 'size'], ['idle', 'idle']])
  assert.ok(out.find((x) => x.id === 'big').freed >= 3 * 1024 * 1024)
  assert.deepEqual(files(big), SIGN_INS, '로그인에 필요한 것만 남는다')
  assert.deepEqual(files(idle), SIGN_INS)
  assert.ok(files(open).includes('Default/Cache/Cache_Data/big'), '열린 브라우저의 프로필은 건드리지 않는다')
  assert.ok(files(fresh).includes('Default/IndexedDB/https_site.example_0.indexeddb.leveldb/000003.log'), '작고 쓰는 프로필은 그대로')
  // emptied before and still idle: nothing more to free, not said again
  assert.deepEqual(BP.sweepProfiles({ dir, limits, isOpen: (p) => p === open }), [])
})

test('CL-02 값은 환경 변수로: 기본 500MB · 30일 · 24시간, 0 은 그 규칙을 끈다', () => {
  const keep = { ...process.env }
  try {
    for (const k of ['PRO_BROWSER_PROFILE_MAX_MB', 'PRO_BROWSER_PROFILE_IDLE_DAYS', 'PRO_BROWSER_PROFILE_SWEEP_HOURS', 'PRO_FILED_COPY_DAYS', 'PRO_DOWNLOAD_COPY_DAYS', 'PRO_STORAGE_SWEEP_HOURS']) delete process.env[k]
    assert.deepEqual(BP.PROFILE_LIMITS(), { maxBytes: 500 * 1024 * 1024, idleMs: 30 * 24 * 3600_000, everyMs: 24 * 3600_000 })
    process.env.PRO_BROWSER_PROFILE_MAX_MB = '1024'; process.env.PRO_BROWSER_PROFILE_IDLE_DAYS = '0'; process.env.PRO_BROWSER_PROFILE_SWEEP_HOURS = 'abc'
    assert.deepEqual(BP.PROFILE_LIMITS(), { maxBytes: 1024 * 1024 * 1024, idleMs: 0, everyMs: 24 * 3600_000 })
  } finally { for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k]; Object.assign(process.env, keep) }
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

test('CL-03 저장소 사본: 폴더에 넣은 카드의 사본은 30일 뒤 지우고 폴더의 파일로 열고, 하나뿐인 다운로드 사본은 기본으로 남긴다', { skip: !db }, async () => {
  const SC = await import('../lib/storageCopies.js')
  const { saveAttachment } = await import('../lib/attachments.js')
  const { addMessage } = await import('../lib/store.js')
  const { openFileCard } = await import('../lib/fileCards.js')
  const F = await import('../lib/folders/filing.js')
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
  const only = await card('오디오.m4a', 'm4a 오디오', { taskId: crypto.randomUUID() })
  const young = await card('새견적.pdf', '%PDF 새견적', { taskId: crypto.randomUUID() })
  const shared = await card('공유.pdf', '%PDF 공유', { taskId: crypto.randomUUID() })
  await addMessage(id, t.id, 'agent', 'file', { name: '공유.pdf', url: shared.content.url })
  const put = await F.putMany(u, [{ ref: { messageId: filed.id } }, { ref: { messageId: young.id } }, { ref: { messageId: shared.id } }], { newFolder: `받은 자료 ${id.slice(0, 4)}` })
  folders.push((await q('select id from pro_folders where slug=$1', [put.folder.slug]))[0].id)
  for (const m of [filed, only, shared]) await q(`update pro_messages set created_at = now() - interval '40 days' where id=$1`, [m.id])
  for (const m of await q(`select id from pro_messages where thread_id=$1 and content->>'url'=$2`, [t.id, shared.content.url])) await q(`update pro_messages set created_at = now() - interval '40 days' where id=$1`, [m.id])
  const urls = { filed: filed.content.url, only: only.content.url, young: young.content.url, shared: shared.content.url }
  const out = await SC.sweepCopies({ limits: { filedDays: 30, downloadDays: 0, everyMs: 0, batch: 500 }, users: [id] })
  assert.deepEqual(out.filter((x) => [filed.id, only.id, young.id, shared.id].includes(x.id)).map((x) => [x.id, x.why]), [[filed.id, 'filed']])
  assert.equal(await exists(urls.filed), false, '폴더에 넣은 카드의 사본은 지운다')
  assert.equal(await exists(urls.only), true, '하나뿐인 사본은 기본으로 남는다')
  assert.equal(await exists(urls.young), true, '30일이 안 된 사본은 남는다')
  assert.equal(await exists(urls.shared), true, '다른 카드가 같은 사본을 쓰면 남는다')
  // the card now opens the folder's file
  const [row] = await q('select content from pro_messages where id=$1', [filed.id])
  assert.equal(row.content.url, undefined)
  assert.equal(row.content.copyGone.why, 'filed')
  const opened = await openFileCard(u, filed.id)
  assert.equal(opened.fromFolder.slug, put.folder.slug)
  assert.equal(await (await fetch(opened.url)).text(), '%PDF 견적서')
  // the only copy goes only when switched on — then the card says so
  const on = await SC.sweepCopies({ limits: { filedDays: 30, downloadDays: 30, everyMs: 0, batch: 500 }, users: [id] })
  assert.ok(on.some((x) => x.id === only.id && x.why === 'old'))
  assert.equal(await exists(urls.only), false)
  await assert.rejects(openFileCard(u, only.id), (e) => e.status === 410 && /오래되어 저장소에서 지웠어요/.test(e.message))
  // not a copy of this person's own: never touched
  assert.equal(SC.ownKey(urls.only, crypto.randomUUID()), null)
  assert.equal(SC.ownKey('https://elsewhere.example/storage/v1/object/public/files/pgpt-pro/x/att/a.pdf', 'x'), null)
})

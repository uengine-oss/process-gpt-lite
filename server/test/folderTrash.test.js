// 폴더 휴지통 (2026-11-30 사용자, 운영 Lite: 「만든 폴더를 삭제하는 기능이 없구만... 폴더내의 폴더만 지우는 옵션도 없고... 지우면 실제
// 지우지는 말고 휴지통으로 들어가고 30일...」 · 「휴지통 뒤지는 기능도 있어야 하고..」) — server/lib/folders/trash.js, with the local
// database and real git:
//   TR-I-01  폴더 전체 → 휴지통: 소유자만, 모두에게서 사라짐(목록 · slug · 검색 · 에이전트 도구 · 구성원 행 · 대화에 붙은 폴더 · git HTTP)
//   TR-I-02  휴지통 목록: 소유자에게만, 누가 · 언제 · 남은 날, 이름으로 찾기
//   TR-I-03  되살리기: 구성원 · 권한 · 설정 · 이력 그대로, 그사이 같은 이름이 생겼으면 「(되살림)」
//   TR-I-04  영구 삭제: 날이 지나면 쓸기(시계 주입 · 환경 변수로 짧게)가 행과 저장소를 지움, 되살린 폴더 · 0일은 그대로, 지금 영구 삭제는 확인 뒤,
//            다른 서버가 쓸고 있으면 쉰다(잠금)
//   TR-I-05  연결형 폴더: 이 Lite 의 연결만 지우고 저장소는 그대로, 휴지통에 있는 동안 같은 저장소를 다시 연결하면 거절
//   TR-I-06  지우지 않는 폴더와 까닭: 스킬 · 「내 PC」 대화 폴더 · 진행 중인 업무의 작업 폴더(끝나면 됨) · 작업본이 열린 변형 · 진행 중인 일괄 반영 ·
//            프로젝트가 일하는 템플릿
//   TR-I-07  참조: 원본 폴더가 휴지통에 있으면 「휴지통에 있음」(읽기 404 ref_trashed), 되살리면 다시 읽힘
//   TR-I-08  하위 폴더 지우기 → 휴지통(경로 · 종류 · 누가 · 언제 · 남은 날 · 파일 수), 미리 보기 바이트는 지우기 전 판, 되살리기는 새 커밋
//   TR-I-09  되살릴 자리가 차 있으면 옆에(「(되살림)」) — 파일 · 하위 폴더, 무엇이 어디로 돌아왔는지 말함
//   TR-I-10  날이 지나면 목록에서만 빠짐(되살리기 410), 폴더 이력에는 그대로
//   TR-I-11  권한: 보기 권한은 지우기 · 되살리기 · 휴지통 보기 모두 403, 편집자는 파일은 지우지만 폴더 전체는 못 지움, 둘러보기는 편집할 수 있는 폴더만
//   TR-I-12  HTTP: 지우기 → 「휴지통 뒤지기」 검색 → 미리 보기(raw ?ref=) → 되살리기, 휴지통의 폴더 파일 목록 · 바이트 · 비공개 사본은 소유자에게만
//   TR-I-13  휴지통에 있는 동안 git HTTP 404 · 패널 앱 목록에서 빠지고 열면 404 · PC 동기화 거절, 되살리면 모두 돌아옴
//   TR-I-14  채팅 파일 카드: 폴더가 사본을 대신하던 카드는 휴지통에 갈 때 · 영구 삭제 전에 카드의 사본을 되살림, 영구 삭제는 저장소(공개 · 수정본 ·
//            비공개) 사본까지 지움, 지운 뒤 다른 폴더가 그 카드의 사본을 지우지 않음(휴지통의 폴더는 대신하지 않음), 폴더 사본 정리만
//            쓸기 PURGE_TRIES 번 실패 뒤 느슨해짐(「지금 영구 삭제」는 세지 않음), 카드 사본 저장은 절대 느슨해지지 않음(그동안 카드는 열림)
//   TR-I-15  영구 삭제는 저장소를 먼저 묘비 자리로 옮김 — 지우기가 실패해도 같은 slug 의 새 폴더는 깨끗한 저장소, 디스크에 남은 것이 있는 slug 는 쓰지
//            않음, 묘비는 다음 쓸기가 지움
//   TR-I-16 스킬 폴더 만들기는 휴지통에 있는 폴더의 slug · 저장소를 건드리지 않음
//   TR-I-17 설정 바꾸기는 지금의 설정에 더함(휴지통 표시 · 다른 설정이 지워지지 않음), 그사이 휴지통에 간 폴더는 404
//   TR-I-18 되살리기가 중간에 실패하면 아무것도 반쯤 남지 않음(색인 · 디스크 · main 그대로, 휴지통에 그대로), 디스크의 파일이 막은 자리는 옆에
//   TR-I-19 휴지통 표시는 서버의 휴지통 이름으로 만든 커밋의 마지막 문단만 — 사람이 꾸민 커밋 · 줄바꿈이 든 파일 이름으로 끼워 넣은 표시는 무시
//   TR-I-20 프로젝트의 폴더가 휴지통에 있는 동안 다른 폴더를 붙이거나 이어도 그 연결은 그대로, 되살리면 다시 이어짐 · 남의 변형은 미리 경고
//            (폴더 화면은 경고를 싣지 않고, 지우기 창을 열 때 …/trash/check 로 묻는다)
//   TR-I-21 영구 삭제는 다른 곳이 아직 가리키는 저장소 사본은 남김 — 「내 PC」 실행의 파일 카드(공개 · 비공개)와 메신저 공유가 계속 열림
//   TR-I-22 묘비는 이름의 시각으로 나이를 잼(어린 것은 남김), 행이 남은 묘비는 제자리로 돌려놓음, 「지금 영구 삭제」는 휴지통 잠금 안에서(바쁘면 409)
//   TR-I-23 되살리기가 행을 먼저 잡으면 영구 삭제는 카드 · 저장소 사본을 하나도 건드리지 않음
//   TR-I-24 git 으로 올린 커밋이 서버의 휴지통 이름(committer)을 쓰면 올리기 거절
//   TR-I-25 영구 삭제 중 표시가 있는 동안 되살리기는 바로 거절(잠금 없이), 오래된 표시는 무시, 저장소가 묘비에 있으면 되찾고 없으면 거절
//   TR-I-26 일괄 반영은 서버의 휴지통 이름으로 만든 커밋이 든 변형을 받지 않음
//   TR-I-27 저장소가 묘비에 있는데 행이 남은 폴더(옮긴 뒤 멈춘 영구 삭제): 「지금 영구 삭제」와 10분 안의 쓸기가 저장소를 먼저 되찾아 카드 사본을 살린 뒤
//            지움 — 카드는 「사라짐」이 되지 않음, 저장소도 묘비도 없으면 지우지 않음(409)
//   TR-I-28 휴지통에 넣을 때 git 읽기가 잠깐 실패해도 카드는 「사라짐」이 되지 않음 — git 이 「그런 개체 없음」이라고 답할 때만
// Run: node --test --test-concurrency=1 --test-timeout=180000 test/folderTrash.test.js  (folders go to a temporary directory, rows in the
// tenant "folder-trash-test"; everything is removed afterwards)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const ROOT = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-foldertrash-')))
const TENANT = 'folder-trash-test'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_TENANT_HOSTS = ''
delete process.env.PRO_FOLDER_TRASH_DAYS
delete process.env.PRO_FOLDERS_LINK

const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_folders limit 1').then(() => true).catch(() => false)
const S = await import('../lib/folders/service.js')
const G = await import('../lib/folders/git.js')
const TR = await import('../lib/folders/trash.js')
const R = await import('../lib/folders/refs.js')
const { reindex, search, catalog } = await import('../lib/folders/indexer.js')
const PS = await import('../lib/privateStore.js')

const DAY = 86400_000
const enc = (s) => Buffer.from(s)
const hex = () => crypto.randomBytes(2).toString('hex')
const person = (name, email) => ({ id: crypto.randomUUID(), name, email })
const owner = person('정하윤', 'trash-owner@example.test')
const editor = person('서하린', 'trash-editor@example.test')
const viewer = person('윤가람', 'trash-viewer@example.test')
const outsider = person('백서진', 'trash-out@example.test')
const putKeys = [] // [bucket, key] made by the tests
// (the company itself: a process definition belongs to one — TR-I-06)
const hadTenant = db && (await q('select 1 from tenants where id=$1', [TENANT]).catch(() => [])).length > 0
if (db && !hadTenant) await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT]).catch((e) => console.warn('tenant row', e.message))
after(async () => {
  if (db) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [[owner.id, editor.id]]).catch(() => {})
    await q('delete from pro_thread_folders where user_id = any($1::uuid[])', [[owner.id, editor.id]]).catch(() => {})
    await q('delete from pro_threads where user_id = any($1::uuid[])', [[owner.id, editor.id]]).catch(() => {})
    await q('delete from pro_folder_ref_events where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from bpm_proc_inst where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from proc_def where tenant_id=$1', [TENANT]).catch(() => {})
    if (!hadTenant) await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))', [[owner.id, editor.id]]).catch(() => {})
    await q('delete from pro_folder_sources where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_local_devices where tenant_id=$1', [TENANT]).catch(() => {})
    for (const b of [...new Set(putKeys.map(([x]) => x))]) await admin.storage.from(b).remove(putKeys.filter(([x]) => x === b).map(([, k]) => k)).catch(() => {})
  }
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})

const put = async (f, p, body, who = owner) => { await S.upload(f, who, p, enc(body)); await reindex(await S.folderById(f.id), { cards: false }) }
// a folder of 정하윤 with 서하린 as editor and 윤가람 as viewer
async function folderWith(label, files = {}) {
  const f = await S.createFolder(owner, { name: `한빛상사 ${label} ${hex()}`, description: `${label} 자료` })
  await S.setMember(f, owner, { type: 'user', id: editor.id, role: 'editor' })
  await S.setMember(f, owner, { type: 'user', id: viewer.id, role: 'viewer' })
  for (const [p, b] of Object.entries(files)) await put(f, p, b)
  return S.folderById(f.id)
}
const raw = async (id) => (await q('select * from pro_folders where id=$1', [id]))[0]
const membersOf = async (id) => (await q(`select principal_id, role from pro_folder_members where folder_id=$1 and principal_type='user' order by role`, [id])).map((m) => `${m.principal_id}:${m.role}`)
const exists = (p) => fs.stat(p).then(() => true, () => false)

test('TR-I-01 폴더 전체 → 휴지통: 소유자만, 모든 사람의 목록 · 검색 · 에이전트 도구 · 대화 · git 에서 사라진다', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('견적 모음', { '견적/2026 견적서.md': '# 견적서\n한빛상사 견적 단가\n', '안내.md': '# 안내\n' })
  // (a conversation of 서하린 has it attached)
  const [th] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','견적 묻기') returning id`, [editor.id])
  await q(`insert into pro_thread_folders (thread_id, user_id, folder_id, mode) values ($1,$2,$3,'ref')`, [th.id, editor.id, f.id])
  const TF = await import('../lib/folders/threadFolders.js')
  assert.equal((await TF.linkOf(th.id))?.slug, f.slug)
  // an editor may not delete the whole folder
  await assert.rejects(TR.trashFolder(f, editor, 'editor'), (e) => e.status === 403 && /소유자/.test(e.message))
  const before = await G.head(f.repo_path, 'main')
  const out = await TR.trashFolder(f, owner, 'owner')
  assert.equal(out.ok, true); assert.equal(out.daysLeft, 30)
  assert.deepEqual(out.members.sort(), [owner.id, editor.id, viewer.id].sort())
  // nobody's list, slug, search, readable ids, the agents' catalog
  for (const u of [owner, editor, viewer]) {
    assert.ok(!(await S.listFolders(u)).some((x) => x.id === f.id), `${u.name}'s list`)
    await assert.rejects(S.access(f.slug, u), (e) => e.status === 404)
    assert.ok(!(await S.readableFolderIds(u.id)).includes(f.id))
    assert.ok(!(await search(u.id, '견적서')).some((h) => h.folder?.id === f.id || h.folder?.slug === f.slug))
    assert.ok(!(await catalog(u.id, '')).some((x) => x.slug === f.slug))
  }
  assert.equal(await S.folderBySlug(f.slug), null)
  assert.equal(await S.folderById(f.id), null)
  // the agent's tools: folder_catalog · folder_files · folder_read do not find it
  const MCP = await import('../mcp/folders.js')
  const cat = JSON.stringify(await MCP.callTool(editor, 'folder_catalog', {}))
  assert.ok(!cat.includes(f.slug))
  assert.match(JSON.stringify(await MCP.callTool(editor, 'folder_files', { folder: f.slug })), /찾지 못했어요|couldn't find/)
  // membership rows: none while it is there — kept in the mark
  assert.deepEqual(await membersOf(f.id), [])
  const row = await raw(f.id)
  assert.equal(row.settings.trash.by, owner.id)
  assert.equal(row.settings.trash.members.length, 3)
  // the conversation no longer has it attached
  assert.equal(await TF.linkOf(th.id), null)
  // the repository and its history are untouched
  assert.equal(await G.head(f.repo_path, 'main'), before)
  // a second trash: not found
  await assert.rejects(TR.trashFolder(f, owner, 'owner'), (e) => e.status === 404 || e.status === 409)
  // a new folder may take its name (the trashed one keeps its slug)
  const again = await S.createFolder(owner, { name: f.name })
  assert.notEqual(again.slug, f.slug)
  await q('delete from pro_folders where id=$1', [again.id])
  await fs.rm(again.repo_path, { recursive: true, force: true })
  await TR.restoreFolder(f.id, owner)
  assert.equal((await TF.linkOf(th.id))?.slug, f.slug, 'attached again once restored')
})

test('TR-I-02 휴지통 목록: 소유자에게만 — 누가 · 언제 · 남은 날, 이름으로 찾기', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('회의록', { '11월.md': '# 11월\n' })
  const now = Date.now()
  await TR.trashFolder(f, owner, 'owner', { now })
  const mine = await TR.trashedFolders(owner, { now: now + 2 * DAY })
  const it = mine.find((x) => x.id === f.id)
  assert.ok(it)
  assert.equal(it.by.id, owner.id)
  assert.equal(it.daysLeft, 28)
  assert.equal(it.members, 3)
  assert.equal(it.files, 1)
  assert.ok(Date.parse(it.leavesAt) - Date.parse(it.at) === 30 * DAY)
  assert.ok((await TR.trashedFolders(owner, { query: '회의록' })).some((x) => x.id === f.id))
  assert.ok(!(await TR.trashedFolders(owner, { query: '없는 이름' })).some((x) => x.id === f.id))
  // an editor or viewer of it does not see it — and cannot open its files
  for (const u of [editor, viewer, outsider]) {
    assert.ok(!(await TR.trashedFolders(u)).some((x) => x.id === f.id))
    await assert.rejects(TR.trashedTree(f.id, u), (e) => e.status === 404)
    await assert.rejects(TR.restoreFolder(f.id, u), (e) => e.status === 404)
  }
  const tree = await TR.trashedTree(f.id, owner)
  assert.deepEqual(tree.files.map((x) => x.path), ['11월.md'])
  await TR.restoreFolder(f.id, owner)
})

test('TR-I-03 되살리기: 구성원 · 권한 · 설정 · 이력 그대로, 그사이 같은 이름이 생겼으면 「(되살림)」', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('계약', { '계약서.md': '# 계약서\n' })
  await q(`update pro_folders set settings = settings || '{"fulltext": true}'::jsonb where id=$1`, [f.id])
  const members = await membersOf(f.id)
  const head = await G.head(f.repo_path, 'main')
  await TR.trashFolder(await S.folderById(f.id), owner, 'owner')
  // the same name taken meanwhile
  const other = await S.createFolder(editor, { name: f.name })
  const back = await TR.restoreFolder(f.id, owner)
  assert.equal(back.renamed, `${f.name} (되살림)`)
  assert.equal(back.folder.slug, f.slug)
  assert.deepEqual(await membersOf(f.id), members)
  const row = await raw(f.id)
  assert.equal(row.settings.fulltext, true)
  assert.equal(row.settings.trash, undefined)
  assert.equal(await G.head(f.repo_path, 'main'), head)
  for (const [u, r] of [[owner, 'owner'], [editor, 'editor'], [viewer, 'viewer']]) assert.equal((await S.access(f.slug, u)).role, r)
  assert.ok((await S.listFolders(editor)).some((x) => x.id === f.id))
  // a second restore: not in the trash any more
  await assert.rejects(TR.restoreFolder(f.id, owner), (e) => e.status === 404)
  await q('delete from pro_folders where id=$1', [other.id])
})

test('TR-I-04 영구 삭제: 날이 지나면 쓸기가 행과 저장소를 지운다 — 되살린 것 · 0일은 그대로, 지금 영구 삭제는 확인 뒤, 잠금', { skip: !db && 'no database' }, async () => {
  const a = await folderWith('오래된 자료', { 'a.md': '# a\n' })
  const b = await folderWith('되살릴 자료', { 'b.md': '# b\n' })
  const t0 = Date.now()
  await TR.trashFolder(a, owner, 'owner', { now: t0 })
  await TR.trashFolder(b, owner, 'owner', { now: t0 })
  await TR.restoreFolder(b.id, owner)
  // before the days: nothing goes
  assert.equal((await TR.sweepTrash({ now: t0 + 29 * DAY })).removed.some((x) => x.id === a.id), false)
  assert.ok(await raw(a.id))
  // days 0: never
  assert.equal((await TR.sweepTrash({ now: t0 + 400 * DAY, days: 0 })).count, 0)
  // another server is sweeping: this one rests
  const c = await pool.connect()
  try {
    await c.query('select pg_advisory_lock(hashtext($1))', [`pgpt-lite/folder-trash/${TENANT}`])
    assert.equal((await TR.sweepTrash({ now: t0 + 31 * DAY })).busy, true)
  } finally { await c.query('select pg_advisory_unlock(hashtext($1))', [`pgpt-lite/folder-trash/${TENANT}`]); c.release() }
  const r = await TR.sweepTrash({ now: t0 + 31 * DAY })
  assert.ok(r.removed.some((x) => x.id === a.id))
  assert.equal(await raw(a.id), undefined)
  assert.equal(await exists(a.repo_path), false, 'its repository is gone')
  assert.deepEqual(await membersOf(a.id), [])
  // the restored one stays
  assert.ok(await raw(b.id))
  assert.ok(await exists(b.repo_path))
  // the time shortened with the environment (a fraction of a day)
  const c2 = await folderWith('짧게', { 'c.md': '# c\n' })
  process.env.PRO_FOLDER_TRASH_DAYS = String(1 / 86400) // one second
  try {
    await TR.trashFolder(c2, owner, 'owner')
    await new Promise((ok) => setTimeout(ok, 1300))
    assert.ok((await TR.sweepTrash()).removed.some((x) => x.id === c2.id))
    assert.equal(await raw(c2.id), undefined)
  } finally { delete process.env.PRO_FOLDER_TRASH_DAYS }
  // 「지금 영구 삭제」: the owner, with the confirmation
  const d = await folderWith('바로 지움', { 'd.md': '# d\n' })
  await TR.trashFolder(d, owner, 'owner')
  await assert.rejects(TR.purgeNow(d.id, owner, ''), (e) => e.status === 400)
  await assert.rejects(TR.purgeNow(d.id, editor, d.id), (e) => e.status === 404)
  assert.equal((await TR.purgeNow(d.id, owner, d.id)).id, d.id)
  assert.equal(await raw(d.id), undefined)
  assert.equal(await exists(d.repo_path), false)
})

test('TR-I-05 연결형 폴더: 이 Lite 의 연결만 지우고 저장소는 그대로', { skip: !db && 'no database' }, async () => {
  const repo = path.join(ROOT, 'outside', `repo-${hex()}`)
  await fs.mkdir(repo, { recursive: true })
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...a], { cwd: repo, stdio: 'pipe' })
  git('init', '-q', '-b', 'main')
  await fs.writeFile(path.join(repo, 'README.md'), '# 바깥 저장소\n')
  git('add', '-A'); git('commit', '-q', '-m', 'init')
  const head = git('rev-parse', 'HEAD').toString().trim()
  const f = await S.registerLinked(owner, repo, { name: `한빛상사 연결 ${hex()}` })
  await TR.trashFolder(f, owner, 'owner')
  // while it is in the trash, the same repository is not linked again as another folder (정하윤 an administrator here: the company's owner)
  const madeAdmin = await q(`update tenants set owner=$2 where id=$1 returning id`, [TENANT, owner.id]).then((r) => r.length > 0, () => false)
  try {
    if (madeAdmin) await assert.rejects(S.linkRepo(owner, { repoPath: repo, name: 'x' }), (e) => e.status === 409 && /휴지통/.test(e.message))
    else await assert.rejects(S.linkRepo(owner, { repoPath: repo, name: 'x' }), (e) => [403, 409].includes(e.status))
  } finally { if (madeAdmin) await q('update tenants set owner=null where id=$1', [TENANT]).catch(() => {}) }
  await TR.purgeNow(f.id, owner, f.id)
  assert.equal(await raw(f.id), undefined)
  assert.equal(await exists(path.join(repo, 'README.md')), true, 'the outside repository stays')
  assert.equal(git('rev-parse', 'HEAD').toString().trim(), head)
})

test('TR-I-06 지우지 않는 폴더와 까닭', { skip: !db && 'no database' }, async () => {
  const why = async (f) => TR.whyNotTrash(await S.folderById(f.id) || f, 'owner')
  // a skill's folder
  const skillDir = path.join(S.foldersRoot(), `skill-t-${hex()}`)
  await fs.mkdir(skillDir, { recursive: true })
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: skillDir })
  const [sk] = await q(`insert into pro_folders (tenant_id, slug, name, kind, repo_path, settings) values ($1,$2,$3,'skill',$4,$5) returning *`, [TENANT, path.basename(skillDir), `스킬 ${hex()}`, skillDir, { skill_name: `s-${hex()}` }])
  assert.match(await TR.whyNotTrash(sk, 'owner'), /스킬/)
  // the chat's 「내 PC」 folder
  const pc = await folderWith('내 PC')
  await q(`update pro_folders set settings = settings || $2::jsonb where id=$1`, [pc.id, { local_chat: { owner: owner.id } }])
  assert.match(await why(pc), /내 PC/)
  // a work folder of a process still under way — then done
  const w = await folderWith('작업 폴더')
  const def = `trash_${hex()}`
  const inst = `${def}.${crypto.randomUUID()}`
  await q(`insert into proc_def (id, name, definition, tenant_id) values ($1,'견적 처리','{}'::jsonb,$2)`, [def, TENANT])
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id) values ($1,'견적 처리',$2,'RUNNING',$3)`, [inst, def, TENANT])
  await q(`update pro_folders set settings = settings || $2::jsonb where id=$1`, [w.id, { work: { instId: inst, instances: [inst] } }])
  assert.match(await why(w), /진행 중인 업무/)
  await q(`update bpm_proc_inst set status='COMPLETED' where proc_inst_id=$1`, [inst])
  assert.equal(await why(w), null)
  // a variation's working copy out
  const v = await folderWith('작업본')
  const va = await S.createVariation(v, { title: '내 수정안', holder: { type: 'user', id: editor.id, name: editor.name }, createdBy: editor.id })
  await q('update pro_folder_variations set worktree_path=$2 where id=$1', [va.id, path.join(ROOT, 'nowhere')])
  assert.match(await why(v), /작업본.*내 수정안/)
  await q('update pro_folder_variations set worktree_path=null where id=$1', [va.id])
  assert.equal(await why(v), null)
  // a merge under way
  await q(`insert into pro_folder_integrations (folder_id, variation_ids, status) values ($1, $2, 'conflicted')`, [v.id, [va.id]])
  assert.match(await why(v), /일괄 반영/)
  await q(`update pro_folder_integrations set status='aborted' where folder_id=$1`, [v.id])
  // a template whose projects work in it
  const t = await folderWith('템플릿')
  const ws = await S.createVariation(t, { title: '프로젝트 작업 공간', holder: { type: 'user', id: editor.id, name: editor.name }, source: { template: { commit: 'x' } }, createdBy: editor.id })
  assert.match(await why(t), /프로젝트 1개/)
  await q(`update pro_folder_variations set status='discarded' where id=$1`, [ws.id])
  assert.equal(await why(t), null)
  // the route answers 409 with the reason for the owner
  await assert.rejects(TR.trashFolder(await S.folderById(pc.id), owner, 'owner'), (e) => e.status === 409 && e.code === 'trash_refused')
})

test('TR-I-07 참조: 원본 폴더가 휴지통에 있으면 「휴지통에 있음」, 되살리면 다시 읽힌다', { skip: !db && 'no database' }, async () => {
  const src = await folderWith('영업 자료', { '가격표.md': '# 가격표\n' })
  const comp = await folderWith('제안 준비')
  const ref = await R.add(comp, 'owner', owner, { source: src.slug, slot: '영업' })
  assert.equal(ref.state, 'ok')
  await TR.trashFolder(src, owner, 'owner')
  const list = await R.list(comp, editor)
  const one = list.find((x) => x.id === ref.id)
  assert.equal(one.state, 'trashed')
  assert.equal(one.from, undefined, 'nothing of the source')
  const res = await R.resolve(comp, '영업/가격표.md', owner)
  assert.equal(res.state, 'trashed')
  assert.equal(R.refusal(res).code, 'ref_trashed')
  assert.equal(R.refusal(res).status, 404)
  assert.deepEqual(await R.treeRows(comp, owner), [])
  // no new reference to it either
  await assert.rejects(R.add(comp, 'owner', owner, { source: src.id, slot: '다시' }), (e) => e.status === 404)
  await TR.restoreFolder(src.id, owner)
  assert.equal((await R.list(comp, editor)).find((x) => x.id === ref.id).state, 'ok')
  assert.equal((await R.resolve(comp, '영업/가격표.md', owner)).state, 'ok')
})

test('TR-I-08 하위 폴더 지우기 → 휴지통 → 미리 보기 → 되살리기', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('제안서', { '자료/1차/초안.md': '# 초안\n첫 줄\n', '자료/1차/표.csv': 'a,b\n1,2\n', '자료/남김.md': '# 남김\n', '목차.md': '# 목차\n' })
  const out = await TR.trashPath(f, editor, '자료/1차/')
  assert.equal(out.kind, 'dir'); assert.equal(out.path, '자료/1차'); assert.equal(out.files, 2)
  // one commit, by the editor, with its marks
  const [msg, an] = (await G.git(f.repo_path, ['log', '-1', '--format=%B%x00%an', 'main'])).split('\0')
  assert.match(msg, /^휴지통으로: 자료\/1차 \(파일 2개\)/)
  assert.match(msg, /^Trash-Path: "자료\/1차"$/m)
  assert.match(msg, /^Trash-Kind: dir$/m)
  assert.equal(an.trim(), editor.name)
  await reindex(await S.folderById(f.id), { cards: false })
  const tree = (await S.tree(await S.folderById(f.id))).map((x) => x.path)
  assert.deepEqual(tree.sort(), ['목차.md', '자료/남김.md'])
  assert.equal(await exists(path.join(f.repo_path, '자료/1차')), false)
  // the folder's trash
  const { items, days } = await TR.folderTrash(f)
  assert.equal(days, 30)
  assert.equal(items.length, 1)
  const it = items[0]
  assert.deepEqual({ path: it.path, name: it.name, dir: it.dir, kind: it.kind, by: it.by, files: it.files, daysLeft: it.daysLeft }, { path: '자료/1차', name: '1차', dir: '자료', kind: 'dir', by: editor.name, files: 2, daysLeft: 30 })
  assert.equal(it.id, out.commit)
  // what it held, and a file's bytes from the version before it went (the preview reads ?ref=<rev>)
  const held = await TR.itemFiles(f, it.id)
  assert.deepEqual(held.files.map((x) => x.path).sort(), ['자료/1차/초안.md', '자료/1차/표.csv'])
  assert.equal((await S.readBlob(f, held.rev, '자료/1차/초안.md')).toString(), '# 초안\n첫 줄\n')
  assert.equal(await S.commitVisible(f, held.rev, viewer), true, 'the version before is on main: members read it')
  // 되살리기: a new commit, at its place
  const back = await TR.restoreItem(f, owner, it.id)
  assert.deepEqual({ to: back.to, beside: back.beside, kind: back.kind, files: back.files }, { to: '자료/1차', beside: false, kind: 'dir', files: 2 })
  const [bmsg] = (await G.git(f.repo_path, ['log', '-1', '--format=%B', 'main'])).split('\0')
  assert.match(bmsg, /^되살리기: 자료\/1차/)
  assert.match(bmsg, new RegExp(`^Restored-From: ${it.id}$`, 'm'))
  assert.equal(await fs.readFile(path.join(f.repo_path, '자료/1차/초안.md'), 'utf8'), '# 초안\n첫 줄\n')
  assert.equal((await G.git(f.repo_path, ['status', '--porcelain'])).trim(), '', 'main is clean')
  assert.equal((await TR.folderTrash(f)).items.length, 0)
  await assert.rejects(TR.restoreItem(f, owner, it.id), (e) => e.status === 409)
  // a file: the same way (S.removeFile — the folder screen's delete — goes to the trash too)
  await S.removeFile(f, owner, '목차.md')
  const file = (await TR.folderTrash(f)).items[0]
  assert.deepEqual({ path: file.path, kind: file.kind, files: file.files }, { path: '목차.md', kind: 'file', files: 1 })
  assert.equal(file.size, Buffer.byteLength('# 목차\n'))
  // nothing that is not there, no .gitattributes, no reference slot
  await assert.rejects(TR.trashPath(f, owner, '없는/것'), (e) => e.status === 404)
  await assert.rejects(TR.trashPath(f, owner, '.gitattributes'), (e) => e.status === 400)
  await assert.rejects(TR.trashPath(f, owner, '../밖'), (e) => e.status === 400)
})

test('TR-I-09 되살릴 자리가 차 있으면 옆에 「(되살림)」 — 파일 · 하위 폴더', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('견적서', { '견적/견적서.md': '# 옛 견적\n', '견적/부록/표.md': '# 표\n' })
  const a = await TR.trashPath(f, owner, '견적/견적서.md')
  const b = await TR.trashPath(f, owner, '견적/부록')
  // the same names are taken again meanwhile
  await put(f, '견적/견적서.md', '# 새 견적\n', editor)
  await put(f, '견적/부록/새 표.md', '# 새 표\n', editor)
  const ra = await TR.restoreItem(f, editor, a.commit)
  assert.deepEqual({ to: ra.to, beside: ra.beside }, { to: '견적/견적서 (되살림).md', beside: true })
  assert.equal(await fs.readFile(path.join(f.repo_path, '견적/견적서 (되살림).md'), 'utf8'), '# 옛 견적\n')
  assert.equal(await fs.readFile(path.join(f.repo_path, '견적/견적서.md'), 'utf8'), '# 새 견적\n', 'the new one is left as it is')
  const rb = await TR.restoreItem(f, editor, b.commit)
  assert.equal(rb.to, '견적/부록 (되살림)')
  assert.equal(await fs.readFile(path.join(f.repo_path, '견적/부록 (되살림)/표.md'), 'utf8'), '# 표\n')
  assert.match((await G.git(f.repo_path, ['log', '-1', '--format=%s', 'main'])).trim(), /^되살리기: 견적\/부록 → 견적\/부록 \(되살림\)$/)
  // a second file of the same name beside: 「(되살림 2)」
  const c = await TR.trashPath(f, owner, '견적/견적서.md')
  await put(f, '견적/견적서.md', '# 세 번째\n', editor)
  assert.equal((await TR.restoreItem(f, owner, c.commit)).to, '견적/견적서 (되살림 2).md')
})

test('TR-I-10 날이 지나면 목록에서만 빠진다 — 되살리기 410, 폴더 이력에는 그대로', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('보관', { '옛 자료.md': '# 옛 자료\n' })
  const x = await TR.trashPath(f, owner, '옛 자료.md')
  const later = Date.now() + 31 * DAY
  assert.equal((await TR.folderTrash(f, { now: later })).items.length, 0)
  const { browse } = TR
  assert.ok(!(await browse(owner, { now: later })).groups.some((g) => g.folder.id === f.id))
  // the restore within the days works; past them it says why
  process.env.PRO_FOLDER_TRASH_DAYS = String(1 / 86400)
  try {
    await new Promise((ok) => setTimeout(ok, 1300))
    await assert.rejects(TR.restoreItem(f, owner, x.commit), (e) => e.status === 410)
  } finally { delete process.env.PRO_FOLDER_TRASH_DAYS }
  // the history still has it: the commit, and the file in the version before
  assert.match(await G.git(f.repo_path, ['log', '--format=%s', 'main']), /휴지통으로: 옛 자료\.md/)
  assert.equal((await G.show(f.repo_path, `${x.commit}^`, '옛 자료.md')).toString(), '# 옛 자료\n')
  // days 0: kept in the list
  process.env.PRO_FOLDER_TRASH_DAYS = '0'
  try {
    const { items, days } = await TR.folderTrash(f, { now: Date.now() + 400 * DAY })
    assert.equal(days, 0); assert.equal(items.length, 1); assert.equal(items[0].daysLeft, null)
  } finally { delete process.env.PRO_FOLDER_TRASH_DAYS }
})

// ---------- over HTTP (routes/folders.js) ----------
const express = (await import('express')).default
const { folderRoutes } = await import('../routes/folders.js')
const PEOPLE = new Map([owner, editor, viewer, outsider].map((u) => [u.id, u]))
const app = express()
app.use(express.json())
app.use('/api', folderRoutes((req, res, next) => {
  const u = PEOPLE.get(String(req.headers['x-test-user'] || ''))
  if (!u) return res.status(401).json({ error: 'sign in' })
  req.user = { ...u }; req.session = { access_token: 'test' }
  next()
}))
const server = app.listen(0)
after(() => server.close())
const base = () => `http://127.0.0.1:${server.address().port}/api`
async function call(u, method, p, body) {
  const r = await fetch(`${base()}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const buf = Buffer.from(await r.arrayBuffer())
  let json = null
  try { json = JSON.parse(buf.toString('utf8')) } catch { /* bytes */ }
  return { status: r.status, body: json, buf, type: r.headers.get('content-type') }
}

test('TR-I-11 권한: 보기 권한은 지우기 · 되살리기 · 휴지통 보기 403, 편집자는 파일만, 둘러보기는 편집할 수 있는 폴더만', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('권한', { '공지.md': '# 공지\n', '내부/메모.md': '# 메모\n' })
  const enc2 = encodeURIComponent
  assert.equal((await call(viewer, 'DELETE', `/folders/${f.slug}/files?path=${enc2('공지.md')}`)).status, 403)
  assert.equal((await call(outsider, 'DELETE', `/folders/${f.slug}/files?path=${enc2('공지.md')}`)).status, 403)
  const del = await call(editor, 'DELETE', `/folders/${f.slug}/files?path=${enc2('내부')}`)
  assert.equal(del.status, 200)
  assert.equal(del.body.trash.kind, 'dir'); assert.equal(del.body.trash.days, 30)
  assert.equal((await call(viewer, 'GET', `/folders/${f.slug}/trash/items`)).status, 403)
  assert.equal((await call(viewer, 'POST', `/folders/${f.slug}/trash/items/${del.body.trash.id}/restore`)).status, 403)
  // the whole folder: an editor is refused, the owner sees whether it may go
  const t = await call(editor, 'POST', `/folders/${f.slug}/trash`)
  assert.equal(t.status, 403)
  const d = await call(owner, 'GET', `/folders/${f.slug}`)
  assert.deepEqual(d.body.trash, { days: 30, why: null }, 'the folder screen carries no warnings (asked when the sheet opens)')
  assert.deepEqual((await call(owner, 'GET', `/folders/${f.slug}/trash/check`)).body, { days: 30, why: null, warn: [] })
  assert.match((await call(editor, 'GET', `/folders/${f.slug}/trash/check`)).body.why, /소유자/)
  assert.equal((await call(editor, 'GET', `/folders/${f.slug}`)).body.trash.why, undefined)
  // 「휴지통 뒤지기」: the viewer's view has no group of this folder; the editor's has it
  assert.ok(!(await call(viewer, 'GET', '/folders/_trash')).body.groups.some((g) => g.folder.slug === f.slug))
  const eb = (await call(editor, 'GET', '/folders/_trash')).body
  assert.ok(eb.groups.some((g) => g.folder.slug === f.slug && g.items[0].path === '내부'))
  assert.ok(!eb.folders.length || eb.folders.every((x) => x.id !== f.id))
  // one folder's trash only (the folder screen's 「휴지통」)
  const only = (await call(editor, 'GET', `/folders/_trash?folder=${f.slug}`)).body
  assert.deepEqual(only.groups.map((g) => g.folder.slug), [f.slug])
  assert.equal((await call(viewer, 'GET', `/folders/_trash?folder=${f.slug}`)).status, 403)
})

test('TR-I-12 HTTP: 지우기 → 휴지통에서 찾기 → 미리 보기 바이트 → 되살리기, 휴지통의 폴더는 소유자만 둘러봄', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('발표', { '발표/본문.md': '# 발표 본문\n둘째 줄\n', '발표/그림.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>', '요약.md': '# 요약\n' })
  const enc2 = encodeURIComponent
  const del = await call(owner, 'DELETE', `/folders/${f.slug}/files?path=${enc2('발표')}`)
  assert.equal(del.status, 200)
  // search by name
  const found = (await call(owner, 'GET', `/folders/_trash?q=${enc2('발표')}`)).body
  const g = found.groups.find((x) => x.folder.slug === f.slug)
  assert.equal(g.items.length, 1)
  const it = g.items[0]
  assert.equal((await call(owner, 'GET', `/folders/_trash?q=${enc2('전혀 없는 이름')}`)).body.groups.some((x) => x.folder.slug === f.slug), false)
  // what it held, and a preview's bytes through the folder's own raw route at the version before it went
  const held = (await call(owner, 'GET', `/folders/${f.slug}/trash/items/${it.id}/files`)).body
  assert.deepEqual(held.files.map((x) => x.path).sort(), ['발표/그림.svg', '발표/본문.md'])
  const bytes = await call(viewer, 'GET', `/folders/${f.slug}/raw?ref=${held.rev}&path=${enc2('발표/본문.md')}`)
  assert.equal(bytes.status, 200)
  assert.equal(bytes.buf.toString('utf8'), '# 발표 본문\n둘째 줄\n')
  // main no longer has it
  assert.equal((await call(owner, 'GET', `/folders/${f.slug}/raw?path=${enc2('발표/본문.md')}`)).status, 404)
  // 되살리기
  const back = await call(owner, 'POST', `/folders/${f.slug}/trash/items/${it.id}/restore`)
  assert.equal(back.status, 200)
  assert.deepEqual({ to: back.body.to, files: back.body.files, beside: back.body.beside }, { to: '발표', files: 2, beside: false })
  assert.equal((await call(owner, 'GET', `/folders/${f.slug}/raw?path=${enc2('발표/본문.md')}`)).buf.toString('utf8'), '# 발표 본문\n둘째 줄\n')
  assert.ok((await call(owner, 'GET', `/folders/${f.slug}/tree`)).body.some((x) => x.path === '발표/본문.md'), 'the index has it again')

  // the whole folder: its owner browses its files, reads one, opens a private copy; nobody else
  const tr = await call(owner, 'POST', `/folders/${f.slug}/trash`)
  assert.equal(tr.status, 200)
  assert.equal(tr.body.daysLeft, 30)
  assert.equal(tr.body.members, undefined, 'who was a member is not handed out')
  assert.equal((await call(editor, 'GET', `/folders/${f.slug}`)).status, 404)
  assert.equal((await call(owner, 'GET', '/folders')).body.some((x) => x.slug === f.slug), false)
  const list = (await call(owner, 'GET', `/folders/_trash?q=${enc2('발표')}`)).body
  const mine = list.folders.find((x) => x.id === f.id)
  assert.ok(mine)
  assert.equal(mine.by.id, owner.id)
  const tree = await call(owner, 'GET', `/folders/_trash/folders/${f.id}/tree`)
  assert.deepEqual(tree.body.files.map((x) => x.path).sort(), ['발표/그림.svg', '발표/본문.md', '요약.md'])
  const one = await call(owner, 'GET', `/folders/_trash/folders/${f.id}/raw?path=${enc2('요약.md')}`)
  assert.equal(one.status, 200); assert.equal(one.buf.toString('utf8'), '# 요약\n')
  const svg = await call(owner, 'GET', `/folders/_trash/folders/${f.id}/raw?path=${enc2('발표/그림.svg')}`)
  assert.match(svg.type, /svg/)
  for (const u of [editor, viewer, outsider]) {
    assert.equal((await call(u, 'GET', `/folders/_trash/folders/${f.id}/tree`)).status, 404)
    assert.equal((await call(u, 'GET', `/folders/_trash/folders/${f.id}/raw?path=${enc2('요약.md')}`)).status, 404)
    assert.equal((await call(u, 'POST', `/folders/_trash/folders/${f.id}/restore`)).status, 404)
    assert.equal((await call(u, 'DELETE', `/folders/_trash/folders/${f.id}?confirm=${f.id}`)).status, 404)
  }
  const pub = await call(owner, 'POST', `/folders/_trash/folders/${f.id}/publish`, { path: '요약.md' })
  if (pub.status === 200) {
    assert.equal(pub.body.private, true); assert.equal(pub.body.editable, false)
    putKeys.push([PS.BUCKET, pub.body.key])
  } else console.warn('(storage not reachable — the private copy was not checked)', pub.status, pub.body?.error)
  // 되살리기 over HTTP, then 「지금 영구 삭제」 needs the confirmation
  const rb = await call(owner, 'POST', `/folders/_trash/folders/${f.id}/restore`)
  assert.equal(rb.status, 200); assert.equal(rb.body.folder.slug, f.slug)
  assert.equal((await call(editor, 'GET', `/folders/${f.slug}`)).body.role, 'editor')
  assert.equal((await call(owner, 'POST', `/folders/${f.slug}/trash`)).status, 200)
  assert.equal((await call(owner, 'DELETE', `/folders/_trash/folders/${f.id}`)).status, 400)
  const gone = await call(owner, 'DELETE', `/folders/_trash/folders/${f.id}?confirm=${f.id}`)
  assert.equal(gone.status, 200)
  assert.equal(await raw(f.id), undefined)
})

// ---------- the review's points (2026-11-30) ----------
const H = await import('../lib/folders/gitHttp.js')
const P = await import('../lib/panelApps/service.js')
const D = await import('../lib/localAgents/devices.js')
const SRC = await import('../lib/folders/sources.js')
const SK = await import('../lib/folders/skills.js')
const objects = async (bucket, prefix) => (await q(`select name from storage.objects where bucket_id=$1 and starts_with(name, $2)`, [bucket, prefix])).map((r) => r.name)
const blobOf = async (f, p) => (await G.git(f.repo_path, ['rev-parse', `main:${p}`])).trim()

test('TR-I-13 휴지통에 있는 동안 git HTTP 404 · 패널 앱은 목록에서 빠지고 열면 404 · PC 동기화 거절, 되살리면 돌아옴', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('동기화', { '규칙.md': '# 규칙\n' })
  // git over HTTP (a token for this folder)
  const gapp = express()
  gapp.use('/api/git', H.gitRoutes())
  const gs = await new Promise((ok) => { const x = gapp.listen(0, '127.0.0.1', () => ok(x)) })
  const refs = () => fetch(`http://127.0.0.1:${gs.address().port}/api/git/${f.id}.git/info/refs?service=git-upload-pack`, { headers: { authorization: `Bearer ${H.mintToken({ folderId: f.id })}` } })
  // a panel app in it
  const [app] = await q(`insert into pro_panel_apps (folder_id, title, def_path, sheet_path, def) values ($1,'견적 대장','apps/견적.panel.json','apps/견적.xlsx',$2) returning id`, [f.id, { kind: 'sheet', fields: [] }])
  // a computer that uploads it (a champion folder's source)
  const [d] = await q(`insert into pro_local_devices (tenant_id, user_id, name, token_hash) values ($1,$2,'정하윤의 맥',$3) returning *`, [TENANT, owner.id, crypto.randomBytes(16).toString('hex')])
  await q(`update pro_folders set settings = settings || '{"champion": {"by": "x"}}'::jsonb where id=$1`, [f.id])
  await q(`insert into pro_folder_sources (tenant_id, folder_id, user_id, device_id, label, branch) values ($1,$2,$3,$4,'규칙',$5)`, [TENANT, f.id, owner.id, d.id, SRC.branchOf(d.id)])
  const claims = H.verifyToken(H.mintToken({ tenant: TENANT, folderId: f.id, push: SRC.prefixOf(d.id), scope: 'sync', device: d.id, hours: 1 }))
  const link = { id: d.id, tenant: TENANT, userId: owner.id, name: d.name, sent: [], send(m) { this.sent.push(m); return true } }
  try {
    assert.equal((await refs()).status, 200)
    assert.ok((await P.listApps(owner, { all: true })).some((a) => a.id === app.id))
    assert.equal(await D.syncAccess(claims, { push: true }), null)
    await TR.trashFolder(await S.folderById(f.id), owner, 'owner')
    assert.equal((await refs()).status, 404, 'git HTTP: no such folder')
    assert.ok(!(await P.listApps(owner, { all: true })).some((a) => a.id === app.id), 'the panel app leaves the list')
    await assert.rejects(P.appFor(owner, app.id), (e) => e.status === 404, 'opening it: 404, not a 500')
    assert.match(String(await D.syncAccess(claims, { push: false })), /not shared/)
    assert.match(String(await D.syncAccess(claims, { push: true })), /editor|not shared/)
    await SRC.receive(link, { type: 'sync:token', folderId: f.id })
    assert.deepEqual(link.sent.at(-1), { type: 'sync:refused', folderId: f.id, why: 'no_folder' })
    await TR.restoreFolder(f.id, owner)
    assert.equal((await refs()).status, 200)
    assert.ok((await P.listApps(owner, { all: true })).some((a) => a.id === app.id))
    assert.equal(await D.syncAccess(claims, { push: true }), null)
  } finally { gs.close() }
})

test('TR-I-14 채팅 파일 카드의 사본은 휴지통에 갈 때 · 영구 삭제 전에 되살리고, 영구 삭제는 저장소의 사본(공개 · 수정본 · 비공개)까지 지운다', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('정리한 첨부', { '계약서.md': '# 계약서\n한빛상사 계약 조건\n', '견적.md': '# 견적\n단가 표\n' })
  const [th] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','첨부 정리') returning id`, [owner.id])
  // a card whose own copy went once the folder held the same content (storageCopies.js): its address as it was, then gone
  const card = async (p) => {
    const key = `pgpt-pro/${owner.id}/att/${crypto.randomUUID()}.md`
    putKeys.push(['files', key])
    const url = `${(await import('../config.js')).config.supabaseUrl}/storage/v1/object/public/files/${key}`
    const filed = { slug: f.slug, name: f.name, path: p, folderId: f.id, blob: await blobOf(f, p), url, at: new Date(Date.now() - 40 * DAY).toISOString() }
    const [m] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'assistant','file',$2) returning id`,
      [th.id, { name: p, type: 'text/markdown', copyGone: { at: new Date().toISOString(), why: 'filed' }, filing: { filed } }])
    return { id: m.id, key }
  }
  const one = await card('계약서.md')
  // what the folder keeps in storage: a shared copy, an editor's saved copy, a private copy
  const pub = await S.publishBlob(f, '견적.md', await blobOf(f, '견적.md'))
  const priv = await S.publishBlob(f, '계약서.md', await blobOf(f, '계약서.md'), { private: true })
  const edited = `pgpt-pro/folders/${f.id}/edited-quote_1.docx`
  await admin.storage.from('files').upload(edited, Buffer.from('edited'), { upsert: true })
  assert.equal((await objects('files', `pgpt-pro/folders/${f.id}/`)).length, 2, 'a shared copy and an edited copy')
  assert.equal((await objects(PS.BUCKET, `${PS.folderDir({ tenant: TENANT, folderId: f.id })}/`)).length, 1)
  void pub; void priv
  // the trash: the warning says it, the card gets its copy back and opens on its own
  assert.ok((await TR.trashWarnings(f, owner)).some((w) => /파일 카드 1개/.test(w)))
  await TR.trashFolder(await S.folderById(f.id), owner, 'owner')
  const [c1] = await q('select content from pro_messages where id=$1', [one.id])
  assert.equal(c1.content.copyGone, undefined)
  assert.match(c1.content.url, new RegExp(one.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  const { data } = await admin.storage.from('files').download(one.key)
  assert.equal(Buffer.from(await data.arrayBuffer()).toString(), '# 계약서\n한빛상사 계약 조건\n')
  // the storage sweep leaves a card whose folder is in the trash alone (its folder holds nothing for it)
  const { removableCopies } = await import('../lib/storageCopies.js')
  await q(`update pro_messages set content = jsonb_set(content, '{filing,filed,url}', to_jsonb(content->>'url')) where id=$1`, [one.id])
  assert.ok(!(await removableCopies({ users: [owner.id] })).some((c) => c.id === one.id))
  // a card that lost its copy while the folder was in the trash: back before it goes for good
  const two = await card('견적.md')
  const gone = await TR.purgeNow(f.id, owner, f.id)
  assert.equal(gone.id, f.id)
  const [c2] = await q('select content from pro_messages where id=$1', [two.id])
  assert.equal(c2.content.copyGone, undefined)
  assert.ok(c2.content.url.includes(two.key))
  assert.ok((await objects('files', two.key)).length === 1)
  // the folder's copies in storage are gone
  assert.deepEqual(await objects('files', `pgpt-pro/folders/${f.id}/`), [])
  assert.deepEqual(await objects(PS.BUCKET, `${PS.folderDir({ tenant: TENANT, folderId: f.id })}/`), [])
  // its own storage copies failing to go: the purge waits (the folder stays in the trash, nothing of it lost); only the sweep counts tries
  // (「지금 영구 삭제」 clicks never do), and after PURGE_TRIES failed sweeps only that cleanup is relaxed: the copy is left, the folder goes
  const g = await folderWith('저장소 실패', { 'a.md': `# a ${hex()}\n` })
  await S.publishBlob(g, 'a.md', await blobOf(g, 'a.md'))
  await TR.trashFolder(g, owner, 'owner')
  const due = Date.now() + 31 * DAY
  const real = TR.deps.remove
  TR.deps.remove = async () => ({ error: { message: 'storage is down' } })
  try {
    for (let i = 0; i < 4; i++) await assert.rejects(TR.purgeNow(g.id, owner, g.id), (e) => e.status === 503)
    assert.equal((await raw(g.id)).settings.trash.tries, undefined, 'clicks do not count')
    assert.equal((await raw(g.id)).settings.trash.purging, undefined, 'the mark is cleared after a failure')
    assert.ok(await exists(g.repo_path), 'its repository where it was')
    for (let i = 1; i <= TR.PURGE_TRIES; i++) {
      assert.equal((await TR.sweepTrash({ now: due })).removed.some((x) => x.id === g.id), false)
      assert.equal((await raw(g.id)).settings.trash.tries, i, 'one try a sweep')
    }
    const last = await TR.sweepTrash({ now: due })
    const x = last.removed.find((r) => r.id === g.id)
    assert.ok(x, 'relaxed: the folder goes'); assert.equal(x.left, 1)
    assert.equal(await raw(g.id), undefined)
    assert.equal(await exists(g.repo_path), false)
  } finally { TR.deps.remove = real }
  const leftKeys = await objects('files', `pgpt-pro/folders/${g.id}/`)
  assert.equal(leftKeys.length, 1, 'the copy that could not be removed is left')
  leftKeys.forEach((k) => putKeys.push(['files', k]))
  // a filed card that cannot get its own copy back: never relaxed — the folder is not purged (however many sweeps), the card opens all along
  // (from the trashed folder, for its person), and once storage takes the copy the folder goes and the card opens from its own copy
  const h = await folderWith('카드 실패', { 'b.md': `# b ${hex()}\n` })
  const hk = `pgpt-pro/${owner.id}/att/${crypto.randomUUID()}.md`
  putKeys.push(['files', hk])
  const [hm] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'assistant','file',$2) returning id`,
    [th.id, { name: 'b.md', copyGone: { at: new Date().toISOString(), why: 'filed' }, filing: { filed: { folderId: h.id, slug: h.slug, name: h.name, path: 'b.md', blob: await blobOf(h, 'b.md'), url: `${(await import('../config.js')).config.supabaseUrl}/storage/v1/object/public/files/${hk}` } } }])
  const { openFileCard } = await import('../lib/fileCards.js')
  const realUp = TR.deps.upload
  TR.deps.upload = async () => ({ error: { message: 'storage is down' } })
  try {
    await TR.trashFolder(await S.folderById(h.id), owner, 'owner')
    await assert.rejects(TR.purgeNow(h.id, owner, h.id), (e) => e.status === 503 && e.code === 'trash_cards')
    for (let i = 0; i < TR.PURGE_TRIES + 2; i++) assert.equal((await TR.sweepTrash({ now: due })).removed.some((r) => r.id === h.id), false)
    assert.ok((await raw(h.id)).settings.trash.tries >= TR.PURGE_TRIES, 'tried and counted — still never relaxed for the card')
    await assert.rejects(TR.purgeNow(h.id, owner, h.id), (e) => e.code === 'trash_cards')
    assert.ok(await raw(h.id), 'not purged'); assert.ok(await exists(h.repo_path))
    const open = await openFileCard(owner, hm.id)
    assert.equal(open.fromFolder.trashed, true)
    assert.match(await (await fetch(open.url)).text(), /^# b /, 'the card opens meanwhile, from the trashed folder')
    await assert.rejects(openFileCard(editor, hm.id), (e) => e.status === 404, 'nobody else\'s card')
  } finally { TR.deps.upload = realUp }
  assert.ok((await TR.sweepTrash({ now: due })).removed.some((r) => r.id === h.id), 'storage back: it goes')
  const [hc] = await q('select content from pro_messages where id=$1', [hm.id])
  assert.equal(hc.content.copyGone, undefined)
  assert.ok(hc.content.url.includes(hk))
  assert.match(await (await fetch((await openFileCard(owner, hm.id)).url)).text(), /^# b /, 'and opens from its own copy after')
})

test('TR-I-21 영구 삭제는 다른 곳이 아직 가리키는 사본은 남긴다 — 「내 PC」 실행의 파일 카드(공개 · 비공개)와 메신저 공유는 계속 열린다', { skip: !db && 'no database' }, async () => {
  const { config } = await import('../config.js')
  const f = await folderWith('내 PC 결과', { '보고서.md': '# 보고서\n결과 정리\n', '내부.md': '# 내부\n', '버려도 됨.md': '# x\n' })
  const [th] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project','한빛상사 보고') returning id`, [owner.id])
  // a 「내 PC」 run's card at the folder's shared copy, another at its private copy (localAgents/chat.js fileCards), a messenger share of a third
  const pub = await S.publishBlob(f, '보고서.md', await blobOf(f, '보고서.md'))
  const priv = await S.publishBlob(f, '내부.md', await blobOf(f, '내부.md'), { private: true })
  const [c1] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [th.id, { name: '보고서.md', url: pub.url, localRun: { folder: f.name, path: '보고서.md' } }])
  const [c2] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [th.id, { name: '내부.md', private: { key: priv.key }, localRun: { folder: f.name, path: '내부.md' } }])
  const shared = await S.publishBlob(f, '버려도 됨.md', await blobOf(f, '버려도 됨.md'), { private: true })
  const [sh] = await q(`insert into pro_shares (tenant_id, owner_id, recipient_id, name, bucket, object_key) values ($1,$2,$3,'버려도 됨.md',$4,$5) returning id`, [TENANT, owner.id, editor.id, PS.BUCKET, shared.key])
  // an unnamed copy (an opening nobody kept): goes
  const loose = `pgpt-pro/folders/${f.id}/${'0'.repeat(40)}.md`
  await admin.storage.from('files').upload(loose, Buffer.from('loose'), { upsert: true })
  const named = await TR.namedKeys([pub.url.split('/files/')[1], priv.key, shared.key, loose])
  assert.equal(named.size, 3)
  await TR.trashFolder(await S.folderById(f.id), owner, 'owner')
  const out = await TR.purgeNow(f.id, owner, f.id)
  assert.equal(out.id, f.id)
  // the cards still open: the shared copy at its address, the private one by a signed address
  const { openFileCard } = await import('../lib/fileCards.js')
  const o1 = await openFileCard(owner, c1.id)
  assert.equal(await (await fetch(o1.url)).text(), '# 보고서\n결과 정리\n')
  const o2 = await openFileCard(owner, c2.id)
  assert.equal(await (await fetch(o2.url)).text(), '# 내부\n')
  // the share's object is there
  const { data } = await admin.storage.from(PS.BUCKET).download(shared.key)
  assert.equal(Buffer.from(await data.arrayBuffer()).toString(), '# x\n')
  // the loose copy went
  assert.deepEqual(await objects('files', loose), [])
  for (const [b, k] of [['files', pub.url.split('/files/')[1]], [PS.BUCKET, priv.key], [PS.BUCKET, shared.key]]) putKeys.push([b, k])
  await q('delete from pro_shares where id=$1', [sh.id])
  void config
})

test('TR-I-22 묘비: 이름의 시각으로 나이를 재고, 행이 남아 있으면 지우지 않고 제자리로 돌려놓는다 · 영구 삭제는 휴지통 잠금 안에서', { skip: !db && 'no database' }, async () => {
  // a tombstone a purge left (removing it failed): young — kept; old — removed (its row is gone)
  const f = await folderWith('묘비 나이', { 'a.md': '# a\n' })
  await TR.trashFolder(f, owner, 'owner')
  const realRm = TR.deps.rm
  TR.deps.rm = async () => { throw new Error('rm failed (test)') }
  try { await TR.purgeNow(f.id, owner, f.id) } finally { TR.deps.rm = realRm }
  const name = (await fs.readdir(TR.tombRoot())).find((n) => TR.tombOf(n)?.id === f.id)
  assert.ok(name, 'the tombstone carries the folder id and the time')
  assert.ok(Date.now() - TR.tombOf(name).at < 60_000)
  assert.deepEqual(await TR.dropTombs({ olderThan: 60_000 }), { removed: 0, back: 0 }, 'young: kept')
  assert.ok(await exists(path.join(TR.tombRoot(), name)))
  assert.equal((await TR.dropTombs({ olderThan: 0 })).removed >= 1, true)
  assert.equal(await exists(path.join(TR.tombRoot(), name)), false)
  // a purge that stopped between the move and its commit (its row is still there): the sweep puts the repository back
  const g = await folderWith('멈춘 영구 삭제', { '중요.md': '# 남아야 함\n' })
  await TR.trashFolder(g, owner, 'owner')
  await fs.mkdir(TR.tombRoot(), { recursive: true })
  const stuck = path.join(TR.tombRoot(), TR.tombName(g, Date.now() - 20 * 60_000))
  await fs.rename(g.repo_path, stuck)
  const r = await TR.dropTombs()
  assert.equal(r.back, 1)
  assert.equal(await exists(stuck), false)
  await TR.restoreFolder(g.id, owner)
  assert.equal(await fs.readFile(path.join(g.repo_path, '중요.md'), 'utf8'), '# 남아야 함\n')
  // 「지금 영구 삭제」 waits for the trash's lock (a sweep running), then says so
  const h = await folderWith('잠금', { 'c.md': '# c\n' })
  await TR.trashFolder(h, owner, 'owner')
  const c = await pool.connect()
  try {
    await c.query('select pg_advisory_lock(hashtext($1))', [`pgpt-lite/folder-trash/${TENANT}`])
    await assert.rejects(TR.purgeNow(h.id, owner, h.id, { wait: 300 }), (e) => e.status === 409 && e.code === 'trash_busy')
    assert.ok(await raw(h.id))
  } finally { await c.query('select pg_advisory_unlock(hashtext($1))', [`pgpt-lite/folder-trash/${TENANT}`]); c.release() }
  assert.equal((await TR.purgeNow(h.id, owner, h.id)).id, h.id)
})

test('TR-I-23 되살리기가 먼저 잡으면 영구 삭제는 아무것도 지우지 않는다(카드 · 저장소 사본 그대로)', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('경합', { 'a.md': `# a ${hex()}\n` })
  await S.publishBlob(f, 'a.md', await blobOf(f, 'a.md'))
  await TR.trashFolder(f, owner, 'owner')
  const before = await objects('files', `pgpt-pro/folders/${f.id}/`)
  assert.equal(before.length, 1)
  // a restore holds the row; the purge waits for it, then finds the folder back
  const c = await pool.connect()
  let purging
  try {
    await c.query('begin')
    await c.query('select id from pro_folders where id=$1 for update', [f.id])
    purging = TR.purge(f.id)
    await new Promise((ok) => setTimeout(ok, 400))
    await c.query(`update pro_folders set settings = settings - 'trash' where id=$1`, [f.id])
    await c.query('commit')
  } finally { c.release() }
  assert.equal(await purging, null)
  assert.deepEqual(await objects('files', `pgpt-pro/folders/${f.id}/`), before, 'its copies are untouched')
  assert.ok(await exists(f.repo_path))
})

test('TR-I-15 영구 삭제는 저장소를 묘비 자리로 먼저 옮긴다 — 지우기가 실패해도 같은 slug 의 새 폴더는 깨끗하다', { skip: !db && 'no database' }, async () => {
  const slug = `trash-reuse-${hex()}`
  const f = await S.createFolder(owner, { name: `한빛상사 재사용 ${hex()}`, slug })
  assert.equal(f.slug, slug)
  await put(f, '비밀 메모.md', '# 지운 폴더의 내용\n')
  await TR.trashFolder(await S.folderById(f.id), owner, 'owner')
  const real = TR.deps.rm
  TR.deps.rm = async () => { throw new Error('rm failed (test)') }
  try { assert.equal((await TR.purgeNow(f.id, owner, f.id)).id, f.id) } finally { TR.deps.rm = real }
  assert.equal(await raw(f.id), undefined)
  assert.equal(await exists(f.repo_path), false, 'moved off its place even though removing it failed')
  const tombs = await fs.readdir(TR.tombRoot())
  assert.ok(tombs.some((t) => t.startsWith(`${slug}-`)))
  // the same slug again: a clean repository — none of the old files or history
  const again = await S.createFolder(owner, { name: `한빛상사 새 폴더 ${hex()}`, slug })
  assert.equal(again.slug, slug)
  assert.equal(await exists(path.join(again.repo_path, '비밀 메모.md')), false)
  assert.equal((await G.git(again.repo_path, ['rev-list', '--count', 'main'])).trim(), '1')
  // something left on the disk where a slug's repository would go: that slug is not used
  const left = `trash-left-${hex()}`
  await fs.mkdir(path.join(S.foldersRoot(), left), { recursive: true })
  await fs.writeFile(path.join(S.foldersRoot(), left, '남은 파일.md'), 'x')
  const other = await S.createFolder(owner, { name: `한빛상사 남은 자리 ${hex()}`, slug: left })
  assert.equal(other.slug, `${left}-2`)
  assert.equal(await S.slugTaken(left), true)
  // the next sweep removes the tombstone
  assert.ok((await TR.dropTombs({ olderThan: 0 })).removed >= 1)
  assert.ok(!(await fs.readdir(TR.tombRoot())).some((t) => t.startsWith(`${slug}-`)))
  // a purge that fails after the move puts the repository back (the row stays)
  const h = await S.createFolder(owner, { name: `한빛상사 되돌림 ${hex()}` })
  await TR.trashFolder(h, owner, 'owner')
  const realRename = TR.deps.rename
  TR.deps.rename = async () => { throw new Error('rename failed (test)') }
  try { await assert.rejects(TR.purgeNow(h.id, owner, h.id)) } finally { TR.deps.rename = realRename }
  assert.ok(await raw(h.id)); assert.ok(await exists(h.repo_path))
})

test('TR-I-16 스킬 폴더를 만들 때 휴지통에 있는 폴더의 slug · 저장소는 건드리지 않는다', { skip: !db && 'no database' }, async () => {
  const name = `trash-skill-${hex()}`
  const f = await S.createFolder(owner, { name: `한빛상사 스킬 자리 ${hex()}`, slug: `skill-${name}` })
  await put(f, '내 메모.md', '# 내 메모\n')
  const head = await G.head(f.repo_path, 'main')
  await TR.trashFolder(await S.folderById(f.id), owner, 'owner')
  const src = path.join(ROOT, `skill-src-${hex()}`)
  await fs.mkdir(src, { recursive: true })
  await fs.writeFile(path.join(src, 'SKILL.md'), '---\nname: x\ndescription: 견적 규칙\n---\n# 견적 규칙\n')
  const sk = await SK.ensureSkillFolder(name, { fromDir: src })
  assert.notEqual(sk.slug, f.slug)
  assert.notEqual(sk.repo_path, f.repo_path)
  assert.equal(await G.head(f.repo_path, 'main'), head, 'the trashed folder\'s history is untouched')
  assert.equal(await exists(path.join(f.repo_path, 'SKILL.md')), false)
  assert.equal(await exists(path.join(f.repo_path, '내 메모.md')), true)
})

test('TR-I-17 설정 바꾸기는 지금의 설정에 더하고, 그사이 휴지통에 간 폴더는 404', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('설정')
  await q(`update pro_folders set settings = settings || '{"gc": {"at": "x"}}'::jsonb where id=$1`, [f.id])
  const stale = await S.folderById(f.id)
  // (a request read the folder; meanwhile it went to the trash)
  await TR.trashFolder(stale, owner, 'owner')
  await assert.rejects(S.patchFolder(stale, { set: { fulltext: true } }), (e) => e.status === 404)
  assert.ok((await raw(f.id)).settings.trash, 'the trash mark stays')
  await TR.restoreFolder(f.id, owner)
  // over HTTP: only what was asked changes
  await q(`update pro_folders set settings = settings || '{"note": "kept"}'::jsonb where id=$1`, [f.id])
  assert.equal((await call(owner, 'PATCH', `/folders/${f.slug}`, { fulltext: true })).status, 200)
  assert.equal((await call(owner, 'PATCH', `/folders/${f.slug}`, { template: true })).status, 200)
  let st = (await raw(f.id)).settings
  assert.equal(st.fulltext, true); assert.equal(st.note, 'kept'); assert.ok(st.gc); assert.ok(st.template)
  assert.equal((await call(owner, 'PATCH', `/folders/${f.slug}`, { template: false })).status, 200)
  st = (await raw(f.id)).settings
  assert.equal(st.template, undefined); assert.equal(st.note, 'kept')
})

test('TR-I-18 되살리기가 중간에 실패하면 반쯤 남는 것이 없다, 디스크의 파일이 막은 자리는 옆에', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('되살리기 실패', { '자료/메모.md': '# 메모\n', '둘째/표.md': '# 표\n' })
  const it = await TR.trashPath(f, owner, '자료')
  const head = await G.head(f.repo_path, 'main')
  const real = TR.deps.git
  for (const step of ['checkout', 'commit']) {
    TR.deps.git = (repo, args, o) => (args.includes(step) ? Promise.reject(new Error(`${step} failed (test)`)) : real(repo, args, o))
    try { await assert.rejects(TR.restoreItem(f, owner, it.commit), /failed \(test\)/) } finally { TR.deps.git = real }
    assert.equal(await G.head(f.repo_path, 'main'), head, `${step}: main where it was`)
    assert.equal((await G.git(f.repo_path, ['status', '--porcelain'])).trim(), '', `${step}: index and disk clean`)
    assert.equal(await exists(path.join(f.repo_path, '자료')), false, `${step}: nothing on the disk`)
    assert.equal((await TR.folderTrash(f)).items.length, 1, `${step}: still in the trash`)
  }
  assert.equal((await TR.restoreItem(f, owner, it.commit)).to, '자료')
  // a file on the disk (not in git) where its folder would be: beside, at the top
  const b = await TR.trashPath(f, owner, '둘째/표.md')
  await fs.writeFile(path.join(f.repo_path, '둘째'), 'a stray file')
  try {
    const r = await TR.restoreItem(f, owner, b.commit)
    assert.equal(r.to, '표 (되살림).md')
    assert.equal(await fs.readFile(path.join(f.repo_path, '표 (되살림).md'), 'utf8'), '# 표\n')
  } finally { await fs.rm(path.join(f.repo_path, '둘째'), { force: true }) }
})

test('TR-I-19 휴지통 표시는 서버의 휴지통 이름으로 만든 커밋의 마지막 문단만 — 꾸민 커밋 · 줄바꿈 이름으로 끼운 표시는 무시', { skip: !db && 'no database' }, async () => {
  const f = await folderWith('표시', { 'victim.md': '# 남아 있어야 할 파일\n', '꾸밈.md': '# 꾸밈\n' })
  // a person's own commit that says it went to the trash: not an item
  await fs.rm(path.join(f.repo_path, '꾸밈.md'))
  await G.commitAll(f.repo_path, '지우기\n\nTrash-Path: "꾸밈.md"\nTrash-Kind: file', { name: editor.name, email: editor.email })
  assert.equal((await TR.folderTrash(f)).items.length, 0)
  // a file name with line breaks that would write a mark of its own into the message
  const evil = 'evil\n\nTrash-Path: "victim.md"\nTrash-Kind: file'
  await fs.writeFile(path.join(f.repo_path, evil), 'x')
  await S.commitMain(f, { name: owner.name, email: owner.email }, 'odd name')
  const out = await TR.trashPath(f, owner, evil)
  const body = await G.git(f.repo_path, ['log', '-1', '--format=%B', out.commit])
  assert.equal(body.split('\n')[0], '휴지통으로: evil??Trash-Path: "victim.md"?Trash-Kind: file', 'the subject keeps the name on one line')
  assert.deepEqual(TR.trailersOf(body), { 'Trash-Path': JSON.stringify(evil), 'Trash-Kind': 'file' })
  assert.equal((await G.git(f.repo_path, ['log', '-1', '--format=%ce', out.commit])).trim(), TR.TRASH_COMMITTER.email)
  assert.equal((await G.git(f.repo_path, ['log', '-1', '--format=%an', out.commit])).trim(), owner.name, 'the person stays the author')
  assert.ok(!(await TR.folderTrash(f)).items.some((x) => x.path === 'victim.md'))
  await assert.rejects(TR.restoreItem(f, owner, (await G.git(f.repo_path, ['rev-parse', 'HEAD~2'])).trim()), (e) => e.status === 404, 'the person\'s commit is no item')
  assert.equal(await exists(path.join(f.repo_path, 'victim.md')), true)
})

test('TR-I-20 프로젝트의 폴더가 휴지통에 있는 동안 그 연결은 그대로(다른 폴더로 덮어쓰지 않음), 남의 진행 중인 변형은 미리 경고', { skip: !db && 'no database' }, async () => {
  const TF = await import('../lib/folders/threadFolders.js')
  const f = await folderWith('프로젝트 폴더', { '계획.md': '# 계획\n' })
  const other = await folderWith('다른 폴더')
  const [th] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project','한빛상사 제안') returning *`, [owner.id])
  await TF.linkProject(owner, th, f)
  // 서하린's variation in progress: said before the folder goes
  await S.createVariation(f, { title: '서하린의 수정안', holder: { type: 'user', id: editor.id, name: editor.name }, createdBy: editor.id })
  const warn = await TR.trashWarnings(f, owner)
  assert.ok(warn.some((w) => w.includes('서하린') && w.includes('변형 1개')), warn.join(' / '))
  assert.ok((await call(owner, 'GET', `/folders/${f.slug}/trash/check`)).body.warn.some((w) => w.includes('서하린')))
  await TR.trashFolder(f, owner, 'owner')
  await assert.rejects(TF.attach(owner, th, other.slug), (e) => e.status === 409)
  await assert.rejects(TF.linkProject(owner, th, other), (e) => e.status === 409)
  const [l] = await q('select folder_id, mode from pro_thread_folders where thread_id=$1', [th.id])
  assert.deepEqual({ folder: l.folder_id, mode: l.mode }, { folder: f.id, mode: 'project' })
  await TR.restoreFolder(f.id, owner)
  assert.equal((await TF.linkOf(th.id))?.slug, f.slug)
})

test('TR-I-24 git 으로 올린 커밋이 서버의 휴지통 이름으로 만든 것이라고 하면 올리기를 거절한다', { skip: !db && 'no database' }, async () => {
  const { execFile } = await import('node:child_process')
  const f = await folderWith('git 올리기', { '규칙.md': '# 규칙\n' })
  const gapp = express()
  gapp.use('/api/git', H.gitRoutes())
  const gs = await new Promise((ok) => { const x = gapp.listen(0, '127.0.0.1', () => ok(x)) })
  const gitc = (cwd, args, env = {}) => new Promise((resolve) => execFile('git', ['-c', 'credential.helper=', '-c', 'user.name=서하린', '-c', 'user.email=trash-editor@example.test', ...args],
    { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env } }, (e, stdout, stderr) => resolve({ code: e ? e.code || 1 : 0, stdout, stderr })))
  try {
    const auth = ['-c', `http.extraHeader=Authorization: Bearer ${H.mintToken({ folderId: f.id })}`]
    const dir = path.join(ROOT, `clone-${hex()}`)
    assert.equal((await gitc(ROOT, [...auth, 'clone', '-q', `http://127.0.0.1:${gs.address().port}/api/git/${f.id}.git`, dir])).code, 0)
    await fs.rm(path.join(dir, '규칙.md'))
    await gitc(dir, ['commit', '-qam', `지우기\n\nTrash-Path: "규칙.md"\nTrash-Kind: file`], { GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: TR.TRASH_COMMITTER.email })
    const r = await gitc(dir, [...auth, 'push', 'origin', 'HEAD:refs/heads/pgpt-agent/forged'])
    assert.notEqual(r.code, 0, 'refused')
    assert.equal(await G.branchExists(f.repo_path, 'pgpt-agent/forged'), false)
    // the same change in the person's own name goes up
    await gitc(dir, ['commit', '-q', '--amend', '--reset-author', '-m', '규칙 지우기'], { GIT_COMMITTER_NAME: '서하린', GIT_COMMITTER_EMAIL: 'trash-editor@example.test' })
    const ok = await gitc(dir, [...auth, 'push', 'origin', 'HEAD:refs/heads/pgpt-agent/mine'])
    assert.equal(ok.code, 0, ok.stderr)
    assert.equal(await G.branchExists(f.repo_path, 'pgpt-agent/mine'), true)
  } finally { gs.close() }
})

test('TR-I-25 영구 삭제 중(표시)에는 되살리기가 기다리지 않고 거절되고, 오래된 표시는 무시 · 저장소가 없으면 묘비에서 되찾거나 거절', { skip: !db && 'no database' }, async () => {
  // a restore while the purge clears the copies (no lock held then): refused at once, not hanging
  const f = await folderWith('정리 중', { 'a.md': `# a ${hex()}\n` })
  await S.publishBlob(f, 'a.md', await blobOf(f, 'a.md'))
  await TR.trashFolder(f, owner, 'owner')
  const real = TR.deps.remove
  let during = null
  TR.deps.remove = async (b, keys) => {
    const t0 = Date.now()
    during = await TR.restoreFolder(f.id, owner).then(() => ({ ok: true }), (e) => e)
    during.ms = Date.now() - t0
    return real(b, keys)
  }
  try { assert.equal((await TR.purgeNow(f.id, owner, f.id)).id, f.id) } finally { TR.deps.remove = real }
  assert.equal(during.status, 409); assert.equal(during.code, 'trash_purging'); assert.match(during.message, /영구 삭제 중/)
  assert.ok(during.ms < 3000, 'answered at once')
  // a mark a purge left when it stopped (older than PURGING_MS): restoring works
  const g = await folderWith('멈춘 표시', { 'b.md': '# b\n' })
  await TR.trashFolder(g, owner, 'owner')
  await q(`update pro_folders set settings = jsonb_set(settings, '{trash,purging}', $2::jsonb) where id=$1`, [g.id, { at: new Date().toISOString(), token: 'x' }])
  await assert.rejects(TR.restoreFolder(g.id, owner), (e) => e.code === 'trash_purging')
  await q(`update pro_folders set settings = jsonb_set(settings, '{trash,purging}', $2::jsonb) where id=$1`, [g.id, { at: new Date(Date.now() - TR.PURGING_MS - 60_000).toISOString(), token: 'x' }])
  await TR.restoreFolder(g.id, owner)
  // its repository in a tombstone (a purge that stopped after the move): it comes back with the restore
  const h = await folderWith('묘비에서', { '중요.md': '# 중요\n' })
  await TR.trashFolder(h, owner, 'owner')
  await fs.mkdir(TR.tombRoot(), { recursive: true })
  await fs.rename(h.repo_path, path.join(TR.tombRoot(), TR.tombName(h)))
  await TR.restoreFolder(h.id, owner)
  assert.equal(await fs.readFile(path.join(h.repo_path, '중요.md'), 'utf8'), '# 중요\n')
  // neither: refused, still in the trash
  const k = await folderWith('저장소 없음', { 'c.md': '# c\n' })
  await TR.trashFolder(k, owner, 'owner')
  await fs.rm(k.repo_path, { recursive: true, force: true })
  await assert.rejects(TR.restoreFolder(k.id, owner), (e) => e.status === 409 && e.code === 'trash_repository')
  assert.ok((await raw(k.id)).settings.trash)
})

test('TR-I-26 일괄 반영은 서버의 휴지통 이름으로 만든 커밋이 든 변형을 받지 않는다', { skip: !db && 'no database' }, async () => {
  const M = await import('../lib/folders/merge.js')
  const f = await folderWith('반영 위조', { '규칙.md': '# 규칙\n', '남김.md': '# 남김\n' })
  const v = await S.createVariation(f, { title: '위조한 지우기', holder: { type: 'user', id: editor.id, name: editor.name }, createdBy: editor.id })
  // (a commit on the variation's branch with the trash's committer — as a workroom's own git could make)
  const wt = path.join(ROOT, `wt-${hex()}`)
  await G.git(f.repo_path, ['worktree', 'add', '-q', wt, v.branch])
  await fs.rm(path.join(wt, '규칙.md'))
  await G.git(wt, [...G.who(editor.name, editor.email), 'commit', '-qam', '지우기\n\nTrash-Path: "규칙.md"\nTrash-Kind: file'], { env: { GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: TR.TRASH_COMMITTER.email } })
  await G.git(f.repo_path, ['worktree', 'remove', '--force', wt])
  await q(`update pro_folder_variations set status='ready', head_commit=$2 where id=$1`, [v.id, await G.head(f.repo_path, `refs/heads/${v.branch}`)])
  const head = await G.head(f.repo_path, 'main')
  const r = await M.start(f, owner, [v.id], 'stop', { role: 'owner' }).then((x) => x, (e) => e)
  assert.equal(r.status, 409, JSON.stringify(r).slice(0, 200)); assert.match(r.message, /휴지통 이름/)
  assert.equal(await G.head(f.repo_path, 'main'), head, 'main untouched')
  assert.equal((await TR.folderTrash(f)).items.length, 0)
  // (put away as 「그만두기」 does: its worktree gone, the integration aborted)
  const [ig] = await q('select status, worktree_path from pro_folder_integrations where folder_id=$1 order by created_at desc limit 1', [f.id])
  assert.deepEqual({ status: ig.status, worktree: ig.worktree_path }, { status: 'aborted', worktree: null })
  assert.equal((await G.worktrees(f.repo_path)).length, 1, 'no integration worktree left')
})

// a chat file card whose own copy went because this folder held its content (storageCopies.js), for the tests below
async function filedCard(f, p, { thread }) {
  const key = `pgpt-pro/${owner.id}/att/${crypto.randomUUID()}.md`
  putKeys.push(['files', key])
  const { config } = await import('../config.js')
  const [m] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'assistant','file',$2) returning id`,
    [thread, { name: p, copyGone: { at: new Date().toISOString(), why: 'filed' }, filing: { filed: { folderId: f.id, slug: f.slug, name: f.name, path: p, blob: await blobOf(f, p), url: `${config.supabaseUrl}/storage/v1/object/public/files/${key}` } } }])
  return { id: m.id, key }
}
const cardOf = async (id) => (await q('select content from pro_messages where id=$1', [id]))[0].content

test('TR-I-27 저장소가 묘비에 있고 행이 남은 폴더: 영구 삭제는 저장소를 먼저 되찾아 카드 사본을 살린 뒤 지우고, 저장소가 아예 없으면 지우지 않는다', { skip: !db && 'no database' }, async () => {
  const [th] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','묘비 카드') returning id`, [owner.id])
  // (as a purge that stopped after its move leaves it: the row in the trash, its repository in a young tombstone)
  const stopped = async (label) => {
    const f = await folderWith(label, { '계약.md': `# 계약 ${hex()}\n` })
    const card = await filedCard(f, '계약.md', { thread: th.id })
    await TR.trashFolder(await S.folderById(f.id), owner, 'owner')
    // (trashing gave the card its copy back: take it away again, as if the folder had held it only)
    await q(`update pro_messages set content = (content - 'url') || jsonb_build_object('copyGone', jsonb_build_object('why', 'filed')) where id=$1`, [card.id])
    await admin.storage.from('files').remove([card.key])
    await fs.mkdir(TR.tombRoot(), { recursive: true })
    await fs.rename(f.repo_path, path.join(TR.tombRoot(), TR.tombName(f)))
    return { f, card }
  }
  // 「지금 영구 삭제」 (it never looks at tombstones itself): the repository comes back first, the card gets its copy, then the folder goes
  const a = await stopped('묘비 카드 A')
  const outA = await TR.purgeNow(a.f.id, owner, a.f.id)
  assert.equal(outA.id, a.f.id)
  let c = await cardOf(a.card.id)
  assert.equal(c.copyGone, undefined, 'not marked gone')
  assert.ok(c.url.includes(a.card.key))
  assert.match(await (await fetch(c.url)).text(), /^# 계약 /)
  // a sweep within ten minutes (the tombstone is young — dropTombs leaves it): the same
  const b = await stopped('묘비 카드 B')
  const r = await TR.sweepTrash({ now: Date.now() + 31 * DAY })
  assert.ok(r.removed.some((x) => x.id === b.f.id))
  c = await cardOf(b.card.id)
  assert.equal(c.copyGone, undefined)
  assert.match(await (await fetch(c.url)).text(), /^# 계약 /)
  assert.ok(!(await fs.readdir(TR.tombRoot())).some((n) => [a.f.id, b.f.id].includes(TR.tombOf(n)?.id)), 'no tombstone of them left')
  // neither the repository nor a tombstone of it: not deleted, the card not marked gone
  const k = await stopped('묘비 카드 K')
  for (const n of await fs.readdir(TR.tombRoot())) if (TR.tombOf(n)?.id === k.f.id) await fs.rm(path.join(TR.tombRoot(), n), { recursive: true, force: true })
  await assert.rejects(TR.purgeNow(k.f.id, owner, k.f.id), (e) => e.status === 409 && e.code === 'trash_repository')
  assert.equal((await TR.sweepTrash({ now: Date.now() + 31 * DAY })).removed.some((x) => x.id === k.f.id), false)
  assert.ok(await raw(k.f.id), 'still in the trash')
  assert.equal((await cardOf(k.card.id)).copyGone.why, 'filed', 'never marked gone without proof')
})

test('TR-I-28 휴지통에 넣을 때 git 읽기가 잠깐 실패해도 카드는 「사라짐」이 되지 않고, git 이 개체가 없다고 답할 때만 그렇다', { skip: !db && 'no database' }, async () => {
  const [th] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','잠깐 실패') returning id`, [owner.id])
  const f = await folderWith('git 잠깐 실패', { '견적.md': `# 견적 ${hex()}\n` })
  const card = await filedCard(f, '견적.md', { thread: th.id })
  const real = TR.deps.git
  TR.deps.git = (repo, args, o) => (args[0] === 'cat-file' ? Promise.reject(new Error('git timed out (test)')) : real(repo, args, o))
  try { await TR.trashFolder(await S.folderById(f.id), owner, 'owner') } finally { TR.deps.git = real }
  assert.equal((await cardOf(card.id)).copyGone.why, 'filed', 'a git error is not proof the content is gone')
  // git working again: the purge gives the card its copy, and only then the folder goes
  assert.equal((await TR.purgeNow(f.id, owner, f.id)).id, f.id)
  const c = await cardOf(card.id)
  assert.equal(c.copyGone, undefined)
  assert.match(await (await fetch(c.url)).text(), /^# 견적 /)
  // git's own answer that there is no such object: then (and only then) the card is said to be gone
  const g = await folderWith('정말 없음', { '표.md': `# 표 ${hex()}\n` })
  const lost = await filedCard(g, '표.md', { thread: th.id })
  await q(`update pro_messages set content = jsonb_set(content, '{filing,filed,blob}', to_jsonb($2::text)) where id=$1`, [lost.id, 'f'.repeat(40)])
  await TR.trashFolder(await S.folderById(g.id), owner, 'owner')
  assert.equal((await cardOf(lost.id)).copyGone.why, 'folder-gone')
})

// 대화로 공유 폴더를 만들고 파일을 넣기 (2026-11-30 운영 채팅에서 폴더를 만들어 파일을 옮겨 달라는 요청이 멈춤 — 「일단 대화로 폴더를 생성하는
// 기능이 안되는거 같고... 브라우저를 통하여 다운로드받은 자료를 유통하는 경로가 없는거 같다」). 회사 · 사람 이름은 가상.
// 실제 DB · 실제 git · 로컬 Storage. 사람이 지금 그 대화에서 요청한 답(live turn)은 대역으로 주고, 나머지는 도구 그대로.
//   CF-00 대화 폴더 안의 경로 · 이번 답이 쓴 파일의 자리(정규화한 뒤 판단)
//   CF-01 folder_create: 내가 주인인 관리형 폴더, 같은 이름을 다시 부르면 그 폴더(made false), 편집 못 하는 같은 이름은 거절
//   CF-02 folder_put files: 채팅에 올린 파일 · 브라우저 작업이 받아 온 파일(파일 카드) → 새 폴더에 한 커밋, 카드에 정리 기록, 같은 내용은 다시 안 넣음, 이름 열한 개 이상
//   CF-03 folder_put room_paths: 대화 폴더(Storage 사본)의 하위 폴더째 — 2025/ · 2026/ 구조 그대로(같은 내용도 제자리에), 다른 방 · '..' 은 아님, 50MB 넘는 것은 읽지 않음
//   CF-04 folder_put mail_attachments: 이 대화에서 가리킨 내 메일의 첨부만(메일함 대역), 남의 메일 · 가리키지 않은 메일은 못 넣음
//   CF-05 권한 · 요청: 보기 권한 폴더 · 비슷한 이름은 넣지 않고 후보만, 비밀 정보 파일은 거절, 남의 대화 · 사람이 요청하지 않은 답(루틴)은 거절
//   CF-06 도구 목록(ListTools) · 메일 맥락의 메일 id · 브라우저 작업 설명의 링크 첨부 규칙 · link-download 브라우저 스킬
// Run: node --test --test-timeout=180000 test/chatFolders.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-chatfolders-test-'))
process.env.PRO_FOLDERS_ROOT = tmp
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = 'localhost'
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'

const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_folders limit 1').then(() => true).catch(() => false)
const CF = await import('../lib/chatFolders.js')
const MCP = await import('../mcp/folders.js')
const G = await import('../lib/folders/git.js')
const S = await import('../lib/folders/service.js')

const users = [], folders = [], objects = []
after(async () => {
  for (const f of folders) await q('delete from pro_folders where id=$1', [f]).catch(() => {})
  for (const u of users) {
    for (const f of await q("select id from pro_folders where tenant_id='localhost' and id in (select folder_id from pro_folder_members where principal_id=$1 and role='owner')", [u.id]).catch(() => [])) {
      await q('delete from pro_folders where id=$1', [f.id]).catch(() => {})
    }
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_actions where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
    objects.push(...(await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${u.id}/`]).catch(() => [])).map((r) => r.name))
  }
  if (objects.length) await admin.storage.from('files').remove(objects).catch(() => {})
  await pool.end()
  fs.rmSync(tmp, { recursive: true, force: true })
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `cf-${id.slice(0, 8)}@example.test` }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,'localhost')`, [id, u.email, name])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  return u
}
// a chat of theirs with its conversation id (the agent's X-Conversation-Id)
async function chat(u) {
  const conv = `cf-conv-${crypto.randomUUID().slice(0, 8)}`
  const [t] = await q(`insert into pro_threads (user_id, kind, title, conversation_id) values ($1,'chat','한빛상사 자료',$2) returning id`, [u.id, conv])
  return { threadId: t.id, conv }
}
// a file card as the chat leaves it: what the person posted (role user) or what a browser task downloaded (role agent, taskId)
async function card(u, threadId, name, buf, { role = 'user', task = null } = {}) {
  const { saveAttachment } = await import('../lib/attachments.js')
  const { addMessage } = await import('../lib/store.js')
  const saved = await saveAttachment({ id: u.id }, name, '', buf)
  return addMessage(u.id, threadId, role, 'file', { name: saved.name, url: saved.url, size: saved.size, ...(task ? { taskId: task } : {}) })
}
const call = async (u, name, args, ctx = {}) => {
  const r = await MCP.callTool(u, name, args, ctx)
  const t = r.content?.[0]?.text || ''
  try { return JSON.parse(t) } catch { return t }
}
// the person's live answer on that conversation, as lib/agent.js keeps it (the agent is answering their own typed words)
const asked = (threadId, conv, extra = {}) => ({ who: async () => ({ threadId, turn: { agent: true, fromUser: true, said: '한빛상사 폴더에 넣어 줘', conv, threadId, ...extra }, how: 'turn' }) })
const put = (u, args, threadId, conv, deps = {}) => CF.putFiles(u, args, { conv }, { ...asked(threadId, conv), ...deps })
const mainFiles = async (slug) => {
  const f = await S.folderBySlug(slug)
  return (await G.lsTree(f.repo_path, f.default_branch)).map((x) => x.path).filter((p) => p !== '.gitattributes').sort()
}
const commits = async (slug) => {
  const f = await S.folderBySlug(slug)
  return (await G.git(f.repo_path, ['log', '--format=%an|%s', f.default_branch])).trim().split('\n')
}

// ---------- pure ----------
test('CF-00 대화 폴더 안의 경로만: 절대 · 상대 경로는 방 기준으로, 다른 방 · .. 은 null', () => {
  const room = '/workspace/.bpmn/conv-1'
  assert.equal(CF.roomRel(room, '/workspace/.bpmn/conv-1/산출물/2025'), '산출물/2025')
  assert.equal(CF.roomRel(room, '산출물/2025/'), '산출물/2025')
  assert.equal(CF.roomRel(room, '/workspace/.bpmn/conv-1'), '')
  assert.equal(CF.roomRel(room, '/workspace/.bpmn/conv-2/산출물'), null)
  assert.equal(CF.roomRel(room, '산출물/../../conv-2'), null)
  assert.equal(CF.roomRel(room, '/etc/passwd'), null)
  assert.equal(CF.roomRel(null, '산출물'), null)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/workspace/.bpmn/conv-1/a.pdf' } }, room), true)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/workspace/.bpmn/conv-2/a.pdf' } }, room), false)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/workspace/.bpmn/conv-2/a.pdf' } }, null), false)
  // (as the file system reads the path: '//' and '.' folded first; a person's uploads are never a turn's file)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/workspace//.bpmn/conv-2/a.pdf' } }, room), false)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/workspace/./uploads/someone/a.pdf' } }, room), false)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/workspace/.bpmn/conv-1/../conv-2/a.pdf' } }, room), false)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/workspace/보고서.pdf' } }, room), true)
  assert.equal(CF.ownRoomPath({ from: 'artifact', src: { path: '/etc/passwd' } }, room), false)
  assert.equal(CF.roomRel(room, '/workspace/.bpmn/conv-1/../conv-2'), null)
})

test('CF-01 folder_create: 내가 주인인 관리형 폴더, 같은 이름을 다시 부르면 그 폴더, 편집 못 하는 같은 이름은 거절', { skip: !db }, async () => {
  const a = await person('정하윤')
  const { threadId, conv } = await chat(a)
  const name = `한빛상사 ${crypto.randomUUID().slice(0, 4)}`
  const r = await CF.createFolder(a, { name, description: '한빛상사 업무 자료' }, { conv }, asked(threadId, conv))
  assert.equal(r.made, true)
  assert.equal(r.folder.name, name)
  const f = await S.folderBySlug(r.folder.slug)
  folders.push(f.id)
  assert.equal(f.kind, 'managed')
  assert.equal(f.description, '한빛상사 업무 자료')
  assert.equal(await S.roleOf(f, a), 'owner')
  const again = await CF.createFolder(a, { name }, { conv }, asked(threadId, conv))
  assert.equal(again.made, false)
  assert.equal(again.folder.slug, r.folder.slug)
  const b = await person('서하린')
  const tb = await chat(b)
  await assert.rejects(CF.createFolder(b, { name }, { conv: tb.conv }, asked(tb.threadId, tb.conv)), (e) => e.status === 409 && /같은 이름의 지식/.test(e.message))
  // two calls for one new name at once: one folder
  const twin = `한빛상사 ${crypto.randomUUID().slice(0, 4)}`
  const all = await Promise.all([1, 2, 3, 4].map(() => CF.createFolder(a, { name: twin }, { conv }, asked(threadId, conv))))
  folders.push((await S.folderBySlug(all[0].folder.slug)).id)
  assert.equal(new Set(all.map((x) => x.folder.slug)).size, 1, '네 번 불러도 폴더 하나')
  assert.equal(all.filter((x) => x.made).length, 1)
  assert.equal((await q('select count(*)::int n from pro_folders where name=$1', [twin]))[0].n, 1)
})

test('CF-02 folder_put files: 채팅에 올린 파일 · 브라우저가 받아 온 파일 → 새 폴더에 한 커밋, 카드에 정리 기록, 같은 내용은 다시 넣지 않음', { skip: !db }, async () => {
  const a = await person('정하윤')
  const { threadId, conv } = await chat(a)
  const posted = await card(a, threadId, '업무자료_목록.md', Buffer.from('# 한빛상사 업무자료\n- 제안서\n- 견적\n'))
  const downloaded = await card(a, threadId, '한빛상사_제안서.pdf', Buffer.from('%PDF-1.4 한빛상사 제안서'), { role: 'agent', task: crypto.randomUUID() })
  const name = `한빛상사 ${crypto.randomUUID().slice(0, 4)}`
  const r = await put(a, { new_folder: name, files: ['업무자료_목록.md', '한빛상사_제안서.pdf'] }, threadId, conv)
  assert.equal(r.made, true, JSON.stringify(r))
  const f = await S.folderBySlug(r.folder.slug)
  folders.push(f.id)
  assert.deepEqual(r.placed.map((x) => x.path).sort(), ['업무자료_목록.md', '한빛상사_제안서.pdf'])
  assert.deepEqual(r.skipped, [])
  assert.deepEqual(await mainFiles(f.slug), ['업무자료_목록.md', '한빛상사_제안서.pdf'])
  // one commit for both, in my name (the folder's own upload)
  const log = await commits(f.slug)
  assert.match(log[0], /^정하윤\|폴더 올리기: 대화에서 정리 · 파일 2개$/)
  assert.equal(log.filter((l) => l.includes('대화에서 정리')).length, 1)
  const blob = await G.git(f.repo_path, ['show', `${f.default_branch}:한빛상사_제안서.pdf`], { buffer: true })
  assert.equal(Buffer.from(blob).toString(), '%PDF-1.4 한빛상사 제안서')
  for (const m of [posted, downloaded]) {
    const [row] = await q('select content from pro_messages where id=$1', [m.id])
    assert.equal(row.content.filing?.filed?.slug, f.slug)
    assert.equal(row.content.filing?.filed?.by, 'agent')
  }
  // again (by its exact name): nothing new, its place said
  const again = await put(a, { folder: name, files: ['한빛상사_제안서.pdf'], into: '받은 자료' }, threadId, conv)
  assert.equal(again.made, false)
  assert.deepEqual(again.placed, [{ name: '한빛상사_제안서.pdf', path: '한빛상사_제안서.pdf', already: true }])
  assert.equal((await commits(f.slug)).length, log.length, '커밋이 늘지 않는다')
  // more than ten names: every one is looked up (the lookup takes ten at a time)
  for (let i = 1; i <= 12; i++) await card(a, threadId, `견적_${String(i).padStart(2, '0')}.md`, Buffer.from(`견적 ${i}`))
  const many = await put(a, { folder: f.slug, files: Array.from({ length: 12 }, (_, i) => `견적_${String(i + 1).padStart(2, '0')}.md`).concat(['없는파일.xlsx']) }, threadId, conv)
  assert.equal(many.placed.length, 12, JSON.stringify(many.skipped))
  assert.deepEqual(many.skipped.map((x) => x.name), ['없는파일.xlsx'])
  assert.match(many.skipped[0].why, /찾지 못했어요/)
})

test('CF-03 folder_put room_paths: 대화 폴더의 하위 폴더째 — 2025/ · 2026/ 그대로, 다른 방 경로는 넣지 않음, 큰 파일은 읽지 않음', { skip: !db }, async () => {
  const a = await person('정하윤')
  const { threadId, conv } = await chat(a)
  const { encodeSegment } = await import('../lib/roomStore.js')
  const key = (rel) => ['skills', 'localhost', conv, ...rel.split('/').map(encodeSegment)].join('/')
  // (2026/로고.png has the same bytes as 2025/로고.png: in a folder copied with its structure it is still written in its own place)
  const files = { '산출물/2025/견적_01.xlsx': '2025 견적 1', '산출물/2025/로고.png': 'PNG 로고', '산출물/2026/견적_03.xlsx': '2026 견적 3', '산출물/2026/로고.png': 'PNG 로고', '메모.md': '대화 메모' }
  for (const [rel, body] of Object.entries(files)) {
    const k = key(rel)
    const { error } = await admin.storage.from('files').upload(k, Buffer.from(body), { upsert: true, contentType: 'application/octet-stream' })
    assert.equal(error, null, String(error?.message))
    objects.push(k)
  }
  const name = `한빛상사 ${crypto.randomUUID().slice(0, 4)}`
  const r = await put(a, { new_folder: name, room_paths: ['산출물', `/workspace/.bpmn/${conv}/메모.md`, '/workspace/.bpmn/someone-else/산출물', `/workspace/.bpmn/${conv}/../someone-else`, '../x'] }, threadId, conv)
  const f = await S.folderBySlug(r.folder.slug)
  folders.push(f.id)
  assert.deepEqual(await mainFiles(f.slug), ['2025/견적_01.xlsx', '2025/로고.png', '2026/견적_03.xlsx', '2026/로고.png', '메모.md'])
  assert.equal(r.placed.length, 5)
  assert.equal(r.skipped.length, 3)
  assert.ok(r.skipped.every((x) => /이 대화의 폴더 안의 경로가 아니에요/.test(x.why)))
  // the same tree again: every file is already at its own place, no new commit
  const n0 = (await commits(f.slug)).length
  const again = await put(a, { folder: f.slug, room_paths: ['산출물'] }, threadId, conv)
  assert.deepEqual(again.placed.map((x) => [x.path, x.already]).sort(), [['2025/견적_01.xlsx', true], ['2025/로고.png', true], ['2026/견적_03.xlsx', true], ['2026/로고.png', true]])
  assert.equal((await commits(f.slug)).length, n0)
  // a file written meanwhile at the same name with other content (another call, a person's filing): never written over — the next
  // free name beside it (the places are looked at again inside the folder's lock)
  const S2 = await import('../lib/folders/service.js')
  await S2.uploadMany(f, { id: a.id, name: '서하린', email: 'x@example.test' }, [{ path: '메모 사본.md', buf: Buffer.from('사람이 먼저 쓴 메모') }], { session: 'cf03-person-write' })
  const F = await import('../lib/folders/filing.js')
  const moved = await F.putMany({ id: a.id, name: '정하윤', email: a.email }, [{ name: '메모 사본.md', ref: { bytes: { name: '메모 사본.md', buf: Buffer.from('에이전트가 넣는 다른 메모') } } }], { slug: f.slug })
  assert.deepEqual(moved.placed.map((x) => x.path), ['메모 사본 (2).md'])
  assert.equal(Buffer.from(await G.git(f.repo_path, ['show', `${f.default_branch}:메모 사본.md`], { buffer: true })).toString(), '사람이 먼저 쓴 메모')
  // and in the lock itself: a path the caller chose from an older listing, written by someone in between
  const beside = await S2.uploadMany(f, { id: a.id, name: '정하윤', email: a.email }, [{ path: '메모 사본.md', buf: Buffer.from('또 다른 메모') }, { path: '메모.md', buf: Buffer.from('대화 메모') }], { session: 'cf03-beside', beside: true })
  assert.deepEqual(beside.moved, [{ from: '메모 사본.md', to: '메모 사본 (3).md' }])
  assert.deepEqual(beside.same, ['메모.md'])
  const none = await put(a, { folder: f.slug, room_paths: ['없는폴더'] }, threadId, conv)
  assert.match(none.skipped[0].why, /그 경로가 없어요/)
  // a file over 50 MB in the listing is said, and never read
  let read = 0
  const big = await put(a, { folder: f.slug, room_paths: ['큰'] }, threadId, conv, {
    roomFiles: async () => [{ rel: '큰/영상.mp4', key: 'x', size: 80 * 1024 * 1024 }],
    roomObject: async () => { read++; return Buffer.alloc(1) },
  })
  assert.equal(read, 0, '50MB 넘는 파일은 읽지 않는다')
  assert.match(big.skipped[0].why, /50MB/)
})

test('CF-04 folder_put mail_attachments: 이 대화에서 가리킨 내 메일의 첨부만, 남의 메일 · 가리키지 않은 메일은 못 넣음', { skip: !db }, async () => {
  const a = await person('정하윤')
  const b = await person('서하린')
  const { threadId, conv } = await chat(a)
  const mk = async (u) => (await q(`insert into pro_actions (user_id, verb, text, source) values ($1,'Read','[업무자료] 한빛상사',$2) returning id`,
    [u.id, JSON.stringify({ mail_id: `m-cf-${crypto.randomUUID().slice(0, 6)}`, subject: '[업무자료] 한빛상사', from: '한빛상사 <biz@hanbit.example>' })]))[0]
  const mail = await mk(a), unpointed = await mk(a)
  const { addMessage } = await import('../lib/store.js')
  await addMessage(a.id, threadId, 'user', 'text', { text: '첨부한 내용을 새 폴더에 저장', refs: [{ as: 'mail', name: '[업무자료] 한빛상사', actionId: mail.id }] })
  const F = await import('../lib/folders/filing.js')
  let reads = 0
  const mailSource = async () => { reads++; return { subject: '[업무자료] 한빛상사', from: 'biz@hanbit.example', text: '자료 보내드립니다',
    attachments: [{ name: '회사소개서.pdf', type: 'application/pdf', content: Buffer.from('%PDF 회사소개서') }, { name: '견적서.pdf', type: 'application/pdf', content: Buffer.from('%PDF 견적서') }] } }
  const deps = { put: (me, items, o) => F.putMany(me, items, { ...o, deps: { mailSource } }) }
  const name = `한빛상사 ${crypto.randomUUID().slice(0, 4)}`
  const r = await put(a, { new_folder: name, mail_attachments: [{ mail_id: mail.id, name: '회사소개서.pdf' }, { mail_id: mail.id, name: '견적서.pdf' }, { mail_id: unpointed.id, name: '회사소개서.pdf' }] }, threadId, conv, deps)
  const f = await S.folderBySlug(r.folder.slug)
  folders.push(f.id)
  assert.deepEqual(await mainFiles(f.slug), ['견적서.pdf', '회사소개서.pdf'])
  assert.equal(reads, 1, '한 메일은 한 번만 읽는다')
  assert.match(r.skipped[0].why, /가리킨 메일이 아니에요/)
  // someone else's conversation-pointed mail id in my call: not pointed at here, nothing made
  const tb = await chat(b)
  const theirs = await put(b, { new_folder: `${name} b`, mail_attachments: [{ mail_id: mail.id, name: '회사소개서.pdf' }] }, tb.threadId, tb.conv, deps)
  assert.equal(theirs.folder, null)
  assert.equal((await q('select 1 from pro_folders where name=$1', [`${name} b`])).length, 0, '넣을 것이 없으면 폴더도 만들지 않는다')
})

test('CF-05 권한 · 요청: 보기 권한 · 비슷한 이름 폴더엔 넣지 않고, 비밀 정보 파일은 거절, 남의 대화 · 루틴 답은 거절', { skip: !db }, async () => {
  const a = await person('정하윤')
  const b = await person('서하린')
  const ta = await chat(a), tb = await chat(b)
  await card(b, tb.threadId, '견적.md', Buffer.from('견적'))
  const own = await CF.createFolder(a, { name: `한빛상사 영업 ${crypto.randomUUID().slice(0, 4)}` }, { conv: ta.conv }, asked(ta.threadId, ta.conv))
  const f = await S.folderBySlug(own.folder.slug)
  folders.push(f.id)
  await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role) values ($1,'user',$2,'viewer') on conflict do nothing`, [f.id, b.id])
  await assert.rejects(put(b, { folder: f.slug, files: ['견적.md'] }, tb.threadId, tb.conv), (e) => e.code === 'folder_not_found' && /new_folder/.test(e.message))
  assert.equal((await mainFiles(f.slug)).length, 0, '보기 권한으로는 아무것도 들어가지 않는다')
  // a near name is offered, never taken
  await card(a, ta.threadId, '견적.md', Buffer.from('견적 a'))
  await assert.rejects(put(a, { folder: '영업', files: ['견적.md'] }, ta.threadId, ta.conv), (e) => e.code === 'folder_not_found' && e.folders?.some((x) => x.slug === f.slug))
  assert.equal((await mainFiles(f.slug)).length, 0)
  await assert.rejects(put(b, { folder: 'x', new_folder: 'y', files: ['견적.md'] }, tb.threadId, tb.conv), (e) => e.code === 'folder_bad_call')
  // secrets: a key file by its name, a token by its shape
  await card(a, ta.threadId, 'credentials.json', Buffer.from('{"password":"x"}\n'))
  await card(a, ta.threadId, 'deploy-key.txt', Buffer.from('-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZWQyNTUxOQAAACBnZXR0aW5nLXRoZS1rZXktZm9yLXRlc3Q=\n-----END OPENSSH PRIVATE KEY-----\n'))
  const sec = await put(a, { folder: f.slug, files: ['credentials.json', 'deploy-key.txt', '견적.md'] }, ta.threadId, ta.conv)
  assert.deepEqual(sec.placed.map((x) => x.path), ['견적.md'], JSON.stringify(sec))
  assert.deepEqual(sec.skipped.map((x) => x.name).sort(), ['credentials.json', 'deploy-key.txt'])
  assert.ok(sec.skipped.every((x) => /비밀/.test(x.why)), JSON.stringify(sec.skipped))
  // someone else's conversation: the real lookup refuses it
  await assert.rejects(CF.putFiles(a, { folder: f.slug, files: ['견적.md'] }, { conv: tb.conv }), (e) => e.code === 'folder_no_chat')
  // an answer nobody asked for (a routine run): refused
  await assert.rejects(put(a, { folder: f.slug, files: ['견적.md'] }, ta.threadId, ta.conv, asked(ta.threadId, ta.conv, { auto: true })), (e) => e.code === 'folder_not_asked')
  // no conversation named and no live answer of theirs: nothing is looked up
  await assert.rejects(CF.putFiles(a, { folder: f.slug, files: ['견적.md'] }, {}), (e) => e.code === 'folder_no_chat')
})

test('CF-06 도구 · 맥락 · 브라우저 설명 · 링크 받기 스킬', async () => {
  // the tool list as an agent reads it (tools/list over the MCP route)
  const express = (await import('express')).default
  const app = express(); app.use(express.json())
  MCP.mountFolders(app)
  const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  const res = await fetch(`http://127.0.0.1:${srv.address().port}/mcp/folders`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) })
  const listed = (await res.json()).result?.tools?.map((t) => t.name) || []
  srv.close()
  for (const t of ['folder_catalog', 'folder_files', 'folder_read', 'folder_open', 'folder_create', 'folder_put', 'chat_file_read']) assert.ok(listed.includes(t), `${t} in ${listed}`)
  const MM = await import('../lib/mailMention.js')
  const line = MM.mailContextText({ from: 'biz@hanbit.example', subject: '[업무자료]', text: '링크: https://bigfile.example/abc', attachments: [] }, { intro: false, id: '11111111-2222-3333-4444-555555555555' })
  assert.match(line, /- 메일 id: 11111111-2222-3333-4444-555555555555/)
  assert.doesNotMatch(MM.mailContextText({ from: 'x@y.example', subject: 's', text: 't' }, { intro: false }), /메일 id/)
  const { TASK_DESCRIPTION } = await import('../mcp/connectors/browser.js')
  const d = TASK_DESCRIPTION()
  assert.match(d, /without asking the person first/)
  assert.match(d, /folder_put/)
  const { browserSkills } = await import('../lib/browserSkills.js')
  const sk = browserSkills().find((s) => s.name === 'link-download')
  assert.ok(sk, 'link-download 브라우저 스킬')
  assert.equal(sk.label, '링크 첨부 받기')
  assert.deepEqual(sk.hosts, [], '어느 사이트에도 묶이지 않는다')
})

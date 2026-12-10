// 프로젝트마다 프로젝트 폴더 하나(2026-12-06 — spec openspec/changes/project-fork-thread/specs/project-room 「프로젝트마다 프로젝트 폴더가 하나
// 있다」 · chat-artifacts 「프로젝트의 산출물은 프로젝트 폴더의 파일이다」, lib/folders/projectFolder.js). 지어낸 사람(한서윤 — 주인, 문태오 —
// 참여자, 윤하람 — 바깥 팀원)으로 로컬 Supabase 에 대고, 에이전트 없이 돈다(threadFolders.test.js 와 같은 방법: 꺼낸 작업 폴더에 직접 쓴다).
//   F-PF-01 새 프로젝트의 전용 폴더: 구성원 행 없음 · 폴더 목록 · 붙이기 후보에 없음 · 본 방의 턴이 만든 파일이 바로 프로젝트 폴더(main)에
//   F-PF-02 예전 프로젝트: 두 사람이 거의 동시에 써도 전용 폴더는 하나 · 예전 카드는 그대로 열림
//   F-PF-03 전용 폴더는 프로젝트의 사람만(주인 owner · 참여자 runner · 남 404) — 폴더 길마다
//   F-PF-32 본 방의 턴이 병합된 작업본과 겹치면 변경은 프로젝트 변형에 남고 방에 충돌 풀기
//   F-PF-33 카드는 프로젝트 폴더의 경로를 갖고, 다음 턴이 고친 뒤 처음 카드를 열면 고친 내용
//   F-PF-36 예전 산출물 가져오기: 같은 경로는 최신본, 비공개 · 사람이 올린 것은 빼고, 한 번만
//   휴지통 · 되돌리기 · 영구 삭제가 전용 폴더를 함께 옮긴다
// Run: NODE_PATH=… node --test --test-concurrency=1 test/projectFolder.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { oldRel, toImport } from '../lib/folders/projectFolder.js'
import { projectFileOf } from '../lib/folders/threadFolders.js'

// ---------- pure ----------
test('예전 카드의 자리: 대화 폴더 안의 경로 · 작업 공간 경로 · 이름, 올린 파일은 아님', () => {
  assert.equal(oldRel({ path: '/workspace/.bpmn/c1/제안서/v1/목차.md' }), '제안서/v1/목차.md')
  assert.equal(oldRel({ path: '/workspace/메모.txt' }), '메모.txt')
  assert.equal(oldRel({ url: 'https://x/y.docx', name: '견적.docx' }), '견적.docx')
  assert.equal(oldRel({ path: '/workspace/uploads/내것.pdf' }), null)
  assert.equal(oldRel({ path: '/workspace/.bpmn/c1/../../etc/passwd' }), null)
  const rows = [
    { id: 1, content: { name: '요구사항.md', path: '/workspace/.bpmn/c1/요구사항.md' } },
    { id: 2, content: { name: '견적.csv', path: '/workspace/.bpmn/c1/견적.csv' } },
    { id: 3, content: { name: '요구사항.md', path: '/workspace/.bpmn/c2/요구사항.md' } },
    { id: 4, content: { name: '메일첨부.pdf', private: { key: 'gmail/x' } } },
    { id: 5, content: { name: '내가올림.pdf', attached: true, url: 'https://x' } },
  ]
  assert.deepEqual(toImport(rows).map((x) => [x.rel, x.id]), [['요구사항.md', 3], ['견적.csv', 2]], '같은 경로는 최신 카드 하나, 비공개 · 올린 것은 빼고')
})

test('카드의 폴더 경로: 작업 폴더 안의 파일만, 줄은 본 방 main · 하위 방 fork', () => {
  const work = { container: '/workspace/.bpmn/c1/folders/p-abc', folder: { id: 'f1', slug: 'p-abc' }, v: { id: 'v1' }, own: true }
  assert.deepEqual(projectFileOf(work, '/workspace/.bpmn/c1/folders/p-abc/제안서/목차.md'), { folder: 'f1', slug: 'p-abc', path: '제안서/목차.md', line: 'main', variation: 'v1' })
  assert.equal(projectFileOf(work, '/workspace/.bpmn/c1/다른.md'), null)
  assert.equal(projectFileOf(work, '/workspace/.bpmn/c1/folders/p-abc/../x.md'), null)
  assert.equal(projectFileOf(null, '/workspace/a.md'), null)
  const fork = { ...work, own: false, fork: { id: 'k1' } }
  assert.deepEqual(projectFileOf(fork, '/workspace/.bpmn/c1/folders/p-abc/견적서.md'), { folder: 'f1', slug: 'p-abc', path: '견적서.md', line: 'fork', variation: 'v1', fork: 'k1' })
})

test('전용 폴더의 변형은 프로젝트의 길로만: 폴더 화면에서 고치는 일은 주인, 포크는 그 사람의 작업본만 · 버리기 · 넘기기는 프로젝트 방에서', async () => {
  const S = await import('../lib/folders/service.js')
  const TPL = await import('../lib/folders/templates.js')
  const own = { id: 'f1', kind: 'managed', settings: { project: 't1' } }
  const room = { id: 'v1', holder_type: 'user', holder_id: 'owner', source: { thread_id: 't1', project: true } }
  const fork = { id: 'v2', holder_type: 'user', holder_id: 'taeo', source: { fork: 'k1' } }
  const code = (fn) => { try { fn(); return 'ok' } catch (e) { return e.status } }
  for (const act of ['open', 'seat', 'commit', 'create', 'discard', 'handover']) {
    assert.equal(code(() => S.projectVariationRule(own, room, { id: 'taeo' }, 'runner', act)), 403, `참여자는 본 방 줄을 ${act} 못 함`)
  }
  assert.equal(code(() => S.projectVariationRule(own, room, { id: 'owner' }, 'owner', 'handover')), 'ok', '주인은 폴더 화면의 일도 함')
  for (const act of ['open', 'seat', 'commit']) assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'taeo' }, 'runner', act)), 'ok', `자기 작업본은 ${act}`)
  assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'haram' }, 'runner', 'open')), 403, '남의 작업본은 못 엶')
  for (const act of ['open', 'seat', 'commit']) assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'owner' }, 'owner', act)), 403, `주인도 남의 작업본은 ${act} 못 함(검토 · 병합은 프로젝트 방에서)`)
  // (작업본이 PC · 작업실에 묶여 있을 때 — 만든 사람이 나간 뒤에도 — 주인은 돌려 달라고 한 뒤 가져올 수 있다: 막히지 않는다)
  assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'owner' }, 'owner', 'free')), 'ok', '주인은 작업본을 묶인 곳에서 가져옴')
  assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'taeo' }, 'runner', 'free')), 'ok', '만든 사람도')
  assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'haram' }, 'runner', 'free')), 403, '다른 참여자는 못 함')
  assert.equal(code(() => S.projectVariationRule(own, room, { id: 'taeo' }, 'runner', 'free')), 403, '참여자는 본 방 줄도 못 함')
  for (const role of ['owner', 'runner']) {
    assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'taeo' }, role, 'discard')), 409, '작업본은 프로젝트 방에서 버림')
    assert.equal(code(() => S.projectVariationRule(own, fork, { id: 'taeo' }, role, 'handover')), 409, '작업본은 넘기지 않음')
  }
  assert.equal(code(() => S.projectVariationRule({ id: 'f2', kind: 'managed', settings: {} }, room, { id: 'x' }, 'runner', 'discard')), 'ok', '다른 폴더는 예전대로')
  assert.equal(code(() => TPL.templateSettings(own, { id: 'owner' }, true)), 400, '전용 폴더는 템플릿으로 쓰지 않음')
  await assert.rejects(TPL.startProject({ id: 'owner' }, { ...own, settings: { project: 't1', template: { by: 'owner' } } }, { title: '다른 프로젝트' }), (e) => e.status === 400)
})

// ---------- on the local database ----------
const { q, pool, admin } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select 1 from pro_project_members limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [], rooms: [] }
after(async () => {
  const S = await import('../lib/folders/service.js')
  for (const t of made.threads) {
    const fs_ = await q(`select * from pro_folders where settings->>'project' = $1`, [String(t)]).catch(() => [])
    for (const f of fs_) { await q('delete from pro_folders where id=$1', [f.id]).catch(() => {}); await fs.rm(f.repo_path, { recursive: true, force: true }).catch(() => {}) }
    await q('delete from pro_threads where id=$1', [t]).catch(() => {})
  }
  for (const room of made.rooms) {
    const keys = (await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${T}/${room}/`]).catch(() => [])).map((r) => r.name)
    if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
    await fs.rm(path.join(S.workspaceDir(), '.bpmn', room), { recursive: true, force: true }).catch(() => {})
  }
  for (const id of made.users) {
    await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})
async function person(name, role) {
  const id = crypto.randomUUID()
  const email = `pro-pf-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `pf-${role}-${stamp}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
  made.users.push(id)
  return { id, email, name }
}
let SEO, TAEO, HARAM
async function people() {
  if (SEO) return
  SEO = await person('한서윤', 'owner'); TAEO = await person('문태오', 'lead'); HARAM = await person('윤하람', 'haram')
}
async function project(owner, title, { members = [] } = {}) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [owner.id, title])
  made.threads.push(t.id)
  for (const m of members) await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [t.id, m.id, owner.id, T])
  return t
}
// a turn of the room, as lib/agent.js runs it: the folder checked out, the agent writes, the result committed (and landed)
async function turn(user, thread, write, { fork = null } = {}) {
  const TF = await import('../lib/folders/threadFolders.js')
  const PM = await import('../lib/projectMembers.js')
  const room = await PM.projectFor(user.id, thread.id)
  const [cur] = await q('select conversation_id from pro_threads where id=$1', [thread.id])
  const w = await TF.prepareProjectWork({ user, thread: { ...room, conversation_id: fork?.conv || cur.conversation_id }, fork })
  made.rooms.push(w.conv)
  for (const [p, body] of Object.entries(write || {})) {
    await fs.mkdir(path.dirname(path.join(w.dir, p)), { recursive: true })
    await fs.writeFile(path.join(w.dir, p), body)
  }
  const r = await TF.finishProjectWork(w, { stopped: true })
  return { w, r }
}
const chips = async (tid) => (await q(`select content from pro_messages where thread_id=$1 and kind='chip' order by created_at`, [tid])).map((m) => m.content)

test('F-PF-01 · F-PF-03 · F-PF-33 새 프로젝트의 전용 폴더: 숨김 · 프로젝트의 사람만 · 본 방의 턴은 바로 프로젝트 폴더에 · 카드는 지금 내용', { skip: !db, timeout: 120_000 }, async () => {
  await people()
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const PF = await import('../lib/folders/projectFolder.js')
  const TF = await import('../lib/folders/threadFolders.js')
  const t = await project(SEO, '가람 제안', { members: [TAEO] })
  const f = await PF.createFor(SEO, t)
  assert.ok(f, '전용 폴더')
  assert.equal(f.settings.project, String(t.id))
  assert.equal((await q('select count(*)::int as n from pro_folder_members where folder_id=$1', [f.id]))[0].n, 0, '구성원 행이 없다')
  const pay = await TF.folderPayload(t.id)
  assert.equal(pay.mode, 'project')
  assert.equal(pay.own, true)
  // 폴더 목록 · 찾기 · 붙이기에 없다
  assert.equal((await S.listFolders(SEO)).some((x) => x.id === f.id), false, '주인의 폴더 목록에 없다')
  assert.equal((await S.listFolders(TAEO)).some((x) => x.id === f.id), false)
  assert.equal((await S.readableFolderIds(SEO.id)).includes(f.id), false, '찾기 대상에 없다')
  const [chatT] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning *`, [SEO.id]); made.threads.push(chatT.id)
  await assert.rejects(TF.attach(SEO, chatT, f.slug), (e) => e.status === 404, '다른 방에 붙일 수 없다')
  await assert.rejects(TF.projectFolder(SEO, { folder: f.slug }), (e) => e.status === 404, '다른 프로젝트의 폴더로 고를 수 없다')
  // 권한: 주인 owner · 참여자 runner · 남 404(없는 폴더와 같은 말)
  assert.equal((await S.access(f.slug, SEO)).role, 'owner')
  assert.equal((await S.access(f.slug, TAEO)).role, 'runner')
  await assert.rejects(S.access(f.slug, TAEO, 'editor'), (e) => e.status === 403, '참여자는 폴더 화면의 반영을 못 한다')
  const none = await S.access('no-such-folder-' + stamp, HARAM).catch((e) => e)
  const theirs = await S.access(f.slug, HARAM).catch((e) => e)
  assert.equal(theirs.status, 404)
  assert.equal(theirs.message, none.message, '없는 폴더와 같은 404')
  assert.equal(await S.roleOf(f, { id: HARAM.id }), null)

  // 본 방의 턴: 만든 파일이 턴이 끝나면 프로젝트 폴더(main)에
  const { w, r } = await turn(SEO, t, { '제안서_목차.md': '# 목차\n1. 개요\n' })
  assert.equal(w.own, true)
  assert.match(w.note, /프로젝트 지식에 바로 들어가요/)
  assert.equal(r.landed.landed, true)
  assert.equal(String(await S.readBlob(f, 'main', '제안서_목차.md')), '# 목차\n1. 개요\n')
  const v = await S.variationById(w.v.id)
  assert.equal(v.status, 'ready', '프로젝트 변형은 다음 턴에 다시')
  assert.equal(await G.head(f.repo_path, `refs/heads/${v.branch}`), await G.head(f.repo_path, 'main'), '변형은 main 에서 이어 간다')
  assert.match((await chips(t.id)).at(-1).text, /프로젝트 지식에 넣었어요 · 제안서_목차\.md/)

  // 카드: 프로젝트 폴더의 경로를 갖고, 다음 턴(참여자)이 고친 뒤 처음 카드를 열면 고친 내용
  const pf = TF.projectFileOf(w, `${w.container}/제안서_목차.md`)
  const { addMessage } = await import('../lib/store.js')
  const card = await addMessage(SEO.id, t.id, 'agent', 'file', { name: '제안서_목차.md', path: `${w.container}/제안서_목차.md`, projectFile: pf })
  await turn(TAEO, t, { '제안서_목차.md': '# 목차\n1. 개요\n2. 일정\n' })
  assert.equal(String(await S.readBlob(f, 'main', '제안서_목차.md')), '# 목차\n1. 개요\n2. 일정\n', '참여자의 본 방 턴도 바로 들어간다')
  const FC = await import('../lib/fileCards.js')
  const opened = await FC.openFileCard(TAEO, card.id)
  assert.equal(opened.opened, true)
  assert.equal(opened.fromFolder.path, '제안서_목차.md')
  assert.equal(await (await fetch(opened.url)).text(), '# 목차\n1. 개요\n2. 일정\n', '카드는 지금 내용을 연다')
  assert.equal(opened.folder.editable, false, '참여자는 제자리 편집이 아니다')
  assert.equal((await FC.openFileCard(SEO, card.id)).folder.editable, true, '주인은 main 에서 제자리 편집')
  await assert.rejects(FC.openFileCard(HARAM, card.id), (e) => e.status === 404, '남은 카드를 못 연다')
})

test('F-PF-32 본 방의 턴이 병합된 작업본과 같은 파일을 다르게 고치면 변경은 프로젝트 변형에 남고 방에 충돌 풀기', { skip: !db, timeout: 120_000 }, async () => {
  await people()
  const S = await import('../lib/folders/service.js')
  const PF = await import('../lib/folders/projectFolder.js')
  const TF = await import('../lib/folders/threadFolders.js')
  const t = await project(SEO, '충돌 시험')
  const f = await PF.createFor(SEO, t)
  await turn(SEO, t, { '목차.md': '1장\n2장\n3장 원래\n' })
  // the next turn checks out; meanwhile main changes the same line (a fork merged)
  const PM = await import('../lib/projectMembers.js')
  const room = await PM.projectFor(SEO.id, t.id)
  const w = await TF.prepareProjectWork({ user: SEO, thread: room })
  made.rooms.push(w.conv)
  await fs.writeFile(path.join(w.dir, '목차.md'), '1장\n2장\n3장 본 방\n')
  await S.upload(f, SEO, '목차.md', Buffer.from('1장\n2장\n3장 작업본\n'))
  const r = await TF.finishProjectWork(w, { stopped: true })
  assert.equal(r.landed.landed, false)
  assert.equal(r.landed.why, 'conflict')
  assert.deepEqual(r.landed.files, ['목차.md'])
  assert.equal(String(await S.readBlob(f, 'main', '목차.md')), '1장\n2장\n3장 작업본\n', '프로젝트 폴더는 그대로')
  const last = (await chips(t.id)).at(-1)
  assert.match(last.text, /프로젝트 지식에 넣지 못한 변경이 있어요 — 같은 파일이 달라졌어요/)
  assert.ok(last.landing?.url?.startsWith(`/folders/${f.slug}/v/`))
  const pay = await TF.folderPayload(t.id)
  assert.equal(pay.variation.ahead > 0, true, '변경은 프로젝트 변형에 남는다(화면의 「충돌 풀기」)')
  assert.equal((await q(`select count(*)::int as n from pro_folder_integrations where folder_id=$1 and status in ('running','conflicted','resolving')`, [f.id]))[0].n, 0, '폴더를 막아 두지 않는다')
})

test('F-PF-02 · F-PF-36 예전 프로젝트: 두 사람이 거의 동시에 써도 전용 폴더는 하나, 예전 산출물의 최신본을 한 번 가져온다', { skip: !db, timeout: 120_000 }, async () => {
  await people()
  const S = await import('../lib/folders/service.js')
  const { addMessage } = await import('../lib/store.js')
  const t = await project(SEO, '예전 프로젝트', { members: [TAEO] })
  const conv = `pf-old-${stamp}`
  made.rooms.push(conv)
  await q('update pro_threads set conversation_id=$2 where id=$1', [t.id, conv])
  const ws = path.join(S.workspaceDir(), '.bpmn', conv)
  await fs.mkdir(ws, { recursive: true })
  await fs.writeFile(path.join(ws, '요구사항.md'), '요구사항 고친 것\n')
  await fs.writeFile(path.join(ws, '견적.csv'), '품목,금액\n')
  const c1 = await addMessage(SEO.id, t.id, 'agent', 'file', { name: '요구사항.md', path: `/workspace/.bpmn/${conv}/요구사항.md` })
  const c2 = await addMessage(SEO.id, t.id, 'agent', 'file', { name: '견적.csv', path: `/workspace/.bpmn/${conv}/견적.csv` })
  const c3 = await addMessage(SEO.id, t.id, 'agent', 'file', { name: '요구사항.md', path: `/workspace/.bpmn/${conv}/요구사항.md` })
  await addMessage(SEO.id, t.id, 'agent', 'file', { name: '메일첨부.pdf', private: { key: `gmail/${T}/${SEO.id}/m/x.pdf`, owner: SEO.id } })
  // 거의 동시에: 주인과 참여자가 방을 다시 쓴다(두 서버여도 프로젝트의 잠금 하나 — 한 서버 안의 턴은 줄에서 하나씩)
  const PF = await import('../lib/folders/projectFolder.js')
  const PM = await import('../lib/projectMembers.js')
  const both = await Promise.all([PF.ensureFor(SEO, await PM.projectFor(SEO.id, t.id)), PF.ensureFor(TAEO, await PM.projectFor(TAEO.id, t.id))])
  assert.equal(both.filter(Boolean).length, 1, '하나만 만든다')
  const a = await turn(SEO, t, {})
  const b = await turn(TAEO, t, {})
  const own = await q(`select * from pro_folders where settings->>'project' = $1`, [String(t.id)])
  assert.equal(own.length, 1, '전용 폴더는 하나')
  assert.equal(a.w.folder.id, own[0].id)
  assert.equal(b.w.folder.id, own[0].id)
  const f = own[0]
  assert.equal(String(await S.readBlob(f, 'main', '요구사항.md')), '요구사항 고친 것\n')
  assert.equal(String(await S.readBlob(f, 'main', '견적.csv')), '품목,금액\n')
  const lines = (await chips(t.id)).filter((c) => c.imported)
  assert.equal(lines.length, 1, '가져오기는 한 번')
  assert.match(lines[0].text, /이전 산출물 2개를 프로젝트 지식으로 가져왔어요/)
  // 한 번만: 다시 턴을 해도 가져오지 않는다
  await turn(SEO, t, {})
  assert.equal((await chips(t.id)).filter((c) => c.imported).length, 1)
  // 예전 카드는 그대로 열린다(작업 공간의 파일)
  const FC = await import('../lib/fileCards.js')
  for (const c of [c1, c2, c3]) assert.ok((await FC.openFileCard(SEO, c.id)).url, '예전 카드도 열린다')
})

test('휴지통 · 되돌리기 · 영구 삭제가 전용 폴더를 함께 옮긴다', { skip: !db, timeout: 60_000 }, async () => {
  await people()
  const S = await import('../lib/folders/service.js')
  const PF = await import('../lib/folders/projectFolder.js')
  const RT = await import('../lib/roomTrash.js')
  const t = await project(SEO, '지울 프로젝트', { members: [TAEO] })
  const f = await PF.createFor(SEO, t)
  assert.equal((await S.access(f.slug, SEO)).role, 'owner')
  await RT.trashProject(SEO, t.id)
  await assert.rejects(S.access(f.slug, SEO), (e) => e.status === 404, '휴지통에 간 프로젝트의 폴더는 주인에게도 없다')
  await assert.rejects(S.access(f.slug, TAEO), (e) => e.status === 404)
  await RT.restoreProject(SEO, t.id)
  assert.equal((await S.access(f.slug, SEO)).role, 'owner', '되돌리면 함께 돌아온다')
  assert.equal((await S.access(f.slug, TAEO)).role, 'runner')
  await RT.trashProject(SEO, t.id)
  await RT.purgeProject(SEO, t.id)
  assert.equal((await q('select count(*)::int as n from pro_folders where id=$1', [f.id]))[0].n, 0, '영구 삭제하면 함께 지워진다')
  assert.equal(await fs.stat(f.repo_path).catch(() => null), null)
})

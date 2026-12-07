// 산출물을 폴더로 보기 · 하위 폴더 맡기기 — 화면 쪽 규칙(src/folderView.js · src/projectForks.js, spec openspec/changes/
// project-folder-view-handover specs/chat-artifacts · specs/project-room).
//   F-PFH-50 폴더로 들어가고 돌아온다 — 트리 · 경로 막대 · 이름순(숫자는 크기순) · 사라진 폴더는 가까운 폴더로
//   F-PFH-51 최근 순으로 바꾼다 — 이 브라우저가 기억한다(기본은 폴더)
//   F-PFH-52 받자마자 보이는 파일 — 맡은 하위 방: 맡은 폴더 안의 프로젝트 산출물 + 하위 방의 것(같은 경로는 하위 방 것)
//   F-PFH-10 · 13 맡긴 표시 · 「이 폴더 맡기기」가 보이는 곳 — 주인, 또는 맡은 폴더 안
//   F-PFH-30 하위 방 막대 — 범위 밖 변경이 있으면 「범위 밖 변경 되돌리기」가 먼저(만든 사람)
//   F-PFH-53 폴더를 끌어다 멘션해서 맡긴다 — 끌기 항목(src/fileDrag.js pfolder) · 칩으로만 읽는 보내기(folderSend) · 사람 없으면 폴더의 파일로 AI에게
//   F-PFH-55 사람을 끌어다 놓아 폴더와 함께 맡긴다 — 사람 끌기 항목(src/fileDrag.js person) · 파일이면 그 파일이 든 폴더(fileFolder) · 맡길 수 없는 까닭(handBlock)
//            · 폴더 링크의 건너뛰기는 그 방에서 잠깐만(freshJump)
// Run: node --test test/folderView.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../../src/folderView.js'
import { forkActions } from '../../src/projectForks.js'
import { artifactItems } from '../../src/artifactScope.js'
import * as D from '../../src/fileDrag.js'

const card = (id, path, at = '2026-12-07T09:00:00Z', extra = {}) => ({ msg: { id, kind: 'file', created_at: at, content: { name: path.split('/').pop(), projectFile: { path }, ...extra } } })

test('F-PFH-50 폴더로 들어가고 돌아온다', () => {
  const items = [card(1, '교육자료/starter/예제.java'), card(2, '교육자료/docs/목차.md'), card(3, '견적서.md'), card(4, '교육자료/starter/ADR-10.md'), card(5, '교육자료/starter/ADR-2.md')]
  const tree = F.folderTree(items)
  const top = F.folderAt(tree, '')
  assert.deepEqual(top.folders.map((f) => [f.name, f.count]), [['교육자료', 4]])
  assert.deepEqual(top.files.map((x) => x.msg.id), [3])
  assert.deepEqual(top.crumbs, [{ name: '', path: '' }])
  const edu = F.folderAt(tree, '교육자료')
  assert.deepEqual(edu.folders.map((f) => f.name), ['docs', 'starter'])
  assert.deepEqual(edu.crumbs.map((c) => c.path), ['', '교육자료'])
  const st = F.folderAt(tree, '교육자료/starter')
  assert.deepEqual(st.files.map((x) => x.msg.content.name), ['ADR-2.md', 'ADR-10.md', '예제.java'], '숫자는 크기순')
  // (the folder looked at is gone — its files moved: the nearest one still there)
  const gone = F.folderAt(tree, '교육자료/old/v1')
  assert.equal(gone.moved, true)
  assert.equal(gone.path, '교육자료')
  // (one path is one file: the card a merge posted for the same file — another sandbox path — shows once, the newest)
  const merged = F.folderTree([...items, { msg: { id: 6, kind: 'file', created_at: '2026-12-07T11:00:00Z', content: { name: '예제.java', path: '/merge/교육자료/starter/예제.java', projectFile: { path: '교육자료/starter/예제.java' } } } }])
  assert.equal(F.folderAt(merged, '').folders[0].count, 4)
  assert.deepEqual(F.folderAt(merged, '교육자료/starter').files.map((x) => x.msg.id), [5, 4, 6])
  // (a card without a project path: where its sandbox path says it is)
  assert.equal(F.pathIn({ name: 'a.md', relPath: 'x/a.md' }) !== '', true)
})

test('F-PFH-51 최근 순으로 바꾼다 — 이 브라우저가 기억한다', () => {
  const box = new Map()
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) }
  assert.equal(F.readView(storage), 'folders', '처음에는 폴더')
  F.saveView('recent', storage)
  assert.equal(F.readView(storage), 'recent')
  F.saveView('folders', storage)
  assert.equal(F.readView(storage), 'folders')
  // (a private window: no storage — folders, and no throw)
  const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
  assert.equal(F.readView(broken), 'folders')
  F.saveView('recent', broken)
  assert.equal(F.foldersFor('project'), true)
  assert.equal(F.foldersFor('topic'), true)
  assert.equal(F.foldersFor('chat'), false)
  assert.equal(F.foldersFor('conv'), false)
  assert.equal(F.startOf({ scope: '교육자료/starter' }), '교육자료/starter')
  assert.equal(F.startOf({}), '')
})

test('F-PFH-51 최근 순 목록도 같은 파일은 한 줄 — 방의 카드와 병합 카드', () => {
  const pf = (path) => ({ folder: 'pf1', path, line: 'main' })
  const messages = [
    { id: 'a', thread_id: 'p', kind: 'file', created_at: '2026-12-07T09:00:00Z', content: { name: 'README.md', path: '/workspace/t/교육자료/starter/README.md', conv: 'c1', projectFile: pf('교육자료/starter/README.md') } },
    { id: 'b', thread_id: 'p', kind: 'file', created_at: '2026-12-07T09:00:01Z', content: { name: '견적서.md', path: '/workspace/t/견적서.md', projectFile: pf('견적서.md') } },
    { id: 'c', thread_id: 'p', kind: 'file', created_at: '2026-12-07T10:00:00Z', content: { name: 'README.md', path: '/merge/교육자료/starter/README.md', projectFile: pf('교육자료/starter/README.md') } },
    { id: 'd', thread_id: 'p', kind: 'file', created_at: '2026-12-07T08:00:00Z', content: { name: 'old.md', path: '/workspace/t/old.md' } },
  ]
  assert.deepEqual(artifactItems({ scope: 'project', messages }).map((x) => x.msg.id), ['c', 'b', 'd'])
})

test('F-PFH-52 받자마자 보이는 파일 — 맡은 폴더 안의 프로젝트 산출물과 하위 방의 것', () => {
  const project = [card(1, '교육자료/starter/README.md', '2026-12-07T09:00:00Z'), card(2, '교육자료/docs/목차.md'), card(3, '교육자료/starter2/x.md'), card(4, '교육자료/starter/src/a.java', '2026-12-07T08:00:00Z')]
  // (just taken: nothing of its own yet — the project's files in the folder, not outside it, not a folder whose name only starts the same)
  const just = F.scopedItems(project, [], '교육자료/starter')
  assert.deepEqual(just.map((x) => x.msg.id), [1, 4])
  assert.ok(just.every((x) => x.fromProject))
  // (the sub-room changed README.md: its own card instead of the project's)
  const own = [card(9, '교육자료/starter/README.md', '2026-12-07T10:00:00Z')]
  const after = F.scopedItems(project, own, '교육자료/starter')
  assert.deepEqual(after.map((x) => x.msg.id), [9, 4])
  assert.equal(after[0].fromProject, undefined)
  // (no folder: the sub-room's own only — as before)
  assert.deepEqual(F.scopedItems(project, own, '').map((x) => x.msg.id), [9])
  // the box opens at the folder: its way back is 산출물 › 교육자료 › starter
  const at = F.folderAt(F.folderTree(just), F.startOf({ scope: '교육자료/starter' }))
  assert.deepEqual(at.crumbs.map((c) => c.name), ['', '교육자료', 'starter'])
  assert.deepEqual(at.files.map((x) => x.msg.content.name), ['README.md'])
})

test('F-PFH-10 · 13 맡긴 표시 · 「이 폴더 맡기기」가 보이는 곳', () => {
  const hs = [{ id: 'h1', path: '교육자료', open: true }, { id: 'h2', path: '교육자료/starter', open: true }, { id: 'h3', path: '견적', open: false }]
  assert.equal(F.handedAt(hs, '교육자료/starter').id, 'h2')
  assert.equal(F.handedAt(hs, '견적'), null, '닫힌 맡기기는 표시하지 않는다')
  assert.equal(F.handedOver(hs, '교육자료/starter/src').id, 'h2', '가장 가까운 맡긴 폴더')
  assert.equal(F.handedOver(hs, '교육자료/docs').id, 'h1')
  assert.equal(F.handedOver(hs, '교육자료2'), null)
  assert.equal(F.mayHandHere({ hand: true, owner: true }, '아무거나'), true, '주인은 어느 폴더든')
  assert.equal(F.mayHandHere({ hand: true, owner: false, holds: ['교육자료'] }, '교육자료/starter'), true, '맡은 폴더 안은 다시 맡긴다')
  assert.equal(F.mayHandHere({ hand: true, owner: false, holds: ['교육자료'] }, '교육자료2'), false)
  assert.equal(F.mayHandHere({ hand: true, owner: false, holds: [] }, '교육자료'), false)
  assert.equal(F.mayHandHere({ hand: false, owner: true }, '교육자료'), false, '맡길 수 없는 프로젝트(템플릿 · 공유 폴더)')
  assert.equal(F.mayHandHere({ hand: true, owner: true }, ''), false, '맨 위(산출물)는 폴더가 아니다')
})

test('F-PFH-30 하위 방 막대 — 범위 밖 변경이 있으면 되돌리기가 먼저', () => {
  const thread = { id: 't', user_id: 'owner' }
  const base = { id: 'f', conv: 'c', status: 'working', user: { id: 'mem' }, scope: '교육자료/starter' }
  const keys = (f, me) => forkActions(f, thread, me).map((a) => `${a.key}${a.main ? '*' : ''}`)
  assert.deepEqual(keys({ ...base, outside: 0 }, 'mem'), ['pull', 'request*'])
  assert.deepEqual(keys({ ...base, outside: 2 }, 'mem'), ['revert*', 'pull', 'request'])
  assert.deepEqual(keys({ ...base, outside: 2, status: 'requested' }, 'mem'), ['revert*', 'withdraw'])
  // (the owner reviewing someone else's: no revert — only its maker puts back)
  assert.deepEqual(keys({ ...base, outside: 2, status: 'requested' }, 'owner'), ['review*'])
  // (no folder: as before)
  assert.deepEqual(keys({ ...base, scope: undefined, outside: undefined }, 'mem'), ['pull', 'request*'])
})

test('F-PFH-53 폴더를 끌어다 멘션해서 맡긴다 — 끌기 항목과 칩으로만 읽는 보내기', () => {
  const pid = '11111111-2222-3333-4444-555555555555'
  // the drag's item: the project and the folder, nothing else (a hand-made payload with .. or no project is not one)
  assert.deepEqual(D.projectFolderItem(pid, '교육자료/starter/'), { src: 'pfolder', thread: pid, path: '교육자료/starter', name: 'starter' })
  assert.equal(D.validFolderItem({ src: 'pfolder', thread: pid, path: '교육자료/../비밀' }), null)
  assert.equal(D.validFolderItem({ src: 'pfolder', thread: 'not-a-project', path: 'a' }), null)
  assert.equal(D.validFolderItem({ src: 'folder', thread: pid, path: 'a' }), null)
  assert.equal(D.validFolderItem({ src: 'pfolder', thread: pid, path: '' }), null)
  // only the chat composer takes it: its own type, not the files' (a messenger conversation · a folder never see it)
  assert.equal(D.folderDrag([D.PFOLDER_TYPE]), true)
  assert.equal(D.dragKind([D.PFOLDER_TYPE]), null)
  assert.equal(D.folderOf({ dataTransfer: { getData: (t) => (t === D.PFOLDER_TYPE ? JSON.stringify({ src: 'pfolder', thread: pid, path: '교육자료/starter' }) : '') } }).path, '교육자료/starter')
  assert.equal(D.folderOf({ dataTransfer: { getData: () => 'not json' } }), null)
  const it = D.projectFolderItem(pid, '교육자료/starter')
  assert.equal(D.zoneWords('chat', [it]), '놓고 @로 사람을 고르면 이 폴더를 맡겨요')

  const items = [card('a', '교육자료/starter/README.md', '2026-12-07T09:00:00Z'), card('b', '교육자료/starter/src/Main.java', '2026-12-07T10:00:00Z'), card('c', '교육자료/docs/목차.md'), card('d', '견적서.md')]
  const folder = { thread: pid, path: '교육자료/starter' }
  // a person chipped by @ → 「이 폴더 맡기기」 filled in: the first person, the words as what is asked (cut to 200) — never read from the words
  const person = F.folderSend({ folder, chips: [{ type: 'user', id: 'u-taeo', label: '문태오' }, { type: 'user', id: 'u-harang', label: '윤하람' }], text: '  견적 근거를 이번 주에 채워 주세요  ', items })
  assert.deepEqual(person, { handover: { threadId: pid, path: '교육자료/starter', to: 'u-taeo', note: '견적 근거를 이번 주에 채워 주세요' } })
  assert.equal(F.folderSend({ folder, chips: [{ type: 'user', id: 'u1' }], text: 'x'.repeat(300), items }).handover.note.length, F.NOTE_MAX)
  // the words alone say nothing: 「@문태오」 typed, no chip → the AI is asked
  assert.ok(F.folderSend({ folder, chips: [], text: '@문태오 이거 맡아 줘', items }).ask)
  // only a role → the same sheet, the person picked there
  assert.equal(F.folderSend({ folder, chips: [{ type: 'role', role: '강사' }], text: '', items }).handover.to, null)
  // nobody → the folder's files, all the way down, newest first (one per path), as what the AI reads
  assert.deepEqual(F.folderSend({ folder, chips: [], text: '정리해 줘', items }).ask.map((m) => m.id), ['b', 'a'])
  assert.deepEqual(F.filesUnder(items, '교육자료', 2).map((m) => m.id), ['b', 'a'])
  assert.deepEqual(F.filesUnder(items, '없는/폴더'), [])
  assert.equal(F.folderSend({ folder: null, chips: [], items }), null)
})

test('F-PFH-55 사람을 끌어다 놓아 폴더와 함께 맡긴다 — 사람 끌기 항목 · 파일이면 그 파일이 든 폴더 · 맡길 수 없는 까닭', () => {
  const pid = '11111111-2222-3333-4444-555555555555'
  const uid = 'aaaaaaaa-0000-0000-0000-000000000002'
  // the drag's item: who and which project — nothing hand-made (no id, a bad id, no name, another kind)
  assert.deepEqual(D.validPersonItem({ src: 'person', id: uid, name: '윤하람', thread: pid }), { src: 'person', id: uid, name: '윤하람', thread: pid })
  assert.equal(D.validPersonItem({ src: 'person', id: 'x', name: '윤하람' }), null)
  assert.equal(D.validPersonItem({ src: 'person', id: uid, name: '  ' }), null)
  assert.equal(D.validPersonItem({ src: 'pfolder', id: uid, name: '윤하람' }), null)
  assert.deepEqual(D.validPersonItem({ src: 'person', id: uid, name: '윤하람', thread: 'nope' }), { src: 'person', id: uid, name: '윤하람' })
  // only the chat composer takes it: its own type — not the files' (a messenger conversation · a folder never see it)
  assert.equal(D.personDrag([D.PERSON_TYPE]), true)
  assert.equal(D.dragKind([D.PERSON_TYPE]), null)
  assert.equal(D.folderDrag([D.PERSON_TYPE]), false)
  assert.equal(D.personOf({ dataTransfer: { getData: (t) => (t === D.PERSON_TYPE ? JSON.stringify({ src: 'person', id: uid, name: '윤하람', thread: pid }) : '') } }).id, uid)
  assert.equal(D.personOf({ dataTransfer: { getData: () => '{' } }), null)
  assert.equal(D.zoneWords('chat', [{ src: 'person', id: uid, name: '윤하람' }]), '놓으면 @윤하람 — 폴더와 함께 보내면 맡겨요')
  assert.equal(D.zoneWords('folder', [{ src: 'person', id: uid, name: '윤하람' }]), '사람은 대화 입력창에 놓아요')

  // a person with a file of the project chipped: the folder the file is in — a file at the top has none (the top is the project)
  const items = [card('a', '교육자료/docs/목차.md'), card('b', '견적서.md'), card('c', '교육자료/starter/src/Main.java')]
  assert.deepEqual(F.fileFolder(items, ['a']), { path: '교육자료/docs', file: '목차.md' })
  assert.deepEqual(F.fileFolder(items, ['c']), { path: '교육자료/starter/src', file: 'Main.java' })
  assert.equal(F.fileFolder(items, ['b']), null)
  assert.deepEqual(F.fileFolder(items, ['b', 'a']), { path: '교육자료/docs', file: '목차.md' }, '맨 위 파일 다음의 폴더 안 파일')
  assert.equal(F.fileFolder(items, ['zzz']), null, '이 방이 보여 주지 않는 카드는 이 프로젝트의 것이 아니다')
  assert.equal(F.fileFolder(items, []), null)
  // …and then the same as a folder: a person chipped hands it, with the words as what is asked
  const ff = F.fileFolder(items, ['a'])
  assert.deepEqual(F.folderSend({ folder: { thread: pid, path: ff.path }, chips: [{ type: 'user', id: uid, label: '윤하람' }], text: ' 목차 손봐 주세요 ', items }).handover,
    { threadId: pid, path: '교육자료/docs', to: uid, note: '목차 손봐 주세요' })

  // why this person cannot hand it, as the room's list says (the server decides again)
  const owner = { hand: true, owner: true, holds: [] }
  const holder = { hand: true, owner: false, holds: ['교육자료/starter'] }
  const member = { hand: true, owner: false, holds: [] }
  const open = [{ path: '교육자료/docs', open: true }]
  assert.equal(F.handBlock(owner, [], '교육자료/docs'), null)
  assert.equal(F.handBlock(owner, open, '교육자료/docs'), 'taken')
  assert.equal(F.handBlock(holder, [], '교육자료/starter/src'), null)
  assert.equal(F.handBlock(holder, [], '교육자료/docs'), 'owner_or_holder')
  assert.equal(F.handBlock(member, [], '교육자료/docs'), 'owner_or_holder')
  assert.equal(F.handBlock(null, [], '교육자료/docs'), null, '목록이 아직 없으면 서버가 정한다')

  // a folder link's jump: the room on screen, and only for a while
  const j = { threadId: pid, path: '교육자료/docs', at: 1_000_000 }
  assert.equal(F.freshJump(j, pid, 1_000_000 + 1000), true)
  assert.equal(F.freshJump(j, pid, 1_000_000 + F.JUMP_MS + 1), false)
  assert.equal(F.freshJump(j, 'another', 1_000_000), false)
  assert.equal(F.freshJump(null, pid), false)
})

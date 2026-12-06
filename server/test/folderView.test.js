// 산출물을 폴더로 보기 · 하위 폴더 맡기기 — 화면 쪽 규칙(src/folderView.js · src/projectForks.js, spec openspec/changes/
// project-folder-view-handover specs/chat-artifacts · specs/project-room).
//   F-PFH-50 폴더로 들어가고 돌아온다 — 트리 · 경로 막대 · 이름순(숫자는 크기순) · 사라진 폴더는 가까운 폴더로
//   F-PFH-51 최근 순으로 바꾼다 — 이 브라우저가 기억한다(기본은 폴더)
//   F-PFH-52 받자마자 보이는 파일 — 맡은 하위 방: 맡은 폴더 안의 프로젝트 산출물 + 하위 방의 것(같은 경로는 하위 방 것)
//   F-PFH-10 · 13 맡긴 표시 · 「이 폴더 맡기기」가 보이는 곳 — 주인, 또는 맡은 폴더 안
//   F-PFH-30 하위 방 막대 — 범위 밖 변경이 있으면 「범위 밖 변경 되돌리기」가 먼저(만든 사람)
// Run: node --test test/folderView.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../../src/folderView.js'
import { forkActions } from '../../src/projectForks.js'
import { artifactItems } from '../../src/artifactScope.js'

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

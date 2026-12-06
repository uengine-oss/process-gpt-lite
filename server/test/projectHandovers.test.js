// 프로젝트의 하위 폴더를 팀원에게 맡기기 — the rules without a database (lib/projectHandovers.js · lib/projectForks.js scope · folders/git.js narrow;
// spec openspec/changes/project-folder-view-handover specs/project-room).
//   F-PFH-01 맡길 폴더의 경로: 한 가지 꼴, 프로젝트 폴더 밖 · .git · 맨 위는 안 됨
//   F-PFH-02 누가 맡기나: 주인은 아무 폴더, 맡은 사람은 맡은 폴더 안만 · 누가 답하나: 받기 · 거절은 받은 사람, 거두기는 맡긴 사람이나 주인
//   F-PFH-03 단계: 맡김 → 받음 → 진행 → 돌려줌 → 반영 · 되돌림
//   F-PFH-04 맡은 폴더 밖을 바꾼 작업본은 병합 요청 · 병합을 받지 않는다(바뀐 파일 이름을 말한다)
//   F-PFH-05 사건 꼴: 누가 · 누구에게서 · 누구에게 · 어느 폴더 · 무엇 — 부탁 글과 파일 이름은 넣지 않는다
//   F-PFH-06 맡은 폴더만 꺼낸 작업 폴더: 그 폴더만 보이고, 커밋은 그 폴더 안만
// Run: NODE_PATH=… node --test test/projectHandovers.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const H = await import('../lib/projectHandovers.js')
const PK = await import('../lib/projectForks.js')
const G = await import('../lib/folders/git.js')

test('F-PFH-01 맡길 폴더의 경로는 한 가지 꼴이고, 프로젝트 폴더 밖이나 .git · 맨 위는 안 된다', () => {
  assert.equal(H.normPath('starter/docs'), 'starter/docs')
  assert.equal(H.normPath('/starter//docs/'), 'starter/docs')
  assert.equal(H.normPath('starter\\docs'), 'starter/docs')
  assert.equal(H.normPath('./starter/./docs'), 'starter/docs')
  assert.equal(H.normPath('starter/.specify/memory'), 'starter/.specify/memory')
  // (one Unicode form: the folder's name as git has it)
  assert.equal(H.normPath('교육자료'.normalize('NFD')), '교육자료'.normalize('NFC'))
  for (const bad of ['', '/', '.', '..', 'a/../b', '../a', '.git', 'a/.git/x', 'A/.GIT', 'a\u0000b', 'a‮b', ' a', 'a /b', null, 7, {}]) assert.equal(H.normPath(bad), null, String(bad))
  assert.equal(H.normPath(Array.from({ length: 21 }, () => 'a').join('/')), null)
  assert.equal(H.normPath('a'.repeat(301)), null)
  assert.ok(H.within('starter/docs/a.md', 'starter/docs'))
  assert.ok(H.within('starter/docs', 'starter/docs'))
  assert.ok(!H.within('starter/docs2/a.md', 'starter/docs'))
  assert.ok(!H.within('starter', 'starter/docs'))
  assert.ok(H.within('anything', null))
})

test('F-PFH-02 주인은 아무 폴더나 맡기고, 맡은 사람은 맡은 폴더 안만 다시 나눠 맡긴다 · 받기 · 거절은 받은 사람만', () => {
  assert.equal(H.mayHand('starter', { owner: true }), null)
  assert.equal(H.mayHand('starter/docs', { holds: ['starter'] }), null)
  assert.equal(H.mayHand('starter', { holds: ['starter'] }), null)
  assert.equal(H.mayHand('docs', { holds: ['starter'] }), 'owner_or_holder')
  assert.equal(H.mayHand('starter2/x', { holds: ['starter'] }), 'owner_or_holder')
  assert.equal(H.mayHand('starter', {}), 'owner_or_holder')
  assert.equal(H.mayAnswer('accept', { to: true }), null)
  assert.equal(H.mayAnswer('accept', { from: true, owner: true }), 'receiver_only')
  assert.equal(H.mayAnswer('decline', { to: true }), null)
  assert.equal(H.mayAnswer('cancel', { from: true }), null)
  assert.equal(H.mayAnswer('cancel', { owner: true }), null)
  assert.equal(H.mayAnswer('cancel', { to: true }), 'giver_or_owner')
  assert.match(H.whyText('owner_or_holder'), /주인|owner/)
  // a handover moves only from 맡김 (one conditional update — a second answer finds it moved)
  assert.equal(H.nextOf('accept', 'offered'), 'accepted')
  assert.equal(H.nextOf('decline', 'offered'), 'declined')
  assert.equal(H.nextOf('cancel', 'offered'), 'cancelled')
  for (const s of ['accepted', 'declined', 'cancelled']) for (const a of ['accept', 'decline', 'cancel']) assert.equal(H.nextOf(a, s), null, `${a} from ${s}`)
})

test('F-PFH-03 단계: 맡김 → 받음 → 진행 → 돌려줌 → 반영 · 되돌림', () => {
  const h = (status) => ({ id: 'h', status })
  assert.equal(H.stageOf(h('offered')), 'handed')
  assert.equal(H.stageOf(h('accepted'), { status: 'working' }), 'accepted')
  assert.equal(H.stageOf(h('accepted'), { status: 'working' }, { started: true }), 'working')
  assert.equal(H.stageOf(h('accepted'), { status: 'requested' }, { started: true }), 'requested')
  assert.equal(H.stageOf(h('accepted'), { status: 'merging' }), 'merging')
  assert.equal(H.stageOf(h('accepted'), { status: 'conflicted' }), 'merging')
  assert.equal(H.stageOf(h('accepted'), { status: 'merged' }), 'merged')
  assert.equal(H.stageOf(h('accepted'), { status: 'discarded' }), 'ended')
  assert.equal(H.stageOf(h('declined')), 'ended')
  assert.equal(H.stageOf(h('cancelled')), 'ended')
  assert.deepEqual(['handed', 'accepted', 'working', 'requested', 'merged', 'ended'].map(H.stageText), ['맡김', '받음', '진행', '돌려줌', '반영', '되돌림'])
  // open: the folder is someone's now
  assert.ok(H.isOpen(h('offered')))
  assert.ok(H.isOpen(h('accepted'), { status: 'requested' }))
  assert.ok(!H.isOpen(h('accepted'), { status: 'merged' }))
  assert.ok(!H.isOpen(h('declined')))
  // the view: who · which folder · the stage · its sub-room
  const v = H.viewOf({ id: 'h1', path: 'starter', from_user: 'a', to_user: 'b', status: 'accepted', fork_id: 'f1', note: '시작 코드 부탁해요' },
    { names: new Map([['a', { name: '한서윤' }], ['b', { name: '문태오' }]]), forks: new Map([['f1', { id: 'f1', conv: 'c1', status: 'working' }]]), started: new Set(['h1']) })
  assert.equal(v.stage, 'working')
  assert.equal(v.stageText, '진행')
  assert.deepEqual([v.from.name, v.to.name, v.fork.conv, v.open], ['한서윤', '문태오', 'c1', true])
})

test('F-PFH-04 맡은 폴더 밖을 바꾼 작업본은 병합 요청 · 병합을 받지 않는다', () => {
  const ch = [{ path: 'starter/a.java', change: 'M' }, { path: '.gitattributes', change: 'M' }, { path: 'README.md', change: 'A' }, { path: 'starter2/x', change: 'D' }]
  assert.deepEqual(PK.outsideOf(ch, 'starter').map((c) => c.path), ['README.md', 'starter2/x'])
  assert.deepEqual(PK.outsideOf(ch, null), [])
  assert.equal(PK.scopeRefusal({ scope: 'starter' }, [{ path: 'starter/a.java' }]), null)
  assert.equal(PK.scopeRefusal({ scope: null }, ch), null)
  const e = PK.scopeRefusal({ scope: 'starter' }, ch)
  assert.equal(e.status, 409)
  assert.equal(e.code, 'scope')
  assert.match(e.message, /starter\/.*README\.md, starter2\/x/)
})

test('F-PFH-05 사건 꼴: 누가 · 누구에게서 · 누구에게 · 어느 폴더 · 무엇 — 부탁 글과 파일 이름은 넣지 않는다', () => {
  const h = { id: '11111111-1111-4111-8111-111111111111', thread_id: '22222222-2222-4222-8222-222222222222', path: 'starter/docs', from_user: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    to_user: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', parent_id: '33333333-3333-4333-8333-333333333333', fork_id: null, note: '고객사 이름이 든 부탁' }
  const e = H.eventOf(h, 'requested', { actor: h.to_user, fork: '44444444-4444-4444-8444-444444444444', data: { files: 3, partial: true, name: 'secret.md', note: '부탁' } })
  assert.deepEqual(Object.keys(e).sort(), ['actor_id', 'data', 'fork_id', 'from_id', 'handover_id', 'kind', 'path', 'tenant_id', 'thread_id', 'to_id'])
  assert.equal(e.kind, 'requested')
  assert.equal(e.path, 'starter/docs')
  assert.equal(e.actor_id, h.to_user)
  assert.equal(e.fork_id, '44444444-4444-4444-8444-444444444444')
  assert.deepEqual(e.data, { parent: h.parent_id, files: 3, partial: true })
  assert.ok(!JSON.stringify(e).includes('부탁'))
  assert.throws(() => H.eventOf(h, 'whatever'))
  assert.deepEqual(H.KINDS, ['handed', 'accepted', 'declined', 'cancelled', 'started', 'requested', 'withdrawn', 'returned', 'conflicted', 'merged', 'discarded'])
})

test('F-PFH-06 맡은 폴더만 꺼낸 작업 폴더: 그 폴더만 보이고, 커밋은 그 폴더 안만 — 밖에 쓴 것은 커밋에 들지 않는다', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pfh-'))
  const repo = path.join(root, 'repo')
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' })
  await fs.mkdir(path.join(repo, 'starter/src'), { recursive: true })
  await fs.mkdir(path.join(repo, 'docs'), { recursive: true })
  await fs.mkdir(path.join(repo, '[초안] 자료'), { recursive: true })
  await fs.writeFile(path.join(repo, 'README.md'), 'top\n')
  await fs.writeFile(path.join(repo, 'starter/src/A.java'), 'class A {}\n')
  await fs.writeFile(path.join(repo, 'docs/a.md'), 'doc\n')
  await fs.writeFile(path.join(repo, '[초안] 자료/x.md'), 'x\n')
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, 'add', '-A')
  git(repo, 'commit', '-qm', 'init')
  git(repo, 'branch', 'var/f/x')
  const wt = path.join(root, 'wt')
  git(repo, 'worktree', 'add', '-q', wt, 'var/f/x')
  try {
    assert.equal(await G.narrowedTo(wt), null)
    await G.narrow(wt, 'starter')
    assert.deepEqual(await G.narrowedTo(wt), ['starter'])
    // only the folder is on disk
    assert.ok(await fs.stat(path.join(wt, 'starter/src/A.java')).catch(() => null))
    assert.equal(await fs.stat(path.join(wt, 'README.md')).catch(() => null), null)
    assert.equal(await fs.stat(path.join(wt, 'docs')).catch(() => null), null)
    // written inside and outside: only inside is committed, the outside stays as it was in the branch
    await fs.writeFile(path.join(wt, 'starter/src/A.java'), 'class A { int x; }\n')
    await fs.writeFile(path.join(wt, 'starter/B.java'), 'class B {}\n')
    await fs.writeFile(path.join(wt, 'README.md'), 'changed outside\n')
    await fs.mkdir(path.join(wt, 'docs'), { recursive: true })
    await fs.writeFile(path.join(wt, 'docs/new.md'), 'new outside\n')
    assert.deepEqual((await G.strayPaths(wt, 'starter')).sort(), ['README.md', 'docs/new.md'])
    const sha = await G.commitAll(wt, 'work', { name: 't', email: 't@t' })
    assert.ok(sha)
    const files = git(repo, 'diff', '--name-only', 'main', 'var/f/x').trim().split('\n').sort()
    assert.deepEqual(files, ['starter/B.java', 'starter/src/A.java'])
    assert.equal(git(repo, 'show', 'var/f/x:README.md'), 'top\n')
    // nothing inside changed: nothing committed (the outside files are not a change of the branch)
    assert.equal(await G.commitAll(wt, 'again', { name: 't', email: 't@t' }), null)
    // a folder whose name git's patterns would read as marks is narrowed to as written
    await G.narrow(wt, '[초안] 자료')
    assert.deepEqual(await G.narrowedTo(wt), ['[초안] 자료'])
    assert.ok(await fs.stat(path.join(wt, '[초안] 자료/x.md')).catch(() => null))
    assert.equal(await fs.stat(path.join(wt, 'starter')).catch(() => null), null)
    // widened again (a whole fork's turn in a checkout left narrowed): everything is back, and commits stage everything
    await G.narrow(wt, null)
    assert.equal(await G.narrowedTo(wt), null)
    assert.ok(await fs.stat(path.join(wt, 'starter/src/A.java')).catch(() => null))
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})

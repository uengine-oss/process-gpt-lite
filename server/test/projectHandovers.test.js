// 프로젝트의 하위 폴더를 팀원에게 맡기기 — the rules without a database (lib/projectHandovers.js · lib/projectForks.js scope · folders/git.js commitAll scope;
// spec openspec/changes/project-folder-view-handover specs/project-room).
//   F-PFH-01 맡길 폴더의 경로: 한 가지 꼴, 프로젝트 폴더 밖 · .git · 맨 위는 안 됨
//   F-PFH-02 누가 맡기나: 주인은 아무 폴더, 맡은 사람은 맡은 폴더 안만 · 누가 답하나: 받기 · 거절은 받은 사람, 거두기는 맡긴 사람이나 주인
//   F-PFH-03 단계: 맡김 → 받음 → 진행 → 돌려줌 → 반영 · 되돌림
//   F-PFH-04 맡은 폴더 밖을 바꾼 작업본은 기본으로 병합하지 않는다(바뀐 파일 이름 · 「범위 밖까지 병합」을 말한다)
//   F-PFH-05 사건 꼴: 누가 · 누구에게서 · 누구에게 · 어느 폴더 · 무엇 — 부탁 글과 파일 이름은 넣지 않는다
//   F-PFH-06 맡은 작업본의 작업 폴더: 프로젝트 전체가 보이고(스킬 · 참고 문서), 커밋은 맡은 폴더 안만 — 밖에서 바꾼 것은 이름이 남는다
//   F-PFH-08 병합하는 사람(주인)이 고르면 밖의 변경도 함께 병합한다 · 폴더의 속성 파일은 그 길로도 들지 않는다 · 고르는 것은 주인만(12-08)
//   F-PFH-07 지도 셈의 원천(lib/ontology/handoverSource.js): 맡기기 하나 = 건 하나, 사건 = 일반적인 단계 이름 · 한 사람 · 역할, 흐름이 아닌 사건은 빠짐,
//            출처 셈은 맡기기 수(build.js sourceCounts) — 경로 · 부탁 글은 읽지 않으므로 넣을 수도 없다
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

test('F-PFH-04 맡은 폴더 밖을 바꾼 작업본은 기본으로 병합하지 않는다', () => {
  const ch = [{ path: 'starter/a.java', change: 'M' }, { path: '.gitattributes', change: 'M' }, { path: 'README.md', change: 'A' }, { path: 'starter2/x', change: 'D' }]
  assert.deepEqual(PK.outsideOf(ch, 'starter').map((c) => c.path), ['.gitattributes', 'README.md', 'starter2/x'], '맨 위의 속성 파일도 밖이다(병합 방식이 바뀐다)')
  // (a Mac may write the folder's name decomposed: it is the same folder)
  assert.deepEqual(PK.outsideOf([{ path: '교육자료/a.md'.normalize('NFD'), change: 'A' }], '교육자료'), [])
  assert.equal(PK.within('교육자료/a.md', '교육자료'.normalize('NFD')), true)
  assert.deepEqual(PK.outsideOf(ch, null), [])
  assert.equal(PK.scopeRefusal({ scope: 'starter' }, [{ path: 'starter/a.java' }]), null)
  assert.equal(PK.scopeRefusal({ scope: null }, ch), null)
  const e = PK.scopeRefusal({ scope: 'starter' }, ch)
  assert.equal(e.status, 409)
  assert.equal(e.code, 'scope')
  assert.match(e.message, /starter\/.*README\.md, starter2\/x/)
  assert.match(e.message, /범위 밖까지 병합/, '함께 병합하는 길을 말한다')
  // 「범위 밖 변경 되돌리기」 is the working copy's person's, as its other work (spec 「맡은 폴더 밖의 변경은 기본으로 병합하지 않고 …」)
  assert.equal(PK.may('revert', { creator: true }), null)
  assert.equal(PK.may('revert', { owner: true }), 'creator_only')
  assert.equal(PK.may('revert', { creator: true, left: true }), 'creator_only')
})

test('F-PFH-08 병합하는 사람(프로젝트 주인)이 고르면 맡은 폴더 밖의 변경도 함께 병합한다 — 폴더의 속성 파일은 빼고', () => {
  const ch = [{ path: 'starter/a.java', change: 'M' }, { path: 'README.md', change: 'A' }, { path: 'starter2/x', change: 'D' }]
  // (the owner's choice: the outside goes in too — nothing refused)
  assert.equal(PK.scopeRefusal({ scope: 'starter' }, ch, { include: true }), null)
  assert.equal(PK.scopeRefusal({ scope: 'starter' }, [{ path: 'starter/a.java' }], { include: true }), null)
  // (the folder's attributes file at the top never goes in that way: put back first)
  const withAttrs = [...ch, { path: '.gitattributes', change: 'M' }]
  assert.deepEqual(PK.neverOf(withAttrs, 'starter').map((c) => c.path), ['.gitattributes'])
  assert.deepEqual(PK.neverOf(withAttrs, null), [])
  const e = PK.scopeRefusal({ scope: 'starter' }, withAttrs, { include: true })
  assert.deepEqual([e.status, e.code], [409, 'scope_never'])
  assert.match(e.message, /\.gitattributes/)
  assert.match(e.message, /범위 밖 변경 되돌리기/)
  // (who may choose it: the project's owner — the one who merges; its maker, anyone else, one who left: no)
  assert.equal(PK.may('mergeOutside', { owner: true }), null)
  assert.equal(PK.may('mergeOutside', { owner: true, creator: true }), null)
  assert.equal(PK.may('mergeOutside', { creator: true }), 'owner_only')
  assert.equal(PK.may('mergeOutside', {}), 'owner_only')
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

test('F-PFH-06 맡은 작업본의 작업 폴더는 프로젝트 전체이고, 커밋은 맡은 폴더 안만 — 밖에서 바꾼 것은 커밋에 들지 않고 이름이 남는다', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pfh-'))
  const repo = path.join(root, 'repo')
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' })
  await fs.mkdir(path.join(repo, 'starter/src'), { recursive: true })
  await fs.mkdir(path.join(repo, 'docs'), { recursive: true })
  await fs.mkdir(path.join(repo, '[초안] 자료'), { recursive: true })
  await fs.mkdir(path.join(repo, '.claude/skills/rules'), { recursive: true })
  await fs.writeFile(path.join(repo, '.claude/skills/rules/SKILL.md'), '---\nname: rules\n---\n')
  await fs.writeFile(path.join(repo, 'CLAUDE.md'), 'memory\n')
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
    // the whole project is on disk: the skills, CLAUDE.md, the other folders (spec 「맡은 작업본에서는 프로젝트 전체를 읽고 맡은 폴더만 담는다」)
    for (const f of ['.claude/skills/rules/SKILL.md', 'CLAUDE.md', 'README.md', 'docs/a.md', 'starter/src/A.java']) assert.ok(await fs.stat(path.join(wt, f)).catch(() => null), f)
    // written inside and outside: only inside is committed, the outside stays as it was in the branch
    await fs.writeFile(path.join(wt, 'starter/src/A.java'), 'class A { int x; }\n')
    await fs.writeFile(path.join(wt, 'starter/B.java'), 'class B {}\n')
    await fs.writeFile(path.join(wt, 'README.md'), 'changed outside\n')
    await fs.writeFile(path.join(wt, 'CLAUDE.md'), 'memory changed\n')
    await fs.writeFile(path.join(wt, 'docs/new.md'), 'new outside\n')
    await fs.rm(path.join(wt, 'docs/a.md'))
    assert.deepEqual((await G.strayPaths(wt, 'starter')).sort(), ['CLAUDE.md', 'README.md', 'docs/a.md', 'docs/new.md'])
    const sha = await G.commitAll(wt, 'work', { name: 't', email: 't@t' }, { scope: 'starter' })
    assert.ok(sha)
    const files = git(repo, 'diff', '--name-only', 'main', 'var/f/x').trim().split('\n').sort()
    assert.deepEqual(files, ['starter/B.java', 'starter/src/A.java'])
    assert.equal(git(repo, 'show', 'var/f/x:README.md'), 'top\n')
    assert.equal(git(repo, 'show', 'var/f/x:docs/a.md'), 'doc\n')
    // nothing inside changed: nothing committed (the outside files are not a change of the branch) — they stay named
    assert.equal(await G.commitAll(wt, 'again', { name: 't', email: 't@t' }, { scope: 'starter' }), null)
    assert.equal((await G.strayPaths(wt, 'starter')).length, 4)
    // a folder whose name git's pathspec would read as marks is taken as written; an empty one commits nothing
    await fs.writeFile(path.join(wt, '[초안] 자료/x.md'), 'x2\n')
    assert.ok(await G.commitAll(wt, 'draft', { name: 't', email: 't@t' }, { scope: '[초안] 자료' }))
    assert.equal(git(repo, 'show', 'var/f/x:[초안] 자료/x.md'), 'x2\n')
    assert.equal(await G.commitAll(wt, 'none', { name: 't', email: 't@t' }, { scope: 'nothing/here' }), null)
    // no scope (a whole fork's turn): everything is staged
    assert.ok(await G.commitAll(wt, 'all', { name: 't', email: 't@t' }))
    assert.equal(git(repo, 'show', 'var/f/x:README.md'), 'changed outside\n')
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})

test('F-PFH-07 지도 셈의 원천: 맡기기 하나가 건 하나, 사건은 일반적인 단계 이름과 그 일을 한 사람 · 역할뿐', async () => {
  const HS = await import('../lib/ontology/handoverSource.js')
  const B = await import('../lib/ontology/build.js')
  const at = (h) => new Date(Date.UTC(2026, 11, 7, h)).toISOString()
  const rows = [
    { handover_id: 'h1', kind: 'handed', actor_id: 'u1', at: at(1), name: '한서윤' },
    { handover_id: 'h1', kind: 'accepted', actor_id: 'u2', at: at(2), name: '문태오' },
    { handover_id: 'h1', kind: 'withdrawn', actor_id: 'u2', at: at(3), name: '문태오' },
    { handover_id: 'h1', kind: 'requested', actor_id: 'u2', at: at(4), name: '문태오' },
    { handover_id: 'h1', kind: 'merged', actor_id: 'u1', at: at(5), name: '한서윤' },
    { handover_id: 'h2', kind: 'handed', actor_id: 'u1', at: at(6), name: '한서윤' },
    { handover_id: 'h2', kind: 'declined', actor_id: null, at: at(7), name: null },
    { handover_id: null, kind: 'handed', actor_id: 'u1', at: at(8) },
  ]
  const evs = HS.handoverMiningEvents(rows, new Map([['u1', '교육 운영']]))
  assert.deepEqual(evs.map((e) => [e.case, e.task, e.role]), [
    ['handover:h1', '폴더 맡기기', '교육 운영'], ['handover:h1', '맡은 폴더 받기', '문태오'], ['handover:h1', '맡은 폴더 돌려주기', '문태오'],
    ['handover:h1', '맡은 폴더 반영', '교육 운영'], ['handover:h2', '폴더 맡기기', '교육 운영'], ['handover:h2', '맡기기 거절', '담당자']])
  assert.ok(evs.every((e) => e.source === 'project_handover' && e.ref === null && !e.arts.length && e.said === e.task))
  assert.deepEqual(evs[1].actor, { id: 'u2', name: '문태오', agent: false })
  assert.deepEqual(Object.keys(evs[0]).sort(), ['actor', 'arts', 'at', 'case', 'person', 'ref', 'role', 'said', 'source', 'task', 'who'], '경로 · 부탁 · 프로젝트는 없다')
  assert.deepEqual(B.sourceCounts([...evs, { source: 'mail_history' }]), { mail_history: 1, project_handover: 2 })
  assert.deepEqual(Object.values(HS.HANDOVER_TASKS).length, 8)
})

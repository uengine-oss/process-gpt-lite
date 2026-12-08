// 폴더 메뉴의 「팀원에게 공유」 — 프로젝트 폴더 링크(server lib/projectFolderRef.js · lib/fileRefs.js forSend · decorate, spec openspec/changes/
// project-folder-view-handover specs/chat-artifacts 「폴더 메뉴에서 팀원에게 폴더 링크를 보낸다」). Without a database: who sees the project is
// lib/projectMembers.js projectFor, stood in for here.
//   F-PFH-54 보내는 사람은 그 프로젝트를 볼 수 있어야 하고, 받는 쪽은 참여자만 길(프로젝트 · 폴더)을 받는다 — 아니면 이름과 경로만
// Run: node --test --experimental-test-module-mocks test/projectFolderRef.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

const PID = '11111111-2222-3333-4444-555555555555'
const OWNER = 'aaaaaaaa-0000-0000-0000-000000000001'
const MEMBER = 'aaaaaaaa-0000-0000-0000-000000000002'
const OUTSIDER = 'aaaaaaaa-0000-0000-0000-000000000003'
const asked = []
const pmUrl = new URL('../lib/projectMembers.js', import.meta.url).href
const realPM = await import(pmUrl)
mock.module(pmUrl, {
  namedExports: {
    ...realPM,
    projectFor: async (userId, threadId) => {
      asked.push([userId, threadId])
      if (threadId !== PID) return null
      if (userId === OWNER) return { id: PID, kind: 'project', user_id: OWNER, title: '신입 교육 준비' }
      if (userId === MEMBER) return { id: PID, kind: 'project', user_id: OWNER, title: '신입 교육 준비', member: true }
      return null
    },
  },
})
const PFR = await import('../lib/projectFolderRef.js')
const FR = await import('../lib/fileRefs.js')

test('F-PFH-54 폴더 링크 — 보내는 사람은 프로젝트를 볼 수 있어야 하고, 받는 쪽은 참여자만 길을 받는다', async () => {
  // the path: one way of writing it, nothing that climbs out or hides text
  assert.equal(PFR.folderPath('교육자료\\starter/'), '교육자료/starter')
  assert.equal(PFR.folderPath('교육자료/../비밀'), null)
  assert.equal(PFR.folderPath('.git/hooks'), null)
  assert.equal(PFR.folderPath('교육자료/‮starter'), null)
  assert.equal(PFR.folderPath(''), null)

  // sent by someone of the project: the link the message keeps
  const r = await PFR.forSend({ id: MEMBER }, { type: 'pfolder', threadId: PID, path: '교육자료/starter' })
  // (not the project's name: the row is read as it is elsewhere — the name comes again for each viewer of the project)
  assert.deepEqual(r, { type: 'pfolder', threadId: PID, path: '교육자료/starter', name: 'starter' })
  assert.equal(PFR.urlOf(r), `/projects/${PID}?folder=${encodeURIComponent('교육자료/starter')}`)
  // not someone of it — or a bad path: refused, nothing kept
  await assert.rejects(PFR.forSend({ id: OUTSIDER }, { type: 'pfolder', threadId: PID, path: '교육자료/starter' }), (e) => e.status === 404)
  await assert.rejects(PFR.forSend({ id: MEMBER }, { type: 'pfolder', threadId: PID, path: '../x' }), (e) => e.status === 400)
  await assert.rejects(PFR.forSend({ id: MEMBER }, { type: 'pfolder', threadId: 'x', path: 'a' }), (e) => e.status === 400)

  // the messenger's send (lib/fileRefs.js forSend): the same check, the same folder once
  const refs = await FR.forSend({ id: OWNER }, [{ type: 'pfolder', threadId: PID, path: '교육자료/starter' }, { type: 'pfolder', threadId: PID, path: '교육자료/starter/' }])
  assert.equal(refs.length, 1)
  await assert.rejects(FR.forSend({ id: OUTSIDER }, [{ type: 'pfolder', threadId: PID, path: '교육자료/starter' }]), (e) => e.status === 404)

  // each viewer by their own access, asked again: the project's people the way in; anyone else the name and path — no project id or name
  const m = { id: 'm1', refs }
  const forMember = await FR.decorate({ id: MEMBER }, m)
  assert.deepEqual(forMember.refs[0], { type: 'pfolder', threadId: PID, path: '교육자료/starter', name: 'starter', title: '신입 교육 준비', state: { card: 'open' } })
  const forOutsider = await FR.decorate({ id: OUTSIDER }, m)
  assert.deepEqual(forOutsider.refs[0], { type: 'pfolder', path: '교육자료/starter', name: 'starter', state: { card: 'noaccess' } })
  assert.ok(!JSON.stringify(forOutsider).includes(PID) && !JSON.stringify(forOutsider).includes('신입 교육'))
})

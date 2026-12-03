// 프로젝트를 여럿이(2026-12-04 녹화 — 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 · 「이 자체가 하나의 단톡방이지」;
// lib/projectMembers.js · lib/projectAudience.js, spec openspec/specs/project-room 「프로젝트를 여럿이」). 데이터베이스 없이 규칙만:
//   PM-U-01 누가 방을 여나: 주인(어느 방이든) · 수락한 사람(프로젝트만) — 초대만 받음 · 거절 · 나감 · 남은 못 연다, 채팅은 주인만
//   PM-U-02 말한 이름 → 팀원: 이메일 그대로 · 이름 그대로 · 이름 일부(한 사람일 때만) — 여럿이면 후보로, 없으면 없다고(짐작 안 함)
//   PM-U-03 새 줄을 받는 사람: 한 사람이 먼저, 주인 · 수락한 사람, 한 번씩
//   PM-U-04 폴더 권한: 수락이 준 것만 기록하고, 나갈 때 그것만 되돌린다(전부터 있던 권한 · 그새 바뀐 권한은 그대로)
//   PM-U-05 테이블이 없으면(sql/077 전): 아무도 참여자가 아니고(데이터베이스에 묻지도 않음) 초대는 503 not_ready — 1분 뒤 다시 본다
//   PM-U-06 초대 알림의 주소 · 에이전트에게 주는 「이 프로젝트의 사람들」(없는 메뉴를 말하지 말 것)
// Run: node --test test/projectMembers.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

const PM = await import('../lib/projectMembers.js')
const PA = await import('../lib/projectAudience.js')

const OWNER = '11111111-1111-4111-8111-111111111111'
const LEAD = '22222222-2222-4222-8222-222222222222'
const project = { id: '33333333-3333-4333-8333-333333333333', user_id: OWNER, kind: 'project', title: '가람컨설팅 제안' }
const chat = { ...project, kind: 'chat' }

test('PM-U-01 누가 방을 여나: 주인은 어느 방이든, 다른 사람은 수락한 프로젝트만', () => {
  assert.deepEqual(PM.accessOf(project, OWNER), { mine: true, member: false })
  assert.deepEqual(PM.accessOf(chat, OWNER), { mine: true, member: false }, '주인의 채팅')
  assert.deepEqual(PM.accessOf(project, LEAD, 'accepted'), { mine: false, member: true })
  for (const st of ['invited', 'declined', 'left', null, 'something']) assert.equal(PM.accessOf(project, LEAD, st), null, String(st))
  assert.equal(PM.accessOf(chat, LEAD, 'accepted'), null, '채팅은 수락한 사람이라도 주인만')
  assert.equal(PM.accessOf({ ...project, kind: 'instance' }, LEAD, 'accepted'), null)
  assert.equal(PM.accessOf(null, OWNER), null)
  assert.equal(PM.accessOf(project, null), null)
  assert.deepEqual(PM.STATES, ['invited', 'accepted', 'declined', 'left'])
})

test('PM-U-02 말한 이름 → 팀원: 이메일 · 이름 그대로, 일부는 한 사람일 때만 — 여럿 · 없음은 짐작하지 않는다', () => {
  const team = [
    { id: 'a', name: '문태오', email: 'pro-members-lead@uengine.org' },
    { id: 'b', name: '서태오', email: 'pro-members-seo@uengine.org' },
    { id: 'c', name: '윤하람', email: 'pro-members-yoon@uengine.org' },
  ]
  let r = PM.resolvePeople(['문태오'], team)
  assert.deepEqual(r.found.map((p) => p.id), ['a'])
  assert.deepEqual([r.ambiguous, r.none], [[], []])
  r = PM.resolvePeople(['문태오님'], team)
  assert.deepEqual(r.found.map((p) => p.id), ['a'], '「님」은 이름이 아니다')
  r = PM.resolvePeople(['PRO-MEMBERS-YOON@uengine.org'], team)
  assert.deepEqual(r.found.map((p) => p.id), ['c'], '이메일은 대소문자 없이 그대로')
  r = PM.resolvePeople(['하람'], team)
  assert.deepEqual(r.found.map((p) => p.id), ['c'], '이름 일부 — 한 사람')
  r = PM.resolvePeople(['태오'], team)
  assert.equal(r.found.length, 0)
  assert.equal(r.ambiguous.length, 1)
  assert.deepEqual(r.ambiguous[0].candidates.map((p) => p.id).sort(), ['a', 'b'], '둘이 맞으면 둘 다 후보로')
  r = PM.resolvePeople(['김민준', 'nobody@uengine.org'], team)
  assert.deepEqual(r.none, ['김민준', 'nobody@uengine.org'])
  r = PM.resolvePeople(['문태오', 'pro-members-lead@uengine.org', ''], team)
  assert.deepEqual(r.found.map((p) => p.id), ['a'], '같은 사람은 한 번')
  r = PM.resolvePeople('윤하람', team)
  assert.deepEqual(r.found.map((p) => p.id), ['c'], '하나만 말해도')
  assert.deepEqual(PM.resolvePeople(['태'], team).none, ['태'], '한 글자는 일부로 찾지 않는다')
})

test('PM-U-03 새 줄을 받는 사람: 한 사람이 먼저, 주인과 수락한 사람이 한 번씩', () => {
  assert.deepEqual(PA.recipients({ actor: LEAD, owner: OWNER, members: [LEAD, 'x'] }), [LEAD, OWNER, 'x'])
  assert.deepEqual(PA.recipients({ actor: OWNER, owner: OWNER, members: [] }), [OWNER], '혼자인 프로젝트는 예전처럼 한 사람')
  assert.deepEqual(PA.recipients({ owner: OWNER, members: [LEAD] }), [OWNER, LEAD])
  assert.deepEqual(PA.recipients({ actor: null, owner: null, members: [null, undefined, ''] }), [])
  assert.deepEqual(PA.recipients(), [])
})

test('PM-U-04 폴더 권한: 수락이 준 editor 만 기록하고, 나갈 때 그것만 되돌린다', () => {
  assert.deepEqual(PM.grantFor(null), { grant: true, before: null }, '권한이 없던 사람: editor 를 주고 「없었음」을 기록')
  assert.deepEqual(PM.grantFor('viewer'), { grant: true, before: 'viewer' })
  assert.deepEqual(PM.grantFor('runner'), { grant: true, before: 'runner' })
  assert.deepEqual(PM.grantFor('editor'), { grant: false }, '이미 editor: 아무것도 주지 않는다 — 나갈 때도 그대로')
  assert.deepEqual(PM.grantFor('owner'), { grant: false })
  assert.equal(PM.revokeFor({ before: null }, 'editor'), 'delete')
  assert.equal(PM.revokeFor({ before: 'viewer' }, 'editor'), 'restore')
  assert.equal(PM.revokeFor({ before: null }, 'owner'), 'keep', '그새 주인이 owner 로 올렸으면 건드리지 않는다')
  assert.equal(PM.revokeFor({ before: 'runner' }, 'viewer'), 'keep', '그새 바뀐 권한')
  assert.equal(PM.revokeFor({ before: null }, null), 'keep', '이미 없음')
})

test('PM-U-05 테이블이 없으면: 참여자 없음(묻지도 않음), 초대는 503 not_ready — 1분 뒤 다시 본다', async () => {
  PA._forget()
  assert.equal(PA.noteMissing({ code: '42703' }), false, '다른 오류는 테이블 없음이 아니다')
  assert.equal(PA.tableMissing(), false)
  assert.equal(PA.noteMissing({ code: '42P01', message: 'relation "pro_project_members" does not exist' }), true)
  assert.equal(PA.tableMissing(), true)
  assert.equal(PM.ready(), false)
  // (no database is asked: a stranger's id and a made-up room answer at once)
  assert.equal(await PM.stateOf(project.id, LEAD), null)
  const m = await PM.membersOf({ ...project, user_id: 'not-a-person' })
  assert.deepEqual(m.members, [], '참여자 목록은 비어 있다')
  assert.equal(await PM.memberConversation(LEAD, 'conv-1'), null)
  const e = PM.notReady()
  assert.equal(e.status, 503)
  assert.equal(e.code, 'not_ready')
  assert.match(e.message, /준비 중/)
  // a minute later it is looked for again
  PA._missingSince(PA.NO_TABLE_MS + 1)
  assert.equal(PA.tableMissing(), false)
  assert.equal(PM.ready(), true)
  PA._forget()
})

test('PM-U-06 초대 알림의 주소, 에이전트에게 주는 「이 프로젝트의 사람들」 — 없는 메뉴를 말하지 말라고', async () => {
  const url = PM.inviteUrl(project.id)
  assert.equal(url, `/pro/project/${project.id}/invite`)
  assert.equal(PM.parseInviteUrl(url), project.id)
  for (const bad of ['', '/pro/project/x/invite', `/pro/project/${project.id}`, `/pro/mention/${project.id}/invite`]) assert.equal(PM.parseInviteUrl(bad), null, bad)
  assert.equal(await PM.membersNote(chat), '', '채팅에는 없다')
  PA._missingSince(0)   // (no database: nobody else in the room)
  const note = await PM.membersNote({ ...project, user_id: 'not-a-person' })
  PA._forget()
  assert.match(note, /^\[이 프로젝트의 사람들\]/)
  assert.match(note, /아직 함께하는 사람 없음/)
  assert.match(note, /초대해 줘/, '초대하는 말')
  assert.match(note, /「초대」 버튼/, '화면의 버튼')
  assert.match(note, /수락해야/, '받는 사람이 수락해야 함께한다')
  assert.match(note, /참여자 메뉴/, '없는 메뉴를 있다고 하지 말라는 말')
})

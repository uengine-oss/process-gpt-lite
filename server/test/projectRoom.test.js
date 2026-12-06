// 프로젝트 대화방 (2026-12-05 — 장진영: 「메신저를 프로젝트가 선택된 상태에서 누르면 프로젝트 대화방탭이 있어서 단톡이 가능한」 · 「참여자 목록은
// 산출물.원칙 아이콘 내에 같이 보이는게 좋겠고」; spec openspec/specs/project-room 「프로젝트 대화방」 · 「프로젝트의 사람들은 산출물 · 원칙 안에」,
// server lib/projectRoom.js, src/projectRoomTab.js, src/artifactScope.js). 데이터베이스 없이:
//   PM-U-09 방의 사람 맞추기(plan): 프로젝트의 사람이 방의 사람 — 들어온 사람은 더하고 나간 사람은 빼며, 에이전트 · System 줄은 그대로, 순서는 방의 것
//   PM-U-10 메신저의 탭: 프로젝트가 화면에 있을 때만 「프로젝트 대화방」이 맨 앞 · 떠나면 전체로 · 메시지 단추는 방이 있을 때만 그 탭으로
//   PM-U-11 산출물 · 원칙 상자: 프로젝트 방은 파일이 없어도 상자가 있다(원칙과 사람이 그 안에) · 이름 「산출물 · 원칙」 / 「원칙 · 사람」
// Run: node --test test/projectRoom.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { plan, roomName } from '../lib/projectRoom.js'
import { split } from '../lib/team/messenger.js'
import { projectOnScreen, chipsFor, filterFor, opensProject, isProjectRoom, PROJECT_CHIP } from '../../src/projectRoomTab.js'
import { artifactLayout, pileName } from '../../src/artifactScope.js'

const SEO = '11111111-1111-4111-8111-111111111111'
const TAEO = '22222222-2222-4222-8222-222222222222'
const HARAM = '33333333-3333-4333-8333-333333333333'
const JIAN = '44444444-4444-4444-8444-444444444444'
const person = (id, name) => ({ id, email: `${name}@people.test`, username: name, profile: '/images/defaultUser.png', agent_type: null, is_agent: false })
const agent = { id: 'agent-1', username: '도우미', is_agent: true, agent_type: 'agent' }
const system = { id: 'system_id', username: 'System' }

test('PM-U-09 방의 사람 맞추기: 프로젝트의 사람이 방의 사람이다 — 더하고 빼고, 에이전트 · System 은 그대로', () => {
  const room = [person(SEO, 'seo'), agent, person(TAEO, 'taeo'), system, person(HARAM, 'haram')]
  // 윤하람이 나가고 서지안이 들어왔다
  const p = plan(room, [SEO, TAEO, JIAN], split)
  assert.deepEqual(p.keep.map((x) => x.id), [SEO, TAEO], '남는 사람은 방의 순서 그대로')
  assert.deepEqual(p.add, [JIAN])
  assert.deepEqual(p.gone, [HARAM])
  assert.deepEqual(p.others.map((x) => x.id), ['agent-1', 'system_id'], '사람이 아닌 줄은 건드리지 않는다')
  assert.equal(p.changed, true)
  // 같으면 바꿀 것이 없다(순서가 달라도)
  const same = plan(room, [HARAM, SEO, TAEO], split)
  assert.equal(same.changed, false)
  assert.deepEqual(same.add, [])
  assert.deepEqual(same.gone, [])
  // 주인만 남으면 다른 사람은 모두 빠진다(방은 주인 혼자 — 메신저 목록에는 두 사람 이상인 방만 보인다)
  const alone = plan(room, [SEO], split)
  assert.deepEqual(alone.gone, [TAEO, HARAM])
  assert.deepEqual(alone.keep.map((x) => x.id), [SEO])
  // 비어 있거나 이상한 참여자 칸도 견딘다
  assert.deepEqual(plan(null, [SEO, TAEO], split).add, [SEO, TAEO])
  assert.deepEqual(plan('x', [], split).changed, false)
  // 방의 이름은 프로젝트의 제목(공백 하나로, 50자까지 — 메신저의 이름 한도), 없으면 null
  assert.equal(roomName({ title: '  가람컨설팅   제안서 ' }), '가람컨설팅 제안서')
  assert.equal([...roomName({ title: '가'.repeat(80) })].length, 50)
  assert.equal(roomName({ title: '' }), null)
  assert.equal(roomName(null), null)
})

test('PM-U-10 메신저의 탭: 프로젝트가 화면에 있을 때만 「프로젝트 대화방」이 맨 앞, 떠나면 전체로', () => {
  const P = { id: 'p1', kind: 'project' }
  assert.equal(projectOnScreen({ mode: 'project', projectOpen: true, active: P }), 'p1')
  // 채팅 · 프로젝트 목록만 · 프로젝트가 아닌 방에서는 없다
  assert.equal(projectOnScreen({ mode: 'chat', projectOpen: false, active: { id: 'c', kind: 'chat' } }), null)
  assert.equal(projectOnScreen({ mode: 'project', projectOpen: false, active: null }), null)
  assert.equal(projectOnScreen({ mode: 'project', projectOpen: true, active: { id: 'x', kind: 'chat' } }), null)
  assert.equal(projectOnScreen(), null)
  const base = [{ id: 'all' }, { id: 'forme' }, { id: 'unread' }, { id: 'mail' }]
  assert.deepEqual(chipsFor(base, 'p1').map((c) => c.id), ['project', 'all', 'forme', 'unread', 'mail'])
  assert.equal(chipsFor(base, 'p1')[0].label, '프로젝트 대화방')
  assert.deepEqual(chipsFor(base, null).map((c) => c.id), ['all', 'forme', 'unread', 'mail'])
  // 프로젝트를 떠나면 그 칩을 고른 채로 남지 않는다
  assert.equal(filterFor(PROJECT_CHIP.id, null), 'all')
  assert.equal(filterFor(PROJECT_CHIP.id, 'p1'), 'project')
  assert.equal(filterFor('forme', null), 'forme')
  // 위의 「메시지」 단추(아무 방도 고르지 않고 열기): 그 프로젝트에 방이 있을 때만 그 탭으로 — 혼자 쓰는 프로젝트는 빈 탭으로 열지 않는다
  assert.equal(opensProject({ projectId: 'p1', room: { id: 'r1' } }), true)
  assert.equal(opensProject({ projectId: 'p1', room: null }), false)
  assert.equal(opensProject({ projectId: null, room: { id: 'r1' } }), false)
  // 방을 골라 연 것(알림 · 공유 카드)은 그 방으로
  assert.equal(opensProject({ threadId: 'room-x', projectId: 'p1', room: { id: 'r1' } }), false)
  assert.equal(isProjectRoom({ kind: 'project' }), true)
  assert.equal(isProjectRoom({ kind: 'group' }), false)
})

test('PM-U-11 산출물 · 원칙 상자: 프로젝트 방은 파일이 없어도 있다 — 원칙과 사람이 그 안에', () => {
  // 파일이 없는 프로젝트 방: 넓으면 목록, 좁으면 더미(사람을 만날 곳)
  assert.equal(artifactLayout({ pageW: 1600, count: 0, room: true }), 'list')
  assert.equal(artifactLayout({ pageW: 1280, leftW: 420, count: 0, room: true }), 'pile')
  assert.equal(artifactLayout({ pageW: 390, wide: false, count: 0, room: true }), 'pile')
  // 문서를 열면 문서가 이긴다(예전과 같다)
  assert.equal(artifactLayout({ pageW: 1600, count: 0, room: true, docOpen: true }), 'none')
  // 프로젝트 방이 아니면 파일이 없을 때 없다(예전과 같다)
  assert.equal(artifactLayout({ pageW: 1600, count: 0 }), 'none')
  // 이름: 파일이 있으면 「산출물 · 원칙」, 없으면 「원칙 · 사람」 — 프로젝트 방이 아닌 곳은 예전 그대로
  assert.equal(pileName({ note: {} }, 3, true), '산출물 · 원칙')
  assert.equal(pileName(null, 3, true), '산출물 · 원칙')
  assert.equal(pileName({ note: {} }, 0, true), '원칙 · 사람')
  assert.equal(pileName({ note: {} }, 0), '프로젝트 원칙')
  assert.equal(pileName(null, 2), '산출물')
})

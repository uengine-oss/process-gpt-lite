// 프로젝트 방에서 포크하기 — 화면 쪽 규칙(src/projectForks.js · src/projectTopics.js topicOf, spec openspec/changes/project-fork-thread specs/project-room).
//   F-PF-08 하위 방의 줄은 본 방에 섞이지 않는다 — 하위 방의 답 뒤에 온 꼬리표 없는 본 방 카드도 본 방의 것
//   F-PF-09 작업본 목록: 열린 것(내 것 먼저 · 최근) · 끝난 것은 접어 둔다
//   F-PF-10 하위 방의 입력창: 만든 사람 · 다른 참여자(AI에게 가지 않음) · 병합됨 · 버림 · 나간 사람(읽기만)
//   F-PF-24 · 25 버리기 단추: 만든 사람(나가지 않음) · 프로젝트 주인, 병합 중 · 끝난 것은 없음
//   F-PF-14 · 16 · 18 · 26 하위 방의 단추: 병합 요청 · 거두기 · 최신 내용 받기(만든 사람) · 검토 · 충돌 풀기 · 바로 병합(주인)
// Run: node --test test/projectForksView.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { topicOf } from '../../src/projectTopics.js'
import * as V from '../../src/projectForks.js'

test('F-PF-08 하위 방의 줄은 본 방에 섞이지 않는다', () => {
  const forks = V.forkConvs([{ conv: 'fork-a' }, { conv: 'fork-b' }])
  const msgs = [
    { id: 1, role: 'user', content: { text: '목차 만들어 줘' } },
    { id: 2, role: 'agent', kind: 'text', content: { text: '만들었어요', conv: 'room' } },
    { id: 3, role: 'agent', kind: 'chip', content: { text: '문태오 님이 작업본을 만들었어요', forkMade: { conv: 'fork-a' } } },
    { id: 4, role: 'agent', kind: 'chip', content: { text: '시작했어요', conv: 'fork-a' } },
    { id: 5, role: 'user', content: { text: '견적서 만들어 줘', conv: 'fork-a' } },
    { id: 6, role: 'agent', kind: 'text', content: { text: '작업본에 담았어요', conv: 'fork-a' } },
    // (an untagged card after a sub-room's answer: the room's, not the sub-room's)
    { id: 7, role: 'agent', kind: 'file', content: { name: '일정.md' } },
    { id: 8, role: 'user', content: { text: '일정 고쳐 줘' } },
    { id: 9, role: 'agent', kind: 'text', content: { text: '고쳤어요', conv: 'room' } },
  ]
  const of = topicOf(msgs, forks)
  assert.deepEqual([4, 5, 6].map((i) => of[i]), ['fork-a', 'fork-a', 'fork-a'])
  assert.deepEqual([2, 3, 7, 8, 9].map((i) => of[i]), ['room', 'room', 'room', 'room', 'room'], '본 방의 줄은 본 방')
  // (without the forks known, the untagged card would have gone with the sub-room's answer)
  assert.equal(topicOf(msgs)[7], 'fork-a')
  assert.equal(V.forkOfConv([{ id: 'k1', conv: 'fork-a' }], 'fork-a').id, 'k1')
  assert.equal(V.forkOfConv([{ id: 'k1', conv: 'fork-a' }], 'room'), null)
  assert.equal(V.forkableMessage(msgs[1], [{ conv: 'fork-a' }]), true)
  assert.equal(V.forkableMessage(msgs[5], [{ conv: 'fork-a' }]), false, '하위 방의 말에서는 포크하지 않는다')
  assert.equal(V.forkableMessage(msgs[2], []), false, '카드는 아니다')
})

test('F-PF-09 작업본 목록: 열린 것은 내 것 먼저 · 최근 순, 끝난 것은 따로', () => {
  const f = (id, uid, status, at) => ({ id, user: { id: uid }, status, updatedAt: at })
  const { open, done } = V.forkRows([f('a', 'u2', 'working', '2026-12-06T01:00:00Z'), f('b', 'me', 'requested', '2026-12-06T00:00:00Z'), f('c', 'u3', 'merged', '2026-12-06T02:00:00Z'),
    f('d', 'u2', 'conflicted', '2026-12-06T03:00:00Z'), f('e', 'u2', 'discarded', '2026-12-06T00:30:00Z')], 'me')
  assert.deepEqual(open.map((x) => x.id), ['b', 'd', 'a'])
  assert.deepEqual(done.map((x) => x.id), ['c', 'e'])
  assert.equal(V.stateText('requested'), '병합 요청')
  assert.equal(V.stateTone('conflicted'), 'warn')
})

test('F-PF-10 · 24 · 25 하위 방의 입력창과 버리기 단추', () => {
  const thread = { id: 't1', user_id: 'owner' }
  const asMember = { ...thread, member: true }
  const fork = (status, extra = {}) => ({ id: 'k1', status, user: { id: 'taeo', name: '문태오', ...extra } })
  assert.equal(V.composerOf(null, thread, 'owner'), null)
  assert.deepEqual(V.composerOf(fork('working'), asMember, 'taeo'), { readOnly: false, text: '이 작업본에서 이어서 묻기 · 프로젝트 지식은 병합할 때까지 그대로예요' })
  assert.deepEqual(V.composerOf(fork('working'), thread, 'owner'), { readOnly: false, text: '문태오 님의 작업본 · 남긴 말은 AI에게 가지 않아요' })
  assert.equal(V.composerOf(fork('merged'), asMember, 'taeo').readOnly, true)
  assert.match(V.composerOf(fork('discarded'), asMember, 'taeo').text, /버린 작업본/)
  assert.match(V.composerOf(fork('working', { left: true }), thread, 'owner').text, /프로젝트에서 나갔어요/)
  assert.equal(V.composerOf(fork('merging'), asMember, 'taeo').readOnly, true)
  assert.match(V.composerOf(fork('requested'), asMember, 'taeo').text, /병합 요청을 거두고/, '요청한 뒤 보내면 요청을 거둔다고 미리 말한다')
  // 버리기: 만든 사람 · 주인, 병합 중이나 끝난 것은 아니다 · 다른 참여자는 아니다 · 나간 사람은 아니다(주인이)
  assert.equal(V.mayDiscard(fork('working'), asMember, 'taeo'), true)
  assert.equal(V.mayDiscard(fork('requested'), thread, 'owner'), true)
  assert.equal(V.mayDiscard(fork('working'), asMember, 'haram'), false)
  assert.equal(V.mayDiscard(fork('merging'), thread, 'owner'), false)
  assert.equal(V.mayDiscard(fork('merged'), asMember, 'taeo'), false)
  assert.equal(V.mayDiscard(fork('working', { left: true }), asMember, 'taeo'), false)
  assert.equal(V.mayDiscard(fork('working', { left: true }), thread, 'owner'), true)
  assert.equal(V.mayDiscard(fork('working'), { ...thread, member: true, user_id: 'owner' }, 'owner'), false, '참여자로 연 방에서는 주인이 아니다')
})

test('F-PF-14 · 16 · 18 · 26 하위 방의 단추는 사람과 상태에 따라', () => {
  const thread = { id: 't1', user_id: 'owner' }
  const asMember = { ...thread, member: true }
  const fork = (status, uid = 'taeo', extra = {}) => ({ id: 'k1', status, user: { id: uid, name: '문태오', ...extra } })
  const keys = (f, t, me) => V.forkActions(f, t, me).map((a) => a.key + (a.main ? '*' : ''))
  assert.deepEqual(keys(fork('working'), asMember, 'taeo'), ['pull', 'request*'], '만든 사람: 최신 내용 받기 · 병합 요청')
  assert.deepEqual(keys(fork('working'), thread, 'owner'), ['changes'], '주인: 남의 작업 중인 작업본은 보기만')
  assert.deepEqual(keys(fork('working', 'owner'), thread, 'owner'), ['pull', 'merge*'], '주인 자신의 작업본은 요청 없이 병합')
  assert.deepEqual(keys(fork('working', 'taeo', { left: true }), thread, 'owner'), ['merge*'], '나간 사람의 작업본은 주인이 병합')
  assert.deepEqual(keys(fork('requested'), asMember, 'taeo'), ['withdraw', 'changes'])
  assert.deepEqual(keys(fork('requested'), thread, 'owner'), ['review*'])
  assert.deepEqual(keys(fork('requested'), asMember, 'haram'), ['changes'], '다른 참여자는 보기만')
  assert.deepEqual(keys(fork('conflicted'), thread, 'owner'), ['resolve*'])
  assert.deepEqual(keys(fork('conflicted'), asMember, 'taeo'), ['changes'])
  assert.deepEqual(keys({ ...fork('merging'), updatedAt: new Date().toISOString() }, thread, 'owner'), [], '병합하는 동안은 단추가 없다')
  const stuck = { ...fork('merging'), updatedAt: new Date(Date.now() - V.STUCK_MS - 1000).toISOString() }
  assert.deepEqual(keys(stuck, thread, 'owner'), ['abort*'], '오래 멈춘 병합은 주인이 그만둔다')
  assert.deepEqual(keys(stuck, asMember, 'taeo'), [])
  assert.deepEqual(keys(fork('merged'), asMember, 'taeo'), [])
})

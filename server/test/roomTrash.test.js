// 프로젝트 · 대화 지우기 — 판단만(DB 없이): 막는 까닭 · 휴지통 목록 순서 · 휴지통 열쇠, 그리고 화면 쪽 규칙(src/roomTrash.js).
// 스펙 openspec/specs/project-thread-delete. DB 를 쓰는 길은 roomTrash.integration.test.js.
//   RT-01 프로젝트: 답을 쓰는 중 409 busy · 브라우저 작업 409 busy_task · 예약 작업이 결과를 쓰면 409 scheduled(이름 셋까지) · 아니면 없음
//   RT-02 대화: 예약 작업 · 브리프 409 standing · 이 대화의 턴 409 busy · 아직 대화를 모르는 턴도 409 busy · 브라우저 작업 409 busy_task · 아니면 없음
//   RT-03 휴지통 목록: 프로젝트와 대화를 섞어 최근 지운 것부터, 제목 없는 것은 「제목 없는 …」, 대화는 메시지 수
//   RT-04 휴지통 열쇠는 그 사람 열쇠도 프로젝트 열쇠(`<user>/project/…`)도 아님
//   RT-05 화면: 지울 수 있는 대화(예약 작업 · 브리프 · 「전체 대화」는 아님) · 확인 창 · 알림 · 휴지통 줄의 말
//   RT-06 화면: 다른 사람이 주인인 프로젝트의 「프로젝트에서 나가기」 확인 창 · 나온 뒤 알림의 말(주인 이름이 있을 때 · 없을 때)
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.PRO_BACKGROUND = '0'
const RT = await import('../lib/roomTrash.js')
const PT = await import('../lib/projectTopics.js')
const UI = await import('../../src/roomTrash.js')

test('RT-01 프로젝트를 휴지통으로 보내지 못하는 까닭', () => {
  assert.equal(RT.projectRefusal({}), null)
  assert.equal(RT.projectRefusal({ busy: true }).code, 'busy')
  assert.equal(RT.projectRefusal({ busy: true }).status, 409)
  assert.equal(RT.projectRefusal({ task: true }).code, 'busy_task')
  const s = RT.projectRefusal({ schedules: ['주간 시장 동향', '월말 보고', '아침 메일 요약', '넷째'] })
  assert.equal(s.code, 'scheduled')
  assert.match(s.message, /「주간 시장 동향」, 「월말 보고」, 「아침 메일 요약」/)
  assert.doesNotMatch(s.message, /넷째/)
  assert.deepEqual(s.schedules, ['주간 시장 동향', '월말 보고', '아침 메일 요약', '넷째'])
  // (a busy answer is said before a schedule: what is happening now first)
  assert.equal(RT.projectRefusal({ busy: true, schedules: ['x'] }).code, 'busy')
})

test('RT-02 대화를 휴지통으로 보내지 못하는 까닭', () => {
  const c = (over = {}) => ({ convId: 'conv-a', kind: 'conversation', rows: [], ids: [], ...over })
  assert.equal(RT.conversationRefusal(c(), []), null)
  assert.equal(RT.conversationRefusal(c({ kind: 'schedule' }), []).code, 'standing')
  assert.match(RT.conversationRefusal(c({ kind: 'schedule' }), []).message, /예약 작업/)
  assert.equal(RT.conversationRefusal(c({ kind: 'brief' }), []).code, 'standing')
  // a turn on it
  const mine = RT.conversationRefusal(c(), [{ conv: 'conv-a', finished: false }])
  assert.equal(mine.code, 'busy')
  assert.match(mine.message, /이 대화에서/)
  // a turn that does not know its conversation yet: maybe this one
  const unsure = RT.conversationRefusal(c(), [{ conv: null, finished: false }])
  assert.equal(unsure.code, 'busy')
  assert.match(unsure.message, /채팅에서/)
  // another conversation's turn: no matter
  assert.equal(RT.conversationRefusal(c(), [{ conv: 'conv-b', finished: false }]), null)
  // a browser task still at work in it
  const rows = [{ id: 'm1', kind: 'task', content: { state: 'running' } }]
  assert.equal(RT.conversationRefusal(c({ rows, ids: ['m1'] }), []).code, 'busy_task')
  assert.equal(RT.conversationRefusal(c({ rows: [{ id: 'm1', kind: 'task', content: { state: 'done' } }], ids: ['m1'] }), []), null)
})

test('RT-03 휴지통 목록은 최근 지운 것부터', () => {
  const items = RT.trashRows({
    marks: [{ project: 'p1', title: '가나정밀 1차 교육', at: '2026-12-05T01:00:00Z' }, { project: 'p2', title: '', at: '2026-12-05T03:00:00Z' }],
    convRows: [{ conversation_id: 'c1', title: '견적 비교', updated_at: '2026-12-05T02:00:00Z' }, { conversation_id: 'c2', title: null, updated_at: 'nope' }],
    counts: { c1: 4 },
  })
  assert.deepEqual(items.map((x) => `${x.type}:${x.id}`), ['project:p2', 'conversation:c1', 'project:p1', 'conversation:c2'])
  assert.equal(items[0].title, '제목 없는 프로젝트')
  assert.equal(items[1].count, 4)
  assert.equal(items[3].title, '제목 없는 대화')
  assert.equal(items[3].count, 0)
  assert.deepEqual(RT.trashRows({}), [])
})

test('RT-04 휴지통 열쇠는 채팅 · 프로젝트 열쇠와 겹치지 않음', () => {
  const u = '11111111-2222-3333-4444-555555555555'
  assert.equal(RT.trashKey(u), `${u}/trash`)
  assert.notEqual(RT.trashKey(u), u)
  // a project's key pattern (`<user>/project/%`) never takes it in
  assert.ok(!RT.trashKey(u).startsWith(PT.scopePattern(u).replace('%', '')))
  assert.equal(RT.PROJECT_TRASH === RT.PROJECT, false)
})

test('RT-05 화면 쪽 규칙: 지울 수 있는 대화 · 확인 창 · 알림 · 휴지통 줄', () => {
  assert.equal(UI.deletable({ id: 'a', kind: 'conversation', count: 3 }), true)
  assert.equal(UI.deletable({ id: 'a', count: 0 }), true)
  assert.equal(UI.deletable({ id: 's', kind: 'schedule', count: 3 }), false)
  assert.equal(UI.deletable({ id: 'b', kind: 'brief', count: 3 }), false)
  assert.equal(UI.deletable(null), false)
  const p = UI.confirmText({ type: 'project', title: '가나정밀 1차 교육' })
  assert.equal(p.title, '프로젝트를 지울까요?')
  assert.match(p.body, /「가나정밀 1차 교육」/)
  assert.match(p.body, /휴지통/)
  const c = UI.confirmText({ type: 'conversation', title: '견적 비교', count: 4 })
  assert.equal(c.title, '대화를 지울까요?')
  assert.match(c.body, /메시지 4개/)
  assert.equal(UI.confirmText({ type: 'conversation', title: '' }).body.includes('「제목 없는 대화」'), true)
  const pp = UI.purgeText({ type: 'project', title: '견적 모음' })
  assert.equal(pp.title, '영구 삭제할까요?')
  assert.match(pp.body, /되돌릴 수 없어요/)
  // (a project's: what was moved in from the chat goes back there — spec thread-to-project)
  assert.match(pp.body, /채팅에서 옮겨 온 대화는 채팅으로 돌아가요/)
  assert.doesNotMatch(UI.purgeText({ type: 'conversation', title: '견적 비교' }).body, /옮겨 온/)
  assert.equal(UI.toastText({ type: 'project', title: '견적 모음' }), '「견적 모음」 프로젝트를 지웠어요')
  assert.equal(UI.toastText({ type: 'conversation', title: '견적 비교' }), '「견적 비교」 대화를 지웠어요')
  // a long name is cut in the toast
  assert.ok(UI.toastText({ type: 'project', title: 'ㄱ'.repeat(80) }).length < 60)
  assert.equal(UI.rowMeta({ type: 'conversation', count: 4, at: null }, Date.now()), '대화 · 메시지 4개')
  assert.equal(UI.rowMeta({ type: 'project', at: new Date(Date.now() - 5 * 60000).toISOString() }, Date.now()), '프로젝트 · 5분 전 지움')
})

test('RT-06 화면 쪽 규칙: 다른 사람이 주인인 프로젝트에서 나가기', () => {
  const l = UI.leaveText({ type: 'project', title: '가람컨설팅 제안서', owner: '윤서진' })
  assert.equal(l.title, '프로젝트에서 나갈까요?')
  assert.equal(l.ok, '나가기')
  assert.match(l.body, /「가람컨설팅 제안서」 프로젝트가 내 목록에서 빠지고/)
  assert.match(l.body, /프로젝트는 윤서진 님에게 그대로 남아요/)
  assert.match(l.body, /다시 함께하려면 초대를 받아야 해요/)
  // (nothing is deleted: no trash, no 되돌리기)
  assert.doesNotMatch(l.body, /휴지통|삭제/)
  assert.match(UI.leaveText({ type: 'project', title: '' }).body, /「제목 없는 프로젝트」[^]*프로젝트는 주인에게 그대로 남아요/)
  assert.equal(UI.leftText({ type: 'project', title: '가람컨설팅 제안서' }), '「가람컨설팅 제안서」 프로젝트에서 나왔어요')
  assert.ok(UI.leftText({ type: 'project', title: 'ㄱ'.repeat(80) }).length < 60)
})

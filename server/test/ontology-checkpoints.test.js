// 체크포인트 하나(lib/ontology/checkpoints.js — docs/process-interop/design.md §4.1 · PI-01 · PI-06, 사용자 2026-11-30 「기존 클래식의 체크
// 포인트와 던의 자료 구조가 왜 얼만큼 다르냐? 그냥 하나로 가도 될 것 같은데」): 일 정의 · 스냅샷의 활동 · 건의 단계 기록 어디서든 완료 기준은
// checkpoints 하나 — 옛 done 은 뒤에 합친다. 결과에 남는 판단은 checkpointCheck {met, unmet, notes} 하나, 옛 결과(doneCheck · checkpoints 행)도
// 읽는다. 순수 함수 — DB · 모델 없음.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foldedList, checkpointsOf, foldFront, checkResultOf, checksOf, listOf, READ_MAX, LIST_MAX } from '../lib/ontology/checkpoints.js'
import { checkResultOf as screenResultOf, checkInitial, uncheckedOf, withChecked } from '../../src/components/ontology/formal.js'

test('합친 목록: checkpoints 먼저, 그 뒤에 done 의 새 항목 — 순서 그대로, 같은 글은 하나', () => {
  assert.deepEqual(foldedList(['단가 비교', '납기 기재'], ['견적서 첨부', ' 납기  기재 ', '']), ['단가 비교', '납기 기재', '견적서 첨부'])
  assert.deepEqual(foldedList(undefined, ['승인']), ['승인'])
  assert.deepEqual(foldedList('하나', null), ['하나'], '글 하나도 목록으로')
  // Classic writes strings; an older export's {name | text} items are read by their text
  assert.deepEqual(listOf([{ name: '합계 확인' }, { text: '날짜' }, 3, null]), ['합계 확인', '날짜', '3'])
})

test('도는 건의 활동(시작할 때 고정한 스냅샷 · 단계 기록)에 done 이 따로 있으면 둘을 합쳐 판단한다 — 40개까지', () => {
  const act = { checkpoints: ['품목마다 단가'], done: ['고객사 이름과 담당자가 적혀 있다', '합계가 품목 금액의 합과 같다'] }
  assert.deepEqual(checkpointsOf(act), ['품목마다 단가', '고객사 이름과 담당자가 적혀 있다', '합계가 품목 금액의 합과 같다'])
  assert.deepEqual(checkpointsOf({ checkpoints: ['a'] }), ['a'])
  assert.deepEqual(checkpointsOf({}), [])
  assert.deepEqual(checkpointsOf(null), [])
  const many = { checkpoints: Array.from({ length: LIST_MAX }, (_, i) => `a${i}`), done: Array.from({ length: 30 }, (_, i) => `b${i}`) }
  assert.equal(checkpointsOf(many).length, READ_MAX)
})

test('머리말 합치기: done 키는 없어지고 checkpoints 는 제자리(없었으면 done 자리), 둘 다 비면 둘 다 없다', () => {
  assert.deepEqual(foldFront({ name: 'x', checkpoints: ['a'], role: 'r', done: ['b'] }), { name: 'x', checkpoints: ['a', 'b'], role: 'r' })
  assert.deepEqual(Object.keys(foldFront({ name: 'x', done: ['b'], role: 'r' })), ['name', 'checkpoints', 'role'])
  assert.deepEqual(foldFront({ name: 'x', done: [], checkpoints: [] }), { name: 'x' })
  const plain = { name: 'x', checkpoints: ['  그대로  '] }
  assert.equal(foldFront(plain), plain, 'done 이 없으면 손대지 않는다')
})

test('결과의 판단은 checkpointCheck 하나 — 옛 doneCheck · checkpoints 행도 같은 꼴로 읽는다', () => {
  const now = { checkpointCheck: { met: ['a'], unmet: ['b'], notes: { a: '있음', b: '없음' } } }
  assert.deepEqual(checkResultOf(now), { met: ['a'], unmet: ['b'], notes: { a: '있음', b: '없음' } })
  // an older record: the done judge and the file check side by side (ok null — not judged — is unmet)
  const old = { doneCheck: { met: ['합계'], unmet: [], notes: { 합계: '맞음' } }, checkpoints: [{ checkpoint: '단가', ok: true, note: '' }, { checkpoint: '납기', ok: null, note: '파일을 읽지 못했어요' }] }
  assert.deepEqual(checkResultOf(old), { met: ['합계', '단가'], unmet: ['납기'], notes: { 합계: '맞음', 납기: '파일을 읽지 못했어요' } })
  assert.equal(checkResultOf({ result: '글' }), null)
  assert.equal(checkResultOf({ checkpoints: ['a', 'b'] }), null, '글 목록(정의)은 판단이 아니다')
  assert.equal(checkResultOf(null), null)
  // the screen reads it the same way (src/components/ontology/formal.js)
  for (const v of [now, old, { result: '글' }, null]) assert.deepEqual(screenResultOf(v), checkResultOf(v))
  // the conversation's ✓ · ✗ list, in the items' order
  assert.deepEqual(checksOf(['b', 'a'], now.checkpointCheck), [{ checkpoint: 'b', ok: false, note: '없음' }, { checkpoint: 'a', ok: true, note: '있음' }])
  assert.deepEqual(checksOf(['a'], null), [])
})

// R16(design §4.8 · PI-05): 사람 단계는 모두 체크하기 전에는 제출되지 않는다 — 화면이 막고(서버는 막지 않는다, Classic 과 같다), 제출 values 에
// checkpointsChecked. 에이전트 초안이 채운 것은 처음부터 체크.
test('R16 사람 단계의 제출: 남은 것이 있으면 막고, 다 체크하면 checkpointsChecked 와 함께 낸다', () => {
  const items = ['모든 칸이 채워짐', '합계가 맞음', '고객 이름이 바름']
  const draft = { checkpointCheck: { met: ['합계가 맞음', '딴 것'], unmet: ['모든 칸이 채워짐'], notes: {} } }
  const first = checkInitial(items, screenResultOf(draft))
  assert.deepEqual(first, ['합계가 맞음'])
  assert.deepEqual(checkInitial(items, screenResultOf({ doneCheck: { met: ['고객 이름이 바름'], unmet: [] } })), ['고객 이름이 바름'], '옛 초안의 doneCheck 도')
  assert.deepEqual(uncheckedOf(items, first), ['모든 칸이 채워짐', '고객 이름이 바름'], '둘이 남아 제출을 막는다')
  assert.deepEqual(uncheckedOf(items, items), [])
  assert.deepEqual(uncheckedOf([], ['x']), [], '체크포인트가 없으면 막을 것이 없다')
  assert.deepEqual(withChecked({ a: 1 }, items, ['고객 이름이 바름', '모든 칸이 채워짐', '합계가 맞음']), { a: 1, checkpointsChecked: items }, '체크포인트 순서대로')
  assert.deepEqual(withChecked({ a: 1 }, [], ['x']), { a: 1 }, '체크포인트가 없으면 그대로')
})

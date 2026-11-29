// 채팅 위에 붙어 있는 작업 카드는 가장 최근에 진행 중인 하나뿐(src/pinnedTask.js) — 2026-11-29 영상 데모: 브라우저 작업 둘이 함께 돌면(#154)
// 진행 중인 카드가 모두 같은 자리에 붙어 서로 가렸다.
//   cd server && node --test test/pinnedTask.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pinnedTaskId } from '../../src/pinnedTask.js'

const task = (id, state) => ({ id, kind: 'task', content: { state } })
test('진행 중인 작업 카드가 여럿이면 가장 최근 것 하나만 위에 붙고, 없으면 아무것도 붙지 않는다', () => {
  assert.equal(pinnedTaskId([task('a', 'running'), { id: 'm', kind: 'text' }, task('b', 'running'), task('c', 'done')]), 'b')
  assert.equal(pinnedTaskId([task('a', 'running')]), 'a')
  assert.equal(pinnedTaskId([task('a', 'done'), task('b', 'needs_input')]), null)
  assert.equal(pinnedTaskId([]), null)
  assert.equal(pinnedTaskId(undefined), null)
})

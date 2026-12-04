// 채팅 위에 붙어 있는 작업 카드는 가장 최근에 진행 중인 하나뿐(src/pinnedTask.js) — 2026-11-29 영상 데모: 브라우저 작업 둘이 함께 돌면(#154)
// 진행 중인 카드가 모두 같은 자리에 붙어 서로 가렸다.
//   cd server && node --test test/pinnedTask.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pinnedTaskId, dockTask } from '../../src/pinnedTask.js'

const task = (id, state) => ({ id, kind: 'task', content: { state } })
test('진행 중인 작업 카드가 여럿이면 가장 최근 것 하나만 위에 붙고, 없으면 아무것도 붙지 않는다', () => {
  assert.equal(pinnedTaskId([task('a', 'running'), { id: 'm', kind: 'text' }, task('b', 'running'), task('c', 'done')]), 'b')
  assert.equal(pinnedTaskId([task('a', 'running')]), 'a')
  assert.equal(pinnedTaskId([task('a', 'done'), task('b', 'needs_input')]), null)
  assert.equal(pinnedTaskId([]), null)
  assert.equal(pinnedTaskId(undefined), null)
})

test('브라우저 독은 사람을 기다리는 작업을 먼저 보인다 — 더 새 진행 중 작업이 있어도(주황 고리), 없으면 가장 최근 진행 중 작업', () => {
  assert.equal(dockTask([task('a', 'needs_input'), task('b', 'running')]).id, 'a')
  assert.equal(dockTask([task('a', 'running'), task('b', 'running')]).id, 'b')
  assert.equal(dockTask([task('a', 'needs_input'), task('b', 'needs_input')]).id, 'b')
  assert.equal(dockTask([task('a', 'done')]), undefined)
})

// 앞뒤 시험(eval/learnedWays)의 채점기와 판정: 맞은 답만 통과하고, 배워도 나아지지 않으면 못 미침이라고 한다 (change learn-from-raised-model 할 일 5.1)
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { TASKS, UNRELATED, grade } from '../eval/learnedWays/tasks.mjs'
const HERE = path.join(import.meta.dirname, '../eval/learnedWays/bench.mjs')
const lines = (w) => w.map((r) => r.join(',')).join('\n')
test('정답은 통과하고, 한 칸이 틀리거나 줄이 모자라거나 겹치면 떨어진다', () => {
  assert.deepEqual([TASKS.length, UNRELATED.length], [11, 20])
  for (const t of TASKS) for (const v of [...t.variants, ...(t.twist ? [t.twist] : [])]) {
    assert.ok(grade(`머리,줄,칸\n${lines([...v.want].reverse())}\n`, v.want), t.key)
    assert.ok(grade(lines(v.want), v.want), t.key)
    assert.ok(!grade(lines(v.want.map((r, i) => (i ? r : [...r.slice(0, -1), '틀림']))), v.want), t.key)
    assert.ok(!grade(`머리,줄\n${lines(v.want.slice(1))}`, v.want), t.key)
    assert.ok(!grade(lines([...v.want, v.want[0]]), v.want), t.key)
    assert.ok(!grade('', v.want), t.key)
  }
  assert.ok(grade('품목,수량\n"연필","1,200개"'.replace('개', ''), [['연필', 1200]]))
})
test('규칙이 바뀐 일의 정답은 앞의 일과 다르다', () => {
  assert.deepEqual(TASKS.filter((t) => t.twist).map((t) => t.key), ['sheets', 'expense', 'leave'])
  for (const t of TASKS.filter((x) => x.twist)) { assert.notDeepEqual(t.twist.want, t.variants[1].want); assert.notDeepEqual(t.twist.files, t.variants[1].files) }
})
test('대본 모델: 나아지면 0, 나아지지 않으면 1, 어림은 부르지 않는다', () => {
  const run = (...a) => spawnSync(process.execPath, [HERE, ...a, '--runs', '1'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: process.env.HOME } })
  const good = run('--dry')
  assert.equal(good.status, 0, good.stdout + good.stderr)
  // 둘째 바퀴: 규칙이 바뀐 셋은 새 판이 되고, 나머지 여덟은 이미 되어 글을 쓰지 않는다. 방식 수는 늘지 않는다
  assert.match(good.stdout, /배우기 22번 → 방식 11개 → 11개 · 이미 됨 8 · 회귀에서 떨어져 두지 않음 0/)
  assert.equal(run('--dry-bad').status, 1)
  assert.equal(run('--dry', '--max-calls', '30').status, 3)
  assert.match(run('--plan', '--low', 'a', '--high', 'b').stdout, /어림 비용/)
})

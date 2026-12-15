// 멈추기와 에이전트의 브라우저 기다림(lib/agentBrowser.js follow · stopTasksOf · waiterOf) — 브라우저 · 데이터베이스 없이:
//   AB-ST-01 이 턴이 시작한 작업을 기다리는 중 멈추기 → 기다림은 곧바로 돌아오고(「답을 멈췄어요, 다시 기다리지 말 것」) 작업도 멈춤
//   AB-ST-02 앞 턴이 시작하고 이 턴이 기다린 작업도 멈추고, 이 턴과 상관없는 작업은 그대로, 사람이 시작한 카드는 기다림만 끝나고 멈추지 않음
//   AB-ST-03 기다리는 턴 찾기: 작업을 시작한 턴 → 그 대화의 살아 있는 에이전트 턴 하나 → (카드) 그 방의 턴 하나, 둘이면 아무것도 아님
//   AB-ST-04 작업이 따로 멈춤(카드의 멈추기 — stopTask): 기다림은 그 작업의 끝을 잠깐(1.5초까지) 기다렸다가 돌아옴
//   cd server && node --test test/agentBrowserStop.test.js
import { getEventListeners } from 'node:events'
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { pool } from '../lib/supa.js'
import * as AB from '../lib/agentBrowser.js'
import * as turns from '../lib/turns.js'

const made = []
after(async () => {
  for (const id of made) AB._tasks.delete(id)
  await pool.end().catch(() => {})
})
const live = () => ({ state: 'running', doing: '노트북을 만드는 중', progress: ['소스 추가'] })
const userId = crypto.randomUUID()
function liveTurn(threadId, conv) {
  const t = turns.enqueue({ userId, threadId, conv })
  Object.assign(t, { agent: true, started: true })
  return t
}
function task(over) {
  const rec = { id: crypto.randomUUID(), userId, threadId: 'room-1', conv: 'conv-1', how: 'turn', attended: true, byAgent: true, label: '브라우저 · NotebookLM',
    run: new Promise(() => {}), result: null, delivered: false, seenSeq: 0, startedAt: Date.now(), endedAt: 0, stopped: false, from: 'turn', ...over }
  AB._tasks.set(rec.id, rec)
  made.push(rec.id)
  return rec
}
// ownTask's shape for a card the person started (not in the records)
const card = (threadId) => ({ id: crypto.randomUUID(), userId, threadId, attended: false, fromCard: true, byAgent: false, turn: null, run: null, result: null, delivered: false, seenSeq: 0, label: '브라우저' })

test('AB-ST-01 이 턴이 시작한 작업을 기다리는 중 멈추기 → 기다림은 곧바로, 작업도 멈춤', async () => {
  const t = liveTurn('room-1', 'conv-1')
  try {
    const rec = task({ turn: t })
    const t0 = Date.now()
    const wait = AB.follow(rec, 20_000, { state: live })
    await new Promise((r) => setTimeout(r, 50))
    t.stopped = true
    const cancelled = []
    assert.equal(AB.stopTasksOf(t, { cancel: (u, id, o) => cancelled.push({ id, why: o.why }) }), 1)
    const out = await wait
    assert.ok(Date.now() - t0 < 300, `${Date.now() - t0} ms`)
    assert.equal(out.state, 'cancelled')
    assert.equal(out.task_id, rec.id)
    assert.match(out.note, /stopped your answer/)
    assert.ok(AB.isFinal(out), 'final: never handed back')
    assert.deepEqual(cancelled.map((c) => c.id), [rec.id])
    assert.match(cancelled[0].why, /에이전트의 답을 멈춰서/)
  } finally { t.finish() }
})

test('AB-ST-02 앞 턴의 작업도 이 턴이 기다렸으면 멈춤 · 상관없는 작업은 그대로 · 사람의 카드는 기다림만 끝남', async () => {
  const t = liveTurn('room-2', 'conv-2')
  const other = liveTurn('room-9', 'conv-9')
  try {
    const earlier = task({ threadId: 'room-2', conv: 'conv-2', turn: { id: 'earlier', finished: true } })
    const unrelated = task({ threadId: 'room-9', conv: 'conv-9', turn: other })
    const mine = card('room-2')
    // (no waiter given — as browser_task_wait calls it: the waiting turn is found — waiterOf)
    const waits = [AB.follow(earlier, 20_000, { state: live }), AB.follow(mine, 20_000, { state: live })]
    await new Promise((r) => setTimeout(r, 50))
    t.stopped = true
    const cancelled = []
    const t0 = Date.now()
    assert.equal(AB.stopTasksOf(t, { cancel: (u, id) => cancelled.push(id) }), 1)
    const [a, b] = await Promise.all(waits)
    assert.ok(Date.now() - t0 < 300, `${Date.now() - t0} ms`)
    assert.deepEqual(cancelled, [earlier.id])
    assert.equal(earlier.stopped, true)
    assert.equal(unrelated.stopped, false, 'a task of another turn stays')
    assert.equal(a.state, 'cancelled')
    // the person's own card: still running (it has its own stop), the agent told to stop waiting
    assert.equal(b.state, 'running')
    assert.match(b.note, /stopped your answer/)
    assert.ok(!AB.isFinal(b))
    assert.ok(!mine.stopped)
  } finally { t.finish(); other.finish() }
})

test('AB-ST-03 기다리는 턴 찾기: 시작한 턴 → 그 대화의 턴 하나 → 카드는 그 방의 턴 하나, 둘이면 없음', () => {
  const a = liveTurn('room-3', 'conv-3')
  try {
    const started = { id: 's', finished: false }
    assert.equal(AB.waiterOf({ userId, turn: started, conv: 'conv-3' }), started)
    assert.equal(AB.waiterOf({ userId, turn: { finished: true }, conv: 'conv-3' }), a)
    assert.equal(AB.waiterOf({ userId, turn: null, conv: 'conv-x', threadId: 'room-3' }), null, 'a conversation no live turn is on')
    assert.equal(AB.waiterOf({ userId, turn: null, conv: null, threadId: 'room-3' }), a, "a card: its room's one turn")
    const b = liveTurn('room-3', 'conv-3b')
    try { assert.equal(AB.waiterOf({ userId, turn: null, conv: null, threadId: 'room-3' }), null, 'two turns in the room: none') } finally { b.finish() }
    assert.equal(AB.waiterOf({ userId: crypto.randomUUID(), turn: null, conv: 'conv-3' }), null, "never another person's")
  } finally { a.finish() }
})

test('AB-ST-04 작업이 따로 멈추면(카드의 멈추기) 기다림은 그 끝을 잠깐 기다렸다가 돌아옴', async () => {
  let done
  const rec = task({ threadId: 'room-4', conv: 'conv-4', turn: null, run: new Promise((r) => { done = r }) })
  // (the run's end is recorded as lib/agentBrowser.js startTask records it — here by hand)
  rec.run.then((r) => { rec.result = r; rec.endedAt = Date.now() })
  const t0 = Date.now()
  const wait = AB.follow(rec, 20_000, { state: live, waiter: null })
  await new Promise((r) => setTimeout(r, 50))
  const stopping = AB.stopTask(rec, { cancel: async () => { setTimeout(() => done({ state: 'cancelled', summary: '사람이 멈췄어요.', notes: [] }), 100); return true }, settleMs: 1000 })
  const out = await wait
  await stopping
  assert.ok(Date.now() - t0 < 1000, `${Date.now() - t0} ms`)
  assert.equal(out.state, 'cancelled')
  assert.equal(out.summary, '사람이 멈췄어요.', "the task's own end")
  // a run that does not settle: back after the settle time with 「cancelled」
  const stuck = task({ threadId: 'room-4', conv: 'conv-4', turn: null })
  const t1 = Date.now()
  const w2 = AB.follow(stuck, 20_000, { state: live, waiter: null })
  await new Promise((r) => setTimeout(r, 50))
  await AB.stopTask(stuck, { cancel: async () => true, settleMs: 10 })
  const o2 = await w2
  assert.ok(Date.now() - t1 < 2200, `${Date.now() - t1} ms`)
  assert.equal(o2.state, 'cancelled')
  assert.match(o2.note, /stopped before it finished/)
})

test('AB-ST-05 긴 기다림은 중단 신호를 한 번만 구독하고 끝나면 해제한다', async () => {
  const control = new AbortController()
  const rec = task({ threadId: 'room-5', conv: 'conv-5', turn: null })
  const wait = AB.follow(rec, 20_000, { state: live, signal: control.signal, waiter: null })
  try {
    await new Promise((resolve) => setTimeout(resolve, 850))
    assert.equal(getEventListeners(control.signal, 'abort').length, 1)
  } finally {
    control.abort()
    await wait
  }
  assert.equal(getEventListeners(control.signal, 'abort').length, 0)
  assert.equal(rec.stopped, false)
})

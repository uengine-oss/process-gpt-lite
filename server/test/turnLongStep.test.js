// 한 할 일이 오래 이어질 때(2026-12-14 녹화: 「링크 내용 확인」에서 47분, 소식은 몇 초마다 — 아무도 알려 주지 않음)와 「멈추는 중」(lib/turnPlan.js) —
// 모델 · 데이터베이스 없이:
//   LS-U-01 PRO_TURN_STEP_NOTICE_MS: 비었거나 · 숫자가 아니거나 · 1초 밑이면 10분(브라우저 작업 멈춤 카드와 같은 규칙)
//   LS-U-02 진행 중이 된 할 일은 그때(since)를 지니고, 에이전트가 목록을 다시 보내도 같은 할 일이면 그대로, 바뀌면 새로
//   LS-U-03 같은 할 일이 기준 시간 넘게 진행 중이면 알림 한 번(turn.notice longStep) — 소식이 계속 와도 진행 중이 된 때부터 셈, 다른 할 일로
//           바뀌면 거둠(longStep null), 턴이 끝나면 더 오지 않음, 지금 상태(snapshot)에도 실림
//   LS-U-04 「멈추는 중」은 턴이 끝날 때까지: 도구 소식의 「작업하는 중」 · 「다음 단계를 쓰는 중」이 덮지 않고, 알림도 멈춤
//   LS-U-05 화면 쪽(src/turnState.js · src/turnView.js): turn.notice 를 받아 두고 거두며, 지난 시간은 이 화면의 시계로, 멈추는 중에는 안 보임
//   LS-U-06 에이전트가 할 일을 쓰지 않으면 화면이 진행 중으로 보이는 계획의 첫 단계로 — 턴이 넘겨진 때부터 셈, 할 일이 오면 그것으로 바뀜
//   cd server && node --test test/turnLongStep.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { pool } from '../lib/supa.js'
import { subscribe } from '../lib/bus.js'
import * as TP from '../lib/turnPlan.js'
import { applyTurnEvent, fromSnapshot } from '../../src/turnState.js'
import { longStepOf, overText } from '../../src/turnView.js'

after(async () => { await pool.end().catch(() => {}) })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// a turn's view with no front call (plan: false), and its events on the person's bus
function turnWithBus() {
  const userId = crypto.randomUUID()
  const turn = { id: crypto.randomUUID(), conv: null, abort: new AbortController() }
  const seen = []
  const off = subscribe(userId, { write: (line) => {
    const t = /^event: (.*)$/m.exec(line)?.[1]
    const d = /^data: (.*)$/m.exec(line)?.[1]
    if (t?.startsWith('turn.')) seen.push({ t, d: JSON.parse(d), at: Date.now() })
  } })
  const threadId = crypto.randomUUID()
  TP.begin({ turn, userId, threadId, msgId: null, text: '링크 정리', plan: false })
  return { turn, userId, threadId, seen, off }
}
const todos = (active, rest = 'NotebookLM 소스 등록') => [{ content: active, status: 'in_progress' }, { content: rest, status: 'pending' }]

test('LS-U-01 PRO_TURN_STEP_NOTICE_MS: 비었거나 · 숫자가 아니거나 · 1초 밑이면 10분', () => {
  assert.equal(TP.STEP_NOTICE_DEFAULT_MS, 600_000)
  for (const v of [undefined, '', 'abc', '999', '0', '-5', 'NaN', 'Infinity']) assert.equal(TP.stepNoticeMsOf({ PRO_TURN_STEP_NOTICE_MS: v }), 600_000, String(v))
  assert.equal(TP.stepNoticeMsOf({}), 600_000)
  assert.equal(TP.stepNoticeMsOf(null), 600_000)
  assert.equal(TP.stepNoticeMsOf({ PRO_TURN_STEP_NOTICE_MS: '1000' }), 1000)
  assert.equal(TP.stepNoticeMsOf({ PRO_TURN_STEP_NOTICE_MS: '1500.4' }), 1500)
  assert.equal(TP.stepNoticeMsOf({ PRO_TURN_STEP_NOTICE_MS: '900000' }), 900_000)
})

test('LS-U-02 진행 중이 된 때(since)는 목록을 다시 보내도 같은 할 일이면 그대로, 바뀌면 새로', async () => {
  const { turn, off } = turnWithBus()
  try {
    TP.todos(turn, todos('링크 내용 확인'))
    const first = TP.viewOf(turn).todos
    assert.equal(first[0].state, 'active')
    assert.ok(Number.isFinite(first[0].since))
    assert.equal(first[1].since, undefined, 'only the active one')
    await sleep(30)
    TP.todos(turn, todos('링크 내용 확인'))
    assert.equal(TP.viewOf(turn).todos[0].since, first[0].since, 'the same to-do keeps when it became active')
    await sleep(30)
    TP.todos(turn, [{ content: '링크 내용 확인', status: 'completed' }, { content: 'NotebookLM 소스 등록', status: 'in_progress' }])
    const next = TP.viewOf(turn).todos
    assert.equal(next[0].since, undefined)
    assert.ok(next[1].since > first[0].since, 'a new active to-do counts from now')
    // (the answer keeps the steps, not when each became active)
    assert.ok(TP.saved(turn, 'done') && !JSON.stringify(TP.saved(turn, 'done')).includes('since'))
  } finally { TP.end(turn); off() }
})

test('LS-U-03 기준 시간 넘게 같은 할 일 → 알림 한 번(소식이 와도 진행 중이 된 때부터), 바뀌면 거둠, 끝나면 없음', async () => {
  const was = process.env.PRO_TURN_STEP_NOTICE_MS
  process.env.PRO_TURN_STEP_NOTICE_MS = '1000'
  const { turn, userId, threadId, seen, off } = turnWithBus()
  try {
    const t0 = Date.now()
    TP.todos(turn, todos('링크 내용 확인'))
    // news keeps coming (a tool every 150 ms, the list again) — the bar still counts from when the to-do became active
    const news = setInterval(() => { TP.stage(turn, 'working', { text: '브라우저에서 하는 중' }); TP.todos(turn, todos('링크 내용 확인')) }, 150)
    await sleep(1500)
    clearInterval(news)
    const notices = seen.filter((e) => e.t === 'turn.notice')
    assert.equal(notices.length, 1, JSON.stringify(notices.map((e) => e.d)))
    const n = notices[0]
    assert.ok(n.at - t0 >= 950 && n.at - t0 < 1400, `after ${n.at - t0} ms`)
    assert.equal(n.d.longStep.todo, '링크 내용 확인')
    assert.equal(n.d.longStep.after, 1000)
    assert.equal(n.d.longStep.id, 't1')
    assert.equal(n.d.longStep.since, TP.viewOf(turn).todos[0].since)
    // (a page opened now gets it too)
    assert.equal(TP.snapshot(userId, threadId)[0].longStep.todo, '링크 내용 확인')
    // another to-do becomes active: the notice goes
    TP.todos(turn, [{ content: '링크 내용 확인', status: 'completed' }, { content: 'NotebookLM 소스 등록', status: 'in_progress' }])
    const cleared = seen.filter((e) => e.t === 'turn.notice').at(-1)
    assert.equal(cleared.d.longStep, null)
    assert.equal(TP.snapshot(userId, threadId)[0].longStep, null)
    // the turn ends before the next bar: nothing more
    await sleep(400)
    TP.end(turn, 'done')
    await sleep(900)
    assert.equal(seen.filter((e) => e.t === 'turn.notice').length, 2)
    // (never auto-stopped: the turn ended as done)
    assert.equal(seen.find((e) => e.t === 'turn.end').d.state, 'done')
  } finally {
    TP.end(turn); off()
    if (was == null) delete process.env.PRO_TURN_STEP_NOTICE_MS
    else process.env.PRO_TURN_STEP_NOTICE_MS = was
  }
})

test('LS-U-04 「멈추는 중」은 턴이 끝날 때까지 — 도구 소식이 덮지 않고, 오래 걸림 알림도 멈춤', async () => {
  const was = process.env.PRO_TURN_STEP_NOTICE_MS
  process.env.PRO_TURN_STEP_NOTICE_MS = '1000'
  const { turn, seen, off } = turnWithBus()
  try {
    TP.todos(turn, todos('링크 내용 확인'))
    TP.stage(turn, 'working', { text: '브라우저에서 하는 중' })
    TP.stage(turn, 'stopping')
    assert.equal(TP.viewOf(turn).stage.stage, 'stopping')
    assert.equal(TP.viewOf(turn).stage.text, '멈추는 중')
    TP.stage(turn, 'working', { text: TP.nextStepText(), detail: 'after_tool' })
    TP.stage(turn, 'writing')
    assert.equal(TP.viewOf(turn).stage.stage, 'stopping', 'the stream still running does not take it back')
    await sleep(1200)
    assert.equal(seen.filter((e) => e.t === 'turn.notice').length, 0, 'no long-step notice while it stops')
    TP.end(turn, 'stopped')
    const stages = seen.filter((e) => e.t === 'turn.stage').map((e) => e.d.stage)
    assert.deepEqual(stages.slice(stages.indexOf('stopping')), ['stopping', 'stopped'])
    assert.equal(seen.at(-1).t, 'turn.end')
  } finally {
    TP.end(turn); off()
    if (was == null) delete process.env.PRO_TURN_STEP_NOTICE_MS
    else process.env.PRO_TURN_STEP_NOTICE_MS = was
  }
})

test('LS-U-05 화면 쪽: turn.notice 를 받아 두고 거두며, 지난 시간은 이 화면의 시계로 · 멈추는 중에는 안 보임', () => {
  const ended = new Map()
  const base = { threadId: 'th', turnId: 'tu', at: 1_000_000 }
  let all = applyTurnEvent({}, 'turn.start', { ...base, msgId: 'm', startedAt: 900_000 }, ended, 1_000_000)
  const longStep = { todo: '링크 내용 확인', id: 't1', since: 400_000, after: 600_000 }
  all = applyTurnEvent(all, 'turn.notice', { ...base, longStep }, ended, 1_000_000)
  assert.deepEqual(all.tu.longStep, longStep)
  // (this clock 2 s ahead of the server's: counted on the server's)
  const t = { ...all.tu, skew: 2000 }
  assert.deepEqual(longStepOf(t, 1_002_000 + 30_000), { todo: '링크 내용 확인', after: 600_000, ms: 630_000 })
  // (a clock behind: never under the bar it passed)
  assert.equal(longStepOf({ ...t, skew: 0 }, 500_000).ms, 600_000)
  assert.equal(longStepOf({ ...t, stage: { stage: 'stopping', text: '멈추는 중' } }, 1_100_000), null)
  // other events keep it; a notice with none takes it back
  all = applyTurnEvent(all, 'turn.stage', { ...base, stage: 'working', text: '작업하는 중' }, ended, 1_000_500)
  assert.equal(all.tu.longStep.todo, '링크 내용 확인')
  all = applyTurnEvent(all, 'turn.notice', { ...base, longStep: null }, ended, 1_001_000)
  assert.equal(all.tu.longStep, null)
  assert.equal(longStepOf(all.tu), null)
  // a page opened mid-turn: the snapshot carries it
  const snap = fromSnapshot({ now: 1_000_000, turns: [{ threadId: 'th', turnId: 'tx', startedAt: 900_000, lastAt: 999_000, longStep }] }, new Map(), 1_000_000)
  assert.deepEqual(snap.tx.longStep, longStep)
  assert.equal(overText(600_000), '10분')
  assert.equal(overText(90_000), '1분')
  assert.equal(overText(1500), '2초')
})

test('LS-U-06 할 일이 없으면 계획의 첫 단계(화면이 진행 중으로 보이는 것) — 넘겨진 때부터 셈, 할 일이 오면 그것으로', async () => {
  const was = process.env.PRO_TURN_STEP_NOTICE_MS
  process.env.PRO_TURN_STEP_NOTICE_MS = '1000'
  const { turn, seen, off } = turnWithBus()
  const notices = () => seen.filter((e) => e.t === 'turn.notice')
  try {
    // (the plan as a resumed turn sets it — the front call is off here)
    TP.resume(turn, { understood: '링크를 읽고 슬라이드를 만들게요.', steps: [{ text: '링크 내용 확인' }, { text: '슬라이드 만들기' }] })
    // not handed on yet: the screen shows no step under way, nothing is counted
    await sleep(1150)
    assert.equal(notices().length, 0)
    const t0 = Date.now()
    TP.handler(turn, { kind: 'agent', label: '에이전트' })
    // news keeps coming, no to-dos from the agent
    const news = setInterval(() => TP.stage(turn, 'working', { text: '브라우저에서 하는 중' }), 150)
    await sleep(1300)
    clearInterval(news)
    assert.equal(notices().length, 1, JSON.stringify(notices().map((e) => e.d)))
    const n = notices()[0]
    assert.ok(n.at - t0 >= 950 && n.at - t0 < 1300, `after ${n.at - t0} ms`)
    assert.equal(n.d.longStep.todo, '링크 내용 확인')
    assert.equal(n.d.longStep.id, 'p1')
    assert.ok(Math.abs(n.d.longStep.since - t0) < 50)
    // the agent writes its to-dos: they are what the screen shows now — the notice goes, the active one counts from now
    TP.todos(turn, todos('링크 내용 확인'))
    assert.equal(notices().at(-1).d.longStep, null)
    assert.ok(TP.viewOf(turn).todos[0].since >= t0 + 1000, 'a to-do counts from when it came')
  } finally {
    TP.end(turn); off()
    if (was == null) delete process.env.PRO_TURN_STEP_NOTICE_MS
    else process.env.PRO_TURN_STEP_NOTICE_MS = was
  }
})

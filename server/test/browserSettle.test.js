// 눌러서 연 목록이 자리 잡길 기다리는 규칙 · 느린 판단을 나란히 한 번 더 묻는 규칙(change browser-late-menu-flicker) — 시계를 흉내 낸 순수 시험.
//   U-BS-01 화면의 모양 snapSig · 새로 생긴 요소 addedBy: 주소와 번호 붙은 요소의 모양만 본다(낱말의 뜻 · 사이트 이름 없음)
//   U-BS-02 이미 가만한 화면은 정한 시간(quietMs)만 지켜보고 바로 넘긴다 — 목록이 열리지 않은 동작은 더 기다리지 않는다
//   U-BS-03 계속 바뀌던 화면은 바뀌지 않게 된 뒤에 넘긴다
//   U-BS-04 목록이 열린 동작(같은 주소에서 요소가 늚)은 잠깐 가만해 보여도 popupMs 가 지나서야 넘긴다 — 그 사이에 늦게 뜬 항목을 본다
//   U-BS-05 끝내 가만해지지 않는 화면(시계 · 돌아가는 그림)은 capMs 에서 있는 그대로 넘긴다
//   U-BS-06 주소가 바뀐 동작(이동)은 목록으로 치지 않는다 — 더 기다리지 않는다
//   U-BS-07 판단은 느리면 나란히 한 번 더 묻고 먼저 온 답을 쓴다 · 바로 실패하면 바로 한 번 더 · 둘 다 실패면 실패 · 빠르면 한 번만 · 끄면 한 번만
import test from 'node:test'
import assert from 'node:assert/strict'
import { snapSig, addedBy, settleLook, SETTLE } from '../lib/browserSteps.js'
const B = await import('../lib/browser.js')

const el = (text, extra = {}) => ({ i: 0, tag: 'button', type: 'submit', name: '', text, ...extra })
const page = (texts, url = 'https://x.test/a') => ({ url, title: 't', text: '', els: texts.map((t, i) => ({ ...el(t), i })) })

// a clock the waits move: looks[k] is what the page shows from at[k] ms on
function world(timeline) {
  let t = 0
  const now = () => t
  const wait = async (ms) => { t += ms }
  const at = () => [...timeline].reverse().find(([from]) => t >= from)[1]
  return { now, wait, look: async () => at(), get t() { return t } }
}

test('U-BS-01 snapSig · addedBy: 주소와 요소의 모양', () => {
  assert.equal(snapSig(null), '')
  assert.equal(snapSig(page(['a', 'b'])), snapSig(page(['a', 'b'])))
  assert.notEqual(snapSig(page(['a', 'b'])), snapSig(page(['a', 'c'])))
  assert.notEqual(snapSig(page(['a'])), snapSig(page(['a'], 'https://x.test/b')))
  assert.equal(addedBy(page(['a', 'b']), page(['a', 'b'])), 0)
  assert.equal(addedBy(page(['a']), page(['a', 'b', 'b'])), 2)
  assert.equal(addedBy(page(['a', 'a']), page(['a'])), 0)
})

test('U-BS-02 가만한 화면은 quietMs 만 보고 넘긴다 · 열린 것이 없으면 더 기다리지 않는다', async () => {
  const w = world([[0, page(['도구', '입력'])]])
  const r = await settleLook({ first: page(['도구', '입력']), before: page(['도구', '입력']), look: w.look, now: w.now, wait: w.wait, endedAt: 0 })
  assert.equal(r.still, true)
  assert.equal(r.opened, false)
  assert.equal(r.capped, false)
  assert.ok(w.t >= SETTLE.quietMs && w.t < SETTLE.quietMs + SETTLE.pollMs, `${w.t} ms`)
})

test('U-BS-03 바뀌던 화면은 바뀌지 않게 된 뒤에 넘긴다', async () => {
  const before = page(['도구'])
  const w = world([[0, page(['도구'])], [150, page(['도구', '더보기'])], [300, page(['도구', '더보기', 'a'])]])
  const r = await settleLook({ first: page(['도구']), before, look: w.look, now: w.now, wait: w.wait, endedAt: 0, opts: { popupMs: 0 } })
  assert.equal(r.still, true)
  assert.deepEqual(r.snap.els.map((e) => e.text), ['도구', '더보기', 'a'])
  assert.ok(w.t >= 300 + SETTLE.quietMs, `${w.t} ms`)
})

test('U-BS-04 목록이 열린 동작은 잠깐 가만해 보여도 popupMs 뒤에 넘긴다 — 그 사이 늦게 뜬 항목이 보인다', async () => {
  const before = page(['도구'])
  const opened = page(['도구', '이미지', '더보기'])
  // the menu is there at once and holds still; its last item comes 1,000 ms after the action ended
  const w = world([[0, opened], [1000, page(['도구', '이미지', '더보기', 'Deep Research'])]])
  const r = await settleLook({ first: opened, before, look: w.look, now: w.now, wait: w.wait, endedAt: 0 })
  assert.equal(r.opened, true)
  assert.equal(r.still, true)
  assert.ok(r.snap.els.some((e) => e.text === 'Deep Research'), '늦게 뜬 항목을 놓쳤다')
  assert.ok(w.t >= SETTLE.popupMs, `${w.t} ms`)
  // an action that opened nothing is not held back that long
  const w2 = world([[0, before]])
  await settleLook({ first: before, before, look: w2.look, now: w2.now, wait: w2.wait, endedAt: 0 })
  assert.ok(w2.t < SETTLE.popupMs, `${w2.t} ms`)
})

test('U-BS-05 끝내 가만해지지 않는 화면은 capMs 에서 있는 그대로 넘긴다', async () => {
  let n = 0
  const w = world([[0, page(['a'])]])
  const look = async () => page(['a', `tick ${++n}`])
  const r = await settleLook({ first: page(['a']), before: page(['a']), look, now: w.now, wait: w.wait, endedAt: 0 })
  assert.equal(r.capped, true)
  assert.equal(r.still, false)
  assert.ok(w.t >= SETTLE.capMs && w.t < SETTLE.capMs + SETTLE.pollMs + 1, `${w.t} ms`)
  // the cap counts from the end of the action, not from this look: a look that comes late ends at once
  const w3 = world([[0, page(['a'])]])
  w3.wait = async () => { throw new Error('no wait') }
  const r3 = await settleLook({ first: page(['a', 'b']), before: page(['a']), look, now: () => 5000, wait: w3.wait, endedAt: 0 })
  assert.equal(r3.capped, true)
})

test('U-BS-06 주소가 바뀐 동작(이동)은 목록으로 치지 않는다', async () => {
  const before = page(['홈'], 'https://x.test/a')
  const next = page(['홈', '결과', '더보기'], 'https://x.test/b')
  const w = world([[0, next]])
  const r = await settleLook({ first: next, before, look: w.look, now: w.now, wait: w.wait, endedAt: 0 })
  assert.equal(r.opened, false)
  assert.ok(w.t < SETTLE.popupMs, `${w.t} ms`)
})

test('U-BS-07 느린 판단은 나란히 한 번 더 묻는다 · 먼저 온 답 · 바로 실패하면 바로 한 번 더 · 빠르면 한 번만', async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  // (1) the first is slow, the second quick → the second's answer, asked after the hedge wait
  let calls = 0
  const slowFirst = async () => { const k = ++calls; if (k === 1) { await sleep(400); return { via: 'llm', pick: 'slow' } } await sleep(20); return { via: 'llm', pick: 'quick' } }
  const t0 = Date.now()
  const r1 = await B.hedgedRead(slowFirst, {}, {}, 60)
  assert.equal(r1.pick, 'quick')
  assert.equal(calls, 2)
  assert.ok(Date.now() - t0 < 300, `${Date.now() - t0} ms`)
  // (2) fast answer → asked once
  calls = 0
  const fast = async () => { calls++; return { via: 'llm', pick: 'ok' } }
  assert.equal((await B.hedgedRead(fast, {}, {}, 60)).pick, 'ok')
  await sleep(120)
  assert.equal(calls, 1, '빠른 답에는 한 번만 묻는다')
  // (3) the first fails at once → asked again at once (not after the hedge wait)
  calls = 0
  const flaky = async () => { calls++; return calls === 1 ? { via: 'error', why: 'timeout' } : { via: 'llm', pick: 'again' } }
  const t1 = Date.now()
  assert.equal((await B.hedgedRead(flaky, {}, {}, 5000)).pick, 'again')
  assert.ok(Date.now() - t1 < 500, `${Date.now() - t1} ms`)
  // (4) both fail (a throw too) → an error: nothing goes on without a judgment
  calls = 0
  const bad = async () => { calls++; if (calls === 1) throw new Error('boom'); return { via: 'error', why: 'timeout' } }
  const r4 = await B.hedgedRead(bad, {}, {}, 30)
  assert.equal(r4.via, 'error')
  assert.equal(calls, 2)
  // (5) off → one call as before
  calls = 0
  await B.hedgedRead(flaky, {}, {}, 0)
  assert.equal(calls, 1)
})

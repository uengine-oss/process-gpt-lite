// 문서 패널을 스크롤하면 깜빡이던 문제(change doc-panel-scroll-flicker, 2026-12-18 데스크톱 녹화 「엄청 껌뻑거리는 현상」): 움직이는 하늘이
// 언제 새 그림을 그리는지 — src/sky/skyFrames.js 의 규칙. 사진 · 색이 창을 다 덮으면 그리지 않고 숨기며(덮는 것은 그 층이 다 들어온 뒤부터),
// 문서가 열려 있으면 가진 그림 그대로 둔다. 하늘로 돌아가는 순간 바로 다시 그린다. 브라우저 없이.
// 화면은 e2e/tests/feature/doc-panel-scroll.spec.js (F-DS-…).
//   cd server && node --test test/skyFrames.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { skyMode, coverWatch, topLayer, covers } from '../../src/sky/skyFrames.js'

test('U-SF-01 하늘의 상태: 덮이면 covered, 문서가 열려 있으면 still, 아니면 drawing — 시간을 정해 그리는 미리 보기는 늘 drawing', () => {
  assert.equal(skyMode(), 'drawing')
  assert.equal(skyMode({ still: true }), 'still')
  assert.equal(skyMode({ covered: true }), 'covered')
  // 덮여 있으면 문서가 열려 있어도 숨긴다(보이지 않으니)
  assert.equal(skyMode({ covered: true, still: true }), 'covered')
  // Home 의 미리 보기(hour)는 덮개 · 문서와 상관없이 그린다
  assert.equal(skyMode({ preview: true, covered: true, still: true }), 'drawing')
})

test('U-SF-02 맨 위 층: 마지막으로 보이는 층 — 사진은 그림이 온 뒤에만, 색은 곧바로 덮는다', () => {
  assert.equal(topLayer([]), null)
  assert.equal(topLayer(null), null)
  const a = { key: 1, photo: {}, shown: true, loaded: true }
  const b = { key: 2, photo: {}, shown: false }
  assert.equal(topLayer([a, b]), a)
  assert.equal(covers(topLayer([a, b])), true)
  // 아직 그림이 오지 않은 새 사진(shown false)은 아래 사진이 계속 덮는다
  assert.equal(covers(topLayer([a, { ...b, loaded: false }])), true)
  // 색(불러올 것 없음): loaded 와 shown 이 함께 켜진다
  assert.equal(covers({ solid: { color: '#223344' }, shown: true, loaded: true }), true)
  // 하늘로 돌아감: 모든 층이 shown false
  assert.equal(covers(topLayer([{ ...a, shown: false }])), false)
  // 그림이 없는(실패한) 사진
  assert.equal(covers({ photo: {}, shown: true, loaded: false }), false)
})

// 가짜 시계
function clock() {
  let now = 0
  const q = []
  return {
    setTimeout(fn, ms) { const t = { at: now + ms, fn }; q.push(t); return t },
    clearTimeout(t) { const i = q.indexOf(t); if (i >= 0) q.splice(i, 1) },
    tick(ms) { now += ms; for (const t of q.filter((x) => x.at <= now)) { q.splice(q.indexOf(t), 1); t.fn() } },
  }
}

test('U-SF-03 덮개: 다 들어온 뒤(fade)부터 덮고, 보이지 않게 되는 순간 걷힌다 — 같은 값은 다시 알리지 않는다', () => {
  const c = clock()
  const said = []
  const w = coverWatch({ fadeMs: 1200, set: (on) => said.push(on), timers: c })
  w.update(false)
  assert.deepEqual(said, [], '처음부터 덮지 않음: 알릴 것 없음')
  w.update(true)
  c.tick(1199)
  assert.deepEqual(said, [], '사진이 아직 들어오는 중(1.2초 안): 하늘이 그 아래에 보인다')
  c.tick(1)
  assert.deepEqual(said, [true])
  // 다른 사진으로 바꿈: 아래 사진이 계속 덮고 있으니 그대로
  w.update(true)
  c.tick(5000)
  assert.deepEqual(said, [true])
  // 하늘로: 곧바로 걷힌다(사진이 사라지는 동안 하늘이 그려져 있어야 함)
  w.update(false)
  assert.deepEqual(said, [true, false])
})

test('U-SF-04 덮개: 들어오는 도중에 걷히면 덮지 않는다 · 끝날 때(로그아웃 등) 덮여 있었으면 걷는다 · 움직임 줄이기는 곧바로', () => {
  const c = clock()
  const said = []
  const w = coverWatch({ fadeMs: 1200, set: (on) => said.push(on), timers: c })
  w.update(true)
  c.tick(600)
  w.update(false)
  c.tick(5000)
  assert.deepEqual(said, [], '들어오다 만 사진: 한 번도 덮지 않음')
  w.update(true)
  c.tick(1200)
  w.stop()
  assert.deepEqual(said, [true, false])
  w.stop()
  assert.deepEqual(said, [true, false], '두 번 끝내도 한 번만')
  const now = []
  const r = coverWatch({ fadeMs: 0, set: (on) => now.push(on), timers: c })
  r.update(true)
  assert.deepEqual(now, [true], '움직임 줄이기(페이드 없음): 곧바로 덮음')
})

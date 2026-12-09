// BPMN 그림을 손가락으로 끌어 옮기기(src/lib/bpmnTouch.js — 2026-12-09 태블릿 녹화 「여기에 이렇게 드래그를 해도 아래 위로는 스크롤이 되는데 여기
// 안쪽 내용이 왼쪽으로 안가는 문제가 있고, 확대를 해서 봐도 마찬가지 이쪽으로 지금 이동이 안됩니다.」). 화면 없이: 누르기 / 끌기 판정, 보통 보기 ·
// 전체 화면에서 허용하는 방향, 두 손가락 확대 · 축소의 배율과 중심. change openspec/changes/bpmn-touch-pan, 스펙 process-map-formal.
//   cd server && node --test test/bpmn-touch.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TAP_PX, ZOOM_RANGE, touchAction, gestureOf, panBy, pinchScale, touchPan, mid, dist } from '../../src/lib/bpmnTouch.js'

// every action a run of moves answered, summed: how far the diagram scrolled, the last zoom
function run(tp, steps) {
  let dx = 0, dy = 0, zoom = null
  for (const [kind, id, x, y] of steps) {
    const out = kind === 'down' ? tp.down(id, x, y) : kind === 'move' ? tp.move(id, x, y) : kind === 'up' ? (tp.up(id), []) : (tp.cancel(id), [])
    for (const a of out) {
      if (a.scroll) { dx += a.scroll.dx; dy += a.scroll.dy }
      if (a.zoom) zoom = a.zoom
    }
  }
  return { dx, dy, zoom }
}

test('BTP-U-01 누르기 / 끌기 판정: 8px 아래는 아직 누르기, 보통 보기는 옆이면 그림 · 위아래면 페이지, 전체 화면은 어느 쪽이든 그림', () => {
  assert.equal(TAP_PX, 8)
  assert.equal(gestureOf(5, 5, false), null, '7px 남짓은 누르기')
  assert.equal(gestureOf(0, 7.9, true), null)
  assert.equal(gestureOf(-30, 6, false), 'pan', '옆으로')
  assert.equal(gestureOf(6, -30, false), 'page', '위아래는 페이지')
  assert.equal(gestureOf(20, 20, false), 'page', '대각선 반반은 페이지(페이지를 가두지 않음)')
  assert.equal(gestureOf(6, -30, true), 'pan', '전체 화면은 위아래도 그림')
  assert.deepEqual(panBy(-12, 9, false), { dx: -12, dy: 0 })
  assert.deepEqual(panBy(-12, 9, true), { dx: -12, dy: 9 })
  assert.equal(touchAction(false), 'pan-y pinch-zoom', '보통 보기: 위아래 스크롤 · 페이지 확대는 브라우저')
  assert.equal(touchAction(true), 'none', '전체 화면: 모두 그림이')
})

test('BTP-U-02 보통 보기에서 옆으로 끌면 그림이 손가락을 따라 옆으로만 움직이고, 처음 넘는 순간 그동안 움직인 만큼 따라잡는다', () => {
  const tp = touchPan({ roam: () => false })
  assert.deepEqual(tp.down(1, 500, 200), [])
  assert.deepEqual(tp.move(1, 495, 201), [], '5px: 아직 누르기')
  assert.equal(tp.mode, 'press')
  assert.deepEqual(tp.move(1, 470, 205), [{ scroll: { dx: -30, dy: 0 } }], '넘는 순간 처음 자리부터 -30')
  assert.equal(tp.mode, 'pan')
  assert.deepEqual(tp.move(1, 400, 230), [{ scroll: { dx: -70, dy: 0 } }], '위아래로 흔들려도 옆으로만')
  assert.deepEqual(tp.move(1, 400, 260), [], '위아래로만 움직이면 아무것도')
  assert.deepEqual(tp.up(1), { done: true, dragged: true })
  assert.equal(tp.mode, 'idle')
})

test('BTP-U-03 보통 보기에서 위아래로 시작한 끌기는 페이지의 것 — 나중에 옆으로 가도 그림은 움직이지 않는다', () => {
  const tp = touchPan({ roam: () => false })
  const r = run(tp, [['down', 1, 300, 300], ['move', 1, 302, 280], ['move', 1, 250, 200], ['move', 1, 100, 190], ['up', 1]])
  assert.deepEqual([r.dx, r.dy], [0, 0])
  // 브라우저가 스크롤을 맡아 pointercancel: 손을 뗀 것과 같다
  const tp2 = touchPan({ roam: () => false })
  run(tp2, [['down', 1, 300, 300], ['move', 1, 300, 270]])
  assert.deepEqual(tp2.cancel(1), { done: true, dragged: false })
  assert.equal(tp2.mode, 'idle')
})

test('BTP-U-04 누르기는 그대로: 8px 안에서 뗀 손가락은 끌기가 아니다(브라우저의 click 이 단계 · 레인을 고른다)', () => {
  const tp = touchPan({ roam: () => true })
  const r = run(tp, [['down', 1, 120, 80], ['move', 1, 124, 83]])
  assert.deepEqual([r.dx, r.dy], [0, 0])
  assert.deepEqual(tp.up(1), { done: true, dragged: false })
  // 끈 다음 새로 누르면 다시 누르기부터
  run(tp, [['down', 1, 0, 0], ['move', 1, 40, 0], ['up', 1]])
  tp.down(2, 10, 10)
  assert.deepEqual(tp.up(2), { done: true, dragged: false })
  // 모르는 손가락
  assert.deepEqual(tp.up(9), { done: false, dragged: false })
})

test('BTP-U-05 전체 화면(크게 보기)에서는 위아래 · 옆 모두 그림이 따라 움직인다 — 손가락이 내려갈 때의 보기로 정한다', () => {
  let full = true
  const tp = touchPan({ roam: () => full })
  const r = run(tp, [['down', 1, 400, 400], ['move', 1, 390, 380], ['move', 1, 300, 250]])
  assert.deepEqual([r.dx, r.dy], [-100, -150])
  full = false // 끄는 도중에 바뀌어도 이 끌기는 그대로
  assert.deepEqual(tp.move(1, 290, 240), [{ scroll: { dx: -10, dy: -10 } }])
  tp.up(1)
  const r2 = run(tp, [['down', 1, 400, 400], ['move', 1, 400, 300]])
  assert.deepEqual([r2.dx, r2.dy], [0, 0], '보통 보기로 돌아오면 위아래는 페이지')
})

test('BTP-U-06 전체 화면에서 두 손가락: 벌리고 오므린 비율만큼 손가락 가운데를 중심으로 확대 · 축소하고, 가운데가 움직인 만큼 옮긴다', () => {
  let z = 0.8
  const tp = touchPan({ roam: () => true, zoom: () => z })
  tp.down(1, 400, 300)
  tp.down(2, 500, 300)
  assert.equal(tp.mode, 'pinch')
  // 100 → 200 벌림: 0.8 × 2 = 1.6, 가운데 (450, 300) 그대로
  assert.deepEqual(tp.move(2, 600, 300), [{ scroll: { dx: 50, dy: 0 } }, { zoom: { scale: 1.6, center: { x: 500, y: 300 } } }])
  const w = tp.move(1, 300, 300)
  assert.deepEqual([w[0], w[1].zoom.center], [{ scroll: { dx: -50, dy: 0 } }, { x: 450, y: 300 }])
  assert.ok(Math.abs(w[1].zoom.scale - 2.4) < 1e-9, '0.8 × 300/100')
  // 두 손가락이 함께 아래로: 배율 그대로, 가운데만큼 옮김
  tp.move(1, 300, 340)
  const out = tp.move(2, 600, 340)
  assert.deepEqual(out[0], { scroll: { dx: 0, dy: 20 } })
  assert.ok(Math.abs(out[1].zoom.scale - 2.4) < 1e-9)
  // 범위: 4 를 넘지 않고 0.2 아래로 가지 않음
  assert.equal(pinchScale(1, 100, 1000), ZOOM_RANGE.max)
  assert.equal(pinchScale(1, 100, 1), ZOOM_RANGE.min)
  assert.equal(pinchScale(1.5, 0, 10), 1.5, '처음 거리가 0 이면 그대로')
  assert.deepEqual(mid({ x: 0, y: 0 }, { x: 10, y: 20 }), { x: 5, y: 10 })
  assert.equal(dist({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
  // 한 손가락을 떼면 남은 손가락이 지금 자리에서부터 끌기를 이어 간다(튀지 않음), 손을 다 떼면 끌기였음
  assert.deepEqual(tp.up(1), { done: false, dragged: true })
  assert.equal(tp.mode, 'pan')
  assert.deepEqual(tp.move(2, 590, 330), [{ scroll: { dx: -10, dy: -10 } }])
  assert.deepEqual(tp.up(2), { done: true, dragged: true })
})

test('BTP-U-07 핀치는 시작할 때의 배율에서 센다 — 세 번째 손가락을 떼면 남은 두 손가락으로 다시 시작', () => {
  let z = 1
  const tp = touchPan({ roam: () => true, zoom: () => z })
  tp.down(1, 0, 0); tp.down(2, 100, 0); tp.down(3, 50, 50)
  const a = tp.move(2, 200, 0).find((x) => x.zoom)
  assert.equal(a.zoom.scale, 2)
  z = 2 // (canvas 가 그 배율이 되었다)
  tp.up(1) // 2 · 3 으로 다시: (200,0)–(50,50)
  assert.equal(tp.mode, 'pinch')
  const d0 = Math.hypot(150, 50)
  const b = tp.move(3, 50 - 150, 50 + 50).find((x) => x.zoom) // 두 배 거리로
  assert.ok(Math.abs(b.zoom.scale - 2 * (Math.hypot(300, 100) / d0)) < 1e-9)
})

test('BTP-U-08 보통 보기의 두 손가락은 브라우저의 것(페이지 확대) — 그림은 움직이지도 커지지도 않고, 누르기도 아니다', () => {
  const tp = touchPan({ roam: () => false, zoom: () => 1 })
  const r = run(tp, [['down', 1, 300, 300], ['move', 1, 260, 300], ['down', 2, 400, 300], ['move', 2, 500, 300], ['move', 1, 200, 300]])
  assert.equal(r.zoom, null)
  assert.equal(r.dx, -40, '두 번째 손가락 전까지 끈 것만')
  assert.equal(tp.mode, 'page')
  tp.up(2)
  assert.deepEqual(tp.move(1, 100, 300), [], '남은 손가락도 그림을 움직이지 않음')
  assert.deepEqual(tp.up(1), { done: true, dragged: true })
})

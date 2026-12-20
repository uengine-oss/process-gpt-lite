// Where the floating mini player sits (src/miniPlace.js — change media-mini-player-across-menus): where it was put when nothing is in the
// way, else the nearest clear spot — off the composer's row, the files' pile and the top bar — on a phone (390), a tablet and a computer
// (1280); kept on the screen; remembered as fractions so a turned tablet keeps its corner.
//   cd server && node --test test/miniPlace.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { settleMini, keepOn, defaultWant, toFraction, fromFraction, clock, MARGIN } from '../../src/miniPlace.js'

const hits = (p, s, r) => p.x < r.x + r.w && p.x + s.w > r.x && p.y < r.y + r.h && p.y + s.h > r.y
const inside = (p, s, v) => p.x >= MARGIN && p.y >= MARGIN && p.x + s.w <= v.w - MARGIN && p.y + s.h <= v.h - MARGIN

// the screens of the request: a phone 390 × 844 (top bar, composer at the foot, the pile at its right above it), a tablet 1000 × 760
// (the left list; the chat's composer and pile in the middle-right), a computer 1280 × 720
const PHONE = { view: { w: 390, h: 844 }, clear: [{ x: 0, y: 0, w: 390, h: 76 }, { x: 4, y: 760, w: 382, h: 80 }, { x: 300, y: 650, w: 86, h: 110 }] }
const TABLET = { view: { w: 1000, h: 760 }, clear: [{ x: 280, y: 0, w: 520, h: 76 }, { x: 380, y: 660, w: 560, h: 76 }, { x: 860, y: 540, w: 96, h: 112 }] }
const PC = { view: { w: 1280, h: 720 }, clear: [{ x: 360, y: 0, w: 560, h: 76 }, { x: 330, y: 620, w: 720, h: 80 }, { x: 1080, y: 500, w: 96, h: 112 }] }
const BAR = (v) => ({ w: Math.min(420, v.w - 24), h: 72 })
const WIN = (v) => ({ w: Math.min(300, v.w - 24), h: 250 })

test('MP-01 길을 막지 않으면 둔 자리 그대로(화면 안으로만)', () => {
  const s = BAR(PC.view)
  assert.deepEqual(settleMini({ want: { x: 40, y: 300 }, size: s, view: PC.view, clear: PC.clear }), { x: 40, y: 300 })
  assert.deepEqual(keepOn({ x: -50, y: 9999 }, s, PC.view), { x: MARGIN, y: PC.view.h - s.h - MARGIN })
  assert.deepEqual(keepOn({ x: 5000, y: -3 }, s, PC.view), { x: PC.view.w - s.w - MARGIN, y: MARGIN })
})

for (const [name, L] of [['휴대폰 390', PHONE], ['태블릿', TABLET], ['PC 1280', PC]]) {
  test(`MP-02 ${name}: 입력 줄 · 산출물 · 메뉴 위에 놓으면 가장 가까운 빈 자리로 — 막대 · 영상 창 모두`, () => {
    for (const size of [BAR(L.view), WIN(L.view)]) {
      for (const r of L.clear) {
        const want = { x: r.x + 10, y: r.y + 5 }
        const p = settleMini({ want, size, view: L.view, clear: L.clear })
        assert.ok(inside(p, size, L.view), `${name} ${JSON.stringify(p)} on the screen`)
        for (const c of L.clear) assert.ok(!hits(p, size, c), `${name} ${JSON.stringify(p)} clear of ${JSON.stringify(c)}`)
      }
      // the default (the bottom-left corner) also kept clear
      const d = settleMini({ want: defaultWant(size, L.view), size, view: L.view, clear: L.clear })
      for (const c of L.clear) assert.ok(!hits(d, size, c), `${name} default ${JSON.stringify(d)}`)
    }
  })
}

test('MP-03 휴대폰: 입력 줄에 놓은 막대는 바로 위(산출물 위)로 — 화면 위쪽 끝까지 가지 않는다', () => {
  const size = BAR(PHONE.view)
  const p = settleMini({ want: { x: 12, y: 770 }, size, view: PHONE.view, clear: PHONE.clear })
  assert.equal(p.x, 12)
  assert.ok(p.y + size.h <= 650, 'above the pile')
  assert.ok(p.y > 400, 'near where it was put')
})

test('MP-04 빈 자리가 전혀 없으면 둔 자리 그대로(화면 안)', () => {
  const view = { w: 390, h: 300 }
  const size = { w: 366, h: 72 }
  const p = settleMini({ want: { x: 12, y: 100 }, size, view, clear: [{ x: 0, y: 0, w: 390, h: 300 }] })
  assert.deepEqual(p, { x: 12, y: 100 })
})

test('MP-05 크기가 없는 것(숨은 입력 줄)은 비켜 갈 대상이 아니다', () => {
  const size = BAR(PC.view)
  const p = settleMini({ want: { x: 400, y: 630 }, size, view: PC.view, clear: [{ x: 330, y: 620, w: 0, h: 0 }] })
  assert.deepEqual(p, { x: 400, y: 630 })
})

test('MP-06 자리는 남은 공간의 비율로 기억 — 화면을 돌려도 같은 귀퉁이', () => {
  const size = { w: 300, h: 250 }
  const wide = { w: 1180, h: 820 }, tall = { w: 820, h: 1180 }
  const br = { x: wide.w - size.w - MARGIN, y: wide.h - size.h - MARGIN }
  const f = toFraction(br, size, wide)
  assert.deepEqual(f, { fx: 1, fy: 1 })
  assert.deepEqual(fromFraction(f, size, tall), { x: tall.w - size.w - MARGIN, y: tall.h - size.h - MARGIN })
  const mid = toFraction({ x: 440, y: 285 }, size, wide)
  const back = fromFraction(mid, size, wide)
  assert.ok(Math.abs(back.x - 440) <= 1 && Math.abs(back.y - 285) <= 1)
  assert.equal(fromFraction(null, size, wide), null)
  assert.equal(fromFraction({ fx: 'x' }, size, wide), null)
})

test('MP-07 시간 표시: m:ss, 한 시간이 넘으면 h:mm:ss', () => {
  assert.equal(clock(961), '16:01')
  assert.equal(clock(1767), '29:27')
  assert.equal(clock(3725), '1:02:05')
  assert.equal(clock(NaN), '0:00')
  assert.equal(clock(-3), '0:00')
})

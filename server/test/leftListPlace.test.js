// Where the project and routine lists lie at each width (src/leftColumn.js — spec openspec/specs/left-list-width 「휴대폰과 넓은 화면 사이
// 폭에서도 프로젝트 · 프로세스 목록이 왼쪽에 보인다」). 2026-12-08 사용자, a tablet held sideways (about 1000px): 「와이드 모드 태블릿 모드
// 사이즈에서 지금 프로젝트에 대해서 왼쪽에 프로젝트 목록이 아예 나오지 않는 문제가 있어요」 — between a phone's window (≤ 760, the list a page
// of its own) and a wide page (> 1000, the 420px column) the lists had no place at all (leftColumnPlace 'none'), the same gap Home had
// (#240, homeDockPlace.test.js). No browser, no database.
//   cd server && node --test test/leftListPlace.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leftColumnPlace, leftEdge, fitsSlim, isPhone, isWide, PHONE_W, WIDE_W, LEFT_W, SLIM_W, SLIM_CHAT_MIN } from '../../src/leftColumn.js'

const LISTS = ['projects', 'routines']
// the document panel beside the page (components/OfficeSheet.vue body.doc-side): min(960px, 70%)
const docOf = (pageW) => Math.min(960, 0.7 * pageW)
// where a list is on the screen: a phone's page of its own (views/MainView.vue mobileList), else the left column's place
const listAt = ({ kind = 'projects', viewW, pageW = viewW, docW = 0, peek = false }) => (isPhone(viewW) ? 'page' : leftColumnPlace({ kind, pageW, docW, peek, phone: false }))
// the rule before this change (leftColumnPlace's `if (!wide) return 'none'`, MainView's ProjectList · RoutineList wanting a wide page)
const before = ({ viewW, pageW = viewW, docW = 0, peek = false }) => (isPhone(viewW) ? 'page' : !isWide(pageW) ? 'none' : leftColumnPlace({ kind: 'projects', pageW, docW, peek }))
// a place where the list can be seen or brought (folded: the top bar's button lays it over the chat)
const REACHABLE = ['page', 'slim', 'column', 'folded', 'over']

test('LLT-U-01 폭마다 목록의 자리(문서 없음) — 휴대폰 페이지 · 그 사이(태블릿) 좁은 기둥 · 넓으면 옆 칸; 사용자 화면 1000 은 좁은 기둥', () => {
  for (const kind of LISTS) {
    const at = (w) => listAt({ kind, viewW: w })
    assert.deepEqual([360, 390, 760].map(at), ['page', 'page', 'page'], kind)
    assert.deepEqual([761, 768, 800, 900, 1000].map(at), ['slim', 'slim', 'slim', 'slim', 'slim'], kind)
    assert.deepEqual([1001, 1024, 1280, 1600].map(at), ['column', 'column', 'column', 'column'], kind)
  }
  // the person's screen: before, nothing at all
  assert.equal(before({ viewW: 1000 }), 'none')
  assert.equal(listAt({ viewW: 1000 }), 'slim')
})

test('LLT-U-02 어느 폭에도 목록이 보이거나 단추로 부를 수 있다(320~2400, 1px 마다, 문서 있음 · 없음) — 고치기 전에는 761~1000 에 자리가 없었다', () => {
  const gap = []
  for (let w = 320; w <= 2400; w++) {
    for (const kind of LISTS) {
      assert.ok(REACHABLE.includes(listAt({ kind, viewW: w })), `${kind} ${w}px`)
      assert.ok(REACHABLE.includes(listAt({ kind, viewW: w, docW: isPhone(w) ? 0 : docOf(w) })), `${kind} ${w}px · 문서`)
    }
    if (before({ viewW: w }) === 'none') gap.push(w)
  }
  assert.deepEqual([gap[0], gap.at(-1), gap.length], [PHONE_W + 1, WIDE_W, WIDE_W - PHONE_W])
})

test('LLT-U-03 좁은 기둥 — 300px, 채팅은 그 오른쪽(기둥 너비만큼 비켜 섬) · 채팅이 440px 이상 남을 때만', () => {
  assert.equal(SLIM_W, 300)
  assert.equal(SLIM_CHAT_MIN, 440)
  assert.ok(SLIM_W < LEFT_W)
  assert.equal(leftEdge('slim'), SLIM_W)
  assert.equal(leftEdge('column'), LEFT_W)
  // the band's narrowest page still holds it (761 − 300 = 461 ≥ 440): every tablet page without a document has the column
  assert.equal(fitsSlim({ pageW: PHONE_W + 1 }), true)
  // the edge: 300 + 440 = 740
  assert.equal(fitsSlim({ pageW: SLIM_W + SLIM_CHAT_MIN }), true)
  assert.equal(fitsSlim({ pageW: SLIM_W + SLIM_CHAT_MIN - 1 }), false)
})

test('LLT-U-04 너무 좁으면 접힘 — 태블릿에 문서를 옆에 열면 접히고 단추를 누르면 채팅 위; 메신저를 붙여 페이지가 좁아져도 같음', () => {
  for (const kind of LISTS) {
    for (const w of [768, 900, 1000]) {
      assert.equal(listAt({ kind, viewW: w, docW: docOf(w) }), 'folded', `${kind} ${w}px · 문서`)
      assert.equal(listAt({ kind, viewW: w, docW: docOf(w), peek: true }), 'over', `${kind} ${w}px · 문서 · 단추`)
    }
    // a tablet 1000 with the messenger docked right (400 + 12): the page 588 → folded; a PC 1280 with it: 868 → the slim column
    assert.equal(listAt({ kind, viewW: 1000, pageW: 588 }), 'folded')
    assert.equal(listAt({ kind, viewW: 1280, pageW: 868 }), 'slim')
    assert.equal(before({ viewW: 1280, pageW: 868 }), 'none')
  }
})

test('LLT-U-05 넓은 화면 · 휴대폰은 전과 같다 — 옆 칸 420 · 문서 옆은 접힘(2000 은 나란히) · 휴대폰은 목록 페이지', () => {
  for (const w of [1001, 1280, 1600, 2000]) assert.equal(listAt({ viewW: w }), before({ viewW: w }), `${w}px`)
  for (const w of [1280, 1600, 2000]) assert.equal(listAt({ viewW: w, docW: docOf(w) }), before({ viewW: w, docW: docOf(w) }), `${w}px · 문서`)
  for (const w of [360, 390, 760]) assert.equal(listAt({ viewW: w }), before({ viewW: w }), `${w}px`)
  assert.equal(leftColumnPlace({ kind: 'projects', pageW: 390, phone: true }), 'none')
})

test('LLT-U-06 다른 왼쪽 것들은 그 사이 폭에서 전과 같다 — Home 은 채팅 위 패널(#240), 대화 목록은 채팅 위 시트(MainView threadSheet)', () => {
  for (const w of [768, 1000]) {
    assert.equal(leftColumnPlace({ kind: 'home', pageW: w }), 'over', `home ${w}px`)
    assert.equal(leftColumnPlace({ kind: 'threads', pageW: w }), 'none', `threads ${w}px`)
    assert.equal(leftColumnPlace({ kind: 'threads', pageW: w, docW: docOf(w), peek: true }), 'none', `threads ${w}px · 문서`)
  }
})

test('LLT-U-07 돌리기 — 자리는 폭만 보고 정한다(고른 프로젝트는 입력이 아니다): 1000 → 768 → 1000 → 390 → 1000', () => {
  const seq = [1000, 768, 1000, 390, 1000].map((w) => listAt({ viewW: w }))
  assert.deepEqual(seq, ['slim', 'slim', 'slim', 'page', 'slim'])
  // the boundary itself
  assert.deepEqual([isPhone(760), isPhone(761), isWide(1000), isWide(1001)], [true, false, false, true])
})

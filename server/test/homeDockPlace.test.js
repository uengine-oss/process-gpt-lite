// Where Home lies at each width (src/leftColumn.js — spec openspec/specs/home-dock 「Home 단추를 누르면 어느 폭에서도 Home 내용이 화면 안에
// 보인다」). 2026-12-08 사용자, a tablet held sideways (about 1000px, no document): 「이 사이즈에서는 홈 버튼의 콘텐츠가 안나온다.」 — a phone's
// layout was a window at most 760px wide, the left column a page over 1000px, and between them (a tablet either way, a PC with the team
// messenger docked) nothing drew Home: the round button turned on and nothing came. No browser, no database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leftColumnPlace, overWidth, isPhone, isWide, PHONE_W, WIDE_W, LEFT_W, OVER_X } from '../../src/leftColumn.js'

// the document panel beside the page (components/OfficeSheet.vue body.doc-side): min(960px, 70%)
const docOf = (pageW) => Math.min(960, 0.7 * pageW)
// where Home is on the screen: a phone's tab (views/MainView.vue mobileHome), else the left column's place
const homeAt = ({ viewW, pageW = viewW, docW = 0 }) => (isPhone(viewW) ? 'tab' : leftColumnPlace({ kind: 'home', pageW, docW, phone: false }))
// the rule before this change (MainView: dockShown needed a wide page, mobileHome a phone's window): Home's place, or null — not drawn
const homeBefore = ({ viewW, pageW = viewW, docW = 0 }) => (isPhone(viewW) ? 'tab' : isWide(pageW) ? leftColumnPlace({ kind: 'home', pageW, docW }) : null)

test('HW-U-01 폭마다 Home 의 자리(문서 없음) — 휴대폰 탭 · 그 사이(태블릿) 채팅 위 · 넓으면 옆 칸; 사용자 화면 1000 은 채팅 위', () => {
  const at = (w) => homeAt({ viewW: w })
  assert.deepEqual([360, 390, 760].map(at), ['tab', 'tab', 'tab'])
  assert.deepEqual([761, 768, 820, 900, 1000].map(at), ['over', 'over', 'over', 'over', 'over'])
  assert.deepEqual([1001, 1280, 1600, 2000].map(at), ['column', 'column', 'column', 'column'])
  // the person's screen: before, not drawn at all
  assert.equal(homeBefore({ viewW: 1000 }), null)
  assert.equal(at(1000), 'over')
})

test('HW-U-02 어느 폭에도 Home 의 자리가 있다(320~2400, 1px 마다) — 고치기 전에는 761~1000 이 비어 있었다', () => {
  const gap = []
  for (let w = 320; w <= 2400; w++) {
    assert.ok(['tab', 'over', 'column'].includes(homeAt({ viewW: w })), `${w}px`)
    assert.ok(['tab', 'over', 'column'].includes(homeAt({ viewW: w, docW: isPhone(w) ? 0 : docOf(w) })), `${w}px · 문서`)
    if (!homeBefore({ viewW: w })) gap.push(w)
  }
  assert.deepEqual([gap[0], gap.at(-1), gap.length], [PHONE_W + 1, WIDE_W, WIDE_W - PHONE_W])
})

test('HW-U-03 문서를 옆에 열면 2000 아래는 채팅 위(문서의 자리까지) — 768 · 1000 · 1280 · 1600', () => {
  for (const w of [768, 1000, 1280, 1600]) assert.equal(homeAt({ viewW: w, docW: docOf(w) }), 'over', `${w}px`)
  assert.equal(homeAt({ viewW: 2000, docW: docOf(2000) }), 'column')
  // over the chat: from 12px to the document's room, never into it
  for (const w of [768, 1000, 1280, 1600]) assert.ok(OVER_X + overWidth({ pageW: w, docW: docOf(w) }) <= w - docOf(w) + 0.001, `${w}px`)
  assert.equal(Math.round(overWidth({ pageW: 1000, docW: docOf(1000) })), 288)
  assert.equal(Math.round(overWidth({ pageW: 768, docW: docOf(768) })), 218)
})

test('HW-U-04 문서가 없으면 채팅 위의 Home 은 옆 칸과 같은 너비(408 = 420 − 12)', () => {
  for (const w of [761, 768, 1000]) assert.equal(overWidth({ pageW: w }), LEFT_W - OVER_X)
})

test('HW-U-05 메신저를 붙여 둔 PC(창 1280, 페이지 868): 휴대폰이 아니고 넓지도 않다 — Home 은 채팅 위', () => {
  assert.equal(homeAt({ viewW: 1280, pageW: 1280 - 412 }), 'over')
  assert.equal(homeBefore({ viewW: 1280, pageW: 1280 - 412 }), null)
  // a phone is the window's width (the docked messenger is not on a phone)
  assert.equal(isPhone(1280), false)
})

test('HW-U-06 경계 — 휴대폰은 창 760 이하, 옆 칸은 페이지 1000 초과(viewport.js 도 같은 함수)', () => {
  assert.deepEqual([isPhone(760), isPhone(761)], [true, false])
  assert.deepEqual([isWide(1000), isWide(1001)], [false, true])
  // the phone's own page: no column at all
  assert.equal(leftColumnPlace({ kind: 'home', pageW: 390, phone: true }), 'none')
})

// (the project · routine lists there: no place before — a slim column beside the chat since change left-list-tablet-width,
// server/test/leftListPlace.test.js)
test('HW-U-07 그 사이 폭의 목록 — 대화 목록은 왼쪽 칸 없음(채팅 위 시트), 프로젝트 · 프로세스 목록은 좁은 기둥(left-list-tablet-width)', () => {
  for (const kind of ['projects', 'routines', 'threads']) {
    for (const w of [768, 1000]) {
      assert.equal(leftColumnPlace({ kind, pageW: w }), kind === 'threads' ? 'none' : 'slim', `${kind} ${w}px`)
      assert.equal(leftColumnPlace({ kind, pageW: w, docW: docOf(w), peek: true }), kind === 'threads' ? 'none' : 'over', `${kind} ${w}px · 문서`)
    }
    // wide: as before (beside, or folded beside a document)
    assert.equal(leftColumnPlace({ kind, pageW: 1280 }), 'column')
    assert.equal(leftColumnPlace({ kind, pageW: 1280, docW: docOf(1280) }), 'folded')
  }
})

test('HW-U-08 처음 열 때 — 휴대폰 홈 탭 · 넓은 화면 옆 칸은 열림, 그 사이(태블릿)는 닫힌 채 단추를 기다림, 대화 목록을 열어 두었으면 닫힘', async () => {
  const { homeAtStart } = await import('../../src/leftColumn.js')
  assert.deepEqual([360, 390, 768, 1000, 1001, 1280, 1600].map((w) => homeAtStart({ viewW: w })), [true, true, false, false, true, true, true])
  assert.deepEqual([390, 1000, 1280].map((w) => homeAtStart({ viewW: w, listOpen: true })), [false, false, false])
})

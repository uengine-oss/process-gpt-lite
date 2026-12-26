// Where the top bar's tab pill lies beside the bar's buttons (src/topBarFit.js — spec openspec/specs/top-tabs 「머리줄의 탭과 단추는 어느 폭에서도
// 겹치지 않는다」, change header-tabs-no-overlap). 2026-12-09: on a tablet held upright (768) or sideways (800) the 「프로세스」 tab lay half under
// the 「메시지」 button and a finger on its middle opened the messenger. The widths below are the ones measured in a browser on the code
// before this change (openspec/specs/top-tabs/e2e/results/hto-measure-before.*: Korean and English, /chat, touch). No browser, no database.
//   cd server && node --test test/topBarFit.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { segBounds, segRoom, segCenter, segPlace, SEG_GAP } from '../../src/topBarFit.js'
import { rowOf, rowFits } from '../../src/appWindow.js'

// measured: the pill's own width (its five tabs and 2px padding each side) and the right group (메시지 · 검색 · 프로필 with 10px between), the
// bar 16px in from each side, Home 48px at 16. The right group since change landscape-search-icon (2026-12-11 — the 「검색」 word pill, 66px in
// Korean and 88px in English, became the round magnifier, 48px): Korean 212, English 243 (measured in a browser,
// openspec/changes/landscape-search-icon/e2e/results/lsi-02-widths.txt)
const LANG = {
  // (「데이터」 79 · 「Data」 72 at the end since 2026-12-27, change process-system-of-record — measured by F-HTO-00, hto-measure-after.json)
  ko: { want: 452, group: 212, tabs: [['채팅', 66], ['프로젝트', 92], ['팀', 52], ['지식', 66], ['프로세스', 92], ['데이터', 79]], msg: 96 },
  // the Korean bar measured before change header-tabs-no-overlap (HTO-U-01 — the 「검색」 word pill then)
  ko_before: { want: 373, group: 230, tabs: [['채팅', 66], ['프로젝트', 92], ['팀', 52], ['지식', 66], ['프로세스', 92]], msg: 96 },
  // (the English tabs since change folders-to-knowledge, 2026-12-10: 「Folders」 became 「Knowledge」, 26px wider — measured in a browser,
  // openspec/changes/folders-to-knowledge/e2e/results/f-knw-05-tab-widths.json)
  en: { want: 549, group: 243, tabs: [['Chat', 73], ['Projects', 96], ['Team', 77], ['Knowledge', 116], ['Processes', 111], ['Data', 72]], msg: 126 },
  // the English tabs measured before change header-tabs-no-overlap (HTO-U-01 — the rule before it, with the tabs of that day)
  en_before: { want: 451, group: 282, tabs: [['Chat', 72], ['Projects', 96], ['Team', 77], ['Folders', 91], ['Processes', 110]], msg: 126 },
}
const HOME = { left: 16, right: 64 }
const groupAt = (W, lang) => ({ left: W - 16 - LANG[lang].group, right: W - 16 })
const msgAt = (W, lang) => ({ left: W - 16 - LANG[lang].group, right: W - 16 - LANG[lang].group + LANG[lang].msg })
const boundsAt = (W, lang, lefts = [HOME]) => segBounds({ bar: { left: 0, right: W }, lefts, right: groupAt(W, lang) })
// the rule before this change: the pill's middle on the chat's middle (the page's, below 1360), whatever is beside it
const before = (W, lang, center = W / 2) => ({ left: center - LANG[lang].want / 2, right: center + LANG[lang].want / 2 })
const after = (W, lang, center = W / 2, lefts) => segPlace({ center, ...boundsAt(W, lang, lefts), want: LANG[lang].want })
const cross = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
// the last tab's box (「데이터」; 「프로세스」 before 2026-12-27) (2px in from its right end, when the pill shows all of it)
const lastTab = (pill, lang) => ({ left: pill.right - 2 - LANG[lang].tabs.at(-1)[1], right: pill.right - 2 })

test('HTO-U-01 고치기 전 규칙 — 가운데에만 두면 한국어는 761~864, 영문은 761~1046 에서 알약이 「메시지」 밑에 든다(측정과 같다)', () => {
  const band = { ko_before: [], en_before: [] }
  for (const lang of ['ko_before', 'en_before']) for (let W = 761; W <= 2400; W++) if (cross(before(W, lang), groupAt(W, lang)) > 0) band[lang].push(W)
  assert.deepEqual([band.ko_before[0], band.ko_before.at(-1), band.ko_before.length], [761, 864, 104])
  assert.deepEqual([band.en_before[0], band.en_before.at(-1), band.en_before.length], [761, 1046, 286])
  // the measured rows: 800 — Korean 「프로세스」 30px under 「메시지」, English 「Processes」 111px (all of its middle)
  // (within a pixel: the browser's widths have fractions — 372.6 for Korean's 373)
  const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1, `${what}: ${a} ≈ ${b}`)
  near(cross(lastTab(before(800, 'ko_before'), 'ko_before'), msgAt(800, 'ko_before')), 30, '800 ko')
  near(cross(lastTab(before(800, 'en_before'), 'en_before'), msgAt(800, 'en_before')), 111, '800 en')
  near(cross(lastTab(before(768, 'ko_before'), 'ko_before'), msgAt(768, 'ko_before')), 46, '768 ko')
})

test('HTO-U-02 고친 규칙 — 761~2400 의 모든 폭 × 한 · 영: 알약은 Home 과 오른쪽 묶음 사이(8px 띄움)에만 있고, 다 들어가면 줄지 않는다', () => {
  const scrolls = { ko: [], en: [] }
  for (const lang of ['ko', 'en']) {
    for (let W = 761; W <= 2400; W++) {
      const { from, to } = boundsAt(W, lang)
      const p = after(W, lang)
      assert.ok(p.left >= from - 1e-9 && p.right <= to + 1e-9, `${lang} ${W}: [${p.left}, ${p.right}] ⊂ [${from}, ${to}]`)
      assert.equal(cross(p, HOME), 0, `${lang} ${W}: Home`)
      assert.equal(cross(p, groupAt(W, lang)), 0, `${lang} ${W}: 메시지 · 검색 · 프로필`)
      if (p.scroll) scrolls[lang].push(W)
      else assert.equal(p.w, LANG[lang].want, `${lang} ${W}: 다 보임`)
    }
  }
  // Korean slides at most (never scrolls from 761 up); English scrolls only where its tabs are wider than the room: 761~887 (761~815 before 「Data」; 761~854 with the
  // 「Search」 word pill, before change landscape-search-icon; 761~828 with 「Folders」 — 「Knowledge」 is 26px wider, change folders-to-knowledge)
  assert.deepEqual(scrolls.ko, [])
  assert.deepEqual([scrolls.en[0], scrolls.en.at(-1), scrolls.en.length], [761, 887, 127])
})

test('HTO-U-03 사용자 상황(한국어 768 세로 · 800 가로) — 알약이 왼쪽으로 비켜 다 보이고, 마지막 탭은 「메시지」 앞에서 끝난다', () => {
  for (const W of [768, 800]) {
    const p = after(W, 'ko')
    assert.equal(p.scroll, false)
    assert.equal(p.w, 452)
    // slid left by what it overlapped plus the gap: its right end 8px before 「메시지」
    assert.equal(p.right, msgAt(W, 'ko').left - SEG_GAP)
    assert.ok(p.left < before(W, 'ko').left, `${W}: 왼쪽으로`)
    assert.ok(p.left > HOME.right + SEG_GAP, `${W}: Home 과 떨어짐`)
    assert.equal(cross(lastTab(p, 'ko'), msgAt(W, 'ko')), 0)
  }
  // English 768: the room (429) is narrower than the tabs (549): the room's width, scrolling, 「Processes」 cut but shown (「Data」 is past the edge)
  const e = after(768, 'en')
  assert.equal(e.scroll, true)
  assert.equal(e.w, boundsAt(768, 'en').to - boundsAt(768, 'en').from)
  assert.equal(e.left, HOME.right + SEG_GAP)
  const firstFour = 2 + LANG.en.tabs.slice(0, 4).reduce((a, [, w]) => a + w, 0)
  assert.ok(e.w - firstFour > 8 && e.w - firstFour < LANG.en.tabs[4][1], `Processes 가 ${e.w - firstFour}px 보임`)
})

test('HTO-U-04 회귀 — 가운데에 8px 띄우고 들어가는 곳은 그대로(한국어 924~2400, 영문 1083~2400 — 「데이터」가 생기기 전에는 845 · 1011, 넓은 화면의 왼쪽 칸 옆 가운데), 맞닿는 곳은 8px 까지만 비킨다', () => {
  for (const lang of ['ko', 'en']) {
    for (let W = lang === 'ko' ? 924 : 1083; W <= 2400; W++) {
      const p = after(W, lang)
      const b = before(W, lang)
      assert.ok(Math.abs(p.left - b.left) < 1e-9 && Math.abs(p.right - b.right) < 1e-9 && !p.scroll, `${lang} ${W}`)
    }
    // where it does not cross 「메시지」 but touches it (ko 908~923, en 1067~1082): it moves left only to keep the 8px
    for (let W = lang === 'ko' ? 908 : 1067; W < (lang === 'ko' ? 924 : 1083); W++) {
      const shift = before(W, lang).left - after(W, lang).left
      assert.ok(shift > 0 && shift <= SEG_GAP, `${lang} ${W}: ${shift}px`)
    }
  }
  // 1440 with Home's column (420px) beside the chat: the pill over the chat's middle (MainView chatCenter), as before
  const c = 420 + (1440 - 420) / 2
  assert.deepEqual(after(1440, 'ko', c), { left: c - 226, right: c + 226, w: 452, scroll: false })
})

test('HTO-U-05 접힌 목록 단추(「≡ 프로젝트」, 72px 에서 시작)도 왼쪽 단추 — 알약은 그 오른쪽 8px 부터', () => {
  const fold = { left: 72, right: 72 + 121 }
  for (const [W, lang] of [[768, 'ko'], [800, 'en'], [1000, 'en']]) {
    const { from } = boundsAt(W, lang, [HOME, fold])
    assert.equal(from, fold.right + SEG_GAP)
    const p = after(W, lang, W / 2, [HOME, fold])
    assert.equal(cross(p, fold), 0, `${lang} ${W}`)
    assert.equal(cross(p, groupAt(W, lang)), 0, `${lang} ${W}`)
  }
  // a button not shown (no width — the list beside the chat again) is passed over
  assert.equal(boundsAt(800, 'ko', [HOME, { left: 72, right: 72 }]).from, HOME.right + SEG_GAP)
})

test('HTO-U-06 경계 — 오른쪽 묶음이 없으면 막대 끝까지, 방과 같은 폭은 밀리지 않음, 방이 없으면 폭 0', () => {
  assert.deepEqual(segBounds({ bar: { left: 100, right: 900 }, lefts: [{ left: 116, right: 164 }], right: null }), { from: 72, to: 792 })
  assert.deepEqual(segRoom({ from: 72, to: 445, want: 373 }), { from: 72, to: 445, w: 373, scroll: false })
  assert.equal(segRoom({ from: 72, to: 444.6, want: 373 }).scroll, false, '반 픽셀은 반올림 차이')
  assert.equal(segRoom({ from: 72, to: 444, want: 373 }).scroll, true)
  assert.deepEqual(segRoom({ from: 300, to: 200, want: 373 }), { from: 300, to: 200, w: 0, scroll: true })
  // the middle: wanted where it fits, else the nearest it can be
  assert.equal(segCenter({ center: 400, from: 72, to: 700, w: 300 }), 400)
  assert.equal(segCenter({ center: 600, from: 72, to: 700, w: 300 }), 550)
  assert.equal(segCenter({ center: 100, from: 72, to: 700, w: 300 }), 222)
})

test('HTO-U-07 설치한 앱의 제목 줄 판단(rowOf) — 밀리는 알약은 제 폭 전부로 재서, 단추 사이에 다 들어가지 않으면 전처럼 줄을 내린다', () => {
  const el = (box, more = {}) => ({ getBoundingClientRect: () => ({ ...box, width: box.right - box.left }), ...more })
  const doc = (seg) => ({ querySelector: () => ({ classList: { contains: () => false }, querySelector: (s) => (s === '.seg' ? seg : s === '.right' ? el({ left: 548, right: 784 }) : el({ left: 16, right: 64 })) }) })
  // a pill that fits: as laid out
  const whole = rowOf(doc(el({ left: 141, right: 514 }, { scrollWidth: 373, clientWidth: 373 })))
  assert.deepEqual(whole.seg, [141, 514])
  // a pill that scrolls (its tabs 451 wide in a room of 390): its natural right end
  const sliding = rowOf(doc(el({ left: 72, right: 462 }, { scrollWidth: 451, clientWidth: 390 })))
  assert.deepEqual(sliding.seg, [72, 523])
  const mac = { left: 86, right: 0 }
  assert.equal(rowFits({ ...sliding }, mac, 800), false, '다 들어가지 않음 → 줄을 내림')
})

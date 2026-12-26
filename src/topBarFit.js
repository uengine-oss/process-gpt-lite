// The top bar's tab pill (components/TopBar.vue — 채팅 · 프로젝트 · 팀 · 지식 · 프로세스 · 데이터) and the bar's buttons on its row: Home (and a folded
// list's 「≡ 프로젝트」, views/MainView.vue .lbtn) at the left, 메시지 · 검색 · 프로필 at the right. The pill sat over the chat's middle and knew
// nothing of the buttons: on a tablet held upright (768) or sideways (800) 「프로세스」 lay half under 「메시지」, whose button is drawn over
// the pill, so a finger on the tab's middle opened the messenger (2026-12-09 — F-LLT-03 had to press the tab's left end; spec
// openspec/specs/top-tabs 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」, change header-tabs-no-overlap). In English the labels run longer
// (「Processes」 under 「Messages」 up to 1040px).
// The rule, with no screen in it (TopBar measures the boxes, its CSS places the pill — .seg.fit):
//   1. over the chat's middle (--chat-center) where it fits between the buttons — as before;
//   2. else as near that middle as the room between the buttons lets it (it slides sideways, its tabs whole);
//   3. else — its tabs wider than the room — the room's width, and it scrolls sideways like the phone's pill (2026-11-18 rule: a full pill
//      nav scrolls, the last tab cut to say "slide", never squeezed labels).
// A phone's bar (≤ 760, src/viewport.js narrow) keeps its own CSS place (72px in from each side), which is this rule with its two round
// buttons. Measured (design.md): Korean needs at most step 2 from 761px up; English needs step 3 from 761 to 887px (815px before 「데이터」 was added at the end, change process-system-of-record; 854px while the bar's search
// was a 「Search」 word pill — a round magnifier since change landscape-search-icon; 828px before 「Folders」 became 「Knowledge」, change folders-to-knowledge).

/** the air between the pill and a button beside it (Home → 「≡ 프로젝트」 is 8px too; src/appWindow.js rowFits uses the same) */
export const SEG_GAP = 8
const EPS = 0.5

/**
 * The room for the pill on the bar's row, in the bar's own coordinates (its left edge 0).
 * bar: the bar's box {left, right}; lefts: the boxes of the buttons left of the pill ({left, right}; one not shown — no width — is passed
 * over); right: the box of the group right of it (메시지 · 검색 · 프로필), null where there is none
 * → {from, to}: where the pill may start and where it must end
 */
export function segBounds({ bar, lefts = [], right = null, gap = SEG_GAP } = {}) {
  const L = Number(bar?.left) || 0
  const R = Number(bar?.right) || 0
  const ends = lefts.filter((b) => b && b.right - b.left > 0).map((b) => b.right - L)
  const from = (ends.length ? Math.max(...ends) : 0) + gap
  const to = (right && right.right - right.left > 0 ? right.left : R) - L - gap
  return { from, to }
}

/**
 * from · to: the room (segBounds); want: the pill's own width — its tabs side by side and its padding
 * → {from, to, w: the pill's width, scroll: its tabs do not all fit the room — it is the room's width and scrolls sideways}
 */
export function segRoom({ from, to, want }) {
  const room = Math.max(0, Number(to) - Number(from))
  const w = Math.min(Math.max(0, Number(want) || 0), room)
  return { from, to, w, scroll: Number(want) > room + EPS }
}

/**
 * Where the pill's middle goes: the wanted middle (the chat's), kept inside the room — what TopBar's CSS does with clamp(). (CSS clamp
 * lets its least value win when it is above the greatest; segRoom never makes w wider than the room, so here they never cross.)
 */
export function segCenter({ center, from, to, w }) {
  const lo = from + w / 2
  const hi = to - w / 2
  return Math.max(lo, Math.min(Number(center), hi))
}

/** the pill's box on the bar's row for a wanted middle → {left, right, w, scroll} (the unit tests' view of steps 1–3) */
export function segPlace({ center, from, to, want }) {
  const r = segRoom({ from, to, want })
  const c = segCenter({ center, from, to, w: r.w })
  return { left: c - r.w / 2, right: c + r.w / 2, w: r.w, scroll: r.scroll }
}

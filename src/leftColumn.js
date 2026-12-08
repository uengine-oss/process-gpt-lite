// The left column (Home's dock, the chat's thread list, the project and routine lists) beside a document open beside the page
// (2026-11-24 사용자, a ~2000px window: 「프로젝트에서 산출물을 열어보면 이렇게 목록과 대화내용이 겹쳐진다.」 — spec
// openspec/specs/chat-artifacts 「문서가 페이지 옆에 열려 있어도 왼쪽 칸 · 채팅 · 문서는 겹치지 않는다」). The document panel
// (components/OfficeSheet.vue) takes the page's right part; the chat recentred in what was left of it from the window's left edge,
// on top of a list still there. The rule, with no screen in it (views/MainView.vue carries it out):
//   column — the column (420px) beside the chat: there is no document, or the page holds the column, the chat (512px with 40px of
//            air each side — src/artifactScope.js CHAT_MIN) and the document side by side
//   folded — a document is open and they do not fit: the list is put away and the chat has the whole room left of the document; a
//            button in the top bar beside Home (≡ 프로젝트 · 루틴 · 대화) brings it back. No rail takes the chat's width: at 1280px the
//            chat beside a document has 384px, beside a docked messenger less
//   over   — that button pressed (or the thread list asked for meanwhile), and Home whenever it is open there (its own round button
//            is its toggle): the column over the chat on a panel of its own, from the left edge to the document's room, until a row is
//            picked, Esc, or a click elsewhere
//   none   — no column wanted here (a phone: Home and the lists are pages of their own, components/*List.vue `mobile`)
// Between a phone (a window at most PHONE_W wide — src/viewport.js narrow) and a page wide enough for the column (over WIDE_W —
// viewport.js wideLayout) — a tablet held either way (768 · 1000), a PC with the team messenger docked beside the page — Home lies over
// the chat when its round button is on (2026-12-08 사용자, a tablet held sideways, about 1000px: 「이 사이즈에서는 홈 버튼의 콘텐츠가
// 안나온다.」 — there was no rule for that band: the button turned on and nothing came, spec openspec/specs/home-dock). The project and
// routine lists there (2026-12-08 사용자, the same tablet: 「와이드 모드 태블릿 모드 사이즈에서 … 왼쪽에 프로젝트 목록이 아예 나오지 않는
// 문제가 있어요」 — the same gap: none, nothing drew them; spec openspec/specs/left-list-width):
//   slim   — a slimmer column (SLIM_W) beside the chat, the chat right of it, where the page holds both (the chat at least SLIM_CHAT_MIN)
//   folded — less room (a document beside the page, a docked messenger): the same button in the top bar as beside a document, and over
//            the chat when it is pressed
// The thread list keeps its sheet over the chat there (MainView threadSheet).
import { CHAT_MIN } from './artifactScope.js'

// a window at most this wide is a phone's; a page wider than this holds the column beside the chat
export const PHONE_W = 760
export const WIDE_W = 1000
export const isPhone = (viewW) => Number(viewW) <= PHONE_W
export const isWide = (pageW) => Number(pageW) > WIDE_W

export const LEFT_W = 420
// Between a phone and a wide page: the project · routine list's slimmer column, and the least the chat keeps beside it (its 512px column
// shrinks to the room less 16px each side — ChatColumn .inner — as on a phone, whose chat is 358px)
export const SLIM_W = 300
export const SLIM_CHAT_MIN = 440
// the lists that take the slim column (Home lies over the chat there, the thread list is a sheet over it)
const SLIM_KINDS = new Set(['projects', 'routines'])
export const fitsSlim = ({ pageW, docW = 0 }) => Number(pageW) - Number(docW) - SLIM_W >= SLIM_CHAT_MIN
// the column laid over the chat: this far from the page's left edge
export const OVER_X = 12
// the top bar's button for a folded list: its name (aria) and its short label
export const LEFT_LABEL = { home: 'Home', threads: '대화 목록', projects: '프로젝트 목록', routines: '프로세스 목록' }
export const LEFT_SHORT = { home: 'Home', threads: '대화', projects: '프로젝트', routines: '프로세스' }

// docW: the document panel's width while it is open beside the page (0: none)
export const fitsBeside = ({ pageW, docW = 0 }) => !docW || Number(pageW) - Number(docW) - LEFT_W >= CHAT_MIN

// kind: 'home' | 'threads' | 'projects' | 'routines' (null: none wanted); peek: the folded list's button is pressed; phone: the window is
// a phone's (Home a tab, the lists pages of their own — not this column's)
export function leftColumnPlace({ kind = null, pageW = 0, docW = 0, peek = false, phone = false } = {}) {
  if (!kind || phone) return 'none'
  const wide = isWide(pageW)
  if (wide && fitsBeside({ pageW, docW })) return 'column'
  // Home, wherever it is not beside the chat: over it (its round button, Esc or a press elsewhere puts it away)
  if (kind === 'home') return 'over'
  if (!wide) {
    // the project · routine list between a phone and a wide page: the slim column where it and the chat fit, else folded like beside a
    // document (before, none: 2026-12-08 「왼쪽에 프로젝트 목록이 아예 나오지 않는」); the thread list: its sheet (MainView threadSheet)
    if (!SLIM_KINDS.has(kind)) return 'none'
    if (fitsSlim({ pageW, docW })) return 'slim'
  }
  return peek ? 'over' : 'folded'
}

// Home open when the app starts (src/stores/app.js dockOpen): a phone's Home tab and a wide page's column, as before — unless the chat's
// thread list was left open (the two share the place). Between them Home would lie over the chat: a panel that comes when its round button
// is pressed (or a notice opens Home), not on its own over the chat a tablet opened. listOpen: the thread list left open in this browser
export const homeAtStart = ({ viewW, pageW = viewW, listOpen = false } = {}) => !listOpen && (isPhone(viewW) || isWide(pageW))

// how far from the page's left edge the chat column starts
export const leftEdge = (place) => (place === 'column' ? LEFT_W : place === 'slim' ? SLIM_W : 0)

// the column over the chat: from OVER_X to where the document panel's room starts (the panel keeps 16px inside it), at most the
// column's own width less the margin
export const overWidth = ({ pageW, docW = 0 }) => Math.max(0, Math.min(LEFT_W - OVER_X, Number(pageW) - Number(docW) - OVER_X))

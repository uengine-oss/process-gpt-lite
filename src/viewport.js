// Phone-width layout (hark's mobile app): one column, 홈 / 채팅 / 프로젝트 as tabs.
import { ref, computed } from 'vue'
// the two widths (a phone's window, a page wide enough for a left column beside the chat) and what lies between: src/leftColumn.js
import { isPhone, isWide } from './leftColumn.js'

const check = () => isPhone(window.innerWidth)
export const narrow = ref(check())
// the window's width, and what a docked messenger takes from the page beside it (components/team/Messenger.vue, src/messengerDock.js)
export const viewW = ref(window.innerWidth)
export const pageInset = ref(0)
export const pageW = computed(() => viewW.value - pageInset.value)
// a window too short for a desktop layout's fixed panes — a phone turned sideways (wider than the phone layout, about 400 high): on a touch
// screen the process map's BPMN tab lays out as on the phone there (OntoBpmnTab.vue — the same 560px as ProcessMapView.vue's short-window rule)
const shortMq = window.matchMedia?.('(max-height: 560px)')
export const shortWindow = ref(!!shortMq?.matches)
// a finger rather than a mouse (a phone, a tablet): while the person types there, the composer folds what stands over its box (Composer.vue)
const coarseMq = window.matchMedia?.('(pointer: coarse)')
export const coarse = ref(!!coarseMq?.matches)
const readMq = () => { shortWindow.value = !!shortMq?.matches; coarse.value = !!coarseMq?.matches }
// a change without a resize (a mouse plugged into a tablet)
for (const mq of [shortMq, coarseMq]) { if (mq?.addEventListener) mq.addEventListener('change', readMq); else mq?.addListener?.(readMq) }
// The on-screen keyboard is up (PR #119 review): what is visible is well below the tallest seen at this width. Android Chrome shrinks
// only the visual viewport, the Android app's WebView and iOS the window as well — either way the visible height drops; a hardware
// keyboard drops nothing. Put away with Back or Gboard's ⌄ the box keeps its focus and no blur comes: the height coming back is the sign.
// (× scale: pinching to zoom shrinks the visual viewport's CSS height too; a new width — turned, resized — is a new baseline)
const KB_MIN = 120
const vv = window.visualViewport
const seenH = () => Math.round(vv ? vv.height * (vv.scale || 1) : window.innerHeight)
// the page's own width, not the visual viewport's (iOS zooms the page when a small field gets focus — that is not a new width)
const seenW = () => document.documentElement.clientWidth || window.innerWidth
// with nothing editable focused no keyboard is up: whatever is visible then is the baseline (split screen, leaving fullscreen,
// a turn while typing — every height change without a keyboard resets it instead of reading as one)
const editing = () => {
  const a = document.activeElement
  return !!a && (a.isContentEditable || /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName))
}
let tallW = seenW()
let tallH = seenH()
export const keyboardUp = ref(false)
// the bottom of what is visible, in the page's CSS pixels: the visual viewport's (a phone's keyboard up makes it shorter, Android Chrome
// without making the window shorter) — the search box's results end there (components/SearchOverlay.vue, spec chat-search)
const seenBottom = () => Math.round(vv ? vv.offsetTop + vv.height : window.innerHeight)
export const visibleBottom = ref(seenBottom())
// The window's height, and what of it is visible — the visual viewport's top in the page and its height (an on-screen keyboard that shrinks
// only the visual viewport — Android Chrome —, a pinch, the page panned under the keyboard): the open pile's box fits itself to them
// (components/ArtifactStack.vue, src/artifactScope.js boxFit — change artifact-popup-taller), and the pile's fan to the window's height.
// Set here, from the listeners this file has anyway; a new object only when a number changed (watchers run on a real change).
export const viewH = ref(window.innerHeight)
const seenNow = () => ({ top: Math.max(0, Math.round(vv?.offsetTop || 0)), height: Math.round(vv ? vv.height : window.innerHeight) })
export const seen = ref(seenNow())
function readSeen() {
  const s = seenNow()
  if (s.top !== seen.value.top || s.height !== seen.value.height) seen.value = s
}
function onViewport() {
  const w = seenW(), h = seenH()
  if (w !== tallW || !editing()) { tallW = w; tallH = h } else tallH = Math.max(tallH, h)
  keyboardUp.value = tallH - h > Math.max(KB_MIN, tallH * 0.18)
  visibleBottom.value = seenBottom()
  readSeen()
}
vv?.addEventListener('resize', onViewport)
// (the visual viewport moved, not resized: iOS scrolls it to keep a focused box in sight; or panned over a keyboard, after a pinch)
vv?.addEventListener('scroll', () => { visibleBottom.value = seenBottom(); readSeen() })
// one handler for a window's resize, so nothing renders between its parts (Vue renders between two listeners of one event): the keyboard
// first — the BPMN tab keeps its layout while it is up — then the width and the height together. A turn (portrait → landscape) sets narrow
// and shortWindow at once; a media query's change event came after the resize, and the render in between laid the BPMN tab out as on a
// desktop for a moment (review of M-1201-09). It also covers Safari < 14, whose MediaQueryList has no addEventListener.
window.addEventListener('resize', () => { onViewport(); narrow.value = check(); viewW.value = window.innerWidth; viewH.value = window.innerHeight; readMq() })
document.addEventListener('focusout', () => setTimeout(onViewport, 0))
// a page wide enough for a left column beside the chat (Home's dock, the project · routine · thread lists); narrower, a list is a page
// of its own over the chat, and Home a panel over the chat (between a phone and this — a tablet: src/leftColumn.js)
export const wideLayout = computed(() => isWide(pageW.value))

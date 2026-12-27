<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, inject } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Icon from './Icon.vue'
import TeamLayer from './team/TeamLayer.vue'
import PersonAvatar from './PersonAvatar.vue'
import SearchButton from './SearchButton.vue'
import { useTeam } from '../stores/team.js'
import { useApp } from '../stores/app.js'
import { narrow, wideLayout } from '../viewport.js'
import { chatTaps } from '../chatTabTaps.js'
import { segBounds, segRoom } from '../topBarFit.js'
// 상시 상황인식 on in the Android app: a dot on the avatar (green — listening, amber — models · waiting, grey — resting)
import { awareness, stateOf } from '../awarenessStatus.js'

const app = useApp()
const team = useTeam()
const router = useRouter()
const route = useRoute()
// MainView's: back where the instance was opened from (history), else the routine list
const closeInstance = inject('closeInstance', null)
const close = () => (closeInstance ? closeInstance() : router.push('/routines'))

// On a phone Home is a tab of its own (hark's 홈 / 채팅 / 프로젝트); wider, the round button toggles it — the dock beside the chat on a
// wide page, over the chat where there is no room beside it (a tablet, a document beside the page: src/leftColumn.js).
// 「프로세스」 (id routine — the company's process map, /process-map, and its process instances, /routines) is a tab of its own, apart
// from 프로젝트; the classic 개선 분석 (/improve) opens from it, so it lights 「프로세스」 too. The order is 채팅 · 프로젝트 · 팀 · 폴더 ·
// 프로세스 (2026-11-28: 「루틴은 "프로세스" 로 바꾸고 맨 뒤 메뉴로 옮겨... 메뉴 순서는 채팅-프로젝트-팀-폴더-프로세스」), a phone's 홈 first,
// and 「데이터」 (the company's data, /data) at the very end (2026-12-27 PO 「데이터라는 메뉴 … 일단 맨 끝에 둔다」). The server says who can
// open that page (GET /me features.companyData): only its no hides the tab, so it does not come and go while /me is on its way
const hasData = computed(() => app.me?.features?.companyData !== false)
const tab = computed(() => (route.path.startsWith('/team-activity') ? 'team' : route.path.startsWith('/folders') ? 'folders'
  : app.mode === 'routine' || route.path.startsWith('/routines') || route.path.startsWith('/improve') || route.path.startsWith('/process-map') || route.path.startsWith('/boards') || route.path.startsWith('/data') || route.path.startsWith('/packages') ? (hasData.value && route.path.startsWith('/data') ? 'data' : 'routine')
  : app.mode === 'project' ? 'project' : narrow.value && app.dockOpen ? 'home' : 'chat'))
const tabs = computed(() => [...(narrow.value ? [{ id: 'home', label: '홈' }] : []), { id: 'chat', label: '채팅' }, { id: 'project', label: '프로젝트' }, { id: 'team', label: '팀' }, { id: 'folders', label: '지식' }, { id: 'routine', label: '프로세스' }, ...(hasData.value ? [{ id: 'data', label: '데이터' }] : [])])
function go(id) {
  if (id === 'project') return router.push('/projects')
  // 「프로세스」 opens the process boards (change process-board-first-workitem-view, PO 12-25 녹화 0:10 「프로세스 탭을 누르면 기본이 보드가 나오게」):
  // the hub of the company's processes, the last to move first. The company's process map and the routine list (Lite's cases and the classic
  // ones) are links on it.
  if (id === 'routine') return router.push('/boards')
  if (id === 'data') return router.push('/data')
  if (id === 'folders') return router.push('/folders')
  if (id === 'team') return router.push('/team-activity')
  if (narrow.value) app.dockOpen = id === 'home'
  router.push('/chat')
}
// 「채팅」 twice opens the chat's thread list (components/ThreadList.vue) and twice again closes it. One click stays what it was — at
// once, never waiting for a second — and the second click of the two does not repeat it (src/threadList.js createTaps). On a phone
// the list is a sheet over the chat, so 「채팅」 once shows the chat (puts the sheet away).
const chatTab = {
  single() {
    const was = app.threadListShown
    if (was && !wideLayout.value) app.setThreadList(false)
    go('chat')
    return was
  },
  double(was) {
    // what was on screen before the first click (it may have put a sheet away already)
    app.setThreadList(!(was ?? app.threadListShown))
  },
}
function tabClick(t, e) {
  if (t.id === 'chat') chatTaps.click(e, chatTab)
  else go(t.id)
}
function tabDblclick(t, e) {
  if (t.id === 'chat') chatTaps.dblclick(e, chatTab)
}

const bar = ref(null)
const seg = ref(null)
const right = ref(null)
const thumb = ref({})
// Wider than a phone the pill keeps clear of the bar's buttons (src/topBarFit.js — 2026-12-09: on a tablet 768 · 800 「프로세스」 lay half
// under 「메시지」, whose button took the finger): the room between Home (and a folded list's 「≡ 프로젝트」 — MainView's, provided as
// topBarAside) and 메시지 · 검색 · 프로필 is measured here, the pill's own width too; the CSS (.seg.fit) puts its middle on the chat's
// middle, kept inside that room, and when its tabs are wider than the room it is the room's width and scrolls like the phone's.
// fit: {from, to, w, scroll} in the bar's coordinates — null on a phone (its pill has its own place, 72px in from each side)
const aside = inject('topBarAside', null)
const fit = ref(null)
function measure() {
  const h = bar.value
  const n = seg.value
  const hb = h?.getBoundingClientRect()
  if (!n || narrow.value || !(hb?.width > 0)) { fit.value = null; return }
  const box = (el) => el?.getBoundingClientRect?.() || null
  const { from, to } = segBounds({ bar: hb, lefts: [box(h.querySelector(':scope > .home')), box(aside?.value)], right: box(right.value) })
  const cs = getComputedStyle(n)
  const want = [...n.querySelectorAll(':scope > button')].reduce((a, b) => a + b.getBoundingClientRect().width, 0) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
  const f = segRoom({ from, to, want })
  const was = fit.value
  if (!was || ['from', 'to', 'w', 'scroll'].some((k) => Math.abs((was[k] ?? 0) - (f[k] ?? 0)) > 0.25)) fit.value = f
}
// the pill slides sideways: always on a phone, wider only when its tabs do not fit the room
const slides = computed(() => narrow.value || !!fit.value?.scroll)
const fitStyle = computed(() => (fit.value ? { '--seg-from': `${fit.value.from}px`, '--seg-to': `${fit.value.to}px`, '--seg-w': `${fit.value.w}px` } : null))
// a sliding pill (2026-11-18 design rule: a full pill nav scrolls, the last tab half shown, rather than squeezing the labels): the side
// with more is faded, and the chosen tab is brought to the middle
const more = ref({ left: false, right: false })
function edges() {
  const el = seg.value
  if (!el) return
  more.value = { left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }
}
async function place() {
  await nextTick()
  const el = seg.value?.querySelector(`[data-tab="${tab.value}"]`)
  if (el) thumb.value = { left: `${el.offsetLeft}px`, width: `${el.offsetWidth}px` }
  if (el && slides.value && seg.value) seg.value.scrollTo({ left: Math.max(0, el.offsetLeft - (seg.value.clientWidth - el.offsetWidth) / 2), behavior: 'smooth' })
  edges()
}
// what the room and the pill's width hang on: the bar (the window's width, the installed app's title-bar buttons — its padding), the
// right group (its words: the screen's language), Home, a folded list's button coming and going, and each tab (its words, the fonts)
let ro = null
function watchSizes() {
  ro?.disconnect()
  if (typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => measure())
  for (const el of [bar.value, right.value, bar.value?.querySelector(':scope > .home'), aside?.value, ...(seg.value?.querySelectorAll(':scope > button') || [])]) if (el) ro.observe(el)
}
onMounted(() => { measure(); watchSizes(); place() })
onBeforeUnmount(() => ro?.disconnect())
watch([tab, narrow, hasData], place)
watch(() => fit.value?.scroll, place)
// a phone's bar and a wider one have different tabs (홈) and buttons; a folded list's button comes and goes
watch([narrow, hasData, () => aside?.value], async () => { await nextTick(); measure(); watchSizes() })
</script>

<template>
  <header ref="bar" class="top" :class="{ narrow }" data-keep-clear>
    <!-- phone: inside a project (a routine) the left button is hark's ≡ back to the project (routine) list -->
    <button v-if="narrow && app.mode === 'project' && route.params.id" class="home press" aria-label="프로젝트 목록" @click="router.push('/projects')">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h11M4 17h7" /></svg>
    </button>
    <!-- a routine (one instance) opened from Home, a chat card or the list: ‹ closes it, back to where it was
         opened (2026-11-21: with 홈 scrolled out of the pill there was no way back but guessing a tab) -->
    <button v-else-if="narrow && app.mode === 'routine' && route.params.instId" class="home press" aria-label="닫기" data-test="instance-close" @click="close">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
    <!-- the search: the same round magnifier at every width (components/SearchButton.vue) — here at the left on a phone, between
         「메시지」 and the profile wider (change landscape-search-icon) -->
    <SearchButton v-else-if="narrow" class="home" />
    <button v-else class="home press" :class="{ on: app.dockOpen && app.mode === 'chat' }" :aria-label="app.dockOpen ? 'Home 접기' : 'Home 펼치기'"
      @click="app.mode === 'chat' ? (app.dockOpen = !app.dockOpen) : router.push('/chat')">
      <Icon name="home" :size="22" />
    </button>

    <nav ref="seg" class="seg glass-thin" :class="{ fit: !!fit, scroll: !!fit?.scroll, 'more-l': slides && more.left, 'more-r': slides && more.right }" :style="fitStyle" @scroll.passive="edges">
      <span class="thumb" :style="thumb" />
      <button v-for="t in tabs" :key="t.id" :data-tab="t.id" :class="{ on: tab === t.id }" :title="t.id === 'chat' ? '두 번 누르면 대화 목록' : undefined"
        :aria-expanded="t.id === 'chat' ? app.threadListShown : undefined" @click="tabClick(t, $event)" @dblclick="tabDblclick(t, $event)">{{ t.label }}<i v-if="t.id === 'home' && team.unread.total" class="tdot" /></button>
    </nav>

    <div ref="right" class="right">
      <!-- team messenger: unread badge, inbox, shares (components/team) -->
      <TeamLayer :narrow="narrow" :button="!narrow" />
      <SearchButton v-if="!narrow" />
      <!-- my picture (users.profile, the one Process GPT shows too), else my initial -->
      <button class="avatar press" aria-label="설정" data-test="topbar-avatar" @click="router.push(route.path.startsWith('/settings') ? '/chat' : '/settings')"><PersonAvatar :id="app.me?.user?.id" :name="app.me?.user?.name" :picture="app.me?.user?.picture ?? null" size="fill" /><span v-if="awareness.app && awareness.on" class="aw-dot" :class="stateOf(awareness).tone" data-test="topbar-awareness" :title="`상시 상황인식 · ${stateOf(awareness).label}`" /></button>
    </div>
  </header>
</template>

<style scoped>
.top { position: absolute; z-index: 20; top: 0; left: 0; right: 0; height: 68px; display: flex; align-items: center; padding: 0 16px; pointer-events: none; }
.top > * { pointer-events: auto; }
.home { width: 48px; height: 48px; border-radius: 9999px; display: grid; place-items: center; color: var(--text-primary);
  background: var(--button-bg); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); transition: background-color .25s, color .25s, scale .12s ease-out; }
.home.on { background: #1d1d1f; color: #f5f5f7; }
:root[data-theme="dark"] .home.on { background: #f5f5f7; color: #1d1d1f; }
.seg { position: absolute; left: calc(var(--chat-center, 50%)); translate: -50% 0; top: 10px; display: flex; padding: 2px; border-radius: 9999px; }
.seg button { position: relative; z-index: 1; height: 44px; padding: 0 20px; border-radius: 9999px; font-size: 15px; font-weight: 500;
  color: var(--text-secondary); transition: color .3s; white-space: nowrap; }
/* phone: the pill sits between the two round buttons (16px edge + 48px button + 8px gap each side) and,
   when its tabs do not fit, scrolls sideways — tabs keep their size, the side with more is faded so the
   cut tab says "slide" (pill navigation on a phone, 2026-11-18; not squeezed labels) */
.narrow .seg { left: 72px; right: 72px; translate: none; overflow-x: auto; overflow-y: hidden; scrollbar-width: none;
  overscroll-behavior-x: contain; scroll-snap-type: x proximity; -webkit-overflow-scrolling: touch; }
.narrow .seg::-webkit-scrollbar { display: none; }
.narrow .seg button { flex: none; padding: 0 16px; scroll-snap-align: center; }
/* wider than a phone: the pill between the bar's buttons (src/topBarFit.js, measured in the script — --seg-from · --seg-to: the room,
   --seg-w: the pill's width): its middle on the chat's middle where it fits there, else as near it as the room lets it; tabs wider than
   the room (English 761~828px) — the room's width, scrolling sideways like the phone's, the labels at their size */
.seg.fit { left: clamp(calc(var(--seg-from) + var(--seg-w) / 2), var(--chat-center, 50%), calc(var(--seg-to) - var(--seg-w) / 2)); width: max-content; }
.seg.fit.scroll { width: var(--seg-w); overflow-x: auto; overflow-y: hidden; scrollbar-width: none; overscroll-behavior-x: contain;
  scroll-snap-type: x proximity; -webkit-overflow-scrolling: touch; }
.seg.fit.scroll::-webkit-scrollbar { display: none; }
.seg.fit.scroll button { flex: none; scroll-snap-align: center; }
.seg.more-r { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent); }
.seg.more-l { -webkit-mask-image: linear-gradient(to left, #000 calc(100% - 30px), transparent); mask-image: linear-gradient(to left, #000 calc(100% - 30px), transparent); }
.seg.more-l.more-r { -webkit-mask-image: linear-gradient(to right, transparent, #000 30px, #000 calc(100% - 30px), transparent); mask-image: linear-gradient(to right, transparent, #000 30px, #000 calc(100% - 30px), transparent); }
.seg button.on { color: var(--text-primary-on); }
.tdot { position: absolute; top: 8px; right: 7px; width: 8px; height: 8px; border-radius: 4px; background: #e5484d; }
.thumb { position: absolute; top: 2px; bottom: 2px; border-radius: 9999px; background: var(--ink); transition: left .45s var(--spring), width .45s var(--spring); }
.right { margin-left: auto; display: flex; gap: 10px; align-items: center; }
.avatar { width: 48px; height: 48px; border-radius: 9999px; font-size: 18px; display: grid; }
.avatar { position: relative; }
.aw-dot { position: absolute; right: 1px; bottom: 1px; width: 13px; height: 13px; border-radius: 7px; background: #8e8e93; box-shadow: 0 0 0 2.5px rgba(255 255 255 / .9); pointer-events: none; }
.aw-dot.live { background: #34c759; } .aw-dot.wait { background: #ff9f0a; } .aw-dot.error { background: #ff453a; }
</style>

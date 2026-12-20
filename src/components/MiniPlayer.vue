<script setup>
// The floating mini player (change media-mini-player-across-menus — 2026-12-20 PO on a tablet, an audio overview at 16:01 / 29:27 in a
// project's room: 「다른 메뉴에 들어가도 플레이하던 미디어는 창안의창으로 유지해 플레이해준다」). A sound or a video that was playing in a
// conversation goes on here when the conversation goes away (another menu, another room, the messenger closed) — the same element, moved
// (src/mediaDock.js), so the sound does not stop. A sound is a bar, a video a small window; each has its name, play · pause, where it is
// (a bar to seek), ✕, and 「원래 자리로」 — back to that conversation at that message, where its own player takes the element back.
// A video can go to the system's picture-in-picture where the browser has it (Chrome; not the Android app's WebView).
// It can be dragged anywhere; it keeps off what marks itself data-keep-clear (the composer's row, the files' pile, the top bar, the
// messenger's composer — src/miniPlace.js) on a phone, a tablet and a computer, and the spot it was left at is kept on this device.
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { mediaDock } from '../mediaDock.js'
import { settleMini, keepOn, defaultWant, toFraction, fromFraction, clock, GAP } from '../miniPlace.js'
import { useApp } from '../stores/app.js'
import { useTeam } from '../stores/team.js'
import { narrow } from '../viewport.js'

const router = useRouter()
const app = useApp()
const team = useTeam()
const cur = computed(() => mediaDock.state.cur)
const shown = computed(() => !!cur.value && !cur.value.inPlace)
const kind = computed(() => (cur.value?.kind === 'video' ? 'video' : 'audio'))
const playing = computed(() => !!cur.value?.playing)
const time = computed(() => cur.value?.time || 0)
const duration = computed(() => cur.value?.duration || 0)
const box = ref(null)
const vhost = ref(null)
const ahost = ref(null)

// where a parked element goes: a video shows in the window, a sound waits unseen; the mini player's own controls, not the browser's
let offExclusive = () => {}
onMounted(() => {
  offExclusive = mediaDock.exclusive(document)
  mediaDock.setPark((el, k) => {
    el.controls = false
    const h = k === 'video' ? vhost.value : ahost.value
    ;(h || document.body).appendChild(el)
  })
})

// ---------- where it sits ----------
const SAVE = 'pgl-mini-at'
const pos = ref({ x: 12, y: 80 })
const dragging = ref(false)
const readSaved = () => { try { return JSON.parse(localStorage.getItem(SAVE) || '{}') || {} } catch { return {} } }
function save(k, f) { try { localStorage.setItem(SAVE, JSON.stringify({ ...readSaved(), [k]: f })) } catch { /* private mode */ } }
const view = () => ({ w: window.innerWidth, h: window.innerHeight })
const size = () => ({ w: box.value?.offsetWidth || 320, h: box.value?.offsetHeight || 64 })
// what it must not cover, a gap around each (only what is on the screen now)
function keepClear() {
  return [...document.querySelectorAll('[data-keep-clear]')].map((e) => e.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight)
    .map((r) => ({ x: r.left - GAP, y: r.top - GAP, w: r.width + 2 * GAP, h: r.height + 2 * GAP }))
}
function place() {
  if (!shown.value || dragging.value || !box.value) return
  const v = view(), s = size()
  const want = fromFraction(readSaved()[kind.value], s, v) || defaultWant(s, v)
  const p = settleMini({ want, size: s, view: v, clear: keepClear() })
  if (p.x !== pos.value.x || p.y !== pos.value.y) pos.value = p
}
// (the page under it changes: a new menu, a composer growing, a pile coming — looked at again now and then while it shows)
let tick = null
watch(shown, async (on) => {
  clearInterval(tick)
  if (!on) return
  await nextTick()
  place()
  tick = setInterval(place, 700)
}, { immediate: true })
watch(kind, () => nextTick(place))
watch(() => router.currentRoute.value.fullPath, () => { nextTick(place); setTimeout(place, 450) })
const onResize = () => place()
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => { offExclusive(); clearInterval(tick); window.removeEventListener('resize', onResize) })

// dragged by any part but its buttons and its bar (a finger too: touch-action none); dropped, it keeps clear and is remembered
let start = null
function down(e) {
  if (e.button > 0 || e.target.closest('button, input, a')) return
  start = { id: e.pointerId, px: e.clientX, py: e.clientY, x: pos.value.x, y: pos.value.y, moved: false }
  box.value?.setPointerCapture?.(e.pointerId)
}
function move(e) {
  if (!start || e.pointerId !== start.id) return
  const dx = e.clientX - start.px, dy = e.clientY - start.py
  if (!start.moved && Math.hypot(dx, dy) < 4) return
  start.moved = true
  dragging.value = true
  pos.value = keepOn({ x: start.x + dx, y: start.y + dy }, size(), view())
}
function up(e) {
  if (!start || e.pointerId !== start.id) return
  const moved = start.moved
  start = null
  dragging.value = false
  if (!moved) return
  const v = view(), s = size()
  const p = settleMini({ want: pos.value, size: s, view: v, clear: keepClear() })
  pos.value = p
  save(kind.value, toFraction(p, s, v))
}
const style = computed(() => ({ transform: `translate(${pos.value.x}px, ${pos.value.y}px)` }))

// ---------- what it does ----------
const toggle = () => mediaDock.toggle()
const seek = (e) => mediaDock.seek(Number(e.target.value))
function close() {
  const el = cur.value?.el
  if (el && typeof document !== 'undefined' && document.pictureInPictureElement === el) document.exitPictureInPicture?.().catch(() => {})
  mediaDock.close()
}
// 「원래 자리로」: that conversation, at that message (a chat's page: ?m= brings it to the middle — ChatColumn.vue; a room: the messenger)
async function back() {
  const o = cur.value?.origin
  if (!o?.msgId) return
  if (o.kind === 'room') { await team.openMessenger(o.roomId, o.msgId); return }
  // (a phone: the chat, not Home or the list of conversations over it)
  if (narrow.value) { app.dockOpen = false; if (app.threadListShown) app.setThreadList(false) }
  const now = router.currentRoute.value
  if (now.path === o.path && now.query.m === o.msgId) await router.replace({ path: o.path, query: {} })
  await router.push({ path: o.path, query: { m: o.msgId } })
}
// the system's picture-in-picture (a video, where the browser has it: document.pictureInPictureEnabled — Chrome; an Android WebView has not)
const pipOk = computed(() => kind.value === 'video' && typeof document !== 'undefined' && !!document.pictureInPictureEnabled && typeof cur.value?.el?.requestPictureInPicture === 'function')
async function pip() {
  const el = cur.value?.el
  if (!el) return
  try {
    if (document.pictureInPictureElement === el) await document.exitPictureInPicture()
    else await el.requestPictureInPicture()
  } catch { /* the browser said no (no frame yet, a setting): the window here stays */ }
}
const failed = computed(() => cur.value?.failedAt != null)
const placeWord = computed(() => cur.value?.origin?.place || '')
</script>

<template>
  <Teleport to="body">
    <div v-show="shown" ref="box" class="mini glass" :class="[kind, { dragging }]" :style="style" role="region" aria-label="재생 중인 미디어"
      data-test="mini-player" :data-kind="kind" :data-playing="playing ? 'yes' : 'no'" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
      <!-- a video plays here; a sound's element waits here unseen (src/mediaDock.js moves it in and out) -->
      <div ref="vhost" class="vhost" data-test="mini-video" />
      <div ref="ahost" class="ahost" />
      <div class="row">
        <button type="button" class="pp press" :aria-label="playing ? '일시 정지' : '재생'" :title="playing ? '일시 정지' : '재생'" data-test="mini-toggle" @click="toggle">
          <Icon :name="playing ? 'pause' : 'play'" :size="18" />
        </button>
        <div class="meta">
          <b class="nm" :title="cur?.name" data-no-i18n data-test="mini-name">{{ cur?.name }}</b>
          <!-- (the place gives way on a narrow bar, the time never) -->
          <small><template v-if="placeWord"><span class="where" data-no-i18n>{{ placeWord }}</span><span class="dot">·</span></template><span v-if="!failed" class="t" data-test="mini-time">{{ clock(time) }} / {{ clock(duration) }}</span><span v-else class="t warn" data-test="mini-failed">이어 재생할 수 없어요 · 원래 자리로 가면 이어서 재생해요</span></small>
        </div>
        <button v-if="pipOk" type="button" class="ic press" aria-label="화면 속 화면으로 보기" title="화면 속 화면으로 보기" data-test="mini-pip" @click="pip"><Icon name="pip" :size="18" /></button>
        <button type="button" class="back press" title="이 미디어가 있던 대화로 돌아가기" data-test="mini-back" @click="back">원래 자리로</button>
        <button type="button" class="ic press" aria-label="닫기" title="닫기" data-test="mini-close" @click="close"><Icon name="close" :size="16" /></button>
      </div>
      <input class="bar" type="range" min="0" :max="duration || 0" step="0.1" :value="time" aria-label="재생 위치" data-test="mini-seek" @input="seek" />
    </div>
  </Teleport>
</template>

<style scoped>
/* over the page, the messenger and a document; under a mail's sheet and the viewer (they are on top of everything) */
.mini { position: fixed; z-index: 60; left: 0; top: 0; display: flex; flex-direction: column; border-radius: 22px; color: var(--text-primary);
  box-shadow: 0 0 0 1px var(--hairline), 0 12px 36px rgba(0, 0, 0, .28); touch-action: none; user-select: none; -webkit-user-select: none;
  cursor: grab; overflow: hidden; transition: transform .22s var(--spring); }
.mini.dragging { transition: none; cursor: grabbing; }
.mini.audio { width: min(420px, calc(100vw - 24px)); }
.mini.video { width: min(300px, calc(100vw - 24px)); }
.vhost { display: none; }
.video .vhost { display: block; aspect-ratio: 16 / 9; background: #000; }
.vhost :deep(video) { display: block; width: 100%; height: 100%; object-fit: contain; background: #000; pointer-events: none; }
.ahost { display: none; }
.row { display: flex; align-items: center; gap: 8px; padding: 8px 8px 2px 8px; }
.pp { flex: none; width: 40px; height: 40px; border-radius: 20px; display: grid; place-items: center; background: var(--text-primary); color: var(--ink-inverse); }
.pp :deep(path) { fill: currentColor; }
.meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.nm { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta small { display: flex; gap: 4px; min-width: 0; font-size: 11.5px; color: var(--text-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.meta .where { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.meta .dot, .meta .t { flex: none; }
.meta .warn { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--text-secondary); }
.back { flex: none; height: 30px; padding: 0 11px; border-radius: 15px; background: var(--button-bg); color: var(--text-primary); font-size: 12.5px; font-weight: 500; white-space: nowrap; }
.ic { flex: none; width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; color: var(--text-secondary); }
.ic:hover, .back:hover { color: var(--text-primary); }
.bar { display: block; width: calc(100% - 24px); height: 18px; margin: 0 12px 6px; accent-color: var(--text-primary); cursor: pointer; touch-action: auto; }
/* a video's window: the name over the buttons (the window is narrow) */
.video .row { flex-wrap: wrap; row-gap: 4px; }
.video .meta { order: -1; flex: 1 0 100%; padding: 0 4px; }
.video .meta + .ic, .video .meta + .back { margin-left: auto; }
</style>

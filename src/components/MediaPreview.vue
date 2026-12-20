<script setup>
// A picture, a sound or a video right in the conversation — the AI chat's file card (Message.vue) and a file sent in a messenger
// room (team/Messenger.vue) show it the same way: a picture as a small thumbnail that opens the viewer (MediaViewer.vue) when
// pressed, a sound and a video with the browser's own player in place. Looking or listening is not editing: no ArtCraft app here
// (src/openPlan.js 'view'). (2026-11-25 「대화창안에서 기본적인 음성 / 이미지가 미리보기 등의 출력이 안되다니..」)
// A sound waits to be pressed before it loads (preload none: a long conversation does not fetch every file); a video shows its
// first frame. One that does not load says so calmly, with its link — no alarm.
// A TIFF (a fax) is a picture too: the app draws its first page small (TiffView.vue, loaded only when one is shown), with 「N쪽」 on it;
// one it cannot draw says 「이 TIFF 는 열 수 없어요 · 내려받기」 (2026-11-25 「tif 파일을 웹에서 못 열어보나?」).
// A sound's or a video's element is made here, not drawn by the template, so it can outlive this conversation: started, it is the app's one
// (src/mediaDock.js); when the conversation goes away while it plays, it goes on in the floating mini player (MiniPlayer.vue), and when the
// conversation is back this player takes the same element back, playing on where it was (change media-mini-player-across-menus — 2026-12-20
// 「다른 메뉴에 들어가도 플레이하던 미디어는 창안의창으로 유지해 플레이해준다」). origin says where it is for the mini player's 「원래 자리로」.
import { ref, computed, watch, onBeforeUnmount, defineAsyncComponent } from 'vue'
import { isTiff } from '../mediaKind.js'
import DownloadButton from './DownloadButton.vue'
import { mediaAddress } from '../downloadPlan.js'
import { mediaDock, mediaKey } from '../mediaDock.js'
const TiffView = defineAsyncComponent(() => import('./TiffView.vue'))

const props = defineProps({
  kind: { type: String, required: true },     // image | audio | video (src/mediaKind.js)
  src: { type: String, default: '' },
  name: { type: String, default: '' },
  compact: { type: Boolean, default: false },  // a messenger bubble: smaller
  type: { type: String, default: '' },         // the stored type, when the name says nothing (a TIFF named 「download」)
  // a chat file card's (Message.vue): the thumbnail keeps its tap, its long press · right-click is the card's menu (components/holdMenu.js)
  holdTap: { type: Boolean, default: false },
  // where this player is: {kind: 'chat' | 'room', msgId, path (a chat's page), roomId (a room's), place (its title)} — a sound · video with one
  // goes on in the mini player when the conversation goes away
  origin: { type: Object, default: null },
})
// play: a sound or a video started here (a file a teammate shared: its sender's card says it was opened — team/Messenger.vue)
const emit = defineEmits(['open', 'failed', 'loaded', 'play'])
const failed = ref(false)
const tiff = computed(() => props.kind === 'image' && isTiff({ name: props.name, url: props.src, type: props.type }))
const tiffBad = ref(false)
// a sound or a video plays from an address its player's own 「다운로드」 saves under the card's name (2026-12-09: an audio overview a browser
// task brought back downloaded as its storage key — src/downloadPlan.js mediaAddress)
const playSrc = computed(() => mediaAddress(props.src, props.name, props.type))
// a new address (a fresh sign-in token, the file published) tries again
watch(() => props.src, () => { failed.value = false; tiffBad.value = false })
function onError() { failed.value = true; emit('failed') }
// a TIFF whose address did not answer is as any picture's (the messenger asks for a new address); one that is not a TIFF it can draw says so
function onTiffFail(e) { if (e?.fetch) onError(); else tiffBad.value = true }

// ---------- a sound · a video: the element, made here or taken back from the app (src/mediaDock.js) ----------
const host = ref(null)
const key = computed(() => mediaKey(props.origin, props.name))
let el = null
function onPlay() {
  // (where it is now — the page it was started on, even if the page's address changes later)
  if (key.value) mediaDock.claim(el, { key: key.value, kind: props.kind, name: props.name, origin: { ...props.origin } })
  else mediaDock.pauseOthers(el)
  emit('play')
}
function onLoaded() { emit('loaded') }
function onElError() { if (el && !el.getAttribute('src')) return; onError() }
function listen(on) {
  if (!el) return
  const f = on ? 'addEventListener' : 'removeEventListener'
  el[f]('play', onPlay)
  el[f]('error', onElError)
  el[f]('loadedmetadata', onLoaded)
}
// the browser's own player, as the template drew it before (controls · preload · playsinline — a phone plays a video in place)
function make() {
  const audio = props.kind === 'audio'
  const m = document.createElement(audio ? 'audio' : 'video')
  m.controls = true
  m.preload = audio ? 'none' : 'metadata'
  m.className = audio ? 'player' : 'vplayer'
  m.setAttribute('data-testid', audio ? 'file-audio' : 'file-video')
  if (!audio) { m.playsInline = true; m.setAttribute('playsinline', '') }
  m.src = playSrc.value
  // a sound left paused here earlier starts where it was
  const at = mediaDock.placeOf(key.value)
  if (at) {
    // (a play that starts before the metadata came may start from the beginning: said again when it is playing)
    const go = () => { if (m.currentTime < at - 1) m.currentTime = at }
    m.addEventListener('loadedmetadata', go, { once: true })
    m.addEventListener('playing', go, { once: true })
  }
  return m
}
watch(host, (h) => {
  // (gone while this stays: it failed — 「미리 볼 수 없어요」 instead)
  if (!h) { if (el) { listen(false); mediaDock.drop(el); el = null } return }
  if (!el) el = mediaDock.take(key.value) || make()
  // (taken back from the mini player: the browser's controls again, here)
  el.controls = true
  if (el.parentNode !== h) h.appendChild(el)
  listen(true)
  // (it failed in the mini player — its address ran out: this player's address is the fresh one; play on from where it was)
  const at = mediaDock.mend(el)
  if (at != null && playSrc.value) {
    el.src = playSrc.value
    el.addEventListener('loadedmetadata', () => { el.currentTime = at }, { once: true })
    // (a sound that is not to load before it is played: playing it is what loads it)
    el.play?.().catch(() => {})
  }
}, { flush: 'post' })
// a new address (a fresh signed link): the next play uses it — not while this one plays on
watch(playSrc, (s) => { if (el && el.paused && s && el.getAttribute('src') !== s) el.src = s })
onBeforeUnmount(() => {
  if (!el) return
  listen(false)
  mediaDock.leave(el, key.value)
  el = null
})
</script>

<template>
  <div v-if="src" class="mp" :class="[kind, { compact }]" data-test="media-preview" :data-kind="kind" :data-file="name">
    <p v-if="failed" class="calm" data-test="media-fallback">미리 볼 수 없어요 · <a :href="src" target="_blank" rel="noopener">새 창에서 열기</a></p>
    <p v-else-if="tiff && tiffBad" class="calm" data-test="tiff-error">이 TIFF 는 열 수 없어요 · <DownloadButton class="lnk" data-test="tiff-download" :source="{ url: src, name, type: type || 'image/tiff' }">내려받기</DownloadButton></p>
    <button v-else-if="tiff" type="button" class="thumb press" :data-hold-tap="holdTap ? '' : null" :title="name" :aria-label="`${name} 크게 보기`" data-test="media-thumb" @click="emit('open')">
      <TiffView mode="thumb" :src="src" :name="name" @loaded="emit('loaded')" @failed="onTiffFail" />
    </button>
    <button v-else-if="kind === 'image'" type="button" class="thumb press" :data-hold-tap="holdTap ? '' : null" :title="name" :aria-label="`${name} 크게 보기`" data-test="media-thumb" @click="emit('open')">
      <img :src="src" :alt="name" loading="lazy" decoding="async" data-testid="file-image" @error="onError" @load="emit('loaded')" />
    </button>
    <!-- hark: a sound the work made plays right here, on the phone too (recording 2026-11-21); its element is put in here (script) -->
    <div v-else ref="host" class="host" data-test="media-host" />
  </div>
</template>

<style scoped>
.mp { max-width: 100%; }
.mp.audio, .mp.video { width: 100%; }
.mp.compact.audio, .mp.compact.video { width: 280px; }
/* a thumbnail: never wider than the column, never taller than a phone's third; the picture keeps its shape, and the frame is
   just the picture (fit-content: no empty band beside a narrow one) */
.thumb { display: block; width: fit-content; max-width: min(320px, 100%); padding: 0; border-radius: 16px; overflow: hidden;
  background: var(--cell-bg, rgba(127, 127, 127, .12)); cursor: zoom-in; box-shadow: 0 0 0 1px var(--hairline, rgba(127, 127, 127, .2)); }
.thumb img { display: block; max-width: 100%; max-height: 260px; width: auto; height: auto; min-width: 48px; min-height: 48px; object-fit: contain; }
.compact .thumb { border-radius: 12px; max-width: min(240px, 100%); }
.compact .thumb img { max-height: 200px; }
/* a TIFF's first page (TiffView.vue): the same bounds as a picture */
.thumb :deep(canvas) { max-height: 260px; }
.compact .thumb :deep(canvas) { max-height: 200px; }
/* the browser's own controls (play, seek, volume, download) — big enough for a thumb (the element is made in the script: :deep) */
.host :deep(.player) { display: block; width: 100%; height: 54px; border-radius: 27px; }
.compact .host :deep(.player) { height: 44px; }
.host :deep(.vplayer) { display: block; width: 100%; max-height: 320px; border-radius: 16px; background: #000; }
.compact .host :deep(.vplayer) { max-height: 220px; border-radius: 12px; }
.calm { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--text-secondary); }
.calm a, .calm .lnk { color: inherit; font-weight: 500; text-decoration: underline; }
</style>

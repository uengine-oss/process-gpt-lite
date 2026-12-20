<script setup>
// The app's own viewer of a picture, a sound or a video (src/openPlan.js 'view', artifacts.js viewMedia): over everything — the
// chat, the document panel, the messenger — the file at its size, 「새 창에서 열기」, and only where this install has the ArtCraft
// app for it 「PhotoCraft 로 편집」 (VectorCraft · SoundCraft · FilmCraft). Opening a picture is looking at it; its editor opens only
// when the person asks to edit (2026-11-25 「포토크래프트등의 편집기는 편집의 의도가 있을따만 시도하는 것이고」).
// It closes with ✕, Esc or a press outside the file, back to where it was opened (a floating messenger stays open under it).
// A picture pressed switches between fitting the screen and its own size (then it scrolls); a phone pinches it as any page.
// A TIFF (a fax: several pages, black and white) is drawn by the app (TiffView.vue — loaded only when one opens): ‹ 1 / 3 ›, fitted to the
// width, a press zooms in; one it cannot draw says 「이 TIFF 는 열 수 없어요 · 내려받기」 (2026-11-25 「tif 파일을 웹에서 못 열어보나?」).
// 「내려받기」 is in the header for every kind, before ✕ (DownloadButton — the one every place a file opens has, spec file-download):
// the file under its name, also a signed mail or messenger address; a TIFF's footer no longer needs its own.
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, defineAsyncComponent } from 'vue'
import Icon from './Icon.vue'
import DownloadButton from './DownloadButton.vue'
import { useApp } from '../stores/app.js'
import { CRAFT_NAMES } from '../editorKinds.js'
import { isTiff } from '../mediaKind.js'
import { mediaAddress } from '../downloadPlan.js'
// one sound · video at a time: played here, the app's one (in a conversation or the mini player) stops where it is (src/mediaDock.js)
import { mediaDock } from '../mediaDock.js'
const TiffView = defineAsyncComponent(() => import('./TiffView.vue'))

const app = useApp()
const v = computed(() => app.media)
const tiff = computed(() => v.value?.kind === 'image' && isTiff({ name: v.value.name, url: v.value.url, type: v.value.type }))
// a sound or a video: its player's own 「다운로드」 saves it under its name (src/downloadPlan.js mediaAddress)
const playSrc = computed(() => (v.value ? mediaAddress(v.value.url, v.value.name, v.value.type) : ''))
const zoom = ref(false)
const busy = ref(false)
const note = ref('')
const closeBtn = ref(null)
const opener = typeof document !== 'undefined' ? document.activeElement : null
const close = () => { app.media = null }
watch(v, () => { zoom.value = false; note.value = ''; busy.value = false })
// 「… 로 편집」: the editor opens (the document panel), the viewer goes; when it cannot, the reason stays here
async function edit() {
  if (!v.value?.edit || busy.value) return
  busy.value = true; note.value = ''
  try {
    const r = await v.value.edit()
    if (r && r.opened === false) { note.value = r.reason || '편집기를 열지 못했어요.'; return }
    close()
  } catch (e) { note.value = e.message || '편집기를 열지 못했어요.' } finally { busy.value = false }
}
// (ahead of the messenger's own Esc, which would put a floating messenger away too)
const onKey = (e) => { if (e.key === 'Escape' && v.value) { e.stopImmediatePropagation(); e.preventDefault(); close() } }
onMounted(async () => { window.addEventListener('keydown', onKey, true); await nextTick(); closeBtn.value?.focus({ preventScroll: true }) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey, true); if (opener?.isConnected) opener.focus?.({ preventScroll: true }) })
</script>

<template>
  <Teleport to="body">
    <div v-if="v" class="mv" role="dialog" aria-modal="true" :aria-label="v.name" data-test="media-viewer" :data-kind="v.kind" @click.self="close">
      <header class="mvh">
        <b class="nm" :title="v.name">{{ v.name }}</b>
        <DownloadButton class="dl" :size="17" :source="{ url: v.url, name: v.name, type: v.type }" />
        <button ref="closeBtn" type="button" class="x press" aria-label="닫기" data-test="media-close" @click="close"><Icon name="close" :size="18" /></button>
      </header>
      <TiffView v-if="tiff" :key="v.url" mode="viewer" :src="v.url" :name="v.name" @dismiss="close" />
      <div v-else class="stage" :class="{ zoom }" @click.self="close">
        <img v-if="v.kind === 'image'" :src="v.url" :alt="v.name" class="full" data-test="media-full" @click="zoom = !zoom" />
        <video v-else-if="v.kind === 'video'" :src="playSrc" class="full" controls playsinline preload="metadata" data-test="media-full" @play="mediaDock.pauseOthers($event.target)" />
        <audio v-else :src="playSrc" class="aud" controls preload="metadata" data-test="media-full" @play="mediaDock.pauseOthers($event.target)" />
      </div>
      <footer class="mvf" @click.self="close">
        <p v-if="note" class="note" role="status" data-test="media-note">{{ note }}</p>
        <a v-if="!tiff" class="act press" :href="v.url" target="_blank" rel="noopener" data-test="media-open">새 창에서 열기</a>
        <button v-if="v.editWith && v.edit" type="button" class="act main press" :disabled="busy" data-test="media-edit" :data-editor="v.editWith" @click="edit">{{ CRAFT_NAMES[v.editWith] || v.editWith }} 로 편집</button>
      </footer>
    </div>
  </Teleport>
</template>

<style scoped>
/* dark in both themes, like any photo viewer: the picture is what shows */
.mv { position: fixed; inset: 0; z-index: 300; display: flex; flex-direction: column; background: rgba(8, 10, 14, .92); color: #f5f5f7;
  -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); animation: mv-in .22s ease-out both; }
@keyframes mv-in { from { opacity: 0; } to { opacity: 1; } }
.mvh { flex: none; display: flex; align-items: center; gap: 10px; padding: calc(env(safe-area-inset-top, 0px) + 10px) 12px 8px 18px; }
.nm { flex: 1; min-width: 0; font-size: 15px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { flex: none; width: 40px; height: 40px; border-radius: 20px; display: grid; place-items: center; background: rgba(255, 255, 255, .14); color: #fff; }
/* 「내려받기」 beside ✕, as round as it; the arrow alone on a phone */
.dl { flex: none; height: 40px; padding: 0 16px 0 13px; border-radius: 20px; background: rgba(255, 255, 255, .14); color: #fff; font-size: 14px; font-weight: 500; white-space: nowrap; }
@media (max-width: 520px) { .dl { width: 40px; padding: 0; justify-content: center; } }
.stage { flex: 1 1 auto; min-height: 0; display: flex; padding: 4px 16px; overflow: auto; overscroll-behavior: contain; }
/* centred while it fits, scrollable from its edge when it does not (margin: auto) */
.full { margin: auto; display: block; max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 6px; cursor: zoom-in; }
.stage.zoom .full { max-width: none; max-height: none; cursor: zoom-out; }
video.full { background: #000; cursor: auto; width: min(960px, 100%); }
.aud { margin: auto; width: min(480px, 100%); }
.mvf { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px calc(env(safe-area-inset-bottom, 0px) + 16px); }
.act { display: inline-flex; align-items: center; height: 40px; padding: 0 18px; border-radius: 20px; background: rgba(255, 255, 255, .14); color: #fff;
  font-size: 14px; font-weight: 500; text-decoration: none; white-space: nowrap; }
.act.main { background: #7a5af5; }
.act:disabled { opacity: .6; }
.note { flex-basis: 100%; margin: 0; text-align: center; font-size: 13px; color: #ffd38a; }
</style>

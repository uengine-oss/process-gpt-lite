<script setup>
// An ArtCraft web app (CADCraft · VectorCraft · PhotoCraft · SoundCraft · FilmCraft) in an iframe,
// the way OfficeEditorFrame hosts IeumOffice. The self-hosted WebAssembly builds are served at
// /craft/<app>/ on this origin, so this page can reach into the frame:
// - CADCraft has a postMessage bridge (?host=parent): <app>:ready → we send <app>:open{name, bytes};
//   SAVE comes back as <app>:save{name, bytes}; <app>:dirty{dirty}; <app>:failed{error}.
// - The others take the file through their page API (window.vectorcraft.openFile,
//   window.filmcraft.importFiles) or a file dropped on the canvas, and save as browser downloads,
//   which we catch inside the frame (the blob behind the download link) instead of letting them go.
// A save in the app's own formats becomes the card's edited copy; anything else (exports) is
// uploaded and offered as a link.
// Live co-editing (server/lib/craftLive.js, src/liveLink.js): once the file is open, every app's page
// API (window.<app>.request(method, params): PhotoCraft · CADCraft · SoundCraft through local patches
// in artcraft/patches, VectorCraft · FilmCraft built in) is joined to the server over a websocket;
// the agent's tool calls arrive as control requests, run on this window, and the replies go back —
// so the person watches the agent's edits land here.
// 「내려받기」 (DownloadButton, spec file-download) before 공유: the file as last saved (the card's address follows each save); with changes
// not saved in the app yet the person is told so and offered that last saved version (each app saves its own way: ⌘S · SAVE · export).
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import ShareButton from './team/ShareButton.vue'
import DownloadButton from './DownloadButton.vue'
import BarMenu from './BarMenu.vue'
import { useBarFit } from '../useBarFit.js'
import { uploadAttachment } from '../api.js'
import { openLiveLink } from '../liveLink.js'
import { useSky } from '../stores/sky.js'
import { officeEditorFor } from '../officeEditor.js'
import { BASE } from '../base.js'
import { lang } from '../i18n/lang.js'

const props = defineProps({
  fileUrl: { type: String, default: '' },
  name: { type: String, default: '' },
  maximized: { type: Boolean, default: false },
  // opened from a document to edit one of its pictures (OfficeSheet): a button hands the result back
  returnLabel: { type: String, default: '' },
  // 「내려받기」 in the bar (false: the host has its own, or there is nothing to keep — a picture out of a document)
  download: { type: Boolean, default: true },
})
const emit = defineEmits(['saved', 'error', 'update:maximized', 'close', 'live', 'return'])

function drop(w, file) {
  const canvas = w.document.querySelector('canvas')
  const r = canvas.getBoundingClientRect()
  const dt = new w.DataTransfer()
  dt.items.add(file)
  for (const type of ['dragenter', 'dragover', 'drop']) {
    canvas.dispatchEvent(new w.DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.width / 2, clientY: r.height / 2 }))
  }
}
// query: how each app starts (empty, no demo); ready: the frame can take a file; open: hand it over;
// save: how the person saves there (the "not saved" badge says it; SAVE is CADCraft's command)
const APPS = {
  cadcraft: { title: 'CADCraft', query: '?host=parent', bridge: true },
  vectorcraft: {
    // the app's own language switch follows the screen's (src/i18n/lang.js); the others follow the browser's
    title: 'VectorCraft', query: `?lang=${lang}`, save: '⌘S 로 저장', ready: (w) => !!w.vectorcraft,
    open: (w, file, bytes) => w.vectorcraft.openFile(file.name, new Uint8Array(bytes)),
  },
  photocraft: { title: 'PhotoCraft', query: '', save: '⌘S 로 저장', ready: (w) => !w.document.getElementById('photocraft_loading'), open: (w, file) => drop(w, file) },
  soundcraft: { title: 'SoundCraft', query: '?empty', save: '⌘⌥B 로 내보내기', ready: (w) => !w.document.getElementById('soundcraft_loading'), open: (w, file) => drop(w, file) },
  filmcraft: {
    // the edited copy is the export (⌘M ▸ Export)
    title: 'FilmCraft', query: '?empty&fresh', save: '⌘M 로 내보내기', ready: (w) => !!w.filmcraft,
    // imported clips only land in the bin: put them on a timeline of their own, ready to cut
    open: async (w, file) => {
      const r = await w.filmcraft.importFiles([file])
      if (r?.items?.length) await w.filmcraft.execute('file.newSequenceFromClip', { items: r.items })
    },
  },
}

const root = ref(null)
const frame = ref(null)
const frameSrc = ref('')
const notice = ref(null)
const dirty = ref(false)
const fullscreen = ref(false)
let timer = null
let wait = null
const savedUrls = new Set()
// the copy the app saved last in this opening: the page that opened it moves the card to it only after its own call (or never — a meeting)
let lastSaved = ''
// live co-editing
const LIVE = new Set(['photocraft', 'vectorcraft', 'filmcraft', 'cadcraft', 'soundcraft'])
const READS = /^(ui\.inspect|ui\.elements|ui\.render|engine\.commands|ui\.screenshot|jobs\.list|ui\.menu\.list|cmdline\.state|control\.methods|ping)$|inspect|render|find_text|query/i
const live = ref(false)
const busy = ref(0)
let link = null
let alive = true
const appName = () => officeEditorFor(props.name || props.fileUrl)
const app = computed(() => APPS[appName()] || null)

function load() {
  stopLive()
  dirty.value = false
  clearTimeout(wait)
  lastSaved = ''
  frameSrc.value = app.value ? `${BASE}/craft/${appName()}/${app.value.query}` : ''
}
function show(kind, text, link) {
  clearTimeout(timer)
  notice.value = { kind, text, link }
  timer = setTimeout(() => (notice.value = null), kind === 'error' || link ? 9000 : 2500)
}
async function documentBytes() {
  const r = await fetch(props.fileUrl)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.arrayBuffer()
}
// CADCraft: the app asked for the drawing
async function sendDocument() {
  try {
    const bytes = await documentBytes()
    frame.value?.contentWindow?.postMessage({ type: `${appName()}:open`, name: props.name || 'Drawing.dxf', bytes }, location.origin, [bytes])
  } catch (e) { show('error', `파일을 불러오지 못했어요: ${e.message}`); emit('error', e.message) }
}
// the others: wait until the app runs, then hand the file over and catch its downloads
function onFrameLoad() {
  const a = app.value
  if (!a || a.bridge) return
  const w = frame.value?.contentWindow
  let tries = 0
  const poll = async () => {
    try {
      if (w?.document.querySelector('canvas') && a.ready(w)) {
        catchDownloads(w)
        // a moment for the first frames, or a dropped file lands before the canvas listens
        await new Promise((r) => setTimeout(r, 1500))
        const bytes = await documentBytes()
        await a.open(w, new w.File([bytes], props.name || 'file'), bytes)
        startLive()
        return
      }
    } catch (e) { show('error', `파일을 열지 못했어요: ${e.message}`); emit('error', e.message); return }
    if (++tries < 240) wait = setTimeout(poll, 500)
    else show('error', '편집기가 시작되지 않았어요.')
  }
  poll()
}
function catchDownloads(w) {
  const blobs = new Map()
  const create = w.URL.createObjectURL.bind(w.URL)
  w.URL.createObjectURL = (obj) => { const url = create(obj); if (obj instanceof w.Blob) blobs.set(url, obj); return url }
  const click = w.HTMLAnchorElement.prototype.click
  w.HTMLAnchorElement.prototype.click = function () {
    const blob = blobs.get(this.href)
    if (!this.download || !blob) return click.call(this)
    blob.arrayBuffer().then((bytes) => onSave({ name: this.download, bytes }))
  }
}
function startLive() {
  const name = appName()
  const w = frame.value?.contentWindow
  if (!alive || !LIVE.has(name) || link || !w?.[name]?.request) return
  link = openLiveLink({
    app: name, file: props.name, alive: () => alive && !!frame.value,
    onState: (on) => { live.value = on; if (!on) busy.value = 0; emit('live', on) },
    onCall: async (method, params) => {
      busy.value++
      try {
        const fw = frame.value?.contentWindow
        if (!fw?.[name]?.request) throw new Error('the app is not running in the page')
        const result = await fw[name].request(method, params)
        if (!READS.test(method) && !READS.test(params?.command || '')) dirty.value = true
        return result
      } finally { busy.value-- }
    },
  })
}
// the open document as PNG (PhotoCraft renders it for ui.screenshot on the web: api.rs)
async function snapshot() {
  const w = frame.value?.contentWindow
  const name = appName()
  if (!w?.[name]?.request) throw new Error('앱이 아직 열리지 않았어요')
  const r = await w[name].request('ui.screenshot', {})
  const b64 = r?.base64 || r?.png_base64 || r?.pngBase64
  if (!b64) throw new Error('이미지를 받지 못했어요')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}
// a control request on the open app (OfficeSheet's recolour guard)
async function request(method, params = {}) {
  const w = frame.value?.contentWindow
  const name = appName()
  if (!w?.[name]?.request) throw new Error('앱이 아직 열리지 않았어요')
  const r = await w[name].request(method, params)
  if (!READS.test(method) && !READS.test(params?.command || '')) dirty.value = true
  return r
}
defineExpose({ snapshot, request })
function stopLive() {
  link?.close()
  link = null
  live.value = false
}
async function onSave({ name, bytes }) {
  // FilmCraft's export adds the extension to a name that already has it ("a.mp4.mp4")
  name = String(name || '').replace(/(\.[a-z0-9]+)\1$/i, '$1')
  // SoundCraft bounces a session it opened from a dropped file as "Untitled Bounce.wav": keep the card's name
  if (/^Untitled\b/i.test(name) && props.name && name.includes('.')) name = props.name.replace(/\.[^.]+$/, '') + name.slice(name.lastIndexOf('.'))
  const own = officeEditorFor(name) === appName()
  show('agent', own ? '저장하는 중…' : `${name} 내보내는 중…`)
  try {
    const f = await uploadAttachment(new File([bytes], name || props.name))
    if (own) { savedUrls.add(f.url); lastSaved = f.url; dirty.value = false; link?.rename(f.name); show('success', '저장했어요. 편집본이 원본 옆에 올라갔어요.'); emit('saved', { url: f.url, name: f.name }) }
    else show('success', `${f.name} 을(를) 만들었어요.`, f.url)
  } catch (e) { show('error', `저장하지 못했어요: ${e.message}`); emit('error', e.message) }
}
function onMessage(event) {
  if (!app.value?.bridge || event.origin !== location.origin || event.source !== frame.value?.contentWindow) return
  const m = event.data || {}
  const kind = String(m.type || '').split(':')[1]
  if (!kind || m.type !== `${appName()}:${kind}`) return
  if (kind === 'ready') sendDocument().then(startLive)
  else if (kind === 'save') onSave(m)
  else if (kind === 'dirty') dirty.value = !!m.dirty
  else if (kind === 'failed') { show('error', `편집기를 시작하지 못했어요: ${m.error || ''}`); emit('error', m.error) }
}
async function toggleFullscreen() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await root.value.requestFullscreen() }
  catch { show('error', '이 브라우저에서는 전체 화면을 쓸 수 없어요.') }
}
const onFs = () => { fullscreen.value = document.fullscreenElement === root.value }
// the header: 닫기 and the name always in it, as in OfficeEditorFrame (src/barFit.js · src/useBarFit.js) — the app's name goes first, the
// badges say it short and then as a dot, the buttons lose their words, then 전체 화면 · 최대화 go into 「더 보기(⋯)」
const bar = ref(null)
const moreBtn = ref(null)
const { menu: folded, nameMin, fit } = useBarFit(bar)
const moreOpen = ref(false)
const FOLDED = {
  maximize: () => ({ label: props.maximized ? '원래 크기' : '최대화', icon: props.maximized ? 'shrink' : 'expand', run: () => emit('update:maximized', !props.maximized) }),
  fullscreen: () => ({ label: fullscreen.value ? '전체 화면 끝내기' : '전체 화면', icon: fullscreen.value ? 'fullscreen-exit' : 'fullscreen', run: toggleFullscreen }),
}
const moreItems = computed(() => folded.value.filter((id) => FOLDED[id]).map((id) => ({ id, ...FOLDED[id]() })))
watch(moreItems, (m) => { if (!m.length) moreOpen.value = false })
// 「내려받기」: the last saved file; unsaved changes in the app are said first
const downloadSource = () => ({ url: lastSaved || props.fileUrl, name: props.name })
const prepareDownload = async () => (dirty.value
  ? { ok: false, text: `앱에서 고친 내용이 아직 저장되지 않았어요(${app.value?.save || 'SAVE 로 저장'}). 마지막으로 저장된 판을 내려받을까요?` }
  : { ok: true, version: 'current' })
// the app asks before a page with unsaved changes goes away; so do we
const onLeave = (e) => { if (dirty.value) { e.preventDefault(); e.returnValue = '' } }

watch(() => props.fileUrl, (u) => { if (u && !savedUrls.has(u)) load() })
// (the sky holds still while an app is open — stores/sky.js hold, change doc-panel-scroll-flicker)
let releaseSky = null
onMounted(() => {
  releaseSky = useSky().hold()
  window.addEventListener('message', onMessage); window.addEventListener('beforeunload', onLeave)
  document.addEventListener('fullscreenchange', onFs); load()
})
onBeforeUnmount(() => {
  releaseSky?.()
  window.removeEventListener('message', onMessage); window.removeEventListener('beforeunload', onLeave)
  document.removeEventListener('fullscreenchange', onFs); clearTimeout(timer); clearTimeout(wait)
  alive = false; stopLive()
})
</script>

<template>
  <div ref="root" class="cef" :class="{ fs: fullscreen }">
    <!-- the header (src/useBarFit.js): what can give way says how (data-fit) and is drawn in the form it has room for (fit-…); 닫기 is always there -->
    <div ref="bar" class="bar" data-testid="cef-bar" :style="{ '--name-least': `${nameMin}px` }">
      <Icon name="doc" :size="16" />
      <span class="name" data-fit="name" data-testid="cef-name" :title="name || '파일'">{{ name || '파일' }}</span>
      <span v-if="app" class="badge" :class="fit('app')" data-fit="app">{{ app.title }}</span>
      <span v-if="live" class="badge live" :class="[{ busy }, fit('live')]" data-fit="live" :data-short="busy ? 'AI 수정 중' : '연결됨'" title="대화창에 적은 수정안이 이 화면에 바로 적용돼요"><i /><span class="t-long">{{ busy ? 'AI가 고치는 중' : '대화와 연결됨' }}</span></span>
      <span v-if="dirty" class="badge warn" :class="fit('warn')" data-fit="warn" data-short="저장 안 됨" :title="`앱에서 고친 내용이 아직 저장되지 않았어요 — ${app?.save || 'SAVE 로 저장'}`"><i /><span class="t-long">저장 안 됨 · {{ app?.save || 'SAVE 로 저장' }}</span></span>
      <span class="sp" />
      <DownloadButton v-if="download && !returnLabel" class="tb" :class="fit('download')" data-fit="download" data-testid="cef-download" :source="downloadSource" :prepare="prepareDownload" />
      <ShareButton v-if="!returnLabel" :for-name="name" plain class="tb" :class="fit('share')" data-fit="share" />
      <button v-if="returnLabel" class="tb press primary" :disabled="!live" @click="emit('return')">{{ returnLabel }}</button>
      <button v-if="!fullscreen && !returnLabel" class="tb opt press" :class="fit('maximize')" data-fit="maximize" data-testid="cef-maximize" :title="maximized ? '원래 크기' : '최대화'" @click="emit('update:maximized', !maximized)">
        <Icon :name="maximized ? 'shrink' : 'expand'" :size="15" /><span class="lb"> {{ maximized ? '원래 크기' : '최대화' }}</span>
      </button>
      <button class="tb opt press" :class="fit('fullscreen')" data-fit="fullscreen" data-testid="cef-fullscreen" :title="fullscreen ? '전체 화면 끝내기' : '전체 화면'" @click="toggleFullscreen">
        <Icon :name="fullscreen ? 'fullscreen-exit' : 'fullscreen'" :size="15" /><span class="lb"> {{ fullscreen ? '전체 화면 끝내기' : '전체 화면' }}</span>
      </button>
      <button v-if="moreItems.length" ref="moreBtn" class="tb ic press more" :class="{ on: moreOpen }" data-fit-more data-testid="cef-more" title="더 보기" aria-label="더 보기" aria-haspopup="menu"
        :aria-expanded="moreOpen ? 'true' : 'false'" @click="moreOpen = !moreOpen"><Icon name="more" :size="20" /></button>
      <button class="tb ic press close" data-fit-close title="닫기" aria-label="닫기" @click="emit('close')"><Icon name="close" :size="16" /></button>
    </div>
    <BarMenu v-if="moreOpen && moreItems.length" :items="moreItems" :anchor="moreBtn" dark testid="cef-more-menu" @close="moreOpen = false" />
    <div v-if="busy" class="glow" />
    <iframe v-if="frameSrc" ref="frame" :src="frameSrc" :title="name || '편집기'" class="frm" allow="clipboard-read; clipboard-write; fullscreen; autoplay" @load="onFrameLoad" />
    <div v-else class="empty">이 파일은 편집기로 열 수 없어요.</div>
    <Transition name="fade">
      <div v-if="notice" class="notice" :class="notice.kind">
        {{ notice.text }} <a v-if="notice.link" :href="notice.link" target="_blank" rel="noopener">열기</a>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.cef { position: relative; display: flex; flex-direction: column; flex: 1 1 auto; width: 100%; height: 100%; min-height: 0; background: #22282f; border-radius: inherit; overflow: hidden; }
.cef.fs { min-height: 100vh; border-radius: 0; }
/* dark like the apps below it (the page's text colours follow the pgpt theme, not this strip) */
.bar { --gap: 6px; display: flex; align-items: center; gap: var(--gap); flex: 0 0 auto; height: 44px; padding: 0 8px 0 14px; background: #2b323a; border-bottom: 1px solid rgba(255, 255, 255, .06); color: #e8eaed; overflow: hidden; }
.bar > svg { flex: none; }
/* the name keeps a few letters and … (--name-least: src/useBarFit.js) */
.name { min-width: var(--name-least, 80px); flex: 0 1 auto; overflow: hidden; font-size: 14px; font-weight: 600; white-space: nowrap; text-overflow: ellipsis; }
.badge { display: inline-flex; align-items: center; gap: 6px; padding: 1px 8px; border-radius: 10px; background: rgba(90, 170, 255, .16); color: #8cc4ff; font-size: 11px; white-space: nowrap; }
.badge i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.badge.warn { background: rgba(240, 160, 40, .18); color: #ffc46b; }
/* (저장 안 됨 says it in words; its dot only when the header has no room for them) */
.badge.warn:not(.fit-dot) i { display: none; }
.badge.live { background: rgba(80, 200, 120, .16); color: #8fe0a8; }
.badge.live.busy { background: rgba(140, 120, 255, .22); color: #c7bcff; }
.badge.live.busy i { animation: livepulse 1s ease-in-out infinite; }
@keyframes livepulse { 50% { opacity: .25; transform: scale(.7); } }
/* while the agent's edits land: a soft rim around the app */
.glow { position: absolute; inset: 44px 0 0; z-index: 2; pointer-events: none; box-shadow: inset 0 0 0 2px rgba(150, 130, 255, .75), inset 0 0 28px rgba(150, 130, 255, .35); animation: glowin .3s ease both; }
@keyframes glowin { from { opacity: 0; } }
.sp { flex: 1; }
.tb { display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 10px; border-radius: 15px; font-size: 13px; color: #c3c8cf; white-space: nowrap; flex: 0 0 auto; }
.badge { flex: 0 0 auto; }
/* a phone-wide sheet: the items closer together (what gives way is the header's measure — src/useBarFit.js) */
@media (max-width: 520px) { .bar { --gap: 2px; padding: 0 4px 0 10px; } }
/* the forms (src/useBarFit.js fit-…): a badge's short words · its dot alone · a button's icon alone · folded into 「더 보기」 or hidden */
.badge .t-short { display: none; }
.badge.fit-short .t-long { display: none; }
.badge.fit-short .t-short { display: inline; }
/* short words in data-short: the page's text stays the long words (what tests · readers of textContent see) */
.badge.fit-short[data-short]::after { content: attr(data-short); }
.bar .badge.fit-dot { width: 22px; height: 22px; padding: 0; justify-content: center; }
.bar .badge.fit-dot .t-long, .bar .badge.fit-dot .t-short { display: none; }
.bar .tb.fit-icon { width: 30px; padding: 0; justify-content: center; }
.bar :deep(.fit-icon > span:not(.ic)) { display: none; }
.bar .fit-menu, .bar .fit-hide { display: none; }
.bar :deep(.dlb.fit-full .t) { display: inline; }
/* 더 보기 · 닫기: over the end of a line that is still too wide */
.bar .close { position: sticky; right: 0; background: #2b323a; }
.bar .more { position: sticky; right: calc(30px + var(--gap)); background: #2b323a; }
.bar .close:hover, .bar .more:hover { background: #3a424b; }
.bar .more.on { background: rgba(140, 120, 255, .22); color: #c7bcff; }
.tb:hover { background: rgba(255, 255, 255, .08); }
.tb.ic { width: 30px; padding: 0; justify-content: center; }
.tb.primary { background: #6e5ae6; color: #fff; font-weight: 600; }
.tb.primary:hover { background: #7d6af0; }
.tb.primary:disabled { opacity: .5; }
.frm { flex: 1 1 auto; width: 100%; min-height: 0; border: 0; }
.empty { margin: auto; color: #b8b8b8; font-size: 14px; }
.notice { position: absolute; right: 16px; bottom: 32px; padding: 8px 14px; border-radius: 8px; font-size: 13px; color: #fff; box-shadow: 0 2px 8px rgba(0, 0, 0, .2); }
.notice a { color: #fff; font-weight: 600; text-decoration: underline; margin-left: 6px; }
.notice.success { background: #2e7d32; }
.notice.agent { background: #3949ab; }
.notice.error { background: #c62828; }
.fade-enter-active, .fade-leave-active { transition: opacity .2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>

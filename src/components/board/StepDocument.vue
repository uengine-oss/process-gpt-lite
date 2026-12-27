<script setup>
// 단계가 내는 파일 — 초안이 열린 채로 검토한다 (change process-board-case-flow, design.md D11). doc: the server's (lib/boards/deliverable.js) —
//   drafting (being written) · ready (open: 이음오피스's editor, a player, a picture, else a download) · failed (「다시 쓰기」) · none (「초안 쓰기」, or a
//   file of one's own when no agent writes this format).
// What is typed in the editor is saved by itself and kept as the step's file on the server; flush() saves what is not yet, before the step is handed
// in — what is handed in is the file the server keeps, never an address from here.
import { ref, computed, watch } from 'vue'
import OfficeEditorFrame from '../OfficeEditorFrame.vue'
import DownloadButton from '../DownloadButton.vue'
import Icon from '../Icon.vue'
import { api } from '../../api.js'
import { call } from './boardApi.js'

const props = defineProps({ doc: { type: Object, required: true }, todoId: { type: String, required: true }, may: { type: Object, default: null }, closed: Boolean })
const emit = defineEmits(['changed', 'help'])
const can = computed(() => !props.closed && !!props.may?.ok)
const busy = ref('')
const err = ref('')
const editor = ref(null)
const big = ref(false)
// 「최대화」: the same frame in the browser's top layer (popover) — over the whole window wherever the step is drawn, and the editor is not loaded again
const frame = ref(null)
watch(big, (on) => {
  const el = frame.value
  if (!el?.showPopover) return
  if (on) { el.setAttribute('popover', 'manual'); el.showPopover() } else if (el.hasAttribute('popover')) { el.hidePopover(); el.removeAttribute('popover') }
}, { flush: 'post' })
// (the address the editor opened: its own saves change the server's file, not what is open)
const url = ref('')
const mineUrls = new Set()
let latest = '' // the file put in from here that the page has not read back yet
watch(() => props.doc?.file?.url, (u) => { if (u === latest || !mineUrls.has(u)) latest = '';  if (u && !mineUrls.has(u)) url.value = u; if (!u) url.value = '' }, { immediate: true })
const path = computed(() => `/work/todos/${encodeURIComponent(props.todoId)}/document`)
const what = computed(() => props.doc.label || '문서')

let keeping = Promise.resolve()
function saved(e) {
  if (!e?.url || !can.value) return
  mineUrls.add(e.url)
  latest = e.url
  keeping = keeping.catch(() => {}).then(() => call(path.value, { method: 'PUT', body: { url: e.url } })).then(() => { err.value = '' })
  keeping.catch((x) => { err.value = `고친 문서를 이 단계에 두지 못했어요. ${String(x.message || '').slice(0, 140)}` })
}
async function flush() {
  if (!can.value || props.doc.state !== 'ready') return { ok: true }
  if (editor.value) {
    const r = await editor.value.flush?.().catch((e) => ({ saved: false, error: e.message }))
    if (r && !r.saved && !r.clean) return { ok: false, why: '문서에 고친 것을 저장하지 못했어요 — 편집기에서 저장한 뒤 다시 내 주세요.' }
    if (r?.url && !mineUrls.has(r.url)) saved(r)
  }
  try { await keeping; return { ok: true } } catch { return { ok: false, why: err.value } }
}
async function write() {
  if (!can.value) return emit('help', 'document')
  if (busy.value) return
  busy.value = 'write'
  err.value = ''
  try { await call(path.value, { method: 'POST', body: {} }); emit('changed') } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const picker = ref(null)
const pick = () => (can.value ? picker.value?.click() : emit('help', 'document'))
async function upload(e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  if (f.size > 20 * 1024 * 1024) { err.value = '20MB까지 올릴 수 있어요.'; return }
  busy.value = 'upload'
  err.value = ''
  try {
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('파일을 읽지 못했어요.')); r.readAsDataURL(f) })
    const up = await api('/files', { method: 'POST', body: { name: f.name, type: f.type, data } })
    await call(path.value, { method: 'PUT', body: { url: up.url, name: f.name, uploaded: true } })
    latest = up.url
    emit('changed')
  } catch (x) { err.value = `파일을 올리지 못했어요. ${String(x.message || '').slice(0, 140)}` } finally { busy.value = '' }
}
const accept = computed(() => (props.doc.format ? `.${props.doc.format}` : undefined))
// the step's file as it is now, by its field (handInCheck.js: a document changed since is looked at again)
const file = () => { const u = latest || props.doc.file?.url; return u && props.doc.key ? { [props.doc.key]: { url: u } } : null }
defineExpose({ flush, file })
</script>

<template>
  <section class="sd" data-testid="work-document" :data-state="doc.state" :data-show="doc.show || null">
    <h5><Icon name="doc" :size="14" /> <span data-no-i18n>{{ what }}</span> <small v-if="doc.state === 'ready' && can && doc.show === 'editor'">여기서 바로 고칠 수 있어요 · 고친 것은 저절로 저장돼요</small></h5>
    <p v-if="doc.state === 'drafting'" class="line shimmer-text" data-testid="work-document-drafting">에이전트의 초안을 기다리고 있어요 — 다 쓰면 여기에 열려요.</p>
    <template v-else-if="doc.state === 'ready'">
      <div v-if="doc.show === 'editor'" ref="frame" class="frame" :class="{ big }" @keydown.esc="big && ($event.stopPropagation(), (big = false))">
        <OfficeEditorFrame ref="editor" :key="url" v-model:maximized="big" :file-url="url" :name="doc.file.name" :read-only="!can" :auto-save="can" quiet-save @saved="saved" />
      </div>
      <video v-else-if="doc.show === 'video'" class="media" controls playsinline preload="metadata" :src="doc.file.url" :aria-label="doc.file.name" />
      <audio v-else-if="doc.show === 'audio'" class="audio" controls preload="metadata" :src="doc.file.url" :aria-label="doc.file.name" />
      <img v-else-if="doc.show === 'image'" class="media" :src="doc.file.url" :alt="doc.file.name">
      <DownloadButton v-else class="chip" :label="`${doc.file.name} 내려받기`" :source="{ url: doc.file.url, name: doc.file.name }"><Icon name="doc" :size="15" /><span data-no-i18n>{{ doc.file.name }}</span></DownloadButton>
    </template>
    <p v-else-if="closed" class="line">이 단계는 파일을 남기지 않았어요.</p>
    <p v-else-if="doc.state === 'failed'" class="line" data-testid="work-document-failed">초안을 쓰다 멈췄어요. 다시 쓰게 하거나, 만들어 둔 파일을 올려 주세요.</p>
    <p v-else-if="doc.writes" class="line">아직 초안이 없어요. 에이전트가 앞 단계의 내용으로 초안을 쓸 수 있어요.</p>
    <p v-else class="line" data-testid="work-document-nowriter">이 형식은 에이전트가 초안을 쓰지 않아요 — 파일을 올려 주세요.</p>
    <div v-if="!closed && doc.state !== 'drafting'" class="acts">
      <button v-if="doc.writes && doc.state !== 'ready'" type="button" class="b main press" :aria-disabled="can ? null : 'true'" :disabled="!!busy" data-testid="work-document-write" @click="write">{{ busy === 'write' ? '쓰는 중…' : doc.state === 'failed' ? '다시 쓰기' : '초안 쓰기' }}</button>
      <button type="button" class="b press" :class="{ main: !doc.writes && doc.state !== 'ready' }" :aria-disabled="can ? null : 'true'" :disabled="!!busy" data-testid="work-document-upload" @click="pick">{{ busy === 'upload' ? '올리는 중…' : doc.state === 'ready' ? '다른 파일로 바꾸기' : '파일 올리기' }}</button>
      <input ref="picker" type="file" hidden :accept="accept" data-testid="work-document-file" @change="upload">
    </div>
    <p v-if="err" class="err" role="alert" data-testid="work-document-error">{{ err }}</p>
  </section>
</template>

<style scoped>
.sd { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
h5 { margin: 0 6px; font-size: 13px; font-weight: 600; color: var(--text-secondary); display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
h5 small { font-weight: 400; color: var(--text-tertiary); font-size: 12px; }
.line { margin: 0 6px; font-size: 14px; line-height: 1.5; color: var(--text-primary); }
.frame { height: min(68vh, 620px); border-radius: 18px; overflow: hidden; border: 1px solid var(--hairline); background: #fff; display: flex; }
.frame.big { position: fixed; inset: 10px; width: auto; height: auto; margin: 0; padding: 0; z-index: 210; box-shadow: var(--shadow-card); }
.frame > * { flex: 1; min-width: 0; }
/* (the document is part of the step: there is nothing to close) */
.frame :deep(.bar .close) { display: none; }
.media { width: 100%; max-height: 60vh; border-radius: 18px; background: #000; object-fit: contain; }
img.media { background: var(--field-bg); }
.audio { width: 100%; }
.chip { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border-radius: 18px; background: var(--field-bg); color: var(--text-primary); font-size: 13px; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.b { height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled, .b[aria-disabled="true"] { opacity: .5; }
.b[aria-disabled="true"] { cursor: help; }
.err { margin: 0 6px; color: var(--color-error, #e5484d); font-size: 13px; }
</style>

<script setup>
// One file's content, shared by the agent workroom and the shared-folder preview: text and code
// (editable when the host allows it), markdown, CSV, images, video, audio, and office documents /
// CAD / design / media in their editors (IeumOffice read-only, ArtCraft). The host supplies the
// bytes: `text` for text files, `url` for media (same-origin is fine), and `editorUrl()` for the
// editors, which load from storage (a published copy). editorUrl() may answer {url, editable}: an
// editable office document opens for editing and saves itself (OfficeEditorFrame autoSave) —
// 'office-saved' hands the host each saved copy, flush() saves what is left before closing.
// 「내려받기」 is the host's (its header: FilePreview · the workroom · a meeting's stage — spec file-download): the editors inside keep
// theirs out of the way, so a screen has one.
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { safeMarkdown } from '../../safeMarkdown.js'
import OfficeEditorFrame from '../OfficeEditorFrame.vue'
import CraftEditorFrame from '../CraftEditorFrame.vue'
import { viewOf, baseName, highlight, parseCsv } from '../folders/fileKind.js'
// a Markdown file's YAML front matter (a SKILL.md's name · description): a small table above the body, not a rule and a bold heading
import { splitFrontMatter } from '../../frontMatter.js'
// a TIFF (a fax): drawn by the app, page by page (loaded only when one is shown)
const TiffView = defineAsyncComponent(() => import('../TiffView.vue'))

const props = defineProps({
  path: { type: String, required: true },
  text: { type: String, default: null },       // contents of a text file
  url: { type: String, default: '' },          // media the browser loads directly
  editorUrl: { type: Function, default: null }, // async () => storage URL for office / ArtCraft editors
  editable: { type: Boolean, default: false },  // text files: edit in place (emit 'save')
  mode: { type: String, default: 'preview' },   // 'preview' | 'edit' (text files)
  dark: { type: Boolean, default: false },
})
const emit = defineEmits(['save', 'dirty', 'office-saved', 'office-edited'])

const view = computed(() => {
  const v = viewOf(props.path)
  // SVG and PSD open in VectorCraft / PhotoCraft; a light <img> is enough for the others
  if (v === 'image' && /\.(svg|psd)$/i.test(props.path)) return 'craft'
  if (v === 'image' && /\.tiff?$/i.test(props.path)) return 'tiff'
  return v === 'none' && props.text != null ? 'text' : v
})
const isText = computed(() => ['markdown', 'code', 'text', 'csv'].includes(view.value))
const draft = ref('')
watch(() => [props.path, props.text], () => { draft.value = props.text ?? '' }, { immediate: true })
const dirty = computed(() => isText.value && draft.value !== (props.text ?? ''))
watch(dirty, (d) => emit('dirty', d))
const editing = computed(() => props.editable && isText.value && (props.mode === 'edit' || ['code', 'text'].includes(view.value)))
function onKey(e) { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (dirty.value) emit('save', draft.value) } }

const md = computed(() => (view.value === 'markdown' ? splitFrontMatter(draft.value) : { meta: null, body: '' }))
// (a folder's Markdown is anyone's text: only plain document elements reach the page — safeMarkdown.js)
const html = computed(() => (view.value === 'markdown' ? safeMarkdown(md.value.body, { breaks: false }) : ''))
const codeLines = computed(() => draft.value.replace(/\n$/, '').split('\n'))
const csv = computed(() => (view.value === 'csv' ? parseCsv(draft.value) : []))
const lines = computed(() => Math.max(1, draft.value.split('\n').length))

// office documents and ArtCraft files: ask the host for a storage URL once per file
const frameUrl = ref('')
const frameErr = ref('')
const writable = ref(false)
const oef = ref(null)
watch(() => [props.path, view.value], async () => {
  frameUrl.value = ''; frameErr.value = ''; writable.value = false
  if (!['office', 'craft'].includes(view.value)) return
  try {
    const r = props.editorUrl ? await props.editorUrl() : props.url
    writable.value = view.value === 'office' && !!r?.editable
    frameUrl.value = typeof r === 'string' ? r : r?.url || ''
  } catch (e) { frameErr.value = `편집기로 열 파일을 준비하지 못했어요: ${e.message}` }
}, { immediate: true })
const flush = (ms) => (oef.value?.flush ? oef.value.flush(ms) : Promise.resolve({ saved: false, clean: true }))
defineExpose({ draft, dirty, flush, writable })
</script>

<template>
  <div class="fv" :class="[view, { dark }]">
    <template v-if="view === 'office' || view === 'craft'">
      <p v-if="frameErr" class="none">{{ frameErr }}</p>
      <p v-else-if="!frameUrl" class="none">여는 중…</p>
      <OfficeEditorFrame v-else-if="view === 'office'" ref="oef" class="frame" :file-url="frameUrl" :name="baseName(path)" :read-only="!writable" :auto-save="writable" :download="false"
        @saved="(e) => emit('office-saved', e)" @edited="(v) => emit('office-edited', v)" />
      <CraftEditorFrame v-else class="frame" :file-url="frameUrl" :name="baseName(path)" :download="false" />
    </template>
    <div v-else-if="editing" class="ed">
      <pre class="gut">{{ Array.from({ length: lines }, (_, i) => i + 1).join('\n') }}</pre>
      <textarea v-model="draft" class="code" spellcheck="false" @keydown="onKey" />
    </div>
    <div v-else-if="view === 'markdown'" class="mdv">
      <table v-if="md.meta?.length" class="fm" data-test="md-front-matter" aria-label="머리말">
        <tbody><tr v-for="([k, v], i) in md.meta" :key="i"><th data-no-i18n>{{ k }}</th><td :class="{ nm: k === 'name' }" data-no-i18n>{{ v }}</td></tr></tbody>
      </table>
      <div v-html="html" />
    </div>
    <div v-else-if="view === 'code' || view === 'text'" class="codev">
      <div v-for="(l, i) in codeLines" :key="i" class="ln"><span class="no">{{ i + 1 }}</span><span class="tx" v-html="view === 'code' ? highlight(l) : l.replace(/&/g, '&amp;').replace(/</g, '&lt;')" /></div>
    </div>
    <div v-else-if="view === 'csv'" class="tbl">
      <table><thead><tr><th v-for="(h, i) in csv[0]" :key="i">{{ h }}</th></tr></thead>
        <tbody><tr v-for="(r, i) in csv.slice(1)" :key="i"><td v-for="(c, j) in r" :key="j">{{ c }}</td></tr></tbody></table>
    </div>
    <div v-else-if="view === 'image'" class="media checker"><img :src="url" :alt="baseName(path)" /></div>
    <TiffView v-else-if="view === 'tiff'" :key="url" class="tiffv" mode="inline" :src="url" :name="baseName(path)" />
    <div v-else-if="view === 'video'" class="media blk"><video :src="url" controls /></div>
    <div v-else-if="view === 'audio'" class="media"><audio :src="url" controls /></div>
    <p v-else class="none">미리 볼 수 없는 형식이에요. '원본' 으로 받아 보세요.</p>
  </div>
</template>

<style scoped>
.fv { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; overflow: auto; background: #fff; color: #1f2328;
  /* the page is white in every theme: a document's links take the light surface's family (the dark theme's pale link would vanish on it —
     styles/base.css 「links」) */
  --link: var(--link-on-light); --link-visited: var(--link-on-light-visited); --link-hover: var(--link-on-light-hover); }
.fv.office, .fv.craft { overflow: hidden; }
.frame { flex: 1; }
.frame :deep(.bar .name), .frame :deep(.bar .ic) { display: none; }
.ed { flex: 1; min-height: 0; display: flex; overflow: auto; }
.gut { margin: 0; padding: 12px 8px 12px 12px; text-align: right; color: #a9a9a2; font: 12.5px/1.6 "SF Mono", Menlo, monospace; user-select: none; background: #fafaf8; }
.code { flex: 1; border: 0; outline: 0; resize: none; padding: 12px 14px; font: 12.5px/1.6 "SF Mono", Menlo, monospace; white-space: pre; overflow: visible; min-height: 100%; color: inherit; background: transparent; }
.mdv { padding: 26px 40px; max-width: 920px; font-size: 15px; line-height: 1.75; }
.mdv :deep(h1) { font-size: 26px; margin: 4px 0 14px; padding-bottom: 10px; border-bottom: 1px solid rgba(127, 127, 127, .25); }
.mdv :deep(h2) { font-size: 19px; margin: 24px 0 8px; }
.mdv :deep(code) { padding: 1px 6px; border-radius: 6px; background: rgba(127, 127, 127, .14); font-size: .9em; }
.mdv :deep(pre) { padding: 14px 16px; border-radius: 10px; background: rgba(127, 127, 127, .12); overflow: auto; }
.mdv :deep(pre code) { background: none; padding: 0; }
.mdv :deep(table) { border-collapse: collapse; } .mdv :deep(th), .mdv :deep(td) { border: 1px solid rgba(127, 127, 127, .3); padding: 6px 12px; }
/* the front matter: keys and values, small, above the body (as GitHub shows it) */
.mdv .fm { width: 100%; margin: 0 0 20px; border-collapse: separate; border-spacing: 0; border: 1px solid rgba(127, 127, 127, .25); border-radius: 10px; overflow: hidden; background: rgba(127, 127, 127, .06); font-size: 13px; line-height: 1.55; }
.mdv .fm th, .mdv .fm td { border: 0; padding: 7px 12px; vertical-align: top; text-align: left; }
.mdv .fm tr + tr th, .mdv .fm tr + tr td { border-top: 1px solid rgba(127, 127, 127, .16); }
.mdv .fm th { width: 1%; white-space: nowrap; font: 500 12px/1.65 "SF Mono", Menlo, monospace; color: #6e7781; opacity: 1; }
.mdv .fm td { white-space: pre-line; overflow-wrap: anywhere; color: inherit; }
.mdv .fm td.nm { font-weight: 600; }
.codev { padding: 12px 0; font: 12.5px/1.7 "SF Mono", Menlo, monospace; }
.ln { display: flex; white-space: pre; }
.no { flex: none; width: 46px; padding-right: 12px; text-align: right; color: #a9a9a2; user-select: none; }
.tx :deep(.k) { color: #cf222e; font-style: normal; } .tx :deep(.s) { color: #0a3069; font-style: normal; } .tx :deep(.c) { color: #6e7781; font-style: italic; } .tx :deep(.n) { color: #0550ae; font-style: normal; }
.tbl { padding: 16px; }
table { border-collapse: collapse; font-size: 13.5px; }
th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid rgba(127, 127, 127, .25); white-space: nowrap; }
th { font-weight: 600; opacity: .7; font-size: 12.5px; }
.media { flex: 1; min-height: 0; display: grid; place-items: center; padding: 20px; }
.media img, .media video { max-width: 100%; max-height: 100%; border-radius: 8px; }
.tiffv { flex: 1; min-height: 0; padding-top: 12px; background: #eef0f3; }
.checker { background: repeating-conic-gradient(rgba(127 127 127 / .12) 0 25%, transparent 0 50%) 0 0 / 20px 20px; }
.blk { background: #111; }
.none { margin: auto; padding: 24px; opacity: .65; font-size: 14px; }
/* the workroom's dark theme (agent-share) */
.fv.dark { background: #1b1d24; color: #d8dbe2; --link: var(--link-on-dark); --link-visited: var(--link-on-dark-visited); --link-hover: var(--link-on-dark-hover); }
.fv.dark .gut { background: #191b21; color: #5d6370; }
.fv.dark .tx :deep(.k) { color: #ff7b72; } .fv.dark .tx :deep(.s) { color: #a5d6ff; } .fv.dark .tx :deep(.c) { color: #8b949e; } .fv.dark .tx :deep(.n) { color: #79c0ff; }
.fv.dark .mdv :deep(h1), .fv.dark .mdv :deep(h2) { color: #8ab4ff; }
.fv.dark .mdv .fm th { color: #8b949e; }
</style>

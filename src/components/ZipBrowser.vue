<script setup>
// A ZIP as a folder (2026-12-09 사용자: 「이거 하나의 폴더처럼 이렇게 눌러서 보면 안쪽의 내용을 우리가 열어서 압축이 풀린 폴더에 대한 그 파일 열어보기
// 라든지 이런 것들이 가능해야」 — change openspec/changes/zip-as-folder): the archive's list (the server reads its central directory only —
// routes/zip.js), the way back (자료 묶음.zip › 견적 › 도면), its folders then its files; a folder pressed goes in, a file pressed opens here
// in the viewer the app has for it (components/files/FileView.vue — the shared folder's preview): a text · CSV · Markdown read as text (UTF-8,
// else CP949), a picture · sound · video in place, a document in IeumOffice read only (nothing inside the archive is changed), anything
// else 「내려받기」 that file only. ‹ goes back to the list. Where it is: a mail's attachment, a file card, a shared folder's file — `from`;
// the server checks the person's access to that original on every request.
// What is not opened says why: a password (암호가 걸린 압축 파일이에요), a path that climbs out of the archive, a link, a file too large or one
// that grows too much (a zip bomb), a damaged one.
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import DownloadButton from './DownloadButton.vue'
import FileView from './files/FileView.vue'
import { api } from '../api.js'
import { BASE } from '../base.js'
import { kindOf, kindLabel, fmtSize } from './folders/fileKind.js'
import { zipTree, zipAt, blockedOf, whyText, viewKind, decodeText, parentOf } from '../zipView.js'

const props = defineProps({
  from: { type: Object, required: true },
  name: { type: String, default: '' },
  dark: { type: Boolean, default: false },
  // inside another sheet (a shared folder's preview): no title of its own
  embedded: { type: Boolean, default: false },
})
const emit = defineEmits(['opened'])

const list = ref(null)
const err = ref('')
const at = ref('')
const opened = ref(null) // {path, name, kind, size, url, download, text, err, busy, why}
const tree = computed(() => zipTree(list.value?.entries || []))
const here = computed(() => zipAt(tree.value, at.value))
const blocked = computed(() => blockedOf(list.value?.entries || []))
const showBlocked = ref(false)
const zipName = computed(() => list.value?.name || props.name || '압축 파일')
const page = (u) => (u ? `${BASE}/api${u}` : '')

let seq = 0
async function load() {
  const my = ++seq
  list.value = null; err.value = ''; opened.value = null; at.value = ''
  try {
    const r = await api('/zip/list', { method: 'POST', body: { from: props.from } })
    if (my === seq) list.value = r
  } catch (e) { if (my === seq) err.value = e.message || '압축 파일을 열지 못했어요.' }
}
watch(() => JSON.stringify(props.from), load, { immediate: true })
watch(() => here.value.moved, (m) => { if (m) at.value = here.value.path })

const go = (p) => { opened.value = null; at.value = p || '' }
// a file pressed: its viewer here (a damaged or locked one says why, before anything is shown)
async function open(f) {
  const kind = viewKind(f.name)
  const o = { path: f.path, name: f.name, size: f.size, kind, why: f.why || '', url: '', download: '', text: null, err: '', busy: true }
  opened.value = o
  emit('opened', f.path)
  if (f.why) { o.busy = false; o.err = whyText(f.why, list.value?.limits); opened.value = { ...o }; return }
  try {
    const r = await api('/zip/link', { method: 'POST', body: { from: props.from, path: f.path } })
    if (opened.value?.path !== f.path) return
    const next = { ...o, url: page(r.url), download: page(r.download), busy: kind === 'text' && !r.textTooLarge }
    if (kind === 'text' && r.textTooLarge) next.kind = 'none'
    opened.value = next
    if (next.busy) {
      const res = await fetch(next.url, { cache: 'no-store' })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '파일을 가져오지 못했어요.')
      const text = decodeText(new Uint8Array(await res.arrayBuffer()))
      if (opened.value?.path === f.path) opened.value = { ...opened.value, text, busy: false }
    }
  } catch (e) { if (opened.value?.path === f.path) opened.value = { ...opened.value, busy: false, err: e.message || '파일을 열지 못했어요.' } }
}
// a document's editor (IeumOffice · ArtCraft) loads from storage: a private copy of that file for me, read only
const editorUrl = async () => (await api('/zip/editor', { method: 'POST', body: { from: props.from, path: opened.value.path } })).url
const back = () => { const p = opened.value?.path; opened.value = null; if (p) at.value = parentOf(p) }
const dlSource = computed(() => ({ url: opened.value?.download || '', name: opened.value?.name || '' }))
const label = (f) => kindLabel[kindOf(f.name)] || 'FILE'
const countText = (n) => `파일 ${n}개`
// Esc: the file first (back to the list), then whoever holds this (the sheet)
defineExpose({ back, opened })
onBeforeUnmount(() => { seq++ })
</script>

<template>
  <div class="zb" :class="{ dark, embedded }" data-test="zip-browser" :data-path="here.path" :data-state="err ? 'error' : list ? 'ready' : 'loading'">
    <p v-if="err" class="msg err" role="alert" data-test="zip-error"><Icon name="alert" :size="15" /><span>{{ err }}</span></p>
    <p v-else-if="!list" class="msg wait shimmer-text" data-test="zip-loading">압축 파일 안을 살펴보는 중…</p>

    <template v-else-if="!opened">
      <!-- the way back: the archive › a folder › … (sideways on a phone when long) -->
      <nav class="crumbs" aria-label="압축 파일 안 경로" data-test="zip-crumbs">
        <template v-for="(c, i) in here.crumbs" :key="c.path">
          <Icon v-if="i" name="chevron" :size="11" class="sep" />
          <button v-if="i < here.crumbs.length - 1" class="crumb press" :data-test="i ? 'zip-crumb' : 'zip-crumb-top'" :data-path="c.path" @click="go(c.path)">
            <span data-no-i18n>{{ i ? c.name : zipName }}</span>
          </button>
          <b v-else class="crumb now" aria-current="location" data-test="zip-crumb-now"><span data-no-i18n>{{ i ? c.name : zipName }}</span></b>
        </template>
      </nav>
      <p v-if="list.encrypted" class="msg lock" data-test="zip-encrypted"><Icon name="lock" :size="15" /><span>암호가 걸린 압축 파일이에요. 암호가 걸린 파일은 앱에서 열 수 없어요 — 내려받아 암호를 넣고 풀어 주세요.</span></p>
      <p v-if="!here.path" class="sum" data-test="zip-summary">{{ countText(list.count) }} · 풀면 {{ fmtSize(list.total) }}<template v-if="list.skipped"> · 맥이 넣은 숨은 파일 {{ list.skipped }}개는 뺐어요</template></p>

      <ul class="rows" role="list">
        <li v-for="f in here.folders" :key="`d:${f.path}`">
          <button class="row folder press" data-test="zip-folder" :data-path="f.path" :aria-label="`${f.name} 폴더 · ${countText(f.count)}`" @click="go(f.path)">
            <span class="ic fold"><Icon name="folder" :size="17" /></span>
            <span class="nm" data-no-i18n>{{ f.name }}</span>
            <small class="meta">{{ countText(f.count) }}</small>
            <Icon name="chevron" :size="13" class="go" />
          </button>
        </li>
        <li v-for="f in here.files" :key="`f:${f.path}`">
          <button class="row file press" :class="{ off: !!f.why }" data-test="zip-file" :data-path="f.path" :data-why="f.why || null" @click="open(f)">
            <span class="ic" :class="kindOf(f.name)">{{ label(f) }}</span>
            <span class="nmw">
              <span class="nm" data-no-i18n>{{ f.name }}</span>
              <small v-if="f.why" class="why" data-test="zip-why">{{ whyText(f.why, list.limits) }}</small>
            </span>
            <small class="meta">{{ fmtSize(f.size) }}</small>
          </button>
        </li>
      </ul>
      <p v-if="!here.folders.length && !here.files.length" class="msg calm" data-test="zip-empty">{{ here.path ? '빈 폴더예요.' : '비어 있는 압축 파일이에요.' }}</p>

      <!-- names refused as paths (they climb out, start at a root…): never files of this folder — shown apart -->
      <section v-if="!here.path && blocked.length" class="blocked" data-test="zip-blocked">
        <button class="bhead press" :aria-expanded="showBlocked" @click="showBlocked = !showBlocked">
          <Icon name="alert" :size="14" /><span>열지 않는 항목 {{ blocked.length }}개</span><Icon name="chevron" :size="12" class="go" :class="{ open: showBlocked }" />
        </button>
        <ul v-if="showBlocked" class="brows">
          <li v-for="b in blocked" :key="b.path" data-test="zip-blocked-item" :data-why="b.why"><code data-no-i18n>{{ b.path }}</code><small>{{ whyText(b.why, list.limits) }}</small></li>
        </ul>
      </section>
    </template>

    <!-- a file inside, in its viewer -->
    <section v-else class="entry" data-test="zip-entry" :data-kind="opened.kind" :data-path="opened.path">
      <header class="ehd">
        <button class="eback press" aria-label="목록으로" data-test="zip-back" @click="back"><Icon name="back" :size="16" /></button>
        <span class="ic sm" :class="kindOf(opened.name)">{{ label(opened) }}</span>
        <span class="ettl"><b data-no-i18n>{{ opened.name }}</b><small><span data-no-i18n>{{ zipName }}</span> 안 · 읽기 전용</small></span>
        <DownloadButton v-if="opened.download" class="edl" data-test="zip-download" :source="dlSource" />
      </header>
      <div class="ebody">
        <p v-if="opened.err" class="msg err" role="alert" data-test="zip-entry-error"><Icon name="alert" :size="15" /><span>{{ opened.err }}</span></p>
        <p v-else-if="opened.busy" class="msg wait shimmer-text">여는 중…</p>
        <div v-else-if="opened.kind === 'none'" class="msg calm nofmt" data-test="zip-no-viewer">
          <span>{{ viewKind(opened.name) === 'text' ? '너무 커서 미리 보지 않아요' : '앱 안에서 열지 않는 형식이에요' }}</span>
          <DownloadButton class="dlbig" :source="dlSource" />
        </div>
        <FileView v-else :key="opened.path" class="fvw" :path="opened.name" :text="opened.kind === 'text' ? opened.text : null" :url="opened.url"
          :editor-url="['office', 'craft'].includes(opened.kind) ? editorUrl : null" :dark="dark" mode="preview" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.zb { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; color: var(--text-primary); }
.msg { margin: 6px 2px; display: flex; align-items: flex-start; gap: 8px; font-size: 14px; line-height: 1.5; }
.msg.err { color: var(--color-error); }
.msg.lock { padding: 10px 12px; border-radius: 12px; background: var(--field-bg); color: var(--text-primary); }
.msg.calm, .msg.wait { color: var(--text-secondary); }
.crumbs { display: flex; align-items: center; gap: 4px; overflow-x: auto; white-space: nowrap; scrollbar-width: none; padding: 2px 0; }
.crumbs::-webkit-scrollbar { display: none; }
.crumb { flex: none; max-width: 60vw; overflow: hidden; text-overflow: ellipsis; padding: 6px 10px; border-radius: 9999px; font-size: 13.5px; background: var(--field-bg); color: var(--text-secondary); }
.crumb.now { background: var(--chip-bg); color: var(--text-primary); font-weight: 600; }
.sep { flex: none; color: var(--text-tertiary); }
.sum { margin: 0 2px; font-size: 12.5px; color: var(--text-secondary); }
.rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; overflow: auto; min-height: 0; }
.row { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 8px 12px; border-radius: 14px; text-align: left; background: var(--field-bg); }
.row:hover { background: var(--chip-bg); }
.row.off { opacity: .62; }
.ic { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; font-size: 10.5px; font-weight: 700; letter-spacing: .02em;
  background: rgba(127, 127, 127, .16); color: var(--text-secondary); }
.ic.fold { background: rgba(255, 196, 61, .22); color: #c68a00; }
.ic.xls { background: rgba(16, 124, 65, .16); color: #138a4c; } .ic.pdf { background: rgba(214, 69, 69, .15); color: #d64545; }
.ic.doc { background: rgba(43, 87, 154, .16); color: #2f62b4; } .ic.ppt { background: rgba(208, 68, 35, .15); color: #d04423; }
.ic.hwp { background: rgba(0, 150, 199, .15); color: #0a8fbf; } .ic.img { background: rgba(122, 90, 245, .15); color: #7a5af5; }
.ic.zip { background: rgba(120, 120, 120, .22); color: var(--text-primary); }
.ic.sm { width: 30px; height: 30px; border-radius: 9px; font-size: 9.5px; }
.nmw { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.nm { flex: 1; min-width: 0; font-size: 14.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nmw .nm { flex: none; }
.why { font-size: 12px; color: var(--text-secondary); }
.meta { flex: none; font-size: 12.5px; color: var(--text-secondary); }
.go { flex: none; color: var(--text-tertiary); transition: transform .2s; }
.go.open { transform: rotate(90deg); }
.blocked { border-radius: 14px; background: var(--field-bg); padding: 4px 6px; }
.bhead { width: 100%; display: flex; align-items: center; gap: 8px; padding: 8px 6px; font-size: 13.5px; color: var(--text-secondary); }
.bhead span { flex: 1; text-align: left; }
.brows { list-style: none; margin: 0; padding: 0 6px 8px; display: flex; flex-direction: column; gap: 6px; }
.brows li { display: flex; flex-direction: column; gap: 2px; font-size: 12.5px; }
.brows code { overflow-wrap: anywhere; font-size: 12px; }
.brows small { color: var(--text-secondary); }
.entry { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
.ehd { flex: none; display: flex; align-items: center; gap: 8px; min-width: 0; }
.eback { flex: none; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); }
.ettl { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ettl b { font-size: 14.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ettl small { font-size: 12px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.edl { flex: none; height: 36px; padding: 0 14px 0 11px; border-radius: 18px; background: var(--field-bg); font-size: 13.5px; white-space: nowrap; }
@media (max-width: 520px) { .edl { width: 36px; padding: 0; justify-content: center; } }
.ebody { flex: 1; min-height: 0; display: flex; flex-direction: column; border-radius: 14px; overflow: hidden; background: var(--field-bg); }
.fvw { flex: 1; min-height: 0; }
.nofmt { margin: auto; flex-direction: column; align-items: center; gap: 12px; padding: 24px; text-align: center; }
.dlbig { height: 40px; padding: 0 18px 0 14px; border-radius: 20px; background: var(--chip-bg); color: var(--text-primary); font-size: 14px; }
.ebody > .msg { margin: auto; padding: 24px; }
</style>

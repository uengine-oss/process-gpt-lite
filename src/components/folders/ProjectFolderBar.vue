<script setup>
// A project's folder above its conversation: the folder, the project's variation (its turns and its
// process steps work there) and 「반영」 — the variation's review screen in 폴더, where it is merged into main.
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import FIcon from './FIcon.vue'
import { api } from '../../api.js'
import { useApp } from '../../stores/app.js'
// a file of the app (a chat card, a received file, another folder's file — src/fileDrag.js) dropped on the bar goes into this folder's
// main, in my name (server lib/fileRefs.js dropInto) — the project's own files go in with 「반영」 instead
import { dragKind, itemsOf, zoneWords } from '../../fileDrag.js'
import { folders as F } from '../../foldersApi.js'
// a project started from a template (server lib/folders/templates.js): its own workspace, never merged whole — 「원본에 반영 요청」 sends
// the template files it fixed
import ProposeSheet from './ProposeSheet.vue'

const props = defineProps({ thread: Object })
const app = useApp()
const router = useRouter()
const f = computed(() => props.thread?.folder)
const v = computed(() => f.value?.variation)
const live = computed(() => v.value && ['open', 'ready', 'conflicted'].includes(v.value.status))
const tpl = computed(() => f.value?.template || null)
const proposing = ref(false)
function proposed(r) {
  proposing.value = false
  app.notice = { text: `업무 키트 「${f.value.name}」 주인에게 반영 요청을 보냈어요 · ${r.files.map((p) => p.split('/').pop()).join(', ')} · 결과물은 이 프로젝트에만 남아요` }
  refresh()
}
const state = computed(() => {
  if (tpl.value) {
    if (v.value?.status === 'open') return '에이전트가 작업하는 중'
    return v.value?.ahead ? `전용 작업 공간 · 바뀐 것 ${v.value.ahead}건` : '전용 작업 공간 · 바뀐 것 없음'
  }
  if (!v.value || !live.value) return '첫 작업 때 변형을 만들어요'
  if (v.value.status === 'open') return '에이전트가 작업하는 중'
  if (v.value.status === 'conflicted') return '반영하다 부딪친 곳이 있어요'
  return v.value.ahead ? `바뀐 것 ${v.value.ahead}건 · 반영 전` : '아직 바뀐 것 없음'
})
// the project's own folder (server lib/folders/projectFolder.js): no bar — its room's turns land in it at once; only a change that could not
// land (a merged fork changed the same file) shows, with where it is resolved
const own = computed(() => !!f.value?.own)
// (resolved on the folder screen, which merges: the project's owner's — a member is told in the room's chip)
const stuck = computed(() => own.value && !props.thread?.member && live.value && v.value.status !== 'open' && v.value.ahead > 0)
// what the project's own folder is built on and reads (picked on 새 프로젝트 — openspec/changes/project-start-pick-types): the work kit laid
// down as its base, and the knowledge · skills it reads (its reference slots, as this person may see them). Outputs stay in the project.
const sources = computed(() => (own.value && Array.isArray(f.value?.sources) ? f.value.sources : []))
const base = computed(() => (own.value ? f.value?.kit || null : null))
const SOURCE_WORD = { skill: '스킬', kit: '업무 키트', knowledge: '지식' }
const SOURCE_ICON = { skill: 'agent', kit: 'branch', knowledge: 'folder' }
const canMerge = computed(() => live.value && v.value.status !== 'open' && (v.value.ahead > 0 || v.value.status === 'conflicted'))
// the payload in the list can be older than the folder (merged in 폴더, a turn just committed)
async function refresh() {
  const id = props.thread?.id
  if (!id) return
  const r = await api(`/threads/${id}/folder`).catch(() => null)
  if (r) app.setThreadFolder(id, r.folder)
}
onMounted(refresh)
const over = ref(false)
let depth = 0
const isPgl = (e) => dragKind(e.dataTransfer?.types) === 'pgl'
function enter(e) { if (!isPgl(e)) return; e.preventDefault(); e.stopPropagation(); depth++; over.value = true }
function move(e) { if (!isPgl(e)) return; e.preventDefault(); e.stopPropagation(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy' }
function leave(e) { if (!isPgl(e)) return; if (--depth <= 0) { depth = 0; over.value = false } }
async function drop(e) {
  if (!isPgl(e)) return
  e.preventDefault(); e.stopPropagation(); depth = 0; over.value = false
  try {
    const r = await F.drop(f.value.slug, itemsOf(e))
    const done = r.items.filter((x) => x.ok), bad = r.items.filter((x) => !x.ok)
    app.notice = { text: [done.length ? `‘${f.value.name}’에 넣었어요 · ${done.map((x) => x.filed?.path).join(', ')}` : '', bad.map((x) => `${x.name || '파일'}: ${x.error}`).join(' · ')].filter(Boolean).join(' · ') }
  } catch (err) { app.notice = { text: err.message } }
}
watch(() => props.thread?.status, (s, was) => { if (was === 'working' && !s) refresh() })
</script>

<template>
  <div v-if="f && own && stuck" class="pfb glass-thin stuck" data-testid="project-folder-bar" data-test="project-landing">
    <FIcon name="branch" :size="15" />
    <small class="warn">프로젝트 지식에 넣지 못한 변경이 있어요 — 같은 파일이 달라졌어요</small>
    <button class="merge press" data-test="project-landing-open" title="같은 파일을 어느 쪽으로 둘지 골라 프로젝트 지식에 넣어요" @click="router.push(v.url)">
      <FIcon name="merge" :size="15" />충돌 풀기
    </button>
  </div>
  <div v-else-if="f && own && (sources.length || base)" class="pfb glass-thin srcs" data-test="project-source-bar">
    <button v-if="base" class="fold press" data-test="project-kit-base" :title="`${base.name} 열기`" @click="router.push(`/folders/${f.slug}`)">
      <FIcon name="branch" :size="17" /><small class="tk">업무 키트</small><b data-no-i18n>{{ base.name }}</b><small class="srcw2">바탕</small>
    </button>
    <template v-for="x in sources" :key="x.id">
      <!-- (an original this person may not read: its slot's name only, locked — spec folder-refs) -->
      <span v-if="x.locked" class="fold lockd" data-test="project-source-locked" title="볼 수 없는 참조예요"><FIcon name="lock" :size="16" /><b data-no-i18n>{{ x.label }}</b></span>
      <button v-else class="fold press" :data-type="x.type" :title="`${x.label} 열기`" @click="router.push(`/folders/${x.slug}`)">
        <FIcon :name="SOURCE_ICON[x.type] || 'folder'" :size="17" /><small class="tk" :class="x.type" data-test="project-source-type">{{ SOURCE_WORD[x.type] }}</small><b data-no-i18n>{{ x.label }}</b>
      </button>
    </template>
    <small class="srcw">{{ sources.length ? '참조는 읽기만 · ' : '' }}결과물은 이 프로젝트에</small>
  </div>
  <div v-else-if="f && own" hidden />
  <div v-else-if="f && tpl" class="pfb glass-thin tpl" data-testid="project-folder-bar" data-test="project-workspace-bar">
    <button class="fold press" :title="`업무 키트 ${f.name} 열기`" @click="router.push(`/folders/${f.slug}`)">
      <FIcon name="folder" :size="17" /><small class="tk">업무 키트</small><b data-no-i18n>{{ f.name }}</b>
    </button>
    <button class="var ws press" :disabled="!v" data-test="project-workspace-open" title="이 프로젝트의 작업 공간 보기" @click="v && router.push(v.url)">
      <FIcon name="branch" :size="15" />
      <small :class="{ busy: v?.status === 'open' }">{{ state }}</small>
    </button>
    <button class="merge press" :disabled="!v || v.status === 'open'" data-test="project-propose" title="업무 키트에서 온 파일 중 고친 것만 원본에 보내요" @click="proposing = true">
      <FIcon name="merge" :size="15" />원본에 반영 요청
    </button>
    <!-- (on the page itself: a glass bar is a containing block for fixed children — the sheet would sit inside it) -->
    <Teleport to="body"><ProposeSheet v-if="proposing && v" :slug="f.slug" :vid="v.id" @close="proposing = false" @done="proposed" /></Teleport>
  </div>
  <div v-else-if="f" class="pfb glass-thin" :class="{ over }" data-testid="project-folder-bar" @dragenter="enter" @dragover="move" @dragleave="leave" @drop="drop">
    <span v-if="over" class="dropword" data-test="project-folder-drop">{{ zoneWords('folder') }}</span>
    <button class="fold press" :title="`${f.name} 지식 열기`" @click="router.push(`/folders/${f.slug}`)">
      <FIcon :name="f.skill ? 'agent' : 'folder'" :size="17" /><small v-if="f.skill" class="tk sk" data-test="project-skill-mark">스킬</small><b data-no-i18n>{{ f.name }}</b>
    </button>
    <span class="var">
      <FIcon name="branch" :size="15" />
      <span v-if="live" class="br" data-no-i18n>{{ v.branch }}</span>
      <small :class="{ busy: v?.status === 'open', warn: v?.status === 'conflicted' }">{{ state }}</small>
    </span>
    <button class="merge press" :disabled="!canMerge" data-testid="project-merge" :title="canMerge ? '검토하고 원본에 반영해요' : '반영할 변경이 아직 없어요'" @click="router.push(v.url)">
      <FIcon name="merge" :size="15" />반영
    </button>
  </div>
</template>

<style scoped>
.pfb.over { position: relative; outline: 2.5px dashed rgba(42, 120, 214, .75); outline-offset: -2px; background: rgba(42, 120, 214, .1); }
.dropword { position: absolute; right: 12px; top: 50%; translate: 0 -50%; z-index: 2; padding: 5px 12px; border-radius: 11px; font-size: 13px; font-weight: 600; color: #fff; background: #2a78d6; pointer-events: none; }
.pfb { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; padding: 8px 8px 8px 14px; border-radius: 20px; margin-bottom: 4px; font-size: 13.5px; }
.fold { display: inline-flex; align-items: center; gap: 7px; min-width: 0; max-width: 100%; color: var(--text-primary); }
.fold b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.var { display: inline-flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 160px; color: var(--text-secondary); }
.br { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; max-width: 150px; }
.var small { font-size: 12.5px; white-space: nowrap; }
.var small.busy { color: var(--color-info); }
.var small.warn, .stuck small.warn { color: var(--color-attention, #d97706); }
.stuck small { font-size: 12.5px; min-width: 0; flex: 1 1 200px; }
.merge { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 14px; border-radius: 17px; margin-left: auto; background: #1d1d1f; color: #fff; font-size: 13.5px; font-weight: 500; flex: none; }
:root[data-theme="dark"] .merge { background: #f5f5f7; color: #1d1d1f; }
.merge:disabled { opacity: .35; cursor: default; }
.srcs { flex-wrap: wrap; row-gap: 4px; }
.lockd { color: var(--text-secondary); }
.srcw2 { color: var(--text-secondary); font-size: 12px; }
.tk.knowledge { background: rgba(226 169 59 / .18); color: #a06d10; }
:root[data-theme="dark"] .tk.knowledge { color: #f1c56a; }
.srcw { color: var(--text-secondary); font-size: 12.5px; margin-left: auto; white-space: nowrap; }
.tk { flex: none; padding: 1px 7px; border-radius: 8px; font-size: 11.5px; font-weight: 600; background: rgba(124 92 214 / .15); color: #6b4fc8; }
:root[data-theme="dark"] .tk { color: #c3b2ff; }
.var.ws { text-align: left; border-radius: 12px; padding: 4px 6px; margin: -4px 0; overflow: hidden; }
.var.ws small { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.var.ws:hover:not(:disabled) { background: var(--button-bg); color: var(--text-primary); }
/* phone: the folder on its own line, the state and 반영 under it (the branch name only on wide screens) */
@media (max-width: 560px) {
  .fold { flex-basis: 100%; }
  .br { display: none; }
}
</style>

<script setup>
// 휴지통 — 「휴지통 뒤지기」 (2026-11-30 사용자: 「지우면 실제 지우지는 말고 휴지통으로 들어가고 30일...」 · 「휴지통 뒤지는 기능도 있어야
// 하고..」). 폴더 탭의 「휴지통」: 내가 지운(소유한) 폴더 전체, 그리고 내가 편집할 수 있는 폴더마다 그 안에서 지운 파일 · 하위 폴더 — 이름으로
// 찾고, 폴더별로, 최근에 지운 것부터. 미리 보기(지우기 전 판, 읽기 전용) · 되살리기, 폴더 전체는 둘러보기 · 지금 영구 삭제(소유자, 한 번 더
// 묻고). slug: 그 폴더의 휴지통만(폴더 화면의 「휴지통」에서 옴). 서버 lib/folders/trash.js.
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../Icon.vue'
import FIcon from './FIcon.vue'
import ConfirmSheet from './ConfirmSheet.vue'
import { ago } from '../../foldersApi.js'
import { kindOf, kindLabel, fmtSize, baseName } from './fileKind.js'
import { trash as T, leftText } from './trashApi.js'

const props = defineProps({ slug: { type: String, default: '' } })
const emit = defineEmits(['preview'])
const router = useRouter()
const q = ref('')
const data = ref(null)        // {days, folders, groups}
const err = ref('')
const loading = ref(false)
const toast = ref(null)       // {text, to?}
let toastTimer = null
const say = (text, to = null) => { toast.value = { text, to }; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.value = null }, 9000) }
onBeforeUnmount(() => clearTimeout(toastTimer))

let seq = 0
async function load() {
  const n = ++seq
  loading.value = true
  try {
    const d = await T.browse({ q: q.value.trim(), folder: props.slug })
    if (n === seq) { data.value = d; err.value = '' }
  } catch (e) { if (n === seq) err.value = e.message } finally { if (n === seq) loading.value = false }
}
const opened = ref({})        // a trashed sub-folder's files, shown under it: item id → {files, rev} | 'loading'
let t
watch(q, () => { clearTimeout(t); t = setTimeout(load, 250) })
watch(() => props.slug, () => { opened.value = {}; load() }, { immediate: true })

const days = computed(() => data.value?.days ?? 30)
const folders = computed(() => data.value?.folders || [])
const groups = computed(() => (data.value?.groups || []).filter((g) => g.items.length || props.slug))
const empty = computed(() => data.value && !folders.value.length && !groups.value.some((g) => g.items.length))
const onlyName = computed(() => groups.value[0]?.folder?.name || props.slug)
const intro = computed(() => (days.value > 0
  ? `지운 지식과 파일은 ${days.value}일 동안 여기 있어요. 되살리면 지우기 전 그대로 돌아와요. 날이 지나면 지식 전체는 영구 삭제되고, 지식 안에서 지운 파일 · 하위 폴더는 이 목록에서만 빠져요 — 그 지식의 이력에는 계속 남아요.`
  : '지운 지식과 파일은 지울 때까지 여기 있어요. 되살리면 지우기 전 그대로 돌아와요.'))

// ---- a file or a sub-folder of a folder ----
async function toggleDir(g, it) {
  const o = { ...opened.value }
  if (o[it.id]) { delete o[it.id]; opened.value = o; return }
  o[it.id] = 'loading'; opened.value = o
  try { const r = await T.itemFiles(g.folder.slug, it.id); opened.value = { ...opened.value, [it.id]: r } } catch (e) { const x = { ...opened.value }; delete x[it.id]; opened.value = x; say(e.message) }
}
const busy = ref('')
// the version before it went, read only; a file item's preview offers 「되살리기」 (a file inside a trashed sub-folder: the sub-folder is restored from its row)
function previewItem(g, it, file = null) {
  emit('preview', { folder: { slug: g.folder.slug, name: g.folder.name }, file: { path: file?.path || it.path, size: file?.size ?? it.size }, ref: it.rev, refLabel: '휴지통 · 지우기 전 판',
    trash: { restore: !file && g.folder.role !== 'viewer' }, onRestore: () => restoreItem(g, it) })
}
async function restoreItem(g, it) {
  if (busy.value) return
  busy.value = it.id
  try {
    const r = await T.restoreItem(g.folder.slug, it.id)
    const what = r.kind === 'dir' ? `폴더 ‘${r.to}’ (파일 ${r.files}개)` : `‘${r.to}’`
    say(r.beside ? `원래 자리(‘${r.path}’)에 다른 것이 있어 옆에 되살렸어요 — ${what}` : `되살렸어요 — ${what}`,
      { path: `/folders/${g.folder.slug}`, query: r.kind === 'file' ? { file: r.to } : {} })
    await load()
  } catch (e) { say(e.message) } finally { busy.value = '' }
}

// ---- a whole folder in the trash (its owner) ----
const browsing = ref(null)    // {folder, files} | {folder, loading}
async function browseFolder(f) {
  browsing.value = { folder: f, loading: true, files: [] }
  try { const r = await T.folderTree(f.id); browsing.value = { folder: f, files: r.files } } catch (e) { browsing.value = null; say(e.message) }
}
function previewTrashed(f, file) {
  emit('preview', { folder: { slug: f.slug, name: f.name }, file: { path: file.path, size: file.size }, ref: 'trash', refLabel: '휴지통 · 읽기 전용', trash: { folderId: f.id, restore: false } })
}
async function restoreFolder(f) {
  if (busy.value) return
  busy.value = f.id
  try {
    const r = await T.restoreFolder(f.id)
    browsing.value = null
    say(r.renamed ? `‘${f.name}’ 지식을 되살렸어요 — 같은 이름의 지식이 생겨서 ‘${r.renamed}’ 로 바꿨어요` : `‘${f.name}’ 지식을 되살렸어요 — 구성원 · 설정 · 이력 그대로예요`, { path: `/folders/${r.folder.slug}` })
    await load()
  } catch (e) { say(e.message) } finally { busy.value = '' }
}
const purging = ref(null)     // {f, busy, error}
function askPurge(f) { purging.value = { f, busy: false, error: '' } }
async function purge() {
  const p = purging.value
  if (!p || p.busy) return
  p.busy = true; p.error = ''
  try {
    await T.purge(p.f.id)
    purging.value = null; browsing.value = null
    say(`‘${p.f.name}’ 지식을 영구 삭제했어요`)
    await load()
  } catch (e) { p.busy = false; p.error = e.message }
}
const purgeLines = (f) => [
  f.linked ? '이 Lite 에서 이 지식의 연결과 기록(구성원 · 변형 · 색인)을 지워요. 연결했던 저장소는 그대로예요.' : '지식의 파일과 이력, 구성원 · 변형 · 색인을 모두 지워요.',
  ...(f.variations ? [`다른 사람의 진행 중인 변형 ${f.variations}개도 함께 지워져요.`] : []),
  '채팅의 파일 카드와 메신저 공유가 가리키는 이 지식의 파일은 남겨 두어 그대로 열려요.',
  '되돌릴 수 없어요. 이 지식을 가리키던 다른 지식의 참조는 「원본에서 찾을 수 없음」이 돼요.',
]

function go(to) { toast.value = null; if (to) router.push(to) }
const kindClass = (it) => (it.kind === 'dir' ? 'folder' : kindOf(it.path))
</script>

<template>
  <div class="tv" data-test="trash-view">
    <p class="intro" data-test="trash-intro">{{ intro }}</p>
    <div v-if="slug" class="only glass-thin" data-test="trash-only">
      <Icon name="trash" :size="15" /><span class="ot">‘{{ onlyName }}’ 지식의 휴지통</span>
      <button class="tb press" data-test="trash-only-folder" @click="router.push(`/folders/${slug}`)">지식으로</button>
      <button class="tb press" data-test="trash-only-all" @click="router.replace({ query: { tab: 'trash' } })">모든 휴지통</button>
    </div>
    <label class="search glass">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20" /></svg>
      <input v-model="q" data-test="trash-search" placeholder="휴지통에서 이름으로 찾기" />
      <button v-if="q" class="clr" @click="q = ''">지우기</button>
    </label>

    <p v-if="err" class="empty">{{ err }}</p>
    <p v-else-if="!data" class="empty">휴지통을 여는 중…</p>
    <template v-else>
      <section v-if="folders.length" class="sec" data-test="trash-folders">
        <h2>지운 지식 <small>내가 소유한 지식 · {{ folders.length }}개</small></h2>
        <div v-for="f in folders" :key="f.id" class="trow glass" data-test="trash-folder" :data-id="f.id">
          <span class="fic folder" :class="{ linked: f.linked }"><FIcon :name="f.linked ? 'link' : 'folder'" :size="20" /></span>
          <span class="tm">
            <b data-no-i18n>{{ f.name }}</b>
            <small class="dots"><span data-no-i18n>{{ f.by.name || '나' }}</span><span>{{ ago(f.at) }} 지움</span><span class="left" data-test="trash-left">{{ leftText(f) }}</span></small>
            <small class="dots"><span>파일 {{ f.files.toLocaleString() }}개</span><span>구성원 {{ f.members }}명</span><span v-if="f.linked">연결형 — 저장소는 그대로예요</span></small>
          </span>
          <span class="acts">
            <button class="tb press" data-test="trash-folder-browse" @click="browseFolder(f)">둘러보기</button>
            <button class="tb dk press" data-test="trash-folder-restore" :disabled="busy === f.id" @click="restoreFolder(f)">되살리기</button>
            <button class="tb danger press" data-test="trash-folder-purge" @click="askPurge(f)">지금 영구 삭제</button>
          </span>
        </div>
      </section>

      <section v-for="g in groups" :key="g.folder.slug" class="sec" data-test="trash-group" :data-slug="g.folder.slug">
        <h2><router-link :to="`/folders/${g.folder.slug}`" class="gl" data-no-i18n>{{ g.folder.name }}</router-link> <small>지운 파일 · 폴더 {{ g.items.length }}개</small></h2>
        <template v-for="it in g.items" :key="it.id">
          <div class="trow glass" data-test="trash-item" :data-path="it.path" :data-kind="it.kind">
            <span class="fic" :class="kindClass(it)"><FIcon v-if="it.kind === 'dir'" name="folder" :size="18" /><template v-else>{{ kindLabel[kindOf(it.path)] }}</template></span>
            <span class="tm">
              <b data-no-i18n>{{ it.name }}</b>
              <small class="dots"><span v-if="it.dir" data-no-i18n>{{ it.dir }}/</span><span>{{ it.kind === 'dir' ? `폴더 · 파일 ${it.files}개` : fmtSize(Number(it.size)) }}</span></small>
              <small class="dots"><span data-no-i18n>{{ it.by }}</span><span>{{ ago(it.at) }} 지움</span><span class="left" data-test="trash-left">{{ leftText(it) }}</span></small>
            </span>
            <span class="acts">
              <button v-if="it.kind === 'file'" class="tb press" data-test="trash-item-preview" @click="previewItem(g, it)">미리 보기</button>
              <button v-else class="tb press" data-test="trash-item-open" :aria-expanded="!!opened[it.id]" @click="toggleDir(g, it)">{{ opened[it.id] ? '접기' : '안에 든 것' }}</button>
              <button class="tb dk press" data-test="trash-item-restore" :disabled="busy === it.id" @click="restoreItem(g, it)">되살리기</button>
            </span>
          </div>
          <div v-if="opened[it.id]" class="sub" data-test="trash-item-files">
            <p v-if="opened[it.id] === 'loading'" class="empty">여는 중…</p>
            <button v-for="file in opened[it.id].files || []" v-else :key="file.path" class="srow press" data-test="trash-item-file" :data-file="file.path" @click="previewItem(g, it, file)">
              <span class="fic sm" :class="kindOf(file.path)">{{ kindLabel[kindOf(file.path)] }}</span>
              <span class="sn" data-no-i18n>{{ file.path.slice(it.path.length + 1) }}</span>
              <small>{{ fmtSize(Number(file.size)) }}</small>
            </button>
          </div>
        </template>
        <p v-if="!g.items.length" class="empty">{{ q.trim() ? '찾는 이름이 이 지식의 휴지통에 없어요.' : '이 지식의 휴지통이 비어 있어요.' }}</p>
      </section>

      <div v-if="empty && !slug" class="first glass" data-test="trash-empty">
        <Icon name="trash" :size="28" />
        <b>{{ q.trim() ? '찾는 이름이 휴지통에 없어요' : '휴지통이 비어 있어요' }}</b>
        <span>{{ days > 0 ? `지식 화면에서 지운 파일 · 하위 폴더, 그리고 내가 지운 지식이 여기에 ${days}일 동안 모여요.` : '지식 화면에서 지운 파일 · 하위 폴더, 그리고 내가 지운 지식이 여기에 모여요.' }}</span>
      </div>
    </template>

    <!-- a trashed folder's files, read only -->
    <div v-if="browsing" class="veil" data-test="trash-browse" @click.self="browsing = null">
      <div class="box glass" role="dialog" :aria-label="browsing.folder.name">
        <header class="bh"><span class="fic folder sm"><FIcon name="folder" :size="15" /></span><span class="bt"><b data-no-i18n>{{ browsing.folder.name }}</b><small class="dots"><span>휴지통 · 읽기 전용</span><span>{{ leftText(browsing.folder) }}</span></small></span><button class="ic press" title="닫기" @click="browsing = null"><Icon name="close" :size="16" /></button></header>
        <div class="bb scroll">
          <p v-if="browsing.loading" class="empty">여는 중…</p>
          <p v-else-if="!browsing.files.length" class="empty">파일이 없는 폴더예요.</p>
          <button v-for="file in browsing.files" :key="file.path" class="srow press" data-test="trash-browse-file" :data-file="file.path" @click="previewTrashed(browsing.folder, file)">
            <span class="fic sm" :class="kindOf(file.path)">{{ kindLabel[kindOf(file.path)] }}</span>
            <span class="sn" data-no-i18n>{{ file.path }}</span>
            <small>{{ fmtSize(Number(file.size)) }}</small>
          </button>
        </div>
        <footer class="bf">
          <button class="tb danger press" @click="askPurge(browsing.folder)">지금 영구 삭제</button>
          <span class="sp" />
          <button class="tb dk press" data-test="trash-browse-restore" :disabled="busy === browsing.folder.id" @click="restoreFolder(browsing.folder)">되살리기</button>
        </footer>
      </div>
    </div>

    <ConfirmSheet v-if="purging" :title="`‘${purging.f.name}’ 지식을 지금 영구 삭제할까요?`" :lines="purgeLines(purging.f)" ok="영구 삭제" danger :busy="purging.busy" :error="purging.error"
      @ok="purge" @cancel="purging = null" />
    <Transition name="fade">
      <div v-if="toast" class="toast" data-test="trash-toast" role="status"><span>{{ toast.text }}</span><button v-if="toast.to" class="press" data-test="trash-toast-open" @click="go(toast.to)">열기</button></div>
    </Transition>
    <span v-if="loading" class="sr" aria-live="polite">찾는 중</span>
  </div>
</template>

<style scoped>
.tv { display: flex; flex-direction: column; gap: 12px; }
.intro { margin: 0; font-size: 13.5px; line-height: 1.6; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.only { display: flex; align-items: center; gap: 8px; padding: 8px 10px 8px 14px; border-radius: 16px; font-size: 13.5px; flex-wrap: wrap; }
.only .ot { flex: 1 1 160px; min-width: 0; font-weight: 500; overflow-wrap: anywhere; }
.search { display: flex; align-items: center; gap: 12px; height: 52px; padding: 0 18px 0 20px; border-radius: 26px; color: var(--text-secondary); }
.search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font-size: 16px; color: var(--text-primary); }
.search input::placeholder { color: var(--text-tertiary); }
.clr { font-size: 13px; color: var(--text-secondary); }
.sec { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
h2 { margin: 6px 4px 0; font-size: 15px; font-weight: 600; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
h2 small { font-size: 12.5px; font-weight: 400; color: var(--text-secondary); }
.gl { color: var(--text-primary); text-decoration: none; overflow-wrap: anywhere; }
.gl:hover { text-decoration: underline; }
.trow { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 18px; }
.tm { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.tm b { font-weight: 500; font-size: 15.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tm small { font-size: 12.5px; color: var(--text-secondary); overflow-wrap: anywhere; }
/* parts of a line, each its own words (the English mode translates them one by one), with 「 · 」 between */
.dots > span + span::before { content: ' · '; color: var(--text-tertiary); }
.left { color: #b06a0c; font-weight: 500; }
:root[data-theme="dark"] .left { color: #f0b45a; }
.acts { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.tb { height: 34px; padding: 0 13px; border-radius: 17px; font-size: 13px; font-weight: 500; background: var(--button-bg); color: var(--text-primary); display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.tb.dk { background: var(--ink); color: var(--ink-inverse); }
.tb.danger { color: #c8372d; }
:root[data-theme="dark"] .tb.danger { color: #ff8a80; }
.tb:disabled { opacity: .55; }
.fic { flex: none; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; font-size: 10.5px; font-weight: 700; color: #fff; background: #6b6b66; }
.fic.sm { width: 28px; height: 28px; border-radius: 8px; font-size: 9px; }
.fic.folder { background: #e2a93b; } .fic.folder.linked { background: #4a5f9a; }
.fic.hwp { background: #1f6fd1; } .fic.doc { background: #2b579a; } .fic.xls { background: #217346; } .fic.ppt { background: #c43e1c; } .fic.pdf { background: #d93025; } .fic.cad { background: #0b6f88; } .fic.vec { background: #c2570c; } .fic.img { background: #7b3fbf; } .fic.snd { background: #0f8a5f; } .fic.vid { background: #b0223c; } .fic.md { background: #3d4f6b; } .fic.code { background: #2d333b; }
.sub { display: flex; flex-direction: column; gap: 2px; margin: -2px 0 4px 54px; padding: 6px; border-left: 2px solid var(--hairline); }
.srow { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 40px; padding: 4px 8px; border-radius: 12px; text-align: left; font-size: 14px; }
@media (hover: hover) { .srow:hover { background: var(--cell-bg); } }
.sn { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.srow small { font-size: 12px; color: var(--text-secondary); white-space: nowrap; }
.empty { color: var(--text-secondary); font-size: 14px; padding: 6px 4px; margin: 0; }
.first { margin-top: 10px; border-radius: 22px; padding: 36px 24px; display: flex; flex-direction: column; align-items: center; gap: 10px; color: var(--text-secondary); text-align: center; word-break: keep-all; }
.first b { color: var(--text-primary); font-size: 17px; font-weight: 500; }
/* (under the file preview — FilePreview's veil is 40 — so a file opened from here shows above it) */
.veil { position: fixed; inset: 0; z-index: 38; background: rgba(20, 24, 32, .3); display: grid; place-items: center; padding: 24px; animation: fade-in .2s both; }
.box { width: min(620px, 100%); max-height: min(720px, 86vh); border-radius: 24px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 18px 60px rgba(0, 0, 0, .3); animation: pop-in .35s var(--spring) both; --regular-bg: var(--regular-solid-bg); }
.bh { display: flex; align-items: center; gap: 10px; min-height: 58px; padding: 8px 14px 8px 16px; border-bottom: 1px solid var(--hairline); flex: none; }
.bt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.bt b { font-size: 15.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bt small { font-size: 12.5px; color: var(--text-secondary); }
.ic { flex: none; width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; background: var(--button-bg); }
.bb { flex: 1; min-height: 0; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 2px; }
.bf { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-top: 1px solid var(--hairline); flex: none; }
.sp { flex: 1; }
.toast { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; z-index: 50; display: inline-flex; align-items: center; gap: 10px; max-width: min(92vw, 640px); padding: 12px 18px; border-radius: 14px; background: #1d1d1f; color: #f5f5f7; font-size: 14px; line-height: 1.5; word-break: keep-all; overflow-wrap: anywhere; }
.toast button { flex: none; padding: 3px 12px; border-radius: 10px; font-size: 13px; font-weight: 600; color: #fff; background: #2a78d6; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
/* a phone: each row's buttons go under its name, side by side; the folder's files come up from the bottom */
@media (max-width: 640px) {
  .trow { grid-template-columns: 36px minmax(0, 1fr); gap: 8px 12px; padding: 12px; }
  .trow .fic { width: 36px; height: 36px; }
  .trow .acts { grid-column: 1 / -1; justify-content: flex-start; }
  .acts .tb { flex: 1 1 auto; justify-content: center; }
  .sub { margin-left: 12px; }
  .veil { place-items: end stretch; padding: 0; }
  .box { width: 100%; max-height: 88vh; border-radius: 22px 22px 0 0; padding-bottom: env(safe-area-inset-bottom); }
  .toast { bottom: calc(16px + env(safe-area-inset-bottom)); }
}
</style>

<script setup>
// 폴더 목록(드라이브): 이름·구성원·최근 활동·변형 수·색인 상태, 그리고 색인 검색.
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Icon from '../Icon.vue'
import FIcon from './FIcon.vue'
import Avatar from './Avatar.vue'
import { folders as F, whoOf, indexLabel, ago } from '../../foldersApi.js'
import { kindOf, kindLabel, baseName, dirName } from './fileKind.js'
// a file of the app (a chat card, a received file, another folder's file — src/fileDrag.js) dropped on a folder's row goes into it
import { dragKind, dragging as draggedItems, itemsOf, zoneWords } from '../../fileDrag.js'
// 「내 PC 폴더 올리기」: only in the desktop app (its bridge picks a folder of this computer — src/desktopFolders.js), once the app is
// paired with this server for this person (pcLink); a browser says where
import SourceSheet from './SourceSheet.vue'
import { available as pcAvailable, bridge as pcBridge, pcLink, kitLine, pickErrorText } from '../../desktopFolders.js'
// 「템플릿」 (the owner's mark) or 「레인 템플릿」 (process lanes read it, never marked) — templateMark.js
import { templateBadge } from './templateMark.js'
import { desktopApp, runner, pairThis } from '../../localRunner.js'
// a folder of the computer dropped on the list (or on 「새 폴더」): a new folder by its name, its contents up once — previewed first
// (src/folderDrop.js, FolderDropSheet.vue); in the desktop app with its bridge it can instead become a 「내 PC 폴더」 (pickPcFolder)
import FolderDropSheet from './FolderDropSheet.vue'
// 휴지통 — 「휴지통 뒤지기」: my trashed folders and what was deleted in the folders I edit (server lib/folders/trash.js)
import TrashView from './TrashView.vue'
// 「＋ 스킬 추가」 beside 「새 지식」 — the same part as 설정 › 스킬 (openspec/changes/skill-size-no-limit — the user, 2026-12-10: 「스킬등록하는
// 버튼은 아직 반영이 안됐나?」): a skill folder or a ZIP of this computer becomes a skill folder of its own, which then opens
import SkillAdd from '../SkillAdd.vue'
import { compileRules, entriesOf, walk } from '../../folderDrop.js'
import { useApp } from '../../stores/app.js'

const emit = defineEmits(['preview'])
const router = useRouter()
const route = useRoute()
// 폴더 | 스킬 | 휴지통: skills are folders too (variations, 반영 요청, review), listed on their own; ?tab=trash&folder=<slug> is one folder's trash
const tab = computed(() => (route.query.tab === 'skills' ? 'skills' : route.query.tab === 'trash' ? 'trash' : 'folders'))
const skills = ref(null)
const skillFilter = ref('all')
async function loadSkills() { try { skills.value = await F.skills() } catch (e) { err.value = e.message } }
watch(tab, (t) => { if (t === 'skills' && !skills.value) loadSkills() }, { immediate: true })
const shownSkills = computed(() => (skills.value || []).filter((k) => skillFilter.value === 'all' || (skillFilter.value === 'mine' ? k.mine : k.visibility === 'tenant')))
async function openSkill(k) {
  try { router.push(`/folders/${k.folder?.slug || await F.openSkill(k.name)}`) } catch (e) { err.value = e.message }
}
const list = ref(null)
const err = ref('')
const q = ref('')
const hits = ref([])
const searching = ref(false)
const sheet = ref(null)        // 'new' | 'link'
const form = ref({ name: '', description: '', path: '', github: '' })
const busy = ref(false)
const formErr = ref('')

async function load() {
  try { list.value = await F.list() } catch (e) { err.value = e.message }
}
// a folder whose files are still coming from GitHub: the list follows it until it is done
const listPoll = setInterval(() => { if (list.value?.some((f) => f.origin?.running)) load() }, 2000)
onBeforeUnmount(() => clearInterval(listPoll))
const pc = ref(null)        // true: the desktop app can pick a folder here · false: a browser (or an app from before 0.2.5: oldApp)
const oldApp = !!desktopApp()
const app = useApp()
// (in the app: paired with this server for me — ready; on its way — linking; not — unpaired, with 「이 PC 연결하기」)
const link = computed(() => (pc.value ? pcLink(app.me?.user?.id) : null))
const pairing = ref(false)
async function pairHere() {
  if (pairing.value || !app.me) return
  pairing.value = true
  try { await pairThis(app.me) } catch (e) { runner.error = runner.error || e.message } finally { pairing.value = false }
}
const picked = ref(null)    // {pickId, label, preview} — the sheet is open
const picking = ref(false)
onMounted(async () => { load(); pc.value = await pcAvailable() })
async function pickPcFolder() {
  if (picking.value) return
  picking.value = true
  try {
    const r = await pcBridge()?.pick()
    if (r?.pickId) picked.value = r
    else if (r?.error) { dropNote.value = { text: pickErrorText(r.error) }; setTimeout(() => { dropNote.value = null }, 9000) }
  } catch (e) { dropNote.value = { text: e.message } } finally { picking.value = false }
}
// 「저장소 연결」 (a repository on this server's own disk): only where the server offers it to this person —
// an install for one company, its administrators (server: folders/service.js mayLink)
const canLink = ref(false)
// 「새 폴더」 from a GitHub address (server lib/folders/gitImport.js — off on a server that turned it off)
const canGithub = ref(true)
onMounted(async () => { try { const c = await F.caps(); canLink.value = !!c?.link; canGithub.value = c?.github !== false } catch { canLink.value = false } })

// 「GitHub 주소」 in 「새 폴더」: a pasted address is looked up at once (nothing is made) — the repository, its branch, private or not —
// and its name and description fill the fields the person has not typed in themselves; 「가져오기」 makes the folder and its screen
// shows the files coming
const gh = ref({ info: null, err: '', busy: false, needsToken: false })
const filled = { name: '', description: '' }       // what the repository filled in (never what the person typed)
const isGithubish = (v) => /^\s*((https?:\/\/)?(www\.)?github\.com\/|git@github\.com:)/i.test(String(v || ''))
let ghTimer = null
let ghSeq = 0
watch(() => form.value.github, () => {
  clearTimeout(ghTimer)
  if (sheet.value !== 'new') return
  if (!form.value.github.trim()) {
    ghSeq++
    gh.value = { info: null, err: '', busy: false, needsToken: false }
    if (form.value.name === filled.name) form.value.name = ''
    if (form.value.description === filled.description) form.value.description = ''
    filled.name = filled.description = ''
    return
  }
  ghTimer = setTimeout(peekGithub, 350)
})
// (a GitHub address pasted in the name goes where it belongs)
watch(() => form.value.name, (v) => { if (sheet.value === 'new' && canGithub.value && isGithubish(v) && !form.value.github.trim()) { form.value.github = v.trim(); form.value.name = '' } })
async function peekGithub() {
  const url = form.value.github.trim()
  if (!url) return null
  const seq = ++ghSeq
  gh.value = { ...gh.value, busy: true, err: '' }
  try {
    const info = await F.githubPeek(url)
    if (seq !== ghSeq) return null
    gh.value = { info, err: '', busy: false, needsToken: false }
    if (!form.value.name.trim() || form.value.name === filled.name) form.value.name = filled.name = info.name
    if (!form.value.description.trim() || form.value.description === filled.description) form.value.description = filled.description = info.description || ''
    return info
  } catch (e) {
    if (seq === ghSeq) gh.value = { info: null, err: e.message, busy: false, needsToken: !!e.needsToken }
    return null
  }
}
const fmtKb = (kb) => (kb >= 1024 * 1024 ? `${(kb / 1024 / 1024).toFixed(1).replace(/\.0$/, '')}GB` : kb >= 1024 ? `${Math.round(kb / 1024)}MB` : `${kb}KB`)
// the repository's facts, one per piece (each its own text — English mode translates them one by one). Its size is GitHub's: the whole
// history of every branch — what comes is the one commit (change folder-import-size-2g), so it says so
const ghFacts = computed(() => {
  const i = gh.value.info
  if (!i) return []
  return [i.private === true ? '비공개' : i.private === false ? '공개' : '', i.fromUrl ? `브랜치 ${i.branch} (주소의 브랜치)` : `브랜치 ${i.branch} (기본)`,
    i.sizeKb ? `이력 포함 약 ${fmtKb(i.sizeKb)}` : '', i.archived ? '보관된 저장소' : ''].filter(Boolean)
})
// what one import may take on this server (PRO_FOLDERS_IMPORT_MAX_MB — the probe says it)
const ghLimit = computed(() => (gh.value.info?.maxBytes ? fmtKb(Math.round(gh.value.info.maxBytes / 1024)) : ''))
const fromGithub = computed(() => sheet.value === 'new' && canGithub.value && !!form.value.github.trim())
// 「GitHub 와 동기화」 (server lib/folders/gitSync.js) or 「한 번 가져오기」: sync first when my own connection may push to it
const ghMode = ref('snapshot')
let modePicked = false
const pickMode = (m) => { ghMode.value = m; modePicked = true }
watch(() => gh.value.info, (i) => { if (!modePicked) ghMode.value = i?.syncable && i.canPush === true ? 'sync' : 'snapshot' })
const syncing = computed(() => fromGithub.value && !!gh.value.info?.syncable && ghMode.value === 'sync')
// 「GitHub 주소로 가져오기」 from a dropped folder that is a clone of a GitHub repository (FolderDropSheet's git line)
function dropToGithub(url) { newDrop.value = null; open('new', { github: url }) }

let t
watch(q, (v) => {
  clearTimeout(t)
  if (!v.trim()) { hits.value = []; return }
  t = setTimeout(async () => {
    searching.value = true
    try { hits.value = await F.search(v.trim()) } catch { hits.value = [] } finally { searching.value = false }
  }, 250)
})

function mark(text) {
  const k = q.value.trim()
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  if (!k) return esc(text)
  const i = String(text || '').toLowerCase().indexOf(k.toLowerCase())
  if (i < 0) return esc(text)
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + k.length)) + '</mark>' + esc(text.slice(i + k.length))
}
function open(kind, preset = {}) {
  sheet.value = kind
  form.value = { name: '', description: '', path: '', github: preset.github || '' }
  formErr.value = ''
  gh.value = { info: null, err: '', busy: false, needsToken: false }
  filled.name = filled.description = ''
  modePicked = false
  ghMode.value = 'snapshot'
}
async function submit() {
  busy.value = true; formErr.value = ''
  try {
    if (fromGithub.value && !gh.value.info && !(await peekGithub())) return
    const f = fromGithub.value
      ? await F.githubImport({ url: form.value.github.trim(), name: form.value.name.trim(), description: form.value.description.trim(), mode: syncing.value ? 'sync' : 'snapshot' })
      : sheet.value === 'new'
        ? await F.create({ name: form.value.name, description: form.value.description })
        : await F.link({ path: form.value.path, name: form.value.name || undefined, description: form.value.description || undefined })
    sheet.value = null
    router.push(`/folders/${f.slug}`)
  } catch (e) { formErr.value = e.message } finally { busy.value = false }
}
const idx = (f) => f.index_state || {}
// a folder row while files of the app are dragged over it: 「이 폴더에 넣기」 (a folder I edit), or why not
const over = ref(null)       // {slug, ok, words}
const dropNote = ref(null)   // {text, slug, path}
const canPut = (f) => ['owner', 'editor'].includes(f.role) && f.kind === 'managed'
const isPgl = (e) => dragKind(e.dataTransfer?.types) === 'pgl'
const fromIt = (f) => (draggedItems() || []).length > 0 && draggedItems().every((x) => x.src === 'folder' && x.slug === f.slug)
function rowOver(e, f) {
  if (!isPgl(e) || fromIt(f)) return
  e.preventDefault()
  const ok = canPut(f)
  if (e.dataTransfer) e.dataTransfer.dropEffect = ok ? 'copy' : 'none'
  if (over.value?.slug !== f.slug) over.value = { slug: f.slug, ok, words: ok ? zoneWords('folder') : f.kind !== 'managed' ? '넣을 수 없는 지식이에요' : '편집 권한이 있어야 넣을 수 있어요' }
}
function rowLeave(e, f) { if (over.value?.slug === f.slug && !e.currentTarget.contains(e.relatedTarget)) over.value = null }
async function rowDrop(e, f) {
  if (!isPgl(e)) return
  e.preventDefault()
  over.value = null
  if (!canPut(f)) { dropNote.value = { text: `‘${f.name}’에 넣으려면 편집 권한이 필요해요.` }; return }
  try {
    const r = await F.drop(f.slug, itemsOf(e))
    const done = r.items.filter((x) => x.ok), bad = r.items.filter((x) => !x.ok)
    dropNote.value = done.length
      ? { text: `‘${f.name}’에 넣었어요${done.length > 1 ? ` · ${done.length}개` : ''}${bad.length ? ` · ${bad.length}개는 못 넣었어요(${bad[0].error})` : ''}`, slug: f.slug, path: done[0].filed?.path }
      : { text: bad.map((x) => `${x.name || '파일'}: ${x.error}`).join(' · ') }
  } catch (err2) { dropNote.value = { text: err2.message } }
  setTimeout(() => { dropNote.value = null }, 9000)
}
const openDropped = () => { const n = dropNote.value; dropNote.value = null; if (n?.slug) router.push({ path: `/folders/${n.slug}`, query: n.path ? { file: n.path } : {} }) }

// ---- a folder of the computer dropped here: a new folder by its name ----
const comp = ref(false)          // a computer's files are being dragged over the list
let compDepth = 0
const isComp = (e) => dragKind(e.dataTransfer?.types) === 'files'
function compEnter(e) { if (!isComp(e) || tab.value !== 'folders') return; e.preventDefault(); compDepth++; comp.value = true }
function compOver(e) { if (!isComp(e) || tab.value !== 'folders') return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy' }
function compLeave(e) { if (!isComp(e)) return; if (--compDepth <= 0) { compDepth = 0; comp.value = false } }
const newDrop = ref(null)        // {scan, rules, name, description, typed} — the sheet (typed: 「새 폴더」's own fields when it was dropped there)
const scanning = ref('')
let rules = null
// (「그만두기」 on the note, or leaving the list, stops the walk)
let walking = null
onBeforeUnmount(() => walking?.abort())
const stopWalk = () => { walking?.abort(); walking = null; scanning.value = '' }
async function compDrop(e) {
  if (!isComp(e) || tab.value !== 'folders') return
  e.preventDefault()
  compDepth = 0; comp.value = false
  // (read now: a drop's items are gone once this returns)
  const entries = entriesOf(e.dataTransfer)
  const typed = sheet.value === 'new' ? { ...form.value } : null
  if (!entries.some((x) => x.isDirectory)) { dropNote.value = { text: '폴더를 놓으면 같은 이름으로 새 지식을 만들어요 — 파일은 지식을 열고 그 안에 놓아 주세요.' }; setTimeout(() => { dropNote.value = null }, 9000); return }
  sheet.value = null
  walking?.abort()
  const stop = (walking = new AbortController())
  scanning.value = '폴더를 살피는 중…'
  try {
    rules ||= compileRules(await F.uploadRules())
    const scan = await walk(entries.filter((x) => x.isDirectory).slice(0, 1), rules, { signal: stop.signal, onProgress: (n) => { scanning.value = `폴더를 살피는 중… 파일 ${n.toLocaleString()}개` } })
    if (!stop.signal.aborted) newDrop.value = { scan, rules, name: typed?.name.trim() || scan.roots[0]?.name || '', description: typed?.description.trim() || '', typed }
  } catch (err2) {
    if (err2.name !== 'AbortError') { dropNote.value = { text: err2.message }; setTimeout(() => { dropNote.value = null }, 9000) }
  } finally { if (walking === stop) { walking = null; scanning.value = '' } }
  // (stopped while 「새 폴더」 was open: it comes back as it was)
  if (stop.signal.aborted && typed) { form.value = typed; sheet.value = 'new' }
}
// the drop sheet closed without going up: 「새 폴더」, when it was dropped there, comes back with what was typed in it
function dropClosed() {
  const t = newDrop.value?.typed
  newDrop.value = null
  if (t) { form.value = t; formErr.value = ''; sheet.value = 'new' }
}
// the desktop app's two ways for a new folder: 'ready' — its folder bridge, paired for me · 'unpaired' · 'old' — an app without the bridge
const pcWay = computed(() => (pc.value ? (link.value === 'ready' ? 'ready' : 'unpaired') : pc.value === false && oldApp ? 'old' : ''))
// (what is said about it goes with the move: the folder's screen says it — FolderDetail reads history.state.dropNote)
function dropDone(r) {
  newDrop.value = null
  const n = Number(r.written || 0).toLocaleString()
  const note = r.stopped ? `‘${r.folder?.name}’ 지식을 만들고 그만뒀어요 — 파일 ${n}개는 올라갔어요`
    : r.partial ? `‘${r.folder?.name}’ 지식을 만들었지만 다 올리지 못했어요 — ${r.partial}`
      : r.refused?.length ? `올렸어요 — 파일 ${n}개 · 서버가 받지 않은 것 ${r.refused.length}개` : ''
  const skills = r.skills?.length ? `스킬로 등록했어요 — ${r.skills.join(', ')}` : r.skillErrors?.length ? `스킬은 등록하지 못했어요 — ${r.skillErrors[0]}` : ''
  const said = [note, skills].filter(Boolean).join(' · ')
  router.push({ path: `/folders/${r.slug}`, state: said ? { dropNote: said } : {} })
}
// a dropped folder that is a skill itself (its SKILL.md at the top, 「스킬로 등록」 left checked): no plain folder — the skill's own folder opens
function dropSkills(r) {
  newDrop.value = null
  const first = Object.values(r.results || {}).find((x) => x.ok)?.out
  if (first?.replaced) return router.push(`/folders/${first.slug}/v/${first.variation}`)
  if (first) router.push({ path: `/folders/${first.slug}`, state: { dropNote: `스킬로 등록했어요 — ${r.names.join(', ')}` } })
}
// 「내 PC 폴더로 공유(계속 맞춤)」: the champion folders' own flow — the app's system dialog picks the folder, its preview follows
function dropToPc() { newDrop.value = null; pickPcFolder() }
</script>

<template>
  <div class="fl" data-test="folder-list" @dragenter="compEnter" @dragover="compOver" @dragleave="compLeave" @drop="compDrop">
    <div class="head">
      <h1>지식</h1>
      <span class="sub">일할 때 쓰는 자료 · 지식 · 스킬을 함께 쓰고, 에이전트와 변형을 만들어 다듬어요</span>
      <span class="sp" />
      <button v-if="pc && link === 'ready'" class="pill-btn hbtn" data-test="folder-pc-upload" :disabled="picking" @click="pickPcFolder"><FIcon name="pc" :size="16" /> {{ picking ? '고르는 중…' : '내 PC 폴더 올리기' }}</button>
      <button v-if="canLink" class="pill-btn hbtn" data-testid="folder-link" @click="open('link')"><FIcon name="link" :size="16" /> 저장소 연결</button>
      <SkillAdd variant="pill" @registered="dropSkills" @say="dropNote = { text: $event }" />
      <button class="dark-btn hbtn" @click="open('new')">새 지식</button>
      <span v-if="pc === false" class="pchint" data-test="folder-pc-hint"><FIcon name="pc" :size="15" /> {{ oldApp ? '데스크톱 앱을 새 판으로 바꾸면 내 PC 폴더를 올릴 수 있어요' : '데스크톱 앱에서 내 PC 폴더를 올릴 수 있어요' }}</span>
      <span v-else-if="pc && link !== 'ready'" class="pchint" data-test="folder-pc-link" :data-state="link" role="status">
        <FIcon name="pc" :size="15" /> {{ link === 'linking' ? '데스크톱 앱이 이 서버에 연결되면 내 PC 폴더를 올릴 수 있어요' : runner.error ? '이 PC 를 이 서버에 연결하지 못했어요' : '이 PC 가 이 서버에 연결되어 있지 않아요' }}
        <button v-if="link === 'unpaired'" class="pairbtn press" data-test="folder-pc-pair" :disabled="pairing" @click="pairHere">{{ pairing ? '연결하는 중…' : '이 PC 연결하기' }}</button>
      </span>
    </div>

    <div class="tabs">
      <div class="seg glass-thin">
        <button :class="{ on: tab === 'folders' }" @click="router.replace({ query: {} })">지식</button>
        <button :class="{ on: tab === 'skills' }" @click="router.replace({ query: { tab: 'skills' } })">스킬</button>
        <button :class="{ on: tab === 'trash' }" data-test="folder-tab-trash" @click="router.replace({ query: { tab: 'trash' } })">휴지통</button>
      </div>
      <div v-if="tab === 'skills'" class="seg sm glass-thin">
        <button :class="{ on: skillFilter === 'all' }" @click="skillFilter = 'all'">전체</button>
        <button :class="{ on: skillFilter === 'mine' }" @click="skillFilter = 'mine'">내 스킬</button>
        <button :class="{ on: skillFilter === 'tenant' }" @click="skillFilter = 'tenant'">전사 공유</button>
      </div>
    </div>

    <label v-if="tab === 'folders'" class="search glass">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20" /></svg>
      <input v-model="q" placeholder="지식과 문서 찾기 — 파일 이름과 문서 카드 요약까지 찾아요" />
      <button v-if="q" class="clr" @click="q = ''">지우기</button>
    </label>

    <div v-if="tab === 'folders' && q.trim()" class="hits glass">
      <div class="hh">{{ searching ? '찾는 중…' : `색인에서 ${hits.length}건 · 에이전트도 같은 색인으로 지식을 골라요` }}</div>
      <template v-for="(h, i) in hits" :key="i">
        <button v-if="h.type === 'folder'" class="hit press" @click="router.push(`/folders/${h.folder.slug}`)">
          <span class="fic folder" :class="{ linked: h.folder.kind === 'linked' }"><FIcon :name="h.folder.kind === 'linked' ? 'link' : 'folder'" :size="18" /></span>
          <span class="hm"><b v-html="mark(h.folder.name)" /><small>지식 · {{ h.folder.description }}</small></span>
        </button>
        <button v-else class="hit press" @click="emit('preview', { folder: h.folder, file: h.file, ref: 'main' })">
          <span class="fic" :class="kindOf(h.file.path)">{{ kindLabel[kindOf(h.file.path)] }}</span>
          <span class="hm">
            <b v-html="mark(baseName(h.file.path))" />
            <small>{{ h.folder.name }}{{ dirName(h.file.path) ? ' / ' + dirName(h.file.path) : '' }} · {{ { card: '문서 카드에서 찾음', name: '파일 이름', text: '본문에서 찾음' }[h.by] }}</small>
            <span v-if="h.by === 'text' && h.snippet" class="snip" v-html="mark(h.snippet)" />
            <span v-else-if="h.file.card?.abstract" class="snip" v-html="mark(h.file.card.abstract)" />
          </span>
        </button>
      </template>
      <p v-if="!searching && !hits.length" class="empty">찾는 내용이 색인에 없어요. 다른 낱말로 찾아 보세요.</p>
    </div>

    <TrashView v-if="tab === 'trash'" :slug="String(route.query.folder || '')" @preview="emit('preview', $event)" />
    <p v-else-if="err" class="empty">{{ err }}</p>
    <div v-else-if="tab === 'skills'" class="grid">
      <div class="row sk th"><span>스킬</span><span>공개</span><span>작성자</span><span>변형</span></div>
      <button v-for="k in shownSkills" :key="k.name" class="row sk glass press" @click="openSkill(k)">
        <span class="name">
          <span class="fic folder skill"><FIcon name="agent" :size="20" /></span>
          <span class="nm"><b>{{ k.name }}</b><small>{{ k.folder?.description || '처음 열면 스킬 파일로 지식을 만들어요' }}</small></span>
        </span>
        <span><span class="badge" :class="k.visibility === 'private' ? 'private' : 'cards'">{{ k.visibility === 'private' ? '내 스킬' : '전사 공유' }}</span></span>
        <span class="act">{{ k.author?.name || '—' }}{{ k.mine ? ' (나)' : '' }}</span>
        <span class="var"><b>{{ k.folder?.live || 0 }}</b><small>{{ k.folder?.live ? '진행 중인 변형' : '변형 없음' }}</small></span>
      </button>
      <p v-if="skills && !shownSkills.length" class="empty">보여 줄 스킬이 없어요.</p>
    </div>
    <div v-else-if="list && !list.length" class="first glass">
      <FIcon name="folder" :size="30" />
      <b>아직 지식이 없어요</b>
      <span>지식을 만들어 파일을 올리고 팀원과 에이전트를 초대해 보세요.</span>
      <button class="dark-btn hbtn" @click="open('new')">새 지식</button>
    </div>
    <div v-else-if="list && tab === 'folders'" class="grid">
      <div class="row th">
        <span>이름</span><span>구성원</span><span>최근 활동</span><span>변형</span><span>색인</span>
      </div>
      <button v-for="f in list" :key="f.slug" class="row glass press" :class="{ dropon: over?.slug === f.slug, dropno: over?.slug === f.slug && !over.ok }" data-test="folder-row" :data-slug="f.slug"
        @click="router.push(`/folders/${f.slug}`)" @dragover="rowOver($event, f)" @dragleave="rowLeave($event, f)" @drop="rowDrop($event, f)">
        <span v-if="over?.slug === f.slug" class="dropword" data-test="folder-row-drop">{{ over.words }}</span>
        <span class="name">
          <span class="fic folder" :class="{ linked: f.kind === 'linked' }"><FIcon :name="f.kind === 'linked' ? 'link' : 'folder'" :size="20" /></span>
          <span class="nm"><b>{{ f.name }}<span v-if="f.settings?.work" class="wb" data-test="folder-work-badge">작업 지식</span><span v-if="f.settings?.champion" class="wb pcb" data-test="folder-pc-badge">내 PC 에서 올림</span><span v-if="templateBadge(f)?.kind === 'template'" class="wb tpl" data-test="folder-template-badge" :title="templateBadge(f).title">템플릿</span><span v-else-if="templateBadge(f)?.kind === 'lane'" class="wb tpl lane" data-test="folder-lane-template-badge" :title="templateBadge(f).title">레인 템플릿</span><span v-if="f.origin" class="wb gh" data-test="folder-github-badge" :data-mode="f.origin.mode" :title="f.origin.full">{{ f.origin.mode === 'sync' ? 'GitHub 동기화' : 'GitHub' }}</span><span v-if="f.origin?.state === 'review'" class="wb ghrev" data-test="folder-github-review">확인 기다림</span><span v-if="f.origin?.running" class="wb ghrun" data-test="folder-github-running"><span class="spin" />가져오는 중</span><span v-else-if="f.origin?.state === 'failed'" class="wb ghbad" data-test="folder-github-failed">가져오지 못함</span></b><small>{{ f.description }}</small><small v-if="kitLine(f.kit)" class="kl" data-test="folder-kit-line">{{ kitLine(f.kit) }}</small></span>
        </span>
        <span class="mem">
          <span class="stack"><Avatar v-for="m in f.members.slice(0, 4)" :key="m.type + m.id" :who="whoOf(m)" :size="28" /></span>
          <small v-if="f.members.length > 4">+{{ f.members.length - 4 }}</small>
        </span>
        <span class="act">{{ f.activity ? `${ago(f.activity.at)} · ${f.activity.text}` : '활동 없음' }}</span>
        <span class="var">
          <b>{{ f.live }}</b>
          <small v-if="f.live">{{ [f.open && `작업 중 ${f.open}`, f.ready && `반영 대기 ${f.ready}`].filter(Boolean).join(' · ') }}</small>
          <small v-else>변형 없음</small>
        </span>
        <span class="idx">
          <span class="badge" :class="idx(f).state"><span v-if="idx(f).state === 'indexing'" class="spin" />{{ indexLabel[idx(f).state] || '색인 전' }}</span>
          <small>{{ idx(f).state === 'list' ? `${(idx(f).files || 0).toLocaleString()}개 파일` : `${idx(f).cards || 0}/${idx(f).files || 0} 카드${idx(f).fulltext ? ' · 본문' : ''}` }}</small>
        </span>
      </button>
    </div>

    <Transition name="fade">
      <div v-if="dropNote" class="dropnote" data-test="folder-filed" role="status">
        <FIcon name="folder" :size="16" /><span>{{ dropNote.text }}</span><button v-if="dropNote.slug" class="press" data-test="folder-filed-open" @click="openDropped">열기</button>
      </div>
    </Transition>

    <SourceSheet v-if="picked" :pick="picked" @close="picked = null" @done="picked = null" />
    <FolderDropSheet v-if="newDrop" :scan="newDrop.scan" :rules="newDrop.rules" mode="new" :name="newDrop.name" :description="newDrop.description" :pc="pcWay" @close="dropClosed" @done="dropDone" @skills="dropSkills" @champion="dropToPc" @github="dropToGithub" />
    <!-- a computer's folder over the list: dropped, it becomes a new folder by its name -->
    <Transition name="fade">
      <div v-if="comp" class="compzone" data-test="folder-list-dropzone"><div><FIcon name="folder" :size="28" /><p>여기에 놓으면 같은 이름으로 새 지식을 만들어요</p><small>올릴 내용을 먼저 확인해요</small></div></div>
    </Transition>
    <Transition name="fade"><div v-if="scanning" class="dropnote" data-test="folder-scanning" role="status"><span class="spin" /> {{ scanning }}<button class="press stopb" data-test="folder-scanning-stop" @click="stopWalk">그만두기</button></div></Transition>

    <div v-if="sheet" class="veil" @click.self="sheet = null">
      <form class="box glass" @submit.prevent="submit">
        <header class="bh"><b>{{ sheet === 'new' ? '새 지식' : '저장소 연결' }}</b><span class="sp" /><button type="button" class="ic press" @click="sheet = null"><Icon name="close" :size="16" /></button></header>
        <div class="bb">
          <template v-if="sheet === 'new' && canGithub">
            <label class="lbl" for="folder-new-github">GitHub 주소 (선택)</label>
            <input id="folder-new-github" v-model="form.github" class="ghurl" data-test="folder-new-github" placeholder="https://github.com/소유자/저장소" autocomplete="off" spellcheck="false" @keydown.enter.prevent="peekGithub" />
            <div v-if="gh.busy" class="ghcard busy" data-test="folder-gh-checking" role="status"><span class="spin" /> 저장소를 확인하는 중…</div>
            <div v-else-if="gh.info" class="ghcard" data-test="folder-gh-card">
              <span class="ghic"><FIcon name="fetch" :size="18" /></span>
              <span class="gt"><b data-no-i18n>{{ gh.info.full }}</b><span class="facts"><span v-for="x in ghFacts" :key="x">{{ x }}</span></span></span>
            </div>
            <p v-else-if="gh.err" class="bad" data-test="folder-gh-error">{{ gh.err }}<router-link v-if="gh.needsToken" to="/settings/accounts" class="ghlink" data-test="folder-gh-connect">GitHub 연결하기</router-link></p>
            <p v-else class="fine">붙여 넣으면 그 저장소의 파일로 지식을 만들어요. 비워 두면 빈 지식이에요.</p>
            <!-- 「GitHub 와 동기화」 · 「한 번 가져오기」 -->
            <div v-if="gh.info?.syncable && !gh.busy" class="ghmode" role="radiogroup" aria-label="가져오는 방식" data-test="folder-gh-mode">
              <button type="button" role="radio" class="mode press" :class="{ on: ghMode === 'sync' }" :aria-checked="ghMode === 'sync'" data-test="folder-gh-mode-sync" @click="pickMode('sync')">
                <b>GitHub 와 동기화</b><small>GitHub 저장소가 원천이에요. 커밋 번호를 그대로 쓰고 「받기」 · 「올리기」로 주고받아요.</small>
              </button>
              <button type="button" role="radio" class="mode press" :class="{ on: ghMode === 'snapshot' }" :aria-checked="ghMode === 'snapshot'" data-test="folder-gh-mode-snapshot" @click="pickMode('snapshot')">
                <b>한 번 가져오기</b><small>지금 판의 파일만 받아 보통 지식으로 둬요. GitHub 로 올리지 않아요.</small>
              </button>
            </div>
            <p v-if="syncing && gh.info.canPush !== true" class="fine warn" data-test="folder-gh-mode-readonly">지금 내 GitHub 연결로는 이 저장소에 올릴 수 없어요 — 받기만 되고, 올리려면 쓰기 권한이 있는 토큰을 연결해 주세요.</p>
          </template>
          <template v-if="sheet === 'link'">
            <label class="lbl">저장소 경로(이 컴퓨터)</label>
            <input v-model="form.path" class="fld" placeholder="/Users/…/my-repo" />
            <p class="fine">저장소 안의 내용은 바꾸지 않아요. 현재 브랜치가 main 이 되고, 쌓여 있는 에이전트 브랜치는 목록으로만 보여 드려요.</p>
          </template>
          <label class="lbl">이름{{ sheet === 'link' ? ' (비우면 지식 이름)' : '' }}</label>
          <input v-model="form.name" class="fld" :placeholder="sheet === 'new' ? '예: 11월 고객 세미나' : ''" :required="sheet === 'new'" />
          <label class="lbl">설명</label>
          <input v-model="form.description" class="fld" placeholder="예: 고객경험팀 · 안내문·발표·예산" />
          <p v-if="syncing" class="fine" data-test="folder-gh-sync-note">내 GitHub 연결로 받고 올려요(토큰은 지식에 남지 않아요). 지난 이력 없이 지금 커밋부터 받아요. 비밀 파일 · 링크 · 하위 저장소처럼 「한 번 가져오기」라면 뺐을 것이 있으면 지식에 넣기 전에 보여 드리고 확인을 받아요.</p>
          <p v-else-if="fromGithub" class="fine" data-test="folder-gh-note">지난 이력 없이 지금 판의 파일만 받아요. 링크 · 하위 저장소 · 비밀 파일 · 50MB 넘는 파일은 빼고, 뺀 것은 지식 화면에서 알려 드려요.<template v-if="ghLimit">{{ ' ' }}<span data-test="folder-gh-limit">한 번에 {{ ghLimit }}까지 받아요.</span></template></p>
          <p v-else-if="sheet === 'new'" class="fine" data-test="folder-new-drop-hint">내 컴퓨터의 폴더를 이 창으로 끌어다 놓으면 같은 이름과 내용으로 새 지식을 만들어요.</p>
          <p v-if="formErr" class="bad">{{ formErr }}</p>
        </div>
        <footer class="bf"><button type="button" class="pill-btn" @click="sheet = null">취소</button><button class="dark-btn" data-test="folder-new-submit" :disabled="busy || (fromGithub && gh.busy)">{{ syncing ? (busy ? '만드는 중…' : '동기화 지식 만들기') : fromGithub ? (busy ? '가져오는 중…' : '가져오기') : busy ? '만드는 중…' : sheet === 'new' ? '만들기' : '연결하기' }}</button></footer>
      </form>
    </div>
  </div>
</template>

<style scoped>
.fl { max-width: 1180px; margin: 0 auto; padding: 0 24px 40px; }
.head { display: flex; align-items: baseline; gap: 14px; margin: 6px 0 18px; flex-wrap: wrap; }
h1 { margin: 0; font-size: 30px; font-weight: 500; letter-spacing: -0.02em; }
.sub { color: var(--text-secondary); font-size: 14.5px; }
.sp { flex: 1; }
.hbtn { height: 40px; font-size: 14px; display: inline-flex; align-items: center; gap: 6px; align-self: center; }
.search { display: flex; align-items: center; gap: 12px; height: 56px; padding: 0 18px 0 20px; border-radius: 28px; color: var(--text-secondary); }
.search input { flex: 1; border: 0; outline: 0; background: none; font-size: 16px; color: var(--text-primary); }
.search input::placeholder { color: var(--text-tertiary); }
.clr { font-size: 13px; color: var(--text-secondary); }
.hits { margin-top: 10px; border-radius: 22px; padding: 8px; display: flex; flex-direction: column; animation: blur-in .35s var(--spring) both; }
.hh { font-size: 12.5px; color: var(--text-tertiary); padding: 8px 12px 6px; }
.hit { display: flex; gap: 12px; text-align: left; padding: 10px 12px; border-radius: 16px; align-items: flex-start; }
.hit:hover { background: var(--cell-bg); }
.hm { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.hm b { font-weight: 500; font-size: 15px; }
.hm small { color: var(--text-secondary); font-size: 12.5px; }
.snip { font-size: 13.5px; color: var(--text-primary); opacity: .82; line-height: 1.5; margin-top: 2px; }
:deep(mark) { background: rgba(255 214 102 / .55); color: inherit; border-radius: 3px; padding: 0 1px; }
.empty { color: var(--text-secondary); font-size: 14px; padding: 8px 12px; margin: 0; }
.first { margin-top: 22px; border-radius: 22px; padding: 40px; display: flex; flex-direction: column; align-items: center; gap: 10px; color: var(--text-secondary); text-align: center; }
.first b { color: var(--text-primary); font-size: 18px; font-weight: 500; }
.grid { margin-top: 22px; display: flex; flex-direction: column; gap: 8px; }
.row { display: grid; grid-template-columns: minmax(0, 2.3fr) 150px minmax(0, 1.6fr) 130px 130px; align-items: center; gap: 16px; padding: 12px 18px; border-radius: 20px; text-align: left; }
.row.dropon { position: relative; outline: 2.5px dashed rgba(42, 120, 214, .75); outline-offset: -3px; background: rgba(42, 120, 214, .1); }
.row.dropno { outline-color: rgba(127, 127, 127, .55); background: rgba(127, 127, 127, .08); }
.dropword { position: absolute; right: 16px; top: 50%; translate: 0 -50%; z-index: 2; padding: 6px 14px; border-radius: 12px; font-size: 13.5px; font-weight: 600; color: #fff; background: #2a78d6; box-shadow: 0 6px 20px rgba(0, 0, 0, .16); pointer-events: none; }
.row.dropno .dropword { background: #6b6b66; }
.fl { position: relative; min-height: 100%; box-sizing: border-box; }
.compzone { position: fixed; inset: 12px; z-index: 44; display: grid; place-items: center; border-radius: 26px; background: rgba(42, 120, 214, .1); border: 2.5px dashed rgba(42, 120, 214, .7); pointer-events: none; }
.compzone div { text-align: center; color: #1a56c4; background: rgba(255, 255, 255, .94); padding: 18px 28px; border-radius: 18px; box-shadow: 0 8px 28px rgba(0, 0, 0, .14); }
.compzone p { margin: 6px 0 2px; font-size: 16px; font-weight: 600; }
.compzone small { font-size: 12px; color: #5b6472; }
.dropnote .spin { color: #f5f5f7; }
.dropnote button.stopb { background: rgba(255, 255, 255, .16); }
:root[data-theme="dark"] .compzone { background: rgba(120, 175, 255, .12); border-color: rgba(140, 193, 255, .75); }
:root[data-theme="dark"] .compzone div { color: #9cc7ff; background: rgba(29, 29, 31, .94); box-shadow: 0 8px 28px rgba(0, 0, 0, .5); }
:root[data-theme="dark"] .compzone small { color: #a1a1aa; }
.dropnote { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; z-index: 50; display: inline-flex; align-items: center; gap: 8px; max-width: 90vw; padding: 12px 18px; border-radius: 14px; background: #1d1d1f; color: #f5f5f7; font-size: 14px; }
.dropnote button { padding: 3px 12px; border-radius: 10px; font-size: 13px; font-weight: 600; color: #fff; background: #2a78d6; }
.row.th { padding: 0 18px; font-size: 12.5px; color: var(--text-tertiary); }
button.row:hover { background: var(--regular-solid-bg); }
.name { display: flex; align-items: center; gap: 12px; min-width: 0; }
.nm { display: flex; flex-direction: column; min-width: 0; }
.nm b { font-weight: 500; font-size: 16.5px; }
.wb { display: inline-flex; vertical-align: middle; height: 20px; align-items: center; margin-left: 8px; padding: 0 8px; border-radius: 10px; font-size: 11.5px; font-weight: 500; background: rgba(226 169 59 / .2); color: #c98a1a; }
.nm small, .var small, .idx small { color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.act { font-size: 13.5px; color: var(--text-secondary); line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.fic { flex: none; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; font-size: 10.5px; font-weight: 700; color: #fff; background: #6b6b66; }
.fic.folder { background: #e2a93b; } .fic.folder.linked { background: #4a5f9a; }
.fic.hwp { background: #1f6fd1; } .fic.doc { background: #2b579a; } .fic.xls { background: #217346; } .fic.ppt { background: #c43e1c; } .fic.pdf { background: #d93025; } .fic.cad { background: #0b6f88; } .fic.vec { background: #c2570c; } .fic.img { background: #7b3fbf; } .fic.snd { background: #0f8a5f; } .fic.vid { background: #b0223c; } .fic.md { background: #3d4f6b; } .fic.code { background: #2d333b; }
.mem { display: flex; align-items: center; gap: 6px; }
.stack { display: flex; } .stack > * + * { margin-left: -7px; }
.mem small { color: var(--text-secondary); font-size: 12.5px; }
.var, .idx { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.var b { font-weight: 600; font-size: 17px; }
.badge { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; border-radius: 12px; font-size: 12px; font-weight: 500; background: var(--button-bg); }
.badge.cards { background: rgba(150 240 176 / .2); color: var(--color-success); }
.badge.indexing { color: var(--color-info); }
.spin { width: 10px; height: 10px; border-radius: 9999px; border: 2px solid currentColor; border-right-color: transparent; animation: spin .8s linear infinite; }
.veil { position: fixed; inset: 0; z-index: 45; background: rgba(20, 24, 32, .3); display: grid; place-items: center; padding: 24px; animation: fade-in .2s both; }
.box { width: min(520px, 100%); border-radius: 24px; overflow: hidden; box-shadow: 0 18px 60px rgba(0, 0, 0, .3); animation: pop-in .4s var(--spring) both; --regular-bg: var(--regular-solid-bg); }
.bh { display: flex; align-items: center; height: 56px; padding: 0 14px 0 20px; border-bottom: 1px solid var(--hairline); font-size: 16px; }
.ic { width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; background: var(--button-bg); }
.bb { padding: 10px 20px 16px; display: flex; flex-direction: column; }
.lbl { font-size: 12.5px; color: var(--text-tertiary); margin: 12px 0 6px; }
/* (the GitHub address: the same field, its own class — the name stays the sheet's first .fld) */
.fld, .ghurl { height: 42px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--field-bg); padding: 0 12px; font-size: 14px; outline: 0; }
.fine { font-size: 12.5px; color: var(--text-secondary); line-height: 1.6; margin: 8px 0 0; }
.bad { font-size: 13px; color: var(--color-error); margin: 10px 0 0; }
.bf { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--hairline); }
.bf > * { height: 42px; }
.dark-btn { background: var(--ink); color: var(--ink-inverse); }
@media (max-width: 900px) { .row { grid-template-columns: 1fr auto; } .row > :nth-child(2), .row > :nth-child(3), .row > :nth-child(4) { display: none; } }
.tabs { display: flex; gap: 10px; align-items: center; margin-bottom: 14px; }
/* a row of pills that fills a phone scrolls sideways — it never shrinks the pills */
@media (max-width: 760px) { .tabs { overflow-x: auto; scrollbar-width: none; margin-left: -4px; margin-right: -4px; padding: 0 4px; } .tabs::-webkit-scrollbar { display: none; } .tabs .seg { flex: none; } .seg button { flex: none; white-space: nowrap; } }
.pchint { flex-basis: 100%; display: inline-flex; align-items: center; gap: 6px; justify-content: flex-end; flex-wrap: wrap; font-size: 12.5px; color: var(--text-secondary); margin-top: -8px; }
.pairbtn { height: 28px; padding: 0 12px; border-radius: 14px; font-size: 12.5px; font-weight: 600; color: var(--text-primary); background: var(--button-bg); }
.wb.pcb { background: rgba(42 120 214 / .14); color: #2a78d6; }
/* a template folder (server lib/folders/templates.js): projects start from it */
.wb.tpl { background: rgba(124 92 214 / .15); color: #6b4fc8; }
:root[data-theme="dark"] .wb.tpl { color: #c3b2ff; }
/* read as a template by process lanes, never marked by its owner: the same colour, only an outline */
.wb.tpl.lane { background: transparent; box-shadow: inset 0 0 0 1px rgba(124 92 214 / .55); }
.nm small.kl { color: var(--text-tertiary); }
/* a folder taken from GitHub (server lib/folders/gitImport.js): its badge, while it comes, and when it did not */
.wb.gh { background: rgba(36 41 47 / .1); color: #24292f; }
.wb.ghrun { gap: 6px; background: rgba(42 120 214 / .14); color: #2a78d6; }
.wb.ghrun .spin { width: 8px; height: 8px; border-width: 1.6px; }
.wb.ghbad { background: rgba(217 48 37 / .12); color: var(--color-error); }
:root[data-theme="dark"] .wb.gh { background: rgba(240 246 252 / .12); color: #e6edf3; }
:root[data-theme="dark"] .wb.ghrun { color: #8cc1ff; }
.ghcard { display: flex; align-items: center; gap: 10px; margin-top: 8px; padding: 10px 12px; border-radius: 14px; background: var(--cell-bg); font-size: 13px; color: var(--text-secondary); }
.ghcard.busy { gap: 8px; }
.ghic { flex: none; width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: #24292f; }
.gt { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.gt b { font-size: 14.5px; font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
.facts { display: flex; flex-wrap: wrap; gap: 0 4px; font-size: 12.5px; }
.facts span + span::before { content: '·'; margin-right: 4px; color: var(--text-tertiary); }
.ghlink { display: inline-block; margin-left: 8px; font-weight: 600; color: #2a78d6; }
/* 「GitHub 와 동기화」 · 「한 번 가져오기」 (server lib/folders/gitSync.js) */
.ghmode { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.ghmode .mode { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: 10px 12px; border-radius: 14px; text-align: left; border: 1.5px solid var(--hairline); background: var(--field-bg); }
.ghmode .mode b { font-size: 13.5px; font-weight: 600; }
.ghmode .mode small { font-size: 12px; line-height: 1.5; color: var(--text-secondary); }
.ghmode .mode.on { border-color: #2a78d6; box-shadow: 0 0 0 2px rgba(42 120 214 / .18); }
:root[data-theme="dark"] .ghmode .mode.on { border-color: #8cc1ff; }
.fine.warn { color: #9a5a08; }
:root[data-theme="dark"] .fine.warn { color: #f0b35c; }
.wb.ghrev { background: rgba(199 119 18 / .14); color: #9a5a08; }
:root[data-theme="dark"] .wb.ghrev { color: #f0b35c; }
@media (max-width: 520px) { .ghmode { grid-template-columns: 1fr; } }
:root[data-theme="dark"] .ghic { background: #3a414a; }
:root[data-theme="dark"] .wb.pcb { color: #8cc1ff; }
@media (max-width: 760px) { .pchint { justify-content: flex-start; margin-top: 0; } }
.seg { display: flex; padding: 3px; border-radius: 9999px; }
.seg button { height: 38px; padding: 0 18px; border-radius: 9999px; font-size: 14.5px; font-weight: 500; color: var(--text-secondary); }
.seg.sm button { height: 32px; padding: 0 14px; font-size: 13.5px; }
.seg button.on { background: var(--ink); color: var(--ink-inverse); }
.row.sk { grid-template-columns: minmax(0, 2.6fr) 120px minmax(0, 1fr) 130px; }
.fic.folder.skill { background: #7b5cd6; }
.badge.private { background: rgba(255 160 60 / .18); color: #e08a2c; }
</style>

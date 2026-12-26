<script setup>
// The files the view on screen made, as a list in the right column (2026-11-24 사용자: 「우측 영역이 많이 남아돌기에 산출물 목록들이
// 쭉 보이고 클릭하면 이음오피스로 보일 수 있을 것임」 — spec openspec/specs/chat-thread-list 「산출물」): the whole chat's files (each with
// the conversation it came from), one conversation's, a project room's — newest first (app.artifacts, src/artifactScope.js). A row
// opens the file where its chat card would (artifacts.js openArtifact — a document in the IeumOffice panel); 공유 is in its menu (below).
// Folded, a rail of the files' icons. MainView shows it only where the page has room beside the chat and no document is open;
// elsewhere the same files are the Dock-style pile (ArtifactStack.vue).
// A row has no share button (2026-12-02 사용자: 「공유하는 저 아이콘들 … 다 없애고 우클릭 … 컨텍스트 메뉴로」): right-clicked (Shift+F10, or held
// on a touch screen) it opens the file's menu — 열기 · 팀원에게 공유 · 폴더에 정리 (FileItemMenu.vue, as a chat card's). A project's room has
// its plan — 「프로젝트 원칙」 to people — at the top, a group of its own over 「산출물 N」 (it is not one of the outputs, and the count is the
// files alone — 2026-12-04 녹화: 「여기 산출물이라고 표현하기 보다는 프로젝트 원칙? 이런식으로」): pressed, the plan sheet (ProjectNote.vue).
// Under the principles, the project's people (ProjectMembers.vue — 2026-12-05 장진영: 「참여자 목록은 산출물.원칙 아이콘 내에 같이 보이는게
// 좋겠고」): their faces, 「초대」, 「대화방」. A project's room has the list before any file (src/artifactScope.js artifactLayout room).
// Between the principles and the people, the project's milestones (ProjectMilestones.vue — 2026-12-06 change project-milestones: 「프로젝트 원칙,
// 사람, 산출물 이렇게 나오는 그쪽 패널에」): its key dates in date order; a chip's 「마일스톤 보기」 unfolds a folded list to show them.
// Between the principles and the milestones, the project's goals (ProjectGoals.vue — 2026-12-26 change project-goals-alignment).
// These groups fold (2026-12-08 녹화 — 「이 산출물 패널 보면 이게 너무 좁아, 이거 너무 작아 … 이런 걸 좀 접을 수 있게 하면 좋을까? … 이
// 산출물 폴더를 좀 크게」 — change project-panel-files-room, src/panelFolds.js): each head folds its group to one row with what it holds
// (the plan's purpose · the next date · the first faces) and opens it again, remembered in this browser; before the person chooses, the
// principles, the goals and the milestones are open and the people folded. The files take what height is left, and when that is less than a few rows
// on a short page, the groups fold for them — the people, then the milestones, then the goals, then the principles — never one the person opened.
// 「크게 보기」 on the files' head folds them all at once; pressed again, they are as they were.
import { ref, computed, watch, markRaw, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import FileItemMenu from './FileItemMenu.vue'
// 파일 여러 개 고르기(change file-multi-select): while files are picked, a row presses to pick, holds to the picked files' menu
import PickMark from './PickMark.vue'
import { pressFile, holdFile, moreFile, isPicked, pressedAttr } from '../fileSelect.js'
import ProjectMembers from './ProjectMembers.vue'
import DriveSyncBand from './DriveSyncBand.vue'
// a drive-sync press that went to Google's screen first: back in its project, a folded list unfolds for its band (src/driveSyncResume.js)
import { waiting as driveSyncWaiting } from '../driveSyncResume.js'
import ProjectMilestones from './ProjectMilestones.vue'
// the project's goals, over the milestones they lead to (change project-goals-alignment)
import ProjectGoals from './ProjectGoals.vue'
// a project's files as folders — drill down, hand a folder to someone of the project (2026-12-07 change project-folder-view-handover)
import FolderView from './FolderView.vue'
import { foldersFor, startOf } from '../folderView.js'
import { hold as vHold } from './holdMenu.js'
import { touchOnly } from '../holdHint.js'
import { useApp } from '../stores/app.js'
import { kindOf, kindLabel, openArtifact } from '../artifacts.js'
import { CAPTION, filterArtifacts, pilePlan } from '../artifactScope.js'
// files of one work folder and version together under its name, same-named files with their folder (spec chat-artifacts 「목록은 작업 폴더 ·
// 버전으로 묶고 같은 이름은 폴더로 가른다」 — src/fileGroups.js)
import { artifactSections } from '../fileGroups.js'
import { whenText } from '../threadList.js'
import { foldedOf, autoFolds, isBig, MIN_FILE_ROWS } from '../panelFolds.js'
// a row is dragged like any file of the app (src/fileDrag.js): a messenger conversation (a link or a share), a folder, the composer
import { startDrag, cardItem } from '../fileDrag.js'
// 「모두 내려받기」 on the files' head: the list's files (all of them, whatever is searched) as one zip (change artifacts-download-all)
import { useZipDownload, viewZipName } from '../artifactsZip.js'

const props = defineProps({ rail: { type: Boolean, default: false } })
const app = useApp()
const router = useRouter()
const query = ref('')
// a search box once there are more than a screenful's few
const SEARCH_FROM = 7
const items = computed(() => app.artifacts.items)
const scope = computed(() => app.artifacts.scope)
const shown = computed(() => (props.rail ? items.value : filterArtifacts(items.value, query.value)))
const caption = computed(() => CAPTION[app.artifacts.fork ? 'fork' : scope.value] || '산출물')
const label = (m) => kindLabel[kindOf(m.content.name)] || 'FILE'
watch(scope, () => { query.value = '' })
const open = (m) => openArtifact(app, router, m)
const dl = useZipDownload()
const zipAll = () => dl.start({ ids: items.value.map((x) => x.msg.id), name: viewZipName(app) })
const sections = computed(() => artifactSections(shown.value))
// a folder's older versions are folded until pressed; while searching every match shows
const folds = ref(new Map())
const folded = (s) => !!s.folder && !query.value.trim() && (folds.value.has(s.key) ? folds.value.get(s.key) : s.older)
const toggle = (s) => { const m = new Map(folds.value); m.set(s.key, !folded(s)); folds.value = m }
watch(scope, () => { folds.value = new Map() })
// a row's menu: right-clicked, Shift+F10 or held — the focus goes back where it was (none after a long press)
const menu = ref(null)
const focusBack = () => { const a = document.activeElement; return a && a !== document.body ? a : null }
const onHold = (m) => (el, at) => { const from = at?.touch ? null : focusBack(); menu.value = { msg: m, from: from ? markRaw(from) : null } }
// its ⋯ (with the pointer or the keyboard's focus, as a chat card's): the same menu, the focus back on the ⋯
const onMore = (m, e) => { menu.value = { msg: m, from: markRaw(e.currentTarget) } }
const touch = touchOnly()
const dragOne = (e, list) => startDrag(e, list.map(cardItem))
// the project's plan (its owner's — ProjectNote.vue loads it), in a project's room and its sub-topics: the group 「프로젝트 원칙」 over the files
const plan = computed(() => pilePlan({ scope: scope.value, activeId: app.activeId, plans: app.plans }))
const planIntent = computed(() => String(plan.value?.note?.intent || '').trim())
const principles = computed(() => !!plan.value && !props.rail)
// the project's room on screen (its sub-topics too): its people are in this list (ProjectMembers.vue)
const project = computed(() => (app.mode === 'project' && app.projectOpen && app.active?.kind === 'project' && ['project', 'topic'].includes(scope.value) ? app.active : null))
const room = computed(() => !!project.value && !props.rail)
// a project's room (its sub-rooms too): its files as folders (the default) or newest first; a search lists the matches (no folders)
const foldersOk = computed(() => foldersFor(scope.value) && !props.rail)
const asFolders = computed(() => foldersOk.value && app.artifactView === 'folders' && !query.value.trim())
const startAt = computed(() => startOf(app.forkNow))
const viewToggle = () => app.setArtifactView(app.artifactView === 'folders' ? 'recent' : 'folders')
// 「마일스톤 보기」 on a change chip (app.showMilestones): a folded list unfolds (the section then brings itself into view)
watch(() => app.milestonesFocus, (f) => { if (f && project.value && f.threadId === project.value.id && props.rail) app.foldArtifacts(false) })
watch(() => !!project.value && props.rail && driveSyncWaiting(project.value.id), (v) => { if (v) app.foldArtifacts(false) }, { immediate: true })

// The groups over the files fold (src/panelFolds.js): the principles' here, the milestones' and the people's in their own heads
const planFolded = computed(() => foldedOf('plan', { chosen: app.panelFolds.chosen, auto: app.panelAuto }))
const grouped = computed(() => principles.value || room.value)
const big = computed(() => isBig(app.panelFolds))
const bigToggle = () => app.toggleBigFiles()
// The files' room on a short page: the panel's height (top 84 · 28 under it — the CSS below), what the groups take open and folded, the files'
// rows wanted (up to MIN_FILE_ROWS) → which groups fold for them (people → milestones → goals → principles; never the person's, never one being used)
const BOTTOM = 28
const asideEl = ref(null)
const rowsEl = ref(null)
const planEl = ref(null)
const goalRef = ref(null)
const msRef = ref(null)
const memRef = ref(null)
let seen = {}
// folded heads that follow one another stand as one block, without the line between them (four groups' heads would cost the files a row)
const foldedNow = (k) => foldedOf(k, { chosen: app.panelFolds.chosen, auto: app.panelAuto })
const tight = computed(() => ({ milestones: foldedNow('goals') && foldedNow('milestones'), members: foldedNow('milestones') && foldedNow('members') }))
const TIGHT = 19
const BODY = { goals: '[data-test="goals-body"]', milestones: '[data-test="milestones-body"]', members: '[data-test="project-members-body"]' }
const elOf = (c) => { const e = c?.$el || c; return e && e.nodeType === 1 ? e : null }
function measure() {
  const aside = asideEl.value
  const rows = rowsEl.value
  if (!grouped.value || !aside || !rows || !aside.offsetParent) { if (app.panelAuto.length) app.panelAuto = []; return }
  const max = aside.offsetParent.clientHeight - aside.offsetTop - BOTTOM
  const keep = []
  const sections = []
  let now = 0
  for (const [key, el] of [['plan', planEl.value], ['goals', elOf(goalRef.value)], ['milestones', elOf(msRef.value)], ['members', elOf(memRef.value)]]) {
    if (!el) continue
    // (a folded head's height is taken as if its line were there — autoFolds itself takes the line off: what folds never depends on what is
    // folded now, or it would flip to and fro)
    // (the plan's row is folded away whole — its head is the panel's; a group's head stays)
    const body = key === 'plan' ? el : el.querySelector(BODY[key])
    const css = getComputedStyle(el)
    const h = el.getBoundingClientRect().height + (parseFloat(css.marginTop) || 0) + (parseFloat(css.marginBottom) || 0)
    const open = !body || getComputedStyle(body).display !== 'none'
    seen[key] = { ...(seen[key] || {}), [open ? 'open' : 'folded']: open || !tight.value[key] ? h : h + TIGHT }
    now += h
    if (el.contains(document.activeElement)) keep.push(key)
    sections.push({ key, open: seen[key].open ?? h, folded: seen[key].folded ?? (key === 'plan' ? 0 : 51), ...(key in tight.value ? { tight: TIGHT } : {}) })
  }
  const fixed = aside.offsetHeight - rows.offsetHeight - now
  const first = rows.querySelector('.roww, [data-test="folder-tile"], [data-test="pile-item"]')
  let need = 0
  if (first) {
    const r = first.getBoundingClientRect()
    const top = r.top - rows.getBoundingClientRect().top + rows.scrollTop
    const after = first.nextElementSibling?.getBoundingClientRect()
    const step = after && after.top > r.top ? after.top - r.top : r.height + 2
    need = Math.min(rows.scrollHeight, Math.ceil(top + MIN_FILE_ROWS * step))
  }
  const chosen = { ...app.panelFolds.chosen }
  for (const k of keep) chosen[k] ||= foldedOf(k, { chosen: app.panelFolds.chosen, auto: app.panelAuto }) ? 'folded' : 'open'
  const auto = autoFolds({ room: max - fixed, need, sections, chosen })
  if (auto.join() !== app.panelAuto.join()) app.panelAuto = auto
}
let frame = 0
const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => nextTick(measure)) }
let ro = null
onMounted(() => {
  ro = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null
  if (ro && rowsEl.value) ro.observe(rowsEl.value)
  if (ro && asideEl.value?.offsetParent) ro.observe(asideEl.value.offsetParent)
  window.addEventListener('resize', schedule)
  schedule()
})
onBeforeUnmount(() => { ro?.disconnect(); window.removeEventListener('resize', schedule); cancelAnimationFrame(frame); app.panelAuto = [] })
// another room (or the groups come and go): measured afresh — what was folded for the last room's files is not this one's
watch(() => [project.value?.id || '', scope.value, principles.value, room.value].join('|'), () => { seen = {}; app.panelAuto = []; schedule() })
watch(() => [app.panelFolds, items.value.length, app.artifactView], schedule, { deep: true })
</script>

<template>
  <aside ref="asideEl" class="alist" :class="{ rail }" data-testid="artifact-list" :data-scope="scope" :aria-label="`${caption} ${items.length}개`">
    <div class="head">
      <!-- a project's room: its principles first, a group of their own (not one of the outputs) — then 「산출물 N」, the files alone -->
      <!-- (pressed: the principles' row folds away — folded, their purpose beside the title — and comes back) -->
      <button v-if="principles" class="stog press" data-testid="principles-toggle" :aria-expanded="!planFolded" aria-controls="alist-plan" @click="app.setPanelFold('plan', !planFolded)">
        <Icon name="chevron" :size="13" class="schev" :class="{ open: !planFolded }" />
        <span class="title" data-testid="principles-head">프로젝트 원칙</span>
        <small v-if="planFolded && planIntent" class="ssum" data-no-i18n data-testid="principles-summary">{{ planIntent }}</small>
        <small v-else-if="planFolded" class="ssum" data-testid="principles-summary">아직 비어 있어요</small>
      </button>
      <span v-else-if="room" class="title" data-testid="principles-head">프로젝트</span>
      <template v-else-if="!rail"><span class="title">산출물</span><small class="n" data-testid="artifact-count">{{ items.length }}</small></template>
      <button class="fold press" :aria-label="rail ? '산출물 목록 펼치기' : '산출물 목록 접기'" :title="rail ? '산출물 목록 펼치기' : '산출물 목록 접기'"
        :aria-expanded="!rail" data-testid="artifact-fold" @click="app.foldArtifacts(!rail)">
        <Icon :name="rail ? 'back' : 'chevron'" :size="16" />
        <b v-if="rail" class="rn">{{ items.length }}</b>
      </button>
    </div>
    <template v-if="principles || room">
      <!-- the principles' one row (its purpose): pressed, the plan sheet -->
      <div v-if="principles" v-show="!planFolded" id="alist-plan" ref="planEl" class="planbox" data-testid="principles-body">
        <button class="planrow press" data-testid="artifact-plan" aria-haspopup="dialog" title="프로젝트 원칙 열기" @click="app.planOpen = app.activeId">
          <span class="pic"><Icon name="plan" :size="16" /></span>
          <span class="meta"><span v-if="planIntent" class="pt" data-testid="artifact-plan-intent" data-no-i18n>{{ planIntent }}</span><small v-else>아직 비어 있어요</small></span>
          <Icon name="chevron" :size="13" class="pgo" />
        </button>
      </div>
      <!-- the project's goals: where each wire stands against the next milestone -->
      <ProjectGoals v-if="room" ref="goalRef" :thread="project" place="list" />
      <!-- the project's milestones: its key dates in date order (pressed: where it was said) -->
      <ProjectMilestones v-if="room" ref="msRef" :class="{ tight: tight.milestones }" :thread="project" place="list" />
      <!-- the project's people: faces · 초대 · 대화방 (with what sharing the room means) -->
      <ProjectMembers v-if="room" ref="memRef" :class="{ tight: tight.members }" :thread="project" place="list" />
      <div class="head outs" data-testid="outputs-head"><span class="title">산출물</span><small class="n" data-testid="artifact-count">{{ items.length }}</small>
        <span class="hsp" />
        <!-- 폴더로 · 최근 순으로 -->
        <button v-if="foldersOk && items.length" class="vt press" data-testid="artifact-view-toggle" :data-view="app.artifactView" :aria-pressed="app.artifactView === 'folders'"
          :title="app.artifactView === 'folders' ? '최근 순으로 보기' : '폴더로 보기'" :aria-label="app.artifactView === 'folders' ? '최근 순으로 보기' : '폴더로 보기'" @click="viewToggle">
          <Icon :name="app.artifactView === 'folders' ? 'list' : 'folder'" :size="14" /><span>{{ app.artifactView === 'folders' ? '최근 순' : '폴더' }}</span></button>
        <!-- 크게 보기: the groups over the files folded at once — pressed again, as they were -->
        <button v-if="items.length" class="vt big press" :class="{ on: big }" data-testid="artifact-big" :aria-pressed="big"
          :title="big ? '원칙 · 목표 · 마일스톤 · 사람을 접기 전으로 되돌려요' : '원칙 · 목표 · 마일스톤 · 사람을 한꺼번에 접어 산출물을 크게 봐요'" @click="bigToggle">
          <Icon :name="big ? 'shrink' : 'expand'" :size="13" /><span>크게 보기</span></button></div>
      <!-- 구글 드라이브 동기화 띠(server lib/driveSync.js) -->
      <DriveSyncBand v-if="room && !app.forkNow" :thread="project" place="list" />
    </template>
    <!-- the caption, and 「모두 내려받기」 at its end (the heads over it are full: principles · milestones · people · the view's buttons); how it goes
         is said in the caption's place while it is said -->
    <div v-if="!rail && items.length" class="caprow">
      <p v-if="dl.st.kind" class="cap dlnote" :class="dl.st.kind" role="status" aria-live="polite" data-testid="artifact-dl-note">{{ dl.st.text }}</p>
      <p v-else class="cap">{{ caption }} · 누르면 그 자리에서 열려요</p>
      <button class="vt dl press" data-testid="artifact-download-all" :aria-busy="dl.st.busy ? 'true' : 'false'" title="모두 내려받기" @click="zipAll"><Icon name="down" :size="13" /><span>{{ dl.st.busy ? dl.st.button : '모두 내려받기' }}</span></button>
    </div>
    <p v-else-if="!rail" class="cap" data-testid="artifact-empty">아직 산출물이 없어요. AI가 만든 파일이 여기에 모여요.</p>
    <label v-if="!rail && items.length >= SEARCH_FROM" class="find">
      <Icon name="search" :size="15" />
      <input v-model="query" type="search" placeholder="산출물 찾기" aria-label="산출물 찾기" data-testid="artifact-search" @keydown.esc="query = ''" />
    </label>
    <div ref="rowsEl" class="rows scroll">
      <!-- a project's files as folders: the way back, the folders, the files (components/FolderView.vue) -->
      <FolderView v-if="asFolders && items.length" layout="rows" :items="items" :start="startAt" :on-pick="open" :on-hold-file="onHold" :on-more-file="onMore" :on-drag-file="touch ? null : dragOne" />
      <!-- (folded to its rail: every file's tile, no folders) -->
      <template v-for="s in asFolders ? [] : rail ? [{ key: 'all', folder: null, items: shown }] : sections" :key="s.key">
        <button v-if="s.folder" class="sech press" data-testid="artifact-folder" :data-folder="s.folder" :data-version="s.version ?? ''" :aria-expanded="!folded(s)" @click="toggle(s)">
          <Icon name="chevron" :size="12" class="chev" :class="{ open: !folded(s) }" /><Icon name="folder" :size="15" class="fi" />
          <b data-no-i18n>{{ s.folder }}</b><small v-if="s.version != null" class="ver" data-no-i18n>v{{ s.version }}</small><i class="sn">{{ s.items.length }}</i>
        </button>
        <template v-if="!folded(s)">
          <div v-for="x in s.items" :key="x.msg.id" class="roww" :class="{ infolder: !!s.folder }" :draggable="!touch" data-testid="artifact-drag" :data-file="x.msg.content.name" @dragstart="startDrag($event, [cardItem(x.msg)])">
            <!-- pressed: opens the file; right-clicked · held: its menu (열기 · 팀원에게 공유 · 폴더에 정리 — components/holdMenu.js) -->
            <button v-hold="holdFile(x.msg, onHold(x.msg))" data-hold-tap class="row press" data-pick-host :data-picked="isPicked(x.msg.id) ? '' : null" :aria-pressed="pressedAttr(x.msg)" aria-keyshortcuts="Shift+F10" :title="x.hint != null ? `${x.msg.content.name} · ${x.hint}` : x.msg.content.name" data-testid="artifact-row" :data-file="x.msg.content.name" @click="pressFile(x.msg, $event, () => open(x.msg))">
              <PickMark :msg="x.msg" />
              <span class="tile" :class="kindOf(x.msg.content.name)">{{ label(x.msg) }}</span>
              <span v-if="!rail" class="meta">
                <b><span class="nm">{{ x.msg.content.name }}</span><span v-if="x.hint != null" class="dir" data-testid="artifact-dir">· <span v-if="x.hint" data-no-i18n>{{ x.hint }}</span><span v-else>맨 위</span></span><em v-if="x.msg.content.edited">편집본</em></b>
                <small>{{ whenText(x.msg.created_at) }}<template v-if="scope === 'chat' && x.convTitle"> · <span class="conv">{{ x.convTitle }}</span></template></small>
              </span>
            </button>
            <button v-if="!rail" class="more press" data-testid="artifact-more" aria-haspopup="dialog" :aria-label="`${x.msg.content.name} 메뉴 열기`" title="파일 메뉴" @click="moreFile(x.msg, $event, onMore)"><Icon name="more" :size="15" /></button>
          </div>
        </template>
      </template>
      <p v-if="!rail && !shown.length && items.length" class="none" data-testid="artifact-none">「{{ query }}」와 맞는 산출물이 없어요.</p>
    </div>
    <FileItemMenu v-if="menu" :msg="menu.msg" :from="menu.from" @close="menu = null" @open="open(menu.msg)" />
  </aside>
</template>

<style scoped>
.alist { position: absolute; z-index: 5; top: 84px; right: 16px; max-height: calc(100% - 84px - 28px); width: 284px; display: flex; flex-direction: column; padding: 14px 10px 10px;
  border-radius: 24px; background: var(--thin-bg); -webkit-backdrop-filter: blur(40px); backdrop-filter: blur(40px); box-shadow: 0 8px 30px rgba(0, 0, 0, .10);
  transition: width .35s var(--spring); }
.alist.rail { width: 56px; padding: 8px 4px; right: 8px; align-items: center; }
.head { display: flex; align-items: center; gap: 8px; padding: 0 6px; }
.title { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--text-primary); }
.n { font-size: 13px; color: var(--text-tertiary); }
.hsp { flex: 1; }
.vt { height: 26px; padding: 0 9px 0 7px; border-radius: 13px; display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--text-secondary); background: var(--button-bg); }
.vt:hover { color: var(--text-primary); }
/* 크게 보기 (lit while the three are folded for it) */
.vt.big { gap: 3px; padding: 0 9px 0 7px; }
.vt.big.on { color: var(--ink-inverse, #fff); background: var(--text-primary); }
.caprow { display: flex; align-items: flex-start; gap: 6px; }
.caprow .cap { flex: 1; min-width: 0; }
.vt.dl { flex: none; margin: 2px 4px 0 0; white-space: nowrap; }
.vt.dl[aria-busy="true"] { font-variant-numeric: tabular-nums; }
.cap.dlnote { color: var(--text-secondary); }
.cap.dlnote.err { color: var(--color-error, #c62828); }
/* a group's head pressed folds it — the principles' here (folded: their purpose beside the title, cut to one line) */
.stog { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 5px; height: 30px; margin-left: -6px; padding: 0 8px 0 4px; border-radius: 15px; text-align: left; }
.stog:hover { background: var(--field-bg); }
.schev { flex: none; color: var(--text-tertiary); transition: rotate .2s; }
.schev.open { rotate: 90deg; }
.stog .title { flex: none; }
.ssum { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; color: var(--text-secondary); }
.planbox { flex: none; display: flex; flex-direction: column; min-width: 0; }
.fold { margin-left: auto; height: 30px; min-width: 30px; padding: 0 6px; border-radius: 15px; display: inline-flex; align-items: center; justify-content: center; gap: 2px;
  color: var(--text-secondary); background: var(--button-bg); }
.fold:hover { color: var(--text-primary); }
.rail .head { padding: 0; }
.rail .fold { margin: 0; flex-direction: column; height: auto; padding: 6px 4px; gap: 2px; border-radius: 14px; }
.rn { font-size: 11.5px; font-weight: 600; color: var(--text-primary); }
.cap { margin: 4px 6px 8px; font-size: 12px; line-height: 1.4; color: var(--text-tertiary); word-break: keep-all; }
.find { display: flex; align-items: center; gap: 6px; height: 34px; margin: 0 2px 8px; padding: 0 12px; border-radius: 17px; background: var(--field-bg); color: var(--text-tertiary); flex: none; }
.find input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--text-primary); }
.find input::placeholder { color: var(--text-tertiary); }
.rows { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 2px; overflow-x: hidden; overscroll-behavior: contain; }
.tight.tight { margin-top: 2px; padding-top: 0; border-top: 0; }
.rail .rows { margin-top: 8px; align-items: center; gap: 6px; }
.roww { position: relative; display: flex; align-items: center; min-width: 0; border-radius: 14px; }
.roww:hover { background: var(--field-bg); }
.roww[draggable="true"] { cursor: grab; }
.row { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 7px 8px; text-align: left; border-radius: 14px; color: var(--text-primary); }
.rail .row { padding: 3px; flex: none; }
.rail .roww:hover { background: none; }
.meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.meta b { font-size: 13.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta b em { font-style: normal; margin-left: 6px; font-size: 11px; color: var(--color-info, #2a78d6); }
.meta small { font-size: 11.5px; color: var(--text-tertiary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta .conv { color: var(--text-secondary); }
.meta b { display: flex; align-items: baseline; min-width: 0; }
.meta b .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.meta b .dir { flex: none; margin-left: 4px; max-width: 55%; overflow: hidden; text-overflow: ellipsis; font-size: 12px; font-weight: 400; color: var(--text-secondary); }
/* a work folder (and its version): its files under it, a little in */
.sech { display: flex; align-items: center; gap: 6px; min-height: 32px; margin-top: 4px; padding: 4px 8px; border-radius: 12px; text-align: left; color: var(--text-primary); }
.sech:hover { background: var(--field-bg); }
.sech .chev { flex: none; color: var(--text-tertiary); transition: rotate .2s; }
.sech .chev.open { rotate: 90deg; }
.sech .fi { flex: none; color: var(--color-info, #2a78d6); }
.sech b { min-width: 0; font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sech .ver { flex: none; padding: 0 6px; border-radius: 8px; font-size: 11px; font-weight: 600; color: var(--text-secondary); background: var(--field-bg); }
.sech .sn { margin-left: auto; font-style: normal; font-size: 11.5px; color: var(--text-tertiary); }
.roww.infolder { margin-left: 14px; }
/* (no share button on a row: its menu has 팀원에게 공유) a long press on a touch screen is the row's menu — no text selection, no callout */
@media (pointer: coarse) { .row { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; } }
/* ⋯ — the row's menu for the keyboard and a screen reader: shown with the pointer or the keyboard's focus (a touch screen: no room, still
   in reach of a keyboard) */
.more { flex: none; width: 28px; height: 28px; margin-right: 6px; border-radius: 14px; display: grid; place-items: center; color: var(--text-secondary); background: var(--button-bg); opacity: 0; transition: opacity .12s; }
.roww:hover .more, .more:focus-visible { opacity: 1; }
.more:hover { color: var(--text-primary); }
@media (hover: none) {
  .more:not(:focus-visible) { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; pointer-events: none; }
}
/* a project's principles: a group of their own over the files — its title, its one row, then 「산출물 N」 under a hairline */
.planrow { flex: none; display: flex; align-items: center; gap: 10px; margin: 8px 2px 4px; padding: 8px; border-radius: 14px; text-align: left; color: var(--text-primary); background: var(--field-bg); }
.planrow:hover { background: var(--cell-bg, rgba(127, 127, 127, .14)); }
.planrow .pic { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--text-primary); color: var(--ink-inverse, #fff); }
.planrow .meta .pt, .planrow .meta small { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; line-height: 1.35; }
.planrow .meta .pt { font-size: 13px; color: var(--text-primary); }
.head.outs { flex: none; margin: 10px 2px 0; padding: 12px 4px 0; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2)); }
.planrow .pgo { flex: none; color: var(--text-tertiary); }
.none { margin: 10px 8px; font-size: 13px; color: var(--text-secondary); }
.tile { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; font-size: 10px; font-weight: 700; color: #fff; background: #6b6b66; box-shadow: 0 2px 8px rgba(0, 0, 0, .14); }
.rail .tile { width: 40px; height: 40px; border-radius: 11px; }
/* the same colours as the pile's and the chat card's (ArtifactStack.vue) */
.tile.hwp { background: #1f6fd1; } .tile.doc { background: #2b579a; } .tile.xls { background: #217346; } .tile.ppt { background: #c43e1c; } .tile.pdf { background: #d93025; } .tile.md { background: #3d4451; } .tile.txt { background: #5f6670; } .tile.web { background: #e44d26; } .tile.map { background: #b8860b; } .tile.cad { background: #0b6f88; } .tile.vec { background: #c2570c; } .tile.img { background: #7b3fbf; } .tile.snd { background: #0f8a5f; } .tile.vid { background: #b0223c; }
</style>

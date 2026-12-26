<script setup>
// The files made in the view on screen — the whole chat, one conversation of it, a project's room (app.artifacts, src/artifactScope.js)
// — piled like a macOS Dock stack: closed, the newest few float in a little pile; open, they fan out upward (a grid when there are
// many) and each opens where its chat card would (artifacts.js). Where the page has room beside the chat the same files are a list
// in the right column instead (ArtifactList.vue); the pile is for narrower pages and phones. It sits beside the composer, or above
// it, never over it (place: src/artifactScope.js pilePlace, from the composer's box).
// In a project's room (and a sub-topic of it) the pile holds the project's plan too — 「산출물 · 원칙」 under it, the plan's card over the
// files when it opens, the plan itself to read in the same box (ProjectPlanView.vue; changing it stays the plan sheet's — ProjectNote.vue)
// (2026-12-02 사용자: 「여기 산출물 열기를 했을 때 거기에 프로젝트 계획 보기 같은 게 있으면 같이 볼 수 있을 것 같아. 산출물 및 계획 뭐 이런
// 식으로 아이콘 줄어들었을 때 그 조그만한 다이얼로그 부분에는 그렇게 표시해주면 좋겠네」). People see the plan as 「프로젝트 원칙」, and it is
// not one of the outputs (2026-12-04 녹화: 「여기 산출물이라고 표현하기 보다는 프로젝트 원칙?」): its card is a group of its own over the files,
// and the pile's count and 「이 프로젝트의 산출물 N개」 are the files alone. A tile has no share button: held (a phone) or
// right-clicked (a computer) it opens the file's menu — 열기 · 언급하기 · 팀원에게 공유 · 폴더에 정리 (FileItemMenu.vue, as a chat card's).
// 「모두 내려받기」 beside 「모두 공유」, and the closed pile's own menu — held (a phone) or right-clicked · Shift+F10 (a computer): 펼치기 · 모두 공유 ·
// 모두 내려받기 (PileMenu.vue) — all of the box's files as one zip, saved without a new window; how it goes is said beside the pile (2026-12-10
// 휴대폰 녹화: 「전체를 zip으로 다운로드 받는 기능이 필요해요 … 길게 눌렀을 때도 … 모두 공유 옆에 다운로드 받기」 — src/artifactsZip.js).
// The project's people are in the same box, under the principles (ProjectMembers.vue — 2026-12-05 장진영: 「참여자 목록은 산출물.원칙 아이콘
// 내에 같이 보이는게 좋겠고」 — they were a row over the room): so a project's room has the pile before any file — 「원칙 · 사람」 then.
import { computed, ref, watch, nextTick, onBeforeUnmount, markRaw } from 'vue'
import { useRouter } from 'vue-router'
import { useApp } from '../stores/app.js'
import { kindOf, kindLabel, openArtifact } from '../artifacts.js'
import { CAPTION, pilePlan, pileName, planSections, boxFit, boxTop, boxWidth, BOX_COLS } from '../artifactScope.js'
// the window's height and what of it is visible, a phone held sideways (short); the window's own buttons over the page's top
import { viewH, viewW, seen, shortWindow } from '../viewport.js'
import { windowButtons } from '../appWindow.js'
// same-named files with their folder, the grid by work folder and version (src/fileGroups.js — spec chat-artifacts)
import { artifactSections } from '../fileGroups.js'
import Icon from './Icon.vue'
import ProjectPlanView from './ProjectPlanView.vue'
import ProjectMembers from './ProjectMembers.vue'
import DriveSyncBand from './DriveSyncBand.vue'
// a drive-sync press that went to Google's screen first: back in its project, the box opens on its band (src/driveSyncResume.js)
import { waiting as driveSyncWaiting } from '../driveSyncResume.js'
// the project's milestones, between the principles and the people (2026-12-06 change project-milestones)
import ProjectMilestones from './ProjectMilestones.vue'
// the project's goals, over the milestones they lead to (change project-goals-alignment)
import ProjectGoals from './ProjectGoals.vue'
import FileItemMenu from './FileItemMenu.vue'
// 파일 여러 개 고르기(change file-multi-select): while files are picked, a tile presses to pick, holds to the picked files' menu; an action
// done (the card in the chat, the copies sent) puts the box away
import PickMark from './PickMark.vue'
import { pressFile, holdFile, moreFile, isPicked, pressedAttr, pick as picking } from '../fileSelect.js'
import PileMenu from './PileMenu.vue'
import { useZipDownload, viewZipName } from '../artifactsZip.js'
// a project's files as folders — drill down, hand a folder to someone of the project (2026-12-07 change project-folder-view-handover)
import FolderView from './FolderView.vue'
import { foldersFor, startOf, freshJump } from '../folderView.js'
import { hold as vHold } from './holdMenu.js'
import { closeHint, touchOnly } from '../holdHint.js'
import { useTeam } from '../stores/team.js'
// each file (and the closed pile, all of them) is dragged like any file of the app (src/fileDrag.js): a messenger conversation, a folder,
// the composer
import { startDrag, cardItem, MAX } from '../fileDrag.js'

const props = defineProps({ place: { type: Object, default: () => ({ mode: 'beside', size: 64, right: 28, bottom: 112 }) } })
// width: how wide it stands — the pile, or its name under it when that is wider (「Outputs · Principles」): the row over the composer's box
// keeps left of it (MainView → src/artifactScope.js pilePlace clear)
const emit = defineEmits(['width'])
const app = useApp()
const team = useTeam()
const router = useRouter()
const open = ref(false)
// the fan rises from the pile toward the top bar; past what fits (or 8) it becomes a grid (the window's height: src/viewport.js)
const STEP = 54
const fanMax = computed(() => Math.max(3, Math.min(8, Math.floor((viewH.value - 300) / STEP))))

const items = computed(() => app.artifacts.items.map((x) => x.msg))
const sections = computed(() => artifactSections(app.artifacts.items))
const hints = computed(() => new Map(sections.value.flatMap((sec) => sec.items.map((x) => [x.msg.id, x.hint]))))
// 「README.md · starter/」 — a name the pile has more than once, with its folder ('' — at the top; null — its name is alone)
const hintOf = (m) => (hints.value.has(m.id) ? hints.value.get(m.id) : null)
const nameOf = (m) => { const h = hintOf(m); return h == null ? m.content.name : `${m.content.name} · ${h || '/'}` }
const foldered = computed(() => sections.value.some((sec) => sec.folder))
const caption = computed(() => CAPTION[app.artifacts.fork ? 'fork' : app.artifacts.scope] || '산출물')
const small = computed(() => props.place.size < 64)
// A tablet's or a computer's box (2026-12-10 change artifact-popup-taller — 녹화 「공간이 스크롤을 만들 필요 없이 · 이 공간까지 사실 위에
// 여기까지도 덮어버려도 괜찮아」): it grows up to the top of the screen, over the top bar, and takes more columns when its files do not fit
// that high (src/artifactScope.js boxFit, from what measure() reads off the page). A phone and a phone held sideways (a short window — the
// project's plan in the box keeps under the top bar there: spec chat-artifacts F-SPL-07) keep the box as it was.
const tall = computed(() => !small.value && !shortWindow.value)
const pile = computed(() => items.value.slice(0, 3).reverse())
// the project's plan, when this is a project's room (or a sub-topic of it) and the person can read it (its owner — ProjectNote.vue loads it)
const plan = computed(() => pilePlan({ scope: app.artifacts.scope, activeId: app.activeId, plans: app.plans }))
const planIntent = computed(() => String(plan.value?.note?.intent || '').trim())
const planEmpty = computed(() => planSections(plan.value?.note).empty)
// the project's room on screen (its sub-topics too): its people are in the box (ProjectMembers.vue)
const project = computed(() => (app.mode === 'project' && app.projectOpen && app.active?.kind === 'project' && ['project', 'topic'].includes(app.artifacts.scope) ? app.active : null))
// (the plan's card and the people need the box: with them the pile opens as the box even with a few files)
const grid = computed(() => !!plan.value || !!project.value || items.value.length > fanMax.value)
// a project's room (its sub-rooms too): its files as folders (the default) or newest first — the person's choice, kept in this browser
const foldersOk = computed(() => foldersFor(app.artifacts.scope))
const asFolders = computed(() => foldersOk.value && app.artifactView === 'folders')
const startAt = computed(() => startOf(app.forkNow))
// the box shows the files, or the plan to read
const view = ref('files')
const backEl = ref(null)
const planBtn = ref(null)
async function showPlan() { view.value = 'plan'; await nextTick(); backEl.value?.focus({ preventScroll: true }) }
async function showFiles() { view.value = 'files'; await nextTick(); planBtn.value?.focus({ preventScroll: true }) }
// 고치기 · 바뀐 기록: the plan sheet (ProjectNote.vue), where it is changed and gone back
function editPlan() { open.value = false; app.planOpen = app.activeId }
// (the plan gone while it is read — another room's plan not readable: the files, never an empty plan box)
watch(plan, (p) => { if (!p) view.value = 'files' })
// 「마일스톤 보기」 on a change chip (app.showMilestones): the box opens on its files' view, where the milestones are
watch(() => app.milestonesFocus, (f) => { if (f && project.value && f.threadId === project.value.id) { view.value = 'files'; open.value = true } })

// The box's size on a tablet or a computer: its width · columns · how high it may grow (CSS variables on the box). Measured when it opens,
// when what is in it changes (files coming and going, folders · newest first, a folder opened, a section folded — a MutationObserver), when
// the window or what of it is visible changes (src/viewport.js); the box's own size is not watched — what is measured (a tile's cell, the
// rest of the box) does not depend on its columns, so measuring again gives the same columns.
const boxEl = ref(null)
const fitted = ref(null)
const px = (v) => parseFloat(v) || 0
function measure() {
  const box = boxEl.value
  const st = stackEl.value
  if (!open.value || !tall.value || !box || !st) return
  const c = st.offsetParent?.getBoundingClientRect?.() || { top: 0, left: 0 }
  const s = st.getBoundingClientRect()
  const cs = getComputedStyle(box)
  const base = {
    top: Math.max(c.top, seen.value.top),
    // (its bottom from the layout, not its rect: it pops in scaled)
    bottom: s.top + box.offsetTop + box.offsetHeight,
    left: c.left, right: s.right, viewW: document.documentElement.clientWidth || viewW.value,
    bars: windowButtons(document.documentElement), padX: px(cs.paddingLeft) + px(cs.paddingRight),
  }
  const grid = box.querySelector('[data-test="pile-cells"], [data-test="folder-cells"]')
  let next
  if (!grid) {
    // the plan to read: the files' width kept, its own height under the same top
    const width = fitted.value?.width || boxWidth(BOX_COLS, base)
    next = { cols: fitted.value?.cols || BOX_COLS, width, maxH: Math.max(0, Math.floor(base.bottom - boxTop({ ...base, width }))), fits: true }
  } else {
    const gs = getComputedStyle(grid)
    const groups = []
    let rowH = 0
    let labelH = 0
    for (const el of grid.children) {
      const e = getComputedStyle(el)
      const h = el.offsetHeight + px(e.marginTop) + px(e.marginBottom)
      // a folder's name over its files: a row of its own (grid-column 1 / -1)
      if (e.gridColumnEnd === '-1') { groups.push({ n: 0, label: true }); labelH = Math.max(labelH, h); continue }
      if (!groups.length) groups.push({ n: 0, label: false })
      groups[groups.length - 1].n++
      rowH = Math.max(rowH, h)
    }
    next = boxFit({ ...base, groups, rowH, labelH, headH: box.scrollHeight - grid.offsetHeight, gapX: px(gs.columnGap), gapY: px(gs.rowGap) })
  }
  const f = fitted.value
  if (!f || f.cols !== next.cols || f.width !== next.width || f.maxH !== next.maxH || f.fits !== next.fits) fitted.value = next
}
let frame = 0
const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; measure() }) }
let boxObs = null
watch(boxEl, (el) => {
  boxObs?.disconnect()
  if (!el) return
  // (its own style · class — the sizes set here, its pop — are not a change of what is in it)
  boxObs ||= new MutationObserver((list) => { if (list.some((m) => m.target !== boxEl.value || m.type === 'childList')) soon() })
  boxObs.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
})
watch([viewH, viewW, seen, tall], () => { if (open.value) nextTick(measure) })
const boxVars = computed(() => (tall.value && fitted.value ? { '--box-w': `${fitted.value.width}px`, '--box-max': `${fitted.value.maxH}px`, '--box-cols': fitted.value.cols } : null))
// the 「N개 · 모두 공유」 line stuck at the top while the box is scrolled: its band is drawn then (over the tiles going under it)
const scrolled = ref(false)
// Lifted over the top bar while it is open (a tablet's, a computer's — its veil covers the bar: a press there only puts it away, as a press
// anywhere outside does); let down once the box has gone (its pop out), so the bar does not jump over a box still fading
const lifted = ref(false)
const boxGone = () => { lifted.value = open.value && tall.value }
// a tab or a button of the top bar chosen with the keyboard (or a screen reader) while it is open — a press of a finger or a mouse never
// gets there, the veil takes it: the box goes and the tab does what it does (design: the veil is for a stray press, a key is meant)
const barKey = (e) => { if (lifted.value && e.target?.closest?.('header.top, .main > .lbtn')) open.value = false }

// the fan bends left as it rises, like the Dock's
const fanStyle = (i) => ({
  transform: `translate(${-(i * i) * 2.2}px, ${-(i + 1) * STEP}px) rotate(${-i * 1.6}deg)`,
  transitionDelay: `${i * 28}ms`,
  animationDelay: `${(i % 4) * 0.45}s`,
})

function pick(m) { open.value = false; openArtifact(app, router, m) }
const drag = (e, list) => startDrag(e, list.slice(0, MAX).map(cardItem))
// a file's menu (열기 · 언급하기 · 팀원에게 공유 · 폴더에 정리): held, right-clicked, Shift+F10 — the focus goes back to the tile (none after a long press)
const menu = ref(null)
const focusBack = () => { const a = document.activeElement; return a && a !== document.body ? a : null }
const onHold = (m) => (el, at) => { closeHint(); const from = at?.touch ? null : focusBack(); menu.value = { msg: m, from: from ? markRaw(from) : null } }
// its ⋯ (shown with the pointer or the keyboard's focus, as a chat card's): the same menu, the focus back on the ⋯
const onMore = (m, e) => { closeHint(); menu.value = { msg: m, from: markRaw(e.currentTarget) } }
// (dragging a tile is a computer's — on a phone a long press is the tile's menu, never a drag)
const touch = touchOnly()
// 모두 내려받기 (the box's head, the pile's menu): what the box shows, as one zip — said on the button and beside the pile while it goes
const dl = useZipDownload()
const zipAll = () => dl.start({ ids: items.value.map((m) => m.id), name: viewZipName(app) })
// the closed pile's menu (held, right-clicked, Shift+F10 — the focus goes back to the pile; none after a long press)
const pileMenu = ref(null)
const onPileHold = (el, at) => { closeHint(); const from = at?.touch ? null : focusBack(); pileMenu.value = { from: from ? markRaw(from) : null } }
function shareAll() { open.value = false; team.startShare(items.value) }
// 팀원에게 공유 from a tile's menu: the share picker comes up over the page — the box goes, as 「모두 공유」 does
watch(() => team.sharing, (x) => { if (x) open.value = false })
// the picked files' action done (a card in the chat, copies sent, the download started): the box goes too
watch(() => picking.left, () => { open.value = false })
// a tile or a folder dragged out of the open box: the page under the box's veil takes the drop (the composer beside it — a file's chip, a
// folder's chip), not the veil; dropped outside the box, the box puts itself away — the composer is free to type in (2026-12-07 08:36 녹화 —
// a folder dragged onto the composer)
const dragging = ref(false)
const stackEl = ref(null)
const dragOver = (e) => { if (dragging.value && stackEl.value && !stackEl.value.contains(e.target)) open.value = false; dragging.value = false }
// (let go where nothing takes a drop: no drop comes, only the drag's end — outside the box it is put away all the same)
const dragEnd = (e) => {
  const r = dragging.value && (e.clientX || e.clientY) ? stackEl.value?.querySelector('[data-test="pile-box"]')?.getBoundingClientRect?.() : null
  if (r && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) open.value = false
  dragging.value = false
}
let wideObs = null
watch(stackEl, (el, was) => {
  if (was) wideObs?.unobserve(was)
  if (!el) return emit('width', 0)
  wideObs ||= new ResizeObserver(() => emit('width', stackEl.value?.offsetWidth || 0))
  wideObs.observe(el)
})
onBeforeUnmount(() => wideObs?.disconnect())
window.addEventListener('drop', dragOver, true)
onBeforeUnmount(() => window.removeEventListener('drop', dragOver, true))
// a folder link opened (MainView.vue app.folderJump): the box opens, its folder view at that folder (FolderView.vue takes the jump)
watch(() => app.folderJump, (j) => { if (freshJump(j, app.activeId)) nextTick(() => { open.value = true }) })
// back from Google's screen with a drive-sync press to pick up in this project: the box opens on its files, where the band is (it takes the press)
watch(() => !!project.value && !app.forkNow && driveSyncWaiting(project.value.id), (v) => { if (v) nextTick(() => { view.value = 'files'; open.value = true }) }, { immediate: true })
// Esc: from the plan back to the files, from the files the box closes
const onKey = (e) => { if (e.key !== 'Escape') return; if (view.value === 'plan') showFiles(); else open.value = false }
watch(open, (v) => {
  if (v) {
    lifted.value = tall.value
    scrolled.value = false
    window.addEventListener('click', barKey, true)
    nextTick(measure)
    return window.addEventListener('keydown', onKey)
  }
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('click', barKey, true)
  view.value = 'files'
  // (the fan's tiles fly back by the pile, nowhere near the bar: let down at once)
  if (!grid.value) lifted.value = false
})
watch(tall, (t) => { if (open.value) lifted.value = t })
watch(view, () => { if (open.value) nextTick(measure) })
// (closed when the view changes — compared as one key: a new array each time a message changed, e.g. a card's folder suggestion came, closed it)
watch(() => [app.artifacts.scope, app.activeId, app.convFilter, app.topicFilter].join('\u0000'), () => { open.value = freshJump(app.folderJump, app.activeId) || (!!project.value && driveSyncWaiting(project.value.id)) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); window.removeEventListener('click', barKey, true); boxObs?.disconnect(); if (frame) cancelAnimationFrame(frame) })
</script>

<template>
  <div v-if="items.length || project" ref="stackEl" data-keep-clear class="astack" :class="{ open, small, above: place.mode === 'above', dragging, lifted }" :data-place="place.mode"
    @dragstart="dragging = true" @dragend="dragEnd"
    :style="{ right: `${place.right}px`, bottom: `${place.bottom}px`, '--pile-bottom': `${place.bottom}px` }">
    <div v-if="open" class="scrim" @click="open = false" />

    <!-- fan: the newest sits closest to the pile -->
    <TransitionGroup v-if="!grid" name="fan" tag="div" class="fan">
      <div v-for="(m, i) in open ? items : []" :key="m.id" class="fitem" :style="fanStyle(i)" :draggable="!touch" data-test="pile-item" :data-file="m.content.name" @dragstart="drag($event, [m])">
        <!-- (its ⋯ where the share button was: left of the label, so the tiles stay over the pile) -->
        <button class="more fmore press" data-test="file-more" aria-haspopup="dialog" :aria-label="`${m.content.name} 메뉴 열기`" title="파일 메뉴" @click="moreFile(m, $event, onMore)"><Icon name="more" :size="15" /></button>
        <!-- pressed: opens the file; held · right-clicked: its menu (data-hold-tap — components/holdMenu.js) -->
        <button v-hold="holdFile(m, onHold(m))" data-hold-tap class="fopen press" data-pick-host data-pick-at="corner" :data-picked="isPicked(m.id) ? '' : null" :aria-pressed="pressedAttr(m)" aria-keyshortcuts="Shift+F10" @click="pressFile(m, $event, () => pick(m))">
          <PickMark :msg="m" />
          <span class="label">{{ m.content.name }}<template v-if="hintOf(m) != null"> · <span v-if="hintOf(m)" data-no-i18n>{{ hintOf(m) }}</span><span v-else>맨 위</span></template><em v-if="m.content.edited">편집본</em></span>
          <span class="tile" :class="kindOf(m.content.name)">{{ kindLabel[kindOf(m.content.name)] || 'FILE' }}</span>
        </button>
      </div>
    </TransitionGroup>

    <Transition name="pop" @after-leave="boxGone">
      <div v-if="open && grid" ref="boxEl" class="grid glass" :class="{ planview: view === 'plan', tall: !!boxVars, scrolled }" :style="boxVars" data-test="pile-box" :data-view="view"
        :data-cols="boxVars ? fitted.cols : null" @scroll.passive="scrolled = $event.target.scrollTop > 0">
        <!-- the project's plan to read, in the same box (changing it: the plan sheet) -->
        <template v-if="view === 'plan' && plan">
          <div class="phead">
            <button ref="backEl" class="pback press" data-test="pile-plan-back" @click="showFiles"><Icon name="back" :size="15" /><span>산출물 {{ items.length }}</span></button>
            <b class="ptitle">프로젝트 원칙</b>
          </div>
          <div class="pbody"><ProjectPlanView :data="plan" /></div>
          <div class="pfoot">
            <button class="pedit press" data-test="pile-plan-edit" @click="editPlan">{{ plan.readOnlyWhy ? '원칙 보기' : planEmpty ? '직접 적기' : '고치기 · 바뀐 기록' }}</button>
          </div>
        </template>
        <template v-else>
          <!-- the project's name, and 「이름 바꾸기」 for its owner (change multi-select-messages — PO 2026-12-12: 「프로젝트 제목은 산출물 버튼 누르면
               수정할 수 있어야함」; ProjectRenameSheet.vue, the server checks: lib/projectTitle.js) -->
          <div v-if="project" class="projname" data-test="pile-project-title">
            <b data-no-i18n>{{ project.title || '제목 없는 프로젝트' }}</b>
            <button v-if="!project.member" class="rename press" data-test="pile-project-rename" aria-label="프로젝트 이름 바꾸기" title="프로젝트 이름 바꾸기"
              @click="app.projectRename = { id: project.id, title: project.title || '', from: markRaw($event.currentTarget) }"><Icon name="edit" :size="14" /><span>이름 바꾸기</span></button>
          </div>
          <!-- a project's principles over its files, a group of their own (not one of the outputs): its purpose; pressed, the principles -->
          <button v-if="plan" ref="planBtn" class="plancard press" data-test="pile-plan" @click="showPlan">
            <span class="pic"><Icon name="plan" :size="17" /></span>
            <span class="pmeta"><b>프로젝트 원칙</b><small v-if="planIntent" data-test="pile-plan-intent" data-no-i18n>{{ planIntent }}</small><small v-else>아직 비어 있어요</small></span>
            <Icon name="chevron" :size="14" class="pgo" />
          </button>
          <!-- the project's goals: where each wire stands against the next milestone (the sheet it opens lies over the page) -->
          <ProjectGoals v-if="project" :thread="project" place="pile" @go="open = false" />
          <!-- the project's milestones (a row pressed puts the box away: the room or the mail comes up) -->
          <ProjectMilestones v-if="project" :thread="project" place="pile" @go="open = false" />
          <!-- the project's people: one row each · 초대 · 대화방 (「대화방」 puts the box away: the messenger comes up; 「언급하기」 too: the composer) -->
          <ProjectMembers v-if="project" :thread="project" place="pile" @room="open = false" @mention="open = false" />
          <p v-if="items.length" class="cap" :class="{ outs: !!plan || !!project }" data-test="pile-outputs">{{ caption }} {{ items.length }}개<button class="allshare press" data-test="pile-share-all" @click="shareAll">모두 공유</button>
            <!-- 모두 내려받기: the box's files as one zip (pressed again while it goes: nothing) -->
            <button class="allshare dl press" data-test="pile-download-all" :aria-busy="dl.st.busy ? 'true' : 'false'" title="모두 내려받기" @click="zipAll"><Icon name="down" :size="12" /><span>{{ dl.st.busy ? dl.st.button : '모두 내려받기' }}</span></button>
            <!-- 폴더로 · 최근 순으로: a project's files as folders (drill down, hand a folder) or newest first -->
            <button v-if="foldersOk" class="vt press" data-test="artifact-view-toggle" :data-view="app.artifactView" :aria-pressed="asFolders" :title="asFolders ? '최근 순으로 보기' : '폴더로 보기'"
              :aria-label="asFolders ? '최근 순으로 보기' : '폴더로 보기'" @click="app.setArtifactView(asFolders ? 'recent' : 'folders')"><Icon :name="asFolders ? 'list' : 'folder'" :size="14" /></button></p>
          <p v-else class="cap outs" data-test="pile-outputs-empty">아직 산출물이 없어요. AI가 만든 파일이 여기에 모여요.</p>
          <!-- how 모두 내려받기 goes, under the head while the box is open -->
          <p v-if="dl.st.kind && items.length" class="dlin" :class="dl.st.kind" role="status" aria-live="polite" data-test="pile-dl-note">{{ dl.st.text }}</p>
          <!-- 구글 드라이브 동기화 띠(server lib/driveSync.js): a project's own room only — the sheet lies over the page, the box stays -->
          <DriveSyncBand v-if="project && !app.forkNow" :thread="project" place="pile" />
          <!-- (a folder's 「언급하기」 puts the box away, as a person's does: its chip is in the composer under it) -->
          <FolderView v-if="items.length && asFolders" layout="grid" :items="app.artifacts.items" :start="startAt" :on-pick="pick" :on-hold-file="onHold" :on-more-file="onMore" :on-drag-file="touch ? null : drag" @leave="open = false" @mention="open = false" />
          <div v-else class="cells" data-test="pile-cells">
            <template v-for="sec in foldered ? sections : [{ key: 'all', folder: null, items: app.artifacts.items }]" :key="sec.key">
              <p v-if="sec.folder" class="gsec" data-test="pile-folder" data-no-i18n>{{ sec.folder }}<template v-if="sec.version != null"> · v{{ sec.version }}</template></p>
              <div v-for="x in sec.items" :key="x.msg.id" class="cellw" :draggable="!touch" data-test="pile-item" :data-file="x.msg.content.name" @dragstart="drag($event, [x.msg])">
                <!-- pressed: opens the file; held · right-clicked: its menu (열기 · 팀원에게 공유 · 폴더에 정리) -->
                <button v-hold="holdFile(x.msg, onHold(x.msg))" data-hold-tap class="cell press" data-pick-host data-pick-at="corner" :data-picked="isPicked(x.msg.id) ? '' : null" :aria-pressed="pressedAttr(x.msg)" :title="nameOf(x.msg)" aria-keyshortcuts="Shift+F10" @click="pressFile(x.msg, $event, () => pick(x.msg))">
                  <PickMark :msg="x.msg" />
                  <span class="tile" :class="kindOf(x.msg.content.name)">{{ kindLabel[kindOf(x.msg.content.name)] || 'FILE' }}</span>
                  <small>{{ x.msg.content.name }}<template v-if="x.hint != null"> · <span v-if="x.hint" data-no-i18n>{{ x.hint }}</span><span v-else>맨 위</span></template></small>
                </button>
                <button class="more cmore press" data-test="file-more" aria-haspopup="dialog" :aria-label="`${x.msg.content.name} 메뉴 열기`" title="파일 메뉴" @click="moreFile(x.msg, $event, onMore)"><Icon name="more" :size="14" /></button>
              </div>
            </template>
          </div>
        </template>
      </div>
    </Transition>
    <!-- (its 「언급하기」 puts the box away, as a folder's and a person's do: the chip is in the composer under it) -->
    <FileItemMenu v-if="menu" :msg="menu.msg" :from="menu.from" @close="menu = null" @open="pick(menu.msg)" @mention="open = false" />
    <PileMenu v-if="pileMenu" :caption="caption" :count="items.length" :open="open" :from="pileMenu.from" @close="pileMenu = null" @toggle="open = !open" @share="shareAll" @download="zipAll" />

    <!-- (held · right-clicked · Shift+F10: the pile's menu — a pile with no file keeps the browser's own; on a phone a long press is the menu, never a drag) -->
    <button v-hold="items.length ? onPileHold : null" data-hold-tap class="pile press" :aria-label="`${caption} ${items.length}개${plan ? ' · 프로젝트 원칙' : ''}${project ? ' · 사람' : ''} ${open ? '접기' : '펼치기'}`" :aria-expanded="open" :aria-keyshortcuts="items.length ? 'Shift+F10' : null" :draggable="items.length > 0 && !touch" data-test="pile" @click="open = !open" @dragstart="items.length ? drag($event, items) : $event.preventDefault()">
      <span v-for="(m, i) in pile" :key="m.id" class="tile layer" :class="kindOf(m.content.name)"
        :style="{ transform: `translate(${(pile.length - 1 - i) * -4}px, ${(pile.length - 1 - i) * -5}px) rotate(${(pile.length - 1 - i) * -6}deg)`, zIndex: i }">
        {{ kindLabel[kindOf(m.content.name)] || 'FILE' }}
      </span>
      <!-- (a project's room before any file: its principles' mark) -->
      <span v-if="!items.length" class="tile layer plan" data-test="pile-plan-tile"><Icon name="plan" :size="20" /></span>
      <b v-if="items.length" class="count">{{ items.length }}</b>
    </button>
    <!-- (a project's room: its principles and its people are in the pile too — 「산출물 · 원칙」, 「원칙 · 사람」 before any file) -->
    <span class="name" data-test="pile-name">{{ pileName(plan, items.length, !!project) }}</span>
    <!-- how 모두 내려받기 goes while the box is closed (a phone shows no download bar): left of the pile on a phone (the chat is there), over it
         beside the composer (left of it is the composer) -->
    <p v-if="dl.st.kind && !(open && grid)" class="dlnote" :class="[dl.st.kind, { up: place.mode !== 'above' && !open }]" role="status" aria-live="polite" data-test="pile-dl-note">{{ dl.st.text }}</p>
  </div>
</template>

<style scoped>
.astack { position: absolute; z-index: 8; right: 28px; bottom: 112px; display: flex; flex-direction: column; align-items: center; gap: 6px; transition: bottom .2s, right .3s var(--spring); }
/* a phone's: smaller */
.astack.small .pile { width: 48px; height: 48px; border-radius: 14px; }
.astack.small .tile.layer { width: 32px; height: 32px; border-radius: 9px; font-size: 9.5px; }
.astack.small .name { font-size: 11px; }
.scrim { position: fixed; inset: 0; z-index: -1; }
.astack.dragging .scrim { pointer-events: none; }
.pile { position: relative; width: 64px; height: 64px; border-radius: 18px; display: grid; place-items: center;
  background: var(--composer-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); box-shadow: 0 8px 28px rgba(0, 0, 0, .16);
  animation: bob 3.4s ease-in-out infinite alternate; }
.open .pile { animation: none; }
.name { font-size: 12px; color: var(--text-secondary); text-shadow: 0 1px 6px rgba(255, 255, 255, .35); }
.count { position: absolute; top: -6px; right: -6px; min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; background: #1d1d1f; color: #fff; font-size: 12px; line-height: 22px; text-align: center; z-index: 5; }
.tile { width: 42px; height: 42px; border-radius: 11px; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #fff; background: #6b6b66; box-shadow: 0 3px 10px rgba(0, 0, 0, .18); }
.tile.hwp { background: #1f6fd1; } .tile.doc { background: #2b579a; } .tile.xls { background: #217346; } .tile.ppt { background: #c43e1c; } .tile.pdf { background: #d93025; } .tile.md { background: #3d4451; } .tile.txt { background: #5f6670; } .tile.web { background: #e44d26; } .tile.map { background: #b8860b; } .tile.cad { background: #0b6f88; } .tile.vec { background: #c2570c; } .tile.img { background: #7b3fbf; } .tile.snd { background: #0f8a5f; } .tile.vid { background: #b0223c; }
.layer { position: absolute; transition: transform .3s var(--spring); }
.tile.plan { background: var(--text-primary); color: var(--ink-inverse, #fff); }

/* fan */
.fan { position: absolute; right: 10px; bottom: 74px; width: 0; height: 0; }
.fitem { position: absolute; right: -10px; bottom: 0; display: flex; align-items: center; gap: 10px; transition: transform .38s var(--spring), opacity .25s; }
.fitem .tile { animation: bob 3.2s ease-in-out infinite alternate; animation-delay: inherit; }
.fitem:hover .tile { transform: scale(1.12); }
.fitem, .cellw { cursor: grab; }
.fopen { display: flex; align-items: center; gap: 10px; }
/* (no share button on a tile: its menu has 팀원에게 공유 — held on a phone, right-clicked on a computer) */
.cellw { position: relative; }
.cellw .cell { width: 100%; }
/* a long press is the tile's menu: no text selection, no phone callout under the finger */
@media (pointer: coarse) { .fopen, .cell { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; } }
/* ⋯ — the file's menu for the keyboard and a screen reader (as a chat card's): shown with the pointer or the keyboard's focus, no look of
   its own otherwise; a phone's takes no room (a long press is its menu) but stays in reach of a keyboard */
.more { flex: none; width: 26px; height: 26px; border-radius: 13px; display: grid; place-items: center; background: rgba(29, 29, 31, .72); color: #fff; opacity: 0; transition: opacity .12s; }
.cmore { position: absolute; top: 0; right: 2px; }
.cellw:hover .cmore, .fitem:hover .fmore, .more:focus-visible { opacity: 1; }
@media (hover: none) {
  .more:not(:focus-visible) { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; pointer-events: none; }
}
.vt { float: right; width: 26px; height: 22px; margin-left: 6px; border-radius: 10px; display: grid; place-items: center; background: rgba(127, 127, 127, .14); color: var(--text-primary); }
.allshare { float: right; font-size: 12px; padding: 2px 10px; border-radius: 10px; background: rgba(127, 127, 127, .14); color: var(--text-primary); }
.allshare.dl { display: inline-flex; align-items: center; gap: 3px; margin-right: 6px; padding: 2px 9px 2px 7px; }
.allshare.dl[aria-busy="true"] { opacity: .75; font-variant-numeric: tabular-nums; }
/* how 모두 내려받기 goes: a small note left of the pile (inside the page on a phone) */
.dlnote { position: absolute; right: calc(100% + 10px); bottom: 22px; width: max-content; max-width: min(280px, calc(100vw - 110px)); margin: 0; padding: 7px 12px;
  border-radius: 12px; font-size: 12.5px; line-height: 1.4; color: #fff; background: rgba(29, 29, 31, .86); box-shadow: 0 6px 20px rgba(0, 0, 0, .18);
  -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); overflow-wrap: anywhere; pointer-events: none; }
.dlnote.err { background: rgba(176, 34, 34, .92); }
.dlnote.up { right: 0; bottom: calc(100% + 6px); max-width: min(320px, calc(100vw - 32px)); }
.dlin { clear: both; margin: -4px 4px 10px; font-size: 12px; line-height: 1.4; color: var(--text-secondary); overflow-wrap: anywhere; }
.dlin.err { color: var(--color-error, #c62828); }
.label { max-width: 260px; padding: 5px 12px; border-radius: 9px; background: rgba(29, 29, 31, .78); color: #fff; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
.label em { font-style: normal; margin-left: 6px; font-size: 11px; color: #9fd0ff; }
.fan-enter-from, .fan-leave-to { opacity: 0; transform: translate(0, 0) scale(.6) !important; }

/* grid (many files) */
.grid { position: absolute; right: 0; bottom: 92px; width: min(420px, calc(100vw - 32px)); max-height: 56vh; max-height: min(56dvh, calc(100dvh - var(--pile-bottom, 112px) - 156px)); overflow: auto; border-radius: 20px; padding: 10px 12px 14px; box-shadow: 0 16px 48px rgba(0, 0, 0, .2); }
.cap { margin: 4px 4px 10px; font-size: 12.5px; color: var(--text-secondary); }
.cells { display: grid; grid-template-columns: repeat(var(--box-cols, 4), 1fr); gap: 12px 8px; }
/* a tablet's · a computer's box (change artifact-popup-taller): as wide as its columns, up to the top of the screen — the sizes
   src/artifactScope.js boxFit gave (measure()); lifted over the top bar with its veil while it is open */
.astack.lifted { z-index: 22; }
.grid.tall { width: min(var(--box-w, 420px), calc(100vw - 32px)); max-height: var(--box-max); overscroll-behavior: contain; }
/* its 「N개 · 모두 공유」 line stays at the top while the files scroll under it — a band of the box's glass behind it then */
.grid.tall .cap { position: sticky; top: 0; z-index: 2; }
.grid.tall .cap::before { content: ''; position: absolute; z-index: -1; inset: -14px -16px -8px; pointer-events: none; opacity: 0; transition: opacity .15s;
  background: linear-gradient(var(--regular-bg), var(--regular-bg)), var(--regular-bg); -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px);
  -webkit-mask-image: linear-gradient(#000 calc(100% - 6px), transparent); mask-image: linear-gradient(#000 calc(100% - 6px), transparent); }
.grid.tall.scrolled .cap::before { opacity: 1; }
/* a work folder's name over its files (a row of the grid of its own) */
.gsec { grid-column: 1 / -1; margin: 6px 4px -4px; font-size: 12px; font-weight: 600; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cell { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 6px 2px; border-radius: 12px; }
.cell:hover { background: rgba(0, 0, 0, .05); }
.cell small { width: 100%; font-size: 11.5px; text-align: center; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-all; }
/* a project's principles: their card over the files (a group of its own — the files' caption under a hairline), and the principles
   themselves to read in the box */
.cap.outs { margin-top: 2px; padding-top: 10px; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2)); }
.projname { display: flex; align-items: center; gap: 8px; min-width: 0; margin: 2px 4px 8px; }
.projname b { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.projname .rename { flex: none; display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 10px; border-radius: 14px; font-size: 12.5px; color: var(--text-secondary); background: var(--field-bg, rgba(127, 127, 127, .12)); }
.projname .rename:hover { color: var(--text-primary); }
.plancard { display: flex; align-items: center; gap: 10px; width: 100%; min-width: 0; margin: 2px 0 8px; padding: 9px 10px; border-radius: 14px; text-align: left;
  background: var(--cell-bg, rgba(127, 127, 127, .1)); color: var(--text-primary); }
.plancard:hover { background: var(--field-bg, rgba(127, 127, 127, .16)); }
.pic { flex: none; width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--text-primary); color: var(--ink-inverse, #fff); }
.pmeta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.pmeta b { font-size: 13.5px; font-weight: 600; }
.pmeta small { font-size: 12px; line-height: 1.4; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.pgo { flex: none; color: var(--text-tertiary); }
.grid.planview { display: flex; flex-direction: column; gap: 8px; max-height: 60vh; max-height: min(60dvh, calc(100dvh - var(--pile-bottom, 112px) - 156px)); overflow: hidden; padding: 10px 14px 12px; }
/* (the plan to read in a tablet's · a computer's box: as high as the files' box may grow; its look — the heading, 고치기 at the foot, the
   body scrolling between them — as before) */
.grid.tall.planview { max-height: var(--box-max); }
.phead { flex: none; display: flex; align-items: center; gap: 8px; min-width: 0; }
.pback { flex: none; display: inline-flex; align-items: center; gap: 2px; height: 30px; padding: 0 10px 0 6px; border-radius: 15px; font-size: 12.5px; color: var(--text-primary); background: rgba(127, 127, 127, .14); }
.ptitle { flex: 1; min-width: 0; font-size: 14.5px; font-weight: 600; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-primary); }
.pbody { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 4px 2px 2px; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2)); }
.pfoot { flex: none; display: flex; justify-content: flex-end; padding-top: 8px; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2)); }
.pedit { height: 34px; padding: 0 16px; border-radius: 17px; font-size: 13px; font-weight: 600; background: var(--text-primary); color: var(--ink-inverse, #fff); }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: translateY(12px) scale(.96); }
.pop-enter-active, .pop-leave-active { transition: opacity .2s, transform .25s var(--spring); }

@keyframes bob { from { translate: 0 0; } to { translate: 0 -4px; } }
@media (prefers-reduced-motion: reduce) { .pile, .fitem .tile { animation: none; } }
@media (max-width: 700px) { .label { max-width: 52vw; } }
</style>

<script setup>
// A project's files as folders (2026-12-07 휴대폰 녹화 — 「이 뷰를 폴더 뷰로 볼 수 있는 게 있으면 좋을 것 같기도 하고」 · 「그냥 폴더처럼 떼 있었다면
// 그걸 눌러서 드릴다운 하면 되거나 그 폴더 자체를 내가 이렇게 위임을 할 수 있어야겠지 이렇게 팀원에게」; spec openspec/changes/
// project-folder-view-handover specs/chat-artifacts 「프로젝트의 산출물은 폴더로 본다」): the way back (산출물 › starter › src), the folder's
// folders as tiles (or rows — the right column's list), then its files. A folder pressed opens it; held (a phone), right-clicked or its ⋯ (a
// computer): its menu — 열기 · 언급하기 (its chip in the chat composer, as a drag does — 2026-12-08) · 이 폴더 맡기기 (the project's owner, or the
// person holding a folder it is in — HandoverSheet.vue) · 팀원에게 공유 (a link to the folder) · who has it. Dragged (a computer), it goes onto
// the chat composer as a folder chip.
// A folder someone has is marked with their name and its stage (맡김 · 받음 · 진행 · 돌려줌 · 반영). A file is what it was in the box and the
// list: pressed it opens, held · right-clicked its menu — the parent's (ArtifactStack.vue · ArtifactList.vue give their handlers).
// 파일 여러 개 고르기(change file-multi-select): while files are picked, a file presses to pick, holds to the picked files' menu
import PickMark from './PickMark.vue'
import { pressFile, holdFile, moreFile, isPicked, pressedAttr } from '../fileSelect.js'
import { ref, computed, watch, markRaw } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import FolderMenu from './FolderMenu.vue'
import { hold as vHold } from './holdMenu.js'
import { closeHint, touchOnly } from '../holdHint.js'
import { startFolderDrag } from '../fileDrag.js'
import { useApp } from '../stores/app.js'
import { useTeam } from '../stores/team.js'
import { kindOf, kindLabel } from '../artifacts.js'
import { folderTree, folderAt, handedAt, handedOver, mayHandHere, freshJump, filesUnder } from '../folderView.js'
// a folder's 「내려받기」: its files (its folders' too) as one zip, that folder at the top (change artifacts-download-all)
import { useZipDownload } from '../artifactsZip.js'
import { whenText } from '../threadList.js'
import { topicPath } from '../projectTopics.js'

// items: the view's files (app.artifacts.items) · layout: 'grid' (the box by the composer) or 'rows' (the right column's list) · start: the
// folder it opens at (a handed folder's sub-room: that folder) · file handlers: the parent's (pressed, held, ⋯, dragged)
const props = defineProps({
  items: { type: Array, default: () => [] },
  layout: { type: String, default: 'grid' },
  start: { type: String, default: '' },
  onPick: { type: Function, required: true },
  onHoldFile: { type: Function, required: true },
  onMoreFile: { type: Function, required: true },
  onDragFile: { type: Function, default: null },
})
// leave: a folder's way to its sub-room was taken — the box puts itself away · mention: 「언급하기」 — the box puts itself away too (the composer
// is under it), as for a person (ProjectMembers.vue)
const emit = defineEmits(['leave', 'mention'])
const app = useApp()
const team = useTeam()
const router = useRouter()
// (a folder link opened — app.folderJump, MainView.vue: taken once, by the folder view of that project's room on screen)
const jump = () => {
  const j = app.folderJump
  if (!freshJump(j, app.activeId) || app.topicFilter) return null
  app.folderJump = null
  return j.path
}
const at = ref(jump() ?? (props.start || ''))
watch(() => props.start, (s) => { at.value = s || '' })
watch(() => app.folderJump, () => { const p = jump(); if (p != null) at.value = p })
const tree = computed(() => folderTree(props.items))
const here = computed(() => folderAt(tree.value, at.value))
// (the folder shown is gone — its files moved: the nearest one there is where it stays)
watch(() => here.value.moved, (m) => { if (m) at.value = here.value.path })
const go = (p) => { at.value = p || '' }
const handovers = computed(() => app.handoverList)
const can = computed(() => app.handoverCan)
const handed = (p) => handedAt(handovers.value, p)
const inside = computed(() => handedOver(handovers.value, here.value.path))
const label = (m) => kindLabel[kindOf(m.content.name)] || 'FILE'
const touch = touchOnly()
const mark = (h) => (h ? `${h.to?.name || ''} · ${h.stageText}` : '')

// a folder's menu: held, right-clicked, Shift+F10 or its ⋯ — the focus goes back to the tile (none after a long press); thread: the room it
// was opened in (its folder is that room's project's)
const menu = ref(null)
const focusBack = () => { const a = document.activeElement; return a && a !== document.body ? a : null }
const onHold = (f) => (el, how) => { closeHint(); const from = how?.touch ? null : focusBack(); menu.value = { folder: f, from: from ? markRaw(from) : null, thread: app.activeId } }
const onMore = (f, e) => { closeHint(); menu.value = { folder: f, from: markRaw(e.currentTarget), thread: app.activeId } }
const canHand = (p) => mayHandHere(can.value, p) && !handed(p)
function hand(f) {
  menu.value = null
  app.handoverSheet = { threadId: app.activeId, path: f.path }
}
// a folder dragged (a computer — a phone's long press is its menu): onto the chat composer it is a chip, and with a person @ the message
// hands it to them (2026-12-07 08:36 녹화 — 「요 폴더를 드래그해서 멘션해 가지고 줄 수 있잖아」; Composer.vue, src/fileDrag.js pfolder)
const dragFolder = (e, f) => startFolderDrag(e, { src: 'pfolder', thread: app.activeId, path: f.path })
// 언급하기 (2026-12-08 「여기도 사람처럼 언급하기 컨텍스트 메뉴를」 — a phone and a tablet have no drag): the folder's chip in the composer of the room
// the menu was opened in — the same chip a drop makes (Composer.vue takes app.mentionFolder, as app.mentionPerson for a person)
function mention(f) {
  const at = menu.value?.thread || app.activeId
  menu.value = null
  if (!at || !f?.path) return
  emit('mention')
  app.mentionFolder = { thread: at, path: f.path, name: f.name }
}
// 팀원에게 공유: a link to the folder (only the project's people open it — server lib/projectFolderRef.js)
function share(f) {
  menu.value = null
  team.startFolderShare({ threadId: app.activeId, path: f.path, title: app.active?.title || '' })
}
// 내려받기: the folder's files as 「<폴더>.zip」 — said on the menu's item while it goes; the menu closes once it is saved, says why if not
const dl = useZipDownload()
async function download(f) {
  const ids = filesUnder(props.items, f.path, Infinity).map((m) => m.id)
  if ((await dl.start({ ids, name: `${f.name}.zip`, under: f.path })) && menu.value?.folder?.path === f.path) menu.value = null
}
function room(conv) {
  menu.value = null
  if (!conv) return
  emit('leave')
  router.push(topicPath(app.activeId, conv))
}
</script>

<template>
  <div class="fview" :class="`fv-${layout}`" data-test="folder-view" :data-path="here.path">
    <!-- the way back: 산출물 › starter › src (it scrolls sideways when long — a phone) -->
    <nav class="crumbs" aria-label="폴더 경로" data-test="folder-crumbs">
      <template v-for="(c, i) in here.crumbs" :key="c.path">
        <Icon v-if="i" name="chevron" :size="11" class="sep" />
        <button v-if="i < here.crumbs.length - 1" class="crumb press" :data-test="i ? 'folder-crumb' : 'folder-crumb-top'" :data-path="c.path" @click="go(c.path)">
          <template v-if="i"><span data-no-i18n>{{ c.name }}</span></template><template v-else>산출물</template>
        </button>
        <b v-else class="crumb now" aria-current="location" data-test="folder-crumb-now"><template v-if="i"><span data-no-i18n>{{ c.name }}</span></template><template v-else>산출물</template></b>
      </template>
    </nav>
    <!-- inside a folder someone has: whose it is -->
    <p v-if="inside" class="inside" data-test="folder-inside"><Icon name="hand" :size="13" /> <span data-no-i18n>{{ inside.to?.name }}</span> 님이 맡은 폴더 · {{ inside.stageText }}</p>

    <div class="cells" data-test="folder-cells">
      <!-- the folder's folders -->
      <div v-for="f in here.folders" :key="`d:${f.path}`" class="cellw folder" :draggable="!touch" data-test="folder-tile" :data-path="f.path" :data-handed="handed(f.path) ? handed(f.path).stage : null"
        @dragstart="dragFolder($event, f)">
        <button v-hold="onHold(f)" data-hold-tap class="cell press" :title="f.path" aria-keyshortcuts="Shift+F10" :aria-label="`${f.name} 폴더 · 파일 ${f.count}개${handed(f.path) ? ` · ${mark(handed(f.path))}` : ''}`" @click="go(f.path)">
          <span class="tile dir"><Icon name="folder" :size="layout === 'rows' ? 17 : 20" /></span>
          <span class="meta">
            <b data-no-i18n>{{ f.name }}</b>
            <small><template v-if="handed(f.path)"><em class="hand" data-test="folder-handed"><span data-no-i18n>{{ handed(f.path).to?.name }}</span> · {{ handed(f.path).stageText }}</em></template><template v-else>파일 {{ f.count }}개</template></small>
          </span>
          <Icon v-if="layout === 'rows'" name="chevron" :size="13" class="go" />
        </button>
        <button class="more press" data-test="folder-more" aria-haspopup="dialog" :aria-label="`${f.name} 폴더 메뉴 열기`" title="폴더 메뉴" @click="onMore(f, $event)"><Icon name="more" :size="14" /></button>
      </div>
      <!-- its files -->
      <div v-for="x in here.files" :key="x.msg.id" class="cellw" :draggable="!touch && !!onDragFile" data-test="pile-item" :data-file="x.msg.content.name" @dragstart="onDragFile && onDragFile($event, [x.msg])">
        <button v-hold="holdFile(x.msg, onHoldFile(x.msg))" data-hold-tap class="cell press" data-pick-host :data-pick-at="layout === 'rows' ? null : 'corner'" :data-picked="isPicked(x.msg.id) ? '' : null" :aria-pressed="pressedAttr(x.msg)" :title="x.msg.content.name" aria-keyshortcuts="Shift+F10" data-test="folder-file" :data-file="x.msg.content.name" @click="pressFile(x.msg, $event, () => onPick(x.msg))">
          <PickMark :msg="x.msg" />
          <span class="tile" :class="kindOf(x.msg.content.name)">{{ label(x.msg) }}</span>
          <span class="meta"><b data-no-i18n>{{ x.msg.content.name }}</b><small v-if="layout === 'rows'">{{ whenText(x.msg.created_at) }}</small></span>
        </button>
        <button class="more press" data-test="file-more" aria-haspopup="dialog" :aria-label="`${x.msg.content.name} 메뉴 열기`" title="파일 메뉴" @click="moreFile(x.msg, $event, onMoreFile)"><Icon name="more" :size="14" /></button>
      </div>
    </div>
    <FolderMenu v-if="menu" :folder="menu.folder" :from="menu.from" :handed="handed(menu.folder.path)" :can-hand="canHand(menu.folder.path)"
      @close="menu = null" @open="go(menu.folder.path); menu = null" @mention="mention(menu.folder)" @hand="hand(menu.folder)" @share="share(menu.folder)" @room="room" :dl="dl.st" @download="download(menu.folder)" />
  </div>
</template>

<style scoped>
.fview { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.crumbs { display: flex; align-items: center; gap: 2px; min-width: 0; overflow-x: auto; white-space: nowrap; scrollbar-width: none; padding: 0 2px; }
.crumbs::-webkit-scrollbar { display: none; }
.crumb { flex: none; height: 26px; padding: 0 8px; border-radius: 13px; font-size: 12.5px; color: var(--text-secondary); background: transparent; }
button.crumb:hover { background: var(--field-bg); color: var(--text-primary); }
.crumb.now { display: inline-flex; align-items: center; font-weight: 600; color: var(--text-primary); }
.sep { flex: none; color: var(--text-tertiary); }
.inside { margin: 0 4px; display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--text-secondary); }
.tile { flex: none; width: 42px; height: 42px; border-radius: 11px; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #fff; background: #6b6b66; box-shadow: 0 3px 10px rgba(0, 0, 0, .18); }
/* a folder: its own colour (not one of the files' kinds) */
.tile.dir { background: #2f7fd8; }
.tile.hwp { background: #1f6fd1; } .tile.doc { background: #2b579a; } .tile.xls { background: #217346; } .tile.ppt { background: #c43e1c; } .tile.pdf { background: #d93025; } .tile.md { background: #3d4451; } .tile.txt { background: #5f6670; } .tile.web { background: #e44d26; } .tile.map { background: #b8860b; } .tile.cad { background: #0b6f88; } .tile.vec { background: #c2570c; } .tile.img { background: #7b3fbf; } .tile.snd { background: #0f8a5f; } .tile.vid { background: #b0223c; }
.cellw { position: relative; min-width: 0; }
.cellw[draggable="true"] { cursor: grab; }
.hand { font-style: normal; color: var(--color-info, #2a78d6); font-weight: 600; }
/* ⋯ — the menu for the keyboard and a screen reader: with the pointer or the keyboard's focus (a touch screen: held is its menu) */
.more { position: absolute; width: 26px; height: 26px; border-radius: 13px; display: grid; place-items: center; background: rgba(29, 29, 31, .72); color: #fff; opacity: 0; transition: opacity .12s; }
.cellw:hover .more, .more:focus-visible { opacity: 1; }
@media (hover: none) {
  .more:not(:focus-visible) { width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; pointer-events: none; }
}
@media (pointer: coarse) { .cell { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; } }

/* the box by the composer: a grid of tiles, the name under each (fv-: the parents' scoped .grid · .rows reach a child's root — not those) */
/* (its columns: the open pile's box says how many on a tablet or a computer — ArtifactStack.vue --box-cols, src/artifactScope.js boxFit) */
.fv-grid .cells { display: grid; grid-template-columns: repeat(var(--box-cols, 4), 1fr); gap: 12px 8px; }
.fv-grid .cell { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 6px 2px; border-radius: 12px; }
.fv-grid .cell:hover { background: rgba(0, 0, 0, .05); }
.fv-grid .meta { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 1px; min-width: 0; }
.fv-grid .meta b { width: 100%; font-size: 11.5px; font-weight: 500; text-align: center; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-all; }
.fv-grid .meta small { font-size: 10.5px; color: var(--text-tertiary); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fv-grid .more { top: 0; right: 2px; }

/* the right column's list: rows, the folders first */
.fv-rows .cells { display: flex; flex-direction: column; gap: 2px; }
.fv-rows .cellw { display: flex; align-items: center; border-radius: 14px; }
.fv-rows .cellw:hover { background: var(--field-bg); }
.fv-rows .cell { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 7px 8px; text-align: left; border-radius: 14px; color: var(--text-primary); }
.fv-rows .tile { width: 36px; height: 36px; border-radius: 10px; font-size: 10px; box-shadow: 0 2px 8px rgba(0, 0, 0, .14); }
.fv-rows .meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.fv-rows .meta b { font-size: 13.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fv-rows .folder .meta b { font-weight: 600; }
.fv-rows .meta small { font-size: 11.5px; color: var(--text-tertiary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fv-rows .go { flex: none; color: var(--text-tertiary); }
.fv-rows .more { position: static; flex: none; margin-right: 6px; background: var(--button-bg); color: var(--text-secondary); }
</style>

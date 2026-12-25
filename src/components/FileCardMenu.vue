<script setup>
// A chat file card's menu (2026-11-28 휴대폰 사진: under every file card 「‘…’에 정리할까요? (확신 65%) [정리] · 다른 폴더 고르기」 took most
// of the screen — 「화면이 정신없으니 하단의 공유, 프로젝트로 등록, 폴더 정리 등 모든 것들 콘텍스트 메뉴로. 모바일에선 길게 누를때」). Opened by
// holding the card (a phone), right-clicking it or its ⋯ (a computer — Message.vue); pressing the card still opens the file.
//   menu   열기 (what pressing the card does) · 언급하기 (its chip in the chat composer, as a drag of the card does — 2026-12-08 「파일에도
//          있어야」: a phone and a tablet have no drag) · 팀원에게 공유 (a card that can be shared) · 폴더에 정리: the judge's folder 「‘견적서’에 정리」
//          (확신도 N%) or a new one 「새 폴더를 만들어 정리: <이름>」, 「다른 폴더 고르기」 — filed: 「‘…’에 정리했어요 · 폴더에서 열어요」 ·
//          내려받기 (after 팀원에게 공유 — 2026-12-10 「다운받기도 해야 해요」: the file as it is now, read where it is, under the name shown —
//          src/artifactsZip.js saveArtifact; change artifacts-download-all) · last, under a line: 내 산출물 목록에서 삭제 · 복원
//   remove the confirm step of 내 산출물 목록에서 삭제 (the focus on 취소)
//   pick   the folders that can take it (edit or more, server lib/folders/filing.js) and a new folder's name
// The filing itself is the card's (useFiling.js — the card's dot shows while a suggestion waits).
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Icon from './Icon.vue'
import { useTeam, shareable } from '../stores/team.js'
import { useApp } from '../stores/app.js'
import { mentionItem } from '../fileDrag.js'
import { menuKeys } from '../menuKeys.js'
import { saveArtifact, FAILED } from '../artifactsZip.js'
// 다른 앱으로 보내기: the file's link for whoever signs in (change file-share-external-link)
import ShareLinkStep from './ShareLinkStep.vue'
// 프로젝트로 시작 · 여러 개 고르기 (change file-multi-select): the answer menu's 「프로젝트로 시작」 for a file, and picking several files
import { useRouter } from 'vue-router'
import { pick as picking, startPick } from '../fileSelect.js'
import { isCard, canProject } from '../fileSelectRules.js'
import { startFilesProject } from '../fileBatch.js'

// filing: the card's useFiling() (null: a card that is not filed — one opened from a folder, one with no file behind it)
// hint: what pressing the card does (「눌러서 바로 편집」 …) · from: where the focus goes back to (the ⋯; none after a long press)
const props = defineProps({ msg: Object, filing: { type: Object, default: null }, hint: { type: String, default: '' }, from: { type: Object, default: null } })
// mention: 「언급하기」 was pressed — the pile puts its box away (the composer is under it), as for a folder and a person
const emit = defineEmits(['close', 'open', 'mention'])
const team = useTeam()
const app = useApp()
const step = ref('menu')
const sheet = ref(null)
const c = computed(() => props.msg?.content || {})
const f = computed(() => props.filing)
// (a private card — a mail's attachment, its edit: mine only — has no 공유, as its card had no 공유 button)
const canShare = computed(() => !c.value.private && shareable(props.msg))

function close(back = false) {
  emit('close')
  if (back && props.from?.isConnected) props.from.focus?.({ preventScroll: true })
}
async function focusFirst() {
  await nextTick()
  ;(sheet.value?.querySelector('[role="menuitem"]:not([disabled])') || sheet.value?.querySelector('input') || sheet.value)?.focus?.()
}
onMounted(() => { f.value?.load?.(); focusFirst() })
function open() { emit('open'); close() }
function share() { const m = props.msg; close(); team.startShare([m]) }
// 언급하기: the item a drag of this card drops, for the chat composer on the page (Composer.vue takes app.mentionFile) — shown only while one
// is here to take it (a merged or discarded working copy's room shows no composer: there it is not offered, as a drop has nowhere to land)
const item = computed(() => mentionItem(props.msg))
const canMention = computed(() => !!item.value && (app.composers || 0) > 0)
function mention() { const it = item.value; emit('mention'); close(); app.mentionFile = { item: it } }
// (a menu closed meanwhile — Esc, the veil — takes no focus back later; busy: one filing at a time, the item keeps the focus — aria-disabled)
let gone = false
onBeforeUnmount(() => { gone = true })
// 내려받기: a card with somewhere its file is (an address, the workspace, the project's folder, a private copy, the folder it was filed in) —
// the server reads it there for this person (GET /api/artifacts/:id/raw); saved, the menu closes; refused, it says why here
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const canDownload = computed(() => props.msg?.kind === 'file' && ID.test(String(props.msg?.id || '')) && !!(c.value.url || c.value.path || c.value.projectFile || c.value.private?.key || c.value.filing?.filed))
const dl = reactive({ busy: false, err: '' })
async function download() {
  if (dl.busy) return
  dl.busy = true
  dl.err = ''
  try {
    await saveArtifact(props.msg)
    if (!gone) close(true)
  } catch (e) { if (!gone) dl.err = e?.message || FAILED } finally { dl.busy = false }
}
// 프로젝트로 시작: the confirm card for this file (src/fileBatch.js — the answer menu's flow): the item says it is working until the card is in
// the chat (the menu closes then, the card brought into view); a failure stays under the items
const router = useRouter()
const canStart = computed(() => canProject(props.msg))
const proj = reactive({ busy: false, err: '' })
async function toProject() {
  if (proj.busy) return
  proj.busy = true
  proj.err = ''
  try {
    await startFilesProject(app, router, [props.msg])
    if (!gone) close()
  } catch (e) { if (!gone) proj.err = e?.message || '프로젝트 카드를 만들지 못했어요. 다시 눌러 주세요.' } finally { proj.busy = false }
}
// 내 산출물 목록에서 삭제 · 복원 (change artifact-list-remove): this device's list of this person's room only (src/artifactRemoval.js) — the
// chat, the file and the folder stay as they are. The last item of the menu, apart: the order above it is spec chat-artifacts 「파일 공유는
// 파일 메뉴에 있다」's. The person and room the menu opened in are checked again when it is confirmed.
const removalKey = app.artifactRemovalKey
const canRemove = computed(() => removalKey && removalKey === app.artifactRemovalKey && isCard(props.msg)
  && app.artifactCandidates.items.some((x) => x.msg.id === props.msg.id))
// taken out: a file of this list that the list does not show (its own card taken out, or — in a project — a newer card of its path)
const removed = computed(() => canRemove.value && !app.artifacts.items.some((x) => x.msg.id === props.msg.id))
// '' · 'stale' (the person, the room or the list changed while the menu was open — a new edition took this card's place) · 'save' (storage refused)
const removalError = ref('')
const cancelRemoval = ref(null)
const confirmingId = ref(null)
async function confirmRemoval() {
  confirmingId.value = props.msg.id
  step.value = 'remove'
  await nextTick()
  cancelRemoval.value?.focus()
}
function updateRemoval(remove) {
  if (!canRemove.value || (remove && (confirmingId.value !== props.msg.id || removed.value))) { removalError.value = 'stale'; return }
  if (!app.setArtifactRemoved(removalKey, props.msg, remove)) { removalError.value = 'save'; return }
  close(true)
}
// 여러 개 고르기: this file picked, the picking on (the bar in the composer's place — a page with a chat column; not while picking already)
const canPick = computed(() => isCard(props.msg) && picking.hosts > 0 && !picking.on)
function startPicking() { const m = props.msg; close(); startPick(m) }
async function file(to) {
  if (f.value.busy) return
  if ((await f.value.fileIt(to)) && !gone) close(true)
}
async function pick() {
  f.value.err = ''
  step.value = 'pick'
  // (the sheet holds the focus — Esc still closes it — while the folders come; then the first of them, unless the person went on already)
  await nextTick()
  sheet.value?.focus()
  await f.value.loadList()
  if (!gone && (document.activeElement === sheet.value || !sheet.value?.contains(document.activeElement))) focusFirst()
}
function back() { removalError.value = ''; step.value = 'menu'; if (f.value) f.value.err = ''; focusFirst() }
// 다른 앱으로 보내기 (the same files 팀원에게 공유 takes — the server checks it again): its step in this menu
function sendOut() { step.value = 'link' }
function openFolder() { close(); f.value.openFolder() }
const newName = computed({ get: () => f.value?.newName || '', set: (v) => { f.value.newName = v } })
</script>

<template>
  <Teleport to="body">
    <div class="veil" data-test="file-menu-veil" @click.self="close(true)">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="파일 메뉴" tabindex="-1" data-test="file-menu" :data-step="step"
        @keydown.esc.stop.prevent="close(true)">
        <header>
          <button v-if="step !== 'menu'" class="x press" aria-label="뒤로" data-test="file-menu-back" @click="back"><Icon name="back" :size="17" /></button>
          <div class="hd">
            <h2>{{ step === 'remove' ? '내 산출물 목록에서 삭제할까요?' : step === 'pick' ? '정리할 지식 고르기' : step === 'link' ? '다른 앱으로 보내기' : '파일' }}</h2>
            <p class="sub" data-no-i18n>{{ c.name }}</p>
          </div>
          <button class="x press" aria-label="닫기" data-test="file-menu-close" @click="close(true)"><Icon name="close" :size="17" /></button>
        </header>

        <div v-if="step === 'menu'" class="menu menu-scroll" role="menu" @keydown="menuKeys">
          <button class="mi press" role="menuitem" data-test="file-menu-open" @click="open">
            <span class="ic"><Icon name="eye" :size="18" /></span><span class="mt"><b>열기</b><small v-if="hint">{{ hint }}</small></span>
          </button>
          <button v-if="canMention" class="mi press" role="menuitem" data-test="file-menu-mention" @click="mention">
            <span class="ic"><Icon name="at" :size="18" /></span><span class="mt"><b>언급하기</b><small>입력창에 이 파일을 넣어요 · 보내면 AI에게 이 파일로 물어요</small></span>
          </button>
          <button v-if="canShare" class="mi press" role="menuitem" data-test="file-menu-share" @click="share">
            <span class="ic"><Icon name="team" :size="18" /></span><span class="mt"><b>팀원에게 공유</b><small>팀원을 골라 이 파일을 보내요</small></span><Icon name="chevron" :size="14" />
          </button>
          <button v-if="canDownload" class="mi press" role="menuitem" data-test="file-menu-download" :aria-disabled="dl.busy ? 'true' : null" @click="download">
            <span class="ic"><Icon name="down" :size="18" /></span><span class="mt"><b>{{ dl.busy ? '내려받는 중…' : '내려받기' }}</b><small>이 파일을 기기에 저장해요</small></span>
          </button>
          <button v-if="canShare" class="mi press" role="menuitem" data-test="file-menu-send-out" @click="sendOut">
            <span class="ic"><Icon name="share" :size="18" /></span><span class="mt"><b>다른 앱으로 보내기</b><small>카톡 · 문자 · SNS 로 링크를 보내요 · 받은 사람은 로그인하면 봐요</small></span><Icon name="chevron" :size="14" />
          </button>
          <button v-if="canStart" class="mi press" role="menuitem" data-test="file-menu-project" :aria-disabled="proj.busy ? 'true' : null" :aria-busy="proj.busy ? 'true' : null" @click="toProject">
            <span class="ic"><Icon name="folder" :size="18" /></span><span class="mt"><b :class="{ 'shimmer-text': proj.busy }">{{ proj.busy ? '프로젝트 카드를 준비하고 있어요…' : '프로젝트로 시작' }}</b><small>이 파일을 담아 새 프로젝트를 만들어요 · 만들기 전에 한 번 더 물어봐요</small></span><Icon name="chevron" :size="14" />
          </button>
          <button v-if="canPick" class="mi press" role="menuitem" data-test="file-menu-pick" @click="startPicking">
            <span class="ic"><Icon name="check" :size="18" /></span><span class="mt"><b>여러 개 고르기</b><small>이 파일을 고르고, 다른 파일이나 글을 눌러 더 골라요</small></span>
          </button>
          <!-- (a group of the menu's items, named — its heading is only seen: role="menu" holds menu items alone) -->
          <div v-if="f" class="grp" role="group" aria-label="지식에 정리" data-test="file-menu-filing">
            <p class="sec" aria-hidden="true">지식에 정리</p>
            <button v-if="f.filed" class="mi press" role="menuitem" data-test="file-menu-filed" @click="openFolder">
              <span class="ic ok"><Icon name="check" :size="18" /></span>
              <span class="mt"><b>{{ f.filed.already ? `이미 ‘${f.filed.name}’에 있어요` : `‘${f.filed.name}’에 정리했어요` }}</b><small>지식에서 열어요</small></span><Icon name="chevron" :size="14" />
            </button>
            <template v-else>
              <button v-if="f.state === 'loading' || f.state === 'idle'" class="mi" role="menuitem" disabled data-test="file-menu-finding">
                <span class="ic"><Icon name="folder" :size="18" /></span><span class="mt"><b class="shimmer-text">알맞은 지식을 찾고 있어요…</b></span>
              </button>
              <button v-else-if="f.sug?.folder" class="mi press" role="menuitem" data-test="file-menu-file" :aria-disabled="f.busy ? 'true' : null" @click="file({ slug: f.sug.folder.slug, sub: f.sug.sub || '' })">
                <span class="ic"><Icon name="folder" :size="18" /></span>
                <span class="mt"><b data-test="file-menu-file-label">{{ f.busy ? '정리하는 중…' : `‘${f.where}’에 정리` }}</b><small>추천 · 확신도 {{ f.pct }}%</small></span><i class="tag">추천</i>
              </button>
              <button v-else-if="f.sug?.newFolder" class="mi press" role="menuitem" data-test="file-menu-new" :aria-disabled="f.busy ? 'true' : null" @click="file({ newFolder: f.sug.newFolder.name })">
                <span class="ic"><Icon name="plus" :size="18" /></span>
                <span class="mt"><b data-test="file-menu-new-label">{{ f.busy ? '만드는 중…' : `새 지식을 만들어 정리: ${f.sug.newFolder.name}` }}</b><small>맞는 지식이 없어 새 지식을 추천해요</small></span><i class="tag">추천</i>
              </button>
              <button v-if="f.state !== 'loading' && f.state !== 'idle'" class="mi press" role="menuitem" data-test="file-menu-other" @click="pick">
                <span class="ic"><Icon name="list" :size="18" /></span><span class="mt"><b>{{ f.sug?.folder || f.sug?.newFolder ? '다른 지식 고르기' : '지식 고르기' }}</b><small>편집할 수 있는 지식 중에서 직접 골라요</small></span><Icon name="chevron" :size="14" />
              </button>
            </template>
          </div>
          <!-- (the list's own item: last, under a line — what takes a file out of sight goes below what uses it) -->
          <div v-if="canRemove" class="grp end" role="group" aria-label="내 산출물 목록" data-test="file-menu-list">
            <button v-if="removed" class="mi press" role="menuitem" data-test="file-menu-restore" @click="updateRemoval(false)">
              <span class="ic"><Icon name="undo" :size="18" /></span><span class="mt"><b>내 산출물 목록에 복원</b><small>이 기기에서 다시 표시해요</small></span>
            </button>
            <button v-else class="mi press" role="menuitem" data-test="file-menu-remove" @click="confirmRemoval">
              <span class="ic danger"><Icon name="trash" :size="18" /></span><span class="mt"><b>내 산출물 목록에서 삭제</b><small>이 기기에서만 목록에서 빼요</small></span>
            </button>
          </div>
        </div>

        <div v-else-if="step === 'remove'" class="removal menu-scroll">
          <p>이 기기의 내 목록에서만 사라져요. 대화와 원본 파일, 다른 사람의 목록은 그대로예요.</p>
          <p>대화의 파일 메뉴에서 다시 복원할 수 있어요.</p>
          <footer>
            <button ref="cancelRemoval" class="pill-btn" data-test="file-menu-remove-cancel" @click="back">취소</button>
            <button class="go" data-test="file-menu-remove-confirm" @click="updateRemoval(true)">목록에서 삭제</button>
          </footer>
        </div>
        <ShareLinkStep v-else-if="step === 'link'" :msg="msg" />

        <template v-else-if="step === 'pick' && f">
          <p v-if="!f.list" class="wait shimmer-text" role="status">지식을 불러오는 중…</p>
          <p v-else-if="!f.list.length" class="none" role="status">정리할 수 있는 지식이 없어요. 편집 권한이 있는 지식만 고를 수 있어요.</p>
          <div v-else class="menu list scroll" role="menu" aria-label="정리할 지식" data-test="file-menu-pick" @keydown="menuKeys">
            <button v-for="x in f.list || []" :key="x.slug" class="mi opt press" role="menuitem" data-test="file-menu-folder" :data-slug="x.slug" :aria-disabled="f.busy ? 'true' : null" @click="file({ slug: x.slug })">
              <span class="ic"><Icon name="folder" :size="16" /></span><span class="mt"><b data-no-i18n>{{ x.name }}</b></span>
            </button>
          </div>
          <form class="nf" @submit.prevent="newName.trim() && file({ newFolder: newName.trim() })">
            <input v-model="newName" placeholder="새 지식 이름" maxlength="40" aria-label="새 지식 이름" data-test="file-menu-new-name" />
            <button class="go press" type="submit" :disabled="f.busy || !newName.trim()" data-test="file-menu-new-go">새 지식에 정리</button>
          </form>
        </template>

        <p v-if="removalError === 'stale'" class="err" role="alert" data-test="file-menu-removal-error">그사이 목록이 바뀌어서 빼지 않았어요. 메뉴를 다시 열어 주세요.</p>
        <p v-else-if="removalError" class="err" role="alert" data-test="file-menu-removal-error">목록 변경을 저장하지 못했어요. 기기 저장 공간과 파일을 확인해 주세요.</p>
        <p v-else-if="f?.err || dl.err || proj.err" class="err" role="alert" data-test="file-menu-error">{{ f?.err || dl.err || proj.err }}</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* (the answer's menu's look — AnswerShareSheet.vue: a dialog on a computer, a sheet from the bottom on a phone) */
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(420px, 100%); min-width: 0; box-sizing: border-box; max-height: min(86vh, 720px); max-height: min(86dvh, 720px); border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 8px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 8px; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.menu, .grp { display: flex; flex-direction: column; gap: 2px; min-height: 0; }
.list { overflow: auto; }
.mi { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 7px 10px; border-radius: 16px; text-align: left; color: var(--text-primary); }
.mi:hover:not(:disabled):not([aria-disabled="true"]) { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.mi:disabled, .mi[aria-disabled="true"] { opacity: .6; }
.mi.opt { min-height: 44px; }
.ic { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.ic.ok { color: var(--color-success); }
.mt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mt b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.mt small { font-size: 12px; color: var(--text-secondary); line-height: 1.35; overflow-wrap: anywhere; }
.sec { margin: 8px 10px 2px; font-size: 11.5px; font-weight: 600; color: var(--text-secondary); }
.tag { font-style: normal; font-size: 11px; padding: 2px 7px; border-radius: 8px; background: rgba(42, 120, 214, .16); color: var(--color-info); flex: none; }
.none, .wait { font-size: 13px; color: var(--text-secondary); margin: 8px 4px; }
.nf { display: flex; gap: 6px; }
.nf input { flex: 1; min-width: 0; height: 38px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14px; outline: 0; }
.go { flex: none; height: 38px; padding: 0 14px; border-radius: 19px; background: var(--text-primary); color: var(--text-primary-on); font-size: 13.5px; font-weight: 600; }
.grp.end { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--hairline); }
.danger { color: var(--color-error); }
.removal p { font-size: 14px; line-height: 1.5; margin: 8px 4px; }
.removal footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.removal .go { color: white; background: #bc3030; }
.sheet[data-step="remove"] .sub { white-space: normal; overflow-wrap: anywhere; }
.go:disabled { opacity: .45; }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 86vh; max-height: 86dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>

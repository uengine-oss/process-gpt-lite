<script setup>
import { api } from '../api.js'
import { imeModel } from '../imeModel.js'
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import ComposerTeam from './team/ComposerTeam.vue'
import { useTeammateMention } from './team/useTeammateMention.js'
import FolderAttach from './folders/FolderAttach.vue'
// the box's 「+」: 에이전트 변경 · 파일 첨부 (· 폴더) · 패널 등록 — what shows where: src/composerPlus.js
import ComposerPlus from './ComposerPlus.vue'
import { agentFor } from '../chatAgent.js'
import { agentKeyOf, folderOffer, plusItems } from '../composerPlus.js'
import { coarse, keyboardUp } from '../viewport.js'
import { createDictation, MESSAGES } from '../useDictation.js'
import { dictationRecognition } from '../dictationRecognition.js'
// a file of the app dragged onto the composer (src/fileDrag.js): a chip, and the turn reads that file (server lib/fileRefs.js turnRefs)
import { dragKind, itemsOf, zoneWords, dragging as draggedItems, folderDrag, folderOf, personDrag, personOf, cardItem, wordsWho } from '../fileDrag.js'
// a project's folder dropped here: a folder chip — with a person @, 「이 폴더 맡기기」 for them (src/folderView.js folderSend)
import { folderSend, fileFolder, handBlock, folderMention } from '../folderView.js'
import { kindOf, kindLabel } from '../artifacts.js'
// words another app shared, put here and then taken to another place (「다른 곳에」 — components/ShareArrival.vue)
import { inbox } from '../shareInbox.js'
import { clip } from '../sendQueue.js'

// overlay: a second composer over an open app (CraftLiveOverlay) — no page-wide drop target, no 패널 등록 · 에이전트 변경 in its 「+」
// status: the chat's progress pill is given in the #status slot (ChatColumn) — it sits on the row over the box
// stoppable · stopping: an answer is being written here — ■ 멈추기 is a button of the box itself, beside the mic (emits stop)
const props = defineProps({ placeholder: { type: String, default: 'process gpt에 메시지 보내기' }, overlay: Boolean, status: Boolean, stoppable: Boolean, stopping: Boolean })
const emit = defineEmits(['send', 'escape', 'stop'])
const app = useApp()
const text = ref('')
// (the value while a word is still composing too — src/imeModel.js: the send button shows with the first letters, in Korean as well)
const ime = imeModel(text)
const ta = ref(null)
// voice dictation (src/useDictation.js): on from a tap (or while the mic is held) until the person turns it off — pauses do not end
// it, and it never sends. dict: { on, phase: off | starting | listening, error }
// Each session's recognizer: the browser's own speech service where it has one, else the server's transcription
// (src/serverDictation.js → POST /api/dictation, the meetings' model — gpt-4o-mini-transcribe through litellm-proxy in production) —
// the desktop app's Chromium has no speech service, the Android app's WebView and Firefox none at all. Decided per session (new Recognition()), so the desktop app's mark on <html> is there by then.
// (src/dictationRecognition.js — shared with the mail reply's 「말로 답하기」)
const { Recognition: SR, desktop: desktopApp } = dictationRecognition()
const dict = reactive({ on: false, phase: 'off', error: '' })
const dictation = SR && createDictation({
  Recognition: SR, read: () => text.value, write: (v) => { text.value = v }, onChange: (s) => Object.assign(dict, s),
  desktop: desktopApp,
})
// "@" → teammates (team/useTeammateMention.js); a message with person chips goes to them, not the agent
const tm = useTeammateMention(text, ta, !props.overlay)

const suggestions = [
  { t: '내 주식을 추적해 줘', icons: ['📈', '💹'] },
  { t: '내 할 일 목록을 만들어 줘', icons: ['✅', '🗂️'] },
  { t: '오늘 환율을 보여 줘', icons: ['💱', '🏦'] },
  { t: '진행 중인 영업 리드를 정리해 줘', icons: ['🤝', '📇'] },
  { t: '내 운동을 추적해 줘', icons: ['🏃', '⌚'] },
]
const si = ref(0)
let rot
onMounted(() => { rot = setInterval(() => { si.value = (si.value + 1) % suggestions.length }, 3200) })
onBeforeUnmount(() => { clearInterval(rot); dictation?.cancel() })

// Typing on a phone (2026-11-27 recording: 「이 공간 지금 여기 너무 많이 잡아먹고 있어요 … 타이핑하는 동안에도 이게 그대로 있잖아」 — the progress
// pill with 멈추기, the 「기본」 chip and the box stood in three rows over the keyboard): while the box has the focus on a touch screen and
// the on-screen keyboard is up (src/viewport.js keyboardUp — a phone held either way, a tablet), the row over it folds away and only the
// box stays. ■ stays in the box; the progress comes back when the keyboard goes, even while the box keeps the focus (Android's Back).
// A hardware keyboard folds nothing. (Who answers had a chip on that row on a phone — and in the box on a wider one, moved over it when the
// box grew narrow, 2026-11-25 「좁아질때 에이전트 설정 등 너무 많이 차지하는」; since 2026-12-09 it is the 「+」's 에이전트 변경 at every width.)
const focused = ref(false)
const folded = computed(() => focused.value && coarse.value && keyboardUp.value)

const ph = computed(() => (dict.on ? '듣는 중… 말하면 여기에 적혀요' : app.panelMode ? suggestions[si.value].t : props.placeholder))
// something to send: the send button (beside the mic, never in its place — see the template)
const sendable = computed(() => !!(text.value || app.panelMode || app.attachments.length || app.fileRefs.length || folderChips.value.length))
// the folder chip of this room's project (a chip left from another room is not this message's — it goes when the room changes)
const folderChips = computed(() => (props.overlay ? [] : app.folderRefs.filter((r) => r.thread === app.activeId)))
watch(() => app.activeId, () => { if (app.folderRefs.some((r) => r.thread !== app.activeId)) app.folderRefs = app.folderRefs.filter((r) => r.thread === app.activeId) })
// What the message would hand (spec chat-artifacts 「폴더를 끌어다 멘션해서 맡긴다」 · 「사람을 끌어다 놓아 폴더와 함께 맡긴다」): the folder chip's
// folder; else — someone chipped (by "@", or dragged in from 「사람」) with files of this project chipped — the folder the first of them is in
// (src/folderView.js fileFolder: a file at the top has none, and the message goes to them as before). block: why this person cannot hand
// it, from the room's list (src/folderView.js handBlock — the server decides again): a folder chip then stays and says so; a file's folder
// is then not handed (the message goes to them as before).
// The folder's files are the room's files before this device's 「내 산출물 목록에서 삭제」 (app.artifactCandidates — change artifact-list-remove):
// a file kept out of my list is still in its folder, handed and asked about with it.
const someone = computed(() => tm.chips.value.find((c) => c.type === 'user') || null)
const handFolder = computed(() => {
  if (props.overlay) return null
  const f = folderChips.value[0]
  if (f) return { thread: f.thread, path: f.path, name: f.name, file: '', block: handBlock(app.handoverCan, app.handoverList, f.path) }
  if (!someone.value || !app.handoverCan) return null
  const ff = fileFolder(app.artifactCandidates?.items || [], app.fileRefs.filter((r) => r.item?.src === 'card' && !r.error && !r.wait).map((r) => r.item.id))
  if (!ff || handBlock(app.handoverCan, app.handoverList, ff.path)) return null
  return { thread: app.activeId, path: ff.path, name: ff.path.split('/').pop(), file: ff.file, block: null }
})
const BLOCKED = { owner_or_holder: '프로젝트 주인이나 이 폴더를 맡은 사람만 맡길 수 있어요', taken: '이미 다른 사람이 맡고 있어요' }
// what the folder chip says: who it will be handed to (the first person chipped), else how to hand it — or why it cannot be
const folderHint = computed(() => {
  if (handFolder.value?.block) return tm.chips.value.length ? BLOCKED[handFolder.value.block] : '보내면 AI에게 이 폴더의 파일로 물어요'
  const p = someone.value
  return p ? `보내면 ${p.label}님에게 맡겨요` : tm.chips.value.length ? '보내면 맡길 사람을 골라요' : '@로 사람을 고르면 맡겨요'
})
// 「언급하기」 on a person of 「사람」 (ProjectMembers.vue — a phone's long press): their @ chip here, as a drop of the row does on a computer
watch(() => app.mentionPerson, (p) => {
  if (!p || props.overlay) return
  app.mentionPerson = null
  if (p.thread && p.thread !== app.activeId) return
  tm.addUser(p)
  nextTick(() => { if (!coarse.value) ta.value?.focus() })
})
// 「언급하기」 on a folder's menu (FolderView.vue — a phone's or a tablet's long press, a computer's right-click · ⋯; 2026-12-08 「여기도 사람처럼
// 언급하기 컨텍스트 메뉴를」): the folder's chip here, as a drop of its tile does on a computer — this room's project's folder only (src/folderView.js
// folderMention); the keyboard stays down on a touch screen, as for a person
watch(() => app.mentionFolder, (f) => {
  if (!f || props.overlay) return
  app.mentionFolder = null
  const how = folderMention(f, app.activeId)
  if (how === 'elsewhere') { app.notice = { text: '그 프로젝트 방의 입력창에만 넣을 수 있어요' }; return }
  if (how !== 'chip') return
  app.addFolderRef(f)
  nextTick(() => { if (!coarse.value) ta.value?.focus() })
})
// 「언급하기」 on a file's menu (FileCardMenu.vue — a chat card, a tile of the pile or of a folder, a row of the list; 2026-12-08 「파일에도
// 있어야」): the file's chip here, as a drop of the card does (src/fileDrag.js mentionItem — the same item: the same file again is one chip). A
// file chip is not one room's (the server reads it with my access, as a dropped one), so there is no other room to turn away. Counted while
// on the page: the menu shows 「언급하기」 only while some chat composer is here to take it (a merged working copy's room has none)
if (!props.overlay) {
  onMounted(() => { app.composers = (app.composers || 0) + 1 })
  onBeforeUnmount(() => { app.composers = Math.max(0, (app.composers || 0) - 1) })
}
// (a message's chip — 「언급하기」 on an answer's or a person's words' menu, change tablet-longpress-menus: the same row, the same send)
const isWordsRef = (r) => r.as === 'words'
watch(() => app.mentionFile, (m) => {
  if (!m || props.overlay) return
  app.mentionFile = null
  if (!m.item) return
  app.addFileRefs([m.item])
  nextTick(() => { if (!coarse.value) ta.value?.focus() })
})
// who answers (the 「+」's 에이전트 변경 — ComposerAgent): the main chat, one of its conversations, a project — not 새 프로젝트 (no room yet),
// an instance's page or a panel being made; the chat's key is what the choice is kept under (src/chatAgent.js · src/composerPlus.js)
const agentKey = computed(() => agentKeyOf({ overlay: props.overlay, panelMode: app.panelMode, mode: app.mode, activeId: app.activeId, mainId: app.mainThread?.id,
  conv: app.convFilter, projectIds: app.projects.map((p) => p.id) }))
const retryPolicy = ref(null)
const retryJob = ref('')
const retryExternal = ref(false)
const retryHere = computed(() => app.mode === 'chat' && agentKey.value && !app.convFilter && agentFor(agentKey.value) === 'default')
const loadRetryPolicy = async () => { retryPolicy.value = retryHere.value ? await api('/model-retry').catch(() => null) : null }
watch(retryHere, async () => {
  retryJob.value = ''
  await loadRetryPolicy()
}, { immediate: true })
// an administrator changed the company's 단계별 모델 전환 (ModelRetryAdmin.vue): the + menu follows without a reload
const onRetrySettings = () => { loadRetryPolicy() }
onMounted(() => window.addEventListener('pgl:model-retry-changed', onRetrySettings))
onBeforeUnmount(() => window.removeEventListener('pgl:model-retry-changed', onRetrySettings))
watch([text, retryJob], () => { retryExternal.value = false })
const dictShown = computed(() => dict.on || !!dict.error)
// The 「+」's menu here (src/composerPlus.js plusItems): 에이전트 변경 where who answers can be chosen, 파일 첨부 (with 폴더 붙이기 · 고르기
// where a folder fits — the 📎's menu), 패널 등록 in 채팅 — not while an answer is written here (■ has the box then: the ＋ that stood by the
// mic was hidden then too). The + itself is the box's first button and never moves, so nothing comes under a finger on the right.
const newProject = computed(() => app.mode === 'project' && !app.activeId && !app.instance)
const plusList = computed(() => plusItems({ agentKey: agentKey.value, overlay: props.overlay, panelMode: app.panelMode, mode: app.mode, busy: props.stoppable || props.stopping,
  retry: retryHere.value && retryPolicy.value?.enabled, folder: folderOffer({ overlay: props.overlay, instance: !!app.instance, newProject: newProject.value, kind: app.active?.kind, folderMode: app.active?.folder?.mode }) }))
function onPlus(id) {
  // (파일 첨부: the file chooser opens from the same press)
  if (id === 'files') picker.value?.click()
  else if (id === 'folder') app.folderPicker = true
  else if (id === 'panel') {
    app.panelMode = true
    // (a mouse screen: straight to the words; a touch screen keeps its keyboard down until the box is pressed)
    nextTick(() => { if (!coarse.value) ta.value?.focus() })
  }
}
// Without speech recognition the mic goes once there are words: the send button then comes in right of ■, so ■ keeps its place
const sendLast = computed(() => props.stoppable && !dictation)
// ■ by the keyboard (Enter · Space — a click without a pointer): the focus goes back to the box, not lost with the button
function stopTurn(e) {
  emit('stop')
  // (not on a touch screen: a screen reader's activation also has detail 0, and focusing the box there opens the keyboard)
  if (e?.detail === 0 && !coarse.value) nextTick(() => ta.value?.focus())
}
// (immediate: a request left before this composer was there — an open document's AI button on another page, OfficeSheet)
watch(() => app.prefill, async (v) => {
  if (!v) return
  text.value = v
  app.prefill = ''
  await nextTick()
  ta.value?.focus()
}, { immediate: true })
watch(() => inbox.takeBack, (t) => { if (t?.text && text.value.includes(t.text)) text.value = text.value.replace(t.text, '').trim() })
// an open document's own AI 도우미 button lands here (OfficeSheet): the chat composer, not the overlay's
watch(() => app.focusTick, () => { if (!props.overlay) ta.value?.focus() })
watch(text, async () => {
  await nextTick()
  if (!ta.value) return
  ta.value.style.height = '48px'
  ta.value.style.height = Math.min(ta.value.scrollHeight, 200) + 'px'
})

// files: the 「+」's 파일 첨부, pasting, or dropping anywhere on the page while a composer is shown
const picker = ref(null)
const dragging = ref(false)
let depth = 0
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files')
// a sheet over the chat that takes files itself (the messenger: data-own-drop) keeps them — dropping a file on a conversation
// there attached it to this composer too (2026-11-24). Such a sheet also stops the events; this is for one that does not.
const own = (e) => !!e.target?.closest?.('[data-own-drop]')
const onEnter = (e) => { if (hasFiles(e) && !own(e)) { depth++; dragging.value = true; e.preventDefault() } }
const onOver = (e) => { if (hasFiles(e) && !own(e)) e.preventDefault() }
const onLeave = (e) => { if (hasFiles(e) && !own(e) && --depth <= 0) { depth = 0; dragging.value = false } }
const onDrop = (e) => {
  if (!hasFiles(e) || own(e)) return
  e.preventDefault(); depth = 0; dragging.value = false
  if (e.dataTransfer.files.length) { app.addAttachments(e.dataTransfer.files); ta.value?.focus() }
}
onMounted(() => {
  if (props.overlay) return
  window.addEventListener('dragenter', onEnter); window.addEventListener('dragover', onOver)
  window.addEventListener('dragleave', onLeave); window.addEventListener('drop', onDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragenter', onEnter); window.removeEventListener('dragover', onOver)
  window.removeEventListener('dragleave', onLeave); window.removeEventListener('drop', onDrop)
})
function onPaste(e) {
  const fs = [...(e.clipboardData?.files || [])]
  if (fs.length) { e.preventDefault(); app.addAttachments(fs) }
}
function picked(e) { if (e.target.files.length) app.addAttachments(e.target.files); e.target.value = '' }

// Files of the app (a folder's file, a chat card, a file received in the messenger): dropped on the composer itself, they become chips the
// next message is about — 「AI에게 이 파일로 묻기」 shows on the composer while one is dragged anywhere on the page, and lights up over it.
const pglArmed = ref(false)   // a file of the app is being dragged somewhere on the page
const pglOver = ref(false)    // …over this composer
let pglDepth = 0
const isPgl = (e) => dragKind(e.dataTransfer?.types) === 'pgl' || folderDrag(e.dataTransfer?.types) || personDrag(e.dataTransfer?.types)
// (what the drop will be about: 「AI에게 이 파일로 묻기」, or 「… 이 메일로 묻기」 for a mail — src/fileDrag.js)
const pglWords = ref(zoneWords('chat'))
const arm = (e) => { if (!props.overlay && isPgl(e)) { pglWords.value = zoneWords('chat', draggedItems()); pglArmed.value = true } }
const disarm = () => { pglArmed.value = false; pglOver.value = false; pglDepth = 0 }
function pglEnter(e) { if (props.overlay || !isPgl(e)) return; e.preventDefault(); e.stopPropagation(); pglDepth++; pglOver.value = true; pglWords.value = zoneWords('chat', draggedItems()); pglArmed.value = true }
function pglMove(e) { if (props.overlay || !isPgl(e)) return; e.preventDefault(); e.stopPropagation(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'link' }
function pglLeave(e) { if (props.overlay || !isPgl(e)) return; if (--pglDepth <= 0) { pglDepth = 0; pglOver.value = false } }
async function pglDrop(e) {
  if (props.overlay || !isPgl(e)) return
  e.preventDefault(); e.stopPropagation()
  disarm()
  // a project's folder: its chip (this room's project only — the folder view on screen is this room's)
  const f = folderOf(e)
  if (f) {
    if (f.thread === app.activeId) app.addFolderRef(f)
    else app.notice = { text: '그 프로젝트 방의 입력창에 놓아 주세요' }
    ta.value?.focus()
    return
  }
  // a person of the project (「사람」's row): their @ chip — the same as picking them after "@"
  const who = personOf(e)
  if (who) {
    if (!who.thread || who.thread === app.activeId) tm.addUser(who)
    else app.notice = { text: '그 프로젝트 방의 입력창에 놓아 주세요' }
    ta.value?.focus()
    return
  }
  await app.addFileRefs(itemsOf(e))
  ta.value?.focus()
}
onMounted(() => {
  if (props.overlay) return
  window.addEventListener('dragstart', arm); window.addEventListener('dragend', disarm); window.addEventListener('drop', disarm)
})
onBeforeUnmount(() => { window.removeEventListener('dragstart', arm); window.removeEventListener('dragend', disarm); window.removeEventListener('drop', disarm) })
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`)

// Messages the server has not taken yet (stores/app.js unsent, src/sendQueue.js — 2026-11-27 recording: sent while a deploy restarted
// the server, the words vanished). Each one of this room is a line here: 「다시 보내는 중 · N번째」 (그만두기), 「앞의 메시지를 보낸 뒤 보내요」
// (그만두기), or kept — 「보내지 못했어요 — 까닭」 with 다시 보내기 · 입력창에 넣기 · 지우기. A kept one of this very conversation comes back into
// an empty box by itself (said once); a box with words in it is never written over — its line keeps the message until the person picks.
const lines = computed(() => (props.overlay ? [] : app.unsent.filter((u) => u.threadId === app.activeId && u.state !== 'sending')))
const backNote = ref('')
// how far a file has gone up — a chip's, or a waiting message's files together (src/attachUpload.js)
const pct = (x) => Math.min(99, Math.floor(((x.sent || 0) / Math.max(1, x.size)) * 100))
const goes = (x) => (x.wait === 'offline' ? `인터넷 연결을 기다려요 · ${pct(x)}%` : x.wait === 'retry' ? `끊긴 데부터 다시 잇는 중 · ${pct(x)}%`
  : x.size && x.sent >= x.size ? '마무리하는 중…' : x.size > 4 * 1048576 ? `${pct(x)}% · ${kb(x.sent || 0)} / ${kb(x.size)}` : '올리는 중…')
function intoBox(id) {
  const back = app.takeBackUnsent(id)
  if (!back?.text) return
  if (back.modelRetry) {
    retryJob.value = back.modelRetry.job
    retryExternal.value = false
  }
  text.value = text.value.trim() ? `${text.value.trimEnd()}\n${back.text}` : back.text
  nextTick(() => ta.value?.focus())
}
watch(() => `${lines.value.filter((u) => u.state === 'failed').map((u) => u.id).join(',')}|${app.composerKey(app.activeId)}`, () => {
  const key = app.composerKey(app.activeId)
  const u = lines.value.find((x) => x.state === 'failed' && x.key === key)
  if (!u || u.modelRetry || text.value.trim()) return
  backNote.value = `${u.error} · 입력창에 다시 넣어 두었어요`
  intoBox(u.id)
}, { immediate: true })
const clipText = clip
// a folder chip's files as the AI is asked with them (src/folderView.js folderSend · filesUnder — nobody chipped)
const filesOfFolder = (f) => folderSend({ folder: f, chips: [], items: app.artifactCandidates?.items || [] })?.ask || []

async function submit() {
  backNote.value = ''
  const v = text.value.trim() || (app.panelMode ? suggestions[si.value].t : '')
  const fchip = folderChips.value[0]
  if (!v && !app.attachments.length && !app.fileRefs.some((r) => !r.error) && !fchip) return
  // a file that did not go up: said, and nothing is sent without it — the person tries it again or takes it off
  // (words to a person picked with @ carry no attachment: they go, and the chip stays)
  if (app.attachments.some((a) => a.state === 'error') && !tm.chips.value.length) { app.notice = { text: '올리지 못한 첨부가 있어 보내지 않았어요. 「다시」를 누르거나 ×로 뺀 뒤 보내 주세요.' }; return }
  if (retryJob.value) {
    if (!retryHere.value || !retryPolicy.value?.enabled || !v || v.length > 4000 || fchip || app.attachments.length
      || app.fileRefs.length || tm.chips.value.length || app.mentions.length || app.docSelChip || app.officeDoc) {
      app.notice = { text: '단계별 답변은 첨부·멘션 없이 기본 채팅에서 글만 4,000자까지 보낼 수 있어요.' }
      return
    }
    const modelRetry = { job: retryJob.value, external: retryExternal.value }
    dictation?.cancel()
    ime.sent(v)
    text.value = ''
    retryJob.value = ''
    retryExternal.value = false
    app.nextAgent = null
    emit('send', v, { modelRetry })
    return
  }
  // sending ends dictation first: nothing heard afterwards comes back into the emptied box
  dictation?.cancel()
  // a folder chip (spec chat-artifacts 「폴더를 끌어다 멘션해서 맡긴다」), or someone chipped with a file of this project (「사람을 끌어다 놓아 폴더와
  // 함께 맡긴다」 — its folder): with someone chipped by @, 「이 폴더 맡기기」 opens filled in — the person, the words as what is asked — and nothing
  // is sent until its 맡기기 is pressed; the words, the @ chips and the folder (or file) chips stay until then (closed: all still here). A folder
  // this person cannot hand stays, and says why. With nobody chipped the AI is asked with the folder's files, as file chips.
  const hand = handFolder.value
  if (hand?.block && tm.chips.value.length) { app.notice = { text: `「${hand.name}/」는 ${BLOCKED[hand.block]}` }; return }
  if (hand && (fchip || someone.value)) {
    const r = folderSend({ folder: { thread: hand.thread, path: hand.path }, chips: tm.chips.value, text: v, items: app.artifactCandidates?.items || [] })
    if (r?.handover) {
      const files = fchip ? [] : app.fileRefs.map((x) => x.key)
      app.handoverSheet = { ...r.handover, toName: someone.value?.label || '', file: hand.file,
        sent: () => { if (fchip) app.removeFolderRef(fchip.key); for (const k of files) app.removeFileRef(k); tm.chips.value = []; if (text.value.trim() === v) text.value = '' } }
      return
    }
  }
  if (fchip) {
    // (asking the AI with the folder's files: the words leave the box at once — a second Enter while the files are checked sends nothing
    // twice — and come back with the folder chip when none of its files can be used)
    const items = filesOfFolder(fchip)
    if (!items.length && !v) return
    ime.sent(v); text.value = ''
    app.removeFolderRef(fchip.key)
    const before = new Set(app.fileRefs.map((x) => x.key))
    if (items.length) await app.addFileRefs(items.map(cardItem))
    const added = app.fileRefs.filter((x) => !before.has(x.key))
    if (items.length && !added.some((x) => !x.error)) {
      for (const x of added) app.removeFileRef(x.key)
      app.addFolderRef({ thread: fchip.thread, path: fchip.path, name: fchip.name })
      if (!text.value.trim()) text.value = v
      app.notice = { text: added.find((x) => x.error)?.error || `「${fchip.name}/」의 파일을 읽지 못했어요` }
      return
    }
    const refs = await app.takeFileRefs()
    if (!v && !refs.length) return
    app.nextAgent = agentKey.value ? { key: agentKey.value, agent: agentFor(agentKey.value) } : null
    emit('send', v, refs.length ? { refs } : undefined)
    return
  }
  if (tm.chips.value.length) { if (v) { ime.sent(v); tm.send(v).then((ok) => { if (!ok) text.value = v }) } text.value = v ? '' : text.value; return }
  ime.sent(v)
  text.value = ''
  // files dragged in go with this message only, once checked: a chip still 「확인하는 중…」 is waited for, never dropped (and a message
  // with nothing left — only refused files — is not sent) — PR #45 review
  const refs = app.fileRefs.length && !app.panelMode ? await app.takeFileRefs() : []
  if (!v && !app.attachments.length && !refs.length) return
  // (the store's send takes the agent of the chat this was written in — stores/app.js send)
  app.nextAgent = agentKey.value ? { key: agentKey.value, agent: agentFor(agentKey.value) } : null
  emit('send', v, refs.length ? { refs } : undefined)
}
function onKey(e) {
  if (tm.onKey(e)) return
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit() }
  if (e.key === 'Escape' && app.panelMode) app.panelMode = false
  if (e.key === 'Escape') emit('escape')
}
// the mic: a tap turns it on and off, holding it down (over HOLD_MS) listens until let go — pointer events, so mouse and touch alike.
// Keyboard (Enter · Space) and assistive clicks come without a pointer press (a click's detail is 0): they toggle.
function micDown(e) {
  if (!dictation || e.button > 0) return
  // (letting go off the button still counts as letting go)
  try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* a pointer the browser does not track */ }
  dictation.press()
}
function micUp() { dictation?.release() }
function micClick(e) {
  if (!dictation) return alert(MESSAGES.unsupported)
  if (e.detail === 0) dictation.toggle()
}
defineExpose({ focus: () => ta.value?.focus() })
</script>

<template>
  <div class="composer" :class="{ panel: app.panelMode, pglarmed: pglArmed && !overlay, pglover: pglOver }" :data-folded="folded ? 'yes' : 'no'" data-test="chat-composer" data-keep-clear
    @dragenter="pglEnter" @dragover="pglMove" @dragleave="pglLeave" @drop="pglDrop">
    <Transition name="fade">
      <div v-if="pglArmed && !overlay" class="pglhint" data-test="chat-dropzone" aria-hidden="true"><span>✦</span>{{ pglWords }}</div>
    </Transition>
    <Transition name="fade"><div v-if="app.panelMode" class="label">새 패널 만들기</div></Transition>
    <Transition name="fade">
      <button v-if="app.panelMode" class="undo press" aria-label="취소" @click="app.panelMode = false"><Icon name="undo" :size="20" /></button>
    </Transition>
    <p v-for="u in lines" :key="u.id" class="sendissue" :class="u.state" role="status" data-test="send-issue" :data-state="u.state" :data-id="u.id">
      <Icon :name="u.state === 'failed' ? 'alert' : 'refresh'" :size="14" />
      <span v-if="u.state === 'retrying'" class="shimmer-text">서버가 잠시 응답하지 않아 다시 보내는 중이에요 · {{ u.tries }}번째</span>
      <span v-else-if="u.state === 'uploading'" data-test="send-waits-upload"><span>첨부를 다 올리면 저절로 보내요</span> · <span>{{ goes(app.unsentUpload(u.id)) }}</span></span>
      <span v-else-if="u.state === 'waiting'">앞의 메시지를 보낸 뒤 보내요</span>
      <span v-else>보내지 못했어요 — {{ u.error }}</span>
      <span v-if="u.text" class="said">「{{ clipText(u.text) }}」</span>
      <span class="acts">
        <template v-if="u.state === 'failed'">
          <button v-if="app.canRetryUnsent(u)" class="press" data-test="send-issue-retry" @click="app.retryUnsent(u.id)">다시 보내기</button>
          <button class="press" data-test="send-issue-take" @click="intoBox(u.id)">입력창에 넣기</button>
          <button class="press" data-test="send-issue-forget" @click="app.forgetUnsent(u.id)">지우기</button>
        </template>
        <button v-else class="press" data-test="send-issue-close" @click="intoBox(u.id)">그만두기</button>
      </span>
    </p>
    <p v-if="backNote && !overlay" class="sendissue failed" role="status" data-test="send-back-note">
      <Icon name="alert" :size="14" /><span>{{ backNote }}</span>
      <span class="acts"><button class="press" data-test="send-back-close" @click="backNote = ''">닫기</button></span>
    </p>
    <ComposerTeam v-if="!overlay" :tm="tm" :folder="handFolder && !handFolder.block ? handFolder.name : ''" :file="handFolder?.file || ''" />
    <div v-if="app.mentions.length || app.docSelChip" class="mentions">
      <!-- what is selected in the open document right now (src/docSelection.js): it goes with the next message -->
      <span v-if="app.docSelChip" class="mention sel" data-test="doc-selection-chip" :data-kind="app.docSelChip.where" :title="`${app.docSelChip.file} · ${app.docSelChip.text}`">
        <i class="cur" aria-hidden="true" /><b>@{{ app.docSelChip.label }}</b>
        <button class="x" aria-label="빼기" data-test="doc-selection-remove" @click="app.dropDocSel()">×</button>
      </span>
      <span v-for="(m, i) in app.mentions" :key="i + m.label" class="mention" :title="m.file || ''">
        <b>@{{ m.label }}</b>
        <button class="x" aria-label="빼기" @click="app.removeMention(i)">×</button>
      </span>
    </div>
    <div v-if="app.attachments.length" class="atts">
      <span v-for="a in app.attachments" :key="a.id" class="att glass-thin" :class="a.state" data-test="chat-attachment" :data-file="a.name" :data-state="a.state">
        <Icon name="doc" :size="14" /> <b>{{ a.name }}</b>
        <small data-test="chat-attachment-state">{{ a.state === 'uploading' ? goes(a) : a.state === 'error' ? a.error : kb(a.size) }}</small>
        <button v-if="a.state === 'error' && !a.fixed" class="again press" data-test="chat-attachment-again" @click="app.uploadChip(a)">다시</button>
        <button class="x" aria-label="빼기" @click="app.removeAttachment(a.id)">×</button>
        <i v-if="a.state === 'uploading' && a.size > 4 * 1048576" class="bar" role="progressbar" :aria-valuenow="pct(a)" aria-valuemin="0" aria-valuemax="100" :style="{ width: `${pct(a)}%` }" />
      </span>
    </div>
    <!-- files dragged in: what the next message is about (refused ones say why) -->
    <div v-if="!overlay && (app.fileRefs.length || folderChips.length)" class="frefs">
      <!-- a project's folder dragged in (src/fileDrag.js pfolder): with a person @ the message hands it to them (HandoverSheet.vue) -->
      <span v-for="r in folderChips" :key="r.key" class="fref glass-thin dir" data-test="chat-ref-chip" data-kind="folder" :data-file="r.path" data-state="ready" :title="`${r.path}/`">
        <span class="fx dir"><Icon name="folder" :size="14" /></span><b data-no-i18n>{{ r.name }}/</b>
        <small data-test="chat-folder-hint" :data-block="handFolder?.block || null">{{ folderHint }}</small>
        <button class="x" aria-label="빼기" data-test="chat-folder-remove" @click="app.removeFolderRef(r.key)">×</button>
      </span>
      <span v-for="r in app.fileRefs" :key="r.key" class="fref glass-thin" :class="{ error: !!r.error, wait: r.wait, mail: r.as === 'mail', matt: r.as === 'mailatt', words: isWordsRef(r) }" data-test="chat-ref-chip" :data-file="r.name"
        :data-kind="r.as === 'mail' ? 'mail' : r.as === 'mailatt' ? 'mailatt' : isWordsRef(r) ? 'words' : 'file'" :data-state="r.error ? 'error' : r.wait ? 'wait' : 'ready'"
        :title="r.error || (r.as === 'mail' ? `${r.from} · ${r.name}` : r.as === 'mailatt' ? `메일 첨부 · ${r.subject || ''}` : '')">
        <!-- a mail (server lib/mailMention.js): the envelope, its subject and who sent it -->
        <span v-if="r.as === 'mail'" class="fx mail"><Icon name="mail" :size="14" /></span>
        <!-- a message in words (its menu's 「언급하기」 — server lib/fileRefs.js): a speech bubble, its first line and who wrote it -->
        <span v-else-if="isWordsRef(r)" class="fx words"><Icon name="chat" :size="14" /></span>
        <span v-else class="fx" :class="kindOf(r.name)">{{ kindLabel[kindOf(r.name)] || 'FILE' }}</span><b>{{ r.name }}</b>
        <!-- a mail's attachment (server lib/mailAttachments.js): the agent reads it from its private copy -->
        <small>{{ r.error || (r.wait ? '확인하는 중…' : r.as === 'mail' ? r.from || '메일' : r.as === 'mailatt' ? '메일 첨부' : isWordsRef(r) ? wordsWho(r.words) || '글' : r.folder ? `${r.folder}${r.variation ? ' · 반영 전 변형' : ''}` : '내 파일') }}</small>
        <button class="x" aria-label="빼기" @click="app.removeFileRef(r.key)">×</button>
      </span>
    </div>
    <FolderAttach v-if="!overlay && !app.panelMode" />
    <Teleport to="body">
      <Transition name="fade"><div v-if="dragging" class="dropzone"><div><Icon name="clip" :size="34" /><p>여기에 놓으면 첨부돼요</p></div></div></Transition>
    </Teleport>
    <!-- one row over the box, only while there is something to say: dictation — listening (the mic again, or letting go of a held mic,
         stops it) or why it stopped — and the chat's progress pill (#status). A long reason takes a line of its own. While typing on a
         phone only dictation stays (folded). Who answers is no longer on it (2026-12-09: the 「+」's 에이전트 변경). -->
    <div v-if="dictShown || status" v-show="dictShown || !folded" class="agentrow">
      <span v-if="dictShown || status" v-show="dictShown || !folded" class="lead">
        <span v-if="dictShown" class="dictbar" role="status" aria-live="polite" data-testid="dictation-status">
          <span v-if="dict.on" class="dpill glass-thin"><i class="dot" />{{ dict.phase === 'starting' ? '마이크 켜는 중…' : '듣는 중…' }}</span>
          <span v-else class="dpill glass-thin err">{{ dict.error }}</span>
        </span>
        <span v-if="status" v-show="!folded" class="status"><slot name="status" /></span>
      </span>
    </div>
    <div class="box glass-thin" :class="{ plussed: plusList.length }">
      <input ref="picker" type="file" multiple hidden @change="picked" />
      <span v-if="app.panelMode && !text" :key="si" class="icons blur-in"><i v-for="(ic, k) in suggestions[si].icons" :key="k">{{ ic }}</i></span>
      <!-- 「+」: the box's first button — the 📎 it replaces stood right of the words, and its menus open over the box from here -->
      <ComposerPlus v-if="plusList.length" :items="plusList" :agent-key="agentKey" :retry-job="retryJob" @pick="onPlus">
        <template #retry>
          <div class="retry-options">
            <select v-model="retryJob" aria-label="이번 답변 방식">
              <option value="">기본 에이전트</option>
              <optgroup label="단계별 답변 · 도구 없이">
                <option value="answer">질문에 답하기</option>
                <option value="draft">초안 작성</option>
                <option value="plan">계획 수립</option>
              </optgroup>
            </select>
            <template v-if="retryJob">
              <span>이번 글만 사용 · 낮은 등급부터 · 실제 작업은 실행하지 않아요.</span>
              <label v-if="retryPolicy.external"><input type="checkbox" v-model="retryExternal" :disabled="!text.trim()">
                <template v-if="retryPolicy.externalFirst">첫 모델부터 이번 글을 회사 밖 모델에 보내기 (비용 발생 가능)</template><template v-else>검증 실패 시 이번 글을 외부 모델에 보내기 (비용 발생 가능)</template>
                <small v-if="retryPolicy.providers?.length" data-no-i18n>{{ retryPolicy.providers.join(' · ') }}</small></label>
            </template>
          </div>
        </template>
      </ComposerPlus>
      <textarea ref="ta" :value="text" rows="1" :placeholder="ph" @input="ime.onInput" @compositionstart="ime.onStart" @compositionend="ime.onEnd" @keydown="onKey" @paste="onPaste" @focus="focused = true" @blur="focused = false" />
      <button v-if="sendable" class="send press" :class="{ last: sendLast }" aria-label="보내기" @click="submit"><Icon name="up" :size="20" /></button>
      <!-- 멈추기 (the answer being written here): in the box, as in other chat apps — so it stays in reach while the row over the box is
           folded for typing. It keeps its place next to the mic: the send button comes in left of it, never where a finger meant to stop. -->
      <button v-if="stoppable" class="ic stop press" :class="{ busy: !stopping }" :disabled="stopping" :aria-label="stopping ? '멈추는 중' : '답 멈추기'" :title="stopping ? '멈추는 중' : '답 멈추기'"
        data-testid="composer-stop" @click="stopTurn"><i class="sq" /></button>
      <!-- the mic is always the last button: the send button comes in beside it, never under the finger that taps the mic again
           (2026-11-24: the mic used to turn into ↑ with the first words, and the tap meant to keep talking sent). Without speech
           recognition it is there only while the box is empty, and says so. -->
      <button v-if="dictation || !sendable" class="ic mic press" :class="{ rec: dict.on }" :aria-pressed="dictation ? String(dict.on) : undefined"
        :aria-label="dict.on ? '받아쓰기 멈추기' : '받아쓰기 시작'" :title="dict.on ? '받아쓰기 멈추기' : '받아쓰기 — 누르면 켜지고 다시 누르면 꺼져요. 길게 누르면 누르는 동안만 들어요.'"
        data-testid="composer-mic" @pointerdown="micDown" @pointerup="micUp" @pointercancel="micUp" @click="micClick" @contextmenu.prevent>
        <Icon name="mic" :size="20" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.retry-options { display:flex; align-items:center; flex-wrap:wrap; gap:6px 12px; padding:6px 10px; font-size:13px; line-height:1.5 }
.retry-options select { color:inherit; background:var(--surface, transparent); border:1px solid #8390ac80; border-radius:8px; padding:5px 9px; font:inherit }
.retry-options label { cursor:pointer }

/* objects pointed at in an open document (OfficeEditorFrame "@ 가리키기"), and what is selected in it (the chip with the cursor bar).
   Light: deep violet on a pale violet (the light lilac it had was nearly invisible on a light composer); dark: as before. */
.mentions { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px 0; }
.mention { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; min-width: 0; height: 26px; padding: 0 4px 0 10px; border-radius: 13px; font-size: 13px;
  background: rgba(124, 104, 255, .12); color: #4a36c9; border: 1px solid rgba(124, 104, 255, .42); animation: pop-in .3s var(--spring); }
:root[data-theme="dark"] .mention { background: rgba(124, 104, 255, .2); color: #d9d2ff; border-color: rgba(160, 140, 255, .45); }
.mention b { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mention.sel { padding-left: 8px; }
.mention .cur { flex: none; width: 3px; height: 14px; border-radius: 2px; background: currentColor; opacity: .75; }
.mention .x { width: 20px; height: 20px; border-radius: 10px; color: inherit; opacity: .7; }
.mention .x:hover { opacity: 1; background: rgba(255, 255, 255, .12); }
.composer { position: relative; width: 100%; }
.sendissue { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin: 0 10px 6px; padding: 7px 12px; border-radius: 14px; font-size: 12.5px; line-height: 1.45;
  color: var(--text-primary); background: var(--thin-bg); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); overflow-wrap: anywhere; }
.sendissue > :deep(svg) { flex: none; color: var(--text-secondary); }
.sendissue.failed > :deep(svg) { color: #c2410c; }
.sendissue span { min-width: 0; }
.sendissue .said { color: var(--text-secondary); }
.sendissue .acts { margin-left: auto; display: inline-flex; flex-wrap: wrap; gap: 4px; }
.sendissue button { flex: none; height: 24px; padding: 0 10px; border-radius: 9999px; font-size: 12px; color: var(--text-secondary); border: 1px solid var(--hairline); }
/* (its right end keeps left of the files' pile sitting right over the box on a phone or a narrow window — ChatColumn --pile-clear, src/artifactScope.js
   pilePlace: the pill coming and going with a turn never moves the pile) */
.agentrow { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 6px; margin: 0 max(6px, var(--pile-clear, 0px)) 6px 6px; }
/* (the left part of the row: the progress pill shares the row with the chip and shortens its words; dictation's words — a long
   reason why it stopped — may take a line of their own over the chip) */
.lead { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1 1 0; min-width: 0; max-width: 100%; margin-right: auto; }
.lead:has(.dictbar) { flex-basis: auto; }
/* (the progress pill's own box: the pill is the row's item as if this were not there) */
.status { display: contents; }
.box { position: relative; display: flex; align-items: flex-end; min-height: 48px; border-radius: 24px; padding-right: 6px; --thin-bg: var(--composer-bg); transition: background-color 1s, margin .4s var(--spring); }
.panel .box { margin-left: 60px; }
textarea { flex: 1; min-width: 0; resize: none; border: 0; outline: 0; background: transparent; height: 48px; padding: 14.5px 8px 14.5px 16px; font-size: 15px; line-height: 19px; color: var(--text-primary); }
/* (the 「+」 left of the words) */
.plussed textarea { padding-left: 6px; }
textarea::placeholder { color: var(--text-secondary); transition: opacity .3s; }
.ic { width: 36px; height: 36px; margin: 6px 2px; border-radius: 9999px; display: grid; place-items: center; color: var(--text-secondary); }
.ic:hover { color: var(--text-primary); }
/* the mic: held down on a phone without the page's long-press menu or text selection; on — a filled button with a ring */
.mic { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.mic.rec { color: #fff; background: var(--color-attention); opacity: 1; animation: mic-ring 1.4s infinite; }
@keyframes mic-ring { 0% { box-shadow: 0 0 0 0 rgba(255, 77, 0, .45); } 100% { box-shadow: 0 0 0 7px rgba(255, 77, 0, 0); } }
@media (prefers-reduced-motion: reduce) { .mic.rec, .dpill .dot { animation: none; } }
.dictbar { display: flex; min-width: 0; max-width: 100%; }
.dpill { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; min-height: 30px; padding: 5px 14px 5px 12px; border-radius: 15px;
  font-size: 13px; line-height: 1.4; color: var(--text-primary); animation: pop-in .3s var(--spring); }
.dpill .dot { flex: none; width: 8px; height: 8px; border-radius: 4px; background: var(--color-attention); animation: pulse 1.2s infinite; }
.dpill.err { color: #c62828; }
:root[data-theme="dark"] .dpill.err { color: #ff8a80; }
/* ■ while an answer is written: a square in a ring, an arc running round it while it works (the browser dock's arc — BrowserDock.vue) */
.stop { position: relative; color: var(--text-primary); box-shadow: inset 0 0 0 1.5px var(--hairline); animation: pop-in .3s var(--spring); }
.stop .sq { width: 11px; height: 11px; border-radius: 2.5px; background: currentColor; }
.stop.busy::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, transparent 0 62%, currentColor 100%);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px)); mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px));
  opacity: .55; animation: spin 1.2s linear infinite; pointer-events: none; }
.stop:disabled { opacity: .5; }
@media (prefers-reduced-motion: reduce) { .stop.busy::after { animation: none; background: none; box-shadow: inset 0 0 0 1.5px currentColor; } }
.send { width: 36px; height: 36px; margin: 6px 0; border-radius: 9999px; display: grid; place-items: center; background: #1d1d1f; color: #fff; animation: pop-in .3s var(--spring); }
/* (in the mic's place when there is no speech recognition — as wide as the mic was, so ■ does not move) */
.send.last { order: 1; margin: 6px 2px; }
:root[data-theme="dark"] .send { background: #f5f5f7; color: #1d1d1f; }
.undo { position: absolute; left: 0; bottom: 0; width: 48px; height: 48px; border-radius: 9999px; display: grid; place-items: center; background: var(--composer-bg); -webkit-backdrop-filter: blur(50px); backdrop-filter: blur(50px); }
.label { position: absolute; bottom: 62px; left: 0; right: 0; text-align: center; font-size: 17px; color: var(--text-secondary); }
.icons { display: flex; padding: 12px 0 12px 12px; }
.atts { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; }
.att { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 32px; padding: 0 6px 0 12px; border-radius: 16px; font-size: 13px; color: var(--text-primary); }
.att b { font-weight: 500; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.att small { color: var(--text-secondary); }
.att > :deep(svg), .att .x { flex: none; }
.att small { min-width: 0; font-variant-numeric: tabular-nums; }
.att.uploading small { color: #2a78d6; } .att.error small { color: #c62828; padding: 6px 0; line-height: 1.4; }
.att.error b { flex: 0 1 auto; min-width: 60px; }
.att .bar { position: absolute; left: 0; bottom: 0; height: 2px; background: #2a78d6; transition: width .3s linear; }
.att .again { flex: none; height: 24px; padding: 0 10px; border-radius: 9999px; font-size: 12px; color: var(--text-primary); border: 1px solid var(--hairline); }
.att .x { width: 22px; height: 22px; border-radius: 11px; color: var(--text-secondary); font-size: 16px; line-height: 20px; }
.frefs { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; }
.fref { display: inline-flex; align-items: center; gap: 7px; max-width: 100%; height: 34px; padding: 0 6px 0 4px; border-radius: 17px; font-size: 13px; color: var(--text-primary);
  border: 1px solid rgba(122, 90, 245, .45); animation: pop-in .3s var(--spring); }
.fref .fx { flex: none; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font-size: 9px; font-weight: 700; color: #fff; background: #6b6b66; }
.fref .fx.hwp { background: #1f6fd1; } .fref .fx.doc { background: #2b579a; } .fref .fx.xls { background: #217346; } .fref .fx.ppt { background: #c43e1c; } .fref .fx.pdf { background: #d93025; } .fref .fx.md { background: #3d4451; } .fref .fx.img { background: #7b3fbf; }
.fref b { font-weight: 500; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fref small { color: var(--text-secondary); max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fref.wait { opacity: .7; }
.fref .fx.mail { background: #7a5af5; }
.fref .fx.words { background: #3a8f74; }
.fref .fx.dir { background: #2f7fd8; }
.fref.dir small { max-width: 220px; }
/* a mail's attachment: the mail's colour on its edge */
.fref.matt { box-shadow: inset 0 0 0 1px rgba(122, 90, 245, .45); }
.fref.error { border-color: rgba(198, 40, 40, .5); } .fref.error small { color: #c62828; max-width: 260px; }
.fref .x { width: 22px; height: 22px; border-radius: 11px; color: var(--text-secondary); font-size: 16px; line-height: 20px; }
/* a file of the app is being dragged: the composer offers itself, and lights up under the pointer */
.pglarmed .box { box-shadow: 0 0 0 2px rgba(122, 90, 245, .35); }
.pglover .box { box-shadow: 0 0 0 3px #7a5af5, 0 10px 34px rgba(122, 90, 245, .28); }
.pglhint { position: absolute; left: 50%; bottom: calc(100% + 10px); translate: -50% 0; z-index: 5; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
  padding: 7px 14px; border-radius: 14px; font-size: 13.5px; font-weight: 600; color: #fff; background: rgba(122, 90, 245, .82); box-shadow: 0 8px 24px rgba(0, 0, 0, .16); pointer-events: none; transition: background .15s, transform .2s var(--spring); }
.pglover .pglhint { background: #7a5af5; transform: scale(1.06); }
.dropzone { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(42, 120, 214, .14); border: 3px dashed rgba(42, 120, 214, .7); pointer-events: none; }
.dropzone div { text-align: center; color: #1a56c4; font-size: 18px; font-weight: 600; background: rgba(255, 255, 255, .9); padding: 22px 34px; border-radius: 20px; }
.icons i { font-style: normal; width: 24px; height: 24px; border-radius: 9999px; display: grid; place-items: center; background: var(--regular-solid-bg); font-size: 13px; margin-right: -6px; box-shadow: 0 0 0 2px var(--composer-bg); }
</style>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { safeMarkdown } from '../safeMarkdown.js'
import { hidePaths } from '../paths.js'
import Message from './Message.vue'
import Composer from './Composer.vue'
// 파일 여러 개 고르기(change file-multi-select): while files are picked, their bar stands in the composer's place (the composer kept as it is)
import FileSelectBar from './FileSelectBar.vue'
import { pick } from '../fileSelect.js'
import EdgeBlur from './EdgeBlur.vue'
import Icon from './Icon.vue'
import RoomRuleBar from './RoomRuleBar.vue'
import BrowserDock from './BrowserDock.vue'
import TurnPlanCard from './TurnPlanCard.vue'
import TurnProgress from './TurnProgress.vue'
// the find bar over a view opened from a search result (spec chat-search — src/searchJump.js)
import FindBar from './FindBar.vue'
import { findMatches, stepFind, findCount, focusTarget, placeOf, NOT_FOUND } from '../searchJump.js'
// one turn's many files are one card (spec chat-artifacts 「한 턴의 많은 파일은 카드 하나」 — src/fileGroups.js): drawn at the run's first file
import FileGroupCard from './FileGroupCard.vue'
import { fileRuns } from '../fileGroups.js'
import { useApp } from '../stores/app.js'
import { useRoute, useRouter } from 'vue-router'
import { dur, elapsed, longStepOf, overText } from '../turnView.js'
import { pinnedTaskId } from '../pinnedTask.js'
import { placeFollowups, placedUnder } from '../localFollowup.js'
import { stepRunPast } from './board/stepRuns.js'
import { answeredInline } from '../inlineAnswer.js'
// 「더 높은 모델로」 (change raise-model-and-learn): the answers it can be pressed on, the earlier answers that fold, where a raised turn's card stands
import { raisable, raisedOver, cardPlace } from '../raise.js'
import { isEnglish } from '../i18n/lang.js'

// asideRoom: (foot) → how high over the bottom what the #aside slot shows floats over the list (the files' pile above the composer —
// MainView, src/artifactScope.js pileRoom), or nothing
// asideClear: (foot) → how far left of the composer's right edge the row over its box (dictation · the progress pill) ends, so it keeps clear of
// what the #aside slot floats right over the box (the files' pile — src/artifactScope.js pilePlace clear), or nothing
// readOnly: the view takes no words (a working copy's sub-room that was merged or discarded — src/projectForks.js): the placeholder says why,
// in the composer's place
const props = defineProps({ placeholder: String, emptyText: String, keepTop: Boolean, asideRoom: { type: Function, default: null }, asideClear: { type: Function, default: null }, readOnly: Boolean })
const emit = defineEmits(['send', 'connect'])
const app = useApp()
const scroller = ref(null)
// (a project's plan is a row of its room, never a chat message — server lib/projectNote.js; the plan chip opens it)
// (a browser task's pending pick-one card is answered on the task card itself — src/inlineAnswer.js: it is not shown twice; once answered
// it stands in the chat as the record of the answer, 「✓ 승인」)
// (a run that took more of the person's words — a CLI on their PC, or a browser task they steered, answered or went on with on its card — is
// shown right under the latest of those words: src/localFollowup.js)
const list = computed(() => placeFollowups((app.thread || []).filter((m) => m.kind !== 'note' && !answeredInline(app.thread, m))))
const runs = computed(() => fileRuns(list.value))
// on the work screen (one step of a case) only that step's local run is open; an earlier step's is one line, opened when asked for (change
// process-board-case-flow D7 — a run that had stopped on the step before stood open over the next one)
const pastRun = (m) => stepRunPast(m, route.meta?.work ? app.work : null)
// (one running browser task card stays in view at the top while the chat scrolls: the newest one — with several tasks running side by side
// (#154) every pinned card sat at the same spot on top of the others; the rest stay where they are in the conversation)
const pinnedTask = computed(() => pinnedTaskId(list.value))
const draft = computed(() => app.drafts[app.activeId])
// a draft that ends as the document card (a title first, or long with a list — as server lib/agent.js picks kind 'doc') takes the column's
// whole width as that card does, however short its lines are
const draftIsDoc = computed(() => {
  const t = (draft.value || '').trim()
  return /^#\s/.test(t) || (t.length > 600 && (t.match(/^\s*([-*]|\d+\.)\s/gm) || []).length >= 4)
})
const status = computed(() => app.status[app.activeId] || (app.active?.status === 'working' ? '작업하는 중' : null))
// (raw HTML in it reads as text; only plain document elements reach the page — src/safeMarkdown.js)
const md = (t) => safeMarkdown(hidePaths(t || ''), { html: 'text' })
// hark: a quiet date line where the day changes, and "읽음" under the last thing the user said
const dayOf = (m) => new Date(m.created_at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })
// A repositioned card belongs to the day of the request, even across midnight.
const rowDay = (i) => {
  const m = list.value[i], prev = list.value[i - 1]
  return dayOf(placedUnder(m, prev) ? prev : m)
}
const newDay = (i) => i > 0 && rowDay(i) !== rowDay(i - 1)
const lastUser = computed(() => [...list.value].reverse().find((m) => m.role === 'user')?.id)
// (not under a message the server has not saved yet: 새 프로젝트's first message while its room is made)
const seen = (m) => m.id === lastUser.value && !m.content?.local && (status.value || draft.value != null || list.value[list.value.length - 1]?.id !== m.id)
const needsInput = computed(() => app.active?.status === 'needs_input')
// a browser task at work: its thumbnail takes the place left of the composer (BrowserDock), 조치 필요 included
const browsing = computed(() => list.value.some((m) => m.kind === 'task' && ['running', 'needs_input'].includes(m.content?.state)))
// the turns running in this view (server lib/turnPlan.js): a plan card under each one's message, the pill and its panel for the newest
const turnsHere = computed(() => app.viewTurns)
const liveTurn = computed(() => turnsHere.value[turnsHere.value.length - 1] || null)
const listed = computed(() => new Set(list.value.map((m) => m.id)))
const cardAt = computed(() => new Map(turnsHere.value.map((t) => [t.turnId, cardPlace(list.value, t.msgId)])))
const cardsUnder = (id) => turnsHere.value.filter((t) => cardAt.value.get(t.turnId) === id)
// (only when an answer here was made while the company had it on: the ladder is read once then — components/RaiseButton.vue)
const canRaise = computed(() => (list.value.some((m) => m.content?.raise) ? raisable(app.messages[app.activeId] || list.value, app.me?.user?.id, Object.values(app.turns[app.activeId] || {})) : new Set()))
const overs = computed(() => raisedOver(list.value))
const foldedBy = (m) => m.content?.raise && overs.value.has(m.id)
const rungName = (m) => (app.raise?.rungs || []).find((x) => x.key === m.content?.raise?.rung)?.name || ''
const foldLine = (m) => { const n = rungName(m); return isEnglish ? (n ? `Answer of ${n}` : 'Earlier answer') : n ? `「${n}」의 답` : '앞 모델의 답' }
// (an administrator changed the company's levels: ModelRetryAdmin.vue)
const onLevels = () => { app.loadRaise(true) }
onMounted(() => window.addEventListener('pgl:model-retry-changed', onLevels))
onBeforeUnmount(() => window.removeEventListener('pgl:model-retry-changed', onLevels))
watch(() => overs.value.size > 0, (on) => { if (on) app.loadRaise() }, { immediate: true })
// (a turn whose message is not on screen yet — it is being saved — goes above the draft)
const loose = computed(() => turnsHere.value.filter((t) => !t.msgId || !listed.value.has(t.msgId)))
// one clock for the cards, the panel and the pill while something runs
const now = ref(Date.now())
let tick = null
watch(() => !!liveTurn.value, (on) => {
  clearInterval(tick)
  if (on) { now.value = Date.now(); tick = setInterval(() => { now.value = Date.now() }, 1000) }
}, { immediate: true })
onBeforeUnmount(() => clearInterval(tick))
const working = computed(() => (liveTurn.value?.stage?.text) || status.value || (draft.value === '' ? '생각하는 중' : null))
const panelTurn = computed(() => turnsHere.value.find((t) => t.turnId === app.turnPanel) || null)
function togglePanel() {
  if (!liveTurn.value) return
  app.turnPanel = app.turnPanel === liveTurn.value.turnId ? null : liveTurn.value.turnId
}
// 멈추기: an answer is being written (streaming here, or the thread is working) — not while it only waits for input
// (nothing to stop yet while 새 프로젝트's room is still being made); a turn still reading its message can be stopped too
const stoppable = computed(() => !needsInput.value && app.activeId !== app.draftProject?.tmp && (draft.value != null || app.active?.status === 'working' || !!liveTurn.value))
// 「멈추는 중」 stays until the turns 멈추기 reached have ended here (their turn.end — the server answers at once with their ids: lib/agent.js
// stopTurns), at most STOP_HOLD_MS; nothing of an agent's stopped (a browser task, a turn already over, no answer): back in a moment. (It went
// back 1.5 s after the request while the run went on for minutes — 2026-12-14 recording)
const STOP_HOLD_MS = 15_000
const held = ref(null) // {threadId, ids: Set | null (not answered yet)}
let holdTimer = null
const stopping = computed(() => !!held.value)
function release() { clearTimeout(holdTimer); held.value = null }
// A pending response from the previous room cannot disable Stop in another room.
watch(() => app.activeId, release)
async function stop() {
  if (held.value) return
  const threadId = app.activeId
  held.value = { threadId, ids: null }
  const pending = held.value
  holdTimer = setTimeout(release, STOP_HOLD_MS)
  const r = await app.stopTurn(threadId).catch(() => null)
  if (held.value !== pending) return
  const ids = Array.isArray(r?.turnIds) ? r.turnIds : []
  if (!ids.length) { clearTimeout(holdTimer); holdTimer = setTimeout(release, 1500); return }
  held.value = { threadId, ids: new Set(ids) }
}
// (their turn.end come: back now — unless only the stopped answer's last bits are still here (its draft, the room still 'working' until the
// 「멈췄어요」 message lands, a few tens of ms): then once they go, at most a second later — ■ does not flick back to 답 멈추기 on its way out.
// Another turn under way here (a message sent while it answered) gets its own ■ at once)
watch(() => [held.value, app.turns[held.value?.threadId], stoppable.value, liveTurn.value], ([h, live, can, other]) => {
  if (!h?.ids || [...h.ids].some((id) => live?.[id])) return
  if (!can || other) return release()
  clearTimeout(holdTimer)
  holdTimer = setTimeout(release, 1000)
})
onBeforeUnmount(() => clearTimeout(holdTimer))
// one to-do of the turn here active for long (server lib/turnPlan.js — turn.notice): the pill says so in amber (TurnProgress says what and how long)
const longStep = computed(() => longStepOf(liveTurn.value, now.value))
// task: the browser task that waits (BrowserDock's orange ring) — its card says what to do
function toPending(task) {
  // (only what still waits — `.needs`: a task card that waits, a card not yet answered; an answered choice is the record of its answer, and
  // a task's pick-one card is answered on the task card itself — src/inlineAnswer.js)
  const el = (task === true && scroller.value?.querySelector('.k-task.needs')) || scroller.value?.querySelector('.needs')
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
// a notice over the composer goes by itself after a while (its height is measured: an open progress panel and the files' pile keep clear)
let noticeTimer
// (immediate: a notice set just before this column came — the page went to the project a conversation moved into — goes by itself too)
watch(() => app.notice, (v) => {
  clearTimeout(noticeTimer)
  if (v) noticeTimer = setTimeout(() => { if (app.notice === v) app.notice = null }, 9000)
  nextTick(measureFoot)
}, { immediate: true })

let stick = !props.keepTop
// kept at the bottom until the person scrolls up: the list growing under it (it moves the bottom away, not the scroll) does not let go
let lastTop = 0
// the person's own scrolling (a wheel, a finger, a key): a message brought up is put back in the middle once only when they have not
let userAt = 0
const touched = () => { userAt = Date.now() }
function onScroll() {
  const el = scroller.value
  // (a scroll can land after the column is gone — leaving the chat for another tab mid-scroll)
  if (!el) return
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) stick = true
  else if (el.scrollTop < lastTop - 2) stick = false
  lastTop = el.scrollTop
}
// A draft bubble turning into its message shrinks and regrows the list in the middle of a smooth scroll, which then stops
// short of the bottom: once it has run, finish it.
let settle
let smoothAt = 0
async function toBottom(force) {
  await nextTick()
  const el = scroller.value
  if (!el || !(stick || force)) return
  if (force) stick = true
  if (!force) smoothAt = Date.now()
  el.scrollTo({ top: el.scrollHeight, behavior: force ? 'instant' : 'smooth' })
  clearTimeout(settle)
  settle = setTimeout(() => { if (stick && el.scrollHeight - el.scrollTop - el.clientHeight > 2) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }) }, 500)
}
// Cards that fill in after they are drawn (a start card, a case, a file) grow the list once the conversation is open: kept at the
// bottom at once, not chased by a smooth scroll that shakes the screen and stops short — unless a new message is scrolling there now
const inner = ref(null)
let grown
onMounted(() => {
  grown = new ResizeObserver(() => {
    const el = scroller.value
    if (!el || !stick || Date.now() - smoothAt < 600) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight > 1) el.scrollTop = el.scrollHeight
  })
  if (inner.value) grown.observe(inner.value)
})
onBeforeUnmount(() => grown?.disconnect())
// One message brought to the middle and lit for a moment, and the list stops following the bottom until the person scrolls back down:
// a link to it (?m=<id> — a guardrail change's 「지시한 메시지 보기」, GuardrailGroup.vue; a milestone's, ProjectMilestones.vue) or a search
// result chosen (app.find — components/SearchOverlay.vue, spec chat-search). Cards drawn late above it (pictures, previews, a frame) grow
// the list and push it away: once more, unless the person has scrolled meanwhile. (delay: after the list's own first scroll to the bottom
// — a view just opened; smooth: the find bar's ↑ · ↓ in a view already there; flash: lit for a moment — a search's message has its own
// mark while the find bar is open)
function bringUp(id, { delay = 450, smooth = false, flash = true } = {}) {
  const run = () => {
    const el = scroller.value?.querySelector(`[data-id="${CSS.escape(id)}"]`)
    if (!el) return
    const t0 = Date.now()
    stick = false
    el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'instant' })
    if (flash) {
      el.classList.remove('lit')
      void el.offsetWidth
      el.classList.add('lit')
      setTimeout(() => el.classList.remove('lit'), 2600)
    }
    setTimeout(() => {
      const sc = scroller.value
      if (!sc || !el.isConnected || userAt >= t0) return
      const r = el.getBoundingClientRect(), b = sc.getBoundingClientRect()
      if (r.bottom < b.top + 80 || r.top > b.bottom - 120) { stick = false; el.scrollIntoView({ block: 'center' }) }
    }, smooth ? 1200 : 900)
  }
  if (delay) setTimeout(run, delay)
  else nextTick(run)
}
// ?m=<message id>: once it is in the list (a pick-one card its task card answers in place — a phone notice's: that task card; one of a
// turn's files drawn as one card: that card — src/searchJump.js focusTarget)
const route = useRoute()
const router = useRouter()
let focusedId = ''
watch(() => [route.query.m, list.value.length], ([m]) => {
  const id = typeof m === 'string' ? focusTarget(app.thread, runs.value, m) : ''
  // (the link taken away: the same message can be brought up again — a milestone pressed twice, ProjectMilestones.vue)
  if (!m) focusedId = ''
  if (!id || id === focusedId || !list.value.some((x) => x.id === id)) return
  focusedId = id
  bringUp(id)
}, { immediate: true })

// A search result chosen in this view's room (app.find): the message it names is brought up, the messages of the view holding the words
// are marked, and the find bar goes from one to the next (2026-12-10 phone recording: the result opened the chat at its bottom, the
// message nowhere — 「그쪽을 심지어 보이지 않아」). A project's sub-topic not showing the message opens the whole project; a message this
// page had not got (made on another device, its live event missed) has the room read once more, then is said to be gone.
const findHere = computed(() => (app.find && app.find.threadId === app.activeId ? app.find : null))
const matches = computed(() => (findHere.value ? findMatches(list.value, findHere.value.q) : []))
// the rows on screen holding the words, and the one pointed at (a file group's card stands for its files)
const hitRows = computed(() => new Set(matches.value.map((id) => focusTarget(app.thread, runs.value, id))))
const nowRow = computed(() => (findHere.value?.shown ? focusTarget(app.thread, runs.value, findHere.value.at) : null))
const findAt = computed(() => findCount(matches.value, findHere.value?.at))
const findOlder = computed(() => !!findHere.value && !!stepFind(matches.value, findHere.value.at, 'older'))
const findNewer = computed(() => !!findHere.value && !!stepFind(matches.value, findHere.value.at, 'newer'))
const findStep = (dir) => app.moveFind(stepFind(matches.value, findHere.value?.at, dir))
let sought = 0
async function seek() {
  const f = findHere.value
  if (!f || f.seq === sought) return
  const target = focusTarget(app.thread, runs.value, f.at)
  const where = placeOf(target, { shown: list.value, room: app.messages[app.activeId] || null, reloaded: f.reloaded })
  if (where === 'wait') return
  if (where === 'shown') {
    sought = f.seq
    f.shown = true
    bringUp(target, f.step ? { delay: 0, smooth: true, flash: false } : { flash: false })
    return
  }
  if (where === 'room' && f.whole && !f.wholeTried && route.fullPath !== f.whole) {
    f.wholeTried = true
    router.replace(f.whole)
    return
  }
  if (where === 'reload') {
    f.reloaded = true
    await app.load(app.activeId).catch(() => {})
    return seek()
  }
  // read again and still not here (or in the room but in no view of it): said, and the bar goes
  sought = f.seq
  app.closeFind()
  app.notice = { text: NOT_FOUND }
}
watch(() => [findHere.value?.seq, list.value.length, app.messages[app.activeId]], seek, { immediate: true })
// the found words inside the marked messages (CSS Custom Highlight API: no change to what the messages draw; a browser without it marks
// the messages only)
const HL = 'srj-find'
function paintWords() {
  if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined') return
  const w = findHere.value?.q?.toLowerCase()
  if (!w || !hitRows.value.size || !scroller.value) { CSS.highlights.delete(HL); return }
  const ranges = []
  for (const row of scroller.value.querySelectorAll('.row.srj-hit')) {
    const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('.ts') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) })
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = n.nodeValue.toLowerCase()
      for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + w.length)) {
        const r = new Range()
        r.setStart(n, i)
        r.setEnd(n, i + w.length)
        ranges.push(r)
      }
    }
  }
  CSS.highlights.set(HL, new Highlight(...ranges))
}
watch(() => [hitRows.value, findHere.value?.q], () => paintWords(), { flush: 'post' })
onBeforeUnmount(() => { if (typeof CSS !== 'undefined' && CSS.highlights) CSS.highlights.delete(HL) })
// Where the composer is (the files' pile in the #aside slot keeps clear of it — src/artifactScope.js pilePlace): how far its top is
// from the column's bottom (it grows with what is typed, and with what shows over its box), how far its box's top is, how tall the row
// right over the box is (dictation · the progress pill — 0 when it is not shown: from its top to the box's), how much room is right of it,
// and how tall a notice over it is (0 when there is none)
const colEl = ref(null)
const footEl = ref(null)
const noticeEl = ref(null)
// an answer's ⋯ stands just outside the column's right edge (Message.vue .hbox.ans: 6px + 28px + air) — with less room than this, on its corner
const MORE_ROOM = 40
const foot = ref({ top: 84, box: 84, row: 0, gutter: 0, notice: 0 })
let footObs
let colH = 0
function measureFoot() {
  const c = colEl.value?.getBoundingClientRect(), f = footEl.value?.getBoundingClientRect()
  if (!c || !f || !c.width) return
  // (the composer hidden while files are picked: its box has no size — the foot's own top then)
  const b0 = footEl.value.querySelector('.composer > .box')?.getBoundingClientRect()
  const b = b0?.height ? b0 : null
  const r = b && footEl.value.querySelector('.composer > .agentrow')?.getBoundingClientRect()
  const next = { top: Math.round(c.bottom - f.top), box: Math.round(c.bottom - (b?.top ?? f.top)), row: r?.height ? Math.round(b.top - r.top) : 0,
    gutter: Math.round(c.right - f.right), notice: app.notice && noticeEl.value ? noticeEl.value.offsetHeight : 0 }
  const resized = colH && Math.round(c.height) !== colH
  colH = Math.round(c.height)
  const moved = next.top !== foot.value.top
  if (moved || ['box', 'row', 'gutter', 'notice'].some((k) => next[k] !== foot.value[k])) foot.value = next
  // the list ends above the composer (its padding follows the foot — --foot-top): a list kept at the bottom stays there when the row over
  // the box comes, goes or folds for typing, and when a phone's keyboard makes the page shorter
  if (moved || resized) nextTick(() => { const el = scroller.value; if (el && stick && Date.now() - smoothAt >= 600) el.scrollTop = el.scrollHeight })
}
onMounted(() => { pick.hosts++ })
onBeforeUnmount(() => { pick.hosts = Math.max(0, pick.hosts - 1) })
onMounted(() => {
  footObs = new ResizeObserver(measureFoot)
  if (footEl.value) footObs.observe(footEl.value)
  if (colEl.value) footObs.observe(colEl.value)
  measureFoot()
})
onBeforeUnmount(() => footObs?.disconnect())
// the list ends above the files' pile too when it floats over the chat (2026-11-28: a phone's last card had its 「만들기」 under the pile) —
// a list kept at the bottom stays there when the pile comes, goes or moves
const asideRoom = computed(() => (props.asideRoom ? props.asideRoom(foot.value) || 0 : 0))
// (the row over the box ends left of the pile right over the box — Composer.vue .agentrow reads --pile-clear)
const asideClear = computed(() => (props.asideClear ? props.asideClear(foot.value) || 0 : 0))
watch(asideRoom, () => nextTick(() => { const el = scroller.value; if (el && stick && Date.now() - smoothAt >= 600) el.scrollTop = el.scrollHeight }))
// the chat narrowed to one conversation (/chat/c/:cid) or a project to one sub-topic (/projects/:id/t/:tid) — the store's thread getter
// shows only its messages; null for the whole chat or room
const narrowed = computed(() => (app.convFilter && app.activeId === app.mainThread?.id ? app.convFilter
  : app.topicFilter && app.mode === 'project' && app.projectOpen ? app.topicFilter : null))
// A filtered view has its own sticky strip. Leave room for its actual height (compact,
// keyboard, wrapping) above the live preview, using the same scrollport as the strip.
watch([inner, narrowed, pinnedTask, () => app.activeId, () => app.forkNow?.id], ([listEl, filter, task], _, cleanup) => {
  if (!filter || !task) return
  const bar = listEl?.querySelector(':scope > .cbar.inside, :scope > .fbar.inside')
  if (!bar) return
  const measure = () => {
    const top = parseFloat(getComputedStyle(bar).top) || 0
    listEl.style.setProperty('--preview-top', `${Math.max(0, top + bar.offsetHeight + 8)}px`)
  }
  const observer = new ResizeObserver(measure)
  observer.observe(bar)
  measure()
  cleanup(() => {
    observer.disconnect()
    listEl.style.removeProperty('--preview-top')
  })
}, { flush: 'post' })
// a conversation's messages arriving (none before) go straight to the bottom; a new message after that scrolls there.
// Narrowing to a conversation, back to the whole chat or to another one opens a view too: at its newest message from the first frame
// (2026-11-28 phone recording: 「맨 위로 스크롤을 하려고 하는데 … 맨 아래로 다시 해줘야 되고」 — the bar is at the top of the list, so
// the new view kept that place, the top; back in the whole chat a smooth scroll then ran down all of it, blank cards flashing by)
watch(() => [list.value.length, draft.value, narrowed.value, list.value.at(-1)?.id], ([n, , v], old) => toBottom(!props.keepTop && n > 0 && (!old?.[0] || v !== old[2])))
// a task card that starts waiting or ends grows by its reason and the button that answers it: on a phone that part fell
// under the composer while the card above it said 「로그인 필요」 (2026-11-21) — keep it in sight (again once the frame loads)
const settled = computed(() => list.value.filter((m) => m.kind === 'task' && ['needs_input', 'failed', 'needs_review', 'done'].includes(m.content?.state))
  .map((m) => `${m.id}:${m.content.state}:${m.content.need || ''}`).join(','))
// (only a card already in the chat that changed state — not the first load, whose own scroll and a tap on the
// waiting ring must not be pulled back down; nor a view that changed — narrowing in or out opens at the bottom at once, and a smooth
// scroll here would turn the keep-at-bottom off while the cards' frames load: PR #124 review)
watch(() => [settled.value, narrowed.value], ([now, v], [before, ov] = []) => {
  if (v !== ov) return
  const was = new Map((before || '').split(',').filter(Boolean).map((x) => [x.split(':')[0], x]))
  const changed = (now || '').split(',').filter(Boolean).some((x) => was.has(x.split(':')[0]) ? was.get(x.split(':')[0]) !== x : false)
  const shownBefore = (now || '').split(',').filter(Boolean).some((x) => !was.has(x.split(':')[0]) && runningSeen.has(x.split(':')[0]))
  if (changed || shownBefore) { toBottom(false); setTimeout(() => toBottom(false), 450) }
})
// cards seen while still running: their first settled state is a change the person is watching
const runningSeen = new Set()
watch(() => list.value.filter((m) => m.kind === 'task' && m.content?.state === 'running').map((m) => m.id).join(','), (ids) => { for (const id of ids.split(',').filter(Boolean)) runningSeen.add(id) }, { immediate: true })
watch(() => app.activeId, () => toBottom(!props.keepTop), { immediate: true })
</script>

<template>
  <section ref="colEl" class="col" :class="{ tight: foot.gutter < MORE_ROOM }" :style="{ '--foot-top': `${foot.top}px`, '--notice-room': `${foot.notice ? foot.notice + 12 : 0}px`, '--aside-room': `${asideRoom}px`, '--pile-clear': `${asideClear}px` }">
    <EdgeBlur side="top" />
    <FindBar v-if="findHere?.shown" :q="findHere.q" :n="findAt.n" :k="findAt.k" :older="findOlder" :newer="findNewer" @older="findStep('older')" @newer="findStep('newer')" @close="app.closeFind()" />
    <div ref="scroller" class="scroll msgs" :class="{ dim: app.panelMode, finding: !!findHere?.shown }" @scroll="onScroll" @wheel.passive="touched" @touchstart.passive="touched" @keydown="touched">
      <div ref="inner" class="inner">
        <slot name="header" />
        <RoomRuleBar v-if="app.active?.kind === 'project' && app.activeId" :thread="app.activeId" />
        <p v-if="!list.length && emptyText" class="empty serif">{{ emptyText }}</p>
        <template v-for="(m, i) in list" :key="m.id">
          <div v-if="newDay(i)" class="day">{{ dayOf(m) }}</div>
          <FileGroupCard v-if="runs.lead.has(m.id)" :msgs="runs.lead.get(m.id)" :class="{ 'srj-hit': hitRows.has(m.id), 'srj-now': nowRow === m.id }" />
          <details v-else-if="pastRun(m)" class="pastrun" data-testid="chat-past-run" :data-todo="m.content?.todoId">
            <summary><span>{{ `지난 단계 「${m.content?.activity || ''}」의 로컬 실행` }}</span><span data-no-i18n> · {{ m.content?.text }}</span></summary>
            <Message :msg="m" />
          </details>
          <!-- (another answer took its place — raised to a higher model: kept, folded) -->
          <details v-else-if="foldedBy(m)" class="pastrun" data-testid="raised-over" :data-id="m.id">
            <summary data-no-i18n>{{ foldLine(m) }}</summary>
            <Message :msg="m" />
          </details>
          <Message v-else-if="!runs.member.has(m.id)" :msg="m" :raisable="canRaise.has(m.id)" :narrowed="!!narrowed" :pin="m.id === pinnedTask" :class="{ 'srj-hit': hitRows.has(m.id), 'srj-now': nowRow === m.id }" @connect="emit('connect')" />
          <div v-if="seen(m)" class="seen">··· 읽음</div>
          <TurnPlanCard v-for="t in cardsUnder(m.id)" :key="t.turnId" :turn="t" :now="now" @details="app.turnPanel = $event" @stop="stop" />
        </template>
        <TurnPlanCard v-for="t in loose" :key="t.turnId" :turn="t" :now="now" @details="app.turnPanel = $event" @stop="stop" />
        <div v-if="draft" class="row"><div class="bubble md" :class="{ asdoc: draftIsDoc }" data-test="chat-draft" v-html="md(draft)" /></div>
      </div>
    </div>
    <EdgeBlur side="bottom" :height="120" />
    <!-- beside the composer: the files this view made (MainView's ArtifactStack), placed by the composer's box -->
    <slot name="aside" :foot="foot" />
    <div ref="footEl" class="foot">
      <!-- a notice over the composer (it stands in for the progress pill while it shows) -->
      <Transition name="pill">
        <!-- (a done thing may carry where to see it — 드라이브 동기화: 「드라이브에서 열기」, src/driveSyncRun.js) -->
        <div v-if="app.notice" ref="noticeEl" key="notice" class="notice" :class="{ ok: app.notice.tone === 'ok' }" :role="app.notice.tone === 'ok' ? 'status' : 'alert'" data-testid="chat-notice"><span>{{ app.notice.text }}</span><a v-if="app.notice.link?.href" class="nlink" :href="app.notice.link.href" target="_blank" rel="noopener" :data-testid="app.notice.link.test || 'chat-notice-link'">{{ app.notice.link.text }}</a></div>
      </Transition>
      <TurnProgress v-if="panelTurn" :turn="panelTurn" :now="now" :stopping="stopping" @close="app.turnPanel = null" @stop="stop" />
      <button v-if="needsInput && !browsing" class="attn press" aria-label="조치 필요" @click="toPending"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3z" /></svg></button>
      <BrowserDock @pending="toPending(true)" />
      <!-- 2026-11-27 recording (「이 공간 지금 여기 너무 많이 잡아먹고 있어요」): what the agent is doing right now is one row with a phone's
           「기본」 chip over the box, and 멈추기 is the box's own ■ — two rows less than the pill, 멈추기 and the chip each on a row of
           their own; while typing on a phone the row folds (Composer.vue) -->
      <div v-if="readOnly" v-show="!pick.on" class="readonly" role="status" data-testid="composer-readonly"><Icon name="lock" :size="15" /> <span>{{ placeholder }}</span></div>
      <Composer v-else v-show="!pick.on" :placeholder="placeholder" :status="!!working && !app.notice" :stoppable="stoppable" :stopping="stopping" @stop="stop" @send="(t, o) => emit('send', t, o)">
        <template #status>
          <!-- the pill opens the progress panel of the turn running here (TurnProgress) -->
          <button v-if="liveTurn" class="working press" :class="{ long: !!longStep }" data-testid="chat-working" :data-long="longStep ? '1' : null"
            :title="longStep ? `「${longStep.todo}」 단계가 ${overText(longStep.after)} 넘게 이어지고 있어요` : null" :aria-expanded="!!panelTurn" aria-haspopup="dialog" @click="togglePanel">
            <i v-if="longStep" class="ldot" data-testid="turn-pill-long" aria-hidden="true" /><span class="shimmer-text wt" data-testid="turn-pill">{{ working }}</span><span class="el">{{ dur(elapsed(liveTurn, now)) }}</span><Icon name="chevron" :size="12" class="chev" :class="{ open: !!panelTurn }" />
          </button>
          <div v-else class="working" data-testid="chat-working"><span class="shimmer-text wt">{{ working }}</span></div>
        </template>
      </Composer>
      <FileSelectBar v-if="pick.on" />
    </div>
  </section>
</template>

<style scoped src="./answerBody.css"></style>
<style scoped>
:deep(.row.lit) { background: color-mix(in srgb, var(--color-attention) 12%, transparent); border-radius: 14px; transition: background-color .6s; }
/* a search's find bar open: the messages holding the words marked lightly, the one it points at strongly (spec chat-search) — on the bubble,
   or on the card's row where there is no bubble */
:deep(.row.srj-hit .bubble), :deep(.row.srj-hit:not(:has(.bubble))) { box-shadow: 0 0 0 2px rgba(255 176 0 / .45); }
:deep(.row.srj-hit:not(:has(.bubble))) { border-radius: 16px; }
:deep(.row.srj-now .bubble), :deep(.row.srj-now:not(:has(.bubble))) { box-shadow: 0 0 0 3px rgba(255 150 0 / .95), 0 6px 22px rgba(255 150 0 / .25); }
.col { position: absolute; inset: 0; }
/* (the bottom: clear of the composer and the row over its box — a plan card's last line hid under the old pill row on a phone — and of the
   files' pile when it floats over the chat, 12px under it: --aside-room) */
.msgs { position: absolute; inset: 0; padding: 96px 0 max(130px, calc(var(--foot-top, 84px) + 18px), calc(var(--aside-room, 0px) + 12px)); transition: filter .5s, opacity .5s; }
.msgs.dim { filter: blur(14px); opacity: .55; pointer-events: none; }
/* the find bar over the list's top (FindBar.vue — 74px down, 40px high): the list's first lines (a conversation's bar) start under it */
.msgs.finding { padding-top: 132px; }
.inner { width: 512px; max-width: calc(100% - 32px); margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
.empty { text-align: center; color: var(--text-secondary); font-size: 22px; margin-top: 30vh; line-height: 1.4; }
.row { animation: blur-in .4s var(--spring) both; }
/* the answer being written: as wide as the answer it becomes (Message.vue .bubble.agent · .doc), so its lines do not break anew when it is done */
.bubble { width: fit-content; max-width: 100%; min-width: 0; border-radius: 24px; padding: 13px 18px; font-size: 16px; line-height: 1.6; word-break: keep-all; overflow-wrap: anywhere; background: var(--bubble-agent-bg); -webkit-backdrop-filter: blur(50px); backdrop-filter: blur(50px); }
.bubble.asdoc { width: 100%; }
/* no room for an answer's ⋯ beside the column (a document beside the page, a slim window): on the bubble's top right corner, over its
   padding — never over its words, never past the chat's edge */
@media (hover: hover) {
  .col.tight :deep(.hbox.ans > .mbtn) { left: auto; right: -10px; top: -12px; }
  .col.tight :deep(.hbox.ans::after) { content: none; }
}
.status { font-size: 15px; padding: 4px 6px; color: var(--text-tertiary); }
.day { text-align: center; font-size: 12.5px; color: var(--text-tertiary); margin: 6px 0 -4px; }
.pastrun { align-self: stretch; }
.pastrun summary { cursor: pointer; padding: 6px; font-size: 13px; color: var(--text-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pastrun[open] summary { margin-bottom: 8px; }
.seen { align-self: flex-end; font-size: 12px; color: var(--text-tertiary); margin: -8px 6px 0; }
.attn { position: absolute; right: calc(100% + 10px); bottom: 6px; width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; background: var(--color-attention); color: #fff; box-shadow: 0 4px 16px rgba(0 0 0 / .18); animation: pop-in .4s var(--spring); }
@media (max-width: 760px) { .foot:has(.attn), .foot:has(.dock) { padding-left: 56px; } .attn { right: auto; left: 0; } }
/* the progress pill: on the row over the composer's box (Composer #status), as tall as a phone's 「기본」 chip beside it; its words shorten
   before the chip moves (design turnplan §3.3) */
.working { height: 30px; max-width: 100%; min-width: 0; padding: 0 14px; border-radius: 15px; display: inline-flex; align-items: center; gap: 7px;
  border: 1px solid var(--hairline, rgba(127, 127, 127, .3)); background: var(--thin-bg, rgba(127, 127, 127, .06)); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px);
  font-size: 13.5px; color: var(--text-tertiary); white-space: nowrap; animation: pop-in .3s var(--spring); }
/* (a button: its words a step darker than a plain line, which read faintly over a light sky in the dark theme) */
button.working { padding: 0 10px 0 14px; cursor: pointer; color: var(--text-secondary); }
.working .wt { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.working .el { flex: none; font-size: 12px; color: var(--text-tertiary); font-variant-numeric: tabular-nums; }
.working .chev { flex: none; rotate: -90deg; transition: rotate .2s; }
.working .chev.open { rotate: 90deg; }
/* one to-do for long: the browser task's stall card ring (TaskCard .ask.stall) and an amber dot — the words stay as they are */
.working.long { box-shadow: inset 0 0 0 1.5px rgba(178 80 0 / .4); }
.working .ldot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--color-attention); }
.notice { position: absolute; left: 4px; right: 4px; bottom: calc(100% + 12px); padding: 10px 16px; border-radius: 18px; font-size: 14px; line-height: 1.45; color: #fff;
  background: var(--color-attention); box-shadow: 0 4px 16px rgba(0 0 0 / .14); word-break: keep-all; overflow-wrap: anywhere; }
/* a done thing said (a conversation moved into a project, or back): not a warning */
.notice.ok { background: var(--regular-solid-bg, #1d1d1f); color: var(--text-primary); border: 1px solid var(--hairline); }
.notice .nlink { margin-left: 10px; color: var(--color-info); font-weight: 600; white-space: nowrap; }
.notice:not(.ok) .nlink { color: inherit; text-decoration: underline; }
.pill-enter-active, .pill-leave-active { transition: opacity .25s, translate .25s; }
.pill-enter-from, .pill-leave-to { opacity: 0; translate: 0 6px; }
.readonly { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 52px; padding: 10px 18px; border-radius: 26px; font-size: 14px; color: var(--text-secondary);
  background: var(--composer-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); box-shadow: 0 2px 10px rgba(0, 0, 0, .06); text-align: center; }
.foot { position: absolute; z-index: 6; left: 50%; bottom: 32px; translate: -50% 0; width: 512px; max-width: calc(100% - 32px); }
/* a menu of the composer open — the 「+」's menu, who answers (its list), the folders to attach: over the files' pile floating above the
   composer (MainView's ArtifactStack, z-index 8), which otherwise lay over their right end on a phone */
.foot:has(.pmenu, .ca .menu, [data-testid="folder-picker"]) { z-index: 9; }
/* the picked files' bar (FileSelectBar.vue): over the files' box and its veil (z 8 · lifted 22) — pressed while the box is open, it keeps it */
.foot:has([data-test="pick-bar"]) { z-index: 23; }
</style>

<script setup>
// 지금 단계 업무 화면 (change process-board-first-workitem-view, design.md D4 · D5 · D8 — server lib/boards/work.js). A card of a process board
// opens its case here, at the step it is in now, not the whole instance page: PO 12-25 녹화 2:11~4:40 「지금 이 단계에서 해야 되는 작업이 …
// 보이지가 않네」 · 스케치 「Instruction · Agent 초안 · 완료 기준 체크 · Input files · Output · 아래 대화」, and the PO's feedback the same day
// 「우리 소프트웨어 공장 UI 처럼 한 워크아이템을 열면 기존 단계의 산출물들이 탭으로 열려서 쉽게 검토가능하게 하고 승인, 피드백보내기, 버림 등을 할 수
// 있거나 질문 던지기 등의 액션」: the change board's card (change-board/dashboard — 문서 tabs, then the 검수 · 피드백 row: Accept · 피드백 보내기 ·
// 보류 · 버림, and 질문하기 「답만 받아요 · 재작업 아님」).
//   tabs   — 「지금」: the step itself, then one tab per earlier step's output, newest first (what this step works from)
//   지금    — 지시 · 에이전트가 하는 일(StepActivity) · 문서(StepDocument) · 완료 기준 · 적을 칸과 결정 단추(StepScreen — A2UI)
//   row    — 피드백 보내기: the output back to whoever writes it — the engine's agent (Classic agent feedback, FB_REQUESTED) or the conversation's
//            model · 질문하기: an answer here, nothing changes · 버림: the case stopped and put away (Classic's instance delete), behind a confirm ·
//            「누가 할 수 있나요?」(PermitHelp)
// This is the frame (change process-board-case-flow, design.md D8 – D13): the decision's buttons are the step's screen's, made from the ways the
// server read — none is made here. A button this person may not press stays, off, and pressing it says who can (work.may — permits.js). After a
// hand-in the screen says which step it was and where the case is now, and the page follows it.
// The case's conversation is under this screen (MainView): there the person talks the output through with the agent — its values fill the form
// here (workBridge.js). Nothing for this person to hand in at the step: why the case is where it is, and what can be done (「다시 시도」 ·
// 「다시 진행」 · 「관리자에게 알리기」 · a map case's 「진행」). A case of the company's process map opens here too (change process-board-map-bpmn
// D4): what its engine takes — no 다시 진행 · 버림 (the server leaves them out), its feedback by the conversation's model, its board the map's.
import DataChatAnswer from '../data/DataChatAnswer.vue'
import { lines, stopReading, waitText } from '../data/dataApi.js'
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Icon from '../Icon.vue'
import OntoCheckpoints from '../ontology/OntoCheckpoints.vue'
import DownloadButton from '../DownloadButton.vue'
import { checkResultOf, checkInitial, withChecked } from '../ontology/formal.js'
import { useHandInCheck } from '../ontology/handInCheck.js'
import { safeMarkdown } from '../../safeMarkdown.js'
import { hidePaths } from '../../paths.js'
import { inApp, openOutput } from '../../artifacts.js'
import { useApp } from '../../stores/app.js'
import { call, span } from './boardApi.js'
import { boardFromOf } from './boardFrom.js'
import { narrow } from '../../viewport.js'
import { ro } from '../../josa.js'
import { setRedraft, clearRedraft } from './workBridge.js'
import StepScreen from './StepScreen.vue'
import StepDocument from './StepDocument.vue'
import StepActivity from './StepActivity.vue'
import PermitHelp from './PermitHelp.vue'

const props = defineProps({ work: { type: Object, default: null }, instance: { type: Object, default: null } })
const emit = defineEmits(['refresh'])
const app = useApp()
const router = useRouter()
const route = useRoute()
const w = computed(() => props.work)
const inst = computed(() => props.instance?.inst || null)
const now = ref(Date.now())
let clock = null
onMounted(() => {
  clock = setInterval(() => { now.value = Date.now() }, 60_000)
  // (the person's projects, for 「프로젝트에 묶기」 — not read at the app's first load)
  if (!app.projects?.length) app.loadProjects().catch(() => {})
})
onBeforeUnmount(() => { clearInterval(clock); clearRedraft(redraft) })
const md = (t) => safeMarkdown(hidePaths(String(t ?? '')), { html: 'text' })
const ago = (at) => (at ? span(Math.max(0, now.value - at)) : '')
const fullView = computed(() => {
  const id = `/routines/${encodeURIComponent(w.value?.instId || inst.value?.proc_inst_id || '')}`
  // (opened from the board: the whole case's page keeps that board's column on its left and the way back — ?col · ?from)
  const f = route.query.from && boardFromOf(route.query) ? String(route.query.from) : ''
  return f ? `${id}?${new URLSearchParams({ col: String(route.query.step || w.value?.step?.id || ''), from: f })}` : id
})
// the case's board: its definition's, or — a case of the company's process map — the map process's (change process-board-map-bpmn)
// Opened from the board (?from — change process-board-map-bpmn D7): back to that board as it was (its filters, 칸반 or BPMN, the step
// picked); on a phone first to the column's list (MainView ?list=1 — the page is the list or the case)
const from = computed(() => boardFromOf(route.query))
const board = computed(() => (from.value ? (narrow.value ? { query: { ...route.query, list: '1' } } : from.value.to)
  : w.value?.mapBoard ? `/boards/map/${encodeURIComponent(w.value.mapBoard)}` : w.value?.board ? `/boards/${encodeURIComponent(w.value.board)}` : '/boards'))

// ---------- tabs: the step now, then the earlier steps' outputs ----------
const history = computed(() => w.value?.history || [])
const tabs = computed(() => [...(w.value?.step ? [{ id: 'now', label: w.value.step.name, now: true }] : []), ...history.value.map((h) => ({ id: h.todoId, label: h.name, h }))])
const tab = ref('now')
// (two sources, each compared by value: one getter returning a new array fired on every 5 s re-read of the case and sent the tab back to 「지금」)
watch([() => w.value?.instId, () => w.value?.step?.id], () => { tab.value = tabs.value[0]?.id || 'now' }, { immediate: true })
const tabEls = ref([])
function onTabKey(e) {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
  const i = tabs.value.findIndex((t) => t.id === tab.value)
  const j = (i + (e.key === 'ArrowRight' ? 1 : tabs.value.length - 1)) % tabs.value.length
  tab.value = tabs.value[j].id
  nextTick(() => tabEls.value[j]?.focus())
}

// ---------- the step's own output (a step of this person's) ----------
const mine = computed(() => w.value?.state === 'mine')
const screen = computed(() => w.value?.screen || {})
const may = computed(() => w.value?.may || {})
const ok = (a) => may.value[a]?.ok !== false
// (the step has a screen to hand it in with: open, whoever looks)
const opened = computed(() => !!screen.value.uiPlain && !w.value?.screen?.waysFailed)
const items = computed(() => w.value?.checkpoints || [])
// what the agent judged of each checkpoint (the instance page's TodoCard reads the same: the values the form opens with, else the draft's)
const check = computed(() => checkResultOf(w.value?.values) || checkResultOf(w.value?.draft?.check))
const hic = useHandInCheck(items, async (body) => (await call(`/todos/${encodeURIComponent(w.value.todoId)}/check`, { method: 'POST', body })).check, () => w.value?.values)
const { checked, verdict, checking, blocked } = hic
let last = null // what was pressed, to hand in as it is
const busy = ref('')
const err = ref('')
const note = ref('')
const sent = ref(null)
// (the step it was handed in on: its form and buttons give way to the line; the next step — this person's too, as on the map — has its own)
const sentHere = computed(() => !!sent.value && sent.value.todoId === w.value?.todoId)
const sentLine = computed(() => {
  const did = sent.value?.decided ? `「${sent.value.decided}」${ro(sent.value.decided)} 냈어요` : '냈어요'
  return w.value?.state === 'closed' ? `${did} — 이 건은 끝났어요.` : sentHere.value ? `${did} — 엔진이 다음 단계로 옮겨요.` : `${did} — 이제 「${w.value?.step?.name || ''}」 단계예요.`
})
const scr = ref(null)
const docEl = ref(null)
const help = ref(null)
const listEl = ref(null)
const changed = ref([])
const redrafting = ref(false)
const fill = () => { scr.value?.fill(w.value?.values || {}); hic.reset(checkInitial(items.value, check.value)) }
// (a fresh step: its values · ticks from the draft; the same step read again — 5 s while it runs — keeps what the person typed and ticked)
watch(() => w.value?.todoId, (id, was) => {
  if (!id || id === was) return
  hic.reset(checkInitial(items.value, check.value))
  // (what this person just handed in stays said while the case moves on: the engine's next step arrives with the 「process」 re-read, often
  // before the line was seen — the 12-25 demo recording never saw it)
  // — till the step after the next one; a read in between without a work item (the engine still moving) does not count as a step
  if (sent.value && id !== sent.value.todoId) { if (!sent.value.next) sent.value.next = id; else if (sent.value.next !== id) sent.value = null }
  changed.value = []
  err.value = ''
  note.value = ''
}, { immediate: true })
watch(() => w.value?.instId, (id, was) => { if (was && id !== was) sent.value = null })
// the agent wrote the draft again (after 「피드백 보내기」): its values fill the output
watch(() => !!w.value?.drafting, (on, was) => { if (was && !on && mine.value) { fill(); note.value = w.value?.doc ? '에이전트가 초안을 썼어요 — 열어서 확인해 주세요.' : '에이전트가 다시 쓴 초안을 출력에 채웠어요.' } })
watch(mine, (m) => (m ? setRedraft(redraft) : clearRedraft(redraft)), { immediate: true })
// (the step's own document is not listed here: it is open right below; another file is its name)
const draftShown = computed(() => {
  const d = w.value?.draft?.values || {}
  return (w.value?.form?.fields || []).filter((f) => d[f.key] != null && d[f.key] !== '' && f.key !== w.value.doc?.key).map((f) => ({ key: f.key, label: f.text || f.key, text: typeof d[f.key] === 'object' && !Array.isArray(d[f.key]) ? String(d[f.key].name || '') : String(d[f.key]) })).filter((x) => x.text)
})
const draftOpen = ref(false)
const labelOf = (k) => LABELS.value.get(k) || k
const typed = () => scr.value?.typed() || {}

// a screen of this step is being made: read again shortly, so that it can be offered (not past its wait)
let waitFrom = 0, waitId = '', waitTimer = 0
watch(() => [w.value?.todoId, screen.value.uiState, w.value], () => {
  clearTimeout(waitTimer)
  if (screen.value.uiState !== 'making' || !mine.value) return
  if (waitId !== w.value.todoId) { waitId = w.value.todoId; waitFrom = Date.now() }
  if (Date.now() - waitFrom < (screen.value.uiWait || 60) * 1000) waitTimer = setTimeout(() => emit('refresh'), 2000)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(waitTimer))

// a decision of the step's screen: the document's edits kept, the completion criteria looked at (handInCheck.js — not for a 「거부」 · 「되돌리기」, which
// say it falls short), then handed in. asIs: they saw what falls short and hand it in so — if they changed the words since, it is looked at again
async function decide({ values, a2ui, way, reason = '' }, asIs = false) {
  if (busy.value) return
  const typedNow = JSON.stringify(typed())
  if (asIs && last?.typed !== typedNow) { note.value = '내용이 바뀌었어요 — 결정 단추를 다시 누르면 새 내용으로 확인해요.'; hic.stale(); return }
  last = { values, a2ui, way, reason, typed: typedNow }
  err.value = ''
  busy.value = 'decide'
  const { todoId } = w.value
  try {
    const kept = await docEl.value?.flush()
    if (kept && !kept.ok) { err.value = kept.why; return }
    const look = items.value.length && !['reject', 'back'].includes(way?.kind)
    const ok = look ? await hic.pass({ values, a2ui }, { asIs, file: docEl.value?.file(), touched: !!scr.value?.touched?.() }) : { check: null }
    if (w.value?.todoId !== todoId) return
    if (!ok) { nextTick(() => listEl.value?.$el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })); return }
    await call(`/todos/${encodeURIComponent(todoId)}/submit`, { method: 'POST', body: { values: withChecked(values, items.value, checked.value), a2ui, ...(ok.check ? { check: ok.check } : {}), ...(reason ? { decision: { reason } } : {}) } })
    sent.value = { decided: way?.label || '', todoId }
    // (the map has already made the next step when it answers; Process GPT's engine takes the hand-in on a moment later)
    if (w.value.map?.engine === 'map') emit('refresh')
    else setTimeout(() => emit('refresh'), 1200)
  } catch (e) {
    err.value = `제출하지 못했어요. ${String(e.message || '').slice(0, 160)}`
    // (the step changed meanwhile — a way is gone, another person handed it in: the screen as it is now)
    if (e.status === 409) emit('refresh')
  } finally { busy.value = '' }
}
const helpAt = (a) => help.value?.open(a)

// the model's values into the screen (the conversation's redraft · a 「피드백 보내기」 without an agent)
function take(r) {
  scr.value?.fill(r.values || {})
  changed.value = r.changed || []
  hic.rewritten(r.met || [], r.values || {})
  tab.value = 'now'
}
const LABELS = computed(() => { const m = new Map((w.value?.form?.fields || []).map((f) => [f.key, f.text || f.key])); for (const s of [screen.value.uiPlain, screen.value.ui]) for (const c of s?.createSurface?.components || []) { const k = /^\/form\/(\w+)$/.exec(c.value?.['@path'] || '')?.[1]; if (k && typeof c.label === 'string') m.set(k, c.label) } return m })
const body = (o) => ({ ...o, values: typed(), surface: scr.value?.surfaceId() || '' })
// the conversation's words → the agent's values in the screen (MainView hands them here while this step is this person's)
// (a question among those words, or one asked below: while the case's texts are read, how far it is — leaving the page stops it)
const reading = ref(null)
let asking = null
const flow = async (path, sent) => { const mine = asking = new AbortController(); try { return await lines(path, sent, { signal: mine.signal, onPhase: (p) => { if (asking === mine) reading.value = ['line', 'read'].includes(p.phase) ? p : null } }) } finally { if (asking === mine) { asking = null; reading.value = null } } }
const halt = () => { const at = reading.value; if (at?.id && !at.halting) { reading.value = { ...at, halting: true }; stopReading(at.id).catch(() => {}) } }
onBeforeUnmount(() => asking?.abort())
async function redraft(text) {
  if (!w.value?.todoId || redrafting.value) return
  redrafting.value = true
  err.value = ''
  try { take(await flow(`/work/todos/${encodeURIComponent(w.value.todoId)}/redraft`, body({ ask: text }))) } catch (e) { err.value = e.message || '초안을 고치지 못했어요.' } finally { redrafting.value = false }
}

// ---------- the action row ----------
const open = ref('') // 'feedback' | 'ask' | 'discard'
const fbText = ref('')
const askText = ref('')
const why = ref('')
const answers = ref([])
const toggle = (k) => {
  if (!ok(k)) return helpAt(k)
  open.value = open.value === k ? '' : k
  if (open.value) nextTick(() => document.querySelector(`[data-testid="work-${k}-box"] textarea`)?.focus())
}
async function sendFeedback() {
  const text = fbText.value.trim()
  if (!text || busy.value) return
  busy.value = 'feedback'
  err.value = ''
  try {
    const kept = await docEl.value?.flush()
    if (kept && !kept.ok) { err.value = kept.why; return }
    const r = await call(`/work/todos/${encodeURIComponent(w.value.todoId)}/feedback`, { method: 'POST', body: body({ text }) })
    fbText.value = ''
    open.value = ''
    if (r.via === 'model') { take(r); note.value = '대화의 에이전트가 피드백대로 출력을 고쳤어요.' } else if (r.via === 'document') { note.value = '에이전트가 피드백대로 문서를 다시 썼어요 — 열어서 확인해 주세요.'; emit('refresh') } else { note.value = '피드백을 이 단계의 에이전트에게 보냈어요 — 다시 쓴 초안이 오면 출력에 채워져요.'; emit('refresh') }
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function sendAsk() {
  const text = askText.value.trim()
  if (!text || busy.value) return
  busy.value = 'ask'
  err.value = ''
  try {
    const r = await flow(`/work/${encodeURIComponent(w.value.instId)}/ask`, { text, step: w.value.step?.id || '' })
    answers.value = [{ q: text, a: r.answer, data: r.data || null, at: Date.now() }, ...answers.value].slice(0, 5)
    askText.value = ''
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function discard() {
  if (busy.value) return
  busy.value = 'discard'
  err.value = ''
  try {
    const r = await call(`/work/${encodeURIComponent(w.value.instId)}/discard`, { method: 'POST', body: { reason: why.value.trim() } })
    // (opened from the board: back to it as it was)
    router.push(from.value ? from.value.to : r.board ? `/boards/${encodeURIComponent(r.board)}` : '/boards')
  } catch (e) { err.value = e.message; busy.value = '' }
}
const onKey = (e, fn) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); fn() } }

// ---------- nothing of this person's here: why, and what can be done ----------
const reason = computed(() => w.value?.reason || { code: '' })
const holders = computed(() => (w.value?.holders || []).join(', '))
const nextName = computed(() => (w.value?.next || []).map((n) => n.name).join(' · '))
const nextGate = computed(() => (w.value?.next || []).some((n) => n.kind === 'gateway'))
const waitingOn = computed(() => (reason.value.on || []).map((k) => (w.value?.parallel || []).find((p) => p.key === k)?.name || props.instance?.steps?.find((s) => s.id === k)?.name || k).join(' · '))
const acting = ref('')
const ACTS = { resend: ['다시 진행', '다시 넘기는 중…'], retry: ['다시 시도', '다시 시도하는 중…'], release: ['단계 시작', '시작하는 중…'], notify: ['관리자에게 알리기', '알리는 중…'] }
const offers = computed(() => Object.keys(ACTS).filter((k) => (w.value?.offered || []).includes(k)))
// what an agent does at this step now, or did before it stopped
const agentHere = computed(() => !!w.value?.todoId && !!w.value.agentMode && !['closed', 'map', 'discarded'].includes(w.value.state) && !['DONE', 'SUBMITTED', 'CANCELLED'].includes(String(w.value.todoStatus)))
const agentLive = computed(() => !!(w.value?.agentBusy || w.value?.drafting || ['agent_running', 'agent_queued'].includes(reason.value.code) || (w.value?.agentWrites && !w.value?.draft)))
watch(agentLive, (on, was) => { if (was && !on) emit('refresh') })
const told = ref('')
async function act(kind) {
  if (!ok(kind)) return helpAt(kind)
  acting.value = kind
  err.value = ''
  try {
    if (kind === 'resend') await call(`/work/todos/${encodeURIComponent(w.value.todoId)}/resend`, { method: 'POST' })
    // the map's own 「진행」 for a step it holds (server lib/ontology/runmode.js decide — the instance page's 진행)
    else if (kind === 'release') await call(`/ontology/steps/${encodeURIComponent(w.value.release.stepId)}`, { method: 'POST', body: { action: 'go' } })
    else if (kind === 'retry') await call(`/todos/${encodeURIComponent(w.value.todoId)}/retry`, { method: 'POST' })
    else if (kind === 'notify') {
      const r = await call(`/work/${encodeURIComponent(w.value.instId)}/notify`, { method: 'POST', body: { step: w.value.step?.id || '' } })
      told.value = r.sent ? `관리자 ${r.sent}명에게 알렸어요` : '이미 알렸어요'
    }
    if (kind !== 'notify') setTimeout(() => emit('refresh'), 1500)
  } catch (e) { err.value = e.message } finally { acting.value = '' }
}

// ---------- a parallel part: the case's other current steps ----------
// (opened from the board: the board's address stays — the left column and the way back are that board's, as it was)
const switchTo = (k) => router.replace({ query: { step: k, ...(route.query.from ? { from: route.query.from } : {}) } })

// ---------- the project the case hangs on ----------
const picking = ref(false)
const projects = computed(() => (app.projects || []).filter((p) => p.kind === 'project' || p.kind == null))
async function setProject(id) {
  picking.value = false
  err.value = ''
  try { await call(`/work/${encodeURIComponent(w.value.instId)}/project`, { method: 'PUT', body: { projectId: id } }); emit('refresh') } catch (e) { err.value = e.message }
}
function openFile(x) { if (!openOutput(app, x)) window.open(x.url, '_blank', 'noopener') }
</script>

<template>
  <div class="wp" data-testid="work-panel" :data-state="w?.state || 'loading'" :data-reason="reason.code || null">
    <div v-if="!w" class="loading shimmer-text" data-testid="work-loading">지금 단계를 여는 중…</div>
    <template v-else>
      <!-- the step: its name, the case, who, how long; the way back to the board and to the whole case -->
      <div class="top">
        <router-link class="back press" :to="board" aria-label="보드로" data-testid="work-back"><Icon name="back" :size="16" /></router-link>
        <div class="tt">
          <p class="case" data-no-i18n>{{ inst?.display_name || inst?.proc_inst_name || instance?.def?.name }}</p>
          <h2 class="serif" data-testid="work-step"><span v-if="w.step?.name || instance?.def?.name" data-no-i18n>{{ w.step?.name || instance?.def?.name }}</span><span v-else-if="w.state === 'closed'">완료</span></h2>
          <p class="meta">
            <span v-if="w.step?.role" data-no-i18n>{{ w.step.role }}</span>
            <span v-if="holders && holders !== w.step?.role" data-no-i18n data-testid="work-holders">· {{ holders }}</span>
            <span v-if="w.since && w.state !== 'closed'" :class="{ long: now - w.since > 48 * 3600e3 }" data-testid="work-since">· {{ ago(w.since) }}째</span>
          </p>
        </div>
      </div>
      <div class="links">
        <router-link class="lk" :to="fullView" data-testid="work-full">건 전체 보기 →</router-link>
        <span v-if="w.project" class="pj" data-testid="work-project">
          <router-link :to="`/projects/${w.project.id}`" class="pjn"><Icon name="folder" :size="13" /> <span data-no-i18n>{{ w.project.title }}</span></router-link>
          <button class="x press" aria-label="프로젝트에서 빼기" data-testid="work-project-off" @click="setProject(null)">✕</button>
        </span>
        <span v-else-if="!w.linkedElsewhere && projects.length && w.state !== 'map'" class="pjw">
          <button class="lk press" data-testid="work-project-pick" @click="picking = !picking">프로젝트에 묶기</button>
          <span v-if="picking" class="menu glass" data-testid="work-project-menu">
            <button v-for="p in projects.slice(0, 12)" :key="p.id" class="mi press" :data-project="p.id" @click="setProject(p.id)"><span data-no-i18n>{{ p.title || '프로젝트' }}</span></button>
          </span>
        </span>
      </div>
      <!-- a parallel part: the case is in several steps — one at a time -->
      <div v-if="w.parallel?.length > 1" class="par" role="tablist" aria-label="함께 진행 중인 단계" data-testid="work-parallel">
        <button v-for="p in w.parallel" :key="p.key" class="pp press" :class="{ on: p.key === w.step?.id }" role="tab" :aria-selected="p.key === w.step?.id" @click="switchTo(p.key)">
          <span data-no-i18n>{{ p.name }}</span><i v-if="p.mine" class="dot" title="내 차례" />
        </button>
      </div>

      <!-- what this person just handed in (stays while the case moves on to the next step) -->
      <div v-if="sent" class="sent glass" role="status" data-testid="work-sent">
        <Icon name="check" :size="16" /> <span>{{ sentLine }}</span>
        <router-link class="lk" :to="board">보드로 →</router-link>
      </div>

      <!-- why there is nothing of mine to hand in here -->
      <section v-if="!mine && reason.code" class="why glass" :class="reason.code" data-testid="work-why">
        <template v-if="reason.code === 'not_advanced'">
          <b>다음 단계로 넘어가지 못했어요</b>
          <p v-if="nextName" data-testid="work-why-text">「{{ w.step.name }}」 단계는 {{ ago(reason.at) }} 전에 끝났는데, 다음 「{{ nextName }}」이 시작되지 않았어요.</p>
          <p v-else data-testid="work-why-text">「{{ w.step.name }}」 단계는 {{ ago(reason.at) }} 전에 끝났는데, 다음 단계가 시작되지 않았어요.</p>
          <p v-if="w.map" class="sub">지도가 다음 단계를 정하다 멈췄을 수 있어요. 건 전체 화면에서 다른 단계로 옮기거나 되감을 수 있어요.</p>
          <p v-else-if="nextGate" class="sub">엔진이 넘기다 멈췄거나, 갈림길의 조건에 맞는 길이 없었을 수 있어요.</p>
          <p v-else class="sub">엔진이 넘기다 멈췄을 수 있어요.</p>
        </template>
        <template v-else-if="reason.code === 'submitted'"><b>제출됐어요</b><p>엔진이 다음 단계로 옮기는 중이에요.</p></template>
        <template v-else-if="reason.code === 'waiting'"><b>이 단계는 끝났어요</b><p>함께 진행 중인 「{{ waitingOn }}」 단계를 기다려요.</p></template>
        <template v-else-if="reason.code === 'no_todo'"><b>이 단계의 할 일이 없어요</b><p>엔진이 이 단계에 왔다고 적었지만 할 일을 만들지 않았어요.</p></template>
        <template v-else-if="reason.code === 'not_reached'"><b>아직 이 단계에 오지 않았어요</b></template>
        <template v-else-if="reason.code === 'held'">
          <b>아직 시작하지 않은 단계예요</b>
          <p v-if="reason.unbound">이 단계를 맡을 사람이 아직 없어요 — 건 전체 화면에서 맡을 사람을 고르면 시작할 수 있어요.</p>
          <p v-else-if="reason.paused" data-testid="work-paused">이 건은 멈춰 있어요 — 건 전체 화면에서 「이어 가기」를 누르면 시작할 수 있어요.</p>
          <p v-else-if="w.actions?.includes('release')">「단계 시작」을 누르면 {{ holders || '맡은 사람' }} 님이 할 일로 열려요. 결정은 그 단계에서 해요.</p>
          <p v-else>이 건을 맡은 사람이나 관리자가 「단계 시작」을 누르면 열려요.</p>
        </template>
        <template v-else-if="reason.code === 'agent_failed'">
          <b>에이전트가 오류로 멈췄어요</b>
          <p v-if="reason.failure?.error" class="sub" data-no-i18n>{{ String(reason.failure.error).slice(0, 200) }}</p>
        </template>
        <template v-else-if="reason.code === 'agent_running'"><b>에이전트가 하는 중이에요</b><p v-if="reason.at">{{ ago(reason.at) }}째</p></template>
        <template v-else-if="reason.code === 'agent_queued'">
          <b>에이전트를 기다리는 중이에요</b>
          <p v-if="reason.at">{{ ago(reason.at) }}째 — 에이전트가 이 일을 아직 가져가지 않았어요.</p>
        </template>
        <template v-else-if="reason.code === 'others'"><b>{{ holders || '다른 사람' }} 님의 차례예요</b><p>지시와 초안은 볼 수 있지만, 내는 것은 그 사람이 해요.</p></template>
        <template v-else-if="reason.code === 'closed' && reason.rejected"><b>거부로 끝난 건이에요</b><p data-testid="work-rejected">{{ `「${reason.rejected.step}」에서 거부했어요 — 까닭: ${reason.rejected.why}` }}</p></template>
        <template v-else-if="reason.code === 'closed'"><b>끝난 건이에요</b><p v-if="reason.at">{{ ago(reason.at) }} 전에 끝났어요.</p></template>
        <template v-else-if="reason.code === 'map'"><b>지도에서 바로 도는 건이에요</b><p>건 전체 화면에서 봐요.</p></template>
        <template v-else-if="reason.code === 'discarded'"><b>버린 건이에요</b><p data-testid="work-why-text">{{ reason.at ? `${ago(reason.at)} 전에 버렸어요.` : '이 건은 버렸어요.' }} 앞 단계 산출물은 볼 수 있지만, 다시 진행 · 피드백은 하지 않아요.</p></template>
        <div v-if="offers.length" class="acts">
          <button v-for="k in offers" :key="k" class="b press" :class="{ main: k !== 'notify' }" :disabled="!!acting || (k === 'notify' && !!told)" :aria-disabled="ok(k) ? null : 'true'" :data-testid="`work-${k}`" @click="act(k)">{{ k === 'notify' && told ? told : acting === k ? ACTS[k][1] : ACTS[k][0] }}</button>
        </div>
        <p v-if="offers.includes('resend')" class="hint">「다시 진행」은 이 단계가 낸 값 그대로 엔진에 다시 넘겨, 다음 단계부터 이어 가게 해요.</p>
      </section>

      <!-- the tabs: the step now, then each earlier step's output (the change board's 문서 tabs) -->
      <div v-if="tabs.length" class="tabs" role="tablist" aria-label="단계 산출물" data-testid="work-tabs" @keydown="onTabKey">
        <button v-for="(t, i) in tabs" :key="t.id" :ref="(el) => (tabEls[i] = el)" type="button" class="tab" role="tab" :aria-selected="tab === t.id" :tabindex="tab === t.id ? 0 : -1"
          :data-tab="t.now ? 'now' : t.h.activity" data-testid="work-tab" @click="tab = t.id">
          <span v-if="t.now" class="nowdot" aria-hidden="true" /><span data-no-i18n>{{ t.label }}</span>
        </button>
      </div>

      <!-- 지금: the step itself -->
      <div v-if="w.step" v-show="tab === 'now'" class="panel" role="tabpanel" data-testid="work-now">
        <section v-if="w.step.instruction || w.step.description" class="sec" data-testid="work-instruction">
          <h5>지시</h5>
          <div class="ins md" data-no-i18n v-html="md(w.step.instruction || w.step.description)" />
          <p v-if="w.step.instruction && w.step.description" class="sub" data-no-i18n>{{ w.step.description }}</p>
        </section>

        <StepActivity v-if="agentHere" :key="`a:${w.todoId}`" :todo-id="w.todoId" :live="agentLive" />

        <section v-if="draftShown.length || w.feedback?.length || (w.drafting && !w.doc)" class="sec" data-testid="work-draft">
          <h5>에이전트 초안 <small v-if="draftShown.length && w.draftAt && !w.drafting">{{ ago(new Date(w.draftAt).getTime()) }} 전<template v-if="mine"> · 아래 출력에 채워 두었어요</template></small></h5>
          <p v-if="w.drafting" class="none" data-testid="work-drafting">에이전트가 초안을 쓰는 중이에요</p>
          <div v-else-if="draftShown.length" class="draft" :class="{ open: draftOpen }">
            <div v-for="x in draftShown" :key="x.key" class="dv"><span class="dl">{{ x.label }}</span><div class="md" data-no-i18n v-html="md(x.text)" /></div>
            <button class="more press" :aria-label="draftOpen ? '접기' : '펼치기'" @click="draftOpen = !draftOpen"><Icon name="chevron" :size="14" :style="{ rotate: draftOpen ? '-90deg' : '90deg' }" /></button>
          </div>
          <ol v-if="w.feedback?.length" class="fbs" data-testid="work-feedback-list">
            <li v-for="(f, k) in w.feedback" :key="k"><span class="when">{{ ago(f.at) }} 전 · 보낸 피드백</span><span data-no-i18n>{{ f.text }}</span></li>
          </ol>
        </section>

        <StepDocument v-if="w.doc && !sentHere" ref="docEl" :key="`d:${w.todoId}`" :doc="w.doc" :todo-id="w.todoId" :may="may.document" :closed="!opened" @changed="emit('refresh')" @help="helpAt" />

        <OntoCheckpoints v-if="items.length" ref="listEl" class="cps" :model-value="checked" :items="items" :check="check" :blocked="blocked" :verdict="verdict" :checking="checking" :busy="busy === 'decide'" @update:model-value="hic.tick" @as-is="decide(last, true)" :readonly="!mine || sentHere" />

        <section v-if="opened && !sentHere" class="sec out" data-testid="work-output">
          <h5>{{ mine ? '출력과 결정' : '이 단계의 화면' }} <small>{{ mine ? '확인하고 고친 뒤 결정해요' : '결정은 이 단계를 맡은 사람이 해요' }}</small></h5>
          <p v-if="redrafting && !reading" class="shimmer-text" data-testid="work-redrafting">에이전트가 출력을 고치는 중이에요</p>
          <div v-else-if="redrafting" class="box glass"><div class="foot"><span class="faint" role="status" data-testid="work-redraft-reading">{{ waitText(reading.phase, reading) }}</span><button type="button" class="b press" :disabled="reading.halting" @click="halt">{{ reading.halting ? '멈추는 중…' : '멈추기' }}</button></div></div>
          <p v-else-if="changed.length" class="chg" data-testid="work-changed">에이전트가 고친 칸: {{ changed.map(labelOf).join(' · ') }}</p>
          <StepScreen :key="w.todoId" ref="scr" :screen="screen" :form="w.form" :doc-key="w.doc?.key || ''" :values="w.values" :busy="busy === 'decide' || redrafting" :view-only="!mine"
            :off="mine && w.drafting ? '에이전트가 초안을 다 쓰면 결정할 수 있어요.' : ''" @submit="decide" @help="helpAt" />
        </section>
        <section v-else-if="mine && w.waysFailed && !sentHere" class="why glass" data-testid="work-output">
          <b>갈래를 읽지 못했어요</b><p>어디로 갈 수 있는지 읽어야 이 단계를 낼 수 있어요.</p>
          <div class="acts"><button type="button" class="b main press" data-testid="work-ways-again" @click="emit('refresh')">다시 읽기</button></div>
        </section>
        <section v-else-if="w.output && Object.keys(w.output).length" class="sec" data-testid="work-handed">
          <h5>이 단계가 낸 것</h5>
          <div class="draft open">
            <div v-for="f in (w.form?.fields || []).filter((f) => w.output[f.key] != null && w.output[f.key] !== '')" :key="f.key" class="dv"><span class="dl">{{ f.text || f.key }}</span><div class="md" data-no-i18n v-html="md(w.output[f.key])" /></div>
          </div>
        </section>
      </div>

      <!-- an earlier step's output -->
      <div v-for="h in history" v-show="tab === h.todoId" :key="h.todoId" class="panel" role="tabpanel" :data-activity="h.activity" data-testid="work-earlier">
        <p class="who">
          <span data-no-i18n>{{ h.by || '' }}</span><span v-if="h.agent" class="tag">에이전트</span><span v-if="h.at">{{ h.by || h.agent ? '· ' : '' }}{{ ago(h.at) }} 전에 냈어요</span>
        </p>
        <div v-if="h.fields.length" class="doc">
          <div v-for="f in h.fields" :key="f.key" class="dv" :data-field="f.key">
            <span class="dl" data-no-i18n>{{ f.label }}</span>
            <template v-if="f.kind === 'file'">
              <button v-if="inApp(f.file)" class="chip press" @click="openFile(f.file)"><Icon name="doc" :size="15" /><span class="cn" data-no-i18n>{{ f.file.name }}</span></button>
              <DownloadButton v-else class="chip" :label="`${f.file.name} 내려받기`" :source="{ url: f.file.url, name: f.file.name }"><Icon name="doc" :size="15" /><span class="cn" data-no-i18n>{{ f.file.name }}</span></DownloadButton>
            </template>
            <div v-else class="md" data-no-i18n v-html="md(f.text)" />
          </div>
        </div>
        <p v-else class="none">이 단계는 값을 남기지 않았어요.</p>
      </div>

      <!-- the action row (the change board's 검수 · 피드백): 승인 or the step's choices · 피드백 보내기 · 질문하기 · 버림 -->
      <section v-if="w.state !== 'map'" class="actbar" data-testid="work-actions">
        <div class="act-row">
          <button v-if="opened && !sentHere && may.feedback" type="button" class="ab press" :class="{ on: open === 'feedback' }" :aria-expanded="open === 'feedback'" :aria-disabled="ok('feedback') ? null : 'true'" :disabled="mine && !!w.drafting" data-act="feedback" data-testid="work-feedback" @click="toggle('feedback')">
            <b>피드백 보내기</b><span class="sub2">{{ w.doc?.file && w.doc.writes ? '에이전트가 문서를 다시 써요' : w.agentWrites ? '에이전트가 다시 써요' : '에이전트가 출력을 고쳐요' }}</span>
          </button>
          <button type="button" class="ab press" :class="{ on: open === 'ask' }" :aria-expanded="open === 'ask'" data-act="ask" data-testid="work-ask" @click="toggle('ask')">
            <b>질문하기</b><span class="sub2">답만 받아요 · 재작업 아님</span>
          </button>
          <button v-if="may.discard && !sentHere" type="button" class="ab danger press" :class="{ on: open === 'discard' }" :aria-expanded="open === 'discard'" :aria-disabled="ok('discard') ? null : 'true'" data-act="discard" data-testid="work-discard" @click="toggle('discard')">
            <b>버림</b><span class="sub2">이 건을 그만둬요</span>
          </button>
        </div>

        <PermitHelp ref="help" :may="may" />
        <div v-if="open === 'feedback'" class="box glass" data-testid="work-feedback-box">
          <p class="lead">{{ w.doc?.file && w.doc.writes && !w.agentWrites ? '에이전트가 지금 문서를 읽고 피드백이 말한 곳을 고쳐 다시 써요. 앞의 문서는 서버에 남아요.' : w.agentWrites ? '이 단계의 에이전트에게 보내요 — 피드백대로 초안을 다시 쓰고, 다 쓰면 출력에 채워져요.' : '대화의 에이전트가 피드백대로 출력을 고쳐 채워요. 내는 것은 결정 단추를 누를 때예요.' }}</p>
          <textarea v-model="fbText" rows="3" maxlength="4000" aria-label="피드백 글" placeholder="무엇을 어떻게 고칠지 적어 주세요" @keydown="onKey($event, sendFeedback)" />
          <div class="foot"><span class="faint">⌘/Ctrl + Enter 로 보내기</span>
            <button type="button" class="b press" @click="open = ''">접기</button>
            <button type="button" class="b main press" :disabled="!fbText.trim() || !!busy" data-testid="work-feedback-send" @click="sendFeedback">{{ busy === 'feedback' ? '보내는 중…' : '피드백 보내기' }}</button>
          </div>
        </div>
        <div v-if="open === 'ask'" class="box glass" data-testid="work-ask-box">
          <p class="lead">이 건에 적힌 값, 진행 상황과 그 이유, 앞 단계에서 나온 결과를 물어보세요. 질문은 작업 지시가 아니라서 아무것도 바뀌지 않아요.</p>
          <textarea v-model="askText" rows="2" maxlength="2000" aria-label="묻고 싶은 것" placeholder="묻고 싶은 것" @keydown="onKey($event, sendAsk)" />
          <div class="foot"><span class="faint">⌘/Ctrl + Enter 로 보내기</span>
            <button type="button" class="b press" @click="open = ''">접기</button>
            <button type="button" class="b main press" :disabled="!askText.trim() || !!busy" data-testid="work-ask-send" @click="sendAsk">{{ busy === 'ask' ? '묻는 중…' : '질문 보내기' }}</button>
          </div>
          <div v-if="reading && busy === 'ask'" class="foot"><span class="faint" role="status" data-testid="work-ask-reading">{{ waitText(reading.phase, reading) }}</span><button type="button" class="b press" :disabled="reading.halting" data-testid="work-ask-stop" @click="halt">{{ reading.halting ? '멈추는 중…' : '멈추기' }}</button></div>
        </div>
        <div v-if="open === 'discard'" class="box glass danger" role="alertdialog" aria-label="버림 확인" data-testid="work-discard-box">
          <p class="lead"><b>이 건을 버릴까요?</b> 열린 단계를 멈추고, 보드와 목록에서 빠져요. 관리자는 Classic 의 휴지통에서 되살릴 수 있어요.</p>
          <textarea v-model="why" rows="2" maxlength="1000" aria-label="까닭" placeholder="까닭(선택 — 건의 대화에 남아요)" />
          <div class="foot">
            <button type="button" class="b press" @click="open = ''">취소</button>
            <button type="button" class="b red press" :disabled="!!busy" data-testid="work-discard-ok" @click="discard">{{ busy === 'discard' ? '버리는 중…' : '버리기' }}</button>
          </div>
        </div>
        <ul v-if="answers.length" class="answers" data-testid="work-answers">
          <li v-for="x in answers" :key="x.at" class="glass"><p class="q" data-no-i18n>{{ x.q }}</p><div class="md" data-no-i18n v-html="md(x.a)" /><DataChatAnswer v-if="x.data" :data="x.data" :me="String(x.data.asker)" askable @again="askText = $event; sendAsk()" /></li>
        </ul>
        <p v-if="note" class="note" role="status" data-testid="work-note">{{ note }}</p>
        <p v-if="blocked" class="err" data-testid="work-blocked">완료 기준을 모두 체크해야 낼 수 있어요.</p>
        <p v-if="err" class="err" role="alert" data-testid="work-error" @vue:mounted="({ el }) => el.scrollIntoView({ block: 'center', behavior: 'smooth' })">{{ err }}</p>
      </section>
      <div class="divider">{{ mine && opened ? '이 단계의 출력에 대해 에이전트와 이야기해요' : '이 프로세스에 대해 물어보세요' }}</div>
    </template>
  </div>
</template>

<style scoped>
.wp .cps { width: 100%; box-sizing: border-box; margin-bottom: 0; }
.wp { display: flex; flex-direction: column; gap: 14px; animation: blur-in .4s var(--spring) both; }
.loading { padding: 18px 8px; font-size: 14px; }
.top { display: flex; gap: 10px; align-items: flex-start; padding: 4px 4px 0; }
.back { flex: none; width: 34px; height: 34px; margin-top: 4px; border-radius: 17px; display: grid; place-items: center; background: var(--button-bg); color: var(--text-secondary); text-decoration: none; }
.tt { min-width: 0; }
.case { margin: 0; font-size: 13px; color: var(--text-secondary); overflow-wrap: anywhere; }
h2 { margin: 2px 0 4px; font-size: 28px; font-weight: 300; line-height: 1.2; }
.meta { margin: 0; font-size: 13px; color: var(--text-secondary); display: flex; flex-wrap: wrap; gap: 0 5px; }
.meta .long { color: #c2410c; font-weight: 600; }
.links { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 0 6px; position: relative; }
.lk { font-size: 13px; color: var(--text-secondary); text-decoration: none; }
.lk:hover { color: var(--text-primary); }
.pj { display: inline-flex; align-items: center; gap: 2px; height: 28px; padding: 0 4px 0 10px; border-radius: 14px; background: var(--field-bg); font-size: 12.5px; }
.pjn { display: inline-flex; align-items: center; gap: 5px; color: var(--text-primary); text-decoration: none; max-width: 220px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.x { width: 22px; height: 22px; border-radius: 11px; font-size: 11px; color: var(--text-tertiary); }
.pjw { position: relative; }
.menu { position: absolute; top: 24px; left: 0; z-index: 5; min-width: 200px; max-width: 280px; padding: 6px; border-radius: 16px; display: flex; flex-direction: column; box-shadow: var(--shadow-card); }
.mi { text-align: left; padding: 8px 10px; border-radius: 10px; font-size: 13.5px; color: var(--text-primary); }
.mi:hover { background: var(--field-bg); }
.par { display: flex; gap: 6px; flex-wrap: nowrap; overflow-x: auto; padding: 0 4px; }
.pp { flex: none; height: 30px; padding: 0 12px; border-radius: 15px; background: var(--field-bg); font-size: 13px; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 6px; }
.pp.on { background: var(--ink); color: var(--ink-inverse); }
.pp .dot { width: 7px; height: 7px; border-radius: 4px; background: #e0a030; }
.why { border-radius: 22px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; }
.why b { font-size: 15.5px; font-weight: 600; }
.why p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--text-primary); }
.why .sub, .sub { color: var(--text-secondary); font-size: 13px; }
.why.not_advanced, .why.agent_failed, .why.no_todo { border: 1.5px solid color-mix(in srgb, #e0613f 55%, transparent); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.hint { margin: 2px 4px 0; font-size: 12.5px; color: var(--text-tertiary); line-height: 1.45; }
.b { height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); white-space: nowrap; }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b.red { background: var(--color-error, #e5484d); color: #fff; }
.b:disabled { opacity: .5; }
/* tabs — the change board's 문서 tabs: a scrolling row, the open one underlined */
.tabs { display: flex; gap: 2px; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--hairline); margin: 2px 0 -4px; padding: 0 2px; }
.tabs::-webkit-scrollbar { display: none; }
.tab { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 12px; font-size: 14px; color: var(--text-secondary); border-bottom: 2px solid transparent; margin-bottom: -1px; white-space: nowrap; border-radius: 8px 8px 0 0; }
.tab:hover { background: var(--field-bg); }
.tab[aria-selected="true"] { color: var(--text-primary); font-weight: 600; border-bottom-color: var(--ink); }
.nowdot { width: 7px; height: 7px; border-radius: 4px; background: #e0a030; }
.panel { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.who { margin: 0 6px; font-size: 13px; color: var(--text-secondary); display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; }
.tag { font-size: 11.5px; padding: 1px 7px; border-radius: 8px; background: var(--field-bg); color: var(--text-secondary); }
.sec { display: flex; flex-direction: column; gap: 8px; }
h5 { margin: 0 6px; font-size: 13px; font-weight: 600; color: var(--text-secondary); display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; }
h5 small { font-weight: 400; color: var(--text-tertiary); font-size: 12px; }
.ins { border-radius: 18px; padding: 12px 14px; background: var(--bubble-agent-bg); font-size: 14.5px; line-height: 1.55; }
.draft { position: relative; border-radius: 20px; padding: 10px 14px 14px; background: var(--bubble-agent-bg); max-height: 190px; overflow: hidden;
  -webkit-mask-image: linear-gradient(#000 70%, transparent); mask-image: linear-gradient(#000 70%, transparent); }
.draft.open { max-height: none; -webkit-mask-image: none; mask-image: none; }
.doc { border-radius: 20px; padding: 6px 14px 14px; background: var(--bubble-agent-bg); display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dv { display: flex; flex-direction: column; gap: 3px; margin-top: 6px; min-width: 0; }
.dl { font-size: 12px; color: var(--text-tertiary); }
/* (the completion criteria's own box is a .dl too: read as any text of the step) */
.cps.dl { font-size: inherit; color: var(--text-primary); }
.dv .md { font-size: 14px; line-height: 1.55; overflow-wrap: anywhere; }
.more { position: absolute; right: 8px; bottom: 6px; width: 28px; height: 28px; border-radius: 14px; display: grid; place-items: center; background: var(--regular-solid-bg); box-shadow: 0 1px 6px rgba(0 0 0 / .12); }
.none { margin: 0 6px; font-size: 13.5px; color: var(--text-secondary); }
.fbs { list-style: none; margin: 0; padding: 0 6px; display: flex; flex-direction: column; gap: 6px; }
.fbs li { display: flex; flex-direction: column; gap: 2px; font-size: 13.5px; padding-left: 10px; border-left: 2px solid var(--hairline); }
.fbs .when { font-size: 12px; color: var(--text-tertiary); }
.chip { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; height: 36px; max-width: 100%; padding: 0 12px; border-radius: 18px; background: var(--field-bg); color: var(--text-primary); font-size: 13px; text-decoration: none; }
.cn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.md :deep(p) { margin: 0 0 .5em; } .md :deep(ul), .md :deep(ol) { margin: 0 0 .5em; padding-left: 1.2em; }
.md :deep(table) { border-collapse: collapse; font-size: 12.5px; display: block; max-width: 100%; overflow-x: auto; } .md :deep(td), .md :deep(th) { padding: 3px 6px; border-bottom: 1px solid var(--hairline); white-space: nowrap; }
.md :deep(h2), .md :deep(h3) { font-size: 15px; margin: .2em 0 .5em; }
.out :deep(.form) { max-width: none; }
.chg { margin: 0 6px; font-size: 13px; color: var(--color-info, #2a78d6); }
.sent { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; border-radius: 18px; padding: 12px 14px; font-size: 14px; }
/* the action row — the change board's 검수 · 피드백 buttons: a label and what it does */
.actbar { display: flex; flex-direction: column; gap: 10px; padding-top: 12px; border-top: 1px solid var(--hairline); }
.act-row { display: flex; flex-wrap: wrap; gap: 8px; }
.ab { flex: 1 1 calc(50% - 4px); min-height: 52px; padding: 7px 14px; border-radius: 18px; background: var(--button-bg); color: var(--text-primary); display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; text-align: left; }
.ab b { font-size: 14.5px; font-weight: 600; }
.ab .sub2 { font-size: 11.5px; opacity: .75; }
.ab.main { background: var(--ink); color: var(--ink-inverse); }
.ab.on { box-shadow: inset 0 0 0 1.5px var(--ink); }
.ab.danger { color: var(--color-error, #e5484d); }
.ab:disabled, .ab[aria-disabled="true"], .b[aria-disabled="true"] { opacity: .5; }
.ab[aria-disabled="true"], .b[aria-disabled="true"] { cursor: help; }
@media (min-width: 720px) { .ab { flex: 0 1 auto; min-width: 150px; } }
.box { border-radius: 20px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
.box.danger { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--color-error, #e5484d) 50%, transparent); }
.box .lead { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); }
.box .lead b { color: var(--text-primary); }
.box textarea { width: 100%; box-sizing: border-box; resize: vertical; min-height: 60px; border-radius: 14px; border: 0; padding: 10px 12px; font: inherit; font-size: 14.5px; background: var(--field-bg); color: var(--text-primary); }
.box .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.box .foot .faint { margin-right: auto; font-size: 12px; color: var(--text-tertiary); }
.answers { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.answers li { border-radius: 18px; padding: 10px 14px; }
.answers .q { margin: 0 0 4px; font-size: 13px; color: var(--text-secondary); }
.answers .md { font-size: 14px; line-height: 1.55; }
.note { margin: 0 6px; font-size: 13px; color: var(--color-info, #2a78d6); }
.err { margin: 0 6px; color: var(--color-error, #e5484d); font-size: 13px; }
.divider { text-align: center; font-size: 13px; color: var(--text-tertiary); padding-top: 14px; border-top: 1px solid var(--hairline); margin-top: 4px; }
:root[data-theme="dark"] .why.not_advanced, :root[data-theme="dark"] .why.agent_failed { border-color: color-mix(in srgb, #ff8a65 55%, transparent); }
</style>

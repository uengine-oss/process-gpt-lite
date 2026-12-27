<script setup>
import StepOutputs from './mining/StepOutputs.vue'
import { ref, computed, nextTick, onMounted, onBeforeUnmount, defineAsyncComponent } from 'vue'
import FormCard from './FormCard.vue'
import StepScreen from './board/StepScreen.vue'
import StepDocument from './board/StepDocument.vue'
import PermitHelp from './board/PermitHelp.vue'
import BriefCard from './BriefCard.vue'
import Icon from './Icon.vue'
import OntoCheckpoints from './ontology/OntoCheckpoints.vue'
import { api } from '../api.js'
import { call } from './board/boardApi.js'
import { checkResultOf, checkInitial, withChecked } from './ontology/formal.js'
import { useHandInCheck } from './ontology/handInCheck.js'

// the step's own input screen (server lib/stepUi — A2UI, made for this case and step): its renderer loads only when one is shown
const A2uiSurface = defineAsyncComponent(() => import('./a2ui/A2uiSurface.vue'))

// A work item (todolist row) to fill in and submit. Used in chat and in the instance view.
// Its fields and buttons are the step's screen (board/StepScreen.vue — change process-board-case-flow D8), the same part the work screen hands a
// step in through: the server's own screen at once, the one made for this case and step offered when it is ready. Handed in: read-only with what
// was handed in. A step with no screen at all (an agent's own) keeps the plain form.
const props = defineProps({ todoId: String, msgId: String, done: Boolean })
const emit = defineEmits(['submitted'])
const data = ref(null)
const busy = ref(false)
const err = ref('')
const sent = ref(props.done)
// a decision brief / hand-over prepared for this item (Agentic BPM, server lib/scenarios/purchase): shown above
// the form, and what it prepared fills the form (nothing typed again)
const brief = ref(null)
// the screen could not be drawn here: the form
const plain = ref(false)
const missing = ref('') // the item could not be read: why
const help = ref(null), docEl = ref(null)
// what was handed in through the screen (shown read-only)
const handed = ref(null)
// which way was chosen, when there was a choice (the step's record of the press — a2ui)
const pressed = ref('')
const chosen = computed(() => pressed.value || Object.values(data.value?.todo?.output || {}).map((v) => v?.a2ui).find((x) => x?.button && x.event !== 'submit')?.button || '')
const useUi = computed(() => !!data.value?.ui && !plain.value)
const mine = computed(() => data.value?.may?.decide?.ok !== false)
const readonlyValues = computed(() => handed.value || data.value?.uiValues || null)
// 체크포인트(완료 기준, step.checkpoints — 목록 하나, docs/process-interop/design.md §4.1): 낼 때 AI 가 내용이 기준을 채우는지 보고(handInCheck.js),
// 모자란 것은 까닭과 함께 알린다 — 고치거나 그대로 낸다. AI 가 답하지 못하면 모두 체크해야 낸다. 서버는 막지 않는다. 에이전트 초안이 채운 것(values.checkpointCheck.met — 옛 결과면
// doneCheck)은 처음부터 체크, 못 채운 것(unmet)은 위에 알린다. 제출 values 에 checkpointsChecked
const items = computed(() => data.value?.step?.checkpoints || [])
const check = computed(() => checkResultOf(data.value?.values))
const hic = useHandInCheck(items, async (body) => (await call(`/todos/${props.todoId}/check`, { method: 'POST', body })).check, () => data.value?.values)
const { checked, verdict, checking, blocked } = hic
const scr = ref(null)
let last = null // what was pressed, to hand in as it is
const listEl = ref(null)

let timer = 0, waitedFrom = 0, alive = true, first = true
async function load() {
  const [d, b] = await Promise.all([call(`/todos/${props.todoId}`), first ? api(`/purchase/briefs/${props.todoId}?open=1`).catch(() => null) : null])
  first = false
  if (b?.brief?.state === 'ready') { brief.value = b.brief; d.values = { ...(b.brief.prefill || {}), ...Object.fromEntries(Object.entries(d.values || {}).filter(([, v]) => v !== '' && v != null)) } }
  const was = data.value
  data.value = d
  // (the agent's judgement may arrive after the card was opened — while its draft was being made: what it met is ticked then, what the
  // person ticked meanwhile stays)
  const judged = (x) => { const r = checkResultOf(x?.values); return !!(r && (r.met?.length || r.unmet?.length)) }
  if (!was) hic.reset(checkInitial(d.step?.checkpoints || [], checkResultOf(d.values)))
  else if (!judged(was) && judged(d)) hic.add(checkInitial(d.step?.checkpoints || [], checkResultOf(d.values)))
  if (['DONE', 'SUBMITTED'].includes(d.todo.status)) sent.value = true
  // the screen is being made: look again shortly; past its wait, the form
  clearTimeout(timer)
  if (d.uiState === 'making' && !sent.value && alive) {
    waitedFrom ||= Date.now()
    if (Date.now() - waitedFrom < (d.uiWait || 60) * 1000) timer = setTimeout(() => load().catch(() => {}), 1500)
  }
  // (the step's document is being written: it opens here when it is there)
  if (d.doc?.state === 'drafting' && !sent.value && alive) timer = setTimeout(() => load().catch(() => {}), 4000)
}
onMounted(() => load().catch((e) => { missing.value = e.status === 403 ? '이 할 일을 볼 권한이 없어요.' : e.status === 404 ? '이 할 일은 더 이상 없어요.' : '할 일을 읽지 못했어요.' }))
onBeforeUnmount(() => { alive = false; clearTimeout(timer) })
function again() { plain.value = false; err.value = ''; load().catch((e) => { err.value = e.message }) }
function decided() { sent.value = true; emit('submitted') }
async function submit(values, a2ui = null, reason = '', way = null, asIs = false) {
  if (busy.value) return
  const typed = JSON.stringify(scr.value?.typed?.() || {})
  if (asIs && last?.typed !== typed) { err.value = '내용이 바뀌었어요 — 결정 단추를 다시 누르면 새 내용으로 확인해요.'; hic.stale(); return }
  busy.value = true
  err.value = ''
  last = { values, a2ui, reason, way, typed }
  try {
    const kept = await docEl.value?.flush()
    if (kept && !kept.ok) { err.value = kept.why; return }
    // (완료 기준은 앞으로 보낼 때만 — 거부 · 되돌리기는 모자라서 하는 결정이다)
    const look = items.value.length && !['reject', 'back'].includes(way?.kind)
    const ok = look ? await hic.pass({ values, a2ui }, { asIs, file: docEl.value?.file(), touched: !!scr.value?.touched?.() }) : { check: null }
    if (!ok) { nextTick(() => listEl.value?.$el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })); return }
    await call(`/todos/${props.todoId}/submit`, { method: 'POST', body: { values: withChecked(values, items.value, checked.value), messageId: props.msgId, ...(ok.check ? { check: ok.check } : {}), ...(a2ui ? { a2ui } : {}), ...(reason ? { decision: { reason } } : {}) } })
    if (a2ui && a2ui.action.surfaceId === data.value.ui?.createSurface?.surfaceId) handed.value = values
    if (way && data.value.ways?.length > 1) pressed.value = way.label
    sent.value = true
    emit('submitted')
  } catch (e) { err.value = '제출하지 못했어요. ' + e.message.slice(0, 160) } finally { busy.value = false }
}
</script>

<template>
  <p v-if="missing && !data" class="loading" data-test="todo-missing">{{ missing }}</p>
  <div v-else-if="!data" class="loading shimmer-text">불러오는 중</div>
  <template v-else-if="sent">
    <A2uiSurface v-if="useUi && readonlyValues" readonly :message="data.ui" :values="readonlyValues" :title="data.todo.activity_name" :subtitle="data.instName" class="todo blur-in">
      <div class="sent-note"><Icon name="check" :size="15" /> 제출됨<span v-if="chosen" data-no-i18n>· {{ chosen }}</span></div>
    </A2uiSurface>
    <div v-else class="sent blur-in"><Icon name="check" :size="16" /> {{ data.todo.activity_name }} 제출됨<span v-if="chosen" data-no-i18n>· {{ chosen }}</span></div>
  </template>
  <div v-else class="todo">
    <StepOutputs :todo-id="data.todo.id" class="outs-top" />
    <BriefCard v-if="brief" :brief="brief" compact class="brief-top" @decided="decided" />
    <OntoCheckpoints ref="listEl" :model-value="checked" :items="items" :check="check" :blocked="blocked" :verdict="verdict" :checking="checking" :busy="busy" @update:model-value="hic.tick" @as-is="submit(last.values, last.a2ui, last.reason, last.way, true)" />
    <StepDocument v-if="data.doc" ref="docEl" :doc="data.doc" :todo-id="data.todo.id" :may="data.may?.document" class="outs-top" @changed="load()" @help="(a) => help?.open(a)" />
    <template v-if="data.uiPlain && !plain">
      <StepScreen ref="scr" :screen="data" :form="data.form" :doc-key="data.doc?.key || ''" :values="data.values" :busy="busy" :view-only="!mine" :off="mine && data.doc?.state === 'drafting' ? '에이전트가 초안을 다 쓰면 결정할 수 있어요.' : ''" card :title="data.todo.activity_name" :subtitle="data.instName"
        @submit="(e) => submit(e.values, e.a2ui, e.reason, e.way)" @help="(a) => help?.open(a)" @failed="plain = true" />
      <p v-if="!mine && data.may?.decide?.why" class="hint" data-no-i18n data-test="todo-not-mine">{{ data.may.decide.why }}</p>
      <PermitHelp v-if="!mine || data.locked?.length" ref="help" :may="data.may || {}" class="help" />
    </template>
    <!-- the ways out could not be read, or the screen they are on could not be drawn: a plain 「제출」 would let the engine choose one by itself -->
    <div v-else-if="data.waysFailed || ((data.ways || []).length > 1 && !data.wayField)" class="plain glass" data-test="todo-ways-failed">
      <b class="serif">{{ data.todo.activity_name }}</b>
      <p><span>{{ data.waysFailed ? '갈래를 읽지 못했어요' : '화면을 그리지 못했어요' }}</span><br><span>어디로 갈 수 있는지 읽어야 이 단계를 낼 수 있어요.</span></p>
      <button class="dark-btn" @click="again">다시 읽기</button>
    </div>
    <FormCard v-else-if="data.form?.fields?.length" :title="data.todo.activity_name" :subtitle="data.instName" :fields="data.form.fields" :values="data.values" :busy="busy" @submit="submit" />
    <div v-else class="plain glass">
      <b class="serif">{{ data.todo.activity_name }}</b>
      <p>{{ data.todo.description || '확인 후 완료로 표시하세요.' }}</p>
      <button class="dark-btn" :disabled="busy" @click="submit({})">완료</button>
    </div>
    <p v-if="err" class="err" data-test="todo-error">{{ err }}</p>
  </div>
</template>

<style scoped>
.todo { width: 424px; max-width: 100%; }
.loading { font-size: 14px; padding: 6px; }
.outs-top, .help { margin-bottom: 10px; }
.brief-top { margin-bottom: 10px; }
.sent { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 9999px; background: var(--bubble-user-bg); font-size: 14px; }
.sent-note { display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; height: 30px; padding: 0 12px; border-radius: 9999px; background: var(--bubble-user-bg); font-size: 13px; }
.plain { width: 424px; max-width: 100%; border-radius: 24px; padding: 18px; display: flex; flex-direction: column; gap: 8px; }
.plain b { font-size: 20px; font-weight: 400; }
.plain p { margin: 0 0 6px; color: var(--text-secondary); font-size: 14px; }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
.hint { margin: 8px 6px; font-size: 13px; color: var(--text-secondary); }
.err { color: var(--color-error); font-size: 13px; margin: 8px 6px 0; }
</style>

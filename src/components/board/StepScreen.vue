<script setup>
// 단계의 화면 하나 — 적을 칸과 결정 단추 (change process-board-case-flow, design.md D8 · D9 · D12). The work screen (WorkPanel) and the chat's card
// (TodoCard) hand a step in through this same part: the same buttons, the same checks, the same record of what was pressed.
//   - The server's own screen (screen.uiPlain) is there at once. The one the model made for this step is offered when it is ready —
//     「이 단계에 맞춘 화면이 준비됐어요 — 바꾸기」 — never swapped in under the person's hands; what they typed goes with them by key, and what has
//     no place there stays on the screen it was typed on.
//   - A step with a form of its own (screen.uiMode 'form'): the form's fields are drawn above, the screen is its words and its buttons.
//   - The buttons are the ways the server read from the definition. Where each goes is said only when that is certain (screen.waysSure); else that
//     the engine decides from the values, with the conditions it will read. A rejection asks why first.
//   - screen.locked: the buttons this person may not press — off, and pressing one says why (emit 'help' → PermitHelp).
import { ref, shallowRef, computed, watch, nextTick, defineAsyncComponent } from 'vue'
import FormCard from '../FormCard.vue'
import { touchedOf } from '../ontology/handInCheck.js'
// (the renderer loads only when a screen is shown)
const A2uiSurface = defineAsyncComponent(() => import('../a2ui/A2uiSurface.vue'))

const props = defineProps({
  screen: { type: Object, required: true },
  form: { type: Object, default: null },
  values: { type: Object, default: () => ({}) },
  busy: Boolean,
  // nothing is handed in now (the agent is on it): the reason in a line
  off: { type: String, default: '' },
  viewOnly: Boolean,
  // the chat's card: its title, and 「제출」 on a step with one way on
  card: Boolean, title: String, subtitle: String,
  // the step's file: drawn by its own part (StepDocument), not once more among the form's fields
  docKey: { type: String, default: '' },
})
const emit = defineEmits(['submit', 'help', 'failed'])
const formRef = ref(null), surf = ref(null)
const ways = computed(() => props.screen.ways || [])
const wayOf = (e) => ways.value.find((w) => w.event === e) || null
// the form's fields without the choice — the choice is the buttons (screen.wayField) — nor the reason a way asks for (its own box below) or the file
const asksWhy = computed(() => (props.form?.fields || []).some((f) => f.key === 'decision') && props.screen.wayField === 'decision')
// (fields picked from the company's tables — screen.refs, server stepUi/refs.js: drawn here, above the screen, whoever made it)
const refs = computed(() => props.screen.refs || [])
const own = (f) => f.key !== props.screen.wayField && !(asksWhy.value && f.key === 'decision_reason') && f.key !== props.docKey
const fields = computed(() => (props.screen.uiMode === 'form' ? (props.form?.fields || []).filter(own).map((f) => refs.value.find((r) => r.key === f.key) || f) : refs.value))
const lone = computed(() => ways.value.length === 1 && ways.value[0].value === undefined)

// ---------- which screen, and what is typed on it ----------
const which = ref(props.screen.ui ? 'made' : 'plain')
const message = shallowRef(null)
const failed = ref(false)
const ver = ref(0)
const formValues = ref({ ...props.values })
const kept = {} // the values left on the screen not shown: 'plain' | 'made' → {key: value}
const source = (k) => (k === 'made' ? props.screen.ui : props.screen.uiPlain)
const empty = (v) => v == null || v === '' || v === false || (Array.isArray(v) && !v.length)
const has = (o) => Object.values(o || {}).some((v) => !empty(v))
const current = () => surf.value?.current?.() || {}
function show(k, values = {}) {
  const src = source(k)
  if (!src) return
  const m = JSON.parse(JSON.stringify(src)), cs = m.createSurface
  const form = { ...(cs.dataModel?.form || {}) }
  for (const key of Object.keys(form)) if (key in values && !empty(values[key])) form[key] = values[key]
  cs.dataModel = { form }
  if (props.card && lone.value && k === 'plain') { const t = cs.components.find((c) => c.component === 'Text' && c.id === cs.components.find((b) => b.component === 'Button')?.child); if (t) t.text = '제출' }
  which.value = k
  message.value = m
}
const sig = (k) => JSON.stringify(source(k)?.createSurface?.components || null)
show(which.value, {})
// (the same screen read again — every few seconds — is left alone; one whose fields or ways changed is drawn again, the typed values with it)
watch(() => sig(which.value), (now, was) => { if (now !== was) { const v = current(); if (!source(which.value)) which.value = 'plain'; show(which.value, v) } })
const offer = computed(() => which.value === 'plain' && !!props.screen.ui && !failed.value && !props.viewOnly)
// what is typed that the other screen has no field for
const stays = ref(false)
watch(offer, (on) => { if (on) stays.value = leftover('made') }, { immediate: true })
function leftover(k) { const to = source(k)?.createSurface?.dataModel?.form || {}; return Object.entries(current()).some(([key, v]) => !empty(v) && !(key in to)) }
function swap(k) {
  const v = current()
  kept[which.value] = v
  show(k, { ...(kept[k] || {}), ...v })
}
// values from elsewhere (the agent wrote the draft again, the conversation's model filled it): over what is typed
function fill(values) {
  const v = values || {}
  filled = { ...filled, ...v } // (what the person typed before it came stays their own change: the agent's draft did not look at it)
  if (fields.value.length) { formValues.value = { ...formValues.value, ...(formRef.value?.model || {}), ...v }; ver.value++ }
  if (message.value) show(which.value, { ...current(), ...v })
}
// what the screens were filled with, each field of either — the person's own changes are told from it (touched, handInCheck.js)
let filled = { ...props.values }
const given = () => ({ ...(source('plain')?.createSurface?.dataModel?.form || {}), ...(source('made')?.createSurface?.dataModel?.form || {}) })
filled = { ...filled, ...given() }
const touched = () => touchedOf(typed(), { ...given(), ...filled })
const typed = () => ({ ...formValues.value, ...(formRef.value?.model || {}), ...current() })
function broken() { if (which.value === 'made') { failed.value = true; show('plain', kept.plain || {}) } else emit('failed') }

// ---------- handing in ----------
const rejecting = shallowRef(null) // {values, a2ui, way}
const why = ref('')
const box = ref(null)
let from = null
function press({ values, a2ui }) {
  const way = wayOf(a2ui.action.name)
  const all = { ...(fields.value.length ? { ...(formRef.value?.model || {}) } : {}), ...values }
  if (!way?.needsReason) return emit('submit', { values: all, a2ui, way })
  from = document.activeElement
  rejecting.value = { values: all, a2ui, way }
  nextTick(() => { box.value?.querySelector('textarea')?.focus({ preventScroll: true }); box.value?.scrollIntoView({ block: 'center', behavior: 'smooth' }) })
}
function reject() { const r = rejecting.value; if (r && why.value.trim() && !props.busy) emit('submit', { ...r, reason: why.value.trim() }) }
function stop() { rejecting.value = null; nextTick(() => from?.isConnected && from.focus()) }
// the chat card of a step with its own form and one way on: the form's own 「제출」 is that one button
function submitForm(values) {
  const cs = props.screen.uiPlain?.createSurface, b = cs?.components.find((c) => c.component === 'Button')
  emit('submit', { values, way: ways.value[0], a2ui: b ? { version: '1.0', action: { name: b.action.event.name, surfaceId: cs.surfaceId, sourceComponentId: b.id, timestamp: new Date().toISOString(), context: {} } } : null })
}
const ownForm = computed(() => props.card && props.screen.uiMode === 'form' && lone.value && !props.screen.locked?.length)
const lockedWhy = (w) => props.screen.locked?.find((l) => l.action === `way:${w.event}`)?.why || ''
defineExpose({ typed, touched, fill, reject: stop, surfaceId: () => message.value?.createSurface?.surfaceId || '' })
</script>

<template>
  <div class="ss" :class="{ wide: !card }" data-testid="step-screen" :data-screen="which">
    <FormCard v-if="ownForm" :title="title" :subtitle="subtitle" :fields="fields" :values="formValues" :busy="busy" @submit="submitForm" />
    <template v-else>
      <p v-if="offer" class="offer" role="status" data-testid="step-screen-offer">
        <span>이 단계에 맞춘 화면이 준비됐어요<template v-if="stays"> · 옮겨 갈 칸이 없는 글은 기본 화면에 남아요</template></span>
        <button type="button" class="lk press" data-testid="step-screen-swap" @click="swap('made')">바꾸기</button>
      </p>
      <p v-else-if="which === 'plain' && screen.uiState === 'making' && !viewOnly" class="hint" data-testid="step-screen-making">이 단계에 맞춘 화면을 만들고 있어요 — 기다리지 않고 지금 화면으로 내도 돼요.</p>
      <FormCard v-if="fields.length" :key="ver" ref="formRef" bare :title="card ? title : ''" :subtitle="card ? subtitle : ''" :fields="fields" :values="formValues" :busy="busy" :readonly="viewOnly" />
      <A2uiSurface v-if="message" ref="surf" :message="message" :busy="busy || !!off" :locked="screen.locked || []" :view-only="viewOnly" :title="card && !fields.length ? title : ''" :subtitle="card && !fields.length ? subtitle : ''"
        @submit="press" @failed="broken" @locked="(l) => emit('help', l.action)" />
      <p v-if="off" class="hint" data-testid="step-screen-off">{{ off }}</p>
      <div v-if="rejecting" ref="box" class="box" data-testid="work-reject-box" @keydown.esc.stop.prevent="stop">
        <p class="lead"><b>{{ `「${rejecting.way.label}」 까닭을 적어 주세요.` }}</b> 까닭은 이 단계의 산출물에 남고, 건은 여기서 끝나요.</p>
        <textarea v-model="why" rows="2" maxlength="1000" aria-label="거부하는 까닭" placeholder="거부하는 까닭" @keydown.enter="(e) => (e.metaKey || e.ctrlKey) && (e.preventDefault(), reject())" />
        <div class="foot">
          <button type="button" class="b press" @click="stop">취소</button>
          <button type="button" class="b red press" :disabled="busy || !why.trim()" data-testid="work-reject-ok" @click="reject">{{ busy ? '내는 중…' : '까닭과 함께 내기' }}</button>
        </div>
      </div>
      <!-- where each button goes: only what is certain -->
      <ul v-if="ways.length > 1 && screen.waysSure && ways.every((x) => x.toName !== undefined)" class="to" aria-label="단추마다 가는 곳" data-testid="step-ways">
        <li v-for="x in ways" :key="x.event" :data-way="x.kind" :data-to="x.toName || '__end__'">
          <b data-no-i18n>{{ x.label }}</b> <span v-if="x.toName">{{ `→ 「${x.toName}」 단계로` }}</span><span v-else>→ 건을 끝내요</span><small v-if="x.cond" data-no-i18n> · {{ x.cond }}</small>
          <small v-if="lockedWhy(x)" class="lock" data-no-i18n>{{ lockedWhy(x) }}</small>
        </li>
      </ul>
      <div v-else-if="screen.waysAfter?.length" class="to" data-testid="step-ways-engine">
        <p>다음 단계는 낸 값으로 엔진이 정해요.</p>
        <ul><li v-for="(x, i) in screen.waysAfter" :key="i"><span data-no-i18n>{{ x.cond || '그 밖에는' }}</span> <span v-if="x.to">{{ `→ 「${x.to}」 단계로` }}</span><span v-else-if="x.to === null">→ 건을 끝내요</span></li></ul>
      </div>
      <button v-if="which === 'made'" type="button" class="lk back press" data-testid="step-screen-plain" @click="swap('plain')">기본 화면으로 보기</button>
    </template>
  </div>
</template>

<style scoped>
.ss { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.ss.wide > :deep(.a2) { max-width: none; }
.offer { margin: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 9px 10px 9px 14px; border-radius: 16px; background: color-mix(in srgb, var(--color-info, #2a78d6) 12%, transparent); font-size: 13.5px; }
.lk { font-size: 13.5px; font-weight: 600; color: var(--text-primary); text-decoration: underline; text-underline-offset: 3px; padding: 4px 6px; border-radius: 10px; }
.lk.back { align-self: flex-start; font-weight: 400; font-size: 12.5px; color: var(--text-secondary); }
.hint { margin: 0 6px; font-size: 13px; color: var(--text-secondary); }
.to { list-style: none; margin: 0 6px; padding: 0; font-size: 13px; line-height: 1.6; color: var(--text-secondary); }
.to ul { list-style: none; margin: 0; padding: 0; }
.to p { margin: 0; }
.to b { font-weight: 600; color: var(--text-primary); }
.lock { display: block; padding-left: 14px; color: var(--text-primary); }
.box { border-radius: 20px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; background: var(--bubble-agent-bg); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--color-error, #e5484d) 50%, transparent); }
.box .lead { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); }
.box .lead b { color: var(--text-primary); }
.box textarea { width: 100%; box-sizing: border-box; resize: vertical; min-height: 60px; border-radius: 14px; border: 0; padding: 10px 12px; font: inherit; font-size: 14.5px; background: var(--field-bg); color: var(--text-primary); }
.foot { display: flex; justify-content: flex-end; gap: 8px; }
.b { height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); white-space: nowrap; }
.b.red { background: var(--color-error, #e5484d); color: #fff; }
.b:disabled { opacity: .5; }
</style>

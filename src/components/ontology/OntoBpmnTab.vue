<script setup>
// 지도 화면의 「BPMN」 탭(녹화 rec-1815 「스냅샷이 아니라 BPMN 보기 · 상단에 탭 · 같은 뷰인데 뷰만 달라지는 거」): 같은 지도를 BPMN 으로, 카드
// 전체 너비. GET /ontology/processes/:proc/bpmn?entry&at(저장 없음 — contractOf + createBpmnXml) → 레인마다 머리 배지(사람 / 에이전트 순서 ·
// 폴더 n, 맡을 사람이 없으면 경고색). 레인을 누르면 레인 시트, 단계를 누르면 지도와 같은 단계 패널(emit pick). 시뮬레이션 패널이 넘긴 칠하기
// (markers)를 그대로 그린다. 「시뮬레이션」 단추 → emit sim.
// emits pick({kind:'lane', role} | {kind:'task', key}) · loaded({lanes, tasks}) · sim
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import BpmnView from '../BpmnView.vue'
import Icon from '../Icon.vue'
import { api } from '../../api.js'
import { laneBadge, laneForElement, laneElementIds, taskForElement, elementForTask } from './formal.js'

const props = defineProps({
  proc: { type: Object, required: true },
  at: { type: String, default: '' },
  admin: Boolean,
  call: { type: Function, default: null },
  picked: { type: Object, default: null }, // {kind: 'lane' | 'task', id}
  simMarkers: { type: Object, default: null }, // {elementId: state}
  version: { type: Number, default: 0 }, // a lane saved elsewhere: draw again
  simOn: Boolean,
})
const emit = defineEmits(['pick', 'loaded', 'sim'])
const call = (...a) => (props.call || api)(...a)

const entry = ref(props.proc.entries?.[0] || '')
watch(() => props.proc.key, () => { entry.value = props.proc.entries?.[0] || '' })
const v = ref(null) // {xml, lanes, tasks}
const err = ref('')
const busy = ref(false)
const elements = ref([])
let seq = 0
async function load() {
  const my = ++seq
  busy.value = true; err.value = ''
  try {
    const qs = new URLSearchParams()
    if (entry.value) qs.set('entry', entry.value)
    if (props.at) qs.set('at', `${props.at}T12:00:00Z`)
    const r = await call(`/ontology/processes/${encodeURIComponent(props.proc.key)}/bpmn${qs.toString() ? `?${qs}` : ''}`)
    if (my !== seq) return
    v.value = r
    emit('loaded', { lanes: r.lanes || [], tasks: r.tasks || [] })
  } catch (e) {
    if (my !== seq) return
    v.value = null
    err.value = e.status === 404 ? 'BPMN 보기를 아직 그릴 수 없어요 — 서버가 이 기능을 아직 몰라요.' : e.message
  } finally { if (my === seq) busy.value = false }
}
watch(() => [props.proc.key, props.at, entry.value, props.version], load, { immediate: true })

const lanes = computed(() => v.value?.lanes || [])
const laneIds = computed(() => laneElementIds(lanes.value, elements.value))
const badges = computed(() => {
  const out = {}
  for (const l of lanes.value) {
    const id = laneIds.value.get(l.role)
    if (!id) continue
    const b = laneBadge(l)
    out[id] = {
      warn: b.warn, title: `${l.label || l.role} — 눌러서 레인 설정`,
      chips: [{ text: b.who, kind: 'who' }, b.mode && { text: b.mode, kind: 'mode' }, b.agents && { text: b.agents, kind: 'agents' }, b.folders && { text: `폴더 ${b.folders}`, kind: 'folders' }].filter(Boolean),
    }
  }
  return out
})
const markers = computed(() => {
  const out = { ...(props.simMarkers || {}) }
  for (const l of lanes.value) if (laneBadge(l).warn && laneIds.value.get(l.role)) out[laneIds.value.get(l.role)] = 'warn'
  const p = props.picked
  if (p?.kind === 'lane' && laneIds.value.get(p.id)) out[laneIds.value.get(p.id)] = 'picked'
  if (p?.kind === 'task') { const id = elementForTask(v.value?.tasks || [], p.id); if (id && !out[id]) out[id] = 'picked' }
  return out
})
const attrs = computed(() => {
  const out = {}
  for (const t of v.value?.tasks || []) out[t.elementId] = { 'data-testid': 'bpmn-task', 'data-task': t.key }
  for (const [role, id] of laneIds.value) out[id] = { 'data-testid': 'bpmn-lane', 'data-role': role }
  return out
})
function onPick(x) {
  if (x.kind === 'lane') { const l = laneForElement(lanes.value, x); if (l) emit('pick', { kind: 'lane', role: l.role }) }
  else if (x.kind === 'task') { const key = taskForElement(v.value?.tasks || [], x.id) || x.name; if (key) emit('pick', { kind: 'task', key }) }
}
const warnN = computed(() => lanes.value.filter((l) => laneBadge(l).warn).length)

// the diagram fills the tab: its height follows the box
const box = ref(null)
const h = ref(420)
let ro
onMounted(() => {
  ro = new ResizeObserver(() => { const r = box.value?.getBoundingClientRect(); if (r?.height) h.value = Math.max(260, Math.round(r.height)) })
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div class="bt" data-testid="onto-bpmn-tab" :data-proc="proc.key">
    <div class="tb">
      <label class="ent">
        <span>시작 일</span>
        <select v-model="entry" aria-label="시작 일" data-testid="onto-bpmn-entry">
          <option v-for="t in proc.tasks || []" :key="t" :value="t">{{ t }}</option>
        </select>
      </label>
      <small v-if="v" class="cnt">레인 {{ lanes.length }} · 단계 {{ (v.tasks || []).length }}</small>
      <small v-if="warnN" class="wn" data-testid="onto-bpmn-warn"><i class="dot" />맡을 사람 없는 레인 {{ warnN }}</small>
      <span class="sp" />
      <small class="hint">레인을 누르면 에이전트 · 템플릿 폴더, 단계를 누르면 그 단계의 설정</small>
      <button class="sim press" :class="{ on: simOn }" data-testid="onto-bpmn-sim" @click="emit('sim')"><Icon name="plan" :size="14" /> 시뮬레이션</button>
    </div>
    <div ref="box" class="dg">
      <p v-if="err" class="none err" data-testid="onto-bpmn-error">{{ err }}</p>
      <p v-else-if="busy && !v" class="none pulse">그리는 중…</p>
      <BpmnView v-if="v?.xml" :xml="v.xml" :height="h" fill pickable :badges="badges" :markers="markers" :attrs="attrs" empty-text="이 프로세스는 아직 BPMN 으로 그릴 단계가 없어요."
        @pick="onPick" @ready="(els) => (elements = els || [])" />
    </div>
  </div>
</template>

<style scoped>
.bt { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; padding: 0 12px 12px; }
.tb { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; padding: 2px 4px 0; }
.ent { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); }
.ent select { height: 30px; max-width: 220px; padding: 0 8px; border-radius: 9999px; border: 0; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13px; }
.cnt { font-size: 12px; color: var(--text-tertiary); font-variant-numeric: tabular-nums; }
.wn { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-primary); padding: 3px 10px; border-radius: 9999px; background: color-mix(in srgb, #e8590c 16%, transparent); }
.wn .dot { width: 8px; height: 8px; border-radius: 4px; background: #e8590c; }
.sp { flex: 1; }
.hint { font-size: 12px; color: var(--text-tertiary); }
.sim { height: 30px; padding: 0 13px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; background: var(--field-bg); color: var(--text-primary); }
.sim.on { background: var(--ink); color: var(--ink-inverse); }
.dg { position: relative; flex: 1; min-height: 260px; }
.dg :deep(.bpmn) { border-radius: 16px; }
.none { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 20px; text-align: center; color: var(--text-secondary); font-size: 14px; }
.none.err { color: var(--color-error); }
@media (max-width: 760px) {
  .bt { padding: 0 8px 8px; }
  .hint { display: none; }
}
</style>

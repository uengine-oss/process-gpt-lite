<script setup>
// 지도 화면의 「BPMN」 탭(녹화 rec-1815 「스냅샷이 아니라 BPMN 보기 · 상단에 탭 · 같은 뷰인데 뷰만 달라지는 거」): 같은 지도를 BPMN 으로, 카드
// 전체 너비. GET /ontology/processes/:proc/bpmn?entry&at(저장 없음 — contractOf + createBpmnXml) → 레인마다 머리 배지(사람 / 에이전트 순서 ·
// 폴더 n, 맡을 사람이 없으면 경고색). 레인을 누르면 레인 시트, 단계를 누르면 지도와 같은 단계 패널(emit pick). 시뮬레이션 패널이 넘긴 칠하기
// (markers)를 그대로 그린다. 「시뮬레이션」 단추 → emit sim.
// 휴대폰(좁은 화면): 가로로 긴 그림은 너비에 맞추면 글이 읽히지 않아 그림은 위에 낮게(크게 보기로 펼침) 두고, 그 아래에 레인 목록 — 레인마다
// 같은 배지와 그 레인의 단계(누르면 레인 시트 · 단계 패널).
// 가로로 돌린 휴대폰(폭은 휴대폰 배치보다 넓고 높이는 400 남짓 — viewport.js shortWindow, 손가락 화면 coarse)도 휴대폰과 같이(compact): 넓은 배치의 그림은 읽히는
// 크기에서 앞부분만 보이고 나머지는 마우스로 끌어야 했는데, 손가락으로는 끌리지 않고 지도 칸 아래로 잘려 아래 레인 · 오른쪽 단계의 설정에
// 닿을 수 없었다(2026-12-03 「가로 모드에서 bpmn 설정시에는 여전히 스크롤 안됨」). 그림 전체를 낮게 맞추고 그 아래 레인 목록이 탭 안에서 스크롤된다.
// 병목 보기(flow — OntoFlowPanel 의 flowHeat, 패널이 열려 있는 동안): 지도와 같은 칠 · 꼬리표(「병목 · 할 일 8」 + 「보통 2시간」) · 흔한 길(시퀀스
// 흐름 굵게, 나머지 흐리게) · 범례를 BPMN 위에(flowBpmn.js flowOnBpmn — 일 → 요소 id, 길 → 흐름의 양 끝). 시뮬레이션이 칠하는 동안(simMarkers)은
// 시뮬레이션만, 끝나면 돌아온다. 휴대폰은 단계 단추마다 같은 색 · 짧은 꼬리표.
// 열(할 일이 쌓인 정도)은 개선 화면의 열지도처럼 등고선 같은 동심 색 띠(lib/heatGlow.js — 2026-12-04 「기존의 히트맵은 등고선 같은 색상
// 스타일이었는데.. 그게 좀더 멋있었어..」): 그림은 단계 아래 층에(BpmnView heat), 휴대폰은 단계 단추의 바탕에.
// emits pick({kind:'lane', role} | {kind:'task', key}) · loaded({lanes, tasks}) · sim
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import BpmnView from '../BpmnView.vue'
import Icon from '../Icon.vue'
import OntoFlowLegend from './OntoFlowLegend.vue'
import { api } from '../../api.js'
import { narrow, shortWindow, coarse, keyboardUp } from '../../viewport.js'
import { agentLabel, laneBadge, laneForElement, laneElementIds, taskForElement, elementForTask } from './formal.js'
import { flowOnBpmn, stepChip } from './flowBpmn.js'
import { heatGradient, heatLevel } from '../../lib/heatGlow.js'

const props = defineProps({
  proc: { type: Object, required: true },
  at: { type: String, default: '' },
  admin: Boolean,
  call: { type: Function, default: null },
  picked: { type: Object, default: null }, // {kind: 'lane' | 'task', id}
  simMarkers: { type: Object, default: null }, // {elementId: state}
  version: { type: Number, default: 0 }, // a lane saved elsewhere: draw again
  simOn: Boolean,
  flow: { type: Object, default: null }, // 병목 보기 (flowBpmn.js flowHeat) — null when its panel is closed
  full: Boolean, // the map's 전체 화면 is on (the same one as the 지도 tab's — this tab only shows its button)
})
const emit = defineEmits(['pick', 'loaded', 'sim', 'full'])
// the phone's layout — a low diagram fitted whole, the lane list under it: a phone, and a phone turned sideways (a short window on a touch
// screen; a short desktop window with a mouse — DevTools docked, a small laptop zoomed in — keeps the desktop layout: readable labels, the
// lanes' badges, the wheel on the diagram). One value the template and the styles both follow (the .compact · .low classes — a media query
// beside it disagreed at a fractional width). Kept while the on-screen keyboard is up: an Android tablet's app window drops under 560 while
// one types in a lane sheet, and the tab must not change under the finger (review of M-1201-09)
const phoneLike = () => narrow.value || (shortWindow.value && coarse.value)
const compact = ref(phoneLike())
watch(phoneLike, (v) => { if (!keyboardUp.value) compact.value = v })
watch(keyboardUp, (k) => { if (!k) compact.value = phoneLike() })
// turned sideways: the phone's layout in a wide, low window (the diagram as tall as the window allows, not the phone's 240)
const low = computed(() => compact.value && !narrow.value)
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
// 병목 보기 on the BPMN — not while a simulation walk paints it, and only this process's count (a count for the process before — the new
// diagram may arrive first — would land on its steps of the same name)
const flowOn = computed(() => !!props.flow && props.flow.proc === props.proc.key && !props.simMarkers && !!v.value && (!v.value.proc?.key || v.value.proc.key === props.proc.key))
const flowPaint = computed(() => (flowOn.value ? flowOnBpmn(props.flow, { tasks: v.value?.tasks || [], elements: elements.value }) : null))
const badges = computed(() => {
  const out = {}
  if (compact.value) return out
  for (const [id, b] of Object.entries(flowPaint.value?.badges || {})) out[id] = b
  for (const l of lanes.value) {
    const id = laneIds.value.get(l.role)
    if (!id) continue
    const b = laneBadge(l)
    out[id] = {
      warn: b.warn, title: `${l.label || l.role} — 눌러서 레인 설정`,
      chips: [{ text: b.who, kind: 'who' }, b.note && { text: b.note, kind: 'who' }, b.mode && { text: b.mode, kind: 'mode' }, b.agents && { text: b.agents, kind: 'agents' }, b.folders && { text: `키트 ${b.folders}`, kind: 'folders' }].filter(Boolean),
      // zoomed far out: who, and the first agent (+ how many after it)
      compact: [{ text: b.who, kind: 'who' }, (l.agents || []).length && { text: `${agentLabel(l.agents[0])}${l.agents.length > 1 ? ` +${l.agents.length - 1}` : ''}`, kind: 'agents' }].filter(Boolean),
    }
  }
  return out
})
const markers = computed(() => {
  const out = { ...(props.simMarkers || flowPaint.value?.markers || {}) }
  for (const l of lanes.value) if (laneBadge(l).warn && laneIds.value.get(l.role)) out[laneIds.value.get(l.role)] = 'warn'
  const p = props.picked
  if (p?.kind === 'lane' && laneIds.value.get(p.id)) out[laneIds.value.get(p.id)] = 'picked'
  // (a simulation's colour wins over the pick; a 병목 보기 colour keeps it, with the pick's glow)
  if (p?.kind === 'task') { const id = elementForTask(v.value?.tasks || [], p.id); if (id && !props.simMarkers?.[id]) out[id] = out[id] ? [out[id], 'picked'] : 'picked' }
  return out
})
const attrs = computed(() => {
  const out = {}
  // (a hover title only where 병목 보기 paints — BpmnView takes away the ones it put when they are no longer given)
  const titles = flowPaint.value?.titles || {}
  for (const t of v.value?.tasks || []) out[t.elementId] = { 'data-testid': 'bpmn-task', 'data-task': t.key, ...(titles[t.elementId] ? { title: titles[t.elementId] } : {}) }
  for (const [role, id] of laneIds.value) out[id] = { 'data-testid': 'bpmn-lane', 'data-role': role }
  // the flows by their ends (the usual way's are drawn bold)
  for (const e of elements.value) if (e.source && e.target) out[e.id] = { 'data-testid': 'bpmn-flow', 'data-source': e.source, 'data-target': e.target }
  return out
})
// 휴대폰의 단계 단추: 지도와 같은 칠 · 짧은 꼬리표
const chipOf = (k) => (flowOn.value ? stepChip(props.flow, k) : null)
// its heat: the improve page's contour-like bands as the button's ground (a simulation's colour wins — flowOn is off while it paints)
const glowStyle = (k) => { const g = chipOf(k)?.glow; return g ? { backgroundImage: heatGradient(g.v, g.tone) } : null }
const glowLevel = (k) => { const g = chipOf(k)?.glow; return g ? (g.tone === 'out' ? 'out' : heatLevel(g.v)) : null }
function onPick(x) {
  if (x.kind === 'lane') { const l = laneForElement(lanes.value, x); if (l) emit('pick', { kind: 'lane', role: l.role }) }
  else if (x.kind === 'task') { const key = taskForElement(v.value?.tasks || [], x.id) || x.name; if (key) emit('pick', { kind: 'task', key }) }
}
const warnN = computed(() => lanes.value.filter((l) => laneBadge(l).warn).length)
// 휴대폰의 레인 목록: 레인마다 그 레인에 놓인 단계(BPMN 의 레인 요소가 품은 단계)
const bv = ref(null)
const laneSteps = computed(() => {
  const byEl = new Map((v.value?.tasks || []).map((t) => [t.elementId, t.key]))
  const out = new Map()
  for (const l of lanes.value) out.set(l.role, [])
  for (const e of elements.value) if (e.lane && byEl.has(e.id)) { const l = laneForElement(lanes.value, { id: e.lane, name: e.laneName }); if (l) out.get(l.role)?.push(byEl.get(e.id)) }
  return out
})

// the diagram fills the tab: its height follows the box
const box = ref(null)
const h = ref(420)
let ro
onMounted(() => {
  let w = 0, t = 0
  ro = new ResizeObserver(() => {
    const r = box.value?.getBoundingClientRect()
    if (!r?.height) return
    // (turned sideways the low diagram is as tall as its box — CSS)
    h.value = compact.value && !low.value && !props.full ? 240 : Math.max(compact.value ? (low.value ? 140 : 240) : 260, Math.round(r.height))
    // a panel opened or closed beside it: fit the drawing to the new width
    if (w && Math.abs(r.width - w) > 8) { clearTimeout(t); t = setTimeout(() => bv.value?.fit(), 380) }
    w = r.width
  })
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div class="bt" :class="{ full, compact, low }" data-testid="onto-bpmn-tab" :data-proc="proc.key">
    <div class="tb">
      <label class="ent">
        <span>시작 일</span>
        <select v-model="entry" aria-label="시작 일" data-testid="onto-bpmn-entry">
          <option v-for="t in proc.tasks || []" :key="t" :value="t">{{ t }}</option>
        </select>
      </label>
      <small v-if="v" class="cnt">레인 {{ lanes.length }} · 단계 {{ (v.tasks || []).length }}</small>
      <small v-if="v?.processFolders" class="cnt" title="모든 레인이 함께 보는 업무 키트">프로세스 전체 키트 {{ v.processFolders }}</small>
      <small v-if="warnN" class="wn" data-testid="onto-bpmn-warn"><i class="dot" />살펴볼 레인 {{ warnN }}</small>
      <span class="sp" />
      <small class="hint">레인을 누르면 에이전트 · 업무 키트, 단계를 누르면 그 단계의 설정</small>
      <button class="sim press" :class="{ on: simOn }" data-testid="onto-bpmn-sim" @click="emit('sim')"><Icon name="plan" :size="14" /> 시뮬레이션</button>
      <!-- 지도 탭과 같은 전체 화면(이 그림만의 「크게 보기」는 작아서 뺐다) -->
      <button class="sim fsb press" :class="{ on: full }" :title="full ? '전체 화면 나가기 (Esc)' : 'BPMN 을 화면 가득 (F)'" data-testid="onto-bpmn-fullscreen" @click="emit('full')"><Icon :name="full ? 'shrink' : 'expand'" :size="14" /> {{ full ? '나가기' : '전체 화면' }}</button>
    </div>
    <!-- 병목 보기의 범례(지도와 같은 것): 그림 위 한 줄 — 그림의 단추 · 단계를 가리지 않게 -->
    <OntoFlowLegend v-if="flowPaint && !compact" class="fleg" time />
    <div ref="box" class="dg">
      <p v-if="err" class="none err" data-testid="onto-bpmn-error">{{ err }}</p>
      <p v-else-if="busy && !v" class="none pulse">그리는 중…</p>
      <!-- (넓은 화면: 단계 이름이 읽히는 크기 아래로는 줄이지 않는다 — 긴 흐름은 앞에서부터, 나머지는 끌어서) -->
      <BpmnView v-if="v?.xml" ref="bv" :xml="v.xml" :height="h" fill pickable no-big :full="full" :min-zoom="compact ? 0 : 0.82" :label-size="14" :badges="badges" :markers="markers" :attrs="attrs" :heat="flowPaint?.heat || null" empty-text="이 프로세스는 아직 BPMN 으로 그릴 단계가 없어요."
        @pick="onPick" @ready="(els) => (elements = els || [])" />
    </div>
    <!-- 휴대폰(가로로 돌린 것도): 병목 보기의 범례는 작은 그림 아래 -->
    <OntoFlowLegend v-if="flowPaint && compact" class="fleg" time />
    <!-- 휴대폰(가로로 돌린 것도): 레인 목록(배지 · 단계) -->
    <ul v-if="compact && v" class="lanes" data-testid="onto-bpmn-lanes">
      <li v-for="l in lanes" :key="l.role" class="ln" :class="{ warn: laneBadge(l).warn, on: picked?.kind === 'lane' && picked.id === l.role }">
        <button class="lh press" data-testid="onto-bpmn-lane-row" :data-role="l.role" @click="emit('pick', { kind: 'lane', role: l.role })">
          <b>{{ l.label || l.role }}</b>
          <span class="bd"><i class="who">{{ laneBadge(l).who }}</i><i v-if="laneBadge(l).note" class="who">{{ laneBadge(l).note }}</i><i v-if="laneBadge(l).mode" class="mode">{{ laneBadge(l).mode }}</i><i v-if="laneBadge(l).agents" class="ag">{{ laneBadge(l).agents }}</i><i v-if="laneBadge(l).folders" class="fd">키트 {{ laneBadge(l).folders }}</i></span>
        </button>
        <span class="steps">
          <button v-for="k in laneSteps.get(l.role) || []" :key="k" class="st press" :class="{ on: picked?.kind === 'task' && picked.id === k, [simMarkers?.[(v.tasks || []).find((t) => t.key === k)?.elementId] || '']: true, [`fl-${chipOf(k)?.mark}`]: !!chipOf(k), glow: !!glowStyle(k) }"
            :style="glowStyle(k)" :title="chipOf(k)?.title || null" data-testid="onto-bpmn-step" :data-task="k" :data-mark="chipOf(k)?.mark || null" :data-heat="glowLevel(k)" @click="emit('pick', { kind: 'task', key: k })">
            {{ k }}<i v-if="chipOf(k)?.text" class="fb" :class="chipOf(k).kind" data-testid="onto-bpmn-step-flow">{{ chipOf(k).text }}</i>
          </button>
        </span>
      </li>
    </ul>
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
.lanes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.ln { padding: 9px 10px; border-radius: 14px; background: var(--cell-bg); display: flex; flex-direction: column; gap: 6px; }
.ln.warn { background: color-mix(in srgb, #e8590c 10%, var(--cell-bg)); box-shadow: inset 0 0 0 1px color-mix(in srgb, #e8590c 40%, transparent); }
.ln.on { box-shadow: inset 0 0 0 1.5px var(--color-info); }
.lh { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; text-align: left; }
.lh b { font-size: 14px; font-weight: 600; }
.bd { display: flex; flex-wrap: wrap; gap: 4px; }
.bd i { font-style: normal; font-size: 11.5px; padding: 2px 8px; border-radius: 10px; background: var(--field-bg); }
.ln.warn .bd .who { background: #e8590c; color: #fff; }
.bd .mode { background: color-mix(in srgb, #7c3aed 18%, transparent); }
.bd .ag { color: color-mix(in srgb, #7c3aed 70%, var(--text-primary)); }
.bd .fd { color: var(--text-secondary); }
.steps { display: flex; flex-wrap: wrap; gap: 4px; }
.st { height: 28px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; background: var(--regular-solid-bg); box-shadow: inset 0 0 0 1px var(--hairline); }
.st.on { box-shadow: inset 0 0 0 1.5px var(--color-info); }
.st.done { background: color-mix(in srgb, var(--color-success) 20%, var(--regular-solid-bg)); }
.st.running { box-shadow: inset 0 0 0 2px var(--color-info); }
.st.waiting { background: color-mix(in srgb, #b26a00 26%, var(--regular-solid-bg)); }
.st.next { box-shadow: inset 0 0 0 1px var(--color-info); border: 0; opacity: .85; }
/* 병목 보기 on the phone's step buttons: the map's edges (MapGraph mk-*) and its tag (a button without them stays as it was); the heat is the
   contour-like bands as the button's ground (glowStyle — lib/heatGlow.js), over the plain button colour */
.st[data-mark] { display: inline-flex; align-items: center; gap: 6px; }
.st.fl-heat1 { background: color-mix(in srgb, #e8590c 9%, var(--regular-solid-bg)); box-shadow: inset 0 0 0 1.5px #e8590c; }
.st.fl-heat2 { background: color-mix(in srgb, #e8590c 20%, var(--regular-solid-bg)); box-shadow: inset 0 0 0 2px #e8590c; }
.st.fl-heat3 { background: color-mix(in srgb, #e8590c 32%, var(--regular-solid-bg)); box-shadow: inset 0 0 0 2.5px #e8590c; }
.st.fl-bott { background: color-mix(in srgb, #d6336c 30%, var(--regular-solid-bg)); box-shadow: inset 0 0 0 3px #d6336c; font-weight: 700; }
.st.fl-agent { background: color-mix(in srgb, #2f9e6e 14%, var(--regular-solid-bg)); box-shadow: none; outline: 1.5px dashed #2f9e6e; outline-offset: -1.5px; }
.st.fl-out { box-shadow: none; outline: 1.5px dotted var(--text-tertiary); outline-offset: -1.5px; }
.st.glow[class*='fl-'] { background-color: var(--regular-solid-bg); }
.st[class*='fl-'].on { filter: drop-shadow(0 0 2px var(--color-info)); }
.fb { font-style: normal; font-size: 10.5px; font-weight: 700; line-height: 1; padding: 3px 6px; border-radius: 9999px; color: #fff; background: #e8590c; white-space: nowrap; }
.fb.bott { background: #d6336c; }
.fb.agent { background: #2f9e6e; }
.fb.out { background: var(--text-tertiary); }
.fb.time { background: var(--field-bg); color: var(--text-secondary); font-weight: 500; }
/* the 병목 보기 legend: a row between the toolbar and the diagram (on the phone under the small diagram) */
.bt .fleg { position: static; padding: 0 4px; gap: 3px 14px; }
.bt.compact .fleg { padding: 0 2px; font-size: 11px; gap: 3px 10px; }
.dg :deep(.bpmn) { border-radius: 16px; }
.none { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 20px; text-align: center; color: var(--text-secondary); font-size: 14px; }
.none.err { color: var(--color-error); }
/* the phone's layout (compact — a phone, or a phone turned sideways): the diagram low and the lane list under it, the tab scrolling (the
   right padding stays the map's to set: it makes room for a panel beside the tab — ProcessMapView .stage.bp.side) */
.bt.compact { padding: 0 8px 8px; overflow-y: auto; }
.bt.compact .hint { display: none; }
.bt.compact .dg { flex: none; height: 240px; min-height: 240px; }
/* 전체 화면: the diagram takes what the screen has (the lane list scrolls under it) */
.bt.compact.full .dg { height: 62vh; min-height: 240px; }
/* a phone turned sideways (wider than the phone layout, a window about 400 high — the map's card is the window's height less 96): the tab
   scrolls inside the card — the rest of the diagram was cut off below the card and a finger could not drag it (2026-12-03 「가로 모드에서
   bpmn 설정시에는 여전히 스크롤 안됨」); the diagram leaves a strip of the lane list showing under it (vh first for a browser without dvh) */
.bt.compact.low .dg { height: max(140px, calc(100vh - 220px)); height: max(140px, calc(100dvh - 220px)); min-height: 0; }
.bt.compact.low.full .dg { height: 62vh; min-height: 0; }
</style>

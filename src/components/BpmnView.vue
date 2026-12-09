<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, useId } from 'vue'
import NavigatedViewer from 'bpmn-js/lib/NavigatedViewer'
import 'bpmn-js/dist/assets/diagram-js.css'
import 'bpmn-js/dist/assets/bpmn-js.css'
import { api } from '../api.js'
import { laidOutBpmn } from '../lib/bpmnLayout.js'
import { bpmnInk } from '../lib/bpmnInk.js'
import { paintHeatSvg } from '../lib/heatGlow.js'
import { touchPan } from '../lib/bpmnTouch.js'
import { coarse } from '../viewport.js'

// Renders the process-gpt designer's stored BPMN, painting each node by its live state.
// The stored layout is redone with Process GPT's automatic layout first (src/lib/bpmn-auto-layout): lanes per role,
// no overlapping shapes, flows around them.
// steps: [{id, state: done|active|pending|skipped, mine}]
// Or a diagram made elsewhere (xml — a map case's flow drawn on the fly, server lib/ontology/casebpmn.js), laid out the same way and
// imported again only when the XML changes:
//   markers: {elementId: state | [state, …]} painted as cs-<state> — a step's done · running · person · waiting · skipped · next · closed, a way's
//     taken · extra · rewound · skipped; the map's 병목 보기 (ontology/flowBpmn.js): a step's fl-bott · fl-heat1~3 · fl-agent · fl-out · fl-calm, a
//     way's fl-path (the usual way, bold) · fl-cool; painted again on every change without importing again
//   attrs: {elementId: {attribute: value, title}} put on the element's drawing (test ids, a hover title), again after each import
//   bigXml: the same diagram for 크게 보기 (left to right where the narrow box shows it top to bottom — the same element ids)
//   wheel: false leaves the wheel to the page (a fitted diagram in a scrolling panel) — 크게 보기 takes it back
//   the box is as tall as the diagram fitted to its width (never zoomed past 1), at most height
//   emits failed (the XML could not be shown) · ready (imported and painted)
// src: an API path that answers BPMN XML in place of a saved definition's (a recommendation's preview
// before 정식 등록 — nothing saved yet); a new src draws again
// The process map's BPMN tab (ontology/OntoBpmnTab.vue — 녹화 rec-1815):
//   pickable: pressing a lane · a step · a way emits pick({id, type, name, kind: 'lane' | 'task' | 'flow' | 'other'}) — the tab opens the
//     lane's sheet or the step's panel
//   badges: {elementId: {chips: [{text, kind}], compact?: [{text, kind}], warn, title}} — a small row of chips at the head of that element (a
//     lane's people / agent order · folders n, in the warning colour when nobody takes it); drawn as bpmn-js overlays again after every
//     import, pressing one picks its element. Zoomed far out (a long flow fitted to the box) the compact chips stand in for them, so they
//     do not cover the steps. testid · kind: the badge's data-testid (else bpmn-badge) and data-kind — a 병목 보기 tag is bpmn-flow-badge;
//     position: where it sits on its element (diagram-js overlay position — else a lane's top left · a step's top)
//   ready's elements: a sequence flow also carries its ends (source · target element ids)
//   heat: {elementId: {v: 0..1, tone: 'heat' | 'out'}} — the 병목 보기's heat as the improve page's heat map draws it (lib/heatGlow.js:
//     contour-like bands, red core → orange → yellow → lime → green, wider and softer the hotter), on a layer under the diagram so the step
//     boxes and their names stay on top; a glowing step's box is see-through (heat-glow) so its band shows in it
//   fill: the box keeps the given height (a tab the diagram fills) instead of shrinking to the diagram
//   ready emits the drawn elements [{id, type, name}] (the tab finds its lanes' elements by them)
//   minZoom: a long flow fitted to the box shrinks its labels past reading (rec-1815 at 1280: 12 steps → 0.45, step names ~5px): below this
//     scale it is drawn at this scale from its start instead, the rest a drag or a scroll away (「맞춤」 still shows it whole), and a step the
//     markers say is running · waiting is scrolled into view. labelSize: the label font size in diagram units (bpmn-js's own is 12)
// A finger (2026-12-09 tablet recording 「여기에 이렇게 드래그를 해도 아래 위로는 스크롤이 되는데 여기 안쪽 내용이 왼쪽으로 안가는 문제가 있고, 확대를
// 해서 봐도 마찬가지 이쪽으로 지금 이동이 안됩니다.」 — bpmn-js moves its canvas with a mouse only): lib/bpmnTouch.js judges the touch pointers. In the
// page a sideways drag moves the diagram and a drag up or down scrolls the page (touch-action: pan-y — the diagram never traps the page);
// full (the page shows it full screen — the process map's 전체 화면) or 크게 보기: a drag moves it every way and two fingers zoom it round the point
// between them (touch-action: none). A press still picks; the click that may follow a drag does not. The mouse is as it was.
const props = defineProps({
  defId: String, src: String, steps: { type: Array, default: () => [] }, height: { type: Number, default: 360 },
  xml: { type: String, default: null }, bigXml: { type: String, default: null }, markers: { type: Object, default: null }, attrs: { type: Object, default: null },
  wheel: { type: Boolean, default: true }, emptyText: { type: String, default: '' },
  pickable: Boolean, badges: { type: Object, default: null }, fill: Boolean,
  minZoom: { type: Number, default: 0 }, labelSize: { type: Number, default: 0 },
  noBig: Boolean, // the page has its own full screen (the process map): no 「크게 보기」 of this view's own
  full: Boolean, // the page shows this diagram full screen: a finger moves it every way and two fingers zoom it, as in 크게 보기
  heat: { type: Object, default: null },
})
const emit = defineEmits(['failed', 'ready', 'loaded', 'pick'])
const host = ref(null)
const empty = ref(false)
const loading = ref(false)
const failed = ref('')
// (a given diagram may be allowed to grow tall: it starts at a usual height until its aspect is known)
const h = ref(props.xml != null ? Math.min(props.height, 320) : props.height)
const big = ref(false)
let viewer
const painted = new Map() // elementId → the cs-* marker put on it from markers

function paint() {
  if (!viewer) return
  const canvas = viewer.get('canvas')
  const reg = viewer.get('elementRegistry')
  for (const s of props.steps) {
    if (!reg.get(s.id)) continue
    for (const m of ['st-done', 'st-active', 'st-mine', 'st-skipped']) canvas.removeMarker(s.id, m)
    const m = s.mine ? 'st-mine' : s.state === 'done' ? 'st-done' : s.state === 'active' ? 'st-active' : s.state === 'skipped' ? 'st-skipped' : null
    if (m) canvas.addMarker(s.id, m)
  }
  // (an element may carry several: a 병목 보기 colour and the pick)
  const want = new Map()
  for (const [id, st] of Object.entries(props.markers || {})) {
    const list = [].concat(st || []).filter(Boolean)
    if (list.length && reg.get(id)) want.set(id, new Set(list.map((s) => `cs-${s}`)))
  }
  for (const [id, set] of painted) {
    const w = want.get(id)
    for (const m of [...set]) if (!w?.has(m)) { if (reg.get(id)) canvas.removeMarker(id, m); set.delete(m) }
    if (!set.size) painted.delete(id)
  }
  for (const [id, w] of want) {
    const set = painted.get(id) || new Set()
    for (const m of w) if (!set.has(m)) { canvas.addMarker(id, m); set.add(m) }
    painted.set(id, set)
  }
  decorate()
  drawHeat()
  drawBadges()
  reveal()
}
// the heat bands under the diagram (a layer below the elements' — diagram-js keeps it through every import; drawn again each paint)
const uid = `pgl-heat-${useId()}`
const glowing = new Set()
let layered = false
function drawHeat() {
  if (!viewer) return
  const canvas = viewer.get('canvas'), reg = viewer.get('elementRegistry')
  const items = []
  for (const [id, h] of Object.entries(props.heat || {})) {
    const el = reg.get(id)
    if (!el || el.waypoints || !h || !Number.isFinite(h.v)) continue
    items.push({ id, x: el.x, y: el.y, width: el.width, height: el.height, v: h.v, tone: h.tone })
  }
  if (!items.length && !layered) return
  layered = true
  paintHeatSvg(canvas.getLayer('pgl-heat', -1), items, uid, 'bpmn-heat-glow')
  const now = new Set(items.map((i) => i.id))
  for (const id of glowing) if (!now.has(id)) { if (reg.get(id)) canvas.removeMarker(id, 'heat-glow'); glowing.delete(id) }
  for (const id of now) if (!glowing.has(id)) { canvas.addMarker(id, 'heat-glow'); glowing.add(id) }
}
// (a readable scale cut the flow: the step a simulation is on is kept in view)
function reveal() {
  if (!viewer || !props.minZoom || !clipped.value) return
  const id = Object.entries(props.markers || {}).find(([, st]) => [].concat(st || []).some((s) => s === 'running' || s === 'waiting'))?.[0]
  const el = id && viewer.get('elementRegistry').get(id)
  if (!el) return
  const vb = viewer.get('canvas').viewbox()
  const inView = el.x >= vb.x && el.y >= vb.y && el.x + el.width <= vb.x + vb.width && el.y + el.height <= vb.y + vb.height
  if (!inView) viewer.get('canvas').scrollToElement(el, { top: 60, bottom: 60, left: 120, right: 120 })
}

// the elements drawn now (a lane, a step, a way …) — what pick and the tab's lane lookup speak of
const kindOf = (type) => (/Lane$/.test(type) ? 'lane' : /Task$|CallActivity|SubProcess/.test(type) ? 'task' : /SequenceFlow/.test(type) ? 'flow' : 'other')
function elementsNow() {
  if (!viewer) return []
  const reg = viewer.get('elementRegistry')
  const lanes = reg.getAll().filter((e) => /Lane$/.test(e.type))
  // a node's lane: the lane whose flowNodeRef lists it
  const laneOf = (id) => lanes.find((l) => (l.businessObject.flowNodeRef || []).some((n) => n.id === id))
  return reg.getAll().filter((e) => e.businessObject && e.type !== 'label').map((e) => {
    const l = /Lane$|Participant$|SequenceFlow/.test(e.type) ? null : laneOf(e.id)
    // a flow's ends (the 병목 보기 finds the usual way's flows by them)
    const ends = e.waypoints && e.businessObject.sourceRef && e.businessObject.targetRef ? { source: e.businessObject.sourceRef.id, target: e.businessObject.targetRef.id } : {}
    return { id: e.id, type: e.type, name: String(e.businessObject.name || '').trim(), ...ends, ...(l ? { lane: l.id, laneName: String(l.businessObject.name || '').trim() } : {}) }
  })
}
function pickOf(el) {
  if (!el || el.type === 'label') el = el?.labelTarget || el
  if (!el?.businessObject || /Process$|Collaboration$/.test(el.type)) return null
  return { id: el.id, type: el.type, name: String(el.businessObject.name || '').trim(), kind: kindOf(el.type) }
}
// badges at the head of an element: chips of text (never HTML from the caller)
function drawBadges() {
  if (!viewer) return
  const overlays = viewer.get('overlays')
  const reg = viewer.get('elementRegistry')
  overlays.remove({ type: 'pgl-badge' })
  const ZOOM = 0.3
  for (const [id, b] of Object.entries(props.badges || {})) {
    const el = reg.get(id)
    if (!el || !b) continue
    for (const [chips, show, compact] of [[b.chips, b.compact ? { minZoom: ZOOM } : undefined, false], [b.compact, { maxZoom: ZOOM }, true]]) {
      if (!chips?.length) continue
      const box = document.createElement('div')
      box.className = `pgl-badge${b.warn ? ' warn' : ''}${props.pickable ? ' pickable' : ''}${compact ? ' compact' : ''}`
      box.dataset.testid = b.testid || 'bpmn-badge'
      box.dataset.element = id
      if (b.kind) box.dataset.kind = b.kind
      if (b.title) box.title = b.title
      for (const c of chips) {
        if (!c?.text) continue
        const sp = document.createElement('span')
        sp.className = `c ${c.kind || ''}`
        sp.textContent = c.text
        box.appendChild(sp)
      }
      if (props.pickable) box.addEventListener('click', (e) => { e.stopPropagation(); const p = pickOf(el); if (p) emit('pick', p) })
      // a lane's head band (its name) is the left 30px: the chips sit just right of it, at its top
      const lane = /Lane$|Participant$/.test(el.type)
      overlays.add(id, 'pgl-badge', { position: b.position || (lane ? { top: 6, left: 36 } : { top: -26, left: 0 }), scale: { min: compact ? 0.8 : 0.85, max: 1.15 }, ...(show ? { show } : {}), html: box })
    }
  }
}

// attributes and a hover title on the elements' drawings (the drawing is made again by every import). A title is put only where one is
// given; one put before and no longer given is taken away (no empty <title>s)
const titled = new Set()
function decorate() {
  if (!viewer || !props.attrs) return
  const reg = viewer.get('elementRegistry')
  const titleOf = (gfx) => [...gfx.children].find((c) => c.tagName === 'title')
  const want = new Set()
  for (const [id, a] of Object.entries(props.attrs)) {
    const gfx = reg.get(id) && reg.getGraphics(id)
    if (!gfx) continue
    for (const [k, v] of Object.entries(a || {})) {
      if (k !== 'title') { gfx.setAttribute(k, v == null ? '' : String(v)); continue }
      if (!v) continue
      let t = titleOf(gfx)
      if (!t) { t = document.createElementNS('http://www.w3.org/2000/svg', 'title'); gfx.insertBefore(t, gfx.firstChild) }
      if (t.textContent !== String(v)) t.textContent = String(v)
      want.add(id)
    }
  }
  for (const id of titled) if (!want.has(id)) { const gfx = reg.get(id) && reg.getGraphics(id); const t = gfx && titleOf(gfx); if (t) t.remove() }
  titled.clear()
  for (const id of want) titled.add(id)
}

let seq = 0
// drawn and fitted to the box (data-ready on the box — a test or a recording waits for it)
const fitted = ref(false)
async function load() {
  const my = ++seq
  fitted.value = false
  empty.value = false
  failed.value = ''
  let xml
  const given = props.xml != null
  if (given) xml = big.value && props.bigXml ? props.bigXml : props.xml
  else {
    loading.value = true
    const r = await api(props.src || `/processes/${encodeURIComponent(props.defId)}/bpmn`, { raw: true }).catch((e) => ({ ok: false, e }))
    loading.value = false
    if (my !== seq) return
    if (!r.ok) {
      if (props.src) failed.value = (await r.json?.().catch(() => null))?.error || r.e?.message || 'BPMN 을 그리지 못했어요.'
      empty.value = true
      return
    }
    xml = await r.text()
    // (a preview says which definition it drew: 정식 등록 saves only that one)
    emit('loaded', { token: r.headers.get('x-preview-token') || '' })
  }
  if (!xml) { empty.value = true; return }
  try {
    const laid = await laidOutBpmn(xml, props.defId || 'xml')
    if (gone || my !== seq) return
    await viewer.importXML(laid)
    if (gone || my !== seq) return
    painted.clear(); titled.clear(); glowing.clear()
    // size the box to the diagram's aspect so wide flows are not shrunk to a sliver (not while 크게 보기: the box left behind keeps its place;
    // a given diagram: as drawn at its fitted scale, which fit-viewport never takes past 1)
    const inner = viewer.get('canvas').viewbox().inner
    const w = host.value.clientWidth || 600
    if (!big.value) h.value = props.fill ? props.height : Math.max(180, Math.min(props.height, Math.round(given ? inner.height * Math.min(1, w / inner.width) : w * inner.height / inner.width) + 48))
    paint()
    emit('ready', elementsNow())
    // the box animates to its new height; fit once it has settled
    await new Promise((r) => setTimeout(r, 420))
    if (my === seq) { fit(); fitted.value = true }
  } catch (e) {
    console.warn('[bpmn]', e.message)
    if (my !== seq) return
    empty.value = true
    emit('failed', e)
  }
}

// ---------- a finger (lib/bpmnTouch.js): the diagram follows it; the mouse keeps bpmn-js's own drag and wheel ----------
const roam = computed(() => big.value || props.full)
const touch = touchPan({ roam: () => roam.value, zoom: () => viewer?.get('canvas').zoom() || 1 })
// (where a finger is in the box — the canvas zooms round a point of its own box)
const inBox = (e) => { const r = host.value.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
function follow(acts) {
  if (!viewer || !acts.length) return
  const canvas = viewer.get('canvas')
  for (const a of acts) {
    if (a.scroll) canvas.scroll(a.scroll)
    if (a.zoom) canvas.zoom(a.zoom.scale, a.zoom.center)
  }
}
let swallowTill = 0
const finger = (e) => e.pointerType === 'touch'
function onTouchDown(e) { if (finger(e)) follow(touch.down(e.pointerId, ...inBox(e))) }
function onTouchMove(e) { if (finger(e)) follow(touch.move(e.pointerId, ...inBox(e))) }
function onTouchUp(e) {
  if (!finger(e)) return
  const r = (e.type === 'pointercancel' ? touch.cancel : touch.up)(e.pointerId)
  // a drag is not a press: the click the browser may still send after it picks nothing
  if (r.done && r.dragged) swallowTill = Date.now() + 500
}
function onClickAfterDrag(e) { if (Date.now() < swallowTill) { swallowTill = 0; e.stopPropagation(); e.preventDefault() } }

onMounted(() => {
  viewer = new NavigatedViewer({ container: host.value, zoomScroll: { enabled: props.wheel }, bpmnRenderer: bpmnInk,
    ...(props.labelSize ? { textRenderer: { defaultStyle: { fontSize: props.labelSize, lineHeight: 1.22 }, externalStyle: { fontSize: Math.max(11, props.labelSize - 2) } } } : {}) })
  viewer.get('eventBus').on('element.click', (e) => { if (!props.pickable) return; const p = pickOf(e.element); if (p) emit('pick', p) })
  const el = host.value
  el.addEventListener('pointerdown', onTouchDown)
  el.addEventListener('pointermove', onTouchMove)
  el.addEventListener('pointerup', onTouchUp)
  el.addEventListener('pointercancel', onTouchUp)
  // (before bpmn-js's own click on the drawing, and the badges')
  el.addEventListener('click', onClickAfterDrag, true)
  load()
})
let gone = false
onBeforeUnmount(() => { gone = true; viewer?.destroy() })
watch(() => props.steps.map((s) => s.state + s.mine).join(), paint)
watch(() => [props.markers, props.attrs, props.heat], paint, { deep: true })
watch(() => props.badges, drawBadges, { deep: true })
// a tab the diagram fills follows the tab's height
watch(() => props.height, (v) => { if (props.fill && !big.value) { h.value = v; setTimeout(fit, 380) } })
watch(() => props.defId, () => { if (props.xml == null) load() })
watch(() => props.src, () => { if (props.xml == null) load() })
watch(() => props.xml, (x, was) => { if (x !== was) load() })
watch(() => props.bigXml, (x, was) => { if (x !== was && big.value) load() })
// fitted to the box — but never below minZoom (whole: 「맞춤」 shows all of it however small)
const clipped = ref(false)
function fit(whole = false) {
  if (!viewer) return
  const canvas = viewer.get('canvas')
  canvas.resized()
  const z = canvas.zoom('fit-viewport', 'auto')
  clipped.value = false
  if (whole === true || !props.minZoom || !(z < props.minZoom)) return
  const { inner, outer } = canvas.viewbox()
  const zz = Math.min(1, props.minZoom)
  const w = outer.width / zz, hh = outer.height / zz
  // from the flow's start; a diagram shorter than the box sits in its middle
  canvas.viewbox({ x: inner.x - 24, y: inner.height <= hh - 48 ? inner.y - (hh - inner.height) / 2 : inner.y - 24, width: w, height: hh })
  clipped.value = true
  reveal()
}
async function toggleBig() {
  big.value = !big.value
  if (!props.wheel) viewer?.get('zoomScroll').toggle(big.value)
  await new Promise((r) => setTimeout(r, 380))
  // a diagram with its own wide drawing for 크게 보기 changes drawing (and back on closing)
  if (props.xml != null && props.bigXml && props.bigXml !== props.xml) await load()
  else fit()
}
const fitAll = () => fit(true)
// (a caller's own 「크게 보기」 — a map case's flowchart puts one in its heading: the box's own button sits at its bottom)
defineExpose({ fit, toggleBig, isBig: () => big.value })
</script>

<template>
  <div v-if="big" class="spacer" :style="{ height: h + 'px' }" />
  <Teleport to="body" :disabled="!big">
  <div v-if="big" class="scrim" @click="toggleBig" />
  <div class="bpmn" :class="{ big, pickable, roam }" :style="{ height: big ? null : h + 'px' }" :data-ready="fitted ? '1' : '0'" :data-roam="roam ? '1' : '0'">
    <div ref="host" class="host" />
    <p v-if="loading" class="none wait"><span class="shimmer-text">그리는 중</span></p>
    <p v-else-if="empty" class="none">{{ failed || emptyText || '이 프로세스에는 저장된 BPMN 다이어그램이 없어요.' }}</p>
    <div v-else class="tools">
      <small v-if="clipped" class="drag" data-testid="bpmn-clipped">{{ coarse ? '손가락으로 끌어 나머지를 봐요' : '끌거나 스크롤해서 나머지를 봐요' }}</small>
      <button class="press" aria-label="화면에 맞추기" data-testid="bpmn-fit" @click="fitAll">맞춤</button>
      <button v-if="!noBig" class="press" :aria-label="big ? '작게 보기' : '크게 보기'" data-testid="bpmn-big" @click="toggleBig">{{ big ? '닫기' : '크게 보기' }}</button>
    </div>
  </div>
  </Teleport>
</template>

<style scoped>
.bpmn { position: relative; border-radius: 18px; overflow: hidden; background: var(--field-bg); }
.host { position: absolute; inset: 0; }
/* a finger (lib/bpmnTouch.js touchAction): in the page the browser keeps scrolling up and down (and its own pinch-zoom of the page) — a
   sideways drag is the diagram's; full screen · 크게 보기 every drag and pinch is the diagram's */
.host { touch-action: pan-y pinch-zoom; }
.bpmn.roam .host { touch-action: none; }
.none { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; color: var(--text-secondary); font-size: 14px; }
/* drawing again: the old diagram is covered, not read as the new one */
.none.wait { background: var(--field-bg); z-index: 1; }
.bpmn { transition: height .35s var(--spring); }
.spacer { border-radius: 18px; background: var(--field-bg); }
.scrim { position: fixed; inset: 0; z-index: 59; background: rgba(5 7 13 / .45); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); animation: fade-in .3s both; }
.bpmn.big { position: fixed; inset: 40px; z-index: 60; height: auto; background: var(--regular-solid-bg); box-shadow: 0 30px 80px rgba(0 0 0 / .35); animation: pop-in .4s var(--spring) both; }
.tools { position: absolute; right: 10px; bottom: 10px; display: flex; gap: 6px; }
.tools .drag { align-self: center; padding: 0 10px; height: 26px; display: inline-flex; align-items: center; border-radius: 9999px; font-size: 12px; color: var(--text-secondary); background: color-mix(in srgb, var(--regular-solid-bg) 80%, transparent); }
.tools button { height: 30px; padding: 0 12px; border-radius: 9999px; background: var(--regular-solid-bg); font-size: 12px; box-shadow: 0 2px 8px rgba(0 0 0 / .1); }
/* diagram ink follows the theme; bpmn-js draws with inline styles, so override strokes/fills here */
.host :deep(.bjs-powered-by) { display: none; }
/* a flow's ends (arrowhead · a message flow's circle · a conditional flow's diamond …) are <marker>s inside the flow's own drawing that no rule
   here reaches: bpmn-js paints them with --bpmn-ink / --bpmn-paper (lib/bpmnInk.js), taken from the flow they belong to. A flow's line is
   --flow; its head the same ink, a step stronger on a faint line so a fitted diagram still shows which way each flow goes */
.host :deep(.djs-container) { --ink: var(--text-primary); --bpmn-ink: var(--text-secondary); --bpmn-paper: var(--regular-solid-bg); }
.host :deep(.djs-connection) { --flow: var(--text-tertiary); }
.host :deep(.djs-visual > :is(rect, circle, polygon, path)) { stroke: var(--text-secondary) !important; fill: var(--regular-solid-bg) !important; }
.host :deep(.djs-connection .djs-visual > path) { stroke: var(--flow) !important; fill: none !important; }
.host :deep(.djs-visual text) { fill: var(--text-primary) !important; font-family: var(--font-sans) !important; }
.host :deep(.djs-element[data-element-id^="Participant"] .djs-visual > rect),
.host :deep(.djs-element[data-element-id^="Lane"] .djs-visual > rect) { fill: transparent !important; stroke: var(--hairline) !important; }
.host :deep(.st-done .djs-visual > :is(rect, circle, polygon)) { fill: color-mix(in srgb, #0F9D58 22%, var(--regular-solid-bg)) !important; stroke: #0F9D58 !important; stroke-width: 2px !important; }
.host :deep(.st-active .djs-visual > :is(rect, circle, polygon)) { stroke: var(--text-primary) !important; stroke-width: 2.5px !important; animation: pulse 1.6s ease-in-out infinite; }
.host :deep(.st-mine .djs-visual > :is(rect, circle, polygon)) { fill: color-mix(in srgb, #FF4D00 18%, var(--regular-solid-bg)) !important; stroke: #FF4D00 !important; stroke-width: 2.5px !important; }
.host :deep(.st-skipped .djs-visual) { opacity: .35; }
/* a map case's states (markers): the same colours as its flowchart's legend (ontology/OntoCaseFlow.vue) */
.host :deep(.djs-shape.cs-done .djs-visual > :is(rect, circle, polygon)) { fill: color-mix(in srgb, var(--color-success) 20%, var(--regular-solid-bg)) !important; stroke: color-mix(in srgb, var(--color-success) 70%, transparent) !important; stroke-width: 1.8px !important; }
.host :deep(.djs-shape.cs-running .djs-visual > :is(rect, circle, polygon)) { fill: color-mix(in srgb, var(--color-info) 22%, var(--regular-solid-bg)) !important; stroke: var(--color-info) !important; stroke-width: 2.5px !important; animation: pulse 1.6s ease-in-out infinite; }
.host :deep(.djs-shape.cs-person .djs-visual > :is(rect, circle, polygon)) { fill: color-mix(in srgb, var(--color-info) 14%, var(--regular-solid-bg)) !important; stroke: var(--color-info) !important; stroke-width: 2.5px !important; }
.host :deep(.djs-shape.cs-waiting .djs-visual > :is(rect, circle, polygon)) { fill: color-mix(in srgb, var(--color-warning, #b26a00) 20%, var(--regular-solid-bg)) !important; stroke: var(--color-warning, #b26a00) !important; stroke-width: 2.5px !important; }
.host :deep(.djs-shape.cs-skipped .djs-visual > :is(rect, circle, polygon)) { fill: transparent !important; stroke: var(--text-tertiary) !important; stroke-dasharray: 4 3; }
.host :deep(.djs-shape.cs-skipped .djs-visual text) { fill: var(--text-secondary) !important; text-decoration: line-through; }
.host :deep(.djs-shape.cs-next .djs-visual > :is(rect, circle, polygon)) { fill: transparent !important; stroke: var(--color-info) !important; stroke-width: 1.8px !important; stroke-dasharray: 4 3; }
.host :deep(.djs-shape.cs-closed .djs-visual) { opacity: .5; }
.host :deep(.djs-connection:is(.cs-taken, .cs-extra)) { --flow: var(--text-primary); --bpmn-ink: var(--text-primary); }
.host :deep(.djs-connection.cs-rewound) { --flow: var(--color-warning, #b26a00); --bpmn-ink: var(--color-warning, #b26a00); }
.host :deep(.djs-connection.cs-taken .djs-visual > path) { stroke-width: 2.6px !important; }
.host :deep(.djs-connection.cs-extra .djs-visual > path) { stroke-width: 2.2px !important; stroke-dasharray: 5 3; }
.host :deep(.djs-connection.cs-rewound .djs-visual > path) { stroke-width: 2.2px !important; stroke-dasharray: 5 3; }
.host :deep(.djs-connection.cs-skipped .djs-visual > path) { stroke-dasharray: 2 4; opacity: .45; }
/* the BPMN tab: lanes and steps answer a press; a lane nobody takes is tinted; the picked lane · step is outlined */
.bpmn.pickable .host :deep(.djs-element:not(.djs-connection) .djs-hit) { cursor: pointer; }
.host :deep(.djs-container:focus), .host :deep(svg:focus), .host :deep(.djs-container:focus-visible) { outline: none; }
.host :deep(.djs-shape.cs-warn[data-element-id] .djs-visual > rect) { fill: color-mix(in srgb, #e8590c 9%, transparent) !important; stroke: color-mix(in srgb, #e8590c 55%, transparent) !important; }
.host :deep(.djs-shape.cs-picked .djs-visual > :is(rect, circle, polygon)) { stroke: var(--color-info) !important; stroke-width: 2.5px !important; }
.host :deep(.djs-shape.cs-picked[data-element-id^="Lane"] .djs-visual > rect) { fill: color-mix(in srgb, var(--color-info) 7%, transparent) !important; }
.host :deep(.pgl-badge) { display: flex; gap: 4px; flex-wrap: nowrap; white-space: nowrap; font: 500 11.5px/1 var(--font-sans); transform-origin: 0 0; pointer-events: auto; }
.host :deep(.pgl-badge.pickable) { cursor: pointer; }
.host :deep(.pgl-badge.compact .c) { height: 17px; padding: 0 6px; font-size: 10.5px; }
.host :deep(.pgl-badge .c) { display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: 10px; color: var(--text-primary);
  background: var(--regular-solid-bg); box-shadow: 0 1px 4px rgba(0 0 0 / .14), inset 0 0 0 1px var(--hairline); }
.host :deep(.pgl-badge .c.agents) { color: color-mix(in srgb, #7c3aed 70%, var(--text-primary)); }
.host :deep(.pgl-badge .c.mode) { background: color-mix(in srgb, #7c3aed 16%, var(--regular-solid-bg)); }
.host :deep(.pgl-badge .c.folders) { color: var(--text-secondary); }
.host :deep(.pgl-badge.warn .c.who) { color: #fff; background: #e8590c; box-shadow: none; }
/* 병목 보기 on the BPMN tab (ontology/flowBpmn.js): the heat is the contour-like bands under each step (drawHeat — lib/heatGlow.js, the
   improve page's heat map); a glowing step's box lets its band through (heat-glow) and its edge says what the step is, as on the map
   (MapGraph.vue mk-bott · heat · agent · out): the bottleneck a thick rose edge, a step with open items orange, an agent's step dashed green,
   an outside role's dotted grey */
.host :deep(.djs-shape.heat-glow .djs-visual > rect) { fill: color-mix(in srgb, var(--regular-solid-bg) 50%, transparent) !important; }
.host :deep(.djs-shape.cs-fl-heat1 .djs-visual > rect) { stroke: #e8590c !important; stroke-width: 1.6px !important; }
.host :deep(.djs-shape.cs-fl-heat2 .djs-visual > rect) { stroke: #e8590c !important; stroke-width: 2.2px !important; }
.host :deep(.djs-shape.cs-fl-heat3 .djs-visual > rect) { stroke: #e8590c !important; stroke-width: 2.8px !important; }
.host :deep(.djs-shape.cs-fl-bott .djs-visual > rect) { stroke: #d6336c !important; stroke-width: 4.5px !important; }
.host :deep(.djs-shape.cs-fl-bott .djs-visual text) { font-weight: 800; }
.host :deep(.djs-shape.cs-fl-agent .djs-visual > rect) { stroke: #2f9e6e !important; stroke-width: 1.8px !important; stroke-dasharray: 5 3; }
.host :deep(.djs-shape.cs-fl-out .djs-visual > rect) { stroke: var(--text-tertiary) !important; stroke-width: 1.5px !important; stroke-dasharray: 2 3; }
.host :deep(.djs-shape.cs-fl-calm .djs-visual > rect) { stroke-width: 1.2px !important; }
/* a coloured step keeps its colour when picked: a glow shows the pick (as on the map) */
.host :deep(.djs-shape.cs-picked[class*='cs-fl-'] .djs-visual > rect) { filter: drop-shadow(0 0 3px var(--color-info)) drop-shadow(0 0 1px var(--color-info)); }
.host :deep(.djs-connection.cs-fl-path) { --flow: #d6336c; --bpmn-ink: #d6336c; }
.host :deep(.djs-connection.cs-fl-path .djs-visual > path) { stroke-width: 3.5px !important; }
.host :deep(.djs-connection.cs-fl-cool) { opacity: .32; }
.host :deep(.pgl-badge .c:is(.fl-bott, .fl-hot, .fl-agent, .fl-out)) { color: #fff; font-weight: 700; box-shadow: 0 1px 4px rgba(0 0 0 / .18); }
.host :deep(.pgl-badge .c.fl-hot) { background: #e8590c; }
.host :deep(.pgl-badge .c.fl-bott) { background: #d6336c; }
.host :deep(.pgl-badge .c.fl-agent) { background: #2f9e6e; }
.host :deep(.pgl-badge .c.fl-out) { background: var(--text-tertiary); }
.host :deep(.pgl-badge .c.fl-time) { color: var(--text-secondary); font-variant-numeric: tabular-nums; }
</style>

<script setup>
// The table: viewpoints × rows × levels, a card each — with the milestone lines drawn in the gaps between the cards, never over their words. A line
// stands at the right of the level its milestone wants of a row and turns between the rows. What is open (a card, a row) unfolds under its row and
// the lines pass behind it. While planning the checkpoints lie on the cards, to be dragged, and every line has a handle at each row (drag it, or
// ← → on it; ↑ ↓ goes to the next row). (data-no-i18n on the parts, not on the table: what unfolds in it has words for the translator.) On a phone a row's name is above its cards, and the cards hold their mark and count only.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from '../../Icon.vue'
import { useBoard } from './ctx.js'
import { against, blocksOf, cellLabel, cellState, columnsOf, countsOf, dayOf, focusOf, hasLine, laneShift, levelName, linePath, lookOf, moveCell, nearestLevel, rowLabel, sortedMilestones, standingAt, stillBehind } from '../../../goalsBoard.js'

const props = defineProps({ shown: { type: Array, required: true }, chips: Boolean })
const { b, whole, en, plan, narrow, open, show, add, badge, of, pick, drag, warnsAt } = useBoard()
const el = ref(null)
const blocks = computed(() => blocksOf(b.value))
const rows = computed(() => blocks.value.flatMap((v) => v.rows))
const cols = computed(() => columnsOf(b.value))
const lines = computed(() => sortedMilestones(b.value).filter((m) => props.shown.includes(m.id) && hasLine(b.value, m)))
const focus = computed(() => focusOf(b.value, props.shown))
const step = computed(() => (narrow.value ? 4 : 6))
const gut = computed(() => Math.max(narrow.value ? 7 : 12, lines.value.length * step.value + (narrow.value ? 3 : 6)))
const behindOf = (w) => (of.value ? [] : stillBehind(w))
// (a phone has no heading over the names: the milestone's day says which one)
const md = (m) => `${Number(m.date.slice(5, 7))}/${Number(m.date.slice(8))}`
const shortAgainst = (w) => { const a = against(b.value, w, focus.value.id), by = narrow.value ? (en ? `by ${md(focus.value)}: ` : `${md(focus.value)}까지 `) : ''; return by + (a.met ? (en ? 'ready' : '갖춤') : en ? `${a.gap} to go` : `${a.gap}단계 남음`) }
const countWords = (l) => { const c = countsOf(l); return en ? [c.done && `${c.done} confirmed`, c.left && `${c.left} to check`].filter(Boolean).join(' · ') : !c.done ? `확인할 것 ${c.left}` : `확인 ${c.done}${c.left ? ` · 남음 ${c.left}` : ''}` }
// (when they do not all fit, the last place says how many more)
const standing = (w, n) => { const all = of.value ? [] : standingAt(w, n), max = narrow.value ? 2 : 5; return all.length > max ? { list: all.slice(0, max - 1), more: all.length - max + 1 } : { list: all, more: 0 } }
const endsAt = (w, n) => lines.value.filter((m) => b.value.targets[m.id]?.[w.id] === n).map((m) => m.title)

// ---- the lines ----
const geo = ref({ rows: {}, h: 0, w: 0, top: 0 })
function measure() {
  if (!el.value) return
  const at = el.value.getBoundingClientRect(), out = {}
  for (const r of el.value.querySelectorAll('[data-row]')) {
    const cells = [...r.querySelectorAll('[data-drop]')].map((c) => c.getBoundingClientRect())
    if (cells.length) out[r.dataset.row] = { top: cells[0].top - at.top, bottom: Math.max(...cells.map((c) => c.bottom)) - at.top, edges: cells.map((c, i) => ({ n: i + 1, x: c.right - at.left + gut.value / 2 })) }
  }
  const flags = Object.fromEntries([...el.value.querySelectorAll('[data-flag]')].map((x) => { const r = x.getBoundingClientRect(); return [x.dataset.flag, r.top - at.top + r.height / 2] }))
  geo.value = { rows: out, flags, w: at.width, h: at.height }
}
let raf = 0
const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure) }
let watcher = null
onMounted(() => { watcher = new ResizeObserver(soon); watcher.observe(el.value); measure(); document.fonts?.ready.then(soon) })
onBeforeUnmount(() => { watcher?.disconnect(); cancelAnimationFrame(raf) })
watch([b, () => props.shown, gut, () => props.chips, open], () => nextTick(measure), { flush: 'post' })

const held = ref(null)   // a line's handle being dragged: { m, wire, n }
const wantOf = (m, id) => (held.value?.m === m.id && held.value.wire === id ? held.value.n : b.value.targets[m.id]?.[id]) || 0
const drawn = computed(() => lines.value.map((m, i) => {
  const shift = laneShift(i, lines.value.length, step.value)
  const pts = rows.value.filter((w) => geo.value.rows[w.id]).map((w) => { const r = geo.value.rows[w.id], n = wantOf(m, w.id); return { id: w.id, title: w.title, w, n, top: r.top, bottom: r.bottom, x: n ? r.edges[n - 1]?.x + shift : null } })
  const gap = 12
  return { m, look: lookOf(b.value, m.id), pts: pts.map((p) => ({ ...p, y: p.top + (p.bottom - p.top) * ((i + 0.5) / lines.value.length) })), d: linePath(pts, { gap, shift: laneShift(i, lines.value.length, Math.min(4, (gap - 2) / lines.value.length)), from: geo.value.flags?.[m.id] ?? null }) }
}))
// each flag over the column where its line begins
const flagCol = (m) => { const w = rows.value.find((r) => wantOf(m, r.id)); return w ? wantOf(m, w.id) : 0 }

// ---- a line's handles ----
const grabbed = ref({})      // milestone → the row whose handle Tab goes to
const tabRow = (l) => (l.pts.some((p) => p.id === grabbed.value[l.m.id] && p.n) ? grabbed.value[l.m.id] : l.pts.find((p) => p.n)?.id)
function grab(e, l, p) {
  if (e.button) return
  e.preventDefault(); e.currentTarget.focus({ preventScroll: true })
  const h = e.currentTarget, edges = geo.value.rows[p.id].edges
  h.setPointerCapture(e.pointerId)
  held.value = { m: l.m.id, wire: p.id, n: p.n }
  const move = (x) => { const n = nearestLevel(edges, x.clientX - el.value.getBoundingClientRect().left); if (n !== held.value.n) held.value = { ...held.value, n } }
  const off = (x) => {
    h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', off); h.removeEventListener('pointercancel', off)
    const { n } = held.value
    held.value = null
    if (x.type === 'pointerup' && n !== p.n) add({ op: 'set_target', milestone: l.m.id, wire: p.id, level: n })
  }
  h.addEventListener('pointermove', move); h.addEventListener('pointerup', off); h.addEventListener('pointercancel', off)
}
const handle = (m, w) => el.value?.querySelector(`[data-handle="${CSS.escape(`${m}|${w}`)}"]`)
function onHandle(e, l, p) {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key], go = { ArrowUp: -1, ArrowDown: 1 }[e.key]
  if (!by && !go) return
  e.preventDefault(); e.stopPropagation()
  if (by) { const n = Math.min(p.w.levels.length, Math.max(1, p.n + by)); if (n !== p.n) add({ op: 'set_target', milestone: l.m.id, wire: p.id, level: n }); return }
  const have = l.pts.filter((x) => x.n), next = have[have.findIndex((x) => x.id === p.id) + go]
  if (next) { grabbed.value = { ...grabbed.value, [l.m.id]: next.id }; nextTick(() => handle(l.m.id, next.id)?.focus()) }
}

// ---- the keyboard over the cards: one stop for Tab, the arrows go round ----
const cur = ref({ wire: null, n: 1 })
const tab = (w, n) => { const at = rows.value.some((r) => r.id === cur.value.wire) ? cur.value : { wire: rows.value[0]?.id, n: 1 }; return at.wire === w.id && at.n === n ? 0 : -1 }
const cell = (wire, n) => el.value?.querySelector(`[data-cell="${CSS.escape(`${wire}|${n}`)}"]`)
function onKeys(e) {
  const at = e.target?.dataset?.cell
  if (!at || e.ctrlKey || e.metaKey || e.altKey) return
  const [wire, n] = at.split('|'), to = moveCell(rows.value, { wire, n: Number(n) }, e.key)
  if (!to) return
  e.preventDefault()
  cur.value = to
  nextTick(() => cell(to.wire, to.n)?.focus())
}
const press = (w, n) => { cur.value = { wire: w.id, n }; show(open.value?.wire === w.id && open.value.n === n ? null : w.id, n) }
const isOpen = (w, n) => open.value?.wire === w.id && open.value.n === n
const lit = (w, n) => drag.value?.wire === w.id && drag.value.level === n
defineExpose({ focusCell: (wire, n) => { cur.value = { wire, n }; nextTick(() => cell(wire, n)?.focus({ preventScroll: true })) } })
</script>

<template>
  <div ref="el" class="tb" :class="{ nar: narrow, planning: plan, chips }" role="table" :aria-label="en ? 'Goals board' : '목표 보드'" :style="{ '--n': cols, '--gut': `${gut}px` }" data-test="board-table" @keydown="onKeys">
    <div v-if="lines.length" class="flags" aria-hidden="true" data-no-i18n><span v-if="focus && !narrow" class="fo">{{ en ? `By “${focus.title}”` : `「${focus.title}」까지` }}</span><span v-for="n in cols" :key="n" class="fc" :style="{ gridColumn: narrow ? n : n + 1 }"><span v-for="m in lines.filter((x) => flagCol(x) === n)" :key="m.id" class="fg" :class="`lk${lookOf(b, m.id)}`" :data-flag="m.id"><b v-if="!narrow">{{ m.title }}</b> <span>{{ narrow ? md(m) : dayOf(m.end || m.date, b, en) }}</span></span></span></div>
    <div v-for="v in blocks" :key="v.key" class="vw" :class="`v-${v.key || 'more'}`" role="rowgroup" :aria-label="v.title">
      <h4 class="vt" data-no-i18n><span>{{ v.rest ? (en ? 'More' : '그 밖에') : v.title }}</span></h4>
      <div class="rws">
        <template v-for="w in v.rows" :key="w.id">
          <div class="rw" role="row" :data-row="w.id" :data-level="w.level">
            <div class="rh" role="rowheader" data-no-i18n><button type="button" class="rb press" :class="{ on: isOpen(w, 0) }" :tabindex="tab(w, 0)" :data-cell="`${w.id}|0`" :aria-expanded="isOpen(w, 0)" :aria-label="rowLabel(b, w, focus, en)" data-test="board-row" @click="press(w, 0)">
              <b>{{ w.title }}</b><span class="nw">{{ w.none ? (en ? 'Nothing here for this one' : '이 과제에는 없음') : w.level ? (en ? `Level ${w.level} · ${levelName(w, w.level, en)}` : `${w.level}단계 · ${levelName(w, w.level)}`) : en ? 'Not started' : '첫 단계 전' }}</span>
              <span v-if="against(b, w, focus?.id) || behindOf(w).length" class="r3"><span v-if="against(b, w, focus?.id)" class="ag" :class="[`lk${lookOf(b, focus.id)}`, { met: against(b, w, focus.id).met }]"><Icon :name="against(b, w, focus.id).met ? 'check' : 'goal'" :size="12" />{{ shortAgainst(w) }}</span>
              <span v-if="behindOf(w).length" class="bh">{{ en ? 'Behind' : '늦음' }}<i v-for="i in behindOf(w)" :key="i" class="bdg" :style="{ '--c': badge(i).color }" :title="badge(i).title">{{ badge(i).n }}</i></span></span></button></div>
            <div v-for="l in w.levels" :key="l.id" class="cc" role="cell" data-no-i18n :class="[`s-${cellState(w, l)}`, { on: isOpen(w, l.n), lit: lit(w, l.n) }]" :data-drop="`${w.id}|${l.n}`" :data-state="cellState(w, l)">
              <button type="button" class="cd" :tabindex="tab(w, l.n)" :data-cell="`${w.id}|${l.n}`" :aria-expanded="isOpen(w, l.n)" :aria-label="cellLabel(b, w, l, { lines: endsAt(w, l.n), en })" data-test="board-card" @click="press(w, l.n)">
                <span class="c1"><i class="mk"><Icon v-if="l.reached" name="check" :size="narrow ? 15 : 13" /><template v-else>{{ l.n }}</template></i><b v-if="!narrow">{{ l.name }}</b><span v-if="warnsAt(w.id, l)" class="wi"><Icon name="alert" :size="narrow ? 12 : 14" /></span></span>
                <span v-if="!narrow && l.about" class="c2">{{ l.about }}</span>
                <span class="c3"><span v-if="narrow">{{ l.checks.length ? `${countsOf(l).done}/${l.checks.length}` : '–' }}</span><span v-else-if="!l.checks.length">{{ of ? '–' : en ? 'Nothing to check' : '확인할 것 없음' }}</span><span v-else>{{ countWords(l) }}</span>
                  <span v-if="countsOf(l).asks" class="ai">✦<template v-if="!narrow"> {{ countsOf(l).asks }}</template></span>
                  <span v-if="standing(w, l.n).list.length" class="bds"><i v-for="p in standing(w, l.n).list" :key="p.initiative" class="bdg" :class="{ fin: p.finished }" :style="{ '--c': badge(p.initiative).color }" :title="badge(p.initiative).title">{{ badge(p.initiative).n }}</i><small v-if="standing(w, l.n).more">+{{ standing(w, l.n).more }}</small></span></span>
              </button>
              <ul v-if="chips && !narrow" class="cps" :aria-label="en ? 'Checkpoints' : '확인할 것'"><li v-for="c in l.checks" :key="c.id" class="cp" :class="[`k-${c.state}`, { lift: drag?.id === c.id, bf: lit(w, l.n) && drag.before === c.id }]" :data-chk="c.id" data-test="board-chip" @pointerdown="pick($event, c)"><span class="cg" data-grip aria-hidden="true"><Icon name="grip" :size="13" /></span><span class="cx">{{ c.text }}</span><i v-if="c.initiative && !of" class="bdg" :style="{ '--c': badge(c.initiative).color }" :title="badge(c.initiative).title">{{ badge(c.initiative).n }}</i><Icon v-if="c.state === 'done'" name="check" :size="12" class="cy" /></li></ul>
            </div>
          </div>
          <div v-if="open?.wire === w.id" class="pn" role="row" data-test="board-panel"><div role="cell"><slot :wire="w" :n="open.n" /></div></div>
        </template>
      </div>
    </div>
    <svg v-if="drawn.length" class="ln-s" aria-hidden="true" :width="geo.w" :height="geo.h"><g v-for="l in drawn" :key="l.m.id" :class="`lk${l.look}`" data-test="board-line" :data-id="l.m.id"><path class="halo" :d="l.d" /><path class="str" :d="l.d" /></g></svg>
    <template v-if="plan"><template v-for="l in drawn" :key="l.m.id"><template v-for="p in l.pts" :key="p.id"><button v-if="p.n" type="button" class="hd" data-no-i18n :class="[`lk${l.look}`, { on: held?.m === l.m.id && held.wire === p.id }]" role="slider" :style="{ left: `${p.x}px`, top: `${p.y}px` }" :tabindex="tabRow(l) === p.id ? 0 : -1" aria-valuemin="1" :aria-valuemax="p.w.levels.length" :aria-valuenow="p.n" :aria-valuetext="`${p.n}. ${levelName(p.w, p.n, en)}`" :aria-label="en ? `${l.m.title}, ${p.title}: up to which level` : `${l.m.title}, ${p.title}: 도달할 단계`" :data-handle="`${l.m.id}|${p.id}`" data-test="board-handle" @pointerdown="grab($event, l, p)" @keydown="onHandle($event, l, p)" /></template></template></template>
  </div>
</template>

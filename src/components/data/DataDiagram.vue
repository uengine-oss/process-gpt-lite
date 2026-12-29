<script setup>
// 테이블 그림: 테이블마다 상자 하나, 다른 테이블의 행을 가리키는 칸에서 그 테이블로 선. 서버가 DB 에서 막 읽은 것을 그대로 그린다 — 따로 적어 둔 그림이 없다.
//   가리켜지는 테이블(고객)이 왼쪽, 가리키는 테이블이 오른쪽. after 를 주면 바뀔 모습에 더할 것(초록) · 없어질 것(빨강)을 표시한다
// 휴대폰에서는 선 대신 상자마다 「→ 고객」으로 적는다.
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { KIND } from './dataApi.js'
const props = defineProps({ places: { type: Array, required: true }, after: { type: Object, default: null }, picked: { type: String, default: null }, small: { type: Boolean, default: false } })
const emit = defineEmits(['pick'])
const MAX = 9
const merged = computed(() => {
  const out = []
  for (const p of props.places) for (const t of p.tables) {
    const n = props.after?.connection === p.connection ? props.after.tables.find((x) => x.id === t.id) : t
    const cols = (n || t).columns.map((c) => { const w = t.columns.find((x) => x.id === c.id); return { ...c, mark: !n ? 'gone' : !w ? 'new' : w.label !== c.label || w.kind !== c.kind || w.required !== c.required || JSON.stringify(w.choices) !== JSON.stringify(c.choices) || w.ref?.table !== c.ref?.table ? 'moved' : '' } })
    if (n) for (const c of t.columns) if (!n.columns.some((x) => x.id === c.id)) cols.push({ ...c, mark: 'gone' })
    out.push({ ...t, ...(n || {}), main: t.main, used_by: t.used_by, columns: cols, place: p, key: `${p.connection} ${t.id}`, mark: !n ? 'gone' : '' })
  }
  for (const t of props.after?.tables || []) if (!out.some((x) => x.id === t.id && x.place.connection === props.after.connection)) out.push({ ...t, columns: t.columns.map((c) => ({ ...c, mark: '' })), place: { connection: props.after.connection, kind: 'inside' }, key: `${props.after.connection} ${t.id}`, mark: 'new' })
  return out
})
const target = (t, c) => (c.ref ? merged.value.find((x) => x.id === c.ref.table && x.place.connection === t.place.connection) : c.far ? merged.value.find((x) => x.place.connection === c.far.connection && x.name === c.far.table) : null)
// the columns shown in a box: what identifies it, what points elsewhere and what changes come before the rest
const seen = (t) => { const w = (c) => (c.mark ? 0 : c.id === t.title ? 1 : target(t, c) ? 2 : 3); if (t.columns.length <= MAX) return t.columns; const keep = new Set([...t.columns].sort((a, b) => w(a) - w(b)).slice(0, MAX - 1)); return t.columns.filter((c) => keep.has(c)) }
const W = 236, GX = 96, GY = 26, HEAD = 62, ROW = 27
const boxes = computed(() => {
  const list = merged.value, level = new Map()
  const depth = (t, seenKeys) => { if (level.has(t.key)) return level.get(t.key); if (seenKeys.has(t.key)) return 0; const s = new Set(seenKeys).add(t.key); const d = Math.max(-1, ...t.columns.map((c) => target(t, c)).filter((x) => x && x !== t).map((x) => depth(x, s))) + 1; level.set(t.key, d); return d }
  list.forEach((t) => depth(t, new Set()))
  // a table nothing is linked to stands after the linked ones
  const linked = new Set(list.flatMap((t) => t.columns.map((c) => target(t, c)).filter(Boolean).flatMap((x) => [t.key, x.key])))
  const layers = []
  for (const t of list) { const l = level.get(t.key); (layers[l] ||= []).push(t) }
  const out = new Map(), height = (t) => HEAD + Math.min(t.columns.length, MAX) * ROW + (t.main || t.outside ? 32 : 8)
  const flat = layers.filter(Boolean)
  // 이어지지 않은 것만 많을 때 한 줄로 길어지지 않게 여러 줄로 나눈다
  const cols = flat.flatMap((ls) => { const s = [...ls].sort((a, b) => linked.has(b.key) - linked.has(a.key)); const n = Math.max(1, Math.ceil(s.reduce((a, t) => a + height(t) + GY, 0) / 1100)), size = Math.ceil(s.length / n); return Array.from({ length: n }, (_, i) => s.slice(i * size, (i + 1) * size)) }).filter((x) => x.length)
  cols.forEach((ls, x) => {
    const mid = (t) => { const ys = t.columns.map((c) => target(t, c)).filter((y) => y && out.has(y.key)).map((y) => out.get(y.key).y); return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 1e6 }
    let y = 0
    for (const t of x ? [...ls].sort((a, b) => mid(a) - mid(b)) : ls) { out.set(t.key, { t, x: x * (W + GX), y, h: height(t) }); y += height(t) + GY }
  })
  return out
})
const size = computed(() => ({ w: Math.max(0, ...[...boxes.value.values()].map((b) => b.x + W)) + 24, h: Math.max(0, ...[...boxes.value.values()].map((b) => b.y + b.h)) + 12 }))
const lines = computed(() => [...boxes.value.values()].flatMap((b) => seen(b.t).flatMap((c, i) => {
  const to = target(b.t, c), e = to && boxes.value.get(to.key)
  if (!e) return []
  const y1 = b.y + HEAD + i * ROW + ROW / 2, y2 = e.y + 26, back = e.x >= b.x
  const x1 = back ? b.x + W : b.x, x2 = e.x + W, k = back ? 40 : Math.max(30, (x1 - x2) / 2)
  return [{ key: `${b.t.key} ${c.id}`, d: back ? `M${x1} ${y1} C${x1 + k} ${y1} ${x2 + k} ${y2} ${x2} ${y2}` : `M${x1} ${y1} C${x1 - k} ${y1} ${x2 + k} ${y2} ${x2} ${y2}`, far: !!c.far, on: [b.t.id, to.id].includes(props.picked), mark: c.mark || b.t.mark, x1, y1, x2, y2, tip: `${b.t.label} · ${c.label} → ${to.label}` }]
})))
const wrap = ref(null), zoom = ref(1)
function fit() { const w = wrap.value?.clientWidth; if (w) zoom.value = Math.min(1, Math.max(0.55, w / size.value.w)) }
let ro = null
onMounted(() => { nextTick(fit); ro = new ResizeObserver(fit); if (wrap.value) ro.observe(wrap.value) })
onBeforeUnmount(() => ro?.disconnect())
watch(() => size.value.w, () => nextTick(fit))
const about = (t) => [t.label, t.desc].filter(Boolean).join(' — ')
</script>

<template>
  <div v-if="small" class="cards" data-testid="data-diagram">
    <button v-for="t in merged" :key="t.key" class="nc card press" :class="[t.mark, { out: t.outside }]" data-testid="data-node" :data-table="t.name" @click="emit('pick', t)">
      <span class="top"><b data-no-i18n>{{ t.label }}</b><span v-if="t.outside" class="tag">바깥 자료 · 읽기만</span></span>
      <span v-if="t.main" class="who">관리: <span data-no-i18n>{{ t.main.name }}</span></span>
      <span v-if="t.waits" class="wt" data-testid="data-node-waits">{{ `${t.waits.n}건이 기다리는 중` }}</span>
      <span class="cs"><span v-for="c in seen(t)" :key="c.id" :class="c.mark"><span data-no-i18n>{{ c.label }}</span><em v-if="target(t, c)" data-no-i18n>→ {{ target(t, c).label }}</em></span><span v-if="seen(t).length < t.columns.length">{{ `외 ${t.columns.length - seen(t).length}개` }}</span></span>
    </button>
  </div>
  <div v-else ref="wrap" class="wrap" data-testid="data-diagram">
    <div class="area" :style="{ width: `${size.w * zoom}px`, height: `${size.h * zoom}px` }"><div class="in2" :style="{ width: `${size.w}px`, height: `${size.h}px`, transform: `scale(${zoom})` }">
      <svg :width="size.w" :height="size.h" aria-hidden="true"><g v-for="l in lines" :key="l.key" :class="[l.mark, { far: l.far, on: l.on }]"><path :d="l.d" /><circle :cx="l.x1" :cy="l.y1" r="3.5" /><path class="ar" :d="`M${l.x2 + 8} ${l.y2 - 5} L${l.x2} ${l.y2} L${l.x2 + 8} ${l.y2 + 5}`" /></g></svg>
      <button v-for="b in boxes.values()" :key="b.t.key" class="nd" :class="[b.t.mark, { on: b.t.id === picked, out: b.t.outside }]" :style="{ left: `${b.x}px`, top: `${b.y}px`, width: `${W}px`, height: `${b.h}px` }" :title="about(b.t)" data-testid="data-node" :data-table="b.t.name" @click="emit('pick', b.t)">
        <span class="hd"><b data-no-i18n>{{ b.t.label }}</b><small v-if="b.t.waits" class="wt" data-testid="data-node-waits">{{ `${b.t.waits.n}건이 기다리는 중` }}</small><small v-else-if="b.t.outside">바깥 자료 · 읽기만</small><small v-else-if="b.t.desc" data-no-i18n>{{ b.t.desc }}</small><small v-else>{{ `열 ${b.t.columns.length}개` }}</small></span>
        <span v-for="c in seen(b.t)" :key="c.id" class="c" :class="[c.mark, { t: c.id === b.t.title }]"><span data-no-i18n>{{ c.label }}</span><em>{{ target(b.t, c) ? '' : KIND[c.kind] }}<i v-if="target(b.t, c)" data-no-i18n>→ {{ target(b.t, c).label }}</i></em></span>
        <span v-if="seen(b.t).length < b.t.columns.length" class="c more">{{ `외 ${b.t.columns.length - seen(b.t).length}개` }}</span>
        <span v-if="b.t.main" class="ft">관리: <span data-no-i18n>{{ b.t.main.name }}</span></span>
      </button>
    </div></div>
  </div>
</template>

<style scoped>
.wrap { overflow-x: auto; overflow-y: hidden; padding: 4px 0 12px; }
.in2 { position: relative; transform-origin: 0 0; }
svg { position: absolute; inset: 0; overflow: visible; }
path { fill: none; stroke: color-mix(in srgb, var(--text-primary) 38%, transparent); stroke-width: 1.6; } circle { fill: color-mix(in srgb, var(--text-primary) 55%, transparent); }
g.far path:not(.ar) { stroke-dasharray: 5 4; }
g.on path { stroke: #257de0; stroke-width: 2.4; } g.on circle { fill: #257de0; }
g.new path { stroke: #0F9D58; stroke-width: 2.2; } g.new circle { fill: #0F9D58; } g.gone path { stroke: #d23c3c; stroke-dasharray: 4 4; }
.nd { position: absolute; text-align: left; border: 1px solid var(--hairline); border-radius: 16px; background: var(--solid, var(--regular-solid-bg)); color: var(--text-primary); display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,.06); }
.nd.on { border-color: #257de0; box-shadow: 0 0 0 2px color-mix(in srgb, #257de0 35%, transparent); }
.nd.out { border-style: dashed; }
.hd { height: 62px; padding: 10px 13px 0; box-sizing: border-box; flex: none; border-bottom: 1px solid var(--hairline); display: block; }
.hd b { display: block; font-size: 15.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hd small { display: block; font-size: 12px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.c { height: 27px; padding: 0 13px; display: flex; align-items: center; gap: 8px; font-size: 13px; flex: none; }
.c > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .c.t > span { font-weight: 600; }
.c em { margin-left: auto; font-style: normal; font-size: 12px; color: var(--text-secondary); white-space: nowrap; flex: none; max-width: 55%; overflow: hidden; text-overflow: ellipsis; } .c i { font-style: normal; }
.wt { color: var(--text-primary) !important; } .wt::before { content: ''; display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #e0a030; margin-right: 6px; vertical-align: 1px; } .cards .wt { font-size: 13px; }
.more { color: var(--text-secondary); }
.ft { margin-top: auto; padding: 0 13px 8px; font-size: 12px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.new { background: var(--ok); } .moved { background: var(--warn); } .gone { background: var(--gone); text-decoration: line-through; }
.nd.new { border-color: #0F9D58; background: var(--ok); }
.cards { display: grid; gap: 10px; }
.nc { text-align: left; display: flex; flex-direction: column; gap: 5px; } .nc.out { border-style: dashed; } .nc.new { border-color: #0F9D58; background: var(--ok); }
.top { display: flex; align-items: center; gap: 8px; } .top b { font-size: 16px; font-weight: 600; } .who { font-size: 12.5px; color: var(--text-secondary); }
.cs { display: flex; flex-wrap: wrap; gap: 5px; } .cs > span { font-size: 12.5px; padding: 3px 9px; border-radius: 9px; background: var(--cell-bg); } .cs > .new { background: var(--ok); outline: 1px solid #0F9D58; } .cs > .gone { background: var(--gone); } .cs > .moved { background: var(--warn); } .cs em { font-style: normal; color: var(--color-info); margin-left: 5px; }
</style>

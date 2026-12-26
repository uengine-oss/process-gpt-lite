<script setup>
// 보드에서 연 건 — 왼쪽은 그 보드의 그 열만 (change process-board-map-bpmn, design.md D7). PO 12-25 녹화: 「보드에서 클릭해서 들어가면 이쪽 목록은
// 아까 이 보드의 같은 상태에 있는 목록들이 보드 부분만 딱 떨어져서 남고 … 보드 부분은 여기 왼쪽에 남고 여기 해당 스테이터스 보드 남고 우측에 여기
// 보이는게 어떨까」 · 「보드 쪽에서도 되돌아가기가 있어서 전체 칸반이 보여지고」.
// The card's page carries its board's address (?from — boardFrom.js boardFromOf: the process, the filters, 칸반 or BPMN, the step picked) and
// the column it was opened from (?step on the work screen, ?col on a finished case's page). Here: that column of that board, read as the
// board reads it (GET /api/boards/… with the same filters — one rule for both), the open card marked; another card opens beside it without
// leaving; 「‹ 보드」 goes back to the whole board as it was. From the BPMN view's step list the column is that step (its cases). Both a
// definition's board and a map process's. On a phone the page is the list or the card (views/MainView.vue — ?list=1 shows this list).
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { events } from '../../api.js'
import { call, columnColor, span, nameOf } from './boardApi.js'
import { boardFromOf, cardPage } from './boardFrom.js'

const route = useRoute()
const router = useRouter()
const from = computed(() => boardFromOf(route.query))
const asked = computed(() => String(route.query.col || route.query.step || ''))
// (the case moved on and the page follows it to its new step — MainView: the column shown changes with the board read again, not before, so
// the open card is in it, marked, from the first moment — change process-board-case-flow D4)
const colKey = ref(asked.value)
// the board read for this column: its own stage filter does not apply (the column is the stage)
const api = computed(() => {
  const f = from.value
  if (!f) return ''
  const { stage, ...rest } = f.filters
  return `${f.api.split('?')[0]}${Object.keys(rest).length ? `?${new URLSearchParams(rest)}` : ''}`
})
const d = ref(null)
const err = ref('')
let reads = 0
const inCol = (b, k) => !!b?.cards?.some((x) => x.id === current.value && x.stages.includes(k))
// late: a held read (below) is shown now whatever it says
async function load(late = false) {
  if (!from.value) return
  const n = ++reads
  const want = asked.value
  try {
    const r = await call(api.value)
    // (the engine's word of the move can come before the work screen has read its new step: the column without the open card is not shown in
    // between — the board stays as it was until the address follows, and a few seconds later as it is, when it does not)
    if (n === reads && !late && want === colKey.value && inCol(d.value, want) && !inCol(r, want) && r.cards?.some((x) => x.id === current.value)) {
      clearTimeout(held); held = setTimeout(() => { if (asked.value === want) load(true) }, 4000)
      return
    }
    if (n === reads) { d.value = r; err.value = ''; colKey.value = want; show() }
  } catch (e) { if (n === reads) { err.value = e.message; colKey.value = want } }
}
// (the same board while one card after another opens: read again only when the board or its filters change; the engine's moves re-read it)
watch(api, (a, b) => { if (a !== b) { d.value = null; load() } }, { immediate: true })
watch(asked, (a) => { if (a !== colKey.value) load() })
// the open card in view (a long column)
const listEl = ref(null)
function show() { nextTick(() => listEl.value?.querySelector('[data-current="1"]')?.scrollIntoView?.({ block: 'nearest' })) }
const col = computed(() => (d.value?.columns || []).find((c) => c.key === colKey.value) || null)
// the column's cards as the board shows them (a 「완료」 column its finished ones, any other its open ones)
const cards = computed(() => (col.value ? (d.value?.cards || []).filter((x) => x.stages.includes(col.value.key) && (col.value.kind === 'done' || !x.closed)) : []))
const now = ref(Date.now())
const wait = (card) => (card.since?.[colKey.value] ? (d.value?.now || now.value) - card.since[colKey.value] : null)
const current = computed(() => String(route.params.instId || ''))
const open = (x) => router.push(cardPage(x, colKey.value, from.value?.to))
let off = null, soon = null, every = null, held = null
onMounted(() => {
  off = events((t) => { if (t === 'process' || t === 'reconnect') { clearTimeout(soon); soon = setTimeout(() => load(), 800) } })
  every = setInterval(() => { now.value = Date.now(); if (document.visibilityState === 'visible') load() }, 30000)
})
onBeforeUnmount(() => { off?.(); clearTimeout(soon); clearTimeout(held); clearInterval(every) })
</script>

<template>
  <aside class="bcl scroll" data-testid="work-board-list" :data-col="col?.key || null" :data-view="from?.view || null">
    <div class="head">
      <router-link v-if="from" class="back press" :to="from.to" data-testid="work-board-back">‹ 보드</router-link>
      <span class="mode">{{ from?.view === 'bpmn' ? 'BPMN 에서 고른 단계' : '칸반의 열' }}</span>
    </div>
    <p class="proc" data-no-i18n>{{ d?.board?.name || '' }}</p>
    <h2 v-if="col" class="col" data-testid="work-board-col">
      <i class="dot" :style="{ background: columnColor(d.columns, col.key) }" /><span data-no-i18n>{{ col.name }}</span>
      <span class="cnt" data-testid="work-board-count">{{ cards.length }}건</span>
      <span v-if="d.bottleneck === col.key" class="tag">병목</span>
    </h2>
    <p v-if="from && Object.keys(from.filters).length" class="flt" data-testid="work-board-filtered">거른 그대로예요</p>
    <p v-if="err" class="none">{{ err }}</p>
    <p v-else-if="!d" class="none shimmer-text">보드를 읽는 중</p>
    <p v-else-if="!col" class="none">이 단계가 보드에 없어요</p>
    <div v-else ref="listEl" class="items" :style="{ '--c': columnColor(d.columns, col.key) }">
      <button v-for="x in cards" :key="x.id" class="it press" :class="{ on: x.id === current }" data-testid="work-board-card" :data-inst="x.id"
        :data-current="x.id === current ? '1' : null" :aria-current="x.id === current ? 'true' : null" @click="open(x)">
        <span class="t" data-no-i18n>{{ x.title }}</span>
        <span class="m">
          <span v-if="x.owners.length" class="ow" data-no-i18n>{{ x.owners.map((o) => nameOf(d.people, o)).filter(Boolean).join(', ') }}</span>
          <span v-if="!x.closed && wait(x) != null" class="ag" :class="{ long: wait(x) > 48 * 3600e3 }">{{ span(wait(x)) }}째</span>
          <span v-if="x.closed" class="bd ok">완료</span>
          <span v-if="x.mine?.[col.key]" class="bd me">내 차례</span>
        </span>
      </button>
      <p v-if="!cards.length" class="none">이 단계에 걸린 건이 없어요</p>
      <p v-else-if="current && !cards.some((x) => x.id === current)" class="none moved" data-testid="work-board-moved">{{ from && Object.keys(from.filters).length ? '연 건은 거른 조건에 없어요' : '연 건은 이 단계를 지났어요' }}</p>
    </div>
  </aside>
</template>

<style scoped>
.bcl { position: absolute; z-index: 5; top: 0; bottom: 0; left: 0; width: 420px; padding: 100px 32px 60px 40px; }
.bcl.mobile { width: auto; right: 0; padding: 88px 20px 48px; }
.bcl.slim { width: var(--slim-w, 300px); padding: 96px 20px 48px 24px; }
.head { display: flex; align-items: center; gap: 10px; }
.back { display: inline-flex; align-items: center; height: 32px; padding: 0 14px; border-radius: 9999px; background: var(--field-bg); color: var(--text-primary); font-size: 14px; font-weight: 500; text-decoration: none; }
.back:hover { background: var(--bubble-user-bg); }
.mode { font-size: 12.5px; color: var(--text-tertiary); }
.proc { margin: 18px 0 2px; font-size: 13px; color: var(--text-tertiary); }
.col { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; font-size: 24px; line-height: 1.3; letter-spacing: -0.02em; font-weight: 500; color: var(--text-primary); }
.col .dot { width: 9px; height: 9px; border-radius: 9999px; flex: none; }
.col .cnt { font-size: 14px; font-weight: 400; color: var(--text-tertiary); }
.col .tag { height: 20px; padding: 0 8px; border-radius: 9999px; background: #e0613f; color: #fff; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; }
.flt { margin: 0 0 4px; font-size: 12.5px; color: var(--text-tertiary); }
.items { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
.it { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; text-align: left; padding: 12px 14px; border-radius: 14px; background: var(--regular-solid-bg);
  border: 1px solid var(--hairline); border-left: 3px solid var(--c, var(--hairline)); color: var(--text-secondary); transition: border-color .2s, color .2s, box-shadow .2s; }
.it:hover { color: var(--text-primary); }
.it.on { border-color: var(--ink); border-left-color: var(--c, var(--ink)); color: var(--text-primary); box-shadow: 0 0 0 1.5px var(--ink), 0 4px 14px rgba(0,0,0,.1); }
.it .t { font-size: 15.5px; line-height: 1.35; font-weight: 500; color: inherit; }
.it .m { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 12.5px; color: var(--text-tertiary); }
.it .ag.long { color: #c2410c; font-weight: 600; }
.bd { height: 20px; padding: 0 8px; border-radius: 9999px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; }
.bd.me { background: #e0a030; color: #fff; }
.bd.ok { background: var(--field-bg); color: var(--text-secondary); }
.none { margin-top: 14px; font-size: 14px; color: var(--text-tertiary); }
.none.moved { font-size: 13px; }
</style>

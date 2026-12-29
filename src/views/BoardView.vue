<script setup>
// 프로세스 보드 (change process-kanban-sales-example). PO 12-20: 「실행에 대해서는 순수하게 기존 프로세스 실행 엔진과 수행방법과 같다. 칸반은 각 건이
// 가장 많이 쌓인곳 확인하고(병목) 각 건의 진행상태만 보여주는것, 각 단계에 대한 승인 처리 일괄처리 등을 위한 별도의 ui/ux 일뿐이다」.
//   /boards            the registered process definitions and the company's process map's processes, each with how many of its cases are
//                      open (and mine)
//   /boards/:defId     one definition: a column per step, a card per instance where the engine left it (a parallel part: in several columns —
//                      the first in full, the others a shadow), per column how many and how long (the bottleneck marked), filters,
//                      and a step's work items of mine handed in together with one choice (단계별 일괄 처리 — each through the engine's hand-in)
//   /boards/map/:key   a process of the company's process map (the map's 「보드」 — change process-board-map-bpmn): the same board, its columns
//                      its definition's steps read from the map each time, its cards its cases (both engines) — nothing stored for it
// 칸반 ↔ BPMN (?view=bpmn — change process-board-map-bpmn D5 · D6): the same board on the process's BPMN, each step with how many open cases
// are at it (a count tag, the heat), a step pressed lists its cases (?task=<step>) and a case opens the work screen; the switch keeps the
// process, the filters and the step picked (they are the address's).
// A card opens its case at the step of its column (/routines/<instId>/work?step=<column> — the 지금 단계 업무 화면, change
// process-board-first-workitem-view: the step's instruction, the agent's draft, the earlier steps' outputs as tabs, 승인 · 피드백 · 질문 · 버림);
// a finished case opens the instance page (/routines/<instId>). The hub is the 「프로세스」 tab's first page — the process that moved
// last first (set when it is opened; read again while it is looked at, the cards stay where they are), the process map and the routine list
// links on it. ?project=<id> looks at one project's cases only (the project's 「프로세스 N건」 chip).
// 「＋ 신규」 on every board (change process-board-case-flow D1) starts a case with the process's first step's input — a definition's own start
// form, a map process's first step (the existing starts — in a project's view, hung on that project) — and opens it; a process that does not
// start now says why. The hub is searched by name and by kind (?q= · ?kind=), and a board goes back to where it was opened from (?back= — the
// hub as it was searched, the process map at that process, the project: boardFrom.js backOf). Nothing
// is moved here by hand: the engine moves instances. Server: routes/boards.js.
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OutLink from '../components/OutLink.vue'
import TopBar from '../components/TopBar.vue'
import RequestSheet from '../components/board/RequestSheet.vue'
import DataAsk from '../components/data/DataAsk.vue'
import BpmnView from '../components/BpmnView.vue'
import { boardOnBpmn, offDiagram, columnOfPick } from '../components/board/boardBpmn.js'
import { api, events } from '../api.js'
import { narrow } from '../viewport.js'
import { useApp } from '../stores/app.js'
import { call, columnColor, span, nameOf } from '../components/board/boardApi.js'
import { cardPage, backOf, withBack, keepPlaces } from '../components/board/boardFrom.js'

const route = useRoute()
const router = useRouter()
const app = useApp()
const err = ref('')
const hub = ref(null)
const d = ref(null)
const requesting = ref(false)
// 「묻기」: this process's cases (in one project's view, that project's) asked about in words, over the columns (change data-ask-anywhere)
const asking = ref(false)
const askBox = ref(null)
const askScope = computed(() => ({ kind: 'process', id: d.value?.board.id, ...(F.value.project ? { project: F.value.project } : {}) }))
const askName = computed(() => [d.value?.board.name, d.value?.project?.title].filter(Boolean).join(' · '))
function toggleAsk() { asking.value = !asking.value; if (asking.value) nextTick(() => askBox.value?.focus()) }
const id = computed(() => (route.params.defId ? String(route.params.defId) : null))
// a process of the company's process map (its key — /boards/map/:key)
const mapKey = computed(() => (route.params.mapKey ? String(route.params.mapKey) : null))
const onBoard = computed(() => !!(id.value || mapKey.value))
const boardPath = computed(() => (mapKey.value ? `/boards/map/${encodeURIComponent(mapKey.value)}` : `/boards/${encodeURIComponent(id.value || '')}`))
const isMap = computed(() => d.value?.board?.kind === 'map')
const F = computed(() => ({ stage: String(route.query.stage || ''), status: String(route.query.status || ''), owner: String(route.query.owner || ''), q: String(route.query.q || ''), project: String(route.query.project || '') }))
const pq = computed(() => (F.value.project ? `?project=${encodeURIComponent(F.value.project)}` : ''))
const search = ref(String(route.query.q || ''))

let hubFor = null
async function loadHub() {
  const at = pq.value
  if (hubFor !== at) hub.value = null
  hubFor = at
  try {
    const r = await call(`/boards${at}`)
    if (at !== pq.value) return
    hub.value = hub.value ? { ...r, boards: keepPlaces(hub.value.boards, r.boards) } : r
    err.value = ''
  } catch (e) { if (at === pq.value) err.value = e.message }
}
// (filters change one after another — 「모든 단계」 then a 담당: only the last read's answer is put on the screen, an earlier one that arrives
// late does not undo the later filter)
let asked = 0
async function loadBoard() {
  if (!onBoard.value) return
  const p = new URLSearchParams(Object.entries(F.value).filter(([, v]) => v))
  const n = ++asked
  try {
    const r = await call(`${boardPath.value}${p.toString() ? `?${p}` : ''}`)
    if (n !== asked) return
    d.value = r
    err.value = ''
  } catch (e) { if (n !== asked) return; err.value = e.message; if (e.status === 404 || e.status === 503) d.value = null }
}
function sync() {
  if (onBoard.value) return loadBoard()
  return loadHub()
}
// (the board's own address: a filter, the view or the step picked changes only the query — the board stays on screen while it is read again)
watch(() => route.fullPath, (to, from) => {
  const other = to.split('?')[0] !== String(from || '').split('?')[0]
  if (other) { d.value = null; hub.value = null; batch.value = null; drawn.value = null; requesting.value = false; asking.value = false; clearTimeout(typing); search.value = String(route.query.q || '') }
  // (the hub's search is on what it already has: only another project is another read)
  if (other || onBoard.value || hubFor !== pq.value) sync()
})
let off = null, every = null, soon = null
onMounted(() => {
  // (the board as the app's first page: who I am, for the top bar's initial — as the other pages of the app read it)
  if (!app.me) api('/me').then((m) => { if (!app.me) app.me = m }).catch(() => {})
  sync()
  // the engine moved an instance (lib/engine.js watchInstance → 'process'): the board follows; and every 30 seconds
  off = events((t) => { if (t === 'process' || t === 'reconnect') { clearTimeout(soon); soon = setTimeout(sync, 600) } })
  every = setInterval(() => { now.value = Date.now(); if (document.visibilityState === 'visible') sync() }, 30000)
})
onBeforeUnmount(() => { off?.(); clearInterval(every); clearTimeout(soon) })

// ---------- the board ----------
const cols = computed(() => d.value?.columns || [])
const colName = (k) => cols.value.find((c) => c.key === k)?.name || k
const inCol = (c) => (d.value?.cards || []).filter((x) => x.stages.includes(c.key))
const setQ = (patch) => router.replace({ query: Object.fromEntries(Object.entries({ ...route.query, ...patch }).filter(([, v]) => v)) })
const owners = computed(() => [...new Set((d.value?.cards || []).flatMap((c) => c.owners))].map((x) => ({ id: x, name: nameOf(d.value.people, x) || x.slice(0, 8) })))
let typing = null
watch(search, (v) => { clearTimeout(typing); if (v.trim() !== String(route.query.q || '')) typing = setTimeout(() => setQ({ q: v.trim() }), 350) })
const openCount = computed(() => (d.value?.cards || []).filter((c) => !c.closed).length)
const neck = computed(() => (d.value?.bottleneck ? { col: d.value.bottleneck, s: d.value.stats[d.value.bottleneck] } : null))
const wait = (card, colKey) => (card.since?.[colKey] ? d.value.now - card.since[colKey] : null)
// an open case at the step of the column it was in; a finished one, its whole page — with this board's address along (its left keeps this
// column, its way back is this board as it is now: boardApi.js cardPage)
const openInst = (c, col) => router.push(cardPage(c, col.key, route.fullPath))
// a hub card: a definition's board, or a map process's
const hubTo = (x) => withBack(`${x.kind === 'map' ? `/boards/map/${encodeURIComponent(x.id)}` : `/boards/${encodeURIComponent(x.id)}`}${pq.value}`, hubHere())
// the hub narrowed by name and kind — the words as typed, in the process's name (or its description)
const kind = computed(() => (['map', 'def'].includes(route.query.kind) ? route.query.kind : ''))
const hubHere = () => { const p = new URLSearchParams(Object.entries({ ...route.query, q: search.value.trim() }).filter(([, v]) => v)); return `/boards${p.toString() ? `?${p}` : ''}` }
const KIND_TABS = [['', '전체'], ['map', '프로세스 지도'], ['def', '등록된 정의']]
const kindCount = (k) => (hub.value?.boards || []).filter((x) => !k || (x.kind === 'map' ? 'map' : 'def') === k).length
const shownBoards = computed(() => {
  const w = search.value.trim().toLowerCase()
  return (hub.value?.boards || []).filter((x) => (!kind.value || (x.kind === 'map' ? 'map' : 'def') === kind.value) && (!w || `${x.name}\n${x.description || ''}`.toLowerCase().includes(w)))
})
// the way back from a board: where it was opened from
const back = computed(() => backOf(route.query))
const BACK = { hub: '프로세스 보드', map: '프로세스 지도', project: '프로젝트' }
const STAGE = { adopted: '자동', suggested: '제안', paused: '관찰' }

// ---------- 칸반 ↔ BPMN ----------
const view = computed(() => (route.query.view === 'bpmn' ? 'bpmn' : 'kanban'))
const setView = (v) => setQ({ view: v === 'bpmn' ? 'bpmn' : '' })
// a map process's diagram: drawn from the map (GET /ontology/processes/:proc/bpmn — nothing stored), read once for this process while the
// board is in BPMN; a definition's is its saved BPMN (BpmnView reads it)
const mapXml = ref(null)
const xmlErr = ref('')
let xmlFor = ''
async function loadXml() {
  if (!mapKey.value || view.value !== 'bpmn' || xmlFor === mapKey.value) return
  const k = (xmlFor = mapKey.value)
  mapXml.value = null
  xmlErr.value = ''
  try { const r = await call(`/ontology/processes/${encodeURIComponent(k)}/bpmn`); if (xmlFor === k) mapXml.value = r?.xml || '' } catch (e) { if (xmlFor === k) { xmlErr.value = e.message; xmlFor = '' } }
}
watch([view, mapKey], loadXml, { immediate: true })
// the steps the diagram drew (its ready) — the board's columns it does not draw are listed beside it
const drawn = ref(null)
const onReady = (els) => { drawn.value = new Set((els || []).filter((e) => /Task$|CallActivity|SubProcess/.test(e.type)).map((e) => e.id)) }
const task = computed(() => String(route.query.task || ''))
const taskCol = computed(() => cols.value.find((c) => c.key === task.value) || null)
const paint = computed(() => boardOnBpmn(cols.value, d.value?.cards || [], { bottleneck: d.value?.bottleneck || null, picked: task.value }))
const offCols = computed(() => offDiagram(cols.value, drawn.value))
const doneCol = computed(() => cols.value.find((c) => c.kind === 'done') || null)
// a step pressed on the diagram: its cases listed, the same step again closes the list (as its button below does); a lane or a way leaves
// the list as it is
function onPick(p) { const k = columnOfPick(cols.value, p); if (k) pickCol(k) }
const pickCol = (k) => setQ({ task: k === task.value ? '' : k })
const bpmnH = computed(() => (narrow.value ? 380 : 520))
const now = ref(Date.now())
const moved = (at) => (at ? span(Math.max(0, now.value - at)) : '')

// ---------- 단계별 일괄 처리: one column, my work items there, one choice ----------
const batch = ref(null) // {col, picked: Set of todo ids, busy, results: {todoId: {ok, error}}}
const mineIn = (c) => inCol(c).filter((x) => !x.closed && x.mine?.[c.key])
function startBatch(c) { batch.value = { col: c.key, picked: new Set(mineIn(c).map((x) => x.mine[c.key])), busy: '', results: {} } }
const toggle = (todo) => { const s = batch.value.picked; if (s.has(todo)) s.delete(todo); else s.add(todo); batch.value = { ...batch.value, picked: new Set(s) } }
async function runBatch(c, choice) {
  const todos = [...batch.value.picked]
  if (!todos.length) return
  batch.value = { ...batch.value, busy: choice }
  try {
    const r = await call(`/boards/${encodeURIComponent(id.value)}/batch`, { method: 'POST', body: { activity: c.key, todos, choice } })
    const results = Object.fromEntries(r.results.map((x) => [x.todo, x]))
    batch.value = { ...batch.value, busy: '', results, done: { ok: r.results.filter((x) => x.ok).length, all: r.results.length, choice } }
    await loadBoard()
  } catch (e) { err.value = e.message; batch.value = { ...batch.value, busy: '' } }
}
const resultOf = (card, c) => (batch.value?.col === c.key ? batch.value.results?.[card.mine?.[c.key]] : null)
// the case just started: its work screen at its first step, this board along (its left column, its way back)
const sent = (r) => {
  requesting.value = false
  if (!r?.instId) return loadBoard()
  router.push(cardPage({ id: r.instId }, startCol.value, route.fullPath))
}
const startCol = computed(() => cols.value.find((c) => c.kind !== 'done')?.key || '')
</script>

<template>
  <div class="bv" :class="{ narrow }">
    <TopBar />
    <div class="page scroll">
      <!-- the hub -->
      <div v-if="!onBoard" class="hub" data-testid="board-hub">
        <div class="head">
          <h1>프로세스 보드</h1>
          <span class="sub">프로세스마다 건이 어느 단계에 얼마나 쌓였는지 보고, 승인할 일을 한꺼번에 처리해요</span>
          <span class="sp" />
          <OutLink v-if="app.me?.admin" class="lk" to="/packages" data-testid="board-packages">패키지 가져오기</OutLink>
          <OutLink class="lk" to="/routines" data-testid="board-hub-list">진행 중인 건 목록</OutLink>
          <OutLink class="lk" to="/data" data-testid="board-hub-data">회사 자료</OutLink>
          <OutLink v-if="app.me?.ontology !== false" class="lk" to="/process-map" data-testid="board-hub-map">프로세스 지도</OutLink>
        </div>
        <p v-if="hub?.project" class="pjf" data-testid="board-project"><span>{{ `프로젝트 「${hub.project.title}」의 건만` }}</span>
          <router-link class="x press" :to="{ query: {} }" aria-label="프로젝트 거르기 풀기">✕</router-link></p>
        <div v-if="hub?.boards.length" class="find">
          <input v-model="search" class="q" type="search" placeholder="프로세스 이름으로 찾기" aria-label="프로세스 이름으로 찾기" data-testid="board-hub-q">
          <div class="seg" role="tablist" aria-label="종류" data-testid="board-hub-kind">
            <button v-for="[k, label] in KIND_TABS" :key="k" role="tab" class="press" :aria-selected="kind === k" :class="{ on: kind === k }" :data-kind="k || 'all'" @click="setQ({ kind: k })"><span>{{ label }}</span> {{ kindCount(k) }}</button>
          </div>
        </div>
        <div v-if="hub" class="boards">
          <button v-for="x in shownBoards" :key="`${x.kind || 'def'}:${x.id}`" class="bcard glass press" data-testid="board-hub-item" :data-def="x.kind === 'map' ? null : x.id"
            :data-map="x.kind === 'map' ? x.id : null" @click="router.push(hubTo(x))">
            <span v-if="x.kind === 'map'" class="kd" data-testid="board-hub-map-tag">프로세스 지도<template v-if="STAGE[x.stage]"> · {{ STAGE[x.stage] }}</template></span>
            <span class="nm" data-no-i18n>{{ x.name }}</span>
            <span v-if="x.description" class="ds" data-no-i18n>{{ x.description }}</span>
            <span class="nums">진행 중 {{ x.open }}건 · 내 차례 {{ x.mine }}건</span>
            <span v-if="x.last" class="mv" data-testid="board-hub-moved">최근 움직임 {{ moved(x.last) }} 전</span>
          </button>
          <p v-if="hub.boards.length && !shownBoards.length" class="empty" data-testid="board-hub-none">찾는 프로세스가 없어요 — 다른 이름으로 찾거나 종류를 「전체」로 바꿔 보세요.</p>
          <p v-if="!hub.boards.length" class="empty" data-testid="board-hub-empty">등록된 프로세스 정의가 없어요. 프로세스 정의나 프로세스 지도의 프로세스가 있어야 보드가 생겨요.</p>
        </div>
      </div>

      <!-- the board -->
      <div v-else-if="d" class="board" data-testid="board" :data-def="d.board.id" :data-kind="d.board.kind || 'def'" :data-view="view">
        <div class="head">
          <router-link class="back press" :to="back.to" :data-place="back.place" data-testid="board-back">‹ <span>{{ BACK[back.place] }}</span></router-link>
          <div class="tt">
            <p class="proc">{{ isMap ? '프로세스 지도의 프로세스' : '등록된 프로세스' }}<template v-if="isMap && STAGE[d.board.stage]"> · {{ STAGE[d.board.stage] }}</template></p>
            <h1 data-no-i18n>{{ d.board.name }}</h1>
          </div>
          <span class="sp" />
          <!-- the same board as a 칸반 or on the process's BPMN (the filters and the step picked stay) -->
          <div class="seg" role="tablist" aria-label="보기" data-testid="board-view">
            <button role="tab" class="press" :aria-selected="view === 'kanban'" :class="{ on: view === 'kanban' }" data-testid="board-view-kanban" @click="setView('kanban')">칸반</button>
            <button role="tab" class="press" :aria-selected="view === 'bpmn'" :class="{ on: view === 'bpmn' }" data-testid="board-view-bpmn" @click="setView('bpmn')">BPMN</button>
          </div>
          <button v-if="d.ask" class="b press" :aria-expanded="asking" data-testid="board-ask" @click="toggleAsk">묻기</button>
          <button class="b main press" :disabled="!d.canStart" :title="d.startWhy || null" data-testid="board-request-open" @click="requesting = true">＋ 신규</button>
        </div>
        <p v-if="isMap || d.data" class="links">
          <!-- what the steps left, in the company's own tables and counted (change process-system-of-record) — for whoever may open it -->
          <router-link v-if="d.data" class="lk" :to="d.data.url" data-testid="board-data">회사 자료 · 통계 →</router-link>
          <router-link v-if="isMap" class="lk" :to="`/process-map?proc=${encodeURIComponent(d.board.id)}`" data-testid="board-map-link">지도에서 이 프로세스 보기 →</router-link>
          <router-link v-if="d.map?.linked" class="lk" :to="`/boards/${encodeURIComponent(d.map.linked.id)}`" data-testid="board-linked-def">옮겨 온 Process GPT 정의 「<span data-no-i18n>{{ d.map.linked.name }}</span>」의 보드 →</router-link>
        </p>
        <p v-if="!d.canStart && d.startWhy" class="nostart" data-testid="board-start-why">{{ d.startWhy }}</p>
        <!-- (on a phone it comes up from below) -->
        <div v-if="asking && d.ask" class="dataview inl" data-testid="board-ask-box">
          <div v-if="narrow" class="sheet" @click.self="asking = false"><div class="box" role="dialog" aria-label="묻기"><header><b>묻기</b><button class="x press" aria-label="닫기" data-testid="board-ask-close" @click="asking = false">✕</button></header><DataAsk ref="askBox" small :scope="askScope" :name="askName" /></div></div>
          <section v-else class="askc glass"><DataAsk ref="askBox" small :scope="askScope" :name="askName" /></section>
        </div>
        <div class="bar" role="group" aria-label="거르기">
          <select :value="F.stage" data-testid="board-filter-stage" aria-label="단계" @change="setQ({ stage: $event.target.value })">
            <option value="">모든 단계</option><option v-for="c in cols" :key="c.key" :value="c.key">{{ c.name }}</option>
          </select>
          <select :value="F.status" data-testid="board-filter-status" aria-label="상태" @change="setQ({ status: $event.target.value })">
            <option value="">모든 상태</option><option value="open">진행 중</option><option value="closed">완료</option>
          </select>
          <select :value="F.owner" data-testid="board-filter-owner" aria-label="담당" @change="setQ({ owner: $event.target.value })">
            <option value="">모든 담당</option><option v-for="o in owners" :key="o.id" :value="o.id">{{ o.name }}</option>
          </select>
          <input v-model="search" class="q" type="search" placeholder="양식 값 · 이름으로 찾기" data-testid="board-filter-q" aria-label="찾기">
          <select v-if="d.projects?.length || F.project" :value="F.project" data-testid="board-filter-project" aria-label="프로젝트" @change="setQ({ project: $event.target.value })">
            <option value="">모든 프로젝트</option><option v-for="p in d.projects || []" :key="p.id" :value="p.id">{{ p.title }}</option>
            <option v-if="d.project && !(d.projects || []).some((p) => p.id === d.project.id)" :value="d.project.id">{{ d.project.title }}</option>
          </select>
        </div>
        <p class="sum" data-testid="board-summary">
          진행 중 {{ openCount }}건<template v-if="d.cards.length !== d.total"> · 거른 결과 {{ d.cards.length }}/{{ d.total }}건</template>
          <template v-if="neck"> · <b class="neck">병목은 {{ colName(neck.col) }} — {{ neck.s.count }}건</b><template v-if="neck.s.maxMs != null"> · 가장 오래 {{ span(neck.s.maxMs) }}</template></template>
          <template v-if="d.capped"> · <span data-testid="board-capped">최근 500건까지만 보여요</span></template>
        </p>
        <!-- BPMN: the process's diagram, each step with its open cases (count · heat); a step pressed lists them -->
        <div v-if="view === 'bpmn'" class="bpm" data-testid="board-bpmn">
          <div class="dia">
            <BpmnView v-if="!isMap || mapXml != null" :key="`${d.board.kind || 'def'}:${d.board.id}`" :def-id="isMap ? undefined : d.board.id" :xml="isMap ? mapXml : null"
              :height="bpmnH" fill pickable :min-zoom="narrow ? 0 : 0.6" :label-size="13" :markers="paint.markers" :heat="paint.heat" :badges="paint.badges" :attrs="paint.attrs"
              empty-text="이 프로세스에는 BPMN 으로 그릴 단계가 없어요." @pick="onPick" @ready="onReady" />
            <p v-else-if="xmlErr" class="err glass" data-testid="board-bpmn-error">{{ xmlErr }}</p>
            <p v-else class="drawing shimmer-text">그리는 중</p>
            <p class="lg">단계마다 지금 걸린 건 수 · 많이 쌓일수록 붉게<template v-if="neck"> · <b class="neck">병목 · {{ colName(neck.col) }}</b></template> — 단계를 누르면 그 단계의 건이 보여요</p>
          </div>
          <aside class="tl glass" data-testid="board-task-cases" :data-col="taskCol?.key || null">
            <template v-if="taskCol">
              <header class="th">
                <i class="dot" :style="{ background: columnColor(cols, taskCol.key) }" /><b data-no-i18n>{{ taskCol.name }}</b>
                <span class="cnt" data-testid="board-task-count">{{ inCol(taskCol).filter((x) => taskCol.kind === 'done' || !x.closed).length }}건</span>
                <span v-if="d.bottleneck === taskCol.key" class="tag neckt">병목</span>
                <button class="x press" aria-label="단계 고르기 풀기" @click="pickCol('')">✕</button>
              </header>
              <p v-if="taskCol.role || d.stats[taskCol.key]?.avgMs != null" class="hint"><span v-if="taskCol.role" data-no-i18n>{{ taskCol.role }}</span><template v-if="d.stats[taskCol.key]?.avgMs != null"> · 평균 {{ span(d.stats[taskCol.key].avgMs) }} · 가장 오래 {{ span(d.stats[taskCol.key].maxMs) }}</template></p>
              <button v-for="x in inCol(taskCol).filter((y) => taskCol.kind === 'done' || !y.closed)" :key="x.id" class="tc press" data-testid="board-task-case" :data-inst="x.id" @click="openInst(x, taskCol)">
                <span class="t" data-no-i18n>{{ x.title }}</span>
                <span class="m">
                  <span v-if="x.owners.length" class="ow" data-no-i18n>{{ x.owners.map((o) => nameOf(d.people, o)).filter(Boolean).join(', ') }}</span>
                  <span v-if="!x.closed && wait(x, taskCol.key) != null" class="ag" :class="{ long: wait(x, taskCol.key) > 48 * 3600e3 }">{{ span(wait(x, taskCol.key)) }}째</span>
                  <span v-if="x.closed" class="bd ok">완료</span>
                  <span v-if="x.mine?.[taskCol.key]" class="bd me">내 차례</span>
                  <span v-if="x.stages.length > 1" class="par">함께 진행 중: {{ x.stages.filter((k) => k !== taskCol.key).map(colName).join(' · ') }}</span>
                </span>
              </button>
              <p v-if="!inCol(taskCol).filter((y) => taskCol.kind === 'done' || !y.closed).length" class="none">이 단계에 걸린 건이 없어요</p>
            </template>
            <p v-else class="none pickme">그림에서 단계를 누르면 그 단계에 걸린 건이 여기 보여요</p>
            <!-- the steps the diagram does not draw, and 「완료」 — pressed like a step -->
            <div v-if="offCols.length || doneCol" class="more">
              <p v-if="offCols.length" class="mh">그림에 없는 단계</p>
              <button v-for="c in offCols" :key="c.key" class="oc press" :class="{ on: task === c.key }" data-testid="board-offdiagram-step" :data-col="c.key" @click="pickCol(c.key)">
                <span data-no-i18n>{{ c.name }}</span><span class="cnt">{{ paint.counts[c.key] || 0 }}건</span>
              </button>
              <button v-if="doneCol" class="oc press" :class="{ on: task === doneCol.key }" data-testid="board-task-done" @click="pickCol(doneCol.key)">
                <span>완료</span><span class="cnt">{{ paint.counts[doneCol.key] || 0 }}건</span>
              </button>
            </div>
          </aside>
        </div>
        <div v-else class="cols" data-testid="board-columns">
          <section v-for="c in cols" :key="c.key" class="col" :class="[c.kind, { neck: d.bottleneck === c.key, empty: !inCol(c).length, batching: batch?.col === c.key }]"
            :data-col="c.key" :style="{ '--c': columnColor(cols, c.key) }">
            <header>
              <i class="dot" /><span class="sn" data-no-i18n>{{ c.name }}</span><span class="cnt">{{ d.stats[c.key]?.count || 0 }}</span>
              <span v-if="d.bottleneck === c.key" class="tag neckt" data-testid="board-neck">병목</span>
            </header>
            <p v-if="c.kind !== 'done'" class="hint"><span v-if="c.role" data-no-i18n>{{ c.role }}</span><template v-if="d.stats[c.key]?.avgMs != null"> · 평균 {{ span(d.stats[c.key].avgMs) }} · 가장 오래 {{ span(d.stats[c.key].maxMs) }}</template></p>
            <!-- one step's work items of mine, handed in together (the step's own choice) -->
            <div v-if="c.choice && mineIn(c).length" class="bt" data-testid="board-batch">
              <button v-if="batch?.col !== c.key" class="lnk press" data-testid="board-batch-open" @click="startBatch(c)">일괄 처리 · 내 차례 {{ mineIn(c).length }}건</button>
              <template v-else>
                <p class="bh">고른 {{ batch.picked.size }}건을 {{ c.name }}</p>
                <div class="row">
                  <button v-for="o in c.choice.options" :key="o.key" class="b sm press" :class="{ main: o === c.choice.options[0] }" :disabled="!!batch.busy || !batch.picked.size"
                    :data-choice="o.key" data-testid="board-batch-go" @click="runBatch(c, o.key)">{{ batch.busy === o.key ? '처리하는 중…' : o.label }}</button>
                  <button class="b sm press" :disabled="!!batch.busy" @click="batch = null">닫기</button>
                </div>
                <p v-if="batch.done" class="bd" data-testid="board-batch-done">{{ batch.done.all }}건 가운데 {{ batch.done.ok }}건 처리했어요</p>
              </template>
            </div>
            <div v-for="x in inCol(c)" :key="x.id" class="card" :class="{ shadow: x.primary !== c.key, closed: x.closed }" data-testid="board-card-item"
              :data-inst="x.id" :data-shadow="x.primary !== c.key ? '1' : null">
              <label v-if="batch?.col === c.key && x.mine?.[c.key]" class="pick" @click.stop>
                <input type="checkbox" :checked="batch.picked.has(x.mine[c.key])" :disabled="!!batch.busy" data-testid="board-batch-pick" @change="toggle(x.mine[c.key])">
              </label>
              <button class="cb press" @click="openInst(x, c)">
                <span class="t" data-no-i18n>{{ x.title }}</span>
                <span class="m">
                  <span v-if="x.owners.length" class="ow" data-no-i18n>{{ x.owners.map((o) => nameOf(d.people, o)).filter(Boolean).join(', ') }}</span>
                  <span v-if="!x.closed && wait(x, c.key) != null" class="ag" :class="{ long: wait(x, c.key) > 48 * 3600e3 }">{{ span(wait(x, c.key)) }}째</span>
                  <span v-if="x.closed" class="bd ok">완료</span>
                  <span v-if="x.mine?.[c.key]" class="bd me">내 차례</span>
                </span>
                <span v-if="x.stages.length > 1 && x.primary === c.key" class="par" data-testid="board-parallel">함께 진행 중: {{ x.stages.filter((k) => k !== c.key).map(colName).join(' · ') }}</span>
                <span v-if="x.primary !== c.key" class="par">↳ 함께: {{ colName(x.primary) }}</span>
                <span v-if="resultOf(x, c)" class="res" :class="{ ok: resultOf(x, c).ok }" data-testid="board-batch-result">{{ resultOf(x, c).ok ? '처리됨' : resultOf(x, c).error }}</span>
              </button>
            </div>
            <p v-if="!inCol(c).length" class="none">없음</p>
          </section>
        </div>
      </div>
      <p v-if="err" class="err glass" data-testid="board-error">{{ err }}</p>
    </div>
    <RequestSheet v-if="requesting && d" :def-id="d.board.id" :name="d.board.name" :form="d.startForm" :forms="d.startForms || null" :map="isMap ? d.map : null" :project-id="d.project?.id || ''" @close="requesting = false" @sent="sent" />
  </div>
</template>

<style scoped>
.bv { position: absolute; inset: 0; }
.askc { border-radius: 20px; padding: 14px 16px; margin: 0 0 12px; max-width: 860px; }
.page { position: absolute; top: 76px; left: 0; right: 0; bottom: 0; overflow-y: auto; }
.hub { max-width: 1100px; margin: 0 auto; padding: 8px 24px 60px; }
.head { display: flex; align-items: center; gap: 10px 14px; flex-wrap: wrap; margin: 4px 0 12px; }
h1 { margin: 0; font-size: 26px; font-weight: 500; letter-spacing: -0.02em; }
.sub { color: var(--text-secondary); font-size: 14px; }
.sp { flex: 1; }
.lk { font-size: 14px; color: var(--text-secondary); }
.boards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.bcard { text-align: left; border-radius: 20px; padding: 16px 18px; display: flex; flex-direction: column; gap: 6px; color: var(--text-primary); }
.bcard .nm { font-size: 20px; font-weight: 500; letter-spacing: -0.02em; }
.bcard .ds { font-size: 13px; color: var(--text-secondary); line-height: 1.4; }
.nums { font-size: 13px; color: var(--text-secondary); }
.mv { font-size: 12px; color: var(--text-tertiary); }
.pjf { display: inline-flex; align-items: center; gap: 6px; margin: -4px 0 12px; height: 30px; padding: 0 6px 0 12px; border-radius: 15px; background: var(--field-bg); font-size: 13px; }
.pjf .x { width: 22px; height: 22px; border-radius: 11px; display: grid; place-items: center; font-size: 11px; color: var(--text-tertiary); text-decoration: none; }
.empty { color: var(--text-secondary); font-size: 14.5px; line-height: 1.5; }
.b { height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); white-space: nowrap; display: inline-flex; align-items: center; text-decoration: none; }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b.sm { height: 32px; padding: 0 12px; font-size: 13px; border-radius: 16px; }
.b:disabled { opacity: .5; }
.board { padding: 4px 24px 24px; display: flex; flex-direction: column; min-height: calc(100% - 28px); }
.back { font-size: 14px; color: var(--text-secondary); height: 34px; padding: 0 14px 0 11px; gap: 5px; display: inline-flex; align-items: center; white-space: nowrap; border-radius: 17px; background: var(--button-bg); text-decoration: none; }
.tt { min-width: 0; }
.proc { margin: 0; font-size: 12.5px; color: var(--text-tertiary); }
.bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 8px; }
.bar select, .bar .q { height: 36px; border: 1px solid var(--hairline); border-radius: 18px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13.5px; padding: 0 12px; }
.bar .q { min-width: 220px; flex: 0 1 280px; }
.sum { margin: 0 0 10px; font-size: 13.5px; color: var(--text-secondary); }
.sum .neck { color: #c2410c; font-weight: 600; }
.cols { display: flex; gap: 8px; align-items: flex-start; overflow-x: auto; padding-bottom: 12px; scroll-snap-type: x proximity; flex: 1; }
.col { flex: 1 0 148px; max-width: 280px; scroll-snap-align: start; border-radius: 18px; padding: 10px; background: var(--cell-bg); border: 1px solid var(--hairline); display: flex; flex-direction: column; gap: 8px; }
.col.empty { flex: 0 0 116px; }
.col.batching { flex: 1 0 220px; }
.col.neck { border: 2px solid #e0613f; background: color-mix(in srgb, #e0613f 8%, var(--cell-bg)); }
.col header { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; padding: 2px 4px; }
.dot { width: 9px; height: 9px; border-radius: 5px; background: var(--c); flex: none; }
.sn { font-size: 14px; font-weight: 500; white-space: nowrap; }
.cnt { font-size: 12.5px; color: var(--text-tertiary); }
.tag { margin-left: auto; font-size: 11px; padding: 1px 8px; border-radius: 8px; }
.neckt { background: #e0613f; color: #fff; font-weight: 600; }
.hint { margin: -4px 4px 2px; font-size: 11.5px; color: var(--text-tertiary); line-height: 1.35; }
.bt { display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px; background: color-mix(in srgb, var(--c) 10%, transparent); }
.bh { margin: 0; font-size: 12.5px; color: var(--text-secondary); }
.bd { margin: 0; font-size: 12px; color: var(--text-secondary); }
.row { display: flex; gap: 6px; flex-wrap: wrap; }
.lnk { font-size: 13px; color: var(--color-info, #4c8df6); text-align: left; }
.card { display: flex; gap: 6px; align-items: flex-start; border-radius: 14px; background: var(--regular-solid-bg); border: 1px solid var(--hairline); border-left: 3px solid var(--c); }
.card.shadow { opacity: .55; border-style: dashed; border-left-style: solid; }
.card.closed { opacity: .72; }
.pick { padding: 11px 0 0 8px; }
.pick input { width: 18px; height: 18px; }
.cb { flex: 1; min-width: 0; text-align: left; padding: 9px 10px; display: flex; flex-direction: column; gap: 5px; color: var(--text-primary); }
.t { font-size: 13.5px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.m { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; font-size: 12px; color: var(--text-tertiary); }
.ow { color: var(--text-secondary); }
.ag.long { color: #c2410c; font-weight: 600; }
.m .bd { padding: 1px 7px; border-radius: 8px; background: var(--field-bg); }
.m .bd.ok { background: color-mix(in srgb, #3bb98a 22%, transparent); color: var(--text-primary); }
.m .bd.me { background: #e0a030; color: #fff; }
.par { font-size: 11.5px; color: var(--text-secondary); background: var(--field-bg); border-radius: 8px; padding: 2px 7px; align-self: flex-start; }
.res { font-size: 12px; color: var(--color-error, #e5484d); }
.res.ok { color: var(--color-success, #3bb98a); }
.none { margin: 2px 4px; font-size: 12.5px; color: var(--text-tertiary); }
.err { margin: 12px 24px; padding: 12px 16px; border-radius: 14px; color: var(--color-error, #e5484d); font-size: 14px; }
.bcard .kd { align-self: flex-start; font-size: 11.5px; padding: 2px 8px; border-radius: 8px; background: color-mix(in srgb, #14a3a3 16%, transparent); color: var(--text-secondary); }
/* 칸반 | BPMN */
.seg { display: inline-flex; padding: 3px; border-radius: 19px; background: var(--field-bg); gap: 2px; }
.seg button { height: 32px; padding: 0 14px; border-radius: 16px; font-size: 13.5px; color: var(--text-secondary); }
.seg button.on { background: var(--regular-solid-bg); color: var(--text-primary); font-weight: 600; box-shadow: 0 1px 4px rgba(0 0 0 / .12); }
.links { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: -6px 0 10px; }
.nostart { margin: -4px 0 10px; font-size: 13px; color: var(--text-secondary); }
.find { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 0 0 14px; }
.find .q { flex: 1 1 240px; max-width: 420px; min-width: 0; height: 40px; border: 1px solid var(--hairline); border-radius: 20px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14.5px; padding: 0 16px; }
/* BPMN: the diagram, and the picked step's cases beside it (under it on a phone) */
.bpm { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 12px; align-items: start; }
.dia { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.dia .drawing { margin: 0; height: 200px; display: grid; place-items: center; border-radius: 18px; background: var(--field-bg); font-size: 14px; }
.dia .err { margin: 0; }
.lg { margin: 0 4px; font-size: 12.5px; color: var(--text-tertiary); }
.lg .neck { color: #d6336c; font-weight: 600; }
.tl { border-radius: 20px; padding: 12px; display: flex; flex-direction: column; gap: 8px; max-height: 620px; overflow-y: auto; }
.th { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.th b { font-size: 15px; font-weight: 600; }
.th .x { margin-left: auto; width: 26px; height: 26px; border-radius: 13px; font-size: 12px; color: var(--text-tertiary); background: var(--button-bg); }
.th .neckt { margin-left: 0; }
.tc { text-align: left; padding: 9px 11px; border-radius: 14px; background: var(--regular-solid-bg); border: 1px solid var(--hairline); display: flex; flex-direction: column; gap: 5px; color: var(--text-primary); }
.pickme { line-height: 1.5; }
.more { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--hairline); }
.mh { margin: 0 4px; font-size: 12px; color: var(--text-tertiary); }
.oc { display: flex; justify-content: space-between; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border-radius: 17px; background: var(--field-bg); font-size: 13px; color: var(--text-primary); }
.oc.on { box-shadow: inset 0 0 0 1.5px var(--ink); }
@media (max-width: 900px) { .bpm { grid-template-columns: minmax(0, 1fr); } .tl { max-height: none; } }
@media (max-width: 640px) {
  .page { top: 68px; }
  .hub { padding: 4px 16px 48px; }
  h1 { font-size: 22px; }
  .board { padding: 2px 12px 16px; }
  .bar { flex-wrap: nowrap; overflow-x: auto; margin: 0 -12px 8px; padding: 0 12px; }
  .bar select, .bar .q { flex: none; }
  .bar .q { min-width: 180px; }
  .cols { scroll-snap-type: x mandatory; margin: 0 -12px; padding: 0 12px 12px; gap: 10px; }
  .col, .col.empty { flex: 0 0 calc(100vw - 48px); max-width: none; }
}
</style>

<script setup>
// 목표 보드 (change goals-board, lane B; design openspec/changes/goals-board/design.md 「공통 약속」): the project's goals as one table — viewpoints,
// rows, levels — with this project's own words on every card, a check on each level reached, and the milestones as lines across it. It asks no server:
// board is what GET /threads/:id/board answered, and what the person does goes out as events. 계획 모드 lays the person's ops onto it with the server's
// own rules (src/goalsBoard.js · server/shared/boardOps.js) and hands them over once, at 「저장」.
//   mode 'live' | 'draft' (before the first setting: always being planned, nothing to confirm, no 「저장」 — the screen around it takes pending())
//   saving: busy goes up, then the new board comes (with saved, or busy down without failed) → the ops are done with. When it failed they stay, laid onto
//   whatever board is there by then; what no longer fits is left out and said. The same when the board changes on its own (rev).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import Icon from '../../Icon.vue'
import BoardGrid from './BoardGrid.vue'
import BoardLevel from './BoardLevel.vue'
import BoardRow from './BoardRow.vue'
import BoardInitiatives from './BoardInitiatives.vue'
import PlanBar from './PlanBar.vue'
import { provideBoard } from './ctx.js'
import { useDragCheck } from './dragCheck.js'
import { isEnglish as en } from '../../../i18n/lang.js'
import { BoardError, boardOf, findCheck } from '../../../../server/shared/boardOps.js'
import { addOp, dayOf, dragHint, dropOp, firstShown, hasLine, layOps, leftFor, levelName, lookOf, newBoardText, newLine, opFailText, renamed, sortedMilestones, warnText } from '../../../goalsBoard.js'
import '../../../styles/goals.css'
import '../../../styles/goals-board.css'

const props = defineProps({ board: { type: Object, required: true }, mode: { type: String, default: 'live' }, busy: Boolean, failed: { type: Object, default: null } })
const emit = defineEmits(['save', 'check', 'source', 'dirty', 'close'])

const root = ref(null), grid = ref(null)
const draft = computed(() => props.mode === 'draft')
const canPlan = computed(() => draft.value || !!props.board.canPlan)
const owner = computed(() => !!props.board.canEdit)
const planning = ref(false)
const plan = computed(() => canPlan.value && (draft.value || planning.value))
const err = ref(''), note = ref(''), said = ref('')
const tell = (t) => { said.value = ''; nextTick(() => { said.value = t }) }

// ---- the person's ops ----
const ops = shallowRef([])
const laid = computed(() => layOps(props.board, ops.value, { owner: owner.value }))
// (on a draft the bar lies over the board only once it has something to say: the buttons are the screen's around it)
const barred = computed(() => plan.value && (!draft.value || laid.value.changes.length > 0 || !!props.failed))
const whole = computed(() => laid.value.board)
const text = (c) => (en ? c.en : c.ko)
watch(() => ops.value.length > 0, (d) => emit('dirty', d))
function add(x) {
  err.value = ''; note.value = ''
  try {
    let next = ops.value
    for (const op of [x].flat()) next = addOp(props.board, next, op, { owner: owner.value })
    ops.value = next
    const last = laid.value.changes.at(-1)
    tell(last ? text(last) : en ? 'Back as it was' : '고치기 전으로 돌아왔어요')
    return true
  } catch (e) { if (!(e instanceof BoardError)) throw e; err.value = opFailText(e.code, en); return false }
}
// what a list of ops was, in words, for those that could not be laid
function leftOut(dropped, words) { return dropped.map((d) => `${words.get(d.op) || ''}${words.get(d.op) ? ' — ' : ''}${opFailText(d.code, en)}`) }
const wordsNow = () => new Map(laid.value.changes.map((c) => [laid.value.ops[c.i], text(c)]))
const out = ref([])
function relay(board, old) {
  if (!ops.value.length) return
  const words = wordsOf(old), r = layOps(board, ops.value, { owner: owner.value })
  out.value = leftOut(r.dropped, words)
  ops.value = r.ops
  note.value = newBoardText(r.ops.length, en)
}
const wordsOf = (old) => { const r = layOps(old, ops.value, { owner: owner.value }); return new Map(r.changes.map((c) => [r.ops[c.i], text(c)])) }
function drop(i) {
  const words = wordsNow(), r = layOps(props.board, ops.value.filter((_, k) => k !== i), { owner: owner.value })
  err.value = ''; out.value = leftOut(r.dropped, words); ops.value = r.ops
  tell(en ? 'Taken back' : '되돌렸어요')
}
function start() { planning.value = true; err.value = ''; note.value = ''; out.value = []; nextTick(() => root.value?.querySelector('[data-test="board-bar"]')?.scrollIntoView({ block: 'nearest' })) }
function cancel() { ops.value = []; planning.value = false; err.value = ''; note.value = ''; out.value = []; adding.value = false; back() }
const back = () => nextTick(() => root.value?.querySelector('[data-test="board-plan"]')?.focus({ preventScroll: true }))

// ---- saving ----
// (watched before the next drawing, never prop by prop: board, busy and failed that change together are read together)
let sending = null        // { rev, board: the one the ops lay on } while a save is out
let waited = false        // busy was seen up
function save() { if (!ops.value.length || props.busy) return; err.value = ''; note.value = ''; out.value = []; sending = { board: props.board }; waited = false; emit('save', pending()) }
function done() { sending = null; ops.value = []; planning.value = false; tell(en ? 'Saved' : '저장했어요'); back() }
watch(() => [props.board, props.busy, props.failed], ([board, busy, failed], [was]) => {
  if (sending) {
    waited ||= busy
    if (board !== sending.board && board.saved && board.rev !== sending.board.rev) return done()
    if (busy || (!waited && !failed)) return
    const { board: old } = sending
    if (!failed && board.rev !== old.rev) return done()
    sending = null
    if (board.rev !== old.rev) relay(board, old)
  } else if (board !== was && board.rev !== was.rev) relay(board, was)
})
const failText = computed(() => (props.failed ? props.failed.message || opFailText(props.failed.code, en) : ''))

// ---- what is looked at ----
const of = ref(null)
watch(whole, (b) => { if (of.value && !b.initiatives.some((i) => i.id === of.value)) of.value = null })
const b = computed(() => (of.value ? boardOf(whole.value, of.value) : whole.value))
const open = ref(null)            // { wire, n } — n 0: the row itself
const wireNow = (id) => b.value.wires.find((w) => w.id === id)
function show(wire, n = 1, { focus = false } = {}) {
  const was = open.value
  open.value = wire ? { wire, n } : null
  if (!wire && was) return grid.value?.focusCell(was.wire, was.n)
  nextTick(() => { root.value?.querySelector('[data-test="board-panel"]')?.scrollIntoView({ block: 'nearest' }); if (focus) grid.value?.focusCell(wire, n) })
}
// (a checkpoint moved from its open card: the card it went to opens, and the keyboard stays on it)
function follow(id, { wire, level }) {
  open.value = { wire, n: level }
  nextTick(() => { const g = root.value?.querySelector(`.pn [data-chk="${CSS.escape(id)}"] [data-grip]`); g?.focus({ preventScroll: true }); g?.scrollIntoView({ block: 'nearest' }) })
}
const picked = ref(null)         // the milestones the person chose to see (null: the first ones)
const lines = computed(() => sortedMilestones(whole.value))
const shown = computed(() => (picked.value || firstShown(whole.value)).filter((id) => lines.value.some((m) => m.id === id)))
// (a phone has room for three between its cards: one more, and the one chosen first goes)
const look = (id) => { picked.value = [...shown.value.filter((x) => x !== id), id].slice(narrow.value ? -3 : 0) }
const flip = (id) => { if (shown.value.includes(id)) picked.value = shown.value.filter((x) => x !== id); else look(id) }
function drawLine(m) { if (add(newLine(whole.value, m.id))) look(m.id) }
const chips = ref(true)
const adding = ref(false)        // the initiatives' own list is open
const warnsAt = (wire, l) => whole.value.warnings.some((x) => x.wire === wire && ((x.kind === 'empty_level' && x.level === l.n && !of.value) || l.checks.some((c) => c.id === x.check)))
const warnings = computed(() => b.value.warnings.map((x) => { const at = x.check ? findCheck(whole.value, x.check) : null, w = whole.value.wires.find((r) => r.id === x.wire); return { x, wire: x.wire, n: at?.level.n || x.level, at: `${w?.title} · ${levelName(w, at?.level.n || x.level, en)}`, text: at?.check.text || '' } }))
const COLORS = ['#0a6b5e', '#8a3b12', '#4b3fb5', '#9b1c5a', '#1c5f9e', '#5d6b12', '#7a3f8f', '#8b5a00', '#2f6b2f', '#a03030', '#3c5a78', '#6a4a3a']
const badge = (id) => { const i = whole.value.initiatives.findIndex((x) => x.id === id); return { n: i + 1, title: whole.value.initiatives[i]?.title || '', color: COLORS[Math.max(0, i) % COLORS.length] } }

const { drag, pick, giveUp } = useDragCheck({ root, drop: (d) => { const op = dropOp(b.value, d.id, d); if (op) add(op) } })
const dragTo = computed(() => { const d = drag.value; if (!d?.wire) return ''; const w = whole.value.wires.find((x) => x.id === d.wire); return `${w.title} · ${levelName(w, d.level, en)}` })
watch(plan, (p) => { if (!p) giveUp() })

// ---- the width ----
const narrow = ref(false)
let watcher = null
onMounted(() => { const fit = () => { narrow.value = root.value.clientWidth < 720 }; fit(); watcher = new ResizeObserver(fit); watcher.observe(root.value) })
onBeforeUnmount(() => watcher?.disconnect())
function onEsc(e) {
  if (e.isComposing) return
  if (open.value) { e.preventDefault(); e.stopPropagation(); show(null) } else if (!ops.value.length) emit('close')
}

function pending() { return JSON.parse(JSON.stringify(ops.value)) }
// ops from elsewhere (말로 고치기 · 다시 읽기), onto what the person changed already → { laid, left: why each of the others could not be }
function propose(more) {
  if (!canPlan.value) return { laid: 0, left: [] }
  const all = [...ops.value, ...renamed(Array.isArray(more) ? more : [], ops.value)], r = layOps(props.board, all, { owner: owner.value })
  if (!plan.value) start()
  err.value = ''
  const n = r.ops.length - ops.value.length
  ops.value = r.ops; out.value = leftOut(r.dropped, new Map())
  note.value = n > 0 ? (en ? `${n} change${n > 1 ? 's' : ''} added. Nothing is saved yet.` : `${n}가지를 더했어요. 아직 저장하지 않았어요.`) : ''
  tell(note.value)
  return { laid: n, left: out.value }
}
// what a reading found (다시 읽기), those chosen of it: [{ key, op }] — put in under what the person changed, and in place of those put in before
const brought = shallowRef([])
function lay(items) {
  const mine = items.map(({ key, op }) => ({ key, op: JSON.parse(JSON.stringify(op)) })), old = new Set(brought.value.map((x) => x.op))
  const r = layOps(props.board, [...mine.map((x) => x.op), ...ops.value.filter((o) => !old.has(o))], { owner: owner.value })
  if (mine.length && !plan.value) start()
  err.value = ''; note.value = ''
  brought.value = mine; ops.value = r.ops; out.value = leftOut(r.dropped, new Map())
}
// (one the person changed further is one op with theirs: it still stands)
const within = (o, x) => x === o || (x.op === o.op && Object.keys(o).every((k) => JSON.stringify(x[k]) === JSON.stringify(o[k])))
const held = computed(() => brought.value.filter(({ op }) => ops.value.some((x) => within(op, x))).map((x) => x.key))
defineExpose({ propose, pending, lay, held })
provideBoard({ b, whole, en, plan, draft, owner, narrow, busy: computed(() => props.busy), add, badge, pick, drag, open, show, follow, of, warnsAt, act: (c, action) => emit('check', { check: c.id, action }), source: (ev) => emit('source', ev) })
</script>

<template>
  <div ref="root" class="pgl-goals pgb" :class="{ nar: narrow, planning: plan, dragging: !!drag }" data-test="project-board" :data-plan="plan" :data-holds-escape="open || drag || ops.length ? '' : undefined" @keydown.esc="onEsc">
    <p class="sr" role="status" aria-live="polite" data-no-i18n data-test="board-said">{{ said }}</p>
    <div class="top">
      <div v-if="whole.initiatives.length > 1" class="tabs" role="group" aria-label="과제별로 보기" data-test="board-tabs"><button type="button" class="tab press" :aria-pressed="!of" data-test="board-tab" @click="of = null">전체</button><button v-for="i in whole.initiatives" :key="i.id" type="button" class="tab press" :aria-pressed="of === i.id" data-no-i18n data-test="board-tab" :data-id="i.id" @click="of = of === i.id ? null : i.id"><i class="bdg" :style="{ '--c': badge(i.id).color }" aria-hidden="true">{{ badge(i.id).n }}</i>{{ i.title }}</button></div>
      <div v-if="lines.length" class="mss" role="group" aria-label="마일스톤 선" data-test="board-milestones"><template v-for="m in lines" :key="m.id"><button v-if="hasLine(whole, m)" type="button" class="ms press" :aria-pressed="shown.includes(m.id)" data-no-i18n data-test="board-milestone" :data-id="m.id" @click="flip(m.id)"><i class="sw" :class="`lk${lookOf(whole, m.id)}`" aria-hidden="true" /><b>{{ m.title }}</b><span>{{ dayOf(m.end || m.date, whole, en) }}</span><span class="lf">{{ m.done ? (en ? 'Done' : '끝남') : leftFor(b, m.id) ? (en ? `${leftFor(b, m.id)} rows to go` : `${leftFor(b, m.id)}줄 남음`) : en ? 'Ready' : '모두 갖춤' }}</span></button>
        <span v-else class="ms off"><b data-no-i18n>{{ m.title }}</b><span data-no-i18n>{{ dayOf(m.end || m.date, whole, en) }}</span><button v-if="plan" type="button" class="ln" data-test="board-line-new" :data-id="m.id" @click="drawLine(m)">선 긋기</button><span v-else>선 없음</span></span></template></div>
      <span class="tls"><button v-if="plan" type="button" class="b press" :aria-expanded="adding" data-test="board-initiatives-open" @click="adding = !adding">과제 고치기</button>
      <button v-if="plan && !narrow" type="button" class="b press" :aria-pressed="chips" data-test="board-chips" @click="chips = !chips">{{ chips ? '확인할 것 접기' : '확인할 것 펼치기' }}</button>
      <button v-if="canPlan && !plan" type="button" class="b go press" :disabled="busy" data-test="board-plan" @click="start"><Icon name="edit" :size="14" /><span>계획 고치기</span></button></span>
    </div>
    <slot name="say" />
    <BoardInitiatives v-if="plan ? adding : of" />
    <p v-if="err || (failText && !busy)" class="bad msg" role="alert" data-test="board-error" data-no-i18n>{{ err || failText }}</p>
    <p v-if="note" class="msg nt" role="status" data-test="board-note" data-no-i18n>{{ note }}</p>
    <div v-if="out.length" class="msg nt" role="alert" data-test="board-left-out"><b>반영하지 못한 것</b><ul data-no-i18n><li v-for="(t, i) in out" :key="i">{{ t }}</li></ul></div>

    <BoardGrid ref="grid" :shown="shown" :chips="plan && chips">
      <template #default="{ wire, n }"><BoardLevel v-if="n && wireNow(wire.id)?.levels[n - 1]" :wire="wire" :level="wire.levels[n - 1]" /><BoardRow v-else :wire="wire" /></template>
    </BoardGrid>
    <p class="lg"><span class="k"><i class="mk on"><Icon name="check" :size="11" /></i><span>이룬 단계</span></span><span class="k"><i class="mk nw" /><span>진행 중인 단계</span></span><span v-if="whole.initiatives.length && !of" class="k"><i class="bdg" :style="{ '--c': COLORS[0] }">1</i><span>그 과제가 지금 있는 단계</span></span><span v-if="b.wires.some((w) => w.asks)" class="k"><i class="ai">✦</i><span>근거를 찾음 · 주인이 확인</span></span><span v-if="plan && !barred" data-no-i18n data-test="board-hint">{{ dragHint(en) }}</span></p>

    <details v-if="warnings.length" class="wl" data-test="board-warnings"><summary><Icon name="alert" :size="14" /><span data-no-i18n>{{ en ? `${warnings.length} to look at` : `살펴볼 것 ${warnings.length}가지` }}</span></summary>
      <ul data-no-i18n><li v-for="(x, i) in warnings" :key="i"><button type="button" class="ln" data-test="board-warning" @click="show(x.wire, x.n, { focus: true })">{{ x.at }}</button><span><template v-if="x.text">{{ x.text }} — </template>{{ warnText(x.x, whole, en) }}</span></li></ul></details>

    <PlanBar v-if="barred" :changes="laid.changes" :leveled="laid.leveled" :failed="failed" @save="save" @cancel="cancel" @drop="drop" />
    <div v-if="$slots.people || $slots.history" class="more"><slot name="people" /><slot name="history" /></div>
    <Teleport to="body"><div v-if="drag" class="pgl-goals pgb-ghost" aria-hidden="true" data-no-i18n :style="{ left: `${drag.x}px`, top: `${drag.y}px` }"><b v-if="dragTo">{{ dragTo }}</b>{{ drag.text }}</div></Teleport>
  </div>
</template>

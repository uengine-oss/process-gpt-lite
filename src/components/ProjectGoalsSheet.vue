<script setup>
// 프로젝트 목표, all of it (2026-12-26 change project-goals-alignment): the wires as an abacus — three viewpoints, a row per wire, a bead per
// level: reached at the left, to come at the right, the ring on the level the next milestone wants — the pressed wire's checkpoints beside it
// (on a phone: under its row), then the goals with their numbers, then what changed. Mounted in App.vue (app.goalsOpen {threadId, view, wire}):
// the panel's group, the pile's box and a chip in the room open the same one. The owner changes things; everyone of the project reads.
// view 'interview' · 'draft': the questions, or a first set to look over (goals/GoalsInterview.vue) — then this sheet's place is the panel's.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import SheetShell from './goals/SheetShell.vue'
import WireBeads from './goals/WireBeads.vue'
import WireDetail from './goals/WireDetail.vue'
import GoalForm from './goals/GoalForm.vue'
import GoalLine from './goals/GoalLine.vue'
import Stakeholders from './goals/Stakeholders.vue'
import GoalsInterview from './goals/GoalsInterview.vue'
import { provideGoals } from './goals/ctx.js'
import { useApp } from '../stores/app.js'
import { blocksOf, viewName, rowLabel, firstRow, moveRow, isEmpty, msDay, docOf, withGoal, withoutGoal, kpiAsks, kpiText } from '../goals.js'

const app = useApp()
const threadId = app.goalsOpen.threadId
const close = () => { if (app.goalsOpen?.threadId === threadId) app.goalsOpen = null }
const { s, rows, canEdit, busy, err, said, run, canGo, go, en } = provideGoals(threadId, { close })
const view = computed(() => app.goalsOpen?.view || 'sheet')
const draft = computed(() => (view.value === 'draft' && s.value?.draft && typeof s.value.draft === 'object' ? s.value.draft : null))
const asking = computed(() => ['interview', 'draft'].includes(view.value))
const blocks = computed(() => blocksOf(rows.value))
const next = computed(() => s.value?.next?.milestone || null)
// (a phone: the detail opens under its row)
const narrow = window.matchMedia('(max-width: 760px)')
const phone = ref(narrow.matches)
const onNarrow = (e) => { phone.value = e.matches }
narrow.addEventListener('change', onNarrow)
onBeforeUnmount(() => narrow.removeEventListener('change', onNarrow))

const sel = ref(app.goalsOpen.wire || null)
const row = computed(() => rows.value.find((r) => r.id === sel.value) || null)
const body = ref(null)
const rowEl = (id) => body.value?.querySelector(`[data-row="${id}"]`)
const intoView = () => nextTick(() => setTimeout(() => rowEl(sel.value)?.scrollIntoView({ block: phone.value ? 'start' : 'nearest' }), 60))
// what the sheet opens on: the wire pressed, else the one that waits for a word (on a phone nothing opens by itself unless it was asked for)
watch(rows, (list) => { if (!row.value && list.length && (!phone.value || app.goalsOpen?.wire)) sel.value = firstRow(list)?.id || null }, { immediate: true })
onMounted(async () => { await app.loadGoals(threadId); if (app.goalsOpen?.wire) intoView() })
function press(id) { sel.value = phone.value && sel.value === id ? null : id; if (sel.value && phone.value) intoView() }
function onKeys(e) {
  const id = e.target?.dataset?.row
  const to = id && moveRow(blocks.value.flatMap((b) => b.rows.map((r) => r.id)), id, e.key)
  if (!to) return
  e.preventDefault()
  rowEl(to)?.focus()
  if (!phone.value) sel.value = to
}

// ---- the goals ----
const editing = ref(null)        // a goal's id, 'new', or null
const milestones = computed(() => s.value?.milestones || [])
const max = computed(() => s.value?.rules?.maxGoals || 5)
async function put(doc) { if (await run('goal', () => app.saveGoals(threadId, { doc, baseId: s.value.id }), '저장하지 못했어요')) editing.value = null }
const saveGoal = (g) => put(withGoal(docOf(s.value), g))
const removeGoal = (g) => put(withoutGoal(docOf(s.value), g.id))
const kpi = (g, action) => run(`${g.id}:${action}`, () => app.goalKpi(threadId, g.id, action), '바꾸지 못했어요')

// ---- what changed ----
const when = (at) => new Date(at).toLocaleString(en ? 'en-US' : 'ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const revert = (h) => run(`h:${h.id}`, () => app.revertGoals(threadId, { rowId: h.id }), '되돌리지 못했어요')
</script>

<template>
  <GoalsInterview v-if="asking && s" :draft="draft" @done="app.goalsOpen = { threadId, view: 'sheet', wire: null }" @close="close" />
  <SheetShell v-else title="목표" lead="퍼센트가 아니라, 무엇까지 갖췄는지로 봐요" :w="1000" @close="close">
    <p v-if="!s" class="note" role="status"><span class="spin" />불러오고 있어요…</p>
    <p v-else-if="isEmpty(s) && s.blocked" class="note" data-no-i18n data-test="goals-sheet-blocked">{{ s.blocked }}</p>
    <p v-else-if="isEmpty(s)" class="note" data-test="goals-sheet-empty">아직 정한 목표가 없어요.</p>
    <div v-else ref="body" class="a2">
      <p class="sr" role="status" aria-live="polite" data-test="goals-said" data-no-i18n>{{ said }}</p>
      <p v-if="err" class="bad top" role="alert" data-test="goals-error">{{ err }}</p>
      <div class="acol">
        <div class="abacus" :class="{ en }" data-test="goals-abacus" @keydown="onKeys">
          <section v-for="b in blocks" :key="b.view" :aria-label="viewName(b.view, en)"><h5 data-no-i18n>{{ viewName(b.view, en) }}</h5>
            <div v-for="r in b.rows" :key="r.id" class="wb" :class="{ on: sel === r.id }">
              <button class="wr press" :class="r.status" :data-row="r.id" :data-status="r.status" :data-level="r.level" :aria-expanded="sel === r.id" :aria-label="rowLabel(r, en)" data-no-i18n data-test="abacus-row" @click="press(r.id)">
                <span class="wn">{{ r.title }}</span><WireBeads :row="r" />
                <span class="wl"><span data-test="abacus-level">{{ r.levelName || (en ? 'Not started' : '첫 단계 전') }}</span><small v-if="r.status === 'stuck'" class="stk"><Icon name="alert" :size="12" />{{ en ? 'Stuck' : '멈춤' }}</small><small v-if="r.asks" class="ai">✦ {{ r.asks }}</small></span></button>
              <WireDetail v-if="phone && sel === r.id" :row="r" under />
            </div></section>
          <p class="lg"><span class="k"><i class="bd on" />이룬 단계</span><span v-if="next" class="k"><i class="bd want" /><span data-no-i18n>{{ en ? `wanted by ${msDay(next, { today: s.today, en })} ${next.title}` : `${msDay(next, { today: s.today })} ${next.title}까지 필요한 단계` }}</span></span></p>
        </div>

        <h4 class="gh"><span>이루려는 것</span> <small>{{ s.goals.length }}</small></h4>
        <template v-for="g in s.goals" :key="g.id">
          <GoalForm v-if="editing === g.id" :goal="g" :milestones="milestones" :busy="!!busy" @save="saveGoal" @cancel="editing = null" @remove="removeGoal" />
          <div v-else class="gr" data-test="goal" :data-id="g.id">
            <div class="g1"><GoalLine :goal="g" :milestones="milestones" /><button v-if="canEdit" class="ln ed" data-test="goal-edit" @click="editing = g.id; err = ''"><span>고치기</span><span class="sr" data-no-i18n>{{ g.title }}</span></button></div>
            <div v-if="kpiAsks(g)" class="kp" data-test="goal-kpi-ask">
              <p class="quote"><b data-no-i18n>{{ en ? `Is it ${kpiText(g.kpi.proposed.now, g.kpi.unit)} now?` : `지금은 ${kpiText(g.kpi.proposed.now, g.kpi.unit)}인가요?` }}</b><span v-if="g.kpi.proposed.evidence?.text" class="q" data-no-i18n>“{{ g.kpi.proposed.evidence.text }}”</span><span v-else-if="g.kpi.proposed.evidence?.ownerOnly" class="q" data-test="goal-kpi-owner-mail">메일에서 찾은 근거 — 주인만 열 수 있어요</span>
                <button v-if="canGo(g.kpi.proposed.evidence)" class="ln" @click="go(g.kpi.proposed.evidence)">말한 곳 보기</button></p>
              <div class="acts"><template v-if="canEdit"><button class="b press" :disabled="!!busy" data-test="goal-kpi-reject" @click="kpi(g, 'reject')">아니에요</button><button class="b go press" :disabled="!!busy" data-test="goal-kpi-confirm" @click="kpi(g, 'confirm')">확인</button></template><small v-else class="q">주인이 확인해요</small></div>
            </div>
          </div>
        </template>
        <GoalForm v-if="editing === 'new'" :milestones="milestones" :busy="!!busy" ok="더하기" @save="saveGoal" @cancel="editing = null" />
        <button v-else-if="canEdit && s.goals.length < max" class="b press add" data-test="goal-add" @click="editing = 'new'; err = ''"><Icon name="plus" :size="13" />목표 더하기</button>
        <Stakeholders />
        <p v-if="!canEdit" class="note ro" data-test="goals-readonly"><span v-if="s.blocked" data-no-i18n>{{ s.blocked }}</span><span v-else>주인이 확인하고 고쳐요. 읽기만 할 수 있어요.</span></p>

        <details v-if="s.history?.length" class="hs" data-test="goals-history"><summary>바뀐 기록</summary>
          <ol><li v-for="h in s.history" :key="h.id" data-test="goals-history-item"><div><span class="hw">{{ h.by === 'assistant' ? 'AI' : '사람' }}</span> <time :datetime="h.at" data-no-i18n>{{ when(h.at) }}</time><p data-no-i18n>{{ h.text }}</p></div>
            <button v-if="h.revertable && canEdit" class="b press" :disabled="!!busy" data-test="goals-revert" @click="revert(h)">되돌리기</button></li></ol></details>
      </div>
      <WireDetail v-if="!phone && row" :key="row.id" :row="row" class="side" />
    </div>
  </SheetShell>
</template>

<style scoped>
.a2 { position: relative; display: grid; grid-template-columns: minmax(0, 470px) minmax(0, 1fr); gap: 0 24px; align-items: start; }
.bad.top { grid-column: 1 / -1; margin-bottom: 10px; }
.acol { min-width: 0; }
.side { min-height: 100%; border-left: 1px solid var(--hairline); padding-left: 22px; }
h5 { margin: 12px 8px 2px; font-size: 12.5px; font-weight: 600; color: var(--g-soft); }
section:first-child h5 { margin-top: 0; }
.wb { border-radius: 14px; }
.wb.on { background: var(--field-bg); }
.wr { width: 100%; display: flex; align-items: center; gap: 12px; min-height: 40px; padding: 4px 10px; border-radius: 14px; text-align: left; color: var(--text-primary); }
@media (hover: hover) { .wr:hover { background: var(--field-bg); } }
.wn { flex: none; width: 78px; font-size: 14px; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
.en .wn { width: 98px; }
.wl { flex: 1; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 0 7px; font-size: 14px; line-height: 1.3; }
.wl small { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 600; }
.stuck .wl { color: var(--g-stuck); font-weight: 600; }
.wl .ai { color: var(--g-ai); }
.lg { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 10px 10px 2px; font-size: 12.5px; color: var(--g-soft); }
.k { display: inline-flex; align-items: center; gap: 8px; }
.bd { flex: none; width: 10px; height: 14px; box-sizing: border-box; border-radius: 5px; border: 1.5px solid var(--g-rim); }
.bd.on { background: var(--ink); border-color: var(--ink); }
.bd.want { outline: 2px solid var(--g-ring); outline-offset: 1.5px; margin: 0 2px; }
.gh { margin: 20px 8px 4px; font-size: 14.5px; font-weight: 600; }
.gh small { font-weight: 400; color: var(--g-soft); }
.gr { padding: 10px 8px; border-top: 1px solid var(--hairline); }
.g1 { display: flex; align-items: flex-start; gap: 10px; }
.g1 > :first-child { flex: 1; }
.ed { flex: none; font-size: 13px; }
.kp .quote b { display: block; font-weight: 600; }
.kp .q { font-size: 12.5px; color: var(--g-soft); }
.kp .quote .q { display: block; }
.add { margin: 6px 8px 0; }
.ro { margin: 10px 8px 0; }
.hs { margin: 16px 8px 0; }
.hs summary { cursor: pointer; padding: 8px 0; font-size: 13px; color: var(--g-soft); }
.hs ol { list-style: none; margin: 0; padding: 0; }
.hs li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--hairline); font-size: 12.5px; color: var(--g-soft); }
.hs li > div { flex: 1; min-width: 0; }
.hs p { margin: 2px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--text-primary); overflow-wrap: anywhere; }
.hw { font-weight: 600; }
@media (max-width: 760px) {
  .a2 { display: block; }
  .wr { min-height: 48px; gap: 10px; padding: 4px 8px; }
  .wn { width: 68px; font-size: 13.5px; }
  .en .wn { width: 88px; font-size: 13px; }
  .wl { font-size: 13px; }
  h5 { margin-left: 4px; }
}
</style>

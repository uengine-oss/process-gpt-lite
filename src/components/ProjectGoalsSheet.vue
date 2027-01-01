<script setup>
// 프로젝트 목표, all of it: the board (goals/board/ProjectBoard.vue — change goals-board) — viewpoints, rows, levels, the milestones as lines across it —
// with what the board does not do itself put into it: 말로 고치기 (BoardSay), 자료 다시 읽기 (GoalsReread, the owner's), who keeps the plan (BoardPlanners), what changed (BoardHistory); below it
// the goals with their numbers, who has to be satisfied, and skills for a row that is short of its next milestone (WireSkills). The board asks no
// server: what it wants done comes here and goes through the store. Mounted in App.vue (app.goalsOpen {threadId, view, wire, ops — changes to look at}): the panel's group, the
// pile's box and a chip in the room open the same one. The owner changes things, a person given the plan changes the plan; everyone of the project reads.
// Nothing set yet: its owner gets the board all the same, to write the first goals on — empty, or with the draft the AI found before (view 'first':
// goals/GoalsInterview.vue). view 'interview': the work that makes a draft, as it stands (the panel's 「준비하고 있어요」).
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import SheetShell from './goals/SheetShell.vue'
import ProjectBoard from './goals/board/ProjectBoard.vue'
import BoardSay from './goals/BoardSay.vue'
import BoardPlanners from './goals/BoardPlanners.vue'
import BoardHistory from './goals/BoardHistory.vue'
import GoalsReread from './goals/GoalsReread.vue'
import WireSkills from './goals/WireSkills.vue'
import GoalForm from './goals/GoalForm.vue'
import GoalLine from './goals/GoalLine.vue'
import Stakeholders from './goals/Stakeholders.vue'
import GoalsInterview from './goals/GoalsInterview.vue'
import { provideGoals } from './goals/ctx.js'
import { useApp } from '../stores/app.js'
import { isEmpty, docOf, withGoal, withoutGoal, kpiAsks, kpiText, todoRows, shutText, leveledText, githubUrl, repoOf } from '../goals.js'

const app = useApp()
const threadId = app.goalsOpen.threadId
const close = () => { if (app.goalsOpen?.threadId === threadId) app.goalsOpen = null }

// ---- leaving with changes not saved: asked once, in the sheet ----
const dirty = ref(false)
const leaving = ref(null)        // what was about to happen
const stay = ref(null)
function leave(fn) { if (!dirty.value) return fn(); leaving.value = fn; nextTick(() => stay.value?.focus()) }
const goOn = () => { const fn = leaving.value; leaving.value = null; fn() }
const shut = () => { if (leaving.value) leaving.value = null; else leave(close) }

const { s, rows, canEdit, busy, err, said, run, canGo, go, en } = provideGoals(threadId, { close, leave })
const view = computed(() => app.goalsOpen?.view || 'sheet')
const asking = computed(() => ['interview', 'first'].includes(view.value))
// (kept as the view: the goals being set from elsewhere meanwhile does not take the board from under the person's hands — the screen there says so)
watch(s, (x) => { if (x?.canEdit && isEmpty(x) && view.value === 'sheet') app.goalsOpen = { ...app.goalsOpen, view: 'first' } }, { immediate: true })

// ---- the board ----
const board = computed(() => app.boards[threadId])
const grid = ref(null)
const working = ref(false)       // a save, a check or an undo of the board on its way
const failed = ref(null)         // {code, at, message}
const lost = ref('')             // the board could not be read
let spoken = null                // the changes on the board, when words alone made them
async function read() { lost.value = ''; try { await app.loadBoard(threadId) } catch (e) { if (!board.value) lost.value = e.message || '보드를 불러오지 못했어요. 다시 해 주세요.' } }
// one at a time; what went wrong goes to the board, which says it where the change is
async function act(fn) {
  if (working.value) return null
  working.value = true; failed.value = null; err.value = ''
  try { return await fn() } catch (e) {
    // (someone was quicker, or this person may not any more: the board as it is now first, so that the changes are laid onto that one)
    if ([403, 404, 409].includes(e.status)) await read()
    failed.value = { code: e.code || '', at: e.data?.at ?? null, message: e.message || '저장하지 못했어요. 다시 해 주세요.' }
    return null
  } finally { working.value = false }
}
const propose = (ops) => {
  const alone = !grid.value.pending().length || spoken !== null && spoken === JSON.stringify(grid.value.pending())
  const r = grid.value.propose(ops)
  spoken = alone ? JSON.stringify(grid.value.pending()) : null
  return r
}
const reread = ref(null)
const save = (ops) => act(async () => {
  const via = spoken === JSON.stringify(ops) ? 'words' : grid.value.held.length && grid.value.held.length === ops.length ? 'reread' : 'screen'
  const r = await app.saveBoard(threadId, { rev: board.value.rev, ops, via })
  spoken = null; reread.value?.saved()
  return r
})
const check = ({ check: id, action }) => act(async () => {
  const r = await app.goalCheck(threadId, id, action)
  await app.loadBoard(threadId)
  const w = r?.leveled && board.value?.wires.find((x) => x.id === (r.leveled.wire?.id || r.leveled.wire))
  if (w) said.value = leveledText(w.title, w.levels[w.level - 1]?.name || (en ? 'not started' : '첫 단계 전'), r.leveled.to > r.leveled.from, en)
})
const undo = (h) => act(async () => { if (h.kind === 'plan') return app.revertBoard(threadId, { changeId: h.id }); await app.revertGoals(threadId, { rowId: h.id }); return app.loadBoard(threadId) })
// (a change of anyone's: the goals, the milestones and the people are all on the board)
watch(() => [app.goalsTick[threadId], app.milestonesTick[threadId], app.membersTick[threadId]], () => { if (!asking.value) { read(); app.loadGoals(threadId) } })
watch(asking, (a) => { if (!a) read() })
onMounted(async () => {
  await Promise.all([app.loadGoals(threadId), asking.value ? null : read()])
  // (a card in the room: what it would change, on the board)
  const brought = app.goalsOpen?.ops
  if (brought?.length) nextTick(() => grid.value && propose(brought))
  if (app.goalsOpen?.wire) setTimeout(() => document.querySelector(`[data-test="goals-sheet"] [data-row="${CSS.escape(app.goalsOpen?.wire || '')}"]`)?.scrollIntoView({ block: 'center' }), 60)
})

// ---- the goals ----
const editing = ref(null)        // a goal's id, 'new', or null
const milestones = computed(() => s.value?.milestones || [])
const max = computed(() => s.value?.rules?.maxGoals || 5)
const put = async (doc) => { if (await run('goal', () => app.saveGoals(threadId, { doc, baseId: s.value.id }), '저장하지 못했어요')) { editing.value = null; read() } }
const saveGoal = (g) => put(withGoal(docOf(s.value), g))
const removeGoal = (g) => put(withoutGoal(docOf(s.value), g.id))
const kpi = (g, action) => run(`${g.id}:${action}`, () => app.goalKpi(threadId, g.id, action), '바꾸지 못했어요').then((r) => { if (r) read() })

// ---- skills for a row that is short of what the next milestone wants ----
const short = computed(() => todoRows(rows.value))
const sel = ref(app.goalsOpen.wire || null)
const row = computed(() => short.value.find((r) => r.id === sel.value) || short.value.find((r) => r.status === 'stuck') || null)
const used = computed(() => rows.value.filter((r) => r.wire.practices?.length))
</script>

<template>
  <GoalsInterview v-if="asking && s" :board="view === 'first'" @done="app.goalsOpen = { threadId, view: 'sheet', wire: null }" @close="close" />
  <SheetShell v-else title="목표" lead="퍼센트가 아니라, 무엇까지 갖췄는지로 봐요" :w="1320" tall :locked="working" @close="shut">
    <p v-if="lost" class="note"><span class="bad" role="alert" data-test="goals-board-lost">{{ lost }}</span> <button type="button" class="ln" @click="read">다시 하기</button></p>
    <p v-else-if="!s || board === undefined" class="note" role="status"><span class="spin" />불러오고 있어요…</p>
    <p v-else-if="isEmpty(s) || !board || board.empty" class="note" data-test="goals-sheet-empty">아직 정한 목표가 없어요.</p>
    <div v-else class="all">
      <p class="sr" role="status" aria-live="polite" data-test="goals-said" data-no-i18n>{{ said }}</p>
      <ProjectBoard ref="grid" :board="board" mode="live" :busy="working" :failed="failed" @save="save" @check="check" @source="go" @dirty="dirty = $event" @close="shut">
        <template v-if="board.canPlan" #say><BoardSay :board="board" :ops="() => grid?.pending() || []" :busy="working" :propose="propose" />
          <GoalsReread v-if="canEdit" ref="reread" :board="board" :held="grid?.held || []" :busy="working" :lay="(x) => grid.lay(x)" @ops="(x) => grid.propose(x)" @milestone="read" /></template>
        <template #people><BoardPlanners :board="board" :busy="working" /></template>
        <template #history><BoardHistory :list="board.history" :busy="working" @undo="undo" /></template>
      </ProjectBoard>
      <p v-if="err" class="bad" role="alert" data-test="goals-error">{{ err }}</p>
      <div class="two">
        <section>
          <h4><span>이루려는 것</span> <small>{{ s.goals.length }}</small></h4>
          <template v-for="g in s.goals" :key="g.id">
            <GoalForm v-if="editing === g.id" :goal="g" :milestones="milestones" :busy="!!busy" @save="saveGoal" @cancel="editing = null" @remove="removeGoal" />
            <div v-else class="gr" data-test="goal" :data-id="g.id">
              <div class="g1"><GoalLine :goal="g" :milestones="milestones" /><button v-if="canEdit" class="ln ed" data-test="goal-edit" @click="editing = g.id; err = ''"><span>고치기</span><span class="sr" data-no-i18n>{{ g.title }}</span></button></div>
              <div v-if="kpiAsks(g)" class="kp" data-test="goal-kpi-ask">
                <p class="quote"><b data-no-i18n>{{ en ? `Is it ${kpiText(g.kpi.proposed.now, g.kpi.unit)} now?` : `지금은 ${kpiText(g.kpi.proposed.now, g.kpi.unit)}인가요?` }}</b><span v-if="g.kpi.proposed.evidence?.text" class="q" data-no-i18n>“{{ g.kpi.proposed.evidence.text }}”</span><span v-else-if="shutText(g.kpi.proposed.evidence, en)" class="q" data-no-i18n data-test="goal-kpi-shut">{{ shutText(g.kpi.proposed.evidence, en) }}</span>
                  <button v-if="canGo(g.kpi.proposed.evidence)" class="ln" @click="go(g.kpi.proposed.evidence)">말한 곳 보기</button></p>
                <div class="acts"><template v-if="canEdit"><button class="b press" :disabled="!!busy" data-test="goal-kpi-reject" @click="kpi(g, 'reject')">아니에요</button><button class="b go press" :disabled="!!busy" data-test="goal-kpi-confirm" @click="kpi(g, 'confirm')">확인</button></template><small v-else class="q">주인이 확인해요</small></div>
              </div>
            </div>
          </template>
          <GoalForm v-if="editing === 'new'" :milestones="milestones" :busy="!!busy" ok="더하기" @save="saveGoal" @cancel="editing = null" />
          <button v-else-if="canEdit && s.goals.length < max" class="b press add" data-test="goal-add" @click="editing = 'new'; err = ''"><Icon name="plus" :size="13" />목표 더하기</button>
        </section>
        <section>
          <Stakeholders />
          <section v-if="short.length" class="sks" aria-label="다음 마일스톤에 도움이 될 스킬" data-test="goals-skills"><h4>다음 마일스톤에 도움이 될 스킬</h4>
            <p class="pk" role="group" aria-label="어느 줄에 쓸 스킬인가요"><button v-for="r in short" :key="r.id" type="button" class="b press" :class="r.status" :aria-pressed="row?.id === r.id" data-no-i18n data-test="goals-skills-row" :data-wire="r.id" :data-status="r.status" @click="sel = r.id">{{ r.title }}</button></p>
            <WireSkills v-if="row" :key="row.id" :row="row" /></section>
          <section v-if="used.length"><h4>프로젝트에 쓴 스킬</h4>
            <!-- (an outside skill's name is a stranger's words: text only; a link only to github.com) -->
            <ul class="used" data-test="goal-practices"><template v-for="r in used" :key="r.id"><li v-for="(p, i) in r.wire.practices" :key="i" data-test="goal-practice" :data-origin="p.origin"><b data-no-i18n>{{ p.name }}</b><small><span data-no-i18n>{{ r.title }}</span><span>{{ p.origin === 'outside' ? '바깥' : '회사' }}</span><template v-if="p.origin === 'outside'">
              <a v-if="githubUrl(p.url)" :href="githubUrl(p.url)" target="_blank" rel="noopener noreferrer" data-no-i18n data-test="goal-practice-source">{{ repoOf(p.url) }}</a>
              <span v-if="p.license" data-test="goal-practice-license"><span>라이선스</span> <span data-no-i18n>{{ p.license }}</span></span><span v-else>라이선스 표시 없음</span></template></small></li></template></ul></section>
        </section>
      </div>
    </div>
    <template v-if="leaving" #foot><div class="lv" role="alertdialog" aria-label="저장하지 않은 것" data-test="goals-leave"><p>아직 저장하지 않은 변경 내용이 있어요. 닫으면 사라져요.</p>
      <button ref="stay" type="button" class="b lg press" data-test="goals-leave-stay" @click="leaving = null">계속 고치기</button><button type="button" class="b lg del press" data-test="goals-leave-go" @click="goOn">버리고 닫기</button></div></template>
  </SheetShell>
</template>

<style scoped>
.all { display: flex; flex-direction: column; gap: 14px; }
.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 32px; align-items: start; padding-top: 6px; border-top: 1px solid var(--hairline); }
h4 { margin: 14px 0 4px; font-size: 14.5px; font-weight: 600; }
h4 small { font-weight: 400; color: var(--g-soft); }
.gr { padding: 10px 0; border-top: 1px solid var(--hairline); }
.g1 { display: flex; align-items: flex-start; gap: 10px; }
.g1 > :first-child { flex: 1; }
.ed { flex: none; font-size: 13px; }
.kp .quote b { display: block; font-weight: 600; }
.kp .q { font-size: 12.5px; color: var(--g-soft); }
.kp .quote .q { display: block; }
.add { margin: 6px 0 0; }
.pk { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 0; }
.pk [aria-pressed="true"] { color: var(--ink-inverse); background: var(--ink); }
.pk .stuck:not([aria-pressed="true"]) { color: var(--g-stuck); background: var(--g-stuck-bg); }
.used { list-style: none; margin: 0; padding: 0; }
.used li { padding: 6px 0; }
.used b { display: block; font-size: 13.5px; font-weight: 600; overflow-wrap: anywhere; }
.used small { display: flex; flex-wrap: wrap; gap: 0 10px; font-size: 12.5px; color: var(--g-soft); }
.lv { flex: 1; display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.lv p { flex: 1 1 220px; margin: 0; font-size: 14px; }
@media (max-width: 760px) { .two { grid-template-columns: minmax(0, 1fr); } }
</style>

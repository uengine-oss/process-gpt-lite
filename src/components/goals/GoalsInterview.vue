<script>
// what the person had written when they closed the window, kept while the page is open: thread id → {job, form, answers, i}
const kept = new Map()
// … and what they had changed on the draft's board: thread id → {job, ops}
const planned = new Map()
// … and what they wrote on the board by hand before anything was set: thread id → {from: the draft it was written on, or '', clear: that draft was
// put away for an empty board, draft, ops, into: the work whose draft took the ops}
const written = new Map()
</script>
<script setup>
// The first goals of a project (its owner's). It opens on the board itself (board — change goals-show-stored): empty, or with the draft the AI found before,
// laid on it. The person writes on it and sets it; nothing is read and no model is asked until they choose 「대화와 문서로 초안 만들기」 there.
// That one: what was read from the project — the talk, the files, the principles, the milestones — filled in first: the purpose, the
// goals and how each will be known to be reached, every part with the words it was read from. What was not found is left empty and only that is
// asked. A project with next to nothing in it starts with the questions, one at a time. Then what the AI made of it to look over and change — nothing
// is kept before 「이대로 정하기」. What the person had written on the board goes along: their goals into what is read, their changes onto the draft's board.
// The looking over is the board itself when the work came with its changes (result.ops): laid on the empty board, changed there as later, and set in one
// go (PUT …/goals board.ops). A draft from before that has none: its rows as they are.
// The levels are written line by line: a line that did not come stands empty with a word about it, and is asked for again on its own while the rest is looked over.
// The reading and the writing go on at the server (server/lib/projectGoalJobs.js): this asks how it goes, and closing it stops nothing.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Icon from '../Icon.vue'
import SheetShell from './SheetShell.vue'
import GoalForm from './GoalForm.vue'
import GoalLine from './GoalLine.vue'
import SourceLine from './SourceLine.vue'
import ProjectBoard from './board/ProjectBoard.vue'
import BoardSay from './BoardSay.vue'
import ReadNotes from './ReadNotes.vue'
import { useGoals } from './ctx.js'
import { VIEWS, viewName, ifConfirmed, levelName, asksOf, withGoal, withoutGoal, docOf, field, firstForm, backToForm, confirmedForm, sourceNow, staysWith, readingSteps, layDraft, draftOps, fillOps, draftDoc, foundOf, aboutText, sinceText, START_OPS } from '../../goals.js'

const props = defineProps({ board: Boolean })
const emit = defineEmits(['done', 'close'])
const { app, id, en, s, canGo, go } = useGoals()
const own = ref(props.board)     // the board as the person writes on it, with no work at the server behind it
const at = ref(props.board ? 'recap' : 'load')   // load → first | q → make → recap (fail: the reading or the writing did not come)
const job = ref(null)
const form = ref(null)           // the first screen (firstForm), when the project had something to read
const qs = ref([])
const i = ref(0)
const answers = ref({})          // question id → {text, skipped}
const draft = ref(null)
const err = ref('')
const saving = ref(false)
let over = false                 // the goals are set
const failed = ref('')
const body = ref(null)
const milestones = computed(() => s.value?.milestones || [])
const q = computed(() => qs.value[i.value])
const wires = computed(() => [...(draft.value?.wires || [])].sort((a, b) => VIEWS.indexOf(a.view) - VIEWS.indexOf(b.view)))
const found = computed(() => wires.value.reduce((n, w) => n + asksOf(w), 0))
const focusText = () => nextTick(() => body.value?.querySelector('textarea')?.focus())

// ---- the work at the server ----
const steps = computed(() => readingSteps(job.value, en))
const waited = computed(() => [aboutText(job.value, en), sinceText(job.value, en)].filter(Boolean).join(' · '))
const POLL = 1500
let timer = null, gone = false, misses = 0
const fail = (kind, words) => { if (own.value) return; failed.value = kind; err.value = words; at.value = 'fail' }
function fill(first, input = null) {
  if (first?.mode === 'ask') {
    qs.value = first.questions || []; form.value = null
    answers.value = Object.fromEntries(qs.value.map((x) => { const a = input?.answers?.find((y) => y.id === x.id); return [x.id, { text: input ? a?.a || '' : x.suggestion || '', skipped: !!input && !a?.a }] }))
    i.value = 0
    // (the goals they wrote on the board answer the question about the goals)
    const goal = !input && answers.value.goal, mine = myGoals()
    if (goal && mine.length) goal.text = mine.map((g) => g.title).join('\n')
  } else if (first) {
    form.value = input ? backToForm(first, input) : firstForm(first); qs.value = []
    if (!input) for (const g of myGoals()) if (!form.value.goals.some((x) => x.goal.title === g.title)) form.value.goals.push({ goal: g, was: '', evidence: null, success: field() })
  }
}
// ---- the draft on the board ----
const drawn = ref(null)          // {ops, …what else it says: foundOf}: what the work brought for it
const turn = ref(0)              // which draft this is: another's rows make it a newer board
const grid = ref(null)
const lost = ref('')
const bare = computed(() => { const b = app.boards[id]; return b?.empty ? b : null })
const laid = computed(() => (drawn.value && bare.value ? layDraft(bare.value, drawn.value.ops, `draft-${turn.value}`) : null))
const refused = ref(null)        // {code, at, message}: what the board could not take
async function draw(r) {
  if (!Array.isArray(r?.ops)) { drawn.value = null; return }
  if (JSON.stringify(drawn.value?.ops) !== JSON.stringify(r.ops)) turn.value += 1
  drawn.value = { ops: r.ops, ...foundOf(r) }
  if (!bare.value && !own.value) await bring()
}
async function bring() {
  lost.value = ''
  // (set from elsewhere before anything was written here: the goals as they are)
  try { const b = await app.loadBoard(id); if (b && !b.empty) { if (own.value && !grid.value?.pending().length && !byHand(draft.value.goals).length) { await app.loadGoals(id); emit('done') } else set() } } catch (e) { lost.value = e.message || '보드를 불러오지 못했어요. 다시 해 주세요.' }
}
// 말로 고치기 on the draft: everything on it is a change not saved yet, the AI's and then the person's
const unsaved = () => [...laid.value.ops, ...(grid.value?.pending() || [])]
// (the goals were set on another screen meanwhile: this draft has no place any more)
const isSet = ref(false)
function set() { isSet.value = true; app.loadGoals(id); err.value = '다른 화면에서 이미 목표를 정했어요. 보드에서 이어서 고쳐 주세요.' }
let later = []                   // what goes onto the board once it is there
watch(grid, (g) => {
  if (!g) return
  const was = planned.get(id)
  if (!own.value) planned.delete(id)
  const mine = written.get(id)
  const ops = own.value ? later : was?.job === job.value?.id ? was.ops : mine && mine.into !== job.value?.id ? mine.ops : []
  if (!own.value && mine) mine.into = job.value?.id   // (onto one draft once: what was taken back there stays away)
  later = []
  if (ops.length) g.propose(ops)
})
// ---- the board by hand ----
const byHand = (goals) => (goals || []).filter((g) => g.by === 'person')
const myGoals = () => byHand(written.get(id)?.draft.goals)
const found1 = ref(null)         // the draft the AI found before, while it is what the board shows
const blank = () => ({ goals: [], stakeholders: [], wires: [], targets: {} })
// what they wrote, put by: the window closed, or a draft asked for
function putBy() {
  const ops = grid.value?.pending() || later, d = draft.value
  if (ops.length || JSON.stringify(d.goals) !== JSON.stringify(found1.value?.goals || [])) written.set(id, { from: found1.value ? s.value?.id || '' : '', draft: d, ops, clear: !found1.value && !!s.value?.draft })
  else written.delete(id)
}
function openBoard({ clear = false } = {}) {
  clearTimeout(timer)
  if (clear) putBy()
  if (['first', 'q'].includes(at.value) && job.value?.id) kept.set(id, { job: job.value.id, form: form.value, answers: answers.value, i: i.value })
  if (job.value) app.loadGoals(id)   // (the panel says how it goes)
  const was = written.get(id), d = clear || was?.clear ? null : s.value?.draft || null
  own.value = true; job.value = null; form.value = null; qs.value = []; lacks.value = []; asking.value = []; err.value = ''; refused.value = null
  found1.value = d
  // (written on this very board: as it was. On another — the AI found a draft since, or it was cleared away: their goals and changes, onto this one)
  const same = was && was.from === (d ? s.value?.id || '' : ''), base = d || blank()
  draft.value = same ? was.draft : { ...base, goals: [...base.goals, ...byHand(was?.draft.goals).filter((g) => !base.goals.some((x) => x.title === g.title))] }
  if (!grid.value) later = was?.ops || []
  at.value = 'recap'
  draw({ ops: d ? draftOps(d) : [] })
  // (kept from when it was last open: read again — the milestones may be others by now)
  bring()
}
function makeDraft() { putBy(); own.value = false; begin(false, true) }
function show(j) {
  if (gone || own.value) { if (j) app.loadGoals(id); return }   // (closed, or back on the board, before the answer came: the panel says how it goes)
  // (being looked over already: only the lines are news)
  const same = !['load', 'make', 'fail'].includes(at.value) && !!draft.value && job.value?.id === j?.id
  job.value = j
  if (!j) return fail('start', '초안을 만들지 못했어요. 다시 해 주세요.')
  const live = ['queued', 'running'].includes(j.status)
  if (j.result?.draft) draw(j.result)
  if (j.result?.draft) {
    if (live) { clearTimeout(timer); timer = setTimeout(look, POLL) }
    if (same) return came(j, live)
    lacks.value = j.result.missing || []; asking.value = live ? j.result.redo || [] : []
  }
  if (live && !j.result?.draft) { at.value = j.kind === 'draft' ? 'make' : 'load'; clearTimeout(timer); timer = setTimeout(look, (j.seconds || 0) > 60 ? POLL * 2 : POLL); return }
  if (j.status === 'failed') return fail(j.kind === 'draft' ? 'make' : 'start', j.error?.text || '초안을 만들지 못했어요. 다시 해 주세요.')
  const mine = kept.get(id)
  // (changed again after it was put in order, and closed: those words are what the person comes back to)
  if (j.kind === 'draft') { draft.value = j.result.draft; at.value = 'recap'; if (mine?.job !== j.id) return } else fill(j.result)
  if (mine?.job === j.id) { form.value = mine.form; answers.value = mine.answers; i.value = mine.i }
  at.value = form.value ? 'first' : 'q'
  if (at.value === 'q') focusText()
}
// (the line drops for a moment — a train, a server coming back: it is asked again, the work does not depend on it)
async function look() {
  try { const j = await app.goalsJob(id); misses = 0; show(j) } catch (e) { if (gone || own.value) return; if (++misses > 8) { if (asking.value.length) { asking.value = []; err.value = e.message } else fail('look', e.message) } else timer = setTimeout(look, POLL * 2) }
}
// ---- the lines that did not come ----
const lacks = ref([])            // [{id, again}] — again: may still be asked for
const asking = ref([])           // the ids asked for again just now
const lackOf = (w) => lacks.value.find((x) => x.id === w.id)
const lackNames = computed(() => wires.value.filter(lackOf).map((w) => w.title).join(', '))
const askable = computed(() => lacks.value.filter((x) => x.again).map((x) => x.id))
// (the goals changed here meanwhile stay as they are: only the lines are taken)
function came(j, live) {
  draft.value = { ...draft.value, wires: j.result.draft.wires }
  lacks.value = j.result.missing || []
  if (!live && asking.value.some((x) => lacks.value.some((y) => y.id === x))) err.value = '이번에도 만들지 못했어요. 잠시 뒤 다시 해 보거나 이대로 정해 주세요.'
  asking.value = live ? j.result.redo || [] : []
}
async function redo(ids) {
  asking.value = ids; err.value = ''
  try { show(await app.startGoalsJob(id, { kind: 'redo', wires: ids })) } catch (e) { asking.value = []; err.value = e.message || '다시 만들기를 시작하지 못했어요. 이미 만든 내용은 그대로 있으니 잠시 뒤 다시 해 주세요.' }
}
// asked: the person chose it just now — one that failed before is not told again but made anew
async function begin(fresh = false, asked = false) {
  // (「다시 읽기」 that is refused — the hour's count, the line: what there was is still here)
  if (fresh && job.value?.id && job.value.status === 'done') kept.set(id, { job: job.value.id, form: form.value, answers: answers.value, i: i.value })
  at.value = 'load'; err.value = ''; job.value = null
  try {
    const was = fresh ? null : await app.goalsJob(id), now = asked && was?.status === 'failed' ? null : was
    if (now?.kind === 'draft') fill(now.input?.first, now.input)
    // (one that failed while the window was closed says why; read again only when asked)
    show(now || await app.startGoalsJob(id, { kind: 'start', ...(fresh ? { fresh: true } : {}) }).then((j) => { kept.delete(id); return j }))
  } catch (e) { fail('start', e.message || '초안을 만들지 못했어요. 다시 해 주세요.') }
}
// (closing goes on with it, this does not; the server says when it has stopped, and with what came until then)
async function halt() { try { show(await app.stopGoalsJob(id)) } catch (e) { haltErr.value = e.message || '멈추지 못했어요. 잠시 뒤 다시 해 주세요.' } }
const haltErr = ref('')
if (props.board) openBoard(); else begin()
onBeforeUnmount(() => {
  gone = true; clearTimeout(timer)
  if (own.value) { if (!over) putBy(); return }
  const mine = at.value === 'recap' && job.value?.id ? grid.value?.pending() : null
  if (mine?.length) planned.set(id, { job: job.value.id, ops: mine })
  if (['first', 'q'].includes(at.value) && job.value?.id) kept.set(id, { job: job.value.id, form: form.value, answers: answers.value, i: i.value })
  // (the panel says how it goes from here)
  if (job.value) app.loadGoals(id)
})

// ---- the questions (a project with next to nothing in it) ----
function step(skip) {
  answers.value[q.value.id].skipped = skip || !answers.value[q.value.id].text.trim()
  if (i.value < qs.value.length - 1) { i.value += 1; focusText() } else make()
}
function back() {
  err.value = ''
  if (at.value !== 'recap') i.value -= 1
  else if (form.value) { at.value = 'first'; return }
  else { at.value = 'q'; i.value = qs.value.length - 1 }
  focusText()
}
const said = () => qs.value.map((x) => { const a = answers.value[x.id]; return a.skipped ? { id: x.id, q: x.text, skipped: true } : { id: x.id, q: x.text, text: a.text.trim() } })

// ---- the first screen ----
const editGoal = ref(null)       // a goal's id, 'new', or null
const putGoal = (row, g) => { if (row) row.goal = { ...g, id: row.goal.id }; else form.value.goals.push({ goal: g, was: '', evidence: null, success: field() }); editGoal.value = null }
const dropGoal = (row) => { form.value.goals = form.value.goals.filter((x) => x !== row); editGoal.value = null }
const enough = computed(() => !!form.value && (form.value.goals.length > 0 || form.value.asks.some((a) => a.id === 'goal' && a.text.trim())))
const shownOnly = computed(() => !!form.value?.goals.some((g) => g.evidence && g.goal.title === g.was && !staysWith(g.evidence)))
const blanks = computed(() => (form.value ? [form.value.purpose, ...form.value.goals.map((g) => g.success), ...form.value.asks].filter((f) => !f.was).length : 0))
async function make() {
  // (the work there was, till the new one is taken: refused, what was written is still kept by it)
  const was = job.value
  clearTimeout(timer)
  at.value = 'make'; err.value = ''; job.value = { kind: 'draft', progress: {} }
  try { show(await app.startGoalsJob(id, { kind: 'draft', ...(form.value ? confirmedForm(form.value) : { answers: said() }) })) } catch (e) { job.value = was; fail('make', e.message || '목표를 정리하지 못했어요. 답은 그대로 있어요.') }
}
const again = () => (failed.value === 'make' ? make() : begin(job.value?.status === 'failed'))

// ---- the looking over ----
const editing = ref(null)        // a goal's id, 'new', or null
const saveGoal = (g) => { draft.value = withGoal(draft.value, g); editing.value = null }
const removeGoal = (g) => { draft.value = withoutGoal(draft.value, g.id); editing.value = null }
const max = computed(() => s.value?.rules?.maxGoals || 5)
async function keep() {
  if (saving.value) return
  saving.value = true; err.value = ''; refused.value = null
  // (a row that did not come still gets something to confirm; what the person changed goes last — it was made on all of it)
  const mine = laid.value ? grid.value?.pending() || [] : [], base = laid.value ? [...laid.value.ops, ...fillOps(laid.value.board, mine, en)] : []
  try {
    if (base.length + mine.length > START_OPS) throw new Error(en ? 'That is too much to set at once. Take some of it out.' : '한 번에 정할 수 있는 수를 넘었어요. 몇 가지를 빼 주세요.')
    const f = form.value && confirmedForm(form.value)
    const said1 = f ? [...f.goals.filter((g) => g.success).map((g, n) => ({ id: `success${n + 1}`, q: g.title, text: g.success })), ...f.answers] : said()
    const interview = said1.length ? { interview: { answers: said1.filter((a) => a.text).slice(0, 8).map((a) => ({ id: a.id, q: a.q, a: a.text })) } } : {}
    await app.saveGoals(id, { ...(laid.value ? { doc: draftDoc(draft.value), board: { ops: [...base, ...mine] } } : { doc: docOf(draft.value) }), baseId: s.value?.id || null, ...interview, ...(f?.purpose ? { purpose: f.purpose, ...(form.value.purposeWas === undefined ? {} : { purposeWas: form.value.purposeWas }) } : {}) })
    kept.delete(id); written.delete(id); over = true; job.value = null
    emit('done')
  } catch (e) {
    const i = Number.isInteger(e.data?.at) ? e.data.at - base.length : -1
    if (i >= 0) refused.value = { code: e.code, at: i, message: e.message }
    if (drawn.value && ['already_set', 'stale'].includes(e.code)) return set()
    // (what it was made for changed meanwhile — a milestone taken out: laid again on the board as it is now)
    if (drawn.value && e.status === 400 && i < 0) bring()
    // (the purpose was changed elsewhere meanwhile: said with what it is now — pressed again, it is this one that is meant)
    if (e.code === 'purpose_changed') { form.value.purposeWas = e.purpose; err.value = e.message } else if (e.status === 409) { await app.loadGoals(id); err.value = '그사이 목표가 바뀌었어요. 확인하고 다시 눌러 주세요.' } else err.value = e.message || '저장하지 못했어요. 다시 눌러 주세요.'
  } finally { saving.value = false }
}
const from = (ev) => (ev?.mail ? '받은 메일에서' : canGo(ev) ? '대화에서' : '')
const title = computed(() => (own.value ? '목표' : at.value === 'recap' ? '이렇게 이해했어요' : at.value === 'first' ? '읽은 내용으로 먼저 채웠어요' : '목표를 같이 정해요'))
</script>

<template>
  <SheetShell :title="title" :tall="at === 'recap' && !!drawn" :w="at === 'recap' && drawn ? 1320 : ['recap', 'first'].includes(at) ? 640 : 560" test="goals-interview" :locked="saving" @close="emit('close')">
    <template #lead><span v-if="at === 'q'" data-no-i18n data-test="goals-q-n">{{ en ? `Question ${i + 1} of ${qs.length}` : `질문 ${i + 1} / ${qs.length}` }}</span><span v-else-if="own" data-test="goals-not-set">{{ found1 ? 'AI가 대화에서 찾은, 아직 정하지 않은 초안이에요. 고칠 것이 있으면 고친 뒤 정해 주세요.' : '아직 정한 목표가 없어요. 여기에 바로 적고 정해 주세요.' }}</span><span v-else-if="at === 'recap'">고칠 것이 있으면 고친 뒤 정해 주세요. 나중에도 바꿀 수 있어요.</span><span v-else-if="at === 'first'">맞는지 보고 고쳐 주세요. 확인하기 전에는 아무것도 저장하지 않아요.</span><span v-else>아직 아무것도 저장하지 않았어요</span></template>
    <div ref="body" :data-at="at" data-test="goals-interview-body">
      <div v-if="at === 'load' || at === 'make'" class="wait" data-test="goals-wait">
        <ol role="status"><li v-for="(x, n) in steps" :key="n" :class="x.state" data-test="goals-step" :data-state="x.state"><span v-if="x.state === 'now'" class="spin" aria-hidden="true" /><Icon v-else-if="x.state === 'done'" name="check" :size="14" /><i v-else aria-hidden="true" /><span data-no-i18n>{{ x.text }}</span></li></ol>
        <p class="note"><span>창을 닫아도 계속 준비해요. 다시 열면 이어서 볼 수 있어요.</span> <span v-if="waited" data-no-i18n data-test="goals-since">{{ waited }}</span></p>
        <p v-if="haltErr" class="bad" role="alert">{{ haltErr }}</p>
      </div>
      <p v-else-if="at === 'fail'" :class="job?.error?.code === 'stopped' ? 'note' : 'bad'" role="alert" data-test="goals-fail">{{ err }}</p>
      <div v-else-if="at === 'q'" :key="q.id" class="qa" data-test="goals-question">
        <span class="dots" aria-hidden="true"><i v-for="(x, n) in qs" :key="x.id" :class="{ on: n <= i }" /></span>
        <label class="ql" :for="`gq-${q.id}`" data-no-i18n data-test="goals-question-text">{{ q.text }}</label>
        <p v-if="q.hint" class="hint" data-no-i18n>{{ q.hint }}</p>
        <textarea :id="`gq-${q.id}`" v-model="answers[q.id].text" rows="3" maxlength="600" placeholder="생각나는 대로 적어 주세요" data-test="goals-answer" />
        <p v-if="q.suggestion && q.evidence?.text" class="quote" data-test="goals-evidence"><span class="ev"><span aria-hidden="true">✦</span> <span>{{ from(q.evidence) || '프로젝트 자료에서' }}</span></span><span data-no-i18n>“{{ q.evidence.text }}”</span></p>
        <p v-else-if="q.suggestion" class="note"><span aria-hidden="true">✦</span>AI가 미리 적은 답이에요. 맞게 고쳐 주세요.</p>
      </div>
      <div v-else-if="at === 'first' && form" class="first" data-test="goals-first">
        <p v-if="job?.result?.partial" class="note warn" data-test="first-partial">자료를 끝까지 살펴보지 못해 찾은 내용만 채웠어요.</p>
        <section data-test="first-purpose"><h4><label for="gf-purpose">목적</label></h4>
          <p v-if="!form.purpose.was" class="none" data-test="first-blank"><span data-no-i18n>{{ form.purpose.question || (en ? 'Why is this project being done?' : '이 프로젝트를 왜 하나요?') }}</span></p>
          <textarea id="gf-purpose" v-model="form.purpose.text" rows="2" maxlength="200" data-test="first-purpose-text" /><SourceLine :ev="sourceNow(form.purpose)" /></section>
        <section><h4><span>이루려는 것</span> <small>{{ form.goals.length }}</small></h4>
          <template v-for="(g, n) in form.goals" :key="g.goal.id">
            <GoalForm v-if="editGoal === g.goal.id" :goal="g.goal" :milestones="milestones" ok="고치기" @save="(x) => putGoal(g, x)" @cancel="editGoal = null" @remove="dropGoal(g)" />
            <div v-else class="fg" data-test="first-goal">
              <div class="gr"><GoalLine :goal="g.goal" :milestones="milestones" /><span class="ga"><button class="ln" data-test="first-goal-edit" @click="editGoal = g.goal.id"><span>고치기</span><span class="sr" data-no-i18n>{{ g.goal.title }}</span></button><button class="ln" data-test="first-goal-remove" @click="dropGoal(g)"><span>빼기</span><span class="sr" data-no-i18n>{{ g.goal.title }}</span></button></span></div>
              <SourceLine v-if="g.goal.title === g.was" :ev="g.evidence" />
              <label class="sl" :for="`gf-s${n}`">성공 기준</label>
              <p v-if="!g.success.was" class="none" data-test="first-blank"><span data-no-i18n>{{ g.success.question || (en ? 'What will show that this is reached?' : '무엇을 보면 이루어졌다고 할 수 있나요?') }}</span></p>
              <textarea :id="`gf-s${n}`" v-model="g.success.text" rows="2" maxlength="200" data-test="first-success" /><SourceLine :ev="sourceNow(g.success)" />
            </div>
          </template>
          <GoalForm v-if="editGoal === 'new'" :milestones="milestones" ok="더하기" @save="(x) => putGoal(null, x)" @cancel="editGoal = null" />
          <button v-else-if="form.goals.length < max" class="b press add" data-test="first-goal-add" @click="editGoal = 'new'"><Icon name="plus" :size="13" />목표 더하기</button></section>
        <section v-for="a in form.asks" :key="a.id" data-test="first-ask" :data-id="a.id" :data-found="a.was ? '1' : '0'"><h4><label :for="`gf-${a.id}`" data-no-i18n>{{ a.label }}</label></h4>
          <p v-if="!a.was" class="none" data-test="first-blank"><span data-no-i18n>{{ a.question }}</span></p>
          <textarea :id="`gf-${a.id}`" v-model="a.text" rows="2" maxlength="600" :placeholder="a.was ? '' : a.hint" data-no-i18n data-test="first-ask-text" /><SourceLine :ev="sourceNow(a)" /></section>
      </div>
      <template v-else-if="at === 'recap' && draft">
        <div v-if="own && !isSet" class="mk" data-test="goals-make-draft-row"><p class="note">직접 적거나 AI로 초안을 만들 수 있어요. 단추를 눌러야 대화와 문서를 읽어요.</p>
          <button v-if="found1" type="button" class="b press" :disabled="saving" data-test="goals-clear" @click="openBoard({ clear: true })">비우고 직접 적기</button>
          <button type="button" class="b press" :disabled="saving || !!editing" data-test="goals-make-draft" @click="makeDraft"><span class="spark" aria-hidden="true">✦</span>대화와 문서로 초안 만들기</button></div>
        <div :class="{ tight: drawn }">
        <h4 class="gh"><span>이루려는 것</span> <small>{{ draft.goals?.length || 0 }}</small></h4>
        <p v-if="!draft.goals?.length" class="note">아직 목표가 없어요. 하나 더해 주세요.</p>
        <div class="gls"><template v-for="g in draft.goals" :key="g.id">
          <GoalForm v-if="editing === g.id" :goal="g" :milestones="milestones" ok="고치기" @save="saveGoal" @cancel="editing = null" @remove="removeGoal" />
          <div v-else class="gr" data-test="recap-goal"><GoalLine :goal="g" :milestones="milestones" /><span class="ga"><button class="ln" data-test="recap-goal-edit" @click="editing = g.id"><span>고치기</span><span class="sr" data-no-i18n>{{ g.title }}</span></button><button class="ln" data-test="recap-goal-remove" @click="removeGoal(g)"><span>빼기</span><span class="sr" data-no-i18n>{{ g.title }}</span></button></span></div>
        </template></div>
        <GoalForm v-if="editing === 'new'" :milestones="milestones" ok="더하기" @save="saveGoal" @cancel="editing = null" />
        <button v-else-if="(draft.goals?.length || 0) < max" class="b press add" data-test="recap-goal-add" @click="editing = 'new'"><Icon name="plus" :size="13" />목표 더하기</button>
        <p v-if="shownOnly" class="note" data-test="recap-shown-only">정한 뒤에는 대화 · 메일 · 문서에서 찾은 근거만 목표와 함께 남아요.</p>
        <div v-if="draft.stakeholders?.length" class="who"><h4>만족시켜야 할 사람</h4>
          <p class="note" data-test="recap-stakeholders"><span data-no-i18n>{{ draft.stakeholders.map((h) => `${h.role}${h.key ? (en ? ' (decides)' : '(핵심)') : ''}`).join(', ') }}</span></p></div>
        </div>
        <h4>{{ drawn ? '단계와 마일스톤' : '지금 어디까지 왔나요' }}</h4>
        <p v-if="found" class="note" data-test="recap-found"><span aria-hidden="true">✦</span><span data-no-i18n>{{ en ? `Evidence found: ${found}. Each shows as “to confirm” once you set the goals, and a level moves only when you confirm.` : `근거를 찾은 체크 ${found}개는 정한 뒤 「확인할 것」으로 보여요. 하나씩 확인해야 단계가 올라가요.` }}</span></p>
        <div v-if="lacks.length" class="lack" data-test="recap-lack"><p><span data-no-i18n>{{ en ? `Not all of the AI's answer came through, so there is nothing to confirm yet for: ${lackNames}. Set as it is, each level gets one standard check, and it can't be made again after that.` : `AI의 답을 다 받지 못해 ${lackNames}만 확인할 것이 비어 있어요. 이대로 정하면 단계마다 기본 확인할 것이 하나씩 들어가고, 정한 뒤에는 다시 만들 수 없어요.` }}</span></p>
          <button v-if="(lacks.length > 1 || drawn) && askable.length" class="b press" :disabled="!!asking.length || saving" data-test="recap-redo-all" @click="redo(askable)">못 만든 것 다시 만들기</button></div>
        <template v-if="drawn">
          <ReadNotes :found="drawn" :board="laid?.board || { wires: [], initiatives: [] }" :busy="saving" @milestone="bring(); app.loadGoals(id)" />
          <p v-if="laid?.dropped" class="note warn" data-test="recap-dropped"><Icon name="alert" :size="13" /><span data-no-i18n>{{ en ? `${laid.dropped} left out: what they were for has changed since.` : `그사이 마일스톤 등이 바뀌어서 ${laid.dropped}개는 넣지 못했어요.` }}</span></p>
          <p v-if="lost" class="note"><span class="bad" role="alert" data-test="recap-board-lost">{{ lost }}</span> <button type="button" class="ln" @click="bring">다시 하기</button></p>
          <p v-else-if="!laid && !isSet" class="note" role="status"><span class="spin" />불러오고 있어요…</p>
          <ProjectBoard v-else-if="laid" ref="grid" :board="laid.board" mode="draft" :busy="saving" :failed="refused" @source="go" @save="keep" @close="emit('close')">
            <template #say><BoardSay :board="laid.board" :ops="unsaved" draft :busy="saving" :propose="(x) => grid.propose(x)" @stale="bring" /></template></ProjectBoard>
          <p v-if="own && !isSet" class="note" data-test="goals-fill-note">확인할 것을 하나도 안 적은 줄에는 정할 때 단계마다 기본 확인할 것이 하나씩 들어가요.</p>
          <p v-if="asking.length" class="note" role="status" data-test="recap-redoing"><span class="spin" />다시 만들고 있어요…</p>
        </template>
        <dl v-else class="ws"><div v-for="w in wires" :key="w.id" class="wr" data-test="recap-wire"><dt data-no-i18n><small>{{ viewName(w.view, en) }}</small>{{ w.title }}</dt>
          <dd v-if="asking.includes(w.id)" role="status" class="no" data-test="recap-redoing"><span class="spin" aria-hidden="true" /> <span>다시 만들고 있어요…</span></dd>
          <dd v-else-if="lackOf(w)" data-test="recap-missing"><span class="no">아직 만들지 못했어요</span><button v-if="lackOf(w).again" class="ln" :disabled="!!asking.length || saving" data-test="recap-redo" @click="redo([w.id])"><span>다시 만들기</span><span class="sr" data-no-i18n>{{ w.title }}</span></button></dd>
          <dd v-else><span v-if="levelName(w)" data-no-i18n>{{ levelName(w) }}</span><span v-else class="no">첫 단계 전</span><small v-if="ifConfirmed(w)" class="fa" data-no-i18n data-test="recap-if">✦ {{ ifConfirmed(w, en) }}</small><small v-else-if="asksOf(w)" class="fa" data-no-i18n>✦ {{ en ? `${asksOf(w)} to confirm` : `확인할 것 ${asksOf(w)}개` }}</small></dd></div></dl>
      </template>
    </div>
    <template #foot>
      <p v-if="err && at === 'recap'" class="bad" role="alert" data-test="goals-save-error">{{ err }}</p>
      <button v-if="(at === 'q' && i > 0) || (at === 'recap' && (form || qs.length))" class="b lg press" :disabled="saving" data-test="goals-prev" @click="back">이전</button>
      <template v-if="at === 'first'"><button class="b lg press" data-test="goals-reread" @click="begin(true)">다시 읽기</button><small v-if="blanks" class="bl" data-no-i18n data-test="first-blanks">{{ en ? `${blanks} not found in the material` : `자료에서 찾지 못한 것 ${blanks}개` }}</small></template>
      <button v-if="['load', 'fail', 'first'].includes(at) || (at === 'q' && !i)" class="b lg press" data-test="goals-to-board" @click="openBoard()">보드에 직접 적기</button>
      <span class="sp" />
      <button v-if="at === 'first'" class="b lg go press" :disabled="!enough || !!editGoal" data-test="goals-make" @click="make">단계로 정리하기</button>
      <template v-else-if="at === 'q'"><button class="b lg press" data-test="goals-skip" @click="step(true)">건너뛰기</button><button class="b lg go press" :disabled="!answers[q.id].text.trim()" data-test="goals-next-q" @click="step(false)">{{ i === qs.length - 1 ? '정리해 보기' : '다음' }}</button></template>
      <template v-else-if="at === 'fail'"><button v-if="failed === 'make' && (form || qs.length)" class="b lg press" data-test="goals-back" @click="at = form ? 'first' : 'q'; err = ''">답 고치기</button><button class="b lg go press" data-test="goals-again" @click="again">다시 하기</button></template>
      <button v-else-if="at === 'recap' && isSet" class="b lg go press" data-test="goals-see-board" @click="emit('done')">보드 보기</button>
      <button v-else-if="at === 'recap'" class="b lg go press" :disabled="saving || !!editing || !draft?.goals?.length || (!!drawn && !laid)" data-test="goals-keep" @click="keep"><span v-if="saving" class="spin" />{{ saving ? '저장하고 있어요…' : '이대로 정하기' }}</button>
      <template v-else><button v-if="job && ['load', 'make'].includes(at)" class="b lg press" :disabled="job.stopping" data-test="goals-halt" @click="halt">{{ job.stopping ? '멈추는 중이에요…' : '멈추기' }}</button><button class="b lg press" data-test="goals-stop" @click="emit('close')">닫기</button></template>
    </template>
  </SheetShell>
</template>

<style scoped>
.wait { margin: 14px 4px 18px; }
.wait ol { list-style: none; margin: 0 0 14px; padding: 0; display: flex; flex-direction: column; gap: 10px; font-size: 14.5px; }
.wait li { display: flex; align-items: center; gap: 10px; line-height: 1.45; color: var(--g-soft); overflow-wrap: anywhere; }
.wait li > :first-child { flex: none; width: 14px; }
.wait li > :last-child { min-width: 0; }
.wait li i { height: 14px; box-sizing: border-box; border: 2px solid var(--g-line); border-radius: 50%; }
.wait .now { color: var(--text-primary); font-weight: 500; }
.first section + section { margin-top: 18px; }
.first h4 { margin: 0 0 6px; }
.first textarea { min-height: 58px; resize: vertical; }
.fg { padding-bottom: 12px; }
.fg .gr { padding-bottom: 4px; }
.sl { display: block; margin: 10px 0 4px; font-size: 13px; font-weight: 600; color: var(--g-soft); }
.none { margin: 0 0 5px; font-size: 13.5px; line-height: 1.5; color: var(--g-stuck); }
.bl { font-size: 12.5px; color: var(--g-soft); }
.qa { display: flex; flex-direction: column; gap: 8px; }
.dots { display: flex; gap: 5px; margin-bottom: 6px; }
.dots i { width: 22px; height: 5px; border-radius: 3px; background: rgba(127, 127, 127, .3); }
.dots .on { background: var(--ink); }
.ql { font-size: 18px; font-weight: 600; line-height: 1.45; }
.hint { margin: 0 0 4px; font-size: 13.5px; line-height: 1.5; color: var(--g-soft); }
.quote .ev { display: block; font-size: 12.5px; font-weight: 600; color: var(--g-ai); }
h4 { margin: 20px 0 6px; font-size: 14.5px; font-weight: 600; }
h4:first-child { margin-top: 0; }
h4 small { font-weight: 400; color: var(--g-soft); }
.gr { display: flex; align-items: flex-start; gap: 12px; padding: 10px 2px; border-top: 1px solid var(--hairline); }
.gr > :first-child { flex: 1; }
.ga { flex: none; display: flex; gap: 12px; font-size: 13px; }
.add { margin-top: 8px; }
.ws { margin: 8px 0 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 22px; }
.wr { display: flex; justify-content: space-between; gap: 10px; padding: 8px 2px; border-top: 1px solid var(--hairline); font-size: 14px; }
.wr dt { font-weight: 600; }
.wr dt small { display: block; font-size: 12px; font-weight: 400; color: var(--g-soft); }
.wr dd { margin: 0; text-align: right; }
.wr .no { color: var(--g-soft); }
.wr .fa { display: block; font-size: 12px; color: var(--g-ai); }
.wr dd .ln { display: block; margin-left: auto; font-size: 13px; }
.wr dd .spin { display: inline-block; vertical-align: -2px; }
.lack { display: flex; align-items: center; gap: 12px; margin: 8px 0; padding: 10px 12px; border: 1px solid var(--g-line); border-radius: 10px; }
.lack p { flex: 1; min-width: 0; margin: 0; font-size: 13.5px; line-height: 1.5; }
.lack .b { flex: none; }
.mk { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin: 0 0 14px; }
.mk p { flex: 1 1 260px; margin: 0; }
.mk .b { flex: none; }
.mk .spark { margin-right: 5px; color: var(--g-ai); }
.sp { flex: 1; }
footer .bad, .bad { flex-basis: 100%; }
/* (with the board under them: on a computer the goals side by side and their button beside their name, so that the board is seen at once) */
@media (min-width: 761px) {
  .tight { position: relative; }
  .tight .gls { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 0 28px; }
  .tight .gls > :not(.gr) { grid-column: 1 / -1; }
  .tight .gr { padding: 8px 2px; }
  .tight .add { position: absolute; top: -5px; right: 0; margin: 0; }
  .tight .gh { margin-bottom: 10px; }
  .tight .who { display: flex; align-items: baseline; gap: 12px; padding-top: 8px; border-top: 1px solid var(--hairline); }
  .tight .who h4, .tight .who p { margin: 0; }
  .tight .who h4 { flex: none; }
  .tight + h4 { margin-top: 14px; }
}
@media (max-width: 760px) { .tight .who { margin-top: 16px; } }
@media (max-width: 560px) { .ws { grid-template-columns: minmax(0, 1fr); } .lack { flex-direction: column; align-items: stretch; } }
</style>

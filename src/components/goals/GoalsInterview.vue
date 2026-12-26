<script setup>
// The questions that set a project's goals (its owner's): three or four, one at a time, each answered already as far as the conversation, the
// mail and the recordings say (the words it was read from under it), then what the AI made of the answers to look over and change — nothing is
// kept before 「이대로 정하기」. A first set the AI found by itself (draft) opens at the looking over.
import { computed, nextTick, ref } from 'vue'
import Icon from '../Icon.vue'
import SheetShell from './SheetShell.vue'
import GoalForm from './GoalForm.vue'
import GoalLine from './GoalLine.vue'
import { useGoals } from './ctx.js'
import { VIEWS, viewName, ifConfirmed, levelName, asksOf, withGoal, withoutGoal, docOf } from '../../goals.js'

const props = defineProps({ draft: { type: Object, default: null } })
const emit = defineEmits(['done', 'close'])
const { app, id, en, s, canGo } = useGoals()
const at = ref(props.draft ? 'recap' : 'load')   // load → q → make → recap (fail: the questions or the draft did not come)
const qs = ref([])
const i = ref(0)
const answers = ref({})          // question id → {text, skipped}
const draft = ref(props.draft)
const err = ref('')
const saving = ref(false)
const failed = ref('')
const body = ref(null)
const milestones = computed(() => s.value?.milestones || [])
const q = computed(() => qs.value[i.value])
const wires = computed(() => [...(draft.value?.wires || [])].sort((a, b) => VIEWS.indexOf(a.view) - VIEWS.indexOf(b.view)))
const found = computed(() => wires.value.reduce((n, w) => n + asksOf(w), 0))
const focusText = () => nextTick(() => body.value?.querySelector('textarea')?.focus())

async function ask() {
  at.value = 'load'; err.value = ''
  try {
    const r = await app.goalsInterview(id)
    qs.value = r.questions || []
    if (!qs.value.length) throw new Error('물어볼 것을 만들지 못했어요. 다시 해 주세요.')
    answers.value = Object.fromEntries(qs.value.map((x) => [x.id, { text: x.suggestion || '', skipped: false }]))
    i.value = 0
    at.value = 'q'
    focusText()
  } catch (e) { err.value = e.message || '질문을 만들지 못했어요. 잠시 뒤 다시 해 주세요.'; failed.value = 'ask'; at.value = 'fail' }
}
if (!props.draft) ask()
function step(skip) {
  answers.value[q.value.id].skipped = skip || !answers.value[q.value.id].text.trim()
  if (i.value < qs.value.length - 1) { i.value += 1; focusText() } else make()
}
function back() {
  err.value = ''
  if (at.value === 'recap') { at.value = 'q'; i.value = qs.value.length - 1 } else i.value -= 1
  focusText()
}
const said = () => qs.value.map((x) => { const a = answers.value[x.id]; return a.skipped ? { id: x.id, skipped: true } : { id: x.id, text: a.text.trim() } })
async function make() {
  at.value = 'make'; err.value = ''
  try { const r = await app.goalsDraft(id, said()); draft.value = r.draft; at.value = 'recap' } catch (e) { err.value = e.message || '목표를 정리하지 못했어요. 답은 그대로 있어요.'; failed.value = 'make'; at.value = 'fail' }
}
const again = () => (failed.value === 'make' ? make() : ask())

// ---- the looking over ----
const editing = ref(null)        // a goal's id, 'new', or null
const saveGoal = (g) => { draft.value = withGoal(draft.value, g); editing.value = null }
const removeGoal = (g) => { draft.value = withoutGoal(draft.value, g.id); editing.value = null }
const max = computed(() => s.value?.rules?.maxGoals || 5)
async function keep() {
  if (saving.value) return
  saving.value = true; err.value = ''
  try {
    const interview = qs.value.length ? { interview: { answers: said().filter((a) => a.text).map((a) => ({ id: a.id, q: qs.value.find((x) => x.id === a.id).text, a: a.text })) } } : {}
    await app.saveGoals(id, { doc: docOf(draft.value), baseId: s.value?.id || null, ...interview })
    emit('done')
  } catch (e) {
    if (e.status === 409) { await app.loadGoals(id); err.value = '그사이 목표가 바뀌었어요. 확인하고 다시 눌러 주세요.' } else err.value = e.message || '저장하지 못했어요. 다시 눌러 주세요.'
  } finally { saving.value = false }
}
const from = (ev) => (ev?.mail ? '받은 메일에서' : canGo(ev) ? '대화에서' : '')
const title = computed(() => (at.value === 'recap' ? '이렇게 이해했어요' : '목표를 같이 정해요'))
</script>

<template>
  <SheetShell :title="title" :w="at === 'recap' ? 640 : 560" test="goals-interview" :locked="saving" @close="emit('close')">
    <template #lead><span v-if="at === 'q'" data-no-i18n data-test="goals-q-n">{{ en ? `Question ${i + 1} of ${qs.length}` : `질문 ${i + 1} / ${qs.length}` }}</span><span v-else-if="at === 'recap'">고칠 것이 있으면 고친 뒤 정해 주세요. 나중에도 바꿀 수 있어요.</span><span v-else>아직 아무것도 저장하지 않았어요</span></template>
    <div ref="body" :data-at="at" data-test="goals-interview-body">
      <p v-if="at === 'load' || at === 'make'" class="wait" role="status" data-test="goals-wait"><span class="spin" /><span>{{ at === 'load' ? '대화와 메일을 읽고 질문을 준비하고 있어요…' : '답을 목표와 단계로 정리하고 있어요…' }}</span></p>
      <p v-else-if="at === 'fail'" class="bad" role="alert" data-test="goals-fail">{{ err }}</p>
      <div v-else-if="at === 'q'" :key="q.id" class="qa" data-test="goals-question">
        <span class="dots" aria-hidden="true"><i v-for="(x, n) in qs" :key="x.id" :class="{ on: n <= i }" /></span>
        <label class="ql" :for="`gq-${q.id}`" data-no-i18n data-test="goals-question-text">{{ q.text }}</label>
        <p v-if="q.hint" class="hint" data-no-i18n>{{ q.hint }}</p>
        <textarea :id="`gq-${q.id}`" v-model="answers[q.id].text" rows="3" maxlength="600" placeholder="생각나는 대로 적어 주세요" data-test="goals-answer" />
        <p v-if="q.suggestion && q.evidence?.text" class="quote" data-test="goals-evidence"><span class="ev"><span aria-hidden="true">✦</span> <span>{{ from(q.evidence) || '프로젝트 자료에서' }}</span></span><span data-no-i18n>“{{ q.evidence.text }}”</span></p>
        <p v-else-if="q.suggestion" class="note"><span aria-hidden="true">✦</span>AI가 미리 적은 답이에요. 맞게 고쳐 주세요.</p>
      </div>
      <template v-else-if="at === 'recap' && draft">
        <h4><span>이루려는 것</span> <small>{{ draft.goals?.length || 0 }}</small></h4>
        <p v-if="!draft.goals?.length" class="note">아직 목표가 없어요. 하나 더해 주세요.</p>
        <template v-for="g in draft.goals" :key="g.id">
          <GoalForm v-if="editing === g.id" :goal="g" :milestones="milestones" ok="고치기" @save="saveGoal" @cancel="editing = null" @remove="removeGoal" />
          <div v-else class="gr" data-test="recap-goal"><GoalLine :goal="g" :milestones="milestones" /><span class="ga"><button class="ln" data-test="recap-goal-edit" @click="editing = g.id"><span>고치기</span><span class="sr" data-no-i18n>{{ g.title }}</span></button><button class="ln" data-test="recap-goal-remove" @click="removeGoal(g)"><span>빼기</span><span class="sr" data-no-i18n>{{ g.title }}</span></button></span></div>
        </template>
        <GoalForm v-if="editing === 'new'" :milestones="milestones" ok="더하기" @save="saveGoal" @cancel="editing = null" />
        <button v-else-if="(draft.goals?.length || 0) < max" class="b press add" data-test="recap-goal-add" @click="editing = 'new'"><Icon name="plus" :size="13" />목표 더하기</button>
        <template v-if="draft.stakeholders?.length"><h4>만족시켜야 할 사람</h4>
          <p class="note" data-test="recap-stakeholders"><span data-no-i18n>{{ draft.stakeholders.map((h) => `${h.role}${h.key ? (en ? ' (decides)' : '(핵심)') : ''}`).join(', ') }}</span></p></template>
        <h4>지금 어디까지 왔나요</h4>
        <p v-if="found" class="note" data-test="recap-found"><span aria-hidden="true">✦</span><span data-no-i18n>{{ en ? `Evidence found: ${found}. Each shows as “to confirm” once you set the goals, and a level moves only when you confirm.` : `근거를 찾은 체크 ${found}개는 정한 뒤 「확인할 것」으로 보여요. 하나씩 확인해야 단계가 올라가요.` }}</span></p>
        <dl class="ws"><div v-for="w in wires" :key="w.id" class="wr" data-test="recap-wire"><dt data-no-i18n><small>{{ viewName(w.view, en) }}</small>{{ w.title }}</dt>
          <dd><span v-if="levelName(w)" data-no-i18n>{{ levelName(w) }}</span><span v-else class="no">첫 단계 전</span><small v-if="ifConfirmed(w)" class="fa" data-no-i18n data-test="recap-if">✦ {{ ifConfirmed(w, en) }}</small><small v-else-if="asksOf(w)" class="fa" data-no-i18n>✦ {{ en ? `${asksOf(w)} to confirm` : `확인할 것 ${asksOf(w)}개` }}</small></dd></div></dl>
      </template>
    </div>
    <template #foot>
      <p v-if="err && at === 'recap'" class="bad" role="alert" data-test="goals-save-error">{{ err }}</p>
      <button v-if="(at === 'q' && i > 0) || (at === 'recap' && qs.length)" class="b lg press" :disabled="saving" data-test="goals-prev" @click="back">이전</button>
      <span class="sp" />
      <template v-if="at === 'q'"><button class="b lg press" data-test="goals-skip" @click="step(true)">건너뛰기</button><button class="b lg go press" :disabled="!answers[q.id].text.trim()" data-test="goals-next-q" @click="step(false)">{{ i === qs.length - 1 ? '정리해 보기' : '다음' }}</button></template>
      <template v-else-if="at === 'fail'"><button v-if="failed === 'make'" class="b lg press" @click="at = 'q'; err = ''">답 고치기</button><button class="b lg go press" data-test="goals-again" @click="again">다시 하기</button></template>
      <button v-else-if="at === 'recap'" class="b lg go press" :disabled="saving || !!editing || !draft?.goals?.length" data-test="goals-keep" @click="keep"><span v-if="saving" class="spin" />{{ saving ? '저장하고 있어요…' : '이대로 정하기' }}</button>
      <button v-else class="b lg press" data-test="goals-stop" @click="emit('close')">그만하기</button>
    </template>
  </SheetShell>
</template>

<style scoped>
.wait { display: flex; align-items: center; gap: 10px; margin: 26px 4px; font-size: 14.5px; }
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
.sp { flex: 1; }
footer .bad, .bad { flex-basis: 100%; }
@media (max-width: 560px) { .ws { grid-template-columns: minmax(0, 1fr); } }
</style>

<script setup>
// 말로 고치기: what the person says about the plan, laid on the board as changes to look at (POST /threads/:id/board/say — server lib/projectBoardSay.js).
// Nothing is saved here: propose puts the changes into 계획 모드, and 「저장」 there saves them. When it cannot tell what is meant it asks, and the
// answer goes back with what was said first. ops(): the changes on the board that are not saved — read together with it, so that they can be meant too; on a draft
// (draft: before the goals are set) that is all there is, and what comes back stays in it until 「이대로 정하기」.
import { computed, nextTick, ref } from 'vue'
import Icon from '../Icon.vue'
import { useGoals } from './ctx.js'
import { answeredText } from '../../goals.js'
import { eulReul } from '../../josa.js'

const props = defineProps({ board: { type: Object, required: true }, ops: { type: Function, default: () => [] }, draft: Boolean, busy: Boolean, propose: { type: Function, required: true } })
const emit = defineEmits(['stale'])
const { app, id, en } = useGoals()
const text = ref('')
const going = ref(false)
const err = ref('')
const note = ref('')
const first = ref('')            // what was said, while it asks back
const asks = ref([])             // [{text, options, answer}]
const box = ref(null)
// (an example in this board's own words)
const like = computed(() => {
  const m = props.board.milestones.find((x) => !x.done), w = props.board.wires.find((x) => x.key === 'result') || props.board.wires[0], l = w?.levels[Math.min(2, w.levels.length - 1)]?.name
  if (!m || !l) return en ? 'Change the plan in words' : '말로 고치기'
  return en ? `Change the plan in words — e.g. move “${m.title}” to “${l}”` : `말로 고치기 — 예: ${eulReul(m.title)} 「${l}」까지로 옮겨 줘`
})
const ready = computed(() => asks.value.every((a) => a.answer.trim()))
async function send(words, again = true) {
  if (going.value || props.busy) return
  going.value = true; err.value = ''; note.value = ''
  try {
    const r = await app.sayBoard(id, { text: words, rev: props.draft ? null : props.board.rev, ops: props.ops() })
    note.value = r.note || ''
    asks.value = (r.asks || []).map((a) => ({ ...a, answer: '' }))
    if (asks.value.length) { first.value = words; await nextTick(); box.value?.querySelector('[data-test="board-say-option"], [data-test="board-say-answer"]')?.focus() } else if (r.ops.length) { props.propose(r.ops); text.value = ''; first.value = '' }
  } catch (e) {
    // (the board moved on while it was said: read again and asked once more — nothing was saved)
    if (e.code === 'stale' && props.draft) return emit('stale')
    if (e.code === 'stale' && again) { await app.loadBoard(id).catch(() => {}); await nextTick(); going.value = false; return send(words, false) }
    err.value = e.message || '지금은 말을 알아듣지 못했어요. 잠시 뒤 다시 해 주세요.'
    if (e.code === 'not_planner') app.loadBoard(id).catch(() => {})
  } finally { going.value = false }
}
const say = () => { const t = text.value.trim(); if (t) { asks.value = []; send(t) } }
const answer = () => { if (ready.value) send(answeredText(first.value, asks.value, en)) }
function pick(a, o) { a.answer = o; if (asks.value.length === 1) answer() }
function drop() { asks.value = []; first.value = ''; note.value = ''; nextTick(() => box.value?.querySelector('textarea')?.focus()) }
</script>

<template>
  <section ref="box" class="bsay" aria-label="말로 고치기" data-test="board-say">
    <form v-if="!asks.length" class="sf" @submit.prevent="say">
      <label class="sr" :for="`bsay-${id}`">말로 고치기</label>
      <textarea :id="`bsay-${id}`" v-model="text" rows="1" maxlength="1000" :placeholder="like" data-no-i18n :disabled="going" data-test="board-say-text" @keydown.enter.exact="(e) => { if (!e.isComposing) { e.preventDefault(); say() } }" />
      <button type="submit" class="b press" :disabled="going || busy || !text.trim()" data-test="board-say-send"><span v-if="going" class="spin" /><Icon v-else name="edit" :size="14" /><span>{{ going ? '알아듣는 중…' : '바뀔 것 보기' }}</span></button>
    </form>
    <form v-else class="ak" data-test="board-say-asks" @submit.prevent="answer">
      <p class="q1"><span>하신 말</span> <q data-no-i18n>{{ first }}</q></p>
      <fieldset v-for="(a, i) in asks" :key="i" :disabled="going"><legend data-no-i18n data-test="board-say-ask">{{ a.text }}</legend>
        <span v-if="a.options.length" class="os"><button v-for="o in a.options" :key="o" type="button" class="b press" :aria-pressed="a.answer === o" data-no-i18n data-test="board-say-option" @click="pick(a, o)">{{ o }}</button></span>
        <label class="sr" :for="`bsay-a${i}-${id}`" data-no-i18n>{{ a.text }}</label><input :id="`bsay-a${i}-${id}`" v-model="a.answer" maxlength="200" autocomplete="off" placeholder="직접 적기" data-test="board-say-answer" /></fieldset>
      <div class="acts"><button type="button" class="b press" :disabled="going" data-test="board-say-drop" @click="drop">그만두기</button><button type="submit" class="b go press" :disabled="going || !ready" data-test="board-say-again"><span v-if="going" class="spin" />바뀔 것 보기</button></div>
    </form>
    <p v-if="err" class="bad" role="alert" data-test="board-say-error">{{ err }}</p>
    <p v-else-if="note" class="note nt" role="status" data-no-i18n data-test="board-say-note">{{ note }}</p>
  </section>
</template>

<style scoped>
.bsay { display: flex; flex-direction: column; gap: 6px; margin: 10px 0; }
.sf { display: flex; align-items: flex-end; gap: 8px; }
.sf textarea { flex: 1; min-height: 40px !important; max-height: 160px; }
.sf .b { min-height: 40px; border-radius: 20px; }
.ak { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; border: 1px solid var(--g-line); border-radius: 14px; }
.q1 { margin: 0; font-size: 12.5px; color: var(--g-soft); overflow-wrap: anywhere; }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: flex; flex-direction: column; gap: 7px; }
legend { padding: 0; margin-bottom: 7px; font-size: 14px; font-weight: 600; line-height: 1.45; }
.os { display: flex; flex-wrap: wrap; gap: 6px; }
.os .b { white-space: normal; text-align: left; padding-block: 5px; }
.os [aria-pressed="true"] { color: var(--ink-inverse); background: var(--ink); }
.nt { color: var(--text-primary); }
@media (max-width: 760px) { .sf { flex-direction: column; align-items: stretch; } }
</style>

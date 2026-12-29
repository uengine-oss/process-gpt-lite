<script setup>
// 방에서 말로 고친 목표 보드 (server lib/projectBoardChat.js · content.boardSay): what the words would change, a line each, and 「저장」 — nothing on the board
// changes before it. When it could not tell what was meant it asks here. Only the one whose words they are answers; the others of the room see what is
// about to change and how it ended. The saved change's own chip follows in the room, with 되돌리기.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useApp } from '../../stores/app.js'
import { isEnglish as en } from '../../i18n/lang.js'
import '../../styles/goals.css'

const props = defineProps({ msg: { type: Object, required: true } })
const app = useApp()
const c = computed(() => props.msg.content?.boardSay || {})
// left in the middle by a server that stopped: shown as it was before, to be pressed again (until: the server's)
const clock = ref(Date.now())
const wait = computed(() => (c.value.state === 'saving' && c.value.was ? Date.parse(c.value.until) - clock.value : 0))
const left = computed(() => c.value.state === 'saving' && !!c.value.was && wait.value < 0)
const state = computed(() => (left.value ? c.value.was.state : c.value.state))
let timer = 0
watch(wait, (ms) => { clearTimeout(timer); if (ms >= 0 && c.value.state === 'saving') timer = setTimeout(() => { clock.value = Date.now() }, ms + 1000) }, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))
const mine = computed(() => !!c.value.by && c.value.by === String(app.me?.user?.id || ''))
const busy = ref('')
const err = ref('')
const answers = ref({})
const all = ref(false)
const SHOW = 6
const lines = computed(() => (all.value ? c.value.lines || [] : (c.value.lines || []).slice(0, SHOW)))
const DONE = { saved: '저장했어요. 바로 아래 기록에서 되돌릴 수 있어요.', saving: '저장하고 있어요. 화면이 바뀌지 않으면 목표 보드에서 확인해 주세요.', cancelled: '바꾸지 않았어요.' }
const ready = computed(() => (c.value.asks || []).every((_, i) => String(answers.value[i] || '').trim()))
async function choose(choice, body = {}) {
  if (busy.value) return
  busy.value = choice; err.value = ''
  try { app.onEvent('message', await app.boardCard(props.msg.thread_id, { messageId: props.msg.id, choice, ...body })) } catch (e) { err.value = e.message || '저장하지 못했어요. 다시 눌러 주세요.' } finally { busy.value = '' }
}
const answer = () => { if (ready.value) choose('answer', { answers: c.value.asks.map((_, i) => String(answers.value[i]).trim()) }) }
function pick(i, o) { answers.value = { ...answers.value, [i]: o }; if (c.value.asks.length === 1) answer() }
</script>

<template>
  <div class="bcard pgl-goals" data-test="board-card" :data-state="c.state">
    <ul v-if="lines.length" data-no-i18n data-test="board-card-lines"><li v-for="(t, i) in lines" :key="i">{{ t }}</li></ul>
    <button v-if="(c.lines || []).length > SHOW && !all" type="button" class="ln" data-no-i18n @click="all = true">{{ en ? `${c.lines.length - SHOW} more` : `${c.lines.length - SHOW}가지 더 보기` }}</button>
    <small v-if="left && mine" class="done" role="status" data-test="board-card-left">끝났는지 확인하지 못했어요. 다시 눌러 주세요.</small>
    <template v-if="state === 'pending'">
      <div v-if="mine" class="btns"><button type="button" class="b go press" :disabled="!!busy" data-test="board-card-save" @click="choose('save')"><span v-if="busy === 'save'" class="spin" />저장</button><button v-if="!left" type="button" class="b press" :disabled="!!busy" data-test="board-card-cancel" @click="choose('cancel')">취소</button>
        <button type="button" class="ln" data-test="board-card-open" @click="app.showGoals(msg.thread_id, { ops: c.ops })">보드에서 보기</button></div>
      <small v-else class="done">말한 사람이 저장하면 바뀌어요.</small>
    </template>
    <form v-else-if="state === 'asking' && mine" @submit.prevent="answer">
      <fieldset v-for="(a, i) in c.asks" :key="i" :disabled="!!busy"><legend :class="{ sr: c.asks.length === 1 }" data-no-i18n>{{ a.text }}</legend>
        <span class="os"><button v-for="o in a.options" :key="o" type="button" class="b press" :aria-pressed="answers[i] === o" data-no-i18n data-test="board-card-option" @click="pick(i, o)">{{ o }}</button></span>
        <label class="sr" :for="`bcard-${msg.id}-${i}`" data-no-i18n>{{ a.text }}</label><input :id="`bcard-${msg.id}-${i}`" v-model="answers[i]" maxlength="200" autocomplete="off" placeholder="직접 적기" data-test="board-card-answer" /></fieldset>
      <div class="btns"><button type="submit" class="b go press" :disabled="!!busy || !ready" data-test="board-card-again"><span v-if="busy === 'answer'" class="spin" />바뀔 것 보기</button><button v-if="!left" type="button" class="b press" :disabled="!!busy" data-test="board-card-cancel" @click="choose('cancel')">그만두기</button></div>
    </form>
    <small v-else-if="state === 'asking'" class="done">말한 사람이 답하면 이어서 보여 줘요.</small>
    <template v-else-if="state === 'stale'"><small class="done">그사이 보드가 바뀌어서 저장하지 않았어요.</small>
      <div v-if="mine" class="btns"><button type="button" class="b go press" :disabled="!!busy" data-test="board-card-look" @click="choose('again')"><span v-if="busy === 'again'" class="spin" />지금 보드로 다시 보기</button><button v-if="!left" type="button" class="b press" :disabled="!!busy" data-test="board-card-cancel" @click="choose('cancel')">취소</button></div></template>
    <small v-else-if="DONE[state]" class="done" role="status" data-test="board-card-done">{{ DONE[state] }}</small>
    <p v-if="err" class="bad" role="alert" data-test="board-card-error">{{ err }}</p>
  </div>
</template>

<style scoped>
.bcard { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; max-width: 100%; }
ul { margin: 0; padding: 9px 12px 9px 26px; border-radius: 12px; background: rgba(127, 127, 127, .1); font-size: 13.5px; line-height: 1.5; overflow-wrap: anywhere; }
.btns { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.btns .ln, .bcard > .ln { font-size: 13px; }
.btns .b { min-height: 38px; border-radius: 19px; }
form { display: flex; flex-direction: column; gap: 10px; }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: flex; flex-direction: column; gap: 7px; }
legend:not(.sr) { padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600; }
.os { display: flex; flex-wrap: wrap; gap: 6px; }
.os .b { white-space: normal; text-align: left; padding-block: 6px; }
.os [aria-pressed="true"] { color: var(--ink-inverse); background: var(--ink); }
.done { font-size: 13px; color: var(--g-soft); }
</style>

<script setup>
// What will change, before it is saved: every change in words (each can be taken back), the rows that go up or down, then 「저장」 or all of it dropped.
// At the first setting (draft) there is no saving here: 「이대로 정하기」 is the screen around the board.
import { computed, ref, watch } from 'vue'
import Icon from '../../Icon.vue'
import { useBoard } from './ctx.js'
import { leveledText, tooMany } from '../../../goalsBoard.js'

const props = defineProps({ changes: { type: Array, required: true }, leveled: { type: Array, required: true }, failed: { type: Object, default: null } })
const emit = defineEmits(['save', 'cancel', 'drop'])
const { whole, en, draft, busy } = useBoard()
const n = computed(() => props.changes.length)
const unfolded = ref(false), sure = ref(false)
watch(n, () => { sure.value = false })
watch(() => props.failed, (f) => { if (typeof f?.at === 'number') unfolded.value = true })
// (an initiative that goes with its whole row is not said again)
const moves = computed(() => props.leveled.filter((x) => !x.initiative || !props.leveled.some((y) => !y.initiative && y.wire === x.wire)))
const over = computed(() => !draft.value && tooMany(n.value, whole.value))
const cancel = () => { if (n.value && !sure.value) sure.value = true; else { sure.value = false; emit('cancel') } }
</script>

<template>
  <section class="bar" :aria-label="en ? 'Changes not saved yet' : '아직 저장하지 않은 것'" data-no-i18n data-test="board-bar">
    <div v-if="n && unfolded" class="chs"><ol data-test="board-changes"><li v-for="(c, i) in changes" :key="i" :class="{ bad: failed?.at === i }"><span>{{ en ? c.en : c.ko }}</span><button type="button" class="ln" :disabled="busy" :aria-label="en ? `Undo: ${c.en}` : `되돌리기: ${c.ko}`" data-test="board-change-drop" @click="emit('drop', i)">{{ en ? 'Undo' : '되돌리기' }}</button></li></ol></div>
    <ul v-if="moves.length" class="mvs" data-test="board-leveled"><li v-for="(x, i) in moves.slice(0, unfolded ? 40 : 2)" :key="i" :class="{ dn: x.to < x.from }"><Icon :name="x.to > x.from ? 'up' : 'down'" :size="13" />{{ leveledText(x, whole, en) }}</li><li v-if="moves.length > 2 && !unfolded" class="q">{{ en ? `and ${moves.length - 2} more` : `외 ${moves.length - 2}줄` }}</li></ul>
    <p v-if="over" class="bad" role="alert">{{ en ? `Up to ${whole.limits.ops} changes can be saved at once.` : `한 번에 ${whole.limits.ops}가지까지 저장할 수 있어요. 몇 가지를 되돌려 주세요.` }}</p>
    <div class="bl">
      <button v-if="n" type="button" class="ln cn" :aria-expanded="unfolded" data-test="board-changes-open" @click="unfolded = !unfolded"><Icon name="chevron" :size="13" :class="{ dw: unfolded }" />{{ en ? `${n} change${n > 1 ? 's' : ''}` : `바뀔 것 ${n}가지` }}</button>
      <span v-else class="q">{{ en ? 'Drag a checkpoint or a line to move it' : '확인할 것이나 선을 끌어 옮겨요' }}</span>
      <span class="sp" />
      <template v-if="!draft"><button type="button" class="b press" :class="{ del: sure }" :disabled="busy" data-test="board-cancel" @click="cancel">{{ sure ? (en ? 'Discard all' : '모두 버리기') : en ? 'Cancel' : '취소' }}</button>
        <button type="button" class="b go press" :disabled="busy || !n || over" data-test="board-save" @click="emit('save')"><span v-if="busy" class="spin" />{{ en ? 'Save' : '저장' }}</button></template>
    </div>
  </section>
</template>

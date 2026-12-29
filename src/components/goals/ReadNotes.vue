<script setup>
// What a reading leaves for the person to know, beside what it put on the board (src/goals.js foundOf): what was read, what was not or not all of it and why,
// the days the material does not agree on, and the work and days nothing on the board took. Nothing is dropped without a word here. A day found can be made a
// milestone — only by this person's press. board: whose days are shown against it · emits ops: a day chosen for something on the board, to be put on it ·
// milestone: one was made (the board has a new one)
import { computed, ref } from 'vue'
import { useGoals } from './ctx.js'
import { unreadText, readText, placeText } from '../../goals.js'
import { spanOf } from '../../goalsBoard.js'

const props = defineProps({ found: { type: Object, required: true }, board: { type: Object, required: true }, busy: Boolean })
const emit = defineEmits(['ops', 'milestone'])
const { app, id, en, canGo, go } = useGoals()
const span = (x) => spanOf(x, props.board, en)
const made = ref(new Set())
const making = ref(-1)
const err = ref('')
const checks = computed(() => new Set(props.board.wires.flatMap((w) => w.levels.flatMap((l) => l.checks.map((c) => c.id)))))
const has = (c) => !!c.id && (checks.value.has(c.id) || props.board.initiatives.some((i) => i.id === c.id))
const use = (c, d) => emit('ops', [{ ...(checks.value.has(c.id) ? { op: 'edit_check', check: c.id } : { op: 'edit_initiative', initiative: c.id }), ...(d.starts ? { starts: d.starts } : {}), ...(d.due ? { due: d.due } : {}) }])
async function milestone(x, i) {
  if (making.value >= 0) return
  making.value = i; err.value = ''
  const date = x.starts || x.due
  try { await app.addMilestone(id, { title: x.text.slice(0, 60), date, ...(x.due && x.due !== date ? { end: x.due } : {}) }); made.value = new Set([...made.value, i]); emit('milestone') } catch (e) { err.value = e.message || '마일스톤을 더하지 못했어요. 다시 해 주세요.' } finally { making.value = -1 }
}
</script>

<template>
  <div class="rn" data-test="read-notes">
    <p v-if="readText(found.read, en)" class="note" data-no-i18n data-test="recap-read">{{ readText(found.read, en) }}</p>
    <details v-if="found.unread.length" data-test="recap-unread"><summary class="rnw" data-no-i18n>{{ en ? `Not read, or not all of it: ${found.unread.length}` : `다 읽지 못한 자료 ${found.unread.length}개` }}</summary>
      <p class="note">이 자료의 내용은 빠졌을 수 있어요.</p>
      <ul data-no-i18n><li v-for="(u, n) in found.unread" :key="n"><b>{{ unreadText(u, en).name }}</b> {{ unreadText(u, en).why }}</li></ul></details>
    <details v-if="found.conflicts.length" data-test="read-conflicts"><summary class="rnw" data-no-i18n>{{ en ? `Dates that differ between sources: ${found.conflicts.length}` : `자료마다 날짜가 다른 일 ${found.conflicts.length}개` }}</summary>
      <p class="note">어느 날짜가 맞는지 정하지 않았어요. 맞는 날짜를 보드에 적어 주세요.</p>
      <ul><li v-for="(c, n) in found.conflicts" :key="n" data-test="read-conflict"><b data-no-i18n>{{ c.title }}</b><span v-if="c.now && span(c.now)" class="rq" data-no-i18n>{{ en ? `on the board: ${span(c.now)}` : `지금 보드: ${span(c.now)}` }}</span>
        <span v-for="(d, k) in c.dates" :key="k" class="rd" data-test="read-date"><span data-no-i18n>{{ span(d) }}</span><small v-if="d.from" data-no-i18n>{{ placeText(d.from, en) }}</small>
          <button v-if="canGo(d.from)" type="button" class="ln" data-test="read-go" @click="go(d.from)">원문 보기</button><button v-if="has(c)" type="button" class="ln" :disabled="busy" data-test="read-use" @click="use(c, d)"><span>이 날짜로 바꾸기</span><span class="sr" data-no-i18n>{{ c.title }} {{ span(d) }}</span></button></span></li></ul></details>
    <details v-if="found.unplaced.length" data-test="read-unplaced"><summary class="rnw" data-no-i18n>{{ en ? `Work and dates not on the board: ${found.unplaced.length}` : `보드에 넣지 못한 일과 날짜 ${found.unplaced.length}개` }}</summary>
      <p class="note">어느 줄에 둘지 정하지 못했어요. 필요한 것은 마일스톤으로 더하거나 보드에 직접 넣어 주세요.</p>
      <ul><li v-for="(x, n) in found.unplaced" :key="n" data-test="read-loose"><b data-no-i18n>{{ x.text }}</b><span v-if="span(x) || x.lead" class="rq" data-no-i18n>{{ [span(x), x.lead].filter(Boolean).join(' · ') }}</span>
        <span class="rd"><small v-if="x.from" data-no-i18n>{{ placeText(x.from, en) }}</small><button v-if="canGo(x.from)" type="button" class="ln" data-test="read-go" @click="go(x.from)">원문 보기</button>
          <small v-if="made.has(n)" role="status">마일스톤에 더했어요</small><button v-else-if="x.starts || x.due" type="button" class="ln" :disabled="busy || making >= 0" data-test="read-milestone" @click="milestone(x, n)"><span>마일스톤으로 더하기</span><span class="sr" data-no-i18n>{{ x.text }}</span></button></span></li></ul>
      <p v-if="err" class="bad" role="alert">{{ err }}</p></details>
  </div>
</template>

<style scoped>
.rn { display: flex; flex-direction: column; gap: 2px; margin: 4px 0; font-size: 13px; }
summary { width: fit-content; cursor: pointer; padding: 5px 0; color: var(--g-soft); }
.rnw { color: var(--g-stuck); font-weight: 500; }
ul { list-style: none; margin: 4px 0 8px; padding: 0 0 0 14px; line-height: 1.55; overflow-wrap: anywhere; }
li + li { margin-top: 7px; }
b { font-weight: 600; }
.rq { margin-left: 8px; color: var(--g-soft); }
.rd { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
.rd small { font-size: 12.5px; color: var(--g-soft); }
</style>

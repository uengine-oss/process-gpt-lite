<script setup>
// One checkpoint in an open card: its state, whose it is, who, when, where it was found — the owner confirms here; while planning it is changed, moved
// (by its grip, the arrow keys, or 「옮기기」) and taken out.
import { computed, ref } from 'vue'
import Icon from '../../Icon.vue'
import CheckForm from './CheckForm.vue'
import BoardSource from './BoardSource.vue'
import { useBoard } from './ctx.js'
import { nudge, spanOf, warnText, whoOf } from '../../../goalsBoard.js'

const props = defineProps({ check: { type: Object, required: true }, wire: { type: Object, required: true }, level: { type: Object, required: true } })
const { b, whole, en, plan, draft, owner, busy, add, badge, act, pick, follow, drag, of } = useBoard()
const c = computed(() => props.check)
const kind = computed(() => (c.value.state === 'done' ? (c.value.reopen ? 'back' : 'done') : c.value.state === 'proposed' ? 'ai' : 'open'))
const found = computed(() => (kind.value === 'back' ? c.value.reopen.evidence || (c.value.reopen.text ? c.value.reopen : null) : c.value.evidence) || null)
const who = computed(() => whoOf(c.value.assignee, b.value))
const by = computed(() => { const n = b.value.people.find((p) => p.id === c.value.who)?.name; return n ? (en ? `Confirmed by ${n}` : `${n} 님이 확인`) : en ? 'Confirmed' : '확인함' })
const warns = computed(() => whole.value.warnings.filter((x) => x.check === c.value.id))
const form = ref('')          // '' · edit · move
const to = ref({ wire: '', level: 1 })
const target = computed(() => whole.value.wires.find((w) => w.id === to.value.wire))
function openMove() { to.value = { wire: props.wire.id, level: props.level.n }; form.value = form.value === 'move' ? '' : 'move' }
function edit(x) { if (!Object.keys(x).length || add({ op: 'edit_check', check: c.value.id, ...x })) form.value = '' }
const still = computed(() => to.value.wire === props.wire.id && to.value.level === props.level.n)
function move() { const t = { ...to.value }; if (add({ op: 'move_check', check: c.value.id, ...t })) { form.value = ''; follow(c.value.id, t) } }
function onGrip(e) {
  if (!e.key.startsWith('Arrow')) return
  e.preventDefault(); e.stopPropagation()
  const op = nudge(b.value, c.value.id, e.key)
  if (op && add(op)) follow(c.value.id, op)
}
</script>

<template>
  <li class="ck" :class="[`k-${kind}`, { lift: drag?.id === c.id }]" :data-chk="c.id" :data-state="c.state" data-test="board-check" @pointerdown="plan && !form && $event.target.closest('[data-grip]') && pick($event, c)">
    <button v-if="plan" type="button" class="grip" data-grip data-test="board-grip" :aria-label="en ? `Move: ${c.text}. Left and right change the level, up and down the order` : `옮기기: ${c.text}. 왼쪽 · 오른쪽으로 단계를 바꾸고, 위 · 아래로 순서를 바꿔요`" data-no-i18n @keydown="onGrip"><Icon name="grip" :size="16" /></button>
    <span class="dot" aria-hidden="true"><Icon v-if="c.state === 'done'" name="check" :size="12" /><template v-else-if="kind === 'ai'">✦</template></span>
    <div class="cb">
      <CheckForm v-if="form === 'edit'" :check="c" @done="edit" @cancel="form = ''" />
      <template v-else>
        <p class="ct"><span data-no-i18n data-test="board-check-words">{{ c.text }}</span><span class="sr">{{ kind === 'done' ? '확인함' : kind === 'back' ? '다시 볼 것' : kind === 'ai' ? '근거를 찾음, 확인 전' : '확인 전' }}</span></p>
        <p class="mt"><span v-if="c.initiative && !of" class="ini" data-no-i18n><i class="bdg" :style="{ '--c': badge(c.initiative).color }" aria-hidden="true">{{ badge(c.initiative).n }}</i>{{ badge(c.initiative).title }}</span><span v-else-if="!of && whole.initiatives.length">모두 함께</span>
          <span v-if="who" data-no-i18n data-test="board-check-assignee">{{ who }}</span><span v-if="spanOf(c, b)" data-no-i18n data-test="board-check-days">{{ spanOf(c, b, en) }}</span><span v-if="c.state === 'done'" class="ok" data-no-i18n>{{ by }}</span><span v-if="c.gone">근거가 지워졌어요</span><button v-if="kind === 'done' && owner && !plan && !draft" type="button" class="ln" :disabled="busy" data-test="board-uncheck" @click="act(c, 'uncheck')">확인 풀기</button></p>
        <p v-for="(x, i) in warns" :key="i" class="wn" data-test="board-check-warning"><Icon name="alert" :size="13" /><span data-no-i18n>{{ warnText(x, whole, en) }}</span></p>
        <p v-if="kind === 'back'" class="wn"><Icon name="alert" :size="13" /><span>이제는 아닐 수도 있어요</span></p>
        <BoardSource v-if="found" :ev="found" found /><BoardSource v-if="c.from" :ev="c.from" />
        <div v-if="!plan && !draft && kind !== 'done'" class="acts">
          <template v-if="owner">
            <template v-if="kind === 'ai'"><button class="b press" :disabled="busy" data-test="board-reject" @click="act(c, 'reject')">아니에요</button><button class="b go press" :disabled="busy" data-test="board-confirm" @click="act(c, 'confirm')">확인</button></template>
            <template v-else-if="kind === 'back'"><button class="b press" :disabled="busy" data-test="board-keep" @click="act(c, 'reject')">그대로 두기</button><button class="b go press" :disabled="busy" data-test="board-reopen" @click="act(c, 'confirm')">확인 풀기</button></template>
            <button v-else class="b press" :disabled="busy" data-test="board-done" @click="act(c, 'check')"><Icon name="check" :size="13" /><span>이루었어요</span></button>
          </template>
          <small v-else-if="kind === 'ai' || kind === 'back'">주인이 확인해요</small>
        </div>
        <div v-if="plan" class="acts l"><button class="ln" data-test="board-check-edit" @click="form = 'edit'">고치기</button><button class="ln" :aria-expanded="form === 'move'" data-test="board-check-move" @click="openMove">옮기기</button><button class="ln del" data-test="board-check-remove" @click="add({ op: 'remove_check', check: c.id })">빼기</button></div>
        <form v-if="form === 'move'" class="frm mv" data-test="board-move-form" @submit.prevent="move" @keydown.esc.stop.prevent="form = ''">
          <label class="fl"><span>줄</span><select v-model="to.wire" data-test="board-move-wire" @change="to.level = Math.min(to.level, target.levels.length)"><option v-for="w in whole.wires" :key="w.id" :value="w.id" data-no-i18n>{{ w.title }}</option></select></label>
          <label class="fl"><span>단계</span><select v-model="to.level" data-test="board-move-level"><option v-for="l in target.levels" :key="l.id" :value="l.n" data-no-i18n>{{ l.n }}. {{ l.name }}</option></select></label>
          <button type="submit" class="b go press" :disabled="still" data-test="board-move-go">여기로 옮기기</button>
        </form>
      </template>
    </div>
  </li>
</template>

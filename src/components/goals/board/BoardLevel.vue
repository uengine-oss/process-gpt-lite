<script setup>
// A card opened under its row: what the level means in this project, and its checkpoints.
import { computed, nextTick, ref, watch } from 'vue'
import Icon from '../../Icon.vue'
import BoardCheck from './BoardCheck.vue'
import CheckForm from './CheckForm.vue'
import { useBoard } from './ctx.js'
import { newId, warnText } from '../../../goalsBoard.js'

const props = defineProps({ wire: { type: Object, required: true }, level: { type: Object, required: true } })
const { whole, en, plan, add, show, badge, of } = useBoard()
const w0 = computed(() => whole.value.wires.find((w) => w.id === props.wire.id))
const l0 = computed(() => w0.value.levels[props.level.n - 1])
// (one initiative's board: its own words for the level, else everyone's)
const own = computed(() => (of.value ? l0.value.abouts[of.value] : l0.value.about) || '')
const writing = ref(false), text = ref(''), field = ref(null), adding = ref(false)
watch(() => props.level.id, () => { writing.value = false; adding.value = false })
watch(plan, () => { writing.value = false; adding.value = false })
function write() { text.value = own.value; writing.value = true; nextTick(() => field.value?.focus()) }
function describe() { if (text.value.trim() === own.value || add({ op: 'describe_level', wire: props.wire.id, level: props.level.n, ...(of.value ? { initiative: of.value } : {}), about: text.value.trim() || null })) writing.value = false }
function put(x) { if (add({ op: 'add_check', id: newId(), wire: props.wire.id, level: props.level.n, ...x })) adding.value = false }
const others = computed(() => (of.value ? [] : Object.entries(props.level.abouts).filter(([, t]) => t)))
const empty = computed(() => whole.value.warnings.find((x) => x.kind === 'empty_level' && x.wire === props.wire.id && x.level === props.level.n))
</script>

<template>
  <div class="lv" data-test="board-level">
    <header>
      <h5><small data-no-i18n>{{ wire.title }}</small><span data-no-i18n>{{ en ? `Level ${level.n}` : `${level.n}단계` }} · {{ level.name }}</span></h5>
      <span class="nav"><button type="button" class="ic press" :disabled="level.n === 1" aria-label="앞 단계" data-test="board-level-prev" @click="show(wire.id, level.n - 1)"><Icon name="back" :size="16" /></button><button type="button" class="ic press" :disabled="level.n === wire.levels.length" aria-label="다음 단계" data-test="board-level-next" @click="show(wire.id, level.n + 1)"><Icon name="chevron" :size="16" /></button><button type="button" class="ic press" aria-label="접기" data-test="board-level-close" @click="show(null)"><Icon name="close" :size="16" /></button></span>
    </header>
    <form v-if="plan && writing" class="frm" @submit.prevent="describe" @keydown.esc.stop.prevent="writing = false">
      <label class="fl"><span>이 프로젝트에서 이 단계는 어떤 뜻인가요?</span><textarea ref="field" v-model="text" maxlength="120" rows="2" data-test="board-about-text" /></label>
      <div class="acts"><button type="button" class="b press" @click="writing = false">취소</button><button type="submit" class="b go press" data-test="board-about-done">고치기</button></div>
    </form>
    <p v-else class="ab"><span v-if="level.about" data-no-i18n data-test="board-about">{{ level.about }}</span><span v-else class="q">아직 이 프로젝트에 맞게 쓴 설명이 없어요.</span> <button v-if="plan" type="button" class="ln" data-test="board-about-edit" @click="write">설명 쓰기</button></p>
    <ul v-if="others.length" class="abs"><li v-for="[id, t] in others" :key="id" data-no-i18n><i class="bdg" :style="{ '--c': badge(id).color }" aria-hidden="true">{{ badge(id).n }}</i><span><b>{{ badge(id).title }}</b> {{ t }}</span></li></ul>
    <p v-if="empty" class="wn"><Icon name="alert" :size="13" /><span data-no-i18n>{{ warnText(empty, whole, en) }}</span></p>
    <ul v-if="level.checks.length" class="cks"><BoardCheck v-for="c in level.checks" :key="c.id" :check="c" :wire="wire" :level="level" /></ul>
    <p v-else-if="!empty" class="q">{{ of ? '이 과제에 해당하는 확인할 것이 없어요.' : '확인할 것이 없어요.' }}</p>
    <template v-if="plan"><CheckForm v-if="adding" :initiative="of" @done="put" @cancel="adding = false" /><button v-else type="button" class="b press" data-test="board-check-add" @click="adding = true"><Icon name="plus" :size="13" /><span>확인할 것 더하기</span></button></template>
  </div>
</template>

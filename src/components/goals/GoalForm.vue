<script setup>
// One goal to write or change: what is to be reached, its number (one — where it began, where it is, where it should be) and the milestone it
// is for. Used in the sheet's list and in the recap of the questions; it saves nothing itself.
import { computed, nextTick, onMounted, ref } from 'vue'
import { formOf, formBad, goalFrom, msDay } from '../../goals.js'
import { useGoals } from './ctx.js'

const props = defineProps({ goal: { type: Object, default: null }, milestones: { type: Array, default: () => [] }, busy: Boolean, ok: { type: String, default: '저장' } })
const emit = defineEmits(['save', 'cancel', 'remove'])
const { s, en } = useGoals()
const f = ref(formOf(props.goal))
const bad = computed(() => formBad(f.value))
const first = ref(null)
onMounted(() => nextTick(() => first.value?.focus({ preventScroll: false })))
const save = () => { if (!bad.value) emit('save', goalFrom(f.value, props.goal)) }
</script>

<template>
  <form class="gf" data-test="goal-form" @submit.prevent="save" @keydown.esc.stop.prevent="emit('cancel')">
    <label class="fl"><span>무엇을 이루나요</span><input ref="first" v-model="f.title" maxlength="80" required data-test="goal-form-title" /></label>
    <span class="r2"><label class="fl"><span>무엇으로 재나요 · 선택</span><input v-model="f.name" maxlength="40" data-test="goal-form-name" /></label><label class="fl un"><span>단위</span><input v-model="f.unit" maxlength="12" data-test="goal-form-unit" /></label></span>
    <span class="r3"><label class="fl"><span>기준</span><input v-model="f.base" inputmode="decimal" data-test="goal-form-base" /></label><label class="fl"><span>지금</span><input v-model="f.now" inputmode="decimal" data-test="goal-form-now" /></label><label class="fl"><span>목표</span><input v-model="f.target" inputmode="decimal" data-test="goal-form-target" /></label></span>
    <label class="fl"><span>어느 마일스톤까지인가요</span><select v-model="f.milestone" data-test="goal-form-milestone"><option value="">정하지 않음</option>
      <option v-for="m in milestones" :key="m.id" :value="m.id" data-no-i18n>{{ msDay(m, { today: s?.today, en }) }} {{ m.title }}</option></select></label>
    <p v-if="bad === 'number'" class="bad" role="alert">숫자만 적어 주세요. 단위는 따로 적어요.</p>
    <div class="acts"><button v-if="goal" type="button" class="b del press" :disabled="busy" data-test="goal-form-remove" @click="emit('remove', goal)">지우기</button><span class="sp" />
      <button type="button" class="b press" :disabled="busy" data-test="goal-form-cancel" @click="emit('cancel')">취소</button><button type="submit" class="b go press" :disabled="busy || !!bad" data-test="goal-form-save">{{ ok }}</button></div>
  </form>
</template>

<style scoped>
.gf { display: flex; flex-direction: column; gap: 9px; margin: 6px 0; padding: 12px; border-radius: 16px; background: var(--field-bg); }
.r2 { display: grid; grid-template-columns: minmax(0, 1fr) 84px; gap: 8px; }
.r3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
</style>

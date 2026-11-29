<script setup>
// 할 일(사람 단계) 제출 화면의 체크리스트 · 완료 기준(녹화 rec-1815 「완료 기준이 있어야 하지, Definition of done」 — 계약 「실행에서 완료 기준」):
// GET /todos/:id 의 step.checklist(하는 동안 지킬 것 — 보기만) · step.done(완료 기준 — 체크). 에이전트가 만든 초안(values.doneCheck)이
// 못 채운 것은 따로 알린다(채운 것은 처음부터 체크). 체크하지 않은 완료 기준이 있으면 제출 전에 한 번 묻는다(asking — 바깥 TodoCard 가 정함).
// 서버는 막지 않는다 — 제출 values 에 doneChecked.
// v-model: 체크한 완료 기준 · emits confirm(그래도 제출) · cancel(돌아가서 확인)
import { computed } from 'vue'
import Icon from '../Icon.vue'
import { doneUnchecked } from './formal.js'

const props = defineProps({
  done: { type: Array, default: () => [] },
  checklist: { type: Array, default: () => [] },
  doneCheck: { type: Object, default: null }, // {met, unmet, notes}
  modelValue: { type: Array, default: () => [] },
  asking: Boolean,
  readonly: Boolean,
})
const emit = defineEmits(['update:modelValue', 'confirm', 'cancel'])
const unchecked = computed(() => doneUnchecked(props.done, props.modelValue))
const unmet = computed(() => (props.doneCheck?.unmet || []).filter(Boolean))
function toggle(d) {
  if (props.readonly) return
  emit('update:modelValue', props.modelValue.includes(d) ? props.modelValue.filter((x) => x !== d) : [...props.modelValue, d])
}
</script>

<template>
  <div v-if="done.length || checklist.length || unmet.length" class="dl glass" data-test="todo-done">
    <div v-if="unmet.length" class="unmet" data-test="todo-done-unmet">
      <Icon name="alert" :size="14" />
      <div><b>에이전트가 채우지 못한 완료 기준 {{ unmet.length }}개</b>
        <ul><li v-for="u in unmet" :key="u">{{ u }}<small v-if="doneCheck?.notes?.[u]"> — {{ doneCheck.notes[u] }}</small></li></ul>
      </div>
    </div>
    <div v-if="checklist.length" class="sec">
      <h5>체크리스트 <small>하는 동안 지킬 것</small></h5>
      <ul class="cl"><li v-for="c in checklist" :key="c">{{ c }}</li></ul>
    </div>
    <div v-if="done.length" class="sec">
      <h5>완료 기준 <small>다 됐는지 체크하고 내요</small></h5>
      <label v-for="d in done" :key="d" class="ck" :class="{ on: modelValue.includes(d) }" data-test="todo-done-item">
        <input type="checkbox" :checked="modelValue.includes(d)" :disabled="readonly" @change="toggle(d)" />
        <span>{{ d }}</span>
      </label>
    </div>
    <div v-if="asking && unchecked.length" class="ask" role="alertdialog" data-test="todo-done-ask">
      <p>완료 기준 {{ unchecked.length }}개를 아직 체크하지 않았어요. 그래도 낼까요?</p>
      <div class="btns">
        <button class="ghost press" data-test="todo-done-back" @click="emit('cancel')">돌아가서 확인</button>
        <button class="go press" data-test="todo-done-anyway" @click="emit('confirm')">그래도 내기</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dl { width: 424px; max-width: 100%; margin-bottom: 10px; padding: 14px 16px; border-radius: 22px; display: flex; flex-direction: column; gap: 10px; word-break: keep-all; overflow-wrap: anywhere; }
.unmet { display: flex; gap: 8px; padding: 9px 11px; border-radius: 14px; font-size: 13px; background: color-mix(in srgb, #e8590c 14%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, #e8590c 40%, transparent); }
.unmet ul { margin: 4px 0 0; padding-left: 16px; line-height: 1.45; }
.unmet small { color: var(--text-secondary); }
h5 { margin: 0 0 4px; font-size: 13px; font-weight: 600; }
h5 small { margin-left: 4px; font-weight: 400; font-size: 12px; color: var(--text-tertiary); }
.cl { margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); }
.ck { display: flex; align-items: flex-start; gap: 8px; padding: 6px 4px; font-size: 14px; line-height: 1.45; cursor: pointer; }
.ck input { margin-top: 3px; width: 16px; height: 16px; accent-color: var(--color-success); }
.ck.on span { color: var(--text-secondary); }
.ask { padding: 10px 12px; border-radius: 14px; background: var(--field-bg); display: flex; flex-direction: column; gap: 8px; }
.ask p { margin: 0; font-size: 13.5px; }
.btns { display: flex; justify-content: flex-end; gap: 6px; }
.ghost { height: 32px; padding: 0 12px; border-radius: 9999px; font-size: 13px; color: var(--text-secondary); }
.go { height: 32px; padding: 0 14px; border-radius: 9999px; font-size: 13px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
</style>

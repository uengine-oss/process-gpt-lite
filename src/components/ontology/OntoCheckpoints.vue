<script setup>
// 할 일(사람 단계) 제출 화면의 체크포인트(완료 기준) — 목록 하나(docs/process-interop/design.md §4.1, 사용자 2026-11-30 「그냥 하나로 가도 될 것
// 같은데」 · 계약 「실행에서 체크포인트」): GET /todos/:id 의 step.checkpoints. Classic 처럼 모두 체크해야 낸다(PI-05) — 체크하지 않은 것이
// 남은 채 내려 하면(blocked — 바깥 TodoCard 가 정함) 몇 개 남았는지 알리고 그 항목을 표시한다. 서버는 막지 않는다 — 제출 values 에
// checkpointsChecked. 에이전트가 만든 초안의 판단(values.checkpointCheck — 옛 결과면 doneCheck)이 못 채운 것은 따로 알린다(채운 것은 처음부터 체크).
// 낼 때 AI 가 확인한 것(verdict — handInCheck.js, change start-fills-first-step): 채운 것은 체크되고, 모자란 것은 까닭과 함께 — 고치거나 「그대로 …」. AI 가
// 답하지 못했으면(verdict.failed) 전처럼 모두 체크해야 낸다.
// v-model: 체크한 체크포인트
import { computed } from 'vue'
import Icon from '../Icon.vue'
import { uncheckedOf } from './formal.js'

const props = defineProps({
  items: { type: Array, default: () => [] },
  check: { type: Object, default: null }, // {met, unmet, notes}
  modelValue: { type: Array, default: () => [] },
  blocked: Boolean,
  verdict: { type: Object, default: null }, // {met, unmet, notes} | {failed}
  checking: Boolean,
  busy: Boolean,
  asIs: { type: String, default: '그대로 내기' },
  readonly: Boolean,
})
const emit = defineEmits(['update:modelValue', 'as-is'])
const unchecked = computed(() => uncheckedOf(props.items, props.modelValue))
const unmet = computed(() => (props.verdict || props.checking ? [] : (props.check?.unmet || []).filter(Boolean)))
// (what the person ticked since counts as met)
// (no answer: nothing was found short — the person ticks them all, there is no 「그대로」)
const short = computed(() => (props.verdict?.failed ? [] : props.verdict?.unmet || []).filter((c) => !props.modelValue.includes(c)))
const note = (c) => props.verdict?.notes?.[c] || ''
function toggle(d) {
  if (props.readonly) return
  emit('update:modelValue', props.modelValue.includes(d) ? props.modelValue.filter((x) => x !== d) : [...props.modelValue, d])
}
</script>

<template>
  <div v-if="items.length || unmet.length" class="dl glass" data-test="todo-checkpoints" :data-left="unchecked.length">
    <div v-if="unmet.length" class="unmet" data-test="todo-checkpoints-unmet">
      <Icon name="alert" :size="14" />
      <div><b>에이전트가 채우지 못한 체크포인트 {{ unmet.length }}개</b>
        <ul><li v-for="u in unmet" :key="u">{{ u }}<small v-if="check?.notes?.[u]"> — {{ check.notes[u] }}</small></li></ul>
      </div>
    </div>
    <div v-if="items.length" class="sec">
      <h5>체크포인트(완료 기준) <small v-if="!readonly">{{ verdict?.failed ? '모두 체크해야 낼 수 있어요' : '낼 때 AI가 확인해요 — 직접 체크해도 돼요' }}</small></h5>
      <label v-for="d in items" :key="d" class="ck" :class="{ on: modelValue.includes(d), miss: blocked && !modelValue.includes(d) }" data-test="todo-checkpoint-item">
        <input type="checkbox" :checked="modelValue.includes(d)" :disabled="readonly" @change="toggle(d)" />
        <span>{{ d }}<small v-if="note(d) && modelValue.includes(d)" class="why" data-no-i18n>{{ note(d) }}</small></span>
      </label>
    </div>
    <p v-if="checking" class="shimmer-text now" role="status" data-test="todo-checkpoints-checking">AI가 완료 기준을 채웠는지 보고 있어요</p>
    <div v-else-if="short.length" class="unmet" role="alert" data-test="todo-checkpoints-short">
      <Icon name="alert" :size="14" />
      <div><b>아직 채우지 못한 완료 기준 {{ short.length }}개</b>
        <ul><li v-for="u in short" :key="u">{{ u }}<small v-if="note(u)" data-no-i18n> — {{ note(u) }}</small></li></ul>
        <p class="next">고치고 다시 누르거나, 이대로 둘 수 있어요.</p>
        <button type="button" class="asis press" :disabled="busy" data-test="todo-checkpoints-as-is" @click="emit('as-is')">{{ asIs }}</button>
      </div>
    </div>
    <p v-if="blocked && unchecked.length" class="fail" data-test="todo-checkpoints-failed">AI가 지금은 확인하지 못했어요 — 직접 확인하고 체크해 주세요.</p>
    <p v-if="blocked && unchecked.length" class="block" role="alert" data-test="todo-checkpoints-block">
      <Icon name="alert" :size="14" /> 체크포인트 {{ unchecked.length }}개를 아직 체크하지 않았어요 — 모두 체크해야 낼 수 있어요.
    </p>
  </div>
</template>

<style scoped>
.dl { width: 424px; max-width: 100%; margin-bottom: 10px; padding: 14px 16px; border-radius: 22px; display: flex; flex-direction: column; gap: 10px; word-break: keep-all; overflow-wrap: anywhere; }
.unmet { display: flex; gap: 8px; padding: 9px 11px; border-radius: 14px; font-size: 13px; background: color-mix(in srgb, #e8590c 14%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, #e8590c 40%, transparent); }
.unmet ul { margin: 4px 0 0; padding-left: 16px; line-height: 1.45; }
.unmet small { color: var(--text-secondary); }
h5 { margin: 0 0 4px; font-size: 13px; font-weight: 600; }
h5 small { margin-left: 4px; font-weight: 400; font-size: 12px; color: var(--text-tertiary); }
.ck { display: flex; align-items: flex-start; gap: 8px; padding: 6px 4px; border-radius: 10px; font-size: 14px; line-height: 1.45; cursor: pointer; }
.ck input { margin-top: 3px; width: 16px; height: 16px; accent-color: var(--color-success); }
.ck.on span { color: var(--text-secondary); }
.ck.miss { background: color-mix(in srgb, #e8590c 10%, transparent); }
small.why { display: block; font-size: 12.5px; color: var(--text-tertiary); }
.now, .fail, .next { margin: 0; font-size: 13.5px; }
.fail { color: var(--text-secondary); }
.next { margin-top: 6px; color: var(--text-secondary); }
.asis { margin-top: 8px; min-height: 40px; padding: 0 16px; border-radius: 20px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); }
.asis:disabled { opacity: .5; }
.block { margin: 0; display: flex; align-items: flex-start; gap: 6px; padding: 9px 11px; border-radius: 14px; font-size: 13.5px; line-height: 1.45; background: var(--field-bg); }
.block :deep(svg) { flex: none; margin-top: 2px; color: #e8590c; }
</style>

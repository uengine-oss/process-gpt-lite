<script setup>
// 답 카드: 묻는 칸의 답 · 저장한 통계 · 말로 하기의 수가 모두 이 모양이다. s 는 dataApi.js 의 counting() — 기다리는 것, 그 답, 그만두기.
// 숫자가 없을 때(기다림 · 붐빔 · 실패 · 그만둠)는 말만 보인다. 0이나 앞서 센 수를 보이지 않는다.
import { ref, computed, watch } from 'vue'
import DataStat from './DataStat.vue'
import { call } from './dataApi.js'
const props = defineProps({ s: { type: Object, required: true }, name: { type: String, default: '' }, keep: { type: Boolean, default: false } })
const emit = defineEmits(['saved'])
const a = computed(() => props.s.answer), r = computed(() => a.value?.result || null), shown = computed(() => (props.name ? { ...r.value, title: props.name } : r.value))
const label = ref(''), kept = ref(false), err = ref(''), busy = ref(false)
watch(r, (x) => { label.value = x?.title || ''; kept.value = false; err.value = '' }, { immediate: true })
async function save() {
  if (busy.value || !label.value.trim()) return
  busy.value = true; err.value = ''
  try { await call('/data/stats', { method: 'POST', body: { name: label.value.trim(), plan: r.value.plan, connection: r.value.connection } }); kept.value = true; emit('saved') } catch (e) { err.value = e.message } finally { busy.value = false }
}
const BUSY = '묻는 사람이 많아 아직 세지 못했어요. 옆의 단추로 다시 세어 보세요'
</script>

<template>
  <div class="ac" data-testid="data-answer">
    <b v-if="name && !r" class="nm" data-no-i18n>{{ name }}</b>
    <div v-if="s.phase" class="ln"><span :data-phase="s.phase" data-testid="data-answer-phase">{{ s.phase === 'wait' ? '차례를 기다리고 있어요' : s.phase === 'plan' ? '찾는 중…' : '세는 중…' }}</span><button v-if="s.phase === 'wait' || s.asked" class="b sm press" data-testid="data-answer-stop" @click="s.stop()">그만두기</button></div>
    <div v-else-if="s.left || s.err || a?.kind === 'busy'" class="ln"><span v-if="s.err" class="bad" data-testid="data-answer-error">{{ s.err }}</span><span v-else>{{ s.left ? '그만뒀어요.' : BUSY }}</span><button class="b sm press" data-testid="data-answer-again" @click="s.again()">{{ s.asked && !a ? '다시 물어보기' : '다시 세기' }}</button></div>
    <p v-else-if="a?.kind === 'say'" class="tx" data-testid="data-answer-say" data-no-i18n>{{ a.say }}</p>
    <template v-else-if="r"><DataStat :r="shown" :named="!!name" />
      <template v-if="keep && r.plan"><form v-if="!kept" class="kp" @submit.prevent="save"><input v-model="label" maxlength="60" aria-label="통계의 이름" data-testid="data-stat-name" /><button class="b sm press" :disabled="busy || !label.trim()" data-testid="data-stat-keep">통계에 저장</button></form><p v-else class="note ok" role="status" data-testid="data-stat-kept">통계에 저장했어요</p><p v-if="err" class="bad" role="alert" data-no-i18n>{{ err }}</p></template>
    </template>
  </div>
</template>

<style scoped>
.ac { min-width: 0; } .nm { display: block; font-size: 15.5px; font-weight: 600; margin-bottom: 6px; overflow-wrap: anywhere; }
.ln { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 14.5px; line-height: 1.5; } .ln > span { flex: 1 1 160px; min-width: 0; overflow-wrap: anywhere; color: var(--text-secondary); }
.tx { margin: 0; font-size: 15px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; } .bad, .ln > .bad { color: var(--color-error); } p.bad { margin: 6px 0 0; font-size: 13.5px; }
.kp { display: flex; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--hairline); } .dataview .kp input { flex: 1; width: auto; min-width: 0; max-width: 340px; } .kp .b { min-height: 40px !important; } .ok { margin: 10px 0 0 !important; }
</style>

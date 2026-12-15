<script setup>
import { onMounted, ref } from 'vue'
import { api } from '../api.js'

const props = defineProps({ content: { type: Object, required: true } })
const report = props.content.modelRetry
const state = ref(report.state)
const waiting = ref(false)
const error = ref('')
const path = '/model-retry/' + report.id

onMounted(async () => {
  if (state.value !== 'pending') return
  waiting.value = true
  try { state.value = (await api(path)).state }
  catch { error.value = '저장 여부를 확인하지 못했어요.' }
  finally { waiting.value = false }
})
async function decide(decision) {
  if (waiting.value || state.value !== 'pending') return
  waiting.value = true
  error.value = ''
  try { state.value = (await api(path + '/decision', { method: 'POST', body: { decision } })).state }
  catch { error.value = '처리 결과를 확인하지 못했어요. 내 스킬 목록을 확인해 주세요.' }
  finally { waiting.value = false }
}
</script>
<template>
  <section class="retry-reply" data-test="retry-reply" aria-live="polite">
    <strong>{{ report.attempts.length > 1 ? '모델을 전환했어요' : '단계별 답변' }}</strong>
    <div class="attempts">
      <span v-for="a in report.attempts" :key="a.model">{{ a.model }} · {{ a.outcome }}</span>
    </div>
    <p v-if="report.reused">승인한 내 스킬을 첫 시도에 적용했어요.</p>
    <!-- Never render model-supplied HTML, link previews or embedded resources for read-only turns. -->
    <p class="answer" data-no-i18n>{{ content.text }}</p>
    <div v-if="state === 'pending'" class="offer">
      <strong>선배님의 노하우를 배워 놓을까요?</strong>
      <ol><li v-for="step in report.steps" :key="step">{{ step }}</li></ol>
      <p>질문과 답변은 빼고 이 절차만 비공개 스킬로 저장해요. 내 일반 에이전트도 이 절차를 쓸 수 있어요.</p>
      <button type="button" :disabled="waiting" @click="decide('approve')">승인하고 내 스킬에 저장</button>
      <button type="button" :disabled="waiting" @click="decide('reject')">저장 안 함</button>
    </div>
    <p v-if="state === 'saved'">내 스킬에 저장했어요. 다음부터 같은 유형에 자동 적용해요.</p>
    <p v-if="state === 'rejected'">저장하지 않았어요.</p>
    <p v-if="state === 'saving'">저장 처리 중이에요.</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
<style scoped>
.retry-reply { padding:16px; border:1px solid #8592ab55; border-radius:16px; max-width:100%; line-height:1.65; font-size:15px; overflow-wrap:anywhere }
.attempts { display:flex; gap:6px; flex-wrap:wrap; margin:8px 0 }
.attempts span { background:#8592ab20; border-radius:6px; padding:4px 8px; font-size:13px }
.answer { white-space:pre-wrap }
.offer { background:#7586ed14; border-radius:12px; padding:14px }
ol { padding-left:20px; margin:8px 0 }
p { margin:10px 0 }
button { background:transparent; border:1px solid #8592ab70; color:inherit; padding:8px 12px; font:inherit; border-radius:8px; margin:4px 6px 0 0; cursor:pointer }
button:first-of-type { background:#3546a3; color:white }
button:disabled { opacity:.6; cursor:wait }
</style>

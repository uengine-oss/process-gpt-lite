<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { api } from '../api.js'

const emit = defineEmits(['saved'])
const policy = ref(null)
const job = ref('key')
const text = ref('')
const external = ref(false)
const busy = ref(false)
const report = ref(null)
const error = ref('')
let id, controller
onMounted(async () => { policy.value = await api('/model-retry').catch(() => null) })
onBeforeUnmount(() => controller?.abort())

async function run() {
  if (busy.value || report.value?.state === 'pending') return
  busy.value = true
  error.value = ''
  report.value = null
  controller = new AbortController()
  try {
    id = crypto.randomUUID()
    report.value = await api('/model-retry/' + id, { method: 'POST', signal: controller.signal,
      body: { job: job.value, text: text.value, external: external.value } })
  } catch {
    error.value = controller.signal.aborted ? '작업을 중단했어요.' : '작업을 완료하지 못했어요. 사용 권한과 연결을 확인해 주세요.'
  } finally {
    external.value = false
    controller = null
    busy.value = false
  }
}
async function decide(decision) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await api('/model-retry/' + id + '/decision', { method: 'POST', body: { decision } })
    report.value.state = result.state
    if (result.state === 'saved') emit('saved')
  } catch {
    error.value = '처리 결과를 확인할 수 없어요. 내 스킬 목록을 확인해 주세요.'
  } finally { busy.value = false }
}
</script>

<template>
  <details v-if="policy?.enabled" class="retry">
    <summary>글에서 항목 추출하기 · 단계별 모델 전환</summary>
    <form @submit.prevent="run">
      <fieldset :disabled="busy || report?.state === 'pending'">
        <select v-model="job" aria-label="추출 항목">
          <option value="key">핵심 문장</option><option value="action">할 일</option><option value="decision">결정 사항</option>
        </select>
        <textarea v-model="text" maxlength="4000" rows="3" aria-label="분석할 글" placeholder="개인정보와 비밀값을 뺀 글을 넣어 주세요." />
        <label v-if="policy.external"><input v-model="external" type="checkbox" />
          <template v-if="policy.externalFirst">이번에만 입력한 글을 첫 모델부터 회사 밖 모델에 전달합니다. 비용이 발생할 수 있어요.</template><template v-else>이번에만 낮은 등급의 검증 실패 시 입력한 글을 허용된 외부 모델에 전달합니다. 비용이 발생할 수 있어요.</template>
          <small v-if="policy.providers?.length" data-no-i18n>{{ policy.providers.join(' · ') }}</small>
        </label>
        <button class="primary" :disabled="!text.trim()">추출하기</button>
      </fieldset>
      <button v-if="busy && !report" type="button" @click="controller?.abort()">작업 중단</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <section v-if="report" aria-live="polite">
      <strong>{{ report.attempts.length > 1 ? '모델을 전환했어요' : '실행 결과' }}</strong>
      <p v-if="report.reused">승인한 내 스킬을 첫 시도에 적용했어요.</p>
      <div class="trail">
        <span v-for="a in report.attempts" :key="a.model">{{ a.model }} · {{ a.outcome }}</span>
      </div>
      <p v-if="report.reason">{{ report.reason }}</p>
      <ul v-else-if="report.items?.length"><li v-for="item in report.items" :key="item">{{ item }}</li></ul>
      <p v-else>해당하는 항목이 없어요.</p>
      <div v-if="report.state === 'pending'" class="offer">
        <strong>선배님의 노하우를 배워 놓을까요?</strong>
        <ol><li v-for="step in report.steps" :key="step">{{ step }}</li></ol>
        <p>아래 선택에 따라 위 절차만 비공개로 저장하고 다음 같은 유형의 작업에 적용해요. 내 일반 에이전트도 이 절차를 쓸 수 있어요.</p>
        <button class="primary" :disabled="busy" @click="decide('approve')">승인하고 내 스킬에 저장</button>
        <button :disabled="busy" @click="decide('reject')">저장 안 함</button>
      </div>
      <p v-if="report.state === 'saved'">내 스킬에 저장했어요. 다음부터 같은 유형에 자동 적용해요.</p>
      <p v-if="report.state === 'rejected'">저장하지 않았어요.</p>
    </section>
  </details>
</template>

<style scoped>
.retry { border:1px solid #cbd5e1; border-radius:14px; padding:16px; margin:12px 0; line-height:1.6; font-size:14px; overflow-wrap:anywhere }
summary { cursor:pointer; font-weight:650 }
fieldset { display:grid; gap:10px; padding:0; border:0; min-width:0; margin:14px 0 }
textarea,select,button { font:inherit; padding:7px 12px; border:1px solid #cbd5e1; border-radius:8px; color:inherit; background:transparent }
textarea { resize:vertical; min-width:0 }
button,select { justify-self:start; cursor:pointer }
button { margin:3px 6px 3px 0 }
.primary { background:#3546a3; color:white; border-color:transparent }
:disabled { cursor:default; opacity:.68 }
section { border-top:1px solid #cbd5e1; padding-top:12px }
.trail { display:flex; gap:8px; flex-wrap:wrap; margin-top:8px }
.trail span { border-radius:7px; padding:4px 9px; background:#8592ab25 }
.offer { background:#7586ed16; border-radius:10px; padding:14px }
ol,ul { padding-left:22px }
</style>

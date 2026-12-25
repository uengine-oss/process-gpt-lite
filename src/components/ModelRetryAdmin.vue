<script setup>
// 설정 › 시스템 설정 › 단계별 모델 전환 (company administrators — server routes/modelRetry.js /api/admin/model-retry, lib/modelRetrySettings.js).
// The company turns the feature on, names the gateway model of each of the four steps (로컬 프렌티스 → 중간 모델 → Claude Haiku → Claude Opus)
// with its upper charge for one request, turns steps on or off (the local one always runs first; Opus starts off — its cost), sets the cost
// cap of one run and how many days run records stay (90 by default; records that became a skill stay). Each person still uses only the steps
// whose model tier their plan seat has, and only with their consent for the message when a step leaves the local model.
import { onMounted, reactive, ref } from 'vue'
import { api } from '../api.js'

const form = reactive({ enabled: false, budget: 0, retentionDays: 90, steps: [] })
const loaded = ref(false)
const busy = ref(false)
const note = ref('')
const err = ref('')
const TIER = { fast: '빠른 모델 등급', standard: '표준 모델 등급', pro: '고급 모델 등급' }
// costs are kept in micro-USD on the server; shown and typed in USD
const usd = (micro) => Math.round(Number(micro || 0)) / 1e6
const micro = (v) => Math.round(Number(v || 0) * 1e6)

function fill(s) {
  form.enabled = !!s.enabled
  form.budget = usd(s.budget)
  form.retentionDays = s.retentionDays
  form.steps = s.steps.map((x) => ({ ...x, cost: usd(x.maxCost) }))
}
onMounted(async () => {
  try { fill(await api('/admin/model-retry')); loaded.value = true } catch { err.value = '설정을 불러오지 못했어요.' }
})
async function save() {
  if (busy.value) return
  busy.value = true; note.value = ''; err.value = ''
  try {
    fill(await api('/admin/model-retry', { method: 'PUT', body: {
      enabled: form.enabled, budget: micro(form.budget), retentionDays: Math.round(Number(form.retentionDays)),
      steps: form.steps.map((x) => ({ key: x.key, model: x.model, maxCost: micro(x.cost), on: x.on })) } }))
    note.value = form.enabled ? '저장했어요. 회사의 모든 사람에게 바로 적용돼요.' : '저장했어요. 단계별 모델 전환은 꺼져 있어요.'
    window.dispatchEvent(new CustomEvent('pgl:model-retry-changed'))
  } catch (e) {
    err.value = e?.message || '설정을 저장하지 못했어요.'
  } finally { busy.value = false }
}
</script>

<template>
  <p class="cap">단계별 모델 전환</p>
  <div class="list glass" data-test="mr-admin">
    <p v-if="!loaded && !err" class="wait">불러오는 중…</p>
    <template v-if="loaded">
      <div class="li">
        <div class="main"><b>작업이 실패하면 다음 모델로</b><small>질문 · 초안 · 계획과 글 추출에서 답이 검증을 통과하지 못하면 한 단계씩 올려요. 사람마다 요금제 좌석이 허용하는 모델 등급까지만 쓰고, 로컬 밖 모델로 넘길 때는 그 글마다 본인이 동의해야 해요.</small></div>
        <button class="switch" :class="{ on: form.enabled }" role="switch" :aria-checked="form.enabled" aria-label="단계별 모델 전환" data-test="mr-admin-enabled" @click="form.enabled = !form.enabled"><i /></button>
      </div>
      <div v-for="(s, i) in form.steps" :key="s.key" class="li col step" :class="{ off: !s.on }" :data-test="`mr-step-${s.key}`">
        <div class="head">
          <b><span class="no">{{ i + 1 }}</span>{{ s.name }}</b>
          <span class="tier">{{ s.tier ? TIER[s.tier] : '사내 모델 · 항상 먼저' }}</span>
          <button v-if="i" class="switch sm" :class="{ on: s.on }" role="switch" :aria-checked="s.on" :aria-label="`${s.name} 단계`" :data-test="`mr-step-${s.key}-on`" @click="s.on = !s.on"><i /></button>
        </div>
        <div class="fields">
          <input v-model.trim="s.model" class="in" :aria-label="`${s.name} 모델 별칭`" :placeholder="i ? '게이트웨이 모델 별칭' : '사내 모델 별칭'" :data-test="`mr-step-${s.key}-model`" />
          <label v-if="i" class="cost">1회 최대 <input v-model.number="s.cost" class="in num" type="number" min="0" step="0.0001" :aria-label="`${s.name} 1회 최대 비용(달러)`" :data-test="`mr-step-${s.key}-cost`" /> 달러</label>
        </div>
        <small v-if="s.key === 'opus'" class="hint">비용이 커서 처음에는 꺼져 있어요. 켜도 고급 모델 등급 좌석에서만 써요.</small>
      </div>
      <div class="li col">
        <div class="pair">
          <label>한 번 실행의 비용 한도 <input v-model.number="form.budget" class="in num" type="number" min="0" step="0.0001" aria-label="한 번 실행의 비용 한도(달러)" data-test="mr-admin-budget" /> 달러</label>
          <label>기록 보관 <input v-model.number="form.retentionDays" class="in num" type="number" min="1" max="3650" aria-label="기록 보관 기한(일)" data-test="mr-admin-days" /> 일</label>
        </div>
        <small class="hint">보관 기한이 지난 실행 기록과 승인하지 않은 제안은 하루 한 번 지워요. 승인해서 내 스킬이 된 것은 지우지 않아요.</small>
      </div>
      <div class="li end">
        <p v-if="note" class="ok" role="status" data-test="mr-admin-note">{{ note }}</p>
        <p v-if="err" class="ferr" role="alert">{{ err }}</p>
        <button class="pill-btn" :disabled="busy" data-test="mr-admin-save" @click="save">{{ busy ? '저장 중…' : '저장' }}</button>
      </div>
    </template>
    <p v-else-if="err" class="ferr wait" role="alert">{{ err }}</p>
  </div>
</template>

<style scoped>
.cap { color: var(--text-secondary); font-size: 14px; margin: 0 0 18px; }
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--hairline); }
.li:last-child { border-bottom: 0; }
.li.col { flex-direction: column; align-items: stretch; gap: 10px; }
.li .main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.li b { font-weight: 450; font-size: 16px; }
.li small { color: var(--text-secondary); font-size: 14px; line-height: 1.45; }
.head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.head b { display: flex; align-items: center; gap: 8px; }
.no { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--field-bg); font-size: 13px; }
.tier { font-size: 13px; color: var(--text-secondary); background: var(--field-bg); border-radius: 9999px; padding: 3px 10px; }
.head .switch { margin-left: auto; }
.step.off .fields, .step.off .tier { opacity: .5; }
.fields { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.fields > .in { flex: 1 1 220px; min-width: 0; }
.cost, .pair label { display: flex; align-items: center; gap: 6px; font-size: 14px; color: var(--text-secondary); white-space: nowrap; }
.pair { display: flex; gap: 18px; flex-wrap: wrap; }
.in { height: 42px; border-radius: 9999px; border: 0; outline: 0; padding: 0 18px; background: var(--cell-bg); font-size: 15px; color: inherit; }
.in.num { width: 110px; padding: 0 12px; text-align: right; }
.switch { width: 52px; height: 30px; border-radius: 9999px; background: var(--field-bg); position: relative; transition: background-color .25s; flex: none; border: 0; }
.switch i { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0 0 0 / .25); transition: left .25s var(--spring); }
.switch.on { background: var(--ink); } .switch.on i { left: 25px; }
.hint { color: var(--text-secondary); font-size: 13px; line-height: 1.45; }
.end { justify-content: flex-end; flex-wrap: wrap; }
.end .ok, .end .ferr { margin: 0 auto 0 0; font-size: 14px; }
.ok { color: var(--text-secondary); }
.ferr { color: var(--color-error); }
.wait { padding: 16px 0; margin: 0; color: var(--text-secondary); }
.pill-btn { height: 40px; padding: 0 20px; border-radius: 9999px; border: 0; background: var(--ink); color: var(--ink-inverse); font-size: 15px; cursor: pointer; }
.pill-btn:disabled { opacity: .6; cursor: default; }
@media (max-width: 480px) {
  .list { padding: 4px 16px; }
  .in.num { width: 92px; }
}
</style>

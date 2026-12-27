<script setup>
// 설정 › 시스템 설정 › 단계별 모델 전환 (company administrators — server routes/modelRetry.js /api/admin/model-retry, lib/modelRetrySettings.js):
// the company's ladder of 2 to 6 model levels, low to high, chosen from the models the gateway gives (change raise-model-and-learn), and the two
// things that climb it — 「더 높은 모델로」 (a person presses it; how many times a day) and the step-by-step answers (question · draft · plan ·
// extraction; the cost cap of one run). Each person uses only the levels their plan seat has. Saving with raising turned on tries every level
// once through the agent (server lib/raise/ladder.js verifySteps) and says which one did not pass.
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '../api.js'
import Icon from './Icon.vue'
import { isEnglish } from '../i18n/lang.js'

const form = reactive({ enabled: false, raise: false, learn: false, learnDay: 30, dayLimit: 10, budget: 0, retentionDays: 90, steps: [] })
const models = ref(null) // the gateway's: [{id, provider, price, agent?}], or null when the list could not be read (then a name is typed)
const lacks = ref([])
const current = ref('')
const loaded = ref(false)
const suggested = ref(false)
const learned = ref(null) // the company's sums of learned ways: counts and costs only (server routes/learned.js)
const busy = ref(false)
const note = ref('')
const err = ref('')
const LACKS = {
  secret: '서버에 등급 표의 비밀(PRO_AGENT_MODEL_SECRET)이 없어요. 운영 담당자에게 알려 주세요.',
  service: '에이전트 서비스가 아직 모델 고르기를 받지 않아요. 에이전트 서비스를 새 판으로 바꾸고 허용할 모델을 정해야 해요.',
  start: '에이전트가 평소 쓰는 모델이 등급에 없어요. 그 모델을 넣어 주세요.',
  rungs: '에이전트가 평소 쓰는 모델보다 높은 등급이 하나는 있어야 해요.',
}
// costs are kept in micro-USD on the server; shown and typed in USD
const usd = (micro) => Math.round(Number(micro || 0)) / 1e6
const micro = (v) => Math.round(Number(v || 0) * 1e6)
const newKey = () => `r-${crypto.randomUUID().slice(0, 8)}`
const modelOf = (id) => models.value?.find((m) => m.id === id) || null
const gone = (s) => !!s.model && !!models.value && !modelOf(s.model)
const notAgent = (s) => modelOf(s.model)?.agent === false

function fill(s) {
  Object.assign(form, { enabled: !!s.enabled, raise: !!s.raise?.enabled, learn: !!s.raise?.learn, learnDay: s.raise?.learnDay ?? 30, dayLimit: s.raise?.dayLimit ?? 10, budget: usd(s.budget), retentionDays: s.retentionDays })
  models.value = Array.isArray(s.models) ? s.models : null
  lacks.value = s.lacks || []
  current.value = s.current || ''
  form.steps = s.steps.map((x) => ({ ...x, tier: x.tier || '', cost: usd(x.maxCost) }))
  // (never chosen: this install's own models are proposed — nothing is on until the administrator saves)
  suggested.value = !form.steps.some((x) => x.model) && (s.suggest || []).length >= 2
  if (suggested.value) {
    form.steps = s.suggest.slice(0, 3).map((id, i) => ({ key: newKey(), name: ['빠른', '중간', '높은'][i], model: id, tier: ['', 'standard', 'pro'][i], external: true, provider: modelOf(id)?.provider || '', cost: 0, on: i < 2 }))
  }
}
const sums = async () => { learned.value = await api('/admin/learned').catch(() => null) }
const learnedLine = computed(() => {
  const x = learned.value
  if (!x?.ways) return ''
  const en = `Last ${x.days} days · ${x.ways} learned way(s) · used ${x.used}×, done ${x.did} · missed ${x.missed} · unknown ${x.unknown}${x.watching ? ` · being watched ${x.watching}` : ''}`
  return isEnglish ? en : `지난 ${x.days}일 회사 전체 · 배운 방식 ${x.ways}개 · 쓴 횟수 ${x.used}번 · 해냄 ${x.did}번 · 못 함 ${x.missed}번 · 미확인 ${x.unknown}번${x.watching ? ` · 하루 관찰 ${x.watching}번` : ''}`
})
const cents = (v) => (v == null ? (isEnglish ? 'unknown' : '모름') : `$${v < 0.01 ? v.toFixed(4) : v.toFixed(2)}`)
onMounted(async () => {
  sums()
  try { fill(await api('/admin/model-retry')); loaded.value = true } catch { err.value = '설정을 불러오지 못했어요.' }
})
function add() {
  form.steps.push({ key: newKey(), name: '', model: '', tier: 'pro', external: true, provider: '', cost: 0, on: false })
}
function move(i, by) {
  const [x] = form.steps.splice(i, 1)
  form.steps.splice(i + by, 0, x)
  form.steps[0].on = true
}
function take(i) { form.steps.splice(i, 1); if (form.steps[0]) form.steps[0].on = true }
// (the top plan tier costs the most: it is off until the administrator turns it on)
function tiered(s, i) { if (i && s.tier === 'pro') s.on = false }
function picked(s) { const p = modelOf(s.model)?.provider; if (p && !s.provider) s.provider = p; s.tested = null }
const canAdd = computed(() => form.steps.length < 6)

async function save() {
  if (busy.value) return
  busy.value = true; note.value = ''; err.value = ''
  try {
    fill(await api('/admin/model-retry', { method: 'PUT', body: {
      enabled: form.enabled, raise: { enabled: form.raise, dayLimit: Math.round(Number(form.dayLimit)), learn: form.learn, learnDay: Math.round(Number(form.learnDay)) }, budget: micro(form.budget), retentionDays: Math.round(Number(form.retentionDays)),
      steps: form.steps.map((x) => ({ key: x.key, name: x.name, model: x.model, tier: x.tier || null, external: x.external, provider: x.provider, maxCost: micro(x.cost), on: x.on })) } }))
    note.value = form.enabled || form.raise ? '저장했어요. 회사의 모든 사람에게 바로 적용돼요.' : '저장했어요. 모델 올리기와 단계별 답변은 꺼져 있어요.'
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
        <div class="main"><b>더 높은 모델로 올리기</b><small>일하는 중이나 끝난 답에서 사람이 눌러 다음 등급에 맡겨요. 요금제에 있는 등급까지만, 자기가 시킨 일만 올릴 수 있어요.</small></div>
        <button class="switch" :class="{ on: form.raise }" role="switch" :aria-checked="form.raise" aria-label="더 높은 모델로 올리기" data-test="mr-admin-raise" @click="form.raise = !form.raise"><i /></button>
      </div>
      <div v-if="form.raise" class="li"><label class="day">한 사람이 하루에 올릴 수 있는 횟수 <input v-model.number="form.dayLimit" class="in num" type="number" min="1" max="100" aria-label="하루 횟수" data-test="mr-admin-day" /> 번</label></div>
      <div v-if="form.raise" class="li">
        <div class="main"><b>해낸 방식 배우기</b><small>더 높은 모델이 일을 해내면 일을 시킨 사람에게 배워 둘지 물어요. 일하는 순서만 남기고, 새로 만들기보다 이미 있는 방식에 더하는 것을 먼저 살펴봐요. 전에 되던 일이 하나라도 안 되면 바꾸지 않아요. 고객 정보가 남아 있으면 저장하지 않아요.</small>
          <small v-if="learnedLine" data-no-i18n data-test="mr-admin-learned">{{ learnedLine }}</small>
          <small v-if="learnedLine && (learned.before != null || learned.after != null)" data-no-i18n>{{ isEnglish ? 'Average cost of one run: higher model' : '한 번에 든 평균 비용 — 배우기 전 더 높은 모델' }} {{ cents(learned.before) }} · {{ isEnglish ? 'since learning' : '배운 뒤 평소 모델' }} {{ cents(learned.after) }}</small></div>
        <button class="switch" :class="{ on: form.learn }" role="switch" :aria-checked="form.learn" aria-label="해낸 방식 배우기" data-test="mr-admin-learn" @click="form.learn = !form.learn"><i /></button>
      </div>
      <div v-if="form.raise && form.learn" class="li"><div><label class="day">회사 전체가 하루에 배울 수 있는 횟수 <input v-model.number="form.learnDay" class="in num" type="number" min="1" max="500" aria-label="회사 전체가 하루에 배울 수 있는 횟수" data-test="mr-admin-learn-day" /> 번</label><small data-no-i18n>{{ isEnglish ? `One person: up to ${Math.max(1, Math.ceil((form.learnDay || 1) / 3))} a day` : `한 사람당 하루 ${Math.max(1, Math.ceil((form.learnDay || 1) / 3))}번까지예요` }}</small></div></div>
      <ul v-if="lacks.length" class="lacks" data-test="mr-admin-lacks"><li v-for="x in lacks" :key="x" :data-lack="x"><Icon name="alert" :size="14" /><span>{{ LACKS[x] }}</span></li></ul>

      <div class="li col">
        <div class="main"><b>모델 등급</b><small>낮은 등급부터 높은 등급 차례로 두세요. 단가가 비싸다고 늘 더 잘하는 것은 아니에요.</small>
          <small v-if="current">에이전트가 평소 쓰는 모델: <span data-no-i18n>{{ current }}</span></small></div>
        <p v-if="suggested" class="hint" data-test="mr-admin-suggested">아직 정한 등급이 없어 이 설치의 모델로 먼저 채워 봤어요. 저장해야 적용돼요.</p>
        <p v-if="!models" class="hint">게이트웨이의 모델 목록을 읽지 못했어요. 모델 별칭을 직접 적어 주세요.</p>
      </div>
      <div v-for="(s, i) in form.steps" :key="s.key" class="li col step" :class="{ off: !s.on }" role="group" :aria-label="`${i + 1}번째 등급`" :data-test="`mr-step-${s.key}`" data-kind="mr-step">
        <div class="head">
          <span class="no">{{ i + 1 }}</span>
          <input v-model="s.name" class="in name" maxlength="30" placeholder="등급 이름" aria-label="등급 이름" data-test="mr-step-name" />
          <span class="tools">
            <button class="ib press" :disabled="!i" aria-label="위로" title="위로" @click="move(i, -1)"><Icon name="chevron" :size="14" class="u" /></button>
            <button class="ib press" :disabled="i === form.steps.length - 1" aria-label="아래로" title="아래로" @click="move(i, 1)"><Icon name="chevron" :size="14" class="d" /></button>
            <button class="ib press" :disabled="form.steps.length <= 2" aria-label="등급 빼기" title="등급 빼기" @click="take(i)"><Icon name="trash" :size="15" /></button>
            <button v-if="i" class="switch sm" :class="{ on: s.on }" role="switch" :aria-checked="s.on" aria-label="이 등급 켜기" :data-test="`mr-step-${s.key}-on`" @click="s.on = !s.on"><i /></button>
          </span>
        </div>
        <div class="fields">
          <select v-if="models" v-model="s.model" class="in" aria-label="모델" :data-test="`mr-step-${s.key}-model`" data-field="model" @change="picked(s)">
            <option value="">모델 고르기</option>
            <option v-if="gone(s)" :value="s.model" data-no-i18n>{{ s.model }}</option>
            <option v-for="m in models" :key="m.id" :value="m.id" data-no-i18n>{{ m.id }}</option>
          </select>
          <input v-else v-model.trim="s.model" class="in" aria-label="모델" placeholder="게이트웨이 모델 별칭" :data-test="`mr-step-${s.key}-model`" />
          <select v-model="s.tier" class="in tiersel" aria-label="요금제 모델 등급" data-field="tier" @change="tiered(s, i)">
            <option value="">모든 요금제</option><option value="fast">빠른 모델 등급</option><option value="standard">표준 모델 등급</option><option value="pro">고급 모델 등급</option>
          </select>
        </div>
        <div class="fields">
          <label class="ck"><input v-model="s.external" type="checkbox" data-field="external" /> 회사 밖으로 나가는 모델</label>
          <input v-if="s.external" v-model.trim="s.provider" class="in prov" maxlength="40" placeholder="제공자 이름" aria-label="제공자 이름" data-field="provider" />
          <label v-if="form.enabled && s.external" class="cost">1회 최대 <input v-model.number="s.cost" class="in num" type="number" min="0" step="0.0001" aria-label="1회 최대 비용(달러)" :data-test="`mr-step-${s.key}-cost`" /> 달러</label>
        </div>
        <p v-if="!s.on && s.tier === 'pro'" class="fine" data-test="mr-step-off">고급 모델 등급은 꺼진 채로 시작해요. 쓰려면 위의 단추로 켜 주세요.</p>
        <p v-if="gone(s)" class="bad" data-test="mr-step-gone">쓸 수 없음 · 게이트웨이 목록에 없는 모델이에요. 이 등급은 건너뛰어요.</p>
        <p v-else-if="form.raise && notAgent(s)" class="bad" data-test="mr-step-not-agent">쓸 수 없음 · 에이전트 서비스가 허용하지 않은 모델이에요. 이 등급은 건너뛰어요.</p>
        <p v-else-if="s.tested" class="fine" data-test="mr-step-tested"><Icon name="check" :size="13" /> 에이전트로 써 봤어요</p>
      </div>
      <div v-if="canAdd" class="li"><button class="addb press" data-test="mr-admin-add" @click="add"><Icon name="plus" :size="15" /> 등급 더하기</button></div>

      <div class="li">
        <div class="main"><b>작업이 실패하면 다음 모델로</b><small>질문 · 초안 · 계획과 글 추출에서 답이 검증을 통과하지 못하면 한 단계씩 올려요. 사람마다 요금제 좌석이 허용하는 모델 등급까지만 쓰고, 회사 밖 모델로 넘길 때는 그 글마다 본인이 동의해야 해요.</small></div>
        <button class="switch" :class="{ on: form.enabled }" role="switch" :aria-checked="form.enabled" aria-label="단계별 모델 전환" data-test="mr-admin-enabled" @click="form.enabled = !form.enabled"><i /></button>
      </div>
      <div class="li col">
        <div class="pair">
          <label v-if="form.enabled">한 번 실행의 비용 한도 <input v-model.number="form.budget" class="in num" type="number" min="0" step="0.0001" aria-label="한 번 실행의 비용 한도(달러)" data-test="mr-admin-budget" /> 달러</label>
          <label>기록 보관 <input v-model.number="form.retentionDays" class="in num" type="number" min="1" max="3650" aria-label="기록 보관 기한(일)" data-test="mr-admin-days" /> 일</label>
        </div>
        <small class="hint">보관 기한이 지난 실행 기록과 승인하지 않은 제안은 하루 한 번 지워요. 승인해서 내 스킬이 된 것은 지우지 않아요.</small>
      </div>
      <div class="li end">
        <p v-if="note" class="ok" role="status" data-test="mr-admin-note">{{ note }}</p>
        <p v-if="err" class="ferr" role="alert" data-test="mr-admin-error">{{ err }}</p>
        <p v-if="busy && form.raise" class="ok" role="status">등급마다 에이전트로 한 번 써 보는 중이에요.</p>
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
.no { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--field-bg); font-size: 13px; }
.step.off .fields { opacity: .5; }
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
.day { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; color: var(--text-secondary); }
.lacks { list-style: none; margin: 14px 0 0; padding: 12px 14px; border-radius: 16px; background: var(--cell-bg); display: flex; flex-direction: column; gap: 8px; font-size: 14px; line-height: 1.45; }
.lacks li { display: flex; gap: 8px; align-items: baseline; word-break: keep-all; overflow-wrap: anywhere; }
.lacks :deep(svg) { flex: none; color: var(--color-attention); }
.in.name { flex: 1 1 140px; min-width: 0; font-weight: 500; }
.tools { margin-left: auto; display: flex; align-items: center; gap: 2px; }
.tools .switch { margin-left: 8px; }
.ib { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; color: var(--text-secondary); }
.ib:disabled { opacity: .3; cursor: default; }
.ib .u { rotate: -90deg; } .ib .d { rotate: 90deg; }
.fields > .tiersel { flex: 0 1 180px; } .fields > .prov { flex: 1 1 140px; }
select.in { appearance: auto; max-width: 100%; }
.ck { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; color: var(--text-secondary); }
.ck input { width: 18px; height: 18px; accent-color: var(--ink); }
.bad, .fine { margin: 0; font-size: 13px; line-height: 1.45; } .bad { color: var(--color-error); } .fine { color: var(--text-secondary); }
.addb { min-height: 44px; padding: 0 18px; display: inline-flex; align-items: center; gap: 6px; border-radius: 22px; background: var(--button-bg); border: 1px solid var(--hairline); font-size: 14px; }
@media (max-width: 480px) {
  .list { padding: 4px 16px; }
  .in.num { width: 92px; }
}
</style>

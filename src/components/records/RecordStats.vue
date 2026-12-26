<script setup>
// 통계: 모든 프로세스에 같은 것(건 수 · 걸린 시간 · 고른 갈래 · 지금 단계)과 이 프로세스의 것(연결과 함께 확인한 통계). 볼 때 셈한다.
import { ref, computed, watch } from 'vue'
import { call, numText, span } from './recordsApi.js'
import BarRows from './BarRows.vue'
import MonthBars from './MonthBars.vue'
import WayBars from './WayBars.vue'

const props = defineProps({ rec: { type: Object, required: true }, tick: { type: Number, default: 0 } })
const s = ref(null), err = ref(''), from = ref('')
const RANGE = [{ m: 0, t: '전체 기간' }, { m: 3, t: '최근 3달' }, { m: 12, t: '최근 1년' }]
const range = ref(0)
async function load() {
  try { s.value = await call(`/records/${props.rec.id}/stats${from.value ? `?from=${from.value}` : ''}`); err.value = '' } catch (e) { err.value = e.message }
}
watch(range, (m) => { if (!m) { from.value = ''; return } const d = new Date(); d.setMonth(d.getMonth() - m); from.value = d.toISOString().slice(0, 10) })
watch(() => [from.value, props.tick], load, { immediate: true })
const steps = computed(() => (s.value?.steps || []).filter((x) => x.median !== null).map((x) => ({ label: x.name, value: x.median, text: span(x.median), tip: `「${x.name}」 ${x.done}번 끝남 · 평균 ${span(x.avg)}${x.again ? ` · 다시 한 건 ${x.again}건` : ''}` })))
const reach = computed(() => (s.value?.steps || []).filter((x) => x.now).map((x) => ({ label: x.name, value: x.now, text: `${x.now}건` })))
const slow = computed(() => { const l = steps.value; return l.length > 1 ? [...l].sort((a, b) => b.value - a.value)[0] : null })
const single = computed(() => (s.value?.own || []).filter((o) => !o.groups && !o.months && !o.periods))
const charts = computed(() => (s.value?.own || []).filter((o) => o.groups || o.months))
const ways = computed(() => (s.value?.own || []).filter((o) => o.periods))
const unitText = (o, v) => (v === null || v === undefined ? '' : o.unit === '%' ? `${numText(v)}%` : o.kind === 'count' ? `${numText(v)}개` : numText(v))
const rowsOf = (o) => o.groups.map((g) => ({ label: g.label, value: g.few ? null : g.value, text: g.few ? '건이 적어 가림' : g.value === null ? '적은 값 없음' : unitText(o, g.value) }))
const table = ref(false)
</script>

<template>
  <div class="st" data-testid="record-stats">
    <div class="bar">
      <div class="seg" role="group" aria-label="기간"><button v-for="r in RANGE" :key="r.m" class="press" :class="{ on: range === r.m }" :aria-pressed="range === r.m" @click="range = r.m">{{ r.t }}</button></div>
      <span class="sp" /><button class="b sm press" :aria-pressed="table" @click="table = !table">{{ table ? '그래프로 보기' : '표로 보기' }}</button>
    </div>
    <p v-if="err" class="bad">{{ err }}</p>
    <template v-if="s">
      <p v-if="s.scope === 'mine'" class="note">내가 함께한 건만으로 셈한 숫자예요.</p>
      <p v-if="!s.cases.total" class="empty">아직 셈할 건이 없어요. 이 프로세스의 단계가 끝나면 여기에 숫자가 보여요.</p>
      <template v-else>
        <div class="tiles">
          <div class="tile"><span>모든 건</span><b>{{ `${s.cases.total}건` }}</b><small><span>{{ `진행 중 ${s.cases.running} · 끝남 ${s.cases.done}` }}</span><span v-if="s.cases.early">{{ ` · 중간에 마침 ${s.cases.early}` }}</span></small></div>
          <div class="tile"><span>시작부터 끝까지</span><b>{{ s.finish.n ? span(s.finish.median) : '—' }}</b><small>{{ s.finish.n ? `끝난 ${s.finish.n}건의 가운데 값 · 평균 ${span(s.finish.avg)}` : '아직 끝난 건이 없어요' }}</small></div>
          <div v-if="slow" class="tile"><span>가장 오래 걸리는 단계</span><b class="nm" data-no-i18n>{{ slow.label }}</b><small>{{ `한 번에 ${slow.text}` }}</small></div>
          <div v-for="o in single" :key="o.id" class="tile" data-testid="record-own"><span data-no-i18n>{{ o.label }}</span>
            <template v-if="o.sealed"><b class="nm">가림</b><small>민감한 항목으로 나눈 통계예요. 그 항목을 모두 볼 수 있는 사람에게만 보여요.</small></template>
            <template v-else-if="o.whole"><b class="nm">가림</b><small>민감한 항목이라 전체 기간으로만 보여요</small></template>
            <template v-else-if="o.few"><b class="nm">가림</b><small>{{ `민감한 항목이라 ${s.k}건 이상이어야 보여요` }}</small></template>
            <template v-else-if="o.kind === 'repeat'"><b>{{ o.value === null ? '—' : `${numText(o.value)}%` }}</b><small>{{ `${o.of}건 가운데 ${o.n}건이 이 단계를 다시 함` }}</small></template>
            <template v-else><b>{{ o.value === null ? '—' : unitText(o, o.value) }}</b><small>{{ o.kind === 'count' ? `「${o.object}」의 수` : `값이 있는 ${o.n}개로 셈함 (모두 ${o.of}개)` }}</small></template></div>
        </div>

        <div class="grid">
          <section v-for="o in ways" :key="o.id" class="card" data-testid="record-own"><h3 data-no-i18n>{{ o.label }}</h3>
            <p class="cap">{{ o.by === 'week' ? `최근 12주 동안 고른 길 ${o.of}번 · 주는 월요일부터` : `최근 14일 동안 고른 길 ${o.of}번` }}</p>
            <WayBars v-if="o.periods.length" :periods="o.periods" :series="o.series" :table="table" /><p v-else class="cap">아직 고른 길이 없어요</p></section>
          <section v-for="o in charts" :key="o.id" class="card" data-testid="record-own"><h3 data-no-i18n>{{ o.label }}</h3>
            <p class="cap"><span data-no-i18n>{{ o.object }}</span> <span>{{ `${o.of ?? o.months.reduce((a, m) => a + m.n, 0)}개` }}</span><span v-if="o.guarded">{{ ` · 민감한 항목이라 ${s.k}건이 안 되는 묶음은 가려요` }}</span></p>
            <MonthBars v-if="o.months" :months="o.months" :series="[{ key: 'n', label: '개수' }]" :table="table" />
            <BarRows v-else :rows="rowsOf(o)" :table="table" /><p v-if="o.more" class="cap">{{ `그 밖에 ${o.more}개가 더 있어요` }}</p></section>
          <section v-for="w in s.ways" :key="w.step" class="card" data-testid="record-ways"><h3>{{ `「${w.name}」 다음에 어디로 갔나` }}</h3>
            <p class="cap"><span>{{ `길을 고른 ${w.total}번 가운데 각 길의 비율` }}</span><span v-if="w.none">{{ ` · 고른 길이 남지 않은 ${w.none}번은 뺐어요` }}</span></p>
            <BarRows :rows="w.options.map((x) => ({ label: x.label, value: x.share, text: `${Math.round(x.share)}% (${x.n}번)` }))" :max="100" :table="table" /></section>
          <section v-if="steps.length" class="card"><h3>단계마다 걸린 시간</h3><p class="cap">일이 온 때부터 끝낸 때까지, 가운데 값</p><BarRows :rows="steps" :table="table" /></section>
          <section v-if="reach.length" class="card"><h3>지금 기다리는 단계</h3><p class="cap">{{ `진행 중인 ${s.cases.running}건이 지금 있는 곳` }}</p><BarRows :rows="reach" :table="table" /></section>
          <section v-if="s.months.length > 1" class="card"><h3>달마다 시작하고 끝난 건</h3><p class="cap">건 수</p><MonthBars :months="s.months" :series="[{ key: 'started', label: '시작' }, { key: 'ended', label: '끝남' }]" :table="table" /></section>
        </div>
        <p class="note">취소한 건은 빼고 셈해요. 통계 항목은 「연결」에서 고를 수 있어요.</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.bar { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; flex-wrap: wrap; }
.seg { display: inline-flex; padding: 3px; border-radius: 19px; background: var(--field-bg); gap: 2px; }
.seg button { height: 32px; padding: 0 14px; border-radius: 16px; font-size: 13.5px; color: var(--text-secondary); white-space: nowrap; }
.seg button.on { background: var(--regular-solid-bg); color: var(--text-primary); }
.sp { flex: 1; }
.b { height: 36px; padding: 0 14px; border-radius: 18px; font-size: 13.5px; background: var(--button-bg); color: var(--text-primary); }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(max(190px, 30%), 1fr)); gap: 10px; margin-bottom: 12px; }
.tile, .card { border: 1px solid var(--hairline); border-radius: 18px; background: var(--regular-solid-bg); padding: 14px 16px; min-width: 0; }
.tile { display: flex; flex-direction: column; gap: 3px; }
.tile > span { font-size: 13px; color: var(--text-secondary); }
.tile b { font-size: 26px; font-weight: 600; letter-spacing: -.02em; overflow-wrap: anywhere; }
.tile b.nm { font-size: 19px; line-height: 1.5; }
.tile small { font-size: 12.5px; color: var(--text-secondary); line-height: 1.45; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 12px; }
h3 { margin: 0; font-size: 15px; font-weight: 600; }
.cap { margin: 3px 0 10px; font-size: 12.5px; color: var(--text-secondary); line-height: 1.45; }
.note { font-size: 13px; color: var(--text-secondary); margin: 8px 2px; }
.empty { padding: 28px 20px; text-align: center; color: var(--text-secondary); font-size: 14.5px; }
.bad { color: var(--color-error); }
@media (max-width: 640px) { .tiles { grid-template-columns: 1fr 1fr; } .tile { padding: 12px; } .tile b { font-size: 22px; } }
</style>

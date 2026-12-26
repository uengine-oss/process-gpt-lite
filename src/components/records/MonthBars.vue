<script setup>
// 달마다의 수: 세로 막대. 계열이 둘이면 범례를 둔다. 빈 달은 0 으로 자리를 지킨다.
import { computed } from 'vue'
const props = defineProps({ months: { type: Array, required: true }, series: { type: Array, required: true }, table: { type: Boolean, default: false } })
const top = computed(() => Math.max(1, ...props.months.flatMap((m) => props.series.map((s) => m[s.key] || 0))))
const name = (m) => `${Number(m.slice(5))}월`
const every = computed(() => Math.ceil(props.months.length / 12))
const tip = (m) => `${m.month.slice(0, 4)}년 ${name(m.month)} · ${props.series.map((s) => `${s.label} ${m[s.key] || 0}`).join(' · ')}`
</script>
<template>
  <div>
    <p v-if="series.length > 1 && !table" class="lg"><span v-for="(s, i) in series" :key="s.key"><i :class="`c${i}`" />{{ s.label }}</span></p>
    <table v-if="table"><thead><tr><th>달</th><th v-for="s in series" :key="s.key">{{ s.label }}</th></tr></thead><tbody><tr v-for="m in months" :key="m.month"><td data-no-i18n>{{ m.month }}</td><td v-for="s in series" :key="s.key">{{ m[s.key] || 0 }}</td></tr></tbody></table>
    <div v-else class="mb" role="img" aria-label="달마다의 수를 보이는 막대그래프 — 「표로 보기」에 숫자가 있어요">
      <div v-for="(m, k) in months" :key="m.month" class="m" :title="tip(m)">
        <div class="bs"><div v-for="(s, i) in series" :key="s.key" class="col"><small>{{ m[s.key] || '' }}</small><i :class="`c${i}`" :style="{ height: `${((m[s.key] || 0) / top) * 84}px` }" /></div></div>
        <span>{{ k % every ? '' : name(m.month) }}</span>
      </div>
    </div>
  </div>
</template>
<style scoped>
.mb { display: flex; gap: 4px; align-items: flex-end; }
.m { flex: 1; min-width: 0; text-align: center; border-radius: 6px; }
.m:hover { background: var(--cell-bg); }
.bs { display: flex; gap: 2px; justify-content: center; align-items: flex-end; height: 106px; border-bottom: 1px solid var(--hairline); }
.col { flex: 0 1 20px; display: flex; flex-direction: column; align-items: stretch; }
.col small { font-size: 11px; color: var(--text-secondary); }
i { display: block; border-radius: 4px 4px 0 0; }
.c0 { background: #257de0; } .c1 { background: #f47230; }
[data-theme="dark"] .c0 { background: #338ced; } [data-theme="dark"] .c1 { background: #e76624; }
.m > span { font-size: 11.5px; color: var(--text-secondary); white-space: nowrap; }
.lg { display: flex; gap: 14px; margin: 0 0 8px; font-size: 12.5px; color: var(--text-secondary); }
.lg span { display: inline-flex; gap: 5px; align-items: center; } .lg i { width: 10px; height: 10px; border-radius: 3px; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { padding: 7px 4px; border-top: 1px solid var(--hairline); text-align: right; font-weight: 400; font-variant-numeric: tabular-nums; }
th:first-child, td:first-child { text-align: left; }
</style>

<script setup>
// 날 · 주마다 한 단계에서 고른 길: 쌓은 세로 막대(기간 하나에 막대 하나, 길마다 한 조각). 길은 이름 순서로 색을 받아 수가 바뀌어도 색이 그대로다.
// 숫자는 「표로 보기」와 막대에 올렸을 때 모두 보인다(합계는 막대 위에) — 색만으로 가르지 않는다.
import { computed } from 'vue'
const props = defineProps({ periods: { type: Array, required: true }, series: { type: Array, required: true }, table: { type: Boolean, default: false } })
const sum = (p) => props.series.reduce((a, s) => a + (p[s.key] || 0), 0)
const top = computed(() => Math.max(1, ...props.periods.map(sum)))
const name = (at) => `${Number(at.slice(5, 7))}.${Number(at.slice(8))}`
const every = computed(() => Math.ceil(props.periods.length / 8))
const parts = (p) => props.series.map((s, i) => ({ ...s, i, v: p[s.key] || 0 })).filter((x) => x.v)
const tip = (p) => `${p.at} · ${sum(p) ? parts(p).map((x) => `${x.label} ${x.v}`).join(' · ') : 0}`
</script>
<template>
  <div>
    <p v-if="!table" class="lg"><span v-for="(s, i) in series" :key="s.key"><i :class="`c${i % 8}`" /><span data-no-i18n>{{ s.label }}</span> {{ s.n }}</span></p>
    <div v-if="table" class="tw"><table><thead><tr><th>시작한 날</th><th v-for="s in series" :key="s.key" data-no-i18n>{{ s.label }}</th></tr></thead><tbody><tr v-for="p in periods" :key="p.at"><td data-no-i18n>{{ p.at }}</td><td v-for="s in series" :key="s.key">{{ p[s.key] || 0 }}</td></tr></tbody></table></div>
    <div v-else class="wb" role="img" aria-label="기간마다 고른 길을 보이는 막대그래프 — 「표로 보기」에 숫자가 있어요">
      <div v-for="(p, k) in periods" :key="p.at" class="m" :title="tip(p)">
        <div class="bs"><small>{{ sum(p) || '' }}</small><i v-for="x in parts(p)" :key="x.key" :class="`c${x.i % 8}`" :style="{ height: `${(x.v / top) * 84}px` }" /></div>
        <span>{{ k % every ? '' : name(p.at) }}</span>
      </div>
    </div>
  </div>
</template>
<style scoped>
.wb { display: flex; gap: 4px; align-items: flex-end; }
.m { flex: 1; min-width: 0; text-align: center; border-radius: 6px; }
.m:hover { background: var(--cell-bg); }
.bs { display: flex; flex-direction: column; gap: 2px; justify-content: flex-end; align-items: center; height: 112px; border-bottom: 1px solid var(--hairline); }
.bs small { font-size: 11px; color: var(--text-secondary); }
.bs i { width: min(22px, 80%); }
.bs small + i { border-radius: 4px 4px 0 0; }
i { display: block; flex: none; }
.c0 { background: #257de0; } .c1 { background: #f47230; } .c2 { background: #00b894; } .c3 { background: #f2a600; } .c4 { background: #ee7fac; } .c5 { background: #008a17; } .c6 { background: #6a4ce2; } .c7 { background: #ec4647; }
[data-theme="dark"] .c0 { background: #338ced; } [data-theme="dark"] .c1 { background: #e76624; } [data-theme="dark"] .c2 { background: #00a888; } [data-theme="dark"] .c3 { background: #d28e05; }
[data-theme="dark"] .c4 { background: #e24d8b; } [data-theme="dark"] .c5 { background: #0aac23; } [data-theme="dark"] .c6 { background: #9887ef; } [data-theme="dark"] .c7 { background: #eb6263; }
.m > span { font-size: 11.5px; color: var(--text-secondary); white-space: nowrap; }
.lg { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0 0 8px; font-size: 12.5px; color: var(--text-secondary); }
.lg > span { display: inline-flex; gap: 5px; align-items: center; } .lg i { width: 10px; height: 10px; border-radius: 3px; }
.tw { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { padding: 7px 4px; border-top: 1px solid var(--hairline); text-align: right; font-weight: 400; font-variant-numeric: tabular-nums; white-space: nowrap; }
th:first-child, td:first-child { text-align: left; }
</style>

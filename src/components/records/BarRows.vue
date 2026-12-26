<script setup>
// 한 가지 크기를 견주는 가로 막대: 이름 · 막대 · 숫자가 한 줄. 값마다 숫자를 적으므로 축은 두지 않는다.
import { computed } from 'vue'
const props = defineProps({ rows: { type: Array, required: true }, max: { type: Number, default: 0 }, table: { type: Boolean, default: false } })
const top = computed(() => props.max || Math.max(...props.rows.map((r) => r.value || 0), 1))
</script>
<template>
  <table v-if="table"><tbody><tr v-for="(r, i) in rows" :key="i"><th scope="row" data-no-i18n>{{ r.label }}</th><td>{{ r.text }}</td></tr></tbody></table>
  <ul v-else><li v-for="(r, i) in rows" :key="i" :title="r.tip || `${r.label} · ${r.text}`"><span class="l" data-no-i18n>{{ r.label }}</span><span class="t"><i v-if="r.value" :style="{ width: `${Math.max(1.5, (r.value / top) * 100)}%` }" /></span><span class="v">{{ r.text }}</span></li></ul>
</template>
<style scoped>
ul { list-style: none; margin: 0; padding: 0; }
li { display: grid; grid-template-columns: minmax(80px, 34%) 1fr auto; gap: 10px; align-items: center; padding: 6px 0; font-size: 13.5px; border-radius: 6px; }
li:hover { background: var(--cell-bg); }
.l { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.t { height: 14px; display: block; border-left: 1px solid var(--hairline); }
i { display: block; height: 100%; border-radius: 0 4px 4px 0; background: #257de0; }
[data-theme="dark"] i { background: #338ced; }
.v { color: var(--text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; min-width: 62px; text-align: right; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { padding: 7px 4px; border-top: 1px solid var(--hairline); font-weight: 400; text-align: left; }
td { text-align: right; font-variant-numeric: tabular-nums; }
</style>

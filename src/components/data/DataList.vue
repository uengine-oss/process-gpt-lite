<script setup>
// 답에 든 목록: 건이나 행이 한 줄씩. 누르면 그 자료나 건으로 간다
import { useRouter } from 'vue-router'
import { numText } from './dataApi.js'
defineProps({ list: { type: Object, required: true }, label: { type: String, default: '찾은 목록' } })
const router = useRouter(), num = (c) => c.kind === 'number' || c.kind === 'money'
const cell = (c, v, unit = c.unit) => (v === null || v === undefined || v === '' ? '—' : num(c) ? `${numText(v)}${unit ? ` ${unit}` : ''}` : c.kind === 'checkbox' ? (String(v) === 'true' ? '예' : '아니오') : String(v))
</script>

<template>
  <div class="scr" tabindex="0" role="region" :aria-label="label"><table class="ls" data-testid="data-stat-list"><thead><tr><th v-for="(c, i) in list.columns" :key="i" :class="{ n: num(c) }" data-no-i18n>{{ c.label }}</th></tr></thead>
    <tbody><tr v-for="(x, k) in list.rows" :key="k" :class="{ go: x.url }" data-testid="data-stat-item" @click="x.url && router.push(x.url)"><td v-for="(c, i) in list.columns" :key="i" :class="{ n: num(c) }" :data-no-i18n="c.kind === 'checkbox' ? null : true"><router-link v-if="!i && x.url" :to="x.url" @click.stop>{{ cell(c, x.cells[i], x.units?.[i] || c.unit) }}</router-link><template v-else>{{ cell(c, x.cells[i], x.units?.[i] || c.unit) }}</template></td></tr></tbody></table></div>
  <p v-if="list.total > list.rows.length" class="sum">{{ `모두 ${numText(list.total)}건 가운데 앞의 ${list.rows.length}건만 보여 드려요.` }}</p>
</template>

<style scoped>
.scr { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 13.5px; } th, td { padding: 7px 6px; border-top: 1px solid var(--hairline); text-align: left; font-weight: 400; white-space: nowrap; } th { color: var(--text-secondary); font-size: 12.5px; border-top: 0; } .n { text-align: right; font-variant-numeric: tabular-nums; }
.ls td { max-width: 280px; overflow: hidden; text-overflow: ellipsis; } .ls a { color: inherit; text-decoration: underline; } .ls tr.go { cursor: pointer; } .ls tr.go:hover td { background: var(--cell-bg); } .sum { margin: 8px 0 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); }
@media (max-width: 760px) { .ls td { padding: 0 6px; height: 44px; } .ls a { display: block; line-height: 44px; overflow: hidden; text-overflow: ellipsis; } }
</style>

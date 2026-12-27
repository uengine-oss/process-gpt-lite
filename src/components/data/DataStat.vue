<script setup>
// 통계 하나: 큰 숫자 · 막대 · 표 · 행 목록. 몇 건으로 셌는지(first)가 숫자보다 먼저 오고, 어디서 찾았고 무엇을 셌는지(서버가 계획에서 만든 말)와 빠진 건수를 늘 함께 적는다.
// 행을 누르면 그 자료나 건으로 간다. named: 저장한 통계(이름이 앞에 온다)
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { numText } from './dataApi.js'
const props = defineProps({ r: { type: Object, required: true }, slim: { type: Boolean, default: false }, named: { type: Boolean, default: false } })
const router = useRouter(), table = ref(false), outs = ref(false)
const text = (i, v) => { if (v === null || v === undefined) return '—'; const m = props.r.measures[i]; if (m.kind === 'date') return String(v).slice(0, 10); return `${numText(v)}${m.unit ? ` ${m.unit}` : ''}` }
const cur = computed(() => props.r.groups?.findIndex((g) => g.currency) ?? -1)
const label = (x) => x.labels.filter((_, i) => i !== cur.value).join(' · ')
const val = (x, i) => `${text(i, x.values[i])}${cur.value >= 0 && props.r.measures[i].kind === 'money' ? ` ${x.labels[cur.value]}` : ''}`
// amounts of two currencies are never one length on one scale
const top = computed(() => { const m = new Map(); for (const x of props.r.rows) { const k = cur.value >= 0 ? x.keys[cur.value] : ''; m.set(k, Math.max(m.get(k) || 0, Math.abs(Number(x.values[0]) || 0))) } return m })
const wide = (x) => { const t = top.value.get(cur.value >= 0 ? x.keys[cur.value] : '') || 1; const v = Math.abs(Number(x.values[0]) || 0); return v ? Math.max(1.5, (v / t) * 100) : 0 }
const plain = computed(() => !props.r.groups?.some((g) => !g.currency))
const open = (x) => { const g = props.r.groups[0]; if (g?.ref && x.keys[0]) router.push(`/data/${encodeURIComponent(g.ref)}/${x.keys[0]}`) }
const cell = (c, v, unit = c.unit) => (v === null || v === undefined || v === '' ? '—' : c.kind === 'number' || c.kind === 'money' ? `${numText(v)}${unit ? ` ${unit}` : ''}` : String(v))
const time = computed(() => props.r.chart === 'line' && !!props.r.groups?.[0]?.by && props.r.groups.length === 1 && props.r.measures.length === 1 && props.r.rows.length > 1 && props.r.rows.length <= 24)
</script>

<template>
  <figure class="st" data-testid="data-stat">
    <p v-if="r.first && !named" class="first" data-testid="data-stat-first" data-no-i18n>{{ r.first }}</p>
    <figcaption><b data-no-i18n>{{ r.title }}</b><button v-if="!plain && !r.hidden && !r.list && r.rows.length" class="lk tg" @click="table = !table">{{ table ? '그림으로 보기' : '표로 보기' }}</button></figcaption>
    <p v-if="r.first && named" class="first" data-testid="data-stat-first" data-no-i18n>{{ r.first }}</p>
    <template v-if="r.list">
      <p v-if="!r.list.rows.length" class="nil">조건에 맞는 것이 없어요. 조건을 바꿔 다시 물어봐 주세요.</p>
      <div v-else class="scr" tabindex="0" role="region" aria-label="찾은 목록"><table class="ls" data-testid="data-stat-list"><thead><tr><th v-for="(c, i) in r.list.columns" :key="i" :class="{ n: c.kind === 'number' || c.kind === 'money' }" data-no-i18n>{{ c.label }}</th></tr></thead>
        <tbody><tr v-for="(x, k) in r.list.rows" :key="k" :class="{ go: x.url }" data-testid="data-stat-item" @click="x.url && router.push(x.url)"><td v-for="(c, i) in r.list.columns" :key="i" :class="{ n: c.kind === 'number' || c.kind === 'money' }" data-no-i18n><router-link v-if="!i && x.url" :to="x.url" @click.stop>{{ cell(c, x.cells[i], x.units?.[i] || c.unit) }}</router-link><template v-else>{{ cell(c, x.cells[i], x.units?.[i] || c.unit) }}</template></td></tr></tbody></table></div>
      <p v-if="r.list.total > r.list.rows.length" class="sum">{{ `모두 ${numText(r.list.total)}건 가운데 앞의 ${r.list.rows.length}건만 보여 드려요.` }}</p>
    </template>
    <p v-else-if="!r.rows.length && !r.hidden" class="nil">아직 셀 자료가 없어요.</p>
    <template v-else-if="plain">
      <div v-for="(x, k) in r.rows" :key="k" class="nums"><span v-for="(m, i) in r.measures" :key="i"><strong data-testid="data-stat-number" data-no-i18n>{{ val(x, i) }}</strong><small v-if="r.measures.length > 1" data-no-i18n>{{ m.label }}</small></span></div>
    </template>
    <div v-else-if="table || r.measures.length > 1 || r.chart === 'table'" class="scr"><table><thead><tr><th v-for="g in r.groups" :key="g.column" data-no-i18n>{{ g.label }}</th><th v-for="(m, i) in r.measures" :key="i" class="n" data-no-i18n>{{ m.label }}</th></tr></thead>
      <tbody><tr v-for="(x, k) in r.rows" :key="k"><td v-for="(l, i) in x.labels" :key="i" data-no-i18n>{{ l }}</td><td v-for="(m, i) in r.measures" :key="i" class="n" data-no-i18n>{{ text(i, x.values[i]) }}</td></tr></tbody></table></div>
    <div v-else-if="time" class="mb"><div v-for="(x, k) in r.rows" :key="k" class="m" :title="`${label(x)} · ${val(x, 0)}`"><small data-no-i18n>{{ x.values[0] === null ? '' : numText(x.values[0]) }}</small><i :style="{ height: `${wide(x)}px` }" /><span data-no-i18n>{{ x.labels[0] }}</span></div></div>
    <ul v-else><li v-for="(x, k) in r.rows" :key="k" :class="{ go: r.groups[0].ref && x.keys[0] }" data-testid="data-stat-row" :tabindex="r.groups[0].ref && x.keys[0] ? 0 : null" @click="open(x)" @keydown.enter="open(x)"><span class="l" data-no-i18n>{{ label(x) }}</span><span class="t"><i v-if="wide(x)" :style="{ width: `${wide(x)}%` }" /></span><span class="v" data-no-i18n>{{ val(x, 0) }}</span></li></ul>
    <p v-if="!r.list && !plain && r.measures[0].total && r.rows.length > 1" class="sum">모두 더하면 <b data-no-i18n>{{ text(0, r.measures[0].total) }}</b></p>
    <p v-if="r.cases && !(r.measures[0]?.op === 'count' && (r.rows.length > 1 ? r.measures[0].total : r.rows[0]?.values[0]) == r.cases)" class="sum">{{ `여러 단계에 있는 건을 한 번씩만 세면 모두 ${numText(r.cases)}건이에요.` }}</p>
    <p v-if="!slim || r.notes.length" class="ex"><span v-if="!slim && r.from" class="fr" data-testid="data-stat-from" data-no-i18n>{{ r.from }}</span><span v-if="!slim" data-testid="data-stat-explain" data-no-i18n>{{ r.explain }}</span><span v-if="!slim && r.how" class="fr" data-testid="data-stat-how" data-no-i18n>{{ r.how }}</span><span v-for="n in r.notes" :key="n" class="nt" data-no-i18n>{{ n }}</span></p>
    <div v-if="r.out?.n" class="out"><button v-if="r.out.cases?.length" class="lk" :aria-expanded="outs" data-testid="data-stat-out" @click="outs = !outs">{{ `사람이 뺀 것 ${numText(r.out.n)}건` }}</button><span v-else>{{ `사람이 뺀 것 ${numText(r.out.n)}건` }}</span>
      <ul v-if="outs" class="oc"><li v-for="c in r.out.cases" :key="c.id"><router-link :to="c.url" data-testid="data-stat-out-case" data-no-i18n>{{ c.name }}</router-link></li></ul>
      <p v-if="outs && r.out.n > r.out.cases.length" class="sum">{{ `이 가운데 ${r.out.cases.length}건만 보여 드려요.` }}</p></div>
    <slot />
  </figure>
</template>

<style scoped>
.st { margin: 0; min-width: 0; }
figcaption { display: flex; gap: 10px; align-items: baseline; margin-bottom: 8px; } figcaption b { flex: 1; font-size: 15.5px; font-weight: 600; overflow-wrap: anywhere; }
.nums { display: flex; gap: 22px; flex-wrap: wrap; } .nums strong { display: block; font-size: 28px; font-weight: 500; letter-spacing: -.02em; overflow-wrap: anywhere; } .nums small { color: var(--text-secondary); font-size: 13px; }
ul { list-style: none; margin: 0; padding: 0; }
li { display: grid; grid-template-columns: minmax(70px, 34%) 1fr auto; gap: 10px; align-items: center; padding: 6px 4px; font-size: 13.5px; border-radius: 8px; } li.go { cursor: pointer; } li.go:hover { background: var(--cell-bg); }
.l { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .t { height: 14px; display: block; border-left: 1px solid var(--hairline); }
i { display: block; height: 100%; border-radius: 0 4px 4px 0; background: #257de0; } [data-theme="dark"] i { background: #338ced; }
.v { font-variant-numeric: tabular-nums; white-space: nowrap; text-align: right; }
.mb { display: flex; gap: 6px; align-items: flex-end; height: 150px; overflow-x: auto; } .mb .m { flex: 1; min-width: 40px; max-width: 74px; text-align: center; font-size: 11.5px; color: var(--text-secondary); } .mb .m i { width: 70%; margin: 2px auto 0; border-radius: 4px 4px 0 0; } .mb .m small { font-size: 11px; } .mb .m span { display: block; border-top: 1px solid var(--hairline); padding-top: 3px; }
.scr { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 13.5px; } th, td { padding: 7px 6px; border-top: 1px solid var(--hairline); text-align: left; font-weight: 400; white-space: nowrap; } th { color: var(--text-secondary); font-size: 12.5px; border-top: 0; } .n { text-align: right; font-variant-numeric: tabular-nums; }
.sum, .ex { margin: 8px 0 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); } .sum b { color: var(--text-primary); font-weight: 600; } .nt { display: block; color: var(--text-primary); } .fr { display: block; } .first { margin: 0 0 10px; padding: 8px 12px; border-radius: 12px; background: var(--warn); font-size: 14.5px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
.ls td { max-width: 280px; overflow: hidden; text-overflow: ellipsis; } .ls a { color: inherit; text-decoration: underline; } .ls tr.go { cursor: pointer; } .ls tr.go:hover td { background: var(--cell-bg); }
.out { font-size: 13px; color: var(--text-secondary); margin-top: 4px; } .out .lk { font-size: 13px; } .oc li { display: block; padding: 0; } .oc a { display: block; padding: 7px 4px; color: var(--text-primary); text-decoration: underline; overflow-wrap: anywhere; }
@media (max-width: 760px) { .tg, .out .lk { min-height: 40px; } .ls td { padding: 0 6px; height: 44px; } .ls a { display: block; line-height: 44px; overflow: hidden; text-overflow: ellipsis; } .oc a { padding: 13px 4px; } li.go { min-height: 40px; box-sizing: border-box; } }
.nil { color: var(--text-secondary); font-size: 14px; margin: 6px 0; }
</style>

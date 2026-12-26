<script setup>
// A goal as it reads: what is to be reached, its number (기준 · 지금 · 목표 — never how much of it is done) and the milestone it is for.
import Icon from '../Icon.vue'
import { kpiText, msDay } from '../../goals.js'
import { useGoals } from './ctx.js'

defineProps({ goal: { type: Object, required: true }, milestones: { type: Array, default: () => [] } })
const { s, en } = useGoals()
</script>

<template>
  <div class="gl">
    <b data-no-i18n data-test="goal-title">{{ goal.title }}</b>
    <span v-if="goal.kpi" class="kpi" data-test="goal-kpi"><span v-if="goal.kpi.name && goal.kpi.name !== goal.title" class="kn" data-no-i18n>{{ goal.kpi.name }}</span>
      <template v-for="[k, l] in [['base', '기준'], ['now', '지금'], ['target', '목표']]" :key="k"><span v-if="kpiText(goal.kpi[k])" class="kv" :class="k"><small>{{ l }}</small><span data-no-i18n>{{ kpiText(goal.kpi[k], goal.kpi.unit) }}</span></span></template></span>
    <small v-for="m in milestones.filter((x) => x.id === goal.milestone)" :key="m.id" class="ms"><Icon name="calendar" :size="12" /><span data-no-i18n>{{ msDay(m, { today: s?.today, en }) }} {{ m.title }}</span></small>
  </div>
</template>

<style scoped>
.gl { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
b { font-size: 14px; font-weight: 500; line-height: 1.45; overflow-wrap: anywhere; }
.kpi { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 12px; font-size: 13px; }
.kn { color: var(--g-soft); }
.kv { white-space: nowrap; }
.kv small { margin-right: 4px; font-size: 12px; color: var(--g-soft); }
.kv.now { font-weight: 600; }
.kv.now small { font-weight: 400; }
.ms { display: flex; align-items: center; gap: 4px; font-size: 12.5px; color: var(--g-soft); }
</style>

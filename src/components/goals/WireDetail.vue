<script setup>
// The pressed wire: the level it is at, the next one and the checkpoints that make it, what was confirmed on the way, and — while it is short
// of what the next milestone wants — the skills that could help (WireSkills.vue); below, the skills put to use on it (the server's record: a
// company's by name, an outside one with where it is from and its licence). At the side on a computer, under its row on a phone.
import { computed } from 'vue'
import WireChecks from './WireChecks.vue'
import WireSkills from './WireSkills.vue'
import { useGoals } from './ctx.js'
import { viewName, nowText, nextHead, nextOf, pastChecks, aheadChecks, msDay, githubUrl, repoOf } from '../../goals.js'

const props = defineProps({ row: { type: Object, required: true }, under: Boolean })
const { s, en } = useGoals()
const w = computed(() => props.row.wire)
const next = computed(() => nextOf(w.value))
// (one the AI says may hold no more is asked about at the top, not again among the past ones)
const back = computed(() => pastChecks(w.value).filter((c) => c.reopen))
const past = computed(() => pastChecks(w.value).filter((c) => !c.reopen))
const ahead = computed(() => aheadChecks(w.value))
const by = computed(() => { const m = s.value?.next?.milestone; return m && props.row.gap ? (en ? `by ${msDay(m, { today: s.value.today, en })} ${m.title}` : `${msDay(m, { today: s.value.today })} ${m.title}까지${props.row.gap > 1 ? ` 「${props.row.wantName}」` : ''}`) : '' })
</script>

<template>
  <article class="dt" :class="{ under }" :aria-label="row.title" data-test="goal-detail" :data-wire="row.id">
    <template v-if="!under"><small class="vw" data-no-i18n>{{ viewName(row.view, en) }}<template v-if="w.about"> · {{ w.about }}</template></small><h3 data-no-i18n data-test="goal-detail-title">{{ row.title }}</h3></template>
    <p class="now"><span>지금</span> <b data-no-i18n data-test="goal-detail-now">{{ nowText(w, en) }}</b></p>
    <template v-if="back.length"><h4>다시 볼 것</h4><WireChecks :list="back" :wire="w" /></template>
    <template v-if="next">
      <h4><span data-no-i18n data-test="goal-detail-next">{{ nextHead(next.name, en) }}</span><em v-if="by" data-no-i18n>{{ by }}</em></h4>
      <WireChecks :list="next.checks || []" :wire="w" />
    </template>
    <p v-else class="note end" data-test="goal-detail-end">마지막 단계까지 다 이뤘어요.</p>
    <WireSkills v-if="row.gap" :key="row.id" :row="row" />
    <template v-if="w.practices?.length">
      <h4>이 줄에 쓴 스킬</h4>
      <!-- (an outside skill's name is a stranger's words: text only; a link only to github.com) -->
      <ul class="used" data-test="goal-practices"><li v-for="(p, i) in w.practices" :key="i" data-test="goal-practice" :data-origin="p.origin"><b data-no-i18n>{{ p.name }}</b><small><span>{{ p.origin === 'outside' ? '바깥' : '회사' }}</span><template v-if="p.origin === 'outside'">
        <a v-if="githubUrl(p.url)" :href="githubUrl(p.url)" target="_blank" rel="noopener noreferrer" data-no-i18n data-test="goal-practice-source">{{ repoOf(p.url) }}</a>
        <span v-if="p.license" data-test="goal-practice-license"><span>라이선스</span> <span data-no-i18n>{{ p.license }}</span></span><span v-else>라이선스 표시 없음</span></template></small></li></ul>
    </template>
    <details v-if="ahead.length" data-test="goal-ahead"><summary data-no-i18n>{{ en ? `Found already for later levels: ${ahead.length}` : `그다음 단계에서 미리 찾은 것 ${ahead.length}개` }}</summary><WireChecks :list="ahead" :wire="w" /></details>
    <details v-if="past.length" data-test="goal-past"><summary data-no-i18n>{{ en ? `Confirmed on the way: ${past.length}` : `지난 단계에서 확인한 것 ${past.length}개` }}</summary><WireChecks :list="past" :wire="w" /></details>
  </article>
</template>

<style scoped>
.dt { min-width: 0; }
.vw { font-size: 12.5px; color: var(--g-soft); }
h3 { margin: 2px 0; font-size: 20px; font-weight: 600; overflow-wrap: anywhere; }
.now { margin: 2px 0 0; font-size: 14px; }
.now b { font-weight: 600; }
h4 { margin: 14px 0 4px; font-size: 14.5px; font-weight: 600; line-height: 1.45; }
h4 em { display: inline-block; margin-left: 8px; font-style: normal; font-size: 12.5px; font-weight: 500; color: var(--g-ring); }
.end { margin-top: 12px; }
details { margin-top: 12px; }
summary { cursor: pointer; padding: 8px 0; font-size: 13px; color: var(--g-soft); }
.used { list-style: none; margin: 0; padding: 0; }
.used li { padding: 6px 0; }
.used b { display: block; font-size: 13.5px; font-weight: 600; overflow-wrap: anywhere; }
.used small { display: flex; flex-wrap: wrap; gap: 0 10px; font-size: 12.5px; color: var(--g-soft); }
.under { padding: 6px 12px 12px; }
</style>

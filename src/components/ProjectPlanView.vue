<script setup>
// The project's plan to read (server lib/projectNote.js — the same GET /threads/:id/note the plan sheet loads, kept by ProjectNote.vue in
// app.plans): 목적 · 쓰는 도구 · 만들 것 · 지킬 것 · 정한 것 and its newest change, as plain text that wraps — a phone reads every word (the
// sheet's one-line inputs cut a long item off). Shown in the files' pile beside the files (ArtifactStack.vue, 2026-12-02 사용자: 「여기 산출물
// 열기를 했을 때 거기에 프로젝트 계획 보기 같은 게 있으면 같이 볼 수 있을 것 같아」). Changing it and going back are the sheet's (「고치기 ·
// 바뀐 기록」 opens it).
import { computed } from 'vue'
import { planSections } from '../artifactScope.js'

// data: {note, id, at, skills, history} as GET /threads/:id/note answers
const props = defineProps({ data: { type: Object, default: null } })
// 목적 · 쓰는 도구 · 만들 것 · 지킬 것 · 정한 것 — an empty one left out (src/artifactScope.js planSections)
const plan = computed(() => planSections(props.data?.note, props.data?.skills))
// the newest change (the sheet's 「바뀐 기록」 has them all)
const last = computed(() => props.data?.history?.[0] || null)
const when = (at) => new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <div class="pv" data-test="plan-view">
    <!-- (its company not decided: read only, and why — as the goals and the milestones say it) -->
    <p v-if="data?.readOnlyWhy" class="none" data-no-i18n data-test="plan-view-blocked">{{ data.readOnlyWhy }}</p>
    <p v-else-if="plan.empty" class="none" data-test="plan-view-empty">아직 비어 있어요. 대화가 이어지면 AI가 채우고, 직접 적을 수도 있어요.</p>
    <section v-if="plan.intent" data-test="plan-view-intent">
      <h4>목적</h4>
      <p class="intent" data-no-i18n>{{ plan.intent }}</p>
    </section>
    <!-- (the sheet's order: 목적 · 쓰는 도구 · 만들 것 · 지킬 것 · 정한 것 — an empty one is left out) -->
    <section v-if="plan.tools.length" data-test="plan-view-tools">
      <h4>쓰는 도구</h4>
      <ul>
        <li v-for="(t, i) in plan.tools" :key="i" class="tool" data-test="plan-view-tool">
          <b data-no-i18n>{{ t.name }}</b><small v-if="t.skill" class="sk">서버 브라우저: <span data-no-i18n>{{ t.skill }}</span></small>
          <span v-if="t.how" class="how" data-no-i18n>{{ t.how }}</span>
        </li>
      </ul>
    </section>
    <section v-for="l in plan.lists" :key="l.key" :data-test="`plan-view-${l.key}`">
      <h4>{{ l.label }}</h4>
      <ul><li v-for="(x, i) in l.items" :key="i" data-no-i18n>{{ x }}</li></ul>
    </section>
    <p v-if="last" class="last" data-test="plan-view-last">
      <span class="lh"><span>최근 바뀐 것</span> · <span>{{ last.by === 'person' ? '나' : 'AI' }}</span> · <time :datetime="last.at">{{ when(last.at) }}</time></span>
      <span class="lt" data-no-i18n>{{ last.text }}</span>
    </p>
  </div>
</template>

<style scoped>
.pv { display: flex; flex-direction: column; gap: 12px; min-width: 0; color: var(--text-primary); }
section { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
h4 { margin: 0; font-size: 12px; font-weight: 600; color: var(--text-secondary); }
p, ul { margin: 0; }
.intent { font-size: 14.5px; line-height: 1.5; overflow-wrap: anywhere; }
ul { padding: 0 0 0 18px; display: flex; flex-direction: column; gap: 3px; }
li { font-size: 13.5px; line-height: 1.45; overflow-wrap: anywhere; }
li::marker { color: var(--text-tertiary); }
.tool b { font-weight: 600; }
.tool .sk { margin-left: 6px; font-size: 11.5px; color: var(--text-secondary); }
.tool .how { display: block; font-size: 12.5px; color: var(--text-secondary); }
.none { font-size: 13px; line-height: 1.5; color: var(--text-secondary); }
.last { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border-radius: 12px; background: var(--cell-bg, rgba(127, 127, 127, .1)); min-width: 0; }
.lh { font-size: 11.5px; color: var(--text-tertiary); }
.lt { font-size: 12.5px; line-height: 1.4; color: var(--text-secondary); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
</style>

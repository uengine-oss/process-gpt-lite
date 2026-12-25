<script setup>
// 「에이전트가 하는 일」 — what the agent is doing at this step, in the words of the work (change process-board-case-flow, design.md D13): what it does
// now, what it has done, since when, why it stopped — then 「자세히」, the instance page's own list folded. Read while the person looks (the page is on
// screen); the server writes the summary (lib/boards/activity.js), or gives the facts when no model answers.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import AgentActivityList from '../AgentActivityList.vue'
import { call, span } from './boardApi.js'

const props = defineProps({ todoId: { type: String, required: true }, live: Boolean, who: { type: String, default: '' } })
const a = ref(null)
const more = ref(false)
const now = ref(Date.now())
let timer = 0, alive = true
const EVERY = 5000
async function load() {
  clearTimeout(timer)
  if (document.visibilityState !== 'hidden') {
    try { const r = await call(`/work/todos/${encodeURIComponent(props.todoId)}/activity`); if (alive) a.value = r } catch { /* (the line stays as it was; the next read may answer) */ }
    now.value = Date.now()
  }
  if (alive && props.live) timer = setTimeout(load, EVERY)
}
onMounted(load)
onBeforeUnmount(() => { alive = false; clearTimeout(timer) })
watch(() => [props.live, props.todoId], load)
const running = computed(() => ['running', 'queued'].includes(a.value?.state))
const since = computed(() => (running.value && a.value?.since && now.value - a.value.since >= 60_000 ? `${span(now.value - a.value.since)}째` : ''))
const n = computed(() => a.value?.counts || { tools: 0, commands: 0, notes: 0 })
const any = computed(() => n.value.tools + n.value.notes > 0)
// (once the agent has finished there is something to say only if it left a record)
const shown = computed(() => !!a.value && (['running', 'queued', 'failed'].includes(a.value.state) || (a.value.state === 'ready' && any.value)))
</script>

<template>
  <section v-if="shown" class="sa glass" data-testid="work-activity" :data-state="a.state" :data-by="a.summary.by">
    <header>
      <b>에이전트가 하는 일</b>
      <span v-if="who" class="who" data-no-i18n>{{ who }}</span>
    </header>
    <p class="now" :class="{ on: a.state === 'running' }" role="status"><i v-if="running" class="dot" aria-hidden="true" /><span data-no-i18n>{{ a.summary.now }}</span><small v-if="since"> — {{ since }}</small></p>
    <p v-if="a.why" class="why" data-no-i18n>{{ String(a.why).slice(0, 220) }}</p>
    <ul v-if="a.summary.done?.length" class="done" aria-label="지금까지 한 일">
      <li v-for="(x, i) in a.summary.done" :key="i" data-no-i18n>{{ x }}</li>
    </ul>
    <template v-if="any">
      <button type="button" class="more press" :aria-expanded="more" data-testid="work-activity-more" @click="more = !more">{{ more ? '접기' : `자세히 · 동작 ${n.tools}번` }}</button>
      <AgentActivityList v-if="more" class="list" :todo-id="todoId" :running="running" />
    </template>
  </section>
</template>

<style scoped>
.sa { border-radius: 20px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; font-size: 13px; color: var(--text-secondary); }
header b { font-weight: 600; }
.who { font-size: 12px; }
.now { margin: 0; font-size: 15px; line-height: 1.5; color: var(--text-primary); }
.now small { font-size: 13px; color: var(--text-secondary); }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 4px; background: #e0a030; margin-right: 8px; vertical-align: 1px; animation: sa-pulse 1.6s ease-in-out infinite; }
@keyframes sa-pulse { 50% { opacity: .35; } }
@media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
.why { margin: 0; font-size: 13.5px; color: var(--color-error, #e5484d); overflow-wrap: anywhere; }
.done { list-style: none; margin: 0; padding: 0; font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); }
.done li { padding-left: 20px; position: relative; }
.done li::before { content: '✓'; position: absolute; left: 2px; color: var(--color-success, #3bb98a); }
.more { align-self: flex-start; font-size: 13px; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; padding: 3px 0; }
.list { max-height: 320px; border-radius: 14px; }
</style>

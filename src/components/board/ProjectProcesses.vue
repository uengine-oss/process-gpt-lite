<script setup>
// 「프로세스 N건 →」 on a project's page (change process-board-first-workitem-view, design.md D7 — PO 12-25 녹화 5:40 「인스턴스와 프로젝트 간의 연결
// 고리」): the process cases hung on this project (server lib/boards/projects.js — started in it, or hung on it from the work screen), opening
// the boards looked at for this project only (/boards?project=<id>; one process: its board). Nothing when there are none.
import { ref, computed, watch } from 'vue'
import { call } from './boardApi.js'
import { withBack } from './boardFrom.js'

const props = defineProps({ projectId: { type: String, required: true } })
const boards = ref([])
const open = computed(() => boards.value.reduce((n, b) => n + (b.open || 0), 0))
const cases = computed(() => boards.value.reduce((n, b) => n + (b.cases || 0), 0))
const to = computed(() => {
  const q = `?project=${encodeURIComponent(props.projectId)}`
  // (one process: its board — a definition's, or a process of the company's process map, change process-board-map-bpmn)
  const one = boards.value.length === 1 ? boards.value[0] : null
  return withBack(one ? `${one.kind === 'map' ? '/boards/map/' : '/boards/'}${encodeURIComponent(one.id)}${q}` : `/boards${q}`, `/projects/${encodeURIComponent(props.projectId)}`)
})
async function load() {
  // (a project of someone else's this person is not in, a table not made yet: no chip — the page is not about it)
  try { boards.value = (await call(`/boards?project=${encodeURIComponent(props.projectId)}`)).boards || [] } catch { boards.value = [] }
}
watch(() => props.projectId, load, { immediate: true })
</script>

<template>
  <router-link v-if="cases" class="pp press" :to="to" data-testid="project-processes">
    <span class="d" aria-hidden="true" />
    <span>프로세스 {{ cases }}건<template v-if="open !== cases"> · 진행 중 {{ open }}건</template></span>
    <span class="go">보드 →</span>
  </router-link>
</template>

<style scoped>
.pp { align-self: flex-start; display: inline-flex; align-items: center; gap: 7px; height: 30px; margin: 0 8px 6px; padding: 0 12px; border-radius: 15px; background: var(--field-bg); color: var(--text-primary); font-size: 13px; text-decoration: none; }
.d { width: 8px; height: 8px; border-radius: 4px; background: #e0a030; }
.go { color: var(--text-secondary); }
</style>

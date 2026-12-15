<script setup>
import { onMounted, ref } from 'vue'
import ProjectMilestones from '../../src/components/ProjectMilestones.vue'
import AgendaSettings from '../../src/components/AgendaSettings.vue'
import AgendaCard from '../../src/components/AgendaCard.vue'
import TripCard from '../../src/components/TripCard.vue'
import { useApp } from '../../src/stores/app.js'
const app = useApp()
const thread = ref(null)
onMounted(async () => {
  thread.value = { id: (await (await fetch('/fixture')).json()).project, kind: 'project' }
  await fetch('/fixture/tick', {method:'POST'})
  await app.loadAgenda()
})
</script>
<template>
  <main>
    <header>Process GPT Lite　 /　마일스톤과 출장 준비 <small>로컬 시험 · 가상 일정</small></header>
    <div class="cols">
      <section>
        <h2>현장 교육 프로젝트</h2>
        <ProjectMilestones v-if="thread" :thread="thread"/>
        <h2>개인 설정</h2>
        <AgendaSettings/>
      </section>
      <div><h2>홈</h2>
        <TripCard v-for="t in app.agenda?.trips" :key="t.id" :t="t" />
        <AgendaCard/>
      </div>
    </div>
  </main>
</template>
<style scoped>
main { min-height:100vh; padding:4vh 6vw; background:linear-gradient(118deg,#f5f6ff,#e4f4f1); color:#193342; }
header { font-size:21px; font-weight:600; margin:0 auto 24px; max-width:1120px; }
header small { float:right; font-size:14px; font-weight:400; }
.cols { margin:auto; max-width:1120px; display:grid; grid-template-columns:46% 1fr; gap:36px; }
.cols>section { padding:0 24px; border-radius:24px; background:#ffffffcf; }
h2 { font-size:16px; margin:20px 0 12px; }
@media (max-width:700px){.cols { grid-template-columns:100%; gap:0; } main { padding:14px; } header { font-size:16px; } header small { display:none; } .cols>section { padding:0 12px; }}
</style>

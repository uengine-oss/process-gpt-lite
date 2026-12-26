<script setup>
// 저장한 통계: 볼 때마다 지금 자료로 다시 센다
import { ref, onMounted } from 'vue'
import DataStat from './DataStat.vue'
import { call } from './dataApi.js'
const emit = defineEmits(['ask'])
const list = ref(null), got = ref({}), err = ref('')
async function load() {
  try { list.value = await call('/data/stats') } catch (e) { err.value = e.message; return }
  await Promise.all(list.value.filter((s) => s.plan).map(async (s) => { try { const r = await call('/data/stats/run', { method: 'POST', body: { connection: s.connection, plan: s.plan } }); got.value = { ...got.value, [s.id]: { ...r, title: s.name } } } catch (e) { got.value = { ...got.value, [s.id]: { problem: e.message } } } }))
}
onMounted(load)
async function forget(s) { try { await call(`/data/stats/${s.id}`, { method: 'DELETE' }); await load() } catch (e) { err.value = e.message } }
defineExpose({ load })
</script>
<template>
  <div data-testid="data-stats"><p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <div v-if="list && !list.length" class="empty"><b>저장한 통계가 없어요</b>「고객별 인시던트 수」처럼 말로 물어보고 저장하면 여기에 모여요.<br /><button class="b press" style="margin-top:12px" @click="emit('ask')">물어보기</button></div>
    <div class="g"><article v-for="s in list || []" :key="s.id" class="card" data-testid="data-saved" :data-name="s.name"><DataStat v-if="got[s.id]?.rows" :r="got[s.id]" /><template v-else><b data-no-i18n>{{ s.name }}</b><p class="note" data-no-i18n>{{ s.problem || got[s.id]?.problem || '…' }}</p></template><button v-if="s.mine" class="lk" @click="forget(s)">지우기</button></article></div></div>
</template>
<style scoped>.g { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); gap: 12px; align-items: start; } .lk { color: var(--text-secondary); font-size: 12.5px; margin-top: 6px; }</style>

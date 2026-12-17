<script setup>
// 준비 선호 (설정 › 계정 › 약속 알림): the preparation choices I keep for myself — one per topic, read only when a look for that kind of thing
// starts (server lib/agenda/prep.js · GET/PUT /api/agenda/prep-prefs). Which topics and choices there are is the skill's (agenda-reminders
// rules.prep.preferences — a company adds one there, e.g. a slide format), never this screen's: the first is 「숙소 기준」.
// Mine only: never put in a project or shown to anyone else. Booking and paying always ask apart.
import { onMounted, ref } from 'vue'
import { api } from '../api.js'

const topics = ref([])
const selected = ref({})
const busy = ref('')
const error = ref('')
const status = ref({})
onMounted(async () => {
  try {
    const data = await api('/agenda/prep-prefs')
    topics.value = data.topics || []
    selected.value = Object.fromEntries(topics.value.map((t) => [t.topic, t.value]))
  } catch { error.value = '준비 선호를 불러오지 못했어요.' }
})
async function save(t, value) {
  busy.value = t.topic
  error.value = ''
  status.value = { ...status.value, [t.topic]: '' }
  try {
    const data = await api('/agenda/prep-prefs', { method: 'PUT', body: { topic: t.topic, value } })
    t.value = data.value
    selected.value = { ...selected.value, [t.topic]: data.value }
    status.value = { ...status.value, [t.topic]: value ? '저장했어요' : '삭제했어요' }
  } catch { error.value = '저장하지 못했어요. 다시 시도해 주세요.' }
  finally { busy.value = '' }
}
</script>

<template>
  <div v-if="topics.length || error" class="prep" data-test="prep-prefs">
    <b>내 준비 선호</b>
    <small>저장하면 그 준비를 알아볼 때만 반영해요. 예약과 결제는 별도 승인이 필요해요.</small>
    <div v-for="t in topics" :key="t.topic" class="row" data-test="prep-pref" :data-topic="t.topic">
      <span class="name" data-no-i18n>{{ t.label }}</span>
      <div class="controls">
        <select v-model="selected[t.topic]" :aria-label="t.label" :disabled="!!busy" @change="status = { ...status, [t.topic]: '' }">
          <option :value="null" disabled>선택 안 함</option>
          <option v-for="c in t.choices" :key="c.value" :value="c.value" data-no-i18n>{{ c.label }}</option>
        </select>
        <button type="button" :disabled="!!busy || !selected[t.topic] || t.value === selected[t.topic]" @click="save(t, selected[t.topic])">저장</button>
        <button v-if="t.value" type="button" :disabled="!!busy" @click="save(t, null)">삭제</button>
        <small role="status">{{ status[t.topic] }}</small>
      </div>
    </div>
    <small v-if="error" role="alert">{{ error }}</small>
  </div>
</template>

<style scoped>
.prep { display:grid; gap:6px; font-size:14px; line-height:1.5; }
small { color:var(--text-secondary); font-size:13px; }
.row { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; }
.name { min-width:84px; color:var(--text-secondary); font-size:13.5px; }
.controls { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
select, button { font:inherit; color:inherit; background:transparent; padding:6px 9px; border:1px solid var(--hairline); border-radius:8px; cursor:pointer; }
button:disabled { opacity:.45; cursor:default; }
</style>

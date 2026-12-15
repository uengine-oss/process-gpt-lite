<script setup>
import { onMounted, ref } from 'vue'
import { api } from '../api.js'

const choices = ref([])
const saved = ref(null)
const selected = ref(null)
const busy = ref(false)
const error = ref('')
const status = ref('')
onMounted(async () => {
  try {
    const data = await api('/agenda/lodging')
    choices.value = data.choices
    saved.value = selected.value = data.style
  } catch { error.value = '숙소 선호를 불러오지 못했어요.' }
})
async function save(style) {
  busy.value = true
  status.value = error.value = ''
  try {
    const data = await api('/agenda/lodging', { method: 'PUT', body: { style } })
    saved.value = selected.value = data.style
    status.value = style ? '저장했어요' : '삭제했어요'
  } catch { error.value = '저장하지 못했어요. 다시 시도해 주세요.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="lodging" data-test="lodging">
    <b>내 숙소 선호</b>
    <small>저장하면 다음 숙소 조회에만 반영해요. 예약과 결제는 별도 승인이 필요해요.</small>
    <div v-if="choices.length" class="controls">
      <select v-model="selected" aria-label="내 숙소 선호" :disabled="busy" @change="status = ''">
        <option :value="null" disabled>선택 안 함</option>
        <option v-for="c in choices" :key="c.value" :value="c.value">{{ c.label }}</option>
      </select>
      <button type="button" :disabled="busy || !selected || saved === selected" @click="save(selected)">저장</button>
      <button v-if="saved" type="button" :disabled="busy" @click="save(null)">삭제</button>
      <small role="status">{{ status }}</small>
    </div>
    <small v-if="error" role="alert">{{ error }}</small>
  </div>
</template>

<style scoped>
.lodging { display:grid; gap:6px; font-size:14px; line-height:1.5; }
small { color:var(--text-secondary); font-size:13px; }
.controls { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
select, button { font:inherit; color:inherit; background:transparent; padding:6px 9px; border:1px solid var(--hairline); border-radius:8px; cursor:pointer; }
button:disabled { opacity:.45; cursor:default; }
</style>

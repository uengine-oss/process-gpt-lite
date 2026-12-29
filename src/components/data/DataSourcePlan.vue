<script setup>
// 열의 출처를 바꾸기 전에 보는 것: 무엇이 어디서 오게 되는지, 몇 건이 달라지는지, 예 다섯의 전과 후. 「바꾸기」를 눌러야 바뀐다. 관리하지 않는 사람은 제안한다.
import { ref, computed } from 'vue'
import { call } from './dataApi.js'
const props = defineProps({ plan: { type: Object, required: true }, said: { type: String, default: null }, ask: { type: String, default: '' } })
const emit = defineEmits(['done', 'cancel'])
const now = ref(null), busy = ref(false), err = ref(''), p = computed(() => now.value || props.plan), body = () => ({ table: p.value.table, column: p.value.column, step: p.value.step, source: p.value.source })
async function go() {
  busy.value = true; err.value = ''
  try { emit('done', p.value.may ? await call('/data/source', { method: 'POST', body: { ...body(), token: p.value.token, said: props.said } }) : { ...await call('/data/source/suggest', { method: 'POST', body: { ...body(), said: props.said } }), suggested: true }) } catch (e) {
    err.value = e.message
    // (values changed since the preview: looked at once more, and asked again)
    if (e.code === 'changed') try { now.value = await call('/data/source/preview', { method: 'POST', body: body() }) } catch (x) { err.value = x.message }
  } finally { busy.value = false }
}
</script>
<template>
  <div class="sp" data-testid="data-source-plan"><p class="dn" data-no-i18n>{{ ask || p.done }}</p>
    <template v-if="p.may"><p class="n" data-testid="data-source-n">{{ p.n ? `${p.n}건의 값이 달라져요.` : '지금 있는 값은 달라지지 않아요. 앞으로 끝나는 단계부터 새 입력란의 값이 들어와요.' }}</p>
      <div v-if="p.examples?.length" class="scr"><table data-testid="data-source-examples"><thead><tr><th>건</th><th>지금</th><th>바꾼 뒤</th></tr></thead><tbody><tr v-for="x in p.examples" :key="x.row"><td data-no-i18n>{{ x.name }}</td><td><span v-if="x.from === null">비어 있음</span><span v-else data-no-i18n>{{ x.from }}</span></td><td><span v-if="x.to === null">비어 있음</span><b v-else data-no-i18n>{{ x.to }}</b></td></tr></tbody></table></div>
      <p v-if="p.n > (p.examples?.length || 0)" class="note">{{ `${p.examples.length}건을 예로 보여 드려요.` }}</p></template>
    <p v-for="x in p.notes || []" :key="x" class="note" data-no-i18n>{{ x }}</p><p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <div class="row"><button class="b main press" :disabled="busy" data-testid="data-source-go" @click="go">{{ busy ? '바꾸는 중…' : p.may ? '바꾸기' : '관리하는 사람에게 제안하기' }}</button><button class="b press" :disabled="busy" data-testid="data-source-cancel" @click="emit('cancel')">그만두기</button></div></div>
</template>
<style scoped>.dn { margin: 0 0 6px; font-size: 14.5px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; } .n { margin: 0 0 8px; font-size: 14.5px; } .scr { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 13.5px; } th, td { text-align: left; padding: 7px 8px 7px 0; border-top: 1px solid var(--hairline); font-weight: 400; vertical-align: top; overflow-wrap: anywhere; } th { border-top: 0; color: var(--text-secondary); font-size: 12.5px; } td b { font-weight: 600; } .note { margin: 6px 0 0 !important; } .row { margin-bottom: 0 !important; }</style>

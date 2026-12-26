<script setup>
// 구조를 바꾸기 전에 보는 것: 무엇이 바뀌고, 무엇이 몇 건 사라지는지. 「바꾸기」를 눌러야 바뀐다. 바꿀 수 없는 사람은 제안한다.
import { ref, computed } from 'vue'
import { call } from './dataApi.js'
const props = defineProps({ plan: { type: Object, required: true }, said: { type: String, default: null } })
const emit = defineEmits(['done', 'cancel', 'again'])
const busy = ref(false), err = ref(''), sure = ref(false), now = ref(null)
const p = computed(() => now.value || props.plan)
async function go() {
  busy.value = true; err.value = ''
  const body = { connection: p.value.connection, ops: props.plan.ops, token: p.value.token, said: props.said }
  try { if (p.value.may) emit('done', { ...await call('/data/apply', { method: 'POST', body }), applied: true }); else { await call('/data/suggest', { method: 'POST', body }); emit('done', { suggested: true }) } } catch (e) {
    err.value = e.message
    // (it changed since the preview: look once more, and ask again)
    if (e.code === 'confirm') { sure.value = false; try { now.value = await call('/data/preview', { method: 'POST', body: { connection: p.value.connection, ops: props.plan.ops } }) } catch (x) { err.value = x.message } }
  } finally { busy.value = false }
}
</script>
<template>
  <div class="pl" data-testid="data-plan">
    <ul class="dn"><li v-for="(d, i) in p.done" :key="i" data-no-i18n>{{ d.text }}</li></ul>
    <div v-if="p.blocks.length" class="say bad" data-testid="data-plan-block"><b>이대로는 바꿀 수 없어요</b><ul><li v-for="b in p.blocks" :key="b" data-no-i18n>{{ b }}</li></ul></div>
    <div v-else-if="p.losses.length" class="say warn" data-testid="data-plan-loss"><b>사라지는 것이 있어요</b><ul><li v-for="l in p.losses" :key="l.text" data-no-i18n>{{ l.text }}</li></ul>
      <label class="ck"><input v-model="sure" type="checkbox" data-testid="data-plan-sure" /><span>알고 있어요. 지금 모습은 30일 동안 남겨 두고 되돌릴 수 있어요.</span></label></div>
    <p v-else class="note">지금 있는 자료는 하나도 사라지지 않아요. 바꾸기 전 모습도 30일 동안 남아요.</p>
    <p v-for="u in p.uses || []" :key="u" class="note" data-no-i18n>{{ u }}</p>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <div class="row"><button v-if="!p.blocks.length" class="b main press" :disabled="busy || (p.losses.length > 0 && !sure && p.may)" data-testid="data-plan-go" @click="go">{{ busy ? '바꾸는 중…' : p.may ? '이대로 바꾸기' : '관리하는 사람에게 제안하기' }}</button><button class="b press" :disabled="busy" @click="emit('cancel')">그만두기</button></div>
  </div>
</template>
<style scoped>.dn { margin: 0 0 10px; padding-left: 18px; font-size: 14.5px; line-height: 1.6; } .ck { margin-top: 8px; font-size: 13.5px; align-items: flex-start !important; }</style>

<script setup>
// 모아 보는 테이블을 만들기 전에 보는 것: 건마다 한 행, 값은 볼 때마다 원본에서. 값을 옮겨 두지 않으니 곧바로 보인다
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { call } from './dataApi.js'
const props = defineProps({ plan: { type: Object, required: true } })
const emit = defineEmits(['done', 'cancel'])
const router = useRouter(), name = ref(props.plan.name), busy = ref(false), err = ref('')
async function go() {
  if (busy.value || !name.value.trim()) return
  busy.value = true; err.value = ''
  try { const r = await call('/data/gathered', { method: 'POST', body: { name: name.value.trim(), plan: props.plan.plan } }); emit('done', r); router.push(`/data/view/${r.id}`) } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <form class="ga" data-testid="data-gather" @submit.prevent="go"><p class="bd"><span class="tag" data-no-i18n>{{ plan.badge }}</span></p>
    <p v-if="plan.why" class="note" data-testid="data-gather-why" data-no-i18n>{{ plan.why }}</p>
    <label class="fld"><b>테이블 이름</b><input v-model="name" maxlength="60" data-testid="data-gather-name" /></label>
    <p class="note"><span data-no-i18n>{{ plan.explain }}</span> <span>{{ `지금 볼 수 있는 건은 ${plan.total}건이에요.` }}</span></p>
    <div class="scr"><table><thead><tr><th v-for="c in plan.columns" :key="c.id" data-no-i18n>{{ c.label }}</th></tr></thead><tbody><tr v-for="r in plan.rows" :key="r.case"><td v-for="(c, i) in r.cells" :key="i" data-no-i18n>{{ c.text ?? '—' }}</td></tr></tbody></table></div>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <div class="row"><button class="b main press" :disabled="busy || !name.trim()" data-testid="data-gather-go">{{ busy ? '만드는 중…' : '만들기' }}</button><button type="button" class="b press" :disabled="busy" @click="emit('cancel')">그만두기</button></div></form>
</template>
<style scoped>.bd { margin: 0 0 8px; } .bd .tag { white-space: normal; padding: 0; background: none; font-weight: 500; font-size: 12.5px; } .scr { overflow-x: auto; margin-top: 8px; } table { width: 100%; border-collapse: collapse; font-size: 13.5px; } th, td { text-align: left; padding: 7px 12px 7px 0; border-top: 1px solid var(--hairline); font-weight: 400; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; } th { border-top: 0; color: var(--text-secondary); font-size: 12.5px; } .row { margin-bottom: 0 !important; }</style>

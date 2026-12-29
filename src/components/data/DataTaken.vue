<script setup>
// 「사람이 뺀 행 N개」: 어느 건을 누가 언제 뺐는지, 그 뒤 단계가 새 값을 냈는지. 관리하는 사람이 다시 넣는다(회사 테이블 · 모아 보는 테이블이 함께 쓴다)
import { ref, onMounted, watch } from 'vue'
import { call, when } from './dataApi.js'
const props = defineProps({ at: { type: String, required: true }, id: { type: String, required: true } }) // id: 다시 넣을 때 보내는 것의 이름(row | case)
const emit = defineEmits(['back'])
const list = ref([]), open = ref(false), err = ref(''), busy = ref(''), said = ref([])
async function load() { try { list.value = (await call(`${props.at}/taken`)).list; err.value = '' } catch { list.value = [] } }
onMounted(load); watch(() => props.at, () => { open.value = false; said.value = []; load() })
async function put(x) { busy.value = x[props.id]; err.value = ''; try { const r = await call(`${props.at}/back`, { method: 'POST', body: { [props.id]: x[props.id] } }); said.value = r.notes?.length ? r.notes : ['']; await load(); emit('back') } catch (e) { err.value = e.message } finally { busy.value = '' } }
defineExpose({ load })
</script>
<template>
  <div v-if="list.length || said.length" class="tkn" data-testid="data-taken"><p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <p v-if="said.length" class="say" role="status"><span>다시 넣었어요.</span> <span v-for="n in said.filter(Boolean)" :key="n" data-no-i18n>{{ n }}</span></p>
    <button v-if="list.length" class="lk" :aria-expanded="open" data-testid="data-taken-open" @click="open = !open">{{ `사람이 뺀 행 ${list.length}개` }}</button>
    <ul v-if="open" class="card"><li v-for="x in list" :key="x[id]" data-testid="data-taken-row"><div><router-link v-if="x.url" :to="x.url" data-no-i18n>{{ x.name }}</router-link><b v-else data-no-i18n>{{ x.name }}</b><small><template v-if="x.by"><span data-no-i18n>{{ x.by }}</span> · </template><time data-no-i18n>{{ when(x.at) }}</time><template v-if="x.newer"> · <span>그 뒤에 단계가 새 값을 적었어요</span></template><template v-if="x.kept === false"> · <span>고친 기록이 없어 단계가 적은 값으로 다시 넣어요</span></template></small></div><button class="b sm press" :disabled="!!busy" data-testid="data-taken-back" @click="put(x)">{{ busy === x[id] ? '넣는 중…' : '다시 넣기' }}</button></li></ul></div>
</template>
<style scoped>.tkn { margin-bottom: 12px; } ul { list-style: none; margin: 6px 0 0; } li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--hairline); } li:first-child { border-top: 0; } li div { flex: 1; min-width: 0; } a, b { font-weight: 500; font-size: 14.5px; color: var(--text-primary); overflow-wrap: anywhere; } small { display: block; color: var(--text-secondary); font-size: 12.5px; } @media (max-width: 760px) { .lk { min-height: 40px; } }</style>

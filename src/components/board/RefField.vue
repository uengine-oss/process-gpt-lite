<script setup>
// 고르는 칸 (change process-board-case-flow D16): 회사 자료의 다른 테이블에 있는 행 하나를 찾아서 고른다 — 「고객」에 이름을 적지 않고 고객을 고른다.
// 없으면 그 자리에서 그 테이블을 관리하는 프로세스(고객사 등록)를 시작하고, 행이 생기면 저절로 골라진다. 적던 다른 칸은 그대로 남는다.
//   field: {key, text, ref: {table, label, can, main: {kind, key, name} | null}} (서버 lib/stepUi/refs.js) · 값 {id, name}
import { ref, computed, onBeforeUnmount } from 'vue'
import RefPick from '../data/RefPick.vue'
import RequestSheet from './RequestSheet.vue'
import { call } from './boardApi.js'
const props = defineProps({ field: { type: Object, required: true }, modelValue: { type: [Object, String], default: null }, readonly: Boolean })
const emit = defineEmits(['update:modelValue'])
const r = computed(() => props.field.ref), name = computed(() => props.field.text || props.field.key)
// (a name an agent's draft wrote: shown, and still to be picked)
const value = computed(() => (props.modelValue?.id ? props.modelValue : null)), written = computed(() => (typeof props.modelValue === 'string' ? props.modelValue.trim() : ''))
const start = ref(null), wait = ref(null), said = ref(''), err = ref('')
async function register() {
  const m = r.value.main
  err.value = ''; said.value = ''
  try {
    const d = await call(m.kind === 'map' ? `/boards/map/${encodeURIComponent(m.key)}` : `/boards/${encodeURIComponent(m.key)}`)
    if (!d.canStart) { err.value = d.startWhy || '지금은 새로 등록할 수 없어요.'; return }
    start.value = { id: d.board.id, name: d.board.name, form: d.startForm, forms: d.startForms || null, map: d.map || null }
  } catch (e) { err.value = e.message }
}
let timer = null, tries = 0
function begun(out) {
  start.value = null
  wait.value = { inst: out?.instId || null, case: r.value.main.kind === 'map' ? out?.caseId : out?.instId }
  tries = 0; look()
}
// (its row is made when the step that writes it is done: at once for one that is registered in its first step, later for a longer one)
async function look() {
  clearTimeout(timer)
  if (!wait.value) return
  try {
    const { row } = await call(`/data/tables/${encodeURIComponent(r.value.table)}/made?case=${encodeURIComponent(wait.value.case)}`)
    if (row) { wait.value = null; said.value = row.name; emit('update:modelValue', { id: row.id, name: row.name }); return }
  } catch (e) { if (e.status && e.status < 500 && e.status !== 404) { err.value = e.message; wait.value = null; return } }
  timer = setTimeout(look, ++tries < 30 ? 2000 : 10000)
}
onBeforeUnmount(() => { clearTimeout(timer); wait.value = null })
</script>
<template>
  <div class="rf" data-testid="ref-field" :data-table="r.table">
    <template v-if="readonly"><router-link v-if="value && r.can" class="v" :to="`/data/${encodeURIComponent(r.table)}/${value.id}`" data-no-i18n>{{ value.name }}</router-link><span v-else class="v" data-no-i18n>{{ value?.name || written || '—' }}</span></template>
    <p v-else-if="!r.can" class="n">이 칸이 가리키는 자료를 볼 권한이 없어서 고를 수 없어요. 비워 두고 낼 수 있어요.</p>
    <template v-else>
      <RefPick :model-value="value" :table="r.table" :label="name" @update:model-value="(v) => { emit('update:modelValue', v); said = ''; wait = null }">
        <template #more="{ close }"><button v-if="r.main" type="button" class="add press" data-testid="ref-register" @click="close(); register()">＋ 새로 등록하기 <small data-no-i18n>{{ r.main.name }}</small></button></template>
      </RefPick>
      <p v-if="written && !value" class="n">「<span data-no-i18n>{{ written }}</span>」이라고 적혀 있어요. 어느 것인지 골라 주세요.</p>
      <p v-if="wait" class="n" role="status" data-testid="ref-waiting">등록이 끝나면 여기에 저절로 들어와요. <a v-if="wait.inst" :href="`/routines/${encodeURIComponent(wait.inst)}`" target="_blank" rel="noopener">등록하는 건 열기</a></p>
      <p v-if="said" class="n" role="status" data-testid="ref-made">「<span data-no-i18n>{{ said }}</span>」을 등록하고 골랐어요.</p>
    </template>
    <p v-if="err" class="n bad" role="alert" data-no-i18n>{{ err }}</p>
    <Teleport to="body"><RequestSheet v-if="start" :def-id="start.id" :name="start.name" :form="start.form" :forms="start.forms" :map="start.map" @close="start = null" @sent="begun" /></Teleport>
  </div>
</template>
<style scoped>
.rf { min-width: 0; } .rf :deep(.rp > .v) { border: 0; border-radius: 22px; min-height: 44px; padding: 10px 16px; font-size: 15px; align-items: center; } .rf :deep(.rp > input) { width: 100%; box-sizing: border-box; height: 44px; border: 0; outline: 0; border-radius: 22px; padding: 0 16px; background: var(--field-bg); color: var(--text-primary); font-size: 15px; box-shadow: 0 0 0 1.5px var(--text-primary) inset; }
.v { font-size: 15px; padding-left: 6px; color: var(--text-primary); } .n { margin: 6px 6px 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); } .n a { color: var(--text-primary); } .bad { color: var(--color-error, #e5484d); }
.add { display: block; width: 100%; padding: 10px 12px; text-align: left; font-size: 14.5px; font-weight: 500; border-top: 1px solid var(--hairline); } .add small { color: var(--text-secondary); font-weight: 400; margin-left: 6px; }
</style>

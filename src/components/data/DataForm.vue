<script setup>
// 행 하나를 더하거나 고친다. 고칠 때는 보던 값을 함께 보내 그사이 바뀐 칸을 덮어쓰지 않는다
import { ref, computed } from 'vue'
import DataField from './DataField.vue'
import { call, q } from './dataApi.js'
const props = defineProps({ table: { type: Object, required: true }, columns: { type: Array, required: true }, row: { type: Object, default: null }, refs: { type: Object, default: () => ({}) } })
const emit = defineEmits(['close', 'done'])
const cols = computed(() => props.columns.filter((c) => c.kind !== 'other' && !(props.row && props.row.hidden?.includes(c.id))))
const vals = ref({ ...(props.row?.vals || {}) }), names = ref(Object.fromEntries(Object.entries(props.refs).map(([k, r]) => [k, r.names?.[props.row?.vals[k]] || '']))), busy = ref(false), err = ref(''), clash = ref([])
const was = { ...(props.row?.vals || {}) }
async function save() {
  busy.value = true; err.value = ''
  try {
    if (!props.row) { const v = Object.fromEntries(Object.entries(vals.value).filter(([, x]) => x !== null && x !== '')); const r = await call(`/data/tables/${encodeURIComponent(props.table.id)}/rows`, { method: 'POST', body: { vals: v } }); return emit('done', r) }
    const v = Object.fromEntries(cols.value.filter((c) => c.kind !== 'file' && String(vals.value[c.id] ?? '') !== String(props.row.vals[c.id] ?? '')).map((c) => [c.id, vals.value[c.id] ?? null]))
    if (Object.keys(v).length) await call(`/data/tables/${encodeURIComponent(props.table.id)}/rows/${props.row.id}${q({})}`, { method: 'PUT', body: { vals: v, was: Object.fromEntries(Object.keys(v).map((k) => [k, was[k] ?? null])) } })
    emit('done', { id: props.row.id })
  } catch (e) { err.value = e.message; clash.value = e.clash || []; for (const x of clash.value) was[x.column] = x.now } finally { busy.value = false }
}
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><form class="box" role="dialog" :aria-label="row ? '고치기' : '더하기'" data-testid="data-form" @submit.prevent="save">
    <header><b><span data-no-i18n>{{ table.label }}</span> {{ row ? '고치기' : '더하기' }}</b><button type="button" class="x press" aria-label="닫기" @click="emit('close')">✕</button></header>
    <p v-if="err" class="say bad" role="alert"><span data-no-i18n>{{ err }}</span><ul v-if="clash.length"><li v-for="x in clash" :key="x.column"><span data-no-i18n>{{ x.label }}</span>: 지금은 <b data-no-i18n>{{ x.now ?? '—' }}</b></li></ul></p>
    <div class="fs"><label v-for="c in cols" :key="c.id" class="fld" :data-column="c.name"><b><span data-no-i18n>{{ c.label }}</span><em v-if="c.required"> · 꼭 채움</em></b><DataField v-model="vals[c.id]" :c="c" :name="names[c.id]" @name="names[c.id] = $event" /><small v-if="c.desc" data-no-i18n>{{ c.desc }}</small></label></div>
    <div class="row"><button class="b main press" :disabled="busy" data-testid="data-form-save">{{ clash.length ? '이 값으로 저장' : '저장' }}</button><button type="button" class="b press" @click="emit('close')">취소</button></div>
  </form></div>
</template>
<style scoped>.fs { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 12px; align-items: start; } em { font-style: normal; font-weight: 400; color: var(--text-secondary); font-size: 12.5px; }</style>

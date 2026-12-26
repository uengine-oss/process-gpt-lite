<script setup>
// 칸 하나를 적는 자리. 종류에 맞는 입력을 준다. 참조는 찾아서 고른다
import { computed } from 'vue'
import RefPick from './RefPick.vue'
import { folk, needFolk } from './dataApi.js'
const props = defineProps({ c: { type: Object, required: true }, modelValue: { default: null }, name: { type: String, default: '' } })
const emit = defineEmits(['update:modelValue', 'name'])
if (props.c.kind === 'person') needFolk()
const set = (v) => emit('update:modelValue', v === '' ? null : v)
const local = computed(() => { if (!props.modelValue) return ''; const d = new Date(new Date(props.modelValue).getTime() + 9 * 3600_000); return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 16) })
const table = computed(() => (typeof props.c.ref === 'object' ? props.c.ref?.table : props.c.ref) || props.c.far?.table)
const people = computed(() => Object.entries(folk.value).map(([id, p]) => ({ id, name: p.name })).sort((a, b) => a.name.localeCompare(b.name, 'ko')))
</script>
<template>
  <RefPick v-if="table" :table="table" :connection="c.far?.connection || null" :label="c.label" :required="c.required" :model-value="modelValue ? { id: modelValue, name } : null" @update:model-value="set($event?.id || null); emit('name', $event?.name || '')" />
  <p v-else-if="c.elsewhere" class="else">이 칸이 가리키는 자료를 볼 권한이 없어서 고칠 수 없어요.</p>
  <textarea v-else-if="c.kind === 'longtext'" :value="modelValue ?? ''" :aria-label="c.label" @input="set($event.target.value)" />
  <select v-else-if="c.kind === 'choice'" :value="modelValue ?? ''" :aria-label="c.label" @change="set($event.target.value)"><option value="">고르지 않음</option><option v-for="x in c.choices" :key="x.value" :value="x.value" data-no-i18n>{{ x.label }}</option></select>
  <select v-else-if="c.kind === 'person'" :value="modelValue ?? ''" :aria-label="c.label" @change="set($event.target.value)"><option value="">고르지 않음</option><option v-for="x in people" :key="x.id" :value="x.id" data-no-i18n>{{ x.name }}</option></select>
  <select v-else-if="c.kind === 'checkbox'" :value="modelValue === null || modelValue === undefined ? '' : String(modelValue)" :aria-label="c.label" @change="set($event.target.value === '' ? null : $event.target.value === 'true')"><option value="">고르지 않음</option><option value="true">예</option><option value="false">아니오</option></select>
  <input v-else-if="c.kind === 'date'" type="date" :value="modelValue ?? ''" :aria-label="c.label" @change="set($event.target.value)" />
  <input v-else-if="c.kind === 'datetime'" type="datetime-local" :value="local" :aria-label="c.label" @change="set($event.target.value)" />
  <input v-else-if="c.kind === 'file'" :value="modelValue?.name || ''" disabled :aria-label="c.label" />
  <input v-else :inputmode="['number', 'money'].includes(c.kind) ? 'decimal' : c.kind === 'phone' ? 'tel' : c.kind === 'email' ? 'email' : 'text'" :value="modelValue ?? ''" :aria-label="c.label" @input="set($event.target.value)" />
</template>
<style scoped>.else { margin: 0; font-size: 13.5px; color: var(--text-secondary); }</style>

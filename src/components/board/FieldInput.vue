<script setup>
// One field of a process's start form (boardApi.js fieldOf): text · textarea · number · select · date · email — its label, its unit and the
// server's word on it when it was refused.
defineProps({ field: Object, modelValue: [String, Number], error: String })
const emit = defineEmits(['update:modelValue'])
const set = (v) => emit('update:modelValue', v)
</script>

<template>
  <label class="fi" :class="{ err: !!error }" :data-field="field.key">
    <span class="lb">{{ field.label }}</span>
    <textarea v-if="field.type === 'textarea'" :value="modelValue ?? ''" rows="3" @input="set($event.target.value)" />
    <select v-else-if="field.type === 'select'" :value="modelValue ?? ''" @change="set($event.target.value)">
      <option value="">— 고르기 —</option>
      <option v-for="o in field.options" :key="o.key" :value="o.key">{{ o.label }}</option>
    </select>
    <input v-else :type="field.type === 'email' ? 'email' : field.type === 'date' ? 'date' : 'text'" :inputmode="field.type === 'number' ? 'decimal' : undefined"
      :value="modelValue ?? ''" @input="set($event.target.value)">
    <small v-if="error" class="msg">{{ error }}</small>
  </label>
</template>

<style scoped>
.fi { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.lb { font-size: 13px; color: var(--text-secondary); }
input, textarea, select { width: 100%; min-width: 0; box-sizing: border-box; border: 1px solid var(--hairline); border-radius: 12px; background: var(--field-bg);
  color: var(--text-primary); font: inherit; font-size: 15px; padding: 10px 12px; outline: none; }
textarea { resize: vertical; min-height: 72px; line-height: 1.45; }
input:focus, textarea:focus, select:focus { border-color: var(--color-info, #4c8df6); }
.err input, .err textarea, .err select { border-color: var(--color-error, #e5484d); }
.msg { font-size: 12.5px; color: var(--color-error, #e5484d); }
</style>

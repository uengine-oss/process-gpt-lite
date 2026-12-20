<script setup>
// One field of a board's form (server lib/boards/rules.js FIELD_TYPES): text · textarea · number · select · date · email. The label, a * when
// it must be filled, its unit and the server's word on it when it was refused.
const props = defineProps({ field: Object, modelValue: [String, Number], error: String, compact: Boolean })
const emit = defineEmits(['update:modelValue'])
const set = (v) => emit('update:modelValue', v)
</script>

<template>
  <label class="fi" :class="{ compact, err: !!error }" :data-field="field.key">
    <span class="lb">{{ field.label }}<b v-if="field.required" class="req">*</b><small v-if="field.unit"> ({{ field.unit }})</small></span>
    <textarea v-if="field.type === 'textarea'" :value="modelValue ?? ''" rows="3" @input="set($event.target.value)" />
    <select v-else-if="field.type === 'select'" :value="modelValue ?? ''" @change="set($event.target.value)">
      <option value="">— 고르기 —</option>
      <option v-for="o in field.options" :key="o" :value="o">{{ o }}</option>
    </select>
    <input v-else :type="field.type === 'number' ? 'text' : field.type === 'email' ? 'email' : field.type === 'date' ? 'date' : 'text'"
      :inputmode="field.type === 'number' ? 'decimal' : undefined" :value="modelValue ?? ''" @input="set($event.target.value)">
    <small v-if="field.hint" class="hint">{{ field.hint }}</small>
    <small v-if="error" class="msg">{{ error }}</small>
  </label>
</template>

<style scoped>
.fi { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.lb { font-size: 13px; color: var(--text-secondary); }
.lb small { color: var(--text-tertiary); }
.req { color: #e0613f; margin-left: 2px; font-weight: 500; }
input, textarea, select { width: 100%; min-width: 0; box-sizing: border-box; border: 1px solid var(--hairline); border-radius: 12px; background: var(--field-bg);
  color: var(--text-primary); font: inherit; font-size: 15px; padding: 10px 12px; outline: none; }
textarea { resize: vertical; min-height: 72px; line-height: 1.45; }
select { appearance: auto; }
input:focus, textarea:focus, select:focus { border-color: var(--color-info, #4c8df6); }
.err input, .err textarea, .err select { border-color: var(--color-error, #e5484d); }
.hint { font-size: 12px; color: var(--text-tertiary); }
.msg { font-size: 12.5px; color: var(--color-error, #e5484d); }
.compact input, .compact select { padding: 8px 10px; font-size: 14px; }
</style>

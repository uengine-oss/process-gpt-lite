<script setup>
// 다른 테이블의 행을 찾아서 고른다(회사 자료 화면 · 단계의 고르는 칸 RefField.vue 가 함께 쓴다). 볼 수 있는 행만 서버가 준다. 값은 {id, name}
import { ref, watch, onMounted } from 'vue'
import { call } from '../board/boardApi.js'
const props = defineProps({ table: { type: String, required: true }, connection: { type: String, default: null }, modelValue: { type: Object, default: null }, label: { type: String, default: '' }, required: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue'])
const pickPath = (more) => { const p = new URLSearchParams(Object.entries({ ...more, c: props.connection }).filter(([, v]) => v)).toString(); return `/data/tables/${encodeURIComponent(props.table)}/pick${p ? `?${p}` : ''}` }
const text = ref(''), open = ref(false), got = ref(null), err = ref(''), at = ref(-1), n = ref(0)
async function look() { const k = ++n.value; try { const r = await call(pickPath({ search: text.value.trim() })); if (k === n.value) { got.value = r; err.value = ''; at.value = r.rows.length === 1 ? 0 : -1 } } catch (e) { if (k === n.value) err.value = e.message } }
let t = null
watch(text, () => { clearTimeout(t); t = setTimeout(look, 180) })
onMounted(() => { if (props.modelValue?.id && !props.modelValue.name) call(pickPath({ ids: props.modelValue.id })).then((r) => { if (r.rows[0]) emit('update:modelValue', r.rows[0]) }).catch(() => {}) })
function show() { open.value = true; text.value = ''; look() }
// (what was focused may be the button just swapped for the input, or a list button a browser never focuses: looked at once things have settled)
const root = ref(null)
function left() { setTimeout(() => { if (root.value && !root.value.contains(document.activeElement)) open.value = false }) }
function take(r) { emit('update:modelValue', r ? { id: r.id, name: r.name } : null); open.value = false }
function key(e) { const l = got.value?.rows || []; if (e.key === 'ArrowDown') at.value = Math.min(l.length - 1, at.value + 1); else if (e.key === 'ArrowUp') at.value = Math.max(0, at.value - 1); else if (e.key === 'Enter' && !e.isComposing) { if (l[at.value]) take(l[at.value]) } else if (e.key === 'Escape') open.value = false; else return; e.preventDefault(); e.stopPropagation() }
</script>
<template>
  <div class="rp" ref="root" data-testid="ref-pick" @focusout="left">
    <button v-if="!open" type="button" class="v" :aria-label="`${label} 고르기`" @click="show"><span v-if="modelValue" data-no-i18n>{{ modelValue.name || modelValue.id }}</span><span v-else class="ph">찾아서 고르기</span><i>▾</i></button>
    <template v-else>
      <input v-model="text" autofocus type="search" role="combobox" aria-expanded="true" placeholder="이름으로 찾기" :aria-label="`${label} 찾기`" data-testid="ref-pick-input" @vue:mounted="({ el }) => el.focus()" @keydown="key" />
      <div class="l" role="listbox" @mousedown.prevent><p v-if="err" class="nil">{{ err }}</p><p v-else-if="got && !got.rows.length" class="nil">찾는 것이 없어요.</p>
        <button v-for="(r, i) in got?.rows || []" :key="r.id" type="button" role="option" :aria-selected="i === at" :class="{ on: i === at }" data-testid="ref-pick-option" @click="take(r)"><b data-no-i18n>{{ r.name }}</b><small v-if="r.more" data-no-i18n>{{ r.more }}</small></button>
        <p v-if="got?.more" class="nil">더 있어요. 이름을 더 적어 주세요.</p> <slot name="more" :text="text" :close="() => (open = false)" /><button v-if="modelValue && !required" type="button" class="cl" @click="take(null)">비우기</button></div>
    </template>
  </div>
</template>
<style scoped>
.rp { position: relative; } .v { width: 100%; min-height: 40px; border: 1px solid var(--hairline); border-radius: 13px; background: var(--field-bg); color: var(--text-primary); padding: 8px 12px; font-size: 14.5px; display: flex; text-align: left; gap: 8px; } .v span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .v i { font-style: normal; color: var(--text-secondary); } .ph, .nil { color: var(--text-secondary); }
.l { margin-top: 4px; border: 1px solid var(--hairline); border-radius: 15px; background: var(--regular-solid-bg); max-height: 260px; overflow-y: auto; padding: 5px; } .l button { display: block; width: 100%; text-align: left; padding: 9px 11px; border-radius: 11px; color: var(--text-primary); } .l button:hover, .l button.on { background: var(--cell-bg); } .l b { font-weight: 500; font-size: 14.5px; } .l small { margin-left: 8px; color: var(--text-secondary); font-size: 12.5px; } .nil { margin: 0; padding: 9px 11px; font-size: 13.5px; } .cl { color: var(--text-secondary) !important; font-size: 13.5px; }
</style>

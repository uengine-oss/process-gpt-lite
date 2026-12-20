<script setup>
// 신청 — starting an instance of the board's process with its own start form, through the existing start (POST /api/processes/:id/start —
// the same call and the same form as starting it anywhere else in Lite; Process GPT's engine takes it from there). A sheet on the right; the
// whole screen on a phone.
import { reactive, ref, computed } from 'vue'
import FieldInput from './FieldInput.vue'
import { call, fieldOf } from './boardApi.js'

const props = defineProps({ defId: String, name: String, form: Object })
const emit = defineEmits(['close', 'sent'])
const fields = computed(() => (props.form?.fields || []).filter((f) => !['file', 'report'].includes(String(f.type || '').replace(/-field$/, ''))).map(fieldOf))
const values = reactive({})
const err = ref('')
const busy = ref(false)

async function send() {
  busy.value = true; err.value = ''
  try {
    const r = await call(`/processes/${encodeURIComponent(props.defId)}/start`, { method: 'POST', body: { values: { ...values } } })
    emit('sent', r)
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <section class="sheet" data-testid="board-request" role="dialog" aria-label="신청">
      <header>
        <div><p class="over" data-no-i18n>{{ name }}</p><h2>새 신청</h2></div>
        <button class="x press" aria-label="닫기" @click="emit('close')">×</button>
      </header>
      <p class="sub">이 프로세스를 시작해요 — 첫 단계의 양식이에요. 보내면 다음 단계 담당에게 할 일이 가요.</p>
      <div class="fields">
        <FieldInput v-for="f in fields" :key="f.key" v-model="values[f.key]" :field="f" />
        <p v-if="!fields.length" class="sub">이 프로세스의 첫 단계에는 양식이 없어요. 보내면 바로 시작해요.</p>
      </div>
      <p v-if="err" class="err" data-testid="board-request-error">{{ err }}</p>
      <footer>
        <button class="b press" @click="emit('close')">닫기</button>
        <button class="b main press" :disabled="busy" data-testid="board-request-send" @click="send">{{ busy ? '시작하는 중…' : '신청 보내기' }}</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 60; background: rgba(0 0 0 / .28); display: flex; justify-content: flex-end; }
.sheet { width: min(480px, 100vw); height: 100%; box-sizing: border-box; background: var(--regular-solid-bg); color: var(--text-primary); box-shadow: var(--shadow-card);
  display: flex; flex-direction: column; padding: 22px 22px 18px; overflow-y: auto; -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px); }
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.over { margin: 0; font-size: 13px; color: var(--text-tertiary); }
h2 { margin: 2px 0 0; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; }
.x { width: 36px; height: 36px; border-radius: 18px; font-size: 22px; background: var(--button-bg); color: var(--text-primary); }
.sub { margin: 8px 0 14px; font-size: 13.5px; color: var(--text-secondary); line-height: 1.45; }
.fields { display: flex; flex-direction: column; gap: 14px; }
.err { margin: 14px 0 0; color: var(--color-error, #e5484d); font-size: 13.5px; }
footer { margin-top: auto; padding-top: 18px; display: flex; gap: 8px; justify-content: flex-end; }
.b { height: 42px; padding: 0 18px; border-radius: 21px; font-size: 15px; background: var(--button-bg); color: var(--text-primary); }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .5; }
@media (max-width: 640px) { .sheet { width: 100vw; padding: 18px 16px 16px; } }
</style>

<script setup>
// 신청 — the board's request form (server lib/boards/rules.js checkFields checks it again): sent, the new card is in the first stage and its
// owner has been told (server lib/boards/service.js createCard). A sheet on the right; the whole screen on a phone.
import { ref, reactive } from 'vue'
import FieldInput from './FieldInput.vue'
import { call } from './boardApi.js'

const props = defineProps({ board: Object })
const emit = defineEmits(['close', 'sent'])
const values = reactive({})
const errors = ref({})
const err = ref('')
const busy = ref(false)
const first = (props.board.stages || []).find((s) => s.kind === 'open')

async function send() {
  busy.value = true; err.value = ''; errors.value = {}
  try {
    const r = await call(`/boards/${props.board.id}/cards`, { method: 'POST', body: { values: { ...values } } })
    emit('sent', r.card)
  } catch (e) {
    err.value = e.message
    const m = {}
    for (const k of e.missing || []) m[k] = '채워 주세요.'
    for (const x of e.errors || []) m[x.key] = x.error
    errors.value = m
  } finally { busy.value = false }
}
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <section class="sheet" data-testid="board-request" role="dialog" aria-label="신청">
      <header>
        <div>
          <p class="over">{{ board.name }}</p>
          <h2>새 신청</h2>
        </div>
        <button class="x press" aria-label="닫기" @click="emit('close')">×</button>
      </header>
      <p class="sub">보내면 「{{ first?.name }}」 단계에 카드가 생기고, 그 단계 담당에게 알림이 가요.</p>
      <div class="fields">
        <FieldInput v-for="f in board.form" :key="f.key" v-model="values[f.key]" :field="f" :error="errors[f.key]" />
      </div>
      <p v-if="err" class="err" data-testid="board-request-error">{{ err }}</p>
      <footer>
        <button class="b ghost press" @click="emit('close')">닫기</button>
        <button class="b main press" :disabled="busy" data-testid="board-request-send" @click="send">{{ busy ? '보내는 중…' : '신청 보내기' }}</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 60; background: rgba(0 0 0 / .28); display: flex; justify-content: flex-end; }
.sheet { width: min(480px, 100vw); height: 100%; box-sizing: border-box; background: var(--regular-solid-bg); color: var(--text-primary);
  box-shadow: var(--shadow-card); display: flex; flex-direction: column; padding: 22px 22px 18px; overflow-y: auto; }
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.over { margin: 0; font-size: 13px; color: var(--text-tertiary); }
h2 { margin: 2px 0 0; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; }
.x { width: 36px; height: 36px; border-radius: 18px; font-size: 22px; background: var(--button-bg); color: var(--text-primary); }
.sub { margin: 8px 0 16px; font-size: 13.5px; color: var(--text-secondary); line-height: 1.45; }
.fields { display: flex; flex-direction: column; gap: 14px; }
.err { margin: 14px 0 0; color: var(--color-error, #e5484d); font-size: 13.5px; }
footer { margin-top: auto; padding-top: 18px; display: flex; gap: 8px; justify-content: flex-end; }
.b { height: 42px; padding: 0 18px; border-radius: 21px; font-size: 15px; background: var(--button-bg); color: var(--text-primary); }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .5; }
@media (max-width: 640px) { .sheet { width: 100vw; padding: 18px 16px 16px; } }
</style>

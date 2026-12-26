<script setup>
// 새 건 — starting a case of the board's process with its first step's input, through the start the process already has: a registered
// definition's own start form (POST /api/processes/:id/start — the same call as the process card in the chat, ProcessCard.vue), or a map
// process's first step (map — POST /api/ontology/cases, the start card's call; change process-board-case-flow D1), both in the existing form
// (FormCard.vue — text, choices, files, reports …). A sheet on the right; the whole screen on a phone. The board opens the case it started.
import { ref, computed } from 'vue'
import FormCard from '../FormCard.vue'
import { call } from './boardApi.js'

// projectId: the board is looked at for a project — the case started here hangs on it (server lib/boards/projects.js linkStarted)
const props = defineProps({ defId: String, name: String, form: Object, map: { type: Object, default: null }, projectId: { type: String, default: '' } })
const emit = defineEmits(['close', 'sent'])
const err = ref('')
const busy = ref(false)
const entry = ref(props.map?.entry || '')
// (a map process with several starts: the content is the chosen one's)
const fields = computed(() => (props.form?.fields || []).map((f) => (props.map && f.key === 'body' ? { ...f, text: `「${entry.value}」 내용` } : f)))

async function send(values = {}) {
  if (busy.value) return
  if (props.map && !String(values.body || '').trim()) { err.value = '내용을 적어 주세요 — 첫 단계의 출력에 그대로 채워져요.'; return }
  busy.value = true; err.value = ''
  try {
    const r = props.map ? await call('/ontology/cases', { method: 'POST', body: { proc: props.map.key, entry: entry.value, body: String(values.body).trim(), typed: true, ...(props.projectId ? { projectId: props.projectId } : {}) } })
      : await call(`/processes/${encodeURIComponent(props.defId)}/start`, { method: 'POST', body: { values, ...(props.projectId ? { projectId: props.projectId } : {}) } })
    emit('sent', r)
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <section class="sheet" data-testid="board-request" role="dialog" aria-label="새 건">
      <header>
        <div><p class="over" data-no-i18n>{{ name }}</p><h2>새 건</h2></div>
        <button class="x press" aria-label="닫기" @click="emit('close')">×</button>
      </header>
      <p v-if="map" class="sub">첫 단계에 적을 내용이에요. 시작하면 그 단계가 열리고, 적은 내용이 출력에 채워져 있어요 — 확인하고 고친 뒤 결정해요.</p>
      <p v-else class="sub">이 프로세스를 시작해요 — 첫 단계의 양식이에요. 보내면 다음 단계 담당에게 할 일이 가요.</p>
      <label v-if="map?.entries?.length > 1" class="ent"><span>시작하는 단계</span>
        <select v-model="entry" data-testid="board-request-entry"><option v-for="x in map.entries" :key="x" :value="x">{{ x }}</option></select></label>
      <FormCard v-if="form?.fields?.length" class="start-form" :fields="fields" submit-label="시작하기" :busy="busy" data-testid="board-request-form" @submit="send" />
      <template v-else>
        <p class="sub">이 프로세스의 첫 단계에는 양식이 없어요. 보내면 바로 시작해요.</p>
        <button class="b main press" :disabled="busy" data-testid="board-request-send" @click="send()">{{ busy ? '시작하는 중…' : '시작하기' }}</button>
      </template>
      <p v-if="err" class="err" data-testid="board-request-error">{{ err }}</p>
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
/* the chat's start form, without its card frame (as ProcessCard.vue's) */
.start-form { box-shadow: none; --bubble-agent-bg: transparent; max-width: none; padding: 0; background: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; }
.err { margin: 14px 0 0; color: var(--color-error, #e5484d); font-size: 13.5px; }
.ent { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; font-size: 13.5px; color: var(--text-secondary); }
.ent select { flex: 1; min-width: 0; height: 36px; padding: 0 10px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--field-bg); color: var(--text-primary); font-size: 14px; }
.b { align-self: flex-end; height: 42px; padding: 0 18px; border-radius: 21px; font-size: 15px; background: var(--button-bg); color: var(--text-primary); }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .5; }
@media (max-width: 640px) { .sheet { width: 100vw; padding: 18px 16px 16px; } }
</style>

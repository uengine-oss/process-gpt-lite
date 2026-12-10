<script setup>
// 「내 PC 에서 할까요?」 — the server's 「기본」 turn found that the work needs the person's own PC and that it changes something there (installing,
// a setting, writing or deleting files), needs secret files, or that their PC app asks before each run (server lib/localAgents/handoff.js,
// change my-pc-handoff). Nothing is handed over until they press 「내 PC 에서 하기」; 「그만두기」 hands nothing. Answered once (another device's
// press: 409, the card follows the server's), by its person only, within a day. After the press the run's card comes under it.
import { ref, computed } from 'vue'
import Icon from './Icon.vue'
import FIcon from './folders/FIcon.vue'
import { api } from '../api.js'

const props = defineProps({ msg: Object })
const c = computed(() => props.msg.content || {})
const busy = ref('')
const err = ref('')
const now = ref(Date.now())
const state = computed(() => (c.value.state === 'pending' && Date.parse(c.value.expiresAt) <= now.value ? 'expired' : c.value.state || 'pending'))
const pc = computed(() => (c.value.device ? `내 PC(${c.value.device})` : '내 PC'))
// what kind of work it is, said on the card (a deletion says so; secret files say so; a read asked only because the PC app asks first)
const WHAT = { change: '이 PC 를 바꾸는 일이에요', delete: '이 PC 에서 지우는 일이에요', read: '이 PC 에서 읽기만 해요' }
const what = computed(() => (c.value.private ? '이 PC 의 비밀 파일을 읽는 일이에요 — 값은 채팅에 올리지 않아요' : WHAT[c.value.effect] || WHAT.change))
async function answer(choice) {
  busy.value = choice
  err.value = ''
  try { await api(`/local-agents/handoffs/${encodeURIComponent(props.msg.id)}`, { method: 'POST', body: { choice } }) } catch (e) {
    // (answered elsewhere meanwhile: the card that came with the server's event shows what it is now)
    err.value = e.status === 409 ? '' : e.message
  } finally { busy.value = ''; now.value = Date.now() }
}
</script>

<template>
  <!-- handed over: the run's card follows below -->
  <div v-if="state === 'started' || state === 'starting'" class="ph done glass" data-test="pc-handoff" :data-state="state">
    <Icon name="check" :size="17" />
    <div class="txt">
      <b data-test="pc-handoff-state">{{ state === 'starting' ? '내 PC 에 맡기는 중이에요…' : c.online === false ? `${pc}가 꺼져 있어요 — 켜지면 ${c.label || 'CLI'}에게 맡겨 이어서 해요` : `${pc}의 ${c.label || 'CLI'}에게 맡겼어요` }}</b>
      <small data-no-i18n>{{ c.goal }}</small>
    </div>
  </div>
  <!-- not handed over -->
  <div v-else-if="['declined', 'expired', 'gone', 'failed'].includes(state)" class="ph gone" data-test="pc-handoff" :data-state="state">
    <FIcon name="pc" :size="15" />
    <span data-test="pc-handoff-state">{{ state === 'declined' ? '하지 않았어요' : state === 'expired' ? '오래된 카드예요 — 다시 말해 주세요' : state === 'gone' ? '지금 맡길 PC 가 없어요 — PC 앱을 이어 주세요' : `내 PC 에 맡기지 못했어요 — ${c.error || ''}` }}</span>
  </div>
  <!-- waiting for the press -->
  <div v-else class="ph glass" data-test="pc-handoff" data-state="pending" :data-effect="c.effect" :data-private="c.private ? 'yes' : 'no'">
    <div class="h">
      <FIcon name="pc" :size="17" />
      <b>내 PC 에서 할까요?</b>
      <span class="badge" data-test="pc-handoff-what">{{ what }}</span>
    </div>
    <p class="from" data-test="pc-handoff-where"><span>내 PC</span><span v-if="c.device" data-no-i18n>({{ c.device }})</span> · <span data-no-i18n>{{ c.label }}</span><span v-if="c.online === false"> · 지금 꺼져 있어요 — 켜지면 이어서 해요</span></p>
    <p class="goal" data-test="pc-handoff-goal" data-no-i18n>{{ c.goal }}</p>
    <p v-if="c.ask && c.effect === 'read' && !c.private" class="note" data-test="pc-handoff-ask">PC 앱의 「실행 전에 묻기」가 켜져 있어 먼저 물어요</p>
    <p v-if="err" class="err" data-test="pc-handoff-err">{{ err }}</p>
    <div class="row">
      <button class="pill-btn sm ghost" :disabled="!!busy" data-test="pc-handoff-no" @click="answer('no')">그만두기</button>
      <button class="dark-btn sm" :disabled="!!busy" data-test="pc-handoff-go" @click="answer('go')">{{ busy === 'go' ? '맡기는 중…' : '내 PC 에서 하기' }}</button>
    </div>
  </div>
</template>

<style scoped>
.ph { width: 460px; max-width: 100%; box-sizing: border-box; border-radius: 22px; padding: 16px 16px 12px; display: flex; flex-direction: column; gap: 6px; --regular-bg: var(--bubble-agent-bg); }
.h { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 15px; }
.badge { margin-left: auto; font-size: 12px; color: var(--text-secondary); background: var(--chip-bg); border-radius: 9999px; padding: 3px 10px; max-width: 100%; overflow-wrap: anywhere; }
.from { margin: 0; font-size: 12.5px; color: var(--text-secondary); overflow-wrap: anywhere; }
.goal { margin: 2px 0 0; padding: 10px 12px; border-radius: 14px; background: var(--cell-bg); font-size: 14px; line-height: 1.55; white-space: pre-line; overflow-wrap: anywhere; }
.note { margin: 0; font-size: 12.5px; color: var(--text-secondary); }
.err { margin: 0; font-size: 13px; color: var(--color-error); overflow-wrap: anywhere; }
.row { display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-top: 4px; }
.ph.done { flex-direction: row; align-items: flex-start; gap: 10px; padding: 12px 16px; }
.ph.done .txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ph.done b { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.ph.done small { color: var(--text-secondary); font-size: 12.5px; overflow-wrap: anywhere; }
.ph.gone { flex-direction: row; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 16px; background: rgba(127 127 127 / .1); font-size: 13.5px; color: var(--text-secondary); }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
</style>

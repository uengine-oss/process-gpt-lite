<script setup>
// 「가드레일 바꾸기: <항목> <지금> → <바꿀 값>」 in the chat (server lib/guardrailChat.js — 2026-12-02: 「관리자는 채팅으로도 가드레일 설정을 할 수
// 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」). The words it acted on, as said; 「바꾸기」 · 「취소」 while it waits (nothing changes before
// 「바꾸기」 — the change is kept with these words as evidence); payment and what cannot be undone take one more press. Someone who is not an
// administrator gets 「관리자에게 부탁하기」 instead (no change).
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api.js'

const props = defineProps({ msg: { type: Object, required: true } })
const router = useRouter()
const g = computed(() => props.msg.content?.guardrail || {})
const busy = ref(false)
const err = ref('')
const twice = ref(false) // the floor's second press is up
// (applying: the change was being made when the card was last written — made, or not; the settings say which)
const DONE = { applied: '바꿨어요. 변경 기록에 이 말과 함께 남았어요.', applying: '바꾸는 중이거나, 바꾼 결과를 카드에 적지 못했어요. 설정에서 확인해 주세요.', asking: '관리자에게 알리는 중이에요.', cancelled: '바꾸지 않았어요.', same: '이미 그렇게 되어 있어요.', asked: '관리자에게 부탁했어요.', off: '변경 기록 테이블이 없어 바꾸지 않았어요.' }
async function choose(choice) {
  if (choice === 'apply' && g.value.floor && !twice.value) { twice.value = true; return }
  busy.value = true; err.value = ''
  try {
    await api('/guardrails/confirm', { method: 'POST', body: { messageId: props.msg.id, choice, confirmFloor: choice === 'apply' && twice.value } })
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
async function askAdmin() {
  busy.value = true; err.value = ''
  try { await api('/guardrails/ask-admin', { method: 'POST', body: { messageId: props.msg.id } }) } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>

<template>
  <div class="gcard" data-testid="guardrail-card" :data-state="g.state">
    <q v-if="g.said" class="said" data-no-i18n data-testid="guardrail-card-said">{{ g.said }}</q>
    <small v-if="g.dropped?.length" class="note">사이트로 읽지 못한 말은 뺐어요: <span data-no-i18n>{{ g.dropped.join(', ') }}</span></small>
    <template v-if="g.state === 'pending'">
      <div v-if="twice" class="floor" data-testid="guardrail-card-floor">
        <b>한 번 더 확인해 주세요</b>
        <small>돈이 나가거나 되돌릴 수 없는 일이에요. 바꾸면 에이전트 작업이 이 동작을 묻지 않고 해요. 결제 · 주문 확정처럼 돈이 실제로 나가는 동작과 판정이 오지 않은 동작은 그래도 물어요.</small>
      </div>
      <div class="btns">
        <button class="press go" :disabled="busy" data-testid="guardrail-card-apply" @click="choose('apply')">{{ twice ? '알고 바꾸기' : '바꾸기' }}</button>
        <button class="press sub" :disabled="busy" data-testid="guardrail-card-cancel" @click="choose('cancel')">취소</button>
      </div>
    </template>
    <div v-else-if="g.state === 'not_admin'" class="btns">
      <button class="press sub" :disabled="busy" data-testid="guardrail-card-ask-admin" @click="askAdmin">관리자에게 부탁하기</button>
    </div>
    <small v-else-if="DONE[g.state]" class="done" data-testid="guardrail-card-done">{{ DONE[g.state] }}</small>
    <button v-if="['applied', 'same', 'applying'].includes(g.state)" class="lnk" data-testid="guardrail-card-open" @click="router.push(`/settings/policies?g=${encodeURIComponent(g.id || '')}`)">설정에서 보기 ›</button>
    <p v-if="err" class="aerr">{{ err }}</p>
  </div>
</template>

<style scoped>
.gcard { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; max-width: 100%; }
.said { display: block; padding: 6px 10px; border-left: 3px solid var(--hairline); color: var(--text-secondary); font-size: 13.5px; line-height: 1.45; quotes: '「' '」'; overflow-wrap: anywhere; }
.note { color: var(--text-tertiary); font-size: 12.5px; }
.floor { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border-radius: 12px; background: rgba(230 126 34 / .12); }
.floor b { color: #d9822b; font-weight: 500; font-size: 13.5px; }
.floor small { color: var(--text-secondary); font-size: 12.5px; line-height: 1.45; }
.btns { display: flex; flex-wrap: wrap; gap: 8px; }
.btns button { height: 40px; padding: 0 16px; border-radius: 9999px; font-size: 14px; }
.btns .go { background: var(--color-attention); color: #fff; }
.btns .sub { background: rgba(127 127 127 / .13); color: var(--text-primary); }
.btns button:disabled { opacity: .5; }
.done { font-size: 13px; color: var(--text-secondary); }
.lnk { align-self: flex-start; background: none; border: 0; padding: 0; color: var(--text-secondary); text-decoration: underline; font-size: 13px; cursor: pointer; }
.aerr { margin: 0; font-size: 13px; color: var(--color-error); }
</style>

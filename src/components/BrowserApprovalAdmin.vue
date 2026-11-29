<script setup>
// Settings › 시스템 설정 › 브라우저 작업 승인 (administrators, server lib/browserApprovals.js): what a browser task the agent started asks
// on its card before doing — shopping or paying, sending or sharing with other people, deleting or what cannot be undone. Each is 묻기
// (the default) or 자동 for the whole company; paying itself asks either way. Looking, clicking, making things and opening other public
// sites never ask; typing and uploading the task's files go on on the sites the person named. The same three are policies in
// Settings › 정책 (browser-ask-*); one whose decision was edited there to deny shows so.
import { ref, onMounted } from 'vue'
import { api } from '../api.js'

const modes = ref({ payment: 'ask', send: 'ask', irreversible: 'ask' })
const busy = ref('')
const err = ref('')

onMounted(async () => {
  try { modes.value = (await api('/admin/browser-approvals')).classes || modes.value } catch (e) { err.value = e.message }
})
async function set(key, mode) {
  if (busy.value || modes.value[key] === mode) return
  busy.value = key; err.value = ''
  try {
    modes.value = (await api('/admin/browser-approvals', { method: 'PUT', body: { class: key, mode } })).classes || modes.value
  } catch (e) { err.value = e.message || '바꾸지 못했어요.' } finally { busy.value = '' }
}
// (whole sentences per class, so the English screen's dictionary finds each of them)
const CLASSES = [
  { key: 'payment', title: '결제 · 주문', about: '장바구니 담기 · 요금제나 옵션 고르기 · 결제 화면 열기, 결제 · 주문 확정 · 예약이나 구독 확정 · 송금. 「자동」이면 장바구니 · 결제 화면까지는 묻지 않고 하지만, 돈이 나가는 결제 자체는 여전히 묻고 카드 번호 같은 결제 정보는 넣지 않아요.' },
  { key: 'send', title: '보내기 · 게시 · 공유', about: '다른 사람에게 메일 · 메시지 보내기, 공개 게시 · 댓글, 다른 사람과 공유하거나 공개로 바꾸기, 초대하기.' },
  { key: 'irreversible', title: '지우기 · 되돌릴 수 없는 일', about: '지우기, 취소 · 해지, 소유권 옮기기, 계정 닫기, 계정 · 보안 · 비밀번호 설정 바꾸기.' },
]
</script>

<template>
  <p class="cap">브라우저 작업 승인</p>
  <div class="list glass" data-test="browser-approvals">
    <div class="li"><div class="main"><small>에이전트가 시작한 브라우저 작업은 보기 · 누르기 · 만들기 · 다른 공개 사이트 열기를 묻지 않고 해요. 입력과 파일 올리기는 사람이 말한 사이트에서 묻지 않고 해요. 아래 세 가지는 작업 카드에서 먼저 물어요. 사람이 그 사이트에서 바로 그 일을 하라고 말했으면 묻지 않아요. 「자동」으로 바꾸면 회사의 모든 사람의 작업이 그 일을 묻지 않고 해요.</small></div></div>
    <div v-for="c in CLASSES" :key="c.key" class="li" :data-test="`browser-approval-${c.key}`">
      <div class="main"><b>{{ c.title }}</b><small>{{ c.about }}</small>
        <small v-if="modes[c.key] === 'deny'" class="deny">설정 › 정책에서 「차단」으로 바꿔 두었어요. 에이전트 작업은 이 일로 판정된 동작을 하지 않고, 무슨 동작인지 확실하지 않으면 작업 카드에서 물어요.</small></div>
      <div class="seg" role="radiogroup" :aria-label="c.title">
        <button role="radio" :class="{ on: modes[c.key] !== 'auto' }" :aria-checked="modes[c.key] !== 'auto'" :disabled="!!busy" :data-test="`browser-approval-${c.key}-ask`" @click="set(c.key, 'ask')">묻기</button>
        <button role="radio" :class="{ on: modes[c.key] === 'auto' }" :aria-checked="modes[c.key] === 'auto'" :disabled="!!busy" :data-test="`browser-approval-${c.key}-auto`" @click="set(c.key, 'auto')">자동</button>
      </div>
    </div>
    <p v-if="err" class="ferr">{{ err }}</p>
  </div>
</template>

<style scoped>
.cap { color: var(--text-secondary); font-size: 14px; margin: 0 0 18px; }
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 14px; padding: 18px 0; border-bottom: 1px solid var(--hairline); }
.li:last-of-type { border-bottom: 0; }
.li .main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.li b { font-weight: 450; font-size: 16px; }
.li small { color: var(--text-secondary); font-size: 14px; line-height: 1.45; }
.li small.deny { color: var(--color-error); }
.seg { display: flex; flex: none; padding: 2px; border-radius: 9999px; background: var(--cell-bg); }
.seg button { height: 32px; padding: 0 14px; border-radius: 9999px; font-size: 14px; color: var(--text-secondary); }
.seg button.on { background: var(--ink); color: var(--ink-inverse); }
.ferr { color: var(--color-error); font-size: 13.5px; margin: 0 0 14px; }
</style>

<script setup>
import { ref, computed } from 'vue'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { choiceBody } from '../inlineAnswer.js'

// A pick-one question from the browser agent (e.g. which account to sign in with), answered in place.
const props = defineProps({ msg: Object })
const c = computed(() => props.msg.content)
const pick = ref(null)
const busy = ref(false)
const err = ref('')
const site = computed(() => (c.value.site || '').replace(/^www\./, ''))
// no longer waiting: its task stopped asking (answered another way, cancelled, taken over) or was cut off by a restart of the server
// (server lib/browserLease.js — cutOff): a closed line, never buttons that reach nothing (before 2026-12-03 「승인」 showed ✓ and nothing went on)
const closed = computed(() => ['expired', 'dismissed'].includes(c.value.state))
// 「다음부터 묻지 않기」 (on by default) — only on a removal's approval card the server offered it on (c.remember — server lib/browser.js)
const remember = ref(true)
async function send(value = pick.value, cancel = false) {
  // (a file question's 취소 sends { cancel: true } alone — a filename can literally be 「취소」; the task card sends the same: src/inlineAnswer.js)
  const body = choiceBody(c.value, { value, cancel, remember: remember.value })
  if (busy.value || !body) return
  busy.value = true
  err.value = ''
  try { await api(`/choices/${props.msg.id}`, { method: 'POST', body }) } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>

<template>
  <!-- answered — on the card, or in the chat instead (typed: server lib/browser.js answerWaiting) -->
  <div v-if="c.files && c.cancelled" class="done blur-in" data-testid="choice-cancelled" role="status">파일 선택을 취소했어요.</div>
  <div v-else-if="c.state === 'answered'" class="done blur-in" data-testid="choice-answered"><Icon name="check" :size="16" /> <span data-no-i18n>{{ c.value }}</span><small v-if="c.typed" class="typed" data-testid="choice-typed">채팅으로 답함</small></div>
  <div v-else-if="closed" class="gone" data-testid="choice-closed"><span class="q" data-no-i18n>{{ c.question }}</span><small>{{ c.cutOff ? '작업이 끊겨 이 물음은 닫혔어요 — 작업 카드의 「다시 하기」로 이어서 해요' : '이 물음은 닫혔어요' }}</small></div>
  <div v-else class="choice glass" :class="{ files: c.files }">
    <div class="h">
      <img v-if="site" @error="$event.target.hidden = true" :src="`https://www.google.com/s2/favicons?domain=${site}&sz=64`" alt="" />
      <span>{{ site || '확인 필요' }}</span>
      <small v-if="c.files" class="count"><span>파일 목록</span> {{ c.options.length }}</small>
    </div>
    <p v-if="!c.files || c.approval">{{ c.question }}</p>
    <!-- an approval (payment, sending) is a yes/no, answered with one tap -->
    <label v-if="c.approval && c.remember" class="remember" data-testid="choice-remember-label"><input v-model="remember" type="checkbox" data-testid="choice-remember" /><span data-no-i18n>{{ c.remember.label }}</span></label>
    <div v-if="c.approval" class="foot two">
      <button type="button" class="ghost-btn" :disabled="busy" @click="send('취소')">취소</button>
      <button type="button" class="dark-btn" :disabled="busy" @click="send('승인')">승인</button>
    </div>
    <template v-else>
      <div :class="c.files ? 'file-options' : 'options'">
        <p v-if="c.files" data-no-i18n>{{ c.question }}</p>
        <button v-for="(o, i) in c.options" :key="i" type="button" class="opt press" :class="{ on: pick === o }"
          :aria-pressed="pick === o" :disabled="busy" @click="pick = o">
          <span class="radio" /><span :data-no-i18n="c.files ? '' : null">{{ o }}</span>
        </button>
      </div>
      <div class="foot" :class="{ two: c.files }">
        <button v-if="c.files" type="button" class="ghost-btn" data-testid="choice-file-cancel" :disabled="busy" @click="send(null, true)">취소</button>
        <button type="button" class="dark-btn" :disabled="!pick || busy" @click="send()">확인</button>
      </div>
    </template>
    <p v-if="err" class="err" data-testid="choice-error">{{ err }}</p>
    <div class="by">보안 제공: <span class="serif">process gpt</span></div>
  </div>
</template>

<style scoped>
.choice { width: 424px; max-width: 100%; border-radius: 24px; padding: 18px 18px 12px; display: flex; flex-direction: column; gap: 10px; --regular-bg: var(--bubble-agent-bg); }
.options { display: contents; }
/* Keep the decision buttons outside the scrolling portion on short screens. */
.files { min-width: 0; overflow-wrap: anywhere; }
.files .h img { flex: none; }
.count { margin-left: auto; flex: none; color: var(--text-secondary); }
@media (max-height: 550px) {
  .choice.files { gap: 7px; padding: 12px; border-radius: 18px; }
  .files .file-options { gap: 6px; max-height: clamp(104px, 100dvh - 300px, 215px); }
  .files .file-options p { font-size: 14px; line-height: 1.35; }
  .files .file-options .opt { min-height: 44px; padding: 7px 10px; }
  .choice.files { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
  .files .h, .files .file-options, .files .err { grid-column: 1 / -1; }
  .files .foot { grid-column: 2; grid-row: 3; }
  .files .by { grid-column: 1; grid-row: 3; align-self: center; text-align: left; border: 0; padding: 0; font-size: 12px; }
}
.file-options { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; scrollbar-width: thin;
  max-height: clamp(112px, 100dvh - 390px, 420px); padding: 3px; margin: -3px; }
.file-options > * { flex: none; }
.file-options .opt { min-width: 0; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.file-options .opt > span:last-child { min-width: 0; }
.h { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 500; }
.h img { width: 20px; height: 20px; border-radius: 5px; }
p { margin: 0; font-size: 15px; line-height: 1.5; white-space: pre-line; }
.two { gap: 8px; }
.ghost-btn { height: 44px; padding: 0 18px; border-radius: 9999px; background: var(--field-bg); font-size: 15px; }
.opt { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 14px; background: var(--field-bg); font-size: 15px; text-align: left; border: 1.5px solid transparent; }
.opt.on { border-color: var(--text-primary); }
.radio { width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--text-secondary); flex: none; }
.opt.on .radio { box-shadow: inset 0 0 0 5px var(--text-primary); }
.foot { display: flex; justify-content: flex-end; }
.by { text-align: center; font-size: 13px; color: var(--text-secondary); border-top: 1px solid var(--hairline); padding-top: 10px; }
.done { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 14px; border-radius: 9999px; background: var(--bubble-user-bg); font-size: 14px; max-width: 100%; overflow-wrap: anywhere; }
.done .typed { color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; }
/* closed: what it asked, muted, and why it no longer waits */
.gone { width: 424px; max-width: 100%; display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; border-radius: 18px; background: rgba(127 127 127 / .1); }
.gone .q { font-size: 14.5px; line-height: 1.5; color: var(--text-secondary); white-space: pre-line; overflow-wrap: anywhere; }
.gone small { font-size: 13px; line-height: 1.45; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.err { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--color-error); }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
.remember { display: flex; align-items: center; gap: 8px; margin: 4px 0 10px; font-size: 14px; line-height: 1.4; cursor: pointer; }
.remember input { width: 18px; height: 18px; flex: none; }
</style>

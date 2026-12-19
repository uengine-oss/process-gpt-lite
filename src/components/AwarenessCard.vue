<script setup>
// Home's 상시 상황인식 card in the Android app (src/awarenessStatus.js — change awareness-discoverable):
//   offer  — once after signing in in the app, while it is off: what it does in a line, 「켜러 가기」 (the app's own settings, where it asks
//            for consent and the microphone) · 「괜찮아요」 (never asked again here)
//   status — while it is on: 「상시 상황인식 · 듣는 중」 (or 모델 받는 중 · 쉬는 중 …), the app's own line, and — no 「상황」 card yet — what
//            makes one; 「설정 · 최근 단서」 opens the app's settings
import { computed, ref } from 'vue'
import { useApp } from '../stores/app.js'
import { sessionUser } from '../api.js'
import { openAwarenessSettings } from '../androidAwareness.js'
import { awareness, stateOf, offerHere, answerOffer } from '../awarenessStatus.js'

const app = useApp()
const me = computed(() => app.me?.user?.id || sessionUser())
// (an answer is kept in localStorage: tick re-reads it)
const tick = ref(0)
const mode = computed(() => (tick.value, awareness.app && awareness.on ? 'status' : offerHere(awareness, me.value) ? 'offer' : ''))
const st = computed(() => stateOf(awareness))
const noClueYet = computed(() => !app.notifications.some((n) => n.type === 'awareness'))
function go() { if (mode.value === 'offer') { answerOffer(me.value, 'open'); tick.value++ } openAwarenessSettings() }
function no() { answerOffer(me.value, 'no'); tick.value++ }
</script>

<template>
  <div v-if="mode" class="awc glass" :class="[mode, st.tone]" data-test="awareness-card" :data-mode="mode" :data-tone="st.tone">
    <div class="head">
      <span class="dot" aria-hidden="true" />
      <b v-if="mode === 'offer'">상시 상황인식을 켜 볼까요?</b>
      <b v-else><span>상시 상황인식</span> · <span data-test="awareness-state">{{ st.label }}</span></b>
    </div>
    <p v-if="mode === 'offer'" class="lead">켜 두면 주변 대화에서 약속 · 할 일 · 결정 · 위험을 찾아 여기에 「상황」 카드로 알려 드려요. 음성과 받아쓴 글은 휴대폰 밖으로 나가지 않아요.</p>
    <template v-else>
      <p v-if="awareness.detail && st.tone !== 'live'" class="detail" data-test="awareness-detail">{{ awareness.detail }}</p>
      <p v-if="noClueYet" class="lead" data-test="awareness-hint">대화에서 약속 · 할 일 · 결정 · 위험이 들리면 여기에 「상황」 카드가 생겨요.</p>
    </template>
    <div class="row">
      <button class="dark-btn sm press" data-test="awareness-go" @click="go">{{ mode === 'offer' ? '켜러 가기' : '설정 · 최근 단서' }}</button>
      <button v-if="mode === 'offer'" class="pill-btn sm press" data-test="awareness-no" @click="no">괜찮아요</button>
    </div>
  </div>
</template>

<style scoped>
.awc { display: flex; flex-direction: column; gap: 8px; border-radius: 22px; padding: 14px 16px 14px 18px; color: var(--text-primary); }
.head { display: flex; align-items: center; gap: 10px; font-size: 15px; }
.dot { width: 10px; height: 10px; border-radius: 5px; background: #8e8e93; flex: none; }
.live .dot { background: #34c759; animation: pulse 1.6s ease-in-out infinite; }
.wait .dot { background: #ff9f0a; }
.rest .dot { background: #8e8e93; }
.error .dot { background: #ff453a; }
.offer .dot { background: #7752e7; }
.lead, .detail { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); }
.detail { color: var(--text-primary); }
.row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 2px; }
.sm { height: 34px; padding: 0 14px; font-size: 13.5px; }
:root[data-theme="dark"] .awc .dark-btn { background: #f5f5f7; color: #1d1d1f; }
</style>

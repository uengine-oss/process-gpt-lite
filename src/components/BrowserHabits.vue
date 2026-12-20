<script setup>
// 브라우저 습관 (설정 › 습관): what I showed an agent's browser task by my own hand (「직접 제어」 · 「이 PC에서 보기」) or approved on its card,
// outside a project of mine, kept as one line a site — my next tasks on that site go that way without asking (server lib/browserHabitsOwn.js,
// spec agent-browser 「프로젝트 밖에서 보여 준 것은 그 사람의 브라우저 습관으로 남는다」, 2026-12-14). A project's own habits are in its
// 「프로젝트 원칙」. 「지우기」 takes one line back: the same line on that site is not learned again.
import { ref, onMounted } from 'vue'
import { api } from '../api.js'

const data = ref(null)
const busy = ref('')
const err = ref('')
const dayText = (iso) => (iso ? new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }) : '')
async function load() { data.value = await api('/browser/habits').catch(() => ({ kept: true, hosts: [] })) }
async function remove(h) {
  busy.value = h.id
  err.value = ''
  try { await api(`/browser/habits/${encodeURIComponent(h.id)}`, { method: 'DELETE', body: {} }); await load() } catch (e) { err.value = e.message } finally { busy.value = '' }
}
onMounted(load)
</script>

<template>
  <div v-if="data" class="list glass" data-test="browser-habits">
    <div class="li head">
      <div class="main"><b>브라우저 습관</b><small>{{ data.kept === false ? '이 서버에는 아직 저장할 곳이 없어요 — 프로젝트의 습관만 남아요' : '브라우저 작업에서 직접 보여 주거나 승인한 방법이에요. 같은 사이트의 다음 작업은 묻지 않고 이 방법으로 해요. 결제 · 보내기 · 공유는 그대로 물어요.' }}</small></div>
    </div>
    <p v-if="data.kept !== false && !data.hosts.length" class="none" data-test="browser-habits-none">아직 없어요</p>
    <template v-for="s in data.hosts" :key="s.host">
      <div v-for="h in s.habits" :key="h.id" class="li" data-test="browser-habit-row" :data-host="s.host" :data-id="h.id">
        <div class="main">
          <small class="site" data-no-i18n>{{ s.host }}</small>
          <b data-no-i18n>{{ h.line }}</b>
          <small><span v-if="h.how === 'shown'">직접 보여 줌</span><span v-else>카드에서 승인</span> · <span>{{ dayText(h.modified || h.at) }}</span></small>
          <small v-if="h.how_to_apply" class="why" data-test="browser-habit-when"><span>언제 쓰나</span> <span data-no-i18n>{{ h.how_to_apply }}</span></small>
        </div>
        <button class="pill-btn sm" :disabled="busy === h.id" data-test="browser-habit-remove" @click="remove(h)">지우기</button>
      </div>
    </template>
    <p v-if="err" class="err">{{ err }}</p>
  </div>
</template>

<style scoped>
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--hairline); }
.li:last-child { border-bottom: 0; }
.main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.main b { font-weight: 450; font-size: 16px; line-height: 1.45; overflow-wrap: anywhere; word-break: keep-all; }
.main small { color: var(--text-tertiary); font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
.site { font-size: 12px; }
.main .why { color: var(--text-secondary); }
.none { margin: 0; padding: 12px 0 16px; color: var(--text-tertiary); font-size: 14px; }
.err { color: var(--danger, #c62828); font-size: 13px; margin: 4px 0 12px; }
.pill-btn { flex: none; }
</style>

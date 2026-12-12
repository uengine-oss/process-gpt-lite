<script setup>
// 지우기 승인 기억 (설정 › 계정 › 브라우저 작업): the sites where I chose 「다음부터 묻지 않기」 on an agent task's approval card for a removal —
// my chat and project tasks there do not ask again (server lib/browserAllows.js, spec agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」,
// 2026-12-10). 「거두기」 takes a site's lines away: the next removal there asks again. A schedule's own memory is in 설정 › 예약된 작업.
import { ref, onMounted } from 'vue'
import { api } from '../api.js'

const data = ref(null)
const busy = ref('')
const err = ref('')
const dayText = (iso) => (iso ? new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }) : '')
async function load() { data.value = await api('/browser/allows').catch(() => ({ kept: true, hosts: [] })) }
async function revoke(host) {
  busy.value = host
  err.value = ''
  try { await api('/browser/allows', { method: 'DELETE', body: { host } }); await load() } catch (e) { err.value = e.message } finally { busy.value = '' }
}
onMounted(load)
</script>

<template>
  <div v-if="data" class="list glass" data-test="browser-allows">
    <div class="li head">
      <div class="main"><b>지우기 승인 기억</b><small>{{ data.kept === false ? '이 서버에는 아직 저장할 곳이 없어요 — 같은 작업 안에서만 기억해요' : '승인 카드에서 「다음부터 묻지 않기」로 승인한 사이트예요. 그 사이트의 내 항목 지우기는 다시 묻지 않아요. 예약의 것은 예약된 작업에서 봐요.' }}</small></div>
    </div>
    <p v-if="data.kept !== false && !data.hosts.length" class="none" data-test="browser-allows-none">아직 없어요</p>
    <div v-for="h in data.hosts" :key="h.host" class="li" data-test="browser-allow-row" :data-host="h.host">
      <div class="main">
        <b data-no-i18n>{{ h.host }}</b>
        <small v-for="(l, i) in h.lines.slice(0, 2)" :key="i" class="line"><span data-no-i18n>{{ l.line }}</span> · {{ dayText(l.at) }}<template v-if="l.via === 'chat'"> · 채팅으로 승인</template></small>
      </div>
      <button class="pill-btn sm" :disabled="busy === h.host" data-test="browser-allow-revoke" @click="revoke(h.host)">거두기</button>
    </div>
    <p v-if="err" class="err">{{ err }}</p>
  </div>
</template>

<style scoped>
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--hairline); }
.li:last-child { border-bottom: 0; }
.main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.main b { font-weight: 450; font-size: 16px; overflow-wrap: anywhere; }
.main small { color: var(--text-tertiary); font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
.line { display: block; }
.none { margin: 0; padding: 12px 0 16px; color: var(--text-tertiary); font-size: 14px; }
.err { color: var(--danger, #c62828); font-size: 13px; margin: 4px 0 12px; }
.pill-btn { flex: none; }
</style>

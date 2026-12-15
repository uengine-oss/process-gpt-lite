<script setup>
// Back from 「Google 연결(로그인한 계정으로)」 (src/googleConnect.js connectAsLogin) on the page it was started from: the server sent
// ?google=connected or ?google_error=<code> (server lib/googleAccount.js backUrl). Says how it went — a fixed sentence per code
// (src/googleBackWords.js), nothing at all for a value it does not know — and, when the connected Google account is not the
// signed-in one, which two accounts with 「로그인 계정으로 다시 연결」 (GET /api/auth/google/status; the addresses never ride in the
// URL). Settings › Accounts says it on its own page (SettingsSheet googleBack · ConnectorCards).
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { connectWithCare, googleStatus } from '../googleConnect.js'
import { googleErrorText } from '../googleBackWords.js'
// a press that went to Google's screen (드라이브 동기화 켜기 · 지금 동기화 — src/driveSyncResume.js): told that the person is back, so it is picked up
import { cameBack } from '../driveSyncResume.js'

const route = useRoute()
const router = useRouter()
const shown = ref(null) // { ok, text, notice }
const busy = ref(false)

watch(() => [route.path, route.query.google, route.query.google_error], async ([path, ok, error]) => {
  if (path === '/settings/accounts' || (!ok && !error)) return
  const said = ok === 'connected' ? { ok: true, text: 'Google을 연결했어요.', notice: '' } : googleErrorText(error) ? { ok: false, text: googleErrorText(error), notice: '' } : null
  if (said) shown.value = said
  cameBack(ok === 'connected' ? 'connected' : `error:${error || 'failed'}`)
  // (the page's address without them: a reload does not say it again)
  const { google, google_error: _e, ...rest } = route.query
  router.replace({ query: rest }).catch(() => {})
  if (said?.ok) {
    const s = await googleStatus().catch(() => null)
    if (s?.other && shown.value?.ok) shown.value = { ...shown.value, notice: s.notice }
  }
}, { immediate: true })

async function again() {
  busy.value = true
  try { if (!(await connectWithCare())) busy.value = false } catch (e) { shown.value = { ok: false, text: e.message || 'Google 연결을 시작하지 못했어요.', notice: '' }; busy.value = false }
}
</script>

<template>
  <div v-if="shown" class="gback" :class="{ bad: !shown.ok || shown.notice }" role="status" data-testid="google-back-notice">
    <div class="t">
      <span>{{ shown.text }}</span>
      <span v-if="shown.notice" class="n" data-testid="google-back-other">{{ shown.notice }}</span>
    </div>
    <button v-if="shown.notice" class="go press" :disabled="busy" data-testid="google-back-reconnect" @click="again">로그인 계정으로 다시 연결</button>
    <button class="x press" aria-label="닫기" @click="shown = null">✕</button>
  </div>
</template>

<style scoped>
.gback { position: fixed; z-index: 91; left: 50%; transform: translateX(-50%); top: calc(env(safe-area-inset-top, 0px) + 10px);
  display: flex; align-items: center; gap: 10px; width: max-content; max-width: calc(100vw - 32px); padding: 8px 8px 8px 16px; border-radius: 20px;
  background: #1d1d1f; color: #f5f5f7; font-size: 13.5px; line-height: 1.45; box-shadow: 0 10px 30px rgba(0, 0, 0, .3); }
.gback.bad { border: 1px solid #ff9f0a; }
.t { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.t span { overflow-wrap: anywhere; }
.n { color: #ffd60a; }
.go { height: 30px; padding: 0 14px; border-radius: 15px; background: #7a5af5; color: #fff; font-size: 13px; flex: none; }
.go:disabled { opacity: .5; }
.x { width: 28px; height: 28px; border-radius: 14px; color: #b8b8c0; flex: none; }
</style>

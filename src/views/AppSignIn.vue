<script setup>
// The page the Android app opens in the phone's browser for 「Google로 계속하기」 (src/appSignIn.js step 2): it keeps the app's key in this
// tab with the sign-in it starts, then goes on to Google the way the sign-in screen does. Back on /auth/done in this tab the session is
// sealed for the app (AuthDone.vue) — this browser is not signed in by it.
import { ref, onMounted } from 'vue'
import Wordmark from '../components/Wordmark.vue'
import { BASE } from '../base.js'
import { startSignIn } from '../signInNonce.js'
import { keepAppKey, googleStart } from '../appSignIn.js'

const problem = ref('')
onMounted(async () => {
  const kept = keepAppKey(location.hash)
  // (the key leaves the address and the browser's history entry)
  history.replaceState(null, '', BASE + '/auth/app')
  if (!kept) { problem.value = '앱에서 「Google로 계속하기」를 다시 눌러 주세요.'; return }
  // (the session goes back sealed — WebCrypto, which a browser gives an https · localhost address only: a server on http cannot hand it over)
  if (!globalThis.crypto?.subtle) { problem.value = '이 주소(https 아님)에서는 Google 로그인을 앱으로 넘길 수 없어요. 앱에서 이메일로 계속해 주세요.'; return }
  let cfg = null
  try { cfg = await (await fetch(BASE + '/api/config')).json() } catch { cfg = null }
  const to = cfg && googleStart(cfg, { origin: location.origin, base: BASE, start: ({ via }) => startSignIn(undefined, undefined, { via }) })
  if (!to) { problem.value = '이 서버에는 Google 로그인이 없어요. 앱에서 이메일로 계속해 주세요.'; return }
  location.replace(to)
})
</script>

<template>
  <div class="app-sign-in" data-test="app-sign-in">
    <Wordmark :size="44" />
    <p v-if="!problem" class="line">Google 로그인으로 가는 중…</p>
    <p v-else class="line err">{{ problem }}</p>
  </div>
</template>

<style scoped>
.app-sign-in { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px;
  --ink: #1d1d1f; color: var(--ink); text-align: center; }
:root[data-theme="dark"] .app-sign-in { --ink: #f5f5f7; }
.line { font-size: 16px; line-height: 1.5; margin: 0; color: var(--text-secondary); }
.err { color: var(--color-attention); }
</style>

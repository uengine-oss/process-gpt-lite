<script setup>
// 「앱에서 열기」 (change android-google-login-in-app): Lite open in an Android phone's browser that the Lite app has signed in through
// (src/appSignIn.js markAppHere) — this page's place opens in the app instead, where the strong alarm, 상시 상황인식 and the rest are.
// 「닫기」 puts it away for a day. Never in the app, an installed web app or another kind of device.
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { BASE } from '../base.js'
import { currentEnv } from '../install.js'
import { offerOpenInApp, putAwayOpenInApp, openInAppUrl } from '../appSignIn.js'

const route = useRoute()
const shown = ref(offerOpenInApp(currentEnv()))
// (the sign-in pages themselves stay as they are: the app's own sign-in passes through them)
const here = computed(() => shown.value && !route.path.startsWith('/auth/'))
// (from the sign-in screen: the app's own start — it is signed in there)
const link = computed(() => openInAppUrl(route.path === '/login' || route.path.startsWith('/auth/') ? '/chat' : route.fullPath, location.origin + BASE, location.href))
function close() { putAwayOpenInApp(); shown.value = false }
</script>

<template>
  <div v-if="here" class="open-in-app" role="status" data-test="open-in-app">
    <span>이 휴대폰에 Process GPT Lite 앱이 있어요.</span>
    <a class="go press" :href="link" data-test="open-in-app-go">앱에서 열기</a>
    <button class="x press" aria-label="닫기" @click="close">✕</button>
  </div>
</template>

<style scoped>
.open-in-app { position: fixed; z-index: 89; left: 50%; transform: translateX(-50%); bottom: calc(env(safe-area-inset-bottom, 0px) + 92px);
  display: flex; align-items: center; gap: 10px; width: max-content; max-width: calc(100vw - 24px); padding: 7px 8px 7px 16px; border-radius: 22px;
  background: #1d1d1f; color: #f5f5f7; font-size: 13.5px; box-shadow: 0 10px 30px rgba(0, 0, 0, .3); }
.open-in-app .go { height: 30px; line-height: 30px; padding: 0 14px; border-radius: 15px; background: #f5f5f7; color: #1d1d1f; font-size: 13px; font-weight: 500;
  flex: none; text-decoration: none; }
.open-in-app .x { width: 28px; height: 28px; border-radius: 14px; color: #b8b8c0; flex: none; }
</style>

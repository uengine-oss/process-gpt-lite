<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Wordmark from '../components/Wordmark.vue'
import { auth, sessionUser } from '../api.js'
import { BASE } from '../base.js'
import { sessionFromFragment } from '../authFragment.js'
import { takeSignIn, doneStep, fromSupabase } from '../signInNonce.js'
// a sign-in the Android app started in this browser (src/appSignIn.js): sealed and handed back to the app, not taken here
import { takeAppKey, seal, returnUrl, markAppHere } from '../appSignIn.js'
// a file link's page sent the person to sign in (src/shareLink.js): back to it, without /api/me
import { takeLink } from '../shareLink.js'

const router = useRouter()
// the way back to the app (an intent:// address) and how the hand-over went: '' (not one) · 'back' · 'failed'
const back = ref('')
const toApp = ref('')
const fail = (why) => { auth.clear(); router.replace('/login?error=' + encodeURIComponent(why)) }

// The app's sign-in came back in the phone's browser: the session goes to the app sealed with its key; this browser keeps none of it
async function handToApp({ mine, got, key }) {
  const fallback = location.origin + BASE + '/login'
  markAppHere()
  let sealed = { error: true }
  if (mine && got?.session?.access_token && got.session.refresh_token) {
    try { sealed = await seal(key, { v: 1, login: got }) } catch { sealed = { error: true } }
  }
  back.value = returnUrl(sealed, fallback)
  toApp.value = sealed.error ? 'failed' : 'back'
  // (a browser that does not hand it over without a tap: the button below is the tap)
  location.href = back.value
}

onMounted(async () => {
  // Lite's own Google sign-in (#<JSON>) or ProcessGPT's Supabase one behind the gateway (#access_token=…) — taken only when it is the
  // sign-in this tab started (src/signInNonce.js: Lite's own by its ?n=…, ProcessGPT's by the sign-in this tab has under way), and
  // never over the session of someone signed in here (doneStep)
  const got = sessionFromFragment(location.hash)
  const mine = takeSignIn(location.search, undefined, undefined, { sso: fromSupabase(location.hash) })
  const key = takeAppKey()
  history.replaceState(null, '', BASE + '/auth/done')
  if (key) return handToApp({ mine, got, key })
  const step = doneStep({ mine, got, here: auth.get()?.session || null, who: sessionUser() })
  if (step === 'stay') return router.replace(takeLink() || '/chat')
  if (step === 'refuse') return router.replace('/login?error=' + encodeURIComponent('이 창에서 시작한 로그인만 완료할 수 있어요. 다시 로그인해 주세요.'))
  if (step === 'fail') return fail(got?.error ? `Google 로그인에 실패했어요: ${got.error}` : '로그인에 실패했어요')
  auth.set(got)
  // from a file link: that file — someone of another company is not refused here (they join nothing; the link's page is all they see)
  const link = takeLink()
  if (link) return router.replace(link)
  try {
    const r = await fetch(BASE + '/api/me', { headers: { Authorization: `Bearer ${got.session.access_token}` } })
    // behind the gateway: a Google account that is not a member of this address's company
    if (r.status === 403) return fail('이 회사의 ProcessGPT 계정이 아니에요. 회사 관리자에게 초대를 요청하거나 그 회사 주소에서 로그인해 주세요.')
    if (!r.ok) return fail('로그인에 실패했어요')
    const me = await r.json()
    router.replace(me.profile?.onboarded_at || me.profile?.birth ? '/chat' : '/welcome/age')
  } catch {
    fail('로그인에 실패했어요')
  }
})
</script>

<template>
  <div v-if="toApp" class="to-app" data-test="auth-to-app">
    <Wordmark :size="44" />
    <p class="line">{{ toApp === 'back' ? '로그인했어요. 앱으로 돌아가요.' : '로그인을 마치지 못했어요. 앱에서 다시 해 주세요.' }}</p>
    <a class="dark-btn" :href="back" data-test="auth-to-app-button">앱으로 돌아가기</a>
    <p class="small">앱이 열리지 않으면 단추를 눌러 주세요. 이 브라우저는 로그인되지 않아요.</p>
  </div>
  <div v-else />
</template>

<style scoped>
.to-app { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; padding: 24px;
  --ink: #1d1d1f; color: var(--ink); text-align: center; }
:root[data-theme="dark"] .to-app { --ink: #f5f5f7; }
.line { font-size: 17px; line-height: 1.5; margin: 4px 0 0; }
.small { font-size: 13px; line-height: 1.5; margin: 0; color: var(--text-secondary); max-width: 320px; }
.dark-btn { text-decoration: none; min-width: 220px; }
:root[data-theme="dark"] .to-app .dark-btn { background: #f5f5f7; color: #1d1d1f; }
</style>

<script setup>
// The file link's page, /s/<값> (2026-12-11 휴대폰 녹화: 「그 화면에서 SNS에 우리 쪽 링크를 통해서 들어오게끔 로그인을 해야겠지 로그인을 해야만 이 컨텐츠를
// 볼 수 있지 그런 식으로 자연스럽게 끌어들이는」 — change openspec/changes/file-share-external-link, 스펙 file-share-link; server lib/shareLinks.js).
//   before sign-in  who sent it and the file's name only (GET /api/share-links/t/<값>) — 「로그인하고 보기」 keeps the value in this window and goes to
//                   the sign-in (src/shareLink.js), which comes back here. Inside an app's browser (KakaoTalk …) Google's sign-in is refused, so it
//                   says to open this same address in the real browser first (src/installEnv.js — the 앱 설치 card's way out)
//   signed in       the file (POST …/open — the sender is told who opened it): a picture, a sound, a video in place; a PDF in its own tab (the
//                   browser's viewer); text as its letters; anything else to download. Nothing here makes the person one of the company's —
//                   no /api/me, no team, no way into the app from this page
//   gone            turned off · past its days · never was — one sentence
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Wordmark from '../components/Wordmark.vue'
import LangSwitch from '../i18n/LangSwitch.vue'
import { auth, refreshToken } from '../api.js'
import { BASE } from '../base.js'
import { currentEnv, linkOut } from '../install.js'
import { stashLink, untilText } from '../shareLink.js'
// the age check before a first look: the first-run onboarding's rule and years (만 14세 이상 — src/ageRule.js)
import { birthYears, MIN_AGE } from '../ageRule.js'

const route = useRoute()
const router = useRouter()
const token = computed(() => String(route.params.token || ''))
const state = ref('loading') // loading | peek | age | under-age | view | gone | file-gone | failed
const info = ref(null)        // peek: {name, kind, mode, from, expiresAt} · view: + {size, mine, raw, download}
const cfg = ref({})
const text = ref('')
const textCut = ref(false)
const err = ref('')
const env = currentEnv()
// an app's own browser: Google refuses to sign in there — the same address in the real browser (Android: Chrome by an intent; iPhone KakaoTalk:
// its own way out; elsewhere the ⋯ menu)
const inapp = computed(() => !!env.inapp)
const out = computed(() => (inapp.value ? linkOut(env, location.href) : null))
const appName = computed(() => env.inapp?.name || '이 앱')
const TEXT_MAX = 200 * 1024
const api = (p) => `${BASE}/api${p}`
const sizeText = (n) => { const b = Number(n) || 0; return b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B` }

async function peek() {
  const r = await fetch(api(`/share-links/t/${encodeURIComponent(token.value)}`)).catch(() => null)
  if (!r) { state.value = 'failed'; return }
  if (r.status === 404) { state.value = 'gone'; return }
  if (!r.ok) { state.value = 'failed'; err.value = (await r.json().catch(() => ({}))).error || ''; return }
  info.value = await r.json()
  state.value = 'peek'
}
// again: only new addresses for the bytes (they last 6 hours) — the page back after a while; not counted as an open
const openReq = (again = false) => fetch(api(`/share-links/t/${encodeURIComponent(token.value)}/open`), { method: 'POST',
  headers: { Authorization: `Bearer ${auth.get()?.session?.access_token || ''}`, ...(again ? { 'Content-Type': 'application/json' } : {}) }, ...(again ? { body: JSON.stringify({ again: true }) } : {}) }).catch(() => null)
let openedAt = 0
async function openIt() {
  const go = () => openReq()
  let r = await go()
  if (r?.status === 401 && (await refreshToken().catch(() => false))) r = await go()
  // (a sign-in that ran out: this page asks for it again — nothing else here signs anyone out)
  if (r?.status === 401) return peek()
  if (!r) { state.value = 'failed'; return }
  if (r.status === 404) { state.value = 'gone'; return }
  if (r.status === 410) { state.value = 'file-gone'; return }
  // (not confirmed yet: the year of birth first — nothing about this look is recorded until then)
  if (r.status === 428) {
    const p = await fetch(api(`/share-links/t/${encodeURIComponent(token.value)}`)).catch(() => null)
    if (p?.ok) info.value = await p.json()
    state.value = 'age'
    return
  }
  if (!r.ok) { state.value = 'failed'; err.value = (await r.json().catch(() => ({}))).error || ''; return }
  info.value = await r.json()
  openedAt = Date.now()
  state.value = 'view'
  if (info.value.mode === 'text') readText()
}
// back on the page after half an hour: fresh addresses for 「내려받기」 · 「PDF 열기」 (a picture · a sound · a video keeps the one it plays from).
// Turned off meanwhile: the page says so.
const RENEW_MS = 30 * 60 * 1000
async function renew() {
  if (state.value !== 'view' || document.visibilityState !== 'visible' || Date.now() - openedAt < RENEW_MS) return
  const r = await openReq(true)
  if (!r) return
  if (r.status === 404) { state.value = 'gone'; return }
  if (r.status === 410) { state.value = 'file-gone'; return }
  if (!r.ok) return
  const j = await r.json()
  info.value = { ...info.value, download: j.download, pdf: j.raw }
  openedAt = Date.now()
}
const onVisible = () => { renew() }
// 2026-12-11 사용자 결정 (나): someone who has not been through the age check (a new account from this link, another company's account new to Lite)
// gives the year they were born before the file shows — the onboarding's years (올해 − 14 부터) and one more choice for anyone younger, which the
// server refuses with nothing kept. Their name and the rest of the onboarding wait for the app's own screens.
const years = birthYears()
const YOUNGER = years[0] + 1
const year = ref('')
const ageBusy = ref(false)
async function confirmAge() {
  if (!year.value || ageBusy.value) return
  ageBusy.value = true
  err.value = ''
  const r = await fetch(api(`/share-links/t/${encodeURIComponent(token.value)}/age`), { method: 'POST',
    headers: { Authorization: `Bearer ${auth.get()?.session?.access_token || ''}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ year: Number(year.value) }) }).catch(() => null)
  ageBusy.value = false
  if (!r) { err.value = '확인하지 못했어요. 다시 눌러 주세요.'; return }
  if (r.status === 403) { state.value = 'under-age'; return }
  if (r.status === 404) { state.value = 'gone'; return }
  if (!r.ok) { err.value = (await r.json().catch(() => ({}))).error || '확인하지 못했어요. 다시 눌러 주세요.'; return }
  await openIt()
}
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible))
async function readText() {
  const r = await fetch(api(info.value.raw), { headers: { Range: `bytes=0-${TEXT_MAX - 1}` } }).catch(() => null)
  if (!r?.ok) { text.value = ''; return }
  text.value = await r.text()
  textCut.value = Number(info.value.size) > TEXT_MAX
}
onMounted(async () => {
  document.addEventListener('visibilitychange', onVisible)
  fetch(api('/config')).then((r) => r.json()).then((c) => { cfg.value = c || {} }).catch(() => {})
  if (auth.get()?.session?.access_token) await openIt()
  else await peek()
})

function signIn() {
  stashLink(token.value, { from: info.value?.from || '' })
  router.push('/login')
}
const copied = ref(false)
async function copyAddress() {
  try { await navigator.clipboard.writeText(location.href); err.value = ''; copied.value = true } catch { err.value = '주소를 복사하지 못했어요.' }
}
function openPdf() { window.open(api(info.value.pdf || info.value.raw), '_blank', 'noopener') }
</script>

<template>
  <div class="page" data-test="share-link-page" :data-state="state">
    <LangSwitch class="lang" />
    <div class="card glass blur-in">
      <Wordmark :size="34" />

      <p v-if="state === 'loading'" class="lead shimmer-text" role="status">파일을 여는 중…</p>

      <template v-else-if="state === 'gone'">
        <h1 data-test="share-link-gone">이 링크는 꺼졌거나 기간이 끝났어요.</h1>
        <p class="sub">보낸 사람에게 새 링크를 부탁해 주세요.</p>
      </template>

      <template v-else-if="state === 'file-gone'">
        <h1 data-test="share-link-file-gone">이 파일은 더 이상 볼 수 없어요.</h1>
        <p class="sub">파일이 지워졌거나 옮겨졌어요. 보낸 사람에게 다시 부탁해 주세요.</p>
      </template>

      <template v-else-if="state === 'failed'">
        <h1>파일을 열지 못했어요.</h1>
        <p class="sub">{{ err || '잠시 후 다시 시도해 주세요.' }}</p>
      </template>

      <template v-else-if="state === 'peek'">
        <p class="from" data-test="share-link-from"><b data-no-i18n>{{ info.from }}</b>님이 파일을 보냈어요</p>
        <div class="file" data-test="share-link-file">
          <span class="badge" aria-hidden="true" data-no-i18n>{{ (info.kind || 'file').toUpperCase().slice(0, 4) }}</span>
          <span class="nm" data-no-i18n>{{ info.name }}</span>
        </div>
        <p class="lead">로그인하면 볼 수 있어요</p>
        <div v-if="inapp" class="inapp" role="note" data-test="share-link-inapp">
          <p>{{ appName }} 안의 브라우저에서는 Google 로그인이 되지 않아요. Chrome · Safari 에서 열어 주세요.</p>
          <a v-if="out" class="dark-btn wide" :href="out.href" data-test="share-link-open-browser">{{ out.via === 'chrome' ? 'Chrome 에서 열기' : 'Safari 에서 열기' }}</a>
          <template v-else>
            <p class="small">오른쪽 위나 아래의 ⋯ 메뉴에서 「다른 브라우저로 열기」를 누르거나, 주소를 복사해 열어 주세요.</p>
            <button class="pill-btn" data-test="share-link-copy-address" @click="copyAddress">{{ copied ? '주소를 복사했어요' : '주소 복사' }}</button>
          </template>
        </div>
        <button class="dark-btn wide" :class="{ soft: inapp }" data-test="share-link-sign-in" @click="signIn">로그인하고 보기</button>
        <!-- (a company address — behind the ProcessGPT gateway: its e-mail codes go to its own people, so someone from outside signs in with Google;
             with Google off there, only the company's people can) -->
        <p v-if="cfg.gateway && !cfg.sso" class="small" data-test="share-link-members-only">이 회사 주소에서는 이 회사 계정으로만 로그인할 수 있어요.</p>
        <p v-else class="small">처음이면 같은 화면에서 가입돼요.<template v-if="cfg.gateway"> 이 회사 계정이 없으면 Google 로 계속해 주세요.</template></p>
        <p class="small">열어 보면 보낸 사람에게 내 이름과 주소가 보여요 · {{ untilText(info.expiresAt) }}</p>
      </template>

      <template v-else-if="state === 'age'">
        <p class="from" data-test="share-link-age-from"><b data-no-i18n>{{ info?.from || '' }}</b>{{ info?.from ? '님이 보낸 파일을 보기 전에' : '파일을 보기 전에' }}</p>
        <h1 data-test="share-link-age">태어난 해가 언제인가요?</h1>
        <p class="sub">이 정보는 연령에 맞는 서비스 제공을 위해 확인하는 것이며, 다른 사람에게 공개되지 않아요.</p>
        <select v-model="year" class="year" aria-label="태어난 해" data-test="share-link-age-year">
          <option value="" disabled>연도</option>
          <option v-for="v in years" :key="v" :value="v">{{ v }}</option>
          <option :value="YOUNGER">{{ YOUNGER }}년 이후</option>
        </select>
        <button class="dark-btn wide" :disabled="!year || ageBusy" data-test="share-link-age-go" @click="confirmAge">{{ ageBusy ? '확인하는 중…' : '확인하고 보기' }}</button>
        <p v-if="err" class="small err" role="alert">{{ err }}</p>
      </template>

      <template v-else-if="state === 'under-age'">
        <h1 data-test="share-link-under-age">만 {{ MIN_AGE }}세 이상만 볼 수 있어요.</h1>
        <p class="sub">이 파일은 보여 드릴 수 없어요.</p>
      </template>

      <template v-else-if="state === 'view'">
        <p class="from" data-test="share-link-from"><b data-no-i18n>{{ info.from }}</b>님이 보낸 파일</p>
        <h1 class="name" data-no-i18n data-test="share-link-name">{{ info.name }}</h1>
        <p class="sub">{{ sizeText(info.size) }} · {{ untilText(info.expiresAt) }}</p>
        <p v-if="info.mine" class="small" data-test="share-link-mine">내가 보낸 링크예요 · 내가 연 것은 「열어 본 사람」에 들어가지 않아요</p>
        <!-- (someone already signed in opened it without the sign-in screen's line: they are told here too) -->
        <p v-else class="small" data-test="share-link-seen">내가 연 것은 보낸 사람에게 내 이름 · 주소와 함께 보여요</p>
        <div class="view" data-test="share-link-view" :data-mode="info.mode">
          <img v-if="info.mode === 'image'" :src="api(info.raw)" :alt="info.name" data-test="share-link-image" />
          <audio v-else-if="info.mode === 'audio'" :src="api(info.raw)" controls preload="metadata" data-test="share-link-audio" />
          <video v-else-if="info.mode === 'video'" :src="api(info.raw)" controls playsinline preload="metadata" data-test="share-link-video" />
          <button v-else-if="info.mode === 'pdf'" class="dark-btn wide" data-test="share-link-pdf" @click="openPdf">PDF 열기(새 창)</button>
          <template v-else-if="info.mode === 'text'">
            <pre class="text" data-no-i18n data-test="share-link-text">{{ text }}</pre>
            <p v-if="textCut" class="small">앞부분만 보여요 · 전체는 내려받아 주세요</p>
          </template>
          <p v-else class="small" data-test="share-link-file-only">이 파일은 여기서 미리 볼 수 없어요. 내려받아 열어 주세요.</p>
        </div>
        <a class="pill-btn dl" :href="api(info.download)" download data-test="share-link-download">내려받기</a>
        <div class="join">
          <p class="small">Process GPT Lite 로 이런 파일을 만들고 함께 일해요.</p>
          <a v-if="cfg.shareLinkStart" class="pill-btn" :href="cfg.shareLinkStart" target="_blank" rel="noopener" data-test="share-link-start">내 회사로 시작하기</a>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.page { position: absolute; inset: 0; overflow-y: auto; display: flex; justify-content: center; align-items: flex-start; padding: 56px 16px 32px; box-sizing: border-box;
  --ink: #1d1d1f; color: var(--ink); }
:root[data-theme="dark"] .page { --ink: #f5f5f7; }
.lang { position: absolute; top: 10px; right: 10px; }
.card { width: min(560px, 100%); box-sizing: border-box; border-radius: 28px; padding: 28px 22px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
h1 { margin: 8px 0 0; font-size: 20px; font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; }
.name { font-size: 19px; }
.from { margin: 10px 0 0; font-size: 16px; }
.lead { margin: 4px 0; font-size: 15px; color: var(--text-secondary); }
.sub, .small { margin: 0; font-size: 13px; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; }
.file { display: flex; align-items: center; gap: 12px; width: 100%; box-sizing: border-box; padding: 12px 14px; border-radius: 18px; background: var(--field-bg, rgba(127 127 127 / .12)); text-align: left; }
.badge { flex: none; width: 46px; height: 46px; border-radius: 12px; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: rgba(42 120 214 / .16); color: var(--color-info, #2a78d6); }
.nm { min-width: 0; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.wide { width: 100%; box-sizing: border-box; text-align: center; text-decoration: none; display: inline-flex; justify-content: center; align-items: center; }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
.dark-btn.soft { background: transparent; color: var(--ink); box-shadow: inset 0 0 0 1px var(--hairline, rgba(127 127 127 / .4)); }
.inapp { width: 100%; box-sizing: border-box; padding: 12px; border-radius: 16px; background: rgba(240 160 40 / .14); display: flex; flex-direction: column; gap: 8px; font-size: 13.5px; text-align: left; }
.inapp p { margin: 0; }
.view { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 4px; }
.view img, .view video { max-width: 100%; max-height: 70vh; border-radius: 14px; background: rgba(0 0 0 / .06); }
.view audio { width: 100%; }
.text { width: 100%; box-sizing: border-box; max-height: 60vh; overflow: auto; margin: 0; padding: 12px 14px; border-radius: 14px; background: var(--field-bg, rgba(127 127 127 / .12));
  text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; line-height: 1.5; }
.dl, .join .pill-btn { text-decoration: none; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-height: 40px; padding: 0 20px; line-height: 1; }
.year { width: 100%; height: 48px; border-radius: 9999px; border: 0; padding: 0 16px; text-align: center; font-size: 15px; background: var(--field-bg, rgba(127 127 127 / .12)); color: var(--ink); }
.err { color: var(--color-attention, #c62828); }
.join { margin-top: 8px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
</style>

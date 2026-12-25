<script setup>
// 길 안내 on a plan's card (AgendaCard · TripCard · NotificationCard — spec openspec/specs/context-app-links, server lib/agenda/place.js): the
// plan's `nav` says what the button does — {state: 'go', query} opens the person's map app on those words at once; {state: 'ask', query}
// asks 「어디로 안내할까요?」 first (the place's words filled in, never a guess) and keeps the answer for me and that place; no nav: no button.
// In the Android app (src/navLink.js — its bridge) the app is the person's 길 안내 앱 (prefs.nav: ask → 「어느 앱으로 열까요?」, remembered with
// 「다음부터 이 앱으로」); an app not on this phone says so with 「설치」 · 「다른 앱으로」 · 「웹 지도로」. Anywhere else it is 「지도에서 보기」:
// Kakao's map on the web in a new window. 2026-12-16 요청: 출장지 · 약속 장소에서 국내 내비 앱으로 바로.
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { canOpenApps, navApps, openApp, openStore, openWebMap, missingWords } from '../navLink.js'

const props = defineProps({ plan: { type: Object, required: true }, small: { type: Boolean, default: false } })
const app = useApp()
const nav = computed(() => props.plan?.nav || null)
const inApp = canOpenApps()
// 'ask' (어디로?) · 'pick' (어느 앱으로?) · 'missing' (<앱>이 없어요) · ''
const panel = ref('')
const where = ref('')
const pending = ref('') // the words the open is waiting on (the sheet)
const remember = ref(true)
const apps = ref([])
const missingApp = ref('')
const note = ref('')
const input = ref(null)

const pref = () => app.agenda?.prefs?.nav || 'ask'

function press() {
  note.value = ''
  if (!nav.value) return
  if (nav.value.state === 'ask') {
    where.value = nav.value.query || ''
    panel.value = 'ask'
    nextTick(() => input.value?.focus())
    return
  }
  go(nav.value.query)
}

// open on these words: the web map outside the app; in it, the person's app (or the sheet first)
function go(query) {
  if (!inApp) { openWebMap(query); panel.value = ''; return }
  const p = pref()
  if (p === 'ask') { pending.value = query; apps.value = navApps(); remember.value = true; panel.value = 'pick'; return }
  openWith(p, query)
}
function openWith(id, query) {
  const r = openApp(id, query)
  if (r === 'opened') { panel.value = ''; return }
  if (r === 'bad') { note.value = '이 곳으로는 열 수 없어요.'; return }
  pending.value = query
  missingApp.value = id
  apps.value = navApps()
  panel.value = 'missing'
}
async function pick(id) {
  const query = pending.value
  if (remember.value) app.saveNav(id).catch(() => {})
  openWith(id, query)
}
function store() { openStore(missingApp.value) }
function web() { openWebMap(pending.value); panel.value = '' }
function other() { apps.value = navApps(); remember.value = false; panel.value = 'pick' }

// 「이 곳으로 안내」: opened at once (the same press), then kept for me (a server before sql/088 keeps nothing — the map is open anyway)
function here() {
  const query = where.value.replace(/\s+/g, ' ').trim()
  if (!query) { note.value = '안내할 곳을 적어 주세요.'; return }
  if (query.length > 100) { note.value = '100자 안으로 적어 주세요.'; return }
  go(query)
  app.answerPlace(props.plan, { query }).catch((e) => { if (e?.status === 400) note.value = e.message })
  if (panel.value === 'ask') panel.value = ''
}
function nowhere() {
  panel.value = ''
  app.answerPlace(props.plan, { none: true }).catch(() => {})
}
</script>

<template>
  <div v-if="nav" class="place" :class="{ small }" data-test="place" :data-state="nav.state">
    <button class="nb press" :title="inApp ? '고른 지도 앱에서 이 곳을 찾아요' : '카카오 지도에서 이 곳을 찾아요'" data-test="place-go" @click="press">
      <Icon name="pin" :size="15" />
      <span>{{ inApp ? '길 안내' : '지도에서 보기' }}</span>
    </button>
    <!-- 어디로? — the place's words, filled in for me to keep or change -->
    <div v-if="panel === 'ask'" class="sheet" data-test="place-ask">
      <p class="q">어디로 안내할까요?</p>
      <input ref="input" v-model="where" class="in" maxlength="100" data-test="place-where" data-no-i18n @keydown.enter.prevent="here" />
      <div class="row">
        <button class="b main press" data-test="place-here" @click="here">이 곳으로 안내</button>
        <button class="b ghost press" data-test="place-none" @click="nowhere">안내할 곳 없어요</button>
      </div>
    </div>
    <!-- 어느 앱으로? (in the Android app) -->
    <div v-if="panel === 'pick'" class="sheet" data-test="place-pick">
      <p class="q">어느 앱으로 열까요?</p>
      <div class="apps">
        <template v-for="a in apps" :key="a.id">
          <button v-if="a.installed" class="b press" :data-test="`place-app-${a.id}`" @click="pick(a.id)">{{ a.label }}</button>
          <span v-else class="b off" :data-test="`place-app-${a.id}`">{{ a.label }} · <button class="lnk press" :data-test="`place-install-${a.id}`" @click="openStore(a.id)">설치</button></span>
        </template>
      </div>
      <label class="rem"><input v-model="remember" type="checkbox" data-test="place-remember" /> 다음부터 이 앱으로</label>
    </div>
    <!-- the chosen app is not on this phone -->
    <div v-if="panel === 'missing'" class="sheet" role="status" data-test="place-missing">
      <p class="q">{{ missingWords(missingApp) }}</p>
      <div class="row">
        <button v-if="missingApp !== 'system'" class="b press" data-test="place-store" @click="store">설치</button>
        <button class="b press" data-test="place-other" @click="other">다른 앱으로</button>
        <button class="b press" data-test="place-web" @click="web">웹 지도로</button>
      </div>
    </div>
    <small v-if="note" class="note" role="status" data-test="place-note">{{ note }}</small>
  </div>
</template>

<style scoped>
.place { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; min-width: 0; max-width: 100%; }
.nb { display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 14px 0 11px; border-radius: 16px; font-size: 13.5px;
  background: rgba(15, 138, 126, .12); color: #0b6f66; }
.sheet { align-self: stretch; display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: 14px; background: rgba(0, 0, 0, .04); min-width: 0; }
.q { margin: 0; font-size: 13.5px; font-weight: 500; overflow-wrap: anywhere; }
.in { width: 100%; box-sizing: border-box; height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--hairline); background: var(--surface, #fff);
  color: var(--text-primary); font-size: 14px; min-width: 0; }
.row, .apps { display: flex; gap: 6px; flex-wrap: wrap; }
.b { height: 32px; line-height: 32px; padding: 0 14px; border-radius: 16px; font-size: 13.5px; background: rgba(0, 0, 0, .06); color: var(--text-primary); }
.b.main { background: #0f8a7e; color: #fff; }
.b.ghost { background: transparent; color: var(--text-secondary); padding: 0 8px; }
.b.off { color: var(--text-secondary); background: transparent; border: 1px dashed var(--hairline); line-height: 30px; }
.lnk { color: #0b6f66; text-decoration: underline; text-underline-offset: 2px; font-size: inherit; }
.rem { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); }
.note { color: var(--color-error); font-size: 12.5px; overflow-wrap: anywhere; }
:root[data-theme="dark"] .nb { background: rgba(45, 212, 191, .16); color: #7ee8da; }
:root[data-theme="dark"] .sheet { background: rgba(255, 255, 255, .06); }
:root[data-theme="dark"] .b:not(.main):not(.ghost):not(.off) { background: rgba(255, 255, 255, .1); }
:root[data-theme="dark"] .in { background: rgba(255, 255, 255, .06); }
:root[data-theme="dark"] .lnk { color: #7ee8da; }
</style>

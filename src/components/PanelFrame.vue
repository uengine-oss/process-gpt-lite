<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import { panelDoc } from './panelRuntime.js'
import { api } from '../api.js'
import { useApp } from '../stores/app.js'
import { useSky } from '../stores/sky.js'
import { googleSheetUrl, openOnGoogle } from '../sheetLink.js'
import { connectAsLogin } from '../googleConnect.js'

const props = defineProps({ panel: Object })
const app = useApp()
const sky = useSky()
const frame = ref(null)
const height = ref(120)
const menu = ref(false)
const theme = computed(() => (sky.isDay ? 'light' : 'dark'))
// Rebuild only when the panel's code changes; data saves must not reload it.
const doc = computed(() => panelDoc(props.panel, document.documentElement.dataset.theme || 'light'))
const codeKey = computed(() => props.panel.spec?.html + props.panel.spec?.script)
// bound to a Google sheet (server lib/sheetPanels): the data lives there — the header says so, and opening goes to Google
const sheet = computed(() => props.panel.spec?.source?.kind === 'gsheet' ? props.panel.spec.source : null)
const sheetHref = computed(() => googleSheetUrl(sheet.value))
function openSheet() { menu.value = false; openOnGoogle(sheet.value) }
// 「시트 쓰기 허용」: the Google consent screen in this browser with the signed-in account offered first, asking for sheet writing on
// top of what is granted; back on this page afterwards (src/googleConnect.js connectAsLogin)
async function allowWrite() {
  const who = app.me?.user?.email
  if (!window.confirm(`Google 동의 화면으로 가서 시트 쓰기 권한을 허용할까요?${who ? ` Google 화면에 로그인한 계정(${who})이 먼저 선택돼요.` : ''} 허용하면 이 화면으로 돌아와요.`)) return false
  await connectAsLogin({ scopes: ['sheets'] })
  return true
}
// 「Google 연결(로그인한 계정으로)」 · 「로그인 계정으로 다시 연결」 from the panel's refusal (no connection, an old one, another account)
async function connectGoogle() {
  await connectAsLogin()
  return true
}

async function onMessage(e) {
  if (e.source !== frame.value?.contentWindow) return
  const m = e.data
  if (!m?.__panel) return
  const reply = (result, error, code) => frame.value?.contentWindow.postMessage({ __reply: 1, id: m.id, result, error, ...(code ? { code } : {}) }, '*')
  try {
    // (a sheet panel's form is taller than a widget: its frame may grow further, so nothing of it is cut off)
    if (m.type === 'height') height.value = Math.min(Math.max(m.payload, 40), sheet.value ? 960 : 640)
    else if (m.type === 'error') console.warn('[panel]', props.panel.title, m.payload)
    else if (m.type === 'save') reply(await api(`/panels/${props.panel.id}/data`, { method: 'PUT', body: m.payload }))
    else if (m.type === 'fetch') reply(await api(`/panel-proxy?url=${encodeURIComponent(m.payload)}`))
    else if (m.type === 'ask') reply((await api('/panel-ask', { method: 'POST', body: { prompt: m.payload } })).text)
    // (a panel opens web pages only: its code is an agent's, its data may come from anywhere)
    else if (m.type === 'open') {
      const to = new URL(String(m.payload), location.href)
      if (!/^https?:$/.test(to.protocol)) throw new Error('http(s) only')
      // (the desktop app: the system browser — a panel's link never moves the app's own window)
      if (window.pglDesktop?.openOutside) window.pglDesktop.openOutside(to.href)
      else window.open(m.payload, '_blank', 'noopener')
      reply(true)
    }
    else if (m.type === 'chat') { app.send(m.payload, app.mainThread.id); reply(true) }
    // the sheet's rows and a new row: the server, for this panel (its binding is the server's, not the frame's)
    else if (m.type === 'sheet.rows' && sheet.value) reply(await api(`/panels/${props.panel.id}/sheet`))
    else if (m.type === 'sheet.append' && sheet.value) reply(await api(`/panels/${props.panel.id}/sheet/rows`, { method: 'POST', body: { values: m.payload || {} } }))
    else if (m.type === 'sheet.open' && sheet.value) reply(openOnGoogle(sheet.value))
    else if (m.type === 'sheet.allowWrite' && sheet.value) reply(await allowWrite())
    else if (m.type === 'sheet.connect' && sheet.value) reply(await connectGoogle())
  } catch (err) { reply(null, err.message, err.code) }
}
watch(theme, (t) => frame.value?.contentWindow?.postMessage({ __theme: t }, '*'))
onMounted(() => window.addEventListener('message', onMessage))
onBeforeUnmount(() => window.removeEventListener('message', onMessage))

function ask() {
  menu.value = false
  app.dockOpen = true
  app.prefill = `'${props.panel.title}' 패널에 대해: `
}
async function revise() {
  menu.value = false
  const t = prompt('어떻게 바꿀까요?')
  if (t) await api(`/panels/${props.panel.id}/revise`, { method: 'POST', body: { instruction: t } })
}
async function remove() {
  menu.value = false
  await api(`/panels/${props.panel.id}`, { method: 'DELETE' })
}
</script>

<template>
  <!-- (the menu open: the card goes above the cards after it — see PanelAppCard.vue .lifted) -->
  <div class="panel glass" :class="{ lifted: menu }">
    <div class="head">
      <span class="ico">{{ panel.icon }}</span>
      <button v-if="sheetHref" class="title linkish" data-test="panel-gsheet-title" :title="sheetHref" @click="openSheet">{{ panel.title }}</button>
      <span v-else class="title">{{ panel.title }}</span>
      <!-- where the data lives: Google Sheets (opened there, not in IeumOffice) -->
      <a v-if="sheetHref" class="gsheet" data-test="panel-gsheet-link" :href="sheetHref" target="_blank" rel="noopener noreferrer" @click.prevent="openSheet">
        <svg width="12" height="16" viewBox="0 0 14 18" aria-hidden="true"><path d="M9 0H2a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V5z" fill="#0f9d58"/><path d="M9 0v5h5z" fill="#87ceac"/><path d="M3 8h8v6H3zm1 1v1.5h2.5V9zm3.5 0v1.5H10V9zM4 11.5V13h2.5v-1.5zm3.5 0V13H10v-1.5z" fill="#fff"/></svg>
        Google 시트
      </a>
      <button class="more" aria-label="패널 메뉴" @click="menu = !menu"><Icon name="more" :size="18" /></button>
      <Transition name="fade">
        <div v-if="menu" class="menu glass" @mouseleave="menu = false">
          <button v-if="sheetHref" data-test="panel-gsheet-open" @click="openSheet">Google 시트에서 열기</button>
          <button @click="ask">패널에 질문하기</button>
          <button @click="revise">패널 수정하기</button>
          <button class="danger" @click="remove">삭제</button>
        </div>
      </Transition>
    </div>
    <iframe :key="codeKey" ref="frame" sandbox="allow-scripts" :srcdoc="doc" @load="frame?.contentWindow?.postMessage({ __theme: theme }, '*')" :style="{ height: height + 'px' }" title="panel" />
  </div>
</template>

<style scoped>
.panel { border-radius: 24px; padding: 16px; position: relative; }
.panel.lifted { z-index: 30; }
.head { display: flex; align-items: center; gap: 10px; margin: 2px 2px 12px 4px; font-size: 16px; position: relative; }
.ico { width: 28px; height: 28px; border-radius: 9999px; display: grid; place-items: center; background: var(--cell-bg); font-size: 15px; }
.title { flex: 1; }
.title.linkish { min-width: 0; text-align: left; font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.title.linkish:hover { text-decoration: underline; text-underline-offset: 3px; }
.gsheet { flex: none; display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 9999px; background: var(--cell-bg); color: var(--text-secondary); font-size: 12px; text-decoration: none; }
.gsheet svg { flex: none; }
.more { width: 28px; height: 28px; border-radius: 9999px; display: grid; place-items: center; color: var(--text-secondary); opacity: 0; transition: opacity .2s; }
.panel:hover .more { opacity: 1; }
.menu { position: absolute; right: 0; top: 34px; z-index: 5; border-radius: 16px; padding: 6px; display: flex; flex-direction: column; min-width: 160px; box-shadow: var(--shadow-card); --regular-bg: var(--regular-solid-bg); }
.menu button { text-align: left; padding: 10px 12px; border-radius: 10px; font-size: 14px; }
.menu button:hover { background: var(--cell-bg); }
.danger { color: var(--color-error); }
iframe { width: 100%; border: 0; display: block; background: transparent; transition: height .35s var(--spring); }
</style>

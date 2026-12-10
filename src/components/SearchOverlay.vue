<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { useApp } from '../stores/app.js'
import { narrow, wideLayout, visibleBottom } from '../viewport.js'
import { jumpPath, wholePath, placeLabel, placeParts, snippet } from '../searchJump.js'

// 위 검색 (spec chat-search — change search-result-jump). A result opens where its message is — the chat, a project's sub-topic, a process
// case's page — and the view there brings the message up with the find bar (components/ChatColumn.vue · FindBar.vue). A project's message
// opens its sub-topic: a conversation moved in from the chat is found there (server lib/search.js).
const app = useApp()
const router = useRouter()
// (the find bar's words, when it is open: the box opens with them, chosen — typing replaces them)
const qv = ref(app.find?.q || '')
const res = ref([])
const done = ref('')
const failed = ref(false)
const input = ref(null)
const list = ref(null)
let t
let asked = 0
async function ask(v) {
  const words = v.trim()
  const n = ++asked
  if (!words) { res.value = []; done.value = ''; failed.value = false; return }
  try {
    const r = await api(`/search?q=${encodeURIComponent(words)}`)
    if (n !== asked) return
    res.value = Array.isArray(r) ? r : []
    failed.value = false
  } catch {
    if (n !== asked) return
    res.value = []
    failed.value = true
  }
  done.value = words
}
watch(qv, (v) => {
  clearTimeout(t)
  t = setTimeout(() => ask(v), 200)
})
onMounted(() => {
  input.value?.focus()
  if (qv.value) { input.value?.select(); ask(qv.value) }
})

// each result's row: where it is (the chat's conversation by its title when the chat knows it), the part of its text with the words
const titles = computed(() => Object.fromEntries((app.convList || []).map((c) => [c.id, c.title])))
const rows = computed(() => res.value.map((r) => ({
  r,
  place: placeLabel(r, { convTitle: r.kind === 'chat' ? titles.value[app.convOf?.[r.id]] || '' : '' }),
  where: placeParts(r, { convTitle: r.kind === 'chat' ? titles.value[app.convOf?.[r.id]] || '' : '' }),
  day: new Date(r.created_at).toLocaleDateString('ko-KR'),
  snip: snippet(r.text, done.value),
})))

// A phone: the box at the top, the list ending where what is visible ends — the keyboard up makes that shorter without making the window
// shorter (Android Chrome), and the list scrolls inside (2026-12-10 recording: the results lay under the keyboard)
const resMax = ref(null)
function fit() {
  const el = list.value
  if (!el || !narrow.value) { resMax.value = null; return }
  resMax.value = Math.max(96, Math.round(visibleBottom.value - el.getBoundingClientRect().top - 12))
}
watch([visibleBottom, narrow, () => res.value.length], () => nextTick(fit), { immediate: true })
// 「이동」 · 검색 · Enter on the keyboard: the keyboard goes down, the results stay
function enter() { input.value?.blur() }

// A result chosen: the keyboard down first, Home's tab or the thread list off the chat where they lie over it, the place opened, then the
// message named (the view there brings it up and shows the find bar)
async function go(r) {
  input.value?.blur()
  const path = jumpPath(r, { convFilter: app.convFilter, convOf: app.convOf })
  if (!path) return
  app.searchOpen = false
  if (!wideLayout.value) {
    app.dockOpen = false
    if (app.threadList) app.setThreadList(false)
  }
  if (router.currentRoute.value.path !== path) await router.push(path).catch(() => {})
  app.startFind({ ...r, whole: wholePath(r) }, done.value || qv.value)
}
</script>

<template>
  <div class="search" :class="{ narrow }" @click.self="app.searchOpen = false" @keydown.esc="app.searchOpen = false">
    <div class="box glass">
      <Icon name="search" :size="22" />
      <input ref="input" v-model="qv" placeholder="검색" enterkeyhint="search" type="search" aria-label="검색" @keydown.enter.prevent="enter" />
    </div>
    <ul v-if="rows.length" ref="list" class="res glass" :style="resMax ? { maxHeight: `${resMax}px` } : null">
      <li v-for="x in rows" :key="x.r.id" data-testid="search-result" :data-kind="x.r.kind" @click="go(x.r)">
        <!-- (the kind of place in the screen's language; a conversation's, a project's or a case's name as it was written) -->
        <small :title="x.place"><template v-if="x.where.kind">{{ x.where.kind }}</template><template v-if="x.where.kind && x.where.name"> · </template><span v-if="x.where.name" data-no-i18n>{{ x.where.name }}</span> · {{ x.day }}</small>
        <span class="txt" data-no-i18n><template v-if="x.snip.cut">…</template><template v-for="(p, i) in x.snip.parts" :key="i"><mark v-if="p.hit">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template></span>
      </li>
    </ul>
    <p v-else-if="done && done === qv.trim()" class="none glass" role="status" data-testid="search-none">{{ failed ? '검색하지 못했어요. 잠시 후 다시 해 주세요.' : '찾은 메시지가 없어요' }}</p>
  </div>
</template>

<style scoped>
.search { position: absolute; inset: 0; z-index: 40; display: flex; flex-direction: column; align-items: center; padding-top: 22vh;
  -webkit-backdrop-filter: blur(40px) saturate(1.1); backdrop-filter: blur(40px) saturate(1.1); background: rgba(255 255 255 / .06); animation: fade-in .35s both; }
/* a phone: at the top (the keyboard takes the lower half) */
.search.narrow { padding-top: calc(env(safe-area-inset-top, 0px) + 16px); }
.box { width: min(600px, 90vw); height: 48px; border-radius: 9999px; display: flex; align-items: center; gap: 10px; padding: 0 20px; box-shadow: var(--shadow-card); animation: pop-in .4s var(--spring) both; }
.box input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 17px; -webkit-appearance: none; appearance: none; }
.box input::-webkit-search-cancel-button { display: none; }
.res { list-style: none; margin: 14px 0 0; padding: 8px; width: min(600px, 90vw); max-height: 50vh; overflow: auto; overscroll-behavior: contain; border-radius: 24px; animation: blur-in .3s both; }
.res li { padding: 10px 14px; border-radius: 14px; cursor: pointer; display: flex; flex-direction: column; gap: 2px; }
.res li:hover { background: var(--cell-bg); }
.res small { color: var(--text-secondary); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.res .txt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 15px; overflow-wrap: anywhere; }
.res mark { background: rgba(255 196 0 / .45); color: inherit; border-radius: 3px; padding: 0 1px; }
.none { margin: 14px 0 0; padding: 14px 20px; width: min(600px, 90vw); border-radius: 20px; font-size: 14px; color: var(--text-secondary); text-align: center; animation: blur-in .3s both; }
</style>

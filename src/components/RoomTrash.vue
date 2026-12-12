<script setup>
// 프로젝트 · 대화 지우기 — 휴지통 (2026-12-05 사용자: 「프로젝트나 채팅 쓰레드를 삭제할 방법? Hark.com 가서 ui모방」 — spec
// openspec/specs/project-thread-delete, server lib/roomTrash.js). Four pieces over the page, one per store field:
//   - the row's small menu (app.trashMenu): a project's or a conversation's row — its 「…」 button, a right-click, a long press on a phone —
//     「프로젝트로 옮기기」 (a conversation that can move) and 「삭제」 in red (「프로젝트에서 나가기」 instead on a project someone else owns);
//     next to the pointer or the button, a sheet from the bottom on a phone
//   - the confirm sheet (app.trashAsk): what goes where, in words — 「취소」 · 「삭제」 (or 「영구 삭제」 in the trash); a refusal (an answer still
//     being written there, a scheduled task's conversation…) is said on the sheet
//   - the toast after 「삭제」 (app.trashUndo): 「…를 휴지통으로 옮겼어요」 with 「되돌리기」, for a few seconds
//   - the trash (app.trashOpen): what was deleted, newest first, each with 「되돌리기」 and 「영구 삭제」
// The project or the conversation on screen went to the trash (here or on another screen): the page leaves it.
// Only a project's owner deletes it (2026-12-06, PR #220 with #216's members): a project someone else owns that this person is in has no
// 「삭제」 in its menu — 「프로젝트에서 나가기」 instead (app.trashMenu.leave), asked on the same confirm sheet (mode 'leave'), then the people
// sheet's own path (app.removeProjectMember — server DELETE /threads/:id/members/:me).
import { computed, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { confirmText, purgeText, leaveText, leftText, toastText, rowMeta, UNDO_MS } from '../roomTrash.js'

const app = useApp()
const router = useRouter()

// ---------- the row's menu ----------
const menu = computed(() => app.trashMenu)
const menuEl = ref(null)
const phone = computed(() => !!menu.value?.touch)
const menuStyle = computed(() => {
  const m = menu.value
  if (!m || m.touch) return {}
  const W = 220, H = 8 + 48 * (1 + (m.move ? 1 : 0) + (m.rename ? 1 : 0))
  const vw = window.innerWidth, vh = window.innerHeight
  let x = m.at ? m.at.x : (m.rect ? m.rect.right - W : 16)
  let y = m.at ? m.at.y : (m.rect ? m.rect.bottom + 6 : 16)
  x = Math.max(8, Math.min(x, vw - W - 8))
  if (y + H > vh - 8) y = Math.max(8, (m.rect ? m.rect.top - H - 6 : vh - H - 8))
  return { left: `${x}px`, top: `${y}px`, width: `${W}px` }
})
watch(menu, (m) => { if (m) nextTick(() => menuEl.value?.querySelector('button')?.focus()) })
function closeMenu() { app.trashMenu = null }
// a right-click beside the menu puts it away, as a press there does — not a finger's long press there (a phone's own long press, change
// tablet-longpress-menus: the press that opened the menu is never one — components/holdMenu.js cancels its contextmenu)
function onVeilMenu(e) { if (e.pointerType !== 'touch') closeMenu() }
function menuMove() { const f = menu.value?.move; closeMenu(); f?.() }
// 이름 바꾸기 (a project of one's own — ProjectRenameSheet.vue, change multi-select-messages)
function menuRename() { const f = menu.value?.rename; closeMenu(); f?.() }
function menuDelete() { const it = menu.value?.item; closeMenu(); if (it) ask(it, 'delete') }
function menuLeave() { const it = menu.value?.item; closeMenu(); if (it) ask(it, 'leave') }
function menuKey(e) {
  const items = [...(menuEl.value?.querySelectorAll('button') || [])]
  const i = items.indexOf(document.activeElement)
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus() } else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus() }
}

// ---------- the confirm sheet ----------
const askd = computed(() => app.trashAsk)
const TEXT = { purge: purgeText, leave: leaveText, delete: confirmText }
const words = computed(() => (askd.value ? (TEXT[askd.value.mode] || confirmText)(askd.value.item) : null))
const busy = ref(false)
const err = ref('')
const askEl = ref(null)
function ask(item, mode) { err.value = ''; busy.value = false; app.trashAsk = { item, mode } }
watch(askd, (a) => { if (a) nextTick(() => askEl.value?.querySelector('[data-testid="trash-confirm-cancel"]')?.focus()) })
function closeAsk() { if (!busy.value) app.trashAsk = null }
async function confirm() {
  const a = askd.value
  if (!a || busy.value) return
  busy.value = true
  err.value = ''
  try {
    if (a.mode === 'purge') await app.purgeItem(a.item)
    else if (a.mode === 'leave') await leave(a.item)
    else await app.trashItem(a.item)
    app.trashAsk = null
  } catch (e) {
    err.value = e?.message || (a.mode === 'leave' ? '나가지 못했어요. 잠시 후 다시 해 주세요.' : '지우지 못했어요. 잠시 후 다시 해 주세요.')
  } finally { busy.value = false }
}
// leaving a project someone else owns: off this person's list (the store, and the server's 'project.members' gone event on their other
// screens); the project on screen → the projects' first screen, as the people sheet does
async function leave(it) {
  const me = app.me?.user?.id
  if (!me) throw new Error('나가지 못했어요. 잠시 후 다시 해 주세요.')
  await app.removeProjectMember(it.id, me)
  const here = router.currentRoute.value
  if (here.path.startsWith('/projects/') && String(here.params?.id || '') === String(it.id)) router.replace('/projects')
  app.notice = { text: leftText(it), tone: 'ok' }
}

// ---------- the toast ----------
const undo = computed(() => app.trashUndo)
let undoTimer = null
const undoing = ref(false)
watch(() => app.trashUndo?.at, () => {
  clearTimeout(undoTimer)
  if (app.trashUndo) { const mine = app.trashUndo; undoTimer = setTimeout(() => { if (app.trashUndo === mine) app.trashUndo = null }, UNDO_MS) }
})
async function undoNow() {
  const u = app.trashUndo
  if (!u || undoing.value) return
  undoing.value = true
  clearTimeout(undoTimer)
  try {
    await app.restoreItem(u.item)
    app.trashUndo = null
    app.notice = { text: u.item.type === 'project' ? '프로젝트를 되돌렸어요' : '대화를 되돌렸어요', tone: 'ok' }
  } catch (e) {
    app.trashUndo = null
    app.notice = { text: e?.message || '되돌리지 못했어요. 휴지통에서 다시 해 주세요.' }
  } finally { undoing.value = false }
}
onBeforeUnmount(() => clearTimeout(undoTimer))

// ---------- the trash ----------
const loadErr = ref('')
const rowBusy = ref('')
watch(() => app.trashOpen, (open) => {
  if (!open) return
  loadErr.value = ''
  app.loadTrash().catch((e) => { loadErr.value = e?.message || '휴지통을 불러오지 못했어요.' })
})
const items = computed(() => app.trashItems || [])
const keyOf = (it) => `${it.type}:${it.id}`
async function restore(it) {
  if (rowBusy.value) return
  rowBusy.value = keyOf(it)
  try {
    await app.restoreItem(it)
    app.notice = { text: it.type === 'project' ? `「${it.title}」 프로젝트를 되돌렸어요` : `「${it.title}」 대화를 되돌렸어요`, tone: 'ok' }
  } catch (e) { loadErr.value = e?.message || '되돌리지 못했어요.' } finally { rowBusy.value = '' }
}
function closeTrash() { app.trashOpen = false }

// ---------- the page leaves what went to the trash ----------
watch(() => app.trashGone?.at, () => {
  const g = app.trashGone
  if (!g) return
  app.trashGone = null
  if (g.type === 'project') router.replace('/projects')
  else router.replace('/chat')
})
</script>

<template>
  <Teleport to="body">
    <!-- the row's menu -->
    <div v-if="menu" class="mveil" :class="{ phone }" data-testid="row-menu-veil" @click.self="closeMenu" @contextmenu.prevent.self="onVeilMenu">
      <div ref="menuEl" class="menu" :class="{ sheet: phone }" :style="menuStyle" role="menu" :aria-label="`「${menu.item.title || ''}」 메뉴`" data-testid="row-menu"
        :data-type="menu.item.type" @keydown.esc.stop.prevent="closeMenu" @keydown="menuKey">
        <p v-if="phone" class="mt" data-no-i18n>{{ menu.item.title }}</p>
        <button v-if="menu.rename" class="mi press" role="menuitem" data-testid="row-menu-rename" @click="menuRename"><Icon name="edit" :size="17" /><span>이름 바꾸기</span></button>
        <button v-if="menu.move" class="mi press" role="menuitem" data-testid="row-menu-move" @click="menuMove"><Icon name="folder-move" :size="17" /><span>프로젝트로 옮기기</span></button>
        <!-- (someone else's project I am in: only its owner deletes it — I leave it) -->
        <button v-if="menu.leave" class="mi press danger" role="menuitem" data-testid="row-menu-leave" @click="menuLeave"><Icon name="leave" :size="17" /><span>프로젝트에서 나가기</span></button>
        <button v-else class="mi press danger" role="menuitem" data-testid="row-menu-delete" @click="menuDelete"><Icon name="trash" :size="17" /><span>삭제</span></button>
      </div>
    </div>

    <!-- the confirm sheet -->
    <div v-if="askd && words" class="veil ask" data-testid="trash-confirm-veil" @click.self="closeAsk">
      <div ref="askEl" class="card glass" role="alertdialog" aria-modal="true" :aria-label="words.title" data-testid="trash-confirm" :data-mode="askd.mode" :data-type="askd.item.type"
        @keydown.esc.stop.prevent="closeAsk">
        <span class="badge"><Icon :name="askd.mode === 'leave' ? 'leave' : 'trash'" :size="20" /></span>
        <h2>{{ words.title }}</h2>
        <p class="body" data-testid="trash-confirm-body">{{ words.body }}</p>
        <p v-if="err" class="err" role="alert" data-testid="trash-confirm-error">{{ err }}</p>
        <footer>
          <button class="cancel press" :disabled="busy" data-testid="trash-confirm-cancel" @click="closeAsk">취소</button>
          <button class="go press" :disabled="busy" data-testid="trash-confirm-ok" @click="confirm">{{ busy ? (askd.mode === 'leave' ? '나가는 중…' : '지우는 중…') : words.ok }}</button>
        </footer>
      </div>
    </div>

    <!-- the toast with 「되돌리기」 -->
    <Transition name="toast">
      <div v-if="undo" class="toast" role="status" data-testid="trash-undo">
        <Icon name="trash" :size="16" />
        <span class="tt" data-no-i18n>{{ toastText(undo.item) }}</span>
        <button class="un press" :disabled="undoing" data-testid="trash-undo-restore" @click="undoNow"><Icon name="undo" :size="15" /> 되돌리기</button>
        <button class="tx press" aria-label="알림 닫기" data-testid="trash-undo-close" @click="app.trashUndo = null"><Icon name="close" :size="14" /></button>
      </div>
    </Transition>

    <!-- the trash -->
    <div v-if="app.trashOpen" class="veil" data-testid="trash-veil" @click.self="closeTrash">
      <div class="tsheet glass" role="dialog" aria-modal="true" aria-label="휴지통" data-testid="trash-sheet" @keydown.esc.stop.prevent="closeTrash">
        <header>
          <div class="hd"><h2>휴지통</h2><p class="sub">지운 프로젝트와 대화는 영구 삭제하기 전까지 여기 남아요.</p></div>
          <button class="x press" aria-label="휴지통 닫기" data-testid="trash-close" @click="closeTrash"><Icon name="close" :size="17" /></button>
        </header>
        <p v-if="loadErr" class="err" role="alert" data-testid="trash-error">{{ loadErr }}</p>
        <p v-if="app.trashItems === null && !loadErr" class="wait shimmer-text">휴지통을 불러오는 중…</p>
        <div v-else class="list">
          <div v-for="it in items" :key="keyOf(it)" class="row" data-testid="trash-row" :data-type="it.type" :data-id="it.id">
            <span class="ic"><Icon :name="it.type === 'project' ? 'folder' : 'chat'" :size="17" /></span>
            <span class="nm"><b data-no-i18n>{{ it.title }}</b><small data-testid="trash-row-meta">{{ rowMeta(it) }}</small></span>
            <button class="rb press" :disabled="!!rowBusy" data-testid="trash-restore" :aria-label="`「${it.title}」 되돌리기`" @click="restore(it)"><Icon name="undo" :size="15" /><span>되돌리기</span></button>
            <button class="rb press danger" :disabled="!!rowBusy" data-testid="trash-purge" :aria-label="`「${it.title}」 영구 삭제`" @click="ask(it, 'purge')"><Icon name="trash" :size="15" /></button>
          </div>
          <p v-if="!items.length" class="empty" data-testid="trash-empty">휴지통이 비어 있어요.</p>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* the menu: a small card by the pointer or the 「…」; on a phone a sheet from the bottom with the row's name over it (Hark's action sheet) */
.mveil { position: fixed; inset: 0; z-index: 210; }
.mveil.phone { background: rgba(0, 0, 0, .28); display: flex; align-items: flex-end; }
.menu { position: fixed; display: flex; flex-direction: column; gap: 2px; padding: 6px; border-radius: 18px; background: var(--regular-solid-bg, var(--bubble-agent-bg));
  box-shadow: var(--shadow-card, 0 8px 30px rgba(0, 0, 0, .18)); color: var(--text-primary);
  /* (the dark theme's solid background is 96%: what is under it — the composer — is blurred away, not read through) */
  -webkit-backdrop-filter: blur(28px) saturate(1.2); backdrop-filter: blur(28px) saturate(1.2); }
.menu.sheet { position: static; width: 100%; border-radius: 26px 26px 0 0; padding: 14px 12px max(14px, env(safe-area-inset-bottom)); gap: 4px; }
.mt { margin: 2px 10px 8px; font-size: 13px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mi { display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 14px; border-radius: 12px; font-size: 15px; text-align: left; color: var(--text-primary); }
.menu.sheet .mi { height: 54px; font-size: 17px; border-radius: 16px; background: var(--cell-bg, rgba(127, 127, 127, .08)); }
.mi:hover, .mi:focus-visible { background: var(--field-bg); outline: none; }
.danger { color: var(--color-error, #d93a2b); }

/* the confirm sheet: one card in the middle, a big title, two pills (Hark: 「Cancel」 · a red 「Delete」) */
/* (the confirm sheet over the trash: 「영구 삭제」 asks from inside it) */
.veil.ask { z-index: 240; }
.veil { position: fixed; inset: 0; z-index: 220; background: rgba(0, 0, 0, .32); display: grid; place-items: center; padding: 16px; }
.card { width: min(400px, 100%); box-sizing: border-box; border-radius: 28px; padding: 22px 20px 16px; display: flex; flex-direction: column; align-items: flex-start; gap: 10px;
  background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.badge { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: var(--color-error, #d93a2b); background: rgba(217, 58, 43, .12); }
.card h2 { margin: 4px 0 0; font-size: 21px; font-weight: 600; letter-spacing: -0.02em; }
.card .body { margin: 0; font-size: 14.5px; line-height: 1.55; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.err { margin: 0; font-size: 13px; line-height: 1.45; color: var(--color-error, #c62828); overflow-wrap: anywhere; }
.card footer { display: flex; gap: 8px; width: 100%; margin-top: 8px; }
.cancel, .go { flex: 1; height: 46px; border-radius: 23px; font-size: 15px; font-weight: 600; }
.cancel { background: var(--field-bg); color: var(--text-primary); }
.go { background: var(--color-error, #d93a2b); color: #fff; }
.cancel:disabled, .go:disabled { opacity: .55; }

/* the toast: a pill at the bottom, over the composer */
.toast { position: fixed; z-index: 230; left: 50%; bottom: max(96px, calc(env(safe-area-inset-bottom) + 96px)); transform: translateX(-50%); max-width: min(560px, calc(100vw - 24px));
  display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; border-radius: 26px; background: var(--text-primary); color: var(--ink-inverse, #fff); box-shadow: 0 8px 28px rgba(0, 0, 0, .25); }
.tt { flex: 1; min-width: 0; font-size: 14px; line-height: 1.35; word-break: keep-all; overflow-wrap: anywhere;
  /* (two lines at most: a phone's width shows the whole name — 「…」 only past that) */
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.un { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 14px; border-radius: 17px; font-size: 14px; font-weight: 600; color: var(--text-primary); background: var(--ink-inverse, #fff); }
.tx { flex: none; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; color: inherit; opacity: .75; }
.toast-enter-active, .toast-leave-active { transition: opacity .2s, transform .2s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate(-50%, 12px); }

/* the trash */
.tsheet { width: min(520px, 100%); box-sizing: border-box; max-height: min(80vh, 720px); max-height: min(80dvh, 720px); border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 10px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); overflow: hidden; }
header { display: flex; align-items: flex-start; gap: 8px; }
.hd { flex: 1; min-width: 0; }
.hd h2 { margin: 2px 0 0; font-size: 21px; font-weight: 600; letter-spacing: -0.02em; }
.sub { margin: 4px 0 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.45; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.list { flex: 1; min-height: 80px; overflow: auto; display: flex; flex-direction: column; gap: 4px; overscroll-behavior: contain; }
.row { display: flex; align-items: center; gap: 10px; padding: 8px; border-radius: 14px; background: var(--cell-bg, rgba(127, 127, 127, .06)); }
.ic { width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.nm { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.nm b { font-size: 14.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nm small { font-size: 12px; color: var(--text-secondary); }
.rb { flex: none; display: inline-flex; align-items: center; gap: 5px; height: 34px; padding: 0 12px; border-radius: 17px; font-size: 13px; font-weight: 500; background: var(--field-bg); color: var(--text-primary); }
.rb.danger { width: 34px; padding: 0; justify-content: center; color: var(--color-error, #d93a2b); }
.rb:disabled { opacity: .5; }
.empty, .wait { margin: 12px 6px; font-size: 14px; color: var(--text-secondary); }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .card, .tsheet { width: 100%; border-radius: 26px 26px 0 0; padding-bottom: max(16px, env(safe-area-inset-bottom)); }
  .tsheet { max-height: 86dvh; }
}
</style>

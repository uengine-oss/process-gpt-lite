<script setup>
// The composer's 「+」 (2026-12-09 사용자, a phone's project room: 「에이전트 선택 칩이 화면의 높이를 다 잡아먹고 있구나. 지금 입력창 부분의
// 첨부 클립 아이콘을 그냥 + 버튼으로 바꾸고 에이전트 변경, 파일첨부, 패널등록이 나오게 바꾸자」). One button, the box's first — its menu holds what
// three buttons did: 에이전트 변경 (who answers — the list of ComposerAgent.vue, which a chip on a row of its own over a phone's box opened),
// 파일 첨부 with 폴더 붙이기 · 폴더 고르기 under it where a folder fits (the 📎 and its menu), 패널 등록 (채팅's ＋ 새 패널 만들기). What shows
// where: src/composerPlus.js plusItems.
// Where it opens: over the box — a phone: a sheet as wide as the box; a wider screen: a menu from the +'s left edge. Neither covers the +:
// the finger that opened it is on no item, and pressing the + again (×) puts it away.
// The + sits at the box's left and never moves: ↑ 보내기 · ■ · 🎤 come and go on the right as before (the user's rules in Composer.vue).
// Once who answers is not 기본 the + carries a dot (green: a CLI of my PC that is there; orange: one whose PC app is off) and the agent in
// its name — the chip said so before.
// Keyboard: Enter · Space · ↓ open it on its first item, ↑ on its last; ↑ ↓ Home End move, Enter · Space pick, Esc closes (back to the +),
// Tab closes and goes on. Opening it never focuses the box — a phone's keyboard does not come up.
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import FIcon from './folders/FIcon.vue'
import ComposerAgent from './ComposerAgent.vue'
import { chatAgents, agentFor, agentInfo } from '../chatAgent.js'
import { plusMark, agentTitle, plusName } from '../composerPlus.js'
import { narrow } from '../viewport.js'
import { menuKeys } from '../menuKeys.js'

// items: plusItems(…) · agentKey: the chat whose agent 에이전트 변경 picks (null: not here)
const props = defineProps({ retryJob: { type: String, default: '' }, items: { type: Array, required: true }, agentKey: { type: String, default: null } })
// pick: 'files' · 'folder' · 'panel' (the composer does them; 'agent' is the list here)
const emit = defineEmits(['pick'])
const open = ref(false)
const options = ref(false)
const root = ref(null)
const btn = ref(null)
const menu = ref(null)
const agents = ref(null)
const uid = `cp-${Math.random().toString(36).slice(2, 8)}`
const sheet = computed(() => narrow.value)

const agent = computed(() => (props.agentKey ? agentFor(props.agentKey) : 'default'))
const info = computed(() => agentInfo(agent.value) || chatAgents.agents[0] || null)
const mark = computed(() => plusMark(props.agentKey, agent.value, info.value))
const who = computed(() => agentTitle(agent.value, info.value))
const retryName = computed(() => ({ answer: '질문에 답하기', draft: '초안 작성', plan: '계획 수립' })[props.retryJob])
const name = computed(() => retryName.value ? '추가 메뉴 · 이번 답변 방식 · ' + retryName.value : plusName(mark.value, who.value, info.value?.why))
const listOpen = computed(() => !!agents.value?.open)

const outside = (e) => { if (!root.value?.contains(e.target)) close(false) }
async function show(last = false) {
  if (open.value) return
  open.value = true
  document.addEventListener('pointerdown', outside, true)
  await nextTick()
  const its = [...(menu.value?.querySelectorAll('[role="menuitem"]') || [])]
  ;(last ? its.at(-1) : its[0])?.focus({ preventScroll: true })
}
function close(back = true) {
  if (!open.value) return
  options.value = false
  open.value = false
  document.removeEventListener('pointerdown', outside, true)
  if (back) nextTick(() => btn.value?.focus({ preventScroll: true }))
}
onBeforeUnmount(() => close(false))
// the + itself: opens the menu, or puts away what is open (the menu, or the list 에이전트 변경 opened)
function tap() {
  if (listOpen.value) return agents.value.close()
  if (open.value) return close()
  show()
}
function onBtnKey(e) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(e.key === 'ArrowUp') }
}
function onMenuKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
  if (e.key === 'Tab') { close(false); return }
  menuKeys(e)
}
function pick(id) {
  if (id === 'retry') {
    options.value = true
    nextTick(() => menu.value?.querySelector('select')?.focus())
    return
  }
  if (id === 'agent') { close(false); nextTick(() => agents.value?.show()); return }
  // (파일 첨부: the file chooser opens from this same press — the composer clicks its input at once; the + has the focus after it)
  close(id === 'files')
  emit('pick', id)
}
const ICON = { retry: 'panel', files: 'clip', panel: 'panel' }
</script>

<template>
  <!-- (no box of its own for the menus: they hang from the composer's box — Composer.vue .box) -->
  <span ref="root" class="plus">
    <button ref="btn" type="button" class="pbtn press" :class="{ on: open || listOpen }" aria-haspopup="menu" :aria-expanded="String(open)" :aria-controls="open ? `${uid}-menu` : undefined"
      :aria-label="name" :title="name" data-testid="composer-plus" :data-mark="mark || ''" @click="tap" @keydown="onBtnKey">
      <Icon name="plus" :size="22" />
      <i v-if="retryName" class="mark on" aria-hidden="true" />
      <i v-else-if="mark" class="mark" :class="mark" aria-hidden="true" data-testid="composer-plus-mark" />
    </button>
    <Transition name="rise">
      <div v-if="open && options && items.some(it => it.id === 'retry')" :id="`${uid}-menu`" ref="menu" class="pmenu glass" :class="{ sheet }"
        role="dialog" aria-label="단계별 답변" @keydown.esc.stop.prevent="close()" @focusout="e => { if (e.relatedTarget && !root?.contains(e.relatedTarget)) close(false) }">
        <slot name="retry" />
        <button type="button" class="mi press" @click="close()">확인</button>
      </div>
      <div v-else-if="open" :id="`${uid}-menu`" ref="menu" class="pmenu glass" :class="{ sheet }" role="menu" aria-label="추가 메뉴" data-testid="composer-plus-menu"
        :data-sheet="sheet ? 'yes' : 'no'" @keydown="onMenuKey">
        <button v-for="it in items" :key="it.id" type="button" role="menuitem" class="mi press" :class="it.id" :data-testid="`plus-${it.id}`" @click="pick(it.id)">
          <span class="ic">
            <i v-if="it.id === 'agent'" class="who" :class="mark || 'base'" aria-hidden="true" />
            <FIcon v-else-if="it.id === 'folder'" name="folder" :size="18" />
            <Icon v-else :name="ICON[it.id]" :size="18" />
          </span>
          <span class="lb">{{ it.label }}</span>
          <!-- who answers now (기본 · Claude Code · 내 PC …) -->
          <small v-if="it.id === 'agent'" class="now" data-testid="plus-agent-now">{{ who }}</small>
        <small v-if="it.id === 'retry'" class="now">{{ retryName || '기본' }}</small>
        </button>
      </div>
    </Transition>
    <ComposerAgent v-if="agentKey" ref="agents" :chat-key="agentKey" :sheet="sheet" :from="btn" />
  </span>
</template>

<style scoped>
.plus { display: inline-flex; flex: none; }
.pbtn { position: relative; width: 36px; height: 36px; margin: 6px 0 6px 6px; border-radius: 9999px; display: grid; place-items: center; color: var(--text-secondary); }
.pbtn:hover { color: var(--text-primary); }
.pbtn:focus-visible { outline: 2px solid var(--color-info); outline-offset: 1px; }
/* open: the + turns into × — pressing it again puts the menu away */
.pbtn > :deep(svg) { transition: rotate .2s var(--spring); }
.pbtn.on { color: var(--text-primary); background: var(--cell-bg); }
.pbtn.on > :deep(svg) { rotate: 45deg; }
.mark { position: absolute; top: 5px; right: 5px; width: 8px; height: 8px; border-radius: 50%; box-shadow: 0 0 0 2px var(--composer-bg); }
.mark.on { background: var(--color-success); }
.mark.off { background: var(--color-attention); }
/* over the composer's box (Composer.vue .box is its place): a wider screen — from the +'s left edge; a phone — as wide as the box */
.pmenu { position: absolute; left: 0; bottom: calc(100% + 8px); z-index: 30; width: 260px; max-width: calc(100vw - 32px); border-radius: 16px; padding: 6px;
  display: flex; flex-direction: column; gap: 2px; box-shadow: var(--shadow-card); --regular-bg: var(--regular-solid-bg);
  /* (opaque: it lies over the chat — pictures, cards — and a phone's sheet is wide; the glass tint on a solid ground) */
  background: linear-gradient(var(--regular-solid-bg), var(--regular-solid-bg)), var(--surface-secondary); }
.pmenu.sheet { right: 0; width: auto; max-width: none; border-radius: 22px; padding: 8px; }
.mi { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 6px 10px; border-radius: 12px; text-align: left; font-size: 14.5px; color: var(--text-primary); }
.sheet .mi { min-height: 52px; border-radius: 16px; font-size: 15px; }
.mi:hover, .mi:focus { background: var(--cell-bg); outline: none; }
.mi:focus-visible { box-shadow: inset 0 0 0 2px var(--color-info); }
.ic { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; flex: none; background: var(--field-bg, var(--cell-bg)); color: var(--text-secondary); }
.sheet .ic { width: 36px; height: 36px; border-radius: 12px; }
.lb { flex: 1; min-width: 0; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* who answers now: the old chip's dot and its words */
.who { width: 9px; height: 9px; border-radius: 50%; background: var(--text-tertiary); }
.who.on { background: var(--color-success); }
.who.off { background: var(--color-attention); }
.now { flex: none; max-width: 52%; font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rise-enter-active, .rise-leave-active { transition: opacity .18s, translate .22s var(--spring); }
.rise-enter-from, .rise-leave-to { opacity: 0; translate: 0 8px; }
@media (prefers-reduced-motion: reduce) { .rise-enter-active, .rise-leave-active, .pbtn > :deep(svg) { transition: none; } }
</style>

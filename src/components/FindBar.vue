<script setup>
// The find bar over a view opened from a search result (spec chat-search 「찾기 띠」 — change search-result-jump, 2026-12-10 「선택을 하면
// 거기에 필터링이 되서 나와야 하는데」): the words, 「N개 중 k」 (the newest is 1, as the results list), ↑ to an older one, ↓ to a newer one,
// × (or Esc) to put it away. The view (ChatColumn) counts the messages holding the words and brings up the one it points at.
import { onMounted, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import { FIND_COUNT } from '../searchJump.js'

const props = defineProps({ q: { type: String, default: '' }, n: { type: Number, default: 0 }, k: { type: Number, default: 0 }, older: Boolean, newer: Boolean })
const emit = defineEmits(['older', 'newer', 'close'])
// Esc puts it away — last: while another layer is open (the search box, a sheet or dialog, a menu, the files' box, a list laid over the
// chat) Esc is that layer's, and a box being typed in keeps its own Esc (spec chat-search 「찾기 띠」)
const LAYERS = '.search, [role="dialog"], [role="menu"], [aria-modal="true"], [data-test="pile-box"], .content > .over'
function onKey(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const a = document.activeElement
  if (a && (a.isContentEditable || /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName))) return
  if (document.querySelector(LAYERS)) return
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="findbar glass" role="search" data-testid="find-bar">
    <Icon name="search" :size="16" class="ic" />
    <span class="w" data-no-i18n>{{ props.q }}</span>
    <span class="cnt" role="status" aria-live="polite" data-testid="find-count">{{ props.k ? FIND_COUNT(props.n, props.k) : `${props.n}개` }}</span>
    <button class="b press" :disabled="!props.older" aria-label="더 옛 메시지" title="더 옛 메시지" data-testid="find-older" @click="emit('older')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6" /></svg>
    </button>
    <button class="b press" :disabled="!props.newer" aria-label="더 새 메시지" title="더 새 메시지" data-testid="find-newer" @click="emit('newer')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    <button class="b press" aria-label="찾기 닫기" title="찾기 닫기" data-testid="find-close" @click="emit('close')">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  </div>
</template>

<style scoped>
.findbar { position: absolute; z-index: 7; top: 74px; left: 50%; translate: -50% 0; max-width: calc(100% - 32px); height: 40px; padding: 0 4px 0 14px; border-radius: 20px;
  display: flex; align-items: center; gap: 6px; box-shadow: 0 4px 18px rgba(0 0 0 / .12); animation: pop-in .3s var(--spring) both; font-size: 14px; }
.ic { flex: none; color: var(--text-secondary); }
.w { min-width: 0; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: var(--text-primary); }
.cnt { flex: none; color: var(--text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; margin-right: 2px; }
.b { flex: none; width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; color: var(--text-primary); }
.b:hover:not(:disabled) { background: var(--cell-bg); }
.b:disabled { opacity: .3; cursor: default; }
</style>

<style>
/* the words inside the marked messages (CSS Custom Highlight API — ChatColumn paints the ranges; a browser without it marks the messages only) */
::highlight(srj-find) { background-color: rgba(255 196 0 / .5); color: inherit; }
</style>

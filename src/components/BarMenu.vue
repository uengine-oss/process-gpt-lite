<script setup>
// 「더 보기(⋯)」 of a document editor's header (OfficeEditorFrame · CraftEditorFrame — src/useBarFit.js): the header's buttons it had no room
// for, as rows big enough for a finger, under the header at its right. Closed by choosing a row, by a press anywhere else (the document
// too: a veil covers it while the menu is open — a press inside the editor's own frame never reaches this page), by Esc (focus back on ⋯),
// and when focus goes into the editor. ↑ ↓ Home End walk the rows (src/menuKeys.js).
//   items: [{id, label, icon? (Icon name) | glyph? (a letter: 「@」), on? (a switch that is on), run()}]
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Icon from './Icon.vue'
import { menuKeys } from '../menuKeys.js'

const props = defineProps({
  items: { type: Array, default: () => [] },
  // the ⋯ button: a press on it is its own (it closes the menu), focus goes back to it on Esc
  anchor: { type: Object, default: null },
  dark: { type: Boolean, default: false },
  testid: { type: String, default: 'bar-menu' },
})
const emit = defineEmits(['close'])
const panel = ref(null)

function close(refocus = false) {
  emit('close')
  if (refocus) props.anchor?.focus?.()
}
function choose(it) {
  close()
  // (in the press itself: 전체 화면 needs the person's own gesture)
  it.run?.()
}
const away = (e) => {
  if (panel.value?.contains(e.target) || props.anchor?.contains?.(e.target)) return
  close()
}
function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return }
  if (panel.value?.contains(e.target)) menuKeys(e)
}
// focus went into the editor's frame (a press there): the menu is done
const onBlur = () => setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') close() }, 0)
onMounted(() => {
  document.addEventListener('pointerdown', away, true)
  document.addEventListener('keydown', onKey, true)
  window.addEventListener('blur', onBlur)
  nextTick(() => panel.value?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true }))
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', away, true)
  document.removeEventListener('keydown', onKey, true)
  window.removeEventListener('blur', onBlur)
})
</script>

<template>
  <!-- (the press itself closes it: `away`, on the whole page) -->
  <div class="bm-veil" aria-hidden="true" data-testid="bar-menu-veil" @pointerdown.prevent />
  <div ref="panel" class="bm" :class="{ dark }" role="menu" aria-label="더 보기" :data-testid="testid">
    <button v-for="it in items" :key="it.id" type="button" role="menuitem" class="bm-i press" :class="{ on: it.on }" :data-testid="`${testid}-${it.id}`"
      @click="choose(it)">
      <span class="bm-ic" aria-hidden="true"><Icon v-if="it.icon" :name="it.icon" :size="17" /><b v-else>{{ it.glyph }}</b></span>
      <span class="bm-t">{{ it.label }}</span>
      <Icon v-if="it.on" class="bm-on" name="check" :size="16" />
    </button>
  </div>
</template>

<style scoped>
/* over the document, under the header (44px): a press there closes the menu and does nothing else */
.bm-veil { position: absolute; left: 0; right: 0; top: 44px; bottom: 0; z-index: 8; }
.bm { position: absolute; top: 48px; right: 8px; z-index: 9; min-width: 200px; max-width: calc(100% - 16px); max-height: calc(100% - 60px); overflow: auto;
  display: flex; flex-direction: column; gap: 2px; padding: 6px; border-radius: 14px; background: #fff; color: #1d1d1f;
  border: 1px solid rgba(0, 0, 0, .08); box-shadow: 0 10px 32px rgba(0, 0, 0, .22); animation: bm-in .14s ease-out both; }
@keyframes bm-in { from { opacity: 0; transform: translateY(-4px); } }
/* a finger's size: 44px rows */
.bm-i { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px 0 8px; border-radius: 10px; font-size: 14px; text-align: left; white-space: nowrap; color: inherit; }
.bm-i:hover, .bm-i:focus-visible { background: rgba(0, 0, 0, .06); outline: none; }
.bm-i.on { color: #5b47d6; font-weight: 600; }
.bm-ic { width: 28px; height: 28px; flex: none; display: grid; place-items: center; border-radius: 8px; background: rgba(0, 0, 0, .05); }
.bm-ic b { font-size: 15px; font-weight: 600; }
.bm-t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.bm-on { flex: none; }
/* an ArtCraft app's header is dark: so is its menu */
.bm.dark { background: #2f3740; color: #e8eaed; border-color: rgba(255, 255, 255, .1); box-shadow: 0 10px 32px rgba(0, 0, 0, .45); }
.bm.dark .bm-i:hover, .bm.dark .bm-i:focus-visible { background: rgba(255, 255, 255, .08); }
.bm.dark .bm-i.on { color: #c7bcff; }
.bm.dark .bm-ic { background: rgba(255, 255, 255, .08); }
</style>

<script setup>
// A sheet of the project's goals — a dialog in the middle of a computer's screen, a sheet from the bottom on a phone (as the principles' —
// ProjectNote.vue). The focus goes in and comes back to what opened it (or, when that is gone, to the panel's 「전체 보기」 or the pile);
// Tab stays inside; Escape closes the top one only (a confirmation over the sheet closes first).
import { onMounted, onBeforeUnmount, ref, useId } from 'vue'
import Icon from '../Icon.vue'
import '../../styles/goals.css'

const props = defineProps({ title: String, lead: { type: String, default: '' }, w: { type: Number, default: 600 }, test: { type: String, default: 'goals-sheet' }, locked: Boolean, top: Boolean, tall: Boolean })
const emit = defineEmits(['close'])
const el = ref(null)
const titleId = useId()
const was = document.activeElement
const me = {}
const close = () => { if (!props.locked) emit('close') }
function onKey(e) {
  if (open.at(-1) !== me) return
  if (e.key === 'Escape') {
    // (something open inside that closes first by itself — the board's card, a drag, changes not saved: [data-holds-escape], goals/board/ProjectBoard.vue —
    //  is given the key; also when the focus is nowhere in particular, as after a press on plain ground)
    if (e.isComposing || e.target.closest?.('[data-holds-escape]')) return
    const holds = (e.target === document.body || e.target === el.value) && el.value.querySelector('[data-holds-escape]')
    e.preventDefault(); e.stopImmediatePropagation()
    if (!holds || holds.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))) close()
    return
  }
  if (e.key !== 'Tab') return
  const f = [...el.value.querySelectorAll('button, a[href], input, textarea, select, summary')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.offsetParent)
  if (!f.length) { e.preventDefault(); return }
  const now = document.activeElement
  const outside = !el.value.contains(now) || now === el.value
  if (e.shiftKey && (outside || now === f[0])) { e.preventDefault(); f.at(-1).focus() } else if (!e.shiftKey && (outside || now === f.at(-1))) { e.preventDefault(); f[0].focus() }
}
onMounted(() => { open.push(me); window.addEventListener('keydown', onKey, true); el.value.focus({ preventScroll: true }) })
onBeforeUnmount(() => {
  open.splice(open.indexOf(me), 1)
  window.removeEventListener('keydown', onKey, true)
  const seen = (x) => !!x && x !== document.body && x.isConnected && x.offsetParent !== null
  const back = seen(was) ? was : [...document.querySelectorAll('[data-test="goals-open"], [data-test="goals-start"], [data-test="pile"]')].find(seen)
  // (only when the focus was in here: somewhere the person went meanwhile — the composer — keeps it)
  if (!document.activeElement || document.activeElement === document.body || el.value?.contains(document.activeElement)) setTimeout(() => { if (document.activeElement === document.body && seen(back)) back.focus({ preventScroll: true }) }, 0)
})
</script>
<script>
// the sheets on screen, the last one on top
const open = []
</script>

<template>
  <Teleport to="body">
    <div class="gveil pgl-goals" :class="{ top, tall }" :data-test="`${test}-veil`" @click.self="close">
      <div ref="el" class="gsheet" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1" :style="{ '--w': `${w}px` }" :data-test="test">
        <header>
          <div class="hd"><h2 :id="titleId" class="serif">{{ title }}</h2><p v-if="lead || $slots.lead" class="lead"><slot name="lead">{{ lead }}</slot></p></div>
          <button class="x press" aria-label="닫기" :disabled="locked" :data-test="`${test}-close`" @click="close"><Icon name="close" :size="17" /></button>
        </header>
        <div class="gbody scroll"><slot /></div>
        <footer v-if="$slots.foot"><slot name="foot" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.gveil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .32); display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 16px; color: var(--text-primary); }
.gveil.top { z-index: 210; }
.gsheet { width: min(var(--w), 100%); box-sizing: border-box; max-height: min(90vh, 860px); max-height: min(90dvh, 860px); border-radius: 28px; padding: 20px 22px 16px; display: flex; flex-direction: column; gap: 10px;
  background: var(--g-paper); box-shadow: var(--shadow-card); outline: 0; animation: g-in .22s ease-out both; }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.hd { min-width: 0; }
h2 { margin: 0; font-size: 24px; font-weight: 400; line-height: 1.3; overflow-wrap: anywhere; }
.lead { margin: 3px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--g-soft); }
/* (a whole board: as much of the screen as there is) */
.tall .gsheet { max-height: 94vh; max-height: 94dvh; }
.x { flex: none; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); }
.gbody { min-height: 0; overflow: hidden auto; padding: 12px 3px 6px; border-top: 1px solid var(--hairline); overscroll-behavior: contain; }
footer { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 12px; border-top: 1px solid var(--hairline); }
@keyframes g-in { from { opacity: 0; transform: translateY(10px); } }
@media (max-width: 760px) {
  .gveil { place-items: end stretch; padding: 0; }
  .gsheet { width: 100%; border-radius: 26px 26px 0 0; padding: 18px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
  h2 { font-size: 21px; }
}
@media (prefers-reduced-motion: reduce) { .gsheet { animation: none; } }
</style>

// Dragging a checkpoint onto a level — by mouse, pen or finger, one way for all (pointer events; a phone has no HTML drag). It starts from the grip, or
// with a mouse from anywhere on the chip, after a few pixels: a press stays a press. The level under the pointer (data-drop="wire|n") is lit; let go
// above a checkpoint there (data-chk) it goes before it. Near the edge of the box that scrolls, the box scrolls along. Escape gives up.
import { onBeforeUnmount, shallowRef } from 'vue'

const EDGE = 56
export const scrollerOf = (el) => { for (let x = el?.parentElement; x; x = x.parentElement) if (/(auto|scroll)/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 1) return x; return document.scrollingElement }
export function useDragCheck({ root, drop }) {
  const drag = shallowRef(null)   // { id, text, x, y, wire, level, before }
  let from = null, timer = 0, box = null
  function under(x, y) {
    const at = document.elementsFromPoint(x, y)
    const cell = at.map((e) => e.closest?.('[data-drop]')).find((e) => e && root.value?.contains(e))
    if (!cell) return { wire: null, level: null, before: null }
    const [wire, n] = cell.dataset.drop.split('|'), level = Number(n)
    const chips = [...cell.querySelectorAll('[data-chk]')].filter((c) => c.dataset.chk !== from.id)
    const next = chips.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2 })
    return { wire, level, before: next?.dataset.chk || null }
  }
  const put = () => { drag.value = { id: from.id, text: from.text, x: from.x, y: from.y, ...under(from.x, from.y) } }
  function roll() {
    timer = requestAnimationFrame(roll)
    if (!drag.value || !box) return
    const r = box === document.scrollingElement ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect()
    const by = from.y < r.top + EDGE ? from.y - r.top - EDGE : from.y > r.bottom - EDGE ? from.y - r.bottom + EDGE : 0
    if (by) { const was = box.scrollTop; box.scrollTop += Math.max(-14, Math.min(14, by / 3)); if (box.scrollTop !== was) put() }
  }
  function move(e) {
    if (e.pointerId !== from?.pointer) return
    from.x = e.clientX; from.y = e.clientY
    if (!drag.value) {
      if (Math.hypot(from.x - from.x0, from.y - from.y0) < 5) return
      box = scrollerOf(root.value); timer = requestAnimationFrame(roll)
    }
    e.preventDefault()
    put()
  }
  function end(e, off = false) {
    if (!from || (e?.pointerId !== undefined && e.pointerId !== from.pointer)) return
    const d = drag.value
    stop()
    if (!d) return
    // (the click that follows letting go of a mouse is not a press on what lies there)
    const eat = (c) => { c.stopPropagation(); c.preventDefault() }
    if (e?.pointerType === 'mouse') addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 60)
    if (!off && d.wire) drop(d)
  }
  const cancel = (e) => end(e, true)
  const key = (e) => { if (e.key === 'Escape' && drag.value) { e.preventDefault(); e.stopImmediatePropagation(); end(null, true) } }
  function stop() {
    cancelAnimationFrame(timer); from = null; drag.value = null
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true)
  }
  function pick(e, check) {
    if (e.button || from || (e.pointerType !== 'mouse' && !e.target.closest('[data-grip]'))) return
    from = { id: check.id, text: check.text, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true)
  }
  onBeforeUnmount(stop)
  return { drag, pick, giveUp: () => end(null, true) }
}

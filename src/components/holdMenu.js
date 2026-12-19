// A long press (touch) or a right-click (mouse) on a bubble opens the message menu (spec pgpt-pro_message-actions) — an AI answer's
// (공유 · 프로젝트로 시작 …, spec answer-share), a chat file card's (열기 · 공유 · 폴더에 정리, spec messenger-drop-folder), a teammate's
// bubble in the messenger (reactions, spec room-reactions), a tile of the files' pile and a row of their list (the file's menu, spec
// chat-artifacts — FileItemMenu.vue).
// v-hold="(el, at) => …": at is {x, y} for a right-click (and the keyboard's menu key, which browsers send as a contextmenu to what has the
// focus), {touch: true} for a long press, {key: true} for Shift+F10 on the focused thing (a Mac's browser opens no menu for it).
// (also the Word editor's finger selection — src/officeTouchSelect.js: the same hold, the same slop)
export const HOLD_MS = 450
export const SLOP = 10
const TOUCH_MEMORY_MS = 1000
// An Android browser's own long press comes as a contextmenu while the finger is still down, when the phone's 「touch and hold delay」 is up
// (0.3 – 1.5 s by its settings) — before or after the 450 ms above. Whichever comes first opens the menu (change tablet-longpress-menus:
// 2026-12-13 a tablet's list menu opened at 450 ms, the phone's own long press at ~500 ms then landed on the menu's veil — 「삭제」 came and went
// in 0.1 s); once the menu is open, that same press's contextmenu is cancelled before it reaches anything (the menu, its veil, its words) —
// until the finger is up, or this long at most (a press whose element went away meanwhile never tells its end)
const HELD_GUARD_MS = 2000
// a link or a button in the bubble keeps its own behaviour — but one marked data-hold-tap keeps only its tap: held or right-clicked, it
// opens the menu (a chat file card is a button that opens the file — its long press · right-click is the card's menu, Message.vue)
// (an audio or video player too — its seek bar, volume and the browser's own video menu — PR #126 review)
const ownBehaviour = (t) => { if (t.closest?.('audio, video')) return true; const o = t.closest?.('a, button, input, textarea, summary'); return !!o && !o.hasAttribute('data-hold-tap') }
// words already selected in this bubble: the browser's own menu (copy, search…) stays
const selectedIn = (el) => { const s = window.getSelection(); return !!s && !s.isCollapsed && !!s.toString().trim() && el.contains(s.anchorNode) }
// Shift+F10 opened the menu: the browser's own menu for the same keys does not come on top of it. (Windows' Chromium sends its contextmenu
// after the key — to what has the focus then, already inside the menu, outside this element: the next contextmenu of the page within a
// moment is cancelled before it reaches anything, once — a menu key pressed later works again; a Mac sends none and the guard just goes.)
function quiet(ms = TOUCH_MEMORY_MS) {
  let t = null
  const off = () => { clearTimeout(t); document.removeEventListener('contextmenu', stop, true) }
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); off() }
  document.addEventListener('contextmenu', stop, true)
  t = setTimeout(off, ms)
  return off
}

// The listeners go on once; each event reads the binding as it is now (v-hold="can ? open : null" — a bubble that becomes reactable, or stops
// being, after it is drawn), and with no handler nothing is held and nothing is prevented: the browser's own long press · menu stay.
const handler = (el) => (typeof el._holdOpen === 'function' ? el._holdOpen : null)
export const hold = {
  mounted(el, binding) {
    el._holdOpen = binding.value
    let timer = null, x0 = 0, y0 = 0, held = false, touchedAt = 0, unguard = null
    const clear = () => { clearTimeout(timer); timer = null }
    const lifted = () => { const off = unguard; unguard = null; if (off) setTimeout(off, 0) }
    // the press is a long press now (the timer, or the phone's own long press first): the menu opens, and the rest of this press's own long
    // press (a contextmenu still to come) is not a gesture on it
    const fire = () => {
      clear()
      const open = handler(el)
      if (!open) return
      held = true; touchedAt = Date.now(); navigator.vibrate?.(10)
      unguard?.(); unguard = quiet(HELD_GUARD_MS)
      open(el, { touch: true })
    }
    const on = {
      touchstart(e) {
        held = false
        if (!handler(el)) return clear()
        touchedAt = Date.now()
        if (e.touches.length !== 1 || ownBehaviour(e.target)) return clear()
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY
        clear()
        timer = setTimeout(fire, HOLD_MS)
      },
      // scrolling is not a long press
      touchmove(e) { if (timer && Math.hypot(e.touches[0].clientX - x0, e.touches[0].clientY - y0) > SLOP) clear() },
      // the finger coming up is not a tap on what the menu covers
      touchend(e) { clear(); if (held && e.cancelable) e.preventDefault(); lifted() },
      touchcancel() { clear(); lifted() },
      // Shift+F10 only: the menu key itself arrives as a contextmenu (below), as a right-click does
      keydown(e) {
        if (!(e.key === 'F10' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey)) return
        const open = handler(el)
        if (!open || ownBehaviour(e.target)) return
        e.preventDefault()
        quiet()
        open(el, { key: true })
      },
      contextmenu(e) {
        const open = handler(el)
        if (!open) return
        // Android sends this for a long press too (iOS sends none): the phone's own long press before the timer above opens the menu now
        if (e.pointerType === 'touch' || Date.now() - touchedAt < TOUCH_MEMORY_MS) {
          if (ownBehaviour(e.target)) return
          e.preventDefault()
          if (timer) fire()
          return
        }
        if (ownBehaviour(e.target) || selectedIn(el)) return
        e.preventDefault()
        open(el, { x: e.clientX, y: e.clientY })
      },
    }
    el._holdOff = () => { clear(); for (const k in on) el.removeEventListener(k, on[k]) }
    el.addEventListener('touchstart', on.touchstart, { passive: true })
    el.addEventListener('touchmove', on.touchmove, { passive: true })
    el.addEventListener('touchend', on.touchend)
    el.addEventListener('touchcancel', on.touchcancel, { passive: true })
    el.addEventListener('contextmenu', on.contextmenu)
    el.addEventListener('keydown', on.keydown)
  },
  // (a handler taken away mid-press: the press is not held)
  updated(el, binding) { el._holdOpen = binding.value },
  unmounted(el) { el._holdOff?.() },
}

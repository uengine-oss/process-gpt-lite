// A finger selects text in a Word document (2026-12-19 07:32, an Android tablet's Chrome — the user: 「길게 눌러서 내가 선택을 하려고
// 하면 컨텍스트 메뉴하고 이게 뜨면서 … 선택을 할 수가 없어요」 · 「길게 눌렀을 때 컨텍스트 메뉴가 나오게 하든지」). The IeumOffice Word
// editor is a DOM editor (Tiptap · ProseMirror, contenteditable — the browser's own selection, no canvas), and it opens its desktop
// right-click menu on every `contextmenu` in the page. Android Chrome sends one when a finger is held, right after it selected the word
// under the finger: the editor then put the caret where the finger was (that word was not yet its own selection — the menu came up
// with 잘라내기 · 복사 off, over the text), and the focus that came with the selection brought the keyboard up.
// Here, on the editor page (same origin, the frame installs it — src/components/OfficeEditorFrame.vue dressEditor):
//   - hold            → the word under the finger is selected (the browser's own selection: Android keeps its handles), the editor's
//                       menu does not come, the keyboard goes down
//   - hold and drag   → the selection grows to the finger (the page does not scroll meanwhile; near an edge it scrolls)
//   - a selection made with a finger gets a small bar above it: 「복사」 · 「메뉴」 — 「메뉴」 opens the editor's own menu for the
//     selection, beside it (not over it)
//   - hold on the selection, or tap on it → the editor's own menu for it, the same way; a tap on it while the menu is open closes it.
//     Such a tap is this module's alone (its touchend is cancelled: no click, no caret) — Chrome, left to it, keeps the selection and
//     asks for its own menu every other time and puts the caret there the time between
//   - the keyboard comes up for a tap (to write), not for a hold: while a finger is down the text is `virtualkeyboardpolicy="manual"`
//     (the browser does not raise the keyboard when the hold's selection focuses it), and a tap's touchend sets it back before the
//     browser handles the tap — the browser's own tap raises the keyboard as always (no virtualKeyboard.show() that might not)
// The mouse (its right click, its drag), a pen, the keyboard's menu key and the editor's other parts (ribbon, dialogs, its AI panel,
// headers being edited) are left alone. The editor itself is not changed (office-host stays as it is).

// a finger resting HOLD_MS selects (Android's own long press may come first: whichever does); one moving further than MOVE_PX before
// that is scrolling — the app's own long press (its message · file menus) to the millisecond and the pixel
import { HOLD_MS, SLOP as MOVE_PX } from './components/holdMenu.js'
export { HOLD_MS, MOVE_PX }
export const GAP = 8             // between the selection and what is put beside it
export const HANDLE_PX = 30      // below a selection: room for Android's selection handles
export const EDGE_PX = 44        // a dragging finger this close to the top or bottom scrolls the document

// the document's body: the editor's text (the page's other contenteditables — a header being edited, the AI panel — are not it)
export const DOC_ROOT = '.doc-page'
// in the body but not text: pictures, floating boxes, the table's handle, buttons
const NOT_TEXT = '[contenteditable="false"], .doc-protected, button, input, textarea, select'

/**
 * Is this `contextmenu` a finger's (not the mouse's right click, a pen, or the keyboard's menu key)? Its kind says so for a long press;
 * Chrome also sends one for a finger's tap on the selection (its touch editing shows a menu there), as a "mouse" one with no mouse
 * pressed — so what was pressed just before decides: a mouse button or a key → theirs, else a finger on the screen or just lifted.
 */
export function fingerMenu(e, { touching = false, lastTouch = -Infinity, lastMouse = -Infinity, lastKey = -Infinity, now = 0 } = {}) {
  if (e.pointerType === 'touch') return true
  if (e.pointerType === 'pen') return false
  if (now - lastMouse < 700 || now - lastKey < 700) return false
  if (e.sourceCapabilities?.firesTouchEvents) return true
  return touching || now - lastTouch < 700
}

/**
 * Where a box (w × h) goes beside a selection's box `s` ({left, top, right, bottom}) without covering it, inside a view of vw × vh.
 * The sides are tried in `order`; below leaves room for the selection handles. → {left, top, side, fits}
 */
export function besideSelection(s, w, h, vw, vh, { order = ['below', 'above', 'right', 'left'], gap = GAP, handles = HANDLE_PX } = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)))
  const spots = {
    below: { left: clamp(s.left, gap, vw - w - gap), top: s.bottom + handles, ok: (p) => p.top + h <= vh - gap },
    above: { left: clamp(s.left, gap, vw - w - gap), top: s.top - gap - h, ok: (p) => p.top >= gap },
    right: { left: s.right + gap, top: clamp(s.top, gap, vh - h - gap), ok: (p) => p.left + w <= vw - gap && h <= vh - 2 * gap },
    left: { left: s.left - gap - w, top: clamp(s.top, gap, vh - h - gap), ok: (p) => p.left >= gap && h <= vh - 2 * gap },
  }
  for (const side of order) {
    const p = spots[side]
    if (p && p.ok(p)) return { left: Math.round(p.left), top: Math.round(p.top), side, fits: true }
  }
  // nothing fits: the side with the most room, the box as tall as that room (the caller scrolls it — the editor's menu, a long one)
  const below = vh - gap - (s.bottom + handles), above = s.top - 2 * gap
  const side = below >= above ? 'below' : 'above'
  const room = Math.max(0, Math.round(side === 'below' ? below : above))
  return { left: Math.round(clamp(s.left, gap, vw - w - gap)), top: Math.round(side === 'below' ? s.bottom + handles : gap), side, fits: false, room }
}

/** Does the box `a` overlap the box `b` (both {left, top, right, bottom})? */
export const overlaps = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

// ---- the gesture (no DOM here: `dom` does the document's part — domOps below, a fake one in server/test/officeTouchSelect.test.js) ----
export function createTouchSelect({ win, dom, now = () => win.performance.now(), keyboard = win.navigator?.virtualKeyboard || null }) {
  let g = null               // the finger being followed: { id, x0, y0, x, y, mode: 'wait'|'select'|'menu'|'off', hold, on: a selection pressed on }
  let touching = false
  let lastTouch = -Infinity  // when a finger was last lifted
  let lastMouse = -Infinity  // when a mouse button (a pen) was last pressed — its right click is the editor's
  let lastKey = -Infinity    // when a key was last pressed — the menu key's menu is the editor's
  let lastTap = null         // { t } a finger's tap (Chrome may ask for its own menu after it)
  let fingerSel = false      // the selection there is was made with a finger: it has the bar
  let barTimer = 0
  let replaying = false      // the contextmenu this module sends the editor (「메뉴」)

  const inText = (el) => !!dom.rootOf(el) && !el.closest?.(NOT_TEXT)

  function settleBar(ms = 120) {
    win.clearTimeout(barTimer)
    barTimer = win.setTimeout(() => {
      if (g?.mode === 'select' || !fingerSel || dom.menuOpen()) return dom.hideBar()
      if (!dom.hasSelection()) { fingerSel = false; return dom.hideBar() }
      dom.showBar()
    }, ms)
  }
  // the editor's own menu for the selection (a finger's: the keyboard steps aside for it)
  function openMenu() {
    dom.hideBar()
    keyboard?.hide?.()
    replaying = true
    try { dom.openMenu() } finally { replaying = false }
  }
  // the finger rested (our timer or the browser's long press, whichever came first — the browser's buzzes by itself)
  function hold(x, y, { buzz = false } = {}) {
    if (!g || g.mode !== 'wait') return
    win.clearTimeout(g.hold)
    // on the selection there is: the editor's menu for it (the browser may have just selected the word under the finger — put back)
    if (g.on) {
      g.mode = 'menu'
      dom.restore(g.on)
      fingerSel = true
      openMenu()
      return
    }
    g.mode = 'select'
    fingerSel = true
    dom.hideBar()
    keyboard?.hide?.()
    // (Android has selected the word itself before its long press: that one stays — its handles are on it)
    g.word = dom.covers(x, y) ? dom.current() : dom.selectWordAt(x, y)
    if (buzz) try { win.navigator?.vibrate?.(8) } catch { /* no vibration here */ }
  }
  function end(e) {
    if (!g) return
    win.clearTimeout(g.hold)
    const cur = g
    g = null
    dom.stopEdge()
    if (cur.mode === 'select') settleBar(60)
    else if (cur.mode === 'wait' && e?.type === 'touchend') lastTap = { t: now() }
    // a tap (to write) or a scroll: the browser's own keyboard handling again — not for a tap on the selection (it is for the menu)
    if (cur.mode === 'off' || (cur.mode === 'wait' && !cur.on)) dom.keyboardPolicy(cur.target, false)
  }

  function onTouchStart(e) {
    touching = true
    if (e.touches && e.touches.length > 1) { if (g) { g.mode = 'off'; end(null) } return }
    const t = e.changedTouches?.[0]
    if (!t) return
    if (dom.onBar(e.target) || !inText(e.target)) return
    // (no keyboard while the finger is down — a hold's selection focuses the text)
    dom.keyboardPolicy(e.target, true)
    g = { id: t.identifier, target: e.target, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, mode: 'wait', hold: 0,
      on: dom.selectionAt(t.clientX, t.clientY), menu: dom.menuOpen(), word: null }
    g.hold = win.setTimeout(() => hold(g.x0, g.y0, { buzz: true }), HOLD_MS)
  }
  function onTouchMove(e) {
    if (!g) return
    const t = [...(e.changedTouches || [])].find((c) => c.identifier === g.id)
    if (!t) return
    const x = t.clientX, y = t.clientY
    if (g.mode === 'wait') {
      if (Math.hypot(x - g.x0, y - g.y0) > MOVE_PX) { win.clearTimeout(g.hold); g.mode = 'off' }
      return
    }
    if (g.mode !== 'select') return
    // the selection follows the finger, the page holds still
    if (e.cancelable) e.preventDefault()
    e.stopImmediatePropagation()
    g.x = x; g.y = y
    dom.extendTo(g.word, x, y)
    dom.edge(y, () => g && g.mode === 'select' && dom.extendTo(g.word, g.x, g.y))
  }
  function onTouchEnd(e) {
    touching = !!(e.touches && e.touches.length)
    lastTouch = now()
    if (!g) return
    const t = [...(e.changedTouches || [])].find((c) => c.identifier === g.id)
    if (!t) return
    // a tap on the selection: the editor's menu for it, or closed if it was open — the browser does nothing with this tap
    if (g.mode === 'wait' && g.on && e.type === 'touchend' && e.cancelable) {
      e.preventDefault()
      e.stopImmediatePropagation()
      fingerSel = true
      if (g.menu) { dom.closeMenu(); settleBar() } else openMenu()
    }
    end(e)
  }
  function onPointerDown(e) {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      lastMouse = now()
      // a mouse or a pen took over: its selection has no bar
      if (!dom.onBar(e.target)) { fingerSel = false; dom.hideBar() }
    }
  }
  function onContextMenu(e) {
    if (replaying) return
    if (!fingerMenu(e, { touching, lastTouch, lastMouse, lastKey, now: now() })) return
    if (!dom.rootOf(e.target)) return
    // a finger's in the document: not the editor's desktop menu (and not the browser's own)
    e.preventDefault()
    e.stopImmediatePropagation()
    if (g?.mode === 'wait') hold(e.clientX, e.clientY)
    else if (g?.mode === 'menu') dom.restore(g.on)
    // (a tap's — Chrome's own menu for a tap: not the editor's either)
    else if (!g && lastTap && now() - lastTap.t < 700) return
    // (a long press the browser tells only when the finger is lifted)
    else if (!g && !dom.covers(e.clientX, e.clientY)) { fingerSel = true; dom.selectWordAt(e.clientX, e.clientY); settleBar(60) }
  }
  function onSelectionChange() {
    if (g?.mode === 'select') return
    if (!dom.hasSelection()) { if (fingerSel) { fingerSel = false; dom.hideBar() } return }
    // a selection a finger just made some other way (a double tap, Android's handles): the bar too
    if (!fingerSel && now() - lastTouch < 700) fingerSel = true
    if (fingerSel) { dom.hideBar(); settleBar() }
  }
  function onScroll() { if (fingerSel && dom.barShown()) dom.showBar() }
  function onKey(e) { if (e.isTrusted) lastKey = now(); if (fingerSel) dom.hideBar() }
  // a finger held on the selection is not a drag of its text (the browser starts one when the held finger moves: the text would move)
  function onDragStart(e) { if ((touching || g) && dom.rootOf(e.target)) e.preventDefault() }

  return {
    on: [
      ['touchstart', onTouchStart, { capture: true, passive: true }],
      ['touchmove', onTouchMove, { capture: true, passive: false }],
      ['touchend', onTouchEnd, { capture: true, passive: false }],
      ['touchcancel', onTouchEnd, { capture: true, passive: true }],
      ['pointerdown', onPointerDown, { capture: true, passive: true }],
      ['contextmenu', onContextMenu, { capture: true }],
      ['scroll', onScroll, { capture: true, passive: true }],
      ['resize', onScroll, { passive: true }],
      ['keydown', onKey, { capture: true }],
      ['dragstart', onDragStart, { capture: true }],
    ],
    onSelectionChange,
    // the bar's buttons
    copy() { dom.copy(); settleBar(900) },
    menu: openMenu,
    state: () => ({ mode: g?.mode || null, fingerSel, touching }),
  }
}

// ---- the document's part ----
const BAR_CSS = [
  // (under the editor's own popups — its ribbon menus 60, dialogs 100, its menu 200 — over the document's content)
  '.pgpt-tsel-bar { position: fixed; z-index: 55; display: flex; gap: 2px; padding: 4px; border-radius: 12px; background: #1f2329; color: #fff;',
  '  box-shadow: 0 4px 18px rgba(0, 0, 0, .35); font: 500 15px/1 system-ui, -apple-system, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif;',
  '  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }',
  '.pgpt-tsel-bar[hidden] { display: none; }',
  '.pgpt-tsel-bar button { all: unset; box-sizing: border-box; min-width: 64px; height: 44px; padding: 0 14px; border-radius: 9px; text-align: center;',
  '  line-height: 44px; color: inherit; cursor: pointer; white-space: nowrap; }',
  '.pgpt-tsel-bar button[hidden] { display: none; }',
  '.pgpt-tsel-bar button:active, .pgpt-tsel-bar button:focus-visible { background: rgba(255, 255, 255, .18); }',
].join('\n')

// the text position under a point: {node, offset} (a text node — or the nearest the browser gives)
function caretAt(doc, x, y) {
  if (doc.caretRangeFromPoint) {
    const r = doc.caretRangeFromPoint(x, y)
    return r ? { node: r.startContainer, offset: r.startOffset } : null
  }
  const p = doc.caretPositionFromPoint?.(x, y)
  return p ? { node: p.offsetNode, offset: p.offset } : null
}

// the word around a place in a text node: [start, end] offsets (a space, a sign: the word just before it; none: [] )
export function wordIn(text, offset, Segmenter = globalThis.Intl?.Segmenter) {
  const segs = []
  if (Segmenter) {
    for (const s of new Segmenter(undefined, { granularity: 'word' }).segment(text)) segs.push({ a: s.index, b: s.index + s.segment.length, word: s.isWordLike })
  } else {
    for (const m of text.matchAll(/\S+/g)) segs.push({ a: m.index, b: m.index + m[0].length, word: true })
  }
  const hit = segs.find((s) => s.word && offset >= s.a && offset < s.b) || segs.filter((s) => s.word && s.b === offset).pop()
  return hit ? [hit.a, hit.b] : []
}

// the bar's words: the screen's language (the page this module runs in — Lite's English mode translates its own page, not the editor's)
const WORDS = {
  ko: { bar: '고른 글', copy: '복사', copied: '복사했어요', menu: '메뉴' },
  en: { bar: 'Selected text', copy: 'Copy', copied: 'Copied', menu: 'Menu' },
}

export function domOps(win, handle, { lang = globalThis.document?.documentElement?.lang } = {}) {
  const doc = win.document
  const W = WORDS[lang === 'en' ? 'en' : 'ko']
  const sel = () => win.getSelection?.()
  let bar = null
  let edgeRaf = 0
  let placing = null

  const rootOf = (el) => (el?.nodeType === 1 ? el : el?.parentElement)?.closest?.(DOC_ROOT) || null
  const rangeRects = (r) => [...r.getClientRects()].filter((b) => b.width > 0 || b.height > 0)
  const inside = (b, x, y, pad = 2) => x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad
  const live = () => { const s = sel(); return s && s.rangeCount && !s.isCollapsed && rootOf(s.anchorNode) ? s : null }
  const view = () => ({ w: win.innerWidth, h: win.innerHeight })

  // the selection's box in the view: the selected cells (a cell selection hides the browser's) or the text
  function box() {
    const cells = [...doc.querySelectorAll(`${DOC_ROOT} .selectedCell`)].map((c) => c.getBoundingClientRect())
    const s = live()
    const rects = cells.length ? cells : s ? rangeRects(s.getRangeAt(0)) : []
    const { w, h } = view()
    const seen = rects.filter((b) => b.bottom > 0 && b.top < h && b.right > 0 && b.left < w)
    if (!seen.length) return null
    return {
      left: Math.max(0, Math.min(...seen.map((b) => b.left))), right: Math.min(w, Math.max(...seen.map((b) => b.right))),
      top: Math.max(0, Math.min(...seen.map((b) => b.top))), bottom: Math.min(h, Math.max(...seen.map((b) => b.bottom))),
    }
  }
  function focusRoot(root) {
    if (root && doc.activeElement !== root && !root.contains(doc.activeElement)) { try { root.focus({ preventScroll: true }) } catch { /* not focusable */ } }
  }
  function select(a, b) {
    const s = sel()
    if (!s) return
    s.setBaseAndExtent(a.node, a.offset, b.node, b.offset)
  }
  function scrollerOf(el) {
    for (let e = el?.nodeType === 1 ? el : el?.parentElement; e && e !== doc.documentElement; e = e.parentElement) {
      const oy = win.getComputedStyle(e).overflowY
      if ((oy === 'auto' || oy === 'scroll') && e.scrollHeight > e.clientHeight + 1) return e
    }
    return doc.scrollingElement || doc.documentElement
  }

  function makeBar() {
    if (bar?.isConnected) return bar
    if (!doc.getElementById('pgpt-touch-select')) {
      const st = doc.createElement('style')
      st.id = 'pgpt-touch-select'
      st.textContent = BAR_CSS
      doc.head.appendChild(st)
    }
    bar = doc.createElement('div')
    bar.className = 'pgpt-tsel-bar'
    bar.setAttribute('role', 'toolbar')
    bar.setAttribute('aria-label', W.bar)
    bar.dataset.test = 'touch-select-bar'
    bar.hidden = true
    const button = (label, test, fn) => {
      const b = doc.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.dataset.test = test
      // a press on the bar leaves the selection and the focus where they are (no mouse events follow; the click still comes)
      b.addEventListener('pointerdown', (e) => e.preventDefault())
      b.addEventListener('mousedown', (e) => e.preventDefault())
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn() })
      bar.appendChild(b)
      return b
    }
    // (「복사했어요」 is read out by a screen reader)
    button(W.copy, 'touch-select-copy', () => handle.copy()).setAttribute('aria-live', 'polite')
    button(W.menu, 'touch-select-menu', () => handle.menu())
    doc.body.appendChild(bar)
    return bar
  }

  // the editor's menu (its .ctx-menu) beside the selection, once it has placed itself; again if it moves itself back
  function placeMenu() {
    placing?.disconnect?.()
    let frames = 0, tries = 0, last = ''
    const find = () => {
      const m = doc.querySelector('.ctx-menu')
      if (!m) { if (++frames < 30) win.requestAnimationFrame(find); return }
      // (the editor puts it in the view after it is drawn: two frames)
      if (frames++ < 2) { win.requestAnimationFrame(find); return }
      const put = () => {
        const s = box()
        if (!s || !m.isConnected) return
        m.style.maxHeight = ''; m.style.overflowY = ''
        let r = m.getBoundingClientRect()
        const { w, h } = view()
        let spot = besideSelection(s, r.width, r.height, w, h)
        if (!spot.fits && (spot.side === 'below' ? s.top : h - s.bottom) > GAP * 3) {
          // move the document so the selection is at the edge the menu is not — then the menu has the rest of the view
          const sc = scrollerOf(live()?.anchorNode || m)
          const by = spot.side === 'below' ? s.top - GAP : s.bottom - (h - GAP)
          sc.scrollTop += by
          const s2 = box()
          if (s2) spot = besideSelection(s2, r.width, r.height, w, h)
        }
        if (!spot.fits && spot.room) { m.style.maxHeight = `${spot.room}px`; m.style.overflowY = 'auto' }
        m.style.left = `${spot.left}px`
        m.style.top = `${spot.top}px`
        last = `${m.style.left},${m.style.top}`
        m.dataset.pgptPlaced = spot.side
      }
      put()
      // the editor sets its own place again (a new menu state): put it back beside the selection (a few times at most)
      placing = new win.MutationObserver(() => {
        if (!m.isConnected) { placing.disconnect(); handle.menuClosed?.(); return }
        if (`${m.style.left},${m.style.top}` !== last && tries++ < 5) put()
      })
      placing.observe(m, { attributes: true, attributeFilter: ['style'] })
      if (m.parentNode) placing.observe(m.parentNode, { childList: true })
    }
    win.requestAnimationFrame(find)
  }

  return {
    rootOf,
    // the browser raises no keyboard for the document's body (on) — or its own way again (off): only where it has
    // navigator.virtualKeyboard (elsewhere as before), and only what this module set
    keyboardPolicy(el, on) {
      const root = rootOf(el)
      if (!root || !win.navigator?.virtualKeyboard) return
      if (on && root.getAttribute('virtualkeyboardpolicy') !== 'manual') { root.setAttribute('virtualkeyboardpolicy', 'manual'); root.dataset.pgptKeyboard = 'held' }
      else if (!on && root.dataset.pgptKeyboard) { root.removeAttribute('virtualkeyboardpolicy'); delete root.dataset.pgptKeyboard }
    },
    hasSelection: () => !!live(),
    // the selection there is, when (x, y) is on it: a copy to put back
    selectionAt(x, y) {
      const s = live()
      if (!s) return null
      const r = s.getRangeAt(0)
      if (!rangeRects(r).some((b) => inside(b, x, y)) && ![...doc.querySelectorAll(`${DOC_ROOT} .selectedCell`)].some((c) => inside(c.getBoundingClientRect(), x, y))) return null
      return { a: { node: s.anchorNode, offset: s.anchorOffset }, b: { node: s.focusNode, offset: s.focusOffset } }
    },
    covers(x, y) {
      const s = live()
      return !!s && rangeRects(s.getRangeAt(0)).some((b) => inside(b, x, y, 1))
    },
    current() {
      const s = live()
      if (!s) return null
      const r = s.getRangeAt(0)
      return { start: { node: r.startContainer, offset: r.startOffset }, end: { node: r.endContainer, offset: r.endOffset } }
    },
    restore(on) {
      if (!on) return
      const s = sel()
      if (s && (s.anchorNode !== on.a.node || s.anchorOffset !== on.a.offset || s.focusNode !== on.b.node || s.focusOffset !== on.b.offset)) select(on.a, on.b)
    },
    // the word under (x, y), selected → {start, end} (a place with no word: the caret there, a drag grows from it)
    selectWordAt(x, y) {
      const p = caretAt(doc, x, y)
      const root = rootOf(p?.node)
      if (!p || !root) return null
      focusRoot(root)
      let start = p, end = p
      if (p.node.nodeType === 3) {
        const [a, b] = wordIn(p.node.data, p.offset)
        if (b > a) { start = { node: p.node, offset: a }; end = { node: p.node, offset: b } }
      }
      select(start, end)
      return { start, end }
    },
    // the selection from the held word to the finger (the word stays in it, whichever way the finger goes), whole words as Android's
    // own does — to the end of the word under the finger going on, to its start going back
    extendTo(word, x, y) {
      const p = caretAt(doc, x, y)
      if (!word || !p || !rootOf(p.node)) return
      const r = doc.createRange()
      r.setStart(word.start.node, word.start.offset)
      r.setEnd(word.end.node, word.end.offset)
      let where = 0
      try { where = r.comparePoint(p.node, p.offset) } catch { return }
      const snap = (toEnd) => {
        if (p.node.nodeType !== 3) return p
        const [a, b] = wordIn(p.node.data, p.offset)
        return b > a ? { node: p.node, offset: toEnd ? b : a } : p
      }
      if (where > 0) select(word.start, snap(true))
      else if (where < 0) select(word.end, snap(false))
      else select(word.start, word.end)
    },
    // a dragging finger near the top or bottom: the document scrolls (each frame, while it is there) and the selection follows
    edge(y, again) {
      win.cancelAnimationFrame(edgeRaf)
      const { h } = view()
      const d = y < EDGE_PX ? -(EDGE_PX - y) : y > h - EDGE_PX ? y - (h - EDGE_PX) : 0
      if (!d) return
      const sc = scrollerOf(live()?.focusNode)
      const step = () => {
        const before = sc.scrollTop
        sc.scrollTop += Math.sign(d) * Math.min(18, 4 + Math.abs(d) / 2)
        if (sc.scrollTop === before) return
        again()
        edgeRaf = win.requestAnimationFrame(step)
      }
      edgeRaf = win.requestAnimationFrame(step)
    },
    stopEdge() { win.cancelAnimationFrame(edgeRaf) },
    // the editor's menu, or one of its dialogs (글꼴… · 단락… from that menu): no bar over them
    menuOpen: () => !!doc.querySelector('.ctx-menu, .modal-backdrop'),
    // the editor's menu closed the way a press outside it closes it (its own mousedown listener on the window)
    closeMenu() { if (doc.querySelector('.ctx-menu')) doc.body.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true, cancelable: true, view: win, button: 0 })) },
    onBar: (el) => !!bar && !!el && bar.contains(el),
    barShown: () => !!bar && !bar.hidden,
    showBar() {
      const s = box()
      const b = makeBar()
      if (!s) { b.hidden = true; return }
      const root = rootOf(live()?.anchorNode)
      // (a document that cannot be edited: no editor menu for it)
      b.querySelector('[data-test="touch-select-menu"]').hidden = !root?.isContentEditable
      b.querySelector('[data-test="touch-select-copy"]').textContent = W.copy
      b.hidden = false
      const r = b.getBoundingClientRect()
      const { w, h } = view()
      const spot = besideSelection(s, r.width, r.height, w, h, { order: ['above', 'below'] })
      b.style.left = `${spot.left}px`
      b.style.top = `${spot.fits ? spot.top : Math.max(GAP, Math.min(spot.top, h - r.height - GAP))}px`
      b.dataset.side = spot.side
    },
    hideBar() { if (bar) bar.hidden = true },
    copy() {
      const s = live()
      if (!s) return
      focusRoot(rootOf(s.anchorNode))
      // (said only when it was copied — the browser can refuse)
      let ok = false
      try { ok = doc.execCommand('copy') } catch { /* refused */ }
      const c = bar?.querySelector('[data-test="touch-select-copy"]')
      if (c && ok) c.textContent = W.copied
    },
    // the editor's own menu for the selection: its keyboard way (no place — it opens at the selection's end and leaves the selection as
    // it is; a place would move the caret there), then beside the selection
    openMenu() {
      const s = live()
      if (!s) return
      focusRoot(rootOf(s.anchorNode))
      const at = s.focusNode?.nodeType === 1 ? s.focusNode : s.focusNode?.parentElement
      if (!at) return
      at.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, view: win, button: 2, buttons: 0, clientX: 0, clientY: 0 }))
      placeMenu()
    },
  }
}

export function installDocTouchSelect(win, { now, dom } = {}) {
  if (!win?.document || win.__pgptTouchSelect) return win?.__pgptTouchSelect || null
  const handle = {}
  const ops = dom || domOps(win, handle)
  const ts = createTouchSelect({ win, dom: ops, ...(now ? { now } : {}) })
  Object.assign(handle, ts, { menuClosed: () => ts.onSelectionChange() })
  for (const [type, fn, opt] of ts.on) win.addEventListener(type, fn, opt)
  win.document.addEventListener('selectionchange', ts.onSelectionChange)
  handle.dispose = () => {
    for (const [type, fn, opt] of ts.on) win.removeEventListener(type, fn, opt)
    win.document.removeEventListener('selectionchange', ts.onSelectionChange)
    ops.hideBar?.()
    if (win.__pgptTouchSelect === handle) delete win.__pgptTouchSelect
  }
  win.__pgptTouchSelect = handle
  return handle
}

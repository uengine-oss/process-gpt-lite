// A finger selects text in a Word document (2026-12-19 07:32, an Android tablet's Chrome — 「길게 눌러서 내가 선택을 하려고 하면
// 컨텍스트 메뉴하고 이게 뜨면서 … 선택을 할 수가 없어요」). src/officeTouchSelect.js: hold → the word (no editor menu, no keyboard),
// hold and drag → more, the editor's menu from the selection's bar, a hold or a tap on the selection, the keyboard for a tap. No browser: a fake
// window whose capture listeners run first (the editor gets what is left), and a fake document part (`dom`) that records what it was asked.
//   cd server && node --test test/officeTouchSelect.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { createTouchSelect, fingerMenu, besideSelection, overlaps, wordIn, HOLD_MS } from '../../src/officeTouchSelect.js'

class FakeEvent {
  constructor(type, init = {}) { Object.assign(this, { cancelable: true }, init); this.type = type; this.stopped = false; this.defaultPrevented = false }
  stopImmediatePropagation() { this.stopped = true }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true }
}

function setup({ selectedAtStart = null, androidSelects = false } = {}) {
  let clock = 1000
  let timers = []
  let seq = 0
  const calls = []
  const vk = { shown: 0, hidden: 0, show() { this.shown++ }, hide() { this.hidden++ } }
  const text = { isText: true, closest: (q) => (q === '.doc-page' ? {} : null) }
  const outside = { closest: () => null }
  const state = { selection: selectedAtStart, menu: false, bar: false, policy: null }
  const dom = {
    rootOf: (el) => (el === text ? {} : null),
    keyboardPolicy: (el, on) => { calls.push(['policy', el === text, on]); if (el === text) state.policy = on ? 'manual' : null },
    hasSelection: () => !!state.selection,
    selectionAt: () => (state.selection ? { a: state.selection, b: state.selection } : null),
    covers: () => !!state.selection && androidSelects,
    current: () => ({ start: 'android', end: 'android' }),
    restore: (on) => { calls.push(['restore']); state.selection = on.a },
    selectWordAt: (x, y) => { calls.push(['word', x, y]); state.selection = `word@${x},${y}`; return { start: `w${x}`, end: `w${x}` } },
    extendTo: (word, x, y) => { calls.push(['extend', word.start, x, y]); state.selection = `${word.start}→${x},${y}` },
    edge: () => {},
    stopEdge: () => {},
    menuOpen: () => state.menu,
    onBar: (el) => el === 'bar',
    barShown: () => state.bar,
    showBar: () => { calls.push(['bar']); state.bar = true },
    hideBar: () => { state.bar = false },
    copy: () => calls.push(['copy']),
    openMenu: () => { calls.push(['menu']); state.menu = true },
    closeMenu: () => { calls.push(['close']); state.menu = false },
  }
  const win = {
    navigator: { vibrate: () => {} },
    setTimeout(fn, ms) { const id = ++seq; timers.push({ id, at: clock + ms, fn }); return id },
    clearTimeout(id) { timers = timers.filter((t) => t.id !== id) },
  }
  const ts = createTouchSelect({ win, dom, now: () => clock, keyboard: vk })
  const handlers = Object.fromEntries(ts.on.map(([type, fn]) => [type, fn]))
  const editorGot = []
  const fire = (type, init = {}, target = text) => {
    const ev = new FakeEvent(type, { target, ...init })
    handlers[type]?.(ev)
    if (!ev.stopped) editorGot.push(ev)
    return ev
  }
  const touch = (type, x, y, { id = 1, touches = type === 'touchend' || type === 'touchcancel' ? [] : [{ identifier: id }], target = text } = {}) =>
    fire(type, { touches, changedTouches: [{ identifier: id, clientX: x, clientY: y }] }, target)
  const pass = (ms) => {
    clock += ms
    for (;;) {
      const due = timers.filter((t) => t.at <= clock).sort((a, b) => a.at - b.at)[0]
      if (!due) break
      timers = timers.filter((t) => t !== due)
      due.fn()
    }
  }
  const menuEvent = (init) => fire('contextmenu', { clientX: 100, clientY: 200, ...init })
  return { ts, fire, touch, pass, calls, vk, state, editorGot, menuEvent, text, outside, did: (k) => calls.filter((c) => c[0] === k) }
}

test('U-OT-01 hold: the word under the finger, no editor menu, keyboard down — then the bar', () => {
  const t = setup()
  t.touch('touchstart', 100, 200)
  t.pass(HOLD_MS + 10)
  assert.deepEqual(t.did('word'), [['word', 100, 200]])
  assert.equal(t.vk.hidden, 1, 'the keyboard goes down for a hold')
  assert.equal(t.ts.state().mode, 'select')
  // Android's own long press comes now: not the editor's (stopped) and not the browser's (prevented)
  const ev = t.menuEvent({ pointerType: 'touch' })
  assert.equal(ev.stopped, true)
  assert.equal(ev.defaultPrevented, true)
  assert.equal(t.did('word').length, 1, 'the word is selected once')
  assert.equal(t.did('menu').length, 0, 'no editor menu')
  t.touch('touchend', 100, 200)
  t.pass(100)
  assert.equal(t.state.bar, true, 'the bar comes when the finger is lifted')
  assert.equal(t.vk.shown, 0, 'and no keyboard')
  assert.equal(t.editorGot.filter((e) => e.type === 'contextmenu').length, 0)
})

test('U-OT-02 Android\'s long press first (a shorter device setting): it starts the selection, and Android\'s own word stays', () => {
  const t = setup({ androidSelects: true })
  t.touch('touchstart', 100, 200)
  t.pass(300)
  // Android selected the word under the finger, then sent contextmenu
  t.state.selection = 'android'
  const ev = t.menuEvent({ pointerType: 'touch' })
  assert.equal(ev.stopped && ev.defaultPrevented, true)
  assert.equal(t.ts.state().mode, 'select')
  assert.equal(t.did('word').length, 0, 'Android\'s own selection is kept (its handles are on it)')
  t.pass(HOLD_MS)
  assert.equal(t.did('word').length, 0, 'the timer does nothing more')
  // and a drag grows it from Android's word
  t.touch('touchmove', 140, 200)
  assert.deepEqual(t.did('extend').at(-1), ['extend', 'android', 140, 200])
})

test('U-OT-03 hold and drag: the page does not scroll, the selection grows from the held word to the finger', () => {
  const t = setup()
  t.touch('touchstart', 100, 200)
  t.pass(HOLD_MS + 10)
  const moves = [[120, 200], [160, 204], [220, 230]].map(([x, y]) => t.touch('touchmove', x, y))
  assert.ok(moves.every((m) => m.defaultPrevented && m.stopped), 'every move: no scroll, the editor does not see it')
  assert.deepEqual(t.did('extend').map((c) => c.slice(1)), [['w100', 120, 200], ['w100', 160, 204], ['w100', 220, 230]])
  assert.equal(t.state.bar, false, 'no bar while dragging')
  t.touch('touchend', 220, 230)
  t.pass(100)
  assert.equal(t.state.bar, true)
})

test('U-OT-04 a finger that moves before the hold scrolls the page — nothing selected, nothing prevented', () => {
  const t = setup()
  t.touch('touchstart', 100, 200)
  t.pass(100)
  const m = t.touch('touchmove', 100, 160)
  assert.equal(m.defaultPrevented, false)
  assert.equal(m.stopped, false)
  t.pass(HOLD_MS)
  t.touch('touchend', 100, 160)
  assert.equal(t.did('word').length, 0)
  assert.equal(t.state.bar, false)
})

test('U-OT-05 a hold on the selection there is: the editor\'s own menu for it (put back after Android selected the word under the finger)', () => {
  const t = setup({ selectedAtStart: 'sel' })
  t.touch('touchstart', 100, 200)
  t.pass(HOLD_MS + 10)
  assert.equal(t.did('menu').length, 1)
  assert.equal(t.did('word').length, 0, 'no new word')
  // Android's long press selected the word under the finger — put back, and its contextmenu is not the editor's
  t.state.selection = 'android-word'
  const ev = t.menuEvent({ pointerType: 'touch' })
  assert.equal(ev.stopped, true)
  assert.equal(t.state.selection, 'sel')
  assert.equal(t.did('menu').length, 1, 'the menu opened once')
  // (the menu this module opens passes through to the editor: its own contextmenu)
  t.touch('touchend', 100, 200)
  assert.equal(t.vk.shown, 0)
})

test('U-OT-06 the bar: 「메뉴」 opens the editor\'s menu (its contextmenu reaches the editor), 「복사」 copies', () => {
  const t = setup()
  t.touch('touchstart', 100, 200)
  t.pass(HOLD_MS + 10)
  t.touch('touchend', 100, 200)
  t.pass(100)
  t.ts.menu()
  assert.equal(t.did('menu').length, 1)
  assert.equal(t.state.bar, false, 'the bar steps aside for the menu')
  t.ts.copy()
  assert.equal(t.did('copy').length, 1)
})

test('U-OT-07 the keyboard: none while a finger is down (a hold\'s selection focuses the text), the browser\'s own again for a tap or a scroll', () => {
  const t = setup()
  // a tap: manual from touchstart, back to the browser\'s at touchend — before the browser handles the tap (it raises the keyboard)
  t.touch('touchstart', 100, 200)
  assert.equal(t.state.policy, 'manual')
  t.pass(80)
  t.touch('touchend', 100, 200)
  assert.equal(t.state.policy, null)
  assert.equal(t.vk.shown, 0, 'the browser raises it, not this module')
  // a scroll: the same
  t.touch('touchstart', 100, 200)
  t.touch('touchmove', 100, 150)
  t.touch('touchend', 100, 150)
  assert.equal(t.state.policy, null)
  // a hold: manual stays after the finger is lifted (and the keyboard goes down)
  t.touch('touchstart', 100, 200)
  t.pass(HOLD_MS + 10)
  t.touch('touchend', 100, 200)
  assert.equal(t.state.policy, 'manual')
  assert.equal(t.vk.hidden, 1)
  // the next tap in the text: the browser\'s again
  t.state.selection = null
  t.touch('touchstart', 300, 260)
  t.touch('touchend', 300, 260)
  assert.equal(t.state.policy, null)
  // a double tap\'s selection gets the bar (a finger made it)
  t.state.selection = 'dbl'
  t.ts.onSelectionChange()
  t.pass(200)
  assert.equal(t.state.bar, true)
  // a touch outside the document\'s text: nothing changed
  const before = t.did('policy').length
  t.touch('touchstart', 10, 10, { target: t.outside })
  t.touch('touchend', 10, 10, { target: t.outside })
  assert.equal(t.did('policy').length, before)
})

test('U-OT-08 the mouse, the pen and the menu key stay the editor\'s: their contextmenu reaches it, no bar', () => {
  const t = setup()
  for (const init of [{ pointerType: 'mouse' }, { pointerType: 'pen' }, { pointerType: '', clientX: 0, clientY: 0 }]) {
    const ev = t.menuEvent(init)
    assert.equal(ev.stopped, false, JSON.stringify(init))
    assert.equal(ev.defaultPrevented, false)
  }
  assert.equal(t.editorGot.filter((e) => e.type === 'contextmenu').length, 3)
  // a mouse press drops a finger's bar
  t.touch('touchstart', 100, 200)
  t.pass(HOLD_MS + 10)
  t.touch('touchend', 100, 200)
  t.pass(100)
  assert.equal(t.state.bar, true)
  t.fire('pointerdown', { pointerType: 'mouse' })
  assert.equal(t.state.bar, false)
  // a long press outside the document's text (the ribbon): left alone
  const rib = t.menuEvent({ pointerType: 'touch', target: t.outside })
  assert.equal(rib.stopped, false)
})

test('U-OT-09 a second finger (a pinch) ends the hold: nothing selected', () => {
  const t = setup()
  t.touch('touchstart', 100, 200)
  t.pass(100)
  t.fire('touchstart', { touches: [{ identifier: 1 }, { identifier: 2 }], changedTouches: [{ identifier: 2, clientX: 300, clientY: 300 }] })
  t.pass(HOLD_MS)
  assert.equal(t.did('word').length, 0)
  // and a drag of the text started by a held finger is not a drag of the text
  const d = t.fire('dragstart')
  assert.equal(d.defaultPrevented, true)
})

test('U-OT-10 fingerMenu: a finger\'s by its kind; a plain or "mouse" one while a finger is on the screen or just lifted and no mouse or key was pressed', () => {
  assert.equal(fingerMenu({ pointerType: 'touch', clientX: 5, clientY: 5 }), true)
  assert.equal(fingerMenu({ pointerType: 'pen', clientX: 5, clientY: 5 }, { touching: true }), false)
  // the mouse's right click: its button was just pressed
  assert.equal(fingerMenu({ pointerType: 'mouse', clientX: 5, clientY: 5 }, { lastMouse: 990, now: 1000 }), false)
  assert.equal(fingerMenu({ pointerType: 'mouse', clientX: 5, clientY: 5 }, { touching: true, lastMouse: 990, now: 1000 }), false)
  // the menu key: a key was just pressed
  assert.equal(fingerMenu({ pointerType: '', clientX: 0, clientY: 0 }, { lastTouch: 900, lastKey: 995, now: 1000 }), false)
  // Chrome's menu for a finger's tap on the selection: a "mouse" one, no mouse pressed, the finger just lifted
  assert.equal(fingerMenu({ pointerType: 'mouse', clientX: 0, clientY: 0 }, { lastTouch: 990, now: 1000 }), true)
  assert.equal(fingerMenu({ pointerType: 'mouse', clientX: 5, clientY: 5, sourceCapabilities: { firesTouchEvents: true } }), true)
  assert.equal(fingerMenu({ clientX: 5, clientY: 5 }, { touching: true }), true)
  assert.equal(fingerMenu({ clientX: 5, clientY: 5 }, { lastTouch: 1000, now: 1400 }), true)
  assert.equal(fingerMenu({ clientX: 5, clientY: 5 }, { lastTouch: 1000, now: 2000 }), false)
  assert.equal(fingerMenu({ pointerType: 'mouse', clientX: 5, clientY: 5 }), false, 'no finger: the mouse')
})

test('U-OT-13 a tap on the selection is this module\'s alone (no click, no caret): the editor\'s menu for it, no keyboard — the next tap closes it', () => {
  const t = setup({ selectedAtStart: 'sel' })
  t.touch('touchstart', 100, 200)
  t.pass(60)
  const up = t.touch('touchend', 100, 200)
  assert.equal(up.defaultPrevented && up.stopped, true, 'the browser makes no click, the editor no caret')
  assert.equal(t.did('menu').length, 1, 'the editor\'s menu for the selection')
  assert.equal(t.state.selection, 'sel')
  assert.equal(t.state.policy, 'manual', 'no keyboard for it')
  t.pass(HOLD_MS)
  assert.equal(t.did('menu').length, 1, 'the hold timer ended with the tap')
  // the menu is open: the next tap on the selection closes it (and the bar comes back)
  t.touch('touchstart', 100, 200)
  t.touch('touchend', 100, 200)
  assert.equal(t.did('close').length, 1)
  assert.equal(t.did('menu').length, 1)
  t.pass(200)
  assert.equal(t.state.bar, true)
  // and the tap after that opens it again — every time, not every other time
  t.touch('touchstart', 100, 200)
  t.touch('touchend', 100, 200)
  assert.equal(t.did('menu').length, 2)
  // a tap off the selection: the browser\'s (a caret, the keyboard), nothing prevented
  t.state.selection = null
  t.touch('touchstart', 300, 300)
  const off = t.touch('touchend', 300, 300)
  assert.equal(off.defaultPrevented, false)
  assert.equal(t.did('menu').length, 2)
  // Chrome\'s own menu after a tap: not the editor\'s
  const ask = t.menuEvent({ pointerType: 'mouse', clientX: 0, clientY: 0 })
  assert.equal(ask.stopped && ask.defaultPrevented, true)
})

test('U-OT-11 besideSelection: below (past the handles), else above, right, left — inside the view; nothing fits → the roomier side', () => {
  const s = { left: 300, top: 300, right: 500, bottom: 320 }
  const below = besideSelection(s, 240, 200, 955, 720)
  assert.equal(below.side, 'below')
  assert.equal(below.top, 350)
  assert.equal(overlaps({ left: below.left, top: below.top, right: below.left + 240, bottom: below.top + 200 }, s), false)
  assert.equal(besideSelection({ ...s, top: 600, bottom: 620 }, 240, 200, 955, 720).side, 'above')
  // a menu as tall as the tablet's: beside it, to the right
  const tall = besideSelection(s, 240, 650, 955, 720)
  assert.equal(tall.side, 'right')
  assert.equal(tall.left, 508)
  assert.ok(tall.top >= 8 && tall.top + 650 <= 712)
  assert.equal(besideSelection({ left: 700, top: 300, right: 900, bottom: 320 }, 240, 650, 955, 720).side, 'left')
  // a phone: nothing fits — the roomier side, with its room
  const none = besideSelection({ left: 20, top: 300, right: 370, bottom: 330 }, 240, 650, 390, 700)
  assert.equal(none.fits, false)
  assert.equal(none.side, 'below')
  assert.equal(none.room, 700 - 8 - 360)
  // the bar: above, else below
  const bar = besideSelection(s, 138, 48, 955, 720, { order: ['above', 'below'] })
  assert.equal(bar.side, 'above')
  assert.equal(bar.top, 244)
  assert.equal(besideSelection({ ...s, top: 20, bottom: 40 }, 138, 48, 955, 720, { order: ['above', 'below'] }).side, 'below')
})

test('U-OT-12 wordIn: the word around a place (Korean by spaces; a space or a sign: the word just before; none: nothing)', () => {
  const t = '설비 수집 영역은 현장 설비에서'
  assert.deepEqual(wordIn(t, 11), [10, 12])
  assert.deepEqual(wordIn(t, 10), [10, 12])
  assert.deepEqual(wordIn(t, 12), [10, 12], 'just after a word: that word')
  assert.deepEqual(wordIn('현장', 1), [0, 2])
  assert.deepEqual(wordIn('   ', 1), [])
  // without Intl.Segmenter: by spaces
  assert.deepEqual(wordIn(t, 11, null), [10, 12])
})

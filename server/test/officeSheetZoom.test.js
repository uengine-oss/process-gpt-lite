// A spreadsheet on a phone (2026-11-30, the user: 「엑셀을 열었더니 왜 이렇게 크게 나오냐? 이거 Pinch로 줄이고 늘리고 할 수 있게」 ·
// 「내용을 볼 수가 없어」): src/officeSheetZoom.js opens each sheet at a zoom that shows its columns (phone only) and lets two fingers
// zoom it — through the editor's zoom operation marked derived (the editor's journal skips it: 저장 stays off), putting back the zoom
// the editor resets when it reloads its workbook after a save. No browser: a fake window with one grid and a fake Univer API.
//   cd server && node --test test/officeSheetZoom.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { installSheetZoom, fitRatio, pinchRatio, keepUnder, exposeSheetApi, sheetApi, FIT_MIN, FIT_WAIT_MS, ZOOM_MIN, ZOOM_MAX, HEADER } from '../../src/officeSheetZoom.js'

class FakeEvent {
  constructor(type, init = {}) { Object.assign(this, init); this.type = type }
  preventDefault() { this.defaultPrevented = true }
}

// the editor's Univer API as the zoom uses it (a sheet 'S1' of the widths given, at the file's zoom)
function fakeApi({ zoom = 1.3, widths = [48, 96, 560, 112, 96], editing = false } = {}) {
  const calls = []
  const handlers = {}
  const ws = { zoom, id: 'S1', drawn: true }
  Object.assign(ws, {
    getSheetId: () => ws.id, getZoom: () => ws.zoom, getVisibleRange: () => (ws.drawn ? { startRow: 0, endRow: 9, startColumn: 0, endColumn: 2 } : null),
    getLastColumn: () => (ws.empty ? -1 : widths.length - 1), getColumnWidth: (c) => widths[c],
  })
  const wb = { getId: () => 'WB', getActiveSheet: () => ws, isCellEditing: () => editing }
  const api = {
    Event: { SheetZoomChanged: 'SheetZoomChanged' },
    getActiveWorkbook: () => wb,
    syncExecuteCommand(id, params, options) { calls.push({ id, params, options }); ws.zoom = params.zoomRatio; return true },
    fireEvent(ev, p) { for (const f of handlers[ev] || []) f(p) },
    addEvent(ev, f) { (handlers[ev] ||= []).push(f); return { dispose() { handlers[ev] = handlers[ev].filter((x) => x !== f) } } },
  }
  return { api, ws, wb, calls, setEditing: (v) => { editing = v }, editorZoom(z) { ws.zoom = z; api.fireEvent('SheetZoomChanged', { worksheet: ws }) } }
}

function setup({ fit = true, width = 390, ...opts } = {}) {
  const u = fakeApi(opts)
  let ticks = []
  let frames = []
  const listeners = {}
  const grid = { tagName: 'CANVAS', id: 'univer-sheet-main-canvas_x', wheels: [], getBoundingClientRect: () => ({ left: 0, top: 100, right: width, bottom: 750, width, height: 650 }) }
  grid.dispatchEvent = (ev) => { grid.wheels.push(ev) }
  const other = { tagName: 'DIV' }
  const win = {
    innerWidth: width,
    document: { querySelector: (sel) => (sel.includes('univer-sheet-main-canvas') ? grid : null) },
    WheelEvent: class extends FakeEvent {},
    addEventListener(type, fn, o) { assert.equal(o.capture, true); assert.equal(o.passive, false); (listeners[type] ||= []).push(fn) },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((f) => f !== fn) },
    setInterval(fn) { ticks.push(fn); return ticks.length },
    clearInterval() { ticks = [] },
    requestAnimationFrame(fn) { frames.push(fn); return frames.length },
    cancelAnimationFrame() { frames = [] },
  }
  const handle = installSheetZoom(win, { fit, isGrid: (el) => el === grid, api: () => u.api })
  const tick = () => { for (const f of ticks) f() }
  const frame = () => { const run = frames; frames = []; for (const f of run) f(); return run.length }
  // touches: [[x, y], …] (client px); on: where they began
  const touch = (type, pts, on = grid) => {
    const ev = new FakeEvent(type, { touches: pts.map(([clientX, clientY]) => ({ clientX, clientY, target: on })) })
    for (const fn of listeners[type] || []) fn(ev)
    return ev
  }
  return { ...u, win, grid, other, handle, tick, frame, touch, listeners }
}

test('the opening zoom: the columns the sheet uses into the width on screen, never below FIT_MIN, never enlarged', () => {
  assert.equal(fitRatio({ avail: 390, used: 958, current: 1.3 }), FIT_MIN) // a wide desktop sheet: down to the floor
  assert.equal(fitRatio({ avail: 390, used: 600, current: 1.3 }), 0.65)    // fits at 65 %
  assert.equal(fitRatio({ avail: 390, used: 300, current: 1 }), 1)         // already fits: as the file has it (not enlarged to 1.3)
  assert.equal(fitRatio({ avail: 390, used: 300, current: 1.3 }), 1.3)     // fits at the file's own 130 %: kept
  assert.equal(fitRatio({ avail: 390, used: 2000, current: 0.4 }), 0.4)    // the file's zoom is below the floor already: kept
  assert.equal(fitRatio({ avail: 0, used: 958, current: 1.3 }), 1.3)       // nothing measured: unchanged
  assert.equal(fitRatio({ avail: 390, used: 0, current: 0 }), 1)
})

test('two fingers: the zoom follows the distance between them, within ZOOM_MIN–ZOOM_MAX', () => {
  assert.equal(pinchRatio(0.5, 100, 200), 1)
  assert.equal(pinchRatio(1, 200, 100), 0.5)
  assert.equal(pinchRatio(1, 100, 1000), ZOOM_MAX)
  assert.equal(pinchRatio(1, 1000, 10), ZOOM_MIN)
  assert.equal(pinchRatio(0.8, 0, 100), 0.8)
})

test('the point between the fingers stays under them', () => {
  // the same zoom: the sheet moves with the fingers (fingers 30 px right → scroll 30 px left)
  assert.equal(keepUnder(200, 230, 1, 1, HEADER.x), -30)
  // where a sheet point is on screen: header·z + (unit − scroll)·z — zoom from 0.5 to 1.5 about x = 200, with the scroll keepUnder gives
  const z0 = 0.5, z1 = 1.5, m = 200, scroll0 = 120
  const unit = scroll0 + (m - HEADER.x * z0) / z0
  const scroll1 = scroll0 + keepUnder(m, m, z0, z1, HEADER.x) / z1
  assert.ok(Math.abs(HEADER.x * z1 + (unit - scroll1) * z1 - m) < 1e-9)
})

test('a phone opens a wide sheet zoomed out so its columns show — through the derived zoom operation (저장 stays off), once', () => {
  const t = setup()
  t.tick()
  assert.equal(t.calls.length, 1)
  const c = t.calls[0]
  assert.equal(c.id, 'sheet.operation.set-zoom-ratio')
  assert.deepEqual(c.params, { unitId: 'WB', subUnitId: 'S1', zoomRatio: FIT_MIN })
  assert.deepEqual(c.options, { fromFormula: true }, 'the editor journals a zoom command as an edit, not this')
  t.tick(); t.tick()
  assert.equal(t.calls.length, 1, 'fitted once')
  // a sheet not drawn yet waits
  const u = setup()
  u.ws.drawn = false
  u.tick()
  assert.equal(u.calls.length, 0)
  u.ws.drawn = true
  u.tick()
  assert.equal(u.calls.length, 1)
})

test('a sheet that fits, a desktop: the zoom stays as the file has it', () => {
  const narrow = setup({ widths: [60, 80, 80], zoom: 1 })
  narrow.tick()
  assert.equal(narrow.calls.length, 0)
  const desk = setup({ fit: false, width: 1200 })
  desk.tick(); desk.tick()
  assert.equal(desk.calls.length, 0)
  // a frame that becomes a phone's (the frame's compact) fits from then on
  desk.handle.setFit(true)
  desk.win.innerWidth = 390
  desk.grid.getBoundingClientRect = () => ({ left: 0, top: 100, right: 390, bottom: 750, width: 390, height: 650 })
  desk.tick()
  assert.equal(desk.calls.length, 1)
})

test('pinch out: the zoom grows with the fingers, the point between them stays (a wheel scroll), the page does not zoom', () => {
  const t = setup()
  t.tick() // fitted: 0.5
  const start = t.touch('touchstart', [[160, 400], [240, 400]])
  assert.equal(start.defaultPrevented, true)
  const mv = t.touch('touchmove', [[120, 400], [280, 400]]) // twice as far apart
  assert.equal(mv.defaultPrevented, true)
  assert.equal(t.frame(), 1)
  const last = t.calls.at(-1)
  assert.equal(last.params.zoomRatio, 1)
  assert.deepEqual(last.options, { fromFormula: true })
  const w = t.grid.wheels.at(-1)
  // midpoint (200, 300 from the grid's top), zoom 0.5 → 1
  assert.ok(Math.abs(w.deltaX - keepUnder(200, 200, 0.5, 1, HEADER.x)) < 1e-9)
  assert.ok(Math.abs(w.deltaY - keepUnder(300, 300, 0.5, 1, HEADER.y)) < 1e-9)
  // further apart: clamped at ZOOM_MAX
  t.touch('touchmove', [[0, 400], [2000, 400]])
  t.frame()
  assert.equal(t.ws.zoom, ZOOM_MAX)
  // one finger lifted: the pinch ends, the other finger's moves do nothing here
  t.touch('touchend', [[0, 400]])
  const n = t.calls.length
  t.touch('touchmove', [[50, 400]])
  assert.equal(t.frame(), 0)
  assert.equal(t.calls.length, n)
})

test('pinch in: smaller, down to ZOOM_MIN; several moves in one frame are one zoom', () => {
  const t = setup({ zoom: 1, widths: [60, 60] })
  t.tick() // fits: stays 1
  t.touch('touchstart', [[100, 400], [300, 400]])
  t.touch('touchmove', [[140, 400], [260, 400]])
  t.touch('touchmove', [[150, 400], [250, 400]]) // 100 apart: half
  assert.equal(t.frame(), 1)
  assert.equal(t.calls.length, 1)
  assert.equal(t.ws.zoom, 0.5)
  t.touch('touchmove', [[199, 400], [201, 400]])
  t.frame()
  assert.equal(t.ws.zoom, ZOOM_MIN)
})

test('no pinch: a cell being typed in, fingers off the grid, a third finger', () => {
  const t = setup({ fit: false })
  t.setEditing(true)
  t.touch('touchstart', [[100, 400], [300, 400]])
  t.touch('touchmove', [[50, 400], [350, 400]])
  assert.equal(t.frame(), 0)
  t.setEditing(false)
  t.touch('touchstart', [[100, 400], [300, 400]], t.other)
  const mv = t.touch('touchmove', [[50, 400], [350, 400]], t.other)
  assert.equal(t.frame(), 0)
  assert.notEqual(mv.defaultPrevented, true, 'the menus and bars keep their own touch')
  t.touch('touchstart', [[100, 400], [300, 400]])
  t.touch('touchstart', [[100, 400], [300, 400], [200, 600]])
  t.touch('touchmove', [[50, 400], [350, 400], [200, 600]])
  assert.equal(t.frame(), 0)
  assert.equal(t.calls.length, 0)
})

test('the editor reloads its workbook after a save (back at the file\'s zoom): the zoom shown before is put back', () => {
  const t = setup()
  t.tick()
  t.touch('touchstart', [[160, 400], [240, 400]])
  t.touch('touchmove', [[140, 400], [260, 400]]) // 0.5 → 0.75
  t.frame()
  t.touch('touchend', [])
  assert.equal(t.ws.zoom, 0.75)
  t.ws.zoom = 1.3 // the reload
  t.tick()
  assert.equal(t.ws.zoom, 0.75)
  assert.deepEqual(t.handle.shown(), { S1: 0.75 })
})

test('the editor\'s own zoom (its status bar · Ctrl+wheel, a command it keeps in the document) is left as it is', () => {
  const t = setup()
  t.tick()
  t.editorZoom(0.9)
  t.tick()
  assert.equal(t.ws.zoom, 0.9)
  assert.deepEqual(t.handle.shown(), {})
  // and our own zoom's event (the status bar's figure) is not taken for the editor's
  t.touch('touchstart', [[160, 400], [240, 400]])
  t.touch('touchmove', [[140, 400], [260, 400]])
  t.frame()
  assert.deepEqual(t.handle.shown(), { S1: 1.35 })
})

test('installed once per page; dispose takes the listeners away; the API flag', () => {
  const t = setup()
  assert.equal(installSheetZoom(t.win, { fit: false }), t.handle)
  t.handle.dispose()
  assert.equal(Object.values(t.listeners).flat().length, 0)
  assert.equal(t.win.__pgptSheetZoom, undefined)
  const w = {}
  exposeSheetApi(w)
  assert.equal(w.__genofficeDebugHooks, true)
  assert.equal(sheetApi(w), null)
  w.__genofficeDebug = { univerAPI: { ok: 1 } }
  assert.deepEqual(sheetApi(w), { ok: 1 })
  assert.equal(sheetApi(null), null)
})

test('the empty sheet the editor draws first (its cells still on the way): not taken as nothing to fit — fitted once the cells come', () => {
  const t = setup()
  t.ws.empty = true
  t.tick(); t.tick()
  assert.equal(t.calls.length, 0, 'no cells yet: no zoom decided')
  t.ws.empty = false
  t.tick()
  assert.equal(t.calls.length, 1, 'fitted when the cells came')
  assert.equal(t.calls[0].params.zoomRatio, FIT_MIN)
  // a sheet that stays empty: after FIT_WAIT_MS it is left at the file's zoom (and not looked at again)
  const u = setup()
  u.ws.empty = true
  const real = Date.now
  try {
    const t0 = real()
    Date.now = () => t0
    u.tick()
    Date.now = () => t0 + FIT_WAIT_MS + 1
    u.tick(); u.tick()
    assert.equal(u.calls.length, 0)
    u.ws.empty = false
    u.tick()
    assert.equal(u.calls.length, 0, 'decided: left as it was')
  } finally { Date.now = real }
})

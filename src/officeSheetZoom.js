// A spreadsheet on a phone opens at a size that shows its columns, and two fingers zoom it (2026-11-30, the user on a phone:
// 「엑셀을 열었더니 왜 이렇게 크게 나오냐? 이거 Pinch로 줄이고 늘리고 할 수 있게 좀 해주면 좋겠어요」 · 「내용을 볼 수가 없어」).
// Why it was so big (measured with the IeumOffice web build, 390×844): the sheets editor keeps a desktop window's width — its
// <body> has min-width 720px and its status bar's message never wraps — so in a 390px frame it laid itself out ~700px wide and the
// frame showed the left half (the frame's COMPACT_CSS now lets it fit); it opens at the file's own zoom (sheetView zoomScale, 130 %
// in a file made on a wide screen); and a desktop sheet's columns are wide. Then about one and a half columns were on screen. And a
// second finger did nothing: the touch pan (src/officeTouchPan.js) ends its gesture there.
// Here, on the editor page (same origin — the frame installs it, office-host stays as it is):
//   - opening on a phone (fit): each sheet, the first time it is shown, gets the zoom that fits the columns it uses into the width
//     on screen — never below FIT_MIN, never above the file's own zoom (a sheet that already fits stays as the file has it)
//   - two fingers: the sheet zooms with the distance between them (ZOOM_MIN–ZOOM_MAX), the point between the fingers stays under
//     them, and moving both fingers moves the sheet. One finger stays the touch pan's (scroll · tap · double tap · hold-and-drag).
//   - the zoom is the view's, not the document's: it goes through the editor's zoom operation marked as derived state (the
//     editor's journal skips `fromFormula` — apps/sheets App.tsx), so the editor's 저장 stays off and nothing is written to the file;
//     the editor's own zoom (its status bar, Ctrl+wheel) is a command it records, and is left alone. When the editor reloads its
//     workbook after a save (it comes back at the file's zoom), the zoom shown before is put back.
// The editor's Univer API: IeumOffice hands it to its own e2e drivers as window.__genofficeDebug.univerAPI, set when a workbook
// opens while window.__genofficeDebugHooks is true (apps/sheets App.tsx — no other behaviour hangs on that flag). The frame sets
// the flag on the editor page as soon as the page exists (exposeSheetApi), before the workbook arrives over the host's socket.

import { isSheetGrid } from './officeTouchPan.js'

export const FIT_MIN = 0.5   // the opening zoom on a phone never goes below this (11pt text ≈ 7px)
export const ZOOM_MIN = 0.3  // two fingers: from here
export const ZOOM_MAX = 3    // to here
// Univer's row header width and column header height at 100 % (they scale with the zoom)
export const HEADER = { x: 46, y: 20 }
const SET_ZOOM = 'sheet.operation.set-zoom-ratio'
const WATCH_MS = 300         // how often the page is looked at: the API appearing, a sheet shown, a zoom the editor put back
export const FIT_WAIT_MS = 15_000 // how long a sheet with no cells yet is waited for before its opening zoom is left as it is
const STEP = 0.01            // a zoom change smaller than this is not applied

const round2 = (z) => Math.round(z * 100) / 100
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// The opening zoom: the columns the sheet uses (`used`, at 100 %, with the row header) into `avail` px; the file's own zoom when
// they fit at it (never enlarged), else down to FIT_MIN (or the file's zoom when that is lower still).
export function fitRatio({ avail, used, current }) {
  const cur = current > 0 ? current : 1
  if (!(avail > 0) || !(used > 0)) return cur
  const fit = avail / used
  if (fit >= cur) return cur
  return round2(Math.max(Math.min(FIT_MIN, cur), fit))
}

// two fingers that were d0 apart at zoom z0, now d apart → the zoom
export function pinchRatio(z0, d0, d, { min = ZOOM_MIN, max = ZOOM_MAX } = {}) {
  if (!(z0 > 0) || !(d0 > 0) || !(d > 0)) return z0
  return clamp(round2((z0 * d) / d0), min, max)
}

// One axis: the scroll (screen px, as a wheel's delta — the editor scrolls pixel for pixel at any zoom) that puts the sheet's point
// that was under m0 at zoom z0 under m1 at zoom z1. m: from the grid canvas's edge; h: the header at 100 % (the cells start after it).
export function keepUnder(m0, m1, z0, z1, h) {
  return (m0 - h * z0) * (z1 / z0) - (m1 - h * z1)
}

// the editor page's Univer API, handed to drivers (see above)
export function exposeSheetApi(win) {
  try { if (win && win.__genofficeDebugHooks !== true) win.__genofficeDebugHooks = true } catch { /* another origin */ }
}
export function sheetApi(win) {
  try { return win?.__genofficeDebug?.univerAPI || null } catch { return null }
}

export function installSheetZoom(win, { fit = false, isGrid = isSheetGrid, api: getApi = () => sheetApi(win) } = {}) {
  if (!win?.document) return null
  if (win.__pgptSheetZoom) { win.__pgptSheetZoom.setFit(fit); return win.__pgptSheetZoom }
  let fitOn = !!fit
  const shown = new Map() // sheet id → the zoom this opening shows it at (fitted, or two fingers) — put back when the editor resets it
  const fitted = new Set() // sheet ids whose opening zoom was decided (fitted or left as it was)
  const waiting = new Map() // sheet id → when it was first seen with no cells yet
  let ours = false         // the zoom event being fired is ours
  let subscribed = null    // the API the editor's own zoom is watched on
  let off = null
  let p = null             // the pinch: { d0, z0, z, m, next, raf }

  const grid = () => win.document.querySelector('#univer-container canvas[id^="univer-sheet-main-canvas"]') || win.document.querySelector('canvas[id^="univer-sheet-main-canvas"]')
  // the open sheet, once it is drawn (its visible range exists) → { api, wb, ws, id } | null
  function sheetNow() {
    const api = getApi()
    if (!api) return null
    try {
      const wb = api.getActiveWorkbook()
      const ws = wb?.getActiveSheet()
      if (!ws || !ws.getVisibleRange()) return null
      return { api, wb, ws, id: ws.getSheetId() }
    } catch { return null }
  }
  function setZoom(s, z) {
    s.api.syncExecuteCommand(SET_ZOOM, { unitId: s.wb.getId(), subUnitId: s.id, zoomRatio: z }, { fromFormula: true })
    // the editor's zoom figure in its status bar follows its own zoom event (its operation fires none)
    ours = true
    try { s.api.fireEvent(s.api.Event.SheetZoomChanged, { zoom: z, workbook: s.wb, worksheet: s.ws }) } catch { /* an editor without it */ } finally { ours = false }
  }
  // the editor's own zoom (its status bar, Ctrl+wheel — a command it records in the document): that is the sheet's zoom now
  function watchEditorZoom(api) {
    if (subscribed === api) return
    subscribed = api
    try {
      off = api.addEvent(api.Event.SheetZoomChanged, ({ worksheet }) => {
        if (ours) return
        try { shown.delete(worksheet.getSheetId()); fitted.add(worksheet.getSheetId()) } catch { /* gone */ }
      })
    } catch { off = null }
  }
  // the columns the sheet uses, at 100 %, with the row header
  function usedWidth(ws) {
    let last = -1
    try { last = ws.getLastColumn() } catch { /* none */ }
    let w = HEADER.x
    const raw = (() => { try { return ws.getSheet?.() } catch { return null } })()
    for (let c = 0; c <= Math.min(last, 500); c++) {
      try { if (raw?.getColVisible && !raw.getColVisible(c)) continue } catch { /* shown */ }
      w += Number(ws.getColumnWidth(c)) || 0
    }
    return last >= 0 ? w : 0
  }
  function availWidth() {
    const c = grid()?.getBoundingClientRect()
    if (!c) return 0
    return Math.min(c.right, win.innerWidth || c.right) - Math.max(c.left, 0)
  }
  // a sheet shown: its opening zoom (once), or the zoom it was shown at put back (the editor reloaded its workbook — a save)
  function look() {
    const s = sheetNow()
    if (!s) return
    watchEditorZoom(s.api)
    if (p) return
    const now = s.ws.getZoom() || 1
    const want = shown.get(s.id)
    if (want != null) { if (Math.abs(now - want) >= STEP) setZoom(s, want); return }
    if (!fitOn || fitted.has(s.id)) return
    const avail = availWidth()
    if (!(avail > 0)) return
    // (the editor draws an empty sheet first and fetches its cells after: no cells yet is not "nothing to fit" — looked at again for
    // FIT_WAIT_MS, then left as it is)
    const used = usedWidth(s.ws)
    if (!used) {
      if (!waiting.has(s.id)) waiting.set(s.id, Date.now())
      if (Date.now() - waiting.get(s.id) < FIT_WAIT_MS) return
    }
    fitted.add(s.id)
    const z = fitRatio({ avail, used, current: now })
    if (Math.abs(z - now) >= STEP) { setZoom(s, z); shown.set(s.id, z) }
  }
  const timer = win.setInterval(look, WATCH_MS)

  // ---- two fingers (touch events: a finger's pointer events belong to the touch pan, which lets a second finger end its gesture) ----
  const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  function mid(a, b) {
    const c = grid()?.getBoundingClientRect() || { left: 0, top: 0 }
    return { x: (a.clientX + b.clientX) / 2 - c.left, y: (a.clientY + b.clientY) / 2 - c.top, cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2 }
  }
  function stop() {
    if (p?.raf) win.cancelAnimationFrame(p.raf)
    p = null
  }
  function onStart(e) {
    if (e.touches.length > 2) return stop()
    if (e.touches.length !== 2 || p) return
    const [a, b] = [e.touches[0], e.touches[1]]
    if (!isGrid(a.target) && !isGrid(b.target)) return
    const s = sheetNow()
    if (!s) return
    // (a cell being typed in keeps its size: the editor's own Ctrl+wheel zoom waits for it too)
    try { if (s.wb.isCellEditing?.()) return } catch { /* not editing */ }
    const z = s.ws.getZoom() || 1
    p = { d0: dist(a, b) || 1, z0: z, z, m: mid(a, b), next: null, raf: 0 }
    e.preventDefault?.()
  }
  function onMove(e) {
    if (!p) return
    e.preventDefault?.() // never the page's own zoom
    if (e.touches.length < 2) return
    const [a, b] = [e.touches[0], e.touches[1]]
    p.next = { d: dist(a, b), m: mid(a, b) }
    if (!p.raf) p.raf = win.requestAnimationFrame(step)
  }
  function step() {
    if (!p) return
    p.raf = 0
    const n = p.next
    p.next = null
    const s = n && sheetNow()
    if (!s) return
    const want = pinchRatio(p.z0, p.d0, n.d)
    const z1 = Math.abs(want - p.z) >= STEP ? want : p.z
    if (z1 !== p.z) setZoom(s, z1)
    const dx = keepUnder(p.m.x, n.m.x, p.z, z1, HEADER.x)
    const dy = keepUnder(p.m.y, n.m.y, p.z, z1, HEADER.y)
    const g = grid()
    if (g && (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5)) {
      g.dispatchEvent(new win.WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, view: win, deltaX: dx, deltaY: dy, deltaMode: 0, clientX: n.m.cx, clientY: n.m.cy }))
    }
    p.z = z1
    p.m = n.m
    shown.set(s.id, z1)
    fitted.add(s.id)
  }
  function onEnd(e) {
    if (p && e.touches.length < 2) stop()
  }

  const on = [['touchstart', onStart], ['touchmove', onMove], ['touchend', onEnd], ['touchcancel', onEnd]]
  for (const [type, fn] of on) win.addEventListener(type, fn, { capture: true, passive: false })
  const handle = {
    setFit(v) { fitOn = !!v },
    // the zoom each sheet is shown at in this opening (sheet id → ratio)
    shown: () => Object.fromEntries(shown),
    look,
    dispose() {
      stop()
      win.clearInterval(timer)
      try { off?.dispose?.() } catch { /* gone */ }
      for (const [type, fn] of on) win.removeEventListener(type, fn, { capture: true })
      if (win.__pgptSheetZoom === handle) delete win.__pgptSheetZoom
    },
  }
  win.__pgptSheetZoom = handle
  return handle
}

// A finger on a BPMN diagram (components/BpmnView.vue — 2026-12-09 tablet recording: 「여기에 이렇게 드래그를 해도 아래 위로는 스크롤이 되는데 여기
// 안쪽 내용이 왼쪽으로 안가는 문제가 있고, 확대를 해서 봐도 마찬가지 이쪽으로 지금 이동이 안됩니다.」). bpmn-js moves its canvas only with a mouse
// (diagram-js MoveCanvas: mousedown · mousemove); a finger's drag moved the page, never the diagram. What a finger does, with no screen in it
// (server/test/bpmn-touch.test.js) — BpmnView feeds it the touch pointers and does what it answers to the canvas:
//   in the page (the usual view): a sideways drag moves the diagram sideways only; a drag that starts up or down is the page's to scroll (the
//     box says touch-action: pan-y — the browser scrolls and sends pointercancel; a drag judged 'page' here never moves the diagram either);
//     two fingers are the browser's (its own pinch-zoom of the page, as before)
//   roam (전체 화면 · 크게 보기 — the diagram has the screen): a drag moves it every way; two fingers zoom it by how far they spread or close,
//     round the point between them, and move it as that point moves (touch-action: none)
//   a press: a finger that moved less than TAP_PX is still a press — the browser's click picks the step or the lane as before; one that moved
//     more is a drag, and the click that may follow it is not a pick
// down · move · up · cancel take a pointer id and where it is in the diagram's box (px from its top-left); move answers what to do:
//   [{scroll: {dx, dy}}] (canvas.scroll) · [{scroll}, {zoom: {scale, center: {x, y}}}] (canvas.zoom round center); up answers {done, dragged}.
export const TAP_PX = 8
// bpmn-js's own wheel zoom range (diagram-js ZoomScroll RANGE)
export const ZOOM_RANGE = { min: 0.2, max: 4 }

// the box's touch-action: what the browser keeps for itself
export const touchAction = (roam) => (roam ? 'none' : 'pan-y pinch-zoom')
export const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// a finger dx · dy from where it went down: still a press (null), the diagram's drag ('pan') or the page's ('page' — up or down in the page)
export function gestureOf(dx, dy, roam, tap = TAP_PX) {
  if (Math.hypot(dx, dy) < tap) return null
  return roam || Math.abs(dx) > Math.abs(dy) ? 'pan' : 'page'
}
// how far the diagram follows a finger: in the page sideways only
export const panBy = (dx, dy, roam) => ({ dx, dy: roam ? dy : 0 })
// two fingers d0 apart at scale z0 are now d apart: the new scale (within range)
export function pinchScale(z0, d0, d, range = ZOOM_RANGE) {
  if (!(z0 > 0) || !(d0 > 0) || !(d > 0)) return z0
  return Math.min(range.max, Math.max(range.min, (z0 * d) / d0))
}

// roam(): whether the diagram has the screen now (read when the first finger goes down); zoom(): the canvas's scale now (a pinch starts from it)
export function touchPan({ roam = () => false, zoom = () => 1, tap = TAP_PX, range = ZOOM_RANGE } = {}) {
  const pts = new Map() // pointer id → {x, y}
  let mode = 'idle' // press · pan · page · pinch
  let free = false, start = null, last = null, pinch = null, dragged = false
  const pair = () => [...pts.values()].slice(0, 2)
  function startPinch() {
    const [a, b] = pair()
    pinch = { d0: dist(a, b), z0: zoom(), c: mid(a, b) }
    mode = 'pinch'
  }
  function lift(id) {
    if (!pts.delete(id)) return { done: false, dragged }
    if (mode === 'pinch') {
      // one finger left: it goes on moving the diagram from where it is (no jump); three became two: the pinch starts again from here
      if (pts.size === 1) { mode = 'pan'; last = { ...pair()[0] }; pinch = null }
      else if (pts.size >= 2) startPinch()
    }
    if (pts.size) return { done: false, dragged }
    mode = 'idle'
    return { done: true, dragged }
  }
  return {
    get mode() { return mode },
    down(id, x, y) {
      pts.set(id, { x, y })
      if (pts.size === 1) { free = !!roam(); mode = 'press'; start = { x, y }; last = { x, y }; pinch = null; dragged = false; return [] }
      // a second finger: never a press; in the page it is the browser's pinch-zoom
      dragged = true
      if (pts.size === 2) { if (free) startPinch(); else mode = 'page' }
      return []
    },
    move(id, x, y) {
      if (!pts.has(id)) return []
      pts.set(id, { x, y })
      if (mode === 'press') {
        const g = gestureOf(x - start.x, y - start.y, free, tap)
        if (!g) return []
        mode = g
        if (g === 'page') return []
        dragged = true
        last = { x, y }
        // (the whole way from where it went down — the diagram catches up with the finger)
        return [{ scroll: panBy(x - start.x, y - start.y, free) }]
      }
      if (mode === 'pan') {
        const d = panBy(x - last.x, y - last.y, free)
        last = { x, y }
        return d.dx || d.dy ? [{ scroll: d }] : []
      }
      if (mode === 'pinch' && pts.size >= 2) {
        const [a, b] = pair()
        const c = mid(a, b)
        const out = [{ scroll: { dx: c.x - pinch.c.x, dy: c.y - pinch.c.y } }, { zoom: { scale: pinchScale(pinch.z0, pinch.d0, dist(a, b), range), center: c } }]
        pinch.c = c
        return out
      }
      return []
    },
    up: lift,
    // the browser took the gesture (it scrolls the page): the same as lifting the finger
    cancel: lift,
  }
}

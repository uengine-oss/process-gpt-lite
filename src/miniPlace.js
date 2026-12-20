// Where the floating mini player (components/MiniPlayer.vue — change media-mini-player-across-menus) sits: where the person put it, kept on
// the screen and off what must stay clear — the composer's row, the files' pile (「산출물」), the top bar's menu, the messenger's composer.
// Those mark themselves with data-keep-clear; the player measures them (their boxes, a gap around) and this decides, on a phone, a tablet
// and a computer alike: the wanted spot when nothing is in the way, else the nearest spot that is clear (beside or above what was in the
// way, or a corner). A place is remembered as fractions of the room left on the screen, so turning a tablet keeps it in the same corner.
// No DOM here: server/test/miniPlace.test.js.

export const MARGIN = 12
export const GAP = 8

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const hits = (p, size, r) => p.x < r.x + r.w && p.x + size.w > r.x && p.y < r.y + r.h && p.y + size.h > r.y

/** the spot kept on the screen (a margin around) */
export function keepOn(p, size, view, m = MARGIN) {
  return { x: clamp(Math.round(p.x), m, Math.max(m, view.w - size.w - m)), y: clamp(Math.round(p.y), m, Math.max(m, view.h - size.h - m)) }
}

/**
 * want: {x, y} where the person (or the default) put it · size: {w, h} · view: {w, h} · clear: [{x, y, w, h}] boxes to keep clear
 * → {x, y}: want (on the screen) when nothing is in the way, else the clear spot nearest to it; want itself when no spot is clear
 */
export function settleMini({ want, size, view, clear = [], margin = MARGIN, gap = GAP }) {
  const boxes = clear.filter((r) => r && r.w > 0 && r.h > 0)
  const at = keepOn(want, size, view, margin)
  const free = (p) => !boxes.some((r) => hits(p, size, r))
  if (free(at)) return at
  // the spots worth trying: the wanted line, the screen's edges, and just beside each box in the way
  const xs = [at.x, margin, view.w - size.w - margin]
  const ys = [at.y, margin, view.h - size.h - margin]
  for (const r of boxes) {
    xs.push(r.x - size.w - gap, r.x + r.w + gap)
    ys.push(r.y - size.h - gap, r.y + r.h + gap)
  }
  let best = null
  let bestD = Infinity
  for (const x of xs) {
    for (const y of ys) {
      const p = keepOn({ x, y }, size, view, margin)
      if (!free(p)) continue
      const d = (p.x - at.x) ** 2 + (p.y - at.y) ** 2
      if (d < bestD) { best = p; bestD = d }
    }
  }
  return best || at
}

/** where it starts when the person has not moved it: the bottom-left corner (the left column's foot on a tablet · a computer) */
export function defaultWant(size, view, margin = MARGIN) {
  return { x: margin, y: view.h - size.h - margin }
}

/** a spot as fractions of the room left on the screen (0 … 1 each way), and back */
export function toFraction(p, size, view, m = MARGIN) {
  const rw = Math.max(1, view.w - size.w - 2 * m), rh = Math.max(1, view.h - size.h - 2 * m)
  return { fx: clamp((p.x - m) / rw, 0, 1), fy: clamp((p.y - m) / rh, 0, 1) }
}
export function fromFraction(f, size, view, m = MARGIN) {
  if (!f || !Number.isFinite(f.fx) || !Number.isFinite(f.fy)) return null
  const rw = Math.max(0, view.w - size.w - 2 * m), rh = Math.max(0, view.h - size.h - 2 * m)
  return { x: Math.round(m + clamp(f.fx, 0, 1) * rw), y: Math.round(m + clamp(f.fy, 0, 1) * rh) }
}

/** m:ss or h:mm:ss for a player's time (seconds) */
export function clock(s) {
  const t = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

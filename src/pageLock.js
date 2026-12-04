// The page behind a full-screen card does not scroll (LocalRunCard 「전체 화면」). One lock for every card that goes full: the page's own
// overflow is kept when the first one locks and put back when the last one lets go.
let held = 0
let kept = ''
export function lockPage(on) {
  try {
    const h = document.documentElement
    if (on && held++ === 0) { kept = h.style.overflow; h.style.overflow = 'hidden' }
    if (!on && held > 0 && --held === 0) h.style.overflow = kept
  } catch { /* no document */ }
}

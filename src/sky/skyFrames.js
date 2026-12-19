// When the animated sky (sky/SkyCanvas.vue) draws new frames — change doc-panel-scroll-flicker (2026-12-18 데스크톱 녹화 「엄청 껌뻑거리는
// 현상」: a document beside the chat scrolled, and the doc panel with the top bar's glass vanished for single frames, the photo behind
// showing). The sky drawn on every frame is a window-sized blurred layer that changes under every glass panel of the page, so each of their
// blurs is done again every frame — under a photo that hides it, all for nothing. Pure rules (server/test/skyFrames.test.js).

// 'drawing' | 'still' (keeps the picture it has: a document is open over the page) | 'covered' (not drawn, hidden: a photo or a colour has
// come in over the whole window). preview: a sky drawn for a given hour (Home's picker) — always drawing.
export function skyMode({ preview = false, covered = false, still = false } = {}) {
  if (preview) return 'drawing'
  if (covered) return 'covered'
  if (still) return 'still'
  return 'drawing'
}

// The backdrop's top layer (sky/PhotoBackdrop.vue — {shown, loaded}, the last shown one) covers the window once it has loaded (a photo; a
// colour has nothing to load) — and only after its fade-in (fadeMs); it stops covering the moment it is not shown (going back to the sky:
// the sky has to be there, drawing, while the photo fades out).
//   set(on): stores/sky.js setCovered · timers: {setTimeout, clearTimeout} (tests)
export function coverWatch({ fadeMs, set, timers = globalThis }) {
  let t = null
  let on = false
  return {
    update(covering) {
      timers.clearTimeout(t)
      t = null
      if (!covering) { if (on) { on = false; set(false) } return }
      if (on) return
      const go = () => { t = null; on = true; set(true) }
      if (fadeMs > 0) t = timers.setTimeout(go, fadeMs)
      else go()
    },
    stop() {
      timers.clearTimeout(t)
      t = null
      if (on) { on = false; set(false) }
    },
  }
}

// the layer a list of backdrop layers shows on top: the last shown one (null: the sky)
export const topLayer = (layers) => [...(layers || [])].reverse().find((l) => l?.shown) || null
// it covers the window: shown and loaded (a photo whose picture came, or a colour)
export const covers = (layer) => !!layer?.shown && !!layer?.loaded

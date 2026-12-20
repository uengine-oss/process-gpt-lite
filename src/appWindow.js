// The installed web app's window (Chrome · Edge 「앱 설치」 on a computer — public/manifest.webmanifest) looks like the desktop app's
// (desktop/, Electron): the page's background runs up to the window's top edge, with no band of another colour above it (2026-12-05
// 「전체 배경으로 깔렸던 원래대로」 — the dark navy strip was Chrome's title bar in the manifest's theme_color).
//   - Window Controls Overlay (manifest display_override "window-controls-overlay"): once the person hides Chrome's title bar (the ˄ in it;
//     Chrome remembers it for the app) the page has the whole window and Chrome's own buttons — macOS traffic lights on the left, the
//     app menu ⋮ · extensions on the right, Windows' caption buttons — sit over its top. watchWindowControls marks the page
//     (<html class="pgl-wco">) with the room they take (--pgl-tb-left · --pgl-tb-right · --pgl-tb-h, from navigator.windowControlsOverlay)
//     and src/styles/desktop.css does what it does for the desktop app: the top bar steps around them and its empty parts move the window.
//     The desktop app marks itself (html.pgl-desktop, its preload — Electron's own overlay on Windows reports one too) and is left alone.
//   - theme-color: the colour Chrome paints its title bar in when it is shown, and the patches under its buttons when it is not — the
//     colour at the top of the page (topColor): the chosen solid colour as drawn, the photo under its scrim, or the sky's top as the sky
//     canvas draws it (stores/sky.js top, sampled by sky/SkyCanvas.vue). The same colour tints a phone's status bar and Safari's tab bar.
// Pure rules first (server/test/appWindow.test.js), then the wiring (main.js).
import { normHex, rgbOf, hexOf, over, shownColor, VEIL } from './sky/solid.js'
import { artTop } from './sky/illustrations.js'

// before the sky is drawn (and where it cannot be: no WebGL): the top of the sky by theme — the desktop app's SKY_TOP (desktop/src/main.js)
export const SKY_TOP = { dark: '#0a0f24', light: '#4670ad' }
// the photo's scrim at its top edge (sky/PhotoBackdrop.vue .scrim 0%): the theme's base over the photo
export const SCRIM_TOP = { dark: { rgb: VEIL.dark, a: 0.58 }, light: { rgb: VEIL.light, a: 0.5 } }
// a free title area (between the buttons) narrower than this cannot hold the phone layout's top bar — its two round buttons and enough of
// the pill between them for two tabs (12 + 48 + 8 + 164 + 8 + 48 + 12): the page then starts below the buttons (stack)
export const MIN_ROW = 300

// navigator.windowControlsOverlay.getTitlebarAreaRect() (the free part of the title area, between the buttons) and the window's width
// → {left, right, height, stack} in whole CSS px, or null when there is no overlay (hidden title bar off, full screen, not installed)
export function overlayInsets(rect, width) {
  const x = Number(rect?.x), w = Number(rect?.width), h = Number(rect?.height), W = Number(width)
  if (![x, w, h, W].every(Number.isFinite) || h <= 0 || W <= 0) return null
  const left = Math.max(0, Math.round(x))
  const right = Math.max(0, Math.round(W - x - Math.max(0, w)))
  return { left, right, height: Math.round(h), stack: Math.max(0, w) < MIN_ROW }
}

// The wide layout's top bar beside the buttons (desktop.css steps it around them): Home's round button after the left ones, the pill where
// the page puts it (the chat's middle — its place does not depend on the steps), the right group (메시지 · 검색 · me) before the right ones.
// row: {seg: [left, right] of the pill, home: its button's width, group: the right group's width} as laid out (CSS px), or null (no top
// bar, or the phone layout, where the pill fits itself between the buttons and MIN_ROW decides) → whether nothing overlaps (8px apart)
export function rowFits(row, ins, width) {
  if (!row || !ins) return true
  const start = Math.max(16, ins.left + 12) + row.home + 8
  const end = width - Math.max(16, ins.right + 12) - row.group - 8
  return row.seg[0] >= start && row.seg[1] <= end
}

// the colour at the top of the page, '#rrggbb'
//   solid: the chosen colour ('#rrggbb' — drawn as the theme draws it: sky/solid.js shownColor)
//   photo: the photo shown ({color: its average colour, if it has one}) — under the theme's scrim
//   sky:   the sky's top as drawn ('#rrggbb', sampled), else SKY_TOP
//   theme: 'light' | 'dark'
export function topColor({ solid = null, photo = null, sky = null, theme = 'dark' } = {}) {
  const t = theme === 'light' ? 'light' : 'dark'
  if (photo) {
    const c = normHex(photo.color)
    if (c) return hexOf(over(rgbOf(c), SCRIM_TOP[t].rgb, SCRIM_TOP[t].a))
  } else if (normHex(solid)) {
    return shownColor(solid, t).color
  }
  return normHex(sky) || SKY_TOP[t]
}

// what the page shows at its top now (App.vue: the chosen photo · colour · illustration only on a signed-in page — the sign-in pages show
// the sky). An illustration is a picture under the photo scrim: the top of the theme's picture counts as a photo's colour.
//   me: GET /api/me (null: signed out) · route: the router's current route · bg: stores/background.js · sky: stores/sky.js
export function windowColorOf({ me = null, route = null, bg = null, sky = null } = {}) {
  const mine = !!me && !!route?.matched?.length && !route?.meta?.public
  const theme = sky?.isDay ? 'light' : 'dark'
  const art = mine && bg?.art ? { color: artTop(bg.art, theme) } : null
  return topColor({ photo: mine ? bg?.photo || art : null, solid: mine ? bg?.color || null : null, sky: sky?.top || null, theme })
}

// a colour another one is close enough to: no new theme-color for the sky's slow drift (each channel within `by`)
export const near = (a, b, by = 3) => {
  const x = normHex(a), y = normHex(b)
  if (!x || !y) return x === y
  const p = rgbOf(x), q = rgbOf(y)
  return p.every((v, i) => Math.abs(v - q[i]) <= by)
}

// the average of RGBA pixels (gl.readPixels) inside columns [from, to) of a band `width` pixels wide → '#rrggbb' (null: none)
export function averageColumns(pixels, width, ranges) {
  const sum = [0, 0, 0]
  let n = 0
  const rows = Math.floor(pixels.length / 4 / width)
  for (let y = 0; y < rows; y++) {
    for (const [from, to] of ranges) {
      for (let x = Math.max(0, from); x < Math.min(width, to); x++) {
        const i = (y * width + x) * 4
        sum[0] += pixels[i]; sum[1] += pixels[i + 1]; sum[2] += pixels[i + 2]
        n++
      }
    }
  }
  return n ? hexOf(sum.map((v) => v / n)) : null
}

// ---------- the wiring (a browser page) ----------

const PROPS = ['--pgl-tb-left', '--pgl-tb-right', '--pgl-tb-h']
const CLASSES = ['pgl-wco', 'pgl-wco-l', 'pgl-wco-r', 'pgl-wco-stack']
export const RECHECK_MS = 800

// the wide layout's top bar as laid out (rowFits), or null: no top bar shown, or the phone layout's (components/TopBar.vue)
export function rowOf(d) {
  const h = d?.querySelector?.('header.top')
  if (!h || h.classList.contains('narrow')) return null
  const pill = h.querySelector('.seg')
  const seg = pill?.getBoundingClientRect?.()
  const group = h.querySelector('.right')?.getBoundingClientRect?.()
  const home = h.querySelector(':scope > .home')?.getBoundingClientRect?.()
  if (!seg || !group || !(seg.width > 0)) return null
  // a pill whose tabs are wider than the room left it scrolls (TopBar .seg.fit.scroll, src/topBarFit.js): it is as wide as its tabs here,
  // so a row that only holds it scrolling still moves below the window's buttons, as before
  const hidden = Math.max(0, (Number(pill.scrollWidth) || 0) - (Number(pill.clientWidth) || 0))
  return { seg: [seg.left, seg.right + hidden], home: home?.width || 48, group: group.width }
}

// The window's own buttons over the page's top — the desktop app (html.pgl-desktop, its preload) and the installed app with Chrome's title
// bar hidden (html.pgl-wco, watchWindowControls below) — as they are marked: {left, right, height} in CSS px, how far in from each side
// they reach and how tall the title area is (the desktop app gives no height: its strip's, TITLE_H — src/styles/desktop.css), or null (a
// browser tab, a phone, a window whose page starts below them — pgl-wco-stack: both sides 0). The open pile's box keeps under them where it
// reaches across them (src/artifactScope.js boxFit — change artifact-popup-taller: 「모두 공유」 was not to end up under the ✕).
export const TITLE_H = 40
export function windowButtons(el) {
  const cl = el?.classList
  if (!cl?.contains || !(cl.contains('pgl-desktop') || cl.contains('pgl-wco'))) return null
  const px = (k) => { const v = parseFloat(el.style?.getPropertyValue?.(k)); return Number.isFinite(v) && v > 0 ? v : 0 }
  const left = px('--pgl-tb-left'), right = px('--pgl-tb-right')
  if (!left && !right) return null
  return { left, right, height: px('--pgl-tb-h') || TITLE_H }
}

// Window Controls Overlay: marks <html> while the installed app's title bar is hidden. Returns stop().
export function watchWindowControls(w = globalThis.window) {
  const wco = w?.navigator?.windowControlsOverlay
  const el = w?.document?.documentElement
  if (!wco || !el) return () => {}
  let marked = false
  let frame = 0 // an update is on its way
  let timer = 0
  const clear = () => {
    if (timer) { w.clearInterval?.(timer); timer = 0 }
    if (!marked) return
    el.classList.remove(...CLASSES)
    for (const p of PROPS) el.style.removeProperty(p)
    marked = false
  }
  const update = () => {
    frame = 0
    // the desktop app (Electron) has its own marks and its own room (desktop/src/preload.js)
    if (el.classList.contains('pgl-desktop')) { clear(); return }
    let ins = null
    try { ins = wco.visible ? overlayInsets(wco.getTitlebarAreaRect(), w.innerWidth) : null } catch { ins = null }
    if (!ins) { clear(); return }
    // stack: the page starts below the buttons (desktop.css), so nothing beside them steps aside
    const stack = ins.stack || !rowFits(rowOf(w.document), ins, w.innerWidth)
    const left = stack ? 0 : ins.left
    const right = stack ? 0 : ins.right
    el.classList.add('pgl-wco')
    el.classList.toggle('pgl-wco-l', left > 0)
    el.classList.toggle('pgl-wco-r', right > 0)
    el.classList.toggle('pgl-wco-stack', stack)
    el.style.setProperty('--pgl-tb-left', `${left}px`)
    el.style.setProperty('--pgl-tb-right', `${right}px`)
    el.style.setProperty('--pgl-tb-h', `${ins.height}px`)
    marked = true
    // the top bar comes and goes with the page, and the pill moves with what is open beside the chat (a document, Home): looked at again
    // while the overlay is on — three measurements about once a second, no layout of its own
    if (!timer) timer = w.setInterval?.(soon, RECHECK_MS)
  }
  // geometrychange comes many times a second while the window is resized: one update a frame
  const soon = () => {
    if (frame) return
    frame = 1
    ;(w.requestAnimationFrame || ((f) => w.setTimeout(f, 16)))(update)
  }
  wco.addEventListener?.('geometrychange', soon)
  // (hiding · showing the title bar resizes the page too; a browser that sends no geometrychange for it is still followed)
  w.addEventListener?.('resize', soon)
  update()
  return () => { wco.removeEventListener?.('geometrychange', soon); w.removeEventListener?.('resize', soon); clear() }
}

// <meta name="theme-color">: set to the colour, and remembered for the next start (before anything is drawn: no dark strip over a light
// page while the app loads)
export const COLOR_KEY = 'pgl-window-color'
export function setThemeColor(hex, d = globalThis.document, store = globalThis.localStorage) {
  const c = normHex(hex)
  if (!c || !d?.head) return false
  let m = d.querySelector('meta[name="theme-color"]')
  if (!m) { m = d.createElement('meta'); m.setAttribute('name', 'theme-color'); d.head.appendChild(m) }
  if (m.getAttribute('content') === c) return false
  m.setAttribute('content', c)
  try { store?.setItem(COLOR_KEY, c) } catch { /* private mode */ }
  return true
}
export function restoreThemeColor(d = globalThis.document, store = globalThis.localStorage) {
  let c = null
  try { c = normHex(store?.getItem(COLOR_KEY)) } catch { /* private mode */ }
  return c ? setThemeColor(c, d, store) : false
}

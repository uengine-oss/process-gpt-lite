// 단색 배경 (Home's 「오늘의 배경」, stores/background.js): a colour a person chose in place of the sky — which theme's ink reads on it,
// and how the chosen theme draws it. A computed contrast rule (WCAG 2 relative luminance), not a list of colour names:
//   - 「자동」 theme: the colour picks the theme — the one whose ink has the higher contrast on it (a pale colour: the light theme's dark
//     ink; a deep one: the dark theme's light ink). The sky does the same in 「자동」 (the sun picks the theme).
//   - a theme the person chose (낮 · 밤): the theme stays, and when its ink would not read on the colour, the colour is drawn through a
//     veil of the theme's own base (the photo scrim's colours, PhotoBackdrop.vue) — just as much as the ink needs to reach the target.
//     The photos get a scrim per theme the same way; the sky follows a chosen theme (stores/sky.js shownSun).
// Glass panels over it only gain: a light glass mixes the colour toward white (more contrast with the dark ink), a dark glass toward
// black (more with the light ink) — server/test/backgroundColor.test.js sweeps the colour cube to show it.
// Colours are '#rrggbb' (lower case); channels are 0..255 sRGB, mixed in sRGB like the browser composites.

// the themes' ink (src/styles/base.css --ink · --text-primary) and their glass (--regular-bg, an alpha over what is under it)
export const INK = { light: [29, 29, 31], dark: [245, 245, 247] }
export const GLASS = { light: { rgb: [255, 255, 255], a: 0.668 }, dark: { rgb: [29, 29, 31], a: 0.618 } }
// the veil a chosen theme lays over a colour its ink does not read on (the photo scrim's colours)
export const VEIL = { light: [248, 249, 252], dark: [6, 8, 18] }
// the ink on the colour itself (the page's titles sit right on the background): WCAG AA for body text
export const TARGET = 4.5

// calm colours that sit well under the glass panels: four pale to mid (the light theme's dark ink) and three deep (the dark theme's
// light ink). Each reads with its own theme's ink as it is — no veil in 「자동」 (the unit test checks it).
export const PRESETS = [
  { hex: '#ebe5d8', label: '모래' },
  { hex: '#dde4ec', label: '안개' },
  { hex: '#b7c6b2', label: '세이지' },
  { hex: '#c9a99a', label: '흙' },
  { hex: '#3b4a5e', label: '청회색' },
  { hex: '#2f3e36', label: '숲' },
  { hex: '#1c2438', label: '밤바다' },
]
// what the native colour picker opens on when no colour is chosen yet
export const DEFAULT_PICK = '#7d8fa6'

const HEX = /^#[0-9a-f]{6}$/
// '#RRGGBB' / '#rrggbb' → '#rrggbb', anything else → null (the shape only — '#rgb' and names are not colours here)
export function normHex(s) {
  const v = typeof s === 'string' ? s.trim().toLowerCase() : ''
  return HEX.test(v) ? v : null
}
export const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export const hexOf = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
// over: rgb with a over it — a share a (0..1) of the colour on top
export const over = (under, top, a) => under.map((v, i) => v * (1 - a) + top[i] * a)

const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
// WCAG 2 relative luminance (0 black … 1 white)
export const luminance = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

// the theme ('light' | 'dark') whose ink reads better on this colour
export function themeFor(hex) {
  const c = rgbOf(normHex(hex) || DEFAULT_PICK)
  return contrast(c, INK.light) >= contrast(c, INK.dark) ? 'light' : 'dark'
}

// how a theme draws the colour: {color: what is painted, veil: 0..1 of the theme's base over it, contrast: the ink's on it}
export function shownColor(hex, theme, target = TARGET) {
  const c = rgbOf(normHex(hex) || DEFAULT_PICK)
  const t = theme === 'dark' ? 'dark' : 'light'
  for (let i = 0; i <= 100; i++) {
    const m = over(c, VEIL[t], i / 100).map(Math.round)
    const k = contrast(m, INK[t])
    if (k >= target) return { color: hexOf(m), veil: i / 100, contrast: k }
  }
  return { color: hexOf(VEIL[t]), veil: 1, contrast: contrast(VEIL[t], INK[t]) }
}

// the theme's glass over a painted colour, and the ink's contrast there (full ink, and the secondary text — the ink at half)
export function glassOver(hex, theme) {
  const t = theme === 'dark' ? 'dark' : 'light'
  const g = over(rgbOf(hex), GLASS[t].rgb, GLASS[t].a)
  return { glass: g, ink: contrast(g, INK[t]), secondary: contrast(g, over(g, INK[t], 0.5)) }
}

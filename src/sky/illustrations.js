// 일러스트 배경 (change theme-ai-illustration-backgrounds, 2026-12-19 사용자: 「지금 이 설명 영상의 배경 그림이 너무 좋다. (아마
// 그려넣은듯한 일러스트) 이 ai로 그려넣은 이미지도 테마에서 선택할 수 있게해줘.」 — https://youtu.be/9bAs1V7xc2I).
// The picture in that video was no photo and no image model's: the coding agent drew it as SVG code for a test's made-up photo site
// (e2e/lib/docScroll.js nightPhoto — a starry sky over dark hills, shown under the photo scrim). These are drawn the same way: each
// illustration is a pair — a day picture for the light theme and a night picture for the dark one — drawn here from a few shapes and
// colours, in the browser, at the size asked (nothing is fetched; the app's own code, under the app's license).
//   - which picture shows: the theme's (stores/sky.js isDay) — 「자동」 follows the sun, 낮 · 밤 the chosen theme
//   - the text over them reads at WCAG AA: every colour a picture uses, under the photo scrim at its thinnest, gives the theme's ink at
//     least 4.5:1, and the glass panels 7:1 (server/test/backgroundArt.test.js reads each picture's colours from its SVG)
//   - the person's choice is saved like a colour ({illustration: id} — server lib/background/prefs.js); the server knows the ids
//     (lib/background/illustrations.js — the test checks both lists are the same)

// the scrim's thinnest point (sky/PhotoBackdrop.vue .scrim — 28% dark, 30% light): where a picture's colours count the least scrim
export const SCRIM_LEAST = { dark: { rgb: [6, 8, 18], a: 0.34 }, light: { rgb: [248, 249, 252], a: 0.2 } }

const r1 = (n) => Math.round(n * 10) / 10
const grad = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`
// a small stable random sequence (the same picture every time)
function rand(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}
// as many dots as the area needs: `n` on the 1920×1280 the video's picture was drawn at, never fewer than `min`
const count = (n, w, h, min = 12) => Math.max(min, Math.round((n * w * h) / (1920 * 1280)))
// the video's stars: a lattice over the top of the sky (opacity capped so a star under a title still reads — see SCRIM_LEAST)
function stars(w, h, { n = 140, top = 0.55, max = 0.55, min = 0.3 } = {}) {
  const k = count(n, w, h)
  return Array.from({ length: k }, (_, i) => `<circle cx="${(i * 97) % w}" cy="${r1((i * 53) % (h * top))}" r="${r1(1 + (i % 3) * 0.7)}" fill="#ffffff" fill-opacity="${r1((min + ((max - min) * (i % 5)) / 4) * 100) / 100}"/>`).join('')
}
const svg = (w, h, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`
const sky = (w, h, id = 's') => `<rect width="${w}" height="${h}" fill="url(#${id})"/>`

// ---------- 능선 (ridge): the video's picture (night) and its morning ----------
const ridgeBack = (w, h) => `M0 ${r1(h * 0.64)} L${r1(w * 0.2)} ${r1(h * 0.44)} L${r1(w * 0.36)} ${r1(h * 0.6)} L${r1(w * 0.55)} ${r1(h * 0.38)} L${r1(w * 0.72)} ${r1(h * 0.58)} L${r1(w * 0.88)} ${r1(h * 0.47)} L${w} ${r1(h * 0.56)} L${w} ${h} L0 ${h}Z`
const ridgeFront = (w, h) => `M0 ${r1(h * 0.8)} Q${r1(w * 0.3)} ${r1(h * 0.7)} ${r1(w * 0.55)} ${r1(h * 0.79)} T${w} ${r1(h * 0.74)} L${w} ${h} L0 ${h}Z`
const ridge = {
  dark: (w, h) => svg(w, h, grad('s', [[0, '#070b1d'], [1, '#26315c']]),
    `${sky(w, h)}${stars(w, h)}<path d="${ridgeBack(w, h)}" fill="#141a30"/><path d="${ridgeFront(w, h)}" fill="#0b0f1f"/>`),
  light: (w, h) => svg(w, h, grad('s', [[0, '#8fb0d3'], [0.55, '#c9d9e8'], [1, '#eef2f6']]),
    `${sky(w, h)}<circle cx="${r1(w * 0.72)}" cy="${r1(h * 0.3)}" r="${r1(h * 0.16)}" fill="#fff7e6" fill-opacity="0.35"/>`
    + `<circle cx="${r1(w * 0.72)}" cy="${r1(h * 0.3)}" r="${r1(h * 0.055)}" fill="#fffaf0" fill-opacity="0.95"/>`
    + clouds(w, h, 0.12, 0.3, 7)
    + `<path d="${ridgeBack(w, h)}" fill="#b4c6d6"/><path d="${ridgeFront(w, h)}" fill="#9db6a4"/>`),
}
// soft clouds: a few white ellipses in a band of the sky
function clouds(w, h, from, to, seed) {
  const r = rand(seed)
  return Array.from({ length: 5 }, () => {
    const cx = r1(r() * w), cy = r1(h * (from + r() * (to - from))), rx = r1(w * (0.06 + r() * 0.08)), ry = r1(h * (0.012 + r() * 0.015))
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#ffffff" fill-opacity="0.55"/>`
  }).join('')
}

// ---------- 바다 (coast): the moon over the sea, the morning sea ----------
const coastIsland = (w, h) => `M${r1(w * 0.04)} ${r1(h * 0.62)} Q${r1(w * 0.12)} ${r1(h * 0.55)} ${r1(w * 0.2)} ${r1(h * 0.58)} Q${r1(w * 0.26)} ${r1(h * 0.56)} ${r1(w * 0.32)} ${r1(h * 0.62)}Z`
const coastShore = (w, h, right) => right
  ? `M${r1(w * 0.55)} ${h} Q${r1(w * 0.78)} ${r1(h * 0.84)} ${w} ${r1(h * 0.8)} L${w} ${h}Z`
  : `M0 ${r1(h * 0.82)} Q${r1(w * 0.2)} ${r1(h * 0.86)} ${r1(w * 0.42)} ${h} L0 ${h}Z`
function moonPath(w, h, cx, color) {
  const r = rand(11)
  return Array.from({ length: 9 }, (_, i) => {
    const y = h * (0.65 + i * 0.035), half = w * (0.012 + i * 0.006) * (0.7 + r() * 0.6)
    return `<rect x="${r1(cx - half + (r() - 0.5) * w * 0.01)}" y="${r1(y)}" width="${r1(half * 2)}" height="${r1(Math.max(2, h * 0.004))}" rx="2" fill="${color}" fill-opacity="0.28"/>`
  }).join('')
}
function waves(w, h, color, op) {
  const r = rand(5)
  return Array.from({ length: 10 }, () => `<rect x="${r1(r() * w * 0.9)}" y="${r1(h * (0.66 + r() * 0.26))}" width="${r1(w * (0.04 + r() * 0.08))}" height="${r1(Math.max(2, h * 0.003))}" rx="2" fill="${color}" fill-opacity="${op}"/>`).join('')
}
const coast = {
  dark: (w, h) => svg(w, h, grad('s', [[0, '#050a1c'], [1, '#1a2a50']]) + grad('m', [[0, '#0c1734'], [1, '#08102a']]),
    `<rect width="${w}" height="${r1(h * 0.62)}" fill="url(#s)"/>${stars(w, h, { n: 70, top: 0.5, max: 0.5 })}`
    + `<circle cx="${r1(w * 0.7)}" cy="${r1(h * 0.24)}" r="${r1(h * 0.14)}" fill="#8a93b0" fill-opacity="0.08"/>`
    + `<circle cx="${r1(w * 0.7)}" cy="${r1(h * 0.24)}" r="${r1(h * 0.05)}" fill="#8a93b0"/>`
    + `<rect y="${r1(h * 0.62)}" width="${w}" height="${r1(h * 0.38)}" fill="url(#m)"/>`
    + `<path d="${coastIsland(w, h)}" fill="#0a1128"/>${moonPath(w, h, w * 0.7, '#8a93b0')}<path d="${coastShore(w, h, false)}" fill="#070b18"/>`),
  light: (w, h) => svg(w, h, grad('s', [[0, '#9cc3e2'], [1, '#e6eff5']]) + grad('m', [[0, '#8fb9d2'], [1, '#b4d2e2']]),
    `<rect width="${w}" height="${r1(h * 0.62)}" fill="url(#s)"/>`
    + `<circle cx="${r1(w * 0.3)}" cy="${r1(h * 0.26)}" r="${r1(h * 0.15)}" fill="#fff7e6" fill-opacity="0.35"/>`
    + `<circle cx="${r1(w * 0.3)}" cy="${r1(h * 0.26)}" r="${r1(h * 0.05)}" fill="#fffaf0" fill-opacity="0.95"/>${clouds(w, h, 0.1, 0.4, 3)}`
    + `<rect y="${r1(h * 0.62)}" width="${w}" height="${r1(h * 0.38)}" fill="url(#m)"/>`
    + `<path d="${coastIsland(w, h)}" fill="#a9bccb"/>${waves(w, h, '#ffffff', 0.45)}<path d="${coastShore(w, h, true)}" fill="#e6dcc8"/>`),
}

// ---------- 숲 (forest): pines in three rows, fireflies by night, mist by day ----------
const pine = (x, y, hh) => {
  const w = hh * 0.42
  const p = [[0, -1], [0.32, -0.62], [0.2, -0.62], [0.42, -0.3], [0.28, -0.3], [0.5, 0], [-0.5, 0], [-0.28, -0.3], [-0.42, -0.3], [-0.2, -0.62], [-0.32, -0.62]]
  return `M${p.map(([a, b]) => `${r1(x + a * w)} ${r1(y + b * hh)}`).join(' L')}Z`
}
function pineRow(w, h, { base, lo, hi, gap, seed, color }) {
  const r = rand(seed)
  const d = []
  for (let x = -w * 0.02; x < w * 1.04; x += w * gap * (0.7 + r() * 0.6)) d.push(pine(r1(x), h * base, h * (lo + r() * (hi - lo))))
  return `<path d="${d.join(' ')}" fill="${color}"/><rect y="${r1(h * base - 1)}" width="${w}" height="${r1(h * (1 - base) + 1)}" fill="${color}"/>`
}
const forestRows = (w, h, [far, mid, near]) => pineRow(w, h, { base: 0.66, lo: 0.1, hi: 0.16, gap: 0.035, seed: 21, color: far })
  + pineRow(w, h, { base: 0.8, lo: 0.16, hi: 0.24, gap: 0.06, seed: 22, color: mid })
  + pineRow(w, h, { base: 1.02, lo: 0.28, hi: 0.4, gap: 0.11, seed: 23, color: near })
// fireflies over the trees: one in each cell of a loose grid, so no two touch (two over each other would be twice as bright)
function fireflies(w, h) {
  const r = rand(31)
  const n = count(26, w, h, 8), cols = Math.ceil(Math.sqrt(n * 3)), rows = Math.ceil(n / cols)
  const cw = w / cols, ch = (h * 0.36) / rows
  return Array.from({ length: n }, (_, i) => {
    const cx = (i % cols) * cw + cw * (0.2 + r() * 0.6), cy = h * 0.58 + Math.floor(i / cols) * ch + ch * (0.2 + r() * 0.6)
    return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="1.8" fill="#d6e28a" fill-opacity="0.4"/>`
  }).join('')
}
const forest = {
  dark: (w, h) => svg(w, h, grad('s', [[0, '#06121a'], [1, '#143040']]),
    `${sky(w, h)}${stars(w, h, { n: 50, top: 0.45, max: 0.45 })}<circle cx="${r1(w * 0.78)}" cy="${r1(h * 0.2)}" r="${r1(h * 0.04)}" fill="#6f7894"/>`
    + `${forestRows(w, h, ['#0e2228', '#0a1a1f', '#061014'])}${fireflies(w, h)}`),
  light: (w, h) => svg(w, h, grad('s', [[0, '#b9d3cf'], [1, '#eef3ee']]),
    `${sky(w, h)}<circle cx="${r1(w * 0.78)}" cy="${r1(h * 0.2)}" r="${r1(h * 0.14)}" fill="#fff7e6" fill-opacity="0.35"/>`
    + `<circle cx="${r1(w * 0.78)}" cy="${r1(h * 0.2)}" r="${r1(h * 0.045)}" fill="#fffaf0" fill-opacity="0.95"/><ellipse cx="${r1(w * 0.5)}" cy="${r1(h * 0.64)}" rx="${r1(w * 0.7)}" ry="${r1(h * 0.05)}" fill="#ffffff" fill-opacity="0.4"/>`
    + forestRows(w, h, ['#c0d2c9', '#a6bdb0', '#8ba596'])),
}

// ---------- 도시 (city): a skyline, its lit windows by night ----------
function skyline(w, h, { seed, lo, hi, wlo, whi, color, windows = null }) {
  const r = rand(seed)
  const blocks = []
  const lit = []
  for (let x = -w * 0.01; x < w; ) {
    const bw = w * (wlo + r() * (whi - wlo)), bh = h * (lo + r() * (hi - lo))
    blocks.push(`M${r1(x)} ${h} L${r1(x)} ${r1(h - bh)} L${r1(x + bw)} ${r1(h - bh)} L${r1(x + bw)} ${h}Z`)
    if (windows) {
      const cw = Math.max(3, w * 0.006), ch = Math.max(4, h * 0.012)
      for (let wy = h - bh + ch * 1.5; wy < h - ch * 2; wy += ch * 2.2) {
        for (let wx = x + cw * 1.2; wx < x + bw - cw * 1.6; wx += cw * 2.2) if (r() < windows.share) lit.push(`M${r1(wx)} ${r1(wy)} h${r1(cw)} v${r1(ch)} h${r1(-cw)}Z`)
      }
    }
    x += bw + w * 0.002
  }
  return `<path d="${blocks.join(' ')}" fill="${color}"/>` + (lit.length ? `<path d="${lit.join(' ')}" fill="${windows.color}" fill-opacity="${windows.op}"/>` : '')
}
const city = {
  dark: (w, h) => svg(w, h, grad('s', [[0, '#070a18'], [1, '#1b2244']]),
    `${sky(w, h)}${stars(w, h, { n: 40, top: 0.4, max: 0.45 })}`
    + skyline(w, h, { seed: 41, lo: 0.3, hi: 0.5, wlo: 0.03, whi: 0.07, color: '#121830' })
    + skyline(w, h, { seed: 42, lo: 0.12, hi: 0.32, wlo: 0.05, whi: 0.1, color: '#0b0f20', windows: { share: 0.3, color: '#c9a65a', op: 0.5 } })),
  light: (w, h) => svg(w, h, grad('s', [[0, '#a8c3dc'], [1, '#f0f2f4']]),
    `${sky(w, h)}<circle cx="${r1(w * 0.22)}" cy="${r1(h * 0.22)}" r="${r1(h * 0.05)}" fill="#fffaf0" fill-opacity="0.95"/>${clouds(w, h, 0.08, 0.3, 9)}`
    + skyline(w, h, { seed: 41, lo: 0.3, hi: 0.5, wlo: 0.03, whi: 0.07, color: '#c4d0dc' })
    + skyline(w, h, { seed: 42, lo: 0.12, hi: 0.32, wlo: 0.05, whi: 0.1, color: '#a9b8c7', windows: { share: 0.3, color: '#e6edf3', op: 0.7 } })),
}

// the catalog: id (saved), the name the picker shows (Korean — the English screen translates it, ko-en.json), each theme's picture and
// the colour at its top (the window's colour — src/appWindow.js — and the tile while the picture is drawn)
export const ILLUSTRATIONS = [
  { id: 'ridge', label: '능선', draw: ridge, top: { dark: '#070b1d', light: '#8fb0d3' } },
  { id: 'coast', label: '바다', draw: coast, top: { dark: '#050a1c', light: '#9cc3e2' } },
  { id: 'forest', label: '숲', draw: forest, top: { dark: '#06121a', light: '#b9d3cf' } },
  { id: 'city', label: '도시', draw: city, top: { dark: '#070a18', light: '#a8c3dc' } },
]
export const artOf = (id) => ILLUSTRATIONS.find((a) => a.id === id) || null
// the saved choice's illustration id, or null (an id this app does not have — an older or newer app's — is none)
export const activeArt = (pref) => (typeof pref?.illustration === 'string' && artOf(pref.illustration) ? pref.illustration : null)
const theme = (t) => (t === 'light' ? 'light' : 'dark')
// the SVG text of an illustration's picture for a theme, at w×h
export function artSvg(id, t, w, h) {
  const a = artOf(id)
  return a ? a.draw[theme(t)](Math.round(w), Math.round(h)) : ''
}
// what an <img> shows: the picture drawn at the size of a landscape window (the 3:2 the video's picture was drawn at) or a phone's
// (portrait), cover-fitted like a photo; or a tile's. The same size → the same text (kept: drawing it again is not free).
export const SIZES = { wide: [1920, 1280], tall: [1080, 1920], tile: [184, 124] }
export const sizeFor = (w, h) => (Number(w) > 0 && Number(h) > 0 && w / h < 0.8 ? 'tall' : 'wide')
const kept = new Map()
export function artSrc(id, t, size = 'wide') {
  const key = `${id}:${theme(t)}:${size}`
  if (!kept.has(key)) {
    const [w, h] = SIZES[size] || SIZES.wide
    const s = artSvg(id, t, w, h)
    kept.set(key, s ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}` : '')
  }
  return kept.get(key)
}
// the colour at the top of the picture a theme shows ('#rrggbb'), or null
export const artTop = (id, t) => artOf(id)?.top[theme(t)] || null

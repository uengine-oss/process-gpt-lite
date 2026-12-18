<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useSky } from '../stores/sky.js'
import { VERT, FRAG } from './shader.js'
import { sunPosition } from './solar.js'
import { computePalette } from './palette.js'
import { averageColumns } from '../appWindow.js'
import { skyMode } from './skyFrames.js'

const props = defineProps({ hour: { type: Number, default: null } })
const sky = useSky()
const canvas = ref(null)
let gl, prog, raf, u = {}
// current (eased) values, so time or weather changes glide instead of jumping
const cur = {}
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t)

function target() {
  if (props.hour != null) {
    const d = new Date()
    d.setHours(Math.floor(props.hour), Math.round((props.hour % 1) * 60), 0, 0)
    const pl = sky.place || { lat: 37.57, lon: 126.98 }
    const sun = sunPosition(d, pl.lat, pl.lon)
    return { ...computePalette({ altitude: sun.altitude, cloudCover: 30, weatherCode: 2 }), sun }
  }
  return { ...sky.palette, sun: sky.shownSun }
}
// which sky is drawn (the store's: the real one, or the one that suits a theme the person chose) — for tests and the recorder
const drawn = computed(() => (props.hour != null ? null : sky.palette.isDay ? 'day' : 'night'))
// The sky draws a new frame only when one can be seen changing (change doc-panel-scroll-flicker, 2026-12-18 데스크톱 녹화 「엄청 껌뻑거리는
// 현상」). Drawn on every frame it is a window-sized blurred layer that changes under every glass panel of the page, so each panel's blur
// is done again every frame; while a document beside the chat scrolled, Chromium on macOS at 120 Hz dropped such panels for single frames.
//   - covered: a chosen photo or colour has come in over the whole window (stores/sky.js covered — sky/PhotoBackdrop.vue): not drawn and
//     out of the picture (hidden) — it was never seen there
//   - still: a document editor is open (stores/sky.js holds — OfficeEditorFrame · CraftEditorFrame, beside the chat or in a folder's preview):
//     the sky keeps the picture it has
// It draws again the moment the photo or colour starts to go, or the document closes.
const mode = computed(() => skyMode({ preview: props.hour != null, covered: sky.covered, still: sky.holds > 0 }))
const hidden = computed(() => mode.value === 'covered')
const idle = computed(() => mode.value !== 'drawing')
watch(idle, (v) => { if (!v && gl && !raf) raf = requestAnimationFrame(frame) })
// back from under a photo or a colour while still (the sky chosen again with a document open): its picture once — the canvas kept the one
// from before it hid, or nothing if the window changed size meanwhile (a new size clears it)
watch(hidden, (h, was) => { if (was && !h && idle.value && gl) draw(performance.now()) })

function sunScreen(sun) {
  const x = 0.5 + Math.max(-0.7, Math.min(0.7, (sun.azimuth - 180) / 150))
  const y = 0.1 + sun.altitude / 55
  return [x, y]
}

function compile(type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s))
  return s
}

function resize() {
  const c = canvas.value
  // the sky is soft; render at reduced resolution and let CSS upscale
  const scale = Math.min(window.devicePixelRatio || 1, 1) * 0.5
  c.width = Math.max(2, Math.floor(c.clientWidth * scale))
  c.height = Math.max(2, Math.floor(c.clientHeight * scale))
  gl.viewport(0, 0, c.width, c.height)
  // (a new size clears the canvas: one picture again when it is not drawing frames — still, not hidden)
  if (idle.value && !hidden.value) draw(performance.now())
}

function frame(ts) {
  if (idle.value) { raf = 0; return }
  draw(ts)
  raf = requestAnimationFrame(frame)
}

function draw(ts) {
  const t = target()
  const goal = {
    zenith: t.zenith, horizon: t.horizon, cloud: t.cloud, sun: t.sunColor,
    sunPos: sunScreen(t.sun), sunGlow: t.sunGlow, moonGlow: t.moonGlow,
    cover: t.cover, stars: t.stars, day: t.day, fog: t.fog,
  }
  for (const k in goal) cur[k] = cur[k] === undefined ? goal[k] : lerp(cur[k], goal[k], 0.03)
  gl.uniform2f(u.uRes, canvas.value.width, canvas.value.height)
  gl.uniform1f(u.uTime, ts / 1000)
  gl.uniform3fv(u.uZenith, cur.zenith)
  gl.uniform3fv(u.uHorizon, cur.horizon)
  gl.uniform3fv(u.uCloud, cur.cloud)
  gl.uniform3fv(u.uSun, cur.sun)
  gl.uniform2fv(u.uSunPos, cur.sunPos)
  gl.uniform1f(u.uSunGlow, cur.sunGlow)
  gl.uniform1f(u.uMoonGlow, cur.moonGlow)
  gl.uniform1f(u.uCover, cur.cover)
  gl.uniform1f(u.uStars, cur.stars)
  gl.uniform1f(u.uDay, cur.day)
  gl.uniform1f(u.uFog, cur.fog)
  gl.uniform1f(u.uWind, Math.min(1, (sky.wx?.wind ?? 8) / 25))
  gl.drawArrays(gl.TRIANGLES, 0, 6)
  sampleTop(ts)
}

// The window's colour (src/appWindow.js theme-color): the sky's top edge as it shows, about once a second — read right after drawing
// (the canvas keeps no copy of what it drew). The canvas is shown 1.08× about its middle (style below), so its top 3.7% is off screen;
// the band read is the top 40 CSS px the window's buttons sit on, at both ends (where they are), not the middle (the sun · moon).
let sampled = 0
function sampleTop(ts) {
  if (props.hour != null || ts - sampled < 1000) return
  sampled = ts
  const c = canvas.value
  const W = c.width, H = c.height
  const off = Math.floor(H * (0.5 - 0.5 / 1.08))
  const band = Math.max(1, Math.round(((H * 40) / Math.max(1, c.clientHeight)) / 1.08))
  const side = Math.floor(W * (0.5 - 0.5 / 1.08))
  const end = Math.max(1, Math.round(W * 0.12))
  const px = new Uint8Array(W * band * 4)
  try { gl.readPixels(0, Math.max(0, H - off - band), W, band, gl.RGBA, gl.UNSIGNED_BYTE, px) } catch { return }
  sky.setTop(averageColumns(px, W, [[side, side + end], [W - side - end, W - side]]))
}

onMounted(() => {
  gl = canvas.value.getContext('webgl', { antialias: false, alpha: false })
  if (!gl) return
  prog = gl.createProgram()
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  for (const n of ['uRes', 'uTime', 'uZenith', 'uHorizon', 'uCloud', 'uSun', 'uSunPos', 'uSunGlow', 'uMoonGlow', 'uCover', 'uStars', 'uDay', 'uFog', 'uWind']) {
    u[n] = gl.getUniformLocation(prog, n)
  }
  resize()
  window.addEventListener('resize', resize)
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
})
</script>

<template>
  <canvas ref="canvas" class="sky" :class="{ hidden }" :data-test="hour == null ? 'sky' : null" :data-sky="drawn" :data-mode="hour == null ? mode : null" />
</template>

<style scoped>
.sky { position: absolute; inset: 0; width: 100%; height: 100%; display: block; filter: blur(14px) saturate(1.05); transform: scale(1.08); }
.sky.hidden { visibility: hidden; }
</style>

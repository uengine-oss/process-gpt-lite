<script setup>
// The chosen background photo (stores/background.js) over the animated sky (SkyCanvas, which stays underneath: the default, and what
// shows again when a picture fails to load). A new photo is drawn on a layer of its own and fades in over the old one once it has
// loaded; a scrim tuned for the light and dark themes keeps the glass panels and the text over the page readable.
//   - the picture comes from the photo site's CDN at the width the window needs (srcset; a panorama is cover-fitted, so a tall window
//     asks for a wider file), never through this app's server, without a referrer
//   - data saving (Save-Data or a 2g/3g connection): the smallest width only
//   - reduced motion: no fade, no drift
//   - the credit (title · author · license · source) sits in the corner on a wide screen; on a phone it is in Home's panel
// A solid colour the person chose is a layer of the same kind (nothing to load: it fades in at once): drawn as the theme draws it
// (sky/solid.js — in 「자동」 the colour picked the theme; a chosen theme may lay a veil of its own base over it so its ink reads), with
// no scrim. Moving from one colour to another (the native picker's live colour) changes the layer's colour, which glides.
// One of Lite's illustrations (sky/illustrations.js — change theme-ai-illustration-backgrounds) is a picture layer like a photo's, under the
// same scrim: the theme's picture (the day one in the light theme, the night one in the dark — 「자동」 swaps them with the sun, fading
// like a new photo), drawn in the browser at a landscape or a portrait size and cover-fitted. No credit in the corner: it is the app's own.
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useBackground } from '../stores/background.js'
import { useSky } from '../stores/sky.js'
import { shownColor } from './solid.js'
import { artSrc, artTop, sizeFor } from './illustrations.js'
import { narrow } from '../viewport.js'
import { coverWatch, covers, topLayer } from './skyFrames.js'

const bg = useBackground()
const sky = useSky()
const layers = ref([]) // {key, photo, shown} — or {key, solid: {chosen, color, veil}, shown} — or {key, art: {id, theme, src, top}, shown}
let seq = 0
const FADE = 1200
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const saveData = () => {
  const c = navigator.connection
  return !!(c && (c.saveData || /(^|-)2g$|^3g$/.test(c.effectiveType || '')))
}
const widths = (p) => Object.keys(p?.src || {}).map(Number).filter(Number.isFinite).sort((a, b) => a - b)
function srcset(p) {
  let ws = widths(p)
  if (saveData()) ws = ws.slice(0, 1)
  else if (narrow.value) ws = ws.filter((w) => w < 3840)
  return ws.map((w) => `${p.src[w]} ${w}w`).join(', ')
}
const fallbackSrc = (p) => { const ws = widths(p); return p.src[ws.find((w) => w >= 1280) || ws[ws.length - 1]] }
// cover-fit: the picture is as wide as the window, or as tall — then wider than the window by its ratio
const sizes = (p) => `max(100vw, ${Math.ceil(((p.width && p.height) ? p.width / p.height : 1.5) * 100)}vh)`

let timers = []
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t) }
onBeforeUnmount(() => timers.forEach(clearTimeout))

// the window's shape (an illustration is drawn wide or tall: the phone's is a picture of its own, not a slice of the wide one)
const shape = ref(sizeFor(window.innerWidth, window.innerHeight))
const reshape = () => { shape.value = sizeFor(window.innerWidth, window.innerHeight) }
window.addEventListener('resize', reshape)
onBeforeUnmount(() => window.removeEventListener('resize', reshape))
// what the backdrop shows: the chosen photo, else the chosen colour as this theme draws it, else the chosen illustration's picture for
// this theme, else nothing (the sky)
const want = computed(() => {
  if (bg.photo) return { photo: bg.photo }
  if (bg.color) {
    const s = shownColor(bg.color, sky.isDay ? 'light' : 'dark')
    return { solid: { chosen: bg.color, color: s.color, veil: s.veil } }
  }
  if (!bg.art) return null
  const t = sky.isDay ? 'light' : 'dark'
  return { art: { id: bg.art, theme: t, src: artSrc(bg.art, t, shape.value), top: artTop(bg.art, t) } }
})
watch(want, (w) => {
  if (!w) {
    for (const l of layers.value) l.shown = false
    later(() => { layers.value = layers.value.filter((l) => l.shown) }, reduced ? 0 : FADE)
    return
  }
  const top = layers.value[layers.value.length - 1]
  if (w.art) {
    // the same picture at another shape (the window turned): the same layer, its picture swapped in place
    if (top?.art && top.art.id === w.art.id && top.art.theme === w.art.theme) { top.art = w.art; if (top.loaded) top.shown = true; return }
    const same = layers.value.find((l) => l.art?.id === w.art.id && l.art.theme === w.art.theme)
    // (back to it from the sky or a colour before its layer went: shown again)
    if (same) { same.art = w.art; if (same.loaded) same.shown = true; layers.value = layers.value.filter((l) => l === same); return }
    layers.value = [...layers.value, { key: ++seq, photo: null, solid: null, art: w.art, shown: false }]
    return
  }
  if (w.solid) {
    // colour to colour: the same layer, its colour glides (back from the sky before it went: shown again)
    if (top?.solid) { top.solid = w.solid; top.shown = true; return }
    layers.value = [...layers.value, { key: ++seq, photo: null, solid: w.solid, shown: false }]
    // (nothing to load — drawn first unshown, so that it fades in; the array's own entry, which is reactive)
    const l = layers.value[layers.value.length - 1]
    later(() => loaded(l), reduced ? 0 : 30)
    return
  }
  const p = w.photo
  const same = layers.value.find((l) => l.photo?.id === p.id)
  // (the same photo again — back from the sky or a colour before its layer went: shown again if it had loaded)
  if (same) { if (same.loaded) same.shown = true; layers.value = layers.value.filter((l) => l === same); return }
  layers.value = [...layers.value, { key: ++seq, photo: p, solid: null, shown: false }]
}, { immediate: true })

function loaded(l) {
  if (!layers.value.includes(l)) return
  l.loaded = true
  l.shown = true
  // the layers under it go once it has faded in — unless it went first (the backdrop went back to the photo under it meanwhile:
  // the picker closed without a choice, a failed save, the same photo again — that photo stays)
  later(() => { if (layers.value.includes(l)) layers.value = layers.value.filter((x) => x === l || x.key > l.key) }, reduced ? 0 : FADE + 100)
}
function failed(l) {
  if (l.photo) bg.markFailed(l.photo.id)
  layers.value = layers.value.filter((x) => x !== l)
}
// the layer on top that has come in: the scrim is a photo's and an illustration's (the credit only a photo's) — a colour is already
// drawn to be read on
const topShown = computed(() => topLayer(layers.value))
const on = computed(() => !!topShown.value?.photo || !!topShown.value?.art)
const art = computed(() => (topShown.value?.art ? `${topShown.value.art.id}:${topShown.value.art.theme}` : ''))
const shown = computed(() => topShown.value?.photo || null)
const color = computed(() => topShown.value?.solid?.chosen || '')
// The sky under it (sky/SkyCanvas.vue) is not drawn once the top layer — a photo that has loaded, or a colour — has fully come in over the
// whole window (stores/sky.js covered), and is drawn again the moment it starts to go (going back to the sky: every layer unshown at once)
// — change doc-panel-scroll-flicker, src/sky/skyFrames.js
const cover = coverWatch({ fadeMs: reduced ? 0 : FADE, set: (on) => sky.setCovered(on) })
watch(() => covers(topShown.value), (on) => cover.update(on), { immediate: true })
onBeforeUnmount(() => cover.stop())
</script>

<template>
  <div class="backdrop" :class="{ on, still: reduced }" aria-hidden="true" data-test="photo-backdrop" :data-photo="shown?.id || ''" :data-color="color" :data-art="art">
    <template v-for="l in layers" :key="l.key">
      <div v-if="l.solid" class="sol" :class="{ shown: l.shown }" data-test="bg-solid" :data-color="l.solid.chosen" :data-veil="l.solid.veil"
        :style="{ backgroundColor: l.solid.color }" />
      <img v-else-if="l.art" class="ph" :class="{ shown: l.shown }" data-test="bg-art" :data-art="`${l.art.id}:${l.art.theme}`" :src="l.art.src" alt=""
        decoding="async" :style="{ backgroundColor: l.art.top }" @load="loaded(l)" @error="failed(l)" />
      <img v-else class="ph" :class="{ shown: l.shown }" :data-id="l.photo.id"
        :src="fallbackSrc(l.photo)" :srcset="srcset(l.photo)" :sizes="sizes(l.photo)" alt="" referrerpolicy="no-referrer" decoding="async"
        :style="l.photo.color ? { backgroundColor: l.photo.color } : null" @load="loaded(l)" @error="failed(l)" />
    </template>
    <div class="scrim" />
  </div>
  <!-- the photo's credit: a wide screen's corner (a phone shows it in Home's panel) -->
  <Transition name="fade">
    <p v-if="shown && !narrow" class="credit" data-test="bg-corner-credit" data-no-i18n>
      <a class="t" :href="shown.sourceUrl" target="_blank" rel="noopener noreferrer">{{ shown.title }}</a>
      <span class="rest"><span> · </span><a v-if="shown.authorUrl" :href="shown.authorUrl" target="_blank" rel="noopener noreferrer">{{ shown.author }}</a><span v-else>{{ shown.author }}</span><span> · </span><a v-if="shown.licenseUrl" :href="shown.licenseUrl" target="_blank" rel="noopener noreferrer">{{ shown.license }}</a><span v-else>{{ shown.license }}</span><span> · </span><a :href="shown.sourceUrl" target="_blank" rel="noopener noreferrer">{{ shown.sourceName }}</a></span>
    </p>
  </Transition>
</template>

<style scoped>
.backdrop { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.ph { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transform: scale(1.03);
  transition: opacity 1.2s ease, transform 8s ease-out; }
.ph.shown { opacity: 1; transform: scale(1); }
/* a solid colour: fades in like a photo, and glides from one colour to the next */
.sol { position: absolute; inset: 0; opacity: 0; transition: opacity 1.2s ease, background-color .45s ease; }
.sol.shown { opacity: 1; }
/* the scrim: darker at the top (the bar) and the bottom (the composer, the clock) — tuned per theme */
.scrim { position: absolute; inset: 0; opacity: 0; transition: opacity 1.2s ease;
  background: linear-gradient(180deg, rgba(6 8 18 / .58) 0%, rgba(6 8 18 / .34) 28%, rgba(6 8 18 / .36) 62%, rgba(6 8 18 / .64) 100%); }
:root[data-theme="light"] .scrim {
  background: linear-gradient(180deg, rgba(248 249 252 / .5) 0%, rgba(248 249 252 / .2) 30%, rgba(248 249 252 / .24) 64%, rgba(248 249 252 / .55) 100%); }
.backdrop.on .scrim { opacity: 1; }
.backdrop.still .ph, .backdrop.still .sol, .backdrop.still .scrim { transition: none; transform: none; }
@media (prefers-reduced-motion: reduce) { .ph, .sol, .scrim { transition: none; transform: none; } }

/* the title gives way first: the author, the license and the source always show */
.credit { position: fixed; z-index: 8; right: 12px; bottom: calc(env(safe-area-inset-bottom, 0px) + 2px); margin: 0; max-width: min(620px, 52vw); display: flex;
  font-size: 11px; line-height: 16px; color: var(--text-secondary); white-space: nowrap;
  text-shadow: 0 1px 2px rgba(0 0 0 / .25); opacity: .8; transition: opacity .2s; }
.credit .t { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.credit .rest { flex: none; }
:root[data-theme="light"] .credit { text-shadow: 0 1px 2px rgba(255 255 255 / .6); }
.credit:hover { opacity: 1; }
.credit a { color: inherit; text-decoration: none; }
.credit a:hover { text-decoration: underline; color: var(--text-primary); }
</style>

<script setup>
// 오늘의 배경 (Home's date · weather panel, server lib/background): the plain sky first, then the day's photos — the solar term, the
// part of the day, today's weather, the season, the day's picture and a striking landscape — each with its theme under it. A mood
// chip asks for photos of that mood first. Tapping one makes it this person's background at once (stores/background.js); 「오늘만」
// · 「계속 두기」 says how long it stays, and the chosen photo's credit (title · author · license · source) is always shown under the strip.
// Under the strip, 「단색」: a solid colour instead — calm presets, or 「다른 색」 (the system's own colour picker: the colour shows while
// it moves, and is chosen when the picker closes on it). A colour stays until changed; the company's switch for internet photos
// (Settings › 시스템 설정) takes the photos and the moods away, never the sky, the illustrations or the colours.
// Between the strip and 「단색」, 「일러스트」 (2026-12-19, change theme-ai-illustration-backgrounds): Lite's own illustrations, each a day
// and a night picture the theme picks (IllustrationTiles.vue — the same tiles as in 설정 › 시스템 설정 › 테마).
import { computed, watch, nextTick, ref } from 'vue'
import IllustrationTiles from './IllustrationTiles.vue'
import { useBackground, MOODS } from '../stores/background.js'
import { useSky } from '../stores/sky.js'
import { PRESETS, DEFAULT_PICK, shownColor } from '../sky/solid.js'

const bg = useBackground()
const sky = useSky()
const strip = ref(null)


// the sky tile: today's sky colours as they are drawn now
const rgb = (c) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(' ')})`
const skySwatch = computed(() => { const p = sky.palette; return { background: `linear-gradient(180deg, ${rgb(p.zenith)} 0%, ${rgb(p.horizon)} 100%)` } })
const chosen = computed(() => bg.current?.id || null)
// the colour chosen with 「다른 색」 (not one of the presets): its own dot, marked chosen
const custom = computed(() => (bg.color && !PRESETS.some((c) => c.hex === bg.color) ? bg.color : null))
// the value the system picker opened with: Escape puts it back with an `input` — that is no colour to show, the preview ends
const opened = ref(null)
function moved(v) { if (v === opened.value) bg.endPreview(); else bg.previewPick(v) }
function chose(v) { opened.value = v; bg.pickColor(v) }
// a theme the person chose (낮 · 밤) draws a colour its ink does not read on through a veil (sky/solid.js): said, with the way to the
// colour as it is (「자동」 lets the colour pick the theme)
const veiled = computed(() => {
  if (!bg.color || sky.themePref === 'auto') return null
  const t = sky.isDay ? 'light' : 'dark'
  return shownColor(bg.color, t).veil >= 0.1 ? t : null
})
const failedNote = computed(() => !!bg.current && !!bg.failed[bg.current.id])
const thumbBroken = ref({})

// the chosen tile in view when the strip first shows — the strip scrolls sideways, never the Home list up or down
watch(() => bg.list.length, async (n) => {
  if (!n || !chosen.value) return
  await nextTick()
  const el = strip.value
  const tile = el?.querySelector('[aria-pressed="true"]')
  if (el && tile && (tile.offsetLeft < el.scrollLeft || tile.offsetLeft + tile.offsetWidth > el.scrollLeft + el.clientWidth)) el.scrollLeft = tile.offsetLeft - 16
})
</script>

<template>
  <section class="bgp" data-test="bg-picker">
    <div class="bh">
      <b>오늘의 배경</b>
      <div v-if="bg.enabled" class="moods" role="group" aria-label="무드">
        <button v-for="m in MOODS" :key="m.key" class="chip press" :class="{ on: bg.mood === m.key }" :aria-pressed="bg.mood === m.key"
          :data-test="`bg-mood-${m.key}`" @click="bg.setMood(m.key)">{{ m.label }}</button>
      </div>
    </div>
    <div ref="strip" class="strip" data-test="bg-strip">
      <button class="tile press" data-test="bg-tile" data-id="sky" :aria-pressed="!chosen && !bg.color && !bg.art" :class="{ on: !chosen && !bg.color && !bg.art }" @click="bg.toSky()">
        <span class="pic" :style="skySwatch" />
        <span class="lbl">하늘</span>
      </button>
      <button v-for="c in bg.tiles" :key="c.id" class="tile press" data-test="bg-tile" :data-id="c.id" :aria-pressed="chosen === c.id"
        :class="{ on: chosen === c.id }" :title="`${c.title} · ${c.author}`" @click="bg.pick(c)">
        <span class="pic" :style="c.color ? { backgroundColor: c.color } : null">
          <img v-if="!thumbBroken[c.id]" :src="c.thumb" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="thumbBroken = { ...thumbBroken, [c.id]: true }" />
        </span>
        <span class="lbl" data-no-i18n>{{ c.label }}</span>
      </button>
      <template v-if="bg.enabled && bg.loading && !bg.list.length">
        <span v-for="i in 5" :key="'s' + i" class="tile skel" aria-hidden="true"><span class="pic" /><span class="lbl" /></span>
      </template>
    </div>
    <div class="arth"><span class="sk">일러스트</span></div>
    <IllustrationTiles />
    <div class="solids" role="group" aria-label="단색" data-test="bg-colors">
      <span class="sk">단색</span>
      <button v-for="c in PRESETS" :key="c.hex" class="sw press" data-test="bg-color" :data-color="c.hex" :aria-pressed="bg.color === c.hex"
        :class="{ on: bg.color === c.hex }" :title="c.label" :aria-label="c.label" :style="{ backgroundColor: c.hex }" @click="bg.pickColor(c.hex)" />
      <!-- the system's colour picker opens from the control itself (the input covers it, so the picker opens beside it) -->
      <label class="other press" :class="{ on: !!custom }" title="다른 색" data-test="bg-color-other" :data-chosen="custom || ''">
        <span class="dot" :class="{ any: !custom }" :style="custom ? { backgroundColor: custom } : null" />
        <span class="ol">다른 색</span>
        <input type="color" class="native" data-test="bg-color-custom" aria-label="다른 색" :value="bg.color || DEFAULT_PICK"
          @focus="opened = $event.target.value" @click="opened = $event.target.value"
          @input="moved($event.target.value)" @change="chose($event.target.value)" @blur="bg.endPreview()" />
      </label>
    </div>
    <p v-if="veiled === 'light'" class="note" data-test="bg-color-veiled">낮 테마에서는 글이 잘 보이도록 색을 밝게 보여 드려요. 설정 › 시스템 설정에서 테마를 「자동」으로 바꾸면 고른 색 그대로 보여요.</p>
    <p v-else-if="veiled === 'dark'" class="note" data-test="bg-color-veiled">밤 테마에서는 글이 잘 보이도록 색을 어둡게 보여 드려요. 설정 › 시스템 설정에서 테마를 「자동」으로 바꾸면 고른 색 그대로 보여요.</p>
    <div v-if="bg.current" class="bf">
      <div class="keep" role="group" aria-label="얼마나 둘까요">
        <button :class="{ on: bg.keep === 'today' }" :aria-pressed="bg.keep === 'today'" data-test="bg-keep-today" @click="bg.setKeep('today')">오늘만</button>
        <button :class="{ on: bg.keep === 'always' }" :aria-pressed="bg.keep === 'always'" data-test="bg-keep-always" @click="bg.setKeep('always')">계속 두기</button>
      </div>
      <div class="credit" data-test="bg-credit" data-no-i18n>
        <a class="ct" :href="bg.current.sourceUrl" target="_blank" rel="noopener noreferrer" data-test="bg-credit-title">{{ bg.current.title }}</a>
        <span class="cm">
          <a v-if="bg.current.authorUrl" class="au" :href="bg.current.authorUrl" target="_blank" rel="noopener noreferrer">{{ bg.current.author }}</a><span v-else class="au">{{ bg.current.author }}</span>
          <span class="dot">·</span><a v-if="bg.current.licenseUrl" :href="bg.current.licenseUrl" target="_blank" rel="noopener noreferrer" data-test="bg-credit-license">{{ bg.current.license }}</a><span v-else data-test="bg-credit-license">{{ bg.current.license }}</span>
          <span class="dot">·</span><a :href="bg.current.sourceUrl" target="_blank" rel="noopener noreferrer">{{ bg.current.sourceName }}</a>
        </span>
      </div>
    </div>
    <p v-if="failedNote" class="note" data-test="bg-failed">사진을 불러오지 못해 하늘을 보여 드려요.</p>
    <p v-else-if="bg.error" class="note" data-test="bg-error">{{ bg.error }}</p>
    <p v-else-if="bg.enabled && !bg.loading && bg.loadedKey && !bg.list.length" class="note" data-test="bg-empty">지금은 추천 사진을 가져오지 못했어요. 하늘은 그대로 고를 수 있어요.</p>
  </section>
</template>

<style scoped>
.bgp { margin-top: 14px; }
.bh { display: flex; align-items: center; gap: 8px; margin: 0 6px 10px; min-width: 0; }
.bh b { font-weight: 500; font-size: 15px; white-space: nowrap; }
.moods { margin-left: auto; display: flex; gap: 4px; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
.moods::-webkit-scrollbar { display: none; }
.chip { height: 26px; padding: 0 10px; border-radius: 13px; background: var(--cell-bg); color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; flex: none; transition: background-color .2s, color .2s; }
.chip.on { background: var(--ink); color: var(--ink-inverse); }
/* the strip scrolls sideways inside the panel (to its edges), never the page */
.strip { position: relative; display: flex; gap: 8px; overflow-x: auto; overflow-y: hidden; margin: 0 -16px; padding: 2px 16px 4px; scroll-snap-type: x proximity;
  scroll-padding: 0 16px; overscroll-behavior-x: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.strip::-webkit-scrollbar { display: none; }
.tile { flex: none; width: 92px; display: flex; flex-direction: column; gap: 6px; text-align: left; scroll-snap-align: start; color: var(--text-primary); }
.pic { position: relative; display: block; width: 92px; height: 62px; border-radius: 12px; overflow: hidden; background: var(--cell-bg);
  box-shadow: inset 0 0 0 1px var(--hairline); transition: box-shadow .2s; }
.pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tile.on .pic { box-shadow: 0 0 0 2px var(--ink), inset 0 0 0 1px var(--hairline); }
.lbl { font-size: 12px; line-height: 1.3; color: var(--text-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: keep-all; min-height: 2.6em; }
.tile.on .lbl { color: var(--text-primary); }
.skel .pic, .skel .lbl { background: linear-gradient(90deg, var(--cell-bg) 0%, var(--field-bg) 50%, var(--cell-bg) 100%); background-size: 200% 100%; animation: shimmer 1.6s linear infinite; }
.skel .lbl { height: 12px; min-height: 0; border-radius: 6px; width: 70%; }
/* 일러스트: its name over its tiles, like 「단색」's */
.arth { margin: 12px 6px 6px; }
.arth .sk { font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; }
/* 단색: the presets and 「다른 색」 in one row under the strip (it wraps rather than pushing the panel wider) */
.solids { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 12px 6px 0; min-width: 0; }
.solids .sk { font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; margin-right: 2px; }
.sw { flex: none; width: 26px; height: 26px; border-radius: 13px; box-shadow: inset 0 0 0 1px var(--hairline); transition: box-shadow .2s; }
.sw.on, .other.on .dot { box-shadow: 0 0 0 2px var(--ink), inset 0 0 0 1px var(--hairline); }
.other { position: relative; flex: none; display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px 0 4px; border-radius: 13px;
  background: var(--cell-bg); color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; cursor: pointer; }
.other.on { color: var(--text-primary); }
.other .dot { width: 18px; height: 18px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--hairline); transition: box-shadow .2s; }
.other .dot.any { background: conic-gradient(from 90deg, #e8a0a0, #e8d4a0, #a8d8a8, #a0c8e8, #c0a8e8, #e8a0a0); }
.other .native { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; opacity: 0; cursor: pointer; }
.other:has(.native:focus-visible) { outline: 2px solid var(--ink); outline-offset: 2px; }
/* under the strip: how long it stays, then the chosen photo's credit across the panel */
.bf { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin: 10px 6px 0; min-width: 0; }
.bf .credit { align-self: stretch; }
.keep { flex: none; display: inline-flex; padding: 2px; border-radius: 15px; background: var(--cell-bg); }
.keep button { height: 26px; padding: 0 10px; border-radius: 13px; font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; }
.keep button.on { background: var(--ink); color: var(--ink-inverse); }
/* the credit: the title on one line, then author · license · source (the author gives way first — the license and the source
   always show) */
.credit { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; font-size: 11.5px; line-height: 1.4; color: var(--text-secondary); }
.credit a { color: var(--text-secondary); text-decoration: none; }
.credit a:hover { text-decoration: underline; }
.credit .ct { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.credit .cm { display: flex; min-width: 0; white-space: nowrap; }
.credit .cm > * { flex: none; }
.credit .cm .au { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.credit .dot { margin: 0 4px; }
.note { margin: 8px 6px 0; font-size: 12.5px; color: var(--text-tertiary); }
@media (prefers-reduced-motion: reduce) { .skel .pic, .skel .lbl { animation: none; } }
</style>

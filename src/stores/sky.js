import { defineStore } from 'pinia'
import { sunPosition, moonPhase } from '../sky/solar.js'
import { computePalette, conditionProfile } from '../sky/palette.js'
import { locate, weather, savePlace, preciseLocation } from '../sky/weather.js'
import { themeFor } from '../sky/solid.js'
import { near } from '../appWindow.js'

// Owns place, weather, the (optionally simulated) clock and the resulting palette.
// Also flips <html data-theme> between light and dark with the sun (or, in 「자동」, with a solid background colour's luminance).
export const useSky = defineStore('sky', {
  state: () => ({
    place: null,
    wx: null,
    simHour: null,          // number 0..24 to preview another time of day
    themePref: 'auto',      // auto | light | dark
    solid: null,            // '#rrggbb': a solid colour drawn in place of the sky (Home's 「오늘의 배경」, App.vue)
    top: null,              // '#rrggbb': the sky's top edge as drawn (sky/SkyCanvas.vue samples it) — the window's colour (src/appWindow.js)
    // the chosen photo or colour (sky/PhotoBackdrop.vue) has come in over the whole window: the sky under it is not drawn (sky/SkyCanvas.vue)
    covered: false,
    // document editors open (an IeumOffice · ArtCraft frame — beside the chat, a folder's preview …): the sky keeps its picture (sky/SkyCanvas.vue)
    holds: 0,
    now: new Date(),
  }),
  getters: {
    clock(s) {
      if (s.simHour == null) return s.now
      const d = new Date(s.now)
      d.setHours(Math.floor(s.simHour), Math.round((s.simHour % 1) * 60), 0, 0)
      return d
    },
    sun() {
      const p = this.place || { lat: 37.57, lon: 126.98 }
      return sunPosition(this.clock, p.lat, p.lon)
    },
    // the sun the sky is drawn with: the real one, unless the person chose a theme the hour disagrees with. A light theme while the sun
    // is low (night, dawn, dusk — the top of the sky already dark) draws a morning sky, a dark theme by day a night sky — the page's
    // titles sit on the sky with the chosen theme's ink, so the sky has to match it (11-27: 「계정」 · 「영업 자료」 dark on the night
    // sky). Its direction is set too (morning sun to the east-southeast, evening to the west-southwest, about where the real one is when
    // the swap ends): the real one would put a glow at the screen's edge, sweep it across at solar midnight, or the moon behind titles.
    shownSun() {
      const s = this.sun
      if (this.themePref === 'light' && s.altitude < 10) return { ...s, altitude: 20, azimuth: 120 }
      if (this.themePref === 'dark' && s.altitude > -6) return { ...s, altitude: -14, azimuth: 250 }
      return s
    },
    palette() {
      return computePalette({
        altitude: this.shownSun.altitude,
        cloudCover: this.wx?.cloud ?? 25,
        weatherCode: this.wx?.code ?? 1,
        moon: moonPhase(this.clock),
      })
    },
    isDay() {
      if (this.themePref !== 'auto') return this.themePref === 'light'
      // a solid colour in place of the sky: the theme whose ink reads on it (sky/solid.js — its luminance, not the sun)
      if (this.solid) return themeFor(this.solid) === 'light'
      return this.palette.isDay
    },
    condition() { return conditionProfile(this.wx?.code).label },
  },
  actions: {
    async init() {
      const qs = new URLSearchParams(location.search)
      if (qs.has('hour')) this.simHour = Number(qs.get('hour'))
      try { this.themePref = localStorage.getItem('pgpt-pro-theme') || 'auto' } catch { /* ignore */ }
      // the chosen theme's ink at once, with its sky (the place only moves the sun; looking it up may take a while)
      this.applyTheme()
      this.place = await locate()
      this.refresh()
      setInterval(() => { this.now = new Date(); this.applyTheme() }, 30000)
      setInterval(() => this.refresh(), 15 * 60000)
      this.applyTheme()
    },
    async refresh() {
      try { this.wx = await weather(this.place) } catch { /* keep last */ }
    },
    async sharePrecise() {
      this.place = await preciseLocation()
      savePlace(this.place)
      await this.refresh()
    },
    setTheme(pref) {
      this.themePref = pref
      try { localStorage.setItem('pgpt-pro-theme', pref) } catch { /* ignore */ }
      this.applyTheme()
    },
    setSim(h) { this.simHour = h; this.applyTheme() },
    // the solid colour the backdrop draws over the sky (null: the sky or a photo) — in 「자동」 it picks the theme
    setSolid(hex) {
      if ((hex || null) === this.solid) return
      this.solid = hex || null
      this.applyTheme()
    },
    setCovered(on) {
      if (!!on !== this.covered) this.covered = !!on
    },
    // an open document editor holds the sky still while it is open → the release (once)
    hold() {
      this.holds++
      let done = false
      return () => { if (!done) { done = true; this.holds = Math.max(0, this.holds - 1) } }
    },
    // the sky canvas's sample of its top edge (only a change a person would see: the sky drifts a little every frame)
    setTop(hex) {
      if (hex && !near(hex, this.top)) this.top = hex
    },
    applyTheme() {
      const t = this.isDay ? 'light' : 'dark'
      document.documentElement.dataset.theme = t
    },
  },
})

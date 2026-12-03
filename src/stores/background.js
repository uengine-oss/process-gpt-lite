import { defineStore } from 'pinia'
import { api } from '../api.js'
import { useApp } from './app.js'
import { useSky } from './sky.js'
import { normHex } from '../sky/solid.js'

// 오늘의 배경 사진 (server lib/background): the day's photo candidates for Home's date · weather panel, and this person's choice.
// The choice lives on the server (pro_profile.background) so the phone, the desktop app and the web show the same; GET /api/me
// brings it at boot. Tapping a candidate shows it at once (preview) and then saves it; the sky is the default and the fallback.
// The choice is a photo ({photo, keep, day}) or a solid colour ({color} — sky/solid.js draws it, and in 「자동」 it picks the theme);
// a colour stays until changed, and the company's switch for internet photos does not touch it (nothing is fetched for it).

// the person's own calendar date ('YYYY-MM-DD', their time zone)
export const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// the photo a saved choice shows today, or null for the sky — the same rule as the server's (lib/background/prefs.js activePhoto)
export function activePhoto(pref, today) {
  if (!pref?.photo) return null
  if (pref.keep === 'always') return pref.photo
  return pref.day && pref.day === today ? pref.photo : null
}
// the solid colour a saved choice shows, or null — the same rule as the server's (lib/background/prefs.js activeColor)
export const activeColor = (pref) => normHex(pref?.color)
export const MOODS = [
  { key: 'calm', label: '차분' }, { key: 'warm', label: '따뜻' }, { key: 'cool', label: '시원' }, { key: 'lively', label: '활기' },
]

export const useBackground = defineStore('background', {
  state: () => ({
    owner: null, // whose choice this is (the signed-in person's id)
    pref: null, // {photo, keep, day} as saved
    preview: null, // a photo just tapped, shown before the save comes back
    previewColor: null, // a colour the native picker is on (while it is open), shown before it is chosen
    prefVer: 0, // bumped by every choice made here: an answer asked before it does not put the old choice back
    list: [], // the day's candidates (photos; the sky is the strip's first tile)
    day: null, // {date, term {name, start, today, next}, season {name}, part, weather}
    mood: null,
    keep: 'today', // for the next pick, and the current one's switch
    loading: false,
    loadedKey: '',
    loadingKey: '',
    again: false,
    error: '',
    failed: {}, // photo id -> true: its picture did not load (the sky stays)
  }),
  getters: {
    // the company's switch (Settings › 시스템 설정): GET /api/me features.background
    enabled() { return useApp().me?.features?.background !== false },
    // (sky.now ticks every 30s: midnight ends a "today only" choice while the page stays open)
    today() { return localDate(useSky().now) },
    saved() { return activePhoto(this.pref, this.today) },
    // the solid colour in place of the sky (null: none) — the picker's live colour, else the saved one (a photo being saved hides it)
    color() {
      if (this.previewColor) return this.previewColor
      return this.preview ? null : activeColor(this.pref)
    },
    // the photo the strip marks as chosen
    current() { return this.enabled && !this.color ? this.preview || this.saved : null },
    // what the background shows (null: the sky)
    photo() { const p = this.current; return p && !this.failed[p.id] ? p : null },
  },
  actions: {
    init(me) {
      this.owner = me?.user?.id || null
      this.pref = me?.profile?.background || null
      this.keep = this.pref?.keep || 'today'
    },
    clear() { this.$reset() },
    // the day's candidates for now: the date, the hour, the sun's altitude and the weather of the sky the screen draws
    async load({ force = false } = {}) {
      const sky = useSky()
      const now = new Date()
      const params = {
        date: this.today, hour: now.getHours(), alt: Math.round(sky.sun?.altitude ?? 30),
        wx: sky.wx?.code ?? '', mood: this.mood || '',
      }
      const key = JSON.stringify(params)
      const ver = this.prefVer
      // (asked while an answer is on its way: asked again once it is here, if the question changed)
      if (this.loading) { if (force || key !== this.loadingKey) this.again = true; return }
      if (!force && key === this.loadedKey) return
      this.loading = true
      this.loadingKey = key
      this.error = ''
      try {
        const r = await api(`/background/today?${new URLSearchParams(params)}`)
        this.loadedKey = key
        this.day = r.day || null
        this.list = r.candidates || []
        if (!this.preview && ver === this.prefVer) { this.pref = r.pref ?? null; if (this.pref?.keep) this.keep = this.pref.keep }
        // the company turned it off since this page opened: follow at once
        const app = useApp()
        if (app.me && (r.enabled === false) !== (app.me.features?.background === false)) app.me = { ...app.me, features: { ...(app.me.features || {}), background: r.enabled !== false } }
      } catch (e) {
        this.error = e.message || '추천을 불러오지 못했어요.'
      } finally {
        this.loading = false
        if (this.again) { this.again = false; this.load() }
      }
    },
    async pick(photo) {
      if (!photo) return this.toSky()
      const before = this.pref
      this.prefVer++
      this.preview = photo
      this.previewColor = null
      this.error = ''
      const failed = { ...this.failed }
      delete failed[photo.id]
      this.failed = failed
      try {
        const r = await api('/background', { method: 'PUT', body: { photo, keep: this.keep, date: this.today } })
        this.pref = r.pref
      } catch (e) {
        this.pref = before
        this.error = e.message || '배경을 바꾸지 못했어요.'
      } finally {
        if (this.preview === photo) this.preview = null
      }
    },
    async toSky() {
      const before = this.pref
      this.prefVer++
      this.preview = null
      this.previewColor = null
      this.pref = null
      this.error = ''
      try { await api('/background', { method: 'DELETE' }) } catch (e) { this.pref = before; this.error = e.message || '하늘로 돌리지 못했어요.' }
    },
    // 「오늘만」 · 「계속」: for the photo shown now (saved again with the new choice), and for the next pick
    async setKeep(keep) {
      if (keep === this.keep) return
      this.keep = keep
      const p = this.saved
      if (!p) return
      try {
        const r = await api('/background', { method: 'PUT', body: { photo: p, keep, date: this.today } })
        this.pref = r.pref
      } catch (e) { this.error = e.message || '바꾸지 못했어요.' }
    },
    // a solid colour (a preset, or the native picker's colour once chosen): shown at once, then saved; a failed save puts the
    // previous choice back. Only the last of quick picks lands (an earlier answer does not overwrite a later colour).
    async pickColor(hex) {
      const color = normHex(hex)
      if (!color) return
      const before = this.pref
      const ver = ++this.prefVer
      this.preview = null
      this.previewColor = null
      this.pref = { color }
      this.error = ''
      try {
        const r = await api('/background', { method: 'PUT', body: { color } })
        if (ver === this.prefVer) this.pref = r.pref
      } catch (e) {
        if (ver === this.prefVer) { this.pref = before; this.error = e.message || '배경을 바꾸지 못했어요.' }
      }
    },
    // the native picker moving (its input events): the colour shows while it is open; closed without choosing, the saved one is back
    previewPick(hex) { this.previewColor = normHex(hex) },
    endPreview() { this.previewColor = null },
    setMood(m) {
      this.mood = this.mood === m ? null : m
      return this.load({ force: true })
    },
    // the picture did not load (the site is down, the file was removed): the sky stays, and the panel says so
    markFailed(id) { this.failed = { ...this.failed, [id]: true } },
  },
})

import { defineStore } from 'pinia'
import { toRaw } from 'vue'
import { api } from '../api.js'
import { useApp } from './app.js'
import { useSky } from './sky.js'
import { normHex } from '../sky/solid.js'
import { activeArt, artOf } from '../sky/illustrations.js'

// 오늘의 배경 사진 (server lib/background): the day's photo candidates for Home's date · weather panel, and this person's choice.
// The choice lives on the server (pro_profile.background) so the phone, the desktop app and the web show the same; GET /api/me
// brings it at boot. Tapping a candidate shows it at once (preview) and then saves it; the sky is the default and the fallback.
// The choice is a photo ({photo, keep, day}) or a solid colour ({color} — sky/solid.js draws it, and in 「자동」 it picks the theme);
// a colour stays until changed, and the company's switch for internet photos does not touch it (nothing is fetched for it).
// Or one of Lite's illustrations ({illustration} — sky/illustrations.js, a day and a night picture drawn in the browser): like a colour,
// it stays until changed and the company's switch does not touch it; the theme shows its picture (PhotoBackdrop.vue).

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
// the illustration a saved choice shows (its name), or null — the same rule as the server's (lib/background/prefs.js activeArt)
export { activeArt }
// Saving a choice: one request at a time, and only the newest waiting — every choice replaces the whole saved value, so the last one
// is all that matters, and two at once could land on the server the other way round (Safari's colour panel sends a choice per step).
// writes: store → {busy, next: {req, resolve}}. Each answers {ok, pref} · {ok: false, error} · {skipped} (a newer choice took its place).
// A save that hangs (a phone on a bad line) would hold every later choice behind it, so each one gives up after SAVE_MS — long
// enough for api()'s own waits when the server cannot check the sign-in (1.5 + 3 + 4.5 + 6 s) — and fails like any other.
const SAVE_MS = 30000
const writes = new WeakMap()
// the same photo object (the store holds a reactive copy of what was tapped)
const same = (a, b) => !!a && toRaw(a) === toRaw(b)
function enqueue(store, req) {
  let q = writes.get(store)
  if (!q) writes.set(store, (q = { busy: false, next: null }))
  return new Promise((resolve) => {
    q.next?.resolve({ skipped: true })
    q.next = { req, resolve }
    if (!q.busy) drain(store, q)
  })
}
async function drain(store, q) {
  q.busy = true
  store.saving = true
  while (q.next) {
    const { req, resolve } = q.next
    q.next = null
    try {
      const r = await api('/background', { ...req, signal: AbortSignal.timeout(SAVE_MS) })
      // what the server has now: what a failed choice after it goes back to
      store.confirmed = r?.pref ?? null
      resolve({ ok: true, pref: r?.pref ?? null })
    } catch (error) { resolve({ ok: false, error }) }
  }
  q.busy = false
  store.saving = false
}
export const MOODS = [
  { key: 'calm', label: '차분' }, { key: 'warm', label: '따뜻' }, { key: 'cool', label: '시원' }, { key: 'lively', label: '활기' },
]

export const useBackground = defineStore('background', {
  state: () => ({
    owner: null, // whose choice this is (the signed-in person's id)
    pref: null, // {photo, keep, day}, {color} or {illustration} as shown (a colour or an illustration picked is here before the server has it)
    confirmed: null, // the choice the server last confirmed: what a failed save goes back to
    saving: false, // a choice is on its way to the server (an answer read meanwhile may be older than it)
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
    // the illustration in place of the sky (its name; null: none) — a photo being saved or a colour the picker is on hides it
    art() {
      if (this.preview || this.previewColor) return null
      return activeArt(this.pref)
    },
    // the photos the strip offers: none while the company has internet photos off (turned off while this page is open, too)
    tiles() { return this.enabled ? this.list : [] },
    // the photo the strip marks as chosen
    current() { return this.enabled && !this.color ? this.preview || this.saved : null },
    // what the background shows (null: the sky)
    photo() { const p = this.current; return p && !this.failed[p.id] ? p : null },
  },
  actions: {
    init(me) {
      this.owner = me?.user?.id || null
      this.pref = me?.profile?.background || null
      this.confirmed = this.pref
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
      const quiet = !this.saving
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
        // (only an answer read with no choice made or on its way since: else it may be older than the choice)
        if (!this.preview && ver === this.prefVer && quiet && !this.saving) {
          this.pref = r.pref ?? null
          this.confirmed = this.pref
          if (this.pref?.keep) this.keep = this.pref.keep
        }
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
      const ver = ++this.prefVer
      this.preview = photo
      this.previewColor = null
      this.error = ''
      const failed = { ...this.failed }
      delete failed[photo.id]
      this.failed = failed
      const r = await enqueue(this, { method: 'PUT', body: { photo, keep: this.keep, date: this.today } })
      if (ver === this.prefVer) {
        this.settle(r, '배경을 바꾸지 못했어요.')
        // (only the newest choice ends the preview: the same photo tapped again is still on its way)
        if (same(this.preview, photo)) this.preview = null
      }
    },
    async toSky() {
      const ver = ++this.prefVer
      this.preview = null
      this.previewColor = null
      this.pref = null
      this.error = ''
      const r = await enqueue(this, { method: 'DELETE' })
      if (ver === this.prefVer) this.settle(r, '하늘로 돌리지 못했어요.')
    },
    // 「오늘만」 · 「계속」: for the photo shown now (saved again with the new choice), and for the next pick
    async setKeep(keep) {
      if (keep === this.keep) return
      const before = this.keep
      this.keep = keep
      // (the photo just tapped and still on its way counts: else its save would be replaced by the old photo's)
      const p = this.preview || this.saved
      if (!p) return
      const ver = ++this.prefVer
      const r = await enqueue(this, { method: 'PUT', body: { photo: p, keep, date: this.today } })
      if (ver !== this.prefVer) return
      this.settle(r, '바꾸지 못했어요.')
      if (r.ok === false) this.keep = this.confirmed?.keep || before
      if (same(this.preview, p)) this.preview = null
    },
    // a solid colour (a preset, or the native picker's colour once chosen): shown at once, then saved; a failed save goes back to
    // what the server has. Quick picks: one save at a time and only the newest waiting, so the server ends with the last colour.
    async pickColor(hex) {
      const color = normHex(hex)
      if (!color) return
      const ver = ++this.prefVer
      this.preview = null
      this.previewColor = null
      this.pref = { color }
      this.error = ''
      const r = await enqueue(this, { method: 'PUT', body: { color } })
      if (ver === this.prefVer) this.settle(r, '배경을 바꾸지 못했어요.')
    },
    // one of Lite's illustrations: shown at once, then saved; a failed save goes back to what the server has (like a colour)
    async pickArt(id) {
      if (!artOf(id)) return
      const ver = ++this.prefVer
      this.preview = null
      this.previewColor = null
      this.pref = { illustration: id }
      this.error = ''
      const r = await enqueue(this, { method: 'PUT', body: { illustration: id } })
      if (ver === this.prefVer) this.settle(r, '배경을 바꾸지 못했어요.')
    },
    // the answer to the newest choice: the server's copy, or — failed — back to what the server last confirmed, said in one line
    settle(r, why) {
      if (r.skipped) return
      if (r.ok) { this.pref = r.pref; return }
      this.pref = this.confirmed
      // (a save that gave up after SAVE_MS says the plain line, not the browser's English)
      this.error = (r.error?.name === 'TimeoutError' ? '' : r.error?.message) || why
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

// The sound or video that is playing belongs to the app, not to the room it started in (change media-mini-player-across-menus — 2026-12-20 PO
// on a tablet, a NotebookLM audio overview at 16:01 / 29:27 in a project's room: 「다른 메뉴에 들어가도 플레이하던 미디어는 창안의창으로 유지해
// 플레이해준다」). The player in a conversation (components/MediaPreview.vue — the AI chat's file card and a messenger room's file) makes its
// own <audio> · <video> element and hands it here when it starts playing. When the conversation goes away (another menu, another room, the
// messenger closed) a playing element is not destroyed: it is moved, still playing, into the floating mini player (components/MiniPlayer.vue).
// Back in the conversation, its player takes the same element back — the same position, no gap in the sound (a media element moved within
// one task keeps playing: the HTML 「pause if removed」 steps wait for a stable state and see it in a document again).
// One plays at a time: a new one started (in place or in the viewer) stops the last; a parked one is let go.
// A sound left paused is not parked: its place is remembered, and its player starts there next time (in memory only).
// Kept free of the DOM's globals except what it is given, so it is tested without a browser (server/test/mediaDock.test.js).
import { reactive, markRaw } from 'vue'

const KEEP_PLACES = 30
// (a place this close to the start or the end is not worth remembering)
const EDGE_S = 2

// key of one player: where it is and which file — a chat message's file, a room message's file
export const mediaKey = (origin, name) => (origin?.msgId ? `${origin.kind || 'chat'}:${origin.msgId}:${name || ''}` : '')

export function createMediaDock({ session = null } = {}) {
  // cur: the one sound or video of the app — {key, kind, name, origin, el, inPlace, playing, time, duration, ended}; null when none
  const state = reactive({ cur: null })
  const places = new Map()
  // where a parked element waits: set by the mini player (a function (el, kind) → its host element); a hidden spot before it is mounted
  let parkAt = null
  const wired = new WeakSet()

  const remember = (key, el) => {
    if (!key || !el) return
    const t = Number(el.currentTime) || 0
    const d = Number(el.duration) || 0
    places.delete(key)
    if (t > EDGE_S && !el.ended && !(d && d - t < EDGE_S)) {
      places.set(key, t)
      while (places.size > KEEP_PLACES) places.delete(places.keys().next().value)
    }
  }
  // an element no one shows any more: quiet, and its download stopped
  const release = (el) => {
    if (!el) return
    try { el.pause() } catch { /* already gone */ }
    el.remove?.()
    try { el.removeAttribute?.('src'); el.load?.() } catch { /* nothing to stop */ }
  }
  // the element's own events keep the mini player's controls true (whichever element is the app's now)
  function wire(el) {
    if (wired.has(el)) return
    wired.add(el)
    const sync = () => {
      const c = state.cur
      if (!c || c.el !== el) return
      c.playing = !el.paused && !el.ended
      c.ended = !!el.ended
      c.time = Number(el.currentTime) || 0
      c.duration = Number.isFinite(el.duration) ? el.duration : 0
      // (the last place it was heard at — a failing address may reset the element's own time before the error is said)
      if (el.currentTime > 0 && !el.error) c.heard = el.currentTime
      session?.position?.(c)
    }
    for (const ev of ['play', 'playing', 'pause', 'ended', 'timeupdate', 'durationchange', 'loadedmetadata', 'seeked']) el.addEventListener?.(ev, sync)
    // the address stopped answering (a signed link lasts about 15 minutes; a sound may be longer) while it plays in the mini player: it is said
    // there, and the conversation's player, when it is back, gives the element the fresh address and goes on from where it was
    el.addEventListener?.('error', () => {
      const c = state.cur
      if (!c || c.el !== el || !el.getAttribute?.('src')) return
      c.playing = false
      c.failedAt = Number(c.heard) || Number(el.currentTime) || c.time || 0
    })
  }

  const dock = {
    state,
    get cur() { return state.cur },
    // the mini player's host: fn(el, kind) puts the element where it shows (a video) or waits unseen (a sound)
    setPark(fn) { parkAt = fn },
    // a player started (its 'play'): it is the app's one now — the last one stops, a parked one is let go
    claim(el, { key, kind, name, origin } = {}) {
      if (!el || !key) return
      const was = state.cur
      // (the same one again: played on after a pause, here or in the mini player)
      if (was && was.el === el) return
      if (was) {
        remember(was.key, was.el)
        try { was.el.pause() } catch { /* gone */ }
        if (!was.inPlace) release(was.el)
      }
      wire(el)
      places.delete(key)
      state.cur = { key, kind, name, origin: origin || null, el: markRaw(el), inPlace: true, playing: !el.paused, time: Number(el.currentTime) || 0,
        duration: Number.isFinite(el.duration) ? el.duration : 0, ended: false }
      session?.set?.(state.cur, dock)
    },
    // a player coming onto the screen: the app's element when it is this one (still playing, or paused in the mini player)
    take(key) {
      const c = state.cur
      if (!key || !c || c.key !== key) return null
      c.inPlace = true
      return c.el
    },
    // the app's element failed while parked and a player has taken it back: the second to go on from — and it is mended (null: it did not fail)
    mend(el) {
      const c = state.cur
      if (!c || c.el !== el || c.failedAt == null) return null
      const at = c.failedAt
      c.failedAt = null
      return at
    },
    // where a fresh player of this file starts (a sound left paused there earlier): seconds, 0 for the start
    placeOf(key) { return places.get(key) || 0 },
    // a player going off the screen: a playing element goes on in the mini player; any other is let go (its place remembered)
    leave(el, key) {
      const c = state.cur
      if (c && c.el === el) {
        if (!el.paused && !el.ended) {
          c.inPlace = false
          if (parkAt) parkAt(el, c.kind)
          return 'parked'
        }
        remember(c.key, el)
        state.cur = null
        session?.clear?.()
        release(el)
        return 'stopped'
      }
      remember(key, el)
      release(el)
      return 'released'
    },
    // a player whose element failed (or whose kind changed): let it go, whatever it was
    drop(el) {
      if (state.cur?.el === el) { state.cur = null; session?.clear?.() }
      release(el)
    },
    // the mini player's ✕: stopped and gone (its place remembered for the next time its conversation shows it)
    close() {
      const c = state.cur
      if (!c) return
      remember(c.key, c.el)
      state.cur = null
      session?.clear?.()
      if (c.inPlace) { try { c.el.pause() } catch { /* gone */ } } else release(c.el)
    },
    toggle() {
      const el = state.cur?.el
      if (!el) return
      if (el.paused || el.ended) return el.play?.()
      el.pause()
    },
    seek(t) {
      const c = state.cur
      if (!c || !Number.isFinite(t)) return
      const d = Number.isFinite(c.el.duration) ? c.el.duration : 0
      c.el.currentTime = Math.max(0, d ? Math.min(t, d) : t)
      c.time = c.el.currentTime
    },
    // something else plays (the viewer's player): the app's one stops, staying where it is
    pauseOthers(el) {
      const c = state.cur
      if (c && c.el !== el && !c.el.paused) c.el.pause()
    },
  }
  // whatever else of the page plays (the viewer's player, a player without a key, a media key on the parked one): one at a time, on every path
  dock.exclusive = (doc) => {
    if (!doc?.addEventListener) return () => {}
    const on = (e) => {
      const t = e.target
      if (!t || (t.tagName !== 'AUDIO' && t.tagName !== 'VIDEO')) return
      const c = state.cur
      if (c && c.el === t) {
        for (const o of doc.querySelectorAll('audio, video')) if (o !== t && !o.paused) o.pause()
      } else dock.pauseOthers(t)
    }
    doc.addEventListener('play', on, true)
    return () => doc.removeEventListener('play', on, true)
  }
  return dock
}

// The phone's lock screen and the computer's media keys: the file name only (never the project or room name — others can see a lock screen) and play · pause · ±10 s · seek, where the browser has a media session
// (Chrome and an installed app; the Android app's WebView shows no media notification — a native media session is for later)
export function mediaSessionOf(nav = typeof navigator !== 'undefined' ? navigator : null, Meta = typeof MediaMetadata !== 'undefined' ? MediaMetadata : null) {
  const ms = nav?.mediaSession
  if (!ms || !Meta) return null
  const act = (name, fn) => { try { ms.setActionHandler(name, fn) } catch { /* not this action here */ } }
  return {
    set(c, dock) {
      try { ms.metadata = new Meta({ title: c.name || '', artist: 'Process GPT Lite', album: '' }) } catch { /* none */ }
      act('play', () => c.el.play?.())
      act('pause', () => c.el.pause())
      act('seekbackward', (d) => dock.seek((c.el.currentTime || 0) - (d?.seekOffset || 10)))
      act('seekforward', (d) => dock.seek((c.el.currentTime || 0) + (d?.seekOffset || 10)))
      act('seekto', (d) => { if (Number.isFinite(d?.seekTime)) dock.seek(d.seekTime) })
      act('stop', () => dock.close())
    },
    position(c) {
      if (!c.duration || !Number.isFinite(c.duration)) return
      try { ms.setPositionState?.({ duration: c.duration, position: Math.min(c.time, c.duration), playbackRate: c.el.playbackRate || 1 }) } catch { /* none */ }
    },
    clear() {
      try { ms.metadata = null } catch { /* none */ }
      for (const a of ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'stop']) act(a, null)
    },
  }
}

// the app's one (main.js has one page; a test makes its own with createMediaDock)
export const mediaDock = createMediaDock({ session: mediaSessionOf() })

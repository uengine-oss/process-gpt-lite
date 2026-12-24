// The sky holds still while a view that changes by itself is on the screen (change browser-late-menu-flicker, 2026-12-20 녹화 「왜 이렇게
// 깜빡거리니」): the live view of a browser task is a picture that changes about three times a second, and the sky drawn on every frame under
// it makes each glass layer of the page (top bar · composer · bubbles) redo its blur every frame — what flickers on macOS at 120 Hz
// (sky/skyFrames.js). `on` is a ref or getter; the hold is let go when it turns false and when the component goes.
import { watch, onBeforeUnmount } from 'vue'
import { useSky } from '../stores/sky.js'

export function useSkyHold(on) {
  const sky = useSky()
  let release = null
  const stop = watch(on, (v) => {
    if (v && !release) release = sky.hold()
    else if (!v && release) { release(); release = null }
  }, { immediate: true })
  onBeforeUnmount(() => { stop(); if (release) { release(); release = null } })
}

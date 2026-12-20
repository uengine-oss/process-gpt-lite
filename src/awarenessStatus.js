// 상시 상황인식, where the person sees it (change awareness-discoverable, 2026-12-19 recording 「상시 상황인지가 어떻게 되는지 모르겠네요」 ·
// 「어딘가 뜨든지 해야 될 거 같은데」): the app's own state, read through the bridge (window.AndroidBridge.awarenessSupport — the same
// bridge src/androidAwareness.js uses for the clues), for
//   · the profile sheet's row 「상시 상황인식 · 듣는 중」 (SettingsSheet.vue) and the dot on the top bar's avatar (TopBar.vue)
//   · Home's card (AwarenessCard.vue): once, after signing in in the app, 「상시 상황인식을 켜 볼까요?」; while it is on, its state and what
//     makes a 「상황」 card when none is there yet
// Each opens the app's own 「상시 상황인식」 settings (on · off, the models, the recent clues). The state is the app's structured one
// (state · reason · the app's own line), never read from words. Outside the app nothing here shows.
import { reactive } from 'vue'
import { hasAwareness } from './androidAwareness.js'

const bridgeOf = (w = typeof window !== 'undefined' ? window : null) => w?.AndroidBridge || null

export const awareness = reactive({ app: false, supported: false, on: false, state: 'off', reason: '', detail: '', pending: 0 })

/** the app's answer ({awareness, supported, on, state, reason, detail, pending}) → the fields above; outside the app: app false */
export function readAwareness(bridge = bridgeOf()) {
  if (!hasAwareness(bridge) || typeof bridge.awarenessSupport !== 'function') return { app: false, supported: false, on: false, state: 'off', reason: '', detail: '', pending: 0 }
  let j = {}
  try { j = JSON.parse(bridge.awarenessSupport() || '{}') || {} } catch { j = {} }
  const on = !!j.on
  return { app: true, supported: j.supported !== false, on, state: on ? String(j.state || 'starting') : 'off', reason: String(j.reason || ''),
    detail: String(j.detail || '').slice(0, 160), pending: Number(j.pending) || 0 }
}

// short words for the state — from the app's state and reason (its own codes), never from its sentence
const REST = { call: '통화 중이라 쉬는 중', hot: '휴대폰이 뜨거워 쉬는 중', battery: '배터리가 없어 쉬는 중', 'mic-busy': '다른 앱이 마이크를 써서 쉬는 중', resume: '다시 켜기를 기다리는 중' }
/** → { tone: 'live' | 'wait' | 'rest' | 'off' | 'error', label } */
export function stateOf(a) {
  if (!a?.on) return { tone: 'off', label: '꺼짐' }
  if (a.state === 'listening') return { tone: 'live', label: '듣는 중' }
  if (a.state === 'deferred' && a.reason === 'models') return { tone: 'wait', label: '모델 받는 중' }
  if (a.state === 'deferred') return { tone: 'wait', label: '받아쓰기를 미루는 중' }
  if (a.state === 'paused') return { tone: 'rest', label: REST[a.reason] || '쉬는 중' }
  if (a.state === 'error') return { tone: 'error', label: '멈춤 — 끄고 다시 켜 주세요' }
  return { tone: 'wait', label: '시작하는 중' }
}

/** reads now, and every few seconds while the page is in front (the app's state changes on its own: a call, the models); → stop() */
let timer = null
export function watchAwareness(ms = 4000, bridge = bridgeOf()) {
  const read = () => Object.assign(awareness, readAwareness(bridge))
  read()
  if (!awareness.app || timer || typeof window === 'undefined') return () => {}
  timer = setInterval(() => { if (document.visibilityState === 'visible') read() }, ms)
  document.addEventListener('visibilitychange', read)
  return () => { clearInterval(timer); timer = null; document.removeEventListener('visibilitychange', read) }
}

// ---- 「상시 상황인식을 켜 볼까요?」 — once per person on this device ----
const OFFER = 'pgl-aw-offer'
const storeOf = () => { try { return window.localStorage } catch { return null } }
/** whether Home offers it: in the app, the phone can, it is off, and this person has not answered here */
export function offerHere(a, user, store = storeOf()) {
  if (!a?.app || !a.supported || a.on || !user) return false
  try { return !JSON.parse(store.getItem(OFFER) || '{}')[user] } catch { return true }
}
/** the answer: 'open' (went to the settings) · 'no' — never asked again for this person here */
export function answerOffer(user, how, store = storeOf(), now = Date.now()) {
  if (!user) return
  try { const m = JSON.parse(store.getItem(OFFER) || '{}'); m[user] = { how, at: now }; store.setItem(OFFER, JSON.stringify(m)) } catch { /* asked again */ }
}

// (tests only)
export const _reset = () => { if (timer) clearInterval(timer); timer = null; Object.assign(awareness, readAwareness(null)) }

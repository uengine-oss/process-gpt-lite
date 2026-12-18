// 상시 상황인식 in the Android app (server lib/awareness.js): the phone listens, transcribes and judges on the phone itself and keeps the
// clues it judged until this page gives them to the server — the app holds no sign-in of its own (as for the strong alarm,
// src/androidAlarm.js). Through window.AndroidBridge:
//   pendingClues(user) → the clues waiting for this server and the person signed in here (JSON — the app keeps whose each clue is: another
//                       server's or another person's are never handed over) · cluesSent(ids, user) → the ones the server took are forgotten there
//   setAwarenessSkill(json) → the company's criteria (GET /api/awareness/skill), once per page session
//   openAwarenessSettings() → the app's own 「상시 상황인식」 settings (on · off, the models, what was heard)
// Only clues cross: never audio, never what was transcribed. Outside the app nothing here does anything.
// The functions take the bridge (and api) as arguments so the tests give fakes (server/test/androidAwareness.test.js).
const bridgeOf = (w = typeof window !== 'undefined' ? window : null) => w?.AndroidBridge || null

/** the app can listen (an app version with 상시 상황인식) */
export const hasAwareness = (bridge = bridgeOf()) => !!bridge && typeof bridge.pendingClues === 'function'

let inFlight = null
/** the phone's waiting clues of the signed-in person (`user` — the session's subject, src/api.js sessionUser) → the server (one request at a
 * time in a page); → the ids made into new Home cards. Nobody signed in: nothing is asked. */
export function syncClues(apiFn, bridge = bridgeOf(), user = null) {
  if (!hasAwareness(bridge) || !user) return Promise.resolve([])
  if (inFlight) return inFlight
  inFlight = (async () => {
    let list = []
    try { list = JSON.parse(bridge.pendingClues(String(user)) || '[]') } catch { list = [] }
    if (!Array.isArray(list) || !list.length) return []
    const r = await apiFn('/awareness/clues', { method: 'POST', body: { clues: list } })
    const done = Array.isArray(r?.done) ? r.done.map(String) : []
    // (only what the server answered for is forgotten on the phone: clues over the hour's cap — r.later — come again next time)
    if (done.length && typeof bridge.cluesSent === 'function') { try { bridge.cluesSent(JSON.stringify(done), String(user)) } catch { /* sent again next time; the server keeps one card */ } }
    return Array.isArray(r?.stored) ? r.stored.map(String) : []
  })().catch(() => []).finally(() => { inFlight = null })
  return inFlight
}

let skillGiven = false
/** the company's criteria for the phone, once per page session → the app's answer ("new" | "same" | "bad"), or null */
export async function pushSkill(apiFn, bridge = bridgeOf()) {
  if (!hasAwareness(bridge) || typeof bridge.setAwarenessSkill !== 'function' || skillGiven) return null
  skillGiven = true
  try { return bridge.setAwarenessSkill(JSON.stringify(await apiFn('/awareness/skill'))) } catch { skillGiven = false; return null }
}

export const canOpenAwarenessSettings = (bridge = bridgeOf()) => !!bridge && typeof bridge.openAwarenessSettings === 'function'
export function openAwarenessSettings(bridge = bridgeOf()) {
  try { if (canOpenAwarenessSettings(bridge)) bridge.openAwarenessSettings() } catch { /* nothing to open */ }
}

/** syncs when the page comes back in front and when the app says a clue was judged (window event pgl:awareness-clue); after(ids) runs when
 * new cards were made (the store reloads Home's notices); who() is the person signed in then. Once per page. */
let watching = false
export function watchClues(apiFn, after = () => {}, who = () => null) {
  if (watching || typeof window === 'undefined' || !hasAwareness()) return false
  watching = true
  const run = () => syncClues(apiFn, bridgeOf(), who()).then((ids) => { if (ids.length) after(ids) })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run() })
  window.addEventListener('pgl:awareness-clue', run)
  return true
}

// (tests only)
export const _reset = () => { inFlight = null; skillGiven = false; watching = false }

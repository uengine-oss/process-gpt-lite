// 강력 알람 in the Android app (server lib/alarms.js): the app's WebView gives the page window.AndroidBridge. A Home notice of type
// 'alarm_strong' is handed to it once per page session (raiseAlarm) — the app rings it full screen, over the lock screen, until the
// person presses 「받음」; the ids it was received for come back here (takeAcked) and each is dismissed on the server
// (POST /notifications/<id>/dismiss), which is how 「받음」 reaches every other device. Outside the app (a browser, the installed web
// app, the desktop app) nothing here does anything: the push keeps a strong alarm on screen instead (server lib/notify.js).
// The functions take the bridge (and api) as arguments so the tests give fakes (server/test/androidAlarm.test.js).
const raised = new Set() // ids handed to the app in this page session

// (also the 길 안내 bridge's way in — src/navLink.js)
export const bridgeOf = (w = typeof window !== 'undefined' ? window : null) => w?.AndroidBridge || null

/** the page runs inside the Android app (its bridge can raise an alarm) */
export function inAndroidApp(bridge = bridgeOf()) {
  return !!bridge && typeof bridge.raiseAlarm === 'function'
}

// 알림 급함 등급 (change notification-urgency-levels — server lib/noticeLevels.js): a notice's level is 아주 긴급 'urgent' · 보통 'normal' ·
// 참고 'info'. An urgent one rings as the strong alarm; a 보통 · 참고 one goes to the app's notifyNotice, which notifies or not by the
// person's choices there. A 상황 card (상시 상황인식) is handed to neither, whatever its level: the phone decided how to tell that clue
// when it judged it (android AwarenessService — a notification at the company's notifyUrgency, the alarm too only when the person chose
// 「울리기」), so handing it over again would tell it twice.
/** a card the phone itself made (상시 상황인식) */
export const fromPhone = (n) => n?.type === 'awareness'
/** a notice the app rings until 「받음」 */
export const ringsHere = (n) => !fromPhone(n) && (n?.type === 'alarm_strong' || n?.level === 'urgent')
const told = new Set() // ids handed to notifyNotice in this page session

/** each urgent notice not raised yet in this page session → the app's alarm; → the ids handed over */
export function raisePending(list, bridge = bridgeOf()) {
  if (!inAndroidApp(bridge)) return []
  const out = []
  for (const n of Array.isArray(list) ? list : []) {
    if (!ringsHere(n) || !n.id || raised.has(n.id)) continue
    raised.add(n.id)
    try { bridge.raiseAlarm(JSON.stringify({ id: n.id, title: n.title || '', text: n.text || '', url: n.url || null, level: 'strong' })) } catch { /* the app said no: the Home card stays */ }
    out.push(n.id)
  }
  return out
}

/** each other notice (보통 · 참고) not handed over yet in this page session → the app's notifyNotice (an app version with it); → the ids */
export function notifyPending(list, bridge = bridgeOf()) {
  if (!bridge || typeof bridge.notifyNotice !== 'function') return []
  const out = []
  for (const n of Array.isArray(list) ? list : []) {
    if (!n?.id || ringsHere(n) || fromPhone(n) || told.has(n.id)) continue
    told.add(n.id)
    const level = n.level === 'info' ? 'info' : 'normal'
    try { bridge.notifyNotice(JSON.stringify({ id: String(n.id), title: n.title || '', text: n.text || n.process || '', url: n.url || null, level })) } catch { /* the app said no */ }
    out.push(n.id)
  }
  return out
}

/** the ids the person received in the app → each dismissed on the server; → the ids dismissed */
export async function syncAcked(apiFn, bridge = bridgeOf()) {
  if (!bridge || typeof bridge.takeAcked !== 'function') return []
  let ids = []
  try { ids = JSON.parse(bridge.takeAcked() || '[]') } catch { ids = [] }
  const done = []
  for (const id of Array.isArray(ids) ? ids : []) {
    if (typeof id !== 'string' && typeof id !== 'number') continue
    try { await apiFn(`/notifications/${encodeURIComponent(id)}/dismiss`, { method: 'POST' }); done.push(String(id)) } catch { /* not reached the server: the Home card stays, and the app raises it again in its next page session */ }
  }
  return done
}

/** whether the app has its alarm settings screen */
export const canOpenAlarmSettings = (bridge = bridgeOf()) => !!bridge && typeof bridge.openAlarmSettings === 'function'
export function openAlarmSettings(bridge = bridgeOf()) {
  try { if (canOpenAlarmSettings(bridge)) bridge.openAlarmSettings() } catch { /* nothing to open */ }
}

/** syncs when the page comes back in front and when the app says a 「받음」 happened (window event pgl:alarm-acked); on load the store's
 * loader syncs before it raises anything (src/stores/app.js loadNotifications — an alarm received while the page was away is not raised
 * again). after(ids) runs when something was dismissed (the store reloads Home's notices). Once per page. */
let watching = false
export function watchAcks(apiFn, after = () => {}) {
  if (watching || typeof window === 'undefined' || !inAndroidApp()) return false
  watching = true
  const run = () => syncAcked(apiFn).then((ids) => { if (ids.length) after(ids) }).catch(() => {})
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run() })
  window.addEventListener('pgl:alarm-acked', run)
  return true
}

// (tests only)
export const _reset = () => { raised.clear(); told.clear(); watching = false }

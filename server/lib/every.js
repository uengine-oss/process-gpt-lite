// A job run every `ms` (a cleanup's PRO_*_SWEEP_* value): 0 — or anything not a positive number — never runs it, not even once at start;
// a period longer than a timer can hold (about 24.8 days) is waited out in steps instead of firing at once. The first run is `first` ms
// after the call. Timers do not keep the process alive. → stop()
const MAX = 2 ** 31 - 1
export function every(ms, fn, { first = 0 } = {}) {
  if (!(Number(ms) > 0)) return () => {}
  let timer = null, stopped = false
  const wait = (left, then) => { timer = setTimeout(() => (left > MAX ? wait(left - MAX, then) : then()), Math.min(left, MAX)); timer.unref?.() }
  const run = async () => {
    if (stopped) return
    try { await fn() } catch (e) { console.warn('[every]', String(e?.message || e).slice(0, 120)) }
    if (!stopped) wait(Number(ms), run)
  }
  wait(Math.max(0, Number(first) || 0), run)
  return () => { stopped = true; clearTimeout(timer) }
}

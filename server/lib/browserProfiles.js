// 사람별 서버 브라우저 프로필 비우기 (2026-11-30 사용자: 「500MB를 넘거나 30일 안쓰면 그래 그런 식으로 비우기 해주고 … 위의 값이 기본이고 시스템
// 환경 변수에서 다 설정도 할 수 있게」). A person's browser on this server keeps its profile on the data volume (browserServer.js PROFILES/<person>),
// shared with the folders and the apps. Chromium's HTTP cache is capped (LAUNCH_ARGS), but what sites keep for themselves — their caches,
// IndexedDB, service workers, compiled code — is not. A profile over PROFILE_MAX_MB, or not used for PROFILE_IDLE_DAYS, is emptied of all but
// what keeps the person signed in: the cookies (Default/Cookies · Default/Network), saved logins (Login Data · Web Data), the sites' small
// key-value store (Local Storage) and the preferences. A site that keeps its sign-in in IndexedDB asks to sign in again once.
// Never a profile whose browser is open (its SingletonLock held by a live process on this machine): those wait for the next sweep — every
// server start, then every PROFILE_SWEEP_HOURS. 0 for a number switches that rule off.
import fs from 'node:fs'
import path from 'node:path'

const num = (name, d) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) && v >= 0 ? v : d }
export const PROFILE_LIMITS = () => ({
  maxBytes: num('PRO_BROWSER_PROFILE_MAX_MB', 500) * 1024 * 1024,
  idleMs: num('PRO_BROWSER_PROFILE_IDLE_DAYS', 30) * 24 * 3600_000,
  everyMs: num('PRO_BROWSER_PROFILE_SWEEP_HOURS', 24) * 3600_000,
})
// what stays: at the top of a profile, and in its Default folder
export const KEEP_TOP = new Set(['Local State', 'Default', 'First Run', 'Last Version'])
export const KEEP_DEFAULT = new Set(['Cookies', 'Cookies-journal', 'Network', 'Login Data', 'Login Data-journal', 'Login Data For Account', 'Login Data For Account-journal',
  'Web Data', 'Web Data-journal', 'Local Storage', 'Preferences', 'Secure Preferences'])

// the bytes under a folder (links not followed)
export function sizeOf(p) {
  let n = 0
  const walk = (d) => {
    let list = []
    try { list = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
    for (const e of list) {
      const f = path.join(d, e.name)
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) walk(f)
      else { try { n += fs.lstatSync(f).size } catch { /* gone */ } }
    }
  }
  walk(p)
  return n
}
// when the profile was last used: the newest of the files Chromium writes whenever it runs
export function lastUsed(p) {
  let t = 0
  for (const f of ['Local State', 'Default/Preferences', 'Default/Cookies', 'Default/Network/Cookies']) {
    try { t = Math.max(t, fs.statSync(path.join(p, f)).mtimeMs) } catch { /* not there */ }
  }
  if (!t) { try { t = fs.statSync(p).mtimeMs } catch { /* gone */ } }
  return t
}
// everything but the sign-ins → bytes removed
export function slim(p) {
  const before = sizeOf(p)
  const drop = (dir, keep) => {
    let list = []
    try { list = fs.readdirSync(dir) } catch { return }
    for (const name of list) if (!keep.has(name)) fs.rmSync(path.join(dir, name), { recursive: true, force: true })
  }
  drop(p, KEEP_TOP)
  drop(path.join(p, 'Default'), KEEP_DEFAULT)
  return Math.max(0, before - sizeOf(p))
}

// dir: the profiles folder · isOpen(p): its browser is running · now · limits → [{id, why: 'size' | 'idle', freed}]
export function sweepProfiles({ dir, isOpen = () => false, now = Date.now(), limits = PROFILE_LIMITS() } = {}) {
  const out = []
  let names = []
  try { names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) } catch { return out }
  for (const id of names) {
    const p = path.join(dir, id)
    if (!fs.existsSync(path.join(p, 'Default'))) continue
    try {
      if (isOpen(p)) continue
      const idle = limits.idleMs > 0 && now - lastUsed(p) > limits.idleMs
      const big = !idle && limits.maxBytes > 0 && sizeOf(p) > limits.maxBytes
      if (!idle && !big) continue
      // (an idle profile emptied before has nothing left to free: not said again)
      const freed = slim(p)
      if (freed > 0) out.push({ id, why: idle ? 'idle' : 'size', freed })
    } catch (e) { console.warn('[browser] profile sweep', id.slice(0, 8), String(e.message).slice(0, 80)) }
  }
  if (out.length) console.log(`[browser] emptied ${out.length} browser profile(s) but their sign-ins: ${out.map((x) => `${x.id.slice(0, 8)} ${x.why} ${Math.round(x.freed / 1048576)}MB`).join(', ')}`)
  return out
}

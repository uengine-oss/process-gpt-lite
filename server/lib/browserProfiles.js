// 사람별 서버 브라우저 프로필 비우기 (2026-11-30 사용자: 「500MB를 넘거나 30일 안쓰면 그래 그런 식으로 비우기 해주고 … 위의 값이 기본이고 시스템
// 환경 변수에서 다 설정도 할 수 있게」). A person's browser on this server keeps its profile on the data volume (browserServer.js PROFILES/<person>),
// shared with the folders and the apps. Chromium's HTTP cache is capped (LAUNCH_ARGS), but what sites keep for themselves — their caches,
// IndexedDB, service workers, compiled code — is not. A profile over PROFILE_MAX_MB, or not used for PROFILE_IDLE_DAYS, is emptied of all but
// what keeps the person signed in: the cookies (Default/Cookies · Default/Network), saved logins (Login Data · Web Data), the sites' small
// key-value store (Local Storage) and the preferences. A site that keeps its sign-in in IndexedDB asks to sign in again once.
// Never a profile that may be open (isOpen — lib/browser.js: a browser of this server has it or is opening it, a Chromium on this machine
// runs on it, or a lock link is on it): those wait for the next look. Looked at on the server's start and every PROFILE_SWEEP_HOURS
// (index.js, lib/every.js); the files are walked asynchronously, a profile at a time, and the size count stops once past the limit.
import fs from 'node:fs'
import path from 'node:path'

const num = (name, d) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) && v >= 0 ? v : d }
export const PROFILE_LIMITS = () => ({
  maxBytes: Math.floor(num('PRO_BROWSER_PROFILE_MAX_MB', 500) * 1024 * 1024),
  idleMs: num('PRO_BROWSER_PROFILE_IDLE_DAYS', 30) * 24 * 3600_000,
  everyMs: num('PRO_BROWSER_PROFILE_SWEEP_HOURS', 24) * 3600_000,
})
// what stays: at the top of a profile, and in its Default folder
export const KEEP_TOP = new Set(['Local State', 'Default', 'First Run', 'Last Version'])
export const KEEP_DEFAULT = new Set(['Cookies', 'Cookies-journal', 'Network', 'Login Data', 'Login Data-journal', 'Login Data For Account', 'Login Data For Account-journal',
  'Web Data', 'Web Data-journal', 'Local Storage', 'Preferences', 'Secure Preferences'])

// the bytes under a folder (links not followed); past `stop` the count ends there
export async function sizeOf(p, stop = Infinity) {
  let n = 0
  const walk = async (d) => {
    let list = []
    try { list = await fs.promises.readdir(d, { withFileTypes: true }) } catch { return }
    for (const e of list) {
      if (n > stop) return
      const f = path.join(d, e.name)
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) await walk(f)
      else { try { n += (await fs.promises.lstat(f)).size } catch { /* gone */ } }
    }
  }
  await walk(p)
  return n
}
// when the profile was last used: the newest of the files Chromium writes whenever it runs
export async function lastUsed(p) {
  let t = 0
  for (const f of ['Local State', 'Default/Preferences', 'Default/Cookies', 'Default/Network/Cookies']) {
    try { t = Math.max(t, (await fs.promises.stat(path.join(p, f))).mtimeMs) } catch { /* not there */ }
  }
  if (!t) { try { t = (await fs.promises.stat(p)).mtimeMs } catch { /* gone */ } }
  return t
}
// the folders being emptied now → their work (browserServer.js launch() waits for it before a browser opens that folder)
export const EMPTYING = new Map()
export const emptied = (p) => EMPTYING.get(path.resolve(p)) || null

// everything but the sign-ins → the names removed
export async function slim(p) {
  const gone = []
  const drop = async (dir, keep, pre) => {
    let list = []
    try { list = await fs.promises.readdir(dir) } catch { return }
    for (const name of list) {
      if (keep.has(name)) continue
      await fs.promises.rm(path.join(dir, name), { recursive: true, force: true })
      gone.push(pre + name)
    }
  }
  await drop(p, KEEP_TOP, '')
  await drop(path.join(p, 'Default'), KEEP_DEFAULT, 'Default/')
  return gone
}

// dir: the profiles folder · isOpen(p): it may be open · now · limits → [{id, why: 'size' | 'idle', removed: [names]}]
export async function sweepProfiles({ dir, isOpen = () => true, now = Date.now(), limits = PROFILE_LIMITS() } = {}) {
  const out = []
  let names = []
  try { names = (await fs.promises.readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name) } catch { return out }
  for (const id of names) {
    const p = path.join(dir, id)
    try {
      if (!fs.existsSync(path.join(p, 'Default')) || isOpen(p)) continue
      const idle = limits.idleMs > 0 && now - await lastUsed(p) > limits.idleMs
      const big = !idle && limits.maxBytes > 0 && await sizeOf(p, limits.maxBytes) > limits.maxBytes
      if (!idle && !big) continue
      // (looked at again just before: a browser that opened it meanwhile keeps it whole)
      if (isOpen(p)) continue
      const job = slim(p)
      EMPTYING.set(path.resolve(p), job.catch(() => []))
      let removed
      try { removed = await job } finally { EMPTYING.delete(path.resolve(p)) }
      // (an idle profile emptied before has nothing left to remove: not said again)
      if (removed.length) out.push({ id, why: idle ? 'idle' : 'size', removed })
    } catch (e) { console.warn('[browser] profile sweep', id.slice(0, 8), String(e.message).slice(0, 80)) }
  }
  if (out.length) console.log(`[browser] emptied ${out.length} browser profile(s) but their sign-ins: ${out.map((x) => `${x.id.slice(0, 8)} (${x.why})`).join(', ')}`)
  return out
}

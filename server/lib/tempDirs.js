// Temporary folders this server makes for a moment (2026-11-30 사용자: 「그 파드 내에 브라우저 파드 내 파일들이 엄청 쌓일 수가 있는 문제가
// 있을 거야 그걸 어떤 식으로 주기적으로 가비지 컬렉션」): a file copied for a browser task to upload (pro-attach-), a room folder fetched
// from storage (pro-room-). Each is removed by whoever made it when it is done; one left behind — the server stopped in the middle, a path
// that forgot — goes in the sweep: on start and every SWEEP_MS, the folders with these names in this machine's temporary folder that no
// work of this process holds and that are older than OLDER_MS. Only this machine's own disk (nothing shared between servers is kept here).
// pro-speech-: a recording cut into parts for the server's transcription (lib/speechFile.js).
// pro-video-: an attached video while it is read (lib/videoRead.js).
// pro-azip-: a zip of a view's files made for its person to download, until its time passes (lib/artifactsZipJobs.js).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const PREFIXES = ['pro-attach-', 'pro-room-', 'pro-speech-', 'pro-azip-', 'pro-video-']
// (PRO_TEMP_KEEP_MINUTES · PRO_TEMP_SWEEP_MINUTES: how old a left folder must be, how often to look — 0 switches the periodic look off; the age is at least 10 minutes)
const num = (name, d) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) && v >= 0 ? v : d }
// (at least 10 minutes: a folder another process of this machine is still filling is never that young and gone)
export const OLDER_MS = Math.max(10, num('PRO_TEMP_KEEP_MINUTES', 60)) * 60_000
export const SWEEP_MS = num('PRO_TEMP_SWEEP_MINUTES', 30) * 60_000
const live = new Set()

// a new temporary folder held until drop(dir)
export async function makeTemp(prefix) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), prefix))
  live.add(dir)
  return dir
}
export async function dropTemp(dir) {
  live.delete(dir)
  await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {})
}
export const isLive = (dir) => live.has(dir)

// → how many folders were removed
export function sweepTemp({ dir = os.tmpdir(), prefixes = PREFIXES, olderMs = OLDER_MS, now = Date.now(), held = live } = {}) {
  let n = 0
  let names = []
  try { names = fs.readdirSync(dir) } catch { return 0 }
  for (const name of names) {
    if (!prefixes.some((p) => name.startsWith(p))) continue
    const p = path.join(dir, name)
    if (held.has(p)) continue
    try {
      const st = fs.lstatSync(p)
      if (!st.isDirectory() || now - st.mtimeMs < olderMs) continue
      fs.rmSync(p, { recursive: true, force: true })
      n++
    } catch { /* gone meanwhile, or not ours to remove */ }
  }
  if (n) console.log(`[temp] removed ${n} temporary folder(s) left behind`)
  return n
}

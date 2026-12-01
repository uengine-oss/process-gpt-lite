// The newest desktop app, so a page inside an older app can offer the new one — the page comes from the server, so even an app from before
// this offer (0.1.x) shows it. Read in the background and kept for hours: a look never waits for GitHub, and when GitHub cannot be reached
// there is simply no offer.
// Where the releases are: the desktop app's own repository (uengine-oss/process-gpt-lite-desktop, tags vX.Y.Z — from 0.2.8 on), and this
// repository's older ones (tags desktop-vX.Y.Z — up to 0.2.8; here a vX.Y.Z tag is the server's own release, never the app's). The newer of
// the two is offered (2026-12-01: 0.2.12 came out of the desktop repository only, and the offer kept saying 0.2.8 — nobody was told).
//   PRO_DESKTOP_LATEST         a fixed version (tests, an install with no way out to GitHub)
//   PRO_DESKTOP_RELEASES_REPO  one repository instead of both (its vX.Y.Z or desktop-vX.Y.Z tags); 'off' (or empty): no offer
const KEEP_MS = 6 * 3600e3
const RETRY_MS = 10 * 60e3
// at: when GitHub was last asked (never: -Infinity)
let kept = { v: null, at: -Infinity, busy: null }

const parts = (v) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim())
  return m ? m.slice(1).map(Number) : null
}
// a is an older version than b (anything that is not x.y.z: not older)
export function older(a, b) {
  const x = parts(a)
  const y = parts(b)
  if (!x || !y) return false
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]
  return false
}
export const DESKTOP_REPO = 'uengine-oss/process-gpt-lite-desktop'
export const LITE_REPO = 'uengine-oss/process-gpt-lite'
// the highest app version among published releases (drafts and pre-releases are not offered). tags: 'desktop' — only desktop-vX.Y.Z
// (this repository, where vX.Y.Z is the server); 'app' — vX.Y.Z or desktop-vX.Y.Z (the desktop app's own repository)
export function pickLatest(releases, tags = 'desktop') {
  const re = tags === 'app' ? /^(?:desktop-)?v(\d+\.\d+\.\d+)$/ : /^desktop-v(\d+\.\d+\.\d+)$/
  let best = null
  for (const r of Array.isArray(releases) ? releases : []) {
    if (!r || r.draft || r.prerelease) continue
    const m = re.exec(String(r.tag_name || ''))
    if (m && (!best || older(best, m[1]))) best = m[1]
  }
  return best
}
const newest = (a, b) => (!a ? b : !b ? a : older(a, b) ? b : a)

export function latestDesktop({ fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  const fixed = process.env.PRO_DESKTOP_LATEST
  if (fixed) return parts(fixed) ? parts(fixed).join('.') : null
  const one = process.env.PRO_DESKTOP_RELEASES_REPO
  if (one !== undefined && (!one || one === 'off')) return null
  if (typeof fetchImpl !== 'function') return null
  const sources = one ? [[one, 'app']] : [[DESKTOP_REPO, 'app'], [LITE_REPO, 'desktop']]
  if (!kept.busy && now - kept.at > (kept.v ? KEEP_MS : RETRY_MS)) {
    kept.at = now
    kept.busy = (async () => {
      try {
        let found = null
        for (const [repo, tags] of sources) {
          try {
            const r = await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=30`, {
              headers: { accept: 'application/vnd.github+json', 'user-agent': 'process-gpt-lite' }, signal: AbortSignal.timeout(5000),
            })
            if (r.ok) found = newest(found, pickLatest(await r.json(), tags))
          } catch { /* that repository out of reach: the other may still answer */ }
        }
        if (found) kept.v = found
      } finally { kept.busy = null }
    })()
  }
  return kept.v
}
// (tests) the look on its way, and a fresh start
export const pending = () => kept.busy || Promise.resolve()
export const _reset = () => { kept = { v: null, at: -Infinity, busy: null } }

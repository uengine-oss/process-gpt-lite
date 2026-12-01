'use strict'
// What this PC's app did, kept in a file for afterwards (2026-12-01 사용자: 「시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록
// 해봐」 — a browser task in this PC's browser showed 「페이지 읽는 중」 for minutes, and nobody could tell what the PC side had done:
// a packaged app printed its runner log nowhere). <logs>/desktop.log — macOS ~/Library/Logs/Process GPT Lite/, Windows
// %APPDATA%\Process GPT Lite\logs\, Linux ~/.config/Process GPT Lite/logs/ — one line a thing: the time (ISO, with this PC's offset),
// a short tag (app · runner · link · browser · session · seats · folders · tools …), what happened.
//   · Rotated by size: desktop.log → desktop.1.log → desktop.2.log (MAX_BYTES each, KEEP old ones) — never much over 6 MB in all.
//   · Behind the app's back: lines gather in memory and go to the file a moment later in one append; a file that cannot be written is
//     let go quietly (the app never waits for it, never fails because of it). The last lines on quit: flushSync.
//   · Never a secret: every line is scrubbed first — addresses through the browser's own maskUrl (tokens, signatures, a user:password
//     in them), JWTs, `Bearer …`, `password=…`-like pairs, cookies, long key-like strings → ***. What is written is the callers'
//     choice as well: names of operations, times, error messages — never typed text, a page's words, passwords, cookies or a file's
//     contents (protocol.js names an operation, never its arguments).
//   · PGL_DESKTOP_LOG=0: no file (the console in development stays as it was — main.js runnerLog).
const fs = require('node:fs')
const path = require('node:path')
const { maskUrl } = require('./browser/urlTokens')

const MAX_BYTES = 2 * 1024 * 1024
const KEEP = 2
const MAX_LINE = 1000 // characters of one line's text
const MAX_PENDING = 2000 // lines waiting for the file (a disk that does not answer: the oldest go, and the file says how many)

// ---- scrubbing: what must never be in the file ----
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const RULES = [
  // a JSON Web Token (a Supabase session, a signed link's token) — its signature may be empty
  [/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, '***'],
  // an Authorization header's value (with a digit in it: 「Basic authentication」 stays words)
  [/\b(Bearer|Basic|Token)(\s+)(?=[A-Za-z._~+/=-]*[0-9])[A-Za-z0-9._~+/=-]{8,}/gi, '$1$2***'],
  // a cookie header: everything after it
  [/\b((?:set-)?cookies?)(\s*["']?\s*[:=]\s*)[^\r\n]*/gi, '$1$2***'],
  // name=value · "name": "value" · name: value, for names that hold a secret (not again: one masked already — an address's …, a Bearer ***)
  [/\b(access[_-]?token|refresh[_-]?token|id[_-]?token|token|secret|client[_-]?secret|password|passwd|pwd|api[_-]?key|apikey|x-api-key|authorization|private[_-]?key)(["']?\s*[:=]\s*["']?)(?!\*\*\*|…|(?:Bearer|Basic|Token)\s)[^\s"'&,;)}\]]+/gi, '$1$2***'],
  // keys by their own look: this app's device token, Anthropic · OpenAI, GitHub, Slack, AWS, Google
  [/\b(?:pld1_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abposr]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,})/g, '***'],
]
// a long run of letters and digits (both) that is not a UUID: a key, a signature, a token of a kind not named above
const LONG = /(?<![A-Za-z0-9_+-])(?=[A-Za-z_+-]*[0-9])(?=[0-9_+-]*[A-Za-z])[A-Za-z0-9_+-]{32,}={0,2}(?![A-Za-z0-9_+=-])/g
const ADDRESS = /\b[a-z][a-z0-9+.-]{1,15}:\/\/[^\s"'<>`]+/gi

function scrub(raw) {
  let s = String(raw ?? '')
  // (one line a thing: no terminal colours, no line breaks, no control characters)
  s = s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\r?\n/g, ' ⏎ ').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ')
  if (s.length > MAX_LINE * 2) s = s.slice(0, MAX_LINE * 2)
  s = s.replace(ADDRESS, (u) => { try { return maskUrl(u) } catch { return u.replace(/[?#].*$/, '?…') } })
  for (const [re, to] of RULES) s = s.replace(re, to)
  s = s.replace(LONG, (m) => (UUID.test(m) ? m : '***'))
  return s.length > MAX_LINE ? `${s.slice(0, MAX_LINE - 1)}…` : s
}

// the time as ISO 8601 with this PC's offset (2026-12-01T14:03:22.118+09:00) — the person reads it as their clock, a server log beside it
// still lines up
function localIso(d) {
  const pad = (n, w = 2) => String(Math.abs(n)).padStart(w, '0')
  const off = -d.getTimezoneOffset()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
    + `${off >= 0 ? '+' : '-'}${pad(Math.trunc(off / 60))}:${pad(off % 60)}`
}

// "[runner] x" · "[session 1a2b3c4d] y" (the runner's own lines) → tag runner · session, the rest as the text; no bracket → app
function split(line) {
  const m = /^\s*\[([A-Za-z][\w-]{0,15})(?:\s+([^\]]{0,40}))?\]\s*([\s\S]*)$/.exec(String(line ?? ''))
  if (!m) return ['app', String(line ?? '')]
  return [m[1].toLowerCase(), m[2] ? `${m[2]} ${m[3]}` : m[3]]
}

/**
 * dir: the folder (main.js: app.getPath('logs')) · name: the file's name · maxBytes · keep: old files kept · enabled: false — writes
 * nothing (PGL_DESKTOP_LOG=0) · delayMs: how long lines gather before one append · now(): the clock (tests)
 * → { file, dir, enabled, line(text) — a runner-style line ("[tag] …"), write(tag, text), flush() → Promise, flushSync() }
 */
function createLogFile({ dir, name = 'desktop.log', maxBytes = MAX_BYTES, keep = KEEP, enabled = process.env.PGL_DESKTOP_LOG !== '0', delayMs = 250, now = () => new Date() } = {}) {
  const file = path.join(String(dir || '.'), name)
  const ext = path.extname(name)
  const numbered = (i) => path.join(path.dirname(file), `${path.basename(name, ext)}.${i}${ext}`)
  let pending = []
  let dropped = 0
  let size = null // the file's size as this process last knew it (null: ask the disk)
  let timer = null
  let chain = Promise.resolve()

  const format = (tag, text) => `${localIso(now())} ${String(tag || 'app').slice(0, 16).padEnd(7)} ${scrub(text)}\n`
  function write(tag, text) {
    if (!enabled) return
    try {
      if (pending.length >= MAX_PENDING) { pending.shift(); dropped++ }
      pending.push(format(tag, text))
      if (!timer) { timer = setTimeout(() => { flush() }, delayMs); timer.unref?.() }
    } catch { /* never in the app's way */ }
  }
  const take = () => {
    clearTimeout(timer)
    timer = null
    if (!pending.length) return ''
    const lost = dropped ? format('app', `${dropped} line(s) were not written (the file did not keep up)`) : ''
    dropped = 0
    const chunk = lost + pending.join('')
    pending = []
    return chunk
  }

  async function rotate() {
    if (keep < 1) { await fs.promises.rm(file, { force: true }); return }
    for (let i = keep; i >= 1; i--) await fs.promises.rename(i === 1 ? file : numbered(i - 1), numbered(i)).catch(() => {})
  }
  async function append(chunk) {
    try {
      const bytes = Buffer.byteLength(chunk)
      if (size === null) {
        await fs.promises.mkdir(path.dirname(file), { recursive: true })
        size = await fs.promises.stat(file).then((s) => s.size, () => 0)
      }
      if (size > 0 && size + bytes > maxBytes) { await rotate(); size = 0 }
      await fs.promises.appendFile(file, chunk, { mode: 0o600 })
      size += bytes
    } catch { size = null /* let go: the next lines try again */ }
  }
  // (one append at a time, in order)
  function flush() {
    const chunk = take()
    if (chunk) chain = chain.then(() => append(chunk))
    return chain
  }
  // on quit: what is still waiting, at once
  function flushSync() {
    const chunk = take()
    if (!chunk || !enabled) return
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      let have = 0
      try { have = fs.statSync(file).size } catch { /* none yet */ }
      if (have > 0 && have + Buffer.byteLength(chunk) > maxBytes) {
        if (keep < 1) fs.rmSync(file, { force: true })
        else for (let i = keep; i >= 1; i--) { try { fs.renameSync(i === 1 ? file : numbered(i - 1), numbered(i)) } catch { /* not there */ } }
      }
      fs.appendFileSync(file, chunk, { mode: 0o600 })
      size = null
    } catch { /* let go */ }
  }

  return {
    file, dir: path.dirname(file), enabled,
    line(text) { const [tag, rest] = split(text); write(tag, rest) },
    write, flush, flushSync,
  }
}

module.exports = { createLogFile, scrub, localIso, split, MAX_BYTES, KEEP, MAX_LINE }

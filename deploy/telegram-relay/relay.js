// Telegram Bot API relay for Process GPT Lite — for a Lite server that cannot reach api.telegram.org itself
// (a cluster with no way out to Telegram). Runs as a Cloudflare Worker (worker.js, wrangler.toml) or under Node (serve.js);
// this file is the part both share and the one the tests call (server/test/telegram-relay.test.js).
//
//   POST /bot<token>/<method>   with the shared key in X-Pgl-Relay-Key and a JSON body
//                               → https://api.telegram.org/bot<token>/<method>, Telegram's answer as it came
//
// Only those calls, only the methods in ALLOWED_METHODS (default getMe,getUpdates,sendMessage — what Lite uses).
// Everything else is refused with {"relay": "<why>"} — never Telegram's {"ok": …} shape, so Lite tells the relay's
// refusal from Telegram's (a relay's 401 is not a wrong bot token):
//   503 no_key        RELAY_KEY is not set or shorter than 32 characters: every request, it is never an open proxy
//   401 bad_key       the key is missing or wrong (checked before anything else, so a stranger learns nothing)
//   404 not_allowed   another path, a query string, a method not in ALLOWED_METHODS
//   405 method        not POST
//   415 type          not application/json
//   413 too_large     a body over 64 KB
//   502 upstream_unreachable   Telegram did not answer
// Nothing is logged: the address holds the bot token. Settings (Worker secrets / variables, or the environment for serve.js):
//   RELAY_KEY        the shared key (secret) — the same value as the Lite server's PRO_TELEGRAM_RELAY_KEY
//   ALLOWED_METHODS  comma-separated Bot API methods (optional)
//   TELEGRAM_API     where to forward (optional, default https://api.telegram.org; tests point it at a mock)

export const KEY_HEADER = 'x-pgl-relay-key'
export const MIN_KEY = 32
export const MAX_BODY = 64 * 1024
const DEFAULT_METHODS = 'getMe,getUpdates,sendMessage'
// the bot token's shape (digits ":" letters, digits, _ and -) and a method name: nothing else reaches the address
const PATH = /^\/bot(\d{1,20}:[\w-]{20,100})\/([A-Za-z]{1,40})$/

const refuse = (status, why) => new Response(JSON.stringify({ relay: why }), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
})

// the same time whatever key was sent: the two digests are compared byte by byte
async function sameKey(sent, key) {
  const enc = new TextEncoder()
  const [a, b] = await Promise.all([sent, key].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))))
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  let d = 0
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]
  return d === 0
}

export async function handle(request, env = {}) {
  // (trimmed, as the Lite server trims its copy: a secret written from a file often ends in a line break)
  const key = String(env.RELAY_KEY || '').trim()
  if (key.length < MIN_KEY) return refuse(503, 'no_key')
  if (!(await sameKey(request.headers.get(KEY_HEADER) || '', key))) return refuse(401, 'bad_key')
  const url = new URL(request.url)
  const m = PATH.exec(url.pathname)
  const allowed = String(env.ALLOWED_METHODS || DEFAULT_METHODS).split(',').map((s) => s.trim()).filter(Boolean)
  if (!m || url.search || !allowed.includes(m[2])) return refuse(404, 'not_allowed')
  if (request.method !== 'POST') return refuse(405, 'method')
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return refuse(415, 'type')
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return refuse(413, 'too_large')
  const body = await request.arrayBuffer()
  if (body.byteLength > MAX_BODY) return refuse(413, 'too_large')
  const upstream = String(env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/+$/, '')
  let res
  try {
    // only the body and its type go on: not the key, not the caller's address or any other header
    res = await fetch(`${upstream}/bot${m[1]}/${m[2]}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body, redirect: 'manual', signal: AbortSignal.timeout(20_000),
    })
  } catch {
    return refuse(502, 'upstream_unreachable')
  }
  return new Response(res.body, {
    status: res.status,
    headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' },
  })
}

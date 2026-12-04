// The Telegram relay template (deploy/telegram-relay): its fetch handler called directly (as a Cloudflare Worker
// would), and the Node runner over HTTP, in front of the mock Bot API (scripts/mock-telegram.mjs) or a stand-in that
// keeps what reached it. No database, no network beyond 127.0.0.1, no real bot token.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'

const { handle, KEY_HEADER, MAX_BODY } = await import('../../deploy/telegram-relay/relay.js')
const worker = (await import('../../deploy/telegram-relay/worker.js')).default
const { startRelay } = await import('../../deploy/telegram-relay/serve.js')
const { startMockTelegram } = await import('../../scripts/mock-telegram.mjs')

const KEY = 'rk-test-0123456789abcdefghijklmnopqrstuv' // 40 characters, made up for the test
const TOKEN = '700000003:AAtestTokenForLiteTelegram_relay01' // 35 characters after the colon, as BotFather's
const SECRET_PART = TOKEN.split(':')[1]

const mock = await startMockTelegram({ port: 0 })
// a stand-in for Telegram that keeps every request (path, headers, body) and answers like Telegram
const seen = []
const keeper = await new Promise((ok) => {
  const s = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', () => {
      seen.push({ method: req.method, path: req.url, headers: req.headers, body })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true, result: { id: 700000003, is_bot: true, username: 'kept_bot' } }))
    })
  })
  s.listen(0, '127.0.0.1', () => ok(s))
})
const keeperUrl = `http://127.0.0.1:${keeper.address().port}`
const closedPort = await new Promise((ok) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)) }) })

after(async () => {
  await mock.close()
  await new Promise((ok) => { keeper.closeAllConnections?.(); keeper.close(ok) })
})

const req = (path, { key = KEY, method = 'POST', type = 'application/json', body = '{}', headers = {} } = {}) =>
  new Request(`https://relay.example${path}`, {
    method,
    headers: { ...(key != null && { [KEY_HEADER]: key }), ...(type && { 'content-type': type }), ...headers },
    ...(method !== 'GET' && method !== 'HEAD' && { body }),
  })
const read = async (res) => ({ status: res.status, body: await res.json() })

test('F-TG-07 the relay never runs open: with no key, or a short one, every request is refused', async () => {
  for (const env of [{}, { RELAY_KEY: '' }, { RELAY_KEY: 'short-key-31-characters-long-xx' }]) {
    const r = await read(await handle(req(`/bot${TOKEN}/getMe`, { key: env.RELAY_KEY || 'x' }), { ...env, TELEGRAM_API: keeperUrl }))
    assert.deepEqual(r, { status: 503, body: { relay: 'no_key' } }, JSON.stringify(env))
  }
  assert.equal(seen.length, 0, 'nothing went on')
})

test('F-TG-07 a missing or wrong key is refused before anything else, and nothing goes on', async () => {
  const env = { RELAY_KEY: KEY, TELEGRAM_API: keeperUrl }
  for (const key of [null, '', 'wrong', KEY.slice(0, -1), `${KEY}x`]) {
    for (const path of [`/bot${TOKEN}/getMe`, '/', '/anything']) {
      const r = await read(await handle(req(path, { key }), env))
      assert.deepEqual(r, { status: 401, body: { relay: 'bad_key' } }, `${key} ${path}`)
    }
  }
  assert.equal(seen.length, 0)
})

test('F-TG-07 only POST /bot<token>/<allowed method> with a JSON body under 64 KB goes on', async () => {
  const env = { RELAY_KEY: KEY, TELEGRAM_API: keeperUrl }
  const notAllowed = ['/', `/file/bot${TOKEN}/photos/a.jpg`, `/bot${TOKEN}/getMe/x`, `/bot${TOKEN}/setWebhook`, `/bot${TOKEN}/getMe?url=x`,
    '/botabc/getMe', `/bot${TOKEN}/`, `//evil.example/bot${TOKEN}/getMe`, `/bot${TOKEN}/sendMessage%2F..%2FsetWebhook`]
  for (const path of notAllowed) assert.deepEqual(await read(await handle(req(path), env)), { status: 404, body: { relay: 'not_allowed' } }, path)
  // a narrower list from the deployer
  assert.equal((await handle(req(`/bot${TOKEN}/getUpdates`), { ...env, ALLOWED_METHODS: 'getMe, sendMessage' })).status, 404)
  assert.deepEqual(await read(await handle(req(`/bot${TOKEN}/getMe`, { method: 'GET' }), env)), { status: 405, body: { relay: 'method' } })
  assert.deepEqual(await read(await handle(req(`/bot${TOKEN}/getMe`, { type: 'text/plain' }), env)), { status: 415, body: { relay: 'type' } })
  const big = JSON.stringify({ chat_id: 1, text: 'x'.repeat(MAX_BODY) })
  assert.deepEqual(await read(await handle(req(`/bot${TOKEN}/sendMessage`, { body: big }), env)), { status: 413, body: { relay: 'too_large' } })
  assert.equal(seen.length, 0)
})

test('F-TG-07 an allowed call reaches Telegram as it was — the body only, without the key or the caller\'s headers — and its answer comes back', async () => {
  const body = JSON.stringify({ chat_id: 700100200, text: '알림 ✓' })
  const res = await worker.fetch(req(`/bot${TOKEN}/sendMessage`, { body, type: 'application/json; charset=utf-8', headers: { 'x-forwarded-for': '10.0.0.9', cookie: 'a=b', authorization: 'Bearer z' } }),
    { RELAY_KEY: KEY, TELEGRAM_API: `${keeperUrl}/` })
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await res.json(), { ok: true, result: { id: 700000003, is_bot: true, username: 'kept_bot' } })
  assert.equal(seen.length, 1)
  const [got] = seen
  assert.equal(got.method, 'POST')
  assert.equal(got.path, `/bot${TOKEN}/sendMessage`)
  assert.equal(got.body, body)
  assert.equal(got.headers['content-type'], 'application/json')
  for (const h of [KEY_HEADER, 'x-forwarded-for', 'cookie', 'authorization']) assert.equal(got.headers[h], undefined, h)
  seen.length = 0
})

test('F-TG-07 Telegram\'s own refusals come back untouched, in Telegram\'s shape (not the relay\'s)', async () => {
  // a chat that never pressed Start: the mock answers 400 "chat not found", as Telegram does
  const r = await read(await handle(req(`/bot${TOKEN}/sendMessage`, { body: JSON.stringify({ chat_id: 1, text: 'x' }) }), { RELAY_KEY: KEY, TELEGRAM_API: mock.url }))
  assert.deepEqual(r, { status: 400, body: { ok: false, error_code: 400, description: 'Bad Request: chat not found' } })
})

test('F-TG-07 Telegram not answering: 502 upstream_unreachable, and the token is in neither the answer nor the log', async () => {
  const logged = []
  const keep = { log: console.log, warn: console.warn, error: console.error }
  for (const k of Object.keys(keep)) console[k] = (...a) => { logged.push(a.join(' ')) }
  try {
    const res = await handle(req(`/bot${TOKEN}/getMe`), { RELAY_KEY: KEY, TELEGRAM_API: `http://127.0.0.1:${closedPort}` })
    const text = await res.text()
    assert.equal(res.status, 502)
    assert.deepEqual(JSON.parse(text), { relay: 'upstream_unreachable' })
    assert.ok(!text.includes(SECRET_PART))
  } finally { Object.assign(console, keep) }
  assert.equal(logged.length, 0, logged.join('\n'))
})

test('F-TG-07 the Node runner (serve.js) over HTTP: the key goes through, a stranger gets 401, the mock answers', async () => {
  const relay = await startRelay({ port: 0, env: { RELAY_KEY: KEY, TELEGRAM_API: mock.url } })
  try {
    const call = (key, path = `/bot${TOKEN}/getMe`) => fetch(relay.url + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(key && { [KEY_HEADER]: key }) }, body: '{}' })
    const ok = await call(KEY)
    assert.equal(ok.status, 200)
    const me = await ok.json()
    assert.equal(me.ok, true)
    assert.equal(me.result.id, 700000003)
    assert.deepEqual(await read(await call(null)), { status: 401, body: { relay: 'bad_key' } })
    assert.deepEqual(await read(await call(KEY, `/bot${TOKEN}/setWebhook`)), { status: 404, body: { relay: 'not_allowed' } })
    const big = await fetch(`${relay.url}/bot${TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json', [KEY_HEADER]: KEY }, body: 'x'.repeat(MAX_BODY + 1) })
    assert.equal(big.status, 413)
  } finally { await relay.close() }
})

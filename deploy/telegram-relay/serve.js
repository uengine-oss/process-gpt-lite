#!/usr/bin/env node
// The relay (relay.js) under Node — for a machine that can reach Telegram when a Cloudflare Worker is not an option,
// and for tests.
//
//   RELAY_KEY=<32+ characters> [PORT=8443] [HOST=127.0.0.1] [ALLOWED_METHODS=…] [TELEGRAM_API=…] node serve.js
//
// Put HTTPS in front of it (the address holds the bot token and the header the key). Nothing is logged but the address
// it listens on. import { startRelay } from '…/serve.js' → { url, port, close() }
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { handle, KEY_HEADER, MAX_BODY } from './relay.js'

export function startRelay({ port = 8443, host = '127.0.0.1', env = process.env } = {}) {
  const server = http.createServer(async (req, res) => {
    const answer = (status, body, type = 'application/json; charset=utf-8') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body) }
    try {
      const chunks = []
      let size = 0
      for await (const c of req) {
        size += c.length
        if (size > MAX_BODY) return answer(413, '{"relay":"too_large"}')
        chunks.push(c)
      }
      // only what relay.js reads: the key, the body's type and the body
      const headers = new Headers()
      for (const h of [KEY_HEADER, 'content-type']) if (typeof req.headers[h] === 'string') headers.set(h, req.headers[h])
      const hasBody = !['GET', 'HEAD'].includes(req.method)
      const out = await handle(new Request(`http://relay${req.url.startsWith('/') ? req.url : '/'}`, {
        method: req.method, headers, ...(hasBody && { body: Buffer.concat(chunks) }),
      }), env)
      answer(out.status, Buffer.from(await out.arrayBuffer()), out.headers.get('content-type') || 'application/json')
    } catch {
      if (!res.headersSent) answer(500, '{"relay":"error"}')
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      const actual = server.address().port
      resolve({ port: actual, url: `http://${host}:${actual}`, close: () => new Promise((done) => { server.closeAllConnections?.(); server.close(() => done()) }) })
    })
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (String(process.env.RELAY_KEY || '').trim().length < 32) {
    console.error('RELAY_KEY (32 characters or more) is required — without it every request is refused')
    process.exit(1)
  }
  const relay = await startRelay({ port: Number(process.env.PORT) || 8443, host: process.env.HOST || '127.0.0.1' })
  console.log(`Telegram relay on ${relay.url}`)
  const stop = () => relay.close().then(() => process.exit(0))
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

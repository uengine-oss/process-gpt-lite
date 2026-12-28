// What the real way from a goals work to the deep agent passes through, on this machine and for one made-up person: a stand-in for Supabase (sign-in of that person; the tables
// the agent service looks at, empty) and Lite's own tool server /mcp/folders. Nothing is written but in the memory of this process. Used by read.mjs and test/projectGoalAgent.integration.test.js
import crypto from 'node:crypto'
import http from 'node:http'

const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url')
export const free = async () => { const s = http.createServer(); await new Promise((ok) => { s.listen(0, '127.0.0.1', ok) }); const { port } = s.address(); await new Promise((ok) => { s.close(ok) }); return port }
// → { url, secret, token(), stop() }: people: [{ id, email }] of the company tenant
export async function startAccounts({ tenant, people }) {
  const secret = crypto.randomBytes(24).toString('hex'), links = new Map(), all = () => people
  const userOf = (p) => ({ id: p.id, aud: 'authenticated', role: 'authenticated', email: p.email, app_metadata: { tenant_id: tenant }, user_metadata: {}, identities: [], created_at: new Date().toISOString() })
  const token = (p, s = 3600) => { const now = Math.floor(Date.now() / 1000), body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: p.id, email: p.email, aud: 'authenticated', role: 'authenticated', app_metadata: { tenant_id: tenant }, iat: now, exp: now + s })}`; return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}` }
  const whose = (jwt) => { const [h, b, s] = String(jwt).split('.'); try { return s === crypto.createHmac('sha256', secret).update(`${h}.${b}`).digest('base64url') ? all().find((p) => p.id === JSON.parse(Buffer.from(b, 'base64url')).sub) : null } catch { return null } }
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => { raw += d }).on('end', () => {
      const send = (code, x) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)) }, { pathname: p } = new URL(req.url, 'http://x'), body = (() => { try { return JSON.parse(raw) } catch { return {} } })()
      if (p.startsWith('/auth/v1/admin/users/')) { const who = all().find((x) => p.endsWith(x.id)); return who ? send(200, userOf(who)) : send(404, { msg: 'not found' }) }
      if (p === '/auth/v1/admin/generate_link') { const who = all().find((x) => x.email === body.email), hashed_token = crypto.randomBytes(12).toString('hex'); if (!who) return send(404, { msg: 'not found' }); links.set(hashed_token, who); return send(200, { ...userOf(who), action_link: 'x', email_otp: '0', hashed_token, redirect_to: '', verification_type: 'magiclink' }) }
      if (p === '/auth/v1/verify') { const who = links.get(body.token_hash); links.delete(body.token_hash); return who ? send(200, { access_token: token(who), token_type: 'bearer', expires_in: 3600, refresh_token: 'x', user: userOf(who) }) : send(400, { error_code: 'otp_expired' }) }
      if (p === '/auth/v1/user') { const who = whose((req.headers.authorization || '').replace(/^Bearer /, '')); return who ? send(200, userOf(who)) : send(401, { msg: 'invalid JWT' }) }
      if (p.endsWith('/jwks.json')) return send(200, { keys: [] })
      const room = /^eq\.(.+)$/.exec(new URL(req.url, 'http://x').searchParams.get('id') || '')?.[1]
      // (a conversation is this company's: the agent service asks before it stops one)
      const one = String(req.headers.accept || '').includes('vnd.pgrst.object'), rows = p === '/rest/v1/tenants' ? [{ id: tenant, mcp: { mcpServers: {} } }] : p === '/rest/v1/chat_rooms' && room ? [{ id: room, tenant_id: tenant, context: null }] : []
      if (p.startsWith('/rest/v1/')) return one ? (rows[0] ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'no rows', details: '', hint: null })) : send(req.method === 'GET' ? 200 : 201, rows)
      send(404, {})
    })
  })
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok) })
  return { url: `http://127.0.0.1:${server.address().port}`, secret, token, stop: () => server.close() }
}
// Lite's /mcp/folders alone (call after the environment is set: it opens Lite's own modules)
export async function startTools() {
  const express = (await import('express')).default, { mountFolders } = await import('../../mcp/folders.js'), app = express()
  app.use(express.json({ limit: '10mb' }))
  mountFolders(app)
  const server = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  return { url: `http://127.0.0.1:${server.address().port}/mcp/folders`, stop: () => server.close() }
}
// how an install puts that server into every agent (install/db/seed.sql)
export const commonServers = (url) => ({ 'pgpt-folders': { url, type: 'streamable-http', transport: 'streamable_http', enabled: true, headers: { Authorization: 'Bearer {{user_jwt}}', 'X-Conversation-Id': '{{conversation_id}}' } } })

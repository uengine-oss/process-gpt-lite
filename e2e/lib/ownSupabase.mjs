// A stand-in for Supabase's sign-in and file storage, for a test stack of its own: accounts in that stack's own database (auth.users), files in
// memory only. With it a run needs nothing of the shared dev stack, and nothing it makes is left there.
//   node e2e/lib/ownSupabase.mjs [port]      (the database: PRO_DB_HOST · PRO_DB_PORT · PRO_DB_USER · POSTGRES_PASSWORD · PRO_DB_NAME, never port 54322)
//   then PRO_SUPABASE_URL=http://127.0.0.1:<port>, PGPT_ROOT=<an empty folder>, the same database, for the test
// It keeps no secret and checks none: a test's own machine only.
import http from 'node:http'
import crypto from 'node:crypto'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const pg = createRequire(path.join(here, '../../server/package.json'))('pg')
const env = process.env
if (!env.PRO_DB_PORT || env.PRO_DB_PORT === '54322') { console.error('PRO_DB_PORT: a database of the test\'s own'); process.exit(2) }
const db = new pg.Pool({ host: env.PRO_DB_HOST || '127.0.0.1', port: Number(env.PRO_DB_PORT), user: env.PRO_DB_USER || 'postgres', password: env.POSTGRES_PASSWORD, database: env.PRO_DB_NAME || 'postgres', max: 4 })
const q = async (sql, p = []) => (await db.query(sql, p)).rows
const files = new Map()    // bucket/key → { buf, type, at }
const tokens = new Map(), links = new Map()   // token → account id
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url')
const jwt = (u) => {
  const now = Math.floor(Date.now() / 1000), t = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 86400, jti: crypto.randomUUID() })}`
  return `${t}.${crypto.createHmac('sha256', env.JWT_SECRET || 'test').update(t).digest('base64url')}`
}
const userOf = (r) => r && { id: r.id, aud: 'authenticated', role: 'authenticated', email: r.email, app_metadata: r.raw_app_meta_data || {}, user_metadata: r.raw_user_meta_data || {}, created_at: r.created_at }
const byId = async (id) => userOf((await q('select * from auth.users where id=$1', [id]))[0])
const session = (u) => {
  const [access_token, refresh_token] = [jwt(u), crypto.randomUUID()]
  tokens.set(access_token, u.id); tokens.set(refresh_token, u.id)
  return { access_token, refresh_token, token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: u }
}
async function auth(p, method, body, bearer, url) {
  if (p === '/verify') { const id = links.get(body.token_hash); links.delete(body.token_hash); return id ? [200, session(await byId(id))] : [403, { error_code: 'otp_expired' }] }
  if (p === '/token') { const id = tokens.get(body.refresh_token); return id ? [200, session(await byId(id))] : [400, { error_code: 'refresh_token_not_found' }] }
  if (p === '/user') { const u = tokens.has(bearer) && await byId(tokens.get(bearer)); return u ? [200, u] : [401, { msg: 'invalid token' }] }
  if (p === '/logout') return [204, null]
  if (p === '/admin/generate_link') {
    const [r] = await q('select * from auth.users where email=$1', [body.email])
    if (!r) return [404, { msg: 'no account' }]
    const h = crypto.randomUUID(); links.set(h, r.id)
    return [200, { ...userOf(r), action_link: '', email_otp: '', hashed_token: h, verification_type: 'magiclink', redirect_to: '' }]
  }
  const id = /^\/admin\/users\/([^/]+)$/.exec(p)?.[1]
  if (id && method === 'GET') { const u = await byId(id); return u ? [200, u] : [404, { msg: 'no account' }] }
  if (id && method === 'PUT') { await q('update auth.users set raw_app_meta_data = coalesce($2, raw_app_meta_data), raw_user_meta_data = coalesce($3, raw_user_meta_data) where id=$1', [id, body.app_metadata || null, body.user_metadata || null]); return [200, await byId(id)] }
  if (id && method === 'DELETE') { await q('delete from auth.users where id=$1', [id]); return [200, {}] }
  if (p === '/admin/users' && method === 'POST') {
    const [r] = await q(`insert into auth.users(id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at) values ($1,'authenticated','authenticated',$2,$3,$4,now()) returning *`, [body.id || crypto.randomUUID(), body.email, body.app_metadata || {}, body.user_metadata || {}])
    return [200, userOf(r)]
  }
  if (p === '/admin/users') return [200, { users: Number(url.searchParams.get('page') || 1) > 1 ? [] : (await q('select * from auth.users limit 1000')).map(userOf), aud: 'authenticated' }]
  return null
}
// (→ [status, body, type?]: a Buffer goes as it is)
function storage(p, method, raw, body, type) {
  const at = (k) => { const f = files.get(k); return f || null }, gone = [400, { statusCode: '404', error: 'not_found', message: 'Object not found' }]
  let m
  if (p.startsWith('/bucket')) return [200, method === 'GET' ? { id: p.split('/')[2] || 'files', name: p.split('/')[2] || 'files', public: false } : { name: body.name || '' }]
  if ((m = /^\/object\/list\/([^/]+)$/.exec(p))) {
    const pre = `${m[1]}/${body.prefix ? `${body.prefix.replace(/\/$/, '')}/` : ''}`
    return [200, [...files].filter(([k]) => k.startsWith(pre) && !k.slice(pre.length).includes('/') && k.slice(pre.length).includes(body.search || '')).slice(0, body.limit || 100).map(([k, f]) => ({ name: k.slice(pre.length), id: k, created_at: f.at, updated_at: f.at, metadata: { size: f.buf.length, mimetype: f.type } }))]
  }
  if ((m = /^\/object\/sign\/(.+)$/.exec(p)) && method === 'POST') return at(m[1]) ? [200, { signedURL: `/object/public/${m[1]}` }] : gone
  if ((m = /^\/object\/info\/(?:authenticated\/|public\/)?(.+)$/.exec(p))) { const f = at(m[1]); return f ? [200, { id: m[1], name: m[1].slice(m[1].indexOf('/') + 1), size: f.buf.length, content_type: f.type, created_at: f.at }] : gone }
  if (method === 'DELETE' && (m = /^\/object\/([^/]+)$/.exec(p))) return [200, (body.prefixes || []).filter((k) => files.delete(`${m[1]}/${k}`)).map((name) => ({ name }))]
  if (!(m = /^\/object\/(?:authenticated\/|public\/)?([^/]+\/.+)$/.exec(p))) return null
  if (method === 'GET' || method === 'HEAD') { const f = at(m[1]); return f ? [200, f.buf, f.type] : gone }
  if (method === 'POST' || method === 'PUT') { files.set(m[1], { buf: raw, type: type || 'application/octet-stream', at: new Date().toISOString() }); return [200, { Id: m[1], Key: m[1] }] }
  return null
}
// a file sent as a form (supabase-js sends a Blob so): its last part's bytes
async function plain(raw, type) {
  if (!/^multipart\/form-data/.test(type || '')) return [raw, type]
  const form = await new Response(raw, { headers: { 'content-type': type } }).formData(), f = [...form.values()].filter((x) => typeof x !== 'string').at(-1)
  return f ? [Buffer.from(await f.arrayBuffer()), f.type] : [Buffer.alloc(0), '']
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
const srv = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c)).on('end', async () => {
    const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname), raw = Buffer.concat(chunks)
    let out = null
    try {
      if (req.method === 'OPTIONS') out = [204, null]
      else {
        const type = req.headers['content-type'], body = /json/.test(type || '') && raw.length ? JSON.parse(raw) : {}
        if (p.startsWith('/auth/v1/')) out = await auth(p.slice(8), req.method, body, String(req.headers.authorization || '').replace(/^Bearer /, ''), url)
        else if (p.startsWith('/storage/v1/')) { const [buf, t] = await plain(raw, type); out = storage(p.slice(11), req.method, buf, body, t) }
      }
    } catch (e) { out = [500, { message: String(e?.message || e) }] }
    const [code, b, t] = out || [404, { message: `not in the stand-in: ${req.method} ${p}` }]
    if (!out) console.log('404', req.method, p)
    res.writeHead(code, { ...cors, 'content-type': t || 'application/json' })
    res.end(b === null || req.method === 'HEAD' ? undefined : Buffer.isBuffer(b) ? b : JSON.stringify(b))
  })
})
srv.listen(Number(process.argv[2]) || 55499, '127.0.0.1', () => console.log(`own supabase on http://127.0.0.1:${srv.address().port}`))

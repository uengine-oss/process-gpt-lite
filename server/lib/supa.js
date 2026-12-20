// Supabase access: admin client, DB pool and session minting for users that
// signed in through our own Google/email flow.
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'
import { config } from '../config.js'

export const admin = createClient(config.supabaseUrl, config.serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

// process-gpt's engine (completion) writes its work times — bpm_proc_inst / todolist start_date, end_date,
// due_date, the only `timestamp without time zone` columns we read — as Asia/Seoul wall-clock time
// (datetime.now(pytz.timezone('Asia/Seoul')) into a naive column). pg would read them in this server's own
// time zone: right on a Korean laptop, nine hours late on a UTC pod ("오전 2:08 시작" for 오후 5:08). Read
// them as Seoul time wherever this runs; write ours the same way (ENGINE_NOW).
export const ENGINE_TZ = 'Asia/Seoul'
export const ENGINE_NOW = `(now() at time zone '${ENGINE_TZ}')`
export const engineTime = (s) => (s == null || !/^\d{4}-\d\d-\d\d/.test(s) ? s : new Date(`${s.replace(' ', 'T')}+09:00`))
pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, engineTime)

export const pool = new pg.Pool(config.db)
// an idle client dropped by the DB (restart, recovery mode) is discarded by the pool; without a
// listener the 'error' event would take the whole server down
pool.on('error', (e) => console.warn('[db] idle client error:', e.message))
export const q = (text, params) => pool.query(text, params).then((r) => r.rows)
// One user action that changes several rows = one transaction (Lite 로직 배치 헌법 C3 「한 동작 = 한 API = 한 트랜잭션」 — the shared
// helper, so a module does not make its own). fn gets a query function with q's shape (rows back); what it returns is tx's answer.
// An error inside rolls everything back and is thrown on. Model calls and other slow outside work stay out of fn.
export async function tx(fn, { db = pool } = {}) {
  const c = await db.connect()
  try {
    await c.query('begin')
    const out = await fn((text, params) => c.query(text, params).then((r) => r.rows))
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}
// A few connections of their own for short queries that must answer within seconds or fail — a shared folder's disk leases
// (folders/seats.js): never queued behind a busy pool, never left waiting on a stalled database (a time limit to connect and one for each
// query, both on this side — no startup parameter: a pooler in front of the database, PgBouncer or Supavisor, may refuse those). Idle,
// they do not keep the process alive.
export const quickPool = new pg.Pool({ ...config.db, max: 3, connectionTimeoutMillis: 5_000, query_timeout: 8_000, idleTimeoutMillis: 10_000, allowExitOnIdle: true })
quickPool.on('error', (e) => console.warn('[db] idle client error (quick):', e.message))
export const qQuick = (text, params) => quickPool.query(text, params).then((r) => r.rows)

// The auth user and its public.users row, created on first sight (sign-in, or a teammate added
// to the team before they ever signed in).
// With more than one tenant on this server (lib/tenant.js), an account belongs to the tenant it was
// made on (app_metadata.tenant_id, written here for every tenant but the default one, so accounts of
// the default tenant are made exactly as before) and is not let into another one.
// An auth user by address (already lower-case: GoTrue keeps addresses so): the database first — listUsers answers one page (1,000), so
// past that a known account looked new and createUser refused it, 「A user with this email address has already been registered」 (the
// dev stack, 1,090 accounts, 2026-11-25); the page as before where the auth schema cannot be read. (email = …, not lower(email):
// GoTrue's unique index on email for accounts that are not SSO ones answers it.)
export const normEmail = (email) => String(email || '').trim().toLowerCase()
async function authUserByEmail(email) {
  const [r] = await q('select id from auth.users where email = $1 and not is_sso_user limit 1', [email]).catch(() => [])
  if (r) {
    const { data } = await admin.auth.admin.getUserById(r.id)
    if (data?.user) return data.user
  }
  const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  return list?.users?.find((u) => u.email === email) || null
}

// (the address as GoTrue keeps it — lower case, no spaces — so 「Kim@Corp.com」 is the account kim@corp.com and its rows say so)
export async function ensureUser(email0, name) {
  const email = normEmail(email0)
  let user = await authUserByEmail(email)
  const { multiTenant, DEFAULT_TENANT, tenantOfAuthUser, TenantMismatch, forgetTenant, ensureTenantRow } = await import('./tenant.js')
  await ensureTenantRow(config.tenantId)
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email, email_confirm: true, user_metadata: { name, tenant_id: config.tenantId },
      ...(multiTenant() && config.tenantId !== DEFAULT_TENANT ? { app_metadata: { tenant_id: config.tenantId } } : {}),
    })
    if (error) throw error
    user = data.user
  } else if (multiTenant() && tenantOfAuthUser(user) !== config.tenantId) {
    // an account nobody has used here yet (made by GoTrue when the sign-in code was sent, or by
    // process-gpt) goes to the tenant it first signs in on; one in use stays where it is
    const [used] = await q('select 1 from pro_profile where user_id=$1', [user.id])
    if (used || config.tenantId === DEFAULT_TENANT) throw new TenantMismatch(tenantOfAuthUser(user))
    const { data, error } = await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...(user.app_metadata || {}), tenant_id: config.tenantId } })
    if (error) throw error
    user = data.user
    forgetTenant(user.id)
  }
  await q(
    `insert into public.users (id, username, email, tenant_id, role, is_admin, is_agent, is_draft, permission_ids)
     values ($1,$2,$3,$4,'user',false,false,false,'{}') on conflict (id, tenant_id) do nothing`,
    [user.id, name || email.split('@')[0], email, config.tenantId],
  ).catch((e) => console.warn('[users] insert failed:', e.message))
  return user
}

// Ensure the user exists, then return a fresh session (access_token is what deepagents expects
// as user_jwt).
// One person's sessions are minted one at a time: a new sign-in link makes the one before it invalid, so two
// routines starting in the same minute failed with otp_expired (production 11-22, 08:00 and 09:00 KST). Each
// caller still gets a session of its own (a login and a job never share refresh tokens). A link spent by
// someone else meanwhile (another server minting for the same person) is tried once more.
const minting = new Map() // email → the mint in progress
export async function sessionFor(email, name) {
  const key = String(email || '').trim().toLowerCase()
  const before = minting.get(key) || Promise.resolve()
  const mine = before.catch(() => {}).then(() => mintSession(email, name))
  minting.set(key, mine)
  try { return await mine } finally { if (minting.get(key) === mine) minting.delete(key) }
}
async function mintSession(email0, name, retried = false) {
  const email = normEmail(email0)
  const user = await ensureUser(email, name)
  return { user: { id: user.id, email, name: name || email.split('@')[0] }, session: await magicSession(email, retried) }
}
// a session of the account at that address, by a sign-in link verified here (the address must have an account)
async function magicSession(email, retried = false) {
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (linkErr) throw linkErr
  const res = await fetch(`${config.supabaseUrl}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'magiclink', token_hash: link.properties.hashed_token }),
  })
  const session = await res.json()
  if (!session.access_token && session.error_code === 'otp_expired' && !retried) return magicSession(email, true)
  if (!session.access_token) throw new Error('session mint failed: ' + JSON.stringify(session).slice(0, 200))
  return session
}

// A session of an account that already exists, found by its id (2026-11-26 review of the phone notifications' answers, PR #89): the
// address is the auth server's own record of that account — never public.users.email, which Process GPT lets its owner change (a member
// could name someone else's address there and be handed that person's session). Nothing is made: no account, no users row. The session
// must turn out to be that account's, or it is not used.
// (and of this server's company, as a sign-in would be: ensureUser's rule — multi · tenantOf only for tests)
export async function sessionOfUser(userId, { multi, tenantOf } = {}) {
  const { data, error } = await admin.auth.admin.getUserById(String(userId))
  const email = data?.user?.email
  if (error || !email) throw new Error('no such account')
  const TN = await import('./tenant.js')
  const theirs = (tenantOf || TN.tenantOfAuthUser)(data.user)
  if ((multi || TN.multiTenant)() && theirs !== config.tenantId) throw new TN.TenantMismatch(theirs)
  const key = normEmail(email)
  const before = minting.get(key) || Promise.resolve()
  const mine = before.catch(() => {}).then(() => magicSession(key))
  minting.set(key, mine)
  let session
  try { session = await mine } finally { if (minting.get(key) === mine) minting.delete(key) }
  if (session?.user?.id !== String(userId)) throw new Error('the session is not that account\'s')
  return { user: { id: session.user.id, email: session.user.email || key }, session }
}

// A person's sign-in address as the auth server keeps it (lower case), by their account id — what a notice addressed by email is matched
// against (public.users.email is the row owner's to change: re-review 11-26 #2). Cached for a few minutes; null when there is no account.
const authEmails = new Map()
export async function authEmailOf(userId) {
  const k = String(userId || '')
  const hit = authEmails.get(k)
  if (hit && hit.at > Date.now() - 5 * 60_000) return hit.email
  // supabase-js answers an outage with { error }, not a throw: only a real answer is remembered, so notices addressed by
  // email are not dropped for minutes after the auth server comes back (re-review 11-26)
  const { data, error } = await admin.auth.admin.getUserById(k).catch((e) => ({ data: null, error: e }))
  const email = data?.user?.email ? normEmail(data.user.email) : null
  if (error && !data?.user) return email
  authEmails.set(k, { email, at: Date.now() })
  if (authEmails.size > 5000) authEmails.delete(authEmails.keys().next().value)
  return email
}

// The person of a token, or null when Supabase refuses it (4xx). A timeout or 5xx from a slow or restarting
// auth server is no answer about the token: with { unavailable: true } it throws instead, so auth() can say
// 503 and the client keeps its session rather than signing the person out mid-task.
export async function userFromJwt(jwt, { unavailable = false } = {}) {
  const { data, error } = await admin.auth.getUser(jwt)
  if (!error) return data.user
  if (unavailable && !(error.status >= 400 && error.status < 500)) throw Object.assign(new Error(`auth server unavailable: ${error.message}`), { status: 503 })
  return null
}

export async function refresh(refreshToken) {
  const res = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  const j = await res.json().catch(() => ({}))
  // a refused refresh token (4xx) ends the session; a failing auth server (5xx) does not
  return res.status >= 500 ? { ...j, unavailable: true } : j
}

// whether a user belongs to a tenant (public.users has one row per tenant a person joined)
const members = new Map()
export async function isMember(userId, tenantId) {
  const k = `${userId}|${tenantId}`, hit = members.get(k)
  if (hit && hit.at > Date.now() - 60000) return hit.ok
  const ok = (await q('select 1 from users where id=$1 and tenant_id=$2', [userId, tenantId])).length > 0
  members.set(k, { ok, at: Date.now() })
  return ok
}

// a background job's tick for each tenant it serves (lib/tenant.js forEachTenant)
export async function eachTenant(fn) {
  const { forEachTenant } = await import('./tenant.js')
  return forEachTenant(fn)
}

// whether an email already has an account in a tenant
export async function isMemberEmail(email, tenantId) {
  return (await q('select 1 from users where lower(email) = lower($1) and tenant_id = $2', [String(email || ''), tenantId])).length > 0
}

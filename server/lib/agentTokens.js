// The sign-in token an agent run was handed stays good for Lite's own tools while that run lives (2026-12-01 production: a NotebookLM turn
// in a project room — its browser_task_wait failed three times in a row after about seven minutes and the agent ended with 「결과를 확인하지
// 못했어요」 while the browser task went on). A turn hands deepagents the token the person's page sent (user_jwt); Supabase's tokens live
// an hour and the page renews its own only when it is about to run out, so the token handed can have a few minutes left — and every Lite
// tool the run calls after that (the browser's, the folders', mail …) is refused as 「invalid or expired user JWT」.
//
//   · hand(jwt, {user, authUser, alive}): a turn sends this token to an agent run (lib/agent.js). alive(): whether the run is still this
//     turn's (the turn not finished). Kept at most MAX_MS after it was handed.
//   · mcpUser(jwt): the person of a token, for the /mcp gateways — Supabase's answer first; a token Supabase refuses is still that person's
//     while it is a handed one whose run is alive (and for GRACE_MS after the turn ended: a call already on its way). Nothing else
//     changes: a token never handed, or handed to a run that is over, is refused as before — and the screen API (auth()) never takes one.
//   · The same token handed twice (the person's next message, sent with the same page token) is one entry: alive while either run lives.
// Every token accepted only because it was handed is noted in the run journal (lib/runJournal.js: source mcp, kind handed_token).
import crypto from 'node:crypto'
import { userFromJwt } from './supa.js'
import * as J from './runJournal.js'

export const MAX_MS = 12 * 60 * 60 * 1000
export const GRACE_MS = 2 * 60 * 1000
const hands = new Map() // sha256(jwt) → {userId, authUser, runs: Set<alive>, at, endedAt}
const keyOf = (jwt) => crypto.createHash('sha256').update(String(jwt)).digest('hex')

// → forget(): the run is over (its turn finished) — the token is kept GRACE_MS more for a call already on its way
export function hand(jwt, { user, authUser = null, alive = () => true } = {}) {
  if (!jwt || !user?.id) return () => {}
  prune()
  const k = keyOf(jwt)
  const h = hands.get(k) || { userId: String(user.id), authUser: null, runs: new Set(), at: Date.now(), endedAt: 0 }
  if (h.userId !== String(user.id)) return () => {}
  if (authUser?.id === h.userId) h.authUser = authUser
  const run = { alive }
  h.runs.add(run)
  h.endedAt = 0
  hands.set(k, h)
  return () => { h.runs.delete(run); if (!h.runs.size) h.endedAt = Date.now() }
}

function prune(now = Date.now()) {
  for (const [k, h] of hands) {
    for (const r of h.runs) { let live = false; try { live = !!r.alive() } catch { /* a run that cannot say: over */ } if (!live) { h.runs.delete(r); if (!h.runs.size && !h.endedAt) h.endedAt = now } }
    if (now - h.at > MAX_MS || (!h.runs.size && h.endedAt && now - h.endedAt > GRACE_MS)) hands.delete(k)
  }
}

// a handed token whose run lives (or ended a moment ago) → {userId, authUser}, else null
export function handed(jwt, now = Date.now()) {
  if (!jwt) return null
  prune(now)
  const h = hands.get(keyOf(jwt))
  return h ? { userId: h.userId, authUser: h.authUser } : null
}

// The person of a token for an /mcp gateway: Supabase's user, or — a token it refuses that was handed to a run still alive — the person it
// was handed for (the auth server's own record of them, kept when the token was still good). → the user, or null
export async function mcpUser(jwt, { conv = null, path = '' } = {}) {
  const u = await userFromJwt(jwt)
  const h = jwt ? hands.get(keyOf(jwt)) : null
  if (u) { if (h && h.userId === u.id && !h.authUser) h.authUser = u; return u }
  const got = handed(jwt)
  if (got?.authUser) {
    J.note({ userId: got.userId, conv, source: 'mcp', kind: 'handed_token', data: { path, left_s: J.tokenLeft(jwt) } })
    return got.authUser
  }
  refused(jwt, { conv, path, handed: !!got })
  return null
}

// A token refused at a gateway, in the journal of the person it names (read from the token itself, not checked: at most once a minute
// for one person, so a made-up token cannot fill anyone's journal) — what a post-mortem needs to tell an expired token from anything else
const refusedAt = new Map()
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function refused(jwt, { conv, path, handed: wasHanded }) {
  let sub = ''
  try { sub = String(JSON.parse(Buffer.from(String(jwt).split('.')[1], 'base64url').toString('utf8')).sub || '') } catch { return }
  if (!UUID.test(sub)) return
  const now = Date.now()
  if (now - (refusedAt.get(sub) || 0) < 60_000) return
  refusedAt.set(sub, now)
  if (refusedAt.size > 5000) refusedAt.delete(refusedAt.keys().next().value)
  const left = J.tokenLeft(jwt, now)
  console.warn(`[mcp] ${path || '/mcp'}: token refused user=${sub.slice(0, 8)}${left != null ? ` (${left < 0 ? `expired ${-left}s ago` : `${left}s left`})` : ''}${wasHanded ? ' — handed to a run, its person never read' : ''}`)
  J.note({ userId: sub, conv, source: 'mcp', kind: 'refused_token', data: { path, left_s: left, ...(wasHanded ? { handed: true } : {}) } })
}

// (tests)
export const _test = { reset: () => { hands.clear(); refusedAt.clear() }, size: () => hands.size, prune }

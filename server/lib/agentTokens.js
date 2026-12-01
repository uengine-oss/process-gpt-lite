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
// Every token accepted only because it was handed is noted in the run journal (lib/runJournal.js: source mcp, kind handed_token), and one
// refused although it was handed (kind refused_token); a token this server never handed is refused as before, with one log line at most.
import crypto from 'node:crypto'
import { userFromJwt } from './supa.js'
import * as J from './runJournal.js'

export const MAX_MS = 12 * 60 * 60 * 1000
export const GRACE_MS = 2 * 60 * 1000
const hands = new Map() // sha256(jwt) → {userId, authUser, runs: Set<alive>, at, endedAt}
const keyOf = (jwt) => crypto.createHash('sha256').update(String(jwt)).digest('hex')

// → forget(): the run is over (its turn finished) — the token is kept GRACE_MS more for a call already on its way.
// conv(): the conversation the run works in (read when a call comes — a turn learns it from the agent service's first event): a gateway call
// that names another conversation is not this run's (review #176 — someone else holding the token cannot use it for another conversation)
export function hand(jwt, { user, authUser = null, alive = () => true, conv = () => null } = {}) {
  if (!jwt || !user?.id) return () => {}
  prune()
  const k = keyOf(jwt)
  const h = hands.get(k) || { userId: String(user.id), authUser: null, runs: new Set(), at: Date.now(), endedAt: 0 }
  if (h.userId !== String(user.id)) return () => {}
  if (authUser?.id === h.userId) h.authUser = authUser
  const run = { alive, conv }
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

// a handed token whose run lives (or ended a moment ago) → {userId, authUser, convs}, else null. convs: the conversations its live runs work
// in (none known: any)
export function handed(jwt, now = Date.now()) {
  if (!jwt) return null
  prune(now)
  const h = hands.get(keyOf(jwt))
  if (!h) return null
  const convs = new Set()
  for (const r of h.runs) { try { const c = r.conv?.(); if (c) convs.add(String(c)) } catch { /* none */ } }
  return { userId: h.userId, authUser: h.authUser, convs }
}

// The person of a token for an /mcp gateway: Supabase's user, or — a token it refuses that was handed to a run still alive — the person it
// was handed for (the auth server's own record of them, kept when the token was still good). → the user, or null
export async function mcpUser(jwt, { conv = null, path = '' } = {}) {
  const u = await userFromJwt(jwt)
  const h = jwt ? hands.get(keyOf(jwt)) : null
  if (u) { if (h && h.userId === u.id && !h.authUser) h.authUser = u; return u }
  const got = handed(jwt)
  // (a call that names a conversation must name one of the run's — a gateway the agent service calls without one is taken as before)
  const otherConv = !!(got && conv && got.convs.size && !got.convs.has(String(conv)))
  if (got?.authUser && !otherConv) {
    J.note({ userId: got.userId, conv, source: 'mcp', kind: 'handed_token', data: { path, left_s: J.tokenLeft(jwt) } })
    return got.authUser
  }
  refused(jwt, { conv, path, got, otherConv })
  return null
}

// A token refused at a gateway. In the journal only when this server handed it to a run (its person is known, not read from the token —
// a made-up token names anyone: review #176), in its run's conversation; one log line at most every 10 s for the rest — what a
// post-mortem needs to tell an expired token from anything else, never a way to fill a journal or the log
let refusedLogAt = 0
function refused(jwt, { conv, path, got, otherConv }) {
  const now = Date.now()
  const left = J.tokenLeft(jwt, now)
  const ago = left != null ? ` (${left < 0 ? `expired ${-left}s ago` : `${left}s left`})` : ''
  if (got) {
    console.warn(`[mcp] ${path || '/mcp'}: handed token refused user=${got.userId.slice(0, 8)}${ago}${otherConv ? ' — another conversation' : ' — its person never read'}`)
    J.note({ userId: got.userId, conv: got.convs.size ? [...got.convs][0] : null, source: 'mcp', kind: 'refused_token', data: { path, left_s: left, handed: true, ...(otherConv ? { other_conv: true } : {}) } })
    return
  }
  if (now - refusedLogAt < 10_000) return
  refusedLogAt = now
  console.warn(`[mcp] ${path || '/mcp'}: token refused${ago}`)
}

// (tests)
export const _test = { reset: () => { hands.clear(); refusedLogAt = 0 }, size: () => hands.size, prune }

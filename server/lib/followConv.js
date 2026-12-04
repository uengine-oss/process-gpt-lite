// A mail follow-up's own conversation (lib/mailFollow.js followConvId — mail-<action key>-<20 hex>), as the modules that keep it apart read
// it: lib/agent.js (its lists, the router), lib/context/items.js · refer.js · digest.js (it is never another turn's context). A leaf
// module: no imports, so none of those loads the mail code to read an id.

// the action key a conversation id names, or null (a mail's drafts' conversation, mail-<24 hex> — lib/ownConversations.js — is not one)
export function followKeyOf(conv) {
  const m = /^mail-(.+)-([0-9a-f]{20})$/s.exec(String(conv ?? ''))
  return m ? m[1] : null
}
// the same, as a Postgres regular expression (conversation_id ~ FOLLOW_CONV_SQL)
export const FOLLOW_CONV_SQL = '^mail-.+-[0-9a-f]{20}$'

// ---------- the router's own stream and a follow-up being filed (one server process) ----------
// A message routed through the context router's own stream reaches the agent before Lite learns which conversation it went to, and the
// router picks among the person's context_threads rows. A follow-up's conversation filed after Lite looked (lib/mailFollow.js
// followConvNear) but before the router read its rows could be picked with no lists on the request. So the two wait for each other:
//   · a turn takes a lease just before it looks, and gives it back once the router has answered (its response's head — the router has
//     read its rows by then) or once the turn does not go through the router's stream after all;
//   · a follow-up is filed inside whileFiling: the turns that look meanwhile see it (filingNow — they are routed first), and the filing
//     waits for the leases taken before (at most LEASE_MS: a lease older than that is not waited for).
export const LEASE_MS = 30_000
const leases = new Map() // userId → Map<token, taken at>
const filing = new Map() // userId → filings under way
// → give it back (once; later calls do nothing)
export function routerLease(userId, now = Date.now()) {
  const u = String(userId)
  const m = leases.get(u) || new Map()
  const tok = Symbol('lease')
  m.set(tok, now)
  leases.set(u, m)
  let back = false
  return () => {
    if (back) return
    back = true
    m.delete(tok)
    if (!m.size && leases.get(u) === m) leases.delete(u)
  }
}
export function leasesOut(userId, now = Date.now()) {
  let n = 0
  for (const at of leases.get(String(userId))?.values() || []) if (now - at < LEASE_MS) n++
  return n
}
export const filingNow = (userId) => (filing.get(String(userId)) || 0) > 0
// fn files the follow-up's conversation (lib/agent.js fileConversation); its row is there when fn ends
export async function whileFiling(userId, fn, { waitMs = LEASE_MS, stepMs = 50 } = {}) {
  const u = String(userId)
  filing.set(u, (filing.get(u) || 0) + 1)
  try {
    const until = Date.now() + waitMs
    while (leasesOut(u) && Date.now() < until) await new Promise((r) => setTimeout(r, stepMs))
    return await fn()
  } finally {
    const n = (filing.get(u) || 1) - 1
    if (n > 0) filing.set(u, n)
    else filing.delete(u)
  }
}

// The router's stream said where it took the message (its metadata event): a follow-up's conversation this request carried no lists for
// (they were made for sentTo, the conversation known before it went) — the turn is stopped at once (lib/agent.js)
export const routedWithoutLists = ({ routed, to, sentTo }) => !!routed && !!followKeyOf(to) && String(to) !== String(sentTo ?? '')

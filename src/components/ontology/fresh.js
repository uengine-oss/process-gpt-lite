// 「새로 발견」(2026-12-04 녹화 — 「새로 발견된 프로세스라고 해서 뭔가 뉴 해가지고 나오고」): the map says which processes reached 제안 within
// the last two weeks (server lib/ontology/fresh.js — `fresh: true`); whether this person has opened one yet is kept on their device, per
// account (as the map's other screen state — onto.hideSimple), under onto.seen.<user id>: the keys of the processes they opened.
// A process is opened when it is shown on the map — picked on its chip, opened by a link to it (?proc=…) or the one the map opens with. The
// badge of one opened on this visit stays until the chip is pressed (the person arrived to see it — 「새로 발견」 is where the chat said to
// look); the next visit has no badge.
export const SEEN_MAX = 300
export const seenKey = (userId) => `onto.seen.${userId || 'anon'}`

// storage: localStorage (or a stand-in) → Set of keys; a private window or a broken value → empty
export function readSeen(storage, userId) {
  try {
    const v = JSON.parse(storage?.getItem(seenKey(userId)) || '[]')
    return new Set(Array.isArray(v) ? v.map(String) : [])
  } catch { return new Set() }
}
// adds keys (the newest kept last, the oldest dropped past SEEN_MAX) → the Set as stored
export function markSeen(storage, userId, keys = []) {
  const now = readSeen(storage, userId)
  const add = [...keys].filter(Boolean).map(String)
  if (!add.length || add.every((k) => now.has(k))) return now
  for (const k of add) { now.delete(k); now.add(k) }
  const list = [...now].slice(-SEEN_MAX)
  try { storage?.setItem(seenKey(userId), JSON.stringify(list)) } catch { /* private window: the badge comes back next time */ }
  return new Set(list)
}
// is the process new to this person: fresh (the server's), still 제안, not opened
export const isNew = (p, seen) => !!p?.fresh && p.status === 'suggested' && (p.kind || 'flow') !== 'routine' && !seen.has(String(p.key))
// the new ones, in the map's order
export const newOnes = (processes = [], seen = new Set()) => processes.filter((p) => isNew(p, seen))

// Device preference only. Store message IDs, never file names, paths or content.
import { isCard } from './fileSelectRules.js'
import { folderFileKey, foldersFor } from './folderView.js'

export const removalKey = (user, room) => user && room ? 'pgl-artifacts-removed:' + JSON.stringify([user, room]) : ''

// A damaged value (not JSON, not a list) is read as an empty list: it hides nothing, and the next change writes a good one over it.
// A storage that cannot be read at all throws (the caller decides).
function read(key, storage) {
  const raw = (storage || window.localStorage).getItem(key)
  let ids = []
  try { ids = JSON.parse(raw || '[]') } catch { ids = [] }
  return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [])
}

export function removedIds(key, storage) {
  try { if (key) return read(key, storage) } catch { /* inaccessible preferences must not hide files */ }
  return new Set()
}

// also: on a restore, the other cards whose removal hid this one (restoreIds) — they come back with it
export function setRemoved(key, msg, removed, storage, also = []) {
  if (!key || !isCard(msg)) return false
  try {
    const store = storage || window.localStorage
    const ids = read(key, store)
    if (removed) ids.add(msg.id)
    else for (const id of [msg.id, ...also]) ids.delete(id)
    if (ids.size) store.setItem(key, JSON.stringify([...ids]))
    else store.removeItem(key)
    return true
  } catch { return false }
}

// Filter the final list, after path deduplication and fork overlays. Otherwise an older card replaces the removed one.
// A project (the scopes with a folder view — folderView.js foldersFor) is one room, and one path in it is one file wherever its cards are:
// the project's whole list, one sub-topic's, a sub-room's, a card from before the project folder and the folder's own card (folderTree shows
// those two as one tile). There a card taken out takes out every card of its path no newer than it, in every list of the room — else a
// sub-topic's or the older card would show in its place; a card made after it (a new edition, a sub-room's working copy changed later)
// shows. messages: the room's messages (all its sub-topics and sub-rooms — the removed cards need not be in this view).
const when = (m) => Date.parse(m?.created_at || '') || 0
function cutOf(removed, messages) {
  const cut = new Map()
  for (const m of messages || []) {
    if (!removed.has(m?.id)) continue
    const k = folderFileKey(m.content)
    if (k && (!cut.has(k) || when(m) > cut.get(k))) cut.set(k, when(m))
  }
  return cut
}
const covered = (m, cut) => { const k = folderFileKey(m?.content); return !!k && cut.has(k) && when(m) <= cut.get(k) }

export function visibleArtifacts(view, removed, messages) {
  if (!removed.size) return view
  if (!foldersFor(view.scope)) return { ...view, items: view.items.filter(({ msg }) => !removed.has(msg.id)) }
  const cut = cutOf(removed, messages || view.items.map((x) => x.msg))
  return { ...view, items: view.items.filter(({ msg }) => !removed.has(msg.id) && !covered(msg, cut)) }
}

// The cards a restore from this card takes out of the removed list: its own and, in a project, the removed cards of its path made at or
// after it (the ones that hid it) — so 「복원」 on any card the list hides brings that file back
export function restoreIds(msg, removed, scope, messages) {
  const ids = [msg.id]
  if (!foldersFor(scope)) return ids
  const k = folderFileKey(msg?.content)
  if (!k) return ids
  for (const m of messages || []) if (m?.id !== msg.id && removed.has(m?.id) && folderFileKey(m.content) === k && when(m) >= when(msg)) ids.push(m.id)
  return ids
}

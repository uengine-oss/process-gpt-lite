// Device preference only. Store message IDs, never file names, paths or content.
import { isCard } from './fileSelectRules.js'

export const removalKey = (user, room) => user && room ? 'pgl-artifacts-removed:' + JSON.stringify([user, room]) : ''

function read(key, storage) {
  const ids = JSON.parse((storage || window.localStorage).getItem(key) || '[]')
  if (!Array.isArray(ids)) throw new Error('Invalid artifact list')
  return new Set(ids.filter((id) => typeof id === 'string'))
}

export function removedIds(key, storage) {
  try { if (key) return read(key, storage) } catch { /* inaccessible preferences must not hide files */ }
  return new Set()
}

export function setRemoved(key, msg, removed, storage) {
  if (!key || !isCard(msg)) return false
  try {
    const store = storage || window.localStorage
    const ids = read(key, store)
    if (removed) ids.add(msg.id)
    else ids.delete(msg.id)
    if (ids.size) store.setItem(key, JSON.stringify([...ids]))
    else store.removeItem(key)
    return true
  } catch { return false }
}

// Filter the final list, after path deduplication and fork overlays. Otherwise an older card replaces the removed one.
export function visibleArtifacts(view, removed) {
  return removed.size ? { ...view, items: view.items.filter(({ msg }) => !removed.has(msg.id)) } : view
}

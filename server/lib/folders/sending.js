// One person's heavy work on this app server (openspec/changes/skill-size-no-limit — 「올리는 중」 자리): a folder's files going up
// (routes/folders.js …/files/batch), a skill's files (its registration from the page or from a folder) and — openspec/changes/knowledge-types
// — a new item's type applied from its first content (folders/knowledgeType.js: making a skill's run copy is the heavy part). At most
// SENDING_PER_PERSON at once in all, one at a time per key (a folder). Kept in this server's memory: a person's work across servers is
// 「servers × SENDING_PER_PERSON」 (design 「무게와 상한」 — a Redis lease when app servers are scaled out).
import { L } from '../lang.js'

export const SENDING_PER_PERSON = 2
const sending = new Set()
const sendingOf = new Map() // tenant:person → requests on their way

// → release() | null (taken: the caller says 429 busy, or — the type applier — leaves it for later)
export function takeSlot(person, key = null) {
  if ((key && sending.has(key)) || (sendingOf.get(person) || 0) >= SENDING_PER_PERSON) return null
  if (key) sending.add(key)
  sendingOf.set(person, (sendingOf.get(person) || 0) + 1)
  let held = true
  return () => {
    if (!held) return
    held = false
    if (key) sending.delete(key)
    const n = (sendingOf.get(person) || 1) - 1
    if (n > 0) sendingOf.set(person, n); else sendingOf.delete(person)
  }
}
// how many of a person's slots are taken now (tests)
export const takenOf = (person) => sendingOf.get(person) || 0
export const busyText = () => L('올리는 중인 것이 있어요 — 끝난 뒤에 다시 해 주세요.', 'An upload is under way — try again when it is done.')

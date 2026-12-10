// 위 검색의 결과 → 그 메시지 (spec openspec/specs/chat-search, change search-result-jump — 2026-12-10 휴대폰 녹화: 「초밥」 결과를 누르면
// 채팅으로 돌아갈 뿐 그 메시지가 보이지 않았다 · 「필터링되어 나와야 하는데」). The pure rules, without a browser (server/test/searchJump.test.js):
//   jumpPath · wholePath  where a result opens (the chat, a project's sub-topic or the whole project, a process case's page)
//   placeLabel · snippet  a result's row: where it is, and the part of its text around the found words (marked)
//   findMatches · stepFind · findCount  the find bar: the messages of the view on screen holding the words, newest first; ↑ older, ↓ newer
//   focusTarget · placeOf the row on screen that stands for a message, and what to do when the view does not show it
// Matching is the search's own: the words as typed, case aside (server lib/search.js does the same with ilike) — nothing here reads what a
// message means.
import { topicPath } from './projectTopics.js'
import { shownFor } from './inlineAnswer.js'

export const NOT_FOUND = '그 메시지를 찾지 못했어요 — 지워졌거나 옮겨졌을 수 있어요'
export const FIND_COUNT = (n, k) => `${n}개 중 ${k}`

const enc = encodeURIComponent
// r: a search result ({id, thread_id, kind, conv, inst}); view: the chat narrowed to one conversation (convFilter) and which conversation
// each chat message is in (convOf). → the address to open, or null when it has no screen
export function jumpPath(r, { convFilter = null, convOf = null } = {}) {
  if (!r) return null
  if (r.kind === 'chat') return convFilter && convOf?.[r.id] === convFilter ? `/chat/c/${enc(convFilter)}` : '/chat'
  if (r.kind === 'project' && r.thread_id) return topicPath(r.thread_id, r.conv || null)
  if (r.kind === 'process' && r.inst) return `/routines/${enc(r.inst)}`
  return null
}
// the whole room (a project's sub-topic whose view does not hold the message: the project's own view)
export function wholePath(r) {
  if (r?.kind === 'project' && r.thread_id) return topicPath(r.thread_id, null)
  if (r?.kind === 'process' && r.inst) return `/routines/${enc(r.inst)}`
  return r?.kind === 'chat' ? '/chat' : null
}

// where a result is, as its row says: 「채팅」 (with its conversation's title when the chat knows it), the project's name, 「프로세스 · 건」 —
// kind: the words of the screen (translated in English mode), name: what was written (a title — never translated)
export function placeParts(r, { convTitle = '' } = {}) {
  if (r?.kind === 'project') return r.title ? { kind: '', name: r.title } : { kind: '프로젝트', name: '' }
  if (r?.kind === 'process') return { kind: '프로세스', name: r.title || '' }
  return { kind: '채팅', name: convTitle || '' }
}
export function placeLabel(r, opts) {
  const p = placeParts(r, opts)
  return [p.kind, p.name].filter(Boolean).join(' · ')
}

// a message's text as one line, without markdown's marks (a heading's #, **bold**, `code`, a quote's >): what the row shows
const plain = (t) => String(t || '').replace(/```[^\n]*\n?/g, ' ').replace(/^\s{0,3}(#{1,6}|>)\s+/gm, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()
// The part of a text a result's row shows: from a few characters before the first found words (「…」 before when cut), up to max characters,
// split into pieces with the found words marked (hit) — every time they come, case aside. Drawn as text, never as HTML.
export function snippet(text, q, { before = 24, max = 160 } = {}) {
  const t = plain(text)
  const w = String(q || '').trim()
  const lower = t.toLowerCase()
  const needle = w.toLowerCase()
  const first = needle ? lower.indexOf(needle) : -1
  const start = first > before ? first - before : 0
  const end = Math.min(t.length, start + max)
  const parts = []
  let i = start
  while (needle && i < end) {
    const j = lower.indexOf(needle, i)
    if (j < 0 || j >= end) break
    if (j > i) parts.push({ t: t.slice(i, j), hit: false })
    parts.push({ t: t.slice(j, Math.min(end, j + needle.length)), hit: true })
    i = j + needle.length
  }
  if (i < end) parts.push({ t: t.slice(i, end), hit: false })
  return { cut: start > 0, more: end < t.length, parts }
}

const textOf = (m) => (typeof m?.content?.text === 'string' ? m.content.text : '')
// the messages of the view on screen (oldest first) whose text holds the words, newest first — the find bar's order (its 1 is the newest,
// as the results list)
export function findMatches(list, q) {
  const w = String(q || '').trim().toLowerCase()
  if (!w) return []
  const out = []
  for (const m of list || []) if (m?.id && textOf(m).toLowerCase().includes(w)) out.push(m.id)
  return out.reverse()
}
// the next one: 'older' (↑, up the chat) or 'newer' (↓) — null past the end. From one not among them, ↑ starts at the newest.
export function stepFind(matches, cur, dir) {
  const i = (matches || []).indexOf(cur)
  if (i < 0) return dir === 'older' ? matches?.[0] ?? null : null
  const j = dir === 'older' ? i + 1 : i - 1
  return j >= 0 && j < matches.length ? matches[j] : null
}
// 「N개 중 k」: k is 0 when the one pointed at is not among them
export const findCount = (matches, cur) => ({ n: (matches || []).length, k: (matches || []).indexOf(cur) + 1 })

// The row on screen that stands for a message: a pick-one card its task card answers in place → the task card (src/inlineAnswer.js); one
// of a turn's files drawn as one card (src/fileGroups.js fileRuns) → that card (its first document's id)
export function focusTarget(list, runs, id) {
  const shown = shownFor(list, id) || id
  if (!runs?.member?.has(shown)) return shown
  for (const [lead, docs] of runs.lead) if (docs.some((m) => m.id === shown)) return lead
  return shown
}

// What the view does with the message chosen: 'shown' (in the view's list — bring it up), 'room' (the room has it, the view does not — a
// project's sub-topic: open the whole room), 'wait' (the room is not read yet), 'reload' (not in the room this page has — made on another
// device, its live event missed: read the room once more), 'missing' (read again and still not there: say so)
export function placeOf(id, { shown = [], room = null, reloaded = false } = {}) {
  if ((shown || []).some((m) => m?.id === id)) return 'shown'
  if (!room) return 'wait'
  if (room.some((m) => m?.id === id)) return 'room'
  return reloaded ? 'missing' : 'reload'
}

// 프로젝트 방에서 포크하기(spec openspec/changes/project-fork-thread specs/project-room, server lib/projectForks.js): the pieces with no screen
// in them — which conversations of a project are its sub-rooms, the forks as the bar and the project list show them, what a sub-room's
// composer says, and who may do what there. A fork = one person's working copy of the project's folder with its own sub-room.

export const OPEN = ['working', 'requested', 'merging', 'conflicted']
export const CLOSED = ['merged', 'discarded']
export const isOpen = (f) => OPEN.includes(f?.status)

// the sub-rooms' conversations (src/projectTopics.js topicOf keeps their lines apart from the room's)
export const forkConvs = (forks = []) => new Set((forks || []).map((f) => String(f?.conv || '')).filter(Boolean))
export const forkOfConv = (forks = [], conv = null) => (conv ? (forks || []).find((f) => String(f?.conv) === String(conv)) || null : null)

// the bar's and the list's rows: the open ones (mine first, then the newest), and how many are done (merged · discarded — folded)
const t = (x) => { const v = new Date(x).getTime(); return Number.isFinite(v) ? v : 0 }
export function forkRows(forks = [], meId = null) {
  const open = (forks || []).filter(isOpen).sort((a, b) => (String(b.user?.id) === String(meId)) - (String(a.user?.id) === String(meId)) || t(b.updatedAt || b.createdAt) - t(a.updatedAt || a.createdAt))
  const done = (forks || []).filter((f) => !isOpen(f)).sort((a, b) => t(b.updatedAt || b.createdAt) - t(a.updatedAt || a.createdAt))
  return { open, done }
}

// who this person is in a fork: its maker, the project's owner (thread.member: someone else's project, opened as a member)
export function roleIn(fork, thread, meId) {
  const owner = !!thread && !thread.member && String(thread.user_id || '') === String(meId || '')
  return { owner, creator: !!fork && String(fork.user?.id) === String(meId || ''), left: !!fork?.user?.left }
}
// 「버리기」: its maker (still in the project) or the project's owner, while it is open and not being merged
export const mayDiscard = (fork, thread, meId) => {
  const r = roleIn(fork, thread, meId)
  return ['working', 'requested', 'conflicted'].includes(fork?.status) && ((r.creator && !r.left) || r.owner)
}

// the sub-room bar's buttons (server lib/projectForks.js may · MOVES): each {key, text, main} — main: the one thing to do next, drawn dark.
//   pull 「최신 내용 받기」 · request 「병합 요청」 · withdraw 「요청 거두기」 — its maker (still in the project)
//   revert 「범위 밖 변경 되돌리기」 — its maker, a handed folder's copy with changes outside that folder (the next thing to do then)
//   merge 「병합」 (the owner's own copy, or one whose maker left — from 「작업 중」) · review 「검토」 (a request) · resolve 「충돌 풀기」 — the owner
//   changes 「바뀐 것 보기」 — anyone of the project, when there is nothing else for them
//   abort 「병합 그만두기」 — the owner, on a merge still 「병합 중」 after STUCK_MS (its server stopped midway: back to the request, the
//   project's folder as it was — server lib/projectForks.js stopMerge waits on the project's lock, so a merge still running finishes first)
export const STUCK_MS = 2 * 60 * 1000
export function forkActions(fork, thread, meId, now = Date.now()) {
  if (!fork || !isOpen(fork)) return []
  const r = roleIn(fork, thread, meId)
  if (fork.status === 'merging') return r.owner && now - t(fork.updatedAt) > STUCK_MS ? [{ key: 'abort', text: '병합 그만두기', main: true }] : []
  const mine = r.creator && !r.left
  const out = []
  // (a handed folder's copy that changed files outside its folder: a merge keeps to the folder — putting them back comes first; a request
  // goes all the same, with them named, and the owner may choose to merge them too)
  const stray = mine && !!fork.scope && fork.outside > 0 && ['working', 'requested'].includes(fork.status)
  if (stray) out.push({ key: 'revert', text: '범위 밖 변경 되돌리기', main: true })
  if (fork.status === 'working') {
    if (mine) out.push({ key: 'pull', text: '최신 내용 받기' })
    if (r.owner && (r.creator || r.left)) out.push({ key: 'merge', text: '병합', main: !stray })
    else if (mine) out.push({ key: 'request', text: '병합 요청', main: !stray })
  }
  if (fork.status === 'requested') {
    if (mine) out.push({ key: 'withdraw', text: '요청 거두기' })
    if (r.owner) out.push({ key: 'review', text: '검토', main: !stray })
  }
  if (fork.status === 'conflicted' && r.owner) out.push({ key: 'resolve', text: '충돌 풀기', main: true })
  if (!out.some((a) => a.main)) out.push({ key: 'changes', text: '바뀐 것 보기' })
  return out
}

// what the sub-room's composer says (its placeholder) and whether it takes words at all: a closed sub-room is read only; someone else's
// takes words — they stay in it — but the AI works for its maker only (server lib/agent.js delegate)
export function composerOf(fork, thread, meId) {
  if (!fork) return null
  const r = roleIn(fork, thread, meId)
  const name = fork.user?.name || '만든 사람'
  if (r.left) return { readOnly: true, text: '작업본을 만든 사람이 프로젝트에서 나갔어요 · 읽기만 할 수 있어요' }
  if (fork.status === 'merged') return { readOnly: true, text: '병합된 작업본이에요 · 읽기만 할 수 있어요' }
  if (fork.status === 'discarded') return { readOnly: true, text: '버린 작업본이에요 · 읽기만 할 수 있어요' }
  if (fork.status === 'merging') return { readOnly: true, text: '이 작업본은 지금 병합 중이에요' }
  if (!r.creator) return { readOnly: false, text: `${name} 님의 작업본 · 남긴 말은 AI에게 가지 않아요` }
  // (its maker sending while it is asked for: the request is taken back first — server lib/agent.js backToWork)
  if (fork.status === 'requested') return { readOnly: false, text: '보내면 병합 요청을 거두고 이어서 작업해요' }
  if (fork.status === 'conflicted') return { readOnly: false, text: '프로젝트 주인이 충돌을 풀고 있어요 · 남긴 말은 AI에게 가지 않아요' }
  return { readOnly: false, text: '이 작업본에서 이어서 묻기 · 프로젝트 지식은 병합할 때까지 그대로예요' }
}

// the state's chip: its words and its tone (the bar, the list)
export const stateTone = (s) => ({ working: 'work', requested: 'ask', merging: 'busy', conflicted: 'warn', merged: 'done', discarded: 'off' }[s] || 'work')
export const stateText = (s) => ({ working: '작업 중', requested: '병합 요청', merging: '병합 중', conflicted: '충돌', merged: '병합됨', discarded: '버림' }[s] || s || '')

// a message of the project's room one may fork from: a person's or the AI's words in the room itself (not in a sub-room, not a card)
export const forkableMessage = (m, forks = []) => !!m?.id && ['user', 'agent'].includes(m.role) && ['text', 'doc'].includes(m.kind)
  && !!String(m.content?.text || '').trim() && !(m.content?.conv && forkConvs(forks).has(String(typeof m.content.conv === 'object' ? m.content.conv.id : m.content.conv)))

// one press of 「만들기」 = one fork (the server takes the same key once)
export const newKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`)

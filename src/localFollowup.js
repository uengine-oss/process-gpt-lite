// A run that takes more of the person's words keeps one card, shown right under the latest of those words (change
// local-agent-followup-progress): the chat run of a CLI on their PC (local_run — the server names the message: followupMessageId) and,
// since 2026-12-17 (사용자 「이 방식을 브라우저 유즈 창을 재사용하는 경우에도 적용하면 좋겠다」), a browser task the words went into — steering it,
// answering it in the chat (task — the person's message carries content.toTask, server lib/agent.js markToTask), or going on with it on the
// same card (content.toCard — markGoesOn: only for this, never read by the agent's hand-back). Only the visible list moves: never the
// stored message, its order, its terminal or its browser.
// No move when the words are not in the list (a part of the chat not loaded, a conversation filtered out), when an older server names none,
// or when the words came before the card (a new run already below its request).
const anchorKey = (m) => (m.kind === 'local_run' && m.content?.chat && m.content.followupMessageId ? `m:${m.content.followupMessageId}`
  : m.kind === 'task' && m.id != null ? `t:${m.id}` : null)

// the card a message of the person's is the latest words for: a CLI run that names it, a browser task the message went to
function cardFor(m, seen) {
  if (m.role !== 'user') return null
  const to = m.content?.toTask || m.content?.toCard
  return seen.get(`m:${m.id}`) || (to ? seen.get(`t:${to}`) : null) || null
}

export function placeFollowups(rows) {
  const seen = new Map(), last = new Map()
  for (const m of rows) {
    const key = anchorKey(m)
    if (key) { seen.set(key, m); continue }
    const card = cardFor(m, seen)
    // (a CLI run is named one message; a browser task may take several — the latest one wins)
    if (card) last.set(card, m)
  }
  if (!last.size) return rows
  const after = new Map()
  for (const [card, m] of last) after.set(m, [...(after.get(m) || []), card])
  const moved = new Set(last.keys())
  const out = []
  for (const m of rows) {
    if (moved.has(m)) continue
    out.push(m)
    if (after.has(m)) out.push(...after.get(m))
  }
  return out
}
// (the name it had while it moved CLI runs only)
export const placeLocalRuns = placeFollowups

// m: a row right after prev — a card this rule put under the words it took (its date line is that of the words, even across midnight)
export function placedUnder(m, prev) {
  if (!m || !prev || prev.role !== 'user') return false
  if (m.kind === 'local_run') return !!m.content?.followupMessageId && String(m.content.followupMessageId) === String(prev.id)
  if (m.kind === 'task') { const to = prev.content?.toTask || prev.content?.toCard; return !!to && String(to) === String(m.id) }
  return false
}

export function followupStatus(run) {
  if (!run.chat || !run.followupMessageId || !run.followupSteerId) return null
  const s = run.steers?.find(item => item.id === run.followupSteerId)
  if (!s) return null
  const label = {
    pending: '추가 요청을 보내는 중이에요.',
    sent: '추가 요청을 PC로 보냈어요.',
    received: 'PC에서 추가 요청을 받았어요.',
    applied: '세션에 추가 요청을 전달했어요.',
    failed: '추가 요청을 전달하지 못했어요.',
  }[s.state]
  if (!label) return null
  return { state: s.state, label, reason: s.state === 'failed' ? s.reason : null }
}

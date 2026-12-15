// Move only the visible chat card, never the persisted message or its terminal session.
// A filtered-out anchor, an older server, or a new run already below its request needs no move.
export function placeLocalRuns(rows) {
  const waiting = new Map(), after = new Map()
  for (const m of rows) {
    if (m.kind === 'local_run' && m.content?.chat && m.content.followupMessageId) {
      waiting.set(String(m.content.followupMessageId), m)
    } else if (m.role === 'user') {
      const card = waiting.get(String(m.id))
      if (card) {
        after.set(m, card)
        waiting.delete(String(m.id))
      }
    }
  }
  if (!after.size) return rows
  const moved = new Set(after.values())
  const out = []
  for (const m of rows) {
    if (moved.has(m)) continue
    out.push(m)
    if (after.has(m)) out.push(after.get(m))
  }
  return out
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

// 「더 높은 모델로」 on the page (change raise-model-and-learn, spec raise-model): what the ladder, a turn and an answer say, as plain functions
// (server/test/raiseView.test.js). The server checks everything again (server routes/raise.js).

// the ladder ({enabled, rungs: [{key, name, external, provider, cost, locked}], left, limit, resetsAt}) seen from one rung
export function standing(ladder, from) {
  if (!ladder?.enabled || !Array.isArray(ladder.rungs) || ladder.rungs.length < 2) return null
  const i = Math.max(0, ladder.rungs.findIndex((r) => r.key === from))
  return { at: i, now: ladder.rungs[i], next: ladder.rungs[i + 1] || null, top: i === ladder.rungs.length - 1, rungs: ladder.rungs }
}

// how much dearer, from the two rungs' unit prices: an estimate, never a charge. → {n} times · {same} · {more} when a price is not known
export function dearer(from, to) {
  const a = Number(from?.cost), b = Number(to?.cost)
  if (!(a > 0) || !(b > 0)) return { more: true }
  const n = b / a
  if (n < 1.2) return { same: true }
  return { n: n >= 2 ? Math.round(n) : Math.round(n * 10) / 10 }
}

// the answers that can be raised from: this person's, the last word of their conversation, nothing of that conversation under way
// (as server routes/raise.js answerToRaise; a message whose turn is still finding its conversation may be any one's — one that never got a
// conversation was answered without an agent, and stands in no one's way)
export function raisable(messages, me, turns = []) {
  const out = new Set(), seen = new Set(), busy = new Set(), saids = new Set(), untold = new Set()
  if (!me) return out
  for (const t of turns) { if (t.conversationId) busy.add(String(t.conversationId)); if (t.msgId) (t.conversationId ? saids : untold).add(String(t.msgId)) }
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i], c = m.content || {}, conv = c.conv ? String(c.conv) : null
    const answer = m.role === 'agent' && (m.kind === 'text' || m.kind === 'doc') && !!c.raise
    if (answer && conv && !seen.has(conv) && !busy.has(conv) && !saids.has(String(c.raise.said)) && !untold.has(String(c.raise.said)) && String(c.raise.by) === String(me)) out.add(m.id)
    if (m.role !== 'user' && !answer) continue
    if (conv) seen.add(conv)
    else if (answer || untold.has(String(m.id))) break
  }
  return out
}

// answers another one was raised from → the one that came after (the earlier one folds)
export const raisedOver = (messages) => new Map(messages.filter((m) => m.content?.raise?.of).map((m) => [String(m.content.raise.of), m.id]))

// where a turn's card stands: under the person's message — for work raised from an answer, under that answer (the newest of the same message)
export function cardPlace(messages, msgId) {
  for (let i = messages.length - 1; i >= 0; i--) if (msgId && messages[i].content?.raise?.said === msgId) return messages[i].id
  return msgId
}

// did it not go as asked: a step not done, nothing to say it was done, an error, a raise that was lost
export function troubled(content) {
  const c = content || {}, p = c.plan
  if (c.failed || c.raiseLost || c.raise?.trouble) return 'failed'
  if (Array.isArray(p?.steps) && p.steps.some((s) => s.state === 'missed')) return 'missed'
  return p?.unchecked ? 'unchecked' : ''
}

// a tool's own name in the words of what it works on, beside the name itself (names of tools, not words of a person; as server lib/agent.js PHASES)
const WORKS_ON = [[/calendar/, '일정', 'Calendar'], [/mail/, '메일', 'Mail'], [/drive/, '드라이브', 'Drive'], [/slack|telegram|message/, '메시지', 'Message'], [/^browser_/, '브라우저', 'Browser']]
export function toolName(tool, en = false) {
  const plain = String(tool || '').replace(/_/g, ' ').trim(), hit = WORKS_ON.find(([re]) => re.test(String(tool || '').toLowerCase()))
  return { name: hit ? hit[en ? 2 : 1] : plain, detail: hit ? plain : '' }
}

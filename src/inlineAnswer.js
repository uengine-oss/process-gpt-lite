// One place to answer a waiting browser task (2026-12-03 녹화 23:11: the task card said why it waits with 「승인하러 가기」, and the same
// question stood again below it as its own card with 「취소 · 승인」 — 「여기랑 여기랑 지금 헷갈려 … 이거 하나만 있으면 될 것 같은데 … 승인하기 위한
// 화면으로 또 뛰어넘는 이유가 뭘까?」). The task card itself carries the answer of its pending pick-one card — an approval, a choice, a file to
// upload — and answers the same POST /api/choices/<card id>; that card is left out of the chat while the task card is there to answer it, and
// shows again once answered, as the record of the answer (「✓ 승인」). A card that asks for a login, a card or a code (vault) stays as it is.

// list: the chat's messages; task: a task card → the pending choice card it answers in place, or null
// (a task still 「running」 too: the server posts the card a moment before it marks the task as waiting — lib/browser.js waitForUser, so
// whoever sees 「needs input」 also finds what to answer — and the card is not to show in the chat meanwhile, nor pull it down to itself)
const WAITS = new Set(['needs_input', 'running'])
export function inlineCard(list, task) {
  if (!task || task.kind !== 'task' || !WAITS.has(task.content?.state)) return null
  return (list || []).find((m) => m?.kind === 'choice' && m.content?.taskId === task.id && m.content?.state === 'pending' && !m.content?.vault) || null
}

// → true when msg is a pending choice card its task card in the same list answers in place (left out of the chat while it waits)
export function answeredInline(list, msg) {
  if (msg?.kind !== 'choice' || msg.content?.state !== 'pending' || msg.content?.vault || !msg.content?.taskId) return false
  const task = (list || []).find((m) => m?.kind === 'task' && m.id === msg.content.taskId)
  return !!task && inlineCard(list, task)?.id === msg.id
}

// a link to one message (?m=<id>) that names a choice card answered in place: its task card instead
export function shownFor(list, id) {
  const m = (list || []).find((x) => x?.id === id)
  return m && answeredInline(list, m) ? m.content.taskId : id
}

// What an answer to a pick-one card sends (POST /api/choices/<card id>) — the same from the chat's card (ChoiceCard.vue) and from the task card
// that answers it in place (TaskCard.vue): a file question's 「취소」 is { cancel: true } alone, never a value — a file may be named 「취소」
// (server lib/fileChoice.js fileReply) — and only a file question has it (null: nothing to send); 「다음부터 묻지 않기」 goes only on a card the
// server offered it on (content.remember). 2026-12-23: the task card sent { value } only, so the file question it answers had no 취소 at all
export function choiceBody(content, { value, cancel = false, remember = false } = {}) {
  if (cancel) return content?.files ? { cancel: true } : null
  return { value, ...(content?.remember ? { remember: remember === true } : {}) }
}

// Upload approvals keep filenames and the folder on the private choice, out of the public task reason.
export function inlineQuestion({ question, upload }, reason) {
  return upload && question ? question : reason || question
}

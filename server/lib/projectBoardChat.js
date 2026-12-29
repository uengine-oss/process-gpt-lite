// 방의 대화에서 목표 보드를 말로 고치기 (change goals-board, tasks 4.4) — 「1차 시연을 쓸 수 있음까지로 옮겨 줘」를 프로젝트 방에서 말했을 때.
// 가드레일을 채팅으로 바꾸는 길(lib/guardrailChat.js)과 같다: 라우터가 도구를 고르고(lib/agent.js change_goals_board) → 무엇이 바뀌는지 카드로 보이고 →
// 그 말을 한 사람이 「저장」을 눌러야 저장한다. 저장하기 전에는 아무것도 바뀌지 않는다.
//   · 뜻은 보드의 「말로 고치기」와 같은 것이 읽는다(lib/projectBoardSay.js say): 권한 · 한도 · 되물음이 모두 같다. 저장도 보드의 저장(projectBoard.js save)이라
//     바뀐 기록 하나 · 방의 칩 하나 · 되돌리기 하나로 남는다.
//   · 카드(content.boardSay)는 방의 메시지라 어느 서버에서 눌러도 같다: { said, words, rev, ops, lines, asks?, state, by, tenant }
//     state: asking(되물음) · pending(저장을 기다림) · saving(since · until · was: 맡은 때 · 다시 누를 수 있는 때 · 그 앞의 상태) · saved · cancelled · stale(그사이 보드가 바뀜 — 같은 말로 다시 볼 수 있다)
import { config } from '../config.js'
import { q } from './supa.js'
import { L, isEn } from './lang.js'
import { addMessage, emitToRoom } from './store.js'
import { emit } from './bus.js'
import { applyOps } from '../shared/boardOps.js'

// (read when a card is: lib/agent.js reads this file for its tool, and the goals' readers come round to agent.js again)
const lib = () => Promise.all([import('./projectBoard.js'), import('./projectBoardSay.js')])
const arr = (x) => (Array.isArray(x) ? x : [])
const cap = (s, n) => String(s ?? '').trim().slice(0, n)
const fail = (status, message, code) => Object.assign(new Error(message), { status, code })

export const ROUTER_TOOL = {
  type: 'function',
  function: {
    name: 'change_goals_board',
    description: "In a project whose goals are set, the person wants THIS project's goals board (목표 보드) changed: the level a row must reach by a milestone, a checkpoint added, reworded, moved, assigned, dated or taken out, an initiative (과제) added or changed, what a level means here: «1차 시연을 쓸 수 있음까지로 옮겨 줘», «장비 견적 확인은 구매팀이 다음 주 금요일까지로 해 줘», «목표 보드에 반품 과제 하나 더해 줘», «move the pilot milestone to Usable». Nothing changes yet: a card shows what would change and the person saves it. NOT for adding, renaming or re-dating a milestone itself, not for the project's principles, not for a question about the goals or how far they are, and not for doing the work a checkpoint names.",
    parameters: { type: 'object', properties: {
      request: { type: 'string', description: 'What to change on the board, in the words the person used; only when the message leans on what was said just before (「그것도」, 「그 날짜로」), written out so that it stands alone. Add nothing they did not say' },
      ack: { type: 'string', description: '해요체 한 문장: 아래 카드에서 확인하고 저장하면 바뀐다고(바꿨다고 말하지 말 것)' },
    }, required: ['request', 'ack'] },
  },
}
// is there a board to change in this room (its goals are set)? — asked before each turn of a project, and never holds one up (lib/agent.js)
export const boardOn = (threadId) => q(`select 1 as x from pro_project_goals where project_id=$1 and tenant_id=$2 and state not in ('draft', 'dropped') limit 1`, [threadId, config.tenantId]).then((r) => r.length > 0, () => false)

const word = (c) => (isEn() ? c.en : c.ko)
// the words read on the board as it is now → the card's content
async function read(user, threadId, { said, words }, deps) {
  const [B, { say }] = await lib(), now = await B.readFor(user.id, threadId), r = await say(user, threadId, { text: words, rev: now.rev }, deps)
  const card = { said, words, rev: now.rev, by: String(user.id), tenant: config.tenantId }
  if (r.asks?.length) return { text: r.asks.length === 1 ? r.asks[0].text : L('보드를 고치기 전에 여쭤볼 것이 있어요.', 'A few questions before the board changes.'), boardSay: { ...card, ops: [], asks: r.asks, state: 'asking' } }
  if (!r.ops.length) return { text: r.note, boardSay: null }
  const lines = applyOps(now, r.ops, { owner: now.canEdit }).changes.map(word)
  return { text: r.note || L('목표 보드를 이렇게 바꿀게요.', 'This is how the board would change.'), boardSay: { ...card, ops: r.ops, lines, state: 'pending' } }
}
// The card in the room. own: the person typed these words themselves (guardrailChat.js ownWords) → the message
export async function offer(user, { threadId, said, args = {}, own = true, tag = {} }, deps) {
  const post = (content) => addMessage(user.id, threadId, 'agent', 'text', { ...content, ...tag })
  if (!own) return post({ text: L('목표 보드는 직접 적은 말로만 고쳐요. 바꿀 것을 적어 주세요.', 'The goals board changes only on your own typed words. Type what to change.') })
  const words = cap(args.request, 1000) || cap(said, 1000)
  try {
    const { boardSay, text } = await read(user, threadId, { said: cap(said, 400), words }, deps)
    return post({ text, ...(boardSay ? { boardSay } : {}) })
  } catch (e) {
    // (not theirs to change, the hour's count, no answer: said as it is)
    if (!e.status) throw e
    return post({ text: e.message })
  }
}

async function cardOf(userId, threadId, messageId) {
  const [m] = await q(`select * from pro_messages where id::text=$1 and thread_id::text=$2 and jsonb_typeof(content->'boardSay') = 'object'`, [String(messageId || ''), String(threadId)])
  const c = m?.content.boardSay
  // (whose words they are: nobody else answers for them, in a room several people share)
  if (!m || c.tenant !== config.tenantId || c.by !== String(userId)) throw fail(404, L('그 카드를 찾지 못했어요.', "Couldn't find that card."), 'not_found')
  return m
}
const FROM = { save: 'pending', answer: 'asking', again: 'stale' }
// how long a card stays 「saving」 before it may be pressed again: the server that took it is gone by then (a save is quick; words read again wait for the model)
export const HELD = { save: 2 * 60_000, answer: 12 * 60_000, again: 12 * 60_000 }
// from: the state it must still be in, and whose taking (since) — two presses at once: the second finds it gone
async function put(userId, m, content, from, since = null) {
  const [u] = await q(`update pro_messages set content = content || $2::jsonb where id=$1 and content->'boardSay'->>'state' = $3 and content->'boardSay'->>'since' is not distinct from $4 returning *`, [m.id, JSON.stringify(content), from, since])
  if (u) await emitToRoom(userId, u.thread_id, 'message', u).catch(() => emit(userId, 'message', u))
  return u || null
}
// 「저장」 · 「취소」 · an answer to what it asked · 「다시 보기」 → { message, board? }
export async function settle(user, threadId, { messageId, choice, answers } = {}, deps) {
  const m = await cardOf(user.id, threadId, messageId), { since: taken = null, until, was, ...held } = m.content.boardSay
  // (left in the middle by a server that stopped: as it was before. A save that did go through has moved the board on, so this one is refused as stale)
  const left = held.state === 'saving' && !!was && Date.parse(until) < Date.now(), at = held.state, now = left ? was.state : at, c = { ...held, state: now }
  const answered = () => fail(409, L('이미 답한 카드예요.', 'This card was already answered.'), 'already')
  if (choice === 'cancel') {
    // (one left in the middle: whether it was saved is not known, so it is not called undone)
    if (!['pending', 'asking', 'stale'].includes(at)) throw answered()
    const u = await put(user.id, m, { boardSay: { ...c, state: 'cancelled' } }, at)
    if (!u) throw answered()
    return { message: u }
  }
  if (!FROM[choice]) throw fail(400, 'choice: save | cancel | answer | again')
  if (now !== FROM[choice]) throw answered()
  const since = new Date().toISOString(), end = (content) => put(user.id, m, content, 'saving', since)
  if (!await put(user.id, m, { boardSay: { ...c, state: 'saving', since, until: new Date(Date.now() + HELD[choice]).toISOString(), was: { state: now, choice } } }, at, taken)) throw answered()
  try {
    if (choice === 'save') {
      const [B] = await lib(), after = await B.save(user.id, threadId, { rev: c.rev, ops: c.ops, via: 'words' })
      // (what was saved is on the board and in its history — no copy of it stays in the message)
      const { ops: _, lines: __, ...rest } = c
      return { message: await end({ boardSay: { ...rest, state: 'saved', changeId: after.saved.change } }), board: after }
    }
    const said = arr(answers).map((x) => cap(x, 200)), asks = arr(c.asks)
    if (choice === 'answer' && (said.length !== asks.length || said.some((x) => !x))) throw fail(400, L('답을 적어 주세요.', 'Write an answer.'), 'no_answer')
    const words = choice === 'answer' ? [c.words, ...asks.map((a, i) => L(`(물음: ${a.text} 답: ${said[i]})`, `(Asked: ${a.text} Answer: ${said[i]})`))].join('\n') : c.words
    const { boardSay, text } = await read(user, threadId, { said: c.said, words }, deps)
    return { message: await end({ text, boardSay: boardSay || { ...c, ops: [], asks: [], state: 'cancelled' } }) }
  } catch (e) {
    const moved = choice === 'save' && e.code === 'stale'
    const u = await end({ boardSay: { ...c, state: moved ? 'stale' : now } })
    if (moved) return { message: u }
    throw e
  }
}

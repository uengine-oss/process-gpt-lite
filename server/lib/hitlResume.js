// Answering the agent's own question resumes the run that asked (deepagents' request_human_input), the way Process GPT Classic does
// (ChatRoomPage.vue): the person's answer goes to the same /chat/stream with conversation_id = the conversation that asked,
// metadata.run_state = the run_state the question came with, and metadata.human_response_answer = the person's own words. deepagents
// then resumes the paused run (Command(resume=…)) when its checkpoint still holds that interrupt; when it does not (a restart, another
// replica), it reads the answer as a follow-up of the message (core/agents/input_builder.py). Before this, the answer went as a new plain
// message: deepagents started over and the tool call that asked was left without a result.
//   - The agent message that asked keeps what deepagents needs back (content.ask.run_state, bounded), the conversation it was asked in
//     (content.ask.conv), what the person first asked (content.ask.request) and the questions answered on the way (content.ask.qa) — the
//     plan guard of the resumed turn reads those.
//   - Whether a message is that answer is never read from its words. It is when the question is still the last word of its conversation in
//     this thread and the turn goes to that conversation: the thread's conversation is fixed, the router picked it, or the message was sent
//     from the question's own reply buttons (the page names the card: `answers`).
//   - The plan guard's own question (lib/planGuard.js) has no interrupt waiting — Lite stopped that run — so it is never resumed: it carries
//     no run_state.
//   - A question is answered only by the person whose turn asked it (content.ask.by; a question from before it was kept: the room's owner).
//     In a project several people share (lib/projectMembers.js) another person's message, or a tap on another person's question card, is a
//     message of its own and resumes nothing — the run that asked waits for its own person.
import { q } from './supa.js'

export const ASK_TOOL = 'request_human_input'
const FIELD = 'human_response'
const ANSWER_CHARS = 4000
const REQUEST_CHARS = 1500
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '')

// What deepagents needs back of the run_state its question carried (executor.py _emit_human_asked: pending_field, tool_name,
// last_question, checkpoint_thread_id) — only those fields, each bounded. Without one, the shape Classic sends.
export function runStateOf(raw, { question = '', conv = '' } = {}) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  return {
    tool_name: str(s.tool_name, 60) || ASK_TOOL,
    pending_field: str(s.pending_field, 60) || FIELD,
    last_question: str(s.last_question, 1000) || str(String(question ?? ''), 1000),
    checkpoint_thread_id: str(s.checkpoint_thread_id, 200) || str(String(conv ?? ''), 200),
  }
}

// What the agent message that asked keeps beside its question (content.ask): parts — lib/turnPlan.js humanInputParts of done.content;
// conv — the conversation the turn went to; request — what the person first asked (never the questions after it); qa — the questions
// of this same work answered before this one ([{q, a}], the newest QA_KEEP). Nothing without a conversation.
const QA_KEEP = 3
const qaOf = (list) => (Array.isArray(list) ? list : []).map((x) => ({ q: str(x?.q, 300), a: str(x?.a, 300) })).filter((x) => x.q && x.a).slice(-QA_KEEP)
// by — whose turn asked (the only person whose answer resumes it)
export function askResume(parts, { conv = null, request = '', qa = [], by = null } = {}) {
  if (!parts?.question) return {}
  const c = str(String(conv ?? ''), 200) || str(parts.run_state?.checkpoint_thread_id, 200)
  if (!c) return {}
  const r = str(String(request ?? ''), REQUEST_CHARS)
  const pairs = qaOf(qa)
  const who = by ? String(by) : ''
  return { run_state: runStateOf(parts.run_state, { question: parts.question, conv: c }), conv: c, ...(r ? { request: r } : {}), ...(pairs.length ? { qa: pairs } : {}),
    ...(who ? { by: who } : {}) }
}
// the questions answered on the way, with this one and its answer: what the next question of the same work keeps (askResume qa)
export const qaAfter = (ask, answer) => qaOf([...(ask?.qa || []), { q: ask?.question, a: String(answer ?? '') }])

// The metadata a resumed turn adds: {run_state, human_response_answer}. The answer is the person's own words — never the hints Lite adds
// after them. null when there is nothing to answer with.
export function resumeMeta(ask, answer) {
  const a = String(answer ?? '').trim().slice(0, ANSWER_CHARS)
  if (!a || !ask?.run_state || !ask.conv) return null
  return { run_state: { ...ask.run_state }, human_response_answer: a }
}

// An agent message whose question still has a run waiting on it: the agent's own question (run_state kept), the answer of a turn that
// ended asking — not the plan guard's question, not a stopped turn's message, not a question already answered by a resumed turn
export function resumable(row) {
  const c = row?.content || {}
  return row?.role === 'agent' && !!c.ask?.run_state && typeof c.ask.run_state === 'object' && !!c.ask.conv && !c.ask.answered && !c.stopped && !c.guard?.stopped
}

// Whether a turn may take the person's message as an answer at all — by who and what sent it, never by its words: the person's own message
// in this room (not a routine run unattended, not a habit's turn or a habit the person accepted, not words the server put together, not a
// message run again, not a handback), with words of their own and nothing attached and nothing from the page (resuming sends only the
// answer: an attachment, the page's context or the open document would be lost), not a tap on a question card that no longer waits (stale),
// not skill authoring, not a scheduled or background run, not a shared folder's run room, not a narrowed server turn.
export function eligible({ adopted = false, auto = false, habit = false, composed = false, again = false, handback = false, stale = false, page = false, mode = null,
  silent = false, divider = false, background = false, narrow = false, folder = false, files = 0, refs = 0, typed = '' } = {}) {
  return !!adopted && !auto && !habit && !composed && !again && !handback && !stale && !page && mode !== 'skill' && !silent && !divider && !background
    && !narrow && !folder && !files && !refs && !!String(typed ?? '').trim()
}

// how long a question waits to be resumed (PRO_HITL_RESUME_HOURS, default a day): an answer to an older one goes as a new message
export const resumeHours = () => { const h = Number(process.env.PRO_HITL_RESUME_HOURS); return Number.isFinite(h) && h > 0 ? h : 24 }

// what the plan guard of a resumed turn is given as the request (at most REQUEST_CHARS): what the person first asked, then the questions
// and their answers (the person may have chosen another way than the plan — that is not the work going off). The latest question and its
// answer always fit; earlier ones while there is room with at least FIRST_MIN of the request left; the request is cut to what remains.
const FIRST_MIN = 300
const qaLine = (p) => `(The assistant asked: "${p.q}" — the person answered: "${p.a}")`
export function resumedRequest(ask, answer) {
  const lines = qaAfter(ask, answer).map(qaLine)
  const kept = lines.length ? [lines.pop()] : []
  let room = REQUEST_CHARS - (kept[0] ? kept[0].length + 2 : 0)
  while (lines.length && room - lines[lines.length - 1].length - 2 >= FIRST_MIN) { room -= lines[lines.length - 1].length + 2; kept.unshift(lines.pop()) }
  return [str(ask?.request, Math.max(0, room)), ...kept].filter(Boolean).join('\n\n')
}

const ofRow = (row) => ({
  id: row.id, conv: row.content.ask.conv, run_state: row.content.ask.run_state, question: String(row.content.ask.question || ''),
  request: String(row.content.ask.request || ''), qa: qaOf(row.content.ask.qa), plan: row.content.plan || null, work: Array.isArray(row.content.work) ? row.content.work : [],
  title: String(row.content.context?.title || ''), at: row.created_at,
  // (the question of a run a higher model does: its answer goes on there, with the same tools held back — lib/raise)
  raise: row.content.ask.raise || null,
})

// how far back a thread is read for a waiting question (its newest messages — as lib/routeContexts.js turnFacts reads them)
const RECENT = 400
const recent = `(select * from pro_messages where thread_id=$1 order by created_at desc limit ${RECENT}) m`

// The question conversation `conv` of this thread still waits on, for the person's message `except` (the one being answered now): the
// thread's last agent word on that conversation, when it is such a question, asked before that message was written (a message written
// while the turn that asked was still running is not its answer), within resumeHours, and the person has said nothing there since — and
// `by`, the person whose message it is, is the one whose turn asked it (askedBy)
// → {id, conv, run_state, question, request, plan, work, title, at} or null
export async function pendingAsk({ threadId, conv, except = null, by = null, hours = resumeHours() }) {
  if (!threadId || !conv || !except || !by) return null
  const c = String(conv)
  const [row] = await q(`select id::text as id, role, kind, content, created_at,
                                created_at < (select created_at from pro_messages where id::text = $3 and thread_id = $1) as before_said,
                                created_at > now() - $4::float8 * interval '1 hour' as within
                           from ${recent}
                          where role='agent' and kind in ('text','doc')
                            and $2 in (content->>'conv', content->'ask'->>'conv', content->'context'->>'conversationId')
                          order by created_at desc limit 1`, [threadId, c, String(except), hours])
  if (!row || !resumable(row) || String(row.content.ask.conv) !== c || row.before_said !== true || row.within !== true) return null
  if (String(await askedBy(threadId, row)) !== String(by)) return null
  // (said since: by the one it waits for — a line of anyone else's in that conversation, a member's routed there, leaves it waiting for them;
  // a line with no writer on it is the room's owner's, as in askedBy)
  const [said] = await q(`select 1 from pro_messages where thread_id=$1 and role='user' and created_at > $2 and id::text <> $3
                           and $4 in (content->>'conv', content->'context'->>'conversationId')
                           and coalesce(content->'by'->>'id', (select user_id::text from pro_threads where id=$1)) = $5 limit 1`, [threadId, row.created_at, String(except), c, String(by)])
  return said ? null : ofRow(row)
}

// whose turn asked this question: content.ask.by; a question kept before that was written down is the room's owner's (rooms were one
// person's then) → the user id, or null when the room cannot be read
async function askedBy(threadId, row) {
  const by = row?.content?.ask?.by
  if (by) return String(by)
  const [t] = await q('select user_id::text as id from pro_threads where id=$1', [threadId])
  return t?.id || null
}

// The question the person answered from its own reply buttons (cardId — the page's `answers`): the same rule as pendingAsk for that card
export async function askCard({ threadId, cardId, except = null, by = null }) {
  if (!threadId || !by || !/^[0-9a-f-]{36}$/i.test(String(cardId || ''))) return null
  const [row] = await q(`select id::text as id, role, content from pro_messages where id=$1 and thread_id=$2`, [cardId, threadId]).catch(() => [])
  if (!row || !resumable(row)) return null
  const p = await pendingAsk({ threadId, conv: row.content.ask.conv, except, by })
  return p?.id === row.id ? p : null
}

// Whether any question still waits in this thread for the message `except` (a routed message is then routed before it goes, so its turn
// knows whether it goes to the conversation that asked): the newest few questions, one per conversation, by pendingAsk's rule
// (by: the person whose message it is — only a question their own turn asked waits for them)
export async function anyWaiting(threadId, { except = null, by = null } = {}) {
  if (!threadId || !except || !by) return false
  const rows = await q(`select content->'ask'->>'conv' as conv from ${recent}
                         where role='agent' and kind in ('text','doc') and content->'ask' ? 'run_state' and not (content->'ask' ? 'answered')
                           and created_at > now() - $2::float8 * interval '1 hour'
                         order by created_at desc limit 5`, [threadId, resumeHours()])
  for (const conv of [...new Set(rows.map((r) => r.conv).filter(Boolean))]) if (await pendingAsk({ threadId, conv, except, by })) return true
  return false
}

// The question's run went on with the person's answer: the card says it was answered (its reply buttons go — components/Message.vue) and
// is not resumed again. → the updated row, or null
export async function markAnswered(cardId, saidId) {
  const [m] = await q(`update pro_messages set content = jsonb_set(content, '{ask,answered}', to_jsonb($2::text)) where id=$1 and content ? 'ask' returning *`,
    [cardId, String(saidId || 'yes')]).catch(() => [])
  return m || null
}

// Whether something came into a conversation of its own (a scheduled task's, the briefs', a mail's — lib/ownConversations.js: Lite's own
// cards filed aside there) after the question was asked: the run that asked has not seen it, and a resumed run would not get it
export async function asideSince({ threadId, conv, askId }) {
  if (!threadId || !conv || !askId) return false
  const [r] = await q(`select 1 from pro_messages where thread_id=$1 and role <> 'user' and id::text <> $3
                         and content->'context'->>'action' = 'aside' and content->'context'->>'conversationId' = $2
                         and created_at > (select created_at from pro_messages where id::text = $3) limit 1`, [threadId, String(conv), String(askId)])
  return !!r
}

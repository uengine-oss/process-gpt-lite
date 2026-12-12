// Whether the router's own short answer may be the turn (change router-work-to-agent, after router-short-answers #280).
// 2026-12-12 the real-model check of #280: of 32 messages that ask for work, the router answered 2 itself — both 「요약해 줘」 with a meeting
// memo shown above it, the summary written in 0.8 s. User decision: 「일은 에이전트로」 — work, however short, goes to the agent (its plan, its
// deliverables, its record); the router answers only greetings, thanks, small talk, general knowledge and facts already shown here.
// Two readings must agree, both the model's (never words matched here):
//   1. the router's own: its reply tool names the kind of message first (REPLY_KINDS — or `work`, which is no reply)
//   2. a second one beside the router (readTalk): the judge (lib/judge.js — the judge server, else the fast model) only says which of two the
//      message is, with no way to answer it — the router's pull to be helpful with the text in front of it does not reach this reading
// Unsure or unread is the agent's (TALK_BAR; no reading at all — the judge failed — is the agent's too).
import { config } from '../config.js'
import { judge as askJudge } from './judge.js'
import { L } from './lang.js'

// the reply tool's kinds that are only conversation; anything else (work, or a kind the model made up) is no reply
export const REPLY_KINDS = ['greeting', 'thanks', 'small_talk', 'general_knowledge', 'fact_in_chat']
// how sure the second reading must be that the message is only conversation (PRO_ROUTER_TALK_BAR — server/config.js)
export const TALK_BAR = config.llm.routerTalkBar
// the whole second reading's wait — the judge server and then the fast model together, one deadline (PRO_ROUTER_TALK_MS): it runs beside
// the router (whose limit is 6 s too), so it seldom adds to the turn
export const TALK_MS = config.llm.routerTalkMs

export const TALK_QUESTION = () => L('이 메시지는 비서에게 하는 대화일 뿐인가, 아니면 무엇을 해 달라는 말인가?', 'Is this message only conversation with the assistant, or does it ask for something to be done?')
export const TALK_OPTIONS = () => [
  { key: 'talk', label: L('대화일 뿐이다 — 인사 · 감사 · 잡담, 상식으로 답하는 질문, 이 대화에 이미 보이는 사실을 묻는 질문. 무엇을 해 달라거나 만들어 달라는 말이 아니다',
    'Only conversation — a greeting, thanks or small talk, a question common knowledge answers, or a question about a fact already shown in this conversation. It asks for nothing to be done or made') },
  { key: 'work', label: L('일을 시키는 말이다 — 무엇을 해 달라 · 만들어 달라 · 바꿔 달라 · 보내 달라 · 찾아 달라는 말(요약 · 번역 · 정리 · 표로 만들기 · 다듬기 · 저장 등). 말이 짧거나, 이 대화에 보이는 글을 두고 하는 말이어도 일이다',
    'It asks for work — for something to be done, made, changed, sent or looked up (summarising, translating, tidying, putting into a table, rewriting, saving …), even in a few words and even about text already shown in this conversation') },
]

// what the second reading is shown: the last few lines of the conversation (oldest first) and the message now
export function talkState({ text, recent = [] }) {
  const lines = (recent || []).slice(-4).map((m) => `${m.role === 'user' ? L('사람', 'Person') : L('비서', 'Assistant')}: ${String(m.content ?? m.text ?? '').replace(/\s+/g, ' ').slice(0, 300)}`)
  return [lines.length ? `${L('이 대화의 앞 내용(오래된 것부터)', 'Earlier in this conversation (oldest first)')}:\n${lines.join('\n')}\n` : '',
    `${L('이번 메시지', 'The message now')}: ${String(text || '').replace(/\s+/g, ' ').slice(0, 600)}`].filter(Boolean).join('\n')
}

// → {talk, p, via, ms} — talk: the message is only conversation, as sure as TALK_BAR; {talk: false, failed: true} when nothing could be read
// (one deadline for the whole reading: judge() gives the judge server and then the fast model a wait each — past it, unread)
export async function readTalk({ text, recent = [], ask = askJudge, timeoutMs = TALK_MS } = {}) {
  const t0 = Date.now()
  let timer = null
  try {
    const late = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error(`no reading in ${timeoutMs} ms`), { name: 'TimeoutError' })), timeoutMs); timer.unref?.() })
    const r = await Promise.race([ask({ state: talkState({ text, recent }), question: TALK_QUESTION(), options: TALK_OPTIONS(), timeoutMs }), late])
    const p = Number(r?.probabilities?.talk)
    if (!Number.isFinite(p)) return { talk: false, failed: true, ms: Date.now() - t0 }
    return { talk: p >= TALK_BAR, p, via: r.via || 'server', ms: Date.now() - t0 }
  } catch (e) {
    return { talk: false, failed: true, error: String(e?.message || e).slice(0, 120), ms: Date.now() - t0 }
  } finally {
    clearTimeout(timer)
  }
}

// The router called reply: is its answer the turn? args: the tool's arguments; read: readTalk's (null — not asked)
// → {ok: true} or {ok: false, why: 'empty' | 'kind' | 'judge' | 'no-judge'}
export function replyVerdict({ args = {}, read = null } = {}) {
  if (!String(args.answer || '').trim()) return { ok: false, why: 'empty' }
  if (!REPLY_KINDS.includes(args.kind)) return { ok: false, why: 'kind' }
  if (!read || read.failed) return { ok: false, why: 'no-judge' }
  if (!read.talk) return { ok: false, why: 'judge' }
  return { ok: true }
}

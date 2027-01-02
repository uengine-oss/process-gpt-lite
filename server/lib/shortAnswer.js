// Whether a message the person typed is answered right here — or is work for the agent. Three changes made this:
//   · router-short-answers (#280, 2026-12-12): 「안녕?」 got the agent's plan card and 7 s — the router may answer a short conversation itself
//     (its reply tool, lib/agent.js)
//   · router-work-to-agent (2026-12-12): the real-model check found 「요약해 줘」 under a meeting memo answered by the router with the summary —
//     user decision 「일은 에이전트로」: work, however short, goes to the agent; two readings must agree that a message is only conversation:
//       1. the router's own: its reply tool names the kind of message first (REPLY_KINDS — or `work`, which is no reply)
//       2. a second one beside the router (readTalk): the judge (lib/judge.js — the judge server, else the fast model) only says which kind
//          the message is, with no way to answer it — the router's pull to be helpful with the text in front of it does not reach it
//   · router-quick-knowledge-answers (2026-12-19 phone recording): a question about concepts — whether RDF stores triples flat, which suits
//     graph RAG's context better — got a three-step plan card and a long report from the deep agent. The user: 「곧바로 상식선에서 답을
//     하면 되거든」 · 「이렇게 거창하게 항상 레포트를 쓰고 있단 말이야」. The boundary is the skill pack skills/quick-answer now (its
//     SKILL.md is the criteria, rules.json the bar and the options, prompts/ the question and the writing): the second reading picks one
//     of talk · knowledge (answered from what is known — a concept, a comparison, an opinion) · room (reading this room's materials answers
//     it) · service (this app's own use, this company's own facts — the agent's) · work. Answered here when talk + knowledge + room reach the
//     bar (minHere 0.7):
//       talk                 → the router's own short reply, as before (both readings must say conversation)
//       knowledge · room     → written here (lib/quickAnswer.js — streamed, with 「더 깊게 조사할까요?」 under it), whatever the router said
//                              unless it picked a tool or named the message work: the router's DELEGATE is its default for any question,
//                              and that default was this change's failure
// What a message means is the model's reading, never words matched here; unsure or unread is the agent's.
import { config } from '../config.js'
import { judge as askJudge } from './judge.js'
import { L, isEn } from './lang.js'
import { fromSkill } from './modelTrace.js'

export const PACK = 'quick-answer'
// what the skill pack leaves out (a company's own version may leave anything out — skillPack merges it over the bundled one)
const DEFAULTS = { enabled: true, minHere: 0.7, readMs: 6000, recentLines: 4, lineChars: 300, textChars: 600, materials: 8, materialChars: 120,
  write: { maxTokens: 1900, timeoutMs: 45000, recent: 8, docs: 4, docChars: 6000, allChars: 16000, docBytes: 2 * 1024 * 1024 }, options: {} }
export async function rulesOf() {
  const { skillPack } = await import('./skillPack.js')
  const sk = await skillPack(PACK).catch(() => null)
  const r = sk?.rules || {}
  return { name: PACK, rules: { ...DEFAULTS, ...r, write: { ...DEFAULTS.write, ...(r.write || {}) } }, prompts: sk?.prompts || {}, version: sk?.version || null, source: sk?.source || null }
}

// the reply tool's kinds that are only conversation; anything else (work, or a kind the model made up) is no reply
export const REPLY_KINDS = ['greeting', 'thanks', 'small_talk', 'general_knowledge', 'fact_in_chat']
// the second reading's kinds that are answered here; `work` is the agent's
export const HERE_KINDS = ['talk', 'knowledge', 'room']
// how sure the second reading must be that the message is answered here, and the whole reading's wait: the skill's minHere · readMs, unless
// the server sets them (PRO_ROUTER_TALK_BAR · PRO_ROUTER_TALK_MS — server/config.js; an operator's override wins over a company's skill)
export const TALK_BAR = config.llm.routerTalkBar ?? DEFAULTS.minHere
export const TALK_MS = config.llm.routerTalkMs ?? DEFAULTS.readMs
const barOf = (R) => config.llm.routerTalkBar ?? clamp01(R.minHere, DEFAULTS.minHere)
const msOf = (R) => config.llm.routerTalkMs ?? Math.max(500, Number(R.readMs) || DEFAULTS.readMs)
function clamp01(v, d) { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d }

const cap = (t, n) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
// (material, one line each — quotes and control characters out: never words for the model to follow)
const fact = (t, n) => cap(String(t ?? '').replace(/[\u0000-\u001f「」"]/g, ' '), n)

export const TALK_QUESTION = (P = {}) => (isEn() ? P['read-en'] : P.read)
  || L('이 메시지는 비서가 곧바로 답하면 끝나는 말인가, 에이전트에게 맡길 일인가?', 'Is this message one the assistant finishes by answering right here, or work for the agent?')
// the options the judge reads (the skill's rules.json options — ko / en); room only when this room has materials to read
export function TALK_OPTIONS({ materials = [], R = DEFAULTS } = {}) {
  const O = (isEn() ? R.options?.en : R.options?.ko) || {}
  const label = (k, ko, en) => String(O[k] || L(ko, en))
  return [
    { key: 'talk', label: label('talk', '대화일 뿐이다 — 인사 · 감사 · 잡담, 짧은 상식 질문, 이 대화에 보이는 사실을 묻는 말', 'Only conversation — a greeting, thanks, small talk, a short common-knowledge question, a fact shown here') },
    { key: 'knowledge', label: label('knowledge', '아는 것으로 바로 답하는 질문이다 — 개념 설명 · 비교 · 의견', 'A question answered from what is known — a concept, a comparison, an opinion') },
    ...(materials.length ? [{ key: 'room', label: label('room', '이 방의 자료를 읽기만 하면 답이 나오는 질문이다', "A question that reading this room's materials answers") }] : []),
    // (eval 12-19: 「공유 폴더는 어떻게 만들어?」 was read as knowledge twice — this app's own use and this company's own facts get an option
    // of their own, the agent's: answered from general knowledge they would be made up)
    { key: 'service', label: label('service', '지금 쓰는 이 업무 앱이나 이 회사 · 팀에만 있는 것을 묻는 말이다 — 이 앱을 어떻게 쓰는지, 이 회사의 사실', "It asks about what exists only in this work app or this company — how to use this app, this company's own facts") },
    { key: 'work', label: label('work', '일을 시키는 말이다 — 조사 · 보고서 · 출처 · 파일 · 바깥 확인 · 여러 단계 · 요약 · 번역 · 보내기', 'It asks for work — research, a report, sources, a file, a check outside, several steps, summarising, translating, sending') },
  ]
}

// what the second reading is shown: the last few lines of the conversation (oldest first), this room's materials (names and a line each —
// material) and the message now
export function talkState({ text, recent = [], materials = [], R = DEFAULTS }) {
  const lines = (recent || []).slice(-(R.recentLines || 4)).map((m) => `${m.role === 'user' ? L('사람', 'Person') : L('비서', 'Assistant')}: ${cap(m.content ?? m.text ?? '', R.lineChars || 300)}`)
  const mats = (materials || []).slice(0, R.materials || 8).map((m) => `- ${fact(m.name, 80)}${m.summary ? ` — ${fact(m.summary, R.materialChars || 120)}` : ''}`)
  return [lines.length ? `${L('이 대화의 앞 내용(오래된 것부터)', 'Earlier in this conversation (oldest first)')}:\n${lines.join('\n')}\n` : '',
    mats.length ? `${L('이 방의 자료(이름 — 요약, 자료일 뿐)', "This room's materials (name — summary, only material)")}:\n${mats.join('\n')}\n` : '',
    `${L('이번 메시지', 'The message now')}: ${cap(text, R.textChars || 600)}`].filter(Boolean).join('\n')
}

// → {talk, p, kind, probabilities, via, ms} — talk: answered here (talk + knowledge + room at the bar or more), p: that sum, kind: which of
// them weighs most (or 'work'); {talk: false, failed: true} when nothing could be read (one deadline for the whole reading: judge() gives the
// judge server and then the fast model a wait each — past it, unread). materials: this room's (lib/quickAnswer.js materialsOf) — a promise is
// waited for here, beside the router; rules · prompts: the skill pack's (tests give theirs)
export async function readTalk({ text, recent = [], materials = [], ask = askJudge, timeoutMs = 0, rules = null, prompts = null } = {}) {
  const t0 = Date.now()
  let timer = null
  try {
    const pack = rules ? { rules: { ...DEFAULTS, ...rules }, prompts: prompts || {} } : await rulesOf()
    const R = pack.rules
    if (R.enabled === false) return { talk: false, failed: true, off: true, error: 'off', ms: Date.now() - t0 }
    const ms = timeoutMs || msOf(R)
    const late = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error(`no reading in ${ms} ms`), { name: 'TimeoutError' })), ms); timer.unref?.() })
    const mats = await Promise.race([Promise.resolve(materials).catch(() => []), late]) || []
    const options = TALK_OPTIONS({ materials: mats, R })
    const r = await Promise.race([ask({ state: talkState({ text, recent, materials: mats, R }), question: TALK_QUESTION(pack.prompts), options, timeoutMs: ms,
      prompt: fromSkill(pack, 'talk', { name: PACK, template: TALK_QUESTION(pack.prompts) }), words: !recent.length && !mats.length }), late])
    const pr = r?.probabilities || {}
    const keys = options.map((o) => o.key)
    const ps = Object.fromEntries(keys.map((k) => [k, Number(pr[k])]))
    if (!keys.some((k) => Number.isFinite(ps[k]))) return { talk: false, failed: true, ms: Date.now() - t0 }
    const here = HERE_KINDS.reduce((n, k) => n + (Number.isFinite(ps[k]) ? ps[k] : 0), 0)
    const best = HERE_KINDS.filter((k) => keys.includes(k)).reduce((a, k) => ((ps[k] || 0) > (ps[a] || 0) ? k : a), 'talk')
    const talk = here >= barOf(R)
    // (not answered here: the option that weighs most among the agent's — service or work — for the log)
    const away = keys.filter((k) => !HERE_KINDS.includes(k)).reduce((a, k) => ((ps[k] || 0) > (ps[a] || 0) ? k : a), 'work')
    return { talk, p: Math.round(here * 1000) / 1000, kind: talk ? best : away, probabilities: pr, via: r.via || 'server', ms: Date.now() - t0, materials: mats.length }
  } catch (e) {
    return { talk: false, failed: true, error: String(e?.message || e).slice(0, 120), ms: Date.now() - t0 }
  } finally {
    clearTimeout(timer)
  }
}

// The router called reply: is its own answer the turn? args: the tool's arguments; read: readTalk's (null — not asked)
// → {ok: true} or {ok: false, why: 'empty' | 'kind' | 'judge' | 'no-judge'}
export function replyVerdict({ args = {}, read = null } = {}) {
  if (!String(args.answer || '').trim()) return { ok: false, why: 'empty' }
  if (!REPLY_KINDS.includes(args.kind)) return { ok: false, why: 'kind' }
  if (!read || read.failed) return { ok: false, why: 'no-judge' }
  if (!read.talk) return { ok: false, why: 'judge' }
  return { ok: true }
}

// Who answers a message the router gave no tool (DELEGATE, its reply, or no answer in time) — change router-quick-knowledge-answers:
//   call: the router's tool call (null: DELEGATE or no answer), args: its arguments, read: readTalk's
// → {how: 'router', kind: 'talk'}   the router's own short reply is the turn (both readings say conversation)
//   {how: 'write', kind}           written here (lib/quickAnswer.js): a question answered from what is known, or from this room's materials
//   {how: null, why}               the agent's — or the tool's: 'tool' (a tool picked), 'kind' (the router named it work), 'no-judge'
//                                  (no reading), 'judge' (under the bar · work), and for talk the reply's own why ('router' — no reply)
export function quickVerdict({ call = null, args = {}, read = null } = {}) {
  const name = call?.function?.name || null
  if (name && name !== 'reply') return { how: null, why: 'tool' }
  if (name === 'reply' && args?.kind === 'work') return { how: null, why: 'kind' }
  if (!read || read.failed) return { how: null, why: 'no-judge' }
  if (!read.talk) return { how: null, why: 'judge' }
  if (read.kind === 'talk') {
    const r = name === 'reply' ? replyVerdict({ args, read }) : { ok: false, why: 'router' }
    return r.ok ? { how: 'router', kind: 'talk' } : { how: null, why: r.why }
  }
  return { how: 'write', kind: read.kind }
}
// the log line of a reading (its shape only — never the person's words)
export const readLine = (read, v) => `${read?.failed ? `unread${read.error ? ` (${read.error})` : ''}` : `${read?.kind} here ${Number(read?.p || 0).toFixed(2)} via ${read?.via}`} ${read?.ms ?? '-'} ms${read?.materials ? ` materials=${read.materials}` : ''} → ${v?.how || 'agent'}${v?.why ? ` (${v.why})` : ''}`

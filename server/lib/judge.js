// A typed choice among a few options — the meeting assistant (meetings/intent.js), the team assist
// (team/assist.js) and an action item's kind of work (meetings/minutes.js) ask it.
//   1. the judge server (context-router's POST /judge: a small model's softmax over the option letters)
//      when one is configured and answers
//   2. otherwise the LLM (the fast model) picks one and says how sure it is
// Production behind the ProcessGPT gateway has no judge server (it needs a GPU), and the old default
// (127.0.0.1:8896) failed every call there: a meeting heard "자료 좀 찾아줄래?" and did nothing, and team
// rooms never got a suggestion (2026-11-18). PRO_JUDGE_URL='' turns the server off; PRO_JUDGE_LLM=0 the LLM.
// The answer has the server's shape: {probabilities: {key: p}, model, ms, via}.
// say: a judgment that also needs one short line for a person (what the model saw — the local CLI's startup wait,
// lib/localAgents/startWait.js) asks for it in its own call: the judge server only scores options, so the LLM answers it,
// with the line as `say`.
import { config } from '../config.js'
import { chatJson } from './llm.js'

export const JUDGE_URL = process.env.PRO_JUDGE_URL ?? 'http://127.0.0.1:8896/judge'
const SERVER_MS = Number(process.env.PRO_ASSIST_JUDGE_TIMEOUT_MS || 5000)
const LLM_ON = process.env.PRO_JUDGE_LLM !== '0'
const LLM_MS = Number(process.env.PRO_JUDGE_LLM_TIMEOUT_MS || 12000)
// (the same wait for the other short readings on the fast model — lib/agentBrowser.js namedSites)
export const LLM_WAIT_MS = () => LLM_MS
// the LLM's token budget: a model that reasons before it answers (frentis) ran out of 1,024 on about 1 in 15 room readings and gave no
// answer at all (2026-11-27, the project plan's live check) — the reading then fell through as "something else"
const LLM_TOKENS = Number(process.env.PRO_JUDGE_LLM_MAX_TOKENS || 2048)
// a server that refused or timed out is not asked again for a minute (each call would wait for it)
let downUntil = 0

export const judgeAvailable = () => !!JUDGE_URL || (LLM_ON && !!config.llm?.apiKey)
// the LLM can stand in when the judge server is missing (tests skip the judged steps without either)
export const judgeLlm = () => LLM_ON && !!config.llm?.apiKey

async function viaServer({ state, question, options, timeoutMs = SERVER_MS }) {
  const r = await fetch(JUDGE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ state, question, options }) })
  if (!r.ok) throw new Error(`judge ${r.status}`)
  return { ...(await r.json()), via: 'server' }
}

// the LLM's pick as probabilities: the chosen key gets its confidence and nothing else gets any — what is left of an unsure pick is not
// shared out, so options added up (an answer made of several options) or a key that only got leftovers never wins by it; a key that is
// not an option is no pick at all (all 0). (2026-11-25 review: spread leftovers summed past a bar, and an unknown key made option 0 win.)
export function spread(options, key, confidence) {
  const keys = options.map((o) => o.key)
  const c = keys.includes(key) ? Math.max(0, Math.min(1, Number(confidence) || 0)) : 0
  return Object.fromEntries(keys.map((k) => [k, k === key ? c : 0]))
}

async function viaLlm({ state, question, options, say = '', timeoutMs = LLM_MS, model = '' }) {
  const list = options.map((o) => `- ${o.key}: ${o.label}`).join('\n')
  const system = 'You classify one remark for an assistant. Read the situation, then pick exactly one option key. '
    + (say ? 'Answer JSON only: {"key": "<one option key>", "confidence": <0..1, how sure you are>, "say": "<the line asked for>"}. '
      : 'Answer JSON only: {"key": "<one option key>", "confidence": <0..1, how sure you are>}. ')
    + 'Be strict: pick an option only when the remark clearly is that; when unsure, give a low confidence.'
  const j = await chatJson(system, `${state}\n\nQuestion: ${question}\nOptions:\n${list}${say ? `\n\nsay: ${say}` : ''}`,
    { model: model || config.llm.fastModel, temperature: 0, timeoutMs, maxTokens: LLM_TOKENS, effort: 'low' })
  return { probabilities: spread(options, String(j.key || ''), j.confidence), model: model || config.llm.fastModel, via: 'llm',
    ...(say ? { say: String(j.say || '').replace(/\s+/g, ' ').trim().slice(0, 240) || null } : {}) }
}

// timeoutMs: a shorter wait for a judgment asked on every message (lib/browserQueue.js) — for the server and the LLM each
// say: what the line the LLM also writes should say (above) — the judge server is then not asked
// model: the LLM to ask, another than the fast one (the second try of a judgment that did not come — lib/browser.js effectGate): the judge
// server is then not asked either (it is one model; the first try already had its turn)
export async function judge({ state, question, options, timeoutMs = 0, say = '', model = '' }) {
  const t0 = Date.now()
  if (JUDGE_URL && !say && !model && Date.now() > downUntil) {
    try { return { ...(await viaServer({ state, question, options, ...(timeoutMs ? { timeoutMs } : {}) })), ms: Date.now() - t0 } } catch (e) {
      downUntil = Date.now() + 60_000
      if (!LLM_ON) throw e
    }
  }
  if (!LLM_ON) throw new Error('no judge')
  return { ...(await viaLlm({ state, question, options, say, ...(timeoutMs ? { timeoutMs } : {}), ...(model ? { model } : {}) })), ms: Date.now() - t0 }
}

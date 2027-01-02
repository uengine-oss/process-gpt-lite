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
import { named, step } from './modelTrace.js'

export const JUDGE_URL = process.env.PRO_JUDGE_URL ?? 'http://127.0.0.1:8896/judge'
const SERVER_MS = Number(process.env.PRO_ASSIST_JUDGE_TIMEOUT_MS || 5000)
const LLM_ON = process.env.PRO_JUDGE_LLM !== '0'
const LLM_MS = Number(process.env.PRO_JUDGE_LLM_TIMEOUT_MS || 12000)
// (the same wait for the other short readings on the fast model — lib/agentBrowser.js namedSites)
export const LLM_WAIT_MS = () => LLM_MS
// the LLM's token budget: a model that reasons before it answers (frentis) ran out of 1,024 on about 1 in 15 room readings and gave no
// answer at all (2026-11-27, the project plan's live check) — the reading then fell through as "something else"
const LLM_TOKENS = Number(process.env.PRO_JUDGE_LLM_MAX_TOKENS || 2048)
// …and on another model than the fast one (a judgment's second try, the check of what the person asked for — lib/browser.js effectGate):
// less than 2,048. Behind the company's model proxy (process-gpt-k8s litellm-proxy.yaml, claude_compat rule 5) Claude 5.5 always thinks,
// reasoning_effort is dropped, and only a call under 2,048 tokens runs at effort low — the front plan (400) and the plan guard (700) ask
// so. At 2,048 the front model (claude-sonnet-5-5) thought at its default effort inside 2,048 tokens and the 15 s wait, and the effect
// judgment's second try did not come either (2026-12-03 production, NotebookLM 「add_2 소스 추가」 · 「link_2 video_youtube 웹사이트」:
// two tries of 15 s each, then an approval card)
const OTHER_TOKENS = Number(process.env.PRO_JUDGE_OTHER_MAX_TOKENS || 1000)
// the token budget of one judgment on the LLM: model — the one asked ('' = the fast model)
// (2026-12-27: the working model standing in for a front model that is not set — judgeModel — thinks as the fast one does: its budget too)
export const tokensFor = (model = '') => (model && model !== config.llm.fastModel && !(model === config.llm.model && !frontApart()) ? OTHER_TOKENS : LLM_TOKENS)
const frontApart = () => !!config.llm.frontModel && config.llm.frontModel !== config.llm.fastModel
// The model a judgment goes to first (2026-12-27, change browser-agent-keeps-goal): the front model when it is another than the fast one,
// else the model that does the work — also when that is the fast model by name. Until then 「one model everywhere」 read as 「no judge of its
// own」: on 2026-12-13 every role was set to one model, and the answer's JSON schema, the weight on every option, the second ask side by
// side, 「is it within what they asked for」, the habits and the remembered approvals all went off at once, with nothing saying so.
export const judgeModel = () => (frontApart() ? config.llm.frontModel : config.llm.model || config.llm.fastModel || '')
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
// all: a judgment that needs a weight on every option, not one pick (the intent question — lib/browser.js readIntent: the covering options
// must reach the bar together while the options that keep the card stay under a limit together; with one pick, every other option weighed 0 and that
// limit never held anything — confirmation review 2026-12-04). The model gives a probability for each option key; each must be there, a
// number, not below 0, and they must add up to more than 0; a key that is not an option makes the whole answer no judgment (an invented
// key's weight would only shift the others — final review 2026-12-04). Weights adding up to more than 1 (percentages, an over-full answer) are divided by their sum; weights adding up
// to less than 1 are kept as they are — what the model left unassigned is not handed to any option, so 「by_words: 0.3, the rest 0」 stays
// 0.3 and does not become a sure 1.0 (final review 2026-12-04). Anything else is no judgment ('not every option' — failKind).
const ALL_SUM_MAX = 1.05
export function allOf(options, j) {
  const keys = options.map((o) => o.key)
  const p = j && typeof j === 'object' && j.probabilities && typeof j.probabilities === 'object' && !Array.isArray(j.probabilities) ? j.probabilities : null
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0
  if (!p || !keys.every((k) => ok(p[k])) || Object.keys(p).some((k) => !keys.includes(k))) throw new Error('the model did not weigh every option')
  const sum = keys.reduce((n, k) => n + p[k], 0)
  if (!(sum > 0)) throw new Error('the model did not weigh every option')
  // (a distribution, or the same in percent: a sum a little over 1 — rounding — or around 100 is divided by it; one far over 1 weighed each
  // option on its own, not as shares of one answer, and dividing it would shrink what keeps the card — 「by_words .5, by_plan .5, look .5,
  // outside .25」 made outside 0.143, under its limit: no judgment — independent review 2026-12-04)
  if (sum > ALL_SUM_MAX && !(sum >= 100 / ALL_SUM_MAX && sum <= 100 * ALL_SUM_MAX)) throw new Error('the model\'s weights do not add up to 1')
  const d = Math.max(sum, 1)
  return Object.fromEntries(keys.map((k) => [k, p[k] / d]))
}

// The answer's JSON schema (response_format json_schema — lib/llm.js chat schema), on a model other than the fast one: behind the company's
// model proxy that is Claude's structured outputs, and the model writes the object itself (2026-12-04 production: asked for json_object,
// claude-sonnet-5-5 wrote its reasoning in prose and put the JSON at the end; asked with a schema, 84 of 84 answers to the same questions were
// the object alone, in 2.1 s at the median). The fast model (frentis — it thinks first, and its thinking is what is slow) is asked as before.
// PRO_JUDGE_SCHEMA=0 asks every model as before. The numbers' range is not in the schema (Anthropic's structured outputs take no minimum or
// maximum): allOf and spread check it, as before.
export const schemaOn = () => process.env.PRO_JUDGE_SCHEMA !== '0'
// (2026-12-27: also the fast model when it is the one model of this server — judgeModel; an endpoint that takes no schema is asked for plain
// JSON by lib/llm.js, once and for all)
export const schemaFor = (model = '') => schemaOn() && !!model && (model !== config.llm.fastModel || model === judgeModel())
export function answerSchema(options, { all = false, say = false } = {}) {
  const keys = options.map((o) => o.key)
  if (all) {
    return { name: 'weigh', schema: { type: 'object', additionalProperties: false, required: ['probabilities'],
      properties: { probabilities: { type: 'object', additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k) => [k, { type: 'number' }])) } } } }
  }
  return { name: 'pick', schema: { type: 'object', additionalProperties: false, required: ['key', 'confidence', ...(say ? ['say'] : [])],
    properties: { key: { type: 'string', enum: keys }, confidence: { type: 'number' }, ...(say ? { say: { type: 'string' } } : {}) } } }
}

async function viaLlm({ state, question, options, say = '', timeoutMs = LLM_MS, model = '', all = false, tokens = 0, prompt, words, retryOf }) {
  const list = options.map((o) => `- ${o.key}: ${o.label}`).join('\n')
  const m = model || config.llm.fastModel
  // (how it was asked — the run journal: 'schema' the answer's JSON schema, 'json' a JSON answer read from the text)
  const form = schemaFor(model) ? 'schema' : 'json'
  const schema = form === 'schema' ? { schema: answerSchema(options, { all, say: !!say }) } : {}
  if (all) {
    const ask = (keys) => 'You weigh one situation for an assistant. Read it, then give every option key a probability that it is the right one. '
      + `Answer JSON only: {"probabilities": {${keys}}} — every option key once, adding up to 1. `
      + 'Be strict: put weight on an option only as far as the situation clearly is that; when unsure, spread it.'
    const system = ask(options.map((o) => `"${o.key}": <0..1>`).join(', '))
    const j = await chatJson(system, `${state}\n\nQuestion: ${question}\nOptions:\n${list}`,
      { model: m, temperature: 0, timeoutMs, maxTokens: tokens || tokensFor(model), effort: 'low', ...schema, prompt: prompt || named('judge/weigh', ask('{{options}}')), words, retryOf })
    return { probabilities: allOf(options, j), model: m, via: 'llm', form }
  }
  const system = 'You classify one remark for an assistant. Read the situation, then pick exactly one option key. '
    + (say ? 'Answer JSON only: {"key": "<one option key>", "confidence": <0..1, how sure you are>, "say": "<the line asked for>"}. '
      : 'Answer JSON only: {"key": "<one option key>", "confidence": <0..1, how sure you are>}. ')
    + 'Be strict: pick an option only when the remark clearly is that; when unsure, give a low confidence.'
  const j = await chatJson(system, `${state}\n\nQuestion: ${question}\nOptions:\n${list}${say ? `\n\nsay: ${say}` : ''}`,
    { model: m, temperature: 0, timeoutMs, maxTokens: tokens || tokensFor(model), effort: 'low', ...schema, prompt: prompt || named('judge/pick', system), words, retryOf })
  return { probabilities: spread(options, String(j.key || ''), j.confidence), model: m, via: 'llm', form,
    ...(say ? { say: String(j.say || '').replace(/\s+/g, ' ').trim().slice(0, 240) || null } : {}) }
}

// timeoutMs: a shorter wait for a judgment asked on every message (lib/browserQueue.js) — for the server and the LLM each
// say: what the line the LLM also writes should say (above) — the judge server is then not asked
// model: the LLM to ask, another than the fast one (the second try of a judgment that did not come — lib/browser.js effectGate): the judge
// server is then not asked either (it is one model; the first try already had its turn)
// all: a weight on every option (allOf above) — the LLM only
// prompt · words: which prompt the question is, for the record of calls (lib/modelTrace.js); none: the judge's own instructions
// tokens: this judgment's own token budget on the LLM (the intent question's — lib/browser.js INTENT_TOKENS); none, tokensFor(model)
export async function judge({ state, question, options, timeoutMs = 0, say = '', model = '', all = false, tokens = 0, prompt, words, retryOf }) {
  const t0 = Date.now()
  if (JUDGE_URL && !say && !model && !all && Date.now() > downUntil) {
    try { return { ...(await viaServer({ state, question, options, ...(timeoutMs ? { timeoutMs } : {}) })), ms: Date.now() - t0 } } catch (e) {
      downUntil = Date.now() + 60_000
      if (!LLM_ON) throw e
    }
  }
  if (!LLM_ON) throw new Error('no judge')
  return { ...(await viaLlm({ state, question, options, say, all, ...(timeoutMs ? { timeoutMs } : {}), ...(model ? { model } : {}), ...(tokens ? { tokens } : {}), prompt, words, retryOf })), ms: Date.now() - t0 }
}

// Two tries of one question, side by side: the second is asked when the first has not answered after hedgeMs, or at once when it failed; the first
// answer to come wins. tries: [first, second] (functions — the same ask twice, or the second in another form); an answer ok() says no to is a try
// that failed. → { value } or { errors: [each failure, in the order they came] } (hedgeMs 0: the second only after the
// first failed; together: all at once). A try is given the failure it follows, if any. The one way this server asks twice (lib/browser.js hedgedRead, firmJudge below).
export function sideBySide(tries, { hedgeMs = 3500, ok = () => true, together = false } = {}) {
  const errors = []
  return new Promise((resolve) => {
    let open = 0, started = 0, over = false, timer = null
    const done = (x) => { if (over) return; over = true; clearTimeout(timer); resolve(x) }
    const failed = (e) => { open--; errors.push(e); if (over) return; if (started < tries.length) { clearTimeout(timer); go() } else if (!open) done({ errors }) }
    const go = () => {
      if (over || started >= tries.length) return
      const f = tries[started++], after = errors.at(-1)
      open++
      Promise.resolve().then(() => f(after)).then((r) => { if (ok(r)) done({ value: r, errors }); else failed(r) }, failed)
    }
    go()
    if (together) while (started < tries.length) go()
    else if (hedgeMs > 0) { timer = setTimeout(go, hedgeMs); timer.unref?.() }
  })
}
// One short judgment that work waits on, asked so that one slow or broken answer is not 「no judgment」 (2026-12-27, change
// browser-agent-keeps-goal: which file a task means was one try of 6 s on the fast model, and its time-out became a card with every file of the
// room): the judge model with a weight on every option, and beside it the same question the plain way with twice the tokens (sideBySide).
// → judge's answer, with tries (why a try gave none); throws the first error when both fail
export async function firmJudge(q, { ask = judge, ms = 15000, hedgeMs = 3500 } = {}) {
  const model = judgeModel()
  const r = await step('judge/firm', () => sideBySide([() => ask({ ...q, timeoutMs: ms, ...(judgeLlm() && model ? { model, all: true } : {}) }), (e) => ask({ ...q, timeoutMs: ms, tokens: 4096, ...(e?.call ? { retryOf: e.call } : {}) })], { hedgeMs }))
  const tries = r.errors.map(failKind)
  if (!r.value) throw Object.assign(r.errors[0], { tries })
  return { ...r.value, tries }
}

// What a try that gave no judgment came to, as a fixed kind (the run journal keeps it; the model service's own words stay in the log):
// timeout · model service <status> · cut off · empty answer · not JSON · not every option · not adding up (allOf) · no option (lib/browser.js
// judgeAction: an answer that put weight on no option) · error (lib/llm.js chatJson's own words for
// an answer it could not use)
export function failKind(e) {
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError' || /took over \d+ ms/.test(String(e?.message || ''))) return 'timeout'
  const t = String(e?.message || e || '')
  const status = /^(?:LLM|judge) (\d{3})\b/.exec(t)
  if (status) return `model service ${status[1]}`
  if (/token limit/.test(t)) return 'cut off'
  if (/empty answer/.test(t)) return 'empty answer'
  if (/not JSON/.test(t)) return 'not JSON'
  if (/did not weigh every option/.test(t)) return 'not every option'
  if (/do not add up to 1/.test(t)) return 'not adding up'
  if (/named no option/.test(t)) return 'no option'
  if (/no judge/.test(t)) return 'no judge'
  return 'error'
}

// Which of the four reasons a card gives for a judgment that did not come, from the fixed kind its last try came to (failKind above, or
// effectGate's two for the agent's own check) → 'late' · 'unread' (an answer came and could not be read) · 'unwritten' (the agent wrote
// none) · 'error' (the model service, and anything else)
const UNREAD_KINDS = ['cut off', 'empty answer', 'not JSON', 'not every option', 'not adding up', 'no option', 'check not in shape']
export const noReadingOf = (kind) => (kind === 'timeout' ? 'late' : kind === 'no check in the answer' ? 'unwritten' : UNREAD_KINDS.includes(kind) ? 'unread' : 'error')

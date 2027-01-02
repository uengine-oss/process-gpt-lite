// OpenAI-compatible chat client (works against OpenAI or the LiteLLM proxy).
import fs from 'node:fs'
import { config } from '../config.js'
import { isEn, ENGLISH_NOTE } from './lang.js'
import * as llmKeys from './llmKeys.js'
import { labels, usageHeaders } from './usage.js'
import { jsonBody, unfenceJson } from './jsonReply.js'
import { begin } from './modelTrace.js'

// A model call that never answers would hold its caller forever (the browser worker runs one job
// at a time), so every non-streaming call gives up after a few minutes.
const CALL_TIMEOUT_MS = 180000

// PRO_LLM_TRACE=<file>: append the text of every model request (images dropped), to check what the
// model was shown. Off unless set.
function trace(messages) {
  if (!config.llmTrace) return
  const text = messages.map((m) => ({ role: m.role, content: Array.isArray(m.content) ? m.content.filter((p) => p.type === 'text') : m.content, tool_calls: m.tool_calls }))
  fs.appendFileSync(config.llmTrace, JSON.stringify({ at: new Date().toISOString(), messages: text }) + '\n')
}

// Reasoning models refuse some chat/completions parameters (temperature other than 1, max_tokens,
// tools while reasoning). What a model refused is learned from its 400 and left out from then on.
const quirks = new Map() // model → { noTemperature, completionTokens, noReasoning, noEffort, noTemplateKwargs, topLogprobs, minTokens, noSchema, noStreamUsage }
function adapt(payload) {
  const q = quirks.get(payload.model) || {}
  const b = { ...payload }
  if (q.noTemperature) delete b.temperature
  // (a model or endpoint that refuses a JSON schema gets the plain JSON request it took before — its answer is read as before)
  if (q.noSchema && b.response_format?.type === 'json_schema') b.response_format = { type: 'json_object' }
  if (q.minTokens && b.max_tokens < q.minTokens) b.max_tokens = q.minTokens
  if (q.completionTokens && b.max_tokens) { b.max_completion_tokens = b.max_tokens; delete b.max_tokens }
  if (q.noReasoning && b.tools) b.reasoning_effort = 'none'
  if (q.noEffort) delete b.reasoning_effort
  if (q.noTemplateKwargs) delete b.chat_template_kwargs
  if (q.noStreamUsage) delete b.stream_options
  if (q.topLogprobs && b.top_logprobs > q.topLogprobs) b.top_logprobs = q.topLogprobs
  return b
}
function learn(model, status, text) {
  if (status !== 400) return false
  const q = { ...(quirks.get(model) || {}) }
  const before = JSON.stringify(q)
  // Claude 5.5 says "`temperature` is deprecated for this model."
  if (/temperature/.test(text) && /unsupported|not support|deprecated/i.test(text)) q.noTemperature = true
  if (/max_tokens/.test(text) && /max_completion_tokens/.test(text)) q.completionTokens = true
  if (/reasoning_effort/.test(text) && /tools/i.test(text)) q.noReasoning = true
  // non-reasoning models (gpt-4.1) reject the argument itself
  if (/Unrecognized request argument supplied: reasoning_effort/.test(text)) q.noEffort = true
  // a model that always reasons (gpt-6-astra) refuses 'none': then its own answer about log-probabilities decides
  if (/reasoning_effort/.test(text) && /does not support 'none'/.test(text)) q.noEffort = true
  // think: false asks a model served by vLLM/SGLang (the company gateway) to skip its thinking; others refuse the argument
  if (/chat_template_kwargs/.test(text)) q.noTemplateKwargs = true
  // some models refuse to stop mid-sentence at one token (gpt-6-luna needs 4): the first token is all that is read anyway
  if (/Could not finish the message because max_tokens/.test(text)) q.minTokens = 8
  // how many candidates a model gives differs (gpt-6-luna 5, gpt-4.1-mini 20): its refusal says
  const top = /top_logprobs/.test(text) && /(?:less than or equal to|at most|between 0 and|maximum(?: of)?)\s*(\d+)/i.exec(text)
  if (top) q.topLogprobs = Number(top[1])
  // an endpoint that does not take a JSON schema (response_format json_schema) refuses it by name
  if (/json_schema/.test(text)) q.noSchema = true
  // an endpoint that does not count a streamed answer's tokens refuses the argument by name
  if (/stream_options|include_usage/.test(text)) q.noStreamUsage = true
  quirks.set(model, q)
  return JSON.stringify(q) !== before
}
// call: the call's record (lib/modelTrace.js) — how many requests it took, and why it failed
async function post(payload, signal, singleAttempt = false, call) {
  const n = { tries: 0 }
  try { const res = await send(payload, signal, singleAttempt, n); res.attempts = n.tries; return res } catch (e) { call.fail(e, { attempts: n.tries }); throw withCall(e, call) }
}
// (the call a failure belongs to, for a caller that asks again: retryOf)
const withCall = (e, call) => { if (call.id && e && typeof e === 'object') Object.defineProperty(e, 'call', { value: call.id, configurable: true }); return e }
async function send(payload, signal, singleAttempt, n) {
  // what the call is for — feature · job · project · company · person tags (lib/usage.js): LiteLLM keeps its tokens and spend under each
  // (change llm-usage-tags), whatever PRO_LLM_KEYS is. The body is left as it was (no user field — the person is a tag)
  const lab = labels()
  for (let tries = 0; ; tries++) {
    const asked = JSON.stringify(adapt(payload))
    if (singleAttempt && quirks.get(payload.model)?.minTokens > payload.max_tokens) throw new Error("token cap")
    // with PRO_LLM_KEYS=litellm: the person's key in their company, the same tags in the body too (lib/llmKeys.js)
    const res = await llmKeys.send((auth) => { n.tries++; return fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      // (a time limit per try: learning what a model refuses takes several tries the first time)
      signal: typeof signal === 'function' ? signal() : signal,
      headers: { Authorization: `Bearer ${auth.key}`, 'Content-Type': 'application/json', ...usageHeaders(lab, auth.tags || lab.tags) },
      body: JSON.stringify({ ...adapt(payload), ...llmKeys.bodyTags(auth) }),
    }) }, { singleAttempt })
    if (res.ok) return res
    const text = await res.text()
    // (or a call running at the same time already learned it: the same refusal, nothing new, and it is worth one more try)
    if (!singleAttempt && tries < 6 && (learn(payload.model, res.status, text) || JSON.stringify(adapt(payload)) !== asked)) continue
    throw Object.assign(new Error(`LLM ${res.status}: ${text.slice(0, 300)}`), { llm: 'refused', http: res.status })
  }
}

// English mode (lib/lang.js): the prompts are written in Korean and many ask for Korean answers, so
// every call made for an English-mode person carries the English note at the end of its system
// prompt, where it wins over it. Some endpoints take one system message only, at the very start: the
// note joins the first one (or becomes it). Korean mode: the messages go exactly as they are.
export function inLanguageMessages(messages) {
  if (!isEn() || !Array.isArray(messages) || !messages.length) return messages
  const first = messages[0]
  const text = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((p) => p.type === 'text').map((p) => p.text).join('\n') : '')
  if (first.role === 'system' && text(first.content).includes('LANGUAGE: English')) return messages
  if (first.role !== 'system') return [{ role: 'system', content: ENGLISH_NOTE }, ...messages]
  const content = typeof first.content === 'string' ? `${first.content}\n\n${ENGLISH_NOTE}`
    : Array.isArray(first.content) ? [...first.content, { type: 'text', text: ENGLISH_NOTE }] : ENGLISH_NOTE
  return [{ ...first, content }, ...messages.slice(1)]
}

// timeoutMs: a shorter limit for a call that has a smaller fallback; maxTokens: caps a runaway answer;
// effort: reasoning_effort for models that reason (dropped for those that don't); think: false — no thinking at all, for
// short judgements that must answer in a fraction of a second (dropped by models that refuse it)
// schema: {name, schema} — the answer must be JSON of this JSON schema (response_format json_schema, strict). Behind the company's model
// proxy it becomes Claude's structured outputs (process-gpt-k8s litellm-proxy.yaml, claude_compat rule 4): the model writes the object
// itself, never prose before it (2026-12-04, the judgments of lib/judge.js — json_object answers came as reasoning in prose with the JSON at
// its end). Read like a JSON answer (json): a model that ignores the schema is still read as before. An endpoint that refuses it is asked
// once more with json_object (learn · adapt — noSchema).
// prompt (modelTrace.js named · fromSkill): which prompt this is, for the record of calls; words: true — what is sent and answered may be kept there
// (read lib/modelTraceBody.js first); retryOf: the call this one asks again (msg.call · error.call)
export async function chat(opts) { return (await ask(opts)).msg }
// read: what the caller makes of the answer — an answer it cannot use is recorded as such, with the call
async function ask({ messages, tools, toolChoice, model, json, schema, temperature = 0.4, signal, timeoutMs = CALL_TIMEOUT_MS, maxTokens, effort, think, singleAttempt = false, prompt, words, retryOf }, read = () => null) {
  messages = inLanguageMessages(messages)
  if (!singleAttempt) trace(messages)
  const call = begin({ model: model || config.llm.model, messages, maxTokens, temperature: singleAttempt ? undefined : temperature, effort, json: json || !!schema?.schema, schema: schema?.schema ? schema.name || 'answer' : undefined, prompt, body: words, retryOf })
  const res = await post({
    model: model || config.llm.model,
    messages, ...(singleAttempt ? {} : { temperature }),
    ...(tools?.length ? { tools, tool_choice: toolChoice || 'auto', parallel_tool_calls: false } : {}),
    ...(schema?.schema ? { response_format: { type: 'json_schema', json_schema: { name: schema.name || 'answer', strict: true, schema: schema.schema } } }
      : json ? { response_format: { type: 'json_object' } } : {}),
    ...(maxTokens ? { max_tokens: maxTokens } : {}),
    ...(effort ? { reasoning_effort: effort } : {}),
    ...(think === false ? { chat_template_kwargs: { enable_thinking: false } } : {}),
  }, signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs), singleAttempt, call)
  let data, msg
  try { data = await res.json(); msg = data.choices[0].message } catch (e) { call.fail(e, { attempts: res.attempts }); throw withCall(e, call) }
  const said = msg.content
  // a JSON answer fenced as ```json … ``` (Claude, with no schema), or ending a reasoning written out in prose (Claude 5.5 behind the
  // company's proxy — lib/jsonReply.js jsonAtEnd), is handed on as the JSON itself
  // (an answer cut off at its token limit is not searched for JSON at its end — what parses there is an inner piece of the cut answer:
  // only its one fence is unwrapped, as before — independent review 2026-12-04)
  if (json || schema?.schema) { const inner = data.choices[0].finish_reason === 'length' ? unfenceJson(msg.content) : jsonBody(msg.content); if (inner !== null) msg.content = inner }
  // why the answer ended ("length" = cut off at max_tokens — a reasoning model counts its thinking in
  // it), for callers that parse it
  Object.defineProperty(msg, 'finish', { value: data.choices[0].finish_reason || null, enumerable: false })
  // what it cost (prompt_tokens · completion_tokens), for a caller that keeps an eye on it (lib/videoRead.js)
  Object.defineProperty(msg, 'usage', { value: data.usage || null, enumerable: false })
  Object.defineProperty(msg, 'call', { value: call.id, enumerable: false })
  let value, bad
  try { value = read(msg) } catch (e) { bad = withCall(e, call) }
  call.end({ finish: msg.finish, usage: data.usage, model: data.model, content: said, toolCalls: msg.tool_calls, attempts: res.attempts, error: bad?.llm })
  if (bad) throw bad
  return { msg, value }
}

// One token, and how likely each candidate was: {model, top: [{token, logprob}]}, top null when the endpoint gives no
// log-probabilities. Nothing is generated, so it is cheap enough to run on every action a policy looks at.
// named · words: chat's prompt · words
export async function firstTokenTop({ prompt, model, timeoutMs = 4000, named, words }) {
  const m = model || config.llm.oddsModel || config.llm.model
  const messages = [{ role: 'user', content: prompt }]
  trace(messages)
  // (reasoning models give log-probabilities only with no reasoning: gpt-6-luna refuses them otherwise)
  const call = begin({ model: m, messages, maxTokens: 1, temperature: 0, oneToken: true, prompt: named, body: words })
  const res = await post({ model: m, messages, temperature: 0, max_tokens: 1, logprobs: true, top_logprobs: 20, reasoning_effort: 'none', chat_template_kwargs: { enable_thinking: false } }, () => AbortSignal.timeout(timeoutMs), false, call)
  let data
  try { data = await res.json() } catch (e) { call.fail(e); throw e }
  call.end({ finish: data.choices?.[0]?.finish_reason, usage: data.usage, model: data.model, content: data.choices?.[0]?.message?.content, attempts: res.attempts })
  const first = data.choices?.[0]?.logprobs?.content?.[0]
  // only the token it picked, with no candidates: that says nothing about the others (55% would read as 100%).
  // One candidate is different: a model that is sure lists only that one (gpt-6-luna).
  return { model: m, top: first?.top_logprobs?.length ? first.top_logprobs : null }
}

// (what went wrong is on the error as llm: 'refused' — the endpoint's own error · 'cut' — its token limit · 'unread' — empty or not JSON;
// out of time: the name TimeoutError)
export async function chatJson(system, user, opts = {}) {
  return (await ask({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], json: true, ...opts }, readJson)).value
}
function readJson(msg) {
  // (finish · usage: why it ended and what it used — the answer's tokens and, when told, those of its thinking — for a caller that keeps why it failed)
  const why = (kind) => ({ llm: kind, finish: msg.finish, usage: { out: msg.usage?.completion_tokens, thinking: msg.usage?.completion_tokens_details?.reasoning_tokens } })
  // a cut-off or empty answer says so, instead of JSON.parse's "Unexpected end of JSON input"
  if (!String(msg.content || '').trim()) throw Object.assign(new Error(msg.finish === 'length' ? 'the model used up its token limit before answering' : 'the model gave an empty answer'), why(msg.finish === 'length' ? 'cut' : 'unread'))
  try { return JSON.parse(msg.content) } catch (e) {
    throw Object.assign(new Error(msg.finish === 'length' ? 'the model\'s answer was cut off at its token limit' : `the model's answer is not JSON (${e.message})`), why(msg.finish === 'length' ? 'cut' : 'unread'))
  }
}

// Streams text deltas; resolves with {content, tool_calls, finish} (finish: why the answer ended — "length" = cut off at maxTokens).
// maxTokens · temperature · effort as chat's (an answer written here — lib/quickAnswer.js — caps its length; under 2,048 tokens the company's
// proxy runs Claude 5.5 at effort low — see lib/judge.js OTHER_TOKENS)
export async function chatStream({ messages, tools, model, onDelta, signal, maxTokens, temperature = 0.5, effort, prompt, words, retryOf }) {
  messages = inLanguageMessages(messages)
  trace(messages)
  const call = begin({ model: model || config.llm.model, messages, maxTokens, temperature, effort, stream: true, prompt, body: words, retryOf })
  const res = await post({
    model: model || config.llm.model, messages, stream: true, stream_options: { include_usage: true }, temperature,
    ...(tools?.length ? { tools, tool_choice: 'auto' } : {}),
    ...(maxTokens ? { max_tokens: maxTokens } : {}),
    ...(effort ? { reasoning_effort: effort } : {}),
  }, signal, false, call)
  try { const r = await readStream(res, onDelta); call.end({ finish: r.finish, usage: r.usage, content: r.content, toolCalls: r.tool_calls, attempts: res.attempts }); return r } catch (e) { call.fail(e, { attempts: res.attempts }); throw withCall(e, call) }
}
async function readStream(res, onDelta) {
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = '', content = '', finish = null, usage = null
  const calls = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') continue
      const chunk = JSON.parse(payload), choice = chunk.choices?.[0]
      if (chunk.usage) usage = chunk.usage // (the last piece, with no choice of its own)
      if (choice?.finish_reason) finish = choice.finish_reason
      const delta = choice?.delta
      if (!delta) continue
      if (delta.content) { content += delta.content; onDelta?.(delta.content) }
      for (const tc of delta.tool_calls || []) {
        const c = (calls[tc.index] ||= { id: '', type: 'function', function: { name: '', arguments: '' } })
        if (tc.id) c.id = tc.id
        if (tc.function?.name) c.function.name += tc.function.name
        if (tc.function?.arguments) c.function.arguments += tc.function.arguments
      }
    }
  }
  return { content, tool_calls: calls.filter(Boolean), finish, usage }
}

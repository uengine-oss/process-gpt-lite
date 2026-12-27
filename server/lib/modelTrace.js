// Every model call this server makes, kept so that a failure can be followed afterwards: which piece of work, which calls in it, one after another
// or side by side, with which prompt, model and limit, and why each ended (change model-call-trace — 2026-12-28, 「목표 정하기」 failed with an answer
// cut off at its limit and nothing in production said which call it was). Format handed out: docs/model-call-trace/format.md. Tables: sql/104.
//
//   · begin(what) → a call under way; .end(result) · .fail(error) keep it. Called by lib/llm.js and the few places that call a model by themselves.
//     Never waits and never throws: a call goes into memory and reaches the database in batches, behind the answer (flush).
//   · Values are kept for everyone (sizes, limits, tokens, times, fixed words) — never what was sent or answered.
//   · What was sent and answered (the body) is kept only where lib/modelTraceBody.js says so, and only its own person reads it.
//   · Secrets are taken out before anything is written (clean).
//   · step(name, fn): the calls fn makes stand under one node. agent(name): work handed to the agent service — its own calls are not seen here.
//   · capture(name, fn): the same record of a test's or an evaluation's calls, as one document, with nothing written to the database.
import { AsyncLocalStorage } from 'node:async_hooks'
import crypto from 'node:crypto'
import { q, qQuick } from './supa.js'
import { config } from '../config.js'
import { usage, currentRun, newRun, newSpanId, withRun } from './usage.js'
import { bodyFor } from './modelTraceBody.js'
import { maskToken } from './runJournal.js'
import { maskUrl } from './urlTokens.js'
import { maskShapes } from './folders/secrets.js'

const num = (k, d) => { const v = process.env[k]; return v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Math.max(0, Number(v)) }
export const LIMITS = () => ({
  on: process.env.PRO_MODEL_TRACE !== 'off',
  days: num('PRO_MODEL_TRACE_DAYS', 14) || 14,
  // calls of one company kept in a day (0: no limit); past it only the ones that failed or were cut off, up to as many again
  perDay: num('PRO_MODEL_TRACE_DAY_MAX', 200_000),
})
export const BODY_DAYS = 7
// (never longer than the values: a run whose values are gone cannot be opened)
const bodyMax = () => Math.min(30, LIMITS().days)
const BODY_CHARS = 60_000 // of one call, sent and answered each: past it the middle goes
const FLUSH_MS = 2000
const BATCH = 100
const MAX_BUFFER = 5000
const BACKOFF_MS = 15_000
const SPANS_SHOWN = 1000

// ---------- what is taken out ----------
// (known keys and tokens by their shape: lib/folders/secrets.js maskShapes, the one list. Here is what a list of shapes cannot know.)
const PATTERNS = [
  // Google's access and refresh tokens, which are not among the shapes
  [/(?:\bya29\.|\b1\/\/0)[\w.-]{12,}/g, '[masked]'],
  // a name that says it is a secret, then its value: password: x · "api_key":"x" · 비밀번호는 x
  [/((?:pass(?:word|wd|code)|pwd|secret|(?:access|refresh|id|auth)[_-]?token|api[_-]?key|client[_-]?secret|authorization|cookie)\\?["']?\s*[:=]\s*\\?["']?)(?!\[(?:masked|가림))[^\s"'\\,;}<]{4,}/gi, '$1[masked]'],
  [/((?:비밀번호|비번|암호|인증번호|인증 코드)\s*(?:는|은|:|=)\s*)(?!\[(?:masked|가림))[^\s"'\\,;}<]{4,}/g, '$1[masked]'],
  // a card number: four groups of four
  [/\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}\b/g, '[masked]'],
]
// a private key cut off before its end line (maskShapes takes a whole one, and of this only its first line)
const CUT_KEY = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----(?![\s\S]*-----END )[\s\S]*$/
const URLS = /\b[a-z][a-z0-9+.-]{1,14}:\/\/[^\s"'<>\\)]+/gi
// this server's own secrets, whatever they look like
const own = () => [config.llm?.apiKey, config.llmKeys?.adminKey, config.llmKeys?.secret, config.serviceKey, config.anonKey, config.db?.password, config.cronSecret, config.agentModelSecret,
  config.terminalKey, config.google?.clientSecret, config.vaultKek].filter((x) => typeof x === 'string' && x.length >= 8)
export function clean(text) {
  let s = String(text ?? '').replace(/\u0000/g, '')
  for (const k of own()) if (s.includes(k)) s = s.split(k).join('[masked]')
  s = maskToken(maskShapes(s.replace(CUT_KEY, '[masked]').replace(URLS, (u) => maskUrl(u))).text)
  for (const [re, to] of PATTERNS) s = s.replace(re, to)
  return s
}

// ---------- the prompt a caller names ----------
export const versionOf = (template) => crypto.createHash('sha256').update(String(template)).digest('hex').slice(0, 12)
// name: <skill>/<prompt> · template: the words before anything is filled in · vars: what was filled in, by name
export const named = (name, template, { source = 'code', vars } = {}) => ({ name, template: String(template ?? ''), source, vars })
// the same for a prompt of a skill pack (lib/skillPack.js): the skill's name, and whether the company changed it
export const fromSkill = (skill, prompt, { vars, template, name } = {}) => named(`${name || skill?.name || 'skill'}/${prompt}`, template ?? skill?.prompts?.[prompt], { vars, source: skill?.source && skill.source !== 'bundled' ? 'company' : 'bundled' })

// ---------- one call ----------
const base64Bytes = (n) => Math.round(n * 0.75)
// a data: address's size, without reading it
const dataOf = (url) => { const m = /^data:([^;,]*)[^,]*,/.exec(String(url || '').slice(0, 200)); return m ? { media_type: m[1] || 'unknown', bytes: base64Bytes(url.length - m[0].length) } : { media_type: 'link', bytes: 0 } }
const partOf = (p) => {
  if (p?.type === 'text') return { type: 'text', content: String(p.text ?? '') }
  if (p?.type === 'image_url') return { type: 'media', ...dataOf(p.image_url?.url) }
  if (p?.type === 'file') return { type: 'media', ...dataOf(p.file?.file_data) }
  if (p?.type === 'input_audio') return { type: 'media', media_type: `audio/${p.input_audio?.format || 'unknown'}`, bytes: base64Bytes(String(p.input_audio?.data || '').length) }
  return { type: 'media', media_type: String(p?.type || 'unknown').slice(0, 40), bytes: 0 }
}
const callParts = (list) => (list || []).map((c) => ({ type: 'tool_call', id: c.id || '', name: c.function?.name || '', arguments: String(c.function?.arguments ?? '') }))
const messagesOf = (messages) => messages.map((m) => ({ role: m.role, parts: m.role === 'tool'
  ? [{ type: 'tool_call_response', id: m.tool_call_id || '', response: typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '') }]
  : [...(typeof m.content === 'string' ? [{ type: 'text', content: m.content }] : Array.isArray(m.content) ? m.content.map(partOf) : []), ...callParts(m.tool_calls)] }))
const TEXTS = ['content', 'arguments', 'response']
const charsOf = (list) => list.reduce((n, m) => n + m.parts.reduce((k, p) => k + TEXTS.reduce((c, t) => c + (p[t]?.length || 0), 0), 0), 0)

// the kind of an error, as a fixed word (error.type)
function errorType(e) {
  if (e?.llm) return e.llm
  if (e?.name === 'TimeoutError') return 'timeout'
  if (e?.name === 'AbortError') return 'aborted'
  if (e?.name === 'QuotaError' || e?.status === 429) return 'refused'
  if (e?.cause?.code || (e?.name === 'TypeError' && e?.cause)) return 'network'
  return 'error'
}
const WORD = /^[a-z][a-z0-9_]{0,39}$/
const word = (x) => (x != null && WORD.test(String(x)) ? String(x) : null)
const int = (n) => (Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined)
const defined = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''))

const sinks = new AsyncLocalStorage() // capture(): where its calls go instead of the database
let recording = false                 // a server or a worker keeps calls (start); a script that only uses the modules does not
const listening = () => !!sinks.getStore() || (recording && LIMITS().on)

// Whose run it is, on which company: the run's number as kept. The same work done for another person, or in another company, is another run — one
// person's run never holds a call made for someone else.
const runKey = (id, tenant, user) => crypto.createHash('sha256').update(`${id}|${tenant}|${user || ''}`).digest('hex').slice(0, 32)
function place(run = currentRun() || newRun()) {
  const u = usage(), tenant = String(config.tenantId || ''), user = u.userId ? String(u.userId) : null
  return { tenant, user, run: runKey(run.id, tenant, user), parent: run.span, feature: word(u.feature) || 'other', job: word(u.job), thread: u.thread || u.project || null, sink: sinks.getStore() }
}

const NOTHING = { id: null, end() {}, fail() {} }
// what: {op, model, maxTokens, temperature, effort, stream, json, schema (its name), messages, input (characters, for what is not messages),
//   prompt (named · fromSkill), body: true — its words may be kept (lib/modelTraceBody.js), retryOf (a call's id), oneToken}
export function begin(what) {
  if (!listening()) return NOTHING
  let where, sent
  try { where = place(); sent = what.messages ? messagesOf(what.messages) : null } catch { return NOTHING }
  const at = Date.now(), id = newSpanId(), p = what.prompt?.name ? what.prompt : null
  let over = false
  const keep = (status, more, output) => {
    if (over) return
    over = true
    try {
      const media = (sent || []).flatMap((m) => m.parts.filter((x) => x.type === 'media').map((x) => ({ type: x.media_type, bytes: x.bytes })))
      push({ ...where, id, kind: 'call', name: p?.name || what.model || what.op || 'chat', status, at, ms: Date.now() - at, mayKeep: what.body === true,
        prompt: p && { name: String(p.name).slice(0, 120), version: versionOf(p.template), source: p.source, template: p.template },
        links: what.retryOf ? [{ span_id: what.retryOf, rel: 'retry_of' }] : null,
        attrs: defined({
          'gen_ai.operation.name': what.op || 'chat', 'gen_ai.request.model': what.model, 'gen_ai.request.max_tokens': int(what.maxTokens), 'gen_ai.request.temperature': what.temperature,
          'gen_ai.request.reasoning.level': what.effort, 'gen_ai.request.stream': what.stream || undefined, 'gen_ai.output.type': sent ? (what.json ? 'json' : 'text') : undefined,
          'pgpt.schema.name': what.schema, 'pgpt.input.chars': sent ? charsOf(sent) : int(what.input), 'pgpt.input.media': media.length ? media.slice(0, 40) : undefined, ...more,
        }),
        body: sent ? { sent, output, vars: p?.vars } : null })
    } catch (e) { console.warn('[model-trace]', String(e?.message || e).slice(0, 120)) }
  }
  return {
    id,
    // r: {finish, usage, model, content, toolCalls, attempts, error: the kind when the answer could not be used (cut · unread)}
    end(r = {}) {
      const u = r.usage || {}, parts = [...(r.content ? [{ type: 'text', content: String(r.content) }] : []), ...callParts(r.toolCalls)]
      // (one token asked for and one given — lib/llm.js firstTokenTop — is not an answer cut off)
      const cut = r.finish === 'length' && !what.oneToken
      keep(cut ? 'cut' : r.error ? 'error' : 'ok', {
        'gen_ai.response.model': r.model && r.model !== what.model ? String(r.model).slice(0, 120) : undefined, 'gen_ai.response.finish_reasons': r.finish ? [String(r.finish).slice(0, 40)] : undefined,
        'gen_ai.usage.input_tokens': int(u.prompt_tokens), 'gen_ai.usage.output_tokens': int(u.completion_tokens),
        'gen_ai.usage.reasoning.output_tokens': int(u.completion_tokens_details?.reasoning_tokens), 'gen_ai.usage.cache_read.input_tokens': int(u.prompt_tokens_details?.cached_tokens) || undefined,
        'pgpt.output.chars': sent ? charsOf([{ parts }]) : undefined, 'pgpt.http.attempts': r.attempts > 1 ? r.attempts : undefined, 'error.type': r.error,
      }, [{ role: 'assistant', parts, finish_reason: r.finish || 'stop' }])
    },
    fail(e, { attempts } = {}) {
      const type = errorType(e)
      keep(type === 'cut' ? 'cut' : 'error', { 'error.type': type, 'pgpt.error.status': int(e?.http || e?.status || Number(/^LLM (\d{3})\b/.exec(String(e?.message || ''))?.[1])), 'pgpt.http.attempts': attempts > 1 ? attempts : undefined }, [])
    },
  }
}

// The calls fn makes stand under one node of the run. name: fixed words of the code, never a person's
export async function step(name, fn) {
  if (!listening()) return fn()
  const run = currentRun() || newRun(), id = newSpanId(), at = Date.now(), where = place(run)
  const done = (status) => push({ ...where, id, kind: 'step', name, status, at, ms: Date.now() - at, attrs: {} })
  try { const v = await withRun(fn, { ...run, span: id }); done('ok'); return v } catch (e) { done('error'); throw e }
}
// Work handed to the agent service → end(ok, why: a fixed word — aborted · timeout). What it asks its models stays with that service.
export function agent(name) {
  if (!listening()) return () => {}
  const id = newSpanId(), at = Date.now(), where = place()
  let over = false
  return (ok = true, why) => { if (over) return; over = true; push({ ...where, id, kind: 'agent', name, status: ok && !why ? 'ok' : 'error', at, ms: Date.now() - at, attrs: defined({ 'gen_ai.operation.name': 'invoke_agent', 'error.type': why }) }) }
}

// fn's work handed to the agent service, as one node: it failed when fn threw or told failed() so (a stream that ended with an error in it).
// signal: what stops it — a deadline is a time-out, anything else a stop
export async function handed(name, fn, signal) {
  const end = agent(name)
  let bad = false
  try { const v = await fn(() => { bad = true }); end(!bad); return v } catch (e) {
    end(false, signal?.aborted ? (signal.reason?.name === 'TimeoutError' ? 'timeout' : 'aborted') : e?.name === 'TimeoutError' ? 'timeout' : undefined)
    throw e
  }
}

// ---------- to the database, behind the answers ----------
let buffer = [], timer = null, flushing = null, missingUntil = 0, backoffUntil = 0, warned = false
const full = new Map()    // `${tenant}|${day}` → calls kept that day, as the database last said
const dropped = new Map() // the same key → calls not kept, not yet written down
const seenPrompts = new Map() // a prompt this server wrote down today
const later = (ms) => { if (!timer) { timer = setTimeout(() => { timer = null; flush() }, ms); timer.unref?.() } }
const dayOf = (at) => new Date(at).toISOString().slice(0, 10)

function push(s) {
  s.attrs = { ...s.attrs, 'pgpt.feature': s.feature, ...(s.job ? { 'pgpt.job': s.job } : {}), ...(s.prompt ? { 'gen_ai.prompt.name': s.prompt.name, 'gen_ai.prompt.version': s.prompt.version } : {}) }
  if (s.sink) { s.sink.push(s); return }
  if (Date.now() < missingUntil) return
  // (words that will not be kept whatever the person chose are let go of here, not held until the write)
  s.kept = s.kind === 'call' ? bodyFor(s, null) : null
  if (s.kept?.why === 'excluded') s.body = null
  buffer.push(s)
  if (buffer.length > MAX_BUFFER) buffer.splice(0, buffer.length - MAX_BUFFER)
  if (buffer.length >= BATCH && Date.now() >= backoffUntil) setImmediate(flush)
  else later(FLUSH_MS)
}

// a company's settings and who keeps their words there (only administrators, as of now), for half a minute
const settings = new Map()
const ADMIN = `(exists (select 1 from users u where u.id::text = p.user_id and u.tenant_id = p.tenant_id and u.is_admin) or exists (select 1 from tenants t where t.id = p.tenant_id and t.owner::text = p.user_id))`
async function settingsOf(tenant) {
  const hit = settings.get(tenant)
  if (hit && Date.now() - hit.at < 30_000) return hit
  const [row] = await qQuick(`select coalesce((select enabled from pro_model_trace_settings where tenant_id=$1), true) as enabled,
    coalesce((select json_agg(json_build_object('id', p.user_id, 'days', p.days, 'since', p.since)) from pro_model_trace_people p where p.tenant_id=$1 and ${ADMIN}), '[]'::json) as people`, [tenant])
  const v = { at: Date.now(), enabled: row.enabled, people: new Map(row.people.map((p) => [p.id, { days: Math.min(p.days, bodyMax()), since: Date.parse(p.since) }])) }
  if (settings.size > 500) settings.clear()
  settings.set(tenant, v)
  return v
}

// the texts cleaned, and together within BODY_CHARS — the shortest first, so that a long material gives way before the instructions and the question
function trimmed(list) {
  let room = BODY_CHARS, cut = false
  const out = list.map((m) => ({ ...m, parts: m.parts.map((p) => ({ ...p })) }))
  const texts = out.flatMap((m) => m.parts.flatMap((p) => TEXTS.filter((k) => p[k] !== undefined).map((k) => { p[k] = clean(p[k]); return [p, k] })))
  texts.sort(([a, j], [b, k]) => a[j].length - b[k].length).forEach(([p, k], i) => {
    const share = Math.floor(room / (texts.length - i)), s = p[k], half = Math.floor(share / 2)
    if (s.length > share) { p[k] = `${s.slice(0, half)}\n…\n${s.slice(s.length - half)}`; cut = true }
    room -= Math.min(share, s.length)
  })
  return { list: out, cut }
}
function bodyDoc(b) {
  const sent = trimmed(b.sent), got = trimmed(b.output || [])
  let vars
  // (each value cleaned by itself: the pattern of one never reaches into the next)
  if (b.vars) { vars = Object.fromEntries(Object.entries(b.vars).map(([k, v]) => [k, clean(typeof v === 'string' ? v : JSON.stringify(v))])); if (JSON.stringify(vars).length > BODY_CHARS) vars = null }
  return { 'gen_ai.input.messages': sent.list, 'gen_ai.output.messages': got.list, ...(vars ? { 'gen_ai.prompt.variables': vars } : {}), ...(sent.cut || got.cut || vars === null ? { truncated: true } : {}) }
}

export async function flush() {
  while (flushing) await flushing
  if (timer) { clearTimeout(timer); timer = null }
  if (!buffer.length) return 0
  if (Date.now() < missingUntil) { buffer = []; return 0 }
  if (Date.now() < backoffUntil) { later(backoffUntil - Date.now()); return 0 }
  flushing = (async () => {
    let n = 0
    while (buffer.length) {
      const batch = buffer.splice(0, BATCH)
      try { n += await write(batch) } catch (e) {
        const msg = String(e?.message || e)
        if (e?.code === '42P01') {
          missingUntil = Date.now() + 10 * 60_000; buffer = []
          if (!warned) console.warn('[model-trace] pro_model_spans is missing (server/sql/104_model_calls.sql) — not kept for now')
          warned = true
        } else if (/pool after calling end/i.test(msg)) buffer = []
        else if (/^2[23]/.test(String(e?.code || ''))) { console.warn(`[model-trace] ${batch.length} call(s) refused (${e.code})`); continue }
        else {
          // the database is away: the values wait for it, the words do not stay in memory
          buffer = [...batch, ...buffer].slice(-MAX_BUFFER)
          for (const s of buffer) { s.body = null; if (s.kept?.why === 'off') s.lost = true }
          backoffUntil = Date.now() + BACKOFF_MS
          console.warn(`[model-trace] ${msg.slice(0, 120)} — trying again in ${BACKOFF_MS / 1000}s`)
          later(BACKOFF_MS)
        }
        break
      }
    }
    return n
  })()
  try { return await flushing } catch (e) { console.warn('[model-trace]', String(e?.message || e).slice(0, 120)); return 0 } finally { flushing = null }
}

async function write(batch) {
  const rows = [], left = new Map(), { perDay } = LIMITS()
  for (const s of batch) {
    const set = await settingsOf(s.tenant)
    if (!set.enabled) continue
    const day = `${s.tenant}|${dayOf(s.at)}`
    if (perDay && (full.get(day) || 0) >= (s.status === 'ok' ? perDay : perDay * 2)) { if (s.kind !== 'step') left.set(day, (left.get(day) || 0) + 1); continue }
    if (s.kept?.why === 'off') { s.kept = bodyFor(s.lost ? { ...s, body: { sent: [] } } : s, set.people.get(s.user)); if (s.lost && s.kept.until) s.kept = { why: 'lost' } }
    rows.push(s)
  }
  if (!rows.length) { await writeDropped(left); return 0 }
  const data = rows.map((s) => ({ t: s.tenant, r: s.run, s: s.id, p: s.parent, u: s.user, f: s.feature, j: s.job, k: s.kind, n: clean(s.name).slice(0, 120), st: s.status, at: new Date(s.at).toISOString(), ms: s.ms,
    a: { ...s.attrs, ...(s.kept ? { 'pgpt.body': s.kept.until ? 'kept' : s.kept.why } : {}) }, l: s.links }))
  // One statement: the calls, and what the runs and the day add up to from the calls that were new — a batch written twice (the answer lost on its
  // way back) counts once. Runs in one order, so two servers writing the same ones do not wait on each other in a circle.
  const days = await qQuick(`with x as (select * from jsonb_to_recordset($1::jsonb) as x(t text, r text, s text, p text, u text, f text, j text, k text, n text, st text, at timestamptz, ms int, a jsonb, l jsonb)),
    put as (insert into pro_model_spans (tenant_id, run_id, span_id, parent_id, kind, name, status, started_at, ms, attrs, links)
      select t, r, s, p, k, n, st, at, ms, a, l from x on conflict do nothing returning tenant_id, run_id, span_id),
    fresh as (select x.* from x join put on put.tenant_id = x.t and put.run_id = x.r and put.span_id = x.s),
    runs as (insert into pro_model_runs as m (tenant_id, run_id, user_id, feature, job, prompts, started_at, ended_at, calls, errors, cuts, input_tokens, output_tokens, reasoning_tokens)
      select t, r, max(u), min(f), max(j), coalesce(array_agg(distinct a->>'gen_ai.prompt.name') filter (where a ? 'gen_ai.prompt.name'), '{}'), min(at), max(at + ms * interval '1 millisecond'),
        count(*) filter (where k = 'call'), count(*) filter (where k <> 'step' and st = 'error' and a->>'error.type' is distinct from 'aborted'), count(*) filter (where st = 'cut'),
        coalesce(sum((a->>'gen_ai.usage.input_tokens')::bigint), 0), coalesce(sum((a->>'gen_ai.usage.output_tokens')::bigint), 0), coalesce(sum((a->>'gen_ai.usage.reasoning.output_tokens')::bigint), 0)
      from fresh group by t, r order by t, r
      on conflict (tenant_id, run_id) do update set started_at = least(m.started_at, excluded.started_at), ended_at = greatest(m.ended_at, excluded.ended_at),
        job = coalesce(m.job, excluded.job), prompts = (select coalesce(array_agg(z), '{}') from (select distinct z from unnest(m.prompts || excluded.prompts) z order by z limit 30) y),
        calls = m.calls + excluded.calls, errors = m.errors + excluded.errors, cuts = m.cuts + excluded.cuts, input_tokens = m.input_tokens + excluded.input_tokens,
        output_tokens = m.output_tokens + excluded.output_tokens, reasoning_tokens = m.reasoning_tokens + excluded.reasoning_tokens)
    insert into pro_model_trace_days as d (tenant_id, day, calls) select t, (at at time zone 'UTC')::date, count(*) from fresh where k <> 'step' group by 1, 2 order by 1, 2
      on conflict (tenant_id, day) do update set calls = d.calls + excluded.calls returning tenant_id, day::text as day, calls`, [JSON.stringify(data)])
  if (full.size > 2000) full.clear()
  for (const d of days) full.set(`${d.tenant_id}|${d.day}`, Number(d.calls))
  // Past here the calls are kept: words that cannot be written now are given up, never a reason to write the calls again.
  await writeDropped(left)
  try { await writeWords(rows) } catch (e) { console.warn('[model-trace] words', String(e?.message || e).slice(0, 120)) }
  return rows.length
}

// how many were left out: added up once their batch is done with, and waiting for the next write when it cannot be written now
async function writeDropped(left) {
  for (const [k, n] of left) dropped.set(k, (dropped.get(k) || 0) + n)
  try {
    for (const [key, n] of dropped) {
      const i = key.lastIndexOf('|')
      await qQuick(`insert into pro_model_trace_days (tenant_id, day, dropped) values ($1,$2,$3) on conflict (tenant_id, day) do update set dropped = pro_model_trace_days.dropped + excluded.dropped`, [key.slice(0, i), key.slice(i + 1), n])
      dropped.delete(key)
    }
  } catch (e) { console.warn('[model-trace] days', String(e?.message || e).slice(0, 120)) }
}

async function writeWords(rows) {
  // the prompts before they are filled in: once a day from each server
  const today = dayOf(Date.now()), prompts = new Map()
  for (const { tenant, prompt: p } of rows) {
    const key = p && `${tenant}|${p.name}|${p.version}`
    if (p && seenPrompts.get(key) !== today) prompts.set(key, { t: tenant, n: p.name, v: p.version, s: p.source, w: clean(p.template).slice(0, BODY_CHARS) })
  }
  if (prompts.size) {
    await qQuick(`insert into pro_model_prompts (tenant_id, name, version, source, template) select t, n, v, s, w from jsonb_to_recordset($1::jsonb) as x(t text, n text, v text, s text, w text) order by t, n, v
      on conflict (tenant_id, name, version) do update set last_at = now()`, [JSON.stringify([...prompts.values()])])
    if (seenPrompts.size > 5000) seenPrompts.clear()
    for (const k of prompts.keys()) seenPrompts.set(k, today)
  }
  const bodies = rows.filter((s) => s.kept?.until && s.body).map((s) => ({ t: s.tenant, r: s.run, s: s.id, u: s.user, h: String(s.thread), at: new Date(s.at).toISOString(), e: new Date(s.kept.until).toISOString(), b: JSON.stringify(bodyDoc(s.body)) }))
  // (only where the person still has it on — as it is now, not as remembered —, the room is still there and nothing was deleted in it since the call began)
  if (bodies.length) await qQuick(`insert into pro_model_bodies (tenant_id, run_id, span_id, user_id, thread_id, at, expires_at, body)
    select x.t, x.r, x.s, x.u, x.h, x.at, least(x.e, x.at + p.days * interval '1 day'), x.b from jsonb_to_recordset($1::jsonb) as x(t text, r text, s text, u text, h text, at timestamptz, e timestamptz, b text)
    join pro_model_trace_people p on p.tenant_id = x.t and p.user_id = x.u and p.since <= x.at and ${ADMIN} where exists (select 1 from pro_threads h where h.id::text = x.h)
      and not exists (select 1 from pro_model_trace_sweeps w where w.kind = 'room:' || x.h and w.at >= x.at) on conflict do nothing`, [JSON.stringify(bodies)])
}

// this process keeps its calls from now on (server/index.js · workers/pdfPages.js)
export const start = () => { recording = true }

// ---------- settings: the company's switch for values, and each administrator's own for their words ----------
export async function readSettings(user) {
  const [r] = await q(`select coalesce((select enabled from pro_model_trace_settings where tenant_id=$1), true) as enabled,
    (select days from pro_model_trace_people where tenant_id=$1 and user_id=$2) as days,
    coalesce((select dropped from pro_model_trace_days where tenant_id=$1 and day=(now() at time zone 'UTC')::date), 0)::int as dropped`, [config.tenantId, String(user.id)])
  return { server: LIMITS().on, enabled: r.enabled, days: LIMITS().days, body: { on: r.days != null, days: Math.min(r.days ?? BODY_DAYS, bodyMax()), max: bodyMax() }, droppedToday: r.dropped }
}
const wrong = (m) => Object.assign(new Error(m), { status: 400 })
export async function saveSettings(user, { enabled, body } = {}) {
  const t = config.tenantId, id = String(user.id), days = Number(body?.days ?? Math.min(BODY_DAYS, bodyMax()))
  if (enabled !== undefined && body !== undefined) throw wrong('enabled or body, one at a time') // (each is one statement: a change is whole or not there)
  if (enabled !== undefined && typeof enabled !== 'boolean') throw wrong('enabled must be true or false')
  if (body !== undefined && typeof body?.on !== 'boolean') throw wrong('body.on must be true or false')
  if (body?.on && (!Number.isInteger(days) || days < 1 || days > bodyMax())) throw wrong(`body.days must be 1 to ${bodyMax()}`)
  if (enabled !== undefined) await q(`insert into pro_model_trace_settings (tenant_id, enabled, updated_by) values ($1,$2,$3) on conflict (tenant_id) do update set enabled=excluded.enabled, updated_by=excluded.updated_by, updated_at=now()`, [t, enabled, id])
  if (body?.on) {
    // (fewer days: what is there already goes that much sooner; more days never brings back time already promised — both or neither)
    await q(`with p as (insert into pro_model_trace_people (tenant_id, user_id, days) values ($1,$2,$3) on conflict (tenant_id, user_id) do update set days=excluded.days)
      update pro_model_bodies set expires_at = least(expires_at, at + make_interval(days => $3::int)) where tenant_id=$1 and user_id=$2`, [t, id, days])
  } else if (body) {
    // turned off: what was kept goes with it, both or neither
    await q(`with off as (delete from pro_model_trace_people where tenant_id=$1 and user_id=$2) update pro_model_bodies set body=null where tenant_id=$1 and user_id=$2`, [t, id])
  }
  settings.delete(t)
  return readSettings(user)
}

// ---------- reading (an administrator of the company — routes/modelTrace.js) ----------
const iso = (d) => new Date(d).toISOString()
const when = (v) => { const t = Date.parse(v); return Number.isNaN(t) ? null : iso(t) }
const runOf = (r) => ({ id: r.run_id, source: 'app', feature: r.feature, ...(r.job ? { job: r.job } : {}), start_time: iso(r.started_at), duration_ms: Math.max(0, new Date(r.ended_at) - new Date(r.started_at)),
  status: r.errors > 0 ? 'error' : r.cuts > 0 ? 'cut' : 'ok', calls: r.calls, errors: r.errors, cuts: r.cuts,
  usage: { input_tokens: Number(r.input_tokens), output_tokens: Number(r.output_tokens), reasoning_output_tokens: Number(r.reasoning_tokens) } })

// the prompts a run can be looked for by
export const promptNames = async () => (await q('select distinct name from pro_model_prompts where tenant_id=$1 order by name limit 500', [config.tenantId])).map((r) => r.name)

// f: {feature, job, prompt, status: failed (either) · cut · error, from, to, before (the page before's next), limit} → {runs, next}
export async function listRuns(user, f = {}) {
  await flush()
  const where = ['tenant_id=$1'], params = [config.tenantId]
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)) }
  if (word(f.feature)) add('feature=?', f.feature)
  if (word(f.job)) add('job=?', f.job)
  if (f.prompt) add('prompts @> array[?::text]', String(f.prompt).slice(0, 120))
  if (f.status === 'cut') where.push('cuts > 0')
  else if (f.status === 'error') where.push('errors > 0')
  else if (f.status === 'failed') where.push('(errors > 0 or cuts > 0)')
  if (when(f.from)) add('started_at >= ?::timestamptz', when(f.from))
  if (when(f.to)) add('started_at < ?::timestamptz', when(f.to))
  const [at, id] = String(f.before || '').split('_')
  if (when(at) && /^[0-9a-f]{32}$/.test(id || '')) { params.push(when(at), id); where.push(`(started_at, run_id) < ($${params.length - 1}::timestamptz, $${params.length})`) }
  const limit = Math.max(1, Math.min(100, Math.floor(Number(f.limit)) || 50))
  params.push(limit + 1)
  const rows = await q(`select * from pro_model_runs where ${where.join(' and ')} order by started_at desc, run_id desc limit $${params.length}`, params)
  const page = rows.slice(0, limit), last = page.at(-1)
  return { runs: page.map((r) => ({ ...runOf(r), prompts: r.prompts, mine: r.user_id === String(user.id) })), next: rows.length > limit ? `${iso(last.started_at)}_${last.run_id}` : null }
}

// One run as the document of docs/model-call-trace/format.md; null when this company has none by that number. What was sent and answered is in it
// only in the reader's own run, and not with bodies: false.
export async function readRun(user, id, { bodies = true } = {}) {
  if (!/^[0-9a-f]{32}$/.test(String(id || ''))) return null
  await flush()
  const key = [config.tenantId, id], me = String(user.id)
  const [r] = await q('select * from pro_model_runs where tenant_id=$1 and run_id=$2', key)
  if (!r) return null
  const mine = r.user_id === me
  const spans = await q('select * from pro_model_spans where tenant_id=$1 and run_id=$2 order by started_at, span_id limit $3', [...key, SPANS_SHOWN + 1])
  const words = new Map(mine ? (await q('select span_id, body, expires_at > now() as live from pro_model_bodies where tenant_id=$1 and run_id=$2 and user_id=$3', [...key, me])).map((b) => [b.span_id, b]) : [])
  const names = [...new Set(spans.filter((s) => s.attrs['gen_ai.prompt.name']).map((s) => `${s.attrs['gen_ai.prompt.name']}@${s.attrs['gen_ai.prompt.version']}`))]
  const prompts = names.length ? await q(`select name, version, source, template from pro_model_prompts where tenant_id=$1 and name || '@' || version = any($2::text[])`, [config.tenantId, names]) : []
  const shown = spans.slice(0, SPANS_SHOWN).map((s) => {
    const was = s.attrs['pgpt.body'], b = words.get(s.span_id)
    // (why there are no words: the call keeps none · someone else's run · not turned on · past its days · its message was deleted, or it was turned off)
    const state = !was || was === 'excluded' ? was : !mine ? 'private' : was !== 'kept' ? was : !b || !b.live ? 'expired' : b.body === null ? 'erased' : 'kept'
    return { id: s.span_id, parent: s.parent_id, kind: s.kind, name: s.name, at: s.started_at, ms: s.ms, status: s.status, attrs: { ...s.attrs, ...(state ? { 'pgpt.body': state } : {}) }, links: s.links, body: state === 'kept' && bodies ? JSON.parse(b.body) : null }
  })
  return { ...documentOf(runOf(r), shown, prompts), ...(spans.length > SPANS_SHOWN ? { truncated: true } : {}) }
}
function documentOf(run, spans, prompts) {
  const there = new Set(spans.map((s) => s.id))
  return { format: 'model-trace/1', run,
    // (a step still under way, or one of another person's run: the call stands at the top)
    spans: spans.map((s) => ({ span_id: s.id, parent_span_id: there.has(s.parent) ? s.parent : null, kind: s.kind, name: s.name, start_time: iso(s.at), duration_ms: s.ms, status: s.status, attributes: s.attrs, ...(s.links?.length ? { links: s.links } : {}), body: s.body || null })),
    prompts: Object.fromEntries(prompts.map((p) => [`${p.name}@${p.version}`, { name: p.name, version: p.version, source: p.source, template: p.template }])) }
}

// The calls of a test or an evaluation as one document. Only for made-up material: every call's words are in it (secrets taken out the same way).
// → {value, error, trace}: what fn gave, or what it threw
export async function capture(name, fn, { source = 'test' } = {}) {
  const list = [], run = newRun()
  let value, error
  await sinks.run(list, () => withRun(async () => { try { value = await fn() } catch (e) { error = e } }, run))
  list.sort((a, b) => a.at - b.at)
  const calls = list.filter((s) => s.kind === 'call'), sum = (k) => calls.reduce((n, s) => n + (s.attrs[k] || 0), 0), one = calls[0] || list[0]
  const errors = list.filter((s) => s.kind !== 'step' && s.status === 'error' && s.attrs['error.type'] !== 'aborted').length, cuts = calls.filter((s) => s.status === 'cut').length
  const from = list[0]?.at ?? run.at, to = Math.max(from, ...list.map((s) => s.at + s.ms))
  const trace = documentOf({ id: run.id, source, name, feature: one?.feature || 'other', ...(one?.job ? { job: one.job } : {}), start_time: iso(from), duration_ms: to - from, status: errors ? 'error' : cuts ? 'cut' : 'ok', calls: calls.length, errors, cuts,
    usage: { input_tokens: sum('gen_ai.usage.input_tokens'), output_tokens: sum('gen_ai.usage.output_tokens'), reasoning_output_tokens: sum('gen_ai.usage.reasoning.output_tokens') } },
  list.map((s) => ({ ...s, attrs: { ...s.attrs, ...(s.kind === 'call' ? { 'pgpt.body': s.body ? 'kept' : 'excluded' } : {}) }, body: s.body ? bodyDoc(s.body) : null })),
  list.filter((s) => s.prompt).map((s) => ({ ...s.prompt, template: clean(s.prompt.template) })))
  return { value, error, trace }
}

// ---------- what goes, and when ----------
// Of many servers one does it: the one that moves the mark (kind) forward.
async function mine(kind, minutes) {
  return (await q(`insert into pro_model_trace_sweeps as s (kind, at) values ($1, now()) on conflict (kind) do update set at = now() where s.at < now() - make_interval(mins => $2) returning kind`, [kind, minutes])).length > 0
}
const OLD = { pro_model_spans: ['started_at', 'tenant_id, run_id, span_id'], pro_model_runs: ['ended_at', 'tenant_id, run_id'], pro_model_prompts: ['last_at', 'tenant_id, name, version'], pro_model_trace_days: ['day', 'tenant_id, day'] }
// in slices: a long delete holds no lock for long
async function cut(table, key, old, params) {
  for (let gone = 0; ;) {
    const [{ n }] = await q(`with d as (delete from ${table} where (${key}) in (select ${key} from ${table} where ${old} limit 5000) returning 1) select count(*)::int as n from d`, params)
    gone += n
    if (n < 5000 || gone >= 5_000_000) return gone
  }
}
// Words past their time (looked at every hour; they are not read from the moment it passes), and once a day everything past the days kept.
// → how many rows went, or null when another server had it
export async function sweep() {
  try {
    let gone = null
    if (await mine('bodies', 55)) gone = await cut('pro_model_bodies', 'tenant_id, run_id, span_id', 'expires_at < now()', [])
    if (gone !== null) await q(`delete from pro_model_trace_sweeps where kind like 'room:%' and at < now() - interval '1 day'`)
    if (await mine('values', 23 * 60)) for (const [t, [col, key]] of Object.entries(OLD)) gone = (gone || 0) + await cut(t, key, `${col} < now() - make_interval(days => $1)`, [LIMITS().days])
    return gone
  } catch (e) {
    if (e?.code !== '42P01') console.warn('[model-trace] sweep', String(e?.message || e).slice(0, 120))
    return null
  }
}

export const _test = { pending: () => buffer.slice(), retry: () => { backoffUntil = 0 }, forget: () => settings.clear(), full,
  reset: () => { buffer = []; full.clear(); dropped.clear(); settings.clear(); seenPrompts.clear(); missingUntil = backoffUntil = 0; warned = false; recording = false; if (timer) clearTimeout(timer); timer = null } }

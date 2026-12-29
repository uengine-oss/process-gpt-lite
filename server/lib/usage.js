// Who a model call is for and what it is for: the signed-in person of a request (index.js auth), or the person background work
// is for (asUser in lib/lang.js); the feature it counts under; the kind of background work (job); the project room it is in.
// Every model call carries these to LiteLLM as labels (labels() → lib/llm.js and the other model calls — change llm-usage-tags),
// so LiteLLM keeps tokens and spend per feature, job, project, company and person, whether or not PRO_LLM_KEYS is on.
// lib/llmKeys.js also charges the call to the person when PRO_LLM_KEYS=litellm.
import { AsyncLocalStorage } from 'node:async_hooks'
import { config } from '../config.js'

const store = new AsyncLocalStorage()
export const usage = () => store.getStore() || {}
// (a value left undefined keeps the outer one: asUser(id, fn) inside a job keeps the job's feature)
const given = (ctx) => Object.fromEntries(Object.entries(ctx || {}).filter(([, v]) => v !== undefined))
export const withUsage = (ctx, fn) => store.run({ ...usage(), ...given(ctx) }, fn)
// what is learned part-way through the work this context is for (an agent turn finds its room is a project — lib/agent.js runTurn
// gives each turn its own context first, so this never reaches the request or job that started it)
export function setUsage(ctx) {
  const s = store.getStore()
  if (s) Object.assign(s, given(ctx))
}

// the feature a request's model calls count under, from its path (/api/<area>/…)
const AREAS = {
  threads: 'chat', conversations: 'chat', messages: 'chat', choices: 'chat', actions: 'chat', search: 'chat', asks: 'chat',
  attachments: 'chat', artifacts: 'chat', outputs: 'chat', 'agent-files': 'chat', 'link-preview': 'chat', followups: 'chat', push: 'chat',
  'conv-move-cards': 'chat', journal: 'chat',
  browser: 'browser', vault: 'browser', 'agent-browser': 'browser', panels: 'panel_app', 'panel-ask': 'panel_app', 'panel-proxy': 'panel_app',
  'panel-apps': 'panel_app', missions: 'mission', schedules: 'mission', cron: 'mission', 'schedule-logins': 'mission', telegram: 'mission',
  skills: 'skill', 'skill-drafts': 'skill', 'model-retry': 'skill',
  mail: 'mail', 'mail-out': 'mail', drafts: 'mail', meetings: 'meeting', dictation: 'speech',
  team: 'team', 'team-activity': 'team', 'team-jobs': 'mission', away: 'team', people: 'team',
  reviews: 'process', roles: 'process', processes: 'process', instances: 'process', todos: 'process', events: 'process', decisions: 'process',
  agentic: 'process', scenarios: 'process', purchase: 'process', release: 'process', 'handover-intents': 'process',
  workroom: 'workroom', folders: 'knowledge', files: 'knowledge', filing: 'knowledge', 'share-links': 'knowledge', zip: 'knowledge',
  trash: 'knowledge', git: 'knowledge', 'local-git': 'knowledge', 'project-offers': 'knowledge',
  mining: 'mining', improve: 'improve', office: 'office_doc', craft: 'craft', ontology: 'process_map', context: 'context',
  agenda: 'agenda', alarms: 'agenda', 'local-agents': 'local_agent', 'pc-proposals': 'local_agent', strategy: 'strategy',
  policies: 'policy', guardrails: 'policy', data: 'process',
}
export const featureOf = (path) => AREAS[String(path || '').split('/')[2]] || 'other'

// Work nobody asked for just now (a timer, a queue, a worker), by kind → the feature it counts under. One list, so the names stay
// fixed words (operator docs: docs/llm-usage-tags/README.md). asJob(kind, fn) runs fn as that work; timers it starts keep the labels.
export const JOBS = {
  mail_poll: 'mail', mail_draft: 'mail',
  schedule_run: 'mission', job_match: 'mission', job_share_check: 'mission',
  away_reply: 'team', ask_teammate: 'team', team_feed: 'team',
  push_answer: 'chat', pdf_pages: 'chat', video_read: 'chat', goals_draft: 'chat',
  browser_step: 'browser',
  local_agent_step: 'local_agent', pc_screen_read: 'local_agent',
  learn_way: 'skill',
  mining_scan: 'mining', skill_step: 'mining',
  map_step: 'process_map', map_build: 'process_map', map_conditions: 'process_map', map_candidates: 'process_map', map_refine: 'process_map',
  map_mail_history: 'process_map',
  step_retry: 'process', step_ui: 'process', purchase_brief: 'process', company_data: 'process', data_read: 'process', step_draft: 'process',
  constraint_sweep: 'improve',
  agenda_tick: 'agenda', agenda_rooms: 'agenda',
  drive_sync: 'knowledge', folder_index: 'knowledge', folder_steps: 'knowledge',
  meeting_sweep: 'meeting',
  transcribe_check: 'speech',
  // a tool of Lite's own tool servers (server/mcp) the company's agent called: the feature is the tool server's (given with it)
  agent_tool: undefined,
}
export const jobOf = (job, ctx = {}) => ({ feature: JOBS[job], job, ...ctx })
export const asJob = (job, fn, ctx = {}) => withUsage(jobOf(job, ctx), fn)
// a model call (fn) made for a project room — its plan, its milestones — from wherever it is called (a route, a turn's end)
export const forProject = (project, fn) => (...a) => withUsage({ project: project == null ? undefined : String(project) }, () => fn(...a))

// Labels are ids and fixed words only — never a name, an address, a title or a message's words (the repository is public, and
// LiteLLM keeps them with every call). A value that is not of its shape is left out, not cleaned: 「kim@corp.com」 as a person id is
// dropped, not sent as 「kim_corp.com」.
const WORD = /^[a-z][a-z0-9_]{0,39}$/
const ID = /^[A-Za-z0-9-]{1,64}$/
const TENANT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const ok = (re, v) => (v != null && re.test(String(v)) ? String(v) : '')

// The labels of a call made now: tags feature:<area> · job:<kind> · project:<room id> · tenant:<company id> · user:<person id> (user:system
// when the work is no one's — the company's own, as lib/llmKeys.js SYSTEM, or the value is no person id). LiteLLM keeps each tag's tokens
// and spend a day (LiteLLM_DailyTagSpend) and every call's tags (LiteLLM_SpendLogs.request_tags).
// The person is a tag, not LiteLLM's end user (2026-12-13 사용자 결정(채팅) — design.md 결정 2): production's one virtual key is shared
// with other services, and LiteLLM v1.82.3 gives a call that names no end user the end user its key's cached sign-in first saw — other
// services' calls would be counted as a Lite person's (found by LUT-E-01). A tag belongs to its own call only.
export const NO_ONE = 'system'
export function labels() {
  const u = usage()
  const tags = [`feature:${ok(WORD, u.feature) || 'other'}`]
  const job = ok(WORD, u.job), project = ok(ID, u.project), tenant = ok(TENANT, config.tenantId)
  if (job) tags.push(`job:${job}`)
  if (project) tags.push(`project:${project}`)
  if (tenant) tags.push(`tenant:${tenant}`)
  // (one piece of work whose cost is shown to its person: lib/learned/ways.js — an agent run sends its own run tag)
  if (ok(ID, u.costRun)) tags.push(`run:${u.costRun}`)
  tags.push(`user:${ok(ID, u.userId) || NO_ONE}`)
  return { tags }
}

// the labels as they would be with ctx on top (a call whose context does not say what it is for — a meeting's voice)
export const labelsWith = (ctx) => withUsage(ctx, labels)
// The request header that carries them to LiteLLM, for any model call (chat, speech, voice): x-litellm-tags (LiteLLM's tags, on every
// route it serves). An OpenAI-compatible server that is not LiteLLM ignores it — the body is left as it was (OpenAI refuses a
// metadata.tags list: see design.md). tags: a call's own list instead (lib/llmKeys.js with PRO_LLM_KEYS=litellm adds pool:extra to it).
export function usageHeaders(l = labels(), tags = l.tags) {
  return { 'x-litellm-tags': tags.join(',') }
}

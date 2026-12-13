// What every Lite request to the company's agent (deepagents /chat/stream — a chat turn lib/agent.js, a scheduled skill lib/missions.js,
// a shared folder's run lib/folders/runner.js, and any new call site) carries in its metadata besides its own: the tools and tool servers
// that request must not get. One helper, so no call site sends a request without them (config.hiddenTools · hiddenServers), and a call
// site that narrows its own turn further (a mail's follow-up action — lib/mailFollow.js followTools) adds to these lists here, never
// instead of them. Such a turn can also give the only tools it gets (extra.allow — metadata.allowed_tool_servers · allowed_tools): the
// agent service then gives it the tools of those servers and the tools of those names, its own built-in tools included, and nothing else;
// the hidden lists still apply on top (a name on both is hidden). Sent only to a service that says it reads them (GET /mcp/common
// capabilities — lib/agentTools.js).
import { config } from '../config.js'
import { labels } from './usage.js'

// how many names deepagents reads of each list (core/llm/mcp.py _HIDDEN_MAX): a longer list would be cut there without a word
export const HIDDEN_MAX = 50
const names = (xs) => (Array.isArray(xs) ? xs : []).map((x) => String(x ?? '').trim()).filter(Boolean)
const uniq = (xs) => [...new Set(xs)]

// The only tools a turn gets (extra.allow: {servers, tools}) → {servers, tools}, or null when it gives none (every tool the hidden lists
// leave). Empty lists are an allow-list too: nothing of that kind.
export function allowOf(extra = null) {
  const a = extra?.allow
  if (!a || typeof a !== 'object') return null
  return { servers: uniq(names(a.servers)), tools: uniq(names(a.tools)) }
}
// Two allow-lists for one turn (a caller's own and the conversation's — lib/agent.js delegate): what both allow; one when the other is null
export function bothAllow(a, b) {
  if (!a || !b) return a || b || null
  return { servers: names(a.servers).filter((s) => names(b.servers).includes(s)), tools: names(a.tools).filter((t) => names(b.tools).includes(t)) }
}

// The lists one request hides: the company's (config, first) and the turn's own (extra: {tools, servers}), and the turn's allow-list
// (extra.allow) → {tools, servers, allow, over} (over: a list longer than deepagents reads — a turn that gave its own lists is not sent
// then: lib/agent.js delegate)
export function hiddenLists(extra = null) {
  const tools = uniq([...config.hiddenTools, ...names(extra?.tools)])
  const servers = uniq([...config.hiddenServers, ...names(extra?.servers)])
  const allow = allowOf(extra)
  const long = (xs) => xs.length > HIDDEN_MAX
  return { tools, servers, allow, over: long(tools) || long(servers) || (!!allow && (long(allow.tools) || long(allow.servers))) }
}
export const hiddenMeta = (extra = null) => {
  const { tools, servers, allow } = hiddenLists(extra)
  return { ...(tools.length ? { hidden_tools: tools } : {}), ...(servers.length ? { hidden_tool_servers: servers } : {}),
    // (both keys, even empty: either one as a list turns the allow-list on, and an empty one allows nothing of that kind)
    ...(allow ? { allowed_tool_servers: allow.servers, allowed_tools: allow.tools } : {}) }
}
// what the agent's own model calls count under in LiteLLM (change llm-usage-tags): the request's labels (lib/usage.js — feature · job ·
// project · company tags, and the person), which deepagents puts on each model call of the run (core/llm/usage_tags.py: x-litellm-tags ·
// x-litellm-end-user-id). Ids and fixed words only.
export const labelMeta = (l = labels()) => ({ llm_tags: l.tags, llm_user: l.user })
// metadata for an agent request: the call site's own fields, then the labels and the tool lists (a call site cannot leave the hidden ones
// out); extra: the turn's own additions ({tools, servers}) and its allow-list ({allow: {servers, tools}})
export const agentMetadata = (own = {}, extra = null) => ({ ...own, ...labelMeta(), ...hiddenMeta(extra) })

// A tool name as the agent reports it: the name itself, or with its server's name in front (`gmail-mcp_send_email`,
// `server__send_email`, `server.send_email`) — the same tool (deepagents core/llm/mcp.py is_hidden_name reads it the same way)
const SEPARATORS = ['_', '.', '-', '/', ':']
export function isHiddenTool(name, hidden = config.hiddenTools) {
  const n = String(name || '')
  if (!n) return false
  return hidden.some((h) => n === h || SEPARATORS.some((s) => n.endsWith(s + h)))
}
// A tool that started although this request hid it — by its name, or by the tool server the agent says it came from (deepagents' tool_start
// `connectors`) — or that its allow-list does not give (by none of its names, from none of its servers). lists: hiddenLists(…) → the name
// or server that matched, or '' (lib/agent.js). This is detection, not prevention: it reads the agent's tool_start, so the call has
// already begun — lib/agent.js stops a turn given its own lists there. The agent service applies the lists itself (it runs no tool they
// leave out); this is the second check.
export function hiddenRun(tool, connectors, lists = hiddenLists()) {
  if (isHiddenTool(tool, lists.tools)) return String(tool)
  const server = names(connectors).find((s) => lists.servers.includes(s))
  if (server) return `${tool} (${server})`
  const a = lists.allow
  if (a && !isHiddenTool(tool, a.tools) && !names(connectors).some((s) => a.servers.includes(s))) return String(tool)
  return ''
}

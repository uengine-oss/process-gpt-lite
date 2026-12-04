// What every Lite request to the company's agent (deepagents /chat/stream — a chat turn lib/agent.js, a scheduled skill lib/missions.js,
// a shared folder's run lib/folders/runner.js, and any new call site) carries in its metadata besides its own: the tools and tool servers
// that request must not get. One helper, so no call site sends a request without them (config.hiddenTools · hiddenServers), and a call
// site that narrows its own turn further (a mail's follow-up action — lib/mailFollow.js followTools) adds to these lists here, never
// instead of them.
import { config } from '../config.js'

// how many names deepagents reads of each list (core/llm/mcp.py _HIDDEN_MAX): a longer list would be cut there without a word
export const HIDDEN_MAX = 50
const names = (xs) => (Array.isArray(xs) ? xs : []).map((x) => String(x ?? '').trim()).filter(Boolean)
const uniq = (xs) => [...new Set(xs)]

// The lists one request hides: the company's (config, first) and the turn's own (extra: {tools, servers}) → {tools, servers, over}
// (over: a list longer than deepagents reads — a turn that gave its own lists is not sent then: lib/agent.js delegate)
export function hiddenLists(extra = null) {
  const tools = uniq([...config.hiddenTools, ...names(extra?.tools)])
  const servers = uniq([...config.hiddenServers, ...names(extra?.servers)])
  return { tools, servers, over: tools.length > HIDDEN_MAX || servers.length > HIDDEN_MAX }
}
export const hiddenMeta = (extra = null) => {
  const { tools, servers } = hiddenLists(extra)
  return { ...(tools.length ? { hidden_tools: tools } : {}), ...(servers.length ? { hidden_tool_servers: servers } : {}) }
}
// metadata for an agent request: the call site's own fields, then the hidden lists (a call site cannot leave them out); extra: the turn's
// own additions ({tools, servers})
export const agentMetadata = (own = {}, extra = null) => ({ ...own, ...hiddenMeta(extra) })

// A tool name as the agent reports it: the name itself, or with its server's name in front (`gmail-mcp_send_email`,
// `server__send_email`, `server.send_email`) — the same tool (deepagents core/llm/mcp.py is_hidden_name reads it the same way)
const SEPARATORS = ['_', '.', '-', '/', ':']
export function isHiddenTool(name, hidden = config.hiddenTools) {
  const n = String(name || '')
  if (!n) return false
  return hidden.some((h) => n === h || SEPARATORS.some((s) => n.endsWith(s + h)))
}
// A tool that started although this request hid it: by its name, or by the tool server the agent says it came from (deepagents' tool_start
// `connectors`). lists: hiddenLists(…) → the name or server that matched, or '' (lib/agent.js). This is detection, not prevention: it
// reads the agent's tool_start, so the call has already begun — lib/agent.js stops a turn given its own lists there. It is also how a
// name the agent service cannot hide (one of its built-in tools — request_human_input) is held to a turn's lists.
export function hiddenRun(tool, connectors, lists = hiddenLists()) {
  if (isHiddenTool(tool, lists.tools)) return String(tool)
  const server = names(connectors).find((s) => lists.servers.includes(s))
  return server ? `${tool} (${server})` : ''
}

// The built-in tool servers every Lite agent gets, with no account to connect: this server answers each at /mcp/<path>,
// and mcp-hub, the tenant MCP list and process-gpt's common MCP list (deepagents COMMON_MCP_SERVERS, GET /mcp/common) all
// call it pgpt-<path>. One list, so the hub binding (mcp/connectors.js), the wiring check (lib/agentTools.js → /api/config
// agentTools) and the common list cannot drift apart. No imports on purpose: mcp/craft.js · mcp/office.js sit in an import
// cycle with connectors.js (through lib/missions.js); test/agentTools.test.js checks the names against theirs.
export const CRAFT_APP_NAMES = ['cadcraft', 'vectorcraft', 'photocraft', 'soundcraft', 'filmcraft']
// mcp/office.js OFFICE_MCP (long on purpose — see there); /mcp/office is the short alias of the same tools
export const OFFICE_SERVER_PATH = 'ieumoffice-live-editor'

// key: where it shows in /api/config agentTools ('craft.<app>' → agentTools.craft[app]); paths: every /mcp/<path> this
// server answers the same tools at; server: the name the hub and the common list use
export const LITE_TOOL_SERVERS = [
  { key: 'folders', paths: ['folders'] },
  { key: 'panelapps', paths: ['panelapps'] },
  { key: 'improve', paths: ['improve'] },
  // ask_teammate — the person is asked whether to ask a teammate on the messenger (mcp/team.js · lib/askTeammate.js)
  { key: 'team', paths: ['team'] },
  ...CRAFT_APP_NAMES.map((app) => ({ key: `craft.${app}`, paths: [app] })),
  { key: 'office', paths: [OFFICE_SERVER_PATH, 'office'] },
  // 「내 계정으로 보내기」 (mcp/mail.js): a mail the agent writes goes out only from the person's own mailbox, after they press 보내기
  { key: 'mail', paths: ['mail'] },
  // the built-in browser (mcp/connectors/browser.js · lib/agentBrowser.js): work inside a website in the person's account, its task card
  // in their chat — answered by the connectors' route (/mcp/:connector), which is also where an mcp-hub finds it
  { key: 'browser', paths: ['browser'] },
  // the person's own Google — Gmail · Calendar · Drive (search, read, list, upload, new folder) — with the account they connected
  // (mcp/connectors/google.js). A tool of a person who has not connected (or not allowed uploads) answers so and puts the connect button
  // in their chat. Production has no hub: without the common list's line the agent never sees drive_upload (2026-11-30: a company Drive
  // tool with a service account kept failing — 「반영이 제대로 안된건지 여전히 안되는데」)
  { key: 'google', paths: ['google'] },
  // LiteLLM's models other than chat (mcp/models.js): speech → text first (transcribe_audio — 2026-12-03, a phone call's transcript the agent
  // tried to make with a speech model it downloaded into its sandbox); speech, embeddings and pictures are added in that server
  { key: 'models', paths: ['models'] },
].map((s) => ({ ...s, server: `pgpt-${s.paths[0]}` }))

export const LITE_TOOL_SERVER_NAMES = LITE_TOOL_SERVERS.map((s) => s.server)

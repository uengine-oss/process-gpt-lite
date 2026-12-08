// IeumOffice's MCP (process-gpt office-host, POST /office/mcp) behind pgpt-pro at /mcp/ieumoffice-live-editor.
// Its office_live_* tools edit a document the person has open in the page (OfficeEditorFrame),
// in front of them; office-host checks the user's token and finds that person's open editors.
// Here the calls pass through with the caller's JWT; tools and schemas are office-host's own. An edit call's result is
// read on the way back (lib/officeEdits.js): one that changed nothing, or whose format the document does not show (the
// result's `check` — what office-host reads back from the open document), goes to the agent as an error that says so, and
// the turn knows whether its edits were applied.
//
// Like the ArtCraft apps (mcp/craft.js), the tools count against the agent's tool limit, so a user
// sees them only while a document is open in the editor (lib/craftLive.js, app 'ieumoffice') or
// for ACTIVE_MS after one was (or a turn in a room with a document — lib/agent.js delegate); otherwise one small tool that says
// what is open. office_open (lib/officeOpen.js) is always there: the agent opens a file of its conversation in the editor itself —
// 2026-12-07 the idle tool told it to ask the person to open one (「채팅 카드에서 열어 달라고 하세요」), and it did.
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { config } from '../config.js'
import { liveFor } from '../lib/craftLive.js'
import { mcpUser } from '../lib/agentTokens.js'
import { langOf, withLang } from '../lib/lang.js'
import { openRoomFile, OpenError } from '../lib/officeOpen.js'
import { conversationOf } from './mail.js'
import { editOutcome, notAppliedResult, recordEdit, forAgent } from '../lib/officeEdits.js'

// The registered name (mcp-hub server `pgpt-<name>`, tenant MCP key) is long on purpose: deepagents
// trims tools over its limit (110) from the front of the tenant's MCP list, which jsonb keeps
// ordered by key length — a short key would lose these tools first. /mcp/office is the short alias.
export const OFFICE_MCP = 'ieumoffice-live-editor'
const ACTIVE_MS = 30 * 60 * 1000
const active = new Map() // userId → until
export function activateOffice(userId) { active.set(userId, Date.now() + ACTIVE_MS) }
const isActive = (userId) => !!liveFor(userId, 'ieumoffice') || (active.get(userId) || 0) > Date.now()

// creating documents stays with office-mcp (skills + store_and_render); this is for open ones
const KEEP = /^office_(live_|guide$|read_document$)/
// (never 「ask the person to open it」: the agent opens it — office_open)
export const idleTool = {
  name: 'office_live_status',
  description: '[이음오피스] 채팅 옆 이음오피스 편집기에 지금 열린 문서가 있는지 알려 줘요(open, file). 문서를 그 자리에서 고치는 도구(office_live_*)는 문서가 열려 있을 때 보여요. 열린 문서가 없어도 사람에게 열어 달라고 하지 마세요 — 이 대화의 문서를 이음오피스로 다뤄야 하면 office_open 으로 직접 여세요.',
  inputSchema: { type: 'object', properties: {} },
}
export const openTool = {
  name: 'office_open',
  description: '[이음오피스] 이 대화의 파일(대화의 파일 카드 · 사람이 올린 첨부)을 채팅 옆 이음오피스 편집기에 직접 열어요 — 사람에게 열어 달라고 하지 말고 이 도구를 부르세요. ' +
    '사람이 이 대화를 보내던 화면에 열리고, 결과가 고칠 길을 알려 줘요: 워드 · 엑셀 · 한글 · 마크다운은 열린 편집기에서 바로(office_live_*, session_id), ' +
    'PDF · 파워포인트 · HTML · 마인드맵은 address 의 파일을 작업실에서 고쳐 같은 이름의 새 판으로(서버에서 고쳐요). ' +
    '이미 열려 있는 문서라도 그 파일을 읽을 주소(address)가 필요하면 불러요. 이 대화의 파일을 브라우저(browser_task)나 공개 주소로 열지 마세요.',
  inputSchema: { type: 'object', properties: { file: { type: 'string', description: '대화에 보이는 파일 이름 그대로(또는 [이 방의 최근 결과물]의 card id)' } }, required: ['file'] },
}

export async function withClient(jwt, fn) {
  const client = new Client({ name: 'pgpt-pro', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL('/office/mcp', config.officeHostUrl), { requestInit: { headers: { Authorization: `Bearer ${jwt}` } } }))
  try { return await fn(client) } finally { client.close().catch(() => {}) }
}

let catalog = null
async function tools(jwt) {
  if (!catalog) catalog = (await withClient(jwt, (c) => c.listTools())).tools.filter((t) => KEEP.test(t.name))
    .map((t) => ({ ...t, description: `[이음오피스] ${t.description || ''}` }))
  return catalog
}

// office-host's open documents of this person (office_live_documents) — what office_open waits for
async function liveDocuments(jwt) {
  const r = await withClient(jwt, (c) => c.callTool({ name: 'office_live_documents', arguments: {} }, undefined, { timeout: 10_000 }))
  const t = (r?.content || []).find((x) => x?.type === 'text')?.text || '{}'
  try { return JSON.parse(t).documents || [] } catch { return [] }
}

// conv: the agent's conversation (X-Conversation-Id) — which chat office_open opens a file of. deps (tests): open (lib/officeOpen.js
// openRoomFile), tools (office-host's catalog)
export function buildServer(user, jwt, conv = null, deps = {}) {
  const server = new Server({ name: 'pgpt-office', version: '1.0.0' }, { capabilities: { tools: {} } })
  const catalogOf = deps.tools || tools
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    if (!user || !isActive(user.id)) return { tools: [idleTool, openTool] }
    try { return { tools: [...await catalogOf(jwt), openTool] } } catch (e) { console.warn('[mcp] office tools', e.message); return { tools: [idleTool, openTool] } }
  })
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    if (!user) return { isError: true, content: [{ type: 'text', text: 'unauthorized: call with the user JWT (Authorization: Bearer {{user_jwt}})' }] }
    if (params.name === idleTool.name) return { content: [{ type: 'text', text: JSON.stringify({ open: !!liveFor(user.id, 'ieumoffice'), file: liveFor(user.id, 'ieumoffice')?.file || null }) }] }
    if (params.name === openTool.name) {
      console.log(`[mcp] office.office_open user=${user.id.slice(0, 8)} conv=${conv ? 'yes' : 'no'}`)
      try {
        // (in the person's own language — the agent calls without the page's)
        const out = await withLang(await langOf(user.id).catch(() => 'ko'), () => (deps.open || openRoomFile)({ user, conv, file: params.arguments?.file },
          { sessions: () => liveDocuments(jwt) }))
        // (the office tools for what comes next — a turn already running keeps the list it started with: lib/agent.js lists them first)
        activateOffice(user.id)
        return { content: [{ type: 'text', text: JSON.stringify(out) }] }
      } catch (e) {
        if (!(e instanceof OpenError)) console.warn('[mcp] office_open', e.message)
        return { isError: true, content: [{ type: 'text', text: e.message }] }
      }
    }
    if (!KEEP.test(params.name)) return { isError: true, content: [{ type: 'text', text: `unknown tool: ${params.name}` }] }
    console.log(`[mcp] office.${params.name} user=${user.id.slice(0, 8)}`)
    let result
    try {
      result = await withClient(jwt, (c) => c.callTool({ name: params.name, arguments: params.arguments || {} }, undefined, { timeout: 90_000 }))
    } catch (e) {
      result = { isError: true, content: [{ type: 'text', text: e.message }] }
    }
    const done = editOutcome(params.name, params.arguments, result)
    if (done) {
      recordEdit(user.id, params.name, done)
      if (!done.applied) console.log(`[mcp] office.${params.name} not applied: ${String(done.why || '').slice(0, 160)}`)
      if (done.nothing || done.unmet) return notAppliedResult(done)
    }
    return forAgent(result, done)
  })
  return server
}

// deps: the same as buildServer's (tests)
export function mountOffice(app, deps = {}) {
  app.post([`/mcp/${OFFICE_MCP}`, '/mcp/office'], async (req, res) => {
    let jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    if (/^\{\{\s*user_jwt\s*\}\}$/.test(jwt)) jwt = ''
    const user = jwt ? await mcpUser(jwt, { conv: req.headers['x-conversation-id'] || null, path: req.path }) : null
    if (jwt && !user) return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'unauthorized: invalid or expired user JWT' }, id: null })
    const server = buildServer(user, jwt, conversationOf(req.headers['x-conversation-id']), deps)
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    res.on('close', () => { transport.close(); server.close() })
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  })
}

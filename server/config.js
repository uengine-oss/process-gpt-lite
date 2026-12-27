// Loads process-gpt's own .env so secrets are not copied into this project,
// then lets a local server/.env override anything.
import dotenv from 'dotenv'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { PGPT_ROOT, ARTCRAFT_ROOT } from './lib/paths.js'
import { tenantStore } from './lib/tenantStore.js'

const here = path.dirname(fileURLToPath(import.meta.url))

const local = dotenv.config({ path: path.join(here, '.env') }).parsed || {}
const pgpt = fs.existsSync(path.join(PGPT_ROOT, '.env'))
  ? dotenv.parse(fs.readFileSync(path.join(PGPT_ROOT, '.env')))
  : {}
const get = (k, d) => process.env[k] ?? local[k] ?? pgpt[k] ?? d
// a list setting that adds to its defaults ("x" adds, "-x" takes a default out)
export function withDefaults(defaults, raw) {
  const out = new Set(defaults)
  for (const x of String(raw || '').split(',').map((v) => v.trim()).filter(Boolean)) {
    if (x.startsWith('-')) out.delete(x.slice(1).trim())
    else out.add(x)
  }
  return [...out]
}

export const config = {
  port: Number(get('PRO_PORT', 8787)),
  publicUrl: get('PRO_PUBLIC_URL', 'http://localhost:5180'),
  // the file link page's 「내 회사로 시작하기」 (lib/shareLinks.js — change file-share-external-link): an http(s) address, else no button
  shareLinkStartUrl: /^https?:\/\/\S+$/i.test(get('PRO_SHARE_LINK_START_URL', '')) ? get('PRO_SHARE_LINK_START_URL', '') : '',
  // the request's or job's tenant (lib/tenant.js), else this install's one
  get tenantId() { return tenantStore.getStore()?.tenant || this.defaultTenantId },
  defaultTenantId: get('PRO_TENANT_ID', 'localhost'),
  // behind the ProcessGPT gateway: the tenant is the address's subdomain, which the gateway always
  // sets as X-Tenant-Id (ForwardHostHeaderFilter); sign-in is ProcessGPT's own
  tenantFromHeader: get('PRO_TENANT_FROM_HEADER', '0') === '1',
  // more tenants on the same server, each on its own host name: "en.localhost=en-demo,…" (lib/tenant.js)
  tenantHosts: get('PRO_TENANT_HOSTS', ''),
  // the English demo tenant the seeds write to with --lang en (lib/seedTenant.js, i18n/EN-DEMO.md)
  enDemoTenant: get('PRO_EN_DEMO_TENANT', 'en-demo'),

  supabaseUrl: get('PRO_SUPABASE_URL', 'http://127.0.0.1:54321'),
  // the address the office host gives the documents it makes, when it is not supabaseUrl (its SUPABASE_PUBLIC_URL): their file cards save too
  // (lib/cardCopies.js). Production and the Compose install use one address for both — empty then.
  supabasePublicUrl: get('PRO_SUPABASE_PUBLIC_URL', ''),
  // where a Google account's picture may come from (the default picture of someone signed in with Google, lib/profilePicture.js):
  // `*.googleusercontent.com` (https); tests point it at a stand-in host on this machine (http://127.0.0.1:<port>)
  avatarHosts: get('PRO_AVATAR_HOSTS', '*.googleusercontent.com'),
  anonKey: get('ANON_KEY'),
  serviceKey: get('SERVICE_ROLE_KEY'),
  db: {
    host: get('PRO_DB_HOST', '127.0.0.1'),
    port: Number(get('PRO_DB_PORT', 54322)),
    user: get('PRO_DB_USER', 'postgres'),
    password: get('POSTGRES_PASSWORD'),
    database: get('PRO_DB_NAME', 'postgres'),
  },

  deepagentsUrl: get('PRO_DEEPAGENTS_URL', 'http://127.0.0.1:8888'),
  cliAgentUrl: get('PRO_CLI_AGENT_URL', 'http://127.0.0.1:8890'),
  // where saveGenerated runs process-gpt's Python (Docker bundle); empty = the local deepagents venv
  bridgeUrl: get('PRO_BRIDGE_URL', ''),
  // context-router in front of the agents: picks the conversation a chat message belongs to
  contextRouterUrl: get('PRO_CONTEXT_ROUTER_URL', ''),
  // tools of the company's agent that Lite's turns must not get (lib/agentMeta.js → deepagents metadata.hidden_tools · hidden_tool_servers):
  // mail sent for a person from the company's shared sending account. A person's mail goes out from their own mailbox after they press
  // 보내기 on its card instead (mcp/mail.js send_mail_as_me — 2026-11-27 production: a customer reply went out from the shared address,
  // as a new mail). By tool name (also with a server's name in front) and by server: the company mailbox's MCP server goes whole, as
  // its tools cannot all be named. PRO_AGENT_HIDDEN_TOOLS · PRO_AGENT_HIDDEN_SERVERS ADD to these (comma separated); "-name" takes a
  // default out.
  hiddenTools: withDefaults(['send_email', 'reply_email', 'reply_to_email', 'forward_email', 'send_draft', 'draft_send', 'send_bulk_email', 'batch_send_email',
    'gmail_send_email', 'gmail_send_message', 'gmail_reply', 'gmail_forward'], get('PRO_AGENT_HIDDEN_TOOLS', '')),
  hiddenServers: withDefaults(['gmail-mcp'], get('PRO_AGENT_HIDDEN_SERVERS', '')),
  // template office-mcp generate_hwpx fills when someone asks for a 한글 document
  hwpxTemplateUrl: get('PRO_HWPX_TEMPLATE_URL', ''),
  // the template office-mcp fills for a proposal (제안서) a customer mail asks for (lib/mail.js drafts)
  proposalTemplateUrl: get('PRO_PROPOSAL_TEMPLATE_URL', ''),
  // process-gpt office-mcp (template filling: generate_hwpx), called directly for those drafts
  officeMcpUrl: get('PRO_OFFICE_MCP_URL', 'http://127.0.0.1:1192'),
  // a design proposal's 한글 template: its picture (3:2) takes the floor plan CADCraft drew (lib/mail.js)
  designTemplatePath: get('PRO_DESIGN_TEMPLATE_PATH', path.join(here, 'fixtures', 'interior-proposal-template.hwpx')),
  // agent workroom: where cli-agent keeps per-run workspaces, the key a terminal needs on top of
  // sign-in (no key → no terminals), and the Claude Code binary resumed in a run's folder
  cliWorkspaceRoot: get('PRO_CLI_WORKSPACE_ROOT', '/tmp/cli-agent-ws'),
  terminalKey: get('PRO_TERMINAL_KEY', ''),
  // shared folders: where folder repositories live (<root>/<tenant>/<slug>); unset = ~/pgpt-folders
  foldersRoot: get('PRO_FOLDERS_ROOT', ''),
  // the address agents reach this server at for a folder over git (lib/folders/gitHttp.js): a cli-agent step
  // gets <PRO_GIT_URL>/api/git/<folder id>.git and a token instead of the repository's path. Unset = the path
  // (local development, where cli-agent shares this disk). In the cluster: the Service's address.
  gitUrl: get('PRO_GIT_URL', ''),
  // how long a step's folder token lasts (hours); 72 = cli-agent keeps a run's workspace that long
  gitTokenHours: Math.max(1, Number(get('PRO_GIT_TOKEN_HOURS', '72')) || 72),
  // when the nightly pass packs the folders' repositories (lib/folders/gc.js): a KST cron expression, or 'off'
  folderGcCron: get('PRO_FOLDER_GC_CRON', '0 3 * * *'),
  // the copies 「다른 이름으로 저장」 leaves that nothing names any more (lib/cardCopies.js): off · dry (logs what it would remove) · on
  copiesGc: get('PRO_COPIES_GC', 'dry'),
  copiesGcCron: get('PRO_COPIES_GC_CRON', '30 3 * * *'),
  claudeBin: get('PRO_CLAUDE_BIN', 'claude'),
  // fast page-state / goal-done checks in the browser loop through the router's /decide
  browserGates: get('PRO_BROWSER_GATES', 'on') !== 'off',
  // addresses on the company's own network this server's browser may open (comma separated: an origin, a host any port, or
  // *.suffix — lib/privateNet.js); empty: none (a mailbox never)
  browserPrivateAllow: get('PRO_BROWSER_PRIVATE_ALLOW', ''),
  // ArtCraft apps: the self-hosted web builds served at /craft/<app>/ and each app's MCP CLI
  // (default: <app>-cli on PATH; see artcraft/README.md)
  craftWebRoot: get('PRO_CRAFT_WEB_ROOT', path.join(ARTCRAFT_ROOT, 'web')),
  craftCli: {
    cadcraft: get('PRO_CADCRAFT_CLI', 'cadcraft-cli'),
    vectorcraft: get('PRO_VECTORCRAFT_CLI', 'vectorcraft-cli'),
    photocraft: get('PRO_PHOTOCRAFT_CLI', 'photocraft-cli'),
    soundcraft: get('PRO_SOUNDCRAFT_CLI', 'soundcraft-cli'),
    filmcraft: get('PRO_FILMCRAFT_CLI', 'filmcraft-cli'),
  },
  // where those CLIs work when the agent's /workspace is not on this machine (deepagents in its own pods):
  // a folder per person standing in for it (<root>/<tenant>/<person>, lib/craftWork.js)
  craftWorkRoot: get('PRO_CRAFT_WORK_ROOT', path.join(os.tmpdir(), 'pgpt-craft-work')),
  // IeumOffice editor host (process-gpt office-host): its MCP (/office/mcp) edits the documents open in the page
  officeHostUrl: get('PRO_OFFICE_HOST_URL', 'http://127.0.0.1:5390'),
  completionUrl: get('PRO_COMPLETION_URL', 'http://127.0.0.1:8099'),
  mementoUrl: get('PRO_MEMENTO_URL', 'http://127.0.0.1:8005'),
  llm: {
    baseUrl: get('PRO_LLM_BASE_URL', get('LLM_PROXY_URL', 'https://api.openai.com/v1')),
    apiKey: get('PRO_LLM_API_KEY', get('OPENAI_API_KEY')),
    model: get('PRO_LLM_MODEL', 'gpt-6-luna'),
    fastModel: get('PRO_LLM_FAST_MODEL', 'gpt-4.1-mini'),
    // the front step (lib/turnPlan.js frontPlan — what was understood and the steps, shown before any work): its model,
    // the fast model when unset; the fast model is also its fallback. PRO_FRONT_PLAN=off leaves the call out.
    get frontModel() { return get('PRO_LLM_FRONT_MODEL', '') || this.fastModel },
    frontPlan: !/^(off|0|false|no)$/i.test(String(get('PRO_FRONT_PLAN', 'on')).trim()),
    // a short conversation answered by the router itself (lib/agent.js reply — change router-short-answers): on by default; off sends
    // every message the router does not give a tool to the agent again, as before
    routerReply: !/^(off|0|false|no)$/i.test(String(get('PRO_ROUTER_REPLY', 'on')).trim()),
    // the second reading beside the router (lib/shortAnswer.js readTalk — change router-work-to-agent): how sure the judge must be that the
    // message is answered here, and how long the whole reading may take (then the agent takes the turn). Unset: the skill skills/quick-answer
    // decides (rules.json minHere 0.7 · readMs 6000 — change router-quick-knowledge-answers); set, this server's value wins over a company's skill
    routerTalkBar: String(get('PRO_ROUTER_TALK_BAR', '')).trim() === '' ? null : Math.min(1, Math.max(0, Number(get('PRO_ROUTER_TALK_BAR', '0.7')) || 0.7)),
    routerTalkMs: String(get('PRO_ROUTER_TALK_MS', '')).trim() === '' ? null : Math.max(500, Number(get('PRO_ROUTER_TALK_MS', '6000')) || 6000),
    // the model that answers with log-probabilities (lib/llm.js firstTokenTop — decide.js odds, judges): when the main
    // model gives none (Claude), the readings stay on one that does. Unset: the main model, as before.
    oddsModel: get('PRO_LLM_ODDS_MODEL', ''),
  },
  // LiteLLM budgets as the quota (lib/llmKeys.js): PRO_LLM_KEYS=litellm sends each call with the person's key
  // in their company (LiteLLM team pgpt-<tenant>), PRO_LLM_BASE_URL being that LiteLLM; off: PRO_LLM_API_KEY
  // the shared secret of the signed note that lets the agent service run one request on a higher model (lib/raise/ticket.js — the same value as
  // that service's MODEL_TICKET_SECRET, 32 characters or more). Unset: no 「더 높은 모델로」
  agentModelSecret: get('PRO_AGENT_MODEL_SECRET', ''),
  llmKeys: {
    mode: get('PRO_LLM_KEYS', 'off'),
    adminUrl: get('PRO_LITELLM_URL', ''),
    adminKey: get('PRO_LITELLM_ADMIN_KEY', ''),
    secret: get('PRO_LLM_KEY_SECRET', ''),
  },
  // Settings › 사용량·요금제 is shown when the usage limits above are on, or with PRO_PLAN_SCREEN=1 (the plan screen
  // without billing — a business decision still open, so off by default)
  planScreen: get('PRO_PLAN_SCREEN', '0') === '1',
  // the Agentic BPM PoC's demo scenarios: send_mail in the chat router (the demo outbox), the purchase and release
  // scenarios with their sweep, the settings tabs 정책·가드레일 and 승인함, and the scenario policies seeded for a
  // company. On unless PRO_SCENARIOS=off (development and recordings keep them; production turns them off)
  scenarios: !/^(off|0|false|no)$/i.test(String(get('PRO_SCENARIOS', 'on')).trim()),
  // link preview cards (lib/linkPreview.js): how many pages one person may have the server read in a minute (a page already
  // read is free), and — tests only — hosts it may read although they are local ("127.0.0.1:59981,…"). Empty by default and
  // ignored behind the ProcessGPT gateway (production).
  linkPreviewPerMinute: Math.max(1, Number(get('PRO_LINK_PREVIEW_PER_MIN', '30')) || 30),
  linkPreviewAllowHosts: get('PRO_LINK_PREVIEW_ALLOW_HOSTS', ''),
  // more address ranges link cards must never read, on top of the private ones (a cluster whose Service or Pod range is not a
  // private one — e.g. "34.118.224.0/20,2600:1900::/28")
  linkPreviewDenyCidrs: get('PRO_LINK_PREVIEW_DENY_CIDRS', ''),
  // the day's background photos (lib/background): the photo sites' API addresses. Only tests change them (a fake site on
  // 127.0.0.1) and the change is ignored behind the ProcessGPT gateway (production), where the fixed hosts are always used.
  background: {
    commonsApi: get('PRO_BG_COMMONS_API', ''),
    unsplashApi: get('PRO_BG_UNSPLASH_API', ''),
    pexelsApi: get('PRO_BG_PEXELS_API', ''),
  },
  llmTrace: get('PRO_LLM_TRACE', ''), // file to append model request text to (see lib/llm.js)

  // this install's own Google OAuth client: the default when a company has not saved its own in the
  // admin settings (lib/googleClient.js). The endpoints move only for tests (a fake Google on 127.0.0.1).
  google: {
    clientId: get('GOOGLE_CLIENT_ID'),
    clientSecret: get('GOOGLE_CLIENT_SECRET'),
    // the vault site a person's Google token is kept under: a token belongs to the OAuth client that issued it, so a
    // server on another client (a second app on the same database) keeps its own (PRO_GOOGLE_VAULT_SITE=google-lite)
    vaultSite: get('PRO_GOOGLE_VAULT_SITE', 'google'),
    authUrl: get('PRO_GOOGLE_AUTH_URL', 'https://accounts.google.com/o/oauth2/v2/auth'),
    tokenUrl: get('PRO_GOOGLE_TOKEN_URL', 'https://oauth2.googleapis.com/token'),
    userinfoUrl: get('PRO_GOOGLE_USERINFO_URL', 'https://openidconnect.googleapis.com/v1/userinfo'),
    gmailUrl: get('PRO_GOOGLE_GMAIL_URL', 'https://gmail.googleapis.com/gmail/v1'),
    // sending a reply with its attachments (lib/mailReply.js): Gmail's upload endpoint for messages.send
    gmailUploadUrl: get('PRO_GOOGLE_GMAIL_UPLOAD_URL', 'https://gmail.googleapis.com/upload/gmail/v1'),
    // a mail card's event (lib/mailCard.js) and the agent's calendar tools (lib/google.js)
    calendarUrl: get('PRO_GOOGLE_CALENDAR_URL', 'https://www.googleapis.com/calendar/v3'),
    // a Home panel bound to a Google sheet reads and appends rows with the person's own connection (lib/sheetPanels)
    sheetsUrl: get('PRO_GOOGLE_SHEETS_URL', 'https://sheets.googleapis.com/v4'),
    // the agent's Drive tools (lib/google.js · mcp/connectors/google.js): the person's own Drive, with their own connection
    driveUrl: get('PRO_GOOGLE_DRIVE_URL', 'https://www.googleapis.com/drive/v3'),
    driveUploadUrl: get('PRO_GOOGLE_DRIVE_UPLOAD_URL', 'https://www.googleapis.com/upload/drive/v3'),
  },
  // a shared YouTube Data API v3 key, used after the person's own (mcp/connectors/youtube.js)
  youtubeApiKey: get('PRO_YOUTUBE_API_KEY', ''),
  // Vault KEKs (32 bytes, base64), never stored in the database. Either PRO_VAULT_KEK (current) plus
  // PRO_VAULT_KEK_RETIRED (comma-separated older keys), or a 0600 keyring file created on first run
  // (importing the single-key server/.vault-kek of earlier versions).
  vaultKek: get('PRO_VAULT_KEK'),
  vaultKekRetired: (get('PRO_VAULT_KEK_RETIRED') || '').split(',').map((s) => s.trim()).filter(Boolean),
  vaultKeyringFile: get('PRO_VAULT_KEYRING', path.join(here, '.vault-keyring.json')),
  vaultKekFile: path.join(here, '.vault-kek'),
  mailPollSeconds: Number(get('PRO_MAIL_POLL_SECONDS', 300)),
  // the address(es) this installation's auth server sends its sign-in mail from (comma separated; the Compose install: its
  // SMTP_ADMIN_EMAIL): a browser task never types in a code from such a mail (lib/mailCode.js pickCode ownSenders). Empty: none.
  authMailFrom: String(get('PRO_AUTH_MAIL_FROM', '')).split(',').map((s) => s.trim()).filter(Boolean),
  // pg_cron fires schedules by calling back into this server through pg_net.
  cronCallbackBase: get('PRO_CRON_CALLBACK', 'http://host.docker.internal:8787'),
  // 'server': this server checks the schedules every minute instead (lib/scheduler.js)
  cronMode: get('PRO_CRON_MODE', 'pg_cron') === 'server' ? 'server' : 'pg_cron',
  cronSecret: get('PRO_CRON_SECRET', 'pgpt-pro-cron'),
}

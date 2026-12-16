'use strict'
// The Process GPT tools the desktop app gives its person's own CLI in a chat run (design docs/local-agents/design.md §13 — the user's
// request 2026-11-27: 「채팅의 대화로 로컬 에이전트를 선택하여 내 pc 에 있는 스킬중 어떤 스킬을 등록해줘라고 하면 서버에 스킬을 등록한다」
// · 「폴더 등록 또한 채팅으로 시킬 수 있겠지」). The CLI reads these descriptions and decides by itself when a tool fits what the person
// asked — nothing here or in the app reads the person's words.
// What the tools do is the app's (runner/tools.js): they read this computer's files themselves (the model never carries a file's
// content), leave out what a champion folder leaves out, and only PROPOSE — the server shows a confirmation card in the chat and nothing
// is registered or uploaded until the person presses its button.
// One list for the stdio server (mcp/server.js — what the CLI is told) and the runner (what it accepts).

const SERVER_NAME = 'process_gpt_lite'
const VERSION = '0.2.8'

const PATH_HINT = 'An absolute path, a path starting with ~/ (the home folder), or a path relative to your current working folder. ' +
  'Pass the folder itself (or its SKILL.md for a skill). Use exactly what the person named or what a list tool returned.'

const TOOLS = [
  {
    name: 'lite_list_pc_skills',
    description: 'List the agent skills on this computer that could be registered on Process GPT Lite: Claude Code\'s own skills ' +
      '(~/.claude/skills), Codex\'s (~/.codex/skills, ~/.agents/skills) and the current working folder\'s (.claude/skills). Each has a name, ' +
      'its description (from SKILL.md) and its path. Give `under` to look in a folder the person named instead. Read-only: nothing is sent. ' +
      'Use it to find which skill the person means before proposing it with lite_propose_skill.',
    inputSchema: {
      type: 'object',
      properties: { under: { type: 'string', description: `Optional: a folder to look in for skills (its own SKILL.md, or */SKILL.md one level down). ${PATH_HINT}` } },
      additionalProperties: false,
    },
  },
  {
    name: 'lite_list_my_skills',
    description: 'List the skills already on the person\'s Process GPT Lite server that they can use: their own private skills (mine) and ' +
      'the company\'s. Read-only. Use it to see whether a skill with that name is already there before proposing one.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'lite_propose_skill',
    description: 'Propose registering a skill folder of this computer (a folder with a SKILL.md) as a skill on the person\'s Process GPT Lite ' +
      'server. The desktop app reads the folder itself — do not read, summarise or paste its files. It leaves out secrets, personal settings, ' +
      'links and large files, and shows the person a card 「스킬을 등록할까요?」 (Register this skill?) in this chat: what goes up, what was ' +
      'left out, any run settings (hooks, allowed tools) and where it goes (their own skills, or the company\'s when they may). NOTHING is ' +
      'registered until the person presses 「등록」 (Register) on that card. After calling it, tell the person to check the card and stop — ' +
      'do not call it again for the same skill, and do not try to register it any other way.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: `The skill's folder. ${PATH_HINT}` },
        name: { type: 'string', description: 'Optional: the name to register it under, when the person gave one (default: the name in its SKILL.md, else the folder\'s name).' },
        scope: { type: 'string', enum: ['mine', 'company'], description: 'Where the person wants it: "mine" (only them — the default) or "company" (everyone in the company; the card offers it only to people who may). The person still chooses on the card.' },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'lite_list_my_folders',
    description: 'List the shared folders on the person\'s Process GPT Lite server that they are a member of (name, their role, the agent assets ' +
      'found in each). Read-only. Use it to say what is already there before proposing a folder.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'lite_propose_folder',
    description: 'Propose uploading a folder of this computer to the person\'s Process GPT Lite server as a shared folder — the same as 「내 PC ' +
      '폴더 올리기」 (Upload a folder from my PC) in the app. The desktop app reads the folder itself — do not read or list its files for this. ' +
      'It leaves out secrets, personal settings, large files, links and git control files, finds the agent assets in it (skills, commands, ' +
      'instructions), and shows the person a card 「폴더를 올릴까요?」 (Upload this folder?) in this chat with that preview. NOTHING is ' +
      'uploaded until the person presses 「올리기」 (Upload) on that card. After calling it, tell the person to check the card and stop — do ' +
      'not call it again for the same folder.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: `The folder to upload. ${PATH_HINT}` },
        name: { type: 'string', description: 'Optional: the shared folder\'s name, when the person gave one (default: the folder\'s own name). The person can change it on the card.' },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
]
const NAMES = TOOLS.map((t) => t.name)

// The app's browser (change local-agent-browser-mcp, 2026-12-14 — the person: 「일렉트론 모드에서 클로드 코드를 실행했을 때 브라우저를 접근을
// 못한다 … MCP 로 이걸 얘가 제공해 주면 되거든」). Only when the server says the run may (job.tools.browser — the server that runs the browser
// tasks: server/lib/localAgents/pcBrowser.js): the CLI drives a browser task one action at a time, as the task's model. The task runs where the
// person's browser tasks run (this PC's app browser by its 「브라우저 작업」 setting, else the server's), its card in the chat shows the live
// screen (「이 PC에서 보기」 · 「직접 제어」), saved sign-ins are filled and never shown, and what buys, pays, sends, shares, deletes or types on a
// site the person did not name waits for their approval on that card.
const BROWSER_NOTE = 'The browser is the person\'s own Process GPT Lite browser (signed in as them where they signed in before). A task card ' +
  'in their chat shows its live screen; they can watch it, open it on this PC (「이 PC에서 보기」) and take over (「직접 제어」). Buying or paying, ' +
  'sending or sharing with other people, deleting, and typing on a site the person\'s words to you do not name wait for their approval on that ' +
  'card — your call waits too; if they say no, do not try another way. When their words name no site, it only reads public pages.'
const PAGE_NOTE = 'Answers with what came of the action and the page as read after it: its numbered elements (els — pass i to the other browser ' +
  'tools) and its text.'
const SHOT = { type: 'boolean', description: 'Also return a picture of the page (default: false; the read page is usually enough).' }
const BROWSER_TOOLS = [
  {
    name: 'browser_open',
    description: `Open a web address (http or https) in the app's browser — the first call starts this run's browser task, later calls go to ` +
      `another address in it. Use it whenever the person asks for work on a website (look something up in their account, fill a form, order, ` +
      `download) instead of saying you have no browser. ${BROWSER_NOTE} ${PAGE_NOTE} With a picture of the page by default.`,
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'The web address to open.' },
        purpose: { type: 'string', description: 'What you are doing in the browser, in a few words in the person\'s language (it titles the task card) — on the first call.' },
        screenshot: { type: 'boolean', description: 'Return a picture of the page (default: true).' },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'browser_look',
    description: 'Read the page now (its numbered elements and text, and a picture of it) without acting — or, while an action of yours is still ' +
      'under way (waiting for the person\'s approval on the card, or a slow page), wait for what came of it. Read-only.',
    inputSchema: { type: 'object', properties: { screenshot: { type: 'boolean', description: 'Return a picture of the page (default: true).' } }, additionalProperties: false },
  },
  {
    name: 'browser_click',
    description: `Press the element numbered i on the page as last read. ${PAGE_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        i: { type: 'number', description: 'The element\'s number (els[].i).' },
        file_name: { type: 'string', description: 'Only when this press downloads a file: what the file is, as the page names it, without an extension (the person gets it under this name).' },
        screenshot: SHOT,
      },
      required: ['i'],
      additionalProperties: false,
    },
  },
  {
    name: 'browser_type',
    description: `Type text into the element numbered i (never a password or card field — use browser_fill_saved). enter: press Enter after it. ${PAGE_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { i: { type: 'number' }, text: { type: 'string' }, enter: { type: 'boolean' }, screenshot: SHOT },
      required: ['i', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'browser_scroll',
    description: `Scroll the page by dy pixels (negative: up). To scroll a list or panel of its own, give i, an element inside it. ${PAGE_NOTE}`,
    inputSchema: { type: 'object', properties: { dy: { type: 'number' }, i: { type: 'number' }, screenshot: SHOT }, required: ['dy'], additionalProperties: false },
  },
  {
    name: 'browser_fill_saved',
    description: 'Fill the person\'s saved sign-in for this site into the field numbered i, from their Process GPT vault. You never see the ' +
      'value: the page shows the field only as filled. If none is saved the person is asked on the card; if several are, which one. Payment ' +
      `details are never filled from here — the person enters those themselves (browser_ask_person). field: username · password. ${PAGE_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { i: { type: 'number' }, field: { type: 'string', enum: ['username', 'password'] }, screenshot: SHOT },
      required: ['i', 'field'],
      additionalProperties: false,
    },
  },
  {
    name: 'browser_wait',
    description: 'Wait for slow work the page does by itself (something being generated, processed or uploaded): until until_text appears on it, ' +
      'gone_text is no longer on it, or the minutes run out. The words exactly as this page writes them. Not for what comes only after you act. ' +
      PAGE_NOTE,
    inputSchema: { type: 'object', properties: { minutes: { type: 'number' }, until_text: { type: 'string' }, gone_text: { type: 'string' }, screenshot: SHOT }, additionalProperties: false },
  },
  {
    name: 'browser_ask_person',
    description: 'Hand the page to the person: a sign-in only they can do, a check that they are human, or a step they must do themselves. The ' +
      'card asks them (they do it on this PC — 「이 PC에서 보기」 — or with 「직접 제어」) and this call answers when they are done. need: login · ' +
      `captcha · other; options: when they only have to pick one of a few choices. ${PAGE_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { reason: { type: 'string', description: 'What they need to do, in their language.' }, need: { type: 'string', enum: ['login', 'captcha', 'other'] }, options: { type: 'array', items: { type: 'string' } }, screenshot: SHOT },
      required: ['reason'],
      additionalProperties: false,
    },
  },
  {
    name: 'browser_ask_code',
    description: `A one-time value only the person has (a code sent by text message or mail, an OTP): the card asks them and it is typed into the field numbered i — you never see it. ${PAGE_NOTE}`,
    inputSchema: { type: 'object', properties: { i: { type: 'number' }, label: { type: 'string', description: 'What the code is, in their language.' }, screenshot: SHOT }, required: ['i', 'label'], additionalProperties: false },
  },
  {
    name: 'browser_save_pdf',
    description: 'Save the page now on screen as a PDF, as the site prints it. It reaches the person as a file card in the chat.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, additionalProperties: false },
  },
  {
    name: 'browser_done',
    description: 'End this run\'s browser task when the work in the browser is over: summary (in the person\'s language) goes on its card. The ' +
      'browser is let go; browser_open starts a new task later. It also ends by itself after a few minutes you do not use it.',
    inputSchema: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'], additionalProperties: false },
  },
]
const BROWSER_NAMES = BROWSER_TOOLS.map((t) => t.name)
// the ones that only read (allowed without asking even when the person's desktop setting asks every time — 「매번 묻기」)
const BROWSER_READS = ['browser_look']
// Claude Code's name for a tool of this server (its permission rules): mcp__<server>__<tool>
const claudeName = (tool) => `mcp__${SERVER_NAME}__${tool}`

module.exports = { SERVER_NAME, VERSION, TOOLS, NAMES, BROWSER_TOOLS, BROWSER_NAMES, BROWSER_READS, claudeName }

import { z } from 'zod'
import * as g from '../../lib/google.js'
import { getSecret } from '../../lib/vault.js'
import { config } from '../../config.js'
import { L, langOf, withLang } from '../../lib/lang.js'
import * as DW from '../../lib/driveWrite.js'
import * as GF from '../../lib/gmailFiles.js'

// the connection holds one of these scopes (short names of https://www.googleapis.com/auth/<name>), as whole scopes: drive.file — making
// files — is not reading the Drive
const has = (sec, names) => {
  const granted = new Set(String(sec?.scope || '').split(/\s+/).filter(Boolean))
  return [].concat(names).some((n) => granted.has(`https://www.googleapis.com/auth/${n}`))
}
// the Drive tools that write (lib/driveWrite.js): always listed — a connection that may not upload yet is offered 「Drive 에 올리기 허용」
// in the chat when they are called, instead of the tool not being there
const WRITES = new Set(['drive_upload', 'drive_create_folder'])
const inTheirLang = async (userId, fn) => withLang(await langOf(userId).catch(() => 'ko'), fn)
const person = (userId, ctx) => ({ id: userId, email: ctx?.user?.email || '' })
// Drive's refusal said plainly (lib/google.js driveRefusal): the connected Google account against the signed-in one (ctx.user —
// the caller's JWT), the Drive API off in the company's Google Cloud project
const drive = (fn) => async (u, a, ctx) => {
  try { return await fn(u, a) } catch (e) {
    if (!e?.googleStatus) throw e
    const sec = await getSecret(u, 'oauth', config.google.vaultSite).catch(() => null)
    throw g.driveRefusal(e, { connected: sec?.username, login: ctx?.user?.email })
  }
}

// Whose account these tools are (2026-12-03 production, M-1203-07: after drive_read could not read two old Word files, the agent tried a Drive
// tool from the company's own MCP list — drive_download_file, the company's account — which failed twice; the person: 「회사계정이 아닌
// 본인계정으로」). The reading tools say so, for the agent to take them first for the person's own mail and files.
const OWN = 'These tools act as this person\'s OWN Google account — the one they connected to Process GPT Lite — not a company or shared service account. '
  + 'For this person\'s own mail, attachments and Drive files, use them before any other Drive or Gmail tool in your list: a Drive tool the company added runs as the company\'s account and may not see this person\'s files. '

export const google = {
  name: 'google',
  title: 'Google (Gmail·캘린더·Drive)',
  // a call before Google is connected: the one tap that connects it with the signed-in account (src/googleConnect.js connectAsLogin)
  // (a Drive upload or new folder: the button goes up in the chat of the turn that called — lib/driveWrite.js refuse)
  // (a sentence for every other tool; a promise of the refusal's data for those two)
  notConnected: (tool, ctx) => (WRITES.has(tool) && ctx?.user
    ? inTheirLang(ctx.user.id, () => DW.refuse(person(ctx.user.id, ctx), ctx, 'not_connected')).then((e) => JSON.stringify(e.detail, null, 1))
    : google.notConnectedText()),
  notConnectedText: () => L('Google 이 연결되지 않았어요. Lite 로그인은 누구인지만 알려 주고 Gmail · Drive 권한은 주지 않아요. 설정 › 계정의 「Google 연결(로그인한 계정으로)」을 한 번 누르면 로그인한 계정으로 연결돼요. 연결한 뒤 다시 시도하세요.',
    'Google is not connected. Signing in to Lite says who you are but gives no Gmail or Drive access. Press "Connect Google (signed-in account)" once in Settings › Accounts to connect the account you signed in with, then try again.'),
  // (the connection, read once for a request's whole tool list — mcp/connectors.js buildServer passes it to connected and allowed)
  load: (userId) => getSecret(userId, 'oauth', config.google.vaultSite),
  connected: async (userId, sec) => {
    if (sec === undefined) sec = await google.load(userId)
    return !!sec?.refresh_token || !!sec?.access_token
  },
  // tools whose scope the user has not granted are hidden instead of failing at call time
  scopes: {
    calendar_create_event: 'calendar.events', calendar_update_event: 'calendar.events',
    gmail_draft: 'gmail.compose', drive_search: ['drive', 'drive.readonly'], drive_read: ['drive', 'drive.readonly'], drive_list: ['drive', 'drive.readonly'],
  },
  allowed: async (userId, tool, sec) => {
    const need = google.scopes[tool]
    if (!need) return true
    return has(sec === undefined ? await google.load(userId) : sec, need)
  },
  tools: [
    {
      name: 'calendar_find_events',
      description: 'Find events in the user\'s Google Calendar between timeMin and timeMax (ISO dates or datetimes), optionally matching text q. Use before creating events to avoid duplicates.',
      input: { timeMin: z.string(), timeMax: z.string(), q: z.string().optional() },
      run: (u, a) => g.calendarList(u, a),
    },
    {
      name: 'calendar_create_event',
      description: 'Create a Google Calendar event. start is YYYY-MM-DD for all-day, or an ISO datetime with offset (e.g. 2026-11-10T22:30:00+09:00).',
      input: { summary: z.string(), start: z.string(), durationMin: z.number().int().optional(), description: z.string().optional(), location: z.string().optional() },
      run: (u, a) => g.calendarCreate(u, a),
    },
    {
      name: 'calendar_update_event',
      description: 'Update fields of an existing calendar event by id.',
      input: { eventId: z.string(), summary: z.string().optional(), start: z.string().optional(), durationMin: z.number().int().optional(), description: z.string().optional(), location: z.string().optional() },
      run: (u, a) => g.calendarUpdate(u, a),
    },
    {
      name: 'gmail_search',
      description: OWN + 'Search the user\'s Gmail with Gmail query syntax (e.g. "from:x newer_than:7d"). Returns sender, subject, date, snippet.',
      input: { query: z.string(), max: z.number().int().max(30).optional() },
      run: (u, a) => g.gmailSearch(u, a),
    },
    {
      name: 'gmail_read',
      description: OWN + 'Read one Gmail message by id: its plain-text body and the files attached to it (attachments: attachmentId, name, mimeType, size — no file data). '
        + 'Read an attachment\'s text with gmail_attachment_read; take the file itself into this conversation with gmail_attachment_save. '
        + 'A browser task (browser_task) is not signed in to this person\'s Google, so it cannot open their Gmail or Drive: never use one for their mail, its attachments or their Drive files.',
      input: { id: z.string() },
      run: (u, a) => g.gmailRead(u, a),
    },
    {
      name: 'gmail_attachment_read',
      description: OWN + 'Read the text of one attachment of a Gmail message, as the person (their own Google connection) — messageId and attachmentId as gmail_read returned them. '
        + 'Word, Excel and PowerPoint files (.docx, .xlsx, .pptx, and the old Word 97-2003 .doc, Excel .xls and PowerPoint .ppt), PDF, Hangul .hwpx and text files come back as their text, '
        + 'as drive_read reads them. The result says when a file is too large, has no readable text or is locked with a password (too_big, no_text, encrypted).',
      input: { messageId: z.string(), attachmentId: z.string() },
      run: (u, a) => g.gmailAttachmentRead(u, a),
    },
    {
      name: 'gmail_attachment_save',
      description: 'Take one attachment of a Gmail message into this conversation as a file, when the file itself is needed: to edit or convert it, to start a new document from it, '
        + 'or to put it in Drive (drive_upload file), a shared folder (folder_put files) or a site (browser_task files). messageId and attachmentId as gmail_read returned them. '
        + 'The file goes up in this chat as a private file card (only this person sees it) and is given to you: path (a file in your workspace) or url (a private address, open for 30 minutes — download it into your workspace). '
        + 'To only read what it says, use gmail_attachment_read.',
      input: { messageId: z.string(), attachmentId: z.string() },
      run: (u, a, ctx = {}) => inTheirLang(u, () => GF.saveAttachment(person(u, ctx), a, ctx)),
    },
    {
      name: 'gmail_draft',
      description: 'Create a Gmail draft (never sends). The user reviews and sends it.',
      input: { to: z.string(), subject: z.string(), body: z.string() },
      run: (u, a) => g.gmailDraft(u, a),
    },
    {
      name: 'drive_search',
      description: OWN + 'Search the user\'s Google Drive — My Drive, files shared with them and the shared drives they belong to — by file name and by contents. '
        + 'query is a few words (split on spaces). Files with every word in the name or the text and files with only some of the words are both looked for; '
        + 'files with more of the words in the name come first, and each result says words_in_name and all_words (match: all_words, mixed, any_word or none). '
        + 'Drive matches a name from the start of its words and the contents by whole words, so use short base words without particles or endings '
        + '(자료를 → 자료), and try compound words split apart as well (교육과정 → 교육 과정). '
        + 'Each result has id, name, mimeType, modifiedTime, webViewLink, owner or shared drive, and folder. '
        + 'If nothing fits, search again with fewer or other words before saying the file is not there. Read a result with drive_read. '
        + 'A browser task (browser_task) is not signed in to this person\'s Google, so it cannot open their Drive or Gmail: never use one to read their Drive files.',
      input: { query: z.string(), max: z.number().int().max(30).optional() },
      run: drive((u, a) => g.driveSearch(u, a)),
    },
    {
      name: 'drive_read',
      description: OWN + 'Read the text of a Drive file by id (also in shared drives): Google Docs and Slides as text, Sheets as CSV, '
        + 'and uploaded PowerPoint, Word, Excel, PDF and Hangul files (.pptx, .docx, .xlsx, the old .ppt, .doc and .xls, .pdf, .hwpx) as their extracted text — a slide deck\'s slides in order. '
        + 'The result says when a file is too large, has no readable text or is locked with a password (too_big, no_text, encrypted).',
      input: { fileId: z.string() },
      run: drive((u, a) => g.driveRead(u, a)),
    },
    {
      name: 'drive_list',
      description: OWN + 'List what is in one folder of the user\'s own Google Drive: folderId is a folder\'s id (from drive_search, drive_list or drive_create_folder); leave it out for the top of My Drive. '
        + 'Folders come first, then files by name; each has id, name, mimeType, modifiedTime, webViewLink, and folder: true for a folder. Use it to find the folder to upload into.',
      input: { folderId: z.string().optional(), max: z.number().int().max(100).optional() },
      run: drive((u, a) => g.driveList(u, a)),
    },
    {
      name: 'drive_upload',
      description: 'Upload one file to the user\'s OWN Google Drive — the Google account this person connected to Process GPT Lite, with their own storage. '
        + 'This is not a company or shared service account. Use it when the person asks for their own Drive (내 드라이브, my Drive) — also when another Drive tool refused that request (no storage quota, a service account, no permission) — '
        + 'never to put a file meant for a company or shared Drive into the person\'s own one. '
        + 'Give either file — the name of a file of this conversation (a file you made, also earlier in this answer; a file the person posted; a file of the room\'s folder), or its path in your workspace — '
        + 'or content (text to save) with name. name renames the uploaded file; folderId puts it in that Drive folder (an id from drive_list, drive_search or drive_create_folder), else at the top of My Drive. At most 50 MB. '
        + 'Returns id, name, webViewLink and the account it went to: give the person the link. '
        + 'If the result says the upload is not allowed yet (drive_upload_not_allowed, google_not_connected), a button was put in the chat: tell the person to press it and do not call again before they have.',
      input: { file: z.string().optional().describe('Name (or workspace path) of a file of this conversation'), content: z.string().optional().describe('Text to save as a file, instead of file'),
        name: z.string().optional().describe('The file name in Drive (required with content)'), folderId: z.string().optional().describe('The Drive folder to put it in; none: the top of My Drive'),
        mimeType: z.string().optional() },
      run: (u, a, ctx = {}) => inTheirLang(u, () => DW.upload(person(u, ctx), a, ctx)),
    },
    {
      name: 'drive_create_folder',
      description: 'Make a new folder in the user\'s OWN Google Drive (the account this person connected). name is the folder\'s name; folderId is the parent folder\'s id (none: the top of My Drive). '
        + 'Returns id, name and webViewLink; upload into it with drive_upload folderId. '
        + 'If the result says it is not allowed yet (drive_upload_not_allowed, google_not_connected), a button was put in the chat: tell the person to press it and do not call again before they have.',
      input: { name: z.string(), folderId: z.string().optional() },
      run: (u, a, ctx = {}) => inTheirLang(u, () => DW.createFolder(person(u, ctx), a, ctx)),
    },
  ],
}

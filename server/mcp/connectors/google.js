import { z } from 'zod'
import * as g from '../../lib/google.js'
import { getSecret } from '../../lib/vault.js'
import { config } from '../../config.js'
import { L } from '../../lib/lang.js'

const has = (sec, scope) => String(sec?.scope || '').includes(scope)
// Drive's refusal said plainly (lib/google.js driveRefusal): the connected Google account against the signed-in one (ctx.user —
// the caller's JWT), the Drive API off in the company's Google Cloud project
const drive = (fn) => async (u, a, ctx) => {
  try { return await fn(u, a) } catch (e) {
    if (!e?.googleStatus) throw e
    const sec = await getSecret(u, 'oauth', config.google.vaultSite).catch(() => null)
    throw g.driveRefusal(e, { connected: sec?.username, login: ctx?.user?.email })
  }
}

export const google = {
  name: 'google',
  title: 'Google (Gmail·캘린더·Drive)',
  // a call before Google is connected: the one tap that connects it with the signed-in account (src/googleConnect.js connectAsLogin)
  notConnected: () => L('Google 이 연결되지 않았어요. Lite 로그인은 누구인지만 알려 주고 Gmail · Drive 권한은 주지 않아요. 설정 › 계정의 「Google 연결(로그인한 계정으로)」을 한 번 누르면 로그인한 계정으로 연결돼요. 연결한 뒤 다시 시도하세요.',
    'Google is not connected. Signing in to Lite says who you are but gives no Gmail or Drive access. Press "Connect Google (signed-in account)" once in Settings › Accounts to connect the account you signed in with, then try again.'),
  connected: async (userId) => {
    const sec = await getSecret(userId, 'oauth', config.google.vaultSite)
    return !!sec?.refresh_token || !!sec?.access_token
  },
  // tools whose scope the user has not granted are hidden instead of failing at call time
  scopes: {
    calendar_create_event: 'calendar.events', calendar_update_event: 'calendar.events',
    gmail_draft: 'gmail.compose', drive_search: 'drive', drive_read: 'drive',
  },
  allowed: async (userId, tool) => {
    const need = google.scopes[tool]
    if (!need) return true
    return has(await getSecret(userId, 'oauth', config.google.vaultSite), need)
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
      description: 'Search the user\'s Gmail with Gmail query syntax (e.g. "from:x newer_than:7d"). Returns sender, subject, date, snippet.',
      input: { query: z.string(), max: z.number().int().max(30).optional() },
      run: (u, a) => g.gmailSearch(u, a),
    },
    {
      name: 'gmail_read',
      description: 'Read one Gmail message by id (plain text body).',
      input: { id: z.string() },
      run: (u, a) => g.gmailRead(u, a),
    },
    {
      name: 'gmail_draft',
      description: 'Create a Gmail draft (never sends). The user reviews and sends it.',
      input: { to: z.string(), subject: z.string(), body: z.string() },
      run: (u, a) => g.gmailDraft(u, a),
    },
    {
      name: 'drive_search',
      description: 'Search the user\'s Google Drive — My Drive, files shared with them and the shared drives they belong to — by file name and by contents. '
        + 'query is a few words (split on spaces). Files with every word in the name or the text and files with only some of the words are both looked for; '
        + 'files with more of the words in the name come first, and each result says words_in_name and all_words (match: all_words, mixed, any_word or none). '
        + 'Drive matches a name from the start of its words and the contents by whole words, so use short base words without particles or endings '
        + '(자료를 → 자료), and try compound words split apart as well (교육과정 → 교육 과정). '
        + 'Each result has id, name, mimeType, modifiedTime, webViewLink, owner or shared drive, and folder. '
        + 'If nothing fits, search again with fewer or other words before saying the file is not there. Read a result with drive_read.',
      input: { query: z.string(), max: z.number().int().max(30).optional() },
      run: drive((u, a) => g.driveSearch(u, a)),
    },
    {
      name: 'drive_read',
      description: 'Read the text of a Drive file by id (also in shared drives): Google Docs and Slides as text, Sheets as CSV, '
        + 'and uploaded PowerPoint, Word, Excel, PDF and Hangul files (.pptx, .docx, .xlsx, .pdf, .hwpx) as their extracted text — a slide deck\'s slides in order. '
        + 'The result says when a file is too large or has no readable text (too_big, no_text).',
      input: { fileId: z.string() },
      run: drive((u, a) => g.driveRead(u, a)),
    },
  ],
}

// The agent's writes to the person's own Google Drive (mcp/connectors/google.js drive_upload · drive_create_folder — 2026-11-30:
// 「lite 에서는 회사에서 설정한 공용 계정외에 사용자 자신의 구글 계정 연동된 구글 드라이브도 동작해야함」). A company's Drive tool that
// writes with a service account was refused for storage, and the agent told the person to ask an administrator; the person's own
// connection (the vault's, the one drive_search · drive_read use) is theirs to allow, in one tap.
//   - which file: a file of this conversation by its name or workspace path — a file the agent made (also earlier in this turn), one the
//     person posted, one in the room's folder or shared by a teammate (lib/browserFiles.js namedFiles: by identity only, never by meaning) —
//     or text given in the call. Its bytes come from where the person may read them (lib/browser.js localCopy: the workspace where this
//     server has it, else the stored copy — the agent's pods and this server share no disk).
//   - not allowed yet (the connection has no upload scope, or Google is not connected): nothing is sent to Google. The refusal is data
//     (e.detail — mcp/connectors.js sends it as it is) and a chip goes up in the chat of the turn that called: 「Drive 에 올리기 허용」
//     (go: 'google-connect', scopes: ['drive_upload'] — the same incremental consent as 「시트 쓰기 허용」, src/googleConnect.js
//     connectWithCare) or 「Google 연결(로그인한 계정으로)」; after Google's screen the person is back in that chat (lib/googleAccount.js backPath).
// deps (tests): grant — lib/sheetPanels/gsheet.js grantOf; who — lib/agentBrowser.js resolveCaller; thread — lib/store.js getThread;
// offered · post — the chat's rows; files — namedFiles; copy — localCopy; token — an access token instead of the vault's
import fs from 'node:fs'
import path from 'node:path'
import * as g from './google.js'
import { L } from './lang.js'
import { roomOf } from './provenance.js'

export const ALLOW_SCOPE = 'drive_upload'
const cut = (s, n = 200) => String(s ?? '').slice(0, n)
const extOf = (name) => { const m = /\.([a-z0-9]{1,8})$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : '' }
const fail = (message, code, extra = {}) => Object.assign(new Error(message), { code, detail: { error: code, message, ...extra } })

const real = {
  grant: async (userId, o) => (await import('./sheetPanels/gsheet.js')).grantOf(userId, o),
  who: async (userId, conv, email) => (await import('./agentBrowser.js')).resolveCaller(userId, conv, { email }),
  // (the person's own room, or a project they are a member of — lib/projectMembers.js turnThread)
  thread: async (userId, id) => (await import('./projectMembers.js')).turnThread(userId, id),
  // a chip of this kind already waiting under the person's last message in that chat: one button, not one per try
  offered: async (threadId, scopes) => {
    const { q } = await import('./supa.js')
    const [had] = await q(`select 1 from pro_messages where thread_id=$1 and kind='chip' and content->>'go'='google-connect'
      and coalesce(content->'scopes', '[]'::jsonb) = $2::jsonb
      and created_at > coalesce((select max(created_at) from pro_messages where thread_id=$1 and role='user'), 'epoch') limit 1`, [threadId, JSON.stringify(scopes)])
    return !!had
  },
  post: async (userId, threadId, content) => (await import('./store.js')).addMessage(userId, threadId, 'agent', 'chip', content),
  files: async (user, threadId, names, o) => (await import('./browserFiles.js')).namedFiles(user, threadId, names, o),
  copy: async (f, userId) => (await import('./browser.js')).localCopy(f, userId),
  mime: async (name) => (await import('./folders/service.js')).MIME[extOf(name)] || 'application/octet-stream',
}

// The chat of the agent turn that called (the same reading as a browser task's card): → { threadId, turn } — threadId null when the
// conversation is not one of this person's in Lite (Process GPT's own chat, someone else's)
// Only a chat the conversation is known to be (a live turn, a run, a thread of theirs it stands in): resolveCaller's guess — the
// newest working thread, or the main chat — is no chat of this call's when a conversation was named and found nowhere of theirs
// (Process GPT's own chat in another company, a room of nobody's): no button goes there and no file is looked up there. A call that
// names no conversation at all (a tenant line without X-Conversation-Id) keeps the guess.
const KNOWN = new Set(['turn', 'run', 'thread'])
export async function chatOf(user, ctx, d = real) {
  const who = await d.who(user.id, ctx.conv || null, user.email || '').catch((e) => { console.warn('[drive] whose chat', cut(e.message, 80)); return null })
  const sure = who && !who.refused && who.threadId && (!ctx.conv || KNOWN.has(who.how))
  return sure ? { threadId: who.threadId, turn: who.turn || null } : { threadId: null, turn: null }
}

// The button in the chat for what the connection lacks. why: 'not_connected' | 'no_upload_scope'. → true when the chat has it
async function offer(user, ctx, why, d, at = null) {
  const { threadId, turn } = at || await chatOf(user, ctx, d)
  if (!threadId) return false
  const scopes = why === 'no_upload_scope' ? [ALLOW_SCOPE] : []
  try {
    if (await d.offered(threadId, scopes)) return true
    // (filed with the conversation the turn is in, as the turn's other cards are — lib/mailOut.js propose)
    const where = turn?.conv && !String(turn.conv).startsWith('none:') ? String(turn.conv) : null
    const thread = where ? await d.thread(user.id, threadId) : null
    const tag = where ? (thread?.kind === 'chat' ? { context: { conversationId: where, action: 'aside' }, conv: where } : { conv: where }) : {}
    await d.post(user.id, threadId, { icon: 'refresh', go: 'google-connect', ...(scopes.length ? { scopes } : {}),
      text: scopes.length ? L('Drive 에 올리기 허용', 'Allow Drive uploads') : L('Google 연결(로그인한 계정으로)', 'Connect Google (signed-in account)'), ...tag })
    return true
  } catch (e) { console.warn('[drive] allow chip', cut(e.message, 80)); return false }
}

// The refusal the agent reads (and passes on): what is missing, whose it is to allow, and where the button is
function refusal(why, card) {
  const allow = why === 'no_upload_scope'
  const what = allow
    ? L('연결한 Google 계정에 Drive 에 파일을 올릴 권한이 아직 없어요. 이것은 그 사람 자신의 Google 연결에서 허용하는 권한이라, 회사 관리자에게 요청할 일이 아니에요.',
      "The connected Google account does not yet let Lite upload to Drive. That is a permission of the person's own Google connection: it is not something to ask a company administrator for.")
    : L('Google 이 연결되지 않았어요. Lite 로그인은 누구인지만 알려 주고 Drive 권한은 주지 않아요.', 'Google is not connected. Signing in to Lite says who the person is but gives no Drive access.')
  const how = card
    ? (allow ? L('채팅에 「Drive 에 올리기 허용」 단추를 올려 두었어요. 그 단추를 누르면 Google 화면에서 한 번 허용하고 이 채팅으로 돌아와요. 사람에게 그 단추를 누르라고 알리고, 허용한 뒤 다시 요청하면 올리겠다고 말하세요. 그 전에는 이 도구를 다시 부르지 마세요.',
      'An "Allow Drive uploads" button is now in the chat. Pressing it opens Google\'s screen once and comes back to this chat. Tell the person to press it, and that you will upload when they ask again afterwards. Do not call this tool again before that.')
      : L('채팅에 「Google 연결(로그인한 계정으로)」 단추를 올려 두었어요. 사람에게 그 단추를 누르라고 알리고, 연결한 뒤 다시 요청하면 올리겠다고 말하세요. 그 전에는 이 도구를 다시 부르지 마세요.',
        'A "Connect Google (signed-in account)" button is now in the chat. Tell the person to press it, and that you will upload when they ask again afterwards. Do not call this tool again before that.'))
    : (allow ? L('Process GPT Lite 의 설정 › 계정에서 Google 카드의 「Drive 에 올리기 허용」을 누르면 돼요. 사람에게 그렇게 알리세요.',
      'Pressing "Allow Drive uploads" on the Google card in Process GPT Lite\'s Settings › Accounts allows it. Tell the person so.')
      : L('Process GPT Lite 의 설정 › 계정에서 「Google 연결(로그인한 계정으로)」을 누르면 돼요. 사람에게 그렇게 알리세요.',
        'Pressing "Connect Google (signed-in account)" in Process GPT Lite\'s Settings › Accounts connects it. Tell the person so.'))
  const code = allow ? 'drive_upload_not_allowed' : 'google_not_connected'
  return fail(`${what} ${how}`, code, { missing: allow ? ALLOW_SCOPE : 'google', allowed_by: 'the person (their own Google connection)', button_in_chat: card, how_to_fix: how })
}
export async function refuse(user, ctx, why, deps = {}, at = null) {
  const d = { ...real, ...deps }
  return refusal(why, await offer(user, ctx, why, d, at))
}

// Before anything is read or sent: the person's connection lets Lite write to their Drive — else the refusal above (thrown)
async function allowed(user, ctx, d, at = null) {
  const grant = await d.grant(user.id, { loginEmail: user.email || '' })
  if (!grant.connected) throw await refuse(user, ctx, 'not_connected', d, at)
  if (!grant.upload) throw await refuse(user, ctx, 'no_upload_scope', d, at)
  return grant
}
// Google's own refusal, said plainly (lib/google.js driveRefusal); a token whose scope Google finds short gets the same button
async function refused(e, user, ctx, grant, d, { parentId = '', at = null } = {}) {
  // (the 「Drive 에 올리기 허용」 connection taken back at Google — its refresh refused, lib/mail.js driveFileToken: the same button again)
  if (e?.code === 'drive_upload_scope' && !e.googleStatus) return refuse(user, ctx, 'no_upload_scope', d, at)
  if (!e?.googleStatus) return e
  const r = g.driveRefusal(e, { connected: grant.email, login: user.email || '', write: true, parentId })
  // (a connection that already holds the upload scope is not sent to the same button again: Google's refusal is said as it is)
  return r.code === 'drive_upload_scope' && (!grant.upload || r.tokenScope) ? refuse(user, ctx, 'no_upload_scope', d, at) : r
}

// A room-folder path (/workspace/.bpmn/<room>/…) is this conversation's only when <room> is the calling turn's own room
export function inOwnRoom(c, turn) {
  const m = /^\/workspace\/\.bpmn\/([^/]+)\//.exec(String(c?.src?.path || ''))
  if (!m || c.from !== 'artifact') return true
  const own = roomOf(turn?.conv)
  return !!own && own === `/workspace/.bpmn/${m[1]}`
}

// drive_create_folder → { id, name, mimeType, webViewLink }
export async function createFolder(user, { name, folderId } = {}, ctx = {}, deps = {}) {
  const d = { ...real, ...deps }
  const grant = await allowed(user, ctx, d)
  try { return await g.driveCreateFolder(user.id, { name, parentId: folderId || '' }, { token: d.token }) } catch (e) { throw await refused(e, user, ctx, grant, d, { parentId: folderId || '' }) }
}

// drive_upload: { file | content + name, name?, folderId?, mimeType? } → { id, name, mimeType, webViewLink, size, account }
export async function upload(user, { file, content, name, folderId, mimeType } = {}, ctx = {}, deps = {}) {
  const d = { ...real, ...deps }
  const asked = String(file || '').trim()
  const text = typeof content === 'string' ? content : null
  if (!!asked === (text !== null)) throw fail(L('file(이 대화의 파일 이름) 과 content(글) 가운데 하나만 주세요.', 'Give exactly one of file (the name of a file of this conversation) and content (text).'), 'drive_bad_call')
  if (text !== null && !String(name || '').trim()) throw fail(L('content 를 올릴 때는 name(파일 이름)을 주세요.', 'Give a name (the file name) with content.'), 'drive_bad_call')
  const at = await chatOf(user, ctx, d)
  const grant = await allowed(user, ctx, d, at)
  let bytes, as = String(name || '').trim()
  if (text !== null) bytes = Buffer.from(text, 'utf8')
  else {
    if (!at.threadId) throw fail(L('이 대화의 파일을 찾을 수 없어요(Process GPT Lite 의 채팅이 아니에요). 글이라면 content 로 올려 주세요.', "This conversation's files can't be looked up (it is not a chat in Process GPT Lite). If it is text, upload it with content."), 'drive_no_chat')
    const named = await d.files({ id: user.id }, at.threadId, [asked], { turn: at.turn })
    if (named.ambiguous?.length) throw fail(L(`「${cut(asked)}」(이)라는 파일이 여럿이라 올리지 않았어요. 경로(path)로 하나를 골라 다시 부르세요.`, `Several files are named "${cut(asked)}", so nothing was uploaded. Call again with the path of one.`), 'drive_file_ambiguous', { options: named.ambiguous[0].options })
    const c = named.found?.[0]
    if (!c) throw fail(L(`이 대화에서 「${cut(asked)}」 파일을 찾지 못했어요. 이 대화의 파일 카드에 있는 이름이나, 이번 답에서 만든 파일의 작업 폴더 경로를 그대로 주세요.`, `No file "${cut(asked)}" was found in this conversation. Give the name on a file card of this conversation, or the workspace path of a file made in this answer, as it is.`), 'drive_file_not_found')
    // (a file the turn wrote is taken only from this conversation's own room folder — never another room's)
    if (c && !inOwnRoom(c, at.turn)) throw fail(L(`이 대화에서 「${cut(asked)}」 파일을 찾지 못했어요.`, `No file "${cut(asked)}" was found in this conversation.`), 'drive_file_not_found')
    if (c.size > g.DRIVE_UPLOAD.maxBytes) throw g.tooBigForDrive(c.size)
    const { asTaskFile } = await import('./browserFiles.js')
    let copy
    try { copy = await d.copy({ ...asTaskFile(c), origin: 'agent' }, user.id) } catch (e) {
      console.warn('[drive] file copy', cut(e.message, 120))
      throw fail(L(`「${cut(c.name)}」의 내용을 지금 가져오지 못했어요. 이번 답에서 방금 만든 파일이면 답을 마친 뒤(파일 카드가 올라온 뒤) 다시 요청하면 올릴 수 있어요.`, `The contents of "${cut(c.name)}" couldn't be fetched just now. If it was made in this answer, it can be uploaded once the answer is over (its file card is up) and the person asks again.`), 'drive_file_unreadable')
    }
    try {
      const st = await fs.promises.stat(copy.file)
      if (st.size > g.DRIVE_UPLOAD.maxBytes) throw g.tooBigForDrive(st.size)
      bytes = await fs.promises.readFile(copy.file)
    } finally { await copy.done?.() }
    as = as || c.name || path.posix.basename(asked)
  }
  const type = String(mimeType || '').trim() || (text !== null && !extOf(as) ? 'text/plain; charset=utf-8' : await d.mime(as))
  try {
    const out = await g.driveUpload(user.id, { name: as, bytes, mimeType: type, parentId: folderId || '' }, { token: d.token })
    console.log(`[drive] uploaded user=${String(user.id).slice(0, 8)} bytes=${bytes.length}${folderId ? ' in a folder' : ''}`)
    return { ...out, ...(grant.email ? { account: grant.email } : {}) }
  } catch (e) { throw await refused(e, user, ctx, grant, d, { parentId: folderId || '', at }) }
}

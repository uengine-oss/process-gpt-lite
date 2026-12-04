// gmail_attachment_save (mcp/connectors/google.js): one attachment of a Gmail message as a file of this conversation — for when the
// agent needs the file itself, not only its text (gmail_attachment_read): to edit or convert it, to start a new document from it, or to put
// it in Drive, a shared folder or a site (drive_upload · folder_put · browser_task take a file of the conversation by its name —
// lib/browserFiles.js namedFiles). 2026-12-03 production: the contract to renew was a .doc attached to an old mail, and the agent had no
// way to get it (it tried a browser task with no Google login, then stopped).
// The same rules as a mail card's attachment (lib/mailAttachments.js, spec mail-attachments) — the bytes come from the person's own mailbox
// (their Google connection, lib/google.js gmailAttachmentBytes) and are never put at a public address:
//   · a PRIVATE copy (lib/privateStore.js: gmail/<tenant>/<person>/<message>-<hash>/attachment.<ext>) and, in the chat of the turn that
//     called, a private file card of it (content.private — opened by a signed address, lib/fileCards.js; the editor's saves go beside it,
//     lib/mailAttachments.js savePrivateCard) — only this person sees it. The same file asked for again is the same card. The card names its
//     person (private.owner). A turn in a room someone else owns (a project this person is a member of — lib/projectMembers.js) never puts
//     it there, where the others are: it goes to the person's own main chat, and the agent says so.
//   · to the agent: its workspace when this server has it (/workspace/uploads/<person>/mail/<random>/<name> — what was handed over, never a
//     turn's output), else a signed address of the private copy for AGENT_TTL_S.
//   · the live turn of that chat (lib/agent.js turn.handed) learns the file's hash and path: however the agent saves or renames it, the
//     turn's end never makes a card — a public copy — of it (lib/agent.js privateCandidate).
// No attachment bytes or names are written to the log.
// deps (tests): bytes — gmailAttachmentBytes; who · thread — as lib/driveWrite.js chatOf; had · post — the chat's rows; put · exists ·
// signed — the private store; workspace — lib/mailAttachments.js toWorkspace
import crypto from 'node:crypto'
import path from 'node:path'
import { config } from '../config.js'
import { L } from './lang.js'
import * as g from './google.js'
import * as P from './privateStore.js'
import { chatOf } from './driveWrite.js'

const cut = (s, n = 120) => String(s ?? '').slice(0, n)
const fail = (message, code) => Object.assign(new Error(message), { code })
const TTL_S = 30 * 60
const KIND_BY_BYTES = (buf) => (buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) ? 'doc'
  : buf.subarray(0, 5).toString('latin1') === '%PDF-' ? 'pdf' : 'bin')
// a file name from a mail: one line, no folder, no control characters, at most 160 characters
export function fileName(raw, buf) {
  const n = path.basename(String(raw ?? '').normalize('NFC').replace(/[\\/]/g, '_')).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim()
  return n && n !== '.' && n !== '..' ? n.slice(0, 160) : `attachment.${KIND_BY_BYTES(buf)}`
}

// A type a browser would run or render as a page (HTML, SVG, XML, script, multipart) — what a sender wrote on their attachment, which the
// signed address would serve from the storage's origin (independent review 12-03): kept and served as plain bytes instead
const ACTIVE = new Set(['text/html', 'text/xml', 'application/xml', 'text/javascript', 'application/javascript', 'application/x-javascript', 'application/ecmascript',
  'text/ecmascript', 'text/xsl', 'application/x-shockwave-flash'])
export function servedType(t) {
  const base = String(t || '').split(';')[0].trim().toLowerCase()
  if (!/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(base)) return 'application/octet-stream'
  return ACTIVE.has(base) || base.endsWith('+xml') || base.startsWith('multipart/') ? 'application/octet-stream' : base
}

const real = {
  bytes: (userId, a, o) => g.gmailAttachmentBytes(userId, a, o),
  who: async (userId, conv, email) => (await import('./agentBrowser.js')).resolveCaller(userId, conv, { email }),
  had: async (threadId, key) => {
    const { q } = await import('./supa.js')
    const [m] = await q(`select * from pro_messages where thread_id=$1 and kind='file' and content->'private'->>'key'=$2 order by created_at desc limit 1`, [threadId, key])
    return m || null
  },
  // (the person's own room, or a project they are a member of — lib/projectMembers.js turnThread)
  thread: async (userId, id) => (await import('./projectMembers.js')).turnThread(userId, id),
  post: async (userId, threadId, content) => (await import('./store.js')).addMessage(userId, threadId, 'agent', 'file', content),
  main: async (userId) => (await import('./store.js')).mainThread(userId),
  exists: (key) => P.exists(key),
  put: (key, buf, type) => P.put(key, buf, type),
  signed: (key, s) => P.signedUrl(key, s),
  workspace: async (user, copy) => (await import('./mailAttachments.js')).toWorkspace(user, copy),
  type: async (name) => (await import('./folders/service.js')).MIME[P.extOf(name)] || 'application/octet-stream',
}

// → { saved, file, name, size, mimeType, subject, card, path | url, note }
export async function saveAttachment(user, { messageId, attachmentId } = {}, ctx = {}, deps = {}) {
  const d = { ...real, ...deps }
  const { message, meta, buf } = await d.bytes(user.id, { messageId, attachmentId }, { token: d.token })
  if (!buf) throw fail(L(`첨부가 너무 커서 받지 않았어요(최대 ${Math.round(g.DRIVE_READ.maxBytes / 1024 / 1024)}MB).`, `The attachment is too large to take (the limit is ${Math.round(g.DRIVE_READ.maxBytes / 1024 / 1024)} MB).`), 'gmail_too_big')
  if (!buf.length) throw fail(L('빈 첨부예요.', 'The attachment is empty.'), 'gmail_empty')
  const name = fileName(meta.name, buf)
  const sha = crypto.createHash('sha256').update(buf).digest('hex')
  const key = P.gmailKey({ tenant: config.tenantId, userId: user.id, messageId: message.messageId, sha }, name)
  // (the sender's type stays on the card; the copy is kept — and served by its signed address — as a type a browser does not run)
  const mailType = meta.mimeType && meta.mimeType !== 'application/octet-stream' ? meta.mimeType : await d.type(name)
  const type = servedType(mailType)
  if (!(await d.exists(key).catch(() => false))) await d.put(key, buf, type)
  // the chat of the turn that called: a private card there (one per file), filed with the conversation the turn is in
  const at = await chatOf(user, ctx, d)
  let card = null
  // (a room someone else owns — a project shared with this person: the card goes to their own main chat instead, never where the others are)
  let aside = false
  if (at.threadId) {
    try {
      const thread = await d.thread(user.id, at.threadId)
      // (a room that is not this person's own — or could not be read just now, they may have just left it: their own main chat, never there)
      aside = !thread || !!thread.member || String(thread.user_id) !== String(user.id)
      const into = aside ? (await d.main(user.id))?.id : at.threadId
      card = into ? await d.had(into, key) : null
      if (into && !card) {
        const where = !aside && at.turn?.conv && !String(at.turn.conv).startsWith('none:') ? String(at.turn.conv) : null
        const tag = where ? (thread?.kind === 'chat' ? { context: { conversationId: where, action: 'aside' }, conv: where } : { conv: where }) : {}
        card = await d.post(user.id, into, { name, ext: P.extOf(name), size: buf.length, type, private: { key, owner: String(user.id) },
          gmailAtt: { messageId: message.messageId, name, mimeType: cut(mailType, 120), subject: cut(message.subject, 300), from: cut(message.from, 200) }, ...tag })
      }
    } catch (e) { console.warn('[gmail-att] card', e.code || e.name || 'error'); card = null }
  }
  // to the agent: its workspace (a path, no address at all), else the private copy's signed address
  const rel = await d.workspace(user, { name, buf }).catch((e) => { console.warn('[gmail-att] workspace', e.code || e.name || 'error'); return null })
  const handed = at.turn?.handed
  if (handed?.hashes) { handed.hashes.add(sha); if (rel) handed.paths.add(rel) }
  const url = rel ? null : await d.signed(key, TTL_S)
  const where = rel
    ? L(`작업 폴더의 ${rel} 에 두었어요 — 그 파일을 열어 쓰세요.`, `It is in your workspace at ${rel}: open that file.`)
    : L(`비공개 주소예요(${TTL_S / 60}분) — 작업 폴더로 내려받아 쓰세요.`, `A private address (${TTL_S / 60} minutes): download it into your workspace.`)
  const shown = card && aside
    ? L(`이 프로젝트는 여러 사람이 함께 보는 방이라, 「${name}」 파일 카드는 이 사람의 채팅에만 올려 두었어요(이 사람만 볼 수 있어요). 이 방에 내용을 옮기면 방 사람 모두가 보게 되니, 옮기기 전에 이 사람에게 물어보세요.`,
      `This project is a room several people share, so the file card "${name}" is in this person's own chat only (only they see it). Whatever you bring into this room everyone in it sees: ask this person before you put its content here.`)
    : card
    ? L(`이 대화에 「${name}」 파일 카드로 올려 두었어요(이 사람만 볼 수 있어요). drive_upload · folder_put · browser_task 에는 file(s) 로 이 이름을 주세요.`,
      `It is in this conversation as the file card "${name}" (only this person sees it). Give this name as the file for drive_upload, folder_put or browser_task.`)
    : L('이 대화에 파일 카드를 올릴 곳이 없어 나에게만 건넸어요.', 'There is no chat of this conversation to put a file card in: it was handed to you only.')
  return { saved: true, file: name, name, size: buf.length, mimeType: mailType, messageId: message.messageId, subject: message.subject, card: !!card,
    ...(rel ? { path: rel } : { url, expires_in_minutes: TTL_S / 60 }),
    note: `${where} ${shown} ${L('글만 읽으려면 gmail_attachment_read 를 쓰세요.', 'To only read its text, use gmail_attachment_read.')}` }
}

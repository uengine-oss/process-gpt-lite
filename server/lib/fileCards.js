// A file card for a file the agent left in the tenant workspace but outside a conversation folder
// (e.g. /workspace/메모.txt): there is no workroom to open it in, so opening it publishes a copy to
// storage for this user — the way the agent's documents are published (lib/office.js publish) — and
// the card keeps the link (the editor for documents, a download for anything else).
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q, admin } from './supa.js'
import { publish, extOf, editable } from './office.js'
import { workspaceHostPath } from './missions.js'
import { fetchRoomFile } from './roomStore.js'
import { updateMessage } from './store.js'
import { privateOwnerOf } from './privateStore.js'
import { L } from './lang.js'

// plain text opens as text in the browser (markup too — never rendered from the storage origin)
const TEXT = new Set(['txt', 'md', 'markdown', 'log', 'json', 'csv', 'tsv', 'yaml', 'yml', 'xml', 'html', 'htm', 'js', 'ts', 'py', 'sh', 'sql', 'css'])
// (sound and video keep their own type so phones play them in place — iOS Safari will not play octet-stream)
const MEDIA = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', mp4: 'video/mp4', webm: 'video/webm' }
async function publishPlain(userId, buf, name) {
  const ext = extOf(name).replace(/[^a-z0-9]/g, '') || 'bin'
  const key = `pgpt-pro/${userId}/ws/${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32)}.${ext}`
  const type = TEXT.has(ext) ? 'text/plain; charset=utf-8' : MEDIA[ext] || 'application/octet-stream'
  const { error } = await admin.storage.from('files').upload(key, buf, { contentType: type, upsert: true })
  if (error) throw error
  return { name, url: `${config.supabaseUrl}/storage/v1/object/public/files/${key}`, ext }
}

const err = (status, message) => Object.assign(new Error(message), { status })
const MAX = 50 * 1024 * 1024

// Which file card this person may open or save: a private card that names its person (a mail's or a Gmail attachment, a page a browser task
// printed — lib/privateStore.js privateOwnerOf) only by that person, while they are in its room (its owner, or an accepted member of a
// project shared with others — lib/projectMembers.js); any other card by its room's owner, as always → the card's row, or null
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function cardFor(user, msgId) {
  if (!user?.id || !UUID.test(String(msgId || ''))) return null
  const [m] = await q(`select m.*, t.user_id::text as room_owner from pro_messages m join pro_threads t on t.id=m.thread_id
                       where m.id=$1 and m.kind='file'`, [msgId])
  if (!m) return null
  const { room_owner: owner, ...row } = m
  const person = row.content?.private?.key ? privateOwnerOf(row.content) : null
  if (!person) return String(owner) === String(user.id) ? row : null
  if (person !== String(user.id).toLowerCase()) return null
  if (String(owner) === String(user.id)) return row
  const PM = await import('./projectMembers.js')
  return (await PM.projectFor(user.id, row.thread_id).catch(() => null)) ? row : null
}

export async function openFileCard(user, msgId) {
  const m = await cardFor(user, msgId)
  if (!m) throw err(404, L('파일 카드를 찾지 못했어요.', "I couldn't find the file card."))
  const c = m.content || {}
  if (c.url) return c
  // (a card whose own copy went once a shared folder held the same content — lib/storageCopies.js: that content from the folder, with this
  // person's own access to it, read only (officeDocOf: a folder that is not editable); never kept on the card)
  const filed = c.copyGone?.why === 'filed' ? c.filing?.filed : null
  if (filed?.slug && filed?.blob) {
    const S = await import('./folders/service.js')
    const G = await import('./folders/git.js')
    // (that folder in the trash — folders/trash.js: its content is read for a card of someone who was its member, privately, until the
    // card has its own copy again — a purge never goes before that)
    const trashed = await (await import('./folders/trash.js')).filedFromTrash(filed, user).catch(() => null)
    if (trashed) return { ...c, url: trashed.url, fromFolder: { slug: filed.slug, name: filed.name || '', path: trashed.path, trashed: true } }
    let folder
    try { ({ folder } = await S.access(filed.slug, user, 'viewer')) } catch (e) {
      throw err(e.status === 403 ? 403 : 410, e.status === 403
        ? L(`이 파일은 폴더 「${filed.name || filed.slug}」에 있어요. 그 폴더의 구성원만 열 수 있어요.`, `This file is in the folder "${filed.name || filed.slug}". Only its members can open it.`)
        : L(`폴더 「${filed.name || filed.slug}」를 찾지 못했어요.`, `The folder "${filed.name || filed.slug}" can't be found.`))
    }
    const at = folder.id === filed.folderId ? (await G.lsTree(folder.repo_path, folder.default_branch)).find((x) => x.sha === filed.blob) : null
    if (!at) throw err(410, L(`폴더 「${filed.name || filed.slug}」에 이 파일이 더 이상 없어요.`, `This file is no longer in the folder "${filed.name || filed.slug}".`))
    const pub = await S.publishBlob(folder, at.path, filed.blob, { private: await S.privateRef(folder, folder.default_branch).catch(() => false) })
    return { ...c, url: pub.url, fromFolder: { slug: folder.slug, name: folder.name, path: at.path },
      folder: { slug: folder.slug, name: folder.name, path: at.path, sha: filed.blob, editable: false } }
  }
  if (c.copyGone) throw err(410, L('이 파일은 받은 지 오래되어 저장소에서 지웠어요.', 'This file was removed from storage a while after it was received.'))
  // a private card (a mail's attachment, its edited copy — lib/mailAttachments.js): a signed address for this opening, never stored
  if (c.private?.key) return (await import('./mailAttachments.js')).openPrivateCard(c)
  const p = String(c.path || '')
  if (!p.startsWith('/workspace/') || p.split('/').includes('..')) throw err(400, L('작업 공간의 파일만 열 수 있어요.', 'Only files in the workspace can be opened.'))
  const name = c.name || path.basename(p)
  const host = await workspaceHostPath(p).catch(() => null)
  const root = await workspaceHostPath('/workspace').catch(() => null)
  if (!host || !root) {
    // the agent's pods are elsewhere: the room folder deepagents left in storage (lib/roomStore.js)
    const stored = await fetchRoomFile(p)
    if (!stored) throw err(404, L('파일이 작업 공간에 더 이상 없어요.', 'The file is no longer in the workspace.'))
    if (stored.buf.length > MAX) throw err(413, L('파일이 너무 커요(50MB 초과).', 'The file is too large (over 50 MB).'))
    const pub = editable(name) ? await publish(user.id, p) : await publishPlain(user.id, stored.buf, name)
    const u = await updateMessage(user.id, m.id, { url: pub.url, ext: pub.ext })
    return u?.content || { ...c, url: pub.url }
  }
  // a link may not lead outside the workspace
  const [real, realRoot] = await Promise.all([fs.realpath(host), fs.realpath(root)])
  if (real !== realRoot && !real.startsWith(realRoot + path.sep)) throw err(400, L('작업 공간 밖의 파일은 열 수 없어요.', "Files outside the workspace can't be opened."))
  const st = await fs.stat(real)
  if (!st.isFile()) throw err(404, L('파일이 아니에요.', "It isn't a file."))
  if (st.size > MAX) throw err(413, L('파일이 너무 커요(50MB 초과).', 'The file is too large (over 50 MB).'))
  // documents go the editor's way (lib/office.js publish); other files as they are
  const pub = editable(name) ? await publish(user.id, p) : await publishPlain(user.id, await fs.readFile(real), name)
  const u = await updateMessage(user.id, m.id, { url: pub.url, ext: pub.ext })
  return u?.content || { ...c, url: pub.url }
}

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
import { fetchRoomFile, roomFileInfo, roomPrefix, storageMissing } from './roomStore.js'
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

// Which file cards this person may open or save: a private card that names its person (a mail's or a Gmail attachment, a page a browser
// task printed — lib/privateStore.js privateOwnerOf) only by that person, while they are in its room (its owner, or an accepted member of a
// project shared with others — lib/projectMembers.js); any other card by its room's owner, as always. Many at once (the files of a room the
// person downloads together — lib/artifactsZip.js): one query for the cards, the project's people asked once a room → Map(id → the card's
// row) of the ones this person may open, the others left out. cardFor is the same rule for one card.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function cardsFor(user, msgIds = []) {
  const out = new Map()
  const ids = [...new Set((msgIds || []).map((x) => String(x || '').toLowerCase()).filter((x) => UUID.test(x)))]
  if (!user?.id || !ids.length) return out
  const rows = await q(`select m.*, t.user_id::text as room_owner from pro_messages m join pro_threads t on t.id=m.thread_id
                        where m.id = any($1::uuid[]) and m.kind='file'`, [ids])
  const rooms = new Map()
  const inRoom = (threadId) => {
    if (!rooms.has(threadId)) rooms.set(threadId, import('./projectMembers.js').then((PM) => PM.projectFor(user.id, threadId)).then((x) => !!x, () => false))
    return rooms.get(threadId)
  }
  for (const m of rows) {
    const { room_owner: owner, ...row } = m
    const mine = String(owner) === String(user.id)
    const person = row.content?.private?.key ? privateOwnerOf(row.content) : null
    let ok
    // (a card of a file in a project's folder: every person of the project opens it — read where it is, with their own access to that folder)
    // (…and a long video someone put in the room: it has no address of its own to play from — the room's people ask for one here)
    if (!person && (row.content?.projectFile || row.content?.video?.upload) && !mine) ok = await inRoom(String(row.thread_id))
    else if (!person) ok = mine
    else if (person !== String(user.id).toLowerCase()) ok = false
    else ok = mine || (await inRoom(String(row.thread_id)))
    if (ok) out.set(String(row.id).toLowerCase(), row)
  }
  return out
}
export async function cardFor(user, msgId) {
  if (!user?.id || !UUID.test(String(msgId || ''))) return null
  return (await cardsFor(user, [msgId])).get(String(msgId).toLowerCase()) || null
}

export async function openFileCard(user, msgId, { preferRoom = false } = {}) {
  const m = await cardFor(user, msgId)
  if (!m) throw err(404, L('파일 카드를 찾지 못했어요.', "I couldn't find the file card."))
  const c = m.content || {}
  // a file of a project's folder: what that path holds now on its line (spec chat-artifacts 「프로젝트의 산출물은 프로젝트 폴더의 파일이다」); gone
  // from there — deleted, renamed —: the card's own copy as before, saying so (opened: the page does not ask again)
  if (c.projectFile?.slug) {
    // (an archived project — lib/driveSync.js: its Drive copy, read only, for the project's people)
    const archived = await (await import('./driveSync.js')).openArchived(user, m, c)
    if (archived) return { ...c, ...archived }
    const now = await projectFileNow(user, m, c)
    if (now) return now
    // (the card's own copy only: not the folder it kept from an earlier opening — that line is gone, or no longer this person's to edit)
    if (c.url) return { ...c, folder: undefined, opened: true, projectGone: true }
    const old = await workspaceOpen(user, m, c).catch((e) => {
      if (e.status === 404 || e.code === 'ENOENT') return null
      if (e.status === 413) throw e
      throw err(503, L('파일 사본을 열지 못했어요. 잠시 후 다시 시도해 주세요.', 'Could not open the file copy. Try again later.'))
    })
    if (old) return { ...old, folder: undefined, opened: true, projectGone: true }
    throw err(410, L('이 파일은 프로젝트 지식에서 지워졌어요(또는 옮겨졌어요).', 'This file was deleted from the project knowledge (or moved).'))
  }
  if (c.url) return c
  // a long video kept in its parts (lib/bigUpload.js): this server's address, signed for this opening — never stored
  if (c.video?.upload) return { ...c, url: `/api${(await import('./bigUpload.js')).pathFor(c.video.owner, c.video.upload)}` }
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
        ? L(`이 파일은 지식 「${filed.name || filed.slug}」에 있어요. 그 지식의 구성원만 열 수 있어요.`, `This file is in the knowledge "${filed.name || filed.slug}". Only its members can open it.`)
        : L(`지식 「${filed.name || filed.slug}」를 찾지 못했어요.`, `The knowledge "${filed.name || filed.slug}" can't be found.`))
    }
    const at = folder.id === filed.folderId ? (await G.lsTree(folder.repo_path, folder.default_branch)).find((x) => x.sha === filed.blob) : null
    if (!at) throw err(410, L(`지식 「${filed.name || filed.slug}」에 이 파일이 더 이상 없어요.`, `This file is no longer in the knowledge "${filed.name || filed.slug}".`))
    const pub = await S.publishBlob(folder, at.path, filed.blob, { private: await S.privateRef(folder, folder.default_branch).catch(() => false) })
    return { ...c, url: pub.url, fromFolder: { slug: folder.slug, name: folder.name, path: at.path },
      folder: { slug: folder.slug, name: folder.name, path: at.path, sha: filed.blob, editable: false } }
  }
  if (c.copyGone) throw err(410, L('이 파일은 받은 지 오래되어 저장소에서 지웠어요.', 'This file was removed from storage a while after it was received.'))
  // a private card (a mail's attachment, its edited copy — lib/mailAttachments.js): a signed address for this opening, never stored
  if (c.private?.key) return (await import('./mailAttachments.js')).openPrivateCard(c)
  return workspaceOpen(user, m, c, { preferRoom })
}

// The project's folder file a card names (projectFile — folders/threadFolders.js projectFileOf), as that path is now: main for the project's own
// folder, the fork's branch for a fork's card, the project's variation for a chosen shared folder — the other line next when it is not there (a
// room's change that could not land yet). Read with this person's own access to the folder (404 for anyone not of the project). Editable in
// place only for the project's owner, on main of its own folder (the card's save commits there — index.js POST /api/messages/:id/file).
// → the card's content with a fresh url, or null (not there any more)
async function projectFileNow(user, m, c) {
  const at = await projectFileAt(user, m, c)
  if (!at) return null
  const { folder, role, file, main, v, pf } = at
  // (a variation's line is named by its id — S.privateRef reads main, a commit or a variation id: a workspace's is published privately)
  const S = await import('./folders/service.js')
  const priv = !main ? await S.privateRef(folder, v.id).catch(() => true) : false
  const pub = await S.publishBlob(folder, file.path, file.sha, { private: priv })
  const editable = main && S.projectOf(folder) === String(m.thread_id) && role === 'owner'
  const where = { slug: folder.slug, name: folder.name, path: file.path, sha: file.sha, editable }
  // (the owner's edit in place saves to main from what the card holds — index.js POST /api/messages/:id/file — so the card keeps where it
  // stands now; nobody else's opening writes it)
  if (editable) await q(`update pro_messages set content = content || jsonb_build_object('folder', $2::jsonb) where id=$1`, [m.id, where]).catch((e) => console.warn('[file-cards] keep folder', e.message))
  return { ...c, url: pub.url, opened: true, fromFolder: { slug: folder.slug, name: folder.name, path: file.path, line: main ? 'main' : pf.line }, folder: where }
}
// Where that path is now (the lines in that order, with this person's own access — 404 for anyone not of the project): {folder, role, file:
// {path, sha}, main, v, pf}, or null (not there any more). Opening publishes it (above); a download reads it where it is (cardSource).
async function projectFileAt(user, m, c) {
  const pf = c.projectFile
  const S = await import('./folders/service.js')
  const G = await import('./folders/git.js')
  const { folder, role } = await S.access(pf.slug, user, 'viewer')
  if (String(folder.id) !== String(pf.folder)) throw err(404, L('파일 카드를 찾지 못했어요.', "I couldn't find the file card."))
  const v = pf.variation ? await S.variationById(pf.variation).catch(() => null) : null
  // (a variation this person may not see — a template project's workspace is its owner's alone: S.visibleTo — is no line for them)
  const branch = v && String(v.folder_id) === String(folder.id) && S.visibleTo(v, user) && (await G.branchExists(folder.repo_path, v.branch)) ? v.branch : null
  const refs = (pf.line === 'main' ? [folder.default_branch, branch] : [branch, folder.default_branch]).filter(Boolean)
  for (const ref of refs) {
    const file = (await G.lsTree(folder.repo_path, ref)).find((x) => x.path === pf.path)
    if (file) return { folder, role, file, main: ref === folder.default_branch, v, pf }
  }
  return null
}

// Where a card's bytes are, nothing published for it (a download — lib/artifactsZip.js: 「내려받기 때문에 저장소에 사본이나 주소를 새로 만들지
// 않는다」, change artifacts-download-all): the card a person may open (row — cardsFor), its content found the way openFileCard finds it, in
// the same order — a project folder's file where its line has it now, else the card's own copy; a storage object (the card's address, a
// private card's key); a shared folder's file for a card whose copy went once that folder held it (that person's access to the folder);
// the workspace (on this machine) or the room's storage → {kind: 'git', repo, sha} | {kind: 'storage', bucket, key} | {kind: 'file', path} |
// {kind: 'parts', owner, upload} (a long video — lib/bigUpload.js),
// or null (not readable now — gone, another site's address)
export async function cardSource(user, row) {
  const c = row?.content || {}
  const P = await import('./privateStore.js')
  if (c.projectFile?.slug) {
    const at = await projectFileAt(user, row, c).catch(() => null)
    if (at) return { kind: 'git', repo: at.folder.repo_path, sha: at.file.sha }
  }
  if (c.url) { const o = P.objectOfUrl(c.url); return o ? { kind: 'storage', ...o } : null }
  if (c.video?.upload) return { kind: 'parts', owner: c.video.owner, upload: c.video.upload }
  const filed = c.copyGone?.why === 'filed' ? c.filing?.filed : null
  if (filed?.slug && filed?.blob) {
    const trashed = await (await import('./folders/trash.js')).filedBlobFromTrash(filed, user).catch(() => null)
    if (trashed) return { kind: 'git', repo: trashed.repo, sha: trashed.blob }
    const S = await import('./folders/service.js')
    const G = await import('./folders/git.js')
    const { folder } = await S.access(filed.slug, user, 'viewer').catch(() => ({}))
    const at = folder && folder.id === filed.folderId ? (await G.lsTree(folder.repo_path, folder.default_branch)).find((x) => x.sha === filed.blob) : null
    return at ? { kind: 'git', repo: folder.repo_path, sha: at.sha } : null
  }
  if (c.copyGone) return null
  if (c.private?.key) return P.safeKey(c.private.key) ? { kind: 'storage', bucket: P.BUCKET, key: c.private.key } : null
  const p = String(c.path || '')
  if (!p.startsWith('/workspace/') || p.split('/').includes('..')) return null
  const host = await workspaceHostPath(p).catch(() => null)
  const root = await workspaceHostPath('/workspace').catch(() => null)
  if (!host || !root) {
    // the agent's pods are elsewhere: the room folder deepagents left in storage (lib/roomStore.js)
    const key = roomPrefix(p)
    return key && !/^skills\/[^/]+\/[^/]+$/.test(key) ? { kind: 'storage', bucket: 'files', key } : null
  }
  // (a link may not lead outside the workspace)
  const [real, realRoot] = await Promise.all([fs.realpath(host), fs.realpath(root)]).catch(() => [])
  if (!real || (real !== realRoot && !real.startsWith(realRoot + path.sep))) return null
  return { kind: 'file', path: real }
}

// a file the agent left in its workspace: published for this person (a document the editor's way), the card keeps the link
async function workspaceOpen(user, m, c, { preferRoom = false } = {}) {
  const p = String(c.path || '')
  if (!p.startsWith('/workspace/') || p.split('/').includes('..')) throw err(400, L('작업 공간의 파일만 열 수 있어요.', 'Only files in the workspace can be opened.'))
  const name = c.name || path.basename(p)
  const report = m.role === 'agent' && /^\/workspace\/\.bpmn\/[^/]+\/.+\.(?:md|markdown)$/i.test(p)
  const host = await workspaceHostPath(p).catch(() => null)
  const root = await workspaceHostPath('/workspace').catch(() => null)
  if (!host || !root) {
    // the agent's pods are elsewhere: the room folder deepagents left in storage (lib/roomStore.js)
    // An agent's report there, opened by the person's tap on its card (preferRoom), is never republished and its address never kept on the
    // card: the exact room object is signed for this opening only — after its key and size are read from the table (nothing downloaded); a
    // store that does not answer is a 503, not 「gone」. Any other opening (the agent's office_open — spec office-live-edit) keeps the editor's
    // published copy below, which it edits live
    if (report && preferRoom) {
      const info = await roomFileInfo(p)
      if (!info) throw err(404, L('파일이 작업 공간에 더 이상 없어요.', 'The file is no longer in the workspace.'))
      if (info.size > MAX) throw err(413, L('파일이 너무 커요(50MB 초과).', 'The file is too large (over 50 MB).'))
      const { data, error } = await admin.storage.from('files').createSignedUrl(info.key, 300)
      if (error && storageMissing(error)) throw err(404, L('파일이 작업 공간에 더 이상 없어요.', 'The file is no longer in the workspace.'))
      if (error || !data?.signedUrl) throw err(503, L('파일 사본을 열지 못했어요. 잠시 후 다시 시도해 주세요.', 'Could not open the file copy. Try again later.'))
      return { ...c, url: data.signedUrl, roomPreview: true }
    }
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
  // Preserve the workroom editor for local reports, but only on the UI's explicit request.
  if (preferRoom && report) return c
  // documents go the editor's way (lib/office.js publish); other files as they are
  const pub = editable(name) ? await publish(user.id, p) : await publishPlain(user.id, await fs.readFile(real), name)
  const u = await updateMessage(user.id, m.id, { url: pub.url, ext: pub.ext })
  return u?.content || { ...c, url: pub.url }
}

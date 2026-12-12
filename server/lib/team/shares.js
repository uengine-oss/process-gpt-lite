// Shares: one grant per recipient for one artifact (a file card in the sender's chat). A share is a
// fork (lib/team/worktree.js): the sender's conversation is committed and each recipient gets a branch
// from that commit in their own work conversation, so the content is stored once and a recipient's
// edits stay on their branch. Grants made before that (no branch_room_id) name the storage object and
// open as the recipient's own copy, as they always did. Storage keys never go to the client.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { L } from '../lang.js'
import { q, admin } from '../supa.js'
import { mainThread, addMessage, updateMessage } from '../store.js'
import { saveAttachment } from '../attachments.js'
import { TeamError } from './access.js'
import * as W from './worktree.js'
import { linkKey, signLink, linkPath } from './mediaLink.js'
import { person, people } from '../people.js'
import { emit } from '../bus.js'
import { pool } from '../pool.js'

const T = () => config.tenantId
const KIND = (n) => String(n || '').split('.').pop().toLowerCase().slice(0, 12)

// a public storage URL of this deployment → {bucket, key}; anything else is not shareable
export function objectOf(url) {
  try {
    const u = new URL(String(url || ''))
    const base = new URL(config.supabaseUrl)
    // the same storage, however the URL names it (editors save as localhost, uploads as 127.0.0.1)
    const loop = (h) => (['localhost', '127.0.0.1', '[::1]'].includes(h) ? 'loopback' : h)
    if (loop(u.hostname) !== loop(base.hostname) || (u.port || '80') !== (base.port || '80')) return null
    const m = /^\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/.exec(u.pathname)
    if (!m || m[2].split('/').some((s) => s === '..' || s === '.')) return null
    return { bucket: decodeURIComponent(m[1]), key: decodeURIComponent(m[2]) }
  } catch { return null }
}

// the type a card was stored with (a site's 「download」 typed from its bytes: lib/fileSniff.js) travels with its share, so the
// messenger can show a picture or play a sound in place (src/mediaKind.js) — a plain MIME string, nothing else
const typeOfCard = (c) => (/^[a-z]+\/[a-z0-9.+-]+$/i.test(String(c?.type || '')) ? String(c.type).toLowerCase() : '')
// a workroom-only card (the agent wrote it, it has no storage URL) shares through its work folder
const inWorkroom = (c) => /^\/workspace\//.test(String(c?.path || '')) && !String(c.path).split('/').includes('..')

// file cards of mine (any of my threads), with a storage object or a work folder file behind them
// lenient: cards that cannot be shared are skipped instead of refusing the whole send (a mention's
// "latest artifacts" are picked automatically)
export async function myFiles(me, ids, { lenient = false } = {}) {
  const list = [...new Set((ids || []).map(String))].filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 10)
  if (!list.length) return []
  const rows = await q(`select m.id, m.thread_id, m.content, m.created_at from pro_messages m join pro_threads t on t.id=m.thread_id
                        where m.id = any($1::uuid[]) and t.user_id=$2 and m.kind='file' order by m.created_at`, [list, me.id])
  if (rows.length !== list.length) throw new TeamError(404, L('공유할 산출물을 찾지 못했어요.', "I couldn't find the outputs to share."))
  return rows.flatMap((r) => {
    const o = objectOf(r.content.url)
    if (!o && !inWorkroom(r.content) && lenient) return []
    if (!o && !inWorkroom(r.content)) throw new TeamError(400, L(`'${r.content.name}' 은(는) 아직 공유할 수 없는 파일이에요.`, `'${r.content.name}' can't be shared yet.`))
    return [{ sourceId: r.id, name: String(r.content.name || 'file').slice(0, 200), type: typeOfCard(r.content), ...(o || {}), card: r }]
  })
}

// The fork every recipient of one share action starts from: the sender's conversation is committed
// (returned branches gathered first), and the picked files are the recipients' tree.
// choices: conflict picks for the gathering ({path: side}); a conflict without one is a 409.
export async function fork(me, files, { choices } = {}) {
  const threadId = files[0].card.thread_id
  const room = W.roomOf(threadId)
  const { caseOfFiles } = await import('../mining/recorder.js')
  const caseId = await caseOfFiles(me, files.map((f) => f.name), files.map((f) => f.card?.content?.mail_id)).catch(() => null)
  const { paths } = await W.commitWorkState(me, room, files.map((f) => f.card), { origin: caseId })
  await W.gather(me, room, choices)
  const head = await W.branchHead(room)
  const tree = W.pickTree(head.tree, paths)
  return { room, repoId: head.repo_id, baseCommitId: head.head_commit_id, tree, paths, batchId: crypto.randomUUID(), caseId }
}

// the recipient's work conversation for one share message: made once, a project thread whose
// deepagents conversation is the branch room
async function workThread(recipientId, ref, title) {
  const [t] = await q(`select * from pro_threads where user_id=$1 and share_ref=$2`, [recipientId, ref])
  if (t) return { thread: t, created: false }
  const [n] = await q(`insert into pro_threads(user_id,kind,title,share_ref) values ($1,'project',$2,$3)
                       on conflict (user_id, share_ref) where share_ref is not null do nothing returning *`, [recipientId, title.slice(0, 60), ref])
  if (!n) return workThread(recipientId, ref, title)
  const [u] = await q('update pro_threads set conversation_id=$2 where id=$1 returning *', [n.id, W.roomOf(n.id)])
  return { thread: u, created: true }
}

// grants for every (recipient × file); returns the artifacts list stored on the dm message
// dmMessageId: the chats row (uuid) the artifacts travel in; roomId: its chat_rooms id
// forked: the fork of this share action (several 1:1 messages share one); made here when not given
export async function grant(me, recipients, files, { note, dmMessageId, roomId, forked }) {
  const f0 = forked || await fork(me, files).catch((e) => {
    // a database without the worktree tables still shares, the old way
    if (e instanceof TeamError || e.code !== '42P01' && e.code !== '42883') throw e
    console.warn('[team] worktree unavailable, sharing copies:', e.message)
    return null
  })
  if (f0) return grantBranches(me, recipients, files, { note, dmMessageId, roomId, forked: f0 })
  const artifacts = files.map((f) => ({ name: f.name, kind: KIND(f.name), ...(f.type ? { type: f.type } : {}), sourceId: f.sourceId, shares: {} }))
  for (const r of recipients) {
    for (let i = 0; i < files.length; i++) {
      const f = files[i]
      const [s] = await q(`insert into pro_shares(tenant_id,owner_id,recipient_id,chat_uuid,room_id,source_message_id,name,bucket,object_key,note)
                           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [T(), me.id, r.id, dmMessageId || null, roomId || null, f.sourceId, f.name, f.bucket, f.key, note ? String(note).slice(0, 1000) : null])
      artifacts[i].shares[r.id] = s.id
    }
  }
  return artifacts
}

// one branch per recipient from the fork, in their own work conversation with a card per file
async function grantBranches(me, recipients, files, { note, dmMessageId, roomId, forked }) {
  const artifacts = files.map((f) => ({ name: f.name, kind: KIND(f.name), ...(f.type ? { type: f.type } : {}), sourceId: f.sourceId, shares: {} }))
  const names = files.map((f) => f.name)
  for (const r of recipients) {
    const { thread } = await workThread(r.id, `recv:${dmMessageId}:${r.id}`, `${me.name}님의 ${names[0]}${names.length > 1 ? ` 외 ${names.length - 1}` : ''}`)
    const room = W.roomOf(thread.id)
    const start = await W.forkBranch({ repoId: forked.repoId, room, baseCommitId: forked.baseCommitId, tree: forked.tree, authorId: me.id })
    await addMessage(r.id, thread.id, 'agent', 'text', { text: `${me.name}님이 공유한 일이에요${note ? `: "${String(note).slice(0, 300)}"` : '.'}`, shared: { by: me.name } })
    for (let i = 0; i < files.length; i++) {
      const path = W.pathOf(files[i].card, forked.room)
      const entry = forked.tree[path]
      const [s] = await q(`insert into pro_shares(tenant_id,owner_id,recipient_id,chat_uuid,room_id,source_message_id,name,bucket,object_key,note,
                             source_room_id,branch_room_id,path,base_commit_id,start_commit_id,batch_id)
                           values ($1,$2,$3,$4,$5,$6,$7,'files',$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
      [T(), me.id, r.id, dmMessageId || null, roomId || null, files[i].sourceId, files[i].name, W.objectKey(entry.sha256), note ? String(note).slice(0, 1000) : null,
        forked.room, room, path, forked.baseCommitId, start, forked.batchId])
      artifacts[i].shares[r.id] = s.id
      const m = await addMessage(r.id, thread.id, 'agent', 'file', { name: files[i].name, url: W.objectUrl(entry), sha256: entry.sha256, branch: { room, path }, shared: { by: me.name, shareId: s.id } })
      await q('update pro_shares set copy_message_id=$2 where id=$1', [s.id, m.id])
    }
  }
  return artifacts
}

async function shareFor(user, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return null
  const [s] = await q('select * from pro_shares where id=$1 and tenant_id=$2', [id, T()])
  if (!s || s.revoked_at) return null
  if (s.recipient_id === user.id) return { ...s, role: 'recipient' }
  if (s.owner_id === user.id) return { ...s, role: 'owner' }
  return null
}

// Where a share's content is in storage, for its recipient or its sender only (anyone else: 404). A recipient reads their branch
// as it is now. The key stays on the server.
export async function objectFor(user, id) {
  const s = await shareFor(user, id)
  if (!s) throw new TeamError(404, L('공유를 찾지 못했어요.', "I couldn't find that share."))
  const entry = s.branch_room_id && s.role === 'recipient' ? (await W.branchHead(s.branch_room_id))?.tree?.[s.path] : null
  return { name: s.name, bucket: s.bucket, key: entry ? W.objectKey(entry.sha256) : s.object_key, share: s }
}

export async function bytes(user, id) {
  const o = await objectFor(user, id)
  const { data, error } = await admin.storage.from(o.bucket).download(o.key)
  if (error || !data) throw new TeamError(410, L('원본 파일이 더 이상 없어요.', 'The original file is no longer there.'))
  return { name: o.name, type: data.type || 'application/octet-stream', buf: Buffer.from(await data.arrayBuffer()), share: o.share }
}

// A share's bytes as storage serves them — part of the file when asked (Range: a player seeks, Safari plays only so), streamed,
// never all of it in memory. The storage key stays here. → the storage response (its status: 200, 206, 416; else the file is gone)
export async function stream(user, id, range) {
  const o = await objectFor(user, id)
  const key = String(o.key).split('/').map(encodeURIComponent).join('/')
  const r = await fetch(`${config.supabaseUrl}/storage/v1/object/${encodeURIComponent(o.bucket)}/${key}`, {
    headers: { Authorization: `Bearer ${config.serviceKey}`, apikey: config.serviceKey, ...(range ? { Range: String(range) } : {}) },
  })
  if (!r.ok && r.status !== 416) {
    await r.body?.cancel().catch(() => {})
    throw new TeamError(410, L('원본 파일이 더 이상 없어요.', 'The original file is no longer there.'))
  }
  return { name: o.name, res: r, type: rawType(o.name, r.headers.get('content-type')) }
}
// a picture · sound · video stored without its type (application/octet-stream) still shows and plays: the type its name says
const MEDIA_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', weba: 'audio/webm',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', ogv: 'video/ogg' }
export function rawType(name, stored) {
  const t = String(stored || '').split(';')[0].trim().toLowerCase()
  if (t && !['application/octet-stream', 'binary/octet-stream', 'application/unknown'].includes(t)) return String(stored)
  return MEDIA_TYPES[String(name || '').split('.').pop().toLowerCase()] || 'application/octet-stream'
}
// a picture · sound · video the messenger shows in place (by its stored type, else its name)
const isMedia = (a) => /^(image|audio|video)\//i.test(String(a?.type || '')) || !!MEDIA_TYPES[String(a?.name || '').split('.').pop().toLowerCase()]

// The messenger's address of a share for this person, signed for 15 minutes (lib/team/mediaLink.js): no sign-in token in it.
// Shown in place (inline) — the route still decides per file type. → the path under /api, or '' when it cannot be signed.
let key = null
export const mediaKey = () => (key ||= linkKey(config.serviceKey))
export function mediaLink(userId, shareId, { now } = {}) {
  try { return linkPath(shareId, signLink({ key: mediaKey(), tenant: config.tenantId, id: shareId, userId, inline: true, now })) } catch { return '' }
}

// The file card to open in the editor: the owner's own original, or the recipient's copy (made once).
// record: the recipient opens it now (the messenger's chip — in a room or in 대화 › 나에게 온 것 — a meeting's material) — their open is recorded (recordOpen);
// false when it is only handed to their agent (team assist's work order: copiesFor)
export async function openCopy(user, id, { record = true } = {}) {
  const s = await shareFor(user, id)
  if (!s) throw new TeamError(404, L('공유를 찾지 못했어요.', "I couldn't find that share."))
  if (s.role === 'owner') {
    const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and t.user_id=$2`, [s.source_message_id, user.id])
    if (!m) throw new TeamError(404, L('원본 카드를 찾지 못했어요.', "I couldn't find the original card."))
    return m
  }
  const m = s.branch_room_id ? await branchCard(user, s) : await copyCard(user, s)
  if (record) await recordOpen(user, [s.id])
  return m
}

// a share made before branches: the recipient's own copy in their main chat (made on the first open)
async function copyCard(user, s) {
  if (s.copy_message_id) {
    const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and t.user_id=$2`, [s.copy_message_id, user.id])
    if (m) return m
  }
  const { name, type, buf } = await bytes(user, s.id)
  const saved = await saveAttachment(user, name, type, buf)
  const owner = await person(s.owner_id)
  const t = await mainThread(user.id)
  const m = await addMessage(user.id, t.id, 'agent', 'file', { name: saved.name, url: saved.url, path: saved.path, shared: { by: owner?.name || L('팀원', 'Teammate'), shareId: s.id } })
  await q('update pro_shares set copy_message_id=$2 where id=$1', [s.id, m.id])
  return m
}

// The recipient's card for a branch file, showing the branch head (the agent may have changed it since).
// No copy: the card points at the content object.
async function branchCard(user, s) {
  const thread = W.threadOfRoom(s.branch_room_id)
  const head = await W.branchHead(s.branch_room_id)
  const entry = head?.tree?.[s.path]
  if (!thread || !entry) throw new TeamError(410, '받은 파일이 작업 대화에 더 이상 없어요.')
  let [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id
                     where t.id=$1 and t.user_id=$2 and m.kind='file' and m.content->'branch'->>'path'=$3 order by m.created_at desc limit 1`, [thread, user.id, s.path])
  if (!m) m = await addMessage(user.id, thread, 'agent', 'file', { name: s.name, url: W.objectUrl(entry), sha256: entry.sha256, branch: { room: s.branch_room_id, path: s.path }, shared: { shareId: s.id } })
  else if (m.content.sha256 !== entry.sha256) m = await updateMessage(user.id, m.id, { url: W.objectUrl(entry), sha256: entry.sha256 })
  return m
}

// The recipient's copies of a message's artifacts, as composer-style attachments for runTurn. Handing them to the agent is not
// the person opening them (record: false) — 「이어서 작업」 records its open itself (routes/team.js).
export async function copiesFor(user, shareIds) {
  const out = []
  for (const id of shareIds) {
    const m = await openCopy(user, id, { record: false }).catch(() => null)
    if (m?.content?.url) out.push({ name: m.content.name, url: m.content.url, path: m.content.path })
  }
  return out
}

// An agent that cannot unfold a branch gets the branch's files as attachments (copies, as before).
export async function branchAttachments(user, room) {
  const head = await W.branchHead(room)
  const out = []
  for (const [path, entry] of Object.entries(head?.tree || {}).slice(0, 10)) {
    const { data } = await admin.storage.from('files').download(W.objectKey(entry.sha256))
    if (!data) continue
    const saved = await saveAttachment(user, path.split('/').pop(), entry.content_type, Buffer.from(await data.arrayBuffer()))
    out.push({ name: saved.name, url: saved.url, path: saved.path })
  }
  return out
}

// ---- opened (2026-11-26, the user's phone: a group room's 「보냄 · 공유」 card said 「… 아직 그대로」 for someone who had opened the
// file — 「아직그대로는 뭔가? 혹시 확인여부 ㅡ 파일을 열어서 봤는지라면 좋은데」; that line said only that their copy had not changed) ----
// A recipient opened what was shared with them: when first (opened_at) and last (last_opened_at), on their own rows only — the
// sender's card says 「열어 봄」 from it (receipts). Who is not the recipient of a row (its sender, someone a copy was forwarded to,
// another company) changes nothing: a forward is a share of its own, with its own row. The sender hears of a first open at once
// ('opened', to the sender only — nobody else in the room). ids: share ids. → how many rows it marked
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Does this database have sql/066 (last_opened_at)? Asked once; a database that does not yet is asked again after a while (the
// migration may run while this server is up). Without it, only the first open is written, as before.
let has066 = null, askedAt = 0
async function lastOpenedReady() {
  if (has066 === true || (has066 === false && Date.now() - askedAt < 5 * 60_000)) return has066
  askedAt = Date.now()
  has066 = await q('select last_opened_at from pro_shares limit 0').then(() => true, (e) => { if (e.code !== '42703') throw e; return false })
  return has066
}
export async function recordOpen(user, ids) {
  const list = [...new Set((ids || []).map(String))].filter((x) => UUID.test(x)).slice(0, 50)
  if (!list.length || !UUID.test(String(user?.id || ''))) return 0
  const where = 'tenant_id=$1 and recipient_id=$2::uuid and id = any($3::uuid[]) and revoked_at is null'
  const args = [T(), String(user.id), list]
  const last = await lastOpenedReady()
  // the first open, once: only the statement that finds opened_at still empty gets the row back (a second open at the same moment
  // waits for the row and then no longer matches) — so the sender hears of it once
  const first = await q(`update pro_shares set opened_at = now()${last ? ', last_opened_at = now()' : ''} where ${where} and opened_at is null
                         returning owner_id, room_id, chat_uuid`, args)
  // every open: the last time (rows opened before, or just now). Without 066: the rows that have their first open.
  const marked = (await q(last ? `update pro_shares set last_opened_at = now() where ${where} returning id`
    : `select id from pro_shares where ${where} and opened_at is not null`, args)).length
  const told = new Set()
  for (const r of first) {
    const k = `${r.owner_id}|${r.chat_uuid}`
    if (told.has(k)) continue
    told.add(k)
    emit(String(r.owner_id), 'team', { type: 'opened', threadId: r.room_id, messageId: r.chat_uuid })
  }
  return marked
}

// POST …/opened: the recipient's own screen opened a share where the server does not see it (their copy's card in their work
// conversation, a sound or a video played in the room). Not theirs: 404; its sender: nothing to record. → {recorded}
export async function markOpened(user, id) {
  const s = await shareFor(user, id)
  if (!s) throw new TeamError(404, L('공유를 찾지 못했어요.', "I couldn't find that share."))
  return { recorded: s.role === 'recipient' && (await recordOpen(user, [s.id])) > 0 }
}

// The sender's cards in one room: for each of my share messages asked for, each person it went to — how many of its files they
// opened (first · last), and what their copy (branch) changed since (worktree.js branchStatus, a few at a time). Mine only: rows I
// own (a message someone else sent answers nothing, and no one else learns who opened what). messageIds: chats uuids (the first
// 100) → {receipts: {messageId: [person]}, asked: the ids looked at} — an id not in asked was not looked at (the screen asks again)
export const RECEIPTS_MAX = 100
export async function receipts(me, roomId, messageIds) {
  const ids = [...new Set((messageIds || []).map(String))].filter((x) => /^[\w.:-]{1,120}$/.test(x)).slice(0, RECEIPTS_MAX)
  if (!ids.length || !/^[\w.:-]{1,120}$/.test(String(roomId || '')) || !UUID.test(String(me?.id || ''))) return { receipts: {}, asked: [] }
  const last = (await lastOpenedReady()) ? 'coalesce(last_opened_at, opened_at)' : 'opened_at'
  const rows = await q(`select recipient_id::text as recipient_id, chat_uuid, opened_at, ${last} as last_opened_at, branch_room_id, start_commit_id
                          from pro_shares where tenant_id=$1 and owner_id=$2::uuid and room_id=$3 and chat_uuid = any($4::text[]) and revoked_at is null
                         order by created_at, id`, [T(), String(me.id), String(roomId), ids])
  const who = await people(rows.map((r) => r.recipient_id))
  const out = {}, branchRow = new Map()
  const iso = (d) => (d ? new Date(d).toISOString() : null)
  for (const r of rows) {
    const list = (out[r.chat_uuid] ||= [])
    let p = list.find((x) => x.id === r.recipient_id)
    if (!p) {
      const o = who.get(r.recipient_id)
      p = { id: r.recipient_id, name: o?.name || '', email: o?.email || '', files: 0, opened: 0, openedAt: null, lastOpenedAt: null, branch: null }
      list.push(p)
    }
    p.files++
    if (r.opened_at) {
      p.opened++
      if (!p.openedAt || new Date(r.opened_at) < new Date(p.openedAt)) p.openedAt = iso(r.opened_at)
    }
    if (r.last_opened_at && (!p.lastOpenedAt || new Date(r.last_opened_at) > new Date(p.lastOpenedAt))) p.lastOpenedAt = iso(r.last_opened_at)
    if (r.branch_room_id && !branchRow.has(p)) branchRow.set(p, r)
  }
  // what each copy changed, four at a time (a database without the worktree tables: none)
  await pool([...branchRow], 4, async ([p, r]) => {
    const b = await W.branchStatus({ ...r, name: p.name }).catch(() => null)
    if (b) p.branch = { room: b.room, added: b.added, modified: b.modified, removed: b.removed, at: b.at, by: b.by }
  })
  return { receipts: out, asked: ids }
}

export async function revoke(user, id) {
  const [s] = await q('update pro_shares set revoked_at=now() where id=$1 and tenant_id=$2 and owner_id=$3 and revoked_at is null returning id', [id, T(), user.id])
  return !!s
}

// the artifacts of a dm message as one viewer sees them: their own share id, never storage keys. An artifact can name its own owner
// (by) — one the messenger's @AI attached again from an earlier share in the room is still its sharer's, not the asker's
export function viewArtifacts(viewerId, senderId, artifacts) {
  return (artifacts || []).map((a) => {
    const owner = a.by || senderId
    const shareId = viewerId === owner ? Object.values(a.shares || {})[0] || null : a.shares?.[viewerId] || null
    // a picture · sound · video: its signed address for this viewer (the preview loads it; 15 minutes, then GET …/link again)
    const link = shareId && isMedia(a) ? mediaLink(viewerId, shareId) : ''
    return { name: a.name, kind: a.kind, ...(a.type ? { type: a.type } : {}), shareId, own: viewerId === owner, ...(link ? { link } : {}) }
  })
}

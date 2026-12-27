// A chat attachment sent in parts, and the long recordings that stay in parts (change video-attachment-upload).
// 2026-12-27 녹화: 휴대폰 화면 녹화(2~3분에 100MB 안팎)를 대화방에 붙이자 「올리는 중…」이 몇 분이고 끝나지 않았다. One request carried the
// whole file; past 50 MB the server had already refused it, but its body parser answers a refusal only once the whole body has come, so the
// phone sent all 99 MB (66 s at 1.5 MB/s, minutes on a phone) before 「50MB 보다 큰 파일」 could be shown — and nothing said how much had gone.
//   parts    4 MB each, one request each: small enough for every limit on the way (body size, a proxy's time per request), a cut connection
//            costs one part, this server never holds more than a part of it, and any server can take the next one — nothing is on its disk
//   where    the private bucket (lib/privateStore.js): chat/<company>/<person>/<upload>/v-upload.json (what it is) and v-<n> (its parts).
//            The storage takes one object of 50 – 100 MB at most as it is set up, so a longer recording stays in its parts and is read
//            through them (stream) — no storage setting has to change, and no address of it is public
//   finish   up to 50 MB the parts become the one file an attachment has always been (lib/attachments.js saveAttachment) and are removed;
//            a longer one (only a recording or a video — by its bytes) stays private: {video: <upload>} instead of a storage address
//   reading  GET /api/attachments/video/<upload>/raw with a signed address for one hour (linkFor), or this module (toFile)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { config } from '../config.js'
import { L } from './lang.js'
import { q, admin } from './supa.js'
import * as P from './privateStore.js'
import { speechFormat } from './fileSniff.js'
import { saveAttachment, attachmentType, workspaceSpot, PLAIN_MAX } from './attachments.js'

// (the page checks the same numbers before it sends anything — src/attachUpload.js; server/test/bigUpload.test.js holds the two together)
export const PART = 4 * 1024 * 1024
export const MEDIA_MAX = 300 * 1024 * 1024
export { PLAIN_MAX }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, expose: true, ...extra })
const gone = () => fail(404, L('올리던 파일을 찾지 못했어요. 다시 붙여 주세요.', 'The upload was not found. Attach the file again.'))
const mb = (n) => Math.round(n / 1048576)
export const isUpload = (id) => UUID.test(String(id || ''))
export const partsOf = (size) => Math.ceil(size / PART)
export const partSize = (size, n) => Math.min(PART, size - (n - 1) * PART)

export function prefixOf(userId, id, tenant = config.tenantId) {
  if (!UUID.test(String(userId)) || !isUpload(id)) throw gone()
  return `chat/${P.seg(tenant)}/${String(userId).toLowerCase()}/${String(id).toLowerCase()}/`
}
const partKey = (pre, n) => `${pre}v-${String(n).padStart(3, '0')}`
const sheetKey = (pre) => `${pre}v-upload.json`

// what an upload is: {name, size, type, at, done?, result?}
async function sheet(userId, id) {
  const { buf } = await P.bytes(sheetKey(prefixOf(userId, id))).catch(() => { throw gone() })
  return JSON.parse(buf.toString('utf8'))
}
const keep = (userId, id, s) => P.put(sheetKey(prefixOf(userId, id)), Buffer.from(JSON.stringify(s)), 'application/json')

// which parts are here, whole → Set of numbers
async function partsHere(userId, id, size) {
  const pre = prefixOf(userId, id)
  const rows = await q(`select name, (metadata->>'size')::bigint as size from storage.objects where bucket_id=$1 and starts_with(name, $2)`, [P.BUCKET, `${pre}v-`])
  const out = new Set()
  for (const r of rows) {
    const n = Number(/v-(\d{3})$/.exec(r.name)?.[1])
    if (n && Number(r.size) === partSize(size, n)) out.add(n)
  }
  return out
}

const limitText = (size) => (size > MEDIA_MAX
  ? L(`파일이 ${mb(size)}MB 예요. 영상 · 녹음은 300MB 까지 올릴 수 있어요.`, `The file is ${mb(size)} MB. Videos and recordings can be up to 300 MB.`)
  : L('영상 · 녹음이 아닌 파일은 50MB 까지 올릴 수 있어요.', 'Files other than videos and recordings can be up to 50 MB.'))

export async function start(user, { name, size, type } = {}) {
  const n = Number(size)
  if (!Number.isSafeInteger(n) || n <= 0) throw fail(400, L('빈 파일은 올릴 수 없어요.', 'An empty file cannot be attached.'))
  if (n > MEDIA_MAX) throw fail(413, limitText(n))
  const id = crypto.randomUUID()
  await keep(user.id, id, { name: String(name || 'file').slice(0, 300), size: n, type: String(type || '').slice(0, 120), at: new Date().toISOString() })
  return { id, part: PART, parts: partsOf(n), have: [] }
}

export async function status(user, id) {
  const s = await sheet(user.id, id)
  return { id, part: PART, parts: partsOf(s.size), size: s.size, have: s.result ? Array.from({ length: partsOf(s.size) }, (_, i) => i + 1) : [...await partsHere(user.id, id, s.size)].sort((a, b) => a - b) }
}

export async function putPart(user, id, n, buf) {
  const s = await sheet(user.id, id)
  if (s.result) return { ok: true }
  const i = Number(n)
  if (!Number.isInteger(i) || i < 1 || i > partsOf(s.size)) throw fail(400, 'no such part')
  if (!Buffer.isBuffer(buf) || buf.length !== partSize(s.size, i)) throw fail(400, 'the part is not whole')
  await P.put(partKey(prefixOf(user.id, id), i), buf)
  return { ok: true }
}

const removeParts = async (userId, id, size) => {
  const pre = prefixOf(userId, id)
  const { error } = await admin.storage.from(P.BUCKET).remove(Array.from({ length: partsOf(size) }, (_, i) => partKey(pre, i + 1)))
  if (error) console.warn('[big-upload] parts left behind', String(error.message || error).slice(0, 80))
}

// 「빼기」: what came is removed — also a long video that is up but in no message (nothing else would ever show it). One a message shows, and
// a short file (an attachment like any other), stay
async function inMessage(id, since) {
  const [r] = await q(`select 1 as used from pro_messages where created_at >= $2::timestamptz and (content @> $1::jsonb or content @> $3::jsonb) limit 1`,
    [{ video: { upload: id } }, since, { files: [{ video: { upload: id } }] }])
  return !!r
}
export async function cancel(user, id) {
  const s = await sheet(user.id, id)
  if (s.result && (!s.result.video || await inMessage(String(id).toLowerCase(), s.at))) return { ok: true, kept: true }
  await removeParts(user.id, id, s.size)
  await admin.storage.from(P.BUCKET).remove([sheetKey(prefixOf(user.id, id))])
  return { ok: true }
}

const finishing = new Map() // one finish at a time for an upload (a page that lost the answer asks again)
export function finish(user, id) {
  const k = `${user.id}/${id}`
  if (!finishing.has(k)) finishing.set(k, finishNow(user, id).finally(() => finishing.delete(k)))
  return finishing.get(k)
}
async function finishNow(user, id) {
  const s = await sheet(user.id, id)
  if (s.result) return view(user.id, s.result)
  const have = await partsHere(user.id, id, s.size)
  const missing = Array.from({ length: partsOf(s.size) }, (_, i) => i + 1).filter((n) => !have.has(n))
  if (missing.length) throw fail(409, L('아직 다 올라오지 않았어요.', 'Not all of it has arrived yet.'), { missing })
  const media = await speechFormat((await P.bytes(partKey(prefixOf(user.id, id), 1))).buf)
  if (s.size > PLAIN_MAX && !media) {
    await cancel(user, id)
    throw fail(415, limitText(s.size))
  }
  let result
  if (s.size <= PLAIN_MAX) {
    const bufs = []
    for await (const b of chunks(user.id, id, s.size)) bufs.push(b)
    result = await saveAttachment(user, s.name, s.type, Buffer.concat(bufs), { pages: true, id: String(id).toLowerCase() })
  } else {
    result = { name: path.basename(s.name).replace(/[\u0000-\u001f\\/:*?"<>|]/g, '_').slice(0, 160) || 'video', size: s.size, type: attachmentType(s.type, media), video: String(id).toLowerCase() }
    if (!/^(video|audio)\//.test(result.type)) result.type = media.mime
    // (the agent's workspace on this machine — local, the Docker bundle: the file is put there too, as every attachment is)
    const spot = await workspaceSpot(user, id, result.name)
    if (spot) { await toFile(user.id, id, spot.host, s.size); result.path = spot.rel }
  }
  // (kept first: a finish asked again answers the same file, never a second one)
  await keep(user.id, id, { ...s, result })
  if (!result.video) await removeParts(user.id, id, s.size)
  return view(user.id, result)
}
const view = (userId, r) => (r.video ? { ...r, url: linkFor(userId, r.video) } : r)

// ---------- reading one that stays in parts ----------
// its bytes from `start` to `end` (both included), a part at a time
async function* chunks(userId, id, size, { start = 0, end = size - 1, signal } = {}) {
  const pre = prefixOf(userId, id)
  for (let n = Math.floor(start / PART) + 1; (n - 1) * PART <= end; n++) {
    const base = (n - 1) * PART
    const from = Math.max(start, base) - base, to = Math.min(end, base + partSize(size, n) - 1) - base
    const whole = from === 0 && to === partSize(size, n) - 1
    const r = await P.stream(partKey(pre, n), whole ? undefined : `bytes=${from}-${to}`, { signal })
    for await (const b of r.body) yield Buffer.from(b)
  }
}
// {name, size, type} of a recording kept in parts; 404 for any other upload
export async function about(userId, id) {
  const s = await sheet(userId, id)
  if (!s.result?.video) throw gone()
  return { name: s.result.name, size: s.size, type: s.result.type }
}
export const stream = (userId, id, size, range) => Readable.from(chunks(userId, id, size, range || {}), { objectMode: false })
// signal: the caller's time (a storage that does not answer holds no worker)
export async function toFile(userId, id, file, size, { signal } = {}) {
  await pipeline(stream(userId, id, size ?? (await about(userId, id)).size, { signal }), fs.createWriteStream(file, { mode: 0o600 }), ...(signal ? [{ signal }] : []))
}

// ---------- its signed address (one hour, one person's upload) ----------
const LABEL = 'pgpt-lite/attachment-video-link/v1'
export const LINK_S = 60 * 60
let key = null
const mac = (tenant, userId, id, exp) => crypto.createHmac('sha256', key ||= crypto.createHmac('sha256', String(config.serviceKey)).update(LABEL).digest())
  .update(['v1', tenant, String(userId).toLowerCase(), String(id).toLowerCase(), exp].join('|')).digest()
export function pathFor(userId, id, { now = Date.now() } = {}) {
  const exp = Math.floor(now / 1000) + LINK_S
  return `/attachments/video/${String(id).toLowerCase()}/raw?u=${String(userId).toLowerCase()}&exp=${exp}&sig=${mac(config.tenantId, userId, id, exp).toString('base64url')}`
}
// (for the agent, which runs elsewhere: this server's address as agents reach it, else the public one)
export const linkFor = (userId, id) => `${String(process.env.PRO_MCP_RUNTIME_BASE || config.publicUrl).replace(/\/$/, '')}/api${pathFor(userId, id)}`
export function linkOk(id, { u, exp, sig } = {}, now = Date.now()) {
  if (!isUpload(id) || !UUID.test(String(u || '')) || !/^\d{1,12}$/.test(String(exp || '')) || !/^[A-Za-z0-9_-]{43}$/.test(String(sig || ''))) return 'bad'
  if (!crypto.timingSafeEqual(Buffer.from(String(sig), 'base64url'), mac(config.tenantId, u, id, exp))) return 'bad'
  return Number(exp) * 1000 <= now ? 'expired' : 'ok'
}
// the upload an address of ours names → {userId, id}, else null (lib/speechFile.js · lib/videoRead.js: read here, the address is never fetched)
export function uploadOfUrl(url) {
  try {
    const u = new URL(String(url))
    const id = /\/api\/attachments\/video\/([0-9a-f-]{36})\/raw$/i.exec(u.pathname)?.[1]
    return isUpload(id) && UUID.test(u.searchParams.get('u') || '') ? { userId: u.searchParams.get('u').toLowerCase(), id: id.toLowerCase() } : null
  } catch { return null }
}

// before express.raw on POST /api/attachments (index.js): a body that says it is over the limit is refused before it is read
export const attachmentFits = (req, res, next) => (Number(req.headers['content-length']) > PLAIN_MAX
  ? res.status(413).set('Connection', 'close').json({ error: L('50MB 보다 큰 파일은 올릴 수 없어요.', 'Files over 50 MB cannot be attached.') }) : next())

// A conversation's folder as deepagents leaves it in storage. The agent runs on other machines than
// this server (several pods, no shared disk); at the end of every turn deepagents uploads the room
// folder /workspace/.bpmn/<room>/ to the `files` bucket at skills/<tenant>/<room>/<path>
// (core/storage/storage.py upload_workspace_directory), path segments it cannot use as keys
// encoded as __u8__<base64url>. A folder that is not on this machine is read from there.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { config } from '../config.js'
import { L } from './lang.js'
import { admin, q } from './supa.js'
import { linkOnPath } from './noLinks.js'
import * as TD from './tempDirs.js'

// same as deepagents' _SAFE_KEY_SEGMENT / _ENCODED_MARK
const SAFE = /^[A-Za-z0-9_/!\-.*'() &$@=;:+,?]*$/
const MARK = '__u8__'
export const encodeSegment = (s) => (SAFE.test(s) && !s.startsWith(MARK) ? s : MARK + Buffer.from(s, 'utf8').toString('base64url'))
export const decodeSegment = (s) => {
  if (!s.startsWith(MARK)) return s
  try { return Buffer.from(s.slice(MARK.length), 'base64url').toString('utf8') } catch { return s }
}
const encodePath = (rel) => rel.split('/').map(encodeSegment).join('/')

// /workspace/.bpmn/<room>/<sub> → its storage prefix, or null for a path outside a room folder
export function roomPrefix(dir) {
  const m = /^\/workspace\/\.bpmn\/([^/]+)(?:\/(.*))?$/.exec(String(dir || '').replace(/\/+$/, ''))
  if (!m) return null
  return [`skills/${config.tenantId}/${m[1]}`, m[2] ? encodePath(m[2]) : ''].filter(Boolean).join('/')
}

// From the table, not storage's list API: that gives folder names in lower case (Docs → docs), and the
// __u8__ names of folders do not survive it.
const listObjects = async (prefix) => (await q(
  "select name as key, updated_at::text as \"updatedAt\" from storage.objects where bucket_id='files' and starts_with(name, $1)",
  [`${prefix}/`],
))

// The files kept for a room folder (or a folder under it) in storage, as paths relative to dir (decoded) with their keys — nothing
// downloaded. [] when storage has none (or dir is not a room folder)
export const ROOM_LIST_MAX = 5000
// under: a path in the room (a folder or a file) — only what is there is listed, so a big room's late names are not cut off
export async function roomFiles(dir, { max = ROOM_LIST_MAX, under = '' } = {}) {
  const prefix = roomPrefix(dir)
  if (!prefix || /^skills\/[^/]+$/.test(prefix)) return []
  const sub = under ? roomPrefix(`${String(dir).replace(/\/+$/, '')}/${under}`) : ''
  const rows = await q(`select name as key, coalesce((metadata->>'size')::bigint, 0) as size from storage.objects
                        where bucket_id='files' and starts_with(name, $1) and ($3 = '' or name = $3 or starts_with(name, $3 || '/')) order by name limit $2`, [`${prefix}/`, max, sub || ''])
  return rows.map((o) => ({ rel: o.key.slice(prefix.length + 1).split('/').map(decodeSegment).join('/'), key: o.key, size: Number(o.size) || 0 }))
    .filter((x) => x.rel && !x.rel.split('/').some((seg) => !seg || seg === '..' || seg === '.'))
}
// one object of a room folder by the key roomFiles listed (only a key under that room's own prefix) → Buffer | null
export async function roomObject(dir, key) {
  const prefix = roomPrefix(dir)
  if (!prefix || !String(key || '').startsWith(`${prefix}/`)) return null
  const { data, error } = await admin.storage.from('files').download(key)
  return error || !data ? null : Buffer.from(await data.arrayBuffer())
}

// The folder's files downloaded into a new temporary folder (same names, decoded); null when
// storage has nothing under it. The caller removes the folder (rmRoomCopy).
export async function fetchRoomDir(dir) {
  const prefix = roomPrefix(dir)
  if (!prefix) return null
  // oldest first: a file seeded under one key and uploaded back under another ends as the agent left it
  const keys = (await listObjects(prefix)).sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt))).map((o) => o.key)
  if (!keys.length) return null
  const tmp = await TD.makeTemp('pro-room-')
  // (a download that fails leaves no held folder behind: it goes, and the error is the caller's)
  try {
    const local = path.join(tmp, path.basename(String(dir).replace(/\/+$/, '')))
    for (const key of keys) {
      const rel = key.slice(prefix.length + 1).split('/').map(decodeSegment).join('/')
      const dest = path.join(local, rel)
      if (!dest.startsWith(local + path.sep)) continue
      const { data, error } = await admin.storage.from('files').download(key)
      if (error) throw error
      await fs.mkdir(path.dirname(dest), { recursive: true })
      await fs.writeFile(dest, Buffer.from(await data.arrayBuffer()))
    }
    return local
  } catch (e) { await TD.dropTemp(tmp); throw e }
}
const storageDown = () => Object.assign(new Error(L('파일 저장소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', 'File storage temporarily unavailable')), { status: 503 })
// one file of a room folder as storage keeps it — its exact key and size, nothing downloaded (from the table, as roomFiles); null when
// storage has none (or file is not a file of a room folder). A table that does not answer is a 503, never taken for a missing file.
export async function roomFileInfo(file) {
  const key = roomPrefix(file)
  if (!key || /^skills\/[^/]+\/[^/]+$/.test(key)) return null
  const rows = await q("select coalesce((metadata->>'size')::bigint, 0) as size from storage.objects where bucket_id='files' and name = $1", [key])
    .catch(() => { throw storageDown() })
  return rows[0] ? { key, size: Number(rows[0].size) || 0 } : null
}
// one file of a room folder from storage, or null (strict: a storage fault other than 「not found」 is a 503, not null). A missing object
// answers 400 · 404 (as lib/speechFile.js reads the same storage — this machine's storage says statusCode '404' with status 400); opening a
// stored report (lib/fileCards.js) signs with the same rule
export const storageMissing = (error) => ['400', '404'].includes(String(error?.statusCode ?? error?.status)) || error?.code === 'NoSuchKey'
export async function fetchRoomFile(file, { strict = false } = {}) {
  const key = roomPrefix(file)
  if (!key || /^skills\/[^/]+\/[^/]+$/.test(key)) return null
  const { data, error } = await admin.storage.from('files').download(key)
  if (strict && error && !storageMissing(error)) throw storageDown()
  return error || !data ? null : { buf: Buffer.from(await data.arrayBuffer()), type: data.type || '' }
}

export const rmRoomCopy = (local) => TD.dropTemp(path.dirname(local))

// every file under a local folder, relative to it; a checkout's .git pointer stays on this machine
async function localFiles(root, sub = '') {
  const out = []
  for (const e of await fs.readdir(path.join(root, sub), { withFileTypes: true })) {
    if (e.name === '.git') continue
    const rel = sub ? `${sub}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...await localFiles(root, rel))
    else if (e.isFile()) out.push(rel)
  }
  return out
}
// deepagents restores a room by walking storage's list API, which lowers folder names, so a file under
// 자료/Docs is not found again. One encoded segment has no folder to walk and decodes to the same path.
const seedKey = (rel) => (rel.includes('/') ? MARK + Buffer.from(rel, 'utf8').toString('base64url') : encodeSegment(rel))
const relOf = (prefix, key) => key.slice(prefix.length + 1).split('/').map(decodeSegment).join('/')
const digest = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

// Everything storage keeps for a folder inside a room (never a whole room: /workspace/.bpmn/<room>/<sub>) goes — before a checkout is seeded
// there again (lib/folders/threadFolders.js prepareProjectWork), so the agent gets the checkout's own files only, and what an earlier turn
// left under that path is never taken back into the checkout as this turn's work (pullRoomChanges). → how many objects went
export async function clearRoomDir(dir) {
  const prefix = roomPrefix(dir)
  if (!prefix || !/^skills\/[^/]+\/[^/]+\/.+/.test(prefix)) throw new Error(`not a folder inside a room: ${dir}`)
  const keys = (await listObjects(prefix)).map((o) => o.key)
  for (let i = 0; i < keys.length; i += 100) {
    const { error } = await admin.storage.from('files').remove(keys.slice(i, i + 100))
    if (error) throw error
  }
  return keys.length
}

// Puts a folder where deepagents restores a room it has not seen (download_workspace_directory), so
// the agent's pod gets the files. Returns what `pullRoomChanges` compares the agent's result with.
export async function pushRoomDir(local, dir) {
  const prefix = roomPrefix(dir)
  if (!prefix) throw new Error(`not a room folder: ${dir}`)
  const hashes = new Map()
  for (const rel of await localFiles(local)) {
    const buf = await fs.readFile(path.join(local, rel))
    const { error } = await admin.storage.from('files').upload(`${prefix}/${seedKey(rel)}`, buf, { upsert: true, contentType: 'application/octet-stream' })
    if (error) throw error
    hashes.set(rel, digest(buf))
  }
  const stamps = new Map((await listObjects(prefix)).map((o) => [relOf(prefix, o.key), o.updatedAt]))
  return { hashes, stamps }
}

// deepagents uploads the room after its answer has ended, and uploads every file: the turn is in
// storage once each pushed file has a new stamp — or is gone, deleted by the agent (deepagents
// removes those before it uploads) — and the listing has stopped changing.
async function roomSynced(dir, seeded, { timeoutMs, everyMs }) {
  const prefix = roomPrefix(dir)
  const deadline = Date.now() + (seeded.stamps.size ? timeoutMs : Math.min(timeoutMs, 10000))
  let last = null
  while (Date.now() < deadline) {
    const objects = await listObjects(prefix)
    const now = JSON.stringify(objects.map((o) => [o.key, o.updatedAt]).sort())
    const fresh = (objects.length > 0 || seeded.stamps.size > 0) && [...seeded.stamps].every(([rel, stamp]) => {
      const got = objects.filter((o) => relOf(prefix, o.key) === rel)
      return !got.length || got.some((o) => o.updatedAt !== stamp)
    })
    if (fresh && now === last) return true
    last = now
    await new Promise((r) => setTimeout(r, everyMs))
  }
  return false
}

// The agent's changes into the checkout: files it made, altered or deleted. A pushed file that comes
// back the same is left alone, so a deletion on a shared disk stays deleted. A pushed file that is no
// longer in storage was deleted by the agent on its pod (deepagents removes what the turn deleted):
// it is deleted from the checkout too, so the variation carries the deletion for the owner to review.
export async function pullRoomChanges(dir, seeded, local, { wait = true, timeoutMs = 45000, everyMs = 2000 } = {}) {
  if (wait) await roomSynced(dir, seeded, { timeoutMs, everyMs })
  const copy = await fetchRoomDir(dir)
  const back = copy ? new Set(await localFiles(copy)) : new Set()
  const changed = []
  for (const rel of seeded.hashes.keys()) {
    if (back.has(rel)) continue
    const dest = path.join(local, rel)
    if (!dest.startsWith(path.resolve(local) + path.sep)) continue
    if (await linkOnPath(local, rel)) continue
    await fs.rm(dest, { force: true })
    changed.push(rel)
  }
  if (!copy) return changed
  try {
    for (const rel of back) {
      const buf = await fs.readFile(path.join(copy, rel))
      if (seeded.hashes.get(rel) === digest(buf)) continue
      if (await linkOnPath(local, rel)) continue
      await fs.mkdir(path.dirname(path.join(local, rel)), { recursive: true })
      await fs.writeFile(path.join(local, rel), buf)
      changed.push(rel)
    }
    return changed
  } finally { await rmRoomCopy(copy) }
}

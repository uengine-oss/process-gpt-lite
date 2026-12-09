// A ZIP opened as a folder, wherever it is (2026-12-09 사용자: 「…우리 폴더나 업로드한 파일이든 이메일에 첨부된 zip 파일에 대한 적절한 대응을 할 수
// 있게, 이거 하나의 폴더처럼 이렇게 눌러서 보면 … 그냥 보기만 하는 거는 한번 풀어서 임시 쪽에다가 뒀다가 … 사용자는 폴더처럼 열 수 있으면 좋지.」
// — change openspec/changes/zip-as-folder): a mail's attachment, a file card in a chat, a file of a shared folder.
//
// Where it comes from (from — what the page sends), and who may: exactly who may open the original, checked the way the original is, on
// every request (nothing here is a way around it):
//   {kind: 'mail', card, i, room?}        a mail card's attachment n — lib/mailAttachments.js rawOf (its owner; a colleague in a room the owner
//                                         shares it with)
//   {kind: 'card', msg}                   a file card — lib/fileCards.js openFileCard (cardFor: the room's owner, a private card's person, a
//                                         project's people)
//   {kind: 'folder', slug, path, ref?}    a shared folder's file — lib/folders/readThrough.js blobFor (the raw route's check: role, version,
//                                         reference slots)
// How it is read (the person's 「방법은 맡김」 — design.md):
//   · the archive: fetched once into this server's temporary cache (CACHE.dir/<tenant>/<id>/archive.zip — id: the original's content id, so
//     a new version is a new folder), at most LIMITS.maxArchive
//   · the list: the archive's central directory only (lib/zipRead.js) — nothing is unpacked to list it
//   · a file inside: that entry only, unpacked when it is opened — kept beside the archive when it is at most CACHE.keepEntry (the next
//     opening reads it from there), streamed from the archive as it unpacks when it is larger (nothing of it on the disk)
//   · a document IeumOffice or an ArtCraft app opens (they load only from storage): a private copy of that entry (lib/privateStore.js —
//     zip/<tenant>/<person>/…), by a signed address for OPEN_TTL_S, removed with the cache
//   · the viewer, a text, 「내려받기」: this server's route GET /api/zip/raw, signed for one person for LINK_TTL_S (as a mail attachment's) —
//     the source is resolved and checked again for that person on every request
// The cache is kept CACHE.keepMs after its last use, swept every CACHE.sweepMs and kept under CACHE.maxBytes (the oldest go first) — the
// server's /tmp has a size limit in production (an emptyDir). Nothing here writes an archive's or an entry's name to the log.
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { config } from '../config.js'
import { L } from './lang.js'
import * as Z from './zipRead.js'
import * as P from './privateStore.js'
import { LINK_TTL_S } from './team/mediaLink.js'
import { every } from './every.js'

const T = () => config.tenantId
const MB = 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROOM = /^[\w.:-]{1,120}$/
const SLUG = /^[A-Za-z0-9][\w.-]{0,120}$/
const REF = /^[\w.:/-]{1,120}$/
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code && { code }) })
// (a number from the environment: unset, empty, not a number or below min → the default)
const num = (name, d, min = 0) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) && v >= min ? v : d }

// ---------- settings (설치 · 운영 문서 install/README.md 「ZIP 을 폴더처럼 열기」 표, server/.env.example) ----------
export const LIMITS = {
  maxArchive: num('PRO_ZIP_MAX_ARCHIVE_MB', 200, 1) * MB,   // the archive itself
  maxEntries: num('PRO_ZIP_MAX_ENTRIES', 10000, 1),         // entries in its directory
  maxTotal: num('PRO_ZIP_MAX_TOTAL_MB', 500, 1) * MB,       // all its entries unpacked, as its directory says
  maxEntry: num('PRO_ZIP_MAX_ENTRY_MB', 100, 1) * MB,       // one entry unpacked
  maxRatio: num('PRO_ZIP_MAX_RATIO', 100, 2),               // one entry unpacked ÷ packed (over 1MB unpacked)
}
export const CACHE = {
  dir: process.env.PRO_ZIP_CACHE_DIR || path.join(os.tmpdir(), 'pro-zip-cache'),
  keepMs: num('PRO_ZIP_CACHE_MINUTES', 60, 5) * 60_000,
  maxBytes: num('PRO_ZIP_CACHE_MAX_MB', 1024, 50) * MB,
  keepEntry: num('PRO_ZIP_CACHE_ENTRY_MB', 20, 0) * MB,     // a larger entry is streamed, not kept
  sweepMs: 10 * 60_000,
}
export const OPEN_TTL_S = 10 * 60
// a text the page shows (CSV · Markdown · code): larger ones are offered as a download
export const TEXT_MAX = 2 * MB
// documents opened by an editor that loads from storage (IeumOffice; ArtCraft) — src/components/folders/fileKind.js viewOf 'office' · 'craft'
const EDITOR = new Set(['docx', 'odt', 'xlsx', 'xls', 'xlsm', 'pptx', 'hwp', 'hwpx', 'pdf', 'dxf', 'dwg', 'psd', 'psb', 'svg'])
export const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
  tif: 'image/tiff', tiff: 'image/tiff', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', pdf: 'application/pdf' }
export const extOf = (p) => { const n = String(p || '').split('/').pop(); return n.includes('.') ? n.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) : '' }
export const typeOf = (p) => TYPES[extOf(p)] || 'application/octet-stream'
export const isZipName = (name, type = '') => extOf(name) === 'zip' || /^application\/(x-)?zip(-compressed)?$/i.test(String(type || '').split(';')[0].trim())

// ---------- what the page sends (pure) ----------
// from → the same, checked and in one form (400 otherwise)
export function fromOf(raw) {
  const f = raw && typeof raw === 'object' ? raw : {}
  const i = Number(f.i)
  if (f.kind === 'mail' && UUID.test(String(f.card || '')) && Number.isInteger(i) && i >= 0 && i <= 99 && (!f.room || ROOM.test(String(f.room)))) {
    return { kind: 'mail', card: String(f.card).toLowerCase(), i, ...(f.room ? { room: String(f.room) } : {}) }
  }
  if (f.kind === 'card' && UUID.test(String(f.msg || ''))) return { kind: 'card', msg: String(f.msg).toLowerCase() }
  if (f.kind === 'folder' && SLUG.test(String(f.slug || '')) && typeof f.path === 'string' && f.path && f.path.length <= 1024 && (!f.ref || REF.test(String(f.ref)))) {
    return { kind: 'folder', slug: String(f.slug), path: f.path.normalize('NFC'), ref: String(f.ref || 'main') }
  }
  throw fail(400, L('어느 압축 파일인지 알 수 없어요.', "I can't tell which archive that is."), 'bad_from')
}
// a path inside, as the page names it (one of the list's paths)
export function entryPathOf(raw) {
  const s = typeof raw === 'string' ? raw.normalize('NFC') : ''
  if (!s || s.length > 1024) throw fail(400, L('어느 파일인지 알려 주세요.', 'Say which file.'), 'bad_path')
  return s
}

// ---------- where the bytes come from (the access check is the original's) ----------
// → {id (the original's content: a storage key or a git blob), name, fetchTo(file, max)}. deps.sourceOf: tests give theirs.
async function storageTo(bucket, key, file, max) {
  if (!P.safeKey(key)) throw fail(404, L('파일을 찾지 못했어요.', "I couldn't find the file."))
  const p = key.split('/').map(encodeURIComponent).join('/')
  const r = await fetch(`${config.supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${p}`, { headers: { Authorization: `Bearer ${config.serviceKey}`, apikey: config.serviceKey } })
  if (!r.ok || !r.body) { await r.body?.cancel().catch(() => {}); throw fail(410, L('파일을 가져오지 못했어요.', "Couldn't fetch the file.")) }
  if (Number(r.headers.get('content-length')) > max) { await r.body.cancel().catch(() => {}); throw tooLarge(max) }
  await pipeline(Readable.fromWeb(r.body), cap(max), fs.createWriteStream(file, { flags: 'wx' }))
}
const tooLarge = (max) => fail(413, L(`압축 파일이 너무 커서 앱 안에서 열지 않아요(${Math.round(max / MB)}MB 초과). 내려받아 확인해 주세요.`,
  `The archive is too large to open in the app (over ${Math.round(max / MB)} MB). Download it instead.`), 'archive_big')
// a stream that stops past max bytes
const cap = (max) => { let n = 0; return new Transform({ transform(c, _e, done) { n += c.length; done(n > max ? tooLarge(max) : null, c) } }) }

export async function sourceOf(user, from) {
  if (from.kind === 'mail') {
    const MA = await import('./mailAttachments.js')
    const f = await MA.rawOf(user, from.card, from.i, { room: from.room || '' })
    return { id: `p:${f.key}`, name: f.name, fetchTo: (file, max) => storageTo(P.BUCKET, f.key, file, max) }
  }
  if (from.kind === 'card') {
    const FC = await import('./fileCards.js')
    const c = await FC.openFileCard(user, from.msg)
    const name = String(c?.name || 'archive.zip')
    if (c?.private?.key && P.safeKey(c.private.key)) return { id: `p:${c.private.key}`, name, fetchTo: (file, max) => storageTo(P.BUCKET, c.private.key, file, max) }
    const o = P.objectOfUrl(c?.url)
    if (!o) throw fail(415, L('이 파일은 앱의 저장소에 있지 않아 압축을 풀어 볼 수 없어요.', "This file isn't in the app's storage, so it can't be opened as a folder."), 'not_here')
    return { id: `s:${o.bucket}/${o.key}`, name, fetchTo: (file, max) => storageTo(o.bucket, o.key, file, max) }
  }
  const RT = await import('./folders/readThrough.js')
  const G = await import('./folders/git.js')
  const b = await RT.blobFor(user, from.slug, from.path, from.ref)
  return {
    id: `g:${b.blob}`, name: path.posix.basename(b.rel),
    fetchTo: async (file, max) => {
      const size = Number(String(await G.git(b.src.repo_path, ['cat-file', '-s', b.blob], { check: false })).trim())
      if (size > max) throw tooLarge(max)
      await fs.promises.writeFile(file, await G.git(b.src.repo_path, ['cat-file', 'blob', b.blob], { buffer: true }), { flag: 'wx' })
    },
  }
}

// ---------- the cache ----------
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex')
const busy = new Map()            // a cache folder → how many readings hold it (never swept meanwhile)
const inflight = new Map()        // a file being made → its promise
const hold = (dir) => { busy.set(dir, (busy.get(dir) || 0) + 1); return () => { const n = (busy.get(dir) || 1) - 1; if (n) busy.set(dir, n); else busy.delete(dir) } }
export const dirFor = (id, { dir = CACHE.dir, tenant = T() } = {}) => path.join(dir, P.seg(tenant), sha(`${tenant}\n${id}`).slice(0, 32))
const exists = (f) => fs.promises.stat(f).then((s) => s.isFile(), () => false)
const touch = (d) => { const now = new Date(); return fs.promises.utimes(d, now, now).catch(() => {}) }
// one maker of a file at a time; others wait for it. make(tmp) writes tmp, which then becomes file
async function once(file, make) {
  if (await exists(file)) return file
  let job = inflight.get(file)
  if (!job) {
    job = (async () => {
      const tmp = `${file}.part-${crypto.randomBytes(4).toString('hex')}`
      try { await make(tmp); await fs.promises.rename(tmp, file) } catch (e) { await fs.promises.rm(tmp, { force: true }).catch(() => {}); throw e }
      return file
    })().finally(() => inflight.delete(file))
    inflight.set(file, job)
  }
  return job
}
// the archive in the cache → {dir, file, release}
async function archiveOf(src, { cache = CACHE, limits = LIMITS } = {}) {
  const dir = dirFor(src.id, { dir: cache.dir })
  const release = hold(dir)
  try {
    await fs.promises.mkdir(dir, { recursive: true })
    const file = await once(path.join(dir, 'archive.zip'), (tmp) => src.fetchTo(tmp, limits.maxArchive))
    await touch(dir)
    return { dir, file, release }
  } catch (e) { release(); throw e }
}
const ZIP_FAIL = {
  broken: () => fail(422, L('압축 파일이 깨져 있어 열 수 없어요. 내려받아 확인해 주세요.', "The archive is damaged and can't be opened. Download it to check."), 'broken'),
  too_many: (l) => fail(413, L(`안에 든 파일이 너무 많아 열지 않아요(${l.maxEntries.toLocaleString('ko-KR')}개 초과). 내려받아 확인해 주세요.`,
    `It holds too many files to open (over ${l.maxEntries.toLocaleString('en-US')}). Download it instead.`), 'too_many'),
  too_big: (l) => fail(413, L(`풀면 너무 커지는 압축 파일이라 열지 않아요(${Math.round(l.maxTotal / MB)}MB 초과). 내려받아 확인해 주세요.`,
    `Unpacked it would be too large to open (over ${Math.round(l.maxTotal / MB)} MB). Download it instead.`), 'too_big'),
}
const asZipFail = (e, limits) => (ZIP_FAIL[e?.code] ? ZIP_FAIL[e.code](limits) : e)
// the directory, read once per archive (kept beside it)
async function directoryOf(a, limits) {
  const f = path.join(a.dir, 'list.json')
  try { return JSON.parse(await fs.promises.readFile(f, 'utf8')) } catch { /* not read yet */ }
  const d = await Z.readDirectory(a.file, limits).catch((e) => { throw asZipFail(e, limits) })
  await fs.promises.writeFile(f, JSON.stringify(d)).catch(() => {})
  return d
}

// ---------- the list ----------
// → {name, size, count (files), total (bytes unpacked), encrypted, skipped (a Mac's own entries), limits: {entryMb}, entries: [{path, dir?, size, csize?, why?}]}
export async function list(user, rawFrom, { deps = {}, cache = CACHE, limits = LIMITS } = {}) {
  const from = fromOf(rawFrom)
  const src = await (deps.sourceOf || sourceOf)(user, from)
  const a = await archiveOf(src, { cache, limits })
  try {
    const d = await directoryOf(a, limits)
    return { name: src.name, size: d.size, count: d.count, total: d.total, encrypted: d.encrypted, skipped: d.skipped, limits: { entryMb: Math.round(limits.maxEntry / MB) },
      entries: d.entries.map((e) => ({ path: e.path, ...(e.dir ? { dir: true } : { size: e.size }), ...(e.why ? { why: e.why } : {}) })) }
  } finally { a.release() }
}

// why an entry is not opened, in words
const WHY = {
  escape: () => L('압축 파일 밖을 가리키는 경로라 열지 않아요.', 'Its path points outside the archive, so it is not opened.'),
  absolute: () => L('절대 경로로 든 파일이라 열지 않아요.', 'It is stored with an absolute path, so it is not opened.'),
  name: () => L('이름이 올바르지 않아 열지 않아요.', "Its name isn't valid, so it is not opened."),
  link: () => L('바로 가기(링크)라 열지 않아요.', 'It is a link, so it is not opened.'),
  encrypted: () => L('암호가 걸린 파일이라 열 수 없어요. 압축 파일을 내려받아 암호를 넣고 풀어 주세요.', 'It is password-protected. Download the archive and unpack it with the password.'),
  method: () => L('이 앱이 풀지 못하는 압축 방식이에요. 내려받아 풀어 주세요.', "It is packed in a way this app can't unpack. Download it instead."),
  big: (l) => L(`풀면 ${Math.round(l.maxEntry / MB)}MB 를 넘는 파일이라 열지 않아요.`, `Unpacked it is over ${Math.round(l.maxEntry / MB)} MB, so it is not opened.`),
  ratio: () => L('풀면 지나치게 커지는 파일이라 열지 않아요.', 'It grows too much when unpacked, so it is not opened.'),
  broken: () => L('깨진 파일이라 열 수 없어요.', "It is damaged and can't be opened."),
}
export const whyText = (why, limits = LIMITS) => (WHY[why] || WHY.broken)(limits)

// one entry, for this person: the source checked again, the archive, the entry (found by its path) → {src, a, e}
async function entryOf(user, from, p, { deps = {}, cache = CACHE, limits = LIMITS } = {}) {
  const src = await (deps.sourceOf || sourceOf)(user, from)
  const a = await archiveOf(src, { cache, limits })
  try {
    const d = await directoryOf(a, limits)
    const e = d.entries.find((x) => x.path === p && !x.dir)
    if (!e) throw fail(404, L('압축 파일 안에서 그 파일을 찾지 못했어요.', "I couldn't find that file in the archive."), 'no_entry')
    if (e.why) throw fail(422, whyText(e.why, limits), e.why)
    return { src, a, e }
  } catch (err) { a.release(); throw err }
}
const entryFile = (a, e) => path.join(a.dir, 'e', `${sha(e.path).slice(0, 32)}.${extOf(e.path) || 'bin'}`)
// the entry unpacked into the cache (at most keepEntry), else null — a damaged one throws (422 broken)
async function keptEntry(a, e, { cache = CACHE, limits = LIMITS } = {}) {
  if (e.size > cache.keepEntry) return null
  await fs.promises.mkdir(path.join(a.dir, 'e'), { recursive: true })
  return once(entryFile(a, e), async (tmp) => {
    await pipeline(await Z.entryStream(a.file, e), fs.createWriteStream(tmp, { flags: 'wx' }))
  }).catch((err) => { throw err?.code === 'broken' ? fail(422, whyText('broken', limits), 'broken') : err })
}

// ---------- the signed address of the route (as lib/mailAttachments.js signAtt) ----------
// /zip/raw?f=<from>&e=<path>&u=<person>&exp=<unix s>[&d=1]&sig=<base64url HMAC-SHA256> — the signature covers the tenant, the source, the
// entry's path, the person, the expiry and whether it is a download, under a key only the server holds (its service key with a label of its own).
const LABEL = 'pgpt-lite/zip-entry-link/v1'
const STEP_S = 5 * 60
const MAX_AHEAD_S = LINK_TTL_S + STEP_S + 60
const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64url')
const unb64 = (s) => { try { return Buffer.from(String(s || ''), 'base64url').toString('utf8') } catch { return '' } }
// a from as the address carries it (and back) — compact, and the same however the page wrote it
export const fromToken = (f) => b64(JSON.stringify(f.kind === 'mail' ? ['m', f.card, f.i, f.room || ''] : f.kind === 'card' ? ['c', f.msg] : ['f', f.slug, f.path, f.ref || 'main']))
export function fromOfToken(t) {
  let a
  try { a = JSON.parse(unb64(t)) } catch { return null }
  if (!Array.isArray(a)) return null
  try {
    if (a[0] === 'm') return fromOf({ kind: 'mail', card: a[1], i: a[2], room: a[3] || undefined })
    if (a[0] === 'c') return fromOf({ kind: 'card', msg: a[1] })
    if (a[0] === 'f') return fromOf({ kind: 'folder', slug: a[1], path: a[2], ref: a[3] })
  } catch { /* not one */ }
  return null
}
export function linkKeyOf(secret) {
  if (!secret) throw new Error('no secret to sign zip links with')
  return crypto.createHmac('sha256', String(secret)).update(LABEL).digest()
}
const payload = ({ tenant, f, e, u, exp, d }) => ['v1', String(tenant || ''), String(f), b64(e), String(u).toLowerCase(), String(exp), d ? '1' : '0'].join('|')
const mac = (key, p) => crypto.createHmac('sha256', key).update(p).digest()
export function signEntry({ key, tenant, from, path: p, userId, download = false, now = Date.now(), exp }) {
  if (!UUID.test(String(userId))) throw new Error('a person is needed')
  const f = fromToken(from)
  const x = exp ?? Math.ceil((Math.floor(now / 1000) + LINK_TTL_S) / STEP_S) * STEP_S
  const sig = mac(key, payload({ tenant, f, e: p, u: userId, exp: x, d: download })).toString('base64url')
  return `/zip/raw?f=${f}&e=${b64(p)}&u=${encodeURIComponent(String(userId).toLowerCase())}&exp=${x}${download ? '&d=1' : ''}&sig=${sig}`
}
// 'ok' | 'expired' | 'bad' → with the from and the path when ok
export function verifyEntry({ key, tenant, f, e, u, exp, d, sig, now = Date.now() }) {
  const x = String(exp ?? '')
  const from = fromOfToken(f)
  const p = unb64(e)
  if (!from || !p || !UUID.test(String(u || '')) || !/^\d{1,12}$/.test(x) || !/^[A-Za-z0-9_-]{43}$/.test(String(sig || ''))) return { v: 'bad' }
  const want = mac(key, payload({ tenant, f: fromToken(from), e: p, u, exp: x, d: d === '1' || d === true }))
  const got = Buffer.from(String(sig), 'base64url')
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return { v: 'bad' }
  const t = Math.floor(now / 1000)
  if (Number(x) > t + MAX_AHEAD_S) return { v: 'bad' }
  return Number(x) <= t ? { v: 'expired' } : { v: 'ok', from, path: p, download: d === '1' || d === true }
}
let linkKey = null
const key = () => (linkKey ||= linkKeyOf(config.serviceKey))
export const linkFor = (from, p, userId, { download = false } = {}) => signEntry({ key: key(), tenant: T(), from, path: p, userId, download })
export const checkLink = (qs) => verifyEntry({ key: key(), tenant: T(), f: qs.f, e: qs.e, u: qs.u, exp: qs.exp, d: qs.d, sig: qs.sig })

// ---------- opening one ----------
// POST /zip/link {from, path} → {name, size, url (shown in place — the viewer, a text), download (「내려받기」), text?: too large to show}. The
// entry is unpacked now (a damaged one says so here, before the page shows anything).
export async function link(user, rawFrom, rawPath, opts = {}) {
  const from = fromOf(rawFrom)
  const p = entryPathOf(rawPath)
  const { a, e } = await entryOf(user, from, p, opts)
  try {
    await keptEntry(a, e, opts)
    const name = p.split('/').pop()
    return { name, path: p, size: e.size, url: linkFor(from, p, user.id), download: linkFor(from, p, user.id, { download: true }), ...(e.size > TEXT_MAX ? { textTooLarge: true } : {}) }
  } finally { a.release() }
}
// POST /zip/editor {from, path} → {url (a signed storage address, OPEN_TTL_S), name} — a document an editor opens (it loads only from storage),
// read only: a private copy of that entry for this person, made once
export async function editor(user, rawFrom, rawPath, opts = {}) {
  const from = fromOf(rawFrom)
  const p = entryPathOf(rawPath)
  if (!EDITOR.has(extOf(p))) throw fail(400, L('편집기로 여는 형식이 아니에요.', "That isn't a kind of file an editor opens."), 'not_editor')
  const { src, a, e } = await entryOf(user, from, p, opts)
  try {
    const k = `zip/${P.seg(T())}/${String(user.id).toLowerCase()}/${sha(`${T()}\n${src.id}`).slice(0, 24)}/${sha(p).slice(0, 24)}.${extOf(p) || 'bin'}`
    if (!(await (opts.deps?.exists || P.exists)(k))) {
      const f = await keptEntry(a, e, opts)
      const buf = f ? await fs.promises.readFile(f) : await streamToBuffer(await Z.entryStream(a.file, e), e.size)
      await (opts.deps?.put || P.put)(k, buf, typeOf(p))
    }
    return { name: p.split('/').pop(), path: p, url: await (opts.deps?.signedUrl || P.signedUrl)(k, OPEN_TTL_S) }
  } finally { a.release() }
}
async function streamToBuffer(s, max) {
  const out = []
  let n = 0
  for await (const c of s) { n += c.length; if (n > max) throw fail(422, whyText('broken'), 'broken'); out.push(c) }
  return Buffer.concat(out)
}

// GET /zip/raw — the bytes of one entry for the person the address names, checked again → {name, type, size, file?, stream?(), release}
export async function rawOf(user, from, p, opts = {}) {
  const { a, e } = await entryOf(user, from, p, opts)
  try {
    const f = await keptEntry(a, e, opts)
    return { name: p.split('/').pop(), type: typeOf(p), size: e.size, ...(f ? { file: f } : { stream: () => Z.entryStream(a.file, e) }), release: a.release }
  } catch (err) { a.release(); throw err }
}

// ---------- the sweep ----------
const sizeOf = async (d) => {
  let n = 0
  const walk = async (x) => {
    for (const it of await fs.promises.readdir(x, { withFileTypes: true }).catch(() => [])) {
      const p = path.join(x, it.name)
      if (it.isDirectory()) await walk(p)
      else n += (await fs.promises.stat(p).catch(() => ({ size: 0 }))).size
    }
  }
  await walk(d)
  return n
}
// The cache folders not used for keepMs go (none being read now); then, over maxBytes, the least recently used go first. The editors'
// private copies (zip/<tenant>/… in the private bucket) older than keepMs go too (removeCopies: tests give theirs). → {removed, bytes, copies}
export async function sweep({ dir = CACHE.dir, keepMs = CACHE.keepMs, maxBytes = CACHE.maxBytes, now = Date.now(), removeCopies = sweepCopies } = {}) {
  let removed = 0
  const left = []
  for (const t of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (!t.isDirectory()) continue
    for (const it of await fs.promises.readdir(path.join(dir, t.name), { withFileTypes: true }).catch(() => [])) {
      const d = path.join(dir, t.name, it.name)
      if (!it.isDirectory() || busy.has(d)) continue
      const st = await fs.promises.stat(d).catch(() => null)
      if (!st) continue
      if (now - st.mtimeMs > keepMs) { await fs.promises.rm(d, { recursive: true, force: true }).catch(() => {}); removed++ } else left.push({ d, at: st.mtimeMs, size: await sizeOf(d) })
    }
  }
  let bytes = left.reduce((s, x) => s + x.size, 0)
  for (const x of left.sort((a, b) => a.at - b.at)) {
    if (bytes <= maxBytes) break
    if (busy.has(x.d)) continue
    await fs.promises.rm(x.d, { recursive: true, force: true }).catch(() => {})
    removed++
    bytes -= x.size
  }
  const copies = await removeCopies(keepMs).catch(() => 0)
  if (removed || copies) console.log(`[zip] cache: removed ${removed} folder(s), ${copies} editor copy(ies)`)
  return { removed, bytes, copies }
}
async function sweepCopies(keepMs) {
  const { q, admin } = await import('./supa.js')
  const rows = await q(`select name from storage.objects where bucket_id=$1 and starts_with(name, 'zip/') and coalesce(updated_at, created_at) < now() - make_interval(secs => $2) limit 500`,
    [P.BUCKET, Math.round(keepMs / 1000)])
  if (!rows.length) return 0
  const { error } = await admin.storage.from(P.BUCKET).remove(rows.map((r) => r.name))
  if (error) throw error
  return rows.length
}
// (on start — after a minute — and every sweepMs; PRO_ZIP_CACHE_SWEEP=0 leaves it to whoever calls sweep())
if (process.env.PRO_ZIP_CACHE_SWEEP !== '0') every(CACHE.sweepMs, () => sweep(), { first: 60_000 })

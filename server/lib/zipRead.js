// A ZIP read as a folder (2026-12-09 사용자: 「…이메일에 첨부된 zip 파일에 대한 적절한 대응을 할 수 있게, 이거 하나의 폴더처럼 이렇게 눌러서 보면
// 안쪽의 내용을 … 파일 열어보기라든지 이런 것들이 가능해야 될 것 같아요」 — change openspec/changes/zip-as-folder). Nothing here knows where the
// archive came from or who asks (lib/zipFolder.js does): only the bytes of one archive file on this server's disk.
//   readDirectory(file)   the list — read from the archive's central directory only (its end, then the directory itself): never the files'
//                         data. Each entry: its path (made safe), size, compressed size; entries that cannot be opened say why.
//   entryStream(file, e)  one entry's bytes, inflated as they are read (stored · deflate), counted, and checked (CRC-32) at the end.
// Safety, by the archive's own bytes (never by what a name means):
//   · a path that climbs out (..), starts at a root (/ · C:) or holds control characters is not listed as a file (blocked: escape · absolute · name)
//   · a link (a Unix symlink's mode) is not followed or opened (blocked: link)
//   · an encrypted entry (flag bit 0, AES method 99, strong encryption) is listed as one, never read (blocked: encrypted)
//   · a zip bomb: more entries than maxEntries or more than maxTotal bytes once unpacked refuses the archive (too_many · too_big); one entry
//     over maxEntry or unpacking more than maxRatio times its packed size (when over RATIO_FLOOR) is not opened (blocked: big · ratio); while
//     reading, an entry that unpacks to more than it said stops there (broken)
//   · a name without the UTF-8 flag: UTF-8 when its bytes are valid UTF-8 (a Mac's archive), else CP949 (an older Korean Windows), else Latin-1
// Formats: stored (0) and deflate (8); ZIP64 sizes and offsets; the Info-ZIP Unicode path field. Anything else is listed and not opened
// (blocked: method). Archives spanning several disks are refused (broken).
import fs from 'node:fs'
import zlib from 'node:zlib'
import { Transform } from 'node:stream'

export const RATIO_FLOOR = 1024 * 1024
const MAX_COMMENT = 0xffff
const EOCD = 0x06054b50, EOCD64 = 0x06064b50, LOC64 = 0x07064b50, CEN = 0x02014b50, LOC = 0x04034b50
const fail = (code, more = {}) => Object.assign(new Error(code), { code, ...more })

// ---------- names (pure) ----------
const utf8Strict = new TextDecoder('utf-8', { fatal: true })
const utf8 = new TextDecoder('utf-8')
// (WHATWG 「euc-kr」 is Windows code page 949 — the whole of CP949, not only the 2,350 EUC-KR syllables)
const cp949 = new TextDecoder('euc-kr', { fatal: true })
const latin1 = new TextDecoder('latin1')
// → {name, how: 'utf8' | 'unicode-field' | 'ascii' | 'utf8-unflagged' | 'cp949' | 'latin1'}
export function decodeName(bytes, { flags = 0, unicode = null } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
  if (unicode != null) return { name: unicode.normalize('NFC'), how: 'unicode-field' }
  if (flags & 0x800) return { name: utf8.decode(b).normalize('NFC'), how: 'utf8' }
  if (b.every((x) => x < 0x80)) return { name: latin1.decode(b), how: 'ascii' }
  try { return { name: utf8Strict.decode(b).normalize('NFC'), how: 'utf8-unflagged' } } catch { /* not UTF-8 */ }
  try { return { name: cp949.decode(b).normalize('NFC'), how: 'cp949' } } catch { /* not CP949 */ }
  return { name: latin1.decode(b), how: 'latin1' }
}

// A name inside the archive as a path in the folder view → {path} | {why: 'escape' | 'absolute' | 'name'}; a folder's own entry ends in '/'
export function safePath(raw) {
  const s = String(raw ?? '').replace(/\\/g, '/')
  // (control characters, a NUL: no file of a folder is called that)
  if (/[\u0000-\u001f\u007f]/.test(s)) return { why: 'name' }
  if (s.startsWith('/') || /^[A-Za-z]:/.test(s)) return { why: 'absolute' }
  const parts = s.split('/').filter((p) => p && p !== '.')
  if (parts.some((p) => p === '..')) return { why: 'escape' }
  if (!parts.length || s.length > 1024 || parts.length > 64 || parts.some((p) => p.length > 255)) return { why: 'name' }
  return { path: parts.join('/') }
}
// what a Mac adds to an archive (its resource forks, its folder settings): not files of the folder — left out of the list, counted
export const macJunk = (p) => p === '__MACOSX' || p.startsWith('__MACOSX/') || p === '.DS_Store' || p.endsWith('/.DS_Store')

// ---------- the archive's end (pure, on its last bytes) ----------
// tail: the archive's last bytes (at most 22 + 65535 + 20), at: where tail starts in the file → {entries, cdSize, cdOffset, zip64} or throws broken
export function findEnd(tail, at, fileSize) {
  const b = Buffer.isBuffer(tail) ? tail : Buffer.from(tail)
  let found = -1
  for (let i = b.length - 22; i >= 0; i--) {
    if (b.readUInt32LE(i) !== EOCD) continue
    // (the comment length must reach the end of the file — a signature inside a comment is not the end)
    if (i + 22 + b.readUInt16LE(i + 20) === b.length) { found = i; break }
    if (found < 0) found = i
  }
  if (found < 0) throw fail('broken')
  const disk = b.readUInt16LE(found + 4), cdDisk = b.readUInt16LE(found + 6)
  let entries = b.readUInt16LE(found + 10), cdSize = b.readUInt32LE(found + 12), cdOffset = b.readUInt32LE(found + 16)
  let zip64 = null
  const loc = found - 20
  if (loc >= 0 && b.readUInt32LE(loc) === LOC64) {
    zip64 = { offset: Number(b.readBigUInt64LE(loc + 8)), disks: b.readUInt32LE(loc + 16) }
    if (zip64.disks > 1) throw fail('broken', { why: 'spanned' })
  } else if (disk !== 0 || cdDisk !== 0) throw fail('broken', { why: 'spanned' })
  return { entries, cdSize, cdOffset, zip64, eocdAt: at + found, fileSize }
}
// the ZIP64 end record (56 bytes at end.zip64.offset) → the real counts and place of the directory
export function readEnd64(rec, end) {
  const b = Buffer.isBuffer(rec) ? rec : Buffer.from(rec)
  if (b.length < 56 || b.readUInt32LE(0) !== EOCD64) throw fail('broken')
  if (b.readUInt32LE(16) !== 0 || b.readUInt32LE(20) !== 0) throw fail('broken', { why: 'spanned' })
  return { ...end, entries: Number(b.readBigUInt64LE(32)), cdSize: Number(b.readBigUInt64LE(40)), cdOffset: Number(b.readBigUInt64LE(48)) }
}

// ---------- the central directory (pure, on its bytes) ----------
// cd: the directory's bytes → [{raw: {nameBytes, flags, method, crc, csize, size, offset, made, attrs}, name, how}] — every record, as it is
export function parseDirectory(cd, count) {
  const b = Buffer.isBuffer(cd) ? cd : Buffer.from(cd)
  const out = []
  let p = 0
  for (let n = 0; n < count; n++) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== CEN) throw fail('broken')
    const made = b.readUInt16LE(p + 4), flags = b.readUInt16LE(p + 8), method = b.readUInt16LE(p + 10)
    const crc = b.readUInt32LE(p + 16)
    let csize = b.readUInt32LE(p + 20), size = b.readUInt32LE(p + 24)
    const nlen = b.readUInt16LE(p + 28), xlen = b.readUInt16LE(p + 30), clen = b.readUInt16LE(p + 32)
    let disk = b.readUInt16LE(p + 34)
    const attrs = b.readUInt32LE(p + 38)
    let offset = b.readUInt32LE(p + 42)
    if (p + 46 + nlen + xlen + clen > b.length) throw fail('broken')
    const nameBytes = b.subarray(p + 46, p + 46 + nlen)
    let unicode = null
    // the extra fields: ZIP64 sizes (only the ones the record left at their maximum, in this order) and the Unicode path
    for (let x = p + 46 + nlen, end = x + xlen; x + 4 <= end;) {
      const id = b.readUInt16LE(x), len = b.readUInt16LE(x + 2), d = x + 4
      if (d + len > end) break
      if (id === 0x0001) {
        let q = d
        const take = () => { const v = q + 8 <= d + len ? Number(b.readBigUInt64LE(q)) : null; q += 8; return v }
        if (size === 0xffffffff) size = take() ?? size
        if (csize === 0xffffffff) csize = take() ?? csize
        if (offset === 0xffffffff) offset = take() ?? offset
        if (disk === 0xffff && q + 4 <= d + len) disk = b.readUInt32LE(q)
      } else if (id === 0x7075 && len >= 5 && b[d] === 1) {
        // (the name it stands for must be this record's name: a field left from before a rename is not taken)
        if (b.readUInt32LE(d + 1) === zlib.crc32(nameBytes)) { try { unicode = utf8Strict.decode(b.subarray(d + 5, d + len)) } catch { /* not UTF-8: the record's name */ } }
      }
      x = d + len
    }
    const { name, how } = decodeName(nameBytes, { flags, unicode })
    out.push({ raw: { flags, method, crc, csize, size, offset, made, attrs, disk }, name, how })
    p += 46 + nlen + xlen + clen
  }
  return out
}

// One record as the folder view lists it → {path, dir, size, csize, why?} or {skip: true} (a Mac's own) — limits: {maxEntry, maxRatio}
const hostOf = (made) => made >> 8
const unixMode = (r) => ([3, 19].includes(hostOf(r.made)) ? (r.attrs >>> 16) : 0)
export function entryOf(rec, { maxEntry = Infinity, maxRatio = Infinity } = {}) {
  const r = rec.raw
  const dir = /[/\\]$/.test(rec.name) || (hostOf(r.made) === 0 && (r.attrs & 0x10) === 0x10 && r.size === 0)
  const sp = safePath(rec.name)
  if (sp.why) return { path: rec.name, dir, size: r.size, csize: r.csize, why: sp.why }
  if (macJunk(sp.path)) return { skip: true }
  const e = { path: sp.path, dir, size: dir ? 0 : r.size, csize: dir ? 0 : r.csize, method: r.method, crc: r.crc, offset: r.offset, flags: r.flags }
  if (r.disk) return { ...e, why: 'broken' }
  if ((unixMode(r) & 0o170000) === 0o120000) return { ...e, why: 'link' }
  if (dir) return e
  if ((r.flags & 0x1) || (r.flags & 0x40) || r.method === 99) return { ...e, why: 'encrypted' }
  if (r.method !== 0 && r.method !== 8) return { ...e, why: 'method' }
  if (r.size > maxEntry) return { ...e, why: 'big' }
  if (r.size > RATIO_FLOOR && (r.csize === 0 || r.size / r.csize > maxRatio)) return { ...e, why: 'ratio' }
  if (r.method === 0 && r.csize !== r.size) return { ...e, why: 'broken' }
  return e
}

// ---------- the archive on disk ----------
async function readAt(fh, pos, len) {
  const buf = Buffer.alloc(len)
  let got = 0
  while (got < len) {
    const { bytesRead } = await fh.read(buf, got, len - got, pos + got)
    if (!bytesRead) break
    got += bytesRead
  }
  return got === len ? buf : buf.subarray(0, got)
}

// The folder view of an archive file → {entries: [{path, dir, size, csize, method, crc, offset, flags, why?}], count, total, encrypted, skipped}
// — files and folders (a folder only its own entry says is listed too: an empty one), one entry per path (the first). Throws {code}: broken ·
// too_many · too_big. limits: {maxEntries, maxTotal, maxEntry, maxRatio}
export async function readDirectory(file, { maxEntries = 10000, maxTotal = Infinity, maxEntry = Infinity, maxRatio = Infinity } = {}) {
  const fh = await fs.promises.open(file, 'r')
  try {
    const { size: fileSize } = await fh.stat()
    if (fileSize < 22) throw fail('broken')
    const tailLen = Math.min(fileSize, 22 + MAX_COMMENT + 20)
    let end = findEnd(await readAt(fh, fileSize - tailLen, tailLen), fileSize - tailLen, fileSize)
    if (end.zip64) end = readEnd64(await readAt(fh, end.zip64.offset, 56), end)
    if (end.entries > maxEntries) throw fail('too_many', { count: end.entries })
    if (end.cdOffset + end.cdSize > fileSize || end.cdSize > 64 * 1024 * 1024) throw fail('broken')
    const recs = parseDirectory(await readAt(fh, end.cdOffset, end.cdSize), end.entries)
    const total = recs.reduce((s, r) => s + (r.raw.size || 0), 0)
    if (total > maxTotal) throw fail('too_big', { total })
    const seen = new Set()
    const entries = []
    let skipped = 0
    for (const rec of recs) {
      const e = entryOf(rec, { maxEntry, maxRatio })
      if (e.skip) { skipped++; continue }
      // (a name refused as a path keeps its raw name: it is kept apart from a file of that path)
      const k = e.method === undefined ? `!${e.path}` : e.path
      if (seen.has(k)) { skipped++; continue }
      seen.add(k)
      entries.push(e)
    }
    return { entries, count: entries.filter((e) => !e.dir).length, total, encrypted: entries.some((e) => e.why === 'encrypted'), skipped, size: fileSize }
  } finally { await fh.close() }
}

// One entry's bytes (a stream): from its local header, its data only, inflated when it is deflated — at most e.size bytes (more: broken), and
// its CRC-32 checked at the end (another: broken). e: an entry readDirectory listed, without why.
export async function entryStream(file, e) {
  if (e.why) throw fail(e.why)
  if (e.dir) throw fail('dir')
  const fh = await fs.promises.open(file, 'r')
  let start, size
  try {
    size = (await fh.stat()).size
    const h = await readAt(fh, e.offset, 30)
    if (h.length < 30 || h.readUInt32LE(0) !== LOC) throw fail('broken')
    start = e.offset + 30 + h.readUInt16LE(26) + h.readUInt16LE(28)
  } finally { await fh.close() }
  if (start + e.csize > size) throw fail('broken')
  const raw = e.csize ? fs.createReadStream(file, { start, end: start + e.csize - 1 }) : null
  let n = 0, crc = 0
  const check = new Transform({
    transform(chunk, _enc, done) {
      n += chunk.length
      if (n > e.size) return done(fail('broken', { why: 'longer' }))
      crc = zlib.crc32(chunk, crc)
      done(null, chunk)
    },
    flush(done) { done(n !== e.size || (crc >>> 0) !== (e.crc >>> 0) ? fail('broken', { why: n !== e.size ? 'shorter' : 'crc' }) : null) },
  })
  if (!raw) { check.end(); return check }
  const src = e.method === 8 ? raw.pipe(zlib.createInflateRaw()) : raw
  const bad = (err) => check.destroy(err?.code === 'broken' ? err : fail('broken', { why: 'inflate' }))
  raw.on('error', bad)
  if (src !== raw) src.on('error', bad)
  check.on('close', () => { raw.destroy(); if (src !== raw) src.destroy() })
  return src.pipe(check)
}

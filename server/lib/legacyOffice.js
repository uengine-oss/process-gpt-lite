// The text of the old binary Office files — Word 97–2003 (.doc), Excel 97–2003 (.xls) and PowerPoint 97–2003 (.ppt) — for every reader
// that takes text out of a document (lib/folders/indexer.js extract: drive_read, gmail_attachment_read, the shared folders' index and
// folder_read). 2026-12-03 production: a customer's contract and NDA came as .doc attachments of an old mail and as Drive files; drive_read
// answered "can't be read", and the agent gave up without drafting anything.
// Which format a file is comes from its bytes, not its name: an OLE compound file (D0 CF 11 E0 A1 B1 1A E1) is told by its streams
// (WordDocument · Workbook/Book · PowerPoint Document), and a zip package under an old name (a .docx renamed .doc) is read as the package.
// A file the format locks with a password says so (encrypted) instead of giving scrambled text.
// These files come from outside (a mail's attachment, a shared Drive file, a shared folder), so nothing here trusts them (independent
// review 12-03: a .doc whose sector chains ran backwards made cfb's reader build one copy of the file per sector — 1.5 MB → 2.5 GB of
// memory outside the JS heap, which a worker's heap limit does not stop):
//   · the container is read by the small reader below (openOle): only the streams a format needs, every sector at most once across all of
//     them (a chain that comes back to a sector, leaves the file or runs longer than the file is refused), the input at most OLE_MAX.bytes and
//     each stream at most OLE_MAX.stream — so what it holds is a fixed multiple of the input, whatever the chains say;
//   · Word's text: word-extractor's Word layer (MIT, pure JS — lib/word-ole-extractor.js), given the two streams this reader took out, never
//     its own container reader; its tables are checked first (wordPieces: every piece inside the stream, together at most twice it, no more
//     pieces than the characters the document claims; the header and property tables inside the table stream; and the work word-extractor's
//     piece lookups would take — it finds a piece by a linear scan for every header and every formatting run — kept under WORD_MAX.work);
//   · Excel and PowerPoint: their records walked here, one at a time, with caps on cells and characters;
//   · the parsing runs in a worker thread with a time and heap limit, at most LEGACY_LIMITS.parsers at once (a short line waits, a longer one
//     is answered busy) — extractLegacy. A file that cannot be read says why (failed: too_big · corrupt · unsupported · timeout · busy · parse).
import { Worker } from 'node:worker_threads'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

export const LEGACY = new Set(['doc', 'xls', 'ppt'])
const NEWER = { doc: 'docx', xls: 'xlsx', ppt: 'pptx' }
export const isOle = (b) => !!b && b.length >= 8 && b.readUInt32BE(0) === 0xd0cf11e0 && b.readUInt32BE(4) === 0xa1b11ae1
export const isZip = (b) => !!b && b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && [3, 5, 7].includes(b[2])

// The kind to read a file as: an OLE file whatever its name ('ole' — its streams say which), a zip package under an old Office name as
// the newer format, anything else by its name (ext)
export function readAs(ext, buf) {
  if (isOle(buf)) return 'ole'
  if (isZip(buf) && NEWER[ext]) return NEWER[ext]
  return ext
}

// ---------- the container (MS-CFB), read with bounds ----------
// bytes: the largest file read at all (an old deck's pictures can make a .ppt large; its text streams are what is read, each at most stream)
export const OLE_MAX = { bytes: 32 * 1024 * 1024, stream: 16 * 1024 * 1024 }
const END = -2
const oleFail = (why) => Object.assign(new Error(`ole: ${why}`), { code: why === 'too_big' ? 'too_big' : 'corrupt' })
// → { kind, root: Map(name → entry), stream(name) → Buffer | null } — only the root storage's own streams (an embedded object's streams
// are below it and are not the document's)
export function openOle(buf) {
  if (!isOle(buf) || buf.length < 512) throw oleFail('header')
  if (buf.length > OLE_MAX.bytes) throw oleFail('too_big')
  const major = buf.readUInt16LE(26), shift = buf.readUInt16LE(30), miniShift = buf.readUInt16LE(32)
  if (buf.readUInt16LE(28) !== 0xfffe || miniShift !== 6 || !((major === 3 && shift === 9) || (major === 4 && shift === 12))) throw oleFail('header')
  const ss = 1 << shift
  const nSec = Math.ceil(buf.length / ss) - 1
  if (nSec < 1) throw oleFail('header')
  const at = (s) => (s + 1) * ss
  const nFat = buf.readUInt32LE(44), dirStart = buf.readInt32LE(48), cutoff = buf.readUInt32LE(56)
  const miniFatStart = buf.readInt32LE(60), nMiniFat = buf.readUInt32LE(64), difStart = buf.readInt32LE(68), nDif = buf.readUInt32LE(72)
  if (nFat < 1 || nFat > nSec || nMiniFat > nSec || nDif > nSec) throw oleFail('counts')
  // the FAT's own sectors: 109 in the header, the rest down the DIFAT chain (each DIFAT sector once)
  const fatSecs = []
  for (let k = 0; k < 109 && fatSecs.length < nFat; k++) fatSecs.push(buf.readInt32LE(76 + k * 4))
  const difSeen = new Set()
  for (let d = difStart; fatSecs.length < nFat;) {
    if (d < 0 || d >= nSec || difSeen.has(d) || difSeen.size >= nDif) throw oleFail('difat')
    difSeen.add(d)
    for (let k = 0; k < ss / 4 - 1 && fatSecs.length < nFat; k++) fatSecs.push(buf.readInt32LE(at(d) + k * 4))
    d = buf.readInt32LE(at(d) + ss - 4)
  }
  // the FAT, only as far as the file has sectors
  const fat = new Int32Array(nSec).fill(END)
  const fatSeen = new Set()
  for (const [n, s] of fatSecs.entries()) {
    if (s < 0 || s >= nSec || fatSeen.has(s)) throw oleFail('fat')
    fatSeen.add(s)
    for (let k = 0; k < ss / 4; k++) { const i = n * (ss / 4) + k; if (i < nSec) fat[i] = buf.readInt32LE(at(s) + k * 4) }
  }
  // every chain read takes its sectors from one pool: a sector two chains claim, a loop, a sector past the file — the file is refused
  const used = new Uint8Array(nSec)
  const chain = (start, maxLen) => {
    const out = []
    for (let s = start; s !== END;) {
      if (s < 0 || s >= nSec || used[s] || out.length >= maxLen) throw oleFail('chain')
      used[s] = 1
      out.push(s)
      s = fat[s]
    }
    return out
  }
  const copy = (secs, size, from, unit) => {
    const out = Buffer.alloc(size)
    for (let i = 0, o = 0; i < secs.length && o < size; i++, o += unit) from(secs[i]).copy(out, o, 0, Math.min(unit, size - o))
    return out
  }
  // the directory: its entries, the root's own children found down the sibling tree (each entry once)
  const dirSecs = chain(dirStart, nSec)
  const entryAt = (i) => {
    const s = dirSecs[Math.floor((i * 128) / ss)]
    if (s == null) return null
    const o = at(s) + ((i * 128) % ss)
    const nameLen = Math.min(64, buf.readUInt16LE(o + 64))
    return { name: buf.toString('utf16le', o, o + Math.max(0, nameLen - 2)), type: buf[o + 66], left: buf.readInt32LE(o + 68), right: buf.readInt32LE(o + 72),
      child: buf.readInt32LE(o + 76), start: buf.readInt32LE(o + 116), size: buf.readUInt32LE(o + 120), high: major === 4 ? buf.readUInt32LE(o + 124) : 0 }
  }
  const nEntries = (dirSecs.length * ss) / 128
  const root = entryAt(0)
  if (!root || root.type !== 5) throw oleFail('root')
  const kids = new Map()
  const seenE = new Set()
  for (const todo = [root.child]; todo.length;) {
    const i = todo.pop()
    if (i < 0 || i >= nEntries) continue
    if (seenE.has(i)) throw oleFail('directory')
    seenE.add(i)
    const e = entryAt(i)
    if (!e) continue
    if (e.type === 1 || e.type === 2) kids.set(e.name, e)
    todo.push(e.left, e.right)
  }
  // the mini stream (small streams live there) and the mini FAT, read when a small stream is asked for
  let mini = null
  const miniOf = () => {
    if (mini) return mini
    const msecs = root.start >= 0 ? chain(root.start, nSec) : []
    const ministream = copy(msecs, Math.min(root.size, msecs.length * ss), (s) => buf.subarray(at(s), at(s) + ss), ss)
    const mfSecs = miniFatStart >= 0 ? chain(miniFatStart, nMiniFat || nSec) : []
    const mfat = new Int32Array((mfSecs.length * ss) / 4)
    mfSecs.forEach((s, n) => { for (let k = 0; k < ss / 4; k++) mfat[n * (ss / 4) + k] = buf.readInt32LE(at(s) + k * 4) })
    const nMini = Math.floor(ministream.length / 64)
    const mused = new Uint8Array(nMini)
    mini = { ministream, chain: (start, maxLen) => {
      const out = []
      for (let s = start; s !== END;) {
        if (s < 0 || s >= nMini || s >= mfat.length || mused[s] || out.length >= maxLen) throw oleFail('mini chain')
        mused[s] = 1
        out.push(s)
        s = mfat[s]
      }
      return out
    } }
    return mini
  }
  const read = new Map()
  const stream = (name) => {
    if (read.has(name)) return read.get(name)
    const e = kids.get(name)
    if (!e || e.type !== 2) return null
    if (e.high || e.size > OLE_MAX.stream) throw oleFail('too_big')
    let out
    if (e.size < cutoff) {
      const m = miniOf()
      const secs = m.chain(e.start, Math.ceil(e.size / 64) + 1)
      out = copy(secs, Math.min(e.size, secs.length * 64), (s) => m.ministream.subarray(s * 64, s * 64 + 64), 64)
    } else {
      const secs = chain(e.start, Math.ceil(e.size / ss) + 1)
      out = copy(secs, Math.min(e.size, secs.length * ss), (s) => buf.subarray(at(s), at(s) + ss), ss)
    }
    read.set(name, out)
    return out
  }
  const has = (name) => kids.has(name)
  const kind = has('EncryptedPackage') ? 'encrypted' : has('WordDocument') ? 'doc' : has('Workbook') || has('Book') ? 'xls' : has('PowerPoint Document') ? 'ppt' : null
  return { kind, has, stream }
}

// ---------- Word ----------
// word-extractor's Word layer, fed the streams openOle took out (its own container reader is never used)
const WordOle = require('word-extractor/lib/word-ole-extractor.js')
class StreamsWord extends WordOle {
  constructor(tables) { super(); this._tables = tables }
  documentStream(_doc, name) { return Promise.resolve(name) }
  streamBuffer(name) { const t = this._tables(name); return t ? Promise.resolve(t) : Promise.reject(oleFail('table')) }
}
// The tables word-extractor reads, checked as it will read them — a file that would make it slow or large is refused (corrupt) first:
//   · the piece table (FIB.fcClx): every piece inside the WordDocument stream, all together at most twice its size, and no more pieces than
//     the characters the document claims (FIB ccp*) — nor than WORD_MAX.pieces;
//   · the header table (plcfHdd) and the formatting tables (plcfbteChpx · plcfbtePapx, and the 512-byte pages they point to): inside their
//     streams, at most one entry per page of the stream, the runs on those pages together at most twice the stream;
//   · word-extractor looks a piece up by a linear scan for every header entry and every formatting run (independent review 12-03: 200k empty
//     pieces and 1M header entries kept a reader at 100 % for the whole time limit) — pieces × (headers + runs) at most WORD_MAX.work.
// → the number of pieces
export const WORD_MAX = { pieces: 65_536, work: 50_000_000 }
export function wordPieces(wd, table) {
  if (wd.length < 0x01aa || wd.readUInt16LE(0) !== 0xa5ec) throw oleFail('fib')
  let pos = wd.readUInt32LE(0x01a2)
  const need = (n) => { if (pos + n > table.length) throw oleFail('clx') }
  for (let guard = 0; ; guard++) {
    need(1)
    if (table[pos] !== 1 || guard > table.length) break
    need(3)
    pos += 3 + table.readUInt16LE(pos + 1)
  }
  need(5)
  if (table[pos] !== 2) throw oleFail('clx')
  const size = table.readUInt32LE(pos + 1)
  pos += 5
  const n = (size - 4) / 12
  if (!Number.isInteger(n) || n < 1 || pos + size > table.length) throw oleFail('clx')
  // (the characters the document says it has: its main text and every other story word-extractor reads)
  const claimed = [0x4c, 0x50, 0x54, 0x5c, 0x60, 0x64, 0x68].reduce((t, at) => t + wd.readUInt32LE(at), 0)
  if (n > WORD_MAX.pieces || n > claimed + 8) throw oleFail('pieces')
  let total = 0
  for (let x = 0; x < n; x++) {
    let fc = table.readUInt32LE(pos + (n + 1) * 4 + x * 8 + 2)
    const cps = table.readUInt32LE(pos + (x + 1) * 4) - table.readUInt32LE(pos + x * 4)
    const compressed = (fc & 0x40000000) !== 0
    if (compressed) fc = Math.floor((fc & ~0x40000000) / 2)
    const bytes = cps * (compressed ? 1 : 2)
    if (cps < 0 || fc + bytes > wd.length) throw oleFail('piece')
    total += bytes
    if (total > 2 * wd.length) throw oleFail('pieces')
  }
  // a table of the table stream at (fc, lcb): inside it
  const inTable = (fcAt, lcbAt) => {
    const fc = wd.readUInt32LE(fcAt), lcb = wd.readUInt32LE(lcbAt)
    if (lcb && fc + lcb > table.length) throw oleFail('table bounds')
    return { fc, lcb }
  }
  const hdd = inTable(0x00f2, 0x00f6)
  const headers = hdd.lcb >= 8 ? Math.floor(hdd.lcb / 4) : 0
  const pages = Math.floor(wd.length / 512)
  let runs = 0
  for (const [fcAt, lcbAt] of [[0x00fa, 0x00fe], [0x0102, 0x0106]]) {
    const { fc, lcb } = inTable(fcAt, lcbAt)
    if (lcb < 4) continue
    const count = Math.floor((lcb - 4) / 8)
    if (count > pages + 1) throw oleFail('bte')
    let covered = 0
    for (let i = 0; i < count; i++) {
      const page = table.readUInt32LE(fc + (count + 1) * 4 + i * 4)
      if (page >= pages) continue
      const at = page * 512
      const crun = wd[at + 511]
      if ((crun + 1) * 4 > 511) throw oleFail('fkp')
      runs += crun
      for (let j = 0; j < crun; j++) covered += Math.abs(wd.readUInt32LE(at + (j + 1) * 4) - wd.readUInt32LE(at + j * 4))
      if (covered > 2 * wd.length) throw oleFail('fkp runs')
    }
  }
  if (n * (4 * headers + runs + 16) > WORD_MAX.work) throw oleFail('work')
  return n
}
async function docText(ole) {
  const wd = ole.stream('WordDocument')
  if (!wd || wd.length < 12) return { text: '' }
  // (FIB.fEncrypted: a password-protected document's text is scrambled)
  if (wd.readUInt16LE(0x0a) & 0x0100) return { text: '', encrypted: true }
  const table = ole.stream(wd.readUInt16LE(0x0a) & 0x0200 ? '1Table' : '0Table')
  if (!table) throw oleFail('table')
  wordPieces(wd, table)
  const d = await new StreamsWord((name) => ole.stream(name)).extractWordDocument(null, wd)
  const parts = [d.getBody(), d.getTextboxes?.({ includeHeadersAndFooters: false, includeBody: true }), d.getFootnotes(), d.getEndnotes(), d.getHeaders?.({ includeFooters: true })]
  return { text: parts.map((t) => String(t || '').trim()).filter(Boolean).join('\n\n') }
}

// ---------- Excel (BIFF8, with BIFF5 strings best effort) ----------
const XL = { BOF: 0x0809, EOF: 0x000a, BOUNDSHEET: 0x0085, SST: 0x00fc, CONTINUE: 0x003c, LABELSST: 0x00fd, LABEL: 0x0204, RSTRING: 0x00d6, NUMBER: 0x0203,
  RK: 0x027e, MULRK: 0x00bd, FORMULA: 0x0006, STRING: 0x0207, BOOLERR: 0x0205, FILEPASS: 0x002f, CODEPAGE: 0x0042 }
export const XLS_MAX = { cells: 200_000, chars: 2_000_000, sst: 400_000 }
// the record at off: { type, off, data (a view), next } or null at the end — read one at a time, never all held at once
function recordAt(buf, off) {
  if (off + 4 > buf.length) return null
  const type = buf.readUInt16LE(off), len = buf.readUInt16LE(off + 2)
  const end = Math.min(buf.length, off + 4 + len)
  return { type, off, data: buf.subarray(off + 4, end), next: end }
}
const CODEPAGES = { 949: 'euc-kr', 932: 'shift_jis', 936: 'gbk', 950: 'big5', 874: 'windows-874', 1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252',
  1253: 'windows-1253', 1254: 'windows-1254', 1255: 'windows-1255', 1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258', 10000: 'macintosh' }
const decoder = (cp) => { try { return new TextDecoder(CODEPAGES[cp] || 'windows-1252') } catch { return new TextDecoder('windows-1252') } }
// a reader over a record and the CONTINUE records after it (the shared strings run on across them)
function segReader(segs) {
  let i = 0, pos = 0
  const cur = () => { while (i < segs.length && pos >= segs[i].length) { i += 1; pos = 0 } return segs[i] }
  const r = {
    done: () => !cur(),
    u8() { const s = cur(); if (!s) throw new RangeError('end'); return s[pos++] },
    u16() { return r.u8() | (r.u8() << 8) },
    u32() { return (r.u16() + r.u16() * 0x10000) >>> 0 },
    skip(n) { while (n > 0) { const s = cur(); if (!s) return; const k = Math.min(n, s.length - pos); pos += k; n -= k } },
    // cch characters, 8-bit or 16-bit as the flags say; a run that goes on in the next CONTINUE starts there with its own flags byte
    chars(cch, high) {
      let out = ''
      let left = cch
      while (left > 0) {
        let s = segs[i]
        if (!s) break
        if (pos >= s.length) {
          i += 1; pos = 0; s = segs[i]
          if (!s) break
          high = s[pos++] & 1
        }
        const n = Math.min(left, Math.floor((s.length - pos) / (high ? 2 : 1)))
        // (an odd byte left at a record's end: a broken string — the rest is read from the next record)
        if (n <= 0) { pos = s.length; continue }
        out += high ? s.subarray(pos, pos + n * 2).toString('utf16le') : s.subarray(pos, pos + n).toString('latin1')
        pos += n * (high ? 2 : 1)
        left -= n
      }
      return out
    },
  }
  return r
}
// XLUnicodeRichExtendedString (the shared string table's entries)
function richString(r) {
  const cch = r.u16(), flags = r.u8()
  const runs = flags & 0x08 ? r.u16() : 0
  const ext = flags & 0x04 ? r.u32() : 0
  const s = r.chars(cch, flags & 1)
  r.skip(runs * 4)
  r.skip(ext)
  return s
}
// XLUnicodeString in one record (LABEL, STRING) — BIFF8; BIFF5 has no flags byte and 8-bit text in the workbook's code page
function shortString(data, at, biff8, dec) {
  if (data.length < at + 2) return ''
  const cch = data.readUInt16LE(at)
  if (!biff8) return dec.decode(data.subarray(at + 2, at + 2 + cch))
  const high = data[at + 2] & 1
  const from = at + 3
  return high ? data.subarray(from, from + cch * 2).toString('utf16le') : data.subarray(from, from + cch).toString('latin1')
}
function rk(v) {
  let n
  if (v & 2) n = (v | 0) >> 2
  else { const b = Buffer.alloc(8); b.writeUInt32LE((v & 0xfffffffc) >>> 0, 4); n = b.readDoubleLE(0) }
  return v & 1 ? n / 100 : n
}
const numText = (x) => (Number.isFinite(x) ? (Number.isInteger(x) ? String(x) : String(Math.round(x * 1e10) / 1e10)) : '')
// ShortXLUnicodeString (a sheet's name in BOUNDSHEET): cch u8, flags u8, characters
function shortName(data, at) {
  const cch = data[at], high = data[at + 1] & 1
  const from = at + 2
  return high ? data.subarray(from, from + cch * 2).toString('utf16le') : data.subarray(from, from + cch).toString('latin1')
}
function xlsText(ole) {
  const wb = ole.stream('Workbook') || ole.stream('Book')
  if (!wb) return { text: '' }
  const first = recordAt(wb, 0)
  const biff8 = !!first && first.type === XL.BOF && first.data.length >= 2 && first.data.readUInt16LE(0) === 0x0600
  let dec = decoder(1252)
  const names = new Map() // BOF offset → sheet name
  let sst = []
  // the workbook's globals: code page, sheet names, shared strings (a FILEPASS: locked)
  for (let x = first; x; x = recordAt(wb, x.next)) {
    if (x.type === XL.FILEPASS) return { text: '', encrypted: true }
    if (x.type === XL.CODEPAGE && x.data.length >= 2) dec = decoder(x.data.readUInt16LE(0))
    else if (x.type === XL.BOUNDSHEET && x.data.length >= 8) {
      names.set(x.data.readUInt32LE(0), biff8 ? shortName(x.data, 6) : dec.decode(x.data.subarray(7, 7 + x.data[6])))
    } else if (x.type === XL.SST && biff8) {
      const count = Math.min(XLS_MAX.sst, x.data.length >= 8 ? x.data.readUInt32LE(4) : 0)
      const segs = [x.data.subarray(8)]
      for (let c = recordAt(wb, x.next); c?.type === XL.CONTINUE; c = recordAt(wb, c.next)) { segs.push(c.data); x = c }
      const r = segReader(segs)
      sst = []
      try { for (let n = 0; n < count && !r.done(); n++) sst.push(richString(r)) } catch { /* a short table: what was read */ }
    }
  }
  const sheets = []
  let sheet = null, cells = 0, chars = 0, pendingString = null
  const put = (data, v) => {
    if (!sheet || data.length < 4 || v === '' || v == null || cells >= XLS_MAX.cells || chars >= XLS_MAX.chars) return
    const row = data.readUInt16LE(0), col = data.readUInt16LE(2)
    if (!sheet.rows.has(row)) sheet.rows.set(row, new Map())
    sheet.rows.get(row).set(col, String(v))
    cells += 1
    chars += String(v).length
  }
  for (let x = first; x && cells < XLS_MAX.cells && chars < XLS_MAX.chars; x = recordAt(wb, x.next)) {
    const d = x.data
    if (x.type === XL.BOF) {
      const dt = d.length >= 4 ? d.readUInt16LE(2) : 0
      // (a worksheet; the globals, charts and macro sheets have no cells to read)
      sheet = dt === 0x0010 ? { name: names.get(x.off) || `Sheet${sheets.length + 1}`, rows: new Map() } : null
      if (sheet) sheets.push(sheet)
    } else if (x.type === XL.EOF) sheet = null
    else if (!sheet) continue
    else if (x.type === XL.LABELSST && d.length >= 10) put(d, sst[d.readUInt32LE(6)])
    else if (x.type === XL.LABEL || x.type === XL.RSTRING) put(d, shortString(d, 6, biff8, dec))
    else if (x.type === XL.NUMBER && d.length >= 14) put(d, numText(d.readDoubleLE(6)))
    else if (x.type === XL.RK && d.length >= 10) put(d, numText(rk(d.readUInt32LE(6))))
    else if (x.type === XL.MULRK && d.length >= 6) {
      const row = d.readUInt16LE(0), col0 = d.readUInt16LE(2)
      const n = Math.floor((d.length - 6) / 6)
      for (let j = 0; j < n; j++) {
        const at = Buffer.alloc(4); at.writeUInt16LE(row, 0); at.writeUInt16LE((col0 + j) & 0xffff, 2)
        put(at, numText(rk(d.readUInt32LE(4 + j * 6 + 2))))
      }
    } else if (x.type === XL.FORMULA && d.length >= 14) {
      if (d.readUInt16LE(12) !== 0xffff) put(d, numText(d.readDoubleLE(6)))
      else if (d[6] === 0) pendingString = d.subarray(0, 4)
      else if (d[6] === 1) put(d, d[8] ? 'TRUE' : 'FALSE')
    } else if (x.type === XL.STRING && pendingString) { put(pendingString, shortString(d, 0, biff8, dec)); pendingString = null }
    else if (x.type === XL.BOOLERR && d.length >= 8 && d[7] === 0) put(d, d[6] ? 'TRUE' : 'FALSE')
  }
  const text = sheets.map((s) => {
    const rows = [...s.rows.entries()].sort((a, b) => a[0] - b[0]).map(([, cols]) => {
      const max = Math.min(255, Math.max(...cols.keys()))
      return Array.from({ length: max + 1 }, (_, c) => cols.get(c) ?? '').join('\t').replace(/\t+$/, '')
    })
    return rows.length ? `## ${s.name}\n${rows.join('\n')}` : ''
  }).filter(Boolean).join('\n\n')
  return { text, pages: Math.max(1, sheets.length) }
}

// ---------- PowerPoint ----------
const PP = { SLIDE: 0x03ee, NOTES: 0x03f0, MAIN_MASTER: 0x03f8, SLWT: 0x0ff0, SLIDE_PERSIST: 0x03f3, TEXT_CHARS: 0x0fa0, TEXT_BYTES: 0x0fa8, CRYPT_SESSION: 0x2f14 }
export const PPT_MAX = { chars: 2_000_000, depth: 64 }
function pptText(ole) {
  if (ole.has('EncryptedSummary')) return { text: '', encrypted: true }
  const buf = ole.stream('PowerPoint Document')
  if (!buf) return { text: '' }
  const seen = new Set(), lines = []
  let chars = 0, slides = 0, listed = 0, encrypted = false
  // (the masters' and the notes' placeholder text — 「Click to edit Master title style」, 「*」 — is the template, not the deck)
  const walk = (off, end, depth, slwt) => {
    while (off + 8 <= end && chars < PPT_MAX.chars) {
      const vi = buf.readUInt16LE(off), type = buf.readUInt16LE(off + 2), len = buf.readUInt32LE(off + 4)
      const body = off + 8
      const stop = Math.min(end, body + len)
      if (type === PP.CRYPT_SESSION) encrypted = true
      if ((vi & 0x0f) === 0x0f) {
        if (type === PP.SLIDE) slides += 1
        if (type !== PP.MAIN_MASTER && type !== PP.NOTES && depth < PPT_MAX.depth) {
          // a SlideListWithText's instance: 0 the slides, 1 the masters, 2 the notes
          walk(body, stop, depth + 1, type === PP.SLWT ? vi >> 4 : slwt)
        }
      } else if (slwt === 0 && type === PP.SLIDE_PERSIST) listed += 1
      else if ((slwt === null || slwt === 0) && (type === PP.TEXT_CHARS || type === PP.TEXT_BYTES)) {
        const raw = buf.subarray(body, stop)
        const t = (type === PP.TEXT_CHARS ? raw.toString('utf16le') : raw.toString('latin1')).replace(/[\r\u000b]/g, '\n').trim()
        if (t && t !== '*' && !seen.has(t)) { seen.add(t); lines.push(t); chars += t.length }
      }
      if (stop <= off) break
      off = stop
    }
  }
  walk(0, buf.length, 0, null)
  if (encrypted && !lines.length) return { text: '', encrypted: true }
  return { text: lines.join('\n'), pages: Math.max(1, listed || slides) }
}

// ---------- reading ----------
// In this thread (the worker below, and tests): → { kind, text, pages, encrypted? } — a container that cannot be read throws (code
// too_big · corrupt)
export async function readLegacy(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf)
  if (!isOle(b)) return { kind: null, text: '', pages: 1 }
  const ole = openOle(b)
  const kind = ole.kind
  if (kind === 'encrypted') return { kind, text: '', pages: 1, encrypted: true }
  const r = kind === 'doc' ? await docText(ole) : kind === 'xls' ? xlsText(ole) : kind === 'ppt' ? pptText(ole) : { text: '' }
  const text = String(r.text || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  return { kind, text, pages: r.pages || Math.max(1, Math.ceil(text.length / 1800)), ...(r.encrypted ? { encrypted: true } : {}) }
}

// In a worker with a time and heap limit (what the readers call), at most `parsers` at once: a file that cannot be read in time, breaks
// the parser or is refused has no text, and says why (failed). A line longer than `queue`, or a wait longer than `waitMs`: busy.
export const LEGACY_LIMITS = { timeoutMs: 10_000, heapMb: 256, parsers: 2, queue: 16, waitMs: 60_000 }
let running = 0
const waiting = []
function nextInLine() {
  while (running < LEGACY_LIMITS.parsers && waiting.length) {
    const w = waiting.shift()
    clearTimeout(w.timer)
    w.go()
  }
}
export const parserLoad = () => ({ running, waiting: waiting.length })
export function extractLegacy(buf, { timeoutMs = LEGACY_LIMITS.timeoutMs } = {}) {
  const none = (why) => ({ kind: null, text: '', pages: 1, failed: why })
  if (buf?.length > OLE_MAX.bytes) return Promise.resolve(none('too_big'))
  const run = () => new Promise((resolve) => {
    running += 1
    let settled = false
    const done = (r) => { if (settled) return; settled = true; running -= 1; resolve(r); nextInLine() }
    let w
    try {
      w = new Worker(new URL('./legacyOfficeWorker.js', import.meta.url), { workerData: { buf: new Uint8Array(buf) }, resourceLimits: { maxOldGenerationSizeMb: LEGACY_LIMITS.heapMb } })
    } catch { return done(none('worker')) }
    const timer = setTimeout(() => { w.terminate().catch(() => {}); done(none('timeout')) }, timeoutMs)
    w.once('message', (m) => {
      clearTimeout(timer); w.terminate().catch(() => {})
      // (an OLE file that is none of the three — a Hangul .hwp, an Outlook .msg — under an Office name: unsupported)
      done(m?.ok ? (m.kind ? { kind: m.kind, text: m.text, pages: m.pages, ...(m.encrypted ? { encrypted: true } : {}) } : none('unsupported'))
        : none(m?.code === 'too_big' ? 'too_big' : m?.code === 'corrupt' ? 'corrupt' : 'parse'))
    })
    w.once('error', () => { clearTimeout(timer); done(none('parse')) })
    w.once('exit', () => { clearTimeout(timer); done(none('parse')) })
  })
  if (running < LEGACY_LIMITS.parsers) return run()
  if (waiting.length >= LEGACY_LIMITS.queue) return Promise.resolve(none('busy'))
  return new Promise((resolve) => {
    const w = { go: () => run().then(resolve) }
    w.timer = setTimeout(() => { const i = waiting.indexOf(w); if (i >= 0) waiting.splice(i, 1); resolve(none('busy')) }, LEGACY_LIMITS.waitMs)
    waiting.push(w)
  })
}

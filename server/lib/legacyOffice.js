// The text of the old binary Office files — Word 97–2003 (.doc), Excel 97–2003 (.xls) and PowerPoint 97–2003 (.ppt) — for every reader
// that takes text out of a document (lib/folders/indexer.js extract: drive_read, gmail_attachment_read, the shared folders' index and
// folder_read). 2026-12-03 production: a customer's contract and NDA came as .doc attachments of an old mail and as Drive files; drive_read
// answered "can't be read", and the agent gave up without drafting anything.
// Which format a file is comes from its bytes, not its name: an OLE compound file (D0 CF 11 E0 A1 B1 1A E1) is told by its streams
// (WordDocument · Workbook/Book · PowerPoint Document), and a zip package under an old name (a .docx renamed .doc) is read as the package.
// Word text: word-extractor (MIT, pure JS); Excel and PowerPoint: their records walked here over cfb's streams (Apache-2.0, pure JS) — the
// production image has no LibreOffice. A file the format locks with a password says so (encrypted) instead of giving scrambled text.
// The parsing runs in a worker thread with a time and memory limit (extractLegacy): a damaged or hostile file cannot hold the server.
import { Worker } from 'node:worker_threads'
import CFB from 'cfb'
import WordExtractor from 'word-extractor'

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

// ---------- the container ----------
const stream = (cfb, name) => {
  const e = CFB.find(cfb, name)
  return e?.content?.length ? Buffer.from(e.content) : null
}
// → 'doc' | 'xls' | 'ppt' | 'encrypted' (a password-protected Office 2007+ file kept in an OLE wrapper) | null (another OLE file: .hwp, .msg …)
export function oleKind(cfb) {
  if (CFB.find(cfb, 'EncryptedPackage')) return 'encrypted'
  if (CFB.find(cfb, 'WordDocument')) return 'doc'
  if (CFB.find(cfb, 'Workbook') || CFB.find(cfb, 'Book')) return 'xls'
  if (CFB.find(cfb, 'PowerPoint Document')) return 'ppt'
  return null
}

// ---------- Word ----------
async function docText(buf, cfb) {
  // (FIB.fEncrypted: a password-protected document's text is scrambled)
  const wd = stream(cfb, 'WordDocument')
  if (wd && wd.length > 12 && (wd.readUInt16LE(0x0a) & 0x0100)) return { text: '', encrypted: true }
  const d = await new WordExtractor().extract(buf)
  const parts = [d.getBody(), d.getTextboxes?.({ includeHeadersAndFooters: false, includeBody: true }), d.getFootnotes(), d.getEndnotes(), d.getHeaders?.({ includeFooters: true })]
  return { text: parts.map((t) => String(t || '').trim()).filter(Boolean).join('\n\n') }
}

// ---------- Excel (BIFF8, with BIFF5 strings best effort) ----------
const XL = { BOF: 0x0809, EOF: 0x000a, BOUNDSHEET: 0x0085, SST: 0x00fc, CONTINUE: 0x003c, LABELSST: 0x00fd, LABEL: 0x0204, RSTRING: 0x00d6, NUMBER: 0x0203,
  RK: 0x027e, MULRK: 0x00bd, FORMULA: 0x0006, STRING: 0x0207, BOOLERR: 0x0205, FILEPASS: 0x002f, CODEPAGE: 0x0042 }
export const XLS_MAX = { cells: 200_000, chars: 2_000_000 }
function records(buf) {
  const out = []
  let off = 0
  while (off + 4 <= buf.length) {
    const type = buf.readUInt16LE(off), len = buf.readUInt16LE(off + 2)
    const end = Math.min(buf.length, off + 4 + len)
    out.push({ type, off, data: buf.subarray(off + 4, end) })
    off = end
  }
  return out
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
function xlsText(cfb) {
  const wb = stream(cfb, 'Workbook') || stream(cfb, 'Book')
  if (!wb) return { text: '' }
  const recs = records(wb)
  if (recs.some((x) => x.type === XL.FILEPASS)) return { text: '', encrypted: true }
  const first = recs[0]
  const biff8 = !!first && first.type === XL.BOF && first.data.length >= 2 && first.data.readUInt16LE(0) === 0x0600
  let dec = decoder(1252)
  const names = new Map() // BOF offset → sheet name
  let sst = []
  for (let k = 0; k < recs.length; k++) {
    const x = recs[k]
    if (x.type === XL.CODEPAGE && x.data.length >= 2) dec = decoder(x.data.readUInt16LE(0))
    else if (x.type === XL.BOUNDSHEET && x.data.length >= 8) {
      const pos = x.data.readUInt32LE(0)
      const name = biff8 ? shortName(x.data, 6) : dec.decode(x.data.subarray(7, 7 + x.data[6]))
      names.set(pos, name)
    } else if (x.type === XL.SST && biff8) {
      const segs = [x.data.subarray(8)]
      while (recs[k + 1]?.type === XL.CONTINUE) segs.push(recs[++k].data)
      const count = x.data.length >= 8 ? x.data.readUInt32LE(4) : 0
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
  for (const x of recs) {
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
        const at = Buffer.alloc(4); at.writeUInt16LE(row, 0); at.writeUInt16LE(col0 + j, 2)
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
// ShortXLUnicodeString (a sheet's name in BOUNDSHEET): cch u8, flags u8, characters
function shortName(data, at) {
  const cch = data[at], high = data[at + 1] & 1
  const from = at + 2
  return high ? data.subarray(from, from + cch * 2).toString('utf16le') : data.subarray(from, from + cch).toString('latin1')
}

// ---------- PowerPoint ----------
const PP = { DOCUMENT: 0x03e8, SLIDE: 0x03ee, NOTES: 0x03f0, MAIN_MASTER: 0x03f8, SLWT: 0x0ff0, SLIDE_PERSIST: 0x03f3, TEXT_CHARS: 0x0fa0, TEXT_BYTES: 0x0fa8,
  CRYPT_SESSION: 0x2f14 }
export const PPT_MAX = { chars: 2_000_000, depth: 64 }
function pptText(cfb) {
  if (CFB.find(cfb, 'EncryptedSummary')) return { text: '', encrypted: true }
  const buf = stream(cfb, 'PowerPoint Document')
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
// In this thread (the worker below, and tests): → { kind, text, pages, encrypted? }
export async function readLegacy(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf)
  if (!isOle(b)) return { kind: null, text: '', pages: 1 }
  const cfb = CFB.read(b, { type: 'buffer' })
  const kind = oleKind(cfb)
  if (kind === 'encrypted') return { kind, text: '', pages: 1, encrypted: true }
  const r = kind === 'doc' ? await docText(b, cfb) : kind === 'xls' ? xlsText(cfb) : kind === 'ppt' ? pptText(cfb) : { text: '' }
  const text = String(r.text || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  return { kind, text, pages: r.pages || Math.max(1, Math.ceil(text.length / 1800)), ...(r.encrypted ? { encrypted: true } : {}) }
}

// In a worker with a time and memory limit (what the readers call): a file that cannot be read in time, or breaks the parser, has no text
export const LEGACY_LIMITS = { timeoutMs: 30_000, heapMb: 256 }
export function extractLegacy(buf, { timeoutMs = LEGACY_LIMITS.timeoutMs } = {}) {
  return new Promise((resolve) => {
    const none = (why) => resolve({ kind: null, text: '', pages: 1, ...(why ? { failed: why } : {}) })
    let w
    try {
      w = new Worker(new URL('./legacyOfficeWorker.js', import.meta.url), { workerData: { buf: new Uint8Array(buf) }, resourceLimits: { maxOldGenerationSizeMb: LEGACY_LIMITS.heapMb } })
    } catch { return none('worker') }
    const timer = setTimeout(() => { w.terminate().catch(() => {}); none('timeout') }, timeoutMs)
    w.once('message', (m) => { clearTimeout(timer); w.terminate().catch(() => {}); m?.ok ? resolve({ kind: m.kind, text: m.text, pages: m.pages, ...(m.encrypted ? { encrypted: true } : {}) }) : none('parse') })
    w.once('error', () => { clearTimeout(timer); none('parse') })
    w.once('exit', () => { clearTimeout(timer); none('exit') })
  })
}

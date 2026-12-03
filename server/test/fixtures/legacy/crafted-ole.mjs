// Hostile OLE compound files for the old-Office reader's tests (lib/legacyOffice.js openOle) — made in memory, never checked in as bytes.
// From the independent review of 12-03: a file whose FAT chains run backwards (sector j → j-1) made cfb's reader build one chain per
// sector, each a fresh copy of every sector below it — memory grew with the square of the file (0.5 MB → 266 MB, 1.5 MB → 2.5 GB), outside
// the JS heap, so a worker's heap limit never stopped it.
//   backwards(D, { stream })  D data sectors chained backwards; stream: a root-level stream entry ('WordDocument' …) whose chain is that
//                             whole backwards run — a valid chain, only in an unusual order — else the root has no children
//   withFat(buf, edits)       the same file with FAT entries changed: { [sector]: next } (a loop, a sector two chains claim, a sector past the end)
const SS = 512

export function backwards(D, { stream = null, size = null } = {}) {
  const F = Math.ceil((D + 200) / 128)
  const N = F + 1 + D
  const buf = Buffer.alloc(SS * (N + 1))
  buf.writeUInt32BE(0xd0cf11e0, 0); buf.writeUInt32BE(0xa1b11ae1, 4)
  buf.writeUInt16LE(0x003e, 24); buf.writeUInt16LE(3, 26); buf.writeUInt16LE(0xfffe, 28)
  buf.writeUInt16LE(9, 30); buf.writeUInt16LE(6, 32)
  buf.writeInt32LE(0, 40); buf.writeInt32LE(F, 44); buf.writeInt32LE(F, 48) // directory at sector F
  buf.writeInt32LE(0, 52); buf.writeUInt32LE(0x1000, 56)
  buf.writeInt32LE(-2, 60); buf.writeInt32LE(0, 64); buf.writeInt32LE(-2, 68); buf.writeInt32LE(0, 72)
  for (let j = 0; j < 109; j++) buf.writeInt32LE(j < F ? j : -1, 76 + j * 4)
  const sec = (i) => SS * (i + 1)
  const fat = (j, v) => buf.writeInt32LE(v, sec(Math.floor(j / 128)) + (j % 128) * 4)
  for (let j = 0; j < F * 128; j++) fat(j, -1)
  for (let j = 0; j < F; j++) fat(j, -3)
  fat(F, -2) // the directory: one sector
  fat(F + 1, -2) // the bottom of the backwards run
  for (let j = F + 2; j < N; j++) fat(j, j - 1)
  const entry = (i, name, type, { child = -1, start = -2, bytes = 0 } = {}) => {
    const d = sec(F) + i * 128
    const n = Buffer.from(`${name}\0`, 'utf16le')
    n.copy(buf, d); buf.writeUInt16LE(n.length, d + 64)
    buf[d + 66] = type; buf.writeInt32LE(-1, d + 68); buf.writeInt32LE(-1, d + 72); buf.writeInt32LE(child, d + 76)
    buf.writeInt32LE(start, d + 116); buf.writeUInt32LE(bytes, d + 120)
  }
  entry(0, 'Root Entry', 5, { child: stream ? 1 : -1 })
  if (stream) entry(1, stream, 2, { start: N - 1, bytes: size ?? D * SS })
  return { buf, F, N }
}

// A .doc that keeps word-extractor busy (independent review 12-03, second round): a well-formed container whose Word tables are huge —
// `pieces` empty pieces and `headers` header-table entries; word-extractor finds a piece by a linear scan for every header entry, so this
// ran for the whole time limit at 100 % CPU. claimed: the characters the FIB says the document has (ccpText). Packed with cfb (a test
// dependency only).
export async function slowWord({ pieces = 200_000, headers = 1_000_000, claimed = 1 } = {}) {
  const CFB = (await import('cfb')).default
  const wd = Buffer.alloc(0x800)
  wd.writeUInt16LE(0xa5ec, 0)
  wd.writeUInt16LE(0x0200, 0x0a) // the table stream is 1Table
  wd.writeUInt32LE(claimed, 0x4c)
  const clxLen = 5 + (pieces + 1) * 4 + pieces * 8
  const table = Buffer.alloc(clxLen + headers * 4)
  table[0] = 2
  table.writeUInt32LE((pieces + 1) * 4 + pieces * 8, 1)
  for (let x = 0; x < pieces; x++) table.writeUInt32LE(0x40000000 | 0x800, 5 + (pieces + 1) * 4 + x * 8 + 2) // all empty, compressed
  wd.writeUInt32LE(0, 0x01a2); wd.writeUInt32LE(clxLen, 0x01a6)
  wd.writeUInt32LE(clxLen, 0x00f2); wd.writeUInt32LE(headers * 4, 0x00f6)
  const ole = CFB.utils.cfb_new()
  CFB.utils.cfb_add(ole, '/WordDocument', wd)
  CFB.utils.cfb_add(ole, '/1Table', table)
  return Buffer.from(CFB.write(ole, { type: 'buffer' }))
}

export function withFat(buf, edits) {
  const out = Buffer.from(buf)
  for (const [j, v] of Object.entries(edits)) out.writeInt32LE(v, SS * (Math.floor(j / 128) + 1) + (j % 128) * 4)
  return out
}

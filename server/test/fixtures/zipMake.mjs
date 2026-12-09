// ZIP archives for the tests of a ZIP opened as a folder (server/test/zipRead.test.js · zipFolder.test.js, e2e zip-folder.spec.js): written
// byte by byte so a test can make what tools seldom make on purpose — a name in CP949 without the UTF-8 flag (an older Korean Windows), a
// name that climbs out (../), an absolute one, a Unix link, an encrypted entry, sizes that lie, a damaged directory.
// entries: [{name, data?: Buffer|string, method?: 0|8, utf8?: true (the flag — default: true when the name is not ASCII and no nameBytes),
//            nameBytes?: Buffer (the name as stored), dir?: true, link?: true, encrypted?: true, size?: (the size it says), csize?, crc?,
//            unicodePath?: string (an Info-ZIP Unicode path field), mode?: unix mode}]
// options: {comment?, zip64?: true (ZIP64 end records)} → Buffer
import zlib from 'node:zlib'

const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xffff); return b }
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b }
const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b }

export function makeZip(entries, { comment = '', zip64 = false } = {}) {
  const locals = []
  const cds = []
  let off = 0
  for (const e of entries) {
    const dir = !!e.dir
    const data = dir ? Buffer.alloc(0) : Buffer.isBuffer(e.data) ? e.data : Buffer.from(String(e.data ?? ''), 'utf8')
    const method = dir ? 0 : e.method ?? 8
    const packed = method === 8 ? zlib.deflateRawSync(data) : data
    const nameBytes = e.nameBytes || Buffer.from(dir && !String(e.name).endsWith('/') ? `${e.name}/` : e.name, 'utf8')
    const ascii = [...nameBytes].every((x) => x < 0x80)
    const utf8 = e.utf8 ?? (!e.nameBytes && !ascii)
    const flags = (utf8 ? 0x800 : 0) | (e.encrypted ? 0x1 : 0)
    const crc = e.crc ?? zlib.crc32(data)
    const size = e.size ?? data.length
    const csize = e.csize ?? packed.length
    let extra = Buffer.alloc(0)
    if (e.unicodePath) {
      const up = Buffer.from(e.unicodePath, 'utf8')
      extra = Buffer.concat([extra, u16(0x7075), u16(5 + up.length), Buffer.from([1]), u32(zlib.crc32(nameBytes)), up])
    }
    const local = Buffer.concat([u32(0x04034b50), u16(20), u16(flags), u16(method), u16(0), u16(0x5b89), u32(crc), u32(csize), u32(size), u16(nameBytes.length), u16(extra.length), nameBytes, extra, packed])
    const unix = e.link ? 0o120777 : e.mode ?? (dir ? 0o40755 : 0o100644)
    const made = (3 << 8) | 20
    const cd = Buffer.concat([u32(0x02014b50), u16(made), u16(20), u16(flags), u16(method), u16(0), u16(0x5b89), u32(crc), u32(csize), u32(size),
      u16(nameBytes.length), u16(extra.length), u16(0), u16(0), u16(0), u32(((unix << 16) | (dir ? 0x10 : 0)) >>> 0), u32(off), nameBytes, extra])
    locals.push(local)
    cds.push(cd)
    off += local.length
  }
  const cd = Buffer.concat(cds)
  const c = Buffer.from(comment, 'utf8')
  const tail = []
  if (zip64) {
    const at = off + cd.length
    tail.push(Buffer.concat([u32(0x06064b50), u64(44), u16(45), u16(45), u32(0), u32(0), u64(entries.length), u64(entries.length), u64(cd.length), u64(off)]))
    tail.push(Buffer.concat([u32(0x07064b50), u32(0), u64(at), u32(1)]))
  }
  const end = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(zip64 ? 0xffff : entries.length), u16(zip64 ? 0xffff : entries.length),
    u32(zip64 ? 0xffffffff : cd.length), u32(zip64 ? 0xffffffff : off), u16(c.length), c])
  return Buffer.concat([...locals, cd, ...tail, end])
}

// the name as an older Korean Windows stores it (CP949 bytes, no UTF-8 flag) — only for the Hangul syllables and ASCII the tests use
const CP949 = { 가: [0xb0, 0xa1], 나: [0xb3, 0xaa], 정: [0xc1, 0xa4], 밀: [0xb9, 0xd0], 견: [0xb0, 0xdf], 적: [0xc0, 0xfb], 서: [0xbc, 0xad], 도: [0xb5, 0xb5], 면: [0xb8, 0xe9], 리: [0xb8, 0xae], 드: [0xb5, 0xe5], 목: [0xb8, 0xf1], 록: [0xb7, 0xcf] }
export function cp949Bytes(s) {
  const out = []
  for (const ch of s) {
    if (ch.charCodeAt(0) < 0x80) out.push(ch.charCodeAt(0))
    else if (CP949[ch]) out.push(...CP949[ch])
    else throw new Error(`no CP949 bytes here for ${ch}`)
  }
  return Buffer.from(out)
}

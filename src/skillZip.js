// 「＋ 스킬 추가 › ZIP 고르기」 (openspec/changes/folder-as-skill): a ZIP of a skill folder, opened here in the page — on a phone too, where no
// folder can be picked — and shown in the same preview as a dropped folder (components/folders/FolderDropSheet.vue). Nothing of it goes to
// the server until 「등록」, and then only what the preview lets go (the champion folders' rules — src/folderDrop.js — and the server's own
// look again). Read here, with limits checked BEFORE anything is inflated: a path that leaves the folder (an absolute path, a drive, '..')
// is refused, not written anywhere; an entry over its size, the whole over its size, or one that inflates far beyond what it took in the
// ZIP (a ZIP bomb) is refused; a locked (encrypted) entry or a kind of compression other than stored · deflate is said as unreadable.
// → the shape of folderDrop.js walk(): {roots: [{name, dir}], files: [{rel, file}], pruned: [{rel, group, file}], unreadable, truncated, git}
// (Not the server's ZIP view — a ZIP kept in a folder, opened where it is: that is zip-as-folder.)
import pako from 'pako'

// what a ZIP opened here may hold: one upload's limits (openspec/changes/skill-size-no-limit — the rules' headMaxFiles · pushMaxBytes ·
// largeFileBytes; these defaults are those values), and how far an entry may inflate beyond its packed size (a ZIP bomb — a safety check)
export const ZIP_LIMITS = { files: 20000, bytes: 200 * 1024 * 1024, entryBytes: 50 * 1024 * 1024, ratio: 200 }
export const zipLimits = (l = {}) => ({ files: Number(l.headMaxFiles) || ZIP_LIMITS.files, bytes: Number(l.pushMaxBytes) || ZIP_LIMITS.bytes,
  entryBytes: Number(l.largeFileBytes) || ZIP_LIMITS.entryBytes, ratio: ZIP_LIMITS.ratio })
const fail = (message, code) => Object.assign(new Error(message), { code })

// a ZIP's central directory (the end record: the last 22 bytes + up to 64 KB of comment) → [{name, flags, method, csize, size, offset}]
function directory(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let end = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 0xffff); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break }
  if (end < 0) throw fail('ZIP 파일이 아니거나 망가졌어요.', 'not_zip')
  const count = dv.getUint16(end + 10, true)
  const size = dv.getUint32(end + 12, true)
  const at = dv.getUint32(end + 16, true)
  if (count === 0xffff || at === 0xffffffff) throw fail('너무 큰 ZIP(ZIP64)은 열 수 없어요.', 'zip64')
  if (at + size > end) throw fail('ZIP 파일이 망가졌어요.', 'bad_zip')
  const out = []
  let p = at
  for (let i = 0; i < count; i++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw fail('ZIP 파일이 망가졌어요.', 'bad_zip')
    const flags = dv.getUint16(p + 8, true)
    const method = dv.getUint16(p + 10, true)
    const csize = dv.getUint32(p + 20, true)
    const usize = dv.getUint32(p + 24, true)
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true)
    const offset = dv.getUint32(p + 42, true)
    out.push({ raw: u8.subarray(p + 46, p + 46 + nlen), flags, method, csize, size: usize, offset })
    p += 46 + nlen + xlen + clen
  }
  return out
}
// a name as the ZIP wrote it: UTF-8 when it says so (or when it reads as UTF-8), else the Korean Windows code page (cp949 — 「압축 폴더」 ZIPs)
function nameOf(e) {
  if (e.flags & 0x800) return new TextDecoder('utf-8').decode(e.raw)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(e.raw) } catch {
    try { return new TextDecoder('euc-kr').decode(e.raw) } catch { return new TextDecoder('utf-8').decode(e.raw) }
  }
}
// a path inside the folder, '/' between its names — or null: absolute, a drive, '..' or '.', a NUL
export function safePath(name) {
  const p = String(name).replace(/\\/g, '/')
  if (!p || p.startsWith('/') || /^[A-Za-z]:/.test(p) || p.includes('\0')) return null
  const segs = p.split('/').filter(Boolean)
  if (!segs.length || segs.some((s) => s === '..' || s === '.')) return null
  return segs.join('/')
}
// what a Mac's 「압축하기」 adds beside a folder: not a file of it
const MAC_META = (p) => p.startsWith('__MACOSX/') || p.split('/').pop() === '.DS_Store'

// The ZIP (a File) → walk()'s shape. The folder's name is the ZIP's one top folder when everything is in one, else the ZIP's own name
// (without .zip). limits: ZIP_LIMITS
export async function readZip(file, limits = ZIP_LIMITS) {
  if (!file) throw fail('ZIP 파일을 고르지 않았어요.', 'none')
  if (file.size > limits.bytes * 2) throw fail(`ZIP 이 너무 커요 — ${Math.round(limits.bytes * 2 / 1048576)} MB 까지 열 수 있어요.`, 'too_big')
  // (a device that cannot hold it — a phone short of memory: said, nothing goes anywhere)
  let u8
  try { u8 = new Uint8Array(await file.arrayBuffer()) } catch {
    throw fail('ZIP 을 열지 못했어요 — 이 기기에서 열기에는 너무 클 수 있어요. 컴퓨터에서 열거나 폴더로 올려 주세요.', 'unreadable')
  }
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  const list = directory(u8)
  const out = { roots: [], files: [], pruned: [], unreadable: [], truncated: false, git: null }
  const entries = []
  let total = 0
  for (const e of list) {
    const name = nameOf(e)
    if (name.endsWith('/') || name.endsWith('\\')) continue                      // a folder entry
    const rel = safePath(name)
    if (!rel) { out.pruned.push({ rel: name.slice(0, 300), group: 'unsafe', file: true }); continue }
    if (MAC_META(rel)) continue
    if (e.flags & 0x1) { out.unreadable.push(rel); continue }                    // locked with a password
    if (e.method !== 0 && e.method !== 8) { out.unreadable.push(rel); continue }  // a compression this page does not read
    if (e.size > limits.entryBytes) { out.pruned.push({ rel, group: 'large', file: true }); continue }
    if (e.method === 8 && e.size > Math.max(1024 * 1024, e.csize * limits.ratio)) { out.pruned.push({ rel, group: 'bomb', file: true }); continue }
    if (entries.length >= limits.files) { out.truncated = true; break }
    total += e.size
    if (total > limits.bytes) throw fail(`ZIP 안의 파일이 너무 커요 — 풀어서 ${Math.round(limits.bytes / 1048576)} MB 까지 열 수 있어요.`, 'too_big')
    entries.push({ e, rel })
  }
  // one folder at the top of everything: that is the folder; else the files are put in a folder of the ZIP's name
  const tops = new Set(entries.map((x) => x.rel.split('/')[0]))
  const one = tops.size === 1 && entries.every((x) => x.rel.includes('/'))
  const base = one ? [...tops][0] : String(file.name || 'zip').replace(/\.zip$/i, '').replace(/[/\\]/g, '_') || 'zip'
  out.roots = [{ name: base, dir: true }]
  for (const { e, rel } of entries) {
    const at = e.offset
    if (at + 30 > u8.length || dv.getUint32(at, true) !== 0x04034b50) { out.unreadable.push(rel); continue }
    const start = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true)
    const raw = u8.subarray(start, start + e.csize)
    let bytes
    try { bytes = e.method === 0 ? raw.slice() : pako.inflateRaw(raw) } catch { out.unreadable.push(rel); continue }
    // (what it inflated to must be what the directory said: anything else is not the file it claims to be)
    if (bytes.length !== e.size) { out.unreadable.push(rel); continue }
    const path = one ? rel : `${base}/${rel}`
    out.files.push({ rel: path, file: new File([bytes], path.split('/').pop()) })
  }
  return out
}

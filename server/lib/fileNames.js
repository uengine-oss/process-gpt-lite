// What a person sees a file called, where its bytes are kept under a storage key (2026-12-08, a phone in production: 「어떤 PDF 작업이라든지
// 어떤 그 이전의 파일을 약간 수정하는 작업이 있으면은 수정할 때 동일한 파일 이름으로 다운로드가 될 수 있어야 되는데, 생성될 때도 …
// 파일명을 UUID로 바꿔버리는 경우가 있어」 — the card of the agent's edit of an attached PDF read 「1896fd42-2365-4… 눌러서 바로 편집」 and
// downloaded as 1896fd42-….pdf. Change openspec/changes/keep-file-name-on-edit).
// Storage keys are ASCII, <uuid>.<ext> — an attachment pgpt-pro/<person>/att/<upload>.<ext> (lib/attachments.js saveAttachment), a card the
// agent made pgpt-pro/<person>/<uuid>.<ext> (lib/office.js publish), memento's copy files/<uuid>.<ext> — and the name the person gave travels
// with the card. Where the agent's workspace is not on this server (production: the agent's own pods) an attachment reaches the agent by its
// address, whose last part is the key: an agent that saved it by that part made its edit under the key's name. Here, by machine form only —
// never what anyone's words mean:
//   · which upload a key or an address is (pgpt-pro/<person>/att/<upload>.<ext>)
//   · where an attachment goes in the agent's workspace under its own name: /workspace/uploads/<person>/<upload>/<name> — the folder
//     saveAttachment writes where the workspace is shared, so two files of one name stay apart
//   · a result named after a key of this conversation (1896fd42-….pdf, 1896fd42-…_반영.pdf): the name of that key's card instead
//   · Content-Disposition for a name in any language (RFC 6266 · 5987)
import path from 'node:path'

export const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const UUID_ONLY = new RegExp(`^${UUID.source}$`, 'i')

// a plain file name — no folder, nothing a file system refuses, Hangul composed (NFC), at most max characters with its extension kept;
// '' when nothing is left
export function plainName(raw, max = 160) {
  const n = path.posix.basename(String(raw ?? '').replace(/\\/g, '/')).normalize('NFC').replace(/[\u0000-\u001f\u007f:*?"<>|]/g, '_').trim()
  if (!n || n === '.' || n === '..') return ''
  if (n.length <= max) return n
  const [stem, ext] = splitExt(n)
  return ext ? `${stem.slice(0, max - ext.length - 1)}.${ext}` : n.slice(0, max)
}
// "가나정밀 납품 공문.pdf" → ['가나정밀 납품 공문', 'pdf']; a name without one → [name, '']
export function splitExt(name) {
  const s = String(name || '')
  const i = s.lastIndexOf('.')
  return i > 0 && /^[A-Za-z0-9]{1,10}$/.test(s.slice(i + 1)) ? [s.slice(0, i), s.slice(i + 1)] : [s, '']
}
// the last part of an address or a key, %-escapes read ('' when none)
export function lastPart(urlOrKey) {
  let s = String(urlOrKey || '')
  try { s = new URL(s).pathname } catch { /* a key */ }
  const last = s.split(/[?#]/)[0].split('/').pop() || ''
  try { return decodeURIComponent(last) } catch { return last }
}
// the storage id an address or a key ends with (…/<uuid>.<ext>) → the uuid in lower case, or null
export function storageIdOf(urlOrKey) {
  const [stem] = splitExt(lastPart(urlOrKey))
  return UUID_ONLY.test(stem) ? stem.toLowerCase() : null
}
// an attachment's key, or a files-bucket address of one → { person, upload }, or null
const UPLOAD = /(?:^|\/files\/)pgpt-pro\/([0-9a-f]{8}-[0-9a-f-]{27})\/att\/([0-9a-f]{8}-[0-9a-f-]{27})\.[a-z0-9]+$/i
export function uploadOf(urlOrKey) {
  let s = String(urlOrKey || '').split(/[?#]/)[0]
  try { s = decodeURIComponent(s) } catch { /* as it is */ }
  const m = UPLOAD.exec(s)
  return m ? { person: m[1].toLowerCase(), upload: m[2].toLowerCase() } : null
}
// where an attachment goes in the agent's workspace under its own name (the same place saveAttachment writes where the workspace is shared)
export const uploadPath = (person, upload, name) => `/workspace/uploads/${person}/${upload}/${plainName(name) || 'file'}`

// The names of a conversation's stored files by their storage id: [{name, url, key?, fileId?, keyUrl?}] (its cards — the attachments first,
// oldest first) → Map(id → name). The first file of an id gives its name; a file whose own name is a key name is not a name for it.
export function storageNames(entries) {
  const out = new Map()
  for (const e of entries || []) {
    const name = plainName(e?.name)
    if (!name) continue
    for (const at of [e.key, e.url, e.keyUrl, e.fileId]) {
      const id = storageIdOf(at)
      if (id && !out.has(id) && storageIdOf(name) !== id) out.set(id, name)
    }
  }
  return out
}
// A file named after a storage key of this conversation gets the name of that key's file: the whole name (1896fd42-….pdf → 가나정밀 납품
// 공문.pdf) or the key part of it (1896fd42-…_반영.pdf → 가나정밀 납품 공문_반영.pdf), its own extension kept (a .pdf made into a .docx →
// 가나정밀 납품 공문.docx). A key the conversation does not have, and any other name, is left as it is. (A card that itself kept a key's name —
// one made before this — is followed to the name it stands for, a few steps at most.)
export function keepName(name, names) {
  let n = String(name || '')
  if (!names?.size) return n
  for (let hop = 0; hop < 3; hop++) {
    const [stem, ext] = splitExt(n)
    const m = UUID.exec(stem)
    const orig = m ? names.get(m[0].toLowerCase()) : null
    if (!orig) break
    const [ostem] = splitExt(orig)
    const next = `${stem.slice(0, m.index)}${ostem}${stem.slice(m.index + m[0].length)}`.trim()
    n = ext ? `${next}.${ext}` : orig
  }
  return n
}

// A new file's name among the names a conversation already has (2026-12-09, change browser-download-names: two files a browser task brought
// back under one name would read as one): the name as it is when no file has it, else 「<name> (2).<ext>」, 「(3)」 … — the same text however
// its Hangul is composed. The files there keep their names. max: the longest a name may be (saveAttachment keeps 160)
// fold: 「Readme.md」 and 「README.md」 are one name too (a zip opened on a Mac or Windows — their file systems do not tell them apart);
// maxBytes: the numbered name stays within that many UTF-8 bytes (a zip's part — zipSegment)
export function distinctName(name, taken = [], max = 160, { fold = false, maxBytes = 0 } = {}) {
  const key = (s) => { const k = String(s ?? '').normalize('NFC').trim(); return fold ? k.toLowerCase() : k }
  const n = plainName(name, max) || 'file'
  const has = new Set([...(taken || [])].map(key).filter(Boolean))
  if (!has.has(key(n))) return n
  const [stem, ext] = splitExt(n)
  for (let i = 2; i < 1000; i++) {
    const tail = ` (${i})${ext ? `.${ext}` : ''}`
    let base = stem.slice(0, Math.max(1, max - tail.length)).trimEnd()
    if (maxBytes) base = capBytes(base, Math.max(1, maxBytes - byteLen(tail))).trimEnd()
    const next = `${base}${tail}`
    if (!has.has(key(next))) return next
  }
  return n
}

// A name cut to max UTF-8 bytes (ext4 and most file systems stop at 255 — a 한글 syllable is 3), whole characters only: never half of a
// surrogate pair or of a grapheme cluster (an emoji with its modifier, a letter with its mark) — the page's rule (src/downloadPlan.js)
export const NAME_MAX_BYTES = 240
const utf8 = new TextEncoder()
export const byteLen = (s) => utf8.encode(String(s ?? '')).length
const graphemes = (() => {
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
  return (s) => (seg ? Array.from(seg.segment(s), (x) => x.segment) : Array.from(s))
})()
export function capBytes(s, max = NAME_MAX_BYTES) {
  const str = String(s ?? '')
  if (byteLen(str) <= max) return str
  let out = ''
  let n = 0
  for (const g of graphemes(str)) { const b = byteLen(g); if (n + b > max) break; out += g; n += b }
  return out
}

// One part of a path inside a zip — a folder's name or a file's (change artifacts-download-all, spec chat-artifacts 「산출물을 한꺼번에 zip
// 하나로 내려받는다」): the name the page shows, by the download's rule (spec file-download 「화면에 표시된 이름으로 내려받는다」 — the page's
// src/downloadPlan.js downloadName, without its extension guessing: a zip's files keep the names they have): Hangul composed (NFC), what no
// file system takes (/ \ : * ? " < > |) as _, control and invisible format characters (\p{Cf} — a right-to-left override, a zero-width
// space) dropped, no dot first, no dot or space last, at most NAME_MAX_BYTES with its extension kept. '' when nothing is left (. and ..).
export function zipSegment(raw) {
  let n = String(raw ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\p{Cf}/gu, '').replace(/[\\/]/g, '_').replace(/\s+/g, ' ')
  n = plainName(n, 10_000).replace(/^\.+/, '').replace(/[. ]+$/, '')
  if (!n) return ''
  if (byteLen(n) <= NAME_MAX_BYTES) return n
  const [stem, ext] = splitExt(n)
  const tail = ext ? `.${ext}` : ''
  return `${capBytes(stem, NAME_MAX_BYTES - byteLen(tail)).trim()}${tail}`
}

// Content-Disposition for a file name in any language: an ASCII filename= for clients that read only that (RFC 6266 Appendix D: first) and
// filename* with the name in UTF-8 (RFC 5987 — every byte that is not an attr-char %-escaped; encodeURIComponent leaves ' ( ) * as they are)
const ATTR = (s) => encodeURIComponent(s).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
export function contentDisposition(name, { inline = false } = {}) {
  const n = plainName(name, 255) || 'download'
  const [stem, ext] = splitExt(n)
  const asciiStem = stem.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\%;]/g, '_').replace(/\s+/g, ' ').trim()
  // (nothing readable left — an all-Hangul name: 「download」 with the extension)
  const ascii = `${/[A-Za-z0-9]/.test(asciiStem) ? asciiStem : 'download'}${ext ? `.${ext}` : ''}`
  return `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${ATTR(n)}`
}

// The names of a conversation's stored files (its file cards — the person's attachments, what the agent made — oldest first, and the files
// of this turn): lib/agent.js gives a result named after one of their keys the name of its file. query: lib/supa.js q (tests give theirs)
export const ROOM_FILES_MAX = 500
export async function roomFileNames(threadId, extra = [], { query = null } = {}) {
  const q = query || (await import('./supa.js')).q
  const rows = threadId ? await q(`select content->>'name' as name, content->>'url' as url, content->>'key' as key from pro_messages
    where thread_id=$1 and kind='file' order by created_at limit ${ROOM_FILES_MAX}`, [threadId]) : []
  return storageNames([...rows, ...(extra || [])])
}

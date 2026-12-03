// What a downloaded file is, from its first bytes. A site that names nothing — NotebookLM's audio overview
// arrives as "download" (2026-11-22 phone recording) — left a card with no type, so it had no player and no
// editor. The signatures here are the formats a file card plays or opens in place; anything else keeps the
// name it came with.
import JSZip from 'jszip'

const bytes = (s) => [...s].map((c) => c.charCodeAt(0))
const at = (b, off, sig) => b.length >= off + sig.length && sig.every((x, i) => b[off + i] === x)
const ascii = (b, from, to) => String.fromCharCode(...b.subarray(from, to))

// ISO media pictures (HEIF family — an iPhone's HEIC photo, AVIF; a camera's raw CR3) share the MP4 box format: their brands make them
// pictures, never a video or a recording (review 2026-12-03: every 「ftyp」 file read as mp4, so a shared HEIC photo was stored and drawn as
// a video and the agent was told to transcribe it). The major brand, else a compatible one when the major is a generic picture brand.
const AVIF_BRANDS = new Set(['avif', 'avis'])
const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs'])
const HEIF_BRANDS = new Set(['mif1', 'msf1', 'miaf', 'MiHE', 'MiHA', 'MiHB'])
const RAW_BRANDS = new Set(['crx '])
function isoPicture(b) {
  const major = ascii(b, 8, 12)
  if (RAW_BRANDS.has(major)) return 'raw'
  const size = b.length >= 4 ? ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0 : 0
  const compat = []
  for (let o = 16; o + 4 <= Math.min(size, b.length, 256); o += 4) compat.push(ascii(b, o, o + 4))
  const all = [major, ...compat]
  if (AVIF_BRANDS.has(major) || (HEIF_BRANDS.has(major) && all.some((x) => AVIF_BRANDS.has(x)))) return 'avif'
  if (HEIC_BRANDS.has(major) || (HEIF_BRANDS.has(major) && all.some((x) => HEIC_BRANDS.has(x)))) return 'heic'
  if (HEIF_BRANDS.has(major)) return 'heif'
  return null
}

// an Office or HWPX document is a zip: which one, by the part every such file has
const ZIP_PARTS = [['ppt/presentation.xml', 'pptx'], ['word/document.xml', 'docx'], ['xl/workbook.xml', 'xlsx'], ['Contents/content.hpf', 'hwpx']]

/** the extension a file's bytes show, or null when they match none of the formats here */
export async function sniffExt(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf || [])
  if (at(b, 0, bytes('%PDF-'))) return 'pdf'
  // ISO media (MP4 family): the brand says a picture (HEIC · HEIF · AVIF; a raw photo is nothing here), audio-only (M4A, M4B) or QuickTime
  if (at(b, 4, bytes('ftyp'))) {
    const pic = isoPicture(b)
    if (pic) return pic === 'raw' ? null : pic
    const brand = ascii(b, 8, 12)
    return brand.startsWith('M4A') || brand.startsWith('M4B') ? 'm4a' : brand.startsWith('qt') ? 'mov' : 'mp4'
  }
  if (at(b, 0, bytes('RIFF')) && at(b, 8, bytes('WAVE'))) return 'wav'
  if (at(b, 0, bytes('RIFF')) && at(b, 8, bytes('WEBP'))) return 'webp'
  if (at(b, 0, bytes('OggS'))) return 'ogg'
  if (at(b, 0, bytes('fLaC'))) return 'flac'
  if (at(b, 0, [0x1a, 0x45, 0xdf, 0xa3])) return 'webm'
  if (at(b, 0, [0x89, 0x50, 0x4e, 0x47])) return 'png'
  if (at(b, 0, [0xff, 0xd8, 0xff])) return 'jpg'
  if (at(b, 0, bytes('GIF8'))) return 'gif'
  // TIFF (a fax a site hands over as 「download」): Intel or Motorola byte order — the app draws it itself (src/tiff.js)
  if (at(b, 0, [0x49, 0x49, 0x2a, 0x00]) || at(b, 0, [0x4d, 0x4d, 0x00, 0x2a])) return 'tif'
  // MPEG audio: an ID3 tag, or a Layer III frame header; AAC in ADTS frames
  if (at(b, 0, bytes('ID3')) || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return 'mp3'
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'aac'
  if (at(b, 0, [0x50, 0x4b, 0x03, 0x04])) {
    const zip = await JSZip.loadAsync(b).catch(() => null)
    return ZIP_PARTS.find(([part]) => zip?.file(part))?.[1] || 'zip'
  }
  return null
}

// Speech and video by their bytes (2026-12-03 production, M-1203-05: a phone-call recording attached in the chat went to an agent that
// had no way to transcribe it): what the chat tells the agent to transcribe with the server (lib/agent.js · lib/attachments.js
// speechHint) and what the server's transcription takes (lib/speechFile.js). The formats above, and two only a recording brings: AMR
// (an older phone's call recorder) and an MPEG program stream. → {ext, mime, kind: 'audio' | 'video'} or null
const SPEECH = { m4a: 'audio/mp4', mp4: 'video/mp4', mov: 'video/quicktime', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', webm: 'video/webm',
  mp3: 'audio/mpeg', aac: 'audio/aac', amr: 'audio/amr', mpeg: 'video/mpeg' }
export async function speechFormat(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf || [])
  const head = b.subarray(0, 4096)
  const ext = at(head, 0, bytes('#!AMR')) ? 'amr' : at(head, 0, [0x00, 0x00, 0x01, 0xba]) ? 'mpeg' : await sniffExt(head)
  const mime = SPEECH[ext]
  return mime ? { ext, mime, kind: mime.split('/')[0] } : null
}

/**
 * The name a download is kept under: the site's own, with the extension its bytes show when that name says
 * nothing this app knows (no extension, or one `known` does not take). A known extension stays as the site
 * gave it; the result only ever adds to the name.
 */
export async function nameByContent(name, buf, known) {
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  if (ext && known(ext)) return name
  const found = await sniffExt(buf)
  return found && found !== ext ? `${name}.${found}` : name
}

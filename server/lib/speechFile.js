// A recording or a video the person gave the chat agent → its words, with the server's own transcription (the agent's transcribe_audio on
// pgpt-models, the tool server of LiteLLM's models other than chat — mcp/models.js). 2026-12-03 production (M-1203-05): a phone call attached for a transcript — the agent had no tool for it, downloaded a
// speech model into its sandbox, the process died and it ran the download again; twenty minutes on, the plan's first step was still running.
// The server already transcribes meetings (lib/meetings/transcribe.js — the same base, key, models and fallback); this reads one file:
//   where       an address of this deployment's storage that is the person's own (their chat uploads and the files made for them —
//               pgpt-pro/<their id>/…; a mail's attachment copy handed to them — the private bucket's mail/<company>/<their id>/…), or the
//               workspace path a chat upload has (/workspace/uploads/<their id>/<upload>/<name>), or a shared folder's file the caller
//               already read as the person (mcp/folders.js readFolderFile). Nothing else is read and no address is ever fetched: an address names an
//               object of this deployment's storage, which the server reads itself (no request to any other host — no SSRF).
//   what        the format is read from the bytes (lib/fileSniff.js speechFormat), never from the name
//   how         with ffmpeg on this machine: the sound track as 16 kHz mono WAV, cut into parts (PRO_TRANSCRIBE_CHUNK_S, 10 minutes — 19 MB,
//               under the service's 25 MB) and joined with [mm:ss]; without it (the production server image has none): the file as it is when
//               the service takes the format and it is 25 MB or less — otherwise an answer that says so and how to split it
//   in time     the whole call — reading the file too — ends inside the agent's MCP read timeout (deepagents' streamable HTTP, 300 s):
//               PRO_TRANSCRIBE_FILE_MS (240 s) from the tool's entry; the download is aborted at half of it; parts still waiting at the end are
//               named as missing, never a silent timeout
//   how much    the size is read before the bytes (storage metadata, git cat-file -s, stat): 25 MB without ffmpeg (all the service takes),
//               PRO_TRANSCRIBE_FILE_MAX_MB (100) with it; ffmpeg reads only the sniffed format from a local file (-f, -protocol_whitelist file)
//               and at most PRO_TRANSCRIBE_FILE_MAX_S (2 h) of it; calls in flight: PRO_TRANSCRIBE_FILE_PER_USER (2) a person,
//               PRO_TRANSCRIBE_FILE_AT_ONCE (6) a server — more is answered 「busy, try again」 (review 2026-12-03)
// The language is the person's main language (lib/mainLang.js) unless the agent names the one spoken.
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../config.js'
import { L } from './lang.js'
import { speechFormat } from './fileSniff.js'
import * as P from './privateStore.js'
import { mainLangOf, normMain, langName } from './mainLang.js'
import * as T from './meetings/transcribe.js'
import * as TD from './tempDirs.js'
import { uploadOfUrl, about } from './bigUpload.js'
import { slots } from './slots.js'

// what one request to /audio/transcriptions may carry, and the formats it takes
export const API_BYTES = 25 * 1024 * 1024
export const API_FORMATS = ['flac', 'm4a', 'mp3', 'mp4', 'mpeg', 'ogg', 'wav', 'webm']
// parts transcribed at once
const AT_ONCE = 2
const num = (name, d) => { const v = Number(process.env[name]); return process.env[name] && Number.isFinite(v) && v > 0 ? v : d }
export const limits = () => ({
  // the largest file read at all (a chat upload is 50 MB at most; a folder's video may be more)
  readBytes: num('PRO_TRANSCRIBE_FILE_MAX_MB', 100) * 1024 * 1024,
  // one part's length: 16 kHz mono 16-bit is 32 KB a second — 780 s is the most that stays under 25 MB
  chunkS: Math.min(780, Math.max(30, num('PRO_TRANSCRIBE_CHUNK_S', 600))),
  // the whole call (inside the agent's 300 s MCP read timeout), and one try of one part
  callMs: Math.min(270_000, num('PRO_TRANSCRIBE_FILE_MS', 240_000)),
  tryMs: num('PRO_TRANSCRIBE_FILE_TRY_MS', 120_000),
  // the most of one recording ffmpeg turns into parts (16 kHz mono WAV is 115 MB an hour on this machine's disk)
  maxS: num('PRO_TRANSCRIBE_FILE_MAX_S', 7200),
  // calls in flight: one person's, and this server's (each holds a file and up to two parts in memory)
  perUser: num('PRO_TRANSCRIBE_FILE_PER_USER', 2),
  atOnce: num('PRO_TRANSCRIBE_FILE_AT_ONCE', 6),
})
// expose: the message is the person's to read (mcp/models.js publicError — anything else is answered with a generic line)
const fail = (code, message, extra = {}) => Object.assign(new Error(message), { code, status: 400, expose: true, ...extra })
const mb = (n) => Math.round((n / 1024 / 1024) * 10) / 10
const clock = (s) => { const t = Math.max(0, Math.round(s)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }
// a refusal of the key itself: 401 · 403 from every model tried (the first one's code too, when a second was asked) — a timeout or a 5xx is not
const REFUSED = new Set(['http-401', 'http-403'])
export const keyRefused = (code, first) => REFUSED.has(code) && (!first || REFUSED.has(first))
const NO_MODEL = () => L('샌드박스에 음성 인식 모델을 설치하거나 내려받아 대신하지 말고, 사람에게 이 사정을 그대로 알리세요.', 'Do not install or download a speech model in the sandbox instead — tell the person exactly this.')

// ---------- ffmpeg on this machine (PRO_FFMPEG: its path, or 0 for none) ----------
const found = new Map()
export function ffmpegBin(set = process.env.PRO_FFMPEG) {
  if (['0', 'off', 'false', 'no'].includes(String(set || '').toLowerCase())) return Promise.resolve(null)
  const bin = set || 'ffmpeg'
  if (!found.has(bin)) found.set(bin, new Promise((ok) => execFile(bin, ['-version'], { timeout: 5000 }, (e) => ok(e ? null : bin))))
  return found.get(bin)
}

// ---------- where the file is ----------
// an object of this deployment's storage by its address (the server's own address, or the one the office host hands out)
const storageObject = (url) => P.objectOfUrl(url) || (config.supabasePublicUrl ? P.objectOfUrl(url, config.supabasePublicUrl) : null)
// the person's own: their files in the public bucket (pgpt-pro/<id>/…) or a copy of one of their mails' attachments in the private one
// (a mail card's — mail/…, or one the agent took from their Gmail — gmail/…, lib/gmailFiles.js)
export function ownObject(user, o) {
  if (!o || !user?.id || String(o.key).split('/').includes('..')) return false
  const id = String(user.id).toLowerCase()
  if (o.bucket === 'files') return String(o.key).toLowerCase().startsWith(`pgpt-pro/${id}/`)
  if (o.bucket === P.BUCKET) return String(o.key).startsWith(`mail/${P.seg(config.tenantId)}/${id}/`) || String(o.key).startsWith(P.gmailPrefix({ tenant: config.tenantId, userId: id }))
  return false
}
// a chat upload's workspace path → its storage key (lib/attachments.js saveAttachment keeps both)
const UPLOAD_PATH = /^\/workspace\/uploads\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/([^/]+)$/i
export function uploadKey(user, p) {
  const m = UPLOAD_PATH.exec(String(p || ''))
  if (!m || m[1].toLowerCase() !== String(user?.id || '').toLowerCase()) return null
  const ext = m[3].includes('.') ? m[3].split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin' : 'bin'
  return `pgpt-pro/${user.id}/att/${m[2].toLowerCase()}.${ext}`
}

// (a missing object answers 400 · 404; anything else is the storage failing, not the file missing; an abort is the call's time running out)
const storageError = (error) => Object.assign(new Error(`storage: ${error?.name || 'error'}`), {
  code: /abort|timeout/i.test(String(error?.name) + String(error?.message)) ? 'timeout' : ['400', '404'].includes(String(error?.statusCode ?? error?.status)) ? 'not_found' : 'storage' })
const real = {
  // an object's size from its metadata, before any of it is read
  size: async (bucket, key, { signal } = {}) => {
    const { admin } = await import('./supa.js')
    // (the client's info() takes no signal: the lookup is raced against it — the slot never waits on a storage that does not answer)
    const aborted = signal ? new Promise((_, no) => { const go = () => no(Object.assign(new Error('This operation was aborted'), { name: 'AbortError' })); if (signal.aborted) go(); else signal.addEventListener('abort', go, { once: true }) }) : null
    const { data, error } = await (aborted ? Promise.race([admin.storage.from(bucket).info(key), aborted]) : admin.storage.from(bucket).info(key))
      .catch((e) => ({ error: e }))
    if (error) throw storageError(error)
    return Number(data?.size)
  },
  download: async (bucket, key, { signal } = {}) => {
    const { admin } = await import('./supa.js')
    const { data, error } = await admin.storage.from(bucket).download(key, {}, signal ? { signal } : undefined)
    if (error) throw storageError(error)
    return Buffer.from(await data.arrayBuffer())
  },
  // where a workspace path is on this machine (local · Docker bundle), else null
  hostPath: async (p) => (await import('./missions.js')).workspaceHostPath(p).catch(() => null),
  configured: () => T.transcribeConfigured(),
  mainLang: (userId) => mainLangOf(userId),
  ffmpeg: () => ffmpegBin(),
  transcribe: (buf, o) => T.transcribe(buf, o),
}

const notMine = () => fail('not_allowed', L('이 사람의 파일만 받아쓸 수 있어요. 메시지의 「첨부 파일」에 있는 그 파일의 주소나 경로를 그대로 주거나, 지식의 파일이면 folder 와 path 로 주세요. 다른 사이트의 주소는 읽지 않아요.',
  "Only this person's own files can be transcribed. Give the address or path the message's attached files show for it as it is, or folder and path for a knowledge file. Addresses of other sites are not read."), { status: 403 })
const notFound = () => fail('not_found', L('그 파일을 찾지 못했어요. 메시지의 「첨부 파일」에 있는 주소나 경로를 그대로 주세요.', "I couldn't find that file. Give the address or path the message's attached files show, as it is."), { status: 404 })
const unreadable = () => fail('storage', L('저장소에서 그 파일을 읽지 못했어요. 잠시 뒤 다시 해 보세요.', "The file could not be read from storage. Try again in a moment."), { status: 502 })
const tooBig = (n, max) => fail('too_large', L(`파일이 ${mb(n)}MB 라 받아쓸 수 있는 ${mb(max)}MB 를 넘어요. 녹음을 나눠서(예: 20분씩) 하나씩 올려 주세요.`, `The file is ${mb(n)} MB, more than the ${mb(max)} MB that can be transcribed. Split the recording (say, 20 minutes each) and attach the parts one by one.`), { size_mb: mb(n) })
// more than one request to the service carries, on a server with no ffmpeg to cut it (said before any of it is read)
const tooBigAsIs = (n, ext = 'm4a') => fail('too_large', L(`파일이 ${mb(n)}MB 라 한 번에 받아쓸 수 있는 25MB 를 넘고, 이 서버에는 파일을 나누는 도구(ffmpeg)가 없어요. 녹음을 25MB 이하(보통 20분 안쪽)로 나눠 하나씩 올려 주세요 — 휴대폰 녹음 앱의 자르기, 또는 컴퓨터에서 ffmpeg -i <파일> -f segment -segment_time 600 -c copy 부분%03d.${ext}.`,
  `The file is ${mb(n)} MB, more than the 25 MB one request can carry, and this server has no tool to split it (ffmpeg). Split the recording into parts of 25 MB or less (usually under 20 minutes) and attach them one by one — the phone recorder's trim, or on a computer: ffmpeg -i <file> -f segment -segment_time 600 -c copy part%03d.${ext}.`), { size_mb: mb(n), limit_mb: 25 })
// the most a call reads: all the service takes in one request without ffmpeg, PRO_TRANSCRIBE_FILE_MAX_MB with it
export const maxBytes = (ff, lim = limits()) => (ff ? lim.readBytes : Math.min(lim.readBytes, API_BYTES))
export const tooLarge = (n, { ff, max, ext } = {}) => (!ff && max <= API_BYTES ? tooBigAsIs(n, ext) : tooBig(n, max))
const extOfKey = (k) => { const e = String(k || '').split('/').pop().split('.').slice(1).pop() || ''; return /^[a-z0-9]{2,5}$/i.test(e) ? e.toLowerCase() : 'm4a' }
const slow = () => fail('timeout', L('정해진 시간 안에 저장소에서 그 파일을 받지 못했어요. 잠시 뒤 다시 해 보세요.', 'The file could not be fetched from storage in time. Try again in a moment.'), { status: 504 })

// The bytes of `file` (an address or a workspace path), read as the person → {buf, name}. max: the most to read (maxBytes) — the size is
// known before any byte is read; deadline: the call's end (the download is aborted at half of what is left of it); ff: ffmpeg is here
export async function readSource(user, file, deps = {}, { max = maxBytes(null), deadline = Date.now() + limits().callMs, ff = null } = {}) {
  const d = { ...real, ...deps }
  const f = String(file || '').trim()
  if (!f) throw fail('no_file', L('받아쓸 파일을 주세요: file(첨부 파일의 주소나 경로) 또는 folder 와 path.', 'Name the file to transcribe: file (the attachment\'s address or path), or folder and path.'))
  const big = (n, ext) => tooLarge(n, { ff, max, ext })
  // an object of the storage: its size, then its bytes, within the time left
  // the size lookup gets a few seconds of the call's time (PRO_TRANSCRIBE_SIZE_MS, 10 s): metadata answers at once or not at all
  const fetchObject = async (bucket, key) => {
    const n = await d.size(bucket, key, { signal: AbortSignal.timeout(Math.max(500, Math.min(num('PRO_TRANSCRIBE_SIZE_MS', 10_000), deadline - Date.now()))) })
    if (!(n >= 0)) throw unreadable()
    if (n > max) throw big(n, extOfKey(key))
    const signal = AbortSignal.timeout(Math.max(1000, Math.floor((deadline - Date.now()) / 2)))
    const buf = await d.download(bucket, key, { signal })
    if (buf.length > max) throw big(buf.length, extOfKey(key))
    return buf
  }
  const storageFailed = (e) => { throw e?.expose ? e : e?.code === 'not_found' ? notFound() : e?.code === 'timeout' ? slow() : unreadable() }
  if (/^https?:\/\//i.test(f)) {
    // a long recording kept in its parts (lib/bigUpload.js): read here by its id, only this person's; its sound alone is taken from it
    const long = uploadOfUrl(f)
    if (long) {
      if (long.userId !== String(user.id).toLowerCase()) throw notMine()
      const { size, name } = await about(long.userId, long.id).catch(() => { throw notFound() })
      if (!ff) throw big(size, extOfKey(name))
      const { soundOf } = await import('./videoRead.js')
      return { buf: await soundOf(user, long.id, ff, deadline, limits().maxS + 60).catch((e) => { throw e?.code === 'timeout' ? slow() : e?.expose ? e : unreadable() }), name }
    }
    const o = storageObject(f)
    if (!o || !ownObject(user, o)) throw notMine()
    return { buf: await fetchObject(o.bucket, o.key).catch(storageFailed), name: '' }
  }
  if (f.startsWith('/workspace/')) {
    const mine = `/workspace/uploads/${user.id}/`
    if (!f.toLowerCase().startsWith(mine.toLowerCase()) || f.split('/').includes('..')) throw notMine()
    const name = path.posix.basename(f)
    // a chat upload: its copy in storage (the agent's workspace is on other machines in production)
    const key = uploadKey(user, f)
    if (key) {
      const buf = await fetchObject('files', key).catch((e) => { if (e?.code === 'not_found') return null; return storageFailed(e) })
      if (buf) return { buf, name }
    }
    // the workspace on this machine: only a file inside this person's uploads, after links are followed (a file that goes meanwhile:
    // not found — never a file system message, which names the machine's paths)
    try {
      const host = await d.hostPath(f)
      const base = await d.hostPath(mine.slice(0, -1))
      const realHost = host && await fs.realpath(host).catch(() => null)
      const realBase = base && await fs.realpath(base).catch(() => null)
      if (!realHost || !realBase || !realHost.startsWith(realBase + path.sep)) throw notFound()
      const st = await fs.stat(realHost)
      if (!st.isFile()) throw notFound()
      if (st.size > max) throw big(st.size, extOfKey(name))
      return { buf: await fs.readFile(realHost), name }
    } catch (e) { throw e?.expose ? e : notFound() }
  }
  throw notMine()
}

// ---------- how long, and in parts ----------
// seconds of a WAV (its header) or of an MP4-family file (the movie header's duration); null when the bytes do not say
export function secondsOf(buf, ext) {
  try {
    if (ext === 'wav') { const ms = T.wavMs(buf); return ms ? ms / 1000 : null }
    if (['m4a', 'mp4', 'mov'].includes(ext)) return mp4Seconds(buf)
  } catch { /* not readable */ }
  return null
}
function mp4Seconds(b) {
  // a box of this type between from and to → [its content's start, its end]
  const box = (from, to, type) => {
    for (let i = from; i + 8 <= to;) {
      let size = b.readUInt32BE(i), head = 8
      if (size === 1) { if (i + 16 > to) return null; size = Number(b.readBigUInt64BE(i + 8)); head = 16 } else if (size === 0) size = to - i
      if (size < head) return null
      if (b.toString('latin1', i + 4, i + 8) === type) return [i + head, Math.min(i + size, to)]
      i += size
    }
    return null
  }
  const moov = box(0, b.length, 'moov')
  const mvhd = moov && box(moov[0], moov[1], 'mvhd')
  if (!mvhd) return null
  const o = mvhd[0] + 4
  const [scale, dur] = b[mvhd[0]] === 1 ? [b.readUInt32BE(o + 16), Number(b.readBigUInt64BE(o + 20))] : [b.readUInt32BE(o + 8), b.readUInt32BE(o + 12)]
  return scale ? dur / scale : null
}

// the demuxer for each sniffed format (ffmpeg is never left to guess — nor to open anything but the local file it is given)
export const DEMUXER = { m4a: 'mov', mp4: 'mov', mov: 'mov', wav: 'wav', ogg: 'ogg', flac: 'flac', webm: 'matroska', mp3: 'mp3', aac: 'aac', amr: 'amr', mpeg: 'mpeg' }
const run = (bin, args, ms) => new Promise((ok, no) => execFile(bin, args, { timeout: Math.max(5000, ms), killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 }, (e) => (e ? no(Object.assign(e, { code: 'ffmpeg' })) : ok())))
// ffmpeg's arguments: the sniffed demuxer, local files only, the first maxS seconds, the sound as 16 kHz mono WAV parts of chunkS seconds
export function splitArgs(src, fmt, { chunkS, maxS }, out) {
  return ['-nostdin', '-v', 'error', '-y', '-protocol_whitelist', 'file', '-f', DEMUXER[fmt.ext] || fmt.ext, '-i', src, '-t', String(maxS),
    '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-fflags', '+bitexact', '-flags:a', '+bitexact',
    '-f', 'segment', '-segment_time', String(chunkS), '-reset_timestamps', '1', out]
}
// The sound track as 16 kHz mono WAV parts of chunkS seconds, in a temporary folder → {dir, parts: [{file, from, to}]} (the caller drops dir)
export async function splitParts(ff, buf, fmt, { chunkS, deadline, maxS = limits().maxS }) {
  const dir = await TD.makeTemp('pro-speech-')
  try {
    const src = path.join(dir, `in.${fmt.ext}`)
    await fs.writeFile(src, buf, { mode: 0o600 })
    await run(ff, splitArgs(src, fmt, { chunkS, maxS }, path.join(dir, 'part-%03d.wav')), deadline - Date.now() - 30_000)
    await fs.rm(src, { force: true })
    const parts = []
    let from = 0
    for (const n of (await fs.readdir(dir)).filter((x) => /^part-\d{3,}\.wav$/.test(x)).sort()) {
      const file = path.join(dir, n)
      // 16 kHz mono 16-bit: 32,000 bytes a second after the 44-byte header (bitexact: no other chunk)
      const s = Math.max(0, ((await fs.stat(file)).size - 44) / 32000)
      if (s < 0.05) continue
      parts.push({ file, from, to: from + s })
      from += s
    }
    return { dir, parts }
  } catch (e) { await TD.dropTemp(dir); throw e }
}

// ---------- the words ----------
// The words of one recording (src: {buf, name}) → {text, duration_s, model, language, parts, …}; a failure is thrown with its code
// deadline: the call's end (from the tool's entry — transcribeAudio); ff: ffmpeg here (undefined: looked up)
export async function transcribeFile(user, src, { language = '', deps = {}, deadline = 0, ff } = {}) {
  const d = { ...real, ...deps }
  const lim = limits()
  const t0 = Date.now()
  deadline ||= t0 + lim.callMs
  if (ff === undefined) ff = await d.ffmpeg()
  const fmt = await speechFormat(src.buf)
  const max = maxBytes(ff, lim)
  if (src.buf.length > max) throw tooLarge(src.buf.length, { ff, max, ext: fmt?.ext })
  if (!fmt) throw fail('not_audio', L(`소리나 영상 파일이 아니에요(파일의 내용으로 확인했어요). 받아쓸 수 있는 형식: ${API_FORMATS.join(' · ')}.`, `This is not a sound or video file (checked by its content). Formats that can be transcribed: ${API_FORMATS.join(' · ')}.`), { status: 415 })
  const spoken = normMain(language) || await d.mainLang(user.id)
  let cut = null
  if (ff) {
    cut = await splitParts(ff, src.buf, fmt, { chunkS: lim.chunkS, deadline, maxS: lim.maxS }).catch((e) => { console.warn(`[speech] split: ${e.code || e.name} (${fmt.ext}, ${mb(src.buf.length)} MB)`); return null })
    if (cut && !cut.parts.length) await TD.dropTemp(cut.dir)
    // (a video the converter took no sound from has no sound track, or a broken one; a sound file it could not read may still be one the
    // service reads — it goes as it is below)
    if ((cut && !cut.parts.length) || (!cut && fmt.kind === 'video')) throw fail('no_sound', L('이 파일에서 소리를 찾지 못했어요(소리 트랙이 없거나 비어 있거나 손상됐어요).', 'No sound was found in this file (no audio track, an empty one, or a damaged one).'))
  }
  let parts
  if (cut) parts = cut.parts.map((p) => ({ ...p, ext: 'wav', type: 'audio/wav' }))
  else {
    // no converter here (or it could not read the file): the file as it is, when the service takes it
    if (!API_FORMATS.includes(fmt.ext)) {
      throw fail('format', ff
        ? L(`이 파일(${fmt.ext.toUpperCase()})을 읽지 못했어요 — 손상됐거나 소리가 없을 수 있어요.`, `This file (${fmt.ext.toUpperCase()}) could not be read — it may be damaged or have no sound.`)
        : L(`${fmt.ext.toUpperCase()} 형식은 받아쓰기 서비스가 받지 않고, 이 서버에는 바꾸는 도구(ffmpeg)가 없어요. m4a · mp3 · wav 로 바꿔서 다시 올려 주세요. 받는 형식: ${API_FORMATS.join(' · ')}.`,
          `The transcription service does not take ${fmt.ext.toUpperCase()}, and this server has no converter (ffmpeg). Convert it to m4a, mp3 or wav and attach it again. Formats taken: ${API_FORMATS.join(' · ')}.`), { status: 415 })
    }
    if (src.buf.length > API_BYTES) {
      // (ffmpeg is here but could not read it — not 「no ffmpeg」: review 2026-12-03)
      throw ff
        ? fail('unreadable', L(`이 서버의 변환 도구가 이 파일(${fmt.ext.toUpperCase()}, ${mb(src.buf.length)}MB)을 읽지 못했고, 25MB 를 넘어 그대로 보낼 수도 없어요. 손상된 파일일 수 있어요 — 다시 저장하거나 25MB 이하로 나눠 하나씩 올려 주세요.`,
          `This server's converter could not read this file (${fmt.ext.toUpperCase()}, ${mb(src.buf.length)} MB), and at more than 25 MB it cannot be sent as it is either. It may be damaged — save it again, or split it into parts of 25 MB or less and attach them one by one.`), { status: 415, size_mb: mb(src.buf.length) })
        : tooBigAsIs(src.buf.length, fmt.ext)
    }
    parts = [{ buf: src.buf, ext: fmt.ext, type: fmt.mime, from: 0, to: secondsOf(src.buf, fmt.ext) }]
  }
  try {
    const out = new Array(parts.length)
    let next = 0
    const worker = async () => {
      for (;;) {
        const i = next++
        if (i >= parts.length) return
        const p = parts[i]
        // (a part that could not finish before the call ends is named as missing — never a silent timeout)
        if (deadline - Date.now() < 3000) { out[i] = { error: 'time' }; continue }
        try {
          out[i] = await d.transcribe(p.buf || await fs.readFile(p.file), { type: p.type, ext: p.ext, language: spoken, timeoutMs: lim.tryMs, deadline })
        } catch (e) { out[i] = { error: e.code || 'failed', ...(e.firstCode ? { first: e.firstCode } : {}) } }
      }
    }
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, parts.length) }, worker))
    const done = out.filter((r) => !r.error)
    const failed = out.map((r, i) => (r.error ? { i, ...r } : null)).filter(Boolean)
    console.log(`[speech] ${fmt.ext} ${mb(src.buf.length)} MB · ${parts.length} part(s) · ${done.length} done · ${cut ? 'split' : 'as is'} · ${spoken} · ${Date.now() - t0} ms`)
    if (!done.length) {
      const why = failed[0]?.error || 'failed'
      // the transcription service refused this server's key (401 · 403 — every model tried): a setup to fix, not a moment to wait. 2026-12-12
      // production: 「잠시 뒤 다시 해 보고」 had the agent call twice more; the server's own self-test (/api/config transcribe) said http-401 too.
      if (keyRefused(why, failed[0]?.first)) {
        throw fail('key_refused', L(`받아쓰기 서비스가 이 서버의 키를 받지 않았어요(${why}). 다시 불러도 같아요 — 사람에게 「관리자가 받아쓰기 설정(받아쓰기 모델의 키 · 서비스 키가 쓸 수 있는 모델)을 고쳐야 한다」고 전하고, 녹음 없이 할 수 있는 일은 계속하세요. ${NO_MODEL()}`,
          `The transcription service refused this server's key (${why}). Calling again gives the same — tell the person an administrator has to fix the transcription setup (the transcription model's key, the models the service key may use), and go on with what can be done without the recording. ${NO_MODEL()}`),
        { status: 502, reason: why, retry: false, ...(failed[0]?.first ? { first: failed[0].first } : {}) })
      }
      throw fail(why === 'time' ? 'timeout' : 'failed', why === 'time'
        ? L(`${Math.round(lim.callMs / 1000)}초 안에 받아쓰지 못했어요. 녹음을 더 짧게 나눠 다시 해 보세요. ${NO_MODEL()}`, `It could not be transcribed within ${Math.round(lim.callMs / 1000)} s. Split the recording into shorter parts and try again. ${NO_MODEL()}`)
        : L(`받아쓰기 서비스가 이 녹음을 받아쓰지 못했어요(${why}). 잠시 뒤 다시 해 보고, 계속 안 되면 관리자에게 받아쓰기 설정(모델 · 키)을 확인해 달라고 하세요. ${NO_MODEL()}`,
          `The transcription service could not transcribe this recording (${why}). Try again in a moment; if it keeps failing, ask an administrator to check the transcription setup (model, key). ${NO_MODEL()}`),
      { status: 502, reason: why, ...(failed[0]?.first ? { first: failed[0].first } : {}) })
    }
    const at = (i) => (parts.length > 1 ? `[${clock(parts[i].from)}] ` : '')
    const text = out.map((r, i) => (r.error || !r.text ? '' : `${at(i)}${r.text}`)).filter(Boolean).join('\n\n')
    const known = parts.every((p) => p.to != null)
    const seconds = known ? parts.at(-1).to : done.length === 1 && out[0]?.seconds ? out[0].seconds : null
    const missing = failed.map((r) => ({ from: clock(parts[r.i].from), ...(parts[r.i].to != null ? { to: clock(parts[r.i].to) } : {}), reason: r.error }))
    // (ffmpeg took the first maxS seconds only: the rest is said, not silently dropped)
    const truncated = !!cut && seconds != null && seconds >= lim.maxS - 1
    return {
      ...(src.name ? { file: src.name } : {}),
      text,
      ...(seconds != null ? { duration_s: Math.round(seconds * 10) / 10 } : {}),
      model: [...new Set(done.map((r) => r.model))].join(', '),
      language: spoken, language_name: langName(spoken),
      parts: parts.length,
      ...(missing.length ? { incomplete: true, missing } : {}),
      ...(truncated ? { truncated: true, note_limit: L(`앞의 ${clock(lim.maxS)}까지만 받아썼어요(한 번에 받아쓰는 길이의 한도). 나머지는 녹음을 나눠 다시 올려 주세요.`, `Only the first ${clock(lim.maxS)} was transcribed (the most one call takes). Split the rest off and attach it again.`) } : {}),
      note: !text
        ? L('말소리를 찾지 못했어요(조용하거나 말이 없는 녹음일 수 있어요). 사람에게 그대로 알리세요.', 'No speech was found (the recording may be silent or have no words). Tell the person so.')
        : missing.length
          ? L(`일부만 받아썼어요 — ${missing.map((m) => `${m.from}${m.to ? `~${m.to}` : ''}`).join(', ')} 구간이 비어 있어요(${[...new Set(missing.map((m) => m.reason))].join(', ')}). 사람에게 이 사실을 함께 알리세요.`,
            `Only part of it was transcribed — ${missing.map((m) => `${m.from}${m.to ? `–${m.to}` : ''}`).join(', ')} is missing (${[...new Set(missing.map((m) => m.reason))].join(', ')}). Tell the person this too.`)
          : L('받아쓴 글이에요. 사람이 요청한 대로(그대로 · 요약 · 회의록 등) 이 글로 답하세요. 말한 사람은 구분하지 않았어요.', 'The transcript. Answer from it as the person asked (as it is, a summary, minutes …). Speakers are not told apart.'),
    }
  } finally { if (cut) await TD.dropTemp(cut.dir) }
}

// Transcription not set up on this server (no key): thrown before anything is read
export function mustBeSetUp(deps = {}) {
  const d = { ...real, ...deps }
  if (d.configured()) return
  throw fail('not_configured', L(`이 서버에는 받아쓰기(음성 → 글)가 설정되어 있지 않아요. 관리자에게 받아쓰기 설정을 요청해 주세요. ${NO_MODEL()}`,
    `Speech-to-text is not set up on this server. Ask an administrator to set up transcription. ${NO_MODEL()}`), { status: 503 })
}
// Calls in flight, this server's and each person's: past the limits a call is answered 「busy」 at once (several Lite pods: per pod — lib/slots.js)
const flying = slots()
export const inFlight = () => flying.stats()
function takeSlot(userId, lim) {
  const got = flying.take(userId, { perUser: lim.perUser, atOnce: lim.atOnce })
  if (got.refused) {
    throw fail('busy', got.refused === 'person'
      ? L(`이 사람의 받아쓰기가 이미 ${got.mine}개 진행 중이에요. 그것이 끝난 뒤 다시 해 보세요.`, `${got.mine} transcriptions of this person are already running. Try again once they are done.`)
      : L('지금 서버에서 받아쓰는 녹음이 많아 바로 시작하지 못했어요. 잠시(30초쯤) 뒤 다시 해 보세요.', 'The server is transcribing many recordings right now. Try again in a moment (about 30 seconds).'), { status: 429, retry_after_s: 30 })
  }
  return got.release
}
// The tool (mcp/models.js transcribe_audio): {file} — or readFolder({max, tooLarge}), the caller reading a folder's file as the person
// (→ {buf, name}) — → the words. The call's time starts here (reading counts), and so does its place in line.
export async function transcribeAudio(user, args = {}, { readFolder = null, deps = {} } = {}) {
  const d = { ...real, ...deps }
  mustBeSetUp(d)
  const lim = limits()
  const deadline = Date.now() + lim.callMs
  const release = takeSlot(String(user.id), lim)
  try {
    const ff = await d.ffmpeg()
    const max = maxBytes(ff, lim)
    const src = readFolder ? await readFolder({ max, tooLarge: (n, ext) => tooLarge(n, { ff, max, ext }) }) : await readSource(user, args.file, d, { max, deadline, ff })
    return await transcribeFile(user, src, { language: args.language, deps: d, deadline, ff })
  } finally { release() }
}

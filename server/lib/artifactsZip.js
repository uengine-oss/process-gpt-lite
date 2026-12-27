// 「모두 내려받기」 — a view's files as one zip, and one file of it (2026-12-10 휴대폰 녹화: 「프로젝트 산출물이 있는데 전체를 zip으로 다운로드
// 받는 기능이 필요해요 … 전체를 통으로 누르면 길게 눌렀을 때도 다운받기도 해야 해요 … 모두 공유 옆에 다운로드 받기」 — change
// openspec/changes/artifacts-download-all, spec chat-artifacts 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」).
//   · what goes in: the cards the page shows (ids — which ones a view has is the page's rule: src/artifactScope.js), each checked as opening
//     it is (lib/fileCards.js cardsFor — one rule with cardFor); one the person may not open is neither put in nor counted
//   · where each file is read: where opening it would read it, nothing published for it (lib/fileCards.js cardSource — a project folder's
//     git object, a storage object, the workspace, the room's storage)
//   · its path inside: the folder view's (the project folder's path, else its place in its work folder — the page's src/folderView.js pathIn;
//     server/test/artifactsZip.test.js holds the two to one table), each part named by the download's rule (lib/fileNames.js zipSegment),
//     the same path twice 「이름 (2).확장자」 (distinctName — the first in the page's order keeps the name)
//   · the zip itself: the kept files' zip (lib/folders/seats.js zipOut — its stream, its limits, its count of zips at once)
// Sizes are counted before anything is sent: a file not readable then is left out and counted (X-Zip-Skipped); one that fails once the
// zip is going fails the zip — never an empty or another file in its place. Nothing here writes a file's name to the log.
import { spawn } from 'node:child_process'
import fsp from 'node:fs/promises'
import { Readable } from 'node:stream'
import { config } from '../config.js'
import { L } from './lang.js'
import { zipSegment, distinctName, splitExt, NAME_MAX_BYTES } from './fileNames.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MB = 1024 * 1024
const fail = (status, message, why) => Object.assign(new Error(message), { status, ...(why ? { why } : {}) })
const changed = () => Object.assign(new Error('a file changed while it was being zipped'), { code: 'ZIP_SOURCE_CHANGED' })
// how many cards are looked at together (their sizes: a git object, a HEAD to storage)
export const AT_ONCE = 6

// ---------- the paths inside ----------
const segs = (p) => String(p || '').replace(/\\/g, '/').normalize('NFC').split('/').filter((s) => s && s !== '.')
// where a card's file sits — the page's src/fileGroups.js relPath (inside a conversation's folder, a project's working copy there, an upload
// folder, the top of the workspace) and src/folderView.js pathIn (a project folder's own path first)
export function relPath(c) {
  const name = String(c?.name || '')
  const p = String(c?.path || '').replace(/\\/g, '/')
  if (!p) return name
  const m = /^\/workspace\/\.bpmn\/[^/]+\/folders\/[^/]+\/(.+)$/.exec(p) || /^\/workspace\/\.bpmn\/[^/]+\/(.+)$/.exec(p)
    || /^\/workspace\/uploads\/[^/]+\/(.+)$/.exec(p) || /^\/workspace\/(.+)$/.exec(p)
  const rel = m ? m[1] : p.replace(/^\/+/, '')
  return rel || name
}
export function pathIn(c) {
  const p = c?.projectFile?.path || relPath(c || {})
  return segs(p).join('/') || String(c?.name || '')
}
// The parts of a card's path inside the zip: its folders, then the name the page shows (the card's name — a file the agent saved under a
// storage key's name is still shown by its own); under: one folder's download — only what is in it, that folder at the top (null: not in it)
export function partsOf(c, under = '') {
  const all = segs(pathIn(c))
  if (!all.length) return null
  const u = segs(under)
  if (u.length) {
    if (all.length <= u.length || u.some((d, i) => d !== all[i])) return null
    all.splice(0, u.length - 1)
  }
  const name = String(c?.name || '').trim()
  if (name) all[all.length - 1] = name
  return all
}
// Each entry's path inside — [{parts, …}] in the page's order → the same with rel: every part by the download's name rule, and no two
// files on one path — nor a file where a folder is, nor a folder where a file is — however their case is written (a Mac's and Windows'
// file systems do not tell 「README.md」 from 「readme.md」): the later one takes 「(2)」, 「(3)」 …
export function zipPlan(entries = []) {
  const fold = (s) => s.normalize('NFC').toLowerCase()
  const dirs = new Map()   // a folder (folded path) → its path as written first
  const files = new Set()  // a file (folded path)
  const kids = new Map()   // a folder (folded path, '' the top) → the names in it (folders and files, as written)
  const kid = (k, name) => { if (!kids.has(k)) kids.set(k, []); kids.get(k).push(name) }
  const join = (a, b) => (a ? `${a}/${b}` : b)
  const apart = (name, k) => distinctName(name, kids.get(k) || [], 10_000, { fold: true, maxBytes: NAME_MAX_BYTES })
  return entries.map((e) => {
    let parts = (e.parts || []).map(zipSegment).filter(Boolean)
    if (!parts.length) parts = ['file']
    let real = '', key = ''
    for (const d of parts.slice(0, -1)) {
      let k = join(key, fold(d))
      if (dirs.has(k)) { real = dirs.get(k); key = k; continue }
      let name = d
      if (files.has(k)) { name = apart(d, key); k = join(key, fold(name)) }
      const r = join(real, name)
      dirs.set(k, r)
      kid(key, name)
      real = r
      key = k
    }
    let name = parts.at(-1)
    let k = join(key, fold(name))
    if (files.has(k) || dirs.has(k)) { name = apart(name, key); k = join(key, fold(name)) }
    files.add(k)
    kid(key, name)
    return { ...e, rel: join(real, name) }
  })
}
// formats already compressed (by their extension — a file's structure, never what it says): kept as they are in the zip, the server's time
// spent on the rest
const STORED = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'heic', 'mp3', 'm4a', 'aac', 'ogg', 'opus', 'flac', 'mp4', 'm4v', 'mov', 'webm',
  'mkv', 'zip', '7z', 'gz', 'rar', 'docx', 'xlsx', 'pptx', 'hwpx', 'odt', 'ods', 'odp', 'pdf', 'xmind'])
export const stored = (rel) => STORED.has(splitExt(String(rel).split('/').pop())[1].toLowerCase())
// the zip's name: what the page asked (「<프로젝트> 산출물」), cleaned as a file's, with .zip
export function zipName(raw) {
  const n = zipSegment(String(raw || '').trim()) || L('산출물', 'outputs')
  return /\.zip$/i.test(n) ? n : `${n}.zip`
}

// ---------- where the bytes are: a source's size, and its bytes read only when the zip comes to it ----------
const storageUrl = (bucket, key) => `${config.supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${key.split('/').map(encodeURIComponent).join('/')}`
const storageHeaders = () => ({ Authorization: `Bearer ${config.serviceKey}`, apikey: config.serviceKey })
async function git(repo, args) {
  const G = await import('./folders/git.js')
  return G.git(repo, args, { check: false })
}
// → bytes, or null (not there now)
export async function sizeOf(src) {
  if (src.kind === 'git') {
    const n = Number(String(await git(src.repo, ['cat-file', '-s', src.sha])).trim())
    return Number.isFinite(n) && n >= 0 && /^[0-9a-f]{40}$/.test(src.sha) ? n : null
  }
  if (src.kind === 'storage') {
    const r = await fetch(storageUrl(src.bucket, src.key), { method: 'HEAD', headers: storageHeaders(), signal: AbortSignal.timeout(15_000) }).catch(() => null)
    const n = r?.ok ? Number(r.headers.get('content-length')) : NaN
    return Number.isFinite(n) && n >= 0 ? n : null
  }
  if (src.kind === 'parts') return (await import('./bigUpload.js')).about(src.owner, src.upload).then((x) => x.size, () => null)
  if (src.kind === 'file') {
    const st = await fsp.lstat(src.path).catch(() => null)
    return st?.isFile() ? st.size : null
  }
  return null
}
// a git object's bytes, as git reads them out (never all of it held); range: only bytes start..end (git has no ranges — the ones before are
// read and dropped, and the reading stops after end)
function gitStream(repo, sha, size, range = null) {
  const from = range ? range.start : 0, to = range ? range.end : size - 1
  return Readable.from((async function* () {
    const G = await import('./folders/git.js')
    const child = spawn('git', [...G.baseArgs(), 'cat-file', 'blob', sha], { cwd: repo, env: G.gitEnv(), stdio: ['ignore', 'pipe', 'ignore'] })
    let n = 0
    try {
      for await (const c of child.stdout) {
        const at = n
        n += c.length
        if (n > size) throw changed()
        if (n <= from) continue
        const part = c.subarray(Math.max(0, from - at), Math.min(c.length, to + 1 - at))
        if (part.length) yield part
        if (n > to) return
      }
      if (n !== size) throw changed()
    } finally { if (child.exitCode === null) child.kill() }
  })(), { objectMode: false })
}
// a storage object's bytes (the service's key — no address made for anyone); range: storage's own Range (206), checked to be that long
function storageStream(bucket, key, size, range = null) {
  const want = range ? range.end - range.start + 1 : size
  return Readable.from((async function* () {
    const ac = new AbortController()
    try {
      const r = await fetch(storageUrl(bucket, key), { headers: { ...storageHeaders(), ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}) }, signal: ac.signal })
      if (!r.ok || !r.body || (range && r.status !== 206 && !(range.start === 0 && range.end === size - 1))) throw changed()
      let n = 0
      for await (const c of r.body) { n += c.length; if (n > want) throw changed(); yield Buffer.from(c) }
      if (n !== want) throw changed()
    } finally { ac.abort() }
  })(), { objectMode: false })
}
// range: {start, end} (inclusive — routes/zip.js rangeOf) to read only those bytes: a sound · a video a viewer plays in parts (the file link's
// page — lib/shareLinks.js); none: the whole file
export async function openOf(src, size, range = null) {
  if (src.kind === 'git') return gitStream(src.repo, src.sha, size, range)
  if (src.kind === 'storage') return storageStream(src.bucket, src.key, size, range)
  if (src.kind === 'parts') return (await import('./bigUpload.js')).stream(src.owner, src.upload, size, range)
  const SE = await import('./folders/seats.js')
  return range ? SE.lazyFile(src.path, range.end + 1, range.start) : SE.lazyFile(src.path, size)
}
// the person's cards (ids) as the zip's entries: [{id, name, parts, size, open}] and how many could not be read now — the ones the person
// may not open are not among them, nor counted. Looked at AT_ONCE at a time.
export async function sourcesOf(user, ids, under = '') {
  const FC = await import('./fileCards.js')
  const rows = await FC.cardsFor(user, ids)
  const want = ids.map((id) => rows.get(id)).filter(Boolean)
  const out = new Array(want.length).fill(null)
  const gone = new Array(want.length).fill(null)
  let skipped = 0
  let next = 0
  const one = async () => {
    for (let i = next++; i < want.length; i = next++) {
      const row = want[i]
      const parts = partsOf(row.content, under)
      if (!parts) continue
      const src = await FC.cardSource(user, row).catch(() => null)
      const size = src ? await sizeOf(src).catch(() => null) : null
      if (size == null) { skipped++; gone[i] = String(row.content?.name || parts.at(-1)); continue }
      out[i] = { id: String(row.id), name: String(row.content?.name || parts.at(-1)), parts, size, src }
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, want.length) }, one))
  return { entries: out.filter(Boolean), skipped, skippedNames: gone.filter(Boolean), readable: want.length }
}

// ---------- the zip ----------
// a person's zip being made on this server (one at a time each — 409 mine)
const going = new Set()
export const goingFor = (user) => going.has(String(user?.id))
// body: {ids, name, under} → {stream, name, count, skipped, bytes}; check: only whether it may now ({ok, count, skipped, bytes}).
// deps.sources (tests): the entries without a database — sourcesOf's answer; deps.open: a source's bytes
export async function artifactsZip(user, body = {}, { check = false, deps = {} } = {}) {
  const SE = await import('./folders/seats.js')
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map((x) => String(x || '').toLowerCase()).filter((x) => UUID.test(x)))]
  if (!ids.length) throw fail(400, L('내려받을 산출물을 골라 주세요.', 'Choose the outputs to download.'))
  const { fileMb, allMb, filesMax } = SE.zipLimits()
  if (ids.length > filesMax) {
    throw fail(413, L(`산출물이 ${filesMax.toLocaleString('ko-KR')}개를 넘어 한 번에 내려받을 수 있는 개수 한도를 넘었어요. 폴더별로 나눠 내려받아 주세요.`,
      `There are more than ${filesMax.toLocaleString('en-US')} outputs, more than can be downloaded at once. Download them folder by folder.`), 'too-big')
  }
  const me = String(user?.id || '')
  if (going.has(me)) throw fail(409, L('이미 내려받기 파일을 만들고 있어요. 그 내려받기가 끝난 뒤 다시 시도해 주세요.', 'A download is already being made for you. Try again once it is done.'), 'mine')
  if (SE.zipsFull()) throw SE.zipsBusy()
  going.add(me)
  let handed = false
  try {
    const under = segs(body.under).join('/')
    const got = deps.sources ? await deps.sources(user, ids, under) : await sourcesOf(user, ids, under)
    if (!got.entries.length) throw fail(404, L('내려받을 수 있는 산출물이 없어요.', 'There are no outputs you can download.'), 'none')
    const big = got.entries.find((e) => e.size > fileMb * MB)
    if (big) {
      throw fail(413, L(`「${big.name}」 파일의 크기가 ${SE.mbText(big.size)}로, 한 번에 내려받을 수 있는 한도(파일 하나에 ${fileMb} MB)를 넘었어요. 폴더별로 나눠 내려받거나 큰 파일은 따로 내려받아 주세요.`,
        `"${big.name}" is ${SE.mbText(big.size)}, more than can be downloaded at once (${fileMb} MB a file). Download folder by folder, or that file on its own.`), 'too-big')
    }
    const bytes = got.entries.reduce((n, e) => n + e.size, 0)
    if (bytes > allMb * MB) {
      throw fail(413, L(`산출물의 전체 크기가 ${SE.mbText(bytes)}로, 한 번에 내려받을 수 있는 한도(${allMb} MB)를 넘었어요. 폴더별로 나눠 내려받거나 큰 파일은 따로 내려받아 주세요.`,
        `The outputs come to ${SE.mbText(bytes)}, more than can be downloaded at once (${allMb} MB). Download folder by folder, or the large files on their own.`), 'too-big')
    }
    if (check) return { ok: true, count: got.entries.length, skipped: got.skipped, bytes }
    const plan = zipPlan(got.entries)
    const open = deps.open || openOf
    // (each file's stream is made now and reads only when the zip comes to it — opening it waits for that too)
    // (a file that fails once the zip is going ends the zip — its step, place, card, source and bytes go to the log: never its name)
    const lazy = (e, i) => Readable.from((async function* () {
      let got = 0
      try { for await (const c of await open(e.src, e.size)) { got += c.length; yield c } } catch (err) {
        console.warn(`[artifacts] zip send ${i + 1}/${plan.length} card ${e.id} ${e.src?.kind || '?'} ${got}/${e.size} B ${err?.code || err?.name || 'error'}`)
        throw err
      }
    })(), { objectMode: false })
    const stream = await SE.zipOut(plan.map((e, i) => ({ rel: e.rel, store: stored(e.rel), open: () => lazy(e, i) })), { onClose: () => going.delete(me) })
    handed = true
    return { stream, name: zipName(body.name), count: plan.length, skipped: got.skipped, bytes }
  } finally { if (!handed) going.delete(me) }
}

// One card's file (the file menu's 「내려받기」 — GET /api/artifacts/:id/raw): checked as opening it is, read where it is → {name, size, open()};
// 404 when it is not this person's to open or not there now
export async function artifactFile(user, id) {
  const FC = await import('./fileCards.js')
  const row = await FC.cardFor(user, id)
  if (!row) throw fail(404, L('파일을 찾지 못했어요.', "I couldn't find the file."))
  const src = await FC.cardSource(user, row).catch(() => null)
  const size = src ? await sizeOf(src).catch(() => null) : null
  if (size == null) throw fail(410, L('이 파일은 더 이상 읽을 수 없어요(지워졌거나 옮겨졌어요).', 'This file can no longer be read (it was deleted or moved).'))
  const name = zipSegment(row.content?.name) || zipSegment(segs(pathIn(row.content)).at(-1)) || 'download'
  return { name, size, open: () => openOf(src, size) }
}

// Files a person attaches in chat, passed on the way ProcessGPT's own chat does: kept in the `files`
// storage bucket (a URL for the card and the document editor), and when the message is sent
// handed to memento's /save-to-storage for that conversation (room_id), whose file_path goes in the
// chat request's `files` — deepagents reads them as the room's knowledge documents. The agent
// runs on other machines than this server (several pods), so nothing relies on a shared disk;
// where the workspace is on this machine (local, Docker bundle) the file is also put there.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../config.js'
import { admin } from './supa.js'
import { workspaceHostPath } from './missions.js'
import { PGPT_ROOT } from './paths.js'
import { L } from './lang.js'
import * as P from './privateStore.js'
import { isTiffBytes, tiffToPngs, pageName, reasonOf, AGENT_PAGES } from './tiff.js'
import { speechFormat } from './fileSniff.js'
import { isUpload, linkFor } from './bigUpload.js'
import { lastPart, uploadOf, uploadPath, plainName } from './fileNames.js'

// (a longer recording or video goes up in parts and stays private: lib/bigUpload.js — change video-attachment-upload)
export const PLAIN_MAX = 50 * 1024 * 1024
// memento's chat attachment policy (ingest.py save_to_storage, room_id set): other types are kept
// in storage and passed by address only
const INDEXED = new Set(['pdf', 'hwp', 'hwpx', 'doc', 'docx', 'pptx', 'txt', 'xlsx'])

// "../../x.pdf", "a/b.txt" → a plain file name; nothing outside the upload folder
function safeName(raw) {
  const n = path.basename(String(raw || 'file')).replace(/[\u0000-\u001f\\/:*?"<>|]/g, '_').trim()
  return n && n !== '.' && n !== '..' ? n.slice(0, 160) : 'file'
}

// The type an upload is kept with: the browser's, unless it said nothing of what the file is (none, or application/octet-stream) and the bytes
// are a recording or a video (lib/fileSniff.js speechFormat). A type the browser did give — image/heic, text/plain — is never replaced
// (review 2026-12-03: a HEIC photo became video/mp4).
// (application/ogg · application/mp4: what some browsers give an .ogg or an .m4a — a container, not what is in it)
const GENERIC = new Set(['', 'application/octet-stream', 'binary/octet-stream', 'application/ogg', 'application/mp4'])
export const attachmentType = (type, media) => (media && GENERIC.has(String(type || '').split(';')[0].trim().toLowerCase()) ? media.mime : type)

// pages: a TIFF's pages as pictures for the agent (the AI chat's attachments — POST /api/attachments; a file sent in the messenger is not
// given to an agent from here)
// id: the upload's own (lib/bigUpload.js — put together twice at once, it is still one file)
export async function saveAttachment(user, rawName, type, buf, { pages = false, id = null } = {}) {
  if (!buf?.length) throw Object.assign(new Error('empty'), { status: 400 })
  if (buf.length > PLAIN_MAX) throw Object.assign(new Error('too large'), { status: 413 })
  // a recording or a video the browser gave no type for (an .m4a without a known name, a phone's share with none): the type its bytes show —
  // what the agent's turn is told to transcribe with the server (speechHint)
  type = attachmentType(type, await speechFormat(buf))
  const name = safeName(rawName)
  const again = !!id
  id ||= crypto.randomUUID()
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : 'bin'
  // storage keys must be ASCII; the name the user sees travels with the card
  const key = `pgpt-pro/${user.id}/att/${id}.${ext.replace(/[^a-z0-9]/g, '') || 'bin'}`
  const { error } = await admin.storage.from('files').upload(key, buf, { contentType: type || 'application/octet-stream', upsert: again })
  if (error) throw error
  const out = { name, size: buf.length, type: type || '', key, url: `${config.supabaseUrl}/storage/v1/object/public/files/${key}` }
  const spot = await workspaceSpot(user, id, name)
  if (spot) {
    await fs.writeFile(spot.host, buf)
    out.path = spot.rel
  }
  if (pages && isTiffBytes(buf)) Object.assign(out, await tiffPages(user, id, name, buf, spot ? { host: path.dirname(spot.host), rel: path.posix.dirname(spot.rel) } : null))
  return out
}
// Where an upload goes in the agent's workspace when that is on this machine (its folder made) → {host, rel}, else null
export async function workspaceSpot(user, id, name) {
  const root = await workspaceHostPath('/workspace').catch(() => null)
  if (!root) return null
  // deepagents keeps one workspace per tenant (its /workspace is <root>/<tenant>): a tenant whose first run has not made it yet
  // would get the file in the shared root, where its sandbox never looks
  const shared = path.join(PGPT_ROOT, 'services', 'deepagents', 'workspace')
  if (await fs.stat(shared).then((x) => x.isDirectory(), () => false)) await fs.mkdir(path.join(shared, config.tenantId), { recursive: true }).catch(() => {})
  const rel = `/workspace/uploads/${user.id}/${id}/${name}`
  const host = path.join(root, rel.slice('/workspace'.length))
  await fs.mkdir(path.dirname(host), { recursive: true })
  return { host, rel }
}

// A TIFF (a fax — 2026-11-25 「tif 파일을 웹에서 못 열어보나?」): its pages as PNG pictures, so a model that reads pictures can read the fax
// (lib/tiff.js) — kept private (chat/<tenant>/<person>/<upload>/page-<n>.png in the private bucket, never the public `files` one), handed
// over by a signed address for PAGES_TTL_S, and beside the file in the agent's workspace when that is on this machine.
// → {pages: [{name, url, path?}], pageTotal} or {pagesError: code}; a failure never stops the upload itself.
export const PAGES_TTL_S = 60 * 60
async function tiffPages(user, upload, name, buf, dir) {
  try {
    const pics = await tiffToPngs(buf)
    const pages = []
    for (const [n, p] of pics.pages.entries()) {
      const k = P.chatPageKey({ tenant: config.tenantId, userId: user.id, upload, n: n + 1 })
      await P.put(k, p.png, 'image/png')
      const pg = { name: pageName(name, n + 1), url: await P.signedUrl(k, PAGES_TTL_S) }
      if (dir) {
        const file = safeName(pg.name)
        await fs.writeFile(path.join(dir.host, file), p.png)
        pg.path = `${dir.rel}/${file}`
      }
      pages.push(pg)
    }
    return { pages, pageTotal: pics.total }
  } catch (e) {
    if (!e?.code) console.warn('[attachments] tiff pages', e?.message)
    return { pagesError: e?.code || 'broken' }
  }
}
// The page pictures of an attachment the page sent back with its message, kept only when they are this upload's own: a path in the same
// workspace folder as the file (its path is checked to be the person's own — lib/agent.js), or a signed address of exactly this upload's
// private pages (the key says whose: pgpt-pro/<person>/att/<upload>.<ext> → chat/<tenant>/<person>/<upload>/page-…) → [path or address]
export function pageRefs(f) {
  const list = Array.isArray(f?.pages) ? f.pages.slice(0, AGENT_PAGES) : []
  if (!list.length) return []
  const dir = f.path ? `${path.posix.dirname(String(f.path))}/` : ''
  const m = /^pgpt-pro\/([0-9a-f-]{36})\/att\/([0-9a-f-]{36})\.[a-z0-9]+$/i.exec(String(f.key || ''))
  const prefix = m ? P.chatPagePrefix({ tenant: config.tenantId, userId: m[1], upload: m[2] }) : null
  return list.map((p) => {
    const at = String(p?.path || '')
    if (dir && at.startsWith(dir) && !at.slice(dir.length).includes('/') && !at.includes('..')) return at
    const o = P.isSignedUrl(p?.url) ? P.objectOfUrl(p.url) : null
    return prefix && o?.bucket === P.BUCKET && o.key.startsWith(prefix) && /^\d{1,3}\.png$/.test(o.key.slice(prefix.length)) ? String(p.url) : null
  }).filter(Boolean)
}
// the words for one attachment's pages (or why there are none)
function pagesHint(f) {
  if (f?.pagesError) {
    const [ko, en] = reasonOf({ code: f.pagesError })
    return L(` — 이 TIFF 는 ${ko} 쪽 그림으로 바꾸지 못했어요`, ` — this TIFF could not be turned into page pictures: ${en}`)
  }
  const refs = pageRefs(f)
  if (!refs.length) return ''
  const more = Number(f.pageTotal) > refs.length ? L(` (전체 ${f.pageTotal}쪽 가운데 앞 ${refs.length}쪽)`, ` (the first ${refs.length} of ${f.pageTotal} pages)`) : ''
  return L(` — 팩스·TIFF 라서 쪽마다 그림(PNG)으로도 두었어요. 그림을 열어 보고 읽으세요${more}: ${refs.map((r, n) => `${n + 1}쪽 ${r}`).join(', ')}`,
    ` — a fax/TIFF: each page is also a PNG picture; open the pictures to read it${more}: ${refs.map((r, n) => `page ${n + 1} ${r}`).join(', ')}`)
}

// At send time, once the conversation (= deepagents room) is known: memento stores and indexes
// each file for that room. A file it does not take still goes by its address.
export async function indexForRoom(files, roomId) {
  return Promise.all((files || []).map(async (f) => {
    const ext = f.name.includes('.') ? f.name.split('.').pop().toLowerCase() : ''
    if (f.fileId || !f.key || !roomId || !INDEXED.has(ext)) return f
    try {
      const { data, error } = await admin.storage.from('files').download(f.key)
      if (error) throw error
      const form = new FormData()
      form.set('file', new Blob([await data.arrayBuffer()], { type: f.type || 'application/octet-stream' }), f.name)
      form.set('tenant_id', config.tenantId)
      form.set('options', JSON.stringify({ room_id: roomId }))
      const r = await fetch(`${config.mementoUrl}/save-to-storage`, { method: 'POST', body: form, signal: AbortSignal.timeout(180_000) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.file_path) throw new Error(j.detail || `memento ${r.status}`)
      // (keyUrl: the person's own address of it — memento keeps a copy under a key of its own; the agent is given this one with its name)
      return { ...f, fileId: j.file_path, keyUrl: f.url, url: j.file_url || f.url }
    } catch (e) {
      console.warn('[attachments] memento', f.name, e.message)
      return f
    }
  }))
}

// process-gpt's chat contract for uploads (the shape its frontend sends)
export const chatFiles = (files) => files.map((f) => ({
  fileName: f.name, fileUrl: f.url, fileType: f.type, fileSize: f.size,
  ...(f.fileId ? { fileId: f.fileId, file_id: f.fileId, filePath: f.fileId } : f.path ? { filePath: f.path } : {}),
}))

// What the agent is told about the attachments: where each can be read.
// By address (the agent's workspace is not on this server — production): the address ends with the storage key (…/att/<uuid>.pdf), not the
// file's name, and an agent that saved it by that part made its edit under the key's name (2026-12-08: 「1896fd42-….pdf」 came back for a
// person's 공문). So each address goes with the name to save it under — the person's upload folder in the workspace, the place
// saveAttachment uses where the workspace is shared (lib/fileNames.js uploadPath) — and the agent is told that what it changes or makes a
// new version of keeps that name. (A knowledge document — memento indexed it for the conversation — also gets the person's own address, for
// when the file itself is needed.)
export function attachmentHint(files) {
  if (!files?.length) return ''
  const named = []
  const at = (f) => {
    const url = f.keyUrl || f.url
    if (!url || lastPart(url) === f.name) return url ? ` — ${url}` : ''
    named.push(f)
    const up = uploadOf(url)
    const to = up ? uploadPath(up.person, up.upload, f.name) : null
    return to ? L(` — 주소 ${url} → 받을 자리 "${to}"`, ` — address ${url} → save it as "${to}"`) : L(` — 주소 ${url} → 받을 때 이름 "${plainName(f.name) || f.name}"`, ` — address ${url} → save it under the name "${plainName(f.name) || f.name}"`)
  }
  const list = files.map((f) => (f.path ? `${f.path} (${f.name})`
    : f.fileId ? L(`${f.name} — 이 대화의 색인된 문서(문서 검색·읽기 도구)`, `${f.name} — an indexed document of this conversation (document search/read tools)`) + (f.keyUrl ? at(f).replace(/^ — /, ' · ') : '')
      : `${f.name}${at(f)}`) + pagesHint(f)).join(', ') + (named.length ? L(
    `\n첨부 파일 이름: 주소 끝의 이름(<uuid>.<확장자>)은 저장소 키라서 파일 이름이 아니에요. 주소의 파일을 작업 공간에 받을 때는 위 「받을 자리」에 원래 이름 그대로 받으세요(주소 끝 이름으로 받지 마세요). 첨부를 고치거나 그 파일로 새 판을 만들면 결과 파일도 원래 이름 그대로(형식을 바꾸면 확장자만 바꿔서) 이 대화 산출물 폴더에 저장하세요.`,
    `\nAttachment names: the last part of each address (<uuid>.<ext>) is a storage key, not the file's name. When you download an address into the workspace, save it where it says above, under its own name (never under the address's last part). When you change an attachment or make a new version of it, save the result under the same original name too (only the extension changes if you change its format), in this conversation's output folder.`) : '')
  return L(`\n\n(첨부 파일: ${list})`, `\n\n(Attached files: ${list})`)
}

// The pictures attached to the message, for the model to look at (2026-12-07 recording: a rate table attached as image.png reached the agent
// as 「image.png — <address>」 only, and it opened a browser to see it). deepagents' chat takes an [InputData] block with `images` at the end
// of the message and gives each to the model as a picture (core/chat/input_images.py: downloaded on its side, a note tells the model how many).
// Only where the agent has no copy of its own to open (no workspace path — the agent runs on other machines) and a model takes the format.
const MODEL_IMAGE = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'])
export const IMAGES_MAX = 6
export function inputImages(files) {
  const urls = (files || []).filter((f) => f && !f.path && MODEL_IMAGE.has(String(f.type || '').split(';')[0].trim().toLowerCase()) && /^https?:\/\//i.test(String(f.url || '')))
    .slice(0, IMAGES_MAX).map((f) => String(f.url))
  // (last in the message: the block runs to the next line that starts with 「[」 or to the end)
  return urls.length ? `\n\n[InputData]\n${JSON.stringify({ images: urls })}` : ''
}

// A recording or a video among the attachments (by its type — the browser's, or the one its bytes showed at upload, saveAttachment): the
// agent is pointed at the server's transcription (transcribe_audio of the models' tool server pgpt-models, mcp/models.js) with the value to give it. 2026-12-03 production
// (M-1203-05): a phone call attached for a transcript — the agent had no such tool, downloaded a speech model into its sandbox, the process
// died and it ran again; twenty minutes on, the plan's first step 「녹음 파일 열기」 was still running.
export const speechFiles = (files) => (files || []).filter((f) => /^(audio|video)\//i.test(String(f?.type || '')))
// state: whether this company's agent gets the models' tool server (lib/agentTools.js toolState — Lite can be out before the common MCP list
// has its line, and a company can switch it off): 'wired' — the tool and the value to give it; 'not_wired' — no transcription here yet, never
// a tool it does not have, never a model of its own, and what the person can do instead; 'unknown' (the check did not answer) — the value
// for the tool if it has it, else the same as not wired
// (read: a video the server read for this turn already — its words and screens stand in the message: lib/videoRead.js)
export function speechHint(files, { state = 'wired' } = {}) {
  const list = speechFiles(files).filter((f) => !f.read)
  if (!list.length) return ''
  if (state === 'unknown') {
    const each = list.map((f) => `「${f.name}」 file: "${f.url || f.path}"`).join(', ')
    return L(`\n\n(녹음 · 영상 첨부 — ${each}. 말을 글로 옮겨야 하면, transcribe_audio 도구가 있을 때 이 file 값을 그대로 주세요. 그 도구가 없으면 지금은 받아쓸 수 없다고 사람에게 바로 알리고, 입력창의 마이크로 말해 받아쓰기나 관리자에게 받아쓰기 도구(pgpt-models) 연결 요청을 안내하세요. 샌드박스에 음성 인식 모델(whisper 등)을 설치하거나 내려받지 마세요.)`,
      `\n\n(Recording / video attached — ${each}. To turn its speech into text, give this file value to the transcribe_audio tool if you have it. If you do not, tell the person right away that it cannot be transcribed here for now, and offer the composer's microphone (dictation) or asking an administrator to connect the transcription tool (pgpt-models). Do not install or download a speech model (whisper etc.) in the sandbox.)`)
  }
  if (state === 'not_wired') {
    const names = list.map((f) => `「${f.name}」`).join(', ')
    return L(`\n\n(녹음 · 영상 첨부 — ${names}. 이 작업 공간에는 아직 받아쓰기(음성 → 글) 도구가 연결되어 있지 않아요. 샌드박스에 음성 인식 모델(whisper 등)을 설치하거나 내려받지 마세요. 말을 글로 옮겨 달라는 요청이면 지금은 받아쓸 수 없다고 사람에게 바로 알리고, 할 수 있는 길을 함께 알려 주세요: 입력창의 마이크로 내용을 말해 받아쓰기, 또는 관리자에게 받아쓰기 도구(pgpt-models) 연결 요청.)`,
      `\n\n(Recording / video attached — ${names}. Speech-to-text is not connected for this workspace yet. Do not install or download a speech model (whisper etc.) in the sandbox. If the person wants the speech as text, tell them right away that it cannot be transcribed here for now, and offer what they can do: say the content with the composer's microphone (dictation), or ask an administrator to connect the transcription tool (pgpt-models).)`)
  }
  const each = list.map((f) => `「${f.name}」 file: "${f.url || f.path}"`).join(', ')
  const seen = list.some((f) => /^video\//i.test(String(f.type)))
    ? [' 영상에서 무엇을 말하고 보여 주는지(「여기」 · 「이 화면」이 무엇인지) 알아야 하면 read_video 도구에 같은 file 값을 주세요 — 말한 시각과 그때의 화면을 함께 읽어 알려 줍니다.', ' To know what a video says and shows (what "here" or "this screen" is), give the same file value to the read_video tool: it reads the words with their times and the screens they were said over.'] : ['', '']
  return L(`\n\n(녹음 · 영상 첨부 — ${each}. 말을 글로 옮겨야 하면 transcribe_audio 도구에 이 file 값을 그대로 주세요. 서버의 받아쓰기가 사람의 주 언어로 옮깁니다.${seen[0]} 샌드박스에 음성 인식 모델(whisper 등)을 설치하거나 내려받지 마세요.)`,
    `\n\n(Recording / video attached — ${each}. To turn its speech into text, give this file value to the transcribe_audio tool as it is; the server's transcription writes it in the person's main language.${seen[1]} Do not install or download a speech model (whisper etc.) in the sandbox.)`)
}

// The files a page sends with a chat message are only ever this person's own uploads (POST /api/attachments: the files bucket's
// pgpt-pro/<their id>/att/<upload>.<ext>). A card made from any other address would name someone else's object — and a mail's
// attachments are read from the cards of the chat (lib/mailOut.js) — so other entries are dropped here, before the turn sees them.
export function pageFiles(userId, files) {
  const mine = (u) => {
    try {
      const m = /^\/storage\/v1\/object\/(?:public\/|authenticated\/)?files\/(.+)$/.exec(new URL(String(u)).pathname)
      const key = m ? decodeURIComponent(m[1]) : ''
      return new RegExp(`^pgpt-pro/${userId}/att/[0-9a-f-]{36}\\.[a-z0-9]+$`).test(key)
    } catch { return false }
  }
  const all = Array.isArray(files) ? files : []
  // (a long video kept in its parts — lib/bigUpload.js: only the upload's id is taken from the page, looked up under this person; the address
  // is signed again here, so one that waited in the page is good)
  const kept = all.map((f) => {
    if (!f || typeof f !== 'object') return null
    if (f.video == null) return mine(f.url) ? f : null
    if (!isUpload(f.video) || !/^(video|audio)\//i.test(String(f.type || ''))) return null
    return { name: String(f.name || 'video').slice(0, 160), size: Number(f.size) || 0, type: String(f.type), video: String(f.video).toLowerCase(), url: linkFor(userId, f.video), ...(f.path ? { path: f.path } : {}) }
  }).filter(Boolean)
  if (kept.length !== all.length) console.warn(`[attachments] ${all.length - kept.length} file(s) from the page were not this person's uploads — left out user=${String(userId).slice(0, 8)}`)
  return kept
}

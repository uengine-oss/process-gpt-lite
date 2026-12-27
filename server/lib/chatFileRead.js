// 이 대화방의 파일 읽기 — chat_file_read (mcp/folders.js). 2026-12-07 운영 기록: 휴대폰에서 PDF(공문)와 image.png(단가표)를 올리고
// 단가를 맞춰 달라고 했는데, 그 턴은 모델 쪽 오류로 끝났다. 다시 보낸 요청은 다른 대화(새 주제)로 갔고, 에이전트는 「[이 방의 최근 결과물]」에서
// 두 카드를 보고도 「지정된 업로드 경로에서 파일 내용이 열리지 않습니다」라고 답했다.
// Why: on the agent's own pods (production) a chat upload is never put in the agent's workspace — saveAttachment writes
// /workspace/uploads/<person>/… only when that workspace is on this server's disk (local · Docker). The turn that carried the files got
// them by address in its message (lib/attachments.js attachmentHint); any later turn in another conversation had only the room's note
// (names and card ids, no address — lib/roomOutputs.js) and the file-location hint pointing at /workspace/uploads, where nothing was.
// This reads a file of this conversation's room for the agent, on the server, by identity only (browserFiles.js namedFiles: the name or
// card id the note gives, a path) — the person's own uploads, what the agent made, a browser task's download, a teammate's share, a file
// of the room's folder. Its bytes are read where they are kept (browser.js localCopy: the storage key, the private bucket, the folder as
// the person) — never by fetching a public address, never through a browser task. What comes back is text:
//   documents (PDF · Office · 한글 · old Office · .txt · .md · .csv — google.js fileKind's readable kinds)
//                                                   the extracted text, kind document (folders/indexer.js extract — as drive_read · folder_read)
//   a PDF of pictures (a scan, slides — no text)   its pages drawn and read by the company's model, page by page, on a work pod
//                                                   (lib/pdfPageJobs.js — 2026-12-12; `pages` picks them, 20 a call; pending: ask again)
//   pictures (png · jpeg · gif · webp)              what the picture shows, written out by the company's model (llm.js chat — it reads
//                                                   images, as review.js does): text-only, so it works whatever model the agent runs on
//   recordings · videos                             not read here: the value to give transcribe_audio (its storage address, read there by key)
//   other text (no NUL byte in its first 8,000)     as it is, kind text
// At most READ_LIMITS: a file over `bytes` is not read; a picture over `imageBytes` is not sent to the model. The conversation must be this
// person's (chatFolders.js caller — X-Conversation-Id, else their one live answer); a routine's run may read its own room's files too.
import fs from 'node:fs'
import { L } from './lang.js'
import { callerOf, ownRoomPath } from './chatFolders.js'
import { picturePdf } from './pdfPages.js'

export const READ_LIMITS = { bytes: 50 * 1024 * 1024, imageBytes: 5 * 1024 * 1024, chars: 20000, pdfChars: 40000 }
const cut = (s, n = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const fail = (message, code) => Object.assign(new Error(message), { status: 400, code })

// a picture the model can take, by its first bytes (never its name — a phone's share may call anything image.png): → its type, or ''
export function imageType(buf) {
  const b = buf || Buffer.alloc(0)
  if (b.length >= 8 && b[0] === 0x89 && b.subarray(1, 4).toString('latin1') === 'PNG') return 'image/png'
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length >= 6 && b.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif'
  if (b.length >= 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  return ''
}

// What the model is asked about a picture. why: what the agent is looking for (its own words — data for the model, nothing more)
export const LOOK = (why) => L(`이 그림에 보이는 것을 글로 옮겨라. 글자와 숫자는 보이는 그대로 빠짐없이 적고, 표는 마크다운 표로 옮겨라. 마지막 줄에 어떤 그림인지 한 줄로 적어라. 보이지 않는 것은 지어내지 마라.${why ? `\n\n(이 그림을 읽는 까닭: ${cut(why, 300)})` : ''}`,
  `Write out what this picture shows. Copy every word and number exactly as it appears, and tables as Markdown tables. On the last line, say in one line what kind of picture it is. Do not invent anything that is not visible.${why ? `\n\n(Why it is being read: ${cut(why, 300)})` : ''}`)

const speechNote = (video) => L('녹음 · 영상 파일이에요. 말을 글로 옮기려면 transcribe_audio 도구의 file 에 이 file 값을 그대로 주세요.', 'A recording or a video. To turn its speech into text, give this file value to the transcribe_audio tool as it is.')
  + (video ? L(' 영상에서 무엇을 보며 말하는지까지 알아야 하면 read_video 도구에 같은 값을 주세요.', ' To know what is on the screen as it is said, give the same value to the read_video tool.') : '')
const real = {
  about: async (owner, id) => (await import('./bigUpload.js')).about(owner, id),
  // every file of the room (browserFiles.js fileCandidates — all: by where its bytes are, no cap), and the lookup by identity over it
  list: async (user, threadId) => (await import('./browserFiles.js')).fileCandidates(user, threadId, { all: true }),
  files: async (user, threadId, names, o) => (await import('./browserFiles.js')).namedFiles(user, threadId, names, o),
  task: async (c) => (await import('./browserFiles.js')).asTaskFile(c),
  copy: async (f, userId) => (await import('./browser.js')).localCopy(f, userId),
  extract: async (name, buf) => (await import('./folders/indexer.js')).extract(name, buf),
  kind: async (name, buf) => (await import('./google.js')).fileKind(name, '', buf),
  answer: async (base, got, ext) => (await import('./google.js')).textAnswer(base, got, ext),
  speech: async (buf) => (await import('./fileSniff.js')).speechFormat(buf),
  // a PDF whose pages are pictures: a job — a work pod draws its pages and the company's model writes them out (lib/pdfPageJobs.js — 2026-12-12,
  // change agent-ocr-transcribe)
  pdfPages: async (buf, o) => (await import('./pdfPageJobs.js')).readPdfPagesQueued(buf, o),
  look: async (buf, type, why) => {
    const { chat } = await import('./llm.js')
    const msg = await chat({ messages: [{ role: 'user', content: [{ type: 'text', text: LOOK(why) }, { type: 'image_url', image_url: { url: `data:${type};base64,${buf.toString('base64')}` } }] }],
      maxTokens: 4000, effort: 'low', temperature: 0, timeoutMs: 120_000 })
    return String(msg?.content || '')
  },
}

// the bytes of a found file → what the agent gets (base: name, from, card)
async function readBytes(base, c, buf, d, why, pages = '', who = '-') {
  const type = imageType(buf)
  if (type) {
    if (buf.length > READ_LIMITS.imageBytes) return { ...base, kind: 'image', size: buf.length, text: '', too_big: true,
      note: L(`그림이 너무 커서(${Math.round(buf.length / 1024 / 1024)}MB) 읽지 않았어요(최대 ${READ_LIMITS.imageBytes / 1024 / 1024}MB). 사람에게 작게 줄인 그림을 올려 달라고 하세요.`,
        `The picture is too large to read (${Math.round(buf.length / 1024 / 1024)} MB; the limit is ${READ_LIMITS.imageBytes / 1024 / 1024} MB). Ask the person for a smaller copy.`) }
    try {
      const seen = await d.look(buf, type, why)
      const t = String(seen || '').trim()
      if (t) return { ...base, kind: 'image', text: t.slice(0, READ_LIMITS.chars), read_by: 'model', ...(t.length > READ_LIMITS.chars ? { truncated: true } : {}) }
    } catch (e) { console.warn('[chat-file] look', cut(e.message, 120)) }
    return { ...base, kind: 'image', text: '', unreadable: true,
      note: L('그림을 읽는 모델이 지금 답하지 않았어요. 잠시 뒤 다시 부르거나, 사람에게 그림의 내용을 물어보세요.', "The model that reads pictures didn't answer just now. Call again in a moment, or ask the person what the picture says.") }
  }
  const heard = await d.speech(buf).catch(() => null)
  if (heard) {
    const file = c.src?.url || c.src?.path || ''
    return { ...base, kind: 'speech', text: '', ...(file ? { file } : {}),
      note: speechNote(heard.kind === 'video') }
  }
  const ext = await d.kind(c.name, buf)
  if (ext) {
    const got = await d.extract(`file.${ext}`, buf).catch(() => ({ text: '', failed: 'parse' }))
    // a PDF with (almost) no text — a scan, slides: its pages read as pictures, page by page (pages: which, at most 20 a call)
    // (no page read — the model did not answer, or the pages could not be drawn: the old answer, no text, and where the agent can look itself)
    let unread = ''
    if (ext === 'pdf' && !got.failed && !got.encrypted && picturePdf(got.text, got.pages)) {
      try {
        const r = await d.pdfPages(buf, { total: got.pages || 1, pages, why, who })
        if (r.read_pages?.length) return { ...base, kind: 'document', pages: got.pages || 1, ...r, text: String(r.text || '').slice(0, READ_LIMITS.pdfChars) }
        // (still in line or under way on a work pod: say so — the same call a little later gets the kept result)
        if (r.pending) return { ...base, kind: 'document', pages: got.pages || 1, text: '', pending: true, job: r.job, note: r.note }
        unread = r.note || ''
      } catch (e) {
        if (e.expose) throw e
        console.warn('[chat-file] pdf pages', cut(e.message, 120))
        // (no jobs table yet, or no page reader: the agent still learns where it can look itself)
        unread = (await import('./pdfPageJobs.js')).unreadNote('unavailable')
      }
    }
    const answer = await d.answer({ ...base, kind: 'document' }, got, ext)
    return unread && answer.no_text ? { ...answer, note: `${answer.note} ${unread}` } : answer
  }
  if (!buf.subarray(0, 8000).includes(0)) {
    const s = buf.toString('utf8')
    return { ...base, kind: 'text', text: s.slice(0, READ_LIMITS.chars), ...(s.length > READ_LIMITS.chars ? { truncated: true, chars: s.length } : {}) }
  }
  return { ...base, text: '', no_text: true, note: L('이 형식의 파일에서는 글을 읽지 못해요.', "Text can't be read from this kind of file.") }
}

// chat_file_read → { name, from, card?, kind, text, … } or { found: false, … } (not there · several of that name)
export async function readChatFile(user, args = {}, ctx = {}, deps = {}) {
  const d = { ...real, ...deps }
  const name = String(args.name ?? '').trim()
  if (!name) throw fail(L('읽을 파일의 이름(name)을 주세요 — 「[이 방의 최근 결과물]」의 이름이나 card 를 그대로.', 'Give the name of the file to read — its name or card as 「[이 방의 최근 결과물]」 gives it.'), 'chat_file_bad_call')
  const at = await callerOf(user, ctx, d, { read: true })
  const list = await d.list({ id: user.id }, at.threadId)
  const named = await d.files({ id: user.id }, at.threadId, [name], { turn: at.turn, list })
  // several of that name (a phone calls every pasted picture image.png): each with its card, to call again with the one meant
  if (named.ambiguous?.length) {
    const BF = await import('./browserFiles.js')
    const base = name.split('/').pop()
    const same = list.filter((c) => BF.sameName(c.name, name) || BF.sameName(c.name, base) || BF.sameName(c.src?.path, name)).slice(0, 5)
    const options = same.length ? same.map((c) => ({ name: c.name, from: c.from, ...(c.size ? { size: c.size } : {}), ...(c.src?.card ? { card: String(c.src.card) } : {}), ...(c.src?.path ? { path: c.src.path } : {}) }))
      : named.ambiguous[0].options
    return { name, found: false, ambiguous: true, options,
      note: L('그 이름의 파일이 여럿이에요(새것부터). card 나 경로로 하나를 골라 다시 부르세요 — 어느 것인지 모르겠으면 사람에게 물으세요.', 'Several files have that name (newest first). Call again with one card or path — if you cannot tell which, ask the person.') }
  }
  const c = named.found?.[0]
  if (!c) return { name, found: false,
    note: L('이 대화방에서 그 이름의 파일을 찾지 못했어요. 「[이 방의 최근 결과물]」의 이름이나 card 를 그대로 주세요. 그래도 없으면 사람에게 그 파일을 다시 올려 달라고 하세요.',
      "No file of that name in this conversation's room. Give the name or card exactly as 「[이 방의 최근 결과물]」 shows it. If it still isn't there, ask the person to attach it again.") }
  if (!ownRoomPath(c, at.room)) return { name, found: false, note: L('이 대화의 파일이 아니에요.', 'Not a file of this conversation.') }
  const base = { name: c.name, from: c.from, ...(c.src?.card ? { card: String(c.src.card) } : {}) }
  // a long recording kept in its parts (lib/bigUpload.js — change video-attachment-upload): not read whole here; the tools that read it take its
  // address, which only the one who sent it can use
  const long = c.src?.video
  if (long?.upload && long.owner) {
    const B = await import('./bigUpload.js')
    const about = await d.about(long.owner, long.upload).catch(() => null)
    if (!about) return { ...base, text: '', unreadable: true, note: L('이 파일의 저장된 사본을 읽지 못했어요. 사람에게 그 파일을 다시 올려 달라고 하세요.', "This file's stored copy couldn't be read. Ask the person to attach it again.") }
    if (String(long.owner).toLowerCase() !== String(user.id).toLowerCase()) return { ...base, kind: 'speech', size: about.size, text: '',
      note: L('다른 구성원이 올린 긴 영상이라 도구로 읽을 수 없어요. 올린 사람이 이 대화에서 부탁하거나, 필요한 부분을 글로 알려 달라고 하세요.', 'A long video another member sent: the tools cannot read it. Ask the one who sent it to ask here, or to write down what matters.') }
    return { ...base, kind: 'speech', size: about.size, text: '', file: B.linkFor(long.owner, long.upload), note: speechNote(/^video\//i.test(about.type)) }
  }
  let copy = null
  try {
    try { copy = await d.copy({ ...await d.task(c), ...(c.from === 'artifact' ? { origin: 'agent' } : {}) }, user.id) } catch (e) {
      console.warn('[chat-file] copy', cut(e.message, 120))
      // (the room's storage did not answer: a passing fault, not a file that is gone — read it again in a moment, never ask for it again)
      if (e?.status === 503) return { ...base, text: '', unreadable: true, retry: true, note: L('대화방 저장소가 잠시 답하지 않았어요 — 파일이 없어진 것은 아니에요. 잠시 뒤 같은 파일을 다시 읽으세요(사람에게 다시 올려 달라고 하지 마세요).',
        "The conversation's storage did not answer just now — the file is not gone. Read the same file again in a moment (do not ask the person to attach it again).") }
      return { ...base, text: '', unreadable: true, note: L('이 파일의 저장된 사본을 읽지 못했어요. 사람에게 그 파일을 다시 올려 달라고 하세요.', "This file's stored copy couldn't be read. Ask the person to attach it again.") }
    }
    const st = await fs.promises.stat(copy.file)
    if (st.size > READ_LIMITS.bytes) return { ...base, size: st.size, text: '', too_big: true, note: L(`파일이 너무 커서 읽지 않았어요(최대 ${READ_LIMITS.bytes / 1024 / 1024}MB).`, `The file is too large to read (the limit is ${READ_LIMITS.bytes / 1024 / 1024} MB).`) }
    const out = await readBytes(base, c, await fs.promises.readFile(copy.file), d, args.why, args.pages, String(user.id))
    console.log(`[chat-file] read user=${String(user.id).slice(0, 8)} from=${c.from} kind=${out.kind || '-'} chars=${String(out.text || '').length}`)
    return out
  } finally { await copy?.done?.() }
}

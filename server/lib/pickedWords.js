// 고른 글 — 여러 개 고르기에서 파일과 함께 고른 메시지(AI 답 · 사람이 쓴 글)를 한 맥락으로 넘긴다(2026-12-12 대시보드 · PO: 「멀티셀렉트에는
// 파일이외에 생성된 글, 내가 쓴글 모두가 대상이 된다. 그걸 통으로 컨텍스트로 넘겨서 프로젝트를 만들거나 전달할 수 있는 것이다」 — change
// openspec/changes/multi-select-messages, spec file-multi-select · chat-to-project).
//   wordsFor     the messages in words of these ids the person may read — a room of theirs, or a project room they are a member of (the rule of
//                reading that room; lib/projectMembers.js projectFor) — the others are neither counted nor named
//   contextDoc   the picked things in the chat's order as one Markdown document: each message's words as written (cleaned only of workspace
//                paths and signed or storage addresses, as an answer shared out is — lib/hidePaths.js) under who wrote it (AI · the person's
//                name), each file named where it was (its copy goes beside the document)
//   intoProject  that document into a project's room as a file card (bundle: the messages it carries) — the project's first context (a new
//                project) or what was sent (another project); the room's agent reads it with the room's files (lib/roomOutputs.js)
//   shareText    the same words as one message to a teammate (lib/team/messenger.js kind 'answer' — its title and words, cut at its limit)
// No meaning is read here: what a message is (an answer, a person's words) is its row's shape, never its words.
import { q } from './supa.js'
import { L } from './lang.js'
import { cleanShared } from './hidePaths.js'
import { privateOwnerOf } from './privateStore.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const clip = (s, n) => { const t = clean(s); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// ---------- pure ----------
// a message in words that can be picked — the page's rule (src/fileSelectRules.js isWords): an AI answer (text, a document answer) or a person's
// words, with words in it, not a stopped answer nor a note — nor Lite's own line in the person's place (a browser task handed back to the
// agent, 「Lite 가 보냄」 — lib/agentBrowser.js handback: nobody wrote it; change tablet-longpress-menus)
export function isWordsRow(r) {
  const c = r?.content || {}
  if (!String(c.text || '').trim() || c.stopped || c.note || c.handback) return false
  return (r.role === 'agent' && (r.kind === 'text' || r.kind === 'doc')) || (r.role === 'user' && r.kind === 'text')
}
// who wrote it: 「AI」 for an answer; a person's words under their name — the line's writer in a shared project (content.by), else the room's
// owner (a line written before anyone joined is the owner's — lib/agent.js senderOf)
export function authorOf(r, { ownerName = '' } = {}) {
  if (r.role === 'agent') return 'AI'
  return clip(r.content?.by?.name, 40) || clip(ownerName, 40) || L('사람', 'Person')
}
// a message's first line, without Markdown's marks (a list's line, the menus)
export function firstLine(r, n = 60) {
  // (a link reads as its label — Markdown's form, not a reading of the words)
  const line = String(r?.content?.text || '').split('\n').map((l) => l.replace(/^#{1,6}\s*/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`>|]/g, '').trim()).find(Boolean) || ''
  return clip(line, n)
}
// the words as they may go into another room (a workspace path as its file's name, a signed or storage address as its name — as an answer
// shared to a room, lib/answerShare.js answerText)
export const wordsOf = (r) => cleanShared(String(r?.content?.text || '')).trim()

// The picked things as one Markdown document, in the order given (the chat's): items [{words: row, author}] · [{file: {name}}]. A message's
// words go as written under a line of who wrote it; a file is one line naming it (its copy is beside the document). → {title, text, words, files}
export function contextDoc(items = [], { title = '', from = '', share = false } = {}) {
  const w = items.filter((x) => x.words).length
  const f = items.length - w
  const what = [w ? L(`글 ${w}개`, `${w} message${w === 1 ? '' : 's'}`) : '', f ? L(`파일 ${f}개`, `${f} file${f === 1 ? '' : 's'}`) : ''].filter(Boolean).join(' · ')
  const t = clip(title, 60)
  const head = t ? L(`고른 맥락 · ${t}`, `Picked context · ${t}`) : L('고른 맥락', 'Picked context')
  // (where the files are: a project's room has their copies beside the document; a teammate gets them as a share after this message)
  const files = share ? L('파일은 이 메시지 다음에 따로 보내요.', 'The files come as a share after this message.') : L('파일은 이 프로젝트에 사본으로 있어요.', 'The files are copies here.')
  const parts = [`# ${head}`, L(`${from ? `${from}에서 ` : ''}고른 ${what} — 대화에 나온 차례대로예요. 글은 쓴 그대로예요. ${f ? files : ''}`.trim(),
    `${what} picked${from ? ` from ${from}` : ''} — in the order they came in the conversation. The messages as written. ${f ? files : ''}`.trim())]
  for (const x of items) {
    parts.push('---')
    if (x.words) parts.push(`**${x.author || authorOf(x.words)}**\n\n${wordsOf(x.words)}`)
    else parts.push(`📎 **${L('파일', 'File')}** · ${clip(x.file?.name, 200)}`)
  }
  return { title: head, text: `${parts.join('\n\n')}\n`, words: w, files: f }
}
// the document's file name (its title, a few words): 「고른 맥락 · 가나정밀 미팅 자료.md」
export function docName(title = '') {
  const t = clip(String(title || '').replace(/[\\/:*?"<>|#\u0000-\u001f]/g, ' '), 40)
  return `${t ? L(`고른 맥락 · ${t}`, `Picked context · ${t}`) : L('고른 맥락', 'Picked context')}.md`
}

// ---------- reading ----------
// the messages in words of these ids the person may read, as their rows (room_owner and owner_name beside): a room of theirs, or a project
// room they are a member of; a private one only by its person (lib/privateStore.js). → Map(id → row)
export async function wordsFor(user, ids = []) {
  const out = new Map()
  const want = [...new Set((ids || []).map((x) => String(x || '').toLowerCase()).filter((x) => UUID.test(x)))]
  if (!user?.id || !want.length) return out
  const rows = await q(`select m.*, t.user_id::text as room_owner, coalesce(p.name, '') as owner_name from pro_messages m join pro_threads t on t.id = m.thread_id
    left join pro_profile p on p.user_id = t.user_id where m.id = any($1::uuid[]) and m.kind in ('text','doc')`, [want])
  const rooms = new Map()
  const inRoom = (threadId) => {
    if (!rooms.has(threadId)) rooms.set(threadId, import('./projectMembers.js').then((PM) => PM.projectFor(user.id, threadId)).then((x) => !!x, () => false))
    return rooms.get(threadId)
  }
  for (const r of rows) {
    if (!isWordsRow(r)) continue
    const who = r.content?.private ? privateOwnerOf(r.content) : null
    if (who && who !== String(user.id).toLowerCase()) continue
    const ok = String(r.room_owner) === String(user.id) || (await inRoom(String(r.thread_id)))
    if (ok) out.set(String(r.id).toLowerCase(), r)
  }
  return out
}
// the messages already brought into this project (a document of picked words there — content.bundle.items)
export async function wordsBrought(projectId) {
  const rows = await q(`select content->'bundle'->'items' as items from pro_messages where thread_id=$1 and kind='file' and content ? 'bundle'`, [projectId])
  return new Set(rows.flatMap((r) => (Array.isArray(r.items) ? r.items : []).map((x) => String(x?.messageId || '').toLowerCase())).filter(Boolean))
}

// ---------- writing ----------
// The document of the picked things into a project's room, as a file card (its words in storage as the answer's 「첫 문서」 is — lib/office.js
// publishBuffer). items: in the chat's order — {words: row} (each read already: wordsFor) · {file: {name}}; step: called right before the card
// goes in (a 「만들기」 keeps its claim — lib/chatProject.js); deps.publish (tests). → the file card (null: no words)
export async function intoProject(user, projectId, items, { title = '', from = '', conversationId = null, step = null, deps = {} } = {}) {
  const words = items.filter((x) => x.words)
  if (!words.length) return null
  const doc = contextDoc(items.map((x) => (x.words ? { words: x.words, author: authorOf(x.words, { ownerName: x.words.owner_name }) } : x)), { title, from })
  const name = docName(title)
  const publish = deps.publish || (await import('./office.js')).publishBuffer
  const pub = await publish(user.id, name, Buffer.from(doc.text, 'utf8'))
  if (step) await step()
  const first = words[0].words
  const { addMessage } = await import('./store.js')
  return addMessage(user.id, projectId, 'agent', 'file', {
    name: pub.name || name, url: pub.url, type: 'text/markdown',
    bundle: { words: doc.words, files: doc.files, items: words.map(({ words: r }) => ({ messageId: String(r.id), threadId: String(r.thread_id), role: r.role })),
      from: { threadId: String(first.thread_id), ...(conversationId ? { conversationId: String(conversationId) } : {}) } },
  })
}
// the same words as one message to a teammate (kind 'answer' of the messenger: {title, text, kind 'doc'} — its first line the title; cut at the
// messenger's limit, marked so). items as intoProject's.
export const SHARE_LIMIT = 12000
export function shareText(items, { title = '', from = '' } = {}) {
  const doc = contextDoc(items.map((x) => (x.words ? { words: x.words, author: authorOf(x.words, { ownerName: x.words.owner_name }) } : x)), { title, from, share: true })
  const over = doc.text.length > SHARE_LIMIT
  // (bundle: the messenger says 「고른 글」 for it, not 「AI 답」 — people's words are in it too)
  return { title: doc.title, text: over ? `${doc.text.slice(0, SHARE_LIMIT - 12)}\n\n…${L('(이어짐)', '(continues)')}` : doc.text, kind: 'doc', bundle: true, ...(over ? { truncated: true } : {}), words: doc.words, files: doc.files }
}
// the title of the picked context: the first message's first line (the person's own words when there are — what they asked about)
export function titleOf(rows = []) {
  const mine = rows.find((r) => r.role === 'user') || rows[0]
  return mine ? firstLine(mine, 40) : ''
}
// what was picked, in a few words: 「글 2개 · 파일 1개」
export const whatText = (w = 0, f = 0) => [w ? L(`글 ${w}개`, `${w} message${w === 1 ? '' : 's'}`) : '', f ? L(`파일 ${f}개`, `${f} file${f === 1 ? '' : 's'}`) : ''].filter(Boolean).join(' · ')
// the picked things in the chat's order (their rows' times): {at, words: row} · {at, file: {name}, row}
// (a row's time comes as a Date from the database — compared as a time, never as its words)
export const timeOf = (at) => { const t = new Date(at || 0).getTime(); return Number.isFinite(t) ? t : 0 }
export const inOrder = (list) => [...list].sort((a, b) => timeOf(a.at) - timeOf(b.at))

// One drag for every file in the app (2026-11-24 사용자: 「폴더내의 파일을 드래그앤드롭하면 멘션이 이루어져서 대화방에 공유됨」 · 「프로젝트나 채팅에서의
// 산출물을 끌어다 놓기도」 · 「대화창에 받은 파일에서 드래그하여 폴더에 넣기, AI 창에 넣기도 가능하지 (모두 멘션)」 — spec messenger-file-mention).
// Every file surface puts the same payload on the drag: a shared folder's file row, a chat or project file card, the artifact pile and
// list, a file received in the messenger (a mention card, a shared file), a meeting's material. Three places take it:
//   a messenger conversation   a link (a shared folder's file) or a share (an artifact of mine) — the composer's chip says which
//   the AI chat composer        a chip: the agent turn reads that file (with my access)
//   a folder                    the file goes into that folder (a commit in my name)
// A mail is an item of the same drag (2026-11-24 「채팅에 멘션해서 뭔가 후속 작업을 할 수 있어야」 — spec mail-card-actions): its Home card, the mail
// sheet's handle, a chat's mail chip. The AI chat takes it as a chip the agent reads; a messenger conversation as a mail mention (a summary
// for the others unless its owner shares the body — server lib/mailMention.js); a folder refuses it.
// What an item becomes is decided by the server with the person's own access (server/lib/fileRefs.js). Files from the computer
// ('Files') keep their own way everywhere. No browser state is needed to read a payload (tested in server/test/fileMention.test.js).

import { isWords, wordsLine } from './fileSelectRules.js'

export const DRAG_TYPE = 'application/x-pgl-file'
// (src/base.js, read here without it: this file is also read outside Vite)
const BASE = String(import.meta.env?.BASE_URL || '/').replace(/\/$/, '')
export const MAX = 10
const UUID = /^[0-9a-f-]{36}$/i
const COMMIT = /^[0-9a-f]{40}$/
const s = (v, n = 400) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const base = (p) => String(p || '').split('/').pop()

// ---------- items ----------
//   folder  a shared folder's file: {slug, folder (its name), path, commit? (main's, as the list showed it), variation?}
//   card    a file card of mine: {id} — `as` says what the drop will likely make of it (the server decides)
//   share   a file a teammate shared with me, or one I shared: {shareId}
//   ref     a file mention in a messenger message: {messageId, index}
//   mail    a mail of mine — its Home card: {id (the card's id), name (its subject), from (the sender's name)}
//   mailatt attachment i of a mail of mine: {id (the card's id), i, name (the file's), subject (the mail's)} — src/mailAttach.js attItem
//   words   a message in words of a room I read — an AI answer, a person's words: {id, name (its first line)} — its menu's 「언급하기」
//           (AnswerShareSheet.vue — change tablet-longpress-menus): the AI chat composer's chip only, the agent reads its words (server
//           lib/fileRefs.js); no drag carries it, no messenger conversation or folder takes it
export const folderItem = (folder, file, { commit = null, variation = null } = {}) => ({ src: 'folder', slug: folder.slug, folder: folder.name, path: file.path, name: base(file.path),
  ...(COMMIT.test(commit || '') ? { commit } : {}), ...(variation ? { variation } : {}), as: 'link' })
// a file the agent wrote in a project's folder checkout (server threadFolders.js) — it lives in the project's variation
export const projectFile = (p) => /^\/workspace\/\.bpmn\/[^/]+\/folders\/[^/]+\/.+/.test(String(p || ''))
export const cardItem = (msg) => {
  const c = msg?.content || {}
  return { src: 'card', id: msg.id, name: c.name || base(c.path || c.url), as: c.folder?.slug || projectFile(c.path) ? 'link' : 'share', ...(c.folder?.name ? { folder: c.folder.name } : {}) }
}
export const shareItem = (a) => ({ src: 'share', shareId: a.shareId, name: a.name, as: 'share' })
export const refItem = (m, r, i) => ({ src: 'ref', messageId: m.id, index: i, name: r.name, folder: r.folder, as: 'link' })
// a mail's Home card (or a chip naming it: {actionId, text}) → the mail as an item
const senderName = (f) => String(f || '').split('<')[0].replace(/"/g, '').trim() || String(f || '').replace(/[<>]/g, '').trim()
export const mailItem = (a) => (a?.id || a?.actionId ? { src: 'mail', id: a.id || a.actionId, name: a.source?.subject || a.subject || a.text || '메일',
  from: senderName(a.source?.from || a.from), as: 'mail' } : null)

// one item as it came off a drag → the item, or null when it is not one (a payload from another page, a hand-made one)
export function validItem(x) {
  if (!x || typeof x !== 'object') return null
  const name = s(x.name, 200)
  const as = x.as === 'link' || x.as === 'share' ? x.as : undefined
  if (x.src === 'folder' && s(x.slug) && s(x.path, 1000) && !s(x.path, 1000).split('/').includes('..')) {
    return { src: 'folder', slug: s(x.slug, 120), folder: s(x.folder, 120), path: s(x.path, 1000), name: name || base(x.path), ...(COMMIT.test(x.commit || '') ? { commit: x.commit } : {}),
      ...(UUID.test(String(x.variation || '')) ? { variation: String(x.variation) } : {}), as: 'link' }
  }
  if (x.src === 'card' && UUID.test(String(x.id || ''))) return { src: 'card', id: String(x.id), name, ...(as ? { as } : {}), ...(s(x.folder) ? { folder: s(x.folder, 120) } : {}) }
  if (x.src === 'share' && UUID.test(String(x.shareId || ''))) return { src: 'share', shareId: String(x.shareId), name, as: 'share' }
  if (x.src === 'ref' && /^[\w.:-]{1,120}$/.test(String(x.messageId || '')) && Number.isInteger(x.index) && x.index >= 0 && x.index < MAX) {
    return { src: 'ref', messageId: String(x.messageId), index: x.index, name, ...(s(x.folder) ? { folder: s(x.folder, 120) } : {}), as: 'link' }
  }
  if (x.src === 'mail' && UUID.test(String(x.id || ''))) return { src: 'mail', id: String(x.id), name, ...(s(x.from) ? { from: s(x.from, 120) } : {}), as: 'mail' }
  if (x.src === 'mailatt' && UUID.test(String(x.id || '')) && Number.isInteger(x.i) && x.i >= 0 && x.i < 100 && name) {
    return { src: 'mailatt', id: String(x.id), i: x.i, name, ...(s(x.subject) ? { subject: s(x.subject, 200) } : {}), as: 'mailatt' }
  }
  if (x.src === 'words' && UUID.test(String(x.id || ''))) return { src: 'words', id: String(x.id), name, as: 'words' }
  return null
}
// the payload's text → its items ([] when it is not ours)
export function parsePayload(text) {
  let j
  try { j = JSON.parse(String(text || '')) } catch { return [] }
  const list = Array.isArray(j) ? j : j && j.v === 1 && Array.isArray(j.items) ? j.items : []
  const out = []
  for (const x of list.slice(0, MAX)) { const it = validItem(x); if (it && !out.some((y) => same(y, it))) out.push(it) }
  return out
}
export const same = (a, b) => a.src === b.src && (a.src === 'folder' ? a.slug === b.slug && a.path === b.path && (a.variation || '') === (b.variation || '')
  : a.src === 'card' || a.src === 'mail' || a.src === 'words' ? a.id === b.id : a.src === 'mailatt' ? a.id === b.id && a.i === b.i : a.src === 'share' ? a.shareId === b.shareId : a.messageId === b.messageId && a.index === b.index)
export const payload = (items) => JSON.stringify({ v: 1, items: items.slice(0, MAX) })
// 「언급하기」 on a file's menu (FileCardMenu.vue — 2026-12-08 「파일에도 있어야」 — a phone and a tablet have no drag): the item a drag of the card
// drops (its payload read back — parsePayload), so the chat composer's chip is the same one either way
export const mentionItem = (msg) => (msg?.id ? validItem(cardItem(msg)) : null)
// 「언급하기」 on a message's menu (an AI answer's, a person's words' — AnswerShareSheet.vue, change tablet-longpress-menus): the message as a
// chip of the same row, by the same way (app.mentionFile → stores/app.js addFileRefs → the server reads it with my access). Not a message in
// words (a card, Lite's own line, a stopped answer): none
export const wordsItem = (msg) => (isWords(msg) ? validItem({ src: 'words', id: msg.id, name: wordsLine(msg, 60) }) : null)
// who wrote a pointed message, as its chip says it (the server's words: {role, who — the writer's name, mine})
export const wordsWho = (w) => (!w ? '' : w.role === 'agent' ? 'AI 답' : w.mine ? '내가 쓴 글' : w.who ? `${w.who}님이 쓴 글` : '글')
// the items the chat composer's chips do not have yet — the same file (dropped, or mentioned on its menu, again) is one chip (same()) — as
// many as fit under max chips in all (stores/app.js addFileRefs). (an item with no src — none is made so, but a stored one may be: equal as written)
const sameRef = (a, b) => (a?.src && b?.src ? same(a, b) : JSON.stringify(a) === JSON.stringify(b))
export const freshItems = (refs = [], items = [], max = MAX) =>
  (items || []).filter((it) => it && !(refs || []).some((r) => r?.item && sameRef(r.item, it))).slice(0, Math.max(0, max - (refs || []).length))

// ---------- a project's folder ----------
// A folder of a project's files (the folder view's tile — components/FolderView.vue) goes on a drag of its own (2026-12-07 08:36 녹화:
// 「어떤 다른 사람한테 일을 줄 때 요 폴더를 드래그해서 멘션해 가지고 줄 수 있잖아」 — spec chat-artifacts 「폴더를 끌어다 멘션해서 맡긴다」): only the
// chat composer takes it — a folder chip; with a person chipped by @ the message becomes 「이 폴더 맡기기」 for them (Composer.vue). A
// messenger conversation and a shared folder do not see this drag at all (its type is not DRAG_TYPE).
//   pfolder  {thread (the project's id), path (the folder in the project's folder), name}
export const PFOLDER_TYPE = 'application/x-pgl-pfolder'
const folderPath = (p) => { const parts = String(p || '').replace(/\\/g, '/').split('/').filter(Boolean); return parts.length && !parts.some((x) => x === '..' || x === '.') ? parts.join('/') : '' }
export const projectFolderItem = (threadId, path) => validFolderItem({ src: 'pfolder', thread: threadId, path })
export function validFolderItem(x) {
  if (!x || typeof x !== 'object' || x.src !== 'pfolder' || !UUID.test(String(x.thread || ''))) return null
  const path = folderPath(s(x.path, 1000))
  return path ? { src: 'pfolder', thread: String(x.thread), path, name: base(path) } : null
}
// a drag of a project's folder, from its types alone (a dragover)
export const folderDrag = (types) => [...(types || [])].includes(PFOLDER_TYPE)
// the folder a drop carries, or null
export function folderOf(e) {
  let j
  try { j = JSON.parse(String(e?.dataTransfer?.getData(PFOLDER_TYPE) || '')) } catch { return null }
  return validFolderItem(j)
}

// A person of the project (「사람」's row — components/ProjectMembers.vue) on a drag of its own (2026-12-07 09:09 녹화: 「사람이 이렇게 목록에 좀
// 있어야겠지 … 내가 끌어다가 쭉 당기면 … 멘션이 두 가지가 같이 되겠지 · 사람과 폴더」 — spec chat-artifacts 「사람을 끌어다 놓아 폴더와 함께 맡긴다」):
// only the chat composer takes it — the same @ chip as picking them after "@" (team/useTeammateMention.js). With a folder chip (or a file's
// folder) the message becomes 「이 폴더 맡기기」 for them, as above. Nothing else sees this drag.
//   person  {id (the person's user id), name, thread (the project's id)}
export const PERSON_TYPE = 'application/x-pgl-person'
export function validPersonItem(x) {
  if (!x || typeof x !== 'object' || x.src !== 'person' || !UUID.test(String(x.id || ''))) return null
  const name = s(x.name, 80).replace(/[\u0000-\u001f\u007f]/g, ' ')
  return name ? { src: 'person', id: String(x.id), name, ...(UUID.test(String(x.thread || '')) ? { thread: String(x.thread) } : {}) } : null
}
export const personDrag = (types) => [...(types || [])].includes(PERSON_TYPE)
export function personOf(e) {
  let j
  try { j = JSON.parse(String(e?.dataTransfer?.getData(PERSON_TYPE) || '')) } catch { return null }
  return validPersonItem(j)
}

// a link of this app to a folder's file (text/uri-list — a drag from another window of the app): /folders/<slug>?file=<path>[&ref=]
export function itemFromUrl(u, origin) {
  let url
  try { url = new URL(String(u || '').split(/\r?\n/).find((l) => l && !l.startsWith('#')) || '', origin) } catch { return null }
  if (origin && url.origin !== new URL(origin).origin) return null
  const m = /\/folders\/([^/?#]+)$/.exec(url.pathname)
  const file = url.searchParams.get('file')
  if (!m || !file) return null
  const ref = url.searchParams.get('ref') || ''
  let slug
  try { slug = decodeURIComponent(m[1]) } catch { return null }
  return validItem({ src: 'folder', slug, path: file, ...(COMMIT.test(ref) ? { commit: ref } : UUID.test(ref) ? { variation: ref } : {}) })
}

// what is being dragged, from its types alone (all a dragover may read): 'pgl' (files of this app), 'files' (from the computer), null
export function dragKind(types) {
  const t = [...(types || [])]
  if (t.includes(DRAG_TYPE)) return 'pgl'
  if (t.includes('Files')) return 'files'
  return null
}
// what the drop will likely make of these items in a conversation: 'link' · 'share' · 'mixed'
export function asOf(items) {
  const kinds = new Set((items || []).map((x) => x.as || (x.src === 'share' ? 'share' : 'link')))
  return kinds.size === 1 ? [...kinds][0] : kinds.size ? 'mixed' : 'link'
}
// the words a drop zone shows while these items are over it
export function zoneWords(target, items) {
  // a project's folder: a chip in the chat — with a person @ it is handed to them
  if ((items || []).length > 0 && items.every((x) => x.src === 'pfolder')) return target === 'chat' ? '놓고 @로 사람을 고르면 이 폴더를 맡겨요' : '프로젝트 지식은 대화 입력창에 놓아요'
  // a person of the project: their @ chip — with a folder (or a file) it is handed to them
  if ((items || []).length === 1 && items[0].src === 'person') return target === 'chat' ? `놓으면 @${items[0].name} — 폴더와 함께 보내면 맡겨요` : '사람은 대화 입력창에 놓아요'
  const mail = (items || []).length > 0 && items.every((x) => x.src === 'mail')
  // a mail's attachment (src/mailAttach.js): asked about in the chat; in a conversation its name only, until its owner shares the file
  const att = (items || []).length > 0 && items.every((x) => x.src === 'mailatt' || x.src === 'mail') && items.some((x) => x.src === 'mailatt')
  if (target === 'chat') return att ? 'AI에게 이 첨부로 묻기' : mail ? 'AI에게 이 메일로 묻기' : 'AI에게 이 파일로 묻기'
  if (target === 'folder') return att ? '메일 첨부는 메일 시트에서 정리해요' : mail ? '메일은 지식에 넣지 않아요' : '이 지식에 넣기'
  if (att) return '여기에 놓으면 첨부를 멘션해요 · 동료에게는 이름만 보여요'
  if (mail) return '여기에 놓으면 메일을 멘션해요'
  const a = asOf(items)
  return a === 'share' ? '여기에 놓으면 공유해요' : a === 'mixed' ? '여기에 놓으면 링크로 멘션하거나 공유해요' : '여기에 놓으면 링크로 멘션해요'
}

// ---------- in the browser ----------
// the items of a drag that started on this page (a dragover cannot read the payload; the zone's words need it)
let current = null
export const dragging = () => current
export function startDrag(e, items) {
  const list = items.filter(Boolean).slice(0, MAX)
  if (!list.length || !e.dataTransfer) return
  current = list
  const dt = e.dataTransfer
  dt.effectAllowed = 'copyLink'
  dt.setData(DRAG_TYPE, payload(list))
  dt.setData('text/plain', list.map((x) => x.name).join('\n'))
  const links = list.filter((x) => x.src === 'folder').map((x) => `${location.origin}${BASE}/folders/${encodeURIComponent(x.slug)}?file=${encodeURIComponent(x.path)}`)
  if (links.length) dt.setData('text/uri-list', links.join('\r\n'))
  ghost(dt, list)
  // (dragend may not come when the source is taken off the page mid-drag)
  const clear = () => { current = null; window.removeEventListener('dragend', clear, true); window.removeEventListener('drop', later, true) }
  const later = () => setTimeout(clear, 0)
  window.addEventListener('dragend', clear, true)
  window.addEventListener('drop', later, true)
}
// a project's folder tile dragged (its own type: only the chat composer takes it). No text/plain on it: a plain text box elsewhere (the
// messenger's) would take the drop as typed words (PR #234 review)
export function startFolderDrag(e, item) { ownDrag(e, PFOLDER_TYPE, validFolderItem(item)) }
// a person of the project dragged from 「사람」 (ProjectMembers.vue) — the same: only the chat composer takes it, as an @ chip
export function startPersonDrag(e, item) { ownDrag(e, PERSON_TYPE, validPersonItem(item)) }
function ownDrag(e, type, it) {
  if (!it || !e?.dataTransfer) return
  current = [it]
  const dt = e.dataTransfer
  dt.effectAllowed = 'link'
  dt.setData(type, JSON.stringify(it))
  ghost(dt, [it])
  const clear = () => { current = null; window.removeEventListener('dragend', clear, true); window.removeEventListener('drop', later, true) }
  const later = () => setTimeout(clear, 0)
  window.addEventListener('dragend', clear, true)
  window.addEventListener('drop', later, true)
}
// the items a drop carries (ours, or a folder link from another window of the app)
export function itemsOf(e) {
  const dt = e.dataTransfer
  if (!dt) return []
  const ours = parsePayload(dt.getData(DRAG_TYPE))
  if (ours.length) return ours
  const it = itemFromUrl(dt.getData('text/uri-list'), location.origin)
  return it ? [it] : []
}
// what follows the pointer: a small pill with the file's name (or how many), not the row's screenshot
const KIND = { hwp: '한글', hwpx: '한글', docx: 'DOC', doc: 'DOC', xlsx: 'XLS', xls: 'XLS', csv: 'XLS', pptx: 'PPT', ppt: 'PPT', pdf: 'PDF', md: 'MD', txt: 'TXT', png: 'IMG', jpg: 'IMG', jpeg: 'IMG' }
function ghost(dt, list) {
  if (typeof document === 'undefined' || !dt.setDragImage) return
  const el = document.createElement('div')
  const ext = String(list[0].name || '').split('.').pop().toLowerCase()
  el.className = 'pgl-drag-ghost'
  const mail = list[0].src === 'mail'
  const dir = list[0].src === 'pfolder'
  const who = list[0].src === 'person'
  el.innerHTML = `<i>${mail ? '✉' : dir ? 'DIR' : who ? '@' : KIND[ext] || 'FILE'}</i><b></b>${list.length > 1 ? `<em>+${list.length - 1}</em>` : ''}`
  el.querySelector('b').textContent = mail ? `${list[0].from ? `${list[0].from} · ` : ''}${list[0].name || '메일'}` : dir ? `${list[0].name}/` : list[0].name || '파일'
  Object.assign(el.style, { position: 'fixed', top: '-200px', left: '-400px', zIndex: 9999, display: 'inline-flex', alignItems: 'center', gap: '8px', maxWidth: '280px',
    padding: '6px 12px 6px 6px', borderRadius: '14px', background: 'rgba(29,29,31,.88)', color: '#fff', font: '500 13px/1.2 system-ui, sans-serif', boxShadow: '0 10px 30px rgba(0,0,0,.25)' })
  const i = el.querySelector('i')
  Object.assign(i.style, { fontStyle: 'normal', width: '26px', height: '26px', borderRadius: '8px', display: 'grid', placeItems: 'center', fontSize: mail || who ? '14px' : '9px', fontWeight: '700', background: mail ? '#7a5af5' : dir ? '#2f7fd8' : who ? '#5b6bd6' : '#2a78d6' })
  Object.assign(el.querySelector('b').style, { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' })
  const em = el.querySelector('em')
  if (em) Object.assign(em.style, { fontStyle: 'normal', fontSize: '11.5px', padding: '1px 7px', borderRadius: '9px', background: 'rgba(255,255,255,.18)' })
  document.body.appendChild(el)
  try { dt.setDragImage(el, 18, 18) } catch { /* a synthetic drag */ }
  setTimeout(() => el.remove(), 0)
}

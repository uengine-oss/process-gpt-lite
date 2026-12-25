// 산출물을 폴더로 보기(2026-12-07 휴대폰 녹화 — 「프로젝트 산출물이 폴더로 바뀐거잖아 · 이 뷰를 폴더 뷰로 볼 수 있는 게 있으면」 · 「그냥 폴더처럼
// 떼 있었다면 그걸 눌러서 드릴다운 하면 되거나 그 폴더 자체를 내가 이렇게 위임을 할 수 있어야겠지」; spec openspec/changes/
// project-folder-view-handover specs/chat-artifacts 「프로젝트의 산출물은 폴더로 본다」 · specs/project-room 「하위 폴더를 맡긴다」).
// The pure rules, without a browser (server/test/folderView.test.js):
//   pathIn        where a file card's file sits in the project's folder (its projectFile path, else its relative path — src/fileGroups.js)
//   folderTree    the view's files as folders (each folder: its own files, its folders, how many files are in it all the way down)
//   folderAt      one folder of it as the box shows it: the way back (crumbs), its folders (tiles), its files — or the nearest folder still there
//   handedAt      the open handover of a folder (who has it, its stage) — a folder tile's mark
//   mayHandHere   whether 「이 폴더 맡기기」 shows on a folder: the project's owner, or the person holding a folder it is in
//   readView · saveView   폴더 · 최근 — the box's way of showing a project's files, remembered in this browser
//   scopedItems   a handed folder's sub-room: the project's files inside its folder, and the sub-room's own (its own first on the same path)
//   withFolderRef · folderMention   the composer's folder chip: dropped (a computer) or 「언급하기」 on a folder's menu — one at a time, this room's
// Nothing here reads what a file says — only paths, names and times.
import { relPath } from './fileGroups.js'

const cmp = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
const segs = (p) => String(p || '').replace(/\\/g, '/').normalize('NFC').split('/').filter((s) => s && s !== '.')
// a card's file in the project's folder: the path the server put on it (lib/agent.js projectFile — the folder's own path), else where its
// sandbox path says it is (a card from before, a merged file's card)
export function pathIn(c) {
  const p = c?.projectFile?.path || relPath(c || {})
  return segs(p).join('/') || String(c?.name || '')
}
// the one file a card is in the folder view: cards of the same path are one tile (folderTree) — also src/artifactRemoval.js
export const folderFileKey = (c) => segs(pathIn(c)).join('/')

// items: the view's rows ({msg, …} — app.artifacts.items, newest first) → the root folder {name: '', path: '', folders: Map, files: [], count}.
// One path is one file: two cards of the same file in the folder (the room's card and the card a merge posted — their sandbox paths differ,
// so the list keeps both) show once, the newest
export function folderTree(items = []) {
  const node = (name, path) => ({ name, path, folders: new Map(), files: [], count: 0, at: 0 })
  const root = node('', '')
  const when = (x) => Date.parse(x?.msg?.created_at || '') || 0
  const one = new Map()
  for (const x of items || []) {
    const k = folderFileKey(x?.msg?.content)
    if (!k) continue
    const parts = k.split('/')
    const had = one.get(k)
    if (!had || when(x) > when(had.x)) one.set(k, { x, parts })
  }
  for (const { x, parts } of one.values()) {
    const t = when(x)
    let n = root
    n.count++
    n.at = Math.max(n.at, t)
    for (const d of parts.slice(0, -1)) {
      if (!n.folders.has(d)) n.folders.set(d, node(d, n.path ? `${n.path}/${d}` : d))
      n = n.folders.get(d)
      n.count++
      n.at = Math.max(n.at, t)
    }
    n.files.push(x)
  }
  return root
}

// One folder as the box shows it: {path, crumbs: [{name, path}] (the top first — '' is 「산출물」), folders: [{name, path, count, at}], files: [items],
// moved: the folder asked for is gone (the nearest one there is shown)}. Folders and files by name (numbers in order: ADR-2 before ADR-10).
export function folderAt(tree, path = '') {
  let n = tree
  const want = segs(path)
  const crumbs = [{ name: '', path: '' }]
  let moved = false
  for (const d of want) {
    const next = n?.folders.get(d)
    if (!next) { moved = true; break }
    n = next
    crumbs.push({ name: d, path: n.path })
  }
  const folders = [...n.folders.values()].sort((a, b) => cmp(a.name, b.name)).map((f) => ({ name: f.name, path: f.path, count: f.count, at: f.at }))
  const files = [...n.files].sort((a, b) => cmp(String(a.msg?.content?.name || ''), String(b.msg?.content?.name || '')))
  return { path: n.path, crumbs, folders, files, count: n.count, moved }
}

// the open handover of exactly this folder (handovers: GET /threads/:id/handovers — open: unanswered, or its working copy open), else null
export const handedAt = (handovers = [], path = '') => (handovers || []).find((h) => h?.open && h.path === path) || null
// the closest open handover of a folder this one is in (or this one) — the folder's tiles inside a handed folder say whose it is
export function handedOver(handovers = [], path = '') {
  let best = null
  for (const h of handovers || []) if (h?.open && (path === h.path || path.startsWith(`${h.path}/`)) && (!best || h.path.length > best.path.length)) best = h
  return best
}
// 「이 폴더 맡기기」 on a folder (the server decides again — lib/projectHandovers.js mayHand): can — the list's {hand, owner, holds}
export function mayHandHere(can, path) {
  if (!can?.hand || !path) return false
  if (can.owner) return true
  return (can.holds || []).some((s) => path === s || path.startsWith(`${s}/`))
}

// the box's way of showing a project's files: 'folders' (the default — the recording) or 'recent' (newest first, by work folder — as before)
export const VIEW_KEY = 'pgl-artifact-view'
const store = (s) => { try { return s === undefined ? globalThis.localStorage : s } catch { return null } }
export function readView(storage) {
  try { return store(storage)?.getItem(VIEW_KEY) === 'recent' ? 'recent' : 'folders' } catch { return 'folders' }
}
export function saveView(view, storage) {
  try { store(storage)?.setItem(VIEW_KEY, view === 'recent' ? 'recent' : 'folders') } catch { /* private window */ }
}
// where the folder view is offered: a project's room and its sub-rooms (their files are the project folder's — a chat's or a conversation's
// are not in one folder) · where it opens: a sub-room of a handed folder at that folder (its working copy holds nothing else)
export const foldersFor = (scope) => scope === 'project' || scope === 'topic'
export const startOf = (fork) => (fork?.scope ? segs(fork.scope).join('/') : '')

// A handed folder's sub-room (spec chat-artifacts 「맡은 하위 방의 산출물은 맡은 폴더에서 열린다」, design Q11): what the project's room shows
// inside that folder, and what the sub-room made — the sub-room's own card on the same path (its working copy's version) instead of the
// project's. Nothing of the project's outside the folder. No folder: the sub-room's own only (as before). Newest first.
// project, own: rows as app.artifacts gives them ({msg, conv, …}); the project's come back marked {fromProject: true}
export function scopedItems(project = [], own = [], scope = '') {
  const s = segs(scope).join('/')
  if (!s) return [...(own || [])]
  const mine = new Set((own || []).map((x) => pathIn(x?.msg?.content)))
  const inside = (project || []).filter((x) => { const p = pathIn(x?.msg?.content); return (p === s || p.startsWith(`${s}/`)) && !mine.has(p) })
  const t = (x) => { const v = Date.parse(x?.msg?.created_at || ''); return Number.isFinite(v) ? v : -Infinity }
  return [...(own || []), ...inside.map((x) => ({ ...x, fromProject: true }))].sort((a, b) => t(b) - t(a))
}

// A project's folder dragged onto the chat composer (2026-12-07 08:36 녹화 — 「요 폴더를 드래그해서 멘션해 가지고 줄 수 있잖아」; spec chat-artifacts
// 「폴더를 끌어다 멘션해서 맡긴다」, src/fileDrag.js pfolder). What the message does, from the chips alone (never from the words):
//   a person chipped by @   → {handover: {threadId, path, to, note}} — 「이 폴더 맡기기」 opens filled in (HandoverSheet.vue): the first person
//                             chipped, the words as what is asked; one press of 맡기기 hands it (the person is checked there: someone of the project)
//   only a role chipped     → {handover: {…, to: null}} — the same sheet, the person picked there
//   nobody                  → {ask: [items]} — the AI is asked with the folder's files (its newest MAX, as file chips — server lib/fileRefs.js)
// folder: {thread, path} · chips: the composer's @ chips ([{type:'user', id} | {type:'role', role}]) · items: the view's files (folderTree's input)
export const NOTE_MAX = 200
export function folderSend({ folder, chips = [], text = '', items = [], max = 10 } = {}) {
  if (!folder?.thread || !folder?.path) return null
  const people = (chips || []).filter((c) => c?.type === 'user' && c.id)
  if ((chips || []).length) {
    return { handover: { threadId: folder.thread, path: folder.path, to: people.length ? String(people[0].id) : null, note: String(text || '').trim().slice(0, NOTE_MAX) } }
  }
  return { ask: filesUnder(items, folder.path, max) }
}
// the files in a folder, all the way down (one per path, the newest), newest first — at most max
export function filesUnder(items = [], path = '', max = 10) {
  const s = segs(path).join('/')
  const tree = folderTree(items)
  const n = folderAt(tree, s)
  if (n.moved || n.path !== s) return []
  const all = []
  const walk = (node) => { all.push(...node.files); for (const f of node.folders.values()) walk(f) }
  let node = tree
  for (const d of segs(s)) node = node.folders.get(d)
  walk(node)
  const t = (x) => Date.parse(x?.msg?.created_at || '') || 0
  return all.sort((a, b) => t(b) - t(a)).slice(0, max).map((x) => x.msg)
}

// A person dragged in from 「사람」 (or picked after "@") with a file of this project chipped instead of a folder (2026-12-07 09:09 녹화 — 「폴더를
// 끌거나 파일을 끌고 그 다음에 이 사람 … 사람과 폴더 이렇게 줘서」; spec chat-artifacts 「사람을 끌어다 놓아 폴더와 함께 맡긴다」): what is handed is the
// folder the file is in (a handover is of a folder — server lib/projectHandovers.js). cardIds: the file chips' cards, in order → the first one
// in a folder {path (its folder), file (its name)}, or null — a file at the top of the project's folder has no folder to hand (the top is the
// project), and a card the view does not show is not this project's
export function fileFolder(items = [], cardIds = []) {
  for (const id of cardIds || []) {
    const x = (items || []).find((it) => it?.msg?.id != null && String(it.msg.id) === String(id))
    if (!x) continue
    const parts = segs(pathIn(x.msg.content))
    if (parts.length > 1) return { path: parts.slice(0, -1).join('/'), file: parts[parts.length - 1] }
  }
  return null
}
// Why this person cannot hand that folder now, as the room's list says (the server decides again): 'owner_or_holder' (not the project's owner,
// nor holding a folder it is in) · 'taken' (it is someone's already) · null (they can, or the list is not there yet — then the server says)
export function handBlock(can, handovers = [], path = '') {
  if (!can || !path) return null
  if (!mayHandHere(can, path)) return 'owner_or_holder'
  return handedAt(handovers, path) ? 'taken' : null
}

// A folder link opened (app.folderJump — MainView.vue, components/team/FolderRefCard.vue): for the room on screen, and only for a while — a jump
// nobody could take then (the right list folded, a document open, no files yet) does not open the box later by itself (PR #234 review)
export const JUMP_MS = 15000
export const freshJump = (j, activeId, now = Date.now()) => !!j && !!activeId && j.threadId === activeId && now - (Number(j.at) || 0) < JUMP_MS

// The composer's folder chip (app.folderRefs — dropped on a computer, or 「언급하기」 on a folder's menu: 2026-12-08 「여기도 사람처럼 언급하기 컨텍스트
// 메뉴를」, spec chat-artifacts 「폴더 메뉴의 「언급하기」로 폴더 칩을 입력창에 넣는다」). One at a time: the same folder again keeps its chip as it is
// (the same array back — no second chip, no new one in its place), another folder takes its place. item: {thread, path, name?} · key: the new
// chip's key → the chips
export function withFolderRef(refs = [], item, key) {
  if (!item?.thread || !item?.path) return refs
  if ((refs || []).some((r) => r.thread === item.thread && r.path === item.path)) return refs
  return [{ key, thread: item.thread, path: item.path, name: item.name || segs(item.path).pop() || item.path }]
}
// 「언급하기」 on a folder's menu, as the composer of the room on screen takes it: 'chip' (a folder of this room's project — its chip, as a drop
// does) · 'elsewhere' (the menu was opened in another room — the room changed while it was open: no chip, the composer says where it goes)
// · null (not a folder)
export const folderMention = (f, activeId) => (!f?.thread || !f?.path ? null : f.thread === activeId ? 'chip' : 'elsewhere')

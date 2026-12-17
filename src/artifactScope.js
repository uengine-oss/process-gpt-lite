// The files a chat made (2026-11-24 사용자: 「프로젝트나 채팅에서 생성된 산출물들은 맥 다운로드 영역처럼 산출물 목록 펼쳐 보기 기능이
// 있었는데.. 지금 안 나타나는 듯?」 · 「우측 영역이 많이 남아돌기에 산출물 목록들이 쭉 보이고 클릭하면 이음오피스로 보일 수 있을 것임」 —
// spec openspec/specs/chat-thread-list 「산출물」). The pieces with no screen in them: which files the view on screen has (the whole chat,
// one conversation of it, a project's room), the list's search, and where they show — a list in the right column when the page has
// room beside the chat, its thin rail when folded, the Dock-style pile (components/ArtifactStack.vue) when it has not, nothing while a
// document is open.

import { relPath, dirOf } from './fileGroups.js'

// what the view is: the whole main chat, one conversation of it (/chat/c/:cid), a project's room, one sub-topic of a project
// (/projects/:id/t/:tid — src/projectTopics.js) — anything else has no files here
export function artifactScope({ mode, activeId, mainId, convFilter, topicFilter = null, projectIds = [] }) {
  if (!activeId) return null
  if (mode === 'chat' && activeId === mainId) return convFilter ? 'conv' : 'chat'
  if (mode === 'project' && projectIds.includes(activeId)) return topicFilter ? 'topic' : 'project'
  return null
}

const at = (m) => { const t = new Date(m?.created_at).getTime(); return Number.isFinite(t) ? t : -Infinity }
// the file a card stands for: its sandbox path, written one way (\ as /, no // or /./, one Unicode form) — a card with none (a document a
// tool published) is a file of its own
export function pathOf(m) {
  const p = String(m?.content?.path || '').replace(/\\/g, '/').normalize('NFC')
  if (!p) return ''
  const rest = p.split('/').filter((s) => s && s !== '.').join('/')
  return rest ? `${p.startsWith('/') ? '/' : ''}${rest}` : ''
}
// One file of one conversation: the same top-level path (/workspace/평면도.dxf — lib/floorPlan.js saves there, agents do too) in two
// conversations of the chat is two files, each its conversation's card. The conversation: the one the list gave it (convOf), else the one
// its card carries, within its thread
// A file of the project's folder (its card carries projectFile — lib/agent.js, and the card a merge posts — lib/projectForks.js) is that
// folder's file, wherever the sandbox put it: the room's card and the merge's card of one file are one row (2026-12-07 — 「산출물 6」 for 5 files)
const projectKey = (m) => { const f = m?.content?.projectFile; const p = String(f?.path || '').replace(/\\/g, '/').normalize('NFC').split('/').filter((s) => s && s !== '.').join('/'); return p ? `pf:${f.folder || ''}:${p}` : '' }
const fileKey = (x) => {
  const k = projectKey(x.msg)
  // (in whichever of the room's conversations its card came: a file of the folder is one)
  if (k) return `${x.msg?.thread_id || ''}\u0000${k}`
  const p = pathOf(x.msg)
  return p ? `${x.msg?.thread_id || ''}\u0000${x.conv || x.msg?.content?.conv || ''}\u0000${p}` : ''
}
// The view's files, newest first: file messages with a name; in the main chat each knows its conversation (convOf: message id →
// conversation id, titles: conversation id → title); one conversation's view keeps only its own — and so does one sub-topic's view of
// a project (convOf: message id → sub-topic, convFilter: the sub-topic). One file of one conversation is one row: a later turn that changed a file where it is
// (a revision in place — server lib/workFolder.js) posts a new card for the same path, and only that newest card is listed; the older one
// stays in the chat where it was (PR #135 demo: module-2.md twice in the pile's 「… · v2」, and the counts with it)
export function artifactItems({ scope, messages = [], convOf = {}, convFilter = null, titles = {} }) {
  if (!scope) return []
  const files = messages.map((m, i) => [m, i]).filter(([m]) => m?.kind === 'file' && m.content?.name)
  const out = []
  for (const [m, i] of files) {
    const conv = scope === 'project' ? null : convOf[m.id] || null
    if ((scope === 'conv' || scope === 'topic') && conv !== convFilter) continue
    out.push({ msg: m, conv, convTitle: conv ? titles[conv] || '' : '', i })
  }
  const seen = new Set()
  return out.sort((a, b) => at(b.msg) - at(a.msg) || b.i - a.i).filter((x) => {
    const k = fileKey(x)
    if (!k) return true
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).map(({ i, ...x }) => x)
}

// the list's search box: the file's name, its folder (커리큘럼/v2 — src/fileGroups.js) and the conversation it came from (plain text, for finding a row)
export function filterArtifacts(items, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return [...(items || [])]
  return (items || []).filter((x) => { const h = `${x.msg?.content?.name || ''}\n${dirOf(relPath(x.msg?.content))}\n${x.convTitle || ''}`.toLowerCase(); return words.every((w) => h.includes(w)) })
}

// (a working copy's sub-room — src/projectForks.js: its files are in the working copy until merged)
export const CAPTION = { chat: '채팅의 산출물', conv: '이 대화의 산출물', project: '이 프로젝트의 산출물', topic: '이 주제의 산출물', fork: '이 작업본의 산출물' }

// A project's plan beside its files (2026-12-02 사용자: 「여기 산출물 열기를 했을 때 거기에 프로젝트 계획 보기 같은 게 있으면 같이 볼 수 있을
// 것 같아. 산출물 및 계획 뭐 이런 식으로 아이콘 줄어들었을 때 그 조그만한 다이얼로그 부분에는 그렇게 표시해주면 좋겠네」): the plan of the room
// on screen — a project's room or a sub-topic of it — when the person can read it (plans: thread id → GET /threads/:id/note as
// components/ProjectNote.vue loaded it, null where it answered 404: another person's room), else null — and the pile's name with it.
// People see the plan as 「프로젝트 원칙」, and it is not one of the outputs (2026-12-04 녹화: 「여기 산출물이라고 표현하기 보다는 프로젝트 원칙?
// 이런식으로」): the list and the pile show it as a group of its own over the files, and 「산출물 N」 counts the files alone (spec chat-artifacts
// 「프로젝트 원칙은 산출물이 아니다」)
export function pilePlan({ scope, activeId, plans = {} }) {
  if (!activeId || (scope !== 'project' && scope !== 'topic')) return null
  const p = plans?.[activeId]
  return p && typeof p === 'object' ? p : null
}
// the name under the pile: its files and the principles with them; the principles alone when there are no files (n — the files). A
// project's room (room — 2026-12-05: its people are in the same box, ProjectMembers.vue): 「산출물 · 원칙」, 「원칙 · 사람」 before any file
export const pileName = (plan, n = 1, room = false) => (room ? (n > 0 ? '산출물 · 원칙' : '원칙 · 사람') : plan ? (n > 0 ? '산출물 · 원칙' : '프로젝트 원칙') : '산출물')
// The plan to read (components/ProjectPlanView.vue): the sheet's order — 목적 · 쓰는 도구 · 만들 것 · 지킬 것 · 정한 것 — each without its blank
// items, an empty one left out; a tool's server browser skill by its label (skills: [{name, label}]), its name when the skill is gone
const words = (v) => String(v ?? '').trim()
export function planSections(note, skills = []) {
  const n = note && typeof note === 'object' ? note : {}
  const texts = (list) => (Array.isArray(list) ? list : []).map((x) => words(x?.text)).filter(Boolean)
  const label = (ref) => (Array.isArray(skills) ? skills : []).find((s) => s?.name === ref)?.label || ref
  const intent = words(n.intent)
  const tools = (Array.isArray(n.tools) ? n.tools : []).filter((t) => words(t?.name)).map((t) => ({ name: words(t.name), skill: t.ref ? label(t.ref) : '', how: words(t.how) }))
  const lists = [['deliverables', '만들 것'], ['constraints', '지킬 것'], ['decisions', '정한 것']].map(([key, title]) => ({ key, label: title, items: texts(n[key]) })).filter((l) => l.items.length)
  return { intent, tools, lists, empty: !intent && !tools.length && !lists.length }
}

// The right column: 300px for the list, 64px folded to a rail. The chat column (512px) keeps 40px of air on each side — so beside
// Home's column (420px) the list needs a page of 1312px, without it 892px (and the wide layout starts above 1000px). A page with
// less room (a narrower window, a docked messenger taking its column) gets the pile; a phone always does.
// A project's room (room) has it before any file too: the project's principles and its people are in it (2026-12-05 — 장진영: 「참여자
// 목록은 산출물.원칙 아이콘 내에 같이 보이는게 좋겠고」 — components/ProjectMembers.vue; they were a row over the room)
export const LIST_W = 300
export const RAIL_W = 64
export const CHAT_MIN = 512 + 2 * 40
export function artifactLayout({ pageW, leftW = 0, wide = true, docOpen = false, folded = false, count = 0, room = false }) {
  if ((!count && !room) || docOpen) return 'none'
  if (!wide) return 'pile'
  if (Number(pageW) - leftW - LIST_W >= CHAT_MIN) return folded ? 'rail' : 'list'
  return 'pile'
}
export const sideWidth = (layout) => (layout === 'list' ? LIST_W : layout === 'rail' ? RAIL_W : 0)

// Where the pile sits, from the composer's box (ChatColumn measures it): beside the composer when the space right of it holds the
// pile with air around it, else above the composer's right end — so it never covers what is typed. Above it means right over the box
// (boxTop + 10). The row over the box — dictation, the turn's progress pill (rowH) — keeps left of the pile (clear, below), so a turn
// starting or ending does not move it (PR #119 review). Anything else over the box (a file attached, a mention, a send that failed: the
// composer's top without that row is over its box) spans the composer: the pile goes over it, and over the row's place (ROW) too, so the
// row coming and going under it does not move it either. A notice over the composer (noticeH, 12px over it) moves it up while it shows,
// and only then (2026-12-09 — the pile kept a one-line notice's room, 50px, at all times: 「산출물 다이얼도 좀 아래로 내려주면 산출물
// 보는 높이가 좀더 확보될거 같다」). A phone's pile is smaller.
// clear: how far left of the composer's right edge the row over its box ends — past the pile (or its name under it, when that is wider:
// width — 「Outputs · Principles」 in English) and 8px of air; 0 beside the composer
export const PILE = 64
export const PILE_SMALL = 48
export const PILE_GAP = 10
export const ROW = 36
export const PILE_AIR = 8
export function pilePlace({ gutter = 0, footTop = 84, boxTop = footTop, rowH = 0, noticeH = 0, small = false, width = 0 }) {
  const size = small ? PILE_SMALL : PILE
  if (!small && gutter >= size + 48) return { mode: 'beside', size, right: Math.round((gutter - size) / 2), bottom: 30, clear: 0 }
  const right = Math.max(16, Math.round(gutter))
  const rest = footTop - rowH
  const over = rest > boxTop + 0.5 ? Math.max(rest + ROW, footTop) : boxTop
  const bottom = Math.max(over + PILE_GAP, noticeH ? footTop + 12 + noticeH + PILE_GAP : 0)
  const clear = right - Math.round(gutter) + Math.max(size, Math.round(width) || 0) + PILE_AIR
  return { mode: 'above', size, right, bottom: Math.round(bottom), clear: Math.max(0, clear) }
}

// How high over the chat's bottom the pile reaches when it floats over the chat (above the composer — a phone, a narrow window): the list
// leaves that much room under its last message, so no card's buttons end up under the pile (2026-11-28: on a phone the confirm card's
// 「만들기」 lay half under 「MD 1 산출물」 — and the list could not be scrolled any further). The pile, its name under it (6 + 16), the count's
// badge over it (6) and its bob (4) — right over the box, a notice's room no longer kept (it follows the pile up while a notice shows). Beside
// the composer it is clear of the list: 0 — a wide page is as it was. The same room while a phone's on-screen keyboard is up (change
// mobile-outputs-button-overlap, 2026-12-17): it used to be 0 then (PR #122 review — the chat is short while typing), and the last card's
// lower right — a 「내 PC」 run card's bottom, its 「끝내기」 — lay under the pile while the person typed to it.
export const PILE_EXTRA = 32
export function pileRoom(place) {
  if (!place || place.mode !== 'above') return 0
  return Math.round(place.bottom + place.size + PILE_EXTRA)
}

// The open pile's box on a tablet or a computer (2026-12-10 change artifact-popup-taller — 녹화 「여기 공간이 좀 남잖아 · 공간이 스크롤을
// 만들 필요 없이 · 이 공간까지 사실 위에 여기까지도 덮어버려도 괜찮아」 — spec chat-artifacts 「좁으면 입력창을 가리지 않는 더미」): its
// bottom stays where it was (over the pile); it may reach up to BOX_AIR under the top of what is visible, over the top bar (a layer opened
// for a moment) — under the window's own buttons where it reaches across them (the installed app with Chrome's title bar hidden, the
// desktop app: bars). Its columns: four as before; when its files do not fit that high, one more at a time while the room left of the
// pile holds it (BOX_EDGE in from the chat's left edge), at most BOX_COLS_MAX — the tiles keep their size (BOX_CELL: a column of the
// 420px box); past that the box scrolls inside, its 「N개 · 모두 공유」 line kept at its top. A phone, or a phone held sideways (a short
// window), keeps its box as it was: small → null. What it is given is measured (components/ArtifactStack.vue), in the page's CSS px:
//   top    the top of what is visible (the chat's top, the visual viewport's)    bottom  the box's bottom
//   left   the chat's left edge                                                  right   the box's right edge
//   viewW  the window's width        bars   {left, right, height} — the window's buttons over the page's top (src/appWindow.js), or null
//   groups [{n, label}] — the files of each folder's group, label: a name row over them (labelH high)
//   rowH   the tallest tile's cell   headH  the rest of the box (its padding, the principles, milestones, people, the 「N개」 line)
//   padX · gapX · gapY  the box's side padding and the grid's gaps, as its CSS has them
// → {cols, width, maxH, fits}: how many columns, how wide, how high it may grow, whether everything fits without scrolling
export const BOX_COLS = 4
export const BOX_COLS_MAX = 6
export const BOX_AIR = 8
export const BOX_EDGE = 16
export const BOX_CELL = 93
export const boxWidth = (cols, { padX = 24, gapX = 8 } = {}) => padX + cols * BOX_CELL + (cols - 1) * gapX
// how far down the box's top keeps, as wide as it is: under the window's buttons on a side it reaches across
export function boxTop({ top = 0, right = 0, width = 0, viewW = 0, bars = null } = {}) {
  const across = !!bars && bars.height > 0 && ((bars.left > 0 && right - width < bars.left) || (bars.right > 0 && right > viewW - bars.right))
  return Math.max(top, across ? bars.height : 0) + BOX_AIR
}
export function boxFit({ top = 0, bottom = 0, left = 0, right = 0, viewW = 0, bars = null, groups = [], rowH = 0, labelH = 0, headH = 0,
  padX = 24, gapX = 8, gapY = 12, small = false } = {}) {
  if (small) return null
  const widthOf = (c) => boxWidth(c, { padX, gapX })
  let most = BOX_COLS
  while (most < BOX_COLS_MAX && widthOf(most + 1) <= right - left - BOX_EDGE) most++
  const maxOf = (c) => Math.max(0, Math.floor(bottom - boxTop({ top, right, width: widthOf(c), viewW, bars })))
  const heightOf = (c) => {
    let rows = 0
    let h = headH
    for (const g of groups) {
      if (g.label) { h += labelH; rows++ }
      const r = Math.ceil((Number(g.n) || 0) / c)
      h += r * rowH
      rows += r
    }
    return h + Math.max(0, rows - 1) * gapY
  }
  const fitsAt = (c) => heightOf(c) <= maxOf(c) + 0.5
  let cols = BOX_COLS
  while (cols < most && !fitsAt(cols)) cols++
  return { cols, width: widthOf(cols), maxH: maxOf(cols), fits: fitsAt(cols) }
}

// the list folded to its rail: this browser only; a private window that refuses storage just forgets
export const FOLD_KEY = 'pgl-artifact-list'
const store = (s) => { try { return s === undefined ? globalThis.localStorage : s } catch { return null } }
export function readFolded(storage) {
  try { return store(storage)?.getItem(FOLD_KEY) === 'rail' } catch { return false }
}
export function saveFolded(folded, storage) {
  try { store(storage)?.setItem(FOLD_KEY, folded ? 'rail' : 'list') } catch { /* private window */ }
}

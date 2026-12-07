// The agent opens a file of this conversation in the office panel beside the chat itself (office_open — mcp/office.js).
// 2026-12-07 recording (a phone): 「이음 오피스로 열어서 해」 was answered with 「이음 오피스에 열린 문서가 없습니다 … 「이음 오피스로 열기」를
// 선택해 여시면 됩니다」 — the relay's idle tool told the agent to ask the person to open it, and no tool opened one (folder_open opens a
// shared folder's file only). The person's words afterwards: 「서버 사이드에서 그냥 알아서 PDF 수정이 벌어지거나 그게 여의치 않다면 그 이음
// 오피스를 순간 열어서 알아서 편집을 해줘도 되지」. Here:
//   · the file is one of this conversation's file cards, by its name or its card (lib/browserFiles.js namedFiles — by identity: which file
//     the person meant is the model's reading, never matched here)
//   · the person's page that asked opens that card as a tap on it would (event office.open → src/stores/app.js openAsked), in the
//     conversation on screen only — another device or another room never changes
//   · the agent gets the way to edit it: an editor it edits in place (워드 · 엑셀 · 한글 · 마크다운 — office_live_*, the session once the
//     editor is up), or — a PDF, a slide deck … that have no in-place tools — the address it reads the file from, to change it on the server
//     (its workroom) and keep it as a new version of the same name (lib/craftLive.js newVersionWay; the open editor then offers 「이 판으로
//     바꾸기」). The address is the one the card opens by (its own, or a short signed one for a private card — lib/fileCards.js): never a
//     new public copy, never a web page.
import { L } from './lang.js'
import { emit } from './bus.js'
import { LIVE_EDIT, liveFor, sameDocName, newVersionWay } from './craftLive.js'

// the IeumOffice editors (not the ArtCraft apps): the same table as lib/office.js EDITOR_BY_EXT, kept small here (no storage at import)
const OFFICE_BY_EXT = {
  docx: 'docs', odt: 'docs', xlsx: 'sheets', xlsm: 'sheets', xls: 'sheets', csv: 'sheets', pptx: 'slides', pdf: 'pdf', hwp: 'hwp', hwpx: 'hwp',
  md: 'markdown', markdown: 'markdown', txt: 'markdown', html: 'html', htm: 'html', xmind: 'mindmap',
}
const KIND = { docs: '워드', sheets: '엑셀', slides: '파워포인트', pdf: 'PDF', hwp: '한글', markdown: '마크다운', html: 'HTML', mindmap: '마인드맵' }
export const officeEditorOf = (name) => OFFICE_BY_EXT[String(name || '').split('?')[0].split('.').pop().toLowerCase()] || null
// edited in place, in front of the person (the same rule as lib/craftLive.js liveEditable: a .txt opens as plain text, with no session)
export const inPlace = (name) => { const e = officeEditorOf(name); return !!e && LIVE_EDIT.has(e) && !(e === 'markdown' && /\.txt$/i.test(String(name))) }

// how long the tool waits for the page to show the file and, for an in-place editor, for its live session (an editor opens in a few
// seconds; the agent's MCP call allows far longer) — and, for a new version, only a short look
export const OPEN_WAIT_MS = 20_000
export const SHOWN_WAIT_MS = 8_000
const STEP_MS = 700
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class OpenError extends Error {}
const refuse = (msg) => { throw new OpenError(msg) }

// Files of one name in a conversation are versions of one document: the person's file and the AI's new versions of it, kept under the same
// name (lib/craftLive.js newVersionWay — the open editor's 「이 판으로 바꾸기」 finds them by it). 2026-12-08 (the demo of this change, a
// second 「이대로 반영해 줘」 on the same PDF): office_open refused 「여럿 있어요 … card id 로」, and that turn's message carried no card ids to
// give. Oldest first: 원본, 새 판 1, 새 판 2 … — with each card's id and when it came, so the agent can name one again.
// options: lib/browserFiles.js namedFiles' ambiguous options ({name, from, card?, at?, path?}, the newest few); cards: how many cards of that
// name the conversation has (the ambiguous entry's cards — past the few listed, the older ones: the numbers stay those of the whole row)
const SEOUL = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const whenText = (at) => {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return ''
  const p = Object.fromEntries(SEOUL.formatToParts(d).map((x) => [x.type, x.value]))
  return `${p.month}-${p.day} ${p.hour}:${p.minute}`
}
export function versionsOf(options = [], cards = null) {
  const dated = options.filter((o) => o?.at).sort((a, b) => String(a.at).localeCompare(String(b.at)))
  const before = Math.max(0, (Number.isInteger(cards) ? cards : dated.length) - dated.length)
  return [...dated.map((o, i) => ({ ...o, version: i + before === 0 ? L('원본', 'original') : L(`새 판 ${i + before}`, `new version ${i + before}`) })),
    ...options.filter((o) => !o?.at).map((o) => ({ ...o, version: null }))]
}
const versionLine = (o) => [o.card || o.path || o.name, o.version, o.at ? whenText(o.at) : '', o.from].filter(Boolean).join(' · ')

// The conversation's file → {file, editor, msgId, threadId, address}. deps (tests): resolveCaller, namedFiles, openCard
export async function findRoomFile({ user, conv, file }, deps = {}) {
  const name = String(file || '').trim()
  if (!name) refuse(L('열 파일의 이름(file)을 주세요.', 'Give the name of the file to open (file).'))
  const resolveCaller = deps.resolveCaller || (await import('./agentBrowser.js')).resolveCaller
  const caller = await resolveCaller(user.id, conv || null, { email: user.email || '' })
  if (caller?.refused) refuse(L('이 대화는 이 사람의 대화가 아니에요.', "This conversation is not this person's."))
  if (!caller?.threadId) refuse(L('이 대화에는 이음오피스 편집기 패널이 없어요(Process GPT 채팅방). 파일은 office_read_document 로 읽으세요.', 'This conversation has no office panel (a Process GPT chat room). Read the file with office_read_document.'))
  const namedFiles = deps.namedFiles || (await import('./browserFiles.js')).namedFiles
  let got = await namedFiles(user, caller.threadId, [name], { turn: caller.turn || null })
  let picked = null
  if (got.ambiguous?.length) {
    const { options, cards } = got.ambiguous[0]
    const versions = versionsOf(options, cards)
    // the version the person has open beside the chat (the page said which card it opened with the message — lib/agent.js delegate keeps it
    // on the turn as openDoc): 「이대로 반영해 줘」 is about the version on their screen, whichever of the same name it is — looked up by its
    // card, so one older than the few listed is found too
    const open = caller.turn?.openDoc
    const mine = open?.msgId ? await namedFiles(user, caller.threadId, [`card:${open.msgId}`], { turn: caller.turn || null }) : null
    const one = mine?.found?.length === 1 && sameDocName(mine.found[0].name, name) ? mine.found[0] : null
    if (one) {
      got = mine
      const card = `card:${one.src.card}`
      picked = { card, version: versions.find((o) => o.card === card)?.version || null, of: Number.isInteger(cards) ? cards : versions.length }
    } else {
      refuse(L(`이 대화에 '${name}' 파일이 여럿 있어요(같은 이름의 판): ${versions.map(versionLine).join('; ')}. 고칠 판의 card id(card:…)를 file 로 주어 다시 부르세요 — 사람이 다른 판을 말하지 않았으면 가장 최근 판이에요.`,
        `This conversation has several files named '${name}' (versions of one document): ${versions.map(versionLine).join('; ')}. Call again with the card id (card:…) of the version to change as file — the newest one unless the person said otherwise.`))
    }
  }
  const c = got.found?.[0]
  if (!c) refuse(L(`이 대화에서 '${name}' 파일을 찾지 못했어요. 카드에 보이는 파일 이름 그대로(또는 [이 방의 최근 결과물]의 card id) 주세요.`, `No file '${name}' in this conversation. Give the file name as its card shows it (or its card id from [This room's latest outputs]).`))
  // (a file of the room's shared folder opens with that folder's own tool, which keeps its saves in the folder)
  if (c.src?.slug) refuse(L(`'${c.name}' 은 이 방에 연결된 공유 폴더의 파일이에요 — folder_open 에 그 폴더와 경로(${c.src.path})를 주면 편집기에 열려요.`, `'${c.name}' is a file of the room's shared folder — folder_open with that folder and its path (${c.src.path}) opens it in the editor.`))
  if (c.src?.share) refuse(L(`'${c.name}' 은 동료가 공유한 파일이라 여기서 열지 못해요. 그 내용을 고친 새 파일을 만들어 주세요.`, `'${c.name}' was shared by a teammate and is not opened from here. Make a new file with the changes instead.`))
  // (a file this turn wrote: its card comes with the answer — it is in the workroom, edit it there)
  if (!c.src?.card) refuse(L(`'${c.name}' 은 이번 턴에 작업실에 쓴 파일이라 아직 카드가 없어요 — 작업실의 그 파일을 고치세요. 카드는 답과 함께 와요.`, `'${c.name}' was written in the workroom in this turn and has no card yet — edit it there; its card comes with the answer.`))
  const editor = officeEditorOf(c.name)
  if (!editor) refuse(L(`'${c.name}' 은 이음오피스로 여는 문서가 아니에요.`, `'${c.name}' is not a document IeumOffice opens.`))
  // its address as the card opens (whose card it may be, a private card's short signed address, a project file where it is now)
  const openCard = deps.openCard || (await import('./fileCards.js')).openFileCard
  const card = await openCard(user, c.src.card).catch((e) => refuse(L(`'${c.name}' 을 열지 못했어요: ${e.message}`, `'${c.name}' could not be opened: ${e.message}`)))
  const address = /^https?:\/\//i.test(String(card?.url || '')) ? String(card.url) : ''
  if (!address) refuse(L(`'${c.name}' 을 읽을 주소가 없어요.`, `'${c.name}' has no address to read it from.`))
  return { file: c.name, editor, msgId: c.src.card, threadId: caller.threadId, address, ...(picked ? { picked } : {}) }
}

// What the page shows and whether its live session is up. deps: presence(userId) → {file} | null (lib/craftLive.js liveFor), sessions() →
// office-host's open documents [{session_id, file_name, ready}] (office_live_documents — the relay asks with the person's token)
async function waitShown(userId, f, { presence, sessions, waitMs, live }) {
  const until = Date.now() + waitMs
  let shown = false, session = null
  for (;;) {
    if (!shown) shown = sameDocName(presence(userId)?.file, f.file)
    if (live && sessions) {
      const list = await sessions().catch(() => [])
      session = (Array.isArray(list) ? list : []).find((d) => sameDocName(d?.file_name, f.file) && d.ready !== false && d.read_only !== true) || null
      if (session) shown = true
    }
    if ((shown && (!live || session)) || Date.now() >= until) break
    await sleep(STEP_MS)
  }
  return { shown, session }
}

// office_open: the file opened on the person's screen that asked, and the way to edit it → the tool's answer (no file_url · file_name: it
// makes no card of its own — lib/office.js documentFrom). Throws OpenError with words for the agent.
export async function openRoomFile({ user, conv, file }, deps = {}) {
  const f = await findRoomFile({ user, conv, file }, deps)
  ;(deps.emit || emit)(user.id, 'office.open', { threadId: f.threadId, msgId: f.msgId, name: f.file })
  const live = inPlace(f.file)
  // (a new version does not need the editor up: only a short look at whether the page shows it)
  const { shown, session } = await waitShown(user.id, f, { presence: deps.presence || ((id) => liveFor(id, 'ieumoffice')), sessions: deps.sessions || null,
    waitMs: deps.waitMs ?? (live ? OPEN_WAIT_MS : SHOWN_WAIT_MS), live })
  const kind = KIND[f.editor] || '문서'
  const out = { opened: shown, file: f.file, editor: f.editor, edit: live ? 'live' : 'new_version', address: f.address, ...(session ? { session_id: session.session_id } : {}),
    ...(f.picked ? { card: f.picked.card, ...(f.picked.version ? { version: f.picked.version } : {}) } : {}) }
  // (several versions of that name: the one the person has open was taken — said so, so the agent edits that one and not a workroom copy)
  const which = f.picked ? L(`같은 이름의 판이 ${f.picked.of}개라 사람이 지금 열어 둔 판(${[f.picked.version, f.picked.card].filter(Boolean).join(' · ')})을 열었어요 — 이 판의 address 로 고치세요(작업실의 같은 이름 파일은 이 판이 아닐 수 있어요). `,
    `There are ${f.picked.of} versions of that name; the one the person has open (${[f.picked.version, f.picked.card].filter(Boolean).join(', ')}) was opened — change this one, from its address (a workroom file of the same name may be another version). `) : ''
  const notShown = L('사람의 화면이 지금 이 대화를 보고 있지 않아 편집기에 열리지 않았어요. ', "The person's screen is not on this conversation now, so the editor did not open there. ")
  if (live && session) {
    out.next = L(`'${f.file}' 을 사람이 보는 이음오피스 ${kind} 편집기에 열었어요. 이 session_id 로 office_live_read 로 읽고 office_live_* 로 그 화면에서 바로 고치세요(저장은 사람이 해요 — office_live_save 를 부르지 마세요).`,
      `'${f.file}' is open in the person's IeumOffice editor. Read it with office_live_read on this session_id and edit it there with office_live_* (the person saves — do not call office_live_save).`)
  } else if (live) {
    out.next = (shown ? L('편집기는 열렸는데 아직 연결 중이에요 — office_live_documents 로 다시 확인한 뒤 고치세요. ', 'The editor is open but still connecting — check office_live_documents again, then edit. ') : notShown) +
      L(`편집기에서 고칠 수 없으면 같은 이름의 새 판으로 고쳐 두세요: ${newVersionWay(f.file, f.editor)}`, `If it cannot be edited in the editor, keep the change as a new version of the same file: download it from address into your workroom, edit it there and save it under the same name '${f.file}'.`)
  } else {
    out.next = (shown ? L(`'${f.file}' 을 사람 화면의 이음오피스 ${kind} 편집기에 열었어요. `, `'${f.file}' is open in the person's IeumOffice editor. `) : notShown) +
      L(`이 형식은 편집기에서 바로 고치는 도구가 없어요 — 서버(작업실)에서 고쳐 같은 이름의 새 판으로 두세요. ${newVersionWay(f.file, f.editor)}` +
        `그 판은 대화에 파일 카드로 오고, 열린 편집기 위에 「이 판으로 바꾸기」가 떠요. 읽기만 하면 office_read_document 의 file_url 에 address 를 주세요.`,
        `This format has no tools to edit it in the editor — change it on the server (your workroom) and keep it as a new version of the same file: download it from address into your workroom, edit it there and save it under the same name '${f.file}'. ` +
        'The version comes to the chat as a file card and the open editor offers to switch to it. To only read it, give address as file_url to office_read_document.')
  }
  if (which) out.next = which + out.next
  return out
}
export { OpenError }

// Whether this conversation has a document the office tools work on: a file card of an IeumOffice format, or one attached to this message.
// The turn then lists the office tools from its start (mcp/office.js activateOffice) — an agent that opens one with office_open edits it in
// the same turn; tools listed later are not seen by a turn already running. q: lib/supa.js q (tests give theirs)
export async function roomHasOfficeDoc(threadId, files = [], { q = null } = {}) {
  if ((files || []).some((f) => officeEditorOf(f?.name))) return true
  if (!threadId) return false
  const query = q || (await import('./supa.js')).q
  const rows = await query(`select content->>'name' as name from pro_messages where thread_id=$1 and kind='file' order by created_at desc limit 50`, [threadId]).catch(() => [])
  return rows.some((r) => officeEditorOf(r?.name))
}

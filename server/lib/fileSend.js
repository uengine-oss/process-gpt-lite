// 고른 파일을 프로젝트로 — 파일 여러 개를 골라 새 프로젝트로 시작하거나 내 다른 프로젝트로 보낸다(2026-12-11 휴대폰 녹화: 「이 몇 개를 내가
// 선택해가지고 요것만 가지고 새로운 프로젝트를 시작하고 싶을 수가 있어 … 혹은 누구에게 보내고 싶을 수도 있고」 — change
// openspec/changes/file-multi-select, spec file-multi-select · chat-to-project).
//   offerFiles   the files picked (one from a file's menu 「프로젝트로 시작」, many from the selection bar 「새 프로젝트로」) → the confirm card of
//                「프로젝트로 시작」 (lib/chatProject.js offer, its source the files) — nothing is made before its 「만들기」
//   targets      the person's own projects to send to, with the people who read each room (they will see the copies)
//   toProject    the copies into one of them, with a chip over them
//   copyInto     what both do: each file read as opening it does (lib/fileCards.js cardsFor · cardSource — a card the person may not open is
//                neither copied, named nor counted), a private card (a mail's attachment, a page a browser task printed) left out, the bytes
//                put in storage anew (lib/office.js publishBuffer — the way the answer's 「첫 문서」 goes) and a file card in the project's room
//                pointing back at where it came from (fromChat); a file already brought there from the same message is not brought again
// Limits (settings): files a request, one file's size, a request's total; one copy at a time per person and PRO_FILE_SEND_AT_ONCE on this
// server (a 「만들기」 waits its turn, a send is refused with 409 busy); sends a minute per person. Nothing here writes a file's name to the log.
// 글도 (change multi-select-messages — 2026-12-12 「멀티셀렉트에는 파일이외에 생성된 글, 내가 쓴글 모두가 대상이 된다. 그걸 통으로 컨텍스트로 넘겨서
// 프로젝트를 만들거나 전달할 수 있는 것이다」): the ids may name messages in words too (an AI answer, a person's words — lib/pickedWords.js, read
// as reading their room is). They go with the files as one context: the card names them, 「만들기」 · a send put one document of them in the
// chat's order (who wrote each, each file named where it was) into the project's room, the files' copies beside it. The limit of a request
// (PRO_FILE_SEND_MAX_FILES) counts everything picked; the bytes' limits are the files'.
import crypto from 'node:crypto'
import { q } from './supa.js'
import { L } from './lang.js'
import { addMessage, getThread, mainThread } from './store.js'
import * as PW from './pickedWords.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MB = 1024 * 1024
const fail = (status, message, code, extra = {}) => Object.assign(new Error(message), { status, ...(code ? { code } : {}), ...extra })
const num = (v, d) => (Number(v) > 0 ? Number(v) : d)
// (read each time: a test's server sets them, an operator changes them with a restart)
export const limits = () => ({
  files: num(process.env.PRO_FILE_SEND_MAX_FILES, 20),
  fileMb: num(process.env.PRO_FILE_SEND_FILE_MB, 50),
  totalMb: num(process.env.PRO_FILE_SEND_TOTAL_MB, 200),
  atOnce: num(process.env.PRO_FILE_SEND_AT_ONCE, 2),
  perMin: num(process.env.PRO_FILE_SEND_PER_MIN, 10),
})
const mbText = (n) => `${(n / MB).toFixed(n < 10 * MB ? 1 : 0)} MB`

// ---------- pure ----------
// the ids asked for: UUIDs only, each once, in the order given → [] when none; over the limit → 413 too-many
export function idsOf(raw, max = limits().files) {
  const ids = [...new Set((Array.isArray(raw) ? raw : []).map((x) => String(x || '').toLowerCase()).filter((x) => UUID.test(x)))]
  if (ids.length > max) throw fail(413, L(`한 번에 ${max}개까지 보낼 수 있어요. 나눠서 보내 주세요.`, `You can send up to ${max} items at once. Send them in parts.`), 'too-many')
  return ids
}
// one key for a set of files, whatever their order (the card still open for the same files is that card)
export const filesKey = (ids) => crypto.createHash('sha1').update([...ids].map(String).map((x) => x.toLowerCase()).sort().join(',')).digest('hex').slice(0, 16)
// a card that may go into a project: a file card that is not private, with somewhere its content is
export const copyable = (row) => {
  const c = row?.content || {}
  return row?.kind === 'file' && !c.private && !!(c.url || c.path || c.projectFile || c.filing?.filed)
}
// what to bring, in order: [{row, why}] — why null (bring it), 'private', 'already'
export function plan(rows, already = new Set()) {
  return rows.map((row) => ({ row, why: row?.content?.private ? 'private' : already.has(String(row.id).toLowerCase()) ? 'already' : !copyable(row) ? 'gone' : null }))
}
export const whyText = (why) => ({
  private: L('비공개 파일은 프로젝트로 보낼 수 없어요', "Private files can't go to a project"),
  already: L('이미 그 프로젝트에 있어요', 'Already in that project'),
  gone: L('지금은 읽을 수 없어요(지워졌거나 옮겨졌어요)', "Can't be read now (deleted or moved)"),
  'too-big': L('파일이 커서 넣지 못했어요', 'Too large to bring'),
  busy: L('차례를 기다리다 넣지 못했어요', "Couldn't get a turn to bring it"),
}[why] || why)

// ---------- turns ----------
// one copy at a time per person on this server, and PRO_FILE_SEND_AT_ONCE copies on it — wait: how long a 「만들기」 waits for a turn (a send
// does not wait: 409 busy). → release()
const going = new Set()
let active = 0
const waiting = []
export const busyNow = () => ({ active, people: going.size, waiting: waiting.length })
export async function turn(user, { wait = 0 } = {}) {
  const me = String(user?.id || '')
  const free = () => !going.has(me) && active < limits().atOnce
  if (!free()) {
    if (!wait) {
      throw going.has(me)
        ? fail(409, L('앞의 파일 보내기가 아직 끝나지 않았어요. 끝난 뒤 다시 해 주세요.', 'Your previous send is still going. Try again once it is done.'), 'busy')
        : fail(409, L('지금 파일을 보내는 사람이 많아요. 잠시 후 다시 해 주세요.', 'Many files are being sent right now. Please try again in a moment.'), 'busy')
    }
    const until = Date.now() + wait
    while (!free()) {
      if (Date.now() > until) throw fail(409, L('파일을 넣을 차례가 오지 않았어요. 잠시 후 다시 해 주세요.', "Couldn't get a turn to bring the files. Please try again in a moment."), 'busy')
      await new Promise((ok) => { waiting.push(ok); setTimeout(ok, 500) })
    }
  }
  going.add(me)
  active++
  let done = false
  return () => {
    if (done) return
    done = true
    going.delete(me)
    active--
    const next = waiting.splice(0)
    for (const ok of next) ok()
  }
}
const sent = new Map()
function budget(userId, n = limits().perMin, ms = 60_000) {
  const now = Date.now()
  const list = (sent.get(String(userId)) || []).filter((t) => now - t < ms)
  if (list.length >= n) throw fail(429, L('잠시 후에 다시 보내 주세요.', 'Please send again in a moment.'), 'rate')
  list.push(now)
  sent.set(String(userId), list)
}

// ---------- reading ----------
// the cards of these ids the person may open (as opening them checks), in the order asked — the others are not there
async function readable(user, ids) {
  const FC = await import('./fileCards.js')
  const rows = await FC.cardsFor(user, ids)
  return ids.map((id) => rows.get(id)).filter(Boolean)
}
// the picked ids the person may read: the file cards (as opening them checks) and the messages in words (as reading their room — lib/pickedWords.js),
// each in the order asked → {rows (files), words}
async function readPicked(user, ids) {
  const [rows, said] = await Promise.all([readable(user, ids), PW.wordsFor(user, ids)])
  return { rows, words: ids.map((id) => said.get(id)).filter(Boolean) }
}
// where each card's bytes are and how many (as a download reads them — lib/artifactsZip.js), null when it cannot be read now
async function sourceOf(user, row) {
  const FC = await import('./fileCards.js')
  const AZ = await import('./artifactsZip.js')
  const src = await FC.cardSource(user, row).catch(() => null)
  const size = src ? await AZ.sizeOf(src).catch(() => null) : null
  return size == null ? null : { src, size }
}
async function bytesOf(src, size) {
  const AZ = await import('./artifactsZip.js')
  const parts = []
  let n = 0
  for await (const c of await AZ.openOf(src, size)) { n += c.length; parts.push(Buffer.from(c)) }
  return Buffer.concat(parts, n)
}
// the original messages already brought into this project (the same file sent again, a 「만들기」 taken over)
async function broughtInto(projectId) {
  const rows = await q(`select content->'fromChat'->>'messageId' as id from pro_messages where thread_id=$1 and kind='file' and content ? 'fromChat'`, [projectId])
  return new Set(rows.map((r) => String(r.id || '').toLowerCase()).filter(Boolean))
}
// the cards to bring with their sources and sizes: {items: [{row, src, size}], skipped: [{id, name, why}]}; a file over one file's limit is
// left out (too-big); total: the request's limit — over it, 'refuse' (413, nothing brought) or 'cut' (the rest left out — a 「만들기」)
export async function measure(user, rows, { already = new Set(), total = 'refuse' } = {}) {
  const { fileMb, totalMb } = limits()
  const items = []
  const skipped = []
  let sum = 0
  for (const { row, why } of plan(rows, already)) {
    const name = String(row.content?.name || '')
    if (why) { skipped.push({ id: String(row.id), name, why }); continue }
    const s = await sourceOf(user, row)
    if (!s) { skipped.push({ id: String(row.id), name, why: 'gone' }); continue }
    if (s.size > fileMb * MB) { skipped.push({ id: String(row.id), name, why: 'too-big', size: s.size }); continue }
    if (sum + s.size > totalMb * MB) {
      if (total === 'refuse') {
        throw fail(413, L(`고른 파일이 모두 ${mbText(sum + s.size)} 넘게 커서 한 번에 보낼 수 있는 크기(${totalMb} MB)를 넘었어요. 나눠서 보내 주세요.`,
          `The files come to more than ${mbText(sum + s.size)}, over what can be sent at once (${totalMb} MB). Send them in parts.`), 'too-big')
      }
      skipped.push({ id: String(row.id), name, why: 'too-big', size: s.size })
      continue
    }
    sum += s.size
    items.push({ row, ...s })
  }
  return { items, skipped, bytes: sum }
}
// The copies into a project's room, one file at a time (at most one file's bytes in memory: PRO_FILE_SEND_FILE_MB). step: called before each
// card goes in (a 「만들기」 keeps its claim — lib/chatProject.js); deps.publish: the bytes into storage (tests). → [{id, name, messageId}]
export async function copyInto(user, projectId, items, { step = null, deps = {} } = {}) {
  const publish = deps.publish || (await import('./office.js')).publishBuffer
  const out = []
  for (const { row, src, size } of items) {
    const c = row.content || {}
    const name = String(c.name || 'file')
    const buf = await bytesOf(src, size)
    const pub = await publish(user.id, name, buf)
    if (step) await step()
    const card = await addMessage(user.id, projectId, 'agent', 'file', {
      name, url: pub.url, ...(c.type ? { type: c.type } : {}),
      fromChat: { threadId: String(row.thread_id), messageId: String(row.id), ...(c.conv ? { conversationId: String(c.conv) } : c.context?.conversationId ? { conversationId: String(c.context.conversationId) } : {}) },
    })
    out.push({ id: String(row.id), name, messageId: card.id })
  }
  return out
}

// ---------- a new project ----------
// POST /api/files/project-offer {ids, threadId} → {offer, skipped}: the confirm card in the room on screen when it is the person's own (the
// chat, their project), else in their chat. The files are named on the card; their bytes are read only at 「만들기」.
export async function offerFiles(user, { ids: raw, threadId = null } = {}, deps = {}) {
  const ids = idsOf(raw)
  if (!ids.length) throw fail(400, L('프로젝트로 시작할 파일을 골라 주세요.', 'Choose the files to start a project with.'))
  const { rows, words } = await readPicked(user, ids)
  if (!rows.length && !words.length) throw fail(404, L('파일을 찾지 못했어요.', "I couldn't find the files."))
  const picks = plan(rows)
  const ok = picks.filter((x) => !x.why).map((x) => x.row)
  const skipped = picks.filter((x) => x.why).map((x) => ({ id: String(x.row.id), name: String(x.row.content?.name || ''), why: x.why }))
  // (a private message — its person's only — never goes where others read: as a private file)
  const said = words.filter((r) => !r.content?.private)
  for (const r of words) if (r.content?.private) skipped.push({ id: String(r.id), name: PW.firstLine(r, 40), why: 'private' })
  if (!ok.length && !said.length) {
    throw fail(400, skipped.every((x) => x.why === 'private') ? (rows.length ? L('비공개 파일은 프로젝트로 보낼 수 없어요.', "Private files can't go to a project.") : L('비공개 글은 프로젝트로 보낼 수 없어요.', "Private messages can't go to a project."))
      : L('프로젝트로 가져갈 수 있는 파일이 없어요.', 'None of these files can go to a project.'), 'none', { skipped })
  }
  const own = threadId && UUID.test(String(threadId)) ? await getThread(user.id, String(threadId)) : null
  const t = own && (own.kind === 'chat' || own.kind === 'project') ? own : await mainThread(user.id)
  const byTime = (a, b) => PW.timeOf(a.created_at) - PW.timeOf(b.created_at)
  const list = [...ok].sort(byTime)
  const wordsList = [...said].sort(byTime)
  const all = [...list, ...wordsList].sort(byTime)
  const newest = all[all.length - 1]
  const CP = await import('./chatProject.js')
  const { lineChars } = (await CP.projectSkill()).rules
  const offer = await CP.offer(user, { threadId: t.id, via: 'files', files: {
    list: list.map((r) => ({ messageId: String(r.id), name: String(r.content?.name || '') })),
    // the words picked, in the chat's order: who wrote each and its first line (the card) — and its words for the card's model only (cut)
    words: wordsList.map((r) => ({ messageId: String(r.id), role: r.role, by: PW.authorOf(r, { ownerName: r.owner_name }), line: PW.firstLine(r, 80), text: PW.wordsOf(r).slice(0, lineChars) })),
    key: filesKey(all.map((r) => r.id)),
    title: PW.titleOf(wordsList),
    // (the conversation it is about: the newest picked one's, when it is in this room)
    newest: String(newest.thread_id) === String(t.id) ? String(newest.id) : null,
  } }, deps)
  return { offer, skipped }
}

// ---------- another project ----------
// GET /api/files/project-targets → {projects: [{id, title, updated_at, people: [{id, name, state}]}]} — the person's own projects (newest
// first, 60 at most); people: the others who read its room (accepted, or invited and not yet answered — lib/projectMembers.js), who will see
// the copies there
export async function targets(user) {
  const rows = await q(`select id, title, updated_at from pro_threads where user_id=$1 and kind='project' order by updated_at desc limit 60`, [user.id])
  const PM = await import('./projectMembers.js')
  const room = rows.length ? await PM.roomPeople(rows.map((r) => r.id)) : new Map()
  return { projects: rows.map((r) => ({ id: String(r.id), title: r.title || '', updated_at: r.updated_at, people: (room.get(String(r.id)) || []).filter((p) => String(p.id) !== String(user.id)) })) }
}
// POST /api/files/to-project {ids, project, membersOk} → {project: {id, title}, copied: [names], skipped: [{name, why}]}
//   400 none chosen · 404 not the person's project, or no file of theirs · 409 confirm_members {members} (others read the room and the request
//   did not say it saw them) · 413 too-many · too-big · 409 busy · 429
export async function toProject(user, { ids: raw, project, membersOk = false } = {}, deps = {}) {
  const ids = idsOf(raw)
  if (!ids.length) throw fail(400, L('보낼 파일을 골라 주세요.', 'Choose the files to send.'))
  const [p] = UUID.test(String(project || '')) ? await q(`select id, title from pro_threads where id=$1 and user_id=$2 and kind='project'`, [String(project), user.id]) : []
  if (!p) throw fail(404, L('프로젝트를 찾지 못했어요.', "I couldn't find that project."))
  const PM = await import('./projectMembers.js')
  const people = ((await PM.roomPeople([p.id])).get(String(p.id)) || []).filter((x) => String(x.id) !== String(user.id))
  if (people.length && membersOk !== true) {
    throw fail(409, L('이 프로젝트를 함께 보는 사람도 이 파일을 보게 돼요. 확인해 주세요.', 'The people in this project will see these files too. Please confirm.'), 'confirm_members',
      { members: people.map((x) => ({ id: String(x.id), name: x.name, state: x.state })) })
  }
  budget(user.id)
  const { rows, words } = await readPicked(user, ids)
  if (!rows.length && !words.length) throw fail(404, L('파일을 찾지 못했어요.', "I couldn't find the files."))
  // (a turn of the copies' places only when there are files to copy — words go as one document, no bytes read)
  const release = rows.length ? await turn(user) : () => {}
  try {
    const { items, skipped } = await measure(user, rows, { already: await broughtInto(p.id), total: 'refuse' })
    // the words: a private one is not sent, one already brought into this project (a document of picked words there) not again
    const before = words.length ? await PW.wordsBrought(p.id) : new Set()
    const said = []
    for (const r of words) {
      const why = r.content?.private ? 'private' : before.has(String(r.id).toLowerCase()) ? 'already' : null
      if (why) skipped.push({ id: String(r.id), name: PW.firstLine(r, 40), why })
      else said.push(r)
    }
    let copied = []
    let doc = null
    if (items.length || said.length) {
      // (where they came from, over them — the chat's conversation, or the project they were in: the first picked in the chat's order)
      const order = PW.inOrder([...said.map((r) => ({ at: r.created_at, words: r })), ...items.map((x) => ({ at: x.row.created_at, file: { name: String(x.row.content?.name || '') }, row: x.row }))])
      const first = order[0].words || order[0].row
      const [from] = await q('select id, kind, title, user_id from pro_threads where id=$1', [first.thread_id])
      const n = items.length
      const what = PW.whatText(said.length, n)
      const counts = { filesIn: { count: n }, ...(said.length ? { wordsIn: { count: said.length } } : {}) }
      const conv = first.content?.context?.conversationId || first.content?.conv || null
      // (a project of someone else's — the person only takes part in it: its name is not told to the people of this room)
      const own = from && String(from.user_id) === String(user.id)
      await addMessage(user.id, p.id, 'agent', 'chip', from?.kind === 'project' && own
        ? { icon: 'folder', text: L(`「${String(from.title || '').slice(0, 40)}」에서 ${what}를 가져왔어요`, `Brought ${what} from "${String(from.title || '').slice(0, 40)}"`), project: { id: String(from.id), title: from.title || '' }, ...counts }
        : from?.kind === 'project'
          ? { icon: 'folder', text: L(`다른 프로젝트에서 ${what}를 가져왔어요`, `Brought ${what} from another project`), ...counts }
          : { icon: 'chat', text: L(`채팅에서 ${what}를 가져왔어요`, `Brought ${what} from the chat`), fromChat: { threadId: String(first.thread_id), messageId: String(first.id), ...(conv ? { conversationId: String(conv) } : {}) }, ...counts })
      // the words first, as one document in the chat's order (each file named where it was), then the files' copies
      if (said.length) doc = await PW.intoProject(user, p.id, order, { title: PW.titleOf(said), conversationId: conv, deps })
      copied = await copyInto(user, p.id, items, { deps })
    }
    console.log(`[file-send] to project ${String(p.id).slice(0, 8)}: ${copied.length} copied, ${said.length} message(s) in ${doc ? 'one document' : 'none'}, ${skipped.length} left out (${skipped.map((s) => s.why).join(',') || '-'})`)
    return { project: { id: String(p.id), title: p.title || '' }, copied: copied.map((x) => x.name), words: doc ? said.length : 0, ...(doc ? { doc: { messageId: doc.id, name: doc.content?.name } } : {}),
      skipped: skipped.map(({ name, why }) => ({ name, why, text: whyText(why) })) }
  } finally { release() }
}

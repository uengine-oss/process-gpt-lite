// 대화로 공유 폴더를 만들고 파일을 넣기 (2026-11-30 사용자, 운영 채팅 화면: 폴더를 만들어 파일을 옮겨 달라는 요청에 에이전트가 「공유 폴더에
// 만들 수 있는지 확인」에서 멈춤 — 「일단 대화로 폴더를 생성하는 기능이 안되는거 같고... 브라우저를 통하여 다운로드받은 자료를 유통하는 경로가
// 없는거 같다」).
// The agent's two tools at /mcp/folders (mcp/folders.js folder_create · folder_put), with the caller's JWT:
//   folder_create  a managed shared folder, the caller its owner (folders/service.js createFolder — the same as the 폴더 screen's 「새 폴더」)
//   folder_put     files of this conversation into a shared folder the caller edits (or a new one), through the folder's own upload
//                  (folders/filing.js putMany → service.js uploadMany: one commit in the caller's name, secrets · .gitignore · case clashes
//                  refused):
//                    files            names of this conversation's files: what the person posted, what the agent made (its cards, and
//                                     what this turn wrote so far), what a browser task downloaded (its file cards), files a teammate
//                                     shared, files of the folder the room is linked to — looked up by identity only (browserFiles.js
//                                     namedFiles), never by meaning
//                    room_paths       files or folders of this conversation's own folder (/workspace/.bpmn/<room> — the agent's 산출물):
//                                     a folder brings everything under it, its sub-folders kept
//                    mail_attachments attachments of the caller's own mails that the person pointed at in this conversation
// Both only while the person is there: on a live answer to their own typed message (or their request still waiting for one) — never a
// routine, a scheduled run or a turn the server composed. The folder is named exactly (its name or slug): a near name is offered, never
// taken. Nothing is moved out of the conversation: the files stay where they were.
// Which conversation: the call's X-Conversation-Id when it has one (agentBrowser.js resolveCaller — never someone else's), else the one live
// answer of this person's (none, or two at once: refused).
import fs from 'node:fs'
import path from 'node:path'
import { L } from './lang.js'
import { roomOf, slug } from './provenance.js'
import { signedIn } from './people.js'
import { q } from './supa.js'

export const PUT_LIMITS = { files: 200, fileBytes: 50 * 1024 * 1024, totalBytes: 200 * 1024 * 1024, names: 50, mails: 20, skippedShown: 30 }
const NAMED_AT_ONCE = 10 // browserFiles.js MAX_NAMED: names are looked up ten at a time
const cut = (s, n = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const fail = (message, code, extra = {}) => Object.assign(new Error(message), { status: 400, code, ...extra })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const nfc = (s) => String(s ?? '').normalize('NFC').trim()

const real = {
  who: async (userId, conv, email) => (await import('./agentBrowser.js')).resolveCaller(userId, conv, { email }),
  live: async (userId) => (await import('./mailOut.js')).callingTurn(String(userId), null),
  attended: async (turn) => (await import('./agentBrowser.js')).attendedBy(turn),
  files: async (user, threadId, names, o) => (await import('./browserFiles.js')).namedFiles(user, threadId, names, o),
  copy: async (f, userId) => (await import('./browser.js')).localCopy(f, userId),
  thread: async (userId, threadId) => (await q('select conversation_id from pro_threads where id=$1 and user_id=$2', [threadId, userId]))[0] || null,
  pointedMail: async (userId, threadId, actionId) => (await q(`select 1 from pro_messages m join pro_threads t on t.id=m.thread_id
      where m.thread_id=$1 and t.user_id=$2 and m.role='user'
        and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(m.content->'refs')='array' then m.content->'refs' else '[]'::jsonb end) r
                    where r->>'actionId'=$3) limit 1`, [threadId, userId, actionId])).length > 0,
  roomFiles: async (dir) => (await import('./roomStore.js')).roomFiles(dir),
  roomObject: async (dir, key) => (await import('./roomStore.js')).roomObject(dir, key),
  hostPath: async (dir) => (await import('./missions.js')).workspaceHostPath(dir),
  put: async (...a) => (await import('./folders/filing.js')).putMany(...a),
  target: async (...a) => (await import('./folders/filing.js')).targetFolder(...a),
  find: async (user, key) => findFolder(user, key),
  author: async (user) => ({ id: user.id, email: user.email || '', name: (await signedIn(user).catch(() => null))?.name || user.email || '' }),
  // a folder from a GitHub address (folders/gitImport.js — the same as 「새 폴더」's 「GitHub 주소」)
  github: async (...a) => (await import('./folders/gitImport.js')).startImport(...a),
}

// a folder this person edits, by its exact slug or name → {slug, name}. A near name (one holding the other) is never taken for a write:
// it is offered, and the agent asks or calls again with the exact one.
async function findFolder(user, key) {
  const S = await import('./folders/service.js')
  const k = nfc(key)
  const editRoles = Object.keys(S.RANK).filter((r) => S.RANK[r] >= S.RANK.editor)
  const mine = await q(`select f.slug, f.name from pro_folders f join pro_folder_members m on m.folder_id=f.id and m.principal_type='user' and m.principal_id=$2
                        where f.tenant_id=$1 and f.kind='managed' and m.role = any($3) and ${S.notTrashed('f')} order by f.updated_at desc nulls last limit 500`,
  [(await import('../config.js')).config.tenantId, String(user.id), editRoles])
  const exact = mine.find((x) => x.slug === k || nfc(x.name) === k)
  if (exact) return exact
  const near = mine.filter((x) => k && (nfc(x.name).includes(k) || k.includes(nfc(x.name)))).slice(0, 10)
  throw fail(near.length
    ? L(`편집할 수 있는 지식 가운데 이름이 정확히 '${cut(k)}' 인 것이 없어요. 비슷한 지식이 있어요 — 사람에게 어느 지식인지 확인하고 그 이름 그대로 다시 부르거나, 새로 만들려면 new_folder 에 그 이름을 주세요.`,
      `No knowledge you can edit is named exactly '${cut(k)}'. Similar knowledge items exist — ask the person which one and call again with its exact name, or give the name as new_folder to make it.`)
    : L(`편집할 수 있는 지식 가운데 '${cut(k)}' 이(가) 없어요. 새로 만들려면 new_folder 에 그 이름을 주세요.`, `No knowledge you can edit is called '${cut(k)}'. To make it, give its name as new_folder.`),
  'folder_not_found', near.length ? { folders: near.map((x) => ({ name: x.name, slug: x.slug })) } : {})
}

// The conversation the call is for, with the person there: → {threadId, turn, conv}. Refused (thrown) when it is not this person's, when
// nobody's own words are being answered, or when two of their answers run at once with no conversation named.
// read: only reading a file of the conversation (chat_file_read — lib/chatFileRead.js): the conversation must still be this person's, but
// a run nobody is watching (a routine, a schedule) may read its own room's files too — nothing is made or moved
async function caller(user, ctx, d, { read = false } = {}) {
  let who
  if (ctx.conv) who = await d.who(user.id, ctx.conv, user.email || '')
  else {
    let turn = null
    try { turn = await d.live(user.id) } catch {
      throw fail(L('지금 답하는 대화가 둘이라 어느 대화의 파일인지 알 수 없어요. 대화 하나에서 다시 요청해 주세요.', "Two of this person's conversations are being answered at once, so it can't be told whose files these are. Ask again in one conversation."), 'folder_two_chats')
    }
    who = turn?.agent && turn.threadId ? { threadId: turn.threadId, turn, how: 'turn' } : { threadId: null, turn: null }
  }
  if (who?.refused || !who?.threadId) throw fail(L('이 대화의 파일을 찾을 수 없어요(Process GPT Lite 의 채팅이 아니에요).', "This conversation's files can't be looked up (it is not a chat in Process GPT Lite)."), 'folder_no_chat')
  const there = read || (who.turn ? await d.attended(who.turn) : !!who.request)
  if (!there) throw fail(L('지식에는 사람이 이 대화에서 직접 요청한 답에서만 만들고 넣어요(예약 · 루틴 실행에서는 하지 않아요).', 'Knowledge items are made and filled only in an answer to what the person asked in this conversation (not from a schedule or a routine).'), 'folder_not_asked')
  // (the room is the conversation's own: the one the call named, else the turn's, else the thread's)
  const raw = ctx.conv || who.turn?.conv || (await d.thread(user.id, who.threadId))?.conversation_id || null
  const conv = raw && !/^[.]*$/.test(slug(raw)) ? String(raw) : null
  return { threadId: who.threadId, turn: who.turn || null, conv, room: conv ? roomOf(conv) : null }
}

// the conversation a call is for, with the real lookups unless a test gives its own (lib/chatFileRead.js)
export const callerOf = (user, ctx = {}, deps = {}, o = {}) => caller(user, ctx, { ...real, ...deps }, o)

// folder_create → {folder: {name, slug}, made} — a folder of that name I already edit is given back as it is (made: false)
// github: a GitHub address — the folder is made from that repository (its name and description from it unless given), its files coming
// behind it (importing: true — the folder's screen shows them come)
export async function createFolder(user, { name, description = '', github = '' } = {}, ctx = {}, deps = {}) {
  const d = { ...real, ...deps }
  if (!String(name || '').trim() && !String(github || '').trim()) throw fail(L('지식 이름(name)을 주세요.', 'Give the knowledge a name.'), 'folder_bad_call')
  await caller(user, ctx, d)
  const me = await d.author(user)
  if (String(github || '').trim()) {
    // (no choice to make in a chat: 「내용을 보고 정하기」 — the first content decides whether it is a knowledge, a skill or a work kit, and the
    // folder's screen and notice say what it became: openspec/changes/knowledge-types)
    const f = await d.github(me, { url: String(github), name: String(name || '').trim(), description: String(description || '').trim(), type: 'auto' })
    const o = f.settings?.origin || {}
    console.log(`[chat-folders] github user=${String(user.id).slice(0, 8)} repo=${o.full}`)
    return { folder: { name: f.name, slug: f.slug }, made: true, importing: true, from: { repository: o.full, branch: o.branch, address: o.web }, url: `/folders/${f.slug}`,
      type: 'auto', note: L('가져온 내용을 보고 지식 · 스킬 · 업무 키트 가운데 유형을 정해요 — 가져오기가 끝나면 그 지식 화면에서 결과를 알려 줘요. 사람은 등록한 뒤에도 유형을 바꿀 수 있어요.',
        'Its type — knowledge, skill or work kit — is decided from what comes in; the knowledge screen says what it became once the import ends. The person can change the type afterwards too.') }
  }
  const { folder, made } = await d.target(me, { newFolder: String(name), why: '' })
  if (made && String(description || '').trim()) {
    await q('update pro_folders set description=$2 where id=$1', [folder.id, cut(description, 300)]).catch((e) => console.warn('[chat-folders] description', e.message))
  }
  console.log(`[chat-folders] create user=${String(user.id).slice(0, 8)} made=${made}`)
  return { folder: { name: folder.name, slug: folder.slug }, made, url: `/folders/${folder.slug}` }
}

// A path inside this conversation's room folder, relative to it: '/workspace/.bpmn/<room>/a/b' · 'a/b' → 'a/b'; another room's, '..' or
// anything outside → null. '' is the room folder itself.
export function roomRel(room, p) {
  let s = String(p ?? '').trim().replace(/\\/g, '/')
  if (!room) return null
  if (s.startsWith('/')) {
    s = path.posix.normalize(s)
    if (s === room || s === `${room}/`) return ''
    if (!s.startsWith(`${room}/`)) return null
    s = s.slice(room.length + 1)
  }
  const parts = s.split('/').filter((x) => x && x !== '.')
  if (parts.some((x) => x === '..')) return null
  return parts.join('/')
}

// the files of the room under rel (a file, or a folder with everything under it) → [{rel (under the given folder), name, size, read()}]:
// the copy kept in storage (the agent's own pods), and this server's own workspace when the agent shares its disk (local · Docker) —
// newer there while the agent's turn goes on. At most `max` of them.
async function roomEntries(room, rel, d, max) {
  const out = new Map()
  const base = rel ? rel.replace(/\/+$/, '') : ''
  // (where the asked one sits: a folder's files keep their place under it, a file goes in by its own name)
  const under = (full) => (full === base ? path.posix.basename(full) : base ? full.slice(base.length + 1) : full)
  const inside = (full) => !base || full === base || full.startsWith(`${base}/`)
  for (const f of await d.roomFiles(room, { under: base }).catch((e) => { console.warn('[chat-folders] room list', cut(e.message)); return [] })) {
    if (!inside(f.rel)) continue
    out.set(f.rel, { rel: under(f.rel), name: path.posix.basename(f.rel), size: f.size || 0, read: () => d.roomObject(room, f.key) })
    if (out.size >= max) break
  }
  const top = await d.hostPath(room).catch(() => null)
  const realTop = top && await fs.promises.realpath(top).catch(() => null)
  if (realTop) {
    const readInside = (full) => async () => {
      const rp = await fs.promises.realpath(full).catch(() => null)
      return rp && rp.startsWith(realTop + path.sep) ? fs.promises.readFile(rp) : null
    }
    const start = path.join(realTop, ...(base ? base.split('/') : []))
    const walk = async (dir, depth = 0) => {
      if (depth > 12) return
      for (const e of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        if (e.name.startsWith('.git') || e.isSymbolicLink()) continue
        const full = path.join(dir, e.name)
        if (e.isDirectory()) await walk(full, depth + 1)
        else if (e.isFile()) {
          const r = path.relative(realTop, full).split(path.sep).join('/')
          if (r.startsWith('..') || !inside(r)) continue
          // (past max only a newer copy of a file already listed takes its place)
          if (out.size >= max && !out.has(r)) continue
          const st = await fs.promises.stat(full).catch(() => null)
          out.set(r, { rel: under(r), name: e.name, size: st?.size || 0, read: readInside(full) })
        }
      }
    }
    const st = await fs.promises.lstat(start).catch(() => null)
    if (st?.isDirectory()) await walk(start)
    else if (st?.isFile() && base) out.set(base, { rel: path.posix.basename(base), name: path.posix.basename(base), size: st.size, read: readInside(start) })
  }
  return [...out.values()].sort((a, b) => a.rel.localeCompare(b.rel))
}

// A file the turn wrote in its workspace: under /workspace, never a person's uploads there, and in the room folders only this
// conversation's own (the path as the file system reads it — '//' and '.' folded first)
export function ownRoomPath(c, room) {
  if (c?.from !== 'artifact') return true
  const p = path.posix.normalize(String(c?.src?.path || ''))
  if (!p.startsWith('/workspace/') || p.split('/').includes('..') || p.startsWith('/workspace/uploads/')) return false
  if (!p.startsWith('/workspace/.bpmn/')) return true
  return !!room && p.startsWith(`${room}/`)
}

// folder_put → { folder: {name, slug}, made, placed: [{name, path, already}], skipped: [{name, why}], url }
export async function putFiles(user, args = {}, ctx = {}, deps = {}) {
  const d = { ...real, ...deps }
  const names = [...new Set((Array.isArray(args.files) ? args.files : []).map(String).map((s) => s.trim()).filter(Boolean))]
  const rooms = (Array.isArray(args.room_paths) ? args.room_paths : []).map(String).filter((s) => s.trim())
  const mails = (Array.isArray(args.mail_attachments) ? args.mail_attachments : []).filter((m) => m && typeof m === 'object')
  const into = String(args.into || '').trim()
  const target = String(args.folder || '').trim(), fresh = String(args.new_folder || '').trim()
  if (!!target === !!fresh) throw fail(L('folder(있는 지식) 와 new_folder(새로 만들 지식 이름) 가운데 하나만 주세요.', 'Give exactly one of folder (an existing knowledge item) and new_folder (the name of a knowledge item to make).'), 'folder_bad_call')
  if (!names.length && !rooms.length && !mails.length) throw fail(L('넣을 파일을 files · room_paths · mail_attachments 가운데 하나 이상으로 주세요.', 'Name what to put in with files, room_paths or mail_attachments.'), 'folder_bad_call')
  if (names.length > PUT_LIMITS.names || mails.length > PUT_LIMITS.mails) throw fail(L(`한 번에 파일 이름은 ${PUT_LIMITS.names}개, 메일 첨부는 ${PUT_LIMITS.mails}개까지예요. 나눠서 부르세요.`, `At most ${PUT_LIMITS.names} file names and ${PUT_LIMITS.mails} mail attachments a call. Split it.`), 'folder_too_many')
  const at = await caller(user, ctx, d)
  // (the folder before anything is read: a folder named but not mine to edit reads nothing)
  const me = await d.author(user)
  const slug = target ? (await d.find(me, target)).slug : ''

  const items = [], skipped = []
  let total = 0
  const full = () => items.length >= PUT_LIMITS.files || total >= PUT_LIMITS.totalBytes
  const room = (name, why) => skipped.push({ name, why })
  const add = (it, size = 0) => {
    if (items.length >= PUT_LIMITS.files) return room(it.name, L(`한 번에 ${PUT_LIMITS.files}개까지`, `at most ${PUT_LIMITS.files} a call`))
    if (size > PUT_LIMITS.fileBytes) return room(it.name, L('50MB 보다 커요', 'over 50 MB'))
    if (total + size > PUT_LIMITS.totalBytes) return room(it.name, L('한 번에 넣을 수 있는 크기(200MB)를 넘어요', 'over the 200 MB a call takes'))
    total += size; items.push(it)
  }

  // files of the conversation, by name (ten at a time, as the lookup takes them)
  for (let i = 0; i < names.length; i += NAMED_AT_ONCE) {
    const named = await d.files({ id: user.id }, at.threadId, names.slice(i, i + NAMED_AT_ONCE), { turn: at.turn })
    for (const n of [...(named.missing || []), ...(named.dropped || [])]) room(n, L('이 대화에서 그 이름의 파일을 찾지 못했어요', 'no file of that name in this conversation'))
    for (const a of named.ambiguous || []) skipped.push({ name: a.name, why: L('그 이름의 파일이 여럿이에요 — 경로로 하나를 고르세요', 'several files have that name — pick one by its path'), options: a.options })
    for (const c of named.found || []) {
      if (c.size > PUT_LIMITS.fileBytes) { room(c.name, L('50MB 보다 커요', 'over 50 MB')); continue }
      if (c.src?.card && UUID.test(String(c.src.card))) add({ name: c.name, ref: { messageId: String(c.src.card) } }, c.size || 0)
      else if (c.src?.share) add({ name: c.name, ref: { shareId: String(c.src.share) } }, c.size || 0)
      else if (c.src?.slug && c.src?.path) add({ name: c.name, ref: { folderFile: { slug: c.src.slug, path: c.src.path } } }, c.size || 0)
      else if (c.from === 'artifact' && c.src?.path) {
        if (!ownRoomPath(c, at.room)) { room(c.name, L('이 대화의 파일이 아니에요', 'not a file of this conversation')); continue }
        const { asTaskFile } = await import('./browserFiles.js')
        let copy = null
        try {
          copy = await d.copy({ ...asTaskFile(c), origin: 'agent' }, user.id)
          const st = await fs.promises.stat(copy.file)
          if (st.size > PUT_LIMITS.fileBytes) { room(c.name, L('50MB 보다 커요', 'over 50 MB')); continue }
          const buf = await fs.promises.readFile(copy.file)
          add({ name: c.name, ref: { bytes: { name: c.name, buf, source: L(`출처: 대화에서 에이전트가 만든 파일 ${c.src.path}`, `Source: a file the agent made in the conversation ${c.src.path}`) } } }, buf.length)
        } catch (e) {
          console.warn('[chat-folders] turn file', cut(e.message, 120))
          room(c.name, L('이번 답에서 방금 만든 파일이라 아직 가져오지 못했어요 — 답을 마친 뒤 다시 부르세요', 'made in this answer and not fetchable yet — call again after the answer'))
        } finally { await copy?.done?.() }
      } else room(c.name, L('이 파일은 지식에 넣을 수 없어요', "this file can't be put into a knowledge item"))
    }
  }

  // files and folders of the conversation's own folder (sizes known before anything is read; reading stops at the limits)
  for (const p of rooms) {
    const rel = roomRel(at.room, p)
    if (rel === null) { room(cut(p), L('이 대화의 폴더 안의 경로가 아니에요', "not a path in this conversation's folder")); continue }
    const found = await roomEntries(at.room, rel, d, PUT_LIMITS.files + 1)
    if (!found.length) { room(cut(p), L('이 대화의 폴더에 그 경로가 없어요', "no such path in this conversation's folder")); continue }
    for (const f of found) {
      if (full()) { room(f.rel, L('한 번에 넣을 수 있는 수 · 크기를 넘어요 — 나눠서 다시 부르세요', 'over what one call takes — call again for the rest')); continue }
      if (f.size > PUT_LIMITS.fileBytes || total + f.size > PUT_LIMITS.totalBytes) { add({ name: f.rel }, f.size); continue }
      const buf = await f.read().catch(() => null)
      if (!buf) { room(f.rel, L('읽지 못했어요', "couldn't be read")); continue }
      add({ name: f.name, rel: f.rel, ref: { bytes: { name: f.name, buf, source: L(`출처: 대화 폴더 ${rel ? `${rel}/` : ''}`, `Source: the conversation's folder ${rel ? `${rel}/` : ''}`) } } }, buf.length)
    }
  }

  // attachments of the caller's own mails that the person pointed at in this conversation
  for (const m of mails) {
    const id = String(m.mail_id || '').trim(), name = String(m.name || '').trim()
    if (!UUID.test(id) || !name) { room(name || id, L('mail_id 와 name 이 필요해요', 'needs mail_id and name')); continue }
    if (!await d.pointedMail(user.id, at.threadId, id)) { room(name, L('이 대화에서 사람이 가리킨 메일이 아니에요', 'not a mail the person pointed at in this conversation')); continue }
    add({ name, ref: { actionId: id, attachment: name } })
  }

  const shown = (list) => (list.length > PUT_LIMITS.skippedShown
    ? [...list.slice(0, PUT_LIMITS.skippedShown), { name: '…', why: L(`그 밖에 ${list.length - PUT_LIMITS.skippedShown}개`, `${list.length - PUT_LIMITS.skippedShown} more`) }] : list)
  if (!items.length) return { folder: null, made: false, placed: [], skipped: shown(skipped), note: L('넣은 파일이 없어요.', 'Nothing was put in.') }
  const out = await d.put(me, items, { slug, newFolder: fresh, sub: into, by: 'agent' })
  console.log(`[chat-folders] put user=${String(user.id).slice(0, 8)} placed=${out.placed.length} skipped=${out.skipped.length + skipped.length} made=${!!out.made}`)
  return { folder: out.folder, made: out.made, placed: out.placed, skipped: shown([...skipped, ...out.skipped]), ...(out.folder ? { url: `/folders/${out.folder.slug}` } : {}),
    note: L('파일은 이 대화에도 그대로 있어요(복사해 넣었어요).', 'The files are still in this conversation too (they were copied in).') }
}

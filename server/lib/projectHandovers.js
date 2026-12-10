// 프로젝트의 하위 폴더를 통째로 팀원에게 맡기기(2026-12-07 휴대폰 녹화 — 「이 폴더 안에서 서브 폴더 요걸 통째로 누구한테 주면서 이를 맡겨야
// 되거든」 · 「그 폴더 범위를 주면서 그것만 포크하게, 그것만 워크트리를 만들어서」 · 「위임의 그 흐름을 이제 분석해서 나중에 프로세스 마이닝을」;
// spec openspec/changes/project-folder-view-handover specs/project-room, design design.md, table sql/079).
// A handover is one folder of the project's folder (path — no leading or trailing /) given by one person of the project to another, with a
// line of what is asked: 맡김(offered) → 받음(accepted) — or 거절(declined) · 거둠(cancelled). Accepted, it becomes a fork of the project
// (lib/projectForks.js — the receiver's working copy and sub-room) for that folder (pro_project_forks.scope): its turns read the whole project
// (its skills, CLAUDE.md, reference files) and keep only what changed inside the folder (folders/git.js commitAll scope), and a merge request
// or a merge that changed anything outside it is refused — its person puts the outside back (lib/projectForks.js revertOutside). From
// there its stage is the fork's: 진행(a first change put in) → 돌려줌(병합 요청) → 반영(병합) · 되돌림(버림).
// Every step is an event (pro_project_handover_events — who, from whom, to whom, which folder, when, what) for the project's process
// mining (change project-process-preview); the one-line ask stays on the handover, not in the events.
// Who: the project's owner hands any folder; a person who holds a handed folder (accepted, its fork open) hands a folder inside it on; the
// receiver is someone of the project (owner or accepted member) other than the giver; only the receiver answers; the giver or the owner
// takes an unanswered one back. Anyone not of the project: 404.
// Without the table (sql/079 not run yet) there are no handovers: the list is empty and a handover is refused with 503 not_ready.
import { config } from '../config.js'
import { q } from './supa.js'
import { L } from './lang.js'
import { people } from './people.js'
import { addMessage, updateMessage, emitToRoom } from './store.js'
import * as PM from './projectMembers.js'
import * as PK from './projectForks.js'
import * as S from './folders/service.js'
import * as G from './folders/git.js'
import * as TPL from './folders/templates.js'
import * as SE from './folders/seats.js'
import * as PF from './folders/projectFolder.js'
import * as HI from './handoverIntent.js'

const T = () => config.tenantId
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ---------- the rules (pure) ----------
export const STATUSES = ['offered', 'accepted', 'declined', 'cancelled']
export const KINDS = ['handed', 'accepted', 'declined', 'cancelled', 'started', 'requested', 'withdrawn', 'returned', 'conflicted', 'merged', 'discarded']
// answer → the status it moves from and the one it moves to
export const MOVES = {
  accept: { from: ['offered'], to: 'accepted' },
  decline: { from: ['offered'], to: 'declined' },
  cancel: { from: ['offered'], to: 'cancelled' },
  undo: { from: ['accepted'], to: 'offered' }, // an accept whose working copy could not be made (the limits): asked again
}
export const nextOf = (action, status) => (MOVES[action]?.from.includes(status) ? MOVES[action].to : null)

// (control characters and the marks that turn text around or hide it are never kept in a path or a line: they go into the room and notices)
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
// A folder of the project's folder, written one way: / between its names (\ too), no empty name, no . or .., not .git, NFC, nothing that
// hides text; at most 20 names and 300 characters. → the path ('starter/docs') or null — the top of the folder is never handed (it is the project)
export const PATH_MAX = 300
export function normPath(p) {
  if (typeof p !== 'string') return null
  const s = p.normalize('NFC').replace(/\\/g, '/')
  if (/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/.test(s)) return null
  const parts = s.split('/').filter((x) => x !== '' && x !== '.')
  if (!parts.length || parts.length > 20) return null
  if (parts.some((x) => x === '..' || x.toLowerCase() === '.git' || x.trim() !== x)) return null
  const out = parts.join('/')
  return out.length > PATH_MAX ? null : out
}
// is `p` the folder `scope` or inside it (no scope: the whole project) · what a working copy changed outside the folder it holds — the fork's
// rules (lib/projectForks.js: a merge request or a merge of changes outside is refused there)
export const within = PK.within
export const outsideOf = PK.outsideOf

// The stage people see (spec 「맡기기의 단계」): 맡김 → 받음 → 진행 → 돌려줌 → 반영 · 되돌림. h: the handover, fork: its working copy ({status}) or
// null, started: a change of it was put in. → 'handed' | 'accepted' | 'working' | 'requested' | 'merging' | 'merged' | 'ended'
export function stageOf(h, fork = null, { started = false } = {}) {
  if (!h) return null
  if (h.status === 'offered') return 'handed'
  if (h.status === 'declined' || h.status === 'cancelled') return 'ended'
  if (!fork) return 'accepted'
  if (fork.status === 'requested') return 'requested'
  if (fork.status === 'merging' || fork.status === 'conflicted') return 'merging'
  if (fork.status === 'merged') return 'merged'
  if (fork.status === 'discarded') return 'ended'
  return started ? 'working' : 'accepted'
}
export const stageText = (s) => L({ handed: '맡김', accepted: '받음', working: '진행', requested: '돌려줌', merging: '반영 중', merged: '반영', ended: '되돌림' },
  { handed: 'Handed', accepted: 'Accepted', working: 'In progress', requested: 'Handed back', merging: 'Merging', merged: 'Merged', ended: 'Ended' })[s] || s || ''
// open: the folder is someone's now (another handover of the very same folder is refused) — unanswered, or accepted with its working copy open
export const isOpen = (h, fork = null) => h?.status === 'offered' || (h?.status === 'accepted' && (!fork || PK.OPEN.includes(fork.status)))

// May this person hand `path` on? who: {owner, holds: [paths this person holds — accepted, working copy open, still in the project]} → null or why
export function mayHand(path, who = {}) {
  if (who.owner) return null
  if ((who.holds || []).some((s) => within(path, s))) return null
  return 'owner_or_holder'
}
// who may answer: accept · decline — the receiver; cancel — the giver or the project's owner
export function mayAnswer(action, { to = false, from = false, owner = false } = {}) {
  if (action === 'accept' || action === 'decline') return to ? null : 'receiver_only'
  if (action === 'cancel') return from || owner ? null : 'giver_or_owner'
  return 'unknown'
}
export const whyText = (why) => L({
  owner_or_holder: '프로젝트 주인이나, 이 폴더를 맡은 사람만 맡길 수 있어요.',
  receiver_only: '맡은 사람만 받거나 거절할 수 있어요.',
  giver_or_owner: '맡긴 사람이나 프로젝트 주인만 거둘 수 있어요.',
  unknown: '할 수 없는 일이에요.',
}, {
  owner_or_holder: "Only the project's owner, or the person who holds this folder, can hand it over.",
  receiver_only: 'Only the person it was handed to can accept or decline it.',
  giver_or_owner: "Only the person who handed it, or the project's owner, can take it back.",
  unknown: "That can't be done.",
})[why] || why
const lastName = (p) => String(p || '').split('/').pop() || p
export const forkTitle = (path) => L(`${lastName(path)}/ 맡은 일`, `${lastName(path)}/ handed over`)

// One event as it is written (pure): the handover's who and where, the kind, who did it, and only ids and counts in its data — never the ask
// or a file's name (the mining reads these rows; what they say leaves the project only as step names — change project-process-preview)
export function eventOf(h, kind, { actor = null, fork = null, data = {} } = {}) {
  if (!KINDS.includes(kind)) throw new Error(`unknown handover event ${kind}`)
  return {
    tenant_id: T(), thread_id: String(h.thread_id), handover_id: String(h.id), fork_id: fork ? String(fork) : h.fork_id ? String(h.fork_id) : null, kind,
    actor_id: actor ? String(actor) : null, from_id: String(h.from_user), to_id: String(h.to_user), path: h.path,
    data: { ...(h.parent_id ? { parent: String(h.parent_id) } : {}), ...Object.fromEntries(Object.entries(data || {}).filter(([, v]) => v !== undefined && v !== null && (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && UUID.test(v))))) },
  }
}

// ---------- the tables, or their absence ----------
export const NO_TABLE_MS = 60_000
let noTableAt = 0
export const tableMissing = () => noTableAt > 0 && Date.now() - noTableAt < NO_TABLE_MS
// (42P01: no table; 42703: pro_project_forks without its scope column — sql/079 not run)
const noteMissing = (e) => { if (e?.code !== '42P01' && e?.code !== '42703') return false; noTableAt = Date.now(); return true }
export const ready = () => !tableMissing() && PK.ready()
export const notReady = () => fail(503, L('폴더 맡기기는 아직 준비 중이에요. 관리자에게 알려 주세요.', 'Handing over folders is not ready yet. Tell your administrator.'), 'not_ready')
async function must(sql, params) {
  if (tableMissing()) throw notReady()
  try { const r = await q(sql, params); noTableAt = 0; return r } catch (e) { if (noteMissing(e)) throw notReady(); throw e }
}
async function read(sql, params, fallback = []) {
  if (tableMissing()) return fallback
  try { const r = await q(sql, params); noTableAt = 0; return r } catch (e) { if (noteMissing(e)) return fallback; throw e }
}
export const _forgetMissing = () => { noTableAt = 0 }

// ---------- reading ----------
async function projectOf(user, threadId) {
  if (!UUID.test(String(threadId || ''))) throw PM.notFound()
  const t = await PM.projectFor(String(user.id), String(threadId)).catch(() => null)
  if (!t || t.kind !== 'project') throw PM.notFound()
  return t
}
// the project's people now: its owner and accepted members
async function peopleOf(thread) {
  const m = await PM.membersOf(thread).catch(() => null)
  return new Set([String(thread.user_id), ...((m?.members || []).filter((x) => x.state === 'accepted').map((x) => String(x.id)))])
}
const isOwner = (thread, user) => !thread.member && String(thread.user_id) === String(user.id)
export async function handoverRow(threadId, hid) {
  if (!UUID.test(String(hid || ''))) return null
  const [h] = await read('select * from pro_project_handovers where id=$1 and thread_id=$2 and tenant_id=$3', [hid, threadId, T()])
  return h || null
}
async function forksOf(threadId) {
  const rows = await read('select id, conv, status, user_id, scope, handover_id, updated_at from pro_project_forks where thread_id=$1 and tenant_id=$2', [threadId, T()])
  return new Map(rows.map((f) => [String(f.id), f]))
}
// the folders this person holds in the project: accepted handovers to them whose working copy is open (they are still of the project)
async function holdsOf(threadId, userId, forks = null) {
  const rows = await read(`select * from pro_project_handovers where thread_id=$1 and tenant_id=$2 and to_user=$3 and status='accepted'`, [threadId, T(), userId])
  const fk = forks || await forksOf(threadId)
  return rows.filter((h) => { const f = h.fork_id ? fk.get(String(h.fork_id)) : null; return !!f && PK.OPEN.includes(f.status) }).map((h) => h.path)
}
// The project's own folder (where handovers are — as forks): {folder} or {why}
async function placeOf(thread) {
  const [link] = await q(`select l.*, f.settings as folder_settings from pro_thread_folders l left join pro_folders f on f.id = l.folder_id where l.thread_id = $1`, [thread.id])
  const folder = link?.folder_id ? await S.folderById(link.folder_id).catch(() => null) : null
  const place = PK.forkPlace({ link, threadId: thread.id, template: !!(folder && TPL.isTemplate(folder)) })
  if (!place.ok || place.make || !folder) return { why: place.ok ? 'none' : place.why }
  return { folder }
}
// a folder of the project's folder as it is now (its main): is it there, as a folder
export async function folderThere(folder, path) {
  const out = await G.git(folder.repo_path, ['ls-tree', '-d', '-z', folder.default_branch || 'main', '--', path], { check: false })
  return out.split('\0').filter(Boolean).some((line) => line.split('\t')[1] === path)
}

// A handover as the screens see it
export function viewOf(h, { names = new Map(), forks = new Map(), started = new Set() } = {}) {
  const face = (id) => { const p = names.get(String(id)); return { id: String(id), name: p?.name || '', picture: p?.picture || null } }
  const f = h.fork_id ? forks.get(String(h.fork_id)) || null : null
  const stage = stageOf(h, f, { started: started.has(String(h.id)) })
  return {
    id: h.id, path: h.path, from: face(h.from_user), to: face(h.to_user), note: h.note || null, status: h.status, stage, stageText: stageText(stage),
    open: isOpen(h, f), fork: f ? { id: f.id, conv: f.conv, status: f.status } : null, parent: h.parent_id || null,
    answerNote: h.answer_note || null, createdAt: h.created_at, answeredAt: h.answered_at || null, updatedAt: h.updated_at,
  }
}

// GET /threads/:id/handovers → {ready, handovers, can: {hand, why?, holds}} — the project's people; anyone else 404
export async function list(user, threadId) {
  const thread = await projectOf(user, threadId)
  const rows = await read('select * from pro_project_handovers where thread_id=$1 and tenant_id=$2 order by created_at', [thread.id, T()])
  const forks = await forksOf(thread.id)
  const started = new Set((await read(`select handover_id from pro_project_handover_events where thread_id=$1 and tenant_id=$2 and kind='started'`, [thread.id, T()])).map((r) => String(r.handover_id)))
  const names = await people([...new Set(rows.flatMap((h) => [String(h.from_user), String(h.to_user)]))]).catch(() => new Map())
  const place = await placeOf(thread).catch(() => ({ why: 'none' }))
  const holds = await holdsOf(thread.id, user.id, forks)
  const ok = ready() && !!place.folder
  return {
    ready: ready(), handovers: rows.map((h) => viewOf(h, { names, forks, started })),
    can: { hand: ok && (isOwner(thread, user) || holds.length > 0), owner: isOwner(thread, user), holds, ...(place.folder ? {} : { why: PK.placeText(place.why) }) },
  }
}

// GET /threads/:id/handovers/events → the project's handover events, oldest first (the project's people — for its process mining)
export async function events(user, threadId) {
  const thread = await projectOf(user, threadId)
  const rows = await read(`select * from pro_project_handover_events where thread_id=$1 and tenant_id=$2 order by at, id`, [thread.id, T()])
  return { ready: ready(), events: rows.map((e) => ({ id: e.id, handover: e.handover_id, fork: e.fork_id || null, kind: e.kind, actor: e.actor_id || null, from: e.from_id, to: e.to_id, path: e.path, at: e.at, data: e.data || {} })) }
}

// ---------- the events ----------
export async function record(h, kind, opts = {}, run = q) {
  const e = eventOf(h, kind, opts)
  try {
    await run(`insert into pro_project_handover_events (tenant_id, thread_id, handover_id, fork_id, kind, actor_id, from_id, to_id, path, data)
               values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [e.tenant_id, e.thread_id, e.handover_id, e.fork_id, e.kind, e.actor_id, e.from_id, e.to_id, e.path, JSON.stringify(e.data)])
    return true
  } catch (x) {
    // (「진행」 once per handover: the second is already there)
    if (x.code === '23505' && kind === 'started') return false
    if (noteMissing(x)) return false
    throw x
  }
}
// A working copy that came of a handover moved (lib/projectForks.js · folders/threadFolders.js): the handover's event. Nothing for a fork of
// the whole project. Never stops what moved it (a failure is said in the log).
export async function forkMoved(f, kind, actor = null, data = {}) {
  if (!f?.handover_id) return false
  try {
    const [h] = await read('select * from pro_project_handovers where id=$1 and tenant_id=$2', [f.handover_id, T()])
    if (!h) return false
    const done = await record(h, kind, { actor, fork: f.id, data })
    if (done) await emitToRoom(String(h.from_user), h.thread_id, 'project.forks', { thread: String(h.thread_id), handover: String(h.id) }).catch(() => {})
    return done
  } catch (e) { console.warn('[handovers] event', kind, e.message); return false }
}

// ---------- 맡기기 ----------
// a Home notice (the bell and the phone too) that opens the project's room
async function tell(userId, thread, title, text = '') {
  const { notifyUser } = await import('./notify.js')
  await notifyUser(String(userId), { type: 'project_handover', title, text, url: `/projects/${thread.id}` }).catch((e) => console.warn('[handovers] notice', e.message))
}
const nameOf = async (id) => (await people([String(id)]).then((m) => m.get(String(id))).catch(() => null))?.name || ''
const cardOf = (h, { from, to, conv = null, fork = null }) => ({
  id: String(h.id), path: h.path, from: { id: String(h.from_user), name: from }, to: { id: String(h.to_user), name: to }, note: h.note || null, status: h.status,
  ...(conv ? { conv } : {}), ...(fork ? { fork } : {}), ...(h.answer_note ? { answer: h.answer_note } : {}),
})
const cardText = (h, from, to) => ({
  offered: L(`${from} 님이 「${h.path}/」 폴더를 ${to} 님에게 맡겼어요`, `${from} handed the folder "${h.path}/" to ${to}`),
  accepted: L(`${to} 님이 「${h.path}/」 폴더를 맡았어요 · 하위 방에서 이 폴더만 고쳐요`, `${to} took the folder "${h.path}/" · changing only this folder, in a sub-room`),
  declined: L(`${to} 님이 「${h.path}/」 폴더 맡기를 거절했어요`, `${to} declined the folder "${h.path}/"`),
  cancelled: L(`${from} 님이 「${h.path}/」 폴더 맡기기를 거두었어요`, `${from} took back the folder "${h.path}/"`),
})[h.status]

// POST /threads/:id/handovers {path, to, note, key} → the handover (as viewOf). The giver: the project's owner (any folder) or someone holding
// a folder it is in. The receiver: someone of the project but the giver. The folder: one of the project's folder now (main), not handed to
// anyone already (unanswered, or its working copy open). One press = one handover (key).
export async function offer(user, threadId, { path: asked = '', to = null, note = '', key = null } = {}) {
  const thread = await projectOf(user, threadId)
  if (!ready()) throw notReady()
  const path = normPath(asked)
  if (!path) throw fail(400, L('맡길 폴더를 찾지 못했어요.', "I couldn't find the folder to hand over."), 'path')
  const k = key ? clean(key, 80) : null
  const same = async () => (k ? (await must('select * from pro_project_handovers where thread_id=$1 and from_user=$2 and client_key=$3 and tenant_id=$4', [thread.id, user.id, k, T()]))[0] : null)
  const had = await same()
  if (had) return viewOf(had, { names: await people([String(had.from_user), String(had.to_user)]).catch(() => new Map()), forks: await forksOf(thread.id) })
  const place = await placeOf(thread)
  if (!place.folder) throw fail(409, PK.placeText(place.why), place.why)
  const forks = await forksOf(thread.id)
  const holds = await holdsOf(thread.id, user.id, forks)
  const no = mayHand(path, { owner: isOwner(thread, user), holds })
  if (no) throw fail(403, whyText(no), no)
  const ins = await peopleOf(thread)
  const toId = String(to?.id || to || '')
  if (!UUID.test(toId) || !ins.has(toId)) throw fail(400, L('맡을 사람은 이 프로젝트의 사람 가운데에서 골라 주세요.', 'Choose who takes it from the people of this project.'), 'to')
  if (toId === String(user.id)) throw fail(400, L('나에게는 맡길 수 없어요.', "You can't hand it to yourself."), 'to')
  if (!(await folderThere(place.folder, path))) throw fail(404, L(`프로젝트 지식에 「${path}/」 폴더가 없어요.`, `The project knowledge has no folder "${path}/".`), 'gone')
  // (handed on from a folder this person holds now — its working copy still open: that handover is its parent)
  const parent = isOwner(thread, user) ? null : (await read(`select id, path from pro_project_handovers where thread_id=$1 and tenant_id=$2 and to_user=$3 and status='accepted' order by length(path) desc`, [thread.id, T(), user.id]))
    .find((h) => within(path, h.path) && holds.includes(h.path))?.id || null
  const said = clean(note, 200)
  // under the project's lock (two presses, two people, two servers): the same key once, the same folder to one person at a time
  const made = await SE.onDisk(String(thread.id), async () => {
    const again = await same()
    if (again) return { h: again, again: true }
    const now = await forksOf(thread.id)
    const open = (await must(`select * from pro_project_handovers where thread_id=$1 and tenant_id=$2 and path=$3 and status in ('offered','accepted')`, [thread.id, T(), path]))
      .filter((h) => isOpen(h, h.fork_id ? now.get(String(h.fork_id)) : null))
    if (open.length) throw fail(409, L(`「${path}/」 폴더는 이미 ${await nameOf(open[0].to_user) || '다른 사람'} 님에게 맡겨져 있어요.`, `The folder "${path}/" is already handed to ${await nameOf(open[0].to_user) || 'someone'}.`), 'taken')
    const [row] = await must(`insert into pro_project_handovers (tenant_id, thread_id, path, from_user, to_user, note, status, parent_id, client_key)
                              values ($1,$2,$3,$4,$5,$6,'offered',$7,$8) returning *`, [T(), thread.id, path, user.id, toId, said || null, parent, k])
    await record(row, 'handed', { actor: user.id })
    return { h: row }
  }, { wait: PF.LOCK_WAIT_MS })
  if (made.again) return viewOf(made.h, { names: await people([String(made.h.from_user), String(made.h.to_user)]).catch(() => new Map()), forks })
  let h = made.h
  const [from, toName] = [await nameOf(user.id) || user.name || '', await nameOf(toId)]
  const card = await addMessage(user.id, thread.id, 'agent', 'chip', { icon: 'branch', handover: cardOf(h, { from, to: toName }), text: cardText(h, from, toName) })
    .catch((e) => { console.warn('[handovers] card', e.message); return null })
  if (card) [h] = await q('update pro_project_handovers set message_id=$2 where id=$1 returning *', [h.id, card.id])
  await tell(toId, thread, L(`${from} 님이 「${path}/」 폴더를 맡겼어요`, `${from} handed you the folder "${path}/"`), said || thread.title || '')
  await PK.announce(user.id, thread.id)
  console.log(`[handovers] handed thread=${String(thread.id).slice(0, 8)} handover=${String(h.id).slice(0, 8)}`)
  return viewOf(h, { names: await people([String(user.id), toId]).catch(() => new Map()), forks })
}

// one conditional update: only from the statuses the answer moves from → the row moved, or null (someone else answered first)
async function move(h, action, set = {}) {
  const m = MOVES[action]
  const cols = Object.keys(set)
  const [r] = await must(`update pro_project_handovers set status=$3, updated_at=now()${cols.map((c, i) => `, ${c}=$${i + 5}`).join('')}
                          where id=$1 and tenant_id=$2 and status = any($4) returning *`, [h.id, T(), m.to, m.from, ...cols.map((c) => set[c])])
  return r || null
}
const statusText = (s) => L({ offered: '맡김', accepted: '받음', declined: '거절', cancelled: '거둠' }, { offered: 'Handed', accepted: 'Accepted', declined: 'Declined', cancelled: 'Taken back' })[s] || s
const moved = (h) => fail(409, L(`이 맡기기는 지금 「${statusText(h.status)}」이라 할 수 없어요.`, `This handover is "${statusText(h.status)}" now, so that can't be done.`), 'state')
async function forAnswer(user, threadId, hid, action) {
  const thread = await projectOf(user, threadId)
  if (!ready()) throw notReady()
  const h = await handoverRow(thread.id, hid)
  if (!h) throw fail(404, L('맡기기를 찾지 못했어요.', "I couldn't find that handover."))
  const no = mayAnswer(action, { to: String(h.to_user) === String(user.id), from: String(h.from_user) === String(user.id), owner: isOwner(thread, user) })
  if (no) throw fail(403, whyText(no), no)
  return { thread, h }
}
async function rewriteCard(user, h, extra = {}) {
  if (!h.message_id) return
  const [from, to] = [await nameOf(h.from_user), await nameOf(h.to_user)]
  await updateMessage(String(user.id), h.message_id, { handover: cardOf(h, { from, to, ...extra }), text: cardText(h, from, to) }).catch((e) => console.warn('[handovers] card', e.message))
}

// 「받기」: the receiver. The handover is theirs first (one conditional update — a second press, a take-back meanwhile), then the working copy
// for the folder (lib/projectForks.js create — its limits; one per handover by its key); a working copy that could not be made puts
// the handover back to 맡김 and says why. → {handover, fork}
export async function accept(user, threadId, hid) {
  const { thread, h: asked } = await forAnswer(user, threadId, hid, 'accept')
  // (pressed again after it went through: the same working copy)
  if (asked.status === 'accepted' && asked.fork_id) return afterAccept(user, thread, asked)
  const place = await placeOf(thread)
  if (!place.folder) throw fail(409, PK.placeText(place.why), place.why)
  if (!(await folderThere(place.folder, asked.path))) throw fail(409, L(`프로젝트 지식에 「${asked.path}/」 폴더가 이제 없어요.`, `The project knowledge no longer has "${asked.path}/".`), 'gone')
  let h = await move(asked, 'accept', { answered_at: new Date() })
  if (!h) {
    const now = await handoverRow(thread.id, hid)
    if (now?.status === 'accepted' && now.fork_id) return afterAccept(user, thread, now)
    // (the other press is making its working copy: the same key gives the same one)
    if (now?.status === 'accepted' && String(now.to_user) === String(user.id)) h = now
    else throw moved(now || asked)
  }
  let fork
  try {
    fork = await PK.create(user, thread.id, { title: forkTitle(h.path), key: `handover:${h.id}` }, { scope: h.path, handover: h.id, note: h.note || '' })
  } catch (e) {
    await q(`update pro_project_handovers set status='offered', answered_at=null, updated_at=now() where id=$1 and status='accepted' and fork_id is null`, [h.id]).catch(() => {})
    throw e
  }
  const [h2] = await q('update pro_project_handovers set fork_id=$2, updated_at=now() where id=$1 and fork_id is null returning *', [h.id, fork.id])
  // (the other press set it first: its record and card are there)
  if (!h2) return afterAccept(user, thread, await handoverRow(thread.id, hid), fork)
  await record(h2, 'accepted', { actor: user.id, fork: fork.id })
  await rewriteCard(user, h2, { conv: fork.conv, fork: String(fork.id) })
  // the line that was asked, read for the receiver: 「이렇게 할까요?」 in the sub-room a few seconds later (lib/handoverIntent.js — never waited for)
  HI.afterAccept(user, thread, h2, fork, { folder: place.folder })
  if (String(h2.from_user) !== String(user.id)) await tell(h2.from_user, thread, L(`${await nameOf(user.id) || user.name || ''} 님이 「${h2.path}/」 폴더를 맡았어요`, `${await nameOf(user.id) || user.name || ''} took the folder "${h2.path}/"`), h2.note || '')
  await PK.announce(user.id, thread.id)
  return afterAccept(user, thread, h2, fork)
}
async function afterAccept(user, thread, h, fork = null) {
  const forks = await forksOf(thread.id)
  const f = fork || (h.fork_id ? await PK.forkRow(thread.id, h.fork_id) : null)
  return { handover: viewOf(h, { names: await people([String(h.from_user), String(h.to_user)]).catch(() => new Map()), forks }), fork: f && !f.user ? { id: f.id, conv: f.conv, status: f.status, scope: f.scope || h.path } : f }
}

// 「거절」: the receiver, with why (a line) — the giver is told
export async function decline(user, threadId, hid, { note = '' } = {}) {
  const { thread, h: asked } = await forAnswer(user, threadId, hid, 'decline')
  const said = clean(note, 200)
  const h = await move(asked, 'decline', { answered_at: new Date(), answer_note: said || null })
  if (!h) throw moved(await handoverRow(thread.id, hid) || asked)
  await record(h, 'declined', { actor: user.id })
  await rewriteCard(user, h)
  await tell(h.from_user, thread, L(`${await nameOf(user.id) || user.name || ''} 님이 「${h.path}/」 폴더 맡기를 거절했어요`, `${await nameOf(user.id) || user.name || ''} declined the folder "${h.path}/"`), said || '')
  await PK.announce(user.id, thread.id)
  return viewOf(h, { names: await people([String(h.from_user), String(h.to_user)]).catch(() => new Map()), forks: await forksOf(thread.id) })
}

// 「거두기」: the giver or the project's owner, before it is answered — the receiver is told
export async function cancel(user, threadId, hid) {
  const { thread, h: asked } = await forAnswer(user, threadId, hid, 'cancel')
  const h = await move(asked, 'cancel', { answered_at: new Date() })
  if (!h) throw moved(await handoverRow(thread.id, hid) || asked)
  await record(h, 'cancelled', { actor: user.id })
  await rewriteCard(user, h)
  if (String(h.to_user) !== String(user.id)) await tell(h.to_user, thread, L(`「${h.path}/」 폴더 맡기기를 거두었어요`, `The folder "${h.path}/" was taken back`), thread.title || '')
  await PK.announce(user.id, thread.id)
  return viewOf(h, { names: await people([String(h.from_user), String(h.to_user)]).catch(() => new Map()), forks: await forksOf(thread.id) })
}

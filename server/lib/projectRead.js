// 「목표 정하기」의 전체 읽기 — 프로젝트의 대화 전체와 산출물을 조각내 끝까지 읽고, 목적 · 과제 · 날짜 · 역할 · 이룬 것의 후보를 자리와 함께 모은다
// (change goals-board, design.md 결정 12). 왜: 앞부분만 읽던 초안은 계약에서 시작한 프로젝트의 목적을 「계약서 작성」으로 골랐다. 과제와 일정은 문서 뒤쪽에 있었다.
//   collect    주인이 열 수 있는 것을 모두 모은다: 이 방의 메시지 전체, 대화의 파일 카드와 작업 폴더의 문서(lib/projectReadFiles.js — 본문 · 표 · 그림의 자리)
//   prepare    그림을 글로 옮기고 조각으로 나눈다. 여기까지가 서버의 일이다
//   note       에이전트가 조각 하나에서 찾은 것 — 옮긴 구절이 그 조각에 정말 있는 것만 남긴다
//   reading    남은 것 전부를 자리와 함께, 읽지 못한 것은 까닭과 함께
// 조각을 고르고 읽는 것은 딥에이전트가 스킬을 따라 한다(lib/projectGoalAgent.js 의 도구로). 여기서는 모델을 부르지 않는다(그림을 글로 옮기는 것만 빼고).
// 읽은 조각은 내용 지문(fp)과 읽는 방법(reader)으로 pro_project_read_chunks(SQL 107)에 둔다. 다시 읽을 때도, 멈춘 서버의 일을 다른 서버가 이을 때도 바뀐 조각만 에이전트가 읽는다.
// 주인마다 따로 두고, 그 조각에 든 메시지가 지워졌으면 쓰지 않고 지운다. 목표가 아니라 다시 읽지 않으려는 기억이라 언제 지워도 된다.
// 조각의 경계는 글의 내용이 정한다: 문서 가운데를 고쳐도 그 뒤의 조각은 그대로다. 자리(쪽 · 표)는 기억에 두지 않고 읽을 때마다 지금 문서에서 찾는다.
// 상한은 스킬 rules.json 의 read 다. 상한에 걸리거나 읽지 못한 것은 unread 에 이름과 까닭을 남긴다(limit · open · kind · picture · time · skip — 에이전트가 볼 것이 없다고 넘긴 것). 상한은 새로 읽는 것만 센다.
// 뜻은 에이전트가 읽는다. 여기서는 형식만 본다: 있는 구절인지, 날짜의 꼴, 길이.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q } from './supa.js'
import { L } from './lang.js'
import * as PMS from './projectMilestones.js'
import { withProject } from './projectStore.js'
import { privateSeenBy } from './privateStore.js'
import { promptOf } from './projectGoals.js'
import { isDay } from '../shared/boardOps.js'
import { readDocument, lines, PICTURES } from './projectReadFiles.js'

const arr = (x) => (Array.isArray(x) ? x : [])
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const sha = (...x) => { const h = crypto.createHash('sha256'); for (const y of x) h.update(y).update('\n'); return h.digest('hex') }
// (what a row of the database cannot hold: a NUL, half a surrogate pair)
const sound = (s) => String(s ?? '').replaceAll('\u0000', '').toWellFormed()
const sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms) })
const late = (ms) => new Promise((_, no) => { setTimeout(() => no(Object.assign(new Error('slow'), { name: 'TimeoutError' })), ms).unref() })
// only letters and digits: a quote copied without its bold marks, list signs or line breaks is still the source's own words
export const bare = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

// ---------- what there is ----------
const KINDS = `kind in ('text','doc','task','local_run')`
async function chatUnits(threadId, owner, userId) {
  const units = []
  for (let at = '-infinity', id = '00000000-0000-0000-0000-000000000000', rows; ;) {
    rows = await q(`select id, role, kind, content, created_at, created_at::text as at from pro_messages where thread_id=$1 and ${KINDS} and (created_at, id) > ($2::timestamptz, $3::uuid) order by created_at, id limit 500`, [threadId, at, id])
    for (const r of rows) {
      if (r.content?.private && !privateSeenBy(r.content, userId)) continue
      const line = PMS.lineOf(r, 'm', owner, 1), cut = line.indexOf('] ')
      if (!line) continue
      const card = r.kind === 'task' || r.kind === 'local_run'
      units.push({ head: line.slice('[m · '.length, cut), text: sound(card ? line.slice(cut + 2) : r.content.text).trim(), messageId: r.id, day: PMS.dayOf(new Date(r.created_at)) })
    }
    if (rows.length < 500) return units
    ;({ at, id } = rows.at(-1))
  }
}
// the project's files, newest first — the cards of the chat and the files of its folder together — one per name; what a teammate shared with this
// person is theirs, not this project's
export function newestFiles(list) {
  const at = (c) => Date.parse(c.at || c.mtime || '') || 0, names = new Set()
  return list.filter((c) => c.from !== 'share').sort((a, b) => at(b) - at(a)).filter((c) => !names.has(c.name) && names.add(c.name))
}
const TEXT = new Set(['docx', 'pptx', 'xlsx', 'pdf', 'hwpx', 'doc', 'xls', 'ppt', 'md', 'markdown', 'txt', 'csv', ...PICTURES])
async function bytesOf(c, userId) {
  const [BF, B] = await Promise.all([import('./browserFiles.js'), import('./browser.js')])
  const copy = await B.localCopy({ ...BF.asTaskFile(c), ...(c.from === 'artifact' ? { origin: 'agent' } : {}) }, userId)
  try { return await fs.promises.readFile(copy.file) } finally { await copy.done?.() }
}
async function openOne(c, userId, K, deps) {
  if (deps?.readFile) return { units: lines(await deps.readFile(c, userId)), pictures: [], unread: [] }   // (tests: a file's words as they are)
  const buf = await (deps?.bytes || bytesOf)(c, userId)
  if (buf.length > K.fileMb * 1024 * 1024) throw Object.assign(new Error('too large'), { unread: 'limit' })
  const { fileKind } = await import('./google.js')
  const d = await readDocument(PICTURES.includes(c.kind) ? 'picture' : fileKind(c.name, '', buf), buf, { min: K.pictureMin })
  // (buf: a PDF's pages are drawn from its bytes)
  return { ...d, sha: sha(buf), ...(d.pictures.some((p) => p.page) ? { buf } : {}) }
}
// → { chat: units, docs: [{ source, name, day, from — what its evidence points at, units, pictures, sha, pages }], named, unread }
export async function collect({ user, threadId, owner, K, step, deps }) {
  await step({ step: 'chat' })
  const chat = await chatUnits(threadId, owner, user.id), { fileCandidates } = await import('./browserFiles.js')
  const all = newestFiles(await fileCandidates({ id: user.id }, threadId, { all: true })), docs = [], unread = []
  const list = []
  for (const c of all) {
    const name = clean(c.name, 120), why = !TEXT.has(c.kind) ? 'kind' : c.size > K.fileMb * 1024 * 1024 || list.length >= K.files ? 'limit' : ''
    if (why) unread.push({ name, why }); else list.push(c)
  }
  let i = 0, done = 0
  const one = async () => {
    while (i < list.length) {
      const k = i++, c = list[k], name = clean(c.name, 120)
      await step({ step: 'files', files: list.length, file: done + 1, name: clean(name, 80) })
      try {
        const d = await Promise.race([openOne(c, user.id, K, deps), late(K.fileMs)]), when = Date.parse(c.at || c.mtime || '')
        for (const u of d.unread) unread.push({ name, why: u.why, ...(u.place ? { place: u.place } : {}) })
        docs[k] = { source: c.src?.card ? `card:${c.src.card}` : c.id, name, day: when ? new Date(when).toISOString().slice(0, 10) : '', from: c.src?.card ? { messageId: String(c.src.card) } : { file: c.id }, ...d, units: d.units.map((u) => ({ ...u, text: sound(u.text) })).filter((u) => u.text.trim()) }
      } catch (e) {
        console.warn('[goals] file', clean(e.message, 100))
        unread.push({ name, why: e.unread || (e.name === 'TimeoutError' ? 'time' : 'open') })
      }
      done += 1
    }
  }
  await Promise.all([one(), one(), one()])
  return { chat, docs: docs.filter(Boolean), named: all.length, unread }
}

// ---------- pieces ----------
// a unit longer than a piece: cut at a line, a sentence's space, or — there is none — where it must
function split(u, max) {
  const out = []
  let s = u.text
  while (s.length > max) { const w = s.slice(0, max), at = Math.max(w.lastIndexOf('\n'), 0) || Math.max(w.lastIndexOf(' '), 0) || max; out.push({ ...u, text: s.slice(0, at) }); s = s.slice(at).trimStart() }
  return [...out, { ...u, text: s }]
}
// Units into pieces of at most max characters. Past half of that a piece ends where a unit's own words say so (one in eight), so that a change in the
// middle moves only the pieces near it
export function pieces(units, max) {
  const out = []
  let now = [], size = 0
  for (const u of units.flatMap((x) => split(x, max - 200))) {
    const n = u.text.length + (u.head && u.messageId ? u.head.length + 10 : 1)
    if (now.length && (size + n > max || (size >= max / 2 && parseInt(sha(u.text).slice(0, 2), 16) % 8 === 0))) { out.push(now); now = []; size = 0 }
    now.push(u); size += n
  }
  return now.length ? [...out, now] : out
}
// what the model is shown of a piece: a chat's lines are numbered in it; a table that goes on from the piece before begins with its first rows again
const shownOf = (c, units = c.units) => (c.chat ? units.map((u) => `[${u.ref} · ${u.head}] ${u.text}`).join('\n') : [units[0].head, ...units.map((u) => u.text)].filter(Boolean).join('\n'))
function chunksOf(src, units, max) {
  return pieces(units, max).map((us) => {
    const c = { ...src, units: us.map((u, i) => ({ ...u, ...(src.chat ? { ref: `m${i + 1}` } : {}) })) }
    c.text = shownOf(c)
    return { ...c, fp: sha(src.chat ? 'chat' : 'doc', c.text), messages: src.chat ? [...new Set(us.map((u) => u.messageId))] : src.from.messageId ? [src.from.messageId] : [] }
  })
}
// where in a piece these words are → its unit, or null: not there
export function locate(c, from, quote) {
  const b = bare(quote)
  if (b.length < 4) return null
  const said = c.units.find((u) => u.ref && u.ref === from)
  if (said && bare(said.text).includes(b)) return said
  const list = [{ ...c.units[0], text: c.chat ? '' : c.units[0].head || '' }, ...c.units]
  let all = ''
  const starts = list.map((u) => { const at = all.length; all += bare(u.text); return at })
  const at = all.indexOf(b)
  return at < 0 ? null : list[starts.findLastIndex((s) => s <= at)]
}

// ---------- what the model answers of a piece ----------
export const FOUND = ['aim', 'task', 'date', 'role', 'done', 'fact']
const str = { type: 'string' }, obj = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties })
export const readSchema = () => obj({ found: { type: 'array', items: obj({ kind: { type: 'string', enum: FOUND }, text: str, about: str, lead: str, starts: str, due: str, when: str, from: str, quote: str }) } })
export function daysOf(x) {
  const starts = isDay(x?.starts) ? x.starts : '', due = isDay(x?.due) ? x.due : ''
  return starts && due && due < starts ? {} : { ...(starts ? { starts } : {}), ...(due ? { due } : {}) }
}
// → the finds in shape, those whose words are really in the piece
export function readFound(j, c, max) {
  return arr(j?.found).filter((x) => isObj(x) && FOUND.includes(x.kind) && clean(x.text, 1) && locate(c, x.from, x.quote)).slice(0, max)
    .map((x) => ({ kind: x.kind, text: clean(sound(x.text), 200), ...Object.fromEntries([['about', 200], ['lead', 40], ['when', 60]].map(([k, n]) => [k, clean(sound(x[k]), n)]).filter(([, v]) => v)), ...daysOf(x), ...(c.chat ? { from: String(x.from) } : {}), quote: clean(sound(x.quote), 160) }))
}
// with where they are now: { …, id: c<piece>.<n>, from: evidence, day }
const placed = (found, c) => found.flatMap(({ from, quote, ...x }, n) => {
  const u = locate(c, from, quote)
  if (!u) return []
  return [{ ...x, id: `c${c.id.slice(1)}.${n + 1}`, day: u.day || c.day || '', from: c.chat ? { messageId: u.messageId, kind: 'message', text: quote } : { ...c.from, kind: 'file', name: c.name, ...(u.place ? { place: u.place } : {}), text: quote } }]
})

// ---------- the memory of what was read ----------
const mem = (threadId, userId) => [config.tenantId, threadId, userId]
const GONE = `exists (select 1 from unnest(r.message_ids) m where not exists (select 1 from pro_messages p where p.id = m and p.thread_id = r.project_id))`
const dropGone = (at) => q(`delete from pro_project_read_chunks r where r.tenant_id=$1 and r.project_id=$2 and r.user_id=$3 and ${GONE}`, at)
async function recall(at, reader, fps) {
  if (!fps.length) return new Map()
  const rows = await q(`update pro_project_read_chunks set used_at=now() where tenant_id=$1 and project_id=$2 and user_id=$3 and reader=$4 and fp = any($5::text[]) returning fp, found`, [...at, reader, fps])
  return new Map(rows.map((r) => [r.fp, r.found]))
}
const keep = (at, reader, { source, messages, fp }, found) => q(`insert into pro_project_read_chunks(tenant_id, project_id, user_id, source, message_ids, fp, reader, found) values ($1,$2,$3,$4,$5::uuid[],$6,$7,$8)
  on conflict (project_id, user_id, fp, reader) do update set found=excluded.found, source=excluded.source, message_ids=excluded.message_ids, used_at=now()`, [...at, source, messages, fp, reader, JSON.stringify(found)])
// (told by the timer too, when no one reads again — lib/projectGoalJobs.js sweep; tenants null: every company)
export async function sweepChunks(tenants, days = 30) {
  const ours = '($1::text[] is null or r.tenant_id = any($1::text[]))'
  await q(`delete from pro_project_read_chunks r where ${ours} and (r.used_at < now() - make_interval(days => $2) or ${GONE})`, [tenants, days])
}

// ---------- pictures into words ----------
export const WAIT = { ms: 5000 }   // (before the pages' queue is asked again)
const picturesPrompt = (sk) => promptOf(sk, 'read-picture')
const WHY = () => L('일정표나 간트 차트가 있으면 막대마다 이름과 시작 · 끝(월 · 주 · 날짜)을 표로 빠짐없이 적는다', 'Where there is a schedule or a Gantt chart, write a table of every bar: its name, and when it starts and ends (month, week, date)')
async function look(sk, pic, threadId) {
  const [{ chat }, { forProject }] = await Promise.all([import('./llm.js'), import('./usage.js')])
  const msg = await forProject(threadId, chat)({ messages: [{ role: 'user', content: [{ type: 'text', text: picturesPrompt(sk) }, { type: 'image_url', image_url: { url: `data:${pic.type};base64,${pic.buf.toString('base64')}` } }] }], maxTokens: 6000, effort: 'low', temperature: 0, timeoutMs: 120_000 })
  return String(msg?.content || '')
}
// the pages a job read, page by page (each under its header — lib/pdfPages.js); without headers, all of it under the first
function byPage(text, pages) {
  const at = pages.map((n) => ({ n, i: text.indexOf(L(`[${n}쪽]`, `[page ${n}]`)) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)
  return at.length ? new Map(at.map((x, k) => [x.n, text.slice(x.i, at[k + 1]?.i).replace(/^\[[^\]]*\]/, '').trim()])) : new Map([[pages[0], text.trim()]])
}
async function pdfPages(read, d, pages, { who, until }) {
  for (;;) {
    let r = null
    try { r = await read(d.buf, { total: d.pages, pages: pages.join(','), why: WHY(), who }) } catch (e) { if (e.code !== 'busy') throw e }
    if (r && !r.pending) return r.read_pages?.length ? byPage(String(r.text || ''), r.read_pages) : new Map()
    if (Date.now() + WAIT.ms > until) throw Object.assign(new Error('the pages were not read in time'), { name: 'TimeoutError' })
    await sleep(WAIT.ms)
  }
}
// → each document's words from its pictures put on it (seen: units), what was not read said
async function readPictures({ sk, docs, K, at, who, until, unread, deps, alive, tell }) {
  const reader = sha('picture', picturesPrompt(sk), config.llm.model || '')
  const all = docs.flatMap((d) => d.pictures.map((p) => ({ d, place: p.place, page: p.page, pic: p, source: d.source, messages: d.from.messageId ? [d.from.messageId] : [], fp: p.page ? `page:${d.sha}:${p.page}` : `picture:${sha(p.buf)}` })))
  const had = await recall(at, reader, all.map((p) => p.fp)), text = new Map([...had].map(([fp, f]) => [fp, String(f.text || '')])), todo = [], again = new Set()
  for (const p of all) if (!text.has(p.fp) && !again.has(p.fp)) { again.add(p.fp); if (todo.length < K.pictures) todo.push(p); else p.why = 'limit' }
  const put = async (p, t) => { const s = sound(t).trim(); text.set(p.fp, s); await keep(at, reader, p, { text: s }).catch((e) => console.warn('[goals] picture not kept', clean(e.message, 100))) }
  const miss = (p, e) => { p.why = e?.name === 'TimeoutError' ? 'time' : 'picture' }
  const jobs = [], byDoc = Map.groupBy(todo.filter((p) => p.page), (p) => p.d)
  for (const p of todo.filter((x) => !x.page)) jobs.push(async () => { try { const t = await (deps?.look || look)(sk, p.pic, at[1]); if (t.trim()) await put(p, t); else miss(p) } catch (e) { console.warn('[goals] picture', clean(e.message, 100)); miss(p, e) } })
  const pages = async () => {
    const read = deps?.pdfPages || (await import('./pdfPageJobs.js')).readPdfPagesQueued
    for (const [d, list] of byDoc) for (let i = 0; i < list.length; i += 20) {
      const some = list.slice(i, i + 20)
      if (!alive() || Date.now() > until) { for (const p of some) p.why = 'time'; continue }
      try { const got = await pdfPages(read, d, some.map((p) => p.page), { who, until }); for (const p of some) if (got.has(p.page)) await put(p, got.get(p.page)); else miss(p) } catch (e) { console.warn('[goals] pages', clean(e.message, 100)); for (const p of some) if (!text.has(p.fp)) miss(p, e) }
      await tell(d.name)
    }
  }
  const one = async () => { for (let j; (j = jobs.shift());) { if (!alive()) return; await j() } }
  // (what the time ran out on, before it was begun)
  const clock = setTimeout(() => { jobs.length = 0 }, Math.max(0, until - Date.now()))
  try { await Promise.all([pages(), one(), one(), one()]) } finally { clearTimeout(clock) }
  for (const p of all) if (!text.has(p.fp)) unread.push({ name: p.d.name, why: p.why || 'time', place: p.place })
  for (const d of docs) d.seen = all.filter((p) => p.d === d && text.get(p.fp)).flatMap((p) => lines(text.get(p.fp), 'md').map((u) => ({ ...u, place: p.place })))
}

// ---------- what the agent reads, and what it found ----------
const spanOf = (c) => { const a = c.chat ? c.units[0].day : c.units[0].place, z = c.chat ? c.units.at(-1).day : c.units.at(-1).place; return a === z || !z ? a : a ? `${a} ~ ${z}` : z }
// (an agent's notes stand while the prompt they were made by, and their shape, stand)
export const readerOf = (sk) => sha('agent', promptOf(sk, 'read'), JSON.stringify(readSchema()))

// got: collect's · ids: [[fp, id]] — the numbers the pieces were given when this run began, on another server (its pictures are read already: only what is
// kept of them is used)
// (10,500: a tool's answer longer than 12,000 is cut by the agent service)
// → { got, pieces — each once, with its id (r1 …), all — every piece, unread, at, reader, K }
export async function prepare({ user, threadId, sk, got, step, deps, alive = () => true, ids = null }) {
  const K = ids ? { ...sk.rules.read, pictures: 0 } : sk.rules.read, at = mem(threadId, user.id), t0 = Date.now(), unread = [...got.unread]
  // (an old project gets its row here: what is kept hangs on it)
  await withProject(threadId, async () => {}).catch((e) => console.warn('[goals] project row', clean(e.message, 100)))
  await dropGone(at)
  const some = got.docs.filter((d) => d.pictures.length), files = got.docs.length
  if (some.length) await readPictures({ sk, docs: some, K, at, who: user.id, until: t0 + K.picturesMs, unread, deps, alive, tell: (name) => step({ step: 'files', files, file: files, name: clean(name, 80) }) })
  const max = Math.min(K.chunkChars, 10_500), chat = chunksOf({ chat: true, source: 'chat', name: L('대화', 'Conversation') }, got.chat, max)
  const all = [...chat, ...got.docs.flatMap(({ units, seen = [], source, name, day, from }) => [...chunksOf({ source, name, day, from }, units, max), ...chunksOf({ source, name, day, from }, seen, max)])]
  const given = new Map(ids || []), once = new Set(), pieces = all.filter((c) => !once.has(c.fp) && once.add(c.fp)).filter((c) => !ids || given.has(c.fp))
  pieces.forEach((c, i) => { c.id = given.get(c.fp) || `r${i + 1}`; c.span = spanOf(c) })
  return { got, pieces, all, unread, at, reader: readerOf(sk), K }
}
// the pieces that have been read: fp → what was found
export const notes = (P, list = P.pieces) => recall(P.at, P.reader, list.map((c) => c.fp))
// What was found in one piece: added to what is there → { kept: [its numbers], refused: [which of them, from 1: the words are not in the piece] }
export async function note(P, c, found) {
  const list = arr(found), ok = list.map((x) => readFound({ found: [x] }, c, 1)[0]), had = (await notes(P, [c])).get(c.fp) || [], same = (a, b) => a.kind === b.kind && a.text === b.text && a.quote === b.quote
  const fresh = ok.filter((x, i) => x && !had.some((y) => same(x, y)) && ok.findIndex((y) => y && same(x, y)) === i).slice(0, Math.max(0, P.K.perChunk - had.length))
  await keep(P.at, P.reader, c, [...had, ...fresh])
  return { kept: fresh.map((_, i) => `c${c.id.slice(1)}.${had.length + i + 1}`), refused: ok.flatMap((x, i) => (x ? [] : [i + 1])) }
}
// Everything found, with where it is → { finds, fps — of the pieces read —, read: { messages, files, chunks, reused }, unread }. why: of a piece nobody read · before: the pieces read
// before this work began (their fps)
export async function reading(P, { why = () => 'time', before = [] } = {}) {
  const found = await notes(P), { got, all, pieces } = P, read = all.filter((c) => found.has(c.fp)), old = new Set(before)
  const unread = [...P.unread, ...all.filter((c) => !found.has(c.fp)).map((c) => { const p = spanOf(c); return { name: c.name, why: why(c), ...(p ? { place: p } : {}) } })]
  return { finds: pieces.filter((c) => found.has(c.fp)).flatMap((c) => placed(found.get(c.fp), c)), fps: new Set(found.keys()), unread, read: { messages: got.chat.length, files: new Set(read.filter((c) => !c.chat).map((c) => c.source)).size, chunks: read.length, reused: read.filter((c) => old.has(c.fp)).length } }
}
// (what these sources held before and do not any more)
export const tidy = (P) => q(`delete from pro_project_read_chunks where tenant_id=$1 and project_id=$2 and user_id=$3 and source = any($4::text[]) and reader=$5 and not (fp = any($6::text[]))`,
  [...P.at, [...new Set(P.all.map((c) => c.source))], P.reader, P.all.map((c) => c.fp)])

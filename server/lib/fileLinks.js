// The web addresses a document of this conversation cites — read_links, a tool of the browser task (lib/browser.js). 2026-12-19 production
// (phone recording 23:14, change notebooklm-sources-from-project-docs): a project room had a research report of study materials
// (03_표준비교_조사보고서.md); asked to make a NotebookLM study notebook from what it researched, the assistant first set out to upload the
// report itself as a source, and when the person said 「그렇게 하지 말고 조사한 내용 안에 들어있는 url 들을 찾아서 넣어」 the browser task
// answered 「이 브라우저에서는 파일 내용을 직접 읽을 수 없어서, 보고서에 적힌 교재 URL 목록을 채팅에 붙여넣어 주시면 …」 — the task could
// give a file's bytes to a page (attach_file · pick_file) but never read what the file says, so it handed the work back to the person.
// The person: 「… 채팅에 나보고 붙여넣으라고 하는거야 … 이 작업을 어떻게 시켜야 돼 이거」.
//
// Here the server reads the document (as the person — the same files pick_file may give: lib/browserFiles.js) and gives the task the
// addresses the work needs, each with a title, for it to put on the site one by one. Three parts:
//   1. linkCandidates(text) — every address the document holds, found by its form only (code): Markdown links [t](u) and <u>, reference
//      definitions [r]: u, footnote definitions [^n]: … u, and addresses written out in running text or a table's cell. Each comes with
//      where it stands — its section, its link text, its table row (with the table's head), its footnote and the line that cites it — for
//      the model to read. An address is kept only when it parses as a public web address (http · https, no user or password, not a
//      private or one-label host, not a signed link: lib/linkPreview.js hostRefusal · signedLink).
//   2. chooseLinks — which of them the work needs (the study materials of a research report, its sources, …) and the title of each: the
//      model's reading over the numbered candidates, never words matched here. It answers with candidate numbers: an address that is not
//      in the document cannot come back.
//   3. readLinks — which document: the one named (by identity: lib/browserFiles.js namedFiles · the task's own files), else the judge over
//      the conversation's files (as pick_file), else the person on a small card; then its text (lib/folders/indexer.js extract) → 1 → 2.
// What is read stays on the server and in the task's model context: nothing of it is stored.
import fs from 'node:fs'
import path from 'node:path'
import { L } from './lang.js'
import { judge, schemaOn } from './judge.js'
import { chatJson } from './llm.js'
import { hostRefusal, signedLink } from './linkPreview.js'
import * as BF from './browserFiles.js'

export const LINKS = { textMax: 400_000, candidates: 150, line: 240, label: 120, title: 120, links: 40, chooseMs: 45_000, fileMs: 8000 }
// the kinds read as they are (text) and the ones read by the document reader (lib/folders/indexer.js extract)
const TEXT_KINDS = new Set(['md', 'markdown', 'txt', 'text', 'csv', 'tsv', 'html', 'htm', 'json', 'xml', 'rst', 'adoc', 'org'])
const DOC_KINDS = new Set(['pdf', 'docx', 'pptx', 'xlsx', 'hwpx', 'doc', 'ppt', 'xls'])
export const readableKind = (kind) => TEXT_KINDS.has(kind) || DOC_KINDS.has(kind)
const cap = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s }

// ---- 1. the addresses, by their form ----

// A public web address as written → its parsed form, or null (http · https only; no user:password@; a host that means something outside a
// private network — lib/linkPreview.js hostRefusal; not a signed address that carries a token)
export function webAddress(raw) {
  let u
  try { u = new URL(String(raw || '').trim()) } catch { return null }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null
  if (hostRefusal(u.hostname) || signedLink(u)) return null
  return u
}

// Where an address written in running text ends: whitespace, and the characters that cannot be part of one there — quotes, angle and
// curly brackets, a table's bar, a backtick, CJK punctuation and full-width forms, and Hangul (a particle written right after an address —
// 「https://…/에서」 — is far more common in Korean prose than a bare Hangul path; an address in a Markdown link or <…> keeps its Hangul)
const BARE = /https?:\/\/[^\s<>"'`|\\^{}\u3000-\u303f\uff00-\uffef\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]+/gi
// …and the punctuation that ends a sentence, not the address
const TRAIL = '.,;:!?*_~\'"'
function trimBare(u) {
  let s = u
  for (;;) {
    const last = s.slice(-1)
    if (TRAIL.includes(last)) { s = s.slice(0, -1); continue }
    // a closing bracket the address did not open — 「(https://example.org/a)」
    const pair = { ')': '(', ']': '[' }[last]
    if (pair && s.split(pair).length - 1 < s.split(last).length - 1) { s = s.slice(0, -1); continue }
    return s
  }
}
// [text](address "title") and ![alt](address) — the address may hold one level of brackets (…/RDF_(format)) or be written as <…>
const INLINE = /(!?)\[([^\]\n]*)\]\(\s*(?:<([^>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)/g
const AUTO = /<(https?:\/\/[^>\s]+)>/gi
// [label]: address "title" — a reference definition (not a footnote: [^…])
const REFDEF = /^\s{0,3}\[([^\]^\n][^\]\n]*)\]:\s*<?(\S+?)>?(?:\s+(?:"([^"\n]*)"|'([^'\n]*)'|\(([^)\n]*)\)))?\s*$/
const FOOTDEF = /^\s{0,3}\[\^([^\]\n]+)\]:\s*(.*)$/
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const FENCE = /^\s{0,3}(```|~~~)/
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

// → [{ n, url, label, where, section, line, row, footnote, cited, times }] in the document's order, one per address (the first place it
// stands; a link text found at another place fills in a missing one), at most LINKS.candidates.
// where: link · image · reference · footnote · table · code · text. Nothing here says what an address is for: the model reads that.
export function linkCandidates(text) {
  const src = String(text ?? '').normalize('NFC').slice(0, LINKS.textMax).replace(/\r\n?/g, '\n')
  const lines = src.split('\n')
  // footnotes: the line that cites each one ([^n] in the text), and reference labels: the text of the links that use each one ([t][r])
  const citedBy = new Map(), refText = new Map()
  for (const l of lines) {
    if (FOOTDEF.test(l)) continue
    for (const m of l.matchAll(/\[\^([^\]\n]+)\]/g)) if (!citedBy.has(m[1])) citedBy.set(m[1], cap(l, LINKS.line))
    for (const m of l.matchAll(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g)) { const r = (m[2] || m[1]).toLowerCase(); if (!refText.has(r)) refText.set(r, m[1]) }
  }
  const out = [], byHref = new Map()
  let section = '', fenced = false, head = null, inTable = false, prev = ''
  let lineNo = 0
  // (pos: where it stands — its line and column — for the document's order; dropped before the list goes out)
  const add = (raw, at, col = 0) => {
    const u = webAddress(raw)
    if (!u) return
    const k = u.href
    const had = byHref.get(k)
    if (had) { had.times++; if (!had.label && at.label) had.label = at.label; return }
    if (out.length >= LINKS.candidates) return
    const c = { url: String(raw).trim(), times: 1, section, ...at, pos: lineNo * 100_000 + col }
    byHref.set(k, c)
    out.push(c)
  }
  // one line's addresses: its links first ([t](u), ![a](u) — where: link or image, or `place` when the line is a footnote or a table row,
  // whose own place says more), then <u>, then what is left written out; an address inside a link's span is not read again
  const scan = (l, base, place) => {
    const taken = []
    for (const m of l.matchAll(INLINE)) {
      taken.push([m.index, m.index + m[0].length])
      add(m[3] || m[4], { ...base, where: m[1] ? 'image' : place === 'text' ? 'link' : place, label: cap(m[2], LINKS.label) }, m.index)
    }
    for (const m of l.matchAll(AUTO)) {
      if (taken.some(([a, b]) => m.index >= a && m.index < b)) continue
      taken.push([m.index, m.index + m[0].length])
      add(m[1], { ...base, where: place, label: '' }, m.index)
    }
    for (const m of l.matchAll(BARE)) {
      if (taken.some(([a, b]) => m.index >= a && m.index < b)) continue
      add(trimBare(m[0]), { ...base, where: place, label: '' }, m.index)
    }
  }
  for (const l of lines) {
    lineNo++
    if (FENCE.test(l)) { fenced = !fenced; prev = l; continue }
    const line = cap(l, LINKS.line)
    // (a code block's addresses are read as they are written: no links, headings or tables inside it)
    if (fenced) { for (const m of l.matchAll(BARE)) add(trimBare(m[0]), { line, where: 'code', label: '' }, m.index); prev = l; continue }
    const h = HEADING.exec(l)
    if (h) { section = cap(h[2], 100); inTable = false; head = null; prev = l; continue }
    // a table: its head is the row right above its |---| line
    const row = /^\s*\|/.test(l)
    if (row && TABLE_SEP.test(l)) { head = cells(prev); inTable = true; prev = l; continue }
    if (!row) { inTable = false; head = null }
    const rowText = row ? cells(l).map((c, i) => (inTable && head?.[i] ? `${head[i]}: ${c}` : c)).filter(Boolean).join(' | ') : ''
    const base = { line, ...(row ? { row: cap(rowText, LINKS.line) } : {}) }
    const fd = FOOTDEF.exec(l)
    const rd = !fd && REFDEF.exec(l)
    if (fd) scan(l, { ...base, footnote: fd[1], ...(citedBy.has(fd[1]) ? { cited: citedBy.get(fd[1]) } : {}) }, 'footnote')
    else if (rd) add(rd[2], { ...base, where: 'reference', label: cap(refText.get(rd[1].toLowerCase()) || rd[3] || rd[4] || rd[5] || rd[1], LINKS.label) })
    else scan(l, base, row ? 'table' : 'text')
    prev = l
  }
  return out.sort((a, b) => a.pos - b.pos).map(({ pos, ...c }, i) => ({ n: i + 1, ...c }))
}

// ---- 2. which of them the work needs: the model ----

const WHERE = { link: 'a link', image: 'an image link', reference: 'a reference definition', footnote: 'a footnote', table: 'a table cell', code: 'a code block', text: 'the running text' }
export function candidateLines(list) {
  return list.map((c) => [`${c.n}. ${c.url}`,
    `   in ${WHERE[c.where] || c.where}${c.section ? ` · section 「${c.section}」` : ''}${c.label ? ` · link text 「${c.label}」` : ''}${c.footnote ? ` · footnote [^${c.footnote}]` : ''}${c.times > 1 ? ` · ${c.times} times in it` : ''}`,
    c.row ? `   row: ${c.row}` : `   line: ${c.line}`,
    ...(c.cited ? [`   cited at: ${c.cited}`] : [])].join('\n')).join('\n')
}
export const CHOOSE_SYSTEM = 'You read the web addresses found in a document of the person\'s, for an assistant working on a website. '
  + 'You get the task, what the person said, which addresses the work needs, and the numbered '
  + 'addresses of the document, each with where it stands in it (its section, its link text, its table row, its footnote, its line). Pick the '
  + 'addresses the work needs, by their numbers, in the document\'s order, and give each a short title as the document names it (its link text, '
  + 'the name in its row, the words of its footnote) in the document\'s language — when the document gives it no name, a short one from what '
  + 'its line says. Leave out the addresses the work does not need. Answer JSON only: {"links": [{"n": <number>, "title": "<title>"}], '
  + '"note": "<one line in the person\'s language: what was left out and why, or why none fits>"}.'
const CHOOSE_SCHEMA = { name: 'links', schema: { type: 'object', additionalProperties: false, required: ['links', 'note'], properties: {
  links: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['n', 'title'], properties: { n: { type: 'integer' }, title: { type: 'string' } } } },
  note: { type: 'string' } } } }
export function chooseInput({ candidates, goal = '', words = '', want = '', doc = '' }) {
  return [`Task: ${cap(goal, 600)}`, ...(words ? [`What the person said: ${cap(words, 800)}`] : []), `Addresses the work needs: ${cap(want || goal, 300)}`,
    `Document: ${cap(doc, 160)}`, '', `Addresses in it (${candidates.length}):`, candidateLines(candidates)].join('\n')
}
const askModel = (system, user) => chatJson(system, user, { temperature: 0, timeoutMs: LINKS.chooseMs, maxTokens: 4000, effort: 'low', ...(schemaOn() ? { schema: CHOOSE_SCHEMA } : {}) })
// The model's answer read by identity only: numbers that are candidates, once each, in the document's order, at most LINKS.links.
// → { links: [{ n, url, title }], left, note }
export function readChoice(j, candidates) {
  const picks = Array.isArray(j?.links) ? j.links : []
  const seen = new Set(), links = []
  for (const p of picks) {
    const n = Number(p?.n)
    const c = Number.isInteger(n) ? candidates.find((x) => x.n === n) : null
    if (!c || seen.has(n)) continue
    seen.add(n)
    const title = cap(p?.title, LINKS.title) || c.label || cap(c.url.replace(/^https?:\/\//, ''), LINKS.title)
    links.push({ n, url: c.url, title })
  }
  links.sort((a, b) => a.n - b.n)
  const kept = links.slice(0, LINKS.links)
  // (what was left out, by identity — every candidate not kept, in the document's order: the person is told these addresses with the
  // model's reason, so they can say 「그것도 넣어」 — leftOutLine)
  const keptN = new Set(kept.map((x) => x.n))
  const leftOut = candidates.filter((c) => !keptN.has(c.n)).map((c) => ({ n: c.n, url: c.url }))
  return { links: kept, left: leftOut.length, leftOut, note: cap(j?.note, 300) }
}

// The line the person reads about what was left out (the task card's 「한 일」, the task's notes, the answer the agent gets): the addresses
// themselves — at most `max`, then how many more — and the model's reason as it gave it. Built here from the list, never from the model's
// words alone, so an address left out is always named. → '' when nothing was left out
export function leftOutLine(leftOut = [], note = '', { max = 8, en = false } = {}) {
  const urls = (Array.isArray(leftOut) ? leftOut : []).map((x) => String(x?.url || x || '')).filter(Boolean)
  if (!urls.length) return ''
  const shown = urls.slice(0, max).join(' · '), more = urls.length - Math.min(urls.length, max)
  const why = cap(note, 200)
  return en ? `left out ${urls.length}: ${shown}${more ? ` (and ${more} more)` : ''}${why ? ` — ${why}` : ''}`
    : `뺀 주소 ${urls.length}개: ${shown}${more ? ` 외 ${more}개` : ''}${why ? ` — ${why}` : ''}`
}
// → { links, left, note, ms } — throws when the model gives no answer it can be read by (the caller then hands the candidates themselves on)
export async function chooseLinks({ candidates, goal = '', words = '', want = '', doc = '' }, { ask = askModel } = {}) {
  const t0 = Date.now()
  if (!candidates.length) return { links: [], left: 0, note: '', ms: 0 }
  const j = await ask(CHOOSE_SYSTEM, chooseInput({ candidates, goal, words, want, doc }))
  // (an answer with no list of picks is no answer — the caller hands the candidates on; an empty list is the model's 「none fits」)
  if (!Array.isArray(j?.links)) throw new Error('the model gave no list of addresses')
  return { ...readChoice(j, candidates), ms: Date.now() - t0 }
}

// ---- 3. which document, its text, its addresses ----

export const DOC_QUESTION = () => L('이 작업이 웹 주소를 읽어야 하는 문서는 아래 가운데 어느 것인가?', 'Which of these files is the document whose web addresses the work needs?')
// a file of the task (what it was given: lib/browser.js task.files) as one of the candidates the judge and the card read
const fromTask = (f) => ({ id: f.cid || `task:${f.name}`, name: f.name, kind: BF.kindOf(f.name), size: Number(f.size) || 0, from: f.from || (f.origin === 'made' ? 'artifact' : 'chat'), file: f })
const fromRoom = (c) => ({ ...c, file: BF.asTaskFile(c) })

// The document: the task's own file of that name, else the conversation's file of that name or card (identity — namedFiles), else the judge
// over the readable files of the task and the conversation (as pick_file reads them: what the person posted, what the AI made in this room,
// the linked folder, shares), else the person on a card (ask — when several may be it and someone is there).
// withheld: [{ name, path }] — files a live turn wrote that this run does not have (a task that went on from an earlier card and
// could not take that turn's card — lib/browserFiles.js settledOutputs): the room's cards at those places are older or later bytes than that
// turn's, so they are not read in its place (as pick_file does not offer them)
// → { doc } | { none: why } | { stopped }
export async function whichDocument({ user, threadId, taskFiles = [], document = '', want = '', goal = '', words = '', attended = true, withheld = [] },
  { candidatesOf = BF.fileCandidates, namedOf = BF.namedFiles, judgeOf = judge, ask = null } = {}) {
  const name = String(document || '').trim()
  const held = (c) => c.from === 'artifact' && !!c.src?.path && withheld.some((w) => w.path === c.src.path)
  const heldWhy = (c) => `"${c.name}" at that place was written by an earlier turn of the agent and this task has no file card of that turn for it, so another copy at that place is not read; tell the person, who can ask for the task again to use the file card now in the chat`
  // (a file named that is no document — a picture, a recording — is said so: its addresses cannot be read)
  const readable = (d) => (readableKind(d.kind) ? { doc: d } : { none: `"${d.name}" is not a document whose text can be read (${d.kind || 'unknown kind'}) — documents are read: ${[...TEXT_KINDS, ...DOC_KINDS].join(', ')}` })
  if (name) {
    const own = taskFiles.filter((f) => BF.sameName(f.name, name) || BF.sameName(f.path, name))
    if (own.length === 1) return readable(fromTask(own[0]))
    // (that very file of an earlier turn, by its name or place: not read, whatever else is there)
    const left = own.length ? [] : withheld.filter((w) => BF.sameName(w.name, name) || BF.sameName(w.path, name))
    if (left.length) return { none: heldWhy(left[0]) }
    // (a file of the conversation by its name — only with the person there: a run nobody watches reads the task's own files only)
    if (threadId && attended) {
      const r = await namedOf(user, threadId, [name]).catch(() => null)
      if (r?.found?.length === 1) return held(r.found[0]) ? { none: heldWhy(r.found[0]) } : readable(fromRoom(r.found[0]))
    }
  }
  // (unattended: only the task's own files — as pick_file, nobody is there to pick a file of the conversation)
  const room = threadId && attended ? await candidatesOf(user, threadId).catch(() => []) : []
  const have = new Set(taskFiles.map((f) => f.cid).filter(Boolean))
  const list = [...taskFiles.map(fromTask), ...room.filter((c) => !have.has(c.id) && !held(c)).map(fromRoom)].filter((c) => readableKind(c.kind))
  const where = threadId && attended ? 'this task\'s files, the files posted in this chat, what the AI made in this room, the room\'s linked folder and files teammates shared'
    : 'this task\'s files (this task looks in no conversation)'
  if (!list.length) return { none: `no document of this conversation can be read for addresses (looked in ${where}; documents are read: ${[...TEXT_KINDS, ...DOC_KINDS].join(', ')})` }
  const state = [BF.fileState(goal, { want: want ? L(`웹 주소를 읽을 문서 — ${want}`, `the document whose web addresses the work needs — ${want}`) : '' }),
    ...(name ? [L(`이름으로 말한 문서: ${cap(name, 160)}`, `The document named: ${cap(name, 160)}`)] : []),
    ...(words ? [L(`사람이 한 말: ${cap(words, 600)}`, `What the person said: ${cap(words, 600)}`)] : [])].join('\n')
  const r = await judgeOf({ state, question: DOC_QUESTION(), options: BF.fileOptions(list), timeoutMs: LINKS.fileMs }).catch(() => null)
  const { pick, maybe } = BF.filePick(r?.probabilities, list)
  if (pick) return { doc: pick }
  if (!attended || !ask) return { none: `it is not clear which document of this conversation holds the addresses (looked in ${where}); name the document` }
  const offer = (maybe.length ? maybe : list).slice(0, 6)
  const chosen = await ask(offer)
  if (chosen === null || chosen === undefined) return { none: 'the person did not pick a document' }
  if (chosen === 'stopped') return { stopped: true }
  return { doc: offer.find((c) => c === chosen || c.id === chosen?.id) || chosen }
}

// The document's text (the bytes as the person may read them — copy: lib/browser.js localCopy — then as text, or through the document reader).
// The same rules as reading a file of this conversation for the agent (lib/chatFileRead.js — chat_file_read): its size limit (READ_LIMITS.bytes),
// its kind by name and bytes (lib/google.js fileKind), the document reader (lib/folders/indexer.js extract), a file with no NUL in its first
// 8,000 bytes read as text, and a PDF whose pages are pictures told apart the same way (lib/pdfPages.js picturePdf). Two differences, on
// purpose: no cut at READ_LIMITS.chars (a report's footnotes and references come last), and no reading of pictures — a picture, or a PDF of
// pictures, is said so (chat_file_read reads those, by the company's model, page by page)
export async function documentText(doc, userId, { copy, extract = async (n, b) => (await import('./folders/indexer.js')).extract(n, b),
  kindOf = async (n, b) => (await import('./google.js')).fileKind(n, '', b), limits = null } = {}) {
  const max = limits?.bytes || (await import('./chatFileRead.js')).READ_LIMITS.bytes
  const { file, done } = await copy(doc.file, userId)
  try {
    const st = await fs.promises.stat(file)
    if (st.size > max) throw new Error(`the document is larger than ${Math.round(max / 1024 / 1024)} MB`)
    const buf = await fs.promises.readFile(file)
    const ext = await kindOf(doc.name || path.basename(file), buf)
    if (ext && ['md', 'markdown', 'txt', 'csv'].includes(ext)) return buf.toString('utf8')
    if (ext) {
      const r = await extract(`file.${ext}`, buf)
      if (r?.encrypted) throw new Error('the document is locked with a password')
      const { picturePdf } = await import('./pdfPages.js')
      if (ext === 'pdf' && picturePdf(r?.text, r?.pages)) throw new Error("the PDF's pages are pictures (a scan, slides): its addresses cannot be read here")
      return String(r?.text || '')
    }
    if (!buf.subarray(0, 8000).includes(0)) return buf.toString('utf8')
    throw new Error('text cannot be read from this kind of file')
  } finally { await done?.().catch(() => {}) }
}

// The whole of read_links. deps: as the parts above, plus copy (localCopy), extract and choose. → one of
//   { doc, links, left, note, candidates }          — the addresses the work needs (links may be empty: the model found none fit)
//   { doc, links: [], candidates: 0 }               — the document holds no web address
//   { doc, unsorted: [candidates], error }          — the model gave no answer (or one with no list): the first LINKS.links addresses with
//                                                     where each stands, for the task's own model to read
//   { none: why } · { stopped: true }
export async function readLinks(args, deps = {}) {
  const found = await whichDocument(args, deps)
  if (!found.doc) return found
  const doc = found.doc
  const text = await documentText(doc, args.user?.id, deps)
  const candidates = linkCandidates(text)
  if (!candidates.length) return { doc, links: [], left: 0, candidates: 0 }
  try {
    const r = await chooseLinks({ candidates, goal: args.goal, words: args.words, want: args.want, doc: doc.name }, deps.choose ? { ask: deps.choose } : {})
    return { doc, ...r, candidates: candidates.length }
  } catch (e) {
    return { doc, unsorted: candidates.slice(0, LINKS.links), candidates: candidates.length, error: e.message }
  }
}

// ---- before the task asks the person ----

// Whether a question the task is about to put to the person asks them to hand over what a document could hold — addresses, a list, a
// passage to paste or type into the chat (the 2026-12-19 recording: 「교재 URL 목록을 채팅에 붙여넣어 주시면」). The judge reads it, never
// words matched here. → true only when it is sure (bar); no judgment, or not sure: false (the card goes up — asking is the safe side)
export const PASTE_BAR = 0.7
export const PASTE_QUESTION = () => L('이 요청은 사람에게 웹 주소 · 목록 · 글처럼 문서에 들어 있을 수 있는 내용을 채팅에 붙여 넣거나 적어 달라고 하는가?',
  'Does this request ask the person to paste or type into the chat something a document could hold — web addresses, a list, a passage?')
export const PASTE_OPTIONS = () => [
  { key: 'content', label: L('예. 주소 · 목록 · 글을 붙여 넣거나 적어 달라고 한다', 'Yes: it asks them to paste or type in addresses, a list or a passage') },
  { key: 'other', label: L('아니오. 사람이 직접 해야 하는 일(로그인 · 확인 · 고르기 · 승인 · 화면에서 하는 일)을 부탁한다', 'No: it asks them to do something only they can (sign in, check, choose, approve, act on the screen)') },
]
export async function asksForContent(reason, { ask = judge } = {}) {
  const text = String(reason || '').trim()
  if (!text) return false
  const r = await ask({ state: L(`사람에게 하려는 요청: 「${cap(text, 600)}」`, `The request to the person: "${cap(text, 600)}"`), question: PASTE_QUESTION(), options: PASTE_OPTIONS(), timeoutMs: 6000 }).catch(() => null)
  return (Number(r?.probabilities?.content) || 0) >= PASTE_BAR
}

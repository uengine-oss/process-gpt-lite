// The files a browser task may give to a site (2026-11-25, production: 「AI 로 만든 문서나 대화창에 올려진 파일 내용을 브라우저 쪽으로 업로드를
// 못시키네」 — a NotebookLM podcast from a 15-page PDF the agent had made earlier in the room stopped with 「이 작업에 … PDF 파일이 첨부되어
// 있지 않아 업로드할 수 없습니다」). Not only what was attached to the request that started it: what the person can see in this
// conversation —
//   · the room's file cards: what the agent made here (its outputs, the 산출물 stack), what a 「내 PC」 CLI run carded into it (2026-12-02
//     녹화: 「이 영상을 내 유튭 계정에 올려줘」 — the run's 「VID demo.webm」 card right above is this conversation's file too) and what
//     was posted in the chat
//   · the files of the folder the room is linked to (as a member of that folder: lib/folders/service.js access)
//   · files teammates shared with the person (lib/team/shares.js — as their recipient)
// Which one the words mean ("그 PDF", 「온톨로지 보고서」) is read by the judge over the candidates' names, kinds and sizes (lib/judge.js),
// never by matching names in code. Bytes come from where the person may read them — the workspace, private storage downloads, the
// folder's git, the share's own object — into the task's private temporary folder; never through a public address.
import path from 'node:path'
import { q } from './supa.js'
import { L } from './lang.js'
import { firmJudge } from './judge.js'
import { config } from '../config.js'
import { shown, NAME_MAX, PATH_MAX, FOLDER_MAX } from './roomOutputs.js'
import { privateSeenBy } from './privateStore.js'

export const FILE_BAR = 0.6 // one file is used without asking at this
export const FILE_MAYBE = 0.2 // files the judge gives at least this are offered on a card when none is sure
export const MAX_CANDIDATES = 30
const cap = (t, n = 120) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n)
export const kindOf = (name) => { const m = /\.([a-z0-9]{1,8})$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : '' }
export const sizeText = (n) => (!n ? '' : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const FROM = { artifact: ['이 방에서 AI 가 만든 파일', 'made by the AI in this room'], local: ['이 방에서 내 PC 의 CLI 에이전트(Claude Code · Codex)가 만든 파일', "made in this room by a CLI agent on the person's PC (Claude Code, Codex)"],
  chat: ['채팅에 올린 파일', 'posted in the chat'], folder: ['연결된 지식의 파일', "in the room's linked knowledge"], share: ['동료가 공유한 파일', 'shared by a teammate'],
  mail: ['메일 첨부 파일', 'a mail attachment'] }
export const fromText = (from) => L(FROM[from]?.[0] || from, FROM[from]?.[1] || from)
// (names compared as the same text however their Hangul is composed)
const nfc = (s) => String(s ?? '').normalize('NFC')
export const sameName = (a, b) => !!a && !!b && nfc(a) === nfc(b)
// where a candidate's bytes are: the same file shown on two cards is one file, two files with one name are two
// (a 「내 PC」 run's card: the path it has in the run's folder — the same file carded again after the run wrote it again is one file, the
// newest card standing for it; lib/roomOutputs.js cardPlace says the same for 「이 방의 최근 결과물」)
const localPlace = (l) => `local:${l.folder || ''}/${l.path}`
const placeOf = (c) => c.src?.slug ? `folder:${c.src.slug}:${c.src.path}` : c.src?.share ? `share:${c.src.share}` : c.src?.local?.path ? localPlace(c.src.local)
  : c.src?.private || c.src?.key || c.src?.path || c.src?.url ? `at:${c.src.private || c.src.key || c.src.path || c.src.url}` : c.id

// one file card of the room as a candidate, or null (no name; someone else's private card)
function cardCandidate(m, user) {
  const c = m.content || {}
  const name = String(c.name || path.posix.basename(String(c.path || c.url || ''))).trim()
  if (!name) return null
  // (someone else's private card in a room shared with others — their own mail attachment, a page their task printed: not offered)
  if (c.private && !privateSeenBy(c, user.id)) return null
  // (a private card — a mail's attachment, a page a task printed — by its private key: read from the private bucket, never an address)
  // (an edited copy of a mail's attachment is the person's mail, not something the AI made — lib/mailAttachments.js; so is a Gmail
  // attachment the agent took into the chat — lib/gmailFiles.js)
  // (a 「내 PC」 run's card — lib/localAgents/chat.js fileCards: its published copy, by its address or private key)
  // (at: when the card came — two files of one name in a conversation, a person's upload and the AI's new versions of it, are told apart
  // by it: lib/officeOpen.js versions)
  return { id: `card:${m.id}`, name, size: Number(c.size) || 0, ...(m.created_at ? { at: new Date(m.created_at).toISOString() } : {}), from: m.role === 'user' ? 'chat' : c.mailAtt || c.gmailAtt ? 'mail' : c.localRun ? 'local' : 'artifact', src: { card: m.id, path: c.path || '', url: c.url || '', key: c.key || '', ...(c.private?.key ? { private: c.private.key } : {}), ...(c.video?.upload ? { video: c.video } : {}),
    ...(c.localRun?.path ? { local: { folder: String(c.localRun.folder || ''), path: String(c.localRun.path) } } : {}) } }
}

// → [{ id, name, kind, size, from, src }] newest first, one per name and place. deps: the folder and share helpers (tests)
// all: every file of the conversation, kept apart by where its bytes are, with no cap — a lookup by name (namedFiles), not a choice
export async function fileCandidates(user, threadId, { deps = {}, all = false } = {}) {
  const out = []
  const seen = new Set()
  const add = (c) => { const k = all ? placeOf(c) : `${c.from}:${c.name}`; if (seen.has(k) || (!all && out.length >= MAX_CANDIDATES)) return; seen.add(k); out.push({ ...c, kind: kindOf(c.name) }) }
  // the room's file cards — only in the person's own room
  const cards = await q(`select m.id, m.role, m.content, m.created_at from pro_messages m join pro_threads t on t.id=m.thread_id
    where m.thread_id=$1 and t.user_id=$2 and m.kind='file' order by m.created_at desc limit ${all ? 2000 : 80}`, [threadId, user.id])
  for (const m of cards) {
    const c = cardCandidate(m, user)
    if (c) add(c)
  }
  // the folder the room works in (its main), as a member
  const folders = deps.folders || await import('./folders/service.js')
  const link = deps.link !== undefined ? deps.link : await import('./folders/threadFolders.js').then((m) => m.linkOf(threadId)).catch(() => null)
  if (link?.slug) {
    try {
      const { folder } = await folders.access(link.slug, user, 'viewer')
      for (const f of (await folders.tree(folder, 'main')).filter((x) => x.kind !== 'tree' && x.kind !== 'dir').slice(0, all ? undefined : 60)) {
        add({ id: `folder:${link.slug}:${f.path}`, name: path.posix.basename(f.path), size: Number(f.size) || 0, ...(f.mtime ? { mtime: new Date(f.mtime).toISOString() } : {}), from: 'folder', src: { slug: link.slug, path: f.path } })
      }
    } catch { /* not a member: not offered */ }
  }
  // what teammates shared with this person (their recipient copy)
  // (a lookup by name that cannot read them fails, rather than saying a shared file is not there)
  const shares = deps.shares || (await q(`select id, name from pro_shares where recipient_id=$1 and revoked_at is null and tenant_id=$2 order by created_at desc limit ${all ? 500 : 30}`, [user.id, config.tenantId]).catch((e) => { if (all) throw e; return [] }))
  for (const s of shares) if (s?.name) add({ id: `share:${s.id}`, name: s.name, size: Number(s.size) || 0, from: 'share', src: { share: s.id } })
  return out
}

// What a live agent turn of the person's wrote so far (lib/agent.js keeps its file_artifact list on the turn as turn.made — their cards go
// up only after the answer): the files it wrote (not paths its answer only named), in its workspace — never the person's uploads there.
// stream: the copy the agent's stream named for it, where this server cannot see the workspace
export function turnFiles(turn) {
  return (Array.isArray(turn?.made) ? turn.made : [])
    .filter((f) => f?.path && !f.collected && String(f.path).startsWith('/workspace/') && !String(f.path).startsWith('/workspace/uploads/') && !String(f.path).split('/').includes('..'))
    .map((f) => ({ id: `turn:${f.path}`, name: String(f.name || path.posix.basename(f.path)), kind: kindOf(f.name || f.path), size: 0, from: 'artifact',
      src: { path: f.path, ...(typeof f.src === 'string' && /^https?:\/\//.test(f.src) ? { stream: f.src } : {}) } }))
}

// Snapshot just this attended turn's outputs before their cards are posted.
// A private handoff may include copies under different names. Leave those
// turns to the existing explicit lookup and post-turn privacy checks.
export function currentOutputs(turn) {
  if (turn?.handed?.hashes?.size || turn?.stopped) return []
  return turnFiles(turn).filter(c => {
    const p = c.src.path
    return typeof p === 'string' && p === path.posix.normalize(p) && !turn.handed?.paths?.has(p)
  }).reverse().slice(0, MAX_CANDIDATES)
}

const liveOutput = c => c.id?.startsWith('turn:')
const candidateSource = c => liveOutput(c) ? L('이번 작업', 'current task') : fromText(c.from)

// The new output and an earlier card at the same workspace path are one
// candidate. Explicit attachments stay on the task and are never replaced.
export function pickCandidates(posted, outputs = [], held = [], max = MAX_CANDIDATES) {
  const ids = new Set(held.map(f => f.cid).filter(Boolean))
  const paths = new Set(held.filter(f => f.from === 'artifact').map(f => f.path).filter(Boolean))
  const result = []
  for (const c of [...outputs, ...posted]) {
    const p = c.from === 'artifact' && c.src?.path
    if (ids.has(c.id) || (p && paths.has(p))) continue
    if (p) paths.add(p)
    ids.add(c.id)
    result.push(c)
    if (result.length === max) break
  }
  return result
}

// Keep the current output visible even when the judge's uncertain shortlist
// only mentions old cards. The label is for the choice, never the upload name.
export function offerFiles(list, r = {}) {
  // (only: the files of one name the words wrote — nothing else is offered beside them)
  if (r.only?.length) list = r.only
  const choices = r.maybe?.length ? r.maybe : list
  const live = list.filter(liveOutput)
  const offered = [...new Set([...live.slice(0, 2), ...choices, ...live])].slice(0, 6)
  if (!offered.some((c, i) => offered.some((b, j) => i !== j && sameName(c.name, b.name)))) return offered
  return offered.map((c, i) => ({ ...c, label: `${i + 1} · ${candidateSource(c)} · ${c.name}` }))
}

// Live files can use the validated stream copy the agent provided, but they
// are not user attachments. The normal per-site upload checks still apply.
export const pickedTaskFile = c => ({ ...asTaskFile(c), origin: liveOutput(c) ? 'agent' : 'picked' })

// A task that goes on from an earlier card (resume, carry on) gets that card's files, which keep where a file is but never the
// agent's signed stream copy (lib/browser.js keptFiles). So a file the earlier run took from the live turn (turn:<path>) is taken
// again as the card that turn posted for that path when it ended: the agent's card at that path after the earlier task's card.
// An older card at the path is a previous turn's bytes and is never used. When there is no such card, or a later turn posted the
// path again, the file stays as it was: it is not given, and nothing else is given in its place (lib/browser.js localCopy).
export async function settledOutputs(user, threadId, files, since) {
  const live = (files || []).filter((f) => String(f?.cid || '').startsWith('turn:') && typeof f.path === 'string' && f.path)
  if (!live.length || !threadId || !since) return files
  const rows = await q(`select m.id, m.role, m.content, m.created_at from pro_messages m join pro_threads t on t.id=m.thread_id
    where m.thread_id=$1 and t.user_id=$2 and m.kind='file' and m.role='agent' and m.created_at >= $3 and m.content->>'path' = any($4::text[])
    order by m.created_at limit 100`, [threadId, user.id, since, [...new Set(live.map((f) => f.path))]])
  return files.map((f) => {
    if (!live.includes(f)) return f
    const cards = rows.filter((m) => m.content?.path === f.path).map((m) => cardCandidate(m, user)).filter(Boolean)
    return cards.length === 1 && cards[0].from === 'artifact' ? { ...asTaskFile(cards[0]), origin: f.origin || 'agent' } : f
  })
}

// The files the agent names for a browser task (browser_task files — 2026-11-29 production: NotebookLM could not import a blog link; the
// agent had made a PDF of the article in the room, and the task never had it: 「url로 못 올리기 때문에 받아서 올려야 되는데, 파일을 만들어
// 놨어. 얘가 pdf로. 근데 여기 올리지를 못 하고 있어」). Each name is looked up among every file of this conversation (the set pick_file reads,
// with no cap) and what the live turn wrote so far (turn), by identity only, never by meaning: the path it is kept at, the file's own name,
// or the last part of a path the agent gives (its workspace copy, /workspace/…/x.pdf). A name that fits more than one file gives none of
// them (ambiguous: where each is from, its size and path). → { found: [candidate], missing: [name], ambiguous: [{name, options}],
// dropped: [name] (past the MAX_NAMED a task takes) } — nothing is looked up without a thread (nobody to give files for)
export const MAX_NAMED = 10
// (a card's id and when it came too — what the agent gives to pick one of them again: [이 방의 최근 결과물] names cards the same way)
const described = (c) => ({ name: c.name, from: FROM[c.from]?.[1] || c.from, ...(c.src?.card ? { card: `card:${c.src.card}` } : {}), ...(c.at ? { at: c.at } : {}), ...(c.size ? { size: c.size } : {}), ...(c.src?.path ? { path: c.src.path } : {}),
  ...(c.src?.local?.path && !c.src?.path ? { path: c.src.local.path, ...(c.src.local.folder ? { folder: c.src.local.folder } : {}) } : {}) })
// a 「내 PC」 card by the path it has in its run's folder (as 「이 방의 최근 결과물」 gives it), with or without the folder's name before it
const localPath = (c, n) => !!c.src?.local?.path && [c.src.local.path, `${c.src.local.folder}/${c.src.local.path}`, shown(c.src.local.path, PATH_MAX).trim(),
  `${shown(c.src.local.folder, FOLDER_MAX)}/${shown(c.src.local.path, PATH_MAX)}`.trim()].some((x) => sameName(x, n))
// 「[이 방의 최근 결과물]」 gives each file as its card's id too (card) and its name in the form it shows (lib/roomOutputs.js shown — a long
// name cut in its middle): both are this conversation's file by identity
const cardHandle = (c, n) => !!c.src?.card && (sameName(String(c.src.card), n) || sameName(`card:${c.src.card}`, n))
const shownName = (c, n) => sameName(c.name, n) || sameName(shown(c.name, NAME_MAX).trim(), n)
export async function namedFiles(user, threadId, names, { list = null, turn = null, deps = {} } = {}) {
  const asked = [...new Set((Array.isArray(names) ? names : []).map((n) => nfc(n).trim()).filter(Boolean))]
  const wanted = asked.slice(0, MAX_NAMED), dropped = asked.slice(MAX_NAMED)
  if (!wanted.length || !threadId) return { found: [], missing: wanted, ambiguous: [], dropped }
  // (a card of a file the turn wrote is the same file: one per place)
  const all = [], seen = new Set()
  for (const c of [...(list || await fileCandidates(user, threadId, { deps, all: true })), ...turnFiles(turn)]) {
    const k = placeOf(c)
    if (!seen.has(k)) { seen.add(k); all.push(c) }
  }
  const found = [], missing = [], ambiguous = []
  for (const n of wanted) {
    const base = path.posix.basename(n)
    const hits = [all.filter((c) => sameName(c.src?.path, n) || localPath(c, n) || cardHandle(c, n)), all.filter((c) => shownName(c, n)),
      all.filter((c) => sameName(c.name, base) || sameName(c.src?.path && path.posix.basename(c.src.path), base))].find((t) => t.length) || []
    if (!hits.length) missing.push(n)
    // (cards: how many of them are the room's cards — one name's cards are versions of one document: lib/officeOpen.js numbers them)
    else if (hits.length > 1) ambiguous.push({ name: n, options: hits.slice(0, 5).map(described), cards: hits.filter((c) => c.src?.card).length })
    else if (!found.includes(hits[0])) found.push(hits[0])
  }
  return { found, missing, ambiguous, dropped }
}

// What the judge reads: the task (or what the person said), what the page wants (a kind, when known), and the candidates
export const FILE_QUESTION = () => L('이 작업이 사이트에 올려야 하는 파일은 아래 가운데 어느 것인가?', 'Which of these files is the one this task has to give to the site?')
// (how long ago it came: 「아까 만든 표」 · 「방금 올린 파일」 is told by it)
const agoText = (at, now = Date.now()) => { const m = at ? Math.round((now - new Date(at).getTime()) / 60000) : NaN; return !Number.isFinite(m) || m < 0 ? '' : m < 1 ? L(' · 방금', ' · just now') : m < 60 ? L(` · ${m}분 전`, ` · ${m} min ago`) : m < 1440 ? L(` · ${Math.round(m / 60)}시간 전`, ` · ${Math.round(m / 60)} h ago`) : L(` · ${Math.round(m / 1440)}일 전`, ` · ${Math.round(m / 1440)} d ago`) }
export const fileOptions = (list) => [...list.map((c, i) => ({ key: `f${i}`, label: `${cap(c.name, 100)} · ${c.kind || L('형식 모름', 'unknown kind')}${c.size ? ` · ${sizeText(c.size)}` : ''} · ${candidateSource(c)}${agoText(c.at)}` })),
  { key: 'none', label: L('이 가운데 맞는 파일이 없다', 'None of these') }]
export const fileState = (goal, { want = '' } = {}) => [L(`작업: ${cap(goal, 600)}`, `Task: ${cap(goal, 600)}`), ...(want ? [L(`찾는 파일: ${cap(want, 200)}`, `The file it looks for: ${cap(want, 200)}`)] : [])].join('\n')
// probabilities → { pick: candidate | null, maybe: [candidates] (the ones worth offering when none is sure) }
export function filePick(probabilities, list, { bar = FILE_BAR, maybe = FILE_MAYBE } = {}) {
  const pr = probabilities || {}
  const ranked = list.map((c, i) => [c, pr[`f${i}`] || 0]).sort((a, b) => b[1] - a[1])
  const [best, second] = ranked
  // sure: one at the bar, no other close, and "none of these" not close either (2026-11-25 review: one file and a weak "none" attached it)
  const none = Number(pr.none) || 0
  const twins = best && list.filter(c => sameName(c.name, best[0].name))
  if (twins?.length > 1 && twins.some(liveOutput)) return { pick: null, maybe: twins }
  if (best && best[1] >= bar && !(second && second[1] >= maybe) && none < maybe) return { pick: best[0], maybe: [] }
  return { pick: null, maybe: ranked.filter(([, p]) => p >= maybe).map(([c]) => c) }
}
// one a name and origin, the newest (the lists come newest first) — what fileCandidates gives without `all`; this turn's own output apart
export const latest = (list) => { const seen = new Set(); return (list || []).filter((c) => { const k = `${liveOutput(c) ? 'turn' : c.from}:${nfc(c.name)}`; if (seen.has(k)) return false; seen.add(k); return true }) }
// where a file sits, for telling versions of one file from two files of one name: a folder's or a share's own place, a file of the agent's
// workspace by its path (the live output of this turn and its card later are one place); a card with no path of its own is a version of the
// room's file of that name
const seat = (c) => (c.src?.slug || c.src?.share ? placeOf(c) : c.from === 'artifact' && c.src?.path ? `at:${c.src.path}` : `${c.from}:${nfc(c.name)}`)
const newestOf = (list) => { const seen = new Set(); return list.filter((c) => { const k = seat(c); if (seen.has(k)) return false; seen.add(k); return true }) }
// every file of the conversation; a part of it that cannot be read (a teammate's shares) does not lose the rest
export const allCandidates = (user, threadId) => fileCandidates(user, threadId, { all: true }).catch(() => fileCandidates(user, threadId))
// The files whose whole name (with its extension) is written in these words — by identity, as namedFiles looks a name up, never by meaning
// (2026-12-27 production, change browser-agent-keeps-goal: the goal said the file's exact name and the task started with none — the reading
// of it had not come within 6 s — and the person was asked which of six files it was). A name inside a longer name that is written there is
// not its own mention (「표.xlsx」 in 「근무표.xlsx」). → { found: [candidate] (in the order written), twins: [[candidates of one name]] — two files
// of one name are told apart by the person, never by this }
export function writtenFiles(list, words) {
  const text = nfc(words).toLowerCase()
  const taken = []
  const at = new Map()
  const names = [...new Set((list || []).map((c) => nfc(c.name).trim().toLowerCase()))].filter((n) => /[^.]\.[a-z0-9]{1,8}$/.test(n)).sort((a, b) => b.length - a.length)
  for (const n of names) {
    for (let i = text.indexOf(n); i >= 0; i = text.indexOf(n, i + 1)) {
      if (taken.some(([a, b]) => i < b && i + n.length > a)) continue
      // (part of a longer name no candidate has — 「우리근무표.xlsx」 for 「근무표.xlsx」 — is another file)
      if (/[\p{L}\p{N}_-]/u.test(text[i - 1] || '') || /[\p{L}\p{N}]/u.test((text[i + n.length] || '').replace(/[가-힣]/, ''))) continue
      taken.push([i, i + n.length])
      if (!at.has(n)) at.set(n, i)
    }
  }
  const found = [], twins = []
  for (const [n] of [...at].sort((a, b) => a[1] - b[1])) {
    // (files of one name in one place are versions of one file: the newest; in two places they are two files, told apart by the person)
    const same = newestOf(list.filter((c) => nfc(c.name).trim().toLowerCase() === n))
    if (same.length === 1) found.push(same[0]); else twins.push(same)
  }
  return { found, twins }
}

// → { pick, maybe, probabilities, via, ms, tries } — nothing to choose from, or a judge that cannot answer: no file (tries: why it did not)
export async function readFile(list, goal, { want = '', ask } = {}) {
  const t0 = Date.now()
  if (!list.length) return { pick: null, maybe: [], probabilities: {}, ms: 0 }
  try {
    const r = await firmJudge({ state: fileState(goal, { want }), question: FILE_QUESTION(), options: fileOptions(list) }, { ms: FILE_JUDGE_MS, ...(ask ? { ask } : {}) })
    return { ...filePick(r?.probabilities, list), probabilities: r?.probabilities || {}, via: r?.via || '', ms: Date.now() - t0, ...(r?.tries?.length ? { tries: r.tries } : {}) }
  } catch (e) {
    return { pick: null, maybe: [], probabilities: {}, via: 'none', ms: Date.now() - t0, error: e.message, tries: e.tries || [] }
  }
}
const FILE_JUDGE_MS = 12000

// A candidate as one of the task's files (what attach_file uses): where its bytes are, never a public address for a page
export function asTaskFile(c) {
  return { name: c.name, cid: c.id, ...(c.size ? { size: c.size } : {}), from: c.from, ...(c.src?.private ? { private: { key: c.src.private } } : {}), ...(c.src?.path ? { path: c.src.path } : {}), ...(c.src?.key ? { key: c.src.key } : {}), ...(c.src?.url ? { url: c.src.url } : {}),
    ...(c.src?.stream ? { stream: c.src.stream } : {}), ...(c.src?.video ? { video: c.src.video } : {}),
    ...(c.src?.slug ? { folder: { slug: c.src.slug, path: c.src.path } } : {}), ...(c.src?.share ? { share: c.src.share } : {}) }
}
// The bytes of a folder file or a share, read as the person (the room's own cards go by their workspace path or storage key —
// lib/browser.js localCopy). → Buffer, or null when this is not one of those
export async function bytesOf(user, f, { deps = {} } = {}) {
  if (f.folder?.slug) {
    const folders = deps.folders || await import('./folders/service.js')
    const { folder } = await folders.access(f.folder.slug, user, 'viewer')
    return Buffer.from(await folders.readBlob(folder, 'main', f.folder.path))
  }
  if (f.share) {
    const shares = deps.shares || await import('./team/shares.js')
    return (await shares.bytes(user, f.share)).buf
  }
  return null
}

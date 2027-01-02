// 프로젝트에서 한 일 → 프로세스 마이닝(2026-12-04 녹화 지적 8, 설계 docs/process-map/design.md 2026-12-04 · openspec/changes/archive/2026-12-04-project-to-map).
// 사용자: 「이렇게 프로젝트 안에서 동작을 할 때, 이거는 일종의 프로세스로 나중에 정립할… 프로세스 마이닝에 좋은 하나의 한 턴이 되는 거지」 · 「발견이 잘
// 안 되면, 여기 프로젝트에서 직접 이 내용을 프로세스 마이닝으로 전달, 이렇게 말로 우리가 전달할 수도 있겠지」.
//   1 기록(recordTurn): 프로젝트에서 일을 한 에이전트 턴 하나 → 한 건(case = 프로젝트 하나, `project:<thread id>`)의 사건들 — 계획에서 끝낸(done)
//     단계마다 하나(누가: 그 사람의 에이전트 · 언제: 그 턴 안에서 차례로). handover_events 에 쌓는다 — 마이너 · 지도 셈(ontology/build.js)이 그대로 읽는다.
//     handover_events 는 Process GPT 와 함께 쓰는 테이블이라 바꾸지 않는다(sql/033): source 검사가 'project' 를 받으면 그 값으로, 아니면(지금의 운영 ·
//     개발) agent_delegation 으로 쓰고 artifact_refs 의 표식 {origin:'project'} 로 프로젝트에서 온 것임을 남긴다. 그 테이블은 회사 사람 누구나 읽을 수
//     있는 기록이라(Process GPT 의 화면 · 마이너) 남는 글은 일반적인 단계 이름뿐이다: 사람이 한 요청 문장은 쓰지 않고(프로젝트의 메시지에만 — 주인의
//     근거 화면이 거기서 읽는다, ontology/evidence.js), 이 건만의 낱말(회사 사람 · 고객 이름, 제목 · 파일 이름에서 모델이 이름으로 읽은 낱말 —
//     privateWordsOf)이 든 단계와 모델이 이름이 들었다고 읽은 단계(namedTexts — 데이터에도 제목에도 없는 고객 이름)는 통째로 쓰지 않는다, 파일은 형식(확장자)만. 일을 한 턴만(도구를 부르거나 파일을 만들었고, 끝낸 단계가 있고, 앞단 계획이 가벼운 답 light 가 아닌 턴 — 말뜻이 아니라
//     턴이 한 일의 모양으로), 사람이 직접 한 요청만(shouldRecord), 답 하나에 한 번(trigger_message_uuid = 그 턴의 답 · 단계 번호), 건의 차례는 답의
//     차례(그 방의 앞 답 뒤에서 — 먼저 쓰인 턴이 있어도).
//   2 말로 보내기(sendByWords): 프로젝트에서 「이 프로젝트 내용을 프로세스 지도로 보내」 → 라우터 도구 send_to_process_map → 이 프로젝트의
//     요청 · 끝낸 단계(순서대로, 이 건만의 낱말이나 모델이 읽은 이름이 든 것은 통째로 빼고)를 재료로 말로 고치기의 계획(editmap.js planEdit — 프롬프트 edit-map, 재료 kind project)을 만들고,
//     관리자의 「적용」이 아닌 제안 넣기(editmap.js proposeNew — 새 프로세스 하나, 단계 「제안」, 띠 project 「프로젝트에서」)로 지도에 둔다.
//     프로세스 이름은 모델이 짓는다(프로젝트 제목은 주지 않는다). 이름 · 설명 · 단계 · 역할 · 조건의 글에 이 건만의 낱말이 있으면 보내지 않는다. 사람이 직접 적은
//     말일 때만, 프로젝트 하나에 프로세스 하나(다시 보내면 같은 프로세스를 새 흐름으로). 보낸 프로세스는 관리자가 채택하기 전까지 아무것도 하지 않는다
//     (ontology/events.js inertProcess — 동료의 시작 카드 · 짝짓기 후보가 아니다).
//   3 포크의 일생(recordFork, 2026-12-07 change project-process-preview): 위임(누가 해 달라고 한 일을 다른 사람이 포크로 가져감)과 자발적 포크,
//     병합 요청, 병합을 같은 건의 사건으로 — 그 일을 한 사람이 한 단계(에이전트가 아니라 사람: 역할은 쓰지 않고 지도 셈이 그 사람의 회사 역할을
//     읽는다, pro_role_assignments). 포크한 사람이 작업본에서 시킨 일은 1 그대로 그 사람의 에이전트 단계다. 단계 이름은 정해 둔 네 가지라 이
//     건만의 낱말이 들 자리가 없다. 새 화면 · 경로 · 테이블 없이 기존 마이닝(지도 셈의 「새로 발견」)이 그대로 읽는다.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { newPool } from './dbGuard.js'
import { q } from './supa.js'
import { maskPii } from './policy/pii.js'
import { L } from './lang.js'
import { CUSTOMER_STAND_IN } from './mining/recorder.js'

const T = () => config.tenantId
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
export const ORIGIN = 'project'
// a project's case: its thread (a uuid — the same id never reaches two companies)
export const caseOfProject = (threadId) => `project:${threadId}`
export const isProjectCase = (caseId) => String(caseId || '').startsWith('project:')
// a handover_events row that came from a project: the source itself, or — where the table does not take that source — the mark on its refs
export const isProjectRow = (r) => r?.source === ORIGIN || (Array.isArray(r?.artifact_refs) && r.artifact_refs.some((a) => a?.origin === ORIGIN))
// the same test in SQL, on handover_events aliased `h` (ontology/evidence.js · history.js · streams.js)
export const PROJECT_ROW_SQL = (h = 'h') => `(${h}.source = '${ORIGIN}' or ${h}.artifact_refs @> '[{"origin":"${ORIGIN}"}]'::jsonb)`
// a project row's mark: {type:'origin', origin:'project', thread, msg (the answer), said (the person's message), kind:'step', step}
// — kind tells where the step came from: 'step' an agent's step of a turn (recordTurn), 'fork' a fork's step (recordFork — fork: its id, by:
// the person who did it). Another source of a project's steps takes a kind of its own
export const originOf = (r) => (Array.isArray(r?.artifact_refs) ? r.artifact_refs.find((a) => a?.type === 'origin' && a?.origin === ORIGIN) || null : null)

// ---------- 1 a turn → its steps (pure) ----------
// Did the turn do work — by what it did, never by what its words say: at least one step of its plan done, a tool called or a file made, and
// not a turn the front plan read as light (a short answer from what is known, one lookup — lib/turnPlan.js) unless it made a file.
// content: the answer's (plan · work — the trail of tool calls, lib/workTrail.js); files: the file cards the turn posted
export function didWork(content, files = []) {
  const plan = content?.plan
  const steps = Array.isArray(plan?.steps) ? plan.steps : []
  if (!steps.some((s) => s?.state === 'done' && clean(s.text))) return false
  const work = Array.isArray(content?.work) ? content.work : []
  if (!work.length && !files.length) return false
  return plan.tier !== 'light' || files.length > 0
}

// What the person asked in a turn (pure): what the front plan understood (a sentence the model wrote), else the person's own first line.
// It stays in the project: the material of a send (sendByWords) and the owner's evidence (ontology/evidence.js reads it from the turn's two
// messages) — never handover_events, which everyone in the company can read. said · answer: the message rows ({id, created_at, content})
export function requestOf({ said = null, answer = null } = {}) {
  const plan = answer?.content?.plan
  const asked = plan && (plan.source === 'front' || plan.resumed) ? clean(plan.understood) : clean(String(said?.content?.text || '').split('\n').find((x) => x.trim()))
  return maskPii(asked).slice(0, 240)
}

// One finished turn → its steps [{kind: 'step', label, at, msg, said, step, turn, t0, files?}], in order: each step the plan marks done, with
// the label the plan has (the agent's to-dos, else the front plan's steps — model-written). Steps carry no times of their own: they are spread
// over the turn, the last at the answer. A turn that asked, stopped or did no work → [].
// said: the person's message row {id, created_at, content}; answer: the answer row {id, created_at, content}; files: [{name}] (kept: the kind
// only — the extension; a file's name can name the customer, and its link is the owner's). Every step carries the answer (turn: its id — the
// row's trigger), the person's message (said — where the owner's evidence reads the request) and the turn's start (t0 — retime spreads the
// steps again when the turn has to start later)
const spread = (start, end, i, n) => new Date(start + Math.round(((end - start) * (i + 1)) / n)).toISOString()
// a file the turn made → {kind} (its extension, lower case — structure, not meaning): one to eight letters or digits after the last dot,
// else none (「회의록 12.04 가람컨설팅」 has no extension — what follows its dot is a name, not a kind); none → null
const EXT = /^[a-z0-9]{1,8}$/i
const extOf = (name) => { const n = String(name || '').trim(); const dot = n.lastIndexOf('.'); const x = dot > 0 ? n.slice(dot + 1) : ''; return EXT.test(x) ? x.toLowerCase() : '' }
export function fileRef(f) {
  const kind = extOf(f?.name)
  return kind ? { kind } : null
}
export function turnEvents({ said = null, answer, files = [] } = {}) {
  const c = answer?.content || {}
  const plan = c.plan
  if (!plan || (plan.state && plan.state !== 'done') || c.stopped || !didWork(c, files)) return []
  const steps = plan.steps.filter((s) => s?.state === 'done' && clean(s.text))
  const end = new Date(answer.created_at || Date.now()).getTime()
  const start = Math.min(end, new Date(said?.created_at || end).getTime())
  const turn = String(answer.id)
  const t0 = new Date(start).toISOString()
  const made = files.map(fileRef).filter(Boolean)
  return steps.map((s, i) => ({ kind: 'step', label: maskPii(clean(s.text)).slice(0, 160), at: spread(start, end, i, steps.length), msg: turn, said: said?.id ? String(said.id) : null,
    step: i + 1, turn, t0, ...(i === steps.length - 1 && made.length ? { files: made } : {}) }))
}

// ---------- what stays in the project (names from the company's own data · the model's reading of what the project writes) ----------
// The names a project's case must not carry into the company's shared records (handover_events, the map's graph and its history) nor into
// the model that names a sent process:
//   - the names the company's own data holds — its people (pro_profile.name, else a username that is not an address) and its customers
//     (pro_mining_cases.customer — not our stand-in for a mail that named none, NO_CUSTOMER): always;
//   - the words of the project's title and of its files' names that name this one case — a person, company, customer, product, place:
//     which of them is the model's reading (namesAmong — one reading per project, kept; an item at NAME_BAR or more is a name), with the
//     name it holds (「가람컨설팅에서」 → 「가람컨설팅」 — taken only when the word holds it). No reading: every word of the title and of the
//     file names (the safe side). A word is never let through because it is in the company's other records (another project's step could
//     hold a customer's name);
//   - what the project's own words hold — step names, requests, the person's words, a planned process's texts — read the same way
//     (namedTexts): a text the model reads as holding a name is left out whole (no reading: every text).
// A text holds a private form by a comparison of forms, not a reading of meaning (privateIn): a name of letters and digits only (「Kim」, 「QA」)
// is a whole run of letters and digits in the text, never part of a longer one (「Kimchi」, 「email」); any other name is inside the text with
// the spaces and marks taken out of both (「가람 컨설팅에」 holds 「가람컨설팅」). A title's or file's word the model gave no name for counts
// without its last syllable too (「가람컨설팅의」 → 「가람컨설팅」). Texts are compared in one Unicode form (NFC — a Mac's file names come
// decomposed). A step that holds one is not written at all, and a request or the person's words that hold one do not go to the model.
const nfc = (s) => String(s ?? '').normalize('NFC')
const bare = (w) => nfc(w).toLowerCase().replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '')
const wordsIn = (s) => nfc(s).split(/[\s\p{P}\p{S}]+/u).map(bare).filter((w) => [...w].length >= 2)
const squash = (s) => nfc(s).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
const LATIN = /^[a-z0-9]+$/
const SYLLABLE = /^[가-힣]$/
// our own stand-in for the customer of a mail that named none (lib/mining/recorder.js CUSTOMER_STAND_IN — lib/mail.js shows it): not a name.
// Cases opened before kept it in pro_mining_cases.customer; they are written without one now (null — the screens show the stand-in)
const NO_CUSTOMER = new Set(Object.values(CUSTOMER_STAND_IN).map((c) => squash(c)))
export const isStandIn = (c) => NO_CUSTOMER.has(squash(c))
// the names (people · customers, whole and word by word) and the judged words ({word, name} — the name the model found in the word; without
// one, the word and its form without the last syllable) → the private forms, lower case, without spaces (pure)
export function privateTerms({ names = [], judged = [] } = {}) {
  const out = new Set()
  for (const n of names) {
    const whole = squash(n)
    if ([...whole].length >= 2) out.add(whole)
    for (const w of wordsIn(n)) out.add(squash(w))
  }
  for (const j of judged) {
    const { word = '', name = '' } = typeof j === 'string' ? { word: j } : (j || {})
    const found = squash(name)
    if ([...found].length >= 2) { out.add(found); continue }
    const ch = [...squash(word)]
    if (ch.length < 2) continue
    out.add(ch.join(''))
    if (ch.filter((c) => SYLLABLE.test(c)).length >= 3 && SYLLABLE.test(ch.at(-1))) out.add(ch.slice(0, -1).join(''))
  }
  return [...out].filter((t) => [...t].length >= 2)
}
// the private forms a text holds → [form] (pure)
export function privateIn(text, terms = []) {
  const runs = new Set(nfc(text).toLowerCase().match(/[a-z0-9]+/g) || [])
  const flat = squash(text)
  return terms.filter((t) => (LATIN.test(t) ? runs.has(t) : flat.includes(t)))
}
// a text, or '' when it holds a private form (pure)
export const cleanOf = (text, terms = []) => (privateIn(text, terms).length ? '' : clean(text))

// The model's reading (skills/process-discovery/prompts/private-names.md): for each item — a word of a project's title or file names, or a
// short text written in the project — the chance that it is or holds a name pointing at this one case, and that name as the item writes it.
// One reading per item per project (kept here, by the project — `readings`); items not read yet are read together, a few dozen a call.
// What is kept is small: an item's hash (not its text) → 0 (no name), 1 (a name, none written) or the name the model wrote — at most
// READINGS_MAX projects × PER_PROJECT items, the least recently used going first (some 70 bytes an item: about 10 MB at the most).
// ask (tests): the reading of {title, files, items} → {item: {p, name?}}
export const NAME_BAR = 0.5
const READ_BATCH = 24
const READ_MAX = 120 // items one reading takes; past them: names (the safe side)
const PER_PROJECT = 300
const READINGS_MAX = 500
const NAME_MAX = 60
const readings = new Map()
export const _readings = readings
const textKey = (t) => nfc(clean(t)).slice(0, 300)
const hashOf = (item) => crypto.createHash('sha1').update(item).digest('base64url').slice(0, 16)
export async function askNames({ title = '', files = [], items = [] }, { json = null } = {}) {
  const chatJson = json || (await import('./llm.js')).chatJson
  const J = await import('./judge.js')
  const { prompt, promptTag } = await import('./ontology/discovery.js')
  const j = await chatJson(await prompt('private-names'), JSON.stringify({ ask: 'names', title, files, items: items.map((text, i) => ({ i, text })) }),
    { model: config.llm.fastModel, temperature: 0, timeoutMs: J.LLM_WAIT_MS(), maxTokens: J.tokensFor(''), effort: 'low', prompt: await promptTag('private-names') })
  const list = j?.names
  if (!Array.isArray(list)) throw new Error('the model did not weigh the items')
  const out = {}
  for (const r of list) {
    const i = Number(r?.i)
    if (!Number.isInteger(i) || i < 0 || i >= items.length || typeof r?.p !== 'number' || r.p < 0 || r.p > 1) continue
    // (the name only as the item holds it — a structural check, spaces and marks aside; else none, and the item's own forms stand)
    const name = clean(r.name)
    const held = name && [...squash(name)].length >= 2 && squash(items[i]).includes(squash(name))
    out[items[i]] = { p: r.p, ...(held ? { name: nfc(name) } : {}) }
  }
  return out
}
// a model's answer for an item → what is kept: 0 (no name), 1 (a name, none written), or the name
const keptOf = (v) => (v && v.p < NAME_BAR ? 0 : (typeof v?.name === 'string' && v.name.length <= NAME_MAX ? v.name : 1))
// the reading of `items` for a project → item → what is kept (undefined: not read — past READ_MAX), or null when the model gave no reading
// (nothing is kept then: asked again next time). The items asked now are the project's most recent ones (kept the longest)
async function readNames({ thread = '', title = '', files = [], items = [] }, { ask = askNames } = {}) {
  const key = `${T()}|${nfc(thread || title)}`
  const seen = readings.get(key) || new Map()
  const asked = [...new Set(items)]
  const todo = asked.filter((w) => !seen.has(hashOf(w))).slice(0, READ_MAX)
  if (todo.length) {
    const chunks = []
    for (let i = 0; i < todo.length; i += READ_BATCH) chunks.push(todo.slice(i, i + READ_BATCH))
    const got = await Promise.all(chunks.map((c) => ask({ title: nfc(title), files: files.map(nfc), items: c })))
      .catch((e) => { console.warn('[project-mining] names', e.message); return null })
    if (!got) return null
    for (const g of got) for (const [w, v] of Object.entries(g || {})) seen.set(hashOf(w), keptOf(v))
  }
  const out = new Map(asked.map((w) => [w, seen.get(hashOf(w))]))
  for (const w of asked) { const h = hashOf(w); if (seen.has(h)) { const v = seen.get(h); seen.delete(h); seen.set(h, v) } }
  while (seen.size > PER_PROJECT) seen.delete(seen.keys().next().value)
  readings.delete(key)
  if (seen.size) readings.set(key, seen)
  while (readings.size > READINGS_MAX) readings.delete(readings.keys().next().value)
  return out
}
const isName = (v) => v !== 0
// the items that are or hold a name (p ≥ NAME_BAR, or not read) → {names: [{word, name?}], read}; no reading at all: every item (read false)
export async function namesAmong({ thread = '', title = '', files = [], words = [] } = {}, { ask = askNames } = {}) {
  const items = [...new Set(words.map(nfc).filter(Boolean))]
  if (!items.length) return { names: [], read: true }
  const seen = await readNames({ thread, title, files, items }, { ask })
  if (!seen) return { names: items.map((word) => ({ word })), read: false }
  return { names: items.filter((w) => isName(seen.get(w))).map((w) => ({ word: w, ...(typeof seen.get(w) === 'string' ? { name: seen.get(w) } : {}) })), read: true }
}
// the project's own texts (step names, requests, the person's words, a planned process's texts) read for names → {holds(text) → bool, names:
// [the names found in them], read}; no reading: every text holds one (read false — the safe side). ask (tests): askNames' stand-in
export async function namedTexts({ thread = '', title = '', files = [] } = {}, texts = [], { ask = askNames } = {}) {
  const items = [...new Set(texts.map(textKey).filter(Boolean))]
  const { names, read } = await namesAmong({ thread, title, files, words: items }, { ask })
  const hit = new Set(names.map((n) => n.word))
  return { holds: (t) => !read || hit.has(textKey(t)), names: names.map((n) => n.name).filter(Boolean), read }
}
// a file's name without its extension
const stemOf = (name) => { const n = nfc(clean(name)); const x = extOf(n); return x ? n.slice(0, -(x.length + 1)) : n }
// a project's private forms, read now: the company's people and customers, and the words of the project's title and its files' names
// that the model reads as names (namesAmong) → {terms, read}; read false: the model gave no reading — every word of the title and the file
// names is in terms (the safe side), and a caller that would write or send by them does neither now. files: the names of files not posted
// yet (the turn's own). deps (tests): read · ask
export async function privateWordsOf({ thread = null, title = '', files = [] } = {}, { read = q, ask = askNames } = {}) {
  const [people, customers, filed] = await Promise.all([
    read(`select coalesce(nullif(p.name, ''), case when u.username like '%@%' then null else u.username end) as name from users u
            left join pro_profile p on p.user_id::text = u.id::text where u.tenant_id = $1 and not coalesce(u.is_agent, false)`, [T()]),
    // (a company that never ran the mail mining has no table rows — and no customers named there)
    read(`select distinct customer from pro_mining_cases where tenant_id = $1 and coalesce(customer, '') <> ''`, [T()]).catch(() => []),
    thread ? read(`select distinct content->>'name' as name from pro_messages where thread_id = $1 and kind = 'file' and coalesce(content->>'name', '') <> ''`, [thread]).catch(() => []) : [],
  ])
  const names = [...people.map((r) => r.name), ...customers.map((r) => r.customer).filter((c) => !isStandIn(c))].filter(Boolean)
  const known = new Set(privateTerms({ names }))
  const fileNames = [...new Set([...filed.map((r) => r.name), ...files].map(stemOf).filter(Boolean))].slice(0, 20)
  const words = [...new Set([title, ...fileNames].flatMap(wordsIn))].filter((w) => !known.has(squash(w)))
  const { names: judged, read: wasRead } = await namesAmong({ thread: thread || '', title, files: fileNames, words }, { ask })
  return { terms: privateTerms({ names, judged }), read: wasRead }
}
// a turn's steps without those that hold a private form or that the model read as holding a name (holds — namedTexts) — a step is written
// whole or not at all; the others keep their numbers (the rows' triggers) and the files the turn made go with its last step written (pure)
export function scrubSteps(events, terms, holds = null) {
  const files = events.flatMap((e) => e.files || [])
  const kept = events.map(({ files: _f, ...e }) => e).filter((e) => e.label && !privateIn(e.label, terms).length && !(holds && holds(e.label)))
  if (kept.length && files.length) kept[kept.length - 1] = { ...kept.at(-1), files }
  return kept
}

// ---------- the source the table takes ----------
// The CHECK definitions on handover_events (pg_get_constraintdef) → whether source may be `value`: no check on source — any; else every
// check on source has to name it (pure — reads the definition's text, not anybody's words)
export function allowsSource(defs = [], value = ORIGIN) {
  const src = defs.map(String).filter((d) => /\bsource\b/.test(d))
  if (!src.length) return true
  return src.every((d) => d.includes(`'${value}'`))
}
let allowed = null // null: not read yet
export const _resetSource = () => { allowed = null }
export async function sourceAllowed(read = q) {
  if (allowed !== null) return allowed
  const rows = await read(`select pg_get_constraintdef(c.oid) as def from pg_constraint c where c.conrelid = 'public.handover_events'::regclass and c.contype = 'c'`).catch(() => null)
  allowed = rows ? allowsSource(rows.map((r) => r.def)) : false
  return allowed
}
// the source a row is written with: 'project' where the table takes it, else agent_delegation — work handed to the agent (Process GPT's
// miner reads only a delegation's next · norm labels as its activity — eventlog.py pick_label; a step's name is all three)
export const sourceFor = (ok) => (ok ? ORIGIN : 'agent_delegation')
const checkViolation = (e) => e?.code === '23514' || /handover_events_source_check|violates check constraint/i.test(String(e?.message || ''))

// the row's trigger: the answer it came from and the step's number. The table keeps one row per (from room, to user, trigger)
// (uq_handover_events_agent_delegation — every row of a project's case goes to the agent, so a turn's steps need triggers of their own); it
// is also how a turn already written is known. By the answer, not the person's message: 「그래도 새로 하기」 runs the same message again and its
// new answer is a turn of its own
export const triggerOf = (ev) => `${ev.turn ?? ev.msg}:${ev.step || 0}`
const uniqueViolation = (e) => e?.code === '23505'

// one step → the row's values (pure). agent {id, name, role} — the person's agent did the step (its from side, and its to side: the map reads a
// project row's doer from either — build.js); by: the person (users.id — the map tells one person's agent from another's by it: every
// person's agent is 'deepagents'); prev: the case's row before it ({occurred_at}) · ok: the table takes source 'project'.
// What the row says: the step's name (model-written, short, holding no private form) as activity · next · norm; no instruction (the person's
// request stays in the project); a neutral reason (no project title); the mark (ids only) and each file's kind.
// A person's step (agent.person — a fork's hand-over, taking-on, merge request, merge: recordFork): both sides the person, no role written (the
// map gives the step the person's role in the company — build.js loadEvents) and no agent; the mark names the fork.
export function rowOf(ev, { caseId, threadId, agent, by = null, prev = null, ok = false }) {
  const source = sourceFor(ok)
  const human = !!agent.person
  const latency = prev?.occurred_at ? Math.max(0, Math.round((new Date(ev.at) - new Date(prev.occurred_at)) / 1000)) : null
  const mark = { type: 'origin', origin: ORIGIN, thread: threadId, msg: ev.msg ?? null, ...(ev.said ? { said: ev.said } : {}), kind: ev.kind || 'step', step: ev.step,
    ...(by ? { by: String(by) } : {}), ...(ev.fork ? { fork: String(ev.fork) } : {}) }
  return {
    tenant_id: T(), case_id: caseId, source, is_explicit: false,
    from_user_id: String(agent.id), from_user_name: agent.name || null, from_is_agent: !human,
    to_user_id: String(agent.id), to_user_name: agent.name || null, to_role: (!human && agent.role) || null, to_is_agent: !human, agent_orch: human ? null : 'deepagents',
    activity_label: ev.label, next_activity_label: ev.label, norm_activity_label: ev.label, instruction: null,
    reason: L('프로젝트에서 한 일', 'Work done in a project'),
    artifact_refs: [mark, ...(ev.files || []).filter((f) => f?.kind).map((f) => ({ type: 'file', origin: ORIGIN, kind: f.kind }))],
    trigger_message_uuid: triggerOf(ev), occurred_at: ev.at, latency,
  }
}

const INSERT = `insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, from_room_id, to_room_id,
                  from_user_id, from_user_name, from_is_agent, to_user_id, to_user_name, to_role, to_is_agent, agent_orch,
                  activity_label, next_activity_label, norm_activity_label, instruction, reason, artifact_refs, trigger_message_uuid, occurred_at, returned_at, handover_latency_sec)
                values ($1,$2,$2,$3,$4,$2,$2,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$20,$21)`
const argsOf = (r) => [r.tenant_id, r.case_id, r.source, r.is_explicit, r.from_user_id, r.from_user_name, r.from_is_agent, r.to_user_id, r.to_user_name, r.to_role,
  r.to_is_agent, r.agent_orch, r.activity_label, r.next_activity_label, r.norm_activity_label, r.instruction, r.reason, JSON.stringify(r.artifact_refs),
  r.trigger_message_uuid, r.occurred_at, r.latency]

// A turn's steps go after the thread's answer before it (pure): each turn's window is (the previous answer, its own answer], so a case's
// turns are in the order of their answers whichever is written first (two turns' end checks can finish out of order), and a re-run of an
// earlier message (its message older than answers since) starts after them. Each step at least 1 ms after the one before; the steps are
// spread again from the (clamped) start to the turn's answer (or just after the start, when the answer is earlier than that).
// after: the previous answer's time (or null) → the events with their `at` set
export function retime(events = [], after = null) {
  if (!events.length) return events
  const ms = (x) => new Date(x).getTime()
  const floor = after ? ms(after) + 1 : -Infinity
  const t0 = ms(events[0].t0 ?? events[0].at)
  const last = Math.max(...events.map((e) => ms(e.at)))
  const start = Math.max(t0, floor)
  const end = Math.max(last, start + events.length)
  let prev = -Infinity
  return events.map((e, i) => {
    const at = Math.max(ms(spread(start, end, i, events.length)), prev + 1, floor)
    prev = at
    return { ...e, at: new Date(at).toISOString() }
  })
}

// One transaction holding a lock (pg_advisory_xact_lock on `key`) while fn runs, fn's queries in that same transaction: fn(run) — run
// (text, params) → rows, on the connection that holds the lock. The writers of one key (a case · a person's sends) go one after another,
// each reading what the one before wrote, and what fn wrote is kept or undone together (an error in fn: nothing of it stays).
// The connection comes from a few of its own (LOCK_POOL_MAX), never from the server's pool: a lock holder never waits for a second
// connection, so locks held at once cannot use up the server's connections and wait on each other. No connection within LOCK_MS, or the
// lock not had within LOCK_MS: 503.
export const LOCK_MS = 15_000
export const LOCK_POOL_MAX = Number(process.env.PRO_LOCK_POOL_MAX || 4)
let lockPool = null
const locks = () => {
  if (lockPool) return lockPool
  // (its connections outlive the database dropping them — a lock held when it does fails that request only: lib/dbGuard.js)
  lockPool = newPool({ ...config.db, max: LOCK_POOL_MAX, connectionTimeoutMillis: LOCK_MS, idleTimeoutMillis: 10_000, allowExitOnIdle: true }, 'locks')
  return lockPool
}
// (tests: end the connections)
export async function endLocks() { const p = lockPool; lockPool = null; if (p) await p.end() }
const busy = () => Object.assign(new Error(L('같은 일을 아직 하고 있어요. 잠시 뒤에 다시 해 주세요.', 'The same work is still going. Please try again in a moment.')), { status: 503 })
export async function inLock(key, fn) {
  let c
  try { c = await locks().connect() } catch (e) {
    if (/timeout/i.test(String(e?.message || ''))) throw busy()
    throw e
  }
  let broken = false
  try {
    await c.query('begin')
    await c.query("select set_config('lock_timeout', $1, true)", [`${LOCK_MS}ms`])
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [String(key)])
    const out = await fn((text, params) => c.query(text, params).then((r) => r.rows))
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => { broken = true })
    // (55P03: the lock was not had in time)
    if (e.code === '55P03') throw busy()
    throw e
  } finally { c.release(broken || undefined) }
}

// one statement inside the lock's transaction that may fail without undoing the rest (a savepoint around it)
async function guarded(run, text, params) {
  await run('savepoint pm_row')
  try {
    const rows = await run(text, params)
    await run('release savepoint pm_row')
    return rows
  } catch (e) {
    await run('rollback to savepoint pm_row').catch(() => {})
    throw e
  }
}

// The turn's steps into its project's case — once per turn (a row of this answer already there: nothing), under the case's lock and in its
// transaction: what is there is read and written by one writer at a time, and a turn's rows are written together or not at all.
// events: as retime left them; who: {agent, by} (agentOf) — an event's own `who` (personOf: a fork's steps, each its person's) before it.
// → number of rows written
// deps (tests): run — the query function instead of the lock's, ok — whether the table takes source 'project', lock — inLock's stand-in
export async function writeEvents(threadId, events, { agent = null, by = null } = {}, { run: given = null, ok = null, lock = inLock } = {}) {
  if (!events.length) return 0
  const caseId = caseOfProject(threadId)
  return lock(`project-mining:${T()}:${caseId}`, async (locked) => {
    const run = given || locked
    const [had] = await run('select 1 from handover_events where tenant_id=$1 and case_id=$2 and trigger_message_uuid = any($3) limit 1', [T(), caseId, events.map(triggerOf)])
    if (had) return 0
    let take = ok ?? (await sourceAllowed(run))
    // (the wait is measured from the case's row before this turn — a turn answered later may be there already)
    let [prev] = await run('select occurred_at from handover_events where tenant_id=$1 and case_id=$2 and occurred_at < $3 order by occurred_at desc limit 1', [T(), caseId, events[0].at])
    let n = 0
    for (const ev of events) {
      const who = ev.who || { agent, by }
      let row = rowOf(ev, { caseId, threadId, agent: who.agent, by: who.by, prev, ok: take })
      try { await guarded(run, INSERT, argsOf(row)) } catch (e) {
        // the same turn written meanwhile (a second end of the same answer): it is there — nothing more
        if (uniqueViolation(e)) return n
        // the table refused source 'project' after all (its check changed since it was read): the allowed source, the mark on the refs
        if (!take || !checkViolation(e)) throw e
        take = false
        allowed = false
        row = rowOf(ev, { caseId, threadId, agent: who.agent, by: who.by, prev, ok: false })
        await guarded(run, INSERT, argsOf(row))
      }
      prev = { occurred_at: row.occurred_at }
      n++
    }
    return n
  })
}

// who did the steps: the person's agent (the name meetings give it — meetings/service.js), named after the person (Process GPT's name for
// them is what its handover rows hold — mining/recorder.js)
// (strict — read: a failed read throws instead of giving no name)
const nameOf = async (id, also = '', read = null) => {
  const [p] = await (read || q)(`select coalesce(nullif(pr.name, ''), u.username, u.email, $2) as name from (select $1::text as id) x
                         left join pro_profile pr on pr.user_id::text = x.id left join users u on u.id::text = x.id limit 1`, [String(id), also]).catch((e) => { if (read) throw e; return [] })
  return clean(p?.name || also || '')
}
export async function agentOf(user) {
  const name = clean((await nameOf(user.id, user.email || '')) || user.name || user.email || '')
  return { agent: { id: 'deepagents', name: L(`${name}님의 에이전트`, `${name}'s agent`), role: L('에이전트', 'Agent') }, by: String(user.id) }
}
// a person who did a fork's step themselves (recordFork): their id and name (as Process GPT's handover rows hold them), no role
// (a name that could not be read throws — the step is tried again, not written nameless for good)
export async function personOf(id, also = '', read = null) {
  return { agent: { id: String(id), name: (await nameOf(id, also, read)) || null, role: null, person: true }, by: String(id) }
}

// Whether a finished turn is recorded (pure — who and what started the turn and how it ended, never its words): the person's own request in
// a project thread. Not a routine's (auto), not words the server composed for the turn (composed — a teammate's message picked up, gathered
// branches, an answer to a colleague's question; handback — a browser task's result handed back), not a habit's action (habitId · accepted),
// not a stopped (ended), background, silent, divider or skill turn. kind: the thread's; msg: the answer; tc: the turn's store (lib/agent.js)
export function shouldRecord({ kind = '', msg = null, tc = null, ended = false, background = false, silent = false, divider = false, mode = '' } = {}) {
  if (kind !== 'project' || !msg || !tc?.said) return false
  if (tc.auto || tc.composed || tc.handback || tc.habitId || tc.accepted) return false
  return !ended && !background && !silent && !divider && mode !== 'skill'
}

// After a project turn's answer is out (lib/agent.js, the person's own request — shouldRecord): the plan as the end check left it (settled —
// the promise of the patched message, lib/agent.js settlePlan), else as saved; the steps that hold no private form (the company's people
// and customers, the names in the project's title and file names — privateWordsOf) and that the model does not read as holding a name
// (namedTexts — a customer only the turn's words name), after the thread's answer before this one. No reading of the title's and file
// names' words or of the steps: nothing is written now (503 — recordTurnSoon tries once more later; a turn written with steps the safe side
// left out could not be written again). Never holds the answer up. deps (tests): words — the private forms' stand-in ({terms, read}) ·
// ask — the model reading's (askNames)
export async function recordTurn({ user, threadId, msg, saidId = null, files = [], settled = null }, deps = {}) {
  const final = (settled && (await Promise.resolve(settled).catch(() => null))) || msg
  if (!final?.content?.plan) return 0
  const [said] = saidId ? await q('select id, created_at, content from pro_messages where id=$1 and thread_id=$2', [saidId, threadId]).catch(() => []) : []
  const made = (files || []).map((f) => f?.content || f).filter((f) => f?.name)
  let events = turnEvents({ said: said || null, answer: final, files: made })
  if (!events.length) return 0
  const answered = events.at(-1).at
  const [thread] = await q('select title from pro_threads where id=$1', [threadId])
  const ask = deps.ask || askNames
  const ctx = { thread: threadId, title: thread?.title || '', files: made.map((f) => f.name) }
  const { terms, read: wordsRead } = deps.words ? await deps.words({ thread: threadId, title: ctx.title }) : await privateWordsOf(ctx, { ask })
  if (!wordsRead) throw Object.assign(new Error("the project's title and file names were not read for names"), { status: 503 })
  events = scrubSteps(events, terms)
  if (!events.length) return 0
  const read = await namedTexts(ctx, events.map((e) => e.label), { ask })
  if (!read.read) throw Object.assign(new Error('the step names were not read for names'), { status: 503 })
  events = scrubSteps(events, terms, read.holds)
  if (!events.length) return 0
  const [before] = await q(`select max(created_at) as at from pro_messages where thread_id=$1 and role='agent' and content ? 'plan' and created_at < $2 and id::text <> $3`,
    [threadId, answered, String(final.id)])
  return writeEvents(threadId, retime(events, before?.at || null), await agentOf(user))
}
// in the background; a try that failed (the database away for a moment, a lock not had — 503) is tried once more RETRY_MS later — the same
// answer is written once whichever try gets there (writeEvents). deps (tests): record · retryMs · tries
export const RETRY_MS = 60_000
export function recordTurnSoon(args, { record = recordTurn, retryMs = RETRY_MS, tries = 2 } = {}) {
  const go = (left) => record(args).catch((e) => {
    if (left <= 1) return console.warn('[project-mining] record', e.message)
    console.warn('[project-mining] record — once more later:', e.message)
    const t = setTimeout(() => go(left - 1), retryMs)
    t.unref?.()
  })
  return go(tries)
}

// ---------- 3 a fork's life (2026-12-07 change project-process-preview) ----------
// A fork's steps as the project's case's events (pure): what — 'take' (the fork made: 「작업 맡기기」 by the one who asked for the work, when
// that is someone else, then 「작업 가져가기」 by the fork's person) · 'request' (「병합 요청」) · 'merge' (「병합」). The names are fixed (no
// word of the project goes in). Each a step of its own trigger: the fork's hand-over and taking-on once, a request · a merge once at its time
// (a fork asked again after 「요청 거두기」, merged again after a partial merge: one more step). fork: the pro_project_forks row; asked: the
// message that asked for the work ({id, at}) and who said it; at: when the request · merge was (else now) → events for writeEvents
export const FORK_STEP = { hand: 1, take: 2, request: 3, merge: 4 }
export const forkLabel = (k) => ({ hand: L('작업 맡기기', 'Hand over work'), take: L('작업 가져가기', 'Take on work'),
  request: L('병합 요청', 'Ask to merge'), merge: L('병합', 'Merge') })[k]
export function forkEvents(what, { fork, from = null, asked = null, handBy = null, takeBy = null, by = null, at = null }) {
  const id = String(fork.id)
  const ms = (x) => new Date(x).getTime()
  const ev = (k, t, who, extra = {}) => ({ turn: k === 'request' || k === 'merge' ? `fork:${id}:${ms(t)}` : `fork:${id}`, step: FORK_STEP[k], label: forkLabel(k),
    at: new Date(t).toISOString(), msg: from?.id || null, fork: id, kind: 'fork', who, ...extra })
  if (what === 'take') {
    const out = []
    // (the hand-over is the asking person's, at their message — only when they are not the one who took it on)
    if (asked?.at && handBy && String(handBy.by) !== String(takeBy?.by)) out.push(ev('hand', asked.at, handBy, { said: asked.id || null }))
    // (its time after the hand-over's even when the clocks say otherwise)
    const t = Math.max(ms(fork.created_at || Date.now()), out.length ? ms(asked.at) + 1 : -Infinity)
    out.push(ev('take', t, takeBy))
    return out
  }
  if (what === 'request' || what === 'merge') return [ev(what, at || Date.now(), by)]
  return []
}
// the message that asked for the work a fork took from (its fork point): the point itself when a person said it (a text · a doc), else — an
// AI answer — the person's message it answered: the one its recorded turn names (recordTurn's mark `said`), else the latest person's line of
// the answer's own conversation before it (not a fork's sub-room). Any other point (a chip, a file card): nobody asked. → {id, at, by} or null.
// A read that fails throws (recordFork is tried again — a hand-over is not lost to a moment's error)
const SAYS = ['text', 'doc']
export async function askedOf(thread, fromId, read = q) {
  if (!fromId) return null
  const [m] = await read('select id::text as id, role, kind, content, created_at from pro_messages where id=$1 and thread_id=$2', [fromId, thread.id])
  if (!m || !SAYS.includes(m.kind) || !['user', 'agent'].includes(m.role)) return null
  let said = m.role === 'user' ? m : null
  if (!said) {
    const [rec] = await read(`select artifact_refs from handover_events where tenant_id=$1 and case_id=$2 and artifact_refs @> $3::jsonb limit 1`,
      [T(), caseOfProject(thread.id), JSON.stringify([{ type: 'origin', origin: ORIGIN, msg: String(m.id) }])])
    const named = (rec?.artifact_refs || []).find((x) => x?.type === 'origin')?.said
    if (named) [said] = await read(`select id::text as id, role, kind, content, created_at from pro_messages where id=$1 and thread_id=$2 and role='user'`, [named, thread.id])
  }
  if (!said) [said] = await read(`select id::text as id, role, kind, content, created_at from pro_messages
      where thread_id=$1 and role='user' and kind in ('text','doc') and created_at <= $2 and coalesce(content->>'conv','') = $3
        and coalesce(content->>'conv','') not in (select conv::text from pro_project_forks where thread_id=$1)
      order by created_at desc limit 1`, [thread.id, m.created_at, String(m.content?.conv || '')])
  if (!said) return null
  // (a project room's messages say who wrote them — lib/store.js byOf; the owner's own room alone: the owner)
  return { id: said.id, at: said.created_at, by: String(said.content?.by?.id || thread.user_id), from: { id: m.id } }
}
// the four steps' names are fixed: the company map's naming (ontology/names.js resolveLabels — its cache pro_onto_labels) takes each as
// itself, never asks the model (which could fold 「작업 맡기기」 into 「작업 가져가기」); a name a person already set stays (do nothing)
export async function fixLabels(events, write = q) {
  const { hashOf } = await import('./ontology/names.js')
  for (const raw of new Set(events.map((e) => clean(e.label)).filter(Boolean))) {
    await write(`insert into pro_onto_labels (tenant_id, raw_hash, raw, task, act, how) values ($1,$2,$3,$3,'deliver','same') on conflict (tenant_id, raw_hash) do nothing`,
      [T(), hashOf(raw), raw])
  }
}
// After a fork moved (lib/projectForks.js — made · asked to merge · merged): its steps into the project's case. user: who moved it. Never holds
// the fork's answer up (recordForkSoon). deps (tests): write — writeEvents' stand-in · read
export async function recordFork(what, { thread, fork, user, at = null }, { write = writeEvents, read = q, labels = fixLabels } = {}) {
  if (!thread?.id || !fork?.id) return 0
  // a handed folder's working copy (lib/projectHandovers.js — fork.handover_id): the handover is its own source (ontology/handoverSource.js,
  // handed → accepted → started → requested → merged), so it is not counted here too — the same work would be two cases
  if (fork.handover_id) return 0
  let events = []
  if (what === 'take') {
    const asked = await askedOf(thread, fork.from_message_id, read)
    const takeBy = await personOf(fork.user_id, '', read)
    const handBy = asked && String(asked.by) !== String(fork.user_id) ? await personOf(asked.by, '', read) : null
    events = forkEvents('take', { fork, from: asked?.from || null, asked, handBy, takeBy })
  } else if (what === 'request' || what === 'merge') {
    events = forkEvents(what, { fork, by: await personOf(user.id, user.email || '', read), at })
  }
  if (!events.length) return 0
  await labels(events).catch((e) => console.warn('[project-mining] fixed names', e.message))
  return write(thread.id, events, {})
}
export function recordForkSoon(what, args, { record = recordFork, retryMs = RETRY_MS, tries = 2 } = {}) {
  return recordTurnSoon(args, { record: (a) => record(what, a), retryMs, tries })
}

// ---------- 2 by words ----------
// A project's work so far, oldest first: each answer that did work with the request it answered (the person's latest message before it) →
// [{request, steps: [label], at}] (pure — the same reading as recordTurn, over the thread's messages: turns from before this was recorded
// too): only steps that hold no private form; the request (what the front plan understood — where the plan puts the names — or the
// person's line) only when it holds none, else '' (it is left out, not cut). An answer row's `made`: the file cards its turn posted
export function projectTurns(rows = [], words = []) {
  const out = []
  let said = null
  for (const r of rows) {
    if (r.role === 'user' && ['text', 'doc'].includes(r.kind)) { said = r; continue }
    if (r.role !== 'agent' || !r.content?.plan) continue
    const steps = scrubSteps(turnEvents({ said, answer: r, files: Array.isArray(r.made) ? r.made : [] }), words)
    if (!steps.length) continue
    out.push({ request: cleanOf(requestOf({ said, answer: r }), words), steps: steps.map((e) => e.label), at: r.created_at })
  }
  return out
}
// the latest turns whose lines (a request's line, a line for each step) fit in `max` — the oldest of them may keep only its latest steps
// (pure). What the material holds and what is read for names before it goes (sendByWords)
export const MATERIAL_LINES = 60
export function latestTurns(turns = [], max = MATERIAL_LINES) {
  const out = []
  let n = 0
  for (let i = turns.length - 1; i >= 0 && max - n >= 2; i--) {
    const steps = turns[i].steps.slice(-(max - n - 1))
    out.unshift({ ...turns[i], steps })
    n += 1 + steps.length
  }
  return out
}
// the material the model reads (editmap.js materialInput: {kind, name, text}) — the requests and the steps done, in order, the latest `max`
// lines. Its name is not the project's title (the title is the project's own — it names the case, not the work)
export function materialOf(turns, max = MATERIAL_LINES) {
  const lines = []
  turns.forEach((t, i) => {
    lines.push(t.request ? `${L('요청', 'Request')} ${i + 1}: ${t.request}` : `${L('요청', 'Request')} ${i + 1}`)
    for (const s of t.steps) lines.push(`  - ${L('끝낸 단계', 'Done')}: ${s}`)
  })
  return { kind: 'project', id: '', name: L('이 프로젝트', 'This project'), ops: [], text: lines.slice(-max).join('\n').slice(-4000) }
}
// one process per project (sending again gives the same process its new flow — editmap.js proposeNew)
export const processKeyOf = (threadId) => `said:project-${crypto.createHash('sha1').update(`${T()}|${threadId}`).digest('hex').slice(0, 10)}`
// the words the plan is made from: what the person said (only when it holds no private form — else a plain line of ours), and what the
// material is for (composed here, never read for meaning)
export const wordsOf = (said) => `${clean(said).slice(0, 300) || L('이 프로젝트 내용을 프로세스 지도로 보내기', 'Send this project to the process map')}\n(${L('이 프로젝트에서 한 일을 회사가 다음에도 되풀이할 프로세스 하나로 — 프로세스 이름 · 설명 · 단계 이름은 회사의 일 이름처럼 쓰고, 고객 · 회사 · 사람 이름, 프로젝트 제목, 이번 건의 날짜 · 금액은 넣지 않는다',
  'the work done in this project as one process the company repeats — write the process name, its summary and the step names as the company\'s names for the work: no customer, company or person names, no project title, no dates or amounts of this one case')})`
// the texts a plan's new process would put on the map: its name, summary, start, steps and their roles, and the words of its ways'
// conditions (refine.js normWhen — the map's edge condition and the correction row) (pure)
export const planTexts = (args = {}) => [args.name, args.summary, args.start, ...(args.steps || []).flatMap((s) => [s?.name, s?.role]),
  ...(args.ways || []).map((w) => w?.when?.text)].map((t) => clean(t)).filter(Boolean)
// the private forms those texts hold, each text on its own (pure) → [private form]
export const planLeaks = (args = {}, words = []) => [...new Set(planTexts(args).flatMap((t) => privateIn(t, words)))]

// is the process listed in 「새로 발견」 now (ontology/fresh.js — 제안 now, not 제안 at the window's start)
async function freshNow(key) {
  if (!key) return false
  const F = await import('./ontology/fresh.js')
  return F.freshKey(key)
}

// the router tool (lib/agent.js ROUTER_TOOLS — offered only in a project thread: lib/agent.js routerToolOffered)
export const ROUTER_TOOL = {
  type: 'function',
  function: {
    name: 'send_to_process_map',
    description: 'In a project, the person wants the work done in THIS project sent to the company process map, so it becomes a suggested (제안) process there — the project\'s requests and completed steps, in order, turned into one process: «이 프로젝트 내용을 프로세스 지도로 보내», «프로세스 마이닝으로 전달해», «이거 프로세스로 등록되게 지도에 올려 줘», «send this project to the process map». NOT for changing a process that is already on the map (process edit_map), not for starting one (process start).',
    parameters: { type: 'object', properties: { ack: { type: 'string', description: '해요체 한 문장: 이 프로젝트에서 한 일을 프로세스 지도로 보내 보겠다고(보냈다고 말하지 말 것)' } }, required: ['ack'] },
  },
}

// 「프로세스 지도로 보내」 in a project. own: the words are the person's own (lib/guardrailChat.js ownWords — not a habit's, not Lite's).
// The chat gets the card (onto-edit, from project: pending → applied | failed — components/ontology/OntoEditCard.vue); the plan is the model's
// and runs after the reply. One send at a time a thread (a second quick 「보내」 is told the first is still going). Whether it may go in at
// all (an administrator took it off, it is adopted, the day's sends are used up — editmap.js proposeCheck) is asked before the model is:
// a refused send costs no model call. What reaches the model and the map holds no private form (the company's people and customers, the
// names in the project's title and file names — privateWordsOf) and no name the model reads in the project's own words (namedTexts — the
// steps, the requests and the person's words are read before the plan, the planned process's texts after it): the title is not given;
// steps, requests and the person's words that hold one are left out whole; and a plan whose new process still holds one (its name, summary,
// steps, roles or the words of its conditions) is not sent — the card says which. No reading: nothing is sent (the card asks for a later
// try). The card says where to look: 「새로 발견」 only when the process is listed there (fresh — it was not 제안 two weeks ago,
// ontology/fresh.js); else the map.
// deps (tests): thread · rows · post · update · plan (planEdit) · check (proposeCheck) · propose (proposeNew) · enabled · fresh · words · ask
const sending = new Set()
export const _sending = sending
export async function sendByWords(user, { threadId, said = '', own = true, tag = {} }, deps = {}) {
  const S = deps.post && deps.update ? null : await import('./store.js')
  const post = deps.post || ((...a) => S.addMessage(...a))
  const update = deps.update || ((...a) => S.updateMessage(...a))
  const say = (text) => post(user.id, threadId, 'agent', 'text', { text, ...tag })
  const thread = deps.thread ? await deps.thread(user.id, threadId) : await (await import('./store.js')).getThread(user.id, threadId)
  if (thread?.kind !== 'project') return say(L('프로세스 지도로 보내기는 프로젝트 안에서 할 수 있어요. 보낼 프로젝트를 열고 거기서 말해 주세요.', 'Sending to the process map works inside a project. Open the project and say it there.'))
  if (!own) return say(L('프로세스 지도로 보내기는 직접 적은 말로만 해요. 보내려면 그렇게 적어 주세요.', 'Sending to the process map takes your own typed words. Type it if you want to send it.'))
  const enabled = deps.enabled ?? (await import('./ontology/store.js')).ontologyEnabled()
  if (!enabled) return say(L('지금 회사 프로세스 지도가 연결되어 있지 않아 보내지 못했어요.', "The company process map isn't connected right now, so I couldn't send it."))
  const title = clean(thread.title) || L('프로젝트', 'Project')
  const ask = deps.ask || askNames
  const ctx = { thread: threadId, title }
  const { terms: words, read: wordsRead } = deps.words ? await deps.words({ thread: threadId, title }) : await privateWordsOf(ctx, { ask })
  const rows = deps.rows ? await deps.rows(threadId) : await q(`select id, role, kind, content, created_at from pro_messages where thread_id=$1 and kind in ('text','doc','file') order by created_at`, [threadId])
  // (a turn's file cards follow its answer: they go with the answer before them)
  const withFiles = []
  for (const r of rows) {
    if (r.kind === 'file' && r.role === 'agent') { const last = withFiles.findLast((x) => x.role === 'agent' && x.content?.plan); if (last) last.made.push(r.content || {}); continue }
    withFiles.push({ ...r, made: [] })
  }
  // (only the turns the material will hold — the latest MATERIAL_LINES lines: those are what is read for names before it goes)
  const turns = latestTurns(projectTurns(withFiles, words))
  if (!turns.length && wordsRead) return say(L('이 프로젝트에는 아직 지도로 보낼 만한 일이 없어요 — 에이전트가 단계를 끝낸 일이 쌓이면 보낼 수 있어요.', "This project has no work to send yet — once the agent has finished steps here, it can be sent."))
  // (the person's words go to the model, the map's history and the ledger only when they hold no private form)
  const plain = cleanOf(said, words)
  if (sending.has(String(threadId))) return say(L('이 프로젝트는 지금 프로세스 지도로 보내는 중이에요 — 끝나면 위 카드에 결과가 나와요.', 'This project is being sent to the process map now — the card above shows the result when it is done.'))
  sending.add(String(threadId))
  let card
  try {
    card = await post(user.id, threadId, 'agent', 'onto-edit', { state: 'pending', words: clean(said).slice(0, 300), proc: null, from: ORIGIN, project: { id: threadId, title }, ...tag })
  } catch (e) { sending.delete(String(threadId)); throw e }
  const run = async () => {
    const E = deps.plan && deps.propose ? null : await import('./ontology/editmap.js')
    const key = processKeyOf(threadId)
    const check = deps.check || E?.proposeCheck
    if (check) await check(user, { key, from: ORIGIN })
    const unread = () => update(user.id, card.id, { state: 'failed', error: L('지금은 이 프로젝트의 글에 이름이 들어 있는지 확인하지 못해 보내지 않았어요. 잠시 뒤에 다시 보내 주세요.',
      "I couldn't check this project's words for names just now, so it was not sent. Please send it again in a moment.") })
    // (the title's and file names' words not read: every one of them was taken for a name — what is left is not what the project did)
    if (!wordsRead) return unread()
    // (a name only the project's words hold — a customer the company's data does not know yet: the steps, the requests and the person's words
    // are read before any of them reaches the model; what the reading finds counts against the rest and the plan too)
    const read = await namedTexts(ctx, [plain, ...turns.flatMap((t) => [t.request, ...t.steps])], { ask })
    if (!read.read) return unread()
    const terms = [...new Set([...words, ...privateTerms({ judged: read.names.map((name) => ({ name })) })])]
    const kept = turns.map((t) => ({ ...t, request: t.request && !read.holds(t.request) ? cleanOf(t.request, terms) : '',
      steps: t.steps.filter((x) => !read.holds(x) && !privateIn(x, terms).length) })).filter((t) => t.steps.length)
    if (!kept.length) {
      return update(user.id, card.id, { state: 'failed', error: L('이 프로젝트의 단계에는 모두 고객 · 회사 · 사람의 이름이 들어 있어 지도로 보낼 일이 남지 않았어요.',
        "Every step of this project holds a customer's, company's or person's name, so nothing is left to send to the map.") })
    }
    const mine = plain && !read.holds(plain) ? cleanOf(plain, terms) : ''
    const plan = await (deps.plan || E.planEdit)(user, { words: wordsOf(mine), materials: [materialOf(kept)] })
    const np = plan?.ops?.find((x) => x.op === 'new_process')
    if (!np) {
      return update(user.id, card.id, { state: 'failed', error: plan?.question || plan?.refused?.[0]?.why || L('이 프로젝트의 일을 프로세스로 옮기지 못했어요.', "I couldn't turn this project's work into a process.") })
    }
    // (a name the model took from this case after all: not on the map — the person sees which word)
    let leaks = planLeaks(np.args, terms)
    if (!leaks.length) {
      const seen = await namedTexts(ctx, planTexts(np.args), { ask })
      if (!seen.read) return unread()
      const held = planTexts(np.args).filter(seen.holds)
      if (held.length) leaks = seen.names.length ? seen.names : held.map((t) => t.slice(0, 30))
    }
    if (leaks.length) {
      // (the longest form of each: 「가람컨설팅」, not also its 「가람컨설」)
      const which = leaks.filter((w) => !leaks.some((o) => o !== w && o.includes(w))).slice(0, 3).map((w) => `「${w}」`).join(' · ')
      return update(user.id, card.id, { state: 'failed', plan, leaks, error: L(`지도에 올릴 프로세스의 이름 · 단계 · 조건에 이 프로젝트만의 낱말(${which})이 들어 있어 보내지 않았어요. 지도에는 회사의 일 이름만 올라가요.`,
        `The process's name, steps or conditions had a word of this project only (${which}), so it was not sent. Only the company's names for the work go on the map.`) })
    }
    // (the graph's history and the ledger get a neutral reason and the person's own words — never the project's title: its threads are its owner's)
    const applied = await (deps.propose || E.proposeNew)(user, { ops: plan.ops, words: mine, key, band: ORIGIN,
      reason: L('프로젝트에서 보냄', 'Sent from a project'), from: ORIGIN })
    const fresh = await (deps.fresh || freshNow)(applied?.proc?.key).catch(() => false)
    return update(user.id, card.id, { state: 'applied', plan, applied, fresh: !!fresh })
  }
  const done = run().catch((e) => update(user.id, card.id, { state: 'failed', error: e.status ? e.message : L('프로세스 지도로 보내지 못했어요.', "I couldn't send it to the process map.") })
    .catch(() => console.warn('[project-mining] send', e.message)))
    .finally(() => sending.delete(String(threadId)))
  if (deps.wait) await done
  return card
}

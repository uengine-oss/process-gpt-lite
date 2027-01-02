// What a chat turn is doing, while it does it (design turnplan §3, P0). A turn used to show only 「생각하는 중」 or
// 「실행하는 중」 for minutes (2026-11-25 사용자: 「입력을 주면 일단 의도파악과 어떤식으로 일을 할지 퀵하게 먼저 알려주는 단계가
// 필요해보이는데」 · 「3분이 지났는데.. 화면이 이꼴임」).
//   - frontPlan(): one model call started the moment the message is saved — what was understood and 2–4 steps, as JSON. It runs
//     beside the existing path (the router still decides the handler); its tier is only logged in P0.
//   - turn.* events on the user's bus (/api/events · long poll): the plan, the stage, the agent's to-dos, every trail entry, the
//     interim texts, a to-do active for long (turn.notice), the end. They are turn state, not chat messages (an agent message clears
//     the streaming draft). The plan and the notes are saved onto the answer at the end (saved()).
//   - GET /api/threads/:id/turn: the same state from memory, for a page opened (or reloaded) mid-turn.
import express from 'express'
import { config } from '../config.js'
import { chat } from './llm.js'
import { emit } from './bus.js'
import { L, isEn } from './lang.js'
import { normMain, langName, nativeName } from './mainLang.js'
import { history, getThread } from './store.js'
import { q } from './supa.js'
import { withoutFollow } from './followConv.js'

// the front call's limit, and when the fast model is asked too (the front model errored or has not answered yet)
export const FRONT_MS = Number(process.env.PRO_FRONT_PLAN_MS) || 4000
export const HEDGE_MS = Number(process.env.PRO_FRONT_HEDGE_MS) || 2500
// Interim text (§3.4): a text run is shown as the answer only once it is longer than this with no tool event after it. A display
// threshold — how much text the person waits for before it is shown as an answer — not a reading of what the text means.
export const PROMOTE_CHARS = 200
const KEEP_STEPS = 30
const KEEP_NOTES = 10
const NOTE_CHARS = 300
const TIERS = ['light', 'standard', 'deep']
const CERTAINTY = ['sure', 'likely', 'unsure']

export const fallbackText = () => L('요청을 받았어요. 바로 살펴볼게요.', "Got your request. I'll look into it right away.")

// ---------- recent task cards (design turnplan §8.1 L7) ----------
// The router read only text messages: 「이제 아까 만들기로 한 노트북 만들자」 reached it with the NotebookLM task card (and its Medium
// link) invisible, so it delegated. The router and the front call now get each recent browser or local task card as one line.
const TASK_STATE = { running: 'running', offered: 'running', planning: 'running', queued: 'waiting', needs_input: 'waiting', pending: 'waiting',
  done: 'done', needs_review: 'stopped', failed: 'stopped', stopped: 'stopped', delegated: 'stopped', cancelled: 'cancelled', canceled: 'cancelled' }
const firstLink = (t) => /https?:\/\/[^\s)'"<>\]]+/i.exec(String(t || ''))?.[0] || ''
const oneLine = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n)
// a task card (kind 'task' — lib/browser.js, 'local_run' — lib/localAgents) → "browser task · waiting · <title> · <link> · skill <name>"
export function taskLine(row) {
  const c = row?.content || {}
  const local = row?.kind === 'local_run'
  const state = TASK_STATE[c.state] || oneLine(c.state, 20) || 'stopped'
  const title = oneLine(local ? c.activity || c.text : c.title || c.goal, 70)
  const link = local ? '' : oneLine(c.url || firstLink(c.goal), 70)
  const skill = oneLine(local ? c.label || c.agent : c.skill, 30)
  return [local ? 'local agent task' : 'browser task', state, title, link, skill ? `skill ${skill}` : ''].filter(Boolean).join(' · ').slice(0, 160)
}
// the thread's last five task cards, oldest first, as lines — not those a mail follow-up's turn started (they belong to that conversation:
// lib/followConv.js)
export const taskCardLines = (rows = []) => withoutFollow([...(rows || [])].reverse()).map(taskLine).filter(Boolean)
export async function taskCards(threadId, limit = 5) {
  const rows = await q(`select kind, content from pro_messages where thread_id=$1 and kind in ('task','local_run') order by created_at desc limit $2`, [threadId, limit]).catch(() => [])
  return taskCardLines(rows)
}
// the block a prompt gets ('' when there are none)
export const taskBlock = (lines = []) => (lines.length ? `${L('이 대화의 최근 작업 카드(오래된 것부터)', 'Recent task cards in this chat (oldest first)')}:\n${lines.map((l) => `- ${l}`).join('\n')}` : '')

// ---------- the document open beside the chat ----------
// 2026-12-07 recording: a PDF open in the editor beside the chat (「대화와 연결됨 · 새 판으로 고쳐요」), a rate table attached and 「반영해」 —
// the front call saw the words and the picture's name only, planned 「이음 오피스 PDF 편집 기능 확인」, and the agent (told 「이 계획대로만
// 하세요」) opened a browser. The front call now gets what is open: {file, kind, inPlace} (lib/craftLive.js liveOpen · openDocOf shape → this;
// inPlace: whether the agent edits it where it is open — lib/craftLive.js liveEditable, an ArtCraft app always — said by the caller)
const OPEN_KIND = { docs: 'Word', sheets: 'Excel', slides: 'PowerPoint', pdf: 'PDF', hwp: 'Hangul (HWP)', markdown: 'Markdown', html: 'HTML', mindmap: 'mind map' }
export function openOf(open, inPlace = false) {
  if (!open?.file) return null
  const kind = open.app === 'ieumoffice' ? OPEN_KIND[open.editor] || 'document' : String(open.title || open.app || 'app')
  return { file: String(open.file).split(/[\\/]/).pop().slice(0, 120), kind, inPlace: !!inPlace }
}

// ---------- the front call ----------

// what the person's message is shown with: up to four earlier messages and the message itself
// project: the message is a project room's — its plan (lib/projectNote.js noteText, '' when it has none) is background, and the answer says
// whether the message is one the plan should keep (memory — design turnplan §4.2: the plan's purpose, deliverables and tools are rewritten after
// such a turn; its principles — ways, conditions, decisions — are the working agent's to judge in the turn, lib/projectPrinciple.js, 2026-12-06)
// open: the document open beside the chat (openOf) — the message is about it, and its steps work on it
// ways: the person's ways from their other projects (lib/personWays.js waysNote — '' when none, or outside a project): background too — the work
// one of them does is planned that way unless this project's principles say otherwise (2026-12-19 change person-habits-across-projects)
export function frontMessages({ text, files = [], hist = [], tasks = [], project = false, note = '', open = null, ways = '' }) {
  const lang = isEn()
    ? 'Write "understood" and "steps" in English.'
    : 'Write "understood" and "steps" in the language of the person\'s message. When the message has no words of its own (only a link, a file or an attachment), write them in Korean, in polite 해요체.'
  const system = [
    "You read a person's message to their work assistant and say, before any work starts, what you understood and how the work will go.",
    `Answer with JSON only: {"understood": "<one sentence>", "steps": [{"text": "<step>", "asks": true|false, "asked_for": true|false}, "..."], "tier": "light|standard|deep", "certainty": "sure|likely|unsure", "talk": true|false${project ? ', "memory": true|false, "dates": true|false' : ''}}`,
    '- understood: one sentence in the assistant\'s own voice restating what the person wants done (for example, that they want the linked article summarised). Not a request to the person, not a greeting, not a promise of results.',
    '- steps: 2 to 4 short steps (each under 40 characters), in the order the work will go. Plan only what was asked: never add a deliverable the person did not ask for. A message that is only a link means: read that page and summarise it.',
    // (2026-12-12 change carry-on-not-stall: after 「그래」 the plan began 「① 지울 노트북 선택 확인」 — a step that only asks the person what they
    // had agreed to; the agent, told to follow the plan, asks again. Such a step is the model's to mark; the server leaves it out — readPlan.
    // Two facts, each read on its own (change chat-approval-memory — the real front model marked 「초안 확인 요청」 in 「…나한테 확인받은 다음에
    // 메일 보내 줘」 as asks with the condition folded into one field, 2/2): whether the step only asks the person, and whether the message itself
    // asks for that step)
    '- asks: true for a step that only asks the person something or waits for them to confirm or choose; false for a step that does the work.',
    '- asked_for: true when the person\'s message itself asks for this step (for a step that asks: they asked to be consulted or to approve before the work goes on); false otherwise.',
    '- tier: light = a short answer from what is known or one lookup, a summary of one page; standard = most work (research over several sources, one document, a mail draft, work in a connected service); deep = several deliverables that must agree, analysis across many sources, editing the person\'s existing documents, or anything the person says must be thorough.',
    '- certainty: how sure you are of what the person wants.',
    // (a message that may be only conversation: its plan waits for the router, which may answer it itself — change router-short-answers)
    // (change router-work-to-agent: a request about text shown here — 「요약해 줘」 under a memo — is work, not talk)
    // (change router-quick-knowledge-answers: a question answered from what is known — a concept, a comparison, an opinion — or by reading this
    // room's materials may be answered here too: its plan waits as well, never a flash of 「RDF 트리플 저장 구조 분석 → …」 before the answer)
    '- talk: true only when the message can be answered right here with nothing to be done — a greeting, thanks, small talk, a question common knowledge answers, a question about a fact already shown in this conversation, a question answered from what is known (explaining a concept, comparing things, an opinion on which is better — even in a specialist field), a question that reading this room\'s materials answers, or a question answered only by counting, finding or comparing the company\'s own process cases or business data (how many, which ones, how much, how long); false for how to use this app itself or other facts only this company or team has, false when the person wants research, a report, sources, a file, a check outside or several steps, false for any request to do or make something (summarise, translate, tidy, put into a table, rewrite, send, look something up outside the company\'s own cases and data …), however short and even about text shown in this conversation, and false for anything else.',
    ...(project ? [
      '- memory: true when the message states what this project is for, what it makes or a tool it uses from now on; false for one piece of work, a question or thanks.',
      // (the project's milestones are updated after such a turn — lib/projectMilestones.js afterTurn, 2026-12-06 change project-milestones)
      '- dates: true when the message, or the mail or material it hands over, names a date this project\'s work hangs on (a deadline, the day an event, a training or a meeting takes place, a stage such as delivery), relative ones too ("next Friday"); false otherwise.',
      '- The project plan, when given, is background: when the message is only a link or a file and the plan says what this project does with them, plan that work with the plan\'s tool; otherwise the message decides.',
      // (the person's ways from their other projects — lib/personWays.js: a new project knows what their other projects made a habit of)
      ...(ways ? ["- The person's ways from their other projects, when given, are background too: when the message asks for work one of those ways does (even without naming it) and this project's plan sets no other way for it, plan that work with that way's tool and name the tool in the steps; when this project's plan says otherwise, the plan wins."] : []),
      // (a project's done steps become the company's process-mining material — lib/projectMining.js: the names of the work, never of this case)
      '- In a project, name each step as the kind of work the company does again and again ("draft the quote", "review the contract"): no customer, company or person names, no project title, no dates or amounts — those belong in understood.',
    ] : []),
    // (a chat's own files are no web pages: 2026-12-07 the agent opened a browser to see an attached picture)
    // (uploading one to a site the person named stays browser work — mcp/connectors/browser.js)
    '- Files of this chat (attached to the message, or on its file cards) are read where they are: never plan a browser or web step just to open or read them (uploading one to a site the person named is still work on that site).',
    ...(open ? [
      `- A document is open in the editor beside the chat: the message is about it unless it names something else. Plan the work on that document (read it, make the change${open.inPlace ? ' in the open editor' : ', keep the changed file as a new version of the same file'}) — not a check of what the editor can do, and no browser.`,
    ] : []),
    `- Language: ${lang}`,
    '- The earlier messages are background; the message now decides.',
  ].join('\n')
  const earlier = hist.slice(-4).map((m) => `${m.role === 'user' ? 'Person' : 'Assistant'}: ${String(m.text || '').replace(/\s+/g, ' ').slice(0, 300)}`)
  // (a message in words the person pointed at — its menu's 「언급하기」, lib/fileRefs.js: not a file — named as what it is)
  const names = files.filter((f) => f?.as !== 'words').map((f) => f?.name).filter(Boolean).slice(0, 10)
  const pointed = files.filter((f) => f?.as === 'words' && f.name).map((f) => `"${f.name}"${f.who ? ` (${f.who})` : ''}`).slice(0, 10)
  const user = [note ? `${note}\n` : '', ways ? `${ways}\n` : '', earlier.length ? `Earlier messages:\n${earlier.join('\n')}\n` : '', tasks.length ? `Recent task cards in this chat (oldest first):\n${tasks.map((l) => `- ${l}`).join('\n')}\n` : '',
    open ? `Open in the editor beside the chat: ${open.file} (${open.kind}${open.inPlace ? ', edited in place' : ', changed as a new version'})\n` : '',
    `The message now:\n${String(text || '').slice(0, 2000)}`,
    names.length ? `(attached: ${names.join(', ')})` : '', pointed.length ? `(pointed at messages of the chat: ${pointed.join(', ')})` : ''].filter(Boolean).join('\n')
  return [{ role: 'system', content: system }, { role: 'user', content: user }]
}

// the model's answer → {understood, steps:[{id,text}], tier, certainty}, or null when it is not a plan (format check only)
// A step the model marked as only asking the person (asks: true) that their message did not ask for (asked_for not true) is not a step of
// the plan: the card does not show it and the agent is not told to do it (2026-12-12 change carry-on-not-stall — what truly needs the person,
// an irreversible step, a payment, sending, is asked where it is done: the browser's approval cards, the agent's own question)
export function readPlan(content) {
  let j = content
  if (typeof j === 'string') { try { j = JSON.parse(j) } catch { return null } }
  if (!j || typeof j !== 'object') return null
  const understood = String(j.understood || '').replace(/\s+/g, ' ').trim().slice(0, 240)
  if (!understood) return null
  const steps = (Array.isArray(j.steps) ? j.steps : [])
    .filter((s) => !(s && typeof s === 'object' && s.asks === true && s.asked_for !== true))
    .map((s) => String(s && typeof s === 'object' ? s.text || s.step || '' : s ?? '').replace(/\s+/g, ' ').trim().slice(0, 120))
    .filter(Boolean).slice(0, 4)
  return {
    understood,
    steps: steps.map((t, i) => ({ id: `p${i + 1}`, text: t })),
    tier: TIERS.includes(j.tier) ? j.tier : 'standard',
    certainty: CERTAINTY.includes(j.certainty) ? j.certainty : 'likely',
    ...(j.memory === true ? { memory: true } : {}),
    ...(j.dates === true ? { dates: true } : {}),
    ...(j.talk === true ? { talk: true } : {}),
  }
}

// The front call: the front model first; if it errors, or has not answered by hedgeMs, the same call on the fast model — the first
// plan to come back within limitMs wins (the other is aborted). → {understood, steps, tier, certainty, model, ms, hedge} or null.
// (with no front model of its own — the default — a slow call is not asked twice; an error is retried once)
export function frontPlan({ text, files = [], hist = [], tasks = [], project = false, note = '', open = null, ways = '', signal, front = config.llm.frontModel, fast = config.llm.fastModel,
  limitMs = FRONT_MS, hedgeMs = HEDGE_MS, call = chat } = {}) {
  const t0 = Date.now()
  const messages = frontMessages({ text, files, hist, tasks, project, note, open, ways })
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(limitMs)])
  return new Promise((resolve) => {
    const runs = []
    let done = false, hedged = null, pending = 0, timer = null
    const finish = (v) => {
      if (done) return
      done = true
      clearTimeout(timer)
      for (const ac of runs) ac.abort()
      resolve(v)
    }
    const launch = (model) => {
      const ac = new AbortController()
      runs.push(ac)
      pending++
      Promise.resolve().then(() => call({ model, messages, temperature: 0, json: true, think: false, maxTokens: 400, timeoutMs: limitMs, signal: AbortSignal.any([deadline, ac.signal]) }))
        .then((m) => {
          const plan = readPlan(m?.content)
          if (!plan) throw new Error('the answer is not a plan')
          finish({ ...plan, model, ms: Date.now() - t0, hedge: hedged })
        })
        .catch((e) => {
          pending--
          if (done) return
          if (!deadline.aborted) console.warn(`[turn-plan] ${model} ${String(e.message || e).slice(0, 120)}`)
          if (!hedged) hedge('error')
          else if (!pending) finish(null)
        })
    }
    const hedge = (why) => {
      if (hedged || done) return
      hedged = why
      if (fast && (fast !== front || why === 'error')) launch(fast)
      else if (!pending) finish(null)
    }
    if (deadline.aborted) return finish(null)
    deadline.addEventListener('abort', () => finish(null), { once: true })
    timer = setTimeout(() => hedge('slow'), hedgeMs)
    launch(front)
  })
}

// ---------- the live state of a turn ----------

const views = new Map() // turn id → view

const base = (v) => ({ threadId: v.threadId, turnId: v.turnId, conversationId: convOf(v), at: Date.now() })
const convOf = (v) => (v.turn?.conv && !String(v.turn.conv).startsWith('none:') ? v.turn.conv : null)
function send(v, type, data) {
  v.lastAt = Date.now()
  emit(v.userId, type, { ...base(v), ...data })
}
export const viewOf = (turn) => (turn ? views.get(turn.id) || null : null)

// stage texts (the pill and the panel's 지금)
const STAGE = {
  reading: () => L('요청을 읽는 중', 'Reading your request'),
  data: () => L('회사 자료에서 찾는 중', 'Looking in the company data'),
  routing: () => L('어떻게 할지 정하는 중', 'Deciding how to do it'),
  queued: () => L('앞 요청이 끝나길 기다리는 중', 'Waiting for the request ahead'),
  preparing: () => L('에이전트가 준비하는 중', 'The agent is getting ready'),
  working: () => L('작업하는 중', 'Working'),
  writing: () => L('답을 쓰는 중', 'Writing the answer'),
  done: () => L('끝났어요', 'Done'),
  stopped: () => L('멈췄어요', 'Stopped'),
  asked: () => L('물어볼 게 있어 멈췄어요', 'Stopped to ask you'),
  failed: () => L('처리하지 못했어요', "Couldn't finish"),
  // (멈추기 pressed: the turn is being stopped — lib/agent.js stopTurns)
  stopping: () => L('멈추는 중', 'Stopping'),
}
// the stages a turn ends in (end)
const FINAL = ['done', 'stopped', 'asked', 'failed']
export const nextStepText = () => L('다음 단계를 쓰는 중', 'Writing the next step')

// The same to-do in progress for a long time (2026-12-14 recording: 47 minutes on 「링크 내용 확인」, news every few seconds, nobody told): the turn
// gets a notice (turn.notice {longStep}) once that to-do has been active this long — counted from when it became active, never from the last
// news. A notice only: the run goes on. PRO_TURN_STEP_NOTICE_MS; empty, not a number or under a second is the default, ten minutes (the same
// bar as a browser task's stall card — lib/browserSteps.js stallMsOf)
export const STEP_NOTICE_DEFAULT_MS = 10 * 60_000
export function stepNoticeMsOf(env = process.env) {
  const n = Number(env?.PRO_TURN_STEP_NOTICE_MS)
  return Number.isFinite(n) && n >= 1000 ? Math.round(n) : STEP_NOTICE_DEFAULT_MS
}

// The message is saved: the turn's view opens (turn.start) and the front call starts beside the existing path.
// files: what the message carries (names only reach the model); open: the document open beside the chat (openOf)
export function begin({ turn, userId, threadId, msgId, text, files = [], open = null, plan = config.llm.frontPlan }) {
  if (!turn) return null
  const v = {
    turn, turnId: turn.id, userId, threadId, msgId, startedAt: Date.now(), lastAt: Date.now(), plan: null, planState: 'reading',
    handler: null, stage: null, stages: [], todos: [], steps: [], notes: [], open: null, seq: 0, ended: null, abort: new AbortController(),
    // (the front call alone: a turn that resumes an asked one does not want it — resume)
    front: new AbortController(), resumed: false,
  }
  // (the front call switched off — PRO_FRONT_PLAN=off: the page shows no 「요청을 읽는 중」 head, only what the turn does)
  if (!plan) v.planState = 'off'
  views.set(turn.id, v)
  send(v, 'turn.start', { msgId, startedAt: v.startedAt, planState: v.planState })
  stage(turn, 'reading')
  v.ready = plan ? runFront(v, text, files, open) : Promise.resolve(null)
  return v
}

// (text may still be on its way — a message of a video only: lib/videoRead.js; null: there is nothing to plan)
async function runFront(v, text, files, open = null) {
  text = await text
  if (!text || v.ended) return null
  const [rows, tasks, room] = await Promise.all([history(v.threadId, 6).catch(() => []), taskCards(v.threadId), projectPlanOf(v)])
  // (the message itself is the last row: it is given as the message now; the rows written for a mail follow-up's turn stay that
  // conversation's own — lib/followConv.js withoutFollow)
  const hist = withoutFollow(rows).filter((r) => ['text', 'doc'].includes(r.kind) && r.content?.text).map((r) => ({ role: r.role, text: r.content.text }))
  if (hist.length && hist[hist.length - 1].role === 'user') hist.pop()
  const signal = AbortSignal.any([v.abort.signal, v.turn.abort.signal, v.front.signal])
  const p = await frontPlan({ text, files, hist, tasks, ...room, open, signal }).catch(() => null)
  if (v.ended) return null
  // (the turn resumes an asked one meanwhile: its plan is that turn's — resume; or the router answered it itself — answeredHere)
  if (v.resumed || v.answered) return v.plan
  if (p) {
    console.log(`[turn-plan] model=${p.model} ms=${p.ms}${p.hedge ? ` hedge=${p.hedge}` : ''} tier=${p.tier} certainty=${p.certainty} steps=${p.steps.length}${p.talk ? ' talk' : ''} thread=${String(v.threadId).slice(0, 8)}`)
    v.plan = { understood: p.understood, steps: p.steps, tier: p.tier, certainty: p.certainty, model: p.model, ms: p.ms, source: 'front', ...(p.memory ? { memory: true } : {}), ...(p.dates ? { dates: true } : {}), ...(p.talk ? { talk: true } : {}) }
  } else {
    if (v.turn.stopped) return null
    console.log(`[turn-plan] fallback after ${Date.now() - v.startedAt} ms thread=${String(v.threadId).slice(0, 8)}`)
    v.plan = { understood: fallbackText(), steps: [], tier: 'standard', certainty: 'unsure', source: 'fallback', ms: Date.now() - v.startedAt }
  }
  v.planState = 'planned'
  sendPlan(v)
  if (v.handler) logReadings(v)
  return v.plan
}
// a project room's message: its plan as text (lib/projectNote.js — the one there is now; a plan filled in on this turn is read from the next)
// (a member of a project others share reads its owner's plan — lib/projectMembers.js)
// (and the person's ways from their other projects — lib/personWays.js, change person-habits-across-projects: the person's, whoever owns the room)
async function projectPlanOf(v) {
  const t = await import('./projectMembers.js').then((PM) => PM.projectFor(v.userId, v.threadId)).catch(() => null)
  if (t?.kind !== 'project') return { project: false }
  const [PN, PW] = await Promise.all([import('./projectNote.js'), import('./personWays.js')])
  const [row, ways] = await Promise.all([PN.noteRow(t.user_id, v.threadId).catch(() => null), PW.forTurn(v.userId, v.threadId, { project: true })])
  return { project: true, note: PN.noteText(row?.note), ways: PW.waysNote(ways) }
}
// A message the front call read as one answered here (talk — a conversation, a question from what is known or from this room's materials):
// its plan waits for the handler — the router or the answer written here may answer it (answeredHere: then it is never shown); handed on, it
// is shown with the handler line (handler). Not a flash of 「인사에 짧게 답하기 · 원하는 작업이 무엇인지 확인하기」 before the answer (change
// router-short-answers), nor of 「RDF 트리플 저장 구조 분석 → 그래프 RAG 컨텍스트 최적화 비교 → 결론 도출」 (router-quick-knowledge-answers)
// (withheld: the company's data is being asked — lib/companyData.js: whoever answers in the end decides whether the plan is ever shown)
const held = (v) => !!v.withheld || (!!v.plan?.talk && !v.handler && config.llm.routerReply)
function sendPlan(v) {
  if (!v.plan || held(v)) return
  send(v, 'turn.plan', { understood: v.plan.understood, steps: v.plan.steps, handler: v.handler, tier: v.plan.tier, certainty: v.plan.certainty,
    alternatives: [], source: v.plan.source })
  watchStep(v)
}
// the plan and the router can read a message differently (the plan says summarise, the router starts a browser task):
// the handler line always comes from the router, and both readings are logged — their shape only, never what the person
// asked or what the plan says (review 11-25 #12)
function logReadings(v) {
  console.log(`[turn-plan] handler=${v.handler.kind}${v.handler.skill ? `:${v.handler.skill}` : ''} plan=${v.plan?.source || '-'} tier=${v.plan?.tier || '-'} understood=${String(v.plan?.understood || '').length}ch steps=${v.plan?.steps?.length ?? 0} thread=${String(v.threadId).slice(0, 8)}`)
}

// what the existing path decided: {kind: 'agent'|'browser'|'action'|'process', skill?, label}
export function handler(turn, h) {
  const v = viewOf(turn)
  if (!v || v.ended || v.handler?.kind === h.kind) return
  v.handler = { kind: h.kind, ...(h.skill ? { skill: h.skill } : {}), label: h.label || '' }
  if (v.plan) { sendPlan(v); logReadings(v) }
}
// A question for the company's data (change data-ask-anywhere): no plan while it is looked for, whichever of the two calls answered first. Answered
// there → answeredHere; not of that data → release: the plan comes with its handler, as for any other message
export function withhold(turn, h) {
  const v = viewOf(turn)
  if (!v || v.ended) return
  v.withheld = true
  send(v, 'turn.plan', { none: true, handler: { kind: h.kind, label: h.label || '' } })
}
export function release(turn) {
  const v = viewOf(turn)
  if (!v || v.ended || !v.withheld) return
  v.withheld = false
  stage(turn, 'routing')
}

// The turn resumes the run an agent's question stopped (lib/hitlResume.js): the work goes on under the plan that turn showed. The front
// call's plan for the short answer (「2번으로 해 주세요」) is not the task — it is not shown, not sent to the agent (planBlock) and the guard
// does not judge against it. plan: the asked answer's saved plan (content.plan) — its steps again, its to-dos as they stood, on to done.
// With no plan on the question (the front call was off, a routine's question), no plan: the card shows only what the turn does.
export function resume(turn, plan) {
  const v = viewOf(turn)
  if (!v || v.ended) return
  v.resumed = true
  v.front.abort()
  const p = plan && typeof plan === 'object' && String(plan.understood || '').trim() ? plan : null
  if (!p) {
    v.plan = null
    v.planState = 'off'
    send(v, 'turn.plan', { none: true, handler: v.handler })
    watchStep(v)
    return
  }
  const shown = (Array.isArray(p.steps) ? p.steps : []).slice(0, 20)
    .map((s, i) => ({ id: String(s?.id || `p${i + 1}`).slice(0, 20), text: String(s?.text || '').replace(/\s+/g, ' ').trim().slice(0, 160), state: s?.state }))
    .filter((s) => s.text)
  v.plan = { understood: String(p.understood).replace(/\s+/g, ' ').trim().slice(0, 240), steps: shown.map(({ id, text }) => ({ id, text })),
    tier: TIERS.includes(p.tier) ? p.tier : 'standard', certainty: 'sure', model: p.model || null, source: p.source === 'front' ? 'front' : 'fallback', resumed: true }
  v.planState = 'planned'
  sendPlan(v)
  // (the asked turn's steps were the agent's to-dos: they stand as the agent left them — the done ones stay done)
  if (p.fromTodos && shown.length) {
    setTodos(v, shown.map((s, i) => ({ id: `t${i + 1}`, text: s.text, state: s.state === 'done' ? 'done' : s.state === 'active' ? 'active' : 'pending' })))
    send(v, 'turn.todos', { todos: v.todos })
  }
}

// The front router answered the message itself — a short conversation that needs no tool, no material and no steps (lib/agent.js reply,
// change router-short-answers; 2026-12-12 「안녕?」 showed a plan card 「인사에 짧게 답하기 · 원하는 작업이 무엇인지 확인하기」 and waited 7 s
// for the agent). Its answer is the whole turn: no plan — the front call is not wanted any more, a plan already shown goes, and none comes
// later. h: the handler line.
export function answeredHere(turn, h) {
  const v = viewOf(turn)
  if (!v || v.ended) return
  v.answered = true
  v.front.abort()
  v.plan = null
  v.planState = 'off'
  if (h) v.handler = { kind: h.kind, label: h.label || '' }
  send(v, 'turn.plan', { none: true, handler: v.handler })
  watchStep(v)
}

// Part of the agent's work done by another handler it called (the built-in browser — lib/agentBrowser.js): the handler line says so —
// 「에이전트 · 브라우저 · NotebookLM」 — on the card while it runs and in the plan the answer keeps
export function alongside(turn, label) {
  const v = viewOf(turn)
  if (!v || v.ended || !v.handler || !label) return
  const base = v.handler.base || v.handler.label
  if (v.handler.label === `${base} · ${label}`) return
  v.handler = { ...v.handler, base, label: `${base} · ${label}` }
  sendPlan(v)
}

export function stage(turn, name, { text, detail } = {}) {
  const v = viewOf(turn)
  if (!v || (v.ended && !FINAL.includes(name))) return
  // (멈추기 pressed: 「멈추는 중」 stays until the turn ends — the agent's stream, still going for a moment, does not put 「다음 단계를 쓰는 중」 back)
  if (v.stopping && !FINAL.includes(name)) return
  if (name === 'stopping') { v.stopping = true; clearTimeout(v.stepTimer) }
  const t = text || STAGE[name]?.() || ''
  if (v.stage?.stage === name && v.stage.text === t && (v.stage.detail || null) === (detail || null)) return
  if (v.stage?.stage !== name) v.stages.push({ stage: name, ms: Date.now() - v.startedAt })
  v.stage = { stage: name, text: t, ...(detail ? { detail } : {}) }
  send(v, 'turn.stage', v.stage)
  if (!v.ended) watchStep(v)
}

// 「더 높은 모델로」 (lib/raise/run.js — change raise-model-and-learn): whether this turn can be raised now and where a raise stands —
// {state: 'ready' | 'raising' | 'choosing' | 'late', rung, id?, to?, tools?}
export function raise(turn, r) {
  const v = viewOf(turn)
  if (!v || v.ended) return
  v.raise = { ...(v.raise?.rung ? { rung: v.raise.rung } : {}), ...r }
  send(v, 'turn.raise', v.raise)
}

// deepagents plan_todos (the write_todos list, the whole list every time) → [{id, text, state}]
export function todosOf(list) {
  if (!Array.isArray(list)) return []
  return list.filter((t) => t && (typeof t === 'object' || typeof t === 'string')).slice(0, 20).map((t, i) => {
    const text = String(typeof t === 'string' ? t : t.content ?? t.text ?? t.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 160)
    const s = String(typeof t === 'object' ? t.status ?? t.state ?? '' : '').toLowerCase()
    const state = ['completed', 'complete', 'done'].includes(s) ? 'done' : ['in_progress', 'in-progress', 'active', 'running'].includes(s) ? 'active' : 'pending'
    return { id: `t${i + 1}`, text, state }
  }).filter((t) => t.text)
}
export function todos(turn, list) {
  const v = viewOf(turn)
  if (!v || v.ended) return
  const next = todosOf(list)
  if (!next.length) return
  setTodos(v, next)
  send(v, 'turn.todos', { todos: v.todos })
  if (v.stage?.stage === 'preparing') stage(turn, 'working')
}
// The to-dos as they stand now: an active one keeps when it became active (since, ms) while the agent rewrites the whole list — the same
// to-do is the one with the same words that was active before (deepagents sends the list again on every write_todos) — and the long-step
// notice follows the first active one (watchStep)
function setTodos(v, next, now = Date.now()) {
  const was = new Map(v.todos.filter((t) => t.state === 'active' && t.since).map((t) => [t.text, t.since]))
  v.todos = next.map((t) => (t.state === 'active' ? { ...t, since: was.get(t.text) || now } : t))
  watchStep(v)
}
// The step the screen shows under way (src/turnView.js stepsOf): the first active to-do; with no to-dos from the agent (it may never write
// any), the plan's first step once the turn is handed on or working — counted from then (planOnAt)
const STARTED = ['queued', 'preparing', 'working', 'writing']
function stepOn(v) {
  if (v.todos.length) return v.todos.find((t) => t.state === 'active') || null
  const first = v.plan?.steps?.[0]
  if (!first?.text || held(v) || !(v.handler || STARTED.includes(v.stage?.stage))) return null
  v.planOnAt ||= Date.now()
  return { id: first.id || 'p1', text: first.text, since: v.planOnAt }
}
// The step under way (stepOn): a notice once it has been active stepNoticeMsOf() — then {longStep: {todo, id, since, after}} — and the notice taken
// back ({longStep: null}) when another to-do becomes the active one, or none is. The turn's end (end) or its stop (stage stopping) ends the wait.
function watchStep(v) {
  const on = stepOn(v)
  const key = on ? `${on.text}\n${on.since}` : ''
  if (key === v.stepKey) return
  v.stepKey = key
  clearTimeout(v.stepTimer)
  if (v.longStep) { v.longStep = null; send(v, 'turn.notice', { longStep: null }) }
  if (!on || v.stopping) return
  const after = stepNoticeMsOf()
  v.stepTimer = setTimeout(() => {
    if (v.ended || v.stopping || views.get(v.turnId) !== v || v.stepKey !== key) return
    v.longStep = { todo: on.text, id: on.id, since: on.since, after }
    send(v, 'turn.notice', { longStep: v.longStep })
    // (its shape only — never the to-do's words)
    console.log(`[turn-plan] long step: one to-do active over ${Math.round(after / 1000)} s (${on.id}) thread=${String(v.threadId).slice(0, 8)}`)
  }, Math.max(0, on.since + after - Date.now()))
  v.stepTimer.unref?.()
}

// a trail entry as it is added (lib/workTrail.js — the same redaction): {tool, phase, hosts?, query?, file?}
export function step(turn, e) {
  const v = viewOf(turn)
  if (!v || v.ended || !e) return
  // (the same step at the same place again: the line it is already on counts it — key, as the saved trail does)
  const had = e.key ? v.steps.find((x) => x.key === e.key) : null
  const s = { seq: had ? had.seq : ++v.seq, phase: e.phase || '', tool: e.tool || '', text: e.phase || e.tool || '', ...(e.hosts ? { hosts: e.hosts } : {}),
    ...(e.query ? { query: e.query } : {}), ...(e.file ? { file: e.file } : {}), n: e.n || 1, ...(e.key ? { key: e.key } : {}) }
  if (had) Object.assign(had, s)
  else v.steps.push(s)
  if (v.steps.length > KEEP_STEPS) v.steps.splice(0, v.steps.length - KEEP_STEPS)
  send(v, 'turn.step', s)
}

// What the agent is told about these notes (lib/agent.js, after the plan): they are the person's to read, so they go in the person's main
// language (lib/mainLang.js) — the language their answer goes in — and the instruction is said in it (Korean for ko; English naming the
// language otherwise). 2026-12-03 production (M-1203-05): a Korean request's notes read 「Model still downloading probably.」 and 「The model
// downloaded but the process seems to have died. Rerunning.」 English mode: the English note (lib/lang.js ENGLISH_NOTE) already names
// progress notes — nothing more here.
export function notesInstruction(main) {
  if (isEn()) return ''
  const m = normMain(main) || 'ko'
  if (m === 'ko') return '\n\n[진행 메모] 도구를 부르는 사이사이에 쓰는 짧은 글(지금 하는 일, 알아낸 것)도 사람이 화면의 「메모」에서 읽어요. 메모도 답과 같은 언어로 쓰세요. 이 사람의 주 언어는 한국어예요. 사람이 다른 언어로 쓰거나 요청하지 않았다면 메모도 한국어 해요체로 쓰고, 영어로 쓰지 마세요.'
  return `\n\n[Progress notes] The short texts you write between tool calls (what you are doing, what you found) are read by the person on the screen (「메모」). Write them in the same language as your answer: this person's main language is ${langName(m)} (${nativeName(m)}). Unless they wrote in or asked for another language, write the notes in ${langName(m)} too.`
}

// an interim text: open (still being written, shown on the live line) or closed (it was followed by a tool event)
export function note(turn, text, { open = false } = {}) {
  const v = viewOf(turn)
  if (!v || v.ended) return
  const t = String(text || '').trim().slice(0, NOTE_CHARS)
  if (open) {
    if (v.open?.text === t) return
    v.open = { seq: v.seq + 1, text: t }
    return send(v, 'turn.note', { seq: v.open.seq, text: t, open: true })
  }
  v.open = null
  if (!t) return
  const n = { seq: ++v.seq, text: t }
  v.notes.push(n)
  if (v.notes.length > KEEP_NOTES) v.notes.splice(0, v.notes.length - KEEP_NOTES)
  send(v, 'turn.note', n)
}

// The turn is over: the card goes, the answer keeps the plan (saved). A front call still running is not wanted any more.
export function end(turn, state = 'done') {
  const v = viewOf(turn)
  if (!v || v.ended) return
  stage(turn, state)
  v.ended = state
  clearTimeout(v.stepTimer)
  v.abort.abort()
  send(v, 'turn.end', { state, ms: Date.now() - v.startedAt })
  views.delete(turn.id)
}

// The steps a saved plan keeps (2026-11-28 녹화 20:49: a step the turn could not do read done — 「계획 4/4」 — because every step of a
// finished turn was marked done, whatever happened). shown: the steps the person saw (the agent's to-dos, else the plan's).
//   - outcomes: how each step went (lib/planGuard.js final — done · missed · changed, with why)
//   - guard: the run stopped to ask (planGuard) — the step it stopped at is missed or changed with what happened; the steps before it
//     keep the agent's own state (done when it had no to-do list), the ones after it are pending
//   - checking: the end check is still to come — the agent's own states for now (a step it never marked is not done yet)
//   - none of these: a finished turn's steps read done, as before (no model to ask)
export function stepsOf(shown, { state = 'done', todos = false, outcomes = null, guard = null, checking = false } = {}) {
  const at = guard ? (guard.step ? guard.step - 1 : Math.max(0, shown.findIndex((s) => s.state !== 'done'))) : -1
  return shown.map((s, i) => {
    // (when a to-do became active is the live card's — not kept on the answer)
    const { why: _w, since: _s, ...base } = s
    if (guard) {
      if (i === at) return { ...base, state: guard.kind === 'changed' ? 'changed' : 'missed', why: String(guard.what || '').slice(0, 200) }
      if (i < at) return { ...base, state: todos ? (s.state === 'done' ? 'done' : 'pending') : 'done' }
      return { ...base, state: 'pending' }
    }
    const o = outcomes?.[i]
    if (o) return { ...base, state: o.state, ...(o.why ? { why: o.why } : {}) }
    if (checking || state === 'asked') return { ...base, state: todos ? s.state : 'pending' }
    return { ...base, state: state === 'done' ? 'done' : todos ? s.state : 'pending' }
  })
}

// what the answer (or the 「멈췄어요」 message) keeps: content.plan and content.notes
// body: the answer saved with it — a note that is part of it (an agent's question streamed before it asked) is not kept twice
// state: done · stopped · asked (the agent asked the person, or the guard stopped the run to ask); opts: stepsOf's
export function saved(turn, state, body = '', { outcomes = null, guard = null, checking = false } = {}) {
  const v = viewOf(turn)
  if (!v?.plan) return {}
  const notes = v.notes.map((n) => n.text).filter((t) => !(body && String(body).includes(t)))
  // (a guard's stop is read against the steps as they were when it judged — the agent may rewrite its to-dos before the stop lands:
  // review #132-8)
  const todos = guard?.steps?.length ? !!guard.fromTodos : !!v.todos.length
  const shown = guard?.steps?.length ? guard.steps : todos ? v.todos : v.plan.steps
  const steps = stepsOf(shown, { state, todos, outcomes, guard, checking })
  return {
    plan: { understood: v.plan.understood, steps, handler: v.handler, tier: v.plan.tier, model: v.plan.model || null, source: v.plan.source,
      state, ms: Date.now() - v.startedAt, stages: v.stages.slice(0, 20), fromTodos: todos, ...(checking ? { checking: true } : {}), ...(v.plan.resumed ? { resumed: true } : {}) },
    ...(notes.length ? { notes } : {}),
  }
}
// the end check came back (lib/planGuard.js final): the saved plan with each step's outcome. With none (the check's model did not answer in
// time, or its answer did not fit the steps) the plan says so — unchecked — and each step keeps the agent's own state (a step it never marked
// is not done): 2026-12-01 production, a NotebookLM turn that ended 「결과를 확인하지 못했어요」 was saved 「계획 4/4」 by the old fallback
// (every step done), the opposite of what had happened
export function settledPlan(plan, outcomes) {
  if (!plan || typeof plan !== 'object') return plan
  const { checking: _c, unchecked: _u, ...rest } = plan
  const steps = Array.isArray(plan.steps) ? plan.steps : []
  const fit = outcomes && outcomes.length === steps.length ? outcomes : null
  if (!fit) return { ...rest, unchecked: true, steps: stepsOf(steps, { state: plan.state || 'done', todos: !!plan.fromTodos, checking: true }) }
  return { ...rest, steps: stepsOf(steps, { state: plan.state || 'done', todos: !!plan.fromTodos, outcomes: fit }) }
}

// §1.4: what the agent is told after the person's message — the plan, recorded first where the agent has a to-do list tool (production
// deepagents has none: deepagents adds TodoListMiddleware only for codex models — naming a missing tool made codex stop, 2026-11-28
// experiment), and no more than it. And the agreement for leaving it (the user, 2026-11-28: 「원래 계획이 아닌 계획을 벗어날 때는 휴먼 인더
// 루프로 우리 서버 쪽으로 알려줘야 된다라고 하는 게 명시가 돼 있어야 돼」): a step that cannot be done as planned is not substituted —
// the agent asks with request_human_input (deepagents' tool; Lite turns its human_input_required into the question card). Named on
// purpose: Claude Code loads MCP tools only when it looks for them by name. Without it, deepagents · Claude Code · codex stopped in
// prose (no question reached Lite, and the plan was saved as done); with it all three asked 18/18 · 18/18 · 8/8, no false stops with this
// text (0/6). A turn nobody is there to answer (a routine run unattended — store.auto, lib/followups.js) gets the plan without it (ask:false).
export const OFF_PLAN_KO = '계획대로 할 수 없을 때: 어떤 단계를 계획대로 할 수 없거나(찾는 자료가 없음, 파일이 열리지 않음, 권한이 없음, 필요한 도구가 없음 등) 계획과 다른 방법·자료·결과물이 있어야 할 것 같으면 다른 것으로 대신하지 마세요. request_human_input 도구로 무슨 일이 있었는지, 왜 계획대로 못 하는지, 고를 수 있는 길 2~3가지를 알리고 답을 기다리세요. 요청의 뜻을 그대로 지키는 작은 다듬기(검색어 바꾸기, 단계 나누기·합치기)는 묻지 않고 해도 됩니다.'
export const OFF_PLAN_EN = 'When you cannot follow the plan: if a step cannot be done as planned (the material is not found, a file does not open, no permission, a needed tool is missing, …) or it seems to need a different method, source or deliverable than the plan, do not substitute something else. Call the request_human_input tool: say what happened, why the plan cannot be followed, and 2-3 options to choose from, then wait for the answer. Small refinements that keep the request\'s intent (changing search words, splitting or merging steps) are fine without asking.'
// Waits for the front call (it ends by FRONT_MS from the message); nothing when it fell back or is off.
// (a turn that resumes an asked one: nothing — its plan went with the turn that asked, and the agent goes on from there — resume)
export async function planBlock(turn, { ask = true } = {}) {
  const v = viewOf(turn)
  if (!v?.ready || v.resumed) return ''
  const plan = v.plan || await Promise.race([v.ready, new Promise((r) => setTimeout(() => r(null), Math.max(0, FRONT_MS + 300 - (Date.now() - v.startedAt))))])
  if (!plan || plan.source !== 'front') return ''
  const steps = plan.steps.map((s, i) => `${i + 1}. ${s.text}`).join('\n')
  return L(`\n\n[계획] ${plan.understood}\n${steps ? `${steps}\n` : ''}이 계획대로만 하세요. 할 일 목록 도구가 있으면 이 계획을 먼저 기록하고(다듬어도 됩니다), 없으면 그냥 진행하세요 — 기록 도구가 없는 것은 계획에서 벗어난 것이 아닙니다.\n요청하지 않은 결과물은 만들지 마세요. 더 하면 좋을 일이 있으면 끝에 말로 제안하세요.${ask ? `\n${OFF_PLAN_KO}` : ''}`,
    `\n\n[Plan] ${plan.understood}\n${steps ? `${steps}\n` : ''}Do only this plan. If you have a to-do list tool, record this plan with it first (you may refine it); if not, just go ahead — not having one is not a departure from the plan.\nDo not produce deliverables that were not asked for; if more seems useful, say so at the end.${ask ? `\n${OFF_PLAN_EN}` : ''}`)
}

// the live state of this person's turns in a thread (the page opened mid-turn)
// the messages of a room whose turn here has not learned its conversation yet, whoever sent them (routes/raise.js)
export const untold = (threadId) => [...views.values()].filter((v) => v.threadId === threadId && !v.ended && v.msgId && !v.turn.conv).map((v) => String(v.msgId))
export function snapshot(userId, threadId) {
  return [...views.values()].filter((v) => v.userId === userId && v.threadId === threadId && !v.ended).map((v) => ({
    ...base(v), msgId: v.msgId, startedAt: v.startedAt, lastAt: v.lastAt, planState: held(v) ? 'reading' : v.planState,
    plan: v.plan && !held(v) ? { understood: v.plan.understood, steps: v.plan.steps, tier: v.plan.tier, certainty: v.plan.certainty, source: v.plan.source, alternatives: [] } : null,
    handler: v.handler, stage: v.stage, todos: v.todos, steps: v.steps.slice(-KEEP_STEPS), notes: v.notes, open: v.open, longStep: v.longStep || null, raise: v.raise || null,
  }))
}

// (thread: how a person's thread is found — tests give their own)
export function turnRoutes(auth, { thread = getThread } = {}) {
  const r = express.Router()
  r.get('/threads/:id/turn', auth, async (req, res) => {
    const t = await thread(req.user.id, req.params.id).catch(() => null)
    if (!t) return res.status(404).end()
    res.json({ now: Date.now(), turns: snapshot(req.user.id, t.id) })
  })
  return r
}

// ---------- interim text (§3.4) ----------
// Bookkeeping calls (the to-do list, a think step — the ones the work trail leaves out too, lib/workTrail.js) are not work: text
// before them is not "interim". A 1,500-character summary, then write_todos, then 「모든 단계를 마쳤어요.」 is one answer
// (review 11-25 #2: only the last line was saved).
// the agent stops to ask the person itself (deepagents' HITL tool — the agreement above): a tool name, not a reading of meaning
export const asksPerson = (tool) => String(tool || '').trim().toLowerCase() === 'request_human_input'
export const bookkeeping = (tool) => /^(write_todos|think|todo)/i.test(String(tool || ''))
// Tokens are collected per segment; a segment ends at a tool event (tool_start, plan_tools) or the end of the stream. Under
// PROMOTE_CHARS it shows only on the card's live line (onOpen); past it, with no tool event, it becomes the draft answer (onDelta,
// streamed from then on); a tool event after that takes it back (onRetract) and it becomes a note (onNote), as a short one does.
export function createSegments({ promoteAt = PROMOTE_CHARS, onDelta, onRetract, onNote, onOpen, onPromote, stream = true } = {}) {
  let seg = '', promoted = false, lastClosed = ''
  return {
    token(t) {
      if (!t) return
      seg += t
      if (promoted) return onDelta?.(t)
      if (stream && seg.trim().length > promoteAt) { promoted = true; onPromote?.(); onDelta?.(seg); return }
      onOpen?.(seg)
    },
    // a bookkeeping call between two runs of text: the segment goes on, with a paragraph break between the two messages
    mark() {
      if (seg.trim() && !/\n\s*$/.test(seg)) { seg += '\n\n'; if (promoted) onDelta?.('\n\n') }
    },
    cut() {
      const s = seg.trim()
      if (s) {
        if (promoted) onRetract?.()
        onNote?.(s)
        lastClosed = s
      }
      seg = ''
      promoted = false
    },
    // the answer at the end of the stream: the open segment, else the last closed one
    current: () => seg.trim(),
    answer: () => seg.trim() || lastClosed,
    lastClosed: () => lastClosed,
    promoted: () => promoted,
  }
}

// ---------- the answer saved for a turn (§3.4) ----------
// deepagents' done.content is the last assistant message — unless deepagents could not read that message's text (core/utils/
// output_utils.py extract_final_text): then it is the streamed fallback, the whole run's text, every token: the short notes the agent
// writes before its tool calls too (2026-12-01: two answers
// saved as 「# … Let me try the other Drive search tool, which may use the user's own Google connection.jyjang@… 이제 자료 내용을
// 확인할게요. …」 once the company's default model became one that writes such notes). finalAnswer takes the answer as the stream's own
// segments split it (createSegments) when done.content is that whole text — or, when the agent stopped to ask the person (request_human_input), the
// interrupt as JSON: {"type":"human_input_required","question","context","options","run_state"} (deepagents executor.py). That JSON
// was saved as the answer (review 11-25 #1). The question becomes the answer; any other JSON is never taken as answer text.
// → {question, context, options, quick, refusal} of that JSON, or null (the phone's notification of the question reads them: lib/askPerson.js).
// quick: the asker marked the choice light enough to be answered from a lock screen's button; refusal: which option declines — only these
// make a notification's answer buttons (review 11-26, PR #89); neither is guessed from the words
// run_state: the paused run's state as deepagents sent it (the answer resumes that run — lib/hitlResume.js keeps a bounded copy), or null
export function humanInputParts(text) {
  const t = String(text ?? '').trim()
  if (!t.startsWith('{')) return null
  let j
  try { j = JSON.parse(t) } catch { return null }
  if (!j || j.type !== 'human_input_required' || !String(j.question || '').trim()) return null
  const options = (Array.isArray(j.options) ? j.options : []).map((o) => String(o && typeof o === 'object' ? o.label ?? o.text ?? o.value ?? '' : o ?? '').trim()).filter(Boolean).slice(0, 6)
  const refusal = typeof j.refusal === 'string' && options.includes(j.refusal.trim()) ? j.refusal.trim() : null
  const runState = j.run_state && typeof j.run_state === 'object' && !Array.isArray(j.run_state) ? j.run_state : null
  return { question: String(j.question).trim(), context: String(j.context || '').trim(), options, quick: j.quick === true, refusal, run_state: runState }
}
export function humanInput(text) {
  const p = humanInputParts(text)
  if (!p) return null
  // (the options as a list right under the question: the chat's quick replies read them — src/replies.js)
  return [p.context, [p.question, ...p.options.map((o) => `- ${o}`)].join('\n')].filter(Boolean).join('\n\n')
}
const isJson = (t) => { const x = String(t ?? '').trim(); if (!/^[[{]/.test(x)) return false; try { JSON.parse(x); return true } catch { return false } }
// done: done.content (or null); segs: the stream's segments (createSegments) → {text, asks}
export function finalAnswer(done, segs) {
  const asked = humanInput(done)
  if (asked) return { text: asked, asks: true }
  const d = typeof done === 'string' && !isJson(done) ? done.trim() : ''
  const seg = segs?.answer?.() || ''
  // the last message only (done.content), unless the segment it ends is longer — the text before it was followed by bookkeeping
  // only (a summary, then write_todos, then a closing line): then the whole segment is the answer — unless what came before is one
  // short line (「Update README structure section.」 ahead of the whole answer, 2026-11-28 녹화 20:49): that is not part of it
  // (review #132-11: a 400-character summary before a longer closing is still kept)
  const before = d && seg.length > d.length && seg.endsWith(d) ? seg.slice(0, seg.length - d.length).trim() : ''
  if (before && (before.includes('\n') || before.length > PROMOTE_CHARS)) return { text: seg }
  // done.content as the whole run's text (above): it ends with the answer segment and holds more before it — the notes before tool
  // calls — so the segment is the answer. Compared without whitespace: the segments put a paragraph break between two messages around a
  // bookkeeping call (mark), the run's text does not. (A form the stream did not segment the same way keeps done.content, as before.)
  const bare = (t) => String(t).replace(/\s+/g, '')
  if (d && seg && bare(d).length > bare(seg).length && bare(d).endsWith(bare(seg))) {
    // …unless the answer ends with one short line after a real tool call (「파일로도 저장했어요.」 once the long answer was also saved
    // to a file or sent): then the long text just before that call is the answer too, as done.content kept it (review of #174)
    const prev = segs?.lastClosed?.() || ''
    const last = segs?.current?.() || ''
    if (last && last === seg && !last.includes('\n') && last.length <= PROMOTE_CHARS && prev.length > PROMOTE_CHARS && bare(d).endsWith(bare(prev) + bare(last))) {
      return { text: `${prev}\n\n${last}` }
    }
    return { text: seg }
  }
  return { text: d || seg }
}

// The person's own message and the front router (lib/agent.js): a message about the result just made goes to the agent that
// made it, so the router's call is not wanted once that is found — it is aborted (review 11-25 #11). → {about, routed}
export async function aboutOrRoute({ about, route, signal }) {
  const ac = new AbortController()
  const sig = signal ? AbortSignal.any([signal, ac.signal]) : ac.signal
  const a = Promise.resolve().then(about).catch(() => null).then((x) => { if (x) ac.abort(); return x })
  const [found, routed] = await Promise.all([a, Promise.resolve().then(() => route(sig)).catch(() => null)])
  return { about: found, routed: found ? null : routed }
}

// 프로젝트에서 한 일 → 프로세스 마이닝(2026-12-04 녹화 지적 8, 설계 docs/process-mining-project/design.md). 사용자: 「이렇게 프로젝트 안에서
// 동작을 할 때, 이거는 일종의 프로세스로 나중에 정립할… 프로세스 마이닝에 좋은 하나의 한 턴이 되는 거지」 · 「발견이 잘 안 되면, 여기
// 프로젝트에서 직접 이 내용을 프로세스 마이닝으로 전달, 이렇게 말로 우리가 전달할 수도 있겠지」.
//   1 기록(recordTurn): 프로젝트에서 일을 한 에이전트 턴 하나 → 한 건(case = 프로젝트 하나, `project:<thread id>`)의 사건들 — 사람의 요청,
//     그다음 계획에서 끝낸(done) 단계마다 하나(단계 이름은 모델이 쓴 그대로 · 누가(사람 · 에이전트) · 언제). 다른 기록처럼
//     handover_events 에 쌓는다(mining/recorder.js · meetings/record.js 와 같은 모양) — 마이너 · 지도 셈(ontology/build.js)이 그대로 읽는다.
//     handover_events 는 Process GPT 와 함께 쓰는 테이블이라 바꾸지 않는다(sql/033): source 검사가 'project' 를 받으면 그 값으로,
//     아니면(지금의 운영 · 개발) agent_delegation 으로 쓰고 artifact_refs 의 표식 {origin:'project'} 로 프로젝트에서 온 것임을 남긴다.
//     요청 줄은 명시한 인계가 아니고(is_explicit false) 정규화 라벨이 없다 — 그 문장은 활동 이름이 아니라서, Process GPT 마이너
//     (process-miner eventlog.py pick_label: agent_delegation 이면 activity_label 을 쓰지 않는다)도 활동으로 믿지 않는다. 지도 셈은 둘 다
//     출처 'project'(「프로젝트 N건」 — 프로젝트 수)로 센다. 일을 한 턴만(도구를 부르거나 파일을 만들었고, 끝낸 단계가 있고, 앞단 계획이
//     가벼운 답 light 가 아닌 턴 — 말뜻이 아니라 턴이 한 일의 모양으로), 사람이 직접 한 요청만(shouldRecord), 답 하나에 한 번
//     (trigger_message_uuid = 그 턴의 답 · 단계 번호 — 「그래도 새로 하기」로 같은 메시지를 다시 돌린 답도 따로 남는다).
//   2 말로 보내기(sendByWords): 프로젝트에서 「이 프로젝트 내용을 프로세스 지도로 보내」 → 라우터 도구 send_to_process_map → 이 프로젝트의
//     요청 · 끝낸 단계(순서대로)를 재료로 말로 고치기의 계획(editmap.js planEdit — 프롬프트 edit-map, 재료 kind project)을 만들고,
//     관리자의 「적용」이 아닌 제안 넣기(editmap.js proposeNew — 새 프로세스 하나, 단계 「제안」, 띠 project 「프로젝트에서」)로 지도에 둔다.
//     프로세스 이름은 모델이 짓는다. 사람이 직접 적은 말일 때만, 프로젝트 하나에 프로세스 하나(다시 보내면 같은 프로세스를 새 흐름으로).
//     보낸 프로세스는 관리자가 채택하기 전까지 아무것도 하지 않는다(ontology/events.js inertProcess — 동료의 시작 카드 · 짝짓기 후보가
//     아니다). 프로젝트 대화는 주인만 보므로 지도에 남는 것은 단계 이름뿐이다: 그래프 이력 · 장부의 까닭에 프로젝트 제목을 넣지 않고,
//     파일은 이름 · 형식만(공개 주소를 넣지 않는다), 일의 근거에서 요청 문장은 프로젝트 주인에게만 보인다(ontology/evidence.js).
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q } from './supa.js'
import { maskPii } from './policy/pii.js'
import { L } from './lang.js'

const T = () => config.tenantId
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
export const ORIGIN = 'project'
// a project's case: its thread (a uuid — the same id never reaches two companies)
export const caseOfProject = (threadId) => `project:${threadId}`
export const isProjectCase = (caseId) => String(caseId || '').startsWith('project:')
// a handover_events row that came from a project: the source itself, or — where the table does not take that source — the mark on its refs
export const isProjectRow = (r) => r?.source === ORIGIN || (Array.isArray(r?.artifact_refs) && r.artifact_refs.some((a) => a?.origin === ORIGIN))
// the same test in SQL, on handover_events aliased `h` (ontology/evidence.js · history.js)
export const PROJECT_ROW_SQL = (h = 'h') => `(${h}.source = '${ORIGIN}' or ${h}.artifact_refs @> '[{"origin":"${ORIGIN}"}]'::jsonb)`

// ---------- 1 a turn → its events (pure) ----------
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

// One finished turn → [{kind: 'request'|'step', label, actor: 'person'|'agent', at, msg, step?, files?}], in order: the person's request (what
// the front plan understood — a sentence the model wrote; the person's own first line when the plan fell back), then each step the plan marks
// done, with the label the plan has (the agent's to-dos, else the front plan's steps — model-written). Steps carry no times of their own: they
// are spread over the turn, the last at the answer. A turn that asked, stopped or did no work → [].
// said: the person's message row {id, created_at, content}; answer: the answer row {id, created_at, content}; files: [{name}] (kept: the name
// and its kind — the extension; never a link: the project's files are its owner's). Every event carries the answer (turn: its id — the
// row's trigger) and the turn's start (t0 — writeEvents spreads the steps again when it has to start later)
const spread = (start, end, i, n) => new Date(start + Math.round(((end - start) * (i + 1)) / n)).toISOString()
// a file the turn made → {name, kind} (kind: its extension, lower case — structure, not meaning); no name → null
export function fileRef(f) {
  const name = String(f?.name || '').trim().slice(0, 200)
  if (!name) return null
  const dot = name.lastIndexOf('.')
  const kind = dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase().slice(0, 12) : ''
  return { name, ...(kind ? { kind } : {}) }
}
export function turnEvents({ said = null, answer, files = [] } = {}) {
  const c = answer?.content || {}
  const plan = c.plan
  if (!plan || (plan.state && plan.state !== 'done') || c.stopped || !didWork(c, files)) return []
  const steps = plan.steps.filter((s) => s?.state === 'done' && clean(s.text))
  const end = new Date(answer.created_at || Date.now()).getTime()
  const start = Math.min(end, new Date(said?.created_at || end).getTime())
  const asked = plan.source === 'front' || plan.resumed ? clean(plan.understood) : clean(String(said?.content?.text || '').split('\n').find((x) => x.trim()))
  const out = []
  const turn = String(answer.id)
  const t0 = new Date(start).toISOString()
  if (asked) out.push({ kind: 'request', label: maskPii(asked).slice(0, 240), actor: 'person', at: t0, msg: said?.id || answer.id, turn, t0 })
  const made = files.map(fileRef).filter(Boolean)
  steps.forEach((s, i) => {
    out.push({ kind: 'step', label: maskPii(clean(s.text)).slice(0, 160), actor: 'agent', at: spread(start, end, i, steps.length), msg: answer.id, step: i + 1, turn, t0,
      ...(i === steps.length - 1 && made.length ? { files: made } : {}) })
  })
  return out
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
// the source a row is written with: 'project' where the table takes it, else agent_delegation — work handed to the agent. Not chat_handover:
// that source says a person wrote the next step themselves (Process GPT's miner trusts its activity_label as an activity — eventlog.py
// pick_label), and the request is a sentence, not a step's name
export const sourceFor = (ok) => (ok ? ORIGIN : 'agent_delegation')
const checkViolation = (e) => e?.code === '23514' || /handover_events_source_check|violates check constraint/i.test(String(e?.message || ''))

// the row's trigger: the answer it came from and the step's number (0 — the request). The table keeps one row per (from room, to user,
// trigger) (uq_handover_events_agent_delegation — every row of a project's case goes to the agent, so a turn's steps need triggers of their
// own); it is also how a turn already written is known. By the answer, not the person's message: 「그래도 새로 하기」 runs the same message
// again and its new answer is a turn of its own
export const triggerOf = (ev) => `${ev.turn ?? ev.msg}:${ev.step || 0}`
const uniqueViolation = (e) => e?.code === '23505'

// one event → the row's values (pure). person {id, name} · agent {id, name} · prev: the case's last row so far ({to_user_id, to_user_name,
// to_is_agent, occurred_at}) · ok: the table takes source 'project'.
// The labels: a step's name (model-written, short) is the activity — activity · next · norm all carry it. The request is a sentence, never an
// activity: no next · norm label (a miner takes those as the step's name), the sentence is the instruction — and the activity_label only
// under agent_delegation, where it is the words that handed the work over and Process GPT's miner never reads it as an activity (pick_label);
// under 'project' the miner would, so there it is empty. Lite's map reads a row's words as activity · next · instruction (build.js rawOf).
export function rowOf(ev, { caseId, threadId, person, agent, prev = null, ok = false }) {
  const isAgent = ev.actor === 'agent'
  const from = isAgent ? agent : person
  const source = sourceFor(ok)
  const latency = prev?.occurred_at ? Math.max(0, Math.round((new Date(ev.at) - new Date(prev.occurred_at)) / 1000)) : null
  const mark = { type: 'origin', origin: ORIGIN, thread: threadId, msg: ev.msg, kind: ev.kind, ...(ev.step ? { step: ev.step } : {}) }
  const step = ev.kind === 'step'
  return {
    tenant_id: T(), case_id: caseId, source, is_explicit: false,
    from_user_id: String(from.id), from_user_name: from.name || null, from_is_agent: isAgent,
    // the request goes to the agent; a step the agent did is its own (the map reads a project row's doer from its from side — build.js)
    to_user_id: String(agent.id), to_user_name: agent.name || null, to_role: isAgent ? agent.role || null : null, to_is_agent: true, agent_orch: 'deepagents',
    activity_label: step || source === 'agent_delegation' ? ev.label : null,
    next_activity_label: step ? ev.label : null, norm_activity_label: step ? ev.label : null, instruction: step ? null : ev.label,
    // (a neutral reason: the project's title stays in the project — its threads are its owner's)
    reason: L('프로젝트에서 한 일', 'Work done in a project'),
    artifact_refs: [mark, ...(ev.files || []).map(fileRef).filter(Boolean).map((f) => ({ type: 'file', origin: ORIGIN, ...f }))],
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

// The case's events stay in order (pure): a turn written after a later one (two turns at once, a re-run) starts after the case's last row —
// each event at least 1 ms after the one before; the steps are spread again from the turn's (clamped) start to its answer (or just after the
// start, when the answer is earlier than that). after: the case's last occurred_at (or null) → the events with their `at` set
export function retime(events = [], after = null) {
  if (!events.length) return events
  const ms = (x) => new Date(x).getTime()
  const floor = after ? ms(after) + 1 : -Infinity
  const steps = events.filter((e) => e.kind === 'step')
  const t0 = ms(events[0].t0 ?? events[0].at)
  const last = Math.max(...events.map((e) => ms(e.at)))
  const start = Math.max(t0, floor)
  const end = Math.max(last, start + steps.length)
  let i = 0
  let prev = -Infinity
  return events.map((e) => {
    let at = e.kind === 'step' ? ms(spread(start, end, i++, steps.length)) : start
    at = Math.max(at, prev + 1, floor)
    prev = at
    return { ...e, at: new Date(at).toISOString() }
  })
}

// the turn's events into its project's case — once per turn (a row of this turn's messages already there: nothing). → number of rows written
// deps (tests): run — the query function, ok — whether the table takes source 'project'
export async function writeEvents(threadId, events, { person, agent }, { run = q, ok = null } = {}) {
  if (!events.length) return 0
  const caseId = caseOfProject(threadId)
  const [had] = await run('select 1 from handover_events where tenant_id=$1 and case_id=$2 and trigger_message_uuid = any($3) limit 1', [T(), caseId, events.map(triggerOf)])
  if (had) return 0
  let take = ok ?? (await sourceAllowed(run))
  let [prev] = await run('select to_user_id, to_user_name, to_is_agent, occurred_at from handover_events where tenant_id=$1 and case_id=$2 order by occurred_at desc limit 1', [T(), caseId])
  let n = 0
  for (const ev of retime(events, prev?.occurred_at || null)) {
    let row = rowOf(ev, { caseId, threadId, person, agent, prev, ok: take })
    try { await run(INSERT, argsOf(row)) } catch (e) {
      // the same turn written meanwhile (a second end of the same answer): it is there — nothing more
      if (uniqueViolation(e)) return n
      // the table refused source 'project' after all (its check changed since it was read): the allowed source, the mark on the refs
      if (!take || !checkViolation(e)) throw e
      take = false
      allowed = false
      row = rowOf(ev, { caseId, threadId, person, agent, prev, ok: false })
      await run(INSERT, argsOf(row))
    }
    prev = { to_user_id: row.to_user_id, to_user_name: row.to_user_name, to_is_agent: row.to_is_agent, occurred_at: row.occurred_at }
    n++
  }
  return n
}

// who the events name: the person (Process GPT's name for them is what its handover rows hold — mining/recorder.js) and their agent
// (the same one meetings name — meetings/service.js)
export async function peopleOf(user) {
  const [p] = await q(`select coalesce(nullif(pr.name, ''), u.username, u.email, $2) as name from (select $1::text as id) x
                         left join pro_profile pr on pr.user_id::text = x.id left join users u on u.id::text = x.id limit 1`, [String(user.id), user.email || '']).catch(() => [])
  const name = clean(p?.name || user.name || user.email || '')
  return { person: { id: String(user.id), name }, agent: { id: 'deepagents', name: L(`${name}님의 에이전트`, `${name}'s agent`), role: L('에이전트', 'Agent') } }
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

// After a project turn's answer is out (lib/agent.js, the person's own request — shouldRecord): the plan as the end
// check left it (settled — the promise of the patched message, lib/agent.js settlePlan), else as saved. Never holds the answer up.
export async function recordTurn({ user, threadId, msg, saidId = null, files = [], settled = null }) {
  const final = (settled && (await Promise.resolve(settled).catch(() => null))) || msg
  if (!final?.content?.plan) return 0
  const [said] = saidId ? await q('select id, created_at, content from pro_messages where id=$1 and thread_id=$2', [saidId, threadId]).catch(() => []) : []
  const events = turnEvents({ said: said || null, answer: final, files: (files || []).map((f) => f?.content || f).filter((f) => f?.name) })
  if (!events.length) return 0
  return writeEvents(threadId, events, await peopleOf(user))
}
export function recordTurnSoon(args) {
  recordTurn(args).catch((e) => console.warn('[project-mining] record', e.message))
}

// ---------- 2 by words ----------
// A project's work so far, oldest first: each answer that did work with the request it answered (the person's latest message before it) →
// [{request, steps: [label], at}] (pure — the same reading as recordTurn, over the thread's messages: turns from before this was recorded
// too); an answer row's `made`: the file cards its turn posted
export function projectTurns(rows = []) {
  const out = []
  let said = null
  for (const r of rows) {
    if (r.role === 'user' && ['text', 'doc'].includes(r.kind)) { said = r; continue }
    if (r.role !== 'agent' || !r.content?.plan) continue
    const evs = turnEvents({ said, answer: r, files: Array.isArray(r.made) ? r.made : [] })
    if (!evs.length) continue
    out.push({ request: evs.find((e) => e.kind === 'request')?.label || '', steps: evs.filter((e) => e.kind === 'step').map((e) => e.label), at: r.created_at })
  }
  return out
}
// the material the model reads (editmap.js materialInput: {kind, name, text}) — the requests and the steps done, in order, at most `max` lines
export function materialOf(title, turns, max = 60) {
  const lines = []
  turns.forEach((t, i) => {
    if (t.request) lines.push(`${L('요청', 'Request')} ${i + 1}: ${t.request}`)
    for (const s of t.steps) lines.push(`  - ${L('끝낸 단계', 'Done')}: ${s}`)
  })
  return { kind: 'project', id: '', name: clean(title).slice(0, 80) || L('프로젝트', 'Project'), ops: [], text: lines.slice(0, max).join('\n').slice(0, 4000) }
}
// one process per project (sending again gives the same process its new flow — editmap.js proposeNew)
export const processKeyOf = (threadId) => `said:project-${crypto.createHash('sha1').update(`${T()}|${threadId}`).digest('hex').slice(0, 10)}`
// the words the plan is made from: what the person said, and what the material is for (composed here, never read for meaning)
export const wordsOf = (said, title) => `${clean(said).slice(0, 300)}\n(${L(`프로젝트 「${clean(title).slice(0, 60)}」에서 한 일을 회사가 다음에도 되풀이할 프로세스 하나로 — 이번 건만의 고객 이름 · 날짜 · 금액은 단계 이름에 넣지 않는다`,
  `the work done in the project "${clean(title).slice(0, 60)}" as one process the company repeats — no customer names, dates or amounts of this one case in the step names`)})`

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
// and runs after the reply. One send at a time a thread (a second quick 「보내」 is told the first is still going). The card says where to look:
// 「새로 발견」 only when the process is listed there (fresh — it was not 제안 two weeks ago, ontology/fresh.js); else the map.
// deps (tests): thread · rows · post · update · plan (planEdit) · propose (proposeNew) · enabled · fresh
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
  const rows = deps.rows ? await deps.rows(threadId) : await q(`select id, role, kind, content, created_at from pro_messages where thread_id=$1 and kind in ('text','doc','file') order by created_at`, [threadId])
  // (a turn's file cards follow its answer: they go with the answer before them)
  const withFiles = []
  for (const r of rows) {
    if (r.kind === 'file' && r.role === 'agent') { const last = withFiles.findLast((x) => x.role === 'agent' && x.content?.plan); if (last) last.made.push(r.content || {}); continue }
    withFiles.push({ ...r, made: [] })
  }
  const turns = projectTurns(withFiles)
  if (!turns.length) return say(L('이 프로젝트에는 아직 지도로 보낼 만한 일이 없어요 — 에이전트가 단계를 끝낸 일이 쌓이면 보낼 수 있어요.', "This project has no work to send yet — once the agent has finished steps here, it can be sent."))
  const title = clean(thread.title) || L('프로젝트', 'Project')
  const words = wordsOf(said, title)
  if (sending.has(String(threadId))) return say(L('이 프로젝트는 지금 프로세스 지도로 보내는 중이에요 — 끝나면 위 카드에 결과가 나와요.', 'This project is being sent to the process map now — the card above shows the result when it is done.'))
  sending.add(String(threadId))
  let card
  try {
    card = await post(user.id, threadId, 'agent', 'onto-edit', { state: 'pending', words: clean(said).slice(0, 300), proc: null, from: ORIGIN, project: { id: threadId, title }, ...tag })
  } catch (e) { sending.delete(String(threadId)); throw e }
  const run = async () => {
    const E = deps.plan && deps.propose ? null : await import('./ontology/editmap.js')
    const plan = await (deps.plan || E.planEdit)(user, { words, materials: [materialOf(title, turns)] })
    if (!plan?.ops?.some((x) => x.op === 'new_process')) {
      return update(user.id, card.id, { state: 'failed', error: plan?.question || plan?.refused?.[0]?.why || L('이 프로젝트의 일을 프로세스로 옮기지 못했어요.', "I couldn't turn this project's work into a process.") })
    }
    // (the graph's history and the ledger get a neutral reason and the person's own words — never the project's title: its threads are its owner's)
    const applied = await (deps.propose || E.proposeNew)(user, { ops: plan.ops, words: clean(said), key: processKeyOf(threadId), band: ORIGIN,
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

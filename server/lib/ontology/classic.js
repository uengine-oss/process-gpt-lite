// Classic 정의 옮기기(rec-1815 녹화 「클래식에서 라이트로 넘어올 때는 기존의 프로세스들을 마이그레이션 할 수 있는 기능」 · PLAN (c)): Process GPT 의
// 프로세스 정의(proc_def)를 골라 회사 프로세스 지도의 프로세스로 옮긴다 — 지도(온톨로지)가 실행의 기준이므로. 모델을 부르지 않는다.
//   목록   GET /ontology/classic?q=&offset= — 회사의 정의(지운 것 · dmn · 스냅샷 onto_… 은 빼고), 이름 · id 로 찾기는 서버에서, 한 쪽에
//          LIST_PAGE 개씩. 옮겼는지(linked) · 옮긴 뒤 정의가 바뀌었는지(stale)
//   미리   POST /ontology/classic/plan — 정의마다 동작(new_process 하나: 말로 고치기와 같은 검사 · 같은 그림), 옮기지 못하는 것(lossy),
//          합쳐지는 일(merges: 정의 안의 같은 이름 · 회사 지도에 이미 있는 일), 레인 초안(에이전트 역할), 일 정의 초안(있는 정의는 덮지 않음)
//   적용   POST /ontology/classic/apply {ids, again?} — 관리자. 작업 테이블(pro_onto_jobs kind classic, /ontology/jobs/:id) 한 행으로 뒤에서
//          돈다. 회사마다 동시에 하나(sql/071 색인 — 돌고 있으면 그 작업의 줄에 더한다: 줄은 모두 합쳐 QUEUE_MAX 개까지, 넘으면 400). 줄의
//          항목마다 부탁한 사람이 남아, 다른 관리자의 작업에 선 정의도 부탁한 사람으로 옮기고 기록된다. 한 번에 RUN_MAX 개씩 줄에서 꺼내
//          작업 행에 「손에 든 것」(batch)으로 두고, 하나 끝날 때마다 batch 에서 빼고 결과(최근 RESULTS_MAX 개)를 더한다. 정의마다
//          editmap.js applyEdit(source classic) — 키는 회사 · 정의로 정해져(classicKey) 다시 돌려도 프로세스 · 기록이 하나, pro_def_links 가
//          있으면 건너뛴다. 옮긴 뒤 정의가 바뀐 것(stale)은 again 에 있을 때만 다시 옮긴다(같은 키의 프로세스를 지금 정의로 — reimported.
//          「새 프로세스」 기록은 앞 것을 그대로 두고 하나 더: 그 전 시각의 건 · 보기는 앞 흐름 — editmap.js · refine.js currentRows), 아니면
//          「정의가 바뀜」 표시만(지도는 그대로). 적용마다 요청 id(req)가 줄의 항목 · 결과에 실려, 화면은 제 요청의 결과만 본다.
//   여러 대(설계 원칙 D-1129-07): 작업은 받은 BFF 안에서 돌지만 상태는 모두 작업 행에 있다 — 줄 · 손에 든 것 · 결과 · 맥박(beat, DB 시각, 30초마다)
//          · 임자(owner, 그 실행의 표). 맥박이 LEASE_SEC 넘게 멎은 작업은 어느 BFF 든 조건부 UPDATE … RETURNING 으로 넘겨받아(임대) 손에 든
//          것부터 다시 돈다(옮기기는 같은 키라 다시 해도 하나) — 화면이 보는 작업 GET · 다음 적용 · 목록 GET 에서. 같은 정의에서 STUCK_MAX 번
//          멈추면 그 정의는 실패로 두고 나머지를 이어 간다. 맥박은 뛰는데 정의 하나를 HOLD_SEC 넘게 든 작업(그 옮기기가 멈춤)도 넘겨받아
//          그 정의를 곧바로 실패(stuck)로 둔다. 임자가 바뀐 작업은 옛 실행이 맥박(행을 못 찾음) · 다음 정의를 들 때(holdItem) · 다음 쓰기에서
//          알아채고 멈춘다.
// 원래 정의(proc_def · form_def)는 읽기만 한다. 옮긴 프로세스는 제안 단계(채택은 따로).
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q, pool } from '../supa.js'
import { emit } from '../bus.js'
import { L, withLang, langOf } from '../lang.js'
import { cypher, readGraph } from './store.js'
import { normFix } from './refine.js'
import { opsFromContract, whenOfText, checkOps, previewOf, applyEdit, editRules } from './editmap.js'
import { taskDefinition, toDefinition } from './taskdef.js'

const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })
const sha = (s, n = 12) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, n)
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const uniq = (xs) => [...new Set(xs)]
const fin = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0 }
const eul = (w) => (fin(w) ? '을' : '를')
const eun = (w) => (fin(w) ? '은' : '는')
const gwa = (w) => (fin(w) ? '과' : '와')
const J = (s) => { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : {} } catch { return {} } }

export const RUN_MAX = 50       // definitions taken from the job's queue at a time (and planned in one request)
export const QUEUE_MAX = 1000   // definitions waiting in a company's job, all requests together (and in one request)
export const RESULTS_MAX = 500  // results a job keeps (the newest — a job that keeps taking requests would grow without end)
export const STEP_MAX = 200     // a definition's steps (말로 고치기 draws 16 at a time — a definition is moved as it is)
export const LEASE_SEC = 120    // a running job whose heartbeat is older than this: its server went away — any server takes it over
export const BEAT_MS = 30_000   // the running server's heartbeat
export const STUCK_MAX = 3      // taken over this many times on the same definition: that one is set aside as failed
export const HOLD_SEC = 600     // one definition held this long while its server still beats: its move hangs (a graph call that never answers) —
                                // any server takes the job over and sets that definition aside as failed (stuck)
export const LIST_PAGE = 100    // definitions in one page of the list
export const OFFSET_MAX = 100_000 // the list's furthest offset (a page past every company's definitions)
// (SQL over the job row) its heartbeat stopped · it has held its definition in hand for so long while it kept beating
const BEAT_OLD = (p) => `coalesce((detail->>'beat')::timestamptz, started_at) < now() - make_interval(secs => ${p})`
const HELD_LONG = (p) => `coalesce((detail->>'heldAt')::timestamptz < coalesce((detail->>'beat')::timestamptz, started_at) - make_interval(secs => ${p}), false)`
// a definition's id as Process GPT keeps it (an English key, a uuid, or a Korean name with spaces) — no control characters
const ID = /^[^\u0000-\u001f\u007f]{1,200}$/u

// the map process a definition becomes: fixed by the company and the definition (doing it again is the same process)
export const classicKey = (tenant, defId) => `said:${sha(`${tenant}|classic|${defId}`)}`
export const idsOf = (ids) => uniq((Array.isArray(ids) ? ids : []).map((x) => String(x ?? '').trim()).filter((x) => ID.test(x)))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// who asked for a definition to be moved (kept on its queue item — the job may be another administrator's, or taken over by another server)
export const requesterOf = (me) => ({ id: String(me?.id ?? ''), email: String(me?.email || ''), ...(me?.name ? { name: String(me.name).slice(0, 80) } : {}) })
// a queue item {id, by, again?, req?} (an id alone — a job written before items carried their requester — is the job owner's). req: the
// request that queued it (startClassic) — its result carries it, so a screen reads only its own request's results
const REQ = /^[0-9a-f-]{8,64}$/i
export function itemOf(x, owner = { id: '', email: '' }) {
  if (typeof x === 'string') return ID.test(x) ? { id: x, by: owner } : null
  if (!x || typeof x !== 'object' || !ID.test(String(x.id ?? ''))) return null
  return { id: String(x.id), by: x.by?.id ? { id: String(x.by.id), email: String(x.by.email || ''), ...(x.by.name ? { name: String(x.by.name) } : {}) } : owner, ...(x.again ? { again: true } : {}),
    ...(REQ.test(String(x.req || '')) ? { req: String(x.req) } : {}) }
}
const ownerOf = (j) => ({ id: j?.user_id ? String(j.user_id) : '', email: String(j?.detail?.by || '') })
// a request's items: each id once, again only for the ids it names, each stamped with the request (req)
export function itemsOf(me, { ids = [], again = [] } = {}, req = null) {
  const re = new Set(idsOf(again))
  const by = requesterOf(me)
  return idsOf(ids).map((id) => ({ id, by, ...(re.has(id) ? { again: true } : {}), ...(req ? { req } : {}) }))
}
// of a job's results, each of these ids' latest — of one request when req is given (a definition queued twice answers with its last move;
// another request's result for the same id is not this one's)
export function resultsFor(results = [], ids = [], req = null) {
  const want = new Set(ids), out = new Map()
  for (const r of Array.isArray(results) ? results : []) if (r && want.has(r.id) && (!req || r.req === req)) out.set(r.id, r)
  return ids.filter((id) => out.has(id)).map((id) => out.get(id))
}

// ---------- a definition (pure) ----------
const activitiesOf = (def) => (Array.isArray(def?.activities) ? def.activities : []).filter((a) => a && typeof a === 'object')
const nameOf = (a) => clean(a?.name).slice(0, 60)
const modeOf = (a) => String(a?.agentMode || '').toLowerCase()
export const isAgentAct = (a) => (modeOf(a) && modeOf(a) !== 'none') || !!a?.orchestration
// a Classic agent's kind → the agents of a lane (deepagents · cliagents are never first — contracts.md)
export const agentsOfOrch = (orch) => (/deep/i.test(orch || '') ? ['onto', 'deepagents'] : /cli|claude/i.test(orch || '') ? ['onto', 'cliagents'] : ['onto'])
// a definition the map made for a case it runs (run.js contractOf: onto_…) — its cases are the map's (the process board leaves them out too)
export const isMapSnapshot = (id) => String(id || '').startsWith('onto_')
// the definitions a company can move: not deleted, not a decision table, not a snapshot the map made, with steps
export const isClassic = (row) => !!row && !row.isdeleted && String(row.type || '') !== 'dmn' && !isMapSnapshot(row.id) && activitiesOf(row.definition).length > 0

// what a definition says (steps · ways · gateways · events · roles), for 「옮긴 뒤 정의가 바뀜」 — not its layout or its saved time
export function defHash(def = {}) {
  const at = (xs, f) => (Array.isArray(xs) ? xs : []).filter((x) => x && typeof x === 'object').map(f)
  const cond = (c) => clean(typeof c === 'string' ? c : c ? JSON.stringify(c) : '')
  return sha(JSON.stringify({
    a: at(def.activities, (a) => [String(a.id ?? ''), nameOf(a), clean(a.role), String(a.type || ''), modeOf(a), String(a.orchestration || ''), clean(a.description), clean(a.instruction),
      (Array.isArray(a.checkpoints) ? a.checkpoints : []).map((c) => clean(typeof c === 'string' ? c : c?.name || c?.text)), String(a.tool || '')]),
    s: at(def.sequences, (s) => [String(s.source || s.sourceRef || ''), String(s.target || s.targetRef || ''), cond(s.condition)]),
    g: at(def.gateways, (g) => [String(g.id ?? ''), String(g.type || '')]),
    e: at(def.events, (e) => [String(e.id ?? ''), String(e.type || '')]),
    r: at(def.roles, (r) => clean(r.name)),
  }), 16)
}

// What does not come over (shown before 적용): the form's layout, conditions in words or expressions, sub-processes, events between, scripts,
// loops, data mappings, due times, who-holds-a-role rules, the drawing's coordinates, gateways inside gateways and kinds of them the map
// has no word for. [{kind, at, text}]
export function lossyOf(def = {}) {
  const out = []
  const add = (kind, at, text) => { if (!out.some((x) => x.kind === kind && x.at === at)) out.push({ kind, at, text }) }
  const acts = activitiesOf(def)
  const seqs = Array.isArray(def.sequences) ? def.sequences : []
  const gws = (Array.isArray(def.gateways) ? def.gateways : []).filter((g) => g && /gateway/i.test(String(g.type || '')))
  const gwIds = new Set(gws.map((g) => String(g.id)))
  // a node by the name a person reads (an activity's, a gateway's, an event's), else its id
  const actName = new Map([...(Array.isArray(def.events) ? def.events : []), ...gws, ...acts].filter((x) => x && typeof x === 'object').map((x) => [String(x.id), clean(x.name).slice(0, 60) || String(x.id)]))
  for (const a of acts) {
    const n = nameOf(a) || String(a.id)
    const type = String(a.type || '')
    if (!nameOf(a)) add('unnamed', String(a.id), L(`이름 없는 활동 「${a.id}」${eun(String(a.id))} 옮기지 않아요.`, `The unnamed activity "${a.id}" isn't moved.`))
    if (/^formHandler:/.test(String(a.tool || ''))) add('form', n, L(`「${n}」의 양식 칸 배치는 옮기지 않아요 — 양식은 일 정의에서 다시 골라요.`, `The form layout of "${n}" isn't moved — choose the form again in the task definition.`))
    if (/script/i.test(type)) add('script', n, L(`「${n}」${eun(n)} 스크립트 활동이에요 — 지도에서는 사람 단계로 옮겨요.`, `"${n}" is a script activity — on the map it becomes a person's step.`))
    if (/call|subprocess/i.test(type)) add('subprocess', n, L(`「${n}」${eun(n)} 다른 프로세스를 부르는 활동이에요 — 그 프로세스는 따로 옮겨요.`, `"${n}" calls another process — move that process on its own.`))
    const props = J(a.properties)
    if (props.loopCharacteristics || props.multiInstance || a.loopCharacteristics || a.multiInstance || /loop|multi/i.test(type)) add('loop', n, L(`「${n}」의 반복 · 다중 인스턴스는 옮기지 않아요.`, `The loop or multi-instance setting of "${n}" isn't moved.`))
    if ((Array.isArray(a.inputData) && a.inputData.length) || (Array.isArray(a.inputMapping) && a.inputMapping.length)) add('data', n, L(`「${n}」${fin(n) ? '이' : '가'} 받는 데이터 연결은 옮기지 않아요.`, `The data mapping into "${n}" isn't moved.`))
    if ((Number(a.duration) > 1) || a.dueDate || a.dueTime) add('due', n, L(`「${n}」의 기한(${a.dueDate || a.dueTime || `${a.duration}일`})은 옮기지 않아요.`, `The due time of "${n}" (${a.dueDate || a.dueTime || `${a.duration} days`}) isn't moved.`))
    if (Array.isArray(a.attachedEvents) && a.attachedEvents.length) add('event', n, L(`「${n}」에 붙은 이벤트(타이머 · 메시지)는 옮기지 않아요.`, `The events attached to "${n}" (timers, messages) aren't moved.`))
    if (isAgentAct(a) && a.orchestration && !/deep|cli|claude|pgpt-pro/i.test(String(a.orchestration))) add('agent_kind', n, L(`「${n}」의 에이전트(${a.orchestration})는 업무 에이전트가 맡아요.`, `The agent of "${n}" (${a.orchestration}) is taken by the business agent.`))
  }
  if (Array.isArray(def.data) && def.data.length) add('data', '*', L(`프로세스 변수 ${def.data.length}개는 옮기지 않아요 — 금액 갈림은 건의 금액으로 읽어요.`, `The ${def.data.length} process variables aren't moved — an amount branch reads the case's amount.`))
  for (const s of seqs) {
    const c = typeof s?.condition === 'string' ? clean(s.condition) : ''
    const from = String(s?.source || s?.sourceRef || ''), to = String(s?.target || s?.targetRef || '')
    const at = `${actName.get(from) || from} → ${actName.get(to) || to}`
    if (c && whenOfText(c).text) add('text_cond', at, L(`갈림 조건 「${c}」${eun(c)} 글로 남아요 — 건마다 그 글을 읽어 길을 골라요.`, `The branch condition "${c}" stays as words — each case reads them to choose its way.`))
    const fn = J(s?.properties).conditionFunction
    if (fn) add('expression', at, L(`조건식 「${clean(fn).slice(0, 80)}」${eun(clean(fn).slice(0, 80))} 옮기지 않아요.`, `The condition expression "${clean(fn).slice(0, 80)}" isn't moved.`))
    if (gwIds.has(from) && gwIds.has(to)) add('deep_gateway', at, L('갈림 안의 갈림은 한 번의 갈림으로 펴서 옮겨요.', 'A branch inside a branch is flattened into one branch.'))
  }
  for (const g of gws) {
    const kind = String(g.type || '')
    const n = clean(g.name) || String(g.id)
    if (!/exclusive|parallel/i.test(kind)) add('gateway_kind', n, L(`「${n}」(${kind})${eun(kind)} 하나만 고르는 갈림으로 옮겨요.`, `"${n}" (${kind}) becomes a branch that takes one way.`))
    if (/parallel/i.test(kind) && seqs.filter((s) => String(s?.source || s?.sourceRef) === String(g.id)).length > 2) add('parallel_many', n, L(`「${n}」의 셋 이상 나란히 가는 길은 두 개만 나란히 옮겨요.`, `Of the three or more parallel ways out of "${n}", two are moved side by side.`))
  }
  const events = (Array.isArray(def.events) ? def.events : []).filter((e) => e && typeof e === 'object')
  for (const e of events) if (!/^(start|end)/i.test(String(e.type || '')) || e.eventType) add('event', clean(e.name) || String(e.id), L(`이벤트 「${clean(e.name) || e.id}」(${e.type || e.eventType})${eun(String(e.type || e.eventType || ''))} 옮기지 않아요.`, `The event "${clean(e.name) || e.id}" (${e.type || e.eventType}) isn't moved.`))
  if (events.filter((e) => /^start/i.test(String(e.type || ''))).length > 1) add('event', '*', L('시작 이벤트가 여럿이에요 — 첫 시작에서만 시작해요.', 'There are several start events — a case starts only at the first.'))
  if (Array.isArray(def.subProcesses) && def.subProcesses.length) add('subprocess', '*', L(`서브프로세스 ${def.subProcesses.length}개는 옮기지 않아요.`, `The ${def.subProcesses.length} subprocesses aren't moved.`))
  for (const r of Array.isArray(def.roles) ? def.roles : []) {
    const n = clean(r?.name)
    const ep = [].concat(r?.endpoint || []).filter(Boolean)
    if (n && (clean(r.resolutionRule) || ep.length)) add('role_rule', n, L(`「${n}」${eul(n)} 누가 맡는지(${clean(r.resolutionRule) || '정의에 적은 사람'})는 옮기지 않아요 — 설정의 팀 · 역할 담당자가 맡아요.`, `Who holds "${n}" (${clean(r.resolutionRule) || 'the people the definition names'}) isn't moved — the team and role assignees in Settings hold it.`))
  }
  add('layout', '*', L('그림의 자리(좌표)는 옮기지 않아요 — 지도가 다시 그려요.', "The drawing's positions aren't moved — the map draws it again."))
  return out
}

// A definition → {ops: [new_process], merges, lanes, drafts, activityMap, lossy}. The steps and ways as a chat draft's contract reads them
// (editmap.js opsFromContract: through gateways, an amount when a condition reads as one, side by side for a parallel gateway); what
// Classic says of who does a step is kept — an agent's step keeps its role (its lane), a draft mode is AI 초안 먼저.
export function classicOps(row) {
  const def = row?.definition || {}
  const acts = activitiesOf(def)
  const name = clean(row?.name || def.processDefinitionName || row?.id).slice(0, 40)
  const [np] = opsFromContract({ processDefinition: { ...def, elements: undefined, processDefinitionName: name, description: clean(row?.description || def.description) } })
  const byName = new Map()
  for (const a of acts) { const n = nameOf(a); if (n) { if (!byName.has(n)) byName.set(n, []); byName.get(n).push(a) } }
  np.args.steps = np.args.steps.map((s) => {
    const a = byName.get(s.name)?.[0]
    if (!a) return s
    const role = clean(a.role).slice(0, 40)
    return { ...s, role: role || s.role, runner: modeOf(a) === 'draft' ? 'draft' : s.runner }
  })
  const fix = normFix(np)
  const ops = fix ? [fix] : []
  const steps = fix?.args.steps || []
  // the same name twice in one definition: one step on the map (its ways together)
  const merges = [...byName].filter(([, list]) => list.length > 1).map(([n, list]) => ({ kind: 'same_name', name: n, from: list.map((a) => String(a.id)),
    text: L(`같은 이름의 활동 ${list.length}개(「${n}」)가 한 일로 합쳐져요.`, `${list.length} activities named "${n}" become one task.`) }))
  // a role whose every activity is an agent's: its lane's draft (사람 / AI 초안 먼저 / AI 끝까지 — lanes.js)
  const byRole = new Map()
  for (const a of acts) { const r = clean(a.role).slice(0, 40); if (r) { if (!byRole.has(r)) byRole.set(r, []); byRole.get(r).push(a) } }
  const lanes = []
  for (const [role, list] of byRole) {
    if (!list.every(isAgentAct)) continue
    lanes.push({ role, mode: list.every((a) => modeOf(a) === 'draft') ? 'draft' : 'complete', agents: agentsOfOrch(list.find((a) => a.orchestration)?.orchestration) })
  }
  // the task definitions' drafts: what Classic wrote of the work (description · instruction · checkpoints · skills · who does it)
  const drafts = []
  for (const s of steps) {
    const list = byName.get(s.name) || []
    const a = list[0]
    if (!a) continue
    const description = clean(a.description).slice(0, 300)
    const instruction = String(a.instruction || '').trim().slice(0, 4000)
    const checkpoints = uniq(list.flatMap((x) => (Array.isArray(x.checkpoints) ? x.checkpoints : []).map((c) => clean(typeof c === 'string' ? c : c?.name || c?.text)).filter(Boolean))).slice(0, 20)
    const skills = uniq(list.flatMap((x) => (Array.isArray(x.skills) ? x.skills : []).map((k) => clean(typeof k === 'string' ? k : k?.name)).filter(Boolean))).slice(0, 12)
    if (!description && !instruction && !checkpoints.length && !skills.length && (s.runner || 'person') === 'person') continue
    const front = { name: s.name, kind: 'task', ...(s.role ? { role: s.role } : {}), ...(description ? { description } : {}), ...(s.runner && s.runner !== 'person' ? { runner: s.runner } : {}),
      ...(skills.length ? { skills } : {}), ...(checkpoints.length ? { checkpoints } : {}), classic: String(row?.id ?? ''), classic_activity: String(a.id ?? '') }
    drafts.push({ task: s.name, md: toDefinition(front, instruction || `## 하는 일\n1. ${s.name}${description ? ` — ${description}` : ''}`) })
  }
  const activityMap = Object.fromEntries(acts.filter((a) => nameOf(a) && steps.some((s) => s.name === nameOf(a))).map((a) => [String(a.id), nameOf(a)]))
  return { ops, merges, lanes, drafts, activityMap, lossy: lossyOf(def) }
}

// the company's own steps a moved step becomes (the same name on the map — its definition and records are shared)
export function companyMerges(steps = [], matched = [], company = new Set()) {
  const said = new Map(matched.map((m) => [m.task, m.said]))
  return steps.filter((s) => company.has(s.name)).map((s) => ({ kind: 'company', name: said.get(s.name) || s.name, task: s.name,
    text: L(`회사 지도에 이미 있는 일 「${s.name}」${gwa(s.name)} 같은 일이 돼요 — 일 정의와 기록을 함께 써요.`, `It becomes the same task as "${s.name}", already on the company map — they share its definition and records.`) }))
}

// ---------- reading ----------
export async function defRow(id) {
  if (!ID.test(String(id || ''))) return null
  const [r] = await q(`select id, name, description, type, definition, isdeleted, saved_at from proc_def where tenant_id=$1 and id=$2 and not coalesce(isdeleted,false)`, [T(), String(id)])
  return isClassic(r) ? r : null
}
async function linksOf(ids = null) {
  const rows = await q(`select proc_def_id, proc_key, def_hash, state, at from pro_def_links where tenant_id=$1 and ($2::text[] is null or proc_def_id = any($2))`, [T(), ids]).catch(() => [])
  return new Map(rows.map((r) => [r.proc_def_id, r]))
}
const linkView = (link, hash) => (link && link.state !== 'removed'
  ? { linked: true, stale: link.state === 'stale' || link.def_hash !== hash, proc: link.proc_key, linkedAt: link.at }
  : { linked: false, stale: false, proc: null })

// GET /ontology/classic?q=&offset=&limit= — found by name or id on the server (not only in the page the screen has), newest first, a page
// at a time; a stale job of the company is taken over on the way (resumeStale)
const likeOf = (s) => `%${String(s).replace(/[\\%_]/g, (c) => `\\${c}`)}%`
export async function listClassic({ q: find = '', offset = 0, limit = LIST_PAGE } = {}) {
  const f = clean(find).slice(0, 80)
  const n = Math.min(Math.max(1, Math.floor(Number(limit) || LIST_PAGE)), 200)
  const off = Math.min(OFFSET_MAX, Math.max(0, Math.floor(Number(offset) || 0)))
  await resumeStale().catch((e) => console.warn('[ontology] classic resume', e.message))
  const rows = await q(`select id, name, description, type, definition, saved_at from proc_def
                        where tenant_id=$1 and not coalesce(isdeleted,false) and coalesce(type,'') <> 'dmn' and id not like 'onto\\_%'
                          and (case when jsonb_typeof(definition->'activities') = 'array' then jsonb_array_length(definition->'activities') else 0 end) > 0
                          and ($2 = '' or id ilike $3 or coalesce(name, '') ilike $3)
                        order by saved_at desc nulls last, id limit $4 offset $5`, [T(), f, likeOf(f), n + 1, off])
  const more = rows.length > n
  const page = rows.slice(0, n).filter(isClassic)
  const links = await linksOf(page.map((r) => r.id))
  return {
    defs: page.map((r) => ({ id: r.id, name: r.name || r.id, description: clean(r.description || r.definition?.description).slice(0, 200), steps: activitiesOf(r.definition).length,
      savedAt: r.saved_at || null, ...linkView(links.get(r.id), defHash(r.definition)) })),
    max: RUN_MAX, q: f, offset: off, more, next: more ? off + n : null,
  }
}

// POST /ontology/classic/plan {ids} — nothing is written
export async function planClassic(me, { ids = [] } = {}) {
  const list = idsOf(ids)
  if (!list.length) throw err(400, L('옮길 정의를 골라 주세요.', 'Choose the definitions to move.'))
  if (list.length > RUN_MAX) throw err(400, L(`미리 보기는 한 번에 ${RUN_MAX}개까지예요.`, `Up to ${RUN_MAX} definitions in one preview.`))
  const g = await readGraph({})
  const company = new Set(g.tasks.filter((t) => t.kind !== 'habit').map((t) => t.key))
  const withDef = new Set(g.tasks.filter((t) => t.definition_md).map((t) => t.key))
  const R = { ...(await editRules()), maxSteps: STEP_MAX }
  const links = await linksOf(list)
  const plans = []
  for (const id of list) {
    const row = await defRow(id)
    if (!row) { plans.push({ id, missing: true, ops: [], lossy: [], merges: [], why: L('정의를 찾지 못했어요(지웠거나 옮길 수 없는 정의).', "The definition couldn't be found (deleted, or not one that can be moved).") }); continue }
    const c = classicOps(row)
    const checked = await checkOps({ kind: 'new', raw: c.ops, company, R })
    const np = checked.ok.find((x) => x.op === 'new_process')
    const steps = np?.args.steps || []
    const final = new Map((checked.matched || []).map((m) => [m.said, m.task]))
    plans.push({
      id, name: row.name || id, key: classicKey(T(), id), ...linkView(links.get(id), defHash(row.definition)),
      ops: checked.ok.map(({ op, args, label }) => ({ op, args, label })), refused: checked.refused, matched: checked.matched,
      lossy: c.lossy, merges: [...c.merges, ...companyMerges(steps, checked.matched, company)], lanes: c.lanes,
      drafts: c.drafts.map((d) => ({ task: final.get(d.task) || d.task, kept: withDef.has(final.get(d.task) || d.task) })),
      steps: steps.length, after: previewOf({ kind: 'new', ok: checked.ok, g }).after,
    })
  }
  const { isAdmin } = await import('./service.js')
  return { plans, canApply: await isAdmin(me).catch(() => false) }
}

// ---------- 적용 (a job) ----------
// POST /ontology/classic/apply {ids, again?} → {job, req, queued?, resumed?}: a running job of the company takes these into its queue (one job
// per company at a time) — within the cap, in the same UPDATE (two requests at once cannot both pass it); a full queue is 400, nothing dropped.
// again: the ids among them to move again although they were moved before (their definition changed since — the screen's 「정의가 바뀜」).
// req: this request's id, on each of its queue items and results (a screen reads only its own request's results — resultsFor)
export const START_TRIES = 5
export async function startClassic(me, { ids = [], again = [] } = {}) {
  const { isAdmin } = await import('./service.js')
  if (!(await isAdmin(me))) throw err(403, L('옮기기는 관리자만 할 수 있어요.', 'Only an administrator can move definitions.'))
  if (idsOf(ids).length > QUEUE_MAX) throw err(400, L(`한 번에 ${QUEUE_MAX}개까지 줄에 세워요 — 나눠서 옮겨 주세요.`, `Up to ${QUEUE_MAX} definitions can wait at once — move them in parts.`))
  const req = crypto.randomUUID()
  const items = itemsOf(me, { ids, again }, req)
  if (!items.length) throw err(400, L('옮길 정의를 골라 주세요.', 'Choose the definitions to move.'))
  const tenant = T()
  for (let i = 0; i < START_TRIES; i++) {
    const [run] = await q(`update pro_onto_jobs set detail = jsonb_set(detail, '{queue}', coalesce(detail->'queue', '[]'::jsonb) || $2::jsonb), total = total + $3
                           where tenant_id=$1 and kind='classic' and status='running'
                             and jsonb_array_length(coalesce(detail->'queue', '[]'::jsonb)) + jsonb_array_length(coalesce(detail->'batch', '[]'::jsonb)) + $3 <= $4
                           returning id, (${BEAT_OLD('$5')} or ${HELD_LONG('$6')}) as stale`,
    [tenant, JSON.stringify(items), items.length, QUEUE_MAX, LEASE_SEC, HOLD_SEC])
    if (run) {
      const resumed = run.stale ? await resumeStale(run.id).catch((e) => { console.warn('[ontology] classic resume', e.message); return false }) : false
      return { job: run.id, req, queued: true, ...(resumed ? { resumed: true } : {}) }
    }
    const [full] = await q(`select jsonb_array_length(coalesce(detail->'queue', '[]'::jsonb)) + jsonb_array_length(coalesce(detail->'batch', '[]'::jsonb)) as n
                            from pro_onto_jobs where tenant_id=$1 and kind='classic' and status='running'`, [tenant])
    // (full only when these do not fit — a job another request started after the UPDATE above, with room, is joined on the next round)
    if (full && Number(full.n) + items.length > QUEUE_MAX) {
      throw err(400, L(`옮기는 작업의 줄이 가득 찼어요 — 지금 ${full.n}개가 기다리고 있고 줄은 ${QUEUE_MAX}개까지예요. 줄이 줄어든 뒤 다시 옮겨 주세요.`,
        `The moving job's queue is full — ${full.n} definitions are waiting and it holds ${QUEUE_MAX}. Move these once it has gone down.`))
    }
    if (full) continue
    const token = crypto.randomUUID()
    const [job] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, total, detail) values ($1, $2, 'classic', $3, $4::jsonb || jsonb_build_object('beat', now()))
                           on conflict (tenant_id) where kind = 'classic' and status = 'running' do nothing returning id`,
    [tenant, UUID.test(String(me.id)) ? me.id : null, items.length, JSON.stringify({ queue: items, batch: [], results: [], owner: token, stuck: 0, by: me.email || String(me.id) })])
    if (job) { launch(tenant, job.id, token); return { job: job.id, req } }
  }
  throw err(409, L('옮기는 작업을 시작하지 못했어요 — 잠시 뒤 다시 해 주세요.', "Couldn't start moving — please try again in a moment."))
}

// the company's running job (or the one named) whose heartbeat stopped, or that has held one definition for HOLD_SEC while it kept beating
// (that move hangs): taken over here — claimed with one conditional UPDATE (the lease: two servers asking at once, one gets it) and run from
// the batch it held. → true when this server took it
export async function resumeStale(jobId = null) {
  const tenant = T()
  if (jobId && !UUID.test(String(jobId))) return false
  const [j] = await q(`select id from pro_onto_jobs where tenant_id=$1 and kind='classic' and status='running' and ($2::uuid is null or id=$2::uuid)
                         and (${BEAT_OLD('$3')} or ${HELD_LONG('$4')}) limit 1`, [tenant, jobId, LEASE_SEC, HOLD_SEC])
  if (!j) return false
  const token = await claim(j.id)
  if (!token) return false
  launch(tenant, j.id, token)
  return true
}
const STUCK_WHY = {
  beat: () => L('옮기는 동안 서버가 여러 번 멈췄어요 — 이 정의는 건너뛰었어요. 다시 옮겨 보세요.', 'The server stopped several times while moving it — this definition was skipped. Try moving it again.'),
  held: () => L(`이 정의를 옮기는 데 ${Math.round(HOLD_SEC / 60)}분 넘게 걸려 멈춘 것으로 봤어요 — 이 정의는 건너뛰었어요. 다시 옮겨 보세요.`,
    `Moving this definition took more than ${Math.round(HOLD_SEC / 60)} minutes, so it was taken as stuck and skipped. Try moving it again.`),
}
// takeover: why — 'beat' (the heartbeat stopped) · 'held' (one definition held too long while it beat: that definition is set aside at once)
async function claim(jobId) {
  const token = crypto.randomUUID()
  const [j] = await q(`update pro_onto_jobs set detail = (detail - 'heldAt') || jsonb_build_object('beat', now(), 'owner', $2::text, 'stuck', coalesce((detail->>'stuck')::int, 0) + 1,
                         'takeover', case when ${HELD_LONG('$4')} then 'held' else 'beat' end)
                       where id=$1 and status='running' and (${BEAT_OLD('$3')} or ${HELD_LONG('$4')})
                       returning user_id, detail`, [jobId, token, LEASE_SEC, HOLD_SEC])
  if (!j) return null
  const batch = Array.isArray(j.detail?.batch) ? j.detail.batch : []
  const held = j.detail?.takeover === 'held'
  if ((held || Number(j.detail?.stuck) >= STUCK_MAX) && batch.length) {
    // the definition in hand hung its move, or stopped its server again and again: set aside as failed (stuck), the rest go on
    const item = itemOf(batch[0], ownerOf(j))
    const r = { id: item?.id || String(batch[0]?.id || batch[0]), state: 'failed', stuck: true, by: item?.by?.email || item?.by?.id || '', why: STUCK_WHY[held ? 'held' : 'beat'](),
      ...(item?.again ? { again: true } : {}), ...(item?.req ? { req: item.req } : {}) }
    await finishItem(jobId, token, r.id, r)
  }
  return token
}
function launch(tenant, jobId, token) {
  withTenant(tenant, () => runClassic(jobId, token))
    .then(async (people) => { for (const id of people || []) emit(id, 'ontology', { job: jobId, kind: 'classic', tenant }) })
    .catch(async (e) => {
      console.warn('[ontology] classic', e.message)
      await q(`update pro_onto_jobs set status='failed', error=$2, finished_at=now() where id=$1 and status='running' and detail->>'owner'=$3`, [jobId, String(e.message).slice(0, 500), token]).catch(() => {})
    })
}
const withTenant = async (tenant, fn) => (await import('../tenant.js')).withTenant(tenant, fn)

// the batch in hand (left half done by a server that went away: again — a move is idempotent), else the next RUN_MAX of the queue moved
// into it; an empty queue ends the job. The row is locked meanwhile; a job whose owner is not this run any more gives nothing (it was taken
// over — this run stops). A batch of items none of which could be read is dropped and the next one taken — after the connection is back
const AGAIN = Symbol('again')
async function takeBatch(jobId, token) {
  for (;;) {
    const got = await takeOnce(jobId, token)
    if (got !== AGAIN) return got
  }
}
async function takeOnce(jobId, token) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [j] } = await c.query(`select user_id, detail from pro_onto_jobs where id=$1 and status='running' and detail->>'owner'=$2 for update`, [jobId, token])
    if (!j) { await c.query('rollback'); return null }
    const owner = ownerOf(j)
    const held = (Array.isArray(j.detail?.batch) ? j.detail.batch : []).map((x) => itemOf(x, owner)).filter(Boolean)
    if (held.length) {
      await c.query(`update pro_onto_jobs set detail = detail || jsonb_build_object('batch', $2::jsonb, 'beat', now()) where id=$1`, [jobId, JSON.stringify(held)])
      await c.query('commit')
      return held
    }
    const queue = Array.isArray(j.detail?.queue) ? j.detail.queue : []
    if (!queue.length) {
      await c.query(`update pro_onto_jobs set status='done', finished_at=now(), detail = (detail - 'heldAt') || jsonb_build_object('batch', '[]'::jsonb, 'beat', now()) where id=$1`, [jobId])
      await c.query('commit')
      return null
    }
    const next = queue.slice(0, RUN_MAX).map((x) => itemOf(x, owner)).filter(Boolean)
    await c.query(`update pro_onto_jobs set detail = detail || jsonb_build_object('queue', $2::jsonb, 'batch', $3::jsonb, 'beat', now()) where id=$1`,
      [jobId, JSON.stringify(queue.slice(RUN_MAX)), JSON.stringify(next)])
    await c.query('commit')
    // (an item that could not be read — none, unless the row was written by hand — is dropped with the batch it came in)
    return next.length ? next : AGAIN
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally { c.release() }
}

// the definition about to be moved, taken in hand by this run: only while this run still owns the job and it is the first in hand (false:
// taken over — stop before moving it). The time it was taken (heldAt) lets any server take over a move that hangs (HOLD_SEC)
async function holdItem(jobId, token, id) {
  const [row] = await q(`update pro_onto_jobs set detail = detail || jsonb_build_object('heldAt', now(), 'beat', now())
                         where id=$1 and status='running' and detail->>'owner'=$2 and (detail->'batch'->0->>'id' = $3 or detail->'batch'->>0 = $3) returning id`,
  [jobId, token, String(id)])
  return !!row
}

// one definition done: out of the batch in hand, its result in (the newest RESULTS_MAX kept), the heartbeat — only while this run still owns
// the job and the definition is the first in hand (false: taken over; stop)
async function finishItem(jobId, token, id, r) {
  const [row] = await q(`update pro_onto_jobs set done = done + 1, found = found + $4,
                           detail = jsonb_set(jsonb_set(jsonb_set(jsonb_set(detail - 'heldAt',
                             '{batch}', coalesce(detail->'batch', '[]'::jsonb) - 0),
                             '{results}', (select coalesce(jsonb_agg(e order by o), '[]'::jsonb) from (select e, o from jsonb_array_elements(coalesce(detail->'results', '[]'::jsonb) || $5::jsonb)
                                           with ordinality t(e, o) order by o desc limit $6) s)),
                             '{beat}', to_jsonb(now())), '{stuck}', '0'::jsonb)
                         where id=$1 and status='running' and detail->>'owner'=$2 and (detail->'batch'->0->>'id' = $3 or detail->'batch'->>0 = $3) returning id`,
  [jobId, token, String(id), ['made', 'reimported'].includes(r.state) ? 1 : 0, JSON.stringify([r]), RESULTS_MAX])
  return !!row
}

const nm = (r) => r.name || r.id
const LINE = {
  made: (r) => L(`「${r.name}」${eul(r.name)} 지도로 옮겼어요(일 ${r.steps}개).`, `Moved "${r.name}" to the map (${r.steps} tasks).`),
  reimported: (r) => L(`「${r.name}」${eul(r.name)} 지금 정의대로 다시 옮겼어요(일 ${r.steps}개).`, `Moved "${r.name}" again, as the definition is now (${r.steps} tasks).`),
  linked: (r) => L(`「${r.name}」${eul(r.name)} 이미 옮겼어요.`, `"${r.name}" is on the map already.`),
  stale: (r) => L(`「${r.name}」${eun(r.name)} 옮긴 뒤 정의가 바뀌었어요 — 지도는 그대로예요. 지금 정의대로 옮기려면 목록에서 다시 고르세요.`,
    `"${r.name}" changed after it was moved — the map is as it was. To move it as it is now, choose it again in the list.`),
  missing: (r) => L(`「${r.id}」 정의를 찾지 못했어요.`, `The definition "${r.id}" couldn't be found.`),
  failed: (r) => L(`「${nm(r)}」${eul(nm(r))} 옮기지 못했어요 — ${r.why}`, `Couldn't move "${nm(r)}" — ${r.why}`),
}
export const lineOf = (r) => (LINE[r?.state] || LINE.failed)(r)
// the job's run on this server: batch by batch, each definition moved as the person who asked for it (their language too), the heartbeat
// every BEAT_MS while it runs. A heartbeat that finds the job no longer this run's (taken over) stops the beat, and the run stops before its
// next definition; before each definition it takes it in hand as the owner (holdItem), else it stops. → the people it moved definitions for
// (told when it ends)
// (beatMs · move: tests — a short heartbeat, a move that waits)
export async function runClassic(jobId, token, { beatMs = BEAT_MS, move = moveOne } = {}) {
  const { sayer } = await import('./feed.js')
  const say = sayer(jobId, 120)
  const people = new Set()
  const beat = beater(jobId, token, beatMs)
  try {
    for (;;) {
      if (beat.lost) return [...people]
      const batch = await takeBatch(jobId, token)
      if (!batch) return [...people]
      for (const item of batch) {
        if (beat.lost || !(await holdItem(jobId, token, item.id))) return [...people] // (taken over — the new owner goes on from its batch)
        const me = item.by
        const lang = await langOf(UUID.test(me.id) ? me.id : null).catch(() => 'ko')
        const r = await withLang(lang, async () => {
          try { return await move(me, item.id, { again: !!item.again }) } catch (e) {
            if (!e.status) console.warn('[ontology] classic', item.id, e.message)
            return { id: item.id, state: 'failed', why: e.status ? e.message : L('처리하지 못했어요.', "Couldn't process it.") }
          }
        })
        const out = { ...r, by: me.email || me.id, ...(item.again ? { again: true } : {}), ...(item.req ? { req: item.req } : {}) }
        if (!(await finishItem(jobId, token, item.id, out))) return [...people] // (taken over by another server — it goes on from here)
        if (UUID.test(me.id)) people.add(me.id)
        await withLang(lang, () => say(lineOf(out), out.state))
      }
    }
  } finally { beat.stop() }
}

// the run's heartbeat: every ms the job's beat, only while this run owns it. An UPDATE that finds no row (another server took the job over,
// or it ended) means the lease is lost: lost turns true and the beat stops. → {lost, stop()}
export function beater(jobId, token, ms = BEAT_MS) {
  const b = { lost: false, stop: () => clearInterval(timer) }
  const timer = setInterval(() => {
    q(`update pro_onto_jobs set detail = jsonb_set(detail, '{beat}', to_jsonb(now())) where id=$1 and status='running' and detail->>'owner'=$2 returning id`, [jobId, token])
      .then((rows) => { if (!rows.length && !b.lost) { b.lost = true; clearInterval(timer) } }).catch(() => {})
  }, ms)
  timer.unref?.()
  return b
}
export { holdItem }

// one definition onto the map (or nothing, when it is there already). again: moved before, its definition changed since, and the person
// chose it again — the same process (the same key, the same 새 프로세스 row) takes the definition as it is now
export async function moveOne(me, id, { again = false } = {}) {
  const row = await defRow(id)
  if (!row) return { id, state: 'missing' }
  const name = clean(row.name) || id
  const hash = defHash(row.definition)
  const [link] = await q(`select proc_key, def_hash, state from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [T(), id])
  const live = !!link && link.state !== 'removed'
  if (live && link.def_hash === hash) {
    if (link.state !== 'linked') await q(`update pro_def_links set state='linked' where tenant_id=$1 and proc_def_id=$2`, [T(), id])
    return { id, name, state: 'linked', proc: link.proc_key }
  }
  if (live && !again) {
    if (link.state !== 'stale') await q(`update pro_def_links set state='stale' where tenant_id=$1 and proc_def_id=$2`, [T(), id])
    return { id, name, state: 'stale', proc: link.proc_key }
  }
  const c = classicOps(row)
  if (!c.ops.length) return { id, name, state: 'failed', why: L('옮길 단계가 없어요.', 'It has no steps to move.') }
  const key = classicKey(T(), id)
  const re = live
  const a = await applyEdit(me, { words: re ? `Classic 정의 「${name}」에서 다시 옮김` : `Classic 정의 「${name}」에서 옮김`, ops: c.ops, source: 'classic', key, maxSteps: STEP_MAX,
    reason: re ? `Classic 정의에서 다시 옮김(정의가 바뀜) — ${name}` : `Classic 정의에서 옮김 — ${name}`, replace: re })
  const renamed = new Map((a.matched || []).map((m) => [m.said, m.task]))
  const final = (n) => renamed.get(n) || n
  const drafts = await writeDrafts(me, c.drafts.map((d) => ({ ...d, task: final(d.task) })))
  const lanes = await writeLanes(me, a.proc.key, c.lanes, { keep: re })
  const activityMap = Object.fromEntries(Object.entries(c.activityMap).map(([k, v]) => [k, final(v)]))
  await q(`insert into pro_def_links (tenant_id, proc_def_id, proc_key, def_hash, activity_map, lossy, state, by_user) values ($1,$2,$3,$4,$5,$6,'linked',$7)
           on conflict (tenant_id, proc_def_id) do update set proc_key=excluded.proc_key, def_hash=excluded.def_hash, activity_map=excluded.activity_map, lossy=excluded.lossy,
             state='linked', by_user=excluded.by_user, at=now()`,
  [T(), id, a.proc.key, hash, JSON.stringify(activityMap), JSON.stringify(c.lossy), me.email || String(me.id)])
  // (retired: the steps the definition no longer has that went off the map with it — editmap.js retiredOf)
  return { id, name, state: re ? 'reimported' : 'made', proc: a.proc.key, steps: (a.steps || []).length, drafts, lanes, lossy: c.lossy.length, ...(re ? { retired: a.retired || [] } : {}) }
}

// the task definitions' drafts, only where a step has none yet (a company step with its own definition keeps it)
async function writeDrafts(me, drafts) {
  if (!drafts.length) return 0
  const keys = uniq(drafts.map((d) => d.task))
  const has = new Map((await cypher('UNWIND $keys AS k MATCH (t:Task {key:k}) RETURN t.key AS key, t.definition_md AS md', { keys })).map((r) => [r.key, !!r.md]))
  let n = 0
  for (const d of drafts) {
    if (!has.has(d.task) || has.get(d.task)) continue
    const p = await taskDefinition(d.task, { definition_md: d.md })
    await cypher(`MATCH (t:Task {key:$key}) SET t.definition_md=$md, t.skills=$skills, t.checkpoints=$cp, t.outputs=$outs, t.autonomy=$aut`,
      { key: d.task, md: d.md, skills: p.skills, cp: JSON.stringify(p.checkpoints), outs: JSON.stringify(p.outputs), aut: p.autonomy },
      { actor: me.email || String(me.id), reason: 'Classic 정의에서 옮긴 일 정의 초안' })
    has.set(d.task, true)
    n++
  }
  return n
}

// the agent roles' lane drafts through track A's lanes.js (setLane — the same as PUT /ontology/processes/:proc/lanes); a server without it
// keeps them in the preview only. keep (다시 옮기기): a role whose lane this process has set already keeps it (a person may have changed it)
async function writeLanes(me, procKey, lanes, { keep = false } = {}) {
  if (!lanes.length) return { set: 0 }
  const LN = await import('./lanes.js').catch(() => null)
  if (typeof LN?.setLane !== 'function') return { set: 0, pending: lanes.length }
  const have = new Set()
  if (keep && typeof LN.lanesOf === 'function') {
    for (const l of (await LN.lanesOf(procKey, lanes.map((x) => x.role)).catch(() => null))?.lanes || []) if (l.from === 'process') have.add(l.role)
  }
  let set = 0, kept = 0
  for (const l of lanes) {
    if (have.has(l.role)) { kept++; continue }
    try { await LN.setLane(me, procKey, { role: l.role, scope: 'process', mode: l.mode, agents: l.agents, reason: 'Classic 정의에서 옮긴 레인 초안' }); set++ } catch (e) { console.warn('[ontology] classic lane', l.role, e.message) }
  }
  return { set, ...(kept ? { kept } : {}) }
}

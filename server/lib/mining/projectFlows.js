// 관리자 「마이닝」 화면의 프로젝트 건(2026-12-09 change mining-admin-project-cases — 승인 요청 A-1207-08 「B. 관리자 마이닝 화면에도 프로젝트 건을
// 원천별로 함께 보입니다」). 12-04 결정(D-1207-24)까지 이 화면은 메일 건만 다뤘고, 프로젝트에서 한 일 — 위임 · 포크 · 병합(lib/projectMining.js) ·
// 폴더 맡기기(ontology/handoverSource.js) — 은 「프로세스」 탭의 「새로 발견」에만 나왔다.
// 여기에는 새 데이터 · 새 셈이 없다. 회사 프로세스 지도가 이미 센 것을 그대로 읽는다:
//   - 묶음: 그래프의 Process(이름 · 설명 · 단계 · 제안 상태)와 fresh.js 의 「새로 발견」 — 관리자의 「다시 셈하기」(build.js rebuild)가 쓴 것
//   - 건: 그 셈이 읽은 사건(build.js loadEvents) 가운데 프로젝트 원천(project · project_handover)의 것. 이름은 지도가 이미 맞춘 것만 읽는다
//     (ask: false — 이 화면을 연다고 모델에 묻지 않는다)
//   - 건이 어느 묶음인가: 그 건의 단계 대부분(기본 60%)이 그 프로세스의 일이고 두 단계 이상이 그 안에 있으면 그 프로세스 — 「바로잡기」가 프로세스의
//     실제 건을 고르는 규칙(refine.js caseSequences)과 같다. 여러 프로세스가 맞으면 더 많이 겹치는 쪽, 같으면 건이 많은 쪽(지도가 단계를 칠하는 쪽)
// 채택 · 단계(제안 · 자동 · 관찰)는 지금처럼 「프로세스」 탭에서 정한다 — 이 화면은 보여 주고 그쪽으로 잇는다. 정식 등록(메일 추천의 BPMN 저장)은
// 프로젝트 묶음에 없다. 권한은 관리자 화면 그대로(routes/mining.js admin), 회사 범위는 지도 그대로(회사마다 그래프 하나 · 사건은 그 회사의 행만).
// 프로젝트 제목 · 맡긴 말은 지도에 없으므로 여기에도 없다: 건은 원천 · 날짜 · 단계 · 그 단계를 한 사람으로만 보인다.
import { HANDOVER_SOURCE } from '../ontology/handoverSource.js'

// the sources a project's work comes from on the map (build.js loadEvents — 'project': a project's case, project:<thread>; project_handover:
// a folder handover, handover:<id>)
export const PROJECT_SOURCES = Object.freeze(['project', HANDOVER_SOURCE])
const isProjectEvent = (e) => PROJECT_SOURCES.includes(e?.source)
const time = (t) => new Date(t).getTime()

// the map's events → the project cases (pure): one per case as the map counts it (a case joined to a chunk is the chunk — streams.js), its
// steps in time order (consecutive records of one task are one step, as the map counts them), each with who did it (a person or that person's
// agent) and the role the map read for it. kind: 'handover' for a folder handover, else 'project'.
export function projectCases(events = []) {
  const by = new Map()
  for (const e of events) {
    if (!e?.case || !e?.task || !e?.at || !isProjectEvent(e)) continue
    if (!by.has(e.case)) by.set(e.case, [])
    by.get(e.case).push(e)
  }
  const out = []
  for (const [id, evs] of by) {
    evs.sort((a, b) => time(a.at) - time(b.at))
    const steps = []
    for (const e of evs) {
      const who = e.actor?.name || e.role || ''
      const last = steps.at(-1)
      if (last && last.activity === e.task && last.who === who) { last.records++; last.end = e.at; continue }
      steps.push({ activity: e.task, who, agent: !!e.actor?.agent, role: e.role || '', at: e.at, end: e.at, records: 1 })
    }
    out.push({ case_id: id, kind: evs.some((e) => e.source === 'project') ? 'project' : 'handover', steps, events: evs.length,
      first: evs[0].at, last: evs.at(-1).at })
  }
  return out.sort((a, b) => time(b.last) - time(a.last))
}

// which of the map's processes a project case is (pure): the one most of its steps belong to (≥ minInside of them, two or more steps inside) —
// refine.js caseSequences' rule; ties go to the process with more cases. → the process key, or null (no process of the map is this work yet)
export function placeOf(c, processes = [], { minInside = 0.6 } = {}) {
  const acts = (c?.steps || []).map((s) => s.activity)
  if (!acts.length) return null
  let best = null
  for (const p of processes) {
    const set = new Set(p?.tasks || [])
    const inside = acts.filter((a) => set.has(a)).length
    const share = inside / acts.length
    if (inside < 2 || share < minInside) continue
    if (!best || share > best.share || (share === best.share && (p.cases || 0) > (best.p.cases || 0))) best = { p, share }
  }
  return best?.p.key || null
}

// the most common order of steps among a flow's cases (its main variant) — ties go to the longer, then the more recent
export function mainVariant(cases = []) {
  const seen = new Map()
  for (const c of cases) {
    const trace = c.steps.map((s) => s.activity)
    const k = trace.join('\u0000')
    const v = seen.get(k) || { trace, n: 0, last: 0 }
    v.n++
    v.last = Math.max(v.last, time(c.last))
    seen.set(k, v)
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || b.trace.length - a.trace.length || b.last - a.last)[0]?.trace || []
}

// one step of a flow as the screen draws it (components/mining/FlowStep.vue): who did it — a person or an agent by most of its cases — the
// role the map read, the people who did it, in how many of the flow's cases
export function stepCards(cases = [], order = []) {
  return order.map((activity) => {
    const done = cases.flatMap((c) => c.steps.filter((s) => s.activity === activity))
    const inCases = cases.filter((c) => c.steps.some((s) => s.activity === activity)).length
    const agents = done.filter((s) => s.agent).length
    const roles = new Map()
    for (const s of done) if (s.role) roles.set(s.role, (roles.get(s.role) || 0) + 1)
    const role = [...roles].sort((a, b) => b[1] - a[1])[0]?.[0] || ''
    return { activity, kind: agents * 2 >= (done.length || 1) && agents ? 'agent' : 'human', cases: inCases, total: cases.length, role,
      performers: [...new Set(done.map((s) => s.who).filter(Boolean))], tools: [], skills: [] }
  })
}

// the map's processes + the project cases → the project flows (pure): a process of the map with at least one project case, its project cases
// only (a mail case under the same process is the mail side's — the miner's recommendations), newest first. processes: [{key, name, summary,
// status, kind, tasks, cases, fresh}]
export function flowsOf(processes = [], cases = [], opts = {}) {
  const live = processes.filter((p) => p?.key && p.status !== 'gone' && (p.kind || 'flow') === 'flow')
  const mine = new Map()
  for (const c of cases) {
    const k = placeOf(c, live, opts)
    if (!k) continue
    if (!mine.has(k)) mine.set(k, [])
    mine.get(k).push(c)
  }
  const out = []
  for (const p of live) {
    const cs = mine.get(p.key)
    if (!cs?.length) continue
    const steps = mainVariant(cs)
    const records = cs.reduce((n, c) => n + c.steps.length, 0)
    const byAgent = cs.reduce((n, c) => n + c.steps.filter((s) => s.agent).length, 0)
    out.push({ key: p.key, source: 'project', name: p.name || steps[0] || p.key, summary: p.summary || '', status: p.status || 'suggested', fresh: !!p.fresh,
      steps, case_count: cs.length, step_count: records, agent_share: records ? byAgent / records : 0,
      first_seen: cs.map((c) => c.first).sort()[0], last_seen: cs.map((c) => c.last).sort().at(-1), cases: cs })
  }
  return out.sort((a, b) => time(b.last_seen) - time(a.last_seen))
}

// ---------- reading the map ----------
// The map's processes (with 「새로 발견」) and the events its count read. The graph and the events are this company's only (one graph per
// company — store.js graphName; loadEvents reads its tenant's rows). No company graph (Ontological not connected): no project flows.
async function mapAndEvents({ read, load, fresh } = {}) {
  const store = await import('../ontology/store.js')
  if (!read && !store.ontologyEnabled()) return null
  const cy = read || store.cypher
  const procs = (await cy('MATCH (b:Process) RETURN b')).map((r) => store.parseProcess(r.b)).filter(Boolean)
  const mark = fresh || (await import('../ontology/fresh.js')).markFresh
  const marked = await mark(procs, { read: cy }).catch((e) => { console.warn('[mining] project flows fresh', e.message); return procs })
  const events = await (load || (await import('../ontology/build.js')).loadEvents)({ ask: false })
  return { processes: marked, events }
}

// the list (GET /mining/project-flows): each flow without its cases
export async function projectFlows(deps = {}) {
  const m = await mapAndEvents(deps)
  if (!m) return []
  return flowsOf(m.processes, projectCases(m.events)).map(({ cases, ...f }) => f)
}

// one flow (GET /mining/project-flows/:key): its cases (each with its steps) and its step cards, or null
export async function projectFlow(key, deps = {}) {
  const m = await mapAndEvents(deps)
  if (!m) return null
  const f = flowsOf(m.processes, projectCases(m.events)).find((x) => x.key === String(key || ''))
  if (!f) return null
  return { ...f, cards: stepCards(f.cases, f.steps), cases: f.cases.map((c) => ({ ...c, minutes: Math.max(0, Math.round((time(c.last) - time(c.first)) / 60000)) })) }
}

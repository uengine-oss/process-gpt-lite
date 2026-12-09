// 지도의 원천 필터(change mining-admin-project-cases — 2026-12-09 PO 2차 검수 「보니까... 마이닝은 기존 프로세스 지도 내에 있는 기능에
// 중복인거 같다. … 거기에 흡수되어야지 별도 메뉴로 존재할 필요가 뭐가 있는지??」, 결정 D-1209-03).
// 따로 있던 「마이닝」 화면(/mining)을 「프로세스」 탭의 회사 프로세스 지도에 흡수하면서, 지도에 없던 것 하나만 지도로 옮긴다 — 지도의 흐름을
// 원천(메일 · 프로젝트)으로 나눠 보고, 켠 원천만 세는 것. 목록 · 찾은 흐름 · 근거 · 채택 · 다시 셈하기 · 말로 고치기 · BPMN 은 지도에 이미 있다.
// 새 데이터 · 새 셈은 없다. 지도가 셈한 프로세스(그래프의 Process)와 그 셈이 읽은 사건(build.js loadEvents — ask: false, 이미 맞춘 이름만 읽어
// 이 숫자를 보려고 모델에 묻지 않는다)을 읽어, 건마다 원천과 프로세스를 정하고 프로세스마다 원천별 건 수를 센다.
//   원천: 메일 — 지난 메일 읽기(pro_mail_history)의 사건, 또는 메일 업무의 인계 기록(건 mail:<…> — lib/mining/recorder.js)
//         프로젝트 — 프로젝트에서 한 일(project — lib/projectMining.js)과 폴더 맡기기(project_handover — handoverSource.js)
//         그 밖 — 채팅 인계 · 대화 기록 · 실행 기록 등. 필터 단추는 없고 늘 보인다(필터는 메일 · 프로젝트만 끈다)
//   건이 어느 프로세스인가: 그 건의 단계 대부분(60% 이상)이 그 프로세스의 일이고 두 단계 이상이 그 안에 있으면 그 프로세스 — 「바로잡기」가
//   프로세스의 실제 건을 고르는 규칙(refine.js caseSequences)과 같다. 여럿이면 더 많이 겹치는 쪽, 같으면 건이 많은 쪽.
// 내보내는 것은 숫자뿐이다(건 하나의 단계 · 사람 · 제목 · 주소 없음) — 그래서 회사 구성원 누구나 읽는다. 건의 내용은 지금처럼 지도의 근거
// (evidence.js: 메일은 그 메일함 주인, 프로젝트는 그 프로젝트 주인에게만)로만 본다. 회사 범위는 지도 그대로(회사마다 그래프 하나 · 그 회사의 행만).
import { HANDOVER_SOURCE } from './handoverSource.js'

export const SOURCES = Object.freeze(['mail', 'project'])
const PROJECT = new Set(['project', HANDOVER_SOURCE])
const time = (t) => new Date(t).getTime()

// one event's source (pure): 'mail' · 'project' · 'other'. A case joined to a chunk keeps its own id in `thread` (streams.js)
export function sourceOf(e) {
  if (PROJECT.has(e?.source)) return 'project'
  if (e?.source === 'mail_history' || String(e?.thread || e?.case || '').startsWith('mail:')) return 'mail'
  return 'other'
}

// the map's events → its cases (pure): one per case as the map counts it, its steps in time order (consecutive records of one task are one
// step) and its source — a project's when any of its events is (a project case can hold its agent's mail work), else mail's when any is,
// else other. → [{ id, source, steps }]
export function casesOf(events = []) {
  const by = new Map()
  for (const e of events) {
    if (!e?.case || !e?.task || !e?.at) continue
    if (!by.has(e.case)) by.set(e.case, [])
    by.get(e.case).push(e)
  }
  const out = []
  for (const [id, evs] of by) {
    evs.sort((a, b) => time(a.at) - time(b.at))
    const steps = []
    for (const e of evs) if (steps.at(-1) !== e.task) steps.push(e.task)
    const kinds = new Set(evs.map(sourceOf))
    out.push({ id, source: kinds.has('project') ? 'project' : kinds.has('mail') ? 'mail' : 'other', steps })
  }
  return out
}

// which of the map's processes a case is (pure) — refine.js caseSequences' rule (≥ minInside of its steps, two or more inside); ties go to
// the process with more cases. → the process key, or null
export function placeOf(steps = [], processes = [], { minInside = 0.6 } = {}) {
  if (!steps.length) return null
  let best = null
  for (const p of processes) {
    const set = new Set(p?.tasks || [])
    const inside = steps.filter((a) => set.has(a)).length
    const share = inside / steps.length
    if (inside < 2 || share < minInside) continue
    if (!best || share > best.share || (share === best.share && (p.cases || 0) > (best.p.cases || 0))) best = { p, share }
  }
  return best?.p.key || null
}

// the map's processes + its cases → each process's cases by source and the totals the filter shows (pure).
// → { processes: { [key]: { mail, project, other } }, totals: { mail: { flows, cases }, project: { flows, cases } } }
// processes: [{ key, tasks, cases, status, kind }] — a flow that is still on the map (not gone, not a routine)
export function sourcesOf(processes = [], cases = [], opts = {}) {
  const live = processes.filter((p) => p?.key && p.status !== 'gone' && (p.kind || 'flow') === 'flow')
  const by = {}
  for (const c of cases) {
    const k = placeOf(c.steps, live, opts)
    if (!k) continue
    by[k] ||= { mail: 0, project: 0, other: 0 }
    by[k][c.source]++
  }
  const totals = {}
  for (const s of SOURCES) {
    const flows = Object.values(by).filter((x) => x[s] > 0)
    totals[s] = { flows: flows.length, cases: flows.reduce((n, x) => n + x[s], 0) }
  }
  return { processes: by, totals }
}

// GET /ontology/process-sources: the company map's processes and the events its count read → sourcesOf. No company graph (Ontological not
// connected): nothing to split. deps (tests): read (cypher) · load (loadEvents)
export async function processSources({ read, load } = {}) {
  const store = await import('./store.js')
  if (!read && !store.ontologyEnabled()) return { processes: {}, totals: Object.fromEntries(SOURCES.map((s) => [s, { flows: 0, cases: 0 }])) }
  const cy = read || store.cypher
  const procs = (await cy('MATCH (b:Process) RETURN b')).map((r) => store.parseProcess(r.b)).filter(Boolean)
  const events = await (load || (await import('./build.js')).loadEvents)({ ask: false })
  return sourcesOf(procs, casesOf(events))
}

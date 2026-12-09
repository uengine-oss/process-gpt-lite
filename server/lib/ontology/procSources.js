// 지도의 원천 필터(change mining-admin-project-cases — 2026-12-09 PO 2차 검수 「보니까... 마이닝은 기존 프로세스 지도 내에 있는 기능에
// 중복인거 같다. … 거기에 흡수되어야지 별도 메뉴로 존재할 필요가 뭐가 있는지??」, 결정 D-1209-03).
// 따로 있던 「마이닝」 화면(/mining)을 「프로세스」 탭의 회사 프로세스 지도에 흡수하면서, 지도에 없던 것 하나만 지도로 옮긴다 — 지도의 흐름을
// 원천(메일 · 프로젝트)으로 나눠 보고, 켠 원천만 세는 것. 목록 · 찾은 흐름 · 근거 · 채택 · 다시 셈하기 · 말로 고치기 · BPMN 은 지도에 이미 있다.
// 새 데이터 · 새 셈은 없다. 지도가 셈한 프로세스(그래프의 Process)와 그 셈이 읽은 사건(build.js loadEvents — ask: false, 이미 맞춘 이름만 읽어
// 이 숫자를 보려고 모델에 묻지 않는다)을 읽어, 건마다 원천과 프로세스를 정하고 프로세스마다 원천별 건 수를 센다.
//   원천: 메일 — 지난 메일 읽기(pro_mail_history)의 사건, 또는 메일 업무의 인계 기록(건 mail:<…> — lib/mining/recorder.js)
//         프로젝트 — 프로젝트에서 한 일(project — lib/projectMining.js)과 폴더 맡기기(project_handover — handoverSource.js)
//         그 밖 — 채팅 인계 · 대화 기록 · 실행 기록 등. 필터 단추는 없고 늘 보인다(필터는 메일 · 프로젝트만 끈다)
//   건의 단계 · 건이 어느 프로세스인가: 「바로잡기」가 쓰는 것을 그대로 쓴다 — 건마다 단계(conditions.js stepsOf), 그 프로세스의 실제 건인가
//   (refine.js caseSequences — 단계의 rules.refine.minInside 이상이 그 프로세스의 일이고 두 단계 이상). 여러 프로세스가 맞으면 더 많이 겹치는 쪽,
//   같으면 건이 많은 쪽.
// 내보내는 것은 숫자뿐이다(건 하나의 단계 · 사람 · 제목 · 주소 없음) — 그래서 회사 구성원 누구나 읽는다. 건의 내용은 지금처럼 지도의 근거
// (evidence.js: 메일은 그 메일함 주인, 프로젝트는 그 프로젝트 주인에게만)로만 본다. 회사 범위는 지도 그대로(회사마다 그래프 하나 · 그 회사의 행만).
// 읽는 양(design.md 「여러 사용자 · 여러 대」): 숫자는 지도의 셈이 바뀔 때만 바뀌므로(칩의 「건 N」처럼), 회사마다 마지막 셈(pro_onto_jobs 의 끝난
// build)을 열쇠로 이 앱 서버에 잠깐 둔다(CACHE_MS) — 같은 셈 동안 여러 사람이 지도를 열어도 사건은 한 번 읽고, 동시에 열려도 한 번만 센다.
import { config } from '../../config.js'
import { HANDOVER_SOURCE } from './handoverSource.js'
import { stepsOf } from './conditions.js'
import { caseSequences } from './refine.js'

export const SOURCES = Object.freeze(['mail', 'project'])
const PROJECT = new Set(['project', HANDOVER_SOURCE])
const EMPTY = () => ({ processes: {}, totals: Object.fromEntries(SOURCES.map((s) => [s, { flows: 0, cases: 0 }])) })
export const CACHE_MS = 10 * 60_000
const CACHE_MAX = 500 // companies kept on one app server

// one event's source (pure): 'mail' · 'project' · 'other'. A case joined to a chunk keeps its own id in `thread` (streams.js)
export function sourceOf(e) {
  if (PROJECT.has(e?.source)) return 'project'
  if (e?.source === 'mail_history' || String(e?.thread || e?.case || '').startsWith('mail:')) return 'mail'
  return 'other'
}

// the map's events → its cases (pure): each case's steps as 「바로잡기」 reads them (conditions.js stepsOf — time order, consecutive events of
// one task are one step) and its source — a project's when any of its events is (a project case can hold its agent's mail work), else mail's
// when any is, else other. → [{ id, source, steps: [{ task, recs }] }]
export function casesOf(events = []) {
  const kinds = new Map()
  for (const e of events) {
    if (!e?.case || !e?.task) continue
    if (!kinds.has(e.case)) kinds.set(e.case, new Set())
    kinds.get(e.case).add(sourceOf(e))
  }
  return [...stepsOf(events)].map(([id, steps]) => {
    const k = kinds.get(id) || new Set()
    return { id, source: k.has('project') ? 'project' : k.has('mail') ? 'mail' : 'other', steps }
  })
}

// where each case goes (pure): a process takes the cases refine.js caseSequences calls its real cases (≥ minInside of their steps its
// own, two or more steps); a case several take goes to the one it overlaps most, then the one with more cases. → Map(case id → process key)
export function placeAll(cases = [], processes = [], { minInside = 0.6 } = {}) {
  const steps = new Map(cases.map((c) => [c.id, c.steps]))
  const at = new Map()
  for (const p of processes) {
    const set = new Set(p?.tasks || [])
    for (const c of caseSequences(steps, p?.tasks || [], { minInside, examples: Infinity })) {
      const s = steps.get(c.id)
      const share = s.filter((x) => set.has(x.task)).length / s.length
      const have = at.get(c.id)
      if (!have || share > have.share || (share === have.share && (p.cases || 0) > have.n)) at.set(c.id, { key: p.key, share, n: p.cases || 0 })
    }
  }
  return new Map([...at].map(([id, x]) => [id, x.key]))
}
// one case's process (pure) — placeAll for one. steps: [{ task, recs }]
export const placeOf = (steps = [], processes = [], opts = {}) => placeAll([{ id: '_', steps }], processes, opts).get('_') || null

// the map's processes + its cases → each process's cases by source and the totals the filter shows (pure).
// → { processes: { [key]: { mail, project, other } }, totals: { mail: { flows, cases }, project: { flows, cases } } }
// processes: [{ key, tasks, cases, status, kind }] — a flow that is still on the map (not gone, not a routine)
export function sourcesOf(processes = [], cases = [], opts = {}) {
  const live = processes.filter((p) => p?.key && p.status !== 'gone' && (p.kind || 'flow') === 'flow')
  const where = placeAll(cases, live, opts)
  const by = {}
  for (const c of cases) {
    const k = where.get(c.id)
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

// the map's last count in this company — what the numbers follow (they change when the map is counted again, as the chips' 「건 N」 do)
async function lastBuild() {
  const { q } = await import('../supa.js')
  const [r] = await q(`select max(finished_at) as at from pro_onto_jobs where tenant_id=$1 and kind='build' and status='done'`, [config.tenantId])
  return r?.at ? new Date(r.at).toISOString() : ''
}

const cache = new Map() // `${tenant}` → { key, at, value: Promise }
// GET /ontology/process-sources: the company map's processes and the events its count read → sourcesOf. No company graph (Ontological not
// connected): nothing to split. Kept per company until the map is counted again or CACHE_MS passes (a failure is not kept).
// deps (tests): read (cypher) · load (loadEvents) · version (the key — lastBuild) · rules (rules.refine) · store (the cache) · now
export async function processSources({ read, load, version, rules, store = cache, now = Date.now } = {}) {
  const S = await import('./store.js')
  if (!read && !S.ontologyEnabled()) return EMPTY()
  const R = rules || ((await (await import('./discovery.js')).rules()).refine || {})
  const minInside = R.minInside ?? 0.6
  const ver = version || (read ? null : lastBuild)
  const key = ver ? `${await ver()}|${minInside}` : null
  const tenant = config.tenantId
  const hit = key ? store.get(tenant) : null
  if (hit && hit.key === key && now() - hit.at < CACHE_MS) return hit.value
  const value = (async () => {
    const cy = read || S.cypher
    const procs = (await cy('MATCH (b:Process) RETURN b')).map((r) => S.parseProcess(r.b)).filter(Boolean)
    const events = await (load || (await import('./build.js')).loadEvents)({ ask: false })
    return sourcesOf(procs, casesOf(events), { minInside })
  })()
  if (key) {
    store.delete(tenant)
    store.set(tenant, { key, at: now(), value })
    while (store.size > CACHE_MAX) store.delete(store.keys().next().value)
    value.catch(() => { if (store.get(tenant)?.value === value) store.delete(tenant) })
  }
  return value
}

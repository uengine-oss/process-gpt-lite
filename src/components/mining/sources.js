// 관리자 「마이닝」 화면의 원천 필터(change mining-admin-project-cases — 승인 요청 A-1207-08 B): 메일 건(마이닝 서비스의 추천, 정식 등록 · 보류)과
// 프로젝트 건(회사 프로세스 지도가 찾은 흐름 — 위임 · 포크 · 병합 · 폴더 맡기기, server lib/mining/projectFlows.js)을 한 목록에 두고 원천으로 나눠 본다.
// 처음에는 둘 다 켠다(관리자가 처음 볼 때 전체가 보이게). 고른 것은 사람마다 이 기기에 남는다(지도의 「새로 발견」이 연 것을 남기는 방법과 같은
// 자리 — components/ontology/fresh.js): mining.sources.<user id>. 하나는 늘 켜져 있다 — 마지막 하나는 끌 수 없다.
// 숫자(묶음 · 건)는 켠 원천만 센다. 프로젝트를 끄면 목록 · 숫자는 이 change 전의 화면(메일만)과 같다.
export const SOURCES = Object.freeze(['mail', 'project'])
export const sourcesKey = (userId) => `mining.sources.${userId || 'anon'}`
const all = () => new Set(SOURCES)

// storage: localStorage (or a stand-in) → the Set of sources on; nothing kept, a broken value or none on → both
export function readSources(storage, userId) {
  try {
    const v = JSON.parse(storage?.getItem(sourcesKey(userId)) || 'null')
    const on = new Set((Array.isArray(v) ? v : []).filter((x) => SOURCES.includes(x)))
    return on.size ? on : all()
  } catch { return all() }
}
// keeps the person's choice (a private window: it is back to both next time)
export function saveSources(storage, userId, on) {
  try { storage?.setItem(sourcesKey(userId), JSON.stringify(SOURCES.filter((s) => on.has(s)))) } catch { /* private window */ }
  return on
}
// one source turned on or off → the new Set; the last one on stays on
export function toggleSource(on, source) {
  if (!SOURCES.includes(source)) return new Set(on)
  const next = new Set(on)
  if (next.has(source)) { if (next.size > 1) next.delete(source) } else next.add(source)
  return next
}

// the mail recommendations (GET /mining/suggestions) and the project flows (GET /mining/project-flows) as one list, newest first. A row:
// {source, id (the mail recommendation's; for a project flow its map key), name, status, steps, case_count, proposal_count, fresh, at, to}
export function rowsOf(mail = [], project = []) {
  const rows = [
    ...(mail || []).map((x) => ({ source: 'mail', id: x.id, name: x.name, status: x.status, steps: x.steps || [], case_count: Number(x.case_count) || 0,
      proposal_count: Number(x.proposal_count) || 0, fresh: false, at: x.created_at, to: `/mining/${x.id}` })),
    ...(project || []).map((x) => ({ source: 'project', id: x.key, name: x.name, status: x.status, steps: x.steps || [], case_count: Number(x.case_count) || 0,
      proposal_count: 0, fresh: !!x.fresh, at: x.last_seen, to: `/mining/project/${encodeURIComponent(x.key)}` })),
  ]
  const t = (x) => new Date(x.at || 0).getTime() || 0
  // (a stable sort: rows of the same moment keep the order each source gave)
  return rows.map((r, i) => ({ r, i })).sort((a, b) => t(b.r) - t(a.r) || a.i - b.i).map(({ r }) => r)
}
// the rows of the sources on
export const shownRows = (rows = [], on = all()) => rows.filter((r) => on.has(r.source))
// the numbers: per source (always both — the filter's own buttons say how many each has) and of what is shown (the sources on)
export function totals(rows = [], on = all()) {
  const per = Object.fromEntries(SOURCES.map((s) => [s, { groups: 0, cases: 0 }]))
  for (const r of rows) { if (!per[r.source]) continue; per[r.source].groups++; per[r.source].cases += r.case_count }
  const shown = SOURCES.filter((s) => on.has(s)).reduce((a, s) => ({ groups: a.groups + per[s].groups, cases: a.cases + per[s].cases }), { groups: 0, cases: 0 })
  return { ...per, shown }
}

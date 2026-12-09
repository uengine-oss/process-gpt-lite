// 지도의 원천 필터(change mining-admin-project-cases — 2026-12-09 PO 2차 검수: 「마이닝」 화면을 회사 프로세스 지도에 흡수, D-1209-03).
// 따로 있던 「마이닝」 화면의 원천 필터(메일 · 프로젝트)를 지도의 흐름 칩 줄로 옮겼다. 숫자는 서버가 지도의 셈에서 센다(GET /ontology/process-sources
// — server lib/ontology/procSources.js: 프로세스마다 메일 · 프로젝트 · 그 밖 건 수). 처음에는 둘 다 켠다. 고른 것은 사람마다 이 기기에 남는다(「새로
// 발견」이 연 것을 남기는 자리와 같은 방법 — fresh.js): map.sources.<user id>. 하나는 늘 켜져 있다 — 마지막 하나는 끌 수 없다.
// 끄는 것은 그 원천의 건만 있는 흐름이다. 그 밖의 원천(채팅 인계 · 대화 기록 등)이 있는 흐름, 건이 없는 흐름(말로 그린 것), 원천을 모르는 흐름은
// 늘 보인다 — 필터는 메일 · 프로젝트만 나눈다. 프로젝트를 끄면 프로젝트에서만 나온 흐름이 칩 줄 · 「새로 발견」에서 빠진다.
export const SOURCES = Object.freeze(['mail', 'project'])
export const sourcesKey = (userId) => `map.sources.${userId || 'anon'}`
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

// is this process shown with these sources on (pure). by: GET /ontology/process-sources' `processes` ({ [key]: { mail, project, other } })
export function shownBy(p, by = {}, on = all()) {
  const x = by?.[p?.key]
  if (!x) return true
  if ((x.other || 0) > 0) return true
  if (!(x.mail > 0) && !(x.project > 0)) return true
  return SOURCES.some((s) => on.has(s) && x[s] > 0)
}
// the processes shown (pure), in their order
export const shownProcs = (processes = [], by = {}, on = all()) => processes.filter((p) => shownBy(p, by, on))
// the numbers the filter's buttons say (pure): per source, its flows and cases; and the flows of those on
export function filterTotals(totals = {}, by = {}, on = all()) {
  const per = Object.fromEntries(SOURCES.map((s) => [s, { flows: Number(totals?.[s]?.flows) || 0, cases: Number(totals?.[s]?.cases) || 0 }]))
  const keys = Object.keys(by || {}).filter((k) => SOURCES.some((s) => on.has(s) && by[k]?.[s] > 0))
  return { ...per, shown: { flows: keys.length, cases: keys.reduce((n, k) => n + SOURCES.filter((s) => on.has(s)).reduce((m, s) => m + (by[k][s] || 0), 0), 0) } }
}

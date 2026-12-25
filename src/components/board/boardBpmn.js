// 칸반 ↔ BPMN (change process-board-map-bpmn, design.md D5 · D6). PO 12-25: 「보드 뷰에서도 BPMN 으로 보기하고 교차시킬 수 있음 (프로세스 뷰에서는 각
// 타스크 아이콘에 몇건이 걸려있는지 히트맵 뷰가 보이고, 태스크를 클릭하면 해당 건에 걸린 액티비티들이 보이도록 하면 됨. 칸반보드와 BPMN 전환할 수
// 있도록」. The same board — its columns, and its cards as the server gave them for the filters on screen — drawn on the process's own BPMN
// (a definition's saved diagram; a map process's drawn from the map each time, GET /ontology/processes/:proc/bpmn): each step with how many open
// cases are at it now (a count tag) and how hot it is (the heat the map's 병목 보기 and the improve page's heat map draw — BpmnView heat ·
// lib/heatGlow.js bands, markers cs-fl-*), the board's bottleneck the red core. A step is the column with the same key: a definition's step id is
// its BPMN element id, a map process's column key is run.js actId(task) — the element id its BPMN view draws the step with. Nothing is stored.
// Vue 없이 — server/test/board-bpmn.test.js
const HOT_CAP = 0.79 // (the red core is the bottleneck's alone — ontology/flowBpmn.js glowFor)
export const TAG_AT = { bottom: -5, left: 2 } // (under the step, as the map's 병목 보기 tags — a lane's chips run along its top)

// open cases per column (a parallel case in each of its columns — as the 칸반's column counts) and the finished ones in 「완료」
export function countsOf(columns = [], cards = []) {
  const out = {}
  for (const c of columns) out[c.key] = c.kind === 'done' ? cards.filter((x) => x.closed).length : cards.filter((x) => !x.closed && (x.stages || []).includes(c.key)).length
  return out
}

// the columns the diagram does not draw (drawn: Set of the element ids it drew — BpmnView ready): a map step its BPMN view leaves out (one only
// another start reaches, one the map no longer walks to) — listed beside the diagram with their counts, so no case is lost from the view
export const offDiagram = (columns = [], drawn = null) => (drawn ? columns.filter((c) => c.kind !== 'done' && !drawn.has(c.key)) : [])

// what the diagram paints for the board: per step its marker (cs-fl-bott · fl-heat1~3 · fl-calm, and picked), its heat ({v, tone}), its count
// tag (a badge — BpmnView badges) and a hover title. bottleneck: the column the board names (the server's, on the whole board); picked: the
// step whose cases are listed. → {markers, heat, badges, attrs, counts}
export function boardOnBpmn(columns = [], cards = [], { bottleneck = null, picked = '' } = {}) {
  const counts = countsOf(columns, cards)
  const steps = columns.filter((c) => c.kind !== 'done')
  const max = Math.max(0, ...steps.map((c) => counts[c.key] || 0))
  const markers = {}, heat = {}, badges = {}, attrs = {}
  for (const c of steps) {
    const n = counts[c.key] || 0
    const bott = c.key === bottleneck && n > 0
    const v = bott ? 1 : max ? Math.min(HOT_CAP, Math.round((n / max) * 100) / 100) : 0
    const mark = bott ? 'fl-bott' : n ? `fl-heat${v > 0.55 ? 3 : v > 0.25 ? 2 : 1}` : 'fl-calm'
    markers[c.key] = c.key === picked ? [mark, 'picked'] : mark
    if (n) heat[c.key] = { v, tone: 'heat' }
    const title = `${c.name} · 진행 중 ${n}건${bott ? ' · 병목' : ''}`
    if (n) {
      const chip = { text: bott ? `병목 · ${n}건` : `${n}건`, kind: bott ? 'fl-bott' : 'fl-hot' }
      badges[c.key] = { chips: [chip], compact: [chip], kind: bott ? 'bott' : 'hot', testid: 'board-bpmn-count', title, position: TAG_AT }
    }
    attrs[c.key] = { 'data-count': String(n), title }
  }
  return { markers, heat, badges, attrs, counts }
}

// the step a press on the diagram picked (BpmnView pick — {id, kind}) → a column key, or '' (a lane, a way, an event: nothing)
export function columnOfPick(columns = [], pick = null) {
  if (!pick || pick.kind !== 'task') return ''
  return columns.some((c) => c.key === pick.id && c.kind !== 'done') ? pick.id : ''
}

// 병목 보기(OntoFlowPanel · GET /ontology/flow)를 지도와 BPMN 위에 똑같이 칠한다(2026-11-30 「지금 라이트 버전에 만들어 놓은 기존 BPMN 위에다가
// 뿌리던 병목 그 표시 방법하고 에이전트의 그 뭐 구간 분석하고 … 다 연동이 되면 좋겠어요」). Vue 없이 — server/test/ontology-flowbpmn.test.js.
//   flowHeat(flow, preview): 일마다 칠(bott 병목 · heat1~3 할 일의 많고 적음 · agent 에이전트 구간 · out 바깥 대기 · calm) · 꼬리표(「병목 · 할 일 8」,
//     고쳐 보는 동안 「할 일 8 → 1」) · 흔한 길의 관계(edge id). 지도(MapGraph marks · badges · hotWays)가 쓰던 그대로이고, BPMN 이 더 쓰는 것
//     (보통 시간 · 풍선 도움말 · 흔한 길의 순서와 나란한 두 일)을 steps · path 에 함께 둔다
//   flowOnBpmn(heat, {tasks, elements}): 그것을 BPMN 요소 id 로 옮긴다 — 일은 BPMN 응답의 tasks[{key, elementId}](server run.js actId),
//     흔한 길은 시퀀스 흐름의 양 끝으로(사이의 게이트웨이는 지나서) — 개선 화면의 HeatBpmn 이 크리티컬 패스를 흐름의 양 끝으로 맞추듯.
//     칠은 BpmnView 의 markers(cs-fl-*), 꼬리표는 badges(칩 — 「병목 · 할 일 8」 · 「보통 2시간」)
//   열(glow): 일마다 할 일이 쌓인 정도 v(0~1)와 tone — 개선 화면의 열지도(HeatBpmn)처럼 등고선 같은 동심 색 띠로 칠한다(2026-12-04 「기존의
//     히트맵은 등고선 같은 색상 스타일이었는데.. 그게 좀더 멋있었어..」 — 색은 lib/heatGlow.js). 지도(MapGraph heat) · BPMN(BpmnView heat) ·
//     휴대폰의 단계 단추가 같은 값을 쓴다
import { edgeId } from './mapView.js'

// 근무 시간(평일 9~18시)을 읽는 말로: 9시간 = 근무 하루 (server flowtime.js fmtH 와 같다)
export const WORK_H = 9
export function fmtH(h) {
  if (h == null || !Number.isFinite(h)) return '—'
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}분`
  if (h < WORK_H) return `${Math.round(h * 10) / 10}시간`
  return `${Math.round((h / WORK_H) * 10) / 10}일`
}
export const FIT_KO = { high: 'AI가 맡을 수 있음', mid: 'AI가 초안 · 사람이 확인', low: 'AI는 돕기만', none: '사람이 함' }
// 단계 가르기(프로세스 다듬기 ②)의 분류 — 지도의 mk-gate · human · ai · drop
export const SPLIT_KO = { gate: '꼭 하는 관문', human: '사람이 꼭', ai: 'AI가 맡음', drop: '걷어냄' }
const n1 = (v) => (v == null ? '—' : Math.round(v * 10) / 10)

// 보통 시간 한 칩: 실행 기록이면 그대로, 메일 · 대화 기록이면 「추정」
export function timeChip(t) {
  const x = t?.time
  if (!x || x.grade === 'none' || !Number.isFinite(x.medH)) return ''
  return `보통 ${fmtH(x.medH)}${x.estimated ? ' · 추정' : ''}`
}
// 풍선 도움말(BPMN 의 단계 · 휴대폰의 단계 단추): 역할 · 지금 할 일 · 들어옴 / 넘김 · 보통 시간 · AI 후보 · 단계 가르기 — 줄마다 하나(영어
// 화면의 사전은 줄마다 옮긴다: 단계 · 역할 이름은 사람이 쓴 것이라 그대로 두고 나머지 줄은 영어로)
export function stepTitle(t, bottKey = '') {
  const out = [t.key]
  if (t.key === bottKey) out.push('병목')
  out.push(t.agent ? '에이전트 구간' : t.outside ? `${t.role} · 바깥 대기` : t.role || '')
  out.push(`지금 할 일 ${t.wip || 0}`)
  if (t.inPerDay != null || t.perDay != null) out.push(`근무일마다 들어옴 ${n1(t.inPerDay)} · 넘김 ${n1(t.perDay)}${t.growing ? ' ↑' : ''}`)
  const tm = timeChip(t)
  if (tm) out.push(`${tm}(${t.time.grade === 'run' ? `실행 ${t.time.nRun}건` : `기록 ${t.time.nMined}건`})`)
  if (t.agentRun?.n) out.push(`에이전트가 ${t.agentRun.n}번`)
  if (t.cand?.fit) out.push(`AI 후보: ${FIT_KO[t.cand.fit] || t.cand.fit}`)
  if (t.cls && SPLIT_KO[t.cls]) out.push(`단계 가르기: ${SPLIT_KO[t.cls]}`)
  return out.filter(Boolean).join('\n')
}

// the heat a step glows with: the bottleneck the red core (1), every other step its open items over the most any of our steps holds — kept
// under the red core (the hottest band is the bottleneck's alone, as its tag is), an outside role's steps grey (tone out — not our queue)
const HOT_CAP = 0.79
function glowFor(t, bottKey, maxWip) {
  if (t.key === bottKey) return { v: 1, tone: 'heat' }
  const v = maxWip ? Math.min(HOT_CAP, Math.round(((t.wip || 0) / maxWip) * 100) / 100) : 0
  return { v, tone: t.outside ? 'out' : 'heat' }
}

// what the map (and the BPMN) paints: the bottleneck, the heat of the open items, an agent's steps, an outside role's steps; the usual way
// bold. preview: 고쳐 보기의 결과(OntoFlowPlan) — 바뀌는 일만 「8 → 1」
export function flowHeat(v, w = null) {
  const marks = new Map(), badges = new Map(), steps = new Map(), glow = new Map()
  const after = new Map((w?.after?.steps || []).map((s) => [s.key, s]))
  const arrow = (t) => {
    const s = after.get(t.key)
    if (!s) return ''
    const n = Math.round((s.ahead ?? 0) * 10) / 10
    return Math.abs(n - (t.wip || 0)) >= 0.5 ? ` → ${s.agent && !t.agent ? '에이전트' : n}` : ''
  }
  const bottKey = v?.bottleneck?.key || ''
  const maxWip = Math.max(0, ...(v?.tasks || []).filter((t) => !t.outside).map((t) => t.wip || 0))
  for (const t of v?.tasks || []) {
    let mark, badge = null
    if (t.key === bottKey) { mark = 'bott'; badge = { text: `병목 · 할 일 ${t.wip}${arrow(t)}`, kind: 'bott' } }
    else if (t.outside) { mark = 'out'; if (t.wip) badge = { text: `바깥 대기 ${t.wip}`, kind: 'out' } }
    else if (t.agent) { mark = 'agent'; badge = { text: t.wip ? `에이전트 · ${t.wip}` : '에이전트', kind: 'agent' } }
    else { mark = t.heat ? `heat${t.heat}` : 'calm'; if (t.wip) badge = { text: `할 일 ${t.wip}${arrow(t)}`, kind: 'hot' } }
    marks.set(t.key, mark)
    if (badge) badges.set(t.key, badge)
    const g = glowFor(t, bottKey, maxWip)
    glow.set(t.key, g)
    steps.set(t.key, { mark, badge, glow: g, time: timeChip(t), title: stepTitle(t, bottKey) })
  }
  const keys = (v?.path?.steps || []).map((s) => s.key)
  const parallel = (v?.path?.parallel || []).filter((p) => Array.isArray(p) && p.length === 2)
  const ways = new Set()
  for (let i = 0; i + 1 < keys.length; i++) ways.add(edgeId({ from: keys[i], to: keys[i + 1] }))
  // two steps side by side: both ways out of the step before them
  for (const [a, x] of parallel) { const i = keys.indexOf(a); if (i > 0) { ways.add(edgeId({ from: keys[i - 1], to: x })); ways.add(edgeId({ from: x, to: keys[i + 2] || '' })) } }
  // proc: whose count this is ('' = the whole company) — the BPMN tab paints only its own process's
  return { proc: v?.proc?.key || '', marks, badges, glow, ways, steps, path: { keys, parallel } }
}
// a short fingerprint of what a heat paints: the panel counts again every 10 s, and the same picture need not be drawn again (overlays
// made anew make a hovered tooltip flicker)
export function heatSig(h) {
  if (!h) return ''
  return JSON.stringify([h.proc || '', [...(h.steps || [])].map(([k, s]) => [k, s.mark, s.badge?.text || '', s.badge?.kind || '', s.glow?.v ?? null, s.glow?.tone || '', s.time, s.title]), [...(h.ways || [])], h.path || null])
}

// ---------- BPMN ----------
// BpmnView 가 그린 요소(ready): [{id, type, name, source?, target?}] — 시퀀스 흐름은 source · target(요소 id)
const isFlow = (e) => !!(e?.source && e?.target)
const typeEnds = (e, s) => String(e?.type || '').endsWith(s)
const isGateway = (e) => typeEnds(e, 'Gateway')

// the diagram's flows by their ends, once (a path asks for many routes)
function graphOf(elements = []) {
  const byId = new Map(elements.map((e) => [e.id, e]))
  const outs = new Map()
  for (const e of elements) if (isFlow(e)) { if (!outs.has(e.source)) outs.set(e.source, []); outs.get(e.source).push(e) }
  return { byId, outs }
}
// the flows of every route from one element to another that passes only gateways between them (a split · a join, as createBpmnXml puts
// them between two steps) → Set of flow ids
function routes(g, from, to) {
  const found = new Set()
  const walk = (node, trail, seen) => {
    for (const f of g.outs.get(node) || []) {
      if (f.target === to) { for (const x of [...trail, f.id]) found.add(x); continue }
      if (seen.has(f.target) || !isGateway(g.byId.get(f.target))) continue
      walk(f.target, [...trail, f.id], new Set([...seen, f.target]))
    }
  }
  if (from && to) walk(from, [], new Set([from]))
  return found
}
export const routeFlows = (elements = [], from, to) => routes(graphOf(elements), from, to)

// the usual way (흔한 길 · 크리티컬 패스) on the BPMN: each step to the next, two steps side by side both from the step before and both to the
// step after (the BPMN draws them between an AND split and its join, not one after the other), the start to the first step and the last step
// (both, when the last two are side by side) to an end when the diagram goes straight there. A step of the usual way the diagram does not
// draw (it starts elsewhere, or θ left it out) is passed over: its neighbours are paired across it → Set of flow ids
export function pathFlows(path = {}, { tasks = [], elements = [] } = {}) {
  const out = new Set()
  const byKey = new Map(tasks.map((t) => [t.key, t.elementId]))
  const el = (k) => byKey.get(k) || null
  const keys = (path?.keys || []).filter((k) => el(k))
  if (!keys.length) return out
  const sib = new Map()
  for (const [a, b] of path.parallel || []) if (el(a) && el(b)) { sib.set(a, b); sib.set(b, a) }
  const pairs = []
  for (let i = 0; i + 1 < keys.length; i++) {
    const a = keys[i], b = keys[i + 1]
    if (sib.get(a) === b) continue
    pairs.push([el(a), el(b)])
    if (sib.has(b)) pairs.push([el(a), el(sib.get(b))])
    if (sib.has(a)) pairs.push([el(sib.get(a)), el(b)])
  }
  const first = keys[0], last = keys.at(-1)
  for (const s of elements.filter((e) => typeEnds(e, 'StartEvent'))) {
    pairs.push([s.id, el(first)])
    if (sib.has(first)) pairs.push([s.id, el(sib.get(first))])
  }
  for (const e of elements.filter((x) => typeEnds(x, 'EndEvent'))) {
    pairs.push([el(last), e.id])
    if (sib.has(last)) pairs.push([el(sib.get(last)), e.id])
  }
  const g = graphOf(elements)
  for (const [a, b] of pairs) for (const f of routes(g, a, b)) out.add(f)
  return out
}

export const TAG_AT = { bottom: -5, left: 2 }
// heat (flowHeat) → what BpmnView paints: markers {elementId: 'fl-bott' …} (the steps; the usual way's flows 'fl-path', the other flows
// 'fl-cool' — the map's hot · cool ways), badges {elementId: {chips, compact, kind, testid, title}} (the map's tag first, then the usual
// time), titles {elementId: text} (hover), heat {elementId: {v, tone}} (the contour-like bands drawn under the steps)
export function flowOnBpmn(heat, { tasks = [], elements = [] } = {}) {
  const markers = {}, badges = {}, titles = {}, glows = {}
  if (!heat) return { markers, badges, titles, heat: glows, flows: new Set() }
  const byKey = new Map(tasks.map((t) => [t.key, t.elementId]))
  for (const [key, s] of heat.steps || []) {
    const id = byKey.get(key)
    if (!id) continue
    markers[id] = `fl-${s.mark}`
    titles[id] = s.title
    if (s.glow) glows[id] = s.glow
    const chips = []
    if (s.badge) chips.push({ text: s.badge.text, kind: `fl-${s.badge.kind}` })
    if (s.time) chips.push({ text: s.time, kind: 'fl-time' })
    // zoomed far out (a long flow fitted to the box): the tag alone, and no time. Under the step (as the improve page's HeatBpmn puts its
    // path badges): a lane's own chips run along its top from the left — a step near the lane's head would have its tag under them
    if (chips.length) badges[id] = { chips, compact: s.badge ? [chips[0]] : [], kind: s.badge?.kind || 'time', testid: 'bpmn-flow-badge', title: s.title, position: TAG_AT }
  }
  const flows = pathFlows(heat.path, { tasks, elements })
  if (flows.size) for (const f of elements.filter(isFlow)) markers[f.id] = flows.has(f.id) ? 'fl-path' : 'fl-cool'
  return { markers, badges, titles, heat: glows, flows }
}

// 휴대폰의 레인 목록: 단계 단추 하나에 붙일 칠 · 열(glow — 단추 바탕의 띠) · 짧은 꼬리표(지도의 꼬리표 그대로, 없으면 보통 시간)
export function stepChip(heat, key) {
  const s = heat?.steps?.get?.(key)
  if (!s) return null
  return { mark: s.mark, glow: s.glow || null, text: s.badge?.text || s.time || '', kind: s.badge?.kind || 'time', title: s.title }
}

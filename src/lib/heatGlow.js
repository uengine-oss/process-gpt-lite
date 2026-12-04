// 열지도의 색 — 등고선처럼 번지는 동심 색 띠. 개선 화면의 BPMN(improve/HeatBpmn.vue, 2026-10-27 754d135c — process-gpt BottleneckAnalysis 의
// 열지도)이 단계마다 그리던 것을 한곳에 두고 함께 쓴다(2026-12-04 「기존의 히트맵은 등고선 같은 색상 스타일이었는데.. 그게 좀더 멋있었어..」):
// 값 v(0~1)가 클수록 가운데가 빨강 → 주황 → 노랑 → 연두 → 초록 → 투명으로 번지는 띠가 늘고, 더 넓게 · 더 부드럽게 퍼진다.
//   HeatBpmn — HTML 덧그림(overlay)의 CSS radial-gradient + blur (heatGradient · glowOf, 예전 그대로)
//   BpmnView — BPMN 탭의 병목 보기: 그림 아래 SVG 층에 같은 띠(paintHeatSvg — 단계 상자 · 글은 그 위에 그대로 읽힌다)
//   MapGraph — 지도의 병목 보기: 일 아래 SVG 에 같은 띠(heatSvgItems)
//   OntoBpmnTab — 휴대폰의 단계 단추 바탕(heatGradient), OntoFlowLegend — 범례의 띠(HEAT_RAMP)
// tone 'out' 은 바깥 대기(고객 등 — 우리 쪽 병목이 아님): 열의 색이 아닌 회색 띠

// [r, g, b, alpha] — the improve page's colours as they were
const RED = [234, 67, 53, 0.85], ORANGE = [251, 140, 0, 0.75], YELLOW = [251, 188, 4, 0.65], LIME = [156, 204, 101, 0.55], GREEN = [76, 175, 80, 0.45]
const CLEAR = [76, 175, 80, 0], GREY = [134, 142, 150, 0.42], GREY0 = [134, 142, 150, 0]
const rgba = ([r, g, b, a]) => `rgba(${r},${g},${b},${a})`

// 범례의 띠(적음 → 많음)
export const HEAT_RAMP = [GREEN, LIME, YELLOW, ORANGE, RED].map(rgba)

// [offset %, colour] — the improve page's five bands (v ≥ .8 has a red core, ≥ .6 orange, ≥ .4 yellow, ≥ .2 lime, else green only)
function bands(v, tone) {
  if (tone === 'out') return [[0, GREY], [100, GREY0]]
  if (v >= 0.8) return [[0, RED], [25, ORANGE], [45, YELLOW], [65, LIME], [80, GREEN], [100, CLEAR]]
  if (v >= 0.6) return [[0, ORANGE], [30, YELLOW], [55, LIME], [75, GREEN], [100, CLEAR]]
  if (v >= 0.4) return [[0, YELLOW], [40, LIME], [70, GREEN], [100, CLEAR]]
  if (v >= 0.2) return [[0, LIME], [50, GREEN], [100, CLEAR]]
  return [[0, GREEN], [100, CLEAR]]
}
// [offset %, 'rgba(…)'] — what the CSS gradient lists
export const heatStops = (v = 0, tone = 'heat') => bands(v, tone).map(([o, c]) => [o, rgba(c)])

// the band a value falls in (0 green … 4 red core) — a test or a recording reads it off data-level
export const heatLevel = (v = 0) => (v >= 0.8 ? 4 : v >= 0.6 ? 3 : v >= 0.4 ? 2 : v >= 0.2 ? 1 : 0)

// CSS (HeatBpmn's overlay, the phone's step buttons): `radial-gradient(ellipse at center, <rgba> 0%, …)` — the improve page's string as it was
export const heatGradient = (v = 0, tone = 'heat') => `radial-gradient(ellipse at center, ${heatStops(v, tone).map(([o, c]) => `${c} ${o}%`).join(', ')})`

// how far it spreads around the box and how soft its edge is (diagram units — the improve page's numbers)
export const glowOf = (v = 0) => ({ pad: 18 + v * 30, blur: 8 + v * 8 })

// SVG stops: stop-color and stop-opacity apart (an rgba() stop-color is not read the same everywhere)
export const svgStops = (v = 0, tone = 'heat') =>
  bands(v, tone).map(([o, [r, g, b, a]]) => ({ offset: `${o}%`, color: `rgb(${r},${g},${b})`, opacity: a }))
// CSS radial-gradient's ellipse at center reaches the box's corners (farthest-corner): in the box's own units that is r = √½
export const SVG_R = '70.71%'

// what an SVG draws for one step: the glow's box around the step's box (x, y its top left), its rounded corner, its blur and stops
export function heatSvgItem({ x, y, width, height, v = 0, tone = 'heat' }) {
  const { pad, blur } = glowOf(v)
  const w = width + pad * 2, h = height + pad * 2
  return { x: x - pad, y: y - pad, width: w, height: h, rx: Math.min(12 + pad, w / 2, h / 2), blur, stops: svgStops(v, tone), level: heatLevel(v), tone: tone || 'heat' }
}

const NS = 'http://www.w3.org/2000/svg'
function svgEl(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  return e
}
// draw the glows into an SVG group under the diagram (BpmnView's layer below its elements): items [{id, x, y, width, height, v, tone}];
// uid keeps this drawing's gradient · filter ids apart from another diagram's on the same page. Draws anew each time (a few dozen steps)
export function paintHeatSvg(group, items = [], uid = 'hg', testid = 'heat-glow') {
  while (group.firstChild) group.firstChild.remove()
  if (!items.length) return
  const defs = svgEl('defs')
  group.appendChild(defs)
  items.forEach((it, i) => {
    const g = heatSvgItem(it)
    const gid = `${uid}-g${i}`, fid = `${uid}-f${i}`
    const gr = svgEl('radialGradient', { id: gid, cx: '50%', cy: '50%', r: SVG_R })
    for (const s of g.stops) gr.appendChild(svgEl('stop', { offset: s.offset, 'stop-color': s.color, 'stop-opacity': s.opacity }))
    const f = svgEl('filter', { id: fid, x: '-50%', y: '-50%', width: '200%', height: '200%' })
    f.appendChild(svgEl('feGaussianBlur', { stdDeviation: g.blur }))
    defs.append(gr, f)
    group.appendChild(svgEl('rect', {
      x: g.x, y: g.y, width: g.width, height: g.height, rx: g.rx, fill: `url(#${gid})`, filter: `url(#${fid})`,
      'data-testid': testid, 'data-element': it.id, 'data-level': g.level, 'data-tone': g.tone, 'pointer-events': 'none',
    }))
  })
}

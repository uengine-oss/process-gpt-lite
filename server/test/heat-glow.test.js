// 열지도의 색(src/lib/heatGlow.js — 2026-12-04 「기존의 히트맵은 등고선 같은 색상 스타일이었는데.. 그게 좀더 멋있었어..」): 개선 화면의
// BPMN 열지도(improve/HeatBpmn.vue, 754d135c)가 그리던 등고선 같은 동심 색 띠를 한곳에 두고, 지도 · BPMN 탭 · 휴대폰이 같은 함수를 쓴다.
// 예전 HeatBpmn 의 gradient() 를 그대로 옮겨 두고 같은 문자열 · 같은 번짐인지 본다. Vue · DOM 없이.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { heatStops, heatGradient, heatLevel, glowOf, svgStops, heatSvgItem, HEAT_RAMP, SVG_R } from '../../src/lib/heatGlow.js'

// 754d135c src/components/improve/HeatBpmn.vue — gradient(i) as it was
function gradient754(i) {
  const red = 'rgba(234,67,53,.85)', orange = 'rgba(251,140,0,.75)', yellow = 'rgba(251,188,4,.65)', lime = 'rgba(156,204,101,.55)', green = 'rgba(76,175,80,.45)', t = 'rgba(76,175,80,0)'
  if (i >= 0.8) return `radial-gradient(ellipse at center, ${red} 0%, ${orange} 25%, ${yellow} 45%, ${lime} 65%, ${green} 80%, ${t} 100%)`
  if (i >= 0.6) return `radial-gradient(ellipse at center, ${orange} 0%, ${yellow} 30%, ${lime} 55%, ${green} 75%, ${t} 100%)`
  if (i >= 0.4) return `radial-gradient(ellipse at center, ${yellow} 0%, ${lime} 40%, ${green} 70%, ${t} 100%)`
  if (i >= 0.2) return `radial-gradient(ellipse at center, ${lime} 0%, ${green} 50%, ${t} 100%)`
  return `radial-gradient(ellipse at center, ${green} 0%, ${t} 100%)`
}
// the same colour written two ways ('.85' and '0.85')
const norm = (s) => s.replace(/,\.(\d)/g, ',0.$1')

test('개선 화면의 열지도와 같은 색 띠: 값마다 예전 gradient() 와 같은 CSS', () => {
  for (const v of [0, 0.1, 0.19, 0.2, 0.33, 0.4, 0.5, 0.59, 0.6, 0.79, 0.8, 0.95, 1]) assert.equal(heatGradient(v), norm(gradient754(v)), `v ${v}`)
})

test('띠의 수: 뜨거울수록 가운데에 빨강 → 주황 → 노랑 → 연두 → 초록이 늘고, 끝은 늘 투명', () => {
  assert.deepEqual([0, 0.2, 0.4, 0.6, 0.8].map((v) => heatStops(v).length), [2, 3, 4, 5, 6])
  assert.equal(heatStops(1)[0][1], 'rgba(234,67,53,0.85)', '가장 뜨거운 가운데는 빨강')
  assert.equal(heatStops(0.6)[0][1], 'rgba(251,140,0,0.75)', '그다음은 주황')
  assert.equal(heatStops(0)[0][1], 'rgba(76,175,80,0.45)', '식은 일은 초록만')
  for (const v of [0, 0.5, 1]) assert.deepEqual(heatStops(v).at(-1), [100, 'rgba(76,175,80,0)'])
  assert.deepEqual([0, 0.19, 0.2, 0.39, 0.4, 0.6, 0.79, 0.8, 1].map(heatLevel), [0, 0, 1, 1, 2, 3, 3, 4, 4])
})

test('바깥 대기(tone out): 열의 색이 아니라 회색 띠 하나', () => {
  assert.deepEqual(heatStops(0.9, 'out'), [[0, 'rgba(134,142,150,0.42)'], [100, 'rgba(134,142,150,0)']])
  assert.equal(heatGradient(0.9, 'out').includes('234,67,53'), false)
})

test('번짐: 개선 화면의 숫자 그대로 — 뜨거울수록 넓고(18 + 30v) 부드럽게(8 + 8v)', () => {
  assert.deepEqual(glowOf(0), { pad: 18, blur: 8 })
  assert.deepEqual(glowOf(1), { pad: 48, blur: 16 })
  assert.deepEqual(glowOf(0.5), { pad: 33, blur: 12 })
})

test('SVG 로 그릴 때(지도 · BPMN 탭): 같은 띠를 stop-color · stop-opacity 로 나눠, 상자 둘레로 번진 둥근 사각형', () => {
  assert.deepEqual(svgStops(1)[0], { offset: '0%', color: 'rgb(234,67,53)', opacity: 0.85 })
  assert.deepEqual(svgStops(0.3).map((s) => s.offset), heatStops(0.3).map(([o]) => `${o}%`))
  assert.equal(SVG_R, '70.71%', 'CSS 의 ellipse at center(가장 먼 모서리까지)와 같은 반지름')
  const g = heatSvgItem({ x: 100, y: 40, width: 120, height: 60, v: 1 })
  assert.deepEqual({ x: g.x, y: g.y, width: g.width, height: g.height, rx: g.rx, blur: g.blur, level: g.level, tone: g.tone },
    { x: 52, y: -8, width: 216, height: 156, rx: 60, blur: 16, level: 4, tone: 'heat' })
  assert.equal(heatSvgItem({ x: 0, y: 0, width: 10, height: 10, v: 0.5, tone: 'out' }).stops[0].color, 'rgb(134,142,150)')
})

test('범례의 띠: 초록 → 연두 → 노랑 → 주황 → 빨강(적음 → 많음)', () => {
  assert.deepEqual(HEAT_RAMP, ['rgba(76,175,80,0.45)', 'rgba(156,204,101,0.55)', 'rgba(251,188,4,0.65)', 'rgba(251,140,0,0.75)', 'rgba(234,67,53,0.85)'])
})

// 단색 배경(2026-12-03 사용자 요청 「배경화면 설정하는 기능에서 … 그냥 단색으로 여러 컬러픽커를 통해서 단색으로 설정할 수 있는 방법도 추가해줘」):
// 색의 밝기로 고르는 글자(테마) · 고른 테마가 씌우는 막 · 유리 패널 위의 글 · 기본 색 · 서버가 받는 색의 모양과 저장되는 값.
// 데이터베이스 없이. 저장 · 회사 스위치와의 관계는 background.integration.test.js 「I-BGC-01」, 화면의 상태는 backgroundColorStore.test.js.
//   cd server && node --test test/backgroundColor.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normHex, rgbOf, hexOf, luminance, contrast, themeFor, shownColor, glassOver, INK, VEIL, TARGET, PRESETS, DEFAULT_PICK,
} from '../../src/sky/solid.js'
import { cleanColor, colorPrefOf, activeColor, activePhoto, prefOf, PrefError } from '../lib/background/prefs.js'

// the colour cube in steps of 17 (16 levels a channel — 4,096 colours, the corners and the greys included)
const cube = () => {
  const out = []
  for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) out.push(hexOf([r, g, b]))
  return out
}
const VERY_LIGHT = ['#ffffff', '#f6f3ea', '#fffbe6', '#eef4ff']
const VERY_DARK = ['#000000', '#0b0d12', '#101820', '#1a0f14']
// mid colours: near where the two inks cross (luminance ≈ 0.18 — neither ink reaches 4.5 on all of them as they are)
const MID = ['#808080', '#767676', '#ff0000', '#d0021b', '#2e8b57', '#8a6fdf', '#c87533']

test('U-BGC-01 색의 모양: #rrggbb 만(대문자 · 앞뒤 공백은 고쳐 받음), #rgb · 이름 · 빈 값은 색이 아니다', () => {
  assert.equal(normHex('#ABCDEF'), '#abcdef')
  assert.equal(normHex(' #a1b2c3 '), '#a1b2c3')
  for (const bad of ['#abc', 'red', 'rgb(1,2,3)', '#abcdeg', '#abcdef0', '', null, undefined, 42, {}]) assert.equal(normHex(bad), null, String(bad))
  assert.deepEqual(rgbOf('#ff8000'), [255, 128, 0])
  assert.equal(hexOf([255, 128, 0]), '#ff8000')
  assert.equal(hexOf([300, -4, 127.6]), '#ff0080', '범위 밖은 자르고 반올림')
  // WCAG 2: white 1, black 0, white on black 21:1
  assert.equal(luminance([255, 255, 255]), 1)
  assert.equal(luminance([0, 0, 0]), 0)
  assert.equal(contrast([255, 255, 255], [0, 0, 0]), 21)
})

test('U-BGC-02 글자는 색의 밝기로: 아주 밝은 색은 낮 테마(어두운 글자), 아주 어두운 색은 밤 테마(밝은 글자), 중간은 더 잘 읽히는 쪽', () => {
  for (const c of VERY_LIGHT) assert.equal(themeFor(c), 'light', c)
  for (const c of VERY_DARK) assert.equal(themeFor(c), 'dark', c)
  // a bright yellow and a pure blue: the luminance, not the name (yellow is light, blue is dark)
  assert.equal(themeFor('#ffff00'), 'light')
  assert.equal(themeFor('#0000ff'), 'dark')
  // mid colours: whichever ink has the higher contrast
  for (const c of [...MID, ...cube()]) {
    const k = { light: contrast(rgbOf(c), INK.light), dark: contrast(rgbOf(c), INK.dark) }
    assert.equal(themeFor(c), k.light >= k.dark ? 'light' : 'dark', c)
  }
  // a colour that is not one: the picker's default
  assert.equal(themeFor('nope'), themeFor(DEFAULT_PICK))
})

test('U-BGC-03 「자동」: 색이 고른 테마의 글자가 그 색 위에서 4.5:1 이상 — 아주 밝은 · 어두운 색은 그대로, 중간 색만 조금 막을 씌운다', () => {
  for (const c of [...VERY_LIGHT, ...VERY_DARK]) {
    const s = shownColor(c, themeFor(c))
    assert.equal(s.veil, 0, c)
    assert.equal(s.color, c)
    assert.ok(s.contrast >= 7, `${c}: ${s.contrast}`)
  }
  let most = 0
  for (const c of [...MID, ...cube()]) {
    const t = themeFor(c)
    const s = shownColor(c, t)
    assert.ok(s.contrast >= TARGET, `${c} (${t}): ${s.contrast}`)
    assert.ok(contrast(rgbOf(s.color), INK[t]) >= TARGET, `${c}: the painted colour itself`)
    most = Math.max(most, s.veil)
  }
  // the chosen theme fits the colour: at most a light veil (the band where neither ink quite reaches 4.5)
  assert.ok(most > 0 && most <= 0.25, `the most veil in 「자동」: ${most}`)
})

test('U-BGC-04 직접 고른 테마(낮 · 밤): 테마는 그대로, 글자가 안 읽히는 색에는 그 테마의 바탕을 필요한 만큼만 씌운다', () => {
  for (const [theme, colours] of [['light', VERY_DARK], ['dark', VERY_LIGHT]]) {
    for (const c of colours) {
      const s = shownColor(c, theme)
      assert.ok(s.veil > 0.3 && s.veil < 0.8, `${c} in ${theme}: veil ${s.veil}`)
      assert.ok(s.contrast >= TARGET, `${c} in ${theme}: ${s.contrast}`)
      // the least veil that reads: one step less does not
      const less = hexOf(rgbOf(c).map((v, i) => Math.round(v * (1 - (s.veil - 0.01)) + VEIL[theme][i] * (s.veil - 0.01))))
      assert.ok(contrast(rgbOf(less), INK[theme]) < TARGET, `${c} in ${theme}: one step less still reads`)
    }
  }
  // drawn toward the theme: lighter for the light theme, darker for the dark theme
  assert.ok(luminance(rgbOf(shownColor('#0b0d12', 'light').color)) > luminance(rgbOf('#0b0d12')))
  assert.ok(luminance(rgbOf(shownColor('#f6f3ea', 'dark').color)) < luminance(rgbOf('#f6f3ea')))
  // a colour the theme already reads on is left as it is
  assert.equal(shownColor('#f6f3ea', 'light').veil, 0)
  assert.equal(shownColor('#0b0d12', 'dark').veil, 0)
  for (const c of cube()) for (const t of ['light', 'dark']) assert.ok(shownColor(c, t).contrast >= TARGET, `${c} in ${t}`)
})

test('U-BGC-05 유리 패널 위: 어떤 색 · 어떤 테마에서도 패널 글(잉크)은 9:1 넘게, 흐린 글(잉크 절반)은 기본 낮 하늘 위의 패널만큼', () => {
  // the default day sky at the top of the screen (sky/palette.js, the sun 25° up): what the panels already sit on every day
  const sky = glassOver('#4670ad', 'light')
  assert.ok(sky.secondary > 2.85 && sky.secondary < 2.95, `the day sky: ${sky.secondary}`)
  let worst = { ink: 99, secondary: 99 }
  for (const c of [...VERY_LIGHT, ...VERY_DARK, ...MID, ...cube()]) {
    for (const t of ['light', 'dark', themeFor(c)]) {
      const g = glassOver(shownColor(c, t).color, t)
      worst = { ink: Math.min(worst.ink, g.ink), secondary: Math.min(worst.secondary, g.secondary) }
    }
  }
  assert.ok(worst.ink >= 9, `panel ink: ${worst.ink}`)
  assert.ok(worst.secondary >= sky.secondary - 0.1, `secondary text: ${worst.secondary} (the day sky ${sky.secondary})`)
})

test('U-BGC-06 기본 색: 차분한 일곱 가지, 서로 다르고 이름이 있으며, 낮 · 밤 테마 쪽이 다 있고, 「자동」에서는 막 없이 그대로', () => {
  assert.ok(PRESETS.length >= 5 && PRESETS.length <= 8)
  assert.equal(new Set(PRESETS.map((p) => p.hex)).size, PRESETS.length)
  for (const p of PRESETS) {
    assert.equal(normHex(p.hex), p.hex)
    assert.ok(p.label && p.label.trim())
    const s = shownColor(p.hex, themeFor(p.hex))
    assert.equal(s.veil, 0, p.label)
    assert.ok(s.contrast >= 7, `${p.label}: ${s.contrast}`)
    // calm: not a loud colour (HSL saturation under 0.35)
    const [r, g, b] = rgbOf(p.hex).map((v) => v / 255)
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
    const sat = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1))
    assert.ok(sat < 0.35, `${p.label}: saturation ${sat.toFixed(2)}`)
  }
  const themes = new Set(PRESETS.map((p) => themeFor(p.hex)))
  assert.deepEqual([...themes].sort(), ['dark', 'light'])
  assert.equal(normHex(DEFAULT_PICK), DEFAULT_PICK)
})

test('U-BGC-07 서버가 받는 색: #rrggbb 만 저장({color, at}, 소문자), 그 밖은 PrefError(400) · 저장된 색은 사진이 아니다', () => {
  assert.equal(cleanColor('#3B4A5E'), '#3b4a5e')
  for (const bad of ['#abc', 'blue', '', null, undefined, 7, '#12345g', 'url(x)']) assert.throws(() => cleanColor(bad), (e) => e instanceof PrefError && e.status === 400, String(bad))
  const p = colorPrefOf({ color: '#EBE5D8' })
  assert.deepEqual(Object.keys(p).sort(), ['at', 'color'])
  assert.equal(p.color, '#ebe5d8')
  assert.ok(!Number.isNaN(Date.parse(p.at)))
  assert.equal(activeColor(p), '#ebe5d8')
  assert.equal(activePhoto(p, '2026-12-03'), null, '색은 사진이 아니다')
  assert.equal(activeColor(null), null)
  assert.equal(activeColor({ color: 'red' }), null)
  // a photo choice has no colour
  const photo = { id: 'commons:1', provider: 'commons', src: { 1920: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/x.jpg' }, license: 'CC0', title: 't' }
  assert.equal(activeColor(prefOf({ photo, keep: 'always', day: '2026-12-03' })), null)
})

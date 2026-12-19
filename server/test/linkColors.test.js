// 답 속 링크 글씨의 색 (change chat-link-contrast-dark — 2026-12-19 22:58 휴대폰, 밤 테마 · 밤하늘 사진 · 프로젝트 채팅: 「링크 글씨가
// 거의안보인다」; 스펙 markdown-rendering 「링크 글씨는 테마의 링크 색으로 — 어느 배경 위에서도 4.5:1」). Markdown 이 그린 링크에는 색이
// 없어서 브라우저 기본 #0000ee 로 그려졌다. 이제 링크는 src/styles/base.css 의 테마 토큰(--link · --link-visited · --link-hover)으로 그리고,
// 고정 색 위(문서 미리 보기의 흰 종이, ArtCraft 라이브 답의 어두운 상자)는 그 색의 가족(--link-on-light · --link-on-dark)을 쓴다.
// 여기서는 화면 없이 계산으로: 토큰 · 규칙이 있는지, 테마의 모든 유리(답 말풍선 · 패널) 위에서 — 그 아래가 사진 · 일러스트(가림막의 가장
// 얇은 곳) · 단색(테마가 까는 베일) · 하늘 어느 것이든 — 4.5:1 이 넘는지, 고정 색 위의 가족이 맞는지, 링크 색을 따로 칠하는 Markdown 이 없는지.
// 실제 화소는 e2e/tests/feature/chat-link-contrast.spec.js(F-CLC-01~05).
//   cd server && node --test test/linkColors.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { rgbOf, over, contrast, shownColor, hexOf } from '../../src/sky/solid.js'
import { SCRIM_LEAST } from '../../src/sky/illustrations.js'
import { computePalette } from '../../src/sky/palette.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.resolve(here, '../../src')
const CSS = fs.readFileSync(path.join(SRC, 'styles/base.css'), 'utf8')
const AA = 4.5

// ---------- the tokens, as base.css declares them (a theme's block over the base one; var() read through) ----------
const block = (sel) => {
  const i = CSS.indexOf(`${sel} {`)
  assert.ok(i >= 0, `${sel} block`)
  const body = CSS.slice(i, CSS.indexOf('\n}', i))
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}
const ROOT = block(':root')
const THEME = { dark: ROOT, light: { ...ROOT, ...block(':root[data-theme="light"]') } }
function token(theme, name, seen = 0) {
  const v = THEME[theme][name]
  assert.ok(v, `${theme} ${name}`)
  const ref = /^var\((--[\w-]+)\)$/.exec(v)
  return ref && seen < 5 ? token(theme, ref[1], seen + 1) : v
}
// '#rrggbb' → [r,g,b]; 'rgba(29 29 31 / .7)' → {rgb, a}
const colour = (v) => {
  if (/^#[0-9a-f]{6}$/i.test(v)) return { rgb: rgbOf(v.toLowerCase()), a: 1 }
  const m = /^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)(?:\s*[/,]\s*([\d.]+))?\)$/.exec(v)
  assert.ok(m, `colour ${v}`)
  return { rgb: [m[1], m[2], m[3]].map(Number), a: m[4] === undefined ? 1 : Number(m[4]) }
}
const lay = (under, v) => { const c = colour(v); return over(under, c.rgb, c.a) }
const KINDS = ['', '-visited', '-hover']
const family = (theme) => Object.fromEntries(KINDS.map((k) => [k || 'link', rgbOf(token(theme, `--link${k}`))]))

// ---------- what can be under a glass: every colour of the screen's backdrop ----------
const CUBE = []
for (let r = 0; r <= 255; r += 17) for (let g = 0; g <= 255; g += 17) for (let b = 0; b <= 255; b += 17) CUBE.push([r, g, b])
function backdrops(theme) {
  const out = []
  // a photo or an illustration: any colour, through the scrim where it is thinnest (sky/PhotoBackdrop.vue .scrim)
  for (const c of CUBE) out.push(over(c, SCRIM_LEAST[theme].rgb, SCRIM_LEAST[theme].a))
  // a solid colour: as this theme draws it (a veil of the theme's base where its ink would not read — sky/solid.js)
  for (const c of CUBE) out.push(rgbOf(shownColor(hexOf(c), theme).color))
  // the sky: the colours the palette draws at the hours this theme shows (「자동」 follows the sun; a chosen theme draws its own sky —
  // stores/sky.js shownSun: a light theme at night a morning sky at 20°, a dark theme by day a night sky at −14°)
  for (let alt = -30; alt <= 90; alt += 1) {
    for (const cloudCover of [0, 60, 100]) for (const weatherCode of [0, 3, 61, 71]) {
      const p = computePalette({ altitude: alt, cloudCover, weatherCode, moon: 0.5 })
      if ((theme === 'light') !== p.isDay) continue
      for (const c of [p.zenith, p.horizon, p.cloud]) out.push(c.map((v) => v * 255))
    }
  }
  return out
}
// the glass an answer or a document sits on (Message.vue .bubble · .doc, FormCard, LinkCard: --bubble-agent-bg; panels and sheets:
// .glass --regular-bg), and what a part of it lays on top (a document's inner page --cell-bg, a teammate's answer · a step's result --field-bg)
const GLASSES = ['--bubble-agent-bg', '--regular-bg']
const TOPS = [null, '--cell-bg', '--field-bg']

test('LCD-U01 토큰: 두 가족(--link-on-dark · --link-on-light)과 세 가지(기본 · 방문 · 마우스 올림), 테마가 자기 가족을 --link 으로', () => {
  for (const fam of ['dark', 'light']) for (const k of KINDS) assert.match(ROOT[`--link-on-${fam}${k}`] || '', /^#[0-9a-f]{6}$/i, `--link-on-${fam}${k}`)
  for (const k of KINDS) {
    assert.equal(THEME.dark[`--link${k}`], `var(--link-on-dark${k})`)
    assert.equal(THEME.light[`--link${k}`], `var(--link-on-light${k})`)
  }
})

test('LCD-U02 테마의 링크 색은 모든 유리 위에서 4.5:1 이상 — 그 아래가 사진 · 일러스트 · 단색 · 하늘 어느 것이든', () => {
  for (const theme of ['dark', 'light']) {
    const f = family(theme)
    const under = backdrops(theme)
    const low = {}
    for (const g of GLASSES) for (const t of TOPS) {
      for (const b of under) {
        let s = lay(b, token(theme, g))
        if (t) s = lay(s, token(theme, t))
        for (const [k, c] of Object.entries(f)) {
          const r = contrast(c, s)
          const key = `${k} on ${g}${t ? `+${t}` : ''}`
          if (!low[key] || r < low[key].r) low[key] = { r, at: hexOf(s) }
        }
      }
    }
    for (const [key, { r, at }] of Object.entries(low)) assert.ok(r >= AA, `${theme} ${key}: ${r.toFixed(2)} on ${at}`)
  }
})

test('LCD-U03 방문한 링크는 다른 색(눈에 띄게), 마우스 올림은 기본보다 더 또렷하게', () => {
  for (const theme of ['dark', 'light']) {
    const f = family(theme)
    assert.ok(Math.hypot(...f.link.map((v, i) => v - f['-visited'][i])) > 40, `${theme} visited vs link`)
    // the hover colour moves away from the glass (lighter on the dark glass, darker on the light one)
    const glass = colour(token(theme, '--bubble-agent-bg')).rgb
    assert.ok(contrast(f['-hover'], glass) > contrast(f.link, glass), `${theme} hover`)
  }
})

test('LCD-U04 규칙: 모든 링크의 기본 색 · 방문 · 마우스 올림(밑줄 2px) · 키보드 포커스(링크 색 2px 테두리) — 0 특이성이라 제 색을 가진 곳이 이긴다', () => {
  const rule = (sel) => {
    const i = CSS.indexOf(`${sel} {`)
    assert.ok(i >= 0, sel)
    return CSS.slice(i, CSS.indexOf('}', i))
  }
  assert.match(rule(':where(a:any-link)'), /color:\s*var\(--link\)/)
  assert.match(rule(':where(a:visited)'), /color:\s*var\(--link-visited\)/)
  const hover = rule(':where(a:any-link:hover)')
  assert.match(hover, /color:\s*var\(--link-hover\)/)
  assert.match(hover, /text-decoration-thickness:\s*2px/)
  assert.match(rule(':where(a:any-link:focus-visible)'), /outline:\s*2px solid var\(--link\)/)
  // (the visited rule after the plain one, the hover after both: a visited link under the pointer takes the hover colour)
  assert.ok(CSS.indexOf(':where(a:any-link) {') < CSS.indexOf(':where(a:visited) {'))
  assert.ok(CSS.indexOf(':where(a:visited) {') < CSS.indexOf(':where(a:any-link:hover) {'))
})

// a surface drawn in fixed colours, whatever the theme: the family of its own colour, and its links read on it
const vue = (f) => fs.readFileSync(path.join(SRC, f), 'utf8')
const famOf = (css, sel) => {
  const i = css.indexOf(`${sel} {`)
  assert.ok(i >= 0, sel)
  const body = css.slice(i, css.indexOf('}', i))
  const fams = KINDS.map((k) => new RegExp(`--link${k}:\\s*var\\(--link-on-(dark|light)${k}\\)`).exec(body)?.[1])
  assert.ok(fams.every((x) => x && x === fams[0]), `${sel}: all three of one family — ${fams}`)
  return fams[0]
}
test('LCD-U05 고정 색 위: 문서 미리 보기의 흰 종이는 밝은 가족, 작업실의 어두운 보기와 ArtCraft 라이브 답은 어두운 가족 — 4.5:1 이상', () => {
  const fv = vue('components/files/FileView.vue')
  const craft = vue('components/CraftLiveOverlay.vue')
  for (const [css, sel, paper, name] of [
    [fv, '.fv', ['#ffffff'], 'document preview (white paper)'],
    [fv, '.fv.dark', ['#1b1d24'], 'workroom dark view'],
    // (a 96 % box: over black and over white)
    [craft, '.reply', [hexOf(over([0, 0, 0], [34, 38, 48], 0.96)), hexOf(over([255, 255, 255], [34, 38, 48], 0.96))], 'ArtCraft live answer'],
  ]) {
    const fam = famOf(css, sel)
    for (const k of KINDS) for (const p of paper) {
      const r = contrast(rgbOf(ROOT[`--link-on-${fam}${k}`]), rgbOf(p))
      assert.ok(r >= AA, `${name} ${k || 'link'} on ${p}: ${r.toFixed(2)}`)
    }
  }
})

test('LCD-U06 Markdown 을 그리는 곳은 링크 색을 따로 칠하지 않는다(테마 토큰 · inherit 만) — 한 곳이 다른 색을 쓰면 그 배경에서 다시 안 보인다', () => {
  const files = []
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'lib') walk(p) } else if (p.endsWith('.vue')) files.push(p) } }
  walk(path.join(SRC, 'components')); walk(path.join(SRC, 'views'))
  const bad = []
  for (const f of files) {
    const css = fs.readFileSync(f, 'utf8').split('<style').slice(1).join('\n')
    // a rule on the links inside v-html that sets a colour: :deep(a …) in a scoped block, or a Markdown host's links written plainly
    // (.md a · .mdv a — an unscoped block reaches v-html too)
    for (const m of css.matchAll(/([^{}]*(?::deep\(a[\s:)]|\.(?:md|mdv)\b[^{},]*\sa\b)[^{}]*)\{([^}]*)\}/g)) {
      const c = /(?:^|;)\s*color:\s*([^;]+)/.exec(m[2])?.[1]?.trim()
      if (c && !/^(var\(--link(-visited|-hover)?\)|inherit|currentColor)$/.test(c)) bad.push(`${path.relative(SRC, f)}: ${m[1].trim()} { color: ${c} }`)
    }
  }
  assert.deepEqual(bad, [])
})

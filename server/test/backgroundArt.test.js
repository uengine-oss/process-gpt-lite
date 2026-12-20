// 일러스트 배경(change theme-ai-illustration-backgrounds, 2026-12-19 사용자: 「지금 이 설명 영상의 배경 그림이 너무 좋다. (아마 그려넣은듯한
// 일러스트) 이 ai로 그려넣은 이미지도 테마에서 선택할 수 있게해줘.」) — 그림 목록 · 낮 · 밤 그림 · 그 영상의 그림과 같은지 · 그림 위의 글(WCAG AA) ·
// 서버가 받는 값 · 창의 색. 데이터베이스 없이. 저장 · 회사 스위치는 background.integration.test.js 「I-ART-01」, 화면의 상태는
// backgroundArtStore.test.js.
//   cd server && node --test test/backgroundArt.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ILLUSTRATIONS, artOf, activeArt, artSvg, artSrc, artTop, sizeFor, SIZES, SCRIM_LEAST } from '../../src/sky/illustrations.js'
import { rgbOf, hexOf, over, contrast, INK, GLASS, TARGET } from '../../src/sky/solid.js'
import { ILLUSTRATION_IDS } from '../lib/background/illustrations.js'
import { cleanArt, artPrefOf, activeArt as serverActiveArt, activePhoto, activeColor, PrefError } from '../lib/background/prefs.js'
import { windowColorOf, topColor, SCRIM_TOP } from '../../src/appWindow.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const THEMES = ['light', 'dark']

// ---------- every colour a picture can put on the screen, read from its SVG ----------
// opaque: the fills without an opacity, and the gradients sampled every 5% between their stops (sRGB, as the browser mixes them);
// translucent fills (stars · glows · clouds · windows): over every opaque colour drawn before them (anywhere — not only where they sit), and
// once more over those (a sun's disc on its glow) — more pairs than the picture has, so the check can only be stricter than the screen. One
// exception, measured not assumed: a run of circles of one colour that do not touch one another (the video's star lattice) is not laid over
// itself, and two circles (a firefly, a star) only over each other where they touch. (The gradients count as drawn first: they are the skies and seas the rest is drawn on.)
const hex6 = (c) => (/^#[0-9a-f]{3}$/i.test(c) ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c).toLowerCase()
function colours(svgText) {
  const opaque = []
  const runs = [] // translucent elements in runs of the same tag and colour: {tag, fill, items: [{rgb, op, circle, under}]}
  let n = 0 // translucent elements so far (an element's place in the drawing order among them)
  let stops = null
  for (const m of svgText.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
    const [, close, tag, rest] = m
    const a = Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1], x[2]]))
    if (tag === 'linearGradient') {
      if (close) {
        for (let i = 0; i + 1 < stops.length; i++) for (let k = 0; k <= 20; k++) opaque.push(over(rgbOf(stops[i]), rgbOf(stops[i + 1]), k / 20))
        stops = null
      } else stops = []
      continue
    }
    if (tag === 'stop') { stops.push(hex6(a['stop-color'])); continue }
    const fill = a.fill && hex6(a.fill)
    if (!fill || !/^#[0-9a-f]{6}$/.test(fill)) continue
    const op = a['fill-opacity'] === undefined ? 1 : Number(a['fill-opacity'])
    const last = runs[runs.length - 1]
    // (an opaque shape between two runs ends the run)
    if (op >= 1) { opaque.push(rgbOf(fill)); if (last) last.open = false; continue }
    // under: how many opaque colours were drawn before it; seq: its place among the translucent ones
    const item = { rgb: rgbOf(fill), op, circle: tag === 'circle' ? [a.cx, a.cy, a.r].map(Number) : null, under: opaque.length, seq: n++ }
    if (last && last.tag === tag && last.fill === fill && last.open) last.items.push(item)
    else runs.push({ tag, fill, items: [item], open: true })
  }
  for (const r of runs) {
    const cs = r.items.map((i) => i.circle)
    r.disjoint = cs.every(Boolean) && cs.every((p, i) => cs.every((q, k) => k <= i || Math.hypot(p[0] - q[0], p[1] - q[1]) > p[2] + q[2]))
  }
  const touch = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= p[2] + q[2]
  const once = runs.flatMap((r, ri) => r.items.flatMap((t) => opaque.slice(0, t.under).map((b) => ({ rgb: over(b, t.rgb, t.op), run: ri, seq: t.seq, circle: t.circle }))))
  // (two circles — a firefly and a star — only where they really touch)
  const twice = runs.flatMap((r, ri) => r.items.flatMap((t) => once.filter((b) => b.seq < t.seq && (b.run !== ri || !r.disjoint) && (!t.circle || !b.circle || touch(t.circle, b.circle)))
    .map((b) => over(b.rgb, t.rgb, t.op))))
  return { opaque, runs, all: [...opaque, ...once.map((b) => b.rgb), ...twice] }
}
// the colour seen under the scrim at its thinnest, the ink's contrast on it, and on the theme's glass over it
function worst(svgText, t) {
  let ink = Infinity, glass = Infinity, at = null
  for (const c of colours(svgText).all) {
    const shown = over(c, SCRIM_LEAST[t].rgb, SCRIM_LEAST[t].a)
    const k = contrast(shown, INK[t])
    if (k < ink) { ink = k; at = hexOf(c) }
    glass = Math.min(glass, contrast(over(shown, GLASS[t].rgb, GLASS[t].a), INK[t]))
  }
  return { ink, glass, at }
}

test('U-ART-01 그림 목록: 넷(능선 · 바다 · 숲 · 도시), 저마다 낮 · 밤 그림 한 쌍 · 위쪽 색 · 서버가 아는 이름과 같다', () => {
  assert.deepEqual(ILLUSTRATIONS.map((a) => a.id), ['ridge', 'coast', 'forest', 'city'])
  assert.deepEqual(ILLUSTRATIONS.map((a) => a.label), ['능선', '바다', '숲', '도시'])
  assert.deepEqual(ILLUSTRATION_IDS, ILLUSTRATIONS.map((a) => a.id), '서버 lib/background/illustrations.js 의 이름과 화면의 이름이 같다')
  for (const a of ILLUSTRATIONS) {
    for (const t of THEMES) {
      const [w, h] = SIZES.wide
      const s = artSvg(a.id, t, w, h)
      assert.match(s, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1920" height="1280" viewBox="0 0 1920 1280"/, `${a.id} ${t}`)
      assert.ok(s.endsWith('</svg>'))
      assert.ok(!/NaN|undefined|Infinity/.test(s), `${a.id} ${t}: 숫자가 아닌 값 없음`)
      // nothing fetched: no address, no script, no external reference — shapes and colours only
      assert.ok(!/https?:|<script|<image|xlink:href|href=/.test(s.replace('http://www.w3.org/2000/svg', '')), `${a.id} ${t}: 바깥 주소 · 스크립트 없음`)
      assert.match(artTop(a.id, t), /^#[0-9a-f]{6}$/)
      // the top colour is the sky's first stop (the window's colour matches the picture)
      assert.ok(s.includes(`stop-color="${artTop(a.id, t)}"`), `${a.id} ${t}: 위쪽 색 = 하늘의 첫 색`)
    }
    assert.notEqual(artSvg(a.id, 'light', 400, 300), artSvg(a.id, 'dark', 400, 300), `${a.id}: 낮과 밤은 다른 그림`)
  }
  assert.equal(artOf('nope'), null)
  assert.equal(artSvg('nope', 'dark', 10, 10), '')
})

test('U-ART-02 그림 위의 글은 WCAG AA: 그림이 쓰는 모든 색이 가림막의 가장 옅은 곳에서도 그 테마 글자와 4.5:1 넘게, 유리 위 글은 7:1 넘게 (넓은 창 · 휴대폰 · 칸)', () => {
  const seen = []
  for (const a of ILLUSTRATIONS) for (const t of THEMES) for (const size of Object.keys(SIZES)) {
    const [w, h] = SIZES[size]
    const r = worst(artSvg(a.id, t, w, h), t)
    assert.ok(r.ink >= TARGET, `${a.id} ${t} ${size}: 글자 대비 ${r.ink.toFixed(2)} (${r.at})`)
    assert.ok(r.glass >= 7, `${a.id} ${t} ${size}: 유리 위 ${r.glass.toFixed(2)}`)
    if (size === 'wide') seen.push(`${a.id}:${t} ${r.ink.toFixed(2)}`)
  }
  // (the numbers in the record — the lowest is the night ridge's brightest star)
  console.log(`  가장 낮은 글자 대비: ${seen.join(' · ')}`)
})

test('U-ART-03 가림막의 가장 옅은 곳(SCRIM_LEAST)은 PhotoBackdrop.vue 의 가림막과 같다 · 창 위쪽 가림막(SCRIM_TOP)보다 옅다', () => {
  const vue = fs.readFileSync(path.join(here, '../../src/sky/PhotoBackdrop.vue'), 'utf8')
  const dark = /\.scrim \{[^}]*background: linear-gradient\(([^;]+)\);/.exec(vue)[1]
  const light = /:root\[data-theme="light"\] \.scrim \{\s*background: linear-gradient\(([^;]+)\);/.exec(vue)[1]
  const alphas = (g) => [...g.matchAll(/rgba\((\d+) (\d+) (\d+) \/ (\.\d+)\)/g)].map((m) => ({ rgb: [m[1], m[2], m[3]].map(Number), a: Number(m[4]) }))
  for (const [t, g] of [['dark', dark], ['light', light]]) {
    const xs = alphas(g)
    assert.equal(xs.length, 4)
    assert.equal(Math.min(...xs.map((x) => x.a)), SCRIM_LEAST[t].a, `${t}: 가장 옅은 곳`)
    for (const x of xs) assert.deepEqual(x.rgb, SCRIM_LEAST[t].rgb)
    assert.ok(SCRIM_TOP[t].a > SCRIM_LEAST[t].a)
  }
})

test('U-ART-04 밤의 「능선」은 그 영상의 그림이다: e2e/lib/docScroll.js 의 밤 사진(별 하늘 · 두 겹 산)과 하늘 · 산의 색과 모양 · 별의 자리가 같고, 별만 조금 흐리다', () => {
  // the video's picture as the test drew it (e2e/lib/docScroll.js nightPhoto, 2026-12-19): read from that file and drawn here
  const src = fs.readFileSync(path.join(here, '../../e2e/lib/docScroll.js'), 'utf8')
  const body = /const nightPhoto = \(w, h\) => \{([\s\S]*?)\n\}/.exec(src)[1]
  const nightPhoto = new Function('w', 'h', body)
  const [w, h] = SIZES.wide
  const theirs = nightPhoto(w, h)
  const mine = artSvg('ridge', 'dark', w, h)
  const stops = (s) => [...s.matchAll(/stop-color="(#[0-9a-f]{6})"/g)].map((m) => m[1])
  assert.deepEqual(stops(mine), stops(theirs), '하늘: #070b1d → #26315c')
  const paths = (s) => [...s.matchAll(/<path d="([^"]+)" fill="(#[0-9a-f]{6})"/g)].map((m) => ({ d: m[1].match(/-?\d+(\.\d+)?/g).map(Number), fill: m[2] }))
  const [a, b] = [paths(mine), paths(theirs)]
  assert.deepEqual(a.map((p) => p.fill), b.map((p) => p.fill), '산: #141a30 · #0b0f1f')
  a.forEach((p, i) => p.d.forEach((v, k) => assert.ok(Math.abs(v - b[i].d[k]) < 0.06, `산 ${i} 의 ${k} 번째 수`)))
  const stars = (s) => [...s.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="#fff(?:fff)?" fill-opacity="([\d.]+)"/g)].map((m) => m.slice(1).map(Number))
  const [x, y] = [stars(mine), stars(theirs)]
  assert.equal(x.length, 140)
  assert.equal(x.length, y.length)
  x.forEach((s, i) => { for (const k of [0, 1, 2]) assert.ok(Math.abs(s[k] - y[i][k]) < 0.06, `별 ${i}`) })
  // the only change: the brightest stars are dimmer (0.79 → 0.55), so a title over one still reads (U-ART-02)
  assert.ok(Math.max(...y.map((s) => s[3])) > 0.75)
  assert.ok(Math.max(...x.map((s) => s[3])) <= 0.55)
  assert.ok(worst(theirs, 'dark').ink < TARGET, '그대로의 별은 가림막을 지나도 4.5:1 에 못 미친다(그래서 흐리게)')
})

test('U-ART-05 그리는 크기: 넓은 창은 3:2(1920×1280), 휴대폰처럼 좁고 긴 창은 세로 그림, 칸은 작은 그림 — 같은 크기는 한 번만 그린다', () => {
  assert.equal(sizeFor(1280, 720), 'wide')
  assert.equal(sizeFor(1728, 998), 'wide')
  assert.equal(sizeFor(955, 720), 'wide')
  assert.equal(sizeFor(390, 844), 'tall')
  assert.equal(sizeFor(768, 1024), 'tall')
  assert.equal(sizeFor(0, 0), 'wide')
  const s = artSrc('coast', 'light', 'tall')
  assert.match(s, /^data:image\/svg\+xml;charset=utf-8,%3Csvg/)
  assert.ok(decodeURIComponent(s.split(',')[1]).includes('width="1080" height="1920"'))
  assert.equal(artSrc('coast', 'light', 'tall'), s, '같은 것')
  assert.ok(decodeURIComponent(artSrc('ridge', 'dark', 'tile').split(',')[1]).includes('width="184" height="124"'))
  // a tile still has stars (as many as the area needs, never fewer than a dozen)
  assert.ok((decodeURIComponent(artSrc('ridge', 'dark', 'tile')).match(/<circle/g) || []).length >= 12)
  assert.equal(artSrc('nope', 'dark'), '')
})

test('U-ART-06 서버가 받는 값: 목록에 있는 이름만({illustration, at}), 다른 값은 400 · 저장된 일러스트는 사진 · 단색이 아니다', () => {
  for (const id of ILLUSTRATION_IDS) assert.equal(cleanArt(id), id)
  for (const bad of ['Ridge', 'ridge ', 'sky', '', null, undefined, 12, {}, ['ridge'], '../ridge']) {
    assert.throws(() => cleanArt(bad), (e) => e instanceof PrefError && e.status === 400, String(bad))
  }
  const p = artPrefOf({ illustration: 'forest' })
  assert.deepEqual(Object.keys(p).sort(), ['at', 'illustration'])
  assert.equal(p.illustration, 'forest')
  assert.ok(!Number.isNaN(Date.parse(p.at)))
  assert.equal(serverActiveArt(p), 'forest')
  assert.equal(activeArt(p), 'forest', '화면도 같은 규칙')
  assert.equal(activePhoto(p, '2026-12-19'), null)
  assert.equal(activeColor(p), null)
  // an id this app does not have (an older or newer app's): none — the sky
  for (const pref of [{ illustration: 'aurora' }, { illustration: 3 }, { color: '#112233' }, null]) {
    assert.equal(serverActiveArt(pref), null)
    assert.equal(activeArt(pref), null)
  }
})

test('U-ART-07 창의 색(설치 앱 · 데스크톱 앱의 위쪽 띠): 일러스트면 그 테마 그림의 위쪽 색에 가림막 · 로그인 화면은 하늘', () => {
  const me = { user: { id: 'u' } }
  const route = { matched: [{}], meta: {} }
  for (const t of THEMES) {
    const sky = { isDay: t === 'light', top: '#123456' }
    const want = hexOf(over(rgbOf(artTop('coast', t)), SCRIM_TOP[t].rgb, SCRIM_TOP[t].a))
    assert.equal(windowColorOf({ me, route, bg: { art: 'coast', photo: null, color: null }, sky }), want, t)
    assert.equal(topColor({ photo: { color: artTop('coast', t) }, theme: t }), want)
  }
  // signed out (the sign-in page): the sky's own top
  assert.equal(windowColorOf({ me: null, route, bg: { art: 'coast' }, sky: { isDay: false, top: '#123456' } }), '#123456')
  assert.equal(windowColorOf({ me, route: { matched: [{}], meta: { public: true } }, bg: { art: 'coast' }, sky: { isDay: false, top: '#123456' } }), '#123456')
})

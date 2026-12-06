// 설치 앱 창도 앱 배경이 제목 줄까지(2026-12-05 사용자 「일렉트론 버전에서 저 타이틀바가 붙는것은 언제부터인가? 전체 배경으로 깔렸던 원래대로
// 원복하라.」 — 붙인 화면은 Chrome 의 설치 앱 창이었다): src/appWindow.js 의 판단 — 창 단추가 차지하는 자리, 단추 사이가 좁을 때,
// 창의 색(theme-color)이 화면 맨 위의 색을 따르는 규칙, 하늘 표본의 평균, 바뀐 것으로 칠 만큼의 차이. 브라우저 없이.
// 화면은 e2e/tests/feature/app-window.spec.js (F-AW-…), 변경 openspec/changes/app-window-full-background.
//   cd server && node --test test/appWindow.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { overlayInsets, rowFits, topColor, windowColorOf, near, averageColumns, setThemeColor, restoreThemeColor, watchWindowControls, SKY_TOP, SCRIM_TOP, MIN_ROW, COLOR_KEY } from '../../src/appWindow.js'
import { shownColor, hexOf, rgbOf, over } from '../../src/sky/solid.js'

test('U-AW-01 창 단추 자리: 제목 영역(단추 사이의 빈 곳)과 창 너비로 왼쪽 · 오른쪽 · 높이를 정수 px 로', () => {
  // macOS Chrome: 신호등(왼쪽) + ⋮ · 확장(오른쪽) — DevTools 가 그리는 모양 그대로(86 · 117 · 40)
  assert.deepEqual(overlayInsets({ x: 86, y: 0, width: 1280 - 86 - 117, height: 40 }, 1280), { left: 86, right: 117, height: 40, stack: false })
  // Windows: 왼쪽은 비고 오른쪽에 창 단추 + ⋮
  assert.deepEqual(overlayInsets({ x: 0, y: 0, width: 1025, height: 33 }, 1280), { left: 0, right: 255, height: 33, stack: false })
  // 소수 px 는 반올림, 음수는 0
  assert.deepEqual(overlayInsets({ x: 85.6, y: 0, width: 1077.2, height: 39.5 }, 1280), { left: 86, right: 117, height: 40, stack: false })
  assert.deepEqual(overlayInsets({ x: -3, y: 0, width: 1300, height: 32 }, 1280), { left: 0, right: 0, height: 32, stack: false })
})

test('U-AW-02 오버레이가 없으면(제목 줄을 보임 · 전체 화면 · 설치 안 함) 자리도 없다', () => {
  for (const bad of [null, undefined, {}, { x: 0, y: 0, width: 0, height: 0 }, { x: NaN, y: 0, width: 10, height: 30 }, { x: 0, y: 0, width: 100, height: -1 }]) {
    assert.equal(overlayInsets(bad, 1280), null, JSON.stringify(bad))
  }
  assert.equal(overlayInsets({ x: 86, y: 0, width: 900, height: 40 }, 0), null, '창 너비가 없으면 없음')
})

test('U-AW-03 단추 사이가 휴대폰 배치의 위 메뉴 줄을 담기에 좁으면(MIN_ROW 미만) 화면을 단추 아래로 내린다(stack) — 경계 포함', () => {
  const at = (free) => overlayInsets({ x: 86, y: 0, width: free, height: 40 }, 86 + free + 117)
  assert.equal(MIN_ROW, 300)
  assert.equal(at(MIN_ROW - 1).stack, true, '바로 아래')
  assert.equal(at(MIN_ROW).stack, false, '경계')
  assert.equal(at(MIN_ROW + 1).stack, false, '바로 위')
  // 휴대폰 너비(390)의 창: 신호등 86 + 오른쪽 117 → 빈 곳 187 → 내린다
  assert.equal(overlayInsets({ x: 86, y: 0, width: 187, height: 40 }, 390).stack, true)
  // 오른쪽 아이콘이 많은 창(열쇠 · 돋보기 · 퍼즐 · ⋮ ≈ 200): 520 너비면 빈 곳 234 → 내린다, 600 이면 314 → 옆으로 비킨다
  assert.equal(overlayInsets({ x: 86, y: 0, width: 520 - 86 - 200, height: 40 }, 520).stack, true)
  assert.equal(overlayInsets({ x: 86, y: 0, width: 600 - 86 - 200, height: 40 }, 600).stack, false)
})

test('U-AW-04 창의 색: 고른 단색은 그 테마가 그리는 색 그대로', () => {
  for (const c of ['#b7c6b2', '#ebe5d8', '#1c2438', '#808080']) {
    for (const theme of ['light', 'dark']) {
      assert.equal(topColor({ solid: c, sky: '#123456', theme }), shownColor(c, theme).color, `${c} ${theme}`)
    }
  }
  // 「자동」이 고른 테마: 세이지(연두)는 밝은 테마 — 막 없이 그 색
  assert.equal(topColor({ solid: '#b7c6b2', theme: 'light' }), '#b7c6b2')
})

test('U-AW-05 창의 색: 사진은 그 색 위에 테마의 맨 위 막(scrim)을 씌운 색, 사진 색이 없으면 하늘', () => {
  const p = { color: '#88aa44' }
  assert.equal(topColor({ photo: p, theme: 'dark' }), hexOf(over(rgbOf('#88aa44'), SCRIM_TOP.dark.rgb, SCRIM_TOP.dark.a)))
  assert.equal(topColor({ photo: p, theme: 'light' }), hexOf(over(rgbOf('#88aa44'), SCRIM_TOP.light.rgb, SCRIM_TOP.light.a)))
  // 사진이 단색보다 앞선다(사진을 고르면 단색은 꺼진다 — 둘 다 오면 사진)
  assert.equal(topColor({ photo: p, solid: '#ff0000', theme: 'dark' }), topColor({ photo: p, theme: 'dark' }))
  assert.equal(topColor({ photo: { id: 'x' }, sky: '#1b2139', theme: 'dark' }), '#1b2139')
})

test('U-AW-06 창의 색: 하늘은 그려진 맨 위의 표본, 아직 없으면 테마의 하늘 맨 위(데스크톱 앱과 같은 값)', () => {
  assert.equal(topColor({ sky: '#1B2139', theme: 'dark' }), '#1b2139')
  assert.equal(topColor({ theme: 'dark' }), SKY_TOP.dark)
  assert.equal(topColor({ theme: 'light' }), SKY_TOP.light)
  assert.equal(topColor({ sky: 'blue', theme: 'light' }), SKY_TOP.light, '색 모양이 아니면 기본값')
  assert.equal(topColor({}), SKY_TOP.dark)
  assert.deepEqual(SKY_TOP, { dark: '#0a0f24', light: '#4670ad' })
})

test('U-AW-07 화면에 보이는 것만: 로그인 전 · 공개 화면은 고른 사진 · 단색이 아니라 하늘', () => {
  const bg = { photo: null, color: '#b7c6b2' }
  const sky = { top: '#2a3a5a', isDay: true }
  const route = { matched: [{}], meta: {} }
  assert.equal(windowColorOf({ me: { user: { id: 'u' } }, route, bg, sky }), '#b7c6b2')
  assert.equal(windowColorOf({ me: null, route, bg, sky }), '#2a3a5a', '로그인 전')
  assert.equal(windowColorOf({ me: { user: { id: 'u' } }, route: { matched: [{}], meta: { public: true } }, bg, sky }), '#2a3a5a', '공개 화면')
  assert.equal(windowColorOf({ me: { user: { id: 'u' } }, route: { matched: [], meta: {} }, bg, sky }), '#2a3a5a', '아직 경로 없음')
  assert.equal(windowColorOf({ me: { user: { id: 'u' } }, route, bg: { photo: null, color: null }, sky: { top: null, isDay: false } }), SKY_TOP.dark)
  assert.equal(windowColorOf(), SKY_TOP.dark)
})

test('U-AW-08 하늘 표본: 띠의 양 끝 칸만 평균(가운데의 해 · 달은 빼고)', () => {
  // 너비 10, 두 줄: 양 끝 두 칸은 (10,20,30) · (30,40,50), 가운데는 흰색
  const W = 10, rows = 2
  const px = new Uint8Array(W * rows * 4)
  for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4
    const c = x < 2 ? [10, 20, 30] : x >= 8 ? [30, 40, 50] : [255, 255, 255]
    px.set([...c, 255], i)
  }
  assert.equal(averageColumns(px, W, [[0, 2], [8, 10]]), hexOf([20, 30, 40]))
  assert.equal(averageColumns(px, W, [[-5, 1], [9, 99]]), hexOf([20, 30, 40]), '범위 밖은 자른다')
  assert.equal(averageColumns(px, W, [[3, 3]]), null, '빈 범위')
  assert.equal(averageColumns(new Uint8Array(0), W, [[0, 2]]), null)
})

test('U-AW-09 바뀐 것으로 칠 차이: 채널마다 3 이하면 같은 색(하늘이 매 순간 조금씩 흐르는 것으로 창 색을 바꾸지 않는다)', () => {
  assert.equal(near('#101010', '#131313'), true, '경계 3')
  assert.equal(near('#101010', '#141010'), false, '바로 위 4')
  assert.equal(near('#101010', '#0d1013'), true)
  assert.equal(near('#101010', null), false)
  assert.equal(near(null, null), true)
})

// a document with one <head> and its <meta> tags — enough of the DOM for setThemeColor
function fakeDoc(content = '#0a0f24') {
  const metas = []
  const mk = (attrs = {}) => ({ attrs: { ...attrs }, getAttribute(k) { return this.attrs[k] ?? null }, setAttribute(k, v) { this.attrs[k] = String(v) } })
  if (content) metas.push(mk({ name: 'theme-color', content }))
  return {
    metas,
    head: { appendChild: (m) => metas.push(m) },
    createElement: () => mk(),
    querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? metas.find((m) => m.attrs.name === 'theme-color') || null : null),
  }
}
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m } }

test('U-AW-10 theme-color: 바꾸고 기억해 두었다가 다음 시작에 먼저 되살린다(불러오는 동안 어두운 띠가 없게)', () => {
  const d = fakeDoc(), s = memStore()
  assert.equal(setThemeColor('#B7C6B2', d, s), true)
  assert.equal(d.metas[0].attrs.content, '#b7c6b2')
  assert.equal(s.getItem(COLOR_KEY), '#b7c6b2')
  assert.equal(setThemeColor('#b7c6b2', d, s), false, '같은 색은 다시 쓰지 않는다')
  assert.equal(setThemeColor('green', d, s), false, '색 모양이 아니면 그대로')
  assert.equal(d.metas[0].attrs.content, '#b7c6b2')
  // 다음 시작: index.html 의 기본값(#0a0f24) 위에 지난 색
  const d2 = fakeDoc('#0a0f24')
  assert.equal(restoreThemeColor(d2, s), true)
  assert.equal(d2.metas[0].attrs.content, '#b7c6b2')
  // 메타가 없는 문서에는 만든다, 기억이 없으면 아무것도 안 한다
  const d3 = fakeDoc(null)
  assert.equal(setThemeColor('#123456', d3, memStore()), true)
  assert.equal(d3.metas[0].attrs.name, 'theme-color')
  assert.equal(restoreThemeColor(fakeDoc(), memStore()), false)
})

// a window with a Window Controls Overlay the test drives
function fakeWindow({ visible = true, rect = { x: 86, y: 0, width: 1077, height: 40 }, width = 1280, desktop = false } = {}) {
  const classes = new Set(desktop ? ['pgl-desktop'] : [])
  const props = new Map()
  const listeners = { geometrychange: [], resize: [] }
  const wco = {
    visible, rect,
    getTitlebarAreaRect() { return this.rect },
    addEventListener: (t, f) => listeners[t].push(f),
    removeEventListener: (t, f) => { listeners[t] = listeners[t].filter((x) => x !== f) },
  }
  const el = {
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c),
    },
    style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) },
  }
  const w = {
    innerWidth: width, navigator: { windowControlsOverlay: wco }, document: { documentElement: el },
    requestAnimationFrame: (f) => { f(); return 1 },
    addEventListener: (t, f) => listeners[t].push(f), removeEventListener: (t, f) => { listeners[t] = listeners[t].filter((x) => x !== f) },
  }
  return { w, wco, classes, props, fire: (t) => listeners[t].forEach((f) => f()), listeners }
}

test('U-AW-11 오버레이가 켜지면 <html class="pgl-wco"> 와 자리 값, 꺼지면 모두 뺀다 — 크기 바꿈 · 제목 줄 숨김을 따라간다', () => {
  const f = fakeWindow()
  const stop = watchWindowControls(f.w)
  assert.deepEqual([...f.classes].sort(), ['pgl-wco', 'pgl-wco-l', 'pgl-wco-r'])
  assert.equal(f.props.get('--pgl-tb-left'), '86px')
  assert.equal(f.props.get('--pgl-tb-right'), '117px')
  assert.equal(f.props.get('--pgl-tb-h'), '40px')
  // Windows 모양으로(왼쪽 없음)
  f.wco.rect = { x: 0, y: 0, width: 1025, height: 33 }
  f.fire('geometrychange')
  assert.deepEqual([...f.classes].sort(), ['pgl-wco', 'pgl-wco-r'])
  assert.equal(f.props.get('--pgl-tb-left'), '0px')
  // 좁은 창: 단추 아래로 내림 — 옆으로 비킬 것은 없다
  f.w.innerWidth = 390; f.wco.rect = { x: 86, y: 0, width: 187, height: 40 }
  f.fire('resize')
  assert.deepEqual([...f.classes].sort(), ['pgl-wco', 'pgl-wco-stack'])
  assert.equal(f.props.get('--pgl-tb-left'), '0px')
  assert.equal(f.props.get('--pgl-tb-right'), '0px')
  assert.equal(f.props.get('--pgl-tb-h'), '40px')
  // 제목 줄을 다시 보이면(오버레이 끔): 아무 표시도 남지 않는다
  f.wco.visible = false
  f.fire('geometrychange')
  assert.equal(f.classes.size, 0)
  assert.equal(f.props.size, 0)
  stop()
  assert.equal(f.listeners.geometrychange.length + f.listeners.resize.length, 0, '멈추면 듣지 않는다')
})

test('U-AW-12 데스크톱 앱(일렉트론, html.pgl-desktop)과 보통 브라우저 탭은 건드리지 않는다', () => {
  // 일렉트론의 Windows 오버레이도 visible 을 말하지만, 자리는 preload 가 쓴다
  const e = fakeWindow({ desktop: true })
  watchWindowControls(e.w)
  assert.deepEqual([...e.classes], ['pgl-desktop'])
  assert.equal(e.props.size, 0)
  // 브라우저 탭: API 는 있어도 visible 이 아니다
  const tab = fakeWindow({ visible: false, rect: { x: 0, y: 0, width: 0, height: 0 } })
  watchWindowControls(tab.w)
  assert.equal(tab.classes.size, 0)
  // API 가 없는 브라우저(Safari · Firefox): 아무것도 하지 않는다
  assert.doesNotThrow(() => watchWindowControls({ navigator: {}, document: { documentElement: {} } })())
  assert.doesNotThrow(() => watchWindowControls(undefined)())
})

test('U-AW-13 넓은 배치: 가운데 알약이 왼쪽 둥근 단추와 오른쪽 묶음(메시지 · 검색 · 나) 사이에 8px 띄워 들어가야 옆으로 비킨다 — 아니면 내린다', () => {
  const mac = { left: 86, right: 117 }, wide = { left: 86, right: 200 }
  // 1280: 알약 454~826, 오른쪽 묶음 230 → 오른쪽 끝 1280-129-230-8 = 913
  const row = (l, r, group = 230) => ({ seg: [l, r], home: 48, group })
  assert.equal(rowFits(row(454, 826), mac, 1280), true)
  assert.equal(rowFits(row(454, 826), wide, 1280), true, '오른쪽 아이콘이 많아도 1280 은 들어간다')
  // 900: 알약 264~636, 오른쪽 끝 900-212-230-8 = 450 → 겹친다
  assert.equal(rowFits(row(264, 636), wide, 900), false)
  // 경계: 오른쪽 끝 = 1280-129-230-8 = 913, 왼쪽 시작 = 98+48+8 = 154
  assert.equal(rowFits(row(300, 913), mac, 1280), true, '오른쪽 경계')
  assert.equal(rowFits(row(300, 914), mac, 1280), false, '오른쪽 바로 위')
  assert.equal(rowFits(row(154, 600), mac, 1280), true, '왼쪽 경계')
  assert.equal(rowFits(row(153, 600), mac, 1280), false, '왼쪽 바로 아래')
  // 버튼이 없는 쪽은 보통 여백(16)
  assert.equal(rowFits(row(80, 600), { left: 0, right: 255 }, 1280), true, '왼쪽 16 + 48 + 8 = 72')
  // 위 메뉴 줄이 없거나 휴대폰 배치: 이 규칙은 상관없다(MIN_ROW 가 정한다)
  assert.equal(rowFits(null, mac, 400), true)
  assert.equal(rowFits(row(0, 1), null, 400), true)
})

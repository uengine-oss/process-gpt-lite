// 휴대폰 · 태블릿에서 워드 글을 손가락으로 고른다 (change office-touch-text-select, 스펙 openspec/specs/office-mobile 「터치 화면에서
// 워드 글은 길게 눌러 고르고, 편집기 메뉴는 고른 다음에 연다」).
// 2026-12-19 07:32 안드로이드 태블릿 Chrome 녹화: 프로젝트 방 옆 문서 패널의 워드(밤 테마)를 길게 눌러 고르려 하자 편집기의 데스크톱
// 오른쪽 클릭 메뉴(잘라내기 · 복사 · 붙여넣기 · 텍스트만 붙여넣기 · 글꼴… · 단락…, 잘라내기 · 복사는 꺼짐)와 화면 키보드가 함께 떠 글을
// 덮었다 — 「길게 눌러서 내가 선택을 하려고 하면 컨텍스트 메뉴하고 이게 뜨면서 … 선택을 할 수가 없어요」.
// 원인: 편집기는 DOM 편집기(Tiptap · contenteditable)이고 문서 안의 모든 `contextmenu` 에 데스크톱 메뉴를 연다. 안드로이드 Chrome 은 손가락을
// 오래 대면 그 자리 낱말을 고른 바로 뒤 `contextmenu` 를 보내는데, 편집기는 아직 제 선택이 아닌 그 낱말 밖이라 보고 손가락 자리로 캐럿을
// 옮겨(고른 것이 풀림) 메뉴를 열었다. 고친 뒤: src/officeTouchSelect.js (OfficeEditorFrame dressEditor 가 편집기 창에 붙임).
// 데스크톱 Chromium 의 터치 흉내는 길게 누르기에 `contextmenu`(터치)를 보내지만 낱말을 스스로 고르지는 않는다 — 안드로이드처럼 그 직전에
// 낱말을 고르는 것은 이 시험이 편집기 창에 넣는 흉내(editorProbe — 안드로이드 Chrome 처럼)가 한다. 화면 키보드는 편집 영역의
// virtualkeyboardpolicy(손가락이 닿은 동안 manual — 브라우저가 키보드를 올리지 않음, 탭에는 없앰 — 브라우저가 올림)와
// navigator.virtualKeyboard 의 show · hide 로 잰다(헤드리스에는 키보드가 없다).
//   F-OT-01 태블릿 가로(1432×1080 화면 · CSS 955×720 · 밤 · 밤 사진 배경 · 프로젝트 방 옆 문서 · 대화와 연결됨): 길게 누르면 그 자리 낱말이
//           골라지고(입력창 칩에도), 편집기 메뉴는 뜨지 않으며, 키보드는 올라오지 않는다 · 고른 글 위 막대(복사 · 메뉴)는 글을 덮지 않는다 ·
//           길게 눌러 끌면 범위가 넓어진다 · 막대의 「메뉴」 → 편집기 메뉴가 고른 글 옆에(덮지 않음, 복사 켜짐) → 「복사」 → 고른 글이 복사된다 ·
//           막대 「복사」도 · 고른 글을 다시 길게 누르거나 탭하면 편집기 메뉴(메뉴가 열린 채 탭하면 닫힘) · 다른 곳을 탭하면 캐럿과
//           브라우저 자체 키보드 처리 · 녹화의 자리인 표 칸에서도 길게 눌러 끌어 고르고 복사
//   F-OT-02 휴대폰 390(밤): 같은 흐름 — 길게 누르기 → 낱말, 끌기 → 범위, 「메뉴」 → 메뉴가 고른 글을 덮지 않음, 「복사」
//   F-OT-03 데스크톱 1280 마우스(회귀): 오른쪽 클릭은 편집기 메뉴 그대로(누른 자리 — 고르는 것은 플랫폼대로, 고치기 전과 같음), 끌어 고른 뒤
//           오른쪽 클릭 → 복사 켜짐 → 복사,
//           막대 없음 · 키보드 정책 없음
// 엑셀 손가락 처리(#77)는 office-pinch.spec.js F-OM-07 · server/test/officeTouchPan.test.js 가 그대로 본다(회귀 카탈로그 196).
// 자기 스택(lib/docScroll.js — BFF 8971 · Vite 5501 · 이음오피스 5511 · 가짜 사진 사이트 59991 부터 빈 포트). 사람 · 회사는 지어낸 것.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/office-touch-select.spec.js
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'
import { startDocScroll, hasOfficeHost, openDoc } from '../../lib/docScroll.js'

test.describe.configure({ mode: 'serial', timeout: 300_000 })
test.use({ channel: 'chromium' })
test.skip(!hasOfficeHost(), '이음오피스 편집기 호스트 빌드가 없음 (RT_OFFICE_HOST_DIR — lib/officeHost.js)')

const OUT = process.env.RT_OT_OUT || path.join(REPO, 'openspec/specs/office-mobile/e2e/results')
// the recording's tablet: a 1432×1080 screen at 1.5 (Galaxy Fold-like, landscape), Android
const TABLET = { viewport: { width: 955, height: 720 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
const DESK = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }
const PARA = '설비 수집 영역은 현장 설비에서'
let W
const results = {}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(OUT, { recursive: true })
  const run = crypto.randomBytes(3).toString('hex')
  W = await startDocScroll({ tenant: `office-touch-${run}`, email: `pro-rt-ots-${run}@uengine.org`, apiFrom: Number(process.env.RT_API_FROM) || 8971,
    webFrom: Number(process.env.RT_WEB_FROM) || 5501, officeFrom: 5511, siteFrom: 59991 })
  await W.usePhoto()
})
test.afterAll(async () => {
  fs.writeFileSync(path.join(OUT, 'ot-measure.json'), `${JSON.stringify(results, null, 1)}\n`)
  await W?.stop()
})

// In the editor's page, before its own scripts: Android Chrome's part of a long press (it selects the word under the finger, then sends
// the `contextmenu`) — desktop Chromium's touch sends the contextmenu only. Also what the test reads: the keyboard's show · hide, the
// text each copy put on the clipboard (read as the copy happens: after it, the event's data is gone).
function editorProbe() {
  if (!/\/office\/docs\//.test(location.pathname)) return
  window.__vk = { show: 0, hide: 0 }
  const VK = window.VirtualKeyboard?.prototype
  if (VK) {
    const show = VK.show, hide = VK.hide
    VK.show = function () { window.__vk.show++; return show.call(this) }
    VK.hide = function () { window.__vk.hide++; return hide.call(this) }
  }
  window.__copied = []
  window.addEventListener('copy', (e) => window.__copied.push(e.clipboardData?.getData('text/plain') ?? ''))
  window.__menus = 0
  window.addEventListener('contextmenu', (e) => {
    if (e.pointerType !== 'touch') return
    const r = document.caretRangeFromPoint(e.clientX, e.clientY)
    const n = r?.startContainer
    if (!n || n.nodeType !== 3 || !n.parentElement?.closest('.doc-page')) return
    const off = r.startOffset
    let a = 0, b = 0
    for (const s of new Intl.Segmenter('ko', { granularity: 'word' }).segment(n.data)) {
      if (s.isWordLike && off >= s.index && off <= s.index + s.segment.length) { a = s.index; b = s.index + s.segment.length; break }
    }
    if (b > a) getSelection().setBaseAndExtent(n, a, n, b)
  }, true)
}

async function open(browser, opts, { theme = 'dark', android = !!opts.hasTouch } = {}) {
  const ctx = await browser.newContext({ ...opts, locale: 'ko-KR', colorScheme: theme, baseURL: W.S.web })
  await ctx.addInitScript(([s, t]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', t)
  }, [JSON.stringify(W.ME.session), theme])
  // (a touch screen is the recording's Android: the editor reads navigator.platform)
  if (android) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Linux armv8l' }))
  await ctx.addInitScript(editorProbe)
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await openDoc(p, W.room)
  await p.waitForTimeout(1500)
  p.ed = () => p.frames().find((f) => /\/office\/docs\//.test(f.url()))
  p.cdp = await ctx.newCDPSession(p)
  p.box = await p.locator('.oef iframe').boundingBox()
  return p
}
const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`) })

// a word of the paragraph, in the page's coordinates (the frame's own + where the frame is); the paragraph is brought into view first
async function wordAt(p, word, { para = PARA, bring = true } = {}) {
  const find = ([word, para, bring]) => {
    const host = [...document.querySelectorAll('.doc-page p')].find((e) => e.textContent.includes(para))
    if (!host) return null
    const hb = host.getBoundingClientRect()
    if (bring && (hb.top < 80 || hb.bottom > innerHeight - 80)) { host.scrollIntoView({ block: 'center' }); return 'moved' }
    const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
    for (let n; (n = w.nextNode());) {
      const i = n.data.indexOf(word)
      if (i < 0) continue
      const r = document.createRange()
      r.setStart(n, i); r.setEnd(n, i + word.length)
      const b = r.getBoundingClientRect()
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height }
    }
    return null
  }
  let at = await p.ed().evaluate(find, [word, para, bring])
  if (at === 'moved') { await p.waitForTimeout(400); at = await p.ed().evaluate(find, [word, para, false]) }
  expect(at, `문단에 「${word}」`).toBeTruthy()
  return { x: p.box.x + at.x, y: p.box.y + at.y, h: at.h }
}
// Android's long press (a touch held still: the browser's own long press — contextmenu, pointerType touch)
const longPress = (p, at, ms = 900) => p.cdp.send('Input.synthesizeTapGesture', { x: at.x, y: at.y, duration: ms, tapCount: 1, gestureSourceType: 'touch' })
// hold, then drag to `to` without lifting (n moves)
async function holdDrag(p, from, to, { n = 14, hold = 700 } = {}) {
  await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] })
  await p.waitForTimeout(hold)
  for (let i = 1; i <= n; i++) {
    await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n }] })
    await p.waitForTimeout(35)
  }
  await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
const tapAt = (p, x, y) => p.touchscreen.tap(x, y)
async function tapIn(p, loc) {
  const b = await loc.boundingBox()
  expect(b, '누를 것이 화면에 있음').toBeTruthy()
  await tapAt(p, b.x + b.width / 2, b.y + b.height / 2)
}

// what the editor's page shows now: the selection (its text and boxes), the editor's menu, the bar, the keyboard
const look = (p) => p.ed().evaluate(() => {
  const s = getSelection()
  const rects = s.rangeCount && !s.isCollapsed ? [...s.getRangeAt(0).getClientRects()].filter((b) => b.width > 0).map((b) => ({ left: b.left, top: b.top, right: b.right, bottom: b.bottom })) : []
  const box = (el) => { if (!el || el.hidden) return null; const b = el.getBoundingClientRect(); return b.width ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom } : null }
  const menu = document.querySelector('.ctx-menu')
  const bar = document.querySelector('[data-test="touch-select-bar"]')
  const hit = (a) => a && rects.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
  const copyItem = [...(menu?.querySelectorAll('.ctx-item') || [])].find((x) => /^복사/.test(x.textContent.trim()))
  const root = document.querySelector('.doc-page')
  return {
    text: s.toString(), collapsed: s.isCollapsed, rects: rects.length, menu: box(menu), menuItems: menu ? [...menu.querySelectorAll('.ctx-label')].slice(0, 6).map((x) => x.textContent) : [],
    menuCovers: hit(box(menu)), copyOn: copyItem ? !copyItem.disabled : null, bar: box(bar), barCovers: hit(box(bar)),
    barButtons: bar && !bar.hidden ? [...bar.querySelectorAll('button')].filter((b) => !b.hidden).map((b) => b.textContent) : [],
    policy: root?.getAttribute('virtualkeyboardpolicy') || null, vk: { ...window.__vk }, copied: [...window.__copied], focused: document.activeElement === root,
  }
})
const chip = (p) => p.locator('[data-test="doc-selection-chip"]').getAttribute('title').catch(() => null)

async function fingerFlow(p, label, { chipToo = true } = {}) {
  const r = {}
  // 1) hold on 「현장」 — the word, no editor menu, no keyboard, the bar beside it
  const w1 = await wordAt(p, '현장')
  await longPress(p, w1)
  await p.waitForTimeout(500)
  r.hold = await look(p)
  await shot(p, `${label}-1-hold`)
  expect(r.hold.menu, `${label}: 길게 누르면 편집기 메뉴가 뜨지 않는다 — ${JSON.stringify(r.hold.menuItems)}`).toBeNull()
  expect(r.hold.text, `${label}: 그 자리 낱말이 골라진다`).toBe('현장')
  expect(r.hold.policy, `${label}: 키보드는 탭할 때만 (virtualkeyboardpolicy)`).toBe('manual')
  expect(r.hold.vk.show, `${label}: 길게 누르기에 키보드를 올리지 않는다`).toBe(0)
  expect(r.hold.bar, `${label}: 고른 글 옆 막대`).not.toBeNull()
  expect(r.hold.barCovers, `${label}: 막대가 고른 글을 덮지 않는다`).toBe(false)
  expect(r.hold.barButtons).toEqual(['복사', '메뉴'])
  if (chipToo) await expect.poll(() => chip(p), { timeout: 10_000, message: `${label}: 입력창 칩에도 고른 글` }).toContain('현장')

  // 2) hold on 「나온」 and drag along the line and one down — the selection grows from that word to the finger
  const w2 = await wordAt(p, '나온')
  const end = await wordAt(p, '버스에')
  await holdDrag(p, w2, { x: end.x, y: end.y + end.h * 1.4 })
  await p.waitForTimeout(500)
  r.drag = await look(p)
  await shot(p, `${label}-2-drag`)
  expect(r.drag.menu, `${label}: 끄는 동안에도 메뉴 없음`).toBeNull()
  expect(r.drag.text.startsWith('나온'), `${label}: 누른 낱말부터 — 「${r.drag.text}」`).toBe(true)
  expect(r.drag.text, `${label}: 손가락이 간 데까지`).toContain('버스')
  expect(r.drag.text.length).toBeGreaterThan(20)
  expect(r.drag.vk.show, `${label}: 끌기에도 키보드 없음`).toBe(0)
  expect(r.drag.bar).not.toBeNull()
  expect(r.drag.barCovers).toBe(false)
  if (chipToo) await expect.poll(() => chip(p), { timeout: 10_000 }).toContain('버스')

  // 3) the bar's 「메뉴」 — the editor's own menu, beside the selection (not over it), 복사 on; the selection stays
  await tapIn(p, p.frameLocator('.oef iframe').locator('[data-test="touch-select-menu"]'))
  await p.waitForTimeout(700)
  r.menu = await look(p)
  await shot(p, `${label}-3-menu`)
  expect(r.menu.menu, `${label}: 「메뉴」 → 편집기 메뉴`).not.toBeNull()
  expect(r.menu.menuItems.slice(0, 2)).toEqual(['잘라내기', '복사'])
  expect(r.menu.text, `${label}: 메뉴를 열어도 고른 글 그대로`).toBe(r.drag.text)
  expect(r.menu.menuCovers, `${label}: 편집기 메뉴가 고른 글을 덮지 않는다`).toBe(false)
  expect(r.menu.copyOn, `${label}: 복사 켜짐`).toBe(true)
  expect(r.menu.bar, '메뉴가 열린 동안 막대는 숨음').toBeNull()

  // 4) 「복사」 in the editor's menu → the selected text is copied; the menu closes, the selection stays, the bar comes back
  await tapIn(p, p.frameLocator('.oef iframe').locator('.ctx-menu .ctx-item', { hasText: /^복사/ }).first())
  await p.waitForTimeout(600)
  r.copied = await look(p)
  expect(r.copied.copied.at(-1), `${label}: 메뉴의 「복사」로 고른 글이 복사된다`).toBe(r.drag.text)
  expect(r.copied.menu).toBeNull()
  expect(r.copied.text).toBe(r.drag.text)
  expect(r.copied.bar, '메뉴가 닫히면 막대가 돌아온다').not.toBeNull()

  // 5) the bar's own 「복사」
  await tapIn(p, p.frameLocator('.oef iframe').locator('[data-test="touch-select-copy"]'))
  await p.waitForTimeout(300)
  r.barCopy = await look(p)
  expect(r.barCopy.copied.length).toBe(r.copied.copied.length + 1)
  expect(r.barCopy.copied.at(-1), `${label}: 막대의 「복사」`).toBe(r.drag.text)
  await expect(p.frameLocator('.oef iframe').locator('[data-test="touch-select-copy"]')).toHaveText('복사했어요')

  // 6) hold on the selection → the editor's menu for it (the browser's word under the finger is put back to the selection)
  await p.waitForTimeout(1000)
  const mid = await wordAt(p, '표준')
  await longPress(p, mid)
  await p.waitForTimeout(700)
  r.holdOnSel = await look(p)
  await shot(p, `${label}-4-hold-on-selection`)
  expect(r.holdOnSel.menu, `${label}: 고른 글을 길게 누르면 편집기 메뉴`).not.toBeNull()
  expect(r.holdOnSel.text, `${label}: 고른 글 그대로`).toBe(r.drag.text)
  expect(r.holdOnSel.menuCovers).toBe(false)
  expect(r.holdOnSel.copyOn).toBe(true)

  // 7) a tap on the selection while the menu is open: the menu closes, the selection stays (Chrome keeps it for a tap on it)
  // (measured again: placing the menu may have moved the document)
  let on = await wordAt(p, '표준', { bring: false })
  await tapAt(p, on.x, on.y)
  await p.waitForTimeout(700)
  r.tapClose = await look(p)
  expect(r.tapClose.menu, `${label}: 메뉴가 열린 채 고른 글을 탭하면 닫힌다`).toBeNull()
  expect(r.tapClose.text).toBe(r.drag.text)
  // 8) a tap on the selection: the editor's menu for it, beside it — no keyboard
  await p.waitForTimeout(500)
  on = await wordAt(p, '표준', { bring: false })
  await tapAt(p, on.x, on.y)
  await p.waitForTimeout(800)
  r.tapOpen = await look(p)
  await shot(p, `${label}-5-tap-on-selection`)
  expect(r.tapOpen.menu, `${label}: 고른 글을 탭하면 편집기 메뉴`).not.toBeNull()
  expect(r.tapOpen.text).toBe(r.drag.text)
  expect(r.tapOpen.menuCovers).toBe(false)
  expect(r.tapOpen.copyOn).toBe(true)
  expect(r.tapOpen.policy, `${label}: 고른 글을 탭할 때는 키보드 없음`).toBe('manual')
  // 9) a tap in the text outside it: the menu closes, the caret there, no bar — and the browser's own keyboard handling (it raises the
  // keyboard for a tap): the policy this module set while the finger was down is gone before the browser handles the tap
  // (a word neither under the menu nor in the selection — a tap on the menu would press one of its items)
  const free = await p.ed().evaluate(() => {
    const m = document.querySelector('.ctx-menu')?.getBoundingClientRect()
    const s = getSelection()
    const sel = s.rangeCount ? [...s.getRangeAt(0).getClientRects()] : []
    return { m: m ? { left: m.left, top: m.top, right: m.right, bottom: m.bottom } : null, sel: sel.map((b) => ({ left: b.left, top: b.top, right: b.right, bottom: b.bottom })) }
  })
  const clear = (pt) => [free.m, ...free.sel].filter(Boolean).every((b) => !(pt.x - p.box.x > b.left - 6 && pt.x - p.box.x < b.right + 6 && pt.y - p.box.y > b.top - 6 && pt.y - p.box.y < b.bottom + 6))
  let w3 = null
  for (const [word, para] of [['메시지로만', PARA], ['윤가람', '작성: 윤가람'], ['이벤트', '이벤트 버스 1'], ['MQTT', 'MQTT 5']]) {
    const at = await wordAt(p, word, { para, bring: false }).catch(() => null)
    if (at && at.y > p.box.y + 10 && at.y < p.box.y + p.box.height - 40 && clear(at)) { w3 = at; break }
  }
  expect(w3, '메뉴 · 고른 글 밖에 탭할 낱말').toBeTruthy()
  await tapAt(p, w3.x, w3.y)
  await p.waitForTimeout(900)
  r.tap = await look(p)
  await shot(p, `${label}-6-tap`)
  expect(r.tap.menu).toBeNull()
  expect(r.tap.collapsed, `${label}: 탭은 캐럿`).toBe(true)
  expect(r.tap.bar).toBeNull()
  expect(r.tap.focused, `${label}: 캐럿이 편집 영역에`).toBe(true)
  expect(r.tap.policy, `${label}: 탭에는 브라우저 자체 키보드 처리(올라옴)`).toBeNull()
  expect(r.tap.vk.show, '이 모듈은 키보드를 직접 올리지 않는다').toBe(0)
  expect(r.tap.vk.hide, `${label}: 길게 누르기 · 메뉴에는 키보드를 내렸다`).toBeGreaterThan(0)

  // 10) the recording's place — a table cell: hold on 「품질」 and drag to 「라인」 in the same cell → those words, the bar beside them, copied
  const CELL = '품질 검사 라인 1 · 셀 2'
  const c1 = await wordAt(p, '품질', { para: CELL })
  const c2 = await wordAt(p, '라인', { para: CELL, bring: false })
  await holdDrag(p, c1, { x: c2.x + 4, y: c2.y }, { n: 8 })
  await p.waitForTimeout(500)
  r.cell = await look(p)
  await shot(p, `${label}-7-table-cell`)
  expect(r.cell.menu, `${label}: 표 칸에서도 메뉴 없음`).toBeNull()
  expect(r.cell.text, `${label}: 표 칸의 낱말부터 손가락 아래 낱말 끝까지(낱말 단위)`).toBe('품질 검사 라인')
  expect(r.cell.bar).not.toBeNull()
  expect(r.cell.barCovers).toBe(false)
  await tapIn(p, p.frameLocator('.oef iframe').locator('[data-test="touch-select-copy"]'))
  await p.waitForTimeout(300)
  expect((await look(p)).copied.at(-1), `${label}: 표 칸에서 고른 글 복사`).toBe(r.cell.text)
  return r
}

test('F-OT-01 태블릿 가로 · 밤 · 프로젝트 방 옆 문서: 길게 눌러 낱말 → 끌어 범위 → 막대 「메뉴」는 고른 글 옆 → 「복사」 · 키보드는 탭에만', async ({ browser }) => {
  const p = await open(browser, TABLET)
  await expect(p.locator('[data-test="office-sheet-panel"]')).toBeVisible()
  await expect(p.locator('[data-testid="oef-live"]')).toContainText('대화와 연결됨')
  await shot(p, 'ot-01-0-open')
  results['F-OT-01'] = await fingerFlow(p, 'ot-01')
  console.log('[F-OT-01]', JSON.stringify(results['F-OT-01']))
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OT-02 휴대폰 390 · 밤: 길게 눌러 낱말 → 끌어 범위 → 「메뉴」는 고른 글을 덮지 않음 → 「복사」', async ({ browser }) => {
  const p = await open(browser, PHONE)
  await shot(p, 'ot-02-0-open')
  results['F-OT-02'] = await fingerFlow(p, 'ot-02', { chipToo: false })
  console.log('[F-OT-02]', JSON.stringify(results['F-OT-02']))
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OT-03 데스크톱 마우스(회귀): 오른쪽 클릭은 편집기 메뉴 그대로 · 끌어 고른 뒤 오른쪽 클릭 → 복사 · 막대 없음', async ({ browser }) => {
  const p = await open(browser, DESK, { theme: 'light' })
  const r = {}
  // a right click on a word with nothing selected: the editor's menu where it was clicked — as before (what it selects is the platform's:
  // a Mac's right click selects the word, elsewhere the caret goes there — the same before and after: ot-measure.json · record.md)
  const w = await wordAt(p, '현장')
  await p.mouse.click(w.x, w.y, { button: 'right' })
  await p.waitForTimeout(500)
  r.right = await look(p)
  const at = await p.ed().evaluate(() => { const m = document.querySelector('.ctx-menu').getBoundingClientRect(); return { left: m.left, top: m.top } })
  await shot(p, 'ot-03-1-right-click')
  expect(r.right.menu, '오른쪽 클릭 → 편집기 메뉴').not.toBeNull()
  expect(Math.abs(p.box.x + at.left - w.x) < 3 || at.left + 260 > p.box.width, '누른 자리에 (오른쪽 끝이면 안으로)').toBe(true)
  expect(r.right.copyOn, '복사 항목은 고른 것대로(맥: 낱말을 고름 → 켜짐)').toBe(!r.right.collapsed)
  expect(r.right.bar).toBeNull()
  expect(r.right.policy, '마우스: 키보드 정책을 바꾸지 않음').toBeNull()
  await p.keyboard.press('Escape')
  // a mouse drag over 「나온 … 형식으로」, then a right click on it: 복사 on → copied
  const a = await wordAt(p, '나온'), b = await wordAt(p, '형식으로')
  await p.mouse.move(a.x - 8, a.y)
  await p.mouse.down()
  await p.mouse.move(b.x + 10, b.y, { steps: 8 })
  await p.mouse.up()
  await p.waitForTimeout(300)
  r.drag = await look(p)
  expect(r.drag.text).toContain('표준')
  expect(r.drag.bar, '마우스로 고르면 막대 없음').toBeNull()
  const mid = await wordAt(p, '표준')
  await p.mouse.click(mid.x, mid.y, { button: 'right' })
  await p.waitForTimeout(500)
  r.rightOnSel = await look(p)
  await shot(p, 'ot-03-2-right-click-selection')
  expect(r.rightOnSel.menu).not.toBeNull()
  expect(r.rightOnSel.text).toBe(r.drag.text)
  expect(r.rightOnSel.copyOn).toBe(true)
  await p.frameLocator('.oef iframe').locator('.ctx-menu .ctx-item', { hasText: /^복사/ }).first().click()
  await p.waitForTimeout(300)
  r.copied = await look(p)
  expect(r.copied.copied.at(-1)).toBe(r.drag.text)
  expect(r.copied.bar).toBeNull()
  expect(r.copied.policy, '마우스만 쓴 문서: 키보드 정책을 바꾸지 않음').toBeNull()
  results['F-OT-03'] = r
  console.log('[F-OT-03]', JSON.stringify(r))
  expect(p.errors).toEqual([])
  await p.context().close()
})

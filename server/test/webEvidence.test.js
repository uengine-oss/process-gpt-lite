// 웹 조사 답의 근거(change web-answer-evidence): 근거 항목 다듬기 · 자를 화면 영역 · 출처 글에 있는 값인지 · 연 페이지로 만든 참고 자료 ·
// 답 하나에 모으기 · 에이전트에게 주는 모양, 그리고 범위 표시 「~」(한 개짜리 물결표는 취소선이 아니다). 진짜 Chromium 으로 화면의 한
// 부분을 잘라 작은 그림이 되는지도 본다(ServerDriver.clipShot — 지어낸 「가나지도」 시험 사이트, fixtures/places.mjs).
// Run: node --test test/webEvidence.test.js
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { Marked } from 'marked'
import * as WE from '../lib/webEvidence.js'
import { installCjkMarkdown, doubleTildeOnly } from '../../src/markdownCjk.js'
import { startPlaces } from './fixtures/places.mjs'

process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'
const require = createRequire(import.meta.url)
const { jpegjs } = require('playwright-core/lib/utilsBundle')
const VIEW = { width: 1280, height: 800 }

test('WAE-U01 근거 항목: 제목이 없으면 오류, 값은 글자만 다듬고 개수 · 길이를 자르며, i · box 는 숫자일 때만', () => {
  assert.match(WE.cleanItem({ values: [{ label: '평점', text: '4.6' }] }).error, /title/)
  assert.match(WE.cleanItem(null).error, /object/)
  const it = WE.cleanItem({ title: '  가나 수제버거 \n 본점 ', values: [{ label: '평점', text: ' 4.6 ' }, { label: '빈 값', text: '' }, '대표 메뉴 11,000원', ...Array(9).fill({ label: 'x', text: 'y' })],
    note: '평점이 가장 높아요', i: '7', box: [0.1, '0.2', 0.3, 0.4] })
  assert.equal(it.title, '가나 수제버거 본점')
  assert.equal(it.values.length, WE.EVIDENCE.values)
  assert.deepEqual(it.values[0], { label: '평점', text: '4.6' })
  assert.deepEqual(it.values[1], { label: '', text: '대표 메뉴 11,000원' }, '글자 하나로 준 값은 이름 없는 값')
  assert.equal(it.i, 7)
  assert.deepEqual(it.box, [0.1, 0.2, 0.3, 0.4])
  assert.equal(WE.cleanItem({ title: 'a', i: -1, box: [1, 2] }).i, null)
  assert.equal(WE.cleanItem({ title: 'a', box: [1, 2] }).box, null)
  assert.deepEqual(WE.cleanItem({ title: 'a', box: { left: 0.5, top: 0, width: 0.2, height: 0.1 } }).box, [0.5, 0, 0.2, 0.1])
  assert.ok(WE.cleanItem({ title: 'x'.repeat(300) }).title.length <= WE.EVIDENCE.title)
})

test('WAE-U02 자를 영역: 요소의 상자에 여백, 화면 밖은 잘라 내고, 작은 것은 둘레까지 키우고, 화면에 거의 없으면 없음', () => {
  assert.deepEqual(WE.clipOf({ rect: { x: 100, y: 200, width: 340, height: 180 }, view: VIEW }), { x: 94, y: 194, width: 352, height: 192 })
  // half off the top-left of the screen: only what is on screen (grown to the least size within the screen)
  assert.deepEqual(WE.clipOf({ rect: { x: -50, y: -40, width: 400, height: 240 }, view: VIEW }), { x: 0, y: 0, width: 356, height: 206 })
  // a sliver (a heading, a link — 44×28 in the first real run): grown around its middle to minW × minH, inside the screen
  assert.deepEqual(WE.clipOf({ rect: { x: 600, y: 300, width: 44, height: 28 }, view: VIEW }), { x: 462, y: 234, width: WE.PIC.minW, height: WE.PIC.minH })
  assert.deepEqual(WE.clipOf({ rect: { x: 1250, y: 770, width: 30, height: 30 }, view: VIEW }), { x: 1280 - WE.PIC.minW, y: 800 - WE.PIC.minH, width: WE.PIC.minW, height: WE.PIC.minH }, '화면 모서리')
  assert.equal(WE.clipOf({ rect: { x: 10, y: 10, width: 4, height: 4 }, view: VIEW }), null, '너무 작은 것')
  assert.ok(WE.clipOf({ rect: { x: 1123, y: 24, width: 64, height: 17 }, view: VIEW }), '보통 글자 높이의 링크(17px)는 둘레까지 키운다')
  assert.equal(WE.clipOf({ rect: { x: 10, y: -95, width: 300, height: 100 }, view: VIEW }), null, '화면에 5px 만 걸친 것')
  assert.equal(WE.clipOf({ rect: { x: 10, y: 900, width: 200, height: 100 }, view: VIEW }), null, '화면 아래로 벗어난 것')
  assert.equal(WE.clipOf({ rect: { x: 0, y: 0, width: 10, height: 10 }, view: {} }), null, '화면 크기를 모르면 없음')
  assert.equal(WE.clipOf({ view: VIEW }), null)
})

test('WAE-U03 자를 영역: 화면의 몇 할(box) · 픽셀로 준 box, 크기와 화면 비율의 상한 — 긴 것은 위쪽을, 넓은 것은 가운데를', () => {
  assert.deepEqual(WE.clipOf({ box: [0.25, 0.25, 0.25, 0.25], view: VIEW }), { x: 314, y: 194, width: 332, height: 212 })
  assert.deepEqual(WE.clipOf({ box: [320, 200, 320, 200], view: VIEW }), { x: 314, y: 194, width: 332, height: 212 }, '픽셀로 답한 모델')
  // a whole column of the page: at most maxH tall, from its top
  const tall = WE.clipOf({ rect: { x: 100, y: 50, width: 300, height: 2000 }, view: VIEW })
  assert.equal(tall.y, 44)
  assert.equal(tall.height, WE.PIC.maxH)
  // the whole screen: at most maxW wide (its middle), and no more than maxShare of the screen
  const all = WE.clipOf({ box: [0, 0, 1, 1], view: VIEW })
  assert.equal(all.width, WE.PIC.maxW)
  assert.equal(all.x, Math.round((VIEW.width - WE.PIC.maxW) / 2))
  assert.ok(all.width * all.height <= WE.PIC.maxShare * VIEW.width * VIEW.height + WE.PIC.maxW, `${all.width}×${all.height}`)
  // a small screen (a phone-sized viewport): the share caps it first
  const small = WE.clipOf({ box: [0, 0, 1, 1], view: { width: 390, height: 600 } })
  assert.ok(small.width <= 390 && small.width * small.height <= WE.PIC.maxShare * 390 * 600 + 390)
})

test('WAE-U04 값이 출처 글에 있나: 같은 글자(띄어쓰기 · 대소문자 · 전각 무시) — 계산한 값은 없다', () => {
  const page = '가나 수제버거 본점\n별점 4.6 · 리뷰 312\n대표 메뉴 수제버거 11,000 원\n영업 11:00~20:00 · 도보 4분\nPrice ＄129'
  assert.ok(WE.seenOn('4.6', page))
  assert.ok(WE.seenOn('11,000원', page), '띄어쓰기만 다른 것')
  assert.ok(WE.seenOn('11:00~20:00', page))
  assert.ok(WE.seenOn('price $129', page), '대소문자 · 전각')
  assert.ok(!WE.seenOn('걸어서 약 5분', page), '모델이 계산한 거리')
  assert.ok(!WE.seenOn('4.8', page))
  assert.ok(!WE.seenOn('', page))
})

test('WAE-U05 참고 자료: 실제로 연 페이지만 — 근거가 나온 페이지 먼저, 같은 주소는 한 번, 웹 주소만, 개수 상한', () => {
  const pages = []
  WE.visit(pages, { url: 'about:blank', title: '' })
  WE.visit(pages, { url: 'https://map.example/search?q=점심', title: '검색 결과' })
  WE.visit(pages, { url: 'https://map.example/place/2', title: '' })
  WE.visit(pages, { url: 'https://map.example/place/2', title: '가나 국수' })
  WE.visit(pages, { url: 'https://blog.example/post', title: '점심 후기' })
  assert.deepEqual(pages.map((p) => p.title), ['검색 결과', '가나 국수', '점심 후기'], 'about:blank 은 빼고, 나중에 안 제목을 채운다')
  const s = WE.sourcesOf(pages, [{ url: 'https://map.example/place/2', page: '가나 국수' }, { url: 'https://map.example/search?q=점심' }])
  assert.deepEqual(s.map((x) => x.url), ['https://map.example/place/2', 'https://map.example/search?q=점심', 'https://blog.example/post'])
  assert.equal(s[0].host, 'map.example')
  const many = []
  for (let i = 0; i < 40; i++) WE.visit(many, { url: `https://x.example/${i}`, title: `p${i}` })
  assert.equal(many.length, WE.EVIDENCE.pages)
  assert.equal(WE.sourcesOf(many, []).length, WE.EVIDENCE.sources)
})

const item = (n, { pic = 'A'.repeat(1000), seen = true } = {}) => ({ id: `e${n}`, title: `항목 ${n}`, values: [{ label: '값', text: String(n), seen }], note: '까닭', url: `https://s.example/${n}`, host: 's.example', page: `페이지 ${n}`, pic, w: 200, h: 120 })

test('WAE-U06 답 하나에 모으기: 작업 여럿의 근거를 차례대로, 번호는 답에서 새로, 그림 크기 합의 상한, 근거가 없으면 없음', () => {
  assert.equal(WE.forAnswer([]), null)
  assert.equal(WE.forAnswer([{ evidence: [], sources: [{ url: 'https://a.example/' }] }]), null, '근거 없이 연 페이지만 있으면 지금처럼 글')
  const a = WE.forAnswer([{ evidence: [item(1), item(2)], sources: [{ url: 'https://s.example/1', title: 'p1' }] }, { evidence: [item(1)], sources: [{ url: 'https://s.example/1' }, { url: 'https://t.example/' }] }])
  assert.deepEqual(a.items.map((x) => x.id), ['e1', 'e2', 'e3'])
  assert.deepEqual(a.sources.map((x) => x.url), ['https://s.example/1', 'https://t.example/'])
  assert.equal(a.items[0].values[0].seen, true)
  const big = WE.forAnswer([{ evidence: Array.from({ length: 12 }, (_, i) => item(i + 1, { pic: 'B'.repeat(200_000) })) }])
  assert.equal(big.items.length, WE.EVIDENCE.answerItems)
  assert.ok(big.items.filter((x) => x.pic).reduce((n, x) => n + x.pic.length, 0) <= WE.EVIDENCE.answerBytes)
  assert.ok(big.items.at(-1).pic === undefined && big.items.at(-1).title, '상한을 넘은 항목은 그림 없이 남는다')
})

test('WAE-U07 에이전트에게: 그림 없이 이름 · 값 · 출처, 출처에 없던 값은 그렇다고 — 답은 요약부터 쓰라는 말', () => {
  const out = WE.toAgent([item(1), item(2, { seen: false, pic: null })])
  assert.deepEqual(out[0], { id: 'e1', title: '항목 1', values: ['값: 1'], note: '까닭', source: 'https://s.example/1', picture: true })
  assert.equal(out[1].values[0], '값: 2 (not found on the page)')
  assert.equal(out[1].picture, false)
  assert.ok(!JSON.stringify(out).includes('AAAA'), '그림은 에이전트에게 가지 않는다')
  assert.match(WE.AGENT_NOTE(), /short summary first/)
  assert.match(WE.noteLine({ ...item(3), values: [{ label: '평점', text: '4.6' }, { label: '', text: '도보 4분' }] }), /^e3 항목 3 — 평점 4\.6 · 도보 4분 \(https:\/\/s\.example\/3\)$/)
})

test('WAE-U08 끄기: PRO_BROWSER_EVIDENCE=0 이면 도구를 주지 않는다', async () => {
  assert.equal(WE.evidenceOn({}), true)
  assert.equal(WE.evidenceOn({ PRO_BROWSER_EVIDENCE: '0' }), false)
  const B = await import('../lib/browser.js')
  const names = (list) => list.map((t) => t.function.name)
  const tool = B.TOOLS.find((t) => t.function.name === 'keep_evidence')
  assert.ok(tool, '브라우저 에이전트의 도구에 keep_evidence')
  assert.deepEqual(tool.function.parameters.required, ['items'])
  assert.deepEqual(tool.function.parameters.properties.items.items.required, ['title', 'values'])
  assert.ok(names(B.toolsOf({})).includes('keep_evidence'))
  assert.ok(!names(B.toolsOf({ evidenceOff: true })).includes('keep_evidence'))
  assert.equal(B.toolsOf({ evidenceOff: true }).length, B.TOOLS.length - 1)
})

test('WAE-U09 에이전트가 받는 결과에 근거(그림 없이) · 출처 · 쓰는 법, 그 턴의 답에는 한 번만', async () => {
  const AB = await import('../lib/agentBrowser.js')
  const result = { state: 'done', summary: '세 곳을 찾았어요.', notes: [], evidence: [item(1), item(2)], sources: [{ url: 'https://s.example/1', title: 'p1', host: 's.example' }] }
  const turn = { id: 't1' }
  const rec = { id: '11111111-1111-4111-8111-111111111111', userId: 'u1', conv: 'c1', turn, attended: true, result, delivered: false }
  const shape = AB.resultShape(rec)
  assert.equal(shape.evidence.length, 2)
  assert.deepEqual(shape.sources, [{ title: 'p1', url: 'https://s.example/1' }])
  assert.match(shape.evidence_note, /cards/)
  assert.ok(!JSON.stringify(shape).includes('AAAA'))
  // a task asked for from Process GPT's own chat has no Lite answer to put them under
  assert.equal(AB.resultShape({ ...rec, how: 'classic' }).evidence, undefined)
  AB._tasks.set(rec.id, rec)
  try {
    assert.equal(AB.evidenceOfTurn({ userId: 'u1', turn, conv: 'c1', since: 0 }), null, '아직 에이전트에게 가지 않은 결과')
    AB.markDelivered(rec, shape)
    assert.ok(rec.deliveredAt > 0)
    assert.equal(AB.evidenceOfTurn({ userId: 'u2', turn: null, conv: 'c1', since: 0 }), null, '다른 사람')
    assert.equal(AB.evidenceOfTurn({ userId: 'u1', turn: null, conv: 'c9', since: 0 }), null, '다른 대화')
    assert.equal(AB.evidenceOfTurn({ userId: 'u1', turn: null, conv: 'c1', since: Date.now() + 1000 }), null, '이 턴이 시작하기 전에 받은 결과')
    const ev = AB.evidenceOfTurn({ userId: 'u1', turn: { id: 'other' }, conv: 'c1', since: 0 })
    assert.equal(ev.items.length, 2)
    assert.ok(ev.items[0].pic, '답에는 그림까지')
    assert.ok(!rec.result.evidence.some((x) => x.pic), '답에 붙인 뒤에는 서버 메모리에 그림을 두지 않는다')
    assert.equal(rec.result.evidence.length, 2, '값 · 출처는 남는다(browser_task_wait)')
    assert.equal(AB.evidenceOfTurn({ userId: 'u1', turn, conv: 'c1', since: 0 }), null, '한 작업의 근거는 답 하나에만')
  } finally { AB._tasks.delete(rec.id) }
})

test('WAE-U10 범위 표시: 「11~20시」 · 「4~5분」 · 「월~금」은 그대로, 취소선은 ~~두 개~~ 만', () => {
  const m = installCjkMarkdown(new Marked({ gfm: true }))
  const r = (s) => m.parse(s, { breaks: true, async: false })
  assert.equal(r('평일 11~20시에만 열고, 걸어서 4~5분이에요.'), '<p>평일 11~20시에만 열고, 걸어서 4~5분이에요.</p>\n')
  assert.equal(r('월~금 11:00~15:00'), '<p>월~금 11:00~15:00</p>\n')
  assert.equal(r('**가격**은 9,000~12,000원 · 3~4명'), '<p><strong>가격</strong>은 9,000~12,000원 · 3~4명</p>\n')
  assert.equal(r('~~지운 줄~~ 그대로'), '<p><del>지운 줄</del> 그대로</p>\n')
  assert.equal(r('~하나~ 와 ~~둘~~'), '<p>~하나~ 와 <del>둘</del></p>\n')
  assert.equal(r('- 영업 11~20시\n- 휴무 ~ 일요일'), '<ul>\n<li>영업 11~20시</li>\n<li>휴무 ~ 일요일</li>\n</ul>\n')
  // the same rule on its own (src/components/context/gradeKit.js — the context screen's renderer)
  const g = new Marked({ gfm: true }).use(doubleTildeOnly)
  assert.equal(g.parse('4~5분 · ~~끝~~'), '<p>4~5분 · <del>끝</del></p>\n')
  // before: marked's own GFM rule took one tilde a side
  assert.match(new Marked({ gfm: true }).parse('11~20시 · 4~5분'), /<del>/)
})

test('WAE-U12 keep_evidence: 출처는 지금 페이지, 같은 이름은 바꾸고(번호 그대로), 같은 페이지에서 세 번을 넘으면 거절, PC 브라우저는 그림 없이', async () => {
  const B = await import('../lib/browser.js')
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
  const driver = (url, clip = true) => ({ url: () => url, words: async () => '가나 수제버거 별점 4.6 리뷰 312\n\u2063pgl-fields\u2063\n도보 9분',
    ...(clip ? { clipShot: async () => ({ jpeg, x: 0, y: 0, width: 320, height: 160 }) } : {}) })
  const task = { id: 't', userId: null, notes: [], stats: {}, lastSnap: { text: '' }, page: { title: '가나지도' } }
  const s = { driver: driver('https://map.example/search?q=a') }
  let out = await B._keepEvidence(s, task, { items: [{ title: '가나 수제버거', values: [{ label: '별점', text: '4.6' }, { label: '거리', text: '도보 9분' }], i: 3 }] })
  assert.match(out, /^kept 1: e1 가나 수제버거 \(picture 320×160\) — not found in this page's text: "도보 9분"/, '입력 칸의 글은 페이지 글이 아니다')
  assert.equal(task.evidence[0].url, 'https://map.example/search?q=a')
  assert.equal(task.evidence[0].values[0].seen, true)
  assert.equal(task.keptNew, true)
  out = await B._keepEvidence(s, task, { items: [{ title: '가나  수제버거', values: [{ label: '별점', text: '4.6' }] }] })
  assert.match(out, /^kept 1: e1 \(replaced\) 가나 수제버거/)
  assert.equal(task.evidence.length, 1, '같은 페이지 · 같은 이름은 바꾼다')
  assert.equal(task.keptNew, false, '새 항목이 없으면 진척이 아니다')
  await B._keepEvidence(s, task, { items: [{ title: '다온 돈카츠', values: [] }] })
  assert.match(await B._keepEvidence(s, task, { items: [{ title: '라온 국수', values: [] }] }), /^refused: evidence was kept from this page 3 times/)
  // another page: its own count, its own source
  s.driver = driver('https://map.example/place/2', false)
  out = await B._keepEvidence(s, task, { items: [{ title: '다온 돈카츠', values: [], box: [0, 0, 0.5, 0.5] }] })
  assert.match(out, /e3 다온 돈카츠 \(no picture: the browser on the person's PC keeps no pictures\)/)
  assert.match(out, /An item without a picture stands as kept/)
  assert.equal(task.evidence.at(-1).url, 'https://map.example/place/2')
  assert.equal(task.notes.length, 4)
  s.driver = driver('about:blank')
  assert.match(await B._keepEvidence(s, task, { items: [{ title: 'x', values: [] }] }), /^refused: evidence comes from a web page/)
  assert.match(await B._keepEvidence(s, task, { items: [{ values: [] }] }), /^error: an item needs a title/)
})

// ---- a part of the screen of a real page, cropped by this server's browser ----
let site, sd
before(async () => {
  site = await startPlaces()
  const { ServerDriver } = await import('../lib/browserServer.js')
  sd = await ServerDriver.open(`wae-${process.pid}`, {}, { dir: fs.mkdtempSync(path.join(os.tmpdir(), 'wae-profile-')) })
})
after(async () => {
  await sd?.close?.().catch(() => {})
  await site?.close()
})

const size = (jpeg) => { const img = jpegjs.decode(jpeg, { useTArray: true }); return { width: img.width, height: img.height } }

test('WAE-U11 이 서버의 브라우저: 번호 붙은 요소(식당 카드) · 화면의 몇 할(box)을 작은 JPEG 로, 상한을 넘지 않게', async () => {
  const r = await sd.navigate(`${site.url}/search?q=${encodeURIComponent('가나정밀 근처 점심')}`)
  assert.ok(r.ok, JSON.stringify(r))
  const snap = await sd.look()
  const card = snap.els.find((e) => e.text.includes('가나 수제버거'))
  assert.ok(card, `카드 링크: ${snap.els.map((e) => e.text).join(' | ').slice(0, 300)}`)
  const one = await sd.clipShot({ i: card.i })
  assert.ok(one?.jpeg?.length > 1000 && one.jpeg.length <= WE.PIC.maxBytes, `${one?.jpeg?.length}`)
  assert.equal(one.jpeg[0], 0xff); assert.equal(one.jpeg[1], 0xd8)
  const s1 = size(one.jpeg)
  assert.deepEqual(s1, { width: one.width, height: one.height })
  assert.ok(one.width <= WE.PIC.maxW && one.height <= WE.PIC.maxH && one.width >= 100 && one.height >= 60, JSON.stringify(s1))
  const two = await sd.clipShot({ box: [0, 0, 1, 1] })
  assert.ok(two.width * two.height <= WE.PIC.maxShare * 1280 * 800 + WE.PIC.maxW, '화면 전체를 달라고 해도 일부만')
  assert.equal(await sd.clipShot({ box: [0.5, 0.5, 0.001, 0.001] }), null, '너무 작은 곳')
})

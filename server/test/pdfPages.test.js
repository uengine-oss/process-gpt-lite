// 그림으로 된 PDF 를 쪽마다 그림으로 읽는다(lib/pdfPages.js) — 2026-12-12 운영(change agent-ocr-transcribe): 프로젝트의 슬라이드 PDF 13쪽이 모두
// 그림이라 「이 PDF 에서는 글을 찾지 못했어요」가 돌아갔고, 에이전트는 샌드박스 OCR(한국어 데이터 없음)로 갔다가 계획 1단계에서 멈췄다.
// 모델 · DB 없이(쪽 그리기는 poppler 의 pdftoppm — 없으면 그 시험만 건너뜀):
//   PP-U-01 글이 거의 없는 PDF 만 그림 PDF 로 본다(쪽당 10글자 미만)
//   PP-U-02 쪽 고르기: "3" · "1-5" · "2,4,7-9" · "11-", 비우면 첫 쪽부터 20쪽, 없는 쪽 · 잘못된 글은 까닭과 함께 거절
//   PP-U-03 쪽을 4장씩 묶어 모델에 묻고(쪽 머리 [n쪽]), 쪽 순서대로 잇는다 · 나머지 쪽은 more 로
//   PP-U-04 모델이 한 묶음에 답하지 않으면 그 쪽만 missing_pages, 아무 쪽도 못 읽으면 view_pages 를 가리키는 안내
//   PP-U-05 정해진 시간 안에 시작하지 못한 묶음은 묻지 않고 missing 으로
//   PP-U-06 실제 pdftoppm: 슬라이드 3쪽(그림만, server/fixtures/pages/slides-ko.pdf)이 긴 변 1568 의 JPEG 세 장으로
//   PP-U-07 한 번에 도는 읽기: 한 사람 2개 · 서버 6개 — 넘으면 바로 busy(429 · 30초 뒤), 끝나면 자리를 돌려준다
//   cd server && node --test test/pdfPages.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PP = await import('../lib/pdfPages.js')
const here = path.dirname(fileURLToPath(import.meta.url))
const SLIDES = fs.readFileSync(path.join(here, '../fixtures/pages/slides-ko.pdf'))
const has = (bin) => { try { execFileSync('which', [bin], { stdio: 'ignore' }); return true } catch { return false } }

// a drawer that draws nothing (each page → a tiny stand-in) and a model that writes each page it was given under its header
const fakeDraw = async (_buf, pages) => pages.map((n) => ({ n, jpg: Buffer.from([0xff, 0xd8, 0xff, n]) }))
const pageAsker = (log, fail = () => false) => async (pics, why) => {
  log.push({ pages: pics.map((p) => p.n), why })
  if (fail(pics)) throw new Error('model 503')
  return pics.map((p) => `[${p.n}쪽]\n${p.n}쪽의 글`).join('\n\n')
}

test('PP-U-01 글이 거의 없는 PDF 만 그림 PDF 로 본다', () => {
  assert.equal(PP.picturePdf('', 13), true)
  assert.equal(PP.picturePdf('\f\f \n 1 / 13 \f', 13), true, '쪽 번호 · 머리글뿐')
  assert.equal(PP.picturePdf('가나정밀 공문 — 자판기 설치 안내\n설치 장소: 지하철 역사 매장 3곳', 1), false)
  assert.equal(PP.picturePdf('a'.repeat(200), 13), false)
})

test('PP-U-02 쪽 고르기', () => {
  assert.deepEqual(PP.pickPages('', 3), [1, 2, 3])
  assert.deepEqual(PP.pickPages('', 30), Array.from({ length: 20 }, (_, i) => i + 1))
  assert.deepEqual(PP.pickPages('3', 13), [3])
  assert.deepEqual(PP.pickPages('1-5', 13), [1, 2, 3, 4, 5])
  assert.deepEqual(PP.pickPages(' 2, 4, 7-9 ', 13), [2, 4, 7, 8, 9])
  assert.deepEqual(PP.pickPages('11-', 13), [11, 12, 13])
  assert.deepEqual(PP.pickPages('5-3', 13), [3, 4, 5])
  assert.deepEqual(PP.pickPages('1-100', 100).length, 20)
  for (const bad of ['abc', '40', '20-30']) assert.throws(() => PP.pickPages(bad, 13), (e) => e.code === 'bad_pages' && e.expose === true, bad)
})

test('PP-U-03 쪽을 4장씩 묶어 묻고 쪽 순서대로 잇는다 · 나머지 쪽은 more', async () => {
  const log = []
  const r = await PP.readPdfPages(SLIDES, { total: 30, why: '광고 자판기 구성', deps: { draw: fakeDraw, ask: pageAsker(log) } })
  assert.deepEqual(log.map((x) => x.pages), [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]])
  assert.equal(log[0].why, '광고 자판기 구성')
  assert.deepEqual(r.read_pages, Array.from({ length: 20 }, (_, i) => i + 1))
  assert.equal(r.pages_total, 30)
  assert.equal(r.read_by, 'model')
  assert.ok(r.text.indexOf('[1쪽]') < r.text.indexOf('[5쪽]') && r.text.indexOf('[17쪽]') < r.text.indexOf('[20쪽]'), '쪽 순서대로')
  assert.equal(r.more, '21-30')
  assert.match(r.note, /20쪽을 그림으로 읽어/)
  assert.match(r.note, /pages: "21-30"/)
  assert.equal(r.incomplete, undefined)
})

test('PP-U-04 한 묶음이 실패하면 그 쪽만 missing · 하나도 못 읽으면 view_pages 안내', async () => {
  const log = []
  const r = await PP.readPdfPages(SLIDES, { total: 6, deps: { draw: fakeDraw, ask: pageAsker(log, (pics) => pics[0].n === 5) } })
  assert.deepEqual(r.read_pages, [1, 2, 3, 4])
  assert.deepEqual(r.missing_pages, [5, 6])
  assert.equal(r.incomplete, true)
  assert.match(r.note, /5, 6쪽은 읽지 못했어요/)
  const none = await PP.readPdfPages(SLIDES, { total: 2, deps: { draw: fakeDraw, ask: pageAsker([], () => true) } })
  assert.deepEqual(none.read_pages, [])
  assert.equal(none.text, '')
  assert.match(none.note, /view_pages/)
})

test('PP-U-05 정해진 시간 안에 시작하지 못한 묶음은 묻지 않는다', async () => {
  const keep = PP.PDF_PAGES.callMs
  PP.PDF_PAGES.callMs = 0
  try {
    const log = []
    const r = await PP.readPdfPages(SLIDES, { total: 8, deps: { draw: fakeDraw, ask: pageAsker(log) } })
    assert.equal(log.length, 0)
    assert.deepEqual(r.missing_pages, [1, 2, 3, 4, 5, 6, 7, 8])
  } finally { PP.PDF_PAGES.callMs = keep }
})

test('PP-U-06 실제 pdftoppm: 그림만 든 슬라이드 3쪽이 긴 변 1568 의 JPEG 로', { skip: !has('pdftoppm') && 'no poppler on this machine' }, async () => {
  const drawn = []
  const r = await PP.readPdfPages(SLIDES, { total: 3, deps: { ask: async (pics) => { drawn.push(...pics); return pics.map((p) => `[${p.n}쪽]`).join('\n') } } })
  assert.deepEqual(drawn.map((p) => p.n), [1, 2, 3])
  for (const p of drawn) {
    assert.deepEqual([...p.jpg.subarray(0, 3)], [0xff, 0xd8, 0xff], 'JPEG')
    // the frame's size: SOF0 marker → height, width
    const i = p.jpg.indexOf(Buffer.from([0xff, 0xc0]))
    assert.ok(i > 0)
    assert.equal(p.jpg.readUInt16BE(i + 7), 1568, 'width')
    assert.ok(Math.abs(p.jpg.readUInt16BE(i + 5) - 882) <= 1, 'height (16:9)')
  }
  assert.deepEqual(r.read_pages, [1, 2, 3])
})

test('PP-U-07 한 번에 도는 읽기: 한 사람 2개 · 서버 6개 — 넘으면 바로 busy, 끝나면 다시', async () => {
  const gates = []
  const held = { draw: fakeDraw, ask: () => new Promise((ok) => gates.push(() => ok('[1쪽]\n가'))) }
  const a = [PP.readPdfPages(SLIDES, { total: 1, who: 'u-a', deps: held }), PP.readPdfPages(SLIDES, { total: 1, who: 'u-a', deps: held })]
  await new Promise((ok) => setImmediate(ok))
  await assert.rejects(PP.readPdfPages(SLIDES, { total: 1, who: 'u-a', deps: held }), (e) => e.code === 'busy' && e.status === 429 && e.expose && e.retry_after_s === 30)
  const others = ['u-b', 'u-b', 'u-c', 'u-c'].map((who) => PP.readPdfPages(SLIDES, { total: 1, who, deps: held }))
  await new Promise((ok) => setImmediate(ok))
  assert.deepEqual(PP.pdfReadsInFlight(), { all: 6, people: 3 })
  await assert.rejects(PP.readPdfPages(SLIDES, { total: 1, who: 'u-d', deps: held }), (e) => e.code === 'busy')
  while (gates.length < 6) await new Promise((ok) => setImmediate(ok))
  gates.forEach((go) => go())
  await Promise.all([...a, ...others])
  assert.deepEqual(PP.pdfReadsInFlight(), { all: 0, people: 0 })
  const again = await PP.readPdfPages(SLIDES, { total: 1, who: 'u-a', deps: { draw: fakeDraw, ask: async () => '[1쪽]\n나' } })
  assert.deepEqual(again.read_pages, [1])
})

// 옛 Office 파일(.doc · .xls · .ppt)의 글 꺼내기 (2026-12-03 운영: 고객의 계약서 · 비밀유지 계약서가 Word 97–2003 .doc 이라 drive_read 가
// 「읽을 수 없어요」로 답했고, 에이전트는 초안을 쓰지 못하고 멈췄다). lib/legacyOffice.js 와, 그것을 쓰는 lib/folders/indexer.js extract ·
// lib/google.js driveRead. 견본(test/fixtures/legacy/)은 LibreOffice 로 만든 지어낸 문서다 — 달빛상사 · 별무리컨설팅 · 한도윤 · 서하람.
// (python-docx · python-pptx · openpyxl 로 만든 원본을 soffice --convert-to 'doc:MS Word 97' · 'xls:MS Excel 97' · 'ppt:MS PowerPoint 97' 로
// 바꾸고, .ppt 는 580KB 미리 보기 그림 스트림을 뺀 컨테이너로 다시 썼다.) DB · Google · 모델은 부르지 않는다.
//   cd server && node --test test/legacyOffice.test.js
import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import CFB from 'cfb'
import JSZip from 'jszip'
import * as LO from '../lib/legacyOffice.js'
import { extract } from '../lib/folders/indexer.js'
import * as G from '../lib/google.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const fx = (n) => fs.readFileSync(path.join(here, 'fixtures/legacy', n))
const DOC = fx('moonlit-contract.doc'), XLS = fx('moonlit-quote.xls'), PPT = fx('moonlit-proposal.ppt')
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

// a copy of an OLE file with some streams changed (cfb writes a fresh container)
function rebuild(buf, change = {}) {
  const src = CFB.read(buf, { type: 'buffer' })
  const out = CFB.utils.cfb_new()
  src.FullPaths.forEach((p, i) => {
    const e = src.FileIndex[i]
    if (e.type !== 2) return
    const name = p.replace(/^Root Entry\//, '')
    if (change[name] === null) return
    CFB.utils.cfb_add(out, `/${name}`, change[name] ? change[name](Buffer.from(e.content)) : e.content)
  })
  for (const [n, v] of Object.entries(change)) if (Buffer.isBuffer(v)) CFB.utils.cfb_add(out, `/${n}`, v)
  return Buffer.from(CFB.write(out, { type: 'buffer' }))
}

test('LO-01 Word 97–2003 .doc 의 글: 조항 · 표의 칸(탭) · 영문까지, 순서대로', async () => {
  const r = await LO.readLegacy(DOC)
  assert.equal(r.kind, 'doc')
  for (const line of ['달빛상사 경영 컨설팅 계약서', '갑: 달빛상사 주식회사 (대표이사 한도윤)', '제3조 (용역 대금) 금 일천이백만 원(₩12,000,000, 부가세 별도)으로 한다.',
    '현황 진단\t1월 ~ 2월', 'Consulting Agreement - Moonlit Trading Co.']) assert.ok(r.text.includes(line), line)
  assert.ok(r.text.indexOf('제1조') < r.text.indexOf('제2조') && r.text.indexOf('제2조') < r.text.indexOf('제3조'), '조항 순서')
  assert.equal(r.encrypted, undefined)
})

test('LO-02 Excel 97–2003 .xls: 시트마다 이름과 행(칸은 탭) — 공유 문자열 · 숫자', async () => {
  const r = await LO.readLegacy(XLS)
  assert.equal(r.kind, 'xls')
  assert.equal(r.pages, 2)
  assert.match(r.text, /^## 견적\n항목\t단가\t수량\t금액\n현황 진단\t3000000\t1\t3000000\n개선 실행\t4500000\t2\t9000000\n합계\t\t\t12000000/)
  assert.match(r.text, /## 일정\n단계\t시작\t끝\n현황 진단\t2026-01-05\t2026-02-27/)
})

test('LO-03 PowerPoint 97–2003 .ppt: 슬라이드의 글이 순서대로, 장 수와 함께 — 마스터의 틀 글(「Click to edit…」 · 「*」)은 없다', async () => {
  const r = await LO.readLegacy(PPT)
  assert.equal(r.kind, 'ppt')
  assert.equal(r.pages, 2)
  assert.equal(r.text, '달빛상사 업무 혁신 제안\n현황 진단과 개선 실행\n별무리컨설팅이 함께합니다\n추진 일정\n1월: 현황 진단\n3월: 개선 실행 시작')
  assert.doesNotMatch(r.text, /Click to edit|^\*$/m)
})

test('LO-04 형식은 이름이 아니라 바이트로: 이름이 무엇이든 OLE 는 그 안의 스트림대로, 옛 이름의 zip 은 새 형식으로', async () => {
  // shared readers go through extract (drive_read, gmail_attachment_read, the folders' index, folder_read)
  assert.match((await extract('계약서.doc', DOC)).text, /제3조 \(용역 대금\)/)
  assert.match((await extract('이름이-틀린.docx', DOC)).text, /제3조 \(용역 대금\)/, '.docx 라고 붙은 옛 Word 파일')
  assert.match((await extract('확장자 없음', XLS)).text, /## 견적/, '확장자가 없어도')
  assert.match((await extract('발표.pptx', PPT)).text, /추진 일정/)
  // a .docx renamed .doc: read as the package
  const zip = new JSZip()
  zip.file('word/document.xml', '<w:document><w:body><w:p><w:r><w:t>달빛상사 비밀유지 계약서</w:t></w:r></w:p></w:body></w:document>')
  const docx = await zip.generateAsync({ type: 'nodebuffer' })
  assert.equal(LO.readAs('doc', docx), 'docx')
  assert.match((await extract('비밀유지.doc', docx)).text, /달빛상사 비밀유지 계약서/)
  assert.equal(LO.readAs('pdf', Buffer.from('%PDF-1.7')), 'pdf', '다른 형식은 그대로')
})

test('LO-05 암호가 걸린 파일은 글을 지어내지 않고 encrypted 로 말한다 (Word 의 암호 표시 · 암호 걸린 Office 2007+ 파일)', async () => {
  const locked = rebuild(DOC, { WordDocument: (b) => { b.writeUInt16LE(b.readUInt16LE(0x0a) | 0x0100, 0x0a); return b } })
  const r = await LO.readLegacy(locked)
  assert.deepEqual([r.kind, r.text, r.encrypted], ['doc', '', true])
  const pkg = CFB.utils.cfb_new()
  CFB.utils.cfb_add(pkg, '/EncryptionInfo', Buffer.alloc(64, 1))
  CFB.utils.cfb_add(pkg, '/EncryptedPackage', Buffer.alloc(4096, 7))
  const r2 = await extract('잠긴 문서.docx', Buffer.from(CFB.write(pkg, { type: 'buffer' })))
  assert.deepEqual([r2.text, r2.encrypted], ['', true])
})

test('LO-06 망가진 파일 · 너무 오래 걸리는 파일은 서버를 붙잡지 않고 글 없음으로 끝난다 (작업 스레드에서 시간 한도)', async () => {
  const broken = Buffer.concat([DOC.subarray(0, 8), Buffer.alloc(3000, 0xab)])
  const r = await LO.extractLegacy(broken)
  assert.equal(r.text, '')
  assert.ok(r.failed, '파싱이 실패했다고 표시')
  const slow = await LO.extractLegacy(DOC, { timeoutMs: 1 })
  assert.deepEqual([slow.text, slow.failed], ['', 'timeout'])
  // the other OLE files (.hwp, .msg) are not taken for Office files
  const other = CFB.utils.cfb_new()
  CFB.utils.cfb_add(other, '/FileHeader', Buffer.from('HWP Document File'))
  assert.deepEqual(await LO.readLegacy(Buffer.from(CFB.write(other, { type: 'buffer' }))), { kind: null, text: '', pages: 1 })
})

test('LO-07 drive_read 가 Drive 의 옛 .doc · .xls 를 읽는다 — 형식(application/msword)으로도, 이름으로도', async () => {
  const files = { d1: { id: 'd1', name: '달빛상사 컨설팅 계약서.doc', mimeType: 'application/msword', size: String(DOC.length), webViewLink: 'https://drive.google.com/file/d/d1' },
    x1: { id: 'x1', name: '견적', mimeType: 'application/vnd.ms-excel', size: String(XLS.length) } }
  const bytes = { d1: DOC, x1: XLS }
  globalThis.fetch = async (input) => {
    const u = new URL(String(input))
    const id = u.pathname.split('/').pop()
    if (u.searchParams.get('alt') === 'media') return new Response(bytes[id])
    return Response.json(files[id])
  }
  const r = await G.driveRead('u1', { fileId: 'd1' }, { token: 't' })
  assert.equal(r.no_text, undefined)
  assert.match(r.text, /제2조 \(계약 기간\) 2026년 1월 5일부터 2026년 6월 30일까지로 한다/)
  const x = await G.driveRead('u1', { fileId: 'x1' }, { token: 't' })
  assert.match(x.text, /합계\t\t\t12000000/)
  // a Word file locked with a password: no text made up, said as locked
  bytes.d1 = rebuild(DOC, { WordDocument: (b) => { b.writeUInt16LE(b.readUInt16LE(0x0a) | 0x0100, 0x0a); return b } })
  files.d1.size = String(bytes.d1.length)
  const locked = await G.driveRead('u1', { fileId: 'd1' }, { token: 't' })
  assert.deepEqual([locked.text, locked.no_text, locked.encrypted], ['', true, true])
  assert.match(locked.note, /암호가 걸린 파일이라 글을 읽지 못했어요/)
})

// ---- 독립 검토 12-03: 남이 보낸 파일이 서버의 메모리를 붙잡지 못한다 ----
// (test/fixtures/legacy/crafted-ole.mjs 가 만드는 악의적인 OLE — 체인이 거꾸로 이어진 파일. cfb 로 읽던 때는 1.5 MB 가 2.5 GB 를 썼다)
const { backwards, withFat } = await import('./fixtures/legacy/crafted-ole.mjs')
async function peakDuring(fn) {
  const base = process.memoryUsage().rss
  let peak = base
  const iv = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss) }, 5)
  const t = Date.now()
  try { return { out: await fn(), ms: Date.now() - t, grewMb: Math.round((peak - base) / 1e6) } } finally { clearInterval(iv) }
}

test('LO-08 체인이 거꾸로 이어진 파일(1.5 MB): 빨리 끝나고 메모리가 파일 크기에 비례할 뿐 — 거부하거나 글 없음', async () => {
  const { buf } = backwards(3000)
  assert.ok(buf.length > 1.4e6 && buf.length < 1.6e6)
  const a = await peakDuring(() => LO.extractLegacy(buf))
  assert.deepEqual([a.out.text, a.out.failed], ['', 'unsupported'], 'Office 의 스트림이 없는 OLE')
  assert.ok(a.ms < 5000, `${a.ms} ms`)
  assert.ok(a.grewMb < 200, `RSS +${a.grewMb} MB`)
  // the same run as a stream the document names: followed once, in order — the whole chain, no copy per sector
  const named = backwards(3000, { stream: 'WordDocument' })
  const before = process.memoryUsage().arrayBuffers
  const ole = LO.openOle(named.buf)
  assert.equal(ole.kind, 'doc')
  assert.equal(ole.stream('WordDocument').length, 3000 * 512)
  assert.ok(process.memoryUsage().arrayBuffers - before < 4 * named.buf.length, '읽은 것은 파일 크기의 몇 배 안')
  const b = await peakDuring(() => LO.extractLegacy(named.buf))
  assert.deepEqual([b.out.text, b.out.failed], ['', 'corrupt'], 'Word 의 표 스트림이 없는 가짜')
  assert.ok(b.ms < 5000 && b.grewMb < 200, `${b.ms} ms · RSS +${b.grewMb} MB`)
  // through the shared reader too (drive_read · gmail_attachment_read · the folders' index)
  assert.equal((await extract('계약서.doc', buf)).text, '')
})

test('LO-09 고리 · 두 번 쓰인 섹터 · 파일 밖 섹터 · 너무 큰 파일은 읽기 전에 거절한다 (corrupt · too_big)', async () => {
  const { buf, F, N } = backwards(200, { stream: 'WordDocument' })
  const cases = {
    loop: withFat(buf, { [F + 1]: N - 1 }), // the bottom of the run points back to its top
    twice: withFat(buf, { [F]: N - 1 }), // the directory's chain runs into the stream's
    outside: withFat(buf, { [F + 1]: N + 500 }),
    self: withFat(buf, { [N - 1]: N - 1 }),
  }
  for (const [why, b] of Object.entries(cases)) {
    assert.throws(() => LO.openOle(b).stream('WordDocument'), (e) => e.code === 'corrupt', why)
    const r = await LO.extractLegacy(b)
    assert.deepEqual([r.text, r.failed], ['', 'corrupt'], why)
  }
  // the DIFAT says more FAT sectors than the file has
  const lies = Buffer.from(buf); lies.writeUInt32LE(1e6, 44)
  assert.throws(() => LO.openOle(lies), (e) => e.code === 'corrupt')
  // larger than the reader takes: refused without a parser
  const big = Buffer.concat([DOC.subarray(0, 512), Buffer.alloc(LO.OLE_MAX.bytes)])
  const load = LO.parserLoad()
  assert.deepEqual(await LO.extractLegacy(big), { kind: null, text: '', pages: 1, failed: 'too_big' })
  assert.deepEqual(LO.parserLoad(), load)
  assert.throws(() => LO.openOle(big), (e) => e.code === 'too_big')
})

test('LO-10 파서는 한꺼번에 정해진 수만 — 짧은 줄은 기다리고, 넘치거나 오래 기다리면 busy', async () => {
  const keep = { ...LO.LEGACY_LIMITS }
  try {
    Object.assign(LO.LEGACY_LIMITS, { parsers: 1, queue: 1, waitMs: 20_000 })
    const runs = [LO.extractLegacy(DOC), LO.extractLegacy(XLS), LO.extractLegacy(PPT)]
    assert.deepEqual(LO.parserLoad(), { running: 1, waiting: 1 })
    const [a, b, c] = await Promise.all(runs)
    assert.match(a.text, /제3조/)
    assert.match(b.text, /## 견적/)
    assert.deepEqual([c.text, c.failed], ['', 'busy'], '줄이 넘치면 바로 busy')
    assert.deepEqual(LO.parserLoad(), { running: 0, waiting: 0 })
    Object.assign(LO.LEGACY_LIMITS, { parsers: 1, queue: 4, waitMs: 1 })
    const [d, e] = await Promise.all([LO.extractLegacy(DOC), LO.extractLegacy(XLS)])
    assert.match(d.text, /제3조/)
    assert.equal(e.failed, 'busy', '기다림이 길면 busy')
    // the answer the agent gets for it
    assert.match(G.textAnswer({}, { text: '', failed: 'busy' }, 'xls').note, /잠시 뒤 다시/)
    assert.match(G.textAnswer({}, { text: '', failed: 'corrupt' }, 'doc').note, /구조가 망가져/)
  } finally { Object.assign(LO.LEGACY_LIMITS, keep) }
})

test('LO-11 Word 의 조각 표: 조각이 스트림 밖을 가리키거나, 모두 합쳐 스트림의 두 배를 넘으면 읽지 않는다', () => {
  const wd = Buffer.alloc(0x400); wd.writeUInt16LE(0xa5ec, 0); wd.writeUInt32LE(0, 0x01a2)
  const clx = (pieces) => {
    const n = pieces.length
    const t = Buffer.alloc(5 + (n + 1) * 4 + n * 8)
    t[0] = 2; t.writeUInt32LE((n + 1) * 4 + n * 8, 1)
    let cp = 0
    pieces.forEach(([fc, cps], x) => { t.writeUInt32LE(cp, 5 + x * 4); cp += cps; t.writeUInt32LE(fc, 5 + (n + 1) * 4 + x * 8 + 2) })
    t.writeUInt32LE(cp, 5 + n * 4)
    return t
  }
  const C = 0x40000000 // compressed: one byte a character, at fc / 2
  assert.equal(LO.wordPieces(wd, clx([[C | 0, 0x200], [C | 0x400, 0x100]])), 2)
  assert.throws(() => LO.wordPieces(wd, clx([[C | 0x600, 0x200]])), (e) => e.code === 'corrupt', '스트림 밖')
  assert.throws(() => LO.wordPieces(wd, clx([[0, 0x300]])), (e) => e.code === 'corrupt', '두 바이트 글자로 스트림 밖')
  assert.throws(() => LO.wordPieces(wd, clx(Array.from({ length: 3 }, () => [C | 0, 0x3ff]))), (e) => e.code === 'corrupt', '같은 조각을 되풀이')
})

test('LO-12 (확인 검토) 조각 20만 개 · 머리글 항목 100만 개의 .doc(6 MB 남짓)는 word-extractor 에 넘기기 전에 2초 안에 거절한다', async () => {
  const { slowWord } = await import('./fixtures/legacy/crafted-ole.mjs')
  // more pieces than the characters the document claims
  const few = await slowWord({ pieces: 200_000, headers: 1_000_000, claimed: 1 })
  assert.ok(few.length > 6e6, `${few.length}`)
  let t = Date.now()
  const a = await LO.extractLegacy(few)
  assert.deepEqual([a.text, a.failed], ['', 'corrupt'])
  assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`)
  // as many claimed characters as pieces: the work of the lookups (pieces × header entries) is over the bound
  const many = await slowWord({ pieces: 60_000, headers: 1_000_000, claimed: 100_000 })
  t = Date.now()
  const b = await LO.extractLegacy(many)
  assert.deepEqual([b.text, b.failed], ['', 'corrupt'])
  assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`)
  assert.throws(() => { const o = LO.openOle(many); LO.wordPieces(o.stream('WordDocument'), o.stream('1Table')) }, (e) => e.code === 'corrupt' && /work/.test(e.message))
  // a header table that runs past its stream
  const past = await slowWord({ pieces: 1, headers: 2, claimed: 10 })
  const o = LO.openOle(past)
  const wd = Buffer.from(o.stream('WordDocument')); wd.writeUInt32LE(1e6, 0x00f6)
  assert.throws(() => LO.wordPieces(wd, o.stream('1Table')), (e) => e.code === 'corrupt' && /table bounds/.test(e.message))
  // the per-file time limit is 10 s
  assert.equal(LO.LEGACY_LIMITS.timeoutMs, 10_000)
})

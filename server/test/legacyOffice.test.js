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

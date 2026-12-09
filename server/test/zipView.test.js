// ZIP 을 폴더처럼 — 화면 규칙(src/zipView.js): 목록을 폴더로 · 경로 · 까닭 · 안의 파일을 여는 방법 · 글자 해석 (change zip-as-folder)
//   ZIP-U-16 목록 → 폴더(하위 폴더 · 빈 폴더 · 파일 수), 들어가고 나오는 경로(crumbs), 사라진 폴더는 가장 가까운 곳
//   ZIP-U-17 경로로 막힌 항목(escape · absolute · name)은 폴더에 넣지 않고 따로, 그 밖의 까닭은 그 자리에서 말로
//   ZIP-U-18 안의 파일을 여는 방법: 글(CSV · MD · 코드 · TXT) · 그림 · 소리 · 영상 · 문서(이음오피스) · 그 밖은 내려받기, ZIP 안의 ZIP 도 내려받기
//   ZIP-U-19 글자: UTF-8(BOM 빼고), 아니면 CP949(옛 한국어 엑셀의 CSV)
import test from 'node:test'
import assert from 'node:assert/strict'
import { zipTree, zipAt, blockedOf, whyText, viewKind, decodeText, parentOf, isZipFile, zipOfMail } from '../../src/zipView.js'

const ENTRIES = [
  { path: '가나정밀 리드 목록.csv', size: 120 },
  { path: '견적/견적서.pdf', size: 80000 },
  { path: '견적/도면/평면도.dwg', size: 5000 },
  { path: '견적/도면/', dir: true },
  { path: '빈 폴더', dir: true },
  { path: '계약/계약서 (암호).pdf', size: 1000, why: 'encrypted' },
  { path: '../../evil.sh', size: 10, why: 'escape' },
  { path: '/abs.txt', size: 1, why: 'absolute' },
]

test('ZIP-U-16 목록 → 폴더 · 경로', () => {
  const t = zipTree(ENTRIES)
  const top = zipAt(t, '')
  assert.deepEqual(top.crumbs, [{ name: '', path: '' }])
  assert.deepEqual(top.folders.map((f) => [f.name, f.count]), [['견적', 2], ['계약', 1], ['빈 폴더', 0]])
  assert.deepEqual(top.files.map((f) => f.name), ['가나정밀 리드 목록.csv'])
  const sub = zipAt(t, '견적/도면')
  assert.deepEqual(sub.crumbs.map((c) => c.path), ['', '견적', '견적/도면'])
  assert.deepEqual(sub.files.map((f) => f.path), ['견적/도면/평면도.dwg'])
  const gone = zipAt(t, '견적/없는 폴더')
  assert.equal(gone.moved, true)
  assert.equal(gone.path, '견적')
  assert.equal(parentOf('견적/도면/평면도.dwg'), '견적/도면')
  assert.equal(parentOf('a.csv'), '')
})

test('ZIP-U-17 막힌 항목 · 까닭', () => {
  assert.deepEqual(blockedOf(ENTRIES).map((e) => e.why), ['escape', 'absolute'])
  const all = JSON.stringify(zipTree(ENTRIES), (k, v) => (v instanceof Map ? [...v.values()] : v))
  assert.ok(!all.includes('evil.sh') && !all.includes('abs.txt'), '경로로 막힌 항목은 폴더에 없다')
  assert.match(whyText('encrypted'), /암호/)
  assert.match(whyText('escape'), /밖을 가리키는/)
  assert.equal(whyText('big', { entryMb: 100 }), '풀면 100MB 를 넘는 파일이라 열지 않아요')
  assert.match(whyText('anything-else'), /깨진/)
})

test('ZIP-U-18 안의 파일을 여는 방법', () => {
  const k = (n) => viewKind(n)
  assert.deepEqual(['리드.csv', '메모.txt', 'README.md', 'a.json'].map(k), ['text', 'text', 'text', 'text'])
  assert.deepEqual(['사진.png', '팩스.tif', '녹음.mp3', '영상.mp4'].map(k), ['image', 'image', 'audio', 'video'])
  assert.deepEqual(['견적서.pdf', '계약서.docx', '단가표.xlsx', '공문.hwpx'].map(k), ['office', 'office', 'office', 'office'])
  assert.deepEqual(['평면도.dwg', 'a.exe', '안의 묶음.zip', 'noext'].map(k), ['craft', 'none', 'none', 'none'])
  assert.equal(isZipFile('자료.ZIP'), true)
  assert.equal(isZipFile('download', 'application/x-zip-compressed'), true)
  assert.equal(isZipFile('자료.docx', 'application/zip'), true, '형식이 ZIP 이라고 하면 — 서버가 열어 보고 판단')
  assert.equal(isZipFile('자료.docx'), false)
  assert.deepEqual(zipOfMail('c1', 2), { kind: 'mail', card: 'c1', i: 2 })
})

test('ZIP-U-19 글자: UTF-8 아니면 CP949', () => {
  const utf = new TextEncoder().encode('﻿이름,회사\n윤가람,가나정밀\n')
  assert.equal(decodeText(utf), '이름,회사\n윤가람,가나정밀\n')
  // 「가나정밀」 in CP949 (what an older Korean Excel writes)
  assert.equal(decodeText(new Uint8Array([0xb0, 0xa1, 0xb3, 0xaa, 0xc1, 0xa4, 0xb9, 0xd0, 0x2c, 0x31])), '가나정밀,1')
})
